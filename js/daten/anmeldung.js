/*
 * Anmeldung über Supabase Auth (ADR 0004): Anmeldelink per E-Mail (Magic Link), nur für eingeladene Konten,
 * Abmelden, Sitzung. Antworten verraten nie, ob eine Adresse eingeladen ist.
 */

/**
 * @typedef {{ email: string }} Person
 * @typedef {{ ergebnis: 'gesendet' } | { ergebnis: 'zu-viele' } | { ergebnis: 'fehler' }} LinkErgebnis
 */

/**
 * Minimale Schnittstelle von supabase.auth, die hier gebraucht wird (erleichtert Tests).
 * @typedef {{
 *   signInWithOtp: (p: { email: string, options: { shouldCreateUser: boolean, emailRedirectTo: string } }) => PromiseLike<{ error: any }>,
 *   signOut: () => PromiseLike<{ error: any }>,
 * }} AuthSchnittstelle
 */

/**
 * Anmeldelink anfordern. Unbekannte Adressen (Selbstregistrierung ist aus) melden „gesendet“ wie bekannte,
 * damit niemand ausprobieren kann, welche Adressen eingeladen sind. Nur „zu viele Versuche“ wird unterschieden.
 * @param {AuthSchnittstelle} auth
 * @param {string} email
 * @param {string} rueckkehr Adresse der App, zu der der Link führt
 * @returns {Promise<LinkErgebnis>}
 */
export async function linkAnfordern(auth, email, rueckkehr) {
  try {
    const { error } = await auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: false, emailRedirectTo: rueckkehr } });
    if (!error) return { ergebnis: 'gesendet' };
    if (error.status === 429 || error.code === 'over_email_send_rate_limit' || error.code === 'over_request_rate_limit') {
      return { ergebnis: 'zu-viele' };
    }
    // Nicht eingeladen (Selbstregistrierung aus) – nach außen wie „gesendet“
    if (error.code === 'otp_disabled' || error.code === 'signup_disabled' || error.code === 'user_not_found') {
      return { ergebnis: 'gesendet' };
    }
    console.warn('Anmeldelink konnte nicht angefordert werden', error.code ?? error.status);
    return { ergebnis: 'fehler' };
  } catch (e) {
    console.warn('Anmeldelink konnte nicht angefordert werden', e);
    return { ergebnis: 'fehler' };
  }
}

/**
 * Adresse, zu der der Anmeldelink zurückführt: die App ohne Hash und Query (GitHub Pages: …/admin-app/).
 * @param {{ origin: string, pathname: string }} ort z. B. window.location
 * @returns {string}
 */
export function rueckkehrAdresse(ort) {
  return ort.origin + ort.pathname;
}

/**
 * Person aus der Sitzung (nur, was die Oberfläche braucht).
 * @param {{ user?: { email?: string | null } } | null | undefined} sitzung
 * @returns {Person | null}
 */
export function personAus(sitzung) {
  const email = sitzung?.user?.email;
  return email ? { email } : null;
}

/**
 * Kürzel für die mobile Kopfzeile aus der E-Mail-Adresse, z. B. „carla.kasse@…“ → „CK“.
 * @param {string} email
 * @returns {string}
 */
export function kuerzel(email) {
  const teile = email.split('@')[0].split(/[._-]+/).filter(Boolean);
  const k = teile.length > 1 ? teile[0][0] + teile[1][0] : (teile[0] ?? '?').slice(0, 2);
  return k.toUpperCase();
}
