/*
 * Beschlüsse des Vorstands nach Satzung § 7 Abs. 5 – reine Funktion ohne DOM (wie intern.vorstand_beschlossen in SQL).
 */

/**
 * Ist ein Vorstandsbeschluss gefasst? Einfache Mehrheit der abgegebenen gültigen Stimmen; Enthaltungen gelten als
 * ungültig. Bei Stimmengleichheit entscheidet die Stimme des Vorsitzenden, bei dessen Abwesenheit die des
 * stellvertretenden Vorsitzenden (`stichentscheid`: diese Stimme war Ja). Ohne gültige Stimme kein Beschluss.
 * Satzung: § 7 Abs. 5
 * @param {{ ja: number, nein: number, stichentscheid?: boolean }} stimmen
 */
export function vorstandBeschlossen({ ja, nein, stichentscheid = false }) {
  if (!Number.isInteger(ja) || !Number.isInteger(nein) || ja < 0 || nein < 0 || ja + nein === 0) return false;
  return ja > nein || (ja === nein && stichentscheid);
}
