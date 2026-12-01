/*
 * Beiträge → Mahnungen (Mockup B4, ADR 0016): Rückstände je Mitglied mit Stand der Mahnung und Hinweis zum
 * Ausschluss, Mahnung erstellen (Brief zum Drucken oder E-Mail-Text), als gemahnt eintragen, am Mitglied Mahnungen und
 * Hinweis „Ausschluss möglich“. Regeln und Listen aus js/daten/mahnungen.js; die Datenbank prüft dasselbe und die
 * Rechte. Die App versendet nichts und schließt nie selbst aus.
 * Satzung: § 4 Abs. 3–4, 9, § 5 Abs. 3
 */
import { Fragment } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { euro } from '../daten/beitraege.js';
import {
  fristVorschlag, ibanAnzeige, ladeBankverbindung, ladeMahndaten, mahnliste, mahnungEintragen, mahnzahlen, pruefeMahnung, schreibenStornieren,
} from '../daten/mahnungen.js';
import { ladeMitglied, ladeMitglieder, ladeNamen } from '../daten/mitglieder.js';
import { darfBeitraege, darfEintritt, darfMahnen, darfMahnungStornieren } from '../daten/rolle.js';
import { supabase } from '../daten/supabase.js';
import { posten } from '../daten/zahlungen.js';
import { ausschlussMoeglichAb, mahnbarAb } from '../regeln/beitrag.js';
import { adresse } from '../route.js';
import { Texte } from '../texte.js';
import { datumIso, datumKurz } from '../zeit.js';
import { Brief } from './brief.jsx';
import { gehe, rolle, vereinStatus } from './core.js';
import { Dialog, DFeld } from './dialog.jsx';
import { Icon } from './icons.jsx';
import { BeitraegeReiter, jahrText } from './zahlungen.jsx';

const M = Texte.mahnungen;
const S = M.schreiben;
const heute = () => datumIso(new Date());
/** @typedef {import('../daten/mahnungen.js').Mahnfall} Mahnfall */
/** @typedef {import('../daten/mahnungen.js').MahnPosten} MahnPosten */
/** @typedef {import('../daten/mahnungen.js').MahnungZeile} MahnungZeile */
/** @typedef {import('../daten/mitglieder.js').Mitglied} Mitglied */

/** „Dezember 2026 – November 2027“ aus dem Beginn eines Beitragsjahres @param {string} beginn */
function jahrLang(beginn) {
  const i = Number(beginn.slice(0, 4)) * 12 + Number(beginn.slice(5, 7)) - 1 + 11;
  const lang = Texte.beitraege.monate;
  return `${lang[Number(beginn.slice(5, 7)) - 1]} ${beginn.slice(0, 4)} – ${lang[i % 12]} ${Math.floor(i / 12)}`;
}

/** Fall eines Mitglieds laden (Rückstände, Mahnungen, Namen der Erfasser) @param {string} mitgliedId @param {string | null} endeAm */
async function ladeFall(mitgliedId, endeAm) {
  const client = supabase();
  if (!client) return null;
  const d = await ladeMahndaten(client, mitgliedId);
  if (!d) return null;
  const ids = [...new Set([mitgliedId, ...d.mahnungen.flatMap(m => [m.erfasst_von_mitglied, m.storniert_von_mitglied])].filter(x => x !== null))];
  const namen = await ladeNamen(client, /** @type {string[]} */ (ids));
  const h = heute();
  const fall = mahnliste(posten(d.sollstellungen, d.zahlungen, namen, h), d.mahnungen, new Map([[mitgliedId, endeAm]]), h)[0] ?? null;
  return { fall, mahnungen: d.mahnungen, namen };
}

/** Spalte „Mahnung“: letzte gültige Mahnung oder „noch nicht gemahnt“ @param {{ f: Mahnfall }} props */
function MahnStand({ f }) {
  if (!f.letzte) return <span class="marke warn">{M.nochNicht}</span>;
  return <>
    <span class="marke">{M.gemahnt(datumKurz(f.letzte.gemahnt_am))}</span>
    <span class="unterzeile">{M.formFrist(M.formen[f.letzte.form], datumKurz(f.letzte.frist_bis))}{f.ungemahnt ? ` · ${M.teilsNicht}` : ''}</span>
  </>;
}

