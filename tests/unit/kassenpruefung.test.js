import { describe, expect, it } from 'vitest';
import { abschliessen, beantworten, ladeOffeneRueckfragen, ladePruefung, ladeVermerke, pruefeText, punktSetzen, vermerken } from '../../js/daten/kassenpruefung.js';
import { abdeckung, abschlussHindernis, jeBuchung, offenePunkte, stand, vermerkHindernis, zaehle } from '../../js/regeln/kassenpruefung.js';

/** @param {Partial<import('../../js/regeln/kassenpruefung.js').Vermerk>} x */
const v = x => /** @type {import('../../js/regeln/kassenpruefung.js').Vermerk} */ ({
  id: 'v', nr: 1, buchung_id: 'b1', art: 'geprueft', text: null, antwort_auf: null, erstellt_am: 't', erstellt_von_mitglied: 'm-david', ...x,
});

describe('Regeln zur Kassenprüfung (ADR 0023)', () => {
  it('Stand je Buchung: der letzte Vermerk entscheidet', () => {
    const m = jeBuchung([v({ id: 'a3', nr: 3, art: 'antwort', antwort_auf: 'a2' }), v({ id: 'a2', nr: 2, art: 'rueckfrage', text: 'x' }), v({ id: 'c', nr: 4, buchung_id: 'b2', art: 'rueckfrage', text: 'y' }), v({ id: 'd', nr: 5, buchung_id: 'b3' })]);
    expect(m.get('b1')?.map(x => x.id)).toEqual(['a2', 'a3']);
    expect(stand(m.get('b1'))).toBe('beantwortet');
    expect(stand(m.get('b2'))).toBe('rueckfrage');
    expect(stand(m.get('b3'))).toBe('geprueft');
    expect(stand(undefined)).toBe('ungeprueft');
    expect(zaehle(['b1', 'b2', 'b3', 'b4'], m)).toEqual({ ungeprueft: 1, geprueft: 1, rueckfrage: 1, beantwortet: 1 });
  });

  it('Abdeckung: Ausgaben ab Betrag, ohne stornierte', () => {
    const buchungen = [{ id: 'b1', art: 'ausgabe', betrag: -72400 }, { id: 'b2', art: 'ausgabe', betrag: -10000 }, { id: 'b3', art: 'ausgabe', betrag: -9999 },
      { id: 'b4', art: 'einnahme', betrag: 50000 }, { id: 'b5', art: 'ausgabe', betrag: -20000 }];
    const m = jeBuchung([v({ buchung_id: 'b1' }), v({ id: 'x', nr: 2, buchung_id: 'b2', art: 'rueckfrage', text: 'x' })]);
    expect(abdeckung(buchungen, m, 10000, new Set(['b5']))).toEqual({ ausgaben: 2, geprueft: 1 });
    expect(abdeckung(buchungen, m, 0, new Set())).toEqual({ ausgaben: 4, geprueft: 1 });
  });

  it('Vermerk nur im abgeschlossenen Jahr, bei offener Prüfung, nicht zu eigenen Buchungen', () => {
    const k = { ich: 'm-david', abgeschlossen: [2027], pruefung: undefined };
    expect(vermerkHindernis({ jahr: 2027, erfasst_von_mitglied: 'm-carla' }, k)).toBeNull();
    expect(vermerkHindernis({ jahr: 2028, erfasst_von_mitglied: 'm-carla' }, k)).toBe('offen');
    expect(vermerkHindernis({ jahr: 2027, erfasst_von_mitglied: 'm-david' }, k)).toBe('eigene');
    expect(vermerkHindernis({ jahr: 2027, erfasst_von_mitglied: 'm-carla' }, { ...k, ich: null })).toBe('ohneMitglied');
    expect(vermerkHindernis({ jahr: 2027, erfasst_von_mitglied: 'm-carla', mitglied_id: 'm-david' }, k)).toBe('eigene');
    expect(vermerkHindernis({ jahr: 2027, erfasst_von_mitglied: 'm-carla', mitglied_id: null }, { ...k, auslage: [null, 'm-david'] })).toBe('eigene');
    expect(vermerkHindernis({ jahr: 2027, erfasst_von_mitglied: 'm-carla', mitglied_id: 'm-emil' }, { ...k, auslage: ['m-ben', 'm-ben'] })).toBeNull();
    const p = { jahr: 2027, punkt_bestaende: null, punkt_belege: null, punkt_zweckbindungen: null, punkt_satzungszweck: null, abgeschlossen_am: 't' };
    expect(vermerkHindernis({ jahr: 2027, erfasst_von_mitglied: 'm-carla' }, { ...k, pruefung: p })).toBe('geprueft');
  });

  it('Prüfung abschließbar', () => {
    const lage = { jahrAbgeschlossen: true, pruefungAbgeschlossen: false, offeneRueckfragen: 0 };
    /** @type {{ ergebnis: '' | 'ordnungsgemaess' | 'mit_feststellungen' | 'nicht_ordnungsgemaess', feststellungen: string, entlastung: boolean | null }} */
    const f = { ergebnis: 'ordnungsgemaess', feststellungen: '', entlastung: true };
    expect(abschlussHindernis(lage, f)).toBeNull();
    expect(abschlussHindernis({ ...lage, jahrAbgeschlossen: false }, f)).toBe('jahr');
    expect(abschlussHindernis({ ...lage, pruefungAbgeschlossen: true }, f)).toBe('abgeschlossen');
    expect(abschlussHindernis({ ...lage, offeneRueckfragen: 1 }, f)).toBe('rueckfragen');
    expect(abschlussHindernis(lage, { ...f, ergebnis: '' })).toBe('ergebnis');
    expect(abschlussHindernis(lage, { ...f, ergebnis: 'mit_feststellungen', feststellungen: ' ' })).toBe('feststellungen');
    expect(abschlussHindernis(lage, { ...f, ergebnis: 'nicht_ordnungsgemaess', feststellungen: 'Belege fehlen' })).toBeNull();
    expect(abschlussHindernis(lage, { ...f, entlastung: null })).toBe('entlastung');
    expect(abschlussHindernis(lage, { ...f, entlastung: false })).toBeNull();
  });

  it('offene Prüfpunkte', () => {
    expect(offenePunkte(undefined)).toEqual(['bestaende', 'belege', 'zweckbindungen', 'satzungszweck']);
    expect(offenePunkte({ jahr: 2027, punkt_bestaende: 't', punkt_belege: 't', punkt_zweckbindungen: null, punkt_satzungszweck: null, abgeschlossen_am: null }))
      .toEqual(['zweckbindungen', 'satzungszweck']);
  });
});

