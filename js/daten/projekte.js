/*
 * Projekte (F2a, ADR 0027): Projekte (beschlossene Förderwünsche) mit Budget, zugeordneten Ausgaben samt Buchung und
 * Belegen, Erhöhungen; Ausgaben zum Zuordnen; Formulare prüfen; zuordnen, lösen, Geld binden, abrechnen (Kassenwart),
 * umgesetzt melden, Erhöhung eintragen bzw. löschen, Abrechnung zurücknehmen (Vorstand); Mittelverwendung je Jahr (mit Teilhabe als Summen).
 * Ohne DOM, getestet. Die Datenbank prüft dasselbe und die Rechte.
 */
import { beschlussHindernis } from '../regeln/foerderung.js';
import { budget, ausgegeben } from '../regeln/projekte.js';
import { centAus, ergebnis } from './beitraege.js';

/**
 * @typedef {import('./foerderung.js').Foerderwunsch & { umgesetzt_am: string | null, umgesetzt_text: string | null,
 *   umgesetzt_von_mitglied: string | null, abgerechnet_am: string | null, bericht: string | null, abgerechnet_von_mitglied: string | null,
 *   ruecknahme_am: string | null, ruecknahme_grund: string | null, ruecknahme_von_mitglied: string | null, zweckbindung_id: string | null }} ProjektZeile
 * @typedef {{ id: string, wunsch_id: string, buchung_id: string, betrag: number, verwendung_id: string | null, zugeordnet_am: string,
 *   zugeordnet_von_mitglied: string, geloest_am: string | null, geloest_von_mitglied: string | null, loesung_grund: string | null }} ProjektAusgabe
 * @typedef {{ id: string, wunsch_id: string, betrag: number, beschluss_am: string, verfahren: 'sitzung' | 'umlauf', ja_stimmen: number,
 *   nein_stimmen: number, enthaltungen: number, stichentscheid: boolean, fundstelle: string | null, erfasst_am: string, erfasst_von_mitglied: string }} Erhoehung
 * @typedef {ProjektZeile & { budget: number, ausgegeben: number, rest: number, ausgaben: ProjektAusgabe[], erhoehungen: Erhoehung[] }} Projekt
 * @typedef {{ id: string, nummer: string, datum: string, betrag: number, art: string, kategorie_id: string | null, gegenpartei: string | null,
 *   text: string, storno_von: string | null }} BuchungKurz
 * @typedef {{ id: string, buchung_id: string, art: string, rueckzug_freigegeben_am: string | null }} BelegKurz
 * @typedef {{ jahr: number, ideell: number, ideell_projekte: number, ideell_teilhabe: number, teilhabe: { betrag: number, anzahl: number, kinder: number },
 *   kategorien: Record<'weiterleitung' | 'material' | 'projekt', number>,
 *   projekte: { id: string, titel: string, kategorie: 'weiterleitung' | 'material' | 'projekt', herkunft: 'kita' | 'verein',
 *     stand: import('../regeln/foerderung.js').Stand, umgesetzt_am: string | null, abgerechnet_am: string | null, bericht: string | null,
 *     ausgegeben: number }[] }} Mittelverwendung
 * @typedef {{ ergebnis: 'beschlossen', datum: string, verfahren: 'sitzung' | 'umlauf', ja: string, nein: string, enthaltungen: string,
 *   stichentscheid: boolean, betrag: string, fundstelle: string }} ErhoehungFormular
 * @typedef {{ from: (tabelle: string) => any, rpc?: (name: string, args: object) => any }} Abfrage
 * @typedef {{ fehler: 'recht' | 'pruefung' | 'doppelt' | 'fehler' }} Fehler
 */

const SPALTEN = 'id, titel, beschreibung, kategorie, herkunft, eingereicht_am, betrag_geschaetzt, stand, beratung_am, beschluss_am, verfahren, ja_stimmen, nein_stimmen, enthaltungen, stichentscheid, fundstelle, betrag_beschlossen, grund, entschieden_am, erfasst_am, erfasst_von_mitglied, entschieden_von_mitglied, umgesetzt_am, umgesetzt_text, umgesetzt_von_mitglied, abgerechnet_am, bericht, abgerechnet_von_mitglied, ruecknahme_am, ruecknahme_grund, ruecknahme_von_mitglied, zweckbindung_id';
const AUSGABE = 'id, wunsch_id, buchung_id, betrag, verwendung_id, zugeordnet_am, zugeordnet_von_mitglied, geloest_am, geloest_von_mitglied, loesung_grund';
const ERHOEHUNG = 'id, wunsch_id, betrag, beschluss_am, verfahren, ja_stimmen, nein_stimmen, enthaltungen, stichentscheid, fundstelle, erfasst_am, erfasst_von_mitglied';
const BUCHUNG = 'id, nummer, datum, betrag, art, kategorie_id, gegenpartei, text, storno_von';
const DATUM = /^\d{4}-\d{2}-\d{2}$/;
// eslint-disable-next-line no-control-regex
const STEUERZEICHEN = /[\u0000-\u001f\u007f]/;
// eslint-disable-next-line no-control-regex
const STEUERZEICHEN_OHNE_ZEILE = /[\u0000-\u0009\u000b-\u001f\u007f]/;

