import { describe, expect, it } from 'vitest';
import {
  dateiname, dateiPosten, gutschreiben, kandidaten, ladeLauf, laufAnlegen, laufVerwerfen, ruecklastschrift, sepaDatei, sepaText, vereinBereit, vorabEintragen,
} from '../../js/daten/lastschrift.js';

/**
 * Nachgebildeter Client: jede Kette endet in der Antwort (je Tabelle bzw. Funktion).
 * @param {Record<string, { data?: any, error?: any }>} antwort
 */
function client(antwort) {
  /** @type {any[]} */
  const aufrufe = [];
  const kette = (/** @type {string} */ t) => {
    const k = new Proxy({}, {
      get: (_, name) => name === 'then'
        ? (/** @type {any} */ ok) => Promise.resolve({ data: null, error: null, ...antwort[t] }).then(ok)
        : (/** @type {any[]} */ ...x) => { aufrufe.push([t, name, ...x]); return k; },
    });
    return k;
  };
  return {
    aufrufe,
    from: (/** @type {string} */ t) => kette(t),
    rpc: (/** @type {string} */ name, /** @type {object} */ args) => { aufrufe.push(['rpc', name, args]); return kette(name); },
  };
}

const soll = (/** @type {string} */ id, /** @type {string} */ m, betrag = 2400) => ({
  id, mitglied_id: m, beitragsjahr_beginn: '2027-03-01', faellig_am: '2027-03-01', einzug_am: '2027-03-01', betrag, angelegt_am: '2027-02-09T10:00:00Z', storniert_am: null, storno_grund: null,
});
const mandat = (/** @type {string} */ id, /** @type {string} */ m, referenz = 'FVS-2026-0001') => ({
  id, mitglied_id: m, referenz, form: /** @type {const} */ ('papier'), kontoinhaber: 'Emil Regenbogen', iban_kurz: 'DE89 •••• •••• •••• ••30 00', erteilt_am: '2026-02-01',
  online_nachweis: null, gueltig_ab: '2026-02-01', letzter_einzug: null, beendet_am: null, ende_grund: null, erfasst_am: '2026-02-01T10:00:00Z', erfasst_von_mitglied: null,
});
const vorab = (/** @type {string} */ mandatId, betrag = 2400) => ({ id: `v-${mandatId}`, mandat_id: mandatId, betrag, einzugsmonat: 3, erster_einzug: null, mitgeteilt_am: '2026-02-01', form: /** @type {const} */ ('mandat'), erfasst_am: '2026-02-01T10:00:00Z' });

/** @type {import('../../js/daten/lastschrift.js').LaufDaten} */
const daten = {
  lauf: null, lastschriften: [],
  sollstellungen: [soll('s-emil', 'm-emil'), soll('s-kruemel', 'm-kruemel', 12000), soll('s-ben', 'm-ben')],
  zahlungen: [{ sollstellung_id: 's-emil', betrag: 400, storniert_am: null }, { sollstellung_id: 's-emil', betrag: 2000, storniert_am: '2027-01-01T00:00:00Z' }],
  mandate: [mandat('ma-emil', 'm-emil'), mandat('ma-ben', 'm-ben', 'FVS-2026-0002'), { ...mandat('ma-alt', 'm-kruemel'), beendet_am: '2026-12-01' }],
  vorab: [vorab('ma-emil'), vorab('ma-ben', 1200)],
  ibans: new Map([['ma-emil', 'DE89370400440532013000'], ['ma-ben', 'DE02120300000000202051']]),
  bank: { iban: 'DE02120300000000202051', kontoinhaber: 'Förderverein Sternschnuppe Wildeshausen e. V.', glaeubiger_id: 'DE98ZZZ09999999999' },
};

