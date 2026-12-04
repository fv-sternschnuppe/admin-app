/*
 * Förderung → Projekte (F2b, Mockup F2, ADR 0027): Kacheln, Liste mit Budget, ausgegeben, Rest und Filter; Projekt
 * ansehen mit Ablauf, Budget, Zweckbindung, Ausgaben, Beschluss, Erhöhungen, Prüfliste und Abrechnung. Umgesetzt melden
 * und Erhöhung eintragen jedes Vorstandsmitglied; zuordnen, lösen, Geld binden und abrechnen der Kassenwart (F57);
 * Abrechnung zurücknehmen ein anderes Vorstandsmitglied (F60). Mobil nur lesen. Regeln aus js/regeln/projekte.js, die
 * Datenbank prüft dasselbe und die Rechte.
 * Satzung: § 2 Abs. 2, § 2 Abs. 4, § 3 Abs. 2, § 7 Abs. 2, § 7 Abs. 5, § 7 Abs. 7
 */
import { useEffect, useState } from 'preact/hooks';
import { centAus, euro } from '../daten/beitraege.js';
import { ladeFrei, vorstandAm } from '../daten/foerderung.js';
import { ladeNamen } from '../daten/mitglieder.js';
import {
  abrechnen, ausgabenMitBelegen, bestaetigungFehlt, binden, erhoehen, erhoehungLoeschen, ladeBestaetigt, ladeProjekt, ladeProjekte, ladeZuordenbar,
  loesen, pruefeAbrechnung, pruefeErhoehung, pruefeGrund, pruefeUmgesetzt, umgesetzt, zuordnen, zuruecknehmen,
} from '../daten/projekte.js';
import { darfBuchen, darfFoerderung } from '../daten/rolle.js';
import { supabase } from '../daten/supabase.js';
import { ladeZweckbindungen } from '../daten/zweckbindung.js';
import { KATEGORIEN } from '../regeln/foerderung.js';
import { abrechenbar, anteil, laeuft, projektJahr, projektSchritte, pruefliste, zuordnenHindernis } from '../regeln/projekte.js';
import { adresse } from '../route.js';
import { Texte } from '../texte.js';
import { datumIso, datumKurz } from '../zeit.js';
import { rolle } from './core.js';
import { Dialog, DFeld } from './dialog.jsx';
import { Icon } from './icons.jsx';
import { Meldung } from './kasse.jsx';

const T = Texte.foerderung;
const P = Texte.projekte;
const heute = () => datumIso(new Date());
/** @typedef {import('../daten/projekte.js').Projekt} Projekt */
/** @typedef {import('../daten/projekte.js').BuchungKurz} BuchungKurz */
/** @typedef {import('../daten/projekte.js').BelegKurz} BelegKurz */
/** @typedef {import('../regeln/foerderung.js').Stand} Stand */
/** @typedef {{ mitglied_id: string, von: string, bis: string | null }[]} Aemter */
/** @typedef {{ ok: boolean, text: string } | null} M */

/** Reiter im Bereich Förderung @param {{ aktiv: 'wuensche' | 'projekte' | 'mittel' | 'teilhabe' }} props */
export const Reiter = ({ aktiv }) => (
  <nav class="reiter" aria-label={T.titel}>
    <a href={adresse('foerderung')} aria-current={aktiv === 'wuensche' ? 'page' : undefined}>{T.reiter.wuensche}</a>
    <a href={adresse('foerderung/projekte')} aria-current={aktiv === 'projekte' ? 'page' : undefined}>{T.reiter.projekte}</a>
    <a href={adresse('foerderung/mittelverwendung')} aria-current={aktiv === 'mittel' ? 'page' : undefined}>{T.reiter.mittelverwendung}</a>
    <a href={adresse('foerderung/teilhabe')} aria-current={aktiv === 'teilhabe' ? 'page' : undefined}>{T.reiter.teilhabe}</a>
  </nav>
);

const STATUS = /** @type {Record<Stand, [string, string]>} */ ({
  eingereicht: ['neu', 'post'], beratung: ['warten', 'uhr'], beschlossen: ['ok', 'ok'], abgelehnt: ['nein', 'storno'], zurueckgezogen: ['keins', 'strich'],
  umgesetzt: ['ok', 'ok'], abgerechnet: ['ok', 'haken'],
});
/**
 * Stand mit Symbol und Text (nicht nur Farbe); als Projekt heißt „beschlossen“ „in Umsetzung“.
 * @param {{ s: Stand, projekt?: boolean }} props
 */
export const Status = ({ s, projekt }) => (projekt && s === 'beschlossen'
  ? <span class="status lila"><Icon name="bau" />{P.inUmsetzung}</span>
  : <span class={`status ${STATUS[s][0]}`}><Icon name={STATUS[s][1]} />{T.staende[s]}</span>);

/**
 * Feld „für Projekt“ im Dialog „Buchung erfassen“ (nur Ausgaben im ideellen Bereich oder Zweckbetrieb): laufende
 * Projekte mit Rest, beschlossen bis zum Tag der Buchung.
 * Satzung: § 3 Abs. 2
 * @param {{ wert: string, setze: (id: string, rest: number) => void, datum: string }} props
 */
export function FuerProjekt({ wert, setze, datum }) {
  const [liste, setListe] = useState(/** @type {Projekt[]} */ ([]));
  useEffect(() => {
    const client = supabase();
    if (client) ladeProjekte(client).then(p => setListe(p ? p.filter(x => laeuft(x.stand) && x.rest > 0) : []));
  }, []);
  const passend = liste.filter(p => (p.beschluss_am ?? '9') <= datum);
  if (passend.length === 0) return null;
  const B = P.buchen;
  return (
    <div class="feld">
      <label for="buchung-projekt">{B.feld}</label>
      <select id="buchung-projekt" aria-describedby="buchung-projekt-hilfe" value={wert}
        onChange={e => { const id = e.currentTarget.value; setze(id, passend.find(p => p.id === id)?.rest ?? 0); }}>
        <option value="">{B.keins}</option>
        {passend.map(p => <option value={p.id} key={p.id}>{B.option(p.titel, euro(p.rest))}</option>)}
      </select>
      <span class="hilfe" id="buchung-projekt-hilfe">{B.hilfe}</span>
    </div>
  );
}

