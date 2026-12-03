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
/** Kleinstes PNG (1×1, weiß) und PDF – Beispieldateien für Belege */
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==', 'base64');
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');
/** @param {Partial<Record<string, any>>} x */
const beleg = x => ({
  id: 'bl1', buchung_id: 'b14', pfad: '2027/00000000-0000-4000-8000-000000000001.jpg', typ: 'image/jpeg', groesse: 312000, sha256: 'a'.repeat(64), art: 'beleg',
  hochgeladen_am: '2027-02-09T18:00:00Z', hochgeladen_von_mitglied: 'm-carla', rueckzug_grund: null, rueckzug_beantragt_am: null, rueckzug_beantragt_von: null,
  rueckzug_freigegeben_am: null, rueckzug_freigegeben_von: null, ...x,
});
const BELEGE = [beleg({})];

/**
 * Tabellen, Funktionen und Speicher der Kasse nachbilden; liefert die geschriebenen Anfragen.
 * @param {import('@playwright/test').Page} page
 * @param {any[]} [zusatz] weitere Buchungen
 * @param {any[]} [konten] statt KONTEN
 * @param {any[]} [belege] statt BELEGE
 * @param {string[]} [liegt] Dateinamen, die nach dem Zurückziehen noch im Speicher liegen
 * @param {{ frei?: number, mandate?: string[] }} [budget] Buchungsbudget (K3a): freie Buchungen, Mitglieder mit Mandat
 */
