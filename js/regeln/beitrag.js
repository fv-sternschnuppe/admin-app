/*
 * Mitgliedsbeitrag nach Satzung § 4 Abs. 3, 5, 8–9 und § 5: Beitragsjahr, Fälligkeit, Mindestbeitrag mit Gültigkeit,
 * Sollbetrag mit Ermäßigung bzw. Erlass, Rückstand, Ausschlussreife, Beitrag bis zum Ende der Mitgliedschaft. Reine Funktionen
 * ohne DOM; Beträge in Cent (Ganzzahl), Daten als YYYY-MM-DD bzw. Monate als YYYY-MM (Europe/Berlin).
 * Auslegungen: Konzept Kap. 2.2 und Kap. 9 Nr. 6 (Beitragsjahr – vorbehaltlich Beschluss der Mitgliederversammlung)
 * sowie Nr. 18–21 (Einzug als Stundung, Ermäßigung, Beitrag bis zum Ende, Frist für den Ausschluss; entschieden F23–F26).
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
 * Vor dem Beitrittsmonat: null. Die Satzung legt das Beitragsjahr nicht fest – Auslegung vorbehaltlich Beschluss der
 * Mitgliederversammlung (Konzept Kap. 9 Nr. 6); bei anderem Beschluss ist nur diese Funktion zu ändern.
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
 * Wann ist der Beitrag eines Beitragsjahres fällig? Im Voraus, also zu Beginn des Beitragsjahres.
 * Satzung: § 5 Abs. 3
 * @param {Beitragsjahr} jahr
 * @returns {string} YYYY-MM-DD
 */
export const faelligAm = jahr => jahr.beginn;

/**
 * Wann wird eingezogen bzw. bis wann ist zu zahlen? Am Ersten des Einzugsmonats innerhalb des Beitragsjahres. Hat der
 * Kassenwart den Einzugsmonat verschoben (Ausgleich der Buchungen, Konzept 2.2), stundet der Verein den Beitrag bis
 * dahin; Rückstand und Frist für den Ausschluss beginnen erst mit diesem Tag (entschieden F23, Konzept Kap. 9 Nr. 18).
 * Ohne Verschiebung ist das der Tag der Fälligkeit.
 * Satzung: § 5 Abs. 3
 * @param {Beitragsjahr} jahr
 * @param {number} einzugsmonat 1–12
 * @returns {string} YYYY-MM-DD
 */
