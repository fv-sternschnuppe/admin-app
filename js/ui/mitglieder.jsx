/*
 * Verein → Mitglieder (Mockup M2): Liste mit Suche und Filtern, Detail mit Verlauf, Anlegen und Bearbeiten.
 * Rechte erzwingt die Datenbank; gesperrte Felder spiegeln sie nur.
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import {
  antragMindest, filtere, formular, ladeMitglied, ladeMitglieder, ladeVerlauf, pruefe, speichere, zeileAus,
} from '../daten/mitglieder.js';
import { ladeAntrag } from '../daten/aufnahme.js';
import { endenZumJahreswechsel, stand } from '../daten/austritt.js';
import { betragEingabe, euro, ladeMindestbeitraege } from '../daten/beitraege.js';
import { darfEintritt } from '../daten/rolle.js';
import { supabase } from '../daten/supabase.js';
import { AMT_NAMEN } from '../regeln/aemter.js';
import { adresse } from '../route.js';
import { Texte } from '../texte.js';
import { datumIso, datumKurz } from '../zeit.js';
import { gehe, offeneAntraege, offeneLaden, rolle } from './core.js';
import { Icon } from './icons.jsx';
import { Aufnahme } from './aufnahme.jsx';
import { EndeAbschnitt, Kuendigungsbestaetigung } from './austritt.jsx';
import { BeitragBox } from './beitraege.jsx';
import { AusschlussHinweis } from './mahnungen.jsx';
import { MandatFormular } from './mandate.jsx';
import { SpendenAmMitglied } from './spenden.jsx';

const T = Texte.mitglieder;
const F = T.formular;
/** @typedef {import('../daten/mitglieder.js').Mitglied} Mitglied */

/** @param {{ unter?: string }} props */
export function Mitglieder({ unter }) {
  if (!unter) return <Liste />;
  if (unter === 'aufnahme' || unter.startsWith('aufnahme/')) {
    const rest = unter.slice('aufnahme/'.length);
    if (rest === 'neu') return <Bearbeiten key="antrag-neu" id={null} als="antrag" />;
    if (rest.endsWith('/bearbeiten')) return <Bearbeiten key={unter} id={rest.split('/')[0]} als="antrag" />;
    return <Aufnahme key={unter} unter={unter === 'aufnahme' ? '' : rest} />;
  }
  // key: beim Wechsel zwischen Unterseiten (z. B. Bearbeiten → Neu) den Zustand nicht übernehmen
  if (unter === 'neu') return <Bearbeiten key="neu" id={null} />;
  const [id, zusatz] = unter.split('/');
  // Kündigungsbestätigung wie der Abschnitt nur für Vorsitz, Stellv., Administrator
  if (zusatz === 'mandat') return <MandatFormular key={unter} id={id} />;
  if (zusatz === 'kuendigung') return darfEintritt(rolle.value) ? <Kuendigungsbestaetigung key={unter} id={id} /> : <Detail key={unter} id={id} />;
  return zusatz === 'bearbeiten' ? <Bearbeiten key={unter} id={id} /> : <Detail key={unter} id={id} />;
}

const heute = () => datumIso(new Date());
const zuMitglied = (/** @type {string} */ id) => adresse(`mitglieder/${id}`);

/**
 * Reiter „Mitglieder | Aufnahme (Zahl offener Anträge)“ (Mockup M3, S1).
 * @param {{ aktiv: 'mitglieder' | 'aufnahme' }} props
 */
export function Reiter({ aktiv }) {
  const n = offeneAntraege.value;
  return (
    <nav class="reiter" aria-label={T.titel}>
      <a href={adresse('mitglieder')} aria-current={aktiv === 'mitglieder' ? 'page' : undefined}>{T.titel}</a>
      <a href={adresse('mitglieder/aufnahme')} aria-current={aktiv === 'aufnahme' ? 'page' : undefined}>
        {Texte.aufnahme.titel}{n > 0 && <span class="zahl" aria-label={Texte.aufnahme.offen(n)}>{n}</span>}
      </a>
    </nav>
  );
}

/** @param {{ m: Mitglied }} props */
function Status({ m }) {
  const s = stand(m, heute());
  if (s.stand === 'aktiv') return <span class="status ok"><Icon name="ok" />{T.aktiv}</span>;
  const text = T.stand[s.stand](datumKurz(s.am ?? ''));
  return s.stand === 'gekuendigt'
    ? <span class="status warten"><Icon name="uhr" />{text}</span>
    : <span class="status keins"><Icon name="strich" />{text}</span>;
}

