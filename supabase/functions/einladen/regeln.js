/*
 * Regeln der Edge Function `einladen` (ADR 0010) – ohne Deno- und Netzwerkzugriff, damit sie mit Vitest
 * getestet werden können (tests/unit/einladen.test.js).
 */

/** Höchstens so viele Einladungen je einladender Person und Stunde */
export const GRENZE_PRO_STUNDE = 10;
/** Mindestabstand zwischen zwei Einladungen derselben Person (Minuten) */
export const ABSTAND_MINUTEN = 2;
/** Größte angenommene Anfrage (Bytes) */
export const MAX_LAENGE = 1024;

/** Ursprünge, von denen die App die Funktion aufrufen darf (CORS), wenn ERLAUBTE_URSPRUENGE fehlt */
export const STANDARD_URSPRUENGE = ['https://fv-sternschnuppe.github.io', 'http://127.0.0.1:5173', 'http://localhost:5173'];

/** HTTP-Status je Fehler (Antworttexte ohne interne Details) */
export const STATUS = Object.freeze({
  'nicht-angemeldet': 401,
  'nicht-berechtigt': 403,
  'ungueltig': 400,
  'unbekannt': 404,
  'kein-vorstand': 422,
  'keine-email': 422,
  'hat-konto': 409,
  'zu-viele': 429,
  'fehler': 500,
});

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Eingabe prüfen: JSON `{ "mitglied_id": "<uuid>" }`, sonst nichts.
 * @param {string} text Rohinhalt der Anfrage
 * @returns {{ mitgliedId: string } | { fehler: 'ungueltig' }}
 */
export function eingabe(text) {
  if (text.length > MAX_LAENGE) return { fehler: 'ungueltig' };
  try {
    const daten = JSON.parse(text);
    if (!daten || typeof daten !== 'object' || Array.isArray(daten)) return { fehler: 'ungueltig' };
    const schluessel = Object.keys(daten);
    if (schluessel.length !== 1 || typeof daten.mitglied_id !== 'string' || !UUID.test(daten.mitglied_id)) return { fehler: 'ungueltig' };
    return { mitgliedId: daten.mitglied_id.toLowerCase() };
  } catch {
    return { fehler: 'ungueltig' };
  }
}

/**
 * Hat das Mitglied heute ein Amt? (Satzung § 7 Abs. 1 – wie intern.hat_amt; Konten nur für den Vorstand, F1)
 * @param {{ von: string, bis: string | null }[]} aemter
 * @param {string | null} ausgetretenAm
 * @param {string} heute YYYY-MM-DD (Europe/Berlin)
 */
export function imAmt(aemter, ausgetretenAm, heute) {
  if (ausgetretenAm !== null && ausgetretenAm < heute) return false;
  return aemter.some(a => a.von <= heute && (a.bis === null || a.bis >= heute));
}

/**
 * Was ist zu tun?
 * - kein Konto verknüpft → neu einladen (an die E-Mail des Mitglieds)
 * - Konto verknüpft, Einladung nicht angenommen → erneut einladen (an die E-Mail DES KONTOS, nie an eine inzwischen
 *   geänderte Adresse – sonst ließe sich das Konto eines Amtsträgers in ein fremdes Postfach umleiten)
 * - Konto aktiv → nichts (hat-konto)
 * @param {{
 *   mitglied: { email: string | null, ausgetreten_am: string | null } | null,
 *   aemter: { von: string, bis: string | null }[],
 *   profil: { konto_aktiv_seit: string | null } | null,
 *   einladungenLetzteStunde: number,
 *   letzteEinladungMitglied: string | null,
 *   jetzt: Date,
 *   heute: string,
 * }} lage
 * @returns {{ aktion: 'neu' } | { aktion: 'erneut' } | { fehler: keyof typeof STATUS }}
 */
export function entscheide(lage) {
  if (!lage.mitglied) return { fehler: 'unbekannt' };
  if (!imAmt(lage.aemter, lage.mitglied.ausgetreten_am, lage.heute)) return { fehler: 'kein-vorstand' };
  if (lage.profil?.konto_aktiv_seit) return { fehler: 'hat-konto' };
  if (lage.einladungenLetzteStunde >= GRENZE_PRO_STUNDE) return { fehler: 'zu-viele' };
  if (lage.letzteEinladungMitglied && lage.jetzt.getTime() - new Date(lage.letzteEinladungMitglied).getTime() < ABSTAND_MINUTEN * 60_000) {
    return { fehler: 'zu-viele' };
  }
  if (lage.profil) return { aktion: 'erneut' };
  if (!lage.mitglied.email) return { fehler: 'keine-email' };
  return { aktion: 'neu' };
}

/**
 * CORS-Kopfzeilen: nur für erlaubte Ursprünge.
 * @param {string | null} ursprung Origin der Anfrage
 * @param {string[]} erlaubt
 * @returns {Record<string, string>}
 */
export function cors(ursprung, erlaubt) {
  const kopf = { 'Vary': 'Origin' };
  if (ursprung && erlaubt.includes(ursprung)) {
    Object.assign(kopf, {
      'Access-Control-Allow-Origin': ursprung,
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
      'Access-Control-Max-Age': '600',
    });
  }
  return kopf;
}

/**
 * Liste erlaubter Ursprünge aus der Umgebungsvariable (kommagetrennt).
 * @param {string | undefined} wert
 * @returns {string[]}
 */
export function ursprungsliste(wert) {
  const liste = (wert ?? '').split(',').map(s => s.trim()).filter(Boolean);
  return liste.length ? liste : STANDARD_URSPRUENGE;
}

/**
 * Datum YYYY-MM-DD in Europe/Berlin.
 * @param {Date} zeitpunkt
 */
export function heuteBerlin(zeitpunkt) {
  return new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Europe/Berlin' }).format(zeitpunkt);
}
