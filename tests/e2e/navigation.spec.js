import { expect, test } from '@playwright/test';
import { angemeldet, vereinNachbilden } from './supabase.js';

test.beforeEach(async ({ page }) => { await vereinNachbilden(page); await angemeldet(page); });

test.describe('Desktop', () => {
  test('Navigation links führt zu allen Bereichen, aktueller Bereich ist markiert', async ({ page }) => {
    await page.goto('./');
    const navi = page.locator('nav.navi');
    await expect(navi.getByRole('link', { name: 'Übersicht' })).toHaveAttribute('aria-current', 'page');

    await navi.getByRole('link', { name: 'Mitglieder' }).click();
    await expect(page).toHaveURL(/#\/mitglieder$/);
    await expect(page).toHaveTitle('Mitglieder – Förderverein Sternschnuppe – Verwaltung');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Mitglieder');
    await expect(page.getByText('Verein › Mitglieder')).toBeVisible();
    await expect(navi.getByRole('link', { name: 'Mitglieder' })).toHaveAttribute('aria-current', 'page');
    await expect(navi.getByRole('link', { name: 'Übersicht' })).not.toHaveAttribute('aria-current');

    await navi.getByRole('link', { name: 'Kasse' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Kasse');
    await navi.getByRole('link', { name: 'Spenden' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Spenden');
    await navi.getByRole('link', { name: 'Förderung' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Förderung');
    await navi.getByRole('link', { name: 'Vorstand & MV' }).click();
    await expect(page.getByText('kommt mit Schritt V2')).toBeVisible();
    await navi.getByRole('link', { name: 'Satzung' }).click();
    await expect(page.getByRole('link', { name: 'Satzung lesen' })).toHaveAttribute('href', /SATZUNG\.md$/);
  });

  test('Navigation unten ist ausgeblendet', async ({ page }) => {
    await page.goto('./');
    await expect(page.locator('nav.unten-navi')).toBeHidden();
  });

  test('„Zum Inhalt springen“ ist per Tastatur erreichbar', async ({ page }) => {
    await page.goto('./');
    await page.keyboard.press('Tab');
    const link = page.getByRole('link', { name: 'Zum Inhalt springen' });
    await expect(link).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('#inhalt')).toBeFocused();
  });
});

test.describe('mobil', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test('ohne waagerechtes Scrollen, Navigation unten statt links', async ({ page }) => {
    await page.goto('./');
    await expect(page.locator('nav.navi')).toBeHidden();
    await expect(page.locator('nav.unten-navi')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  });

  test('„Mehr“ öffnet die weiteren Bereiche, Escape schließt', async ({ page }) => {
    await page.goto('./');
    const unten = page.locator('nav.unten-navi');
    await unten.getByRole('link', { name: 'Kasse' }).click();
    await expect(unten.getByRole('link', { name: 'Kasse' })).toHaveAttribute('aria-current', 'page');

    await unten.getByRole('button', { name: 'Mehr' }).click();
    const blatt = page.getByRole('dialog', { name: 'Weitere Bereiche' });
    await expect(blatt).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(blatt).toBeHidden();

    await unten.getByRole('button', { name: 'Mehr' }).click();
    await blatt.getByRole('link', { name: 'Spenden' }).click();
    await expect(blatt).toBeHidden();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Spenden');
    // Bereich aus „Mehr“ aktiv → „Mehr“ markiert
    await expect(unten.getByRole('button', { name: 'Mehr' })).toHaveAttribute('aria-current', 'page');
  });
});
