import { describe, expect, it } from 'vitest';
import {
  barkasseGedeckt, buchungsnummer, geschaeftsjahr, kategoriePasst, kontostand, seite, stornoHindernis, storniert, summen,
} from '../../js/regeln/kasse.js';
import {
  buchen, kategorieAendern, kategorieAnlegen, kategorieLoeschen, kontoEinrichten, kontoSpeichern, ladeKasse, passendeKategorien, pruefeBuchung, stornieren, umbuchen,
} from '../../js/daten/kasse.js';

/** @param {Partial<import('../../js/regeln/kasse.js').BuchungKurz>} x */
const b = x => /** @type {import('../../js/regeln/kasse.js').BuchungKurz} */ ({
  id: 'b', datum: '2027-02-01', konto_id: 'giro', betrag: 100, art: 'einnahme', kategorie_id: 'spenden', umbuchung_id: null, storno_von: null, zahlung_id: null, ...x,
});
const GIRO = { id: 'giro', anfangsbestand: 102000 };
const BAR = { id: 'bar', anfangsbestand: 4110 };

describe('Geschäftsjahr und Nummer (Satzung § 1 Abs. 4)', () => {
  it('Kalenderjahr', () => {
    expect(geschaeftsjahr('2027-12-31')).toBe(2027);
    expect(geschaeftsjahr('2028-01-01')).toBe(2028);
  });
  it('Nummer je Jahr', () => {
    expect(buchungsnummer(2027, 14)).toBe('2027-0014');
    expect(buchungsnummer(2027, 12345)).toBe('2027-12345');
  });
});

