/*
 * Belege (K2b, ADR 0019): Beleg wählen (Foto aufnehmen oder Datei), Bilder neu als JPEG kodieren (ohne Metadaten),
 * Vorschau bestätigen, hochladen; Belege an einer Buchung ansehen, nachreichen, zurückziehen (Antrag, Rücknahme,
 * Freigabe durch Vorsitz oder Stellvertretung); Druckvorlage Eigenbeleg. Anhängen nur der Kassenwart; die Datenbank
 * und der Speicher prüfen Typ, Größe, Pfad und Rechte.
 * Satzung: § 7 Abs. 2
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import {
  BELEG_MAX, BILD_QUALITAET, belegAnhaengen, belegPfad, dateiArt, dateiVorhanden, entfernen, herunterladen, hochladen, ladeBelege, pruefeDatei, pruefsumme,
  rueckzugBeantragen, rueckzugFreigeben, rueckzugZuruecknehmen, zielGroesse,
} from '../daten/belege.js';
import { euro } from '../daten/beitraege.js';
import { ladeBuchung } from '../daten/kasse.js';
import { darfBelegdateiLoeschen, darfBuchen, darfRueckzugFreigeben } from '../daten/rolle.js';
import { supabase } from '../daten/supabase.js';
import { belegFehlt, geschaeftsjahr } from '../regeln/kasse.js';
import { adresse } from '../route.js';
import { Texte } from '../texte.js';
import { datumKurz } from '../zeit.js';
import { rolle, vereinStatus } from './core.js';
import { Dialog, DFeld } from './dialog.jsx';
import { Icon } from './icons.jsx';

const K = Texte.kasse;
const B = K.belege;
/** Größte Eingangsdatei für ein Foto vor dem Neukodieren (schützt den Browser) */
const EINGANG_MAX = 30 * 1024 * 1024;
/** @typedef {import('../daten/belege.js').Beleg} Beleg */
/** @typedef {import('../daten/belege.js').BelegTyp} BelegTyp */
/** @typedef {import('../daten/kasse.js').Buchung} Buchung */
/** @typedef {{ nr: number, blob: Blob, typ: BelegTyp, sha256: string, url: string, eigenbeleg: boolean, bestaetigung?: boolean, kita?: boolean }} Gewaehlt */
/** @typedef {{ pfad: string, sha256: string, art: 'beleg' | 'eigenbeleg' | 'verwendungsbestaetigung' | 'bestaetigung_kita' }} Hochgeladen */

/**
 * Datei für das Hochladen vorbereiten: Art an den ersten Bytes prüfen, Bilder neu als JPEG kodieren (Ausrichtung
 * übernommen, längste Seite ≤ 2000 px, ohne EXIF), PDF unverändert; Prüfsumme.
 * @param {File} datei
 * @returns {Promise<{ blob: Blob, typ: BelegTyp, sha256: string } | { fehler: 'typ' | 'gross' | 'leer' | 'bild' }>}
 */
export async function belegVorbereiten(datei) {
  const kopf = new Uint8Array(await datei.slice(0, 16).arrayBuffer());
  const p = pruefeDatei({ art: dateiArt(kopf), groesse: datei.size });
  if (!p.ok) return { fehler: p.fehler };
  if (datei.size > EINGANG_MAX) return { fehler: 'gross' };
  /** @type {Blob | null} */
  let blob = datei;
  if (p.neuKodieren) {
    try {
      const bild = await createImageBitmap(datei, { imageOrientation: 'from-image' });
      const z = zielGroesse(bild.width, bild.height);
      const leinwand = document.createElement('canvas');
      leinwand.width = z.breite;
      leinwand.height = z.hoehe;
      const ctx = /** @type {CanvasRenderingContext2D} */ (leinwand.getContext('2d'));
      ctx.fillStyle = 'white';
      ctx.fillRect(0, 0, z.breite, z.hoehe);
      ctx.drawImage(bild, 0, 0, z.breite, z.hoehe);
      bild.close();
      blob = await new Promise(ok => leinwand.toBlob(ok, 'image/jpeg', BILD_QUALITAET));
    } catch {
      return { fehler: 'bild' };
    }
    if (!blob) return { fehler: 'bild' };
    if (blob.size > BELEG_MAX) return { fehler: 'gross' };
  }
  const daten = await blob.arrayBuffer();
  return { blob: new Blob([daten], { type: p.typ }), typ: p.typ, sha256: await pruefsumme(daten) };
}

