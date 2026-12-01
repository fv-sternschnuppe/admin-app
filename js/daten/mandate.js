/*
 * Lastschrift-Mandate (B5a, ADR 0017): Prüfung von IBAN und Gläubiger-ID, gekürzte IBAN, Mandate eines Mitglieds mit
 * Vorabinformationen laden, Mandat erfassen und beenden, Gläubiger-ID des Vereins. Ohne DOM, getestet. Die vollständige
 * IBAN liest nur der Kassenwart (RLS); für alle anderen bleibt sie leer. Die Datenbank prüft dasselbe und die Rechte.
 */
import { mindestbeitragAm, sollbetrag } from '../regeln/beitrag.js';
import { mandatErloschen, naechsterEinzug, vorabinformiert } from '../regeln/lastschrift.js';
import { ergebnis } from './beitraege.js';

/**
 * @typedef {import('./beitraege.js').Ergebnis} Ergebnis
 * @typedef {'widerruf' | 'mitgliedschaft' | 'konto_erloschen' | 'kein_mandat' | 'verfallen' | 'ersetzt'} EndeGrund
 * @typedef {{ id: string, mitglied_id: string, referenz: string | null, form: 'online' | 'papier', kontoinhaber: string,
 *   iban_kurz: string, erteilt_am: string, online_nachweis: Record<string, unknown> | null, gueltig_ab: string | null,
 *   letzter_einzug: string | null, beendet_am: string | null, ende_grund: EndeGrund | null, erfasst_am: string,
 *   erfasst_von_mitglied: string | null }} MandatZeile
 * @typedef {{ id: string, mandat_id: string, betrag: number, einzugsmonat: number, erster_einzug: string | null,
 *   mitgeteilt_am: string, form: 'mandat' | 'aufnahme' | 'brief' | 'email', erfasst_am: string }} VorabZeile
 * @typedef {{ from: (tabelle: string) => any, rpc?: (name: string, args: object) => any }} Abfrage
 */

/** Länder des SEPA-Raums (wie intern.sepa_land) */
const SEPA = new Set(['AD', 'AL', 'AT', 'BE', 'BG', 'CH', 'CY', 'CZ', 'DE', 'DK', 'EE', 'ES', 'FI', 'FR', 'GB', 'GI', 'GR', 'HR', 'HU', 'IE',
  'IS', 'IT', 'LI', 'LT', 'LU', 'LV', 'MC', 'MD', 'ME', 'MK', 'MT', 'NL', 'NO', 'PL', 'PT', 'RO', 'SE', 'SI', 'SK', 'SM', 'VA']);

/** Ohne Leerzeichen, Großbuchstaben @param {string} text */
export const normal = text => text.replace(/\s/g, '').toUpperCase();

/** Modulo 97 über eine Ziffernfolge (Buchstaben A = 10 … Z = 35), ohne große Zahlen @param {string} text */
function mod97(text) {
  let rest = 0;
  for (const z of text) {
    const wert = /[0-9]/.test(z) ? z : String(z.charCodeAt(0) - 55);
    for (const ziffer of wert) rest = (rest * 10 + Number(ziffer)) % 97;
  }
  return rest;
}

/**
 * IBAN gültig (wie intern.iban_gueltig): Aufbau, Länge für DE, Prüfziffer (ISO 13616).
 * @param {string} eingabe
 */
export function ibanGueltig(eingabe) {
  const iban = normal(eingabe);
  if (!/^[A-Z]{2}[0-9]{2}[A-Z0-9]{11,30}$/.test(iban) || (iban.startsWith('DE') && iban.length !== 22)) return false;
  return mod97(iban.slice(4) + iban.slice(0, 4)) === 1;
}

/** IBAN aus dem SEPA-Raum (Lastschrift nur dorthin) @param {string} eingabe */
export const sepaLand = eingabe => SEPA.has(normal(eingabe).slice(0, 2));

/**
 * Gekürzte IBAN (wie intern.iban_kurz): Land, Prüfziffer, letzte vier Stellen („DE12 •••• •••• •••• ••98 90“).
 * @param {string} eingabe
 */
export function ibanKurz(eingabe) {
  const iban = normal(eingabe);
  return `${iban.slice(0, 4)}${'•'.repeat(Math.max(iban.length - 8, 0))}${iban.slice(-4)}`.replace(/(.{4})/g, '$1 ').trim();
}

