import { describe, expect, it } from 'vitest';
import { vorstandBeschlossen } from '../../js/regeln/vorstand.js';

describe('Vorstandsbeschluss: einfache Mehrheit der gültigen Stimmen (§ 7 Abs. 5)', () => {
  it('Mehrheit', () => {
    expect(vorstandBeschlossen({ ja: 3, nein: 1 })).toBe(true);
    expect(vorstandBeschlossen({ ja: 1, nein: 0 })).toBe(true);
    expect(vorstandBeschlossen({ ja: 1, nein: 2 })).toBe(false);
  });
  it('Stimmengleichheit: Stimme des Vorsitzes bzw. der Stellvertretung entscheidet', () => {
    expect(vorstandBeschlossen({ ja: 2, nein: 2 })).toBe(false);
    expect(vorstandBeschlossen({ ja: 2, nein: 2, stichentscheid: true })).toBe(true);
  });
  it('ohne gültige Stimme bzw. ungültige Eingabe kein Beschluss', () => {
    expect(vorstandBeschlossen({ ja: 0, nein: 0, stichentscheid: true })).toBe(false);
    expect(vorstandBeschlossen({ ja: -1, nein: 0 })).toBe(false);
    expect(vorstandBeschlossen({ ja: 1.5, nein: 0 })).toBe(false);
  });
});
