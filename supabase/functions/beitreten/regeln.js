/*
 * Regeln der Edge Function `beitreten` (ADR 0012) – ohne Deno- und Netzwerkzugriff, damit sie mit Vitest getestet
 * werden können (tests/unit/beitreten.test.js). Prüfungen wie beim erfassten Antrag (pruefe in js/daten/mitglieder.js);
 * feste Werte, Begrenzung und Dubletten erledigt die Datenbankfunktion public.beitritt_anlegen.
 */

/** Größte angenommene Anfrage (Bytes) */
export const MAX_LAENGE = 4096;
/** Mindest-Ausfüllzeit in Sekunden – schneller füllen nur Bots aus */
export const MIN_DAUER = 5;
/** Höchster Beitrag je Beitragsjahr im öffentlichen Formular in Cent (10 000 €, Plausibilität, ADR 0014) */
export const MAX_BEITRAG = 1_000_000;
/** Fassung des Mandatstexts im Formular (js/texte.js, intern.mandat_fassung in der Datenbank) – ADR 0017 */
export const MANDAT_FASSUNG = 1;
/** Länder des SEPA-Raums (wie intern.sepa_land) */
const SEPA = new Set(['AD', 'AL', 'AT', 'BE', 'BG', 'CH', 'CY', 'CZ', 'DE', 'DK', 'EE', 'ES', 'FI', 'FR', 'GB', 'GI', 'GR', 'HR', 'HU', 'IE',
  'IS', 'IT', 'LI', 'LT', 'LU', 'LV', 'MC', 'MD', 'ME', 'MK', 'MT', 'NL', 'NO', 'PL', 'PT', 'RO', 'SE', 'SI', 'SK', 'SM', 'VA']);
/** Ursprünge, von denen die App die Funktion aufrufen darf (CORS), wenn ERLAUBTE_URSPRUENGE fehlt */
export const STANDARD_URSPRUENGE = ['https://fv-sternschnuppe.github.io', 'http://127.0.0.1:5173', 'http://localhost:5173'];

/** HTTP-Status je Ergebnis (Antworttexte ohne interne Details) */
export const STATUS = Object.freeze({
  'eingegangen': 201,
  'ungueltig': 400,
  'pruefung': 400,
  'beitrag-zu-niedrig': 400,
  'nicht-erlaubt': 405,
  'zu-gross': 413,
  'falscher-typ': 415,
  'zu-viele': 429,
  'fehler': 500,
});

/** Erlaubte Felder und ihr Typ */
const FELDER = Object.freeze({
  art: 'string', vorname: 'string', nachname: 'string', organisation: 'string', ansprechperson: 'string',
  strasse: 'string', plz: 'string', ort: 'string', email: 'string', telefon: 'string',
  volljaehrig: 'boolean', satzung: 'boolean', datenschutz: 'boolean', beitrag: 'number', website: 'string', dauer: 'number',
  kontoinhaber: 'string', iban: 'string', mandat: 'boolean', mandat_fassung: 'number',
});

/**
 * @typedef {{ art: 'natuerlich' | 'juristisch', vorname?: string, nachname?: string, organisation?: string,
 *   ansprechperson?: string, strasse: string, plz: string, ort: string, email: string, telefon?: string,
 *   volljaehrig?: boolean, satzung: boolean, datenschutz: boolean, beitrag: number, website?: string,
 *   dauer?: number, kontoinhaber: string, iban: string, mandat: boolean, mandat_fassung: number }} Formular  beitrag: je Beitragsjahr in Cent
 */

/**
 * Eingabe lesen: JSON-Objekt mit genau den Feldern des Formulars und passenden Typen (Werte prüft `pruefen`).
 * @param {string} text Rohinhalt der Anfrage
 * @returns {{ daten: Formular } | { fehler: 'ungueltig' | 'zu-gross' }}
 */
export function eingabe(text) {
  if (new TextEncoder().encode(text).length > MAX_LAENGE) return { fehler: 'zu-gross' };
  let daten;
  try { daten = JSON.parse(text); } catch { return { fehler: 'ungueltig' }; }
  if (!daten || typeof daten !== 'object' || Array.isArray(daten)) return { fehler: 'ungueltig' };
  for (const [feld, wert] of Object.entries(daten)) {
    const typ = /** @type {Record<string, string>} */ (FELDER)[feld];
    if (!typ || (wert !== null && typeof wert !== typ)) return { fehler: 'ungueltig' };
  }
  if ('dauer' in daten && (!Number.isInteger(daten.dauer) || daten.dauer < 0 || daten.dauer > 86400)) return { fehler: 'ungueltig' };
  return { daten: /** @type {Formular} */ (daten) };
}

/**
 * IBAN gültig und aus dem SEPA-Raum (wie intern.iban_gueltig und intern.sepa_land): Aufbau, Länge für DE, Prüfziffer.
 * @param {string} eingabe
 */
