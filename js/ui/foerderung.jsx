/*
 * Förderung → Förderwünsche (F1b, Mockup F1, ADR 0026): Kacheln, Liste mit Filter nach Stand und Jahr, Wunsch erfassen
 * und bearbeiten, ansehen mit Ablauf und Verlauf, in Beratung nehmen, Beschluss eintragen bzw. korrigieren (Sitzung oder
 * Umlauf), zurückziehen, löschen. Schreiben jedes Vorstandsmitglied (F53); mobil nur lesen. Regeln aus
 * js/regeln/foerderung.js, die Datenbank prüft dasselbe und die Rechte.
 * Satzung: § 2 Abs. 2, § 7 Abs. 4, § 7 Abs. 5, § 7 Abs. 7
 */
import { useEffect, useState } from 'preact/hooks';
import { centAus, euro } from '../daten/beitraege.js';
import {
  beratung, beschluss, ladeFoerderwuensche, ladeFrei, ladeVerlauf, loeschen, pruefeBeschluss, pruefeWunsch, speichern, vorstandAm, zurueckziehen,
} from '../daten/foerderung.js';
import { ladeNamen } from '../daten/mitglieder.js';
import { darfFoerderung } from '../daten/rolle.js';
import { supabase } from '../daten/supabase.js';
import { beschlussfaehigFraglich, KATEGORIEN, offen, schritte, summeBeschlossen, ueberFrei } from '../regeln/foerderung.js';
import { istProjekt } from '../regeln/projekte.js';
import { adresse } from '../route.js';
import { Texte } from '../texte.js';
import { datumIso, datumKurz } from '../zeit.js';
import { gehe, rolle } from './core.js';
import { Dialog, DFeld } from './dialog.jsx';
import { Icon } from './icons.jsx';
import { Meldung } from './kasse.jsx';
import { MittelverwendungSeite } from './mittelverwendung.jsx';
import { ProjektAnsicht, ProjekteSeite, Reiter, Status } from './projekte.jsx';
import { TeilhabeSeite } from './teilhabe.jsx';

const T = Texte.foerderung;
const heute = () => datumIso(new Date());
/** @typedef {import('../daten/foerderung.js').Foerderwunsch} Wunsch */
/** @typedef {import('../regeln/foerderung.js').Stand} Stand */
/** @typedef {{ wuensche: Wunsch[], aemter: { mitglied_id: string, von: string, bis: string | null }[], frei: number | null }} Daten */
/** @typedef {{ ok: boolean, text: string } | null} M */

/** Cent als Eingabe („850,00“) @param {number | null} cent */
const eingabe = cent => (cent === null ? '' : (cent / 100).toFixed(2).replace('.', ','));

/** @param {{ unter?: string }} props */
export function Foerderung({ unter }) {
  const w = unter?.match(/^wunsch\/([^/]+)$/);
  if (w) return <WunschSeite key={w[1]} id={w[1]} />;
  if (unter === 'projekte') return <ProjekteSeite />;
  if (unter === 'mittelverwendung') return <MittelverwendungSeite />;
  if (unter === 'teilhabe') return <TeilhabeSeite />;
  return <WuenscheSeite />;
}

/** Daten laden */
function useFoerderung() {
  const [d, setD] = useState(/** @type {Daten | null | 'laedt'} */ ('laedt'));
  const laden = () => {
    const client = supabase();
    if (!client) { setD(null); return; }
    Promise.all([ladeFoerderwuensche(client), ladeFrei(client)]).then(([x, frei]) => setD(x ? { ...x, frei } : null));
  };
  useEffect(laden, []);
  return /** @type {const} */ ([d, laden]);
}

/** Kategorie als Marke @param {{ k: Wunsch['kategorie'] }} props */
const Kategorie = ({ k }) => <span class={`kat-marke ${KATEGORIEN[k]}`}>{T.kategorien[k]}</span>;

/** Zeile unter dem Titel: Sitzung bzw. Beschluss mit Stimmen, Grund @param {{ w: Wunsch }} props */
function Unterzeile({ w }) {
  if (w.stand === 'beratung' && w.beratung_am) return <small>{T.sitzung(datumKurz(w.beratung_am))}</small>;
  if (w.stand === 'zurueckgezogen' && w.entschieden_am) return <small>{T.zurueckgezogenAm(datumKurz(w.entschieden_am))} · {w.grund}</small>;
  if (w.beschluss_am) {
    const wie = w.verfahren === 'umlauf' ? `${T.umlauf(datumKurz(w.beschluss_am))} · ${T.alleZugestimmt}` : `${T.sitzung(datumKurz(w.beschluss_am))} · ${T.stimmen(w.ja_stimmen ?? 0, w.nein_stimmen ?? 0)}`;
    return <small>{wie}{w.stand === 'abgelehnt' && ` · ${w.grund}`}</small>;
  }
  return w.beschreibung ? <small>{w.beschreibung.split('\n')[0]}</small> : null;
}

