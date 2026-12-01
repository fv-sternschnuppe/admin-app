/*
 * Edge Function `beitreten` (ADR 0012): öffentliches Formular „Mitglied werden“ (Mockup M6). Ohne Anmeldung; schreibt
 * nur über public.beitritt_anlegen (service_role) – feste Werte, Begrenzung und Dubletten in der Datenbank. Der Ablauf
 * steht getestet in regeln.js; hier nur Anfrage und Netzwerk. Antworten ohne interne Details; ins Log nur ein fester
 * Fehlercode (keine Eingaben, keine Adresse, kein Hash, keine Meldung der Datenbank).
 */
import { ablauf, absenderAdresse, absenderHash, antwort, cors, heuteBerlin, istJson, MAX_LAENGE, ursprungsliste } from './regeln.js';

const BASIS = Deno.env.get('SUPABASE_URL') ?? '';
const DIENST = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const SALZ = Deno.env.get('BEITRITT_SALZ') ?? '';
const ERLAUBT = ursprungsliste(Deno.env.get('ERLAUBTE_URSPRUENGE'));
/** Stelle der echten Adresse in X-Forwarded-For von rechts (0 = erster Eintrag), siehe docs/dev/SUPABASE.md */
const STELLE = Number(Deno.env.get('ABSENDER_STELLE') ?? '0') || 0;

/** @param {Record<string, string>} kopf @param {{ status: number, inhalt: object }} a */
const senden = (kopf, a) => new Response(JSON.stringify(a.inhalt), { status: a.status, headers: { ...kopf, 'Content-Type': 'application/json' } });

/**
 * public.beitritt_anlegen aufrufen.
 * @param {string} absender
 * @param {object | null} eingabe
 * @returns {Promise<string>}
 */
async function anlegen(absender, eingabe) {
  const r = await fetch(`${BASIS}/rest/v1/rpc/beitritt_anlegen`, {
    method: 'POST',
    headers: { apikey: DIENST, Authorization: `Bearer ${DIENST}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ absender, eingabe }),
  });
  if (r.status !== 200) throw new Error(`rpc-${r.status}`);
  return await r.json();
}

/**
 * Inhalt lesen, höchstens MAX_LAENGE Bytes (auch ohne Content-Length).
 * @param {Request} anfrage
 * @returns {Promise<string | null>} null, wenn zu groß
 */
async function lesen(anfrage) {
  if (!anfrage.body) return '';
  const leser = anfrage.body.getReader();
  /** @type {Uint8Array[]} */
  const teile = [];
  let summe = 0;
  for (;;) {
    const { done, value } = await leser.read();
    if (done) break;
    summe += value.length;
    if (summe > MAX_LAENGE) { await leser.cancel(); return null; }
    teile.push(value);
  }
  const alles = new Uint8Array(summe);
  let pos = 0;
  for (const t of teile) { alles.set(t, pos); pos += t.length; }
  return new TextDecoder().decode(alles);
}

Deno.serve(async anfrage => {
  const kopf = cors(anfrage.headers.get('Origin'), ERLAUBT);
  if (anfrage.method === 'OPTIONS') return new Response(null, { status: 204, headers: kopf });
  if (anfrage.method !== 'POST') return senden(kopf, antwort('nicht-erlaubt'));
  if (!istJson(anfrage.headers.get('Content-Type'))) return senden(kopf, antwort('falscher-typ'));
  // Größe vor dem Lesen prüfen (Content-Length); ohne Angabe (chunked) höchstens MAX_LAENGE Bytes lesen
  const laenge = Number(anfrage.headers.get('Content-Length') ?? '0');
  if (!Number.isFinite(laenge) || laenge > MAX_LAENGE) return senden(kopf, antwort('zu-gross'));

  try {
    if (!SALZ) throw new Error('kein-salz');
    const jetzt = new Date();
    const absender = await absenderHash(absenderAdresse(anfrage.headers.get('X-Forwarded-For'), STELLE), heuteBerlin(jetzt), SALZ);
    const text = await lesen(anfrage);
    if (text === null) return senden(kopf, antwort('zu-gross'));
    return senden(kopf, await ablauf({ anlegen: eingabe => anlegen(absender, eingabe) }, text));
  } catch (f) {
    console.error('beitreten fehlgeschlagen:', f instanceof Error && /^(rpc-\d+|kein-salz|unerwartetes Ergebnis)$/.test(f.message) ? f.message : 'unbekannt');
    return senden(kopf, antwort('fehler'));
  }
});
