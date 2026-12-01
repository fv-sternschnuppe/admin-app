import { expect, test } from '@playwright/test';
import { angemeldet, ANTRAEGE, aufnahmeNachbilden, authNachbilden, mindestbeitragNachbilden, mitgliederNachbilden, SUPABASE, vereinNachbilden } from './supabase.js';

/**
 * Edge Function `beitreten` nachbilden; liefert die gesendeten Inhalte.
 * @param {import('@playwright/test').Page} page
 * @param {{ status: number, json: object }} [antwort]
 */
async function beitretenNachbilden(page, antwort = { status: 201, json: { ergebnis: 'eingegangen' } }) {
  /** @type {any[]} */
  const gesendet = [];
  await page.route(`${SUPABASE}/functions/v1/beitreten`, route => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } });
    gesendet.push(route.request().postDataJSON());
    return route.fulfill({ ...antwort, headers: { 'access-control-allow-origin': '*' } });
  });
  return gesendet;
}

/** @param {import('@playwright/test').Page} page */
async function ausfuellen(page) {
  await page.getByLabel('Vorname').fill('Sonja');
  await page.getByLabel('Nachname').fill('Sonnenschein');
  await page.getByLabel(/Ich bin volljährig/).check();
  await page.getByLabel('Straße und Hausnummer').fill('Sonnenallee 1');
  await page.getByLabel('PLZ').fill('27793');
  await page.getByLabel('Ort').fill('Wildeshausen');
  await page.getByLabel('E-Mail').fill('sonja.sonnenschein@example.org');
  await page.getByLabel(/erkenne die Satzung an/).check();
  await page.getByLabel(/Datenschutzhinweise für Mitglieder zur Kenntnis/).check();
  await page.getByLabel('IBAN').fill('DE12 5001 0517 0648 4898 90');
  await page.getByLabel(/Ich erteile dieses SEPA-Lastschriftmandat/).check();
}

