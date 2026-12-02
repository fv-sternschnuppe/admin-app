/*
 * Auslagenersatz (K4a, ADR 0020): Anträge laden, Antrag prüfen, einreichen, zurückziehen, freigeben, ablehnen,
 * erstatten; IBAN eines Antrags laden (nur Kassenwart). Belege der Anträge liegen im Bucket belege unter auslagen/;
 * nach Ablehnung oder Rückzug entfernt die App die Datei. Ohne DOM, getestet. Die Datenbank prüft dasselbe und die Rechte.
 */
import { centAus, ergebnis } from './beitraege.js';
import { entfernen } from './belege.js';
import { ibanGueltig, normal, sepaLand } from './mandate.js';
import { namen } from './rolle.js';

/**
 * @typedef {{ id: string, fuer_mitglied_id: string | null, fuer_name: string | null, eingereicht_am: string, eingereicht_von_mitglied: string,
 *   ausgabe_am: string, betrag: number, bezahlt_bei: string, zweck: string, kategorie_id: string | null, beleg_pfad: string, beleg_sha256: string,
 *   beleg_art: 'beleg' | 'eigenbeleg', erstattung: 'ueberweisung' | 'bar', iban_kurz: string | null, freigegeben_am: string | null,
 *   freigegeben_von: string | null, abgelehnt_am: string | null, abgelehnt_von: string | null, ablehnung_grund: string | null,
 *   zurueckgezogen_am: string | null, erstattet_am: string | null, buchung_id: string | null }} Auslage
 * @typedef {{ fuer: 'ich' | 'mitglied' | 'name', fuerMitglied: string, fuerName: string, ausgabeAm: string, betrag: string, bezahltBei: string,
 *   zweck: string, kategorie: string, erstattung: 'ueberweisung' | 'bar', iban: string, kontoinhaber: string }} AntragFormular
 * @typedef {{ from: (tabelle: string) => any, rpc?: (name: string, args: object) => any, storage?: { from: (bucket: string) => any } }} Abfrage
 * @typedef {{ fehler: 'recht' | 'pruefung' | 'doppelt' | 'fehler' | 'datei' }} Fehler
 */

const SPALTEN = 'id, fuer_mitglied_id, fuer_name, eingereicht_am, eingereicht_von_mitglied, ausgabe_am, betrag, bezahlt_bei, zweck, kategorie_id, beleg_pfad, beleg_sha256, beleg_art, erstattung, iban_kurz, freigegeben_am, freigegeben_von, abgelehnt_am, abgelehnt_von, ablehnung_grund, zurueckgezogen_am, erstattet_am, buchung_id';
const DATUM = /^\d{4}-\d{2}-\d{2}$/;
// eslint-disable-next-line no-control-regex
const STEUERZEICHEN = /[\u0000-\u001f\u007f]/;

/**
 * Alle Anträge (Vorstand, Administrator), neueste zuerst.
 * @param {Abfrage} client
 * @returns {Promise<Auslage[] | null>}
 */
export async function ladeAuslagen(client) {
  const { data, error } = await client.from('auslagen').select(SPALTEN).order('eingereicht_am', { ascending: false });
  if (error) { console.warn('Auslagen nicht geladen', error.code); return null; }
  return data ?? [];
}

/**
 * Alles für die Auslagen: Anträge, Konten und Kategorien der Kasse.
 * @param {Abfrage} client
 * @returns {Promise<{ auslagen: Auslage[], konten: { id: string, art: 'giro' | 'bar', bezeichnung: string }[],
 *   kategorien: { id: string, name: string, bereich: string, richtung: 'einnahme' | 'ausgabe' | 'beide', schluessel: string | null, aktiv: boolean }[] } | null>}
 */
export async function ladeAuslagenDaten(client) {
  const [a, k, kat] = await Promise.all([
    ladeAuslagen(client),
    client.from('konten').select('id, art, bezeichnung').order('art', { ascending: false }),
    client.from('kategorien').select('id, name, bereich, richtung, schluessel, aktiv').order('name'),
  ]);
  const fehler = k.error ?? kat.error;
  if (!a || fehler) { if (fehler) console.warn('Kasse nicht geladen', fehler.code); return null; }
  return { auslagen: a, konten: k.data ?? [], kategorien: kat.data ?? [] };
}

