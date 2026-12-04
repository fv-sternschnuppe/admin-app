/*
 * Projekte (F2a, ADR 0027): ein beschlossener Förderwunsch ist das Projekt. Budget (beschlossen plus Erhöhungen),
 * ausgegeben, Rest, Anteil; ob sich eine Ausgabe zuordnen lässt; mögliche Schritte je Stand und Recht; Prüfliste zum
 * Abrechnen; Summen der Mittelverwendung. Reine Funktionen ohne DOM; die Datenbank prüft dasselbe
 * (intern.projekt_ausgabe_pruefen, intern.foerderwunsch_pruefen).
 */

/**
 * @typedef {import('./foerderung.js').Stand} Stand
 * @typedef {import('./foerderung.js').Kategorie} Kategorie
 * @typedef {'umgesetzt' | 'zuordnen' | 'loesen' | 'erhoehung' | 'binden' | 'abrechnen' | 'zuruecknehmen'} ProjektSchritt
 * @typedef {{ betrag: number, geloest_am: string | null }} Zuordnung
 */

/** Stände eines Projekts: beschlossen („in Umsetzung“), umgesetzt, abgerechnet @param {Stand} stand */
export const istProjekt = stand => stand === 'beschlossen' || stand === 'umgesetzt' || stand === 'abgerechnet';

/** Läuft noch (vor dem Abrechnen) @param {Stand} stand */
export const laeuft = stand => stand === 'beschlossen' || stand === 'umgesetzt';

/**
 * Budget: beschlossener Betrag plus Erhöhungen (jede mit eigenem Beschluss, F58).
 * Satzung: § 7 Abs. 5
 * @param {number} beschlossen Cent
 * @param {{ betrag: number }[]} erhoehungen
 */
export const budget = (beschlossen, erhoehungen) => beschlossen + erhoehungen.reduce((s, e) => s + e.betrag, 0);

/** Ausgegeben: Summe der nicht gelösten Zuordnungen @param {Zuordnung[]} zuordnungen */
export const ausgegeben = zuordnungen => zuordnungen.filter(z => !z.geloest_am).reduce((s, z) => s + z.betrag, 0);

/** Anteil des Budgets in Prozent (0–100, für den Balken) @param {number} aus @param {number} bud */
export const anteil = (aus, bud) => (bud <= 0 ? 0 : Math.min(100, Math.max(0, Math.round((aus / bud) * 100))));

/**
 * Lässt sich eine Ausgabe dem Projekt zuordnen? Nur vor dem Abrechnen; nur eine nicht stornierte Ausgabe im ideellen
 * Bereich oder Zweckbetrieb ab dem Beschluss; höchstens ihr noch keinem Projekt zugeordneter Teil und höchstens der Rest
 * des Budgets (sonst nur mit Beschluss zur Erhöhung, F58). Liefert den Grund, warum nicht, sonst null.
 * Satzung: § 3 Abs. 2, § 7 Abs. 5
 * @param {{ stand: Stand, beschluss_am: string, rest: number }} projekt rest: Budget minus ausgegeben
 * @param {{ art: string, datum: string, bereich: string, storniert: boolean, offen: number } | null} ausgabe offen: noch keinem Projekt zugeordnet (Cent)
 * @param {number | null} betrag Cent
 * @returns {null | 'stand' | 'ausgabe' | 'bereich' | 'datum' | 'betrag' | 'ausgabe_rest' | 'budget'}
 */
export function zuordnenHindernis(projekt, ausgabe, betrag) {
  if (!laeuft(projekt.stand)) return 'stand';
  if (!ausgabe || ausgabe.art !== 'ausgabe' || ausgabe.storniert) return 'ausgabe';
  if (ausgabe.bereich !== 'ideell' && ausgabe.bereich !== 'zweckbetrieb') return 'bereich';
  if (ausgabe.datum < projekt.beschluss_am) return 'datum';
  if (betrag === null || !Number.isInteger(betrag) || betrag <= 0) return 'betrag';
  if (betrag > ausgabe.offen) return 'ausgabe_rest';
  if (betrag > projekt.rest) return 'budget';
  return null;
}

