/*
 * Rolle der angemeldeten Person für die Anzeige (ADR 0009): Vorstand (mit Amt), Administrator, Mitglied ohne Amt,
 * Konto ohne Mitglied. Liest nur die eigenen Zeilen (RLS). Über Rechte entscheidet allein die Datenbank.
 */
import { aktuellesAmt } from '../regeln/aemter.js';

/**
 * @typedef {{ art: 'vorstand', name: string, vorname: string, amt: import('../regeln/aemter.js').Amt, admin: boolean, mitgliedId?: string }
 *   | { art: 'admin', name: string, vorname: string, mitgliedId?: string }
 *   | { art: 'mitglied', name: string, vorname: string }
 *   | { art: 'ohne-mitglied' }
 *   | { art: 'fehler' }} Rolle
 */

/**
 * Minimale Schnittstelle des Supabase-Clients für Abfragen (erleichtert Tests).
 * @typedef {{ from: (tabelle: string) => any }} Abfrage
 */

/**
 * Anzeigename eines Mitglieds: „Vorname Nachname“ bzw. Organisation.
 * @param {{ art: string, vorname: string | null, nachname: string | null, organisation: string | null }} m
 * @returns {{ name: string, vorname: string }}
 */
export function namen(m) {
  if (m.art === 'juristisch') return { name: m.organisation ?? '', vorname: '' };
  const vorname = m.vorname ?? '';
  return { name: [vorname, m.nachname].filter(Boolean).join(' '), vorname };
}

/**
 * Rolle laden.
 * @param {Abfrage} client
 * @param {string} userId
 * @param {string} heute YYYY-MM-DD (Europe/Berlin)
 * @returns {Promise<Rolle>}
 */
export async function ladeRolle(client, userId, heute) {
  try {
    const [profil, admin] = await Promise.all([
      client.from('profile')
        .select('mitglied_id, mitglieder(art, vorname, nachname, organisation, ausgetreten_am)')
        .eq('user_id', userId).maybeSingle(),
      client.from('administratoren').select('user_id').eq('user_id', userId).maybeSingle(),
    ]);
    if (profil.error || admin.error) throw new Error(profil.error?.code ?? admin.error?.code);
    const mitglied = profil.data?.mitglieder ?? null;
    if (!mitglied) return admin.data ? { art: 'admin', name: '', vorname: '' } : { art: 'ohne-mitglied' };

    const aemter = await client.from('aemter').select('amt, von, bis').eq('mitglied_id', profil.data.mitglied_id);
    if (aemter.error) throw new Error(aemter.error.code);
    const amt = aktuellesAmt(aemter.data ?? [], mitglied.ausgetreten_am, heute);
    const n = namen(mitglied);
    const mitgliedId = profil.data.mitglied_id;
    if (amt) return { art: 'vorstand', ...n, amt, admin: !!admin.data, mitgliedId };
    return admin.data ? { art: 'admin', ...n, mitgliedId } : { art: 'mitglied', ...n };
  } catch (e) {
    console.warn('Rolle konnte nicht geladen werden', e instanceof Error ? e.message : typeof e);
    return { art: 'fehler' };
  }
}

/**
 * Darf die Rolle die Verwaltungsbereiche sehen? (Nur Navigation – Daten schützt RLS.)
 * @param {Rolle} r
 */
export function verwaltet(r) {
  return r.art === 'vorstand' || r.art === 'admin';
}

/**
 * Darf die Rolle Beiträge, Einzugsmonat und Ermäßigungen pflegen und Sollstellungen anlegen? Kassenwart, Vorsitz,
 * stellv. Vorsitz, Administrator (ADR 0013) – nur Anzeige; die Datenbank erzwingt es (auch „nie für sich selbst“).
 * @param {Rolle | null} r
 */
export function darfBeitraege(r) {
  return !!r && (r.art === 'admin' || (r.art === 'vorstand' && (r.admin || r.amt !== 'schriftwart')));
}

/**
 * Darf die Rolle Ein-/Austritt und die E-Mail von Amtsträgern ändern? Vorsitz, stellv. Vorsitz, Administrator –
 * nur für die Anzeige (gesperrte Felder); die Datenbank erzwingt es (Trigger mitglied_daten_pruefen).
 * @param {Rolle | null} r
 */
export function darfEintritt(r) {
  return !!r && (r.art === 'admin' || (r.art === 'vorstand' && (r.admin || r.amt === 'vorsitz' || r.amt === 'stv_vorsitz')));
}

/**
 * Darf die Rolle für dieses Mitglied eine Mahnung eintragen? Wie Zahlungen (darfBeitraege), aber für das eigene
 * Mitglied nur der Kassenwart (ADR 0016) – nur Anzeige; die Datenbank erzwingt es (Trigger mahnung_pruefen).
 * @param {Rolle | null} r
 * @param {string} mitgliedId
 */
