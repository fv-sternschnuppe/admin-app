/*
 * Jahresabschluss (K6a, ADR 0022): gesperrtes Datum, abschließbares Jahr, Wiederöffnen, Summen der Jahresrechnung.
 * Reine Funktionen ohne DOM; Beträge in Cent, Ausgaben in der Rechnung negativ. Die Datenbank prüft dasselbe
 * (intern.jahr_gesperrt, intern.jahresabschluss_pruefen, intern.jahr_oeffnen_beantragen) und rechnet die Jahresrechnung
 * (public.jahresrechnung).
 */
import { geschaeftsjahr } from './kasse.js';

/**
 * @typedef {import('./kasse.js').Bereich} Bereich
 * @typedef {{ id: string, bezeichnung: string, art: 'giro' | 'bar', anfang_am: string, anfang: number, einnahmen: number, ausgaben: number,
 *   umbuchungen: number, ende: number }} KontoZeile
 * @typedef {{ id: string, name: string, bereich: Bereich, einnahmen: number, ausgaben: number }} KategorieZeile
 * @typedef {{ id: string, bezeichnung: string, art: 'spende' | 'beschluss', seit: string, buchung_nummer: string | null, rest: number }} BindungZeile
 * @typedef {{ jahr: number, abgeschlossen: boolean, konten: KontoZeile[], kategorien: KategorieZeile[], zweckbindungen: BindungZeile[] }} Rechnung
 */

/**
 * Liegt das Datum in einem abgeschlossenen Geschäftsjahr? Dann nimmt die Datenbank dort keine Buchung, keinen Beleg und
 * keine Zuordnung mehr an; Korrekturen als Storno im offenen Jahr (F38, ADR 0022).
 * Satzung: § 1 Abs. 4, § 7 Abs. 2
 * @param {string} datum YYYY-MM-DD
 * @param {Iterable<number>} abgeschlossen Jahre
 */
export const datumGesperrt = (datum, abgeschlossen) => new Set(abgeschlossen).has(geschaeftsjahr(datum));

/**
 * Erster Tag, an dem wieder gebucht werden kann: 01.01. nach dem letzten abgeschlossenen Jahr (null = keins).
 * Satzung: § 1 Abs. 4
 * @param {Iterable<number>} abgeschlossen
 */
export function offenAb(abgeschlossen) {
  const liste = [...abgeschlossen];
  return liste.length ? `${Math.max(...liste) + 1}-01-01` : null;
}

/**
 * Lässt sich das Jahr abschließen? Nur ein vergangenes, noch offenes Jahr ab dem ersten Stichtag eines Kontos, nach
 * dem Vorjahr (wie intern.jahresabschluss_pruefen; F38, ADR 0022). Belege und Endbestände prüft die Prüfliste.
 * Satzung: § 1 Abs. 4, § 7 Abs. 2
 * @param {number} jahr
 * @param {{ heute: string, erstesJahr: number | null, abgeschlossen: Iterable<number> }} k
 * @returns {null | 'laufend' | 'abgeschlossen' | 'vorErstem' | 'vorjahr'} null = ja
 */
export function abschlussHindernis(jahr, k) {
  const zu = new Set(k.abgeschlossen);
  if (jahr >= geschaeftsjahr(k.heute)) return 'laufend';
  if (zu.has(jahr)) return 'abgeschlossen';
  if (k.erstesJahr === null || jahr < k.erstesJahr) return 'vorErstem';
  if (jahr > k.erstesJahr && !zu.has(jahr - 1)) return 'vorjahr';
  return null;
}

/**
 * Lässt sich das Jahr wieder öffnen? Nur das letzte abgeschlossene (sonst stimmten die Anfangsbestände des Folgejahres
 * nicht mehr); Freigabe durch Vorsitz oder Stellvertretung (F39).
 * Satzung: § 7 Abs. 2
 * @param {number} jahr
 * @param {Iterable<number>} abgeschlossen
 */
export function wiederoeffnenMoeglich(jahr, abgeschlossen) {
  const liste = [...abgeschlossen];
  return liste.length > 0 && jahr === Math.max(...liste);
}

/**
 * Summen der Jahresrechnung: je Bereich und gesamt Einnahmen, Ausgaben (positiv) und Ergebnis; Bestände am Anfang und
 * Ende; gebundene Mittel und frei verfügbar zum 31.12.
 * Satzung: § 3 Abs. 2, § 7 Abs. 2
 * @param {Rechnung} r
 */
export function rechnungSummen(r) {
  const leer = () => ({ einnahmen: 0, ausgaben: 0, ergebnis: 0 });
  /** @type {Record<Bereich, { einnahmen: number, ausgaben: number, ergebnis: number }>} */
  const jeBereich = { ideell: leer(), vermoegen: leer(), zweckbetrieb: leer(), wirtschaftlich: leer() };
  const gesamt = leer();
  for (const k of r.kategorien) {
    for (const s of [jeBereich[k.bereich], gesamt]) {
      s.einnahmen += k.einnahmen;
      s.ausgaben -= k.ausgaben;
      s.ergebnis += k.einnahmen + k.ausgaben;
    }
  }
  const summe = (/** @type {'anfang' | 'einnahmen' | 'ausgaben' | 'umbuchungen' | 'ende'} */ f) => r.konten.reduce((s, k) => s + k[f], 0);
  const gebunden = r.zweckbindungen.reduce((s, z) => s + z.rest, 0);
  const ende = summe('ende');
  return {
    jeBereich, gesamt, gebunden, frei: ende - gebunden,
    konten: { anfang: summe('anfang'), einnahmen: summe('einnahmen'), ausgaben: summe('ausgaben'), umbuchungen: summe('umbuchungen'), ende },
  };
}

/**
 * Kategorien eines Bereichs (Einnahmen zuerst, dann Ausgaben, jeweils nach Name), für die Darstellung.
 * @param {Rechnung} r
 * @param {Bereich} bereich
 */
export const kategorienIm = (r, bereich) => r.kategorien
  .filter(k => k.bereich === bereich && (k.einnahmen !== 0 || k.ausgaben !== 0))
  .sort((a, b) => Number(a.einnahmen === 0) - Number(b.einnahmen === 0) || a.name.localeCompare(b.name, 'de'));

