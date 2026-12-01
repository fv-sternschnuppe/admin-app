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

/**
 * Ostersonntag (gregorianisch, Algorithmus nach Meeus/Jones/Butcher).
 * @param {number} jahr
 * @returns {string} YYYY-MM-DD
 */
export function ostersonntag(jahr) {
  const a = jahr % 19, b = Math.floor(jahr / 100), c = jahr % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const monat = Math.floor((h + l - 7 * m + 114) / 31), tag = ((h + l - 7 * m + 114) % 31) + 1;
  return `${jahr}-${String(monat).padStart(2, '0')}-${String(tag).padStart(2, '0')}`;
}

/**
 * Bankarbeitstag für SEPA-Lastschriften (TARGET2-Kalender): nicht Samstag, Sonntag, Neujahr, Karfreitag, Ostermontag,
 * 1. Mai, 25. und 26. Dezember. Fällt der Einzug nicht darauf, belastet die Bank am nächsten Bankarbeitstag.
 * @param {string} datum YYYY-MM-DD
 */
export function bankarbeitstag(datum) {
  const wochentag = new Date(`${datum}T00:00:00Z`).getUTCDay();
  if (wochentag === 0 || wochentag === 6) return false;
  const md = datum.slice(5);
  if (['01-01', '05-01', '12-25', '12-26'].includes(md)) return false;
  const ostern = ostersonntag(Number(datum.slice(0, 4)));
  return datum !== plusTage(ostern, -2) && datum !== plusTage(ostern, 1);
}

/** Erster Bankarbeitstag am oder nach dem Tag @param {string} datum */
export function naechsterBankarbeitstag(datum) {
  let d = datum;
  while (!bankarbeitstag(d)) d = plusTage(d, 1);
  return d;
}

/** Letzter Bankarbeitstag vor dem Tag @param {string} datum */
export function vorigerBankarbeitstag(datum) {
  let d = plusTage(datum, -1);
  while (!bankarbeitstag(d)) d = plusTage(d, -1);
  return d;
}

/**
 * Fälligkeit eines Lastschriftlaufs: erster Bankarbeitstag im Monat, aber so, dass die Datei noch einen Bankarbeitstag
 * vor dem Einzug eingereicht werden kann (frühestens der zweite Bankarbeitstag nach heute). Liegt das nach dem Monat,
 * ist für diesen Monat kein Lauf mehr möglich (laufMoeglich).
 * Satzung: § 5 Abs. 3
 * @param {string} monat YYYY-MM
 * @param {string} heute
 * @returns {{ faelligAm: string, einreichenBis: string }}
 */
export function laufTermin(monat, heute) {
  const frueh = naechsterBankarbeitstag(plusTage(naechsterBankarbeitstag(plusTage(heute, 1)), 1));
  const erster = naechsterBankarbeitstag(`${monat}-01`);
  const faelligAm = erster >= frueh ? erster : frueh;
  return { faelligAm, einreichenBis: vorigerBankarbeitstag(faelligAm) };
}

/**
 * Darf ein Beitrag in den Lastschriftlauf (wie intern.lastschriftlauf_anlegen)? Gründe, warum nicht – leer = ja.
 * Vorabinformation: gleicher Betrag wie die Sollstellung, Einzugsmonat der Sollstellung, mindestens 14 Tage vor dem
 * Einzugstag des Laufs mitgeteilt. Verfall des Mandats zum Einzugstag (36 Monate ohne Einzug).
 * Satzung: § 5 Abs. 3
 * @param {{ betrag: number, offen: number, einzugAm: string }} soll
 * @param {{ gueltigAb: string | null, letzterEinzug: string | null, iban: boolean } | null} mandat offenes Mandat
 * @param {{ betrag: number, einzugsmonat: number, mitgeteiltAm: string } | null} vorab letzte Vorabinformation
 * @param {string} faelligAm Einzugstag des Laufs
 * @param {string} heute
 * @returns {('bezahlt' | 'kein-mandat' | 'nicht-gueltig' | 'verfallen' | 'keine-iban' | 'vorab')[]}
 */
export function lastschriftHindernisse(soll, mandat, vorab, faelligAm, heute) {
  if (soll.offen <= 0) return ['bezahlt'];
  if (!mandat) return ['kein-mandat'];
  if (mandat.gueltigAb === null || mandat.gueltigAb > heute) return ['nicht-gueltig'];
  if (mandatErloschen(mandat, faelligAm)) return ['verfallen'];
  if (!mandat.iban) return ['keine-iban'];
  const passt = vorab !== null && vorab.betrag === soll.betrag && vorab.einzugsmonat === Number(soll.einzugAm.slice(5, 7))
    && plusTage(vorab.mitgeteiltAm, VORABINFORMATION_TAGE) <= faelligAm;
  return passt ? [] : ['vorab'];
}

/**
 * Lauf für den Monat noch möglich: Einzug an einem Bankarbeitstag im Monat (wie die Datenbank), frühestens am Termin.
 * Satzung: § 5 Abs. 3
 * @param {string} monat YYYY-MM
 * @param {string} faelligAm
 * @param {string} heute
 */
export const einzugMoeglich = (monat, faelligAm, heute) => /^\d{4}-\d{2}-\d{2}$/.test(faelligAm) && faelligAm.slice(0, 7) === monat
  && faelligAm >= laufTermin(monat, heute).faelligAm && bankarbeitstag(faelligAm);

/** Spätester Tag für eine neue Vorabinformation vor dem Einzug @param {string} faelligAm */
export const vorabBis = faelligAm => plusTage(faelligAm, -VORABINFORMATION_TAGE);
