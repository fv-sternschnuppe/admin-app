import { describe, expect, it } from 'vitest';
import { auswahl, kennzahlen, ladeZahlungsdaten, posten, pruefeZahlung, zahlungErfassen, zahlungStornieren } from '../../js/daten/zahlungen.js';

/**
 * Nachgebildeter Client: jede Kette endet in der Antwort (je Tabelle).
 * @param {Record<string, { data?: any, error?: any }>} antwort
 */
function client(antwort) {
  /** @type {any[]} */
  const aufrufe = [];
  return {
    aufrufe,
    from: (/** @type {string} */ t) => {
      aufrufe.push(['from', t]);
      const kette = new Proxy({}, {
        get: (_, name) => name === 'then'
          ? (/** @type {any} */ ok) => Promise.resolve({ data: null, error: null, ...antwort[t] }).then(ok)
          : (/** @type {any[]} */ ...x) => { aufrufe.push([name, ...x]); return kette; },
      });
      return kette;
    },
  };
}

/** Beispieldaten wie Mockup B3 (fiktiv, Stichtag 15.03.2027) */
const HEUTE = '2027-03-15';
/** @param {string} id @param {string} m @param {string} beginn @param {string} einzug @param {number} betrag */
const soll = (id, m, beginn, einzug, betrag) => ({ id, mitglied_id: m, beitragsjahr_beginn: beginn, faellig_am: beginn, einzug_am: einzug, betrag, angelegt_am: '2026-11-01T09:00:00Z', storniert_am: null, storno_grund: null });
const SOLL = [
  soll('s-emil', 'm-emil', '2026-11-01', '2026-11-01', 1200),
  soll('s-sonja', 'm-sonja', '2026-12-01', '2026-12-01', 2400),
  soll('s-kruemel', 'm-kruemel', '2026-11-01', '2027-03-01', 12000),
  soll('s-anna', 'm-anna', '2026-11-01', '2026-11-01', 2400),
  soll('s-familie', 'm-familie', '2026-11-01', '2026-11-01', 0),
  { ...soll('s-alt', 'm-anna', '2026-11-01', '2026-11-01', 2400), storniert_am: '2026-11-02T10:00:00Z', storno_grund: 'falsch' },
];
/** @param {string} id @param {string} s @param {string} am @param {number} betrag @param {string | null} [storniert] */
const zahlung = (id, s, am, betrag, storniert = null) => ({
  id, sollstellung_id: s, mitglied_id: '', eingang_am: am, betrag, art: /** @type {const} */ ('ueberweisung'), erfasst_am: `${am}T18:00:00Z`,
  erfasst_von_mitglied: 'm-carla', storniert_am: storniert, storniert_von_mitglied: null, storno_grund: storniert ? 'Tippfehler' : null,
});
const ZAHLUNGEN = [
  zahlung('z1', 's-kruemel', '2027-03-10', 6000),
  zahlung('z2', 's-kruemel', '2027-03-08', 600, '2027-03-10T18:02:00Z'),
  zahlung('z3', 's-anna', '2026-11-05', 2400),
];
const NAMEN = new Map([['m-emil', 'Emil Regenbogen'], ['m-sonja', 'Sonja Sonnenschein'], ['m-kruemel', 'Bäckerei Krümel GmbH'], ['m-anna', 'Anna Beispiel'], ['m-familie', 'Familie Sonnenschein']]);

describe('posten', () => {
  const liste = posten(SOLL, ZAHLUNGEN, NAMEN, HEUTE);
  it('je gültiger Sollstellung, sortiert nach Name; stornierte Zahlungen zählen nicht', () => {
    expect(liste.map(p => p.name)).toEqual(['Anna Beispiel', 'Bäckerei Krümel GmbH', 'Emil Regenbogen', 'Familie Sonnenschein', 'Sonja Sonnenschein']);
    const k = liste[1];
    expect(k).toMatchObject({ soll: 12000, bezahlt: 6000, offen: 6000, stand: 'teilweise', rueckstand: true, monate: 0 });
    expect(k.zahlungen.map(z => z.id)).toEqual(['z1', 'z2']);
  });
  it('Stand wie im Mockup: Rückstand mit Monaten, bezahlt, erlassen', () => {
    expect(liste[2]).toMatchObject({ stand: 'rueckstand', offen: 1200, monate: 4 });
    expect(liste[4]).toMatchObject({ stand: 'rueckstand', offen: 2400, monate: 3 });
    expect(liste[0].stand).toBe('bezahlt');
    expect(liste[3].stand).toBe('erlassen');
  });
  it('ohne Namen leer', () => {
    expect(posten([SOLL[0]], [], new Map(), HEUTE)[0].name).toBe('');
  });
});

