/*
 * Buchungsbudget des Girokontos (K3a, Konzept 2.2): Hinweis in der Kasse, wenn ein Monat die freien Buchungen
 * überschreitet oder knapp wird, mit Vorschlag zum Verschieben von Einzugsmonaten; Übersicht der nächsten zwölf Monate
 * und Einstellungen unter „Konten & Kategorien“. Rechnen in js/daten/buchungsbudget.js.
 */
import { useEffect, useState } from 'preact/hooks';
import { budget, budgetSpeichern, einzuegeNachZahlweise, ladeBudget, pruefeFrei, vorschlag } from '../daten/buchungsbudget.js';
import { darfVereinBank } from '../daten/rolle.js';
import { supabase } from '../daten/supabase.js';
import { adresse } from '../route.js';
import { Texte } from '../texte.js';
import { datumIso } from '../zeit.js';
import { rolle } from './core.js';
import { Dialog, DFeld } from './dialog.jsx';
import { Icon } from './icons.jsx';

const T = Texte.kasse.budget;
/** Monate im Blick */
const MONATE = 12;
/** „Juli 2027“ @param {string} monat YYYY-MM */
const monatName = monat => `${Texte.beitraege.monate[Number(monat.slice(5, 7)) - 1]} ${monat.slice(0, 4)}`;

/** Daten laden und rechnen */
function useBudget() {
  const [d, setD] = useState(/** @type {ReturnType<typeof rechnen> | null | 'laedt'} */ ('laedt'));
  const laden = () => {
    const client = supabase();
    if (!client) { setD(null); return; }
    const h = datumIso(new Date());
    ladeBudget(client, h).then(x => setD(x ? rechnen(h, x) : null));
  };
  useEffect(laden, []);
  return /** @type {const} */ ([d, laden]);
}

/**
 * @param {string} h heute
 * @param {NonNullable<Awaited<ReturnType<typeof ladeBudget>>>} x
 */
function rechnen(h, x) {
  const ab = h.slice(0, 7);
  const einzuege = einzuegeNachZahlweise(ab, MONATE, x.beitragsdaten, x.mitMandat);
  const monate = x.konto ? budget({ ab, anzahl: MONATE, frei: x.frei, einzeln: x.einzeln, buchungen: x.buchungen, kontoId: x.konto.id, einzuege, stichtag: x.konto.stichtag }) : [];
  return { frei: x.frei, einzeln: x.einzeln, konto: x.konto, einzuege, monate };
}

/** Hinweise zu Monaten über dem Budget oder knapp @param {{ d: NonNullable<ReturnType<typeof rechnen>> }} props */
function Probleme({ d }) {
  const liste = d.monate.filter(m => m.stand !== 'ok');
  return (
    <ul class="budget-probleme">
      {liste.map(m => {
        const v = vorschlag(d.monate, m.monat, d.einzuege, d.einzeln);
        return (
          <li key={m.monat}>
            <b>{m.stand === 'ueber' ? T.warnung(monatName(m.monat), m.summe, m.frei) : T.knapp(monatName(m.monat), m.summe, m.frei)}</b>
            {v && <> {T.vorschlag(v.anzahl, monatName(v.von), monatName(v.nach))}{v.namen.length > 0 && ` ${T.zumBeispiel(v.namen.join(', '))}`}</>}
            {!v && m.stand === 'ueber' && !d.einzeln && <> {T.lastschriftHilft}</>}
          </li>
        );
      })}
    </ul>
  );
}

/** Hinweis in der Kasse – nur, wenn ein Monat knapp oder über dem Budget ist */
export function BudgetHinweis() {
  const [d] = useBudget();
  if (!d || d === 'laedt' || !d.monate.some(m => m.stand !== 'ok')) return null;
  const ueber = d.monate.some(m => m.stand === 'ueber');
  return (
    <div class={ueber ? 'kasten-warnung budget-hinweis' : 'kasten-info budget-hinweis'} role="status">
      <Icon name={ueber ? 'warnung' : 'info'} />
      <span><b>{T.titel}</b><Probleme d={d} /><a href={adresse('kasse/konten')}>{T.mehr}</a></span>
    </div>
  );
}

