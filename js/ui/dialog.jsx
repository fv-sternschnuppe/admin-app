/*
 * Dialog mit Formular (Beiträge, Zahlungen): Rahmen mit Fehler und Knöpfen, Feld mit Label und Hilfe.
 */
import { useEffect, useRef } from 'preact/hooks';
import { Texte } from '../texte.js';
import { Icon } from './icons.jsx';

const D = Texte.beitraege.dialog;

/**
 * Rahmen eines Dialogs mit Formular, Fehler und Knöpfen.
 * @param {{ titel: string, id: string, knopf: string, fehler: string | null, sendet: boolean, gesperrt?: boolean,
 *   absenden: () => Promise<void>, fertig: (ok: boolean) => void, children: preact.ComponentChildren }} props
 */
export function Dialog({ titel, id, knopf, fehler, sendet, gesperrt, absenden, fertig, children }) {
  const dialog = useRef(/** @type {HTMLDialogElement | null} */ (null));
  useEffect(() => { dialog.current?.showModal(); }, []);
  return (
    <dialog class="dialog-einladen" ref={dialog} aria-labelledby={id} onClose={() => fertig(false)}>
      <form class="dialog-inhalt" onSubmit={async e => { e.preventDefault(); await absenden(); }}>
        <h2 id={id}>{titel}</h2>
        {fehler && <div class="meldung fehler" role="alert"><Icon name="warnung" /><span>{fehler}</span></div>}
        {children}
        <div class="knoepfe">
          <button type="button" class="knopf sekundaer" onClick={() => dialog.current?.close()}>{D.abbrechen}</button>
          <button type="submit" class="knopf primaer" disabled={sendet || gesperrt}>{knopf}</button>
        </div>
      </form>
    </dialog>
  );
}

/**
 * Feld im Dialog.
 * @param {{ id: string, label: string, pflicht?: boolean, hilfe?: string, children: preact.ComponentChildren }} props
 */
export function DFeld({ id, label, pflicht, hilfe, children }) {
  return (
    <div class="feld">
      <label for={id}>{label}{pflicht && <span class="pflicht"> *</span>}</label>
      {children}
      {hilfe && <span class="hilfe" id={`${id}-hilfe`}>{hilfe}</span>}
    </div>
  );
}

