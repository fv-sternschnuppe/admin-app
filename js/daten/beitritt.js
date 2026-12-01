/*
 * Online-Beitritt (M6b, Mockup M6, ADR 0012): Formular „Mitglied werden“ prüfen und an die Edge Function `beitreten`
 * senden; im Vorstand offensichtlichen Spam verwerfen und verworfene Anträge anzeigen. Ohne DOM, getestet.
 * Die Edge Function und die Datenbank prüfen dasselbe noch einmal (supabase/functions/beitreten/regeln.js).
 * Satzung: § 4 Abs. 1
 */
import { centAus } from './beitraege.js';
import { ibanGueltig, normal, sepaLand } from './mandate.js';
import { formular, ladeNamen, pruefe } from './mitglieder.js';

/**
 * @typedef {import('./mitglieder.js').Formular & { satzung: boolean, website: string, kontoinhaber: string, kontoinhaber_eigen: boolean,
 *   iban: string, mandat: boolean }} Beitritt
 * @typedef {'fehlt' | 'format' | 'zuNiedrig' | 'bestaetigen'} Fehlerart
 * @typedef {{ ergebnis: 'eingegangen' } | { fehler: 'zu-viele' | 'pruefung' | 'beitrag-zu-niedrig' | 'fehler', felder?: string[] }} SendeErgebnis
 */

/** Leeres Formular (heute als Platzhalter für das Antragsdatum, das die Datenbank selbst setzt) */
export function leererBeitritt() {
  return /** @type {Beitritt} */ ({ ...formular(null, '2000-01-01'), volljaehrig: false, satzung: false, website: '', kontoinhaber: '', kontoinhaber_eigen: false, iban: '', mandat: false });
}

/**
 * Name für den Kontoinhaber (Vorbelegung, solange nicht selbst geändert).
 * @param {Beitritt} f
 */
export function nameAlsInhaber(f) {
  return f.art === 'natuerlich' ? `${f.vorname.trim()} ${f.nachname.trim()}`.trim() : f.organisation.trim();
}

/**
 * Prüfen wie beim erfassten Antrag (mit Beitrag je Beitragsjahr, Mockup B2c), dazu: E-Mail Pflicht, natürliche Person
 * nur volljährig (Minderjährige auf Papier, Mockup M6), Satzung anerkannt und Datenschutzhinweise bestätigt; Online-Mandat
 * Pflicht (Kontoinhaber, IBAN mit Prüfziffer aus dem SEPA-Raum, Erklärung; Mockup B5).
 * Satzung: § 4 Abs. 1, 7, § 5 Abs. 1–2
 * @param {Beitritt} f
 * @param {number | null} [mindest] Mindestbeitrag in Cent (null = unbekannt, prüft dann die Datenbank)
 * @returns {Partial<Record<string, Fehlerart>>} leer = in Ordnung
 */
export function pruefeBeitritt(f, mindest = null) {
  /** @type {Partial<Record<string, Fehlerart>>} */
  const fehler = { ...pruefe({ ...f, antrag_am: '2000-01-01' }, 'antrag', mindest) };
  if (!f.email.trim()) fehler.email = 'fehlt';
  if (f.art === 'natuerlich' && f.volljaehrig !== true) fehler.volljaehrig = 'bestaetigen';
  if (!f.satzung) fehler.satzung = 'bestaetigen';
  if (!f.datenschutzhinweis) fehler.datenschutzhinweis = 'bestaetigen';
  // Online-Mandat (Pflicht, ADR 0017)
  const inhaber = f.kontoinhaber.trim();
  // eslint-disable-next-line no-control-regex
  if (!inhaber || inhaber.length > 70 || /[\u0000-\u001f\u007f]/.test(inhaber)) fehler.kontoinhaber = inhaber ? 'format' : 'fehlt';
  if (!f.iban.trim()) fehler.iban = 'fehlt';
  else if (!ibanGueltig(f.iban) || !sepaLand(f.iban)) fehler.iban = 'format';
  if (!f.mandat) fehler.mandat = 'bestaetigen';
  return fehler;
}

/**
 * Inhalt für die Edge Function: nur die Felder des Formulars, getrimmt, Felder der anderen Art weggelassen.
 * @param {Beitritt} f
 * @param {number} dauer Sekunden seit Anzeige des Formulars
 * @param {number} fassung Fassung des Mandatstexts
 */
export function anfrage(f, dauer, fassung) {
  const nat = f.art === 'natuerlich';
  return {
    art: f.art,
    ...(nat ? { vorname: f.vorname.trim(), nachname: f.nachname.trim(), volljaehrig: f.volljaehrig === true }
      : { organisation: f.organisation.trim(), ansprechperson: f.ansprechperson.trim() }),
    strasse: f.strasse.trim(), plz: f.plz.trim(), ort: f.ort.trim(), email: f.email.trim(), telefon: f.telefon.trim(),
    satzung: f.satzung, datenschutz: f.datenschutzhinweis, beitrag: centAus(f.antrag_beitrag) ?? 0, website: f.website, dauer: Math.min(86400, Math.max(0, Math.round(dauer))),
    kontoinhaber: f.kontoinhaber.trim(), iban: normal(f.iban), mandat: f.mandat, mandat_fassung: fassung,
  };
}

