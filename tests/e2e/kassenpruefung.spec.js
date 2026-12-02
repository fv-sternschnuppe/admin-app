import { expect, test } from '@playwright/test';
import { angemeldet, SUPABASE, vereinNachbilden } from './supabase.js';

/** Beispiel wie Mockup K7 (fiktiv, Geschäftsjahr 2027 abgeschlossen, heute 10.02.2028) */
const KONTEN = [
  { id: 'giro', art: 'giro', bezeichnung: 'Girokonto', anfangsbestand: 102000, stichtag: '2027-01-01', hinweis: null, eingerichtet_am: '2027-01-01T10:00:00Z' },
  { id: 'bar', art: 'bar', bezeichnung: 'Barkasse', anfangsbestand: 4110, stichtag: '2027-01-01', hinweis: 'verwahrt vom Kassenwart', eingerichtet_am: '2027-01-01T10:00:00Z' },
];
const KATEGORIEN = [
  { id: 'k1', name: 'Mitgliedsbeiträge', bereich: 'ideell', richtung: 'beide', schluessel: 'mitgliedsbeitraege', aktiv: true },
  { id: 'k2', name: 'Spenden', bereich: 'ideell', richtung: 'einnahme', schluessel: null, aktiv: true },
  { id: 'k3', name: 'Anschaffungen für die Kita', bereich: 'ideell', richtung: 'ausgabe', schluessel: null, aktiv: true },
];
/** @param {Partial<Record<string, any>>} x */
const buchung = x => ({
  id: 'b', nummer: '2027-0001', jahr: 2027, datum: '2027-02-01', konto_id: 'giro', betrag: 100, art: 'einnahme', kategorie_id: 'k2', gegenpartei: 'X', text: 'Y',
  mitglied_id: null, zahlung_id: null, lauf_id: null, lastschrift_id: null, umbuchung_id: null, storno_von: null, storno_grund: null,
  erfasst_am: '2027-02-09T18:00:00Z', erfasst_von_mitglied: 'm-carla', ...x,
});
const BUCHUNGEN = [
  buchung({ id: 'b2', nummer: '2027-0002', datum: '2027-03-01', betrag: -132400, art: 'ausgabe', kategorie_id: 'k3', gegenpartei: 'Turnhallen-Bedarf Beispiel', text: 'Bewegungsbaustelle' }),
  buchung({ id: 'b1', nummer: '2027-0001', datum: '2027-02-03', betrag: 15000, gegenpartei: 'Bäckerei Krümel GmbH', text: 'Spende für das Sommerfest' }),
];
const RECHNUNG = {
  jahr: 2027,
  konten: [
    { id: 'giro', bezeichnung: 'Girokonto', art: 'giro', anfang_am: '2027-01-01', anfang: 102000, einnahmen: 324000, ausgaben: -194650, umbuchungen: 30000, ende: 261350 },
    { id: 'bar', bezeichnung: 'Barkasse', art: 'bar', anfang_am: '2027-01-01', anfang: 4110, einnahmen: 61240, ausgaben: -18630, umbuchungen: -30000, ende: 16720 },
  ],
  kategorien: [
    { id: 'k1', name: 'Mitgliedsbeiträge', bereich: 'ideell', einnahmen: 144000, ausgaben: 0 },
    { id: 'k2', name: 'Spenden', bereich: 'ideell', einnahmen: 180000, ausgaben: 0 },
    { id: 'k3', name: 'Anschaffungen für die Kita', bereich: 'ideell', einnahmen: 0, ausgaben: -132400 },
    { id: 'k4', name: 'Weiterleitung an den Träger', bereich: 'ideell', einnahmen: 0, ausgaben: -50000 },
    { id: 'k5', name: 'Verwaltung (Porto, Druck)', bereich: 'ideell', einnahmen: 0, ausgaben: -9850 },
    { id: 'k6', name: 'Bankgebühren', bereich: 'ideell', einnahmen: 0, ausgaben: -2400 },
    { id: 'k7', name: 'Verkauf (Kuchen, Getränke)', bereich: 'wirtschaftlich', einnahmen: 61240, ausgaben: 0 },
    { id: 'k8', name: 'Wareneinkauf', bereich: 'wirtschaftlich', einnahmen: 0, ausgaben: -18630 },
  ],
  zweckbindungen: [
    { id: 'z1', bezeichnung: 'Bewegungsbaustelle für die Igelgruppe', art: 'beschluss', seit: '2027-01-15', buchung_nummer: null, rest: 58600 },
    { id: 'z2', bezeichnung: 'Sommerfest 2027', art: 'spende', seit: '2027-02-03', buchung_nummer: '2027-0001', rest: 15000 },
  ],
};
/** @param {Partial<Record<string, any>>} x */
const abschluss = x => ({
  id: 'a1', jahr: 2027, abgeschlossen_am: '2028-01-15T10:00:00Z', abgeschlossen_von_mitglied: 'm-carla', oeffnen_grund: null, oeffnen_beantragt_am: null,
  oeffnen_beantragt_von_mitglied: null, wiedergeoeffnet_am: null, wiedergeoeffnet_von_mitglied: null, ...x,
});
const ZAHL = (/** @type {number} */ n) => ({ status: 200, headers: { 'content-range': `*/${n}`, 'access-control-expose-headers': 'content-range' }, body: '' });

