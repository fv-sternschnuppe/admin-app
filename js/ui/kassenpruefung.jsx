/*
 * Kassenprüfung (K7b, Mockup K7, ADR 0023): Kasse → Kassenprüfung mit Fortschritt, Prüfpunkten, Stichprobe „Ausgaben ab“
 * und Prüfstand je Buchung; Prüfvermerk an der Buchung (geprüft oder Rückfrage, Kassenprüfer), Antwort (Kassenwart);
 * Prüfung abschließen mit Ergebnis und Empfehlung; Prüfbericht als Druckansicht; Hinweis auf offene Rückfragen bei den
 * Buchungen; mobil Rückfragen beantworten. Regeln aus js/regeln/kassenpruefung.js; die Datenbank prüft dasselbe und die
 * Rechte.
 * Satzung: § 7 Abs. 1 d, § 9 Abs. 1
 */
import { useEffect, useState } from 'preact/hooks';
import { centAus, euro } from '../daten/beitraege.js';
import { ladeJahresrechnung } from '../daten/jahresabschluss.js';
import { abschliessen, beantworten, ladePruefung, ladeVermerke, pruefeText, punktSetzen, vermerken } from '../daten/kassenpruefung.js';
import { ladeKasse } from '../daten/kasse.js';
import { ladeNamen } from '../daten/mitglieder.js';
import { darfBuchen, darfPruefen } from '../daten/rolle.js';
import { supabase } from '../daten/supabase.js';
import { rechnungSummen } from '../regeln/jahresabschluss.js';
import { abdeckung, abschlussHindernis, jeBuchung, offenePunkte, PUNKTE, stand, vermerkHindernis, zaehle } from '../regeln/kassenpruefung.js';
import { storniert } from '../regeln/kasse.js';
import { adresse } from '../route.js';
import { Texte } from '../texte.js';
import { datumIso, datumKurz } from '../zeit.js';
import { rolle, vereinStatus } from './core.js';
import { Dialog, DFeld } from './dialog.jsx';
import { Icon } from './icons.jsx';
import { useAbschluesse } from './jahresabschluss.jsx';
import { Meldung, Reiter } from './kasse.jsx';

const K = Texte.kasse;
const P = K.pruefung;
/** @typedef {import('../regeln/kassenpruefung.js').Vermerk} Vermerk */
/** @typedef {import('../regeln/kassenpruefung.js').Stand} Stand */
/** @typedef {import('../daten/kasse.js').Buchung} Buchung */

/** Betrag mit Vorzeichen @param {number} cent */
const mitVorzeichen = cent => `${cent < 0 ? '−' : '+'} ${euro(Math.abs(cent))}`;
/** Datum eines Zeitpunkts @param {string} t */
const tag = t => datumKurz(datumIso(new Date(t)));
const ich = () => (rolle.value?.art === 'vorstand' ? rolle.value.mitgliedId : undefined) ?? null;

/** Prüfstand als Marke (Text und Symbol, nicht nur Farbe) @param {{ s: Stand }} props */
function StandMarke({ s }) {
  if (s === 'ungeprueft') return <span class="leise">{P.stand.ungeprueft}</span>;
  const art = { geprueft: ['ok', 'ok'], rueckfrage: ['warn', 'warnung'], beantwortet: ['info', 'post'] }[s];
  return <span class={`marke ${art[0]}`}><Icon name={art[1]} />{P.stand[s]}</span>;
}

/**
 * Daten eines Jahres: Kasse, Prüfung, Vermerke, Jahresrechnung, Namen.
 * @param {number | null} jahr
 */
