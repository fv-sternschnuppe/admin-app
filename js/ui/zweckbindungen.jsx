/*
 * Zweckbindung (K5b, Mockup K5, ADR 0021): Kasse → Zweckbindungen mit Kontoständen, gebunden und frei verfügbar,
 * Bindung anlegen (aus Spende oder Beschluss), ansehen mit Verwendungen, Ausgabe zuordnen, lösen, auflösen; Feld „aus
 * Zweckbindung“ beim Buchen und Kachel „frei verfügbar“ bei den Buchungen. Schreiben nur der Kassenwart (F35); Regeln
 * aus js/regeln/zweckbindung.js, die Datenbank prüft dasselbe und die Rechte.
 * Satzung: § 2 Abs. 4, § 3 Abs. 2, § 7 Abs. 5, § 7 Abs. 7
 */
import { useEffect, useState } from 'preact/hooks';
import { centAus, euro } from '../daten/beitraege.js';
import { ladeNamen } from '../daten/mitglieder.js';
import { darfBuchen, darfVereinBank } from '../daten/rolle.js';
import { supabase } from '../daten/supabase.js';
import {
  anlegen, aufloesen, ausgabeOffen, fristSpeichern, ladeZweckbindungen, ladeZweckDaten, loesen, pruefeAnlegen, spendeBindbar, vorstandAm, zuordnen,
} from '../daten/zweckbindung.js';
import { erlaeuterungNoetig, frei, fristBald, gebunden, verwendenBis, zuordnungHindernis, zustimmungNoetig } from '../regeln/zweckbindung.js';
import { adresse } from '../route.js';
import { Texte } from '../texte.js';
import { datumIso, datumKurz } from '../zeit.js';
import { rolle } from './core.js';
import { Dialog, DFeld } from './dialog.jsx';
import { Icon } from './icons.jsx';
import { Meldung, Reiter } from './kasse.jsx';

const K = Texte.kasse;
const Z = K.zweck;
const heute = () => datumIso(new Date());
/** @typedef {NonNullable<Awaited<ReturnType<typeof ladeZweckDaten>>> & { namen: Map<string, string> }} Daten */
/** @typedef {Daten['bindungen'][number]} Bindung */

/** Daten laden */
function useZweck() {
  const [d, setD] = useState(/** @type {Daten | null | 'laedt'} */ ('laedt'));
  const laden = () => {
    const client = supabase();
    if (!client) { setD(null); return; }
    ladeZweckDaten(client, heute()).then(async x => {
      if (!x) { setD(null); return; }
      const ids = [...new Set(x.bindungen.flatMap(b => [b.angelegt_von_mitglied, b.aufgeloest_von_mitglied]).filter(v => v !== null))];
      setD({ ...x, namen: await ladeNamen(client, /** @type {string[]} */ (ids)) });
    });
  };
  useEffect(laden, []);
  return /** @type {const} */ ([d, laden]);
}

/** Ausgaben mit Gegenbuchung @param {Daten['buchungen']} buchungen */
const storniert = buchungen => new Set(buchungen.filter(b => b.storno_von).map(b => /** @type {string} */ (b.storno_von)));

/** Kacheln Kontostände – gebunden = frei verfügbar @param {{ d: Daten }} props */
function ZweckKacheln({ d }) {
  const offen = d.bindungen.filter(b => !b.aufgeloest_am);
  const g = gebunden(offen);
  const f = frei(d.kontostaende, g);
  return (
    <div class="kacheln konten-kacheln">
      <div class="kachel"><span class="bez"><Icon name="bank" />{Z.kacheln.konten}</span><span class="wert">{euro(d.kontostaende)}</span></div>
      <div class="kachel"><span class="bez"><Icon name="schloss" />{Z.kacheln.gebunden}</span><span class="wert">{euro(g)}</span><span class="bez">{Z.kacheln.gebundenText(offen.length)}</span></div>
      <div class="kachel"><span class="bez"><Icon name="ok" />{Z.kacheln.frei}</span><span class={f < 0 ? 'wert minus' : 'wert frei'}>{euro(f)}</span>
        <span class="bez">{f < 0 ? Z.kacheln.ungedeckt : Z.kacheln.freiText}</span></div>
    </div>
  );
}

/**
 * Kachel „frei verfügbar“ für die Seite „Buchungen“ (lädt selbst; ohne Daten nichts).
 */
