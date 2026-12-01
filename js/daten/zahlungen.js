/*
 * Zahlungen (B3a, ADR 0015): Zahlungen auf Sollstellungen laden, erfassen und stornieren; offene und bezahlte
 * Beiträge mit Stand und Summen (Regel beitragsstand in js/regeln/beitrag.js). Ohne DOM, getestet. Die Datenbank prüft
 * dieselben Grenzen (höchstens offen, Eingang nicht in der Zukunft, nur einmal stornieren) und die Rechte je Amt.
 * Satzung: § 4 Abs. 3 und 5, § 5 Abs. 3
 */
import { beitragsstand, plusMonate } from '../regeln/beitrag.js';
import { centAus, ergebnis } from './beitraege.js';

/**
 * @typedef {import('./beitraege.js').SollstellungZeile} SollstellungZeile
 * @typedef {import('./beitraege.js').Ergebnis} Ergebnis
 * @typedef {'ueberweisung' | 'bar' | 'lastschrift'} Zahlart
 * @typedef {{ id: string, sollstellung_id: string, mitglied_id: string, eingang_am: string, betrag: number, art: Zahlart,
 *   erfasst_am: string, erfasst_von_mitglied: string | null, storniert_am: string | null, storniert_von_mitglied: string | null,
 *   storno_grund: string | null }} ZahlungZeile
 * @typedef {{ sollstellung: SollstellungZeile, name: string, soll: number, bezahlt: number,
 *   zahlungen: ZahlungZeile[] } & ReturnType<typeof beitragsstand>} Posten
 * @typedef {{ from: (tabelle: string) => any }} Abfrage
 */

/** Spalten einer Zahlung */
const SPALTEN = 'id, sollstellung_id, mitglied_id, eingang_am, betrag, art, erfasst_am, erfasst_von_mitglied, storniert_am, storniert_von_mitglied, storno_grund';
/** Spalten einer Sollstellung */
const SOLL_SPALTEN = 'id, mitglied_id, beitragsjahr_beginn, faellig_am, einzug_am, betrag, angelegt_am, storniert_am, storno_grund';

/**
 * Posten je gültiger Sollstellung: Soll, bezahlt (ohne stornierte Zahlungen), Stand. Sortiert nach Name, dann
 * Beitragsjahr.
 * Satzung: § 5 Abs. 3
 * @param {SollstellungZeile[]} sollstellungen
 * @param {ZahlungZeile[]} zahlungen
 * @param {Map<string, string>} namen Mitglied → Name
 * @param {string} heute
 * @returns {Posten[]}
 */
