/*
 * Jahresrechnung und Abschluss (K6b, Mockup K6, ADR 0022): Kasse → Jahresrechnung mit Beständen, Einnahmen und Ausgaben
 * je Bereich und Kategorie, gebundenen Mitteln; CSV und Druckansicht (A4 über den Browser); Jahr abschließen mit
 * Prüfliste und bestätigten Endbeständen (nur Kassenwart, F38); Wiederöffnen beantragen (Kassenwart), zurücknehmen,
 * ablehnen oder freigeben (Vorsitz, Stellvertretung, F39); Hinweis an Buchungen abgeschlossener Jahre. Die Jahresrechnung
 * rechnet die Datenbank; Regeln aus js/regeln/jahresabschluss.js, die Datenbank prüft dasselbe und die Rechte.
 * Satzung: § 1 Abs. 4, § 7 Abs. 2, § 9 Abs. 1
 */
import { Fragment } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { centAus, euro } from '../daten/beitraege.js';
import {
  abschliessen, csv, darfFreigeben, ladeAbschluesse, ladeJahresrechnung, ladeOffenes, oeffnenBeantragen, oeffnenFreigeben, oeffnenZuruecknehmen, pruefeBestaende,
  pruefliste,
} from '../daten/jahresabschluss.js';
import { ladeKasse } from '../daten/kasse.js';
import { ladeNamen } from '../daten/mitglieder.js';
import { darfBuchen } from '../daten/rolle.js';
import { supabase } from '../daten/supabase.js';
import { abschlussHindernis, kategorienIm, offenAb, rechnungSummen, wiederoeffnenMoeglich } from '../regeln/jahresabschluss.js';
import { BEREICHE, geschaeftsjahr } from '../regeln/kasse.js';
import { Texte } from '../texte.js';
import { datumIso, datumKurz } from '../zeit.js';
import { rolle, vereinStatus } from './core.js';
import { Dialog, DFeld } from './dialog.jsx';
import { Icon } from './icons.jsx';
import { Meldung, Reiter } from './kasse.jsx';

const K = Texte.kasse;
const J = K.jahr;
const heute = () => datumIso(new Date());
/** @typedef {import('../daten/jahresabschluss.js').Abschluss} Abschluss */
/** @typedef {import('../regeln/jahresabschluss.js').Rechnung} Rechnung */

/** Betrag mit Vorzeichen („+ 63,50 €“, „− 18,40 €“) @param {number} cent */
const mitVorzeichen = cent => cent === 0 ? euro(0) : `${cent < 0 ? '−' : '+'} ${euro(Math.abs(cent))}`;
/** Datum eines Zeitpunkts in Europe/Berlin @param {string} t */
const tag = t => datumKurz(datumIso(new Date(t)));

/**
 * Abschlüsse laden (Verlauf, abgeschlossene Jahre) mit den Namen der Beteiligten; null bei Fehler oder ohne Verbindung.
 * @returns {readonly [{ abschluesse: Abschluss[], abgeschlossen: number[], namen: Map<string, string> } | null, () => void]}
 */
export function useAbschluesse() {
  const [a, setA] = useState(/** @type {{ abschluesse: Abschluss[], abgeschlossen: number[], namen: Map<string, string> } | null} */ (null));
  const laden = () => {
    const client = supabase();
    if (!client) return;
    ladeAbschluesse(client).then(async x => {
      if (!x) { setA(null); return; }
      const ids = [...new Set(x.abschluesse.flatMap(z => [z.abgeschlossen_von_mitglied, z.oeffnen_beantragt_von_mitglied]).filter(v => v !== null))];
      setA({ ...x, namen: await ladeNamen(client, /** @type {string[]} */ (ids)) });
    });
  };
  useEffect(laden, []);
  return /** @type {const} */ ([a, laden]);
}

/** Gültiger Abschluss eines Jahres @param {Abschluss[]} liste @param {number} jahr */
const gueltig = (liste, jahr) => liste.find(a => a.jahr === jahr && !a.wiedergeoeffnet_am);

