/*
 * Regeln für Vorstand und Mitgliederversammlung (V1, Satzung §§ 4–10): Fristen der Einberufung, Q1-Prüfung,
 * 10 %-Verlangen, Beschlussfähigkeit, Mehrheiten je Beschlussart mit ihrer Bezugsgröße, Stichentscheid, Umlauf,
 * Amtszeit. Reine Funktionen ohne DOM; Datum als `YYYY-MM-DD` (Kalendertage, ohne Uhrzeit) – den Tag in Europe/Berlin
 * liefern die Aufrufer (`js/zeit.js`). Offene Auslegungen: Konzept Kap. 9 Nr. 16, 28–32.
 *
 * Die einfache Mehrheit im Vorstand steht in `vorstand.js`, die Zweidrittelmehrheit beim Ausschluss in
 * `mitgliedschaft.js` – `ergebnis` nutzt beide, damit jede Regel nur einmal existiert.
 */
import { ausschlussBeschlossen } from './mitgliedschaft.js';
import { vorstandBeschlossen } from './vorstand.js';

/**
 * Tage, die die Satzung als „eine Woche“ bzw. „4 Wochen“ nennt.
 * Satzung: § 7 Abs. 3, § 7 Abs. 4, § 8 Abs. 2, § 10 Abs. 2
 */
export const WOCHE = 7;
/** Satzung: § 8 Abs. 2, § 10 Abs. 2 */
export const VIER_WOCHEN = 28;

/**
 * Datum plus Tage (auch negativ), Kalendertage ohne Zeitzone.
 * @param {string} datum YYYY-MM-DD
 * @param {number} tage
 */
