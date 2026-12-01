import { describe, expect, it } from 'vitest';
import {
  beitragslauf, nachzuholen, betragEingabe, centAus, euro, ladeBeitragVon, ladeMindestbeitrag, ladeMindestbeitraege, einzuegeJeMonat, ergebnis, ladeBeitragsdaten, mindestbeitragEintragen, nachlassEintragen,
  sollstellungenAnlegen, speichereBeitrag, stornieren,
} from '../../js/daten/beitraege.js';

/**
 * Nachgebildeter Client: jede Kette endet in `antwort` (oder je Tabelle).
 * @param {{ data?: any, error?: any } | Record<string, { data?: any, error?: any }>} antwort
 */
function client(antwort, jeTabelle = false) {
  /** @type {any[]} */
  const aufrufe = [];
  return {
    aufrufe,
    from: (/** @type {string} */ t) => {
      aufrufe.push(['from', t]);
      const a = jeTabelle ? /** @type {any} */ (antwort)[t] : antwort;
      const kette = new Proxy({}, {
        get: (_, name) => name === 'then'
          ? (/** @type {any} */ ok) => Promise.resolve({ data: null, error: null, ...a }).then(ok)
          : (/** @type {any[]} */ ...x) => { aufrufe.push([name, ...x]); return kette; },
      });
      return kette;
    },
  };
}

/** Beispieldaten (fiktiv, AGENTS.md) */
const M = [
  { id: 'm-anna', name: 'Anna Beispiel', eingetreten_am: '2026-11-22', ausgetreten_am: null },
  { id: 'm-kruemel', name: 'Bäckerei Krümel GmbH', eingetreten_am: '2026-11-22', ausgetreten_am: null },
  { id: 'm-emil', name: 'Emil Regenbogen', eingetreten_am: '2026-11-22', ausgetreten_am: '2026-12-31' },
  { id: 'm-familie', name: 'Familie Sonnenschein', eingetreten_am: '2026-11-22', ausgetreten_am: null },
  { id: 'm-david', name: 'David Schreiber', eingetreten_am: '2027-03-10', ausgetreten_am: null },
  { id: 'm-ben', name: 'Ben Muster', eingetreten_am: '2027-03-05', ausgetreten_am: '2027-12-31' },
  { id: 'm-sonja', name: 'Sonja Sonnenschein', eingetreten_am: null, ausgetreten_am: null },
];
const DATEN = {
  mitglieder: M,
  beitraege: [
    { mitglied_id: 'm-anna', betrag: 2400, einzugsmonat: 11, erklaert_am: null },
    { mitglied_id: 'm-kruemel', betrag: 12000, einzugsmonat: 3, erklaert_am: null },
    { mitglied_id: 'm-familie', betrag: 2400, einzugsmonat: 11, erklaert_am: null },
    { mitglied_id: 'm-david', betrag: 1200, einzugsmonat: 3, erklaert_am: null },
  ],
  nachlaesse: [{ id: 'n1', mitglied_id: 'm-familie', beitragsjahr_beginn: '2026-11-01', art: /** @type {const} */ ('ermaessigung'), betrag: 600,
    antrag_am: '2026-11-20', beschluss_am: '2026-11-28', ja_stimmen: 3, nein_stimmen: 1, stichentscheid: false, taetigkeit: 'Bewegungsbaustelle' }],
  beschluesse: [{ id: 'b1', betrag: 1500, gueltig_ab: '2027-11-01', beschluss_am: '2027-03-15', ja_stimmen: 18, anwesende: 24 }],
  sollstellungen: [],
};

