/*
 * Kasse (K1b, Mockup K1, ADR 0018): Kontostände, Buchungen eines Geschäftsjahres mit Filter und Summen, Buchung
 * erfassen, Umbuchung, Buchung ansehen und stornieren, Konten und Kategorien pflegen. Buchen nur der Kassenwart (F29);
 * Vorstand und Administrator lesen. Regeln aus js/regeln/kasse.js; die Datenbank prüft dasselbe und die Rechte.
 * Satzung: § 1 Abs. 4, § 3, § 7 Abs. 2
 */
import { useEffect, useState } from 'preact/hooks';
import { offeneAuslagen } from '../daten/auslagen.js';
import { zuordnen } from '../daten/zweckbindung.js';
import { zuordnen as projektZuordnen } from '../daten/projekte.js';
import { centAus, euro } from '../daten/beitraege.js';
import {
  buchen, kategorieAendern, kategorieAnlegen, kategorieLoeschen, kontoEinrichten, kontoSpeichern, ladeBuchung, ladeKasse, passendeKategorien, pruefeBuchung, stornieren,
  umbuchen,
} from '../daten/kasse.js';
import { ladeNamen } from '../daten/mitglieder.js';
import { darfBuchen } from '../daten/rolle.js';
import { supabase } from '../daten/supabase.js';
import { BEREICHE, belegFehlt, geschaeftsjahr, seite, stornoHindernis, storniert, summen } from '../regeln/kasse.js';
import { adresse } from '../route.js';
import { Texte } from '../texte.js';
import { datumIso, datumKurz } from '../zeit.js';
import { rolle } from './core.js';
import { AuslageSeite, AuslagenSeite } from './auslagen.jsx';
import { BudgetHinweis, BudgetUebersicht } from './buchungsbudget.jsx';
import { FuerProjekt } from './projekte.jsx';
import { AusZweckbindung, FreiKachel, restVon, ZweckbindungenSeite, ZweckbindungSeite } from './zweckbindungen.jsx';
import { AbschlussHinweis, datumSperre, JahresrechnungSeite, useAbschluesse } from './jahresabschluss.jsx';
import { KassenpruefungSeite, PruefungAnBuchung, RueckfragenHinweis } from './kassenpruefung.jsx';
import { aufraeumen, BelegeAnBuchung, belegeHochladen, BelegWahl, belegWahlFehler, EigenbelegSeite } from './belege.jsx';
import { Dialog, DFeld } from './dialog.jsx';
import { SpendeAnBuchung } from './spenden.jsx';
import { Icon } from './icons.jsx';

const K = Texte.kasse;
const heute = () => datumIso(new Date());
/** @typedef {import('../daten/kasse.js').Buchung} Buchung */
/** @typedef {import('../daten/kasse.js').Konto} Konto */
/** @typedef {import('../daten/kasse.js').Kategorie} Kategorie */
/** @typedef {NonNullable<Awaited<ReturnType<typeof ladeKasse>>>} Daten */

/** Betrag mit Vorzeichen („+ 63,50 €“, „− 18,40 €“) @param {number} cent */
const mitVorzeichen = cent => `${cent < 0 ? '−' : '+'} ${euro(Math.abs(cent))}`;

/** @param {{ unter?: string }} props */
export function Kasse({ unter }) {
  if (unter === 'konten') return <KontenSeite />;
  if (unter === 'auslagen') return <AuslagenSeite />;
  if (unter === 'zweckbindungen') return <ZweckbindungenSeite />;
  if (unter === 'jahresrechnung') return <JahresrechnungSeite />;
  if (unter === 'pruefung') return <KassenpruefungSeite />;
  const zb = unter?.match(/^zweckbindung\/([^/]+)$/);
  if (zb) return <ZweckbindungSeite key={zb[1]} id={zb[1]} />;
  const au = unter?.match(/^auslage\/([^/]+)$/);
  if (au) return <AuslageSeite key={au[1]} id={au[1]} />;
  if (unter === 'eigenbeleg') return <EigenbelegSeite />;
  const e = unter?.match(/^buchung\/([^/]+)\/eigenbeleg$/);
  if (e) return <EigenbelegSeite key={e[1]} id={e[1]} />;
  const b = unter?.match(/^buchung\/([^/]+)$/);
  if (b) return <BuchungSeite key={b[1]} id={b[1]} />;
  return <BuchungenSeite />;
}

/** Reiter der Kasse; „Auslagen“ mit Zahl offener Anträge (K4b), „Zweckbindungen“ (K5b), „Jahresrechnung“ (K6b), „Kassenprüfung“ (K7b) @param {{ aktiv: 'buchungen' | 'auslagen' | 'zweck' | 'jahr' | 'pruefung' | 'konten' }} props */
export function Reiter({ aktiv }) {
  const [offen, setOffen] = useState(/** @type {number | null} */ (null));
  useEffect(() => {
    const client = supabase();
    if (client) offeneAuslagen(client).then(setOffen);
  }, []);
  return (
    <nav class="reiter" aria-label={K.titel}>
      <a href={adresse('kasse')} aria-current={aktiv === 'buchungen' ? 'page' : undefined}>{K.reiter.buchungen}</a>
      <a href={adresse('kasse/auslagen')} aria-current={aktiv === 'auslagen' ? 'page' : undefined}>{K.reiter.auslagen}{offen ? <span class="zahl">{K.offen(offen)}</span> : null}</a>
      <a href={adresse('kasse/zweckbindungen')} aria-current={aktiv === 'zweck' ? 'page' : undefined}>{K.reiter.zweck}</a>
      <a href={adresse('kasse/jahresrechnung')} aria-current={aktiv === 'jahr' ? 'page' : undefined}>{K.reiter.jahr}</a>
      <a href={adresse('kasse/pruefung')} aria-current={aktiv === 'pruefung' ? 'page' : undefined}>{K.reiter.pruefung}</a>
      <a href={adresse('kasse/konten')} aria-current={aktiv === 'konten' ? 'page' : undefined}>{K.reiter.konten}</a>
    </nav>
  );
}

/** Meldung oben @param {{ m: { ok: boolean, text: string } | null }} props */
export function Meldung({ m }) {
  if (!m) return null;
  return <div class={m.ok ? 'meldung ok' : 'meldung fehler'} role={m.ok ? 'status' : 'alert'}><Icon name={m.ok ? 'ok' : 'warnung'} /><span>{m.text}</span></div>;
}

