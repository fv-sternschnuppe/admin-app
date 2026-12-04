import { describe, expect, it } from 'vitest';
import {
  abrechenbar, anteil, ausgegeben, budget, istProjekt, laeuft, mittelverwendungSummen, projektJahr, projektSchritte, pruefliste, zuordnenHindernis,
} from '../../js/regeln/projekte.js';
import { summeBeschlossen } from '../../js/regeln/foerderung.js';
import {
  abrechnen, ausgabenMitBelegen, bestaetigungFehlt, binden, erhoehen, erhoehungLoeschen, ladeBestaetigt, ladeMittelverwendung, ladeProjekt, ladeProjekte, ladeZuordenbar, loesen,
  projekteAus, pruefeAbrechnung, pruefeErhoehung, pruefeGrund, pruefeUmgesetzt, umgesetzt, zuordnen, zuruecknehmen,
} from '../../js/daten/projekte.js';

describe('Regeln zu Projekten (ADR 0027)', () => {
  it('Projekt und laufend', () => {
    expect(['beschlossen', 'umgesetzt', 'abgerechnet'].every(s => istProjekt(/** @type {any} */ (s)))).toBe(true);
    expect(istProjekt('abgelehnt')).toBe(false);
    expect(laeuft('umgesetzt')).toBe(true);
    expect(laeuft('abgerechnet')).toBe(false);
  });

  it('Budget mit Erhöhungen, ausgegeben ohne gelöste, Anteil begrenzt', () => {
    expect(budget(80000, [{ betrag: 2230 }])).toBe(82230);
    expect(ausgegeben([{ betrag: 21400, geloest_am: null }, { betrag: 500, geloest_am: '2027-02-01' }])).toBe(21400);
    expect(anteil(76390, 80000)).toBe(95);
    expect(anteil(90000, 80000)).toBe(100);
    expect(anteil(0, 0)).toBe(0);
  });

  it('Zuordnen: Stand, Ausgabe, Bereich, Datum, Betrag, Rest der Ausgabe, Budget (F58)', () => {
    const p = { stand: /** @type {const} */ ('beschlossen'), beschluss_am: '2027-02-03', rest: 3610 };
    const a = { art: 'ausgabe', datum: '2027-03-02', bereich: 'ideell', storniert: false, offen: 5840 };
    expect(zuordnenHindernis(p, a, 3610)).toBeNull();
    expect(zuordnenHindernis(p, a, 5840)).toBe('budget');
    expect(zuordnenHindernis(p, a, 5841)).toBe('ausgabe_rest');
    expect(zuordnenHindernis(p, a, 0)).toBe('betrag');
    expect(zuordnenHindernis(p, a, null)).toBe('betrag');
    expect(zuordnenHindernis({ ...p, stand: 'abgerechnet' }, a, 100)).toBe('stand');
    expect(zuordnenHindernis(p, null, 100)).toBe('ausgabe');
    expect(zuordnenHindernis(p, { ...a, storniert: true }, 100)).toBe('ausgabe');
    expect(zuordnenHindernis(p, { ...a, art: 'einnahme' }, 100)).toBe('ausgabe');
    expect(zuordnenHindernis(p, { ...a, bereich: 'wirtschaftlich' }, 100)).toBe('bereich');
    expect(zuordnenHindernis(p, { ...a, bereich: 'zweckbetrieb' }, 100)).toBeNull();
    expect(zuordnenHindernis(p, { ...a, datum: '2027-02-02' }, 100)).toBe('datum');
    expect(zuordnenHindernis(p, { ...a, datum: '2027-02-03' }, 100)).toBeNull();
  });

  it('Schritte je Stand und Recht (F57, F60)', () => {
    const k = { vorstand: true, kassenwart: true, ich: 'carla', abgerechnetVon: null, bindungOffen: false, rest: 100 };
    expect(projektSchritte('beschlossen', k)).toEqual(['umgesetzt', 'erhoehung', 'zuordnen', 'loesen', 'binden']);
    expect(projektSchritte('umgesetzt', { ...k, bindungOffen: true })).toEqual(['umgesetzt', 'erhoehung', 'zuordnen', 'loesen', 'abrechnen']);
    expect(projektSchritte('umgesetzt', { ...k, rest: 0 })).not.toContain('binden');
    expect(projektSchritte('beschlossen', { ...k, kassenwart: false, ich: 'david' })).toEqual(['umgesetzt', 'erhoehung']);
    expect(projektSchritte('abgerechnet', { ...k, abgerechnetVon: 'carla' })).toEqual([]);
    expect(projektSchritte('abgerechnet', { ...k, kassenwart: false, ich: 'anna', abgerechnetVon: 'carla' })).toEqual(['zuruecknehmen']);
    expect(projektSchritte('beschlossen', { ...k, vorstand: false })).toEqual([]);
    expect(projektSchritte('beschlossen', { ...k, ich: null })).toEqual([]);
  });

  it('Prüfliste: umgesetzt, Belege, Bestätigung bei Weiterleitung (F56)', () => {
    const beleg = { art: 'beleg', zurueckgezogen: false };
    const liste = pruefliste({ stand: 'umgesetzt', kategorie: 'material' }, [{ geloest_am: null, belege: [beleg] }, { geloest_am: 'x', belege: [] }]);
    expect(liste).toEqual([{ punkt: 'umgesetzt', erfuellt: true }, { punkt: 'belege', erfuellt: true }]);
    expect(abrechenbar(liste)).toBe(true);
    expect(abrechenbar(pruefliste({ stand: 'beschlossen', kategorie: 'material' }, []))).toBe(false);
    expect(pruefliste({ stand: 'umgesetzt', kategorie: 'material' }, [{ geloest_am: null, belege: [{ ...beleg, zurueckgezogen: true }] }])[1].erfuellt).toBe(false);
    const w = pruefliste({ stand: 'umgesetzt', kategorie: 'weiterleitung' }, [{ geloest_am: null, belege: [beleg] }]);
    expect(w[2]).toEqual({ punkt: 'bestaetigung', erfuellt: false });
    expect(abrechenbar(pruefliste({ stand: 'umgesetzt', kategorie: 'weiterleitung' },
      [{ geloest_am: null, belege: [beleg, { art: 'verwendungsbestaetigung', zurueckgezogen: false }] }]))).toBe(true);
  });

  it('Mittelverwendung: Summen, ohne Projekt; Jahr eines Projekts', () => {
    expect(mittelverwendungSummen({ ideell: 207450, ideell_projekte: 202630, kategorien: { weiterleitung: 70000, material: 76390, projekt: 56240 } }))
      .toEqual({ projekte: 202630, teilhabe: 0, ohneProjekt: 4820, gesamt: 207450 });
    expect(mittelverwendungSummen({ ideell: 211350, ideell_projekte: 202630, ideell_teilhabe: 3900, teilhabe: { betrag: 3900 },
      kategorien: { weiterleitung: 70000, material: 76390, projekt: 56240 } }))
      .toEqual({ projekte: 202630, teilhabe: 3900, ohneProjekt: 4820, gesamt: 211350 });
    expect(projektJahr({ abgerechnet_am: '2028-01-10', beschluss_am: '2027-02-03' })).toBe(2028);
    expect(projektJahr({ abgerechnet_am: null, beschluss_am: '2027-02-03' })).toBe(2027);
  });

  it('Summe beschlossen zählt umgesetzte und abgerechnete Projekte mit', () => {
    const w = [{ stand: /** @type {const} */ ('umgesetzt'), beschluss_am: '2027-02-03', betrag_beschlossen: 80000 },
      { stand: /** @type {const} */ ('abgerechnet'), beschluss_am: '2027-03-03', betrag_beschlossen: 60000 }];
    expect(summeBeschlossen(w, 2027)).toBe(140000);
  });
});

