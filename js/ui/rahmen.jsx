/*
 * App-Rahmen nach Mockup G2: Kopfzeile, Navigation links (Desktop), Navigation unten mit Blatt „Mehr“ (mobil).
 */
import { useRef } from 'preact/hooks';
import { gruppen, mobileBereiche } from '../bereiche.js';
import { adresse } from '../route.js';
import { Texte } from '../texte.js';
import { kuerzel } from '../daten/anmeldung.js';
import { buildInfo, versionText } from '../version.js';
import { abmelden, person, zugang } from './core.js';
import { Bildmarke, Icon } from './icons.jsx';

/** @param {{ kurz?: boolean }} props */
export function Logo({ kurz = false }) {
  return (
    <a class="logo" href={adresse('uebersicht')}>
      <Bildmarke />
      <span class="name">{kurz ? Texte.vereinMobil : Texte.vereinKurz}<small>{Texte.app}</small></span>
    </a>
  );
}

function Kopf() {
  return (
    <header class="kopf">
      <span class="nur-breit"><Logo /></span>
      <span class="nur-schmal"><Logo kurz /></span>
      <Person />
    </header>
  );
}

/** Angemeldete Person (Amt folgt mit G5) mit „Abmelden“; mobil nur das Kürzel (Abmelden unter „Mehr“). */
function Person() {
  const p = person.value;
  if (!p) return zugang.value === 'ohne-datenbank' ? <span class="kopf-hinweis">{Texte.vorschauKopf}</span> : null;
  return (
    <div class="person">
      <span class="nur-breit person-name"><small>{Texte.angemeldetAls}</small><b>{p.email}</b></span>
      <button type="button" class="abmelden nur-breit" onClick={abmelden}><Icon name="abmelden" />{Texte.abmelden}</button>
      <span class="person-kurz nur-schmal" title={p.email} aria-label={`${Texte.angemeldetAls} ${p.email}`}>{kuerzel(p.email)}</span>
    </div>
  );
}

/** @param {{ aktiv: string }} props */
function NaviLinks({ aktiv }) {
  return (
    <nav class="navi" aria-label={Texte.navigation}>
      {gruppen().map(g => (
        <div class={g.gruppe === 'unten' ? 'navi-gruppe unten' : 'navi-gruppe'} key={g.gruppe}>
          {g.gruppe && g.gruppe !== 'unten' && <span class="gruppe">{g.gruppe}</span>}
          {g.bereiche.map(b => (
            <a key={b.id} href={adresse(b.id)} aria-current={b.id === aktiv ? 'page' : undefined}>
              <Icon name={b.icon} />{b.titel}
            </a>
          ))}
        </div>
      ))}
      <small class="navi-version">{Texte.version} {versionText(buildInfo())}</small>
    </nav>
  );
}

/** @param {{ aktiv: string }} props */
function NaviUnten({ aktiv }) {
  const blatt = useRef(/** @type {HTMLDialogElement | null} */ (null));
  const imMehr = mobileBereiche(false).some(b => b.id === aktiv);
  return (
    <>
      <nav class="unten-navi" aria-label={Texte.navigation}>
        {mobileBereiche(true).map(b => (
          <a key={b.id} href={adresse(b.id)} aria-current={b.id === aktiv ? 'page' : undefined}>
            <Icon name={b.icon} />{b.kurz ?? b.titel}
          </a>
        ))}
        <button type="button" aria-haspopup="dialog" aria-current={imMehr ? 'page' : undefined}
          onClick={() => blatt.current?.showModal()}>
          <Icon name="mehr" />{Texte.mehr}
        </button>
      </nav>
      <dialog class="blatt" ref={blatt} aria-label={Texte.weitereBereiche}
        onClick={e => { if (e.target === blatt.current) blatt.current?.close(); }}>
        <div class="blatt-kopf">
          <h2>{Texte.weitereBereiche}</h2>
          <button type="button" class="symbol-knopf" aria-label={Texte.schliessen} onClick={() => blatt.current?.close()}>
            <Icon name="schliessen" />
          </button>
        </div>
        {mobileBereiche(false).map(b => (
          <a key={b.id} href={adresse(b.id)} aria-current={b.id === aktiv ? 'page' : undefined}
            onClick={() => blatt.current?.close()}>
            <Icon name={b.icon} />{b.titel}
          </a>
        ))}
        {person.value && (
          <button type="button" class="blatt-eintrag" onClick={() => { blatt.current?.close(); abmelden(); }}>
            <Icon name="abmelden" />{Texte.abmelden}<small>{person.value.email}</small>
          </button>
        )}
        <div class="blatt-ende">
          <a href={adresse('impressum')} onClick={() => blatt.current?.close()}>{Texte.impressum}</a>
          <a href={adresse('datenschutz')} onClick={() => blatt.current?.close()}>{Texte.datenschutz}</a>
          <span>{Texte.version} {versionText(buildInfo())}</span>
        </div>
      </dialog>
    </>
  );
}

/**
 * Rahmen um alle Seiten nach der Anmeldung.
 * @param {{ aktiv: string, children: preact.ComponentChildren }} props
 */
export function Rahmen({ aktiv, children }) {
  return (
    <div class="rahmen">
      <a class="zum-inhalt" href="#inhalt" onClick={e => { e.preventDefault(); document.getElementById('inhalt')?.focus(); }}>{Texte.zumInhalt}</a>
      <Kopf />
      <NaviLinks aktiv={aktiv} />
      <main class="inhalt" id="inhalt" tabIndex={-1}>{children}</main>
      <NaviUnten aktiv={aktiv} />
    </div>
  );
}