/** Jahr eines Wunsches: Beschluss bzw. Entscheidung, sonst Eingang @param {Wunsch} w */
const jahrVon = w => Number((w.beschluss_am ?? w.entschieden_am ?? w.eingereicht_am).slice(0, 4));

/** Förderung → Förderwünsche (Mockup F1, S1, S5, S6) */
function WuenscheSeite() {
  const [d, laden] = useFoerderung();
  const jetzt = Number(heute().slice(0, 4));
  const [filter, setFilter] = useState(/** @type {'offen' | 'beschlossen' | 'beendet' | 'alle'} */ ('offen'));
  const [jahr, setJahr] = useState(jetzt);
  const [suche, setSuche] = useState('');
  const [dialog, setDialog] = useState(false);
  const [meldung, setMeldung] = useState(/** @type {M} */ (null));
  const darf = darfFoerderung(rolle.value);
  const kopf = <>
    <div class="seitentitel"><h1>{T.titel}</h1>
      {darf && d && d !== 'laedt' && <button type="button" class="knopf primaer nur-breit" onClick={() => setDialog(true)}><Icon name="plus" />{T.erfassen}</button>}</div>
    <Reiter aktiv="wuensche" />
  </>;
  if (d === 'laedt') return <>{kopf}<p class="leise" role="status">{T.laedt}</p></>;
  if (d === null) return <>{kopf}<div class="meldung fehler" role="alert"><Icon name="warnung" /><span>{T.ladeFehler}</span></div></>;
  const offene = d.wuensche.filter(w => offen(w.stand));
  const imJahr = d.wuensche.filter(w => jahrVon(w) === jahr);
  const gruppe = {
    offen: offene,
    beschlossen: imJahr.filter(w => istProjekt(w.stand)),
    beendet: imJahr.filter(w => w.stand === 'abgelehnt' || w.stand === 'zurueckgezogen'),
    alle: d.wuensche.filter(w => offen(w.stand) || jahrVon(w) === jahr),
  };
  const s = suche.trim().toLocaleLowerCase('de');
  const zeilen = gruppe[filter].filter(w => !s || w.titel.toLocaleLowerCase('de').includes(s));
  const jahre = [...new Set([jetzt, ...d.wuensche.map(jahrVon)])].sort((a, b) => b - a);
  const mitBeschluss = filter !== 'offen';
  const beschlossenJahr = d.wuensche.filter(w => istProjekt(w.stand) && w.beschluss_am?.startsWith(`${jetzt}-`));
  return (
    <>
      {kopf}
      <Meldung m={meldung} />
      <div class="kacheln konten-kacheln">
        <div class="kachel"><span class="bez">{T.kacheln.offen}</span><span class="wert">{offene.length}</span>
          <span class="bez">{T.kacheln.offenText(euro(offene.reduce((x, w) => x + (w.betrag_geschaetzt ?? 0), 0)), offene.filter(w => w.stand === 'beratung').length)}</span></div>
        <div class="kachel"><span class="bez">{T.kacheln.beschlossen(jetzt)}</span><span class="wert">{euro(summeBeschlossen(d.wuensche, jetzt))}</span>
          <span class="bez">{T.kacheln.beschlossenText(beschlossenJahr.length)}</span></div>
        {d.frei !== null && <div class="kachel"><span class="bez">{T.kacheln.frei}</span><span class={d.frei < 0 ? 'wert minus' : 'wert frei'}>{euro(d.frei)}</span>
          <span class="bez">{T.kacheln.freiText}</span></div>}
      </div>
      <div class="werkzeugleiste foerder-werkzeug">
        <div class="filter" role="group" aria-label={T.filterTitel}>
          {/** @type {const} */ (['offen', 'beschlossen', 'beendet', 'alle']).map(f => (
            <button type="button" key={f} aria-pressed={filter === f} onClick={() => setFilter(f)}>{f === 'alle' ? T.filter.alle : T.filterZahl(T.filter[f], gruppe[f].length)}</button>))}
        </div>
        {filter !== 'offen' && <div class="feld"><label for="foerder-jahr">{T.jahr}</label>
          <select id="foerder-jahr" value={jahr} onChange={e => setJahr(Number(e.currentTarget.value))}>{jahre.map(j => <option key={j} value={j}>{j}</option>)}</select></div>}
        <div class="suche nur-breit"><Icon name="suche" /><input type="search" placeholder={T.suchen} aria-label={T.suchen} value={suche} onInput={e => setSuche(e.currentTarget.value)} /></div>
      </div>
      {zeilen.length === 0 ? <p class="leise">{T.keine}</p> : <>
        <table class="tabelle nur-breit-tabelle foerderwuensche">
          <thead><tr>
            <th scope="col">{T.spalten.eingereicht}</th><th scope="col">{T.spalten.wunsch}</th><th scope="col">{T.spalten.kategorie}</th><th scope="col">{T.spalten.von}</th>
            <th scope="col" class="betrag">{T.spalten.geschaetzt}</th>{mitBeschluss && <th scope="col" class="betrag">{T.spalten.beschlossen}</th>}<th scope="col">{T.spalten.stand}</th>
          </tr></thead>
          <tbody>
            {zeilen.map(w => (
              <tr key={w.id}>
                <td>{datumKurz(w.eingereicht_am)}</td>
                <td><a href={adresse(`foerderung/wunsch/${w.id}`)}><b>{w.titel}</b></a><Unterzeile w={w} /></td>
                <td><Kategorie k={w.kategorie} /></td>
                <td><span class="herkunft">{T.herkunft[w.herkunft]}</span></td>
                <td class="betrag">{w.betrag_geschaetzt === null ? '–' : euro(w.betrag_geschaetzt)}</td>
                {mitBeschluss && <td class="betrag">{w.betrag_beschlossen === null ? '–' : <b>{euro(w.betrag_beschlossen)}</b>}</td>}
                <td><Status s={w.stand} /></td>
              </tr>
            ))}
            {(filter === 'beschlossen' || filter === 'alle') && <tr class="summe"><td colSpan={5}>{T.summe(jahr)}</td><td class="betrag">{euro(summeBeschlossen(d.wuensche, jahr))}</td><td /></tr>}
          </tbody>
        </table>
        <ul class="karten nur-schmal-karten">
          {zeilen.map(w => (
            <li class="mkarte" key={w.id}>
              <span class="oben"><a class="name" href={adresse(`foerderung/wunsch/${w.id}`)}>{w.titel}</a><b>{euro(w.betrag_beschlossen ?? w.betrag_geschaetzt ?? 0)}</b></span>
              <span class="unter"><Status s={w.stand} /> {T.kategorien[w.kategorie]} · {T.herkunft[w.herkunft]}</span>
              <span class="unter"><Unterzeile w={w} /></span>
            </li>
          ))}
        </ul>
      </>}
      <p class="leise klein-text">{T.hinweis} {filter !== 'offen' && T.hinweisEndgueltig}</p>
      <p class="leise klein-text nur-schmal">{T.mobilHinweis}</p>
      {!darf && <p class="leise klein-text nur-breit">{T.nurLesen}</p>}
      {dialog && <WunschDialog fertig={(ok, id) => {
        setDialog(false);
        if (ok && id) gehe(adresse(`foerderung/wunsch/${id}`)); else if (ok) { setMeldung({ ok: true, text: T.wunschDialog.erfasst }); laden(); }
      }} />}
    </>
  );
}

