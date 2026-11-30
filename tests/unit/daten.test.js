import { afterEach, describe, expect, it, vi } from 'vitest';
import { konfiguration } from '../../js/daten/supabase.js';
import { ladeVerein } from '../../js/daten/verein.js';

describe('konfiguration', () => {
  it('ist null, solange URL oder Schlüssel fehlen', () => {
    expect(konfiguration({})).toBeNull();
    expect(konfiguration({ VITE_SUPABASE_URL: 'https://x.supabase.co' })).toBeNull();
    expect(konfiguration({ VITE_SUPABASE_URL: ' ', VITE_SUPABASE_ANON_KEY: 'k' })).toBeNull();
  });

  it('nimmt HTTPS-Adressen und lokale Adressen, reduziert auf den Ursprung', () => {
    expect(konfiguration({ VITE_SUPABASE_URL: 'https://abc.supabase.co/', VITE_SUPABASE_ANON_KEY: ' k ' }))
      .toEqual({ url: 'https://abc.supabase.co', schluessel: 'k' });
    expect(konfiguration({ VITE_SUPABASE_URL: 'http://127.0.0.1:54321', VITE_SUPABASE_ANON_KEY: 'k' }))
      .toEqual({ url: 'http://127.0.0.1:54321', schluessel: 'k' });
  });

  it('lehnt unverschlüsselte entfernte und ungültige Adressen ab', () => {
    expect(konfiguration({ VITE_SUPABASE_URL: 'http://abc.supabase.co', VITE_SUPABASE_ANON_KEY: 'k' })).toBeNull();
    expect(konfiguration({ VITE_SUPABASE_URL: 'keine url', VITE_SUPABASE_ANON_KEY: 'k' })).toBeNull();
  });
});

describe('supabase()', () => {
  afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });

  it('ist null ohne Konfiguration', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', '');
    const { supabase } = await import('../../js/daten/supabase.js');
    expect(supabase()).toBeNull();
  });

  it('erzeugt den Client einmal', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://abc.supabase.co');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'k');
    const { supabase } = await import('../../js/daten/supabase.js');
    const a = supabase();
    expect(a).not.toBeNull();
    expect(supabase()).toBe(a);
  });
});

/**
 * Nachbildung des Clients für eine Abfrage.
 * @param {() => Promise<{ data: any, error: any }>} antwort
 */
function client(antwort) {
  const aufrufe = [];
  return {
    aufrufe,
    from: (/** @type {string} */ t) => ({ select: (/** @type {string} */ s) => ({ single: () => { aufrufe.push([t, s]); return antwort(); } }) }),
  };
}

describe('ladeVerein', () => {
  afterEach(() => vi.restoreAllMocks());

  it('ohne Client: nicht eingerichtet', async () => {
    expect(await ladeVerein(null)).toEqual({ zustand: 'nicht-eingerichtet' });
  });

  it('liest die Stammdaten aus public.verein', async () => {
    const c = client(async () => ({
      data: { name: 'Förderverein Sternschnuppe Wildeshausen', kurzname: 'Förderverein Sternschnuppe', strasse: 'Heidloge 16', plz: '27793', ort: 'Wildeshausen', satzung_vom: '2026-11-22', vertreten_durch: 'Anna Beispiel (Vorsitz)', registereintrag: null },
      error: null,
    }));
    expect(await ladeVerein(c)).toEqual({
      zustand: 'verbunden',
      verein: { name: 'Förderverein Sternschnuppe Wildeshausen', kurzname: 'Förderverein Sternschnuppe', strasse: 'Heidloge 16', plz: '27793', ort: 'Wildeshausen', satzungVom: '2026-11-22', vertretenDurch: 'Anna Beispiel (Vorsitz)', registereintrag: null },
    });
    expect(c.aufrufe[0][0]).toBe('verein');
  });

  it('meldet Fehler der Abfrage und des Netzes als „fehler“', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await ladeVerein(client(async () => ({ data: null, error: { message: 'kaputt' } })))).toEqual({ zustand: 'fehler' });
    expect(await ladeVerein(client(async () => ({ data: null, error: null })))).toEqual({ zustand: 'fehler' });
    expect(await ladeVerein(client(async () => { throw new Error('offline'); }))).toEqual({ zustand: 'fehler' });
  });
});