export function plusTage(datum, tage) {
  const d = new Date(`${datum}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + tage);
  return d.toISOString().slice(0, 10);
}

// ---------------------------------------------------------------------------------------------------------------
// Vorstand (§ 7)
// ---------------------------------------------------------------------------------------------------------------

/**
 * Letzter Tag der Einladung zu einer Vorstandssitzung, damit die Frist von einer Woche gewahrt ist – eine Soll-Vorschrift:
 * eine kürzere Frist macht die Sitzung nicht ungültig, die App weist nur darauf hin.
 * Satzung: § 7 Abs. 3
 * @param {string} sitzung Tag der Sitzung
 */
export const vorstandEinladungSpaetestens = sitzung => plusTage(sitzung, -WOCHE);

/**
 * Ist die Einberufungsfrist der Vorstandssitzung (eine Woche) eingehalten?
 * Satzung: § 7 Abs. 3
 * @param {string} einladung Tag der Einladung
 * @param {string} sitzung Tag der Sitzung
 */
export const vorstandFristGewahrt = (einladung, sitzung) => einladung <= vorstandEinladungSpaetestens(sitzung);

/**
 * Muss der Vorsitzende den Vorstand einberufen? Ja, wenn mindestens ein Drittel der Vorstandsmitglieder es verlangt.
 * Satzung: § 7 Abs. 3
 * @param {number} verlangen Zahl der Vorstandsmitglieder, die eine Sitzung verlangen
 * @param {number} vorstand Zahl der Vorstandsmitglieder – besetzte Ämter (Auslegung, Konzept Kap. 9 Nr. 31)
 */
export const vorstandEinberufungVerlangt = (verlangen, vorstand) => vorstand > 0 && verlangen >= 1 && verlangen * 3 >= vorstand;

/**
 * Hat der Vorstand in einem Jahr mindestens einmal getagt (Pflicht: mindestens einmal jährlich)?
 * Satzung: § 7 Abs. 3
 * @param {string[]} sitzungen Tage der Sitzungen
 * @param {number} jahr
 */
export const vorstandJahressitzung = (sitzungen, jahr) => sitzungen.some(s => Number(s.slice(0, 4)) === jahr);

/**
 * Ist der Vorstand beschlussfähig? Mehr als die Hälfte seiner Mitglieder anwesend; eine wegen Beschlussunfähigkeit
 * erneut einberufene Sitzung ist es ohne Rücksicht auf die Zahl der Erschienenen. `erneut` setzen die Aufrufer nur,
 * wenn die Einberufung binnen einer Woche erfolgte (`erneuteEinberufungBis`) und die Einladung darauf hinweist.
 * Bezugsgröße: besetzte Ämter (Konzept Kap. 9 Nr. 31).
 * Satzung: § 7 Abs. 4
 * @param {number} anwesend
 * @param {number} vorstand Zahl der Vorstandsmitglieder
 * @param {boolean} [erneut] erneut einberufene Sitzung
 */
export const vorstandBeschlussfaehig = (anwesend, vorstand, erneut = false) => erneut || anwesend * 2 > vorstand;

/**
 * Bis wann beruft der Vorsitzende nach einer beschlussunfähigen Sitzung erneut ein? Innerhalb einer Woche.
 * Satzung: § 7 Abs. 4
 * @param {string} sitzung Tag der beschlussunfähigen Sitzung
 */
export const erneuteEinberufungBis = sitzung => plusTage(sitzung, WOCHE);

/**
 * Wessen Stimme entscheidet bei Stimmengleichheit im Vorstand? Die des Vorsitzenden, bei dessen Abwesenheit die des
 * stellvertretenden Vorsitzenden; sind beide abwesend, gibt es keinen Stichentscheid (dann nicht beschlossen – Auslegung,
 * Konzept Kap. 9 Nr. 32).
 * Satzung: § 7 Abs. 5
 * @param {{ vorsitz: boolean, stellvertretung: boolean }} anwesend
 * @returns {'vorsitz' | 'stv_vorsitz' | null}
 */
export const stichentscheidDurch = anwesend => (anwesend.vorsitz ? 'vorsitz' : anwesend.stellvertretung ? 'stv_vorsitz' : null);

/**
 * Ist ein Beschluss im schriftlichen Verfahren (Umlauf) möglich? Nur wenn alle Vorstandsmitglieder zustimmen – ein Nein
 * oder eine fehlende Antwort zum Verfahren schließt ihn aus (Lesart „Zustimmung zum Verfahren“, Konzept Kap. 9 Nr. 16).
 * Satzung: § 7 Abs. 7
 * @param {number} zustimmungen Vorstandsmitglieder, die dem Verfahren zugestimmt haben
 * @param {number} vorstand Zahl der Vorstandsmitglieder
 */
export const umlaufMoeglich = (zustimmungen, vorstand) => vorstand > 0 && zustimmungen === vorstand;

/**
 * Ende der regulären Amtszeit: gewählt auf zwei Jahre, das Ende fällt auf den zweiten Jahrestag der Wahl (§ 187 Abs. 1,
 * § 188 Abs. 2 BGB; fehlt der Tag – Wahl am 29.02. –, der letzte Tag des Monats, § 188 Abs. 3 BGB). Danach bleibt das
 * Vorstandsmitglied bis zur Wahl eines neuen Vorstands im Amt – das Datum zeigt nur, wann die Neuwahl fällig ist.
 * Satzung: § 7 Abs. 1
 * @param {string} wahl Tag der Wahl
 */
export function amtszeitEnde(wahl) {
  const [j, m, t] = wahl.split('-').map(Number);
  const letzter = new Date(Date.UTC(j + 2, m, 0)).getUTCDate();
  return `${j + 2}-${String(m).padStart(2, '0')}-${String(Math.min(t, letzter)).padStart(2, '0')}`;
}

/**
 * Wählt eine Mitgliederversammlung neu? Ja, wenn sie im Kalenderjahr des Amtsendes oder später stattfindet – die
 * ordentliche MV liegt im ersten Quartal, ein Warten auf die Versammlung des Folgejahres verlängerte die Amtszeit um fast
 * ein Jahr (Auslegung, Konzept Kap. 9 Nr. 28). Ein hinzugewähltes Mitglied (Ergänzung bis zur nächsten Wahl) hat keine
 * eigene Amtszeit – `wahl` null: die nächste Versammlung wählt.
 * Satzung: § 7 Abs. 1, § 8 Abs. 1
 * @param {string | null} wahl Tag der Wahl durch die Mitgliederversammlung (null: hinzugewählt)
 * @param {string} termin Tag der Mitgliederversammlung
 */
export const neuwahlFaellig = (wahl, termin) => wahl === null || termin.slice(0, 4) >= amtszeitEnde(wahl).slice(0, 4);

// ---------------------------------------------------------------------------------------------------------------
// Mitgliederversammlung (§ 8, § 10 Abs. 2)
// ---------------------------------------------------------------------------------------------------------------

/**
 * Liegt die Versammlung im ersten Quartal (ordentliche Mitgliederversammlung, Geschäftsjahr = Kalenderjahr)?
 * Satzung: § 8 Abs. 1, § 1 Abs. 4
 * @param {string} termin
 */
export const istErstesQuartal = termin => Number(termin.slice(5, 7)) <= 3;

/**
 * Letzter Tag der Einladung zur Mitgliederversammlung: mindestens 4 Wochen vorher (MV am 15.03. → spätestens 15.02.).
 * Satzung: § 8 Abs. 2
 * @param {string} termin
 */
export const mvEinladungSpaetestens = termin => plusTage(termin, -VIER_WOCHEN);

/**
 * Ist die Einladung zur Mitgliederversammlung rechtzeitig? Gerechnet ab dem Versand (Auslegung, Konzept Kap. 9 Nr. 29 –
 * bei Briefen ein paar Tage Puffer einplanen).
 * Satzung: § 8 Abs. 2
 * @param {string} einladung Tag des Versands
 * @param {string} termin
 */
export const mvFristGewahrt = (einladung, termin) => einladung <= mvEinladungSpaetestens(termin);

/**
 * Letzter Tag für einen Antrag auf Ergänzung der Tagesordnung: spätestens eine Woche vor dem Termin.
 * Satzung: § 8 Abs. 2
 * @param {string} termin
 */
export const ergaenzungsantragFrist = termin => plusTage(termin, -WOCHE);

/**
 * Ist ein Ergänzungsantrag rechtzeitig eingegangen? Dann ist die Tagesordnung zu ergänzen (Bekanntgabe zu Beginn).
 * Satzung: § 8 Abs. 2
 * @param {string} eingang
 * @param {string} termin
 */
export const ergaenzungRechtzeitig = (eingang, termin) => eingang <= ergaenzungsantragFrist(termin);

/**
 * Wie viele Mitglieder müssen eine außerordentliche Versammlung verlangen? Mindestens 10 % der Vereinsmitglieder
 * (aufgerundet, mindestens eines).
 * Satzung: § 8 Abs. 1
 * @param {number} mitglieder Zahl der Vereinsmitglieder am Tag des Verlangens
 */
export const minderheitsverlangenNoetig = mitglieder => Math.max(1, Math.ceil(mitglieder / 10));

/**
 * Ist das Minderheitsverlangen erreicht? Mindestens 10 % der Vereinsmitglieder, schriftlich mit Gründen.
 * Satzung: § 8 Abs. 1
 * @param {number} antragsteller
 * @param {number} mitglieder
 */
export const minderheitsverlangenErreicht = (antragsteller, mitglieder) => antragsteller >= minderheitsverlangenNoetig(mitglieder);

/**
 * Bis wann lädt der Vorstand ein, wenn die Auflösung oder Schließung des Kindergartens bekannt wird? Gelesen als
 * Einladung binnen vier Wochen nach Bekanntwerden (Auslegung, Konzept Kap. 9 Nr. 30).
 * Satzung: § 10 Abs. 2
 * @param {string} bekannt Tag des Bekanntwerdens
 */
export const einladungBeiSchliessungBis = bekannt => plusTage(bekannt, VIER_WOCHEN);

// ---------------------------------------------------------------------------------------------------------------
// Mehrheiten je Beschlussart
// ---------------------------------------------------------------------------------------------------------------

/**
 * @typedef {'vorstand' | 'ausschluss' | 'mv' | 'mindestbeitrag' | 'satzung' | 'zweck' | 'aufloesung'} Beschlussart
 * @typedef {'gueltige' | 'abgegebene' | 'anwesende_personen' | 'anwesende_stimmberechtigte' | 'anwesende_mitglieder'} Bezugsgroesse
 * @typedef {{ ja: number, nein: number, enthaltungen?: number, stichentscheid?: boolean }} Stimmen
 * @typedef {{ anwesendePersonen?: number, anwesendeStimmberechtigte?: number, anwesendeMitglieder?: number,
 *   topAngekuendigt?: boolean, eigensEinberufen?: boolean }} Versammlung
 * @typedef {{ angenommen: boolean, bezug: Bezugsgroesse, noetig: number | null,
 *   hindernis: null | 'stimmen' | 'zuviele' | 'anwesende' | 'top' | 'eigens' }} Ergebnis
 */

/**
 * Bezugsgröße je Beschlussart (Konzept Kap. 9 Nr. 2).
 * Satzung: § 4 Abs. 4, § 5 Abs. 2, § 7 Abs. 5, § 8 Abs. 3, § 8 Abs. 6, § 10 Abs. 1
 */
export const BEZUG = /** @type {const} */ ({
  vorstand: 'gueltige', // § 7 Abs. 5: Enthaltungen ungültig
  ausschluss: 'gueltige', // § 4 Abs. 4 mit § 7 Abs. 5 (F16)
  mv: 'abgegebene', // § 8 Abs. 3: ohne Enthaltungen (F5)
  mindestbeitrag: 'anwesende_personen', // § 5 Abs. 2: Mitglieder bzw. deren Vertretung, keine Gäste (F27)
  satzung: 'anwesende_stimmberechtigte', // § 8 Abs. 6
  zweck: 'anwesende_stimmberechtigte', // § 8 Abs. 6
  aufloesung: 'anwesende_mitglieder', // § 10 Abs. 1
});

/** Gültige Stimmenzahl (ganze Zahl ≥ 0) @param {number | undefined} n */
const zahl = n => n === undefined || (Number.isInteger(n) && n >= 0);

/**
 * Ergebnis einer Abstimmung je Beschlussart – mit der richtigen Mehrheit und Bezugsgröße:
 * - Vorstand: einfache Mehrheit der gültigen Stimmen, Enthaltungen ungültig, Stichentscheid (§ 7 Abs. 5).
 * - Ausschluss: Zweidrittelmehrheit der gültigen Stimmen im Vorstand (§ 4 Abs. 4, F16).
 * - MV allgemein (Ja/Nein, z. B. Entlastung; Wahlen mit mehreren Kandidaten erst in V5): einfache Mehrheit der
 *   abgegebenen Stimmen ohne Enthaltungen (§ 8 Abs. 3, F5); bei Gleichstand entscheidet die Stimme des/der Vorsitzenden
 *   (§ 8 Abs. 4) – `stichentscheid` nur, wenn der/die Vorsitzende anwesend war und Ja gestimmt hat; eine Vertretung kennt
 *   § 8 Abs. 4 nicht.
 * - Änderung des Mindestbeitrags: ⅔ der anwesenden Personen – Mitglieder bzw. deren Vertretung, keine Gäste (§ 5 Abs. 2,
 *   F27).
 * - Satzungs- bzw. Zweckänderung: ⅔ der anwesenden Stimmberechtigten, nur als eigener, angekündigter TOP (§ 8 Abs. 6).
 * - Auflösung: ⅔ der anwesenden Mitglieder, nur in einer eigens dazu einberufenen Versammlung (§ 10 Abs. 1).
 * `noetig`: mindestens nötige Ja-Stimmen bei einer festen Bezugsgröße (⅔ der Anwesenden), sonst null.
 * Die MV ist unabhängig von der Zahl der Anwesenden beschlussfähig (§ 8 Abs. 5). Die Beschlussfähigkeit des Vorstands
 * prüfen die Aufrufer mit `vorstandBeschlussfaehig`.
 * Satzung: § 4 Abs. 4, § 5 Abs. 2, § 7 Abs. 5, § 8 Abs. 3, § 8 Abs. 4, § 8 Abs. 5, § 8 Abs. 6, § 10 Abs. 1
 * @param {Beschlussart} art
 * @param {Stimmen} s
 * @param {Versammlung} [v]
 * @returns {Ergebnis}
 */
export function ergebnis(art, s, v = {}) {
  const bezug = BEZUG[art];
  /** @param {Ergebnis['hindernis']} hindernis */
  const nicht = hindernis => ({ angenommen: false, bezug, noetig: null, hindernis });
  if (!zahl(s.ja) || !zahl(s.nein) || !zahl(s.enthaltungen)) return nicht('stimmen');
  const abgegeben = s.ja + s.nein + (s.enthaltungen ?? 0);
  if (art === 'vorstand') return { angenommen: vorstandBeschlossen(s), bezug, noetig: null, hindernis: null };
  if (art === 'ausschluss') return { angenommen: ausschlussBeschlossen(s), bezug, noetig: null, hindernis: null };
  if (art === 'mv') return { angenommen: s.ja + s.nein > 0 && (s.ja > s.nein || (s.ja === s.nein && !!s.stichentscheid)), bezug, noetig: null, hindernis: null };
  if ((art === 'satzung' || art === 'zweck') && !v.topAngekuendigt) return nicht('top');
  if (art === 'aufloesung' && !v.eigensEinberufen) return nicht('eigens');
  const anwesend = bezug === 'anwesende_personen' ? v.anwesendePersonen : bezug === 'anwesende_stimmberechtigte' ? v.anwesendeStimmberechtigte : v.anwesendeMitglieder;
  if (anwesend === undefined || !Number.isInteger(anwesend) || anwesend < 1) return nicht('anwesende');
  if (abgegeben > anwesend) return nicht('zuviele');
  const noetig = Math.ceil((anwesend * 2) / 3);
  return { angenommen: s.ja >= noetig, bezug, noetig, hindernis: null };
}
