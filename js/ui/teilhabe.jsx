/*
 * Förderung → Teilhabe (F3b, Mockup F3, ADR 0028): Kacheln mit Rahmen, übernommen und Rest bzw. frei verfügbar,
 * Hinweis „ohne Namen“, Liste mit Filter und Jahr, Beschlüsse zum Rahmen; Kostenübernahme ansehen, zusagen, ändern,
 * zurückziehen, Rahmen eintragen bzw. löschen (jedes Vorstandsmitglied, F61, F62); als bezahlt eintragen und lösen
 * (Kassenwart, F64); Vordruck „Bestätigung der Kita-Leitung“ (A4, ohne Namen, F63). Mobil nur lesen. Es gibt kein Feld
 * für Namen. Regeln aus js/regeln/teilhabe.js, die Datenbank prüft dasselbe und die Rechte.
 * Satzung: § 2 Abs. 3, § 7 Abs. 2, § 7 Abs. 5, § 7 Abs. 7
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { centAus, euro } from '../daten/beitraege.js';
import { ladeFrei, vorstandAm } from '../daten/foerderung.js';
import { ladeNamen } from '../daten/mitglieder.js';
import { darfBuchen, darfFoerderung } from '../daten/rolle.js';
import { supabase } from '../daten/supabase.js';
import {
  bezahlt, ladeAusgabenKurz, ladeKitaBestaetigt, ladeTeilhabe, ladeTeilhabeAusgaben, loesen, pruefeGrund, pruefeRahmen, pruefeZusage, rahmenEintragen, rahmenLoeschen,
  speichern, zurueckziehen,
} from '../daten/teilhabe.js';
import { ARTEN, bestaetigungFehlt, imRahmen, jahrVon, rahmen as rahmenVon, rahmenLoeschbar, rest, schritte, summen, zugesagt } from '../regeln/teilhabe.js';
import { adresse } from '../route.js';
import { Texte } from '../texte.js';
import { datumIso, datumKurz } from '../zeit.js';
import { rolle, vereinStatus } from './core.js';
import { Dialog } from './dialog.jsx';
import { Icon } from './icons.jsx';
import { Meldung } from './kasse.jsx';
import { Reiter } from './projekte.jsx';

const F = Texte.foerderung;
const T = Texte.teilhabe;
const heute = () => datumIso(new Date());
/** @typedef {import('../daten/teilhabe.js').Kostenuebernahme} K */
/** @typedef {import('../daten/teilhabe.js').Rahmenbeschluss} Rahmen */
/** @typedef {import('../daten/teilhabe.js').TeilhabeAusgabe} Ausgabe */
/** @typedef {{ mitglied_id: string, von: string, bis: string | null }[]} Aemter */
/**
 * @typedef {{ liste: K[], rahmen: Rahmen[], aemter: Aemter, frei: number | null, bestaetigt: Set<string>, namen: Map<string, string>,
 *   nummern: Map<string, { nummer: string, gegenpartei: string | null }> }} Daten
 */
/**
 * @typedef {{ art: 'ansicht' | 'aendern' | 'bezahlt' | 'zurueckziehen' | 'loesen', k: K } | { art: 'neu' }
 *   | { art: 'rahmen', jahr: number } | { art: 'rahmenLoeschen', r: Rahmen }} Offen
 */

/** Cent als Eingabe („24,00“) @param {number} cent */
const eingabe = cent => (cent / 100).toFixed(2).replace('.', ',');

/** Kostenübernahmen, Rahmen, frei verfügbar, Bestätigungen, Namen und Nummern der Ausgaben laden @returns {Promise<Daten | null>} */
async function laden() {
  const client = supabase();
  if (!client) return null;
  const [t, frei, bestaetigt] = await Promise.all([ladeTeilhabe(client), ladeFrei(client), ladeKitaBestaetigt(client)]);
  if (!t) return null;
  const ids = [...new Set(t.liste.map(k => k.zugesagt_von_mitglied))];
  const buchungen = [...new Set(t.liste.map(k => k.buchung_id).filter(x => x !== null))];
  const [namen, nummern] = await Promise.all([ladeNamen(client, ids), ladeAusgabenKurz(client, buchungen)]);
  return { ...t, frei, bestaetigt: bestaetigt ?? new Set(), namen, nummern };
}

/** Stand mit Symbol und Text (nicht nur Farbe) @param {{ s: K['stand'] }} props */
const Status = ({ s }) => {
  const [klasse, icon] = s === 'zugesagt' ? ['warten', 'uhr'] : s === 'bezahlt' ? ['ok', 'ok'] : ['keins', 'strich'];
  return <span class={`status ${klasse}`}><Icon name={icon} />{T.staende[s]}</span>;
};

