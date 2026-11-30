/*
 * Verein → Mitglieder → Aufnahme (Mockup M3): Anträge, Entscheidung des Vorstands, Aufnahmebestätigung (Druck),
 * Aushändigung. Die Regeln (Übergänge, Eintritt erst mit der Aushändigung) erzwingt die Datenbank (M3a).
 * Satzung: § 4 Abs. 1–2
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { aenderung, ladeAntraege, ladeAntrag, loeschenAb, naechsterSchritt, schritt } from '../daten/aufnahme.js';
import { supabase } from '../daten/supabase.js';
import { adresse } from '../route.js';
import { Texte } from '../texte.js';
import { datumIso, datumKurz } from '../zeit.js';
import { gehe, offeneLaden, vereinStatus } from './core.js';
import { Icon } from './icons.jsx';
import { Reiter } from './mitglieder.jsx';

const A = Texte.aufnahme;
const T = Texte.mitglieder;
const D = A.dialog;
/** @typedef {import('../daten/aufnahme.js').Antrag} Antrag */

const heute = () => datumIso(new Date());
const zuAntrag = (/** @type {string} */ id) => adresse(`mitglieder/aufnahme/${id}`);

/** @param {{ unter: string }} props */
export function Aufnahme({ unter }) {
  if (!unter) return <Antraege />;
  const [id, zusatz] = unter.split('/');
  return zusatz === 'bestaetigung' ? <Bestaetigung id={id} /> : <AntragDetail id={id} />;
}

/** @param {{ a: { status: string } }} props */
function Stand({ a }) {
  const art = a.status === 'beantragt' ? ['neu', 'post'] : a.status === 'aufgenommen' ? ['warten', 'uhr'] : a.status === 'aktiv' ? ['ok', 'ok'] : ['keins', 'strich'];
  return <span class={`status ${art[0]}`}><Icon name={art[1]} />{A.stati[a.status] ?? a.status}</span>;
}

/** @param {{ a: Antrag }} props */
function StandZusatz({ a }) {
  const loeschen = loeschenAb(a);
  if (a.status === 'aufgenommen' && a.beschluss_am) return <small>{A.angenommenAm(datumKurz(a.beschluss_am))}</small>;
  if (loeschen) return <small>{A.beendetAm(datumKurz(a.beschluss_am ?? a.antrag_am ?? ''), datumKurz(loeschen))}</small>;
  return null;
}

/** @param {{ a: Antrag }} props */
function Naechster({ a }) {
  const s = naechsterSchritt(a);
  if (s === 'entscheiden') return <a class="knopf primaer klein" href={zuAntrag(a.id)}>{A.entscheiden}</a>;
  if (s === 'aushaendigen') return <a class="knopf sekundaer klein" href={zuAntrag(a.id)}><Icon name="drucken" />{A.bestaetigung}</a>;
  return null;
}

