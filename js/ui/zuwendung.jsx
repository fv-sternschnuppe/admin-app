/*
 * Zuwendungsbestätigungen (S2b, Mockup S2, ADR 0025): Reiter „Bestätigungen“ im Bereich Spenden mit Kacheln, Liste je
 * Spender und Erstellen (Einzel, Sammel, Sach; Beiträge nur auf Wunsch), Druck nach den amtlichen Mustern aus dem Doppel
 * und Angaben zur Steuerbegünstigung unter Einstellungen → Verein. Erstellen und pflegen nur der Kassenwart (F49); Regeln
 * aus js/regeln/zuwendung.js, die Datenbank prüft dasselbe und vergibt die Nummer.
 * Satzung: § 2 Abs. 1, § 2 Abs. 2 a, § 7 Abs. 1
 */
import { useEffect, useState } from 'preact/hooks';
import { euro } from '../daten/beitraege.js';
import { ladeKasse } from '../daten/kasse.js';
import { ladeVorstand } from '../daten/konten.js';
import { darfBuchen } from '../daten/rolle.js';
import { supabase } from '../daten/supabase.js';
import { ladeZahlungsdaten } from '../daten/zahlungen.js';
import { bescheidErfassen, bescheidKorrigieren, bestaetigungErstellen, ladeBestaetigung, ladeZuwendung, pruefeBescheid } from '../daten/zuwendung.js';
import { AMT_NAMEN } from '../regeln/aemter.js';
import { geschaeftsjahr } from '../regeln/kasse.js';
import { anschriftVollstaendig } from '../regeln/spenden.js';
import {
  beitragHindernis, bescheidAm, bescheidStand, bestaetigteIds, bestaetigungsArt, inWorten, spendeHindernis, UNTERZEICHNER, vereinfachterNachweis,
} from '../regeln/zuwendung.js';
import { adresse } from '../route.js';
import { Texte } from '../texte.js';
import { datumIso, datumKurz } from '../zeit.js';
import { rolle, vereinStatus } from './core.js';
import { Dialog, DFeld } from './dialog.jsx';
import { Icon } from './icons.jsx';
import { name, Reiter, useSpenden } from './spenden.jsx';

const Z = Texte.zuwendung;
const heute = () => datumIso(new Date());
/** @typedef {import('../daten/zuwendung.js').Bescheid} Bescheid */
/** @typedef {import('../daten/zuwendung.js').Bestaetigung} Bestaetigung */
/** @typedef {import('../daten/spenden.js').Spende} Spende */
/** @typedef {import('../daten/spenden.js').Spender} Spender */
/** @typedef {NonNullable<Awaited<ReturnType<typeof ladeZuwendung>>>} ZDaten */

/** Bescheide, Bestätigungen und Posten laden */
function useZuwendung() {
  const [z, setZ] = useState(/** @type {ZDaten | null | 'laedt'} */ ('laedt'));
  const laden = () => { const c = supabase(); if (!c) { setZ(null); return; } ladeZuwendung(c).then(setZ); };
  useEffect(laden, []);
  return /** @type {const} */ ([z, laden]);
}

/** Nächste freie Nummer eines Ausstellungsjahres (Vorschau; vergeben wird in der Datenbank) @param {Bestaetigung[]} liste @param {string} tag */
function naechsteNummer(liste, tag) {
  const j = tag.slice(0, 4);
  const n = Math.max(0, ...liste.filter(b => b.nummer.startsWith(`${j}-`)).map(b => Number(b.nummer.slice(5))));
  return `${j}-${String(n + 1).padStart(3, '0')}`;
}

/** Hinweis zum Bescheid unter der Jahresauswahl @param {{ bescheide: Bescheid[] }} props */
function BescheidZeile({ bescheide }) {
  const b = bescheidAm(bescheide, heute());
  const st = bescheidStand(b, heute());
  if (!b || st.stand === 'fehlt') return <div class="meldung fehler" role="alert"><Icon name="warnung" /><span>{Z.bescheidFehlt}</span></div>;
  if (st.stand === 'abgelaufen') return <div class="meldung fehler" role="alert"><Icon name="warnung" /><span>{Z.bescheidAbgelaufen(datumKurz(st.bis))}</span></div>;
  return <>
    <span class="leise klein-text">{Z.bescheid(Z.bescheidArten[b.art], datumKurz(b.datum), datumKurz(st.bis))}</span>
    {st.stand === 'bald' && <div class="kasten-warnung"><Icon name="warnung" /><span>{Z.bescheidBald(datumKurz(st.bis))}</span></div>}
  </>;
}

/**
 * Stand eines Spenders im Jahr: offene Spenden, Verzicht, letzte Bestätigung.
 * @param {Spender} s @param {Spende[]} spenden @param {Bestaetigung[]} bestaetigungen @param {Set<string>} bestaetigt @param {boolean} anschrift
 */
