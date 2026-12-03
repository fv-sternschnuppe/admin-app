import { afterEach, describe, expect, it, vi } from 'vitest';
import { darfBeitraege, darfBelegdateiLoeschen, darfBuchen, darfFoerderung, darfPruefen, darfRueckzugFreigeben, darfMahnen, darfMandate, darfVereinBank, darfMahnungStornieren, ladeRolle, namen, verwaltet } from '../../js/daten/rolle.js';
import { aktuellesAmt, AMT_NAMEN } from '../../js/regeln/aemter.js';
import { datumIso } from '../../js/zeit.js';

describe('aktuellesAmt (Satzung § 7 Abs. 1)', () => {
  const a = /** @type {const} */ ([
    { amt: 'schriftwart', von: '2026-11-22', bis: '2026-11-25' },
    { amt: 'kassenwart', von: '2026-11-26', bis: null },
  ]);
  it('gilt in der Amtszeit, einschließlich erstem und letztem Tag', () => {
    expect(aktuellesAmt(a, null, '2026-11-22')).toBe('schriftwart');
    expect(aktuellesAmt(a, null, '2026-11-25')).toBe('schriftwart');
    expect(aktuellesAmt(a, null, '2026-11-26')).toBe('kassenwart');
    expect(aktuellesAmt(a, null, '2030-01-01')).toBe('kassenwart');
  });
  it('vor Beginn kein Amt', () => {
    expect(aktuellesAmt(a, null, '2026-11-21')).toBeNull();
  });
  it('endet mit der Mitgliedschaft (Austrittstag zählt noch)', () => {
    expect(aktuellesAmt(a, '2026-11-30', '2026-11-30')).toBe('kassenwart');
    expect(aktuellesAmt(a, '2026-11-30', '2026-12-01')).toBeNull();
  });
  it('kennt die Bezeichnungen aller vier Ämter', () => {
    expect(Object.keys(AMT_NAMEN)).toEqual(['vorsitz', 'stv_vorsitz', 'kassenwart', 'schriftwart']);
  });
});

describe('namen', () => {
  it('natürliche und juristische Personen', () => {
    expect(namen({ art: 'natuerlich', vorname: 'Carla', nachname: 'Kasse', organisation: null })).toEqual({ name: 'Carla Kasse', vorname: 'Carla' });
    expect(namen({ art: 'natuerlich', vorname: null, nachname: 'Kasse', organisation: null })).toEqual({ name: 'Kasse', vorname: '' });
    expect(namen({ art: 'juristisch', vorname: null, nachname: null, organisation: 'Bäckerei Krümel GmbH' })).toEqual({ name: 'Bäckerei Krümel GmbH', vorname: '' });
    expect(namen({ art: 'juristisch', vorname: null, nachname: null, organisation: null })).toEqual({ name: '', vorname: '' });
  });
});

/**
 * Nachbildung von client.from(tabelle).select(…).eq(…)[.maybeSingle()].
 * @param {Record<string, { data: any, error?: any }>} antworten
 */
function client(antworten) {
  const abfragen = [];
  return {
    abfragen,
    from: (/** @type {string} */ t) => ({
      select: (/** @type {string} */ s) => ({
        eq: (/** @type {string} */ sp, /** @type {string} */ w) => {
          abfragen.push([t, s, sp, w]);
          const a = Promise.resolve({ error: null, ...antworten[t] });
          return Object.assign(a, { maybeSingle: () => a });
        },
      }),
    }),
  };
}

const CARLA = { art: 'natuerlich', vorname: 'Carla', nachname: 'Kasse', organisation: null, ausgetreten_am: null };