/** Förderung → Teilhabe (Mockup F3, S1, S7) */
export function TeilhabeSeite() {
  const jetzt = Number(heute().slice(0, 4));
  const [d, setD] = useState(/** @type {Daten | null | 'laedt'} */ ('laedt'));
  const [jahr, setJahr] = useState(jetzt);
  const [filter, setFilter] = useState(/** @type {'alle' | 'zugesagt' | 'fehlt'} */ ('alle'));
  const [offen, setOffen] = useState(/** @type {Offen | null} */ (null));
  const [druck, setDruck] = useState(/** @type {K | null} */ (null));
  const [meldung, setMeldung] = useState(/** @type {{ ok: boolean, text: string } | null} */ (null));
  const neu = () => laden().then(setD);
  useEffect(() => { neu(); }, []);
  const vorstand = darfFoerderung(rolle.value);
  const kassenwart = darfBuchen(rolle.value);
  const kopf = <><div class="seitentitel"><h1>{F.titel}</h1>
    {vorstand && d && d !== 'laedt' && <button type="button" class="knopf sekundaer nur-breit" onClick={() => setOffen({ art: 'neu' })}><Icon name="plus" />{T.erfassen}</button>}</div>
    <Reiter aktiv="teilhabe" /></>;
  if (druck) return <Vordruck k={druck} zurueck={() => setDruck(null)} />;
  if (d === 'laedt') return <>{kopf}<p class="leise" role="status">{T.laedt}</p></>;
  if (d === null) return <>{kopf}<div class="meldung fehler" role="alert"><Icon name="warnung" /><span>{T.ladeFehler}</span></div></>;
  const r = rahmenVon(d.rahmen, jahr);
  const s = summen(d.liste, jahr);
  const restJahr = rest(r, zugesagt(d.liste, jahr));
  const imJahr = d.liste.filter(k => jahrVon(k) === jahr);
  const gruppen = {
    alle: imJahr,
    zugesagt: imJahr.filter(k => k.stand === 'zugesagt'),
    fehlt: imJahr.filter(k => bestaetigungFehlt(k, d.bestaetigt)),
  };
  const zeilen = gruppen[filter];
  const beschluesse = d.rahmen.filter(x => x.jahr === jahr);
  const jahre = [...new Set([jetzt, jetzt + 1, ...d.liste.map(jahrVon), ...d.rahmen.map(x => x.jahr)])].sort((a, b) => b - a);
  /** @param {string} text @returns {(ok: boolean) => void} */
  const fertig = text => ok => { setOffen(null); if (ok) { setMeldung({ ok: true, text }); neu(); } };
  const letzter = beschluesse.at(-1);
  return (
    <>
      {kopf}
      <Meldung m={meldung} />
      <div class="kacheln konten-kacheln teilhabe-kacheln">
        {r !== null
          ? <div class="kachel"><span class="bez">{T.kacheln.rahmen(jahr)}</span><span class="wert">{euro(r)}</span>
            <span class="bez">{beschluesse.length === 1 && letzter ? T.kacheln.beschluss(datumKurz(letzter.beschluss_am)) : T.kacheln.beschluesse(beschluesse.length)}
              {vorstand && <> · <button type="button" class="link-knopf nur-breit" onClick={() => setOffen({ art: 'rahmen', jahr })}>{T.kacheln.erhoehen}</button></>}</span></div>
          : <div class="kachel"><span class="bez">{T.kacheln.rahmen(jahr)}</span><span class="wert leise">{T.kacheln.keinRahmen}</span>
            <span class="bez">{T.kacheln.keinRahmenText}
              {vorstand && <> · <button type="button" class="link-knopf nur-breit" onClick={() => setOffen({ art: 'rahmen', jahr })}>{T.kacheln.eintragen}</button></>}</span></div>}
        <div class="kachel"><span class="bez">{T.kacheln.uebernommen(jahr)}</span><span class="wert">{euro(s.betrag)}</span>
          <span class="bez">{T.kacheln.uebernommenText(s.anzahl, s.kinder, euro(s.offen))}</span>
          {r !== null && r > 0 && <span class="fortschritt" aria-hidden="true"><span style={{ width: `${Math.min(100, Math.round((s.betrag / r) * 100))}%` }} /></span>}</div>
        {restJahr !== null
          ? <div class="kachel"><span class="bez">{T.kacheln.rest}</span><span class={restJahr < 0 ? 'wert minus' : 'wert frei'}>{euro(restJahr)}</span>
            <span class="bez">{d.frei !== null ? T.kacheln.restText(euro(d.frei)) : T.kacheln.restVon(euro(r ?? 0))}</span></div>
          : d.frei !== null && <div class="kachel"><span class="bez">{T.kacheln.frei}</span><span class={d.frei < 0 ? 'wert minus' : 'wert frei'}>{euro(d.frei)}</span>
            <span class="bez">{T.kacheln.freiText}</span></div>}
      </div>
      <div class="teilhabe-schutz"><Icon name="schloss" /><span><b>{T.schutzTitel}</b> {T.schutz}</span></div>
      <div class="werkzeugleiste foerder-werkzeug">
        <div class="filter" role="group" aria-label={T.filterTitel}>
          {/** @type {const} */ (['alle', 'zugesagt', 'fehlt']).map(f => (
            <button type="button" key={f} aria-pressed={filter === f} onClick={() => setFilter(f)}>{F.filterZahl(T.filter[f], gruppen[f].length)}</button>))}
        </div>
        <div class="feld"><label for="teilhabe-jahr">{T.jahr}</label>
          <select id="teilhabe-jahr" value={jahr} onChange={e => setJahr(Number(e.currentTarget.value))}>{jahre.map(j => <option key={j} value={j}>{j}</option>)}</select></div>
      </div>
      {zeilen.length === 0 ? <p class="leise">{T.keine}</p> : <>
        <table class="tabelle nur-breit-tabelle teilhabe">
          <thead><tr>
            <th scope="col">{T.spalten.datum}</th><th scope="col">{T.spalten.anlass}</th><th scope="col">{T.spalten.art}</th>
            <th scope="col" class="betrag">{T.spalten.kinder}</th><th scope="col" class="betrag">{T.spalten.betrag}</th>
            <th scope="col">{T.spalten.ausgabe}</th><th scope="col">{T.spalten.stand}</th>
          </tr></thead>
          <tbody>
            {zeilen.map(k => {
              const b = k.buchung_id ? d.nummern.get(k.buchung_id) : undefined;
              return (
                <tr key={k.id} class={k.stand === 'zurueckgezogen' ? 'leise' : undefined}>
                  <td>{datumKurz(k.datum)}</td>
                  <td><button type="button" class="link-knopf" onClick={() => setOffen({ art: 'ansicht', k })}><b>{k.anlass}</b></button>
                    <small>{T.umfang[k.umfang]}</small></td>
                  <td>{T.arten[k.art]}</td>
                  <td class="betrag"><span class="kinder"><Icon name="mitglieder" />{k.kinder}</span></td>
                  <td class="betrag">{euro(k.betrag)}</td>
                  <td>{b ? <><a href={adresse(`kasse/buchung/${k.buchung_id}`)}>{b.nummer}</a>{b.gegenpartei && <small>{b.gegenpartei}</small>}</> : <span class="leise">–</span>}</td>
                  <td><Status s={k.stand} />
                    {k.stand === 'zugesagt' && <small>{k.loesung_grund ? T.geloest(k.loesung_grund) : T.zugesagtVon(d.namen.get(k.zugesagt_von_mitglied) ?? '')}</small>}
                    {k.stand === 'bezahlt' && (bestaetigungFehlt(k, d.bestaetigt)
                      ? <small><span class="marke warn">{T.bestaetigungFehlt}</span></small>
                      : <small class="leise"><Icon name="ok" /> {T.bestaetigungDa}</small>)}
                    {k.stand === 'zurueckgezogen' && <small>{k.grund}</small>}</td>
                </tr>
              );
            })}
            <tr class="summe"><td colSpan={3}>{T.summe} {jahr}</td>
              <td class="betrag">{zeilen.filter(k => k.stand !== 'zurueckgezogen').reduce((x, k) => x + k.kinder, 0)}</td>
              <td class="betrag">{euro(zeilen.filter(k => k.stand !== 'zurueckgezogen').reduce((x, k) => x + k.betrag, 0))}</td><td colSpan={2} /></tr>
          </tbody>
        </table>
        <ul class="karten nur-schmal-karten">
          {zeilen.map(k => (
            <li class="mkarte" key={k.id}>
              <span class="oben"><span class="name">{k.anlass}</span><b>{euro(k.betrag)}</b></span>
              <span class="unter">{[datumKurz(k.datum), T.kinder(k.kinder), k.umfang === 'teilweise' ? T.umfang.teilweise : ''].filter(Boolean).join(' · ')}</span>
              <span class="unter"><Status s={k.stand} />{bestaetigungFehlt(k, d.bestaetigt) && <span class="marke warn">{T.bestaetigungFehlt}</span>}</span>
            </li>
          ))}
        </ul>
      </>}
      <p class="leise klein-text nur-breit">{T.hinweis}</p>
      <p class="leise klein-text nur-schmal">{T.mobilHinweis}</p>
      {!vorstand && <p class="leise klein-text nur-breit">{T.nurLesen}</p>}
      {beschluesse.length > 0 && (
        <section class="box teilhabe-rahmen nur-breit" aria-labelledby="rahmen-titel"><h2 id="rahmen-titel">{T.rahmenTitel(jahr)}</h2>
          <table class="tabelle">
            <thead><tr><th scope="col">{T.rahmenSpalten.beschluss}</th><th scope="col">{T.rahmenSpalten.fundstelle}</th><th scope="col" class="betrag">{T.rahmenSpalten.betrag}</th>{vorstand && <th scope="col"><span class="unsichtbar">{T.loeschen}</span></th>}</tr></thead>
            <tbody>{beschluesse.map(x => (
              <tr key={x.id}>
                <td>{datumKurz(x.beschluss_am)}<small>{x.verfahren === 'umlauf' ? T.umlauf : T.sitzung(x.ja_stimmen, x.nein_stimmen)}</small></td>
                <td>{x.fundstelle ?? '–'}</td>
                <td class="betrag">{euro(x.betrag)}</td>
                {vorstand && <td>{rahmenLoeschbar(d.rahmen, x.id, zugesagt(d.liste, x.jahr)) && (
                  <button type="button" class="knopf sekundaer klein" aria-label={T.loeschenLabel(datumKurz(x.beschluss_am))} onClick={() => setOffen({ art: 'rahmenLoeschen', r: x })}>{T.loeschen}</button>)}</td>}
              </tr>))}
            </tbody>
          </table>
        </section>)}
      {offen?.art === 'ansicht' && <Ansicht k={offen.k} d={d} recht={{ vorstand, kassenwart }} weiter={x => setOffen(x)}
        drucken={() => { setDruck(offen.k); setOffen(null); }} fertig={() => setOffen(null)} />}
      {(offen?.art === 'neu' || offen?.art === 'aendern') && <ZusageDialog k={offen.art === 'aendern' ? offen.k : null} d={d}
        rahmenDialog={j => setOffen({ art: 'rahmen', jahr: j })} fertig={fertig(T.gespeichert)} />}
      {offen?.art === 'bezahlt' && <BezahltDialog k={offen.k} bestaetigt={d.bestaetigt} fertig={fertig(T.alsBezahlt)} />}
      {(offen?.art === 'zurueckziehen' || offen?.art === 'loesen') && <GrundDialog k={offen.k} art={offen.art}
        fertig={fertig(offen.art === 'loesen' ? T.geloestMeldung : T.zurueckgezogen)} />}
      {offen?.art === 'rahmen' && <RahmenDialog jahr={offen.jahr} d={d} fertig={fertig(T.rahmenEingetragen)} />}
      {offen?.art === 'rahmenLoeschen' && <RahmenLoeschenDialog r={offen.r} fertig={fertig(T.rahmenGeloescht)} />}
    </>
  );
}