/** @param {{ m: Mitglied }} props */
function Art({ m }) {
  return <span class="art"><Icon name={m.art === 'juristisch' ? 'haus' : 'person'} />{T.art[m.art]}</span>;
}

/** @param {{ m: Mitglied }} props */
function Stimme({ m }) {
  if (m.stimmberechtigt) return <span class="stimme"><Icon name="haken" />{m.ausgetreten_am ? T.jaBis(datumKurz(m.ausgetreten_am)) : T.ja}</span>;
  return <span class="stimme nein">{m.aktuell && m.art === 'natuerlich' && m.volljaehrig === null ? T.alterOffen : T.nein}</span>;
}

/** @param {{ m: Mitglied }} props */
const Hinweis = ({ m }) => <>{m.amt ? AMT_NAMEN[m.amt] : m.ansprechperson ? T.ansprech(m.ansprechperson) : ''}</>;

/**
 * Gruppe von Umschaltknöpfen (aria-pressed).
 * @template {string} W
 * @param {{ bez: string, werte: Record<W, string>, wert: W, setze: (w: W) => void }} props
 */
function Wahl({ bez, werte, wert, setze }) {
  return (
    <div class="wahl" role="group" aria-label={bez}>
      <span class="bez">{bez}</span>
      {/** @type {W[]} */ (Object.keys(werte)).map(w => (
        <button type="button" key={w} aria-pressed={w === wert} onClick={() => setze(w)}>{werte[w]}</button>
      ))}
    </div>
  );
}

function Liste() {
  const [liste, setListe] = useState(/** @type {Mitglied[] | null | 'laedt'} */ ('laedt'));
  const [filter, setFilter] = useState(/** @type {import('../daten/mitglieder.js').Filter} */ ({ suche: '', status: 'aktuell', stimme: 'egal' }));
  useEffect(() => {
    const client = supabase();
    if (!client) { setListe(null); return; }
    ladeMitglieder(client, heute()).then(setListe);
  }, []);

  const treffer = Array.isArray(liste) ? filtere(liste, filter) : [];
  const jahreswechsel = Array.isArray(liste) ? endenZumJahreswechsel(liste, heute()) : 0;
  const gefiltert = filter.suche !== '' || filter.stimme !== 'egal' || filter.status !== 'aktuell';
  return (
    <>
      <div class="pfad">{T.pfad} › {T.titel}</div>
      <div class="seitentitel">
        <h1>{T.titel}</h1>
        <a class="knopf primaer schwebend-mobil" href={adresse('mitglieder/neu')}><Icon name="plus" /><span>{T.anlegen}</span></a>
      </div>
      <Reiter aktiv="mitglieder" />
      {jahreswechsel > 0 && <div class="kasten-info"><Icon name="info" /><span>{T.jahreswechsel(jahreswechsel, datumKurz(`${heute().slice(0, 4)}-12-31`))}</span></div>}
      <div class="werkzeug">
        <label class="suche"><Icon name="suche" /><span class="unsichtbar">{T.sucheLabel}</span>
          <input type="search" placeholder={T.suche} value={filter.suche} onInput={e => setFilter({ ...filter, suche: e.currentTarget.value })} />
        </label>
        <Wahl bez={T.status} werte={T.stati} wert={filter.status} setze={status => setFilter({ ...filter, status })} />
        <Wahl bez={T.stimme} werte={T.stimmen} wert={filter.stimme} setze={stimme => setFilter({ ...filter, stimme })} />
      </div>
      {liste === 'laedt' && <p class="leise" role="status">{T.laedt}</p>}
      {liste === null && <div class="meldung fehler" role="alert"><Icon name="warnung" /><span>{T.ladeFehler}</span></div>}
      {Array.isArray(liste) && <>
        <p class="zusammenfassung" role="status">
          {T.zusammenfassung(treffer.length, treffer.filter(m => m.stimmberechtigt).length, filter.status)}
          {gefiltert && <> · <button type="button" class="verweis" onClick={() => setFilter({ suche: '', status: 'aktuell', stimme: 'egal' })}>{T.zuruecksetzen}</button></>}
        </p>
        {treffer.length === 0 ? <p class="leise">{T.keine}</p> : <>
          <table class="tabelle nur-breit-tabelle">
            <thead><tr>{Object.values(T.spalten).map(s => <th scope="col" key={s}>{s}</th>)}</tr></thead>
            <tbody>
              {treffer.map(m => (
                <tr key={m.id}>
                  <th scope="row"><a class="name" href={zuMitglied(m.id)}>{m.name}</a><br /><Art m={m} /></th>
                  <td>{m.email ?? <span class="leise">{T.keineEmail}</span>}<small>{m.ort ?? ''}</small></td>
                  <td>{datumKurz(m.eingetreten_am)}</td>
                  <td><Status m={m} /></td>
                  <td><Stimme m={m} /></td>
                  <td class="leise klein-text"><Hinweis m={m} /></td>
                </tr>
              ))}
            </tbody>
          </table>
          <div class="karten nur-schmal-karten">
            {treffer.map(m => (
              <a class="mkarte" href={zuMitglied(m.id)} key={m.id}>
                <span class="oben"><span class="name">{m.name}</span><Status m={m} /></span>
                <span class="unter"><span>{m.ort ?? ''}</span><span>{T.seit} {datumKurz(m.eingetreten_am)}</span><span>{T.stimme}: <Stimme m={m} /></span></span>
              </a>
            ))}
          </div>
        </>}
      </>}
    </>
  );
}

