/*
 * Buchungsbudget des Girokontos (K3a, Konzept 2.2): Bankbuchungen je Monat aus der Kasse zählen, geplante Einzüge aus
 * dem Beitragslauf dazurechnen und warnen, bevor ein Monat die freien Buchungen überschreitet – mit Vorschlag, Einzugsmonate
 * zu verschieben. Ohne Kontoauszug (K3b) ist das eine Schätzung: übrige Buchungen künftiger Monate = Schnitt der letzten
 * drei vollen Monate. Ohne DOM, getestet.
 */
import { beitragslauf } from './beitraege.js';
import { namen } from './rolle.js';

/** Startwert, bis die Bank die Zahl bestätigt (Konzept 2.2) */
export const STANDARD_FREI = 50;
/** Ab diesem Anteil der freien Buchungen gilt ein Monat als knapp */
export const KNAPP_ANTEIL = 0.9;
/** Volle Monate für die Schätzung der übrigen Buchungen */
export const SCHNITT_MONATE = 3;

/**
 * @typedef {{ id: string, datum: string, konto_id: string, art: string, storno_von: string | null, zahlung_id: string | null,
 *   lauf_id: string | null }} BuchungKurz
 * @typedef {{ lastschrift: number, andere: number, namenAndere: string[] }} Einzuege
 * @typedef {{ monat: string, uebrige: number, geschaetzt: boolean, beitrag: number, summe: number, frei: number, rest: number,
 *   stand: 'ok' | 'knapp' | 'ueber' }} Monat
 * @typedef {{ from: (tabelle: string) => any }} Abfrage
 */

/**
 * Monat verschieben.
 * @param {string} monat YYYY-MM
 * @param {number} n Monate (auch negativ)
 */
