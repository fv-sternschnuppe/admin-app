import { describe, expect, it } from 'vitest';
import {
  ablauf, absenderAdresse, absenderHash, adressteil, antrag, cors, eingabe, heuteBerlin, istJson, MAX_BEITRAG, MAX_LAENGE, pruefen,
  ibanOk, schutzAusgeloest, STANDARD_URSPRUENGE, STATUS, ursprungsliste,
} from '../../supabase/functions/beitreten/regeln.js';
import { formular, pruefe } from '../../js/daten/mitglieder.js';

/** Gültiger Antrag (fiktiv, AGENTS.md) */
const SONJA = Object.freeze({
  art: 'natuerlich', vorname: 'Sonja', nachname: 'Sonnenschein', strasse: 'Sonnenallee 1', plz: '27793', ort: 'Wildeshausen',
  email: 'sonja.sonnenschein@example.org', telefon: '', volljaehrig: true, satzung: true, datenschutz: true, beitrag: 2400, website: '', dauer: 42,
  kontoinhaber: 'Sonja Sonnenschein', iban: 'DE12 5001 0517 0648 4898 90', mandat: true, mandat_fassung: 1,
});
const KRUEMEL = Object.freeze({
  art: 'juristisch', organisation: 'Bäckerei Krümel GmbH', ansprechperson: 'Klara Krümel', strasse: 'Backstube 1', plz: '27793',
  ort: 'Wildeshausen', email: 'kruemel@example.org', telefon: '0000 123456', satzung: true, datenschutz: true, beitrag: 12000, website: '', dauer: 60,
  kontoinhaber: 'Bäckerei Krümel GmbH', iban: 'DE02120300000000202051', mandat: true, mandat_fassung: 1,
});

describe('eingabe', () => {
  it('genau die Felder des Formulars mit passenden Typen', () => {
    expect(eingabe(JSON.stringify(SONJA))).toEqual({ daten: SONJA });
    expect(eingabe(JSON.stringify(KRUEMEL))).toEqual({ daten: KRUEMEL });
  });
  it('lehnt anderes ab', () => {
    for (const text of ['', 'kein json', '[]', 'null', '"x"', JSON.stringify({ ...SONJA, status: 'aktiv' }),
      JSON.stringify({ ...SONJA, volljaehrig: 'ja' }), JSON.stringify({ ...SONJA, plz: 27793 }), JSON.stringify({ ...SONJA, dauer: -1 }),
      JSON.stringify({ ...SONJA, dauer: 1.5 }), JSON.stringify({ ...SONJA, dauer: 90000 }), JSON.stringify({ ...SONJA, antrag_form: 'papier' }), JSON.stringify({ ...SONJA, beitrag: '24' })]) {
      expect(eingabe(text)).toEqual({ fehler: 'ungueltig' });
    }
  });
  it('zu groß (Bytes, nicht Zeichen)', () => {
    expect(eingabe(JSON.stringify({ ...SONJA, ort: 'ä'.repeat(MAX_LAENGE / 2) }))).toEqual({ fehler: 'zu-gross' });
  });
});

describe('pruefen', () => {
  it('gültige Anträge', () => {
    expect(pruefen(SONJA)).toEqual([]);
    expect(pruefen(KRUEMEL)).toEqual([]);
  });
  it('Beitrag je Beitragsjahr: ganze Cent, 1 bis 10 000 € (Mindestbeitrag prüft die Datenbank)', () => {
    expect(pruefen({ ...SONJA, beitrag: 1 })).toEqual([]);
    expect(pruefen({ ...SONJA, beitrag: MAX_BEITRAG })).toEqual([]);
    for (const beitrag of [0, -1200, 2400.5, MAX_BEITRAG + 1, NaN, undefined]) {
      expect(pruefen(/** @type {any} */ ({ ...SONJA, beitrag }))).toEqual(['beitrag']);
    }
  });
  it('Pflichtfelder, Formate und Erklärungen', () => {
    expect(pruefen({ ...SONJA, vorname: ' ', plz: '2779', email: 'sonja@', telefon: 'abc', satzung: false, datenschutz: false }))
      .toEqual(['vorname', 'plz', 'email', 'telefon', 'satzung', 'datenschutz']);
    expect(pruefen({ ...SONJA, email: '' })).toEqual(['email']);
    expect(pruefen({ ...SONJA, nachname: 'x'.repeat(101), strasse: '', ort: 'y'.repeat(101) })).toEqual(['nachname', 'strasse', 'ort']);
    expect(pruefen({ ...KRUEMEL, organisation: '', ansprechperson: 'z'.repeat(201) })).toEqual(['organisation', 'ansprechperson']);
    expect(pruefen({ ...SONJA, art: /** @type {any} */ ('firma') })).toEqual(['art']);
  });
  it('online nur volljährig (Minderjährige auf Papier)', () => {
    expect(pruefen({ ...SONJA, volljaehrig: false })).toEqual(['volljaehrig']);
    expect(pruefen({ ...SONJA, volljaehrig: undefined })).toEqual(['volljaehrig']);
  });
  it('dieselben Formate wie beim erfassten Antrag (pruefe)', () => {
    for (const w of [{ plz: '1234' }, { email: 'a@b' }, { telefon: '+49 (0) 4431/123-45' }, { telefon: '12' }]) {
      const f = { ...formular(null, '2026-12-01'), vorname: 'Sonja', nachname: 'Sonnenschein', strasse: 'Sonnenallee 1', plz: '27793', ort: 'Wildeshausen', email: 'sonja@example.org', ...w };
      const feld = Object.keys(w)[0];
      expect(pruefen(/** @type {any} */ ({ ...SONJA, ...w })).includes(feld)).toBe(feld in pruefe(f, 'antrag'));
    }
  });
});

