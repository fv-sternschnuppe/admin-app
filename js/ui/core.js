/*
 * Zustand der Oberfläche: aktuelle Route (aus location.hash) und die zuletzt eingegebene Anmeldeadresse.
 */
import { signal } from '@preact/signals';
import { ladeVerein } from '../daten/verein.js';
import { supabase } from '../daten/supabase.js';
import { routeAus } from '../route.js';

/** Aktuelle Route; folgt `hashchange` */
export const route = signal(routeAus(location.hash));

/** Adresse aus dem Anmeldeformular – nur im Speicher, nie in der URL (Datenschutz) */
export const anmeldeAdresse = signal('');

window.addEventListener('hashchange', () => {
  route.value = routeAus(location.hash);
  window.scrollTo(0, 0);
});

/**
 * Zu einer Adresse wechseln.
 * @param {string} hash z. B. '#/anmelden/gesendet'
 */
export function gehe(hash) {
  if (location.hash === hash) route.value = routeAus(hash);
  else location.hash = hash;
}

/** Stammdaten des Vereins aus der Datenbank (Zustand der Verbindung) */
export const vereinStatus = signal(/** @type {import('../daten/verein.js').VereinStatus} */ ({ zustand: 'laedt' }));

/** Verein laden (beim Start der App) */
export async function vereinLaden() {
  vereinStatus.value = await ladeVerein(supabase());
}