/**
 * Wert im Verlauf lesbar machen.
 * @param {string} feld
 * @param {unknown} w
 */
function wert(feld, w) {
  if (w === null || w === undefined || w === '') return T.leer;
  if (typeof w === 'boolean') return w ? T.ja : T.nein;
  if (feld === 'art') return T.art[/** @type {'natuerlich' | 'juristisch'} */ (w)] ?? String(w);
  if (feld === 'amt') return AMT_NAMEN[/** @type {import('../regeln/aemter.js').Amt} */ (w)] ?? String(w);
  const A = Texte.aufnahme;
  /** @type {Record<string, Record<string, string>>} */
  const werte = {
    status: A.stati, antrag_form: A.formen, beschluss_form: A.dialog.formen, aushaendigung_art: A.dialog.arten,
    kuendigung_form: Texte.austritt.dialog.formen, ausschluss_form: A.dialog.formen,
  };
  if (werte[feld]?.[String(w)]) return werte[feld][String(w)];
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(w))) return datumKurz(String(w));
  return String(w);
}

/** @param {{ id: string }} props */
function Detail({ id }) {
  const [m, setM] = useState(/** @type {Mitglied | 'unbekannt' | null | 'laedt'} */ ('laedt'));
  const [verlauf, setVerlauf] = useState(/** @type {import('../daten/mitglieder.js').Eintrag[] | null} */ (null));
  const laden = () => {
    const client = supabase();
    if (!client) { setM(null); return; }
    (async () => {
      const [mitglied, verlauf] = await Promise.all([ladeMitglied(client, id, heute()), ladeVerlauf(client, id)]);
      setM(mitglied);
      setVerlauf(verlauf);
    })();
  };
  useEffect(laden, [id]);

  if (m === 'laedt') return <p class="leise" role="status">{T.laedt}</p>;
  if (m === null) return <div class="meldung fehler" role="alert"><Icon name="warnung" /><span>{T.ladeFehler}</span></div>;
  if (m === 'unbekannt') return <><Zurueck /><p>{T.unbekannt}</p></>;
  if (!m.eingetreten_am) return <><Zurueck /><p><a href={adresse(`mitglieder/aufnahme/${m.id}`)}>{T.zumAntrag}</a></p></>;
  const stimm = m.stimmberechtigt ? (m.ausgetreten_am ? T.stimmBis(datumKurz(m.ausgetreten_am)) : m.art === 'juristisch' ? T.stimmOrg : T.stimmJa)
    : !m.aktuell ? T.stimmEnde : m.volljaehrig === null ? T.stimmOffen : T.stimmNein;
  return (
    <>
      <div class="pfad"><a href={adresse('mitglieder')}>{T.zurueck}</a> › {m.name}</div>
      <div class="kopf-detail">
        <div><h1>{m.name}</h1><div class="unter"><Status m={m} /><Art m={m} /><span class="leise klein-text">{T.seit} {datumKurz(m.eingetreten_am)}</span></div></div>
        <a class="knopf sekundaer" href={adresse(`mitglieder/${m.id}/bearbeiten`)}><Icon name="stift" />{T.bearbeiten}</a>
      </div>
      <AusschlussHinweis m={m} />
      <div class="raster">
        <div class="spalte">
          <section class="box"><h2>{T.kontakt}</h2><dl>
            {m.ansprechperson && <><dt>{F.ansprechperson}</dt><dd>{m.ansprechperson}</dd></>}
            <dt>{T.anschrift}</dt><dd>{m.strasse ? <>{m.strasse}<br />{m.plz} {m.ort}</> : <span class="leise">{T.nichtAngegeben}</span>}</dd>
            <dt>{T.email}</dt><dd>{m.email ?? <span class="leise">{T.nichtAngegeben}</span>}</dd>
            <dt>{T.telefon}</dt><dd>{m.telefon ?? <span class="leise">{T.nichtAngegeben}</span>}</dd>
          </dl></section>
          <section class="box"><h2>{T.mitgliedschaft}</h2><dl>
            <dt>{T.seit}</dt><dd>{datumKurz(m.eingetreten_am)}</dd>
            <dt>{T.ende}</dt><dd><Ende m={m} /></dd>
            {m.art === 'natuerlich' && <><dt>{T.volljaehrig}</dt><dd>{m.volljaehrig === null ? T.nichtAngegeben : m.volljaehrig ? T.ja : T.nein}</dd></>}
            <dt>{T.stimmberechtigt}</dt><dd>{stimm} <span class="leise">(§ 4 Abs. 7)</span></dd>
            <dt>{T.amt}</dt><dd>{m.amt ? AMT_NAMEN[m.amt] : <span class="leise">{T.keinAmt}</span>}</dd>
          </dl></section>
          {darfEintritt(rolle.value) && <EndeAbschnitt m={m} geaendert={laden} />}
          <BeitragBox m={m} />
          <SpendenAmMitglied mitglied={m.id} />
        </div>
        <section class="box"><h2><Icon name="verlauf" />{T.verlauf}</h2>
          {verlauf === null ? <p class="leise klein-text">{T.laedt}</p>
            : verlauf.length === 0 ? <p class="leise klein-text">{T.verlaufLeer}</p>
            : <ol class="verlauf">
              {verlauf.map((e, i) => (
                <li key={i}>
                  <span class="wann">{datumKurz(e.am.slice(0, 10))}<br />{e.am.slice(11, 16)}</span>
                  <span>
                    <b>{e.tabelle === 'aemter' ? `${T.amtVerlauf}: ` : e.tabelle === 'profile' ? `${T.kontoVerlauf}: ` : T.tabelleVerlauf[e.tabelle] ? `${T.tabelleVerlauf[e.tabelle]}: ` : ''}{T.aktionen[e.aktion]}</b>
                    {e.aktion === 'geaendert' && e.felder.map(f => (
                      <span class="feldwechsel" key={f.feld}>{T.felder[f.feld] ?? f.feld}: <span class="alt">{wert(f.feld, f.alt)}</span> → {wert(f.feld, f.neu)}</span>
                    ))}
                    <span class="wer">{e.von ?? T.quelle[e.rolle] ?? T.unbekannteQuelle}</span>
                  </span>
                </li>
              ))}
            </ol>}
          <p class="leise klein-text">{T.verlaufHinweis}</p>
        </section>
      </div>
    </>
  );
}

