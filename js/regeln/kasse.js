/*
 * Kasse (K1a, ADR 0018): Geschäftsjahr, Buchungsnummer, Kontostand, Summen nach Bereich und Kategorie, Storno und
 * Barkasse. Reine Funktionen ohne DOM; Beträge in Cent mit Vorzeichen (Einnahme positiv, Ausgabe negativ), Daten als
 * YYYY-MM-DD. Die Datenbank prüft dasselbe (intern.buchung_pruefen, intern.buchung_stornieren).
 */

/** Steuerliche Bereiche eines gemeinnützigen Vereins (Konzept 2.3) */
export const BEREICHE = /** @type {const} */ (['ideell', 'vermoegen', 'zweckbetrieb', 'wirtschaftlich']);

/**
 * @typedef {typeof BEREICHE[number]} Bereich
 * @typedef {{ id: string, datum: string, konto_id: string, betrag: number, art: 'einnahme' | 'ausgabe' | 'umbuchung' | 'storno',
 *   kategorie_id: string | null, umbuchung_id: string | null, storno_von: string | null, zahlung_id: string | null,
 *   lastschrift_id?: string | null }} BuchungKurz
 */

/**
 * Geschäftsjahr einer Buchung: das Kalenderjahr des Buchungsdatums.
 * Satzung: § 1 Abs. 4
 * @param {string} datum YYYY-MM-DD
 */
export const geschaeftsjahr = datum => Number(datum.slice(0, 4));

/**
 * Buchungsnummer „JJJJ-NNNN“ (fortlaufend je Geschäftsjahr; Nummernkreis nach ADR 0018, ab 10000 fünfstellig).
 * Satzung: § 1 Abs. 4
 * @param {number} jahr
 * @param {number} n
 */
export const buchungsnummer = (jahr, n) => `${jahr}-${String(n).padStart(4, '0')}`;

/**
 * Kontostand am Ende eines Tages: Anfangsbestand (Stand zu Beginn des Stichtags) plus alle Buchungen des Kontos bis
 * einschließlich des Tages.
 * Satzung: § 7 Abs. 2
 * @param {{ id: string, anfangsbestand: number }} konto
 * @param {Pick<BuchungKurz, 'konto_id' | 'datum' | 'betrag'>[]} buchungen
 * @param {string} tag
 */
export function kontostand(konto, buchungen, tag) {
  return buchungen.filter(b => b.konto_id === konto.id && b.datum <= tag).reduce((s, b) => s + b.betrag, konto.anfangsbestand);
}

/**
 * Seite einer Buchung für die Jahresrechnung: Einnahme bzw. Ausgabe nach ihrer Art; ein Storno zählt zur Seite der
 * stornierten Buchung (am Vorzeichen erkennbar: negativ beim Storno einer Einnahme); Umbuchungen und deren Storno zu
 * keiner. Eine Rücklastschrift mindert die Beitragseinnahmen (wie das Storno einer Zahlung) – netto.
 * Satzung: § 7 Abs. 2
 * @param {Pick<BuchungKurz, 'art' | 'betrag' | 'umbuchung_id' | 'lastschrift_id'>} b
 * @returns {'einnahme' | 'ausgabe' | null}
 */
export function seite(b) {
  if (b.umbuchung_id !== null || b.art === 'umbuchung') return null;
  if (b.lastschrift_id) return 'einnahme';
  if (b.art === 'einnahme' || b.art === 'ausgabe') return b.art;
  return b.betrag < 0 ? 'einnahme' : 'ausgabe';
}

/**
 * Summen ohne Umbuchungen: Einnahmen, Ausgaben (positiv), Ergebnis, je Bereich und je Kategorie – Stornos mindern die
 * Seite der stornierten Buchung (Grundlage der Jahresrechnung, K6). Eine Kategorie ohne bekannten Bereich zählt unter
 * „ohneBereich“, damit die Summe der Bereiche immer die Gesamtsumme ergibt. Ein Storno aus einem späteren Jahr steht
 * in dessen Summen (negativ möglich).
 * Satzung: § 3 Abs. 2, § 7 Abs. 2
 * @param {Pick<BuchungKurz, 'art' | 'betrag' | 'umbuchung_id' | 'kategorie_id' | 'lastschrift_id'>[]} buchungen
 * @param {Map<string, Bereich>} bereichJeKategorie
 */