function usePruefung(jahr) {
  const [d, setD] = useState(/** @type {any} */ ('laedt'));
  const laden = () => {
    const client = supabase();
    if (!client || jahr === null) { setD(jahr === null ? 'laedt' : null); return; }
    Promise.all([ladeKasse(client, jahr), ladePruefung(client, jahr), ladeJahresrechnung(client, jahr)]).then(async ([kasse, p, rechnung]) => {
      if (!kasse || !p || !rechnung) { setD(null); return; }
      const ids = [...new Set([p.pruefung?.begonnen_von_mitglied, p.pruefung?.abgeschlossen_von_mitglied, ...p.vermerke.map(v => v.erstellt_von_mitglied)].filter(x => !!x))];
      setD({ kasse, ...p, rechnung, namen: await ladeNamen(client, /** @type {string[]} */ (ids)) });
    });
  };
  useEffect(laden, [jahr]);
  return /** @type {const} */ ([/** @type {null | 'laedt' | { kasse: NonNullable<Awaited<ReturnType<typeof ladeKasse>>>, pruefung: import('../daten/kassenpruefung.js').Pruefung | undefined, vermerke: Vermerk[], rechnung: import('../regeln/jahresabschluss.js').Rechnung, namen: Map<string, string> }} */ (d), laden]);
}