/**
 * Mögliche Schritte im Projekt: umgesetzt melden bzw. korrigieren und Erhöhung eintragen darf jedes Vorstandsmitglied;
 * zuordnen, lösen, Geld binden und abrechnen nur der Kassenwart (F57); die Abrechnung zurücknehmen jedes andere
 * Vorstandsmitglied als die Person, die abgerechnet hat (F60).
 * Satzung: § 7 Abs. 2, § 2 Abs. 4
 * @param {Stand} stand
 * @param {{ vorstand: boolean, kassenwart: boolean, ich: string | null, abgerechnetVon: string | null, bindungOffen: boolean, rest: number }} k
 * @returns {ProjektSchritt[]}
 */
export function projektSchritte(stand, k) {
  /** @type {ProjektSchritt[]} */
  const s = [];
  if (!k.vorstand || !k.ich) return s;
  if (laeuft(stand)) {
    s.push('umgesetzt', 'erhoehung');
    if (k.kassenwart) {
      s.push('zuordnen', 'loesen');
      if (!k.bindungOffen && k.rest > 0) s.push('binden');
      if (stand === 'umgesetzt') s.push('abrechnen');
    }
  }
  if (stand === 'abgerechnet' && k.abgerechnetVon !== k.ich) s.push('zuruecknehmen');
  return s;
}

/**
 * Prüfliste vor dem Abrechnen: umgesetzt gemeldet; jede zugeordnete Ausgabe mit Beleg; bei Kategorie a
 * (Weiterleitung an den Träger) mindestens eine Verwendungsbestätigung des Trägers als Beleg (F56). Ein Projekt ohne
 * Ausgaben lässt sich abrechnen (z. B. gesponsert oder entfallen) – der Kurzbericht erklärt es.
 * Satzung: § 2 Abs. 2 a
 * @param {{ stand: Stand, kategorie: Kategorie }} projekt
 * @param {{ geloest_am: string | null, belege: { art: string, zurueckgezogen: boolean }[] }[]} ausgaben
 * @returns {{ punkt: 'umgesetzt' | 'belege' | 'bestaetigung', erfuellt: boolean }[]}
 */
export function pruefliste(projekt, ausgaben) {
  const aktiv = ausgaben.filter(a => !a.geloest_am);
  const gueltig = (/** @type {{ belege: { art: string, zurueckgezogen: boolean }[] }} */ a) => a.belege.filter(b => !b.zurueckgezogen);
  /** @type {{ punkt: 'umgesetzt' | 'belege' | 'bestaetigung', erfuellt: boolean }[]} */
  const liste = [
    { punkt: 'umgesetzt', erfuellt: projekt.stand === 'umgesetzt' || projekt.stand === 'abgerechnet' },
    { punkt: 'belege', erfuellt: aktiv.every(a => gueltig(a).length > 0) },
  ];
  if (projekt.kategorie === 'weiterleitung') {
    liste.push({ punkt: 'bestaetigung', erfuellt: aktiv.some(a => gueltig(a).some(b => b.art === 'verwendungsbestaetigung')) });
  }
  return liste;
}

/** Alles erfüllt? @param {{ erfuellt: boolean }[]} liste */
export const abrechenbar = liste => liste.every(p => p.erfuellt);

/**
 * Summen der Mittelverwendung eines Jahres: je Kategorie nach § 2 Abs. 2 (zugeordnete Ausgaben), Teilhabe nach
 * § 2 Abs. 3 (bezahlte Kostenübernahmen, ADR 0028), ohne Projekt (übrige Ausgaben des ideellen Bereichs) und gesamt.
 * Satzung: § 2 Abs. 2, § 2 Abs. 3
 * @param {{ ideell: number, ideell_projekte: number, ideell_teilhabe?: number, teilhabe?: { betrag: number },
 *   kategorien: Record<Kategorie, number> }} mv
 */
export function mittelverwendungSummen(mv) {
  const projekte = mv.kategorien.weiterleitung + mv.kategorien.material + mv.kategorien.projekt;
  const teilhabe = mv.teilhabe?.betrag ?? 0;
  const ohneProjekt = mv.ideell - mv.ideell_projekte - (mv.ideell_teilhabe ?? 0);
  return { projekte, teilhabe, ohneProjekt, gesamt: projekte + teilhabe + ohneProjekt };
}

/**
 * Jahr eines Projekts für Liste und Filter: Jahr der Abrechnung, sonst des Beschlusses.
 * @param {{ abgerechnet_am: string | null, beschluss_am: string | null }} p
 */
export const projektJahr = p => Number((p.abgerechnet_am ?? p.beschluss_am ?? '0').slice(0, 4));
