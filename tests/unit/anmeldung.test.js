import { afterEach, describe, expect, it, vi } from 'vitest';
import { kuerzel, linkAnfordern, personAus, rueckkehrAdresse } from '../../js/daten/anmeldung.js';
import { routeAus } from '../../js/route.js';
import { ziel } from '../../js/zugang.js';

/**
 * Nachbildung von supabase.auth.signInWithOtp.
 * @param {() => Promise<{ error: any }>} antwort
 */
function auth(antwort) {
  const aufrufe = [];
  return {
    aufrufe,
    signInWithOtp: (/** @type {any} */ p) => { aufrufe.push(p); return antwort(); },
    signOut: async () => ({ error: null }),
  };
}

describe('linkAnfordern', () => {
  afterEach(() => vi.restoreAllMocks());

  it('fordert den Link ohne neue Konten an und führt zur App zurück', async () => {
    const a = auth(async () => ({ error: null }));
    expect(await linkAnfordern(a, ' carla.kasse@example.org ', 'https://x.github.io/admin-app/')).toEqual({ ergebnis: 'gesendet' });
    expect(a.aufrufe[0]).toEqual({
      email: 'carla.kasse@example.org',
      options: { shouldCreateUser: false, emailRedirectTo: 'https://x.github.io/admin-app/' },
    });
  });

  it.each(['otp_disabled', 'signup_disabled', 'user_not_found'])('verrät nicht, dass eine Adresse nicht eingeladen ist (%s)', async code => {
    expect(await linkAnfordern(auth(async () => ({ error: { status: 422, code } })), 'x@example.org', '/')).toEqual({ ergebnis: 'gesendet' });
  });

  it('meldet zu viele Versuche', async () => {
    for (const error of [{ status: 429 }, { code: 'over_email_send_rate_limit' }, { code: 'over_request_rate_limit' }]) {
      expect(await linkAnfordern(auth(async () => ({ error })), 'x@example.org', '/')).toEqual({ ergebnis: 'zu-viele' });
    }
  });

  it('meldet sonstige Fehler (z. B. E-Mail-Anmeldung abgeschaltet, Netz) als „fehler“', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await linkAnfordern(auth(async () => ({ error: { status: 422, code: 'email_provider_disabled' } })), 'x@example.org', '/')).toEqual({ ergebnis: 'fehler' });
    expect(await linkAnfordern(auth(async () => { throw new Error('offline'); }), 'x@example.org', '/')).toEqual({ ergebnis: 'fehler' });
  });
});

describe('Hilfen', () => {
  it('Rückkehradresse ist die App ohne Hash und Query', () => {
    expect(rueckkehrAdresse({ origin: 'https://fv-sternschnuppe.github.io', pathname: '/admin-app/' })).toBe('https://fv-sternschnuppe.github.io/admin-app/');
  });

  it('Person aus der Sitzung', () => {
    expect(personAus({ user: { email: 'a@b.de' } })).toEqual({ email: 'a@b.de' });
    expect(personAus(null)).toBeNull();
    expect(personAus({ user: { email: null } })).toBeNull();
  });

  it('Kürzel aus der E-Mail-Adresse', () => {
    expect(kuerzel('carla.kasse@example.org')).toBe('CK');
    expect(kuerzel('ben_muster@example.org')).toBe('BM');
    expect(kuerzel('fv.sternschnuppe@web.de')).toBe('FS');
    expect(kuerzel('anna@example.org')).toBe('AN');
    expect(kuerzel('@example.org')).toBe('?');
  });
});

describe('Rückkehr aus dem Anmeldelink (routeAus)', () => {
  it('Token im Hash: Rückkehr', () => {
    expect(routeAus('#access_token=abc&type=magiclink')).toEqual({ seite: 'rueckkehr' });
  });

  it('Fehler im Hash: Anmeldeseite mit Grund', () => {
    expect(routeAus('#error=access_denied&error_code=otp_expired')).toEqual({ seite: 'anmelden', linkFehler: 'abgelaufen' });
    expect(routeAus('#error=server_error')).toEqual({ seite: 'anmelden', linkFehler: 'sonstiges' });
  });
});

describe('ziel (wer sieht was)', () => {
  const bereich = { seite: /** @type {const} */ ('bereich'), id: 'kasse' };
  const anmelden = { seite: /** @type {const} */ ('anmelden') };
  const rueckkehr = { seite: /** @type {const} */ ('rueckkehr') };
  const impressum = { seite: /** @type {const} */ ('impressum') };
  const unbekannt = { seite: /** @type {const} */ ('unbekannt'), pfad: 'x' };

  it('ohne Datenbank (Vorschau) ist alles sichtbar', () => {
    for (const r of [bereich, anmelden, rueckkehr, impressum, unbekannt]) expect(ziel(r, 'ohne-datenbank')).toEqual({ zeigen: true });
  });

  it('während die Sitzung geprüft wird: offene Seiten zeigen, sonst warten', () => {
    expect(ziel(anmelden, 'laedt')).toEqual({ zeigen: true });
    expect(ziel(impressum, 'laedt')).toEqual({ zeigen: true });
    expect(ziel(bereich, 'laedt')).toEqual({ zeigen: false, umleiten: null });
    expect(ziel(rueckkehr, 'laedt')).toEqual({ zeigen: false, umleiten: null });
  });

  it('abgemeldet: Bereiche und unbekannte Adressen führen zur Anmeldung', () => {
    expect(ziel(bereich, 'abgemeldet')).toEqual({ zeigen: false, umleiten: '#/anmelden' });
    expect(ziel(unbekannt, 'abgemeldet')).toEqual({ zeigen: false, umleiten: '#/anmelden' });
    expect(ziel(impressum, 'abgemeldet')).toEqual({ zeigen: true });
    expect(ziel(rueckkehr, 'abgemeldet')).toEqual({ zeigen: true });
  });

  it('angemeldet: Anmeldeseiten führen zur Übersicht', () => {
    expect(ziel(bereich, 'angemeldet')).toEqual({ zeigen: true });
    expect(ziel(unbekannt, 'angemeldet')).toEqual({ zeigen: true });
    for (const r of [anmelden, { seite: /** @type {const} */ ('gesendet') }, rueckkehr]) {
      expect(ziel(r, 'angemeldet')).toEqual({ zeigen: false, umleiten: '#/' });
    }
  });
});
