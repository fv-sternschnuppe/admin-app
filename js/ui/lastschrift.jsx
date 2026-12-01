/*
 * SEPA-Lastschrift im Beitragslauf (B5d, Mockup B5 S6–S9, ADR 0017), nur Kassenwart: Prüfliste, Zahlweise je Beitrag,
 * SEPA-Datei erstellen und herunterladen, Einzug gutschreiben, Lauf verwerfen, Rücklastschrift erfassen; Vorabinformation
 * bei Änderung von Betrag oder Einzug (E-Mail-Text oder Brief). Regeln aus js/regeln/lastschrift.js, Daten aus
 * js/daten/lastschrift.js; die Datenbank prüft dasselbe und die Rechte.
 * Satzung: § 5 Abs. 3
 */
import { useEffect, useState } from 'preact/hooks';
import { euro } from '../daten/beitraege.js';
import {
  dateiname, dateiPosten, gutschreiben, kandidaten, ladeLauf, laufAnlegen, laufVerwerfen, MANDAT_ENDET, RUECKGABE_GRUENDE, ruecklastschrift, sepaDatei,
  vereinBereit, vorabEintragen,
} from '../daten/lastschrift.js';
import { ladeMitglied } from '../daten/mitglieder.js';
import { darfMandate } from '../daten/rolle.js';
import { supabase } from '../daten/supabase.js';
import { plusMonate } from '../regeln/beitrag.js';
import { bankarbeitstag, laufTermin, vorabBis, vorigerBankarbeitstag } from '../regeln/lastschrift.js';
import { adresse } from '../route.js';
import { Texte } from '../texte.js';
import { datumIso, datumKurz } from '../zeit.js';
import { gehe, rolle, vereinStatus } from './core.js';
import { Brief } from './brief.jsx';
import { Dialog, DFeld } from './dialog.jsx';
import { Icon } from './icons.jsx';

const L = Texte.lastschrift.lauf;
const V = Texte.lastschrift.vorabSeite;
const T = Texte.beitraege;
const heute = () => datumIso(new Date());
/** @typedef {import('../daten/lastschrift.js').LaufDaten} LaufDaten */
/** @typedef {import('../daten/lastschrift.js').LastschriftZeile} LastschriftZeile */

/** „Mär 2027 – Feb 2028“ @param {string} beginn */
const jahrText = beginn => {
  const ende = plusMonate(beginn, 11);
  return `${T.monateKurz[Number(beginn.slice(5, 7)) - 1]} ${beginn.slice(0, 4)} – ${T.monateKurz[Number(ende.slice(5, 7)) - 1]} ${ende.slice(0, 4)}`;
};
/** Name des Vereins (Briefkopf) */
const vereinName = () => vereinStatus.value.zustand === 'verbunden' ? vereinStatus.value.verein.name : Texte.verein;

/** Lauf eines Monats laden @param {string} monat */
function useLauf(monat) {
  const [d, setD] = useState(/** @type {LaufDaten | null | 'laedt'} */ ('laedt'));
  const laden = () => {
    const client = supabase();
    if (!client) { setD(null); return; }
    ladeLauf(client, monat).then(setD);
  };
  useEffect(laden, [monat]);
  return /** @type {const} */ ([d, laden]);
}

/**
 * SEPA-Datei des Laufs erzeugen und herunterladen (im Browser, nichts wird gesendet).
 * @param {LaufDaten} d
 * @returns {boolean} false, wenn eine IBAN fehlt
 */