/** Summe einer Spalte @param {Projekt[]} l @param {(p: Projekt) => number} f */
const summe = (l, f) => l.reduce((s, p) => s + f(p), 0);

/** Beschluss kurz: Sitzung mit Stimmen bzw. Umlauf @param {{ p: Projekt }} props */
const BeschlussKurz = ({ p }) => (
  <>{p.beschluss_am ? datumKurz(p.beschluss_am) : '–'}
    <small>{p.verfahren === 'umlauf' ? P.umlauf : P.sitzung(p.ja_stimmen ?? 0, p.nein_stimmen ?? 0)}{p.erhoehungen.length > 0 && ` · ${P.erhoehungen(p.erhoehungen.length)}`}</small></>
);

/** Förderung → Projekte (Mockup F2, S1, S8) */
export function ProjekteSeite() {
  const [d, setD] = useState(/** @type {{ projekte: Projekt[], frei: number | null, bestaetigt: Set<string> } | null | 'laedt'} */ ('laedt'));
  const jetzt = Number(heute().slice(0, 4));
  const [filter, setFilter] = useState(/** @type {'laufend' | 'abgerechnet' | 'alle'} */ ('laufend'));
  const [jahr, setJahr] = useState(jetzt);
  useEffect(() => {
    const client = supabase();
    if (!client) { setD(null); return; }
    Promise.all([ladeProjekte(client), ladeFrei(client), ladeBestaetigt(client)])
      .then(([p, frei, b]) => setD(p ? { projekte: p, frei, bestaetigt: b ?? new Set() } : null));
  }, []);
  const kopf = <><div class="seitentitel"><h1>{T.titel}</h1></div><Reiter aktiv="projekte" /></>;
  if (d === 'laedt') return <>{kopf}<p class="leise" role="status">{P.laedt}</p></>;
  if (d === null) return <>{kopf}<div class="meldung fehler" role="alert"><Icon name="warnung" /><span>{P.ladeFehler}</span></div></>;
  const laufend = d.projekte.filter(p => laeuft(p.stand));
  /** @param {number} j */
  const abgerechnetIn = j => d.projekte.filter(p => p.stand === 'abgerechnet' && projektJahr(p) === j);
  const gruppe = { laufend, abgerechnet: abgerechnetIn(jahr), alle: d.projekte.filter(p => laeuft(p.stand) || projektJahr(p) === jahr) };
  const zeilen = gruppe[filter];
  const fertig = abgerechnetIn(jetzt);
  const jahre = [...new Set([jetzt, ...d.projekte.map(projektJahr)])].sort((a, b) => b - a);
  /** @param {Projekt} p */
  const unter = p => [P.ausgaben(p.ausgaben.filter(a => !a.geloest_am).length), p.zweckbindung_id ? P.mitBindung : '',
    p.abgerechnet_am ? P.abgerechnetAm(datumKurz(p.abgerechnet_am)) : ''].filter(Boolean).join(' · ');
  return (
    <>
      {kopf}
      <div class="kacheln konten-kacheln">
        <div class="kachel"><span class="bez">{P.kacheln.laufend}</span><span class="wert">{laufend.length}</span>
          <span class="bez">{P.kacheln.laufendText(euro(summe(laufend, p => p.budget)), euro(summe(laufend, p => p.ausgegeben)))}</span></div>
        <div class="kachel"><span class="bez">{P.kacheln.abgerechnet(jetzt)}</span><span class="wert">{euro(summe(fertig, p => p.ausgegeben))}</span>
          <span class="bez">{P.kacheln.abgerechnetText(fertig.length, euro(summe(fertig, p => p.rest)))}</span></div>
        {d.frei !== null && <div class="kachel"><span class="bez">{T.kacheln.frei}</span><span class={d.frei < 0 ? 'wert minus' : 'wert frei'}>{euro(d.frei)}</span>
          <span class="bez">{T.kacheln.freiText}</span></div>}
      </div>
      <div class="werkzeugleiste foerder-werkzeug">
        <div class="filter" role="group" aria-label={T.filterTitel}>
          {/** @type {const} */ (['laufend', 'abgerechnet', 'alle']).map(f => (
            <button type="button" key={f} aria-pressed={filter === f} onClick={() => setFilter(f)}>{f === 'alle' ? P.filter.alle : T.filterZahl(P.filter[f], gruppe[f].length)}</button>))}
        </div>
        {filter !== 'laufend' && <div class="feld"><label for="projekt-jahr">{T.jahr}</label>
          <select id="projekt-jahr" value={jahr} onChange={e => setJahr(Number(e.currentTarget.value))}>{jahre.map(j => <option key={j} value={j}>{j}</option>)}</select></div>}
      </div>
      {zeilen.length === 0 ? <p class="leise">{P.keine}</p> : <>
        <table class="tabelle nur-breit-tabelle projekte">
          <thead><tr>
            <th scope="col">{P.spalten.projekt}</th><th scope="col">{P.spalten.kategorie}</th><th scope="col">{P.spalten.beschluss}</th>
            <th scope="col" class="betrag">{P.spalten.budget}</th><th scope="col" class="betrag">{P.spalten.ausgegeben}</th><th scope="col" class="betrag">{P.spalten.rest}</th><th scope="col">{P.spalten.stand}</th>
          </tr></thead>
          <tbody>
            {zeilen.map(p => (
              <tr key={p.id}>
                <td><a href={adresse(`foerderung/wunsch/${p.id}`)}><b>{p.titel}</b></a><small>{unter(p)}</small></td>
                <td><span class={`kat-marke ${KATEGORIEN[p.kategorie]}`}>{T.kategorien[p.kategorie]}</span></td>
                <td><BeschlussKurz p={p} /></td>
                <td class="betrag">{euro(p.budget)}</td>
                <td class="betrag">{euro(p.ausgegeben)}<span class="fortschritt" aria-hidden="true"><span style={{ width: `${anteil(p.ausgegeben, p.budget)}%` }} /></span></td>
                <td class="betrag"><b>{euro(p.rest)}</b></td>
                <td><Status s={p.stand} projekt />{bestaetigungFehlt(p, d.bestaetigt) && <small>{P.bestaetigungFehlt}</small>}</td>
              </tr>
            ))}
            <tr class="summe"><td colSpan={3}>{P.summe[filter]}</td><td class="betrag">{euro(summe(zeilen, p => p.budget))}</td>
              <td class="betrag">{euro(summe(zeilen, p => p.ausgegeben))}</td><td class="betrag">{euro(summe(zeilen, p => p.rest))}</td><td /></tr>
          </tbody>
        </table>
        <ul class="karten nur-schmal-karten">
          {zeilen.map(p => (
            <li class="mkarte" key={p.id}>
              <span class="oben"><a class="name" href={adresse(`foerderung/wunsch/${p.id}`)}>{p.titel}</a><b>{euro(p.rest)}</b></span>
              <span class="unter"><Status s={p.stand} projekt /> {P.vonBudget(euro(p.ausgegeben), euro(p.budget))}</span>
              {bestaetigungFehlt(p, d.bestaetigt) && <span class="unter">{P.bestaetigungFehlt}</span>}
              {laeuft(p.stand) && <span class="fortschritt" aria-hidden="true"><span style={{ width: `${anteil(p.ausgegeben, p.budget)}%` }} /></span>}
            </li>
          ))}
        </ul>
      </>}
      <p class="leise klein-text">{P.hinweis}</p>
      <p class="leise klein-text nur-schmal">{P.mobilHinweis}</p>
      {!darfFoerderung(rolle.value) && <p class="leise klein-text nur-breit">{P.nurLesen}</p>}
    </>
  );
}

