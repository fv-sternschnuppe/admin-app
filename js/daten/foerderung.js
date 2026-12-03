/*
 * Förderwünsche (F1a, ADR 0026): Wünsche und Ämter laden (Zahl des Vorstands am Tag), Wunsch und Beschluss prüfen,
 * erfassen bzw. ändern, in Beratung nehmen, Beschluss eintragen bzw. korrigieren, zurückziehen, löschen – jedes
 * Vorstandsmitglied, über Funktionen der Datenbank. Ohne DOM, getestet. Die Datenbank prüft dasselbe und die Rechte.
 */
import { KATEGORIEN, beschlussHindernis } from '../regeln/foerderung.js';
import { frei, gebunden } from '../regeln/zweckbindung.js';
import { centAus, ergebnis } from './beitraege.js';
import { ladeNamen } from './mitglieder.js';
import { ladeZweckbindungen } from './zweckbindung.js';

export { vorstandAm } from './zweckbindung.js';

/**
 * @typedef {import('../regeln/foerderung.js').Kategorie} Kategorie
 * @typedef {import('../regeln/foerderung.js').Stand} Stand
 * @typedef {{ id: string, titel: string, beschreibung: string, kategorie: Kategorie, herkunft: 'kita' | 'verein', eingereicht_am: string,
 *   betrag_geschaetzt: number | null, stand: Stand, beratung_am: string | null, beschluss_am: string | null, verfahren: 'sitzung' | 'umlauf' | null,
 *   ja_stimmen: number | null, nein_stimmen: number | null, enthaltungen: number | null, stichentscheid: boolean | null, fundstelle: string | null,
 *   betrag_beschlossen: number | null, grund: string | null, entschieden_am: string | null, erfasst_am: string, erfasst_von_mitglied: string,
 *   entschieden_von_mitglied: string | null }} Foerderwunsch
 * @typedef {{ titel: string, beschreibung: string, kategorie: Kategorie | '', herkunft: 'kita' | 'verein' | '', eingereicht: string, betrag: string }} WunschFormular
 * @typedef {{ ergebnis: 'beschlossen' | 'abgelehnt', datum: string, verfahren: 'sitzung' | 'umlauf', ja: string, nein: string, enthaltungen: string,
 *   stichentscheid: boolean, betrag: string, fundstelle: string, grund: string }} BeschlussFormular
 * @typedef {{ from: (tabelle: string) => any, rpc?: (name: string, args: object) => any }} Abfrage
 * @typedef {{ fehler: 'recht' | 'pruefung' | 'doppelt' | 'fehler' }} Fehler
 */

const SPALTEN = 'id, titel, beschreibung, kategorie, herkunft, eingereicht_am, betrag_geschaetzt, stand, beratung_am, beschluss_am, verfahren, ja_stimmen, nein_stimmen, enthaltungen, stichentscheid, fundstelle, betrag_beschlossen, grund, entschieden_am, erfasst_am, erfasst_von_mitglied, entschieden_von_mitglied';
const DATUM = /^\d{4}-\d{2}-\d{2}$/;
// eslint-disable-next-line no-control-regex
const STEUERZEICHEN = /[\u0000-\u001f\u007f]/;
// eslint-disable-next-line no-control-regex
const STEUERZEICHEN_OHNE_ZEILE = /[\u0000-\u0009\u000b-\u001f\u007f]/;

/**
 * Wünsche (neueste zuerst) und Ämter (für die Zahl des Vorstands am Tag eines Beschlusses: `vorstandAm`).
 * @param {Abfrage} client
 * @returns {Promise<{ wuensche: Foerderwunsch[], aemter: { mitglied_id: string, von: string, bis: string | null }[] } | null>}
 */
export async function ladeFoerderwuensche(client) {
  const [w, a] = await Promise.all([
    client.from('foerderwuensche').select(SPALTEN).order('eingereicht_am', { ascending: false }),
    client.from('aemter').select('mitglied_id, von, bis'),
  ]);
  const fehler = w.error ?? a.error;
  if (fehler) { console.warn('Förderwünsche nicht geladen', fehler.code); return null; }
  return { wuensche: w.data ?? [], aemter: a.data ?? [] };
}

/**
 * Frei verfügbares Geld: Kontostände ohne gebundene Mittel (nur als Hinweis, F54); null ohne Daten.
 * Satzung: § 3 Abs. 2
 * @param {Abfrage} client
 * @returns {Promise<number | null>}
 */