/** Kassen-Daten eines Jahres laden @param {number} jahr */
function useKasse(jahr) {
  const [d, setD] = useState(/** @type {Daten | null | 'laedt'} */ ('laedt'));
  const laden = () => {
    const client = supabase();
    if (!client) { setD(null); return; }
    setD('laedt');
    ladeKasse(client, jahr).then(setD);
  };
  useEffect(laden, [jahr]);
  return /** @type {const} */ ([d, laden]);
}

/** Kacheln: Kontostände und Ergebnis des Geschäftsjahres @param {{ d: Daten, jahr: number }} props */
function Kacheln({ d, jahr }) {
  const s = summen(d.buchungen, new Map(d.kategorien.map(k => [k.id, k.bereich])));
  return (
    <div class="kacheln konten-kacheln">
      {d.konten.map(k => (
        <div class="kachel" key={k.id}>
          <span class="bez"><Icon name={k.art === 'giro' ? 'bank' : 'kasse'} />{k.bezeichnung}</span>
          <span class={(d.staende.get(k.id) ?? 0) < 0 ? 'wert minus' : 'wert'}>{euro(d.staende.get(k.id) ?? k.anfangsbestand)}</span>
          <span class="bez">{k.hinweis ?? K.standAm(datumKurz(heute()))}</span>
        </div>
      ))}
      <FreiKachel />
      <div class="kachel nur-breit">
        <span class="bez">{K.geschaeftsjahr(jahr)}</span>
        <span class="wert">{mitVorzeichen(s.ergebnis)}</span>
        <span class="bez">{K.einAus(euro(s.einnahmen), euro(s.ausgaben))}</span>
      </div>
    </div>
  );
}

/** Hinweis, solange ein Konto nicht eingerichtet ist (Zahlungen buchen dann noch nicht) @param {{ konten: Konto[] }} props */
function Einrichten({ konten }) {
  const offen = konten.filter(k => !k.eingerichtet_am);
  if (offen.length === 0) return null;
  return (
    <div class="kasten-warnung" role="status"><Icon name="warnung" />
      <span><b>{K.nichtEingerichtet}</b> {K.einrichtenHinweis(offen.map(k => k.bezeichnung).join(', '))}
        {darfBuchen(rolle.value) && <> <a href={adresse('kasse/konten')}>{K.einrichten}</a></>}</span>
    </div>
  );
}

/**
 * Hinweis zur Herkunft bzw. zum Storno einer Buchung; „Beleg fehlt“ bei Ausgaben ohne gültigen Beleg (nicht storniert).
 * @param {{ b: Buchung, alle: Buchung[], belege?: Map<string, { rueckzug_freigegeben_am: string | null }[]>, zu?: boolean }} props zu: Jahr abgeschlossen
 */
function Herkunft({ b, alle, belege, zu }) {
  if (b.art === 'storno') {
    const o = alle.find(x => x.id === b.storno_von);
    return <>{zu && <span class="marke info"><Icon name="schloss" />{K.jahr.gesperrtMarke}</span>}<span class="herkunft">{o ? K.stornoZu(o.nummer) : K.detail.arten.storno}</span></>;
  }
  return <>
    {zu && <span class="marke info"><Icon name="schloss" />{K.jahr.gesperrtMarke}</span>}
    {storniert(b, alle) && <span class="marke">{K.storniert}</span>}
    {belege && !zu && !storniert(b, alle) && belegFehlt(b, belege.get(b.id) ?? []) && <span class="marke warn">{K.belege.fehlt}</span>}
    {b.zahlung_id && <span class="herkunft">{K.ausZahlung}</span>}
    {b.lauf_id && <span class="herkunft">{K.ausLauf}</span>}
    {b.lastschrift_id && <span class="herkunft">{K.ausRuecklastschrift}</span>}
  </>;
}

