/*
 * Mahnungen (B4a, ADR 0016): Mahnliste je Mitglied aus Sollstellungen, Zahlungen und Mahnungen, Hinweis „Ausschluss
 * möglich“ (Regeln in js/regeln/beitrag.js), Mahnung prüfen, eintragen und stornieren, Bankverbindung des Vereins.
 * Ohne DOM, getestet. Die Datenbank prüft dieselben Grenzen (offen, vier Wochen nach Einzug, Schreiben stimmig) und die
 * Rechte. Die App versendet nichts und schließt nie selbst aus.
 * Satzung: § 4 Abs. 3–4, § 5 Abs. 3
 */
import { ausschlussMoeglichAb, ausschlussreif, mahnbarAb } from '../regeln/beitrag.js';
import { ergebnis } from './beitraege.js';
import { ladeZahlungsdaten } from './zahlungen.js';

/**
 * @typedef {import('./zahlungen.js').Posten} Posten
 * @typedef {import('./beitraege.js').Ergebnis} Ergebnis
 * @typedef {'brief' | 'email'} Mahnform
 * @typedef {{ id: string, schreiben_id: string, sollstellung_id: string, mitglied_id: string, gemahnt_am: string, form: Mahnform,
 *   frist_bis: string, offen: number, erfasst_am: string, erfasst_von_mitglied: string | null, storniert_am: string | null,
 *   storniert_von_mitglied: string | null, storno_grund: string | null }} MahnungZeile
 * @typedef {{ posten: Posten, mahnungen: MahnungZeile[], gemahntAm: string | null, mahnbarAb: string,
 *   ausschlussAb: string | null, ausschlussMoeglich: boolean }} MahnPosten
 * @typedef {{ mitgliedId: string, name: string, offen: number, seit: string, monate: number, endeAm: string | null,
 *   posten: MahnPosten[], letzte: MahnungZeile | null, ungemahnt: boolean, mahnbar: boolean, ausschlussMoeglich: boolean,
 *   ausschlussAb: string | null }} Mahnfall
 * @typedef {{ from: (tabelle: string) => any }} Abfrage
 */

const SPALTEN = 'id, schreiben_id, sollstellung_id, mitglied_id, gemahnt_am, form, frist_bis, offen, erfasst_am, erfasst_von_mitglied, storniert_am, storniert_von_mitglied, storno_grund';

/**
 * Mahnliste: je Mitglied alle Beitragsjahre im Rückstand (ab Einzug, offen), mit frühester gültiger Mahnung, ab wann
 * gemahnt werden darf und ab wann ein Ausschluss möglich ist. Nach dem Ende der Mitgliedschaft kein Ausschluss mehr
 * (der Beitrag bleibt geschuldet, F25). Sortiert: Ausschluss möglich, dann ungemahnt, dann nach Rückstand.
 * Satzung: § 4 Abs. 3, § 5 Abs. 3
 * @param {Posten[]} posten aus zahlungen.posten
 * @param {MahnungZeile[]} mahnungen
 * @param {Map<string, string | null>} ende Mitglied → Austritt (YYYY-MM-DD) oder null
 * @param {string} heute
 * @returns {Mahnfall[]}
 */
