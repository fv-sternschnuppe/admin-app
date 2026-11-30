/*
 * Edge Function `einladen` (ADR 0010): Vorsitz, stellv. Vorsitz oder Administrator laden ein Vorstandsmitglied ein.
 * Legt das Konto an (deutsche Vorlage „Invite user“), verknüpft es mit dem Mitglied (profile) und protokolliert die
 * Einladung (einladungen). Antworten enthalten keine internen Details; Details nur im Funktions-Log.
 * Ohne Bibliotheken: direkte Aufrufe der Supabase-Schnittstellen (Auth, PostgREST) – keine Abhängigkeit zur Laufzeit.
 */
import { cors, entscheide, eingabe, heuteBerlin, STATUS, ursprungsliste } from './regeln.js';

const BASIS = Deno.env.get('SUPABASE_URL') ?? '';
const ANON = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
const DIENST = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const ERLAUBT = ursprungsliste(Deno.env.get('ERLAUBTE_URSPRUENGE'));

/**
 * Aufruf einer Supabase-Schnittstelle; wirft bei Fehlern (Details nur ins Log).
 * @param {string} pfad z. B. '/rest/v1/profile?…'
 * @param {{ schluessel: string, token?: string, methode?: string, inhalt?: object, kopf?: Record<string, string> }} o
 * @returns {Promise<{ status: number, daten: any, kopf: Headers }>}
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
  try { daten = text ? JSON.parse(text) : null; } catch { daten = text; }
  return { status: r.status, daten, kopf: r.headers };
}

/** @param {{ status: number, daten: any }} r @param {string} was */
function pruefe(r, was) {
  if (r.status >= 300) throw new Error(`${was}: HTTP ${r.status} ${JSON.stringify(r.daten)?.slice(0, 200)}`);
  return r.daten;
}

/** @param {Record<string, string>} kopf @param {number} status @param {object} inhalt */
function antwort(kopf, status, inhalt) {
  return new Response(JSON.stringify(inhalt), { status, headers: { ...kopf, 'Content-Type': 'application/json' } });
}

/** @param {Record<string, string>} kopf @param {keyof typeof STATUS} fehler */
const fehler = (kopf, fehler) => antwort(kopf, STATUS[fehler], { fehler });

/** @param {string} pfad */
const lies = async pfad => pruefe(await api(pfad, { schluessel: DIENST }), pfad.split('?')[0]);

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

    const e = eingabe(await anfrage.text());
    if ('fehler' in e) return fehler(kopf, e.fehler);
    const id = encodeURIComponent(e.mitgliedId);

    const jetzt = new Date();
    const vorEinerStunde = encodeURIComponent(new Date(jetzt.getTime() - 3600_000).toISOString());
    const [mitglieder, aemter, profile, zaehler, letzte] = await Promise.all([
      lies(`/rest/v1/mitglieder?select=email,ausgetreten_am&id=eq.${id}`),
      lies(`/rest/v1/aemter?select=von,bis&mitglied_id=eq.${id}`),
      lies(`/rest/v1/profile?select=user_id,konto_aktiv_seit&mitglied_id=eq.${id}`),
      lies(`/rest/v1/einladungen?select=id&eingeladen_von=eq.${encodeURIComponent(ich.daten.id)}&eingeladen_am=gte.${vorEinerStunde}`),
      lies(`/rest/v1/einladungen?select=eingeladen_am&mitglied_id=eq.${id}&order=eingeladen_am.desc&limit=1`),
    ]);
    const mitglied = mitglieder[0] ?? null;
    const profil = profile[0] ?? null;
    const plan = entscheide({
      mitglied, aemter, profil, einladungenLetzteStunde: zaehler.length,
      letzteEinladungMitglied: letzte[0]?.eingeladen_am ?? null, jetzt, heute: heuteBerlin(jetzt),
    });
    if ('fehler' in plan) return fehler(kopf, plan.fehler);

    let ergebnis = 'eingeladen';
    if (plan.aktion === 'erneut') {
      // An die Adresse des bestehenden Kontos, nie an eine geänderte Adresse des Mitglieds
      const konto = pruefe(await api(`/auth/v1/admin/users/${encodeURIComponent(profil.user_id)}`, { schluessel: DIENST }), 'Konto');
      if (!konto?.email) throw new Error('Konto ohne E-Mail');
      pruefe(await api('/auth/v1/invite', { schluessel: DIENST, methode: 'POST', inhalt: { email: konto.email } }), 'erneut einladen');
    } else {
      const einladung = await api('/auth/v1/invite', { schluessel: DIENST, methode: 'POST', inhalt: { email: mitglied.email } });
      let userId = einladung.daten?.id;
      if (einladung.status >= 300) {
        // Konto mit dieser Adresse gibt es schon (z. B. früher im Dashboard eingeladen): verknüpfen, wenn noch frei
        if (einladung.daten?.error_code !== 'email_exists') pruefe(einladung, 'einladen');
        const liste = pruefe(await api('/auth/v1/admin/users?page=1&per_page=1000', { schluessel: DIENST }), 'Konten');
        const vorhanden = (liste.users ?? []).find(u => u.email?.toLowerCase() === mitglied.email.toLowerCase());
        if (!vorhanden) pruefe(einladung, 'einladen');
        const belegt = await lies(`/rest/v1/profile?select=mitglied_id&user_id=eq.${encodeURIComponent(vorhanden.id)}`);
        if (belegt.length) return fehler(kopf, 'hat-konto');
        userId = vorhanden.id;
        ergebnis = 'verknuepft';
      }
      pruefe(await api('/rest/v1/profile', { schluessel: DIENST, methode: 'POST', inhalt: { user_id: userId, mitglied_id: e.mitgliedId }, kopf: { Prefer: 'return=minimal' } }), 'verknüpfen');
    }

    pruefe(await api('/rest/v1/einladungen', { schluessel: DIENST, methode: 'POST', inhalt: { mitglied_id: e.mitgliedId, eingeladen_von: ich.daten.id }, kopf: { Prefer: 'return=minimal' } }), 'protokollieren');
    return antwort(kopf, 200, { ergebnis });
  } catch (f) {
    console.error('einladen fehlgeschlagen', f instanceof Error ? f.message : f);
    return fehler(kopf, 'fehler');
  }
});