/**
 * Nachgebildeter Client: jede Kette endet in der Antwort je Tabelle bzw. Funktion.
 * @param {Record<string, { data?: any, error?: any, count?: number }>} antwort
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

describe('Kassenprüfung laden und schreiben', () => {
  it('laden: Prüfung und Vermerke des Jahres; Fehler oder abgeschnitten: null', async () => {
    const c = client({ kassenpruefungen: { data: { jahr: 2027 } }, pruefvermerke: { data: [{ ...v({}), nr: '7', buchungen: { jahr: 2027 } }] } });
    const d = await ladePruefung(c, 2027);
    expect(d?.pruefung).toEqual({ jahr: 2027 });
    expect(d?.vermerke).toEqual([v({ nr: 7 })]);
    expect(c.aufrufe).toContainEqual(['pruefvermerke', 'eq', 'buchungen.jahr', 2027]);
    expect((await ladePruefung(client({}), 2027))).toEqual({ pruefung: undefined, vermerke: [] });
    expect(await ladePruefung(client({ pruefvermerke: { error: { code: '42501' } } }), 2027)).toBeNull();
    expect(await ladePruefung(client({ pruefvermerke: { data: [], count: 3 } }), 2027)).toBeNull();
  });

  it('Vermerke einer Buchung mit Mitgliedern der Auslage', async () => {
    const c = client({ pruefvermerke: { data: [{ ...v({}), nr: '3' }] }, auslagen: { data: [{ fuer_mitglied_id: null, eingereicht_von_mitglied: 'm-david' }] } });
    expect(await ladeVermerke(c, 'b1')).toEqual({ vermerke: [v({ nr: 3 })], auslage: [null, 'm-david'] });
    expect(c.aufrufe).toContainEqual(['auslagen', 'eq', 'buchung_id', 'b1']);
    expect(await ladeVermerke(client({}), 'b1')).toEqual({ vermerke: [], auslage: [] });
    expect(await ladeVermerke(client({ auslagen: { error: { code: '42501' } } }), 'b1')).toBeNull();
  });

  it('offene Rückfragen: letzter Vermerk je Buchung ist eine Rückfrage', async () => {
    const c = client({ pruefvermerke: { data: [v({ id: '1', nr: 1, art: 'rueckfrage', text: 'x' }), v({ id: '2', nr: 2, art: 'antwort', text: 'y', antwort_auf: '1' }),
      v({ id: '3', nr: 3, buchung_id: 'b2', art: 'rueckfrage', text: 'z' })] } });
    expect((await ladeOffeneRueckfragen(c))?.map(x => x.id)).toEqual(['3']);
    expect(await ladeOffeneRueckfragen(client({}))).toEqual([]);
    expect(await ladeOffeneRueckfragen(client({ pruefvermerke: { error: { code: 'x' } } }))).toBeNull();
    expect(await ladeOffeneRueckfragen(client({ pruefvermerke: { data: [], count: 2 } }))).toBeNull();
  });

  it('vermerken, beantworten, Prüfpunkt, abschließen; Fehler übersetzt', async () => {
    const c = client({});
    expect(await vermerken(c, 'b1', 'geprueft')).toBe(true);
    await vermerken(c, 'b1', 'rueckfrage', ' Beleg? ');
    await beantworten(c, 'v1', ' siehe Nachbuchung ');
    await punktSetzen(c, 2027, 'belege', true);
    await abschliessen(c, 2027, { ergebnis: 'ordnungsgemaess', feststellungen: ' ', entlastung: true });
    expect(c.aufrufe.map(a => [a[1], a[2]])).toEqual([
      ['pruefvermerk_setzen', { buchung: 'b1', art: 'geprueft', text: null }],
      ['pruefvermerk_setzen', { buchung: 'b1', art: 'rueckfrage', text: 'Beleg?' }],
      ['rueckfrage_beantworten', { rueckfrage: 'v1', text: 'siehe Nachbuchung' }],
      ['pruefpunkt_setzen', { jahr: 2027, punkt: 'belege', erledigt: true }],
      ['pruefung_abschliessen', { jahr: 2027, ergebnis: 'ordnungsgemaess', feststellungen: null, entlastung_empfohlen: true }],
    ]);
    expect(await vermerken(client({ pruefvermerk_setzen: { error: { code: '42501' } } }), 'b1', 'geprueft')).toEqual({ fehler: 'recht' });
    expect(await beantworten({ from: () => null }, 'v1', 'x')).toEqual({ fehler: 'fehler' });
  });

  it('Text prüfen', () => {
    expect(pruefeText('', true)).toBe('fehlt');
    expect(pruefeText(' ', false)).toBeNull();
    expect(pruefeText('x'.repeat(501), false)).toBe('lang');
    expect(pruefeText('a\nb', true)).toBe('format');
    expect(pruefeText('Beleg nennt 742,00 €', true)).toBeNull();
  });
});
