/*
 * Mitglieder (M2b, Mockup M2): Liste, Filter, Prüfungen des Formulars, Speichern, Verlauf aus dem Änderungsprotokoll.
 * Ohne DOM, getestet. Über Rechte entscheidet die Datenbank (RLS, Trigger); die Oberfläche spiegelt sie nur.
 */
import { aktuellesAmt } from '../regeln/aemter.js';
import { mindestbeitragAm } from '../regeln/beitrag.js';
import { istMitglied, stimmberechtigt } from '../regeln/mitgliedschaft.js';
import { betragEingabe, centAus } from './beitraege.js';
import { namen } from './rolle.js';

/**
 * @typedef {{ amt: import('../regeln/aemter.js').Amt, von: string, bis: string | null }} AmtZeit
 * @typedef {{
 *   id: string, art: 'natuerlich' | 'juristisch', vorname: string | null, nachname: string | null,
 *   organisation: string | null, ansprechperson: string | null, strasse: string | null, plz: string | null,
 *   ort: string | null, email: string | null, telefon: string | null, volljaehrig: boolean | null,
 *   eingetreten_am: string, ausgetreten_am: string | null, aemter: AmtZeit[], status: string,
 *   kuendigung_am?: string | null, kuendigung_form?: 'brief' | 'email' | null, ausschluss_form?: 'sitzung' | 'umlauf' | null,
 * }} Zeile
 * @typedef {Zeile & { name: string, aktuell: boolean, stimmberechtigt: boolean,
 *   amt: import('../regeln/aemter.js').Amt | null, amtstraeger: boolean }} Mitglied
 * @typedef {{ suche: string, status: 'aktuell' | 'ehemalig' | 'alle', stimme: 'egal' | 'ja' | 'nein' }} Filter
 * @typedef {{ from: (tabelle: string) => any }} Abfrage
 */

export const SPALTEN = 'id, art, vorname, nachname, organisation, ansprechperson, strasse, plz, ort, email, telefon, '
  + 'volljaehrig, eingetreten_am, ausgetreten_am, status, aemter(amt, von, bis)';
/** Im Detail zusätzlich die Angaben zum Ende (M4b); die Liste braucht sie nicht (Datensparsamkeit) */
const DETAIL_SPALTEN = `${SPALTEN}, kuendigung_am, kuendigung_form, ausschluss_form`;

/**
 * Anzeige-Daten eines Mitglieds an einem Tag.
 * @param {Zeile} z
 * @param {string} heute
 * @returns {Mitglied}
 */
export function aufbereiten(z, heute) {
  const m = { wirksamAb: z.eingetreten_am, endeAm: z.ausgetreten_am };
  const aemter = z.aemter ?? [];
  return {
    ...z, aemter,
    name: namen(z).name,
    aktuell: z.ausgetreten_am === null || z.ausgetreten_am >= heute,
    stimmberechtigt: stimmberechtigt({ ...m, art: z.art, volljaehrig: z.volljaehrig }, heute),
    amt: istMitglied(m, heute) ? aktuellesAmt(aemter, z.ausgetreten_am, heute) : null,
    // E-Mail eines Mitglieds mit aktuellem oder künftigem Amt ändern nur Vorsitz, Stellv., Administrator (G5c)
    amtstraeger: aemter.some(a => a.bis === null || a.bis >= heute),
  };
}

/**
 * Liste filtern und nach Name sortieren.
 * @param {Mitglied[]} liste
 * @param {Filter} f
 */
export function filtere(liste, f) {
  const s = f.suche.trim().toLocaleLowerCase('de');
  return liste
    .filter(m => f.status === 'alle' || (f.status === 'aktuell') === m.aktuell)
    .filter(m => f.stimme === 'egal' || (f.stimme === 'ja') === m.stimmberechtigt)
    .filter(m => !s || [m.name, m.email, m.ort, m.ansprechperson].some(w => w?.toLocaleLowerCase('de').includes(s)))
    .sort((a, b) => sortiername(a).localeCompare(sortiername(b), 'de'));
}

