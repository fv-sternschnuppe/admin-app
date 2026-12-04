/*
 * Belege (K2a, ADR 0019): Datei prüfen (Typ an den ersten Bytes, Größe), Zielgröße für das Neukodieren von Bildern,
 * Pfad ohne Originaldateinamen, Prüfsumme; hochladen, herunterladen (immer mit festem Typ), entfernen; Belege laden,
 * nachreichen, zurückziehen (Antrag, Freigabe). Ohne DOM (das Neukodieren im Browser folgt mit der Oberfläche, K2b),
 * getestet. Die Datenbank und der Speicher prüfen dasselbe und die Rechte.
 */
import { ergebnis } from './beitraege.js';

/**
 * @typedef {import('./beitraege.js').Ergebnis} Ergebnis
 * @typedef {'image/jpeg' | 'application/pdf'} BelegTyp
 * @typedef {{ id: string, buchung_id: string, pfad: string, typ: BelegTyp, groesse: number, sha256: string, art: 'beleg' | 'eigenbeleg' | 'verwendungsbestaetigung' | 'bestaetigung_kita',
 *   hochgeladen_am: string, hochgeladen_von_mitglied: string | null, rueckzug_grund: string | null, rueckzug_beantragt_am: string | null,
 *   rueckzug_beantragt_von: string | null, rueckzug_freigegeben_am: string | null, rueckzug_freigegeben_von: string | null }} Beleg
 * @typedef {{ from: (tabelle: string) => any, rpc?: (name: string, args: object) => any,
 *   storage?: { from: (bucket: string) => any } }} Abfrage
 */

/** Höchstgröße einer Datei im Bucket (wie storage.buckets.file_size_limit) */
export const BELEG_MAX = 5 * 1024 * 1024;
/** Längste Seite eines neu kodierten Bildes in Pixeln */
export const BILD_MAX_SEITE = 2000;
/** JPEG-Qualität beim Neukodieren */
export const BILD_QUALITAET = 0.8;
/** Bucket im Speicher */
const BUCKET = 'belege';
/** Pfad wie in der Datenbank: [auslagen/]<Jahr>/<uuid>.jpg|pdf (auslagen/: Belege zu Anträgen auf Auslagenersatz, K4a) */
export const PFAD_MUSTER = /^(auslagen\/|spenden\/)?[0-9]{4}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|pdf)$/;
const SPALTEN = 'id, buchung_id, pfad, typ, groesse, sha256, art, hochgeladen_am, hochgeladen_von_mitglied, rueckzug_grund, rueckzug_beantragt_am, rueckzug_beantragt_von, rueckzug_freigegeben_am, rueckzug_freigegeben_von';

/**
 * Art einer Datei an ihren ersten Bytes (nicht am angegebenen Typ): JPEG, PNG, WebP, GIF, HEIC (als Bild, wird neu
 * kodiert) oder PDF; sonst null.
 * @param {Uint8Array} b erste Bytes (mindestens 12)
 * @returns {'jpeg' | 'png' | 'webp' | 'gif' | 'heic' | 'pdf' | null}
 */
export function dateiArt(b) {
  const text = (/** @type {number} */ von, /** @type {number} */ bis) => String.fromCharCode(...b.slice(von, bis));
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpeg';
  if (b[0] === 0x89 && text(1, 4) === 'PNG') return 'png';
  if (text(0, 4) === 'RIFF' && text(8, 12) === 'WEBP') return 'webp';
  if (text(0, 4) === 'GIF8') return 'gif';
  if (text(4, 8) === 'ftyp' && /^(heic|heix|mif1|heif)$/.test(text(8, 12))) return 'heic';
  if (text(0, 5) === '%PDF-') return 'pdf';
  return null;
}

/**
 * Datei vor dem Hochladen prüfen: PDF bis 5 MB unverändert; Bilder werden immer neu als JPEG kodiert (Größe danach
 * prüfen); alles andere abgelehnt.
 * @param {{ art: ReturnType<typeof dateiArt>, groesse: number }} d
 * @returns {{ ok: true, neuKodieren: boolean, typ: BelegTyp } | { ok: false, fehler: 'typ' | 'gross' | 'leer' }}
 */
