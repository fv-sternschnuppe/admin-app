import { expect, test } from '@playwright/test';

test('Startseite zeigt Verein und Version', async ({ page }) => {
  const fehler = [];
  page.on('pageerror', e => fehler.push(e.message));
  page.on('console', m => { if (m.type() === 'error') fehler.push(m.text()); });

  await page.goto('./');
  await expect(page).toHaveTitle('Förderverein Sternschnuppe – Verwaltung');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Förderverein Sternschnuppe Wildeshausen');
  await expect(page.getByTestId('version')).toContainText(/Version \d+\.\d+\.\d+/);
  await expect(page.getByRole('link', { name: 'Roadmap ansehen' })).toHaveAttribute('href', /ROADMAP\.md$/);
  // Content-Security-Policy darf nichts blockieren
  expect(fehler).toEqual([]);
});

test('Build setzt eine Content-Security-Policy', async ({ page }) => {
  await page.goto('./');
  const csp = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
  expect(csp).toContain("default-src 'self'");
});

test('mobil ohne waagerechtes Scrollen', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('./');
  const breite = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(breite).toBeLessThanOrEqual(360);
});