describe('auswahl und kennzahlen', () => {
  const liste = posten(SOLL, ZAHLUNGEN, NAMEN, HEUTE);
  it('offen: Summen wie im Mockup (156,00 €, 60,00 €, 96,00 €)', () => {
    const a = auswahl(liste, 'offen');
    expect(a.zeilen.map(p => p.name)).toEqual(['Bäckerei Krümel GmbH', 'Emil Regenbogen', 'Sonja Sonnenschein']);
    expect([a.soll, a.bezahlt, a.offen]).toEqual([15600, 6000, 9600]);
    expect(a.anzahl).toEqual({ offen: 3, bezahlt: 2, alle: 5 });
  });
  it('bezahlt (mit erlassen) und alle', () => {
    expect(auswahl(liste, 'bezahlt').zeilen.map(p => p.name)).toEqual(['Anna Beispiel', 'Familie Sonnenschein']);
    expect(auswahl(liste, 'alle').zeilen).toHaveLength(5);
  });
  it('Kennzahlen: offen, Rückstand > 3 Monate, Eingänge im Jahr ohne Storno', () => {
    // Sonja: Einzug 01.12.2026 – am 15.03.2027 seit mehr als drei Monaten, am 01.03.2027 genau drei Monate (noch nicht)
    expect(kennzahlen(liste, ZAHLUNGEN, HEUTE)).toEqual({ offen: 9600, offenAnzahl: 3, teilweise: 1, langerRueckstand: 2, eingegangen: 6000, eingaenge: 1 });
    expect(kennzahlen(posten(SOLL, ZAHLUNGEN, NAMEN, '2027-03-01'), ZAHLUNGEN, '2027-03-01').langerRueckstand).toBe(1);
    expect(kennzahlen(posten(SOLL, ZAHLUNGEN, NAMEN, '2027-03-02'), ZAHLUNGEN, '2027-03-02').langerRueckstand).toBe(2);
    expect(kennzahlen(liste, ZAHLUNGEN, '2026-12-31').eingegangen).toBe(2400);
  });
});

describe('pruefeZahlung', () => {
  const gut = { eingang_am: HEUTE, betrag: '12,00', art: 'ueberweisung' };
  it('gültig, auch Teilzahlung', () => {
    expect(pruefeZahlung(gut, 1200, HEUTE)).toEqual({});
    expect(pruefeZahlung({ ...gut, betrag: '6', art: 'bar' }, 1200, HEUTE)).toEqual({});
  });
  it('höchstens offen, Datum, Art', () => {
    expect(pruefeZahlung({ ...gut, betrag: '80' }, 6000, HEUTE)).toEqual({ betrag: 'zuViel' });
    expect(pruefeZahlung({ ...gut, betrag: '0' }, 6000, HEUTE)).toEqual({ betrag: 'format' });
    expect(pruefeZahlung({ ...gut, betrag: 'zwölf' }, 6000, HEUTE)).toEqual({ betrag: 'format' });
    expect(pruefeZahlung({ ...gut, betrag: ' ' }, 6000, HEUTE)).toEqual({ betrag: 'fehlt' });
    expect(pruefeZahlung({ ...gut, eingang_am: '2027-03-16' }, 1200, HEUTE)).toEqual({ eingang_am: 'zukunft' });
    expect(pruefeZahlung({ ...gut, eingang_am: '15.03.2027' }, 1200, HEUTE)).toEqual({ eingang_am: 'format' });
    expect(pruefeZahlung({ ...gut, eingang_am: '' }, 1200, HEUTE)).toEqual({ eingang_am: 'fehlt' });
    expect(pruefeZahlung({ ...gut, art: 'lastschrift' }, 1200, HEUTE)).toEqual({ art: 'fehlt' });
  });
});

describe('Datenbank', () => {
  it('laden: alle oder je Mitglied; nur gültige Sollstellungen', async () => {
    const c = client({ sollstellungen: { data: [SOLL[0]] }, zahlungen: { data: [] } });
    expect(await ladeZahlungsdaten(c)).toEqual({ sollstellungen: [SOLL[0]], zahlungen: [] });
    expect(c.aufrufe).toContainEqual(['is', 'storniert_am', null]);
    const m = client({ sollstellungen: { data: null }, zahlungen: { data: null } });
    expect(await ladeZahlungsdaten(m, 'm-emil')).toEqual({ sollstellungen: [], zahlungen: [] });
    expect(m.aufrufe.filter(a => a[0] === 'eq')).toEqual([['eq', 'mitglied_id', 'm-emil'], ['eq', 'mitglied_id', 'm-emil']]);
    expect(await ladeZahlungsdaten(client({ sollstellungen: { data: [] }, zahlungen: { error: { code: '42501' } } }))).toBeNull();
    // abgeschnitten: lieber nichts als falsche Summen
    expect(await ladeZahlungsdaten(client({ sollstellungen: { data: [SOLL[0]], count: 1001 }, zahlungen: { data: [] } }))).toBeNull();
    expect(await ladeZahlungsdaten(client({ sollstellungen: { data: [SOLL[0]], count: 1 }, zahlungen: { data: [], count: 0 } }))).not.toBeNull();
  });
  it('erfassen: Ergebnis ohne Details', async () => {
    const zeile = { sollstellung_id: 's-emil', eingang_am: HEUTE, betrag: 1200, art: /** @type {const} */ ('bar') };
    const c = client({ zahlungen: {} });
    expect(await zahlungErfassen(c, zeile)).toBe(true);
    expect(c.aufrufe).toContainEqual(['insert', zeile]);
    expect(await zahlungErfassen(client({ zahlungen: { error: { code: '23514' } } }), zeile)).toEqual({ fehler: 'pruefung' });
    expect(await zahlungErfassen(client({ zahlungen: { error: { code: '42501' } } }), zeile)).toEqual({ fehler: 'recht' });
  });
  it('stornieren: Grund Pflicht, höchstens 200 Zeichen', async () => {
    expect(await zahlungStornieren(client({ zahlungen: { data: [{ id: 'z1' }] } }), 'z1', ' doppelt erfasst ')).toBe(true);
    expect(await zahlungStornieren(client({ zahlungen: { data: [] } }), 'z1', 'x')).toEqual({ fehler: 'recht' });
    expect(await zahlungStornieren(client({ zahlungen: { error: { code: '23514' } } }), 'z1', 'x')).toEqual({ fehler: 'pruefung' });
    expect(await zahlungStornieren(client({}), 'z1', '  ')).toEqual({ fehler: 'pruefung' });
    expect(await zahlungStornieren(client({}), 'z1', 'x'.repeat(201))).toEqual({ fehler: 'pruefung' });
  });
});
