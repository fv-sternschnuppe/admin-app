/*
 * Kasse (K1a, ADR 0018): Konten, Kategorien, Kontostände und Buchungen eines Geschäftsjahres laden; Eingaben prüfen;
 * buchen, umbuchen, stornieren (nur Kassenwart, über Funktionen der Datenbank); Konten und Kategorien pflegen. Ohne
 * DOM, getestet. Die Datenbank prüft dasselbe und die Rechte.
 */
import { kategoriePasst } from '../regeln/kasse.js';
import { centAus, ergebnis } from './beitraege.js';

/**
 * @typedef {import('./beitraege.js').Ergebnis} Ergebnis
 * @typedef {import('../regeln/kasse.js').Bereich} Bereich
 * @typedef {{ id: string, art: 'giro' | 'bar', bezeichnung: string, anfangsbestand: number, stichtag: string, hinweis: string | null,
 *   eingerichtet_am: string | null }} Konto
 * @typedef {{ id: string, name: string, bereich: Bereich, richtung: 'einnahme' | 'ausgabe' | 'beide', schluessel: string | null, aktiv: boolean }} Kategorie
 * @typedef {{ id: string, nummer: string, jahr: number, datum: string, konto_id: string, betrag: number,
 *   art: 'einnahme' | 'ausgabe' | 'umbuchung' | 'storno', kategorie_id: string | null, gegenpartei: string | null, text: string,
 *   mitglied_id: string | null, zahlung_id: string | null, lauf_id: string | null, lastschrift_id: string | null,
 *   umbuchung_id: string | null, storno_von: string | null, storno_grund: string | null, erfasst_am: string,
 *   erfasst_von_mitglied: string | null }} Buchung
 * @typedef {{ from: (tabelle: string) => any, rpc?: (name: string, args: object) => any }} Abfrage
 * @typedef {{ einnahme: boolean, datum: string, konto: string, betrag: string, kategorie: string, gegenpartei: string, text: string }} BuchungFormular
 */

const SPALTEN = 'id, nummer, jahr, datum, konto_id, betrag, art, kategorie_id, gegenpartei, text, mitglied_id, zahlung_id, lauf_id, lastschrift_id, umbuchung_id, storno_von, storno_grund, erfasst_am, erfasst_von_mitglied';
const DATUM = /^\d{4}-\d{2}-\d{2}$/;
// eslint-disable-next-line no-control-regex
const STEUERZEICHEN = /[\u0000-\u001f\u007f]/;

/**
 * Konten, Kategorien, Kontostände (heute), die Buchungen eines Geschäftsjahres, die Stornos aus späteren Jahren
 * (damit eine später stornierte Buchung als storniert gilt) und die Belege der Buchungen (für „Beleg fehlt“, K2b).
 * @param {Abfrage} client
 * @param {number} jahr
 * @returns {Promise<{ konten: Konto[], kategorien: Kategorie[], staende: Map<string, number>, buchungen: Buchung[], spaetereStornos: Buchung[],
 *   belege: Map<string, { rueckzug_freigegeben_am: string | null }[]> } | null>} null bei Fehler
 */