function zeile(s, spenden, bestaetigungen, bestaetigt, anschrift) {
  const offen = spenden.filter(x => spendeHindernis(x, bestaetigt) === null);
  const verzicht = spenden.filter(x => spendeHindernis(x, bestaetigt) === 'verzicht');
  const letzte = bestaetigungen.filter(b => b.spender_id === s.id && !b.storniert_am)[0];
  const geld = offen.filter(x => x.art === 'geld');
  const sach = offen.filter(x => x.art === 'sach');
  const summe = offen.reduce((a, x) => a + x.betrag, 0);
  /** @type {'offen' | 'nr' | 'keine' | 'nichtMoeglich' | null} */
  const stand = offen.length ? (anschrift ? 'offen' : 'nichtMoeglich') : letzte ? 'nr' : verzicht.length ? 'keine' : null;
  const art = geld.length && sach.length ? 'gemischt' : sach.length ? 'sach' : geld.length > 1 ? 'sammel' : 'einzel';
  return { offen, verzicht, letzte, geld, sach, summe, stand, art, klein: !sach.length && vereinfachterNachweis(summe) };
}

/** Reiter „Bestätigungen“ (Mockup S2, S1 und S10) */
export function Bestaetigungen() {
  const [d] = useSpenden();
  const [z, ladenZ] = useZuwendung();
  const [jahr, setJahr] = useState(geschaeftsjahr(heute()));
  const [kasse, setKasse] = useState(/** @type {Awaited<ReturnType<typeof ladeKasse>>} */ (null));
  const [dialog, setDialog] = useState(/** @type {Spender | null} */ (null));
  const kassenwart = darfBuchen(rolle.value);
  useEffect(() => { const c = supabase(); if (c) ladeKasse(c, jahr).then(setKasse); }, [jahr]);
  const kopf = <><div class="seitentitel"><h1>{Texte.spenden.titel}</h1></div><Reiter aktiv="bestaetigungen" /></>;
  if (d === 'laedt' || z === 'laedt') return <>{kopf}<p class="leise" role="status">{Z.laedt}</p></>;
  if (d === null || z === null) return <>{kopf}<div class="meldung fehler" role="alert"><Icon name="warnung" /><span>{Z.ladeFehler}</span></div></>;
  const bestaetigt = bestaetigteIds(z.posten).spenden;
  const imJahr = d.spenden.filter(s => !s.storniert_am && s.datum.slice(0, 4) === String(jahr));
  const jetzt = geschaeftsjahr(heute());
  const jahre = Array.from({ length: Math.max(1, jetzt - Math.min(jetzt, ...d.spenden.map(s => geschaeftsjahr(s.datum))) + 1) }, (_, i) => jetzt - i);
  const zeilen = d.spender.map(s => {
    const anschrift = anschriftVollstaendig(s, s.mitglied_id ? d.mitglieder.get(s.mitglied_id) : undefined);
    const eigene = imJahr.filter(x => x.spender_id === s.id);
    return { s, eigene, anschrift, ...zeile(s, eigene, z.bestaetigungen.filter(b => b.jahr === jahr), bestaetigt, anschrift) };
  }).filter(r => r.eigene.length).sort((a, b) => name(d, a.s.id).localeCompare(name(d, b.s.id), 'de'));
  const offen = zeilen.filter(r => r.stand === 'offen');
  const ausgestellt = z.bestaetigungen.filter(b => b.jahr === jahr && !b.storniert_am);
  const anonym = imJahr.filter(x => !x.spender_id);
  const anonymSumme = euro(anonym.reduce((a, x) => a + x.betrag, 0));
  const verzicht = zeilen.reduce((a, r) => a + r.verzicht.length, 0);
  const ohneAnschrift = zeilen.filter(r => r.stand === 'nichtMoeglich').length;
  const nummer = new Map((kasse?.buchungen ?? []).map(b => [b.id, b.nummer]));
  /** @param {(typeof zeilen)[number]} r */
  const standZelle = r => {
    if (r.stand === 'offen') return <><span class="marke warn">{Z.stand.offen}</span><span class="unterzeile">{r.klein ? Z.stand.bis300 : r.art === 'gemischt' ? Z.stand.gemischt : Z.stand.arten[r.art]}</span></>;
    if (r.stand === 'nr' && r.letzte) return <><span class="marke ok">{Z.stand.nr(r.letzte.nummer)}</span><span class="unterzeile">{datumKurz(r.letzte.ausgestellt_am)} · {Z.stand.arten[r.letzte.art]}</span></>;
    if (r.stand === 'nichtMoeglich') return <><span class="marke">{Z.stand.nichtMoeglich}</span><span class="unterzeile">{Z.stand.anschriftFehlt}</span></>;
    if (r.stand === 'keine') return <><span class="marke">{Z.stand.keine}</span><span class="unterzeile">{Z.stand.verzicht}</span></>;
    return null;
  };
  /** @param {(typeof zeilen)[number]} r */
  const aktion = r => {
    if (!kassenwart) return null;
    if (r.stand === 'offen') return <button type="button" class={r.klein ? 'knopf sekundaer klein' : 'knopf primaer klein'} onClick={() => setDialog(r.s)}>{Z.erstellen}</button>;
    if (r.stand === 'nr' && r.letzte) return <a class="knopf sekundaer klein" href={adresse(`spenden/bestaetigung/${r.letzte.id}/doppel`)}><Icon name="drucken" />{Z.doppel}</a>;
    if (r.stand === 'nichtMoeglich') return <a class="knopf sekundaer klein" href={adresse(`spenden/spender/${r.s.id}`)}><Icon name="stift" />{Z.anschrift}</a>;
    return null;
  };
  return (
    <>
      {kopf}
      <div class="werkzeugleiste jahr-werkzeug">
        <div class="feld"><label for="bestaetigungen-jahr">{Z.jahr}</label>
          <select id="bestaetigungen-jahr" value={jahr} onChange={e => setJahr(Number(e.currentTarget.value))}>{jahre.map(j => <option value={j} key={j}>{j}</option>)}</select></div>
        <BescheidZeile bescheide={z.bescheide} />
      </div>
      <div class="kacheln konten-kacheln">
        <div class="kachel"><span class="bez">{Z.kacheln.offen}</span><span class="wert">{Z.kacheln.offenWert(offen.length)}</span>
          <span class="bez nur-breit">{Z.kacheln.offenText(euro(offen.reduce((a, r) => a + r.geld.reduce((x, y) => x + y.betrag, 0), 0)), euro(offen.reduce((a, r) => a + r.sach.reduce((x, y) => x + y.betrag, 0), 0)))}</span></div>
        <div class="kachel"><span class="bez">{Z.kacheln.ausgestellt(jahr)}</span><span class="wert">{ausgestellt.length}</span>
          {ausgestellt[0] && <span class="bez nur-breit">{Z.kacheln.zuletzt(ausgestellt[0].nummer, datumKurz(ausgestellt[0].ausgestellt_am))}</span>}</div>
        <div class="kachel nur-breit"><span class="bez">{Z.kacheln.ohne}</span><span class="wert">{anonym.length + verzicht + ohneAnschrift}</span>
          <span class="bez">{Z.kacheln.ohneText(anonymSumme, verzicht, ohneAnschrift)}</span></div>
      </div>
      {zeilen.length === 0 ? <p class="leise">{Z.keine}</p> : <>
        <div class="tabelle-rahmen nur-breit"><table class="tabelle bestaetigungen-liste">
          <thead><tr><th>{Z.spalten.spender}</th><th>{Z.zuwendungenJahr(jahr)}</th><th class="betrag">{Z.spalten.summe}</th><th>{Z.spalten.anschrift}</th>
            <th>{Z.spalten.stand}</th><th><span class="unsichtbar">{Z.spalten.aktion}</span></th></tr></thead>
          <tbody>{zeilen.map(r => (
            <tr key={r.s.id}>
              <td><a href={adresse(`spenden/spender/${r.s.id}`)}><b>{name(d, r.s.id)}</b></a><span class="unterzeile">{r.s.mitglied_id ? Texte.spenden.mitglied : Texte.spenden.extern}</span></td>
              <td>{Z.anzahl(r.eigene.filter(x => x.art === 'geld').length, r.eigene.filter(x => x.art === 'sach').length)}</td>
              <td class="betrag">{euro(r.eigene.reduce((a, x) => a + x.betrag, 0))}</td>
              <td>{r.anschrift ? Z.vollstaendig : <span class="marke warn">{Z.fehlt}</span>}</td>
              <td>{standZelle(r)}</td>
              <td>{aktion(r)}</td>
            </tr>
          ))}</tbody>
        </table></div>
        <div class="karten nur-schmal-karten">{zeilen.filter(r => r.stand === 'offen' || r.stand === 'nr').map(r => (
          <div class="mkarte" key={r.s.id}><span class="oben"><span class="name">{name(d, r.s.id)}</span><b>{euro(r.stand === 'offen' ? r.summe : r.letzte?.betrag ?? 0)}</b></span>
            <span class="unter">{r.stand === 'nr' && r.letzte
              ? `${Z.stand.nr(r.letzte.nummer)} · ${Z.artenKurz[r.letzte.art]} · ${datumKurz(r.letzte.ausgestellt_am)}`
              : `${Z.mobil.offen} · ${r.art === 'gemischt' ? Z.stand.gemischt : Z.artenKurz[r.art]}`}</span></div>
        ))}</div>
        <p class="leise klein-text nur-breit">{Z.hinweis(anonymSumme)}</p>
        <p class="leise klein-text nur-schmal">{Z.mobil.hinweis}</p>
        {!kassenwart && <p class="leise klein-text nur-breit">{Z.nurLesen}</p>}
      </>}
      {dialog && <ErstellenDialog spender={dialog} name={name(d, dialog.id)} jahr={jahr} z={z} nummer={nummer}
        anschrift={dialog.mitglied_id ? d.mitglieder.get(dialog.mitglied_id) : dialog}
        spenden={imJahr.filter(x => x.spender_id === dialog.id && spendeHindernis(x, bestaetigt) === null)}
        fertig={id => { setDialog(null); if (id) { ladenZ(); location.hash = adresse(`spenden/bestaetigung/${id}`); } }} />}
    </>
  );
}

