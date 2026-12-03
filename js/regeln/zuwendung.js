/*
 * Zuwendungsbestätigungen (S2a, ADR 0025): Art aus den Posten, zulässige Zuwendungen, Gültigkeit des Bescheids
 * (§ 63 Abs. 5 AO), vereinfachter Nachweis (§ 50 Abs. 4 EStDV), Betrag in Worten. Reine Funktionen ohne DOM; Beträge in
 * Cent, Datum als JJJJ-MM-TT. Die Datenbank prüft dasselbe (intern.bestaetigung_erstellen). Form, Nummer und
 * Gültigkeit folgen aus dem Steuerrecht, nicht aus der Satzung; bestätigt werden Zuwendungen für den Satzungszweck.
 */

/**
 * @typedef {{ art: 'geld' | 'sach' | 'beitrag', datum: string, betrag: number }} Posten
 * @typedef {{ art: 'freistellung' | 'feststellung', datum: string, erfasst_am?: string }} BescheidKurz
 */

/**
 * Art der Bestätigung aus den gewählten Zuwendungen (Spenden und Beiträge als Mittel des Vereins): eine Sachzuwendung →
 * `sach` (immer allein), eine Geldzuwendung oder ein Beitrag → `einzel`, mehrere aus einem Kalenderjahr → `sammel`; die
 * Formen selbst folgen aus den amtlichen Mustern.
 * Satzung: § 2 Abs. 2 a
 * @param {Posten[]} posten
 * @returns {{ art: 'einzel' | 'sammel' | 'sach' } | { hindernis: 'leer' | 'sach' | 'jahr' }}
 */
export function bestaetigungsArt(posten) {
  if (posten.length === 0) return { hindernis: 'leer' };
  if (posten.some(p => p.art === 'sach') && posten.length > 1) return { hindernis: 'sach' };
  if (new Set(posten.map(p => p.datum.slice(0, 4))).size > 1) return { hindernis: 'jahr' };
  return { art: posten[0].art === 'sach' ? 'sach' : posten.length === 1 ? 'einzel' : 'sammel' };
}

/**
 * Lässt sich eine Spende bestätigen? Nicht storniert, mit Spender (nicht anonym), ohne Verzicht und noch auf keiner
 * gültigen Bestätigung.
 * Satzung: § 2 Abs. 2 a
 * @param {{ id: string, spender_id: string | null, storniert_am: string | null, verzicht_bestaetigung: boolean }} s
 * @param {Set<string>} bestaetigt IDs der Spenden auf einer gültigen Bestätigung
 * @returns {null | 'storniert' | 'anonym' | 'verzicht' | 'bestaetigt'} null = ja
 */
export function spendeHindernis(s, bestaetigt) {
  if (s.storniert_am) return 'storniert';
  if (!s.spender_id) return 'anonym';
  if (s.verzicht_bestaetigung) return 'verzicht';
  return bestaetigt.has(s.id) ? 'bestaetigt' : null;
}

/**
 * Lässt sich ein Mitgliedsbeitrag (Zahlung) für diesen Spender bestätigen (nur auf Wunsch, F50)? Nur eine nicht
 * stornierte Zahlung des Mitglieds, mit dem der Spender verknüpft ist, noch auf keiner gültigen Bestätigung.
 * Satzung: § 2 Abs. 2 a, § 4 Abs. 8
 * @param {{ id: string, mitglied_id: string, storniert_am: string | null }} z
 * @param {{ mitglied_id: string | null }} spender
 * @param {Set<string>} bestaetigt IDs der Zahlungen auf einer gültigen Bestätigung
 * @returns {null | 'storniert' | 'mitglied' | 'bestaetigt'} null = ja
 */
export function beitragHindernis(z, spender, bestaetigt) {
  if (z.storniert_am) return 'storniert';
  if (!spender.mitglied_id || spender.mitglied_id !== z.mitglied_id) return 'mitglied';
  return bestaetigt.has(z.id) ? 'bestaetigt' : null;
}

/**
 * Wer eine Bestätigung unterschreiben darf (F49): der Kassenwart, vertretungsweise der Vorsitz – jeweils mit dem Amt am
 * Ausstellungstag. Gesetzliche Vertreter sind Vorsitz und stellv. Vorsitz (§ 7 Abs. 1); der Kassenwart unterschreibt als
 * Vorstandsmitglied im Auftrag des Vorstands (Vollmacht klärt der Vorstand, Konzept F49).
 * Satzung: § 7 Abs. 1
 */
export const UNTERZEICHNER = /** @type {const} */ (['kassenwart', 'vorsitz']);

/**
 * Darf das Amt unterschreiben, und ist es am Ausstellungstag besetzt?
 * Satzung: § 7 Abs. 1
 * @param {string} amt
 * @param {{ amt: string, von: string, bis: string | null }[]} aemter
 * @param {string} tag
 * @returns {null | 'amt' | 'unbesetzt'} null = ja
 */
export function unterzeichnerHindernis(amt, aemter, tag) {
  if (!(/** @type {readonly string[]} */ (UNTERZEICHNER)).includes(amt)) return 'amt';
  return aemter.some(a => a.amt === amt && a.von <= tag && (!a.bis || a.bis >= tag)) ? null : 'unbesetzt';
}

/**
 * IDs der Spenden bzw. Zahlungen auf einer gültigen (aktiven) Bestätigung.
 * @param {{ spende_id: string | null, zahlung_id: string | null, aktiv: boolean }[]} posten
 */
