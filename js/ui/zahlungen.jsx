/*
 * Beiträge → Zahlungen (Mockup B3, ADR 0015): offene und bezahlte Beiträge mit Stand und Summen, Zahlung erfassen und
 * stornieren; am Mitglied Stand und Zahlungen je Beitragsjahr. Stand und Summen aus js/daten/zahlungen.js (Regel
 * beitragsstand); die Datenbank prüft dieselben Grenzen und die Rechte.
 * Satzung: § 4 Abs. 3 und 5, § 5 Abs. 3
 */
import { Fragment } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { betragEingabe, centAus, euro } from '../daten/beitraege.js';
import { ladeMitglieder, ladeNamen } from '../daten/mitglieder.js';
import { darfBeitraege } from '../daten/rolle.js';
import { supabase } from '../daten/supabase.js';
import { auswahl, kennzahlen, ladeZahlungsdaten, posten, pruefeZahlung, zahlungErfassen, zahlungStornieren } from '../daten/zahlungen.js';
import { adresse } from '../route.js';
import { Texte } from '../texte.js';
import { datumIso, datumKurz } from '../zeit.js';
import { rolle } from './core.js';
import { Dialog, DFeld } from './dialog.jsx';
import { Icon } from './icons.jsx';

const Z = Texte.zahlungen;
const ZD = Z.dialog;
const heute = () => datumIso(new Date());
/** @typedef {import('../daten/zahlungen.js').Posten} Posten */
/** @typedef {import('../daten/zahlungen.js').ZahlungZeile} ZahlungZeile */

/** „Nov 2026 – Okt 2027“ aus dem Beginn eines Beitragsjahres @param {string} beginn */
export function jahrText(beginn) {
  const i = Number(beginn.slice(0, 4)) * 12 + Number(beginn.slice(5, 7)) - 1 + 11;
  const kurz = Texte.beitraege.monateKurz;
  return `${kurz[Number(beginn.slice(5, 7)) - 1]} ${beginn.slice(0, 4)} – ${kurz[i % 12]} ${Math.floor(i / 12)}`;
}

/** Reiter im Bereich „Beiträge“ (Mockups B3, S1; B4, S1) @param {{ aktiv: 'uebersicht' | 'zahlungen' | 'mahnungen' }} props */
export function BeitraegeReiter({ aktiv }) {
  return (
    <nav class="reiter" aria-label={Z.titel}>
      <a href={adresse('beitraege')} aria-current={aktiv === 'uebersicht' ? 'page' : undefined}>{Z.reiter.uebersicht}</a>
      <a href={adresse('beitraege/zahlungen')} aria-current={aktiv === 'zahlungen' ? 'page' : undefined}>{Z.reiter.zahlungen}</a>
      <a href={adresse('beitraege/mahnungen')} aria-current={aktiv === 'mahnungen' ? 'page' : undefined}>{Z.reiter.mahnungen}</a>
    </nav>
  );
}

/** Stand als Marke mit Unterzeile @param {{ p: Posten, endeAm?: string | null }} props */
function Stand({ p, endeAm }) {
  const einzug = datumKurz(p.sollstellung.einzug_am);
  const gueltig = p.zahlungen.filter(z => z.storniert_am === null);
  if (p.stand === 'erlassen') return <span class="marke">{Z.stand.erlassen}</span>;
  if (p.stand === 'bezahlt') {
    const letzte = gueltig[0];
    return <><span class="marke ok">{Z.stand.bezahlt(letzte ? datumKurz(letzte.eingang_am) : '')}</span>{letzte && <span class="unterzeile">{Z.arten[letzte.art]}</span>}</>;
  }
  const unter = p.stand === 'rueckstand' ? Z.seit(einzug, p.monate) : p.stand === 'teilweise' ? (p.rueckstand ? Z.offenSeit(einzug) : Z.offenBis(einzug)) : Z.offenBis(einzug);
  return (
    <>
      <span class={p.stand === 'rueckstand' ? 'marke warn' : 'marke info'}>{Z.stand[p.stand]}</span>
      <span class="unterzeile">{unter}{endeAm && p.stand === 'rueckstand' ? `, ${Z.gekuendigt(datumKurz(endeAm))}` : ''}</span>
    </>
  );
}

