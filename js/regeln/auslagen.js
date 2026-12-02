/*
 * Auslagenersatz (K4a, ADR 0020): Stand eines Antrags, wer freigeben, ablehnen, zurückziehen und erstatten darf,
 * Gegenpartei der Erstattungsbuchung. Reine Funktionen ohne DOM; die Datenbank prüft dasselbe (intern.auslage_*,
 * Trigger auslagen_unveraenderlich).
 */

/**
 * @typedef {{ fuer_mitglied_id: string | null, eingereicht_von_mitglied: string, freigegeben_am: string | null,
 *   abgelehnt_am: string | null, zurueckgezogen_am: string | null, erstattet_am: string | null }} AuslageKurz
 * @typedef {'offen' | 'freigegeben' | 'erstattet' | 'abgelehnt' | 'zurueckgezogen'} Stand
 */

/** Längster Name in der Gegenpartei (70 Zeichen mit „ (Auslagenersatz)“) */
const NAME_MAX = 53;

/**
 * Stand eines Antrags: offen (wartet auf Freigabe) → freigegeben → erstattet; daneben abgelehnt, zurückgezogen.
 * Satzung: § 7 Abs. 8
 * @param {AuslageKurz} a
 * @returns {Stand}
 */
export function stand(a) {
  if (a.erstattet_am) return 'erstattet';
  if (a.freigegeben_am) return 'freigegeben';
  if (a.abgelehnt_am) return 'abgelehnt';
  if (a.zurueckgezogen_am) return 'zurueckgezogen';
  return 'offen';
}

/**
 * Darf ein Vorstandsmitglied den Antrag freigeben oder ablehnen? Nur offene Anträge, nie für sich selbst und nie, wer
 * den Antrag erfasst hat (Vier-Augen-Prinzip nach Konzept 2.3 und F34); ohne eigenes Mitglied nie.
 * Satzung: § 7 Abs. 8
 * @param {AuslageKurz} a
 * @param {string | null | undefined} ich eigenes Mitglied
 * @param {boolean} vorstand hat ein aktuelles Vorstandsamt
 */
export const darfEntscheiden = (a, ich, vorstand) =>
  vorstand && !!ich && stand(a) === 'offen' && ich !== a.eingereicht_von_mitglied && ich !== a.fuer_mitglied_id;

/**
 * Warum nicht entscheiden? Für den Hinweis am Antrag.
 * Satzung: § 7 Abs. 8
 * @param {AuslageKurz} a
 * @param {string | null | undefined} ich
 * @returns {null | 'eigener' | 'erfasst'} null = kein Hinderungsgrund aus der Person
 */
export function entscheidenHindernis(a, ich) {
  if (ich && ich === a.fuer_mitglied_id) return 'eigener';
  if (ich && ich === a.eingereicht_von_mitglied) return 'erfasst';
  return null;
}

/**
 * Darf die Person den Antrag zurückziehen? Nur wer ihn erfasst hat, solange er offen ist (Konzept 2.3, ADR 0020).
 * Satzung: § 7 Abs. 8
 * @param {AuslageKurz} a
 * @param {string | null | undefined} ich
 */
export const darfZurueckziehen = (a, ich) => !!ich && ich === a.eingereicht_von_mitglied && stand(a) === 'offen';

/**
 * Kann der Kassenwart erstatten? Nur freigegebene, noch nicht erstattete Anträge (auch den eigenen – die Freigabe hat
 * ein anderes Vorstandsmitglied erteilt).
 * Satzung: § 7 Abs. 8
 * @param {AuslageKurz} a
 */
export const erstattbar = a => stand(a) === 'freigegeben';

/**
 * Gegenpartei der Erstattungsbuchung: „<Name> (Auslagenersatz)“, höchstens 70 Zeichen (wie intern.auslage_erstatten;
 * Konzept 2.3).
 * @param {string} name
 */
export const gegenpartei = name => `${name.trim().slice(0, NAME_MAX)} (Auslagenersatz)`;
