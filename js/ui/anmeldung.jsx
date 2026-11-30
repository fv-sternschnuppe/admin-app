/*
 * Anmeldeseiten nach Mockup G2 (S1, S2) und Rückkehr aus dem Anmeldelink.
 * S2 zeigt für jede Adresse dieselbe Meldung (verrät nicht, ob eine Adresse eingeladen ist).
 */
import { useEffect, useState } from 'preact/hooks';
import { linkAnfordern, rueckkehrAdresse } from '../daten/anmeldung.js';
import { supabase } from '../daten/supabase.js';
import { adresse } from '../route.js';
import { Texte } from '../texte.js';
import { anmeldeAdresse, gehe, zugang } from './core.js';
import { Bildmarke, Icon } from './icons.jsx';

/** Sekunden bis „Erneut senden“ wieder geht (passt zu auth.email.max_frequency) */
export const WARTEZEIT = 60;

/**
 * Anmeldelink anfordern; ohne Datenbank (Vorschau) gilt er als gesendet.
 * @param {string} email
 * @returns {Promise<import('../daten/anmeldung.js').LinkErgebnis>}
 */
function anfordern(email) {
  const client = supabase();
  if (!client) return Promise.resolve({ ergebnis: 'gesendet' });
  return linkAnfordern(client.auth, email, rueckkehrAdresse(location));
}

/** @param {import('../daten/anmeldung.js').LinkErgebnis['ergebnis']} e */
const meldungZu = e => e === 'zu-viele' ? Texte.anmeldung.zuViele : e === 'fehler' ? Texte.anmeldung.fehler : '';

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

/** @param {{ text: string }} props */
function Fehler({ text }) {
  return text ? <div class="kasten warnung" role="alert"><Icon name="info" />{text}</div> : null;
}

/** @param {{ linkFehler?: 'abgelaufen' | 'sonstiges' }} props */
export function Anmelden({ linkFehler }) {
  const [email, setEmail] = useState(anmeldeAdresse.value);
  const [sendet, setSendet] = useState(false);
  const [meldung, setMeldung] = useState(
    linkFehler === 'abgelaufen' ? Texte.anmeldung.linkAbgelaufen : linkFehler ? Texte.anmeldung.linkUngueltig : '');
  return (
    <Karte>
      <h1>{Texte.anmelden}</h1>
      <p>{Texte.anmeldung.hinweis}</p>
      <form class="formular" onSubmit={async e => {
        e.preventDefault();
        setSendet(true);
        setMeldung('');
        const { ergebnis } = await anfordern(email);
        setSendet(false);
        if (ergebnis === 'gesendet') {
          anmeldeAdresse.value = email.trim();
          gehe(adresse('anmelden/gesendet'));
        } else setMeldung(meldungZu(ergebnis));
      }}>
        <div class="feld">
          <label for="anmelde-email">{Texte.anmeldung.email}</label>
          <input id="anmelde-email" type="email" required autocomplete="email" value={email}
            onInput={e => setEmail(e.currentTarget.value)} />
        </div>
        <Fehler text={meldung} />
        <button class="knopf primaer breit" type="submit" disabled={sendet}><Icon name="post" />{Texte.anmeldung.senden}</button>
      </form>
      <div class="kasten">{Texte.anmeldung.nurEingeladen}</div>
    </Karte>
  );
}

export function Gesendet() {
  const email = anmeldeAdresse.value;
  const [rest, setRest] = useState(WARTEZEIT);
  const [meldung, setMeldung] = useState('');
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
      {zugang.value === 'ohne-datenbank' && <div class="kasten vorschau" role="note"><Icon name="info" />{Texte.anmeldung.vorschau}</div>}
      <Fehler text={meldung} />
      <button class="knopf sekundaer breit" type="button" disabled={rest > 0} onClick={async () => {
        setRest(WARTEZEIT);
        setMeldung(meldungZu((await anfordern(email)).ergebnis));
      }}>
        {rest > 0 ? Texte.anmeldung.erneutIn(rest) : Texte.anmeldung.erneut}
      </button>
      <a class="mitte" href={adresse('anmelden')}>{Texte.anmeldung.andereAdresse}</a>
    </Karte>
  );
}

/** Rückkehr aus dem Anmeldelink: supabase-js wertet den Link aus, danach leitet die App zur Übersicht. */
export function Rueckkehr() {
  const fertig = zugang.value === 'abgemeldet';
  return (
    <Karte>
      <h1>{Texte.anmelden}</h1>
      {fertig
        ? <><Fehler text={Texte.anmeldung.linkUngueltig} /><a class="knopf primaer breit" href={adresse('anmelden')}>{Texte.anmeldung.neuerLink}</a></>
        : <p role="status">{Texte.anmeldung.wirdAbgeschlossen}</p>}
    </Karte>
  );
}