/** Ablauf eingereicht → beschlossen → in Umsetzung → umgesetzt → abgerechnet @param {{ p: Projekt }} props */
function Ablauf({ p }) {
  const A = P.detail.schritte;
  const n = p.stand === 'beschlossen' ? 2 : p.stand === 'umgesetzt' ? 3 : 4;
  /** @param {number} i */
  const klasse = i => (i < n ? 'fertig' : i === n ? 'jetzt' : undefined);
  return (
    <ol class="ablauf" aria-label={P.detail.ablauf}>
      <li class="fertig"><b>{A.eingereicht}</b>{datumKurz(p.eingereicht_am)}</li>
      <li class="fertig"><b>{A.beschlossen}</b>{p.beschluss_am ? `${datumKurz(p.beschluss_am)} · ${euro(p.betrag_beschlossen ?? 0)}` : ''}</li>
      <li class={klasse(2)}><b>{A.laeuft}</b>{P.ausgaben(p.ausgaben.filter(a => !a.geloest_am).length)}</li>
      <li class={klasse(3)}><b>{A.umgesetzt}</b>{p.umgesetzt_am ? datumKurz(p.umgesetzt_am) : P.detail.datumMelden}</li>
      <li class={klasse(4)}><b>{A.abgerechnet}</b>{p.abgerechnet_am ? datumKurz(p.abgerechnet_am) : P.detail.mitBericht}</li>
    </ol>
  );
}

/**
 * @typedef {{ projekt: Projekt, buchungen: BuchungKurz[], belege: BelegKurz[],
 *   bindung: { id: string, bezeichnung: string, rest: number, offen: boolean } | null, namen: Map<string, string> }} Ansicht
 */

/** Projekt, Buchungen, Belege, Zweckbindung und Namen laden @param {string} id @returns {Promise<Ansicht | null>} */
async function ladeAnsicht(id) {
  const client = supabase();
  if (!client) return null;
  const r = await ladeProjekt(client, id);
  if (!r) return null;
  const p = r.projekt;
  const z = p.zweckbindung_id ? await ladeZweckbindungen(client) : null;
  const b = z?.bindungen.find(x => x.id === p.zweckbindung_id);
  const ids = [p.umgesetzt_von_mitglied, p.abgerechnet_von_mitglied].filter(x => x !== null);
  const namen = ids.length ? await ladeNamen(client, ids) : new Map();
  return { ...r, bindung: b ? { id: b.id, bezeichnung: b.bezeichnung, rest: b.rest, offen: b.aufgeloest_am === null } : null, namen };
}

/**
 * Projekt ansehen (Mockup F2, S2, S4). Den Beschluss korrigiert der Dialog aus foerderung.jsx (`korrigieren`); der Verlauf
 * des Wunsches kommt als `verlauf`.
 * @param {{ id: string, aemter: Aemter, frei: number | null, verlauf: preact.ComponentChildren, korrigieren: () => void, geaendert: () => void, meldung: M }} props
 */