describe('Schutz', () => {
  it('verstecktes Feld oder zu schnell', () => {
    expect(schutzAusgeloest(SONJA)).toBe(false);
    expect(schutzAusgeloest({ ...SONJA, website: 'https://spam.example' })).toBe(true);
    expect(schutzAusgeloest({ ...SONJA, dauer: 4 })).toBe(true);
    expect(schutzAusgeloest({ ...SONJA, dauer: undefined })).toBe(true);
  });
  it('Schutzfelder gehen nicht an die Datenbank', () => {
    expect(antrag(SONJA)).not.toHaveProperty('website');
    expect(antrag(SONJA)).not.toHaveProperty('dauer');
    expect(antrag(SONJA)).toHaveProperty('email', SONJA.email);
  });
});

describe('Absender', () => {
  it('Stelle in X-Forwarded-For', () => {
    expect(absenderAdresse('203.0.113.7, 10.0.0.1, 10.0.0.2')).toBe('203.0.113.7');
    expect(absenderAdresse('203.0.113.7, 10.0.0.1, 10.0.0.2', 1)).toBe('10.0.0.2');
    expect(absenderAdresse('203.0.113.7, 10.0.0.1, 10.0.0.2', 3)).toBe('203.0.113.7');
    expect(absenderAdresse('203.0.113.7', 2)).toBeNull();
    expect(absenderAdresse(null)).toBeNull();
    expect(absenderAdresse(' , ')).toBeNull();
  });
  it('IPv4 ganz, IPv6 als /64', () => {
    expect(adressteil('203.0.113.7')).toBe('203.0.113.7');
    expect(adressteil('2001:db8:1:2:3:4:5:6')).toBe('2001:db8:1:2::/64');
    expect(adressteil('2001:0db8:0001:0002::1')).toBe('2001:db8:1:2::/64');
    expect(adressteil('[2001:db8::1]')).toBe('2001:db8:0:0::/64');
    expect(adressteil('fe80::1%eth0')).toBe('fe80:0:0:0::/64');
    expect(adressteil('::')).toBe('0:0:0:0::/64');
    for (const x of ['unbekannt', '1::2::3', '1:2:3', '1:2:3:4:5:6:7:8:9', '1:2:3:4:5:6:7::8', '12345::1', '1:2::3:']) expect(adressteil(x)).toBeNull();
  });
  it('Hash statt Adresse, täglich anderes Salz', async () => {
    const a = await absenderHash('203.0.113.7', '2026-12-01', 'salz');
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(a).not.toContain('203');
    expect(await absenderHash('203.0.113.7', '2026-12-01', 'salz')).toBe(a);
    expect(await absenderHash('203.0.113.7', '2026-12-02', 'salz')).not.toBe(a);
    expect(await absenderHash('203.0.113.8', '2026-12-01', 'salz')).not.toBe(a);
    expect(await absenderHash('2001:db8:1:2::9', '2026-12-01', 'salz')).toBe(await absenderHash('2001:db8:1:2::1', '2026-12-01', 'salz'));
    expect(await absenderHash(null, '2026-12-01', 'salz')).toBe('unbekannt');
    expect(await absenderHash('kaputt', '2026-12-01', 'salz')).toBe('unbekannt');
  });
});

