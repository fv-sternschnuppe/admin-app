/*
 * Ende der Mitgliedschaft (Mockup M4): Abschnitt „Mitgliedschaft beenden“ im Mitglied, Dialoge für Kündigung,
 * Ausschluss, Tod bzw. Erlöschen und die Kündigungsbestätigung (Druck). Die Regeln erzwingt die Datenbank (M4a).
 * Satzung: § 4 Abs. 3–5, § 7 Abs. 1
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { schritt } from '../daten/aufnahme.js';
import { endeAenderung, kuendigungHinweis, mehrheit, moeglicheSchritte } from '../daten/austritt.js';
import { ladeMitglied } from '../daten/mitglieder.js';
import { supabase } from '../daten/supabase.js';
import { AMT_NAMEN } from '../regeln/aemter.js';
import { amtGiltBis } from '../regeln/mitgliedschaft.js';
import { adresse } from '../route.js';
import { Texte } from '../texte.js';
import { datumIso, datumKurz } from '../zeit.js';
import { Brief } from './brief.jsx';
import { Icon } from './icons.jsx';

const E = Texte.austritt;
const D = E.dialog;
/** @typedef {import('../daten/mitglieder.js').Mitglied} Mitglied */
/** @typedef {import('../daten/austritt.js').EndeArt} EndeArt */

const heute = () => datumIso(new Date());
/** Endet die Mitgliedschaft durch Kündigung? (nicht, wenn sie vorher durch Ausschluss oder Tod endete) */
const hatKuendigung = (/** @type {Mitglied} */ m) => !!m.kuendigung_am && (m.status === 'gekuendigt' || m.status === 'ausgetreten');

/**
 * Abschnitt „Mitgliedschaft beenden“ (nur für Vorsitz, Stellv., Administrator – die Datenbank prüft das ebenso).
 * @param {{ m: Mitglied, geaendert: () => void }} props
 */
export function EndeAbschnitt({ m, geaendert }) {
  const [offen, setOffen] = useState(/** @type {EndeArt | null} */ (null));
  const schritte = moeglicheSchritte(m, heute());
  const brief = hatKuendigung(m);
  if (schritte.length === 0 && !brief) return null;
  return (
    <section class="box" aria-labelledby="ende-titel-abschnitt"><h2 id="ende-titel-abschnitt">{E.titel} <span class="leise klein-text">{E.wer}</span></h2>
      <div class="knoepfe-reihe">
        {brief && <a class="knopf sekundaer klein" href={adresse(`mitglieder/${m.id}/kuendigung`)}><Icon name="drucken" />{E.bestaetigungDrucken}</a>}
        {schritte.map(s => (
          <button type="button" key={s} class="knopf sekundaer klein" onClick={() => setOffen(s)}>{E.knopf[s]}</button>
        ))}
      </div>
      {offen && <EndeDialog art={offen} m={m} fertig={ok => { setOffen(null); if (ok) geaendert(); }} />}
    </section>
  );
}

/**
 * Dialog für einen Schritt zum Ende.
 * @param {{ art: EndeArt, m: Mitglied, fertig: (ok: boolean) => void }} props
 */
