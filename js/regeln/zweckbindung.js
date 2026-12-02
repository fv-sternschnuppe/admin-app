/*
 * Zweckbindung (K5a, ADR 0021): Rest einer Bindung, gebunden, frei verfügbar, Frist der zeitnahen Mittelverwendung
 * (Hinweis), ob eine Ausgabe zugeordnet werden kann, ob ein Beschluss gefasst ist, wann eine Erläuterung nötig ist.
 * Reine Funktionen ohne DOM; die Datenbank prüft dasselbe (intern.zweckbindung_*, intern.verwendung_pruefen).
 */
import { vorstandBeschlossen } from './vorstand.js';

/**
 * @typedef {{ id: string, art: 'spende' | 'beschluss', betrag: number, seit: string, aufgeloest_am: string | null }} BindungKurz
 * @typedef {{ zweckbindung_id: string, buchung_id: string, betrag: number, geloest_am: string | null }} VerwendungKurz
 * @typedef {'art' | 'storniert' | 'bereich' | 'datum' | 'rest' | 'ausgabe' | 'betrag'} ZuordnungHindernis
 */

/**
 * Verwendet: Summe der nicht gelösten Zuordnungen, deren Ausgabe nicht storniert ist.
 * Satzung: § 2 Abs. 4, § 3 Abs. 2
 * @param {string} bindung
 * @param {VerwendungKurz[]} verwendungen
 * @param {Set<string>} storniert Ausgaben mit Gegenbuchung
 */
export const verwendet = (bindung, verwendungen, storniert) =>
  verwendungen.filter(v => v.zweckbindung_id === bindung && v.geloest_am === null && !storniert.has(v.buchung_id)).reduce((s, v) => s + v.betrag, 0);

/**
 * Rest einer Bindung (0, wenn aufgelöst).
 * Satzung: § 2 Abs. 4
 * @param {BindungKurz} b
 * @param {VerwendungKurz[]} verwendungen
 * @param {Set<string>} storniert
 */
export const rest = (b, verwendungen, storniert) => (b.aufgeloest_am ? 0 : b.betrag - verwendet(b.id, verwendungen, storniert));

/**
 * Gebunden: Summe der Reste offener Bindungen.
 * Satzung: § 3 Abs. 2
 * @param {{ aufgeloest_am: string | null, rest: number }[]} bindungen
 */
export const gebunden = bindungen => bindungen.filter(b => !b.aufgeloest_am).reduce((s, b) => s + b.rest, 0);

/**
 * Frei verfügbar = Kontostände − gebunden (negativ: Bindungen nicht gedeckt).
 * Satzung: § 3 Abs. 2
 * @param {number} kontostaende Summe der Kontostände
 * @param {number} gebundenSumme
 */
export const frei = (kontostaende, gebundenSumme) => kontostaende - gebundenSumme;

/**
 * Verwenden bis (zeitnahe Mittelverwendung, § 55 Abs. 1 Nr. 5 AO): nur bei Spenden, 31.12. des zweiten Jahres nach dem
 * Zufluss; Beschlüsse sind Rücklagen (null). Nur ein Hinweis (ADR 0021, F37).
 * @param {Pick<BindungKurz, 'art' | 'seit'>} b
 * @returns {string | null} YYYY-MM-DD
 */
export const verwendenBis = b => (b.art === 'spende' ? `${Number(b.seit.slice(0, 4)) + 2}-12-31` : null);

/**
 * Läuft die Frist im laufenden Jahr ab (Hinweis)?
 * @param {Pick<BindungKurz, 'art' | 'seit' | 'aufgeloest_am'>} b
 * @param {string} heute YYYY-MM-DD
 */
export function fristBald(b, heute) {
  const bis = verwendenBis(b);
  return !b.aufgeloest_am && bis !== null && bis.slice(0, 4) <= heute.slice(0, 4);
}

/**
 * Lässt sich eine Ausgabe (mit Betrag) einer Bindung zuordnen? Nur offene Bindung, nicht stornierte Ausgabe im ideellen
 * Bereich oder Zweckbetrieb ab Beginn der Bindung, höchstens Rest bzw. noch nicht zugeordneter Teil der Ausgabe.
 * Satzung: § 3 Abs. 2
 * @param {{ bindung: BindungKurz, rest: number, buchung: { art: string, datum: string, betrag: number }, bereich: string | undefined,
 *   storniert: boolean, schonZugeordnet: number, betrag: number }} p
 * @returns {ZuordnungHindernis | null}
 */
export function zuordnungHindernis(p) {
  if (p.bindung.aufgeloest_am || p.buchung.art !== 'ausgabe') return 'art';
  if (p.storniert) return 'storniert';
  if (p.bereich !== 'ideell' && p.bereich !== 'zweckbetrieb') return 'bereich';
  if (p.buchung.datum < p.bindung.seit) return 'datum';
  if (!Number.isInteger(p.betrag) || p.betrag <= 0) return 'betrag';
  if (p.betrag > p.rest) return 'rest';
  if (p.betrag > -p.buchung.betrag - p.schonZugeordnet) return 'ausgabe';
  return null;
}

/**
 * Ist der Beschluss gefasst? Sitzung: einfache Mehrheit mit Stichentscheid (§ 7 Abs. 5); Umlauf: alle
 * Vorstandsmitglieder haben zugestimmt (§ 7 Abs. 7 – erfüllt beide Lesarten aus Konzept Kap. 9 Nr. 16, F21).
 * Satzung: § 7 Abs. 5, § 7 Abs. 7
 * @param {'sitzung' | 'umlauf'} verfahren
 * @param {{ ja: number, nein: number, stichentscheid?: boolean }} stimmen
 * @param {number} [vorstand] Zahl der Vorstandsmitglieder am Tag des Beschlusses (für den Umlauf)
 */
export function beschlussGefasst(verfahren, stimmen, vorstand) {
  if (verfahren === 'umlauf') return Number.isInteger(stimmen.ja) && stimmen.ja >= 1 && stimmen.ja === vorstand && stimmen.nein === 0 && !stimmen.stichentscheid;
  return vorstandBeschlossen(stimmen);
}

/**
 * Braucht die Auflösung eine Erläuterung? Bei „entfallen“ und immer, wenn noch ein Rest gebunden ist.
 * Satzung: § 2 Abs. 4
 * @param {'erfuellt' | 'entfallen' | 'fehler'} grund
 * @param {number} restBetrag
 */
export const erlaeuterungNoetig = (grund, restBetrag) => grund === 'entfallen' || restBetrag > 0;

/**
 * Braucht die Auflösung die Zustimmung des Spenders (Datum, Form) und eine Folge? Bei einer entfallenen Spende.
 * Satzung: § 2 Abs. 4
 * @param {'spende' | 'beschluss'} art
 * @param {'erfuellt' | 'entfallen' | 'fehler'} grund
 */
export const zustimmungNoetig = (art, grund) => art === 'spende' && grund === 'entfallen';
