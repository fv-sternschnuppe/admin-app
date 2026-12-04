/*
 * Teilhabe-Fonds (F3a, ADR 0028): Kostenübernahmen für Kinder nach § 2 Abs. 3 ohne Namen. Rahmen eines Jahres
 * (optional, F62), zugesagt, Rest, ob sich eine Zusage im Rahmen hält, mögliche Schritte je Stand und Recht,
 * „Bestätigung fehlt“ (F63), Summen eines Jahres. Reine Funktionen ohne DOM; die Datenbank prüft dasselbe
 * (intern.kostenuebernahme_pruefen, intern.teilhabe_rahmen_pruefen).
 */

/**
 * @typedef {'zugesagt' | 'bezahlt' | 'zurueckgezogen'} TeilhabeStand
 * @typedef {'ausflug' | 'projekt' | 'bildungsangebot'} TeilhabeArt
 * @typedef {'aendern' | 'zurueckziehen' | 'bezahlt' | 'loesen'} TeilhabeSchritt
 * @typedef {{ id?: string, datum: string, betrag: number, kinder: number, stand: TeilhabeStand }} Kostenuebernahme
 */

/** Arten der Angebote nach § 2 Abs. 3 (Ausflüge, Projekte, sonstige Bildungsangebote) */
export const ARTEN = /** @type {const} */ (['ausflug', 'projekt', 'bildungsangebot']);

/** Jahr einer Kostenübernahme: das Jahr des Angebots @param {{ datum: string }} k */
export const jahrVon = k => Number(k.datum.slice(0, 4));

/**
 * Rahmen eines Jahres: Summe der Beschlüsse (der erste setzt ihn, weitere erhöhen ihn); null, wenn keiner beschlossen
 * ist – der Rahmen ist optional (F62).
 * Satzung: § 2 Abs. 3, § 7 Abs. 5
 * @param {{ jahr: number, betrag: number }[]} beschluesse
 * @param {number} jahr
 * @returns {number | null}
 */
export function rahmen(beschluesse, jahr) {
  const im = beschluesse.filter(r => r.jahr === jahr);
  return im.length ? im.reduce((s, r) => s + r.betrag, 0) : null;
}

/**
 * Zugesagt in einem Jahr: alle nicht zurückgezogenen Kostenübernahmen (zugesagt und bezahlt), ohne `ohne` (beim Ändern).
 * Satzung: § 2 Abs. 3
 * @param {Kostenuebernahme[]} liste
 * @param {number} jahr
 * @param {string} [ohne]
 */
export const zugesagt = (liste, jahr, ohne) =>
  liste.filter(k => k.stand !== 'zurueckgezogen' && jahrVon(k) === jahr && k.id !== ohne).reduce((s, k) => s + k.betrag, 0);

/**
 * Rest im Rahmen; null ohne Rahmen (dann keine Obergrenze, F62).
 * Satzung: § 2 Abs. 3
 * @param {number | null} r Rahmen
 * @param {number} zu zugesagt
 */
export const rest = (r, zu) => (r === null ? null : r - zu);

/**
 * Hält sich eine Zusage im Rahmen? Ohne Rahmen immer (F62); mit Rahmen höchstens der Rest – mehr nur mit einem Beschluss
 * zur Erhöhung (wie F58).
 * Satzung: § 2 Abs. 3, § 7 Abs. 5
 * @param {number | null} restImRahmen
 * @param {number} betrag Cent
 */
export const imRahmen = (restImRahmen, betrag) => restImRahmen === null || betrag <= restImRahmen;

/**
 * Darf ein Beschluss zum Rahmen gelöscht werden (Fehleingabe)? Bleibt ein Rahmen, muss er die Zusagen decken; bleibt
 * keiner, gibt es keine Obergrenze mehr (F62).
 * Satzung: § 2 Abs. 3
 * @param {{ id: string, jahr: number, betrag: number }[]} beschluesse
 * @param {string} id
 * @param {number} zu zugesagt im Jahr des Beschlusses
 */
export function rahmenLoeschbar(beschluesse, id, zu) {
  const b = beschluesse.find(r => r.id === id);
  if (!b) return false;
  const uebrig = beschluesse.filter(r => r.jahr === b.jahr && r.id !== id);
  return uebrig.length === 0 || uebrig.reduce((s, r) => s + r.betrag, 0) >= zu;
}

/**
 * Mögliche Schritte: ändern und zurückziehen jede Zusage ohne Zahlung (jedes Vorstandsmitglied, F61); als bezahlt
 * eintragen und die Zahlung lösen nur der Kassenwart; zurückgezogen ist endgültig.
 * Satzung: § 2 Abs. 3, § 7 Abs. 2
 * @param {TeilhabeStand} stand
 * @param {{ vorstand: boolean, kassenwart: boolean }} recht
 * @returns {TeilhabeSchritt[]}
 */
export function schritte(stand, recht) {
  if (!recht.vorstand) return [];
  if (stand === 'zugesagt') return [...(recht.kassenwart ? /** @type {TeilhabeSchritt[]} */ (['bezahlt']) : []), 'aendern', 'zurueckziehen'];
  if (stand === 'bezahlt' && recht.kassenwart) return ['loesen'];
  return [];
}

/**
 * Fehlt die Bestätigung der Kita-Leitung (F63)? Bei bezahlten Kostenübernahmen, deren Ausgabe keinen solchen Beleg hat –
 * ein Hinweis, keine Sperre.
 * Satzung: § 2 Abs. 3
 * @param {{ stand: TeilhabeStand, buchung_id: string | null }} k
 * @param {Set<string>} bestaetigt Buchungen mit Beleg der Art „Bestätigung der Kita-Leitung“
 */
export const bestaetigungFehlt = (k, bestaetigt) => k.stand === 'bezahlt' && !!k.buchung_id && !bestaetigt.has(k.buchung_id);

/**
 * Summen eines Jahres für Kacheln und Liste: zugesagt (inkl. bezahlt), davon noch nicht bezahlt, Anzahl, Kinder.
 * Satzung: § 2 Abs. 3
 * @param {Kostenuebernahme[]} liste
 * @param {number} jahr
 */
export function summen(liste, jahr) {
  const im = liste.filter(k => k.stand !== 'zurueckgezogen' && jahrVon(k) === jahr);
  return {
    betrag: im.reduce((s, k) => s + k.betrag, 0),
    offen: im.filter(k => k.stand === 'zugesagt').reduce((s, k) => s + k.betrag, 0),
    anzahl: im.length,
    kinder: im.reduce((s, k) => s + k.kinder, 0),
  };
}