/** Spalte „Ausschluss (§ 4 Abs. 3)“ @param {{ f: Mahnfall, h: string }} props */
function Ausschluss({ f, h }) {
  if (f.ausschlussMoeglich) return <><span class="marke fehler">{M.ausschluss}</span><span class="unterzeile">{M.moeglichSeit(datumKurz(/** @type {string} */ (f.ausschlussAb)))}</span></>;
  if (f.endeAm !== null && (f.ausschlussAb === null || f.ausschlussAb > f.endeAm)) {
    return <><span class="marke">{f.endeAm < h ? M.ausgetreten(datumKurz(f.endeAm)) : M.endet(datumKurz(f.endeAm))}</span><span class="unterzeile">{M.keinAusschluss}</span></>;
  }
  if (f.ausschlussAb) return <span class="unterzeile">{M.moeglichAb(datumKurz(f.ausschlussAb))}</span>;
  // noch nicht gemahnt: frühestens sechs Monate nach dem Einzug, und nur nach einer Mahnung
  const ab = ausschlussMoeglichAb(f.seit, mahnbarAb(f.seit));
  return <span class="unterzeile">{ab && ab > h ? M.fruehestens(datumKurz(ab)) : M.nurNachMahnung}</span>;
}

/** Knopf „Mahnen“ bzw. „Erneut mahnen“ oder ab wann gemahnt werden darf @param {{ f: Mahnfall }} props */
function MahnKnopf({ f }) {
  if (!darfMahnen(rolle.value, f.mitgliedId)) return null;
  if (!f.mahnbar) return <span class="unterzeile">{M.mahnbarAb(datumKurz(f.posten.map(p => p.mahnbarAb).sort()[0]))}</span>;
  return <a class="knopf sekundaer klein" href={adresse(`beitraege/mahnungen/${f.mitgliedId}`)} aria-label={M.mahnenFuer(f.name)}>
    <Icon name="post" />{f.letzte && !f.ungemahnt ? M.erneut : M.mahnen}</a>;
}

