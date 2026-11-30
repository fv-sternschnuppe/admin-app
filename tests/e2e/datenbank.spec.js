import { expect, test } from '@playwright/test';
import { angemeldet, SUPABASE, vereinNachbilden } from './supabase.js';

test.beforeEach(async ({ page }) => { await angemeldet(page); });

test('Übersicht zeigt den Verein aus der Datenbank', async ({ page }) => {
  await vereinNachbilden(page, 'ok');
  const anfrage = page.waitForRequest(r => r.url().startsWith(`${SUPABASE}/rest/v1/verein`));
  await page.goto('./');
  const r = await anfrage;
  expect(r.headers()['apikey']).toBe('test-anon-key');
  const v = page.getByTestId('verbindung');
  await expect(v).toHaveAttribute('data-zustand', 'verbunden');
  await expect(v).toContainText('Verbunden: Förderverein Sternschnuppe Wildeshausen, Heidloge 16, 27793 Wildeshausen');
});

test('nicht erreichbare Datenbank wird gemeldet', async ({ page }) => {
  await vereinNachbilden(page, 'fehler');
  await page.goto('./');
  await expect(page.getByTestId('verbindung')).toHaveAttribute('data-zustand', 'fehler');
  await expect(page.getByTestId('verbindung')).toContainText('Nicht erreichbar');
});

test('während des Ladens steht „Verbindung wird aufgebaut“', async ({ page }) => {
  await vereinNachbilden(page, 'haengt');
  await page.goto('./');
  await expect(page.getByTestId('verbindung')).toContainText('Verbindung wird aufgebaut');
});

test('CSP erlaubt die Supabase-Adresse für Verbindungen', async ({ page }) => {
  await vereinNachbilden(page);
  await page.goto('./');
  const csp = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
  expect(csp).toContain(`connect-src 'self' ${SUPABASE};`);
});