export function posten(sollstellungen, zahlungen, namen, heute) {
  return sollstellungen
    .filter(s => s.storniert_am === null)
    .map(s => {
      const eigene = zahlungen.filter(z => z.sollstellung_id === s.id);
      const bezahlt = eigene.filter(z => z.storniert_am === null).reduce((summe, z) => summe + z.betrag, 0);
      return {
        sollstellung: s, name: namen.get(s.mitglied_id) ?? '', soll: s.betrag, bezahlt,
        zahlungen: [...eigene].sort((a, b) => b.eingang_am.localeCompare(a.eingang_am) || b.erfasst_am.localeCompare(a.erfasst_am)),
        ...beitragsstand({ soll: s.betrag, bezahlt, einzugAm: s.einzug_am }, heute),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'de') || a.sollstellung.beitragsjahr_beginn.localeCompare(b.sollstellung.beitragsjahr_beginn));
}

/**
 * Filter „offen“ (alles nicht vollständig Bezahlte), „bezahlt“ (bezahlt oder erlassen) oder „alle“ – mit Summen.
 * Satzung: § 5 Abs. 3
 * @param {Posten[]} liste
 * @param {'offen' | 'bezahlt' | 'alle'} filter
 */
export function auswahl(liste, filter) {
  const erledigt = (/** @type {Posten} */ p) => p.stand === 'bezahlt' || p.stand === 'erlassen';
  const zeilen = liste.filter(p => filter === 'alle' || (filter === 'bezahlt') === erledigt(p));
  return {
    zeilen,
    soll: zeilen.reduce((s, p) => s + p.soll, 0),
    bezahlt: zeilen.reduce((s, p) => s + p.bezahlt, 0),
    offen: zeilen.reduce((s, p) => s + p.offen, 0),
    anzahl: { offen: liste.filter(p => !erledigt(p)).length, bezahlt: liste.filter(erledigt).length, alle: liste.length },
  };
}

/**
 * Kennzahlen: offen gesamt, im Rückstand seit mehr als drei Monaten (wie „länger als“ bei der Ausschlussreife: ab dem
 * Tag nach Ablauf von drei Monaten seit dem Einzug), Eingänge eines Jahres (Geschäftsjahr = Kalenderjahr).
 * Satzung: § 4 Abs. 3, § 5 Abs. 3
 * @param {Posten[]} liste
 * @param {ZahlungZeile[]} zahlungen
 * @param {string} heute
 */
export function kennzahlen(liste, zahlungen, heute) {
  const jahr = heute.slice(0, 4);
  const eingaenge = zahlungen.filter(z => z.storniert_am === null && z.eingang_am.startsWith(`${jahr}-`));
  return {
    offen: liste.reduce((s, p) => s + p.offen, 0),
    offenAnzahl: liste.filter(p => p.offen > 0).length,
    teilweise: liste.filter(p => p.stand === 'teilweise').length,
    langerRueckstand: liste.filter(p => p.rueckstand && heute > plusMonate(p.sollstellung.einzug_am, 3)).length,
    eingegangen: eingaenge.reduce((s, z) => s + z.betrag, 0),
    eingaenge: eingaenge.length,
  };
}

/**
 * Eingabe einer Zahlung prüfen (wie die Datenbank): Datum gültig und nicht in der Zukunft, Betrag in Euro > 0 und
 * höchstens der offene Betrag, Art Überweisung oder bar.
 * Satzung: § 5 Abs. 3
 * @param {{ eingang_am: string, betrag: string, art: string }} f
 * @param {number} offen Cent
 * @param {string} heute
 * @returns {Partial<Record<'eingang_am' | 'betrag' | 'art', 'fehlt' | 'format' | 'zukunft' | 'zuViel'>>}
 */
export function pruefeZahlung(f, offen, heute) {
  /** @type {Partial<Record<'eingang_am' | 'betrag' | 'art', 'fehlt' | 'format' | 'zukunft' | 'zuViel'>>} */
  const fehler = {};
  if (!f.eingang_am) fehler.eingang_am = 'fehlt';
  else if (!/^\d{4}-\d{2}-\d{2}$/.test(f.eingang_am)) fehler.eingang_am = 'format';
  else if (f.eingang_am > heute) fehler.eingang_am = 'zukunft';
  const cent = centAus(f.betrag);
  if (!f.betrag.trim()) fehler.betrag = 'fehlt';
  else if (cent === null || cent < 1) fehler.betrag = 'format';
  else if (cent > offen) fehler.betrag = 'zuViel';
  if (f.art !== 'ueberweisung' && f.art !== 'bar') fehler.art = 'fehlt';
  return fehler;
}

/**
 * Sollstellungen (gültige) und Zahlungen laden – alle oder die eines Mitglieds.
 * @param {Abfrage} client
 * @param {string} [mitgliedId]
 * @returns {Promise<{ sollstellungen: SollstellungZeile[], zahlungen: ZahlungZeile[] } | null>} null bei Fehler
 */
export async function ladeZahlungsdaten(client, mitgliedId) {
  const nur = (/** @type {any} */ q) => mitgliedId ? q.eq('mitglied_id', mitgliedId) : q;
  const [s, z] = await Promise.all([
    nur(client.from('sollstellungen').select(SOLL_SPALTEN, { count: 'exact' }).is('storniert_am', null)),
    nur(client.from('zahlungen').select(SPALTEN, { count: 'exact' })),
  ]);
  if (s.error || z.error) { console.warn('Zahlungen nicht geladen', (s.error ?? z.error).code); return null; }
  // abgeschnitten (Höchstzahl Zeilen je Abfrage): lieber nicht anzeigen als falsche Summen
  if ((s.count ?? 0) > (s.data ?? []).length || (z.count ?? 0) > (z.data ?? []).length) { console.warn('Zahlungen unvollständig geladen'); return null; }
  return { sollstellungen: s.data ?? [], zahlungen: z.data ?? [] };
}

/**
 * Zahlung erfassen (Mitglied, Erfasser und Zeitpunkt setzt die Datenbank).
 * @param {Abfrage} client
 * @param {{ sollstellung_id: string, eingang_am: string, betrag: number, art: Zahlart }} zeile
 * @returns {Promise<Ergebnis>}
 */
export async function zahlungErfassen(client, zeile) {
  const { error } = await client.from('zahlungen').insert(zeile);
  return ergebnis(error);
}

/**
 * Zahlung stornieren (nur Fehleingaben, mit Grund; keine Erstattung, § 4 Abs. 5).
 * Satzung: § 4 Abs. 5
 * @param {Abfrage} client
 * @param {string} id
 * @param {string} grund
 * @returns {Promise<Ergebnis>}
 */
export async function zahlungStornieren(client, id, grund) {
  const t = grund.trim();
  if (!t || t.length > 200) return { fehler: 'pruefung' };
  const { data, error } = await client.from('zahlungen').update({ storniert_am: new Date().toISOString(), storno_grund: t }).eq('id', id).select('id');
  if (error) return ergebnis(error);
  return Array.isArray(data) && data.length === 1 ? true : { fehler: 'recht' };
}