/**
 * Ende der Mitgliedschaft mit Grund (Mockup M4, S5).
 * @param {{ m: Mitglied }} props
 */
function Ende({ m }) {
  if (!m.ausgetreten_am) return <span class="leise">{T.endeOffen}</span>;
  const G = T.endeGrund;
  const grund = m.status === 'ausgeschlossen' ? [G.ausschluss(Texte.aufnahme.dialog.formen[m.ausschluss_form ?? ''] ?? ''), '§ 4 Abs. 3–4']
    : m.status === 'verstorben' ? [G.verstorben, '§ 4 Abs. 3']
    : m.status === 'erloschen' ? [G.erloschen, '§ 4 Abs. 3']
    : m.kuendigung_am ? [G.kuendigung(datumKurz(m.kuendigung_am), Texte.austritt.dialog.formen[m.kuendigung_form ?? 'brief']), '§ 4 Abs. 3']
    : null;
  return <>{datumKurz(m.ausgetreten_am)}{grund && <> – {grund[0]} <span class="leise">{grund[1]}</span></>}</>;
}

const Zurueck = () => <div class="pfad"><a href={adresse('mitglieder')}>{T.zurueck}</a></div>;

/**
 * Feld mit Label, Hilfe und Fehler (verknüpft über aria-describedby).
 * @param {{ name: keyof import('../daten/mitglieder.js').Formular | 'kontoinhaber' | 'iban', label: string, pflicht?: boolean, hilfe?: string,
 *   fehler?: string, typ?: string, gesperrt?: boolean, f: any, setze: (name: string, w: string) => void, platzhalter?: string,
 *   einheit?: string }} props  einheit: z. B. „€“ hinter dem Feld (Betrag)
 */
