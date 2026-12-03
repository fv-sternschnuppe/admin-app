/*
 * Spender und Spenden (S1b, Mockup S1, ADR 0024): Bereich „Spenden“ mit Kacheln, Spendeneingängen ohne Spender
 * (zuordnen oder anonym), Liste je Jahr, Sachspende erfassen, Spender ansehen, anlegen, bearbeiten, löschen; Spenden am
 * Mitglied und an der Buchung. Schreiben nur der Kassenwart (F45); Regeln aus js/regeln/spenden.js, die Datenbank prüft
 * dasselbe und die Rechte.
 * Satzung: § 2 Abs. 2 a, § 5 Abs. 1
 */
import { useEffect, useState } from 'preact/hooks';
import { centAus, euro } from '../daten/beitraege.js';
import { ladeKasse } from '../daten/kasse.js';
import { ladeNamen } from '../daten/mitglieder.js';
import { darfBuchen } from '../daten/rolle.js';
import { supabase } from '../daten/supabase.js';
import {
  geldspende, ladeMitgliederKurz, ladeSpenden, pruefeSachspende, pruefeSpender, sachspende, spendeStornieren, spenderAendern, spenderAnlegen,
  spenderLoeschen,
} from '../daten/spenden.js';
import { geschaeftsjahr, storniert } from '../regeln/kasse.js';
import { anschriftVollstaendig, jahresSummen, jeJahr, offeneEingaenge, offenerTeil, spenderName } from '../regeln/spenden.js';
import { adresse } from '../route.js';
import { Texte } from '../texte.js';
import { datumIso, datumKurz } from '../zeit.js';
import { rolle } from './core.js';
import { aufraeumen, belegeHochladen, BelegWahl, belegWahlFehler } from './belege.jsx';
import { Dialog, DFeld } from './dialog.jsx';
import { Icon } from './icons.jsx';
import { Meldung } from './kasse.jsx';
import { BestaetigungDruck, Bestaetigungen, BestaetigungenAmSpender, Hinweisblatt, useZuwendung } from './zuwendung.jsx';

const S = Texte.spenden;
const heute = () => datumIso(new Date());
/** @typedef {import('../daten/spenden.js').Spender} Spender */
/** @typedef {import('../daten/spenden.js').Spende} Spende */
/** @typedef {NonNullable<Awaited<ReturnType<typeof ladeMitgliederKurz>>>[number]} MitgliedKurz */
/** @typedef {{ spender: Spender[], spenden: Spende[], mitglieder: Map<string, MitgliedKurz>, mitgliederListe: MitgliedKurz[] }} Daten */

/** Spender und Spenden mit den Mitgliedern laden */
export function useSpenden() {
  const [d, setD] = useState(/** @type {Daten | null | 'laedt'} */ ('laedt'));
  const laden = () => {
    const client = supabase();
    if (!client) { setD(null); return; }
    Promise.all([ladeSpenden(client), ladeMitgliederKurz(client)]).then(([x, m]) => {
      if (!x || !m) { setD(null); return; }
      setD({ ...x, mitglieder: new Map(m.map(y => [y.id, y])), mitgliederListe: m });
    });
  };
  useEffect(laden, []);
  return /** @type {const} */ ([d, laden]);
}

/** Name eines Spenders (bzw. „anonym“) @param {Daten} d @param {string | null} id */
export const name = (d, id) => {
  const s = id ? d.spender.find(x => x.id === id) : undefined;
  return s ? spenderName(s, s.mitglied_id ? d.mitglieder.get(s.mitglied_id) : undefined) : S.anonym;
};

/** Reiter des Bereichs @param {{ aktiv: 'spenden' | 'spender' | 'bestaetigungen' }} props */
export function Reiter({ aktiv }) {
  return (
    <nav class="reiter" aria-label={S.titel}>
      <a href={adresse('spenden')} aria-current={aktiv === 'spenden' ? 'page' : undefined}>{S.reiter.spenden}</a>
      <a href={adresse('spenden/spender')} aria-current={aktiv === 'spender' ? 'page' : undefined}>{S.reiter.spender}</a>
      <a href={adresse('spenden/bestaetigungen')} aria-current={aktiv === 'bestaetigungen' ? 'page' : undefined}>{S.reiter.bestaetigungen}</a>
    </nav>
  );
}

/** @param {{ unter?: string }} props */
export function Spenden({ unter }) {
  if (unter === 'spender') return <SpenderListe />;
  if (unter === 'bestaetigungen') return <Bestaetigungen />;
  if (unter === 'hinweisblatt') return <Hinweisblatt />;
  const b = unter?.match(/^bestaetigung\/([^/]+)(\/doppel)?$/);
  if (b) return <BestaetigungDruck key={unter} id={b[1]} doppel={!!b[2]} />;
  const m = unter?.match(/^spender\/([^/]+)$/);
  if (m) return <SpenderSeite key={m[1]} id={m[1]} />;
  return <SpendenSeite />;
}