const hk = { heute: '2027-05-10', beschluss: '2027-02-03', vorstand: 4 };
/** @param {Partial<import('../../js/daten/projekte.js').ErhoehungFormular>} x @returns {import('../../js/daten/projekte.js').ErhoehungFormular} */
const ef = x => ({ ergebnis: 'beschlossen', datum: '2027-03-03', verfahren: 'sitzung', ja: '3', nein: '1', enthaltungen: '0', stichentscheid: false, betrag: '22,30', fundstelle: '', ...x });

describe('Projekte prüfen', () => {
  it('umgesetzt: Datum ab dem Beschluss, Text optional', () => {
    expect(pruefeUmgesetzt({ datum: '2027-04-02', text: '' }, { heute: '2027-05-10', beschluss: '2027-02-03' })).toEqual({});
    expect(pruefeUmgesetzt({ datum: '2027-02-02', text: 'x'.repeat(201) }, { heute: '2027-05-10', beschluss: '2027-02-03' })).toEqual({ datum: 'frueh', text: 'lang' });
    expect(pruefeUmgesetzt({ datum: '2027-05-11', text: 'a\tb' }, { heute: '2027-05-10', beschluss: '2027-02-03' })).toEqual({ datum: 'zukunft', text: 'format' });
    expect(pruefeUmgesetzt({ datum: '', text: '' }, { heute: '2027-05-10', beschluss: '2027-02-03' })).toEqual({ datum: 'fehlt' });
    expect(pruefeUmgesetzt({ datum: '2.4.2027', text: '' }, { heute: '2027-05-10', beschluss: '2027-02-03' })).toEqual({ datum: 'format' });
  });

  it('abrechnen: Datum ab Umsetzung, Kurzbericht mit Zeilen', () => {
    const k = { heute: '2027-05-10', umgesetzt: '2027-04-23' };
    expect(pruefeAbrechnung({ datum: '2027-05-03', bericht: 'Busfahrt\nEintritt' }, k)).toEqual({});
    expect(pruefeAbrechnung({ datum: '2027-04-22', bericht: ' ' }, k)).toEqual({ datum: 'frueh', bericht: 'fehlt' });
    expect(pruefeAbrechnung({ datum: '2027-05-03', bericht: 'x'.repeat(1001) }, k)).toEqual({ bericht: 'lang' });
    expect(pruefeAbrechnung({ datum: '2027-05-03', bericht: 'a\u0007' }, k)).toEqual({ bericht: 'format' });
  });

  it('Grund', () => {
    expect(pruefeGrund('Rechnung fehlte')).toBeNull();
    expect(pruefeGrund(' ')).toBe('fehlt');
    expect(pruefeGrund('x'.repeat(201))).toBe('lang');
  });

  it('Erhöhung: Betrag, Datum, Stimmen (Mehrheit bzw. alle), Fundstelle', () => {
    expect(pruefeErhoehung(ef({}), hk)).toEqual({});
    expect(pruefeErhoehung(ef({ ja: '2', nein: '2' }), hk)).toEqual({ stimmen: 'mehrheit' });
    expect(pruefeErhoehung(ef({ ja: '2', nein: '2', stichentscheid: true }), hk)).toEqual({});
    expect(pruefeErhoehung(ef({ verfahren: 'umlauf', ja: '4', nein: '1' }), hk)).toEqual({});
    expect(pruefeErhoehung(ef({ verfahren: 'umlauf', ja: '3' }), hk)).toEqual({ stimmen: 'umlauf' });
    expect(pruefeErhoehung(ef({ ja: 'x' }), hk)).toEqual({ stimmen: 'format' });
    expect(pruefeErhoehung(ef({ betrag: '', datum: '2027-02-02' }), hk)).toEqual({ betrag: 'fehlt', datum: 'frueh' });
    expect(pruefeErhoehung(ef({ betrag: '0', datum: '2027-05-11', fundstelle: 'x'.repeat(201) }), hk)).toEqual({ betrag: 'format', datum: 'zukunft', fundstelle: 'format' });
  });
});

