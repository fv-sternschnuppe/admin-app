import { expect, test } from '@playwright/test';
import { angemeldet, mitgliederNachbilden, SUPABASE, vereinNachbilden } from './supabase.js';

/** Beispiel wie Mockup K1 (fiktiv, Stichtag 10.02.2027) */
const KONTEN = [
  { id: 'giro', art: 'giro', bezeichnung: 'Girokonto', anfangsbestand: 102000, stichtag: '2027-01-01', hinweis: null, eingerichtet_am: '2027-01-01T10:00:00Z' },
  { id: 'bar', art: 'bar', bezeichnung: 'Barkasse', anfangsbestand: 4110, stichtag: '2027-01-01', hinweis: 'verwahrt vom Kassenwart', eingerichtet_am: '2027-01-01T10:00:00Z' },
];
/** @param {string} id @param {string} name @param {string} bereich @param {string} richtung @param {string | null} [schluessel] */
const kat = (id, name, bereich, richtung, schluessel = null) => ({ id, name, bereich, richtung, schluessel, aktiv: true });
const KATEGORIEN = [
  kat('k-beitraege', 'Mitgliedsbeiträge', 'ideell', 'einnahme', 'mitgliedsbeitraege'), kat('k-spenden', 'Spenden', 'ideell', 'einnahme'),
  kat('k-kita', 'Anschaffungen für die Kita', 'ideell', 'ausgabe'), kat('k-bank', 'Bankgebühren', 'ideell', 'ausgabe'),
  kat('k-verkauf', 'Verkauf (Kuchen, Getränke)', 'wirtschaftlich', 'einnahme'), kat('k-einkauf', 'Wareneinkauf', 'wirtschaftlich', 'ausgabe'),
];
/** @param {Partial<Record<string, any>>} x */
const buchung = x => ({
  id: 'b', nummer: '2027-0001', jahr: 2027, datum: '2027-02-01', konto_id: 'giro', betrag: 100, art: 'einnahme', kategorie_id: 'k-spenden', gegenpartei: 'X', text: 'Y',
  mitglied_id: null, zahlung_id: null, lauf_id: null, lastschrift_id: null, umbuchung_id: null, storno_von: null, storno_grund: null,
  erfasst_am: '2027-02-09T18:00:00Z', erfasst_von_mitglied: 'm-carla', ...x,
});
const BUCHUNGEN = [
  buchung({ id: 'b14', nummer: '2027-0014', datum: '2027-02-09', betrag: -21400, art: 'ausgabe', kategorie_id: 'k-kita', gegenpartei: 'Spielzeugkiste Wildeshausen', text: 'Bausteine für die Igelgruppe' }),
  buchung({ id: 'b13', nummer: '2027-0013', datum: '2027-02-06', konto_id: 'bar', betrag: 6350, kategorie_id: 'k-verkauf', gegenpartei: 'Elterncafé Februar', text: 'Kuchenverkauf' }),
  buchung({ id: 'b12', nummer: '2027-0012', datum: '2027-02-06', konto_id: 'bar', betrag: -1840, art: 'ausgabe', kategorie_id: 'k-einkauf', gegenpartei: 'Elterncafé Februar', text: 'Zutaten, Becher' }),
  buchung({ id: 'b11', nummer: '2027-0011', datum: '2027-02-03', betrag: 15000, kategorie_id: 'k-spenden', gegenpartei: 'Bäckerei Krümel GmbH', text: 'Spende für das Sommerfest' }),
  buchung({ id: 'b09', nummer: '2027-0009', datum: '2027-01-31', betrag: -100, art: 'ausgabe', kategorie_id: 'k-bank', gegenpartei: 'Beispielbank', text: 'Kontoführung Januar' }),
  buchung({ id: 'b08', nummer: '2027-0008', datum: '2027-01-20', betrag: 4000, kategorie_id: 'k-spenden', gegenpartei: 'Emil Regenbogen', text: 'Spende' }),
  buchung({ id: 'b15', nummer: '2027-0015', datum: '2027-01-25', betrag: -4000, art: 'storno', kategorie_id: 'k-spenden', gegenpartei: 'Emil Regenbogen', text: 'Storno zu 2027-0008', storno_von: 'b08', storno_grund: 'doppelt erfasst' }),
];

