/*
 * Verein → Beiträge (Mockup B2, ADR 0013): Übersicht mit Mindestbeitrag, Einzügen je Monat und Beiträgen der
 * Mitglieder, Beitragslauf je Monat mit Sollstellung, Beitrag am Mitglied mit Dialogen (Beitrag/Einzugsmonat,
 * Ermäßigung/Erlass, Mindestbeitrag). Regeln aus js/regeln/beitrag.js; die Datenbank prüft dasselbe und die Rechte.
 * Satzung: § 4 Abs. 9, § 5
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import {
  beitragslauf, centAus, einzuegeJeMonat, euro, ladeBeitragsdaten, ladeBeitragVon, mindestbeitragEintragen, nachlassEintragen, nachzuholen, sollstellungenAnlegen, speichereBeitrag,
} from '../daten/beitraege.js';
import { ladeMitglieder } from '../daten/mitglieder.js';
import { darfBeitraege, darfEintritt } from '../daten/rolle.js';
import { supabase } from '../daten/supabase.js';
import { beitragsjahr, einzugAm, mindestbeitragAm, sollbetrag } from '../regeln/beitrag.js';
import { vorstandBeschlossen } from '../regeln/vorstand.js';
import { adresse } from '../route.js';
import { Texte } from '../texte.js';
import { datumIso, datumKurz } from '../zeit.js';
import { rolle } from './core.js';
import { Icon } from './icons.jsx';

const T = Texte.beitraege;
const D = T.dialog;
const heute = () => datumIso(new Date());
/** @typedef {import('../daten/beitraege.js').Lauf} Lauf */
/** @typedef {NonNullable<Awaited<ReturnType<typeof ladeBeitragsdaten>>>} Daten */

