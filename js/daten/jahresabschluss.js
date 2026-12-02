/*
 * Jahresabschluss (K6a, ADR 0022): Jahresrechnung und Abschlüsse laden, Prüfliste vor dem Abschluss, abschließen (nur
 * Kassenwart, mit bestätigten Endbeständen), Wiederöffnen beantragen, zurücknehmen bzw. ablehnen, freigeben; Buchungen
 * eines Jahres als CSV. Ohne DOM, getestet. Die Datenbank rechnet die Jahresrechnung und prüft dasselbe und die Rechte.
 */
import { belegFehlt, storniert } from '../regeln/kasse.js';
import { ergebnis } from './beitraege.js';

/**
 * @typedef {import('../regeln/jahresabschluss.js').Rechnung} Rechnung
 * @typedef {import('./kasse.js').Buchung} Buchung
 * @typedef {import('./kasse.js').Konto} Konto
 * @typedef {import('./kasse.js').Kategorie} Kategorie
 * @typedef {{ id: string, jahr: number, abgeschlossen_am: string, abgeschlossen_von_mitglied: string, oeffnen_grund: string | null,
 *   oeffnen_beantragt_am: string | null, oeffnen_beantragt_von_mitglied: string | null, wiedergeoeffnet_am: string | null,
 *   wiedergeoeffnet_von_mitglied: string | null }} Abschluss
 * @typedef {{ from: (tabelle: string) => any, rpc?: (name: string, args: object) => any }} Abfrage
 * @typedef {{ fehler: 'recht' | 'pruefung' | 'doppelt' | 'fehler' }} Fehler
 */

const SPALTEN = 'id, jahr, abgeschlossen_am, abgeschlossen_von_mitglied, oeffnen_grund, oeffnen_beantragt_am, oeffnen_beantragt_von_mitglied, wiedergeoeffnet_am, wiedergeoeffnet_von_mitglied';

/**
 * Alle Abschlüsse (Verlauf, neueste zuerst) und die abgeschlossenen Jahre; null bei Fehler.
 * @param {Abfrage} client
 * @returns {Promise<{ abschluesse: Abschluss[], abgeschlossen: number[] } | null>}
 */
export async function ladeAbschluesse(client) {
  const { data, error } = await client.from('jahresabschluesse').select(SPALTEN).order('abgeschlossen_am', { ascending: false });
  if (error) { console.warn('Abschlüsse nicht geladen', error.code); return null; }
  /** @type {Abschluss[]} */
  const abschluesse = data ?? [];
  return { abschluesse, abgeschlossen: abschluesse.filter(a => !a.wiedergeoeffnet_am).map(a => a.jahr) };
}

/**
 * Jahresrechnung eines Jahres (abgeschlossen: gespeicherter Stand, sonst berechnet); null bei Fehler.
 * @param {Abfrage} client
 * @param {number} jahr
 * @returns {Promise<Rechnung | null>}
 */
export async function ladeJahresrechnung(client, jahr) {
  if (!client.rpc) return null;
  const { data, error } = await client.rpc('jahresrechnung', { jahr });
  if (error || !data) { console.warn('Jahresrechnung nicht geladen', error?.code); return null; }
  const zahl = (/** @type {unknown} */ x) => Number(x ?? 0);
  return {
    jahr: Number(data.jahr), abgeschlossen: data.abgeschlossen === true,
    konten: (data.konten ?? []).map((/** @type {any} */ k) => ({ ...k, anfang: zahl(k.anfang), einnahmen: zahl(k.einnahmen), ausgaben: zahl(k.ausgaben), umbuchungen: zahl(k.umbuchungen), ende: zahl(k.ende) })),
    kategorien: (data.kategorien ?? []).map((/** @type {any} */ k) => ({ ...k, einnahmen: zahl(k.einnahmen), ausgaben: zahl(k.ausgaben) })),
    zweckbindungen: (data.zweckbindungen ?? []).map((/** @type {any} */ z) => ({ ...z, rest: zahl(z.rest) })),
  };
}

