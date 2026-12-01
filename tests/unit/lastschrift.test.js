import { describe, expect, it } from 'vitest';
import { ersterEinzug, mandatErloschen, naechsterEinzug, vorabinformiert } from '../../js/regeln/lastschrift.js';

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