/**
 * Tabellen und Funktionen der Kasse nachbilden; liefert die geschriebenen Anfragen.
 * @param {import('@playwright/test').Page} page
 * @param {any[]} [zusatz] weitere Buchungen
 * @param {any[]} [konten] statt KONTEN
 */
async function kasseNachbilden(page, zusatz = [], konten = KONTEN) {
  /** @type {{ ziel: string, methode: string, inhalt: any }[]} */
  const geschrieben = [];
  const buchungen = [...zusatz, ...BUCHUNGEN];
  for (const [t, daten] of /** @type {[string, any[]][]} */ ([['konten', konten], ['kategorien', KATEGORIEN]])) {
    await page.route(`${SUPABASE}/rest/v1/${t}*`, route => {
      const req = route.request();
      if (req.method() === 'GET') return route.fulfill({ json: daten });
      geschrieben.push({ ziel: t, methode: req.method(), inhalt: req.postDataJSON() });
      return route.fulfill({ status: 200, json: [{ id: 'x' }] });
    });
  }
  await page.route(`${SUPABASE}/rest/v1/kontostaende*`, route => route.fulfill({ json: [{ konto_id: 'giro', stand: 128450 }, { konto_id: 'bar', stand: 8620 }] }));
  await page.route(`${SUPABASE}/rest/v1/buchungen*`, route => {
    const p = new URL(route.request().url()).searchParams;
    const id = p.get('id')?.replace(/^eq\./, '');
    const stornoVon = p.get('storno_von');
    if (p.get('jahr')?.startsWith('gt.')) return route.fulfill({ json: [] });
    if (id) return route.fulfill({ json: buchungen.filter(b => b.id === id) });
    if (stornoVon) { const ids = stornoVon.slice(4, -1).split(','); return route.fulfill({ json: buchungen.filter(b => b.storno_von && ids.includes(b.storno_von)) }); }
    return route.fulfill({ json: buchungen });
  });
  await page.route(`${SUPABASE}/rest/v1/rpc/*`, route => {
    const name = new URL(route.request().url()).pathname.split('/').pop() ?? '';
    const inhalt = route.request().postDataJSON();
    geschrieben.push({ ziel: name, methode: 'POST', inhalt });
    if (name === 'buchen') buchungen.unshift(buchung({ id: 'neu', nummer: '2027-0016', datum: inhalt.datum, betrag: inhalt.betrag, art: 'ausgabe', kategorie_id: inhalt.kategorie, gegenpartei: inhalt.gegenpartei, text: inhalt.text }));
    return route.fulfill({ json: 'neu' });
  });
  return geschrieben;
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-02-10T12:00:00+01:00'));
  await vereinNachbilden(page);
});

test('Kasse: Kontostände, Buchungen mit Filter und Summen, Storno sichtbar (S1)', async ({ page }) => {
  await angemeldet(page);
  await mitgliederNachbilden(page);
  await kasseNachbilden(page);
  await page.goto('./#/kasse');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Kasse');
  await expect(page.locator('.kachel').filter({ hasText: 'Girokonto' })).toContainText('1.284,50 €');
  await expect(page.locator('.kachel').filter({ hasText: 'Barkasse' })).toContainText('86,20 €');
  await expect(page.locator('.kachel').filter({ hasText: 'Geschäftsjahr 2027' })).toContainText('− 19,90 €');
  const tabelle = page.locator('table.buchungen');
  await expect(tabelle.getByRole('row', { name: /2027-0014/ })).toContainText('Anschaffungen für die Kita');
  await expect(tabelle.getByRole('row', { name: /2027-0014/ })).toContainText('ideeller Bereich');
  await expect(tabelle.getByRole('row', { name: /2027-0014/ })).toContainText('− 214,00 €');
  await expect(tabelle.getByRole('row', { name: /^2027-0008 / })).toContainText('storniert');
  await expect(tabelle.getByRole('row', { name: /2027-0015/ })).toContainText('Storno zu 2027-0008');
  await expect(tabelle.getByRole('row', { name: /7 Buchungen/ })).toContainText('Einnahmen 213,50 € · Ausgaben 233,40 €');
  await page.getByRole('button', { name: 'Ausgaben' }).click();
  await expect(tabelle.getByRole('row', { name: /2027-0013/ })).toHaveCount(0);
  await expect(tabelle.getByRole('row', { name: /3 Buchungen/ })).toContainText('Ausgaben 233,40 €');
  await page.getByRole('button', { name: 'Alle' }).click();
  await page.locator('#kasse-bereich').selectOption('wirtschaftlich');
  await expect(tabelle.getByRole('row', { name: /2 Buchungen/ })).toContainText('+ 45,10 €');
  await page.locator('#kasse-bereich').selectOption('');
  await page.locator('#kasse-suche').fill('krümel');
  await expect(tabelle.locator('tbody tr')).toHaveCount(2);
});