/**
 * Antrag senden (Edge Function `beitreten`, ohne Anmeldung).
 * @param {any} client Supabase-Client
 * @param {Beitritt} f
 * @param {number} dauer
 * @param {number} fassung Fassung des Mandatstexts
 * @returns {Promise<SendeErgebnis>}
 */
export async function beitrittSenden(client, f, dauer, fassung) {
  try {
    const { error } = await client.functions.invoke('beitreten', { body: anfrage(f, dauer, fassung) });
    if (!error) return { ergebnis: 'eingegangen' };
    const inhalt = await error.context?.json?.().catch(() => null);
    if (inhalt?.fehler === 'zu-viele') return { fehler: 'zu-viele' };
    if (inhalt?.fehler === 'beitrag-zu-niedrig') return { fehler: 'beitrag-zu-niedrig' };
    if (inhalt?.fehler === 'pruefung') return { fehler: 'pruefung', felder: Array.isArray(inhalt.felder) ? inhalt.felder : [] };
    return { fehler: 'fehler' };
  } catch {
    return { fehler: 'fehler' };
  }
}

/**
 * Darf dieser Antrag als Spam verworfen werden? Nur unentschiedene Online-Anträge (die Datenbank prüft das ebenso).
 * @param {{ status: string, antrag_form: string | null, beschluss_am: string | null }} a
 */
export const verwerfbar = a => a.status === 'beantragt' && a.antrag_form === 'online' && a.beschluss_am === null;

/**
 * Online-Antrag verwerfen (löschen; im Änderungsprotokoll bleibt nur „gelöscht“ mit Person und Zeitpunkt).
 * @param {{ from: (tabelle: string) => any }} client
 * @param {string} id
 * @returns {Promise<true | { fehler: 'recht' | 'fehler' }>}
 */
export async function verwerfen(client, id) {
  const { data, error } = await client.from('mitglieder').delete().eq('id', id).select('id');
  if (error) { console.warn('Antrag nicht verworfen', error.code); return { fehler: error.code === '42501' ? 'recht' : 'fehler' }; }
  return Array.isArray(data) && data.length === 1 ? true : { fehler: 'recht' };
}

/**
 * Zuletzt verworfener Online-Antrag (wer, wann) – Nachweis für den Vorstand (ADR 0012).
 * @param {{ from: (tabelle: string) => any }} client
 * @returns {Promise<{ am: string, von: string | null } | null>}
 */
export async function ladeZuletztVerworfen(client) {
  const { data, error } = await client.from('audit_log').select('geaendert_am, geaendert_von_mitglied')
    .eq('tabelle', 'mitglieder').eq('aktion', 'geloescht').contains('neu', { verworfen: true })
    .order('geaendert_am', { ascending: false }).limit(1);
  if (error) { console.warn('Verworfene nicht geladen', error.code); return null; }
  const z = /** @type {{ geaendert_am: string, geaendert_von_mitglied: string | null } | undefined} */ ((data ?? [])[0]);
  if (!z) return null;
  const namen = await ladeNamen(client, z.geaendert_von_mitglied ? [z.geaendert_von_mitglied] : []);
  return { am: z.geaendert_am, von: z.geaendert_von_mitglied ? namen.get(z.geaendert_von_mitglied) ?? null : null };
}

/**
 * Zeitpunkt des Online-Eingangs (Eintrag „angelegt“ der Edge Function im Änderungsprotokoll) – nur der Zeitpunkt.
 * @param {{ from: (tabelle: string) => any }} client
 * @param {string} id
 * @returns {Promise<string | null>}
 */
export async function ladeEingang(client, id) {
  const { data, error } = await client.from('audit_log').select('geaendert_am')
    .eq('mitglied_id', id).eq('aktion', 'angelegt').eq('rolle', 'service_role').limit(1);
  if (error) return null;
  return (/** @type {{ geaendert_am: string }[]} */ (data ?? []))[0]?.geaendert_am ?? null;
}

/**
 * Formular im Arbeitsspeicher, solange die Seite offen ist (Hinweise lesen ohne Datenverlust; kein Speichern im
 * Browser, nichts in der Adresse).
 * @type {{ formular: Beitritt | null, start: number, gesendetBeitrag?: number | null }}  gesendetBeitrag: für „Gesendet“
 */
export const entwurf = { formular: null, start: 0 };

/**
 * Feldname der Edge Function auf das Formularfeld abbilden (Prüfung auf dem Server).
 * @param {string} feld
 */
export const formularFeld = feld => feld === 'datenschutz' ? 'datenschutzhinweis' : feld === 'beitrag' ? 'antrag_beitrag' : feld;
