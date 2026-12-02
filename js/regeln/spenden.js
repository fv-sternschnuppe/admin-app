/*
 * Spenden (S1a, ADR 0024): Einnahme als Spende zulässig, offener Teil einer Einnahme, Spendeneingänge ohne Spender,
 * Summen je Jahr und je Spender, Name und vollständige Anschrift eines Spenders. Reine Funktionen ohne DOM; Beträge in
 * Cent. Die Datenbank prüft dasselbe (intern.spende_pruefen).
 */

/**
 * @typedef {{ id: string, art: 'geld' | 'sach', spender_id: string | null, buchung_id: string | null, betrag: number, datum: string,
 *   storniert_am: string | null }} SpendeKurz
 * @typedef {{ id: string, mitglied_id: string | null, art: 'natuerlich' | 'juristisch' | null, vorname: string | null, nachname: string | null,
 *   organisation: string | null, strasse: string | null, plz: string | null, ort: string | null }} SpenderKurz
 * @typedef {{ art: string, vorname: string | null, nachname: string | null, organisation: string | null, strasse?: string | null,
 *   plz?: string | null, ort?: string | null }} MitgliedKurz
 */

/**
 * Lässt sich eine Buchung als Geldspende erfassen? Nur eine nicht stornierte Einnahme, nicht Mitgliedsbeiträge – Spenden
 * sind neben Beiträgen eine eigene Art der Mittelbeschaffung, ein Betrag über dem Mindestbeitrag bleibt Beitrag (die
 * Beiträge bekommen mit S2 eine eigene Bestätigung); „ideeller Bereich“ folgt aus dem Steuerrecht (AO), nicht aus der
 * Satzung.
 * Satzung: § 2 Abs. 2 a, § 5 Abs. 1
 * @param {{ art: string }} b
 * @param {{ bereich: string, schluessel: string | null } | undefined} kategorie
 * @param {boolean} storniert
 * @returns {null | 'art' | 'bereich' | 'beitraege' | 'storniert'} null = ja
 */
export function spendeHindernis(b, kategorie, storniert) {
  if (b.art !== 'einnahme') return 'art';
  if (kategorie?.schluessel === 'mitgliedsbeitraege') return 'beitraege';
  if (kategorie?.bereich !== 'ideell') return 'bereich';
  return storniert ? 'storniert' : null;
}

/**
 * Noch nicht als Spende zugeordneter Teil einer Einnahme (stornierte Spenden zählen nicht).
 * @param {{ id: string, betrag: number }} b
 * @param {SpendeKurz[]} spenden
 */
export const offenerTeil = (b, spenden) => b.betrag - spenden.filter(s => s.buchung_id === b.id && !s.storniert_am).reduce((x, s) => x + s.betrag, 0);

/**
 * Spendeneingänge ohne (vollständigen) Spender: spendenfähige Einnahmen mit offenem Teil, neueste zuerst.
 * @template {{ id: string, art: string, betrag: number, datum: string, kategorie_id: string | null }} B
 * @param {B[]} buchungen
 * @param {Map<string, { bereich: string, schluessel: string | null }>} kategorien
 * @param {SpendeKurz[]} spenden
 * @param {Set<string>} storniert IDs stornierter Buchungen
 */
export const offeneEingaenge = (buchungen, kategorien, spenden, storniert) => buchungen
  .filter(b => spendeHindernis(b, b.kategorie_id ? kategorien.get(b.kategorie_id) : undefined, storniert.has(b.id)) === null && offenerTeil(b, spenden) > 0)
  .sort((a, b) => b.datum.localeCompare(a.datum));

/**
 * Summen eines Jahres (ohne stornierte): Geld, davon anonym, Sach, Zahl der Spenden und der Spender.
 * @param {SpendeKurz[]} spenden
 * @param {number} jahr
 */
export function jahresSummen(spenden, jahr) {
  const liste = spenden.filter(s => !s.storniert_am && Number(s.datum.slice(0, 4)) === jahr);
  const summe = (/** @type {SpendeKurz[]} */ l) => l.reduce((x, s) => x + s.betrag, 0);
  const geld = liste.filter(s => s.art === 'geld');
  const sach = liste.filter(s => s.art === 'sach');
  return {
    geld: summe(geld), anonym: summe(geld.filter(s => !s.spender_id)), sach: summe(sach), anzahlGeld: geld.length, anzahlSach: sach.length,
    spender: new Set(liste.map(s => s.spender_id).filter(x => x !== null)).size,
  };
}

/**
 * Summen je Spender und Jahr (ohne stornierte) – Grundlage der Sammelbestätigung (S2).
 * @param {SpendeKurz[]} spenden
 * @param {string} spender
 * @returns {{ jahr: number, geld: number, sach: number }[]} neueste zuerst
 */
export function jeJahr(spenden, spender) {
  /** @type {Map<number, { jahr: number, geld: number, sach: number }>} */
  const m = new Map();
  for (const s of spenden) {
    if (s.spender_id !== spender || s.storniert_am) continue;
    const jahr = Number(s.datum.slice(0, 4));
    const e = m.get(jahr) ?? { jahr, geld: 0, sach: 0 };
    e[s.art] += s.betrag;
    m.set(jahr, e);
  }
  return [...m.values()].sort((a, b) => b.jahr - a.jahr);
}

/**
 * Name des Spenders: beim Mitglied aus den Mitgliedsdaten, extern aus den eigenen Feldern.
 * @param {SpenderKurz} s
 * @param {MitgliedKurz | undefined} m Mitglied, falls verknüpft
 */
export function spenderName(s, m) {
  const q = s.mitglied_id ? m : s;
  if (!q) return '';
  return q.art === 'juristisch' ? q.organisation ?? '' : [q.vorname, q.nachname].filter(Boolean).join(' ');
}

/**
 * Ist die Anschrift vollständig (Voraussetzung einer Zuwendungsbestätigung, S2)?
 * @param {SpenderKurz} s
 * @param {MitgliedKurz | undefined} m Mitglied, falls verknüpft
 */
export function anschriftVollstaendig(s, m) {
  const q = s.mitglied_id ? m : s;
  return !!q?.strasse && !!q.plz && !!q.ort;
}
