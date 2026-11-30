import { expect, test } from '@playwright/test';
import { angemeldet, mitgliederNachbilden, vereinNachbilden } from './supabase.js';

test.beforeEach(async ({ page }) => { await vereinNachbilden(page); });

test('Liste: aktuelle Mitglieder, Zusammenfassung, Suche und Filter', async ({ page }) => {
  await angemeldet(page);
  await mitgliederNachbilden(page);
  await page.goto('./#/mitglieder');
  const tabelle = page.locator('table.tabelle');
  await expect(tabelle.getByRole('row')).toHaveCount(5);
  await expect(page.getByText('4 aktuelle Mitglieder, davon 3 stimmberechtigt')).toBeVisible();
  await expect(tabelle.getByRole('row', { name: /Anna Beispiel/ })).toContainText('Vorsitz');
  await expect(tabelle.getByRole('row', { name: /Emil Regenbogen/ })).toContainText('nein · Alter offen');
  await expect(tabelle.getByRole('row', { name: /Bäckerei Krümel GmbH/ })).toContainText('Ansprechperson: Klara Krümel');

  await page.getByRole('searchbox').fill('regen');
  await page.getByRole('group', { name: 'Status' }).getByRole('button', { name: 'alle' }).click();
  await expect(tabelle.getByRole('row')).toHaveCount(3);
  await expect(tabelle.getByRole('row', { name: /Rita Regenschirm/ })).toContainText('ausgetreten 25.11.2026');
  await page.getByRole('button', { name: 'Filter zurücksetzen' }).click();
  await expect(tabelle.getByRole('row')).toHaveCount(5);
  await page.getByRole('group', { name: 'stimmberechtigt' }).getByRole('button', { name: 'nein' }).click();
  await expect(page.getByText('1 aktuelles Mitglied, davon 0 stimmberechtigt')).toBeVisible();
  await page.getByRole('group', { name: 'Status' }).getByRole('button', { name: 'ehemalig' }).click();
  await page.getByRole('group', { name: 'stimmberechtigt' }).getByRole('button', { name: 'egal' }).click();
  await expect(page.getByText('1 ehemaliges Mitglied, davon 0 stimmberechtigt')).toBeVisible();
});