export function einzugAm(jahr, einzugsmonat) {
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
 * unter dem Mindestbeitrag (entschieden F24, Konzept Kap. 9 Nr. 19). Eine „Ermäßigung“ über den Sollbetrag hinaus ändert
 * nichts. Ob ein Beschluss des Vorstands vorliegt, prüft nicht diese Funktion, sondern die Datenbank (mit B2).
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
 * Wird der Beitrag eines Beitragsjahres erhoben? Wenn bei Fälligkeit eine Mitgliedschaft besteht – auch nach einer
 * Kündigung bis zu deren Ende (entschieden F25: kein Verzicht). Bereits gezahlte Beiträge werden nicht erstattet
 * (§ 4 Abs. 5).
 * Satzung: § 5 Abs. 3, § 4 Abs. 3
 * @param {{ wirksamAb: string, endeAm: string | null }} m
 * @param {string} faellig YYYY-MM-DD
 */
export function beitragErheben(m, faellig) {
  if (faellig < m.wirksamAb.slice(0, 7) + '-01') return false;
  return m.endeAm === null || faellig <= m.endeAm;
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
  // volle Monate wie plusMonate (am Monatsende gekürzt): n, solange faellig + n Monate ≤ bis
  let monate = Math.max(0, monatsindex(bis) - monatsindex(faellig));
  while (monate > 0 && plusMonate(faellig, monate) > bis) monate -= 1;
  return monate;
}

/**
 * Stand eines Beitragsjahres nach Sollstellung und Zahlungen (Mockup B3, ADR 0015): erlassen (Soll 0 €), bezahlt,
 * teilweise bezahlt, offen (nichts bezahlt, Einzug noch nicht erreicht – Stundung F23) oder im Rückstand. Im Rückstand
 * ist ein nicht vollständig bezahlter Beitrag ab dem Einzug (Stundung F23, Frist F26) – auch bei einer Teilzahlung; `monate` zählt die vollen
 * Monate seitdem.
 * Satzung: § 5 Abs. 3, § 4 Abs. 3
 * @param {{ soll: number, bezahlt: number, einzugAm: string }} b Beträge in Cent
 * @param {string} tag YYYY-MM-DD
 * @returns {{ stand: 'erlassen' | 'bezahlt' | 'teilweise' | 'offen' | 'rueckstand', offen: number, rueckstand: boolean, monate: number }}
 */
export function beitragsstand(b, tag) {
  const offen = Math.max(0, b.soll - b.bezahlt);
  if (b.soll === 0) return { stand: 'erlassen', offen: 0, rueckstand: false, monate: 0 };
  if (offen === 0) return { stand: 'bezahlt', offen: 0, rueckstand: false, monate: 0 };
  const rueckstand = tag >= b.einzugAm;
  const monate = rueckstand ? monateImRueckstand(b.einzugAm, null, tag) : 0;
  const stand = b.bezahlt > 0 ? 'teilweise' : rueckstand ? 'rueckstand' : 'offen';
  return { stand, offen, rueckstand, monate };
}

/**
 * Ist ein Ausschluss wegen Beitragsrückstands möglich? Wenn das Mitglied trotz Mahnung länger als ein halbes Jahr im
 * Rückstand ist. Nur ein Hinweis an den Vorstand – ausschließen kann allein er mit Zweidrittelmehrheit (§ 4 Abs. 4).
 * „Länger als ein halbes Jahr“: nach Ablauf von sechs Monaten ab Fälligkeit bzw. Einzug (einzugAm), also ab dem Tag
 * danach; gemahnt sein muss nach der Fälligkeit und bis zum Stichtag (auch erst nach den sechs Monaten) – die Frist läuft
 * ab Fälligkeit, nicht ab der Mahnung
 * (entschieden F26, Konzept Kap. 9 Nr. 21).
 * Satzung: § 4 Abs. 3
 * @param {{ faellig: string, bezahltAm: string | null, gemahntAm: string | null }} b
 * @param {string} tag
 */
export function ausschlussreif(b, tag) {
  if (b.bezahltAm !== null && b.bezahltAm <= tag) return false;
  if (b.gemahntAm === null || b.gemahntAm > tag || b.gemahntAm < b.faellig) return false;
  return tag > plusMonate(b.faellig, RUECKSTAND_MONATE_AUSSCHLUSS);
}

/** Frühester Abstand zwischen Einzug und Mahnung in Tagen (Mockup B4, ADR 0016) */
export const MAHNUNG_FRUEHESTENS_TAGE = 28;

/**
 * Ab wann darf gemahnt werden? Vier Wochen nach dem Einzug (Überweisungen brauchen Zeit, Mockup B4) – damit liegt jede
 * Mahnung auch nach der Fälligkeit, wie `ausschlussreif` es verlangt (F26). Die Datenbank prüft dasselbe.
 * Satzung: § 4 Abs. 3, § 5 Abs. 3
 * @param {string} einzugAm YYYY-MM-DD
 */
export const mahnbarAb = einzugAm => plusTage(einzugAm, MAHNUNG_FRUEHESTENS_TAGE);

/**
 * Ab welchem Tag ist ein Ausschluss wegen Beitragsrückstands möglich (Hinweis an den Vorstand)? Am Tag nach Ablauf von
 * sechs Monaten ab Einzug (F23/F26), frühestens am Tag der Mahnung – derselbe erste Tag, an dem `ausschlussreif` gilt,
 * solange nicht gezahlt wird. Ohne Mahnung (oder mit einer Mahnung vor dem Einzug) nie: null.
 * Satzung: § 4 Abs. 3
 * @param {string} einzugAm
 * @param {string | null} gemahntAm früheste gültige Mahnung
 * @returns {string | null}
 */
export function ausschlussMoeglichAb(einzugAm, gemahntAm) {
  if (gemahntAm === null || gemahntAm < einzugAm) return null;
  const ab = plusTage(plusMonate(einzugAm, RUECKSTAND_MONATE_AUSSCHLUSS), 1);
  return gemahntAm > ab ? gemahntAm : ab;
}

/** Datum plus n Tage (YYYY-MM-DD) @param {string} datum @param {number} n */
function plusTage(datum, n) {
  const d = new Date(`${datum}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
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
