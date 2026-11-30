import { expect, test } from '@playwright/test';
import { angemeldet, MITGLIEDER, mitgliederNachbilden, vereinNachbilden } from './supabase.js';

/** Emil nach seiner Kündigung (fiktiv) */
const EMIL_GEKUENDIGT = { ...MITGLIEDER[2], status: 'gekuendigt', kuendigung_am: '2026-11-30', kuendigung_form: 'brief', ausgetreten_am: '2026-12-31', volljaehrig: true };
const MIT_KUENDIGUNG = MITGLIEDER.map(m => m.id === 'm-emil' ? EMIL_GEKUENDIGT : m);

test.beforeEach(async ({ page }) => {
  // Fristen hängen vom Tag ab: fester Tag 30.11.2026
  await page.clock.setFixedTime(new Date('2026-11-30T12:00:00+01:00'));
  await vereinNachbilden(page, 'ok', { vertreten_durch: 'Anna Beispiel (Vorsitz), Ben Muster (stellv. Vorsitz)' });
});

test('Kündigung erfassen: Termin zum 31.12., zu spät → Folgejahr', async ({ page }) => {
  await angemeldet(page, 'anna.beispiel@example.org', 'vorsitz');
  const geschrieben = await mitgliederNachbilden(page);
  await page.goto('./#/mitglieder/m-emil');
  const abschnitt = page.getByRole('region', { name: /Mitgliedschaft beenden/ });
  await expect(abschnitt.getByRole('button')).toHaveText(['Kündigung erfassen', 'Tod eintragen', 'Ausschluss eintragen']);
  await abschnitt.getByRole('button', { name: 'Kündigung erfassen' }).click();
  const dialog = page.getByRole('dialog', { name: 'Kündigung erfassen' });
  await expect(dialog.getByRole('status')).toContainText('Wirksam zum 31.12.2026 – eingegangen bis 03.12.2026');
  await dialog.getByLabel('Eingang am').fill('2026-12-04');
  await expect(dialog.getByRole('status')).toContainText('Zu spät für 2026');
  await expect(dialog.getByRole('status')).toContainText('wirksam erst zum 31.12.2027');
  await dialog.getByLabel('Eingang am').fill('2026-11-30');
  await dialog.getByText('E-Mail', { exact: true }).click();
  await dialog.getByRole('button', { name: 'Kündigung eintragen' }).click();
  await expect(dialog).toBeHidden();
  expect(geschrieben[0].url).toContain('id=eq.m-emil');
  expect(geschrieben[0].inhalt).toEqual({ status: 'gekuendigt', kuendigung_am: '2026-11-30', kuendigung_form: 'email' });
});

