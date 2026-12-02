import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { angemeldet, mitgliederNachbilden, SUPABASE, vereinNachbilden } from './supabase.js';

/** Beispiel wie Mockup B5 S6–S9 (fiktiv, offizielle Test-IBANs, Test-Gläubiger-ID): Einzug im März 2027 */
const BANK = { iban: 'DE02120300000000202051', kontoinhaber: null, kreditinstitut: 'Beispielbank Wildeshausen', glaeubiger_id: 'DE98ZZZ09999999999' };
/** @param {string} id @param {string} m @param {number} betrag */
const soll = (id, m, betrag) => ({ id, mitglied_id: m, beitragsjahr_beginn: '2027-03-01', faellig_am: '2027-03-01', einzug_am: '2027-03-01', betrag,
  angelegt_am: '2027-02-09T10:00:00Z', storniert_am: null, storno_grund: null });
/** @param {string} id @param {string} m @param {string} referenz @param {string} inhaber */
const mandat = (id, m, referenz, inhaber) => ({ id, mitglied_id: m, referenz, form: 'papier', kontoinhaber: inhaber, iban_kurz: 'DE89 •••• •••• •••• ••30 00',
  erteilt_am: '2026-11-20', online_nachweis: null, gueltig_ab: '2026-11-22', letzter_einzug: null, beendet_am: null, ende_grund: null, erfasst_am: '2026-11-22T10:00:00Z', erfasst_von_mitglied: 'm-carla' });
const LAUF = { id: 'l-1', monat: '2027-03-01', faellig_am: '2027-03-01', nachricht_id: 'FVS-202703-abcdef12', erstellt_am: '2027-02-10T11:00:00+00:00', erstellt_von_mitglied: 'm-carla', gutgeschrieben_am: null };
const LASTSCHRIFT = { id: 'x-emil', lauf_id: 'l-1', sollstellung_id: 's-emil', mandat_id: 'ma-emil', mitglied_id: 'm-emil', betrag: 2400, end_to_end_id: 'FVS-2026-0003-2703', zahlung_id: null, rueckgabe_am: null, rueckgabe_grund: null };

/**
 * Tabellen und Funktionen nachbilden; liefert die geschriebenen Anfragen.
 * @param {import('@playwright/test').Page} page
 * @param {{ laeufe?: any[], lastschriften?: any[] }} [o]
 */
async function nachbilden(page, o = {}) {
  /** @type {{ ziel: string, inhalt: any }[]} */
  const geschrieben = [];
  const daten = /** @type {Record<string, any[]>} */ ({
    mindestbeitraege: [], nachlaesse: [], zahlungen: [],
    beitraege: [
      { mitglied_id: 'm-emil', betrag: 2400, einzugsmonat: 3, erklaert_am: null },
      { mitglied_id: 'm-anna', betrag: 2400, einzugsmonat: 3, erklaert_am: null },
      { mitglied_id: 'm-kruemel', betrag: 12000, einzugsmonat: 3, erklaert_am: null },
    ],
    sollstellungen: [soll('s-emil', 'm-emil', 2400), soll('s-anna', 'm-anna', 2400), soll('s-kruemel', 'm-kruemel', 12000)],
    mandate: [mandat('ma-emil', 'm-emil', 'FVS-2026-0003', 'Emil Regenbogen'), mandat('ma-anna', 'm-anna', 'FVS-2026-0001', 'Anna Beispiel')],
    // Anna: zuletzt 12 € mitgeteilt (Betrag geändert)
    vorabinformationen: [
      { id: 'v-emil', mandat_id: 'ma-emil', betrag: 2400, einzugsmonat: 3, erster_einzug: null, mitgeteilt_am: '2026-11-20', form: 'mandat', erfasst_am: '2026-11-22T10:00:00Z' },
      { id: 'v-anna', mandat_id: 'ma-anna', betrag: 1200, einzugsmonat: 3, erster_einzug: null, mitgeteilt_am: '2026-11-20', form: 'mandat', erfasst_am: '2026-11-22T10:00:00Z' },
    ],
    mandat_konten: [{ mandat_id: 'ma-emil', iban: 'DE89370400440532013000' }, { mandat_id: 'ma-anna', iban: 'DE12500105170648489890' }],
    lastschrift_laeufe: o.laeufe ?? [], lastschriften: o.lastschriften ?? [], verein_intern: [BANK],
  });
  for (const t of Object.keys(daten)) {
    await page.route(`${SUPABASE}/rest/v1/${t}*`, route => {
      const req = route.request();
      if (req.method() === 'GET') return route.fulfill({ json: daten[t] });
      geschrieben.push({ ziel: t, inhalt: req.postDataJSON() });
      return route.fulfill({ status: 201, json: null });
    });
  }
  await page.route(`${SUPABASE}/rest/v1/rpc/*`, route => {
    const req = route.request();
    const name = new URL(req.url()).pathname.split('/').pop() ?? '';
    geschrieben.push({ ziel: name, inhalt: req.postDataJSON() });
    if (name === 'lastschriftlauf_anlegen') {
      daten.lastschrift_laeufe = [LAUF];
      daten.lastschriften = [LASTSCHRIFT];
      return route.fulfill({ json: 'l-1' });
    }
    return route.fulfill({ status: 204, body: '' });
  });
  return geschrieben;
}