/** Kasse → Kassenprüfung (Mockup K7, S1, S4, S5, S6) */
export function KassenpruefungSeite() {
  const [a] = useAbschluesse();
  const abgeschlossen = a?.abgeschlossen ?? [];
  const [wahl, setWahl] = useState(/** @type {number | null} */ (null));
  const jahr = wahl ?? (abgeschlossen.length ? Math.max(...abgeschlossen) : null);
  const [d, laden] = usePruefung(jahr);
  const [ab, setAb] = useState('100,00');
  const [filter, setFilter] = useState(/** @type {'alle' | 'ungeprueft' | 'geprueft' | 'rueckfrage' | 'ausgaben'} */ ('alle'));
  const [dialog, setDialog] = useState(/** @type {null | 'abschluss' | { antwort: Vermerk, nummer: string }} */ (null));
  const [meldung, setMeldung] = useState(/** @type {{ ok: boolean, text: string } | null} */ (null));
  const pruefer = darfPruefen(rolle.value);
  const kassenwart = darfBuchen(rolle.value);
  const kopfOhne = <><div class="seitentitel"><h1>{K.titel}</h1></div><Reiter aktiv="pruefung" /></>;
  if (a && abgeschlossen.length === 0) return <>{kopfOhne}<p class="leise">{P.keinJahr}</p></>;
  if (d === 'laedt' || jahr === null) return <>{kopfOhne}<p class="leise" role="status">{P.laedt}</p></>;
  if (d === null) return <>{kopfOhne}<div class="meldung fehler" role="alert"><Icon name="warnung" /><span>{P.ladeFehler}</span></div></>;
  const p = d.pruefung;
  const zu = !!p?.abgeschlossen_am;
  const vermerke = jeBuchung(d.vermerke);
  const buchungen = d.kasse.buchungen.filter((/** @type {Buchung} */ b) => b.art !== 'storno');
  const alle = [...d.kasse.buchungen, ...d.kasse.spaetereStornos];
  const stornoIds = new Set(buchungen.filter((/** @type {Buchung} */ b) => storniert(b, alle)).map((/** @type {Buchung} */ b) => b.id));
  const z = zaehle(buchungen.map((/** @type {Buchung} */ b) => b.id), vermerke);
  const abCent = centAus(ab) ?? 0;
  const abd = abdeckung(buchungen, vermerke, abCent, stornoIds);
  const offen = offenePunkte(p);
  const katName = new Map(d.kasse.kategorien.map(k => [k.id, k.name]));
  const zeilen = buchungen.filter((/** @type {Buchung} */ b) => {
    const s = stand(vermerke.get(b.id));
    if (filter === 'ausgaben') return b.art === 'ausgabe' && -b.betrag >= abCent && !stornoIds.has(b.id);
    if (filter === 'rueckfrage') return s === 'rueckfrage' || s === 'beantwortet';
    return filter === 'alle' || s === filter;
  });
  const fragen = buchungen.filter((/** @type {Buchung} */ b) => ['rueckfrage', 'beantwortet'].includes(stand(vermerke.get(b.id))));
  const name = (/** @type {string | null | undefined} */ id) => (id && d.namen.get(id)) || '–';
  const status = zu ? P.abgeschlossen(tag(/** @type {string} */ (p?.abgeschlossen_am))) : p ? P.laeuft(tag(p.begonnen_am), name(p.begonnen_von_mitglied)) : P.nichtBegonnen;
  /** @param {string} id @param {'geprueft'} art */
  const setze = async (id, art) => {
    const client = supabase();
    if (!client) return;
    const e = await vermerken(client, id, art);
    setMeldung(e === true ? { ok: true, text: P.gespeichert } : { ok: false, text: P.fehler[e.fehler] });
    if (e === true) laden();
  };
  /** @param {typeof PUNKTE[number]} punkt @param {boolean} an */
  const punkt = async (punkt, an) => {
    const client = supabase();
    if (!client) return;
    const e = await punktSetzen(client, jahr, punkt, an);
    if (e === true) laden(); else setMeldung({ ok: false, text: P.fehler[e.fehler] });
  };
  /** @param {Buchung} b */
  const aktion = b => {
    const s = stand(vermerke.get(b.id));
    if (pruefer && s !== 'geprueft' && s !== 'rueckfrage' && vermerkHindernis(b, { ich: ich(), abgeschlossen, pruefung: p }) === null) {
      return <button type="button" class="knopf klein sekundaer" onClick={() => setze(b.id, 'geprueft')}>{P.gepruefKnopf}</button>;
    }
    const letzter = vermerke.get(b.id)?.at(-1);
    if (kassenwart && s === 'rueckfrage' && letzter && !zu) {
      return <button type="button" class="knopf klein primaer" onClick={() => setDialog({ antwort: letzter, nummer: b.nummer })}>{P.antwortenKnopf}</button>;
    }
    return null;
  };
  return (
    <>
      <div class="seitentitel nicht-drucken">
        <h1>{K.titel}</h1>
        <div class="knoepfe-leiste">
          <button type="button" class="knopf sekundaer nur-breit" onClick={() => window.print()}><Icon name="drucken" />{P.bericht}</button>
          {pruefer && !zu && <button type="button" class="knopf primaer nur-breit" onClick={() => setDialog('abschluss')}><Icon name="schloss" />{P.abschliessen}</button>}
        </div>
      </div>
      <div class="nicht-drucken"><Reiter aktiv="pruefung" /></div>
      <div class="nicht-drucken"><Meldung m={meldung} /></div>
      <div class="werkzeugleiste jahr-werkzeug nicht-drucken">
        <div class="feld"><label for="pruefung-jahr">{P.jahrWahl}</label>
          <select id="pruefung-jahr" value={jahr} onChange={e => { setMeldung(null); setWahl(Number(e.currentTarget.value)); }}>
            {[...abgeschlossen].sort((x, y) => y - x).map(j => {
              const x = a?.abschluesse.find(z2 => z2.jahr === j && !z2.wiedergeoeffnet_am);
              return <option value={j} key={j}>{P.jahrOption(j, x ? tag(x.abgeschlossen_am) : '')}</option>;
            })}</select></div>
        <span class={zu ? 'status ok jahr-stand' : 'status warten jahr-stand'}><Icon name={zu ? 'schloss' : 'uhr'} />{status}</span>
      </div>
      <div class="kacheln nur-breit nicht-drucken">
        <div class="kachel"><span class="bez">{P.kacheln.geprueft}</span><span class="wert">{P.kacheln.gepruefVon(z.geprueft, buchungen.length)}</span>
          <span class="bez">{P.kacheln.abdeckung(euro(abCent), abd.geprueft, abd.ausgaben)}</span></div>
        <div class="kachel"><span class="bez">{P.kacheln.rueckfragen}</span><span class="wert">{z.rueckfrage + z.beantwortet}</span>
          <span class="bez">{P.kacheln.rueckfragenText(z.rueckfrage, z.beantwortet)}</span></div>
        <div class="kachel"><span class="bez">{P.kacheln.punkte}</span><span class="wert">{P.kacheln.punkteWert(4 - offen.length)}</span></div>
      </div>
      <div class="grid2 nur-breit nicht-drucken pruefung-boxen">
        <section class="box" aria-labelledby="pruefpunkte"><h2 id="pruefpunkte">{P.punkteTitel}</h2>
          <ul class="punkte">
            {PUNKTE.map(x => {
              const am = p?.[`punkt_${x}`] ?? null;
              return <li key={x}><label class="punkt-wahl"><input type="checkbox" checked={!!am} disabled={!pruefer || zu} onChange={e => punkt(x, e.currentTarget.checked)} />
                <span>{P.punkte[x]}</span></label><span class="leise klein-text">{am ? tag(am) : ''}</span></li>;
            })}
          </ul>
        </section>
        <section class="box" aria-labelledby="stichprobe"><h2 id="stichprobe">{P.stichprobe}</h2>
          <div class="feld"><label for="pruefung-ab">{P.ausgabenAb}</label>
            <input id="pruefung-ab" inputMode="decimal" class="kurz" value={ab} aria-describedby="pruefung-ab-hilfe" onInput={e => setAb(e.currentTarget.value)} />
            <span class="hilfe" id="pruefung-ab-hilfe">{P.stichprobeHilfe}</span></div>
          <div class="feld"><label for="pruefung-filter">{P.anzeigen}</label>
            <select id="pruefung-filter" value={filter} onChange={e => setFilter(/** @type {typeof filter} */ (e.currentTarget.value))}>
              {Object.entries(P.filter).map(([k, t]) => <option value={k} key={k}>{t}</option>)}</select></div>
        </section>
      </div>
      {zeilen.length === 0 ? <p class="leise nur-breit nicht-drucken">{P.keine}</p>
        : <table class="tabelle nur-breit-tabelle pruefung nicht-drucken">
          <thead><tr>{Object.entries(P.spalten).map(([k, t]) => <th scope="col" key={k} class={k === 'betrag' ? 'betrag' : undefined}>{k === 'aktion' ? <span class="unsichtbar">{t}</span> : t}</th>)}</tr></thead>
          <tbody>
            {zeilen.map((/** @type {Buchung} */ b) => (
              <tr key={b.id} class={stornoIds.has(b.id) ? 'storniert' : undefined}>
                <td class="nr"><a href={adresse(`kasse/buchung/${b.id}`)}>{b.nummer}</a></td>
                <td>{datumKurz(b.datum)}</td>
                <td><b>{b.gegenpartei ?? K.umbuchungText}</b><small>{b.text}</small></td>
                <td>{b.kategorie_id ? katName.get(b.kategorie_id) : <span class="leise">–</span>}</td>
                <td class={b.betrag < 0 ? 'betrag minus' : 'betrag plus'}>{mitVorzeichen(b.betrag)}</td>
                <td><StandMarke s={stand(vermerke.get(b.id))} /></td>
                <td>{aktion(b)}</td>
              </tr>
            ))}
          </tbody>
        </table>}
      <section class="nur-schmal nicht-drucken" aria-labelledby="mobil-fragen">
        <h2 id="mobil-fragen">{P.mobilTitel}</h2>
        {fragen.length === 0 ? <p class="leise">{P.mobilKeine}</p> : <ul class="karten nur-schmal-karten">
          {fragen.map((/** @type {Buchung} */ b) => {
            const liste = vermerke.get(b.id) ?? [];
            const frage = [...liste].reverse().find(v => v.art === 'rueckfrage');
            const letzter = liste.at(-1);
            return (
              <li class="mkarte" key={b.id}>
                <span class="oben"><a class="name" href={adresse(`kasse/buchung/${b.id}`)}>{b.nummer} · {mitVorzeichen(b.betrag)}</a><StandMarke s={stand(liste)} /></span>
                <span class="unter">{frage?.text}</span>
                <span class="unter">{frage ? P.von(name(frage.erstellt_von_mitglied), tag(frage.erstellt_am)) : ''}</span>
                {letzter?.art === 'antwort' && <span class="unter">{P.antwortKurz(letzter.text ?? '')}</span>}
                {kassenwart && letzter?.art === 'rueckfrage' && !zu &&
                  <button type="button" class="knopf primaer klein" onClick={() => setDialog({ antwort: letzter, nummer: b.nummer })}>{P.antwortenKnopf}</button>}
              </li>
            );
          })}
        </ul>}
        <p class="leise klein-text">{P.mobilHinweis}</p>
      </section>
      <Bericht jahr={jahr} d={d} vermerke={vermerke} buchungen={buchungen} abd={abd} abCent={abCent} gepruefte={z.geprueft} />
      {dialog === 'abschluss' && <AbschlussDialog jahr={jahr} offen={z.rueckfrage} punkteOffen={offen} geprueft={z.geprueft} anzahl={buchungen.length}
        antrag={!!a?.abschluesse.find(x => x.jahr === jahr && !x.wiedergeoeffnet_am && x.oeffnen_beantragt_am)}
        fertig={ok => { setDialog(null); if (ok) { setMeldung({ ok: true, text: P.dialog.fertig }); laden(); } }} />}
      {dialog && dialog !== 'abschluss' && <AntwortDialog frage={dialog.antwort} nummer={dialog.nummer}
        fertig={ok => { setDialog(null); if (ok) { setMeldung({ ok: true, text: P.beantwortet }); laden(); } }} />}
    </>
  );
}