/**
 * Mitglieder zur Auswahl „für ein Mitglied (Helfer)“: nur Name, ohne Anschrift und Kontakt; aktuelle Mitglieder, sortiert.
 * @param {Abfrage} client
 * @param {string} heute YYYY-MM-DD
 * @returns {Promise<{ id: string, name: string }[]>}
 */
export async function ladeMitgliederKurz(client, heute) {
  const { data, error } = await client.from('mitglieder').select('id, art, vorname, nachname, organisation, ausgetreten_am').not('eingetreten_am', 'is', null);
  if (error) { console.warn('Mitglieder nicht geladen', error.code); return []; }
  return (/** @type {any[]} */ (data ?? [])).filter(m => m.ausgetreten_am === null || m.ausgetreten_am >= heute)
    .map(m => ({ id: /** @type {string} */ (m.id), name: namen(m).name })).sort((x, y) => x.name.localeCompare(y.name, 'de'));
}

/**
 * Zahl offener Anträge (für den Reiter „Auslagen“); null bei Fehler.
 * @param {Abfrage} client
 * @returns {Promise<number | null>}
 */
export async function offeneAuslagen(client) {
  const { count, error } = await client.from('auslagen').select('id', { count: 'exact', head: true })
    .is('freigegeben_am', null).is('abgelehnt_am', null).is('zurueckgezogen_am', null);
  return error ? null : count ?? 0;
}

/**
 * IBAN und Kontoinhaber eines Antrags (nur der Kassenwart liest sie; sonst null).
 * @param {Abfrage} client
 * @param {string} auslage
 * @returns {Promise<{ iban: string, kontoinhaber: string } | null>}
 */
export async function ladeKonto(client, auslage) {
  const { data, error } = await client.from('auslage_konten').select('iban, kontoinhaber').eq('auslage_id', auslage).maybeSingle();
  if (error) { console.warn('Kontoverbindung nicht geladen', error.code); return null; }
  return data ?? null;
}

/** Freitext prüfen @param {string} wert @param {number} max @returns {'fehlt' | 'lang' | 'format' | undefined} */
function freitext(wert, max) {
  const t = wert.trim();
  if (!t) return 'fehlt';
  if (t.length > max) return 'lang';
  return STEUERZEICHEN.test(t) ? 'format' : undefined;
}

/**
 * Antrag prüfen wie die Datenbank: für wen, Datum (nicht in der Zukunft), Betrag > 0, bezahlt bei (≤ 70), wofür (≤ 140),
 * Kategorie (optional, nur Ausgaben), bei Überweisung IBAN (Prüfziffer, SEPA-Land) und Kontoinhaber (≤ 70).
 * Satzung: § 7 Abs. 8
 * @param {AntragFormular} f
 * @param {{ heute: string, kategorien: { id: string, aktiv: boolean, richtung: string, schluessel: string | null }[] }} k
 * @returns {Partial<Record<'fuer' | 'ausgabeAm' | 'betrag' | 'bezahltBei' | 'zweck' | 'kategorie' | 'iban' | 'kontoinhaber', string>>}
 */
