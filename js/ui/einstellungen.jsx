/*
 * Einstellungen → Vorstand & Konten (Mockup G5c): Besetzung der Ämter, Konto-Status, Einladen. Reiter „Verein“ (B5b) in
 * mandate.jsx.
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { einladen, ladeVorstand } from '../daten/konten.js';
import { supabase } from '../daten/supabase.js';
import { AMT_NAMEN } from '../regeln/aemter.js';
import { Texte } from '../texte.js';
import { datumIso, datumKurz } from '../zeit.js';
import { Icon } from './icons.jsx';
import { EinstellungenReiter, VereinEinstellungen } from './mandate.jsx';

const T = Texte.einstellungen;

/** @param {{ konto: import('../daten/konten.js').KontoStatus }} props */
function Status({ konto }) {
  if (konto.art === 'aktiv') return <span class="status ok"><Icon name="ok" />{T.status.aktiv}</span>;
  if (konto.art === 'eingeladen') return <span class="status warten"><Icon name="uhr" />{T.status.eingeladen(konto.am ? datumKurz(konto.am) : '')}</span>;
  return <span class="status keins"><Icon name="strich" />{T.status.keins}</span>;
}

/**
 * Knopf je Besetzung (nur für Einladende).
 * @param {{ b: NonNullable<import('../daten/konten.js').Platz['besetzung']>, amt: string, waehle: (b: any, amt: string) => void }} props
 */
function Aktion({ b, amt, waehle }) {
  if (!b.konto || b.konto.art === 'aktiv') return null;
  if (!b.email) return <span class="leise klein-text">{T.keineEmail}</span>;
  return b.konto.art === 'eingeladen'
    ? <button type="button" class="knopf sekundaer klein" onClick={() => waehle(b, amt)}>{T.erneut}</button>
    : <button type="button" class="knopf primaer klein" onClick={() => waehle(b, amt)}><Icon name="personPlus" />{T.einladen}</button>;
}

/** @param {{ unter?: string }} props */
export function Einstellungen({ unter }) {
  if (unter === 'verein') return <VereinEinstellungen />;
  return <Konten />;
}