export function bestaetigteIds(posten) {
  const aktiv = posten.filter(p => p.aktiv);
  return {
    spenden: new Set(aktiv.flatMap(p => (p.spende_id ? [p.spende_id] : []))),
    zahlungen: new Set(aktiv.flatMap(p => (p.zahlung_id ? [p.zahlung_id] : []))),
  };
}

/**
 * Bis wann ein Bescheid für neue Bestätigungen reicht (§ 63 Abs. 5 AO): Freistellungsbescheid 5, Feststellung nach
 * § 60a AO 3 Jahre nach seinem Datum (29. 2. → 28. 2., wie in der Datenbank).
 * @param {'freistellung' | 'feststellung'} art
 * @param {string} datum
 */
export function bescheidGueltigBis(art, datum) {
  const jahr = Number(datum.slice(0, 4)) + (art === 'freistellung' ? 5 : 3);
  const rest = datum.slice(5) === '02-29' && !schaltjahr(jahr) ? '02-28' : datum.slice(5);
  return `${jahr}-${rest}`;
}

/** @param {number} j */
const schaltjahr = j => (j % 4 === 0 && j % 100 !== 0) || j % 400 === 0;

/**
 * Der Bescheid, der an einem Tag gilt: der jüngste mit Datum bis zu diesem Tag.
 * @template {BescheidKurz} B
 * @param {B[]} bescheide
 * @param {string} tag
 * @returns {B | null}
 */
export function bescheidAm(bescheide, tag) {
  return bescheide.filter(b => b.datum <= tag)
    .sort((a, b) => b.datum.localeCompare(a.datum) || (b.erfasst_am ?? '').localeCompare(a.erfasst_am ?? ''))[0] ?? null;
}

/**
 * Stand des Bescheids an einem Tag: fehlt, abgelaufen (keine neuen Bestätigungen), bald (die letzten 6 Monate – die
 * Oberfläche warnt) oder gültig.
 * @param {BescheidKurz | null} bescheid
 * @param {string} heute
 * @returns {{ stand: 'fehlt' } | { stand: 'gueltig' | 'bald' | 'abgelaufen', bis: string }}
 */
export function bescheidStand(bescheid, heute) {
  if (!bescheid) return { stand: 'fehlt' };
  const bis = bescheidGueltigBis(bescheid.art, bescheid.datum);
  if (heute > bis) return { stand: 'abgelaufen', bis };
  const [j, m] = [Number(heute.slice(0, 4)), Number(heute.slice(5, 7)) + 6];
  const warnAb = `${j + Math.floor((m - 1) / 12)}-${String(((m - 1) % 12) + 1).padStart(2, '0')}${heute.slice(7)}`;
  return { stand: warnAb > bis ? 'bald' : 'gueltig', bis };
}

/**
 * Vereinfachter Nachweis (§ 50 Abs. 4 EStDV): bis 300 € genügt der Kontoauszug; eine Bestätigung gibt es trotzdem auf
 * Wunsch.
 * @param {number} cent
 */
export const vereinfachterNachweis = cent => cent <= 30000;

const EINER = ['', 'ein', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwölf', 'dreizehn', 'vierzehn',
  'fünfzehn', 'sechzehn', 'siebzehn', 'achtzehn', 'neunzehn'];
const ZEHNER = ['', '', 'zwanzig', 'dreißig', 'vierzig', 'fünfzig', 'sechzig', 'siebzig', 'achtzig', 'neunzig'];

/** Zahl 1–999 in Worten (Einer als „ein“, für Zusammensetzungen) @param {number} n */
function bisTausend(n) {
  const h = Math.floor(n / 100);
  const r = n % 100;
  const hundert = h ? `${EINER[h]}hundert` : '';
  if (r < 20) return hundert + EINER[r];
  const e = r % 10;
  return hundert + (e ? `${EINER[e]}und` : '') + ZEHNER[Math.floor(r / 10)];
}

/** Ganze Zahl 0 – 999 999 999 in Worten („einhundert“, „eintausend“, „eine Million“, „einhunderteins“) @param {number} n */
function zahlInWorten(n) {
  if (n === 0) return 'null';
  const mio = Math.floor(n / 1e6);
  const tsd = Math.floor((n % 1e6) / 1000);
  const rest = n % 1000;
  const teile = [];
  if (mio) teile.push(mio === 1 ? 'eine Million' : `${bisTausend(mio)} Millionen`);
  // am Ende „eins“ („einhunderteins“), sonst „ein“
  const klein = (tsd ? `${bisTausend(tsd)}tausend` : '') + (rest ? bisTausend(rest) + (rest % 100 === 1 ? 's' : '') : '');
  if (klein) teile.push(klein);
  return teile.join(' ');
}

/**
 * Betrag in Buchstaben für die Bestätigung, z. B. 42500 → „vierhundertfünfundzwanzig Euro“, 1050 → „zehn Euro und
 * fünfzig Cent“; Hunderter und Tausender mit „ein“ („einhundert“), damit nichts vorangestellt werden kann.
 * @param {number} cent ganze Cent, 0 bis unter 1 Milliarde Euro
 */
export function inWorten(cent) {
  if (!Number.isInteger(cent) || cent < 0 || cent >= 1e11) throw new RangeError('Betrag außerhalb des Bereichs');
  const euro = Math.floor(cent / 100);
  const c = cent % 100;
  const e = euro === 1 ? 'ein Euro' : `${zahlInWorten(euro)} Euro`;
  if (!c) return e;
  return `${e} und ${c === 1 ? 'ein Cent' : `${zahlInWorten(c)} Cent`}`;
}
