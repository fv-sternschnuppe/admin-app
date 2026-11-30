/*
 * Welche Seite darf wer sehen (ADR 0004): Ohne Anmeldung nur Anmeldung, Impressum und Datenschutz.
 * Ohne eingerichtetes Supabase (lokale Vorschau) ist alles sichtbar. Ohne DOM, getestet.
 */

/**
 * @typedef {'laedt' | 'abgemeldet' | 'angemeldet' | 'ohne-datenbank'} Zugang
 */

/** Seiten, die ohne Anmeldung erreichbar sind */
const OFFEN = new Set(['anmelden', 'gesendet', 'rueckkehr', 'impressum', 'datenschutz']);

/**
 * Ziel für eine Route: dieselbe Route oder eine Umleitung (Hash).
 * @param {import('./route.js').Route} r
 * @param {Zugang} zugang
 * @returns {{ zeigen: true } | { zeigen: false, umleiten: string | null }}
 *   umleiten = null: noch warten (Sitzung wird geprüft)
 */
export function ziel(r, zugang) {
  if (zugang === 'ohne-datenbank') return { zeigen: true };
  if (zugang === 'laedt') return OFFEN.has(r.seite) && r.seite !== 'rueckkehr' ? { zeigen: true } : { zeigen: false, umleiten: null };
  if (zugang === 'abgemeldet') return OFFEN.has(r.seite) ? { zeigen: true } : { zeigen: false, umleiten: '#/anmelden' };
  // angemeldet: Anmeldeseiten führen zur Übersicht
  if (r.seite === 'anmelden' || r.seite === 'gesendet' || r.seite === 'rueckkehr') return { zeigen: false, umleiten: '#/' };
  return { zeigen: true };
}