/**
 * Kasse und Jahresabschluss nachbilden; liefert die Aufrufe der Funktionen.
 * @param {import('@playwright/test').Page} page
 * @param {{ abschluesse?: any[], belege?: any[], offeneAuslagen?: number }} [o]
 */
/** @param {Partial<Record<string, any>>} x */
const vermerk = x => ({ id: 'v', nr: 1, buchung_id: 'b2', art: 'geprueft', text: null, antwort_auf: null, erstellt_am: '2028-02-03T10:00:00Z', erstellt_von_mitglied: 'm-david', ...x });
const MITGLIEDER = [
  { id: 'm-carla', art: 'natuerlich', vorname: 'Carla', nachname: 'Kasse', organisation: null },
  { id: 'm-david', art: 'natuerlich', vorname: 'David', nachname: 'Schreiber', organisation: null },
  { id: 'm1', art: 'natuerlich', vorname: 'David', nachname: 'Schreiber', organisation: null },
];

/**
 * Kasse, Abschluss und Kassenprüfung nachbilden; liefert die Aufrufe der Funktionen.
 * @param {import('@playwright/test').Page} page
 * @param {{ vermerke?: any[], pruefung?: any }} [o]
 */
async function pruefungNachbilden(page, o = {}) {
  /** @type {{ name: string, inhalt: any }[]} */
  const aufrufe = [];
  const vermerke = o.vermerke ?? [];
  await page.route(`${SUPABASE}/rest/v1/mitglieder*`, route => {
    if (route.request().method() === 'HEAD') return route.fulfill(ZAHL(0));
    const f = new URL(route.request().url()).searchParams.get('id') ?? '';
    const ids = f.startsWith('in.') ? f.slice(4, -1).split(',').map(s => s.replace(/"/g, '')) : [];
    return route.fulfill({ json: MITGLIEDER.filter(m => ids.includes(m.id)) });
  });
  await page.route(`${SUPABASE}/rest/v1/konten*`, route => route.fulfill({ json: KONTEN }));
  await page.route(`${SUPABASE}/rest/v1/kategorien*`, route => route.fulfill({ json: KATEGORIEN }));
  await page.route(`${SUPABASE}/rest/v1/kontostaende*`, route => route.fulfill({ json: [{ konto_id: 'giro', stand: 261350 }, { konto_id: 'bar', stand: 16720 }] }));
  await page.route(`${SUPABASE}/rest/v1/buchungen*`, route => {
    const p = new URL(route.request().url()).searchParams;
    if (p.get('jahr')?.startsWith('gt.') || p.get('jahr') === 'eq.2028') return route.fulfill({ json: [] });
    const id = p.get('id')?.replace(/^eq\./, '');
    return route.fulfill({ json: id ? BUCHUNGEN.filter(b => b.id === id) : BUCHUNGEN });
  });
  await page.route(`${SUPABASE}/rest/v1/belege*`, route => {
    if (route.request().method() === 'HEAD') return route.fulfill(ZAHL(0));
    return route.fulfill({ json: [{ id: 'bl1', buchung_id: 'b2', pfad: '2027/00000000-0000-4000-8000-000000000001.jpg', rueckzug_freigegeben_am: null, buchungen: { jahr: 2027 } }] });
  });
  await page.route(`${SUPABASE}/rest/v1/auslagen*`, route => route.fulfill(route.request().method() === 'HEAD' ? ZAHL(0) : { json: [] }));
  await page.route(`${SUPABASE}/rest/v1/jahresabschluesse*`, route => route.fulfill({ json: [abschluss({})] }));
  await page.route(`${SUPABASE}/rest/v1/kassenpruefungen*`, route => route.fulfill({ json: o.pruefung === null ? [] : [{
    jahr: 2027, begonnen_am: '2028-02-02T09:00:00Z', begonnen_von_mitglied: 'm-david', punkt_bestaende: '2028-02-02T09:00:00Z', punkt_belege: null,
    punkt_zweckbindungen: null, punkt_satzungszweck: null, abgeschlossen_am: null, abgeschlossen_von_mitglied: null, ergebnis: null, feststellungen: null,
    entlastung_empfohlen: null, ...o.pruefung,
  }] }));
  await page.route(`${SUPABASE}/rest/v1/pruefvermerke*`, route => {
    const b = new URL(route.request().url()).searchParams.get('buchung_id')?.replace(/^eq\./, '');
    return route.fulfill({ json: b ? vermerke.filter(v => v.buchung_id === b) : vermerke });
  });
  for (const t of ['zweckbindungen', 'zweckbindungen_stand', 'zweckbindung_verwendungen', 'mindestbeitraege', 'beitraege', 'nachlaesse', 'sollstellungen', 'mandate', 'audit_log']) {
    await page.route(`${SUPABASE}/rest/v1/${t}*`, route => route.fulfill({ json: [] }));
  }
  await page.route(`${SUPABASE}/rest/v1/verein_intern*`, route => route.fulfill({ json: [{ freie_buchungen: 50, sammellastschrift_einzeln: false, mittelverwendung_frist: false }] }));
  await page.route(`${SUPABASE}/storage/v1/object/**`, route => route.fulfill({ body: '', contentType: 'image/jpeg' }));
  await page.route(`${SUPABASE}/rest/v1/rpc/*`, route => {
    const name = new URL(route.request().url()).pathname.split('/').pop() ?? '';
    const inhalt = route.request().postDataJSON();
    if (name === 'jahresrechnung') return route.fulfill({ json: { ...RECHNUNG, abgeschlossen: true } });
    aufrufe.push({ name, inhalt });
    return route.fulfill({ status: 204 });
  });
  return aufrufe;
}

const RUECKFRAGE = vermerk({ id: 'v1', nr: 1, art: 'rueckfrage', text: 'Beleg nennt 1.342,00 €, gebucht 1.324,00 €' });
const ANTWORT = vermerk({ id: 'v2', nr: 2, art: 'antwort', text: 'Zahlendreher, nachgebucht', antwort_auf: 'v1', erstellt_von_mitglied: 'm-carla' });

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2028-02-10T12:00:00+01:00'));
  await vereinNachbilden(page);
});