export function FreiKachel() {
  const [w, setW] = useState(/** @type {{ frei: number, gebunden: number } | null} */ (null));
  useEffect(() => {
    const client = supabase();
    if (!client) return;
    Promise.all([ladeZweckbindungen(client), client.from('kontostaende').select('stand')]).then(([z, st]) => {
      if (!z || st.error) return;
      const g = gebunden(z.bindungen);
      setW({ gebunden: g, frei: frei((st.data ?? []).reduce((/** @type {number} */ s, /** @type {{ stand: number }} */ x) => s + Number(x.stand), 0), g) });
    });
  }, []);
  if (!w || w.gebunden === 0) return null;
  return (
    <div class="kachel"><span class="bez"><Icon name="ok" />{Z.kacheln.frei}</span><span class={w.frei < 0 ? 'wert minus' : 'wert frei'}>{euro(w.frei)}</span>
      <span class="bez"><a href={adresse('kasse/zweckbindungen')}>{Z.kacheln.gebunden} {euro(w.gebunden)}</a></span></div>
  );
}

/** Herkunft einer Bindung @param {{ b: Bindung, d: Daten }} props */
function Herkunft({ b, d }) {
  if (b.art === 'spende') {
    const s = d.buchungen.find(x => x.id === b.buchung_id);
    return <>{Z.spende(s?.nummer ?? '')}<small>{s?.gegenpartei}</small></>;
  }
  return <>{Z.beschluss(datumKurz(b.seit))}<small>{Z.stimmen(Z.verfahren[b.verfahren ?? 'sitzung'], b.ja_stimmen ?? 0, b.nein_stimmen ?? 0)}</small></>;
}

/** Frist bzw. Rücklage @param {{ b: Bindung, frist: boolean }} props */
function Frist({ b, frist }) {
  if (b.art === 'beschluss') return <span class="leise klein-text">{Z.ruecklage}</span>;
  if (!frist) return <span class="leise">–</span>;
  const bis = /** @type {string} */ (verwendenBis(b));
  return fristBald(b, heute()) ? <span class="frist bald"><Icon name="warnung" />{datumKurz(bis)}</span> : <span class="frist">{datumKurz(bis)}</span>;
}

/** Fortschritt (nur Schmuck; Zahlen stehen daneben) @param {{ teil: number, ganz: number }} props */
const Balken = ({ teil, ganz }) => <span class="fortschritt" aria-hidden="true"><span style={{ width: `${Math.min(100, Math.round((teil / Math.max(1, ganz)) * 100))}%` }} /></span>;

