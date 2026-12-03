/*
 * SEPA-Lastschrift (B5b, Mockup B5, ADR 0017): Einstellungen → Verein (Bankverbindung, Gläubiger-ID), Lastschriftmandat
 * am Mitglied mit Hinweisen, Mandat erfassen, Kontoverbindung ändern, Mandat beenden, Mandatsformular zum Drucken. Die
 * vollständige IBAN sieht nur der Kassenwart (die Datenbank liefert sie sonst nicht); Mandate pflegt nur er.
 * Satzung: § 4 Abs. 2 und 9, § 5 Abs. 3
 */
import { useEffect, useState } from 'preact/hooks';
import { euro, ladeBeitragVon, ladeMindestbeitrag } from '../daten/beitraege.js';
import { ibanAnzeige } from '../daten/mahnungen.js';
import {
  glaeubigerIdGueltig, ladeMandate, ladeVereinBank, mandatBeenden, mandatErfassen, mandatHinweise, normal, offenesMandat,
  pruefeBank, pruefeMandat, referenzReservieren, vereinBankSpeichern, vorabFuerFormular,
} from '../daten/mandate.js';
import { ladeMitglied, ladeNamen } from '../daten/mitglieder.js';
import { darfMandate, darfVereinBank } from '../daten/rolle.js';
import { supabase } from '../daten/supabase.js';
import { plusMonate } from '../regeln/beitrag.js';
import { ersterEinzug } from '../regeln/lastschrift.js';
import { adresse } from '../route.js';
import { Texte } from '../texte.js';
import { datumIso, datumKurz } from '../zeit.js';
import { rolle, vereinStatus } from './core.js';
import { Dialog, DFeld } from './dialog.jsx';
import { Icon } from './icons.jsx';
import { SteuerBox } from './zuwendung.jsx';

const L = Texte.lastschrift;
const MONATE = Texte.beitraege.monate;
const heute = () => datumIso(new Date());
/** @typedef {import('../daten/mandate.js').MandatZeile} MandatZeile */
/** @typedef {import('../daten/mitglieder.js').Mitglied} Mitglied */
/** @typedef {NonNullable<Awaited<ReturnType<typeof ladeVereinBank>>>} Bank */

/** Vereinsname aus den Stammdaten */
const vereinName = () => (vereinStatus.value.zustand === 'verbunden' ? vereinStatus.value.verein.name : null) ?? Texte.verein;

/** Reiter der Einstellungen @param {{ aktiv: 'konten' | 'verein' }} props */
export function EinstellungenReiter({ aktiv }) {
  const T = Texte.einstellungen;
  return (
    <nav class="reiter" aria-label={T.titel}>
      <a href={adresse('einstellungen')} aria-current={aktiv === 'konten' ? 'page' : undefined}>{T.reiterKonten}</a>
      <a href={adresse('einstellungen/verein')} aria-current={aktiv === 'verein' ? 'page' : undefined}>{T.reiterVerein}</a>
    </nav>
  );
}

