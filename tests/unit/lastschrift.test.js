import { describe, expect, it } from 'vitest';
import {
  bankarbeitstag, einzugMoeglich, ersterEinzug, lastschriftHindernisse, laufTermin, mandatErloschen, naechsterBankarbeitstag, naechsterEinzug, ostersonntag, vorabBis, vorabinformiert,
  vorigerBankarbeitstag,
} from '../../js/regeln/lastschrift.js';

describe('ersterEinzug (Satzung § 5 Abs. 3, F23)', () => {
  it('zu Beginn des Beitragsjahres, wenn die Aushändigung mindestens 14 Tage vorher war', () => {
    expect(ersterEinzug('2027-01-01', '2026-12-15')).toBe('2027-01-01');
    expect(ersterEinzug('2027-01-01', '2026-12-18')).toBe('2027-01-01');
  });
  it('sonst am ersten Monatsersten mindestens 14 Tage nach der Aushändigung (Mockup B5, S14)', () => {
    expect(ersterEinzug('2026-12-01', '2026-12-15')).toBe('2027-01-01');
    expect(ersterEinzug('2026-12-01', '2026-12-19')).toBe('2027-02-01');
    expect(ersterEinzug('2027-01-01', '2026-12-19')).toBe('2027-02-01');
  });
  it('genau 14 Tage reichen; Aushändigung am Ersten des Beitrittsmonats', () => {
    expect(ersterEinzug('2027-02-01', '2027-02-15')).toBe('2027-03-01');
    expect(ersterEinzug('2027-02-01', '2027-02-16')).toBe('2027-04-01');
    expect(ersterEinzug('2027-03-01', '2027-03-01')).toBe('2027-04-01');
  });
  it('Schaltjahr und Monatsende', () => {
    expect(ersterEinzug('2028-02-01', '2028-02-15')).toBe('2028-03-01');
    expect(ersterEinzug('2028-02-01', '2028-02-16')).toBe('2028-03-01');
    expect(ersterEinzug('2028-02-01', '2028-02-17')).toBe('2028-04-01');
    expect(ersterEinzug('2027-01-01', '2027-01-31')).toBe('2027-03-01');
  });
});

describe('vorabinformiert (SEPA, 14 Tage)', () => {
  const vorab = { betrag: 2400, einzugsmonat: 3, mitgeteiltAm: '2027-02-15' };
  it('gleicher Betrag und Monat, rechtzeitig mitgeteilt', () => {
    expect(vorabinformiert(vorab, { betrag: 2400, einzugAm: '2027-03-01' })).toBe(true);
    expect(vorabinformiert({ ...vorab, mitgeteiltAm: '2026-03-01' }, { betrag: 2400, einzugAm: '2028-03-01' })).toBe(true);
  });
  it('zu spät, anderer Betrag oder Monat, keine Vorabinformation', () => {
    expect(vorabinformiert({ ...vorab, mitgeteiltAm: '2027-02-16' }, { betrag: 2400, einzugAm: '2027-03-01' })).toBe(false);
    expect(vorabinformiert(vorab, { betrag: 1200, einzugAm: '2027-03-01' })).toBe(false);
    expect(vorabinformiert(vorab, { betrag: 2400, einzugAm: '2027-04-01' })).toBe(false);
    expect(vorabinformiert(null, { betrag: 2400, einzugAm: '2027-03-01' })).toBe(false);
  });
  it('Schaltjahr und Jahreswechsel', () => {
    expect(vorabinformiert({ betrag: 1200, einzugsmonat: 3, mitgeteiltAm: '2028-02-16' }, { betrag: 1200, einzugAm: '2028-03-01' })).toBe(true);
    expect(vorabinformiert({ betrag: 1200, einzugsmonat: 3, mitgeteiltAm: '2028-02-17' }, { betrag: 1200, einzugAm: '2028-03-01' })).toBe(false);
    expect(vorabinformiert({ betrag: 1200, einzugsmonat: 1, mitgeteiltAm: '2026-12-18' }, { betrag: 1200, einzugAm: '2027-01-01' })).toBe(true);
  });
});