test('Detail mit Kontakt, Stimmrecht und Verlauf', async ({ page }) => {
  await angemeldet(page);
  await mitgliederNachbilden(page);
  await page.goto('./#/mitglieder');
  await page.getByRole('link', { name: 'Emil Regenbogen' }).first().click();
  await expect(page).toHaveURL(/#\/mitglieder\/m-emil$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Emil Regenbogen');
  await expect(page.getByText('Regenbogenweg 7')).toBeVisible();
  await expect(page.getByText('nein – Volljährigkeit nicht angegeben')).toBeVisible();
  const verlauf = page.locator('ol.verlauf');
  await expect(verlauf.getByRole('listitem')).toHaveCount(2);
  await expect(verlauf.getByRole('listitem').first()).toContainText('E-Mail: emil.r@example.org → emil.regenbogen@example.org');
  await expect(verlauf.getByRole('listitem').first()).toContainText('Carla Kasse');
  await expect(verlauf.getByRole('listitem').last()).toContainText('Administrator (SQL Editor)');
});

test('Anlegen: Prüfungen am Feld und oben, dann speichern', async ({ page }) => {
  await angemeldet(page);
  const geschrieben = await mitgliederNachbilden(page);
  await page.goto('./#/mitglieder');
  await page.getByRole('link', { name: 'Mitglied anlegen' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Mitglied anlegen');
  await page.getByLabel('Vorname').fill('Sonja');
  await page.getByLabel('PLZ').fill('2779');
  await page.getByRole('button', { name: 'Speichern' }).click();
  const liste = page.getByRole('alert');
  await expect(liste).toContainText('Nachname fehlt.');
  await expect(liste).toContainText('PLZ hat fünf Ziffern.');
  await expect(page.getByLabel('Nachname')).toHaveAttribute('aria-invalid', 'true');
  expect(geschrieben).toHaveLength(0);

  await page.getByLabel('Nachname').fill('Sonnenschein');
  await page.getByLabel('Straße und Hausnummer').fill('Sonnenallee 1');
  await page.getByLabel('PLZ').fill('27793');
  await page.getByLabel('Ort').fill('Wildeshausen');
  await page.getByLabel(/volljährig/).check();
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(page).toHaveURL(/#\/mitglieder\/m-neu$/);
  expect(geschrieben[0].methode).toBe('POST');
  expect(geschrieben[0].inhalt).toMatchObject({ art: 'natuerlich', vorname: 'Sonja', nachname: 'Sonnenschein', plz: '27793', volljaehrig: true, organisation: null });
});

test('Bearbeiten als Kassenwart: Eintritt gesperrt, Organisation, Fehler der Datenbank', async ({ page }) => {
  await angemeldet(page);
  const geschrieben = await mitgliederNachbilden(page, { speichern: { status: 403, json: { code: '42501', message: 'x' } } });
  await page.goto('./#/mitglieder/m-kruemel/bearbeiten');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Mitglied bearbeiten');
  await expect(page.getByLabel('Name der Organisation')).toHaveValue('Bäckerei Krümel GmbH');
  await expect(page.getByLabel('Mitglied seit')).toBeDisabled();
  await expect(page.getByText('Ein- und Austritt ändern nur Vorsitz')).toBeVisible();
  await page.getByLabel('Telefon').fill('0000 654321');
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(page.getByRole('alert')).toContainText('Keine Berechtigung');
  expect(geschrieben[0]).toMatchObject({ methode: 'PATCH', inhalt: { telefon: '0000 654321', ansprechperson: 'Klara Krümel', vorname: null } });
});

test('Bearbeiten: E-Mail eines Amtsträgers für den Kassenwart gesperrt', async ({ page }) => {
  await angemeldet(page);
  await mitgliederNachbilden(page);
  await page.goto('./#/mitglieder/m-anna/bearbeiten');
  await expect(page.getByLabel('E-Mail')).toBeDisabled();
  await expect(page.getByText('Die E-Mail eines Amtsträgers ändern nur')).toBeVisible();
});

test('Bearbeiten → Neu: leeres Formular; „volljährig nicht angegeben“ bleibt beim Speichern', async ({ page }) => {
  await angemeldet(page);
  const geschrieben = await mitgliederNachbilden(page);
  await page.goto('./#/mitglieder/m-emil/bearbeiten');
  await expect(page.getByLabel('Nachname')).toHaveValue('Regenbogen');
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(page).toHaveURL(/#\/mitglieder\/m-emil$/);
  expect(geschrieben[0].inhalt.volljaehrig).toBeNull();
  await page.goto('./#/mitglieder/m-emil/bearbeiten');
  await expect(page.getByLabel('Nachname')).toHaveValue('Regenbogen');
  await page.goto('./#/mitglieder/neu');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Mitglied anlegen');
  await expect(page.getByLabel('Nachname')).toHaveValue('');
  await expect(page.getByLabel('E-Mail')).toHaveValue('');
});

test('mobil: Karten statt Tabelle', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await angemeldet(page);
  await mitgliederNachbilden(page);
  await page.goto('./#/mitglieder');
  await expect(page.locator('table.tabelle')).toBeHidden();
  await expect(page.locator('a.mkarte')).toHaveCount(4);
  await page.locator('a.mkarte', { hasText: 'Emil Regenbogen' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Emil Regenbogen');
});

test('unbekanntes Mitglied', async ({ page }) => {
  await angemeldet(page);
  await mitgliederNachbilden(page);
  await page.goto('./#/mitglieder/gibt-es-nicht');
  await expect(page.getByText('Dieses Mitglied gibt es nicht (mehr).')).toBeVisible();
});