test.describe('öffentlich', () => {
  test.beforeEach(async ({ page }) => {
    await vereinNachbilden(page);
    await authNachbilden(page);
    await mindestbeitragNachbilden(page);
  });

  test('von der Anmeldeseite zum Formular; Prüfungen; Antrag senden → Gesendet', async ({ page }) => {
    const gesendet = await beitretenNachbilden(page);
    await page.goto('./#/anmelden');
    await page.getByRole('link', { name: 'Jetzt Mitglied werden' }).click();
    await expect(page).toHaveURL(/#\/beitreten$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Mitglied werden');
    await expect(page.locator('nav')).toHaveCount(0);

    await page.getByRole('button', { name: 'Antrag absenden' }).click();
    const liste = page.getByRole('alert');
    await expect(liste).toContainText('Vorname fehlt.');
    await expect(liste).toContainText('Bitte die Satzung anerkennen.');
    await expect(liste).toContainText('Online nur für Volljährige');
    expect(gesendet).toHaveLength(0);

    await ausfuellen(page);
    await page.getByLabel('PLZ').fill('2779');
    await page.getByRole('button', { name: 'Antrag absenden' }).click();
    await expect(page.getByRole('alert')).toContainText('PLZ hat fünf Ziffern.');
    await page.getByLabel('PLZ').fill('27793');
    // Beitrag (Mockup B2c): Pflicht, vorbelegt mit dem Mindestbeitrag, nicht darunter
    const beitrag = page.getByLabel('Mein Beitrag je Beitragsjahr');
    await expect(beitrag).toHaveValue('12,00');
    await expect(page.getByText('Mindestens 12,00 € (Satzung § 5 Abs. 1–2), darüber hinaus frei wählbar.')).toBeVisible();
    await beitrag.fill('10');
    await page.getByRole('button', { name: 'Antrag absenden' }).click();
    await expect(page.getByRole('alert')).toContainText('Mindestens 12,00 € je Beitragsjahr (§ 5 Abs. 1–2).');
    expect(gesendet).toHaveLength(0);
    await beitrag.fill('24');
    await page.getByRole('button', { name: 'Antrag absenden' }).click();
    await expect(page).toHaveURL(/#\/beitreten\/gesendet$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Vielen Dank – Ihr Antrag ist eingegangen');
    await expect(page.getByText('Ihr Beitrag (24,00 € je Beitragsjahr) ist ab dem Monat der Aufnahme jährlich im Voraus fällig')).toBeVisible();
    expect(gesendet).toHaveLength(1);
    expect(gesendet[0]).toMatchObject({
      art: 'natuerlich', vorname: 'Sonja', nachname: 'Sonnenschein', volljaehrig: true, plz: '27793',
      email: 'sonja.sonnenschein@example.org', satzung: true, datenschutz: true, beitrag: 2400, website: '',
      kontoinhaber: 'Sonja Sonnenschein', iban: 'DE12500105170648489890', mandat: true, mandat_fassung: 1,
    });
    expect(Object.keys(gesendet[0])).not.toContain('organisation');
    expect(typeof gesendet[0].dauer).toBe('number');
  });

  test('Online-Mandat (Mockup B5, S11/S12): Pflicht, Prüfziffer, Kontoinhaber vorbelegt und änderbar', async ({ page }) => {
    const gesendet = await beitretenNachbilden(page);
    await page.goto('./#/beitreten');
    await expect(page.getByText('Online beantragte Mitgliedschaften zahlen den Beitrag per Lastschrift.')).toBeVisible();
    await expect(page.locator('.mandat-text')).toContainText('Ich ermächtige den Förderverein Sternschnuppe Wildeshausen');
    await ausfuellen(page);
    await expect(page.getByRole('textbox', { name: /^Kontoinhaber\/in/ })).toHaveValue('Sonja Sonnenschein');
    await page.getByLabel('IBAN').fill('DE12 5001 0517 0648 4898 09');
    await page.getByLabel(/Ich erteile dieses SEPA-Lastschriftmandat/).uncheck();
    await page.getByRole('button', { name: 'Antrag absenden' }).click();
    const liste = page.getByRole('alert');
    await expect(liste).toContainText('Die IBAN stimmt nicht (Prüfziffer, nur SEPA-Raum)');
    await expect(liste).toContainText('Bitte das Mandat bestätigen – ohne Lastschrift bitte den Antrag auf Papier stellen.');
    expect(gesendet).toHaveLength(0);
    await page.getByRole('textbox', { name: /^Kontoinhaber\/in/ }).fill('Sonja und Sonne Sonnenschein');
    await page.getByLabel('Vorname').fill('Sonja Maria');
    await expect(page.getByRole('textbox', { name: /^Kontoinhaber\/in/ })).toHaveValue('Sonja und Sonne Sonnenschein');
    await page.getByLabel('IBAN').fill('DE12 5001 0517 0648 4898 90');
    await page.getByLabel(/Ich erteile dieses SEPA-Lastschriftmandat/).check();
    await page.getByRole('button', { name: 'Antrag absenden' }).click();
    await expect(page).toHaveURL(/#\/beitreten\/gesendet$/);
    expect(gesendet[0]).toMatchObject({ kontoinhaber: 'Sonja und Sonne Sonnenschein', iban: 'DE12500105170648489890', mandat: true, mandat_fassung: 1 });
    await expect(page.getByText('Mit der Aufnahmebestätigung erhalten Sie Mandatsreferenz und Termin des ersten Einzugs.').or(page.getByText(/wir ziehen ihn per Lastschrift ein/))).toBeVisible();
  });

  test('verstecktes Feld ist für Tastatur und Screenreader nicht erreichbar', async ({ page }) => {
    await page.goto('./#/beitreten');
    const falle = page.locator('input[name="hp_adresse2"]');
    await expect(falle).toHaveAttribute('tabindex', '-1');
    await expect(page.locator('.falle')).toHaveAttribute('aria-hidden', 'true');
    await expect(page.getByRole('textbox', { name: /leer lassen/ })).toHaveCount(0);
  });

  test('Organisation: andere Felder, keine Volljährigkeit', async ({ page }) => {
    const gesendet = await beitretenNachbilden(page);
    await page.goto('./#/beitreten');
    await page.getByText('Organisation (z. B. Firma, Verein)').click();
    await expect(page.getByLabel(/Ich bin volljährig/)).toHaveCount(0);
    await page.getByLabel('Name der Organisation').fill('Bäckerei Krümel GmbH');
    await page.getByLabel('Ansprechperson').fill('Klara Krümel');
    await page.getByLabel('Straße und Hausnummer').fill('Backstube 1');
    await page.getByLabel('PLZ').fill('27793');
    await page.getByLabel('Ort').fill('Wildeshausen');
    await page.getByLabel('E-Mail').fill('kruemel@example.org');
    await page.getByLabel(/erkenne die Satzung an/).check();
    await page.getByLabel(/Datenschutzhinweise für Mitglieder zur Kenntnis/).check();
    await expect(page.getByRole('textbox', { name: /^Kontoinhaber\/in/ })).toHaveValue('Bäckerei Krümel GmbH');
    await page.getByLabel('IBAN').fill('DE02120300000000202051');
    await page.getByLabel(/Ich erteile dieses SEPA-Lastschriftmandat/).check();
    await page.getByRole('button', { name: 'Antrag absenden' }).click();
    await expect(page).toHaveURL(/#\/beitreten\/gesendet$/);
    expect(gesendet[0]).toMatchObject({ art: 'juristisch', organisation: 'Bäckerei Krümel GmbH', ansprechperson: 'Klara Krümel', kontoinhaber: 'Bäckerei Krümel GmbH', iban: 'DE02120300000000202051' });
    expect(gesendet[0]).not.toHaveProperty('volljaehrig');
  });

  test('Mindestbeitrag inzwischen erhöht: Server lehnt ab, Hinweis mit neuem Betrag', async ({ page }) => {
    await mindestbeitragNachbilden(page, [1200, 1500]);
    const gesendet = await beitretenNachbilden(page, { status: 400, json: { fehler: 'beitrag-zu-niedrig' } });
    await page.goto('./#/beitreten');
    await ausfuellen(page);
    await expect(page.getByLabel('Mein Beitrag je Beitragsjahr')).toHaveValue('12,00');
    await page.getByRole('button', { name: 'Antrag absenden' }).click();
    await expect(page.getByRole('alert')).toContainText('Mindestens 15,00 € je Beitragsjahr (§ 5 Abs. 1–2).');
    expect(gesendet).toHaveLength(1);
    await expect(page).toHaveURL(/#\/beitreten$/);
  });

  test('Mindestbeitrag nicht ladbar: Feld leer, allgemeiner Hinweis, Pflicht', async ({ page }) => {
    await mindestbeitragNachbilden(page, 'fehler');
    await page.goto('./#/beitreten');
    await ausfuellen(page);
    await expect(page.getByLabel('Mein Beitrag je Beitragsjahr')).toHaveValue('');
    await expect(page.getByText('Mindestens der Mindestbeitrag laut Satzung (§ 5 Abs. 1–2), darüber hinaus frei wählbar.')).toBeVisible();
    await page.getByRole('button', { name: 'Antrag absenden' }).click();
    await expect(page.getByRole('alert')).toContainText('Bitte den Beitrag in Euro angeben');
  });

  test('zu viele Anträge: Hinweis, Eingaben bleiben', async ({ page }) => {
    await beitretenNachbilden(page, { status: 429, json: { fehler: 'zu-viele' } });
    await page.goto('./#/beitreten');
    await ausfuellen(page);
    await page.getByRole('button', { name: 'Antrag absenden' }).click();
    await expect(page.getByRole('alert')).toContainText('Gerade sind zu viele Anträge eingegangen.');
    await expect(page.getByLabel('Nachname')).toHaveValue('Sonnenschein');
  });

  test('Datenschutzhinweise ohne Anmeldung lesbar', async ({ page }) => {
    await page.goto('./#/beitreten');
    await page.getByLabel('Nachname').fill('Sonnenschein');
    await page.getByRole('link', { name: 'Datenschutzhinweise für Mitglieder' }).click();
    await expect(page).toHaveURL(/#\/beitreten\/datenschutz$/);
    await expect(page.getByRole('heading', { level: 2, name: 'Online-Formular' })).toBeVisible();
    await expect(page.getByText(/löschen ihn nach 24 Stunden, spätestens beim nächsten Aufruf/)).toBeVisible();
    await page.getByRole('link', { name: 'Zum Formular' }).click();
    await expect(page).toHaveURL(/#\/beitreten$/);
    await expect(page.getByLabel('Nachname')).toHaveValue('Sonnenschein');
    await page.goto('./#/datenschutz');
    await expect(page.getByRole('heading', { name: 'Online-Antrag „Mitglied werden“' })).toBeVisible();
  });
});

test.describe('Vorstand', () => {
  const ONLINE = { ...ANTRAEGE[0], id: 'a-online', vorname: 'Sonja', nachname: 'Sonnenschein', antrag_form: 'online', antrag_am: '2026-12-01', satzung_anerkannt: true };

  test.beforeEach(async ({ page }) => {
    await vereinNachbilden(page);
    await angemeldet(page);
    await mitgliederNachbilden(page);
  });

  test('Online-Antrag in der Aufnahme: Form „Online“, ungeprüft, als Spam verwerfen', async ({ page }) => {
    await aufnahmeNachbilden(page);
    // Antrag „online“ statt des Papier-Antrags von Sonja; Löschen nachbilden
    /** @type {string[]} */
    const geloescht = [];
    await page.route(`${SUPABASE}/rest/v1/mitglieder*`, route => {
      const req = route.request();
      const url = new URL(req.url());
      if (req.method() === 'DELETE') { geloescht.push(url.searchParams.get('id') ?? ''); return route.fulfill({ json: [{ id: 'a-online' }] }); }
      if (req.method() === 'GET' && url.searchParams.get('status')) return route.fulfill({ json: [ONLINE, ...ANTRAEGE.slice(1)] });
      if (req.method() === 'GET' && url.searchParams.get('id') === 'eq.a-online') return route.fulfill({ json: [ONLINE] });
      return route.fallback();
    });
    await page.route(`${SUPABASE}/rest/v1/audit_log*`, route => route.fulfill({ json: route.request().url().includes('a-online')
      ? [{ geaendert_am: '2026-12-01T13:32:00+00:00', tabelle: 'mitglieder', aktion: 'angelegt', alt: null, neu: {}, geaendert_von_mitglied: null, rolle: 'service_role' }]
      : [{ geaendert_am: '2026-11-30T09:00:00+00:00', geaendert_von_mitglied: 'm-carla' }] }));

    await page.goto('./#/mitglieder/aufnahme');
    const zeile = page.locator('table.tabelle').getByRole('row', { name: /Sonja Sonnenschein/ });
    await expect(zeile).toContainText('Online');
    await expect(page.getByText('Online-Anträge kommen direkt hierher')).toBeVisible();
    await expect(page.getByText('Als Spam verworfen: 30.11.2026 von Carla Kasse')).toBeVisible();

    await zeile.getByRole('link', { name: 'Sonja Sonnenschein' }).click();
    await expect(page.getByText('01.12.2026, 14:32 · Online-Formular · Satzung anerkannt, Datenschutzhinweise bestätigt')).toBeVisible();
    await expect(page.getByText('Online-Antrag – Angaben ungeprüft.')).toBeVisible();
    await expect(page.getByText('ja (selbst erklärt)')).toBeVisible();
    await page.getByRole('button', { name: 'Als Spam verwerfen' }).click();
    const dialog = page.getByRole('dialog', { name: 'Online-Antrag verwerfen?' });
    await expect(dialog).toContainText('Echte Anträge nicht verwerfen, sondern ablehnen');
    await dialog.getByRole('button', { name: 'Verwerfen und löschen' }).click();
    await expect(page).toHaveURL(/#\/mitglieder\/aufnahme$/);
    expect(geloescht).toEqual(['eq.a-online']);
  });

  test('Papier-Antrag: nicht verwerfbar, „Online“ nicht wählbar', async ({ page }) => {
    await aufnahmeNachbilden(page);
    await page.goto('./#/mitglieder/aufnahme/a-sonja');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sonja Sonnenschein');
    await expect(page.getByRole('button', { name: 'Als Spam verwerfen' })).toHaveCount(0);
    await page.goto('./#/mitglieder/aufnahme/neu');
    await expect(page.getByRole('radio', { name: 'Papier' })).toBeVisible();
    await expect(page.getByRole('radio', { name: 'Online' })).toHaveCount(0);
  });
});