export function ibanOk(eingabe) {
  const iban = eingabe.replace(/\s/g, '').toUpperCase();
  if (!/^[A-Z]{2}[0-9]{2}[A-Z0-9]{11,30}$/.test(iban) || (iban.startsWith('DE') && iban.length !== 22) || !SEPA.has(iban.slice(0, 2))) return false;
  let rest = 0;
  for (const z of iban.slice(4) + iban.slice(0, 4)) {
    for (const ziffer of /[0-9]/.test(z) ? z : String(z.charCodeAt(0) - 55)) rest = (rest * 10 + Number(ziffer)) % 97;
  }
  return rest === 1;
}

/** Wert als getrimmter Text */
const t = (/** @type {unknown} */ w) => typeof w === 'string' ? w.trim() : '';

/**
 * Felder prüfen – wie `pruefe` in js/daten/mitglieder.js, dazu: E-Mail Pflicht, natürliche Person nur volljährig
 * (Minderjährige auf Papier), Satzung anerkannt und Datenschutzhinweise bestätigt (Mockup M6), Beitrag je
 * Beitragsjahr als ganze Cent bis MAX_BEITRAG (Mockup B2c; den Mindestbeitrag prüft die Datenbank, ADR 0014),
 * Online-Mandat Pflicht (Mockup B5, ADR 0017): Kontoinhaber, IBAN (Prüfziffer, SEPA-Raum), Erklärung, aktuelle Fassung.
 * Satzung: § 4 Abs. 1, § 5 Abs. 1
 * @param {Formular} d
 * @returns {string[]} Namen der fehlerhaften Felder (leer = in Ordnung)
 */
export function pruefen(d) {
  /** @type {string[]} */
  const fehler = [];
  const laenge = (/** @type {string} */ feld, /** @type {number} */ max, pflicht = true) => {
    const w = t(/** @type {any} */ (d)[feld]);
    if ((pflicht && !w) || w.length > max) fehler.push(feld);
  };
  if (d.art !== 'natuerlich' && d.art !== 'juristisch') return ['art'];
  if (d.art === 'natuerlich') {
    laenge('vorname', 100);
    laenge('nachname', 100);
    if (d.volljaehrig !== true) fehler.push('volljaehrig');
  } else {
    laenge('organisation', 200);
    laenge('ansprechperson', 200, false);
  }
  laenge('strasse', 200);
  if (!/^[0-9]{5}$/.test(t(d.plz))) fehler.push('plz');
  laenge('ort', 100);
  const email = t(d.email);
  if (!email || email.length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) fehler.push('email');
  if (t(d.telefon) && !/^\+?[0-9(][0-9 /()-]{2,29}$/.test(t(d.telefon))) fehler.push('telefon');
  if (d.satzung !== true) fehler.push('satzung');
  if (d.datenschutz !== true) fehler.push('datenschutz');
  if (!Number.isInteger(d.beitrag) || d.beitrag < 1 || d.beitrag > MAX_BEITRAG) fehler.push('beitrag');
  const inhaber = t(d.kontoinhaber);
  // eslint-disable-next-line no-control-regex
  if (!inhaber || inhaber.length > 70 || /[\u0000-\u001f\u007f]/.test(inhaber)) fehler.push('kontoinhaber');
  if (!ibanOk(t(d.iban))) fehler.push('iban');
  if (d.mandat !== true) fehler.push('mandat');
  if (d.mandat_fassung !== MANDAT_FASSUNG) fehler.push('mandat_fassung');
  return fehler;
}

/**
 * Schutz vor Bots: verstecktes Feld gefüllt oder zu schnell ausgefüllt → so tun, als wäre alles gut.
 * @param {Formular} d
 */
export const schutzAusgeloest = d => t(d.website) !== '' || (d.dauer ?? 0) < MIN_DAUER;

/**
 * Nur die Felder des Antrags (ohne Schutzfelder) für die Datenbank.
 * @param {Formular} d
 */
export function antrag(d) {
  const rest = { ...d };
  delete rest.website;
  delete rest.dauer;
  return rest;
}

/**
 * Absenderadresse aus `X-Forwarded-For`. Welche Stelle vertrauenswürdig ist, hängt vom Hosting ab (ADR 0012): `stelle`
 * zählt von rechts (1 = letzter Eintrag); 0 nimmt den ersten (vom Absender fälschbar – die Gesamtgrenzen tragen den
 * Schutz). Ohne Adresse: null.
 * @param {string | null} kopf
 * @param {number} stelle
 */
export function absenderAdresse(kopf, stelle = 0) {
  const liste = (kopf ?? '').split(',').map(s => s.trim()).filter(Boolean);
  const wert = stelle > 0 ? liste[liste.length - stelle] : liste[0];
  return wert ?? null;
}

/**
 * Adresse vereinheitlichen: IPv4 wie sie ist, IPv6 nur das /64-Präfix (ein Anschluss hat meist ein ganzes /64).
 * @param {string} adresse
 * @returns {string | null} null, wenn keine gültige Adresse
 */
export function adressteil(adresse) {
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(adresse)) return adresse;
  const a = adresse.replace(/^\[|\]$/g, '').split('%')[0].toLowerCase();
  if (!/^[0-9a-f:]+$/.test(a) || !a.includes(':')) return null;
  const [links, rechts, zuviel] = a.split('::');
  if (zuviel !== undefined) return null;
  const l = links ? links.split(':') : [];
  const r = rechts !== undefined && rechts ? rechts.split(':') : [];
  const fehlend = 8 - l.length - r.length;
  if (rechts === undefined ? fehlend !== 0 : fehlend < 1) return null;
  const teile = [...l, ...Array(rechts === undefined ? 0 : fehlend).fill('0'), ...r];
  if (teile.some(x => x.length === 0 || x.length > 4)) return null;
  return teile.slice(0, 4).map(x => parseInt(x, 16).toString(16)).join(':') + '::/64';
}

