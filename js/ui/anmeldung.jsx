/*
 * Anmeldeseiten nach Mockup G2 (S1, S2) und Einlösen des Anmeldelinks bzw. der Einladung aus der Mail.
 * S2 zeigt für jede Adresse dieselbe Meldung (verrät nicht, ob eine Adresse eingeladen ist).
 */
import { useEffect, useState } from 'preact/hooks';
import { linkAnfordern, linkEinloesen } from '../daten/anmeldung.js';
import { supabase } from '../daten/supabase.js';
import { adresse } from '../route.js';
import { Texte } from '../texte.js';
import { anmeldeAdresse, gehe, zugang } from './core.js';
import { Bildmarke, Icon } from './icons.jsx';
import { Datenschutz, Impressum } from './rechtliches.jsx';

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
  return linkAnfordern(client.auth, email);
}

/** @param {import('../daten/anmeldung.js').LinkErgebnis['ergebnis']} e */
const meldungZu = e => e === 'zu-viele' ? Texte.anmeldung.zuViele : e === 'fehler' ? Texte.anmeldung.fehler : '';

/**
 * Karte der öffentlichen Seiten (Anmeldung, Rechtliches, Mitglied werden).
 * @param {{ children: preact.ComponentChildren, breit?: boolean, kopf?: preact.ComponentChildren, satzung?: boolean, unter?: string }} props
 *   kopf: rechts neben dem Logo (z. B. „Schon Mitglied? Anmelden“); satzung: Verweis auf die Satzung im Fuß;
 *   unter: Unterzeile am Logo (Standard „Verwaltung“)
 */
export function Karte({ children, breit = false, kopf, satzung = false, unter = Texte.app }) {
  return (
    <div class="anmeldung">
      <div class={breit ? 'karte breit' : 'karte'}>
        <div class="kopfzeile">
          <span class="logo"><Bildmarke /><span class="name">{Texte.vereinKurz}<small>{unter}</small></span></span>
          {kopf}
        </div>
        {children}
        <div class="fuss">
          <a href={adresse('impressum')}>{Texte.impressum}</a>
          <a href={adresse('datenschutz')}>{Texte.datenschutz}</a>
          {satzung && <a href={Texte.satzungUrl}>{Texte.beitreten.satzungLink}</a>}
        </div>
      </div>
    </div>
  );
}

/** @param {{ text: string }} props */
function Fehler({ text }) {
  return text ? <div class="kasten warnung" role="alert"><Icon name="info" />{text}</div> : null;
}

export function Anmelden() {
  const [email, setEmail] = useState(anmeldeAdresse.value);
  const [sendet, setSendet] = useState(false);
  const [meldung, setMeldung] = useState('');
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
      <div class="kasten-info"><Icon name="info" /><span><b>{Texte.beitreten.anmelden}</b> <a href={adresse('beitreten')}>{Texte.beitreten.anmeldenLink}</a>{Texte.beitreten.anmeldenZusatz}</span></div>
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

/**
 * Anmeldelink bzw. Einladung aus der Mail einlösen (#/anmelden/link?token_hash=…&type=…).
 * Der Token wird sofort aus Adresse und Verlauf entfernt und erst beim Klick eingelöst (Mail-Scanner öffnen
 * Links, klicken aber nicht).
 * @param {{ tokenHash: string, art: import('../daten/anmeldung.js').LinkArt }} props
 */
export function Link({ tokenHash, art }) {
  const [daten] = useState({ tokenHash, art });
  const [laeuft, setLaeuft] = useState(false);
  const [meldung, setMeldung] = useState(tokenHash ? '' : Texte.anmeldung.linkUngueltig);
  useEffect(() => { history.replaceState(null, '', `${location.pathname}#/anmelden/link`); }, []);
  const client = supabase();
  const einladung = daten.art === 'invite';
  return (
    <Karte>
      <h1>{Texte.anmelden}</h1>
      {meldung
        ? <><Fehler text={meldung} /><a class="knopf primaer breit" href={adresse('anmelden')}>{Texte.anmeldung.neuerLink}</a></>
        : <>
          <p>{einladung ? Texte.anmeldung.einladungText : Texte.anmeldung.linkText}</p>
          <button class="knopf primaer breit" type="button" disabled={laeuft || !client} onClick={async () => {
            if (!client) return;
            setLaeuft(true);
            const { ergebnis } = await linkEinloesen(client.auth, daten.tokenHash, daten.art);
            setLaeuft(false);
            if (ergebnis === 'angemeldet') gehe('#/');
            else setMeldung(ergebnis === 'abgelaufen' ? Texte.anmeldung.linkAbgelaufen : Texte.anmeldung.linkUngueltig);
          }}>
            <Icon name="ok" />{einladung ? Texte.anmeldung.einladungAnnehmen : Texte.anmeldung.jetztAnmelden}
          </button>
        </>}
    </Karte>
  );
}

/**
 * Impressum bzw. Datenschutz ohne Anmeldung: als breite Karte wie die Anmeldeseite, ohne App-Rahmen und Navigation.
 * @param {{ titel: string, seite: 'impressum' | 'datenschutz' }} props
 */
export function RechtlichesOffen({ titel, seite }) {
  return (
    <Karte breit>
      <h1>{titel}</h1>
      {seite === 'impressum' ? <Impressum /> : <Datenschutz />}
      <a class="knopf sekundaer breit" href={adresse('anmelden')}>{Texte.rechtliches.zurAnmeldung}</a>
    </Karte>
  );
}