/** Kasse → Buchungen (Mockup K1, S1, S7, S8) */
function BuchungenSeite() {
  const [jahr, setJahr] = useState(geschaeftsjahr(heute()));
  const [d, laden] = useKasse(jahr);
  const [filter, setFilter] = useState({ konto: '', bereich: '', kategorie: '', suche: '', richtung: /** @type {'alle' | 'einnahmen' | 'ausgaben'} */ ('alle') });
  const [dialog, setDialog] = useState(/** @type {'buchung' | 'umbuchung' | null} */ (null));
  const [meldung, setMeldung] = useState(/** @type {{ ok: boolean, text: string } | null} */ (null));
  const [neu, setNeu] = useState(/** @type {string | null} */ (null));
  const [nachHinweis, setNachHinweis] = useState(/** @type {string | null} */ (null));
  const [abschluss] = useAbschluesse();
  const zu = abschluss?.abgeschlossen.includes(jahr) ?? false;
  const darf = darfBuchen(rolle.value);
  useEffect(() => {
    if (!neu || !d || d === 'laedt') return;
    const b = d.buchungen.find(x => x.id === neu);
    setMeldung({ ok: !nachHinweis, text: `${b ? K.dialog.gebucht(b.nummer) : K.dialog.gebuchtKurz}${nachHinweis ? ` ${nachHinweis}` : ''}` });
    setNeu(null);
  }, [neu, d, nachHinweis]);
  const kopf = <>
    <div class="seitentitel">
      <h1>{K.titel}</h1>
      {darf && d && d !== 'laedt' && <div class="knoepfe-leiste nicht-drucken nur-breit">
        <button type="button" class="knopf sekundaer" onClick={() => setDialog('umbuchung')}><Icon name="umbuchen" />{K.umbuchung}</button>
        <button type="button" class="knopf primaer" onClick={() => setDialog('buchung')}><Icon name="plus" />{K.erfassen}</button>
      </div>}
    </div>
    <Reiter aktiv="buchungen" />
  </>;
  if (d === 'laedt') return <>{kopf}<p class="leise" role="status">{K.laedt}</p></>;
  if (d === null) return <>{kopf}<div class="meldung fehler" role="alert"><Icon name="warnung" /><span>{K.ladeFehler}</span></div></>;
  const bereichJe = new Map(d.kategorien.map(k => [k.id, k.bereich]));
  const katName = new Map(d.kategorien.map(k => [k.id, k.name]));
  const kontoKurz = new Map(d.konten.map(k => [k.id, K.kontoKurz[k.art]]));
  const alle = [...d.buchungen, ...d.spaetereStornos];
  const suche = filter.suche.trim().toLowerCase();
  const zeilen = d.buchungen.filter(b => (!filter.konto || b.konto_id === filter.konto)
    && (!filter.kategorie || b.kategorie_id === filter.kategorie)
    && (!filter.bereich || (b.kategorie_id !== null && bereichJe.get(b.kategorie_id) === filter.bereich))
    && (filter.richtung === 'alle' || seite(b) === (filter.richtung === 'einnahmen' ? 'einnahme' : 'ausgabe'))
    && (!suche || [b.nummer, b.gegenpartei ?? '', b.text].some(t => t.toLowerCase().includes(suche))));
  const s = summen(zeilen, bereichJe);
  const saldo = filter.konto ? zeilen.reduce((x, b) => x + b.betrag, 0) : s.ergebnis;
  const ersteJahr = Math.min(...d.konten.map(k => geschaeftsjahr(k.stichtag)), jahr);
  const jahre = Array.from({ length: geschaeftsjahr(heute()) - ersteJahr + 1 }, (_, i) => geschaeftsjahr(heute()) - i);
  /** @param {Partial<typeof filter>} x */
  const setze = x => setFilter({ ...filter, ...x });
  const F = K.filter;
  return (
    <>
      {kopf}
      <Meldung m={meldung} />
      <AbschlussHinweis jahr={jahr} a={abschluss} />
      {zu && <RueckfragenHinweis jahr={jahr} buchungen={d.buchungen} />}
      <Einrichten konten={d.konten} />
      {jahr === geschaeftsjahr(heute()) && <BudgetHinweis />}
      <Kacheln d={d} jahr={jahr} />
      {darf && <button type="button" class="knopf primaer breit nur-schmal" onClick={() => setDialog('buchung')}><Icon name="plus" />{K.erfassen}</button>}
      <div class="werkzeugleiste nicht-drucken">
        <div class="feld"><label for="kasse-jahr">{F.zeitraum}</label>
          <select id="kasse-jahr" value={jahr} onChange={e => setJahr(Number(e.currentTarget.value))}>{jahre.map(j => <option value={j} key={j}>{F.jahr(j)}</option>)}</select></div>
        <div class="feld"><label for="kasse-konto">{F.konto}</label>
          <select id="kasse-konto" value={filter.konto} onChange={e => setze({ konto: e.currentTarget.value })}>
            <option value="">{F.alleKonten}</option>{d.konten.map(k => <option value={k.id} key={k.id}>{k.bezeichnung}</option>)}</select></div>
        <div class="feld"><label for="kasse-bereich">{F.bereich}</label>
          <select id="kasse-bereich" value={filter.bereich} onChange={e => setze({ bereich: e.currentTarget.value })}>
            <option value="">{F.alleBereiche}</option>{BEREICHE.map(b => <option value={b} key={b}>{K.bereicheTitel[b]}</option>)}</select></div>
        <div class="feld"><label for="kasse-kategorie">{F.kategorie}</label>
          <select id="kasse-kategorie" value={filter.kategorie} onChange={e => setze({ kategorie: e.currentTarget.value })}>
            <option value="">{F.alleKategorien}</option>{d.kategorien.map(k => <option value={k.id} key={k.id}>{k.name}</option>)}</select></div>
        <div class="feld"><label for="kasse-suche">{F.suche}</label>
          <input id="kasse-suche" type="search" placeholder={F.sucheHilfe} value={filter.suche} onInput={e => setze({ suche: e.currentTarget.value })} /></div>
        <div class="filter" role="group" aria-label={F.richtung}>
          {/** @type {const} */ (['alle', 'einnahmen', 'ausgaben']).map(r => (
            <button type="button" key={r} aria-pressed={filter.richtung === r} onClick={() => setze({ richtung: r })}>{F.richtungen[r]}</button>
          ))}
        </div>
      </div>
      {zeilen.length === 0 ? <p class="leise">{K.keine}</p> : <>
        <table class="tabelle nur-breit-tabelle buchungen">
          <thead><tr>{Object.entries(K.spalten).map(([k, t]) => <th scope="col" key={k} class={k === 'betrag' ? 'betrag' : undefined}>{k === 'hinweis' ? <span class="unsichtbar">{t}</span> : t}</th>)}</tr></thead>
          <tbody>
            {zeilen.map(b => (
              <tr key={b.id} class={storniert(b, alle) ? 'storniert' : undefined}>
                <td class="nr"><a href={adresse(`kasse/buchung/${b.id}`)}>{b.nummer}</a></td>
                <td>{datumKurz(b.datum)}</td>
                <td><b>{b.gegenpartei ?? K.umbuchungText}</b><small>{b.text}</small></td>
                <td>{b.kategorie_id ? <>{katName.get(b.kategorie_id)}<small>{K.bereiche[/** @type {import('../regeln/kasse.js').Bereich} */ (bereichJe.get(b.kategorie_id))]}</small></> : <span class="leise">–</span>}</td>
                <td>{kontoKurz.get(b.konto_id)}</td>
                <td class={b.betrag < 0 ? 'betrag minus' : 'betrag plus'}>{mitVorzeichen(b.betrag)}</td>
                <td class="grund"><Herkunft b={b} alle={alle} belege={d.belege} zu={zu} /></td>
              </tr>
            ))}
            <tr class="summe"><td colSpan={5}>{K.summe(zeilen.length, euro(s.einnahmen), euro(s.ausgaben))}</td><td class="betrag">{mitVorzeichen(saldo)}</td><td /></tr>
          </tbody>
        </table>
        <ul class="karten nur-schmal-karten">
          {zeilen.map(b => (
            <li class="mkarte" key={b.id}>
              <span class="oben"><a class="name" href={adresse(`kasse/buchung/${b.id}`)}>{b.gegenpartei ?? K.umbuchungText}</a><b class={b.betrag < 0 ? 'betrag minus' : 'betrag plus'}>{mitVorzeichen(b.betrag)}</b></span>
              <span class="unterzeile">{datumKurz(b.datum)} · {kontoKurz.get(b.konto_id)}{b.kategorie_id ? ` · ${katName.get(b.kategorie_id)}` : ''}</span>
              <span><Herkunft b={b} alle={alle} belege={d.belege} zu={zu} /></span>
            </li>
          ))}
        </ul>
        <p class="leise klein-text nur-schmal">{K.mobilHinweis}</p>
      </>}
      <p class="leise klein-text">{K.hinweis}</p>
      {!darf && <p class="leise klein-text">{K.nurLesen}</p>}
      {dialog === 'buchung' && <BuchungDialog d={d} abgeschlossen={abschluss?.abgeschlossen} fertig={(id, hinweis) => { setDialog(null); if (id) { setNachHinweis(hinweis ?? null); setNeu(id); setJahr(geschaeftsjahr(heute())); laden(); } }} />}
      {dialog === 'umbuchung' && <UmbuchungDialog d={d} abgeschlossen={abschluss?.abgeschlossen} fertig={ok => { setDialog(null); if (ok) { setMeldung({ ok: true, text: K.dialog.gebuchtKurz }); laden(); } }} />}
    </>
  );
}