/**
 * Hinweis „Geschäftsjahr abgeschlossen“ für die Buchungen eines abgeschlossenen Jahres (Mockup K6, S3).
 * @param {{ jahr: number, a: { abschluesse: Abschluss[], namen: Map<string, string> } | null }} props
 */
export function AbschlussHinweis({ jahr, a }) {
  const x = a && gueltig(a.abschluesse, jahr);
  if (!a || !x) return null;
  return (
    <div class="kasten-info" role="status"><Icon name="schloss" />
      <span><b>{J.gesperrt(jahr, tag(x.abgeschlossen_am), a.namen.get(x.abgeschlossen_von_mitglied) ?? '–')}</b> {J.gesperrtText}</span>
    </div>
  );
}

/**
 * Fehlertext, wenn ein Datum in einem abgeschlossenen Jahr liegt (die Datenbank lehnt es ebenso ab).
 * @param {string} datum
 * @param {number[] | undefined} abgeschlossen
 */
export function datumSperre(datum, abgeschlossen) {
  if (!abgeschlossen || !/^\d{4}-\d{2}-\d{2}$/.test(datum) || !abgeschlossen.includes(geschaeftsjahr(datum))) return null;
  return J.datumGesperrt(datumKurz(/** @type {string} */ (offenAb(abgeschlossen))));
}

/** @typedef {{ rechnung: Rechnung, kasse: NonNullable<Awaited<ReturnType<typeof ladeKasse>>> }} Daten */

