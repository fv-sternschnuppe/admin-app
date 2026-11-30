import { expect, test } from '@playwright/test';
import { angemeldet, CARLA, vereinNachbilden } from './supabase.js';

test.beforeEach(async ({ page }) => { await vereinNachbilden(page); });

test('Vorstand: Name und Amt in der Kopfzeile, Begrüßung mit Vornamen, volle Navigation', async ({ page }) => {
  await angemeldet(page, CARLA, 'kassenwart');
  await page.clock.setFixedTime(new Date('2026-11-30T19:00:00Z'));
  await page.goto('./');
  await expect(page.locator('.person-name')).toHaveText('Carla KasseKassenwart · Vorstand');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Guten Abend, Carla');
  await expect(page.getByTestId('rollen-hinweis')).toHaveCount(0);
  await expect(page.locator('nav.navi')).toBeVisible();
  await page.locator('nav.navi').getByRole('link', { name: 'Kasse' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Kasse');
});

test('Administrator ohne Amt: Hinweis, volle Navigation', async ({ page }) => {
  await angemeldet(page, 'admin@example.org', 'admin');
  await page.goto('./');
  await expect(page.locator('.person-name')).toHaveText('admin@example.orgAdministrator');
  await expect(page.getByTestId('rollen-hinweis')).toContainText('als Administrator angemeldet');
  await expect(page.locator('nav.navi')).toBeVisible();
});

test('Mitglied ohne Amt: nur Übersicht, keine Verwaltung', async ({ page }) => {
  await angemeldet(page, 'emil.regenbogen@example.org', 'mitglied');
  await page.goto('./');
  await expect(page.locator('.person-name')).toHaveText('Emil RegenbogenMitglied');
  await expect(page.getByRole('heading', { level: 1 })).toContainText(', Emil');
  await expect(page.getByTestId('rollen-hinweis')).toContainText('Die Verwaltung ist dem Vorstand vorbehalten');
  await expect(page.locator('nav')).toHaveCount(0);
  await page.goto('./#/kasse');
  await expect(page).toHaveURL(/#\/$/);
  await page.goto('./#/impressum');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Impressum');
});

test('ausgetretenes Mitglied mit beendetem Amt gilt nicht als Vorstand', async ({ page }) => {
  await angemeldet(page, 'david.schreiber@example.org', 'ehemalig');
  await page.goto('./');
  await expect(page.locator('.person-name')).toHaveText('David SchreiberMitglied');
  await expect(page.locator('nav')).toHaveCount(0);
});

test('Konto ohne Mitglied: Hinweis, an den Vorstand zu wenden', async ({ page }) => {
  await angemeldet(page, 'fremd@example.org', 'ohne-mitglied');
  await page.goto('./#/mitglieder');
  await expect(page).toHaveURL(/#\/$/);
  await expect(page.locator('.person-name')).toHaveText('fremd@example.orgKonto ohne Zuordnung');
  await expect(page.getByTestId('rollen-hinweis')).toContainText('noch keinem Mitglied zugeordnet');
});

test('Rolle nicht ladbar: Hinweis, keine Verwaltung', async ({ page }) => {
  await angemeldet(page, CARLA, 'fehler');
  await page.goto('./');
  await expect(page.getByTestId('rollen-hinweis')).toContainText('konnte nicht geladen werden');
  await expect(page.locator('nav')).toHaveCount(0);
});

test('mobil ohne Verwaltung: Abmelden direkt in der Kopfzeile', async ({ page }) => {
  await angemeldet(page, 'emil.regenbogen@example.org', 'mitglied');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('./');
  await page.getByRole('button', { name: 'Abmelden' }).click();
  await expect(page).toHaveURL(/#\/anmelden$/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