describe('Beitragslauf je Monat (B1-Regeln)', () => {
  it('November 2026: Beitrittsmonat, Ermäßigung, nicht festgelegt, endet', () => {
    const lauf = beitragslauf('2026-11', DATEN);
    expect(lauf.map(l => [l.name, l.betrag, l.hinweise])).toEqual([
      ['Anna Beispiel', 2400, []],
      ['Emil Regenbogen', 1200, ['nicht-festgelegt', 'endet']],
      ['Familie Sonnenschein', 600, ['ermaessigt']],
    ]);
    expect(lauf[0]).toMatchObject({ beitragsjahrBeginn: '2026-11-01', beitragsjahrEnde: '2027-10-31', faelligAm: '2026-11-01', einzugAm: '2026-11-01' });
  });
  it('März 2027: Stundung (F23), neues Mitglied, Kündigung erhoben (F25)', () => {
    const lauf = beitragslauf('2027-03', DATEN);
    expect(lauf.map(l => [l.name, l.betrag, l.faelligAm, l.einzugAm, l.hinweise])).toEqual([
      ['Bäckerei Krümel GmbH', 12000, '2026-11-01', '2027-03-01', ['gestundet']],
      ['Ben Muster', 1200, '2027-03-01', '2027-03-01', ['nicht-festgelegt', 'endet']],
      ['David Schreiber', 1200, '2027-03-01', '2027-03-01', []],
    ]);
  });
  it('nach dem Ende kein Beitrag; neuer Mindestbeitrag zu Beginn des Beitragsjahres', () => {
    const lauf = beitragslauf('2027-11', DATEN);
    expect(lauf.map(l => [l.name, l.betrag, l.hinweise])).toEqual([
      ['Anna Beispiel', 2400, []],
      ['Familie Sonnenschein', 2400, []],
    ]);
    const ohneBeitrag = beitragslauf('2027-11', { ...DATEN, beitraege: [{ mitglied_id: 'm-anna', betrag: 1200, einzugsmonat: 11, erklaert_am: null }] });
    expect(ohneBeitrag.find(l => l.mitgliedId === 'm-anna')).toMatchObject({ betrag: 1500, hinweise: ['mindestbeitrag'] });
    expect(ohneBeitrag.find(l => l.mitgliedId === 'm-familie')).toMatchObject({ betrag: 1500, hinweise: ['nicht-festgelegt'] });
  });
  it('Erlass; schon angelegte (nicht stornierte) Sollstellungen fehlen; vor dem Beitritt nichts', () => {
    const erlass = beitragslauf('2026-11', { ...DATEN, nachlaesse: [{ ...DATEN.nachlaesse[0], art: 'erlass', betrag: 0 }] });
    expect(erlass.find(l => l.mitgliedId === 'm-familie')).toMatchObject({ betrag: 0, hinweise: ['erlass'] });
    const soll = (/** @type {string | null} */ storniert) => ({ id: 's', mitglied_id: 'm-anna', beitragsjahr_beginn: '2026-11-01', faellig_am: '2026-11-01',
      einzug_am: '2026-11-01', betrag: 2400, angelegt_am: '', storniert_am: storniert, storno_grund: storniert ? 'x' : null });
    expect(beitragslauf('2026-11', { ...DATEN, sollstellungen: [soll(null)] }).map(l => l.mitgliedId)).not.toContain('m-anna');
    expect(beitragslauf('2026-11', { ...DATEN, sollstellungen: [soll('2026-12-01')] }).map(l => l.mitgliedId)).toContain('m-anna');
    expect(beitragslauf('2026-10', DATEN)).toEqual([]);
  });
  it('nachzuholen: begonnene Beitragsjahre mit vergangenem Einzug ohne Sollstellung', () => {
    const soll = (/** @type {string} */ id, /** @type {string} */ beginn) => ({ id: 's', mitglied_id: id, beitragsjahr_beginn: beginn, faellig_am: beginn,
      einzug_am: beginn, betrag: 0, angelegt_am: '', storniert_am: null, storno_grund: null });
    const offen = nachzuholen('2027-03-15', DATEN);
    expect(offen.map(l => [l.name, l.beitragsjahrBeginn])).toEqual([
      ['Anna Beispiel', '2026-11-01'], ['Bäckerei Krümel GmbH', '2026-11-01'], ['Ben Muster', '2027-03-01'],
      ['David Schreiber', '2027-03-01'], ['Emil Regenbogen', '2026-11-01'], ['Familie Sonnenschein', '2026-11-01'],
    ]);
    const angelegt = ['m-anna', 'm-kruemel', 'm-ben', 'm-david', 'm-emil', 'm-familie'].map(id => soll(id, id === 'm-ben' || id === 'm-david' ? '2027-03-01' : '2026-11-01'));
    expect(nachzuholen('2027-03-15', { ...DATEN, sollstellungen: angelegt })).toEqual([]);
    // Einzugsmonat zurückverlegt (März → Dezember) im Januar: Einzug liegt zurück → nachholen
    const zurueck = { ...DATEN, beitraege: DATEN.beitraege.map(b => b.mitglied_id === 'm-kruemel' ? { ...b, einzugsmonat: 12 } : b),
      sollstellungen: angelegt.filter(s => s.mitglied_id !== 'm-kruemel') };
    expect(nachzuholen('2027-01-10', zurueck).map(l => [l.mitgliedId, l.einzugAm])).toContainEqual(['m-kruemel', '2026-12-01']);
  });
  it('Einzüge je Monat', () => {
    const v = einzuegeJeMonat('2026-11', 13, DATEN);
    expect(v).toHaveLength(13);
    expect(v[0]).toEqual({ monat: '2026-11', anzahl: 3, summe: 4200 });
    expect(v[1]).toEqual({ monat: '2026-12', anzahl: 0, summe: 0 });
    expect(v[4]).toEqual({ monat: '2027-03', anzahl: 3, summe: 14400 });
    expect(v[12]).toEqual({ monat: '2027-11', anzahl: 2, summe: 4800 });
  });
});

