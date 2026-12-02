import { describe, expect, it } from 'vitest';
import { anlegen, aufloesen, fristSpeichern, ladeZweckbindungen, loesen, pruefeAnlegen, zuordnen } from '../../js/daten/zweckbindung.js';
import {
  beschlussGefasst, erlaeuterungNoetig, frei, fristBald, gebunden, rest, verwendenBis, verwendet, zuordnungHindernis, zustimmungNoetig,
} from '../../js/regeln/zweckbindung.js';

const b = { id: 'z1', art: /** @type {const} */ ('beschluss'), betrag: 80000, seit: '2027-01-15', aufgeloest_am: null };
/** @param {Partial<import('../../js/regeln/zweckbindung.js').VerwendungKurz>} x */
const v = x => ({ zweckbindung_id: 'z1', buchung_id: 'b1', betrag: 21400, geloest_am: null, ...x });

describe('Regeln zur Zweckbindung (ADR 0021)', () => {
  it('verwendet und Rest: ohne gelöste und stornierte Ausgaben; aufgelöst 0', () => {
    const liste = [v({}), v({ buchung_id: 'b2', betrag: 1000, geloest_am: 't' }), v({ buchung_id: 'b3', betrag: 500 }), v({ zweckbindung_id: 'z2', betrag: 9 })];
    expect(verwendet('z1', liste, new Set(['b3']))).toBe(21400);
    expect(rest(b, liste, new Set(['b3']))).toBe(58600);
    expect(rest({ ...b, aufgeloest_am: 't' }, liste, new Set())).toBe(0);
  });

  it('gebunden und frei verfügbar', () => {
    const g = gebunden([{ aufgeloest_am: null, rest: 58600 }, { aufgeloest_am: null, rest: 15000 }, { aufgeloest_am: 't', rest: 99 }]);
    expect(g).toBe(73600);
    expect(frei(137070, g)).toBe(63470);
    expect(frei(50000, g)).toBeLessThan(0);
  });

  it('verwenden bis: nur Spenden, 31.12. des zweiten Folgejahres; Hinweis im letzten Jahr', () => {
    expect(verwendenBis({ art: 'spende', seit: '2027-02-03' })).toBe('2029-12-31');
    expect(verwendenBis({ art: 'beschluss', seit: '2027-01-15' })).toBeNull();
    expect(fristBald({ art: 'spende', seit: '2025-03-10', aufgeloest_am: null }, '2027-02-10')).toBe(true);
    expect(fristBald({ art: 'spende', seit: '2026-03-10', aufgeloest_am: null }, '2027-02-10')).toBe(false);
    expect(fristBald({ art: 'spende', seit: '2025-03-10', aufgeloest_am: 't' }, '2027-02-10')).toBe(false);
    expect(fristBald({ art: 'beschluss', seit: '2020-01-01', aufgeloest_am: null }, '2027-02-10')).toBe(false);
    // Grenzen: Zufluss am 31.12. bzw. 01.01.; Hinweis ab dem 01.01. des letzten Jahres
    expect(verwendenBis({ art: 'spende', seit: '2025-12-31' })).toBe('2027-12-31');
    expect(verwendenBis({ art: 'spende', seit: '2026-01-01' })).toBe('2028-12-31');
    expect(fristBald({ art: 'spende', seit: '2025-12-31', aufgeloest_am: null }, '2026-12-31')).toBe(false);
    expect(fristBald({ art: 'spende', seit: '2025-12-31', aufgeloest_am: null }, '2027-01-01')).toBe(true);
    expect(fristBald({ art: 'spende', seit: '2025-12-31', aufgeloest_am: null }, '2028-01-01')).toBe(true);
  });

  it('Zuordnung: Art, Storno, Bereich, Datum, Betrag, Rest, offener Teil der Ausgabe', () => {
    const p = { bindung: b, rest: 58600, buchung: { art: 'ausgabe', datum: '2027-02-12', betrag: -34990 }, bereich: 'ideell', storniert: false, schonZugeordnet: 0, betrag: 34990 };
    expect(zuordnungHindernis(p)).toBeNull();
    expect(zuordnungHindernis({ ...p, bereich: 'zweckbetrieb' })).toBeNull();
    expect(zuordnungHindernis({ ...p, buchung: { ...p.buchung, art: 'einnahme' } })).toBe('art');
    expect(zuordnungHindernis({ ...p, bindung: { ...b, aufgeloest_am: 't' } })).toBe('art');
    expect(zuordnungHindernis({ ...p, storniert: true })).toBe('storniert');
    expect(zuordnungHindernis({ ...p, bereich: 'wirtschaftlich' })).toBe('bereich');
    expect(zuordnungHindernis({ ...p, buchung: { ...p.buchung, datum: '2027-01-14' } })).toBe('datum');
    expect(zuordnungHindernis({ ...p, betrag: 0 })).toBe('betrag');
    expect(zuordnungHindernis({ ...p, rest: 100 })).toBe('rest');
    expect(zuordnungHindernis({ ...p, schonZugeordnet: 1 })).toBe('ausgabe');
  });

  it('Beschluss: Sitzung mit Mehrheit und Stichentscheid, Umlauf einstimmig', () => {
    expect(beschlussGefasst('sitzung', { ja: 3, nein: 1 })).toBe(true);
    expect(beschlussGefasst('sitzung', { ja: 2, nein: 2 })).toBe(false);
    expect(beschlussGefasst('sitzung', { ja: 2, nein: 2, stichentscheid: true })).toBe(true);
    expect(beschlussGefasst('umlauf', { ja: 4, nein: 0 }, 4)).toBe(true);
    expect(beschlussGefasst('umlauf', { ja: 1, nein: 0 }, 4)).toBe(false);
    expect(beschlussGefasst('umlauf', { ja: 3, nein: 1 }, 4)).toBe(false);
    expect(beschlussGefasst('umlauf', { ja: 0, nein: 0 }, 0)).toBe(false);
    expect(beschlussGefasst('umlauf', { ja: 4, nein: 0 })).toBe(false);
  });

  it('Auflösung: Erläuterung bei entfallen oder Rest; Zustimmung bei entfallener Spende', () => {
    expect(erlaeuterungNoetig('erfuellt', 0)).toBe(false);
    expect(erlaeuterungNoetig('erfuellt', 1)).toBe(true);
    expect(erlaeuterungNoetig('entfallen', 0)).toBe(true);
    expect(zustimmungNoetig('spende', 'entfallen')).toBe(true);
    expect(zustimmungNoetig('beschluss', 'entfallen')).toBe(false);
    expect(zustimmungNoetig('spende', 'fehler')).toBe(false);
  });
});

