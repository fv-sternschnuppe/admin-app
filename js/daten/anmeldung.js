/*
 * Anmeldung über Supabase Auth (ADR 0004): Anmeldelink per E-Mail, nur für eingeladene Konten, Abmelden, Sitzung.
 * Die Oberfläche verrät nie, ob eine Adresse eingeladen ist (die Auth-API selbst schon – Restrisiko, ADR 0004).
 *
 * Verfahren „token_hash“: Der Link in der Mail führt direkt in die App (#/anmelden/link?token_hash=…&type=…);
 * erst ein Klick auf „Jetzt anmelden“ löst ihn mit verifyOtp ein. So stehen keine Zugangs-Token in URL oder
 * Browserverlauf, Mail-Scanner verbrauchen den Link nicht, und er funktioniert auch auf einem anderen Gerät.
 */

/**
 * @typedef {{ id: string, email: string }} Person
 * @typedef {{ ergebnis: 'gesendet' } | { ergebnis: 'zu-viele' } | { ergebnis: 'fehler' }} LinkErgebnis
 * @typedef {'email' | 'invite'} LinkArt
 * @typedef {{ ergebnis: 'angemeldet' } | { ergebnis: 'abgelaufen' } | { ergebnis: 'fehler' }} EinloeseErgebnis
 */

/**
 * Minimale Schnittstelle von supabase.auth, die hier gebraucht wird (erleichtert Tests).
 * @typedef {{
 *   signInWithOtp: (p: { email: string, options: { shouldCreateUser: boolean } }) => PromiseLike<{ error: any }>,
 *   verifyOtp: (p: { token_hash: string, type: LinkArt }) => PromiseLike<{ error: any }>,
 * }} AuthSchnittstelle
 */

/** Antworten, die nach außen wie „gesendet“ aussehen müssen, weil sie nur bei bestimmten Adressen vorkommen */
const WIE_GESENDET = new Set([
  'otp_disabled', 'signup_disabled', 'user_not_found', // nicht eingeladen (Selbstregistrierung aus)
  'over_email_send_rate_limit', // Sendesperre je Konto (60 s) – gibt es nur für eingeladene Adressen
]);

/**
 * Anmeldelink anfordern. Unbekannte Adressen melden „gesendet“ wie bekannte. „Zu viele Versuche“ nur bei der
 * Grenze je Anschluss (gilt für alle Adressen gleich).
 * @param {Pick<AuthSchnittstelle, 'signInWithOtp'>} auth
 * @param {string} email
 * @returns {Promise<LinkErgebnis>}
 */
export async function linkAnfordern(auth, email) {
  try {
    const { error } = await auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: false } });
    if (!error || WIE_GESENDET.has(error.code)) return { ergebnis: 'gesendet' };
    if (error.code === 'over_request_rate_limit') return { ergebnis: 'zu-viele' };
    console.warn('Anmeldelink konnte nicht angefordert werden', error.code ?? error.status);
    return { ergebnis: 'fehler' };
  } catch (e) {
    console.warn('Anmeldelink konnte nicht angefordert werden', e instanceof Error ? e.name : typeof e);
    return { ergebnis: 'fehler' };
  }
}

/**
 * Link aus der Mail einlösen.
 * @param {Pick<AuthSchnittstelle, 'verifyOtp'>} auth
 * @param {string} tokenHash
 * @param {LinkArt} art
 * @returns {Promise<EinloeseErgebnis>}
 */
export async function linkEinloesen(auth, tokenHash, art) {
  try {
    const { error } = await auth.verifyOtp({ token_hash: tokenHash, type: art });
    if (!error) return { ergebnis: 'angemeldet' };
    if (error.code === 'otp_expired' || error.status === 403) return { ergebnis: 'abgelaufen' };
    console.warn('Anmeldelink konnte nicht eingelöst werden', error.code ?? error.status);
    return { ergebnis: 'fehler' };
  } catch (e) {
    console.warn('Anmeldelink konnte nicht eingelöst werden', e instanceof Error ? e.name : typeof e);
    return { ergebnis: 'fehler' };
  }
}

/**
 * Person aus der Sitzung (nur, was die Oberfläche braucht).
 * @param {{ user?: { id?: string, email?: string | null } } | null | undefined} sitzung
 * @returns {Person | null}
 */
export function personAus(sitzung) {
  const id = sitzung?.user?.id;
  const email = sitzung?.user?.email;
  return id && email ? { id, email } : null;
}

/**
 * Kürzel für die mobile Kopfzeile aus Name oder E-Mail-Adresse, z. B. „Carla Kasse“ bzw. „carla.kasse@…“ → „CK“.
 * @param {string} text
 * @returns {string}
 */
export function kuerzel(text) {
  const teile = text.split('@')[0].split(/[._\s-]+/).filter(Boolean);
  const k = teile.length > 1 ? teile[0][0] + teile[1][0] : (teile[0] ?? '?').slice(0, 2);
  return k.toUpperCase();
}