describe('mandatErloschen (36 Monate ohne Einzug)', () => {
  it('ab dem Tag nach 36 Monaten seit letztem Einzug bzw. Gültigkeit', () => {
    expect(mandatErloschen({ gueltigAb: '2024-01-15', letzterEinzug: '2024-03-01' }, '2027-03-01')).toBe(false);
    expect(mandatErloschen({ gueltigAb: '2024-01-15', letzterEinzug: '2024-03-01' }, '2027-03-02')).toBe(true);
    expect(mandatErloschen({ gueltigAb: '2024-01-15', letzterEinzug: null }, '2027-01-16')).toBe(true);
    expect(mandatErloschen({ gueltigAb: null, letzterEinzug: null }, '2030-01-01')).toBe(false);
  });
  it('Monatsende und Schaltjahr', () => {
    expect(mandatErloschen({ gueltigAb: null, letzterEinzug: '2025-08-31' }, '2028-08-31')).toBe(false);
    expect(mandatErloschen({ gueltigAb: null, letzterEinzug: '2025-08-31' }, '2028-09-01')).toBe(true);
    expect(mandatErloschen({ gueltigAb: null, letzterEinzug: '2024-02-29' }, '2027-02-28')).toBe(false);
    expect(mandatErloschen({ gueltigAb: null, letzterEinzug: '2024-02-29' }, '2027-03-01')).toBe(true);
  });
});

describe('naechsterEinzug (Satzung § 5 Abs. 3, F23)', () => {
  it('im laufenden Beitragsjahr, wenn der Einzug noch kommt', () => {
    expect(naechsterEinzug('2026-03-01', 3, '2026-12-01')).toEqual({ beginn: '2027-03-01', einzugAm: '2027-03-01' });
    expect(naechsterEinzug('2025-11-01', 3, '2026-12-01')).toEqual({ beginn: '2026-11-01', einzugAm: '2027-03-01' });
  });
  it('heute ist Einzug: dieser; vor dem Eintritt: erstes Beitragsjahr', () => {
    expect(naechsterEinzug('2026-12-01', 12, '2026-12-01')).toEqual({ beginn: '2026-12-01', einzugAm: '2026-12-01' });
    expect(naechsterEinzug('2027-01-01', 1, '2026-12-01')).toEqual({ beginn: '2027-01-01', einzugAm: '2027-01-01' });
  });
  it('sonst im folgenden Beitragsjahr', () => {
    expect(naechsterEinzug('2025-11-01', 11, '2026-12-01')).toEqual({ beginn: '2027-11-01', einzugAm: '2027-11-01' });
  });
});

describe('Bankarbeitstage (TARGET2) und Termin des Laufs', () => {
  it('Ostersonntag', () => {
    expect(ostersonntag(2026)).toBe('2026-04-05');
    expect(ostersonntag(2027)).toBe('2027-03-28');
    expect(ostersonntag(2028)).toBe('2028-04-16');
  });
  it('Wochenende und Feiertage sind keine Bankarbeitstage', () => {
    expect(bankarbeitstag('2027-03-01')).toBe(true);
    expect(bankarbeitstag('2027-05-01')).toBe(false); // Samstag und 1. Mai
    expect(bankarbeitstag('2026-05-01')).toBe(false); // Freitag, 1. Mai
    expect(bankarbeitstag('2027-01-01')).toBe(false);
    expect(bankarbeitstag('2027-03-26')).toBe(false); // Karfreitag
    expect(bankarbeitstag('2027-03-29')).toBe(false); // Ostermontag
    expect(bankarbeitstag('2026-12-25')).toBe(false);
    expect(bankarbeitstag('2026-12-26')).toBe(false);
    expect(bankarbeitstag('2026-10-03')).toBe(false); // Samstag
    expect(bankarbeitstag('2027-10-04')).toBe(true);
  });
  it('nächster und voriger Bankarbeitstag', () => {
    expect(naechsterBankarbeitstag('2027-01-01')).toBe('2027-01-04');
    expect(naechsterBankarbeitstag('2027-03-01')).toBe('2027-03-01');
    expect(vorigerBankarbeitstag('2027-03-01')).toBe('2027-02-26');
    expect(vorigerBankarbeitstag('2027-03-30')).toBe('2027-03-25');
  });
  it('Fälligkeit: erster Bankarbeitstag des Monats, sonst frühestens zwei Bankarbeitstage nach heute', () => {
    expect(laufTermin('2027-03', '2027-02-09')).toEqual({ faelligAm: '2027-03-01', einreichenBis: '2027-02-26' });
    expect(laufTermin('2027-01', '2026-12-01')).toEqual({ faelligAm: '2027-01-04', einreichenBis: '2026-12-31' });
    expect(laufTermin('2027-03', '2027-03-01')).toEqual({ faelligAm: '2027-03-03', einreichenBis: '2027-03-02' });
    expect(laufTermin('2027-03', '2027-02-26')).toEqual({ faelligAm: '2027-03-02', einreichenBis: '2027-03-01' });
  });
});