/**
 * Projekte mit Budget, ausgegeben und Rest, Zuordnungen und Erhöhungen (Cent als Zahl).
 * @param {ProjektZeile[]} zeilen
 * @param {ProjektAusgabe[]} ausgaben
 * @param {Erhoehung[]} erhoehungen
 * @returns {Projekt[]}
 */
export function projekteAus(zeilen, ausgaben, erhoehungen) {
  return zeilen.map(w => {
    const a = ausgaben.filter(x => x.wunsch_id === w.id).map(x => ({ ...x, betrag: Number(x.betrag) }));
    const e = erhoehungen.filter(x => x.wunsch_id === w.id).map(x => ({ ...x, betrag: Number(x.betrag) }));
    const bud = budget(Number(w.betrag_beschlossen ?? 0), e);
    const aus = ausgegeben(a);
    return { ...w, budget: bud, ausgegeben: aus, rest: bud - aus, ausgaben: a, erhoehungen: e };
  });
}

/**
 * Alle Projekte (beschlossen, umgesetzt, abgerechnet), neueste Beschlüsse zuerst, mit Zuordnungen und Erhöhungen.
 * @param {Abfrage} client
 * @returns {Promise<Projekt[] | null>}
 */
export async function ladeProjekte(client) {
  const [w, a, e] = await Promise.all([
    client.from('foerderwuensche').select(SPALTEN).in('stand', ['beschlossen', 'umgesetzt', 'abgerechnet']).order('beschluss_am', { ascending: false }),
    client.from('projekt_ausgaben').select(AUSGABE).order('zugeordnet_am'),
    client.from('projekt_erhoehungen').select(ERHOEHUNG).order('beschluss_am'),
  ]);
  const fehler = w.error ?? a.error ?? e.error;
  if (fehler) { console.warn('Projekte nicht geladen', fehler.code); return null; }
  return projekteAus(w.data ?? [], a.data ?? [], e.data ?? []);
}

/**
 * Ein Projekt mit den Buchungen und Belegen seiner Ausgaben (für Ansicht und Prüfliste).
 * @param {Abfrage} client
 * @param {string} id
 * @returns {Promise<{ projekt: Projekt, buchungen: BuchungKurz[], belege: BelegKurz[] } | null>}
 */
export async function ladeProjekt(client, id) {
  const [w, a, e] = await Promise.all([
    client.from('foerderwuensche').select(SPALTEN).eq('id', id).maybeSingle(),
    client.from('projekt_ausgaben').select(AUSGABE).eq('wunsch_id', id).order('zugeordnet_am'),
    client.from('projekt_erhoehungen').select(ERHOEHUNG).eq('wunsch_id', id).order('beschluss_am'),
  ]);
  const fehler = w.error ?? a.error ?? e.error;
  if (fehler || !w.data) { if (fehler) console.warn('Projekt nicht geladen', fehler.code); return null; }
  const ids = [...new Set((/** @type {ProjektAusgabe[]} */ (a.data ?? [])).map(x => x.buchung_id))];
  let buchungen = /** @type {BuchungKurz[]} */ ([]);
  let belege = /** @type {BelegKurz[]} */ ([]);
  if (ids.length) {
    const [b, l] = await Promise.all([
      client.from('buchungen').select(BUCHUNG).in('id', ids),
      client.from('belege').select('id, buchung_id, art, rueckzug_freigegeben_am').in('buchung_id', ids),
    ]);
    if (b.error || l.error) { console.warn('Buchungen des Projekts nicht geladen', (b.error ?? l.error).code); return null; }
    buchungen = (b.data ?? []).map((/** @type {BuchungKurz} */ x) => ({ ...x, betrag: Number(x.betrag) }));
    belege = l.data ?? [];
  }
  const [projekt] = projekteAus([w.data], a.data ?? [], e.data ?? []);
  return { projekt, buchungen, belege };
}

