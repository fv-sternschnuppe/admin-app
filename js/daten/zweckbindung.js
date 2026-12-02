/*
 * Zweckbindung (K5a, ADR 0021): Bindungen mit Stand, Verwendungen und Einstellung laden; Anlegen prüfen; anlegen,
 * zuordnen, lösen, auflösen (nur Kassenwart, über Funktionen der Datenbank). Ohne DOM, getestet. Die Datenbank prüft
 * dasselbe und die Rechte.
 */
import { beschlussGefasst } from '../regeln/zweckbindung.js';
import { centAus, ergebnis } from './beitraege.js';

/**
 * @typedef {{ id: string, bezeichnung: string, art: 'spende' | 'beschluss', betrag: number, seit: string, buchung_id: string | null,
 *   verfahren: 'sitzung' | 'umlauf' | null, ja_stimmen: number | null, nein_stimmen: number | null, stichentscheid: boolean | null,
 *   angelegt_am: string, angelegt_von_mitglied: string, aufgeloest_am: string | null, aufgeloest_von_mitglied: string | null,
 *   aufloesung_grund: 'erfuellt' | 'entfallen' | 'fehler' | null, aufloesung_text: string | null, zustimmung_am: string | null,
 *   zustimmung_form: 'schriftlich' | 'muendlich' | 'email' | null, folge: 'umgewidmet' | 'zurueckgezahlt' | 'frei' | null }} Zweckbindung
 * @typedef {{ id: string, zweckbindung_id: string, buchung_id: string, betrag: number, zugeordnet_am: string, zugeordnet_von_mitglied: string,
 *   geloest_am: string | null, geloest_von_mitglied: string | null, loesung_grund: string | null }} Verwendung
 * @typedef {{ art: 'spende' | 'beschluss', bezeichnung: string, betrag: string, buchung: string, seit: string,
 *   verfahren: 'sitzung' | 'umlauf', ja: string, nein: string, stichentscheid: boolean }} AnlegenFormular
 * @typedef {{ from: (tabelle: string) => any, rpc?: (name: string, args: object) => any }} Abfrage
 * @typedef {{ fehler: 'recht' | 'pruefung' | 'doppelt' | 'fehler' }} Fehler
 */

const SPALTEN = 'id, bezeichnung, art, betrag, seit, buchung_id, verfahren, ja_stimmen, nein_stimmen, stichentscheid, angelegt_am, angelegt_von_mitglied, aufgeloest_am, aufgeloest_von_mitglied, aufloesung_grund, aufloesung_text, zustimmung_am, zustimmung_form, folge';
const DATUM = /^\d{4}-\d{2}-\d{2}$/;
// eslint-disable-next-line no-control-regex
const STEUERZEICHEN = /[\u0000-\u001f\u007f]/;

/**
 * Bindungen (neueste zuerst) mit Rest, alle Verwendungen und die Einstellung „Frist anzeigen“.
 * @param {Abfrage} client
 * @returns {Promise<{ bindungen: (Zweckbindung & { verwendet: number, rest: number })[], verwendungen: Verwendung[], frist: boolean } | null>}
 */
export async function ladeZweckbindungen(client) {
  const [z, s, v, e] = await Promise.all([
    client.from('zweckbindungen').select(SPALTEN).order('seit', { ascending: false }),
    client.from('zweckbindungen_stand').select('id, verwendet, rest'),
    client.from('zweckbindung_verwendungen').select('id, zweckbindung_id, buchung_id, betrag, zugeordnet_am, zugeordnet_von_mitglied, geloest_am, geloest_von_mitglied, loesung_grund').order('zugeordnet_am'),
    client.from('verein_intern').select('mittelverwendung_frist').maybeSingle(),
  ]);
  const fehler = z.error ?? s.error ?? v.error ?? e.error;
  if (fehler) { console.warn('Zweckbindungen nicht geladen', fehler.code); return null; }
  const stand = new Map((/** @type {{ id: string, verwendet: number, rest: number }[]} */ (s.data ?? [])).map(x => [x.id, x]));
  return {
    bindungen: (/** @type {Zweckbindung[]} */ (z.data ?? [])).map(b => ({ ...b, verwendet: Number(stand.get(b.id)?.verwendet ?? 0), rest: Number(stand.get(b.id)?.rest ?? 0) })),
    verwendungen: v.data ?? [],
    frist: e.data?.mittelverwendung_frist ?? false,
  };
}

/** Ganze Zahl ≥ 0 aus der Eingabe @param {string} t */
const zahl = t => (/^\d{1,3}$/.test(t.trim()) ? Number(t.trim()) : null);

