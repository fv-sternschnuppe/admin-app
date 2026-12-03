/*
 * Auslagenersatz (K4b, Mockup K4, ADR 0020): Kasse → Auslagen mit offenen Anträgen, Einreichen mit Beleg (für sich oder
 * für Helfer), Antrag ansehen, freigeben, ablehnen, zurückziehen, erstatten; mobil „Meine Auslagen“. Regeln aus
 * js/regeln/auslagen.js; die Datenbank prüft dasselbe und die Rechte (Vier-Augen-Prinzip).
 * Satzung: § 7 Abs. 8
 */
import { useEffect, useState } from 'preact/hooks';
import { ablehnen, einreichen, erstatten, freigeben, ladeAuslagenDaten, ladeKonto, ladeMitgliederKurz, pruefeAntrag, zurueckziehen } from '../daten/auslagen.js';
import { euro } from '../daten/beitraege.js';
import { ladeNamen } from '../daten/mitglieder.js';
import { darfBuchen } from '../daten/rolle.js';
import { supabase } from '../daten/supabase.js';
import { darfEntscheiden, darfZurueckziehen, entscheidenHindernis, erstattbar, gegenpartei, stand } from '../regeln/auslagen.js';
import { BEREICHE, geschaeftsjahr, kategoriePasst } from '../regeln/kasse.js';
import { adresse } from '../route.js';
import { Texte } from '../texte.js';
import { datumIso, datumKurz } from '../zeit.js';
import { BelegDatei, belegeHochladen, BelegWahl, belegWahlFehler, aufraeumen } from './belege.jsx';
import { gehe, rolle } from './core.js';
import { Dialog, DFeld } from './dialog.jsx';
import { Icon } from './icons.jsx';
import { Meldung, Reiter } from './kasse.jsx';

const K = Texte.kasse;
const A = K.auslagen;
const heute = () => datumIso(new Date());
/** @typedef {import('../daten/auslagen.js').Auslage} Auslage */
/** @typedef {NonNullable<Awaited<ReturnType<typeof ladeAuslagenDaten>>> & { namen: Map<string, string> }} Daten */

/** Eigenes Mitglied und Vorstandsamt der angemeldeten Person */
function ich() {
  const r = rolle.value;
  return { id: r && 'mitgliedId' in r ? r.mitgliedId ?? null : null, vorstand: r?.art === 'vorstand' };
}

/** Anträge, Konten, Kategorien und Namen laden */
function useAuslagen() {
  const [d, setD] = useState(/** @type {Daten | null | 'laedt'} */ ('laedt'));
  const laden = () => {
    const client = supabase();
    if (!client) { setD(null); return; }
    ladeAuslagenDaten(client).then(async x => {
      if (!x) { setD(null); return; }
      const ids = [...new Set(x.auslagen.flatMap(a => [a.fuer_mitglied_id, a.eingereicht_von_mitglied, a.freigegeben_von, a.abgelehnt_von]).filter(v => v !== null))];
      setD({ ...x, namen: await ladeNamen(client, /** @type {string[]} */ (ids)) });
    });
  };
  useEffect(laden, []);
  return /** @type {const} */ ([d, laden]);
}

/** Name der Person, für die der Antrag ist @param {Auslage} a @param {Map<string, string>} namen */
const fuerName = (a, namen) => a.fuer_name ?? (a.fuer_mitglied_id ? namen.get(a.fuer_mitglied_id) ?? '' : '');

/** Stand als Marke (Text und Symbol, nicht nur Farbe) @param {{ a: Auslage }} props */
function Stand({ a }) {
  const s = stand(a);
  const art = s === 'offen' ? 'warten' : s === 'freigegeben' || s === 'erstattet' ? 'ok' : 'keins';
  return <span class={`status ${art}`}><Icon name={s === 'offen' ? 'uhr' : art === 'ok' ? 'ok' : 'strich'} />{A.staende[s]}</span>;
}