test('Kasse → Kassenprüfung: Fortschritt, Prüfpunkte, „Geprüft“ setzen (Kassenprüfer, S1)', async ({ page }) => {
  await angemeldet(page, 'david.schreiber@example.org', 'schriftwart');
  const aufrufe = await pruefungNachbilden(page);
  await page.goto('./#/kasse/pruefung');
  await expect(page.getByRole('link', { name: 'Kassenprüfung' })).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('.jahr-stand')).toHaveText('Prüfung läuft seit 02.02.2028 – David Schreiber');
  await expect(page.locator('.kachel').filter({ hasText: 'Geprüft' })).toContainText('0 von 2');
  await expect(page.locator('.kachel').filter({ hasText: 'Geprüft' })).toContainText('Ausgaben ab 100,00 €: 0 von 1 geprüft');
  await expect(page.locator('.kachel').filter({ hasText: 'Prüfpunkte' })).toContainText('1 von 4');
  await page.getByLabel('Belege der Stichprobe vollständig und zur Buchung passend').check();
  await page.locator('table.pruefung').getByRole('row', { name: /2027-0002/ }).getByRole('button', { name: 'Geprüft' }).click();
  await expect(page.getByText('Vermerk gespeichert.')).toBeVisible();
  expect(aufrufe).toEqual([
    { name: 'pruefpunkt_setzen', inhalt: { jahr: 2027, punkt: 'belege', erledigt: true } },
    { name: 'pruefvermerk_setzen', inhalt: { buchung: 'b2', art: 'geprueft', text: null } },
  ]);
  await page.getByLabel('Anzeigen').selectOption('ausgaben');
  await expect(page.locator('table.pruefung tbody tr')).toHaveCount(1);
});

