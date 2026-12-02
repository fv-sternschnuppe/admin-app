import { expect, test } from '@playwright/test';
import { angemeldet, SUPABASE, vereinNachbilden } from './supabase.js';

/** Beispiel wie Mockup S1 (fiktiv, heute 30.12.2027) */
const KONTEN = [{ id: 'giro', art: 'giro', bezeichnung: 'Girokonto', anfangsbestand: 0, stichtag: '2027-01-01', hinweis: null, eingerichtet_am: '2027-01-01T10:00:00Z' }];
const KATEGORIEN = [
  { id: 'k1', name: 'Mitgliedsbeiträge', bereich: 'ideell', richtung: 'beide', schluessel: 'mitgliedsbeitraege', aktiv: true },
  { id: 'k2', name: 'Spenden', bereich: 'ideell', richtung: 'einnahme', schluessel: null, aktiv: true },
  { id: 'k7', name: 'Verkauf (Kuchen, Getränke)', bereich: 'wirtschaftlich', richtung: 'einnahme', schluessel: null, aktiv: true },
];
/** @param {Partial<Record<string, any>>} x */
const buchung = x => ({
  id: 'b', nummer: '2027-0001', jahr: 2027, datum: '2027-02-01', konto_id: 'giro', betrag: 100, art: 'einnahme', kategorie_id: 'k2', gegenpartei: 'X', text: 'Y',
  mitglied_id: null, zahlung_id: null, lauf_id: null, lastschrift_id: null, umbuchung_id: null, storno_von: null, storno_grund: null,
  erfasst_am: '2027-02-09T18:00:00Z', erfasst_von_mitglied: 'm-carla', ...x,
});
const BUCHUNGEN = [
  buchung({ id: 'b4', nummer: '2027-0091', datum: '2027-12-28', betrag: 8500, gegenpartei: 'Elterncafé Weihnachtsmarkt', text: 'Spendendose' }),
  buchung({ id: 'b5', nummer: '2027-0080', datum: '2027-11-01', betrag: 2400, kategorie_id: 'k1', gegenpartei: 'Emil Regenbogen', text: 'Beitrag' }),
  buchung({ id: 'b6', nummer: '2027-0070', datum: '2027-10-01', betrag: 6000, kategorie_id: 'k7', gegenpartei: 'Sommerfest', text: 'Kuchen' }),
  buchung({ id: 'b3', nummer: '2027-0030', datum: '2027-05-01', betrag: 5000, gegenpartei: 'Kollekte', text: 'Spendendose' }),
  buchung({ id: 'b1', nummer: '2027-0010', datum: '2027-03-01', betrag: 20000, gegenpartei: 'Holger Beispiel', text: 'Spende' }),
];
const MITGLIEDER = [
  { id: 'm-emil', art: 'natuerlich', vorname: 'Emil', nachname: 'Regenbogen', organisation: null, strasse: 'Regenbogenweg 7', plz: '27793', ort: 'Wildeshausen' },
  { id: 'm-carla', art: 'natuerlich', vorname: 'Carla', nachname: 'Kasse', organisation: null, strasse: 'Regenbogenweg 9', plz: '27793', ort: 'Wildeshausen' },
];
/** @param {Partial<Record<string, any>>} x */
const spender = x => ({
  id: 's', mitglied_id: null, art: null, vorname: null, nachname: null, organisation: null, strasse: null, plz: null, ort: null, hinweis: null,
  angelegt_am: '2027-03-01T10:00:00Z', angelegt_von_mitglied: 'm-carla', ...x,
});
const SPENDER = [
  spender({ id: 's1', mitglied_id: 'm-emil' }),
  spender({ id: 's2', art: 'natuerlich', vorname: 'Holger', nachname: 'Beispiel', strasse: 'Lindenweg 3', plz: '27793', ort: 'Wildeshausen' }),
  spender({ id: 's3', art: 'juristisch', organisation: 'Autohaus Beispiel GmbH' }),
];
/** @param {Partial<Record<string, any>>} x */
const spende = x => ({
  id: 'x', art: 'geld', spender_id: null, buchung_id: null, betrag: 0, datum: '2027-01-01', gegenstand: null, wertermittlung: null, herkunft: null,
  nachweis: null, nachweis_pfad: null, verzicht_bestaetigung: false, erfasst_am: '2027-03-01T10:00:00Z', erfasst_von_mitglied: 'm-carla',
  storniert_am: null, storniert_von_mitglied: null, storno_grund: null, ...x,
});
const SPENDEN = [
  spende({ id: 'sp2', art: 'sach', spender_id: 's3', betrag: 50000, datum: '2027-06-01', gegenstand: 'Laufrad, neu', wertermittlung: 'rechnung', herkunft: 'betrieb', nachweis: 'Rechnung' }),
  spende({ id: 'sp3', spender_id: null, buchung_id: 'b3', betrag: 5000, datum: '2027-05-01' }),
  spende({ id: 'sp1', spender_id: 's2', buchung_id: 'b1', betrag: 20000, datum: '2027-03-01' }),
];
const ZAHL = (/** @type {number} */ n) => ({ status: 200, headers: { 'content-range': `*/${n}`, 'access-control-expose-headers': 'content-range' }, body: '' });

