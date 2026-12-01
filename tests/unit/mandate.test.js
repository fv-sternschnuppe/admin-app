import { describe, expect, it } from 'vitest';
import {
  glaeubigerIdGueltig, ibanGueltig, ibanKurz, ladeMandate, letzteVorabinformation, mandatBeenden, mandatErfassen, normal, offenesMandat,
  mandatHinweise, pruefeBank, pruefeMandat, referenzReservieren, sepaLand, vereinBankSpeichern, ladeVereinBank, vorabFuerFormular,
} from '../../js/daten/mandate.js';

/**
 * Nachgebildeter Client: jede Kette endet in der Antwort (je Tabelle bzw. Funktion).
 * @param {Record<string, { data?: any, error?: any }>} antwort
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

describe('IBAN und Gläubiger-ID (offizielle Testwerte)', () => {
  it('IBAN mit Prüfziffer, auch mit Leerzeichen und Kleinbuchstaben', () => {
    expect(ibanGueltig('DE02120300000000202051')).toBe(true);
    expect(ibanGueltig('de02 1203 0000 0000 2020 51')).toBe(true);
    expect(ibanGueltig('DE02120300000000202052')).toBe(false);
    expect(ibanGueltig('DE0212030000000020205')).toBe(false);
    expect(ibanGueltig('GB82WEST12345698765432')).toBe(true);
    expect(ibanGueltig('')).toBe(false);
  });
  it('SEPA-Raum', () => {
    expect(sepaLand('CH9300762011623852957')).toBe(true);
    expect(sepaLand('US12345678901234567890')).toBe(false);
  });
  it('gekürzte IBAN wie in der Datenbank', () => {
    expect(ibanKurz('DE12 5001 0517 0648 4898 90')).toBe('DE12 •••• •••• •••• ••98 90');
    expect(normal(' de12 50 ')).toBe('DE1250');
  });
  it('Gläubiger-ID der Bundesbank (Test-ID)', () => {
    expect(glaeubigerIdGueltig('DE98ZZZ09999999999')).toBe(true);
    expect(glaeubigerIdGueltig('de98 zzz0 9999 9999 99')).toBe(true);
    expect(glaeubigerIdGueltig('DE97ZZZ09999999999')).toBe(false);
    expect(glaeubigerIdGueltig('DE98ZZZ0999999999')).toBe(false);
    expect(glaeubigerIdGueltig('AT61ZZZ01234567890')).toBe(false);
  });
});

describe('pruefeMandat', () => {
  const ok = { kontoinhaber: 'Emil Regenbogen', iban: 'DE89 3704 0044 0532 0130 00', erteilt_am: '2026-11-28' };
  it('gültige Eingabe', () => {
    expect(pruefeMandat(ok, '2026-12-01')).toEqual({});
  });
  it('Fehler je Feld', () => {
    expect(pruefeMandat({ kontoinhaber: ' ', iban: '', erteilt_am: '' }, '2026-12-01')).toEqual({ kontoinhaber: 'fehlt', iban: 'fehlt', erteilt_am: 'fehlt' });
    expect(pruefeMandat({ ...ok, kontoinhaber: 'x'.repeat(71) }, '2026-12-01').kontoinhaber).toBe('lang');
    expect(pruefeMandat({ ...ok, iban: 'DE8937040044053201300' }, '2026-12-01').iban).toBe('format');
    expect(pruefeMandat({ ...ok, iban: 'DE89370400440532013001' }, '2026-12-01').iban).toBe('pruefziffer');
    expect(pruefeMandat({ ...ok, iban: 'SA0380000000608010167519' }, '2026-12-01').iban).toBe('land');
    expect(pruefeMandat({ ...ok, erteilt_am: '2026-12-02' }, '2026-12-01').erteilt_am).toBe('zukunft');
    expect(pruefeMandat({ ...ok, erteilt_am: '1.12.2026' }, '2026-12-01').erteilt_am).toBe('format');
  });
});

describe('Mandate und Vorabinformationen', () => {
  const m = (/** @type {string} */ id, /** @type {string | null} */ ende) => ({ id, beendet_am: ende });
  it('offenes Mandat', () => {
    expect(offenesMandat(/** @type {any} */ ([m('a', '2026-11-30'), m('b', null)]))?.id).toBe('b');
    expect(offenesMandat(/** @type {any} */ ([m('a', '2026-11-30')]))).toBeNull();
  });
  it('letzte Vorabinformation je Mandat', () => {
    const v = /** @type {any} */ ([
      { mandat_id: 'a', betrag: 1200, einzugsmonat: 3, mitgeteilt_am: '2026-11-28', erfasst_am: '2026-11-29T10:00:00Z' },
      { mandat_id: 'a', betrag: 2400, einzugsmonat: 3, mitgeteilt_am: '2027-02-01', erfasst_am: '2027-02-01T10:00:00Z' },
      { mandat_id: 'b', betrag: 3600, einzugsmonat: 5, mitgeteilt_am: '2027-03-01', erfasst_am: '2027-03-01T10:00:00Z' },
    ]);
    expect(letzteVorabinformation(v, 'a')).toEqual({ betrag: 2400, einzugsmonat: 3, mitgeteiltAm: '2027-02-01' });
    expect(letzteVorabinformation(v, 'x')).toBeNull();
  });
});