/**
 * Prüfbericht für die Mitgliederversammlung (Mockup K7, S5) – nur im Druck.
 * @param {{ jahr: number, d: any, vermerke: Map<string, Vermerk[]>, buchungen: Buchung[], abd: { ausgaben: number, geprueft: number }, abCent: number, gepruefte: number }} props
 */
function Bericht({ jahr, d, vermerke, buchungen, abd, abCent, gepruefte }) {
  const B = P.druck;
  const p = /** @type {import('../daten/kassenpruefung.js').Pruefung | undefined} */ (d.pruefung);
  const s = rechnungSummen(d.rechnung);
  const name = (/** @type {string | null | undefined} */ id) => (id && d.namen.get(id)) || '–';
  const fragen = buchungen.flatMap(b => (vermerke.get(b.id) ?? []).filter(v => v.art === 'rueckfrage').map(v => ({
    nr: b.nummer, frage: v.text ?? '', antwort: (vermerke.get(b.id) ?? []).find(x => x.antwort_auf === v.id)?.text ?? '',
  })));
  const verein = vereinStatus.value.zustand === 'verbunden' ? vereinStatus.value.verein.name : Texte.verein;
  return (
    <div class="nur-drucken pruefbericht">
      <div class="druck-kopf"><p class="druck-verein">{verein}</p><h1>{B.titel(jahr)}</h1>
        <p class="klein-text">{B.unterzeile(name(p?.begonnen_von_mitglied), B.zeitraum(p ? tag(p.begonnen_am) : '–', p?.abgeschlossen_am ? tag(p.abgeschlossen_am) : '…'))}</p>
        {!p?.abgeschlossen_am && <p class="klein-text"><b>{B.entwurf}</b></p>}</div>
      <h2>{B.umfang}</h2>
      <ul>
        <li>{B.rechnung(jahr, euro(s.gesamt.einnahmen), euro(s.gesamt.ausgaben), mitVorzeichen(s.gesamt.ergebnis))}</li>
        <li>{B.stichprobe(gepruefte, buchungen.length, euro(abCent), abd.geprueft, abd.ausgaben)}</li>
        {PUNKTE.filter(x => p?.[`punkt_${x}`]).map(x => <li key={x}>{P.punkte[x]}</li>)}
      </ul>
      <h2>{B.bestaende}{jahr}</h2>
      <table class="tabelle jr"><thead><tr><th>{B.spalten.konto}</th><th class="betrag">{B.spalten.kasse}</th><th class="betrag">{B.spalten.nachweis}</th></tr></thead>
        <tbody>{d.rechnung.konten.map((/** @type {any} */ k) => <tr key={k.id}><td>{k.bezeichnung}</td><td class="betrag">{euro(k.ende)}</td><td class="betrag">{B.nachweis(euro(k.ende))}</td></tr>)}</tbody></table>
      <h2>{B.feststellungen}</h2>
      {fragen.length === 0 && !p?.feststellungen ? <p>{B.keineFeststellungen}</p> : <ul>
        {fragen.map((f, i) => <li key={i}>{B.frage(f.nr, f.frage, f.antwort)}</li>)}
        {p?.feststellungen && <li class="feststellungen-text">{p.feststellungen}</li>}
      </ul>}
      <h2>{B.ergebnis}</h2>
      {p?.ergebnis ? <div class="ergebnis-kasten"><p>{B.ergebnisse[p.ergebnis]}</p><p><b>{p.entlastung_empfohlen ? B.entlastung : B.keineEntlastung}</b></p></div> : <p>{B.entwurf}</p>}
      <div class="unterschriften"><span>{B.ort}</span><span>{B.pruefer(name(p?.abgeschlossen_von_mitglied ?? p?.begonnen_von_mitglied))}</span></div>
    </div>
  );
}