export function mahnliste(posten, mahnungen, ende, heute) {
  /** @type {Map<string, MahnPosten[]>} */
  const je = new Map();
  for (const p of posten) {
    if (!p.rueckstand || p.offen <= 0) continue;
    const s = p.sollstellung;
    const eigene = mahnungen.filter(m => m.sollstellung_id === s.id).sort((a, b) => a.gemahnt_am.localeCompare(b.gemahnt_am));
    const gemahntAm = eigene.find(m => m.storniert_am === null)?.gemahnt_am ?? null;
    const endeAm = ende.get(s.mitglied_id) ?? null;
    const mitglied = endeAm === null || endeAm >= heute;
    // ab wann ein Ausschluss möglich wäre – nicht, wenn die Mitgliedschaft dann schon geendet hat
    const ab = mitglied ? ausschlussMoeglichAb(s.einzug_am, gemahntAm) : null;
    const mp = {
      posten: p, mahnungen: eigene, gemahntAm, mahnbarAb: mahnbarAb(s.einzug_am),
      ausschlussAb: ab !== null && (endeAm === null || ab <= endeAm) ? ab : null,
      ausschlussMoeglich: mitglied && ausschlussreif({ faellig: s.einzug_am, bezahltAm: null, gemahntAm }, heute),
    };
    je.set(s.mitglied_id, [...(je.get(s.mitglied_id) ?? []), mp]);
  }
  return [...je.entries()].map(([mitgliedId, liste]) => {
    const sortiert = liste.sort((a, b) => a.posten.sollstellung.einzug_am.localeCompare(b.posten.sollstellung.einzug_am));
    const gueltig = sortiert.flatMap(x => x.mahnungen).filter(m => m.storniert_am === null).sort((a, b) => b.gemahnt_am.localeCompare(a.gemahnt_am));
    const ab = sortiert.map(x => x.ausschlussAb).filter(x => x !== null).sort()[0] ?? null;
    return {
      mitgliedId, name: sortiert[0].posten.name, endeAm: ende.get(mitgliedId) ?? null, posten: sortiert,
      offen: sortiert.reduce((s, x) => s + x.posten.offen, 0),
      seit: sortiert[0].posten.sollstellung.einzug_am,
      monate: Math.max(...sortiert.map(x => x.posten.monate)),
      letzte: gueltig[0] ?? null,
      ungemahnt: sortiert.some(x => x.gemahntAm === null),
      mahnbar: sortiert.some(x => heute >= x.mahnbarAb),
      ausschlussMoeglich: sortiert.some(x => x.ausschlussMoeglich),
      ausschlussAb: ab,
    };
  }).sort((a, b) => Number(b.ausschlussMoeglich) - Number(a.ausschlussMoeglich) || Number(b.ungemahnt) - Number(a.ungemahnt)
    || a.seit.localeCompare(b.seit) || a.name.localeCompare(b.name, 'de'));
}

/**
 * Kennzahlen der Mahnliste: Summe im Rückstand, Mitglieder, ungemahnt, Ausschluss möglich.
 * @param {Mahnfall[]} liste
 */
export function mahnzahlen(liste) {
  return {
    offen: liste.reduce((s, f) => s + f.offen, 0),
    mitglieder: liste.length,
    ungemahnt: liste.filter(f => f.ungemahnt).length,
    ausschluss: liste.filter(f => f.ausschlussMoeglich).length,
  };
}

/**
 * Eingabe einer Mahnung prüfen (wie die Datenbank): Datum gültig, nicht in der Zukunft, frühestens vier Wochen nach dem
 * Einzug jedes gewählten Beitragsjahres; Frist nach dem Mahndatum; Form Brief oder E-Mail; mindestens ein Beitragsjahr.
 * Satzung: § 4 Abs. 3
 * @param {{ gemahnt_am: string, frist_bis: string, form: string }} f
 * @param {MahnPosten[]} gewaehlt
 * @param {string} heute
 * @returns {Partial<Record<'gemahnt_am' | 'frist_bis' | 'form' | 'posten', 'fehlt' | 'format' | 'zukunft' | 'zuFrueh' | 'vorMahnung'>>}
 */
export function pruefeMahnung(f, gewaehlt, heute) {
  /** @type {Partial<Record<'gemahnt_am' | 'frist_bis' | 'form' | 'posten', 'fehlt' | 'format' | 'zukunft' | 'zuFrueh' | 'vorMahnung'>>} */
  const fehler = {};
  const datum = /^\d{4}-\d{2}-\d{2}$/;
  if (gewaehlt.length === 0) fehler.posten = 'fehlt';
  if (!f.gemahnt_am) fehler.gemahnt_am = 'fehlt';
  else if (!datum.test(f.gemahnt_am)) fehler.gemahnt_am = 'format';
  else if (f.gemahnt_am > heute) fehler.gemahnt_am = 'zukunft';
  else if (gewaehlt.some(p => f.gemahnt_am < p.mahnbarAb)) fehler.gemahnt_am = 'zuFrueh';
  if (!f.frist_bis) fehler.frist_bis = 'fehlt';
  else if (!datum.test(f.frist_bis)) fehler.frist_bis = 'format';
  else if (datum.test(f.gemahnt_am) && f.frist_bis <= f.gemahnt_am) fehler.frist_bis = 'vorMahnung';
  if (f.form !== 'brief' && f.form !== 'email') fehler.form = 'fehlt';
  return fehler;
}

/**
 * Vorschlag für die Zahlungsfrist: 14 Tage nach dem Mahndatum.
 * @param {string} gemahntAm
 */