/**
 * Eine Kostenübernahme ansehen mit den möglichen Schritten (ein Dialog ohne Formular).
 * @param {{ k: K, d: Daten, recht: { vorstand: boolean, kassenwart: boolean }, weiter: (o: Offen) => void, drucken: () => void, fertig: () => void }} props
 */
function Ansicht({ k, d, recht, weiter, drucken, fertig }) {
  const A = T.ansicht;
  const dialog = useRef(/** @type {HTMLDialogElement | null} */ (null));
  useEffect(() => { dialog.current?.showModal(); }, []);
  const moeglich = schritte(k.stand, recht);
  const b = k.buchung_id ? d.nummern.get(k.buchung_id) : undefined;
  const name = d.namen.get(k.zugesagt_von_mitglied) ?? '';
  return (
    <dialog class="dialog-einladen" ref={dialog} aria-labelledby="teilhabe-ansicht" onClose={fertig}>
      <div class="dialog-inhalt">
        <h2 id="teilhabe-ansicht">{A.titel}: {k.anlass}</h2>
        <dl class="teilhabe-angaben">
          <dt>{A.datum}</dt><dd>{datumKurz(k.datum)}</dd>
          <dt>{A.art}</dt><dd>{T.artenLang[k.art]}</dd>
          <dt>{A.kinder}</dt><dd>{k.kinder}</dd>
          <dt>{A.betrag}</dt><dd><b>{euro(k.betrag)}</b> ({T.umfang[k.umfang]})</dd>
          {k.angefragt_am && <><dt>{A.angefragt}</dt><dd>{datumKurz(k.angefragt_am)}</dd></>}
          <dt>{A.stand}</dt><dd><Status s={k.stand} /></dd>
          <dt>{A.zugesagt}</dt><dd>{A.wann(datumKurz(k.zugesagt_am), name)}</dd>
          {b && <><dt>{A.ausgabe}</dt><dd><a href={adresse(`kasse/buchung/${k.buchung_id}`)}>{b.nummer}</a>{b.gegenpartei ? ` · ${b.gegenpartei}` : ''}
            {bestaetigungFehlt(k, d.bestaetigt) && <> <span class="marke warn">{T.bestaetigungFehlt}</span></>}</dd></>}
          {k.loesung_grund && k.stand === 'zugesagt' && <><dt>{A.grund}</dt><dd>{T.geloest(k.loesung_grund)}</dd></>}
          {k.zurueckgezogen_am && <><dt>{A.zurueckgezogen}</dt><dd>{datumKurz(k.zurueckgezogen_am)} · {k.grund}</dd></>}
        </dl>
        <div class="knoepfe">
          <button type="button" class="knopf sekundaer" onClick={() => dialog.current?.close()}>{A.schliessen}</button>
          {k.stand !== 'zurueckgezogen' && <button type="button" class="knopf sekundaer" onClick={drucken}><Icon name="drucken" />{A.vordruck}</button>}
          {moeglich.includes('zurueckziehen') && <button type="button" class="knopf sekundaer" onClick={() => weiter({ art: 'zurueckziehen', k })}>{A.zurueckziehen}</button>}
          {moeglich.includes('loesen') && <button type="button" class="knopf sekundaer" onClick={() => weiter({ art: 'loesen', k })}>{A.loesen}</button>}
          {moeglich.includes('aendern') && <button type="button" class="knopf sekundaer" onClick={() => weiter({ art: 'aendern', k })}><Icon name="stift" />{A.aendern}</button>}
          {moeglich.includes('bezahlt') && <button type="button" class="knopf primaer" onClick={() => weiter({ art: 'bezahlt', k })}>{A.bezahlt}</button>}
        </div>
      </div>
    </dialog>
  );
}