/**
 * Prüfung abschließen (Mockup K7, S4).
 * @param {{ jahr: number, offen: number, punkteOffen: string[], geprueft: number, anzahl: number, antrag: boolean, fertig: (ok: boolean) => void }} props
 */
function AbschlussDialog({ jahr, offen, punkteOffen, geprueft, anzahl, antrag, fertig }) {
  const D = P.dialog;
  const [ergebnis, setErgebnis] = useState(/** @type {'' | 'ordnungsgemaess' | 'mit_feststellungen' | 'nicht_ordnungsgemaess'} */ (''));
  const [feststellungen, setFeststellungen] = useState('');
  const [entlastung, setEntlastung] = useState(true);
  const [gezeigt, setGezeigt] = useState(false);
  const [fehler, setFehler] = useState(/** @type {string | null} */ (null));
  const [sendet, setSendet] = useState(false);
  const h = abschlussHindernis({ jahrAbgeschlossen: true, pruefungAbgeschlossen: false, offeneRueckfragen: offen }, { ergebnis, feststellungen, entlastung });
  const sperrt = offen > 0 || antrag;
  /** @param {boolean} gut @param {string} text @param {boolean} [warn] */
  const punkt = (gut, text, warn) => <li class={gut ? undefined : warn ? 'warn' : 'fehler'}><Icon name={gut ? 'ok' : 'warnung'} /><span>{text}</span></li>;
  return (
    <Dialog titel={D.titel(jahr)} id="pruefung-abschluss" knopf={D.knopf} fehler={fehler} sendet={sendet} gesperrt={sperrt} fertig={() => fertig(false)}
      absenden={async () => {
        setGezeigt(true);
        const client = supabase();
        if (!client || h !== null || !ergebnis) return;
        setSendet(true);
        const e = await abschliessen(client, jahr, { ergebnis, feststellungen, entlastung });
        setSendet(false);
        if (e === true) fertig(true); else setFehler(P.fehler[e.fehler]);
      }}>
      <ul class="pruefliste">
        {punkt(true, D.geprueft(geprueft, anzahl))}
        {punkt(offen === 0, offen ? D.offen(offen) : D.keineOffen)}
        {antrag && punkt(false, D.antrag)}
        {punkt(punkteOffen.length === 0, punkteOffen.length ? D.punkteOffen(punkteOffen.map(x => P.punkte[/** @type {keyof typeof P.punkte} */ (x)]).join('; ')) : D.alleePunkte, true)}
      </ul>
      <fieldset class="feld"><legend>{D.ergebnis}<span class="pflicht"> *</span></legend>
        <div class="optionen spalte">
          {/** @type {const} */ (['ordnungsgemaess', 'mit_feststellungen', 'nicht_ordnungsgemaess']).map(x => (
            <label class={ergebnis === x ? 'option an' : 'option'} key={x}><input type="radio" name="pruefung-ergebnis" checked={ergebnis === x} onChange={() => setErgebnis(x)} />{D.ergebnisse[x]}</label>
          ))}
        </div>
        {gezeigt && h === 'ergebnis' && <span class="fehlertext" role="alert"><Icon name="warnung" />{D.fehler.ergebnis}</span>}
      </fieldset>
      <DFeld id="pruefung-feststellungen" label={D.feststellungen} pflicht={ergebnis !== '' && ergebnis !== 'ordnungsgemaess'} hilfe={D.feststellungenHilfe}>
        <textarea id="pruefung-feststellungen" maxLength={2000} aria-describedby="pruefung-feststellungen-hilfe" value={feststellungen} onInput={e => setFeststellungen(e.currentTarget.value)} />
      </DFeld>
      {gezeigt && h === 'feststellungen' && <span class="fehlertext" role="alert"><Icon name="warnung" />{D.fehler.feststellungen}</span>}
      <label class="option"><input type="checkbox" checked={entlastung} onChange={e => setEntlastung(e.currentTarget.checked)} />{D.entlastung}</label>
      <div class="kasten-warnung"><Icon name="schloss" /><span>{D.warnung}</span></div>
    </Dialog>
  );
}