export function ProjektAnsicht({ id, aemter, frei, verlauf, korrigieren, geaendert, meldung: von }) {
  const [a, setA] = useState(/** @type {Ansicht | null | 'laedt'} */ ('laedt'));
  const [dialog, setDialog] = useState(/** @type {'zuordnen' | 'erhoehung' | 'umgesetzt' | 'binden' | 'abrechnen' | 'zuruecknehmen' | null} */ (null));
  const [loesenA, setLoesenA] = useState(/** @type {{ id: string, nummer: string } | null} */ (null));
  const [erhoehungWeg, setErhoehungWeg] = useState(/** @type {{ id: string, beschluss_am: string, betrag: number } | null} */ (null));
  const [meldung, setMeldung] = useState(/** @type {M} */ (null));
  const laden = () => { ladeAnsicht(id).then(setA); };
  useEffect(() => { ladeAnsicht(id).then(setA); }, [id]);
  const D = P.detail;
  const pfad = <div class="pfad"><a href={adresse('foerderung')}>{T.titel}</a> › <a href={adresse('foerderung/projekte')}>{P.pfad}</a></div>;
  if (a === 'laedt') return <>{pfad}<p class="leise" role="status">{P.laedt}</p></>;
  if (a === null) return <>{pfad}<div class="meldung fehler" role="alert"><Icon name="warnung" /><span>{P.ladeFehler}</span></div></>;
  const p = a.projekt;
  const r = rolle.value;
  const ich = r && 'mitgliedId' in r ? r.mitgliedId ?? null : null;
  const bindbar = (p.betrag_beschlossen ?? 0) - p.ausgegeben;
  const schritte = projektSchritte(p.stand, {
    vorstand: darfFoerderung(r), kassenwart: darfBuchen(r), ich, abgerechnetVon: p.abgerechnet_von_mitglied, bindungOffen: !!a.bindung?.offen, rest: bindbar,
  });
  const liste = pruefliste(p, ausgabenMitBelegen(p.ausgaben, a.belege));
  const fehltBest = liste.some(x => x.punkt === 'bestaetigung' && !x.erfuellt);
  const aktiv = p.ausgaben.filter(x => !x.geloest_am);
  const buchung = (/** @type {string} */ bid) => a.buchungen.find(b => b.id === bid);
  const darfKorrigieren = p.stand === 'beschlossen' && darfFoerderung(r) && p.ausgaben.length === 0 && p.erhoehungen.length === 0 && !p.zweckbindung_id;
  /** @param {string} text */
  const fertig = text => { setDialog(null); setLoesenA(null); setErhoehungWeg(null); setMeldung({ ok: true, text }); laden(); geaendert(); };
  /** @param {NonNullable<typeof dialog>} x @param {string} text @param {boolean} [haupt] */
  const knopf = (x, text, haupt) => <button type="button" class={haupt ? 'knopf primaer' : 'knopf sekundaer'} onClick={() => setDialog(x)}>{x === 'zuordnen' && <Icon name="plus" />}{text}</button>;
  return (
    <>
      {pfad}
      <div class="kopf-detail">
        <div><h1>{p.titel}</h1><div class="unter"><span class={`kat-marke ${KATEGORIEN[p.kategorie]}`}>{T.wunschDialog.kategorien[p.kategorie]}</span>
          <span class="herkunft">{T.herkunft[p.herkunft]}</span><Status s={p.stand} projekt /></div></div>
        {(schritte.length > 0 || darfKorrigieren) && <div class="nur-breit"><div class="knoepfe-leiste">
          {darfKorrigieren && <button type="button" class="knopf sekundaer" onClick={korrigieren}>{D.korrigieren}</button>}
          {schritte.includes('zuruecknehmen') && knopf('zuruecknehmen', D.zuruecknehmen)}
          {schritte.includes('erhoehung') && knopf('erhoehung', D.erhoehung)}
          {schritte.includes('binden') && knopf('binden', D.binden)}
          {schritte.includes('umgesetzt') && knopf('umgesetzt', p.stand === 'umgesetzt' ? D.umgesetztKorrigieren : D.umgesetzt)}
          {schritte.includes('abrechnen') && knopf('abrechnen', D.abrechnen)}
          {schritte.includes('zuordnen') && knopf('zuordnen', D.zuordnen, true)}
        </div></div>}
      </div>
      <Meldung m={meldung ?? von} />
      {fehltBest && p.stand === 'umgesetzt' && <p class="kasten-warnung"><Icon name="warnung" /><span><b>{D.weiterleitungFehlt}</b> {D.weiterleitungText}</span></p>}
      <Ablauf p={p} />
      <div class="raster">
        <div class="spalte">
          <section class="box" aria-labelledby="projekt-budget"><h2 id="projekt-budget">{D.budget}</h2>
            <div class="budget">
              <div><span>{p.erhoehungen.length ? D.mitErhoehung : D.beschlossen}</span><b>{euro(p.budget)}</b></div>
              <div><span>{D.ausgegeben}</span><b>{euro(p.ausgegeben)}</b></div>
              <div><span>{D.rest}</span><b class="rest">{euro(p.rest)}</b></div>
            </div>
            <span class="fortschritt gross" aria-hidden="true"><span style={{ width: `${anteil(p.ausgegeben, p.budget)}%` }} /></span>
            {a.bindung ? <p class="verknuepft"><Icon name="schloss" /><span>{D.zweckbindung} <a href={adresse(`kasse/zweckbindung/${a.bindung.id}`)}>{a.bindung.bezeichnung}</a>
              {a.bindung.offen ? D.bindung(euro(a.bindung.rest)) : D.bindungAufgeloest}</span></p>
              : laeuft(p.stand) && <p class="leise klein-text">{D.keineBindung}</p>}
          </section>
          <section class="box" aria-labelledby="projekt-ausgaben"><h2 id="projekt-ausgaben">{D.ausgabenTitel}</h2>
            {aktiv.length === 0 ? <p class="leise klein-text">{D.keineAusgaben}</p> : (
              <table class="tabelle">
                <thead><tr><th scope="col">{D.buchung}</th><th scope="col">{D.empfaenger}</th><th scope="col" class="betrag">{D.betrag}</th>{schritte.includes('loesen') && <th scope="col"><span class="unsichtbar">{D.loesen}</span></th>}</tr></thead>
                <tbody>
                  {aktiv.map(x => {
                    const b = buchung(x.buchung_id);
                    return (
                      <tr key={x.id}>
                        <td class="jahr"><a href={adresse(`kasse/buchung/${x.buchung_id}`)}>{b?.nummer ?? D.zurBuchung}</a>{b && <small>{datumKurz(b.datum)}</small>}</td>
                        <td><b>{b?.gegenpartei ?? ''}</b><small>{b?.text ?? ''}</small></td>
                        <td class="betrag">{euro(x.betrag)}{b && -b.betrag !== x.betrag && <small>{D.vonGesamt(euro(-b.betrag))}</small>}</td>
                        {schritte.includes('loesen') && <td><button type="button" class="knopf sekundaer klein nur-breit" aria-label={D.loesenLabel(b?.nummer ?? '')}
                          onClick={() => setLoesenA({ id: x.id, nummer: b?.nummer ?? '' })}>{D.loesen}</button></td>}
                      </tr>
                    );
                  })}
                  <tr class="summe"><td colSpan={2}>{D.summe}</td><td class="betrag">{euro(p.ausgegeben)}</td>{schritte.includes('loesen') && <td />}</tr>
                </tbody>
              </table>)}
            <p class="leise klein-text">{D.ausgabenHinweis}</p>
          </section>
          {laeuft(p.stand) && <section class="box" aria-labelledby="projekt-pruef"><h2 id="projekt-pruef">{D.pruefTitel}</h2>
            <Pruefliste p={p} liste={liste} bindung={!!a.bindung?.offen}
              nachreichen={darfBuchen(r) && aktiv.length > 0 ? adresse(`kasse/buchung/${aktiv[0].buchung_id}`) : null} /></section>}
        </div>
        <div class="spalte">
          <section class="box" aria-labelledby="projekt-beschluss"><h2 id="projekt-beschluss">{D.beschlussTitel}</h2><dl>
            <dt>{T.detail.verfahren[p.verfahren ?? 'sitzung']}</dt>
            <dd>{p.beschluss_am && datumKurz(p.beschluss_am)} · {p.verfahren === 'umlauf' ? T.alleZugestimmt : T.detail.stimmenText(p.ja_stimmen ?? 0, p.nein_stimmen ?? 0, p.enthaltungen ?? 0)}
              {p.stichentscheid && <span class="unterzeile">{T.detail.stichentscheid}</span>}</dd>
            <dt>{T.detail.betragBeschlossen}</dt><dd>{euro(p.betrag_beschlossen ?? 0)}{p.betrag_geschaetzt !== null && D.geschaetzt(euro(p.betrag_geschaetzt))}</dd>
            {p.fundstelle && <><dt>{T.detail.fundstelle}</dt><dd>{p.fundstelle}</dd></>}
            {p.erhoehungen.length > 0 && <><dt>{D.erhoehungenTitel}</dt>{p.erhoehungen.map(e => (
              <dd key={e.id}>{D.erhoehungText(euro(e.betrag), `${datumKurz(e.beschluss_am)} · ${e.verfahren === 'umlauf' ? P.umlauf : P.sitzung(e.ja_stimmen, e.nein_stimmen)}`)}
                {e.fundstelle && <span class="unterzeile">{e.fundstelle}</span>}
                {darfFoerderung(r) && laeuft(p.stand) && <button type="button" class="knopf sekundaer klein nur-breit" aria-label={D.erhoehungLoeschenLabel(datumKurz(e.beschluss_am))}
                  onClick={() => setErhoehungWeg(e)}>{D.erhoehungLoeschen}</button>}</dd>))}</>}
            <dt>{D.beschreibung}</dt><dd class="zeilen">{p.beschreibung || <span class="leise">{T.detail.keineBeschreibung}</span>}</dd>
            {p.umgesetzt_am && <><dt>{D.umgesetztTitel}</dt><dd>{datumKurz(p.umgesetzt_am)}{p.umgesetzt_text && ` – ${p.umgesetzt_text}`}
              {p.umgesetzt_von_mitglied && <span class="unterzeile">{a.namen.get(p.umgesetzt_von_mitglied) ?? ''}</span>}</dd></>}
            {p.abgerechnet_am && <><dt>{D.abrechnungTitel}</dt><dd>{D.amVon(datumKurz(p.abgerechnet_am), a.namen.get(p.abgerechnet_von_mitglied ?? '') ?? '')}
              <span class="unterzeile zeilen">{p.bericht}</span></dd></>}
            {p.ruecknahme_am && !p.abgerechnet_am && <><dt>{D.abrechnungTitel}</dt><dd>{D.zurueckgenommen(datumKurz(p.ruecknahme_am.slice(0, 10)), p.ruecknahme_grund ?? '')}</dd></>}
          </dl></section>
          {verlauf}
        </div>
      </div>
      {dialog === 'zuordnen' && <ZuordnenDialog p={p} erhoehung={schritte.includes('erhoehung') ? () => setDialog('erhoehung') : null}
        fertig={ok => (ok ? fertig(P.zuordnenDialog.gespeichert) : setDialog(null))} />}
      {dialog === 'erhoehung' && <ErhoehungDialog p={p} aemter={aemter} fertig={ok => (ok ? fertig(P.erhoehungDialog.gespeichert) : setDialog(null))} />}
      {dialog === 'umgesetzt' && <UmgesetztDialog p={p} fertig={ok => (ok ? fertig(P.umgesetztDialog.gespeichert) : setDialog(null))} />}
      {dialog === 'binden' && <BindenDialog p={p} betrag={bindbar} frei={frei} fertig={ok => (ok ? fertig(P.bindenDialog.gespeichert) : setDialog(null))} />}
      {dialog === 'abrechnen' && <AbrechnenDialog p={p} liste={liste} bindung={!!a.bindung?.offen} fertig={ok => (ok ? fertig(P.abrechnenDialog.gespeichert) : setDialog(null))} />}
      {dialog === 'zuruecknehmen' && <GrundDialog texte={P.zuruecknehmenDialog} id="ruecknahme" aufruf={(c, g) => zuruecknehmen(c, p.id, g)}
        fertig={ok => (ok ? fertig(P.zuruecknehmenDialog.gespeichert) : setDialog(null))} />}
      {loesenA && <GrundDialog texte={P.loesenDialog} id="loesen" aufruf={(c, g) => loesen(c, loesenA.id, g)}
        fertig={ok => (ok ? fertig(P.loesenDialog.gespeichert) : setLoesenA(null))} />}
      {erhoehungWeg && <ErhoehungLoeschenDialog e={erhoehungWeg} fertig={ok => (ok ? fertig(P.erhoehungLoeschenDialog.gespeichert) : setErhoehungWeg(null))} />}
    </>
  );
}