/**
 * Feld mit Label, Hilfe bzw. Fehler.
 * @param {{ id: string, label: string, hilfe?: string, fehler?: string, pflicht?: boolean, children: preact.ComponentChildren }} props
 */
function Feld({ id, label, hilfe, fehler, pflicht = true, children }) {
  return (
    <div class="feld">
      <label for={id}>{label}{pflicht && <span class="pflicht"> *</span>}</label>
      {children}
      {fehler ? <span class="fehlertext" id={`${id}-hilfe`} role="alert"><Icon name="warnung" />{fehler}</span> : hilfe && <span class="hilfe" id={`${id}-hilfe`}>{hilfe}</span>}
    </div>
  );
}

/** Fehlertext zu einem Prüfergebnis @param {Record<string, Record<string, string>>} texte @param {Record<string, string | undefined>} p @param {boolean} gezeigt @param {string} feld */
const fehlerText = (texte, p, gezeigt, feld) => (gezeigt && p[feld] ? texte[feld]?.[/** @type {string} */ (p[feld])] : undefined);

/**
 * Absenden eines Dialogs: Aufruf, Fehlertext oder fertig.
 * @param {(c: any) => Promise<{ wert: any } | { fehler: keyof typeof T.fehler }>} aufruf
 * @param {(b: boolean) => void} setSendet @param {(f: string | null) => void} setFehler @param {(ok: boolean) => void} fertig
 */
