/*
 * Zuwendungsbestätigungen (S2a, ADR 0025): Bescheide, Bestätigungen und Posten laden; Bescheid prüfen, erfassen und
 * korrigieren; Bestätigung erstellen und stornieren – nur Kassenwart (F49), über Funktionen der Datenbank, die auch die
 * Nummer vergibt und das Doppel zusammenstellt. Ohne DOM, getestet. Die Datenbank prüft dasselbe und die Rechte.
 */
import { UNTERZEICHNER } from '../regeln/zuwendung.js';
import { ergebnis } from './beitraege.js';
import { namen } from './rolle.js';

/**
 * @typedef {{ id: string, art: 'freistellung' | 'feststellung', finanzamt: string, steuernummer: string, datum: string,
 *   veranlagungszeitraum: string | null, zweck: string, ort: string, erfasst_am: string, erfasst_von_mitglied: string | null }} Bescheid
 * @typedef {{ id: string, nummer: string, art: 'einzel' | 'sammel' | 'sach', spender_id: string, bescheid_id: string, jahr: number, betrag: number,
 *   ausgestellt_am: string, unterzeichner_amt: 'kassenwart' | 'vorsitz', unterzeichner_mitglied: string | null,
 *   muster: string, ausgestellt_von_mitglied: string | null, storniert_am: string | null, storniert_von_mitglied: string | null,
 *   storno_grund: string | null }} Bestaetigung
 * @typedef {Bestaetigung & { doppel: Record<string, any> }} BestaetigungMitDoppel
 * @typedef {{ id: string, bestaetigung_id: string, spende_id: string | null, zahlung_id: string | null, datum: string, betrag: number,
 *   aktiv: boolean }} BestaetigungPosten
 * @typedef {{ art: '' | 'freistellung' | 'feststellung', finanzamt: string, steuernummer: string, datum: string, veranlagungszeitraum: string,
 *   zweck: string, ort: string }} BescheidFormular
 * @typedef {{ from: (tabelle: string) => any, rpc?: (name: string, args: object) => any }} Abfrage
 * @typedef {{ fehler: 'recht' | 'pruefung' | 'doppelt' | 'fehler' }} Fehler
 */

const BESCHEID = 'id, art, finanzamt, steuernummer, datum, veranlagungszeitraum, zweck, ort, erfasst_am, erfasst_von_mitglied';
const BESTAETIGUNG = 'id, nummer, art, spender_id, bescheid_id, jahr, betrag, ausgestellt_am, unterzeichner_amt, unterzeichner_mitglied, muster, ausgestellt_von_mitglied, storniert_am, storniert_von_mitglied, storno_grund';
const POSTEN = 'id, bestaetigung_id, spende_id, zahlung_id, datum, betrag, aktiv';
const DATUM = /^\d{4}-\d{2}-\d{2}$/;
// eslint-disable-next-line no-control-regex
const STEUERZEICHEN = /[\u0000-\u001f\u007f]/;

/**
 * Bescheide (jüngster zuerst), Bestätigungen (neueste Nummer zuerst, ohne Doppel) und ihre Posten; null bei Fehler oder
 * unvollständig geladen.
 * @param {Abfrage} client
 * @returns {Promise<{ bescheide: Bescheid[], bestaetigungen: Bestaetigung[], posten: BestaetigungPosten[] } | null>}
 */
export async function ladeZuwendung(client) {
  const [a, b, c] = await Promise.all([
    client.from('steuerbescheide').select(BESCHEID, { count: 'exact' }).order('datum', { ascending: false }),
    client.from('zuwendungsbestaetigungen').select(BESTAETIGUNG, { count: 'exact' }).order('nummer', { ascending: false }),
    client.from('zuwendungsbestaetigung_posten').select(POSTEN, { count: 'exact' }).order('datum'),
  ]);
  const fehler = a.error ?? b.error ?? c.error;
  if (fehler) { console.warn('Zuwendungsbestätigungen nicht geladen', fehler.code); return null; }
  if ([a, b, c].some(x => (x.count ?? 0) > (x.data ?? []).length)) { console.warn('Zuwendungsbestätigungen unvollständig geladen'); return null; }
  return {
    bescheide: a.data ?? [],
    bestaetigungen: (b.data ?? []).map((/** @type {Bestaetigung} */ x) => ({ ...x, betrag: Number(x.betrag) })),
    posten: (c.data ?? []).map((/** @type {BestaetigungPosten} */ x) => ({ ...x, betrag: Number(x.betrag) })),
  };
}

/**
 * Eine Bestätigung mit Doppel (Name und Anschrift) – erst zum Ansehen bzw. Drucken (ADR 0025); 'fehlt', wenn es sie nicht
 * gibt, null bei Fehler.
 * @param {Abfrage} client
 * @param {string} id
 * @returns {Promise<BestaetigungMitDoppel | 'fehlt' | null>}
 */
export async function ladeBestaetigung(client, id) {
  const { data, error } = await client.from('zuwendungsbestaetigungen').select(`${BESTAETIGUNG}, doppel`).eq('id', id).maybeSingle();
  if (error) { console.warn('Bestätigung nicht geladen', error.code); return null; }
  return data ? { ...data, betrag: Number(data.betrag) } : 'fehlt';
}

/**
 * Wer am Tag unterschreiben kann (F49): Kassenwart und Vorsitz mit Namen, sonst nichts aus der Besetzung; null bei Fehler.
 * @param {Abfrage} client
 * @param {string} tag
 * @returns {Promise<{ amt: 'kassenwart' | 'vorsitz', name: string }[] | null>}
 */
