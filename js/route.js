/*
 * Hash-Routing (GitHub Pages kennt keine Umleitungen): #/<bereich>, #/anmelden, #/anmelden/gesendet,
 * #/mitglieder/neu, #/mitglieder/<id>, #/mitglieder/<id>/bearbeiten,
 * #/impressum, #/datenschutz, #/beitreten[/gesendet|/datenschutz] (öffentlich, M6b) und der Anmeldelink aus der Mail: #/anmelden/link?token_hash=…&type=email|invite
 * (js/daten/anmeldung.js). Ohne DOM, getestet.
 */
import { bereich, START } from './bereiche.js';

/**
 * @typedef {{ seite: 'bereich', id: string, unter?: string }
 *   | { seite: 'anmelden' } | { seite: 'gesendet' } | { seite: 'impressum' } | { seite: 'datenschutz' }
 *   | { seite: 'beitreten' } | { seite: 'beitreten-gesendet' } | { seite: 'beitreten-datenschutz' }
 *   | { seite: 'link', tokenHash: string, art: import('./daten/anmeldung.js').LinkArt }
 *   | { seite: 'unbekannt', pfad: string }} Route
 */

/** Bereiche mit Unterseiten (z. B. Detail eines Mitglieds) */
const MIT_UNTERSEITEN = new Set(['mitglieder', 'beitraege', 'kasse', 'spenden', 'foerderung', 'einstellungen']);

/** Seiten außerhalb der Bereiche */
const SEITEN = /** @type {const} */ ({
  'anmelden': 'anmelden',
  'anmelden/gesendet': 'gesendet',
  'impressum': 'impressum',
  'datenschutz': 'datenschutz',
  'beitreten': 'beitreten',
  'beitreten/gesendet': 'beitreten-gesendet',
  'beitreten/datenschutz': 'beitreten-datenschutz',
});

/**
 * Route aus dem Hash der Adresse (`location.hash`).
 * Leer, `#` und `#/` führen zur Übersicht; ein abschließender Schrägstrich wird ignoriert.
 * @param {string} hash
 * @returns {Route}
 */
export function routeAus(hash) {
  const [vorne, abfrage = ''] = hash.split('?');
  const pfad = vorne.replace(/^#\/?/, '').replace(/\/+$/, '');
  if (pfad === 'anmelden/link') {
    const p = new URLSearchParams(abfrage);
    const art = p.get('type') === 'invite' ? 'invite' : 'email';
    return { seite: 'link', tokenHash: p.get('token_hash') ?? '', art };
  }
  if (pfad === '') return { seite: 'bereich', id: START };
  if (Object.hasOwn(SEITEN, pfad)) return /** @type {Route} */ ({ seite: SEITEN[/** @type {keyof typeof SEITEN} */ (pfad)] });
  if (bereich(pfad)) return { seite: 'bereich', id: pfad };
  const [kopf, ...rest] = pfad.split('/');
  if (MIT_UNTERSEITEN.has(kopf) && rest.every(Boolean)) return { seite: 'bereich', id: kopf, unter: rest.join('/') };
  return { seite: 'unbekannt', pfad };
}

/**
 * Adresse (Hash) zu einem Bereich oder einer Seite.
 * @param {string} ziel Bereichs-ID oder Seitenpfad wie 'anmelden/gesendet'
 * @returns {string}
 */
export function adresse(ziel) {
  return ziel === START ? '#/' : `#/${ziel}`;
}