/** Rückfrage beantworten (Kassenwart, Mockup K7, S3) @param {{ frage: Vermerk, nummer: string, fertig: (ok: boolean) => void }} props */
function AntwortDialog({ frage, nummer, fertig }) {
  const [text, setText] = useState('');
  const [fehler, setFehler] = useState(/** @type {string | null} */ (null));
  const [sendet, setSendet] = useState(false);
  const f = pruefeText(text, true);
  return (
    <Dialog titel={P.antwortTitel(nummer)} id="antwort-titel" knopf={P.antwortSenden} fehler={fehler} sendet={sendet} gesperrt={f !== null} fertig={() => fertig(false)}
      absenden={async () => {
        const client = supabase();
        if (!client || f !== null) return;
        setSendet(true);
        const e = await beantworten(client, frage.id, text);
        setSendet(false);
        if (e === true) fertig(true); else setFehler(P.fehler[e.fehler]);
      }}>
      <div class="zeile"><span>{P.rueckfrageText}</span><span>{frage.text}</span></div>
      <DFeld id="antwort-text" label={P.antwort} pflicht hilfe={P.textHilfe}>
        <textarea id="antwort-text" maxLength={500} aria-describedby="antwort-text-hilfe" value={text} onInput={e => setText(e.currentTarget.value)} />
      </DFeld>
      {text.trim() && f && f !== 'fehlt' && <span class="fehlertext" role="alert"><Icon name="warnung" />{P.textFehler[f]}</span>}
    </Dialog>
  );
}