export function darfMahnen(r, mitgliedId) {
  if (!r || !darfBeitraege(r)) return false;
  const eigen = 'mitgliedId' in r && r.mitgliedId === mitgliedId;
  return !eigen || (r.art === 'vorstand' && r.amt === 'kassenwart');
}

/**
 * Darf die Rolle eine Mahnung dieses Mitglieds stornieren? Der Kassenwart immer; sonst nur mit eigenem Mitglied und
 * nicht die eigene Mahnung (sonst ließe sich der Hinweis „Ausschluss möglich“ unbemerkt verhindern, ADR 0016).
 * @param {Rolle | null} r
 * @param {string} mitgliedId
 */
export function darfMahnungStornieren(r, mitgliedId) {
  if (!r || !darfBeitraege(r)) return false;
  if (r.art === 'vorstand' && r.amt === 'kassenwart') return true;
  return 'mitgliedId' in r && !!r.mitgliedId && r.mitgliedId !== mitgliedId;
}

/**
 * Darf die Rolle buchen, umbuchen, stornieren und Konten und Kategorien pflegen? Nur der Kassenwart, keine Vertretung
 * (F29, ADR 0018) – nur Anzeige; die Datenbank erzwingt es.
 * @param {Rolle | null} r
 */
export function darfBuchen(r) {
  return !!r && r.art === 'vorstand' && r.amt === 'kassenwart';
}

/**
 * Darf die Rolle Förderwünsche erfassen, ändern und Beschlüsse eintragen? Jedes Vorstandsmitglied mit eigenem Mitglied
 * (F53, ADR 0026), nicht der Administrator ohne Amt – nur Anzeige; die Datenbank erzwingt es.
 * Satzung: § 7 Abs. 2
 * @param {Rolle | null} r
 */
export function darfFoerderung(r) {
  return !!r && r.art === 'vorstand' && !!r.mitgliedId;
}

/**
 * Ist die Rolle der Kassenprüfer (Schriftwart und Kassenprüfer in einer Person, F41)? Vermerke, Prüfpunkte, Abschluss der
 * Prüfung (ADR 0023) – nur Anzeige; die Datenbank erzwingt es.
 * Satzung: § 7 Abs. 1 d
 * @param {Rolle | null} r
 */
export function darfPruefen(r) {
  return !!r && r.art === 'vorstand' && r.amt === 'schriftwart';
}

/**
 * Darf die Rolle die Datei eines freigegeben zurückgezogenen Belegs löschen? Kassenwart, Vorsitz, Stellvertretung
 * (Lösch-Policy, ADR 0019) – nur Anzeige.
 * @param {Rolle | null} r
 */
export function darfBelegdateiLoeschen(r) {
  return !!r && r.art === 'vorstand' && (r.amt === 'kassenwart' || r.amt === 'vorsitz' || r.amt === 'stv_vorsitz');
}

/**
 * Darf die Rolle das Zurückziehen eines Belegs freigeben? Vorsitz und Stellvertretung, nicht wer es beantragt hat
 * (Vier-Augen-Prinzip, ADR 0019) – nur Anzeige; die Datenbank erzwingt es.
 * @param {Rolle | null} r
 * @param {string | null} beantragtVon Mitglied, das den Antrag gestellt hat
 */
export function darfRueckzugFreigeben(r, beantragtVon) {
  return !!r && r.art === 'vorstand' && (r.amt === 'vorsitz' || r.amt === 'stv_vorsitz') && !!beantragtVon && r.mitgliedId !== beantragtVon;
}

/**
 * Darf die Rolle Lastschrift-Mandate erfassen und beenden, Mandatsformulare drucken und die vollständige IBAN sehen?
 * Nur der Kassenwart (ADR 0017, Entscheidung zum Mockup B5) – nur Anzeige; die Datenbank erzwingt es.
 * @param {Rolle | null} r
 */
export function darfMandate(r) {
  return !!r && r.art === 'vorstand' && r.amt === 'kassenwart';
}

/**
 * Darf die Rolle Bankverbindung und Gläubiger-ID des Vereins ändern? Kassenwart, Vorsitz, stellv. Vorsitz,
 * Administrator (ADR 0016, 0017; Policy verein_intern_aendern) – nur Anzeige.
 * @param {Rolle | null} r
 */
export function darfVereinBank(r) {
  return !!r && (r.art === 'admin' || (r.art === 'vorstand' && (r.admin || ['kassenwart', 'vorsitz', 'stv_vorsitz'].includes(r.amt))));
}
