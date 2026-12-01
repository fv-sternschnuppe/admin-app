import { describe, expect, it } from 'vitest';
import {
  ausschlussreif, beitragErheben, beitragsjahr, beitragZulaessig, einzugAm, faelligAm, MINDESTBEITRAG_SATZUNG, mindestbeitragAm,
  ausschlussMoeglichAb, beitragsstand, mahnbarAb, monateImRueckstand, plusMonate, sollbetrag,
} from '../../js/regeln/beitrag.js';

describe('Beitragsjahr: zwölf Monate ab dem Beitrittsmonat (§ 5, Konzept 2.2)', () => {
  it('wirksam im März 2027 → März 2027 – Februar 2028', () => {
    expect(beitragsjahr('2027-03-20', '2027-03-20')).toEqual({ nr: 1, beginn: '2027-03-01', ende: '2028-02-29' });
    expect(beitragsjahr('2027-03-20', '2028-02-29')).toEqual({ nr: 1, beginn: '2027-03-01', ende: '2028-02-29' });
    expect(beitragsjahr('2027-03-20', '2028-03-01')).toEqual({ nr: 2, beginn: '2028-03-01', ende: '2029-02-28' });
  });
  it('Januar → Kalenderjahr; Dezember über den Jahreswechsel', () => {
    expect(beitragsjahr('2027-01-15', '2027-12-31')).toEqual({ nr: 1, beginn: '2027-01-01', ende: '2027-12-31' });
    expect(beitragsjahr('2026-12-01', '2027-11-30')).toEqual({ nr: 1, beginn: '2026-12-01', ende: '2027-11-30' });
    expect(beitragsjahr('2026-12-01', '2030-12-01')).toEqual({ nr: 5, beginn: '2030-12-01', ende: '2031-11-30' });
  });
  it('vor dem Beitrittsmonat kein Beitragsjahr', () => {
    expect(beitragsjahr('2027-03-20', '2027-02-28')).toBeNull();
  });
});

describe('Fälligkeit im Voraus (§ 5 Abs. 3)', () => {
  const jahr = { nr: 1, beginn: '2027-03-01', ende: '2028-02-29' };
  it('fällig zu Beginn des Beitragsjahres', () => expect(faelligAm(jahr)).toBe('2027-03-01'));
  it('Einzug im Beitrittsmonat = Fälligkeit', () => expect(einzugAm(jahr, 3)).toBe('2027-03-01'));
  it('verschobener Einzugsmonat innerhalb des Beitragsjahres (Stundung, Kap. 9 Nr. 18)', () => {
    expect(einzugAm(jahr, 9)).toBe('2027-09-01');
    expect(einzugAm(jahr, 1)).toBe('2028-01-01');
    expect(einzugAm(jahr, 2)).toBe('2028-02-01');
  });
  it('ungültiger Monat', () => {
    expect(() => einzugAm(jahr, 0)).toThrow(RangeError);
    expect(() => einzugAm(jahr, 13)).toThrow(RangeError);
    expect(() => einzugAm(jahr, 1.5)).toThrow(RangeError);
  });
});

describe('Mindestbeitrag (§ 5 Abs. 1–2)', () => {
  const beschluesse = [{ betrag: 1500, gueltigAb: '2028-01-01' }, { betrag: 1800, gueltigAb: '2030-01-01' }];
  it('ohne Beschluss 12,00 € laut Satzung', () => {
    expect(MINDESTBEITRAG_SATZUNG).toBe(1200);
    expect(mindestbeitragAm([], '2027-03-01')).toBe(1200);
  });
  it('maßgeblich zu Beginn des Beitragsjahres', () => {
    expect(mindestbeitragAm(beschluesse, '2027-12-01')).toBe(1200);
    expect(mindestbeitragAm(beschluesse, '2028-01-01')).toBe(1500);
    expect(mindestbeitragAm([...beschluesse].reverse(), '2031-03-01')).toBe(1800);
  });
  it('gewählter Beitrag: mindestens der Mindestbeitrag, ganze Cent', () => {
    expect(beitragZulaessig(1200, 1200)).toBe(true);
    expect(beitragZulaessig(5000, 1200)).toBe(true);
    expect(beitragZulaessig(1199, 1200)).toBe(false);
    expect(beitragZulaessig(1200.5, 1200)).toBe(false);
  });
});

describe('Sollbetrag mit Ermäßigung bzw. Erlass (§ 4 Abs. 9)', () => {
  it('ohne Nachlass: gewählter Beitrag, nie unter dem Mindestbeitrag', () => {
    expect(sollbetrag(2400, 1200)).toBe(2400);
    expect(sollbetrag(1000, 1200)).toBe(1200);
  });
  it('Erlass und Ermäßigung (auch unter dem Mindestbeitrag)', () => {
    expect(sollbetrag(2400, 1200, { art: 'erlass' })).toBe(0);
    expect(sollbetrag(2400, 1200, { art: 'ermaessigung', betrag: 600 })).toBe(600);
    expect(sollbetrag(1200, 1200, { art: 'ermaessigung', betrag: 3000 })).toBe(1200);
    expect(() => sollbetrag(1200, 1200, { art: 'ermaessigung', betrag: -1 })).toThrow(RangeError);
  });
});