/** Beitragsjahr mit Fälligkeit und ggf. Einzug @param {{ p: Posten }} props */
function Jahr({ p }) {
  const s = p.sollstellung;
  return <>{jahrText(s.beitragsjahr_beginn)}<small>{Z.faellig(datumKurz(s.faellig_am))}{s.einzug_am !== s.faellig_am ? ` · ${Z.einzug(datumKurz(s.einzug_am))}` : ''}</small></>;
}

/** Beiträge → Zahlungen (Mockup B3, S1, S6, S7) */
export function Zahlungen() {
  const [stand, setStand] = useState(/** @type {{ liste: Posten[], zahlungen: ZahlungZeile[], ende: Map<string, string | null> } | null | 'laedt'} */ ('laedt'));
  const [filter, setFilter] = useState(/** @type {'offen' | 'bezahlt' | 'alle'} */ ('offen'));
  const [erfassen, setErfassen] = useState(/** @type {Posten | null} */ (null));
  const laden = () => {
    const client = supabase();
    if (!client) { setStand(null); return; }
    Promise.all([ladeZahlungsdaten(client), ladeMitglieder(client, heute())]).then(([d, m]) => {
      if (!d || !m) { setStand(null); return; }
      const namen = new Map(m.map(x => [x.id, x.name]));
      setStand({ liste: posten(d.sollstellungen, d.zahlungen, namen, heute()), zahlungen: d.zahlungen, ende: new Map(m.map(x => [x.id, x.ausgetreten_am])) });
    });
  };
  useEffect(laden, []);
  const kopf = <>
    <div class="pfad">{Z.pfad} › {Z.titel} › {Z.reiter.zahlungen}</div>
    <div class="seitentitel"><h1>{Z.titel}</h1></div>
    <BeitraegeReiter aktiv="zahlungen" />
  </>;
  if (stand === 'laedt') return <>{kopf}<p class="leise" role="status">{Z.laedt}</p></>;
  if (stand === null) return <>{kopf}<div class="meldung fehler" role="alert"><Icon name="warnung" /><span>{Z.ladeFehler}</span></div></>;
  const h = heute();
  const k = kennzahlen(stand.liste, stand.zahlungen, h);
  const a = auswahl(stand.liste, filter);
  const darf = darfBeitraege(rolle.value);
  return (
    <>
      {kopf}
      <div class="kacheln">
        <div class="kachel"><span class="bez">{Z.offen}</span><span class="wert">{euro(k.offen)}</span><span class="bez">{Z.offenText(k.offenAnzahl, k.teilweise)}</span></div>
        <div class="kachel"><span class="bez">{Z.rueckstand}</span><span class="wert">{k.langerRueckstand}</span><span class="bez">{Z.rueckstandText}</span></div>
        <div class="kachel"><span class="bez">{Z.eingegangen(h.slice(0, 4))}</span><span class="wert">{euro(k.eingegangen)}</span><span class="bez">{Z.eingegangenText(k.eingaenge)}</span></div>
      </div>
      <div class="filter" role="group" aria-label={Z.filterLabel}>
        {/** @type {const} */ (['offen', 'bezahlt', 'alle']).map(f => (
          <button type="button" key={f} aria-pressed={filter === f} onClick={() => setFilter(f)}>{Z.filter[f](a.anzahl[f])}</button>
        ))}
      </div>
      {a.zeilen.length === 0 ? <p class="leise">{Z.keine[filter]}</p> : <>
        <table class="tabelle nur-breit-tabelle">
          <thead><tr>
            {Object.entries(Z.spalten).map(([key, s]) => <th scope="col" class={['soll', 'bezahlt', 'offen'].includes(key) ? 'betrag' : undefined} key={key}>{s}</th>)}
            {darf && <th scope="col"><span class="unsichtbar">{Z.aktion}</span></th>}
          </tr></thead>
          <tbody>
            {a.zeilen.map(p => (
              <tr key={p.sollstellung.id}>
                <th scope="row"><a class="name" href={adresse(`mitglieder/${p.sollstellung.mitglied_id}`)}>{p.name}</a></th>
                <td class="jahr"><Jahr p={p} /></td>
                <td class="betrag">{euro(p.soll)}</td>
                <td class="betrag">{p.bezahlt ? euro(p.bezahlt) : '–'}</td>
                <td class="betrag"><b>{euro(p.offen)}</b></td>
                <td class="stand"><Stand p={p} endeAm={stand.ende.get(p.sollstellung.mitglied_id)} /></td>
                {darf && <td>{p.offen > 0 && <button type="button" class="knopf sekundaer klein" aria-label={Z.erfassenFuer(p.name)} onClick={() => setErfassen(p)}><Icon name="plus" />{Z.erfassen}</button>}</td>}
              </tr>
            ))}
            <tr class="summe"><td colSpan={2}>{Z.summe(a.zeilen.length)}</td><td class="betrag">{euro(a.soll)}</td><td class="betrag">{euro(a.bezahlt)}</td><td class="betrag">{euro(a.offen)}</td><td colSpan={darf ? 2 : 1} /></tr>
          </tbody>
        </table>
        <ul class="karten nur-schmal-karten">
          {a.zeilen.map(p => (
            <li class="mkarte" key={p.sollstellung.id}>
              <span class="oben"><a class="name" href={adresse(`mitglieder/${p.sollstellung.mitglied_id}`)}>{p.name}</a><b class="betrag">{euro(p.offen)}</b></span>
              <span class="stand"><Stand p={p} /></span>
              <span class="unterzeile">{jahrText(p.sollstellung.beitragsjahr_beginn)} · {Z.spalten.soll} {euro(p.soll)}{p.bezahlt ? `, ${Z.spalten.bezahlt.toLowerCase()} ${euro(p.bezahlt)}` : ''}</span>
              {darf && p.offen > 0 && <button type="button" class="knopf sekundaer klein" aria-label={Z.erfassenFuer(p.name)} onClick={() => setErfassen(p)}>{Z.erfassen}</button>}
            </li>
          ))}
        </ul>
      </>}
      <p class="leise klein-text">{Z.hinweis}</p>
      {!darf && <p class="leise klein-text">{Z.nurLesen}</p>}
      {erfassen && <ErfassenDialog p={erfassen} fertig={ok => { setErfassen(null); if (ok) laden(); }} />}
    </>
  );
}