/**
 * Prüfliste vor dem Abrechnen (umgesetzt, Belege, Bestätigung des Trägers, Zweckbindung); nachreichen: Adresse der
 * Buchung, an der die Bestätigung des Trägers hochgeladen wird (Kassenwart).
 * @param {{ p: Projekt, liste: ReturnType<typeof pruefliste>, bindung: boolean, nachreichen?: string | null }} props
 */
function Pruefliste({ p, liste, bindung, nachreichen = null }) {
  const D = P.detail;
  const n = p.ausgaben.filter(x => !x.geloest_am).length;
  /** @param {{ punkt: string, erfuellt: boolean }} x */
  const text = x => (x.punkt === 'umgesetzt' ? (x.erfuellt && p.umgesetzt_am ? D.pUmgesetzt(datumKurz(p.umgesetzt_am)) : D.pNichtUmgesetzt)
    : x.punkt === 'belege' ? (x.erfuellt ? D.pBelege(n) : D.pBelegeFehlen)
      : x.erfuellt ? D.pBestaetigung : D.pBestaetigungFehlt);
  return (
    <ul class="pruefliste">
      {liste.map(x => <li key={x.punkt} class={x.erfuellt ? 'ok' : 'warn'}><Icon name={x.erfuellt ? 'ok' : 'warnung'} /><span>{text(x)}
        {!x.erfuellt && x.punkt === 'bestaetigung' && nachreichen && <><br /><a class="knopf sekundaer klein" href={nachreichen}><Icon name="beleg" />{D.nachreichen}</a></>}</span></li>)}
      <li class="ok"><Icon name="ok" /><span>{bindung ? D.pBindung : D.pKeineBindung}</span></li>
    </ul>
  );
}

