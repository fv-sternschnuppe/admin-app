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
 * @param {object} [zusatz] weitere Spalten (z. B. vertreten_durch)
 */
export async function vereinNachbilden(page, art = 'ok', zusatz = {}) {
  await page.route(`${SUPABASE}/rest/v1/verein*`, async route => {
    if (art === 'haengt') return; // nie beantworten
    if (art === 'fehler') return route.fulfill({ status: 500, json: { message: 'Fehler' } });
    return route.fulfill({ json: { vertreten_durch: null, registereintrag: null, ...VEREIN, ...zusatz }, headers: { 'content-type': 'application/vnd.pgrst.object+json' } });
  });
}

/**
 * Mindestbeitrag nachbilden (ohne Anmeldung lesbar, ADR 0014). Mehrere Beträge: je Abruf der nächste (der letzte bleibt).
 * @param {import('@playwright/test').Page} page
 * @param {number[] | 'fehler'} [betraege] Cent
 */
export async function mindestbeitragNachbilden(page, betraege = [1200]) {
  let n = 0;
  await page.route(`${SUPABASE}/rest/v1/mindestbeitraege*`, route => {
    if (betraege === 'fehler') return route.fulfill({ status: 500, json: { message: 'Fehler' } });
    const betrag = betraege[Math.min(n++, betraege.length - 1)];
    return route.fulfill({ json: [{ betrag, gueltig_ab: '2026-01-01' }] });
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
 * @param {keyof typeof ROLLEN | 'fehler'} [rolle] Rolle aus ROLLEN (Standard: Carla, Kassenwart)
 */
export async function angemeldet(page, email = CARLA, rolle = /** @type {keyof typeof ROLLEN | 'fehler'} */ ('kassenwart')) {
  await authNachbilden(page);
  await rolleNachbilden(page, rolle);
  await page.addInitScript(s => { localStorage.setItem('sb-beispiel-auth-token', s); }, JSON.stringify(sitzung(email)));
}

/** Beispielrollen (fiktiv, AGENTS.md) – Antworten der Tabellen profile, administratoren, aemter */
const ROLLEN = {
  kassenwart: { id: 'm-carla', mitglied: { art: 'natuerlich', vorname: 'Carla', nachname: 'Kasse', organisation: null, ausgetreten_am: null }, admin: false, aemter: [{ amt: 'kassenwart', von: '2026-11-22', bis: null }] },
  admin: { mitglied: null, admin: true, aemter: [] },
  schriftwart: { mitglied: { art: 'natuerlich', vorname: 'David', nachname: 'Schreiber', organisation: null, ausgetreten_am: null }, admin: false, aemter: [{ amt: 'schriftwart', von: '2026-11-22', bis: null }] },
  vorsitz: { id: 'm-anna', mitglied: { art: 'natuerlich', vorname: 'Anna', nachname: 'Beispiel', organisation: null, ausgetreten_am: null }, admin: false, aemter: [{ amt: 'vorsitz', von: '2026-11-22', bis: null }] },
  mitglied: { mitglied: { art: 'natuerlich', vorname: 'Emil', nachname: 'Regenbogen', organisation: null, ausgetreten_am: null }, admin: false, aemter: [] },
  ehemalig: { mitglied: { art: 'natuerlich', vorname: 'David', nachname: 'Schreiber', organisation: null, ausgetreten_am: '2026-11-23' }, admin: false, aemter: [{ amt: 'schriftwart', von: '2026-11-22', bis: '2026-11-23' }] },
  'ohne-mitglied': { mitglied: null, admin: false, aemter: [] },
};

/**
 * Rolle der angemeldeten Person nachbilden (eigene Zeilen in profile, administratoren, aemter).
 * @param {import('@playwright/test').Page} page
 * @param {keyof typeof ROLLEN | 'fehler'} art
 */
export async function rolleNachbilden(page, art = 'kassenwart') {
  if (art === 'fehler') {
    await page.route(`${SUPABASE}/rest/v1/profile*`, r => r.fulfill({ status: 500, json: { code: 'XX000', message: 'x' } }));
    await page.route(`${SUPABASE}/rest/v1/administratoren*`, r => r.fulfill({ json: [] }));
    return;
  }
  const d = ROLLEN[art];
  // Zahl offener Aufnahmeanträge (M3) – ohne eigene Nachbildung keine
  await page.route(`${SUPABASE}/rest/v1/mitglieder*`, r => r.request().method() === 'HEAD'
    ? r.fulfill({ status: 200, headers: { 'content-range': '*/0', 'access-control-expose-headers': 'content-range' }, body: '' })
    : r.fallback());
  await page.route(`${SUPABASE}/rest/v1/profile*`, r => r.fulfill({ json: d.mitglied ? [{ mitglied_id: /** @type {any} */ (d).id ?? 'm1', mitglieder: d.mitglied }] : [] }));
  await page.route(`${SUPABASE}/rest/v1/administratoren*`, r => r.fulfill({ json: d.admin ? [{ user_id: 'u1' }] : [] }));
  await page.route(`${SUPABASE}/rest/v1/aemter*`, r => r.fulfill({ json: d.aemter }));
}

/** Besetzung der Ämter für „Vorstand & Konten“ (fiktiv) */
export const BESETZUNG = [
  { amt: 'vorsitz', von: '2026-11-22', mitglied_id: 'm-anna', mitglieder: { art: 'natuerlich', vorname: 'Anna', nachname: 'Beispiel', organisation: null, email: 'anna.beispiel@example.org' } },
  { amt: 'stv_vorsitz', von: '2026-11-22', mitglied_id: 'm-ben', mitglieder: { art: 'natuerlich', vorname: 'Ben', nachname: 'Muster', organisation: null, email: 'ben.muster@example.org' } },
  { amt: 'kassenwart', von: '2026-11-22', mitglied_id: 'm-carla', mitglieder: { art: 'natuerlich', vorname: 'Carla', nachname: 'Kasse', organisation: null, email: 'carla.kasse@example.org' } },
  { amt: 'schriftwart', von: '2026-11-22', mitglied_id: 'm-david', mitglieder: { art: 'natuerlich', vorname: 'David', nachname: 'Schreiber', organisation: null, email: 'david.schreiber@example.org' } },
];

/**
 * „Vorstand & Konten“ nachbilden: Besetzung, Recht zum Einladen, Konto-Status, Edge Function `einladen`.
 * Liefert die Aufrufe der Edge Function.
 * @param {import('@playwright/test').Page} page
 * @param {{ darf?: boolean, antwort?: { status: number, json: object }, besetzung?: object[] }} [o]
 */
export async function kontenNachbilden(page, o = {}) {
  const darf = o.darf ?? true;
  let profile = [
    { mitglied_id: 'm-anna', konto_aktiv_seit: '2026-11-25T10:00:00Z' },
    { mitglied_id: 'm-ben', konto_aktiv_seit: null },
    { mitglied_id: 'm-carla', konto_aktiv_seit: '2026-11-25T10:00:00Z' },
  ];
  let einladungen = [{ mitglied_id: 'm-ben', eingeladen_am: '2026-11-29T18:00:00Z' }];
  /** @type {any[]} */
  const aufrufe = [];
  await page.route(`${SUPABASE}/rest/v1/**`, route => {
    const url = route.request().url();
    if (url.includes('/rpc/darf_einladen')) return route.fulfill({ json: darf });
    if (url.includes('/aemter?') && url.includes('mitglieder')) return route.fulfill({ json: o.besetzung ?? BESETZUNG });
    if (url.includes('/profile?') && url.includes('konto_aktiv_seit')) return route.fulfill({ json: darf ? profile : [] });
    if (url.includes('/einladungen?')) return route.fulfill({ json: darf ? einladungen : [] });
    return route.fallback();
  });
  await page.route(`${SUPABASE}/functions/v1/einladen`, route => {
    const inhalt = route.request().postDataJSON();
    aufrufe.push(inhalt);
    const a = o.antwort ?? { status: 200, json: { ergebnis: 'eingeladen' } };
    if (a.status === 200) {
      profile = [...profile, { mitglied_id: inhalt.mitglied_id, konto_aktiv_seit: null }];
      einladungen = [{ mitglied_id: inhalt.mitglied_id, eingeladen_am: '2026-11-30T19:00:00Z' }, ...einladungen];
    }
    return route.fulfill(a);
  });
  return aufrufe;
}

/** Mitglieder für „Verein → Mitglieder“ (fiktiv, AGENTS.md) */
export const MITGLIEDER = [
  { id: 'm-anna', art: 'natuerlich', vorname: 'Anna', nachname: 'Beispiel', organisation: null, ansprechperson: null, strasse: 'Lindenweg 1', plz: '27793', ort: 'Wildeshausen', email: 'anna.beispiel@example.org', telefon: null, volljaehrig: true, eingetreten_am: '2026-11-22', ausgetreten_am: null, status: 'aktiv', aemter: [{ amt: 'vorsitz', von: '2026-11-22', bis: null }] },
  { id: 'm-carla', art: 'natuerlich', vorname: 'Carla', nachname: 'Kasse', organisation: null, ansprechperson: null, strasse: 'Kassenweg 2', plz: '27793', ort: 'Wildeshausen', email: 'carla.kasse@example.org', telefon: null, volljaehrig: true, eingetreten_am: '2026-11-22', ausgetreten_am: null, status: 'aktiv', aemter: [{ amt: 'kassenwart', von: '2026-11-22', bis: null }] },
  { id: 'm-emil', art: 'natuerlich', vorname: 'Emil', nachname: 'Regenbogen', organisation: null, ansprechperson: null, strasse: 'Regenbogenweg 7', plz: '27793', ort: 'Wildeshausen', email: 'emil.regenbogen@example.org', telefon: null, volljaehrig: null, eingetreten_am: '2026-11-22', ausgetreten_am: null, status: 'aktiv', aemter: [] },
  { id: 'm-kruemel', art: 'juristisch', vorname: null, nachname: null, organisation: 'Bäckerei Krümel GmbH', ansprechperson: 'Klara Krümel', strasse: 'Backstube 1', plz: '27793', ort: 'Wildeshausen', email: null, telefon: '0000 123456', volljaehrig: null, eingetreten_am: '2026-11-22', ausgetreten_am: null, status: 'aktiv', aemter: [] },
  { id: 'm-rita', art: 'natuerlich', vorname: 'Rita', nachname: 'Regenschirm', organisation: null, ansprechperson: null, strasse: null, plz: null, ort: 'Harpstedt', email: null, telefon: null, volljaehrig: true, eingetreten_am: '2026-11-22', ausgetreten_am: '2026-11-25', status: 'ausgetreten', aemter: [] },
];

/** Verlauf von Emil (Änderungsprotokoll) */
const VERLAUF = [
  { geaendert_am: '2026-11-30T19:42:00+00:00', tabelle: 'mitglieder', aktion: 'geaendert', alt: { email: 'emil.r@example.org' }, neu: { email: 'emil.regenbogen@example.org' }, geaendert_von_mitglied: 'm-carla', rolle: 'authenticated' },
  { geaendert_am: '2026-11-22T20:15:00+00:00', tabelle: 'mitglieder', aktion: 'angelegt', alt: null, neu: { id: 'm-emil', nachname: 'Regenbogen' }, geaendert_von_mitglied: null, rolle: 'postgres' },
];

/**
 * „Verein → Mitglieder“ nachbilden: Lesen, Anlegen, Ändern, Verlauf. Liefert die geschriebenen Zeilen.
 * @param {import('@playwright/test').Page} page
 * @param {{ speichern?: { status: number, json: object }, liste?: object[] }} [o] liste: statt MITGLIEDER
 */
export async function mitgliederNachbilden(page, o = {}) {
  const liste = /** @type {typeof MITGLIEDER} */ (o.liste ?? MITGLIEDER);
  /** @type {{ methode: string, url: string, inhalt: any }[]} */
  const geschrieben = [];
  await page.route(`${SUPABASE}/rest/v1/mitglieder*`, route => {
    const req = route.request();
    if (req.method() === 'HEAD') return route.fallback();
    const url = new URL(req.url());
    const filter = url.searchParams.get('id') ?? '';
    const id = filter.startsWith('eq.') ? filter.slice(3) : undefined;
    const ids = filter.startsWith('in.') ? filter.slice(4, -1).split(',').map(s => s.replace(/"/g, '')) : null;
    if (req.method() === 'GET') return route.fulfill({ json: id ? liste.filter(m => m.id === id) : ids ? liste.filter(m => ids.includes(m.id)) : liste });
    geschrieben.push({ methode: req.method(), url: req.url(), inhalt: req.postDataJSON() });
    if (o.speichern) return route.fulfill(o.speichern);
    const neu = { id: id ?? 'm-neu' };
    return req.method() === 'POST'
      ? route.fulfill({ json: neu, headers: { 'content-type': 'application/vnd.pgrst.object+json' } })
      : route.fulfill({ json: [neu] });
  });
  await page.route(`${SUPABASE}/rest/v1/audit_log*`, route => route.fulfill({ json: route.request().url().includes('m-emil') ? VERLAUF : [] }));
  return geschrieben;
}

/** Aufnahmeanträge (fiktiv) */
export const ANTRAEGE = [
  { id: 'a-sonja', art: 'natuerlich', vorname: 'Sonja', nachname: 'Sonnenschein', organisation: null, ansprechperson: null, strasse: 'Sonnenallee 1', plz: '27793', ort: 'Wildeshausen', email: 'sonja.sonnenschein@example.org', telefon: null, volljaehrig: true, eingetreten_am: null, ausgetreten_am: null, aemter: [], status: 'beantragt', antrag_am: '2026-11-28', antrag_form: 'papier', datenschutzhinweis: true, beschluss_am: null, beschluss_form: null, ausgehaendigt_am: null, aushaendigung_art: null, antrag_beitrag: 2400 },
  { id: 'a-emil', art: 'natuerlich', vorname: 'Emil', nachname: 'Regenbogen', organisation: null, ansprechperson: null, strasse: 'Regenbogenweg 7', plz: '27793', ort: 'Wildeshausen', email: 'emil.regenbogen@example.org', telefon: null, volljaehrig: true, eingetreten_am: null, ausgetreten_am: null, aemter: [], status: 'aufgenommen', antrag_am: '2026-11-20', antrag_form: 'email', datenschutzhinweis: true, beschluss_am: '2026-11-25', beschluss_form: 'sitzung', ausgehaendigt_am: null, aushaendigung_art: null },
  { id: 'a-rita', art: 'natuerlich', vorname: 'Rita', nachname: 'Regenschirm', organisation: null, ansprechperson: null, strasse: null, plz: null, ort: null, email: null, telefon: null, volljaehrig: null, eingetreten_am: null, ausgetreten_am: null, aemter: [], status: 'abgelehnt', antrag_am: '2026-11-10', antrag_form: 'papier', datenschutzhinweis: false, beschluss_am: '2026-11-22', beschluss_form: 'sitzung', ausgehaendigt_am: null, aushaendigung_art: null },
];

/**
 * „Mitglieder → Aufnahme“ nachbilden (nach mitgliederNachbilden aufrufen): Anträge, Zahl offener Anträge,
 * Schritte. Liefert die geschriebenen Änderungen.
 * @param {import('@playwright/test').Page} page
 * @param {{ schritt?: { status: number, json: object } }} [o]
 */
export async function aufnahmeNachbilden(page, o = {}) {
  /** @type {{ methode: string, id: string | undefined, inhalt: any }[]} */
  const geschrieben = [];
  await mindestbeitragNachbilden(page);
  await page.route(`${SUPABASE}/rest/v1/mitglieder*`, route => {
    const req = route.request();
    const url = new URL(req.url());
    const id = url.searchParams.get('id')?.replace(/^eq\./, '');
    const status = url.searchParams.get('status');
    if (req.method() === 'HEAD') {
      const n = ANTRAEGE.filter(a => ['beantragt', 'aufgenommen'].includes(a.status)).length;
      // wie Supabase: Content-Range für den Browser lesbar (CORS)
      return route.fulfill({ status: 200, headers: { 'content-range': `*/${n}`, 'access-control-expose-headers': 'content-range' }, body: '' });
    }
    if (req.method() === 'GET' && status) return route.fulfill({ json: ANTRAEGE });
    const antrag = ANTRAEGE.find(a => a.id === id);
    if (req.method() === 'GET' && antrag) return route.fulfill({ json: [antrag] });
    if (req.method() === 'PATCH' && antrag) {
      geschrieben.push({ methode: 'PATCH', id, inhalt: req.postDataJSON() });
      return o.schritt ? route.fulfill(o.schritt) : route.fulfill({ json: [{ id }] });
    }
    if (req.method() === 'POST') {
      geschrieben.push({ methode: 'POST', id: undefined, inhalt: req.postDataJSON() });
      return route.fulfill({ json: { id: 'a-neu' }, headers: { 'content-type': 'application/vnd.pgrst.object+json' } });
    }
    return route.fallback();
  });
  return geschrieben;
}
