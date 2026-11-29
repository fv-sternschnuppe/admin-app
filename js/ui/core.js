/*
 * Zustand der Oberfläche: aktuelle Route (aus location.hash) und die zuletzt eingegebene Anmeldeadresse.
 */
import { signal } from '@preact/signals';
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
