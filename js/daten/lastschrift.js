/*
 * Lastschriftläufe (B5d, Mockup B5 S6–S9, ADR 0017): Beiträge eines Monats für die Lastschrift prüfen, Lauf anlegen,
 * SEPA-Datei (pain.008.001.08) im Browser erzeugen, Einzug gutschreiben, Rücklastschrift erfassen, Vorabinformation bei
 * Änderung eintragen. Ohne DOM, getestet. Nur der Kassenwart liest und schreibt (RLS); die Datenbank prüft dieselben
 * Bedingungen. Die App reicht nichts bei der Bank ein – die Datei lädt der Kassenwart im Online-Banking hoch.
 * Satzung: § 5 Abs. 3
 */
import { lastschriftHindernisse } from '../regeln/lastschrift.js';
import { ergebnis } from './beitraege.js';
import { letzteVorabinformation, normal } from './mandate.js';

/**
 * @typedef {import('./beitraege.js').Ergebnis} Ergebnis
 * @typedef {import('./beitraege.js').SollstellungZeile} SollstellungZeile
 * @typedef {import('./mandate.js').MandatZeile} MandatZeile
 * @typedef {import('./mandate.js').VorabZeile} VorabZeile
 * @typedef {{ id: string, monat: string, faellig_am: string, nachricht_id: string, erstellt_am: string,
 *   erstellt_von_mitglied: string | null, gutgeschrieben_am: string | null }} LaufZeile
 * @typedef {{ id: string, lauf_id: string, sollstellung_id: string, mandat_id: string, mitglied_id: string, betrag: number,
 *   end_to_end_id: string, zahlung_id: string | null, rueckgabe_am: string | null, rueckgabe_grund: string | null }} LastschriftZeile
 * @typedef {{ sollstellung_id: string, betrag: number, storniert_am: string | null }} ZahlungKurz
 * @typedef {{ lauf: LaufZeile | null, lastschriften: LastschriftZeile[], sollstellungen: SollstellungZeile[],
 *   zahlungen: ZahlungKurz[], mandate: MandatZeile[], vorab: VorabZeile[], ibans: Map<string, string>,
 *   bank: { iban: string | null, kontoinhaber: string | null, glaeubiger_id: string | null } }} LaufDaten
 * @typedef {ReturnType<typeof lastschriftHindernisse>[number]} Hindernis
 * @typedef {{ sollstellung: SollstellungZeile, offen: number, mandat: MandatZeile | null, hindernisse: Hindernis[],
 *   letzteVorab: { betrag: number, einzugsmonat: number, mitgeteiltAm: string } | null }} Kandidat
 * @typedef {{ from: (tabelle: string) => any, rpc?: (name: string, args: object) => any }} Abfrage
 */

/** Rückgabegründe aus dem Kontoauszug (ISO 20022), die der Dialog anbietet */
export const RUECKGABE_GRUENDE = /** @type {const} */ (['AC04', 'AM04', 'MD01', 'MD06', 'MS02', 'MS03']);
/** Bei diesen Gründen endet das Mandat (Konto erloschen, kein Mandat) – wie intern.ruecklastschrift_erfassen */
export const MANDAT_ENDET = new Set(['AC04', 'MD01']);

/** Erster und erster des Folgemonats @param {string} monat YYYY-MM */
function grenzen(monat) {
  const [j, m] = monat.split('-').map(Number);
  const folge = m === 12 ? `${j + 1}-01` : `${j}-${String(m + 1).padStart(2, '0')}`;
  return { von: `${monat}-01`, bis: `${folge}-01` };
}

/**
 * Alles für die Lastschrift eines Monats: gültiger Lauf mit Lastschriften, Sollstellungen mit Einzug im Monat und deren
 * Zahlungen, Mandate, Vorabinformationen und IBANs der Mitglieder, Bankverbindung und Gläubiger-ID des Vereins.
 * @param {Abfrage} client
 * @param {string} monat YYYY-MM
 * @returns {Promise<LaufDaten | null>} null bei Fehler
 */