/**
 * Gewählte Belege hochladen; bei einem Fehler die schon hochgeladenen wieder entfernen.
 * @param {any} client
 * @param {number} jahr Geschäftsjahr der Buchung (Pfad)
 * @param {Gewaehlt[]} liste
 * @param {'' | 'auslagen/' | 'spenden/'} [praefix] auslagen/ für Anträge auf Auslagenersatz (K4b), spenden/ für Nachweise von Sachspenden (S1b)
 * @returns {Promise<{ belege: Hochgeladen[] } | { fehler: string }>}
 */
export async function belegeHochladen(client, jahr, liste, praefix = '') {
  /** @type {Hochgeladen[]} */
  const fertig = [];
  for (const g of liste) {
    const pfad = belegPfad(jahr, crypto.randomUUID(), g.typ, praefix);
    const e = await hochladen(client, pfad, g.blob, g.typ);
    if (e !== true) {
      const rest = await aufraeumen(client, fertig);
      return { fehler: `${e.fehler === 'recht' ? B.recht : B.fehler.hochladen}${rest ? '' : ` ${B.fehler.reste}`}` };
    }
    fertig.push({ pfad, sha256: g.sha256, art: g.kita ? 'bestaetigung_kita' : g.bestaetigung ? 'verwendungsbestaetigung' : g.eigenbeleg ? 'eigenbeleg' : 'beleg' });
  }
  return { belege: fertig };
}

/**
 * Hochgeladene Dateien nach einem Fehler entfernen.
 * @param {any} client @param {Hochgeladen[]} belege
 * @returns {Promise<boolean>} false: mindestens eine Datei blieb liegen
 */
export const aufraeumen = async (client, belege) => (await Promise.all(belege.map(b => entfernen(client, b.pfad)))).every(e => e === true);

/**
 * Beleg wählen: „Foto aufnehmen“ (Kamera), „Datei wählen“ (Foto oder PDF), Vorschau, Eigenbeleg, Bestätigung.
 * @param {{ liste: Gewaehlt[], setListe: (l: Gewaehlt[]) => void, bestaetigt: boolean, setBestaetigt: (b: boolean) => void,
 *   pflicht: boolean, fehler?: string, vorlage: string, bestaetigung?: boolean, kita?: boolean }} props vorlage: Adresse der Druckvorlage Eigenbeleg;
 *   bestaetigung: Datei als Verwendungsbestätigung des Trägers kennzeichnen (Weiterleitung, F2c); kita: stattdessen als
 *   Bestätigung der Kita-Leitung (Ausgabe der Kategorie Teilhabe, F63)
 */
