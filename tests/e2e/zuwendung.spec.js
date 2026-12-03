import { expect, test } from '@playwright/test';
import { angemeldet, kontenNachbilden, SUPABASE, vereinNachbilden } from './supabase.js';

/** Beispiel wie Mockup S2 (fiktiv, heute 10.01.2028, Zuwendungen aus 2027) */
const KATEGORIEN = [{ id: 'k2', name: 'Spenden', bereich: 'ideell', richtung: 'einnahme', schluessel: null, aktiv: true }];
/** @param {Partial<Record<string, any>>} x */
const buchung = x => ({
  id: 'b', nummer: '2027-0001', jahr: 2027, datum: '2027-02-01', konto_id: 'giro', betrag: 100, art: 'einnahme', kategorie_id: 'k2', gegenpartei: 'X', text: 'Y',
  mitglied_id: null, zahlung_id: null, lauf_id: null, lastschrift_id: null, umbuchung_id: null, storno_von: null, storno_grund: null,
  erfasst_am: '2027-02-09T18:00:00Z', erfasst_von_mitglied: 'm-carla', ...x,
});
const BUCHUNGEN = [
  buchung({ id: 'b1', nummer: '2027-0012', datum: '2027-03-05', betrag: 10000 }),
  buchung({ id: 'b2', nummer: '2027-0048', datum: '2027-06-19', betrag: 22500 }),
  buchung({ id: 'b3', nummer: '2027-0050', datum: '2027-07-01', betrag: 15000 }),
];
const MITGLIEDER = [
  { id: 'm-emil', art: 'natuerlich', vorname: 'Emil', nachname: 'Regenbogen', organisation: null, strasse: 'Regenbogenweg 7', plz: '27793', ort: 'Wildeshausen' },
  { id: 'm-carla', art: 'natuerlich', vorname: 'Carla', nachname: 'Kasse', organisation: null, strasse: 'Regenbogenweg 9', plz: '27793', ort: 'Wildeshausen' },
  { id: 'm-ben', art: 'natuerlich', vorname: 'Ben', nachname: 'Muster', organisation: null, strasse: 'Regenbogenweg 5', plz: '27793', ort: 'Wildeshausen' },
];
/** @param {Partial<Record<string, any>>} x */
const spender = x => ({
  id: 's', mitglied_id: null, art: null, vorname: null, nachname: null, organisation: null, strasse: null, plz: null, ort: null, hinweis: null,
  angelegt_am: '2027-03-01T10:00:00Z', angelegt_von_mitglied: 'm-carla', ...x,
});
const SPENDER = [
  spender({ id: 's-holger', art: 'natuerlich', vorname: 'Holger', nachname: 'Beispiel', strasse: 'Lindenweg 3', plz: '27793', ort: 'Wildeshausen' }),
  spender({ id: 's-auto', art: 'juristisch', organisation: 'Autohaus Beispiel GmbH', strasse: 'Industriestraße 1', plz: '27793', ort: 'Wildeshausen' }),
  spender({ id: 's-emil', mitglied_id: 'm-emil' }),
  spender({ id: 's-ben', mitglied_id: 'm-ben' }),
  spender({ id: 's-ohne', art: 'natuerlich', vorname: 'Rita', nachname: 'Regenschirm' }),
];
/** @param {Partial<Record<string, any>>} x */
const spende = x => ({
  id: 'x', art: 'geld', spender_id: null, buchung_id: null, betrag: 0, datum: '2027-01-01', gegenstand: null, wertermittlung: null, herkunft: null,
  nachweis: null, nachweis_pfad: null, verzicht_bestaetigung: false, erfasst_am: '2027-03-01T10:00:00Z', erfasst_von_mitglied: 'm-carla',
  storniert_am: null, storniert_von_mitglied: null, storno_grund: null, ...x,
});
const SPENDEN = [
  spende({ id: 'sp1', spender_id: 's-holger', buchung_id: 'b1', betrag: 10000, datum: '2027-03-05' }),
  spende({ id: 'sp2', spender_id: 's-holger', buchung_id: 'b2', betrag: 22500, datum: '2027-06-19' }),
  spende({ id: 'sp3', art: 'sach', spender_id: 's-auto', betrag: 50000, datum: '2027-09-14', gegenstand: 'Laufrad, neu', wertermittlung: 'rechnung', herkunft: 'betrieb', nachweis: 'Rechnung' }),
  spende({ id: 'sp4', spender_id: 's-emil', buchung_id: 'b3', betrag: 15000, datum: '2027-07-01' }),
  spende({ id: 'sp5', spender_id: 's-ben', betrag: 8000, datum: '2027-08-01', verzicht_bestaetigung: true }),
  spende({ id: 'sp6', spender_id: 's-ohne', betrag: 4000, datum: '2027-08-02' }),
  spende({ id: 'sp7', spender_id: null, betrag: 6230, datum: '2027-12-01' }),
];
const BESCHEID = {
  id: 'bs1', art: 'feststellung', finanzamt: 'Finanzamt Beispielstadt', steuernummer: '00/000/00000', datum: '2027-03-15', veranlagungszeitraum: null,
  zweck: 'der Erziehung und Bildung (§ 52 Abs. 2 Satz 1 Nr. 7 AO)', ort: 'Wildeshausen', erfasst_am: '2027-03-20T10:00:00Z', erfasst_von_mitglied: 'm-carla',
};
const AUSSTELLER = { name: 'Förderverein Sternschnuppe Wildeshausen', strasse: 'Regenbogenweg 1', plz: '27793', ort: 'Wildeshausen' };
const BESCHEID_DOPPEL = { art: 'feststellung', finanzamt: 'Finanzamt Beispielstadt', steuernummer: '00/000/00000', datum: '2027-03-15', veranlagungszeitraum: null, zweck: BESCHEID.zweck };
/** @param {Partial<Record<string, any>>} x @param {Record<string, any>} doppel */
const bestaetigung = (x, doppel) => ({
  id: 'z', nummer: '2028-001', art: 'einzel', spender_id: 's', bescheid_id: 'bs1', jahr: 2027, betrag: 0, ausgestellt_am: '2028-01-08', unterzeichner_amt: 'kassenwart',
  unterzeichner_mitglied: 'm-carla', muster: 'bmf-2013-11-07', ausgestellt_von_mitglied: 'm-carla', storniert_am: null, storniert_von_mitglied: null,
  storno_grund: null, ...x,
  doppel: {
    nummer: x.nummer ?? '2028-001', art: x.art ?? 'einzel', jahr: 2027, betrag: x.betrag, aussteller: AUSSTELLER, bescheid: BESCHEID_DOPPEL, ort: 'Wildeshausen',
    ausgestellt_am: x.ausgestellt_am ?? '2028-01-08', unterzeichner: { name: 'Carla Kasse', amt: 'kassenwart' }, sach: null, ...doppel,
  },
});
const EINZEL = bestaetigung({ id: 'z1', spender_id: 's-ohne', betrag: 3000, storniert_am: '2028-01-09T10:00:00Z', storno_grund: 'Betrag falsch' }, {
  zuwendender: { name: 'Rita Regenschirm', strasse: 'Regenbogenweg 2', plz: '27793', ort: 'Wildeshausen' },
  zeitraum: { von: '2027-08-02', bis: '2027-08-02' }, posten: [{ datum: '2027-08-02', art: 'geld', betrag: 3000, verzicht: false }],
});
const SACH = bestaetigung({ id: 'z2', nummer: '2028-002', art: 'sach', spender_id: 's-auto', betrag: 50000, ausgestellt_am: '2028-01-09' }, {
  zuwendender: { name: 'Autohaus Beispiel GmbH', strasse: 'Industriestraße 1', plz: '27793', ort: 'Wildeshausen' },
  zeitraum: { von: '2027-09-14', bis: '2027-09-14' }, posten: [{ datum: '2027-09-14', art: 'sach', betrag: 50000, verzicht: false }],
  sach: { gegenstand: 'Laufrad, neu', herkunft: 'betrieb', wertermittlung: 'rechnung', nachweis: 'Rechnung' },
});
const SAMMEL = bestaetigung({ id: 'z3', nummer: '2028-003', art: 'sammel', spender_id: 's-holger', betrag: 32500, ausgestellt_am: '2028-01-10' }, {
  zuwendender: { name: 'Holger Beispiel', strasse: 'Lindenweg 3', plz: '27793', ort: 'Wildeshausen' },
  zeitraum: { von: '2027-01-01', bis: '2027-12-31' },
  posten: [{ datum: '2027-03-05', art: 'geld', betrag: 10000, verzicht: false }, { datum: '2027-06-19', art: 'geld', betrag: 22500, verzicht: false }],
});
const ZAHLUNGEN = [
  { id: 'za1', sollstellung_id: 'so1', mitglied_id: 'm-emil', eingang_am: '2027-01-15', betrag: 2400, art: 'lastschrift', erfasst_am: '2027-01-15T10:00:00Z',
    erfasst_von_mitglied: 'm-carla', storniert_am: null, storniert_von_mitglied: null, storno_grund: null },
];