/** Einstellungen → Verein (Mockup B5, S1, S2, S19) */
export function VereinEinstellungen() {
  const T = Texte.einstellungen;
  const [bank, setBank] = useState(/** @type {Bank | null | 'laedt'} */ ('laedt'));
  const [bearbeiten, setBearbeiten] = useState(false);
  const laden = () => {
    const client = supabase();
    if (!client) { setBank(null); return; }
    ladeVereinBank(client).then(setBank);
  };
  useEffect(laden, []);
  const kopf = <>
    <div class="pfad">{T.titel} › {T.reiterVerein}</div>
    <div class="seitentitel"><h1>{T.titel}</h1></div>
    <EinstellungenReiter aktiv="verein" />
  </>;
  if (bank === 'laedt') return <>{kopf}<p class="leise" role="status">{L.laedt}</p></>;
  if (bank === null) return <>{kopf}<div class="meldung fehler" role="alert"><Icon name="warnung" /><span>{L.ladeFehler}</span></div></>;
  const darf = darfVereinBank(rolle.value);
  const bereit = Boolean(bank.iban && bank.glaeubiger_id);
  const knopf = darf && <div class="knoepfe-reihe"><button type="button" class="knopf sekundaer klein" onClick={() => setBearbeiten(true)}><Icon name="stift" />{L.bearbeiten}</button></div>;
  return (
    <>
      {kopf}
      <div class="grid2">
        <section class="box" aria-labelledby="bank-titel"><h2 id="bank-titel"><Icon name="bank" />{L.bankTitel}</h2><dl>
          <dt>{L.kontoinhaber}</dt><dd>{bank.kontoinhaber ?? <span class="leise">{L.nameDesVereins}</span>}</dd>
          <dt>{L.iban}</dt><dd>{bank.iban ? <span class="iban">{ibanAnzeige(bank.iban)}</span> : <span class="leise">{L.nichtEingetragen}</span>}</dd>
          <dt>{L.kreditinstitut}</dt><dd>{bank.kreditinstitut ?? <span class="leise">{L.nichtAngegeben}</span>}</dd>
          <dt>{L.verwendetIn}</dt><dd>{L.verwendetText}</dd>
        </dl>{knopf}</section>
        <section class="box" aria-labelledby="sepa-titel"><h2 id="sepa-titel">{L.sepaTitel}</h2><dl>
          <dt>{L.glaeubigerId}</dt><dd>{bank.glaeubiger_id ? <><span class="iban">{bank.glaeubiger_id}</span><span class="unterzeile">{L.vonBundesbank}</span></> : <span class="leise">{L.nichtEingetragen}</span>}</dd>
          {bereit && <><dt>{L.verfahren}</dt><dd>{L.verfahrenText}</dd><dt>{L.vorab}</dt><dd>{L.vorabText}</dd></>}
          <dt>{L.moeglich}</dt><dd>{bereit ? <span class="status ok"><Icon name="ok" />{L.bereit}</span> : <span class="status keins"><Icon name="strich" />{L.nochNicht}</span>}</dd>
        </dl>
          {!bank.glaeubiger_id && <p class="leise klein-text">{L.ohneGlaeubiger}</p>}
          {knopf}</section>
        <SteuerBox />
      </div>
      <p class="leise klein-text">{L.rechteHinweis}</p>
      {bearbeiten && <BankDialog bank={bank} fertig={ok => { setBearbeiten(false); if (ok) laden(); }} />}
    </>
  );
}

/** Bankverbindung und Gläubiger-ID bearbeiten (Mockup B5, S2) @param {{ bank: Bank, fertig: (ok: boolean) => void }} props */
function BankDialog({ bank, fertig }) {
  const D = L.bankDialog;
  const [f, setF] = useState({ kontoinhaber: bank.kontoinhaber ?? '', iban: bank.iban ? ibanAnzeige(bank.iban) : '', kreditinstitut: bank.kreditinstitut ?? '', glaeubiger_id: bank.glaeubiger_id ?? '' });
  const [fehler, setFehler] = useState(/** @type {string | null} */ (null));
  const [sendet, setSendet] = useState(false);
  const p = pruefeBank(f);
  /** @param {'kontoinhaber' | 'iban' | 'kreditinstitut' | 'glaeubiger_id'} feld @param {string} label @param {string} [hilfe] */
  const feld = (feld, label, hilfe) => (
    <DFeld id={`bank-${feld}`} label={label} hilfe={p[feld] ? undefined : hilfe}>
      <input id={`bank-${feld}`} value={f[feld]} class={p[feld] ? 'fehler' : undefined} aria-invalid={p[feld] ? 'true' : undefined}
        aria-describedby={p[feld] ? `bank-${feld}-fehler` : hilfe ? `bank-${feld}-hilfe` : undefined} onInput={e => setF({ ...f, [feld]: e.currentTarget.value })} />
      {p[feld] && <span class="fehlertext" id={`bank-${feld}-fehler`}><Icon name="warnung" />{D.fehler[/** @type {'format' | 'pruefziffer' | 'lang'} */ (p[feld])]}</span>}
    </DFeld>
  );
  return (
    <Dialog titel={D.titel} id="bank-titel-dialog" knopf={D.speichern} fehler={fehler} sendet={sendet} gesperrt={Object.keys(p).length > 0} fertig={fertig}
      absenden={async () => {
        const client = supabase();
        if (!client || Object.keys(p).length > 0) return;
        setSendet(true);
        /** @param {string} t */
        const leer = t => t.trim() || null;
        const e = await vereinBankSpeichern(client, {
          kontoinhaber: leer(f.kontoinhaber), iban: leer(normal(f.iban)), kreditinstitut: leer(f.kreditinstitut), glaeubiger_id: leer(normal(f.glaeubiger_id)),
        });
        setSendet(false);
        if (e === true) fertig(true); else setFehler(L.fehler[e.fehler]);
      }}>
      {feld('kontoinhaber', L.kontoinhaber, D.kontoinhaberHilfe)}
      {feld('iban', L.iban, D.ibanHilfe)}
      {feld('kreditinstitut', L.kreditinstitut)}
      {feld('glaeubiger_id', L.glaeubigerId, D.glaeubigerHilfe)}
      <p class="leise klein-text">{D.hinweis}</p>
    </Dialog>
  );
}

