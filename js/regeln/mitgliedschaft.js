/*
 * Mitgliedschaft nach Satzung § 4: Status und erlaubte Übergänge, Beginn und Ende, Kündigungsfrist, Stimmrecht,
 * Ende eines Amts mit der Mitgliedschaft. Reine Funktionen ohne DOM; Daten als YYYY-MM-DD (Europe/Berlin).
 * Auslegungen der Satzung: Konzept Kap. 9 Nr. 7–14, vom Vorstand entschieden (F11–F14, F16–F19).
 */

/**
 * @typedef {'beantragt' | 'aufgenommen' | 'aktiv' | 'abgelehnt' | 'zurueckgezogen' | 'gekuendigt' | 'ausgeschlossen'
 *   | 'verstorben' | 'erloschen' | 'ausgetreten'} Status
 * @typedef {'natuerlich' | 'juristisch'} Art  juristisch: juristische Person oder Personenvereinigung (§ 4 Abs. 1)
 */

/** Alle Status der Mitgliedschaft (Konzept Kap. 2.1) */
export const STATUS = Object.freeze(/** @type {const} */ ([
  'beantragt', 'aufgenommen', 'aktiv', 'abgelehnt', 'zurueckgezogen', 'gekuendigt', 'ausgeschlossen', 'verstorben', 'erloschen', 'ausgetreten',
]));

/**
 * Sind juristische Personen und Personenvereinigungen stimmberechtigt? Auslegung von § 4 Abs. 6–7 (Konzept Kap. 9
 * Nr. 7, entschieden F11): Die Altersgrenze betrifft nur natürliche Personen.
 */
export const JURISTISCHE_PERSONEN_STIMMBERECHTIGT = true;

/** Kündigungsfrist: mindestens 4 Wochen vor Ende des Kalenderjahres (§ 4 Abs. 3) */
export const KUENDIGUNGSFRIST_TAGE = 28;

/**
 * Erlaubte Übergänge. Endzustände (abgelehnt, zurückgezogen, ausgeschlossen, verstorben, erloschen, ausgetreten) haben
 * keine. Vor der Aushändigung besteht noch keine Mitgliedschaft: Ein Antrag kann zurückgezogen werden oder sich
 * erledigen (z. B. Tod vor der Aushändigung) – „zurückgezogen“ (Konzept Kap. 9 Nr. 8). Eine Kündigung lässt die
 * Mitgliedschaft bis zum Wirksamwerden bestehen; bis dahin kann sie auch durch Tod, Erlöschen oder Ausschluss enden.
 * Eine zugegangene Kündigung lässt sich nicht einseitig zurücknehmen (kein Weg zurück nach „aktiv“).
 * @type {Readonly<Record<Status, readonly Status[]>>}
 */
const UEBERGAENGE = Object.freeze({
  beantragt: ['aufgenommen', 'abgelehnt', 'zurueckgezogen'],
  aufgenommen: ['aktiv', 'zurueckgezogen'],
  aktiv: ['gekuendigt', 'ausgeschlossen', 'verstorben', 'erloschen'],
  gekuendigt: ['ausgetreten', 'ausgeschlossen', 'verstorben', 'erloschen'],
  abgelehnt: [],
  zurueckgezogen: [],
  ausgeschlossen: [],
  verstorben: [],
  erloschen: [],
  ausgetreten: [],
});

/**
 * Darf der Status so wechseln?
 * - Antrag → Annahme oder Ablehnung durch den Vorstand (Abs. 1–2, Ablehnung ohne Begründung)
 * - Annahme → aktiv erst mit Aushändigung der Aufnahmebestätigung (Abs. 2)
 * - Ende durch Kündigung, Tod, Ausschluss oder Verlust der Rechtspersönlichkeit (Abs. 3); Tod nur bei natürlichen,
 *   Erlöschen nur bei juristischen Personen bzw. Personenvereinigungen (bei diesen: Auflösung)
 *
 * Satzung: § 4 Abs. 1–3
 * @param {Status} von
 * @param {Status} nach
 * @param {Art} art
 */
export function uebergangErlaubt(von, nach, art) {
  if (nach === 'verstorben' && art !== 'natuerlich') return false;
  if (nach === 'erloschen' && art !== 'juristisch') return false;
  return UEBERGAENGE[von].includes(nach);
}

/**
 * Ab wann ist die Mitgliedschaft wirksam? Sie beginnt mit der Annahme durch den Vorstand und wird mit der
 * Aushändigung der schriftlichen Aufnahmebestätigung wirksam – also am Tag der Aushändigung, die nicht vor der
 * Annahme liegen kann.
 *
 * Satzung: § 4 Abs. 2
 * @param {string} angenommenAm Beschluss des Vorstands
 * @param {string | null} ausgehaendigtAm Aushändigung der Aufnahmebestätigung (null: noch nicht)
 * @returns {string | null} Datum, ab dem die Mitgliedschaft wirksam ist, sonst null
 */
export function wirksamAb(angenommenAm, ausgehaendigtAm) {
  if (ausgehaendigtAm === null) return null;
  if (ausgehaendigtAm < angenommenAm) throw new RangeError('Die Aufnahmebestätigung kann nicht vor der Annahme ausgehändigt werden.');
  return ausgehaendigtAm;
}

