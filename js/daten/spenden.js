/*
 * Spenden (S1a, ADR 0024): Spender und Spenden laden, Eingaben prüfen, Spender anlegen, ändern, löschen; Geld- und
 * Sachspende erfassen, Spende stornieren – nur Kassenwart (F45), über Funktionen der Datenbank. Ohne DOM, getestet. Die
 * Datenbank prüft dasselbe und die Rechte.
 */
import { centAus, ergebnis } from './beitraege.js';

/**
 * @typedef {{ id: string, mitglied_id: string | null, art: 'natuerlich' | 'juristisch' | null, vorname: string | null, nachname: string | null,
 *   organisation: string | null, strasse: string | null, plz: string | null, ort: string | null, hinweis: string | null, angelegt_am: string,
 *   angelegt_von_mitglied: string | null }} Spender
 * @typedef {{ id: string, art: 'geld' | 'sach', spender_id: string | null, buchung_id: string | null, betrag: number, datum: string,
 *   gegenstand: string | null, wertermittlung: 'rechnung' | 'marktpreis' | 'gutachten' | null, herkunft: 'privat' | 'betrieb' | null,
 *   nachweis: string | null, nachweis_pfad: string | null, verzicht_bestaetigung: boolean, erfasst_am: string, erfasst_von_mitglied: string | null,
 *   storniert_am: string | null, storniert_von_mitglied: string | null, storno_grund: string | null }} Spende
 * @typedef {{ von: 'mitglied' | 'natuerlich' | 'juristisch', mitglied: string, vorname: string, nachname: string, organisation: string,
 *   strasse: string, plz: string, ort: string, hinweis: string }} SpenderFormular
 * @typedef {{ spender: string, datum: string, gegenstand: string, wert: string, wertermittlung: '' | 'rechnung' | 'marktpreis' | 'gutachten',
 *   herkunft: '' | 'privat' | 'betrieb', nachweis: string, verzicht: boolean }} SachFormular
 * @typedef {{ from: (tabelle: string) => any, rpc?: (name: string, args: object) => any }} Abfrage
 * @typedef {{ fehler: 'recht' | 'pruefung' | 'doppelt' | 'fehler' }} Fehler
 */

const SPENDER = 'id, mitglied_id, art, vorname, nachname, organisation, strasse, plz, ort, hinweis, angelegt_am, angelegt_von_mitglied';
const SPENDE = 'id, art, spender_id, buchung_id, betrag, datum, gegenstand, wertermittlung, herkunft, nachweis, nachweis_pfad, verzicht_bestaetigung, erfasst_am, erfasst_von_mitglied, storniert_am, storniert_von_mitglied, storno_grund';
const DATUM = /^\d{4}-\d{2}-\d{2}$/;
// eslint-disable-next-line no-control-regex
const STEUERZEICHEN = /[\u0000-\u001f\u007f]/;

/**
 * Alle Spender und alle Spenden (neueste zuerst); null bei Fehler oder unvollständig geladen.
 * @param {Abfrage} client
 * @returns {Promise<{ spender: Spender[], spenden: Spende[] } | null>}
 */
export async function ladeSpenden(client) {
  const [a, b] = await Promise.all([
    client.from('spender').select(SPENDER, { count: 'exact' }).order('angelegt_am'),
    client.from('spenden').select(SPENDE, { count: 'exact' }).order('datum', { ascending: false }),
  ]);
  const fehler = a.error ?? b.error;
  if (fehler) { console.warn('Spenden nicht geladen', fehler.code); return null; }
  if ([a, b].some(x => (x.count ?? 0) > (x.data ?? []).length)) { console.warn('Spenden unvollständig geladen'); return null; }
  return { spender: a.data ?? [], spenden: (b.data ?? []).map((/** @type {Spende} */ s) => ({ ...s, betrag: Number(s.betrag) })) };
}

/**
 * Mitglieder (eingetreten) mit Name und Anschrift – für die Auswahl beim Spender und Name/Anschrift verknüpfter Spender;
 * null bei Fehler.
 * @param {Abfrage} client
 * @returns {Promise<{ id: string, art: string, vorname: string | null, nachname: string | null, organisation: string | null,
 *   strasse: string | null, plz: string | null, ort: string | null }[] | null>}
 */
export async function ladeMitgliederKurz(client) {
  const { data, error } = await client.from('mitglieder').select('id, art, vorname, nachname, organisation, strasse, plz, ort')
    .not('eingetreten_am', 'is', null).order('nachname');
  if (error) { console.warn('Mitglieder nicht geladen', error.code); return null; }
  return data ?? [];
}

/** Freitext prüfen @param {string} wert @param {number} max @param {boolean} pflicht @returns {'fehlt' | 'lang' | 'format' | undefined} */
function freitext(wert, max, pflicht) {
  const t = wert.trim();
  if (!t) return pflicht ? 'fehlt' : undefined;
  if (t.length > max) return 'lang';
  return STEUERZEICHEN.test(t) ? 'format' : undefined;
}

/**
 * Spender prüfen wie die Datenbank: Mitglied gewählt, oder Person mit Vor- und Nachname bzw. Organisation; Anschrift
 * ganz oder gar nicht.
 * @param {SpenderFormular} f
 * @returns {Partial<Record<'mitglied' | 'vorname' | 'nachname' | 'organisation' | 'strasse' | 'plz' | 'ort' | 'hinweis', string>>}
 */