describe('Beitrag bis zum Ende der Mitgliedschaft (§ 5 Abs. 3, § 4 Abs. 3, 5; F25)', () => {
  const m = { wirksamAb: '2027-03-20', endeAm: null };
  it('Mitglied: Beitrag wird erhoben', () => {
    expect(beitragErheben(m, '2027-03-01')).toBe(true);
    expect(beitragErheben(m, '2028-03-01')).toBe(true);
  });
  it('nach einer Kündigung bis zu deren Ende weiter erhoben (kein Verzicht)', () => {
    expect(beitragErheben({ wirksamAb: '2026-12-10', endeAm: '2027-12-31' }, '2027-12-01')).toBe(true);
    expect(beitragErheben({ wirksamAb: '2026-12-10', endeAm: '2027-12-31' }, '2027-12-31')).toBe(true);
  });
  it('nach dem Ende und vor dem Beitritt nicht', () => {
    expect(beitragErheben({ ...m, endeAm: '2027-12-31' }, '2028-03-01')).toBe(false);
    expect(beitragErheben(m, '2027-02-01')).toBe(false);
  });
});

describe('Rückstand und Ausschlussreife (§ 4 Abs. 3)', () => {
  it('volle Monate im Rückstand', () => {
    expect(monateImRueckstand('2027-03-01', null, '2027-02-28')).toBe(0);
    expect(monateImRueckstand('2027-03-01', null, '2027-03-31')).toBe(0);
    expect(monateImRueckstand('2027-03-01', null, '2027-04-01')).toBe(1);
    expect(monateImRueckstand('2027-03-15', null, '2027-04-14')).toBe(0);
    expect(monateImRueckstand('2027-03-01', null, '2027-09-02')).toBe(6);
    expect(monateImRueckstand('2027-03-01', '2027-03-01', '2027-12-01')).toBe(0);
    expect(monateImRueckstand('2027-03-01', '2027-05-10', '2027-12-01')).toBe(2);
    expect(monateImRueckstand('2027-03-01', '2027-12-05', '2027-06-01')).toBe(3);
    // Monatsende wie plusMonate
    expect(monateImRueckstand('2027-01-31', null, '2027-02-28')).toBe(1);
    expect(monateImRueckstand('2027-01-31', null, '2027-02-27')).toBe(0);
  });
  it('trotz Mahnung länger als ein halbes Jahr', () => {
    const b = { faellig: '2027-03-01', bezahltAm: null, gemahntAm: '2027-05-01' };
    expect(ausschlussreif(b, '2027-09-01')).toBe(false);
    expect(ausschlussreif(b, '2027-09-02')).toBe(true);
  });
  it('ohne Mahnung, bezahlt oder Mahnung vor der Fälligkeit: nicht', () => {
    expect(ausschlussreif({ faellig: '2027-03-01', bezahltAm: null, gemahntAm: null }, '2028-01-01')).toBe(false);
    expect(ausschlussreif({ faellig: '2027-03-01', bezahltAm: '2027-10-01', gemahntAm: '2027-05-01' }, '2028-01-01')).toBe(false);
    expect(ausschlussreif({ faellig: '2027-03-01', bezahltAm: null, gemahntAm: '2027-02-01' }, '2028-01-01')).toBe(false);
    expect(ausschlussreif({ faellig: '2027-03-01', bezahltAm: null, gemahntAm: '2028-02-01' }, '2028-01-01')).toBe(false);
    expect(ausschlussreif({ faellig: '2027-03-01', bezahltAm: '2028-02-01', gemahntAm: '2027-05-01' }, '2028-01-01')).toBe(true);
  });
  it('Fälligkeit am 31.08.: ausschlussreif ab dem 01.03. (Schaltjahr und sonst)', () => {
    expect(ausschlussreif({ faellig: '2027-08-31', bezahltAm: null, gemahntAm: '2027-10-01' }, '2028-02-29')).toBe(false);
    expect(ausschlussreif({ faellig: '2027-08-31', bezahltAm: null, gemahntAm: '2027-10-01' }, '2028-03-01')).toBe(true);
    expect(ausschlussreif({ faellig: '2026-08-31', bezahltAm: null, gemahntAm: '2026-10-01' }, '2027-02-28')).toBe(false);
    expect(ausschlussreif({ faellig: '2026-08-31', bezahltAm: null, gemahntAm: '2026-10-01' }, '2027-03-01')).toBe(true);
  });
  it('Monate addieren mit Monatsende', () => {
    expect(plusMonate('2027-08-31', 6)).toBe('2028-02-29');
    expect(plusMonate('2027-03-01', 6)).toBe('2027-09-01');
    expect(plusMonate('2027-12-15', 1)).toBe('2028-01-15');
  });
});

