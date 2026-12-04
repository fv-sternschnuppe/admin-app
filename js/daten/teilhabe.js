/*
 * Teilhabe-Fonds (F3a, ADR 0028): Kostenübernahmen und Rahmen laden, Ausgaben der Kategorie Teilhabe zum Zuordnen,
 * Buchungen mit Bestätigung der Kita-Leitung, Formulare prüfen; zusagen, ändern, zurückziehen, Rahmen eintragen bzw.
 * löschen (Vorstand), als bezahlt eintragen und lösen (Kassenwart). Keine Namen – es gibt kein Feld dafür.
 * Ohne DOM, getestet. Die Datenbank prüft dasselbe und die Rechte.
 * Satzung: § 2 Abs. 3
 */
import { beschlussHindernis } from '../regeln/foerderung.js';
import { ARTEN } from '../regeln/teilhabe.js';
import { centAus, ergebnis } from './beitraege.js';

/**
 * @typedef {import('../regeln/teilhabe.js').TeilhabeStand} TeilhabeStand
 * @typedef {import('../regeln/teilhabe.js').TeilhabeArt} TeilhabeArt
 * @typedef {{ id: string, datum: string, art: TeilhabeArt, anlass: string, kinder: number, betrag: number, umfang: 'ganz' | 'teilweise',
 *   angefragt_am: string | null, stand: TeilhabeStand, zugesagt_am: string, zugesagt_von_mitglied: string, buchung_id: string | null,
 *   bezahlt_am: string | null, bezahlt_von_mitglied: string | null, loesung_grund: string | null, zurueckgezogen_am: string | null,
 *   zurueckgezogen_von_mitglied: string | null, grund: string | null }} Kostenuebernahme
 * @typedef {{ id: string, jahr: number, betrag: number, beschluss_am: string, verfahren: 'sitzung' | 'umlauf', ja_stimmen: number,
 *   nein_stimmen: number, enthaltungen: number, stichentscheid: boolean, fundstelle: string | null, erfasst_am: string,
 *   erfasst_von_mitglied: string }} Rahmenbeschluss
 * @typedef {{ id: string, nummer: string, datum: string, betrag: number, gegenpartei: string | null, text: string, offen: number }} TeilhabeAusgabe
 * @typedef {{ datum: string, art: TeilhabeArt, anlass: string, kinder: string, betrag: string, umfang: 'ganz' | 'teilweise', angefragt: string }} ZusageFormular
 * @typedef {{ jahr: string, datum: string, verfahren: 'sitzung' | 'umlauf', ja: string, nein: string, enthaltungen: string,
 *   stichentscheid: boolean, betrag: string, fundstelle: string }} RahmenFormular
 * @typedef {{ from: (tabelle: string) => any, rpc?: (name: string, args: object) => any }} Abfrage
 * @typedef {{ fehler: 'recht' | 'pruefung' | 'doppelt' | 'fehler' }} Fehler
 */

const SPALTEN = 'id, datum, art, anlass, kinder, betrag, umfang, angefragt_am, stand, zugesagt_am, zugesagt_von_mitglied, buchung_id, bezahlt_am, bezahlt_von_mitglied, loesung_grund, zurueckgezogen_am, zurueckgezogen_von_mitglied, grund';
const RAHMEN = 'id, jahr, betrag, beschluss_am, verfahren, ja_stimmen, nein_stimmen, enthaltungen, stichentscheid, fundstelle, erfasst_am, erfasst_von_mitglied';
const DATUM = /^\d{4}-\d{2}-\d{2}$/;
// eslint-disable-next-line no-control-regex
const STEUERZEICHEN = /[\u0000-\u001f\u007f]/;

/**
 * Kostenübernahmen (neueste Angebote zuerst), alle Beschlüsse zum Rahmen (Cent als Zahl) und die Ämter (Vorstand am Tag
 * eines Beschlusses).
 * @param {Abfrage} client
 * @returns {Promise<{ liste: Kostenuebernahme[], rahmen: Rahmenbeschluss[], aemter: { mitglied_id: string, von: string, bis: string | null }[] } | null>}
 */
export async function ladeTeilhabe(client) {
  const [k, r, a] = await Promise.all([
    client.from('kostenuebernahmen').select(SPALTEN).order('datum', { ascending: false }).order('zugesagt_am', { ascending: false }),
    client.from('teilhabe_rahmen').select(RAHMEN).order('beschluss_am'),
    client.from('aemter').select('mitglied_id, von, bis'),
  ]);
  const fehler = k.error ?? r.error ?? a.error;
  if (fehler) { console.warn('Teilhabe nicht geladen', fehler.code); return null; }
  return {
    liste: (k.data ?? []).map((/** @type {Kostenuebernahme} */ x) => ({ ...x, betrag: Number(x.betrag), kinder: Number(x.kinder) })),
    rahmen: (r.data ?? []).map((/** @type {Rahmenbeschluss} */ x) => ({ ...x, jahr: Number(x.jahr), betrag: Number(x.betrag) })),
    aemter: a.data ?? [],
  };
}