export function pruefeAntrag(f, k) {
  /** @type {Partial<Record<'fuer' | 'ausgabeAm' | 'betrag' | 'bezahltBei' | 'zweck' | 'kategorie' | 'iban' | 'kontoinhaber', string>>} */
  const fehler = {};
  if (f.fuer === 'mitglied' && !f.fuerMitglied) fehler.fuer = 'fehlt';
  if (f.fuer === 'name') { const n = freitext(f.fuerName, 70); if (n) fehler.fuer = n; }
  if (!f.ausgabeAm) fehler.ausgabeAm = 'fehlt';
  else if (!DATUM.test(f.ausgabeAm)) fehler.ausgabeAm = 'format';
  else if (f.ausgabeAm > k.heute) fehler.ausgabeAm = 'zukunft';
  const cent = centAus(f.betrag);
  if (!f.betrag.trim()) fehler.betrag = 'fehlt';
  else if (cent === null || cent <= 0) fehler.betrag = 'format';
  const b = freitext(f.bezahltBei, 70);
  if (b) fehler.bezahltBei = b;
  const z = freitext(f.zweck, 140);
  if (z) fehler.zweck = z;
  if (f.kategorie) {
    const kat = k.kategorien.find(x => x.id === f.kategorie);
    if (!kat || !kat.aktiv || kat.richtung === 'einnahme' || kat.schluessel === 'mitgliedsbeitraege') fehler.kategorie = 'richtung';
  }
  if (f.erstattung === 'ueberweisung') {
    if (!f.iban.trim()) fehler.iban = 'fehlt';
    else if (!ibanGueltig(f.iban)) fehler.iban = 'pruefziffer';
    else if (!sepaLand(f.iban)) fehler.iban = 'land';
    const ki = freitext(f.kontoinhaber, 70);
    if (ki) fehler.kontoinhaber = ki;
  }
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
 * Antrag einreichen – mit dem schon hochgeladenen Beleg (Pfad unter auslagen/).
 * @param {Abfrage} client
 * @param {AntragFormular} f geprüft
 * @param {{ pfad: string, sha256: string, art: 'beleg' | 'eigenbeleg' }} beleg
 * @returns {Promise<{ wert: string } | Fehler>} wert: id des Antrags
 */
export function einreichen(client, f, beleg) {
  const ueberweisung = f.erstattung === 'ueberweisung';
  return aufruf(client, 'auslage_einreichen', {
    fuer_mitglied: f.fuer === 'mitglied' ? f.fuerMitglied : null,
    fuer_name: f.fuer === 'name' ? f.fuerName.trim() : null,
    ausgabe_am: f.ausgabeAm, betrag: centAus(f.betrag) ?? 0, bezahlt_bei: f.bezahltBei.trim(), zweck: f.zweck.trim(),
    kategorie: f.kategorie || null, beleg_pfad: beleg.pfad, beleg_sha256: beleg.sha256, beleg_art: beleg.art, erstattung: f.erstattung,
    iban: ueberweisung ? normal(f.iban) : null, kontoinhaber: ueberweisung ? f.kontoinhaber.trim() : null,
  });
}

/**
 * Nach Ablehnung oder Rückzug: Datei entfernen (kein Buchungsbeleg).
 * @param {Abfrage} client @param {{ wert: any } | Fehler} e Ergebnis mit dem Pfad
 * @returns {Promise<true | Fehler>} datei: erledigt, aber die Datei liegt noch
 */
async function dateiWeg(client, e) {
  if ('fehler' in e) return e;
  return (await entfernen(client, /** @type {string} */ (e.wert))) === true ? true : { fehler: 'datei' };
}

/** Zurückziehen (erfassende Person, solange offen) @param {Abfrage} client @param {string} auslage */
export const zurueckziehen = async (client, auslage) => dateiWeg(client, await aufruf(client, 'auslage_zurueckziehen', { auslage }));

/**
 * Freigeben (anderes Vorstandsmitglied).
 * Satzung: § 7 Abs. 8
 * @param {Abfrage} client @param {string} auslage
 * @returns {Promise<true | Fehler>}
 */
export async function freigeben(client, auslage) {
  const e = await aufruf(client, 'auslage_freigeben', { auslage });
  return 'fehler' in e ? e : true;
}

/** Ablehnen mit Grund (anderes Vorstandsmitglied) @param {Abfrage} client @param {string} auslage @param {string} grund */
export const ablehnen = async (client, auslage, grund) => dateiWeg(client, await aufruf(client, 'auslage_ablehnen', { auslage, grund: grund.trim() }));

/**
 * Erstatten (Kassenwart): bucht die Ausgabe mit dem Beleg aus dem Antrag.
 * @param {Abfrage} client
 * @param {string} auslage
 * @param {{ konto: string, datum: string, kategorie: string }} e
 * @returns {Promise<{ wert: string } | Fehler>} wert: id der Buchung
 */
export const erstatten = (client, auslage, e) => aufruf(client, 'auslage_erstatten', { auslage, konto: e.konto, datum: e.datum, kategorie: e.kategorie });