export function Feld({ name, label, pflicht, hilfe, fehler, typ = 'text', gesperrt, f, setze, platzhalter, einheit }) {
  const beschr = [hilfe && `${name}-hilfe`, fehler && `${name}-fehler`].filter(Boolean).join(' ') || undefined;
  const eingabe = (
    <input id={`feld-${name}`} type={typ} value={f[name]} disabled={gesperrt} placeholder={platzhalter}
      inputMode={einheit ? 'decimal' : undefined}
      aria-invalid={fehler ? 'true' : undefined} aria-describedby={beschr} aria-required={pflicht || undefined}
      class={fehler ? 'fehler' : undefined} onInput={e => setze(name, e.currentTarget.value)} />
  );
  return (
    <div class="feld">
      <label for={`feld-${name}`}>{label}{pflicht && <span class="pflicht" title={F.pflicht}> *</span>}{gesperrt && <> <Icon name="schloss" /></>}</label>
      {einheit ? <span class="mit-einheit">{eingabe}<span class="einheit" aria-hidden="true">{einheit}</span></span> : eingabe}
      {fehler && <span class="fehlertext" id={`${name}-fehler`}><Icon name="warnung" />{fehler}</span>}
      {hilfe && <span class="hilfe" id={`${name}-hilfe`}>{hilfe}</span>}
    </div>
  );
}

/**
 * Anlegen bzw. Bearbeiten eines Mitglieds oder eines Aufnahmeantrags (M3: Eingang, Form, Datenschutzhinweise
 * statt Eintritt).
 * @param {{ id: string | null, als?: 'mitglied' | 'antrag' }} props
 */