/** Beiträge → Mahnungen (Mockup B4, S1, S7) */
export function Mahnliste() {
  const [stand, setStand] = useState(/** @type {Mahnfall[] | null | 'laedt'} */ ('laedt'));
  useEffect(() => {
    const client = supabase();
    if (!client) { setStand(null); return; }
    Promise.all([ladeMahndaten(client), ladeMitglieder(client, heute())]).then(([d, m]) => {
      if (!d || !m) { setStand(null); return; }
      const h = heute();
      const namen = new Map(m.map(x => [x.id, x.name]));
      setStand(mahnliste(posten(d.sollstellungen, d.zahlungen, namen, h), d.mahnungen, new Map(m.map(x => [x.id, x.ausgetreten_am])), h));
    });
  }, []);
  const Z = Texte.zahlungen;
  const kopf = <>
    <div class="pfad">{Z.pfad} › {Z.titel} › {Z.reiter.mahnungen}</div>
    <div class="seitentitel"><h1>{Z.titel}</h1></div>
    <BeitraegeReiter aktiv="mahnungen" />
  </>;
  if (stand === 'laedt') return <>{kopf}<p class="leise" role="status">{M.laedt}</p></>;
  if (stand === null) return <>{kopf}<div class="meldung fehler" role="alert"><Icon name="warnung" /><span>{M.ladeFehler}</span></div></>;
  const h = heute();
  const k = mahnzahlen(stand);
  const darf = darfBeitraege(rolle.value);
  return (
    <>
      {kopf}
      <div class="kacheln">
        <div class="kachel"><span class="bez">{M.rueckstand}</span><span class="wert">{euro(k.offen)}</span><span class="bez">{M.rueckstandText(k.mitglieder)}</span></div>
        <div class="kachel"><span class="bez">{M.ungemahnt}</span><span class="wert">{k.ungemahnt}</span><span class="bez">{M.ungemahntText}</span></div>
        <div class="kachel"><span class="bez">{M.ausschluss}</span><span class="wert">{k.ausschluss}</span><span class="bez">{M.ausschlussText}</span></div>
      </div>
      {stand.length === 0 ? <p class="leise">{M.keine}</p> : <>
        <table class="tabelle nur-breit-tabelle mahnliste">
          <thead><tr>
            {Object.entries(M.spalten).map(([key, s]) => <th scope="col" class={key === 'offen' ? 'betrag' : undefined} key={key}>{s}</th>)}
            {darf && <th scope="col"><span class="unsichtbar">{M.aktion}</span></th>}
          </tr></thead>
          <tbody>
            {stand.map(f => (
              <tr key={f.mitgliedId}>
                <th scope="row"><a class="name" href={adresse(`mitglieder/${f.mitgliedId}`)}>{f.name}</a></th>
                <td class="jahr">{f.posten.map(p => <span class="block" key={p.posten.sollstellung.id}>{jahrText(p.posten.sollstellung.beitragsjahr_beginn)}
                  <small>{M.seit(datumKurz(p.posten.sollstellung.einzug_am), p.posten.monate)}{p.posten.bezahlt > 0 ? ` · ${M.teilweise}` : ''}</small></span>)}</td>
                <td class="betrag"><b>{euro(f.offen)}</b></td>
                <td class="stand"><MahnStand f={f} /></td>
                <td class="stand"><Ausschluss f={f} h={h} /></td>
                {darf && <td><MahnKnopf f={f} /></td>}
              </tr>
            ))}
            <tr class="summe"><td colSpan={2}>{M.summe(k.mitglieder)}</td><td class="betrag">{euro(k.offen)}</td><td colSpan={darf ? 3 : 2} /></tr>
          </tbody>
        </table>
        <ul class="karten nur-schmal-karten">
          {stand.map(f => (
            <li class="mkarte" key={f.mitgliedId}>
              <span class="oben"><a class="name" href={adresse(`mitglieder/${f.mitgliedId}`)}>{f.name}</a><b class="betrag">{euro(f.offen)}</b></span>
              <span class="stand">{f.ausschlussMoeglich ? <span class="marke fehler">{M.ausschluss}</span> : !f.letzte ? <span class="marke warn">{M.nochNicht}</span> : null}</span>
              <span class="unterzeile">{M.seit(datumKurz(f.seit), f.monate)}{f.letzte ? ` · ${M.gemahnt(datumKurz(f.letzte.gemahnt_am))}` : ''}</span>
              {darf && <MahnKnopf f={f} />}
            </li>
          ))}
        </ul>
      </>}
      <p class="leise klein-text">{M.hinweis(datumKurz(h))}</p>
      {!darf && <p class="leise klein-text">{M.nurLesen}</p>}
    </>
  );
}

/**
 * Inhalt des Schreibens nach der Anrede (Mockup B4, S2/S3): Tabelle, Betrag und Frist, Bankverbindung, Hinweise.
 * @param {{ gewaehlt: MahnPosten[], frist: string, name: string, iban: string | null, empfaenger: string }} props
 */
function MahnInhalt({ gewaehlt, frist, name, iban, empfaenger }) {
  const summe = gewaehlt.reduce((s, p) => s + p.posten.offen, 0);
  return <>
    <p>{S.einleitung}</p>
    <table class="brief-tabelle">
      <thead><tr><th scope="col">{S.spalten.jahr}</th><th scope="col">{S.spalten.seit}</th><th scope="col" class="betrag">{S.spalten.offen}</th></tr></thead>
      <tbody>{gewaehlt.map(p => <tr key={p.posten.sollstellung.id}><td>{jahrLang(p.posten.sollstellung.beitragsjahr_beginn)}</td>
        <td>{datumKurz(p.posten.sollstellung.einzug_am)}</td><td class="betrag">{euro(p.posten.offen)}</td></tr>)}</tbody>
    </table>
    <p>{S.bitte[0]}<b>{euro(summe)}</b>{S.bitte[1]}<b>{frist ? datumKurz(frist) : '…'}</b>{S.bitte[2]}</p>
    <div class="bank">
      <span>{S.empfaenger}</span><span>{empfaenger}</span>
      <span>{S.iban}</span><span>{iban ? ibanAnzeige(iban) : S.ibanLeer}</span>
      <span>{S.zweck}</span><span>{zweck(gewaehlt, name)}</span>
    </div>
    <p>{S.gegenstandslos}</p>
    <p class="hinweis-satzung">{S.satzung}</p>
  </>;
}

