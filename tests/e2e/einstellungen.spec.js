import { expect, test } from '@playwright/test';
import { angemeldet, BESETZUNG, kontenNachbilden, vereinNachbilden } from './supabase.js';

test.beforeEach(async ({ page }) => { await vereinNachbilden(page); });

test('Vorsitz sieht Konto-Status und lädt ein (Bestätigung, Meldung, neuer Status)', async ({ page }) => {
  await angemeldet(page, 'anna.beispiel@example.org', 'kassenwart');
  const aufrufe = await kontenNachbilden(page, { darf: true });
  await page.goto('./#/einstellungen');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Einstellungen');
  const tabelle = page.locator('table.tabelle');
  await expect(tabelle.getByRole('row')).toHaveCount(5);
  await expect(tabelle.getByRole('row', { name: /Vorsitz Anna Beispiel/ })).toContainText('Konto aktiv');
  await expect(tabelle.getByRole('row', { name: /stellv\. Vorsitz/ })).toContainText('Eingeladen am 29.11.2026');
  const david = tabelle.getByRole('row', { name: /Schriftwart & Kassenprüfer/ });
  await expect(david).toContainText('Kein Konto');

  await david.getByRole('button', { name: 'Einladen' }).click();
  const dialog = page.getByRole('dialog', { name: 'Einladung senden' });
  await expect(dialog).toContainText('David Schreiber · Schriftwart & Kassenprüfer');
  await expect(dialog).toContainText('david.schreiber@example.org');
  await dialog.getByRole('button', { name: 'Einladung senden' }).click();

  await expect(page.getByRole('status')).toHaveText('Einladung an david.schreiber@example.org gesendet.');
  expect(aufrufe).toEqual([{ mitglied_id: 'm-david', email: 'david.schreiber@example.org' }]);
  await expect(david).toContainText('Eingeladen am 30.11.2026');
  await expect(david.getByRole('button', { name: 'Erneut einladen' })).toBeVisible();
  await expect(page.getByText('Ein Amt ist noch unbesetzt?')).toHaveCount(0);
});

test('Nur Kassenwart eingetragen: Hinweis, wie weitere Vorstandsmitglieder dazukommen', async ({ page }) => {
  await angemeldet(page);
  await kontenNachbilden(page, { besetzung: BESETZUNG.filter(b => b.amt === 'kassenwart') });
  await page.goto('./#/einstellungen');
  const tabelle = page.locator('table.tabelle');
  await expect(tabelle.getByRole('row', { name: /Kassenwart Carla Kasse/ })).toContainText('Konto aktiv');
  await expect(tabelle.getByText('unbesetzt')).toHaveCount(3);
  await expect(page.getByRole('button', { name: /einladen/i })).toHaveCount(0);
  await expect(page.getByText('Ein Amt ist noch unbesetzt?')).toBeVisible();
});

test('Abbrechen sendet nichts', async ({ page }) => {
  await angemeldet(page, 'anna.beispiel@example.org', 'kassenwart');
  const aufrufe = await kontenNachbilden(page);
  await page.goto('./#/einstellungen');
  await page.getByRole('button', { name: 'Einladen', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Abbrechen' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await page.keyboard.press('Escape');
  expect(aufrufe).toHaveLength(0);
});

test('Fehler der Edge Function wird verständlich gemeldet', async ({ page }) => {
  await angemeldet(page, 'anna.beispiel@example.org', 'kassenwart');
  await kontenNachbilden(page, { antwort: { status: 429, json: { fehler: 'zu-viele' } } });
  await page.goto('./#/einstellungen');
  await page.getByRole('button', { name: 'Einladen', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Einladung senden' }).click();
  await expect(page.getByRole('alert')).toHaveText('Zu viele Einladungen in kurzer Zeit. Bitte später erneut versuchen.');
  await page.getByRole('button', { name: 'Meldung schließen' }).click();
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('Kassenwart sieht die Besetzung ohne Konto-Spalte und ohne Einladen', async ({ page }) => {
  await angemeldet(page);
  await kontenNachbilden(page, { darf: false });
  await page.goto('./#/einstellungen');
  await expect(page.getByText('Konten verwalten und einladen können Vorsitz')).toBeVisible();
  await expect(page.locator('table.tabelle th')).toHaveText(['Amt', 'Person', 'im Amt seit', 'Vorsitz', 'stellv. Vorsitz', 'Kassenwart', 'Schriftwart & Kassenprüfer']);
  await expect(page.getByRole('button', { name: /einladen/i })).toHaveCount(0);
  await expect(page.getByText('Ein Amt ist noch unbesetzt?')).toHaveCount(0);
});

test('mobil: Karten je Amt mit Einladen', async ({ page }) => {
  await angemeldet(page, 'anna.beispiel@example.org', 'kassenwart');
  await kontenNachbilden(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('./#/einstellungen');
  await expect(page.locator('table.tabelle')).toBeHidden();
  await expect(page.locator('.amtkarte')).toHaveCount(4);
  await page.locator('.amtkarte').filter({ hasText: 'David Schreiber' }).getByRole('button', { name: 'Einladen' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