/**
 * Gläubiger-ID (Deutschland) gültig (wie intern.glaeubiger_id_gueltig): DE, Prüfziffern, Geschäftsbereich, 11 Ziffern.
 * @param {string} eingabe
 */
export function glaeubigerIdGueltig(eingabe) {
  const id = normal(eingabe);
  if (!/^DE[0-9]{2}[A-Z0-9]{3}[0-9]{11}$/.test(id)) return false;
  return 98 - mod97(`${id.slice(7)}DE00`) === Number(id.slice(2, 4));
}

/**
 * Eingabe „Mandat erfassen“ prüfen (wie die Datenbank).
 * @param {{ kontoinhaber: string, iban: string, erteilt_am: string }} f
 * @param {string} heute
 * @returns {Partial<Record<'kontoinhaber' | 'iban' | 'erteilt_am', 'fehlt' | 'format' | 'pruefziffer' | 'land' | 'zukunft' | 'lang'>>}
 */
export function pruefeMandat(f, heute) {
  /** @type {Partial<Record<'kontoinhaber' | 'iban' | 'erteilt_am', 'fehlt' | 'format' | 'pruefziffer' | 'land' | 'zukunft' | 'lang'>>} */
  const fehler = {};
  const inhaber = f.kontoinhaber.trim();
  if (!inhaber) fehler.kontoinhaber = 'fehlt';
  else if (inhaber.length > 70) fehler.kontoinhaber = 'lang';
  const iban = normal(f.iban);
  if (!iban) fehler.iban = 'fehlt';
  else if (!/^[A-Z]{2}[0-9]{2}[A-Z0-9]{11,30}$/.test(iban) || (iban.startsWith('DE') && iban.length !== 22)) fehler.iban = 'format';
  else if (!ibanGueltig(iban)) fehler.iban = 'pruefziffer';
  else if (!sepaLand(iban)) fehler.iban = 'land';
  if (!f.erteilt_am) fehler.erteilt_am = 'fehlt';
  else if (!/^\d{4}-\d{2}-\d{2}$/.test(f.erteilt_am)) fehler.erteilt_am = 'format';
  else if (f.erteilt_am > heute) fehler.erteilt_am = 'zukunft';
  return fehler;
}

/** Offenes Mandat (nicht beendet) aus einer Liste @param {MandatZeile[]} liste */
export const offenesMandat = liste => liste.find(m => m.beendet_am === null) ?? null;

/**
 * Letzte Vorabinformation eines Mandats (nach Mitteilung, dann Erfassung) für die Regel vorabinformiert.
 * @param {VorabZeile[]} liste
 * @param {string} mandatId
 */
export function letzteVorabinformation(liste, mandatId) {
  const v = liste.filter(x => x.mandat_id === mandatId)
    .sort((a, b) => b.mitgeteilt_am.localeCompare(a.mitgeteilt_am) || b.erfasst_am.localeCompare(a.erfasst_am))[0];
  return v ? { betrag: v.betrag, einzugsmonat: v.einzugsmonat, mitgeteiltAm: v.mitgeteilt_am } : null;
}

const SPALTEN = 'id, mitglied_id, referenz, form, kontoinhaber, iban_kurz, erteilt_am, online_nachweis, gueltig_ab, letzter_einzug, beendet_am, ende_grund, erfasst_am, erfasst_von_mitglied';

/**
 * Mandate eines Mitglieds (neueste zuerst) mit Vorabinformationen und – nur für den Kassenwart – den vollständigen
 * IBANs (für alle anderen liefert die Datenbank keine Zeilen).
 * @param {Abfrage} client
 * @param {string} mitgliedId
 * @returns {Promise<{ mandate: MandatZeile[], vorab: VorabZeile[], ibans: Map<string, string> } | null>} null bei Fehler
 */