/**
 * Prüfvermerke an der Buchung (Mockup K7, S2): Verlauf; Kassenprüfer setzt „geprüft“ oder Rückfrage, Kassenwart antwortet.
 * @param {{ buchung: Buchung, abgeschlossen: number[] | undefined, meldung: (m: { ok: boolean, text: string }) => void }} props
 */
export function PruefungAnBuchung({ buchung, abgeschlossen, meldung }) {
  const [d, setD] = useState(/** @type {{ vermerke: Vermerk[], auslage: (string | null)[], namen: Map<string, string>, zu: boolean } | null | 'laedt'} */ ('laedt'));
  const [art, setArt] = useState(/** @type {'geprueft' | 'rueckfrage'} */ ('geprueft'));
  const [text, setText] = useState('');
  const [gezeigt, setGezeigt] = useState(false);
  const [antwort, setAntwort] = useState(false);
  const [sendet, setSendet] = useState(false);
  const laden = () => {
    const client = supabase();
    if (!client) { setD(null); return; }
    Promise.all([ladeVermerke(client, buchung.id), client.from('kassenpruefungen').select('abgeschlossen_am').eq('jahr', buchung.jahr).maybeSingle()]).then(async ([x, p]) => {
      if (!x || p.error) { setD(null); return; }
      const namen = await ladeNamen(client, [...new Set(x.vermerke.map(v => v.erstellt_von_mitglied))]);
      setD({ ...x, namen, zu: !!p.data?.abgeschlossen_am });
    });
  };
  useEffect(laden, [buchung.id, buchung.jahr]);
  if (d === 'laedt' || !abgeschlossen) return null;
  if (d === null) return <p class="fehlertext"><Icon name="warnung" />{P.ladeFehler}</p>;
  const pruefer = darfPruefen(rolle.value);
  const kassenwart = darfBuchen(rolle.value);
  const hindernis = vermerkHindernis(buchung, { ich: ich(), abgeschlossen, pruefung: d.zu ? { jahr: buchung.jahr, punkt_bestaende: null, punkt_belege: null, punkt_zweckbindungen: null, punkt_satzungszweck: null, abgeschlossen_am: 'zu' } : undefined, auslage: d.auslage });
  const letzter = d.vermerke.at(-1);
  const f = pruefeText(text, art === 'rueckfrage');
  const sichtbar = d.vermerke.length > 0 || (pruefer && hindernis !== 'offen');
  if (!sichtbar) return null;
  return (
    <section class="box pruefung-buchung" aria-labelledby="pruefung-buchung">
      <h2 id="pruefung-buchung">{P.anBuchung}</h2>
      {d.vermerke.length === 0 ? <p class="leise">{P.keineVermerke}</p> : <div class="verlauf-pv">
        {d.vermerke.map(v => (
          <div class={`eintrag ${v.art}`} key={v.id}><b>{P.arten[v.art]}</b> <span class="leise">· {P.von(d.namen.get(v.erstellt_von_mitglied) ?? '–', tag(v.erstellt_am))}</span>
            {v.text && <><br />{v.text}</>}</div>
        ))}
      </div>}
      {kassenwart && letzter?.art === 'rueckfrage' && !d.zu &&
        <div class="knoepfe-leiste"><button type="button" class="knopf primaer klein" onClick={() => setAntwort(true)}>{P.antwortenKnopf}</button></div>}
      {pruefer && (hindernis ? <p class="hinweis-klein">{P.hindernis[hindernis]}</p> : letzter?.art !== 'rueckfrage' && <form class="vermerk-form" onSubmit={async e => {
        e.preventDefault();
        setGezeigt(true);
        const client = supabase();
        if (!client || f !== null) return;
        setSendet(true);
        const r = await vermerken(client, buchung.id, art, text);
        setSendet(false);
        if (r === true) { setText(''); setGezeigt(false); meldung({ ok: true, text: P.gespeichert }); laden(); } else meldung({ ok: false, text: P.fehler[r.fehler] });
      }}>
        <fieldset class="feld"><legend>{P.vermerk}</legend>
          <div class="optionen">
            {/** @type {const} */ (['geprueft', 'rueckfrage']).map(x => (
              <label class={art === x ? 'option an' : 'option'} key={x}><input type="radio" name="vermerk-art" checked={art === x} onChange={() => setArt(x)} />{P.vermerkArten[x]}</label>
            ))}
          </div>
        </fieldset>
        <DFeld id="vermerk-text" label={art === 'rueckfrage' ? P.rueckfrageText : P.text} pflicht={art === 'rueckfrage'} hilfe={P.textHilfe}>
          <textarea id="vermerk-text" maxLength={500} aria-describedby="vermerk-text-hilfe" value={text} onInput={e => setText(e.currentTarget.value)} />
        </DFeld>
        {gezeigt && f && <span class="fehlertext" role="alert"><Icon name="warnung" />{P.textFehler[f]}</span>}
        <div class="knoepfe-leiste"><button type="submit" class="knopf primaer" disabled={sendet}>{P.speichern}</button></div>
        <p class="hinweis-klein">{P.vermerkHinweis}</p>
      </form>)}
      {antwort && letzter && <AntwortDialog frage={letzter} nummer={buchung.nummer} fertig={ok => { setAntwort(false); if (ok) { meldung({ ok: true, text: P.beantwortet }); laden(); } }} />}
    </section>
  );
}

/**
 * Hinweis für den Kassenwart bei den Buchungen: offene Rückfragen der Kassenprüfung des gewählten Jahres (Mockup K7, S3).
 * @param {{ jahr: number, buchungen: Buchung[] }} props
 */
export function RueckfragenHinweis({ jahr, buchungen }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    const client = supabase();
    if (!client || !darfBuchen(rolle.value)) return;
    ladePruefung(client, jahr).then(p => {
      if (!p) return;
      const m = jeBuchung(p.vermerke);
      setN(buchungen.filter(b => stand(m.get(b.id)) === 'rueckfrage').length);
    });
  }, [jahr, buchungen]);
  if (!n) return null;
  return (
    <div class="kasten-warnung" role="status"><Icon name="warnung" />
      <span><b>{P.offenHinweis(jahr, n)}</b> <a href={adresse('kasse/pruefung')}>{P.zurPruefung}</a></span>
    </div>
  );
}