export async function ladeKasse(client, jahr) {
  const [k, kat, st, b, sp, bl] = await Promise.all([
    client.from('konten').select('id, art, bezeichnung, anfangsbestand, stichtag, hinweis, eingerichtet_am').order('art', { ascending: false }),
    client.from('kategorien').select('id, name, bereich, richtung, schluessel, aktiv').order('name'),
    client.from('kontostaende').select('konto_id, stand'),
    client.from('buchungen').select(SPALTEN, { count: 'exact' }).eq('jahr', jahr).order('datum', { ascending: false }).order('nummer', { ascending: false }),
    client.from('buchungen').select(SPALTEN, { count: 'exact' }).eq('art', 'storno').gt('jahr', jahr),
    client.from('belege').select('buchung_id, rueckzug_freigegeben_am, buchungen!inner(jahr)', { count: 'exact' }).eq('buchungen.jahr', jahr),
  ]);
  const fehler = k.error ?? kat.error ?? st.error ?? b.error ?? sp.error ?? bl.error;
  if (fehler) { console.warn('Kasse nicht geladen', fehler.code); return null; }
  // abgeschnitten (Höchstzahl Zeilen je Abfrage): lieber nicht anzeigen als falsche Summen
  if ([b, sp, bl].some(x => (x.count ?? 0) > (x.data ?? []).length)) { console.warn('Buchungen unvollständig geladen'); return null; }
  /** @type {Map<string, { rueckzug_freigegeben_am: string | null }[]>} */
  const belege = new Map();
  for (const x of /** @type {{ buchung_id: string, rueckzug_freigegeben_am: string | null }[]} */ (bl.data ?? [])) {
    belege.set(x.buchung_id, [...(belege.get(x.buchung_id) ?? []), { rueckzug_freigegeben_am: x.rueckzug_freigegeben_am }]);
  }
  return {
    belege,
    konten: k.data ?? [], kategorien: kat.data ?? [], buchungen: b.data ?? [], spaetereStornos: sp.data ?? [],
    staende: new Map((/** @type {{ konto_id: string, stand: number }[]} */ (st.data ?? [])).map(x => [x.konto_id, Number(x.stand)])),
  };
}

/** Freitext prüfen @param {string} wert @param {number} max @returns {'fehlt' | 'lang' | 'format' | undefined} */
function freitext(wert, max) {
  const t = wert.trim();
  if (!t) return 'fehlt';
  if (t.length > max) return 'lang';
  return STEUERZEICHEN.test(t) ? 'format' : undefined;
}

/**
 * Buchung prüfen wie die Datenbank: Datum (nicht in der Zukunft, nicht vor dem Stichtag), Betrag > 0, Gegenpartei
 * (≤ 70), Text (≤ 140), aktive Kategorie in passender Richtung.
 * Satzung: § 7 Abs. 2
 * @param {BuchungFormular} f
 * @param {{ heute: string, konten: Konto[], kategorien: Kategorie[] }} k
 * @returns {Partial<Record<'datum' | 'konto' | 'betrag' | 'kategorie' | 'gegenpartei' | 'text', string>>}
 */
export function pruefeBuchung(f, k) {
  /** @type {Partial<Record<'datum' | 'konto' | 'betrag' | 'kategorie' | 'gegenpartei' | 'text', string>>} */
  const fehler = {};
  const konto = k.konten.find(x => x.id === f.konto);
  if (!konto) fehler.konto = 'fehlt';
  if (!f.datum) fehler.datum = 'fehlt';
  else if (!DATUM.test(f.datum)) fehler.datum = 'format';
  else if (f.datum > k.heute) fehler.datum = 'zukunft';
  else if (konto && f.datum < konto.stichtag) fehler.datum = 'vorStichtag';
  const cent = centAus(f.betrag);
  if (!f.betrag.trim()) fehler.betrag = 'fehlt';
  else if (cent === null || cent <= 0) fehler.betrag = 'format';
  const kat = k.kategorien.find(x => x.id === f.kategorie);
  if (!kat) fehler.kategorie = 'fehlt';
  else if (!kategoriePasst(kat, f.einnahme)) fehler.kategorie = 'richtung';
  const g = freitext(f.gegenpartei, 70);
  if (g) fehler.gegenpartei = g;
  const t = freitext(f.text, 140);
  if (t) fehler.text = t;
  return fehler;
}

/**
 * Kategorien, die zu Einnahme bzw. Ausgabe passen (aktiv). „Mitgliedsbeiträge“ nur bei Einnahmen – Ausgaben dort
 * entstehen nur als Rücklastschrift (keine Rückzahlung von Beiträgen).
 * Satzung: § 4 Abs. 5
 * @param {Kategorie[]} liste
 * @param {boolean} einnahme
 */