/** Verwendungszweck @param {MahnPosten[]} gewaehlt @param {string} name */
const zweck = (gewaehlt, name) => S.zweckText(gewaehlt.map(p => jahrText(p.posten.sollstellung.beitragsjahr_beginn)).join(', '), name);

/**
 * E-Mail-Text (Mockup B4, S4)
 * @param {{ gewaehlt: MahnPosten[], frist: string, name: string, anrede: string, iban: string | null, empfaenger: string, verein: string }} a
 */
function emailText({ gewaehlt, frist, name, anrede, iban, empfaenger, verein }) {
  const summe = gewaehlt.reduce((s, p) => s + p.posten.offen, 0);
  return [
    `${S.betreffZeile}${S.betreff}`, '',
    Texte.brief.anrede(anrede), '',
    S.einleitung.replace(/:$/, '.'),
    ...gewaehlt.map(p => S.zeileEmail(jahrLang(p.posten.sollstellung.beitragsjahr_beginn), datumKurz(p.posten.sollstellung.einzug_am), euro(p.posten.offen))), '',
    S.bitteEmail(euro(summe), datumKurz(frist)), empfaenger, `${S.iban} ${iban ? ibanAnzeige(iban) : S.ibanLeer}`, `${S.zweck}: ${zweck(gewaehlt, name)}`, '',
    S.gegenstandslosEmail, '', S.satzung, '', S.grussEmail(verein),
  ].join('\n');
}