/** Kasse → Zweckbindungen (Mockup K5, S1, S6) */
export function ZweckbindungenSeite() {
  const [d, laden] = useZweck();
  const [filter, setFilter] = useState(/** @type {'offen' | 'aufgeloest' | 'alle'} */ ('offen'));
  const [dialog, setDialog] = useState(false);
  const [meldung, setMeldung] = useState(/** @type {{ ok: boolean, text: string } | null} */ (null));
  const kassenwart = darfBuchen(rolle.value);
  const kopf = <>
    <div class="seitentitel"><h1>{K.titel}</h1>
      {kassenwart && d && d !== 'laedt' && <button type="button" class="knopf primaer nur-breit" onClick={() => setDialog(true)}><Icon name="plus" />{Z.anlegen}</button>}</div>
    <Reiter aktiv="zweck" />
  </>;
  if (d === 'laedt') return <>{kopf}<p class="leise" role="status">{Z.laedt}</p></>;
  if (d === null) return <>{kopf}<div class="meldung fehler" role="alert"><Icon name="warnung" /><span>{K.ladeFehler}</span></div></>;
  const zeilen = d.bindungen.filter(b => filter === 'alle' || (filter === 'offen') === !b.aufgeloest_am);
  const offen = d.bindungen.filter(b => !b.aufgeloest_am);
  const client = supabase();
  return (
    <>
      {kopf}
      <Meldung m={meldung} />
      <ZweckKacheln d={d} />
      <div class="werkzeugleiste nur-breit"><div class="filter" role="group" aria-label={Z.filterTitel}>
        {/** @type {const} */ (['offen', 'aufgeloest', 'alle']).map(f => <button type="button" key={f} aria-pressed={filter === f} onClick={() => setFilter(f)}>{Z.filter[f]}</button>)}
      </div></div>
      {zeilen.length === 0 ? <p class="leise">{Z.keine}</p> : <>
        <table class="tabelle nur-breit-tabelle zweckbindungen">
          <thead><tr>{Object.entries(Z.spalten).map(([k, t]) => <th scope="col" key={k} class={['gebunden', 'verwendet', 'rest'].includes(k) ? 'betrag' : undefined}>{t}</th>)}</tr></thead>
          <tbody>
            {zeilen.map(b => (
              <tr key={b.id}>
                <td><a href={adresse(`kasse/zweckbindung/${b.id}`)}><b>{b.bezeichnung}</b></a><small>{Z.seit(datumKurz(b.seit))}</small></td>
                <td><Herkunft b={b} d={d} /></td>
                <td class="betrag">{euro(b.betrag)}</td>
                <td class="betrag">{euro(b.verwendet)}<Balken teil={b.verwendet} ganz={b.betrag} /></td>
                <td class="betrag">{b.aufgeloest_am ? <span class="marke">{Z.aufgeloest[b.aufloesung_grund ?? 'fehler']}</span> : <b>{euro(b.rest)}</b>}</td>
                <td>{!b.aufgeloest_am && b.rest === 0 ? <span class="status ok"><Icon name="ok" />{Z.verwendetAufloesen}</span> : <Frist b={b} frist={d.frist} />}</td>
              </tr>
            ))}
            {filter === 'offen' && <tr class="summe"><td colSpan={4}>{Z.summe(offen.length)}</td><td class="betrag">{euro(gebunden(offen))}</td><td /></tr>}
          </tbody>
        </table>
        <ul class="karten nur-schmal-karten">
          {offen.map(b => (
            <li class="mkarte" key={b.id}>
              <span class="oben"><a class="name" href={adresse(`kasse/zweckbindung/${b.id}`)}>{b.bezeichnung}</a><b>{euro(b.rest)}</b></span>
              <span class="unter">{b.art === 'spende' ? Z.spende(d.buchungen.find(x => x.id === b.buchung_id)?.nummer ?? '') : Z.beschluss(datumKurz(b.seit))} · {euro(b.betrag)}</span>
              <Balken teil={b.verwendet} ganz={b.betrag} />
            </li>
          ))}
        </ul>
        <p class="leise klein-text nur-schmal">{Z.mobilHinweis}</p>
      </>}
      <p class="leise klein-text">{Z.hinweis} {d.frist && Z.fristHinweis}</p>
      {client && darfVereinBank(rolle.value) && <label class="option klein-text nicht-drucken"><input type="checkbox" checked={d.frist}
        onChange={async e => { const an = e.currentTarget.checked; await fristSpeichern(client, an); laden(); }} />{Z.fristEinstellung}</label>}
      {dialog && <AnlegenDialog d={d} fertig={ok => { setDialog(false); if (ok) { setMeldung({ ok: true, text: Z.anlegenDialog.angelegt }); laden(); } }} />}
    </>
  );
}