export function pruefeDatei(d) {
  if (d.groesse <= 0) return { ok: false, fehler: 'leer' };
  if (d.art === 'pdf') return d.groesse > BELEG_MAX ? { ok: false, fehler: 'gross' } : { ok: true, neuKodieren: false, typ: 'application/pdf' };
  if (d.art === null) return { ok: false, fehler: 'typ' };
  return { ok: true, neuKodieren: true, typ: 'image/jpeg' };
}

/**
 * Zielgröße eines Bildes: längste Seite höchstens BILD_MAX_SEITE, Seitenverhältnis bleibt, nie vergrößern.
 * @param {number} breite
 * @param {number} hoehe
 * @param {number} [max]
 */
export function zielGroesse(breite, hoehe, max = BILD_MAX_SEITE) {
  const faktor = Math.min(1, max / Math.max(breite, hoehe));
  return { breite: Math.max(1, Math.round(breite * faktor)), hoehe: Math.max(1, Math.round(hoehe * faktor)) };
}

/**
 * Pfad im Bucket: Geschäftsjahr und eine zufällige UUID – kein Originaldateiname.
 * @param {number} jahr
 * @param {string} uuid aus crypto.randomUUID()
 * @param {BelegTyp} typ
 * @param {'' | 'auslagen/' | 'spenden/'} [praefix] auslagen/ für Belege zu Anträgen auf Auslagenersatz, spenden/ für Nachweise von Sachspenden
 */
export function belegPfad(jahr, uuid, typ, praefix = '') {
  const pfad = `${praefix}${jahr}/${uuid.toLowerCase()}.${typ === 'application/pdf' ? 'pdf' : 'jpg'}`;
  if (!PFAD_MUSTER.test(pfad)) throw new Error('Ungültiger Pfad für einen Beleg');
  return pfad;
}

/**
 * SHA-256 als Hex (Web Crypto).
 * @param {ArrayBuffer} daten
 */
export async function pruefsumme(daten) {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', daten));
  return [...hash].map(x => x.toString(16).padStart(2, '0')).join('');
}

/** Speicher des Clients @param {Abfrage} client */
const speicher = client => client.storage?.from(BUCKET) ?? null;

/**
 * Datei hochladen (nie überschreiben).
 * @param {Abfrage} client
 * @param {string} pfad
 * @param {Blob} datei
 * @param {BelegTyp} typ
 * @returns {Promise<Ergebnis>}
 */
export async function hochladen(client, pfad, datei, typ) {
  const s = speicher(client);
  if (!s || !PFAD_MUSTER.test(pfad)) return { fehler: 'fehler' };
  const { error } = await s.upload(pfad, datei, { contentType: typ, upsert: false });
  if (error) { console.warn('Beleg nicht hochgeladen', error.statusCode ?? error.name); return { fehler: String(error.statusCode) === '403' ? 'recht' : 'fehler' }; }
  return true;
}

/**
 * Datei herunterladen – als Blob mit festem Typ aus der Tabelle (nie dem Typ der Antwort), damit eine `blob:`-URL nie
 * als HTML läuft.
 * @param {Abfrage} client
 * @param {string} pfad
 * @param {BelegTyp} typ
 * @returns {Promise<Blob | null>}
 */
export async function herunterladen(client, pfad, typ) {
  const s = speicher(client);
  if (!s || (typ !== 'image/jpeg' && typ !== 'application/pdf')) return null;
  const { data, error } = await s.download(pfad);
  if (error || !data) { console.warn('Beleg nicht geladen', error?.statusCode ?? error?.name); return null; }
  return new Blob([await data.arrayBuffer()], { type: typ });
}

/**
 * Datei entfernen (abgebrochener Upload bzw. nach freigegebenem Zurückziehen).
 * @param {Abfrage} client
 * @param {string} pfad
 * @returns {Promise<Ergebnis>}
 */