/** @param {Mitglied} m */
const sortiername = m => (m.art === 'juristisch' ? m.organisation : m.nachname ?? '') + ' ' + (m.vorname ?? '');

/**
 * Formular eines Mitglieds (alle Werte als Text bzw. Wahrheitswert, wie in den Feldern).
 * @typedef {{ art: 'natuerlich' | 'juristisch', vorname: string, nachname: string, organisation: string,
 *   ansprechperson: string, strasse: string, plz: string, ort: string, email: string, telefon: string,
 *   volljaehrig: boolean | null, eingetreten_am: string, antrag_am: string, antrag_form: 'papier' | 'email' | 'online',
 *   datenschutzhinweis: boolean, antrag_beitrag: string }} Formular  volljaehrig null = nicht angegeben (bleibt so,
 *   bis jemand das Häkchen setzt oder entfernt); antrag_beitrag: Beitrag je Beitragsjahr laut Antrag in Euro (B2c)
 */

/**
 * Formular aus einem Mitglied (oder leer für „anlegen“).
 * @param {Zeile | null} z
 * @param {string} heute
 * @returns {Formular}
 */
export function formular(z, heute) {
  return {
    art: z?.art ?? 'natuerlich', vorname: z?.vorname ?? '', nachname: z?.nachname ?? '',
    organisation: z?.organisation ?? '', ansprechperson: z?.ansprechperson ?? '', strasse: z?.strasse ?? '',
    plz: z?.plz ?? '', ort: z?.ort ?? '', email: z?.email ?? '', telefon: z?.telefon ?? '',
    volljaehrig: z ? z.volljaehrig : null, eingetreten_am: z?.eingetreten_am ?? heute,
    antrag_am: /** @type {any} */ (z)?.antrag_am ?? heute, antrag_form: /** @type {any} */ (z)?.antrag_form ?? 'papier',
    datenschutzhinweis: /** @type {any} */ (z)?.datenschutzhinweis ?? false,
    antrag_beitrag: typeof (/** @type {any} */ (z)?.antrag_beitrag) === 'number' ? betragEingabe(/** @type {any} */ (z).antrag_beitrag) : '',
  };
}

/** Pflichtfelder je Art – dieselben Regeln prüft die Datenbank (M2a) */
const PFLICHT = /** @type {const} */ ({
  natuerlich: ['vorname', 'nachname', 'strasse', 'plz', 'ort'],
  juristisch: ['organisation', 'strasse', 'plz', 'ort'],
});

/**
 * Formular prüfen – für ein Mitglied (mit Eintritt) oder einen Aufnahmeantrag (mit Eingang, ohne Eintritt, M3; mit
 * Beitrag je Beitragsjahr, B2c – nicht unter dem Mindestbeitrag, soweit bekannt).
 * Satzung: § 4 Abs. 1, § 5 Abs. 1–2
 * @param {Formular} f
 * @param {'mitglied' | 'antrag'} [als]
 * @param {number | null} [mindest] Mindestbeitrag in Cent (null = unbekannt, prüft dann die Datenbank)
 * @returns {Partial<Record<keyof Formular, 'fehlt' | 'format' | 'zuNiedrig'>>} leer = in Ordnung
 */
export function pruefe(f, als = 'mitglied', mindest = null) {
  /** @type {Partial<Record<keyof Formular, 'fehlt' | 'format' | 'zuNiedrig'>>} */
  const fehler = {};
  const pflicht = [...PFLICHT[f.art], als === 'antrag' ? 'antrag_am' : 'eingetreten_am'];
  for (const feld of /** @type {(keyof Formular)[]} */ (pflicht)) if (!String(f[feld]).trim()) fehler[feld] = 'fehlt';
  if (f.plz.trim() && !/^[0-9]{5}$/.test(f.plz.trim())) fehler.plz = 'format';
  if (f.email.trim() && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email.trim())) fehler.email = 'format';
  if (f.telefon.trim() && !/^\+?[0-9(][0-9 /()-]{2,29}$/.test(f.telefon.trim())) fehler.telefon = 'format';
  if (als === 'mitglied' && f.eingetreten_am && !/^\d{4}-\d{2}-\d{2}$/.test(f.eingetreten_am)) fehler.eingetreten_am = 'format';
  if (als === 'antrag' && f.antrag_am && !/^\d{4}-\d{2}-\d{2}$/.test(f.antrag_am)) fehler.antrag_am = 'format';
  if (als === 'antrag') {
    const cent = centAus(f.antrag_beitrag);
    if (!f.antrag_beitrag.trim()) fehler.antrag_beitrag = 'fehlt';
    else if (cent === null || cent < 1) fehler.antrag_beitrag = 'format';
    else if (mindest !== null && cent < mindest) fehler.antrag_beitrag = 'zuNiedrig';
  }
  return fehler;
}