/**
 * Was vor dem Abschluss noch offen ist (aus der Datenbank gezählt): Rückzug eines Belegs wartet auf Freigabe, Anträge auf
 * Auslagenersatz mit Ausgabe im Jahr noch nicht erstattet, Lastschriftläufe mit Einzug im Jahr nicht gutgeschrieben.
 * null bei Fehler.
 * @param {Abfrage} client
 * @param {number} jahr
 * @returns {Promise<{ rueckzugOffen: number, auslagenOffen: number, laeufeOffen: number } | null>}
 */
export async function ladeOffenes(client, jahr) {
  const von = `${jahr}-01-01`;
  const bis = `${jahr}-12-31`;
  const [r, a, l] = await Promise.all([
    client.from('belege').select('id, buchungen!inner(jahr)', { count: 'exact', head: true }).eq('buchungen.jahr', jahr)
      .not('rueckzug_beantragt_am', 'is', null).is('rueckzug_freigegeben_am', null),
    client.from('auslagen').select('id', { count: 'exact', head: true }).gte('ausgabe_am', von).lte('ausgabe_am', bis)
      .is('erstattet_am', null).is('abgelehnt_am', null).is('zurueckgezogen_am', null),
    client.from('lastschrift_laeufe').select('id', { count: 'exact', head: true }).gte('faellig_am', von).lte('faellig_am', bis)
      .is('gutgeschrieben_am', null).is('verworfen_am', null),
  ]);
  const fehler = r.error ?? a.error ?? l.error;
  if (fehler) { console.warn('Prüfliste nicht geladen', fehler.code); return null; }
  return { rueckzugOffen: r.count ?? 0, auslagenOffen: a.count ?? 0, laeufeOffen: l.count ?? 0 };
}

/**
 * Prüfliste vor dem Abschluss: sperrend sind fehlende Belege (nicht stornierte Ausgaben ohne Beleg) und ein offener
 * Rückzug eines Belegs (wie die Datenbank); Hinweise sind offene Auslagen und nicht gutgeschriebene Läufe.
 * Satzung: § 7 Abs. 2
 * @param {{ buchungen: Buchung[], spaetereStornos: Buchung[], belege: Map<string, { rueckzug_freigegeben_am: string | null }[]> }} kasse des Jahres
 * @param {{ rueckzugOffen: number, auslagenOffen: number, laeufeOffen: number }} offen
 */
export function pruefliste(kasse, offen) {
  const alle = [...kasse.buchungen, ...kasse.spaetereStornos];
  const belegeFehlen = kasse.buchungen.filter(b => !storniert(b, alle) && belegFehlt(b, kasse.belege.get(b.id) ?? [])).length;
  return { belegeFehlen, ...offen, sperrt: belegeFehlen > 0 || offen.rueckzugOffen > 0 };
}

/**
 * Bestätigte Endbestände prüfen: für jedes Konto der Rechnung ein Betrag in Cent, gleich dem Endbestand.
 * @param {Rechnung} r
 * @param {Map<string, number | null>} eingabe Konto-ID → Cent (null = ungültig)
 * @returns {Record<string, 'fehlt' | 'abweichung'>} leer = passt
 */
export function pruefeBestaende(r, eingabe) {
  /** @type {Record<string, 'fehlt' | 'abweichung'>} */
  const fehler = {};
  for (const k of r.konten) {
    const wert = eingabe.get(k.id);
    if (wert === null || wert === undefined) fehler[k.id] = 'fehlt';
    else if (wert !== k.ende) fehler[k.id] = 'abweichung';
  }
  return fehler;
}

/**
 * Funktion ohne Ergebnis aufrufen.
 * @param {Abfrage} client @param {string} name @param {object} args
 * @returns {Promise<true | Fehler>}
 */
async function aufruf(client, name, args) {
  if (!client.rpc) return { fehler: 'fehler' };
  const { error } = await client.rpc(name, args);
  return /** @type {true | Fehler} */ (ergebnis(error));
}

/**
 * Jahr abschließen (nur Kassenwart) mit den bestätigten Endbeständen.
 * @param {Abfrage} client @param {number} jahr @param {Map<string, number>} bestaende Konto-ID → Cent
 */
