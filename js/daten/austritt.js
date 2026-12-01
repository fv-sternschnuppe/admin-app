/*
 * Ende der Mitgliedschaft (M4b, Mockup M4): Stand eines Mitglieds, mögliche Schritte, Änderungen für die Datenbank,
 * Hinweise zur Kündigungsfrist und Mehrheit. Ohne DOM, getestet. Die Regeln (Übergänge, Termin, Zweidrittelmehrheit,
 * wer eintragen darf) erzwingt die Datenbank (M4a); hier nur Anzeige und passende Änderungen.
 * Satzung: § 4 Abs. 3–4
 */
import { ausschlussBeschlossen, istMitglied, kuendigungWirksamZum, spaetesterEingang, uebergangErlaubt } from '../regeln/mitgliedschaft.js';

/**
 * @typedef {'kuendigung' | 'ausschluss' | 'tod' | 'erloschen'} EndeArt
 * @typedef {'aktiv' | 'gekuendigt' | 'ausgeschlossen' | 'verstorben' | 'erloschen' | 'ausgetreten'} Stand
 * @typedef {{ status: string, art: 'natuerlich' | 'juristisch', ausgetreten_am: string | null }} Mitgliedschaft
 */

/** Status, zu dem ein Schritt führt */
const ZIEL = /** @type {const} */ ({ kuendigung: 'gekuendigt', ausschluss: 'ausgeschlossen', tod: 'verstorben', erloschen: 'erloschen' });

/**
 * Stand der Mitgliedschaft an einem Tag für die Anzeige. Eine Kündigung bleibt bis zum 31.12. „gekündigt“ und gilt
 * danach als „ausgetreten“, auch wenn der Status in der Datenbank noch nicht umgestellt ist (Konzept 2.1).
 * Satzung: § 4 Abs. 3
 * @param {Mitgliedschaft} m
 * @param {string} heute
 * @returns {{ stand: Stand, am: string | null }} am: letzter Tag der Mitgliedschaft
 */
export function stand(m, heute) {
  const am = m.ausgetreten_am;
  if (m.status === 'ausgeschlossen' || m.status === 'verstorben' || m.status === 'erloschen') return { stand: m.status, am };
  if (am === null) return { stand: 'aktiv', am };
  // Mitglied bis einschließlich zum letzten Tag (wie istMitglied in den Regeln)
  return { stand: istMitglied({ wirksamAb: heute, endeAm: am }, heute) ? 'gekuendigt' : 'ausgetreten', am };
}

/**
 * Welche Schritte zum Ende sind möglich? Nur solange die Mitgliedschaft besteht; nach einer Kündigung noch Ausschluss,
 * Tod bzw. Erlöschen bis zu deren Ende (Konzept Kap. 2.1).
 * Satzung: § 4 Abs. 3
 * @param {Mitgliedschaft} m
 * @param {string} heute
 * @returns {EndeArt[]}
 */
export function moeglicheSchritte(m, heute) {
  if (m.ausgetreten_am !== null && m.ausgetreten_am < heute) return [];
  const von = /** @type {import('../regeln/mitgliedschaft.js').Status} */ (m.status);
  if (!['aktiv', 'gekuendigt'].includes(von)) return [];
  return /** @type {EndeArt[]} */ (['kuendigung', 'tod', 'erloschen', 'ausschluss'])
    .filter(s => uebergangErlaubt(von, ZIEL[s], m.art));
}

/**
 * Hinweis zur Kündigung: Ende und ob der Eingang zu spät für dieses Jahr ist (F13).
 * Satzung: § 4 Abs. 3
 * @param {string} eingang YYYY-MM-DD
 * @returns {{ zum: string, spaet: boolean, frist: string } | null} null bei ungültigem Datum
 */
export function kuendigungHinweis(eingang) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(eingang)) return null;
  const frist = spaetesterEingang(Number(eingang.slice(0, 4)));
  return { zum: kuendigungWirksamZum(eingang), spaet: eingang > frist, frist };
}

/**
 * Stimmen zum Ausschluss auswerten; Enthaltungen zählen nicht (F16).
 * Satzung: § 4 Abs. 4
 * @param {string} ja
 * @param {string} nein
 * @returns {{ ja: number, nein: number, gueltig: number, beschlossen: boolean } | null} null bei ungültiger Eingabe
 */
export function mehrheit(ja, nein) {
  const zahl = (/** @type {string} */ w) => /^\d{1,2}$/.test(w.trim()) ? Number(w) : null;
  const j = zahl(ja), n = zahl(nein);
  if (j === null || n === null) return null;
  return { ja: j, nein: n, gueltig: j + n, beschlossen: ausschlussBeschlossen({ ja: j, nein: n }) };
}

/**
 * Änderung je Schritt, wie die Datenbank sie verlangt (das Austrittsdatum bei Kündigung und Ausschluss setzt sie
 * selbst).
 * @param {EndeArt} art
 * @param {{ datum: string, form?: string, ja?: number, nein?: number }} w
 */
export function endeAenderung(art, w) {
  switch (art) {
    case 'kuendigung': return { status: 'gekuendigt', kuendigung_am: w.datum, kuendigung_form: w.form ?? 'brief' };
    case 'ausschluss': return {
      status: 'ausgeschlossen', ausschluss_am: w.datum, ausschluss_form: w.form ?? 'sitzung',
      ausschluss_ja: w.ja ?? 0, ausschluss_nein: w.nein ?? 0,
    };
    case 'tod': return { status: 'verstorben', ausgetreten_am: w.datum };
    case 'erloschen': return { status: 'erloschen', ausgetreten_am: w.datum };
  }
}

/**
 * Wie viele Mitgliedschaften enden durch Kündigung zum Ende dieses Jahres (Hinweis in der Liste)?
 * Satzung: § 4 Abs. 3
 * @param {(Mitgliedschaft & { status: string })[]} liste
 * @param {string} heute
 */
export function endenZumJahreswechsel(liste, heute) {
  const ende = `${heute.slice(0, 4)}-12-31`;
  return liste.filter(m => m.status === 'gekuendigt' && m.ausgetreten_am === ende).length;
}
