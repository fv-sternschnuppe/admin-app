import { describe, expect, it } from 'vitest';
import {
  fristVorschlag, ibanAnzeige, ladeBankverbindung, ladeMahndaten, mahnliste, mahnungEintragen, mahnungStornieren, mahnzahlen, pruefeMahnung,
  schreibenStornieren,
} from '../../js/daten/mahnungen.js';
import { posten } from '../../js/daten/zahlungen.js';

/**
 * Nachgebildeter Client: jede Kette endet in der Antwort (je Tabelle).
 * @param {Record<string, { data?: any, error?: any, count?: number }>} antwort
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

/** Beispiel wie Mockup B4 (fiktiv, Stichtag 15.06.2027) */
const HEUTE = '2027-06-15';
/** @param {string} id @param {string} m @param {string} beginn @param {string} einzug @param {number} betrag */
const soll = (id, m, beginn, einzug, betrag) => ({ id, mitglied_id: m, beitragsjahr_beginn: beginn, faellig_am: beginn, einzug_am: einzug, betrag, angelegt_am: `${beginn}T09:00:00Z`, storniert_am: null, storno_grund: null });
const SOLL = [
  soll('s-sonja', 'm-sonja', '2026-12-01', '2026-12-01', 2400),
  soll('s-kruemel', 'm-kruemel', '2026-11-01', '2027-03-01', 12000),
  soll('s-ben', 'm-ben', '2027-05-01', '2027-05-01', 1200),
  soll('s-emil', 'm-emil', '2026-11-01', '2026-11-01', 1200),
  soll('s-anna', 'm-anna', '2026-11-01', '2026-11-01', 2400),
];
/** @param {string} id @param {string} s @param {number} betrag */
const zahlung = (id, s, betrag) => ({ id, sollstellung_id: s, mitglied_id: '', eingang_am: '2027-03-10', betrag, art: /** @type {const} */ ('ueberweisung'), erfasst_am: '2027-03-10T18:00:00Z', erfasst_von_mitglied: null, storniert_am: null, storniert_von_mitglied: null, storno_grund: null });
const ZAHLUNGEN = [zahlung('z1', 's-kruemel', 6000), zahlung('z2', 's-anna', 2400)];
/** @param {string} id @param {string} s @param {string} m @param {string} am @param {'brief' | 'email'} form @param {string | null} [storniert] */
const mahnung = (id, s, m, am, form, storniert = null) => ({
  id, schreiben_id: `w-${id}`, sollstellung_id: s, mitglied_id: m, gemahnt_am: am, form, frist_bis: '2027-04-03', offen: 2400, erfasst_am: `${am}T18:00:00Z`,
  erfasst_von_mitglied: 'm-carla', storniert_am: storniert, storniert_von_mitglied: storniert ? 'm-carla' : null, storno_grund: storniert ? 'falsches Datum' : null,
});
const MAHNUNGEN = [
  mahnung('h1', 's-sonja', 'm-sonja', '2027-03-20', 'brief'),
  mahnung('h2', 's-emil', 'm-emil', '2027-03-15', 'email'),
  mahnung('h3', 's-kruemel', 'm-kruemel', '2027-04-01', 'brief', '2027-04-01T19:00:00Z'),
];
const NAMEN = new Map([['m-sonja', 'Sonja Sonnenschein'], ['m-kruemel', 'Bäckerei Krümel GmbH'], ['m-ben', 'Ben Muster'], ['m-emil', 'Emil Regenbogen'], ['m-anna', 'Anna Beispiel']]);
const ENDE = new Map([['m-emil', '2026-12-31']]);
const liste = () => mahnliste(posten(SOLL, ZAHLUNGEN, NAMEN, HEUTE), MAHNUNGEN, ENDE, HEUTE);