/**
 * Buchung erfassen (Mockup K1, S2): Einnahme oder Ausgabe; „Umbuchung“ wechselt in den Umbuchungsdialog.
 * @param {{ d: Daten, abgeschlossen?: number[], fertig: (id: string | null, hinweis?: string) => void }} props abgeschlossen: Jahre (K6b)
 */
function BuchungDialog({ d, abgeschlossen, fertig }) {
  const D = K.dialog;
  const h = heute();
  const [f, setF] = useState(/** @type {import('../daten/kasse.js').BuchungFormular} */ ({
    einnahme: false, datum: h, konto: d.konten.find(k => k.art === 'giro')?.id ?? '', betrag: '', kategorie: '', gegenpartei: '', text: '',
  }));
  const [umbuchung, setUmbuchung] = useState(false);
  const [liste, setListe] = useState(/** @type {import('./belege.jsx').Gewaehlt[]} */ ([]));
  const [zweck, setZweck] = useState('');
  const [projekt, setProjekt] = useState({ id: '', rest: 0 });
  const [bestaetigt, setBestaetigt] = useState(false);
  const [gezeigt, setGezeigt] = useState(false);
  const [fehler, setFehler] = useState(/** @type {string | null} */ (null));
  const [sendet, setSendet] = useState(false);
  if (umbuchung) return <UmbuchungDialog d={d} abgeschlossen={abgeschlossen} fertig={ok => fertig(ok ? '' : null)} />;
  const p = pruefeBuchung(f, { heute: h, konten: d.konten, kategorien: d.kategorien });
  const wahlFehler = belegWahlFehler(liste, bestaetigt, !f.einnahme);
  const sperre = datumSperre(f.datum, abgeschlossen);
  const ok = Object.keys(p).length === 0 && !wahlFehler && !sperre;
  const kat = d.kategorien.find(k => k.id === f.kategorie);
  const zweckMoeglich = !f.einnahme && (kat?.bereich === 'ideell' || kat?.bereich === 'zweckbetrieb');
  /** @param {Partial<typeof f>} x */
  const setze = x => setF({ ...f, ...x });
  /** @param {'datum' | 'konto' | 'betrag' | 'kategorie' | 'gegenpartei' | 'text'} feld */
  const fehlerText = feld => {
    const art = p[feld];
    return gezeigt && art ? /** @type {Record<string, string>} */ (D.fehler[feld])[art] : undefined;
  };
  return (
    <Dialog titel={D.titel} id="buchung-titel" knopf={D.speichern} fehler={fehler} sendet={sendet} fertig={() => fertig(null)}
      absenden={async () => {
        setGezeigt(true);
        const client = supabase();
        if (!client || !ok) return;
        setSendet(true);
        setFehler(null);
        const hoch = await belegeHochladen(client, geschaeftsjahr(f.datum), liste);
        if ('fehler' in hoch) { setSendet(false); setFehler(hoch.fehler); return; }
        const e = await buchen(client, f, hoch.belege);
        const rest = 'id' in e || await aufraeumen(client, hoch.belege);
        // aus Zweckbindung (K5b): ganzer Betrag bzw. höchstens der Rest
        let hinweis;
        // für Projekt (F2c): höchstens der Rest des Budgets; die Zweckbindung des Projekts verwendet die Datenbank zuerst
        if ('id' in e && projekt.id && zweckMoeglich) {
          const z = await projektZuordnen(client, projekt.id, e.id, Math.min(centAus(f.betrag) ?? 0, projekt.rest));
          if ('fehler' in z) hinweis = Texte.projekte.buchen.teilweise;
        } else if ('id' in e && zweck && zweckMoeglich) {
          const z = await zuordnen(client, zweck, e.id, Math.min(centAus(f.betrag) ?? 0, await restVon(zweck)));
          if ('fehler' in z) hinweis = K.zweck.buchen.teilweise;
        }
        setSendet(false);
        if ('id' in e) fertig(e.id, hinweis); else setFehler(`${K.fehler[e.fehler]}${rest ? '' : ` ${K.belege.fehler.reste}`}`);
      }}>
      <fieldset class="feld"><legend>{D.art}</legend>
        <div class="optionen art-wahl">
          {/** @type {const} */ (['einnahme', 'ausgabe', 'umbuchung']).map(a => {
            const an = a === 'umbuchung' ? false : (a === 'einnahme') === f.einnahme;
            return <label class={an ? 'option an' : 'option'} key={a}><input type="radio" name="buchung-art" checked={an}
              onChange={() => a === 'umbuchung' ? setUmbuchung(true) : setze({ einnahme: a === 'einnahme', kategorie: '' })} />{D.arten[a]}</label>;
          })}
        </div>
      </fieldset>
      <div class="grid2">
        <Feld id="buchung-datum" label={D.datum} hilfe={D.datumHilfe} fehler={fehlerText('datum') ?? (gezeigt && sperre ? sperre : undefined)}>
          <input id="buchung-datum" type="date" max={h} value={f.datum} onInput={e => setze({ datum: e.currentTarget.value })} />
        </Feld>
        <Feld id="buchung-konto" label={D.konto} fehler={fehlerText('konto')}>
          <select id="buchung-konto" value={f.konto} onChange={e => setze({ konto: e.currentTarget.value })}>{d.konten.map(k => <option value={k.id} key={k.id}>{k.bezeichnung}</option>)}</select>
        </Feld>
        <Feld id="buchung-betrag" label={D.betrag} hilfe={D.betragHilfe} fehler={fehlerText('betrag')}>
          <input id="buchung-betrag" inputMode="decimal" value={f.betrag} onInput={e => setze({ betrag: e.currentTarget.value })} />
        </Feld>
        <Feld id="buchung-gegenpartei" label={D.gegenpartei} hilfe={D.gegenparteiHilfe} fehler={fehlerText('gegenpartei')}>
          <input id="buchung-gegenpartei" maxLength={70} value={f.gegenpartei} onInput={e => setze({ gegenpartei: e.currentTarget.value })} />
        </Feld>
      </div>
      <Feld id="buchung-text" label={D.text} hilfe={D.textHilfe} fehler={fehlerText('text')}>
        <input id="buchung-text" maxLength={140} value={f.text} onInput={e => setze({ text: e.currentTarget.value })} />
      </Feld>
      <Feld id="buchung-kategorie" label={D.kategorie} hilfe={kat ? D.bereichHilfe(K.bereiche[kat.bereich]) : undefined} fehler={fehlerText('kategorie')}>
        <select id="buchung-kategorie" value={f.kategorie} onChange={e => setze({ kategorie: e.currentTarget.value })}>
          <option value="">{D.kategorieWaehlen}</option>
          {BEREICHE.map(b => {
            const liste = passendeKategorien(d.kategorien, f.einnahme).filter(k => k.bereich === b);
            return liste.length > 0 && <optgroup label={K.bereicheTitel[b]} key={b}>{liste.map(k => <option value={k.id} key={k.id}>{k.name}</option>)}</optgroup>;
          })}
        </select>
      </Feld>
      {zweckMoeglich && kat?.schluessel !== 'teilhabe' && <FuerProjekt wert={projekt.id} setze={(id, rest) => setProjekt({ id, rest })} datum={f.datum} />}
      {zweckMoeglich && !projekt.id && <AusZweckbindung wert={zweck} setze={setZweck} datum={f.datum} />}
      <BelegWahl liste={liste} setListe={setListe} bestaetigt={bestaetigt} setBestaetigt={setBestaetigt} pflicht={!f.einnahme}
        fehler={gezeigt ? wahlFehler : undefined} vorlage={adresse('kasse/eigenbeleg')} bestaetigung={!!projekt.id && zweckMoeglich}
        kita={!f.einnahme && kat?.schluessel === 'teilhabe'} />
    </Dialog>
  );
}