async function senden(aufruf, setSendet, setFehler, fertig) {
  const client = supabase();
  if (!client) return;
  setSendet(true);
  const e = await aufruf(client);
  setSendet(false);
  if ('fehler' in e) setFehler(T.fehler[e.fehler]); else fertig(true);
}

/**
 * Kostenübernahme erfassen bzw. ändern (Mockup F3, S2, S8): kein Namensfeld; Rest im Rahmen oder Hinweis auf das frei
 * verfügbare Geld; über dem Rest nur mit Erhöhung (F62).
 * Satzung: § 2 Abs. 3, § 7 Abs. 5
 * @param {{ k: K | null, d: Daten, rahmenDialog: (jahr: number) => void, fertig: (ok: boolean) => void }} props
 */
function ZusageDialog({ k, d, rahmenDialog, fertig }) {
  const Z = T.zusage;
  const h = heute();
  const [f, setF] = useState(/** @type {import('../daten/teilhabe.js').ZusageFormular} */ (k
    ? { datum: k.datum, art: k.art, anlass: k.anlass, kinder: String(k.kinder), betrag: eingabe(k.betrag), umfang: k.umfang, angefragt: k.angefragt_am ?? '' }
    : { datum: h, art: 'ausflug', anlass: '', kinder: '', betrag: '', umfang: 'ganz', angefragt: '' }));
  const [gezeigt, setGezeigt] = useState(false);
  const [fehler, setFehler] = useState(/** @type {string | null} */ (null));
  const [sendet, setSendet] = useState(false);
  const pr = pruefeZusage(f, { heute: h });
  /** @param {Partial<typeof f>} x */
  const setze = x => setF({ ...f, ...x });
  /** @param {string} feld */
  const fx = feld => fehlerText(Z.fehler, pr, gezeigt, feld);
  const jahr = /^\d{4}/.test(f.datum) ? Number(f.datum.slice(0, 4)) : Number(h.slice(0, 4));
  const r = rahmenVon(d.rahmen, jahr);
  const restJahr = rest(r, zugesagt(d.liste, jahr, k?.id));
  const cent = centAus(f.betrag) ?? 0;
  const passt = imRahmen(restJahr, cent);
  return (
    <Dialog titel={k ? Z.titelAendern : Z.titel} id="zusage-titel" knopf={k ? Z.knopfAendern : Z.knopf} fehler={fehler} sendet={sendet} gesperrt={!passt} fertig={fertig}
      absenden={async () => {
        setGezeigt(true);
        if (Object.keys(pr).length === 0 && passt) await senden(c => speichern(c, k?.id ?? null, f), setSendet, setFehler, fertig);
      }}>
      <div class="teilhabe-schutz"><Icon name="schloss" /><span><b>{Z.schutzTitel}</b>{Z.schutz}</span></div>
      <div class="grid2">
        <Feld id="zusage-datum" label={Z.datum} fehler={fx('datum')}>
          <input id="zusage-datum" type="date" value={f.datum} onInput={e => setze({ datum: e.currentTarget.value })} /></Feld>
        <Feld id="zusage-art" label={Z.art} fehler={fx('art')}>
          <select id="zusage-art" value={f.art} onChange={e => setze({ art: /** @type {typeof f.art} */ (e.currentTarget.value) })}>
            {ARTEN.map(a => <option key={a} value={a}>{T.artenLang[a]}</option>)}</select></Feld>
      </div>
      <Feld id="zusage-anlass" label={Z.anlass} hilfe={Z.anlassHilfe} fehler={fx('anlass')}>
        <input id="zusage-anlass" maxLength={80} autoComplete="off" aria-describedby="zusage-anlass-hilfe" value={f.anlass} onInput={e => setze({ anlass: e.currentTarget.value })} /></Feld>
      <div class="grid2">
        <Feld id="zusage-kinder" label={Z.kinder} fehler={fx('kinder')}>
          <input id="zusage-kinder" inputMode="numeric" maxLength={2} value={f.kinder} onInput={e => setze({ kinder: e.currentTarget.value })} /></Feld>
        <Feld id="zusage-betrag" label={Z.betrag} hilfe={Z.betragHilfe} fehler={fx('betrag')}>
          <input id="zusage-betrag" inputMode="decimal" aria-describedby="zusage-betrag-hilfe" value={f.betrag} onInput={e => setze({ betrag: e.currentTarget.value })} /></Feld>
      </div>
      <fieldset class="feld"><legend>{Z.umfang}</legend><div class="optionen">
        {/** @type {const} */ (['ganz', 'teilweise']).map(u => <label key={u} class={f.umfang === u ? 'option an' : 'option'}>
          <input type="radio" name="zusage-umfang" checked={f.umfang === u} onChange={() => setze({ umfang: u })} />{Z.umfaenge[u]}</label>)}
      </div></fieldset>
      <Feld id="zusage-angefragt" label={Z.angefragt} pflicht={false} hilfe={Z.angefragtHilfe} fehler={fx('angefragt')}>
        <input id="zusage-angefragt" type="date" max={h} aria-describedby="zusage-angefragt-hilfe" value={f.angefragt} onInput={e => setze({ angefragt: e.currentTarget.value })} /></Feld>
      {restJahr === null
        ? <p class="kasten-info klein-text"><Icon name="info" /><span><b>{Z.ohneTitel(jahr)}</b>
          {d.frei !== null ? Z.ohne(euro(d.frei), euro(d.frei - cent)) : Z.ohneOhneFrei}{' '}
          <button type="button" class="link-knopf" onClick={() => rahmenDialog(jahr)}>{Z.eintragen}</button></span></p>
        : passt
          ? <div class="zeile"><span>{Z.rahmen(jahr)}</span><span>{Z.rest(euro(restJahr), euro(restJahr - cent))}</span></div>
          : <div class="kasten-warnung" role="alert"><Icon name="warnung" /><span><b>{Z.ueberTitel(euro(restJahr))}</b>{Z.ueber}{' '}
            <button type="button" class="link-knopf" onClick={() => rahmenDialog(jahr)}>{Z.erhoehen}</button></span></div>}
    </Dialog>
  );
}