/**
 * Stand und Zahlungen am Mitglied (Mockup B3, S4) – im Kasten „Beitrag“.
 * @param {{ mitgliedId: string }} props
 */
export function ZahlungenAmMitglied({ mitgliedId }) {
  const [stand, setStand] = useState(/** @type {{ liste: Posten[], namen: Map<string, string> } | null | 'laedt'} */ ('laedt'));
  const [erfassen, setErfassen] = useState(/** @type {Posten | null} */ (null));
  const [storno, setStorno] = useState(/** @type {{ z: ZahlungZeile, name: string } | null} */ (null));
  const laden = () => {
    const client = supabase();
    if (!client) { setStand(null); return; }
    ladeZahlungsdaten(client, mitgliedId).then(async d => {
      if (!d) { setStand(null); return; }
      const ids = [...new Set([mitgliedId, ...d.zahlungen.map(z => z.erfasst_von_mitglied).filter(x => x !== null)])];
      const namen = await ladeNamen(client, /** @type {string[]} */ (ids));
      setStand({ liste: posten(d.sollstellungen, d.zahlungen, namen, heute()), namen });
    });
  };
  useEffect(laden, [mitgliedId]);
  if (stand === 'laedt') return <p class="leise klein-text">{Z.laedt}</p>;
  if (stand === null) return <p class="leise klein-text">{Z.ladeFehler}</p>;
  const darf = darfBeitraege(rolle.value);
  const neueste = [...stand.liste].sort((a, b) => b.sollstellung.beitragsjahr_beginn.localeCompare(a.sollstellung.beitragsjahr_beginn));
  const zahlungen = neueste.flatMap(p => p.zahlungen.map(z => ({ z, p })));
  const offen = [...stand.liste].filter(p => p.offen > 0).sort((a, b) => a.sollstellung.beitragsjahr_beginn.localeCompare(b.sollstellung.beitragsjahr_beginn))[0];
  const name = stand.namen.get(mitgliedId) ?? '';
  return (
    <div class="zahlungen-am-mitglied">
      {neueste.length === 0 ? <p class="leise klein-text">{Z.keineSoll}</p> : <dl>
        {neueste.map(p => <Fragment key={p.sollstellung.id}><dt>{Z.standLabel} {jahrText(p.sollstellung.beitragsjahr_beginn)}</dt>
          <dd class="stand"><Stand p={p} />{p.offen > 0 && <span class="unterzeile">{Z.standOffen(euro(p.offen))}</span>}</dd></Fragment>)}
      </dl>}
      <h3>{Z.zahlungenTitel}</h3>
      {zahlungen.length === 0 ? <p class="leise klein-text">{Z.keineZahlungen}</p> : (
        <table class="tabelle">
          <thead><tr>{Object.values(Z.boxSpalten).map(s => <th scope="col" key={s} class={s === Z.boxSpalten.betrag ? 'betrag' : undefined}>{s}</th>)}<th scope="col"><span class="unsichtbar">{Z.aktion}</span></th></tr></thead>
          <tbody>
            {zahlungen.map(({ z, p }) => (
              <tr key={z.id} class={z.storniert_am ? 'storniert' : undefined}>
                <td>{datumKurz(z.eingang_am)}<small>{Z.erfasstVon(z.erfasst_von_mitglied ? stand.namen.get(z.erfasst_von_mitglied) ?? '' : Z.administrator)}</small></td>
                <td class="jahr">{jahrText(p.sollstellung.beitragsjahr_beginn)}</td>
                <td>{Z.arten[z.art]}</td>
                <td class="betrag">{euro(z.betrag)}</td>
                <td class="grund">{z.storniert_am
                  ? <span class="marke">{Z.storniert(z.storno_grund ?? '')}</span>
                  : darf && z.art !== 'lastschrift' && <button type="button" class="knopf sekundaer klein" onClick={() => setStorno({ z, name })}>{Z.stornieren}</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {darf && offen && <div class="knoepfe-reihe"><button type="button" class="knopf primaer klein" onClick={() => setErfassen(offen)}><Icon name="plus" />{Z.erfassen}</button></div>}
      {erfassen && <ErfassenDialog p={{ ...erfassen, name }} fertig={ok => { setErfassen(null); if (ok) laden(); }} />}
      {storno && <StornoDialog z={storno.z} name={storno.name} fertig={ok => { setStorno(null); if (ok) laden(); }} />}
    </div>
  );
}

/**
 * Zahlung erfassen (Mockup B3, S2, S3): vorbelegt mit dem offenen Betrag, höchstens offen.
 * @param {{ p: Posten, fertig: (ok: boolean) => void }} props
 */
function ErfassenDialog({ p, fertig }) {
  const h = heute();
  const [f, setF] = useState({ eingang_am: h, betrag: betragEingabe(p.offen), art: 'ueberweisung' });
  const [fehler, setFehler] = useState(/** @type {string | null} */ (null));
  const [sendet, setSendet] = useState(false);
  const p2 = pruefeZahlung(f, p.offen, h);
  const cent = centAus(f.betrag);
  const s = p.sollstellung;
  const bisher = p.zahlungen.filter(z => z.storniert_am === null);
  return (
    <Dialog titel={ZD.titel} id="zahlung-titel" knopf={ZD.speichern} fehler={fehler} sendet={sendet} gesperrt={Object.keys(p2).length > 0} fertig={fertig}
      absenden={async () => {
        const client = supabase();
        if (!client || Object.keys(p2).length > 0 || cent === null) return;
        setSendet(true);
        const e = await zahlungErfassen(client, { sollstellung_id: s.id, eingang_am: f.eingang_am, betrag: cent, art: /** @type {'ueberweisung' | 'bar'} */ (f.art) });
        setSendet(false);
        if (e === true) fertig(true); else setFehler(Z.fehler[e.fehler]);
      }}>
      <div class="zeile"><span>{ZD.mitglied}</span><span><b>{p.name}</b></span></div>
      <div class="zeile"><span>{ZD.jahr}</span><span>{jahrText(s.beitragsjahr_beginn)} · {Z.faellig(datumKurz(s.faellig_am))}{s.einzug_am !== s.faellig_am ? `, ${Z.einzug(datumKurz(s.einzug_am))}` : ''}</span></div>
      <div class="zeile"><span>{ZD.offen}</span><span>{ZD.offenVon(euro(p.offen), euro(p.soll))}{bisher.map(z => ` · ${euro(z.betrag)} ${datumKurz(z.eingang_am)} (${Z.arten[z.art]})`).join('')}</span></div>
      <div class="zeile2">
        <DFeld id="zahlung-eingang" label={ZD.eingang} pflicht hilfe={p2.eingang_am ? undefined : ZD.eingangHilfe}>
          <input id="zahlung-eingang" type="date" max={h} value={f.eingang_am} aria-invalid={p2.eingang_am ? 'true' : undefined}
            aria-describedby={p2.eingang_am ? 'zahlung-eingang-fehler' : 'zahlung-eingang-hilfe'} onInput={e => setF({ ...f, eingang_am: e.currentTarget.value })} />
          {p2.eingang_am && <span class="fehlertext" id="zahlung-eingang-fehler"><Icon name="warnung" />{ZD.fehler.eingang_am[p2.eingang_am === 'zuViel' ? 'format' : p2.eingang_am]}</span>}
        </DFeld>
        <DFeld id="zahlung-betrag" label={ZD.betrag} pflicht hilfe={p2.betrag ? undefined : ZD.betragHilfe}>
          <span class="mit-einheit"><input id="zahlung-betrag" inputMode="decimal" value={f.betrag} class={p2.betrag ? 'fehler' : undefined} aria-invalid={p2.betrag ? 'true' : undefined}
            aria-describedby={p2.betrag ? 'zahlung-betrag-fehler' : 'zahlung-betrag-hilfe'} onInput={e => setF({ ...f, betrag: e.currentTarget.value })} /><span class="einheit" aria-hidden="true">€</span></span>
          {p2.betrag && <span class="fehlertext" id="zahlung-betrag-fehler"><Icon name="warnung" />{p2.betrag === 'zuViel' ? ZD.fehler.zuViel(euro(p.offen)) : ZD.fehler.betrag[p2.betrag === 'zukunft' ? 'format' : p2.betrag]}</span>}
        </DFeld>
      </div>
      {p2.betrag === 'zuViel' && <div class="kasten-warnung"><Icon name="warnung" /><span>{ZD.mehrHinweis}</span></div>}
      <fieldset class="feld"><legend>{ZD.art}<span class="pflicht"> *</span></legend>
        <div class="optionen">
          {/** @type {const} */ (['ueberweisung', 'bar']).map(a => (
            <label class={f.art === a ? 'option an' : 'option'} key={a}><input type="radio" name="zahlung-art" value={a} checked={f.art === a} onChange={() => setF({ ...f, art: a })} />{Z.arten[a]}</label>
          ))}
          <label class="option" aria-disabled="true"><input type="radio" name="zahlung-art" disabled />{ZD.lastschrift}</label>
        </div>
      </fieldset>
      {Object.keys(p2).length === 0 && cent !== null && <div class="vorschau" role="status">{cent >= p.offen ? ZD.danachBezahlt : ZD.danachTeilweise(euro(p.offen - cent))}</div>}
      <p class="leise klein-text">{ZD.hinweis}</p>
    </Dialog>
  );
}

/**
 * Zahlung stornieren (Mockup B3, S5): nur Fehleingaben, mit Grund; keine Erstattung.
 * @param {{ z: ZahlungZeile, name: string, fertig: (ok: boolean) => void }} props
 */
function StornoDialog({ z, name, fertig }) {
  const S = ZD.storno;
  const [grund, setGrund] = useState('');
  const [fehler, setFehler] = useState(/** @type {string | null} */ (null));
  const [sendet, setSendet] = useState(false);
  const ok = grund.trim().length > 0 && grund.trim().length <= 200;
  return (
    <Dialog titel={S.titel} id="storno-titel" knopf={S.knopf} fehler={fehler} sendet={sendet} gesperrt={!ok} fertig={fertig}
      absenden={async () => {
        const client = supabase();
        if (!client || !ok) return;
        setSendet(true);
        const e = await zahlungStornieren(client, z.id, grund);
        setSendet(false);
        if (e === true) fertig(true); else setFehler(Z.fehler[e.fehler]);
      }}>
      <div class="zeile"><span>{S.zahlung}</span><span><b>{euro(z.betrag)}</b> {Z.arten[z.art]} · {datumKurz(z.eingang_am)}{name ? ` · ${name}` : ''}</span></div>
      <p class="klein-text">{S.text}</p>
      <DFeld id="storno-grund" label={S.grund} pflicht hilfe={S.grundHilfe}>
        <textarea id="storno-grund" maxLength={200} aria-describedby="storno-grund-hilfe" value={grund} onInput={e => setGrund(e.currentTarget.value)} />
      </DFeld>
      <p class="leise klein-text">{S.keineErstattung}</p>
    </Dialog>
  );
}