/**
 * Zuordnungen mit Buchung und Belegen für die Prüfliste (js/regeln/projekte.js `pruefliste`).
 * @param {ProjektAusgabe[]} ausgaben
 * @param {BelegKurz[]} belege
 */
export const ausgabenMitBelegen = (ausgaben, belege) => ausgaben.map(a => ({
  geloest_am: a.geloest_am,
  belege: belege.filter(b => b.buchung_id === a.buchung_id).map(b => ({ art: b.art, zurueckgezogen: b.rueckzug_freigegeben_am !== null })),
}));

/**
 * Ausgaben, die sich einem Projekt zuordnen lassen: ab dem Beschluss, nicht storniert, ideeller Bereich oder
 * Zweckbetrieb, nicht der Kategorie Teilhabe (ADR 0028), mit dem Teil, der noch keinem Projekt zugeordnet ist (> 0);
 * neueste zuerst.
 * Satzung: § 3 Abs. 2
 * @param {Abfrage} client
 * @param {string} ab YYYY-MM-DD (Tag des Beschlusses)
 * @returns {Promise<(BuchungKurz & { bereich: string, offen: number })[] | null>}
 */
export async function ladeZuordenbar(client, ab) {
  const [b, s, k, p] = await Promise.all([
    client.from('buchungen').select(BUCHUNG).eq('art', 'ausgabe').gte('datum', ab).order('datum', { ascending: false }),
    client.from('buchungen').select('storno_von').eq('art', 'storno').gte('datum', ab),
    client.from('kategorien').select('id, bereich, schluessel'),
    client.from('projekt_ausgaben').select('buchung_id, betrag').is('geloest_am', null),
  ]);
  const fehler = b.error ?? s.error ?? k.error ?? p.error;
  if (fehler) { console.warn('Ausgaben nicht geladen', fehler.code); return null; }
  const storniert = new Set((s.data ?? []).map((/** @type {{ storno_von: string }} */ x) => x.storno_von));
  const bereich = new Map((/** @type {{ id: string, bereich: string, schluessel: string | null }[]} */ (k.data ?? []))
    .filter(x => x.schluessel !== 'teilhabe').map(x => [x.id, x.bereich]));
  /** @type {Map<string, number>} */
  const zu = new Map();
  for (const x of /** @type {{ buchung_id: string, betrag: number }[]} */ (p.data ?? [])) zu.set(x.buchung_id, (zu.get(x.buchung_id) ?? 0) + Number(x.betrag));
  return (/** @type {BuchungKurz[]} */ (b.data ?? []))
    .filter(x => !storniert.has(x.id))
    .map(x => ({ ...x, betrag: Number(x.betrag), bereich: bereich.get(x.kategorie_id ?? '') ?? '', offen: -Number(x.betrag) - (zu.get(x.id) ?? 0) }))
    .filter(x => (x.bereich === 'ideell' || x.bereich === 'zweckbetrieb') && x.offen > 0);
}

/**
 * Buchungen mit einer Verwendungsbestätigung des Trägers als Beleg (nicht zurückgezogen) – für den Hinweis
 * „Bestätigung des Trägers fehlt“ in der Liste (F56).
 * Satzung: § 2 Abs. 2 a
 * @param {Abfrage} client
 * @returns {Promise<Set<string> | null>}
 */
export async function ladeBestaetigt(client) {
  const { data, error } = await client.from('belege').select('buchung_id').eq('art', 'verwendungsbestaetigung').is('rueckzug_freigegeben_am', null);
  if (error) { console.warn('Belege nicht geladen', error.code); return null; }
  return new Set((data ?? []).map((/** @type {{ buchung_id: string }} */ b) => b.buchung_id));
}

/**
 * Fehlt einem umgesetzten Projekt der Kategorie a die Verwendungsbestätigung des Trägers?
 * Satzung: § 2 Abs. 2 a
 * @param {{ kategorie: string, stand: string, ausgaben: { buchung_id: string, geloest_am: string | null }[] }} p
 * @param {Set<string>} bestaetigt
 */
export const bestaetigungFehlt = (p, bestaetigt) =>
  p.kategorie === 'weiterleitung' && p.stand === 'umgesetzt' && !p.ausgaben.some(a => !a.geloest_am && bestaetigt.has(a.buchung_id));