export function pruefeSpender(f) {
  /** @type {Partial<Record<'mitglied' | 'vorname' | 'nachname' | 'organisation' | 'strasse' | 'plz' | 'ort' | 'hinweis', string>>} */
  const e = {};
  const setze = (/** @type {keyof typeof e} */ k, /** @type {string | undefined} */ v) => { if (v) e[k] = v; };
  if (f.von === 'mitglied') {
    if (!f.mitglied) e.mitglied = 'fehlt';
  } else {
    if (f.von === 'natuerlich') { setze('vorname', freitext(f.vorname, 60, true)); setze('nachname', freitext(f.nachname, 60, true)); }
    else setze('organisation', freitext(f.organisation, 100, true));
    const teile = [f.strasse, f.plz, f.ort].filter(x => x.trim()).length;
    if (teile > 0) {
      setze('strasse', freitext(f.strasse, 100, true));
      if (!/^[0-9A-Za-z -]{3,10}$/.test(f.plz.trim())) e.plz = f.plz.trim() ? 'format' : 'fehlt';
      setze('ort', freitext(f.ort, 60, true));
    }
  }
  setze('hinweis', freitext(f.hinweis, 200, false));
  return e;
}

/**
 * Sachspende prüfen wie die Datenbank: Spender, Datum (nicht in der Zukunft), Gegenstand (≤ 200), Wert > 0,
 * Wertermittlung, Herkunft, Nachweis (≤ 300).
 * @param {SachFormular} f
 * @param {string} heute
 * @returns {Partial<Record<'spender' | 'datum' | 'gegenstand' | 'wert' | 'wertermittlung' | 'herkunft' | 'nachweis', string>>}
 */
export function pruefeSachspende(f, heute) {
  /** @type {Partial<Record<'spender' | 'datum' | 'gegenstand' | 'wert' | 'wertermittlung' | 'herkunft' | 'nachweis', string>>} */
  const e = {};
  if (!f.spender) e.spender = 'fehlt';
  if (!DATUM.test(f.datum)) e.datum = f.datum ? 'format' : 'fehlt';
  else if (f.datum > heute) e.datum = 'zukunft';
  const g = freitext(f.gegenstand, 200, true);
  if (g) e.gegenstand = g;
  const cent = centAus(f.wert);
  if (!f.wert.trim()) e.wert = 'fehlt'; else if (cent === null || cent <= 0) e.wert = 'format';
  if (!f.wertermittlung) e.wertermittlung = 'fehlt';
  if (!f.herkunft) e.herkunft = 'fehlt';
  const n = freitext(f.nachweis, 300, true);
  if (n) e.nachweis = n;
  return e;
}

/**
 * Funktion aufrufen; Ergebnis die neue ID, true oder ein Fehler.
 * @param {Abfrage} client @param {string} name @param {object} args
 * @returns {Promise<{ id: string } | Fehler>}
 */
async function aufruf(client, name, args) {
  if (!client.rpc) return { fehler: 'fehler' };
  const { data, error } = await client.rpc(name, args);
  if (error) return /** @type {Fehler} */ (ergebnis(error));
  return { id: /** @type {string} */ (data ?? '') };
}

/** Leerer Text → null @param {string} t */
const oderNull = t => t.trim() || null;

/**
 * Spender anlegen (geprüft).
 * @param {Abfrage} client @param {SpenderFormular} f
 */
export const spenderAnlegen = (client, f) => aufruf(client, 'spender_anlegen', f.von === 'mitglied'
  ? { mitglied: f.mitglied, hinweis: oderNull(f.hinweis) }
  : { art: f.von, vorname: f.von === 'natuerlich' ? oderNull(f.vorname) : null, nachname: f.von === 'natuerlich' ? oderNull(f.nachname) : null,
      organisation: f.von === 'juristisch' ? oderNull(f.organisation) : null, strasse: oderNull(f.strasse), plz: oderNull(f.plz), ort: oderNull(f.ort),
      hinweis: oderNull(f.hinweis) });

/**
 * Spender ändern (geprüft; beim Mitglied nur der Hinweis).
 * @param {Abfrage} client @param {string} spender @param {SpenderFormular} f
 */
export const spenderAendern = (client, spender, f) => aufruf(client, 'spender_aendern', {
  spender, vorname: oderNull(f.vorname), nachname: oderNull(f.nachname), organisation: oderNull(f.organisation),
  strasse: oderNull(f.strasse), plz: oderNull(f.plz), ort: oderNull(f.ort), hinweis: oderNull(f.hinweis),
});

/** Spender ohne Spenden löschen @param {Abfrage} client @param {string} spender */
export const spenderLoeschen = (client, spender) => aufruf(client, 'spender_loeschen', { spender });

/**
 * Geldspende aus einer Einnahme (Spender leer = anonym).
 * @param {Abfrage} client
 * @param {{ buchung: string, spender: string | null, betrag: number, verzicht: boolean }} g betrag in Cent
 */
export const geldspende = (client, g) => aufruf(client, 'spende_erfassen', {
  art: 'geld', spender: g.spender, buchung: g.buchung, betrag: g.betrag, verzicht_bestaetigung: !!g.spender && g.verzicht,
});

/**
 * Sachspende (geprüft), optional mit hochgeladener Datei.
 * @param {Abfrage} client @param {SachFormular} f @param {string | null} [pfad]
 */
export const sachspende = (client, f, pfad = null) => aufruf(client, 'spende_erfassen', {
  art: 'sach', spender: f.spender, betrag: centAus(f.wert) ?? 0, datum: f.datum, gegenstand: f.gegenstand.trim(), wertermittlung: f.wertermittlung,
  herkunft: f.herkunft, nachweis: f.nachweis.trim(), nachweis_pfad: pfad, verzicht_bestaetigung: f.verzicht,
});

/** Spende stornieren (mit Grund) @param {Abfrage} client @param {string} spende @param {string} grund */
export const spendeStornieren = (client, spende, grund) => aufruf(client, 'spende_stornieren', { spende, grund: grund.trim() });