/**
 * Bestätigung erstellen (Mockup S2, S2): Zuwendungen wählen, Beiträge auf Wunsch, Ausstellungstag, Unterschrift.
 * @param {{ spender: Spender, name: string, jahr: number, z: ZDaten, nummer: Map<string, string>, spenden: Spende[],
 *   anschrift: { strasse: string | null, plz: string | null, ort: string | null } | undefined, fertig: (id: string | null) => void }} props
 */
function ErstellenDialog({ spender, name: wer, jahr, z, nummer, spenden, anschrift, fertig }) {
  const D = Z.dialog;
  const geld = spenden.filter(s => s.art === 'geld');
  const [wahl, setWahl] = useState(() => new Set((geld.length ? geld : spenden.slice(0, 1)).map(s => s.id)));
  const [beitraege, setBeitraege] = useState(/** @type {{ id: string, eingang_am: string, betrag: number }[]} */ ([]));
  const [mitBeitrag, setMitBeitrag] = useState(false);
  const [tag, setTag] = useState(heute());
  const [besetzt, setBesetzt] = useState(/** @type {{ amt: 'kassenwart' | 'vorsitz', name: string }[]} */ ([]));
  const [unterzeichner, setUnterzeichner] = useState(/** @type {'kassenwart' | 'vorsitz'} */ ('kassenwart'));
  const [fehler, setFehler] = useState(/** @type {string | null} */ (null));
  const [sendet, setSendet] = useState(false);
  useEffect(() => {
    const c = supabase();
    if (!c) return;
    ladeVorstand(c, heute()).then(v => {
      const liste = (v?.plaetze ?? []).flatMap(p => {
        const amt = /** @type {'kassenwart' | 'vorsitz'} */ (p.amt);
        return (/** @type {readonly string[]} */ (UNTERZEICHNER)).includes(p.amt) && p.besetzung ? [{ amt, name: p.besetzung.name }] : [];
      }).sort((x, y) => UNTERZEICHNER.indexOf(x.amt) - UNTERZEICHNER.indexOf(y.amt));
      setBesetzt(liste);
      if (liste[0]) setUnterzeichner(liste[0].amt);
    });
    if (spender.mitglied_id) {
      const bestaetigt = bestaetigteIds(z.posten).zahlungen;
      ladeZahlungsdaten(c, spender.mitglied_id).then(x => setBeitraege((x?.zahlungen ?? [])
        .filter(y => y.eingang_am.slice(0, 4) === String(jahr) && beitragHindernis(y, spender, bestaetigt) === null)
        .map(y => ({ id: y.id, eingang_am: y.eingang_am, betrag: Number(y.betrag) }))));
    }
  }, [jahr, spender, z.posten]);
  const gewaehlt = spenden.filter(s => wahl.has(s.id));
  const posten = [...gewaehlt.map(s => ({ art: s.art, datum: s.datum, betrag: s.betrag })),
    ...(mitBeitrag ? beitraege.map(b => ({ art: /** @type {const} */ ('beitrag'), datum: b.eingang_am, betrag: b.betrag })) : [])];
  const art = bestaetigungsArt(posten);
  const summe = posten.reduce((a, p) => a + p.betrag, 0);
  const letzte = posten.map(p => p.datum).sort().at(-1) ?? '';
  const st = bescheidStand(bescheidAm(z.bescheide, tag), tag);
  const datumFehler = !tag ? 'fehlt' : tag > heute() ? 'zukunft' : tag.slice(0, 4) < heute().slice(0, 4) ? 'vorjahr'
    : letzte && tag < letzte ? 'vorZuwendung' : st.stand === 'fehlt' || st.stand === 'abgelaufen' ? 'bescheid' : null;
  const zahl = Z.anzahl(posten.filter(p => p.art !== 'sach').length, posten.filter(p => p.art === 'sach').length);
  /** @param {string} id @param {boolean} an */
  const umschalten = (id, an) => { const n = new Set(wahl); if (an) n.add(id); else n.delete(id); setWahl(n); };
  return (
    <Dialog titel={D.titel(wer)} id="bestaetigung-titel" knopf={D.knopf} fehler={fehler} sendet={sendet}
      gesperrt={'hindernis' in art || !!datumFehler || !besetzt.some(b => b.amt === unterzeichner)} fertig={() => fertig(null)}
      absenden={async () => {
        const c = supabase();
        if (!c || 'hindernis' in art || datumFehler) return;
        setSendet(true);
        const e = await bestaetigungErstellen(c, {
          spender: spender.id, spenden: gewaehlt.map(s => s.id), zahlungen: mitBeitrag ? beitraege.map(b => b.id) : [], ausgestelltAm: tag, unterzeichner,
        });
        setSendet(false);
        if ('id' in e) fertig(e.id); else setFehler(Z.fehler[e.fehler]);
      }}>
      <dl class="dialog-zeilen">
        <dt>{D.spender}</dt><dd>{wer}{anschrift && ` · ${anschrift.strasse ?? ''}, ${anschrift.plz ?? ''} ${anschrift.ort ?? ''}`}</dd>
        <dt>{D.jahr}</dt><dd>{D.jahrText(jahr)}</dd>
      </dl>
      <fieldset class="feld liste-check"><legend>{D.zuwendungen}</legend>
        {spenden.map(s => (
          <label key={s.id}><input type="checkbox" checked={wahl.has(s.id)} onChange={e => umschalten(s.id, e.currentTarget.checked)} />
            <span>{datumKurz(s.datum)}</span>
            <span>{s.art === 'sach' ? D.sach(s.gegenstand ?? '') : s.buchung_id && nummer.get(s.buchung_id) ? D.geldBuchung(/** @type {string} */ (nummer.get(s.buchung_id))) : D.geld}</span>
            <span class="betrag">{euro(s.betrag)}</span></label>
        ))}
        {beitraege.length > 0 && <label><input type="checkbox" checked={mitBeitrag} onChange={e => setMitBeitrag(e.currentTarget.checked)} />
          <span class="breit">{D.beitraege(jahr, euro(beitraege.reduce((a, b) => a + b.betrag, 0)))}<span class="unterzeile">{D.beitraegeHilfe}</span></span></label>}
        <div class="gesamt"><span>{'art' in art ? D.gesamt(Z.stand.arten[art.art], zahl) : D.hindernis[art.hindernis]}</span><span>{euro(summe)}</span></div>
        <span class="hilfe">{D.auswahlHilfe}</span>
      </fieldset>
      <div class="zeile2">
        <DFeld id="bestaetigung-tag" label={D.ausgestelltAm} pflicht>
          <input id="bestaetigung-tag" type="date" value={tag} max={heute()} class={datumFehler ? 'fehler' : undefined} aria-invalid={datumFehler ? 'true' : undefined}
            aria-describedby={datumFehler ? 'bestaetigung-tag-fehler' : undefined} onInput={e => setTag(e.currentTarget.value)} />
          {datumFehler && <span class="fehlertext" id="bestaetigung-tag-fehler"><Icon name="warnung" />{D.datumFehler[datumFehler]}</span>}
        </DFeld>
        <DFeld id="bestaetigung-nummer" label={D.nummer} hilfe={D.nummerHilfe}>
          <input id="bestaetigung-nummer" value={D.nummerWert(naechsteNummer(z.bestaetigungen, tag || heute()))} disabled aria-describedby="bestaetigung-nummer-hilfe" />
        </DFeld>
      </div>
      <DFeld id="bestaetigung-unterzeichner" label={D.unterzeichner} pflicht hilfe={D.unterzeichnerHilfe}>
        <select id="bestaetigung-unterzeichner" value={unterzeichner} aria-describedby="bestaetigung-unterzeichner-hilfe"
          onChange={e => setUnterzeichner(/** @type {'kassenwart' | 'vorsitz'} */ (e.currentTarget.value))}>
          {besetzt.map(b => <option value={b.amt} key={b.amt}>{D.unterzeichnerOption(AMT_NAMEN[b.amt], b.name)}</option>)}
        </select>
      </DFeld>
      <div class="kasten-info"><Icon name="info" /><span>{D.info}</span></div>
      <div class="kasten-warnung"><Icon name="warnung" /><span>{D.warnung}</span></div>
    </Dialog>
  );
}