export async function ladeMandate(client, mitgliedId) {
  const [m, v, k] = await Promise.all([
    client.from('mandate').select(SPALTEN).eq('mitglied_id', mitgliedId).order('erfasst_am', { ascending: false }),
    client.from('vorabinformationen').select('id, mandat_id, betrag, einzugsmonat, erster_einzug, mitgeteilt_am, form, erfasst_am').eq('mitglied_id', mitgliedId),
    client.from('mandat_konten').select('mandat_id, iban').eq('mitglied_id', mitgliedId),
  ]);
  if (m.error || v.error) { console.warn('Mandate nicht geladen', (m.error ?? v.error).code); return null; }
  // ohne Recht auf die IBAN: leer (RLS) – kein Fehler
  const ibans = new Map((k.error ? [] : /** @type {{ mandat_id: string, iban: string }[]} */ (k.data ?? [])).map(x => [x.mandat_id, x.iban]));
  return { mandate: m.data ?? [], vorab: v.data ?? [], ibans };
}

/**
 * Papier-Mandat erfassen (Referenz, gekürzte IBAN und Vorabinformation setzt die Datenbank); mit „ersetzen“ wird ein
 * offenes Mandat als „ersetzt“ beendet.
 * @param {Abfrage} client
 * @param {{ mitglied: string, kontoinhaber: string, iban: string, erteilt_am: string, ersetzen?: boolean, referenz?: string | null }} m
 * @returns {Promise<{ id: string } | { fehler: 'recht' | 'pruefung' | 'doppelt' | 'fehler' }>}
 */
export async function mandatErfassen(client, m) {
  if (!client.rpc) return { fehler: 'fehler' };
  const { data, error } = await client.rpc('mandat_erfassen', {
    mitglied: m.mitglied, kontoinhaber: m.kontoinhaber.trim(), iban: normal(m.iban), erteilt_am: m.erteilt_am, ersetzen: m.ersetzen ?? false, referenz: m.referenz ?? null,
  });
  if (error) return /** @type {{ fehler: 'recht' | 'pruefung' | 'doppelt' | 'fehler' }} */ (ergebnis(error));
  return { id: /** @type {string} */ (data) };
}

/**
 * Mandat beenden (Widerruf, Ende der Mitgliedschaft …), einmal.
 * @param {Abfrage} client
 * @param {string} id
 * @param {{ beendet_am: string, ende_grund: EndeGrund }} ende
 * @returns {Promise<Ergebnis>}
 */
export async function mandatBeenden(client, id, ende) {
  const { data, error } = await client.from('mandate').update(ende).eq('id', id).is('beendet_am', null).select('id');
  if (error) return ergebnis(error);
  return Array.isArray(data) && data.length === 1 ? true : { fehler: 'recht' };
}

/**
 * Bankverbindung und Gläubiger-ID des Vereins speichern (Kassenwart, Vorsitz, Stellv., Administrator).
 * @param {Abfrage} client
 * @param {{ iban: string | null, kontoinhaber: string | null, kreditinstitut: string | null, glaeubiger_id: string | null }} v
 * @returns {Promise<Ergebnis>}
 */
export async function vereinBankSpeichern(client, v) {
  const { data, error } = await client.from('verein_intern').update(v).eq('id', 1).select('id');
  if (error) return ergebnis(error);
  return Array.isArray(data) && data.length === 1 ? true : { fehler: 'recht' };
}

/**
 * Mandatsreferenz für das Formular reservieren (nur Kassenwart; erneutes Drucken liefert dieselbe).
 * @param {Abfrage} client
 * @param {string} mitglied
 * @returns {Promise<string | null>} null bei Fehler bzw. ohne Recht
 */
export async function referenzReservieren(client, mitglied) {
  if (!client.rpc) return null;
  const { data, error } = await client.rpc('mandatsreferenz_reservieren', { mitglied });
  if (error) { console.warn('Mandatsreferenz nicht reserviert', error.code); return null; }
  return /** @type {string} */ (data);
}

/**
 * Bankverbindung und Gläubiger-ID des Vereins (Vorstand, Administrator).
 * @param {Abfrage} client
 * @returns {Promise<{ iban: string | null, kontoinhaber: string | null, kreditinstitut: string | null, glaeubiger_id: string | null } | null>}
 */
export async function ladeVereinBank(client) {
  const { data, error } = await client.from('verein_intern').select('iban, kontoinhaber, kreditinstitut, glaeubiger_id').maybeSingle();
  if (error) { console.warn('Bankverbindung nicht geladen', error.code); return null; }
  return data ?? { iban: null, kontoinhaber: null, kreditinstitut: null, glaeubiger_id: null };
}