/** IBAN: vollständig (Kassenwart) oder gekürzt @param {{ m: MandatZeile, ibans: Map<string, string> }} props */
function Iban({ m, ibans }) {
  const voll = ibans.get(m.id);
  return voll ? <span class="iban">{ibanAnzeige(voll)}</span> : <><span class="iban">{m.iban_kurz}</span><span class="unterzeile">{L.nurKassenwart}</span></>;
}

/**
 * Lastschriftmandat am Mitglied (Mockup B5, S3, S10, S15–S18) – im Kasten „Beitrag“.
 * @param {{ m: Mitglied }} props
 */
export function MandatAmMitglied({ m }) {
  const [stand, setStand] = useState(/** @type {(NonNullable<Awaited<ReturnType<typeof ladeMandate>>> & { namen: Map<string, string> }) | null | 'laedt'} */ ('laedt'));
  const [dialog, setDialog] = useState(/** @type {'erfassen' | 'aendern' | 'beenden' | null} */ (null));
  const [erfasst, setErfasst] = useState(/** @type {string | null} */ (null));
  const laden = () => {
    const client = supabase();
    if (!client) { setStand(null); return; }
    ladeMandate(client, m.id).then(async d => {
      if (!d) { setStand(null); return; }
      const namen = await ladeNamen(client, /** @type {string[]} */ ([...new Set(d.mandate.map(x => x.erfasst_von_mitglied).filter(x => x !== null))]));
      setStand({ ...d, namen });
    });
  };
  useEffect(laden, [m.id]);
  if (stand === 'laedt') return <p class="leise klein-text">{L.laedt}</p>;
  if (stand === null) return <p class="leise klein-text">{L.ladeFehler}</p>;
  const h = heute();
  const darf = darfMandate(rolle.value);
  const offen = offenesMandat(stand.mandate);
  const frueher = stand.mandate.filter(x => x.beendet_am !== null);
  const vorab = offen ? stand.vorab.filter(v => v.mandat_id === offen.id).sort((a, b) => b.mitgeteilt_am.localeCompare(a.mitgeteilt_am) || b.erfasst_am.localeCompare(a.erfasst_am))[0] : undefined;
  const hinweise = offen ? mandatHinweise(offen, stand.vorab, h) : null;
  const aktiv = m.eingetreten_am !== null && (m.ausgetreten_am === null || m.ausgetreten_am >= h);
  return (
    <div class="mandat-am-mitglied">
      <dl>
        <dt>{L.zahlweise}</dt>
        <dd>{offen && !hinweise?.verfallen ? <b>{L.lastschrift}</b> : <>{L.ueberweisung}{!offen && <span class="unterzeile">{L.keinMandat}</span>}</>}</dd>
      </dl>
      {erfasst && <div class="meldung ok" role="status"><Icon name="ok" /><span>{L.erfasst(erfasst)}</span></div>}
      {offen && <>
        <h3>{L.mandatTitel}</h3>
        {hinweise?.verfallen && <div class="kasten-warnung" role="status"><Icon name="warnung" /><span><b>{L.verfallenTitel}</b> {L.verfallenText(datumKurz(/** @type {string} */ (offen.letzter_einzug ?? offen.gueltig_ab)))}</span></div>}
        {hinweise?.zuKnapp && <div class="kasten-info" role="status"><Icon name="info" /><span>{L.zuKnapp(datumKurz(offen.erteilt_am), datumKurz(hinweise.zuKnapp.einzugAm), datumKurz(plusMonate(hinweise.zuKnapp.einzugAm, 12)))}</span></div>}
        <dl>
          <dt>{L.referenz}</dt><dd><span class="iban">{offen.referenz ?? '–'}</span></dd>
          <dt>{L.kontoinhaber}</dt><dd>{offen.kontoinhaber}</dd>
          <dt>{L.iban}</dt><dd><Iban m={offen} ibans={stand.ibans} /></dd>
          <dt>{L.unterschrieben}</dt><dd>{L.erteilt(datumKurz(offen.erteilt_am), offen.form === 'online')}
            {offen.form === 'papier' && <span class="unterzeile">{L.erfasstVon(offen.erfasst_von_mitglied ? stand.namen.get(offen.erfasst_von_mitglied) ?? '' : Texte.zahlungen.administrator, datumKurz(offen.erfasst_am.slice(0, 10)))}</span>}</dd>
          {vorab && <><dt>{L.vorab}</dt><dd>{L.vorabWert(euro(vorab.betrag), `01.${String(vorab.einzugsmonat).padStart(2, '0')}.`, L.vorabFormen[vorab.form])}</dd></>}
          <dt>{L.letzterEinzug}</dt><dd>{offen.letzter_einzug ? datumKurz(offen.letzter_einzug)
            : <span class="leise">{vorab?.erster_einzug ? L.nochKeiner(datumKurz(vorab.erster_einzug)) : L.nochKeinerOhne}</span>}</dd>
        </dl>
      </>}
      {frueher.length > 0 && <>
        <h3>{L.frueher}</h3>
        <table class="tabelle">
          <thead><tr>{Object.values(L.spalten).map(s => <th scope="col" key={s}>{s}</th>)}</tr></thead>
          <tbody>{frueher.map(x => (
            <tr key={x.id}><td><span class="iban">{x.referenz ?? '–'}</span></td><td><Iban m={x} ibans={stand.ibans} /></td>
              <td>{x.gueltig_ab ? datumKurz(x.gueltig_ab) : '–'}</td>
              <td>{datumKurz(/** @type {string} */ (x.beendet_am))}<small>{L.endeGruende[/** @type {import('../daten/mandate.js').EndeGrund} */ (x.ende_grund)]}</small></td></tr>
          ))}</tbody>
        </table>
      </>}
      {darf && aktiv && <div class="knoepfe-reihe">
        {(!offen || hinweise?.verfallen) && <a class="knopf sekundaer klein" href={adresse(`mitglieder/${m.id}/mandat`)}><Icon name="drucken" />{L.formularDrucken}</a>}
        {!offen && <button type="button" class="knopf sekundaer klein" onClick={() => { setErfasst(null); setDialog('erfassen'); }}><Icon name="plus" />{L.erfassen}</button>}
        {offen && <button type="button" class="knopf sekundaer klein" onClick={() => { setErfasst(null); setDialog('aendern'); }}><Icon name="stift" />{L.kontoAendern}</button>}
        {offen && <button type="button" class="knopf sekundaer klein" onClick={() => { setErfasst(null); setDialog('beenden'); }}>{L.beenden}</button>}
      </div>}
      {darf && !offen && <p class="leise klein-text">{L.ohneMandatHinweis}</p>}
      {!darf && stand.mandate.length > 0 && <p class="leise klein-text">{L.nurKassenwartAktion}</p>}
      {(dialog === 'erfassen' || dialog === 'aendern') && <ErfassenDialog m={m} ersetzen={dialog === 'aendern'}
        fertig={ref => { setDialog(null); if (ref) { setErfasst(ref); laden(); } }} />}
      {dialog === 'beenden' && offen && <BeendenDialog m={m} mandat={offen} ibans={stand.ibans} fertig={ok => { setDialog(null); if (ok) laden(); }} />}
    </div>
  );
}

