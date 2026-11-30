import { describe, expect, it } from 'vitest';
import { endeAenderung, endenZumJahreswechsel, kuendigungHinweis, mehrheit, moeglicheSchritte, stand } from '../../js/daten/austritt.js';

const HEUTE = '2026-11-30';
/** @param {Partial<{ status: string, art: 'natuerlich' | 'juristisch', ausgetreten_am: string | null }>} w */
const m = w => ({ status: 'aktiv', art: /** @type {'natuerlich' | 'juristisch'} */ ('natuerlich'), ausgetreten_am: null, ...w });

describe('stand', () => {
  it('aktiv ohne Ende', () => expect(stand(m({}), HEUTE)).toEqual({ stand: 'aktiv', am: null }));
  it('gekündigt bis zum letzten Tag, danach ausgetreten (auch ohne Statuswechsel)', () => {
    expect(stand(m({ status: 'gekuendigt', ausgetreten_am: '2026-12-31' }), HEUTE).stand).toBe('gekuendigt');
    expect(stand(m({ status: 'gekuendigt', ausgetreten_am: '2026-12-31' }), '2026-12-31').stand).toBe('gekuendigt');
    expect(stand(m({ status: 'gekuendigt', ausgetreten_am: '2026-12-31' }), '2027-01-01')).toEqual({ stand: 'ausgetreten', am: '2026-12-31' });
    expect(stand(m({ status: 'ausgetreten', ausgetreten_am: '2025-12-31' }), HEUTE).stand).toBe('ausgetreten');
  });
  it('Ausschluss, Tod und Erlöschen behalten ihren Status', () => {
    for (const status of ['ausgeschlossen', 'verstorben', 'erloschen']) {
      expect(stand(m({ status, ausgetreten_am: '2026-11-20' }), HEUTE)).toEqual({ stand: status, am: '2026-11-20' });
    }
  });
});

describe('moeglicheSchritte', () => {
  it('aktiv: Kündigung, Tod bzw. Erlöschen je Art, Ausschluss', () => {
    expect(moeglicheSchritte(m({}), HEUTE)).toEqual(['kuendigung', 'tod', 'ausschluss']);
    expect(moeglicheSchritte(m({ art: 'juristisch' }), HEUTE)).toEqual(['kuendigung', 'erloschen', 'ausschluss']);
  });
  it('gekündigt: bis zum Ende noch Tod und Ausschluss, keine zweite Kündigung', () => {
    expect(moeglicheSchritte(m({ status: 'gekuendigt', ausgetreten_am: '2026-12-31' }), HEUTE)).toEqual(['tod', 'ausschluss']);
    expect(moeglicheSchritte(m({ status: 'gekuendigt', ausgetreten_am: '2026-11-29' }), HEUTE)).toEqual([]);
  });
  it('Endzustände und Anträge: nichts', () => {
    for (const status of ['ausgeschlossen', 'verstorben', 'ausgetreten', 'beantragt', 'aufgenommen']) {
      expect(moeglicheSchritte(m({ status }), HEUTE)).toEqual([]);
    }
  });
});

describe('kuendigungHinweis', () => {
  it('bis 3.12. zum 31.12., danach Folgejahr (F13)', () => {
    expect(kuendigungHinweis('2026-12-03')).toEqual({ zum: '2026-12-31', spaet: false, frist: '2026-12-03' });
    expect(kuendigungHinweis('2026-12-04')).toEqual({ zum: '2027-12-31', spaet: true, frist: '2026-12-03' });
  });
  it('ungültiges Datum', () => expect(kuendigungHinweis('')).toBeNull());
  it('über den Jahreswechsel', () => {
    expect(kuendigungHinweis('2026-12-31')).toMatchObject({ zum: '2027-12-31', spaet: true });
    expect(kuendigungHinweis('2027-01-01')).toMatchObject({ zum: '2027-12-31', spaet: false, frist: '2027-12-03' });
  });
});

describe('mehrheit', () => {
  it('Zweidrittel der gültigen Stimmen (F16)', () => {
    expect(mehrheit('3', '1')).toEqual({ ja: 3, nein: 1, gueltig: 4, beschlossen: true });
    expect(mehrheit('2', '1').beschlossen).toBe(true);
    expect(mehrheit('1', '1').beschlossen).toBe(false);
    expect(mehrheit('1', '0').beschlossen).toBe(true);
    expect(mehrheit('0', '0').beschlossen).toBe(false);
  });
  it('ungültige Eingaben', () => {
    for (const [ja, nein] of [['', '1'], ['2', ''], ['-1', '0'], ['1.5', '0'], ['abc', '1'], ['100', '0']]) expect(mehrheit(ja, nein)).toBeNull();
  });
});

describe('endeAenderung', () => {
  it('je Schritt die Felder, die die Datenbank verlangt', () => {
    expect(endeAenderung('kuendigung', { datum: '2026-11-30', form: 'email' })).toEqual({ status: 'gekuendigt', kuendigung_am: '2026-11-30', kuendigung_form: 'email' });
    expect(endeAenderung('kuendigung', { datum: '2026-11-30' }).kuendigung_form).toBe('brief');
    expect(endeAenderung('ausschluss', { datum: '2026-11-30', form: 'umlauf', ja: 3, nein: 1 })).toEqual({
      status: 'ausgeschlossen', ausschluss_am: '2026-11-30', ausschluss_form: 'umlauf', ausschluss_ja: 3, ausschluss_nein: 1,
    });
    expect(endeAenderung('ausschluss', { datum: '2026-11-30' })).toMatchObject({ ausschluss_form: 'sitzung', ausschluss_ja: 0, ausschluss_nein: 0 });
    expect(endeAenderung('tod', { datum: '2026-11-29' })).toEqual({ status: 'verstorben', ausgetreten_am: '2026-11-29' });
    expect(endeAenderung('erloschen', { datum: '2026-11-29' })).toEqual({ status: 'erloschen', ausgetreten_am: '2026-11-29' });
  });
});

describe('endenZumJahreswechsel', () => {
  it('zählt Kündigungen zum 31.12. dieses Jahres', () => {
    const liste = [
      m({ status: 'gekuendigt', ausgetreten_am: '2026-12-31' }),
      m({ status: 'gekuendigt', ausgetreten_am: '2027-12-31' }),
      m({ status: 'verstorben', ausgetreten_am: '2026-12-31' }),
      m({}),
    ];
    expect(endenZumJahreswechsel(liste, HEUTE)).toBe(1);
    // am 1.1. ist die zum 31.12.2026 beendet; jetzt zählt die zum 31.12.2027
    expect(endenZumJahreswechsel(liste.slice(0, 1), '2027-01-01')).toBe(0);
    expect(endenZumJahreswechsel(liste, '2027-01-01')).toBe(1);
  });
});
