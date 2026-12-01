import { afterEach, describe, expect, it, vi } from 'vitest';
import { darfBeitraege, ladeRolle, namen, verwaltet } from '../../js/daten/rolle.js';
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
