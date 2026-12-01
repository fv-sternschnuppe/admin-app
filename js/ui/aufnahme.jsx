/*
 * Verein → Mitglieder → Aufnahme (Mockup M3): Anträge, Entscheidung des Vorstands, Aufnahmebestätigung (Druck),
 * Aushändigung. Die Regeln (Übergänge, Eintritt erst mit der Aushändigung) erzwingt die Datenbank (M3a).
 * Satzung: § 4 Abs. 1–2
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { aenderung, ladeAntraege, ladeAntrag, loeschenAb, naechsterSchritt, schritt } from '../daten/aufnahme.js';
import { euro } from '../daten/beitraege.js';
import { ladeEingang, ladeZuletztVerworfen, verwerfbar, verwerfen } from '../daten/beitritt.js';
import { supabase } from '../daten/supabase.js';
import { adresse } from '../route.js';
import { Texte } from '../texte.js';
import { datumIso, datumKurz } from '../zeit.js';
import { Brief } from './brief.jsx';
import { gehe, offeneLaden } from './core.js';
import { Icon } from './icons.jsx';
import { lastschriftFuerBestaetigung, MandatImAntrag } from './mandate.jsx';
import { Reiter } from './mitglieder.jsx';

const A = Texte.aufnahme;
const T = Texte.mitglieder;
const D = A.dialog;
const O = A.online;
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
  const [verworfen, setVerworfen] = useState(/** @type {{ am: string, von: string | null } | null} */ (null));
  useEffect(() => {
    const client = supabase();
    if (!client) { setListe(null); return; }
    ladeAntraege(client, heute()).then(setListe);
    ladeZuletztVerworfen(client).then(setVerworfen);
  }, []);
  const online = Array.isArray(liste) && liste.some(a => a.antrag_form === 'online');
  return (
    <>
      <div class="pfad">{T.pfad} › {T.titel} › {A.titel}</div>
      <div class="seitentitel">
        <h1>{T.titel}</h1>
        <a class="knopf primaer schwebend-mobil" href={adresse('mitglieder/aufnahme/neu')}><Icon name="plus" /><span>{A.erfassen}</span></a>
      </div>
      <Reiter aktiv="aufnahme" />
      <div class="kasten-info"><Icon name="info" /><span>{online ? O.hinweis : A.hinweis}</span></div>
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
                <td><Form a={a} /></td>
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
      {verworfen && <p class="leise klein-text">{O.verworfen(datumKurz(verworfen.am.slice(0, 10)), verworfen.von ?? '')}</p>}
    </>
  );
}