test('Buchung erfassen: Prüfung, Kategorie nach Richtung, Nummer für den Beleg (S2)', async ({ page }) => {
  await angemeldet(page);
  await mitgliederNachbilden(page);
  const geschrieben = await kasseNachbilden(page);
  await page.goto('./#/kasse');
  await page.getByRole('button', { name: 'Buchung erfassen' }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Buchung erfassen' });
  await expect(dialog.getByLabel('Datum')).toHaveValue('2027-02-10');
  await dialog.getByRole('button', { name: 'Buchung speichern' }).click();
  await expect(dialog.getByText('Bitte den Betrag angeben.')).toBeVisible();
  await expect(dialog.getByText('Bitte eine Kategorie wählen.')).toBeVisible();
  await expect(dialog.getByLabel('Kategorie').locator('option')).toHaveText(['Bitte wählen …', 'Anschaffungen für die Kita', 'Bankgebühren', 'Wareneinkauf']);
  await dialog.getByLabel('Datum').fill('2027-02-09');
  await dialog.getByLabel('Betrag').fill('214,00');
  await dialog.getByLabel('Gegenpartei').fill('Spielzeugkiste Wildeshausen');
  await dialog.getByLabel('Text').fill('Bausteine für die Igelgruppe');
  await dialog.getByLabel('Kategorie').selectOption({ label: 'Anschaffungen für die Kita' });
  await expect(dialog.getByText('Bereich: ideeller Bereich')).toBeVisible();
  await expect(dialog.getByText(/Beleg anhängen folgt mit K2/)).toBeVisible();
  await dialog.getByRole('button', { name: 'Buchung speichern' }).click();
  await expect(dialog).toBeHidden();
  expect(geschrieben).toContainEqual({ ziel: 'buchen', methode: 'POST', inhalt: { datum: '2027-02-09', konto: 'giro', betrag: -21400, kategorie: 'k-kita', gegenpartei: 'Spielzeugkiste Wildeshausen', text: 'Bausteine für die Igelgruppe', belege: [] } });
  await expect(page.getByRole('status').filter({ hasText: 'Gebucht als 2027-0016' })).toBeVisible();
  // Einnahme: andere Kategorien
  await page.getByRole('button', { name: 'Buchung erfassen' }).first().click();
  await page.getByRole('dialog', { name: 'Buchung erfassen' }).getByText('Einnahme', { exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Buchung erfassen' }).getByLabel('Kategorie').locator('option')).toHaveText(['Bitte wählen …', 'Mitgliedsbeiträge', 'Spenden', 'Verkauf (Kuchen, Getränke)']);
});

test('Umbuchung Bar → Giro (S3)', async ({ page }) => {
  await angemeldet(page);
  await mitgliederNachbilden(page);
  const geschrieben = await kasseNachbilden(page);
  await page.goto('./#/kasse');
  await page.getByRole('button', { name: 'Umbuchung' }).click();
  const dialog = page.getByRole('dialog', { name: 'Umbuchung' });
  await expect(dialog.getByLabel('Von')).toHaveValue('bar');
  await dialog.getByLabel('Betrag').fill('60');
  await dialog.getByLabel('Text').fill('Einzahlung Elterncafé');
  await expect(dialog).toContainText('Danach: Barkasse 26,20 €, Girokonto 1.344,50 €');
  await dialog.getByRole('button', { name: 'Umbuchung speichern' }).click();
  await expect(dialog).toBeHidden();
  expect(geschrieben).toContainEqual({ ziel: 'umbuchen', methode: 'POST', inhalt: { von: 'bar', nach: 'giro', datum: '2027-02-10', betrag: 6000, text: 'Einzahlung Elterncafé' } });
});

test('Buchung ansehen und stornieren (S4)', async ({ page }) => {
  await angemeldet(page);
  await mitgliederNachbilden(page);
  const geschrieben = await kasseNachbilden(page);
  await page.goto('./#/kasse');
  await page.getByRole('link', { name: '2027-0012' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Buchung 2027-0012');
  await expect(page.getByText('wirtschaftlicher Geschäftsbetrieb')).toBeVisible();
  await expect(page.getByText(/von Carla Kasse/)).toBeVisible();
  await page.getByRole('button', { name: 'Stornieren …' }).click();
  const dialog = page.getByRole('dialog', { name: 'Buchung 2027-0012 stornieren' });
  await expect(dialog.getByRole('button', { name: 'Stornieren' })).toBeDisabled();
  await dialog.getByLabel('Grund').fill('Betrag vertippt, richtig 16,40 €');
  await expect(dialog).toContainText('Gegenbuchung über + 18,40 € am 10.02.2027');
  await dialog.getByRole('button', { name: 'Stornieren' }).click();
  await expect(dialog).toBeHidden();
  expect(geschrieben).toContainEqual({ ziel: 'buchung_stornieren', methode: 'POST', inhalt: { buchung: 'b12', grund: 'Betrag vertippt, richtig 16,40 €', datum: null } });
  // stornierte Buchung und Gegenbuchung: kein Storno-Knopf, Verweise
  await page.goto('./#/kasse/buchung/b08');
  await expect(page.getByRole('link', { name: 'storniert durch 2027-0015' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Stornieren …' })).toHaveCount(0);
  await page.goto('./#/kasse/buchung/b15');
  await expect(page.getByRole('link', { name: 'Gegenbuchung zu 2027-0008' })).toBeVisible();
  await expect(page.getByText('doppelt erfasst')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Stornieren …' })).toHaveCount(0);
});

test('Konten & Kategorien pflegen (S5)', async ({ page }) => {
  await angemeldet(page);
  await mitgliederNachbilden(page);
  const geschrieben = await kasseNachbilden(page);
  await page.goto('./#/kasse/konten');
  await expect(page.getByRole('row', { name: /Barkasse/ })).toContainText('41,10 € zu Beginn des 01.01.2027');
  await page.getByRole('button', { name: 'Bearbeiten: Girokonto' }).click();
  const dialog = page.getByRole('dialog', { name: 'Konto bearbeiten' });
  await dialog.getByLabel('Anfangsbestand').fill('1020,50');
  await dialog.getByRole('button', { name: 'Speichern' }).click();
  await expect(dialog).toBeHidden();
  expect(geschrieben).toContainEqual({ ziel: 'konten', methode: 'PATCH', inhalt: { bezeichnung: 'Girokonto', anfangsbestand: 102050 } });
  await expect(page.getByRole('region', { name: 'Ideeller Bereich' })).toContainText('Mitgliedsbeiträge');
  await expect(page.getByRole('button', { name: 'Löschen: Mitgliedsbeiträge' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Ausblenden: Bankgebühren' }).click();
  await expect.poll(() => geschrieben.some(g => g.ziel === 'kategorien' && g.methode === 'PATCH' && g.inhalt.aktiv === false)).toBe(true);
  await page.getByRole('button', { name: 'Kategorie anlegen' }).click();
  const neu = page.getByRole('dialog', { name: 'Kategorie anlegen' });
  await neu.getByLabel('Name').fill(' Flohmarkt ');
  await neu.getByLabel('Bereich').selectOption('wirtschaftlich');
  await neu.getByLabel('Richtung').selectOption('einnahme');
  await neu.getByRole('button', { name: 'Speichern' }).click();
  await expect(neu).toBeHidden();
  expect(geschrieben).toContainEqual({ ziel: 'kategorien', methode: 'POST', inhalt: { name: 'Flohmarkt', bereich: 'wirtschaftlich', richtung: 'einnahme' } });
});

test('Vorsitz liest nur (S7)', async ({ page }) => {
  await angemeldet(page, 'anna.beispiel@example.org', 'vorsitz');
  await mitgliederNachbilden(page);
  await kasseNachbilden(page);
  await page.goto('./#/kasse');
  await expect(page.locator('table.buchungen').getByRole('row', { name: /2027-0014/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Buchung erfassen' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Umbuchung' })).toHaveCount(0);
  await expect(page.getByText(/Buchen, umbuchen und stornieren: nur der Kassenwart/)).toBeVisible();
  await page.goto('./#/kasse/buchung/b14');
  await expect(page.getByRole('button', { name: 'Stornieren …' })).toHaveCount(0);
  await page.goto('./#/kasse/konten');
  await expect(page.getByRole('button', { name: /Bearbeiten/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Kategorie anlegen' })).toHaveCount(0);
});

test('Mobil: Kontostände und Buchungen als Karten (S8)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await angemeldet(page);
  await mitgliederNachbilden(page);
  await kasseNachbilden(page);
  await page.goto('./#/kasse');
  await expect(page.locator('.mkarte').filter({ hasText: 'Spielzeugkiste Wildeshausen' })).toContainText('− 214,00 €');
  await expect(page.getByRole("button", { name: "Buchung erfassen" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Umbuchung" })).toBeHidden();
  await expect(page.locator('#kasse-bereich')).toBeHidden();
});

test('Buchungen aus Zahlung und Beitragslauf: Herkunft, Storno nur über die Zahlung (S6)', async ({ page }) => {
  await angemeldet(page);
  await mitgliederNachbilden(page);
  await kasseNachbilden(page, [
    buchung({ id: 'bz', nummer: '2027-0016', datum: '2027-02-10', betrag: 2400, kategorie_id: 'k-beitraege', gegenpartei: 'Emil Regenbogen', text: 'Mitgliedsbeitrag 02/2027–01/2028 · Überweisung', mitglied_id: 'm-emil', zahlung_id: 'z1' }),
    buchung({ id: 'bl', nummer: '2027-0010', datum: '2027-02-01', betrag: 14400, kategorie_id: 'k-beitraege', gegenpartei: 'Beitragslauf 02/2027', text: 'Sammellastschrift · 6 Beiträge', lauf_id: 'l1' }),
  ]);
  await page.goto('./#/kasse');
  const tabelle = page.locator('table.buchungen');
  await expect(tabelle.getByRole('row', { name: /^2027-0016 / })).toContainText('aus Zahlung');
  await expect(tabelle.getByRole('row', { name: /^2027-0010 / })).toContainText('aus Beitragslauf');
  await page.goto('./#/kasse/buchung/bz');
  await expect(page.getByText(/Storno über Beiträge → Zahlungen/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Stornieren …' })).toHaveCount(0);
  await page.goto('./#/kasse/buchung/bl');
  await expect(page.getByText(/Sammelbuchung aus dem Beitragslauf/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Stornieren …' })).toBeVisible();
});

test('Konto einrichten: Hinweis, Einrichten bucht nach (K1c)', async ({ page }) => {
  await angemeldet(page);
  await mitgliederNachbilden(page);
  const geschrieben = await kasseNachbilden(page, [], [{ ...KONTEN[0], anfangsbestand: 0, stichtag: '2027-02-10', eingerichtet_am: null }, KONTEN[1]]);
  await page.goto('./#/kasse');
  await expect(page.getByRole('status').filter({ hasText: 'Noch nicht eingerichtet: Girokonto' })).toBeVisible();
  await page.getByRole('link', { name: 'Einrichten' }).click();
  await page.getByRole('button', { name: 'Einrichten: Girokonto' }).click();
  const dialog = page.getByRole('dialog', { name: 'Konto einrichten' });
  await expect(dialog).toContainText('bucht die App erfasste Zahlungen');
  await dialog.getByLabel('Anfangsbestand').fill('1020');
  await dialog.getByLabel('Stichtag').fill('2027-01-01');
  await dialog.getByRole('button', { name: 'Einrichten' }).click();
  await expect(dialog).toBeHidden();
  expect(geschrieben).toContainEqual({ ziel: 'konto_einrichten', methode: 'POST', inhalt: { konto: 'giro', anfangsbestand: 102000, stichtag: '2027-01-01' } });
});
