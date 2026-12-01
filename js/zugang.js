/*
 * Welche Seite wird gezeigt (ADR 0004): Ohne Anmeldung nur Anmeldung, Impressum, Datenschutz und „Mitglied werden“
 * (öffentliches Formular, ADR 0012).
 * Ohne eingerichtetes Supabase (lokale Vorschau) ist alles sichtbar. Ohne DOM, getestet.
 *
 * NUR NAVIGATION, KEIN ZUGRIFFSSCHUTZ: Daten schützt allein RLS in der Datenbank (Konzept 3.1, ADR 0006).
 * „angemeldet“ heißt nur: gültige Sitzung irgendeines eingeladenen Kontos – Policies nie pauschal an
 * `authenticated` vergeben.
 */

/**
 * @typedef {'laedt' | 'abgemeldet' | 'angemeldet' | 'ohne-datenbank'} Zugang
 */

/** Seiten, die ohne Anmeldung erreichbar sind */
const OFFEN = new Set(['anmelden', 'gesendet', 'link', 'impressum', 'datenschutz', 'beitreten', 'beitreten-gesendet', 'beitreten-datenschutz']);
/** Öffentliche Seiten, die auch Angemeldete sehen */
const IMMER = new Set(['impressum', 'datenschutz', 'beitreten', 'beitreten-gesendet', 'beitreten-datenschutz']);

/**
 * Ziel für eine Route: dieselbe Route oder eine Umleitung (Hash).
 * @param {import('./route.js').Route} r
 * @param {Zugang} zugang
 * @param {'laedt' | 'ja' | 'nein'} [verwaltung] Darf die Person die Verwaltungsbereiche sehen (Vorstand, Administrator)?
 *   Ohne Verwaltung nur Übersicht, Impressum, Datenschutz.
 * @returns {{ zeigen: true } | { zeigen: false, umleiten: string | null }}
 *   umleiten = null: noch warten (Sitzung bzw. Rolle wird geprüft)
 */
export function ziel(r, zugang, verwaltung = 'ja') {
  if (zugang === 'ohne-datenbank') return { zeigen: true };
  if (zugang === 'laedt') return OFFEN.has(r.seite) ? { zeigen: true } : { zeigen: false, umleiten: null };
  if (zugang === 'abgemeldet') return OFFEN.has(r.seite) ? { zeigen: true } : { zeigen: false, umleiten: '#/anmelden' };
  // angemeldet: Anmeldeseiten führen zur Übersicht
  if (r.seite === 'anmelden' || r.seite === 'gesendet' || r.seite === 'link') return { zeigen: false, umleiten: '#/' };
  const nurUebersicht = IMMER.has(r.seite) || (r.seite === 'bereich' && r.id === 'uebersicht');
  if (verwaltung === 'ja' || nurUebersicht) return { zeigen: true };
  return verwaltung === 'laedt' ? { zeigen: false, umleiten: null } : { zeigen: false, umleiten: '#/' };
}