/**
 * Feld mit Pflichtstern und Hilfe oder Fehler.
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

/** Cent als Eingabe („36,10“) @param {number} cent */
const eingabe = cent => (cent / 100).toFixed(2).replace('.', ',');

/**
 * Ausgabe zuordnen (Mockup F2, S3): Teilbetrag, höchstens der Rest des Budgets – sonst nur den Rest oder zuerst Erhöhung.
 * @param {{ p: Projekt, erhoehung: (() => void) | null, fertig: (ok: boolean) => void }} props
 */
function ZuordnenDialog({ p, erhoehung, fertig }) {
  const D = P.zuordnenDialog;
  const [liste, setListe] = useState(/** @type {Awaited<ReturnType<typeof ladeZuordenbar>> | 'laedt'} */ ('laedt'));
  const [wahl, setWahl] = useState('');
  const [betrag, setBetrag] = useState('');
  const [fehler, setFehler] = useState(/** @type {string | null} */ (null));
  const [sendet, setSendet] = useState(false);
  useEffect(() => {
    const client = supabase();
    if (!client || !p.beschluss_am) { setListe(null); return; }
    ladeZuordenbar(client, p.beschluss_am).then(setListe);
  }, [p.beschluss_am]);
  const ausgaben = liste === 'laedt' || liste === null ? [] : liste;
  const x = ausgaben.find(b => b.id === wahl) ?? null;
  const cent = centAus(betrag);
  const h = zuordnenHindernis({ stand: p.stand, beschluss_am: p.beschluss_am ?? '', rest: p.rest },
    x && { art: x.art, datum: x.datum, bereich: x.bereich, storniert: false, offen: x.offen }, cent);
  const fx = h === 'budget' && cent !== null ? D.fehler.budget(euro(cent - p.rest)) : h === 'ausgabe_rest' && x ? D.fehler.ausgabe_rest(euro(x.offen))
    : h === 'betrag' && betrag !== '' ? D.fehler.betrag : undefined;
  return (
    <Dialog titel={D.titel} id="zuordnen-titel" knopf={D.knopf} fehler={fehler} sendet={sendet} gesperrt={h !== null} fertig={fertig}
      absenden={async () => { if (x && cent !== null && h === null) await senden(c => zuordnen(c, p.id, x.id, cent), setSendet, setFehler, fertig); }}>
      <p class="zeile"><span>{D.projekt}</span> <span>{D.projektText(p.titel, euro(p.rest))}</span></p>
      {liste === 'laedt' ? <p class="leise" role="status">{D.laedt}</p> : liste === null ? <p class="meldung fehler" role="alert">{P.ladeFehler}</p>
        : ausgaben.length === 0 ? <p class="kasten-info klein-text"><Icon name="info" /><span>{D.keine}</span></p> : <>
          <DFeld id="zuordnen-ausgabe" label={D.ausgabe} pflicht hilfe={D.ausgabeHilfe}>
            <select id="zuordnen-ausgabe" aria-describedby="zuordnen-ausgabe-hilfe" value={wahl} onChange={e => {
              const id = e.currentTarget.value;
              setWahl(id);
              const neu = ausgaben.find(b => b.id === id);
              if (neu) setBetrag(eingabe(neu.offen));
            }}>
              <option value="">{D.waehlen}</option>
              {ausgaben.map(b => <option key={b.id} value={b.id}>{D.option(b.nummer, datumKurz(b.datum), b.gegenpartei ?? '', euro(b.offen), b.text)}</option>)}
            </select></DFeld>
          <Feld id="zuordnen-betrag" label={D.betrag} hilfe={D.betragHilfe} fehler={fx}>
            <input id="zuordnen-betrag" inputMode="decimal" aria-describedby="zuordnen-betrag-hilfe" value={betrag} onInput={e => setBetrag(e.currentTarget.value)} /></Feld>
          {h === 'budget' && <div class="kasten-warnung klein-text" role="status"><Icon name="warnung" /><span><b>{D.ueberTitel}</b> {D.ueberText(euro(p.rest))}
            <span class="knoepfe-leiste">
              {p.rest > 0 && <button type="button" class="knopf sekundaer klein" onClick={() => setBetrag(eingabe(p.rest))}>{D.nurRest(euro(p.rest))}</button>}
              {erhoehung && <button type="button" class="knopf sekundaer klein" onClick={erhoehung}>{D.erhoehung}</button>}
            </span></span></div>}
        </>}
    </Dialog>
  );
}

