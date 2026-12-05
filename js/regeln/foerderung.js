/*
 * Förderwünsche (F1a, ADR 0026): Kategorien nach § 2 Abs. 2, Stand und mögliche Schritte, ob ein Wunsch änderbar ist,
 * ob ein Beschluss zum Ergebnis passt, Hinweis zur Beschlussfähigkeit, Summe der Beschlüsse je Jahr, Hinweis über dem
 * frei verfügbaren Geld. Reine Funktionen ohne DOM; die Datenbank prüft dasselbe (intern.foerderwunsch_pruefen).
 */
import { vorstandBeschlossen } from './vorstand.js';
import { vorstandBeschlussfaehig } from './gremien.js';

/**
 * @typedef {'weiterleitung' | 'material' | 'projekt'} Kategorie
 * @typedef {'eingereicht' | 'beratung' | 'beschlossen' | 'abgelehnt' | 'zurueckgezogen' | 'umgesetzt' | 'abgerechnet'} Stand
 * @typedef {'beratung' | 'beschluss' | 'zurueckziehen' | 'aendern' | 'loeschen' | 'korrigieren'} Schritt
 * @typedef {{ ja: number, nein: number, enthaltungen: number, stichentscheid: boolean }} Stimmen
 */

/**
 * Kategorien mit Buchstabe des Absatzes: a Weiterleitung an den Träger, b Spiel-, Lern- und Beschäftigungsmaterial,
 * c pädagogische Projekte, Ausflüge, Veranstaltungen. Teilhabe (§ 2 Abs. 3) ist keine Kategorie – sie folgt anonym mit F3.
 * Satzung: § 2 Abs. 2
 * @type {Record<Kategorie, 'a' | 'b' | 'c'>}
 */
export const KATEGORIEN = { weiterleitung: 'a', material: 'b', projekt: 'c' };

/** Offen: noch nicht entschieden @param {Stand} stand */
export const offen = stand => stand === 'eingereicht' || stand === 'beratung';

/**
 * Mögliche Schritte je Stand: offen ändern, beraten, beschließen, zurückziehen; „eingereicht“ auch löschen
 * (Fehleingabe); nach einem Beschluss nur dessen Angaben korrigieren (beim Projekt nur, solange es noch keine Ausgaben,
 * Erhöhungen oder Zweckbindung hat – das prüft die Datenbank); abgelehnt und zurückgezogen sind endgültig (F55); umgesetzte
 * und abgerechnete Projekte haben eigene Schritte (js/regeln/projekte.js).
 * Satzung: § 7 Abs. 2
 * @param {Stand} stand
 * @returns {Schritt[]}
 */
export function schritte(stand) {
  if (stand === 'eingereicht') return ['aendern', 'beratung', 'beschluss', 'zurueckziehen', 'loeschen'];
  if (stand === 'beratung') return ['aendern', 'beratung', 'beschluss', 'zurueckziehen'];
  if (stand === 'beschlossen' || stand === 'abgelehnt') return ['korrigieren'];
  return [];
}

/**
 * Passt der Beschluss zum Ergebnis? Sitzung: „beschlossen“ genau bei einfacher Mehrheit der gültigen Stimmen
 * (Enthaltungen zählen nicht, bei Gleichstand der Stichentscheid), „abgelehnt“ sonst; zusammen höchstens so viele
 * Stimmen wie Vorstandsmitglieder und mindestens eine. Umlauf: alle Vorstandsmitglieder stimmen dem Ergebnis zu (auch einer
 * Ablehnung) – keine Nein-Stimme, keine Enthaltung, kein Stichentscheid.
 * Liefert den Grund, warum nicht, sonst null.
 * Satzung: § 7 Abs. 5, § 7 Abs. 7
 * @param {'beschlossen' | 'abgelehnt'} ergebnis
 * @param {'sitzung' | 'umlauf'} verfahren
 * @param {Stimmen} s
 * @param {number} vorstand Zahl der Vorstandsmitglieder am Tag des Beschlusses
 * @returns {null | 'umlauf' | 'zuviele' | 'keine' | 'mehrheit' | 'keine_mehrheit'}
 */
export function beschlussHindernis(ergebnis, verfahren, s, vorstand) {
  if (verfahren === 'umlauf') return s.ja >= 1 && s.ja === vorstand && s.nein === 0 && s.enthaltungen === 0 && !s.stichentscheid ? null : 'umlauf';
  const summe = s.ja + s.nein + s.enthaltungen;
  if (summe < 1) return 'keine';
  if (summe > vorstand) return 'zuviele';
  const angenommen = vorstandBeschlossen({ ja: s.ja, nein: s.nein, stichentscheid: s.stichentscheid });
  if (ergebnis === 'beschlossen' && !angenommen) return 'mehrheit';
  if (ergebnis === 'abgelehnt' && angenommen) return 'keine_mehrheit';
  return null;
}

/**
 * Hinweis zur Beschlussfähigkeit: In der Sitzung muss mehr als die Hälfte des Vorstands anwesend sein (sonst nur in
 * einer erneut einberufenen Sitzung). Die App kennt die Anwesenden nicht (bis V2); sie weist hin, wenn nicht mehr als die
 * Hälfte abgestimmt hat.
 * Satzung: § 7 Abs. 4
 * @param {Stimmen} s
 * @param {number} vorstand
 */
export const beschlussfaehigFraglich = (s, vorstand) => !vorstandBeschlussfaehig(s.ja + s.nein + s.enthaltungen, vorstand);

/**
 * Summe der beschlossenen Beträge eines Jahres (nach Tag des Beschlusses), auch umgesetzter und abgerechneter Projekte –
 * ohne spätere Erhöhungen (die stehen am Projekt, js/regeln/projekte.js).
 * Satzung: § 2 Abs. 2
 * @param {{ stand: Stand, beschluss_am: string | null, betrag_beschlossen: number | null }[]} wuensche
 * @param {number} jahr
 */
export const summeBeschlossen = (wuensche, jahr) =>
  wuensche.filter(w => (w.stand === 'beschlossen' || w.stand === 'umgesetzt' || w.stand === 'abgerechnet') && w.beschluss_am?.startsWith(`${jahr}-`)).reduce((s, w) => s + (w.betrag_beschlossen ?? 0), 0);

/**
 * Hinweis: Der beschlossene Betrag liegt über dem frei verfügbaren Geld. Nur ein Hinweis – ein Beschluss bindet noch
 * kein Geld (F54).
 * Satzung: § 3 Abs. 2
 * @param {number} betrag Cent
 * @param {number} frei Cent
 */
export const ueberFrei = (betrag, frei) => betrag > frei;