function EndeDialog({ art, m, fertig }) {
  const dialog = useRef(/** @type {HTMLDialogElement | null} */ (null));
  const [datum, setDatum] = useState(heute());
  const [form, setForm] = useState(art === 'kuendigung' ? 'brief' : 'sitzung');
  const [ja, setJa] = useState('');
  const [nein, setNein] = useState('');
  const [enthaltungen, setEnthaltungen] = useState('');
  const [fehler, setFehler] = useState(/** @type {string | null} */ (null));
  const [sendet, setSendet] = useState(false);
  useEffect(() => { dialog.current?.showModal(); }, []);

  const hinweis = art === 'kuendigung' ? kuendigungHinweis(datum) : null;
  const stimmen = art === 'ausschluss' ? mehrheit(ja, nein) : null;
  // nach einer Kündigung: Ausschluss oder Tod nur bis zu deren Ende (M4a)
  const max = m.ausgetreten_am && m.ausgetreten_am < heute() ? m.ausgetreten_am : heute();
  const endeAm = art === 'kuendigung' ? (hinweis ? hinweis.zum : null) : datum || null;
  const kannSenden = !!datum && (art !== 'ausschluss' || !!stimmen?.beschlossen);

  const absenden = async (/** @type {Event} */ e) => {
    e.preventDefault();
    const client = supabase();
    if (!client || !kannSenden) return;
    setSendet(true);
    const r = await schritt(client, m.id, endeAenderung(art, { datum, form, ja: stimmen?.ja, nein: stimmen?.nein }));
    setSendet(false);
    if (r === true) { dialog.current?.close(); fertig(true); } else setFehler(E.fehler[r.fehler]);
  };
  const datumLabel = art === 'kuendigung' ? D.eingang : art === 'ausschluss' ? D.beschlussAm : art === 'tod' ? D.verstorbenAm : D.erloschenAm;
  const formen = art === 'kuendigung' ? D.formen : art === 'ausschluss' ? D.beschlussFormen : null;
  return (
    <dialog class="dialog-einladen" ref={dialog} aria-labelledby="ende-titel" onClose={() => fertig(false)}>
      <form class="dialog-inhalt" onSubmit={absenden}>
        <h2 id="ende-titel">{D[art]}</h2>
        <div class="zeile"><span>{E.mitglied}</span><span><b>{m.name}</b>{m.amt ? ` · ${AMT_NAMEN[m.amt]}` : `, ${E.seit(datumKurz(m.eingetreten_am))}`}</span></div>
        {fehler && <div class="meldung fehler" role="alert"><Icon name="warnung" /><span>{fehler}</span></div>}
        <div class="feld">
          <label for="ende-datum">{datumLabel}<span class="pflicht"> *</span></label>
          <input id="ende-datum" type="date" required value={datum} min={m.eingetreten_am} max={max} onInput={e => setDatum(e.currentTarget.value)} />
        </div>
        {formen && (
          <fieldset class="optionen" aria-label={art === 'kuendigung' ? D.form : D.beschluss}>
            <legend class="unsichtbar">{art === 'kuendigung' ? D.form : D.beschluss}</legend>
            {Object.entries(formen).map(([w, t]) => (
              <label class={form === w ? 'option an' : 'option'} key={w}><input type="radio" name="form" checked={form === w} onChange={() => setForm(w)} />{t}</label>
            ))}
          </fieldset>
        )}
        {art === 'kuendigung' && <p class="leise klein-text">{D.formHilfe}</p>}
        {art === 'ausschluss' && <>
          <div class="zeile3">
            <Zahl id="ende-ja" label={D.ja} pflicht wert={ja} setze={setJa} />
            <Zahl id="ende-nein" label={D.nein} pflicht wert={nein} setze={setNein} />
            <Zahl id="ende-enthaltungen" label={D.enthaltungen} wert={enthaltungen} setze={setEnthaltungen} hilfe="ende-enthaltungen-hilfe" />
          </div>
          <p class="leise klein-text" id="ende-enthaltungen-hilfe">{D.enthaltungenHilfe}</p>
          <div class={stimmen?.beschlossen ? 'kasten-info' : 'kasten-warnung'} role="status">
            <Icon name={stimmen?.beschlossen ? 'ok' : 'warnung'} />
            <span>{!stimmen ? D.stimmenFehlen : stimmen.beschlossen ? D.erreicht(stimmen.ja, stimmen.gueltig) : D.verfehlt(stimmen.ja, stimmen.gueltig)}</span>
          </div>
          <p class="leise klein-text">{D.ausschlussText}</p>
        </>}
        {hinweis && (hinweis.spaet
          ? <div class="kasten-warnung" role="status"><Icon name="warnung" /><span>{D.zuSpaet(datum.slice(0, 4), datumKurz(hinweis.frist), datumKurz(hinweis.zum))}</span></div>
          : <>
            <div class="kasten-info" role="status"><Icon name="info" /><span>{D.rechtzeitig(datumKurz(hinweis.zum), datumKurz(hinweis.frist), m.name)}</span></div>
            <p class="leise klein-text">{D.rechtzeitigZusatz(datumKurz(hinweis.frist))}</p>
          </>)}
        {(art === 'tod' || art === 'erloschen') && <p class="leise klein-text">{art === 'tod' ? D.todText : D.erloschenText}</p>}
        {m.amt && endeAm && (
          <div class="kasten-warnung"><Icon name="warnung" /><span>
            {D.amtEndet(m.name, AMT_NAMEN[m.amt], datumKurz(amtGiltBis(m.aemter.find(a => a.amt === m.amt)?.bis ?? null, endeAm) ?? endeAm))}
            {' '}{D.hinzuwahl}
            {(m.amt === 'vorsitz' || m.amt === 'stv_vorsitz') && <> {D.amtVertretung}</>}
          </span></div>
        )}
        <div class="knoepfe">
          <button type="button" class="knopf sekundaer" onClick={() => dialog.current?.close()}>{D.abbrechen}</button>
          <button type="submit" class="knopf primaer gefahr" disabled={sendet || !kannSenden}><Icon name="ok" />{D.eintragen[art]}</button>
        </div>
      </form>
    </dialog>
  );
}

/**
 * Zahlenfeld (Stimmen).
 * @param {{ id: string, label: string, pflicht?: boolean, wert: string, setze: (w: string) => void, hilfe?: string }} props hilfe: id des Hinweises
 */
function Zahl({ id, label, pflicht, wert, setze, hilfe }) {
  return (
    <div class="feld">
      <label for={id}>{label}{pflicht && <span class="pflicht"> *</span>}</label>
      <input id={id} type="number" inputMode="numeric" min="0" max="99" step="1" value={wert} required={pflicht}
        aria-describedby={hilfe} onInput={e => setze(e.currentTarget.value)} />
    </div>
  );
}

/**
 * Kündigungsbestätigung (Mockup M4, S4): Brief DIN A4 mit Eingang und Ende.
 * @param {{ id: string }} props
 */
export function Kuendigungsbestaetigung({ id }) {
  const [m, setM] = useState(/** @type {Mitglied | 'unbekannt' | null | 'laedt'} */ ('laedt'));
  useEffect(() => {
    const client = supabase();
    if (!client) { setM(null); return; }
    ladeMitglied(client, id, heute()).then(setM);
  }, [id]);
  if (m === 'laedt') return <p class="leise" role="status">{Texte.mitglieder.laedt}</p>;
  if (m === null || m === 'unbekannt') return <p>{Texte.mitglieder.unbekannt}</p>;
  const B = E.brief;
  const zurueck = { href: adresse(`mitglieder/${m.id}`), text: B.zurueck };
  if (!hatKuendigung(m) || !m.kuendigung_am || !m.ausgetreten_am) return <><a href={zurueck.href}>{B.zurueck}</a><p>{B.keineKuendigung}</p></>;
  const h = kuendigungHinweis(m.kuendigung_am);
  const text = B.text(datumKurz(m.kuendigung_am), datumKurz(m.ausgetreten_am));
  return <Brief titel={B.titel} zurueck={zurueck} an={m} absaetze={[h?.spaet ? `${text} ${B.spaet(datumKurz(h.frist), datumKurz(m.ausgetreten_am))}` : text, B.beitrag, B.gruss]} />;
}