export async function ladeUnterzeichner(client, tag) {
  const { data, error } = await client.from('aemter').select('amt, mitglieder(art, vorname, nachname, organisation)')
    .in('amt', [...UNTERZEICHNER]).lte('von', tag).or(`bis.is.null,bis.gte.${tag}`);
  if (error) { console.warn('Unterzeichner nicht geladen', error.code); return null; }
  return (data ?? []).filter((/** @type {any} */ a) => a.mitglieder && (/** @type {readonly string[]} */ (UNTERZEICHNER)).includes(a.amt))
    .map((/** @type {any} */ a) => ({ amt: a.amt, name: namen(a.mitglieder).name }))
    .sort((/** @type {any} */ a, /** @type {any} */ b) => UNTERZEICHNER.indexOf(a.amt) - UNTERZEICHNER.indexOf(b.amt));
}

/**
 * Buchungsnummern zu Einnahmen (für die Auswahl im Erstellen-Dialog); leer bei Fehler.
 * @param {Abfrage} client
 * @param {string[]} ids
 * @returns {Promise<Map<string, string>>}
 */
export async function ladeBuchungsnummern(client, ids) {
  if (!ids.length) return new Map();
  const { data, error } = await client.from('buchungen').select('id, nummer').in('id', ids);
  if (error) { console.warn('Buchungsnummern nicht geladen', error.code); return new Map(); }
  return new Map((data ?? []).map((/** @type {{ id: string, nummer: string }} */ b) => [b.id, b.nummer]));
}

/** Freitext prüfen @param {string} wert @param {number} max @param {boolean} pflicht @returns {'fehlt' | 'lang' | 'format' | undefined} */
function freitext(wert, max, pflicht) {
  const t = wert.trim();
  if (!t) return pflicht ? 'fehlt' : undefined;
  if (t.length > max) return 'lang';
  return STEUERZEICHEN.test(t) ? 'format' : undefined;
}

/**
 * Bescheid prüfen wie die Datenbank: Art, Finanzamt (≤ 100), Steuernummer (≤ 30), Datum (nicht in der Zukunft),
 * Veranlagungszeitraum nur und immer beim Freistellungsbescheid (≤ 30), Zweck (≤ 200, leer = vorbelegt), Ort (≤ 60).
 * @param {BescheidFormular} f
 * @param {string} heute
 * @returns {Partial<Record<keyof BescheidFormular, string>>}
 */
export function pruefeBescheid(f, heute) {
  /** @type {Partial<Record<keyof BescheidFormular, string>>} */
  const e = {};
  const setze = (/** @type {keyof BescheidFormular} */ k, /** @type {string | undefined} */ v) => { if (v) e[k] = v; };
  if (!f.art) e.art = 'fehlt';
  setze('finanzamt', freitext(f.finanzamt, 100, true));
  setze('steuernummer', freitext(f.steuernummer, 30, true));
  if (!DATUM.test(f.datum)) e.datum = f.datum ? 'format' : 'fehlt';
  else if (f.datum > heute) e.datum = 'zukunft';
  if (f.art === 'freistellung') setze('veranlagungszeitraum', freitext(f.veranlagungszeitraum, 30, true));
  setze('zweck', freitext(f.zweck, 200, false));
  setze('ort', freitext(f.ort, 60, true));
  return e;
}

/**
 * Funktion aufrufen; Ergebnis die neue ID (bzw. leer) oder ein Fehler.
 * @param {Abfrage} client @param {string} name @param {object} args
 * @returns {Promise<{ id: string } | Fehler>}
 */
async function aufruf(client, name, args) {
  if (!client.rpc) return { fehler: 'fehler' };
  const { data, error } = await client.rpc(name, args);
  if (error) return /** @type {Fehler} */ (ergebnis(error));
  return { id: /** @type {string} */ (data ?? '') };
}

/** Bescheid als Argumente @param {BescheidFormular} f */
const bescheidArgs = f => ({
  art: f.art, finanzamt: f.finanzamt.trim(), steuernummer: f.steuernummer.trim(), datum: f.datum,
  veranlagungszeitraum: f.art === 'freistellung' ? f.veranlagungszeitraum.trim() : null, zweck: f.zweck.trim() || null, ort: f.ort.trim(),
});

/** Neuen Bescheid erfassen (geprüft) @param {Abfrage} client @param {BescheidFormular} f */
export const bescheidErfassen = (client, f) => aufruf(client, 'steuerbescheid_erfassen', bescheidArgs(f));

/** Bescheid korrigieren, solange keine Bestätigung darauf verweist @param {Abfrage} client @param {string} bescheid @param {BescheidFormular} f */
export const bescheidKorrigieren = (client, bescheid, f) => aufruf(client, 'steuerbescheid_korrigieren', { bescheid, ...bescheidArgs(f) });

/**
 * Bestätigung erstellen: Spenden und – auf Wunsch – Beiträge (Zahlungen) eines Spenders; Nummer und Doppel setzt die
 * Datenbank.
 * @param {Abfrage} client
 * @param {{ spender: string, spenden: string[], zahlungen: string[], ausgestelltAm: string, unterzeichner: 'kassenwart' | 'vorsitz' }} b
 */
export const bestaetigungErstellen = (client, b) => aufruf(client, 'bestaetigung_erstellen', {
  spender: b.spender, spenden: b.spenden, zahlungen: b.zahlungen, ausgestellt_am: b.ausgestelltAm, unterzeichner: b.unterzeichner,
});

/** Bestätigung stornieren (mit Grund) @param {Abfrage} client @param {string} bestaetigung @param {string} grund */
export const bestaetigungStornieren = (client, bestaetigung, grund) => aufruf(client, 'bestaetigung_stornieren', { bestaetigung, grund: grund.trim() });