/**
 * Feld mit Pflichtstern, Hilfe oder Fehler.
 * @param {{ id: string, label: string, hilfe?: string, fehler?: string, children: preact.ComponentChildren }} props
 */
function Feld({ id, label, hilfe, fehler, children }) {
  return (
    <div class="feld">
      <label for={id}>{label}<span class="pflicht"> *</span></label>
      {children}
      {fehler ? <span class="fehlertext" id={`${id}-hilfe`} role="alert"><Icon name="warnung" />{fehler}</span> : hilfe && <span class="hilfe" id={`${id}-hilfe`}>{hilfe}</span>}
    </div>
  );
}

/**
 * Umbuchung zwischen den Konten (Mockup K1, S3).
 * @param {{ d: Daten, abgeschlossen?: number[], fertig: (ok: boolean) => void }} props
 */
function UmbuchungDialog({ d, abgeschlossen, fertig }) {
  const D = K.dialog;
  const h = heute();
  const bar = d.konten.find(k => k.art === 'bar');
  const giro = d.konten.find(k => k.art === 'giro');
  const [von, setVon] = useState(bar?.id ?? '');
  const [nach, setNach] = useState(giro?.id ?? '');
  const [datum, setDatum] = useState(h);
  const [betrag, setBetrag] = useState('');
  const [text, setText] = useState('');
  const [gezeigt, setGezeigt] = useState(false);
  const [fehler, setFehler] = useState(/** @type {string | null} */ (null));
  const [sendet, setSendet] = useState(false);
  const cent = centAus(betrag);
  const kVon = d.konten.find(k => k.id === von);
  const kNach = d.konten.find(k => k.id === nach);
  const stichtag = [kVon?.stichtag ?? '', kNach?.stichtag ?? ''].sort().pop() ?? '';
  const datumFehler = !datum ? 'fehlt' : !/^\d{4}-\d{2}-\d{2}$/.test(datum) ? 'format' : datum > h ? 'zukunft' : datum < stichtag ? 'vorStichtag' : null;
  const kontoFehler = von === nach ? 'gleich' : null;
  const betragFehler = !betrag.trim() ? 'fehlt' : cent === null || cent <= 0 ? 'format' : null;
  const sperre = datumSperre(datum, abgeschlossen);
  const ok = !datumFehler && !sperre && !kontoFehler && !betragFehler;
  const stand = (/** @type {Konto | undefined} */ k) => k ? (d.staende.get(k.id) ?? k.anfangsbestand) : 0;
  return (
    <Dialog titel={D.arten.umbuchung} id="umbuchung-titel" knopf={D.umbuchungSpeichern} fehler={fehler} sendet={sendet} fertig={fertig}
      absenden={async () => {
        setGezeigt(true);
        const client = supabase();
        if (!client || !ok || cent === null) return;
        setSendet(true);
        const e = await umbuchen(client, { von, nach, datum, betrag: cent, text });
        setSendet(false);
        if ('id' in e) fertig(true); else setFehler(K.fehler[e.fehler]);
      }}>
      <div class="grid2">
        <Feld id="umbuchung-von" label={D.von} fehler={gezeigt && kontoFehler ? D.fehler.konto.gleich : undefined}>
          <select id="umbuchung-von" value={von} onChange={e => setVon(e.currentTarget.value)}>{d.konten.map(k => <option value={k.id} key={k.id}>{D.kontoMitStand(k.bezeichnung, euro(stand(k)))}</option>)}</select>
        </Feld>
        <Feld id="umbuchung-nach" label={D.nach}>
          <select id="umbuchung-nach" value={nach} onChange={e => setNach(e.currentTarget.value)}>{d.konten.map(k => <option value={k.id} key={k.id}>{k.bezeichnung}</option>)}</select>
        </Feld>
        <Feld id="umbuchung-datum" label={D.datum} fehler={gezeigt && datumFehler ? D.fehler.datum[datumFehler] : gezeigt && sperre ? sperre : undefined}>
          <input id="umbuchung-datum" type="date" max={h} value={datum} onInput={e => setDatum(e.currentTarget.value)} />
        </Feld>
        <Feld id="umbuchung-betrag" label={D.betrag} hilfe={D.betragHilfe} fehler={gezeigt && betragFehler ? D.fehler.betrag[betragFehler] : undefined}>
          <input id="umbuchung-betrag" inputMode="decimal" value={betrag} onInput={e => setBetrag(e.currentTarget.value)} />
        </Feld>
      </div>
      <div class="feld">
        <label for="umbuchung-text">{D.text}</label>
        <input id="umbuchung-text" maxLength={140} aria-describedby="umbuchung-text-hilfe" value={text} onInput={e => setText(e.currentTarget.value)} />
        <span class="hilfe" id="umbuchung-text-hilfe">{D.umbuchungTextHilfe}</span>
      </div>
      {ok && kVon && kNach && cent !== null && <p class="vorschau klein-text">{D.danach(kVon.bezeichnung, euro(stand(kVon) - cent), kNach.bezeichnung, euro(stand(kNach) + cent))}</p>}
    </Dialog>
  );
}

