/*
 * Vorstand & Konten (G5c, ADR 0010): aktuelle Besetzung der Ämter, Konto-Status, Einladen über die Edge Function.
 * Was jemand sieht, entscheidet RLS: Konto-Status und Einladungen nur für Vorsitz, stellv. Vorsitz, Administrator.
 */
import { namen } from './rolle.js';

/** Reihenfolge der Ämter (Satzung § 7 Abs. 1 a–d) */
export const AMT_REIHENFOLGE = /** @type {const} */ (['vorsitz', 'stv_vorsitz', 'kassenwart', 'schriftwart']);

/**
 * @typedef {{ art: 'aktiv' } | { art: 'eingeladen', am: string } | { art: 'keins' }} KontoStatus
 * @typedef {{ amt: import('../regeln/aemter.js').Amt, besetzung: null | {
 *   mitgliedId: string, name: string, email: string | null, von: string, konto: KontoStatus | null } }} Platz
 * @typedef {{ ergebnis: 'eingeladen' } | { fehler: string }} EinladeErgebnis
 */

/**
 * Konto-Status eines Mitglieds aus Verknüpfung und Protokoll.
 * @param {string} mitgliedId
 * @param {{ mitglied_id: string, konto_aktiv_seit: string | null }[]} profile
 * @param {{ mitglied_id: string, eingeladen_am: string }[]} einladungen absteigend nach Datum
 * @returns {KontoStatus}
 */
export function kontoStatus(mitgliedId, profile, einladungen) {
  const p = profile.find(x => x.mitglied_id === mitgliedId);
  if (p?.konto_aktiv_seit) return { art: 'aktiv' };
  if (p) {
    const e = einladungen.find(x => x.mitglied_id === mitgliedId);
    return { art: 'eingeladen', am: e?.eingeladen_am ?? '' };
  }
  return { art: 'keins' };
}

/**
 * Plätze der vier Ämter mit aktueller Besetzung.
 * @param {any[]} aemter Zeilen aus aemter mit eingebettetem Mitglied
 * @param {{ profile: any[], einladungen: any[] } | null} konten null = Status nicht sichtbar
 * @returns {Platz[]}
 */
export function plaetze(aemter, konten) {
  return AMT_REIHENFOLGE.map(amt => {
    const a = aemter.find(x => x.amt === amt);
    if (!a) return { amt, besetzung: null };
    return {
      amt,
      besetzung: {
        mitgliedId: a.mitglied_id, name: namen(a.mitglieder).name, email: a.mitglieder.email ?? null, von: a.von,
        konto: konten ? kontoStatus(a.mitglied_id, konten.profile, konten.einladungen) : null,
      },
    };
  });
}

/**
 * Besetzung und – falls erlaubt – Konto-Status laden.
 * @param {any} client Supabase-Client
 * @param {string} heute YYYY-MM-DD (Europe/Berlin)
 * @returns {Promise<{ plaetze: Platz[], darfEinladen: boolean } | null>} null bei Fehler
 */
export async function ladeVorstand(client, heute) {
  try {
    const [aemter, recht] = await Promise.all([
      client.from('aemter')
        .select('amt, von, mitglied_id, mitglieder(art, vorname, nachname, organisation, email)')
        .lte('von', heute).or(`bis.is.null,bis.gte.${heute}`),
      client.rpc('darf_einladen'),
    ]);
    if (aemter.error || recht.error) throw new Error(aemter.error?.code ?? recht.error?.code);
    const darfEinladen = recht.data === true;
    let konten = null;
    if (darfEinladen) {
      const [profile, einladungen] = await Promise.all([
        client.from('profile').select('mitglied_id, konto_aktiv_seit'),
        client.from('einladungen').select('mitglied_id, eingeladen_am').order('eingeladen_am', { ascending: false }),
      ]);
      if (profile.error || einladungen.error) throw new Error(profile.error?.code ?? einladungen.error?.code);
      konten = { profile: profile.data, einladungen: einladungen.data };
    }
    return { plaetze: plaetze(aemter.data, konten), darfEinladen };
  } catch (e) {
    console.warn('Vorstand konnte nicht geladen werden', e instanceof Error ? e.message : typeof e);
    return null;
  }
}

/**
 * Einladung über die Edge Function `einladen` senden.
 * @param {any} client Supabase-Client
 * @param {string} mitgliedId
 * @param {string} email die im Dialog bestätigte Adresse (die Funktion lädt nur ein, wenn sie noch gespeichert ist)
 * @returns {Promise<EinladeErgebnis>}
 */
export async function einladen(client, mitgliedId, email) {
  try {
    const { error } = await client.functions.invoke('einladen', { body: { mitglied_id: mitgliedId, email } });
    if (!error) return { ergebnis: 'eingeladen' };
    const inhalt = await error.context?.json?.().catch(() => null);
    return { fehler: typeof inhalt?.fehler === 'string' ? inhalt.fehler : 'fehler' };
  } catch {
    return { fehler: 'fehler' };
  }
}