describe('kandidaten', () => {
  it('Zahlweise je Beitrag: offener Rest per Lastschrift, ohne offenes Mandat oder passende Vorabinformation Überweisung', () => {
    const k = kandidaten(daten, '2027-03-01', '2027-02-09');
    expect(k.map(x => [x.sollstellung.id, x.offen, x.hindernisse])).toEqual([
      ['s-emil', 2000, []], ['s-kruemel', 12000, ['kein-mandat']], ['s-ben', 2400, ['vorab']],
    ]);
    expect(k[2].letzteVorab).toEqual({ betrag: 1200, einzugsmonat: 3, mitgeteiltAm: '2026-02-01' });
  });
  it('Verein bereit nur mit IBAN und Gläubiger-ID', () => {
    expect(vereinBereit(daten.bank)).toBe(true);
    expect(vereinBereit({ ...daten.bank, glaeubiger_id: null })).toBe(false);
  });
});

describe('Laden und Aufrufe', () => {
  it('lädt Lauf, Sollstellungen des Monats, Zahlungen, Mandate, Vorabinformationen und IBANs', async () => {
    const c = client({
      lastschrift_laeufe: { data: { id: 'l1', monat: '2027-03-01' } },
      sollstellungen: { data: [soll('s-emil', 'm-emil')] },
      verein_intern: { data: daten.bank },
      lastschriften: { data: [{ id: 'x', mitglied_id: 'm-ben' }] },
      zahlungen: { data: [] }, mandate: { data: [] }, vorabinformationen: { data: [] },
      mandat_konten: { data: [{ mandat_id: 'ma-emil', iban: 'DE89370400440532013000' }] },
    });
    const d = await ladeLauf(c, '2027-12');
    expect(d?.lauf?.id).toBe('l1');
    expect(d?.ibans.get('ma-emil')).toBe('DE89370400440532013000');
    expect(c.aufrufe).toContainEqual(['lastschrift_laeufe', 'eq', 'monat', '2027-12-01']);
    expect(c.aufrufe).toContainEqual(['sollstellungen', 'lt', 'einzug_am', '2028-01-01']);
    expect(c.aufrufe).toContainEqual(['mandate', 'in', 'mitglied_id', ['m-emil', 'm-ben']]);
  });
  it('ohne Sollstellungen und Lauf: leer; Fehler: null', async () => {
    const leer = await ladeLauf(client({}), '2027-03');
    expect(leer?.sollstellungen).toEqual([]);
    expect(await ladeLauf(client({ sollstellungen: { error: { code: '42501' } } }), '2027-03')).toBeNull();
    expect(await ladeLauf(client({ sollstellungen: { data: [soll('s', 'm')] }, mandat_konten: { error: { code: 'x' } } }), '2027-03')).toBeNull();
  });
  it('Lauf anlegen, verwerfen, gutschreiben, Rücklastschrift, Vorabinformation', async () => {
    const c = client({ lastschriftlauf_anlegen: { data: 'l1' } });
    expect(await laufAnlegen(c, '2027-03', '2027-03-01')).toEqual({ id: 'l1' });
    expect(c.aufrufe[0]).toEqual(['rpc', 'lastschriftlauf_anlegen', { monat: '2027-03-01', faellig_am: '2027-03-01' }]);
    expect(await laufAnlegen(client({ lastschriftlauf_anlegen: { error: { code: '23505' } } }), '2027-03', '2027-03-01')).toEqual({ fehler: 'doppelt' });
    expect(await laufAnlegen({ from: () => null }, '2027-03', '2027-03-01')).toEqual({ fehler: 'fehler' });
    expect(await laufVerwerfen(c, 'l1')).toBe(true);
    expect(await gutschreiben(c, 'l1', '2027-03-01')).toBe(true);
    expect(await ruecklastschrift(client({ ruecklastschrift_erfassen: { error: { code: '42501' } } }), 'x', '2027-03-05', 'MD06')).toEqual({ fehler: 'recht' });
    expect(await laufVerwerfen({ from: () => null }, 'l1')).toEqual({ fehler: 'fehler' });
    expect(c.aufrufe).toContainEqual(['rpc', 'lastschriftlauf_gutschreiben', { lauf: 'l1', am: '2027-03-01' }]);
    const v = client({});
    const zeile = { mandat_id: 'ma', betrag: 2400, einzugsmonat: 3, erster_einzug: '2027-03-01', mitgeteilt_am: '2027-02-09', form: /** @type {const} */ ('email') };
    expect(await vorabEintragen(v, zeile)).toBe(true);
    expect(v.aufrufe).toContainEqual(['vorabinformationen', 'insert', zeile]);
  });
});