describe('beitragsstand (Mockup B3, ADR 0015)', () => {
  it('erlassen, bezahlt', () => {
    expect(beitragsstand({ soll: 0, bezahlt: 0, einzugAm: '2026-11-01' }, '2027-03-15')).toEqual({ stand: 'erlassen', offen: 0, rueckstand: false, monate: 0 });
    expect(beitragsstand({ soll: 2400, bezahlt: 2400, einzugAm: '2026-11-01' }, '2027-03-15')).toEqual({ stand: 'bezahlt', offen: 0, rueckstand: false, monate: 0 });
  });
  it('offen bis zum Einzug (Stundung, F23), danach Rückstand mit vollen Monaten (F26)', () => {
    expect(beitragsstand({ soll: 12000, bezahlt: 0, einzugAm: '2027-03-01' }, '2027-02-28')).toEqual({ stand: 'offen', offen: 12000, rueckstand: false, monate: 0 });
    expect(beitragsstand({ soll: 12000, bezahlt: 0, einzugAm: '2027-03-01' }, '2027-03-01')).toEqual({ stand: 'rueckstand', offen: 12000, rueckstand: true, monate: 0 });
    expect(beitragsstand({ soll: 1200, bezahlt: 0, einzugAm: '2026-11-01' }, '2027-03-15')).toEqual({ stand: 'rueckstand', offen: 1200, rueckstand: true, monate: 4 });
    expect(beitragsstand({ soll: 2400, bezahlt: 0, einzugAm: '2026-12-01' }, '2027-03-15').monate).toBe(3);
  });
  it('teilweise bezahlt – vor und nach dem Einzug', () => {
    expect(beitragsstand({ soll: 12000, bezahlt: 6000, einzugAm: '2027-03-01' }, '2027-03-15')).toEqual({ stand: 'teilweise', offen: 6000, rueckstand: true, monate: 0 });
    expect(beitragsstand({ soll: 12000, bezahlt: 6000, einzugAm: '2027-04-01' }, '2027-03-15')).toEqual({ stand: 'teilweise', offen: 6000, rueckstand: false, monate: 0 });
  });
  it('Teilzahlung mit vollen Rückstandsmonaten; über den 29. Februar', () => {
    expect(beitragsstand({ soll: 2400, bezahlt: 1200, einzugAm: '2026-11-01' }, '2027-03-15')).toEqual({ stand: 'teilweise', offen: 1200, rueckstand: true, monate: 4 });
    expect(beitragsstand({ soll: 1200, bezahlt: 0, einzugAm: '2027-08-31' }, '2028-02-28').monate).toBe(5);
    expect(beitragsstand({ soll: 1200, bezahlt: 0, einzugAm: '2027-08-31' }, '2028-02-29').monate).toBe(6);
  });
  it('mehr als Soll (nur Altfälle) zählt als bezahlt', () => {
    expect(beitragsstand({ soll: 1200, bezahlt: 1500, einzugAm: '2026-11-01' }, '2027-03-15').stand).toBe('bezahlt');
  });
});

describe('Mahnung (Mockup B4, ADR 0016)', () => {
  it('mahnbar frühestens vier Wochen nach dem Einzug', () => {
    expect(mahnbarAb('2026-11-01')).toBe('2026-11-29');
    expect(mahnbarAb('2027-02-01')).toBe('2027-03-01');
    expect(mahnbarAb('2027-12-15')).toBe('2028-01-12');
  });
  it('Ausschluss möglich ab: Tag nach sechs Monaten ab Einzug, frühestens am Tag der Mahnung', () => {
    expect(ausschlussMoeglichAb('2026-12-01', '2027-03-20')).toBe('2027-06-02');
    expect(ausschlussMoeglichAb('2026-12-01', '2027-07-10')).toBe('2027-07-10');
    expect(ausschlussMoeglichAb('2026-12-01', null)).toBeNull();
    expect(ausschlussMoeglichAb('2026-12-01', '2026-11-30')).toBeNull();
    expect(ausschlussMoeglichAb('2027-08-31', '2027-10-01')).toBe('2028-03-01');
  });
  it('passt zu ausschlussreif: am Tag davor nicht, ab dem Tag schon', () => {
    for (const [einzug, gemahnt] of [['2026-12-01', '2027-03-20'], ['2026-12-01', '2027-07-10'], ['2027-08-31', '2027-10-01']]) {
      const ab = /** @type {string} */ (ausschlussMoeglichAb(einzug, gemahnt));
      const davor = new Date(`${ab}T00:00:00Z`); davor.setUTCDate(davor.getUTCDate() - 1);
      expect(ausschlussreif({ faellig: einzug, bezahltAm: null, gemahntAm: gemahnt }, ab)).toBe(true);
      expect(ausschlussreif({ faellig: einzug, bezahltAm: null, gemahntAm: gemahnt }, davor.toISOString().slice(0, 10))).toBe(false);
    }
  });
});