/** Kasse → Buchung ansehen und stornieren (Mockup K1, S4) @param {{ id: string }} props */
function BuchungSeite({ id }) {
  const [d, setD] = useState(/** @type {Exclude<Awaited<ReturnType<typeof ladeBuchung>>, 'unbekannt'> | 'unbekannt' | 'laedt'} */ ('laedt'));
  const [namen, setNamen] = useState(/** @type {Map<string, string>} */ (new Map()));
  const [storno, setStorno] = useState(false);
  const [meldung, setMeldung] = useState(/** @type {{ ok: boolean, text: string } | null} */ (null));
  const [abschluss] = useAbschluesse();
  const laden = () => {
    const client = supabase();
    if (!client) { setD(null); return; }
    ladeBuchung(client, id).then(async x => {
      setD(x);
      if (x && x !== 'unbekannt') {
        const ids = [...new Set(x.gruppe.map(b => b.erfasst_von_mitglied).filter(v => v !== null))];
        setNamen(await ladeNamen(client, /** @type {string[]} */ (ids)));
      }
    });
  };
  useEffect(laden, [id]);
  const D = K.detail;
  const pfad = (/** @type {string} */ nr) => <div class="pfad"><a href={adresse('kasse')}>{K.titel}</a>{nr && ` › ${D.titel(nr)}`}</div>;
  if (d === 'laedt') return <>{pfad('')}<p class="leise" role="status">{K.laedt}</p></>;
  if (d === null) return <>{pfad('')}<div class="meldung fehler" role="alert"><Icon name="warnung" /><span>{K.ladeFehler}</span></div></>;
  if (d === 'unbekannt') return <>{pfad('')}<p>{D.unbekannt}</p></>;
  const b = d.buchung;
  const konto = d.konten.find(k => k.id === b.konto_id);
  const kat = d.kategorien.find(k => k.id === b.kategorie_id);
  const original = d.gruppe.find(x => x.id === b.storno_von);
  const gegen = d.gruppe.find(x => x.storno_von === b.id);
  const hindernis = stornoHindernis(b, d.gruppe);
  const darf = darfBuchen(rolle.value);
  const zu = abschluss?.abgeschlossen.includes(b.jahr) ?? false;
  return (
    <>
      {pfad(b.nummer)}
      <div class="seitentitel">
        <h1>{D.titel(b.nummer)}</h1>
        {darf && hindernis === null && <button type="button" class="knopf sekundaer" onClick={() => setStorno(true)}><Icon name="storno" />{D.stornieren}</button>}
      </div>
      <Meldung m={meldung} />
      <AbschlussHinweis jahr={b.jahr} a={abschluss} />
      <div class="grid2">
        <section class="box" aria-labelledby="buchung-art">
          <h2 id="buchung-art">{D.arten[b.art]}</h2>
          <dl>
            <dt>{D.datum}</dt><dd>{datumKurz(b.datum)}</dd>
            <dt>{D.konto}</dt><dd>{konto?.bezeichnung}</dd>
            <dt>{D.betrag}</dt><dd class={b.betrag < 0 ? 'minus' : 'plus'}><b>{mitVorzeichen(b.betrag)}</b></dd>
            {b.gegenpartei && <><dt>{D.gegenpartei}</dt><dd>{b.gegenpartei}</dd></>}
            <dt>{D.text}</dt><dd>{b.text}</dd>
            {kat && <><dt>{D.kategorie}</dt><dd>{kat.name}<span class="unterzeile">{K.bereiche[kat.bereich]}</span></dd></>}
            <dt>{D.beleg}</dt><dd><BelegeAnBuchung buchung={b} meldung={setMeldung} gesperrt={zu} kita={kat?.schluessel === 'teilhabe'} /></dd>
            {original && <><dt>{D.herkunft}</dt><dd><a href={adresse(`kasse/buchung/${original.id}`)}>{D.stornoVon(original.nummer)}</a></dd></>}
            {b.storno_grund && <><dt>{D.grund}</dt><dd>{b.storno_grund}</dd></>}
            {gegen && <><dt>{K.storniert}</dt><dd><a href={adresse(`kasse/buchung/${gegen.id}`)}>{D.storniertDurch(gegen.nummer)}</a></dd></>}
            <dt>{D.erfasst}</dt><dd>{D.erfasstAm(datumKurz(b.erfasst_am), b.erfasst_von_mitglied ? namen.get(b.erfasst_von_mitglied) ?? '' : '')}</dd>
          </dl>
        </section>
        <section class="box">
          <p class="hinweis-klein">{D.hinweis}</p>
          {hindernis === 'zahlung' && <p class="hinweis-klein">{D.zahlungHinweis}</p>}
          {b.lauf_id && <p class="hinweis-klein">{D.laufHinweis}</p>}
          {b.lastschrift_id && <p class="hinweis-klein">{D.rueckHinweis}</p>}
          {b.art === 'einnahme' && <SpendeAnBuchung buchung={b.id} />}
          {b.zahlung_id && <p><a href={adresse('beitraege/zahlungen')}>{Texte.zahlungen.titel} → {Texte.zahlungen.reiter.zahlungen}</a></p>}
        </section>
      </div>
      <PruefungAnBuchung buchung={b} abgeschlossen={abschluss?.abgeschlossen} meldung={setMeldung} />
      {storno && <StornoDialog b={b} abgeschlossen={abschluss?.abgeschlossen} fertig={neu => { setStorno(false); if (neu) { setMeldung({ ok: true, text: K.storno.erledigt }); laden(); } }} />}
    </>
  );
}

