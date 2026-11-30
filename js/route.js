/*
 * Hash-Routing (GitHub Pages kennt keine Umleitungen): #/<bereich>, #/anmelden, #/anmelden/gesendet,
 * #/impressum, #/datenschutz. Dazu die Rückkehr aus dem Anmeldelink: Supabase hängt
 * #access_token=… bzw. #error=… an (wird von supabase-js ausgewertet). Ohne DOM, getestet.
 */
import { bereich, START } from './bereiche.js';

/**
 * @typedef {{ seite: 'bereich', id: string }
 *   | { seite: 'anmelden' } | { seite: 'gesendet' } | { seite: 'impressum' } | { seite: 'datenschutz' }
 *   | { seite: 'rueckkehr' } | { seite: 'anmelden', linkFehler: 'abgelaufen' | 'sonstiges' }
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
  const parameter = new URLSearchParams(hash.replace(/^#/, ''));
  if (parameter.has('access_token')) return { seite: 'rueckkehr' };
  if (parameter.has('error')) {
    const code = parameter.get('error_code') ?? '';
    return { seite: 'anmelden', linkFehler: code === 'otp_expired' ? 'abgelaufen' : 'sonstiges' };
  }
  const pfad = hash.replace(/^#\/?/, '').replace(/\/+$/, '');
  if (pfad === '') return { seite: 'bereich', id: START };
  if (Object.hasOwn(SEITEN, pfad)) return /** @type {Route} */ ({ seite: SEITEN[/** @type {keyof typeof SEITEN} */ (pfad)] });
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
