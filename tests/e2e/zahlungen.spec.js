import { expect, test } from '@playwright/test';
import { angemeldet, mitgliederNachbilden, SUPABASE, vereinNachbilden } from './supabase.js';

/** Beispiel wie Mockup B3 (fiktiv, Stichtag 15.03.2027) */
/** @param {string} id @param {string} m @param {string} einzug @param {number} betrag */
const soll = (id, m, einzug, betrag) => ({ id, mitglied_id: m, beitragsjahr_beginn: '2026-11-01', faellig_am: '2026-11-01', einzug_am: einzug, betrag, angelegt_am: '2026-11-01T09:00:00Z', storniert_am: null, storno_grund: null });
/** @param {string} id @param {string} s @param {string} m @param {string} am @param {number} betrag @param {string} art @param {string | null} von @param {string | null} [grund] */
const zahlung = (id, s, m, am, betrag, art, von, grund = null) => ({
  id, sollstellung_id: s, mitglied_id: m, eingang_am: am, betrag, art, erfasst_am: `${am}T18:00:00Z`, erfasst_von_mitglied: von,
  storniert_am: grund ? `${am}T18:02:00Z` : null, storniert_von_mitglied: grund ? von : null, storno_grund: grund,
});
const DATEN = {
  mindestbeitraege: [], beitraege: [], nachlaesse: [],
  sollstellungen: [soll('s-emil', 'm-emil', '2026-11-01', 1200), soll('s-kruemel', 'm-kruemel', '2027-03-01', 12000), soll('s-anna', 'm-anna', '2026-11-01', 2400), soll('s-carla', 'm-carla', '2026-11-01', 1800)],
  zahlungen: [
    zahlung('z1', 's-kruemel', 'm-kruemel', '2027-03-10', 6000, 'ueberweisung', 'm-carla'),
    zahlung('z2', 's-kruemel', 'm-kruemel', '2027-03-08', 600, 'bar', 'm-carla', 'Tippfehler, 60 statt 6 €'),
    zahlung('z3', 's-anna', 'm-anna', '2026-11-05', 2400, 'ueberweisung', 'm-carla'),
    zahlung('z4', 's-carla', 'm-carla', '2026-11-03', 1800, 'ueberweisung', null),
  ],
};

/**
 * Tabellen nachbilden; liefert die geschriebenen Anfragen.
 * @param {import('@playwright/test').Page} page
 * @param {{ fehler?: { status: number, json: object } }} [o]
 */
async function nachbilden(page, o = {}) {
  /** @type {{ tabelle: string, methode: string, url: string, inhalt: any }[]} */
  const geschrieben = [];
  for (const tabelle of Object.keys(DATEN)) {
    await page.route(`${SUPABASE}/rest/v1/${tabelle}*`, route => {
      const req = route.request();
      if (req.method() === 'GET') {
        const id = new URL(req.url()).searchParams.get('mitglied_id')?.replace(/^eq\./, '');
        const zeilen = /** @type {any[]} */ (DATEN[/** @type {keyof typeof DATEN} */ (tabelle)]);
        return route.fulfill({ json: id ? zeilen.filter(z => z.mitglied_id === id) : zeilen });
      }
      geschrieben.push({ tabelle, methode: req.method(), url: req.url(), inhalt: req.postDataJSON() });
      if (o.fehler) return route.fulfill(o.fehler);
      return route.fulfill({ status: req.method() === 'POST' ? 201 : 200, json: req.method() === 'PATCH' ? [{ id: 'z1' }] : null });
    });
  }
  return geschrieben;
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-03-15T12:00:00+01:00'));
  await vereinNachbilden(page);
});