test('Gekündigt: Ende mit Grund, Stimmrecht bis, Bestätigung drucken; Liste mit Hinweis zum Jahreswechsel', async ({ page }) => {
  await angemeldet(page, 'anna.beispiel@example.org', 'vorsitz');
  await mitgliederNachbilden(page, { liste: MIT_KUENDIGUNG });
  await page.goto('./#/mitglieder');
  await expect(page.getByText('Zum Jahreswechsel endet 1 Mitgliedschaft (Kündigung zum 31.12.2026)')).toBeVisible();
  const zeile = page.locator('table.tabelle').getByRole('row', { name: /Emil Regenbogen/ });
  await expect(zeile).toContainText('gekündigt zum 31.12.2026');
  await expect(zeile).toContainText('ja (bis 31.12.2026)');
  await expect(page.locator('table.tabelle').getByRole('row', { name: /Rita Regenschirm/ })).toHaveCount(0);

  await zeile.getByRole('link', { name: 'Emil Regenbogen' }).click();
  await expect(page.getByText('31.12.2026 – Kündigung eingegangen am 30.11.2026 (Brief)')).toBeVisible();
  await expect(page.getByText('ja – bis 31.12.2026')).toBeVisible();
  const abschnitt = page.getByRole('region', { name: /Mitgliedschaft beenden/ });
  await expect(abschnitt.getByRole('button')).toHaveText(['Tod eintragen', 'Ausschluss eintragen']);
  await abschnitt.getByRole('link', { name: 'Kündigungsbestätigung drucken' }).click();
  await expect(page).toHaveURL(/#\/mitglieder\/m-emil\/kuendigung$/);
  const brief = page.getByRole('article', { name: 'Bestätigung Ihrer Kündigung' });
  await expect(brief).toContainText('Guten Tag Emil Regenbogen,');
  await expect(brief).toContainText('am 30.11.2026 bei uns eingegangen');
  await expect(brief).toContainText('mit Ablauf des 31.12.2026');
  await expect(brief).toContainText('Regenbogenweg 7');
  await expect(brief).toContainText('Für den Vorstand: Anna Beispiel (Vorsitz), Ben Muster (stellv. Vorsitz)');
});

test('Kündigungsbestätigung nur mit Kündigung', async ({ page }) => {
  await angemeldet(page, 'anna.beispiel@example.org', 'vorsitz');
  await mitgliederNachbilden(page);
  await page.goto('./#/mitglieder/m-emil/kuendigung');
  await expect(page.getByText('keine Kündigung eingetragen')).toBeVisible();
  await expect(page.getByRole('article')).toHaveCount(0);
});

test('Ausschluss: nur mit Zweidrittelmehrheit der gültigen Stimmen', async ({ page }) => {
  await angemeldet(page, 'anna.beispiel@example.org', 'vorsitz');
  const geschrieben = await mitgliederNachbilden(page);
  await page.goto('./#/mitglieder/m-emil');
  await page.getByRole('button', { name: 'Ausschluss eintragen' }).click();
  const dialog = page.getByRole('dialog', { name: 'Ausschluss eintragen' });
  const knopf = dialog.getByRole('button', { name: 'Ausschluss eintragen' });
  await expect(knopf).toBeDisabled();
  await dialog.getByLabel('Ja-Stimmen').fill('1');
  await dialog.getByLabel('Nein-Stimmen').fill('1');
  await expect(dialog.getByRole('status')).toContainText('Keine Zweidrittelmehrheit (1 von 2 gültigen Stimmen)');
  await expect(knopf).toBeDisabled();
  await dialog.getByLabel('Ja-Stimmen').fill('3');
  await dialog.getByLabel('Enthaltungen').fill('2');
  await expect(dialog.getByRole('status')).toContainText('Zweidrittelmehrheit erreicht (3 von 4 gültigen Stimmen');
  await expect(dialog).toContainText('Gründe stehen im Protokoll');
  await dialog.getByLabel('Umlauf', { exact: true }).check();
  await knopf.click();
  await expect(dialog).toBeHidden();
  expect(geschrieben[0].inhalt).toEqual({
    status: 'ausgeschlossen', ausschluss_am: '2026-11-30', ausschluss_form: 'umlauf', ausschluss_ja: 3, ausschluss_nein: 1,
  });
});

test('Tod eines Amtsträgers: Amt endet; Organisation: Erlöschen', async ({ page }) => {
  await angemeldet(page, 'anna.beispiel@example.org', 'vorsitz');
  const geschrieben = await mitgliederNachbilden(page);
  await page.goto('./#/mitglieder/m-anna');
  await page.getByRole('button', { name: 'Tod eintragen' }).click();
  const dialog = page.getByRole('dialog', { name: 'Tod eintragen' });
  await expect(dialog).toContainText('Amt endet: Anna Beispiel ist Vorsitz');
  await expect(dialog).toContainText('Impressum');
  await dialog.getByLabel('Verstorben am').fill('2026-11-29');
  await dialog.getByRole('button', { name: 'Eintragen' }).click();
  await expect(dialog).toBeHidden();
  expect(geschrieben[0].inhalt).toEqual({ status: 'verstorben', ausgetreten_am: '2026-11-29' });

  await page.goto('./#/mitglieder/m-kruemel');
  await expect(page.getByRole('button', { name: 'Erlöschen eintragen' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tod eintragen' })).toHaveCount(0);
});

test('Ohne Vorsitz, Stellv. oder Administrator: kein Abschnitt; Fehler der Datenbank verständlich', async ({ page }) => {
  await angemeldet(page);
  await mitgliederNachbilden(page);
  await page.goto('./#/mitglieder/m-emil');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Emil Regenbogen');
  await expect(page.getByRole('region', { name: /Mitgliedschaft beenden/ })).toHaveCount(0);
});

test('Recht fehlt in der Datenbank → Meldung', async ({ page }) => {
  await angemeldet(page, 'anna.beispiel@example.org', 'vorsitz');
  await mitgliederNachbilden(page, { speichern: { status: 403, json: { code: '42501', message: 'x' } } });
  await page.goto('./#/mitglieder/m-emil');
  await page.getByRole('button', { name: 'Kündigung erfassen' }).click();
  const dialog = page.getByRole('dialog', { name: 'Kündigung erfassen' });
  await dialog.getByRole('button', { name: 'Kündigung eintragen' }).click();
  await expect(dialog.getByRole('alert')).toContainText('nur Vorsitz, stellv. Vorsitz oder Administrator');
});

test('Ausgeschlossen: Ende mit Grund, keine Schritte mehr', async ({ page }) => {
  await angemeldet(page, 'anna.beispiel@example.org', 'vorsitz');
  const liste = MITGLIEDER.map(m => m.id === 'm-emil' ? { ...m, status: 'ausgeschlossen', ausgetreten_am: '2026-11-28', ausschluss_form: 'sitzung' } : m);
  await mitgliederNachbilden(page, { liste });
  await page.goto('./#/mitglieder/m-emil');
  await expect(page.getByText('ausgeschlossen 28.11.2026')).toBeVisible();
  await expect(page.getByText('28.11.2026 – Ausschluss durch Beschluss des Vorstands (in einer Vorstandssitzung)')).toBeVisible();
  await expect(page.getByRole('region', { name: /Mitgliedschaft beenden/ })).toHaveCount(0);
});

test('Kündigungsbestätigung über die Adresse nur für Vorsitz, Stellv., Administrator', async ({ page }) => {
  await angemeldet(page);
  await mitgliederNachbilden(page, { liste: MIT_KUENDIGUNG });
  await page.goto('./#/mitglieder/m-emil/kuendigung');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Emil Regenbogen');
  await expect(page.getByRole('article')).toHaveCount(0);
});

test('Kündigungsbestätigung bei verspätetem Eingang nennt den Grund für das Folgejahr', async ({ page }) => {
  await angemeldet(page, 'anna.beispiel@example.org', 'vorsitz');
  const spaet = { ...EMIL_GEKUENDIGT, kuendigung_am: '2025-12-10', ausgetreten_am: '2026-12-31' };
  await mitgliederNachbilden(page, { liste: MITGLIEDER.map(m => m.id === 'm-emil' ? spaet : m) });
  await page.goto('./#/mitglieder/m-emil/kuendigung');
  const brief = page.getByRole('article', { name: 'Bestätigung Ihrer Kündigung' });
  await expect(brief).toContainText('nach dem 03.12.2025 eingegangen');
  await expect(brief).toContainText('der nächste zulässige Termin ist daher der 31.12.2026');
});
