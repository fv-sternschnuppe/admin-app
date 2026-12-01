/*
 * SEPA-Lastschrift (B5a, ADR 0017): erster Einzug nach der Aufnahme, Vorabinformation, Verfall eines Mandats. Reine
 * Funktionen ohne DOM; Beträge in Cent, Daten als YYYY-MM-DD (Europe/Berlin). Vorabinformation und Verfall folgen aus
 * dem SEPA-Regelwerk (nicht aus der Satzung); der Einzug zu Beginn des Beitragsjahres aus § 5 Abs. 3 mit Stundung (F23).
 */
import { beitragsjahr, einzugAm, plusMonate } from './beitrag.js';

/** Mindestfrist der Vorabinformation vor dem Einzug in Tagen (Mandat, Aufnahmebestätigung, Mockup B5) */
export const VORABINFORMATION_TAGE = 14;
/** Ein Mandat erlischt, wenn 36 Monate keine Lastschrift eingereicht wurde (SEPA-Regelwerk) */
export const MANDAT_VERFALL_MONATE = 36;

/** Tag plus n Tage @param {string} datum @param {number} n */
function plusTage(datum, n) {
  const d = new Date(`${datum}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/**
 * Erster Einzug mit Online-Mandat: zu Beginn des Beitragsjahres, aber frühestens am ersten Monatsersten, der mindestens
 * 14 Tage nach der Aushändigung der Aufnahmebestätigung (= Vorabinformation) liegt; später gilt der Einzug als
 * Stundung (F23).
 * Satzung: § 4 Abs. 2, § 5 Abs. 3
 * @param {string} beginn Beginn des Beitragsjahres (Monatserster)
 * @param {string} aushaendigungAm
 * @returns {string} Tag des ersten Einzugs (Monatserster)
 */
export function ersterEinzug(beginn, aushaendigungAm) {
  const frueh = plusTage(aushaendigungAm, VORABINFORMATION_TAGE);
  if (beginn >= frueh) return beginn;
  const erster = `${frueh.slice(0, 7)}-01`;
  return erster >= frueh ? erster : plusMonate(erster, 1);
}

/**
 * Darf ein Beitrag per Lastschrift eingezogen werden? Nur wenn die letzte Vorabinformation denselben Betrag und
 * Einzugsmonat nennt und mindestens 14 Tage vor dem Einzug mitgeteilt wurde.
 * @param {{ betrag: number, einzugsmonat: number, mitgeteiltAm: string } | null} vorab letzte Vorabinformation
 * @param {{ betrag: number, einzugAm: string }} einzug
 */
export function vorabinformiert(vorab, einzug) {
  return vorab !== null && vorab.betrag === einzug.betrag && vorab.einzugsmonat === Number(einzug.einzugAm.slice(5, 7))
    && plusTage(vorab.mitgeteiltAm, VORABINFORMATION_TAGE) <= einzug.einzugAm;
}

/**
 * Ist ein Mandat erloschen, weil seit 36 Monaten keine Lastschrift eingereicht wurde (ab Gültigkeit bzw. letztem
 * Einzug)? Am Tag nach Ablauf der 36 Monate.
 * @param {{ gueltigAb: string | null, letzterEinzug: string | null }} m
 * @param {string} tag
 */
export function mandatErloschen(m, tag) {
  const ab = m.letzterEinzug ?? m.gueltigAb;
  return ab !== null && tag > plusMonate(ab, MANDAT_VERFALL_MONATE);
}

/**
 * Nächster Einzug ab heute (wie die Vorabinformation beim Papier-Mandat in der Datenbank): im laufenden Beitragsjahr,
 * wenn sein Einzug heute oder später ist, sonst im folgenden.
 * Satzung: § 5 Abs. 3
 * @param {string} wirksamAb Beginn der Mitgliedschaft
 * @param {number} einzugsmonat 1–12
 * @param {string} heute
 * @returns {{ beginn: string, einzugAm: string }}
 */
export function naechsterEinzug(wirksamAb, einzugsmonat, heute) {
  const jahr = beitragsjahr(wirksamAb, heute) ?? beitragsjahr(wirksamAb, wirksamAb);
  const j = /** @type {NonNullable<typeof jahr>} */ (jahr);
  const e = einzugAm(j, einzugsmonat);
  if (e >= heute) return { beginn: j.beginn, einzugAm: e };
  const naechstes = { ...j, beginn: plusMonate(j.beginn, 12) };
  return { beginn: naechstes.beginn, einzugAm: einzugAm(naechstes, einzugsmonat) };
}
