/*
 * Öffentliche Seiten „Mitglied werden“ (Mockup M6, ADR 0012): Formular, Gesendet, Datenschutzhinweise für Mitglieder.
 * Ohne Anmeldung, ohne App-Rahmen. Das Formular sendet an die Edge Function `beitreten`, die alles noch einmal prüft.
 * Online-Mandat (B5c, Mockup B5 S11/S12, ADR 0017): Pflicht – Kontoinhaber, IBAN, Mandatstext, Erklärung.
 * Satzung: § 4 Abs. 1–2, § 5 Abs. 3
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { betragEingabe, centAus, euro, ladeMindestbeitrag } from '../daten/beitraege.js';
import { beitrittSenden, entwurf, formularFeld, leererBeitritt, nameAlsInhaber, pruefeBeitritt } from '../daten/beitritt.js';
import { supabase } from '../daten/supabase.js';
import { adresse } from '../route.js';
import { datumIso } from '../zeit.js';
import { Texte } from '../texte.js';
import { Karte } from './anmeldung.jsx';
import { gehe } from './core.js';
import { Icon } from './icons.jsx';
import { Feld } from './mitglieder.jsx';

const B = Texte.beitreten;
const F = Texte.mitglieder.formular;

/**
 * Häkchen mit Fehler (Volljährigkeit, Erklärungen).
 * @param {{ name: 'volljaehrig' | 'satzung' | 'datenschutzhinweis' | 'mandat', an: boolean, fehler?: string,
 *   setze: (name: string, w: boolean) => void, children: preact.ComponentChildren }} props
 */
function Haken({ name, an, fehler, setze, children }) {
  return (
    <div class="feld">
      <label class="haken-zeile">
        <input id={`feld-${name}`} type="checkbox" checked={an} aria-invalid={fehler ? 'true' : undefined}
          aria-describedby={fehler ? `${name}-fehler` : undefined} onChange={e => setze(name, e.currentTarget.checked)} />
        <span>{children}<span class="pflicht"> *</span></span>
      </label>
      {fehler && <span class="fehlertext" id={`${name}-fehler`}><Icon name="warnung" />{fehler}</span>}
    </div>
  );
}

