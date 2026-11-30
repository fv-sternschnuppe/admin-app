import { expect, test } from '@playwright/test';
import { angemeldet, vereinNachbilden } from './supabase.js';

test.beforeEach(async ({ page }) => { await vereinNachbilden(page); await angemeldet(page); });

/** Sammelt Fehler im Browser (auch Verstöße gegen die Content-Security-Policy). */
function fehlerSammeln(page) {
  const fehler = [];
  page.on('pageerror', e => fehler.push(e.message));
  page.on('console', m => { if (m.type() === 'error') fehler.push(m.text()); });
  return fehler;
}

test('Übersicht zeigt Begrüßung, Datum und Version ohne Fehler', async ({ page }) => {
  const fehler = fehlerSammeln(page);
  await page.clock.setFixedTime(new Date('2026-11-29T19:00:00Z'));
  await page.goto('./');
  await expect(page).toHaveTitle('Förderverein Sternschnuppe – Verwaltung');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Guten Abend, Carla');
  await expect(page.getByText('Sonntag, 29. November 2026 · Geschäftsjahr 2026')).toBeVisible();
  await expect(page.locator('.navi-version')).toContainText(/Version \d+\.\d+\.\d+/);
  await expect(page.getByRole('link', { name: 'Roadmap ansehen' })).toHaveAttribute('href', /ROADMAP\.md$/);
  expect(fehler).toEqual([]);
});

test('Build setzt eine Content-Security-Policy', async ({ page }) => {
  await page.goto('./');
  const csp = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
  expect(csp).toContain("default-src 'self'");
});

test('unbekannte Adresse zeigt „Seite nicht gefunden“ mit Weg zurück', async ({ page }) => {
  await page.goto('./#/gibtsnicht');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Seite nicht gefunden');
  await page.getByRole('link', { name: 'Zur Übersicht' }).click();
  await expect(page).toHaveURL(/#\/$/);
});

test('dunkles Farbschema nach Systemeinstellung', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('./');
  const hell = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(hell).toBe('rgb(13, 17, 36)');
});
