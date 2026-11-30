/*
 * Datum und Uhrzeit für die Anzeige – immer in der Zeitzone des Vereins (Europe/Berlin). Ohne DOM, getestet.
 */

export const ZEITZONE = 'Europe/Berlin';

/**
 * Stunde (0–23) in Europe/Berlin.
 * @param {Date} zeitpunkt
 * @returns {number}
 */
export function stunde(zeitpunkt) {
  const teile = new Intl.DateTimeFormat('de-DE', { hour: 'numeric', hourCycle: 'h23', timeZone: ZEITZONE }).formatToParts(zeitpunkt);
  return Number(teile.find(t => t.type === 'hour')?.value);
}

/**
 * Begrüßung nach Tageszeit: bis 10:59 „Guten Morgen“, bis 17:59 „Guten Tag“, sonst „Guten Abend“.
 * @param {Date} zeitpunkt
 * @returns {string}
 */
export function begruessung(zeitpunkt) {
  const h = stunde(zeitpunkt);
  if (h >= 4 && h < 11) return 'Guten Morgen';
  if (h >= 11 && h < 18) return 'Guten Tag';
  return 'Guten Abend';
}

/**
 * Datum ausgeschrieben, z. B. „Sonntag, 29. November 2026“.
 * @param {Date} zeitpunkt
 * @returns {string}
 */
export function datumLang(zeitpunkt) {
  return new Intl.DateTimeFormat('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: ZEITZONE }).format(zeitpunkt);
}

/**
 * Geschäftsjahr = Kalenderjahr.
 *
 * Satzung: § 1 Abs. 4
 * @param {Date} zeitpunkt
 * @returns {number}
 */
export function geschaeftsjahr(zeitpunkt) {
  return Number(new Intl.DateTimeFormat('de-DE', { year: 'numeric', timeZone: ZEITZONE }).format(zeitpunkt));
}

/**
 * Datum als YYYY-MM-DD in Europe/Berlin (für Vergleiche mit Datumsspalten der Datenbank).
 * @param {Date} zeitpunkt
 * @returns {string}
 */
export function datumIso(zeitpunkt) {
  return new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: ZEITZONE }).format(zeitpunkt);
}

/**
 * Datum kurz, z. B. „22.11.2026“ – aus YYYY-MM-DD oder einem Zeitstempel (dann in Europe/Berlin).
 * @param {string} wert
 * @returns {string}
 */
export function datumKurz(wert) {
  const d = /^\d{4}-\d{2}-\d{2}$/.test(wert) ? new Date(`${wert}T12:00:00Z`) : new Date(wert);
  return new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: ZEITZONE }).format(d);
}