/**
 * Eingabe „Bankverbindung und Lastschrift“ prüfen (wie die Datenbank); leere Felder sind erlaubt.
 * @param {{ iban: string, kontoinhaber: string, kreditinstitut: string, glaeubiger_id: string }} f
 * @returns {Partial<Record<'iban' | 'kontoinhaber' | 'kreditinstitut' | 'glaeubiger_id', 'format' | 'pruefziffer' | 'lang'>>}
 */
export function pruefeBank(f) {
  /** @type {Partial<Record<'iban' | 'kontoinhaber' | 'kreditinstitut' | 'glaeubiger_id', 'format' | 'pruefziffer' | 'lang'>>} */
  const fehler = {};
  const iban = normal(f.iban);
  if (iban && (!/^[A-Z]{2}[0-9]{2}[A-Z0-9]{11,30}$/.test(iban) || (iban.startsWith('DE') && iban.length !== 22))) fehler.iban = 'format';
  else if (iban && !ibanGueltig(iban)) fehler.iban = 'pruefziffer';
  const g = normal(f.glaeubiger_id);
  if (g && !/^DE[0-9]{2}[A-Z0-9]{3}[0-9]{11}$/.test(g)) fehler.glaeubiger_id = 'format';
  else if (g && !glaeubigerIdGueltig(g)) fehler.glaeubiger_id = 'pruefziffer';
  if (f.kontoinhaber.trim().length > 200) fehler.kontoinhaber = 'lang';
  if (f.kreditinstitut.trim().length > 200) fehler.kreditinstitut = 'lang';
  return fehler;
}

/**
 * Vorabinformation für das Mandatsformular: nächster Einzug mit dem Betrag, den die Sollstellung ansetzt (wie die
 * Datenbank beim Erfassen) – gewählter Beitrag, mindestens der Mindestbeitrag zu Beginn des Beitragsjahres, Ermäßigung;
 * bei Erlass 0.
 * Satzung: § 4 Abs. 9, § 5 Abs. 1–3
 * @param {{ beitrag: { betrag: number, einzugsmonat: number } | null, beschluesse: { betrag: number, gueltig_ab: string }[],
 *   nachlaesse: { beitragsjahr_beginn: string, art: 'ermaessigung' | 'erlass', betrag: number }[] }} d
 * @param {string} eingetretenAm
 * @param {string} heute
 */
export function vorabFuerFormular(d, eingetretenAm, heute) {
  const monat = d.beitrag?.einzugsmonat ?? Number(eingetretenAm.slice(5, 7));
  const n = naechsterEinzug(eingetretenAm, monat, heute);
  const nl = d.nachlaesse.find(x => x.beitragsjahr_beginn === n.beginn);
  const mindest = mindestbeitragAm(d.beschluesse.map(b => ({ betrag: b.betrag, gueltigAb: b.gueltig_ab })), n.beginn);
  const betrag = sollbetrag(d.beitrag?.betrag ?? 0, mindest, nl ? (nl.art === 'erlass' ? { art: 'erlass' } : { art: 'ermaessigung', betrag: nl.betrag }) : null);
  return { betrag, einzugsmonat: monat, einzugAm: n.einzugAm };
}

/**
 * Hinweise zum offenen Mandat (Mockup B5, S15, S17): verfallen (36 Monate ohne Einzug) bzw. Vorabinformation zu knapp
 * für den ersten Einzug.
 * @param {MandatZeile} m
 * @param {VorabZeile[]} vorab
 * @param {string} heute
 * @returns {{ verfallen: boolean, zuKnapp: { einzugAm: string } | null }}
 */
export function mandatHinweise(m, vorab, heute) {
  const verfallen = mandatErloschen({ gueltigAb: m.gueltig_ab, letzterEinzug: m.letzter_einzug }, heute);
  const erste = vorab.filter(v => v.mandat_id === m.id && v.form === 'mandat' && v.erster_einzug)[0];
  const zuKnapp = erste && erste.erster_einzug && erste.erster_einzug >= heute && m.letzter_einzug === null
    && !vorabinformiert({ betrag: erste.betrag, einzugsmonat: erste.einzugsmonat, mitgeteiltAm: erste.mitgeteilt_am }, { betrag: erste.betrag, einzugAm: erste.erster_einzug })
    ? { einzugAm: erste.erster_einzug } : null;
  return { verfallen, zuKnapp };
}