/** Ankreuzfeld auf dem Formular @param {{ an: boolean }} props */
const Kk = ({ an }) => <span class="kk">{an ? 'x' : ''}</span>;

/**
 * Bestätigung drucken (Mockup S2, S3–S6): Wortlaut nach den amtlichen Mustern, Inhalt aus dem Doppel; als Doppel mit
 * Vermerk.
 * @param {{ id: string, doppel: boolean }} props
 */
export function BestaetigungDruck({ id, doppel }) {
  const P = Z.druck;
  const [b, setB] = useState(/** @type {import('../daten/zuwendung.js').BestaetigungMitDoppel | 'fehlt' | null | 'laedt'} */ ('laedt'));
  useEffect(() => { const c = supabase(); if (!c) { setB(null); return; } ladeBestaetigung(c, id).then(setB); }, [id]);
  if (b === 'laedt') return <p class="leise" role="status">{Z.laedt}</p>;
  if (b === null) return <div class="meldung fehler" role="alert"><Icon name="warnung" /><span>{Z.ladeFehler}</span></div>;
  const zurueck = <a class="knopf sekundaer" href={adresse('spenden/bestaetigungen')}>{P.zurueck}</a>;
  if (b === 'fehlt') return <><div class="meldung fehler" role="alert"><Icon name="warnung" /><span>{P.unbekannt}</span></div>{zurueck}</>;
  if (b.muster !== 'bmf-2013-11-07') return <><div class="meldung fehler" role="alert"><Icon name="warnung" /><span>{P.musterUnbekannt}</span></div>{zurueck}</>;
  const x = b.doppel;
  const art = /** @type {'einzel' | 'sammel' | 'sach'} */ (x.art);
  /** @param {{ name: string, strasse: string, plz: string, ort: string }} a */
  const anschrift = a => `${a.name}, ${a.strasse}, ${a.plz} ${a.ort}`;
  const zeitraum = `${datumKurz(x.zeitraum.von)} – ${datumKurz(x.zeitraum.bis)}`;
  const zweck = /** @type {string} */ (x.bescheid.zweck);
  const frei = x.bescheid.art === 'freistellung';
  const vermerk = doppel || !!b.storniert_am;
  const kopf = <>
    {vermerk && <div class="doppel" aria-hidden="true">{b.storniert_am ? Z.stand.storniert : P.doppel}</div>}
    <div class="nr">{P.kopf[art]}<br /><b>{P.nr(x.nummer)}</b>{doppel && <><br />{P.doppel}</>}</div>
  </>;
  return (
    <>
      <div class="nicht-drucken knoepfe-leiste">
        {zurueck}
        <button type="button" class="knopf primaer" disabled={!!b.storniert_am} onClick={() => window.print()}><Icon name="drucken" />{P.drucken}</button>
      </div>
      {b.storniert_am && <div class="meldung fehler nicht-drucken" role="alert"><Icon name="warnung" /><span>{P.storniert(datumKurz(b.storniert_am), b.storno_grund ?? '')}</span></div>}
      <p class="leise klein-text nicht-drucken">{doppel ? P.doppelHinweis : P.hinweis}</p>
      <article class="a4 zuwendung">
        {kopf}
        <div class="aussteller"><span class="feldbez">{P.aussteller}</span>{x.aussteller.name}<br />{x.aussteller.strasse}, {x.aussteller.plz} {x.aussteller.ort}</div>
        <h1>{P.titel[art]}<br /><span class="untertitel">{P.untertitel}</span></h1>
        <div class="rahmenfeld"><span class="feldbez">{P.zuwendender}</span>{anschrift(x.zuwendender)}</div>
        <div class="betragzeile">
          <div><span class="feldbez">{P.betrag[art]}</span><b>{euro(x.betrag)}</b></div>
          <div><span class="feldbez">{P.buchstaben}</span>{inWorten(Number(x.betrag))}</div>
          <div><span class="feldbez">{art === 'sammel' ? P.zeitraum : P.tag}</span>{art === 'sammel' ? zeitraum : datumKurz(x.zeitraum.von)}</div>
        </div>
        {art === 'sach' && x.sach && <>
          <div class="rahmenfeld"><span class="feldbez">{P.bezeichnung}</span>
            {P.sachText(x.sach.gegenstand ?? '', x.sach.wertermittlung ? P.wertermittlung[/** @type {'rechnung'} */ (x.sach.wertermittlung)] : '', x.sach.nachweis ?? '')}</div>
          <div class="ankreuz"><Kk an={x.sach.herkunft === 'betrieb'} /><span>{P.betrieb}</span></div>
          <div class="ankreuz"><Kk an={x.sach.herkunft === 'privat'} /><span>{P.privat}</span></div>
          <div class="ankreuz"><Kk an={!x.sach.herkunft} /><span>{P.keineAngaben}</span></div>
          <div class="ankreuz"><Kk an={!!x.sach.nachweis} /><span>{P.unterlagen}</span></div>
        </>}
        {art === 'einzel' && <p>{P.verzicht} &nbsp; {P.ja} <Kk an={false} /> &nbsp; {P.nein} <Kk an /></p>}
        <div class="ankreuz"><Kk an={frei} /><span>{P.freistellung.a} <span class="luecke">{frei ? zweck : ' '}</span> {P.freistellung.b}{' '}
          <span class="luecke">{frei ? x.bescheid.finanzamt : ' '}</span> {P.freistellung.stnr} <span class="luecke">{frei ? x.bescheid.steuernummer : ' '}</span>{' '}
          {P.freistellung.vom} <span class="luecke">{frei ? datumKurz(x.bescheid.datum) : ' '}</span> {P.freistellung.c}{' '}
          <span class="luecke">{frei ? x.bescheid.veranlagungszeitraum : ' '}</span> {P.freistellung.d}</span></div>
        <div class="ankreuz"><Kk an={!frei} /><span>{P.feststellung.a} <span class="luecke">{!frei ? x.bescheid.finanzamt : ' '}</span>{P.feststellung.stnr}{' '}
          <span class="luecke">{!frei ? x.bescheid.steuernummer : ' '}</span> {P.feststellung.vom} <span class="luecke">{!frei ? datumKurz(x.bescheid.datum) : ' '}</span>{' '}
          {P.feststellung.b} <span class="luecke">{!frei ? zweck.replace(/^der /, 'die ') : ' '}</span>{P.feststellung.c}</span></div>
        <p>{P.verwendung.a} <span class="luecke">{zweck}</span> {P.verwendung.b}</p>
        {art === 'sammel' && <><p>{P.sammelKeine}</p><p>{P.sammelVerzicht}</p></>}
        <div class="unterschrift">{P.unterschrift(x.ort, datumKurz(x.ausgestellt_am), x.unterzeichner.name, AMT_NAMEN[/** @type {'kassenwart'} */ (x.unterzeichner.amt)])}<br />{P.unterschriftUnter}</div>
        <div class="hinweis-amtlich"><b>{P.hinweisTitel}</b>{P.hinweise.map(h => <p key={h}>{h}</p>)}</div>
      </article>
      {art === 'sammel' && <article class="a4 zuwendung anlage-seite">
        {vermerk && <div class="doppel" aria-hidden="true">{b.storniert_am ? Z.stand.storniert : P.doppel}</div>}
        <div class="nr">{P.anlageKopf}<br /><b>{P.nr(x.nummer)}</b></div>
        <h1>{P.anlageTitel(x.nummer)}</h1>
        <p>{P.anlageZuwendender(anschrift(x.zuwendender), zeitraum)}</p>
        <table class="anlage">
          <thead><tr><th>{P.anlageSpalten.datum}</th><th>{P.anlageSpalten.art}</th><th>{P.anlageSpalten.verzicht}</th><th class="betrag">{P.anlageSpalten.betrag}</th></tr></thead>
          <tbody>
            {(/** @type {{ datum: string, art: 'geld' | 'beitrag' | 'sach', betrag: number }[]} */ (x.posten)).map((p, i) => (
              <tr key={i}><td>{datumKurz(p.datum)}</td><td>{P.postenArten[p.art]}</td><td>{P.nein.toLowerCase()}</td><td class="betrag">{euro(Number(p.betrag))}</td></tr>
            ))}
            <tr class="summe"><td colSpan={3}>{P.gesamtsumme}</td><td class="betrag">{euro(Number(x.betrag))}</td></tr>
          </tbody>
        </table>
      </article>}
    </>
  );
}