test.beforeEach(async ({ page }) => {
  await vereinNachbilden(page);
});

test('Beitragslauf März 2027: Prüfliste, Zahlweise, SEPA-Datei erstellen und herunterladen (S6)', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-02-10T12:00:00+01:00'));
  await angemeldet(page);
  await mitgliederNachbilden(page);
  const geschrieben = await nachbilden(page);
  await page.goto('./#/beitraege/lauf/2027-03');
  const box = page.getByRole('region', { name: 'SEPA-Lastschrift März 2027' });
  await expect(box).toBeVisible();
  await expect(box.getByText('Sollstellung für März angelegt (09.02.2027)')).toBeVisible();
  await expect(box.getByText('Gläubiger-ID und Bankverbindung des Vereins eingetragen')).toBeVisible();
  await expect(box.getByText(/1 Beitrag mit gültigem Mandat/)).toBeVisible();
  await expect(box.getByText(/Betrag oder Einzug seit der letzten Vorabinformation geändert .* bis 15\.02\.2027/)).toBeVisible();
  await expect(box.getByLabel('Fälligkeit (Einzug am)')).toHaveValue('2027-03-01');
  await expect(box.getByText('Montag · Datei bei der Bank einreichen bis 26.02.2027', { exact: false })).toBeVisible();
  const tabelle = box.locator('table.tabelle');
  await expect(tabelle.getByRole('row', { name: /Emil Regenbogen/ })).toContainText('LastschriftFVS-2026-0003');
  await expect(tabelle.getByRole('row', { name: /Anna Beispiel/ })).toContainText('ÜberweisungVorabinformation fehlt');
  await expect(tabelle.getByRole('row', { name: /Bäckerei Krümel GmbH/ })).toContainText('Überweisungkein Mandat');
  await expect(box.locator('.kachel')).toContainText('24,00 €');
  // Fälligkeit am Wochenende: nicht möglich
  await box.getByLabel('Fälligkeit (Einzug am)').fill('2027-03-06');
  await expect(box.getByText(/Bitte einen Bankarbeitstag/)).toBeVisible();
  await expect(box.getByRole('button', { name: 'SEPA-Datei erstellen (pain.008)' })).toBeDisabled();
  await box.getByLabel('Fälligkeit (Einzug am)').fill('2027-03-01');

  const download = page.waitForEvent('download');
  await box.getByRole('button', { name: 'SEPA-Datei erstellen (pain.008)' }).click();
  const datei = await download;
  expect(datei.suggestedFilename()).toBe('sepa-2027-03-fvs.xml');
  const xml = await readFile(/** @type {string} */ (await datei.path()), 'utf8');
  expect(xml).toContain('pain.008.001.08');
  expect(xml).toContain('<MsgId>FVS-202703-abcdef12</MsgId>');
  expect(xml).toContain('<ReqdColltnDt>2027-03-01</ReqdColltnDt>');
  expect(xml).toContain('<IBAN>DE89370400440532013000</IBAN>');
  expect(xml).toContain('<Id>DE98ZZZ09999999999</Id>');
  expect(xml).toContain('<Ustrd>Mitgliedsbeitrag Maer 2027 - Feb 2028 Mandat FVS-2026-0003</Ustrd>');
  expect(geschrieben).toContainEqual({ ziel: 'lastschriftlauf_anlegen', inhalt: { monat: '2027-03-01', faellig_am: '2027-03-01' } });
  await expect(page.getByRole('status').filter({ hasText: 'SEPA-Datei erstellt und heruntergeladen.' })).toBeVisible();
  await expect(box.getByText(/sepa-2027-03-fvs\.xml · erstellt 10\.02\.2027 von Carla Kasse · 1 Einzug · 24,00 € · Fälligkeit 01\.03\.2027/)).toBeVisible();
  await expect(box.getByRole('row', { name: /Emil Regenbogen/ })).toContainText('eingereicht · Einzug 01.03.2027');
  await expect(box.getByRole('button', { name: 'Einzug gutgeschrieben' })).toBeDisabled();
  await expect(box.getByRole('button', { name: 'Erneut herunterladen' })).toBeVisible();
});