describe('mahnliste', () => {
  it('nur Rückstände; Reihenfolge: Ausschluss möglich, ungemahnt, nach Rückstand', () => {
    expect(liste().map(f => f.name)).toEqual(['Sonja Sonnenschein', 'Bäckerei Krümel GmbH', 'Ben Muster', 'Emil Regenbogen']);
  });
  it('Ausschluss möglich nach Mahnung und sechs Monaten (F26)', () => {
    const sonja = liste()[0];
    expect(sonja).toMatchObject({ offen: 2400, seit: '2026-12-01', monate: 6, ungemahnt: false, ausschlussMoeglich: true, ausschlussAb: '2027-06-02' });
    expect(sonja.letzte?.gemahnt_am).toBe('2027-03-20');
  });
  it('stornierte Mahnung zählt nicht; ohne Mahnung kein Ausschluss', () => {
    const k = liste()[1];
    expect(k).toMatchObject({ offen: 6000, ungemahnt: true, ausschlussMoeglich: false, ausschlussAb: null, letzte: null, mahnbar: true });
    expect(k.posten[0].mahnungen).toHaveLength(1);
  });
  it('mahnbar erst vier Wochen nach dem Einzug', () => {
    const ben = mahnliste(posten(SOLL, ZAHLUNGEN, NAMEN, '2027-05-20'), MAHNUNGEN, ENDE, '2027-05-20').find(f => f.mitgliedId === 'm-ben');
    expect(ben).toMatchObject({ mahnbar: false });
    expect(ben?.posten[0].mahnbarAb).toBe('2027-05-29');
  });
  it('nach dem Austritt kein Ausschluss mehr, Beitrag bleibt (F25)', () => {
    const emil = liste()[3];
    expect(emil).toMatchObject({ offen: 1200, endeAm: '2026-12-31', ausschlussMoeglich: false, ausschlussAb: null });
  });
  it('Ausschluss-Datum nach dem Ende der Mitgliedschaft: keines; Austritt genau heute zählt noch', () => {
    const s = [soll('s-x', 'm-x', '2027-09-01', '2027-09-01', 1200)];
    const m = [mahnung('hx', 's-x', 'm-x', '2027-10-01', 'brief')];
    const namen = new Map([['m-x', 'Rita Regenschirm']]);
    const gekuendigt = mahnliste(posten(s, [], namen, '2027-10-15'), m, new Map([['m-x', '2027-12-31']]), '2027-10-15')[0];
    expect(gekuendigt).toMatchObject({ ausschlussAb: null, ausschlussMoeglich: false });
    const offen = mahnliste(posten(s, [], namen, '2027-10-15'), m, new Map(), '2027-10-15')[0];
    expect(offen.ausschlussAb).toBe('2028-03-02');
    const heuteEnde = mahnliste(posten(SOLL, ZAHLUNGEN, NAMEN, HEUTE), MAHNUNGEN, new Map([...ENDE, ['m-sonja', HEUTE]]), HEUTE).find(f => f.mitgliedId === 'm-sonja');
    expect(heuteEnde).toMatchObject({ mitgliedId: 'm-sonja', ausschlussMoeglich: true, ausschlussAb: '2027-06-02' });
  });
  it('früheste gültige Mahnung zählt; stornierte nicht', () => {
    const m = [
      mahnung('a', 's-sonja', 'm-sonja', '2027-01-05', 'brief', '2027-01-06T10:00:00Z'),
      mahnung('b', 's-sonja', 'm-sonja', '2027-07-01', 'email'),
      mahnung('c', 's-sonja', 'm-sonja', '2027-03-20', 'brief'),
    ];
    const f = mahnliste(posten(SOLL, ZAHLUNGEN, NAMEN, '2027-07-15'), m, ENDE, '2027-07-15')[0];
    expect(f.posten[0].gemahntAm).toBe('2027-03-20');
    expect(f.letzte?.gemahnt_am).toBe('2027-07-01');
    expect(f.ausschlussAb).toBe('2027-06-02');
  });
  it('Teilzahlung mit Mahnung: Rest bleibt Rückstand, Ausschluss möglich', () => {
    const m = [mahnung('k', 's-kruemel', 'm-kruemel', '2027-04-01', 'brief')];
    const k = mahnliste(posten(SOLL, ZAHLUNGEN, NAMEN, '2027-09-02'), m, ENDE, '2027-09-02').find(f => f.mitgliedId === 'm-kruemel');
    expect(k).toMatchObject({ offen: 6000, ausschlussMoeglich: true, ausschlussAb: '2027-09-02' });
  });
  it('Kennzahlen', () => {
    expect(mahnzahlen(liste())).toEqual({ offen: 10800, mitglieder: 4, ungemahnt: 2, ausschluss: 1 });
  });
});

