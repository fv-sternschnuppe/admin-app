/*
 * Stammdaten des Vereins aus der Tabelle public.verein (öffentlich lesbar, Satzung § 1).
 */

/**
 * @typedef {object} Verein
 * @property {string} name
 * @property {string} kurzname
 * @property {string} strasse
 * @property {string} plz
 * @property {string} ort
 * @property {string} satzungVom  Datum YYYY-MM-DD
 * @property {string | null} vertretenDurch  gesetzliche Vertreter (§ 26 BGB) für das Impressum
 * @property {string | null} registereintrag  Registergericht und Nummer
 */

/**
 * @typedef {{ zustand: 'nicht-eingerichtet' } | { zustand: 'laedt' }
 *   | { zustand: 'verbunden', verein: Verein } | { zustand: 'fehler' }} VereinStatus
 */

/**
 * Minimale Schnittstelle des Supabase-Clients, die hier gebraucht wird (erleichtert Tests).
 * @typedef {{ from: (tabelle: string) => { select: (spalten: string) => { single: () => PromiseLike<{ data: any, error: any }> } } }} Leser
 */

/**
 * Verein laden. Fehler (Netz, fehlende Zeile, Rechte) führen zum Zustand „fehler“; Details nur in der Konsole.
 * @param {Leser | null} client
 * @returns {Promise<VereinStatus>}
 */
export async function ladeVerein(client) {
  if (!client) return { zustand: 'nicht-eingerichtet' };
  try {
    const { data, error } = await client.from('verein').select('name, kurzname, strasse, plz, ort, satzung_vom, vertreten_durch, registereintrag').single();
    if (error || !data) {
      console.warn('Verein konnte nicht geladen werden', error);
      return { zustand: 'fehler' };
    }
    return {
      zustand: 'verbunden',
      verein: {
        name: data.name, kurzname: data.kurzname, strasse: data.strasse,
        plz: data.plz, ort: data.ort, satzungVom: data.satzung_vom,
        vertretenDurch: data.vertreten_durch ?? null, registereintrag: data.registereintrag ?? null,
      },
    };
  } catch (e) {
    console.warn('Verein konnte nicht geladen werden', e);
    return { zustand: 'fehler' };
  }
}
