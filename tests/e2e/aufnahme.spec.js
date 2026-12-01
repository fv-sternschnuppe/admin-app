import { expect, test } from '@playwright/test';
import { angemeldet, aufnahmeNachbilden, mitgliederNachbilden, vereinNachbilden } from './supabase.js';

test.beforeEach(async ({ page }) => {
  await vereinNachbilden(page, 'ok', { vertreten_durch: 'Anna Beispiel (Vorsitz), Ben Muster (stellv. Vorsitz)' });
  await angemeldet(page);
  await mitgliederNachbilden(page);
});

test('Reiter „Aufnahme“ mit Zahl, Liste mit Stand und nächstem Schritt', async ({ page }) => {
  await aufnahmeNachbilden(page);
  await page.goto('./#/mitglieder');
  await expect(page.locator('nav.navi').getByRole('link', { name: /Mitglieder/ })).toContainText('2');
  await page.getByRole('link', { name: /^Aufnahme/ }).click();
  await expect(page).toHaveURL(/#\/mitglieder\/aufnahme$/);
  const tabelle = page.locator('table.tabelle');
  await expect(tabelle.getByRole('row', { name: /Sonja Sonnenschein/ })).toContainText('beantragt');
  await expect(tabelle.getByRole('row', { name: /Emil Regenbogen/ })).toContainText('angenommen am 25.11.2026');
  await expect(tabelle.getByRole('row', { name: /Rita Regenschirm/ })).toContainText('Löschung ab 22.05.2027');
});

test('Annehmen mit Beschlussdatum und Form', async ({ page }) => {
  const geschrieben = await aufnahmeNachbilden(page);
  await page.goto('./#/mitglieder/aufnahme/a-sonja');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sonja Sonnenschein');
  await page.getByRole('button', { name: 'Annehmen' }).click();
  const dialog = page.getByRole('dialog', { name: 'Antrag annehmen' });
  await dialog.getByLabel('Beschluss des Vorstands am').fill('2026-11-30');
  await dialog.getByText('im Umlauf').click();
  await dialog.getByRole('button', { name: 'Annehmen' }).click();
  await expect(dialog).toBeHidden();
  expect(geschrieben[0]).toEqual({ methode: 'PATCH', id: 'a-sonja', inhalt: { status: 'aufgenommen', beschluss_am: '2026-11-30', beschluss_form: 'umlauf' } });
});

test('Ablehnen ohne Begründung; Fehler der Datenbank verständlich', async ({ page }) => {
  const geschrieben = await aufnahmeNachbilden(page, { schritt: { status: 400, json: { code: '23514', message: 'x' } } });
  await page.goto('./#/mitglieder/aufnahme/a-sonja');
  await page.getByRole('button', { name: 'Ablehnen' }).click();
  const dialog = page.getByRole('dialog', { name: 'Antrag ablehnen' });
  await expect(dialog).toContainText('Eine Begründung ist nicht nötig');
  await expect(dialog.getByLabel(/Begründung|Grund|Vermerk/)).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Ablehnen' }).click();
  await expect(dialog.getByRole('alert')).toContainText('passt nicht');
  expect(geschrieben[0].inhalt.status).toBe('abgelehnt');
});

test('Aufnahmebestätigung drucken und Aushändigung eintragen → Mitglied', async ({ page }) => {
  const geschrieben = await aufnahmeNachbilden(page);
  await page.goto('./#/mitglieder/aufnahme/a-emil');
  await page.getByRole('link', { name: 'Bestätigung drucken' }).click();
  const brief = page.getByRole('article', { name: 'Bestätigung der Aufnahme' });
  await expect(brief).toContainText('Guten Tag Emil Regenbogen,');
  await expect(brief).toContainText('vom 20.11.2026 am 25.11.2026 angenommen');
  await expect(brief).toContainText('Anna Beispiel (Vorsitz), Ben Muster (stellv. Vorsitz)');
  await page.getByRole('link', { name: 'Zurück zum Antrag' }).click();
  await page.getByRole('button', { name: 'Aushändigung eintragen' }).click();
  const dialog = page.getByRole('dialog', { name: 'Aushändigung eintragen' });
  await dialog.getByLabel('Ausgehändigt am').fill('2026-11-30');
  await dialog.getByRole('button', { name: /Eintragen/ }).click();
  await expect(page).toHaveURL(/#\/mitglieder\/a-emil$/);
  expect(geschrieben[0].inhalt).toEqual({ status: 'aktiv', ausgehaendigt_am: '2026-11-30', eingetreten_am: '2026-11-30', aushaendigung_art: 'persoenlich' });
});

test('Bestätigung erst nach der Annahme', async ({ page }) => {
  await aufnahmeNachbilden(page);
  await page.goto('./#/mitglieder/aufnahme/a-rita/bestaetigung');
  await expect(page.getByText('erst, wenn der Vorstand den Antrag angenommen hat')).toBeVisible();
  await expect(page.getByRole('article')).toHaveCount(0);
});

test('Antrag erfassen: Eingang statt Eintritt, Status „beantragt“', async ({ page }) => {
  const geschrieben = await aufnahmeNachbilden(page);
  await page.goto('./#/mitglieder/aufnahme');
  await page.getByRole('link', { name: 'Antrag erfassen' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Antrag erfassen');
  await expect(page.getByLabel('Mitglied seit')).toHaveCount(0);
  await page.getByLabel('Vorname').fill('Sonja');
  await page.getByLabel('Nachname').fill('Sonnenschein');
  await page.getByLabel('Straße und Hausnummer').fill('Sonnenallee 1');
  await page.getByLabel('PLZ').fill('27793');
  await page.getByLabel('Ort').fill('Wildeshausen');
  await page.getByRole('radio', { name: 'E-Mail' }).check();
  await page.getByLabel(/Datenschutzhinweise/).check();
  // Beitrag laut Antrag (B2c): vorbelegt mit dem Mindestbeitrag, nicht darunter
  const beitrag = page.getByLabel('Beitrag je Beitragsjahr laut Antrag');
  await expect(beitrag).toHaveValue('12,00');
  await expect(page.getByText('Mindestens 12,00 € (§ 5 Abs. 1–2). Steht im Antrag nichts, den Mindestbeitrag eintragen.')).toBeVisible();
  await beitrag.fill('10');
  await page.getByRole('button', { name: 'Antrag speichern' }).click();
  await expect(page.getByRole('alert')).toContainText('Beitrag: mindestens 12,00 € je Beitragsjahr (§ 5 Abs. 1–2).');
  expect(geschrieben).toHaveLength(0);
  await beitrag.fill('36');
  await page.getByRole('button', { name: 'Antrag speichern' }).click();
  await expect(page).toHaveURL(/#\/mitglieder\/aufnahme\/a-neu$/);
  expect(geschrieben[0].inhalt).toMatchObject({ status: 'beantragt', antrag_form: 'email', datenschutzhinweis: true, nachname: 'Sonnenschein', antrag_beitrag: 3600 });
  expect(geschrieben[0].inhalt).not.toHaveProperty('eingetreten_am');
});

test('Antrag: Beitrag laut Antrag; Altfall ohne Angabe', async ({ page }) => {
  await aufnahmeNachbilden(page);
  await page.goto('./#/mitglieder/aufnahme/a-sonja');
  const box = page.locator('section.box').filter({ has: page.getByRole('heading', { name: /^Beitrag/ }) });
  await expect(box).toContainText('24,00 € je Beitragsjahr');
  await expect(box).toContainText('erklärt am 28.11.2026');
  await expect(box).toContainText('Beitrittsmonat – steht mit der Aushändigung fest');
  await expect(box).toContainText('Wird übernommen, wenn der Antrag zur Mitgliedschaft führt');
  await page.goto('./#/mitglieder/aufnahme/a-emil');
  await expect(page.locator('section.box').filter({ has: page.getByRole('heading', { name: /^Beitrag/ }) })).toContainText('nicht angegeben');
});