/** Erhöhung eintragen (Beschluss wie beim Wunsch) @param {{ p: Projekt, aemter: Aemter, fertig: (ok: boolean) => void }} props */
function ErhoehungDialog({ p, aemter, fertig }) {
  const D = P.erhoehungDialog;
  const B = T.beschlussDialog;
  const h = heute();
  const [f, setF] = useState(/** @type {import('../daten/projekte.js').ErhoehungFormular} */ ({
    ergebnis: 'beschlossen', datum: h, verfahren: 'sitzung', ja: '', nein: '0', enthaltungen: '0', stichentscheid: false, betrag: '', fundstelle: '',
  }));
  const [gezeigt, setGezeigt] = useState(false);
  const [fehler, setFehler] = useState(/** @type {string | null} */ (null));
  const [sendet, setSendet] = useState(false);
  const vorstand = vorstandAm(aemter, f.datum || h);
  const umlauf = f.verfahren === 'umlauf';
  const ja = Number(f.ja) || 0;
  const nein = Number(f.nein) || 0;
  const daten = umlauf ? { ...f, nein: '0', enthaltungen: '0', stichentscheid: false } : { ...f, stichentscheid: f.stichentscheid && ja === nein };
  const pr = pruefeErhoehung(daten, { heute: h, beschluss: p.beschluss_am ?? h, vorstand });
  /** @param {Partial<typeof f>} x */
  const setze = x => setF({ ...f, ...x });
  const texte = { ...D.fehler, stimmen: B.fehler.stimmen };
  /** @param {string} feld */
  const fx = feld => fehlerText(texte, pr, gezeigt || (feld === 'stimmen' && f.ja !== ''), feld);
  const cent = centAus(f.betrag);
  return (
    <Dialog titel={D.titel} id="erhoehung-titel" knopf={D.knopf} fehler={fehler} sendet={sendet} fertig={fertig}
      absenden={async () => {
        setGezeigt(true);
        if (Object.keys(pr).length === 0) await senden(c => erhoehen(c, p.id, daten), setSendet, setFehler, fertig);
      }}>
      <div class="grid2">
        <Feld id="erhoehung-betrag" label={D.betrag} hilfe={cent !== null && cent > 0 ? D.neuesBudget(euro(p.budget + cent)) : D.betragHilfe(euro(p.budget))} fehler={fx('betrag')}>
          <input id="erhoehung-betrag" inputMode="decimal" aria-describedby="erhoehung-betrag-hilfe" value={f.betrag} onInput={e => setze({ betrag: e.currentTarget.value })} /></Feld>
        <Feld id="erhoehung-datum" label={D.datum} fehler={fx('datum')}>
          <input id="erhoehung-datum" type="date" min={p.beschluss_am ?? undefined} max={h} value={f.datum} onInput={e => setze({ datum: e.currentTarget.value })} /></Feld>
      </div>
      <fieldset class="feld"><legend>{B.verfahren}<span class="pflicht"> *</span></legend><div class="optionen">
        {/** @type {const} */ (['sitzung', 'umlauf']).map(x => <label key={x} class={f.verfahren === x ? 'option an' : 'option'}>
          <input type="radio" name="erhoehung-verfahren" checked={f.verfahren === x} onChange={() => setze(x === 'umlauf' ? { verfahren: x, ja: String(vorstand), nein: '0', enthaltungen: '0', stichentscheid: false } : { verfahren: x })} />{B.verfahren2[x]}</label>)}
      </div></fieldset>
      <div class="mehrheit">
        <Feld id="erhoehung-ja" label={B.ja} hilfe={umlauf ? B.umlaufHilfe(vorstand) : undefined}>
          <input id="erhoehung-ja" inputMode="numeric" maxLength={2} value={f.ja} onInput={e => setze({ ja: e.currentTarget.value })} /></Feld>
        {!umlauf && <>
          <Feld id="erhoehung-nein" label={B.nein}><input id="erhoehung-nein" inputMode="numeric" maxLength={2} value={f.nein} onInput={e => setze({ nein: e.currentTarget.value })} /></Feld>
          <Feld id="erhoehung-enth" label={B.enthaltungen}><input id="erhoehung-enth" inputMode="numeric" maxLength={2} value={f.enthaltungen} onInput={e => setze({ enthaltungen: e.currentTarget.value })} /></Feld>
        </>}
      </div>
      {!umlauf && ja === nein && ja > 0 && <label class="option klein-text"><input type="checkbox" checked={f.stichentscheid} onChange={e => setze({ stichentscheid: e.currentTarget.checked })} />{B.stichentscheid}</label>}
      {fx('stimmen') ? <p class="fehlertext" role="alert"><Icon name="warnung" />{fx('stimmen')}</p>
        : f.ja !== '' && <p class="berechnet" role="status"><Icon name="ok" /> <b>{B.angenommen}</b>{umlauf ? B.umlaufText(vorstand) : B.mehrheitText(ja, ja + nein)}</p>}
      <Feld id="erhoehung-fundstelle" label={B.fundstelle} pflicht={false} hilfe={B.fundstelleHilfe} fehler={fx('fundstelle')}>
        <input id="erhoehung-fundstelle" maxLength={200} aria-describedby="erhoehung-fundstelle-hilfe" value={f.fundstelle} onInput={e => setze({ fundstelle: e.currentTarget.value })} /></Feld>
      <p class="kasten-info klein-text"><Icon name="info" /><span>{D.info}</span></p>
    </Dialog>
  );
}

/** Umgesetzt melden bzw. korrigieren @param {{ p: Projekt, fertig: (ok: boolean) => void }} props */
function UmgesetztDialog({ p, fertig }) {
  const D = P.umgesetztDialog;
  const h = heute();
  const [f, setF] = useState({ datum: p.umgesetzt_am ?? h, text: p.umgesetzt_text ?? '' });
  const [fehler, setFehler] = useState(/** @type {string | null} */ (null));
  const [sendet, setSendet] = useState(false);
  const pr = pruefeUmgesetzt(f, { heute: h, beschluss: p.beschluss_am ?? h });
  return (
    <Dialog titel={p.umgesetzt_am ? D.titelKorrektur : D.titel} id="umgesetzt-titel" knopf={D.knopf} fehler={fehler} sendet={sendet} gesperrt={Object.keys(pr).length > 0} fertig={fertig}
      absenden={() => senden(c => umgesetzt(c, p.id, f), setSendet, setFehler, fertig)}>
      <Feld id="umgesetzt-datum" label={D.datum} fehler={fehlerText(D.fehler, pr, true, 'datum')}>
        <input id="umgesetzt-datum" type="date" min={p.beschluss_am ?? undefined} max={h} value={f.datum} onInput={e => setF({ ...f, datum: e.currentTarget.value })} /></Feld>
      <Feld id="umgesetzt-text" label={D.text} pflicht={false} hilfe={D.textHilfe} fehler={fehlerText(D.fehler, pr, true, 'text')}>
        <input id="umgesetzt-text" maxLength={200} aria-describedby="umgesetzt-text-hilfe" value={f.text} onInput={e => setF({ ...f, text: e.currentTarget.value })} /></Feld>
    </Dialog>
  );
}

