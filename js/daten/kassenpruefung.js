/*
 * Kassenprüfung (K7a, ADR 0023): Prüfung und Vermerke eines Jahres laden; Vermerk setzen, Prüfpunkt abhaken (Kassenprüfer),
 * Rückfrage beantworten (Kassenwart), Prüfung abschließen (Kassenprüfer) – über Funktionen der Datenbank. Ohne DOM,
 * getestet. Die Datenbank prüft dasselbe und die Rechte.
 */
import { ergebnis } from './beitraege.js';

/**
 * @typedef {import('../regeln/kassenpruefung.js').Vermerk} Vermerk
 * @typedef {{ jahr: number, begonnen_am: string, begonnen_von_mitglied: string, punkt_bestaende: string | null, punkt_belege: string | null,
 *   punkt_zweckbindungen: string | null, punkt_satzungszweck: string | null, abgeschlossen_am: string | null, abgeschlossen_von_mitglied: string | null,
 *   ergebnis: 'ordnungsgemaess' | 'mit_feststellungen' | 'nicht_ordnungsgemaess' | null, feststellungen: string | null,
 *   entlastung_empfohlen: boolean | null }} Pruefung
 * @typedef {{ from: (tabelle: string) => any, rpc?: (name: string, args: object) => any }} Abfrage
 * @typedef {{ fehler: 'recht' | 'pruefung' | 'doppelt' | 'fehler' }} Fehler
 */

const PRUEFUNG = 'jahr, begonnen_am, begonnen_von_mitglied, punkt_bestaende, punkt_belege, punkt_zweckbindungen, punkt_satzungszweck, abgeschlossen_am, abgeschlossen_von_mitglied, ergebnis, feststellungen, entlastung_empfohlen';
const VERMERK = 'id, nr, buchung_id, art, text, antwort_auf, erstellt_am, erstellt_von_mitglied';

/**
 * Prüfung (falls begonnen) und alle Vermerke zu Buchungen des Jahres; null bei Fehler.
 * @param {Abfrage} client
 * @param {number} jahr
 * @returns {Promise<{ pruefung: Pruefung | undefined, vermerke: Vermerk[] } | null>}
 */
export async function ladePruefung(client, jahr) {
  const [p, v] = await Promise.all([
    client.from('kassenpruefungen').select(PRUEFUNG).eq('jahr', jahr).maybeSingle(),
    client.from('pruefvermerke').select(`${VERMERK}, buchungen!inner(jahr)`, { count: 'exact' }).eq('buchungen.jahr', jahr).order('nr'),
  ]);
  const fehler = p.error ?? v.error;
  if (fehler) { console.warn('Kassenprüfung nicht geladen', fehler.code); return null; }
  if ((v.count ?? 0) > (v.data ?? []).length) { console.warn('Vermerke unvollständig geladen'); return null; }
  return {
    pruefung: p.data ?? undefined,
    vermerke: (v.data ?? []).map((/** @type {any} */ x) => ({ id: x.id, nr: Number(x.nr), buchung_id: x.buchung_id, art: x.art, text: x.text,
      antwort_auf: x.antwort_auf, erstellt_am: x.erstellt_am, erstellt_von_mitglied: x.erstellt_von_mitglied })),
  };
}

/**
 * Vermerke einer Buchung und die Mitglieder einer damit erstatteten Auslage (für das Vier-Augen-Prinzip); null bei Fehler.
 * @param {Abfrage} client
 * @param {string} buchung
 * @returns {Promise<{ vermerke: Vermerk[], auslage: (string | null)[] } | null>}
 */
export async function ladeVermerke(client, buchung) {
  const [v, a] = await Promise.all([
    client.from('pruefvermerke').select(VERMERK).eq('buchung_id', buchung).order('nr'),
    client.from('auslagen').select('fuer_mitglied_id, eingereicht_von_mitglied').eq('buchung_id', buchung),
  ]);
  const fehler = v.error ?? a.error;
  if (fehler) { console.warn('Vermerke nicht geladen', fehler.code); return null; }
  return {
    vermerke: (v.data ?? []).map((/** @type {Vermerk} */ x) => ({ ...x, nr: Number(x.nr) })),
    auslage: (a.data ?? []).flatMap((/** @type {{ fuer_mitglied_id: string | null, eingereicht_von_mitglied: string | null }} */ x) => [x.fuer_mitglied_id, x.eingereicht_von_mitglied]),
  };
}