function herunterladen(d) {
  if (!d.lauf || !d.bank.iban || !d.bank.glaeubiger_id) return false;
  const posten = dateiPosten(d, (s, referenz) => L.zweck(referenz, jahrText(s.beitragsjahr_beginn)));
  if (!posten) return false;
  const xml = sepaDatei({
    nachrichtId: d.lauf.nachricht_id, erstelltAm: d.lauf.erstellt_am, faelligAm: d.lauf.faellig_am,
    glaeubiger: { name: d.bank.kontoinhaber ?? vereinName(), iban: d.bank.iban, glaeubigerId: d.bank.glaeubiger_id }, posten,
  });
  const url = URL.createObjectURL(new Blob([xml], { type: 'application/xml' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = dateiname(d.lauf.monat.slice(0, 7));
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}

/**
 * Lastschrift im Beitragslauf (nur Kassenwart).
 * @param {{ monat: string, namen: Map<string, string> }} props monat YYYY-MM
 */
export function LastschriftImLauf({ monat, namen }) {
  if (!darfMandate(rolle.value)) return null;
  return <LastschriftBox key={monat} monat={monat} namen={namen} />;
}

/** @param {{ monat: string, namen: Map<string, string> }} props */
function LastschriftBox({ monat, namen }) {
  const [d, laden] = useLauf(monat);
  const h = heute();
  const [faellig, setFaellig] = useState(laufTermin(monat, h).faelligAm);
  const [meldung, setMeldung] = useState(/** @type {{ ok: boolean, text: string } | null} */ (null));
  const [sendet, setSendet] = useState(false);
  const [dialog, setDialog] = useState(/** @type {'gutschrift' | 'verwerfen' | LastschriftZeile | null} */ (null));
  const monatName = `${T.monate[Number(monat.slice(5, 7)) - 1]} ${monat.slice(0, 4)}`;
  const titel = <h2 id="lastschrift-titel"><Icon name="bank" />{L.titel(monatName)}</h2>;
  if (d === 'laedt') return <section class="box lastschrift-lauf" aria-labelledby="lastschrift-titel">{titel}<p class="leise" role="status">{L.laedt}</p></section>;
  if (d === null) return <section class="box lastschrift-lauf" aria-labelledby="lastschrift-titel">{titel}<div class="meldung fehler" role="alert"><Icon name="warnung" /><span>{L.ladeFehler}</span></div></section>;
  const name = (/** @type {string} */ id) => namen.get(id) ?? '';
  const anzeige = meldung && <div class={meldung.ok ? 'meldung ok' : 'meldung fehler'} role={meldung.ok ? 'status' : 'alert'}><Icon name={meldung.ok ? 'ok' : 'warnung'} /><span>{meldung.text}</span></div>;

  if (d.lauf) {
    const lauf = d.lauf;
    const summe = d.lastschriften.reduce((s, l) => s + l.betrag, 0);
    const eingezogen = d.lastschriften.filter(l => l.zahlung_id && !l.rueckgabe_am).reduce((s, l) => s + l.betrag, 0);
    const [datei, rest] = L.datei(dateiname(monat), datumKurz(lauf.erstellt_am), lauf.erstellt_von_mitglied ? name(lauf.erstellt_von_mitglied) : '', d.lastschriften.length, euro(summe), datumKurz(lauf.faellig_am));
    const zeilen = [...d.lastschriften].sort((a, b) => name(a.mitglied_id).localeCompare(name(b.mitglied_id), 'de'));
    return (
      <section class="box lastschrift-lauf" aria-labelledby="lastschrift-titel">
        {titel}
        {anzeige}
        <div class="datei-zeile">
          <Icon name="datei" /><span><b>{datei}</b>{rest}</span>
          <button type="button" class="knopf sekundaer klein nicht-drucken" onClick={() => { if (!herunterladen(d)) setMeldung({ ok: false, text: L.keineIban }); }}>{L.herunterladen}</button>
        </div>
        <table class="tabelle">
          <thead><tr>{Object.entries(L.laufSpalten).map(([k, s]) => <th scope="col" class={k === 'betrag' ? 'betrag' : k === 'aktion' ? 'nicht-drucken' : undefined} key={k}>{k === 'aktion' ? <span class="nur-sr">{s}</span> : s}</th>)}</tr></thead>
          <tbody>
            {zeilen.map(l => (
              <tr key={l.id}>
                <th scope="row"><a class="name" href={adresse(`mitglieder/${l.mitglied_id}`)}>{name(l.mitglied_id)}</a></th>
                <td>{d.mandate.find(m => m.id === l.mandat_id)?.referenz}</td>
                <td class="betrag">{euro(l.betrag)}</td>
                <td>{l.rueckgabe_am
                  ? <><span class="marke warn">{L.rueckgabe(datumKurz(l.rueckgabe_am))}</span><span class="unterzeile">{L.wiederOffen(L.rueckDialog.gruende[/** @type {keyof typeof L.rueckDialog.gruende} */ (l.rueckgabe_grund)] ?? l.rueckgabe_grund ?? '')}</span></>
                  : l.zahlung_id && lauf.gutgeschrieben_am
                    ? <><span class="marke ok">{L.bezahlt(datumKurz(lauf.gutgeschrieben_am))}</span><span class="unterzeile">{L.lastschrift}</span></>
                    : <span class="marke info">{L.eingereicht(datumKurz(lauf.faellig_am))}</span>}</td>
                <td class="nicht-drucken">{lauf.gutgeschrieben_am && !l.rueckgabe_am && (
                  <button type="button" class="knopf sekundaer klein" onClick={() => setDialog(l)}><Icon name="zurueck" />{L.ruecklastschrift}</button>
                )}</td>
              </tr>
            ))}
            {lauf.gutgeschrieben_am && <tr class="summe"><td colSpan={2}>{L.eingezogen}</td><td class="betrag">{euro(eingezogen)}</td><td colSpan={2} /></tr>}
          </tbody>
        </table>
        {lauf.gutgeschrieben_am
          ? <p class="leise klein-text">{L.gutgeschriebenHinweis(datumKurz(lauf.gutgeschrieben_am), '')}</p>
          : <>
            <p class="leise klein-text">{L.offenHinweis} {h < lauf.faellig_am && L.gutschreibenAb(datumKurz(lauf.faellig_am))}</p>
            <div class="knoepfe-leiste ende nicht-drucken">
              <button type="button" class="knopf sekundaer" onClick={() => setDialog('verwerfen')}>{L.verwerfen}</button>
              <button type="button" class="knopf primaer" disabled={h < lauf.faellig_am} onClick={() => setDialog('gutschrift')}><Icon name="ok" />{L.gutschreiben}</button>
            </div>
          </>}
        {dialog === 'gutschrift' && <GutschriftDialog lauf={lauf} anzahl={d.lastschriften.length} summe={summe}
          fertig={ok => { setDialog(null); if (ok) { setMeldung({ ok: true, text: L.gutgeschrieben }); laden(); } }} />}
        {dialog === 'verwerfen' && <VerwerfenDialog lauf={lauf.id}
          fertig={ok => { setDialog(null); if (ok) { setMeldung({ ok: true, text: L.verworfen }); laden(); } }} />}
        {dialog && typeof dialog === 'object' && <RueckDialog l={dialog} faelligAm={lauf.faellig_am} name={name(dialog.mitglied_id)}
          referenz={d.mandate.find(m => m.id === dialog.mandat_id)?.referenz ?? ''}
          fertig={ok => { setDialog(null); if (ok) { setMeldung({ ok: true, text: L.rueckErfasst }); laden(); } }} />}
      </section>
    );
  }

  // noch kein Lauf: Prüfliste, Zahlweise je Beitrag, Datei erstellen
  const termin = laufTermin(monat, h);
  const faelligOk = /^\d{4}-\d{2}-\d{2}$/.test(faellig) && faellig >= termin.faelligAm && faellig >= `${monat}-01` && bankarbeitstag(faellig);
  const liste = faelligOk ? kandidaten(d, faellig, h) : [];
  const per = liste.filter(k => k.hindernisse.length === 0);
  const bereit = vereinBereit(d.bank);
  const angelegt = d.sollstellungen.map(s => s.angelegt_am).sort()[0];
  const anlegen = async () => {
    const client = supabase();
    if (!client) return;
    setSendet(true);
    const e = await laufAnlegen(client, monat, faellig);
    if ('fehler' in e) { setSendet(false); setMeldung({ ok: false, text: L.fehler[e.fehler] }); return; }
    const neu = await ladeLauf(client, monat);
    setSendet(false);
    if (neu && herunterladen(neu)) setMeldung({ ok: true, text: L.angelegt }); else setMeldung({ ok: false, text: L.keineIban });
    laden();
  };
  const sortiert = [...liste].sort((a, b) => name(a.sollstellung.mitglied_id).localeCompare(name(b.sollstellung.mitglied_id), 'de'));
  return (
    <section class="box lastschrift-lauf" aria-labelledby="lastschrift-titel">
      {titel}
      {anzeige}
      <div class="lastschrift-pruefung">
        <ul class="pruefliste">
          {angelegt
            ? <li><Icon name="ok" /><span>{L.sollOk(T.monate[Number(monat.slice(5, 7)) - 1], datumKurz(angelegt))}</span></li>
            : <li class="warn"><Icon name="warnung" /><span>{L.sollFehlt}</span></li>}
          {bereit
            ? <li><Icon name="ok" /><span>{L.vereinOk}</span></li>
            : <li class="warn"><Icon name="warnung" /><span>{L.vereinFehlt} <a href={adresse('einstellungen/verein')}>{L.vereinEintragen}</a></span></li>}
          {faelligOk && <li class={per.length ? undefined : 'warn'}><Icon name={per.length ? 'ok' : 'warnung'} /><span>{L.mandateOk(per.length)}</span></li>}
          {liste.filter(k => k.hindernisse[0] === 'vorab').map(k => {
            const [n, text] = L.vorabFehlt(name(k.sollstellung.mitglied_id), datumKurz(vorabBis(faellig)));
            return <li class="warn" key={k.sollstellung.id}><Icon name="warnung" /><span><b>{n}</b>{text}{' '}
              {heute() <= vorabBis(faellig) && <a href={adresse(`beitraege/lauf/${monat}/vorab/${k.sollstellung.id}`)}>{L.vorabErstellen}</a>}</span></li>;
          })}
          <li class={faelligOk ? undefined : 'warn'}><Icon name={faelligOk ? 'ok' : 'warnung'} />
            <div class="feld">
              <label for="lastschrift-faellig">{L.faellig}</label>
              <input id="lastschrift-faellig" type="date" min={termin.faelligAm} value={faellig} aria-invalid={faelligOk ? undefined : 'true'} aria-describedby="lastschrift-faellig-hilfe"
                onInput={e => setFaellig(e.currentTarget.value)} />
              {faelligOk
                ? <span class="hilfe" id="lastschrift-faellig-hilfe">{L.faelligHilfe(L.wochentage[new Date(`${faellig}T00:00:00Z`).getUTCDay()], datumKurz(vorigerBankarbeitstag(faellig)))}</span>
                : <span class="fehlertext" id="lastschrift-faellig-hilfe"><Icon name="warnung" />{L.faelligFehler}</span>}
            </div>
          </li>
        </ul>
        <div class="kachel sammel">
          <span class="leise">{L.sammel}</span>
          <b class="wert">{euro(per.reduce((s, k) => s + k.offen, 0))}</b>
          <span>{L.sammelText(per.length)}</span>
        </div>
      </div>
      {sortiert.length > 0 && (
        <table class="tabelle">
          <thead><tr>{Object.entries(L.spalten).map(([k, s]) => <th scope="col" class={k === 'betrag' ? 'betrag' : undefined} key={k}>{s}</th>)}</tr></thead>
          <tbody>
            {sortiert.map(k => (
              <tr key={k.sollstellung.id}>
                <th scope="row"><a class="name" href={adresse(`mitglieder/${k.sollstellung.mitglied_id}`)}>{name(k.sollstellung.mitglied_id)}</a></th>
                <td>{jahrText(k.sollstellung.beitragsjahr_beginn)}</td>
                <td class="betrag">{euro(k.offen)}</td>
                <td>{k.hindernisse.length === 0
                  ? <><span class="marke ok">{L.lastschrift}</span><span class="unterzeile iban">{k.mandat?.referenz}</span></>
                  : <><span class="marke">{L.ueberweisung}</span><span class="unterzeile">{L.gruende[k.hindernisse[0]]}</span></>}</td>
              </tr>
            ))}
            <tr class="summe"><td colSpan={2}>{L.summe(sortiert.length, per.length)}</td><td class="betrag">{euro(sortiert.reduce((s, k) => s + k.offen, 0))}</td><td /></tr>
          </tbody>
        </table>
      )}
      <div class="knoepfe-leiste ende nicht-drucken">
        <button type="button" class="knopf sekundaer" onClick={() => window.print()}><Icon name="drucken" />{L.listeDrucken}</button>
        <button type="button" class="knopf primaer" disabled={sendet || !bereit || !faelligOk || per.length === 0} onClick={anlegen}><Icon name="datei" />{sendet ? L.erstellt : L.erstellen}</button>
      </div>
      <p class="leise klein-text">{L.dateiHinweis}</p>
    </section>
  );
}

/**
 * Einzug gutgeschrieben (Datum der Sammelbuchung).
 * @param {{ lauf: import('../daten/lastschrift.js').LaufZeile, anzahl: number, summe: number, fertig: (ok: boolean) => void }} props
 */
function GutschriftDialog({ lauf, anzahl, summe, fertig }) {
  const G = L.gutschriftDialog;
  const h = heute();
  const [am, setAm] = useState(h);
  const [fehler, setFehler] = useState(/** @type {string | null} */ (null));
  const [sendet, setSendet] = useState(false);
  const ok = /^\d{4}-\d{2}-\d{2}$/.test(am) && am >= lauf.faellig_am && am <= h;
  return (
    <Dialog titel={G.titel} id="gutschrift-titel" knopf={G.knopf} fehler={fehler} sendet={sendet} gesperrt={!ok} fertig={fertig}
      absenden={async () => {
        const client = supabase();
        if (!client || !ok) return;
        setSendet(true);
        const e = await gutschreiben(client, lauf.id, am);
        setSendet(false);
        if (e === true) fertig(true); else setFehler(L.fehler[e.fehler]);
      }}>
      <p class="klein-text">{G.text(anzahl, euro(summe))}</p>
      <DFeld id="gutschrift-am" label={G.am} pflicht hilfe={ok ? G.amHilfe : G.fehler}>
        <input id="gutschrift-am" type="date" min={lauf.faellig_am} max={h} value={am} aria-invalid={ok ? undefined : 'true'} aria-describedby="gutschrift-am-hilfe" onInput={e => setAm(e.currentTarget.value)} />
      </DFeld>
    </Dialog>
  );
}

/** Lauf verwerfen @param {{ lauf: string, fertig: (ok: boolean) => void }} props */
function VerwerfenDialog({ lauf, fertig }) {
  const W = L.verwerfenDialog;
  const [fehler, setFehler] = useState(/** @type {string | null} */ (null));
  const [sendet, setSendet] = useState(false);
  return (
    <Dialog titel={W.titel} id="verwerfen-titel" knopf={W.knopf} fehler={fehler} sendet={sendet} fertig={fertig}
      absenden={async () => {
        const client = supabase();
        if (!client) return;
        setSendet(true);
        const e = await laufVerwerfen(client, lauf);
        setSendet(false);
        if (e === true) fertig(true); else setFehler(L.fehler[e.fehler]);
      }}>
      <p class="klein-text">{W.text}</p>
    </Dialog>
  );
}

/**
 * Rücklastschrift erfassen (Mockup B5, S8).
 * @param {{ l: LastschriftZeile, faelligAm: string, name: string, referenz: string, fertig: (ok: boolean) => void }} props
 */
function RueckDialog({ l, faelligAm, name, referenz, fertig }) {
  const R = L.rueckDialog;
  const h = heute();
  const [am, setAm] = useState(h);
  const [grund, setGrund] = useState(/** @type {typeof RUECKGABE_GRUENDE[number]} */ ('MD06'));
  const [fehler, setFehler] = useState(/** @type {string | null} */ (null));
  const [sendet, setSendet] = useState(false);
  const ok = /^\d{4}-\d{2}-\d{2}$/.test(am) && am >= faelligAm && am <= h;
  return (
    <Dialog titel={R.titel} id="rueck-titel" knopf={R.knopf} fehler={fehler} sendet={sendet} gesperrt={!ok} fertig={fertig}
      absenden={async () => {
        const client = supabase();
        if (!client || !ok) return;
        setSendet(true);
        const e = await ruecklastschrift(client, l.id, am, grund);
        setSendet(false);
        if (e === true) fertig(true); else setFehler(L.fehler[e.fehler]);
      }}>
      <div class="zeile"><span>{R.lastschrift}</span><span><b>{name}</b> · {euro(l.betrag)} · {referenz} · {datumKurz(faelligAm)}</span></div>
      <div class="grid2">
        <DFeld id="rueck-am" label={R.am} pflicht hilfe={ok ? undefined : R.fehler}>
          <input id="rueck-am" type="date" min={faelligAm} max={h} value={am} aria-invalid={ok ? undefined : 'true'} aria-describedby={ok ? undefined : 'rueck-am-hilfe'} onInput={e => setAm(e.currentTarget.value)} />
        </DFeld>
        <DFeld id="rueck-grund" label={R.grund} pflicht hilfe={R.grundHilfe}>
          <select id="rueck-grund" value={grund} aria-describedby="rueck-grund-hilfe" onChange={e => setGrund(/** @type {typeof RUECKGABE_GRUENDE[number]} */ (e.currentTarget.value))}>
            {RUECKGABE_GRUENDE.map(g => <option value={g} key={g}>{R.gruende[g]}</option>)}
          </select>
        </DFeld>
      </div>
      <p class="kasten-info klein-text">{R.danach(euro(l.betrag), MANDAT_ENDET.has(grund))}</p>
    </Dialog>
  );
}

/**
 * Vorabinformation bei Änderung (Mockup B5, S9): E-Mail-Text oder Brief, danach „Als mitgeteilt eintragen“.
 * @param {{ monat: string, sollId: string }} props
 */
export function VorabSeite({ monat, sollId }) {
  const [d] = useLauf(monat);
  const [m, setM] = useState(/** @type {import('../daten/mitglieder.js').Mitglied | null | 'unbekannt' | 'laedt'} */ ('laedt'));
  const [form, setForm] = useState(/** @type {'brief' | 'email'} */ ('email'));
  const [eigenerText, setEigenerText] = useState(/** @type {string | null} */ (null));
  const [kopiert, setKopiert] = useState(/** @type {boolean | null} */ (null));
  const [brief, setBrief] = useState(false);
  const [sendet, setSendet] = useState(false);
  const [fehler, setFehler] = useState(/** @type {string | null} */ (null));
  const soll = d && d !== 'laedt' ? d.sollstellungen.find(s => s.id === sollId) ?? null : null;
  const mitgliedId = soll?.mitglied_id;
  useEffect(() => {
    const client = supabase();
    if (!client || !mitgliedId) return;
    ladeMitglied(client, mitgliedId, heute()).then(x => {
      setM(x);
      if (x && x !== 'unbekannt' && !x.email && x.strasse) setForm('brief');
    });
  }, [mitgliedId]);
  const h = heute();
  const monatName = `${T.monate[Number(monat.slice(5, 7)) - 1]} ${monat.slice(0, 4)}`;
  const name = m && typeof m === 'object' ? m.name : '';
  const kopf = <>
    <div class="pfad"><a href={adresse('beitraege')}>{Texte.zahlungen.titel}</a> › <a href={adresse(`beitraege/lauf/${monat}`)}>{T.lauf(T.monate[Number(monat.slice(5, 7)) - 1], monat.slice(0, 4))}</a>{name && ` › ${name}`}</div>
    <div class="seitentitel"><h1>{V.titel}</h1></div>
  </>;
  if (!darfMandate(rolle.value)) return <>{kopf}<p>{L.fehler.recht}</p></>;
  if (d === 'laedt' || (soll && m === 'laedt')) return <>{kopf}<p class="leise" role="status">{L.laedt}</p></>;
  if (d === null || m === null) return <>{kopf}<div class="meldung fehler" role="alert"><Icon name="warnung" /><span>{L.ladeFehler}</span></div></>;
  if (!soll || m === 'unbekannt' || m === 'laedt') return <>{kopf}<p>{V.unbekannt}</p></>;
  const faellig = d.lauf?.faellig_am ?? laufTermin(monat, h).faelligAm;
  const k = kandidaten(d, faellig, h).find(x => x.sollstellung.id === sollId);
  if (!k || !k.mandat || k.hindernisse[0] !== 'vorab' || d.lauf) return <>{kopf}<p>{V.nichtNoetig}</p><a class="knopf sekundaer" href={adresse(`beitraege/lauf/${monat}`)}>{V.zurueck}</a></>;
  const mandat = k.mandat;
  const einzugsmonat = Number(soll.einzug_am.slice(5, 7));
  const alt = k.letzteVorab;
  const grund = !alt ? V.keine : alt.betrag !== soll.betrag ? V.betragGeaendert(euro(alt.betrag), euro(soll.betrag))
    : alt.einzugsmonat !== einzugsmonat ? V.monatGeaendert(T.monate[alt.einzugsmonat - 1], T.monate[einzugsmonat - 1]) : V.zuSpaet;
  const bis = vorabBis(faellig);
  const rechtzeitig = h <= bis;
  const absaetze = V.absaetze({
    betrag: euro(soll.betrag), datum: datumKurz(faellig), monat: T.monate[einzugsmonat - 1], iban: mandat.iban_kurz,
    glaeubigerId: d.bank.glaeubiger_id ?? '', referenz: mandat.referenz ?? '',
  });
  const anrede = m.ansprechperson ?? m.name;
  const absender = rolle.value && 'name' in rolle.value ? rolle.value.name : '';
  const betreff = V.betreff(datumKurz(faellig));
  const text = eigenerText ?? [`${V.betreffZeile}${betreff}`, '', V.anrede(anrede), '', ...absaetze.flatMap(a => [a, '']), V.gruss(absender, vereinName())].join('\n');
  const zeilen = text.split('\n');
  const mitBetreff = zeilen[0].startsWith(V.betreffZeile);
  const rumpf = (mitBetreff ? zeilen.slice(1) : zeilen).join('\n').replace(/^\n+/, '');
  const fehlt = form === 'brief' ? !m.strasse : !m.email;
  const bereit = !fehlt && Boolean(d.bank.glaeubiger_id);
  if (brief) {
    return <Brief titel={V.briefTitel} zurueck={{ klick: () => setBrief(false), text: V.zurueck }}
      an={{ name: m.name, ansprechperson: m.ansprechperson, strasse: m.strasse, plz: m.plz, ort: m.ort }}
      absaetze={absaetze.slice(0, 2).flatMap(a => a.split('\n'))} />;
  }
  const eintragen = async () => {
    const client = supabase();
    if (!client) return;
    setSendet(true);
    const e = await vorabEintragen(client, { mandat_id: mandat.id, betrag: soll.betrag, einzugsmonat, erster_einzug: faellig, mitgeteilt_am: h, form });
    setSendet(false);
    if (e === true) gehe(adresse(`beitraege/lauf/${monat}`)); else setFehler(V.fehler[e.fehler]);
  };
  return (
    <>
      {kopf}
      <section class="box" aria-labelledby="vorab-titel">
        <h2 id="vorab-titel">{V.box}</h2>
        {fehler && <div class="meldung fehler" role="alert"><Icon name="warnung" /><span>{fehler}</span></div>}
        <dl>
          <dt>{V.mitglied}</dt>
          <dd><b>{m.name}</b>{form === 'email' ? (m.email && <span class="unterzeile">{m.email}</span>) : (m.strasse && <span class="unterzeile">{m.strasse}, {m.plz} {m.ort}</span>)}</dd>
          <dt>{V.grund}</dt><dd>{grund}</dd>
          <dt>{V.einzug}</dt><dd>{datumKurz(faellig)} · {mandat.referenz} · {monatName}</dd>
        </dl>
        <fieldset class="feld"><legend>{V.form}<span class="pflicht"> *</span></legend>
          <div class="optionen">
            {/** @type {const} */ (['brief', 'email']).map(x => (
              <label class={form === x ? 'option an' : 'option'} key={x}><input type="radio" name="vorab-form" value={x} checked={form === x} onChange={() => setForm(x)} />{V.formen[x]}</label>
            ))}
          </div>
        </fieldset>
        {fehlt && <div class="kasten-warnung" role="status"><Icon name="warnung" /><span>{form === 'brief' ? V.keineAnschrift : V.keineEmail}</span></div>}
        <p class="leise klein-text">{rechtzeitig ? V.frist(datumKurz(bis), m.name) : V.zuSpaetFuerLauf(m.name)}</p>
        {form === 'email'
          ? <div class="knoepfe-reihe">
            <button type="button" class="knopf sekundaer" disabled={!bereit} onClick={() => navigator.clipboard?.writeText(text).then(() => setKopiert(true), () => setKopiert(false)) ?? setKopiert(false)}>{V.kopieren}</button>
            {bereit ? <a class="knopf sekundaer" href={`mailto:${encodeURIComponent(/** @type {string} */ (m.email))}?subject=${encodeURIComponent(mitBetreff ? zeilen[0].slice(V.betreffZeile.length) : betreff)}&body=${encodeURIComponent(rumpf)}`}><Icon name="post" />{V.emailOeffnen}</a>
              : <button type="button" class="knopf sekundaer" disabled><Icon name="post" />{V.emailOeffnen}</button>}
          </div>
          : <div class="knoepfe-reihe"><button type="button" class="knopf sekundaer" disabled={!bereit} onClick={() => setBrief(true)}><Icon name="drucken" />{V.briefDrucken}</button></div>}
        {kopiert !== null && <p class="leise klein-text" role="status">{kopiert ? V.kopiert : V.nichtKopiert}</p>}
        <div class="knoepfe-reihe"><button type="button" class="knopf primaer" disabled={!bereit || sendet} onClick={eintragen}><Icon name="ok" />{V.eintragen}</button></div>
      </section>
      {form === 'email' && (
        <div class="feld">
          <label for="vorab-text">{V.emailText}</label>
          <textarea id="vorab-text" class="emailtext" value={text} onInput={e => setEigenerText(e.currentTarget.value)} />
        </div>
      )}
    </>
  );
}