/**
 * Mittelverwendung eines Jahres aus der Datenbank (Cent als Zahl).
 * @param {Abfrage} client
 * @param {number} jahr
 * @returns {Promise<Mittelverwendung | null>}
 */
export async function ladeMittelverwendung(client, jahr) {
  if (!client.rpc) return null;
  const { data, error } = await client.rpc('mittelverwendung', { jahr });
  if (error || !data) { if (error) console.warn('Mittelverwendung nicht geladen', error.code); return null; }
  const k = data.kategorien ?? {};
  const t = data.teilhabe ?? {};
  return {
    jahr: Number(data.jahr), ideell: Number(data.ideell ?? 0), ideell_projekte: Number(data.ideell_projekte ?? 0),
    ideell_teilhabe: Number(data.ideell_teilhabe ?? 0),
    teilhabe: { betrag: Number(t.betrag ?? 0), anzahl: Number(t.anzahl ?? 0), kinder: Number(t.kinder ?? 0) },
    kategorien: { weiterleitung: Number(k.weiterleitung ?? 0), material: Number(k.material ?? 0), projekt: Number(k.projekt ?? 0) },
    projekte: (data.projekte ?? []).map((/** @type {any} */ p) => ({ ...p, ausgegeben: Number(p.ausgegeben) })),
  };
}

/** Ganze Zahl 0–99 aus der Eingabe @param {string} t */
const zahl = t => (/^\d{1,2}$/.test(t.trim()) ? Number(t.trim()) : null);

/** Freitext 1–max ohne Steuerzeichen; Fehler oder null @param {string} t @param {number} max @param {boolean} [zeilen] */
function text(t, max, zeilen = false) {
  const x = t.trim();
  if (!x) return 'fehlt';
  if (x.length > max) return 'lang';
  if ((zeilen ? STEUERZEICHEN_OHNE_ZEILE : STEUERZEICHEN).test(x)) return 'format';
  return null;
}

/**
 * Datum prüfen: vorhanden, Format, nicht in der Zukunft, nicht vor `ab`.
 * @param {string} d @param {string} heute @param {string | null} ab
 */
function datum(d, heute, ab) {
  if (!d) return 'fehlt';
  if (!DATUM.test(d)) return 'format';
  if (d > heute) return 'zukunft';
  if (ab && d < ab) return 'frueh';
  return null;
}

/**
 * Umgesetzt melden prüfen: Tag ab dem Beschluss, nicht in der Zukunft; Angabe bis 200 Zeichen (leer erlaubt).
 * @param {{ datum: string, text: string }} f
 * @param {{ heute: string, beschluss: string }} k
 * @returns {Partial<Record<'datum' | 'text', string>>}
 */
export function pruefeUmgesetzt(f, k) {
  /** @type {Partial<Record<'datum' | 'text', string>>} */
  const fehler = {};
  const d = datum(f.datum, k.heute, k.beschluss);
  if (d) fehler.datum = d;
  if (f.text.trim()) { const t = text(f.text, 200); if (t) fehler.text = t; }
  return fehler;
}

/**
 * Abrechnen prüfen: Tag ab der Umsetzung, nicht in der Zukunft; Kurzbericht 1–1000 (Zeilen erlaubt).
 * @param {{ datum: string, bericht: string }} f
 * @param {{ heute: string, umgesetzt: string }} k
 * @returns {Partial<Record<'datum' | 'bericht', string>>}
 */
export function pruefeAbrechnung(f, k) {
  /** @type {Partial<Record<'datum' | 'bericht', string>>} */
  const fehler = {};
  const d = datum(f.datum, k.heute, k.umgesetzt);
  if (d) fehler.datum = d;
  const t = text(f.bericht, 1000, true);
  if (t) fehler.bericht = t;
  return fehler;
}

/** Grund (1–200) prüfen; Fehler oder null @param {string} g */
export const pruefeGrund = g => text(g, 200);

/**
 * Erhöhung prüfen wie die Datenbank: Betrag > 0, Tag zwischen erstem Beschluss und heute, Stimmen ergeben einen
 * Beschluss (Sitzung: Mehrheit; Umlauf: alle), Fundstelle bis 200.
 * Satzung: § 7 Abs. 5, § 7 Abs. 7
 * @param {ErhoehungFormular} f
 * @param {{ heute: string, beschluss: string, vorstand: number }} k vorstand: am Tag der Erhöhung
 * @returns {Partial<Record<'datum' | 'stimmen' | 'betrag' | 'fundstelle', string>>}
 */