describe('Zugriff auf Supabase', () => {
  it('lädt Mandate, Vorabinformationen und – falls erlaubt – IBANs', async () => {
    const c = client({ mandate: { data: [{ id: 'a' }] }, vorabinformationen: { data: [] }, mandat_konten: { data: [{ mandat_id: 'a', iban: 'DE02120300000000202051' }] } });
    const d = await ladeMandate(c, 'm-emil');
    expect(d?.ibans.get('a')).toBe('DE02120300000000202051');
    expect(c.aufrufe).toContainEqual(['mandate', 'eq', 'mitglied_id', 'm-emil']);
  });
  it('ohne Recht auf die IBAN: leer statt Fehler; Fehler bei Mandaten: null', async () => {
    expect((await ladeMandate(client({ mandat_konten: { error: { code: '42501' } } }), 'm'))?.ibans.size).toBe(0);
    expect(await ladeMandate(client({ mandate: { error: { code: 'XX000' } } }), 'm')).toBeNull();
  });
  it('erfasst über die Funktion mandat_erfassen (IBAN vereinheitlicht)', async () => {
    const c = client({ mandat_erfassen: { data: 'neu' } });
    expect(await mandatErfassen(c, { mitglied: 'm', kontoinhaber: ' Emil ', iban: 'de02 1203 0000 0000 2020 51', erteilt_am: '2026-11-28' })).toEqual({ id: 'neu' });
    expect(c.aufrufe[0]).toEqual(['rpc', 'mandat_erfassen', { mitglied: 'm', kontoinhaber: 'Emil', iban: 'DE02120300000000202051', erteilt_am: '2026-11-28', ersetzen: false, referenz: null }]);
    expect(await mandatErfassen(client({ mandat_erfassen: { error: { code: '42501' } } }), { mitglied: 'm', kontoinhaber: 'x', iban: 'x', erteilt_am: 'x' })).toEqual({ fehler: 'recht' });
    expect(await mandatErfassen({ from: () => null }, { mitglied: 'm', kontoinhaber: 'x', iban: 'x', erteilt_am: 'x' })).toEqual({ fehler: 'fehler' });
  });
  it('beendet einmal; ohne Zeile keine Berechtigung', async () => {
    expect(await mandatBeenden(client({ mandate: { data: [{ id: 'a' }] } }), 'a', { beendet_am: '2026-12-01', ende_grund: 'widerruf' })).toBe(true);
    expect(await mandatBeenden(client({ mandate: { data: [] } }), 'a', { beendet_am: '2026-12-01', ende_grund: 'widerruf' })).toEqual({ fehler: 'recht' });
    expect(await mandatBeenden(client({ mandate: { error: { code: '23514' } } }), 'a', { beendet_am: '2026-12-01', ende_grund: 'widerruf' })).toEqual({ fehler: 'pruefung' });
  });
  it('speichert Bankverbindung und Gläubiger-ID', async () => {
    const v = { iban: 'DE02120300000000202051', kontoinhaber: null, kreditinstitut: null, glaeubiger_id: 'DE98ZZZ09999999999' };
    expect(await vereinBankSpeichern(client({ verein_intern: { data: [{ id: 1 }] } }), v)).toBe(true);
    expect(await vereinBankSpeichern(client({ verein_intern: { data: [] } }), v)).toEqual({ fehler: 'recht' });
    expect(await vereinBankSpeichern(client({ verein_intern: { error: { code: '23514' } } }), v)).toEqual({ fehler: 'pruefung' });
  });
});

