/*
 * Beiträge (B2a, ADR 0013): Mindestbeiträge, Beitrag und Einzugsmonat, Ermäßigung/Erlass, Sollstellungen laden und
 * speichern; Vorschau des Beitragslaufs und der Einzüge je Monat mit den Regeln aus js/regeln/beitrag.js. Ohne DOM,
 * getestet. Die Datenbank prüft dieselben Regeln (Trigger, gleiche Fälle) und die Rechte je Amt.
 * Satzung: § 4 Abs. 9, § 5
 */
import { beitragErheben, beitragsjahr, einzugAm, mindestbeitragAm, sollbetrag } from '../regeln/beitrag.js';

/**
 * @typedef {{ id: string, betrag: number, gueltig_ab: string, beschluss_am: string, ja_stimmen: number, anwesende: number }} MindestbeitragZeile
 * @typedef {{ mitglied_id: string, betrag: number, einzugsmonat: number, erklaert_am: string | null }} BeitragZeile
 * @typedef {{ id: string, mitglied_id: string, beitragsjahr_beginn: string, art: 'ermaessigung' | 'erlass', betrag: number,
 *   antrag_am: string, beschluss_am: string, ja_stimmen: number, nein_stimmen: number, stichentscheid: boolean, taetigkeit: string }} NachlassZeile
 * @typedef {{ id: string, mitglied_id: string, beitragsjahr_beginn: string, faellig_am: string, einzug_am: string, betrag: number,
 *   angelegt_am: string, storniert_am: string | null, storno_grund: string | null }} SollstellungZeile
 * @typedef {{ id: string, name: string, eingetreten_am: string | null, ausgetreten_am: string | null }} MitgliedKurz
 * @typedef {{ mitgliedId: string, name: string, beitragsjahrBeginn: string, beitragsjahrEnde: string, faelligAm: string,
 *   einzugAm: string, betrag: number, hinweise: ('gestundet' | 'ermaessigt' | 'erlass' | 'nicht-festgelegt' | 'endet' | 'mindestbeitrag')[] }} Lauf
 * @typedef {{ from: (tabelle: string) => any }} Abfrage
 * @typedef {true | { fehler: 'recht' | 'pruefung' | 'doppelt' | 'fehler' }} Ergebnis
 */

/**
 * Cent als Euro-Betrag zur Anzeige („12,00 €“).
 * @param {number} cent
 */