/**
 * Mindestbeitrag für die Prüfung des Beitrags laut Antrag – wie die Datenbank: am Tag des Antrags, und nur wenn Betrag
 * oder Antragstag neu sind (ein damals zulässiger Betrag bleibt zulässig, ADR 0014).
 * Satzung: § 5 Abs. 1–2
 * @param {Formular} f
 * @param {Formular | null} ursprung gespeicherter Antrag (null = neu)
 * @param {import('../regeln/beitrag.js').Mindestbeitrag[] | null} beschluesse null = unbekannt
 * @param {string} heute
 * @returns {number | null} Cent; null = nicht prüfen (unbekannt oder unverändert)
 */
export function antragMindest(f, ursprung, beschluesse, heute) {
  if (!beschluesse) return null;
  if (ursprung && f.antrag_beitrag === ursprung.antrag_beitrag && f.antrag_am === ursprung.antrag_am) return null;
  return mindestbeitragAm(beschluesse, /^\d{4}-\d{2}-\d{2}$/.test(f.antrag_am) ? f.antrag_am : heute);
}

/**
 * Zeile für die Datenbank: getrimmt, leer → null, Felder der anderen Art geleert. Unveränderte Werte (Eintritt,
 * E-Mail eines Amtsträgers) lehnt die Datenbank nicht ab – nur deren Änderung durch Unberechtigte.
 * @param {Formular} f
 * @param {'mitglied' | 'antrag' | 'neuer-antrag'} [als] Antrag: ohne Eintritt, mit Angaben zum Antrag (neu: Status „beantragt“)
 */
export function zeileAus(f, als = 'mitglied') {
  const t = (/** @type {string} */ w) => w.trim() || null;
  const nat = f.art === 'natuerlich';
  return {
    art: f.art,
    vorname: nat ? t(f.vorname) : null, nachname: nat ? t(f.nachname) : null,
    organisation: nat ? null : t(f.organisation), ansprechperson: nat ? null : t(f.ansprechperson),
    volljaehrig: nat ? f.volljaehrig : null,
    strasse: t(f.strasse), plz: t(f.plz), ort: t(f.ort), email: t(f.email), telefon: t(f.telefon),
    ...(als === 'mitglied'
      ? { eingetreten_am: f.eingetreten_am }
      : { antrag_am: f.antrag_am, antrag_form: f.antrag_form, datenschutzhinweis: f.datenschutzhinweis,
        antrag_beitrag: centAus(f.antrag_beitrag),
        ...(als === 'neuer-antrag' ? { status: 'beantragt' } : {}) }),
  };
}

/**
 * Alle Mitglieder laden (RLS: Vorstand und Administrator alle, sonst nur sich selbst) – ohne Anträge, die noch keine
 * Mitgliedschaft sind (kein Eintritt: beantragt, aufgenommen, abgelehnt, zurückgezogen; M3).
 * @param {Abfrage} client
 * @param {string} heute
 * @returns {Promise<Mitglied[] | null>} null bei Fehler
 */
export async function ladeMitglieder(client, heute) {
  const { data, error } = await client.from('mitglieder').select(SPALTEN).not('eingetreten_am', 'is', null);
  if (error) return melde('Mitglieder', error);
  return /** @type {Zeile[]} */ (data ?? []).map(z => aufbereiten(z, heute));
}

/**
 * Ein Mitglied laden.
 * @param {Abfrage} client
 * @param {string} id
 * @param {string} heute
 * @returns {Promise<Mitglied | 'unbekannt' | null>}
 */