/** Kasse → Jahresrechnung (Mockup K6, S1–S5) */
export function JahresrechnungSeite() {
  const [jahr, setJahr] = useState(geschaeftsjahr(heute()) - 1);
  const [d, setD] = useState(/** @type {Daten | null | 'laedt'} */ ('laedt'));
  const [a, ladeA] = useAbschluesse();
  const [dialog, setDialog] = useState(/** @type {'abschliessen' | 'oeffnen' | null} */ (null));
  const [meldung, setMeldung] = useState(/** @type {{ ok: boolean, text: string } | null} */ (null));
  const laden = () => {
    const client = supabase();
    if (!client) { setD(null); return; }
    setD('laedt');
    Promise.all([ladeJahresrechnung(client, jahr), ladeKasse(client, jahr)]).then(([rechnung, kasse]) => setD(rechnung && kasse ? { rechnung, kasse } : null));
  };
  useEffect(laden, [jahr]);
  const kassenwart = darfBuchen(rolle.value);
  const kopf = <><div class="seitentitel"><h1>{K.titel}</h1></div><Reiter aktiv="jahr" /></>;
  if (d === 'laedt') return <>{kopf}<p class="leise" role="status">{J.laedt}</p></>;
  if (d === null) return <>{kopf}<div class="meldung fehler" role="alert"><Icon name="warnung" /><span>{J.ladeFehler}</span></div></>;
  const r = d.rechnung;
  const s = rechnungSummen(r);
  const abgeschlossen = a?.abgeschlossen ?? [];
  const eingerichtet = d.kasse.konten.filter(k => k.eingerichtet_am);
  const erstesJahr = eingerichtet.length ? Math.min(...eingerichtet.map(k => geschaeftsjahr(k.stichtag))) : null;
  const jetzt = geschaeftsjahr(heute());
  const jahre = Array.from({ length: jetzt - Math.min(erstesJahr ?? jetzt, jahr) + 1 }, (_, i) => jetzt - i);
  const x = a ? gueltig(a.abschluesse, jahr) : undefined;
  const hindernis = abschlussHindernis(jahr, { heute: heute(), erstesJahr, abgeschlossen });
  const ohneBeleg = pruefliste(d.kasse, { rueckzugOffen: 0, auslagenOffen: 0, laeufeOffen: 0 }).belegeFehlen;
  const stand = x ? J.druck.standAbgeschlossen(tag(x.abgeschlossen_am)) : J.druck.standOffen(datumKurz(heute()));
  const csvLaden = () => {
    const blob = new Blob([csv(d.kasse, { kopf: J.csvKopf, arten: J.csvArten, bereiche: K.bereiche })], { type: 'text/csv;charset=utf-8' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = J.csvDatei(jahr);
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };
  return (
    <>
      <div class="seitentitel nicht-drucken">
        <h1>{K.titel}</h1>
        <div class="knoepfe-leiste">
          <button type="button" class="knopf sekundaer nur-breit" onClick={csvLaden}><Icon name="datei" />{J.csv}</button>
          <button type="button" class="knopf sekundaer" onClick={() => window.print()}><Icon name="drucken" />{J.drucken}</button>
          {kassenwart && !x && hindernis === null && <button type="button" class="knopf primaer nur-breit" onClick={() => setDialog('abschliessen')}><Icon name="schloss" />{J.abschliessen}</button>}
        </div>
      </div>
      <div class="nicht-drucken"><Reiter aktiv="jahr" /></div>
      <Meldung m={meldung} />
      <div class="werkzeugleiste jahr-werkzeug nicht-drucken">
        <div class="feld"><label for="jahr-wahl">{J.jahrWahl}</label>
          <select id="jahr-wahl" value={jahr} onChange={e => { setMeldung(null); setJahr(Number(e.currentTarget.value)); }}>
            {jahre.map(j => <option value={j} key={j}>{J.jahrOption(j)}</option>)}</select></div>
        {x ? <span class="status neu jahr-stand"><Icon name="schloss" />{J.abgeschlossenAm(tag(x.abgeschlossen_am))}</span>
          : <span class="status warten jahr-stand"><Icon name="uhr" />{jahr >= jetzt ? J.laufend : J.offen}</span>}
      </div>
      {kassenwart && !x && hindernis && hindernis !== 'laufend' && hindernis !== 'abgeschlossen' && jahr < jetzt &&
        <p class="leise klein-text nicht-drucken">{hindernis === 'vorjahr' ? J.hindernis.vorjahr(jahr - 1) : J.hindernis.vorErstem}</p>}
      {x && a && <Wiederoeffnen x={x} namen={a.namen} letztes={wiederoeffnenMoeglich(jahr, abgeschlossen)} kassenwart={kassenwart}
        neu={() => setDialog('oeffnen')} fertig={text => { setMeldung({ ok: true, text }); ladeA(); laden(); }} fehler={text => setMeldung({ ok: false, text })} />}
      <div class="nur-drucken druck-kopf">
        <p class="druck-verein">{vereinStatus.value.zustand === 'verbunden' ? vereinStatus.value.verein.name : Texte.verein}</p>
        <h1>{J.druck.titel(jahr)}</h1>
        <p class="klein-text">{J.druck.unterzeile(jahr, stand)}</p>
      </div>
      <div class="kacheln jahr-breit nicht-drucken">
        <div class="kachel"><span class="bez">{J.kacheln.einnahmen}</span><span class="wert">{euro(s.gesamt.einnahmen)}</span>
          <span class="bez">{J.kacheln.davonWirtschaftlich(euro(s.jeBereich.wirtschaftlich.einnahmen))}</span></div>
        <div class="kachel"><span class="bez">{J.kacheln.ausgaben}</span><span class="wert">{euro(s.gesamt.ausgaben)}</span>
          <span class="bez">{ohneBeleg ? J.kacheln.belegeFehlen(ohneBeleg) : J.kacheln.alleBelegt}</span></div>
        <div class="kachel"><span class="bez">{J.kacheln.ergebnis(jahr)}</span><span class="wert">{mitVorzeichen(s.gesamt.ergebnis)}</span>
          <span class="bez">{J.kacheln.endbestand(euro(s.konten.ende), euro(s.gebunden))}</span></div>
      </div>
      <div class="kacheln konten-kacheln jahr-schmal nicht-drucken">
        <div class="kachel"><span class="bez">{J.kacheln.ergebnis(jahr)}</span><span class="wert">{mitVorzeichen(s.gesamt.ergebnis)}</span></div>
        <div class="kachel"><span class="bez">{J.kacheln.endbestandKurz}</span><span class="wert">{euro(s.konten.ende)}</span></div>
      </div>
      <ul class="karten nur-schmal-karten nicht-drucken">
        {BEREICHE.filter(b => s.jeBereich[b].einnahmen || s.jeBereich[b].ausgaben).map(b => (
          <li class="mkarte" key={b}><span class="oben"><span class="name">{K.bereicheTitel[b]}</span><b>{mitVorzeichen(s.jeBereich[b].ergebnis)}</b></span>
            <span class="unter">{K.einAus(euro(s.jeBereich[b].einnahmen), euro(s.jeBereich[b].ausgaben))}</span></li>
        ))}
        <li class="mkarte"><span class="oben"><span class="name">{J.gebunden.summe}</span><b>{euro(s.gebunden)}</b></span>
          <span class="unter">{J.gebunden.freiKurz(euro(s.frei))}</span></li>
      </ul>
      <Bestaende r={r} s={s} />
      <Bereiche r={r} s={s} />
      <Gebunden r={r} s={s} jahr={jahr} />
      <div class="unterschriften nur-drucken"><span>{J.druck.kassenwart}</span><span>{J.druck.pruefer}</span></div>
      <p class="leise klein-text nicht-drucken nur-breit">{J.csvHinweis}</p>
      <p class="leise klein-text nicht-drucken nur-schmal">{J.mobilHinweis}</p>
      {dialog === 'abschliessen' && <AbschlussDialog jahr={jahr} d={d} fertig={ok => { setDialog(null); if (ok) { setMeldung({ ok: true, text: J.dialog.fertig(jahr) }); ladeA(); laden(); } }} />}
      {dialog === 'oeffnen' && <OeffnenDialog jahr={jahr} fertig={ok => { setDialog(null); if (ok) { setMeldung({ ok: true, text: J.oeffnen.beantragtMeldung(jahr) }); ladeA(); } }} />}
    </>
  );
}

/** @typedef {ReturnType<typeof rechnungSummen>} Summen */

/** Bestände je Konto @param {{ r: Rechnung, s: Summen }} props */
function Bestaende({ r, s }) {
  const B = J.bestaende;
  return (
    <section class="box jahresrechnung" aria-labelledby="jr-bestaende">
      <h2 id="jr-bestaende">{B.titel}</h2>
      {r.konten.length === 0 ? <p class="leise">{B.keine}</p> : <div class="tabelle-rahmen">
        <table class="tabelle jr">
          <thead><tr>{Object.entries(B.spalten).map(([k, t]) => <th scope="col" key={k} class={k === 'konto' ? undefined : 'betrag'}>{t}</th>)}</tr></thead>
          <tbody>
            {r.konten.map(k => (
              <tr key={k.id}>
                <th scope="row">{k.bezeichnung}{k.anfang_am !== `${r.jahr}-01-01` && <small>{B.anfangAm(datumKurz(k.anfang_am))}</small>}</th>
                <td class="betrag">{euro(k.anfang)}</td><td class="betrag">{euro(k.einnahmen)}</td><td class="betrag">{mitVorzeichen(k.ausgaben)}</td>
                <td class="betrag">{mitVorzeichen(k.umbuchungen)}</td><td class="betrag">{euro(k.ende)}</td>
              </tr>
            ))}
            <tr class="summe"><th scope="row">{B.gesamt}</th><td class="betrag">{euro(s.konten.anfang)}</td><td class="betrag">{euro(s.konten.einnahmen)}</td>
              <td class="betrag">{mitVorzeichen(s.konten.ausgaben)}</td><td class="betrag">{mitVorzeichen(s.konten.umbuchungen)}</td><td class="betrag">{euro(s.konten.ende)}</td></tr>
          </tbody>
        </table>
      </div>}
    </section>
  );
}

/** Einnahmen und Ausgaben je Bereich und Kategorie @param {{ r: Rechnung, s: Summen }} props */
function Bereiche({ r, s }) {
  const B = J.bereiche;
  return (
    <section class="box jahresrechnung" aria-labelledby="jr-bereiche">
      <h2 id="jr-bereiche">{B.titel}</h2>
      <div class="tabelle-rahmen">
        <table class="tabelle jr">
          <thead><tr>{Object.entries(B.spalten).map(([k, t]) => <th scope="col" key={k} class={k === 'bereich' ? undefined : 'betrag'}>{t}</th>)}</tr></thead>
          <tbody>
            {BEREICHE.map(b => <Fragment key={b}>
              <tr class="zw"><th scope="row">{K.bereicheTitel[b]}</th><td class="betrag">{euro(s.jeBereich[b].einnahmen)}</td>
                <td class="betrag">{euro(s.jeBereich[b].ausgaben)}</td><td class="betrag">{mitVorzeichen(s.jeBereich[b].ergebnis)}</td></tr>
              {kategorienIm(r, b).map(k => (
                <tr key={k.id}><td class="ein">{k.name}</td><td class="betrag">{k.einnahmen ? euro(k.einnahmen) : ''}</td>
                  <td class="betrag">{k.ausgaben ? euro(-k.ausgaben) : ''}</td><td /></tr>
              ))}
            </Fragment>)}
            <tr class="summe"><th scope="row">{B.gesamt}</th><td class="betrag">{euro(s.gesamt.einnahmen)}</td><td class="betrag">{euro(s.gesamt.ausgaben)}</td>
              <td class="betrag">{mitVorzeichen(s.gesamt.ergebnis)}</td></tr>
          </tbody>
        </table>
      </div>
      <p class="leise klein-text">{B.hinweis(euro(s.jeBereich.wirtschaftlich.einnahmen))}</p>
    </section>
  );
}

/** Gebundene Mittel zum 31.12. @param {{ r: Rechnung, s: Summen, jahr: number }} props */
function Gebunden({ r, s, jahr }) {
  const G = J.gebunden;
  return (
    <section class="box jahresrechnung" aria-labelledby="jr-gebunden">
      <h2 id="jr-gebunden">{G.titel(jahr)}</h2>
      {r.zweckbindungen.length === 0 && <p class="leise">{G.keine}</p>}
      <div class="tabelle-rahmen">
        <table class="tabelle jr">
          <thead><tr>{Object.entries(G.spalten).map(([k, t]) => <th scope="col" key={k} class={k === 'rest' ? 'betrag' : undefined}>{t}</th>)}</tr></thead>
          <tbody>
            {r.zweckbindungen.map(z => (
              <tr key={z.id}><td>{z.bezeichnung}</td><td>{z.art === 'beschluss' ? G.beschluss(datumKurz(z.seit)) : G.spende(z.buchung_nummer ?? '')}</td>
                <td class="betrag">{euro(z.rest)}</td></tr>
            ))}
            <tr class="summe"><th scope="row" colSpan={2}>{G.summe}</th><td class="betrag">{euro(s.gebunden)}</td></tr>
            <tr><td colSpan={2}>{G.frei}</td><td class={s.frei < 0 ? 'betrag minus' : 'betrag'}>{euro(s.frei)}</td></tr>
          </tbody>
        </table>
      </div>
    </section>
  );
}

/**
 * Antrag auf Wiederöffnen: beantragen (Kassenwart), zurücknehmen (Kassenwart), freigeben oder ablehnen (Vorsitz,
 * Stellvertretung, nicht wer beantragt hat).
 * @param {{ x: Abschluss, namen: Map<string, string>, letztes: boolean, kassenwart: boolean, neu: () => void,
 *   fertig: (text: string) => void, fehler: (text: string) => void }} props
 */
function Wiederoeffnen({ x, namen, letztes, kassenwart, neu, fertig, fehler }) {
  const O = J.oeffnen;
  const [sendet, setSendet] = useState(false);
  const r = rolle.value;
  const vorsitz = !!r && r.art === 'vorstand' && (r.amt === 'vorsitz' || r.amt === 'stv_vorsitz');
  /** @param {(c: import('../daten/jahresabschluss.js').Abfrage) => Promise<true | { fehler: 'recht' | 'pruefung' | 'doppelt' | 'fehler' }>} f @param {string} text */
  const tue = async (f, text) => {
    const client = supabase();
    if (!client) return;
    setSendet(true);
    const e = await f(client);
    setSendet(false);
    if (e === true) fertig(text); else fehler(J.fehler[e.fehler]);
  };
  if (!x.oeffnen_beantragt_am) {
    return kassenwart ? <div class="nicht-drucken jahr-oeffnen">
      {letztes ? <button type="button" class="knopf sekundaer klein" onClick={neu}>{O.beantragen}</button> : <span class="leise klein-text">{O.nurLetztes}</span>}
      <p class="leise klein-text">{O.regel}</p>
    </div> : null;
  }
  return (
    <div class="kasten-warnung nicht-drucken" role="status"><Icon name="warnung" />
      <span><b>{O.beantragt(tag(x.oeffnen_beantragt_am), namen.get(x.oeffnen_beantragt_von_mitglied ?? '') ?? '–')}</b>: {x.oeffnen_grund}
        <span class="knoepfe">
          {kassenwart && <button type="button" class="knopf sekundaer klein" disabled={sendet} onClick={() => tue(c => oeffnenZuruecknehmen(c, x.jahr), O.zurueckMeldung)}>{O.zuruecknehmen}</button>}
          {darfFreigeben(x, r?.art === 'vorstand' ? r.mitgliedId : null, vorsitz) && <>
            <button type="button" class="knopf primaer klein" disabled={sendet} onClick={() => tue(c => oeffnenFreigeben(c, x.jahr), O.freigegebenMeldung(x.jahr))}>{O.freigeben}</button>
            <button type="button" class="knopf sekundaer klein" disabled={sendet} onClick={() => tue(c => oeffnenZuruecknehmen(c, x.jahr), O.zurueckMeldung)}>{O.ablehnen}</button>
          </>}
          {!kassenwart && !vorsitz && <span class="leise klein-text">{O.selbst}</span>}
        </span>
      </span>
    </div>
  );
}

/**
 * Jahr abschließen (Mockup K6, S2): Prüfliste, Endbestände laut Kontoauszug bzw. gezählter Barkasse.
 * @param {{ jahr: number, d: Daten, fertig: (ok: boolean) => void }} props
 */
function AbschlussDialog({ jahr, d, fertig }) {
  const D = J.dialog;
  const [offen, setOffen] = useState(/** @type {Awaited<ReturnType<typeof ladeOffenes>> | 'laedt'} */ ('laedt'));
  const [werte, setWerte] = useState(/** @type {Record<string, string>} */ ({}));
  const [gezeigt, setGezeigt] = useState(false);
  const [fehler, setFehler] = useState(/** @type {string | null} */ (null));
  const [sendet, setSendet] = useState(false);
  useEffect(() => {
    const client = supabase();
    if (client) ladeOffenes(client, jahr).then(setOffen); else setOffen(null);
  }, [jahr]);
  const p = offen && offen !== 'laedt' ? pruefliste(d.kasse, offen) : null;
  const eingabe = new Map(d.rechnung.konten.map(k => [k.id, centAus(werte[k.id] ?? '')]));
  const abweichung = pruefeBestaende(d.rechnung, eingabe);
  const ok = !!p && !p.sperrt && Object.keys(abweichung).length === 0;
  /** @param {boolean} gut @param {string} text @param {boolean} [warn] */
  const punkt = (gut, text, warn) => <li class={gut ? undefined : warn ? 'warn' : 'fehler'}><Icon name={gut ? 'ok' : 'warnung'} /><span>{text}</span></li>;
  return (
    <Dialog titel={D.titel(jahr)} id="abschluss-titel" knopf={D.knopf} fehler={fehler} sendet={sendet} gesperrt={!p || p.sperrt} fertig={() => fertig(false)}
      absenden={async () => {
        setGezeigt(true);
        const client = supabase();
        if (!client || !ok) return;
        setSendet(true);
        setFehler(null);
        const e = await abschliessen(client, jahr, /** @type {Map<string, number>} */ (eingabe));
        setSendet(false);
        if (e === true) fertig(true); else setFehler(J.fehler[e.fehler]);
      }}>
      {offen === 'laedt' && <p class="leise" role="status">{D.laedt}</p>}
      {offen === null && <div class="meldung fehler" role="alert"><Icon name="warnung" /><span>{D.ladeFehler}</span></div>}
      {p && <ul class="pruefliste">
        {punkt(p.belegeFehlen === 0, p.belegeFehlen ? D.belegeFehlen(p.belegeFehlen) : D.alleBelegt)}
        {punkt(p.rueckzugOffen === 0, p.rueckzugOffen ? D.rueckzug(p.rueckzugOffen) : D.keinRueckzug)}
        {punkt(p.auslagenOffen === 0, p.auslagenOffen ? D.auslagen(p.auslagenOffen) : D.keineAuslagen, true)}
        {punkt(p.laeufeOffen === 0, p.laeufeOffen ? D.laeufe(p.laeufeOffen) : D.keineLaeufe, true)}
      </ul>}
      <div class="grid2">
        {d.rechnung.konten.map(k => {
          const f = abweichung[k.id];
          const text = f === 'abweichung' && werte[k.id] ? D.abweichung(euro(k.ende)) : f && gezeigt ? D.fehlt : !f ? D.passt(euro(k.ende)) : undefined;
          return (
            <DFeld id={`bestand-${k.id}`} key={k.id} label={k.art === 'giro' || k.art === 'bar' ? D.bestand(k.art) : D.bestandAnders(k.bezeichnung)} pflicht>
              <input id={`bestand-${k.id}`} inputMode="decimal" aria-describedby={`bestand-${k.id}-text`} aria-invalid={!!f && (gezeigt || !!werte[k.id])}
                value={werte[k.id] ?? ''} onInput={e => setWerte({ ...werte, [k.id]: e.currentTarget.value })} />
              {text && <span class={f ? 'fehlertext' : 'hilfe'} id={`bestand-${k.id}-text`}>{f && <Icon name="warnung" />}{text}</span>}
            </DFeld>
          );
        })}
      </div>
      <div class="kasten-warnung"><Icon name="schloss" /><span>{D.warnung}</span></div>
    </Dialog>
  );
}

/** Wiederöffnen beantragen (Kassenwart) @param {{ jahr: number, fertig: (ok: boolean) => void }} props */
function OeffnenDialog({ jahr, fertig }) {
  const O = J.oeffnen;
  const [grund, setGrund] = useState('');
  const [fehler, setFehler] = useState(/** @type {string | null} */ (null));
  const [sendet, setSendet] = useState(false);
  const ok = grund.trim().length > 0 && grund.trim().length <= 200;
  return (
    <Dialog titel={O.titel(jahr)} id="oeffnen-titel" knopf={O.knopf} fehler={fehler} sendet={sendet} gesperrt={!ok} fertig={() => fertig(false)}
      absenden={async () => {
        const client = supabase();
        if (!client || !ok) return;
        setSendet(true);
        const e = await oeffnenBeantragen(client, jahr, grund);
        setSendet(false);
        if (e === true) fertig(true); else setFehler(J.fehler[e.fehler]);
      }}>
      <DFeld id="oeffnen-grund" label={O.grund} pflicht hilfe={O.grundHilfe}>
        <textarea id="oeffnen-grund" maxLength={200} aria-describedby="oeffnen-grund-hilfe" value={grund} onInput={e => setGrund(e.currentTarget.value)} />
      </DFeld>
      <p class="klein-text leise">{O.regel}</p>
    </Dialog>
  );
}
