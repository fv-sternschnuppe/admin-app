import { describe, expect, it } from 'vitest';
import {
  budget, budgetSpeichern, einzuegeNachZahlweise, gebucht, geplanteBuchungen, ladeBudget, monatPlus, pruefeFrei, uebrigeSchaetzung, vorschlag,
} from '../../js/daten/buchungsbudget.js';

/** @param {Partial<import('../../js/daten/buchungsbudget.js').BuchungKurz>} x */
const b = x => ({ id: Math.random().toString(36), datum: '2027-07-10', konto_id: 'giro', art: 'ausgabe', storno_von: null, zahlung_id: null, lauf_id: null, ...x });
/** n gleiche Buchungen @param {number} n @param {Partial<import('../../js/daten/buchungsbudget.js').BuchungKurz>} x */
const viele = (n, x) => Array.from({ length: n }, () => b(x));
const keine = { lastschrift: 0, andere: 0, namenAndere: [] };

describe('Buchungsbudget (K3a)', () => {
  it('monatPlus über Jahresgrenzen', () => {
    expect(monatPlus('2027-12', 1)).toBe('2028-01');
    expect(monatPlus('2027-01', -1)).toBe('2026-12');
    expect(monatPlus('2027-07', 0)).toBe('2027-07');
  });

  it('gebucht: nur Girokonto im Monat, ohne Gegenbuchungen und stornierte; Beiträge getrennt', () => {
    const falsch = b({ id: 'f' });
    const liste = [
      b({}), b({ zahlung_id: 'z' }), b({ lauf_id: 'l' }), b({ konto_id: 'bar' }), b({ datum: '2027-06-30' }),
      falsch, b({ art: 'storno', storno_von: 'f' }),
    ];
    expect(gebucht(liste, 'giro', '2027-07')).toEqual({ beitrag: 2, uebrige: 1 });
  });

  it('Schätzung: Schnitt der letzten drei vollen Monate, aufgerundet, nicht vor dem Stichtag', () => {
    const liste = [...viele(10, { datum: '2027-06-05' }), ...viele(11, { datum: '2027-05-05' }), ...viele(12, { datum: '2027-04-05' }), ...viele(40, { datum: '2027-03-05' })];
    expect(uebrigeSchaetzung(liste, 'giro', '2027-07')).toBe(11);
    expect(uebrigeSchaetzung(liste, 'giro', '2027-07', '2027-06')).toBe(10);
    expect(uebrigeSchaetzung(liste, 'giro', '2027-07', '2027-07')).toBe(0);
  });

  it('geplante Buchungen: Sammellastschrift eine oder je Einzug, Überweisungen einzeln', () => {
    expect(geplanteBuchungen({ lastschrift: 7, andere: 2, namenAndere: [] }, false)).toBe(3);
    expect(geplanteBuchungen({ lastschrift: 7, andere: 2, namenAndere: [] }, true)).toBe(9);
    expect(geplanteBuchungen(keine, false)).toBe(0);
  });

  it('Monat mit 48 Buchungen + 5 geplanten Einzügen → über dem Budget (Roadmap K3a)', () => {
    const buchungen = viele(48, {});
    const einzuege = new Map([['2027-07', { lastschrift: 0, andere: 5, namenAndere: ['A', 'B', 'C', 'D', 'E'] }]]);
    const [jetzt] = budget({ ab: '2027-07', anzahl: 1, frei: 50, einzeln: false, buchungen, kontoId: 'giro', einzuege, stichtag: '2027-07-01' });
    expect(jetzt).toMatchObject({ monat: '2027-07', uebrige: 48, beitrag: 5, summe: 53, rest: -3, stand: 'ueber', geschaetzt: false });
  });

  it('aktueller Monat: Beiträge gebucht oder geplant (das Größere); künftige Monate geschätzt; knapp ab 90 %', () => {
    const buchungen = [...viele(3, { zahlung_id: 'z' }), ...viele(30, { datum: '2027-06-01' }), ...viele(30, { datum: '2027-05-01' }), ...viele(30, { datum: '2027-04-01' })];
    const einzuege = new Map([['2027-07', { lastschrift: 0, andere: 2, namenAndere: [] }], ['2027-08', { lastschrift: 40, andere: 15, namenAndere: [] }]]);
    const m = budget({ ab: '2027-07', anzahl: 3, frei: 50, einzeln: false, buchungen, kontoId: 'giro', einzuege });
    expect(m[0]).toMatchObject({ uebrige: 30, geschaetzt: true, beitrag: 3, summe: 33, stand: 'ok' });
    expect(m[1]).toMatchObject({ uebrige: 30, beitrag: 16, summe: 46, stand: 'knapp' });
    expect(m[2]).toMatchObject({ summe: 30, rest: 20, stand: 'ok' });
    expect(budget({ ab: '2027-07', anzahl: 2, frei: 50, einzeln: true, buchungen, kontoId: 'giro', einzuege })[1]).toMatchObject({ beitrag: 55, stand: 'ueber' });
  });

  it('Vorschlag: Überweiser in einen späteren Monat mit Platz verschieben', () => {
    const einzuege = new Map([
      ['2027-07', { lastschrift: 10, andere: 4, namenAndere: ['Emil Regenbogen', 'Familie Sonnenschein', 'Bäckerei Krümel GmbH', 'Sonja Sonnenschein'] }],
    ]);
    /** @param {string} monat @param {number} summe @returns {import('../../js/daten/buchungsbudget.js').Monat} */
    const mo = (monat, summe) => ({ monat, uebrige: summe, geschaetzt: false, beitrag: 0, summe, frei: 50, rest: 50 - summe, stand: summe > 50 ? 'ueber' : 'ok' });
    const monate = [mo('2027-06', 20), mo('2027-07', 53), mo('2027-08', 49), mo('2027-09', 30), mo('2027-10', 40)];
    expect(vorschlag(monate, '2027-07', einzuege, false)).toEqual({ von: '2027-07', nach: '2027-09', anzahl: 3, namen: ['Emil Regenbogen', 'Familie Sonnenschein', 'Bäckerei Krümel GmbH'] });
    expect(vorschlag(monate, '2027-08', einzuege, false)).toBeNull();
    // nur Lastschriften, als eine Buchung gezählt: Verschieben hilft nicht
    expect(vorschlag(monate, '2027-07', new Map([['2027-07', { lastschrift: 10, andere: 0, namenAndere: [] }]]), false)).toBeNull();
    expect(vorschlag(monate, '2027-07', new Map([['2027-07', { lastschrift: 10, andere: 0, namenAndere: [] }]]), true)).toMatchObject({ nach: '2027-09', anzahl: 3, namen: [] });
    // kein späterer Monat mit Platz
    expect(vorschlag([mo('2027-07', 53), mo('2027-08', 50)], '2027-07', einzuege, false)).toBeNull();
  });

  it('Einzüge je Monat nach Zahlweise (aktives Mandat = Lastschrift)', () => {
    const d = {
      mitglieder: [
        { id: 'm1', name: 'Emil Regenbogen', eingetreten_am: '2026-07-01', ausgetreten_am: null },
        { id: 'm2', name: 'Familie Sonnenschein', eingetreten_am: '2026-07-15', ausgetreten_am: null },
        { id: 'm3', name: 'Bäckerei Krümel GmbH', eingetreten_am: '2026-08-01', ausgetreten_am: null },
      ],
      beitraege: [], nachlaesse: [], beschluesse: [], sollstellungen: [],
    };
    const je = einzuegeNachZahlweise('2027-07', 2, d, new Set(['m1']));
    expect(je.get('2027-07')).toEqual({ lastschrift: 1, andere: 1, namenAndere: ['Familie Sonnenschein'] });
    expect(je.get('2027-08')).toEqual({ lastschrift: 0, andere: 1, namenAndere: ['Bäckerei Krümel GmbH'] });
  });

  it('Eingabe der freien Buchungen prüfen', () => {
    expect(pruefeFrei(' 50 ')).toBe(50);
    expect(pruefeFrei('0')).toBe(0);
    expect(pruefeFrei('-1')).toBeNull();
    expect(pruefeFrei('5,5')).toBeNull();
    expect(pruefeFrei('10000')).toBeNull();
    expect(pruefeFrei('')).toBeNull();
  });
});