/**
 * Als bezahlt eintragen (Mockup F3, S3; Kassenwart): Ausgabe der Kategorie Teilhabe mit genug offenem Teil (F64).
 * @param {{ k: K, bestaetigt: Set<string>, fertig: (ok: boolean) => void }} props
 */
function BezahltDialog({ k, bestaetigt, fertig }) {
  const B = T.bezahlt;
  const [ausgaben, setAusgaben] = useState(/** @type {Ausgabe[] | null | 'laedt'} */ ('laedt'));
  const [wahl, setWahl] = useState('');
  const [fehler, setFehler] = useState(/** @type {string | null} */ (null));
  const [sendet, setSendet] = useState(false);
  useEffect(() => {
    const client = supabase();
    if (!client) { setAusgaben(null); return; }
    ladeTeilhabeAusgaben(client).then(a => { setAusgaben(a); if (a?.length) setWahl(a.find(x => x.offen >= k.betrag)?.id ?? ''); });
  }, [k.betrag]);
  const liste = ausgaben === 'laedt' || ausgaben === null ? [] : ausgaben;
  const a = liste.find(x => x.id === wahl);
  const zuWenig = !!a && a.offen < k.betrag;
  return (
    <Dialog titel={B.titel} id="bezahlt-titel" knopf={B.knopf} fehler={fehler ?? (ausgaben === null ? T.ladeFehler : null)} sendet={sendet} gesperrt={!a || zuWenig} fertig={fertig}
      absenden={() => (a ? senden(c => bezahlt(c, k.id, a.id), setSendet, setFehler, fertig) : Promise.resolve())}>
      <div class="zeile"><span>{B.kostenuebernahme}</span><span>{B.zeile(k.anlass, datumKurz(k.datum), T.kinder(k.kinder), '')}<b>{euro(k.betrag)}</b></span></div>
      {ausgaben !== 'laedt' && liste.length === 0
        ? <p class="kasten-info klein-text"><Icon name="info" /><span>{B.keine}</span></p>
        : <Feld id="bezahlt-ausgabe" label={B.ausgabe} hilfe={B.hilfe} fehler={zuWenig ? B.zuWenig(euro(a?.offen ?? 0)) : undefined}>
          <select id="bezahlt-ausgabe" aria-describedby="bezahlt-ausgabe-hilfe" value={wahl} onChange={e => setWahl(e.currentTarget.value)}>
            <option value="">{B.waehlen}</option>
            {liste.map(x => <option key={x.id} value={x.id}>{B.option(x.nummer, datumKurz(x.datum), x.gegenpartei ?? '–', euro(x.offen), x.text)}</option>)}
          </select></Feld>}
      {a && <div class="feld"><span class="feld-titel">{B.bestaetigung}</span>
        <span>{bestaetigt.has(a.id) ? <><Icon name="ok" /> {B.bestaetigungDa}</> : <span class="marke warn">{B.bestaetigungFehlt}</span>}</span>
        <span class="hilfe">{B.bestaetigungHilfe}</span></div>}
    </Dialog>
  );
}

