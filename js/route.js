/*
 * Hash-Routing (GitHub Pages kennt keine Umleitungen): #/<bereich>, #/anmelden, #/anmelden/gesendet,
 * #/impressum, #/datenschutz. Ohne DOM, getestet.
 */
import { bereich, START } from './bereiche.js';

/**
 * @typedef {{ seite: 'bereich', id: string }
 *   | { seite: 'anmelden' } | { seite: 'gesendet' } | { seite: 'impressum' } | { seite: 'datenschutz' }
 *   | { seite: 'unbekannt', pfad: string }} Route
 */

/** Seiten außerhalb der Bereiche */
const SEITEN = /** @type {const} */ ({
  'anmelden': 'anmelden',
  'anmelden/gesendet': 'gesendet',
  'impressum': 'impressum',
  'datenschutz': 'datenschutz',
});

/**
 * Route aus dem Hash der Adresse (`location.hash`).
 * Leer, `#` und `#/` führen zur Übersicht; ein abschließender Schrägstrich wird ignoriert.
 * @param {string} hash
 * @returns {Route}
 */
export function routeAus(hash) {
  const pfad = hash.replace(/^#\/?/, '').replace(/\/+$/, '');
  if (pfad === '') return { seite: 'bereich', id: START };
  if (Object.hasOwn(SEITEN, pfad)) return { seite: SEITEN[/** @type {keyof typeof SEITEN} */ (pfad)] };
  if (bereich(pfad)) return { seite: 'bereich', id: pfad };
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