export async function ladeMitglied(client, id, heute) {
  const { data, error } = await client.from('mitglieder').select(DETAIL_SPALTEN).eq('id', id).maybeSingle();
  if (error) return melde('Mitglied', error);
  return data ? aufbereiten(data, heute) : 'unbekannt';
}

/**
 * Speichern (anlegen ohne id, sonst ändern). Fehlercodes der Datenbank: 42501 keine Berechtigung (z. B. Eintritt,
 * E-Mail eines Amtsträgers), 23514 Prüfung verletzt.
 * @param {Abfrage} client
 * @param {string | null} id
 * @param {Record<string, unknown>} zeile
 * @returns {Promise<{ id: string } | { fehler: 'recht' | 'pruefung' | 'fehler' }>}
 */
export async function speichere(client, id, zeile) {
  const abfrage = id
    ? client.from('mitglieder').update(zeile).eq('id', id).select('id').maybeSingle()
    : client.from('mitglieder').insert(zeile).select('id').single();
  const { data, error } = await abfrage;
  if (error) {
    console.warn('Mitglied nicht gespeichert', error.code);
    return { fehler: error.code === '42501' ? 'recht' : error.code === '23514' ? 'pruefung' : 'fehler' };
  }
  return data ? { id: data.id } : { fehler: 'recht' };  // keine Zeile geändert: RLS
}

/**
 * @typedef {{ am: string, tabelle: string, aktion: 'angelegt' | 'geaendert' | 'geloescht',
 *   felder: { feld: string, alt: unknown, neu: unknown }[], von: string | null, rolle: string }} Eintrag
 */

/** Technische Felder, die im Verlauf nicht erscheinen */
const OHNE = new Set(['id', 'mitglied_id', 'user_id', 'konto_aktiv_seit']);

/**
 * Verlauf eines Mitglieds aus dem Änderungsprotokoll (RLS: Vorstand sieht Mitglieder und Ämter).
 * Namen der ändernden Personen gezielt nachgeladen (ladeNamen).
 * @param {Abfrage} client
 * @param {string} id
 * @returns {Promise<Eintrag[] | null>}
 */
export async function ladeVerlauf(client, id) {
  const { data, error } = await client.from('audit_log')
    .select('geaendert_am, tabelle, aktion, alt, neu, geaendert_von_mitglied, rolle')
    .eq('mitglied_id', id).order('geaendert_am', { ascending: false }).limit(50);
  if (error) return melde('Verlauf', error);
  const zeilen = /** @type {any[]} */ (data ?? []);
  const namen = await ladeNamen(client, [...new Set(zeilen.map(e => e.geaendert_von_mitglied).filter(Boolean))]);
  return zeilen.map(e => {
    const quelle = e.neu ?? e.alt ?? {};
    const felder = Object.keys(quelle).filter(k => !OHNE.has(k))
      .map(feld => ({ feld, alt: e.alt?.[feld] ?? null, neu: e.neu?.[feld] ?? null }));
    return {
      am: e.geaendert_am, tabelle: e.tabelle, aktion: e.aktion, felder, rolle: e.rolle,
      von: e.geaendert_von_mitglied ? namen.get(e.geaendert_von_mitglied) ?? null : null,
    };
  });
}

/**
 * Namen bestimmter Mitglieder (für den Verlauf) – nur Name, keine Kontaktdaten (Datensparsamkeit).
 * @param {Abfrage} client
 * @param {string[]} ids
 * @returns {Promise<Map<string, string>>}
 */
export async function ladeNamen(client, ids) {
  if (ids.length === 0) return new Map();
  const { data, error } = await client.from('mitglieder').select('id, art, vorname, nachname, organisation').in('id', ids);
  if (error) { melde('Namen', error); return new Map(); }
  return new Map((data ?? []).map((/** @type {any} */ z) => [z.id, namen(z).name]));
}

/**
 * @param {string} was
 * @param {{ code?: string }} error
 * @returns {null}
 */
function melde(was, error) {
  console.warn(`${was} konnte nicht geladen werden`, error.code);
  return null;
}
