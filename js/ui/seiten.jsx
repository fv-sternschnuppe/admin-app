/*
 * Seiten innerhalb des Rahmens: Übersicht, Platzhalter je Bereich (bis zum Roadmap-Schritt), Satzung, Rechtliches.
 */
import { bereich } from '../bereiche.js';
import { adresse } from '../route.js';
import { Texte } from '../texte.js';
import { begruessung, datumLang, geschaeftsjahr } from '../zeit.js';
import { rolle, vereinStatus } from './core.js';
import { Icon } from './icons.jsx';
import { Datenschutz, Impressum } from './rechtliches.jsx';

/** Hinweis je Rolle (Administrator, Mitglied ohne Amt, Konto ohne Mitglied); Vorstand braucht keinen. */
function RollenHinweis() {
  const r = rolle.value;
  if (!r || r.art === 'vorstand') return null;
  const [art, text] =
    r.art === 'admin' ? ['info', Texte.start.hinweisAdmin]
    : r.art === 'mitglied' ? ['info', Texte.start.hinweisMitglied]
    : r.art === 'ohne-mitglied' ? ['warnung', Texte.start.hinweisOhneMitglied]
    : ['fehler', Texte.start.hinweisFehler];
  return <p class={`verbindung ${art}`} role="note" data-testid="rollen-hinweis"><Icon name="info" /><span>{text}</span></p>;
}

export function Uebersicht() {
  const jetzt = new Date();
  const r = rolle.value;
  return (
    <>
      <div class="gruss">
        <h1>{begruessung(jetzt)}{Texte.start.gruss(r && 'vorname' in r ? r.vorname : '')}</h1>
        <p>{datumLang(jetzt)} · {Texte.start.geschaeftsjahr} {geschaeftsjahr(jetzt)}</p>
      </div>
      <RollenHinweis />
      {(!r || r.art === 'vorstand' || r.art === 'admin') && <p class="hinweis-text">{Texte.start.aufbau} <a href={Texte.roadmapUrl}>{Texte.roadmap}</a></p>}
      <Verbindung />
    </>
  );
}

/** Zustand der Datenbank-Verbindung mit Symbol und Text (nie nur Farbe). */
function Verbindung() {
  const s = vereinStatus.value;
  const [art, icon, text] =
    s.zustand === 'verbunden' ? ['ok', 'ok', Texte.start.verbunden(s.verein.name, `${s.verein.strasse}, ${s.verein.plz} ${s.verein.ort}`)]
    : s.zustand === 'fehler' ? ['fehler', 'info', Texte.start.fehler]
    : s.zustand === 'laedt' ? ['info', 'info', Texte.start.laedt]
    : ['info', 'info', Texte.start.nichtEingerichtet];
  return (
    <p class={`verbindung ${art}`} data-testid="verbindung" data-zustand={s.zustand}>
      <Icon name={icon} /><span><b>{Texte.start.datenbank}:</b> {text}</span>
    </p>
  );
}

/**
 * Kopf einer Seite mit Pfad (Gruppe › Bereich) und Überschrift.
 * @param {{ titel: string, gruppe?: string }} props
 */
function Seitentitel({ titel, gruppe }) {
  return (
    <>
      {gruppe && <div class="pfad">{gruppe} › {titel}</div>}
      <div class="seitentitel"><h1>{titel}</h1></div>
    </>
  );
}

/**
 * Platzhalter (Mockup G2, S6) für einen Bereich, der noch nicht umgesetzt ist.
 * @param {{ id: string }} props
 */
export function Platzhalter({ id }) {
  const b = bereich(id);
  if (!b) return null;
  return (
    <>
      <Seitentitel titel={b.titel} gruppe={b.gruppe === 'unten' ? '' : b.gruppe} />
      <div class="leer">
        <Icon name="bau" />
        <h2>{Texte.platzhalter.titel}</h2>
        <p>{Texte.platzhalter.text(b.titel, b.schritt)}</p>
        <a class="knopf sekundaer" href={Texte.roadmapUrl}>{Texte.roadmap}</a>
      </div>
    </>
  );
}

export function Satzung() {
  return (
    <>
      <Seitentitel titel="Satzung" />
      <p>{Texte.satzung.text}</p>
      <p><a class="knopf sekundaer" href={Texte.satzungUrl}><Icon name="satzung" />{Texte.satzung.link}</a></p>
    </>
  );
}

/** @param {{ titel: string, seite: 'impressum' | 'datenschutz' }} props */
export function Rechtliches({ titel, seite }) {
  return (
    <>
      <Seitentitel titel={titel} />
      {seite === 'impressum' ? <Impressum /> : <Datenschutz />}
    </>
  );
}

/** @param {{ pfad: string }} props */
export function Unbekannt({ pfad }) {
  return (
    <>
      <Seitentitel titel={Texte.unbekannt.titel} />
      <p>{Texte.unbekannt.text} <code>{pfad}</code></p>
      <p><a class="knopf sekundaer" href={adresse('uebersicht')}>{Texte.unbekannt.zurueck}</a></p>
    </>
  );
}