describe('ladeRolle', () => {
  afterEach(() => vi.restoreAllMocks());

  it('Vorstand mit aktuellem Amt', async () => {
    const c = client({ profile: { data: { mitglied_id: 'm1', mitglieder: CARLA } }, administratoren: { data: null }, aemter: { data: [{ amt: 'kassenwart', von: '2026-11-22', bis: null }] } });
    expect(await ladeRolle(c, 'u1', '2026-11-30')).toEqual({ art: 'vorstand', name: 'Carla Kasse', vorname: 'Carla', amt: 'kassenwart', admin: false, mitgliedId: 'm1' });
    expect(c.abfragen).toContainEqual(['aemter', 'amt, von, bis', 'mitglied_id', 'm1']);
    expect(c.abfragen[0]).toEqual(['profile', expect.stringContaining('mitglieder('), 'user_id', 'u1']);
  });

  it('Administrator ohne bzw. mit Mitglied, aber ohne Amt', async () => {
    expect(await ladeRolle(client({ profile: { data: null }, administratoren: { data: { user_id: 'u1' } } }), 'u1', '2026-11-30')).toEqual({ art: 'admin', name: '', vorname: '' });
    expect(await ladeRolle(client({ profile: { data: { mitglied_id: 'm1', mitglieder: CARLA } }, administratoren: { data: { user_id: 'u1' } }, aemter: { data: [] } }), 'u1', '2026-11-30')).toEqual({ art: 'admin', name: 'Carla Kasse', vorname: 'Carla', mitgliedId: 'm1' });
  });

  it('Mitglied ohne Amt (auch mit abgelaufenem Amt) und Konto ohne Mitglied', async () => {
    expect(await ladeRolle(client({ profile: { data: { mitglied_id: 'm1', mitglieder: CARLA } }, administratoren: { data: null }, aemter: { data: [{ amt: 'kassenwart', von: '2026-11-22', bis: '2026-11-25' }] } }), 'u1', '2026-11-30')).toEqual({ art: 'mitglied', name: 'Carla Kasse', vorname: 'Carla' });
    expect(await ladeRolle(client({ profile: { data: { mitglied_id: 'm1', mitglieder: CARLA } }, administratoren: { data: null }, aemter: { data: null } }), 'u1', '2026-11-30')).toEqual({ art: 'mitglied', name: 'Carla Kasse', vorname: 'Carla' });
    expect(await ladeRolle(client({ profile: { data: null }, administratoren: { data: null } }), 'u1', '2026-11-30')).toEqual({ art: 'ohne-mitglied' });
  });

  it('Fehler beim Laden', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await ladeRolle(client({ profile: { data: null, error: { code: 'x' } }, administratoren: { data: null } }), 'u1', '2026-11-30')).toEqual({ art: 'fehler' });
    expect(await ladeRolle(client({ profile: { data: { mitglied_id: 'm1', mitglieder: CARLA } }, administratoren: { data: null }, aemter: { data: null, error: { code: 'y' } } }), 'u1', '2026-11-30')).toEqual({ art: 'fehler' });
    expect(await ladeRolle({ from: () => { throw 'kaputt'; } }, 'u1', '2026-11-30')).toEqual({ art: 'fehler' });
  });

  it('darfBeitraege: Kassenwart, Vorsitz, Stellv., Administrator – nicht Schriftwart', () => {
    for (const amt of /** @type {const} */ (['vorsitz', 'stv_vorsitz', 'kassenwart'])) expect(darfBeitraege({ art: 'vorstand', name: '', vorname: '', amt, admin: false })).toBe(true);
    expect(darfBeitraege({ art: 'vorstand', name: '', vorname: '', amt: 'schriftwart', admin: false })).toBe(false);
    expect(darfBeitraege({ art: 'vorstand', name: '', vorname: '', amt: 'schriftwart', admin: true })).toBe(true);
    expect(darfBeitraege({ art: 'admin', name: '', vorname: '' })).toBe(true);
    expect(darfBeitraege({ art: 'mitglied', name: '', vorname: '' })).toBe(false);
    expect(darfBeitraege(null)).toBe(false);
  });

  it('darfMahnen: wie Zahlungen, eigenes Mitglied nur der Kassenwart (ADR 0016)', () => {
    const v = (/** @type {import('../../js/regeln/aemter.js').Amt} */ amt, admin = false) => ({ art: /** @type {const} */ ('vorstand'), name: '', vorname: '', amt, admin, mitgliedId: 'm-ich' });
    expect(darfMahnen(v('vorsitz'), 'm-emil')).toBe(true);
    expect(darfMahnen(v('vorsitz'), 'm-ich')).toBe(false);
    expect(darfMahnen(v('kassenwart'), 'm-ich')).toBe(true);
    expect(darfMahnen(v('schriftwart'), 'm-emil')).toBe(false);
    expect(darfMahnen(v('schriftwart', true), 'm-ich')).toBe(false);
    expect(darfMahnen({ art: 'admin', name: '', vorname: '' }, 'm-emil')).toBe(true);
    expect(darfMahnen({ art: 'mitglied', name: '', vorname: '' }, 'm-emil')).toBe(false);
    expect(darfMahnen(null, 'm-emil')).toBe(false);
  });

  it('darfMahnungStornieren: Kassenwart immer, sonst mit eigenem Mitglied und nicht die eigene', () => {
    const v = (/** @type {import('../../js/regeln/aemter.js').Amt} */ amt) => ({ art: /** @type {const} */ ('vorstand'), name: '', vorname: '', amt, admin: false, mitgliedId: 'm-ich' });
    expect(darfMahnungStornieren(v('kassenwart'), 'm-ich')).toBe(true);
    expect(darfMahnungStornieren(v('vorsitz'), 'm-emil')).toBe(true);
    expect(darfMahnungStornieren(v('stv_vorsitz'), 'm-ich')).toBe(false);
    expect(darfMahnungStornieren(v('schriftwart'), 'm-emil')).toBe(false);
    expect(darfMahnungStornieren({ art: 'admin', name: '', vorname: '' }, 'm-emil')).toBe(false);
    expect(darfMahnungStornieren({ art: 'admin', name: '', vorname: '', mitgliedId: 'm-ich' }, 'm-emil')).toBe(true);
    expect(darfMahnungStornieren(null, 'm-emil')).toBe(false);
  });

  it('darfVereinBank: Kassenwart, Vorsitz, Stellv., Administrator', () => {
    for (const amt of /** @type {const} */ (['vorsitz', 'stv_vorsitz', 'kassenwart'])) expect(darfVereinBank({ art: 'vorstand', name: '', vorname: '', amt, admin: false })).toBe(true);
    expect(darfVereinBank({ art: 'vorstand', name: '', vorname: '', amt: 'schriftwart', admin: false })).toBe(false);
    expect(darfVereinBank({ art: 'admin', name: '', vorname: '' })).toBe(true);
    expect(darfVereinBank(null)).toBe(false);
  });

  it('darfMandate: nur der Kassenwart (ADR 0017)', () => {
    expect(darfMandate({ art: 'vorstand', name: '', vorname: '', amt: 'kassenwart', admin: false })).toBe(true);
    expect(darfMandate({ art: 'vorstand', name: '', vorname: '', amt: 'vorsitz', admin: true })).toBe(false);
    expect(darfMandate({ art: 'admin', name: '', vorname: '' })).toBe(false);
    expect(darfMandate(null)).toBe(false);
  });

  it('darfRueckzugFreigeben: Vorsitz und Stellvertretung, nicht wer beantragt hat (ADR 0019)', () => {
    const v = (/** @type {any} */ amt, mitgliedId = 'm1') => ({ art: /** @type {const} */ ('vorstand'), name: '', vorname: '', amt, admin: false, mitgliedId });
    expect(darfRueckzugFreigeben(v('vorsitz'), 'm2')).toBe(true);
    expect(darfRueckzugFreigeben(v('stv_vorsitz'), 'm2')).toBe(true);
    expect(darfRueckzugFreigeben(v('vorsitz'), 'm1')).toBe(false);
    expect(darfRueckzugFreigeben(v('kassenwart'), 'm2')).toBe(false);
    expect(darfRueckzugFreigeben(v('schriftwart'), 'm2')).toBe(false);
    expect(darfRueckzugFreigeben(v('vorsitz'), null)).toBe(false);
    expect(darfRueckzugFreigeben({ art: 'admin', name: '', vorname: '' }, 'm2')).toBe(false);
    expect(darfBelegdateiLoeschen(v('kassenwart'))).toBe(true);
    expect(darfBelegdateiLoeschen(v('stv_vorsitz'))).toBe(true);
    expect(darfBelegdateiLoeschen(v('schriftwart'))).toBe(false);
    expect(darfBelegdateiLoeschen(null)).toBe(false);
  });
  it('darfPruefen: nur der Schriftwart und Kassenprüfer (F41)', () => {
    expect(darfPruefen({ art: 'vorstand', name: '', vorname: '', amt: 'schriftwart', admin: false })).toBe(true);
    expect(darfPruefen({ art: 'vorstand', name: '', vorname: '', amt: 'kassenwart', admin: true })).toBe(false);
    expect(darfPruefen({ art: 'admin', name: '', vorname: '' })).toBe(false);
    expect(darfPruefen(null)).toBe(false);
  });

  it('darfFoerderung: jedes Vorstandsmitglied mit eigenem Mitglied, nicht der Administrator ohne Amt (F53)', () => {
    expect(darfFoerderung({ art: 'vorstand', name: '', vorname: '', amt: 'schriftwart', admin: false, mitgliedId: 'm1' })).toBe(true);
    expect(darfFoerderung({ art: 'vorstand', name: '', vorname: '', amt: 'kassenwart', admin: false })).toBe(false);
    expect(darfFoerderung({ art: 'admin', name: '', vorname: '', mitgliedId: 'm1' })).toBe(false);
    expect(darfFoerderung({ art: 'mitglied', name: '', vorname: '' })).toBe(false);
    expect(darfFoerderung(null)).toBe(false);
  });

  it('darfBuchen: nur der Kassenwart, keine Vertretung (F29)', () => {
    expect(darfBuchen({ art: 'vorstand', name: '', vorname: '', amt: 'kassenwart', admin: false })).toBe(true);
    expect(darfBuchen({ art: 'vorstand', name: '', vorname: '', amt: 'vorsitz', admin: true })).toBe(false);
    expect(darfBuchen({ art: 'vorstand', name: '', vorname: '', amt: 'stv_vorsitz', admin: false })).toBe(false);
    expect(darfBuchen({ art: 'admin', name: '', vorname: '' })).toBe(false);
    expect(darfBuchen(null)).toBe(false);
  });

  it('verwaltet: nur Vorstand und Administrator', () => {
    expect(verwaltet({ art: 'vorstand', name: '', vorname: '', amt: 'vorsitz', admin: false })).toBe(true);
    expect(verwaltet({ art: 'admin', name: '', vorname: '' })).toBe(true);
    expect(verwaltet({ art: 'mitglied', name: '', vorname: '' })).toBe(false);
    expect(verwaltet({ art: 'ohne-mitglied' })).toBe(false);
    expect(verwaltet({ art: 'fehler' })).toBe(false);
  });
});

describe('datumIso (Europe/Berlin)', () => {
  it('Silvester 23:30 UTC ist in Berlin schon Neujahr', () => {
    expect(datumIso(new Date('2026-12-31T22:59:00Z'))).toBe('2026-12-31');
    expect(datumIso(new Date('2026-12-31T23:30:00Z'))).toBe('2027-01-01');
  });
});