/** Beiträge → Mahnungen → Mahnung erstellen (Mockup B4, S2–S5) @param {{ mitgliedId: string }} props */
export function MahnungErstellen({ mitgliedId }) {
  const [stand, setStand] = useState(/** @type {{ m: Mitglied, fall: Mahnfall | null, bank: { iban: string | null, kontoinhaber: string | null } | null } | null | 'laedt' | 'unbekannt'} */ ('laedt'));
  const h = heute();
  const [gewaehlt, setGewaehlt] = useState(/** @type {Set<string> | null} */ (null));
  const [frist, setFrist] = useState(fristVorschlag(h));
  const [form, setForm] = useState(/** @type {'brief' | 'email'} */ ('brief'));
  const [eigenerText, setEigenerText] = useState(/** @type {string | null} */ (null));
  const [ansicht, setAnsicht] = useState(/** @type {'formular' | 'brief'} */ ('formular'));
  const [eintragen, setEintragen] = useState(false);
  const [kopiert, setKopiert] = useState(/** @type {boolean | null} */ (null));
  useEffect(() => {
    const client = supabase();
    if (!client) { setStand(null); return; }
    (async () => {
      const m = await ladeMitglied(client, mitgliedId, heute());
      if (m === null || m === 'unbekannt') { setStand(m); return; }
      const [f, bank] = await Promise.all([ladeFall(mitgliedId, m.ausgetreten_am), ladeBankverbindung(client)]);
      if (!f) { setStand(null); return; }
      setStand({ m, fall: f.fall, bank });
      setGewaehlt(new Set((f.fall?.posten ?? []).filter(p => heute() >= p.mahnbarAb).map(p => p.posten.sollstellung.id)));
      if (!m.strasse && m.email) setForm('email');
    })();
  }, [mitgliedId]);
  const Z = Texte.zahlungen;
  const name = stand && typeof stand === 'object' ? stand.m.name : '';
  const kopf = <>
    <div class="pfad"><a href={adresse('beitraege')}>{Z.titel}</a> › <a href={adresse('beitraege/mahnungen')}>{Z.reiter.mahnungen}</a>{name && ` › ${name}`}</div>
    <div class="seitentitel"><h1>{M.erstellen}</h1></div>
  </>;
  if (stand === 'laedt') return <>{kopf}<p class="leise" role="status">{M.laedt}</p></>;
  if (stand === null) return <>{kopf}<div class="meldung fehler" role="alert"><Icon name="warnung" /><span>{M.ladeFehler}</span></div></>;
  if (!darfMahnen(rolle.value, mitgliedId)) return <>{kopf}<p>{M.keinRecht}</p></>;
  if (stand === 'unbekannt' || !stand.fall) return <>{kopf}<p>{M.nichtsMahnbar}</p></>;
  const { m, fall, bank } = stand;
  const auswahl = fall.posten.filter(p => gewaehlt?.has(p.posten.sollstellung.id));
  const v = vereinStatus.value.zustand === 'verbunden' ? vereinStatus.value.verein : null;
  const verein = v?.name ?? Texte.verein;
  const empfaenger = bank?.kontoinhaber ?? verein;
  const iban = bank?.iban ?? null;
  const fristFehler = pruefeMahnung({ gemahnt_am: h, frist_bis: frist, form }, auswahl, h).frist_bis;
  const fehlt = form === 'brief' ? !m.strasse : !m.email;
  const bereit = auswahl.length > 0 && !fristFehler && !fehlt;
  const anrede = m.ansprechperson ?? m.name;
  const text = eigenerText ?? emailText({ gewaehlt: auswahl, frist, name: m.name, anrede, iban, empfaenger, verein });
  const inhalt = <MahnInhalt gewaehlt={auswahl} frist={frist} name={m.name} iban={iban} empfaenger={empfaenger} />;
  if (ansicht === 'brief') {
    return <Brief titel={S.titel} zurueck={{ klick: () => setAnsicht('formular'), text: M.zurueck }} hinweis={M.briefHinweis}
      an={{ name: m.name, ansprechperson: m.ansprechperson, strasse: m.strasse, plz: m.plz, ort: m.ort }} absaetze={[]}>
      {inhalt}<p>{S.gruss}</p>
    </Brief>;
  }
  /** @param {string} id */
  const umschalten = id => {
    const neu = new Set(gewaehlt);
    if (neu.has(id)) neu.delete(id); else neu.add(id);
    setGewaehlt(neu);
    setEigenerText(null);
  };
  const zeilen = text.split('\n');
  const betreff = zeilen[0].startsWith(S.betreffZeile) ? zeilen[0].slice(S.betreffZeile.length) : S.betreff;
  const rumpf = (zeilen[0].startsWith(S.betreffZeile) ? zeilen.slice(1) : zeilen).join('\n').replace(/^\n+/, '');
  return (
    <>
      {kopf}
      <div class="zweispaltig">
        <section class="box" aria-labelledby="mahnung-titel"><h2 id="mahnung-titel">{M.mahnung}</h2>
          <dl>
            <dt>{M.mitglied}</dt>
            <dd><b>{m.name}</b>{form === 'brief' ? (m.strasse ? <span class="unterzeile">{m.strasse}, {m.plz} {m.ort}</span> : null) : (m.email ? <span class="unterzeile">{m.email}</span> : null)}</dd>
          </dl>
          {fehlt && <div class="kasten-warnung" role="status"><Icon name="warnung" /><span>{form === 'brief' ? M.keineAnschrift : M.keineEmail}</span></div>}
          <fieldset class="feld"><legend>{M.jahre}<span class="pflicht"> *</span></legend>
            <div class="optionen spalte">
              {fall.posten.map(p => {
                const id = p.posten.sollstellung.id;
                const zuFrueh = h < p.mahnbarAb;
                return <label class={gewaehlt?.has(id) ? 'option an' : 'option'} key={id}>
                  <input type="checkbox" checked={gewaehlt?.has(id) ?? false} disabled={zuFrueh} onChange={() => umschalten(id)} />
                  {jahrText(p.posten.sollstellung.beitragsjahr_beginn)} · {euro(p.posten.offen)}{zuFrueh ? ` · ${M.mahnbarAb(datumKurz(p.mahnbarAb))}` : ''}
                </label>;
              })}
            </div>
            {auswahl.length === 0 && <span class="fehlertext"><Icon name="warnung" />{M.fehlerJahre}</span>}
          </fieldset>
          <div class="feld">
            <label for="mahnung-frist">{M.frist}<span class="pflicht"> *</span></label>
            <input id="mahnung-frist" type="date" min={h} value={frist} aria-invalid={fristFehler ? 'true' : undefined} aria-describedby="mahnung-frist-hilfe"
              onInput={e => { setFrist(e.currentTarget.value); setEigenerText(null); }} />
            {fristFehler ? <span class="fehlertext" id="mahnung-frist-hilfe"><Icon name="warnung" />{M.fehlerFrist[fristFehler === 'vorMahnung' ? 'vorMahnung' : fristFehler === 'fehlt' ? 'fehlt' : 'format']}</span>
              : <span class="hilfe" id="mahnung-frist-hilfe">{M.fristHilfe}</span>}
          </div>
          <fieldset class="feld"><legend>{M.form}<span class="pflicht"> *</span></legend>
            <div class="optionen">
              {/** @type {const} */ (['brief', 'email']).map(x => (
                <label class={form === x ? 'option an' : 'option'} key={x}><input type="radio" name="mahnung-form" value={x} checked={form === x} onChange={() => setForm(x)} />{M.formen[x]}</label>
              ))}
            </div>
          </fieldset>
          <p class="leise klein-text">{form === 'brief' ? M.erstSenden : M.keinVersand}</p>
          {!iban && <p class="leise klein-text">{M.keineIban}</p>}
          {form === 'brief'
            ? <div class="knoepfe-reihe">
              <button type="button" class="knopf sekundaer" disabled={!bereit} onClick={() => setAnsicht('brief')}><Icon name="drucken" />{M.briefDrucken}</button>
              <button type="button" class="knopf primaer" disabled={!bereit} onClick={() => setEintragen(true)}><Icon name="ok" />{M.eintragen}</button>
            </div>
            : <>
              <div class="knoepfe-reihe">
                <button type="button" class="knopf sekundaer" disabled={!bereit} onClick={() => navigator.clipboard?.writeText(text).then(() => setKopiert(true), () => setKopiert(false)) ?? setKopiert(false)}>{M.kopieren}</button>
                {bereit ? <a class="knopf sekundaer" href={`mailto:${encodeURIComponent(/** @type {string} */ (m.email))}?subject=${encodeURIComponent(betreff)}&body=${encodeURIComponent(rumpf)}`}><Icon name="post" />{M.emailOeffnen}</a>
                  : <button type="button" class="knopf sekundaer" disabled><Icon name="post" />{M.emailOeffnen}</button>}
              </div>
              {kopiert !== null && <p class="leise klein-text" role="status">{kopiert ? M.kopiert : M.nichtKopiert}</p>}
              <div class="knoepfe-reihe"><button type="button" class="knopf primaer" disabled={!bereit} onClick={() => setEintragen(true)}><Icon name="ok" />{M.eintragen}</button></div>
            </>}
        </section>
        {form === 'brief'
          ? <section class="vorschau-brief" aria-labelledby="vorschau-titel"><h3 id="vorschau-titel">{M.vorschau}</h3><b>{S.titel}</b>
            <p>{Texte.brief.anrede(anrede)}</p>{inhalt}</section>
          : <div class="feld">
            <label for="mahnung-text">{M.emailText}</label>
            <textarea id="mahnung-text" class="emailtext" value={text} onInput={e => setEigenerText(e.currentTarget.value)} />
          </div>}
      </div>
      {eintragen && <EintragenDialog fall={fall} gewaehlt={auswahl} frist={frist} form={form}
        fertig={ok => { setEintragen(false); if (ok) gehe(adresse('beitraege/mahnungen')); }} />}
    </>
  );
}