/** Ablauf eingereicht → Beratung → Entscheidung (danach als Projekt) @param {{ w: Wunsch }} props */
function Ablauf({ w }) {
  const A = T.detail.ablaufSchritte;
  const entschieden = !offen(w.stand);
  const beraten = w.stand === 'beratung' || (entschieden && w.beratung_am !== null);
  return (
    <ol class="ablauf" aria-label={T.detail.ablauf}>
      <li class="fertig"><b>{A.eingereicht}</b>{datumKurz(w.eingereicht_am)}</li>
      <li class={w.stand === 'beratung' ? 'jetzt' : beraten ? 'fertig' : undefined}><b>{A.beratung}</b>{w.beratung_am ? T.sitzung(datumKurz(w.beratung_am)) : ''}</li>
      <li class={entschieden ? 'jetzt' : undefined}><b>{entschieden ? T.staende[w.stand] : A.entscheidung}</b>
        {w.stand === 'beschlossen' ? euro(w.betrag_beschlossen ?? 0) : entschieden && w.entschieden_am ? datumKurz(w.beschluss_am ?? w.entschieden_am) : T.detail.beschlussVorstand}</li>
      <li class="spaeter"><b>{A.umgesetzt}</b>{T.detail.alsProjekt}</li>
      <li class="spaeter"><b>{A.abgerechnet}</b>{T.detail.alsProjekt}</li>
    </ol>
  );
}

/** Wert eines Feldes im Verlauf @param {string} feld @param {unknown} v */
function wert(feld, v) {
  if (v === null || v === '') return '–';
  if (feld === 'betrag_geschaetzt' || feld === 'betrag_beschlossen') return euro(Number(v));
  if (feld === 'stand') return T.staende[/** @type {Stand} */ (v)] ?? String(v);
  if (feld === 'kategorie') return T.kategorien[/** @type {Wunsch['kategorie']} */ (v)] ?? String(v);
  if (feld === 'herkunft') return T.herkunft[/** @type {'kita' | 'verein'} */ (v)] ?? String(v);
  if (feld === 'verfahren') return T.detail.verfahren[/** @type {'sitzung' | 'umlauf'} */ (v)] ?? String(v);
  if (feld === 'zweckbindung_id') return T.detail.gebunden;
  if (typeof v === 'boolean') return v ? T.detail.ja : T.detail.nein;
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(v))) return datumKurz(String(v));
  return String(v);
}