/**
 * Spenden, Kasse und Zuwendungsbestätigungen nachbilden; liefert die Aufrufe der Funktionen.
 * @param {import('@playwright/test').Page} page
 * @param {{ bestaetigungen?: any[], bescheide?: any[] }} [o]
 */
async function nachbilden(page, o = {}) {
  /** @type {{ name: string, inhalt: any }[]} */
  const aufrufe = [];
  let bestaetigungen = o.bestaetigungen ?? [SACH];
  await page.route(`${SUPABASE}/rest/v1/**`, route => {
    const url = new URL(route.request().url());
    const tabelle = url.pathname.split('/').pop() ?? '';
    if (url.pathname.includes('/rpc/')) {
      aufrufe.push({ name: tabelle, inhalt: route.request().postDataJSON() });
      if (tabelle === 'bestaetigung_erstellen') bestaetigungen = [SAMMEL, ...bestaetigungen];
      return route.fulfill({ json: tabelle === 'bestaetigung_erstellen' ? 'z3' : 'neu' });
    }
    /** @type {Record<string, any[]>} */
    const daten = {
      mitglieder: MITGLIEDER, spender: SPENDER, spenden: SPENDEN, kategorien: KATEGORIEN, buchungen: url.searchParams.get('jahr')?.startsWith('gt.') ? [] : BUCHUNGEN,
      steuerbescheide: o.bescheide ?? [BESCHEID], zuwendungsbestaetigungen: bestaetigungen,
      zuwendungsbestaetigung_posten: bestaetigungen.filter(b => !b.storniert_am).flatMap(b => b.id === 'z2' ? [{ id: 'p2', bestaetigung_id: 'z2', spende_id: 'sp3', zahlung_id: null, datum: '2027-09-14', betrag: 50000, aktiv: true }]
        : b.id === 'z3' ? ['sp1', 'sp2'].map(s => ({ id: `p-${s}`, bestaetigung_id: 'z3', spende_id: s, zahlung_id: null, datum: '2027-03-05', betrag: 1, aktiv: true })) : []),
      zahlungen: ZAHLUNGEN, sollstellungen: [], konten: [], kontostaende: [], belege: [], verein_intern: [{ iban: null, kontoinhaber: null, kreditinstitut: null, glaeubiger_id: null }],
    };
    if (!(tabelle in daten)) return route.fallback();
    const id = url.searchParams.get('id')?.replace(/^eq\./, '');
    if (tabelle === 'zuwendungsbestaetigungen' && id) {
      const eine = bestaetigungen.find(x => x.id === id);
      return route.fulfill({ json: eine ? [eine] : [] });
    }
    const json = tabelle === 'zuwendungsbestaetigungen' ? bestaetigungen.map(x => ({ ...x, doppel: undefined })) : daten[tabelle];
    if (route.request().method() === 'HEAD') return route.fulfill({ status: 200, headers: { 'content-range': `*/${json.length}`, 'access-control-expose-headers': 'content-range' }, body: '' });
    return route.fulfill({ json, headers: { 'content-range': `0-${Math.max(0, json.length - 1)}/${json.length}`, 'access-control-expose-headers': 'content-range' } });
  });
  return aufrufe;
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2028-01-10T12:00:00+01:00'));
  await vereinNachbilden(page);
});

