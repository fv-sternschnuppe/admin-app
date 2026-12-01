/*
 * Mitgliedsbeitrag nach Satzung § 4 Abs. 3, 5, 8–9 und § 5: Beitragsjahr, Fälligkeit, Mindestbeitrag mit Gültigkeit,
 * Sollbetrag mit Ermäßigung bzw. Erlass, Rückstand, Ausschlussreife, kein Einzug nach Kündigung. Reine Funktionen
 * ohne DOM; Beträge in Cent (Ganzzahl), Daten als YYYY-MM-DD bzw. Monate als YYYY-MM (Europe/Berlin).
 * Auslegungen: Konzept Kap. 2.2 und Kap. 9 Nr. 6 (Beitragsjahr – vorbehaltlich Beschluss der Mitgliederversammlung).
 */

/** Mindestbeitrag laut Satzung in Cent, bis die Mitgliederversammlung einen anderen festsetzt (§ 5 Abs. 1–2) */
export const MINDESTBEITRAG_SATZUNG = 1200;

/** Rückstand, ab dem ein Ausschluss möglich ist: länger als ein halbes Jahr (§ 4 Abs. 3) */
export const RUECKSTAND_MONATE_AUSSCHLUSS = 6;

/**
 * @typedef {{ nr: number, beginn: string, ende: string }} Beitragsjahr  nr ab 1; beginn/ende YYYY-MM-DD
 * @typedef {{ betrag: number, gueltigAb: string }} Mindestbeitrag  betrag in Cent, gültig ab YYYY-MM-DD (MV-Beschluss)
 * @typedef {null | { art: 'erlass' } | { art: 'ermaessigung', betrag: number }} Nachlass  Beschluss des Vorstands
 */

/**
 * Beitragsjahr an einem Tag: zwölf Monate ab dem Monat, in dem die Mitgliedschaft wirksam wurde (rollierend, nicht
 * Kalenderjahr). Beispiel: wirksam im März 2027 → März 2027 – Februar 2028, März 2028 – Februar 2029 …
 * Vor dem Beitrittsmonat: null.
 * Satzung: § 5 Abs. 1, 3
 * @param {string} wirksamAb Tag, ab dem die Mitgliedschaft wirksam ist (YYYY-MM-DD)
 * @param {string} tag YYYY-MM-DD
 * @returns {Beitragsjahr | null}
 */
export function beitragsjahr(wirksamAb, tag) {
  const abstand = monatsindex(tag) - monatsindex(wirksamAb);
  if (abstand < 0) return null;
  const nr = Math.floor(abstand / 12) + 1;
  const start = monatsindex(wirksamAb) + (nr - 1) * 12;
  return { nr, beginn: `${monat(start)}-01`, ende: letzterTag(monat(start + 11)) };
}

/**
 * Wann ist der Beitrag eines Beitragsjahres fällig? Im Voraus, also zu Beginn des Beitragsjahres; hat der
 * Kassenwart den Einzugsmonat verschoben (Ausgleich der Buchungen, Konzept 2.2), am Ersten dieses Monats innerhalb des
 * Beitragsjahres – bis dahin ist der Beitrag nicht rückständig.
 * Satzung: § 5 Abs. 3
 * @param {Beitragsjahr} jahr
 * @param {number} einzugsmonat 1–12
 * @returns {string} YYYY-MM-DD
 */
export function faelligAm(jahr, einzugsmonat) {
  if (!Number.isInteger(einzugsmonat) || einzugsmonat < 1 || einzugsmonat > 12) throw new RangeError('Einzugsmonat 1–12');
  const start = monatsindex(jahr.beginn);
  const versatz = (einzugsmonat - 1 - (start % 12) + 12) % 12;
  return `${monat(start + versatz)}-01`;
}

/**
 * Welcher Mindestbeitrag gilt für ein Beitragsjahr? Der, der zu Beginn des Beitragsjahres gilt (Konzept 2.2): der
 * jüngste Beschluss der Mitgliederversammlung, der bis dahin wirksam ist; ohne Beschluss der Betrag der Satzung.
 * Satzung: § 5 Abs. 1–2
 * @param {Mindestbeitrag[]} beschluesse
 * @param {string} beginn Beginn des Beitragsjahres
 * @returns {number} Cent
 */
export function mindestbeitragAm(beschluesse, beginn) {
  const gueltig = beschluesse.filter(b => b.gueltigAb <= beginn).sort((a, b) => a.gueltigAb.localeCompare(b.gueltigAb));
  return gueltig.length ? gueltig[gueltig.length - 1].betrag : MINDESTBEITRAG_SATZUNG;
}

/**
 * Ist ein gewählter Beitrag zulässig? Mindestens der Mindestbeitrag, sonst im Belieben des Mitglieds; ganze Cent.
 * Satzung: § 5 Abs. 1
 * @param {number} betrag Cent
 * @param {number} mindestbeitrag Cent
 */