export function fristVorschlag(gemahntAm) {
  const d = new Date(`${gemahntAm}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 14);
  return d.toISOString().slice(0, 10);
}

/**
 * IBAN zur Anzeige in Vierergruppen („DE02 1203 …“).
 * @param {string} iban
 */
export const ibanAnzeige = iban => iban.replace(/\s/g, '').replace(/(.{4})/g, '$1 ').trim();

/**
 * Sollstellungen, Zahlungen und Mahnungen laden – alle oder die eines Mitglieds (abgeschnittene Ergebnisse → null).
 * @param {Abfrage} client
 * @param {string} [mitgliedId]
 * @returns {Promise<{ sollstellungen: import('./beitraege.js').SollstellungZeile[], zahlungen: import('./zahlungen.js').ZahlungZeile[], mahnungen: MahnungZeile[] } | null>}
 */
export async function ladeMahndaten(client, mitgliedId) {
  let q = client.from('mahnungen').select(SPALTEN, { count: 'exact' });
  if (mitgliedId) q = q.eq('mitglied_id', mitgliedId);
  const [d, m] = await Promise.all([ladeZahlungsdaten(client, mitgliedId), q]);
  if (!d || m.error) { if (m.error) console.warn('Mahnungen nicht geladen', m.error.code); return null; }
  if ((m.count ?? 0) > (m.data ?? []).length) { console.warn('Mahnungen unvollständig geladen'); return null; }
  return { ...d, mahnungen: m.data ?? [] };
}

/**
 * Bankverbindung des Vereins (nur Vorstand; ADR 0016).
 * @param {Abfrage} client
 * @returns {Promise<{ iban: string | null, kontoinhaber: string | null, kreditinstitut: string | null } | null>}
 */
export async function ladeBankverbindung(client) {
  const { data, error } = await client.from('verein_intern').select('iban, kontoinhaber, kreditinstitut').maybeSingle();
  if (error) { console.warn('Bankverbindung nicht geladen', error.code); return null; }
  return data ?? { iban: null, kontoinhaber: null, kreditinstitut: null };
}

/**
 * Mahnung eintragen: ein Schreiben (gemeinsame schreiben_id) über die gewählten Beitragsjahre, in einem Aufruf.
 * @param {Abfrage} client
 * @param {{ sollstellungen: string[], gemahnt_am: string, form: Mahnform, frist_bis: string }} m
 * @param {string} [schreibenId] für Tests; sonst neu
 * @returns {Promise<Ergebnis>}
 */
export async function mahnungEintragen(client, m, schreibenId = crypto.randomUUID()) {
  if (m.sollstellungen.length === 0) return { fehler: 'pruefung' };
  // sortiert: gleiche Reihenfolge der Sperren je Sollstellung, keine gegenseitige Blockade paralleler Schreiben
  const zeilen = [...m.sollstellungen].sort().map(id => ({ schreiben_id: schreibenId, sollstellung_id: id, gemahnt_am: m.gemahnt_am, form: m.form, frist_bis: m.frist_bis }));
  const { error } = await client.from('mahnungen').insert(zeilen);
  return ergebnis(error);
}

/**
 * Ein ganzes Schreiben stornieren (alle noch gültigen Beitragsjahre, z. B. bei falschem Datum), mit Grund.
 * @param {Abfrage} client
 * @param {string} schreibenId
 * @param {string} grund
 * @returns {Promise<Ergebnis>}
 */
export async function schreibenStornieren(client, schreibenId, grund) {
  const t = grund.trim();
  if (!t || t.length > 200) return { fehler: 'pruefung' };
  const { data, error } = await client.from('mahnungen').update({ storniert_am: new Date().toISOString(), storno_grund: t })
    .eq('schreiben_id', schreibenId).is('storniert_am', null).select('id');
  if (error) return ergebnis(error);
  return Array.isArray(data) && data.length > 0 ? true : { fehler: 'recht' };
}

/**
 * Mahnung stornieren (Fehleingabe, mit Grund).
 * @param {Abfrage} client
 * @param {string} id
 * @param {string} grund
 * @returns {Promise<Ergebnis>}
 */
export async function mahnungStornieren(client, id, grund) {
  const t = grund.trim();
  if (!t || t.length > 200) return { fehler: 'pruefung' };
  const { data, error } = await client.from('mahnungen').update({ storniert_am: new Date().toISOString(), storno_grund: t }).eq('id', id).select('id');
  if (error) return ergebnis(error);
  return Array.isArray(data) && data.length === 1 ? true : { fehler: 'recht' };
}