/**
 * Anlegen prüfen wie die Datenbank: Bezeichnung (1–80), Betrag > 0 (bei Spende höchstens deren Betrag), Spende gewählt
 * bzw. Datum (nicht in der Zukunft) und gefasster Beschluss.
 * Satzung: § 2 Abs. 4, § 7 Abs. 5, § 7 Abs. 7
 * @param {AnlegenFormular} f
 * @param {{ heute: string, spendeBetrag?: number, vorstand?: number }} k spendeBetrag: noch bindbarer Betrag der gewählten Spende;
 *   vorstand: Zahl der Vorstandsmitglieder (Umlauf)
 * @returns {Partial<Record<'bezeichnung' | 'betrag' | 'buchung' | 'seit' | 'stimmen', string>>}
 */
export function pruefeAnlegen(f, k) {
  /** @type {Partial<Record<'bezeichnung' | 'betrag' | 'buchung' | 'seit' | 'stimmen', string>>} */
  const fehler = {};
  const t = f.bezeichnung.trim();
  if (!t) fehler.bezeichnung = 'fehlt';
  else if (t.length > 80) fehler.bezeichnung = 'lang';
  else if (STEUERZEICHEN.test(t)) fehler.bezeichnung = 'format';
  const cent = centAus(f.betrag);
  if (!f.betrag.trim()) fehler.betrag = 'fehlt';
  else if (cent === null || cent <= 0) fehler.betrag = 'format';
  else if (f.art === 'spende' && k.spendeBetrag !== undefined && cent > k.spendeBetrag) fehler.betrag = 'spende';
  if (f.art === 'spende') {
    if (!f.buchung) fehler.buchung = 'fehlt';
  } else {
    if (!f.seit) fehler.seit = 'fehlt';
    else if (!DATUM.test(f.seit)) fehler.seit = 'format';
    else if (f.seit > k.heute) fehler.seit = 'zukunft';
    const ja = zahl(f.ja);
    const nein = f.verfahren === 'umlauf' ? 0 : zahl(f.nein);
    if (ja === null || nein === null) fehler.stimmen = 'format';
    else if (!beschlussGefasst(f.verfahren, { ja, nein, stichentscheid: f.verfahren === 'sitzung' && f.stichentscheid }, k.vorstand)) fehler.stimmen = f.verfahren === 'umlauf' ? 'umlauf' : 'mehrheit';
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
 * Bindung anlegen.
 * @param {Abfrage} client
 * @param {AnlegenFormular} f geprüft
 * @returns {Promise<{ wert: string } | Fehler>}
 */
export function anlegen(client, f) {
  const spende = f.art === 'spende';
  return aufruf(client, 'zweckbindung_anlegen', {
    art: f.art, bezeichnung: f.bezeichnung.trim(), betrag: centAus(f.betrag) ?? 0, buchung: spende ? f.buchung : null, seit: spende ? null : f.seit,
    verfahren: spende ? null : f.verfahren, ja_stimmen: spende ? null : zahl(f.ja), nein_stimmen: spende ? null : f.verfahren === 'umlauf' ? 0 : zahl(f.nein),
    stichentscheid: spende ? null : f.verfahren === 'sitzung' && f.stichentscheid,
  });
}

/**
 * Ausgabe (ganz oder teilweise) zuordnen.
 * @param {Abfrage} client @param {string} zweckbindung @param {string} buchung @param {number} betrag Cent
 */
export const zuordnen = (client, zweckbindung, buchung, betrag) => aufruf(client, 'zweckbindung_zuordnen', { zweckbindung, buchung, betrag });

/** Zuordnung lösen (mit Grund) @param {Abfrage} client @param {string} verwendung @param {string} grund */
export const loesen = (client, verwendung, grund) => aufruf(client, 'zweckbindung_loesen', { verwendung, grund: grund.trim() });

/**
 * Bindung auflösen.
 * @param {Abfrage} client
 * @param {string} zweckbindung
 * @param {{ grund: 'erfuellt' | 'entfallen' | 'fehler', text: string, zustimmungAm?: string, zustimmungForm?: 'schriftlich' | 'muendlich' | 'email',
 *   folge?: 'umgewidmet' | 'zurueckgezahlt' | 'frei' }} a
 */
export const aufloesen = (client, zweckbindung, a) => aufruf(client, 'zweckbindung_aufloesen', {
  zweckbindung, grund: a.grund, text: a.text.trim() || null, zustimmung_am: a.zustimmungAm || null, zustimmung_form: a.zustimmungForm ?? null, folge: a.folge ?? null,
});

/**
 * Einstellung „Frist der zeitnahen Mittelverwendung anzeigen“ speichern (Kassenwart, Vorsitz, Stellvertretung, Administrator).
 * @param {Abfrage} client @param {boolean} an
 * @returns {Promise<true | Fehler>}
 */
export async function fristSpeichern(client, an) {
  const { data, error } = await client.from('verein_intern').update({ mittelverwendung_frist: an }).eq('id', 1).select('id');
  if (error) { console.warn('Einstellung nicht gespeichert', error.code); return { fehler: 'fehler' }; }
  return (data ?? []).length === 1 ? true : { fehler: 'recht' };
}

/**
 * @typedef {{ id: string, nummer: string, datum: string, betrag: number, art: string, kategorie_id: string | null, gegenpartei: string | null,
 *   text: string, storno_von: string | null }} BuchungKurz
 */

/**
 * Alles für Zweckbindungen: Bindungen mit Stand und Verwendungen, Einstellung, Summe der Kontostände, Kategorien,
 * Buchungen der letzten drei Jahre (Spenden zum Binden, Ausgaben zum Zuordnen, Stornos) und die Ämter (Zahl der
 * Vorstandsmitglieder für den Umlaufbeschluss).
 * @param {Abfrage} client
 * @param {string} heute YYYY-MM-DD
 */
export async function ladeZweckDaten(client, heute) {
  const ab = `${Number(heute.slice(0, 4)) - 3}-01-01`;
  const [z, st, kat, b, am] = await Promise.all([
    ladeZweckbindungen(client),
    client.from('kontostaende').select('konto_id, stand'),
    client.from('kategorien').select('id, name, bereich, richtung, schluessel, aktiv').order('name'),
    client.from('buchungen').select('id, nummer, datum, betrag, art, kategorie_id, gegenpartei, text, storno_von', { count: 'exact' }).gte('datum', ab).order('datum', { ascending: false }),
    client.from('aemter').select('mitglied_id, von, bis'),
  ]);
  const fehler = st.error ?? kat.error ?? b.error ?? am.error;
  if (!z || fehler) { if (fehler) console.warn('Zweckbindungen nicht geladen', fehler.code); return null; }
  if ((b.count ?? 0) > (b.data ?? []).length) { console.warn('Buchungen unvollständig geladen'); return null; }
  return {
    ...z,
    kontostaende: (/** @type {{ stand: number }[]} */ (st.data ?? [])).reduce((s, x) => s + Number(x.stand), 0),
    kategorien: /** @type {{ id: string, name: string, bereich: string, richtung: string, schluessel: string | null, aktiv: boolean }[]} */ (kat.data ?? []),
    buchungen: /** @type {BuchungKurz[]} */ (b.data ?? []),
    aemter: /** @type {{ mitglied_id: string, von: string, bis: string | null }[]} */ (am.data ?? []),
  };
}

/**
 * Zahl der Vorstandsmitglieder an einem Tag (für den Umlaufbeschluss, § 7 Abs. 7).
 * Satzung: § 7 Abs. 7
 * @param {{ mitglied_id: string, von: string, bis: string | null }[]} aemter
 * @param {string} tag
 */
export const vorstandAm = (aemter, tag) => new Set(aemter.filter(a => a.von <= tag && (a.bis === null || a.bis >= tag)).map(a => a.mitglied_id)).size;

/**
 * Noch bindbarer Betrag einer Einnahme (wie intern.zweckbindung_pruefen): null, wenn sie schon eine offene Bindung hat;
 * sonst Betrag minus dem, was frühere (nicht falsch angelegte) Bindungen davon verwendet haben.
 * Satzung: § 2 Abs. 4
 * @param {BuchungKurz} b
 * @param {(Zweckbindung & { verwendet: number })[]} bindungen
 */
export function spendeBindbar(b, bindungen) {
  const eigene = bindungen.filter(z => z.buchung_id === b.id);
  if (eigene.some(z => !z.aufgeloest_am)) return null;
  return b.betrag - eigene.filter(z => z.aufloesung_grund !== 'fehler').reduce((s, z) => s + z.verwendet, 0);
}

/**
 * Noch nicht zugeordneter Teil einer Ausgabe (Cent, positiv).
 * @param {BuchungKurz} b
 * @param {Verwendung[]} verwendungen
 */
export const ausgabeOffen = (b, verwendungen) => -b.betrag - verwendungen.filter(v => v.buchung_id === b.id && !v.geloest_am).reduce((s, v) => s + v.betrag, 0);