export function BelegWahl({ liste, setListe, bestaetigt, setBestaetigt, pflicht, fehler, vorlage, bestaetigung = false, kita = false }) {
  const kamera = useRef(/** @type {HTMLInputElement | null} */ (null));
  const datei = useRef(/** @type {HTMLInputElement | null} */ (null));
  const [bereitet, setBereitet] = useState(false);
  const [dateiFehler, setDateiFehler] = useState(/** @type {string | null} */ (null));
  const aktuell = useRef(liste);
  aktuell.current = liste;
  useEffect(() => () => aktuell.current.forEach(g => URL.revokeObjectURL(g.url)), []);
  /** @param {HTMLInputElement} el */
  const gewaehlt = async el => {
    const dateien = [...(el.files ?? [])];
    el.value = '';
    if (dateien.length === 0) return;
    setBereitet(true);
    setDateiFehler(null);
    let neu = aktuell.current;
    for (const d of dateien) {
      const r = await belegVorbereiten(d);
      if ('fehler' in r) { setDateiFehler(B.fehler[r.fehler]); continue; }
      neu = [...neu, { ...r, nr: Math.max(0, ...neu.map(g => g.nr)) + 1, url: URL.createObjectURL(r.blob), eigenbeleg: false }];
    }
    setBereitet(false);
    setBestaetigt(false);
    setListe(neu);
  };
  /** @param {Gewaehlt} g */
  const weg = g => { URL.revokeObjectURL(g.url); setBestaetigt(false); setListe(liste.filter(x => x !== g)); };
  const meldung = dateiFehler ?? fehler;
  return (
    <fieldset class="feld beleg-wahl">
      <legend>{B.titel}{pflicht && <span class="pflicht"> *</span>}</legend>
      <span class="hilfe">{pflicht ? B.pflicht : B.freiwillig} {pflicht && <a href={vorlage} target="_blank" rel="noopener">{B.vorlage}</a>}</span>
      <div class="knoepfe-leiste">
        <button type="button" class="knopf sekundaer" disabled={bereitet} onClick={() => kamera.current?.click()}><Icon name="beleg" />{B.foto}</button>
        <button type="button" class="knopf sekundaer" disabled={bereitet} onClick={() => datei.current?.click()}><Icon name="datei" />{B.datei}</button>
        <input ref={kamera} type="file" accept="image/*" capture="environment" hidden aria-label={B.foto} onChange={e => gewaehlt(e.currentTarget)} />
        <input ref={datei} type="file" accept="image/*,application/pdf" multiple hidden aria-label={B.datei} onChange={e => gewaehlt(e.currentTarget)} />
      </div>
      {bereitet && <span class="leise klein-text" role="status">{B.bereitet}</span>}
      {meldung && <span class="fehlertext" role="alert"><Icon name="warnung" />{meldung}</span>}
      {liste.length > 0 && <ul class="belege-liste">
        {liste.map(g => (
          <li key={g.nr}>
            {g.typ === 'image/jpeg'
              ? <a href={g.url} target="_blank" rel="noopener"><img src={g.url} alt={B.vorschau(g.nr)} /></a>
              : <a class="beleg-pdf" href={g.url} download={`beleg-${g.nr}.pdf`}><Icon name="datei" />{B.herunterladen}</a>}
            <span class="beleg-angaben">
              <span>{g.typ === 'image/jpeg' ? B.bild(B.groesse(g.blob.size)) : B.pdf(B.groesse(g.blob.size))}</span>
              <label class="klein-text"><input type="checkbox" checked={g.eigenbeleg}
                onChange={e => setListe(liste.map(x => x === g ? { ...x, eigenbeleg: e.currentTarget.checked, bestaetigung: false, kita: false } : x))} /> {B.eigenbeleg}</label>
              {kita ? <label class="klein-text"><input type="checkbox" checked={!!g.kita}
                onChange={e => setListe(liste.map(x => x === g ? { ...x, kita: e.currentTarget.checked, bestaetigung: false, eigenbeleg: false } : x))} /> {B.kitaBestaetigung}</label>
                : bestaetigung && <label class="klein-text"><input type="checkbox" checked={!!g.bestaetigung}
                  onChange={e => setListe(liste.map(x => x === g ? { ...x, bestaetigung: e.currentTarget.checked, eigenbeleg: false } : x))} /> {B.verwendungsbestaetigung}</label>}
              <button type="button" class="knopf sekundaer" onClick={() => weg(g)}>{B.entfernen}</button>
            </span>
          </li>
        ))}
      </ul>}
      {liste.length > 0 && <label class="option bestaetigen"><input type="checkbox" checked={bestaetigt} onChange={e => setBestaetigt(e.currentTarget.checked)} />{B.bestaetigen}</label>}
      <p class="kasten-info klein-text"><Icon name="info" /><span>{B.hinweis}</span></p>
    </fieldset>
  );
}