/** Spenden (Mockup S1, S1 und S6) */
function SpendenSeite() {
  const [d, laden] = useSpenden();
  const [jahr, setJahr] = useState(geschaeftsjahr(heute()));
  const [kasse, setKasse] = useState(/** @type {Awaited<ReturnType<typeof ladeKasse>>} */ (null));
  const [dialog, setDialog] = useState(/** @type {null | 'sach' | { buchung: import('../daten/kasse.js').Buchung, offen: number } | { storno: Spende }} */ (null));
  const [meldung, setMeldung] = useState(/** @type {{ ok: boolean, text: string } | null} */ (null));
  const kassenwart = darfBuchen(rolle.value);
  useEffect(() => { const c = supabase(); if (c) ladeKasse(c, jahr).then(setKasse); }, [jahr, d]);
  const kopf = <>
    <div class="seitentitel"><h1>{S.titel}</h1>
      {kassenwart && d && d !== 'laedt' && <button type="button" class="knopf sekundaer nur-breit" onClick={() => setDialog('sach')}><Icon name="plus" />{S.sachErfassen}</button>}</div>
    <Reiter aktiv="spenden" />
  </>;
  if (d === 'laedt') return <>{kopf}<p class="leise" role="status">{S.laedt}</p></>;
  if (d === null) return <>{kopf}<div class="meldung fehler" role="alert"><Icon name="warnung" /><span>{S.ladeFehler}</span></div></>;
  const summen = jahresSummen(d.spenden, jahr);
  const mitgliederZahl = new Set(d.spenden.filter(s => !s.storniert_am && geschaeftsjahr(s.datum) === jahr && s.spender_id)
    .map(s => d.spender.find(x => x.id === s.spender_id)).filter(x => x?.mitglied_id).map(x => x?.id)).size;
  const katMap = new Map((kasse?.kategorien ?? []).map(k => [k.id, k]));
  const alle = kasse ? [...kasse.buchungen, ...kasse.spaetereStornos] : [];
  const stornoIds = new Set((kasse?.buchungen ?? []).filter(b => storniert(b, alle)).map(b => b.id));
  const eingaenge = kasse ? offeneEingaenge(kasse.buchungen, katMap, d.spenden, stornoIds) : [];
  const zeilen = d.spenden.filter(s => geschaeftsjahr(s.datum) === jahr);
  const nummer = new Map((kasse?.buchungen ?? []).map(b => [b.id, b.nummer]));
  const jetzt = geschaeftsjahr(heute());
  const jahre = Array.from({ length: Math.max(1, jetzt - Math.min(jetzt, ...d.spenden.map(s => geschaeftsjahr(s.datum))) + 1) }, (_, i) => jetzt - i);
  /** @param {import('../daten/kasse.js').Buchung} b */
  const anonym = async b => {
    const client = supabase();
    if (!client) return;
    const e = await geldspende(client, { buchung: b.id, spender: null, betrag: offenerTeil(b, d.spenden), verzicht: false });
    setMeldung('id' in e ? { ok: true, text: S.zuordnen.anonymFertig } : { ok: false, text: S.fehler[e.fehler] });
    if ('id' in e) laden();
  };
  /** @param {Spende} s */
  const herkunft = s => s.art === 'geld'
    ? (s.buchung_id && nummer.get(s.buchung_id) ? S.buchung(/** @type {string} */ (nummer.get(s.buchung_id))) : '–')
    : `${s.gegenstand} · ${s.wertermittlung ? S.wertermittlungKurz[s.wertermittlung] : ''}`;
  const art = (/** @type {Spende} */ s) => <span class={s.art === 'sach' ? 'marke info' : 'marke'}>{S.arten[s.art]}</span>;
  return (
    <>
      {kopf}
      <Meldung m={meldung} />
      <div class="werkzeugleiste jahr-werkzeug">
        <div class="feld"><label for="spenden-jahr">{S.jahr}</label>
          <select id="spenden-jahr" value={jahr} onChange={e => setJahr(Number(e.currentTarget.value))}>{jahre.map(j => <option value={j} key={j}>{j}</option>)}</select></div>
      </div>
      <div class="kacheln konten-kacheln">
        <div class="kachel"><span class="bez">{S.kacheln.geld}</span><span class="wert">{euro(summen.geld)}</span>
          <span class="bez nur-breit">{S.kacheln.geldText(summen.anzahlGeld, euro(summen.anonym))}</span></div>
        <div class="kachel"><span class="bez">{S.kacheln.sach}</span><span class="wert">{euro(summen.sach)}</span>
          <span class="bez nur-breit">{S.kacheln.sachText(summen.anzahlSach)}</span></div>
        <div class="kachel nur-breit"><span class="bez">{S.kacheln.spender}</span><span class="wert">{summen.spender}</span>
          <span class="bez">{S.kacheln.spenderText(mitgliederZahl)}</span></div>
      </div>
      {eingaenge.length > 0 && <section class="box eingaenge nur-breit" aria-labelledby="eingaenge-titel">
        <h2 id="eingaenge-titel"><Icon name="warnung" />{S.eingaenge.titel(eingaenge.length)}</h2>
        {eingaenge.map(b => {
          const offen = offenerTeil(b, d.spenden);
          return (
            <div class="eingang" key={b.id}>
              <span><b>{b.nummer} · {datumKurz(b.datum)} · + {euro(b.betrag)}</b>{offen < b.betrag && <> · {S.eingaenge.offen(euro(offen))}</>}<br />
                <span class="leise">{S.eingaenge.unter(b.gegenpartei ?? '', katMap.get(b.kategorie_id ?? '')?.name ?? '')}</span></span>
              {kassenwart && <span class="knoepfe-leiste">
                <button type="button" class="knopf klein primaer" onClick={() => setDialog({ buchung: b, offen })}>{S.eingaenge.zuordnen}</button>
                <button type="button" class="knopf klein sekundaer" onClick={() => anonym(b)}>{S.eingaenge.anonym}</button>
              </span>}
            </div>
          );
        })}
        <p class="leise klein-text">{S.eingaenge.hinweis}</p>
      </section>}
      {zeilen.length === 0 ? <p class="leise">{S.keine}</p> : <>
        <table class="tabelle nur-breit-tabelle spenden-liste">
          <thead><tr>{Object.entries(S.spalten).map(([k, t]) => <th scope="col" key={k} class={k === 'betrag' ? 'betrag' : undefined}>{k === 'aktion' ? <span class="unsichtbar">{t}</span> : t}</th>)}</tr></thead>
          <tbody>
            {zeilen.map(s => {
              const sp = d.spender.find(x => x.id === s.spender_id);
              return (
                <tr key={s.id} class={s.storniert_am ? 'storniert' : undefined}>
                  <td>{datumKurz(s.datum)}</td>
                  <td>{sp ? <a href={adresse(`spenden/spender/${sp.id}`)}><b>{name(d, s.spender_id)}</b></a> : <span class="leise">{S.anonym}</span>}
                    <small>{sp ? (sp.mitglied_id ? S.mitglied : S.extern) : ''}</small></td>
                  <td>{art(s)}</td>
                  <td class="betrag">{euro(s.betrag)}</td>
                  <td>{herkunft(s)}{s.storniert_am && <> <span class="marke">{S.storniert}</span></>}</td>
                  <td>{kassenwart && !s.storniert_am && <button type="button" class="knopf klein sekundaer" onClick={() => setDialog({ storno: s })}>{S.stornieren}</button>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <ul class="karten nur-schmal-karten">
          {zeilen.filter(s => !s.storniert_am).map(s => (
            <li class="mkarte" key={s.id}><span class="oben"><span class="name">{name(d, s.spender_id)}</span><b>{euro(s.betrag)}</b></span>
              <span class="unter">{datumKurz(s.datum)} · {S.arten[s.art]}{s.art === 'sach' ? ` · ${s.gegenstand}` : ''}</span></li>
          ))}
        </ul>
      </>}
      <p class="leise klein-text nur-breit">{S.hinweis}</p>
      <p class="leise klein-text nur-schmal">{S.mobilHinweis}</p>
      {!kassenwart && <p class="leise klein-text nur-breit">{S.nurLesen}</p>}
      {dialog === 'sach' && <SachDialog d={d} neu={laden} fertig={ok => { setDialog(null); if (ok) { setMeldung({ ok: true, text: S.sach.fertig }); laden(); } }} />}
      {dialog && dialog !== 'sach' && 'buchung' in dialog && <ZuordnenDialog d={d} buchung={dialog.buchung} offen={dialog.offen} kategorie={katMap.get(dialog.buchung.kategorie_id ?? '')?.name ?? ''}
        neu={laden} fertig={ok => { setDialog(null); if (ok) { setMeldung({ ok: true, text: S.zuordnen.fertig }); laden(); } }} />}
      {dialog && dialog !== 'sach' && 'storno' in dialog && <StornoDialog wer={name(d, dialog.storno.spender_id)} spende={dialog.storno}
        fertig={ok => { setDialog(null); if (ok) { setMeldung({ ok: true, text: S.storno.fertig }); laden(); } }} />}
    </>
  );
}

/** Mitglied, das noch nicht Spender ist, in der Auswahl: „m:<id>“ */
const MITGLIED = 'm:';

/**
 * Gewählten Spender auflösen: ein Mitglied ohne Spender-Eintrag wird dabei als Spender angelegt.
 * @param {import('../daten/spenden.js').Abfrage} client @param {string} wert
 * @returns {Promise<{ id: string } | import('../daten/spenden.js').Fehler>}
 */
async function spenderAus(client, wert) {
  if (!wert.startsWith(MITGLIED)) return { id: wert };
  return spenderAnlegen(client, { von: 'mitglied', mitglied: wert.slice(MITGLIED.length), vorname: '', nachname: '', organisation: '', strasse: '', plz: '', ort: '', hinweis: '' });
}

/**
 * Spender wählen mit Suche (bekannte Spender und Mitglieder); „+ neuen Spender anlegen“ öffnet den Spender-Dialog.
 * @param {{ d: Daten, wert: string, setze: (id: string) => void, neu: () => void, id: string }} props
 */
function SpenderWahl({ d, wert, setze, neu, id }) {
  const [suche, setSuche] = useState('');
  const q = suche.trim().toLowerCase();
  const schon = new Set(d.spender.map(s => s.mitglied_id));
  const alle = [
    ...d.spender.map(s => ({ wert: s.id, name: name(d, s.id), mitglied: !!s.mitglied_id, ort: (s.mitglied_id ? d.mitglieder.get(s.mitglied_id) : s)?.ort })),
    ...d.mitgliederListe.filter(m => !schon.has(m.id)).map(m => ({
      wert: MITGLIED + m.id, name: spenderName({ id: '', mitglied_id: m.id, art: null, vorname: null, nachname: null, organisation: null, strasse: null, plz: null, ort: null }, m),
      mitglied: true, ort: m.ort,
    })),
  ].sort((a, b) => a.name.localeCompare(b.name, 'de'));
  const treffer = alle.filter(x => x.wert === wert || (q && x.name.toLowerCase().includes(q)) || (!q && !x.wert.startsWith(MITGLIED))).slice(0, 8);
  return (
    <>
      <input id={id} type="search" aria-describedby={`${id}-hilfe`} placeholder={S.zuordnen.suche} value={suche} onInput={e => setSuche(e.currentTarget.value)} />
      <div class="wahl-liste" role="listbox" aria-label={S.zuordnen.spender}>
        {treffer.length === 0 && <div class="leise">{S.zuordnen.keinTreffer}</div>}
        {treffer.map(x => (
          <button type="button" role="option" aria-selected={wert === x.wert} class={wert === x.wert ? 'an' : undefined} key={x.wert} onClick={() => setze(x.wert)}>
            {x.name} · {x.mitglied ? S.mitglied : S.extern}{x.ort ? ` · ${x.ort}` : ''}
          </button>
        ))}
      </div>
      <button type="button" class="knopf klein sekundaer wahl-neu" onClick={neu}>{S.zuordnen.neu}</button>
      <span class="hilfe" id={`${id}-hilfe`}>{S.zuordnen.sucheHilfe}</span>
    </>
  );
}

/**
 * Spende aus einer Einnahme (Mockup S1, S2).
 * @param {{ d: Daten, buchung: import('../daten/kasse.js').Buchung, offen: number, kategorie: string, neu: () => void, fertig: (ok: boolean) => void }} props
 */
function ZuordnenDialog({ d, buchung, offen, kategorie, neu, fertig }) {
  const Z = S.zuordnen;
  const [spender, setSpender] = useState('');
  const [betrag, setBetrag] = useState(euro(offen).replace(/\s*€/, ''));
  const [verzicht, setVerzicht] = useState(false);
  const [anlegen, setAnlegen] = useState(false);
  const [gezeigt, setGezeigt] = useState(false);
  const [fehler, setFehler] = useState(/** @type {string | null} */ (null));
  const [sendet, setSendet] = useState(false);
  const cent = centAus(betrag.replace(/\./g, ''));
  const betragOk = cent !== null && cent > 0 && cent <= offen;
  if (anlegen) return <SpenderDialog d={d} fertig={id => { setAnlegen(false); if (id) { setSpender(id); neu(); } }} />;
  return (
    <Dialog titel={Z.titel(buchung.nummer)} id="zuordnen-titel" knopf={Z.knopf} fehler={fehler} sendet={sendet} fertig={() => fertig(false)}
      absenden={async () => {
        setGezeigt(true);
        const client = supabase();
        if (!client || !spender || !betragOk || cent === null) return;
        setSendet(true);
        const sp = await spenderAus(client, spender);
        if ('id' in sp && sp.id !== spender) { setSpender(sp.id); neu(); }
        const e = 'id' in sp ? await geldspende(client, { buchung: buchung.id, spender: sp.id, betrag: cent, verzicht }) : sp;
        setSendet(false);
        if ('id' in e) fertig(true); else setFehler(S.fehler[e.fehler]);
      }}>
      <div class="zeile"><span>{Z.einnahme}</span><span>{Z.zeile(`+ ${euro(buchung.betrag)}`, datumKurz(buchung.datum), buchung.gegenpartei ?? '', kategorie)}</span></div>
      <div class="feld"><label for="zuordnen-spender">{Z.spender}<span class="pflicht"> *</span></label>
        <SpenderWahl d={d} wert={spender} setze={setSpender} neu={() => setAnlegen(true)} id="zuordnen-spender" />
        {gezeigt && !spender && <span class="fehlertext" role="alert"><Icon name="warnung" />{Z.fehler.spender}</span>}</div>
      <div class="grid2">
        <DFeld id="zuordnen-betrag" label={Z.betrag} pflicht hilfe={Z.betragHilfe(euro(offen))}>
          <input id="zuordnen-betrag" inputMode="decimal" aria-describedby="zuordnen-betrag-hilfe" value={betrag} onInput={e => setBetrag(e.currentTarget.value)} />
        </DFeld>
        <label class="option punkt-wahl"><input type="checkbox" checked={verzicht} onChange={e => setVerzicht(e.currentTarget.checked)} />{Z.verzicht}</label>
      </div>
      {gezeigt && !betragOk && <span class="fehlertext" role="alert"><Icon name="warnung" />{Z.fehler.betrag}</span>}
      <div class="kasten-info"><Icon name="info" /><span>{Z.zweck}</span></div>
    </Dialog>
  );
}

/** Sachspende erfassen (Mockup S1, S3) @param {{ d: Daten, neu: () => void, fertig: (ok: boolean) => void }} props */
function SachDialog({ d, neu, fertig }) {
  const T = S.sach;
  const [f, setF] = useState(/** @type {import('../daten/spenden.js').SachFormular} */ ({
    spender: '', datum: heute(), gegenstand: '', wert: '', wertermittlung: '', herkunft: 'privat', nachweis: '', verzicht: false,
  }));
  const [liste, setListe] = useState(/** @type {import('./belege.jsx').Gewaehlt[]} */ ([]));
  const [bestaetigt, setBestaetigt] = useState(false);
  const [anlegen, setAnlegen] = useState(false);
  const [gezeigt, setGezeigt] = useState(false);
  const [fehler, setFehler] = useState(/** @type {string | null} */ (null));
  const [sendet, setSendet] = useState(false);
  const p = pruefeSachspende(f, heute());
  const wahl = belegWahlFehler(liste, bestaetigt, false);
  /** @param {Partial<typeof f>} x */
  const setze = x => setF({ ...f, ...x });
  /** @param {keyof typeof p} k */
  const fehlerText = k => gezeigt && p[k] ? /** @type {Record<string, string>} */ (T.fehler[k])[/** @type {string} */ (p[k])] : undefined;
  if (anlegen) return <SpenderDialog d={d} fertig={id => { setAnlegen(false); if (id) { setze({ spender: id }); neu(); } }} />;
  return (
    <Dialog titel={T.titel} id="sach-titel" knopf={T.knopf} fehler={fehler} sendet={sendet} fertig={() => fertig(false)}
      absenden={async () => {
        setGezeigt(true);
        const client = supabase();
        if (!client || Object.keys(p).length > 0 || wahl) return;
        setSendet(true);
        setFehler(null);
        const sp = await spenderAus(client, f.spender);
        if (!('id' in sp)) { setSendet(false); setFehler(S.fehler[sp.fehler]); return; }
        if (sp.id !== f.spender) { setze({ spender: sp.id }); neu(); }
        const hoch = await belegeHochladen(client, geschaeftsjahr(f.datum), liste.slice(0, 1), 'spenden/');
        if ('fehler' in hoch) { setSendet(false); setFehler(hoch.fehler); return; }
        const e = await sachspende(client, { ...f, spender: sp.id }, hoch.belege[0]?.pfad ?? null);
        if (!('id' in e)) await aufraeumen(client, hoch.belege);
        setSendet(false);
        if ('id' in e) fertig(true); else setFehler(S.fehler[e.fehler]);
      }}>
      <div class="feld"><label for="sach-spender">{T.spender}<span class="pflicht"> *</span></label>
        <SpenderWahl d={d} wert={f.spender} setze={id => setze({ spender: id })} neu={() => setAnlegen(true)} id="sach-spender" />
        {fehlerText('spender') && <span class="fehlertext" role="alert"><Icon name="warnung" />{fehlerText('spender')}</span>}</div>
      <div class="grid2">
        <Feld id="sach-datum" label={T.datum} fehler={fehlerText('datum')}><input id="sach-datum" type="date" max={heute()} value={f.datum} onInput={e => setze({ datum: e.currentTarget.value })} /></Feld>
        <Feld id="sach-wert" label={T.wert} hilfe={T.wertHilfe} fehler={fehlerText('wert')}><input id="sach-wert" inputMode="decimal" value={f.wert} onInput={e => setze({ wert: e.currentTarget.value })} /></Feld>
      </div>
      <Feld id="sach-gegenstand" label={T.gegenstand} hilfe={T.gegenstandHilfe} fehler={fehlerText('gegenstand')}>
        <input id="sach-gegenstand" maxLength={200} value={f.gegenstand} onInput={e => setze({ gegenstand: e.currentTarget.value })} />
      </Feld>
      <Feld id="sach-wertermittlung" label={T.wertermittlung} fehler={fehlerText('wertermittlung')}>
        <select id="sach-wertermittlung" value={f.wertermittlung} onChange={e => setze({ wertermittlung: /** @type {typeof f.wertermittlung} */ (e.currentTarget.value) })}>
          <option value="">{T.waehlen}</option>{Object.entries(S.wertermittlungen).map(([k, t]) => <option value={k} key={k}>{t}</option>)}</select>
      </Feld>
      <fieldset class="feld"><legend>{T.herkunft}<span class="pflicht"> *</span></legend>
        <div class="optionen">{/** @type {const} */ (['privat', 'betrieb']).map(h => (
          <label class={f.herkunft === h ? 'option an' : 'option'} key={h}><input type="radio" name="sach-herkunft" checked={f.herkunft === h} onChange={() => setze({ herkunft: h })} />{S.herkuenfte[h]}</label>
        ))}</div>
      </fieldset>
      <Feld id="sach-nachweis" label={T.nachweis} hilfe={T.nachweisHilfe} fehler={fehlerText('nachweis')}>
        <textarea id="sach-nachweis" maxLength={300} value={f.nachweis} onInput={e => setze({ nachweis: e.currentTarget.value })} />
      </Feld>
      <BelegWahl liste={liste} setListe={l => setListe(l.slice(-1))} bestaetigt={bestaetigt} setBestaetigt={setBestaetigt} pflicht={false}
        fehler={gezeigt ? wahl : undefined} vorlage={adresse('kasse/eigenbeleg')} />
      <label class="option punkt-wahl"><input type="checkbox" checked={f.verzicht} onChange={e => setze({ verzicht: e.currentTarget.checked })} />{S.zuordnen.verzicht}</label>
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
      {fehler ? <span class="fehlertext" role="alert"><Icon name="warnung" />{fehler}</span> : hilfe && <span class="hilfe">{hilfe}</span>}
    </div>
  );
}

/**
 * Spender anlegen oder bearbeiten (Mockup S1, S5).
 * @param {{ d: Daten, alt?: Spender, fertig: (id: string | null) => void }} props
 */
function SpenderDialog({ d, alt, fertig }) {
  const T = S.spender;
  const [f, setF] = useState(/** @type {import('../daten/spenden.js').SpenderFormular} */ ({
    von: alt ? (alt.mitglied_id ? 'mitglied' : alt.art ?? 'natuerlich') : 'natuerlich', mitglied: alt?.mitglied_id ?? '',
    vorname: alt?.vorname ?? '', nachname: alt?.nachname ?? '', organisation: alt?.organisation ?? '',
    strasse: alt?.strasse ?? '', plz: alt?.plz ?? '', ort: alt?.ort ?? '', hinweis: alt?.hinweis ?? '',
  }));
  const [gezeigt, setGezeigt] = useState(false);
  const [fehler, setFehler] = useState(/** @type {string | null} */ (null));
  const [sendet, setSendet] = useState(false);
  const p = pruefeSpender(f);
  const schon = new Set(d.spender.map(s => s.mitglied_id).filter(Boolean));
  /** @param {Partial<typeof f>} x */
  const setze = x => setF({ ...f, ...x });
  /** @param {keyof typeof p} k */
  const ft = k => gezeigt && p[k] ? (k === 'mitglied' ? T.fehler.mitglied : T.fehler[/** @type {'fehlt' | 'lang' | 'format'} */ (p[k])]) : undefined;
  return (
    <Dialog titel={alt ? T.aendernTitel : T.anlegenTitel} id="spender-titel" knopf={alt ? T.speichern : T.knopf} fehler={fehler} sendet={sendet} fertig={() => fertig(null)}
      absenden={async () => {
        setGezeigt(true);
        const client = supabase();
        if (!client || Object.keys(p).length > 0) return;
        setSendet(true);
        const e = alt ? await spenderAendern(client, alt.id, f) : await spenderAnlegen(client, f);
        setSendet(false);
        if ('id' in e) fertig(alt ? alt.id : e.id); else setFehler(e.fehler === 'doppelt' ? T.fehler.doppelt : S.fehler[e.fehler]);
      }}>
      {!alt && <fieldset class="feld"><legend>{T.ist}</legend><div class="optionen">
        {/** @type {const} */ (['mitglied', 'natuerlich', 'juristisch']).map(v => (
          <label class={f.von === v ? 'option an' : 'option'} key={v}><input type="radio" name="spender-von" checked={f.von === v} onChange={() => setze({ von: v })} />{T.von[v]}</label>
        ))}</div></fieldset>}
      {f.von === 'mitglied' ? <>
        {!alt && <Feld id="spender-mitglied" label={T.mitglied} fehler={ft('mitglied')}>
          <select id="spender-mitglied" value={f.mitglied} onChange={e => setze({ mitglied: e.currentTarget.value })}>
            <option value="">{T.mitgliedWaehlen}</option>
            {d.mitgliederListe.filter(m => !schon.has(m.id)).map(m => <option value={m.id} key={m.id}>{m.art === 'juristisch' ? m.organisation : [m.vorname, m.nachname].filter(Boolean).join(' ')}</option>)}
          </select></Feld>}
        <p class="hilfe">{T.mitgliedHinweis}</p>
      </> : <>
        {f.von === 'natuerlich' ? <div class="grid2">
          <Feld id="spender-vorname" label={T.vorname} fehler={ft('vorname')}><input id="spender-vorname" maxLength={60} value={f.vorname} onInput={e => setze({ vorname: e.currentTarget.value })} /></Feld>
          <Feld id="spender-nachname" label={T.nachname} fehler={ft('nachname')}><input id="spender-nachname" maxLength={60} value={f.nachname} onInput={e => setze({ nachname: e.currentTarget.value })} /></Feld>
        </div> : <Feld id="spender-organisation" label={T.organisation} fehler={ft('organisation')}>
          <input id="spender-organisation" maxLength={100} value={f.organisation} onInput={e => setze({ organisation: e.currentTarget.value })} /></Feld>}
        <Feld id="spender-strasse" label={T.strasse} pflicht={false} fehler={ft('strasse')}><input id="spender-strasse" maxLength={100} value={f.strasse} onInput={e => setze({ strasse: e.currentTarget.value })} /></Feld>
        <div class="grid2">
          <Feld id="spender-plz" label={T.plz} pflicht={false} fehler={ft('plz')}><input id="spender-plz" maxLength={10} value={f.plz} onInput={e => setze({ plz: e.currentTarget.value })} /></Feld>
          <Feld id="spender-ort" label={T.ort} pflicht={false} fehler={ft('ort')}><input id="spender-ort" maxLength={60} value={f.ort} onInput={e => setze({ ort: e.currentTarget.value })} /></Feld>
        </div>
        <p class="hilfe">{T.anschriftHilfe}</p>
      </>}
      <Feld id="spender-hinweis" label={T.hinweis} pflicht={false} hilfe={T.hinweisHilfe} fehler={ft('hinweis')}>
        <input id="spender-hinweis" maxLength={200} value={f.hinweis} onInput={e => setze({ hinweis: e.currentTarget.value })} />
      </Feld>
    </Dialog>
  );
}

/** Spende stornieren @param {{ wer: string, spende: Spende, fertig: (ok: boolean) => void }} props */
function StornoDialog({ wer, spende, fertig }) {
  const T = S.storno;
  const [grund, setGrund] = useState('');
  const [fehler, setFehler] = useState(/** @type {string | null} */ (null));
  const [sendet, setSendet] = useState(false);
  const ok = grund.trim().length > 0 && grund.trim().length <= 200;
  return (
    <Dialog titel={T.titel(wer)} id="spende-storno-titel" knopf={T.knopf} fehler={fehler} sendet={sendet} gesperrt={!ok} fertig={() => fertig(false)}
      absenden={async () => {
        const client = supabase();
        if (!client || !ok) return;
        setSendet(true);
        const e = await spendeStornieren(client, spende.id, grund);
        setSendet(false);
        if ('id' in e) fertig(true); else setFehler(S.fehler[e.fehler]);
      }}>
      <div class="zeile"><span>{S.spalten.betrag}</span><span><b>{euro(spende.betrag)}</b> · {datumKurz(spende.datum)} · {S.arten[spende.art]}</span></div>
      <DFeld id="spende-storno-grund" label={T.grund} pflicht hilfe={T.grundHilfe}>
        <textarea id="spende-storno-grund" maxLength={200} aria-describedby="spende-storno-grund-hilfe" value={grund} onInput={e => setGrund(e.currentTarget.value)} />
      </DFeld>
    </Dialog>
  );
}

/** Spender (Mockup S1, Reiter „Spender“) */
function SpenderListe() {
  const [d, laden] = useSpenden();
  const [dialog, setDialog] = useState(false);
  const [meldung, setMeldung] = useState(/** @type {{ ok: boolean, text: string } | null} */ (null));
  const kassenwart = darfBuchen(rolle.value);
  const L = S.liste;
  const kopf = <>
    <div class="seitentitel"><h1>{S.titel}</h1>
      {kassenwart && d && d !== 'laedt' && <button type="button" class="knopf primaer nur-breit" onClick={() => setDialog(true)}><Icon name="plus" />{S.spenderAnlegen}</button>}</div>
    <Reiter aktiv="spender" />
  </>;
  if (d === 'laedt') return <>{kopf}<p class="leise" role="status">{S.laedt}</p></>;
  if (d === null) return <>{kopf}<div class="meldung fehler" role="alert"><Icon name="warnung" /><span>{S.ladeFehler}</span></div></>;
  const jahr = geschaeftsjahr(heute());
  const liste = [...d.spender].sort((a, b) => name(d, a.id).localeCompare(name(d, b.id), 'de'));
  return (
    <>
      {kopf}
      <Meldung m={meldung} />
      {liste.length === 0 ? <p class="leise">{L.keine}</p> : <table class="tabelle spender-liste">
        <thead><tr>{Object.entries(L.spalten).map(([k, t]) => <th scope="col" key={k} class={k === 'summe' ? 'betrag' : undefined}>{t}</th>)}</tr></thead>
        <tbody>
          {liste.map(s => {
            const m = s.mitglied_id ? d.mitglieder.get(s.mitglied_id) : undefined;
            const j = jeJahr(d.spenden, s.id).find(x => x.jahr === jahr);
            return (
              <tr key={s.id}>
                <td><a href={adresse(`spenden/spender/${s.id}`)}><b>{name(d, s.id)}</b></a></td>
                <td>{s.mitglied_id ? S.mitglied : S.extern}</td>
                <td>{anschriftVollstaendig(s, m) ? L.vollstaendig : <span class="leise">{L.fehlt}</span>}</td>
                <td class="betrag">{j ? L.summe(jahr, euro(j.geld + j.sach)) : '–'}</td>
              </tr>
            );
          })}
        </tbody>
      </table>}
      {dialog && <SpenderDialog d={d} fertig={id => { setDialog(false); if (id) { setMeldung({ ok: true, text: S.spender.angelegt }); laden(); } }} />}
    </>
  );
}

/** Spender ansehen (Mockup S1, S4) @param {{ id: string }} props */
function SpenderSeite({ id }) {
  const [d, laden] = useSpenden();
  const [z, ladenZ] = useZuwendung();
  const [wer, setWer] = useState('');
  const [dialog, setDialog] = useState(false);
  const [meldung, setMeldung] = useState(/** @type {{ ok: boolean, text: string } | null} */ (null));
  const kassenwart = darfBuchen(rolle.value);
  const D = S.detail;
  const s = d && d !== 'laedt' ? d.spender.find(x => x.id === id) : undefined;
  useEffect(() => {
    const client = supabase();
    if (client && s?.angelegt_von_mitglied) ladeNamen(client, [s.angelegt_von_mitglied]).then(n => setWer(n.get(/** @type {string} */ (s.angelegt_von_mitglied)) ?? ''));
  }, [s?.angelegt_von_mitglied]);
  const pfad = (/** @type {string} */ t) => <div class="pfad"><a href={adresse('spenden/spender')}>{D.zurueck}</a>{t && ` › ${t}`}</div>;
  if (d === 'laedt') return <>{pfad('')}<p class="leise" role="status">{S.laedt}</p></>;
  if (d === null) return <>{pfad('')}<div class="meldung fehler" role="alert"><Icon name="warnung" /><span>{S.ladeFehler}</span></div></>;
  if (!s) return <>{pfad('')}<p>{D.unbekannt}</p></>;
  const m = s.mitglied_id ? d.mitglieder.get(s.mitglied_id) : undefined;
  const q = m ?? s;
  const spenden = d.spenden.filter(x => x.spender_id === s.id);
  const loeschen = async () => {
    const client = supabase();
    if (!client) return;
    const e = await spenderLoeschen(client, s.id);
    if ('id' in e) location.hash = adresse('spenden/spender'); else setMeldung({ ok: false, text: S.fehler[e.fehler] });
  };
  const artText = (q.art === 'juristisch' ? D.organisation : D.person);
  /** Gültige Bestätigungen eines Jahres @param {number} jahr */
  const nummern = jahr => {
    const nr = z && z !== 'laedt' ? z.bestaetigungen.filter(b => b.spender_id === s.id && b.jahr === jahr && !b.storniert_am) : [];
    return nr.length ? nr.map(b => <span class="marke ok" key={b.id}>{Texte.zuwendung.stand.nr(b.nummer)}</span>) : <span class="leise">{Texte.zuwendung.amSpender.keineNr}</span>;
  };
  return (
    <>
      {pfad(name(d, s.id))}
      <div class="seitentitel"><h1>{name(d, s.id)}</h1>
        {kassenwart && <div class="knoepfe-leiste nur-breit">
          <button type="button" class="knopf sekundaer" onClick={() => setDialog(true)}><Icon name="stift" />{D.bearbeiten}</button>
          {spenden.length === 0 && <button type="button" class="knopf sekundaer" onClick={loeschen}><Icon name="storno" />{D.loeschen}</button>}
        </div>}
      </div>
      <Meldung m={meldung} />
      <div class="grid2 spender-detail">
        <section class="box" aria-labelledby="spender-angaben"><h2 id="spender-angaben">{D.spender}</h2><dl>
          <dt>{D.art}</dt><dd>{s.mitglied_id ? <>{D.mitgliedArt(artText)} · <a href={adresse(`mitglieder/${s.mitglied_id}`)}>{D.zumMitglied}</a></> : D.externArt(artText)}</dd>
          <dt>{D.anschrift}</dt><dd>{q.strasse ? <>{q.strasse}<br />{q.plz} {q.ort}</> : <span class="leise">{S.liste.fehlt}</span>}</dd>
          <dt>{D.hinweis}</dt><dd>{s.hinweis ?? <span class="leise">–</span>}</dd>
          <dt>{D.angelegt}</dt><dd>{D.angelegtVon(datumKurz(datumIso(new Date(s.angelegt_am))), wer)}</dd>
        </dl><p class="leise klein-text">{Texte.zuwendung.amSpender.anschriftHinweis}</p></section>
        <section class="box" aria-labelledby="spender-spenden"><h2 id="spender-spenden">{D.spenden}</h2>
          {spenden.length === 0 ? <p class="leise">{D.keineSpenden}</p> : <>
            <table class="tabelle"><thead><tr>{Object.entries(D.jahrSpalten).map(([k, t]) => <th scope="col" key={k} class={k === 'geld' || k === 'sach' ? 'betrag' : undefined}>{t}</th>)}</tr></thead>
              <tbody>{jeJahr(d.spenden, s.id).map(j => <tr key={j.jahr}><td>{j.jahr}</td><td class="betrag">{j.geld ? euro(j.geld) : '–'}</td><td class="betrag">{j.sach ? euro(j.sach) : '–'}</td><td>{nummern(j.jahr)}</td></tr>)}</tbody></table>
            <table class="tabelle"><thead><tr><th scope="col">{S.spalten.datum}</th><th scope="col">{S.spalten.art}</th><th scope="col" class="betrag">{S.spalten.betrag}</th></tr></thead>
              <tbody>{spenden.map(x => <tr key={x.id} class={x.storniert_am ? 'storniert' : undefined}><td>{datumKurz(x.datum)}</td>
                <td>{S.arten[x.art]}{x.art === 'sach' ? ` · ${x.gegenstand}` : ''}{x.storniert_am && <> <span class="marke">{S.storniert}</span></>}</td><td class="betrag">{euro(x.betrag)}</td></tr>)}</tbody></table>
          </>}
        </section>
      </div>
      {z && z !== 'laedt' && <BestaetigungenAmSpender spender={s.id} z={z} laden={ladenZ} meldung={setMeldung} />}
      {dialog && <SpenderDialog d={d} alt={s} fertig={ok => { setDialog(false); if (ok) { setMeldung({ ok: true, text: S.spender.gespeichert }); laden(); } }} />}
    </>
  );
}

/**
 * Spenden am Mitglied (nur, wenn das Mitglied Spender ist): Summen je Jahr und Link zum Spender.
 * @param {{ mitglied: string }} props
 */
export function SpendenAmMitglied({ mitglied }) {
  const [x, setX] = useState(/** @type {{ spender: Spender, spenden: Spende[] } | null} */ (null));
  useEffect(() => {
    const client = supabase();
    if (!client) return;
    ladeSpenden(client).then(d => {
      const s = d?.spender.find(y => y.mitglied_id === mitglied);
      if (d && s) setX({ spender: s, spenden: d.spenden });
    });
  }, [mitglied]);
  if (!x) return null;
  const A = S.amMitglied;
  return (
    <section class="box" aria-labelledby="spenden-am-mitglied"><h2 id="spenden-am-mitglied"><Icon name="spenden" />{A.titel}</h2>
      <ul class="einfach">{jeJahr(x.spenden, x.spender.id).map(j => <li key={j.jahr}>{A.jahr(j.jahr, euro(j.geld), euro(j.sach))}</li>)}</ul>
      <a href={adresse(`spenden/spender/${x.spender.id}`)}>{A.zumSpender}</a>
    </section>
  );
}

/**
 * Spenden an einer Einnahme (Buchung ansehen): „Spende von …“.
 * @param {{ buchung: string }} props
 */
export function SpendeAnBuchung({ buchung }) {
  const [x, setX] = useState(/** @type {{ text: string, id: string | null }[]} */ ([]));
  useEffect(() => {
    const client = supabase();
    if (!client) return;
    Promise.all([ladeSpenden(client), ladeMitgliederKurz(client)]).then(([d, m]) => {
      if (!d || !m) return;
      const dd = { ...d, mitglieder: new Map(m.map(y => [y.id, y])), mitgliederListe: m };
      setX(d.spenden.filter(s => s.buchung_id === buchung && !s.storniert_am).map(s => ({ text: S.anBuchung.von(name(dd, s.spender_id), euro(s.betrag)), id: s.spender_id })));
    });
  }, [buchung]);
  if (x.length === 0) return null;
  return (
    <p class="hinweis-klein spende-an-buchung"><b>{S.anBuchung.titel}:</b>{' '}
      {x.map((s, i) => <span key={i}>{i > 0 && ', '}{s.id ? <a href={adresse(`spenden/spender/${s.id}`)}>{s.text}</a> : s.text}</span>)}
    </p>
  );
}