/**
 * Mandat erfassen bzw. neue Kontoverbindung (Mockup B5, S4): Referenz vom Formular (reserviert), Kontoinhaber, IBAN,
 * Datum der Unterschrift, Original liegt vor; Vorschau des ersten Einzugs.
 * @param {{ m: Mitglied, ersetzen: boolean, fertig: (referenz: string | null) => void }} props
 */
function ErfassenDialog({ m, ersetzen, fertig }) {
  const D = L.erfassenDialog;
  const h = heute();
  const [f, setF] = useState({ kontoinhaber: m.name, iban: '', erteilt_am: h });
  const [original, setOriginal] = useState(false);
  const [referenz, setReferenz] = useState(/** @type {string | null} */ (null));
  const [vorab, setVorab] = useState(/** @type {ReturnType<typeof vorabFuerFormular> | null} */ (null));
  const [fehler, setFehler] = useState(/** @type {string | null} */ (null));
  const [sendet, setSendet] = useState(false);
  // nur beim Öffnen: Referenz reservieren, Vorabinformation berechnen
  useEffect(() => {
    const client = supabase();
    if (!client || !m.eingetreten_am) return;
    referenzReservieren(client, m.id).then(setReferenz);
    ladeBeitragVon(client, m.id).then(d => { if (d && m.eingetreten_am) setVorab(vorabFuerFormular(d, m.eingetreten_am, h)); });
  }, [m.id, m.eingetreten_am, h]);
  const p = pruefeMandat(f, h);
  const gesperrt = Object.keys(p).length > 0 || !original;
  return (
    <Dialog titel={ersetzen ? D.titelAendern : D.titel} id="mandat-titel" knopf={D.speichern} fehler={fehler} sendet={sendet} gesperrt={gesperrt}
      fertig={ok => { if (!ok) fertig(null); }}
      absenden={async () => {
        const client = supabase();
        if (!client || gesperrt) return;
        setSendet(true);
        const e = await mandatErfassen(client, { mitglied: m.id, kontoinhaber: f.kontoinhaber, iban: f.iban, erteilt_am: f.erteilt_am, ersetzen, referenz });
        setSendet(false);
        if ('id' in e) fertig(referenz ?? ''); else setFehler(L.fehler[e.fehler]);
      }}>
      <div class="zeile"><span>{D.mitglied}</span><span><b>{m.name}</b>{vorab && vorab.betrag > 0 ? ` · ${D.beitrag(euro(vorab.betrag), MONATE[vorab.einzugsmonat - 1])}` : ''}</span></div>
      <div class="zeile"><span>{D.referenz}</span><span><span class="iban">{referenz ?? '…'}</span> <span class="leise">{D.referenzHilfe}</span></span></div>
      <DFeld id="mandat-inhaber" label={L.kontoinhaber} pflicht hilfe={p.kontoinhaber ? undefined : D.kontoinhaberHilfe}>
        <input id="mandat-inhaber" value={f.kontoinhaber} maxLength={70} aria-invalid={p.kontoinhaber ? 'true' : undefined}
          aria-describedby={p.kontoinhaber ? 'mandat-inhaber-fehler' : 'mandat-inhaber-hilfe'} onInput={e => setF({ ...f, kontoinhaber: e.currentTarget.value })} />
        {p.kontoinhaber && <span class="fehlertext" id="mandat-inhaber-fehler"><Icon name="warnung" />{D.fehler.kontoinhaber[/** @type {'fehlt' | 'lang'} */ (p.kontoinhaber)]}</span>}
      </DFeld>
      <DFeld id="mandat-iban" label={L.iban} pflicht hilfe={p.iban || !f.iban ? undefined : D.ibanOk}>
        <input id="mandat-iban" value={f.iban} autoComplete="off" spellcheck={false} class={p.iban && f.iban ? 'fehler' : undefined} aria-invalid={p.iban && f.iban ? 'true' : undefined}
          aria-describedby={p.iban && f.iban ? 'mandat-iban-fehler' : 'mandat-iban-hilfe'} onInput={e => setF({ ...f, iban: e.currentTarget.value })} />
        {p.iban && f.iban && <span class="fehlertext" id="mandat-iban-fehler"><Icon name="warnung" />{D.fehler.iban[/** @type {'fehlt' | 'format' | 'pruefziffer' | 'land'} */ (p.iban)]}</span>}
      </DFeld>
      <div class="zeile2">
        <DFeld id="mandat-am" label={D.unterschrieben} pflicht hilfe={p.erteilt_am ? undefined : D.unterschriebenHilfe}>
          <input id="mandat-am" type="date" max={h} value={f.erteilt_am} aria-invalid={p.erteilt_am ? 'true' : undefined}
            aria-describedby={p.erteilt_am ? 'mandat-am-fehler' : 'mandat-am-hilfe'} onInput={e => setF({ ...f, erteilt_am: e.currentTarget.value })} />
          {p.erteilt_am && <span class="fehlertext" id="mandat-am-fehler"><Icon name="warnung" />{D.fehler.erteilt_am[/** @type {'fehlt' | 'format' | 'zukunft'} */ (p.erteilt_am)]}</span>}
        </DFeld>
        <fieldset class="feld"><legend>{D.original}<span class="pflicht"> *</span></legend>
          <label class={original ? 'option an' : 'option'}><input type="checkbox" checked={original} onChange={e => setOriginal(e.currentTarget.checked)} />{D.originalText}</label>
        </fieldset>
      </div>
      {vorab && <div class="vorschau" role="status">{vorab.betrag > 0 ? D.vorschau(datumKurz(vorab.einzugAm), euro(vorab.betrag)) : D.erlass}{ersetzen ? ` ${D.ersetzen}` : ''}</div>}
      <p class="leise klein-text">{D.hinweis}</p>
    </Dialog>
  );
}