/** Übersicht und Einstellungen (Kasse → Konten & Kategorien) */
export function BudgetUebersicht() {
  const [d, laden] = useBudget();
  const [dialog, setDialog] = useState(false);
  const [meldung, setMeldung] = useState(false);
  const kopf = <h2 class="zwischentitel" id="buchungsbudget">{T.titel}</h2>;
  if (d === 'laedt') return <>{kopf}<p class="leise" role="status">{Texte.kasse.laedt}</p></>;
  if (d === null) return <>{kopf}<div class="meldung fehler" role="alert"><Icon name="warnung" /><span>{Texte.kasse.ladeFehler}</span></div></>;
  const S = T.spalten;
  return (
    <section aria-labelledby="buchungsbudget">
      {kopf}
      {meldung && <div class="meldung ok" role="status"><Icon name="ok" /><span>{T.gespeichert}</span></div>}
      <p class="budget-einstellung">{T.einstellung(d.frei, d.einzeln)}
        {darfVereinBank(rolle.value) && <> <button type="button" class="knopf sekundaer" onClick={() => setDialog(true)}>{T.einstellen}</button></>}</p>
      {!d.konto ? <p class="leise">{T.keinGiro}</p> : <>
        {d.monate.some(m => m.stand !== 'ok') && <div class="kasten-warnung"><Icon name="warnung" /><Probleme d={d} /></div>}
        <table class="tabelle budget">
          <thead><tr>{Object.entries(S).map(([k, t]) => <th scope="col" key={k} class={k === 'monat' || k === 'stand' ? undefined : 'betrag'}>{t}</th>)}</tr></thead>
          <tbody>
            {d.monate.map(m => (
              <tr key={m.monat}>
                <th scope="row">{monatName(m.monat)}</th>
                <td class="betrag">{m.geschaetzt ? <span title={T.geschaetztHilfe}>{T.geschaetzt(m.uebrige)}</span> : m.uebrige}</td>
                <td class="betrag">{m.beitrag}</td>
                <td class="betrag"><b>{m.summe}</b></td>
                <td class={m.rest < 0 ? 'betrag minus' : 'betrag'}>{m.rest}</td>
                <td><span class={m.stand === 'ueber' ? 'marke fehler' : m.stand === 'knapp' ? 'marke warn' : 'marke ok'}>{T.staende[m.stand]}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </>}
      <p class="leise klein-text">{T.erklaerung} {T.geschaetztHilfe}.</p>
      {dialog && <BudgetDialog frei={d.frei} einzeln={d.einzeln} fertig={ok => { setDialog(false); if (ok) { setMeldung(true); laden(); } }} />}
    </section>
  );
}

/** Einstellungen @param {{ frei: number, einzeln: boolean, fertig: (ok: boolean) => void }} props */
function BudgetDialog({ frei, einzeln, fertig }) {
  const D = T.dialog;
  const [wert, setWert] = useState(String(frei));
  const [je, setJe] = useState(einzeln);
  const [fehler, setFehler] = useState(/** @type {string | null} */ (null));
  const [sendet, setSendet] = useState(false);
  const zahl = pruefeFrei(wert);
  return (
    <Dialog titel={D.titel} id="budget-titel" knopf={D.speichern} fehler={fehler} sendet={sendet} gesperrt={zahl === null} fertig={fertig}
      absenden={async () => {
        const client = supabase();
        if (!client || zahl === null) return;
        setSendet(true);
        const e = await budgetSpeichern(client, { frei: zahl, einzeln: je });
        setSendet(false);
        if (e === true) fertig(true); else setFehler(e.fehler === 'recht' ? D.recht : Texte.kasse.fehler.fehler);
      }}>
      <DFeld id="budget-frei" label={D.frei} pflicht hilfe={zahl === null ? D.fehler : D.freiHilfe}>
        <input id="budget-frei" inputMode="numeric" maxLength={4} aria-describedby="budget-frei-hilfe" value={wert} onInput={e => setWert(e.currentTarget.value)} />
      </DFeld>
      <fieldset class="feld optionen spalte"><legend>{D.zaehlweise}</legend>
        <label class={je ? 'option' : 'option an'}><input type="radio" name="budget-zaehlweise" checked={!je} onChange={() => setJe(false)} />{D.eine}</label>
        <label class={je ? 'option an' : 'option'}><input type="radio" name="budget-zaehlweise" checked={je} onChange={() => setJe(true)} />{D.einzeln}</label>
      </fieldset>
    </Dialog>
  );
}