/**
 * Nachgebildeter Client: jede Kette endet in der Antwort je Tabelle.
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
  return { aufrufe, from: (/** @type {string} */ t) => kette(t) };
}

describe('Buchungsbudget laden und speichern', () => {
  it('laden ab drei Monaten vorher; Standard 50; Fehler oder abgeschnitten: null', async () => {
    const c = client({
      mandate: { data: [{ mitglied_id: 'm1' }] }, konten: { data: { id: 'giro', stichtag: '2027-01-01' } }, buchungen: { data: [], count: 0 },
      mitglieder: { data: [{ id: 'm3', art: 'juristisch', vorname: null, nachname: null, organisation: 'Bäckerei Krümel GmbH', eingetreten_am: '2026-08-01', ausgetreten_am: null }] },
    });
    const d = await ladeBudget(c, '2027-07-10');
    expect(d?.beitragsdaten.mitglieder).toEqual([{ id: 'm3', name: 'Bäckerei Krümel GmbH', eingetreten_am: '2026-08-01', ausgetreten_am: null }]);
    expect(c.aufrufe).toContainEqual(['mitglieder', 'select', 'id, art, vorname, nachname, organisation, eingetreten_am, ausgetreten_am']);
    expect(d).toMatchObject({ frei: 50, einzeln: false, konto: { id: 'giro' } });
    expect(d?.mitMandat.has('m1')).toBe(true);
    expect(c.aufrufe).toContainEqual(['buchungen', 'gte', 'datum', '2027-04-01']);
    expect(c.aufrufe).toContainEqual(['konten', 'eq', 'art', 'giro']);
    expect((await ladeBudget(client({ verein_intern: { data: { freie_buchungen: 60, sammellastschrift_einzeln: true } } }), '2027-07-10'))).toMatchObject({ frei: 60, einzeln: true });
    expect(await ladeBudget(client({ buchungen: { data: [], count: 2 } }), '2027-07-10')).toBeNull();
    expect(await ladeBudget(client({ mandate: { error: { code: '42501' } } }), '2027-07-10')).toBeNull();
    expect(await ladeBudget(client({ nachlaesse: { error: { code: '42501' } } }), '2027-07-10')).toBeNull();
  });

  it('speichern: eine Zeile, sonst kein Recht', async () => {
    const c = client({ verein_intern: { data: [{ id: 1 }] } });
    expect(await budgetSpeichern(c, { frei: 60, einzeln: true })).toBe(true);
    expect(c.aufrufe).toContainEqual(['verein_intern', 'update', { freie_buchungen: 60, sammellastschrift_einzeln: true }]);
    expect(await budgetSpeichern(client({ verein_intern: { data: [] } }), { frei: 60, einzeln: true })).toEqual({ fehler: 'recht' });
    expect(await budgetSpeichern(client({ verein_intern: { error: { code: '23514' } } }), { frei: 60, einzeln: true })).toEqual({ fehler: 'fehler' });
  });
});