describe('SEPA-Datei pain.008.001.08', () => {
  it('Zeichensatz: Umlaute umschreiben, Sonderzeichen weg, kürzen', () => {
    expect(sepaText('Bäckerei Krümel GmbH & Co.', 70)).toBe('Baeckerei Kruemel GmbH + Co.');
    expect(sepaText('Café <b>"x"</b> – Straße', 70)).toBe('Cafe b x /b - Strasse');
    expect(sepaText('a'.repeat(80), 70)).toHaveLength(70);
  });
  it('Datei mit Gruppenkopf, einer Sammellastschrift und Posten', () => {
    const lauf = { ...daten, lastschriften: [{ id: 'x1', lauf_id: 'l1', sollstellung_id: 's-emil', mandat_id: 'ma-emil', mitglied_id: 'm-emil', betrag: 2000, end_to_end_id: 'FVS-2026-0001-2703', zahlung_id: null, rueckgabe_am: null, rueckgabe_grund: null }] };
    const posten = dateiPosten(lauf, (s, ref) => `Mitgliedsbeitrag ${s.beitragsjahr_beginn} Förderverein ${ref}`);
    expect(posten).toHaveLength(1);
    const xml = sepaDatei({
      nachrichtId: 'FVS-202703-abcdef12', erstelltAm: '2027-02-10T09:15:00.123+00:00', faelligAm: '2027-03-01',
      glaeubiger: { name: daten.bank.kontoinhaber ?? '', iban: 'DE02 1203 0000 0000 2020 51', glaeubigerId: 'DE98ZZZ09999999999' }, posten: posten ?? [],
    });
    expect(xml).toContain('xmlns="urn:iso:std:iso:20022:tech:xsd:pain.008.001.08"');
    expect(xml).toContain('<MsgId>FVS-202703-abcdef12</MsgId>');
    expect(xml).toContain('<CreDtTm>2027-02-10T09:15:00</CreDtTm>');
    expect(xml.match(/<NbOfTxs>1<\/NbOfTxs>/g)).toHaveLength(2);
    expect(xml.match(/<CtrlSum>20.00<\/CtrlSum>/g)).toHaveLength(2);
    expect(xml).toContain('<SeqTp>RCUR</SeqTp>');
    expect(xml).toContain('<ReqdColltnDt>2027-03-01</ReqdColltnDt>');
    expect(xml).toContain('<Nm>Foerderverein Sternschnuppe Wildeshausen e. V.</Nm>');
    expect(xml).toContain('<CdtrAcct><Id><IBAN>DE02120300000000202051</IBAN></Id></CdtrAcct>');
    expect(xml).toContain('<Id>DE98ZZZ09999999999</Id>');
    expect(xml).toContain('<MndtId>FVS-2026-0001</MndtId><DtOfSgntr>2026-02-01</DtOfSgntr>');
    expect(xml).toContain('<InstdAmt Ccy="EUR">20.00</InstdAmt>');
    expect(xml).toContain('<IBAN>DE89370400440532013000</IBAN>');
    expect(xml).toContain('<Ustrd>Mitgliedsbeitrag 2027-03-01 Foerderverein FVS-2026-0001</Ustrd>');
    expect(xml).toContain('<EndToEndId>FVS-2026-0001-2703</EndToEndId>');
    expect(dateiname('2027-03')).toBe('sepa-2027-03-fvs.xml');
  });
  it('ohne IBAN eines Postens keine Datei', () => {
    const lauf = { ...daten, ibans: new Map(), lastschriften: [{ id: 'x1', lauf_id: 'l1', sollstellung_id: 's-emil', mandat_id: 'ma-emil', mitglied_id: 'm-emil', betrag: 2000, end_to_end_id: 'E', zahlung_id: null, rueckgabe_am: null, rueckgabe_grund: null }] };
    expect(dateiPosten(lauf, () => 'x')).toBeNull();
  });
});