export async function ladeFrei(client) {
  const [z, st] = await Promise.all([ladeZweckbindungen(client), client.from('kontostaende').select('stand')]);
  if (!z || st.error) return null;
  const summe = (st.data ?? []).reduce((/** @type {number} */ s, /** @type {{ stand: number }} */ x) => s + Number(x.stand), 0);
  return frei(summe, gebunden(z.bindungen));
}

/**
 * @typedef {{ am: string, aktion: 'angelegt' | 'geaendert' | 'geloescht', felder: { feld: string, alt: unknown, neu: unknown }[],
 *   von: string | null, rolle: string }} Eintrag
 */

/** Felder, die im Verlauf nicht erscheinen (technisch oder ohnehin sichtbar) */
const OHNE = new Set(['id', 'erfasst_am', 'erfasst_von_mitglied', 'entschieden_am', 'entschieden_von_mitglied', 'umgesetzt_von_mitglied', 'abgerechnet_von_mitglied', 'ruecknahme_von_mitglied']);

/**
 * Verlauf eines Wunsches aus dem Änderungsprotokoll (neueste zuerst; RLS: Vorstand), Namen der Ändernden nachgeladen.
 * @param {Abfrage} client
 * @param {string} id
 * @returns {Promise<Eintrag[] | null>}
 */
export async function ladeVerlauf(client, id) {
  const { data, error } = await client.from('audit_log')
    .select('geaendert_am, aktion, alt, neu, geaendert_von_mitglied, rolle')
    .eq('tabelle', 'foerderwuensche').eq('datensatz_id', id).order('geaendert_am', { ascending: false }).limit(50);
  if (error) { console.warn('Verlauf nicht geladen', error.code); return null; }
  const zeilen = /** @type {any[]} */ (data ?? []);
  const namen = await ladeNamen(client, [...new Set(zeilen.map(e => e.geaendert_von_mitglied).filter(Boolean))]);
  return zeilen.map(e => ({
    am: e.geaendert_am, aktion: e.aktion, rolle: e.rolle,
    felder: e.aktion === 'geaendert' ? Object.keys(e.neu ?? {}).filter(k => !OHNE.has(k)).map(feld => ({ feld, alt: e.alt?.[feld] ?? null, neu: e.neu?.[feld] ?? null })) : [],
    von: e.geaendert_von_mitglied ? namen.get(e.geaendert_von_mitglied) ?? null : null,
  }));
}

/** Ganze Zahl 0–99 aus der Eingabe @param {string} t */
const zahl = t => (/^\d{1,2}$/.test(t.trim()) ? Number(t.trim()) : null);

/**
 * Wunsch prüfen wie die Datenbank: Titel 1–80 ohne Steuerzeichen, Beschreibung bis 1000 (Zeilen erlaubt), Kategorie
 * nach § 2 Abs. 2, Herkunft, Eingangsdatum nicht in der Zukunft, geschätzter Betrag leer oder > 0.
 * Satzung: § 2 Abs. 2
 * @param {WunschFormular} f
 * @param {string} heute YYYY-MM-DD
 * @returns {Partial<Record<'titel' | 'beschreibung' | 'kategorie' | 'herkunft' | 'eingereicht' | 'betrag', string>>}
 */
export function pruefeWunsch(f, heute) {
  /** @type {Partial<Record<'titel' | 'beschreibung' | 'kategorie' | 'herkunft' | 'eingereicht' | 'betrag', string>>} */
  const fehler = {};
  const t = f.titel.trim();
  if (!t) fehler.titel = 'fehlt';
  else if (t.length > 80) fehler.titel = 'lang';
  else if (STEUERZEICHEN.test(t)) fehler.titel = 'format';
  if (f.beschreibung.length > 1000) fehler.beschreibung = 'lang';
  else if (STEUERZEICHEN_OHNE_ZEILE.test(f.beschreibung)) fehler.beschreibung = 'format';
  if (!f.kategorie || !(f.kategorie in KATEGORIEN)) fehler.kategorie = 'fehlt';
  if (f.herkunft !== 'kita' && f.herkunft !== 'verein') fehler.herkunft = 'fehlt';
  if (!f.eingereicht) fehler.eingereicht = 'fehlt';
  else if (!DATUM.test(f.eingereicht)) fehler.eingereicht = 'format';
  else if (f.eingereicht > heute) fehler.eingereicht = 'zukunft';
  if (f.betrag.trim()) {
    const cent = centAus(f.betrag);
    if (cent === null || cent <= 0) fehler.betrag = 'format';
  }
  return fehler;
}