/**
 * Mandat beenden (Mockup B5, S16).
 * @param {{ m: Mitglied, mandat: MandatZeile, ibans: Map<string, string>, fertig: (ok: boolean) => void }} props
 */
function BeendenDialog({ m, mandat, ibans, fertig }) {
  const D = L.beendenDialog;
  const h = heute();
  const [am, setAm] = useState(h);
  const [grund, setGrund] = useState(/** @type {import('../daten/mandate.js').EndeGrund} */ ('widerruf'));
  const [fehler, setFehler] = useState(/** @type {string | null} */ (null));
  const [sendet, setSendet] = useState(false);
  const amFehler = !am ? 'fehlt' : am > h ? 'zukunft' : am < mandat.erteilt_am ? 'vorErteilung' : null;
  const gruende = /** @type {const} */ (['widerruf', 'mitgliedschaft', 'konto_erloschen', 'kein_mandat', 'verfallen']);
  return (
    <Dialog titel={D.titel} id="beenden-titel" knopf={D.knopf} fehler={fehler} sendet={sendet} gesperrt={amFehler !== null} fertig={fertig}
      absenden={async () => {
        const client = supabase();
        if (!client || amFehler) return;
        setSendet(true);
        const e = await mandatBeenden(client, mandat.id, { beendet_am: am, ende_grund: grund });
        setSendet(false);
        if (e === true) fertig(true); else setFehler(L.fehler[e.fehler]);
      }}>
      <div class="zeile"><span>{D.mandat}</span><span><span class="iban">{mandat.referenz}</span> · {m.name} · <span class="iban">{ibans.get(mandat.id) ? ibanAnzeige(/** @type {string} */ (ibans.get(mandat.id))) : mandat.iban_kurz}</span></span></div>
      <div class="zeile2">
        <DFeld id="beenden-am" label={D.am} pflicht hilfe={amFehler ? undefined : D.amHilfe}>
          <input id="beenden-am" type="date" max={h} value={am} aria-invalid={amFehler ? 'true' : undefined}
            aria-describedby={amFehler ? 'beenden-am-fehler' : 'beenden-am-hilfe'} onInput={e => setAm(e.currentTarget.value)} />
          {amFehler && <span class="fehlertext" id="beenden-am-fehler"><Icon name="warnung" />{D.fehler[amFehler]}</span>}
        </DFeld>
        <DFeld id="beenden-grund" label={D.grund} pflicht>
          <select id="beenden-grund" value={grund} onChange={e => setGrund(/** @type {any} */ (e.currentTarget.value))}>
            {gruende.map(g => <option key={g} value={g}>{L.endeGruende[g]}</option>)}
          </select>
        </DFeld>
      </div>
      <div class="vorschau" role="status">{D.vorschau(m.name)}</div>
      <p class="leise klein-text">{D.hinweis}</p>
    </Dialog>
  );
}