export function pruefeErhoehung(f, k) {
  /** @type {Partial<Record<'datum' | 'stimmen' | 'betrag' | 'fundstelle', string>>} */
  const fehler = {};
  const d = datum(f.datum, k.heute, k.beschluss);
  if (d) fehler.datum = d;
  const cent = centAus(f.betrag);
  if (!f.betrag.trim()) fehler.betrag = 'fehlt';
  else if (cent === null || cent <= 0) fehler.betrag = 'format';
  const umlauf = f.verfahren === 'umlauf';
  const ja = zahl(f.ja);
  const nein = umlauf ? 0 : zahl(f.nein || '0');
  const enthaltungen = umlauf ? 0 : zahl(f.enthaltungen || '0');
  if (ja === null || nein === null || enthaltungen === null) fehler.stimmen = 'format';
  else {
    const h = beschlussHindernis('beschlossen', f.verfahren, { ja, nein, enthaltungen, stichentscheid: !umlauf && f.stichentscheid }, k.vorstand);
    if (h) fehler.stimmen = h;
  }
  const fs = f.fundstelle.trim();
  if (fs.length > 200 || STEUERZEICHEN.test(fs)) fehler.fundstelle = 'format';
  return fehler;
}

/**
 * Aufruf einer Funktion.
 * @param {Abfrage} client @param {string} name @param {object} args
 * @returns {Promise<{ wert: any } | Fehler>}
 */
async function aufruf(client, name, args) {
  if (!client.rpc) return { fehler: 'fehler' };
  const { data, error } = await client.rpc(name, args);
  if (error) return /** @type {Fehler} */ (ergebnis(error));
  return { wert: data };
}

/** Ausgabe zuordnen (Kassenwart) @param {Abfrage} client @param {string} wunsch @param {string} buchung @param {number} betrag Cent */
export const zuordnen = (client, wunsch, buchung, betrag) => aufruf(client, 'projekt_zuordnen', { wunsch, buchung, betrag });

/** Zuordnung lösen (Kassenwart, mit Grund) @param {Abfrage} client @param {string} ausgabe @param {string} grund */
export const loesen = (client, ausgabe, grund) => aufruf(client, 'projekt_loesen', { ausgabe, grund: grund.trim() });

/** Umgesetzt melden bzw. korrigieren @param {Abfrage} client @param {string} wunsch @param {{ datum: string, text: string }} f geprüft */
export const umgesetzt = (client, wunsch, f) => aufruf(client, 'projekt_umgesetzt', { wunsch, am: f.datum, text: f.text.trim() || null });

/** Erhöhung eintragen @param {Abfrage} client @param {string} wunsch @param {ErhoehungFormular} f geprüft */
export function erhoehen(client, wunsch, f) {
  const umlauf = f.verfahren === 'umlauf';
  return aufruf(client, 'projekt_erhoehen', {
    wunsch, betrag: centAus(f.betrag), beschluss_am: f.datum, verfahren: f.verfahren, ja_stimmen: zahl(f.ja),
    nein_stimmen: umlauf ? 0 : zahl(f.nein || '0'), enthaltungen: umlauf ? 0 : zahl(f.enthaltungen || '0'),
    stichentscheid: !umlauf && f.stichentscheid, fundstelle: f.fundstelle.trim() || null,
  });
}

/** Erhöhung löschen (Fehleingabe) @param {Abfrage} client @param {string} erhoehung */
export const erhoehungLoeschen = (client, erhoehung) => aufruf(client, 'projekt_erhoehung_loeschen', { erhoehung });

/** Geld binden: Zweckbindung über den Rest des Budgets (Kassenwart) @param {Abfrage} client @param {string} wunsch */
export const binden = (client, wunsch) => aufruf(client, 'projekt_binden', { wunsch });

/** Abrechnen (Kassenwart) @param {Abfrage} client @param {string} wunsch @param {{ datum: string, bericht: string }} f geprüft */
export const abrechnen = (client, wunsch, f) => aufruf(client, 'projekt_abrechnen', { wunsch, am: f.datum, bericht: f.bericht.trim() });

/** Abrechnung zurücknehmen (anderes Vorstandsmitglied, mit Grund) @param {Abfrage} client @param {string} wunsch @param {string} grund */
export const zuruecknehmen = (client, wunsch, grund) => aufruf(client, 'projekt_abrechnung_zuruecknehmen', { wunsch, grund: grund.trim() });