describe('ablauf', () => {
  /** @param {string} ergebnis */
  const dienste = ergebnis => {
    /** @type {(object | null)[]} */
    const aufrufe = [];
    return { aufrufe, anlegen: async (/** @type {object | null} */ e) => { aufrufe.push(e); return ergebnis; } };
  };
  it('gültig → angelegt (ohne Schutzfelder), 201', async () => {
    const d = dienste('eingegangen');
    expect(await ablauf(d, JSON.stringify(SONJA))).toEqual({ status: 201, inhalt: { ergebnis: 'eingegangen' } });
    expect(d.aufrufe).toEqual([antrag(SONJA)]);
  });
  it('Bot: gleiche Antwort, nichts angelegt, aber gezählt', async () => {
    const d = dienste('gezaehlt');
    expect(await ablauf(d, JSON.stringify({ ...SONJA, website: 'x' }))).toEqual({ status: 201, inhalt: { ergebnis: 'eingegangen' } });
    expect(d.aufrufe).toEqual([null]);
  });
  it('Prüfung: Feldnamen ohne Werte, gezählt', async () => {
    const d = dienste('gezaehlt');
    expect(await ablauf(d, JSON.stringify({ ...SONJA, plz: '1' }))).toEqual({ status: 400, inhalt: { fehler: 'pruefung', felder: ['plz'] } });
    expect(d.aufrufe).toEqual([null]);
  });
  it('ungültig: gezählt; zu groß: ohne Datenbank', async () => {
    const d = dienste('gezaehlt');
    expect(await ablauf(d, 'kein json')).toEqual({ status: 400, inhalt: { fehler: 'ungueltig' } });
    expect(d.aufrufe).toEqual([null]);
    const g = dienste('gezaehlt');
    expect((await ablauf(g, JSON.stringify({ ...SONJA, ort: 'x'.repeat(MAX_LAENGE) }))).status).toBe(413);
    expect(g.aufrufe).toEqual([]);
  });
  it('unter dem Mindestbeitrag (Datenbank) → eigener Code, gezählt', async () => {
    const d = dienste('beitrag-zu-niedrig');
    expect(await ablauf(d, JSON.stringify(SONJA))).toEqual({ status: 400, inhalt: { fehler: 'beitrag-zu-niedrig' } });
    expect(d.aufrufe).toEqual([antrag(SONJA)]);
  });
  it('Begrenzung erreicht → 429, in jedem Fall', async () => {
    for (const text of [JSON.stringify(SONJA), 'kein json', JSON.stringify({ ...SONJA, dauer: 1 }), JSON.stringify({ ...SONJA, plz: '1' })]) {
      expect(await ablauf(dienste('zu-viele'), text)).toEqual({ status: 429, inhalt: { fehler: 'zu-viele' } });
    }
  });
  it('unerwartetes Ergebnis der Datenbank → Fehler', async () => {
    await expect(ablauf(dienste('gezaehlt'), JSON.stringify(SONJA))).rejects.toThrow('unerwartetes Ergebnis');
  });
});

describe('Hilfen', () => {
  it('CORS nur für die App', () => {
    expect(cors('https://fv-sternschnuppe.github.io', STANDARD_URSPRUENGE)['Access-Control-Allow-Origin']).toBe('https://fv-sternschnuppe.github.io');
    expect(cors('https://boese.example', STANDARD_URSPRUENGE)).toEqual({ Vary: 'Origin' });
    expect(cors(null, STANDARD_URSPRUENGE)).toEqual({ Vary: 'Origin' });
    expect(ursprungsliste(' https://a.example ')).toEqual(['https://a.example']);
    expect(ursprungsliste(undefined)).toEqual(STANDARD_URSPRUENGE);
  });
  it('nur JSON', () => {
    expect(istJson('application/json')).toBe(true);
    expect(istJson('Application/JSON; charset=utf-8')).toBe(true);
    for (const x of ['application/x-www-form-urlencoded', 'text/plain', 'multipart/form-data', null]) expect(istJson(x)).toBe(false);
  });
  it('Status und Datum', () => {
    expect(STATUS['zu-viele']).toBe(429);
    expect(heuteBerlin(new Date('2026-12-31T23:30:00Z'))).toBe('2027-01-01');
  });
});

describe('Online-Mandat (ADR 0017)', () => {
  it('Pflicht: Kontoinhaber, IBAN, Erklärung, Fassung', () => {
    expect(pruefen(/** @type {any} */ ({ ...SONJA, kontoinhaber: '', iban: '', mandat: false, mandat_fassung: 2 }))).toEqual(['kontoinhaber', 'iban', 'mandat', 'mandat_fassung']);
    expect(pruefen(/** @type {any} */ ({ ...SONJA, kontoinhaber: 'x'.repeat(71) }))).toEqual(['kontoinhaber']);
    expect(pruefen(/** @type {any} */ ({ ...SONJA, kontoinhaber: 'Sonja\nX' }))).toEqual(['kontoinhaber']);
    const ohne = { ...SONJA };
    delete (/** @type {any} */ (ohne)).iban;
    expect(pruefen(/** @type {any} */ (ohne))).toEqual(['iban']);
  });
  it('IBAN: Prüfziffer, Länge, SEPA-Raum', () => {
    expect(ibanOk('DE12 5001 0517 0648 4898 90')).toBe(true);
    expect(ibanOk('de02120300000000202051')).toBe(true);
    expect(ibanOk('DE12500105170648489891')).toBe(false);
    expect(ibanOk('DE1250010517064848989')).toBe(false);
    expect(ibanOk('SA0380000000608010167519')).toBe(false);
    expect(ibanOk('')).toBe(false);
  });
  it('Felder mit falschem Typ werden abgelehnt', () => {
    expect(eingabe(JSON.stringify({ ...SONJA, mandat: 'ja' }))).toEqual({ fehler: 'ungueltig' });
    expect(eingabe(JSON.stringify({ ...SONJA, mandat_fassung: '1' }))).toEqual({ fehler: 'ungueltig' });
  });
});