/** Zurückziehen bzw. Zahlung lösen mit Grund @param {{ k: K, art: 'zurueckziehen' | 'loesen', fertig: (ok: boolean) => void }} props */
function GrundDialog({ k, art, fertig }) {
  const G = T.grund;
  const [grund, setGrund] = useState('');
  const [gezeigt, setGezeigt] = useState(false);
  const [fehler, setFehler] = useState(/** @type {string | null} */ (null));
  const [sendet, setSendet] = useState(false);
  const p = pruefeGrund(grund);
  return (
    <Dialog titel={G[art].titel} id="grund-titel" knopf={G[art].knopf} fehler={fehler} sendet={sendet} fertig={fertig}
      absenden={async () => {
        setGezeigt(true);
        if (!p) await senden(c => (art === 'loesen' ? loesen(c, k.id, grund) : zurueckziehen(c, k.id, grund)), setSendet, setFehler, fertig);
      }}>
      <div class="zeile"><span>{T.bezahlt.kostenuebernahme}</span><span>{k.anlass} · {datumKurz(k.datum)} · <b>{euro(k.betrag)}</b></span></div>
      <Feld id="grund-text" label={G.label} hilfe={G[art].hilfe} fehler={gezeigt && p ? G.fehler[p] : undefined}>
        <input id="grund-text" maxLength={200} aria-describedby="grund-text-hilfe" value={grund} onInput={e => setGrund(e.currentTarget.value)} /></Feld>
    </Dialog>
  );
}

/**
 * Rahmen eintragen bzw. erhöhen (Mockup F3, S4): Beschluss in Sitzung oder Umlauf, für das Jahr selbst oder das Folgejahr.
 * Satzung: § 2 Abs. 3, § 7 Abs. 5, § 7 Abs. 7
 * @param {{ jahr: number, d: Daten, fertig: (ok: boolean) => void }} props
 */
function RahmenDialog({ jahr, d, fertig }) {
  const R = T.rahmenDialog;
  const B = F.beschlussDialog;
  const h = heute();
  const vorher = rahmenVon(d.rahmen, jahr);
  const [f, setF] = useState(/** @type {import('../daten/teilhabe.js').RahmenFormular} */ ({
    jahr: String(jahr), datum: Number(h.slice(0, 4)) <= jahr ? h : `${jahr}-12-31`, verfahren: 'sitzung', ja: '', nein: '0', enthaltungen: '0', stichentscheid: false, betrag: '', fundstelle: '',
  }));
  const [gezeigt, setGezeigt] = useState(false);
  const [fehler, setFehler] = useState(/** @type {string | null} */ (null));
  const [sendet, setSendet] = useState(false);
  const vorstand = vorstandAm(d.aemter, f.datum || h);
  const umlauf = f.verfahren === 'umlauf';
  const ja = Number(f.ja) || 0;
  const nein = Number(f.nein) || 0;
  const daten = umlauf ? { ...f, nein: '0', enthaltungen: '0', stichentscheid: false } : { ...f, stichentscheid: f.stichentscheid && ja === nein };
  const pr = pruefeRahmen(daten, { heute: h, vorstand });
  /** @param {Partial<typeof f>} x */
  const setze = x => setF({ ...f, ...x });
  const texte = { ...R.fehler, stimmen: B.fehler.stimmen };
  /** @param {string} feld */
  const fx = feld => fehlerText(texte, pr, gezeigt || (feld === 'stimmen' && f.ja !== ''), feld);
  const cent = centAus(f.betrag);
  return (
    <Dialog titel={vorher === null ? R.titel(jahr) : R.titelErhoehen(jahr)} id="rahmen-titel-dialog" knopf={R.knopf} fehler={fehler} sendet={sendet} fertig={fertig}
      absenden={async () => {
        setGezeigt(true);
        if (Object.keys(pr).length === 0) await senden(c => rahmenEintragen(c, daten), setSendet, setFehler, fertig);
      }}>
      <div class="grid2">
        <Feld id="rahmen-betrag" label={vorher === null ? R.betrag : R.erhoehung} fehler={fx('betrag') ?? fx('jahr')}>
          <input id="rahmen-betrag" inputMode="decimal" value={f.betrag} onInput={e => setze({ betrag: e.currentTarget.value })} /></Feld>
        <Feld id="rahmen-danach" label={R.danach} pflicht={false}>
          <input id="rahmen-danach" disabled value={cent !== null && cent > 0 ? euro((vorher ?? 0) + cent) : vorher !== null ? euro(vorher) : ''} /></Feld>
      </div>
      <fieldset class="feld"><legend>{R.beschluss}<span class="pflicht"> *</span></legend><div class="optionen">
        {/** @type {const} */ (['sitzung', 'umlauf']).map(x => <label key={x} class={f.verfahren === x ? 'option an' : 'option'}>
          <input type="radio" name="rahmen-verfahren" checked={f.verfahren === x} onChange={() => setze(x === 'umlauf' ? { verfahren: x, ja: String(vorstand), nein: '0', enthaltungen: '0', stichentscheid: false } : { verfahren: x })} />{B.verfahren2[x]}</label>)}
      </div></fieldset>
      <div class="mehrheit">
        <Feld id="rahmen-datum" label={R.am} fehler={fx('datum')}>
          <input id="rahmen-datum" type="date" min={`${jahr - 1}-01-01`} max={h < `${jahr}-12-31` ? h : `${jahr}-12-31`} value={f.datum} onInput={e => setze({ datum: e.currentTarget.value })} /></Feld>
        <Feld id="rahmen-ja" label={B.ja} hilfe={umlauf ? B.umlaufHilfe(vorstand) : undefined}>
          <input id="rahmen-ja" inputMode="numeric" maxLength={2} value={f.ja} onInput={e => setze({ ja: e.currentTarget.value })} /></Feld>
        {!umlauf && <>
          <Feld id="rahmen-nein" label={B.nein}><input id="rahmen-nein" inputMode="numeric" maxLength={2} value={f.nein} onInput={e => setze({ nein: e.currentTarget.value })} /></Feld>
          <Feld id="rahmen-enth" label={B.enthaltungen}><input id="rahmen-enth" inputMode="numeric" maxLength={2} value={f.enthaltungen} onInput={e => setze({ enthaltungen: e.currentTarget.value })} /></Feld>
        </>}
      </div>
      {!umlauf && ja === nein && ja > 0 && <label class="option klein-text"><input type="checkbox" checked={f.stichentscheid} onChange={e => setze({ stichentscheid: e.currentTarget.checked })} />{B.stichentscheid}</label>}
      {fx('stimmen') ? <p class="fehlertext" role="alert"><Icon name="warnung" />{fx('stimmen')}</p>
        : f.ja !== '' && <p class="berechnet" role="status"><Icon name="ok" /> <b>{B.angenommen}</b>{umlauf ? B.umlaufText(vorstand) : B.mehrheitText(ja, ja + nein)}</p>}
      <Feld id="rahmen-fundstelle" label={B.fundstelle} pflicht={false} hilfe={B.fundstelleHilfe} fehler={fx('fundstelle')}>
        <input id="rahmen-fundstelle" maxLength={200} aria-describedby="rahmen-fundstelle-hilfe" value={f.fundstelle} onInput={e => setze({ fundstelle: e.currentTarget.value })} /></Feld>
      <p class="leise klein-text">{R.info}</p>
    </Dialog>
  );
}