export async function ladeLauf(client, monat) {
  const { von, bis } = grenzen(monat);
  const [l, s, b] = await Promise.all([
    client.from('lastschrift_laeufe').select('id, monat, faellig_am, nachricht_id, erstellt_am, erstellt_von_mitglied, gutgeschrieben_am')
      .eq('monat', von).is('verworfen_am', null).maybeSingle(),
    client.from('sollstellungen').select('id, mitglied_id, beitragsjahr_beginn, faellig_am, einzug_am, betrag, angelegt_am, storniert_am, storno_grund')
      .gte('einzug_am', von).lt('einzug_am', bis).is('storniert_am', null),
    client.from('verein_intern').select('iban, kontoinhaber, glaeubiger_id').maybeSingle(),
  ]);
  if (l.error || s.error || b.error) { console.warn('Lastschrift nicht geladen', (l.error ?? s.error ?? b.error).code); return null; }
  const sollstellungen = /** @type {SollstellungZeile[]} */ (s.data ?? []);
  const lauf = /** @type {LaufZeile | null} */ (l.data ?? null);
  const ls = lauf ? await client.from('lastschriften').select('id, lauf_id, sollstellung_id, mandat_id, mitglied_id, betrag, end_to_end_id, zahlung_id, rueckgabe_am, rueckgabe_grund').eq('lauf_id', lauf.id) : { data: [], error: null };
  if (ls.error) { console.warn('Lastschriften nicht geladen', ls.error.code); return null; }
  const lastschriften = /** @type {LastschriftZeile[]} */ (ls.data ?? []);
  const ids = [...new Set([...sollstellungen.map(x => x.mitglied_id), ...lastschriften.map(x => x.mitglied_id)])];
  const sIds = sollstellungen.map(x => x.id);
  if (ids.length === 0) return { lauf, lastschriften, sollstellungen, zahlungen: [], mandate: [], vorab: [], ibans: new Map(), bank: b.data ?? { iban: null, kontoinhaber: null, glaeubiger_id: null } };
  const [z, m, v, k] = await Promise.all([
    sIds.length ? client.from('zahlungen').select('sollstellung_id, betrag, storniert_am').in('sollstellung_id', sIds) : { data: [], error: null },
    client.from('mandate').select('id, mitglied_id, referenz, form, kontoinhaber, iban_kurz, erteilt_am, online_nachweis, gueltig_ab, letzter_einzug, beendet_am, ende_grund, erfasst_am, erfasst_von_mitglied').in('mitglied_id', ids),
    client.from('vorabinformationen').select('id, mandat_id, betrag, einzugsmonat, erster_einzug, mitgeteilt_am, form, erfasst_am').in('mitglied_id', ids),
    client.from('mandat_konten').select('mandat_id, iban').in('mitglied_id', ids),
  ]);
  const fehler = z.error ?? m.error ?? v.error ?? k.error;
  if (fehler) { console.warn('Lastschrift nicht geladen', fehler.code); return null; }
  return {
    lauf, lastschriften, sollstellungen, zahlungen: z.data ?? [], mandate: m.data ?? [], vorab: v.data ?? [],
    ibans: new Map((/** @type {{ mandat_id: string, iban: string }[]} */ (k.data ?? [])).map(x => [x.mandat_id, x.iban])),
    bank: b.data ?? { iban: null, kontoinhaber: null, glaeubiger_id: null },
  };
}

/**
 * Beiträge des Monats mit Zahlweise: Lastschrift (keine Hindernisse) oder Überweisung mit Grund (wie die Datenbank
 * beim Anlegen des Laufs).
 * Satzung: § 5 Abs. 3
 * @param {LaufDaten} d
 * @param {string} faelligAm Einzugstag
 * @param {string} heute
 * @returns {Kandidat[]}
 */
export function kandidaten(d, faelligAm, heute) {
  return d.sollstellungen.map(s => {
    const bezahlt = d.zahlungen.filter(z => z.sollstellung_id === s.id && z.storniert_am === null).reduce((x, z) => x + z.betrag, 0);
    const offen = s.betrag - bezahlt;
    const mandat = d.mandate.find(m => m.mitglied_id === s.mitglied_id && m.beendet_am === null) ?? null;
    const letzteVorab = mandat ? letzteVorabinformation(d.vorab, mandat.id) : null;
    const hindernisse = lastschriftHindernisse({ betrag: s.betrag, offen, einzugAm: s.einzug_am },
      mandat ? { gueltigAb: mandat.gueltig_ab, letzterEinzug: mandat.letzter_einzug, iban: d.ibans.has(mandat.id) } : null,
      letzteVorab, faelligAm, heute);
    return { sollstellung: s, offen, mandat, hindernisse, letzteVorab };
  });
}

/** Ist der Verein bereit für Lastschriften (Gläubiger-ID und IBAN)? @param {LaufDaten['bank']} bank */
export const vereinBereit = bank => Boolean(bank.iban && bank.glaeubiger_id);