export const passendeKategorien = (liste, einnahme) => liste.filter(k => kategoriePasst(k, einnahme));

/**
 * Aufruf einer Funktion mit uuid als Ergebnis.
 * @param {Abfrage} client @param {string} name @param {object} args
 * @returns {Promise<{ id: string } | { fehler: 'recht' | 'pruefung' | 'doppelt' | 'fehler' }>}
 */
async function aufruf(client, name, args) {
  if (!client.rpc) return { fehler: 'fehler' };
  const { data, error } = await client.rpc(name, args);
  if (error) return /** @type {{ fehler: 'recht' | 'pruefung' | 'doppelt' | 'fehler' }} */ (ergebnis(error));
  return { id: /** @type {string} */ (data) };
}

/**
 * Einnahme bzw. Ausgabe buchen (Vorzeichen aus „einnahme“), mit hochgeladenen Belegen in einer Transaktion.
 * @param {Abfrage} client
 * @param {BuchungFormular} f geprüft
 * @param {{ pfad: string, sha256: string, art: 'beleg' | 'eigenbeleg' | 'verwendungsbestaetigung' | 'bestaetigung_kita' }[]} [belege]
 */
export function buchen(client, f, belege = []) {
  const cent = centAus(f.betrag) ?? 0;
  return aufruf(client, 'buchen', {
    datum: f.datum, konto: f.konto, betrag: f.einnahme ? cent : -cent, kategorie: f.kategorie, gegenpartei: f.gegenpartei.trim(), text: f.text.trim(), belege,
  });
}

/**
 * Umbuchung zwischen den Konten.
 * @param {Abfrage} client
 * @param {{ von: string, nach: string, datum: string, betrag: number, text: string }} u betrag in Cent > 0
 */
export const umbuchen = (client, u) => aufruf(client, 'umbuchen', { von: u.von, nach: u.nach, datum: u.datum, betrag: u.betrag, text: u.text.trim() || null });

/**
 * Buchung stornieren (Gegenbuchung) – zum heutigen Tag oder zu einem Tag zwischen Buchung und heute.
 * @param {Abfrage} client @param {string} buchung @param {string} grund @param {string | null} [datum]
 */
export const stornieren = (client, buchung, grund, datum = null) => aufruf(client, 'buchung_stornieren', { buchung, grund: grund.trim(), datum });

/**
 * Konto ändern (Bezeichnung, Hinweis; Anfangsbestand und Stichtag nur ohne Buchungen).
 * @param {Abfrage} client
 * @param {string} id
 * @param {Partial<Pick<Konto, 'bezeichnung' | 'anfangsbestand' | 'stichtag' | 'hinweis'>>} werte
 * @returns {Promise<Ergebnis>}
 */
export async function kontoSpeichern(client, id, werte) {
  const { data, error } = await client.from('konten').update(werte).eq('id', id).select('id');
  if (error) return ergebnis(error);
  return Array.isArray(data) && data.length === 1 ? true : { fehler: 'recht' };
}

/**
 * Konto einrichten (nur einmal): Anfangsbestand und Stichtag; danach bucht die Datenbank Zahlungen, Läufe und
 * Rücklastschriften ab dem Stichtag nach, und Zahlungen buchen automatisch (K1c).
 * @param {Abfrage} client
 * @param {string} konto
 * @param {{ anfangsbestand: number, stichtag: string }} werte
 * @returns {Promise<Ergebnis>}
 */
export async function kontoEinrichten(client, konto, werte) {
  if (!client.rpc) return { fehler: 'fehler' };
  const { error } = await client.rpc('konto_einrichten', { konto, anfangsbestand: werte.anfangsbestand, stichtag: werte.stichtag });
  return ergebnis(error);
}

/**
 * Kategorie anlegen.
 * @param {Abfrage} client
 * @param {Pick<Kategorie, 'name' | 'bereich' | 'richtung'>} k
 * @returns {Promise<Ergebnis>}
 */
