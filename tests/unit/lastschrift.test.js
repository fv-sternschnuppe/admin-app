import { describe, expect, it } from 'vitest';
import { ersterEinzug, mandatErloschen, vorabinformiert } from '../../js/regeln/lastschrift.js';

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
  it('genau 14 Tage reichen', () => {
    expect(ersterEinzug('2026-11-01', '2026-12-18')).toBe('2027-01-01');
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
});

describe('mandatErloschen (36 Monate ohne Einzug)', () => {
  it('ab dem Tag nach 36 Monaten seit letztem Einzug bzw. Gültigkeit', () => {
    expect(mandatErloschen({ gueltigAb: '2024-01-15', letzterEinzug: '2024-03-01' }, '2027-03-01')).toBe(false);
    expect(mandatErloschen({ gueltigAb: '2024-01-15', letzterEinzug: '2024-03-01' }, '2027-03-02')).toBe(true);
    expect(mandatErloschen({ gueltigAb: '2024-01-15', letzterEinzug: null }, '2027-01-16')).toBe(true);
    expect(mandatErloschen({ gueltigAb: null, letzterEinzug: null }, '2030-01-01')).toBe(false);
  });
});