export function beitragZulaessig(betrag, mindestbeitrag) {
  return Number.isInteger(betrag) && betrag >= mindestbeitrag;
}

/**
 * Sollbetrag eines Beitragsjahres: der gewählte Beitrag (nicht unter dem Mindestbeitrag), außer der Vorstand hat ihn
 * auf Antrag ermäßigt oder erlassen, weil das Mitglied den Verein durch gemeinnützige Arbeit fördert – dann auch
 * unter dem Mindestbeitrag.
 * Satzung: § 4 Abs. 9, § 5 Abs. 1
 * @param {number} beitrag gewählter Beitrag in Cent
 * @param {number} mindestbeitrag Cent
 * @param {Nachlass} nachlass
 * @returns {number} Cent
 */
export function sollbetrag(beitrag, mindestbeitrag, nachlass = null) {
  if (nachlass?.art === 'erlass') return 0;
  if (nachlass?.art === 'ermaessigung') {
    if (!Number.isInteger(nachlass.betrag) || nachlass.betrag < 0) throw new RangeError('Ermäßigter Betrag in ganzen Cent, nicht negativ');
    return Math.min(nachlass.betrag, Math.max(beitrag, mindestbeitrag));
  }
  return Math.max(beitrag, mindestbeitrag);
}

/**
 * Wird der Beitrag eines Beitragsjahres noch erhoben? Nur, wenn bei Fälligkeit eine Mitgliedschaft besteht und vorher
 * keine Kündigung eingegangen ist (Konzept 2.2: Fällt bis zum Ende der Mitgliedschaft noch ein Einzug, wird er nicht
 * mehr erhoben). Bereits gezahlte Beiträge werden nicht erstattet.
 * Satzung: § 4 Abs. 3, 5
 * @param {{ wirksamAb: string, endeAm: string | null, kuendigungAm: string | null }} m
 * @param {string} faellig YYYY-MM-DD
 */
export function beitragErheben(m, faellig) {
  if (faellig < m.wirksamAb.slice(0, 7) + '-01') return false;
  if (m.endeAm !== null && faellig > m.endeAm) return false;
  return m.kuendigungAm === null || m.kuendigungAm >= faellig;
}

/**
 * Seit wie vielen vollen Monaten ist ein Beitrag rückständig? 0, solange er nicht fällig oder bezahlt ist.
 * Satzung: § 4 Abs. 3, § 5 Abs. 3
 * @param {string} faellig
 * @param {string | null} bezahltAm
 * @param {string} tag
 */
export function monateImRueckstand(faellig, bezahltAm, tag) {
  const bis = bezahltAm !== null && bezahltAm < tag ? bezahltAm : tag;
  if (bis < faellig || (bezahltAm !== null && bezahltAm <= faellig)) return 0;
  let monate = monatsindex(bis) - monatsindex(faellig);
  if (Number(bis.slice(8)) < Number(faellig.slice(8))) monate -= 1;
  return Math.max(0, monate);
}

/**
 * Ist ein Ausschluss wegen Beitragsrückstands möglich? Wenn das Mitglied trotz Mahnung länger als ein halbes Jahr im
 * Rückstand ist. Nur ein Hinweis an den Vorstand – ausschließen kann allein er mit Zweidrittelmehrheit (§ 4 Abs. 4).
 * „Länger als ein halbes Jahr“: nach Ablauf von sechs Monaten ab Fälligkeit, also ab dem Tag danach.
 * Satzung: § 4 Abs. 3
 * @param {{ faellig: string, bezahltAm: string | null, gemahntAm: string | null }} b
 * @param {string} tag
 */
export function ausschlussreif(b, tag) {
  if (b.bezahltAm !== null && b.bezahltAm <= tag) return false;
  if (b.gemahntAm === null || b.gemahntAm > tag || b.gemahntAm < b.faellig) return false;
  return tag > plusMonate(b.faellig, RUECKSTAND_MONATE_AUSSCHLUSS);
}

/** Monate seit Jahr 0 (YYYY-MM… → Zahl) @param {string} d */
const monatsindex = d => Number(d.slice(0, 4)) * 12 + Number(d.slice(5, 7)) - 1;

/** YYYY-MM aus Monatsindex @param {number} i */
const monat = i => `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`;

/** Letzter Tag eines Monats YYYY-MM @param {string} m */
function letzterTag(m) {
  const d = new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0));
  return d.toISOString().slice(0, 10);
}

/**
 * Datum plus n Monate (am Monatsende gekürzt, z. B. 31.08. + 6 Monate = 28./29.02.).
 * @param {string} datum YYYY-MM-DD
 * @param {number} n
 */
export function plusMonate(datum, n) {
  const ziel = monat(monatsindex(datum) + n);
  const ende = letzterTag(ziel);
  const tag = Math.min(Number(datum.slice(8)), Number(ende.slice(8)));
  return `${ziel}-${String(tag).padStart(2, '0')}`;
}