describe('pruefeMahnung', () => {
  const ben = () => liste()[2].posten;
  const gut = { gemahnt_am: HEUTE, frist_bis: '2027-06-29', form: 'brief' };
  it('gültig', () => expect(pruefeMahnung(gut, ben(), HEUTE)).toEqual({}));
  it('Datum, Frist, Form, Auswahl', () => {
    expect(pruefeMahnung({ ...gut, gemahnt_am: '2027-05-28' }, ben(), HEUTE)).toEqual({ gemahnt_am: 'zuFrueh' });
    expect(pruefeMahnung({ ...gut, gemahnt_am: '2027-06-16' }, ben(), HEUTE)).toEqual({ gemahnt_am: 'zukunft' });
    expect(pruefeMahnung({ ...gut, gemahnt_am: '' }, ben(), HEUTE)).toEqual({ gemahnt_am: 'fehlt' });
    expect(pruefeMahnung({ ...gut, gemahnt_am: '15.06.2027' }, ben(), HEUTE)).toEqual({ gemahnt_am: 'format' });
    expect(pruefeMahnung({ ...gut, frist_bis: HEUTE }, ben(), HEUTE)).toEqual({ frist_bis: 'vorMahnung' });
    expect(pruefeMahnung({ ...gut, frist_bis: '' }, ben(), HEUTE)).toEqual({ frist_bis: 'fehlt' });
    expect(pruefeMahnung({ ...gut, frist_bis: 'bald' }, ben(), HEUTE)).toEqual({ frist_bis: 'format' });
    expect(pruefeMahnung({ ...gut, form: 'fax' }, ben(), HEUTE)).toEqual({ form: 'fehlt' });
    expect(pruefeMahnung(gut, [], HEUTE)).toEqual({ posten: 'fehlt' });
  });
  it('Frist und IBAN', () => {
    expect(fristVorschlag('2027-03-20')).toBe('2027-04-03');
    expect(fristVorschlag('2027-12-25')).toBe('2028-01-08');
    expect(ibanAnzeige('DE02120300000000202051')).toBe('DE02 1203 0000 0000 2020 51');
  });
});