export const euro = cent => `${(cent / 100).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;

/** Cent als Eingabe für ein Betragsfeld (ohne Tausenderpunkt und €, z. B. „1200,00“) @param {number} cent */
export const betragEingabe = cent => (cent / 100).toFixed(2).replace('.', ',');

/**
 * Heute geltender Mindestbeitrag – auch ohne Anmeldung (Formular „Mitglied werden“, ADR 0014: nur Betrag und
 * Gültigkeit lesbar). Ohne Beschluss 12,00 € laut Satzung.
 * Satzung: § 5 Abs. 1–2
 * @param {{ from: (tabelle: string) => any }} client
 * @param {string} heute YYYY-MM-DD
 * @returns {Promise<number | null>} Cent; null bei Fehler
 */
export async function ladeMindestbeitrag(client, heute) {
  const { data, error } = await client.from('mindestbeitraege').select('betrag, gueltig_ab')
    .lte('gueltig_ab', heute).order('gueltig_ab', { ascending: false }).limit(1);
  if (error) { console.warn('Mindestbeitrag nicht geladen', error.code); return null; }
  return mindestbeitragAm((data ?? []).map((/** @type {{ betrag: number, gueltig_ab: string }} */ z) => ({ betrag: z.betrag, gueltigAb: z.gueltig_ab })), heute);
}

/**
 * Alle Beschlüsse zum Mindestbeitrag (nur Betrag und Gültigkeit) – z. B. für den Mindestbeitrag am Tag eines Antrags.
 * @param {{ from: (tabelle: string) => any }} client
 * @returns {Promise<import('../regeln/beitrag.js').Mindestbeitrag[] | null>} null bei Fehler
 */
export async function ladeMindestbeitraege(client) {
  const { data, error } = await client.from('mindestbeitraege').select('betrag, gueltig_ab').order('gueltig_ab');
  if (error) { console.warn('Mindestbeiträge nicht geladen', error.code); return null; }
  return (data ?? []).map((/** @type {{ betrag: number, gueltig_ab: string }} */ z) => ({ betrag: z.betrag, gueltigAb: z.gueltig_ab }));
}

/** Fehlercode der Datenbank → Ergebnis (ohne Details) @param {{ code?: string } | null} error @returns {Ergebnis} */
export function ergebnis(error) {
  if (!error) return true;
  console.warn('Beiträge: nicht gespeichert', error.code);
  return { fehler: error.code === '42501' ? 'recht' : error.code === '23514' ? 'pruefung' : error.code === '23505' ? 'doppelt' : 'fehler' };
}

/**
 * Betrag aus der Eingabe („12“, „12,5“, „12,50 €“) in Cent; null bei ungültiger Eingabe.
 * @param {string} text
 */
export function centAus(text) {
  const t = text.replace(/€/g, '').replace(/\s/g, '');
  if (!/^\d{1,6}(,\d{1,2})?$/.test(t)) return null;
  const [euro, cent = ''] = t.split(',');
  return Number(euro) * 100 + Number(cent.padEnd(2, '0'));
}

/**
 * Für einen Monat (YYYY-MM): alle Beiträge, die in diesem Monat eingezogen werden (Beitragsjahr, Fälligkeit,
 * Stundung F23, Sollbetrag F24, nur bei Mitgliedschaft F25), ohne die schon angelegten.
 * Satzung: § 4 Abs. 9, § 5
 * @param {string} monat YYYY-MM
 * @param {{ mitglieder: MitgliedKurz[], beitraege: BeitragZeile[], nachlaesse: NachlassZeile[],
 *   beschluesse: MindestbeitragZeile[], sollstellungen: SollstellungZeile[] }} d
 * @returns {Lauf[]}
 */
export function beitragslauf(monat, d) {
  const beitrag = new Map(d.beitraege.map(b => [b.mitglied_id, b]));
  const nachlass = new Map(d.nachlaesse.map(n => [`${n.mitglied_id}|${n.beitragsjahr_beginn}`, n]));
  const angelegt = new Set(d.sollstellungen.filter(s => !s.storniert_am).map(s => `${s.mitglied_id}|${s.beitragsjahr_beginn}`));
  const mindest = d.beschluesse.map(b => ({ betrag: b.betrag, gueltigAb: b.gueltig_ab }));
  /** @type {Lauf[]} */
  const liste = [];
  for (const m of d.mitglieder) {
    if (!m.eingetreten_am) continue;
    const jahr = beitragsjahr(m.eingetreten_am, `${monat}-01`);
    if (!jahr) continue;
    const b = beitrag.get(m.id);
    const einzugsmonat = b?.einzugsmonat ?? Number(m.eingetreten_am.slice(5, 7));
    const einzug = einzugAm(jahr, einzugsmonat);
    if (einzug.slice(0, 7) !== monat) continue;
    if (!beitragErheben({ wirksamAb: m.eingetreten_am, endeAm: m.ausgetreten_am }, jahr.beginn)) continue;
    if (angelegt.has(`${m.id}|${jahr.beginn}`)) continue;
    const n = nachlass.get(`${m.id}|${jahr.beginn}`);
    const mb = mindestbeitragAm(mindest, jahr.beginn);
    const betrag = sollbetrag(b?.betrag ?? 0, mb, n ? (n.art === 'erlass' ? { art: 'erlass' } : { art: 'ermaessigung', betrag: n.betrag }) : null);
    /** @type {Lauf['hinweise']} */
    const hinweise = [];
    if (einzug !== jahr.beginn) hinweise.push('gestundet');
    if (n) hinweise.push(n.art === 'erlass' ? 'erlass' : 'ermaessigt');
    if (!b) hinweise.push('nicht-festgelegt');
    else if (!n && b.betrag < mb) hinweise.push('mindestbeitrag');
    if (m.ausgetreten_am !== null) hinweise.push('endet');
    liste.push({ mitgliedId: m.id, name: m.name, beitragsjahrBeginn: jahr.beginn, beitragsjahrEnde: jahr.ende, faelligAm: jahr.beginn, einzugAm: einzug, betrag, hinweise });
  }
  return liste.sort((a, b) => a.name.localeCompare(b.name, 'de'));
}

/**
 * Einzüge je Monat (Anzahl, Summe) für die nächsten Monate ab einem Monat – Vorschau für die Verteilung der Buchungen.
 * @param {string} ab YYYY-MM
 * @param {number} anzahl Monate
 * @param {Parameters<typeof beitragslauf>[1]} d
 * @returns {{ monat: string, anzahl: number, summe: number }[]}
 */
export function einzuegeJeMonat(ab, anzahl, d) {
  const start = Number(ab.slice(0, 4)) * 12 + Number(ab.slice(5, 7)) - 1;
  return Array.from({ length: anzahl }, (_, i) => {
    const monat = `${Math.floor((start + i) / 12)}-${String(((start + i) % 12) + 1).padStart(2, '0')}`;
    const lauf = beitragslauf(monat, { ...d, sollstellungen: [] });
    return { monat, anzahl: lauf.length, summe: lauf.reduce((s, l) => s + l.betrag, 0) };
  });
}

/**
 * Begonnene Beitragsjahre, deren Einzug schon war, ohne Sollstellung – z. B. nach einem zurückverlegten Einzugsmonat
 * oder einem Beitritt nach dem Lauf des Monats. Zum Nachholen im Beitragslauf.
 * Satzung: § 5 Abs. 3
 * @param {string} heute YYYY-MM-DD
 * @param {Parameters<typeof beitragslauf>[1]} d
 * @returns {Lauf[]}
 */
export function nachzuholen(heute, d) {
  /** @type {Lauf[]} */
  const liste = [];
  for (const m of d.mitglieder) {
    if (!m.eingetreten_am) continue;
    let monat = m.eingetreten_am.slice(0, 7);
    while (monat <= heute.slice(0, 7)) {
      for (const l of beitragslauf(monat, { ...d, mitglieder: [m] })) if (l.einzugAm <= heute) liste.push(l);
      const i = Number(monat.slice(0, 4)) * 12 + Number(monat.slice(5, 7));
      monat = `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`;
    }
  }
  const gesehen = new Set();
  return liste.filter(l => { const k = `${l.mitgliedId}|${l.beitragsjahrBeginn}`; return gesehen.has(k) ? false : (gesehen.add(k), true); })
    .sort((a, b) => a.name.localeCompare(b.name, 'de'));
}

/** Laden: alle Zeilen einer Tabelle (RLS: Vorstand, Administrator) @param {Abfrage} client @param {string} tabelle @param {string} spalten */
async function lade(client, tabelle, spalten) {
  const { data, error } = await client.from(tabelle).select(spalten);
  if (error) { console.warn(`Beiträge: ${tabelle} nicht geladen`, error.code); return null; }
  return data ?? [];
}

/**
 * Alles für Übersicht und Beitragslauf laden.
 * @param {Abfrage} client
 * @returns {Promise<{ beschluesse: MindestbeitragZeile[], beitraege: BeitragZeile[], nachlaesse: NachlassZeile[], sollstellungen: SollstellungZeile[] } | null>}
 */
export async function ladeBeitragsdaten(client) {
  const [beschluesse, beitraege, nachlaesse, sollstellungen] = await Promise.all([
    lade(client, 'mindestbeitraege', 'id, betrag, gueltig_ab, beschluss_am, ja_stimmen, anwesende'),
    lade(client, 'beitraege', 'mitglied_id, betrag, einzugsmonat, erklaert_am'),
    lade(client, 'nachlaesse', 'id, mitglied_id, beitragsjahr_beginn, art, betrag, antrag_am, beschluss_am, ja_stimmen, nein_stimmen, stichentscheid, taetigkeit'),
    lade(client, 'sollstellungen', 'id, mitglied_id, beitragsjahr_beginn, faellig_am, einzug_am, betrag, angelegt_am, storniert_am, storno_grund'),
  ]);
  if (!beschluesse || !beitraege || !nachlaesse || !sollstellungen) return null;
  return { beschluesse, beitraege, nachlaesse, sollstellungen };
}

/**
 * Beitragsdaten eines Mitglieds (Detailansicht) und die Mindestbeiträge.
 * @param {Abfrage} client
 * @param {string} id
 */
export async function ladeBeitragVon(client, id) {
  const [beschluesse, b, n, s] = await Promise.all([
    lade(client, 'mindestbeitraege', 'id, betrag, gueltig_ab, beschluss_am, ja_stimmen, anwesende'),
    client.from('beitraege').select('mitglied_id, betrag, einzugsmonat, erklaert_am').eq('mitglied_id', id),
    client.from('nachlaesse').select('id, mitglied_id, beitragsjahr_beginn, art, betrag, antrag_am, beschluss_am, ja_stimmen, nein_stimmen, stichentscheid, taetigkeit').eq('mitglied_id', id),
    client.from('sollstellungen').select('id, mitglied_id, beitragsjahr_beginn, faellig_am, einzug_am, betrag, angelegt_am, storniert_am, storno_grund').eq('mitglied_id', id),
  ]);
  if (!beschluesse || b.error || n.error || s.error) { console.warn('Beitrag nicht geladen'); return null; }
  return {
    beschluesse: /** @type {MindestbeitragZeile[]} */ (beschluesse), beitrag: /** @type {BeitragZeile | undefined} */ ((b.data ?? [])[0]) ?? null,
    nachlaesse: /** @type {NachlassZeile[]} */ (n.data ?? []), sollstellungen: /** @type {SollstellungZeile[]} */ (s.data ?? []),
  };
}

/**
 * Beitrag und Einzugsmonat speichern (anlegen oder ändern).
 * @param {Abfrage} client
 * @param {{ mitglied_id: string, betrag: number, einzugsmonat: number, erklaert_am?: string | null }} zeile
 * @returns {Promise<Ergebnis>}
 */
export async function speichereBeitrag(client, zeile) {
  // erst ändern, sonst anlegen (kein upsert: das bräuchte das Recht, mitglied_id zu ändern)
  const { mitglied_id: id, ...werte } = { erklaert_am: null, ...zeile };
  const geaendert = await client.from('beitraege').update(werte).eq('mitglied_id', id).select('mitglied_id');
  if (geaendert.error) return ergebnis(geaendert.error);
  if (Array.isArray(geaendert.data) && geaendert.data.length === 1) return true;
  const { error } = await client.from('beitraege').insert({ mitglied_id: id, ...werte });
  return ergebnis(error);
}

/**
 * Ermäßigung oder Erlass eintragen (Beschluss des Vorstands, § 4 Abs. 9).
 * @param {Abfrage} client
 * @param {Omit<NachlassZeile, 'id'>} zeile
 * @returns {Promise<Ergebnis>}
 */
export async function nachlassEintragen(client, zeile) {
  const { error } = await client.from('nachlaesse').insert(zeile);
  return ergebnis(error);
}

/**
 * Mindestbeitrag nach Beschluss der Mitgliederversammlung eintragen (§ 5 Abs. 2).
 * @param {Abfrage} client
 * @param {Omit<MindestbeitragZeile, 'id'>} zeile
 * @returns {Promise<Ergebnis>}
 */
export async function mindestbeitragEintragen(client, zeile) {
  const { error } = await client.from('mindestbeitraege').insert(zeile);
  return ergebnis(error);
}

/**
 * Sollstellungen eines Beitragslaufs anlegen – ein Aufruf, ganz oder gar nicht.
 * @param {Abfrage} client
 * @param {Lauf[]} lauf
 * @returns {Promise<Ergebnis>}
 */
export async function sollstellungenAnlegen(client, lauf) {
  if (lauf.length === 0) return true;
  const { error } = await client.from('sollstellungen').insert(lauf.map(l => ({
    mitglied_id: l.mitgliedId, beitragsjahr_beginn: l.beitragsjahrBeginn, faellig_am: l.faelligAm, einzug_am: l.einzugAm, betrag: l.betrag,
  })));
  return ergebnis(error);
}

/**
 * Sollstellung stornieren (mit Grund; Vorsitz, stellv. Vorsitz, Administrator, nie für sich selbst).
 * @param {Abfrage} client
 * @param {string} id
 * @param {string} grund
 * @returns {Promise<Ergebnis>}
 */
export async function stornieren(client, id, grund) {
  const t = grund.trim();
  if (!t || t.length > 200) return { fehler: 'pruefung' };
  const { data, error } = await client.from('sollstellungen').update({ storniert_am: new Date().toISOString(), storno_grund: t }).eq('id', id).select('id');
  if (error) return ergebnis(error);
  return Array.isArray(data) && data.length === 1 ? true : { fehler: 'recht' };
}