describe('Kontostand und Summen', () => {
  const liste = [
    b({ id: '1', datum: '2027-02-09', betrag: -21400, art: 'ausgabe', kategorie_id: 'kita' }),
    b({ id: '2', datum: '2027-02-06', konto_id: 'bar', betrag: 6350, kategorie_id: 'verkauf' }),
    b({ id: '3', datum: '2027-02-06', konto_id: 'bar', betrag: -1840, art: 'ausgabe', kategorie_id: 'einkauf' }),
    b({ id: '4', datum: '2027-02-10', konto_id: 'bar', betrag: -6000, art: 'umbuchung', kategorie_id: null, umbuchung_id: 'u' }),
    b({ id: '5', datum: '2027-02-10', betrag: 6000, art: 'umbuchung', kategorie_id: null, umbuchung_id: 'u' }),
    b({ id: '6', datum: '2027-02-11', betrag: 21400, art: 'storno', kategorie_id: 'kita', storno_von: '1' }),
    b({ id: '7', datum: '2027-02-03', betrag: 15000, kategorie_id: 'spenden' }),
  ];
  it('Kontostand am Ende eines Tages', () => {
    expect(kontostand(GIRO, liste, '2027-02-09')).toBe(102000 + 15000 - 21400);
    expect(kontostand(GIRO, liste, '2027-02-11')).toBe(102000 + 15000 + 6000);
    expect(kontostand(BAR, liste, '2027-02-10')).toBe(4110 + 6350 - 1840 - 6000);
  });
  it('Seite: Storno zählt zur stornierten Buchung, Umbuchung zu keiner', () => {
    expect(seite(liste[5])).toBe('ausgabe');
    expect(seite(b({ art: 'storno', betrag: -100, storno_von: 'x' }))).toBe('einnahme');
    expect(seite(liste[3])).toBeNull();
    expect(seite(b({ art: 'storno', betrag: 100, umbuchung_id: 'u', kategorie_id: null }))).toBeNull();
    // Rücklastschrift mindert die Beitragseinnahmen (netto)
    expect(seite(b({ art: 'ausgabe', betrag: -1400, lastschrift_id: 'l' }))).toBe('einnahme');
    const bereiche = new Map(/** @type {[string, import('../../js/regeln/kasse.js').Bereich][]} */ ([['beitraege', 'ideell']]));
    const s = summen([b({ betrag: 14400, kategorie_id: 'beitraege' }), b({ art: 'ausgabe', betrag: -1400, kategorie_id: 'beitraege', lastschrift_id: 'l' })], bereiche);
    expect(s.jeKategorie.get('beitraege')).toEqual({ einnahmen: 13000, ausgaben: 0 });
  });
  it('Summen ohne Umbuchungen, Storno mindert die Ausgaben', () => {
    const bereiche = new Map(/** @type {[string, import('../../js/regeln/kasse.js').Bereich][]} */ ([['kita', 'ideell'], ['spenden', 'ideell'], ['verkauf', 'wirtschaftlich'], ['einkauf', 'wirtschaftlich']]));
    const s = summen(liste, bereiche);
    expect(s.einnahmen).toBe(6350 + 15000);
    expect(s.ausgaben).toBe(1840);
    expect(s.ergebnis).toBe(6350 + 15000 - 1840);
    expect(s.jeBereich.wirtschaftlich).toEqual({ einnahmen: 6350, ausgaben: 1840 });
    expect(s.jeBereich.ideell).toEqual({ einnahmen: 15000, ausgaben: 0 });
    expect(s.jeKategorie.get('kita')).toEqual({ einnahmen: 0, ausgaben: 0 });
    const ohne = summen([b({ kategorie_id: 'unbekannt' })], bereiche);
    expect(ohne.einnahmen).toBe(100);
    expect(ohne.ohneBereich).toEqual({ einnahmen: 100, ausgaben: 0 });
    // Storno einer Vorjahresbuchung steht im neuen Jahr (negativ)
    const neuesJahr = summen([b({ art: 'storno', betrag: 21400, kategorie_id: 'kita', storno_von: 'alt' })], bereiche);
    expect(neuesJahr.ausgaben).toBe(-21400);
    expect(neuesJahr.jeKategorie.get('kita')).toEqual({ einnahmen: 0, ausgaben: -21400 });
  });
  it('Storno: nicht die Gegenbuchung, nicht doppelt, nicht aus einer Zahlung; Umbuchung als Ganzes', () => {
    expect(stornoHindernis(liste[0], liste)).toBe('storniert');
    expect(storniert(liste[0], liste)).toBe(true);
    expect(stornoHindernis(liste[5], liste)).toBe('gegenbuchung');
    expect(stornoHindernis(liste[6], liste)).toBeNull();
    expect(storniert(liste[6], liste)).toBe(false);
    // Buchung von 2026, storniert 2027 (spätere Stornos mitgeladen)
    const alt = b({ id: 'alt', datum: '2026-12-20', betrag: -500, art: 'ausgabe', kategorie_id: 'kita' });
    const spaeter = b({ id: 's', datum: '2027-01-10', betrag: 500, art: 'storno', kategorie_id: 'kita', storno_von: 'alt' });
    expect(stornoHindernis(alt, [alt, spaeter])).toBe('storniert');
    expect(kontostand(GIRO, [alt, spaeter], '2026-12-31')).toBe(102000 - 500);
    expect(stornoHindernis(b({ zahlung_id: 'z' }), [])).toBe('zahlung');
    expect(stornoHindernis(b({ art: 'ausgabe', betrag: -1, lastschrift_id: 'l' }), [])).toBe('ruecklastschrift');
    expect(stornoHindernis(liste[4], [...liste, b({ id: '8', art: 'storno', betrag: 6000, umbuchung_id: 'v', kategorie_id: null, storno_von: '4' })])).toBe('storniert');
    expect(stornoHindernis(liste[4], liste)).toBeNull();
  });
  it('Barkasse gedeckt, auch rückdatiert', () => {
    expect(barkasseGedeckt(BAR, liste, { datum: '2027-02-12', betrag: -2620 })).toBe(true);
    expect(barkasseGedeckt(BAR, liste, { datum: '2027-02-12', betrag: -2621 })).toBe(false);
    expect(barkasseGedeckt(BAR, liste, { datum: '2027-02-01', betrag: -4000 })).toBe(false); // später reicht es nicht mehr
    expect(barkasseGedeckt(BAR, liste, { datum: '2027-02-01', betrag: 50 })).toBe(true);
  });
});

/**
 * Nachgebildeter Client: jede Kette endet in der Antwort (je Tabelle bzw. Funktion).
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

const KONTEN = [{ id: 'giro', art: /** @type {const} */ ('giro'), bezeichnung: 'Girokonto', anfangsbestand: 0, stichtag: '2027-01-01', hinweis: null, eingerichtet_am: '2027-01-01T10:00:00Z' }];
const KATEGORIEN = [
  { id: 'kita', name: 'Anschaffungen für die Kita', bereich: /** @type {const} */ ('ideell'), richtung: /** @type {const} */ ('ausgabe'), schluessel: null, aktiv: true },
  { id: 'veranst', name: 'Veranstaltungen', bereich: /** @type {const} */ ('zweckbetrieb'), richtung: /** @type {const} */ ('beide'), schluessel: null, aktiv: true },
  { id: 'zinsen', name: 'Zinsen', bereich: /** @type {const} */ ('vermoegen'), richtung: /** @type {const} */ ('einnahme'), schluessel: null, aktiv: false },
];