describe('Datenbank', () => {
  it('laden: Zahlungsdaten und Mahnungen, je Mitglied; Fehler und abgeschnitten → null', async () => {
    const c = client({ sollstellungen: { data: [SOLL[0]] }, zahlungen: { data: [] }, mahnungen: { data: [MAHNUNGEN[0]] } });
    expect(await ladeMahndaten(c)).toEqual({ sollstellungen: [SOLL[0]], zahlungen: [], mahnungen: [MAHNUNGEN[0]] });
    const m = client({ sollstellungen: { data: [] }, zahlungen: { data: [] }, mahnungen: { data: null } });
    expect(await ladeMahndaten(m, 'm-sonja')).toEqual({ sollstellungen: [], zahlungen: [], mahnungen: [] });
    expect(m.aufrufe.filter(a => a[0] === 'eq')).toHaveLength(3);
    expect(await ladeMahndaten(client({ sollstellungen: { data: [] }, zahlungen: { data: [] }, mahnungen: { error: { code: '42501' } } }))).toBeNull();
    expect(await ladeMahndaten(client({ sollstellungen: { data: [] }, zahlungen: { data: [] }, mahnungen: { data: [], count: 1001 } }))).toBeNull();
    expect(await ladeMahndaten(client({ sollstellungen: { error: { code: 'x' } }, zahlungen: { data: [] }, mahnungen: { data: [] } }))).toBeNull();
  });
  it('eintragen: ein Schreiben über mehrere Beitragsjahre in einem Aufruf', async () => {
    const c = client({ mahnungen: {} });
    expect(await mahnungEintragen(c, { sollstellungen: ['s1', 's2'], gemahnt_am: HEUTE, form: 'email', frist_bis: '2027-06-29' }, 'w1')).toBe(true);
    expect(c.aufrufe).toContainEqual(['insert', [
      { schreiben_id: 'w1', sollstellung_id: 's1', gemahnt_am: HEUTE, form: 'email', frist_bis: '2027-06-29' },
      { schreiben_id: 'w1', sollstellung_id: 's2', gemahnt_am: HEUTE, form: 'email', frist_bis: '2027-06-29' },
    ]]);
    expect(await mahnungEintragen(client({}), { sollstellungen: [], gemahnt_am: HEUTE, form: 'brief', frist_bis: '2027-06-29' })).toEqual({ fehler: 'pruefung' });
    expect(await mahnungEintragen(client({ mahnungen: { error: { code: '23514' } } }), { sollstellungen: ['s1'], gemahnt_am: HEUTE, form: 'brief', frist_bis: '2027-06-29' })).toEqual({ fehler: 'pruefung' });
    const neu = client({ mahnungen: {} });
    await mahnungEintragen(neu, { sollstellungen: ['s1'], gemahnt_am: HEUTE, form: 'brief', frist_bis: '2027-06-29' });
    expect(neu.aufrufe.find(a => a[0] === 'insert')?.[1][0].schreiben_id).toMatch(/^[0-9a-f-]{36}$/);
  });
  it('stornieren: Grund Pflicht', async () => {
    expect(await mahnungStornieren(client({ mahnungen: { data: [{ id: 'h1' }] } }), 'h1', 'falsches Datum')).toBe(true);
    expect(await mahnungStornieren(client({ mahnungen: { data: [] } }), 'h1', 'x')).toEqual({ fehler: 'recht' });
    expect(await mahnungStornieren(client({ mahnungen: { error: { code: '42501' } } }), 'h1', 'x')).toEqual({ fehler: 'recht' });
    expect(await mahnungStornieren(client({}), 'h1', ' ')).toEqual({ fehler: 'pruefung' });
  });
  it('Schreiben als Ganzes stornieren; Zeilen in fester Reihenfolge', async () => {
    const c = client({ mahnungen: { data: [{ id: 'h1' }, { id: 'h2' }] } });
    expect(await schreibenStornieren(c, 'w1', 'falsches Datum')).toBe(true);
    expect(c.aufrufe).toContainEqual(['eq', 'schreiben_id', 'w1']);
    expect(c.aufrufe).toContainEqual(['is', 'storniert_am', null]);
    expect(await schreibenStornieren(client({ mahnungen: { data: [] } }), 'w1', 'x')).toEqual({ fehler: 'recht' });
    expect(await schreibenStornieren(client({ mahnungen: { error: { code: '42501' } } }), 'w1', 'x')).toEqual({ fehler: 'recht' });
    expect(await schreibenStornieren(client({}), 'w1', '')).toEqual({ fehler: 'pruefung' });
    const e = client({ mahnungen: {} });
    await mahnungEintragen(e, { sollstellungen: ['s9', 's1'], gemahnt_am: HEUTE, form: 'brief', frist_bis: '2027-06-29' }, 'w2');
    expect(e.aufrufe.find(a => a[0] === 'insert')?.[1].map((/** @type {any} */ z) => z.sollstellung_id)).toEqual(['s1', 's9']);
  });
  it('Bankverbindung des Vereins', async () => {
    expect(await ladeBankverbindung(client({ verein_intern: { data: { iban: 'DE02120300000000202051', kontoinhaber: null, kreditinstitut: null } } }))).toMatchObject({ iban: 'DE02120300000000202051' });
    expect(await ladeBankverbindung(client({ verein_intern: { data: null } }))).toEqual({ iban: null, kontoinhaber: null, kreditinstitut: null });
    expect(await ladeBankverbindung(client({ verein_intern: { error: { code: '42501' } } }))).toBeNull();
  });
});
