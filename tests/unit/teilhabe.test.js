import { describe, expect, it } from 'vitest';
import { bestaetigungFehlt, imRahmen, jahrVon, rahmen, rahmenLoeschbar, rest, schritte, summen, zugesagt } from '../../js/regeln/teilhabe.js';
import {
  bezahlt, ladeAusgabenKurz, ladeKitaBestaetigt, ladeTeilhabe, ladeTeilhabeAusgaben, loesen, pruefeGrund, pruefeRahmen, pruefeZusage, rahmenEintragen, rahmenLoeschen,
  speichern, zurueckziehen,
} from '../../js/daten/teilhabe.js';

/** @param {string} datum @param {number} betrag @param {any} stand @param {string} [id] @param {number} [kinder] */
const k = (datum, betrag, stand, id, kinder = 1) => ({ id, datum, betrag, kinder, stand });

describe('Regeln zum Teilhabe-Fonds (ADR 0028)', () => {
  const liste = [
    k('2027-05-12', 2400, 'bezahlt', 'a', 2), k('2027-09-01', 1500, 'zugesagt', 'b', 3), k('2027-10-01', 900, 'zurueckgezogen', 'c'),
    k('2026-11-20', 700, 'zugesagt', 'd'),
  ];

  it('Rahmen optional (F62): Summe der Beschlüsse eines Jahres, sonst null', () => {
    expect(rahmen([{ jahr: 2027, betrag: 30000 }, { jahr: 2027, betrag: 5000 }, { jahr: 2026, betrag: 100 }], 2027)).toBe(35000);
    expect(rahmen([{ jahr: 2026, betrag: 100 }], 2027)).toBeNull();
    expect(jahrVon({ datum: '2027-05-12' })).toBe(2027);
  });

  it('zugesagt ohne zurückgezogene, ohne die geänderte; Rest; im Rahmen', () => {
    expect(zugesagt(liste, 2027)).toBe(3900);
    expect(zugesagt(liste, 2027, 'b')).toBe(2400);
    expect(rest(5000, 3900)).toBe(1100);
    expect(rest(null, 3900)).toBeNull();
    expect(imRahmen(null, 1e9)).toBe(true);
    expect(imRahmen(1100, 1100)).toBe(true);
    expect(imRahmen(1100, 1101)).toBe(false);
  });

  it('Rahmen löschen nur, wenn der Rest die Zusagen deckt oder kein Rahmen bleibt', () => {
    const b = [{ id: 'r1', jahr: 2027, betrag: 3000 }, { id: 'r2', jahr: 2027, betrag: 2000 }];
    expect(rahmenLoeschbar(b, 'r2', 3000)).toBe(true);
    expect(rahmenLoeschbar(b, 'r2', 3001)).toBe(false);
    expect(rahmenLoeschbar([b[0]], 'r1', 9999)).toBe(true);
    expect(rahmenLoeschbar(b, 'x', 0)).toBe(false);
  });

  it('Schritte je Stand und Recht (F61, Kassenwart zahlt)', () => {
    const vorstand = { vorstand: true, kassenwart: false };
    const kassenwart = { vorstand: true, kassenwart: true };
    expect(schritte('zugesagt', vorstand)).toEqual(['aendern', 'zurueckziehen']);
    expect(schritte('zugesagt', kassenwart)).toEqual(['bezahlt', 'aendern', 'zurueckziehen']);
    expect(schritte('bezahlt', vorstand)).toEqual([]);
    expect(schritte('bezahlt', kassenwart)).toEqual(['loesen']);
    expect(schritte('zurueckgezogen', kassenwart)).toEqual([]);
    expect(schritte('zugesagt', { vorstand: false, kassenwart: false })).toEqual([]);
  });

  it('Bestätigung der Kita-Leitung fehlt (F63) und Summen eines Jahres', () => {
    const best = new Set(['b1']);
    expect(bestaetigungFehlt({ stand: 'bezahlt', buchung_id: 'b1' }, best)).toBe(false);
    expect(bestaetigungFehlt({ stand: 'bezahlt', buchung_id: 'b2' }, best)).toBe(true);
    expect(bestaetigungFehlt({ stand: 'zugesagt', buchung_id: null }, best)).toBe(false);
    expect(summen(liste, 2027)).toEqual({ betrag: 3900, offen: 1500, anzahl: 2, kinder: 5 });
    expect(summen(liste, 2028)).toEqual({ betrag: 0, offen: 0, anzahl: 0, kinder: 0 });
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

describe('Teilhabe laden und schreiben', () => {
  it('Kostenübernahmen und Rahmen als Zahlen; Fehler', async () => {
    const c = client({
      kostenuebernahmen: { data: [{ id: 'a', datum: '2027-05-12', betrag: '2400', kinder: '2', stand: 'bezahlt' }] },
      teilhabe_rahmen: { data: [{ id: 'r', jahr: '2027', betrag: '30000' }] },
    });
    const r = /** @type {any} */ (await ladeTeilhabe(c));
    expect([r.liste[0].betrag, r.liste[0].kinder, r.rahmen[0].jahr, r.rahmen[0].betrag]).toEqual([2400, 2, 2027, 30000]);
    expect(await ladeTeilhabe(client({ teilhabe_rahmen: { error: { code: '42501' } } }))).toBeNull();
    expect(await ladeTeilhabe(client({ aemter: { error: { code: '42501' } } }))).toBeNull();
    expect(await ladeTeilhabe(client({}))).toEqual({ liste: [], rahmen: [], aemter: [] });
  });

  it('Ausgaben der Kategorie Teilhabe mit offenem Teil (Sammelüberweisung), nicht storniert', async () => {
    const c = client({
      kategorien: { data: { id: 'kt' } },
      buchungen: { data: [{ id: 'b1', betrag: '-3900', storno_von: null }, { id: 'b2', betrag: '-500', storno_von: 'b3' }, { id: 'b3', betrag: '-800' }] },
      kostenuebernahmen: { data: [{ buchung_id: 'b1', betrag: '2400' }] },
    });
    const r = /** @type {any[]} */ (await ladeTeilhabeAusgaben(c));
    expect(r.map(x => [x.id, x.offen])).toEqual([['b1', 1500], ['b2', 500]]);
    expect(c.aufrufe).toContainEqual(['kategorien', 'eq', 'schluessel', 'teilhabe']);
    expect(c.aufrufe).toContainEqual(['buchungen', 'eq', 'kategorie_id', 'kt']);
    expect(await ladeTeilhabeAusgaben(client({}))).toBeNull();
    expect(await ladeTeilhabeAusgaben(client({ kategorien: { error: { code: 'x' } } }))).toBeNull();
    expect(await ladeTeilhabeAusgaben(client({ kategorien: { data: { id: 'kt' } }, kostenuebernahmen: { error: { code: 'x' } } }))).toBeNull();
  });

  it('Nummer und Gegenpartei der Ausgaben; ohne Ausgaben keine Abfrage; Fehler', async () => {
    const c = client({ buchungen: { data: [{ id: 'b1', nummer: '2027-0031', gegenpartei: 'Kita' }] } });
    expect([...(await ladeAusgabenKurz(c, ['b1']))]).toEqual([['b1', { nummer: '2027-0031', gegenpartei: 'Kita' }]]);
    expect(c.aufrufe).toContainEqual(['buchungen', 'in', 'id', ['b1']]);
    const leer = client({});
    expect((await ladeAusgabenKurz(leer, [])).size).toBe(0);
    expect(leer.aufrufe).toEqual([]);
    expect((await ladeAusgabenKurz(client({ buchungen: { error: { code: 'x' } } }), ['b1'])).size).toBe(0);
  });

  it('Buchungen mit Bestätigung der Kita-Leitung', async () => {
    const c = client({ belege: { data: [{ buchung_id: 'b1' }] } });
    expect([.../** @type {Set<string>} */ (await ladeKitaBestaetigt(c))]).toEqual(['b1']);
    expect(c.aufrufe).toContainEqual(['belege', 'eq', 'art', 'bestaetigung_kita']);
    expect(await ladeKitaBestaetigt(client({ belege: { error: { code: 'x' } } }))).toBeNull();
  });

  it('Zusage prüfen: Datum, Art, Anlass, Kinder, Betrag, Anfrage', () => {
    /** @param {object} x */
    const f = x => /** @type {any} */ ({ datum: '2027-05-12', art: 'ausflug', anlass: 'Ausflug Tierpark', kinder: '2', betrag: '24,00', umfang: 'ganz', angefragt: '', ...x });
    const h = { heute: '2027-05-01' };
    expect(pruefeZusage(f({}), h)).toEqual({});
    expect(pruefeZusage(f({ angefragt: '2027-04-30' }), h)).toEqual({});
    expect(pruefeZusage(f({ datum: '', art: 'x', anlass: ' ', kinder: '', betrag: '' }), h))
      .toEqual({ datum: 'fehlt', art: 'fehlt', anlass: 'fehlt', kinder: 'fehlt', betrag: 'fehlt' });
    expect(pruefeZusage(f({ datum: '12.5.', anlass: 'x'.repeat(81), kinder: '0', betrag: '0', angefragt: '2027-05-02' }), h))
      .toEqual({ datum: 'format', anlass: 'lang', kinder: 'format', betrag: 'format', angefragt: 'zukunft' });
    expect(pruefeZusage(f({ datum: '2026-04-29', angefragt: '2027-05-01' }), h)).toEqual({ angefragt: 'spaet' });
    expect(pruefeZusage(f({ datum: '2026-04-29', angefragt: '2027-04-30' }), h)).toEqual({});
    expect(pruefeZusage(f({ anlass: 'a\tb', kinder: '100', angefragt: 'x' }), h)).toEqual({ anlass: 'format', kinder: 'format', angefragt: 'format' });
  });

  it('Rahmen prüfen: Jahr, Datum, Betrag, Stimmen, Fundstelle', () => {
    /** @param {object} x */
    const f = x => /** @type {any} */ ({ jahr: '2027', datum: '2027-01-14', verfahren: 'sitzung', ja: '3', nein: '0', enthaltungen: '0', stichentscheid: false, betrag: '300', fundstelle: '', ...x });
    const h = { heute: '2027-05-01', vorstand: 4 };
    expect(pruefeRahmen(f({}), h)).toEqual({});
    expect(pruefeRahmen(f({ datum: '2026-12-01' }), h)).toEqual({});
    expect(pruefeRahmen(f({ datum: '2025-12-01' }), h)).toEqual({ jahr: 'jahr' });
    expect(pruefeRahmen(f({ jahr: '', datum: '', betrag: '' }), h)).toEqual({ jahr: 'fehlt', datum: 'fehlt', betrag: 'fehlt' });
    expect(pruefeRahmen(f({ datum: '2027-06-01', betrag: '0', fundstelle: 'x'.repeat(201) }), h)).toEqual({ datum: 'zukunft', betrag: 'format', fundstelle: 'format' });
    expect(pruefeRahmen(f({ datum: '1.1.' }), h)).toEqual({ datum: 'format' });
    expect(pruefeRahmen(f({ ja: '2', nein: '2' }), h)).toEqual({ stimmen: 'mehrheit' });
    expect(pruefeRahmen(f({ ja: '2', nein: '2', stichentscheid: true }), h)).toEqual({});
    expect(pruefeRahmen(f({ verfahren: 'umlauf', ja: '4', nein: '9' }), h)).toEqual({});
    expect(pruefeRahmen(f({ verfahren: 'umlauf', ja: '3' }), h)).toEqual({ stimmen: 'umlauf' });
    expect(pruefeRahmen(f({ ja: 'x' }), h)).toEqual({ stimmen: 'format' });
  });

  it('Grund prüfen', () => {
    expect(pruefeGrund(' ')).toBe('fehlt');
    expect(pruefeGrund('x'.repeat(201))).toBe('lang');
    expect(pruefeGrund('a\nb')).toBe('format');
    expect(pruefeGrund('Ausflug abgesagt')).toBeNull();
  });

  it('Aufrufe der Datenbank mit Cent und ohne Leerzeichen; Fehler', async () => {
    const c = client({ teilhabe_speichern: { data: 'neu' } });
    expect(await speichern(c, null, { datum: '2027-05-12', art: 'ausflug', anlass: ' Tierpark ', kinder: '2', betrag: '24,00', umfang: 'ganz', angefragt: '' }))
      .toEqual({ wert: 'neu' });
    expect(c.aufrufe).toContainEqual(['rpc', 'teilhabe_speichern', { kostenuebernahme: null, datum: '2027-05-12', art: 'ausflug', anlass: 'Tierpark', kinder: 2, betrag: 2400, umfang: 'ganz', angefragt_am: null }]);
    await zurueckziehen(c, 'a', ' abgesagt ');
    await bezahlt(c, 'a', 'b1');
    await loesen(c, 'a', 'falsch');
    await rahmenLoeschen(c, 'r');
    await rahmenEintragen(c, { jahr: '2027', datum: '2027-01-14', verfahren: 'umlauf', ja: '4', nein: '1', enthaltungen: '1', stichentscheid: true, betrag: '300', fundstelle: ' ' });
    await rahmenEintragen(c, { jahr: '2027', datum: '2027-01-14', verfahren: 'sitzung', ja: '2', nein: '2', enthaltungen: '', stichentscheid: true, betrag: '50', fundstelle: 'Protokoll' });
    expect(c.aufrufe.filter(x => x[0] === 'rpc').slice(1).map(x => [x[1], x[2]])).toEqual([
      ['teilhabe_zurueckziehen', { kostenuebernahme: 'a', grund: 'abgesagt' }],
      ['teilhabe_bezahlt', { kostenuebernahme: 'a', buchung: 'b1' }],
      ['teilhabe_loesen', { kostenuebernahme: 'a', grund: 'falsch' }],
      ['teilhabe_rahmen_loeschen', { rahmen: 'r' }],
      ['teilhabe_rahmen_eintragen', { jahr: 2027, betrag: 30000, beschluss_am: '2027-01-14', verfahren: 'umlauf', ja_stimmen: 4, nein_stimmen: 0, enthaltungen: 0, stichentscheid: false, fundstelle: null }],
      ['teilhabe_rahmen_eintragen', { jahr: 2027, betrag: 5000, beschluss_am: '2027-01-14', verfahren: 'sitzung', ja_stimmen: 2, nein_stimmen: 2, enthaltungen: 0, stichentscheid: true, fundstelle: 'Protokoll' }],
    ]);
    expect(await bezahlt(client({ teilhabe_bezahlt: { error: { code: '42501', message: 'x' } } }), 'a', 'b')).toEqual({ fehler: 'recht' });
    expect(await bezahlt({ from: () => null }, 'a', 'b')).toEqual({ fehler: 'fehler' });
  });
});