/**
 * Lauf anlegen (Kassenwart): die Datenbank wählt die Lastschriften selbst aus.
 * @param {Abfrage} client
 * @param {string} monat YYYY-MM
 * @param {string} faelligAm
 * @returns {Promise<{ id: string } | { fehler: 'recht' | 'pruefung' | 'doppelt' | 'fehler' }>}
 */
export async function laufAnlegen(client, monat, faelligAm) {
  if (!client.rpc) return { fehler: 'fehler' };
  const { data, error } = await client.rpc('lastschriftlauf_anlegen', { monat: `${monat}-01`, faellig_am: faelligAm });
  if (error) return /** @type {{ fehler: 'recht' | 'pruefung' | 'doppelt' | 'fehler' }} */ (ergebnis(error));
  return { id: /** @type {string} */ (data) };
}

/**
 * Aufruf einer Funktion ohne Rückgabe.
 * @param {Abfrage} client @param {string} name @param {object} args
 * @returns {Promise<Ergebnis>}
 */
async function aufruf(client, name, args) {
  if (!client.rpc) return { fehler: 'fehler' };
  const { error } = await client.rpc(name, args);
  return ergebnis(error);
}

/** Lauf verwerfen (Datei nicht eingereicht) @param {Abfrage} client @param {string} lauf */
export const laufVerwerfen = (client, lauf) => aufruf(client, 'lastschriftlauf_verwerfen', { lauf });
/** Einzug gutgeschrieben: Zahlungen „Lastschrift“ zum Tag der Gutschrift @param {Abfrage} client @param {string} lauf @param {string} am */
export const gutschreiben = (client, lauf, am) => aufruf(client, 'lastschriftlauf_gutschreiben', { lauf, am });
/** Rücklastschrift erfassen @param {Abfrage} client @param {string} lastschrift @param {string} am @param {string} grund */
export const ruecklastschrift = (client, lastschrift, am, grund) => aufruf(client, 'ruecklastschrift_erfassen', { lastschrift, am, grund });

/**
 * Neue Vorabinformation per Brief oder E-Mail eintragen (bei Änderung von Betrag oder Einzugsmonat).
 * @param {Abfrage} client
 * @param {{ mandat_id: string, betrag: number, einzugsmonat: number, erster_einzug: string, mitgeteilt_am: string, form: 'brief' | 'email' }} zeile
 * @returns {Promise<Ergebnis>}
 */
export async function vorabEintragen(client, zeile) {
  const { error } = await client.from('vorabinformationen').insert(zeile);
  return ergebnis(error);
}

// ---------------------------------------------------------------------------------------------------------------
// SEPA-Datei pain.008.001.08 (SEPA-Basislastschrift, wiederkehrend; eine Sammellastschrift)
// ---------------------------------------------------------------------------------------------------------------

/** Umlaute und ß wie im Zahlungsverkehr üblich */
const UMSCHRIFT = /** @type {Record<string, string>} */ ({ 'ä': 'ae', 'ö': 'oe', 'ü': 'ue', 'Ä': 'Ae', 'Ö': 'Oe', 'Ü': 'Ue', 'ß': 'ss', '&': '+', '–': '-', '—': '-' });

/**
 * Text im SEPA-Zeichensatz (a–z, A–Z, 0–9, / - ? : ( ) . , ' + Leerzeichen): Umlaute umschreiben, Akzente entfernen,
 * Übriges als Leerzeichen; gekürzt.
 * @param {string} text
 * @param {number} laenge höchstens
 */
export function sepaText(text, laenge) {
  const t = text.replace(/[äöüÄÖÜß&–—]/g, z => UMSCHRIFT[z]).normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9/?:().,'+ -]/g, ' ').replace(/\s+/g, ' ').trim();
  return t.slice(0, laenge).trim();
}

/** Cent als „24.00“ @param {number} cent */
const betragXml = cent => `${Math.floor(cent / 100)}.${String(cent % 100).padStart(2, '0')}`;

/**
 * SEPA-Datei für einen Lauf. Eine PmtInf mit Sequenz RCUR (seit 2016 auch für den ersten Einzug), BIC nicht nötig
 * (IBAN-only). Inhalt deterministisch aus dem Lauf, damit „Erneut herunterladen“ dieselbe Datei liefert.
 * @param {{ nachrichtId: string, erstelltAm: string, faelligAm: string,
 *   glaeubiger: { name: string, iban: string, glaeubigerId: string },
 *   posten: { endToEndId: string, betrag: number, referenz: string, erteiltAm: string, kontoinhaber: string, iban: string, zweck: string }[] }} l
 * @returns {string} XML (UTF-8)
 */