/** Steuerbegünstigung unter Einstellungen → Verein (Mockup S2, S8) */
export function SteuerBox() {
  const T = Z.steuer;
  const [z, laden] = useZuwendung();
  const [kassenwart, setKassenwart] = useState(/** @type {string | null} */ (null));
  const [dialog, setDialog] = useState(/** @type {null | 'neu' | 'korrigieren'} */ (null));
  const darf = darfBuchen(rolle.value);
  useEffect(() => {
    const c = supabase();
    if (c) ladeVorstand(c, heute()).then(v => setKassenwart(v?.plaetze.find(p => p.amt === 'kassenwart')?.besetzung?.name ?? null));
  }, []);
  if (z === 'laedt') return <section class="box"><h2>{T.titel}</h2><p class="leise" role="status">{Z.laedt}</p></section>;
  if (z === null) return <section class="box"><h2>{T.titel}</h2><div class="meldung fehler" role="alert"><Icon name="warnung" /><span>{Z.ladeFehler}</span></div></section>;
  const b = bescheidAm(z.bescheide, heute()) ?? z.bescheide[0] ?? null;
  const st = bescheidStand(b, heute());
  const gesperrt = !!b && z.bestaetigungen.some(x => x.bescheid_id === b.id);
  return (
    <section class="box" aria-labelledby="steuer-titel"><h2 id="steuer-titel">{T.titel}</h2>
      {!b ? <p class="leise">{T.keiner}</p> : <dl>
        <dt>{T.bescheid}</dt><dd>{Z.bescheidArten[b.art]}{b.veranlagungszeitraum && <span class="unterzeile">{T.zeitraum(b.veranlagungszeitraum)}</span>}</dd>
        <dt>{T.finanzamt}</dt><dd>{T.finanzamtWert(b.finanzamt, b.steuernummer)}</dd>
        <dt>{T.vom}</dt><dd>{datumKurz(b.datum)}{' '}{'bis' in st && (st.stand === 'gueltig'
          ? <span class="status ok"><Icon name="ok" />{T.gueltig(datumKurz(st.bis))}</span>
          : <span class="status warten"><Icon name="warnung" />{st.stand === 'bald' ? T.bald(datumKurz(st.bis)) : T.abgelaufen(datumKurz(st.bis))}</span>)}</dd>
        <dt>{T.zweck}</dt><dd>{b.zweck}</dd>
        <dt>{T.ort}</dt><dd>{b.ort}</dd>
        <dt>{T.unterzeichnet}</dt><dd>{kassenwart ? T.unterzeichnetText(kassenwart) : T.unterzeichnetOhne}</dd>
      </dl>}
      {darf && <div class="knoepfe-reihe">
        <button type="button" class="knopf sekundaer klein" onClick={() => setDialog('neu')}><Icon name="plus" />{T.neu}</button>
        {b && !gesperrt && <button type="button" class="knopf sekundaer klein" onClick={() => setDialog('korrigieren')}><Icon name="stift" />{T.korrigieren}</button>}
      </div>}
      {darf && gesperrt && <p class="leise klein-text">{T.gesperrt}</p>}
      <p class="leise klein-text">{T.rechte}</p>
      {dialog && <BescheidDialog bescheid={b} neu={dialog === 'neu'} fertig={ok => { setDialog(null); if (ok) laden(); }} />}
    </section>
  );
}