/** Förderwunsch ansehen (Mockup F1, S3) @param {{ id: string }} props */
function WunschSeite({ id }) {
  const [d, laden] = useFoerderung();
  const [verlauf, setVerlauf] = useState(/** @type {import('../daten/foerderung.js').Eintrag[] | null} */ (null));
  const [namen, setNamen] = useState(/** @type {Map<string, string>} */ (new Map()));
  const [dialog, setDialog] = useState(/** @type {'aendern' | 'beratung' | 'beschluss' | 'korrigieren' | 'zurueckziehen' | 'loeschen' | null} */ (null));
  const [meldung, setMeldung] = useState(/** @type {M} */ (null));
  const D = T.detail;
  const w = d && d !== 'laedt' ? d.wuensche.find(x => x.id === id) : undefined;
  const neuLaden = () => {
    laden();
    const client = supabase();
    if (client) ladeVerlauf(client, id).then(setVerlauf);
  };
  useEffect(() => { const client = supabase(); if (client) ladeVerlauf(client, id).then(setVerlauf); }, [id]);
  const erfasser = w?.erfasst_von_mitglied;
  useEffect(() => {
    const client = supabase();
    if (client && erfasser) ladeNamen(client, [erfasser]).then(setNamen);
  }, [erfasser]);
  const [version, setVersion] = useState(0);
  /** @param {string} text */
  const fertig = text => { setDialog(null); setMeldung({ ok: true, text }); neuLaden(); setVersion(v => v + 1); };
  const pfad = <div class="pfad"><a href={adresse('foerderung')}>{T.titel}</a> › <a href={adresse('foerderung')}>{D.pfad}</a></div>;
  if (d === 'laedt') return <>{pfad}<p class="leise" role="status">{T.laedt}</p></>;
  if (d === null) return <>{pfad}<div class="meldung fehler" role="alert"><Icon name="warnung" /><span>{T.ladeFehler}</span></div></>;
  if (!w) return <>{pfad}<Meldung m={meldung} /><p>{D.unbekannt}</p></>;
  const verlaufBox = (
    <section class="box" aria-labelledby="wunsch-verlauf"><h2 id="wunsch-verlauf"><Icon name="verlauf" />{D.verlauf}</h2>
      {verlauf === null ? <p class="leise klein-text">{T.laedt}</p> : verlauf.length === 0 ? <p class="leise klein-text">{D.verlaufLeer}</p> : (
        <ol class="verlauf">{verlauf.map((e, i) => (
          <li key={i}>
            <span class="wann">{datumKurz(e.am.slice(0, 10))}<br />{e.am.slice(11, 16)}</span>
            <span><b>{D.aktionen[e.aktion]}</b>
              {e.felder.map(f => <span class="feldwechsel" key={f.feld}>{D.felder[/** @type {keyof typeof D.felder} */ (f.feld)] ?? f.feld}: <span class="alt">{wert(f.feld, f.alt)}</span> → {wert(f.feld, f.neu)}</span>)}
              <span class="wer">{e.von ?? Texte.mitglieder.quelle[/** @type {keyof typeof Texte.mitglieder.quelle} */ (e.rolle)] ?? D.vorstand}</span></span>
          </li>))}
        </ol>)}
    </section>
  );
  if (istProjekt(w.stand)) {
    return <>
      <ProjektAnsicht key={version} id={w.id} aemter={d.aemter} frei={d.frei} verlauf={verlaufBox} korrigieren={() => setDialog('korrigieren')} geaendert={neuLaden} meldung={meldung} />
      {dialog === 'korrigieren' && <BeschlussDialog key={w.beschluss_am} w={w} d={d} fertig={ok => (ok ? fertig(T.beschlussDialog.korrigiert) : setDialog(null))} />}
    </>;
  }
  const moeglich = darfFoerderung(rolle.value) ? schritte(w.stand) : [];
  /** @param {typeof dialog} x @param {string} text @param {boolean} [haupt] */
  const knopf = (x, text, haupt) => <button type="button" class={haupt ? 'knopf primaer' : 'knopf sekundaer'} onClick={() => setDialog(x)}>{x === 'aendern' && <Icon name="stift" />}{text}</button>;
  return (
    <>
      {pfad}
      <div class="kopf-detail">
        <div><h1>{w.titel}</h1><div class="unter"><span class={`kat-marke ${KATEGORIEN[w.kategorie]}`}>{T.wunschDialog.kategorien[w.kategorie]}</span>
          <span class="herkunft">{T.herkunft[w.herkunft]}</span><Status s={w.stand} /></div></div>
        {moeglich.length > 0 && <div class="nur-breit"><div class="knoepfe-leiste">
          {moeglich.includes('loeschen') && knopf('loeschen', D.loeschen)}
          {moeglich.includes('aendern') && knopf('aendern', D.bearbeiten)}
          {moeglich.includes('zurueckziehen') && knopf('zurueckziehen', D.zurueckziehen)}
          {moeglich.includes('beratung') && knopf('beratung', w.stand === 'beratung' ? D.beratungAendern : D.beratung)}
          {moeglich.includes('beschluss') && knopf('beschluss', D.beschluss, true)}
          {moeglich.includes('korrigieren') && knopf('korrigieren', D.korrigieren)}
        </div></div>}
      </div>
      <Meldung m={meldung} />
      <Ablauf w={w} />
      <div class="raster">
        <div class="spalte">
          <section class="box" aria-labelledby="wunsch-box"><h2 id="wunsch-box">{D.wunsch}</h2><dl>
            <dt>{D.beschreibung}</dt><dd class="zeilen">{w.beschreibung || <span class="leise">{D.keineBeschreibung}</span>}</dd>
            <dt>{D.kategorie}</dt><dd>{T.kategorienLang[w.kategorie]}</dd>
            <dt>{D.von}</dt><dd>{D.vonText(T.herkunft[w.herkunft], datumKurz(w.eingereicht_am))}</dd>
            <dt>{D.geschaetzt}</dt><dd>{w.betrag_geschaetzt === null ? <span class="leise">{D.ohneBetrag}</span> : euro(w.betrag_geschaetzt)}</dd>
            {w.beratung_am && <><dt>{D.beratungTitel}</dt><dd>{D.beratungText(datumKurz(w.beratung_am))}</dd></>}
            {w.beschluss_am && <><dt>{D.beschlussTitel}</dt><dd>{D.beschlussText(D.verfahren[w.verfahren ?? 'sitzung'], datumKurz(w.beschluss_am))}
              <span class="unterzeile">{w.verfahren === 'umlauf' ? T.alleZugestimmt : D.stimmenText(w.ja_stimmen ?? 0, w.nein_stimmen ?? 0, w.enthaltungen ?? 0)}</span>
              {w.stichentscheid && <span class="unterzeile">{D.stichentscheid}</span>}</dd></>}
            {w.betrag_beschlossen !== null && <><dt>{D.betragBeschlossen}</dt><dd><b>{euro(w.betrag_beschlossen)}</b></dd></>}
            {w.fundstelle && <><dt>{D.fundstelle}</dt><dd>{w.fundstelle}</dd></>}
            {w.grund && <><dt>{D.grund}</dt><dd>{w.grund}</dd></>}
            <dt>{D.erfasst}</dt><dd>{D.amVon(datumKurz(w.erfasst_am.slice(0, 10)), namen.get(w.erfasst_von_mitglied) ?? '')}</dd>
          </dl></section>
          {offen(w.stand) && <p class="kasten-info klein-text"><Icon name="info" /><span>{D.infoOffen}</span></p>}
        </div>
        {verlaufBox}
      </div>
      {dialog === 'aendern' && <WunschDialog w={w} fertig={ok => (ok ? fertig(T.wunschDialog.gespeichert) : setDialog(null))} />}
      {dialog === 'beratung' && <BeratungDialog w={w} fertig={ok => (ok ? fertig(T.beratungDialog.gespeichert) : setDialog(null))} />}
      {(dialog === 'beschluss' || dialog === 'korrigieren') && <BeschlussDialog w={w} d={d}
        fertig={ok => (ok ? fertig(dialog === 'korrigieren' ? T.beschlussDialog.korrigiert : T.beschlussDialog.eingetragen) : setDialog(null))} />}
      {dialog === 'zurueckziehen' && <ZurueckziehenDialog w={w} fertig={ok => (ok ? fertig(T.zurueckziehenDialog.gespeichert) : setDialog(null))} />}
      {dialog === 'loeschen' && <LoeschenDialog w={w} fertig={ok => { setDialog(null); if (ok) gehe(adresse('foerderung')); }} />}
    </>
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

/**
 * Fehlertext zu einem Prüfergebnis.
 * @param {Record<string, Record<string, string>>} texte @param {Record<string, string | undefined>} p @param {boolean} gezeigt @param {string} feld
 */
const fehlerText = (texte, p, gezeigt, feld) => (gezeigt && p[feld] ? texte[feld]?.[/** @type {string} */ (p[feld])] : undefined);

/** Wunsch erfassen bzw. bearbeiten (Mockup F1, S2) @param {{ w?: Wunsch, fertig: (ok: boolean, id?: string) => void }} props */
function WunschDialog({ w, fertig }) {
  const D = T.wunschDialog;
  const h = heute();
  const [f, setF] = useState(/** @type {import('../daten/foerderung.js').WunschFormular} */ (w
    ? { titel: w.titel, beschreibung: w.beschreibung, kategorie: w.kategorie, herkunft: w.herkunft, eingereicht: w.eingereicht_am, betrag: eingabe(w.betrag_geschaetzt) }
    : { titel: '', beschreibung: '', kategorie: '', herkunft: 'kita', eingereicht: h, betrag: '' }));
  const [gezeigt, setGezeigt] = useState(false);
  const [fehler, setFehler] = useState(/** @type {string | null} */ (null));
  const [sendet, setSendet] = useState(false);
  const p = pruefeWunsch(f, h);
  /** @param {Partial<typeof f>} x */
  const setze = x => setF({ ...f, ...x });
  /** @param {string} feld */
  const fx = feld => fehlerText(D.fehler, p, gezeigt, feld);
  return (
    <Dialog titel={w ? D.titelAendern : D.titel} id="wunsch-titel" knopf={w ? D.knopfAendern : D.knopf} fehler={fehler} sendet={sendet} fertig={ok => fertig(ok)}
      absenden={async () => {
        setGezeigt(true);
        const client = supabase();
        if (!client || Object.keys(p).length > 0) return;
        setSendet(true);
        const e = await speichern(client, w?.id ?? null, f);
        setSendet(false);
        if ('fehler' in e) setFehler(T.fehler[e.fehler]); else fertig(true, w ? undefined : e.wert);
      }}>
      <Feld id="wunsch-titelfeld" label={D.titelFeld} hilfe={D.titelHilfe} fehler={fx('titel')}>
        <input id="wunsch-titelfeld" maxLength={80} aria-describedby="wunsch-titelfeld-hilfe" value={f.titel} onInput={e => setze({ titel: e.currentTarget.value })} /></Feld>
      <Feld id="wunsch-beschreibung" label={D.beschreibung} pflicht={false} hilfe={D.beschreibungHilfe} fehler={fx('beschreibung')}>
        <textarea id="wunsch-beschreibung" maxLength={1000} aria-describedby="wunsch-beschreibung-hilfe" value={f.beschreibung} onInput={e => setze({ beschreibung: e.currentTarget.value })} /></Feld>
      <fieldset class="feld"><legend>{D.kategorie}<span class="pflicht"> *</span></legend><div class="art-wahl optionen">
        {/** @type {const} */ (['weiterleitung', 'material', 'projekt']).map(k => <label key={k} class={f.kategorie === k ? 'option an' : 'option'}>
          <input type="radio" name="wunsch-kategorie" checked={f.kategorie === k} onChange={() => setze({ kategorie: k })} />{D.kategorien[k]}</label>)}
      </div>{fx('kategorie') && <span class="fehlertext" role="alert"><Icon name="warnung" />{fx('kategorie')}</span>}</fieldset>
      <div class="zeile3">
        <fieldset class="feld"><legend>{D.von}<span class="pflicht"> *</span></legend><div class="optionen">
          {/** @type {const} */ (['kita', 'verein']).map(x => <label key={x} class={f.herkunft === x ? 'option an' : 'option'}>
            <input type="radio" name="wunsch-herkunft" checked={f.herkunft === x} onChange={() => setze({ herkunft: x })} />{T.herkunft[x]}</label>)}
        </div></fieldset>
        <Feld id="wunsch-eingereicht" label={D.eingereicht} fehler={fx('eingereicht')}>
          <input id="wunsch-eingereicht" type="date" max={h} value={f.eingereicht} onInput={e => setze({ eingereicht: e.currentTarget.value })} /></Feld>
        <Feld id="wunsch-betrag" label={D.betrag} pflicht={false} hilfe={D.betragHilfe} fehler={fx('betrag')}>
          <input id="wunsch-betrag" inputMode="decimal" aria-describedby="wunsch-betrag-hilfe" value={f.betrag} onInput={e => setze({ betrag: e.currentTarget.value })} /></Feld>
      </div>
      <p class="kasten-info klein-text"><Icon name="info" /><span>{D.info}</span></p>
    </Dialog>
  );
}

/** In Beratung nehmen bzw. Sitzungsdatum ändern @param {{ w: Wunsch, fertig: (ok: boolean) => void }} props */
function BeratungDialog({ w, fertig }) {
  const D = T.beratungDialog;
  const [tag, setTag] = useState(w.beratung_am ?? heute());
  const [fehler, setFehler] = useState(/** @type {string | null} */ (null));
  const [sendet, setSendet] = useState(false);
  const ok = /^\d{4}-\d{2}-\d{2}$/.test(tag) && tag >= w.eingereicht_am;
  return (
    <Dialog titel={D.titel} id="beratung-titel" knopf={D.knopf} fehler={fehler} sendet={sendet} gesperrt={!ok} fertig={fertig}
      absenden={async () => {
        const client = supabase();
        if (!client || !ok) return;
        setSendet(true);
        const e = await beratung(client, w.id, tag);
        setSendet(false);
        if ('fehler' in e) setFehler(T.fehler[e.fehler]); else fertig(true);
      }}>
      <Feld id="beratung-datum" label={D.datum} hilfe={D.hilfe} fehler={ok ? undefined : D.fehler}>
        <input id="beratung-datum" type="date" min={w.eingereicht_am} aria-describedby="beratung-datum-hilfe" value={tag} onInput={e => setTag(e.currentTarget.value)} /></Feld>
    </Dialog>
  );
}

/** Beschluss eintragen bzw. korrigieren (Mockup F1, S4) @param {{ w: Wunsch, d: Daten, fertig: (ok: boolean) => void }} props */
function BeschlussDialog({ w, d, fertig }) {
  const D = T.beschlussDialog;
  const h = heute();
  const korrektur = !offen(w.stand);
  const [f, setF] = useState(/** @type {import('../daten/foerderung.js').BeschlussFormular} */ (korrektur ? {
    ergebnis: w.stand === 'abgelehnt' ? 'abgelehnt' : 'beschlossen', datum: w.beschluss_am ?? h, verfahren: w.verfahren ?? 'sitzung',
    ja: String(w.ja_stimmen ?? ''), nein: String(w.nein_stimmen ?? 0), enthaltungen: String(w.enthaltungen ?? 0), stichentscheid: !!w.stichentscheid,
    betrag: eingabe(w.betrag_beschlossen), fundstelle: w.fundstelle ?? '', grund: '',
  } : {
    ergebnis: 'beschlossen', datum: w.beratung_am && w.beratung_am <= h ? w.beratung_am : h, verfahren: 'sitzung', ja: '', nein: '0', enthaltungen: '0',
    stichentscheid: false, betrag: eingabe(w.betrag_geschaetzt), fundstelle: '', grund: '',
  }));
  const [gezeigt, setGezeigt] = useState(false);
  const [fehler, setFehler] = useState(/** @type {string | null} */ (null));
  const [sendet, setSendet] = useState(false);
  const vorstand = vorstandAm(d.aemter, f.datum || h);
  const umlauf = f.verfahren === 'umlauf';
  const ja = Number(f.ja) || 0;
  const nein = Number(f.nein) || 0;
  const enth = Number(f.enthaltungen) || 0;
  // Stichentscheid nur bei Gleichstand; im Umlauf weder Nein noch Enthaltung
  const senden = umlauf ? { ...f, nein: '0', enthaltungen: '0', stichentscheid: false } : { ...f, stichentscheid: f.stichentscheid && ja === nein };
  const p = pruefeBeschluss(senden, { heute: h, eingereicht: w.eingereicht_am, vorstand, korrektur });
  /** @param {Partial<typeof f>} x */
  const setze = x => setF({ ...f, ...x });
  /** @param {string} feld */
  const fx = feld => fehlerText(D.fehler, p, gezeigt || (feld === 'stimmen' && f.ja !== ''), feld);
  const cent = centAus(f.betrag);
  return (
    <Dialog titel={korrektur ? D.titelKorrektur : D.titel} id="beschluss-titel" knopf={korrektur ? D.knopfKorrektur : D.knopf} fehler={fehler} sendet={sendet} fertig={fertig}
      absenden={async () => {
        setGezeigt(true);
        const client = supabase();
        if (!client || Object.keys(p).length > 0) return;
        setSendet(true);
        const e = await beschluss(client, w.id, senden);
        setSendet(false);
        if ('fehler' in e) setFehler(T.fehler[e.fehler]); else fertig(true);
      }}>
      <fieldset class="feld"><legend>{D.ergebnis}<span class="pflicht"> *</span></legend><div class="optionen">
        {/** @type {const} */ (['beschlossen', 'abgelehnt']).map(x => <label key={x} class={f.ergebnis === x ? 'option an' : 'option'}>
          <input type="radio" name="beschluss-ergebnis" disabled={korrektur} checked={f.ergebnis === x} onChange={() => setze({ ergebnis: x })} />{D.ergebnisse[x]}</label>)}
      </div>{korrektur && <span class="hilfe">{D.ergebnisFest}</span>}</fieldset>
      <fieldset class="feld"><legend>{D.verfahren}<span class="pflicht"> *</span></legend><div class="optionen">
        {/** @type {const} */ (['sitzung', 'umlauf']).map(x => <label key={x} class={f.verfahren === x ? 'option an' : 'option'}>
          <input type="radio" name="beschluss-verfahren" checked={f.verfahren === x} onChange={() => setze(x === 'umlauf' ? { verfahren: x, ja: String(vorstand), nein: '0', enthaltungen: '0', stichentscheid: false } : { verfahren: x })} />{D.verfahren2[x]}</label>)}
      </div></fieldset>
      <div class="grid2">
        <Feld id="beschluss-datum" label={D.datum} fehler={fx('datum')}>
          <input id="beschluss-datum" type="date" min={w.eingereicht_am} max={h} value={f.datum} onInput={e => setze({ datum: e.currentTarget.value })} /></Feld>
        {f.ergebnis === 'beschlossen' && <Feld id="beschluss-betrag" label={D.betrag} fehler={fx('betrag')}
          hilfe={w.betrag_geschaetzt === null ? D.betragHilfeOhne : D.betragHilfe(euro(w.betrag_geschaetzt))}>
          <input id="beschluss-betrag" inputMode="decimal" aria-describedby="beschluss-betrag-hilfe" value={f.betrag} onInput={e => setze({ betrag: e.currentTarget.value })} /></Feld>}
      </div>
      <div class="mehrheit">
        <Feld id="beschluss-ja" label={D.ja} hilfe={umlauf ? D.umlaufHilfe(vorstand) : undefined}>
          <input id="beschluss-ja" inputMode="numeric" maxLength={2} value={f.ja} onInput={e => setze({ ja: e.currentTarget.value })} /></Feld>
        {!umlauf && <>
          <Feld id="beschluss-nein" label={D.nein}><input id="beschluss-nein" inputMode="numeric" maxLength={2} value={f.nein} onInput={e => setze({ nein: e.currentTarget.value })} /></Feld>
          <Feld id="beschluss-enth" label={D.enthaltungen}><input id="beschluss-enth" inputMode="numeric" maxLength={2} value={f.enthaltungen} onInput={e => setze({ enthaltungen: e.currentTarget.value })} /></Feld>
        </>}
      </div>
      {!umlauf && ja === nein && ja > 0 && <label class="option klein-text"><input type="checkbox" checked={f.stichentscheid} onChange={e => setze({ stichentscheid: e.currentTarget.checked })} />{D.stichentscheid}</label>}
      {fx('stimmen') ? <p class="fehlertext" role="alert"><Icon name="warnung" />{fx('stimmen')}</p>
        : f.ja !== '' && <p class="berechnet" role="status"><Icon name="ok" /> <b>{f.ergebnis === 'beschlossen' ? D.angenommen : D.abgelehnt}</b>
          {umlauf ? D.umlaufText(vorstand) : D.mehrheitText(ja, ja + nein)}</p>}
      {!umlauf && f.ja !== '' && beschlussfaehigFraglich({ ja, nein, enthaltungen: enth, stichentscheid: false }, vorstand)
        && <p class="kasten-warnung klein-text"><Icon name="warnung" /><span>{D.beschlussfaehig(vorstand)}</span></p>}
      {f.ergebnis === 'abgelehnt' && !korrektur && <Feld id="beschluss-grund" label={D.grund} hilfe={D.grundHilfe} fehler={fx('grund')}>
        <textarea id="beschluss-grund" maxLength={200} aria-describedby="beschluss-grund-hilfe" value={f.grund} onInput={e => setze({ grund: e.currentTarget.value })} /></Feld>}
      <Feld id="beschluss-fundstelle" label={D.fundstelle} pflicht={false} hilfe={D.fundstelleHilfe} fehler={fx('fundstelle')}>
        <input id="beschluss-fundstelle" maxLength={200} aria-describedby="beschluss-fundstelle-hilfe" value={f.fundstelle} onInput={e => setze({ fundstelle: e.currentTarget.value })} /></Feld>
      {f.ergebnis === 'beschlossen' && d.frei !== null && cent !== null && ueberFrei(cent, d.frei)
        && <p class="kasten-warnung klein-text"><Icon name="warnung" /><span>{D.ueberFrei(euro(d.frei))}</span></p>}
      <p class="kasten-info klein-text"><Icon name="info" /><span>{d.frei === null ? D.infoOhneFrei : D.info(euro(d.frei))}</span></p>
    </Dialog>
  );
}

/** Zurückziehen mit Grund @param {{ w: Wunsch, fertig: (ok: boolean) => void }} props */
function ZurueckziehenDialog({ w, fertig }) {
  const D = T.zurueckziehenDialog;
  const [grund, setGrund] = useState('');
  const [fehler, setFehler] = useState(/** @type {string | null} */ (null));
  const [sendet, setSendet] = useState(false);
  const ok = grund.trim().length > 0 && grund.trim().length <= 200;
  return (
    <Dialog titel={D.titel} id="zurueck-titel" knopf={D.knopf} fehler={fehler} sendet={sendet} gesperrt={!ok} fertig={fertig}
      absenden={async () => {
        const client = supabase();
        if (!client || !ok) return;
        setSendet(true);
        const e = await zurueckziehen(client, w.id, grund);
        setSendet(false);
        if ('fehler' in e) setFehler(T.fehler[e.fehler]); else fertig(true);
      }}>
      <DFeld id="zurueck-grund" label={D.grund} pflicht hilfe={D.hilfe}>
        <textarea id="zurueck-grund" maxLength={200} aria-describedby="zurueck-grund-hilfe" value={grund} onInput={e => setGrund(e.currentTarget.value)} /></DFeld>
    </Dialog>
  );
}

/** Löschen (nur Fehleingaben im Stand „eingereicht“) @param {{ w: Wunsch, fertig: (ok: boolean) => void }} props */
function LoeschenDialog({ w, fertig }) {
  const D = T.loeschenDialog;
  const [fehler, setFehler] = useState(/** @type {string | null} */ (null));
  const [sendet, setSendet] = useState(false);
  return (
    <Dialog titel={D.titel} id="loeschen-titel" knopf={D.knopf} fehler={fehler} sendet={sendet} fertig={fertig}
      absenden={async () => {
        const client = supabase();
        if (!client) return;
        setSendet(true);
        const e = await loeschen(client, w.id);
        setSendet(false);
        if ('fehler' in e) setFehler(T.fehler[e.fehler]); else fertig(true);
      }}>
      <p><b>{w.titel}</b></p>
      <p class="klein-text">{D.text}</p>
    </Dialog>
  );
}