/** Zweckbindung anlegen (Mockup K5, S2) @param {{ d: Daten, fertig: (ok: boolean) => void }} props */
function AnlegenDialog({ d, fertig }) {
  const D = Z.anlegenDialog;
  const h = heute();
  const [f, setF] = useState(/** @type {import('../daten/zweckbindung.js').AnlegenFormular} */ ({
    art: 'spende', bezeichnung: '', betrag: '', buchung: '', seit: h, verfahren: 'sitzung', ja: '', nein: '0', stichentscheid: false,
  }));
  const [gezeigt, setGezeigt] = useState(false);
  const [fehler, setFehler] = useState(/** @type {string | null} */ (null));
  const [sendet, setSendet] = useState(false);
  const kat = new Map(d.kategorien.map(k => [k.id, k]));
  const st = storniert(d.buchungen);
  const spenden = d.buchungen.filter(b => b.art === 'einnahme' && !st.has(b.id) && kat.get(b.kategorie_id ?? '')?.bereich === 'ideell'
    && kat.get(b.kategorie_id ?? '')?.schluessel !== 'mitgliedsbeitraege')
    .map(b => ({ b, bindbar: spendeBindbar(b, d.bindungen) ?? 0 })).filter(x => x.bindbar > 0);
  const gewaehlt = spenden.find(x => x.b.id === f.buchung);
  const vorstand = vorstandAm(d.aemter, f.seit || h);
  const p = pruefeAnlegen(f, { heute: h, spendeBetrag: gewaehlt?.bindbar ?? undefined, vorstand });
  const ok = Object.keys(p).length === 0;
  /** @param {Partial<typeof f>} x */
  const setze = x => setF({ ...f, ...x });
  /** @param {keyof typeof D.fehler} feld */
  const fx = feld => gezeigt && p[feld] ? /** @type {Record<string, string>} */ (D.fehler[feld])[/** @type {string} */ (p[feld])] : undefined;
  return (
    <Dialog titel={D.titel} id="zweck-titel" knopf={D.knopf} fehler={fehler} sendet={sendet} fertig={fertig}
      absenden={async () => {
        setGezeigt(true);
        const client = supabase();
        if (!client || !ok) return;
        setSendet(true);
        const e = await anlegen(client, f);
        setSendet(false);
        if ('fehler' in e) setFehler(Z.fehler[e.fehler]); else fertig(true);
      }}>
      <fieldset class="feld"><legend>{D.art}</legend><div class="optionen">
        {/** @type {const} */ (['spende', 'beschluss']).map(a => <label key={a} class={f.art === a ? 'option an' : 'option'}><input type="radio" name="zweck-art" checked={f.art === a} onChange={() => setze({ art: a })} />{D.arten[a]}</label>)}
      </div></fieldset>
      {f.art === 'spende' ? <Feld id="zweck-spende" label={D.spende} hilfe={D.spendeHilfe} fehler={fx('buchung')}>
        <select id="zweck-spende" value={f.buchung} onChange={e => { const x = spenden.find(s => s.b.id === e.currentTarget.value); setze({ buchung: e.currentTarget.value, betrag: x ? (x.bindbar / 100).toFixed(2).replace('.', ',') : '' }); }}>
          <option value="">{D.spendeWaehlen}</option>
          {spenden.map(({ b, bindbar }) => <option value={b.id} key={b.id}>{D.spendeOption(b.nummer, datumKurz(b.datum), b.gegenpartei ?? '', euro(bindbar), b.text)}</option>)}
        </select></Feld>
        : <div class="grid2">
          <Feld id="zweck-seit" label={D.seit} fehler={fx('seit')}><input id="zweck-seit" type="date" max={h} value={f.seit} onInput={e => setze({ seit: e.currentTarget.value })} /></Feld>
          <Feld id="zweck-verfahren" label={D.verfahren}><select id="zweck-verfahren" value={f.verfahren} onChange={e => setze({ verfahren: /** @type {'sitzung' | 'umlauf'} */ (e.currentTarget.value) })}>
            {/** @type {const} */ (['sitzung', 'umlauf']).map(v => <option value={v} key={v}>{D.verfahren2[v]}</option>)}</select></Feld>
          <Feld id="zweck-ja" label={D.ja} hilfe={f.verfahren === 'umlauf' ? D.umlaufHilfe(vorstand) : undefined} fehler={fx('stimmen')}>
            <input id="zweck-ja" inputMode="numeric" maxLength={2} value={f.ja} onInput={e => setze({ ja: e.currentTarget.value })} /></Feld>
          {f.verfahren === 'sitzung' && <Feld id="zweck-nein" label={D.nein}><input id="zweck-nein" inputMode="numeric" maxLength={2} value={f.nein} onInput={e => setze({ nein: e.currentTarget.value })} /></Feld>}
        </div>}
      {f.art === 'beschluss' && f.verfahren === 'sitzung' && <label class="option klein-text"><input type="checkbox" checked={f.stichentscheid} onChange={e => setze({ stichentscheid: e.currentTarget.checked })} />{D.stichentscheid}</label>}
      <div class="grid2">
        <Feld id="zweck-bezeichnung" label={D.bezeichnung} hilfe={D.bezeichnungHilfe} fehler={fx('bezeichnung')}>
          <input id="zweck-bezeichnung" maxLength={80} value={f.bezeichnung} onInput={e => setze({ bezeichnung: e.currentTarget.value })} /></Feld>
        <Feld id="zweck-betrag" label={D.betrag} hilfe={gewaehlt ? D.betragHilfe(euro(gewaehlt.bindbar)) : D.betragHilfeBeschluss} fehler={fx('betrag')}>
          <input id="zweck-betrag" inputMode="decimal" value={f.betrag} onInput={e => setze({ betrag: e.currentTarget.value })} /></Feld>
      </div>
    </Dialog>
  );
}

