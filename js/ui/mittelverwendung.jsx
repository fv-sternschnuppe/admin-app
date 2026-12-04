/*
 * Förderung → Mittelverwendung (F2c, Mockup F2 S6, S7, ADR 0027): Summen eines Jahres je Kategorie nach § 2 Abs. 2
 * (zugeordnete Ausgaben), Teilhabe nach § 2 Abs. 3 nur als Summe mit Anzahl (F3b), ohne Projekt und gesamt; Projekte des Jahres; Druckansicht A4 mit Kurzberichten für den
 * Jahresbericht. Nur lesen (Vorstand, Administrator); Summen aus der Datenbank (`mittelverwendung(jahr)`).
 * Satzung: § 2 Abs. 2, § 3 Abs. 2, § 7 Abs. 2
 */
import { useEffect, useState } from 'preact/hooks';
import { euro } from '../daten/beitraege.js';
import { bestaetigungFehlt, ladeBestaetigt, ladeMittelverwendung, ladeProjekte } from '../daten/projekte.js';
import { supabase } from '../daten/supabase.js';
import { mittelverwendungSummen, projektJahr } from '../regeln/projekte.js';
import { adresse } from '../route.js';
import { Texte } from '../texte.js';
import { datumIso, datumKurz } from '../zeit.js';
import { vereinStatus } from './core.js';
import { Icon } from './icons.jsx';
import { Reiter, Status } from './projekte.jsx';

const T = Texte.foerderung;
const M = Texte.mittelverwendung;
const heute = () => datumIso(new Date());
/** @typedef {import('../daten/projekte.js').Mittelverwendung} Mittelverwendung */
/** @typedef {import('../daten/projekte.js').Projekt} Projekt */
/** @typedef {{ mv: Mittelverwendung, projekte: Map<string, Projekt>, bestaetigt: Set<string>, jahre: number[] }} Daten */

/**
 * Summen je Kategorie als zweispaltige Liste (Bildschirm kurz, Druck lang).
 * @param {{ mv: Mittelverwendung, texte: typeof M.kurz, klasse: string }} props
 */
function Summen({ mv, texte, klasse }) {
  const s = mittelverwendungSummen(mv);
  return (
    <div class={klasse}>
      <span>{texte.weiterleitung}</span><b>{euro(mv.kategorien.weiterleitung)}</b>
      <span>{texte.material}</span><b>{euro(mv.kategorien.material)}</b>
      <span>{texte.projekt}</span><b>{euro(mv.kategorien.projekt)}</b>
      <span>{texte.teilhabe}{M.teilhabeZahlen(mv.teilhabe.anzahl, mv.teilhabe.kinder)}</span><b>{euro(s.teilhabe)}</b>
      <span>{texte.ohne}</span><b>{euro(s.ohneProjekt)}</b>
      <span class="gesamt">{texte.summe}</span><b class="gesamt">{euro(s.gesamt)}</b>
    </div>
  );
}

