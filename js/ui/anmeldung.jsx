/*
 * Anmeldeseiten nach Mockup G2 (S1, S2). Nur Oberfläche – der Versand des Anmeldelinks kommt mit G4.
 * S2 zeigt für jede Adresse dieselbe Meldung (verrät nicht, ob eine Adresse eingeladen ist).
 */
import { useEffect, useState } from 'preact/hooks';
import { adresse } from '../route.js';
import { Texte } from '../texte.js';
import { anmeldeAdresse, gehe } from './core.js';
import { Bildmarke, Icon } from './icons.jsx';

/** Sekunden bis „Erneut senden“ wieder geht */
export const WARTEZEIT = 60;

/** @param {{ children: preact.ComponentChildren }} props */
function Karte({ children }) {
  return (
    <div class="anmeldung">
      <div class="karte">
        <span class="logo"><Bildmarke /><span class="name">{Texte.vereinKurz}<small>{Texte.app}</small></span></span>
        {children}
        <div class="fuss">
          <a href={adresse('impressum')}>{Texte.impressum}</a>
          <a href={adresse('datenschutz')}>{Texte.datenschutz}</a>
        </div>
      </div>
    </div>
  );
}

export function Anmelden() {
  const [email, setEmail] = useState(anmeldeAdresse.value);
  return (
    <Karte>
      <h1>{Texte.anmelden}</h1>
      <p>{Texte.anmeldung.hinweis}</p>
      <form class="formular" onSubmit={e => {
        e.preventDefault();
        anmeldeAdresse.value = email.trim();
        gehe(adresse('anmelden/gesendet'));
      }}>
        <div class="feld">
          <label for="anmelde-email">{Texte.anmeldung.email}</label>
          <input id="anmelde-email" type="email" required autocomplete="email" value={email}
            onInput={e => setEmail(e.currentTarget.value)} />
        </div>
        <button class="knopf primaer breit" type="submit"><Icon name="post" />{Texte.anmeldung.senden}</button>
      </form>
      <div class="kasten">{Texte.anmeldung.nurEingeladen}</div>
    </Karte>
  );
}

export function Gesendet() {
  const email = anmeldeAdresse.value;
  const [rest, setRest] = useState(WARTEZEIT);
  useEffect(() => {
    if (!email) { gehe(adresse('anmelden')); return; }
    const uhr = setInterval(() => setRest(r => Math.max(0, r - 1)), 1000);
    return () => clearInterval(uhr);
  }, [email]);
  if (!email) return null;
  return (
    <Karte>
      <div class="erfolg-symbol"><Icon name="ok" /></div>
      <h1>{Texte.anmeldung.pruefen}</h1>
      <p>{Texte.anmeldung.gesendet(email)}</p>
      <div class="kasten">{Texte.anmeldung.keineMail}</div>
      <div class="kasten vorschau" role="note"><Icon name="info" />{Texte.anmeldung.vorschau}</div>
      <button class="knopf sekundaer breit" type="button" disabled={rest > 0} onClick={() => setRest(WARTEZEIT)}>
        {rest > 0 ? Texte.anmeldung.erneutIn(rest) : Texte.anmeldung.erneut}
      </button>
      <a class="mitte" href={adresse('anmelden')}>{Texte.anmeldung.andereAdresse}</a>
    </Karte>
  );
}