/**
 * Feld mit Pflichtstern, Hilfe oder Fehler.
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

/** Kasse → Zweckbindung ansehen (Mockup K5, S3, S4) @param {{ id: string }} props */
export function ZweckbindungSeite({ id }) {
  const [d, laden] = useZweck();
  const [dialog, setDialog] = useState(/** @type {'zuordnen' | 'aufloesen' | { loesen: string } | null} */ (null));
  const [meldung, setMeldung] = useState(/** @type {{ ok: boolean, text: string } | null} */ (null));
  const D = Z.detail;
  const pfad = (/** @type {string} */ t) => <div class="pfad"><a href={adresse('kasse')}>{K.titel}</a> › <a href={adresse('kasse/zweckbindungen')}>{K.reiter.zweck}</a>{t && ` › ${t}`}</div>;
  if (d === 'laedt') return <>{pfad('')}<p class="leise" role="status">{Z.laedt}</p></>;
  if (d === null) return <>{pfad('')}<div class="meldung fehler" role="alert"><Icon name="warnung" /><span>{K.ladeFehler}</span></div></>;
  const b = d.bindungen.find(x => x.id === id);
  if (!b) return <>{pfad('')}<p>{D.unbekannt}</p></>;
  const kassenwart = darfBuchen(rolle.value);
  const st = storniert(d.buchungen);
  const verw = d.verwendungen.filter(v => v.zweckbindung_id === b.id);
  const spende = d.buchungen.find(x => x.id === b.buchung_id);
  /** @param {string} text */
  const fertig = text => { setDialog(null); setMeldung({ ok: true, text }); laden(); };
  const A = Z.aufloesenDialog;
  return (
    <>
      {pfad(b.bezeichnung)}
      <div class="seitentitel"><h1>{b.bezeichnung}</h1>
        {kassenwart && !b.aufgeloest_am && <div class="knoepfe-leiste">
          <button type="button" class="knopf sekundaer" onClick={() => setDialog('aufloesen')}>{D.aufloesen}</button>
          <button type="button" class="knopf primaer" onClick={() => setDialog('zuordnen')}><Icon name="plus" />{D.zuordnen}</button></div>}
      </div>
      <Meldung m={meldung} />
      <div class="grid2">
        <section class="box" aria-labelledby="zweck-box"><h2 id="zweck-box">{D.zweckbindung}</h2><dl>
          <dt>{D.herkunft}</dt><dd>{b.art === 'spende' ? <a href={adresse(`kasse/buchung/${b.buchung_id}`)}>{D.spendeVon(spende?.nummer ?? '', spende?.gegenpartei ?? '')}</a> : D.beschlussVom(datumKurz(b.seit))}
            {b.art === 'beschluss' && <span class="unterzeile">{Z.stimmen(Z.verfahren[b.verfahren ?? 'sitzung'], b.ja_stimmen ?? 0, b.nein_stimmen ?? 0)}</span>}</dd>
          <dt>{D.gebunden}</dt><dd><b>{euro(b.betrag)}</b></dd>
          <dt>{D.verwendet}</dt><dd>{euro(b.verwendet)}<Balken teil={b.verwendet} ganz={b.betrag} /></dd>
          <dt>{D.rest}</dt><dd><b>{euro(b.rest)}</b></dd>
          {b.art === 'spende' && d.frist && <><dt>{D.verwendenBis}</dt><dd>{datumKurz(/** @type {string} */ (verwendenBis(b)))}<span class="unterzeile">{D.fristText}</span></dd></>}
          {b.art === 'beschluss' && <><dt>{D.ruecklage}</dt><dd>{D.ruecklageText}</dd></>}
          <dt>{D.angelegt}</dt><dd>{D.amVon(datumKurz(b.angelegt_am.slice(0, 10)), d.namen.get(b.angelegt_von_mitglied) ?? '')}</dd>
          {b.aufgeloest_am && <><dt>{D.aufloesung}</dt><dd>{D.aufgeloestText(A.gruende[b.aufloesung_grund ?? 'fehler'], datumKurz(b.aufgeloest_am.slice(0, 10)))}
            {b.aufloesung_text && <span class="unterzeile">{b.aufloesung_text}</span>}
            {b.zustimmung_am && <span class="unterzeile">{D.zustimmung(datumKurz(b.zustimmung_am), A.formen[b.zustimmung_form ?? 'email'], A.folgen[b.folge ?? 'frei'])}</span>}</dd></>}
        </dl></section>
        <section class="box" aria-labelledby="zweck-verw"><h2 id="zweck-verw">{D.verwendungen}</h2>
          {verw.length === 0 ? <p class="leise">{D.keineVerwendung}</p> : (
            <table class="tabelle"><thead><tr><th scope="col">{D.spalten.buchung}</th><th scope="col">{D.spalten.text}</th><th scope="col" class="betrag">{D.spalten.betrag}</th><th /></tr></thead>
              <tbody>{verw.map(v => {
                const a = d.buchungen.find(x => x.id === v.buchung_id);
                return (
                  <tr key={v.id} class={v.geloest_am || st.has(v.buchung_id) ? 'storniert' : undefined}>
                    <td class="nr"><a href={adresse(`kasse/buchung/${v.buchung_id}`)}>{a?.nummer}</a><small>{a ? datumKurz(a.datum) : ''}</small></td>
                    <td><b>{a?.gegenpartei}</b><small>{a?.text}</small>{v.geloest_am && <small>{D.geloest(v.loesung_grund ?? '')}</small>}{st.has(v.buchung_id) && <small>{D.storniert}</small>}</td>
                    <td class="betrag">{euro(v.betrag)}</td>
                    <td>{kassenwart && !b.aufgeloest_am && !v.geloest_am && <button type="button" class="knopf sekundaer klein" onClick={() => setDialog({ loesen: v.id })}>{D.loesen}</button>}</td>
                  </tr>
                );
              })}</tbody></table>)}
          <p class="hinweis-klein">{D.verwendungHinweis}</p>
        </section>
      </div>
      {dialog === 'zuordnen' && <ZuordnenDialog b={b} d={d} fertig={ok => ok ? fertig(D.zugeordnet) : setDialog(null)} />}
      {dialog === 'aufloesen' && <AufloesenDialog b={b} d={d} fertig={ok => ok ? fertig(D.aufgeloestOk) : setDialog(null)} />}
      {dialog && typeof dialog === 'object' && <LoesenDialog verwendung={dialog.loesen} fertig={ok => ok ? fertig(D.geloestOk) : setDialog(null)} />}
    </>
  );
}

