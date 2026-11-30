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

/** Test-Person (fiktive Beispieldaten, AGENTS.md) */
export const CARLA = 'carla.kasse@example.org';

/**
 * Nicht signiertes JWT für die nachgebildete Sitzung (supabase-js prüft die Signatur nicht, nur den Inhalt).
 * @param {string} email
 */
function zugangsToken(email) {
  const b64 = (/** @type {object} */ o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  return `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: '00000000-0000-4000-8000-000000000001', email, role: 'authenticated', aud: 'authenticated', exp: 4102444800 })}.signatur`;
}

/** @param {string} email */
function nutzer(email) {
  return { id: '00000000-0000-4000-8000-000000000001', aud: 'authenticated', role: 'authenticated', email, app_metadata: {}, user_metadata: {} };
}

/** @param {string} email */
function sitzung(email) {
  return {
    access_token: zugangsToken(email), refresh_token: 'erneuern', token_type: 'bearer',
    expires_in: 3600, expires_at: 4102444800, user: nutzer(email),
  };
}

/**
 * Auth-API nachbilden: Anmeldelink anfordern (/otp) und einlösen (/verify), Nutzer, Abmelden.
 * Liefert die Anfragen an /otp und /verify zum Prüfen.
 * @param {import('@playwright/test').Page} page
 * @param {{ otp?: { status: number, json: object }, verify?: { status: number, json: object } }} [antworten]
 */
export async function authNachbilden(page, antworten = {}) {
  /** @type {any[]} */
  const otp = [];
  /** @type {any[]} */
  const verify = [];
  await page.route(`${SUPABASE}/auth/v1/otp*`, async route => {
    otp.push(route.request().postDataJSON());
    await route.fulfill(antworten.otp ?? { status: 200, json: {} });
  });
  await page.route(`${SUPABASE}/auth/v1/verify*`, async route => {
    verify.push(route.request().postDataJSON());
    await route.fulfill(antworten.verify ?? { json: sitzung(CARLA) });
  });
  await page.route(`${SUPABASE}/auth/v1/user*`, route => route.fulfill({ json: nutzer(CARLA) }));
  await page.route(`${SUPABASE}/auth/v1/logout*`, route => route.fulfill({ status: 204, body: '' }));
  return { otp, verify };
}

/**
 * Als angemeldete Person starten: Sitzung vor dem Laden in den localStorage legen (wie supabase-js sie speichert).
 * @param {import('@playwright/test').Page} page
 * @param {string} [email]
 */
export async function angemeldet(page, email = CARLA) {
  await authNachbilden(page);
  await page.addInitScript(s => { localStorage.setItem('sb-beispiel-auth-token', s); }, JSON.stringify(sitzung(email)));
}
