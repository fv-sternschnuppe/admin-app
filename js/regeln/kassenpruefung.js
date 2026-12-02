/*
 * Kassenprüfung (K7a, ADR 0023): Prüfstand je Buchung aus den Vermerken, offene Rückfragen, Abdeckung der Stichprobe,
 * Vermerk möglich, Prüfung abschließbar. Reine Funktionen ohne DOM; Beträge in Cent. Die Datenbank prüft dasselbe
 * (intern.pruefvermerk_pruefen, intern.pruefung_abschliessen).
 */

/**
 * @typedef {{ id: string, nr: number, buchung_id: string, art: 'geprueft' | 'rueckfrage' | 'antwort', text: string | null,
 *   antwort_auf: string | null, erstellt_am: string, erstellt_von_mitglied: string }} Vermerk
 * @typedef {'ungeprueft' | 'geprueft' | 'rueckfrage' | 'beantwortet'} Stand
 * @typedef {{ jahr: number, punkt_bestaende: string | null, punkt_belege: string | null, punkt_zweckbindungen: string | null,
 *   punkt_satzungszweck: string | null, abgeschlossen_am: string | null }} PruefungKurz
 */

/**
 * Prüfpunkte in der Reihenfolge des Prüfberichts; Zweckbindungen und Satzungszweck prüfen die Mittelverwendung.
 * Satzung: § 2 Abs. 4, § 3 Abs. 2
 */
export const PUNKTE = /** @type {const} */ (['bestaende', 'belege', 'zweckbindungen', 'satzungszweck']);

/**
 * Vermerke je Buchung, in ihrer Reihenfolge.
 * @param {Vermerk[]} vermerke
 */
export function jeBuchung(vermerke) {
  /** @type {Map<string, Vermerk[]>} */
  const m = new Map();
  for (const v of [...vermerke].sort((a, b) => a.nr - b.nr)) m.set(v.buchung_id, [...(m.get(v.buchung_id) ?? []), v]);
  return m;
}

/**
 * Prüfstand einer Buchung: der letzte Vermerk entscheidet – „geprüft“, Rückfrage (offen beim Kassenwart), Antwort
 * (beantwortet, der Prüfer entscheidet erneut); ohne Vermerk ungeprüft (ADR 0023).
 * @param {Vermerk[] | undefined} liste Vermerke der Buchung
 * @returns {Stand}
 */
export function stand(liste) {
  const letzter = liste?.at(-1);
  if (!letzter) return 'ungeprueft';
  return letzter.art === 'antwort' ? 'beantwortet' : letzter.art;
}

/**
 * Zahl der Buchungen je Prüfstand.
 * @param {string[]} buchungen IDs der Buchungen des Jahres
 * @param {Map<string, Vermerk[]>} vermerke je Buchung
 */
export function zaehle(buchungen, vermerke) {
  /** @type {Record<Stand, number>} */
  const z = { ungeprueft: 0, geprueft: 0, rueckfrage: 0, beantwortet: 0 };
  for (const id of buchungen) z[stand(vermerke.get(id))] += 1;
  return z;
}

/**
 * Abdeckung der Stichprobe: Ausgaben ab dem Betrag (nicht storniert) und wie viele davon geprüft sind (Konzept F43).
 * @param {{ id: string, art: string, betrag: number }[]} buchungen
 * @param {Map<string, Vermerk[]>} vermerke
 * @param {number} ab Cent
 * @param {Set<string>} storniert IDs stornierter Buchungen
 */
export function abdeckung(buchungen, vermerke, ab, storniert) {
  const auswahl = buchungen.filter(b => b.art === 'ausgabe' && -b.betrag >= ab && !storniert.has(b.id));
  return { ausgaben: auswahl.length, geprueft: auswahl.filter(b => stand(vermerke.get(b.id)) === 'geprueft').length };
}

/**
 * Darf der Kassenprüfer die Buchung vermerken? Nur im abgeschlossenen Jahr bei offener Prüfung (F42, F44), nicht zu einer
 * Buchung, die ihn selbst betrifft: selbst erfasst, eigener Beitrag, Erstattung einer eigenen oder von ihm eingereichten
 * Auslage (Vier-Augen-Prinzip, § 7 Abs. 8; wie intern.pruefvermerk_pruefen).
 * Satzung: § 7 Abs. 1 d, § 7 Abs. 8
 * @param {{ jahr: number, erfasst_von_mitglied: string | null, mitglied_id?: string | null }} b
 * @param {{ ich: string | null | undefined, abgeschlossen: Iterable<number>, pruefung: PruefungKurz | undefined, auslage?: (string | null)[] }} k
 *   auslage: Mitglieder der Auslage, die mit der Buchung erstattet wurde (für wen, wer eingereicht hat)
 * @returns {null | 'offen' | 'geprueft' | 'ohneMitglied' | 'eigene'} null = ja; offen: Jahr nicht abgeschlossen; geprueft: Prüfung abgeschlossen
 */
export function vermerkHindernis(b, k) {
  if (![...k.abgeschlossen].includes(b.jahr)) return 'offen';
  if (k.pruefung?.abgeschlossen_am) return 'geprueft';
  if (!k.ich) return 'ohneMitglied';
  if ([b.erfasst_von_mitglied, b.mitglied_id, ...(k.auslage ?? [])].includes(k.ich)) return 'eigene';
  return null;
}

/**
 * Lässt sich die Prüfung abschließen? Jahr abgeschlossen, Prüfung offen, keine Rückfrage offen; Feststellungen Pflicht
 * außer bei „ordnungsgemäß“, Empfehlung zur Entlastung angegeben (ADR 0023). Offene Prüfpunkte sind nur ein Hinweis.
 * Satzung: § 9 Abs. 1
 * @param {{ jahrAbgeschlossen: boolean, pruefungAbgeschlossen: boolean, offeneRueckfragen: number }} lage
 * @param {{ ergebnis: '' | 'ordnungsgemaess' | 'mit_feststellungen' | 'nicht_ordnungsgemaess', feststellungen: string, entlastung: boolean | null }} f
 * @returns {null | 'jahr' | 'abgeschlossen' | 'rueckfragen' | 'ergebnis' | 'feststellungen' | 'entlastung'} null = ja
 */
export function abschlussHindernis(lage, f) {
  if (!lage.jahrAbgeschlossen) return 'jahr';
  if (lage.pruefungAbgeschlossen) return 'abgeschlossen';
  if (lage.offeneRueckfragen > 0) return 'rueckfragen';
  if (!f.ergebnis) return 'ergebnis';
  if (f.ergebnis !== 'ordnungsgemaess' && !f.feststellungen.trim()) return 'feststellungen';
  if (f.entlastung === null) return 'entlastung';
  return null;
}

/**
 * Offene Prüfpunkte.
 * @param {PruefungKurz | undefined} p
 */
export const offenePunkte = p => PUNKTE.filter(x => !p?.[`punkt_${x}`]);