/**
 * Bescheid erfassen oder korrigieren (Mockup S2, S8).
 * @param {{ bescheid: Bescheid | null, neu: boolean, fertig: (ok: boolean) => void }} props
 */
function BescheidDialog({ bescheid: b, neu, fertig }) {
  const T = Z.steuer.dialog;
  const v = vereinStatus.value;
  const [f, setF] = useState(/** @type {import('../daten/zuwendung.js').BescheidFormular} */ ({
    art: neu ? '' : b?.art ?? '', finanzamt: b?.finanzamt ?? '', steuernummer: b?.steuernummer ?? '', datum: neu ? '' : b?.datum ?? '',
    veranlagungszeitraum: neu ? '' : b?.veranlagungszeitraum ?? '', zweck: b?.zweck ?? T.zweckVorgabe, ort: b?.ort ?? (v.zustand === 'verbunden' ? v.verein.ort : ''),
  }));
  const [gezeigt, setGezeigt] = useState(false);
  const [fehler, setFehler] = useState(/** @type {string | null} */ (null));
  const [sendet, setSendet] = useState(false);
  const p = pruefeBescheid(f, heute());
  /** @param {'finanzamt' | 'steuernummer' | 'datum' | 'veranlagungszeitraum' | 'zweck' | 'ort'} k @param {string} label @param {{ hilfe?: string, typ?: string, aus?: boolean, platz?: string }} [o] */
  const feld = (k, label, o = {}) => {
    const e = gezeigt || f[k] ? p[k] : undefined;
    return (
      <DFeld id={`bescheid-${k}`} label={label} pflicht={!o.aus} hilfe={e ? undefined : o.hilfe}>
        <input id={`bescheid-${k}`} type={o.typ ?? 'text'} value={f[k]} disabled={o.aus} placeholder={o.platz} max={o.typ === 'date' ? heute() : undefined}
          class={e ? 'fehler' : undefined} aria-invalid={e ? 'true' : undefined}
          aria-describedby={e ? `bescheid-${k}-fehler` : o.hilfe ? `bescheid-${k}-hilfe` : undefined} onInput={x => setF({ ...f, [k]: x.currentTarget.value })} />
        {e && <span class="fehlertext" id={`bescheid-${k}-fehler`}><Icon name="warnung" />{T.fehler[/** @type {'fehlt'} */ (e)]}</span>}
      </DFeld>
    );
  };
  return (
    <Dialog titel={T.titel} id="bescheid-titel" knopf={T.speichern} fehler={fehler} sendet={sendet} fertig={fertig}
      absenden={async () => {
        setGezeigt(true);
        const c = supabase();
        if (!c || Object.keys(p).length > 0) return;
        setSendet(true);
        const e = neu || !b ? await bescheidErfassen(c, f) : await bescheidKorrigieren(c, b.id, f);
        setSendet(false);
        if ('id' in e) fertig(true); else setFehler(Z.fehler[e.fehler]);
      }}>
      <fieldset class="feld"><legend>{T.art}<span class="pflicht"> *</span></legend>
        <div class="optionen">{/** @type {const} */ (['freistellung', 'feststellung']).map(w => (
          <label class={f.art === w ? 'option an' : 'option'} key={w}><input type="radio" name="bescheid-art" checked={f.art === w}
            onChange={() => setF({ ...f, art: w })} />{Z.bescheidArten[w]}</label>
        ))}</div>
        {gezeigt && p.art ? <span class="fehlertext"><Icon name="warnung" />{T.fehler.fehlt}</span> : <span class="hilfe">{T.artHilfe}</span>}
      </fieldset>
      <div class="zeile2">{feld('finanzamt', T.finanzamt)}{feld('steuernummer', T.steuernummer)}</div>
      <div class="zeile2">{feld('datum', T.datum, { typ: 'date', hilfe: T.datumHilfe })}
        {feld('veranlagungszeitraum', T.zeitraum, { aus: f.art !== 'freistellung', platz: T.zeitraumPlatzhalter })}</div>
      {feld('zweck', T.zweck, { hilfe: T.zweckHilfe })}
      {f.zweck.trim() && f.zweck.trim() !== T.zweckVorgabe && <div class="kasten-warnung"><Icon name="warnung" /><span>{T.zweckAnders}</span></div>}
      {feld('ort', T.ort)}
      {neu && <p class="leise klein-text">{T.neuHinweis}</p>}
    </Dialog>
  );
}