function Bearbeiten({ id, als = 'mitglied' }) {
  const [m, setM] = useState(/** @type {Mitglied | 'unbekannt' | null | 'laedt' | 'neu'} */ (id ? 'laedt' : 'neu'));
  const [f, setF] = useState(formular(null, heute()));
  const [fehler, setFehler] = useState(/** @type {ReturnType<typeof pruefe>} */ ({}));
  const [meldung, setMeldung] = useState(/** @type {string | null} */ (null));
  const [speichert, setSpeichert] = useState(false);
  const liste = useRef(/** @type {HTMLDivElement | null} */ (null));
  // Mindestbeitrag für den Beitrag laut Antrag (B2c): am Tag des Antrags; Vorbelegung bei neuen Anträgen
  const [beschluesse, setBeschluesse] = useState(/** @type {import('../regeln/beitrag.js').Mindestbeitrag[] | null} */ (null));
  const [ursprung, setUrsprung] = useState(/** @type {ReturnType<typeof formular> | null} */ (null));
  useEffect(() => {
    const client = supabase();
    if (als !== 'antrag' || !client) return;
    ladeMindestbeitraege(client).then(b => {
      setBeschluesse(b);
      if (b && !id) setF(alt => alt.antrag_beitrag ? alt : { ...alt, antrag_beitrag: betragEingabe(antragMindest(alt, null, b, heute()) ?? 0) });
    });
  }, [id, als]);
  useEffect(() => {
    const client = supabase();
    if (!id) return;
    if (!client) { setM(null); return; }
    (als === 'antrag' ? ladeAntrag : ladeMitglied)(client, id, heute()).then(x => {
      setM(x);
      if (x && x !== 'unbekannt') { setF(formular(x, heute())); setUrsprung(formular(x, heute())); }
    });
  }, [id, als]);

  if (m === 'laedt') return <p class="leise" role="status">{T.laedt}</p>;
  if (m === null) return <div class="meldung fehler" role="alert"><Icon name="warnung" /><span>{T.ladeFehler}</span></div>;
  if (m === 'unbekannt') return <><Zurueck /><p>{T.unbekannt}</p></>;

  // Anzeige: Mindestbeitrag am Antragstag; Prüfung nur bei neuem Betrag oder Antragstag (wie die Datenbank)
  const mindest = antragMindest(f, null, beschluesse, heute());
  const r = rolle.value;
  const darf = darfEintritt(r);
  const eintrittGesperrt = id !== null && !darf;
  const emailGesperrt = m !== 'neu' && m.amtstraeger && !darf;
  const setze = (/** @type {string} */ name, /** @type {string | boolean} */ w) => setF({ ...f, [name]: w });
  const text = (/** @type {keyof typeof fehler} */ k) => fehler[k] === 'fehlt' ? F.fehlt[k] : fehler[k] === 'format' ? F.format[k]
    : fehler[k] === 'zuNiedrig' ? F.zuNiedrig(euro(mindest ?? 0)) : undefined;
  const nat = f.art === 'natuerlich';

  const absenden = async (/** @type {Event} */ e) => {
    e.preventDefault();
    const p = pruefe(f, als, antragMindest(f, ursprung, beschluesse, heute()));
    setFehler(p);
    if (Object.keys(p).length) { setMeldung(null); requestAnimationFrame(() => liste.current?.focus()); return; }
    const client = supabase();
    if (!client) return;
    setSpeichert(true);
    const ergebnis = await speichere(client, id, zeileAus(f, als === 'mitglied' ? 'mitglied' : id ? 'antrag' : 'neuer-antrag'));
    setSpeichert(false);
    if ('id' in ergebnis && als === 'antrag') offeneLaden();
    if ('id' in ergebnis) gehe(als === 'antrag' ? adresse(`mitglieder/aufnahme/${ergebnis.id}`) : zuMitglied(ergebnis.id));
    else setMeldung(F.fehler[ergebnis.fehler]);
  };

  const A = Texte.aufnahme;
  const antrag = als === 'antrag';
  const zurueck = antrag ? adresse(id ? `mitglieder/aufnahme/${id}` : 'mitglieder/aufnahme') : id ? zuMitglied(id) : adresse('mitglieder');
  const titel = antrag ? (id ? A.bearbeiten : A.erfassen) : id ? F.bearbeiten : F.neu;
  return (
    <>
      <div class="pfad"><a href={adresse('mitglieder')}>{T.zurueck}</a>{antrag && <> › <a href={adresse('mitglieder/aufnahme')}>{A.titel}</a></>} › {m === 'neu' ? (antrag ? A.erfassen : F.pfadNeu) : <>{m.name} › {T.bearbeiten}</>}</div>
      <div class="seitentitel"><h1>{titel}</h1></div>
      <form class="formular" onSubmit={absenden} noValidate>
        {meldung && <div class="meldung fehler" role="alert"><Icon name="warnung" /><span>{meldung}</span></div>}
        {Object.keys(fehler).length > 0 && (
          <div class="zusammen-fehler" role="alert" tabIndex={-1} ref={liste}>
            <Icon name="warnung" /><div><b>{F.pruefen}</b><ul>
              {/** @type {(keyof typeof fehler)[]} */ (Object.keys(fehler)).map(k => <li key={k}><a href={`#feld-${k}`} onClick={ev => { ev.preventDefault(); document.getElementById(`feld-${k}`)?.focus(); }}>{text(k)}</a></li>)}
            </ul></div>
          </div>
        )}
        <fieldset><legend>{F.art}<span class="pflicht"> *</span> <span class="leise klein-text">§ 4 Abs. 1</span></legend>
          <div class="optionen">
            {/** @type {const} */ (['natuerlich', 'juristisch']).map(a => (
              <label class={f.art === a ? 'option an' : 'option'} key={a}>
                <input type="radio" name="art" value={a} checked={f.art === a} onChange={() => setze('art', a)} />{F[a]}
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset><legend>{nat ? F.person : F.organisationTitel}</legend>
          {nat ? <>
            <div class="zeile2">
              <Feld name="vorname" label={F.vorname} pflicht f={f} setze={setze} fehler={text('vorname')} />
              <Feld name="nachname" label={F.nachname} pflicht f={f} setze={setze} fehler={text('nachname')} />
            </div>
            <label class="option" style="justify-self:start">
              <input type="checkbox" checked={f.volljaehrig === true} aria-describedby="volljaehrig-hilfe" onChange={e => setze('volljaehrig', e.currentTarget.checked)} />{F.volljaehrig}
            </label>
            <span class="hilfe" id="volljaehrig-hilfe">{F.volljaehrigHilfe}</span>
          </> : <>
            <Feld name="organisation" label={F.organisation} pflicht f={f} setze={setze} fehler={text('organisation')} />
            <Feld name="ansprechperson" label={F.ansprechperson} hilfe={F.ansprechHilfe} f={f} setze={setze} />
          </>}
        </fieldset>
        <fieldset><legend>{F.kontakt}</legend>
          <div class="zeile3">
            <Feld name="strasse" label={F.strasse} pflicht f={f} setze={setze} fehler={text('strasse')} />
            <Feld name="plz" label={F.plz} pflicht f={f} setze={setze} fehler={text('plz')} />
            <Feld name="ort" label={F.ort} pflicht f={f} setze={setze} fehler={text('ort')} />
          </div>
          <div class="zeile2">
            <Feld name="email" label={F.email} typ="email" hilfe={emailGesperrt ? F.emailGesperrt : F.emailHilfe} gesperrt={emailGesperrt} f={f} setze={setze} fehler={text('email')} />
            <Feld name="telefon" label={F.telefon} typ="tel" platzhalter={F.optional} f={f} setze={setze} fehler={text('telefon')} />
          </div>
        </fieldset>
        {antrag ? (
          <fieldset><legend>{A.antrag} <span class="leise klein-text">§ 4 Abs. 1</span></legend>
            <div class="zeile2">
              <Feld name="antrag_am" label={A.eingang} typ="date" pflicht f={f} setze={setze} fehler={text('antrag_am')} />
              <div class="feld"><span class="label">{A.form}<span class="pflicht"> *</span></span>
                <div class="optionen" role="radiogroup" aria-label={A.form}>
                  {/* „Online“ entsteht nur über das öffentliche Formular und bleibt dann so (M6a) */}
                  {/** @type {('papier' | 'email' | 'online')[]} */ (f.antrag_form === 'online' ? ['online'] : ['papier', 'email']).map(w => (
                    <label class={f.antrag_form === w ? 'option an' : 'option'} key={w}>
                      <input type="radio" name="antrag_form" checked={f.antrag_form === w} onChange={() => setze('antrag_form', w)} />{A.formen[w]}
                    </label>
                  ))}
                </div>
              </div>
            </div>
            <label class="option" style="justify-self:start">
              <input type="checkbox" checked={f.datenschutzhinweis} onChange={e => setze('datenschutzhinweis', e.currentTarget.checked)} />{A.datenschutzhinweis}
            </label>
            <span class="hilfe">{A.antragHilfe}</span>
          </fieldset>
        ) : null}
        {antrag ? (
          <fieldset><legend>{A.beitragTitel} <span class="leise klein-text">§ 5</span></legend>
            <Feld name="antrag_beitrag" label={A.beitragLabel} pflicht einheit="€" hilfe={mindest !== null ? A.beitragHilfe(euro(mindest)) : A.beitragHilfeOhne}
              f={f} setze={setze} fehler={text('antrag_beitrag')} />
            <span class="hilfe">{A.einzugHinweis}</span>
          </fieldset>
        ) : (
          <fieldset><legend>{F.mitgliedschaft}</legend>
            <div class="zeile2">
              <Feld name="eingetreten_am" label={F.seit} typ="date" pflicht={!eintrittGesperrt} gesperrt={eintrittGesperrt}
                hilfe={eintrittGesperrt ? F.seitGesperrt : F.seitHilfe} f={f} setze={setze} fehler={text('eingetreten_am')} />
            </div>
          </fieldset>
        )}
        <div class="knoepfe">
          <a class="knopf sekundaer" href={zurueck}>{F.abbrechen}</a>
          <button type="submit" class="knopf primaer" disabled={speichert}>{speichert ? F.speichert : antrag && !id ? A.speichern : F.speichern}</button>
        </div>
      </form>
    </>
  );
}