function Antraege() {
  const [liste, setListe] = useState(/** @type {Antrag[] | null | 'laedt'} */ ('laedt'));
  useEffect(() => {
    const client = supabase();
    if (!client) { setListe(null); return; }
    ladeAntraege(client, heute()).then(setListe);
  }, []);
  return (
    <>
      <div class="pfad">{T.pfad} › {T.titel} › {A.titel}</div>
      <div class="seitentitel">
        <h1>{T.titel}</h1>
        <a class="knopf primaer schwebend-mobil" href={adresse('mitglieder/aufnahme/neu')}><Icon name="plus" /><span>{A.erfassen}</span></a>
      </div>
      <Reiter aktiv="aufnahme" />
      <div class="kasten-info"><Icon name="info" /><span>{A.hinweis}</span></div>
      {liste === 'laedt' && <p class="leise" role="status">{A.laedt}</p>}
      {liste === null && <div class="meldung fehler" role="alert"><Icon name="warnung" /><span>{A.ladeFehler}</span></div>}
      {Array.isArray(liste) && (liste.length === 0 ? <p class="leise">{A.keine}</p> : <>
        <table class="tabelle nur-breit-tabelle">
          <thead><tr>{Object.values(A.spalten).map(s => <th scope="col" key={s}>{s}</th>)}</tr></thead>
          <tbody>
            {liste.map(a => (
              <tr key={a.id}>
                <th scope="row"><a class="name" href={zuAntrag(a.id)}>{a.name}</a><br /><span class="art"><Icon name={a.art === 'juristisch' ? 'haus' : 'person'} />{T.art[a.art]}</span></th>
                <td>{a.antrag_am ? datumKurz(a.antrag_am) : ''}</td>
                <td>{a.antrag_form ? A.formen[a.antrag_form] : ''}</td>
                <td><Stand a={a} /><StandZusatz a={a} /></td>
                <td class="rechts"><Naechster a={a} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        <div class="karten nur-schmal-karten">
          {liste.map(a => (
            <a class="mkarte" href={zuAntrag(a.id)} key={a.id}>
              <span class="oben"><span class="name">{a.name}</span><Stand a={a} /></span>
              <span class="unter"><span>{A.eingang} {a.antrag_am ? datumKurz(a.antrag_am) : ''}</span><StandZusatz a={a} /></span>
            </a>
          ))}
        </div>
      </>)}
    </>
  );
}

/**
 * Dialog für einen Schritt (Annehmen, Ablehnen, Zurückziehen, Aushändigen).
 * @param {{ art: 'annehmen' | 'ablehnen' | 'zurueckziehen' | 'aushaendigen', a: Antrag, fertig: (ok: boolean) => void }} props
 */
function SchrittDialog({ art, a, fertig }) {
  const dialog = useRef(/** @type {HTMLDialogElement | null} */ (null));
  const [datum, setDatum] = useState(heute());
  const [form, setForm] = useState(/** @type {'sitzung' | 'umlauf'} */ ('sitzung'));
  const [ausArt, setAusArt] = useState(/** @type {'persoenlich' | 'zugang'} */ ('persoenlich'));
  const [fehler, setFehler] = useState(/** @type {string | null} */ (null));
  const [sendet, setSendet] = useState(false);
  useEffect(() => { dialog.current?.showModal(); }, []);
  const beschluss = art === 'annehmen' || art === 'ablehnen';

  const absenden = async (/** @type {Event} */ e) => {
    e.preventDefault();
    const client = supabase();
    if (!client) return;
    setSendet(true);
    const r = await schritt(client, a.id, aenderung(art, { datum, form, art: ausArt }));
    setSendet(false);
    if (r === true) { dialog.current?.close(); fertig(true); } else setFehler(A.fehler[r.fehler]);
  };
  const titel = D[art];
  return (
    <dialog class="dialog-einladen" ref={dialog} aria-labelledby="schritt-titel" onClose={() => fertig(false)}>
      <form class="dialog-inhalt" onSubmit={absenden}>
        <h2 id="schritt-titel">{titel}</h2>
        <div class="zeile"><span>{A.antrag}</span><span><b>{a.name}</b>{a.antrag_am ? `, ${A.eingang} ${datumKurz(a.antrag_am)}` : ''}</span></div>
        {fehler && <div class="meldung fehler" role="alert"><Icon name="warnung" /><span>{fehler}</span></div>}
        {(beschluss || art === 'aushaendigen') && (
          <div class="feld">
            <label for="schritt-datum">{beschluss ? D.beschlussAm : D.ausgehaendigtAm}<span class="pflicht"> *</span></label>
            <input id="schritt-datum" type="date" required value={datum} max={art === 'aushaendigen' ? heute() : undefined} onInput={e => setDatum(e.currentTarget.value)} />
          </div>
        )}
        {beschluss && (
          <fieldset class="optionen" aria-label={D.beschlussForm}><legend class="unsichtbar">{D.beschlussForm}</legend>
            {/** @type {const} */ (['sitzung', 'umlauf']).map(w => (
              <label class={form === w ? 'option an' : 'option'} key={w}><input type="radio" name="form" checked={form === w} onChange={() => setForm(w)} />{D.formen[w]}</label>
            ))}
          </fieldset>
        )}
        {art === 'aushaendigen' && (
          <fieldset class="optionen" aria-label={D.wie}><legend class="unsichtbar">{D.wie}</legend>
            {/** @type {const} */ (['persoenlich', 'zugang']).map(w => (
              <label class={ausArt === w ? 'option an' : 'option'} key={w}><input type="radio" name="art" checked={ausArt === w} onChange={() => setAusArt(w)} />{D.arten[w]}</label>
            ))}
          </fieldset>
        )}
        <p class="leise klein-text">{art === 'annehmen' ? D.annehmenText : art === 'ablehnen' ? D.ablehnenText : art === 'zurueckziehen' ? D.zurueckziehenText : D.aushaendigenText(a.name)}</p>
        <div class="knoepfe">
          <button type="button" class="knopf sekundaer" onClick={() => dialog.current?.close()}>{D.abbrechen}</button>
          <button type="submit" class={art === 'ablehnen' ? 'knopf primaer gefahr' : 'knopf primaer'} disabled={sendet}>
            <Icon name="ok" />{art === 'aushaendigen' ? D.eintragen : art === 'annehmen' ? A.annehmen : art === 'ablehnen' ? A.ablehnen : D.bestaetigen}
          </button>
        </div>
      </form>
    </dialog>
  );
}

/** @param {{ id: string }} props */
function AntragDetail({ id }) {
  const [a, setA] = useState(/** @type {Antrag | 'unbekannt' | null | 'laedt'} */ ('laedt'));
  const [offen, setOffen] = useState(/** @type {'annehmen' | 'ablehnen' | 'zurueckziehen' | 'aushaendigen' | null} */ (null));
  const laden = () => {
    const client = supabase();
    if (!client) { setA(null); return; }
    ladeAntrag(client, id, heute()).then(setA);
  };
  useEffect(laden, [id]);

  if (a === 'laedt') return <p class="leise" role="status">{A.laedt}</p>;
  if (a === null) return <div class="meldung fehler" role="alert"><Icon name="warnung" /><span>{A.ladeFehler}</span></div>;
  if (a === 'unbekannt') return <><div class="pfad"><a href={adresse('mitglieder/aufnahme')}>{A.titel}</a></div><p>{A.unbekannt}</p></>;

  const S = A.schritte;
  const s = naechsterSchritt(a);
  const entschieden = a.status !== 'beantragt';
  const klasse = (/** @type {boolean} */ fertig, /** @type {boolean} */ jetzt) => fertig ? 'fertig' : jetzt ? 'jetzt' : '';
  const entscheidung = a.status === 'abgelehnt' ? S.abgelehnt(datumKurz(a.beschluss_am ?? ''))
    : a.status === 'zurueckgezogen' ? S.zurueckgezogen
    : a.beschluss_am ? S.angenommen(datumKurz(a.beschluss_am)) : S.entscheidungOffen;
  return (
    <>
      <div class="pfad"><a href={adresse('mitglieder')}>{T.zurueck}</a> › <a href={adresse('mitglieder/aufnahme')}>{A.titel}</a> › {a.name}</div>
      <div class="kopf-detail">
        <div><h1>{a.name}</h1><div class="unter"><Stand a={a} />{a.antrag_am && <span class="leise klein-text">{A.antrag} {A.eingang} {datumKurz(a.antrag_am)}</span>}</div></div>
        {a.status === 'aktiv'
          ? <a class="knopf sekundaer" href={adresse(`mitglieder/${a.id}`)}>{A.zumMitglied}</a>
          : s && <a class="knopf sekundaer" href={adresse(`mitglieder/aufnahme/${a.id}/bearbeiten`)}><Icon name="stift" />{A.bearbeitenKurz}</a>}
      </div>
      <div class="raster">
        <section class="box"><h2>{A.titel}</h2>
          <ol class="schritte">
            <li class="fertig"><span class="nr">1</span><span><b>{S.eingang}</b><small>{a.antrag_am ? A.eingangText(datumKurz(a.antrag_am), a.antrag_form ? A.formen[a.antrag_form] : '') : ''}</small></span></li>
            <li class={klasse(entschieden, !entschieden)}><span class="nr">2</span><span><b>{S.entscheidung}</b><small>{entscheidung}</small>
              {s === 'entscheiden' && <span class="knoepfe">
                <button type="button" class="knopf primaer klein" onClick={() => setOffen('annehmen')}><Icon name="ok" />{A.annehmen}</button>
                <button type="button" class="knopf sekundaer klein" onClick={() => setOffen('ablehnen')}>{A.ablehnen}</button>
                <button type="button" class="knopf sekundaer klein" onClick={() => setOffen('zurueckziehen')}>{A.zurueckziehen}</button>
              </span>}</span></li>
            <li class={klasse(a.status === 'aktiv', s === 'aushaendigen')}><span class="nr">3</span><span><b>{S.aushaendigen}</b>
              <small>{a.ausgehaendigt_am ? S.ausgehaendigt(datumKurz(a.ausgehaendigt_am)) : s === 'aushaendigen' ? S.ausstehend : S.nachAnnahme}</small>
              {s === 'aushaendigen' && <span class="knoepfe">
                <a class="knopf sekundaer klein" href={adresse(`mitglieder/aufnahme/${a.id}/bestaetigung`)}><Icon name="drucken" />{A.drucken}</a>
                <button type="button" class="knopf primaer klein" onClick={() => setOffen('aushaendigen')}><Icon name="ok" />{A.aushaendigungEintragen}</button>
                <button type="button" class="knopf sekundaer klein" onClick={() => setOffen('zurueckziehen')}>{A.zurueckziehen}</button>
              </span>}</span></li>
            <li class={klasse(a.status === 'aktiv', false)}><span class="nr">4</span><span><b>{S.mitglied}</b><small>{a.eingetreten_am ? S.seit(datumKurz(a.eingetreten_am)) : S.wirksam}</small></span></li>
          </ol>
        </section>
        <section class="box"><h2>{A.angaben}</h2><dl>
          <dt>{T.anschrift}</dt><dd>{a.strasse ? <>{a.strasse}<br />{a.plz} {a.ort}</> : <span class="leise">{T.nichtAngegeben}</span>}</dd>
          <dt>{T.email}</dt><dd>{a.email ?? <span class="leise">{T.nichtAngegeben}</span>}</dd>
          {a.art === 'natuerlich' && <><dt>{T.volljaehrig}</dt><dd>{a.volljaehrig === null ? T.nichtAngegeben : a.volljaehrig ? T.ja : T.nein}</dd></>}
          {a.ansprechperson && <><dt>{Texte.mitglieder.formular.ansprechperson}</dt><dd>{a.ansprechperson}</dd></>}
          <dt>{A.datenschutzLabel}</dt><dd>{a.datenschutzhinweis ? A.zurKenntnis : <span class="leise">{A.nichtVermerkt}</span>}</dd>
        </dl></section>
      </div>
      {offen && <SchrittDialog art={offen} a={a} fertig={ok => {
        setOffen(null);
        if (!ok) return;
        offeneLaden();
        if (offen === 'aushaendigen') gehe(adresse(`mitglieder/${a.id}`)); else laden();
      }} />}
    </>
  );
}

/**
 * Aufnahmebestätigung (Mockup M3, S6): Brief DIN A4, Druck über den Browser. Neutrale Anrede, keine Anrede gespeichert.
 * @param {{ id: string }} props
 */
function Bestaetigung({ id }) {
  const [a, setA] = useState(/** @type {Antrag | 'unbekannt' | null | 'laedt'} */ ('laedt'));
  useEffect(() => {
    const client = supabase();
    if (!client) { setA(null); return; }
    ladeAntrag(client, id, heute()).then(setA);
  }, [id]);
  if (a === 'laedt') return <p class="leise" role="status">{A.laedt}</p>;
  if (a === null || a === 'unbekannt') return <p>{A.unbekannt}</p>;
  const B = A.brief;
  // nur nach der Annahme (sonst gäbe es keinen Beschluss zu bestätigen)
  if (a.status !== 'aufgenommen' && a.status !== 'aktiv') return <><a href={zuAntrag(a.id)}>{B.zurueck}</a><p>{B.erstNachAnnahme}</p></>;
  const v = vereinStatus.value.zustand === 'verbunden' ? vereinStatus.value.verein : null;
  const vereinName = v?.name ?? Texte.verein;
  const anschrift = v ? [v.strasse, `${v.plz} ${v.ort}`] : Texte.rechtliches.anschriftErsatz;
  const vertretung = v?.vertretenDurch ?? Texte.rechtliches.impressum.vertretungAllgemein;
  return (
    <>
      <div class="nicht-drucken knoepfe-leiste">
        <a class="knopf sekundaer" href={zuAntrag(a.id)}>{B.zurueck}</a>
        <button type="button" class="knopf primaer" onClick={() => window.print()}><Icon name="drucken" />{B.drucken}</button>
        <span class="leise klein-text">{B.hinweis}</span>
      </div>
      <article class="brief" aria-label={B.titel}>
        <header class="briefkopf">
          <span class="brief-logo"><b>{vereinName}</b><small>{B.unterzeile}</small></span>
          <span class="brief-anschrift">{anschrift[0]}<br />{anschrift[1]}<br />{Texte.rechtliches.vereinsEmail}</span>
        </header>
        <p class="absender">{vereinName} · {anschrift[0]} · {anschrift[1]}</p>
        <p class="empfaenger">{a.name}{a.ansprechperson && <><br />{a.ansprechperson}</>}<br />{a.strasse}<br />{a.plz} {a.ort}</p>
        <p class="brief-datum">{B.ortDatum(v?.ort ?? Texte.rechtliches.ortErsatz, datumKurz(heute()))}</p>
        <h1>{B.titel}</h1>
        <p>{B.anrede(a.ansprechperson ?? a.name)}</p>
        <p>{B.text(datumKurz(a.antrag_am ?? ''), datumKurz(a.beschluss_am ?? ''))}</p>
        <p>{B.beitrag}</p>
        <p>{B.gruss}</p>
        <div class="unterschriften"><span>{B.unterschrift(vertretung)}</span><span>{B.ausgehaendigt}</span></div>
        <footer class="brief-fuss">
          <span><b>{B.vorstand}</b><br />{vertretung}</span>
          <span><b>{B.kontakt}</b><br />{Texte.rechtliches.vereinsEmail}</span>
          <span><b>{B.verein}</b><br />{v?.registereintrag ?? B.register}</span>
        </footer>
      </article>
    </>
  );
}