/**
 * Zu wann wirkt eine Kündigung? Schriftlich und mindestens 4 Wochen vor Ende des Kalenderjahres → zum 31.12.
 * desselben Jahres; später eingegangen → zum 31.12. des Folgejahres (nächster zulässiger Termin). Stichtag ist der
 * Eingang beim Verein. Auslegung: Konzept Kap. 9 Nr. 9.
 *
 * Satzung: § 4 Abs. 3
 * @param {string} eingangAm Eingang der schriftlichen Kündigung
 * @returns {string} letzter Tag der Mitgliedschaft (31.12.)
 */
export function kuendigungWirksamZum(eingangAm) {
  const jahr = Number(eingangAm.slice(0, 4));
  return eingangAm <= spaetesterEingang(jahr) ? `${jahr}-12-31` : `${jahr + 1}-12-31`;
}

/**
 * Letzter Tag, an dem eine Kündigung noch zum Ende dieses Jahres eingehen kann (31.12. minus 4 Wochen = 3.12.).
 *
 * Satzung: § 4 Abs. 3
 * @param {number} jahr
 */
export function spaetesterEingang(jahr) {
  return tageVorher(`${jahr}-12-31`, KUENDIGUNGSFRIST_TAGE);
}

/**
 * @typedef {{ art: 'kuendigung', eingangAm: string }
 *   | { art: 'ausschluss', beschlossenAm: string }
 *   | { art: 'tod', am: string }
 *   | { art: 'erloschen', am: string }} Beendigung
 */

/**
 * Letzter Tag der Mitgliedschaft je Beendigungsgrund. Ausschluss (Vorstandsbeschluss), Tod und Verlust der
 * Rechtspersönlichkeit beenden sie am Tag des Ereignisses – beim Ausschluss am Tag des Beschlusses (Konzept Kap. 9
 * Nr. 10); eine Kündigung erst zum Jahresende.
 *
 * Satzung: § 4 Abs. 3
 * @param {Beendigung} b
 * @returns {string}
 */
export function endeDerMitgliedschaft(b) {
  switch (b.art) {
    case 'kuendigung': return kuendigungWirksamZum(b.eingangAm);
    case 'ausschluss': return b.beschlossenAm;
    case 'tod': case 'erloschen': return b.am;
  }
}

/**
 * Ist jemand an einem Tag Mitglied? Ab dem Tag der Wirksamkeit bis einschließlich zum letzten Tag.
 *
 * Satzung: § 4 Abs. 2–3
 * @param {{ wirksamAb: string | null, endeAm: string | null }} m
 * @param {string} tag
 */
export function istMitglied(m, tag) {
  return m.wirksamAb !== null && m.wirksamAb <= tag && (m.endeAm === null || m.endeAm >= tag);
}

/**
 * Stimmberechtigt in der Mitgliederversammlung? Jedes Mitglied hat eine Stimme (Abs. 6), wenn es das 18. Lebensjahr
 * vollendet hat (Abs. 7). Gespeichert wird nur „volljährig ja/nein“ (Konzept F2); unbekannt zählt als nein.
 * Juristische Personen und Personenvereinigungen: siehe JURISTISCHE_PERSONEN_STIMMBERECHTIGT; sie stimmen durch
 * eine vertretungsberechtigte Person ab.
 *
 * Satzung: § 4 Abs. 6–7
 * @param {{ art: Art, volljaehrig: boolean | null, wirksamAb: string | null, endeAm: string | null }} m
 * @param {string} tag Tag der Mitgliederversammlung
 */
export function stimmberechtigt(m, tag) {
  if (!istMitglied(m, tag)) return false;
  return m.art === 'juristisch' ? JURISTISCHE_PERSONEN_STIMMBERECHTIGT : m.volljaehrig === true;
}

/**
 * Ist ein Ausschluss beschlossen? Der Vorstand entscheidet mit Zweidrittelmehrheit (§ 4 Abs. 4); gezählt werden wie
 * bei allen Vorstandsbeschlüssen nur gültige Stimmen – Enthaltungen gelten als ungültig (§ 7 Abs. 5). Ohne gültige
 * Stimme gibt es keinen Beschluss.
 *
 * Satzung: § 4 Abs. 4
 * @param {{ ja: number, nein: number }} stimmen
 */
export function ausschlussBeschlossen({ ja, nein }) {
  if (!Number.isInteger(ja) || !Number.isInteger(nein) || ja < 0 || nein < 0) return false;
  return ja + nein > 0 && ja * 3 >= (ja + nein) * 2;
}

/**
 * Bis wann gilt ein Amt? Bis zum Ende der Amtszeit, spätestens bis zum letzten Tag der Mitgliedschaft – ein Amt
 * können nur Mitglieder bekleiden (wie intern.hat_amt und aktuellesAmt in aemter.js).
 *
 * Satzung: § 7 Abs. 1
 * @param {string | null} amtBis Ende der Amtszeit (null: bis zur Neuwahl)
 * @param {string | null} mitgliedBis letzter Tag der Mitgliedschaft (null: offen)
 * @returns {string | null}
 */
export function amtGiltBis(amtBis, mitgliedBis) {
  if (amtBis === null) return mitgliedBis;
  if (mitgliedBis === null) return amtBis;
  return amtBis < mitgliedBis ? amtBis : mitgliedBis;
}

/**
 * Datum n Tage vor einem Datum (Kalenderdaten, ohne Uhrzeit).
 * @param {string} datum YYYY-MM-DD
 * @param {number} tage
 */
function tageVorher(datum, tage) {
  const d = new Date(`${datum}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - tage);
  return d.toISOString().slice(0, 10);
}