export function sepaDatei(l) {
  const summe = l.posten.reduce((s, p) => s + p.betrag, 0);
  const name = sepaText(l.glaeubiger.name, 70);
  const zeit = l.erstelltAm.slice(0, 19);
  const posten = l.posten.map(p => `      <DrctDbtTxInf>
        <PmtId><EndToEndId>${sepaText(p.endToEndId, 35)}</EndToEndId></PmtId>
        <InstdAmt Ccy="EUR">${betragXml(p.betrag)}</InstdAmt>
        <DrctDbtTx><MndtRltdInf><MndtId>${sepaText(p.referenz, 35)}</MndtId><DtOfSgntr>${p.erteiltAm}</DtOfSgntr><AmdmntInd>false</AmdmntInd></MndtRltdInf></DrctDbtTx>
        <DbtrAgt><FinInstnId><Othr><Id>NOTPROVIDED</Id></Othr></FinInstnId></DbtrAgt>
        <Dbtr><Nm>${sepaText(p.kontoinhaber, 70)}</Nm></Dbtr>
        <DbtrAcct><Id><IBAN>${normal(p.iban)}</IBAN></Id></DbtrAcct>
        <RmtInf><Ustrd>${sepaText(p.zweck, 140)}</Ustrd></RmtInf>
      </DrctDbtTxInf>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<Document xmlns="urn:iso:std:iso:20022:tech:xsd:pain.008.001.08" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <CstmrDrctDbtInitn>
    <GrpHdr>
      <MsgId>${sepaText(l.nachrichtId, 35)}</MsgId>
      <CreDtTm>${zeit}</CreDtTm>
      <NbOfTxs>${l.posten.length}</NbOfTxs>
      <CtrlSum>${betragXml(summe)}</CtrlSum>
      <InitgPty><Nm>${name}</Nm></InitgPty>
    </GrpHdr>
    <PmtInf>
      <PmtInfId>${sepaText(`${l.nachrichtId}-1`, 35)}</PmtInfId>
      <PmtMtd>DD</PmtMtd>
      <BtchBookg>true</BtchBookg>
      <NbOfTxs>${l.posten.length}</NbOfTxs>
      <CtrlSum>${betragXml(summe)}</CtrlSum>
      <PmtTpInf><SvcLvl><Cd>SEPA</Cd></SvcLvl><LclInstrm><Cd>CORE</Cd></LclInstrm><SeqTp>RCUR</SeqTp></PmtTpInf>
      <ReqdColltnDt>${l.faelligAm}</ReqdColltnDt>
      <Cdtr><Nm>${name}</Nm></Cdtr>
      <CdtrAcct><Id><IBAN>${normal(l.glaeubiger.iban)}</IBAN></Id></CdtrAcct>
      <CdtrAgt><FinInstnId><Othr><Id>NOTPROVIDED</Id></Othr></FinInstnId></CdtrAgt>
      <ChrgBr>SLEV</ChrgBr>
      <CdtrSchmeId><Id><PrvtId><Othr><Id>${normal(l.glaeubiger.glaeubigerId)}</Id><SchmeNm><Prtry>SEPA</Prtry></SchmeNm></Othr></PrvtId></Id></CdtrSchmeId>
${posten}
    </PmtInf>
  </CstmrDrctDbtInitn>
</Document>
`;
}

/**
 * Posten der SEPA-Datei aus dem Lauf (Kontoinhaber vom Mandat, IBAN aus mandat_konten). null, wenn eine IBAN fehlt.
 * @param {LaufDaten} d
 * @param {(s: SollstellungZeile, referenz: string) => string} zweck Verwendungszweck je Sollstellung und Mandatsreferenz
 */
export function dateiPosten(d, zweck) {
  const posten = [];
  for (const l of d.lastschriften) {
    const m = d.mandate.find(x => x.id === l.mandat_id);
    const iban = d.ibans.get(l.mandat_id);
    const s = d.sollstellungen.find(x => x.id === l.sollstellung_id);
    if (!m || !iban || !m.referenz) return null;
    posten.push({ endToEndId: l.end_to_end_id, betrag: l.betrag, referenz: m.referenz, erteiltAm: m.erteilt_am, kontoinhaber: m.kontoinhaber, iban,
      zweck: s ? zweck(s, m.referenz) : l.end_to_end_id });
  }
  return posten;
}

/** Dateiname wie im Mockup: sepa-2027-03-fvs.xml @param {string} monat YYYY-MM */
export const dateiname = monat => `sepa-${monat}-fvs.xml`;