/**
 * Beschluss prüfen wie die Datenbank: Datum (nicht vor dem Eingang, nicht in der Zukunft), Stimmen passend zum Ergebnis
 * (Sitzung: Mehrheit, Umlauf: alle ohne Nein, Enthaltung und Stichentscheid), beschlossener Betrag > 0 bei „beschlossen“, Grund bei „abgelehnt“ (nicht bei einer
 * Korrektur), Fundstelle bis 200 Zeichen.
 * Satzung: § 7 Abs. 5, § 7 Abs. 7
 * @param {BeschlussFormular} f
 * @param {{ heute: string, eingereicht: string, vorstand: number, korrektur?: boolean }} k vorstand: am Tag des Beschlusses
 * @returns {Partial<Record<'datum' | 'stimmen' | 'betrag' | 'grund' | 'fundstelle', string>>}
 */
export function pruefeBeschluss(f, k) {
  /** @type {Partial<Record<'datum' | 'stimmen' | 'betrag' | 'grund' | 'fundstelle', string>>} */
  const fehler = {};
  if (!f.datum) fehler.datum = 'fehlt';
  else if (!DATUM.test(f.datum)) fehler.datum = 'format';
  else if (f.datum > k.heute) fehler.datum = 'zukunft';
  else if (f.datum < k.eingereicht) fehler.datum = 'vor_eingang';
  const ja = zahl(f.ja);
  const nein = zahl(f.nein || '0');
  const enthaltungen = zahl(f.enthaltungen || '0');
  if (ja === null || nein === null || enthaltungen === null) fehler.stimmen = 'format';
  else {
    const h = beschlussHindernis(f.ergebnis, f.verfahren, { ja, nein, enthaltungen, stichentscheid: f.stichentscheid }, k.vorstand);
    if (h) fehler.stimmen = h;
  }
  if (f.ergebnis === 'beschlossen') {
    const cent = centAus(f.betrag);
    if (!f.betrag.trim()) fehler.betrag = 'fehlt';
    else if (cent === null || cent <= 0) fehler.betrag = 'format';
  } else if (!k.korrektur) {
    const g = f.grund.trim();
    if (!g) fehler.grund = 'fehlt';
    else if (g.length > 200 || STEUERZEICHEN.test(g)) fehler.grund = 'format';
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

/**
 * Wunsch erfassen (id leer) oder ändern.
 * @param {Abfrage} client @param {string | null} id @param {WunschFormular} f geprüft
 * @returns {Promise<{ wert: string } | Fehler>}
 */
export const speichern = (client, id, f) => aufruf(client, 'foerderwunsch_speichern', {
  wunsch: id, titel: f.titel.trim(), beschreibung: f.beschreibung.trim(), kategorie: f.kategorie, herkunft: f.herkunft,
  eingereicht_am: f.eingereicht, betrag_geschaetzt: f.betrag.trim() ? centAus(f.betrag) : null,
});

/** In Beratung nehmen bzw. Sitzungsdatum ändern @param {Abfrage} client @param {string} id @param {string} tag YYYY-MM-DD */
export const beratung = (client, id, tag) => aufruf(client, 'foerderwunsch_beratung', { wunsch: id, beratung_am: tag });

/**
 * Beschluss eintragen bzw. korrigieren.
 * @param {Abfrage} client @param {string} id @param {BeschlussFormular} f geprüft
 */
export function beschluss(client, id, f) {
  return aufruf(client, 'foerderwunsch_beschluss', {
    wunsch: id, ergebnis: f.ergebnis, beschluss_am: f.datum, verfahren: f.verfahren, ja_stimmen: zahl(f.ja),
    nein_stimmen: zahl(f.nein || '0'), enthaltungen: zahl(f.enthaltungen || '0'), stichentscheid: f.stichentscheid,
    betrag_beschlossen: f.ergebnis === 'beschlossen' ? centAus(f.betrag) : null, fundstelle: f.fundstelle.trim() || null,
    grund: f.ergebnis === 'abgelehnt' ? f.grund.trim() || null : null,
  });
}

/** Zurückziehen mit Grund @param {Abfrage} client @param {string} id @param {string} grund */
export const zurueckziehen = (client, id, grund) => aufruf(client, 'foerderwunsch_zurueckziehen', { wunsch: id, grund: grund.trim() });

/** Löschen (nur „eingereicht“) @param {Abfrage} client @param {string} id */
export const loeschen = (client, id) => aufruf(client, 'foerderwunsch_loeschen', { wunsch: id });