/**
 * Ausgaben der Kategorie „Teilhabe (§ 2 Abs. 3)“, nicht storniert, mit noch keiner Kostenübernahme zugeordnetem Teil
 * (eine Sammelüberweisung deckt mehrere, F64).
 * @param {Abfrage} client
 * @returns {Promise<TeilhabeAusgabe[] | null>}
 */
export async function ladeTeilhabeAusgaben(client) {
  const kat = await client.from('kategorien').select('id').eq('schluessel', 'teilhabe').maybeSingle();
  if (kat.error || !kat.data) { if (kat.error) console.warn('Kategorie nicht geladen', kat.error.code); return null; }
  const [b, s, k] = await Promise.all([
    client.from('buchungen').select('id, nummer, datum, betrag, gegenpartei, text').eq('art', 'ausgabe').eq('kategorie_id', kat.data.id)
      .order('datum', { ascending: false }),
    client.from('buchungen').select('storno_von').eq('art', 'storno'),
    client.from('kostenuebernahmen').select('buchung_id, betrag').eq('stand', 'bezahlt'),
  ]);
  const fehler = b.error ?? s.error ?? k.error;
  if (fehler) { console.warn('Ausgaben nicht geladen', fehler.code); return null; }
  const storniert = new Set((s.data ?? []).map((/** @type {{ storno_von: string }} */ x) => x.storno_von));
  /** @type {Map<string, number>} */
  const zu = new Map();
  for (const x of /** @type {{ buchung_id: string, betrag: number }[]} */ (k.data ?? [])) zu.set(x.buchung_id, (zu.get(x.buchung_id) ?? 0) + Number(x.betrag));
  return (/** @type {Omit<TeilhabeAusgabe, 'offen'>[]} */ (b.data ?? []))
    .filter(x => !storniert.has(x.id))
    .map(x => ({ ...x, betrag: Number(x.betrag), offen: -Number(x.betrag) - (zu.get(x.id) ?? 0) }))
    .filter(x => x.offen > 0);
}

/**
 * Buchungen mit Beleg der Art „Bestätigung der Kita-Leitung“ (nicht zurückgezogen) – für „Bestätigung fehlt“ (F63).
 * @param {Abfrage} client
 * @returns {Promise<Set<string> | null>}
 */
export async function ladeKitaBestaetigt(client) {
  const { data, error } = await client.from('belege').select('buchung_id').eq('art', 'bestaetigung_kita').is('rueckzug_freigegeben_am', null);
  if (error) { console.warn('Belege nicht geladen', error.code); return null; }
  return new Set((data ?? []).map((/** @type {{ buchung_id: string }} */ b) => b.buchung_id));
}

/** Datum plus Tage (YYYY-MM-DD, ohne Zeitzone) @param {string} datum @param {number} tage */
const plusTage = (datum, tage) => new Date(Date.parse(`${datum}T00:00:00Z`) + tage * 864e5).toISOString().slice(0, 10);

/**
 * Nummer und Gegenpartei der Ausgaben, die Kostenübernahmen bezahlen (für Liste und Ansicht).
 * @param {Abfrage} client
 * @param {string[]} ids
 * @returns {Promise<Map<string, { nummer: string, gegenpartei: string | null }>>}
 */
export async function ladeAusgabenKurz(client, ids) {
  if (ids.length === 0) return new Map();
  const { data, error } = await client.from('buchungen').select('id, nummer, gegenpartei').in('id', ids);
  if (error) { console.warn('Ausgaben nicht geladen', error.code); return new Map(); }
  return new Map((/** @type {{ id: string, nummer: string, gegenpartei: string | null }[]} */ (data ?? [])).map(x => [x.id, { nummer: x.nummer, gegenpartei: x.gegenpartei }]));
}

/** Ganze Zahl 0–99 aus der Eingabe @param {string} t */
const zahl = t => (/^\d{1,2}$/.test(t.trim()) ? Number(t.trim()) : null);

/**
 * Zusage prüfen wie die Datenbank: Datum, Art, Anlass 1–80 ohne Steuerzeichen, 1–99 Kinder, Betrag > 0, Anfrage der Kita
 * nicht in der Zukunft und höchstens ein Jahr (366 Tage) nach dem Angebot. Namen kann die App nicht erkennen – die Oberfläche weist darauf hin (Konzept 3.5).
 * Satzung: § 2 Abs. 3
 * @param {ZusageFormular} f
 * @param {{ heute: string }} k
 * @returns {Partial<Record<'datum' | 'art' | 'anlass' | 'kinder' | 'betrag' | 'angefragt', string>>}
 */
