/*
 * Ämter des Vorstands (Satzung § 7 Abs. 1) – gleiche Regeln wie intern.hat_amt in der Datenbank
 * (supabase/migrations/20261130200000_mitglieder_aemter.sql). Die Datenbank entscheidet über Rechte;
 * hier nur für die Anzeige. Ohne DOM, getestet.
 */

/** @typedef {'vorsitz' | 'stv_vorsitz' | 'kassenwart' | 'schriftwart'} Amt */
/** @typedef {{ amt: Amt, von: string, bis: string | null }} AmtZeit */

/** Bezeichnungen der Ämter (Satzung § 7 Abs. 1 a–d) */
export const AMT_NAMEN = Object.freeze({
  vorsitz: 'Vorsitz',
  stv_vorsitz: 'stellv. Vorsitz',
  kassenwart: 'Kassenwart',
  schriftwart: 'Schriftwart & Kassenprüfer',
});

/**
 * Amt, das ein Mitglied an einem Tag innehat (höchstens eines, ADR 0009).
 * Ein Amt gilt nur in der Amtszeit (von … bis, bis = null: bis zur Neuwahl) und endet mit der Mitgliedschaft.
 *
 * Satzung: § 7 Abs. 1
 * @param {readonly AmtZeit[]} aemter
 * @param {string | null} ausgetretenAm Austrittsdatum YYYY-MM-DD oder null
 * @param {string} heute YYYY-MM-DD (Europe/Berlin)
 * @returns {Amt | null}
 */
export function aktuellesAmt(aemter, ausgetretenAm, heute) {
  if (ausgetretenAm !== null && ausgetretenAm < heute) return null;
  const a = aemter.find(x => x.von <= heute && (x.bis === null || x.bis >= heute));
  return a ? a.amt : null;
}
