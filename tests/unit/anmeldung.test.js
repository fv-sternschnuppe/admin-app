import { afterEach, describe, expect, it, vi } from 'vitest';
import { kuerzel, linkAnfordern, linkEinloesen, personAus } from '../../js/daten/anmeldung.js';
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
    verifyOtp: (/** @type {any} */ p) => { aufrufe.push(p); return antwort(); },
  };
}

describe('linkAnfordern', () => {
  afterEach(() => vi.restoreAllMocks());

  it('fordert den Link ohne neue Konten an', async () => {
    const a = auth(async () => ({ error: null }));
    expect(await linkAnfordern(a, ' carla.kasse@example.org ')).toEqual({ ergebnis: 'gesendet' });
    expect(a.aufrufe[0]).toEqual({ email: 'carla.kasse@example.org', options: { shouldCreateUser: false } });
  });

  it.each(['otp_disabled', 'signup_disabled', 'user_not_found'])('verrät nicht, dass eine Adresse nicht eingeladen ist (%s)', async code => {
    expect(await linkAnfordern(auth(async () => ({ error: { status: 422, code } })), 'x@example.org')).toEqual({ ergebnis: 'gesendet' });
  });

  it('verrät nicht über die Sendesperre je Konto (gibt es nur für eingeladene Adressen)', async () => {
    expect(await linkAnfordern(auth(async () => ({ error: { status: 429, code: 'over_email_send_rate_limit' } })), 'x@example.org')).toEqual({ ergebnis: 'gesendet' });
  });

  it('meldet zu viele Versuche vom Anschluss (gilt für alle Adressen)', async () => {
    expect(await linkAnfordern(auth(async () => ({ error: { status: 429, code: 'over_request_rate_limit' } })), 'x@example.org')).toEqual({ ergebnis: 'zu-viele' });
  });

  it('meldet sonstige Fehler (z. B. E-Mail-Anmeldung abgeschaltet, Netz) als „fehler“', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await linkAnfordern(auth(async () => ({ error: { status: 422, code: 'email_provider_disabled' } })), 'x@example.org')).toEqual({ ergebnis: 'fehler' });
    expect(await linkAnfordern(auth(async () => ({ error: { status: 429 } })), 'x@example.org')).toEqual({ ergebnis: 'fehler' });
    expect(await linkAnfordern(auth(async () => { throw new Error('offline'); }), 'x@example.org')).toEqual({ ergebnis: 'fehler' });
    expect(await linkAnfordern(auth(async () => { throw 'kaputt'; }), 'x@example.org')).toEqual({ ergebnis: 'fehler' });
  });
});

describe('linkEinloesen', () => {
  afterEach(() => vi.restoreAllMocks());

  it('löst Anmeldelink und Einladung mit token_hash ein', async () => {
    const a = auth(async () => ({ error: null }));
    expect(await linkEinloesen(a, 'h1', 'email')).toEqual({ ergebnis: 'angemeldet' });
    expect(await linkEinloesen(a, 'h2', 'invite')).toEqual({ ergebnis: 'angemeldet' });
    expect(a.aufrufe).toEqual([{ token_hash: 'h1', type: 'email' }, { token_hash: 'h2', type: 'invite' }]);
  });

  it('erkennt abgelaufene oder benutzte Links', async () => {
    expect(await linkEinloesen(auth(async () => ({ error: { status: 403, code: 'otp_expired' } })), 'h', 'email')).toEqual({ ergebnis: 'abgelaufen' });
    expect(await linkEinloesen(auth(async () => ({ error: { status: 403 } })), 'h', 'email')).toEqual({ ergebnis: 'abgelaufen' });
  });

  it('meldet sonstige Fehler', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await linkEinloesen(auth(async () => ({ error: { status: 500, code: 'unexpected_failure' } })), 'h', 'email')).toEqual({ ergebnis: 'fehler' });
    expect(await linkEinloesen(auth(async () => { throw new Error('offline'); }), 'h', 'email')).toEqual({ ergebnis: 'fehler' });
    expect(await linkEinloesen(auth(async () => { throw 'kaputt'; }), 'h', 'email')).toEqual({ ergebnis: 'fehler' });
  });
});

describe('Hilfen', () => {
  it('Person aus der Sitzung', () => {
    expect(personAus({ user: { id: 'u1', email: 'a@b.de' } })).toEqual({ id: 'u1', email: 'a@b.de' });
    expect(personAus(null)).toBeNull();
    expect(personAus({ user: { id: 'u1', email: null } })).toBeNull();
    expect(personAus({ user: { email: 'a@b.de' } })).toBeNull();
  });

  it('Kürzel aus der E-Mail-Adresse', () => {
    expect(kuerzel('carla.kasse@example.org')).toBe('CK');
    expect(kuerzel('ben_muster@example.org')).toBe('BM');
    expect(kuerzel('fv.beispiel@example.org')).toBe('FB');
    expect(kuerzel('anna@example.org')).toBe('AN');
    expect(kuerzel('@example.org')).toBe('?');
    expect(kuerzel('Carla Kasse')).toBe('CK');
    expect(kuerzel('Bäckerei Krümel GmbH')).toBe('BK');
  });
});

