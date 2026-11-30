/*
 * Zustand der Oberfläche: aktuelle Route (aus location.hash), Anmeldung (Zugang, Person) und Vereinsdaten.
 */
import { zaehleOffene } from '../daten/aufnahme.js';
import { verwaltet } from '../daten/rolle.js';
import { signal } from '@preact/signals';
import { personAus } from '../daten/anmeldung.js';
import { ladeRolle } from '../daten/rolle.js';
import { datumIso } from '../zeit.js';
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

/** Zugang: wird geprüft, abgemeldet, angemeldet oder ohne Datenbank (lokale Vorschau) */
export const zugang = signal(/** @type {import('../zugang.js').Zugang} */ ('laedt'));

/** Angemeldete Person (null = niemand) */
export const person = signal(/** @type {import('../daten/anmeldung.js').Person | null} */ (null));

/** Rolle der angemeldeten Person (null = wird geladen bzw. niemand angemeldet) */
export const rolle = signal(/** @type {import('../daten/rolle.js').Rolle | null} */ (null));

/** Anzahl der Aufnahmeanträge mit offenem Schritt (Zahl an „Mitglieder“, M3) */
export const offeneAntraege = signal(0);

/** Zahl offener Anträge neu laden (nach der Anmeldung und nach jedem Schritt der Aufnahme) */
export async function offeneLaden() {
  const client = supabase();
  offeneAntraege.value = client && rolle.value && verwaltet(rolle.value) ? await zaehleOffene(client) : 0;
}

/**
 * Sitzung übernehmen (beim Start, nach dem Anmeldelink, beim Abmelden, aus anderen Tabs).
 * @param {{ user?: { id?: string, email?: string | null } } | null} sitzung
 */
function sitzungUebernehmen(sitzung) {
  const vorher = person.value?.id;
  person.value = personAus(sitzung);
  zugang.value = person.value ? 'angemeldet' : 'abgemeldet';
  if (!person.value) { rolle.value = null; offeneAntraege.value = 0; return; }
  if (person.value.id === vorher && rolle.value) return;
  rolle.value = null;
  const id = person.value.id;
  const client = supabase();
  // Nicht im Callback von onAuthStateChange warten (supabase-js), daher entkoppelt
  if (client) setTimeout(async () => {
    const r = await ladeRolle(client, id, datumIso(new Date()));
    if (person.value?.id === id) { rolle.value = r; offeneLaden(); }
  }, 0);
}

/** Anmeldung beim Start prüfen und Änderungen verfolgen */
export async function anmeldungStarten() {
  const client = supabase();
  if (!client) { zugang.value = 'ohne-datenbank'; return; }
  client.auth.onAuthStateChange((_ereignis, sitzung) => sitzungUebernehmen(sitzung));
  const { data } = await client.auth.getSession();
  sitzungUebernehmen(data.session);
}

/** Abmelden und zur Anmeldeseite */
export async function abmelden() {
  // Nur auf diesem Gerät abmelden (andere Geräte bleiben angemeldet)
  await supabase()?.auth.signOut({ scope: 'local' });
  person.value = null;
  rolle.value = null;
  zugang.value = supabase() ? 'abgemeldet' : 'ohne-datenbank';
  gehe('#/anmelden');
}