/** Form des Antrags; „Online“ hervorgehoben (Mockup M6, S6) @param {{ a: Antrag }} props */
function Form({ a }) {
  if (a.antrag_form === 'online') return <span class="status neu"><Icon name="post" />{O.form}</span>;
  return <>{a.antrag_form ? A.formen[a.antrag_form] : ''}</>;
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
  const [verwerfenOffen, setVerwerfenOffen] = useState(false);
  const [eingang, setEingang] = useState(/** @type {string | null} */ (null));
  const laden = () => {
    const client = supabase();
    if (!client) { setA(null); return; }
    ladeAntrag(client, id, heute()).then(x => {
      setA(x);
      // Uhrzeit des Online-Eingangs aus dem Änderungsprotokoll (angelegt durch die Edge Function)
      if (x && x !== 'unbekannt' && x.antrag_form === 'online') {
        ladeEingang(client, id).then(setEingang);
      }
    });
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
        <div><h1>{a.name}</h1><div class="unter"><Stand a={a} />{a.antrag_form === 'online' && <Form a={a} />}{a.antrag_am && <span class="leise klein-text">{A.antrag} {A.eingang} {datumKurz(a.antrag_am)}</span>}</div></div>
        {a.status === 'aktiv'
          ? <a class="knopf sekundaer" href={adresse(`mitglieder/${a.id}`)}>{A.zumMitglied}</a>
          : s && <a class="knopf sekundaer" href={adresse(`mitglieder/aufnahme/${a.id}/bearbeiten`)}><Icon name="stift" />{A.bearbeitenKurz}</a>}
      </div>
      <div class="raster">
        <section class="box"><h2>{A.titel}</h2>
          <ol class="schritte">
            <li class="fertig"><span class="nr">1</span><span><b>{S.eingang}</b><small>{a.antrag_form === 'online'
              ? `${datumKurz(a.antrag_am ?? '')}${eingang ? `, ${uhrzeit(eingang)}` : ''} · ${O.eingang} · ${O.erklaert}`
              : a.antrag_am ? A.eingangText(datumKurz(a.antrag_am), a.antrag_form ? A.formen[a.antrag_form] : '') : ''}</small></span></li>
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
          {verwerfbar(a) && (
            <div class="kasten-warnung"><Icon name="warnung" /><span><b>{O.ungeprueft}</b> {O.ungeprueftText}
              <span class="knoepfe"><button type="button" class="knopf sekundaer klein" onClick={() => setVerwerfenOffen(true)}>{O.verwerfen}</button></span></span></div>
          )}
        </section>
        <div class="spalte"><section class="box"><h2>{A.angaben}</h2><dl>
          <dt>{T.anschrift}</dt><dd>{a.strasse ? <>{a.strasse}<br />{a.plz} {a.ort}</> : <span class="leise">{T.nichtAngegeben}</span>}</dd>
          <dt>{T.email}</dt><dd>{a.email ?? <span class="leise">{T.nichtAngegeben}</span>}</dd>
          <dt>{T.telefon}</dt><dd>{a.telefon ?? <span class="leise">{T.nichtAngegeben}</span>}</dd>
          {a.art === 'natuerlich' && <><dt>{T.volljaehrig}</dt><dd>{a.volljaehrig === null ? T.nichtAngegeben : a.volljaehrig ? (a.antrag_form === 'online' ? O.selbstErklaert : T.ja) : T.nein}</dd></>}
          {a.ansprechperson && <><dt>{Texte.mitglieder.formular.ansprechperson}</dt><dd>{a.ansprechperson}</dd></>}
          <dt>{A.datenschutzLabel}</dt><dd>{a.datenschutzhinweis ? A.zurKenntnis : <span class="leise">{A.nichtVermerkt}</span>}</dd>
          {a.satzung_anerkannt && <><dt>{O.satzung}</dt><dd>{O.anerkannt(datumKurz(a.antrag_am ?? ''))}</dd></>}
        </dl></section>
        {/* Beitrag laut Antrag (B2c, ADR 0014) – nach der Aufnahme gilt der Beitrag am Mitglied */}
        <section class="box"><h2>{A.beitragBox} <span class="leise klein-text">§ 5</span></h2><dl>
          <dt>{A.lautAntrag}</dt><dd>{a.antrag_beitrag
            ? <>{A.jeJahr(euro(a.antrag_beitrag))}<span class="unterzeile">{A.erklaert(datumKurz(a.antrag_am ?? ''), a.antrag_form === 'online' ? O.eingang : '')}</span></>
            : <span class="leise">{A.ohneBeitrag}</span>}</dd>
          <dt>{A.einzugsmonat}</dt><dd>{a.eingetreten_am ? Texte.beitraege.monate[Number(a.eingetreten_am.slice(5, 7)) - 1] : <span class="leise">{A.einzugOffen}</span>}</dd>
        </dl>{!a.eingetreten_am && a.antrag_beitrag ? <p class="leise klein-text">{A.uebernahme}</p> : null}</section>
        {/* Online-Mandat (B5c, Mockup B5 S13) */}
        {a.antrag_form === 'online' && <MandatImAntrag key={a.status} antragId={a.id} />}</div>
      </div>
      {verwerfenOffen && <VerwerfenDialog a={a} fertig={ok => {
        setVerwerfenOffen(false);
        if (!ok) return;
        offeneLaden();
        gehe(adresse('mitglieder/aufnahme'));
      }} />}
      {offen && <SchrittDialog art={offen} a={a} fertig={ok => {
        setOffen(null);
        if (!ok) return;
        offeneLaden();
        if (offen === 'aushaendigen') gehe(adresse(`mitglieder/${a.id}`)); else laden();
      }} />}
    </>
  );
}

