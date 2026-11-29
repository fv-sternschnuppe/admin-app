/*
 * Nachbildung der Supabase-REST-API für Browser-Tests (Adresse aus .env.e2e).
 */
export const SUPABASE = 'https://beispiel.supabase.invalid';

export const VEREIN = {
  name: 'Förderverein Sternschnuppe Wildeshausen', kurzname: 'Förderverein Sternschnuppe',
  strasse: 'Heidloge 16', plz: '27793', ort: 'Wildeshausen', satzung_vom: '2026-11-22',
};

/**
 * Antwort für die Tabelle verein festlegen.
 * @param {import('@playwright/test').Page} page
 * @param {'ok' | 'fehler' | 'haengt'} art
 */
export async function vereinNachbilden(page, art = 'ok') {
  await page.route(`${SUPABASE}/rest/v1/verein*`, async route => {
    if (art === 'haengt') return; // nie beantworten
    if (art === 'fehler') return route.fulfill({ status: 500, json: { message: 'Fehler' } });
    return route.fulfill({ json: VEREIN, headers: { 'content-type': 'application/vnd.pgrst.object+json' } });
  });
}