/**
 * Prüft die Auswahl vor dem Speichern.
 * @param {Gewaehlt[]} liste @param {boolean} bestaetigt @param {boolean} pflicht
 * @returns {string | undefined} Fehlertext
 */
export function belegWahlFehler(liste, bestaetigt, pflicht) {
  if (pflicht && liste.length === 0) return B.fehler.fehlt;
  if (liste.length > 0 && !bestaetigt) return B.fehler.bestaetigen;
  return undefined;
}

/**
 * Belege einer Buchung (Buchungsansicht, Mockup K1 S4 „Beleg“): Vorschau bzw. Herunterladen, „Beleg fehlt“,
 * nachreichen, zurückziehen.
 * @param {{ buchung: Buchung, meldung: (m: { ok: boolean, text: string }) => void, gesperrt?: boolean, kita?: boolean }} props gesperrt: Jahr
 *   abgeschlossen (K6b); kita: Ausgabe der Kategorie Teilhabe – Beleg als Bestätigung der Kita-Leitung (F3b)
 */
export function BelegeAnBuchung({ buchung, meldung, gesperrt = false, kita = false }) {
  const [belege, setBelege] = useState(/** @type {Beleg[] | null | 'laedt'} */ ('laedt'));
  const [dialog, setDialog] = useState(/** @type {{ art: 'nachreichen' } | { art: 'rueckzug' | 'freigeben', beleg: Beleg } | null} */ (null));
  const [dateiReste, setDateiReste] = useState(/** @type {string[]} */ ([]));
  const laden = () => {
    const client = supabase();
    if (!client) { setBelege(null); return; }
    ladeBelege(client, [buchung.id]).then(async m => {
      const liste = m ? m.get(buchung.id) ?? [] : null;
      setBelege(liste);
      // zurückgezogen, aber Datei noch im Speicher (Löschen gescheitert): anzeigen, erneut löschen
      if (!liste || !darfBelegdateiLoeschen(rolle.value)) return;
      const zurueck = liste.filter(b => b.rueckzug_freigegeben_am);
      const da = await Promise.all(zurueck.map(b => dateiVorhanden(client, b.pfad)));
      setDateiReste(zurueck.filter((_, i) => da[i]).map(b => b.pfad));
    });
  };
  useEffect(laden, [buchung.id]);
  const kassenwart = darfBuchen(rolle.value) && !gesperrt;
  if (belege === 'laedt') return <span class="leise">{B.laedt}</span>;
  if (belege === null) return <span class="fehlertext"><Icon name="warnung" />{B.fehler.laden}</span>;
  const R = B.rueckzug;
  /** @param {Beleg} b */
  const zuruecknehmen = async b => {
    const client = supabase();
    if (!client) return;
    const e = await rueckzugZuruecknehmen(client, b.id);
    meldung('fehler' in e ? { ok: false, text: K.fehler[e.fehler] } : { ok: true, text: R.zurueckOk });
    laden();
  };
  /** @param {string} pfad */
  const dateiLoeschen = async pfad => {
    const client = supabase();
    if (!client) return;
    const ok = (await entfernen(client, pfad)) === true;
    if (ok) setDateiReste(dateiReste.filter(p => p !== pfad));
    meldung(ok ? { ok: true, text: R.freiOk } : { ok: false, text: R.datei });
  };
  return (
    <div class="belege-an-buchung">
      {belege.length === 0 && <span class={belegFehlt(buchung, []) ? 'marke warn' : 'leise'}>{belegFehlt(buchung, []) ? B.fehlt : B.keiner}</span>}
      {belege.length > 0 && belegFehlt(buchung, belege) && <span class="marke warn">{B.fehlt}</span>}
      {belege.length > 0 && <ul class="belege-liste">
        {belege.map((b, i) => (
          <li key={b.id}>
            {b.rueckzug_freigegeben_am
              ? <span class="leise klein-text">{B.art[b.art]} {i + 1}: {R.zurueckgezogen(datumKurz(b.rueckzug_freigegeben_am), b.rueckzug_grund ?? '')}
                {dateiReste.includes(b.pfad) && <> <button type="button" class="knopf sekundaer" onClick={() => dateiLoeschen(b.pfad)}>{R.dateiErneut}</button></>}</span>
              : <>
                <BelegDatei b={b} name={`beleg-${buchung.nummer}-${i + 1}`} nr={i + 1} />
                <span class="beleg-angaben">
                  <span><b>{B.art[b.art]}</b> · {b.typ === 'image/jpeg' ? B.bild(B.groesse(b.groesse)) : B.pdf(B.groesse(b.groesse))}</span>
                  <span class="leise klein-text">{B.hochgeladen(datumKurz(b.hochgeladen_am))}</span>
                  {b.rueckzug_beantragt_am && <span class="kasten-warnung klein-text"><Icon name="warnung" /><span>{R.beantragt(datumKurz(b.rueckzug_beantragt_am), b.rueckzug_grund ?? '')}</span></span>}
                  <span class="knoepfe-leiste">
                    {kassenwart && !b.rueckzug_beantragt_am && <button type="button" class="knopf sekundaer" onClick={() => setDialog({ art: 'rueckzug', beleg: b })}>{R.beantragen}</button>}
                    {kassenwart && b.rueckzug_beantragt_am && <button type="button" class="knopf sekundaer" onClick={() => zuruecknehmen(b)}>{R.zuruecknehmen}</button>}
                    {b.rueckzug_beantragt_am && darfRueckzugFreigeben(rolle.value, b.rueckzug_beantragt_von)
                      && <button type="button" class="knopf sekundaer" onClick={() => setDialog({ art: 'freigeben', beleg: b })}>{R.freigeben}</button>}
                  </span>
                </span>
              </>}
          </li>
        ))}
      </ul>}
      {kassenwart && <button type="button" class="knopf sekundaer" onClick={() => setDialog({ art: 'nachreichen' })}><Icon name="plus" />{B.nachreichen}</button>}
      {dialog?.art === 'nachreichen' && <NachreichenDialog buchung={buchung} kita={kita} pflicht={belegFehlt(buchung, belege)}
        fertig={ok => { setDialog(null); if (ok) { meldung({ ok: true, text: B.angehaengt }); laden(); } }} />}
      {dialog?.art === 'rueckzug' && <RueckzugDialog beleg={dialog.beleg} fertig={ok => { setDialog(null); if (ok) { meldung({ ok: true, text: R.beantragtOk }); laden(); } }} />}
      {dialog?.art === 'freigeben' && <FreigabeDialog beleg={dialog.beleg} fertig={e => {
        setDialog(null);
        if (e === 'ok') meldung({ ok: true, text: R.freiOk });
        if (e === 'datei') meldung({ ok: false, text: R.datei });
        if (e) laden();
      }} />}
    </div>
  );
}