describe('B5b: Formular, Hinweise, Bankverbindung', () => {
  const d = { beitrag: { betrag: 2400, einzugsmonat: 3 }, beschluesse: [{ betrag: 1500, gueltig_ab: '2027-11-01' }], nachlaesse: [] };
  it('Vorabinformation für das Formular wie die Sollstellung', () => {
    expect(vorabFuerFormular(d, '2026-03-01', '2026-12-01')).toEqual({ betrag: 2400, einzugsmonat: 3, einzugAm: '2027-03-01' });
    expect(vorabFuerFormular({ ...d, beitrag: null }, '2025-11-01', '2026-12-01')).toEqual({ betrag: 1500, einzugsmonat: 11, einzugAm: '2027-11-01' });
    expect(vorabFuerFormular({ ...d, nachlaesse: [{ beitragsjahr_beginn: '2027-03-01', art: 'ermaessigung', betrag: 600 }] }, '2026-03-01', '2026-12-01').betrag).toBe(600);
    expect(vorabFuerFormular({ ...d, nachlaesse: [{ beitragsjahr_beginn: '2027-03-01', art: 'erlass', betrag: 0 }] }, '2026-03-01', '2026-12-01').betrag).toBe(0);
  });
  it('Hinweise: verfallen, Vorabinformation zu knapp', () => {
    const m = /** @type {any} */ ({ id: 'a', gueltig_ab: '2024-01-15', letzter_einzug: '2024-03-01' });
    const v = /** @type {any} */ ([{ mandat_id: 'a', form: 'mandat', betrag: 2400, einzugsmonat: 3, erster_einzug: '2027-03-01', mitgeteilt_am: '2027-02-20' }]);
    expect(mandatHinweise(m, [], '2027-03-02')).toEqual({ verfallen: true, zuKnapp: null });
    const neu = { ...m, gueltig_ab: '2027-02-21', letzter_einzug: null };
    expect(mandatHinweise(neu, v, '2027-02-21')).toEqual({ verfallen: false, zuKnapp: { einzugAm: '2027-03-01' } });
    expect(mandatHinweise(neu, [{ ...v[0], mitgeteilt_am: '2027-02-15' }], '2027-02-21').zuKnapp).toBeNull();
    expect(mandatHinweise(neu, v, '2027-03-02').zuKnapp).toBeNull();
  });
  it('Bankverbindung prüfen', () => {
    const leer = { iban: '', kontoinhaber: '', kreditinstitut: '', glaeubiger_id: '' };
    expect(pruefeBank(leer)).toEqual({});
    expect(pruefeBank({ ...leer, iban: 'DE02 1203 0000 0000 2020 51', glaeubiger_id: 'DE98ZZZ09999999999' })).toEqual({});
    expect(pruefeBank({ ...leer, iban: 'DE02 1203 0000 0000 2020 15' }).iban).toBe('pruefziffer');
    expect(pruefeBank({ ...leer, iban: 'DE02' }).iban).toBe('format');
    expect(pruefeBank({ ...leer, glaeubiger_id: 'DE97ZZZ09999999999' }).glaeubiger_id).toBe('pruefziffer');
    expect(pruefeBank({ ...leer, glaeubiger_id: 'X' }).glaeubiger_id).toBe('format');
    expect(pruefeBank({ ...leer, kontoinhaber: 'x'.repeat(201) }).kontoinhaber).toBe('lang');
  });
  it('Referenz reservieren, Bankverbindung laden', async () => {
    expect(await referenzReservieren(client({ mandatsreferenz_reservieren: { data: 'FVS-2027-0004' } }), 'm')).toBe('FVS-2027-0004');
    expect(await referenzReservieren(client({ mandatsreferenz_reservieren: { error: { code: '42501' } } }), 'm')).toBeNull();
    expect(await referenzReservieren({ from: () => null }, 'm')).toBeNull();
    expect(await ladeVereinBank(client({ verein_intern: { data: null } }))).toEqual({ iban: null, kontoinhaber: null, kreditinstitut: null, glaeubiger_id: null });
    expect(await ladeVereinBank(client({ verein_intern: { error: { code: 'XX' } } }))).toBeNull();
  });
});
