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
/** Längste E-Mail-Adresse (RFC 5321) */
const MAX_EMAIL = 254;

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
  'konto-vorhanden': 409,
  'adresse-geaendert': 409,
  'zu-viele': 429,
  'fehler': 500,
});

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Eingabe prüfen: JSON `{ "mitglied_id": "<uuid>", "email": "<bestätigte Adresse>" }`, sonst nichts. Die Adresse ist
 * die, die im Dialog bestätigt wurde – weicht sie von der gespeicherten ab, wird nicht eingeladen (adresse-geaendert).
 * @param {string} text Rohinhalt der Anfrage
 * @returns {{ mitgliedId: string, email: string } | { fehler: 'ungueltig' }}
 */
export function eingabe(text) {
  if (text.length > MAX_LAENGE) return { fehler: 'ungueltig' };
  try {
    const daten = JSON.parse(text);
    if (!daten || typeof daten !== 'object' || Array.isArray(daten)) return { fehler: 'ungueltig' };
    if (Object.keys(daten).length !== 2) return { fehler: 'ungueltig' };
    const { mitglied_id: id, email } = daten;
    if (typeof id !== 'string' || !UUID.test(id)) return { fehler: 'ungueltig' };
    if (typeof email !== 'string' || email.length > MAX_EMAIL || !EMAIL.test(email)) return { fehler: 'ungueltig' };
    return { mitgliedId: id.toLowerCase(), email };
  } catch {
    return { fehler: 'ungueltig' };
  }
}

/** @param {string | null | undefined} a @param {string | null | undefined} b */
export const gleicheAdresse = (a, b) => !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();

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
 * - bestätigte Adresse weicht von der gespeicherten ab → nichts (adresse-geaendert, Seite neu laden)
 * @param {{
 *   email: string,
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
  if (!lage.mitglied.email) return { fehler: 'keine-email' };
  if (!gleicheAdresse(lage.email, lage.mitglied.email)) return { fehler: 'adresse-geaendert' };
  if (lage.profil) return { aktion: 'erneut' };
  return { aktion: 'neu' };
}

/**
 * @typedef {{ status: number, daten: any }} Antwort
 * @typedef {{
 *   lies: (pfad: string) => Promise<any[]>,
 *   konto: (userId: string) => Promise<{ email?: string } | null>,
 *   einladen: (email: string) => Promise<Antwort>,
 *   anlegen: (tabelle: string, zeile: object) => Promise<Antwort>,
 *   loeschen: (pfad: string) => Promise<void>,
 * }} Dienste
 * `lies` liest mit dem Token der aufrufenden Person (RLS), alles andere mit dem service_role-Schlüssel.
 */

/** @param {Antwort} r @param {string} was */
function pruefe(r, was) {
  if (r.status >= 300) throw new Error(`${was}: HTTP ${r.status} ${r.daten?.error_code ?? r.daten?.code ?? ''}`.trim());
  return r.daten;
}

/**
 * Ablauf einer Einladung. Das Protokoll wird VOR dem Versand geschrieben (parallele Aufrufe zählen für die Grenzen mit)
 * und bei einem Fehlschlag des Versands wieder entfernt. Bestehende Konten werden nie automatisch verknüpft
 * (konto-vorhanden) – das macht der Administrator per SQL (docs/dev/SUPABASE.md).
 * @param {Dienste} d
 * @param {{ mitgliedId: string, email: string }} e geprüfte Eingabe
 * @param {string} ichId Konto der einladenden Person
 * @param {Date} jetzt
 * @returns {Promise<{ ergebnis: 'eingeladen' } | { fehler: keyof typeof STATUS }>}
 */
export async function ablauf(d, e, ichId, jetzt) {
  const id = encodeURIComponent(e.mitgliedId);
  const vorEinerStunde = encodeURIComponent(new Date(jetzt.getTime() - 3600_000).toISOString());
  const [mitglieder, aemter, profile, zaehler, letzte] = await Promise.all([
    d.lies(`/rest/v1/mitglieder?select=email,ausgetreten_am&id=eq.${id}`),
    d.lies(`/rest/v1/aemter?select=von,bis&mitglied_id=eq.${id}`),
    d.lies(`/rest/v1/profile?select=user_id,konto_aktiv_seit&mitglied_id=eq.${id}`),
    d.lies(`/rest/v1/einladungen?select=id&eingeladen_von=eq.${encodeURIComponent(ichId)}&eingeladen_am=gte.${vorEinerStunde}`),
    d.lies(`/rest/v1/einladungen?select=eingeladen_am&mitglied_id=eq.${id}&order=eingeladen_am.desc&limit=1`),
  ]);
  const mitglied = mitglieder[0] ?? null;
  const profil = profile[0] ?? null;
  const plan = entscheide({
    email: e.email, mitglied, aemter, profil, einladungenLetzteStunde: zaehler.length,
    letzteEinladungMitglied: letzte[0]?.eingeladen_am ?? null, jetzt, heute: heuteBerlin(jetzt),
  });
  if ('fehler' in plan) return plan;

  let ziel = mitglied.email;
  if (plan.aktion === 'erneut') {
    // An die Adresse des bestehenden Kontos – und nur, wenn sie noch die des Mitglieds ist
    const konto = await d.konto(profil.user_id);
    if (!gleicheAdresse(konto?.email, mitglied.email)) return { fehler: 'konto-vorhanden' };
    ziel = konto.email;
  }

  const protokoll = pruefe(await d.anlegen('einladungen', { mitglied_id: e.mitgliedId, eingeladen_von: ichId }), 'protokollieren');
  const protokollId = encodeURIComponent(protokoll[0].id);
  const versand = await d.einladen(ziel);
  if (versand.status >= 300) {
    await d.loeschen(`/rest/v1/einladungen?id=eq.${protokollId}`);
    // Bestätigtes Konto mit dieser Adresse gibt es schon (z. B. Administrator): nicht automatisch verknüpfen
    if (versand.daten?.error_code === 'email_exists') return { fehler: 'konto-vorhanden' };
    pruefe(versand, 'einladen');
  }
  if (plan.aktion === 'neu') {
    const verknuepfung = await d.anlegen('profile', { user_id: versand.daten.id, mitglied_id: e.mitgliedId });
    // Unbestätigtes Konto, das schon einem anderen Mitglied gehört (Einladung ging an dieselbe Adresse)
    if (verknuepfung.status === 409) return { fehler: 'konto-vorhanden' };
    pruefe(verknuepfung, 'verknüpfen');
  }
  return { ergebnis: 'eingeladen' };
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