/**
 * Vorschau (Foto) bzw. Herunterladen (PDF) eines Belegs; die Datei kommt immer mit dem Typ aus der Tabelle.
 * @param {{ b: Pick<Beleg, 'pfad' | 'typ'>, name: string, nr: number }} props
 */
export function BelegDatei({ b, name, nr }) {
  const [url, setUrl] = useState(/** @type {string | null | 'laedt'} */ ('laedt'));
  useEffect(() => {
    const client = supabase();
    if (!client) { setUrl(null); return undefined; }
    /** @type {string | null} */
    let u = null;
    let aktiv = true;
    herunterladen(client, b.pfad, b.typ).then(blob => {
      if (!aktiv) return;
      u = blob ? URL.createObjectURL(blob) : null;
      setUrl(u);
    });
    return () => { aktiv = false; if (u) URL.revokeObjectURL(u); };
  }, [b.pfad, b.typ]);
  if (url === 'laedt') return <span class="beleg-platz leise klein-text">{B.laedt}</span>;
  if (url === null) return <span class="beleg-platz fehlertext"><Icon name="warnung" />{B.fehler.laden}</span>;
  if (b.typ === 'image/jpeg') return <a href={url} target="_blank" rel="noopener" title={B.oeffnen}><img src={url} alt={B.vorschau(nr)} /></a>;
  return <a class="beleg-pdf" href={url} download={`${name}.pdf`}><Icon name="datei" />{B.herunterladen}</a>;
}