test('Rückfrage an der Buchung (Kassenprüfer, S2)', async ({ page }) => {
  await angemeldet(page, 'david.schreiber@example.org', 'schriftwart');
  const aufrufe = await pruefungNachbilden(page);
  await page.goto('./#/kasse/buchung/b2');
  const box = page.getByRole('region', { name: 'Kassenprüfung' });
  await expect(box.getByText('Noch kein Prüfvermerk.')).toBeVisible();
  await box.getByLabel('Rückfrage an den Kassenwart').check();
  await box.getByRole('button', { name: 'Vermerk speichern' }).click();
  await expect(box.getByText('Bitte einen Text angeben.')).toBeVisible();
  expect(aufrufe).toEqual([]);
  await box.getByLabel(/^Rückfrage/).last().fill('Beleg nennt 1.342,00 €, gebucht 1.324,00 €');
  await box.getByRole('button', { name: 'Vermerk speichern' }).click();
  await expect(page.getByText('Vermerk gespeichert.')).toBeVisible();
  expect(aufrufe).toEqual([{ name: 'pruefvermerk_setzen', inhalt: { buchung: 'b2', art: 'rueckfrage', text: 'Beleg nennt 1.342,00 €, gebucht 1.324,00 €' } }]);
});

test('Kassenwart: Hinweis bei den Buchungen, Rückfrage beantworten (S3)', async ({ page }) => {
  await angemeldet(page);
  const aufrufe = await pruefungNachbilden(page, { vermerke: [RUECKFRAGE] });
  await page.goto('./#/kasse');
  await page.getByLabel('Zeitraum').selectOption('2027');
  await expect(page.getByText('Kassenprüfung 2027: 1 Rückfrage offen.')).toBeVisible();
  await page.getByRole('link', { name: 'Zur Kassenprüfung' }).click();
  const zeile = page.locator('table.pruefung').getByRole('row', { name: /2027-0002/ });
  await expect(zeile).toContainText('Rückfrage offen');
  await zeile.getByRole('button', { name: 'Antworten …' }).click();
  const dialog = page.getByRole('dialog', { name: 'Rückfrage zu 2027-0002 beantworten' });
  await expect(dialog).toContainText('Beleg nennt 1.342,00 €');
  await dialog.getByLabel('Antwort').fill('Zahlendreher, nachgebucht');
  await dialog.getByRole('button', { name: 'Antwort senden' }).click();
  await expect(page.getByText('Antwort gesendet.')).toBeVisible();
  expect(aufrufe).toEqual([{ name: 'rueckfrage_beantworten', inhalt: { rueckfrage: 'v1', text: 'Zahlendreher, nachgebucht' } }]);
  // der Kassenwart prüft nicht
  await expect(page.getByRole('button', { name: 'Prüfung abschließen …' })).toHaveCount(0);
});