/**
 * Absender als Hash (SHA-256, hex) aus Adressteil, Datum und Salz – das Salz wechselt so täglich, die Adresse wird
 * nie gespeichert. Ohne Adresse: 'unbekannt' (gemeinsamer Absender).
 * @param {string | null} adresse
 * @param {string} datum YYYY-MM-DD
 * @param {string} salz
 */
export async function absenderHash(adresse, datum, salz) {
  const teil = adresse ? adressteil(adresse) : null;
  if (!teil) return 'unbekannt';
  const daten = new TextEncoder().encode(`${salz}|${datum}|${teil}`);
  const hash = await crypto.subtle.digest('SHA-256', daten);
  return [...new Uint8Array(hash)].map(b => b.toString(16).padStart(2, '0')).join('');
}

/**
 * @typedef {{ anlegen: (eingabe: object | null) => Promise<string> }} Dienste
 *   anlegen: public.beitritt_anlegen mit dem Absender; null = nur zählen
 */

/**
 * Ablauf: jeder Aufruf zählt (auch ungültige und Bots); nur geprüfte Anträge werden angelegt. Gleiche Antwort bei
 * Erfolg, Dublette und Bot.
 * @param {Dienste} d
 * @param {string} text
 * @returns {Promise<{ status: number, inhalt: object }>}
 */
export async function ablauf(d, text) {
  const e = eingabe(text);
  if ('fehler' in e) {
    if (e.fehler === 'zu-gross') return antwort('zu-gross');
    return (await d.anlegen(null)) === 'zu-viele' ? antwort('zu-viele') : antwort('ungueltig');
  }
  const felder = pruefen(e.daten);
  if (schutzAusgeloest(e.daten)) {
    return (await d.anlegen(null)) === 'zu-viele' ? antwort('zu-viele') : antwort('eingegangen');
  }
  if (felder.length) {
    return (await d.anlegen(null)) === 'zu-viele' ? antwort('zu-viele') : { status: STATUS.pruefung, inhalt: { fehler: 'pruefung', felder } };
  }
  const ergebnis = await d.anlegen(antrag(e.daten));
  if (ergebnis === 'zu-viele') return antwort('zu-viele');
  // unter dem Mindestbeitrag (gezählt, nichts angelegt): eigener fester Code, das Formular lädt den Mindestbeitrag neu
  if (ergebnis === 'beitrag-zu-niedrig') return antwort('beitrag-zu-niedrig');
  if (ergebnis !== 'eingegangen') throw new Error('unerwartetes Ergebnis');
  return antwort('eingegangen');
}

/** @param {keyof typeof STATUS} art */
export function antwort(art) {
  return { status: STATUS[art], inhalt: art === 'eingegangen' ? { ergebnis: art } : { fehler: art } };
}

/**
 * CORS-Kopfzeilen: nur für erlaubte Ursprünge (ohne die Liste preiszugeben).
 * @param {string | null} ursprung
 * @param {string[]} erlaubt
 * @returns {Record<string, string>}
 */
export function cors(ursprung, erlaubt) {
  const kopf = { 'Vary': 'Origin' };
  if (ursprung && erlaubt.includes(ursprung)) {
    Object.assign(kopf, {
      'Access-Control-Allow-Origin': ursprung,
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
      'Access-Control-Max-Age': '600',
    });
  }
  return kopf;
}

/**
 * Liste erlaubter Ursprünge aus der Umgebungsvariable (kommagetrennt).
 * @param {string | undefined} wert
 */
export function ursprungsliste(wert) {
  const liste = (wert ?? '').split(',').map(s => s.trim()).filter(Boolean);
  return liste.length ? liste : STANDARD_URSPRUENGE;
}

/**
 * Ist der Inhaltstyp JSON? (einfache Formular-POSTs fremder Seiten haben einen anderen)
 * @param {string | null} typ
 */
export const istJson = typ => (typ ?? '').split(';')[0].trim().toLowerCase() === 'application/json';

/**
 * Datum YYYY-MM-DD in Europe/Berlin.
 * @param {Date} zeitpunkt
 */
export function heuteBerlin(zeitpunkt) {
  return new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Europe/Berlin' }).format(zeitpunkt);
}