describe('lastschriftHindernisse', () => {
  const soll = { betrag: 2400, offen: 2400, einzugAm: '2027-03-01' };
  const mandat = { gueltigAb: '2026-03-01', letzterEinzug: null, iban: true };
  const vorab = { betrag: 2400, einzugsmonat: 3, mitgeteiltAm: '2026-02-01' };
  it('alles passt', () => expect(lastschriftHindernisse(soll, mandat, vorab, '2027-03-01', '2027-02-09')).toEqual([]));
  it('bezahlt, ohne Mandat, noch nicht gültig, verfallen, ohne IBAN', () => {
    expect(lastschriftHindernisse({ ...soll, offen: 0 }, mandat, vorab, '2027-03-01', '2027-02-09')).toEqual(['bezahlt']);
    expect(lastschriftHindernisse(soll, null, null, '2027-03-01', '2027-02-09')).toEqual(['kein-mandat']);
    expect(lastschriftHindernisse(soll, { ...mandat, gueltigAb: null }, vorab, '2027-03-01', '2027-02-09')).toEqual(['nicht-gueltig']);
    expect(lastschriftHindernisse(soll, { ...mandat, gueltigAb: '2023-01-01' }, vorab, '2027-03-01', '2027-02-09')).toEqual(['verfallen']);
    expect(lastschriftHindernisse(soll, { ...mandat, iban: false }, vorab, '2027-03-01', '2027-02-09')).toEqual(['keine-iban']);
  });
  it('Vorabinformation: anderer Betrag, anderer Monat, zu spät; 14 Tage genau reichen', () => {
    expect(lastschriftHindernisse(soll, mandat, { ...vorab, betrag: 1200 }, '2027-03-01', '2027-02-09')).toEqual(['vorab']);
    expect(lastschriftHindernisse(soll, mandat, { ...vorab, einzugsmonat: 4 }, '2027-03-01', '2027-02-09')).toEqual(['vorab']);
    expect(lastschriftHindernisse(soll, mandat, { ...vorab, mitgeteiltAm: '2027-02-16' }, '2027-03-01', '2027-02-16')).toEqual(['vorab']);
    expect(lastschriftHindernisse(soll, mandat, { ...vorab, mitgeteiltAm: '2027-02-15' }, '2027-03-01', '2027-02-15')).toEqual([]);
    expect(lastschriftHindernisse(soll, mandat, null, '2027-03-01', '2027-02-09')).toEqual(['vorab']);
  });
  it('Teilzahlung: Rest per Lastschrift, Vorabinformation über den vollen Betrag', () => {
    expect(lastschriftHindernisse({ ...soll, offen: 1000 }, mandat, vorab, '2027-03-01', '2027-02-09')).toEqual([]);
  });
  it('Frist der Vorabinformation', () => expect(vorabBis('2027-03-01')).toBe('2027-02-15'));
  it('Mandat noch nicht gültig oder bis zum Einzug verfallen', () => {
    expect(lastschriftHindernisse(soll, { ...mandat, gueltigAb: '2027-02-10' }, vorab, '2027-03-01', '2027-02-09')).toEqual(['nicht-gueltig']);
    // gültig ab 20.12.2023, ohne Einzug: am 20.12.2026 noch gültig, zum Einzug am 04.01.2027 verfallen
    const alt = { ...mandat, gueltigAb: '2023-12-20' };
    const jan = { ...soll, einzugAm: '2027-01-01' };
    expect(lastschriftHindernisse(jan, alt, { ...vorab, einzugsmonat: 1 }, '2027-01-04', '2026-12-15')).toEqual(['verfallen']);
    expect(lastschriftHindernisse(jan, { ...alt, gueltigAb: '2024-01-04' }, { ...vorab, einzugsmonat: 1 }, '2027-01-04', '2026-12-15')).toEqual([]);
  });
  it('Einzug nur an einem Bankarbeitstag im Monat des Laufs, ab dem Termin', () => {
    expect(einzugMoeglich('2027-03', '2027-03-01', '2027-02-10')).toBe(true);
    expect(einzugMoeglich('2027-03', '2027-03-26', '2027-02-10')).toBe(false); // Karfreitag
    expect(einzugMoeglich('2027-03', '2027-04-01', '2027-02-10')).toBe(false);
    expect(einzugMoeglich('2027-03', '2027-03-31', '2027-03-30')).toBe(false); // zu knapp
    expect(laufTermin('2027-03', '2027-03-30').faelligAm).toBe('2027-04-01'); // Monat vorbei
    expect(einzugMoeglich('2027-03', '', '2027-02-10')).toBe(false);
  });
});