/**
 * Nachgebildeter Client: jede Kette endet in der Antwort je Tabelle bzw. Funktion.
 * @param {Record<string, { data?: any, error?: any }>} antwort
 */
function client(antwort) {
  /** @type {any[]} */
  const aufrufe = [];
  const kette = (/** @type {string} */ t) => {
    const p = new Proxy({}, {
      get: (_, name) => name === 'then'
        ? (/** @type {any} */ ok) => Promise.resolve({ data: null, error: null, ...antwort[t] }).then(ok)
        : (/** @type {any[]} */ ...x) => { aufrufe.push([t, name, ...x]); return p; },
    });
    return p;
  };
  return {
    aufrufe,
    from: (/** @type {string} */ t) => kette(t),
    rpc: (/** @type {string} */ name, /** @type {object} */ args) => { aufrufe.push(['rpc', name, args]); return kette(name); },
  };
}

const wunsch = { id: 'w1', betrag_beschlossen: '80000', stand: 'beschlossen', beschluss_am: '2027-02-03' };

describe('Projekte laden und schreiben', () => {
  it('Projekte mit Budget, ausgegeben, Rest', async () => {
    const c = client({
      foerderwuensche: { data: [wunsch] },
      projekt_ausgaben: { data: [{ id: 'a1', wunsch_id: 'w1', buchung_id: 'b1', betrag: '21400', geloest_am: null }, { id: 'a2', wunsch_id: 'w1', buchung_id: 'b2', betrag: '100', geloest_am: 'x' }] },
      projekt_erhoehungen: { data: [{ id: 'e1', wunsch_id: 'w1', betrag: '2230' }] },
    });
    const [p] = /** @type {any[]} */ (await ladeProjekte(c));
    expect([p.budget, p.ausgegeben, p.rest, p.ausgaben.length, p.erhoehungen.length]).toEqual([82230, 21400, 60830, 2, 1]);
    expect(c.aufrufe).toContainEqual(['foerderwuensche', 'in', 'stand', ['beschlossen', 'umgesetzt', 'abgerechnet']]);
    expect(await ladeProjekte(client({ projekt_ausgaben: { error: { code: '42501' } } }))).toBeNull();
    expect(projekteAus([/** @type {any} */ ({ id: 'w2', betrag_beschlossen: null })], [], [])[0].budget).toBe(0);
  });

  it('ein Projekt mit Buchungen und Belegen; ohne Ausgaben; Fehler', async () => {
    const c = client({
      foerderwuensche: { data: wunsch },
      projekt_ausgaben: { data: [{ id: 'a1', wunsch_id: 'w1', buchung_id: 'b1', betrag: 21400, geloest_am: null }] },
      projekt_erhoehungen: { data: [] },
      buchungen: { data: [{ id: 'b1', betrag: '-21400' }] },
      belege: { data: [{ id: 'l1', buchung_id: 'b1', art: 'beleg', rueckzug_freigegeben_am: null }] },
    });
    const r = /** @type {any} */ (await ladeProjekt(c, 'w1'));
    expect(r.buchungen).toEqual([{ id: 'b1', betrag: -21400 }]);
    expect(ausgabenMitBelegen(r.projekt.ausgaben, r.belege)).toEqual([{ geloest_am: null, belege: [{ art: 'beleg', zurueckgezogen: false }] }]);
    const leer = /** @type {any} */ (await ladeProjekt(client({ foerderwuensche: { data: wunsch } }), 'w1'));
    expect([leer.buchungen, leer.belege]).toEqual([[], []]);
    expect(await ladeProjekt(client({}), 'w1')).toBeNull();
    expect(await ladeProjekt(client({ foerderwuensche: { data: wunsch }, projekt_ausgaben: { data: [{ wunsch_id: 'w1', buchung_id: 'b1', betrag: 1 }] }, belege: { error: { code: 'x' } } }), 'w1')).toBeNull();
  });

  it('zuordenbare Ausgaben: Bereich, offener Teil, nicht storniert', async () => {
    const c = client({
      buchungen: { data: [
        { id: 'b1', betrag: '-5840', kategorie_id: 'k1', datum: '2027-03-02', art: 'ausgabe' },
        { id: 'b2', betrag: '-1840', kategorie_id: 'k2', datum: '2027-03-02', art: 'ausgabe' },
        { id: 'b3', betrag: '-1000', kategorie_id: 'k1', datum: '2027-03-02', art: 'ausgabe' },
        { id: 'b4', betrag: '-1300', kategorie_id: 'k3', datum: '2027-03-02', art: 'ausgabe' },
      ] },
      kategorien: { data: [{ id: 'k1', bereich: 'ideell' }, { id: 'k2', bereich: 'wirtschaftlich' }, { id: 'k3', bereich: 'ideell', schluessel: 'teilhabe' }] },
      projekt_ausgaben: { data: [{ buchung_id: 'b1', betrag: '3610' }, { buchung_id: 'b3', betrag: '1000' }] },
    });
    expect((/** @type {any[]} */ (await ladeZuordenbar(c, '2027-02-03'))).map(x => [x.id, x.offen, x.bereich])).toEqual([['b1', 2230, 'ideell']]);
    expect(c.aufrufe).toContainEqual(['buchungen', 'gte', 'datum', '2027-02-03']);
    expect(await ladeZuordenbar(client({ kategorien: { error: { code: 'x' } } }), '2027-02-03')).toBeNull();
  });

  it('Verwendungsbestätigung des Trägers vorhanden oder fehlt', async () => {
    const c = client({ belege: { data: [{ buchung_id: 'b1' }] } });
    const best = /** @type {Set<string>} */ (await ladeBestaetigt(c));
    expect([...best]).toEqual(['b1']);
    expect(c.aufrufe).toContainEqual(['belege', 'eq', 'art', 'verwendungsbestaetigung']);
    expect(await ladeBestaetigt(client({ belege: { error: { code: 'x' } } }))).toBeNull();
    const p = { kategorie: 'weiterleitung', stand: 'umgesetzt', ausgaben: [{ buchung_id: 'b1', geloest_am: null }] };
    expect(bestaetigungFehlt(p, best)).toBe(false);
    expect(bestaetigungFehlt(p, new Set())).toBe(true);
    expect(bestaetigungFehlt({ ...p, ausgaben: [{ buchung_id: 'b1', geloest_am: '2027-03-01' }] }, best)).toBe(true);
    expect(bestaetigungFehlt({ ...p, stand: 'beschlossen' }, new Set())).toBe(false);
    expect(bestaetigungFehlt({ ...p, kategorie: 'material' }, new Set())).toBe(false);
  });

  it('Mittelverwendung', async () => {
    const c = client({ mittelverwendung: { data: { jahr: 2027, ideell: '207450', ideell_projekte: '202630', ideell_teilhabe: '3900',
      teilhabe: { betrag: '3900', anzahl: 2, kinder: 5 }, kategorien: { weiterleitung: '70000', material: '76390', projekt: '56240' },
      projekte: [{ id: 'w1', ausgegeben: '76390' }] } } });
    expect(await ladeMittelverwendung(c, 2027)).toEqual({ jahr: 2027, ideell: 207450, ideell_projekte: 202630,
      ideell_teilhabe: 3900, teilhabe: { betrag: 3900, anzahl: 2, kinder: 5 }, kategorien: { weiterleitung: 70000, material: 76390, projekt: 56240 }, projekte: [{ id: 'w1', ausgegeben: 76390 }] });
    expect(c.aufrufe).toContainEqual(['rpc', 'mittelverwendung', { jahr: 2027 }]);
    expect(await ladeMittelverwendung(client({ mittelverwendung: { data: { jahr: 2026 } } }), 2026))
      .toEqual({ jahr: 2026, ideell: 0, ideell_projekte: 0, ideell_teilhabe: 0, teilhabe: { betrag: 0, anzahl: 0, kinder: 0 }, kategorien: { weiterleitung: 0, material: 0, projekt: 0 }, projekte: [] });
    expect(await ladeMittelverwendung(client({ mittelverwendung: { error: { code: '42501' } } }), 2027)).toBeNull();
    expect(await ladeMittelverwendung({ from: () => null }, 2027)).toBeNull();
  });

  it('Schritte rufen die Funktionen der Datenbank', async () => {
    const c = client({});
    await zuordnen(c, 'w1', 'b1', 3610);
    await loesen(c, 'a1', ' falsch ');
    await umgesetzt(c, 'w1', { datum: '2027-04-02', text: ' ' });
    await erhoehen(c, 'w1', ef({ verfahren: 'umlauf', ja: '4', nein: '1', stichentscheid: true, fundstelle: ' TOP 2 ' }));
    await erhoehen(c, 'w1', ef({ nein: '', enthaltungen: '' }));
    await erhoehungLoeschen(c, 'e1');
    await binden(c, 'w1');
    await abrechnen(c, 'w1', { datum: '2027-05-03', bericht: ' Bericht ' });
    await zuruecknehmen(c, 'w1', ' Fehler ');
    expect(c.aufrufe.filter(a => a[0] === 'rpc')).toEqual([
      ['rpc', 'projekt_zuordnen', { wunsch: 'w1', buchung: 'b1', betrag: 3610 }],
      ['rpc', 'projekt_loesen', { ausgabe: 'a1', grund: 'falsch' }],
      ['rpc', 'projekt_umgesetzt', { wunsch: 'w1', am: '2027-04-02', text: null }],
      ['rpc', 'projekt_erhoehen', { wunsch: 'w1', betrag: 2230, beschluss_am: '2027-03-03', verfahren: 'umlauf', ja_stimmen: 4, nein_stimmen: 0, enthaltungen: 0, stichentscheid: false, fundstelle: 'TOP 2' }],
      ['rpc', 'projekt_erhoehen', { wunsch: 'w1', betrag: 2230, beschluss_am: '2027-03-03', verfahren: 'sitzung', ja_stimmen: 3, nein_stimmen: 0, enthaltungen: 0, stichentscheid: false, fundstelle: null }],
      ['rpc', 'projekt_erhoehung_loeschen', { erhoehung: 'e1' }],
      ['rpc', 'projekt_binden', { wunsch: 'w1' }],
      ['rpc', 'projekt_abrechnen', { wunsch: 'w1', am: '2027-05-03', bericht: 'Bericht' }],
      ['rpc', 'projekt_abrechnung_zuruecknehmen', { wunsch: 'w1', grund: 'Fehler' }],
    ]);
    expect(await binden(client({ projekt_binden: { error: { code: '42501' } } }), 'w1')).toEqual({ fehler: 'recht' });
    expect(await binden({ from: () => null }, 'w1')).toEqual({ fehler: 'fehler' });
  });
});
