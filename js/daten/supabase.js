/*
 * Verbindung zu Supabase (ADR 0002). URL und anon-Key kommen beim Build aus VITE_SUPABASE_URL und
 * VITE_SUPABASE_ANON_KEY (öffentlich vorgesehen; der Schutz liegt in RLS). Fehlen sie, läuft die App
 * ohne Datenbank („nicht eingerichtet“).
 */
import { createClient } from '@supabase/supabase-js';

/**
 * @typedef {{ url: string, schluessel: string }} Konfiguration
 */

/**
 * Konfiguration aus den Umgebungsvariablen des Builds prüfen.
 * @param {{ VITE_SUPABASE_URL?: string, VITE_SUPABASE_ANON_KEY?: string }} env
 * @returns {Konfiguration | null} null, wenn nicht (vollständig) eingerichtet oder die URL ungültig ist
 */
export function konfiguration(env) {
  const url = (env.VITE_SUPABASE_URL ?? '').trim();
  const schluessel = (env.VITE_SUPABASE_ANON_KEY ?? '').trim();
  if (!url || !schluessel) return null;
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:' && !['127.0.0.1', 'localhost'].includes(u.hostname)) return null;
    return { url: u.origin, schluessel };
  } catch {
    return null;
  }
}

/** @type {import('@supabase/supabase-js').SupabaseClient | null | undefined} */
let client;

/**
 * Supabase-Client der App (einmal erzeugt) oder null, wenn nicht eingerichtet.
 * @returns {import('@supabase/supabase-js').SupabaseClient | null}
 */
export function supabase() {
  if (client === undefined) {
    const k = konfiguration(import.meta.env);
    // Keine Tokens aus der URL übernehmen: Anmeldelinks werden ausdrücklich mit verifyOtp eingelöst (anmeldung.js)
    client = k ? createClient(k.url, k.schluessel, { auth: { detectSessionInUrl: false } }) : null;
  }
  return client;
}