function Konten() {
  const [stand, setStand] = useState(/** @type {Awaited<ReturnType<typeof ladeVorstand>> | 'laedt'} */ ('laedt'));
  const [auswahl, setAuswahl] = useState(/** @type {{ b: any, amt: string } | null} */ (null));
  const [sendet, setSendet] = useState(false);
  const [meldung, setMeldung] = useState(/** @type {{ art: 'ok' | 'fehler', text: string } | null} */ (null));
  const dialog = useRef(/** @type {HTMLDialogElement | null} */ (null));

  const laden = async () => {
    const client = supabase();
    setStand(client ? await ladeVorstand(client, datumIso(new Date())) : null);
  };
  useEffect(() => { laden(); }, []);
  useEffect(() => { if (auswahl) dialog.current?.showModal(); else dialog.current?.close(); }, [auswahl]);

  const senden = async () => {
    const client = supabase();
    if (!auswahl?.b.email || !client) return;
    setSendet(true);
    const r = await einladen(client, auswahl.b.mitgliedId, auswahl.b.email);
    setSendet(false);
    if ('ergebnis' in r) {
      setMeldung({ art: 'ok', text: T.gesendet(auswahl.b.email) });
      setAuswahl(null);
      await laden();
    } else {
      setMeldung({ art: 'fehler', text: /** @type {Record<string, string>} */ (T.fehler)[r.fehler] ?? T.fehler.fehler });
      setAuswahl(null);
    }
  };

  return (
    <>
      <div class="pfad">{T.titel} › {T.reiterKonten}</div>
      <div class="seitentitel"><h1>{T.titel}</h1></div>
      <EinstellungenReiter aktiv="konten" />

      {meldung && (
        <div class={`meldung ${meldung.art}`} role={meldung.art === 'ok' ? 'status' : 'alert'}>
          <Icon name={meldung.art === 'ok' ? 'ok' : 'warnung'} /><span>{meldung.text}</span>
          <button type="button" class="symbol-knopf" aria-label={T.schliessen} onClick={() => setMeldung(null)}><Icon name="schliessen" /></button>
        </div>
      )}

      {stand === 'laedt' && <p class="leise" role="status">{T.laedt}</p>}
      {stand === null && <div class="meldung fehler" role="alert"><Icon name="warnung" /><span>{T.ladeFehler}</span></div>}
      {stand && stand !== 'laedt' && (
        <>
          <div class="kasten-info"><Icon name={stand.darfEinladen ? 'info' : 'schloss'} /><span>{stand.darfEinladen ? T.hinweis : T.nurEinladende}</span></div>

          <table class="tabelle nur-breit-tabelle">
            <thead><tr>
              <th scope="col">{T.spalten.amt}</th><th scope="col">{T.spalten.person}</th><th scope="col">{T.spalten.seit}</th>
              {stand.darfEinladen && <><th scope="col">{T.spalten.konto}</th><th scope="col" class="rechts"><span class="leise">{T.spalten.aktion}</span></th></>}
            </tr></thead>
            <tbody>
              {stand.plaetze.map(p => (
                <tr key={p.amt}>
                  <th scope="row">{AMT_NAMEN[p.amt]}</th>
                  {p.besetzung ? <>
                    <td>{p.besetzung.name}<small>{p.besetzung.email ?? T.keineEmail}</small></td>
                    <td>{datumKurz(p.besetzung.von)}</td>
                    {stand.darfEinladen && p.besetzung.konto && <>
                      <td><Status konto={p.besetzung.konto} /></td>
                      <td class="rechts"><Aktion b={p.besetzung} amt={AMT_NAMEN[p.amt]} waehle={(b, amt) => setAuswahl({ b, amt })} /></td>
                    </>}
                  </> : <td colSpan={stand.darfEinladen ? 4 : 2} class="leise">{T.unbesetzt}</td>}
                </tr>
              ))}
            </tbody>
          </table>

          <div class="karten nur-schmal-karten">
            {stand.plaetze.map(p => (
              <article class="amtkarte" key={p.amt}>
                <div class="kopfzeile"><span class="amt">{AMT_NAMEN[p.amt]}</span>{p.besetzung && <span class="leise klein-text">{T.seit(datumKurz(p.besetzung.von))}</span>}</div>
                {p.besetzung
                  ? <>
                    <div><span class="name">{p.besetzung.name}</span><br /><small class="leise">{p.besetzung.email ?? T.keineEmail}</small></div>
                    {stand.darfEinladen && p.besetzung.konto && (
                      <div class="unten"><Status konto={p.besetzung.konto} /><Aktion b={p.besetzung} amt={AMT_NAMEN[p.amt]} waehle={(b, amt) => setAuswahl({ b, amt })} /></div>
                    )}
                  </>
                  : <span class="leise">{T.unbesetzt}</span>}
              </article>
            ))}
          </div>

          {stand.darfEinladen && stand.plaetze.some(p => !p.besetzung) && (
            <p class="kasten-info"><Icon name="info" /><span>{T.unbesetztHinweis}</span></p>
          )}
        </>
      )}

      <dialog class="dialog-einladen" ref={dialog} aria-labelledby="einladen-titel" onClose={() => setAuswahl(null)}>
        {auswahl && (
          <div class="dialog-inhalt">
            <h2 id="einladen-titel">{T.dialog.titel}</h2>
            <div class="zeile"><span>{T.dialog.person}</span><span><b>{auswahl.b.name}</b> · {auswahl.amt}</span></div>
            <div class="zeile"><span>{T.dialog.email}</span><span>{auswahl.b.email}</span></div>
            <div class="vorschau"><b>{T.dialog.betreff}</b> {T.dialog.betreffText}<br />{T.dialog.vorschau}</div>
            <p class="leise klein-text">{T.dialog.adresseFalsch}</p>
            <div class="knoepfe">
              <button type="button" class="knopf sekundaer" onClick={() => setAuswahl(null)}>{T.dialog.abbrechen}</button>
              <button type="button" class="knopf primaer" disabled={sendet} onClick={senden}><Icon name="post" />{sendet ? T.dialog.sendet : T.dialog.senden}</button>
            </div>
          </div>
        )}
      </dialog>
    </>
  );
}
