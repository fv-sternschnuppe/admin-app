/*
 * App-Rahmen nach Mockup G2: Kopfzeile, Navigation links (Desktop), Navigation unten mit Blatt „Mehr“ (mobil).
 */
import { useRef } from 'preact/hooks';
import { gruppen, mobileBereiche } from '../bereiche.js';
import { adresse } from '../route.js';
import { Texte } from '../texte.js';
import { kuerzel } from '../daten/anmeldung.js';
import { buildInfo, versionText } from '../version.js';
import { AMT_NAMEN } from '../regeln/aemter.js';
import { verwaltet } from '../daten/rolle.js';
import { abmelden, offeneAntraege, person, rolle, zugang } from './core.js';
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

/** @param {{ mitNavi: boolean }} props */
function Kopf({ mitNavi }) {
  return (
    <header class="kopf">
      <span class="nur-breit"><Logo /></span>
      <span class="nur-schmal"><Logo kurz /></span>
      <Person mitNavi={mitNavi} />
    </header>
  );
}

/**
 * Name und zweite Zeile (Amt · Vorstand, Administrator, Mitglied …) der angemeldeten Person.
 * @param {import('../daten/anmeldung.js').Person} p
 * @param {import('../daten/rolle.js').Rolle | null} r
 * @returns {{ name: string, zeile: string }}
 */
export function personAnzeige(p, r) {
  if (!r) return { name: p.email, zeile: Texte.rolle.laedt };
  if (r.art === 'vorstand') return { name: r.name || p.email, zeile: `${AMT_NAMEN[r.amt]} · ${Texte.rolle.vorstand}` };
  if (r.art === 'admin') return { name: r.name || p.email, zeile: Texte.rolle.admin };
  if (r.art === 'mitglied') return { name: r.name || p.email, zeile: Texte.rolle.mitglied };
  return { name: p.email, zeile: r.art === 'ohne-mitglied' ? Texte.rolle.ohneMitglied : '' };
}

/**
 * Angemeldete Person mit Amt und „Abmelden“ (Mockup G2); mobil nur das Kürzel, „Abmelden“ unter „Mehr“
 * – ohne Navigation (keine Verwaltung) bleibt „Abmelden“ auch mobil in der Kopfzeile.
 * @param {{ mitNavi: boolean }} props
 */
function Person({ mitNavi }) {
  const p = person.value;
  if (!p) return zugang.value === 'ohne-datenbank' ? <span class="kopf-hinweis">{Texte.vorschauKopf}</span> : null;
  const { name, zeile } = personAnzeige(p, rolle.value);
  return (
    <div class="person">
      <span class="nur-breit person-name"><b>{name}</b><small>{zeile}</small></span>
      <button type="button" class={mitNavi ? 'abmelden nur-breit' : 'abmelden'} onClick={abmelden}><Icon name="abmelden" />{Texte.abmelden}</button>
      {mitNavi && <span class="person-kurz nur-schmal" title={`${name} – ${zeile}`} aria-label={`${Texte.angemeldetAls} ${name}`}>{kuerzel(name)}</span>}
    </div>
  );
}

/**
 * Zahl offener Aufgaben an einem Bereich (Mockup G2/M3): bisher nur Aufnahmeanträge an „Mitglieder“.
 * @param {{ id: string }} props
 */
function Zahl({ id }) {
  const n = id === 'mitglieder' ? offeneAntraege.value : 0;
  return n > 0 ? <span class="zahl" aria-label={Texte.aufnahme.offen(n)}>{n}</span> : null;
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
              <Icon name={b.icon} />{b.titel}<Zahl id={b.id} />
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
            <Icon name={b.icon} />{b.kurz ?? b.titel}<Zahl id={b.id} />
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
  // Navigation nur für Vorstand und Administrator (bzw. Vorschau ohne Datenbank) – reine Anzeige, Daten schützt RLS
  const r = rolle.value;
  const mitNavi = zugang.value === 'ohne-datenbank' || (r !== null && verwaltet(r)) || r === null;
  return (
    <div class={mitNavi ? 'rahmen' : 'rahmen ohne-navi'}>
      <a class="zum-inhalt" href="#inhalt" onClick={e => { e.preventDefault(); document.getElementById('inhalt')?.focus(); }}>{Texte.zumInhalt}</a>
      <Kopf mitNavi={mitNavi} />
      {mitNavi && <NaviLinks aktiv={aktiv} />}
      <main class="inhalt" id="inhalt" tabIndex={-1}>{children}</main>
      {mitNavi && <NaviUnten aktiv={aktiv} />}
    </div>
  );
}