/** Beleg nachreichen @param {{ buchung: Buchung, pflicht: boolean, kita: boolean, fertig: (ok: boolean) => void }} props */
function NachreichenDialog({ buchung, pflicht, kita, fertig }) {
  const [liste, setListe] = useState(/** @type {Gewaehlt[]} */ ([]));
  const [bestaetigt, setBestaetigt] = useState(false);
  const [gezeigt, setGezeigt] = useState(false);
  const [fehler, setFehler] = useState(/** @type {string | null} */ (null));
  const [sendet, setSendet] = useState(false);
  const wahlFehler = belegWahlFehler(liste, bestaetigt, true);
  return (
    <Dialog titel={B.nachreichenTitel(buchung.nummer)} id="nachreichen-titel" knopf={B.anhaengen} fehler={fehler} sendet={sendet} fertig={fertig}
      absenden={async () => {
        setGezeigt(true);
        const client = supabase();
        if (!client || wahlFehler) return;
        setSendet(true);
        setFehler(null);
        const h = await belegeHochladen(client, geschaeftsjahr(buchung.datum), liste);
        if ('fehler' in h) { setSendet(false); setFehler(h.fehler); return; }
        for (const [i, b] of h.belege.entries()) {
          const e = await belegAnhaengen(client, buchung.id, b);
          if ('fehler' in e) {
            const rest = await aufraeumen(client, h.belege.slice(i));
            setSendet(false);
            setFehler(`${K.fehler[e.fehler]}${rest ? '' : ` ${B.fehler.reste}`}`);
            return;
          }
        }
        setSendet(false);
        fertig(true);
      }}>
      <div class="zeile"><span>{K.storno.buchung}</span><span><b>{euro(Math.abs(buchung.betrag))}</b> · {datumKurz(buchung.datum)} · {buchung.text}</span></div>
      <BelegWahl liste={liste} setListe={setListe} bestaetigt={bestaetigt} setBestaetigt={setBestaetigt} pflicht={pflicht}
        fehler={gezeigt ? wahlFehler : undefined} vorlage={adresse(`kasse/buchung/${buchung.id}/eigenbeleg`)} bestaetigung={buchung.betrag < 0} kita={kita && buchung.betrag < 0} />
    </Dialog>
  );
}

/** Zurückziehen beantragen (Kassenwart) @param {{ beleg: Beleg, fertig: (ok: boolean) => void }} props */
function RueckzugDialog({ beleg, fertig }) {
  const R = B.rueckzug;
  const [grund, setGrund] = useState('');
  const [fehler, setFehler] = useState(/** @type {string | null} */ (null));
  const [sendet, setSendet] = useState(false);
  const ok = grund.trim().length > 0 && grund.trim().length <= 200;
  return (
    <Dialog titel={R.titel} id="rueckzug-titel" knopf={R.knopf} fehler={fehler} sendet={sendet} gesperrt={!ok} fertig={fertig}
      absenden={async () => {
        const client = supabase();
        if (!client || !ok) return;
        setSendet(true);
        const e = await rueckzugBeantragen(client, beleg.id, grund);
        setSendet(false);
        if ('fehler' in e) setFehler(K.fehler[e.fehler]); else fertig(true);
      }}>
      <p class="klein-text">{R.hinweis}</p>
      <DFeld id="rueckzug-grund" label={R.grund} pflicht hilfe={R.grundHilfe}>
        <textarea id="rueckzug-grund" maxLength={200} aria-describedby="rueckzug-grund-hilfe" value={grund} onInput={e => setGrund(e.currentTarget.value)} />
      </DFeld>
    </Dialog>
  );
}