/** Förderung → Mittelverwendung (Mockup F2, S6) und Druckansicht (S7) */
export function MittelverwendungSeite() {
  const jetzt = Number(heute().slice(0, 4));
  const [jahr, setJahr] = useState(jetzt);
  const [druck, setDruck] = useState(false);
  const [d, setD] = useState(/** @type {Daten | null | 'laedt'} */ ('laedt'));
  useEffect(() => {
    const client = supabase();
    if (!client) { setD(null); return; }
    setD('laedt');
    Promise.all([ladeMittelverwendung(client, jahr), ladeProjekte(client), ladeBestaetigt(client)]).then(([mv, p, b]) => setD(mv && p ? {
      mv, projekte: new Map(p.map(x => [x.id, x])), bestaetigt: b ?? new Set(),
      jahre: [...new Set([jetzt, jetzt - 1, ...p.map(projektJahr)])].filter(j => j > 2000).sort((x, y) => y - x),
    } : null));
  }, [jahr, jetzt]);
  if (druck && d && d !== 'laedt') return <Druck d={d} zurueck={() => setDruck(false)} />;
  return (
    <>
      <div class="seitentitel"><h1>{T.titel}</h1>
        {d && d !== 'laedt' && <button type="button" class="knopf sekundaer nur-breit" onClick={() => setDruck(true)}><Icon name="drucken" />{M.druckansicht}</button>}</div>
      <Reiter aktiv="mittel" />
      <div class="werkzeugleiste foerder-werkzeug">
        <div class="feld"><label for="mittel-jahr">{T.jahr}</label>
          <select id="mittel-jahr" value={jahr} onChange={e => setJahr(Number(e.currentTarget.value))}>
            {(d && d !== 'laedt' ? d.jahre : [jetzt]).map(j => <option key={j} value={j}>{j}</option>)}</select></div>
      </div>
      {d === 'laedt' ? <p class="leise" role="status">{M.laedt}</p> : d === null ? <div class="meldung fehler" role="alert"><Icon name="warnung" /><span>{M.ladeFehler}</span></div> : (
        <div class="raster mittel">
          <section class="box" aria-labelledby="mittel-summen"><h2 id="mittel-summen">{M.summeTitel(d.mv.jahr)}</h2>
            <Summen mv={d.mv} texte={M.kurz} klasse="kat-summe" />
            <p class="leise klein-text">{M.summeHinweis}</p>
            {d.mv.teilhabe.anzahl > 0 && <p class="leise klein-text">{M.teilhabeHinweis}</p>}
          </section>
          <section class="box" aria-labelledby="mittel-projekte"><h2 id="mittel-projekte">{M.projekteTitel(d.mv.jahr)}</h2>
            {d.mv.projekte.length === 0 ? <p class="leise klein-text">{M.keine}</p> : (
              <table class="tabelle">
                <thead><tr><th scope="col">{M.spalten.projekt}</th><th scope="col" class="betrag">{M.spalten.ausgegeben}</th><th scope="col">{M.spalten.stand}</th></tr></thead>
                <tbody>{d.mv.projekte.map(p => (
                  <tr key={p.id}>
                    <td><a href={adresse(`foerderung/wunsch/${p.id}`)}><b>{p.titel}</b></a><small>{M.unter(T.kategorien[p.kategorie].split(' · ')[0], T.herkunft[p.herkunft])}</small></td>
                    <td class="betrag">{euro(p.ausgegeben)}</td>
                    <td><Status s={p.stand} projekt /></td>
                  </tr>))}
                </tbody>
              </table>)}
          </section>
        </div>)}
      <p class="leise klein-text">{M.hinweis}</p>
    </>
  );
}

/** Druckansicht A4 (Mockup F2, S7) @param {{ d: Daten, zurueck: () => void }} props */
function Druck({ d, zurueck }) {
  const P = M.druck;
  const v = vereinStatus.value.zustand === 'verbunden' ? vereinStatus.value.verein : null;
  const anschrift = v ? `${v.strasse} · ${v.plz} ${v.ort}` : Texte.rechtliches.anschriftErsatz.join(' · ');
  const stand = datumKurz(heute());
  return (
    <>
      <div class="nicht-drucken knoepfe-leiste">
        <button type="button" class="knopf sekundaer" onClick={zurueck}>{M.zurueck}</button>
        <button type="button" class="knopf primaer" onClick={() => window.print()}><Icon name="drucken" />{M.drucken}</button>
        <span class="leise klein-text">{P.hinweis}</span>
      </div>
      <article class="a4 mittelverwendung" aria-label={P.titel(d.mv.jahr)}>
        <header class="briefkopf">
          <span class="brief-logo"><b>{v?.name ?? Texte.verein}</b></span>
          <span class="brief-anschrift">{anschrift}</span>
        </header>
        <h1>{P.titel(d.mv.jahr)}</h1>
        <p class="klein2">{P.unterzeile(stand)}</p>
        <h2>{P.nachArt}</h2>
        <Summen mv={d.mv} texte={M.lang} klasse="kat" />
        <h2>{P.projekte}</h2>
        {d.mv.projekte.map(x => {
          const p = d.projekte.get(x.id);
          const fertig = x.stand === 'abgerechnet';
          const zeile = [T.kategorien[x.kategorie].split(' · ')[0], P.herkunft[x.herkunft],
            p?.beschluss_am ? P.beschluss(datumKurz(p.beschluss_am), p.verfahren === 'umlauf') : '',
            x.abgerechnet_am ? P.abgerechnet(datumKurz(x.abgerechnet_am)) : x.umgesetzt_am ? P.umgesetzt(datumKurz(x.umgesetzt_am)) : P.inUmsetzung,
            p && bestaetigungFehlt(p, d.bestaetigt) ? P.bestaetigungFehlt : ''].filter(Boolean).join(' · ');
          return (
            <div class="projekt" key={x.id}>
              <b>{x.titel}</b> <span class="zahlen">{P.zahlen(euro(p?.budget ?? 0), euro(x.ausgegeben), fertig)}</span><br />
              <span class="klein2">{zeile}</span>
              {fertig && x.bericht && <p>{x.bericht}</p>}
            </div>
          );
        })}
        <p class="klein2 fuss">{P.fuss(stand)}</p>
        <div class="unterschriften"><span>{P.vorsitz}</span><span>{P.kassenwart}</span></div>
      </article>
    </>
  );
}