/**
 * Spenden und Kasse nachbilden; liefert die Aufrufe der Funktionen.
 * @param {import('@playwright/test').Page} page
 */
async function spendenNachbilden(page) {
  /** @type {{ name: string, inhalt: any }[]} */
  const aufrufe = [];
  await page.route(`${SUPABASE}/rest/v1/mitglieder*`, route => {
    if (route.request().method() === 'HEAD') return route.fulfill(ZAHL(0));
    const f = new URL(route.request().url()).searchParams.get('id') ?? '';
    const ids = f.startsWith('in.') ? f.slice(4, -1).split(',').map(s => s.replace(/"/g, '')) : null;
    return route.fulfill({ json: ids ? MITGLIEDER.filter(m => ids.includes(m.id)) : MITGLIEDER });
  });
  await page.route(`${SUPABASE}/rest/v1/spender*`, route => route.fulfill({ json: SPENDER }));
  await page.route(`${SUPABASE}/rest/v1/spenden*`, route => route.fulfill({ json: SPENDEN }));
  await page.route(`${SUPABASE}/rest/v1/konten*`, route => route.fulfill({ json: KONTEN }));
  await page.route(`${SUPABASE}/rest/v1/kategorien*`, route => route.fulfill({ json: KATEGORIEN }));
  await page.route(`${SUPABASE}/rest/v1/kontostaende*`, route => route.fulfill({ json: [{ konto_id: 'giro', stand: 41900 }] }));
  await page.route(`${SUPABASE}/rest/v1/buchungen*`, route => {
    const p = new URL(route.request().url()).searchParams;
    if (p.get('jahr')?.startsWith('gt.')) return route.fulfill({ json: [] });
    const id = p.get('id')?.replace(/^eq\./, '');
    return route.fulfill({ json: id ? BUCHUNGEN.filter(b => b.id === id) : BUCHUNGEN });
  });
  await page.route(`${SUPABASE}/rest/v1/belege*`, route => route.fulfill(route.request().method() === 'HEAD' ? ZAHL(0) : { json: [] }));
  await page.route(`${SUPABASE}/rest/v1/auslagen*`, route => route.fulfill(route.request().method() === 'HEAD' ? ZAHL(0) : { json: [] }));
  for (const t of ['jahresabschluesse', 'kassenpruefungen', 'pruefvermerke', 'zweckbindungen', 'zweckbindungen_stand', 'zweckbindung_verwendungen', 'audit_log']) {
    await page.route(`${SUPABASE}/rest/v1/${t}*`, route => route.fulfill({ json: [] }));
  }
  await page.route(`${SUPABASE}/rest/v1/verein_intern*`, route => route.fulfill({ json: [{ freie_buchungen: 50, sammellastschrift_einzeln: false, mittelverwendung_frist: false }] }));
  await page.route(`${SUPABASE}/rest/v1/rpc/*`, route => {
    const name = new URL(route.request().url()).pathname.split('/').pop() ?? '';
    aufrufe.push({ name, inhalt: route.request().postDataJSON() });
    return route.fulfill({ json: name === 'spender_anlegen' ? 's9' : 'neu' });
  });
  return aufrufe;
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-12-30T12:00:00+01:00'));
  await vereinNachbilden(page);
});

test('Spenden: Kacheln, Liste, Eingang ohne Spender einem Mitglied zuordnen (Kassenwart, S1/S2)', async ({ page }) => {
  await angemeldet(page);
  const aufrufe = await spendenNachbilden(page);
  await page.goto('./#/spenden');
  await expect(page.getByRole('heading', { name: 'Spenden', level: 1 })).toBeVisible();
  await expect(page.locator('.kachel').filter({ hasText: 'Geldspenden' })).toContainText('250,00');
  await expect(page.locator('.kachel').filter({ hasText: 'Geldspenden' })).toContainText('2 Spenden · davon anonym 50,00');
  await expect(page.locator('.kachel').filter({ hasText: 'Sachspenden' })).toContainText('500,00');
  await expect(page.locator('table.spenden-liste tbody tr')).toHaveCount(3);
  await expect(page.locator('table.spenden-liste')).toContainText('Laufrad, neu · Rechnung');
  // nur die Einnahme mit offenem Teil im ideellen Bereich, nicht Beiträge, nicht wirtschaftlich
  const box = page.getByRole('region', { name: '1 Spendeneingang ohne Spender' });
  await expect(box).toContainText('2027-0091');
  await expect(box).not.toContainText('2027-0080');
  await expect(box).not.toContainText('2027-0070');
  await box.getByRole('button', { name: 'Spender zuordnen …' }).click();
  const dialog = page.getByRole('dialog', { name: 'Spende aus Einnahme 2027-0091' });
  await expect(dialog.getByLabel('Betrag')).toHaveValue('85,00');
  await dialog.getByRole('button', { name: 'Spende speichern' }).click();
  await expect(dialog.getByText('Bitte einen Spender wählen.')).toBeVisible();
  // ohne Suche nur bekannte Spender; Mitglieder ohne Spender-Eintrag über die Suche
  await expect(dialog.getByRole('option', { name: /Emil Regenbogen · Mitglied/ })).toBeVisible();
  await expect(dialog.getByRole('option', { name: /Carla Kasse/ })).toHaveCount(0);
  await dialog.getByRole('searchbox').fill('kas');
  await dialog.getByRole('option', { name: /Carla Kasse · Mitglied/ }).click();
  await dialog.getByLabel('Betrag').fill('90,00');
  await dialog.getByRole('button', { name: 'Spende speichern' }).click();
  await expect(dialog.getByText('Betrag in Euro über 0, höchstens der offene Betrag.')).toBeVisible();
  await dialog.getByLabel('Betrag').fill('60,00');
  await dialog.getByRole('button', { name: 'Spende speichern' }).click();
  await expect(page.getByText('Spende gespeichert.')).toBeVisible();
  // das Mitglied wird dabei Spender
  expect(aufrufe).toEqual([
    { name: 'spender_anlegen', inhalt: { mitglied: 'm-carla', hinweis: null } },
    { name: 'spende_erfassen', inhalt: { art: 'geld', spender: 's9', buchung: 'b4', betrag: 6000, verzicht_bestaetigung: false } },
  ]);
});

test('Eingang als anonyme Spende, Spende stornieren (Kassenwart)', async ({ page }) => {
  await angemeldet(page);
  const aufrufe = await spendenNachbilden(page);
  await page.goto('./#/spenden');
  await page.getByRole('button', { name: 'anonym', exact: true }).click();
  await expect(page.getByText('Als anonyme Spende gespeichert.')).toBeVisible();
  await page.getByRole('row', { name: /Holger Beispiel/ }).getByRole('button', { name: 'Stornieren …' }).click();
  const dialog = page.getByRole('dialog', { name: 'Spende von Holger Beispiel stornieren' });
  await expect(dialog.getByRole('button', { name: 'Stornieren' })).toBeDisabled();
  await dialog.getByLabel('Grund').fill('falscher Spender');
  await dialog.getByRole('button', { name: 'Stornieren' }).click();
  await expect(page.getByText('Spende storniert.')).toBeVisible();
  expect(aufrufe).toEqual([
    { name: 'spende_erfassen', inhalt: { art: 'geld', spender: null, buchung: 'b4', betrag: 8500, verzicht_bestaetigung: false } },
    { name: 'spende_stornieren', inhalt: { spende: 'sp1', grund: 'falscher Spender' } },
  ]);
});

test('Sachspende erfassen mit neuem Spender (S3, S5)', async ({ page }) => {
  await angemeldet(page);
  const aufrufe = await spendenNachbilden(page);
  await page.goto('./#/spenden');
  await page.getByRole('button', { name: 'Sachspende erfassen' }).click();
  let dialog = page.getByRole('dialog', { name: 'Sachspende erfassen' });
  await dialog.getByRole('button', { name: 'Sachspende speichern' }).click();
  await expect(dialog.getByText('Bitte beschreiben, wie der Wert ermittelt wurde.')).toBeVisible();
  await dialog.getByRole('button', { name: '+ neuen Spender anlegen …' }).click();
  dialog = page.getByRole('dialog', { name: 'Spender anlegen' });
  await dialog.getByLabel('extern: Organisation').check();
  await dialog.getByLabel(/Name der Organisation/).fill('Bäckerei Krümel GmbH');
  await dialog.getByLabel('PLZ').fill('27793');
  await dialog.getByRole('button', { name: 'Spender anlegen' }).click();
  await expect(dialog.getByText('Bitte ausfüllen.').first()).toBeVisible();
  await dialog.getByLabel('Straße und Hausnummer').fill('Regenbogenweg 7');
  await dialog.getByLabel('Ort').fill('Wildeshausen');
  await dialog.getByRole('button', { name: 'Spender anlegen' }).click();
  dialog = page.getByRole('dialog', { name: 'Sachspende erfassen' });
  await dialog.getByRole('textbox', { name: 'Wert *' }).fill('120,00');
  await dialog.getByLabel(/^Gegenstand/).fill('Bobbycar, neuwertig');
  await dialog.getByLabel(/^Wertermittlung/).selectOption('marktpreis');
  await dialog.getByLabel('Betriebsvermögen (Entnahmewert)').check();
  await dialog.getByLabel(/^Nachweis/).fill('Vergleichsangebote');
  await dialog.getByRole('button', { name: 'Sachspende speichern' }).click();
  await expect(page.getByText('Sachspende gespeichert.')).toBeVisible();
  expect(aufrufe).toEqual([
    { name: 'spender_anlegen', inhalt: { art: 'juristisch', vorname: null, nachname: null, organisation: 'Bäckerei Krümel GmbH', strasse: 'Regenbogenweg 7', plz: '27793', ort: 'Wildeshausen', hinweis: null } },
    { name: 'spende_erfassen', inhalt: {
      art: 'sach', spender: 's9', betrag: 12000, datum: '2027-12-30', gegenstand: 'Bobbycar, neuwertig', wertermittlung: 'marktpreis', herkunft: 'betrieb',
      nachweis: 'Vergleichsangebote', nachweis_pfad: null, verzicht_bestaetigung: false,
    } },
  ]);
});

test('Spender: Liste, Detail mit Spenden je Jahr, bearbeiten (S4)', async ({ page }) => {
  await angemeldet(page);
  const aufrufe = await spendenNachbilden(page);
  await page.goto('./#/spenden/spender');
  await expect(page.getByRole('link', { name: 'Spender', exact: true })).toHaveAttribute('aria-current', 'page');
  const zeilen = page.locator('table.spender-liste tbody tr');
  await expect(zeilen).toHaveCount(3);
  await expect(zeilen.filter({ hasText: 'Autohaus Beispiel GmbH' })).toContainText('fehlt');
  await expect(zeilen.filter({ hasText: 'Emil Regenbogen' })).toContainText('vollständig');
  await page.getByRole('link', { name: 'Holger Beispiel' }).click();
  await expect(page.getByRole('heading', { name: 'Holger Beispiel', level: 1 })).toBeVisible();
  await expect(page.getByText('Person · extern (kein Mitglied)')).toBeVisible();
  await expect(page.getByText('Lindenweg 3')).toBeVisible();
  await expect(page.getByRole('row', { name: /2027/ }).first()).toContainText('200,00');
  // Spender mit Spenden lässt sich nicht löschen
  await expect(page.getByRole('button', { name: 'Löschen' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Bearbeiten' }).click();
  const dialog = page.getByRole('dialog', { name: 'Spender bearbeiten' });
  await dialog.getByLabel(/^Hinweis/).fill('möchte keine Bestätigung');
  await dialog.getByRole('button', { name: 'Speichern' }).click();
  await expect(page.getByText('Spender gespeichert.')).toBeVisible();
  expect(aufrufe).toEqual([{ name: 'spender_aendern', inhalt: {
    spender: 's2', vorname: 'Holger', nachname: 'Beispiel', organisation: null, strasse: 'Lindenweg 3', plz: '27793', ort: 'Wildeshausen', hinweis: 'möchte keine Bestätigung',
  } }]);
});

test('Vorstand liest nur; Spende an der Buchung (F45)', async ({ page }) => {
  await angemeldet(page, 'anna.beispiel@example.org', 'vorsitz');
  await spendenNachbilden(page);
  await page.goto('./#/spenden');
  await expect(page.locator('table.spenden-liste tbody tr')).toHaveCount(3);
  await expect(page.getByRole('region', { name: '1 Spendeneingang ohne Spender' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Spender zuordnen …' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Sachspende erfassen' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Stornieren …' })).toHaveCount(0);
  await expect(page.getByText('Spenden und Spender erfasst der Kassenwart (F45).')).toBeVisible();
  await page.goto('./#/kasse/buchung/b1');
  await expect(page.getByRole('link', { name: 'Holger Beispiel · 200,00 €' })).toBeVisible();
});

test('mobil: Spenden als Karten, ohne Erfassen (S6)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await angemeldet(page);
  await spendenNachbilden(page);
  await page.goto('./#/spenden');
  await expect(page.locator('.mkarte')).toHaveCount(3);
  await expect(page.getByRole('region', { name: '1 Spendeneingang ohne Spender' })).toBeHidden();
  await expect(page.getByRole('button', { name: 'Sachspende erfassen' })).toBeHidden();
  await expect(page.getByText('Erfassen am Computer (Kassenwart).')).toBeVisible();
});