/** Kästchen für die IBAN auf dem Formular @param {{ text: string, n: number }} props */
function Kaestchen({ text, n }) {
  return <span class="kaestchen" aria-hidden="true">{Array.from({ length: n }, (_, i) => <span key={i}>{text[i] ?? ''}</span>)}</span>;
}

/**
 * Mandatsformular zum Drucken (Mockup B5, S5): Zahlungsempfänger, Gläubiger-ID, reservierte Mandatsreferenz,
 * Mandatstext, Vorabinformation (Betrag, Einzugsmonat, erster Einzug), Felder zum Ausfüllen. Nur Kassenwart.
 * Satzung: § 5 Abs. 3
 * @param {{ id: string }} props
 */
export function MandatFormular({ id }) {
  const F = L.formular;
  const [stand, setStand] = useState(/** @type {{ m: Mitglied, bank: Bank, referenz: string, vorab: ReturnType<typeof vorabFuerFormular> } | null | 'laedt' | 'recht' | 'glaeubiger'} */ ('laedt'));
  useEffect(() => {
    const client = supabase();
    if (!client) { setStand(null); return; }
    if (!darfMandate(rolle.value)) { setStand('recht'); return; }
    (async () => {
      const [m, bank, d] = await Promise.all([ladeMitglied(client, id, heute()), ladeVereinBank(client), ladeBeitragVon(client, id)]);
      if (!m || m === 'unbekannt' || !bank || !d || !m.eingetreten_am) { setStand(null); return; }
      if (!bank.glaeubiger_id || !glaeubigerIdGueltig(bank.glaeubiger_id)) { setStand('glaeubiger'); return; }
      const referenz = await referenzReservieren(client, id);
      if (!referenz) { setStand(null); return; }
      setStand({ m, bank, referenz, vorab: vorabFuerFormular(d, m.eingetreten_am, heute()) });
    })();
  }, [id]);
  const zurueck = <a class="knopf sekundaer" href={adresse(`mitglieder/${id}`)}>{F.zurueck}</a>;
  if (stand === 'laedt') return <p class="leise" role="status">{L.laedt}</p>;
  if (stand === null) return <>{zurueck}<div class="meldung fehler" role="alert"><Icon name="warnung" /><span>{L.ladeFehler}</span></div></>;
  if (stand === 'recht' || stand === 'glaeubiger') return <>{zurueck}<p>{stand === 'recht' ? F.keinRecht : F.keineGlaeubiger}</p></>;
  const { m, bank, referenz, vorab } = stand;
  const v = vereinStatus.value.zustand === 'verbunden' ? vereinStatus.value.verein : null;
  const verein = vereinName();
  const anschrift = v ? [v.strasse, `${v.plz} ${v.ort}`] : Texte.rechtliches.anschriftErsatz;
  const vertretung = v?.vertretenDurch ?? Texte.rechtliches.impressum.vertretungAllgemein;
  const B = Texte.brief;
  return (
    <>
      <div class="nicht-drucken knoepfe-leiste">
        {zurueck}
        <button type="button" class="knopf primaer" onClick={() => window.print()}><Icon name="drucken" />{B.drucken}</button>
        <span class="leise klein-text">{F.hinweis}</span>
      </div>
      <article class="brief mandatsformular" aria-label={F.titel}>
        <header class="briefkopf">
          <span class="brief-logo"><b>{verein}</b><small>{B.unterzeile}</small></span>
          <span class="brief-anschrift">{anschrift[0]}<br />{anschrift[1]}<br />{Texte.rechtliches.vereinsEmail}</span>
        </header>
        <h1>{F.titel}</h1>
        <div class="mandat-kasten">
          <span>{F.empfaenger}</span><span>{verein}, {anschrift[0]}, {anschrift[1]}</span>
          <span>{F.glaeubiger}</span><span><b>{bank.glaeubiger_id}</b></span>
          <span>{F.referenz}</span><span><b>{referenz}</b> {F.referenzZusatz}</span>
          <span>{F.zahlungsart}</span><span>{F.zahlungsartText}</span>
        </div>
        <p>{F.ermaechtigung(verein)}</p>
        <p class="klein">{F.erstattung}</p>
        <p><b>{F.vorabTitel}</b>{vorab.betrag > 0 ? F.vorab(m.name, euro(vorab.betrag), MONATE[vorab.einzugsmonat - 1], datumKurz(vorab.einzugAm)) : F.vorabErlass}</p>
        <div class="mandat-kasten">
          <span>{F.inhaber}</span><span class="linie">{F.inhaberVorschlag(m.name)}</span>
          <span>{F.anschrift}</span><span class="linie">{m.strasse ? `${m.strasse}, ${m.plz ?? ''} ${m.ort ?? ''}` : ''}</span>
          <span>{L.iban}</span><span><Kaestchen text="DE" n={2} /> <Kaestchen text="" n={20} /></span>
        </div>
        <div class="unterschriften"><span>{F.ortDatum}</span><span>{F.unterschrift}</span></div>
        <p class="klein">{F.rueckgabe}</p>
        <footer class="brief-fuss">
          <span><b>{B.vorstand}</b><br />{vertretung}</span>
          <span><b>{B.kontakt}</b><br />{Texte.rechtliches.vereinsEmail}</span>
          <span><b>{B.verein}</b><br />{v?.registereintrag ?? B.register}</span>
        </footer>
      </article>
    </>
  );
}