/**
 * Als gemahnt eintragen (Mockup B4, S5): Datum (nicht in der Zukunft, frühestens 4 Wochen nach Einzug) und ab wann ein
 * Ausschluss möglich wäre.
 * @param {{ fall: Mahnfall, gewaehlt: MahnPosten[], frist: string, form: 'brief' | 'email', fertig: (ok: boolean) => void }} props
 */
function EintragenDialog({ fall, gewaehlt, frist, form, fertig }) {
  const D = M.dialog;
  const h = heute();
  const [am, setAm] = useState(h);
  const [fehler, setFehler] = useState(/** @type {string | null} */ (null));
  const [sendet, setSendet] = useState(false);
  const p = pruefeMahnung({ gemahnt_am: am, frist_bis: frist, form }, gewaehlt, h);
  const frueh = gewaehlt.map(x => x.mahnbarAb).sort().pop() ?? h;
  // ab wann ein Ausschluss möglich wäre: früheste gültige Mahnung je Beitragsjahr zählt (ADR 0016)
  const ab = p.gemahnt_am ? null : gewaehlt
    .map(x => ({ ab: ausschlussMoeglichAb(x.posten.sollstellung.einzug_am, x.gemahntAm && x.gemahntAm < am ? x.gemahntAm : am), einzug: x.posten.sollstellung.einzug_am }))
    .filter(x => x.ab !== null).sort((a, b) => String(a.ab).localeCompare(String(b.ab)))[0];
  const amFehler = p.gemahnt_am === 'zuFrueh' ? D.fehler.zuFrueh(datumKurz(frueh)) : p.gemahnt_am ? D.fehler[p.gemahnt_am === 'vorMahnung' ? 'format' : p.gemahnt_am] : null;
  return (
    <Dialog titel={D.titel} id="eintragen-titel" knopf={D.knopf} fehler={fehler} sendet={sendet} gesperrt={Object.keys(p).length > 0} fertig={fertig}
      absenden={async () => {
        const client = supabase();
        if (!client || Object.keys(p).length > 0) return;
        setSendet(true);
        const e = await mahnungEintragen(client, { sollstellungen: gewaehlt.map(x => x.posten.sollstellung.id), gemahnt_am: am, form, frist_bis: frist });
        setSendet(false);
        if (e === true) fertig(true); else setFehler(M.fehler[e.fehler]);
      }}>
      <div class="zeile"><span>{M.mitglied}</span><span><b>{fall.name}</b></span></div>
      <div class="zeile"><span>{M.jahre}</span><span>{gewaehlt.map(x => `${jahrText(x.posten.sollstellung.beitragsjahr_beginn)} · ${euro(x.posten.offen)} ${D.offen}`).join('; ')}</span></div>
      <div class="zeile"><span>{M.frist}</span><span>{datumKurz(frist)} · {M.formen[form]}</span></div>
      <DFeld id="mahnung-am" label={D.am} pflicht hilfe={amFehler ? undefined : D.amHilfe}>
        <input id="mahnung-am" type="date" min={frueh} max={h} value={am} aria-invalid={amFehler ? 'true' : undefined}
          aria-describedby={amFehler ? 'mahnung-am-fehler' : 'mahnung-am-hilfe'} onInput={e => setAm(e.currentTarget.value)} />
        {amFehler && <span class="fehlertext" id="mahnung-am-fehler"><Icon name="warnung" />{amFehler}</span>}
      </DFeld>
      {p.frist_bis && <div class="meldung fehler" role="alert"><Icon name="warnung" /><span>{M.fehlerFrist[p.frist_bis === 'vorMahnung' ? 'vorMahnung' : 'format']}</span></div>}
      {ab && ab.ab && <div class="vorschau" role="status">{fall.endeAm !== null && ab.ab > fall.endeAm
        ? D.keinAusschluss(datumKurz(fall.endeAm)) : D.ausschlussAb(datumKurz(ab.ab), datumKurz(ab.einzug))}</div>}
    </Dialog>
  );
}