async function kasseNachbilden(page, zusatz = [], konten = KONTEN, belege = BELEGE, liegt = /** @type {string[]} */ ([]), budget = {}) {
  /** @type {{ ziel: string, methode: string, inhalt: any }[]} */
  const geschrieben = [];
  const buchungen = [...zusatz, ...BUCHUNGEN];
  for (const [t, daten] of /** @type {[string, any[]][]} */ ([['konten', konten], ['kategorien', KATEGORIEN]])) {
    await page.route(`${SUPABASE}/rest/v1/${t}*`, route => {
      const req = route.request();
      const art = new URL(req.url()).searchParams.get('art')?.replace(/^eq\./, '');
      if (req.method() === 'GET') return route.fulfill({ json: art ? daten.filter(x => x.art === art) : daten });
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
  // Buchungsbudget (K3a): Beitragsdaten, Mandate, Einstellungen
  for (const t of ['mindestbeitraege', 'beitraege', 'nachlaesse', 'sollstellungen']) await page.route(`${SUPABASE}/rest/v1/${t}*`, route => route.fulfill({ json: [] }));
  await page.route(`${SUPABASE}/rest/v1/mandate*`, route => route.fulfill({ json: (budget.mandate ?? []).map(mitglied_id => ({ mitglied_id })) }));
  await page.route(`${SUPABASE}/rest/v1/verein_intern*`, route => {
    const req = route.request();
    if (req.method() === 'GET') return route.fulfill({ json: [{ freie_buchungen: budget.frei ?? 50, sammellastschrift_einzeln: false }] });
    geschrieben.push({ ziel: 'verein_intern', methode: req.method(), inhalt: req.postDataJSON() });
    return route.fulfill({ json: [{ id: 1 }] });
  });
  await page.route(`${SUPABASE}/rest/v1/belege*`, route => {
    const ids = new URL(route.request().url()).searchParams.get('buchung_id');
    return route.fulfill({ json: ids ? belege.filter(b => ids.slice(4, -1).split(',').includes(b.buchung_id)) : belege.map(b => ({ ...b, buchungen: { jahr: 2027 } })) });
  });
  await page.route(`${SUPABASE}/storage/v1/object/list/belege`, route => {
    const name = route.request().postDataJSON().search;
    return route.fulfill({ json: liegt.includes(name) ? [{ name }] : [] });
  });
  await page.route(`${SUPABASE}/storage/v1/object/belege**`, route => {
    const req = route.request();
    const pfad = new URL(req.url()).pathname.split('/object/belege/')[1] ?? '';
    if (req.method() === 'GET') return route.fulfill({ body: pfad.endsWith('.pdf') ? PDF : PNG, contentType: 'text/html' });
    if (req.method() === 'DELETE') {
      const inhalt = req.postDataJSON();
      geschrieben.push({ ziel: 'speicher', methode: 'DELETE', inhalt });
      return route.fulfill({ json: inhalt.prefixes.map((/** @type {string} */ name) => ({ name })) });
    }
    // Upload als multipart/form-data: Typ des Dateiteils (übernimmt der Speicher als mimetype)
    const typ = req.postDataBuffer()?.toString('latin1').match(/Content-Type: ([^\r\n]+)/i)?.[1];
    geschrieben.push({ ziel: 'speicher', methode: req.method(), inhalt: { pfad, typ } });
    return route.fulfill({ json: { Key: `belege/${pfad}` } });
  });
  await page.route(`${SUPABASE}/rest/v1/rpc/*`, route => {
    const name = new URL(route.request().url()).pathname.split('/').pop() ?? '';
    const inhalt = route.request().postDataJSON();
    geschrieben.push({ ziel: name, methode: 'POST', inhalt });
    if (name === 'buchen') buchungen.unshift(buchung({ id: 'neu', nummer: '2027-0016', datum: inhalt.datum, betrag: inhalt.betrag, art: 'ausgabe', kategorie_id: inhalt.kategorie, gegenpartei: inhalt.gegenpartei, text: inhalt.text }));
    if (name === 'beleg_rueckzug_freigeben') return route.fulfill({ json: belege.find(b => b.id === inhalt.beleg)?.pfad ?? '' });
    if (name.startsWith('beleg_')) return route.fulfill({ status: 204 });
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
  // Ausgabe nur mit Beleg (K2b): Foto wählen, Vorschau bestätigen
  await dialog.getByRole('button', { name: 'Buchung speichern' }).click();
  await expect(dialog.getByText('Bitte einen Beleg anhängen – ohne Quittung einen Eigenbeleg.')).toBeVisible();
  await expect(dialog.getByRole('link', { name: 'Vorlage Eigenbeleg' })).toHaveAttribute('href', '#/kasse/eigenbeleg');
  await dialog.getByLabel('Datei wählen').setInputFiles({ name: 'IMG_2041 Quittung.png', mimeType: 'image/png', buffer: PNG });
  await expect(dialog.getByRole('img', { name: 'Vorschau Beleg 1' })).toBeVisible();
  await expect(dialog.getByText(/^Foto, 1 KB$/)).toBeVisible();
  await dialog.getByRole('button', { name: 'Buchung speichern' }).click();
  await expect(dialog.getByText('Bitte die Vorschau prüfen und bestätigen.')).toBeVisible();
  await dialog.getByLabel(/Vorschau geprüft/).check();
  await dialog.getByRole('button', { name: 'Buchung speichern' }).click();
  await expect(dialog).toBeHidden();
  const hoch = geschrieben.find(g => g.ziel === 'speicher');
  expect(hoch?.inhalt.pfad).toMatch(/^2027\/[0-9a-f-]{36}\.jpg$/);
  expect(hoch?.inhalt.typ).toBe('image/jpeg');
  const b = geschrieben.find(g => g.ziel === 'buchen')?.inhalt;
  expect(b).toMatchObject({ datum: '2027-02-09', konto: 'giro', betrag: -21400, kategorie: 'k-kita', gegenpartei: 'Spielzeugkiste Wildeshausen', text: 'Bausteine für die Igelgruppe' });
  expect(b.belege).toEqual([{ pfad: hoch?.inhalt.pfad, sha256: expect.stringMatching(/^[0-9a-f]{64}$/), art: 'beleg' }]);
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

test('Belege: „Beleg fehlt“, ansehen, nachreichen als PDF, Zurückziehen beantragen (K2b)', async ({ page }) => {
  await angemeldet(page);
  await mitgliederNachbilden(page);
  const geschrieben = await kasseNachbilden(page);
  await page.goto('./#/kasse');
  const tabelle = page.locator('table.buchungen');
  await expect(tabelle.getByRole('row', { name: /2027-0012/ })).toContainText('Beleg fehlt');
  await expect(tabelle.getByRole('row', { name: /2027-0009/ })).toContainText('Beleg fehlt');
  await expect(tabelle.getByRole('row', { name: /2027-0014/ })).not.toContainText('Beleg fehlt');
  await expect(tabelle.getByRole('row', { name: /2027-0013/ })).not.toContainText('Beleg fehlt');
  // Beleg ansehen und Zurückziehen beantragen
  await page.goto('./#/kasse/buchung/b14');
  await expect(page.getByRole('img', { name: 'Vorschau Beleg 1' })).toBeVisible();
  await expect(page.getByText('Beleg · Foto, 305 KB')).toBeVisible();
  await page.getByRole('button', { name: 'Zurückziehen …' }).click();
  const rz = page.getByRole('dialog', { name: 'Beleg zurückziehen' });
  await expect(rz.getByRole('button', { name: 'Beantragen' })).toBeDisabled();
  await rz.getByLabel('Grund').fill('falsches Foto');
  await rz.getByRole('button', { name: 'Beantragen' }).click();
  await expect(rz).toBeHidden();
  expect(geschrieben).toContainEqual({ ziel: 'beleg_rueckzug_beantragen', methode: 'POST', inhalt: { beleg: 'bl1', grund: 'falsches Foto' } });
  await expect(page.getByRole('status').filter({ hasText: 'Zurückziehen beantragt.' })).toBeVisible();
  // nachreichen als PDF
  await page.goto('./#/kasse/buchung/b12');
  await expect(page.locator('.belege-an-buchung')).toContainText('Beleg fehlt');
  await page.getByRole('button', { name: 'Beleg nachreichen …' }).click();
  const nr = page.getByRole('dialog', { name: 'Beleg zu 2027-0012 nachreichen' });
  await nr.getByLabel('Datei wählen').setInputFiles({ name: 'rechnung.pdf', mimeType: 'application/pdf', buffer: PDF });
  await expect(nr.getByText(/^PDF, 1 KB$/)).toBeVisible();
  await nr.getByLabel(/ist ein Eigenbeleg/).check();
  await nr.getByLabel(/Vorschau geprüft/).check();
  await nr.getByRole('button', { name: 'Anhängen' }).click();
  await expect(nr).toBeHidden();
  const anh = geschrieben.find(g => g.ziel === 'beleg_anhaengen')?.inhalt;
  expect(anh).toMatchObject({ buchung: 'b12', art: 'eigenbeleg' });
  expect(anh.pfad).toMatch(/^2027\/[0-9a-f-]{36}\.pdf$/);
  expect(geschrieben.find(g => g.ziel === 'speicher' && g.methode === 'POST')?.inhalt).toMatchObject({ pfad: anh.pfad, typ: 'application/pdf' });
  // Datei mit falschem Typ
  await page.getByRole('button', { name: 'Beleg nachreichen …' }).click();
  await page.getByRole('dialog', { name: /nachreichen/ }).getByLabel('Datei wählen').setInputFiles({ name: 'seite.html', mimeType: 'image/png', buffer: Buffer.from('<html>') });
  await expect(page.getByRole('dialog', { name: /nachreichen/ }).getByText('Nur Fotos (JPEG, PNG, WebP, HEIC) oder PDF.')).toBeVisible();
});

test('Belege: Vorsitz gibt das Zurückziehen frei, Datei wird gelöscht (K2b)', async ({ page }) => {
  await angemeldet(page, 'anna.beispiel@example.org', 'vorsitz');
  await mitgliederNachbilden(page);
  const geschrieben = await kasseNachbilden(page, [], KONTEN, [beleg({ rueckzug_grund: 'falsches Foto', rueckzug_beantragt_am: '2027-02-10T09:00:00Z', rueckzug_beantragt_von: 'm-carla' })]);
  await page.goto('./#/kasse/buchung/b14');
  await expect(page.getByText(/Zurückziehen beantragt am 10.02.2027: „falsches Foto“/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Beleg nachreichen …' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Antrag zurücknehmen' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Freigeben …' }).click();
  const d = page.getByRole('dialog', { name: 'Zurückziehen freigeben' });
  await d.getByRole('button', { name: 'Freigeben und Datei löschen' }).click();
  await expect(d).toBeHidden();
  expect(geschrieben).toContainEqual({ ziel: 'beleg_rueckzug_freigeben', methode: 'POST', inhalt: { beleg: 'bl1' } });
  expect(geschrieben).toContainEqual({ ziel: 'speicher', methode: 'DELETE', inhalt: { prefixes: ['2027/00000000-0000-4000-8000-000000000001.jpg'] } });
  await expect(page.getByRole('status').filter({ hasText: 'Freigegeben, Datei gelöscht.' })).toBeVisible();
});

test('Belege: Kassenwart sieht eigenen Antrag ohne Freigabe; Eigenbeleg zum Drucken (K2b)', async ({ page }) => {
  await angemeldet(page);
  await mitgliederNachbilden(page);
  const geschrieben = await kasseNachbilden(page, [], KONTEN, [beleg({ rueckzug_grund: 'falsches Foto', rueckzug_beantragt_am: '2027-02-10T09:00:00Z', rueckzug_beantragt_von: 'm-carla' })]);
  await page.goto('./#/kasse/buchung/b14');
  await expect(page.getByRole('button', { name: 'Freigeben …' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Antrag zurücknehmen' }).click();
  await expect.poll(() => geschrieben.some(g => g.ziel === 'beleg_rueckzug_zuruecknehmen')).toBe(true);
  await page.goto('./#/kasse/buchung/b12/eigenbeleg');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Eigenbeleg');
  await expect(page.getByRole('row', { name: /Buchungsnummer/ })).toContainText('2027-0012');
  await expect(page.getByRole('row', { name: /Betrag/ })).toContainText('18,40 €');
  await expect(page.getByRole('row', { name: /Bezahlt über/ })).toContainText('Barkasse');
  await expect(page.getByRole('row', { name: /Warum fehlt/ })).toBeVisible();
  await page.goto('./#/kasse/eigenbeleg');
  await expect(page.getByRole('row', { name: /Buchungsnummer/ })).not.toContainText('2027');
});

test('Belege: zurückgezogen, Datei liegt noch – erneut löschen (K2b)', async ({ page }) => {
  await angemeldet(page, 'anna.beispiel@example.org', 'vorsitz');
  await mitgliederNachbilden(page);
  const frei = { rueckzug_grund: 'falsches Foto', rueckzug_beantragt_am: '2027-02-10T09:00:00Z', rueckzug_beantragt_von: 'm-carla', rueckzug_freigegeben_am: '2027-02-10T10:00:00Z', rueckzug_freigegeben_von: 'm-anna' };
  const geschrieben = await kasseNachbilden(page, [], KONTEN, [beleg(frei)], ['00000000-0000-4000-8000-000000000001.jpg']);
  await page.goto('./#/kasse/buchung/b14');
  await expect(page.getByText(/zurückgezogen am 10.02.2027: „falsches Foto“/)).toBeVisible();
  await expect(page.locator('.belege-an-buchung')).toContainText('Beleg fehlt');
  await page.getByRole('button', { name: 'Datei löschen' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Freigegeben, Datei gelöscht.' })).toBeVisible();
  expect(geschrieben).toContainEqual({ ziel: 'speicher', methode: 'DELETE', inhalt: { prefixes: ['2027/00000000-0000-4000-8000-000000000001.jpg'] } });
  await expect(page.getByRole('button', { name: 'Datei löschen' })).toHaveCount(0);
});

test('Buchungsbudget: Hinweis in der Kasse, Übersicht je Monat, Vorschlag, Einstellungen (K3a)', async ({ page }) => {
  await angemeldet(page);
  await mitgliederNachbilden(page);
  // Einzug im November für Anna, Carla, Emil und Krümel (Beitritt 22.11.2026); Anna zahlt per Lastschrift
  const geschrieben = await kasseNachbilden(page, [], KONTEN, BELEGE, [], { frei: 4, mandate: ['m-anna'] });
  await page.goto('./#/kasse');
  const hinweis = page.locator('.budget-hinweis');
  await expect(hinweis).toContainText('November 2027: voraussichtlich 5 Buchungen auf dem Girokonto, frei sind 4.');
  await expect(hinweis).toContainText('Vorschlag: einen Einzug von November 2027 nach Dezember 2027 verschieben');
  await expect(hinweis).toContainText('z. B. Bäckerei Krümel GmbH');
  await hinweis.getByRole('link', { name: 'Buchungsbudget ansehen' }).click();
  await expect(page).toHaveURL(/#\/kasse\/konten$/);
  const tabelle = page.locator('table.budget');
  await expect(tabelle.locator('tbody tr')).toHaveCount(12);
  await expect(tabelle.getByRole('row', { name: /Februar 2027/ })).toContainText('im Rahmen');
  // Februar: 2 gebucht (Storno und stornierte Buchung zählen nicht, Barkasse nicht)
  await expect(tabelle.getByRole('row', { name: /Februar 2027/ }).locator('td').nth(2)).toHaveText('2');
  // November: ≈ 1 übrige (Januar) + Sammellastschrift (Anna) + 3 Überweiser
  const nov = tabelle.getByRole('row', { name: /November 2027/ });
  await expect(nov).toContainText('≈ 1');
  await expect(nov.locator('td').nth(1)).toHaveText('4');
  await expect(nov).toContainText('über dem Budget');
  await expect(page.getByText('4 freie Buchungen je Monat · Sammellastschrift zählt als eine Buchung')).toBeVisible();
  await page.getByRole('button', { name: 'Einstellen' }).click();
  const d = page.getByRole('dialog', { name: 'Buchungsbudget einstellen' });
  await d.getByLabel('Freie Buchungen je Monat').fill('5,5');
  await expect(d.getByRole('button', { name: 'Speichern' })).toBeDisabled();
  await d.getByLabel('Freie Buchungen je Monat').fill('60');
  await d.getByText('je Einzug').click();
  await d.getByRole('button', { name: 'Speichern' }).click();
  await expect(d).toBeHidden();
  expect(geschrieben).toContainEqual({ ziel: 'verein_intern', methode: 'PATCH', inhalt: { freie_buchungen: 60, sammellastschrift_einzeln: true } });
  await expect(page.getByRole('status').filter({ hasText: 'Buchungsbudget gespeichert.' })).toBeVisible();
});

test('Buchungsbudget: im Rahmen kein Hinweis; Schriftwart sieht die Übersicht ohne Einstellen (K3a)', async ({ page }) => {
  await angemeldet(page, 'david.schreiber@example.org', 'schriftwart');
  await mitgliederNachbilden(page);
  await kasseNachbilden(page);
  await page.goto('./#/kasse');
  await expect(page.locator('table.buchungen')).toBeVisible();
  await expect(page.locator('.budget-hinweis')).toHaveCount(0);
  await page.goto('./#/kasse/konten');
  await expect(page.locator('table.budget tbody tr')).toHaveCount(12);
  await expect(page.getByText('50 freie Buchungen je Monat')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Einstellen' })).toHaveCount(0);
});

test('Buchen „aus Zweckbindung“ und Kachel „frei verfügbar“ (K5b, Mockup K5 S5)', async ({ page }) => {
  await angemeldet(page);
  await mitgliederNachbilden(page);
  const geschrieben = await kasseNachbilden(page);
  const z = { id: 'z-bau', bezeichnung: 'Bewegungsbaustelle', art: 'beschluss', betrag: 80000, seit: '2027-01-15', buchung_id: null, verfahren: 'sitzung', ja_stimmen: 4, nein_stimmen: 0, stichentscheid: false,
    angelegt_am: '2027-01-15T10:00:00Z', angelegt_von_mitglied: 'm-carla', aufgeloest_am: null, aufgeloest_von_mitglied: null, aufloesung_grund: null, aufloesung_text: null, zustimmung_am: null, zustimmung_form: null, folge: null };
  await page.route(`${SUPABASE}/rest/v1/zweckbindungen?*`, route => route.fulfill({ json: [z] }));
  await page.route(`${SUPABASE}/rest/v1/zweckbindungen_stand*`, route => route.fulfill({ json: [{ id: 'z-bau', verwendet: 21400, rest: 58600 }] }));
  await page.route(`${SUPABASE}/rest/v1/zweckbindung_verwendungen*`, route => route.fulfill({ json: [] }));
  await page.goto('./#/kasse');
  // Kontostände 1.284,50 + 86,20 − gebunden 586,00
  await expect(page.locator('.kachel').filter({ hasText: 'Frei verfügbar' })).toContainText('784,70 €');
  await page.getByRole('button', { name: 'Buchung erfassen' }).first().click();
  const d = page.getByRole('dialog', { name: 'Buchung erfassen' });
  await d.getByLabel('Betrag').fill('600');
  await d.getByLabel('Gegenpartei').fill('Turnhallen-Bedarf Beispiel');
  await d.getByLabel('Text').fill('Kletterbogen');
  await expect(d.getByLabel('Aus Zweckbindung')).toHaveCount(0);
  await d.getByLabel('Kategorie').selectOption({ label: 'Wareneinkauf' });
  await expect(d.getByLabel('Aus Zweckbindung')).toHaveCount(0);
  await d.getByLabel('Kategorie').selectOption({ label: 'Anschaffungen für die Kita' });
  await d.getByLabel('Aus Zweckbindung').selectOption('z-bau');
  await d.getByLabel('Datei wählen').setInputFiles({ name: 'q.png', mimeType: 'image/png', buffer: PNG });
  await d.getByLabel(/Vorschau geprüft/).check();
  await d.getByRole('button', { name: 'Buchung speichern' }).click();
  await expect(d).toBeHidden();
  // 600,00 € gebucht, aus der Bindung höchstens der Rest 586,00 €
  expect(geschrieben).toContainEqual({ ziel: 'zweckbindung_zuordnen', methode: 'POST', inhalt: { zweckbindung: 'z-bau', buchung: 'neu', betrag: 58600 } });
});

test('Buchen „für Projekt“ und Verwendungsbestätigung nachreichen (F2c, Mockup F2)', async ({ page }) => {
  await angemeldet(page);
  await mitgliederNachbilden(page);
  const geschrieben = await kasseNachbilden(page);
  const w = { id: 'w-bau', titel: 'Bewegungsbaustelle für die Igelgruppe', kategorie: 'material', herkunft: 'kita', stand: 'beschlossen', beschluss_am: '2027-02-03', betrag_beschlossen: 80000 };
  await page.route(`${SUPABASE}/rest/v1/foerderwuensche*`, route => route.fulfill({ json: [w] }));
  await page.route(`${SUPABASE}/rest/v1/projekt_ausgaben*`, route => route.fulfill({ json: [{ id: 'a1', wunsch_id: 'w-bau', buchung_id: 'b14', betrag: 21400, geloest_am: null }] }));
  await page.route(`${SUPABASE}/rest/v1/projekt_erhoehungen*`, route => route.fulfill({ json: [] }));
  await page.goto('./#/kasse');
  await page.getByRole('button', { name: 'Buchung erfassen' }).first().click();
  const d = page.getByRole('dialog', { name: 'Buchung erfassen' });
  await d.getByLabel('Betrag').fill('600');
  await d.getByLabel('Gegenpartei').fill('Turnhallen-Bedarf Beispiel');
  await d.getByLabel('Text').fill('Kletterbogen');
  await expect(d.getByLabel('für Projekt')).toHaveCount(0);
  await d.getByLabel('Kategorie').selectOption({ label: 'Anschaffungen für die Kita' });
  await d.getByLabel('für Projekt').selectOption({ label: 'Bewegungsbaustelle für die Igelgruppe – Rest 586,00 €' });
  await d.getByLabel('Datei wählen').setInputFiles({ name: 'q.png', mimeType: 'image/png', buffer: PNG });
  await expect(d.getByLabel(/Verwendungsbestätigung des Trägers/)).toBeVisible();
  await d.getByLabel(/Vorschau geprüft/).check();
  await d.getByRole('button', { name: 'Buchung speichern' }).click();
  await expect(d).toBeHidden();
  // 600,00 € gebucht, dem Projekt höchstens der Rest 586,00 €
  expect(geschrieben).toContainEqual({ ziel: 'projekt_zuordnen', methode: 'POST', inhalt: { wunsch: 'w-bau', buchung: 'neu', betrag: 58600 } });
  expect(geschrieben.find(g => g.ziel === 'buchen')?.inhalt.belege[0].art).toBe('beleg');

  // Verwendungsbestätigung des Trägers an einer Ausgabe nachreichen
  await page.goto('./#/kasse/buchung/b14');
  await page.getByRole('button', { name: 'Beleg nachreichen …' }).click();
  const nr = page.getByRole('dialog', { name: 'Beleg zu 2027-0014 nachreichen' });
  await nr.getByLabel('Datei wählen').setInputFiles({ name: 'bestaetigung.pdf', mimeType: 'application/pdf', buffer: PDF });
  await nr.getByLabel(/ist ein Eigenbeleg/).check();
  await nr.getByLabel(/ist die Verwendungsbestätigung des Trägers/).check();
  await expect(nr.getByLabel(/ist ein Eigenbeleg/)).not.toBeChecked();
  await nr.getByLabel(/Vorschau geprüft/).check();
  await nr.getByRole('button', { name: 'Anhängen' }).click();
  await expect(nr).toBeHidden();
  expect(geschrieben.find(g => g.ziel === 'beleg_anhaengen')?.inhalt).toMatchObject({ buchung: 'b14', art: 'verwendungsbestaetigung' });
});