/** Ausgabe zuordnen (Mockup K5, S3) @param {{ b: Bindung, d: Daten, fertig: (ok: boolean) => void }} props */
function ZuordnenDialog({ b, d, fertig }) {
  const D = Z.zuordnenDialog;
  const st = storniert(d.buchungen);
  const kat = new Map(d.kategorien.map(k => [k.id, k]));
  const ausgaben = d.buchungen.filter(x => x.art === 'ausgabe' && !st.has(x.id) && x.datum >= b.seit
    && ['ideell', 'zweckbetrieb'].includes(kat.get(x.kategorie_id ?? '')?.bereich ?? '') && ausgabeOffen(x, d.verwendungen) > 0);
  const [buchung, setBuchung] = useState('');
  const [betrag, setBetrag] = useState('');
  const [fehler, setFehler] = useState(/** @type {string | null} */ (null));
  const [sendet, setSendet] = useState(false);
  const a = ausgaben.find(x => x.id === buchung);
  const cent = centAus(betrag) ?? 0;
  const hindernis = a ? zuordnungHindernis({ bindung: b, rest: b.rest, buchung: a, bereich: kat.get(a.kategorie_id ?? '')?.bereich, storniert: false,
    schonZugeordnet: -a.betrag - ausgabeOffen(a, d.verwendungen), betrag: cent }) : null;
  return (
    <Dialog titel={D.titel} id="zuordnen-titel" knopf={D.knopf} fehler={fehler} sendet={sendet} gesperrt={!a || hindernis !== null} fertig={fertig}
      absenden={async () => {
        const client = supabase();
        if (!client || !a || hindernis) return;
        setSendet(true);
        const e = await zuordnen(client, b.id, a.id, cent);
        setSendet(false);
        if ('fehler' in e) setFehler(Z.fehler[e.fehler]); else fertig(true);
      }}>
      <div class="zeile"><span>{D.zweckbindung}</span><span>{D.restText(b.bezeichnung, euro(b.rest))}</span></div>
      {ausgaben.length === 0 ? <p class="leise">{D.keine}</p> : <>
        <DFeld id="zuordnen-ausgabe" label={D.ausgabe} pflicht hilfe={D.ausgabeHilfe}>
          <select id="zuordnen-ausgabe" aria-describedby="zuordnen-ausgabe-hilfe" value={buchung} onChange={e => {
            const x = ausgaben.find(y => y.id === e.currentTarget.value);
            setBuchung(e.currentTarget.value);
            if (x) setBetrag((Math.min(ausgabeOffen(x, d.verwendungen), b.rest) / 100).toFixed(2).replace('.', ','));
          }}>
            <option value="">{D.waehlen}</option>
            {ausgaben.map(x => <option value={x.id} key={x.id}>{D.option(x.nummer, datumKurz(x.datum), x.gegenpartei ?? '', euro(ausgabeOffen(x, d.verwendungen)), x.text)}</option>)}
          </select>
        </DFeld>
        <DFeld id="zuordnen-betrag" label={D.betrag} pflicht hilfe={hindernis ? D.fehler[hindernis] : D.betragHilfe}>
          <input id="zuordnen-betrag" inputMode="decimal" aria-describedby="zuordnen-betrag-hilfe" value={betrag} onInput={e => setBetrag(e.currentTarget.value)} />
        </DFeld>
        {a && !hindernis && <p class="vorschau klein-text">{D.danach(euro(b.rest - cent))}</p>}
      </>}
    </Dialog>
  );
}