/** „Nov 2026“ aus YYYY-MM-DD @param {string} d */
const monatJahr = d => `${T.monateKurz[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}`;
/** Beitragsjahr als „Nov 2026 – Okt 2027“ @param {{ beginn: string, ende: string }} j */
const jahrText = j => `${monatJahr(j.beginn)} – ${monatJahr(j.ende)}`;
/** YYYY-MM plus n Monate @param {string} m @param {number} n */
function plusMonat(m, n) {
  const i = Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7)) - 1 + n;
  return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`;
}

/** @param {{ unter?: string }} props */
export function Beitraege({ unter }) {
  const lauf = unter?.match(/^lauf\/(\d{4}-\d{2})$/);
  return lauf ? <Beitragslauf key={unter} monat={lauf[1]} /> : <Uebersicht />;
}

/** Mitglieder und Beitragsdaten laden @param {() => void} [nach] */
function useDaten(nach) {
  const [stand, setStand] = useState(/** @type {{ daten: Daten, mitglieder: import('../daten/mitglieder.js').Mitglied[] } | null | 'laedt'} */ ('laedt'));
  const laden = () => {
    const client = supabase();
    if (!client) { setStand(null); return; }
    Promise.all([ladeBeitragsdaten(client), ladeMitglieder(client, heute())]).then(([daten, mitglieder]) => {
      setStand(daten && mitglieder ? { daten, mitglieder } : null);
      nach?.();
    });
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(laden, []);
  return /** @type {const} */ ([stand, laden]);
}

/** Daten für die Regeln aus Mitgliedern und Tabellen @param {Daten} d @param {import('../daten/mitglieder.js').Mitglied[]} m */
const regelDaten = (d, m) => ({ ...d, mitglieder: m.map(x => ({ id: x.id, name: x.name, eingetreten_am: x.eingetreten_am, ausgetreten_am: x.ausgetreten_am })) });

/** Ladezustand @param {{ stand: unknown }} props */
function Laden({ stand }) {
  if (stand === 'laedt') return <p class="leise" role="status">{T.laedt}</p>;
  return <div class="meldung fehler" role="alert"><Icon name="warnung" /><span>{T.ladeFehler}</span></div>;
}

function Uebersicht() {
  const [stand, laden] = useDaten();
  const [mindestOffen, setMindestOffen] = useState(false);
  if (stand === 'laedt' || stand === null) return <Laden stand={stand} />;
  const { daten, mitglieder } = stand;
  const h = heute();
  const r = regelDaten(daten, mitglieder);
  const mindest = mindestbeitragAm(daten.beschluesse.map(b => ({ betrag: b.betrag, gueltigAb: b.gueltig_ab })), h);
  const letzter = [...daten.beschluesse].filter(b => b.gueltig_ab <= h).sort((a, b) => b.gueltig_ab.localeCompare(a.gueltig_ab))[0];
  const vorschau = einzuegeJeMonat(h.slice(0, 7), 12, r);
  const maxAnzahl = Math.max(1, ...vorschau.map(v => v.anzahl));
  const offen = nachzuholen(h, r);
  const aktuell = mitglieder.filter(m => m.aktuell);
  const beitrag = new Map(daten.beitraege.map(b => [b.mitglied_id, b]));
  const nachlassJetzt = daten.nachlaesse.filter(n => {
    const m = mitglieder.find(x => x.id === n.mitglied_id);
    return m?.eingetreten_am && beitragsjahr(m.eingetreten_am, h)?.beginn === n.beitragsjahr_beginn;
  });
  return (
    <>
      <div class="pfad">{T.pfad} › {T.titel}</div>
      <div class="seitentitel">
        <h1>{T.titel}</h1>
        <a class="knopf primaer" href={adresse(`beitraege/lauf/${h.slice(0, 7)}`)}><Icon name="beitraege" />{T.lauf(T.monate[Number(h.slice(5, 7)) - 1], h.slice(0, 4))}</a>
      </div>
      <div class="kacheln">
        <div class="kachel"><span class="bez">{T.mindest}</span><span class="wert">{euro(mindest)}</span>
          <span class="bez">{letzter ? T.mindestSeit(datumKurz(letzter.gueltig_ab)) : T.mindestSatzung}</span>
          {darfEintritt(rolle.value) && <button type="button" class="knopf sekundaer klein" onClick={() => setMindestOffen(true)}>{T.neuerBeschluss}</button>}</div>
        <div class="kachel"><span class="bez">{T.naechstesJahr}</span><span class="wert">{euro(vorschau.reduce((s, v) => s + v.summe, 0))}</span>
          <span class="bez">{T.mitglieder(vorschau.reduce((s, v) => s + v.anzahl, 0))}</span></div>
        <div class="kachel"><span class="bez">{T.nachlass}</span><span class="wert">{nachlassJetzt.length}</span><span class="bez">{T.nachlassText}</span></div>
      </div>
      {offen.length > 0 && <div class="kasten-warnung"><Icon name="warnung" /><span>{T.nachholen(offen.length)} <a href={adresse(`beitraege/lauf/${h.slice(0, 7)}`)}>{T.lauf(T.monate[Number(h.slice(5, 7)) - 1], h.slice(0, 4))}</a></span></div>}
      <h2 class="zwischentitel">{T.einzuege} <span class="leise klein-text">{T.einzuegeZusatz}</span></h2>
      <div class="monate" role="list" aria-label={T.einzuege}>
        {vorschau.map(v => (
          <a role="listitem" class={v.monat === h.slice(0, 7) ? 'monat jetzt' : 'monat'} href={adresse(`beitraege/lauf/${v.monat}`)} key={v.monat}
            aria-label={`${T.monate[Number(v.monat.slice(5, 7)) - 1]} ${v.monat.slice(0, 4)}: ${T.mitglieder(v.anzahl)}, ${euro(v.summe)}`}>
            <b>{v.anzahl}</b><span class="balken" style={{ height: `${8 + Math.round((v.anzahl / maxAnzahl) * 80)}px` }} />
            {T.monateKurz[Number(v.monat.slice(5, 7)) - 1]}<span>{euro(v.summe)}</span>
          </a>
        ))}
      </div>
      <p class="leise klein-text">{T.erklaerung}</p>
      <h2 class="zwischentitel">{T.liste}</h2>
      {aktuell.length === 0 ? <p class="leise">{T.keine}</p> : (
        <table class="tabelle">
          <thead><tr>{Object.entries(T.spalten).map(([k, s]) => <th scope="col" class={k === 'betrag' ? 'betrag' : undefined} key={k}>{s}</th>)}</tr></thead>
          <tbody>
            {aktuell.map(m => {
              const b = beitrag.get(m.id);
              const jahr = m.eingetreten_am ? beitragsjahr(m.eingetreten_am, h) : null;
              const n = jahr ? daten.nachlaesse.find(x => x.mitglied_id === m.id && x.beitragsjahr_beginn === jahr.beginn) : undefined;
              const beitrittsmonat = m.eingetreten_am ? Number(m.eingetreten_am.slice(5, 7)) : null;
              return (
                <tr key={m.id}>
                  <th scope="row"><a class="name" href={adresse(`mitglieder/${m.id}`)}>{m.name}</a></th>
                  <td class="betrag">{b ? (n ? <>{euro(n.betrag)} <span class="leise">{T.statt(euro(b.betrag))}</span></> : euro(b.betrag)) : <span class="leise">{T.nichtFestgelegt}</span>}</td>
                  <td>{T.monate[(b?.einzugsmonat ?? beitrittsmonat ?? 1) - 1]}</td>
                  <td>{jahr ? jahrText(jahr) : ''}</td>
                  <td class="marken">
                    {b && beitrittsmonat && b.einzugsmonat !== beitrittsmonat && <span class="marke info">{T.hinweise.gestundet}</span>}
                    {m.ausgetreten_am && <span class="marke warn">{T.gekuendigt(datumKurz(m.ausgetreten_am))}</span>}
                    {n && <span class="marke">{T.hinweise[n.art === 'erlass' ? 'erlass' : 'ermaessigt']}</span>}
                    {!b && <span class="marke warn">{T.hinweise['nicht-festgelegt']}</span>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {mindestOffen && <MindestDialog fertig={ok => { setMindestOffen(false); if (ok) laden(); }} />}
    </>
  );
}

/** @param {{ monat: string }} props */
function Beitragslauf({ monat }) {
  const [meldung, setMeldung] = useState(/** @type {{ ok: boolean, text: string } | null} */ (null));
  const [stand, laden] = useDaten();
  const [sendet, setSendet] = useState(false);
  if (stand === 'laedt' || stand === null) return <Laden stand={stand} />;
  const h = heute();
  const r = regelDaten(stand.daten, stand.mitglieder);
  const lauf = beitragslauf(monat, r);
  const offen = monat === h.slice(0, 7) ? nachzuholen(h, r).filter(n => !lauf.some(l => l.mitgliedId === n.mitgliedId && l.beitragsjahrBeginn === n.beitragsjahrBeginn)) : [];
  const zeilen = [...lauf, ...offen];
  const anlegbar = zeilen.filter(l => l.beitragsjahrBeginn <= h);
  const schon = stand.daten.sollstellungen.filter(s => !s.storniert_am && s.einzug_am.slice(0, 7) === monat).length;
  const name = `${T.monate[Number(monat.slice(5, 7)) - 1]} ${monat.slice(0, 4)}`;
  const nameKurz = T.monate[Number(monat.slice(5, 7)) - 1];
  const anlegen = async () => {
    const client = supabase();
    if (!client) return;
    setSendet(true);
    const e = await sollstellungenAnlegen(client, anlegbar);
    setSendet(false);
    setMeldung(e === true ? { ok: true, text: T.angelegt(anlegbar.length) } : { ok: false, text: T.fehler[e.fehler] });
    if (e === true) laden();
  };
  return (
    <>
      <div class="pfad nicht-drucken"><a href={adresse('beitraege')}>{T.zurueck}</a> › {T.lauf(nameKurz, monat.slice(0, 4))}</div>
      <div class="seitentitel"><h1>{T.lauf(nameKurz, monat.slice(0, 4))}</h1></div>
      <div class="wahl-monat nicht-drucken">
        <a class="knopf sekundaer klein" href={adresse(`beitraege/lauf/${plusMonat(monat, -1)}`)}>‹ {T.monate[Number(plusMonat(monat, -1).slice(5, 7)) - 1]}</a>
        <b>{name}</b>
        <a class="knopf sekundaer klein" href={adresse(`beitraege/lauf/${plusMonat(monat, 1)}`)}>{T.monate[Number(plusMonat(monat, 1).slice(5, 7)) - 1]} ›</a>
      </div>
      <div class="kasten-info"><Icon name="info" /><span>{T.laufInfo}</span></div>
      {meldung && <div class={meldung.ok ? 'meldung ok' : 'meldung fehler'} role={meldung.ok ? 'status' : 'alert'}><Icon name={meldung.ok ? 'ok' : 'warnung'} /><span>{meldung.text}</span></div>}
      {schon > 0 && <p class="leise klein-text">{T.schonAngelegt(schon)}</p>}
      {zeilen.length === 0 ? <p class="leise">{schon > 0 ? T.laufErledigt : T.laufLeer}</p> : (
        <table class="tabelle">
          <thead><tr>{Object.entries(T.laufSpalten).map(([k, s]) => <th scope="col" class={k === 'soll' ? 'betrag' : undefined} key={k}>{s}</th>)}</tr></thead>
          <tbody>
            {zeilen.map(l => (
              <tr key={`${l.mitgliedId}|${l.beitragsjahrBeginn}`}>
                <th scope="row"><a class="name" href={adresse(`mitglieder/${l.mitgliedId}`)}>{l.name}</a></th>
                <td>{jahrText({ beginn: l.beitragsjahrBeginn, ende: l.beitragsjahrEnde })}</td>
                <td>{l.einzugAm === l.faelligAm ? datumKurz(l.faelligAm) : T.gestundetBis(datumKurz(l.faelligAm), datumKurz(l.einzugAm))}</td>
                <td class="betrag">{euro(l.betrag)}</td>
                <td class="marken">
                  {offen.includes(l) && <span class="marke warn">{T.hinweise.nachholen}</span>}
                  {l.hinweise.map(x => <span class={x === 'gestundet' ? 'marke info' : x === 'nicht-festgelegt' || x === 'endet' || x === 'mindestbeitrag' ? 'marke warn' : 'marke'} key={x}>{T.hinweise[x]}</span>)}
                </td>
              </tr>
            ))}
            <tr class="summe"><td colSpan={3}>{T.summe(zeilen.length)}</td><td class="betrag">{euro(zeilen.reduce((s, l) => s + l.betrag, 0))}</td><td /></tr>
          </tbody>
        </table>
      )}
      <p class="leise klein-text">{T.laufNicht}</p>
      {zeilen.length > anlegbar.length && <p class="leise klein-text">{T.zukunft}</p>}
      <div class="knoepfe-leiste ende nicht-drucken">
        <button type="button" class="knopf sekundaer" onClick={() => window.print()}><Icon name="drucken" />{T.drucken}</button>
        {darfBeitraege(rolle.value) && anlegbar.length > 0 && (
          <button type="button" class="knopf primaer" disabled={sendet} onClick={anlegen}><Icon name="ok" />{sendet ? T.legtAn : T.anlegen(nameKurz)}</button>
        )}
      </div>
    </>
  );
}

/**
 * Beitrag am Mitglied (Mockup B2, S3) mit Dialogen.
 * @param {{ m: import('../daten/mitglieder.js').Mitglied }} props
 */
export function BeitragBox({ m }) {
  const [d, setD] = useState(/** @type {Awaited<ReturnType<typeof ladeBeitragVon>> | 'laedt'} */ ('laedt'));
  const [offen, setOffen] = useState(/** @type {'beitrag' | 'nachlass' | null} */ (null));
  const laden = () => {
    const client = supabase();
    if (!client) { setD(null); return; }
    ladeBeitragVon(client, m.id).then(setD);
  };
  useEffect(laden, [m.id]);
  const titel = <h2>{T.box} <span class="leise klein-text">§ 4 Abs. 8–9, § 5</span></h2>;
  if (!m.eingetreten_am) return <section class="box">{titel}<p class="leise klein-text">{T.keinMitglied}</p></section>;
  if (d === 'laedt') return <section class="box">{titel}<p class="leise klein-text">{T.laedt}</p></section>;
  if (d === null) return <section class="box">{titel}<p class="leise klein-text">{T.ladeFehler}</p></section>;
  const h = heute();
  const r = rolle.value;
  const eigen = r !== null && 'mitgliedId' in r && r.mitgliedId === m.id;
  const darf = darfBeitraege(r) && !eigen;
  const mitMitglied = r !== null && 'mitgliedId' in r && Boolean(r.mitgliedId);
  const mindestListe = d.beschluesse.map(b => ({ betrag: b.betrag, gueltigAb: b.gueltig_ab }));
  const beitrittsmonat = Number(m.eingetreten_am.slice(5, 7));
  const jahr = beitragsjahr(m.eingetreten_am, h);
  const n = jahr ? d.nachlaesse.find(x => x.beitragsjahr_beginn === jahr.beginn) : undefined;
  const einzugsmonat = d.beitrag?.einzugsmonat ?? beitrittsmonat;
  // nächste Fälligkeit: laufendes Beitragsjahr, solange sein Beitrag nicht festgestellt ist, sonst das folgende
  const festgestellt = jahr && d.sollstellungen.some(s => !s.storniert_am && s.beitragsjahr_beginn === jahr.beginn);
  const naechstes = jahr && festgestellt ? beitragsjahr(m.eingetreten_am, nachTag(jahr.ende)) : jahr;
  const naechsterBetrag = naechstes ? sollbetrag(d.beitrag?.betrag ?? 0, mindestbeitragAm(mindestListe, naechstes.beginn),
    (() => { const x = d.nachlaesse.find(y => y.beitragsjahr_beginn === naechstes.beginn); return x ? (x.art === 'erlass' ? { art: 'erlass' } : { art: 'ermaessigung', betrag: x.betrag }) : null; })()) : 0;
  const endet = naechstes && m.ausgetreten_am !== null && naechstes.beginn > m.ausgetreten_am;
  return (
    <section class="box">{titel}<dl>
      <dt>{T.gewaehlt}</dt><dd>{d.beitrag ? <>{euro(d.beitrag.betrag)} {T.jeJahr}{d.beitrag.erklaert_am && <span class="unterzeile">{T.lautAntrag(datumKurz(d.beitrag.erklaert_am))}</span>}</> : <span class="leise">{T.mindestStatt(euro(mindestbeitragAm(mindestListe, h)))}</span>}</dd>
      <dt>{T.ermaessigung}</dt><dd>{n ? (n.art === 'erlass' ? T.erlassen(jahrText(/** @type {any} */ (jahr)), datumKurz(n.beschluss_am)) : T.ermaessigtAuf(euro(n.betrag), jahrText(/** @type {any} */ (jahr)), datumKurz(n.beschluss_am))) : <span class="leise">{T.keine2}</span>}</dd>
      <dt>{T.einzugsmonat}</dt><dd>{T.monate[einzugsmonat - 1]} {einzugsmonat === beitrittsmonat && <span class="leise">{T.beitrittsmonat}</span>}</dd>
      {jahr && <><dt>{T.beitragsjahr}</dt><dd>{jahrText(jahr)} {T.nr(jahr.nr)}</dd></>}
      {naechstes && !endet && <><dt>{T.naechste}</dt><dd>{einzugAm(naechstes, einzugsmonat) === naechstes.beginn ? datumKurz(naechstes.beginn) : T.gestundetBis(datumKurz(naechstes.beginn), datumKurz(einzugAm(naechstes, einzugsmonat)))} · {euro(naechsterBetrag)}</dd></>}
    </dl>
      {darf && jahr && <div class="knoepfe-reihe">
        <button type="button" class="knopf sekundaer klein" onClick={() => setOffen('beitrag')}><Icon name="stift" />{T.beitragAendern}</button>
        {/* Ermäßigung nur mit eigenem Mitglied (Trigger nachlass_pruefen, ADR 0013) */}
        {mitMitglied && <button type="button" class="knopf sekundaer klein" onClick={() => setOffen('nachlass')}>{T.nachlassKnopf}</button>}
      </div>}
      {eigen && darfBeitraege(r) && <p class="leise klein-text">{T.eigenes}</p>}
      {offen === 'beitrag' && <BeitragDialog m={m} beitrag={d.beitrag} mindest={mindestbeitragAm(mindestListe, h)} fertig={ok => { setOffen(null); if (ok) laden(); }} />}
      {offen === 'nachlass' && <NachlassDialog m={m} beitrag={d.beitrag?.betrag ?? mindestbeitragAm(mindestListe, h)} fertig={ok => { setOffen(null); if (ok) laden(); }} />}
    </section>
  );
}

/** Tag nach einem Datum @param {string} d */
function nachTag(d) {
  const x = new Date(`${d}T00:00:00Z`);
  x.setUTCDate(x.getUTCDate() + 1);
  return x.toISOString().slice(0, 10);
}

/**
 * Rahmen eines Dialogs mit Formular, Fehler und Knöpfen.
 * @param {{ titel: string, id: string, knopf: string, fehler: string | null, sendet: boolean, gesperrt?: boolean,
 *   absenden: () => Promise<void>, fertig: (ok: boolean) => void, children: preact.ComponentChildren }} props
 */
function Dialog({ titel, id, knopf, fehler, sendet, gesperrt, absenden, fertig, children }) {
  const dialog = useRef(/** @type {HTMLDialogElement | null} */ (null));
  useEffect(() => { dialog.current?.showModal(); }, []);
  return (
    <dialog class="dialog-einladen" ref={dialog} aria-labelledby={id} onClose={() => fertig(false)}>
      <form class="dialog-inhalt" onSubmit={async e => { e.preventDefault(); await absenden(); }}>
        <h2 id={id}>{titel}</h2>
        {fehler && <div class="meldung fehler" role="alert"><Icon name="warnung" /><span>{fehler}</span></div>}
        {children}
        <div class="knoepfe">
          <button type="button" class="knopf sekundaer" onClick={() => dialog.current?.close()}>{D.abbrechen}</button>
          <button type="submit" class="knopf primaer" disabled={sendet || gesperrt}>{knopf}</button>
        </div>
      </form>
    </dialog>
  );
}

/**
 * Feld im Dialog.
 * @param {{ id: string, label: string, pflicht?: boolean, hilfe?: string, children: preact.ComponentChildren }} props
 */
function DFeld({ id, label, pflicht, hilfe, children }) {
  return (
    <div class="feld">
      <label for={id}>{label}{pflicht && <span class="pflicht"> *</span>}</label>
      {children}
      {hilfe && <span class="hilfe" id={`${id}-hilfe`}>{hilfe}</span>}
    </div>
  );
}

/** Ergebnis speichern und Dialog schließen @param {import('../daten/beitraege.js').Ergebnis} e @param {(t: string | null) => void} setFehler @param {(ok: boolean) => void} fertig */
function abschluss(e, setFehler, fertig) {
  if (e === true) fertig(true); else setFehler(T.fehler[e.fehler]);
}

/**
 * Beitrag und Einzugsmonat ändern (Mockup B2, S4).
 * @param {{ m: import('../daten/mitglieder.js').Mitglied, beitrag: import('../daten/beitraege.js').BeitragZeile | null, mindest: number, fertig: (ok: boolean) => void }} props
 */
function BeitragDialog({ m, beitrag, mindest, fertig }) {
  const beitrittsmonat = Number(String(m.eingetreten_am).slice(5, 7));
  const [betrag, setBetrag] = useState(((beitrag?.betrag ?? mindest) / 100).toFixed(2).replace('.', ','));
  const [monat, setMonat] = useState(beitrag?.einzugsmonat ?? beitrittsmonat);
  const [fehler, setFehler] = useState(/** @type {string | null} */ (null));
  const [sendet, setSendet] = useState(false);
  const cent = centAus(betrag);
  const pruefung = cent === null ? D.betragUngueltig : cent !== beitrag?.betrag && cent < mindest ? D.unterMindest(euro(mindest)) : null;
  return (
    <Dialog titel={D.beitrag} id="beitrag-titel" knopf={D.speichern} fehler={fehler} sendet={sendet} gesperrt={pruefung !== null} fertig={fertig}
      absenden={async () => {
        const client = supabase();
        if (!client || cent === null) return;
        setSendet(true);
        const e = await speichereBeitrag(client, { mitglied_id: m.id, betrag: cent, einzugsmonat: monat });
        setSendet(false);
        abschluss(e, setFehler, fertig);
      }}>
      <div class="zeile"><span>{Texte.austritt.mitglied}</span><span><b>{m.name}</b></span></div>
      <div class="zeile2">
        <DFeld id="beitrag-betrag" label={D.betrag} pflicht hilfe={D.betragHilfe(euro(mindest))}>
          <input id="beitrag-betrag" inputMode="decimal" value={betrag} aria-describedby="beitrag-betrag-hilfe" aria-invalid={pruefung ? 'true' : undefined} onInput={e => setBetrag(e.currentTarget.value)} />
        </DFeld>
        <DFeld id="beitrag-monat" label={D.monat} pflicht hilfe={D.monatHilfe(T.monate[beitrittsmonat - 1])}>
          <select id="beitrag-monat" value={monat} aria-describedby="beitrag-monat-hilfe" onChange={e => setMonat(Number(e.currentTarget.value))}>
            {T.monate.map((name, i) => <option value={i + 1} key={name}>{name}</option>)}
          </select>
        </DFeld>
      </div>
      {pruefung && <p class="fehlertext" role="status"><Icon name="warnung" />{pruefung}</p>}
      {monat !== beitrittsmonat && <div class="kasten-warnung"><Icon name="info" /><span>{D.stundung(T.monate[monat - 1], T.monate[beitrittsmonat - 1])}</span></div>}
      <p class="leise klein-text">{D.gilt}</p>
    </Dialog>
  );
}

/**
 * Ermäßigung oder Erlass (Mockup B2, S5, ADR 0013: mit Stimmen und Stichentscheid).
 * @param {{ m: import('../daten/mitglieder.js').Mitglied, beitrag: number, fertig: (ok: boolean) => void }} props
 */
function NachlassDialog({ m, beitrag, fertig }) {
  const h = heute();
  const wirksam = String(m.eingetreten_am);
  const jetzt = /** @type {{ beginn: string, ende: string }} */ (beitragsjahr(wirksam, h));
  const danach = /** @type {{ beginn: string, ende: string }} */ (beitragsjahr(wirksam, nachTag(jetzt.ende)));
  const [art, setArt] = useState(/** @type {'ermaessigung' | 'erlass'} */ ('ermaessigung'));
  const [betrag, setBetrag] = useState('');
  const [jahr, setJahr] = useState(jetzt.beginn);
  const [beschluss, setBeschluss] = useState(h);
  const [antrag, setAntrag] = useState(h);
  const [ja, setJa] = useState('');
  const [nein, setNein] = useState('0');
  const [stich, setStich] = useState(false);
  const [taetigkeit, setTaetigkeit] = useState('');
  const [fehler, setFehler] = useState(/** @type {string | null} */ (null));
  const [sendet, setSendet] = useState(false);
  const j = Number(ja), n = Number(nein);
const zahlenOk = /^\d$/.test(ja.trim()) && /^\d$/.test(nein.trim());
  // höchstens vier Vorstandsmitglieder stimmen ab (§ 7 Abs. 1)
  const zuViele = j + n > 4;
  const beschlossen = zahlenOk && !zuViele && vorstandBeschlossen({ ja: j, nein: n, stichentscheid: stich });
  const cent = art === 'erlass' ? 0 : centAus(betrag);
  const ok = beschlossen && cent !== null && (art === 'erlass' || cent > 0) && taetigkeit.trim().length > 0 && taetigkeit.trim().length <= 100 && antrag <= beschluss;
  return (
    <Dialog titel={D.nachlass} id="nachlass-titel" knopf={D.eintragen} fehler={fehler} sendet={sendet} gesperrt={!ok} fertig={fertig}
      absenden={async () => {
        const client = supabase();
        if (!client || !ok || cent === null) return;
        setSendet(true);
        const e = await nachlassEintragen(client, { mitglied_id: m.id, beitragsjahr_beginn: jahr, art, betrag: cent, antrag_am: antrag, beschluss_am: beschluss,
          ja_stimmen: j, nein_stimmen: n, stichentscheid: j === n && stich, taetigkeit: taetigkeit.trim() });
        setSendet(false);
        abschluss(e, setFehler, fertig);
      }}>
      <div class="zeile"><span>{Texte.austritt.mitglied}</span><span><b>{m.name}</b>, {T.box} {euro(beitrag)}</span></div>
      <fieldset class="optionen" aria-label={D.nachlass}><legend class="unsichtbar">{D.nachlass}</legend>
        {/** @type {const} */ (['ermaessigung', 'erlass']).map(a => (
          <label class={art === a ? 'option an' : 'option'} key={a}><input type="radio" name="nachlass-art" checked={art === a} onChange={() => setArt(a)} />{D.arten[a]}</label>
        ))}
      </fieldset>
      <div class="zeile2">
        {art === 'ermaessigung' && <DFeld id="nachlass-betrag" label={D.ermaessigt} pflicht hilfe={D.ermaessigtHilfe}>
          <input id="nachlass-betrag" inputMode="decimal" value={betrag} aria-describedby="nachlass-betrag-hilfe" onInput={e => setBetrag(e.currentTarget.value)} />
        </DFeld>}
        <DFeld id="nachlass-jahr" label={D.fuerJahr} pflicht>
          <select id="nachlass-jahr" value={jahr} onChange={e => setJahr(e.currentTarget.value)}>
            {[jetzt, danach].map(x => <option value={x.beginn} key={x.beginn}>{jahrText(x)}</option>)}
          </select>
        </DFeld>
      </div>
      <div class="zeile2">
        <DFeld id="nachlass-beschluss" label={D.beschlussAm} pflicht><input id="nachlass-beschluss" type="date" max={h} value={beschluss} onInput={e => setBeschluss(e.currentTarget.value)} /></DFeld>
        <DFeld id="nachlass-antrag" label={D.antragAm} pflicht><input id="nachlass-antrag" type="date" max={beschluss} value={antrag} onInput={e => setAntrag(e.currentTarget.value)} /></DFeld>
      </div>
      <div class="zeile2">
        <DFeld id="nachlass-ja" label={D.ja} pflicht><input id="nachlass-ja" type="number" min="0" max="4" value={ja} onInput={e => setJa(e.currentTarget.value)} /></DFeld>
        <DFeld id="nachlass-nein" label={D.nein} pflicht><input id="nachlass-nein" type="number" min="0" max="4" value={nein} onInput={e => setNein(e.currentTarget.value)} /></DFeld>
      </div>
      {zahlenOk && !zuViele && j === n && j > 0 && <label class="option"><input type="checkbox" checked={stich} onChange={e => setStich(e.currentTarget.checked)} />{D.stich}</label>}
      {zahlenOk && <div class={beschlossen ? 'kasten-info' : 'kasten-warnung'} role="status"><Icon name={beschlossen ? 'ok' : 'warnung'} /><span>{beschlossen ? D.beschlossen(j, n) : zuViele ? D.zuVieleStimmen : D.nichtBeschlossen}</span></div>}
      <DFeld id="nachlass-taetigkeit" label={D.taetigkeit} pflicht hilfe={D.taetigkeitHilfe}>
        <textarea id="nachlass-taetigkeit" maxLength={100} rows={2} value={taetigkeit} aria-describedby="nachlass-taetigkeit-hilfe" onInput={e => setTaetigkeit(e.currentTarget.value)} />
      </DFeld>
      <p class="leise klein-text">{D.nachlassText}</p>
    </Dialog>
  );
}

/**
 * Mindestbeitrag nach Beschluss der MV (Mockup B2, S6; § 5 Abs. 2, F27).
 * @param {{ fertig: (ok: boolean) => void }} props
 */
function MindestDialog({ fertig }) {
  const h = heute();
  const [betrag, setBetrag] = useState('');
  const [ab, setAb] = useState('');
  const [mv, setMv] = useState(h);
  const [ja, setJa] = useState('');
  const [anwesend, setAnwesend] = useState('');
  const [fehler, setFehler] = useState(/** @type {string | null} */ (null));
  const [sendet, setSendet] = useState(false);
  const cent = centAus(betrag);
  const j = Number(ja), a = Number(anwesend);
  const zahlen = /^\d+$/.test(ja.trim()) && /^\d+$/.test(anwesend.trim()) && a > 0 && j <= a;
  const noetig = Math.ceil((a * 2) / 3);
  const mehrheit = zahlen && j * 3 >= a * 2;
  const ok = cent !== null && cent > 0 && mehrheit && !!ab && ab >= mv;
  return (
    <Dialog titel={D.mindest} id="mindest-titel" knopf={D.beschlussEintragen} fehler={fehler} sendet={sendet} gesperrt={!ok} fertig={fertig}
      absenden={async () => {
        const client = supabase();
        if (!client || !ok || cent === null) return;
        setSendet(true);
        const e = await mindestbeitragEintragen(client, { betrag: cent, gueltig_ab: ab, beschluss_am: mv, ja_stimmen: j, anwesende: a });
        setSendet(false);
        abschluss(e, setFehler, fertig);
      }}>
      <div class="zeile2">
        <DFeld id="mindest-betrag" label={D.neu} pflicht><input id="mindest-betrag" inputMode="decimal" value={betrag} onInput={e => setBetrag(e.currentTarget.value)} /></DFeld>
        <DFeld id="mindest-ab" label={D.giltAb} pflicht><input id="mindest-ab" type="date" min={mv} value={ab} onInput={e => setAb(e.currentTarget.value)} /></DFeld>
      </div>
      <div class="zeile2">
        <DFeld id="mindest-mv" label={D.mvAm} pflicht><input id="mindest-mv" type="date" max={h} value={mv} onInput={e => setMv(e.currentTarget.value)} /></DFeld>
        <DFeld id="mindest-ja" label={D.ja} pflicht><input id="mindest-ja" type="number" min="0" value={ja} onInput={e => setJa(e.currentTarget.value)} /></DFeld>
      </div>
      <DFeld id="mindest-anwesend" label={D.anwesende} pflicht hilfe={D.anwesendeHilfe}>
        <input id="mindest-anwesend" type="number" min="1" value={anwesend} aria-describedby="mindest-anwesend-hilfe" onInput={e => setAnwesend(e.currentTarget.value)} />
      </DFeld>
      {zahlen && <div class={mehrheit ? 'kasten-info' : 'kasten-warnung'} role="status"><Icon name={mehrheit ? 'ok' : 'warnung'} /><span>{mehrheit ? D.zweiDrittel(j, a, noetig) : D.keineZweiDrittel(j, a, noetig)}</span></div>}
      <p class="leise klein-text">{D.mindestText}</p>
    </Dialog>
  );
}