export function monatPlus(monat, n) {
  const i = Number(monat.slice(0, 4)) * 12 + Number(monat.slice(5, 7)) - 1 + n;
  return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`;
}

/**
 * Bankbuchungen des Girokontos in einem Monat laut Kasse: ohne Gegenbuchungen und ohne stornierte Buchungen (Korrekturen
 * in der App, keine Bankbuchung); getrennt nach Beiträgen (aus Zahlung oder Beitragslauf) und übrigen.
 * @param {BuchungKurz[]} buchungen
 * @param {string} kontoId Girokonto
 * @param {string} monat YYYY-MM
 */
export function gebucht(buchungen, kontoId, monat) {
  const storniert = new Set(buchungen.filter(b => b.storno_von).map(b => b.storno_von));
  const bank = buchungen.filter(b => b.konto_id === kontoId && b.datum.slice(0, 7) === monat && b.art !== 'storno' && !storniert.has(b.id));
  const beitrag = bank.filter(b => b.zahlung_id || b.lauf_id).length;
  return { beitrag, uebrige: bank.length - beitrag };
}

/**
 * Übrige Buchungen eines künftigen Monats schätzen: Schnitt der letzten vollen Monate vor `monat`, aufgerundet.
 * @param {BuchungKurz[]} buchungen
 * @param {string} kontoId
 * @param {string} monat aktueller Monat
 * @param {string} [ab] erster Monat mit Buchungen (Stichtag); davor zählt nicht
 */
export function uebrigeSchaetzung(buchungen, kontoId, monat, ab = '0000-00') {
  const monate = Array.from({ length: SCHNITT_MONATE }, (_, i) => monatPlus(monat, -1 - i)).filter(m => m >= ab);
  if (monate.length === 0) return 0;
  return Math.ceil(monate.reduce((s, m) => s + gebucht(buchungen, kontoId, m).uebrige, 0) / monate.length);
}

/**
 * Bankbuchungen für die Beiträge eines Monats: eine Sammellastschrift (bzw. je Einzug, wenn die Bank sie einzeln zählt)
 * und je Überweisung eine – Barzahler sind nicht bekannt und zählen vorsichtshalber mit.
 * @param {Einzuege} e
 * @param {boolean} einzeln
 */
export const geplanteBuchungen = (e, einzeln) => (e.lastschrift > 0 ? (einzeln ? e.lastschrift : 1) : 0) + e.andere;

/**
 * Einzüge je Monat nach Zahlweise (Lastschrift = aktives Mandat) aus dem Beitragslauf – auch die schon angelegten.
 * Satzung: § 5 Abs. 3
 * @param {string} ab YYYY-MM
 * @param {number} anzahl Monate
 * @param {Parameters<typeof beitragslauf>[1]} d
 * @param {Set<string>} mitMandat Mitglieder mit aktivem Lastschrift-Mandat
 * @returns {Map<string, Einzuege>}
 */
export function einzuegeNachZahlweise(ab, anzahl, d, mitMandat) {
  /** @type {Map<string, Einzuege>} */
  const je = new Map();
  for (let i = 0; i < anzahl; i++) {
    const monat = monatPlus(ab, i);
    const lauf = beitragslauf(monat, { ...d, sollstellungen: [] });
    const andere = lauf.filter(l => !mitMandat.has(l.mitgliedId));
    je.set(monat, { lastschrift: lauf.length - andere.length, andere: andere.length, namenAndere: andere.map(l => l.name) });
  }
  return je;
}

/**
 * Buchungsbudget je Monat ab dem aktuellen: übrige Buchungen (aktueller Monat: gebucht, mindestens die Schätzung;
 * künftig: Schätzung), Beiträge (aktueller Monat: gebucht, mindestens geplant; künftig: geplant), Rest und Stand.
 * @param {{ ab: string, anzahl: number, frei: number, einzeln: boolean, buchungen: BuchungKurz[], kontoId: string,
 *   einzuege: Map<string, Einzuege>, stichtag?: string }} p
 * @returns {Monat[]}
 */
export function budget(p) {
  const schaetzung = uebrigeSchaetzung(p.buchungen, p.kontoId, p.ab, p.stichtag?.slice(0, 7));
  return Array.from({ length: p.anzahl }, (_, i) => {
    const monat = monatPlus(p.ab, i);
    const geplant = geplanteBuchungen(p.einzuege.get(monat) ?? { lastschrift: 0, andere: 0, namenAndere: [] }, p.einzeln);
    const g = i === 0 ? gebucht(p.buchungen, p.kontoId, monat) : { beitrag: 0, uebrige: 0 };
    const uebrige = Math.max(g.uebrige, schaetzung);
    const beitrag = Math.max(g.beitrag, geplant);
    const summe = uebrige + beitrag;
    const stand = summe > p.frei ? 'ueber' : summe >= Math.ceil(p.frei * KNAPP_ANTEIL) ? 'knapp' : 'ok';
    return { monat, uebrige, geschaetzt: uebrige > g.uebrige, beitrag, summe, frei: p.frei, rest: p.frei - summe, stand };
  });
}

/**
 * Vorschlag für einen Monat über dem Budget: so viele Einzüge (nur Überweiser – oder alle, wenn die Bank Lastschriften
 * einzeln zählt) in einen späteren Monat mit genug Platz verschieben (Einzugsmonat am Mitglied; Stundung innerhalb des
 * Beitragsjahres, F23). Null, wenn sich nichts verschieben lässt.
 * Satzung: § 5 Abs. 3
 * @param {Monat[]} monate aus budget()
 * @param {string} von Monat über dem Budget
 * @param {Map<string, Einzuege>} einzuege
 * @param {boolean} einzeln
 * @returns {{ von: string, nach: string, anzahl: number, namen: string[] } | null}
 */
export function vorschlag(monate, von, einzuege, einzeln) {
  const m = monate.find(x => x.monat === von);
  const e = einzuege.get(von);
  if (!m || !e || m.stand !== 'ueber') return null;
  const verschiebbar = e.andere + (einzeln ? e.lastschrift : 0);
  const anzahl = Math.min(m.summe - m.frei, verschiebbar);
  const ziele = monate.filter(x => x.monat > von).sort((a, b) => b.rest - a.rest);
  const nach = ziele.find(x => x.rest >= anzahl) ?? ziele[0];
  if (anzahl <= 0 || !nach || nach.rest <= 0) return null;
  return { von, nach: nach.monat, anzahl: Math.min(anzahl, nach.rest), namen: e.namenAndere.slice(0, Math.min(anzahl, nach.rest)) };
}

/**
 * Laden: Einstellungen (freie Buchungen, Zählweise), Girokonto, dessen Buchungen ab drei Monaten vor dem aktuellen,
 * die Mitglieder mit aktivem Mandat und – nur so viel wie für den Beitragslauf nötig – Mitglieder (Name, Ein- und
 * Austritt), Beiträge, Ermäßigungen und Mindestbeiträge (ohne Anschrift, Kontakt, Begründungen).
 * @param {Abfrage} client
 * @param {string} heute YYYY-MM-DD
 * @returns {Promise<{ frei: number, einzeln: boolean, konto: { id: string, stichtag: string } | null, buchungen: BuchungKurz[],
 *   mitMandat: Set<string>, beitragsdaten: Parameters<typeof beitragslauf>[1] } | null>} null bei Fehler
 */
export async function ladeBudget(client, heute) {
  const von = `${monatPlus(heute.slice(0, 7), -SCHNITT_MONATE)}-01`;
  const [v, k, b, m, mi, be, na, mb] = await Promise.all([
    client.from('verein_intern').select('freie_buchungen, sammellastschrift_einzeln').maybeSingle(),
    client.from('konten').select('id, stichtag').eq('art', 'giro').maybeSingle(),
    client.from('buchungen').select('id, datum, konto_id, art, storno_von, zahlung_id, lauf_id', { count: 'exact' }).gte('datum', von),
    client.from('mandate').select('mitglied_id').is('beendet_am', null),
    client.from('mitglieder').select('id, art, vorname, nachname, organisation, eingetreten_am, ausgetreten_am').not('eingetreten_am', 'is', null),
    client.from('beitraege').select('mitglied_id, betrag, einzugsmonat'),
    client.from('nachlaesse').select('mitglied_id, beitragsjahr_beginn, art, betrag'),
    client.from('mindestbeitraege').select('betrag, gueltig_ab'),
  ]);
  const fehler = [v, k, b, m, mi, be, na, mb].find(x => x.error)?.error;
  if (fehler) { console.warn('Buchungsbudget nicht geladen', fehler.code); return null; }
  if ((b.count ?? 0) > (b.data ?? []).length) { console.warn('Buchungen unvollständig geladen'); return null; }
  return {
    frei: v.data?.freie_buchungen ?? STANDARD_FREI,
    einzeln: v.data?.sammellastschrift_einzeln ?? false,
    konto: k.data ?? null,
    buchungen: b.data ?? [],
    mitMandat: new Set((/** @type {{ mitglied_id: string }[]} */ (m.data ?? [])).map(x => x.mitglied_id)),
    beitragsdaten: /** @type {Parameters<typeof beitragslauf>[1]} */ ({
      mitglieder: (/** @type {any[]} */ (mi.data ?? [])).map(x => ({ id: x.id, name: namen(x).name, eingetreten_am: x.eingetreten_am, ausgetreten_am: x.ausgetreten_am })),
      beitraege: be.data ?? [], nachlaesse: na.data ?? [], beschluesse: mb.data ?? [], sollstellungen: [],
    }),
  };
}

/**
 * Einstellungen prüfen: freie Buchungen als ganze Zahl 0–9999.
 * @param {string} frei Eingabe
 * @returns {number | null} null bei ungültiger Eingabe
 */
export function pruefeFrei(frei) {
  const t = frei.trim();
  if (!/^\d{1,4}$/.test(t)) return null;
  return Number(t);
}

/**
 * Einstellungen speichern (Vorsitz, Stellvertretung, Kassenwart, Administrator; die Datenbank prüft die Rechte).
 * @param {Abfrage} client
 * @param {{ frei: number, einzeln: boolean }} w
 * @returns {Promise<true | { fehler: 'recht' | 'fehler' }>}
 */
export async function budgetSpeichern(client, w) {
  const { data, error } = await client.from('verein_intern').update({ freie_buchungen: w.frei, sammellastschrift_einzeln: w.einzeln }).eq('id', 1).select('id');
  if (error) { console.warn('Buchungsbudget nicht gespeichert', error.code); return { fehler: 'fehler' }; }
  return (data ?? []).length === 1 ? true : { fehler: 'recht' };
}