test('Einzug gutgeschrieben und Lauf verwerfen', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-03-02T12:00:00+01:00'));
  await angemeldet(page);
  await mitgliederNachbilden(page);
  const geschrieben = await nachbilden(page, { laeufe: [LAUF], lastschriften: [LASTSCHRIFT] });
  await page.goto('./#/beitraege/lauf/2027-03');
  const box = page.getByRole('region', { name: 'SEPA-Lastschrift März 2027' });
  await box.getByRole('button', { name: 'Einzug gutgeschrieben' }).click();
  const dialog = page.getByRole('dialog', { name: 'Einzug gutgeschrieben' });
  await expect(dialog).toContainText('1 Beitrag (24,00 €)');
  await expect(dialog.getByLabel('Gutgeschrieben am')).toHaveValue('2027-03-02');
  await dialog.getByRole('button', { name: 'Gutschrift eintragen' }).click();
  await expect(dialog).toBeHidden();
  expect(geschrieben).toContainEqual({ ziel: 'lastschriftlauf_gutschreiben', inhalt: { lauf: 'l-1', am: '2027-03-02' } });

  await box.getByRole('button', { name: 'Lauf verwerfen' }).click();
  const verwerfen = page.getByRole('dialog', { name: 'Lauf verwerfen' });
  await verwerfen.getByRole('button', { name: 'Lauf verwerfen' }).click();
  await expect(verwerfen).toBeHidden();
  expect(geschrieben).toContainEqual({ ziel: 'lastschriftlauf_verwerfen', inhalt: { lauf: 'l-1' } });
});

test('Rücklastschrift erfassen (S7, S8)', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-03-05T12:00:00+01:00'));
  await angemeldet(page);
  await mitgliederNachbilden(page);
  const geschrieben = await nachbilden(page, { laeufe: [{ ...LAUF, gutgeschrieben_am: '2027-03-01' }], lastschriften: [{ ...LASTSCHRIFT, zahlung_id: 'z-1' }] });
  await page.goto('./#/beitraege/lauf/2027-03');
  const box = page.getByRole('region', { name: 'SEPA-Lastschrift März 2027' });
  await expect(box.getByRole('row', { name: /Emil Regenbogen/ })).toContainText('bezahlt am 01.03.2027');
  await expect(box.getByRole('row', { name: /eingezogen/ })).toContainText('24,00 €');
  await box.getByRole('button', { name: 'Rücklastschrift' }).click();
  const dialog = page.getByRole('dialog', { name: 'Rücklastschrift erfassen' });
  await expect(dialog).toContainText('Emil Regenbogen · 24,00 € · FVS-2026-0003 · 01.03.2027');
  await expect(dialog).toContainText('Das Mandat bleibt');
  await dialog.getByLabel('Grund').selectOption('AC04');
  await expect(dialog).toContainText('Das Mandat wird beendet');
  await dialog.getByRole('button', { name: 'Rücklastschrift speichern' }).click();
  await expect(dialog).toBeHidden();
  expect(geschrieben).toContainEqual({ ziel: 'ruecklastschrift_erfassen', inhalt: { lastschrift: 'x-emil', am: '2027-03-05', grund: 'AC04' } });
});

test('Vorabinformation nach Änderung des Betrags: E-Mail-Text und eintragen (S9)', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-02-10T12:00:00+01:00'));
  await angemeldet(page);
  await mitgliederNachbilden(page);
  const geschrieben = await nachbilden(page);
  await page.goto('./#/beitraege/lauf/2027-03');
  await page.getByRole('link', { name: 'Vorabinformation erstellen …' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Vorabinformation zur Lastschrift');
  await expect(page.getByText('Betrag geändert: 12,00 € → 24,00 €')).toBeVisible();
  await expect(page.getByText(/Spätestens am 15\.02\.2027 senden/)).toBeVisible();
  const text = page.getByLabel('E-Mail-Text (bearbeitbar)');
  await expect(text).toHaveValue(/Betreff: Ihr Mitgliedsbeitrag – Lastschrift am 01\.03\.2027/);
  await expect(text).toHaveValue(/Guten Tag Anna Beispiel,/);
  await expect(text).toHaveValue(/24,00 € je Beitragsjahr\. Wir ziehen ihn am 01\.03\.2027 und danach jährlich im März/);
  await expect(text).toHaveValue(/Gläubiger-ID: DE98ZZZ09999999999\nMandatsreferenz: FVS-2026-0001/);
  await expect(page.getByRole('link', { name: 'Im E-Mail-Programm öffnen' })).toHaveAttribute('href', /^mailto:anna\.beispiel%40example\.org\?subject=/);
  await page.getByRole('button', { name: 'Als mitgeteilt eintragen' }).click();
  await expect(page).toHaveURL(/#\/beitraege\/lauf\/2027-03$/);
  expect(geschrieben).toContainEqual({ ziel: 'vorabinformationen', inhalt: { mandat_id: 'ma-anna', betrag: 2400, einzugsmonat: 3, erster_einzug: '2027-03-01', mitgeteilt_am: '2027-02-10', form: 'email' } });
});

test('Vorsitz sieht keine Lastschrift im Beitragslauf', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-02-10T12:00:00+01:00'));
  await angemeldet(page, 'anna.beispiel@example.org', 'vorsitz');
  await mitgliederNachbilden(page);
  /** @type {string[]} */
  const gelesen = [];
  page.on('request', r => { if (r.url().includes('lastschrift')) gelesen.push(r.url()); });
  await nachbilden(page);
  await page.goto('./#/beitraege/lauf/2027-03');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Beitragslauf März 2027/);
  await expect(page.getByRole('region', { name: /SEPA-Lastschrift/ })).toHaveCount(0);
  expect(gelesen).toEqual([]);
});