export function pruefeZusage(f, k) {
  /** @type {Partial<Record<'datum' | 'art' | 'anlass' | 'kinder' | 'betrag' | 'angefragt', string>>} */
  const fehler = {};
  if (!f.datum) fehler.datum = 'fehlt';
  else if (!DATUM.test(f.datum)) fehler.datum = 'format';
  if (!ARTEN.includes(f.art)) fehler.art = 'fehlt';
  const a = f.anlass.trim();
  if (!a) fehler.anlass = 'fehlt';
  else if (a.length > 80) fehler.anlass = 'lang';
  else if (STEUERZEICHEN.test(a)) fehler.anlass = 'format';
  const kinder = zahl(f.kinder);
  if (!f.kinder.trim()) fehler.kinder = 'fehlt';
  else if (kinder === null || kinder < 1) fehler.kinder = 'format';
  const cent = centAus(f.betrag);
  if (!f.betrag.trim()) fehler.betrag = 'fehlt';
  else if (cent === null || cent <= 0) fehler.betrag = 'format';
  if (f.angefragt) {
    if (!DATUM.test(f.angefragt)) fehler.angefragt = 'format';
    else if (f.angefragt > k.heute) fehler.angefragt = 'zukunft';
    else if (DATUM.test(f.datum) && f.angefragt > plusTage(f.datum, 366)) fehler.angefragt = 'spaet';
  }
  return fehler;
}

/**
 * Beschluss zum Rahmen prüfen wie die Datenbank: Betrag > 0, Beschluss nicht in der Zukunft, für das Jahr selbst oder
 * das Folgejahr; Stimmen ergeben einen Beschluss (Sitzung: Mehrheit; Umlauf: alle), Fundstelle bis 200.
 * Satzung: § 7 Abs. 5, § 7 Abs. 7
 * @param {RahmenFormular} f
 * @param {{ heute: string, vorstand: number }} k vorstand: am Tag des Beschlusses
 * @returns {Partial<Record<'jahr' | 'datum' | 'stimmen' | 'betrag' | 'fundstelle', string>>}
 */
export function pruefeRahmen(f, k) {
  /** @type {Partial<Record<'jahr' | 'datum' | 'stimmen' | 'betrag' | 'fundstelle', string>>} */
  const fehler = {};
  if (!f.datum) fehler.datum = 'fehlt';
  else if (!DATUM.test(f.datum)) fehler.datum = 'format';
  else if (f.datum > k.heute) fehler.datum = 'zukunft';
  const jahr = Number(f.jahr);
  if (!/^\d{4}$/.test(f.jahr)) fehler.jahr = 'fehlt';
  else if (!fehler.datum && (jahr < Number(f.datum.slice(0, 4)) || jahr > Number(f.datum.slice(0, 4)) + 1)) fehler.jahr = 'jahr';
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

/** Grund (1–200) prüfen; Fehler oder null @param {string} g */
export function pruefeGrund(g) {
  const x = g.trim();
  if (!x) return 'fehlt';
  if (x.length > 200) return 'lang';
  return STEUERZEICHEN.test(x) ? 'format' : null;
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
 * Zusagen (id null) oder ändern (Vorstand, F61)
 * @param {Abfrage} client @param {string | null} id @param {ZusageFormular} f geprüft
 */
export const speichern = (client, id, f) => aufruf(client, 'teilhabe_speichern', {
  kostenuebernahme: id, datum: f.datum, art: f.art, anlass: f.anlass.trim(), kinder: zahl(f.kinder), betrag: centAus(f.betrag),
  umfang: f.umfang, angefragt_am: f.angefragt || null,
});

/** Zurückziehen (Vorstand, mit Grund) @param {Abfrage} client @param {string} id @param {string} grund */
export const zurueckziehen = (client, id, grund) => aufruf(client, 'teilhabe_zurueckziehen', { kostenuebernahme: id, grund: grund.trim() });

/** Als bezahlt eintragen (Kassenwart) @param {Abfrage} client @param {string} id @param {string} buchung */
export const bezahlt = (client, id, buchung) => aufruf(client, 'teilhabe_bezahlt', { kostenuebernahme: id, buchung });

/** Zahlung lösen (Kassenwart, mit Grund) @param {Abfrage} client @param {string} id @param {string} grund */
export const loesen = (client, id, grund) => aufruf(client, 'teilhabe_loesen', { kostenuebernahme: id, grund: grund.trim() });

/** Rahmen eintragen bzw. erhöhen (Vorstand, F62) @param {Abfrage} client @param {RahmenFormular} f geprüft */
export function rahmenEintragen(client, f) {
  const umlauf = f.verfahren === 'umlauf';
  return aufruf(client, 'teilhabe_rahmen_eintragen', {
    jahr: Number(f.jahr), betrag: centAus(f.betrag), beschluss_am: f.datum, verfahren: f.verfahren, ja_stimmen: zahl(f.ja),
    nein_stimmen: umlauf ? 0 : zahl(f.nein || '0'), enthaltungen: umlauf ? 0 : zahl(f.enthaltungen || '0'),
    stichentscheid: !umlauf && f.stichentscheid, fundstelle: f.fundstelle.trim() || null,
  });
}

/** Beschluss zum Rahmen löschen (Fehleingabe) @param {Abfrage} client @param {string} rahmen */
export const rahmenLoeschen = (client, rahmen) => aufruf(client, 'teilhabe_rahmen_loeschen', { rahmen });