/** Fall eines Mitglieds laden (für Hinweis und Box) @param {string} mitgliedId @param {string | null} endeAm */
function useFall(mitgliedId, endeAm) {
  const [stand, setStand] = useState(/** @type {Awaited<ReturnType<typeof ladeFall>> | 'laedt'} */ ('laedt'));
  const laden = () => { ladeFall(mitgliedId, endeAm).then(setStand); };
  useEffect(laden, [mitgliedId, endeAm]);
  return /** @type {const} */ ([stand, laden]);
}

/**
 * Hinweis „Ausschluss möglich“ oben am Mitglied (Mockup B4, S6) – nur Hinweis; ausschließen kann nur der Vorstand.
 * Satzung: § 4 Abs. 3–4
 * @param {{ m: Mitglied }} props
 */
export function AusschlussHinweis({ m }) {
  const [stand] = useFall(m.id, m.ausgetreten_am);
  if (stand === 'laedt' || !stand?.fall?.ausschlussMoeglich) return null;
  const p = /** @type {MahnPosten} */ (stand.fall.posten.find(x => x.ausschlussMoeglich));
  return (
    <div class="kasten-warnung ausschluss" role="status"><Icon name="warnung" />
      <span><b>{M.warnTitel}</b> {M.warnText(datumKurz(/** @type {string} */ (p.gemahntAm)), euro(p.posten.offen), datumKurz(p.posten.sollstellung.einzug_am))}
        {darfEintritt(rolle.value) && <span class="knoepfe"><button type="button" class="knopf sekundaer klein"
          onClick={() => { const z = document.getElementById('ende-titel-abschnitt'); z?.scrollIntoView({ block: 'start' }); z?.closest('section')?.querySelector('button')?.focus(); }}>{M.zumEnde}</button></span>}
      </span>
    </div>
  );
}

