import { expect, test } from '@playwright/test';
import { angemeldet, mitgliederNachbilden, SUPABASE, vereinNachbilden } from './supabase.js';

/** Beispiel wie Mockup B4 (fiktiv, Stichtag 15.06.2027, offizielle Test-IBAN) */
/** @param {string} id @param {string} m @param {string} beginn @param {string} einzug @param {number} betrag */
const soll = (id, m, beginn, einzug, betrag) => ({ id, mitglied_id: m, beitragsjahr_beginn: beginn, faellig_am: beginn, einzug_am: einzug, betrag, angelegt_am: `${beginn}T09:00:00Z`, storniert_am: null, storno_grund: null });
/** @param {string} id @param {string} s @param {string} m @param {string} am @param {number} betrag */
const zahlung = (id, s, m, am, betrag) => ({
  id, sollstellung_id: s, mitglied_id: m, eingang_am: am, betrag, art: 'ueberweisung', erfasst_am: `${am}T18:00:00Z`, erfasst_von_mitglied: 'm-carla',
  storniert_am: null, storniert_von_mitglied: null, storno_grund: null,
});
/** @param {string} id @param {string} schreiben @param {string} s @param {string} m @param {string} am @param {string} form @param {string} frist @param {number} offen */
const mahnung = (id, schreiben, s, m, am, form, frist, offen) => ({
  id, schreiben_id: schreiben, sollstellung_id: s, mitglied_id: m, gemahnt_am: am, form, frist_bis: frist, offen, erfasst_am: `${am}T18:40:00Z`,
  erfasst_von_mitglied: 'm-carla', storniert_am: null, storniert_von_mitglied: null, storno_grund: null,
});
const DATEN = {
  mindestbeitraege: [], beitraege: [], nachlaesse: [],
  sollstellungen: [
    soll('s-emil', 'm-emil', '2026-12-01', '2026-12-01', 2400),
    soll('s-kruemel', 'm-kruemel', '2026-11-01', '2027-03-01', 12000),
    soll('s-anna', 'm-anna', '2027-06-01', '2027-06-01', 1200),
    soll('s-rita', 'm-rita', '2026-11-01', '2026-11-01', 1200),
    soll('s-carla', 'm-carla', '2026-11-01', '2026-11-01', 1800),
  ],
  zahlungen: [zahlung('z1', 's-kruemel', 'm-kruemel', '2027-03-10', 6000), zahlung('z2', 's-carla', 'm-carla', '2026-11-03', 1800)],
  mahnungen: [
    mahnung('ma1', 'sch-emil', 's-emil', 'm-emil', '2027-03-20', 'brief', '2027-04-03', 2400),
    mahnung('ma2', 'sch-rita', 's-rita', 'm-rita', '2027-03-15', 'email', '2027-03-29', 1200),
  ],
};