/** @param {string} zeitpunkt ISO mit Zeitzone */
const uhrzeit = zeitpunkt => new Intl.DateTimeFormat('de-DE', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Berlin' }).format(new Date(zeitpunkt));

/**
 * Online-Antrag als Spam verwerfen (Mockup M6, S8) – mit Rückfrage; echte Anträge werden abgelehnt.
 * @param {{ a: Antrag, fertig: (ok: boolean) => void }} props
 */
function VerwerfenDialog({ a, fertig }) {
  const dialog = useRef(/** @type {HTMLDialogElement | null} */ (null));
  const [fehler, setFehler] = useState(/** @type {string | null} */ (null));
  const [sendet, setSendet] = useState(false);
  useEffect(() => { dialog.current?.showModal(); }, []);
  const absenden = async (/** @type {Event} */ e) => {
    e.preventDefault();
    const client = supabase();
    if (!client) return;
    setSendet(true);
    const r = await verwerfen(client, a.id);
    setSendet(false);
    if (r === true) { dialog.current?.close(); fertig(true); } else setFehler(O.fehler[r.fehler]);
  };
  return (
    <dialog class="dialog-einladen" ref={dialog} aria-labelledby="verwerfen-titel" onClose={() => fertig(false)}>
      <form class="dialog-inhalt" onSubmit={absenden}>
        <h2 id="verwerfen-titel">{O.dialogTitel}</h2>
        <div class="zeile"><span>{A.antrag}</span><span><b>{a.name}</b>, {O.online(datumKurz(a.antrag_am ?? ''))}</span></div>
        {fehler && <div class="meldung fehler" role="alert"><Icon name="warnung" /><span>{fehler}</span></div>}
        <p class="klein-text">{O.dialogText}</p>
        <p class="leise klein-text">{O.dialogHinweis}</p>
        <div class="knoepfe">
          <button type="button" class="knopf sekundaer" onClick={() => dialog.current?.close()}>{D.abbrechen}</button>
          <button type="submit" class="knopf primaer gefahr" disabled={sendet}>{O.verwerfenKnopf}</button>
        </div>
      </form>
    </dialog>
  );
}

/**
 * Aufnahmebestätigung (Mockup M3, S6): Brief DIN A4, Druck über den Browser.
 * @param {{ id: string }} props
 */
function Bestaetigung({ id }) {
  const [a, setA] = useState(/** @type {Antrag | 'unbekannt' | null | 'laedt'} */ ('laedt'));
  const [ls, setLs] = useState(/** @type {Awaited<ReturnType<typeof lastschriftFuerBestaetigung>>} */ (null));
  useEffect(() => {
    const client = supabase();
    if (!client) { setA(null); return; }
    ladeAntrag(client, id, heute()).then(async x => {
      if (x && x !== 'unbekannt' && x.antrag_form === 'online') setLs(await lastschriftFuerBestaetigung(x.id, x.antrag_beitrag ?? null, x.eingetreten_am));
      setA(x);
    });
  }, [id]);
  if (a === 'laedt') return <p class="leise" role="status">{A.laedt}</p>;
  if (a === null || a === 'unbekannt') return <p>{A.unbekannt}</p>;
  const B = A.brief;
  // nur nach der Annahme (sonst gäbe es keinen Beschluss zu bestätigen)
  if (a.status !== 'aufgenommen' && a.status !== 'aktiv') return <><a href={zuAntrag(a.id)}>{B.zurueck}</a><p>{B.erstNachAnnahme}</p></>;
  const text = B.text(datumKurz(a.antrag_am ?? ''), datumKurz(a.beschluss_am ?? ''));
  if (!ls) {
    return <Brief titel={B.titel} zurueck={{ href: zuAntrag(a.id), text: B.zurueck }} an={a} zusatz={B.ausgehaendigt} absaetze={[text, B.beitrag, B.gruss]} />;
  }
  // mit Online-Mandat: Lastschrift und Vorabinformation (Mockup B5, S14)
  return (
    <Brief titel={B.titel} zurueck={{ href: zuAntrag(a.id), text: B.zurueck }} an={a} zusatz={B.ausgehaendigt} absaetze={[text, B.beitragMandat(euro(ls.betrag))]}>
      <div class="bank lastschrift">
        <span>{B.glaeubiger}</span><span>{ls.glaeubiger ?? B.leer}</span>
        <span>{B.referenz}</span><span><b>{ls.referenz ?? B.leer}</b></span>
        <span>{B.konto}</span><span>{ls.kontoinhaber} · {ls.ibanKurz}</span>
        <span>{B.einzug}</span><span>{B.einzugText(euro(ls.betrag), datumKurz(ls.erster), Texte.beitraege.monate[Number(ls.erster.slice(5, 7)) - 1])}</span>
      </div>
      <p class="klein-text">{B.vorab}</p>
      <p>{B.gruss}</p>
    </Brief>
  );
}