describe('Anmeldelink aus der Mail (routeAus)', () => {
  it('liest token_hash und Art', () => {
    expect(routeAus('#/anmelden/link?token_hash=abc&type=email')).toEqual({ seite: 'link', tokenHash: 'abc', art: 'email' });
    expect(routeAus('#/anmelden/link?token_hash=abc&type=invite')).toEqual({ seite: 'link', tokenHash: 'abc', art: 'invite' });
  });

  it('unbekannte Art gilt als Anmeldelink, fehlender Token als leer', () => {
    expect(routeAus('#/anmelden/link?token_hash=abc&type=magiclink')).toEqual({ seite: 'link', tokenHash: 'abc', art: 'email' });
    expect(routeAus('#/anmelden/link')).toEqual({ seite: 'link', tokenHash: '', art: 'email' });
  });

  it('Abfrage hinter anderen Seiten wird ignoriert', () => {
    expect(routeAus('#/kasse?x=1')).toEqual({ seite: 'bereich', id: 'kasse' });
  });
});

describe('ziel (wer sieht was)', () => {
  const bereich = { seite: /** @type {const} */ ('bereich'), id: 'kasse' };
  const anmelden = { seite: /** @type {const} */ ('anmelden') };
  const link = { seite: /** @type {const} */ ('link'), tokenHash: 'h', art: /** @type {const} */ ('email') };
  const impressum = { seite: /** @type {const} */ ('impressum') };
  const unbekannt = { seite: /** @type {const} */ ('unbekannt'), pfad: 'x' };

  it('ohne Datenbank (Vorschau) ist alles sichtbar', () => {
    for (const r of [bereich, anmelden, link, impressum, unbekannt]) expect(ziel(r, 'ohne-datenbank')).toEqual({ zeigen: true });
  });

  it('während die Sitzung geprüft wird: offene Seiten zeigen, sonst warten', () => {
    expect(ziel(anmelden, 'laedt')).toEqual({ zeigen: true });
    expect(ziel(impressum, 'laedt')).toEqual({ zeigen: true });
    expect(ziel(link, 'laedt')).toEqual({ zeigen: true });
    expect(ziel(bereich, 'laedt')).toEqual({ zeigen: false, umleiten: null });
  });

  it('angemeldet ohne Verwaltung (Mitglied ohne Amt): nur Übersicht, Impressum, Datenschutz', () => {
    const uebersicht = { seite: /** @type {const} */ ('bereich'), id: 'uebersicht' };
    expect(ziel(uebersicht, 'angemeldet', 'nein')).toEqual({ zeigen: true });
    expect(ziel(impressum, 'angemeldet', 'nein')).toEqual({ zeigen: true });
    expect(ziel(bereich, 'angemeldet', 'nein')).toEqual({ zeigen: false, umleiten: '#/' });
    expect(ziel(unbekannt, 'angemeldet', 'nein')).toEqual({ zeigen: false, umleiten: '#/' });
    expect(ziel(bereich, 'angemeldet', 'laedt')).toEqual({ zeigen: false, umleiten: null });
    expect(ziel(uebersicht, 'angemeldet', 'laedt')).toEqual({ zeigen: true });
  });

  it('„Mitglied werden“ ist öffentlich – auch für Angemeldete ohne Verwaltung', () => {
    for (const seite of /** @type {const} */ (['beitreten', 'beitreten-gesendet', 'beitreten-datenschutz'])) {
      expect(ziel({ seite }, 'abgemeldet')).toEqual({ zeigen: true });
      expect(ziel({ seite }, 'laedt')).toEqual({ zeigen: true });
      expect(ziel({ seite }, 'angemeldet', 'nein')).toEqual({ zeigen: true });
    }
  });

  it('abgemeldet: Bereiche und unbekannte Adressen führen zur Anmeldung', () => {
    expect(ziel(bereich, 'abgemeldet')).toEqual({ zeigen: false, umleiten: '#/anmelden' });
    expect(ziel(unbekannt, 'abgemeldet')).toEqual({ zeigen: false, umleiten: '#/anmelden' });
    expect(ziel(impressum, 'abgemeldet')).toEqual({ zeigen: true });
    expect(ziel(link, 'abgemeldet')).toEqual({ zeigen: true });
  });

  it('angemeldet: Anmeldeseiten führen zur Übersicht', () => {
    expect(ziel(bereich, 'angemeldet')).toEqual({ zeigen: true });
    expect(ziel(unbekannt, 'angemeldet')).toEqual({ zeigen: true });
    for (const r of [anmelden, { seite: /** @type {const} */ ('gesendet') }, link]) {
      expect(ziel(r, 'angemeldet')).toEqual({ zeigen: false, umleiten: '#/' });
    }
  });
});