/**
 * Unterzeile „Für“: eigener Antrag (aus Sicht der angemeldeten Person), selbst eingereicht, Helfer mit erfassender Person.
 * @param {{ a: Auslage, namen: Map<string, string>, mein: string | null }} props
 */
function Fuer({ a, namen, mein }) {
  const selbst = a.fuer_mitglied_id === a.eingereicht_von_mitglied;
  const zusatz = selbst ? (a.fuer_mitglied_id === mein ? A.eigener : A.selbst)
    : `${A.helfer} · ${A.erfasstVon(namen.get(a.eingereicht_von_mitglied) ?? '')}`;
  return <><b>{fuerName(a, namen)}</b><small>{zusatz}</small></>;
}

/** Kasse → Auslagen (Mockup K4, S1, S5) */
export function AuslagenSeite() {
  const [d, laden] = useAuslagen();
  const [filter, setFilter] = useState(/** @type {'offen' | 'erstattet' | 'abgelehnt' | 'alle'} */ ('offen'));
  const [dialog, setDialog] = useState(false);
  const [meldung, setMeldung] = useState(/** @type {{ ok: boolean, text: string } | null} */ (null));
  const kopf = <>
    <div class="seitentitel">
      <h1>{K.titel}</h1>
      {ich().vorstand && d && d !== 'laedt' && <div class="knoepfe-leiste nur-breit">
        <button type="button" class="knopf primaer" onClick={() => setDialog(true)}><Icon name="plus" />{A.einreichen}</button></div>}
    </div>
    <Reiter aktiv="auslagen" />
  </>;
  if (d === 'laedt') return <>{kopf}<p class="leise" role="status">{A.laedt}</p></>;
  if (d === null) return <>{kopf}<div class="meldung fehler" role="alert"><Icon name="warnung" /><span>{K.ladeFehler}</span></div></>;
  const { id: mein } = ich();
  const jahr = geschaeftsjahr(heute());
  const offen = d.auslagen.filter(a => stand(a) === 'offen');
  const frei = d.auslagen.filter(a => stand(a) === 'freigegeben');
  const erstattet = d.auslagen.filter(a => stand(a) === 'erstattet' && geschaeftsjahr(/** @type {string} */ (a.erstattet_am).slice(0, 10)) === jahr);
  const summe = (/** @type {Auslage[]} */ l) => euro(l.reduce((s, a) => s + a.betrag, 0));
  const zeilen = d.auslagen.filter(a => {
    const s = stand(a);
    return filter === 'alle' || (filter === 'offen' ? s === 'offen' || s === 'freigegeben' : filter === 'abgelehnt' ? s === 'abgelehnt' || s === 'zurueckgezogen' : s === filter);
  });
  const meine = d.auslagen.filter(a => mein && (a.fuer_mitglied_id === mein || a.eingereicht_von_mitglied === mein));
  const kassenwart = darfBuchen(rolle.value);
  return (
    <>
      {kopf}
      <Meldung m={meldung} />
      <div class="kacheln konten-kacheln nur-breit">
        <div class="kachel"><span class="bez"><Icon name="uhr" />{A.kacheln.freigabe}</span><span class="wert">{offen.length}</span>
          <span class="bez">{A.kacheln.freigabeText(summe(offen), offen.filter(a => mein && (a.fuer_mitglied_id === mein || a.eingereicht_von_mitglied === mein)).length)}</span></div>
        <div class="kachel"><span class="bez"><Icon name="bank" />{A.kacheln.erstatten}</span><span class="wert">{frei.length}</span>
          <span class="bez">{A.kacheln.erstattenText(summe(frei))}</span></div>
        <div class="kachel"><span class="bez">{A.kacheln.erstattet(jahr)}</span><span class="wert">{summe(erstattet)}</span>
          <span class="bez">{A.kacheln.erstattetText(erstattet.length)}</span></div>
      </div>
      <div class="werkzeugleiste nur-breit">
        <div class="filter" role="group" aria-label={A.filterTitel}>
          {/** @type {const} */ (['offen', 'erstattet', 'abgelehnt', 'alle']).map(f => (
            <button type="button" key={f} aria-pressed={filter === f} onClick={() => setFilter(f)}>{A.filter[f]}</button>))}
        </div>
      </div>
      {zeilen.length === 0 ? <p class="leise nur-breit">{A.keine}</p> : (
        <table class="tabelle nur-breit-tabelle auslagen">
          <thead><tr>{Object.entries(A.spalten).map(([k, t]) => <th scope="col" key={k} class={k === 'betrag' ? 'betrag' : undefined}>{k === 'aktion' ? <span class="unsichtbar">{t}</span> : t}</th>)}</tr></thead>
          <tbody>
            {zeilen.map(a => {
              const hindernis = stand(a) === 'offen' ? entscheidenHindernis(a, mein) : null;
              return (
                <tr key={a.id}>
                  <td>{datumKurz(a.eingereicht_am.slice(0, 10))}</td>
                  <td><Fuer a={a} namen={d.namen} mein={mein} /></td>
                  <td><a href={adresse(`kasse/auslage/${a.id}`)}><b>{a.zweck}</b></a><small>{a.bezahlt_bei}{a.kategorie_id ? ` · ${d.kategorien.find(k => k.id === a.kategorie_id)?.name ?? ''}` : ''}</small></td>
                  <td>{A.erstattungen[a.erstattung]}</td>
                  <td class="betrag">{euro(a.betrag)}</td>
                  <td><Stand a={a} /></td>
                  <td>{kassenwart && erstattbar(a)
                    ? <a class="knopf primaer" href={adresse(`kasse/auslage/${a.id}`)}>{A.erstatten}</a>
                    : hindernis && <span class="leise klein-text">{A.hindernis[hindernis]}</span>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      <div class="nur-schmal">
        <h2 class="zwischentitel">{A.meine}</h2>
        {ich().vorstand && <button type="button" class="knopf primaer breit" onClick={() => setDialog(true)}><Icon name="plus" />{A.einreichen}</button>}
        <ul class="karten nur-schmal-karten">
          {meine.map(a => (
            <li class="mkarte" key={a.id}>
              <span class="oben"><a class="name" href={adresse(`kasse/auslage/${a.id}`)}>{a.zweck}</a><b>{euro(a.betrag)}</b></span>
              <span class="unter">{datumKurz(a.ausgabe_am)} · {A.erstattungen[a.erstattung]}</span>
              <span><Stand a={a} />{a.ablehnung_grund && <small> {a.ablehnung_grund}</small>}</span>
            </li>
          ))}
        </ul>
        <p class="leise klein-text">{A.mobilHinweis}</p>
      </div>
      <p class="leise klein-text">{A.hinweis}</p>
      {dialog && <EinreichenDialog d={d} fertig={ok => { setDialog(false); if (ok) { setMeldung({ ok: true, text: A.dialog.eingereicht }); laden(); } }} />}
    </>
  );
}

/**
 * Auslage einreichen (Mockup K4, S2): für mich oder eine andere Person, Beleg Pflicht, Erstattung per Überweisung oder bar.
 * @param {{ d: Daten, fertig: (ok: boolean) => void }} props
 */
function EinreichenDialog({ d, fertig }) {
  const D = A.dialog;
  const h = heute();
  const r = rolle.value;
  const meinName = r && 'name' in r ? r.name : '';
  const [f, setF] = useState(/** @type {import('../daten/auslagen.js').AntragFormular} */ ({
    fuer: 'ich', fuerMitglied: '', fuerName: '', ausgabeAm: h, betrag: '', bezahltBei: '', zweck: '', kategorie: '', erstattung: 'ueberweisung', iban: '', kontoinhaber: meinName,
  }));
  const [mitglieder, setMitglieder] = useState(/** @type {{ id: string, name: string }[]} */ ([]));
  const [liste, setListe] = useState(/** @type {import('./belege.jsx').Gewaehlt[]} */ ([]));
  const [bestaetigt, setBestaetigt] = useState(false);
  const [gezeigt, setGezeigt] = useState(false);
  const [fehler, setFehler] = useState(/** @type {string | null} */ (null));
  const [sendet, setSendet] = useState(false);
  useEffect(() => {
    const client = supabase();
    if (client && f.fuer === 'mitglied' && mitglieder.length === 0) {
      ladeMitgliederKurz(client, h).then(m => setMitglieder(m.filter(x => x.id !== ich().id)));
    }
  }, [f.fuer, h, mitglieder.length]);
  const p = pruefeAntrag(f, { heute: h, kategorien: d.kategorien });
  const belegFehler = liste.length > 1 ? D.nurEinBeleg : belegWahlFehler(liste, bestaetigt, true);
  const ok = Object.keys(p).length === 0 && !belegFehler;
  /** @param {Partial<typeof f>} x */
  const setze = x => setF({ ...f, ...x });
  /** @param {keyof typeof D.fehler} feld */
  const fehlerText = feld => {
    const art = p[feld];
    return gezeigt && art ? /** @type {Record<string, string>} */ (D.fehler[feld])[art] : undefined;
  };
  return (
    <Dialog titel={D.titel} id="auslage-titel" knopf={D.knopf} fehler={fehler} sendet={sendet} fertig={fertig}
      absenden={async () => {
        setGezeigt(true);
        const client = supabase();
        if (!client || !ok) return;
        setSendet(true);
        setFehler(null);
        const hoch = await belegeHochladen(client, geschaeftsjahr(f.ausgabeAm), liste, 'auslagen/');
        if ('fehler' in hoch) { setSendet(false); setFehler(hoch.fehler); return; }
        // ohne Kennzeichnung als Verwendungsbestätigung (nur beim Nachreichen an Ausgaben): Beleg oder Eigenbeleg
        const e = await einreichen(client, f, /** @type {{ pfad: string, sha256: string, art: 'beleg' | 'eigenbeleg' }} */ (hoch.belege[0]));
        const rest = !('fehler' in e) || await aufraeumen(client, hoch.belege);
        setSendet(false);
        if ('fehler' in e) setFehler(`${A.fehler[e.fehler]}${rest ? '' : ` ${K.belege.fehler.reste}`}`); else fertig(true);
      }}>
      <fieldset class="feld"><legend>{D.fuer}</legend>
        <div class="optionen">
          {/** @type {const} */ (['ich', 'mitglied', 'name']).map(w => (
            <label class={f.fuer === w ? 'option an' : 'option'} key={w}><input type="radio" name="auslage-fuer" checked={f.fuer === w}
              onChange={() => setze({ fuer: w, kontoinhaber: w === 'ich' ? meinName : '' })} />{D.fuerWahl[w]}</label>))}
        </div>
      </fieldset>
      {f.fuer === 'mitglied' && <Feld id="auslage-mitglied" label={D.mitglied} fehler={fehlerText('fuer')}>
        <select id="auslage-mitglied" value={f.fuerMitglied} onChange={e => setze({ fuerMitglied: e.currentTarget.value })}>
          <option value="">{D.mitgliedWaehlen}</option>{mitglieder.map(m => <option value={m.id} key={m.id}>{m.name}</option>)}</select></Feld>}
      {f.fuer === 'name' && <Feld id="auslage-name" label={D.name} hilfe={D.nameHilfe} fehler={fehlerText('fuer')}>
        <input id="auslage-name" maxLength={70} value={f.fuerName} onInput={e => setze({ fuerName: e.currentTarget.value })} /></Feld>}
      <div class="grid2">
        <Feld id="auslage-datum" label={D.ausgabeAm} fehler={fehlerText('ausgabeAm')}>
          <input id="auslage-datum" type="date" max={h} value={f.ausgabeAm} onInput={e => setze({ ausgabeAm: e.currentTarget.value })} /></Feld>
        <Feld id="auslage-betrag" label={D.betrag} hilfe={D.betragHilfe} fehler={fehlerText('betrag')}>
          <input id="auslage-betrag" inputMode="decimal" value={f.betrag} onInput={e => setze({ betrag: e.currentTarget.value })} /></Feld>
        <Feld id="auslage-bei" label={D.bezahltBei} hilfe={D.bezahltBeiHilfe} fehler={fehlerText('bezahltBei')}>
          <input id="auslage-bei" maxLength={70} value={f.bezahltBei} onInput={e => setze({ bezahltBei: e.currentTarget.value })} /></Feld>
        <Feld id="auslage-kategorie" label={D.kategorie} hilfe={D.kategorieHilfe} fehler={fehlerText('kategorie')} pflicht={false}>
          <Kategorien id="auslage-kategorie" wert={f.kategorie} kategorien={d.kategorien} leer={D.keineKategorie} setze={v => setze({ kategorie: v })} /></Feld>
      </div>
      <Feld id="auslage-zweck" label={D.zweck} hilfe={D.zweckHilfe} fehler={fehlerText('zweck')}>
        <input id="auslage-zweck" maxLength={140} value={f.zweck} onInput={e => setze({ zweck: e.currentTarget.value })} /></Feld>
      <BelegWahl liste={liste} setListe={setListe} bestaetigt={bestaetigt} setBestaetigt={setBestaetigt} pflicht
        fehler={gezeigt ? belegFehler : undefined} vorlage={adresse('kasse/eigenbeleg')} />
      <fieldset class="feld"><legend>{D.erstattung}<span class="pflicht"> *</span></legend>
        <div class="optionen">
          {/** @type {const} */ (['ueberweisung', 'bar']).map(w => (
            <label class={f.erstattung === w ? 'option an' : 'option'} key={w}><input type="radio" name="auslage-erstattung" checked={f.erstattung === w}
              onChange={() => setze({ erstattung: w })} />{D.erstattungen[w]}</label>))}
        </div>
      </fieldset>
      {f.erstattung === 'ueberweisung' && <div class="grid2">
        <Feld id="auslage-iban" label={D.iban} hilfe={D.ibanHilfe} fehler={fehlerText('iban')}>
          <input id="auslage-iban" autoComplete="off" value={f.iban} onInput={e => setze({ iban: e.currentTarget.value })} /></Feld>
        <Feld id="auslage-inhaber" label={D.kontoinhaber} fehler={fehlerText('kontoinhaber')}>
          <input id="auslage-inhaber" maxLength={70} value={f.kontoinhaber} onInput={e => setze({ kontoinhaber: e.currentTarget.value })} /></Feld>
      </div>}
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

/**
 * Auswahl der Ausgabe-Kategorien nach Bereich.
 * @param {{ id: string, wert: string, kategorien: Daten['kategorien'], leer?: string, setze: (v: string) => void }} props
 */
function Kategorien({ id, wert, kategorien, leer, setze }) {
  const passend = kategorien.filter(k => kategoriePasst(/** @type {any} */ (k), false));
  return (
    <select id={id} value={wert} onChange={e => setze(e.currentTarget.value)}>
      <option value="">{leer ?? K.dialog.kategorieWaehlen}</option>
      {BEREICHE.map(b => {
        const l = passend.filter(k => k.bereich === b);
        return l.length > 0 && <optgroup label={K.bereicheTitel[b]} key={b}>{l.map(k => <option value={k.id} key={k.id}>{k.name}</option>)}</optgroup>;
      })}
    </select>
  );
}

/** Kasse → Auslage ansehen, freigeben, ablehnen, zurückziehen, erstatten (Mockup K4, S3, S4) @param {{ id: string }} props */
export function AuslageSeite({ id }) {
  const [d, laden] = useAuslagen();
  const [dialog, setDialog] = useState(/** @type {'ablehnen' | 'erstatten' | null} */ (null));
  const [meldung, setMeldung] = useState(/** @type {{ ok: boolean, text: string } | null} */ (null));
  const [sendet, setSendet] = useState(false);
  const D = A.detail;
  const pfad = (/** @type {string} */ t) => <div class="pfad"><a href={adresse('kasse')}>{K.titel}</a> › <a href={adresse('kasse/auslagen')}>{K.reiter.auslagen}</a>{t && ` › ${t}`}</div>;
  if (d === 'laedt') return <>{pfad('')}<p class="leise" role="status">{A.laedt}</p></>;
  if (d === null) return <>{pfad('')}<div class="meldung fehler" role="alert"><Icon name="warnung" /><span>{K.ladeFehler}</span></div></>;
  const a = d.auslagen.find(x => x.id === id);
  if (!a) return <>{pfad('')}<p>{D.unbekannt}</p></>;
  const { id: mein, vorstand } = ich();
  const s = stand(a);
  const name = fuerName(a, d.namen);
  const kat = d.kategorien.find(k => k.id === a.kategorie_id);
  const hindernis = s === 'offen' ? entscheidenHindernis(a, mein) : null;
  /** @param {Promise<true | { fehler: string }>} p @param {string} text */
  const ausfuehren = async (p, text) => {
    setSendet(true);
    const e = await p;
    setSendet(false);
    setMeldung(e === true ? { ok: true, text } : { ok: false, text: /** @type {Record<string, string>} */ (A.fehler)[e.fehler] ?? A.fehler.fehler });
    laden();
  };
  const client = supabase();
  const nameVon = (/** @type {string | null} */ x) => (x ? d.namen.get(x) ?? '' : '');
  return (
    <>
      {pfad(a.zweck)}
      <div class="seitentitel">
        <h1>{D.titel(a.zweck)}</h1>
        <div class="knoepfe-leiste">
          {client && darfZurueckziehen(a, mein) && <button type="button" class="knopf sekundaer" disabled={sendet}
            onClick={() => ausfuehren(zurueckziehen(client, a.id), D.zurueckgezogenOk)}>{D.zurueckziehen}</button>}
          {client && darfEntscheiden(a, mein, vorstand) && <>
            <button type="button" class="knopf sekundaer" onClick={() => setDialog('ablehnen')}>{D.ablehnen}</button>
            <button type="button" class="knopf primaer" disabled={sendet} onClick={() => ausfuehren(freigeben(client, a.id), D.freigegebenOk)}><Icon name="ok" />{D.freigeben}</button>
          </>}
          {darfBuchen(rolle.value) && erstattbar(a) && <button type="button" class="knopf primaer" onClick={() => setDialog('erstatten')}>{A.erstatten}</button>}
        </div>
      </div>
      <Meldung m={meldung} />
      <div class="grid2">
        <section class="box" aria-labelledby="auslage-antrag">
          <h2 id="auslage-antrag">{D.antrag}</h2>
          <dl>
            <dt>{D.fuer}</dt><dd>{name}<span class="unterzeile">{D.eingereicht(datumKurz(a.eingereicht_am.slice(0, 10)), nameVon(a.eingereicht_von_mitglied))}</span></dd>
            <dt>{D.ausgabe}</dt><dd>{D.ausgabeText(datumKurz(a.ausgabe_am), a.bezahlt_bei)}</dd>
            <dt>{D.betrag}</dt><dd><b>{euro(a.betrag)}</b></dd>
            <dt>{D.wofuer}</dt><dd>{a.zweck}</dd>
            {kat && <><dt>{D.kategorie}</dt><dd>{kat.name}<span class="unterzeile">{K.bereiche[/** @type {import('../regeln/kasse.js').Bereich} */ (kat.bereich)]} ({D.vorschlag})</span></dd></>}
            <dt>{D.erstattung}</dt><dd>{a.erstattung === 'ueberweisung' ? D.ueberweisungAn(name, a.iban_kurz ?? '') : D.bar}</dd>
            <dt>{D.beleg}</dt><dd>{s === 'abgelehnt' || s === 'zurueckgezogen'
              ? <span class="leise">–</span>
              : <div class="belege-liste"><BelegDatei b={{ pfad: a.beleg_pfad, typ: a.beleg_pfad.endsWith('.pdf') ? 'application/pdf' : 'image/jpeg' }} name={`auslage-${a.ausgabe_am}`} nr={1} /></div>}</dd>
          </dl>
        </section>
        <section class="box" aria-labelledby="auslage-ablauf">
          <h2 id="auslage-ablauf">{D.ablauf}</h2>
          <ol class="schritte">
            <li class="fertig"><span class="nr">1</span><span><b>{D.schritte.eingereicht}</b><small>{D.eingereicht(datumKurz(a.eingereicht_am.slice(0, 10)), nameVon(a.eingereicht_von_mitglied))}</small></span></li>
            <li class={s === 'offen' ? 'jetzt' : 'fertig'}><span class="nr">2</span><span><b>{D.schritte.freigabe}</b><small>{
              a.freigegeben_am ? D.schritte.freigegeben(datumKurz(a.freigegeben_am.slice(0, 10)), nameVon(a.freigegeben_von))
                : a.abgelehnt_am ? D.schritte.abgelehnt(datumKurz(a.abgelehnt_am.slice(0, 10)), nameVon(a.abgelehnt_von), a.ablehnung_grund ?? '')
                  : a.zurueckgezogen_am ? D.schritte.zurueckgezogen(datumKurz(a.zurueckgezogen_am.slice(0, 10)))
                    : hindernis ? A.hindernis[hindernis] : D.schritte.freigabeOffen}</small></span></li>
            <li class={s === 'erstattet' ? 'fertig' : s === 'freigegeben' ? 'jetzt' : undefined}><span class="nr">3</span><span><b>{D.schritte.erstattung}</b><small>{
              a.erstattet_am ? D.schritte.erstattet(datumKurz(a.erstattet_am.slice(0, 10))) : D.schritte.erstattungOffen}</small>
              {a.buchung_id && <a href={adresse(`kasse/buchung/${a.buchung_id}`)}>{D.schritte.buchung}</a>}</span></li>
          </ol>
          <p class="hinweis-klein">{D.pruefHinweis}</p>
        </section>
      </div>
      {dialog === 'ablehnen' && <AblehnenDialog a={a} fertig={e => { setDialog(null); if (e) { setMeldung(e === true ? { ok: true, text: D.abgelehntOk } : { ok: false, text: D.dateiRest }); laden(); } }} />}
      {dialog === 'erstatten' && <ErstattenDialog a={a} d={d} name={name} fertig={b => { setDialog(null); if (b) gehe(adresse(`kasse/buchung/${b}`)); }} />}
    </>
  );
}

/** Ablehnen mit Grund @param {{ a: Auslage, fertig: (e: true | 'datei' | null) => void }} props */
function AblehnenDialog({ a, fertig }) {
  const D = A.ablehnen;
  const [grund, setGrund] = useState('');
  const [fehler, setFehler] = useState(/** @type {string | null} */ (null));
  const [sendet, setSendet] = useState(false);
  const ok = grund.trim().length > 0 && grund.trim().length <= 200;
  return (
    <Dialog titel={D.titel} id="ablehnen-titel" knopf={D.knopf} fehler={fehler} sendet={sendet} gesperrt={!ok} fertig={() => fertig(null)}
      absenden={async () => {
        const client = supabase();
        if (!client || !ok) return;
        setSendet(true);
        const e = await ablehnen(client, a.id, grund);
        setSendet(false);
        if (e === true) fertig(true); else if (e.fehler === 'datei') fertig('datei'); else setFehler(A.fehler[e.fehler]);
      }}>
      <div class="zeile"><span>{A.ablehnen.titel}</span><span><b>{euro(a.betrag)}</b> · {a.zweck}</span></div>
      <DFeld id="ablehnen-grund" label={D.grund} pflicht hilfe={D.grundHilfe}>
        <textarea id="ablehnen-grund" maxLength={200} aria-describedby="ablehnen-grund-hilfe" value={grund} onInput={e => setGrund(e.currentTarget.value)} />
      </DFeld>
    </Dialog>
  );
}

/** Erstatten (Kassenwart): Konto, Datum, Kategorie; bucht die Ausgabe mit dem Beleg @param {{ a: Auslage, d: Daten, name: string, fertig: (buchung: string | null) => void }} props */
function ErstattenDialog({ a, d, name, fertig }) {
  const D = A.erstattenDialog;
  const h = heute();
  const [konto, setKonto] = useState(d.konten.find(k => k.art === (a.erstattung === 'bar' ? 'bar' : 'giro'))?.id ?? '');
  const [datum, setDatum] = useState(h);
  const [kategorie, setKategorie] = useState(a.kategorie_id ?? '');
  const [iban, setIban] = useState(/** @type {{ iban: string, kontoinhaber: string } | null | 'laedt'} */ ('laedt'));
  const [fehler, setFehler] = useState(/** @type {string | null} */ (null));
  const [sendet, setSendet] = useState(false);
  useEffect(() => {
    const client = supabase();
    if (client && a.erstattung === 'ueberweisung') ladeKonto(client, a.id).then(setIban);
  }, [a.id, a.erstattung]);
  const ok = !!konto && !!kategorie && /^\d{4}-\d{2}-\d{2}$/.test(datum) && datum <= h;
  const kontoName = d.konten.find(k => k.id === konto)?.bezeichnung ?? '';
  return (
    <Dialog titel={D.titel} id="erstatten-titel" knopf={D.knopf} fehler={fehler} sendet={sendet} gesperrt={!ok} fertig={() => fertig(null)}
      absenden={async () => {
        const client = supabase();
        if (!client || !ok) return;
        setSendet(true);
        const e = await erstatten(client, a.id, { konto, datum, kategorie });
        setSendet(false);
        if ('fehler' in e) setFehler(A.fehler[e.fehler]); else fertig(e.wert);
      }}>
      <div class="zeile"><span>{D.auslage}</span><span>{D.auslageText(euro(a.betrag), name, a.zweck, datumKurz((a.freigegeben_am ?? '').slice(0, 10)))}</span></div>
      {a.erstattung === 'ueberweisung' && iban !== 'laedt' && (iban
        ? <div class="zeile"><span>{D.ueberweisungAn}</span><span><b>{iban.kontoinhaber}</b> · <span class="iban">{iban.iban.replace(/(.{4})/g, '$1 ').trim()}</span></span></div>
        : <p class="kasten-warnung klein-text"><Icon name="warnung" /><span>{D.kontoFehlt}</span></p>)}
      <div class="grid2">
        <DFeld id="erstatten-konto" label={D.konto} pflicht>
          <select id="erstatten-konto" value={konto} onChange={e => setKonto(e.currentTarget.value)}>{d.konten.map(k => <option value={k.id} key={k.id}>{k.bezeichnung}</option>)}</select>
        </DFeld>
        <DFeld id="erstatten-datum" label={D.datum} pflicht hilfe={D.datumHilfe}>
          <input id="erstatten-datum" type="date" max={h} aria-describedby="erstatten-datum-hilfe" value={datum} onInput={e => setDatum(e.currentTarget.value)} />
        </DFeld>
      </div>
      <DFeld id="erstatten-kategorie" label={D.kategorie} pflicht>
        <Kategorien id="erstatten-kategorie" wert={kategorie} kategorien={d.kategorien} setze={setKategorie} />
      </DFeld>
      {ok && <p class="vorschau klein-text">{D.danach(euro(a.betrag), kontoName, gegenpartei(name))}</p>}
    </Dialog>
  );
}