/** Geld binden: Zweckbindung über den Rest @param {{ p: Projekt, betrag: number, frei: number | null, fertig: (ok: boolean) => void }} props */
function BindenDialog({ p, betrag, frei, fertig }) {
  const D = P.bindenDialog;
  const [fehler, setFehler] = useState(/** @type {string | null} */ (null));
  const [sendet, setSendet] = useState(false);
  return (
    <Dialog titel={D.titel} id="binden-titel" knopf={D.knopf} fehler={fehler} sendet={sendet} fertig={fertig}
      absenden={() => senden(c => binden(c, p.id), setSendet, setFehler, fertig)}>
      <p><b>{p.titel}</b></p>
      <p class="klein-text">{D.text(euro(betrag))}</p>
      {frei !== null && betrag > frei && <p class="kasten-warnung klein-text"><Icon name="warnung" /><span>{D.ueberFrei(euro(frei))}</span></p>}
    </Dialog>
  );
}

/**
 * Abrechnen (Mockup F2, S5): Prüfliste, Datum, Kurzbericht; der Rest wird frei.
 * @param {{ p: Projekt, liste: ReturnType<typeof pruefliste>, bindung: boolean, fertig: (ok: boolean) => void }} props
 */
function AbrechnenDialog({ p, liste, bindung, fertig }) {
  const D = P.abrechnenDialog;
  const h = heute();
  const [f, setF] = useState({ datum: h, bericht: '' });
  const [gezeigt, setGezeigt] = useState(false);
  const [fehler, setFehler] = useState(/** @type {string | null} */ (null));
  const [sendet, setSendet] = useState(false);
  const pr = pruefeAbrechnung(f, { heute: h, umgesetzt: p.umgesetzt_am ?? h });
  /** @param {string} feld */
  const fx = feld => fehlerText(D.fehler, pr, gezeigt || feld === 'datum', feld);
  return (
    <Dialog titel={D.titel} id="abrechnen-titel" knopf={D.knopf} fehler={fehler} sendet={sendet} gesperrt={!abrechenbar(liste)} fertig={fertig}
      absenden={async () => {
        setGezeigt(true);
        if (Object.keys(pr).length === 0) await senden(c => abrechnen(c, p.id, f), setSendet, setFehler, fertig);
      }}>
      <div class="budget">
        <div><span>{D.budget}</span><b>{euro(p.budget)}</b></div><div><span>{D.ausgegeben}</span><b>{euro(p.ausgegeben)}</b></div>
        <div><span>{D.frei}</span><b class="rest">{euro(p.rest)}</b></div>
      </div>
      <Pruefliste p={p} liste={liste} bindung={bindung} />
      <Feld id="abrechnen-datum" label={D.datum} fehler={fx('datum')}>
        <input id="abrechnen-datum" type="date" min={p.umgesetzt_am ?? undefined} max={h} value={f.datum} onInput={e => setF({ ...f, datum: e.currentTarget.value })} /></Feld>
      <Feld id="abrechnen-bericht" label={D.bericht} hilfe={D.berichtHilfe} fehler={fx('bericht')}>
        <textarea id="abrechnen-bericht" maxLength={1000} aria-describedby="abrechnen-bericht-hilfe" value={f.bericht} onInput={e => setF({ ...f, bericht: e.currentTarget.value })} /></Feld>
      <p class="kasten-info klein-text"><Icon name="info" /><span>{D.info}</span></p>
    </Dialog>
  );
}

/**
 * Dialog mit Grund (Abrechnung zurücknehmen, Zuordnung lösen).
 * @param {{ texte: { titel: string, knopf: string, grund: string, hilfe: string }, id: string,
 *   aufruf: (c: any, grund: string) => Promise<{ wert: any } | { fehler: keyof typeof T.fehler }>, fertig: (ok: boolean) => void }} props
 */
function GrundDialog({ texte, id, aufruf, fertig }) {
  const [grund, setGrund] = useState('');
  const [fehler, setFehler] = useState(/** @type {string | null} */ (null));
  const [sendet, setSendet] = useState(false);
  return (
    <Dialog titel={texte.titel} id={`${id}-titel`} knopf={texte.knopf} fehler={fehler} sendet={sendet} gesperrt={pruefeGrund(grund) !== null} fertig={fertig}
      absenden={() => senden(c => aufruf(c, grund), setSendet, setFehler, fertig)}>
      <DFeld id={`${id}-grund`} label={texte.grund} pflicht hilfe={texte.hilfe}>
        <textarea id={`${id}-grund`} maxLength={200} aria-describedby={`${id}-grund-hilfe`} value={grund} onInput={e => setGrund(e.currentTarget.value)} /></DFeld>
    </Dialog>
  );
}

/** Erhöhung löschen (Fehleingabe) @param {{ e: { id: string, beschluss_am: string, betrag: number }, fertig: (ok: boolean) => void }} props */
function ErhoehungLoeschenDialog({ e, fertig }) {
  const D = P.erhoehungLoeschenDialog;
  const [fehler, setFehler] = useState(/** @type {string | null} */ (null));
  const [sendet, setSendet] = useState(false);
  return (
    <Dialog titel={D.titel} id="erhoehung-weg-titel" knopf={D.knopf} fehler={fehler} sendet={sendet} fertig={fertig}
      absenden={() => senden(c => erhoehungLoeschen(c, e.id), setSendet, setFehler, fertig)}>
      <p><b>{P.detail.erhoehungText(euro(e.betrag), datumKurz(e.beschluss_am))}</b></p>
      <p class="klein-text">{D.text}</p>
    </Dialog>
  );
}