describe('Daten der Kasse', () => {
  it('laden mit Kontoständen; abgeschnitten oder Fehler: null', async () => {
    const c = client({ konten: { data: KONTEN }, kategorien: { data: KATEGORIEN }, kontostaende: { data: [{ konto_id: 'giro', stand: '1234' }] }, buchungen: { data: [], count: 0 } });
    const d = await ladeKasse(c, 2027);
    expect(d?.staende.get('giro')).toBe(1234);
    expect(d?.spaetereStornos).toEqual([]);
    expect(d?.belege.size).toBe(0);
    const mit = await ladeKasse(client({ belege: { data: [{ buchung_id: 'b1', rueckzug_freigegeben_am: null }, { buchung_id: 'b1', rueckzug_freigegeben_am: '2027-03-01T10:00:00Z' }], count: 2 } }), 2027);
    expect(mit?.belege.get('b1')).toHaveLength(2);
    expect(c.aufrufe).toContainEqual(['buchungen', 'eq', 'jahr', 2027]);
    expect(c.aufrufe).toContainEqual(['buchungen', 'gt', 'jahr', 2027]);
    expect(c.aufrufe).toContainEqual(['belege', 'eq', 'buchungen.jahr', 2027]);
    expect(await ladeKasse(client({ buchungen: { data: [], count: 5 } }), 2027)).toBeNull();
    expect(await ladeKasse(client({ belege: { data: [], count: 3 } }), 2027)).toBeNull();
    expect(await ladeKasse(client({ belege: { error: { code: '42501' } } }), 2027)).toBeNull();
    expect(await ladeKasse(client({ konten: { error: { code: '42501' } } }), 2027)).toBeNull();
  });
  it('Buchung prüfen', () => {
    const f = { einnahme: false, datum: '2027-02-09', konto: 'giro', betrag: '214,00', kategorie: 'kita', gegenpartei: 'Spielzeugkiste', text: 'Bausteine' };
    const k = { heute: '2027-02-10', konten: KONTEN, kategorien: KATEGORIEN };
    expect(pruefeBuchung(f, k)).toEqual({});
    expect(pruefeBuchung({ ...f, einnahme: true }, k)).toEqual({ kategorie: 'richtung' });
    expect(pruefeBuchung({ ...f, kategorie: 'zinsen', einnahme: true }, k)).toEqual({ kategorie: 'richtung' });
    expect(pruefeBuchung({ ...f, kategorie: 'veranst', einnahme: true }, k)).toEqual({});
    expect(pruefeBuchung({ ...f, datum: '2027-02-11', betrag: '0', gegenpartei: ' ', text: 'x'.repeat(141), kategorie: '', konto: 'giro' }, k))
      .toEqual({ datum: 'zukunft', betrag: 'format', gegenpartei: 'fehlt', text: 'lang', kategorie: 'fehlt' });
    expect(pruefeBuchung({ ...f, datum: '2026-12-31' }, k)).toEqual({ datum: 'vorStichtag' });
    expect(pruefeBuchung({ ...f, datum: '9.2.2027', betrag: '', gegenpartei: 'a\u0007b', konto: 'x' }, k)).toEqual({ datum: 'format', betrag: 'fehlt', gegenpartei: 'format', konto: 'fehlt' });
    expect(pruefeBuchung({ ...f, datum: '' }, k)).toEqual({ datum: 'fehlt' });
    expect(passendeKategorien(KATEGORIEN, true).map(x => x.id)).toEqual(['veranst']);
    expect(passendeKategorien(KATEGORIEN, false).map(x => x.id)).toEqual(['kita', 'veranst']);
    // Mitgliedsbeiträge („beide“ für Rücklastschriften) nur bei Einnahmen anbieten (§ 4 Abs. 5)
    const beitraege = { id: 'mb', name: 'Mitgliedsbeiträge', bereich: /** @type {const} */ ('ideell'), richtung: /** @type {const} */ ('beide'), schluessel: 'mitgliedsbeitraege', aktiv: true };
    expect(passendeKategorien([beitraege], true).map(x => x.id)).toEqual(['mb']);
    expect(passendeKategorien([beitraege], false)).toEqual([]);
  });
  it('buchen, umbuchen, stornieren über Funktionen', async () => {
    const c = client({ buchen: { data: 'b1' }, umbuchen: { data: 'u1' }, buchung_stornieren: { error: { code: '23514' } } });
    expect(await buchen(c, { einnahme: false, datum: '2027-02-09', konto: 'giro', betrag: '214', kategorie: 'kita', gegenpartei: ' Spielzeugkiste ', text: 'Bausteine ' })).toEqual({ id: 'b1' });
    expect(c.aufrufe).toContainEqual(['rpc', 'buchen', { datum: '2027-02-09', konto: 'giro', betrag: -21400, kategorie: 'kita', gegenpartei: 'Spielzeugkiste', text: 'Bausteine', belege: [] }]);
    expect(await umbuchen(c, { von: 'bar', nach: 'giro', datum: '2027-02-10', betrag: 6000, text: ' ' })).toEqual({ id: 'u1' });
    expect(c.aufrufe).toContainEqual(['rpc', 'umbuchen', { von: 'bar', nach: 'giro', datum: '2027-02-10', betrag: 6000, text: null }]);
    expect(await stornieren(c, 'b1', ' vertippt ')).toEqual({ fehler: 'pruefung' });
    expect(c.aufrufe).toContainEqual(['rpc', 'buchung_stornieren', { buchung: 'b1', grund: 'vertippt', datum: null }]);
    await stornieren(c, 'b1', 'x', '2026-12-31');
    expect(c.aufrufe).toContainEqual(['rpc', 'buchung_stornieren', { buchung: 'b1', grund: 'x', datum: '2026-12-31' }]);
    expect(await stornieren({ from: () => null }, 'b1', 'x')).toEqual({ fehler: 'fehler' });
    expect(await buchen(client({ buchen: { data: 'b2' } }), { einnahme: true, datum: '2027-02-09', konto: 'giro', betrag: 'x', kategorie: 'k', gegenpartei: 'g', text: 't' })).toEqual({ id: 'b2' });
  });
  it('Kategorie passt (§ 4 Abs. 5: keine Ausgabe in Mitgliedsbeiträge von Hand)', () => {
    expect(kategoriePasst({ aktiv: true, richtung: 'beide', schluessel: 'mitgliedsbeitraege' }, true)).toBe(true);
    expect(kategoriePasst({ aktiv: true, richtung: 'beide', schluessel: 'mitgliedsbeitraege' }, false)).toBe(false);
    expect(kategoriePasst({ aktiv: true, richtung: 'beide', schluessel: null }, false)).toBe(true);
    expect(kategoriePasst({ aktiv: false, richtung: 'beide', schluessel: null }, false)).toBe(false);
  });
  it('Konto einrichten', async () => {
    const c = client({});
    expect(await kontoEinrichten(c, 'giro', { anfangsbestand: 102000, stichtag: '2027-01-01' })).toBe(true);
    expect(c.aufrufe).toContainEqual(['rpc', 'konto_einrichten', { konto: 'giro', anfangsbestand: 102000, stichtag: '2027-01-01' }]);
    expect(await kontoEinrichten(client({ konto_einrichten: { error: { code: '23514' } } }), 'giro', { anfangsbestand: 0, stichtag: '2027-01-01' })).toEqual({ fehler: 'pruefung' });
    expect(await kontoEinrichten({ from: () => null }, 'giro', { anfangsbestand: 0, stichtag: '2027-01-01' })).toEqual({ fehler: 'fehler' });
  });
  it('Konten und Kategorien pflegen', async () => {
    expect(await kontoSpeichern(client({ konten: { data: [{ id: 'giro' }] } }), 'giro', { anfangsbestand: 1 })).toBe(true);
    expect(await kontoSpeichern(client({ konten: { data: [] } }), 'giro', { anfangsbestand: 1 })).toEqual({ fehler: 'recht' });
    expect(await kontoSpeichern(client({ konten: { error: { code: '23514' } } }), 'giro', { anfangsbestand: 1 })).toEqual({ fehler: 'pruefung' });
    const c = client({});
    expect(await kategorieAnlegen(c, { name: ' Flohmarkt ', bereich: 'wirtschaftlich', richtung: 'einnahme' })).toBe(true);
    expect(c.aufrufe).toContainEqual(['kategorien', 'insert', { name: 'Flohmarkt', bereich: 'wirtschaftlich', richtung: 'einnahme' }]);
    const a = client({ kategorien: { data: [{ id: 'k' }] } });
    expect(await kategorieAendern(a, 'k', { name: ' Neu ' })).toBe(true);
    expect(a.aufrufe).toContainEqual(['kategorien', 'update', { name: 'Neu' }]);
    expect(await kategorieAendern(client({ kategorien: { data: [] } }), 'k', { aktiv: false })).toEqual({ fehler: 'recht' });
    expect(await kategorieAendern(client({ kategorien: { error: { code: '23514' } } }), 'k', { aktiv: false })).toEqual({ fehler: 'pruefung' });
    expect(await kategorieLoeschen(client({ kategorien: { data: [{ id: 'k' }] } }), 'k')).toBe(true);
    expect(await kategorieLoeschen(client({ kategorien: { error: { code: '23503' } } }), 'k')).toEqual({ fehler: 'pruefung' });
    expect(await kategorieLoeschen(client({ kategorien: { error: { code: '42501' } } }), 'k')).toEqual({ fehler: 'recht' });
    expect(await kategorieLoeschen(client({ kategorien: { data: [] } }), 'k')).toEqual({ fehler: 'recht' });
  });
});
