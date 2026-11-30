/*
 * Edge Function `einladen` (ADR 0010): Vorsitz, stellv. Vorsitz oder Administrator laden ein Vorstandsmitglied ein.
 * Legt das Konto an (deutsche Vorlage „Invite user“), verknüpft es mit dem Mitglied (profile) und protokolliert die
 * Einladung (einladungen). Der Ablauf steht getestet in regeln.js; hier nur Anfrage, Berechtigung und Netzwerk.
 * Antworten enthalten keine internen Details; ins Log nur Status und Fehlercode.
 * Ohne Bibliotheken: direkte Aufrufe der Supabase-Schnittstellen (Auth, PostgREST) – keine Abhängigkeit zur Laufzeit.
 */
import { ablauf, cors, eingabe, MAX_LAENGE, STATUS, ursprungsliste } from './regeln.js';

const BASIS = Deno.env.get('SUPABASE_URL') ?? '';
const ANON = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
const DIENST = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const ERLAUBT = ursprungsliste(Deno.env.get('ERLAUBTE_URSPRUENGE'));

/**
 * Aufruf einer Supabase-Schnittstelle.
 * @param {string} pfad z. B. '/rest/v1/profile?…'
 * @param {{ schluessel: string, token?: string, methode?: string, inhalt?: object, kopf?: Record<string, string> }} o
 * @returns {Promise<{ status: number, daten: any }>}
 */
async function api(pfad, o) {
  const r = await fetch(BASIS + pfad, {
    method: o.methode ?? 'GET',
    headers: {
      apikey: o.schluessel,
      Authorization: `Bearer ${o.token ?? o.schluessel}`,
      'Content-Type': 'application/json',
      ...o.kopf,
    },
    body: o.inhalt ? JSON.stringify(o.inhalt) : undefined,
  });
  const text = await r.text();
  let daten;
  try { daten = text ? JSON.parse(text) : null; } catch { daten = null; }
  return { status: r.status, daten };
}

/** @param {Record<string, string>} kopf @param {number} status @param {object} inhalt */
function antwort(kopf, status, inhalt) {
  return new Response(JSON.stringify(inhalt), { status, headers: { ...kopf, 'Content-Type': 'application/json' } });
}

/** @param {Record<string, string>} kopf @param {keyof typeof STATUS} fehler */
const fehler = (kopf, fehler) => antwort(kopf, STATUS[fehler], { fehler });

/**
 * Dienste für den Ablauf: lesen mit dem Token der aufrufenden Person (RLS), schreiben mit service_role.
 * @param {string} token
 * @returns {import('./regeln.js').Dienste}
 */
function dienste(token) {
  return {
    async lies(pfad) {
      const r = await api(pfad, { schluessel: ANON, token });
      if (r.status !== 200 || !Array.isArray(r.daten)) throw new Error(`lesen ${pfad.split('?')[0]}: HTTP ${r.status}`);
      return r.daten;
    },
    async konto(userId) {
      const r = await api(`/auth/v1/admin/users/${encodeURIComponent(userId)}`, { schluessel: DIENST });
      if (r.status !== 200) throw new Error(`Konto: HTTP ${r.status}`);
      return r.daten;
    },
    einladen: email => api('/auth/v1/invite', { schluessel: DIENST, methode: 'POST', inhalt: { email } }),
    anlegen: (tabelle, zeile) => api(`/rest/v1/${tabelle}`, {
      schluessel: DIENST, methode: 'POST', inhalt: zeile, kopf: { Prefer: 'return=representation' },
    }),
    async loeschen(pfad) {
      const r = await api(pfad, { schluessel: DIENST, methode: 'DELETE' });
      if (r.status >= 300) console.error('einladen: Protokoll nicht entfernt', r.status);
    },
  };
}

Deno.serve(async anfrage => {
  const kopf = cors(anfrage.headers.get('Origin'), ERLAUBT);
  if (anfrage.method === 'OPTIONS') return new Response(null, { status: 204, headers: kopf });
  if (anfrage.method !== 'POST') return fehler(kopf, 'ungueltig');

  try {
    const autorisierung = anfrage.headers.get('Authorization') ?? '';
    if (!autorisierung.startsWith('Bearer ')) return fehler(kopf, 'nicht-angemeldet');
    const token = autorisierung.slice(7);
    const ich = await api('/auth/v1/user', { schluessel: ANON, token });
    if (ich.status !== 200 || !ich.daten?.id) return fehler(kopf, 'nicht-angemeldet');
    const recht = await api('/rest/v1/rpc/darf_einladen', { schluessel: ANON, token, methode: 'POST', inhalt: {} });
    if (recht.status !== 200 || recht.daten !== true) return fehler(kopf, 'nicht-berechtigt');

    // Größe vor dem Lesen prüfen (Content-Length), danach noch einmal am gelesenen Inhalt
    const laenge = Number(anfrage.headers.get('Content-Length') ?? '0');
    if (!Number.isFinite(laenge) || laenge > MAX_LAENGE) return fehler(kopf, 'ungueltig');
    const e = eingabe(await anfrage.text());
    if ('fehler' in e) return fehler(kopf, e.fehler);

    const ergebnis = await ablauf(dienste(token), e, ich.daten.id, new Date());
    if ('fehler' in ergebnis) return fehler(kopf, ergebnis.fehler);
    return antwort(kopf, 200, ergebnis);
  } catch (f) {
    console.error('einladen fehlgeschlagen:', f instanceof Error ? f.message : 'unbekannt');
    return fehler(kopf, 'fehler');
  }
});