/**
 * Mahnungen am Mitglied (Mockup B4, S6) – im Kasten „Beitrag“: Schreiben mit Datum, Form, Frist, Storno; Mahnen.
 * @param {{ m: Mitglied }} props
 */
export function MahnungenAmMitglied({ m }) {
  const [stand, laden] = useFall(m.id, m.ausgetreten_am);
  const [storno, setStorno] = useState(/** @type {MahnungZeile | null} */ (null));
  if (stand === 'laedt' || stand === null) return null;
  // je Schreiben eine Zeile (gleiche schreiben_id), neueste zuerst
  const schreiben = [...new Map(stand.mahnungen.map(x => [x.schreiben_id, x])).values()]
    .sort((a, b) => b.gemahnt_am.localeCompare(a.gemahnt_am) || b.erfasst_am.localeCompare(a.erfasst_am));
  const darfStorno = darfMahnungStornieren(rolle.value, m.id);
  const f = stand.fall;
  if (schreiben.length === 0 && !f) return null;
  const name = (/** @type {string | null} */ id) => id ? stand.namen.get(id) ?? '' : Texte.zahlungen.administrator;
  return (
    <div class="mahnungen-am-mitglied">
      {schreiben.length > 0 && <dl>
        {schreiben.map(x => <Fragment key={x.schreiben_id}><dt>{M.amMitglied}</dt><dd class={x.storniert_am ? 'storniert' : undefined}>
          {M.eintrag(datumKurz(x.gemahnt_am), M.formen[x.form], datumKurz(x.frist_bis))}
          <span class="unterzeile">{M.eingetragenVon(name(x.erfasst_von_mitglied))}</span>
          {x.storniert_am ? <span class="marke">{M.storniert(x.storno_grund ?? '')}</span>
            : darfStorno && <button type="button" class="knopf sekundaer klein" onClick={() => setStorno(x)}>{M.stornieren}</button>}
        </dd></Fragment>)}
      </dl>}
      {f && darfMahnen(rolle.value, m.id) && f.mahnbar && <div class="knoepfe-reihe">
        <a class="knopf sekundaer klein" href={adresse(`beitraege/mahnungen/${m.id}`)}><Icon name="post" />{f.letzte && !f.ungemahnt ? M.erneut : M.mahnen}</a>
      </div>}
      {storno && <StornoDialog x={storno} fertig={ok => { setStorno(null); if (ok) laden(); }} />}
    </div>
  );
}

/**
 * Mahnung (ganzes Schreiben) stornieren: nur Fehleingaben, mit Grund.
 * @param {{ x: MahnungZeile, fertig: (ok: boolean) => void }} props
 */
function StornoDialog({ x, fertig }) {
  const T = M.storno;
  const [grund, setGrund] = useState('');
  const [fehler, setFehler] = useState(/** @type {string | null} */ (null));
  const [sendet, setSendet] = useState(false);
  const ok = grund.trim().length > 0 && grund.trim().length <= 200;
  return (
    <Dialog titel={T.titel} id="mahnung-storno-titel" knopf={T.knopf} fehler={fehler} sendet={sendet} gesperrt={!ok} fertig={fertig}
      absenden={async () => {
        const client = supabase();
        if (!client || !ok) return;
        setSendet(true);
        const e = await schreibenStornieren(client, x.schreiben_id, grund);
        setSendet(false);
        if (e === true) fertig(true); else setFehler(M.fehler[e.fehler]);
      }}>
      <div class="zeile"><span>{M.amMitglied}</span><span>{M.eintrag(datumKurz(x.gemahnt_am), M.formen[x.form], datumKurz(x.frist_bis))}</span></div>
      <p class="klein-text">{T.text}</p>
      <DFeld id="mahnung-storno-grund" label={T.grund} pflicht hilfe={T.grundHilfe}>
        <textarea id="mahnung-storno-grund" maxLength={200} aria-describedby="mahnung-storno-grund-hilfe" value={grund} onInput={e => setGrund(e.currentTarget.value)} />
      </DFeld>
    </Dialog>
  );
}