test('Bestätigungen: Kacheln, Stand je Spender, Sammelbestätigung erstellen und drucken (Kassenwart, S1–S5)', async ({ page }) => {
  await angemeldet(page);
  const aufrufe = await nachbilden(page);
  await kontenNachbilden(page);
  await page.goto('./#/spenden/bestaetigungen');
  await page.getByLabel('Zuwendungen aus').selectOption('2027');
  await expect(page.getByText('Bescheid: Feststellung nach § 60a AO vom 15.03.2027 · gültig für neue Bestätigungen bis 15.03.2030')).toBeVisible();
  await expect(page.locator('.kachel').filter({ hasText: 'Offen zu bestätigen' })).toContainText('2 Spender');
  await expect(page.locator('.kachel').filter({ hasText: 'Ausgestellt für 2027' })).toContainText('zuletzt Nr. 2028-002 am 09.01.2028');
  await expect(page.locator('.kachel').filter({ hasText: 'Ohne Bestätigung' })).toContainText('anonym 62,30 € · 1 Verzicht · 1 Anschrift fehlt');
  await expect(page.getByRole('row', { name: /Holger Beispiel/ })).toContainText('Sammelbestätigung');
  await expect(page.getByRole('row', { name: /Emil Regenbogen/ })).toContainText('bis 300 €: Kontoauszug genügt');
  await expect(page.getByRole('row', { name: /Autohaus Beispiel/ })).toContainText('Nr. 2028-002');
  await expect(page.getByRole('row', { name: /Ben Muster/ })).toContainText('Spender wünscht keine Bestätigung');
  await expect(page.getByRole('row', { name: /Rita Regenschirm/ })).toContainText('erst Anschrift ergänzen');
  await expect(page.getByRole('row', { name: /Rita Regenschirm/ }).getByRole('link', { name: 'Anschrift' })).toBeVisible();

  await page.getByRole('row', { name: /Holger Beispiel/ }).getByRole('button', { name: 'Erstellen …' }).click();
  const dialog = page.getByRole('dialog', { name: 'Zuwendungsbestätigung für Holger Beispiel' });
  await expect(dialog).toContainText('Geld · Buchung 2027-0012');
  await expect(dialog).toContainText('Sammelbestätigung · 2 Geldzuwendungen');
  await expect(dialog).toContainText('325,00');
  await expect(dialog.getByLabel('Nummer')).toHaveValue('2028-003 (nächste freie)');
  await expect(dialog.getByLabel('Unterschrift')).toContainText('Kassenwart (Carla Kasse)');
  await dialog.getByRole('checkbox').first().uncheck();
  await expect(dialog).toContainText('Einzelbestätigung · 1 Geldzuwendung');
  await dialog.getByRole('checkbox').first().check();
  await dialog.getByLabel('Ausgestellt am').fill('2027-12-30');
  await expect(dialog.getByText('Nicht in einem Vorjahr.')).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Erstellen und drucken' })).toBeDisabled();
  await dialog.getByLabel('Ausgestellt am').fill('2028-01-10');
  await dialog.getByRole('button', { name: 'Erstellen und drucken' }).click();
  await expect(page).toHaveURL(/#\/spenden\/bestaetigung\/z3$/);
  expect(aufrufe).toEqual([{ name: 'bestaetigung_erstellen', inhalt: { spender: 's-holger', spenden: ['sp1', 'sp2'], zahlungen: [], ausgestellt_am: '2028-01-10', unterzeichner: 'kassenwart' } }]);

  const blatt = page.locator('article.a4').first();
  await expect(blatt.getByRole('heading', { name: /Sammelbestätigung über Geldzuwendungen\/Mitgliedsbeiträge/ })).toBeVisible();
  await expect(blatt).toContainText('Holger Beispiel, Lindenweg 3, 27793 Wildeshausen');
  await expect(blatt).toContainText('dreihundertfünfundzwanzig Euro');
  await expect(blatt).toContainText('01.01.2027 – 31.12.2027');
  await expect(blatt).toContainText('Wir fördern nach unserer Satzung die Erziehung und Bildung');
  await expect(blatt).toContainText('keine weiteren Bestätigungen');
  await expect(blatt).toContainText('Wildeshausen, 10.01.2028 · Carla Kasse (Kassenwart)');
  await expect(blatt.locator('.doppel')).toHaveCount(0);
  const anlage = page.locator('article.anlage-seite');
  await expect(anlage.getByRole('heading', { name: 'Anlage zur Sammelbestätigung Nr. 2028-003' })).toBeVisible();
  await expect(anlage.locator('tbody tr')).toHaveCount(3);
  await expect(anlage.locator('tr.summe')).toContainText('325,00');
});

test('Mitgliedsbeiträge nur auf Wunsch aufnehmen (Mitglied als Spender)', async ({ page }) => {
  await angemeldet(page);
  const aufrufe = await nachbilden(page);
  await kontenNachbilden(page);
  await page.goto('./#/spenden/bestaetigungen');
  await page.getByLabel('Zuwendungen aus').selectOption('2027');
  await page.getByRole('row', { name: /Emil Regenbogen/ }).getByRole('button', { name: 'Erstellen …' }).click();
  const dialog = page.getByRole('dialog', { name: 'Zuwendungsbestätigung für Emil Regenbogen' });
  await expect(dialog).toContainText('Einzelbestätigung · 1 Geldzuwendung');
  await dialog.getByRole('checkbox', { name: /Mitgliedsbeiträge 2027 aufnehmen \(gezahlt: 24,00/ }).check();
  await expect(dialog).toContainText('Sammelbestätigung · 2 Geldzuwendungen');
  await expect(dialog).toContainText('174,00');
  await dialog.getByLabel('Unterschrift').selectOption('vorsitz');
  await dialog.getByRole('button', { name: 'Erstellen und drucken' }).click();
  await expect(page).toHaveURL(/#\/spenden\/bestaetigung\/z3$/);
  expect(aufrufe[0].inhalt).toEqual({ spender: 's-emil', spenden: ['sp4'], zahlungen: ['za1'], ausgestellt_am: '2028-01-10', unterzeichner: 'vorsitz' });
});

test('Doppel einer Sachzuwendung, stornierte Bestätigung, ohne Bescheid keine Bestätigung', async ({ page }) => {
  await angemeldet(page);
  await nachbilden(page, { bestaetigungen: [SACH, EINZEL] });
  await page.goto('./#/spenden/bestaetigung/z2/doppel');
  const blatt = page.locator('article.a4');
  await expect(blatt.getByRole('heading', { name: /Bestätigung über Sachzuwendungen/ })).toBeVisible();
  await expect(blatt.locator('.doppel')).toHaveText('Doppel');
  await expect(blatt).toContainText('fünfhundert Euro');
  await expect(blatt).toContainText('Laufrad, neu; Wert nach Rechnung (Rechnung)');
  await expect(blatt.locator('.ankreuz').filter({ hasText: 'aus dem Betriebsvermögen' }).locator('.kk')).toHaveText('x');
  await expect(blatt.locator('.ankreuz').filter({ hasText: 'aus dem Privatvermögen' }).locator('.kk')).toHaveText('');
  await expect(blatt).not.toContainText('Verzicht auf Erstattung von Aufwendungen');
  await page.goto('./#/spenden/bestaetigung/z1');
  await expect(page.getByText('Storniert am 09.01.2028: Betrag falsch – nicht mehr gültig.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Drucken' })).toBeDisabled();
  await expect(page.locator('article.a4')).toContainText('Es handelt sich um den Verzicht auf Erstattung von Aufwendungen');
  await page.goto('./#/spenden/bestaetigung/gibt-es-nicht');
  await expect(page.getByText('Diese Bestätigung gibt es nicht.')).toBeVisible();
});

test('ohne Bescheid Hinweis; ohne Amt Kassenwart keine Knöpfe (Vorsitz liest)', async ({ page }) => {
  await angemeldet(page, 'anna.beispiel@example.org', 'vorsitz');
  await nachbilden(page, { bescheide: [] });
  await page.goto('./#/spenden/bestaetigungen');
  await page.getByLabel('Zuwendungen aus').selectOption('2027');
  await expect(page.getByText('Noch keine Angaben zur Steuerbegünstigung')).toBeVisible();
  await expect(page.getByRole('row', { name: /Holger Beispiel/ })).toContainText('offen');
  await expect(page.getByRole('button', { name: 'Erstellen …' })).toHaveCount(0);
  await expect(page.getByText('Bestätigungen erstellt der Kassenwart')).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('.mkarte').filter({ hasText: 'Holger Beispiel' })).toContainText('offen · Sammelbestätigung');
  await expect(page.locator('.mkarte').filter({ hasText: 'Autohaus' })).toContainText('Nr. 2028-002 · Sachzuwendung · 09.01.2028');
});

test('Einstellungen → Verein: Steuerbegünstigung ansehen und neuen Bescheid erfassen (S8)', async ({ page }) => {
  await angemeldet(page);
  const aufrufe = await nachbilden(page);
  await kontenNachbilden(page);
  await page.goto('./#/einstellungen/verein');
  const box = page.getByRole('region', { name: 'Steuerbegünstigung' });
  await expect(box).toContainText('Feststellung nach § 60a AO');
  await expect(box).toContainText('Finanzamt Beispielstadt · StNr. 00/000/00000');
  await expect(box).toContainText('gültig bis 15.03.2030');
  await expect(box).toContainText('Kassenwart (aktuell Carla Kasse), vertretungsweise Vorsitz');
  // auf den Bescheid verweist eine Bestätigung: nur neuer Bescheid
  await expect(box.getByRole('button', { name: 'Korrigieren' })).toHaveCount(0);
  await box.getByRole('button', { name: 'Neuer Bescheid' }).click();
  const dialog = page.getByRole('dialog', { name: 'Angaben zur Steuerbegünstigung' });
  await expect(dialog.getByLabel('Letzter Veranlagungszeitraum')).toBeDisabled();
  await dialog.getByRole('button', { name: 'Speichern' }).click();
  await expect(dialog.getByText('Bitte ausfüllen.').first()).toBeVisible();
  await dialog.getByRole('radio', { name: /Freistellungsbescheid/ }).check();
  await dialog.getByLabel('Datum des Bescheids').fill('2028-01-05');
  await dialog.getByLabel('Letzter Veranlagungszeitraum').fill('2024–2026');
  await dialog.getByLabel('Begünstigter Zweck').fill('der Jugendhilfe');
  await expect(dialog.getByText('Weicht vom Satzungszweck ab')).toBeVisible();
  await dialog.getByLabel('Begünstigter Zweck').fill(BESCHEID.zweck);
  await dialog.getByRole('button', { name: 'Speichern' }).click();
  await expect(dialog).toBeHidden();
  expect(aufrufe).toEqual([{ name: 'steuerbescheid_erfassen', inhalt: {
    art: 'freistellung', finanzamt: 'Finanzamt Beispielstadt', steuernummer: '00/000/00000', datum: '2028-01-05', veranlagungszeitraum: '2024–2026',
    zweck: BESCHEID.zweck, ort: 'Wildeshausen',
  } }]);
});

test('Vorsitz: Steuerbegünstigung nur lesen, Bestätigung nur als Doppel ohne Drucken', async ({ page }) => {
  await angemeldet(page, 'anna.beispiel@example.org', 'vorsitz');
  await nachbilden(page);
  await kontenNachbilden(page);
  await page.goto('./#/einstellungen/verein');
  const box = page.getByRole('region', { name: 'Steuerbegünstigung' });
  await expect(box).toContainText('gültig bis 15.03.2030');
  await expect(box.getByRole('button')).toHaveCount(0);
  await page.goto('./#/spenden/bestaetigung/z2');
  await expect(page.locator('article.a4 .doppel')).toHaveText('Doppel');
  await expect(page.getByRole('button', { name: 'Drucken' })).toHaveCount(0);
});

test('Bestätigungen am Spender: Nummer je Jahr, Doppel, stornieren mit Grund (S7)', async ({ page }) => {
  await angemeldet(page);
  const alt = { ...EINZEL, id: 'z0', nummer: '2027-003', spender_id: 's-holger', jahr: 2026, betrag: 10000, ausgestellt_am: '2027-01-11' };
  const aufrufe = await nachbilden(page, { bestaetigungen: [SAMMEL, SACH, alt] });
  await page.goto('./#/spenden/spender/s-holger');
  await expect(page.getByText('Eine geänderte Anschrift gilt nur für neue Bestätigungen')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Spenden' }).getByRole('row', { name: /^2027 / })).toContainText('Nr. 2028-003');
  const box = page.getByRole('region', { name: 'Zuwendungsbestätigungen' });
  await expect(box.locator('tbody tr')).toHaveCount(2);
  const zeile = box.getByRole('row', { name: /2028-003/ });
  await expect(zeile).toContainText('Sammelbestätigung · 2 Geldzuwendungen');
  await expect(zeile).toContainText('10.01.2028 · Carla Kasse');
  await expect(zeile.getByRole('link', { name: 'Doppel' })).toHaveAttribute('href', '#/spenden/bestaetigung/z3/doppel');
  const storniert = box.getByRole('row', { name: /2027-003/ });
  await expect(storniert).toContainText('storniert 09.01.2028: Betrag falsch');
  await expect(storniert.getByRole('button')).toHaveCount(0);
  await zeile.getByRole('button', { name: 'Stornieren …' }).click();
  const dialog = page.getByRole('dialog', { name: 'Zuwendungsbestätigung 2028-003 stornieren?' });
  await expect(dialog.getByRole('button', { name: 'Stornieren' })).toBeDisabled();
  await dialog.getByLabel('Grund').fill('Anschrift falsch');
  await dialog.getByRole('button', { name: 'Stornieren' }).click();
  await expect(page.getByText('Bestätigung storniert. Die Zuwendungen sind wieder offen.')).toBeVisible();
  expect(aufrufe).toEqual([{ name: 'bestaetigung_stornieren', inhalt: { bestaetigung: 'z3', grund: 'Anschrift falsch' } }]);
});

test('Vorsitz am Spender: Doppel ja, Stornieren nein', async ({ page }) => {
  await angemeldet(page, 'anna.beispiel@example.org', 'vorsitz');
  await nachbilden(page, { bestaetigungen: [SAMMEL] });
  await page.goto('./#/spenden/spender/s-holger');
  const box = page.getByRole('region', { name: 'Zuwendungsbestätigungen' });
  await expect(box.getByRole('link', { name: 'Doppel' })).toBeVisible();
  await expect(box.getByRole('button', { name: 'Stornieren …' })).toHaveCount(0);
});

test('Hinweisblatt bis 300 € aus dem gültigen Bescheid, ohne Bescheid nicht (S9)', async ({ page }) => {
  await angemeldet(page);
  await nachbilden(page);
  await page.goto('./#/spenden/bestaetigungen');
  await page.getByRole('link', { name: 'Hinweisblatt bis 300 €' }).click();
  const blatt = page.getByRole('article', { name: 'Hinweis für Spenden und Mitgliedsbeiträge bis 300 €' });
  await expect(blatt).toContainText('§ 50 Abs. 4 EStDV');
  await expect(blatt).toContainText('Förderung der Erziehung und Bildung (§ 52 Abs. 2 Satz 1 Nr. 7 AO)');
  await expect(blatt).toContainText('vom Finanzamt Beispielstadt, StNr. 00/000/00000, mit Bescheid vom 15.03.2027 nach § 60a AO gesondert festgestellt');
  await expect(blatt).toContainText('Stand der Angaben: 10.01.2028.');
  await expect(page.getByRole('button', { name: 'Drucken' })).toBeVisible();
});

test('Hinweisblatt ohne gültigen Bescheid', async ({ page }) => {
  await angemeldet(page);
  await nachbilden(page, { bescheide: [{ ...BESCHEID, datum: '2024-03-15' }] });
  await page.goto('./#/spenden/hinweisblatt');
  await expect(page.getByText('Ohne gültigen Bescheid gibt es kein Hinweisblatt')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Drucken' })).toHaveCount(0);
});