/** Zuordnung lösen mit Grund @param {{ verwendung: string, fertig: (ok: boolean) => void }} props */
function LoesenDialog({ verwendung, fertig }) {
  const D = Z.loesenDialog;
  const [grund, setGrund] = useState('');
  const [fehler, setFehler] = useState(/** @type {string | null} */ (null));
  const [sendet, setSendet] = useState(false);
  const ok = grund.trim().length > 0 && grund.trim().length <= 200;
  return (
    <Dialog titel={D.titel} id="loesen-titel" knopf={D.knopf} fehler={fehler} sendet={sendet} gesperrt={!ok} fertig={fertig}
      absenden={async () => {
        const client = supabase();
        if (!client || !ok) return;
        setSendet(true);
        const e = await loesen(client, verwendung, grund);
        setSendet(false);
        if ('fehler' in e) setFehler(Z.fehler[e.fehler]); else fertig(true);
      }}>
      <DFeld id="loesen-grund" label={D.grund} pflicht hilfe={D.grundHilfe}>
        <textarea id="loesen-grund" maxLength={200} aria-describedby="loesen-grund-hilfe" value={grund} onInput={e => setGrund(e.currentTarget.value)} />
      </DFeld>
    </Dialog>
  );
}

/** Auflösen mit Grund (Mockup K5, S4) @param {{ b: Bindung, d: Daten, fertig: (ok: boolean) => void }} props */
function AufloesenDialog({ b, d, fertig }) {
  const D = Z.aufloesenDialog;
  const h = heute();
  const [grund, setGrund] = useState(/** @type {'erfuellt' | 'entfallen' | 'fehler'} */ (b.rest === 0 ? 'erfuellt' : 'entfallen'));
  const [text, setText] = useState('');
  const [am, setAm] = useState(h);
  const [form, setForm] = useState(/** @type {'email' | 'schriftlich' | 'muendlich'} */ ('email'));
  const [folge, setFolge] = useState(/** @type {'umgewidmet' | 'zurueckgezahlt' | 'frei'} */ ('umgewidmet'));
  const [fehler, setFehler] = useState(/** @type {string | null} */ (null));
  const [sendet, setSendet] = useState(false);
  const zustimmung = zustimmungNoetig(b.art, grund);
  const ok = (!erlaeuterungNoetig(grund, b.rest) || (text.trim().length > 0 && text.trim().length <= 200)) && (!zustimmung || (/^\d{4}-\d{2}-\d{2}$/.test(am) && am <= h));
  const offen = d.bindungen.filter(x => !x.aufgeloest_am && x.id !== b.id);
  const g = gebunden(offen);
  return (
    <Dialog titel={D.titel} id="aufloesen-titel" knopf={D.knopf} fehler={fehler} sendet={sendet} gesperrt={!ok} fertig={fertig}
      absenden={async () => {
        const client = supabase();
        if (!client || !ok) return;
        setSendet(true);
        const e = await aufloesen(client, b.id, zustimmung ? { grund, text, zustimmungAm: am, zustimmungForm: form, folge } : { grund, text });
        setSendet(false);
        if ('fehler' in e) setFehler(Z.fehler[e.fehler]); else fertig(true);
      }}>
      <div class="zeile"><span>{D.zweckbindung}</span><span>{Z.zuordnenDialog.restText(b.bezeichnung, euro(b.rest))}</span></div>
      <fieldset class="feld"><legend>{D.grund}<span class="pflicht"> *</span></legend><div class="optionen">
        {/** @type {const} */ (['erfuellt', 'entfallen', 'fehler']).map(x => <label key={x} class={grund === x ? 'option an' : 'option'}><input type="radio" name="aufloesen-grund" checked={grund === x} onChange={() => setGrund(x)} />{D.gruende[x]}</label>)}
      </div></fieldset>
      <DFeld id="aufloesen-text" label={D.text} pflicht={erlaeuterungNoetig(grund, b.rest)} hilfe={D.textHilfe}>
        <textarea id="aufloesen-text" maxLength={200} aria-describedby="aufloesen-text-hilfe" value={text} onInput={e => setText(e.currentTarget.value)} />
      </DFeld>
      {zustimmung && <>
        <div class="grid2">
          <DFeld id="aufloesen-am" label={D.zustimmungAm} pflicht><input id="aufloesen-am" type="date" max={h} value={am} onInput={e => setAm(e.currentTarget.value)} /></DFeld>
          <DFeld id="aufloesen-form" label={D.form} pflicht><select id="aufloesen-form" value={form} onChange={e => setForm(/** @type {any} */ (e.currentTarget.value))}>
            {/** @type {const} */ (['email', 'schriftlich', 'muendlich']).map(x => <option value={x} key={x}>{D.formen[x]}</option>)}</select></DFeld>
        </div>
        <fieldset class="feld"><legend>{D.folge}<span class="pflicht"> *</span></legend><div class="optionen">
          {/** @type {const} */ (['umgewidmet', 'zurueckgezahlt', 'frei']).map(x => <label key={x} class={folge === x ? 'option an' : 'option'}><input type="radio" name="aufloesen-folge" checked={folge === x} onChange={() => setFolge(x)} />{D.folgen[x]}</label>)}
        </div></fieldset>
        <p class="kasten-warnung klein-text"><Icon name="warnung" /><span>{D.warnung}</span></p>
      </>}
      <p class="vorschau klein-text">{D.danach(euro(g), euro(frei(d.kontostaende, g)))}</p>
    </Dialog>
  );
}

