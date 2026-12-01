/*
 * Aufnahme (M3b, Mockup M3): Anträge laden, nächster Schritt, Löschdatum, Anträge erfassen und die Schritte des
 * Ablaufs speichern. Ohne DOM, getestet. Die Regeln (Übergänge, Eintritt erst mit Aushändigung) erzwingt die
 * Datenbank (M3a); hier nur die Anzeige und die passenden Änderungen.
 * Satzung: § 4 Abs. 1–2
 */
import { aufbereiten, SPALTEN } from './mitglieder.js';

/** Status, in denen noch keine Mitgliedschaft besteht */
export const ANTRAG_STATUS = /** @type {const} */ (['beantragt', 'aufgenommen', 'abgelehnt', 'zurueckgezogen']);

/** Für die Liste nur, was sie anzeigt (Datensparsamkeit) */
const LISTEN_SPALTEN = 'id, art, vorname, nachname, organisation, ansprechperson, eingetreten_am, ausgetreten_am, status, antrag_am, antrag_form, beschluss_am';
const AUFNAHME_SPALTEN = `${SPALTEN}, antrag_am, antrag_form, datenschutzhinweis, satzung_anerkannt, beschluss_am, beschluss_form, ausgehaendigt_am, aushaendigung_art, antrag_beitrag`;

/**
 * @typedef {import('./mitglieder.js').Mitglied & {
 *   antrag_am: string | null, antrag_form: 'papier' | 'email' | 'online' | null,
 *   datenschutzhinweis: boolean, satzung_anerkannt?: boolean, beschluss_am: string | null, beschluss_form: 'sitzung' | 'umlauf' | null,
 *   ausgehaendigt_am: string | null, aushaendigung_art: 'persoenlich' | 'zugang' | null, antrag_beitrag?: number | null }} Antrag
 * @typedef {{ from: (tabelle: string) => any }} Abfrage
 */

/**
 * Nächster Schritt eines Antrags (für Liste, Zahl an „Mitglieder“ und Detail).
 * @param {{ status: string }} a
 * @returns {'entscheiden' | 'aushaendigen' | null}
 */
export function naechsterSchritt(a) {
  return a.status === 'beantragt' ? 'entscheiden' : a.status === 'aufgenommen' ? 'aushaendigen' : null;
}

/**
 * Ab wann darf ein abgelehnter oder zurückgezogener Antrag gelöscht werden? Abgelehnt: 6 Monate nach dem Beschluss;
 * zurückgezogen: 6 Monate nach dem Antrag – auch wenn er vorher angenommen war (Konzept 3.3). Sonst null.
 * @param {{ status: string, beschluss_am: string | null, antrag_am: string | null }} a
 */
export function loeschenAb(a) {
  if (a.status !== 'abgelehnt' && a.status !== 'zurueckgezogen') return null;
  const ab = a.status === 'abgelehnt' ? a.beschluss_am : a.antrag_am;
  if (!ab) return null;
  const d = new Date(`${ab}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + 6);
  return d.toISOString().slice(0, 10);
}

/**
 * Anträge laden (neueste zuerst). RLS: nur Vorstand und Administrator.
 * @param {Abfrage} client
 * @param {string} heute
 * @returns {Promise<Antrag[] | null>}
 */
export async function ladeAntraege(client, heute) {
  const { data, error } = await client.from('mitglieder').select(LISTEN_SPALTEN)
    .in('status', ANTRAG_STATUS).order('antrag_am', { ascending: false });
  if (error) { console.warn('Anträge konnten nicht geladen werden', error.code); return null; }
  return (data ?? []).map((/** @type {any} */ z) => /** @type {Antrag} */ (aufbereiten({ aemter: [], ...z }, heute)));
}

/**
 * Einen Antrag (oder ein Mitglied) mit allen Angaben zur Aufnahme laden.
 * @param {Abfrage} client
 * @param {string} id
 * @param {string} heute
 * @returns {Promise<Antrag | 'unbekannt' | null>}
 */
export async function ladeAntrag(client, id, heute) {
  const { data, error } = await client.from('mitglieder').select(AUFNAHME_SPALTEN).eq('id', id).maybeSingle();
  if (error) { console.warn('Antrag konnte nicht geladen werden', error.code); return null; }
  return data ? /** @type {Antrag} */ (aufbereiten(data, heute)) : 'unbekannt';
}

/**
 * Anzahl der Anträge mit offenem Schritt (Zahl an „Mitglieder“).
 * @param {Abfrage} client
 * @returns {Promise<number>}
 */
export async function zaehleOffene(client) {
  const { count, error } = await client.from('mitglieder').select('id', { count: 'exact', head: true })
    .in('status', ['beantragt', 'aufgenommen']);
  return error ? 0 : count ?? 0;
}

/**
 * Änderungen je Schritt (Status und Angaben, wie die Datenbank sie verlangt).
 * @param {'annehmen' | 'ablehnen' | 'zurueckziehen' | 'aushaendigen'} schritt
 * @param {{ datum?: string, form?: 'sitzung' | 'umlauf', art?: 'persoenlich' | 'zugang' }} w
 */
export function aenderung(schritt, w) {
  switch (schritt) {
    case 'annehmen': return { status: 'aufgenommen', beschluss_am: w.datum, beschluss_form: w.form ?? null };
    case 'ablehnen': return { status: 'abgelehnt', beschluss_am: w.datum, beschluss_form: w.form ?? null };
    case 'zurueckziehen': return { status: 'zurueckgezogen' };
    case 'aushaendigen': return { status: 'aktiv', ausgehaendigt_am: w.datum, eingetreten_am: w.datum, aushaendigung_art: w.art ?? 'persoenlich' };
  }
}

/**
 * Einen Schritt speichern.
 * @param {Abfrage} client
 * @param {string} id
 * @param {Record<string, unknown>} werte
 * @returns {Promise<true | { fehler: 'recht' | 'pruefung' | 'fehler' }>}
 */
export async function schritt(client, id, werte) {
  const { data, error } = await client.from('mitglieder').update(werte).eq('id', id).select('id').maybeSingle();
  if (error) {
    console.warn('Schritt nicht gespeichert', error.code);
    return { fehler: error.code === '42501' ? 'recht' : error.code === '23514' ? 'pruefung' : 'fehler' };
  }
  return data ? true : { fehler: 'recht' };
}