/**
 * Tabellen nachbilden; liefert die geschriebenen Anfragen.
 * @param {import('@playwright/test').Page} page
 * @param {{ fehler?: { status: number, json: object }, iban?: string | null }} [o]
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
      return route.fulfill({ status: req.method() === 'POST' ? 201 : 200, json: req.method() === 'PATCH' ? [{ id: 'ma1' }] : null });
    });
  }
  const iban = o.iban === undefined ? 'DE02120300000000202051' : o.iban;
  await page.route(`${SUPABASE}/rest/v1/verein_intern*`, route => route.fulfill({ json: [{ iban, kontoinhaber: null, kreditinstitut: null }] }));
  return geschrieben;
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-06-15T12:00:00+02:00'));
  await vereinNachbilden(page);
});

test('Beiträge → Mahnungen: Rückstände, Stand der Mahnung, Hinweis zum Ausschluss', async ({ page }) => {
  await angemeldet(page);
  await mitgliederNachbilden(page);
  await nachbilden(page);
  await page.goto('./#/beitraege/zahlungen');
  await page.getByRole('navigation', { name: 'Beiträge' }).getByRole('link', { name: 'Mahnungen' }).click();
  await expect(page).toHaveURL(/#\/beitraege\/mahnungen$/);
  await expect(page.locator('.kachel').first()).toContainText('108,00 €');
  await expect(page.locator('.kachel').first()).toContainText('4 Mitglieder');
  await expect(page.locator('.kachel').filter({ hasText: 'Noch nicht gemahnt' })).toContainText('2');
  await expect(page.locator('.kachel').filter({ hasText: 'Ausschluss möglich' })).toContainText('1');
  const tabelle = page.locator('table.mahnliste');
  const zeilen = tabelle.locator('tbody tr');
  // zuerst „Ausschluss möglich“, dann ungemahnt
  await expect(zeilen.first()).toContainText('Emil Regenbogen');
  const emil = zeilen.filter({ hasText: 'Emil Regenbogen' });
  await expect(emil).toContainText('im Rückstand seit 01.12.2026 · 6 Monate');
  await expect(emil).toContainText('gemahnt 20.03.2027');
  await expect(emil).toContainText('Brief · Frist 03.04.2027');
  await expect(emil).toContainText('Ausschluss möglich');
  await expect(emil).toContainText('seit 02.06.2027');
  await expect(emil.getByRole('link', { name: 'Mahnung erstellen: Emil Regenbogen' })).toHaveText('Erneut mahnen');
  const kruemel = zeilen.filter({ hasText: 'Bäckerei Krümel GmbH' });
  await expect(kruemel).toContainText('noch nicht gemahnt');
  await expect(kruemel).toContainText('teilweise bezahlt');
  await expect(kruemel).toContainText('60,00 €');
  await expect(kruemel).toContainText('frühestens ab 02.09.2027, nur nach Mahnung');
  await expect(kruemel.getByRole('link', { name: 'Mahnung erstellen: Bäckerei Krümel GmbH' })).toHaveText('Mahnen');
  // vier Wochen nach Einzug noch nicht erreicht
  const anna = zeilen.filter({ hasText: 'Anna Beispiel' });
  await expect(anna).toContainText('mahnbar ab 29.06.2027');
  await expect(anna.getByRole('link')).toHaveCount(1);
  // nach dem Austritt kein Ausschluss mehr (F25)
  const rita = zeilen.filter({ hasText: 'Rita Regenschirm' });
  await expect(rita).toContainText('ausgetreten 25.11.2026');
  await expect(rita).toContainText('kein Ausschluss mehr; Beitrag bleibt (F25)');
  await expect(zeilen.filter({ hasText: 'Carla Kasse' })).toHaveCount(0);
  await expect(page.locator('tr.summe')).toContainText('4 Mitglieder im Rückstand');
  await expect(page.getByText('Stichtag heute (15.06.2027)')).toBeVisible();
});

test('Mahnung erstellen: Brief mit Vorschau, Drucken, als gemahnt eintragen', async ({ page }) => {
  await angemeldet(page);
  await mitgliederNachbilden(page);
  const geschrieben = await nachbilden(page);
  await page.goto('./#/beitraege/mahnungen');
  await page.getByRole('link', { name: 'Mahnung erstellen: Bäckerei Krümel GmbH' }).click();
  await expect(page).toHaveURL(/#\/beitraege\/mahnungen\/m-kruemel$/);
  await expect(page.getByRole('heading', { name: 'Mahnung erstellen' })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: /Nov 2026 – Okt 2027 · 60,00 €/ })).toBeChecked();
  await expect(page.getByLabel('Zahlungsfrist')).toHaveValue('2027-06-29');
  await expect(page.getByRole('radio', { name: 'Brief' })).toBeChecked();
  const vorschau = page.locator('.vorschau-brief');
  await expect(vorschau).toContainText('Guten Tag Klara Krümel,');
  await expect(vorschau).toContainText('November 2026 – Oktober 2027');
  await expect(vorschau).toContainText('01.03.2027');
  await expect(vorschau).toContainText('Bitte überweisen Sie 60,00 € bis zum 29.06.2027');
  await expect(vorschau).toContainText('DE02 1203 0000 0000 2020 51');
  await expect(vorschau).toContainText('Mitgliedsbeitrag Nov 2026 – Okt 2027, Bäckerei Krümel GmbH');
  await expect(vorschau).toContainText('§ 4 Abs. 9');
  await expect(vorschau).toContainText('Hinweis nach § 4 Abs. 3');
  // Brief zum Drucken
  await page.getByRole('button', { name: 'Brief drucken' }).click();
  const brief = page.getByRole('article', { name: 'Mahnung: Mitgliedsbeitrag' });
  await expect(brief).toContainText('Backstube 1');
  await expect(brief).toContainText('60,00 €');
  await expect(brief).toContainText('Mit freundlichen Grüßen');
  await page.getByRole('button', { name: 'Zurück zur Mahnung' }).click();
  // Frist vor dem Mahndatum
  await page.getByLabel('Zahlungsfrist').fill('2027-06-15');
  await expect(page.getByText('Die Frist muss nach dem Datum der Mahnung liegen.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Als gemahnt eintragen' })).toBeDisabled();
  await page.getByLabel('Zahlungsfrist').fill('2027-06-30');
  // eintragen
  await page.getByRole('button', { name: 'Als gemahnt eintragen' }).click();
  const dialog = page.getByRole('dialog', { name: 'Als gemahnt eintragen' });
  await expect(dialog).toContainText('Bäckerei Krümel GmbH');
  await expect(dialog.getByLabel('Gemahnt am')).toHaveValue('2027-06-15');
  await expect(dialog).toContainText('Ausschluss wegen Rückstands möglich ab 02.09.2027, wenn bis dahin nicht bezahlt (sechs Monate ab Einzug 01.03.2027, F26).');
  await dialog.getByLabel('Gemahnt am').fill('2027-03-20');
  await expect(dialog).toContainText('Frühestens 4 Wochen nach dem Einzug (ab 29.03.2027).');
  await expect(dialog.getByRole('button', { name: 'Eintragen' })).toBeDisabled();
  await dialog.getByLabel('Gemahnt am').fill('2027-06-14');
  await dialog.getByRole('button', { name: 'Eintragen' }).click();
  await expect(page).toHaveURL(/#\/beitraege\/mahnungen$/);
  const post = geschrieben.filter(g => g.tabelle === 'mahnungen' && g.methode === 'POST');
  expect(post).toHaveLength(1);
  expect(post[0].inhalt).toHaveLength(1);
  expect(post[0].inhalt[0]).toMatchObject({ sollstellung_id: 's-kruemel', gemahnt_am: '2027-06-14', form: 'brief', frist_bis: '2027-06-30' });
  expect(post[0].inhalt[0].schreiben_id).toMatch(/^[0-9a-f-]{36}$/);
});

test('Mahnung erstellen: E-Mail-Text bearbeitbar, im E-Mail-Programm öffnen, Ablehnung verständlich', async ({ page }) => {
  await angemeldet(page);
  await mitgliederNachbilden(page);
  await nachbilden(page, { fehler: { status: 400, json: { code: '23514', message: 'x' } } });
  await page.goto('./#/beitraege/mahnungen/m-emil');
  await page.getByRole('radio', { name: 'E-Mail' }).check();
  await expect(page.getByText('emil.regenbogen@example.org')).toBeVisible();
  await expect(page.getByText('Die App versendet keine E-Mails')).toBeVisible();
  const text = page.getByLabel('E-Mail-Text (bearbeitbar)');
  await expect(text).toHaveValue(/^Betreff: Mahnung Mitgliedsbeitrag/);
  await expect(text).toHaveValue(/Für das Beitragsjahr Dezember 2026 – November 2027 sind seit dem 01.12.2026 noch 24,00 € offen\./);
  await expect(text).toHaveValue(/IBAN DE02 1203 0000 0000 2020 51/);
  await text.fill('Betreff: Erinnerung\n\nHallo Emil');
  const link = page.getByRole('link', { name: 'Im E-Mail-Programm öffnen' });
  await expect(link).toHaveAttribute('href', 'mailto:emil.regenbogen%40example.org?subject=Erinnerung&body=Hallo%20Emil');
  await page.getByRole('button', { name: 'Als gemahnt eintragen' }).click();
  const dialog = page.getByRole('dialog', { name: 'Als gemahnt eintragen' });
  // für den Hinweis zählt die früheste gültige Mahnung (20.03.2027)
  await expect(dialog).toContainText('möglich ab 02.06.2027');
  await dialog.getByRole('button', { name: 'Eintragen' }).click();
  await expect(dialog.getByRole('alert')).toContainText('Nicht gespeichert: Beitrag inzwischen bezahlt');
});

test('Mitglied: Hinweis „Ausschluss möglich“, Mahnung mit Storno', async ({ page }) => {
  await angemeldet(page);
  await mitgliederNachbilden(page);
  const geschrieben = await nachbilden(page);
  await page.goto('./#/mitglieder/m-emil');
  const hinweis = page.locator('.kasten-warnung.ausschluss');
  await expect(hinweis).toContainText('Ausschluss wegen Beitragsrückstands möglich (§ 4 Abs. 3).');
  await expect(hinweis).toContainText('Trotz Mahnung vom 20.03.2027 seit mehr als einem halben Jahr im Rückstand (24,00 €, fällig 01.12.2026)');
  // Kassenwart beendet keine Mitgliedschaft – nur Vorsitz, Stellv., Administrator
  await expect(hinweis.getByRole('button')).toHaveCount(0);
  const box = page.locator('.mahnungen-am-mitglied');
  await expect(box).toContainText('20.03.2027 · Brief · Frist 03.04.2027');
  await expect(box).toContainText('eingetragen von Carla Kasse');
  await expect(box.getByRole('link', { name: 'Erneut mahnen' })).toHaveAttribute('href', '#/beitraege/mahnungen/m-emil');
  await box.getByRole('button', { name: 'Stornieren' }).click();
  const dialog = page.getByRole('dialog', { name: 'Mahnung stornieren?' });
  await expect(dialog.getByRole('button', { name: 'Stornieren' })).toBeDisabled();
  await dialog.getByLabel('Grund').fill('falsches Datum');
  await dialog.getByRole('button', { name: 'Stornieren' }).click();
  await expect(dialog).toBeHidden();
  const patch = geschrieben.filter(g => g.tabelle === 'mahnungen' && g.methode === 'PATCH');
  expect(patch).toHaveLength(1);
  expect(patch[0].url).toContain('schreiben_id=eq.sch-emil');
  expect(patch[0].inhalt.storno_grund).toBe('falsches Datum');
});

test('Vorsitz: Hinweis mit „Mitgliedschaft beenden …“, eigene Mahnung nicht', async ({ page }) => {
  await angemeldet(page, 'anna.beispiel@example.org', 'vorsitz');
  await mitgliederNachbilden(page);
  await nachbilden(page);
  await page.goto('./#/mitglieder/m-emil');
  await page.locator('.kasten-warnung.ausschluss').getByRole('button', { name: 'Mitgliedschaft beenden …' }).click();
  await expect(page.locator('#ende-titel-abschnitt')).toBeInViewport();
  await page.goto('./#/beitraege/mahnungen');
  await expect(page.locator('table.mahnliste tbody tr').filter({ hasText: 'Anna Beispiel' }).getByText('mahnbar ab')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Mahnung erstellen: Emil Regenbogen' })).toBeVisible();
});

test('Schriftwart: Mahnungen lesen, nicht erstellen; fehlende IBAN', async ({ page }) => {
  await angemeldet(page, 'david.schreiber@example.org', 'schriftwart');
  await mitgliederNachbilden(page);
  await nachbilden(page, { iban: null });
  await page.goto('./#/beitraege/mahnungen');
  await expect(page.locator('table.mahnliste tbody tr').first()).toContainText('Emil Regenbogen');
  await expect(page.getByRole('link', { name: /Mahnung erstellen/ })).toHaveCount(0);
  await expect(page.getByText('Schriftwart und Kassenprüfer sehen Mahnungen')).toBeVisible();
  await page.goto('./#/beitraege/mahnungen/m-emil');
  await expect(page.getByText('Mahnungen tragen Kassenwart, Vorsitz, stellv. Vorsitz oder Administrator ein')).toBeVisible();
});

test('Mahnung erstellen ohne IBAN des Vereins: Hinweis und leere Zeile', async ({ page }) => {
  await angemeldet(page);
  await mitgliederNachbilden(page);
  await nachbilden(page, { iban: null });
  await page.goto('./#/beitraege/mahnungen/m-kruemel');
  await expect(page.getByText('Die IBAN des Vereins ist noch nicht eingetragen')).toBeVisible();
  await expect(page.locator('.vorschau-brief .bank')).toContainText('____');
});