describe('Eingaben und Ergebnisse', () => {
  it('Cent aus Euro-Text', () => {
    expect(centAus('12')).toBe(1200);
    expect(centAus('12,5')).toBe(1250);
    expect(centAus('12,50 €')).toBe(1250);
    expect(centAus(' 120 ')).toBe(12000);
    for (const x of ['', 'abc', '12.50', '12,505', '-1', '1234567']) expect(centAus(x)).toBeNull();
  });
  it('Euro-Anzeige', () => {
    expect(euro(1200)).toBe('12,00 €');
    expect(euro(12050)).toBe('120,50 €');
    expect(euro(0)).toBe('0,00 €');
  });
  it('Fehlercodes', () => {
    expect(ergebnis(null)).toBe(true);
    expect(ergebnis({ code: '42501' })).toEqual({ fehler: 'recht' });
    expect(ergebnis({ code: '23514' })).toEqual({ fehler: 'pruefung' });
    expect(ergebnis({ code: '23505' })).toEqual({ fehler: 'doppelt' });
    expect(ergebnis({ code: 'XX000' })).toEqual({ fehler: 'fehler' });
  });
});

describe('Laden und Speichern', () => {
  it('alles laden; Fehler → null', async () => {
    const c = client({ mindestbeitraege: { data: [] }, beitraege: { data: [{ mitglied_id: 'm' }] }, nachlaesse: { data: null }, sollstellungen: { data: [] } }, true);
    expect(await ladeBeitragsdaten(c)).toEqual({ beschluesse: [], beitraege: [{ mitglied_id: 'm' }], nachlaesse: [], sollstellungen: [] });
    const f = client({ mindestbeitraege: { data: [] }, beitraege: { error: { code: '42501' } }, nachlaesse: { data: [] }, sollstellungen: { data: [] } }, true);
    expect(await ladeBeitragsdaten(f)).toBeNull();
  });
  it('Beitrag speichern: erst ändern, sonst anlegen (kein upsert); Nachlass und Mindestbeitrag eintragen', async () => {
    const vorhanden = client({ data: [{ mitglied_id: 'm' }] });
    expect(await speichereBeitrag(vorhanden, { mitglied_id: 'm', betrag: 2400, einzugsmonat: 3 })).toBe(true);
    expect(vorhanden.aufrufe).toContainEqual(['update', { erklaert_am: null, betrag: 2400, einzugsmonat: 3 }]);
    expect(vorhanden.aufrufe.some(a => a[0] === 'insert')).toBe(false);
    const neu = client({ data: [] });
    expect(await speichereBeitrag(neu, { mitglied_id: 'm', betrag: 2400, einzugsmonat: 3 })).toBe(true);
    expect(neu.aufrufe).toContainEqual(['insert', { mitglied_id: 'm', erklaert_am: null, betrag: 2400, einzugsmonat: 3 }]);
    expect(await speichereBeitrag(client({ error: { code: '42501' } }), { mitglied_id: 'm', betrag: 2400, einzugsmonat: 3 })).toEqual({ fehler: 'recht' });
    expect(vorhanden.aufrufe.some(a => a[0] === 'upsert')).toBe(false);
    expect(await nachlassEintragen(client({ error: { code: '42501' } }), /** @type {any} */ ({}))).toEqual({ fehler: 'recht' });
    expect(await mindestbeitragEintragen(client({ error: { code: '23514' } }), /** @type {any} */ ({}))).toEqual({ fehler: 'pruefung' });
  });
  it('Beitragsdaten eines Mitglieds laden', async () => {
    const c = client({ mindestbeitraege: { data: [] }, beitraege: { data: [{ mitglied_id: 'm', betrag: 2400 }] }, nachlaesse: { data: [] }, sollstellungen: { data: [] } }, true);
    expect(await ladeBeitragVon(c, 'm')).toEqual({ beschluesse: [], beitrag: { mitglied_id: 'm', betrag: 2400 }, nachlaesse: [], sollstellungen: [] });
    expect(c.aufrufe).toContainEqual(['eq', 'mitglied_id', 'm']);
    const ohne = client({ mindestbeitraege: { data: [] }, beitraege: { data: [] }, nachlaesse: { data: null }, sollstellungen: { data: null } }, true);
    expect((await ladeBeitragVon(ohne, 'm'))?.beitrag).toBeNull();
    const f = client({ mindestbeitraege: { data: [] }, beitraege: { data: [] }, nachlaesse: { error: { code: 'x' } }, sollstellungen: { data: [] } }, true);
    expect(await ladeBeitragVon(f, 'm')).toBeNull();
  });
  it('Mindestbeitrag heute (auch ohne Anmeldung: nur Betrag und Gültigkeit)', async () => {
    const c = client({ mindestbeitraege: { data: [{ betrag: 1500, gueltig_ab: '2026-11-01' }] } }, true);
    expect(await ladeMindestbeitrag(c, '2026-12-01')).toBe(1500);
    expect(c.aufrufe).toContainEqual(['select', 'betrag, gueltig_ab']);
    expect(await ladeMindestbeitrag(client({ mindestbeitraege: { data: [] } }, true), '2026-12-01')).toBe(1200);
    expect(await ladeMindestbeitrag(client({ mindestbeitraege: { error: { code: '42501' } } }, true), '2026-12-01')).toBeNull();
  });
  it('alle Mindestbeiträge (Betrag und Gültigkeit)', async () => {
    expect(await ladeMindestbeitraege(client({ mindestbeitraege: { data: [{ betrag: 1500, gueltig_ab: '2027-01-01' }] } }, true))).toEqual([{ betrag: 1500, gueltigAb: '2027-01-01' }]);
    expect(await ladeMindestbeitraege(client({ mindestbeitraege: { data: null } }, true))).toEqual([]);
    expect(await ladeMindestbeitraege(client({ mindestbeitraege: { error: { code: 'x' } } }, true))).toBeNull();
  });
  it('Betrag als Eingabe ohne Tausenderpunkt', () => {
    expect(betragEingabe(1200)).toBe('12,00');
    expect(betragEingabe(120050)).toBe('1200,50');
    expect(centAus(betragEingabe(999999))).toBe(999999);
  });
  it('Sollstellungen in einem Aufruf anlegen', async () => {
    const c = client({});
    const lauf = beitragslauf('2027-03', DATEN);
    expect(await sollstellungenAnlegen(c, lauf)).toBe(true);
    const insert = c.aufrufe.find(a => a[0] === 'insert');
    expect(insert[1]).toHaveLength(3);
    expect(insert[1][0]).toEqual({ mitglied_id: 'm-kruemel', beitragsjahr_beginn: '2026-11-01', faellig_am: '2026-11-01', einzug_am: '2027-03-01', betrag: 12000 });
    expect(await sollstellungenAnlegen(client({ error: { code: '23505' } }), lauf)).toEqual({ fehler: 'doppelt' });
    expect(await sollstellungenAnlegen(client({}), [])).toBe(true);
  });
  it('stornieren mit Grund', async () => {
    expect(await stornieren(client({ data: [{ id: 's' }] }), 's', ' Doppelt erfasst ')).toBe(true);
    expect(await stornieren(client({ data: [] }), 's', 'x')).toEqual({ fehler: 'recht' });
    expect(await stornieren(client({ error: { code: '42501' } }), 's', 'x')).toEqual({ fehler: 'recht' });
    expect(await stornieren(client({}), 's', '  ')).toEqual({ fehler: 'pruefung' });
    expect(await stornieren(client({}), 's', 'x'.repeat(201))).toEqual({ fehler: 'pruefung' });
  });
});