/**
 * Offene Rückfragen über alle Jahre (für den Hinweis beim Kassenwart): Buchungen, deren letzter Vermerk eine Rückfrage
 * ist; null bei Fehler.
 * @param {Abfrage} client
 * @returns {Promise<Vermerk[] | null>}
 */
export async function ladeOffeneRueckfragen(client) {
  const { data, error, count } = await client.from('pruefvermerke').select(VERMERK, { count: 'exact' }).order('nr');
  if (error) { console.warn('Rückfragen nicht geladen', error.code); return null; }
  if ((count ?? 0) > (data ?? []).length) { console.warn('Vermerke unvollständig geladen'); return null; }
  /** @type {Map<string, Vermerk>} */
  const letzter = new Map();
  for (const v of /** @type {Vermerk[]} */ (data ?? [])) letzter.set(v.buchung_id, { ...v, nr: Number(v.nr) });
  return [...letzter.values()].filter(v => v.art === 'rueckfrage');
}

/**
 * Funktion aufrufen; Ergebnis true oder Fehler.
 * @param {Abfrage} client @param {string} name @param {object} args
 * @returns {Promise<true | Fehler>}
 */
async function aufruf(client, name, args) {
  if (!client.rpc) return { fehler: 'fehler' };
  const { error } = await client.rpc(name, args);
  return /** @type {true | Fehler} */ (ergebnis(error));
}

/**
 * Vermerk „geprüft“ (Text freiwillig) oder Rückfrage (Text Pflicht, ≤ 500 Zeichen) – Kassenprüfer.
 * @param {Abfrage} client @param {string} buchung @param {'geprueft' | 'rueckfrage'} art @param {string} [text]
 */
export const vermerken = (client, buchung, art, text = '') => aufruf(client, 'pruefvermerk_setzen', { buchung, art, text: text.trim() || null });

/** Rückfrage beantworten (Kassenwart) @param {Abfrage} client @param {string} rueckfrage @param {string} text */
export const beantworten = (client, rueckfrage, text) => aufruf(client, 'rueckfrage_beantworten', { rueckfrage, text: text.trim() });

/**
 * Prüfpunkt abhaken oder zurücknehmen (Kassenprüfer).
 * @param {Abfrage} client @param {number} jahr @param {import('../regeln/kassenpruefung.js').PUNKTE[number]} punkt @param {boolean} erledigt
 */
export const punktSetzen = (client, jahr, punkt, erledigt) => aufruf(client, 'pruefpunkt_setzen', { jahr, punkt, erledigt });

/**
 * Prüfung abschließen (Kassenprüfer).
 * @param {Abfrage} client @param {number} jahr
 * @param {{ ergebnis: 'ordnungsgemaess' | 'mit_feststellungen' | 'nicht_ordnungsgemaess', feststellungen: string, entlastung: boolean }} f geprüft
 */
export const abschliessen = (client, jahr, f) => aufruf(client, 'pruefung_abschliessen', {
  jahr, ergebnis: f.ergebnis, feststellungen: f.feststellungen.trim() || null, entlastung_empfohlen: f.entlastung,
});

/**
 * Vermerk-Text prüfen wie die Datenbank: bei Rückfrage und Antwort Pflicht, höchstens 500 Zeichen, ohne Zeilenumbrüche
 * oder Steuerzeichen.
 * @param {string} text
 * @param {boolean} pflicht
 * @returns {null | 'fehlt' | 'lang' | 'format'}
 */
export function pruefeText(text, pflicht) {
  const t = text.trim();
  if (!t) return pflicht ? 'fehlt' : null;
  if (t.length > 500) return 'lang';
  // eslint-disable-next-line no-control-regex
  return /[\u0000-\u001f\u007f]/.test(t) ? 'format' : null;
}