test('Prüfung abschließen: offene Rückfrage sperrt, Ergebnis und Feststellungen (S4)', async ({ page }) => {
  await angemeldet(page, 'david.schreiber@example.org', 'schriftwart');
  await pruefungNachbilden(page, { vermerke: [RUECKFRAGE] });
  await page.goto('./#/kasse/pruefung');
  await page.getByRole('button', { name: 'Prüfung abschließen …' }).click();
  let dialog = page.getByRole('dialog', { name: 'Kassenprüfung 2027 abschließen' });
  await expect(dialog.getByText('Eine Rückfrage ist noch offen – erst klären.')).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Prüfung abschließen' })).toBeDisabled();
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await vereinNachbilden(page);
  await angemeldet(page, 'david.schreiber@example.org', 'schriftwart');
  const aufrufe = await pruefungNachbilden(page, { vermerke: [RUECKFRAGE, ANTWORT, vermerk({ id: 'v3', nr: 3 })] });
  await page.reload();
  await page.getByRole('button', { name: 'Prüfung abschließen …' }).click();
  dialog = page.getByRole('dialog', { name: 'Kassenprüfung 2027 abschließen' });
  await expect(dialog.getByText('Keine Rückfrage mehr offen.')).toBeVisible();
  await expect(dialog.getByText(/Prüfpunkte offen:/)).toBeVisible();
  await dialog.getByLabel('Ordnungsgemäß mit Feststellungen').check();
  await dialog.getByRole('button', { name: 'Prüfung abschließen' }).click();
  await expect(dialog.getByText('Bitte die Feststellungen angeben.')).toBeVisible();
  await dialog.getByLabel(/^Feststellungen/).fill('Ein Zahlendreher, im Folgejahr korrigiert.');
  await dialog.getByRole('button', { name: 'Prüfung abschließen' }).click();
  await expect(page.getByText('Kassenprüfung abgeschlossen.')).toBeVisible();
  expect(aufrufe).toEqual([{ name: 'pruefung_abschliessen', inhalt: { jahr: 2027, ergebnis: 'mit_feststellungen', feststellungen: 'Ein Zahlendreher, im Folgejahr korrigiert.', entlastung_empfohlen: true } }]);
});

test('Prüfbericht drucken (S5)', async ({ page }) => {
  await angemeldet(page, 'anna.beispiel@example.org', 'vorsitz');
  await pruefungNachbilden(page, {
    vermerke: [RUECKFRAGE, ANTWORT, vermerk({ id: 'v3', nr: 3 })],
    pruefung: { abgeschlossen_am: '2028-02-12T10:00:00Z', abgeschlossen_von_mitglied: 'm-david', ergebnis: 'mit_feststellungen', feststellungen: 'Ein Zahlendreher.', entlastung_empfohlen: true },
  });
  await page.goto('./#/kasse/pruefung');
  await expect(page.locator('.jahr-stand')).toHaveText('Prüfung abgeschlossen am 12.02.2028');
  await expect(page.getByRole('button', { name: 'Prüfung abschließen …' })).toHaveCount(0);
  await page.emulateMedia({ media: 'print' });
  const bericht = page.locator('.pruefbericht');
  await expect(bericht.getByRole('heading', { name: 'Bericht des Kassenprüfers über das Geschäftsjahr 2027' })).toBeVisible();
  await expect(bericht).toContainText('Prüfung vom 02.02.2028 bis 12.02.2028');
  await expect(bericht).toContainText('Jahresrechnung 2027: Einnahmen 3.852,40 €, Ausgaben 2.132,80 €, Ergebnis + 1.719,60 €');
  await expect(bericht).toContainText('2027-0002: Beleg nennt 1.342,00 €, gebucht 1.324,00 € – Zahlendreher, nachgebucht');
  await expect(bericht).toContainText('Ich empfehle der Mitgliederversammlung die Entlastung des Vorstands.');
  await expect(bericht).toContainText('David Schreiber, Kassenprüfer');
  await expect(page.getByRole('navigation', { name: 'Kasse' })).toBeHidden();
});

test('Mobil: Rückfragen beantworten (Kassenwart, S6)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await angemeldet(page);
  await pruefungNachbilden(page, { vermerke: [RUECKFRAGE] });
  await page.goto('./#/kasse/pruefung');
  const karte = page.locator('.mkarte').filter({ hasText: '2027-0002' });
  await expect(karte).toContainText('Beleg nennt 1.342,00 €');
  await expect(karte).toContainText('David Schreiber · 03.02.2028');
  await expect(karte.getByRole('button', { name: 'Antworten …' })).toBeVisible();
  await expect(page.locator('table.pruefung')).toBeHidden();
});
