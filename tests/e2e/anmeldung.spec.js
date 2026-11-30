import { expect, test } from '@playwright/test';
import { vereinNachbilden } from './supabase.js';

test.beforeEach(async ({ page }) => { await vereinNachbilden(page); });

test('Anmeldelink anfordern zeigt die Bestätigung, ohne die Adresse in die URL zu schreiben', async ({ page }) => {
  await page.clock.install();
  await page.goto('./#/anmelden');
  await expect(page).toHaveTitle('Anmelden – Förderverein Sternschnuppe – Verwaltung');
  await expect(page.locator('nav')).toHaveCount(0);

  await page.getByLabel('E-Mail-Adresse').fill('carla.kasse@example.org');
  await page.getByRole('button', { name: 'Anmeldelink senden' }).click();

  await expect(page).toHaveURL(/#\/anmelden\/gesendet$/);
  expect(page.url()).not.toContain('example.org');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Prüfe dein Postfach');
  await expect(page.getByText('Wenn carla.kasse@example.org eingeladen ist')).toBeVisible();
  await expect(page.getByRole('note')).toContainText('Es wurde keine E-Mail verschickt');

  const erneut = page.getByRole('button', { name: /Erneut senden/ });
  await expect(erneut).toBeDisabled();
  await expect(erneut).toHaveText('Erneut senden (60 s)');
  await page.clock.runFor(60_000);
  await expect(erneut).toBeEnabled();
  await expect(erneut).toHaveText('Erneut senden');

  await page.getByRole('link', { name: 'Andere Adresse verwenden' }).click();
  await expect(page.getByLabel('E-Mail-Adresse')).toHaveValue('carla.kasse@example.org');
});

test('Bestätigungsseite ohne Eingabe führt zurück zum Formular', async ({ page }) => {
  await page.goto('./#/anmelden/gesendet');
  await expect(page).toHaveURL(/#\/anmelden$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Anmelden');
});

test('ungültige Adresse wird nicht abgeschickt', async ({ page }) => {
  await page.goto('./#/anmelden');
  await page.getByLabel('E-Mail-Adresse').fill('keine-adresse');
  await page.getByRole('button', { name: 'Anmeldelink senden' }).click();
  await expect(page).toHaveURL(/#\/anmelden$/);
});

test('Impressum und Datenschutz sind erreichbar', async ({ page }) => {
  await page.goto('./#/anmelden');
  await page.getByRole('link', { name: 'Impressum' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Impressum');
  await expect(page.getByText('folgt mit Schritt G7')).toBeVisible();
  await page.goto('./#/datenschutz');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Datenschutz');
});