/** @param {Partial<import('../../js/daten/zweckbindung.js').AnlegenFormular>} x @returns {import('../../js/daten/zweckbindung.js').AnlegenFormular} */
const f = x => ({ art: 'beschluss', bezeichnung: 'Bewegungsbaustelle für die Igelgruppe', betrag: '800', buchung: '', seit: '2027-01-15', verfahren: 'sitzung', ja: '4', nein: '0', stichentscheid: false, ...x });

describe('Anlegen prüfen', () => {
  const k = { heute: '2027-02-10' };
  it('gültig: Beschluss und Spende', () => {
    expect(pruefeAnlegen(f({}), k)).toEqual({});
    expect(pruefeAnlegen(f({ art: 'spende', buchung: 'b11', betrag: '150', seit: '' }), { ...k, spendeBetrag: 15000 })).toEqual({});
    expect(pruefeAnlegen(f({ verfahren: 'umlauf', ja: '4', nein: '' }), { ...k, vorstand: 4 })).toEqual({});
    expect(pruefeAnlegen(f({ verfahren: 'umlauf', ja: '1', nein: '' }), { ...k, vorstand: 4 }).stimmen).toBe('umlauf');
  });
  it('Fehler je Feld', () => {
    expect(pruefeAnlegen(f({ bezeichnung: ' ' }), k).bezeichnung).toBe('fehlt');
    expect(pruefeAnlegen(f({ bezeichnung: 'x'.repeat(81) }), k).bezeichnung).toBe('lang');
    expect(pruefeAnlegen(f({ betrag: '0' }), k).betrag).toBe('format');
    expect(pruefeAnlegen(f({ art: 'spende', buchung: 'b11', betrag: '151' }), { ...k, spendeBetrag: 15000 }).betrag).toBe('spende');
    expect(pruefeAnlegen(f({ art: 'spende' }), k).buchung).toBe('fehlt');
    expect(pruefeAnlegen(f({ seit: '2027-02-11' }), k).seit).toBe('zukunft');
    expect(pruefeAnlegen(f({ ja: '2', nein: '2' }), k).stimmen).toBe('mehrheit');
    expect(pruefeAnlegen(f({ ja: '2', nein: '2', stichentscheid: true }), k).stimmen).toBeUndefined();
    expect(pruefeAnlegen(f({ ja: 'x' }), k).stimmen).toBe('format');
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

describe('Zweckbindungen laden und schreiben', () => {
  it('laden mit Stand und Einstellung; Fehler: null', async () => {
    const c = client({
      zweckbindungen: { data: [{ id: 'z1', betrag: 80000 }] }, zweckbindungen_stand: { data: [{ id: 'z1', verwendet: '21400', rest: '58600' }] },
      zweckbindung_verwendungen: { data: [] }, verein_intern: { data: { mittelverwendung_frist: true } },
    });
    const d = await ladeZweckbindungen(c);
    expect(d?.bindungen[0]).toMatchObject({ id: 'z1', verwendet: 21400, rest: 58600 });
    expect(d?.frist).toBe(true);
    expect((await ladeZweckbindungen(client({})))?.frist).toBe(false);
    expect(await ladeZweckbindungen(client({ zweckbindungen_stand: { error: { code: '42501' } } }))).toBeNull();
  });

  it('anlegen (Beschluss, Umlauf, Spende), zuordnen, lösen, auflösen', async () => {
    const c = client({ zweckbindung_anlegen: { data: 'z1' }, zweckbindung_zuordnen: { data: 'v1' } });
    expect(await anlegen(c, f({ ja: '2', nein: '2', stichentscheid: true }))).toEqual({ wert: 'z1' });
    expect(c.aufrufe[0]).toEqual(['rpc', 'zweckbindung_anlegen', {
      art: 'beschluss', bezeichnung: 'Bewegungsbaustelle für die Igelgruppe', betrag: 80000, buchung: null, seit: '2027-01-15', verfahren: 'sitzung', ja_stimmen: 2, nein_stimmen: 2, stichentscheid: true,
    }]);
    await anlegen(c, f({ verfahren: 'umlauf', nein: '', stichentscheid: true }));
    expect(c.aufrufe[1][2]).toMatchObject({ verfahren: 'umlauf', ja_stimmen: 4, nein_stimmen: 0, stichentscheid: false });
    await anlegen(c, f({ art: 'spende', buchung: 'b11', betrag: '150', bezeichnung: ' Sommerfest 2027 ' }));
    expect(c.aufrufe[2][2]).toEqual({ art: 'spende', bezeichnung: 'Sommerfest 2027', betrag: 15000, buchung: 'b11', seit: null, verfahren: null, ja_stimmen: null, nein_stimmen: null, stichentscheid: null });
    expect(await zuordnen(c, 'z1', 'b14', 21400)).toEqual({ wert: 'v1' });
    await loesen(c, 'v1', ' falsch ');
    expect(c.aufrufe).toContainEqual(['rpc', 'zweckbindung_loesen', { verwendung: 'v1', grund: 'falsch' }]);
    await aufloesen(c, 'z1', { grund: 'entfallen', text: ' abgesagt ', zustimmungAm: '2027-05-20', zustimmungForm: 'email', folge: 'umgewidmet' });
    expect(c.aufrufe).toContainEqual(['rpc', 'zweckbindung_aufloesen', { zweckbindung: 'z1', grund: 'entfallen', text: 'abgesagt', zustimmung_am: '2027-05-20', zustimmung_form: 'email', folge: 'umgewidmet' }]);
    await aufloesen(c, 'z1', { grund: 'erfuellt', text: '' });
    expect(c.aufrufe.at(-1)[2]).toEqual({ zweckbindung: 'z1', grund: 'erfuellt', text: null, zustimmung_am: null, zustimmung_form: null, folge: null });
    expect(await zuordnen(client({ zweckbindung_zuordnen: { error: { code: '23514' } } }), 'z1', 'b1', 1)).toEqual({ fehler: 'pruefung' });
  });

  it('Einstellung Frist speichern', async () => {
    expect(await fristSpeichern(client({ verein_intern: { data: [{ id: 1 }] } }), true)).toBe(true);
    expect(await fristSpeichern(client({ verein_intern: { data: [] } }), true)).toEqual({ fehler: 'recht' });
    expect(await fristSpeichern(client({ verein_intern: { error: { code: 'x' } } }), true)).toEqual({ fehler: 'fehler' });
  });
});

describe('Daten für die Oberfläche (K5b)', () => {
  it('laden mit Kontoständen, Kategorien, Buchungen und Ämtern; abgeschnitten oder Fehler: null', async () => {
    const { ladeZweckDaten } = await import('../../js/daten/zweckbindung.js');
    const c = client({ kontostaende: { data: [{ stand: '128450' }, { stand: 8620 }] }, buchungen: { data: [], count: 0 } });
    const d = await ladeZweckDaten(c, '2027-02-10');
    expect(d?.kontostaende).toBe(137070);
    expect(c.aufrufe).toContainEqual(['buchungen', 'gte', 'datum', '2024-01-01']);
    expect(await ladeZweckDaten(client({ buchungen: { data: [], count: 3 } }), '2027-02-10')).toBeNull();
    expect(await ladeZweckDaten(client({ aemter: { error: { code: '42501' } } }), '2027-02-10')).toBeNull();
  });
  it('Vorstand am Tag, bindbarer Betrag einer Spende, offener Teil einer Ausgabe', async () => {
    const { vorstandAm, spendeBindbar, ausgabeOffen } = await import('../../js/daten/zweckbindung.js');
    const aemter = [{ mitglied_id: 'a', von: '2026-01-01', bis: null }, { mitglied_id: 'a', von: '2026-01-01', bis: null }, { mitglied_id: 'b', von: '2026-01-01', bis: '2027-01-31' }, { mitglied_id: 'c', von: '2027-03-01', bis: null }];
    expect(vorstandAm(aemter, '2027-01-15')).toBe(2);
    expect(vorstandAm(aemter, '2027-02-10')).toBe(1);
    const spende = { id: 'b11', nummer: '2027-0011', datum: '2027-02-03', betrag: 15000, art: 'einnahme', kategorie_id: 'k', gegenpartei: 'X', text: 'Y', storno_von: null };
    const z = (/** @type {any} */ x) => ({ buchung_id: 'b11', aufgeloest_am: 't', aufloesung_grund: 'entfallen', verwendet: 4000, ...x });
    expect(spendeBindbar(spende, [])).toBe(15000);
    expect(spendeBindbar(spende, [z({ aufgeloest_am: null })])).toBeNull();
    expect(spendeBindbar(spende, [z({}), z({ aufloesung_grund: 'fehler' })])).toBe(11000);
    const ausgabe = { ...spende, id: 'b14', betrag: -21400, art: 'ausgabe' };
    expect(ausgabeOffen(ausgabe, [{ id: 'v', zweckbindung_id: 'z', buchung_id: 'b14', betrag: 1400, zugeordnet_am: '', zugeordnet_von_mitglied: '', geloest_am: null, geloest_von_mitglied: null, loesung_grund: null },
      { id: 'w', zweckbindung_id: 'z', buchung_id: 'b14', betrag: 9, zugeordnet_am: '', zugeordnet_von_mitglied: '', geloest_am: 't', geloest_von_mitglied: 'x', loesung_grund: 'x' }])).toBe(20000);
  });
});