/** Buchung stornieren (Mockup K1, S4); im abgeschlossenen Jahr nur mit Datum im offenen Jahr (K6b) @param {{ b: Buchung, abgeschlossen?: number[], fertig: (ok: boolean) => void }} props */
function StornoDialog({ b, abgeschlossen, fertig }) {
  const S = K.storno;
  const h = heute();
  const [grund, setGrund] = useState('');
  const [datum, setDatum] = useState(h);
  const [fehler, setFehler] = useState(/** @type {string | null} */ (null));
  const [sendet, setSendet] = useState(false);
  const sperre = datumSperre(datum, abgeschlossen);
  const ok = grund.trim().length > 0 && grund.trim().length <= 200 && /^\d{4}-\d{2}-\d{2}$/.test(datum) && datum >= b.datum && datum <= h && !sperre;
  return (
    <Dialog titel={S.titel(b.nummer)} id="storno-titel" knopf={S.knopf} fehler={fehler} sendet={sendet} gesperrt={!ok} fertig={fertig}
      absenden={async () => {
        const client = supabase();
        if (!client || !ok) return;
        setSendet(true);
        const e = await stornieren(client, b.id, grund, datum === h ? null : datum);
        setSendet(false);
        if ('id' in e) fertig(true); else setFehler(K.fehler[e.fehler]);
      }}>
      <div class="zeile"><span>{S.buchung}</span><span><b>{mitVorzeichen(b.betrag)}</b> · {datumKurz(b.datum)} · {b.text}</span></div>
      <DFeld id="storno-grund" label={S.grund} pflicht hilfe={S.grundHilfe}>
        <textarea id="storno-grund" maxLength={200} aria-describedby="storno-grund-hilfe" value={grund} onInput={e => setGrund(e.currentTarget.value)} />
      </DFeld>
      <DFeld id="storno-datum" label={S.datum} pflicht hilfe={S.datumHilfe}>
        <input id="storno-datum" type="date" min={b.datum} max={h} aria-describedby="storno-datum-hilfe" value={datum} onInput={e => setDatum(e.currentTarget.value)} />
      </DFeld>
      {sperre && <span class="fehlertext" role="alert"><Icon name="warnung" />{sperre}</span>}
      {b.umbuchung_id && <p class="klein-text">{S.umbuchung}</p>}
      <p class="vorschau klein-text">{S.danach(mitVorzeichen(-b.betrag), datumKurz(datum || h))}</p>
    </Dialog>
  );
}

/** Kasse → Konten & Kategorien (Mockup K1, S5) */
function KontenSeite() {
  const [d, laden] = useKasse(geschaeftsjahr(heute()));
  const [konto, setKonto] = useState(/** @type {Konto | null} */ (null));
  const [kategorie, setKategorie] = useState(/** @type {Kategorie | 'neu' | null} */ (null));
  const [meldung, setMeldung] = useState(/** @type {{ ok: boolean, text: string } | null} */ (null));
  const darf = darfBuchen(rolle.value);
  const kopf = <><div class="seitentitel"><h1>{K.titel}</h1></div><Reiter aktiv="konten" /></>;
  if (d === 'laedt') return <>{kopf}<p class="leise" role="status">{K.laedt}</p></>;
  if (d === null) return <>{kopf}<div class="meldung fehler" role="alert"><Icon name="warnung" /><span>{K.ladeFehler}</span></div></>;
  /** @param {Promise<true | { fehler: 'recht' | 'pruefung' | 'doppelt' | 'fehler' }>} p */
  const ausfuehren = async p => {
    const e = await p;
    setMeldung(e === true ? null : { ok: false, text: K.fehler[e.fehler] });
    if (e === true) laden();
  };
  const client = supabase();
  return (
    <>
      {kopf}
      <Meldung m={meldung} />
      <Einrichten konten={d.konten} />
      <section class="box" aria-labelledby="konten-titel">
        <h2 id="konten-titel">{K.kontenTitel}</h2>
        <table class="tabelle">
          <thead><tr><th scope="col">{K.kontenSpalten.konto}</th><th scope="col">{K.kontenSpalten.anfangsbestand}</th><th scope="col" class="betrag">{K.kontenSpalten.stand}</th>{darf && <th scope="col"><span class="unsichtbar">{K.bearbeiten}</span></th>}</tr></thead>
          <tbody>
            {d.konten.map(k => (
              <tr key={k.id}>
                <th scope="row"><b>{k.bezeichnung}</b>{k.hinweis && <small>{k.hinweis}</small>}</th>
                <td>{k.eingerichtet_am ? K.anfangAm(euro(k.anfangsbestand), datumKurz(k.stichtag)) : <span class="marke warn">{K.nichtEingerichtet.replace(':', '')}</span>}</td>
                <td class="betrag">{euro(d.staende.get(k.id) ?? k.anfangsbestand)}</td>
                {darf && <td class="rechts"><button type="button" class={k.eingerichtet_am ? 'knopf sekundaer klein' : 'knopf primaer klein'} aria-label={`${k.eingerichtet_am ? K.bearbeiten : K.einrichten}: ${k.bezeichnung}`} onClick={() => setKonto(k)}>
                  <Icon name="stift" />{k.eingerichtet_am ? K.bearbeiten : K.einrichten}</button></td>}
              </tr>
            ))}
          </tbody>
        </table>
        <p class="hinweis-klein">{K.kontenHinweis}</p>
      </section>
      <section class="box" aria-labelledby="kategorien-titel">
        <h2 id="kategorien-titel">{K.kategorienTitel}</h2>
        <div class="katliste">
          {BEREICHE.map(bereich => {
            const liste = d.kategorien.filter(k => k.bereich === bereich);
            return liste.length > 0 && <section key={bereich} aria-labelledby={`bereich-${bereich}`}>
              <h3 id={`bereich-${bereich}`}>{K.bereicheTitel[bereich]}</h3>
              <ul>{liste.map(k => (
                <li key={k.id} class={k.aktiv ? undefined : 'aus'}>
                  <span>{k.name}{!k.aktiv && <span class="marke">{K.ausgeblendet}</span>}{k.schluessel && <small>{K.vonApp}</small>}</span>
                  <span class="leise">{K.richtungen[k.richtung]}</span>
                  {darf && client && <span class="aktionen">
                    <button type="button" class="knopf sekundaer klein" aria-label={`${K.umbenennen}: ${k.name}`} onClick={() => setKategorie(k)}>{K.umbenennen}</button>
                    {!k.schluessel && <button type="button" class="knopf sekundaer klein" aria-label={`${k.aktiv ? K.ausblenden : K.einblenden}: ${k.name}`}
                      onClick={() => ausfuehren(kategorieAendern(client, k.id, { aktiv: !k.aktiv }))}>{k.aktiv ? K.ausblenden : K.einblenden}</button>}
                    {!k.schluessel && <button type="button" class="knopf sekundaer klein" aria-label={`${K.loeschen}: ${k.name}`}
                      onClick={() => ausfuehren(kategorieLoeschen(client, k.id))}>{K.loeschen}</button>}
                  </span>}
                </li>
              ))}</ul>
            </section>;
          })}
        </div>
        {darf && <div class="knoepfe-reihe"><button type="button" class="knopf sekundaer klein" onClick={() => setKategorie('neu')}><Icon name="plus" />{K.kategorieAnlegen}</button></div>}
        <p class="hinweis-klein">{K.kategorienHinweis}</p>
      </section>
      <BudgetUebersicht />
      {!darf && <p class="leise klein-text">{K.nurLesen}</p>}
      {konto && <KontoDialog k={konto} fertig={ok => { setKonto(null); if (ok) { setMeldung(null); laden(); } }} />}
      {kategorie && <KategorieDialog k={kategorie === 'neu' ? null : kategorie} fertig={ok => { setKategorie(null); if (ok) { setMeldung(null); laden(); } }} />}
    </>
  );
}