export function Beitreten() {
  // Eingaben bleiben beim Lesen der Hinweise erhalten (nur im Arbeitsspeicher)
  const [f, setFormular] = useState(() => entwurf.formular ?? leererBeitritt());
  const setF = (/** @type {import('../daten/beitritt.js').Beitritt} */ neu) => { entwurf.formular = neu; setFormular(neu); };
  const [fehler, setFehler] = useState(/** @type {Record<string, string>} */ ({}));
  const [meldung, setMeldung] = useState(/** @type {'zu-viele' | 'fehler' | 'vorschau' | null} */ (null));
  // Mindestbeitrag (ohne Anmeldung lesbar, ADR 0014): Vorbelegung des Beitrags und Prüfung; ohne Wert prüft der Server
  const [mindest, setMindest] = useState(/** @type {number | null} */ (null));
  const mindestLaden = async () => {
    const client = supabase();
    const m = client ? await ladeMindestbeitrag(client, datumIso(new Date())) : null;
    setMindest(m);
    return m;
  };
  useEffect(() => {
    mindestLaden().then(m => {
      if (m === null) return;
      setFormular(alt => {
        if (alt.antrag_beitrag) return alt;
        const neu = { ...alt, antrag_beitrag: betragEingabe(m) };
        entwurf.formular = neu;
        return neu;
      });
    });
  }, []);
  const [sendet, setSendet] = useState(false);
  if (!entwurf.start) entwurf.start = Date.now();
  const liste = useRef(/** @type {HTMLDivElement | null} */ (null));
  const setze = (/** @type {string} */ name, /** @type {string | boolean} */ w) => {
    const neu = { ...f, [name]: w };
    // Kontoinhaber mit dem Namen vorbelegen, bis er selbst geändert wird
    if (name === 'kontoinhaber') neu.kontoinhaber_eigen = true;
    else if (!f.kontoinhaber_eigen && ['art', 'vorname', 'nachname', 'organisation'].includes(name)) neu.kontoinhaber = nameAlsInhaber(neu);
    setF(neu);
  };
  const text = (/** @type {string} */ k) => !fehler[k] ? undefined
    : fehler[k] === 'zuNiedrig' ? (mindest !== null ? B.beitragZuNiedrig(euro(mindest)) : B.beitragZuNiedrigOhne)
      : B.fehler[k] ?? B.fehler.art;
  const nat = f.art === 'natuerlich';

  const zeigeFehler = (/** @type {Record<string, string>} */ p) => {
    setFehler(p);
    requestAnimationFrame(() => liste.current?.focus());
  };
  const absenden = async (/** @type {Event} */ e) => {
    e.preventDefault();
    setMeldung(null);
    const p = pruefeBeitritt(f, mindest);
    if (Object.keys(p).length) { zeigeFehler(/** @type {Record<string, string>} */ (p)); return; }
    setFehler({});
    const client = supabase();
    if (!client) { setMeldung('vorschau'); return; }
    setSendet(true);
    const r = await beitrittSenden(client, f, (Date.now() - entwurf.start) / 1000, B.mandatFassung);
    setSendet(false);
    if ('ergebnis' in r) {
      entwurf.gesendetBeitrag = centAus(f.antrag_beitrag);
      entwurf.formular = null; entwurf.start = 0; gehe(adresse('beitreten/gesendet')); return;
    }
    // Mindestbeitrag inzwischen erhöht: neu laden und am Feld zeigen
    if (r.fehler === 'beitrag-zu-niedrig') { await mindestLaden(); zeigeFehler({ antrag_beitrag: 'zuNiedrig' }); return; }
    if (r.fehler === 'pruefung') zeigeFehler(Object.fromEntries((r.felder ?? []).map(k => [formularFeld(k), 'format'])));
    else setMeldung(r.fehler);
  };

  return (
    <Karte breit satzung unter={B.ort} kopf={<a class="klein-text" href={adresse('anmelden')}>{B.schonMitglied}</a>}>
      <h1>{B.titel}</h1>
      <p>{B.einleitung}</p>
      <form class="formular beitreten" onSubmit={absenden} noValidate>
        {Object.keys(fehler).length > 0 && (
          <div class="zusammen-fehler" role="alert" tabIndex={-1} ref={liste}>
            <Icon name="warnung" /><div><b>{B.pruefen}</b><ul>
              {Object.keys(fehler).map(k => <li key={k}><a href={`#feld-${k}`} onClick={ev => { ev.preventDefault(); document.getElementById(`feld-${k}`)?.focus(); }}>{text(k)}</a></li>)}
            </ul></div>
          </div>
        )}
        <fieldset><legend>{B.als}<span class="pflicht"> *</span></legend>
          <div class="optionen">
            {/** @type {const} */ (['natuerlich', 'juristisch']).map(a => (
              <label class={f.art === a ? 'option an' : 'option'} key={a}>
                <input type="radio" name="art" value={a} checked={f.art === a} onChange={() => setze('art', a)} />{B.arten[a]}
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset><legend>{nat ? B.person : B.organisation}</legend>
          {nat ? <>
            <div class="zeile2">
              <Feld name="vorname" label={F.vorname} pflicht f={f} setze={setze} fehler={text('vorname')} />
              <Feld name="nachname" label={F.nachname} pflicht f={f} setze={setze} fehler={text('nachname')} />
            </div>
            <Haken name="volljaehrig" an={f.volljaehrig === true} fehler={text('volljaehrig')} setze={setze}><b>{B.volljaehrig}</b> {B.volljaehrigZusatz} <span class="leise">{B.minderjaehrig}</span></Haken>
          </> : <>
            <Feld name="organisation" label={B.organisationName} pflicht f={f} setze={setze} fehler={text('organisation')} />
            <Feld name="ansprechperson" label={B.ansprechperson} hilfe={F.ansprechHilfe} f={f} setze={setze} fehler={text('ansprechperson')} />
          </>}
        </fieldset>
        <fieldset><legend>{B.kontakt}</legend>
          <div class="zeile3">
            <Feld name="strasse" label={F.strasse} pflicht f={f} setze={setze} fehler={text('strasse')} />
            <Feld name="plz" label={F.plz} pflicht f={f} setze={setze} fehler={text('plz')} />
            <Feld name="ort" label={F.ort} pflicht f={f} setze={setze} fehler={text('ort')} />
          </div>
          <div class="zeile2">
            <Feld name="email" label={F.email} typ="email" pflicht hilfe={B.emailHilfe} f={f} setze={setze} fehler={text('email')} />
            <Feld name="telefon" label={F.telefon} typ="tel" platzhalter={F.optional} f={f} setze={setze} fehler={text('telefon')} />
          </div>
        </fieldset>
        <fieldset><legend>{B.beitragTitel}</legend>
          <Feld name="antrag_beitrag" label={B.beitragLabel} pflicht einheit="€" hilfe={mindest !== null ? B.beitragHilfe(euro(mindest)) : B.beitragHilfeOhne}
            f={f} setze={setze} fehler={text('antrag_beitrag')} />
          <p class="leise klein-text">{B.beitragText}</p>
        </fieldset>
        <fieldset><legend>{B.lastschriftTitel}<span class="pflicht"> *</span></legend>
          <p class="leise klein-text">{B.lastschriftPflicht}</p>
          <div class="zeile2">
            <Feld name="kontoinhaber" label={B.kontoinhaber} pflicht hilfe={B.kontoinhaberHilfe} f={f} setze={setze} fehler={text('kontoinhaber')} />
            <Feld name="iban" label={B.iban} pflicht hilfe={B.ibanHilfe} f={f} setze={setze} fehler={text('iban')} />
          </div>
          <details class="mandat-text" open>
            <summary><b>{B.mandatText.kopf}</b></summary>
            <p>{B.mandatText.angaben(B.mandatText.glaeubigerOhne)}</p>
            <p>{B.mandatText.ermaechtigung}</p>
            <p class="leise">{B.mandatText.erstattung}</p>
          </details>
          <Haken name="mandat" an={f.mandat} fehler={text('mandat')} setze={setze}>{B.mandatVor}<b>{B.mandatFett}</b>{B.mandatNach}</Haken>
          <p class="leise klein-text">{B.mandatGilt}</p>
        </fieldset>
        <fieldset><legend>{B.erklaerungen}</legend>
          <Haken name="satzung" an={f.satzung} fehler={text('satzung')} setze={setze}>{B.satzungVor}<a href={Texte.satzungUrl} target="_blank" rel="noopener noreferrer">{B.satzungLink}</a>{B.satzungNach}</Haken>
          <Haken name="datenschutzhinweis" an={f.datenschutzhinweis} fehler={text('datenschutzhinweis')} setze={setze}>{B.datenschutzVor}<a href={adresse('beitreten/datenschutz')}>{B.datenschutzLink}</a>{B.datenschutzNach}</Haken>
          <p class="leise klein-text">{B.hinweis}</p>
        </fieldset>
        {/* Falle für Bots: für Menschen unsichtbar, auch für Screenreader und Tastatur (ADR 0012) */}
        <div class="falle" aria-hidden="true">
          <label>{B.falle}<input type="text" name="hp_adresse2" tabIndex={-1} autocomplete="off" value={f.website} onInput={e => setze('website', e.currentTarget.value)} /></label>
        </div>
        {meldung === 'zu-viele' && <div class="zusammen-fehler warnung" role="alert"><Icon name="uhr" /><div><b>{B.zuViele}</b><br />{B.zuVieleText}</div></div>}
        {meldung === 'fehler' && <div class="zusammen-fehler" role="alert"><Icon name="warnung" /><div><b>{B.nichtGesendet}</b><br />{B.nichtGesendetText}</div></div>}
        {meldung === 'vorschau' && <div class="kasten vorschau" role="note"><Icon name="info" />{B.ohneDatenbank}</div>}
        <div class="knoepfe">
          <button type="submit" class="knopf primaer" disabled={sendet}><Icon name="post" />{sendet ? B.sendet : B.absenden}</button>
        </div>
      </form>
    </Karte>
  );
}

export function BeitretenGesendet() {
  return (
    <Karte satzung unter={B.ort}>
      <div class="erfolg-symbol"><Icon name="ok" /></div>
      <h1>{B.gesendetTitel}</h1>
      <p>{B.gesendetText}</p>
      <ol class="schritte-klein">{B.schritte.map((s, i) => <li key={s}>{i === 2 && entwurf.gesendetBeitrag ? B.beitragSchritt(euro(entwurf.gesendetBeitrag)) : s}</li>)}</ol>
      <p>{B.fragen} <a href={`mailto:${Texte.rechtliches.vereinsEmail}`}>{Texte.rechtliches.vereinsEmail}</a>.</p>
    </Karte>
  );
}

export function BeitretenDatenschutz() {
  return (
    <Karte breit satzung unter={B.ort}>
      <h1>{B.datenschutzTitel}</h1>
      <div class="rechtstext">
        <p class="leise">{Texte.rechtliches.datenschutz.stand}</p>
        {B.hinweise.map(a => (
          <section key={a.titel}>
            <h2>{a.titel}</h2>
            {a.absaetze.map((t, i) => <p key={i}>{t}</p>)}
          </section>
        ))}
      </div>
      <a class="knopf sekundaer breit" href={adresse('beitreten')}>{B.zumFormular}</a>
    </Karte>
  );
}