export const abschliessen = (client, jahr, bestaende) => aufruf(client, 'jahr_abschliessen', { jahr, bestaende: Object.fromEntries(bestaende) });

/** Wiederöffnen beantragen (Kassenwart) @param {Abfrage} client @param {number} jahr @param {string} grund */
export const oeffnenBeantragen = (client, jahr, grund) => aufruf(client, 'jahr_oeffnen_beantragen', { jahr, grund: grund.trim() });

/** Antrag zurücknehmen (Kassenwart) bzw. ablehnen (Vorsitz, Stellvertretung) @param {Abfrage} client @param {number} jahr */
export const oeffnenZuruecknehmen = (client, jahr) => aufruf(client, 'jahr_oeffnen_zuruecknehmen', { jahr });

/** Wiederöffnen freigeben (Vorsitz, Stellvertretung; nicht wer beantragt hat) @param {Abfrage} client @param {number} jahr */
export const oeffnenFreigeben = (client, jahr) => aufruf(client, 'jahr_oeffnen_freigeben', { jahr });

/**
 * Darf ich den Antrag freigeben? Vorsitz oder Stellvertretung, nicht wer beantragt hat (wie die Datenbank).
 * @param {Abschluss | undefined} a gültiger Abschluss
 * @param {string | null | undefined} ich eigenes Mitglied
 * @param {boolean} vorsitz Vorsitz oder Stellvertretung
 */
export const darfFreigeben = (a, ich, vorsitz) => vorsitz && !!ich && !!a?.oeffnen_beantragt_am && !a.wiedergeoeffnet_am && a.oeffnen_beantragt_von_mitglied !== ich;

/** Zelle für CSV (Semikolon, deutsch); Text beginnt nie – auch nach Leerraum – mit = + - @ (auch vollbreit): keine Formel in der Tabellenkalkulation @param {string | number} x */
function zelle(x) {
  if (typeof x === 'number') return (x / 100).toFixed(2).replace('.', ',');
  const t = /^[\s\u3000]*[=+\-@\uFF1D\uFF0B\uFF0D\uFF20]/.test(x) || /^[\t\r]/.test(x) ? `'${x}` : x;
  return /[";\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
}

/**
 * Buchungen eines Jahres als CSV (Semikolon, Komma als Dezimalzeichen, UTF-8 mit BOM für Excel), älteste zuerst.
 * Mit Gegenparteien – nur für Vorstand und Administrator, wie die Buchungen (ADR 0022).
 * @param {{ buchungen: Buchung[], konten: Konto[], kategorien: Kategorie[], belege: Map<string, { rueckzug_freigegeben_am: string | null }[]> }} kasse
 * @param {{ kopf: string[], arten: Record<Buchung['art'], string>, bereiche: Record<import('../regeln/kasse.js').Bereich, string> }} t Texte
 */
export function csv(kasse, t) {
  const konto = new Map(kasse.konten.map(k => [k.id, k.bezeichnung]));
  const kategorie = new Map(kasse.kategorien.map(k => [k.id, k]));
  const nummer = new Map(kasse.buchungen.map(b => [b.id, b.nummer]));
  const datum = (/** @type {string} */ d) => `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}`;
  const zeilen = [...kasse.buchungen].sort((a, b) => a.nummer.localeCompare(b.nummer, 'de', { numeric: true })).map(b => {
    const k = b.kategorie_id ? kategorie.get(b.kategorie_id) : undefined;
    return [b.nummer, datum(b.datum), konto.get(b.konto_id) ?? '', t.arten[b.art], b.betrag, k?.name ?? '', k ? t.bereiche[k.bereich] : '',
      b.gegenpartei ?? '', b.text, b.storno_von ? nummer.get(b.storno_von) ?? '' : '', b.storno_grund ?? '',
      String((kasse.belege.get(b.id) ?? []).filter(x => x.rueckzug_freigegeben_am === null).length)].map(x => zelle(x)).join(';');
  });
  return `\uFEFF${[t.kopf.map(zelle).join(';'), ...zeilen].join('\r\n')}\r\n`;
}