/** Konto bearbeiten bzw. einrichten @param {{ k: Konto, fertig: (ok: boolean) => void }} props */
function KontoDialog({ k, fertig }) {
  const D = K.kontoDialog;
  const einrichten = !k.eingerichtet_am;
  const h = heute();
  const [bezeichnung, setBezeichnung] = useState(k.bezeichnung);
  const [anfang, setAnfang] = useState((k.anfangsbestand / 100).toFixed(2).replace('.', ','));
  const [stichtag, setStichtag] = useState(k.stichtag);
  const [fehler, setFehler] = useState(/** @type {string | null} */ (null));
  const [sendet, setSendet] = useState(false);
  const negativ = anfang.trim().startsWith('-');
  const betrag = centAus(anfang.trim().replace(/^-/, ''));
  const cent = betrag === null ? null : negativ ? -betrag : betrag;
  const fBez = bezeichnung.trim().length < 1 || bezeichnung.trim().length > 40;
  const fAnfang = cent === null || (k.art === 'bar' && cent < 0);
  const fStichtag = !/^\d{4}-\d{2}-\d{2}$/.test(stichtag) || stichtag > h;
  return (
    <Dialog titel={einrichten ? K.einrichtenDialog.titel : D.titel} id="konto-titel" knopf={einrichten ? K.einrichtenDialog.speichern : D.speichern} fehler={fehler} sendet={sendet}
      gesperrt={fBez || fAnfang || fStichtag} fertig={fertig}
      absenden={async () => {
        const client = supabase();
        if (!client || cent === null) return;
        setSendet(true);
        if (einrichten) {
          if (bezeichnung.trim() !== k.bezeichnung) await kontoSpeichern(client, k.id, { bezeichnung: bezeichnung.trim() });
          const e = await kontoEinrichten(client, k.id, { anfangsbestand: cent, stichtag });
          setSendet(false);
          if (e === true) fertig(true); else setFehler(K.fehler[e.fehler]);
          return;
        }
        /** @type {Partial<Konto>} */
        const werte = { bezeichnung: bezeichnung.trim() };
        if (cent !== k.anfangsbestand) werte.anfangsbestand = cent;
        if (stichtag !== k.stichtag) werte.stichtag = stichtag;
        const e = await kontoSpeichern(client, k.id, werte);
        setSendet(false);
        if (e === true) fertig(true); else setFehler(K.fehler[e.fehler]);
      }}>
      {einrichten && <p class="kasten-info klein-text"><Icon name="info" />{K.einrichtenDialog.hinweis}</p>}
      <DFeld id="konto-bezeichnung" label={D.bezeichnung} pflicht hilfe={fBez ? D.fehler.bezeichnung : undefined}>
        <input id="konto-bezeichnung" maxLength={40} value={bezeichnung} onInput={e => setBezeichnung(e.currentTarget.value)} />
      </DFeld>
      <div class="grid2">
        <DFeld id="konto-anfang" label={D.anfangsbestand} pflicht hilfe={fAnfang ? D.fehler.anfangsbestand : D.anfangsbestandHilfe}>
          <input id="konto-anfang" inputMode="decimal" aria-describedby="konto-anfang-hilfe" value={anfang} onInput={e => setAnfang(e.currentTarget.value)} />
        </DFeld>
        <DFeld id="konto-stichtag" label={D.stichtag} pflicht hilfe={fStichtag ? D.fehler.stichtag : undefined}>
          <input id="konto-stichtag" type="date" max={h} value={stichtag} onInput={e => setStichtag(e.currentTarget.value)} />
        </DFeld>
      </div>
    </Dialog>
  );
}

/** Kategorie anlegen bzw. umbenennen @param {{ k: Kategorie | null, fertig: (ok: boolean) => void }} props */
function KategorieDialog({ k, fertig }) {
  const D = K.kategorieDialog;
  const [name, setName] = useState(k?.name ?? '');
  const [bereich, setBereich] = useState(/** @type {import('../regeln/kasse.js').Bereich} */ (k?.bereich ?? 'ideell'));
  const [richtung, setRichtung] = useState(/** @type {Kategorie['richtung']} */ (k?.richtung ?? 'ausgabe'));
  const [fehler, setFehler] = useState(/** @type {string | null} */ (null));
  const [sendet, setSendet] = useState(false);
  const fName = name.trim().length < 1 || name.trim().length > 60;
  return (
    <Dialog titel={k ? D.titelAendern : D.titelNeu} id="kategorie-titel" knopf={D.speichern} fehler={fehler} sendet={sendet} gesperrt={fName} fertig={fertig}
      absenden={async () => {
        const client = supabase();
        if (!client || fName) return;
        setSendet(true);
        const e = k ? await kategorieAendern(client, k.id, { name }) : await kategorieAnlegen(client, { name, bereich, richtung });
        setSendet(false);
        if (e === true) fertig(true); else setFehler(K.fehler[e.fehler]);
      }}>
      <DFeld id="kategorie-name" label={D.name} pflicht hilfe={fName ? D.fehlerName : undefined}>
        <input id="kategorie-name" maxLength={60} value={name} onInput={e => setName(e.currentTarget.value)} />
      </DFeld>
      {!k && <div class="grid2">
        <DFeld id="kategorie-bereich" label={D.bereich} pflicht>
          <select id="kategorie-bereich" value={bereich} onChange={e => setBereich(/** @type {import('../regeln/kasse.js').Bereich} */ (e.currentTarget.value))}>
            {BEREICHE.map(b => <option value={b} key={b}>{K.bereicheTitel[b]}</option>)}</select>
        </DFeld>
        <DFeld id="kategorie-richtung" label={D.richtung} pflicht>
          <select id="kategorie-richtung" value={richtung} onChange={e => setRichtung(/** @type {Kategorie['richtung']} */ (e.currentTarget.value))}>
            {/** @type {const} */ (['einnahme', 'ausgabe', 'beide']).map(r => <option value={r} key={r}>{K.richtungen[r]}</option>)}</select>
        </DFeld>
      </div>}
    </Dialog>
  );
}