/**
 * Lastschriftmandat im Online-Antrag (Mockup B5, S13): Kontoinhaber, IBAN (vollständig nur Kassenwart), Erteilung mit
 * Nachweis, Gültigkeit ab der Aushändigung.
 * @param {{ antragId: string }} props
 */
export function MandatImAntrag({ antragId }) {
  const [stand, setStand] = useState(/** @type {Awaited<ReturnType<typeof ladeMandate>> | 'laedt'} */ ('laedt'));
  useEffect(() => {
    const client = supabase();
    if (!client) { setStand(null); return; }
    ladeMandate(client, antragId).then(setStand);
  }, [antragId]);
  if (stand === 'laedt' || stand === null) return null;
  const m = offenesMandat(stand.mandate);
  if (!m || m.form !== 'online') return null;
  const n = /** @type {{ zeitpunkt?: string, fassung?: number } | null} */ (m.online_nachweis);
  const zeit = n?.zeitpunkt ? new Intl.DateTimeFormat('de-DE', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Berlin' }).format(new Date(n.zeitpunkt)) : '';
  return (
    <section class="box" aria-labelledby="antrag-mandat"><h2 id="antrag-mandat">{L.antragTitel}</h2><dl>
      <dt>{L.kontoinhaber}</dt><dd>{m.kontoinhaber}</dd>
      <dt>{L.iban}</dt><dd><Iban m={m} ibans={stand.ibans} /></dd>
      <dt>{L.erteiltOnline}</dt><dd>{L.erteiltAm(datumKurz(m.erteilt_am), zeit)}{n?.fassung ? <span class="unterzeile">{L.nachweis(n.fassung)}</span> : null}</dd>
      <dt>{L.gueltig}</dt><dd>{m.gueltig_ab ? L.gueltigSeit(datumKurz(m.gueltig_ab)) : L.gueltigMitAushaendigung(m.referenz ?? '')}</dd>
    </dl><p class="leise klein-text">{L.antragHinweis}</p></section>
  );
}

/**
 * Lastschrift in der Aufnahmebestätigung (Mockup B5, S14) – zugleich die Vorabinformation: Gläubiger-ID, Referenz,
 * gekürzte IBAN, Betrag und erster Einzug (frühestens 14 Tage nach der Aushändigung; nach der Aushändigung aus der
 * gespeicherten Vorabinformation).
 * Satzung: § 5 Abs. 3
 * @param {string} antragId
 * @param {number | null} antragBeitrag Cent
 * @param {string | null} eingetretenAm
 * @returns {Promise<{ referenz: string | null, kontoinhaber: string, ibanKurz: string, glaeubiger: string | null, betrag: number, erster: string } | null>}
 */
export async function lastschriftFuerBestaetigung(antragId, antragBeitrag, eingetretenAm) {
  const client = supabase();
  if (!client) return null;
  const [d, bank] = await Promise.all([ladeMandate(client, antragId), ladeVereinBank(client)]);
  const m = d ? offenesMandat(d.mandate) : null;
  if (!d || !m || m.form !== 'online') return null;
  const gespeichert = d.vorab.find(v => v.mandat_id === m.id && v.form === 'aufnahme');
  if (gespeichert?.erster_einzug) {
    return { referenz: m.referenz, kontoinhaber: m.kontoinhaber, ibanKurz: m.iban_kurz, glaeubiger: bank?.glaeubiger_id ?? null, betrag: gespeichert.betrag, erster: gespeichert.erster_einzug };
  }
  const aushaendigung = eingetretenAm ?? heute();
  const beginn = `${aushaendigung.slice(0, 7)}-01`;
  const mindest = await ladeMindestbeitrag(client, beginn);
  return {
    referenz: m.referenz, kontoinhaber: m.kontoinhaber, ibanKurz: m.iban_kurz, glaeubiger: bank?.glaeubiger_id ?? null,
    betrag: Math.max(antragBeitrag ?? 0, mindest ?? 0), erster: ersterEinzug(beginn, aushaendigung),
  };
}