test('Beiträge → Zahlungen: offene Beiträge, Stand, Summen, Filter', async ({ page }) => {
  await angemeldet(page);
  await mitgliederNachbilden(page);
  await nachbilden(page);
  await page.goto('./#/beitraege');
  await page.getByRole('navigation', { name: 'Beiträge' }).getByRole('link', { name: 'Zahlungen' }).click();
  await expect(page).toHaveURL(/#\/beitraege\/zahlungen$/);
  await expect(page.locator('.kachel').filter({ hasText: 'Offen' }).first()).toContainText('72,00 €');
  await expect(page.locator('.kachel').filter({ hasText: 'Offen' }).first()).toContainText('2 Beitragsjahre · davon 1 teilweise bezahlt');
  await expect(page.locator('.kachel').filter({ hasText: 'Im Rückstand seit mehr als 3 Monaten' })).toContainText('1');
  await expect(page.locator('.kachel').filter({ hasText: 'Eingegangen 2027' })).toContainText('60,00 €');
  const tabelle = page.locator('table.tabelle');
  await expect(tabelle.getByRole('row', { name: /Emil Regenbogen/ })).toContainText('im Rückstand');
  await expect(tabelle.getByRole('row', { name: /Emil Regenbogen/ })).toContainText('seit 01.11.2026 (4 Monate)');
  const kruemel = tabelle.getByRole('row', { name: /Bäckerei Krümel GmbH/ });
  await expect(kruemel).toContainText('teilweise bezahlt');
  await expect(kruemel).toContainText('fällig 01.11.2026 · Einzug 01.03.2027');
  await expect(kruemel).toContainText('offen seit Einzug 01.03.2027');
  await expect(tabelle.getByRole('row', { name: /2 Beitragsjahre/ })).toContainText('132,00 €');
  await expect(tabelle.getByRole('row', { name: /2 Beitragsjahre/ })).toContainText('72,00 €');
  await expect(page.getByRole('button', { name: 'Offen (2)' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Bezahlt (2)' }).click();
  await expect(tabelle.getByRole('row', { name: /Anna Beispiel/ })).toContainText('bezahlt am 05.11.2026');
  await expect(tabelle.getByRole('row', { name: /Emil Regenbogen/ })).toHaveCount(0);
});

test('Zahlung erfassen: vorbelegt, höchstens offen mit Hinweis auf Spende, Teilzahlung', async ({ page }) => {
  await angemeldet(page);
  await mitgliederNachbilden(page);
  const geschrieben = await nachbilden(page);
  await page.goto('./#/beitraege/zahlungen');
  await page.getByRole('button', { name: 'Zahlung erfassen: Emil Regenbogen' }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Zahlung erfassen' });
  await expect(dialog).toContainText('12,00 € von 12,00 €');
  const betrag = dialog.getByLabel('Betrag');
  await expect(betrag).toHaveValue('12,00');
  await expect(dialog.getByLabel('Eingang am')).toHaveValue('2027-03-15');
  await expect(dialog.getByRole('status')).toContainText('Danach: bezahlt');
  await betrag.fill('15');
  await expect(dialog).toContainText('Höchstens der offene Betrag (12,00 €).');
  await expect(dialog).toContainText('er ist eine Spende');
  await expect(dialog.getByRole('button', { name: 'Zahlung speichern' })).toBeDisabled();
  await betrag.fill('6');
  await expect(dialog.getByRole('status')).toContainText('Danach: teilweise bezahlt, offen 6,00 €');
  await dialog.getByLabel('bar').check();
  await dialog.getByRole('button', { name: 'Zahlung speichern' }).click();
  await expect(dialog).toBeHidden();
  expect(geschrieben.find(g => g.tabelle === 'zahlungen')?.inhalt).toEqual({ sollstellung_id: 's-emil', eingang_am: '2027-03-15', betrag: 600, art: 'bar' });
});

test('Zahlung erfassen: Ablehnung der Datenbank verständlich', async ({ page }) => {
  await angemeldet(page);
  await mitgliederNachbilden(page);
  await nachbilden(page, { fehler: { status: 400, json: { code: '23514', message: 'x' } } });
  await page.goto('./#/beitraege/zahlungen');
  await page.getByRole('button', { name: 'Zahlung erfassen: Emil Regenbogen' }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Zahlung erfassen' });
  await dialog.getByRole('button', { name: 'Zahlung speichern' }).click();
  await expect(dialog.getByRole('alert')).toContainText('Betrag höher als offen');
});

test('Schriftwart: Zahlungen lesen, nicht erfassen oder stornieren', async ({ page }) => {
  await angemeldet(page, 'david.schreiber@example.org', 'schriftwart');
  await mitgliederNachbilden(page);
  await nachbilden(page);
  await page.goto('./#/beitraege/zahlungen');
  await expect(page.locator('table.tabelle').getByRole('row', { name: /Emil Regenbogen/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Zahlung erfassen/ })).toHaveCount(0);
  await expect(page.getByText('Schriftwart und Kassenprüfer sehen Zahlungen')).toBeVisible();
  await page.goto('./#/mitglieder/m-kruemel');
  await expect(page.getByRole('button', { name: 'Stornieren' })).toHaveCount(0);
});

test('Mitglied: Stand und Zahlungen; Storno mit Grund', async ({ page }) => {
  await angemeldet(page);
  await mitgliederNachbilden(page);
  const geschrieben = await nachbilden(page);
  await page.goto('./#/mitglieder/m-kruemel');
  const box = page.locator('.zahlungen-am-mitglied');
  await expect(box).toContainText('teilweise bezahlt');
  await expect(box).toContainText('offen 60,00 €');
  await expect(box.getByRole('row', { name: /10\.03\.2027/ })).toContainText('erfasst von Carla Kasse');
  await expect(box.getByRole('row', { name: /08\.03\.2027/ })).toContainText('storniert: Tippfehler, 60 statt 6 €');
  await box.getByRole('row', { name: /10\.03\.2027/ }).getByRole('button', { name: 'Stornieren' }).click();
  const dialog = page.getByRole('dialog', { name: 'Zahlung stornieren?' });
  await expect(dialog).toContainText('nicht erstattet (§ 4 Abs. 5)');
  await expect(dialog.getByRole('button', { name: 'Stornieren' })).toBeDisabled();
  await dialog.getByLabel('Grund').fill('doppelt erfasst');
  await dialog.getByRole('button', { name: 'Stornieren' }).click();
  await expect(dialog).toBeHidden();
  const storno = geschrieben.find(g => g.tabelle === 'zahlungen' && g.methode === 'PATCH');
  expect(storno?.inhalt).toMatchObject({ storno_grund: 'doppelt erfasst' });
  expect(storno?.url).toContain('id=eq.z1');
  // eigene Zahlung (Carla) erfasst von einem Administratorkonto ohne Mitglied
  await page.goto('./#/mitglieder/m-carla');
  await expect(page.locator('.zahlungen-am-mitglied')).toContainText('erfasst von Administrator');
});