/**
 * Feld „aus Zweckbindung“ im Dialog „Buchung erfassen“ (nur Ausgaben im ideellen Bereich oder Zweckbetrieb).
 * @param {{ wert: string, setze: (v: string) => void, datum: string }} props
 */
export function AusZweckbindung({ wert, setze, datum }) {
  const [liste, setListe] = useState(/** @type {Bindung[]} */ ([]));
  useEffect(() => {
    const client = supabase();
    if (client) ladeZweckbindungen(client).then(z => setListe(z ? z.bindungen.filter(b => !b.aufgeloest_am && b.rest > 0) : []));
  }, []);
  const passend = liste.filter(b => b.seit <= datum);
  if (passend.length === 0) return null;
  const B = Z.buchen;
  return (
    <div class="feld">
      <label for="buchung-zweck">{B.feld}</label>
      <select id="buchung-zweck" aria-describedby="buchung-zweck-hilfe" value={wert} onChange={e => setze(e.currentTarget.value)}>
        <option value="">{B.keine}</option>
        {passend.map(b => <option value={b.id} key={b.id}>{B.option(b.bezeichnung, euro(b.rest))}</option>)}
      </select>
      <span class="hilfe" id="buchung-zweck-hilfe">{B.hilfe}</span>
    </div>
  );
}

/** Rest einer Bindung (für das Zuordnen nach dem Buchen) @param {string} id */
export async function restVon(id) {
  const client = supabase();
  const z = client ? await ladeZweckbindungen(client) : null;
  return z?.bindungen.find(b => b.id === id)?.rest ?? 0;
}