/** Beschluss zum Rahmen löschen (Fehleingabe) @param {{ r: Rahmen, fertig: (ok: boolean) => void }} props */
function RahmenLoeschenDialog({ r, fertig }) {
  const L = T.rahmenLoeschen;
  const [fehler, setFehler] = useState(/** @type {string | null} */ (null));
  const [sendet, setSendet] = useState(false);
  return (
    <Dialog titel={L.titel} id="rahmen-loeschen-titel" knopf={L.knopf} fehler={fehler} sendet={sendet} fertig={fertig}
      absenden={() => senden(c => rahmenLoeschen(c, r.id), setSendet, setFehler, fertig)}>
      <p>{L.text(datumKurz(r.beschluss_am), euro(r.betrag))}</p>
    </Dialog>
  );
}

/** Vordruck A4 „Bestätigung der Kita-Leitung“ (Mockup F3, S5): aus der Zusage vorausgefüllt, ohne Namen @param {{ k: K, zurueck: () => void }} props */
function Vordruck({ k, zurueck }) {
  const V = T.vordruck;
  const v = vereinStatus.value.zustand === 'verbunden' ? vereinStatus.value.verein : null;
  const anschrift = v ? `${v.strasse} · ${v.plz} ${v.ort}` : Texte.rechtliches.anschriftErsatz.join(' · ');
  return (
    <>
      <div class="nicht-drucken knoepfe-leiste">
        <button type="button" class="knopf sekundaer" onClick={zurueck}>{V.zurueck}</button>
        <button type="button" class="knopf primaer" onClick={() => window.print()}><Icon name="drucken" />{V.drucken}</button>
        <span class="leise klein-text">{V.hinweis}</span>
      </div>
      <article class="a4 teilhabe-vordruck" aria-label={V.titel}>
        <header class="briefkopf">
          <span class="brief-logo"><b>{v?.name ?? Texte.verein}</b></span>
          <span class="brief-anschrift">{anschrift}</span>
        </header>
        <h1>{V.titel}</h1>
        <p class="klein2">{V.unterzeileA}<b>{V.unterzeileB}</b>{V.unterzeileC}</p>
        <p>{V.einleitung}</p>
        <div class="vordruck">
          <span>{V.anlass}</span><span>{k.anlass}</span>
          <span>{V.datum}</span><span>{datumKurz(k.datum)}</span>
          <span>{V.art}</span><span>{T.artenLang[k.art]}</span>
          <span>{V.kinder}</span><span>{k.kinder}</span>
          <span>{V.betrag}</span><span>{V.betragText(euro(k.betrag), T.umfang[k.umfang])}</span>
          <span>{V.an}</span><span><i /></span>
        </div>
        <div class="ankreuzen">{V.punkte.map(p => <span key={p}>{p}</span>)}</div>
        <p class="klein2">{V.fuss(datumKurz(k.zugesagt_am))}</p>
        <div class="unterschriften"><span>{V.ort}</span><span>{V.leitung}</span></div>
      </article>
    </>
  );
}