export async function kategorieAnlegen(client, k) {
  const { error } = await client.from('kategorien').insert({ name: k.name.trim(), bereich: k.bereich, richtung: k.richtung });
  return ergebnis(error);
}

/**
 * Kategorie ändern (Name, aktiv; Bereich und Richtung nur ohne Buchungen).
 * @param {Abfrage} client
 * @param {string} id
 * @param {Partial<Pick<Kategorie, 'name' | 'bereich' | 'richtung' | 'aktiv'>>} werte
 * @returns {Promise<Ergebnis>}
 */
export async function kategorieAendern(client, id, werte) {
  const { data, error } = await client.from('kategorien').update(werte.name === undefined ? werte : { ...werte, name: werte.name.trim() }).eq('id', id).select('id');
  if (error) return ergebnis(error);
  return Array.isArray(data) && data.length === 1 ? true : { fehler: 'recht' };
}

/**
 * Kategorie löschen (nur ohne Buchungen; sonst ausblenden).
 * @param {Abfrage} client
 * @param {string} id
 * @returns {Promise<Ergebnis>}
 */
export async function kategorieLoeschen(client, id) {
  const { data, error } = await client.from('kategorien').delete().eq('id', id).select('id');
  if (error) return error.code === '23503' ? { fehler: 'pruefung' } : ergebnis(error);
  return Array.isArray(data) && data.length === 1 ? true : { fehler: 'recht' };
}

/**
 * Eine Buchung mit allem für die Detailansicht: die andere Hälfte einer Umbuchung, Gegenbuchungen (auch zur Hälfte),
 * die stornierte Buchung einer Gegenbuchung, Konten und Kategorien.
 * @param {Abfrage} client
 * @param {string} id
 * @returns {Promise<{ buchung: Buchung, gruppe: Buchung[], konten: Konto[], kategorien: Kategorie[] } | 'unbekannt' | null>}
 *   gruppe: die Buchung, ggf. die andere Hälfte, Gegenbuchungen dazu und das Original einer Gegenbuchung
 */
export async function ladeBuchung(client, id) {
  const [b, k, kat] = await Promise.all([
    client.from('buchungen').select(SPALTEN).eq('id', id).maybeSingle(),
    client.from('konten').select('id, art, bezeichnung, anfangsbestand, stichtag, hinweis, eingerichtet_am'),
    client.from('kategorien').select('id, name, bereich, richtung, schluessel, aktiv'),
  ]);
  const fehler = b.error ?? k.error ?? kat.error;
  if (fehler) { console.warn('Buchung nicht geladen', fehler.code); return null; }
  const buchung = /** @type {Buchung | null} */ (b.data);
  if (!buchung) return 'unbekannt';
  const ids = [buchung.id, ...(buchung.storno_von ? [buchung.storno_von] : [])];
  const [halb, original] = await Promise.all([
    buchung.umbuchung_id ? client.from('buchungen').select(SPALTEN).eq('umbuchung_id', buchung.umbuchung_id) : { data: [], error: null },
    buchung.storno_von ? client.from('buchungen').select(SPALTEN).eq('id', buchung.storno_von) : { data: [], error: null },
  ]);
  if (halb.error || original.error) { console.warn('Buchung nicht geladen', (halb.error ?? original.error).code); return null; }
  /** @type {Buchung[]} */
  const vorher = [buchung, ...(halb.data ?? []), ...(original.data ?? [])];
  const alleIds = [...new Set([...ids, ...vorher.map(x => x.id)])];
  const st = await client.from('buchungen').select(SPALTEN).in('storno_von', alleIds);
  if (st.error) { console.warn('Buchung nicht geladen', st.error.code); return null; }
  const gruppe = [...new Map([...vorher, ...(st.data ?? [])].map(x => [x.id, x])).values()];
  return { buchung, gruppe, konten: k.data ?? [], kategorien: kat.data ?? [] };
}