export async function entfernen(client, pfad) {
  const s = speicher(client);
  if (!s) return { fehler: 'fehler' };
  const { data, error } = await s.remove([pfad]);
  if (error) { console.warn('Beleg nicht entfernt', error.statusCode ?? error.name); return { fehler: 'fehler' }; }
  return Array.isArray(data) && data.length === 1 ? true : { fehler: 'recht' };
}

/**
 * Liegt die Datei noch im Speicher? (Nach freigegebenem Zurückziehen, falls das Löschen gescheitert ist.)
 * @param {Abfrage} client
 * @param {string} pfad
 * @returns {Promise<boolean | null>} null bei Fehler
 */
export async function dateiVorhanden(client, pfad) {
  const s = speicher(client);
  if (!s || !PFAD_MUSTER.test(pfad)) return null;
  const ordner = pfad.slice(0, pfad.lastIndexOf('/'));
  const name = pfad.slice(pfad.lastIndexOf('/') + 1);
  const { data, error } = await s.list(ordner, { search: name, limit: 1 });
  if (error) { console.warn('Speicher nicht geprüft', error.statusCode ?? error.name); return null; }
  return Array.isArray(data) && data.some(x => x?.name === name);
}

/**
 * Belege zu Buchungen.
 * @param {Abfrage} client
 * @param {string[]} buchungIds
 * @returns {Promise<Map<string, Beleg[]> | null>}
 */
export async function ladeBelege(client, buchungIds) {
  if (buchungIds.length === 0) return new Map();
  const { data, error } = await client.from('belege').select(SPALTEN).in('buchung_id', buchungIds).order('hochgeladen_am');
  if (error) { console.warn('Belege nicht geladen', error.code); return null; }
  /** @type {Map<string, Beleg[]>} */
  const je = new Map();
  for (const b of /** @type {Beleg[]} */ (data ?? [])) je.set(b.buchung_id, [...(je.get(b.buchung_id) ?? []), b]);
  return je;
}

/**
 * Aufruf einer Funktion.
 * @param {Abfrage} client @param {string} name @param {object} args
 * @returns {Promise<{ wert: any } | { fehler: 'recht' | 'pruefung' | 'doppelt' | 'fehler' }>}
 */
async function aufruf(client, name, args) {
  if (!client.rpc) return { fehler: 'fehler' };
  const { data, error } = await client.rpc(name, args);
  if (error) return /** @type {{ fehler: 'recht' | 'pruefung' | 'doppelt' | 'fehler' }} */ (ergebnis(error));
  return { wert: data };
}

/**
 * Beleg an eine Buchung hängen (nachreichen).
 * @param {Abfrage} client
 * @param {string} buchung
 * @param {{ pfad: string, sha256: string, art: 'beleg' | 'eigenbeleg' | 'verwendungsbestaetigung' | 'bestaetigung_kita' }} b
 */
export const belegAnhaengen = (client, buchung, b) => aufruf(client, 'beleg_anhaengen', { buchung, pfad: b.pfad, sha256: b.sha256, art: b.art });

/** Zurückziehen beantragen (Kassenwart) @param {Abfrage} client @param {string} beleg @param {string} grund */
export const rueckzugBeantragen = (client, beleg, grund) => aufruf(client, 'beleg_rueckzug_beantragen', { beleg, grund: grund.trim() });

/** Antrag zurücknehmen (Kassenwart) @param {Abfrage} client @param {string} beleg */
export const rueckzugZuruecknehmen = (client, beleg) => aufruf(client, 'beleg_rueckzug_zuruecknehmen', { beleg });

/**
 * Zurückziehen freigeben (Vorsitz, Stellvertretung) und die Datei danach entfernen.
 * @param {Abfrage} client
 * @param {string} beleg
 * @returns {Promise<true | { fehler: 'recht' | 'pruefung' | 'doppelt' | 'fehler' | 'datei' }>} datei: freigegeben, aber Datei noch da
 */
export async function rueckzugFreigeben(client, beleg) {
  const e = await aufruf(client, 'beleg_rueckzug_freigeben', { beleg });
  if ('fehler' in e) return e;
  return (await entfernen(client, /** @type {string} */ (e.wert))) === true ? true : { fehler: 'datei' };
}