export function summen(buchungen, bereichJeKategorie) {
  const leer = () => ({ einnahmen: 0, ausgaben: 0 });
  const gesamt = leer();
  /** @type {Record<Bereich, { einnahmen: number, ausgaben: number }>} */
  const jeBereich = { ideell: leer(), vermoegen: leer(), zweckbetrieb: leer(), wirtschaftlich: leer() };
  const ohneBereich = leer();
  /** @type {Map<string, { einnahmen: number, ausgaben: number }>} */
  const jeKategorie = new Map();
  for (const b of buchungen) {
    const s = seite(b);
    if (!s || !b.kategorie_id) continue;
    const wert = s === 'einnahme' ? b.betrag : -b.betrag;
    const feld = s === 'einnahme' ? 'einnahmen' : 'ausgaben';
    gesamt[feld] += wert;
    const bereich = bereichJeKategorie.get(b.kategorie_id);
    (bereich ? jeBereich[bereich] : ohneBereich)[feld] += wert;
    const k = jeKategorie.get(b.kategorie_id) ?? leer();
    k[feld] += wert;
    jeKategorie.set(b.kategorie_id, k);
  }
  return { ...gesamt, ergebnis: gesamt.einnahmen - gesamt.ausgaben, jeBereich, ohneBereich, jeKategorie };
}

/**
 * Lässt sich eine Buchung stornieren? Nicht die Gegenbuchung selbst, nicht doppelt (bei einer Umbuchung keine Hälfte),
 * nicht eine Buchung aus einer Zahlung (die bucht das Storno der Zahlung zurück) oder einer Rücklastschrift (folgt der
 * Rückgabe). Unveränderlichkeit nach ADR 0018.
 * Satzung: § 7 Abs. 2
 * @param {BuchungKurz} b
 * @param {BuchungKurz[]} alle Buchungen des Jahres und spätere Stornos
 * @returns {null | 'gegenbuchung' | 'storniert' | 'zahlung' | 'ruecklastschrift'} null = ja
 */
export function stornoHindernis(b, alle) {
  if (b.art === 'storno') return 'gegenbuchung';
  if (b.zahlung_id !== null) return 'zahlung';
  if (b.lastschrift_id) return 'ruecklastschrift';
  const teile = b.umbuchung_id !== null && b.art === 'umbuchung' ? alle.filter(x => x.umbuchung_id === b.umbuchung_id && x.art === 'umbuchung') : [b];
  return alle.some(x => x.storno_von !== null && teile.some(t => t.id === x.storno_von)) ? 'storniert' : null;
}

/**
 * Ist die Buchung storniert (auch durch ein Storno aus einem späteren Jahr)?
 * Satzung: § 7 Abs. 2
 * @param {BuchungKurz} b
 * @param {BuchungKurz[]} alle Buchungen des Jahres und spätere Stornos
 */
export const storniert = (b, alle) => alle.some(x => x.storno_von === b.id);

/**
 * Bliebe die Barkasse mit einer neuen Buchung am Buchungstag und an jedem späteren Buchungstag gedeckt? (Regel nach
 * ADR 0018, wie intern.buchung_pruefen)
 * @param {{ id: string, anfangsbestand: number }} konto
 * @param {Pick<BuchungKurz, 'konto_id' | 'datum' | 'betrag'>[]} buchungen
 * @param {{ datum: string, betrag: number }} neu
 */
export function barkasseGedeckt(konto, buchungen, neu) {
  if (neu.betrag >= 0) return true;
  const tage = [neu.datum, ...buchungen.filter(b => b.konto_id === konto.id && b.datum > neu.datum).map(b => b.datum)];
  return tage.every(t => kontostand(konto, buchungen, t) + neu.betrag >= 0);
}

/**
 * Passt eine Kategorie zu Einnahme bzw. Ausgabe? Aktiv, Richtung passend; „Mitgliedsbeiträge“ nur bei Einnahmen –
 * Ausgaben dort entstehen nur als Rücklastschrift (keine Rückzahlung von Beiträgen; wie intern.buchen).
 * Satzung: § 4 Abs. 5
 * @param {{ aktiv: boolean, richtung: 'einnahme' | 'ausgabe' | 'beide', schluessel: string | null }} k
 * @param {boolean} einnahme
 */
export const kategoriePasst = (k, einnahme) =>
  k.aktiv && (k.richtung === 'beide' || (k.richtung === 'einnahme') === einnahme) && (einnahme || k.schluessel !== 'mitgliedsbeitraege');

/**
 * Braucht eine Buchung einen Beleg? Ausgaben von Hand ja (Konzept 2.3, ADR 0019); nicht Umbuchungen, Gegenbuchungen
 * und automatische Buchungen (Zahlung, Lauf, Rücklastschrift – die belegt der Kontoauszug).
 * Satzung: § 7 Abs. 2
 * @param {Pick<BuchungKurz, 'art' | 'zahlung_id'> & { lauf_id?: string | null, lastschrift_id?: string | null }} b
 */
export const belegPflicht = b => b.art === 'ausgabe' && !b.zahlung_id && !b.lauf_id && !b.lastschrift_id;

/**
 * Fehlt der Beleg? Pflicht und kein gültiger (nicht freigegeben zurückgezogener) Beleg.
 * Satzung: § 7 Abs. 2
 * @param {Parameters<typeof belegPflicht>[0]} b
 * @param {{ rueckzug_freigegeben_am: string | null }[]} belege der Buchung
 */
export const belegFehlt = (b, belege) => belegPflicht(b) && !belege.some(x => x.rueckzug_freigegeben_am === null);