/** Zurückziehen freigeben (Vorsitz, Stellvertretung) @param {{ beleg: Beleg, fertig: (e: 'ok' | 'datei' | null) => void }} props */
function FreigabeDialog({ beleg, fertig }) {
  const R = B.rueckzug;
  const [fehler, setFehler] = useState(/** @type {string | null} */ (null));
  const [sendet, setSendet] = useState(false);
  return (
    <Dialog titel={R.freigebenTitel} id="freigabe-titel" knopf={R.freigebenKnopf} fehler={fehler} sendet={sendet} fertig={() => fertig(null)}
      absenden={async () => {
        const client = supabase();
        if (!client) return;
        setSendet(true);
        const e = await rueckzugFreigeben(client, beleg.id);
        setSendet(false);
        if (e === true) fertig('ok');
        else if (e.fehler === 'datei') fertig('datei');
        else setFehler(K.fehler[e.fehler]);
      }}>
      <p>{R.beantragt(datumKurz(beleg.rueckzug_beantragt_am ?? ''), beleg.rueckzug_grund ?? '')}</p>
      <p class="klein-text">{R.freigebenText}</p>
    </Dialog>
  );
}

/**
 * Druckvorlage Eigenbeleg (ADR 0019): leer oder mit den Angaben einer Buchung; Grund, Ort/Datum und Unterschrift von Hand.
 * @param {{ id?: string }} props
 */
export function EigenbelegSeite({ id }) {
  const [b, setB] = useState(/** @type {{ buchung: Buchung, konto: string } | null} */ (null));
  useEffect(() => {
    const client = supabase();
    if (!id || !client) return;
    ladeBuchung(client, id).then(x => {
      if (x && x !== 'unbekannt') setB({ buchung: x.buchung, konto: x.konten.find(k => k.id === x.buchung.konto_id)?.bezeichnung ?? '' });
    });
  }, [id]);
  const E = K.eigenbeleg;
  const v = vereinStatus.value.zustand === 'verbunden' ? vereinStatus.value.verein : null;
  const x = b?.buchung;
  /** @type {[string, string][]} */
  const zeilen = [
    [E.felder.nummer, x?.nummer ?? ''],
    [E.felder.datum, x ? datumKurz(x.datum) : ''],
    [E.felder.betrag, x ? euro(Math.abs(x.betrag)) : ''],
    [E.felder.konto, b?.konto ?? ''],
    [E.felder.empfaenger, x?.gegenpartei ?? ''],
    [E.felder.zweck, x?.text ?? ''],
    [E.felder.grund, ''],
  ];
  return (
    <>
      <div class="nicht-drucken knoepfe-leiste">
        <a class="knopf sekundaer" href={adresse(id ? `kasse/buchung/${id}` : 'kasse')}>{E.zurueck}</a>
        <button type="button" class="knopf primaer" onClick={() => window.print()}><Icon name="drucken" />{E.drucken}</button>
        <span class="leise klein-text">{E.hinweis}</span>
      </div>
      <article class="brief eigenbeleg" aria-label={E.titel}>
        <header class="briefkopf"><span class="brief-logo"><b>{v?.name ?? Texte.verein}</b></span></header>
        <h1>{E.titel}</h1>
        <p class="klein-text">{E.einleitung}</p>
        <table class="brief-tabelle eigenbeleg-felder">
          <tbody>{zeilen.map(([t, w]) => <tr key={t}><th scope="row">{t}</th><td>{w}</td></tr>)}</tbody>
        </table>
        <div class="unterschriften"><span>{E.ortDatum}</span><span>{E.unterschrift}</span></div>
        <div class="unterschriften"><span>{E.zeuge}</span><span /></div>
      </article>
    </>
  );
}
