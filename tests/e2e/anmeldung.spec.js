import { expect, test } from '@playwright/test';
import { angemeldet, authNachbilden, CARLA, vereinNachbilden } from './supabase.js';

test.beforeEach(async ({ page }) => { await vereinNachbilden(page); });

test('ohne Anmeldung führt jeder Bereich zur Anmeldeseite, Impressum und Datenschutz bleiben offen', async ({ page }) => {
  await authNachbilden(page);
  for (const ziel of ['./', './#/kasse', './#/gibtsnicht']) {
    await page.goto(ziel);
    await expect(page).toHaveURL(/#\/anmelden$/);
  }
  await expect(page.locator('nav')).toHaveCount(0);
});

test('Impressum: Anschrift, Vertretung und Register aus der Datenbank, Kontakt', async ({ page }) => {
  await authNachbilden(page);
  await vereinNachbilden(page, 'ok', { vertreten_durch: 'Anna Beispiel (Vorsitz), Ben Muster (stellv. Vorsitz)', registereintrag: 'Amtsgericht Oldenburg, VR 200000' });
  await page.goto('./#/impressum');
  await expect(page.getByText('Heidloge 16')).toBeVisible();
  await expect(page.getByText('Anna Beispiel (Vorsitz), Ben Muster (stellv. Vorsitz)')).toBeVisible();
  await expect(page.getByText('Amtsgericht Oldenburg, VR 200000')).toBeVisible();
  await expect(page.getByRole('link', { name: 'fv.sternschnuppe@web.de' })).toHaveAttribute('href', 'mailto:fv.sternschnuppe@web.de');
});

test('Impressum ohne eingetragene Namen und ohne Datenbank: allgemeine Vertretung, Anschrift aus der Satzung', async ({ page }) => {
  await authNachbilden(page);
  await vereinNachbilden(page, 'fehler');
  await page.goto('./#/impressum');
  await expect(page.getByText('Heidloge 16')).toBeVisible();
  await expect(page.getByText(/jeweils einzeln vertretungsberechtigt/)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Registereintrag' })).toHaveCount(0);
});

test('Datenschutz: Verantwortlicher, Dienste, Rechte', async ({ page }) => {
  await authNachbilden(page);
  await page.goto('./#/datenschutz');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Datenschutz');
  for (const h of ['Verantwortlich', 'Aufruf der App', 'Anmeldung und Sitzung', 'Datenbank und Serverfunktionen (Supabase)', 'E-Mails', 'Deine Rechte', 'Widerspruchsrecht']) {
    await expect(page.getByRole('heading', { name: h, exact: true })).toBeVisible();
  }
  await expect(page.getByText(/gemeinsam genutzten Geräten immer ab/)).toBeVisible();
});

test('Impressum und Datenschutz ohne Anmeldung: ohne Navigation und Kopfzeile, Weg zurück zur Anmeldung', async ({ page }) => {
  await authNachbilden(page);
  await page.goto('./#/anmelden');
  await page.getByRole('link', { name: 'Impressum' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Impressum');
  await expect(page.getByRole('heading', { name: 'Angaben nach § 5 DDG' })).toBeVisible();
  await expect(page.locator('nav')).toHaveCount(0);
  await expect(page.locator('header.kopf')).toHaveCount(0);
  await page.getByRole('link', { name: 'Datenschutz' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Datenschutz');
  await expect(page.locator('nav')).toHaveCount(0);
  await page.getByRole('link', { name: 'Zur Anmeldung' }).click();
  await expect(page).toHaveURL(/#\/anmelden$/);
});

test('Anmeldelink anfordern: ohne neue Konten, Rückkehr zur App, Adresse nicht in der URL', async ({ page }) => {
  await page.clock.install();
  const { otp } = await authNachbilden(page);
  await page.goto('./#/anmelden');
  await expect(page).toHaveTitle('Anmelden – Förderverein Sternschnuppe – Verwaltung');

  await page.getByLabel('E-Mail-Adresse').fill(` ${CARLA} `);
  await page.getByRole('button', { name: 'Anmeldelink senden' }).click();

  await expect(page).toHaveURL(/#\/anmelden\/gesendet$/);
  expect(page.url()).not.toContain('example.org');
  expect(otp).toHaveLength(1);
  expect(otp[0].email).toBe(CARLA);
  expect(otp[0].create_user).toBe(false);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Prüfe dein Postfach');
  await expect(page.getByText(`Wenn ${CARLA} eingeladen ist`)).toBeVisible();
  await expect(page.getByRole('note')).toHaveCount(0); // kein Vorschau-Hinweis mit Datenbank

  const erneut = page.getByRole('button', { name: /Erneut senden/ });
  await expect(erneut).toBeDisabled();
  await page.clock.runFor(60_000);
  await erneut.click();
  await expect.poll(() => otp.length).toBe(2);
  await expect(erneut).toBeDisabled();

  await page.getByRole('link', { name: 'Andere Adresse verwenden' }).click();
  await expect(page.getByLabel('E-Mail-Adresse')).toHaveValue(CARLA);
});

test('nicht eingeladene Adresse sieht dieselbe Bestätigung', async ({ page }) => {
  await authNachbilden(page, { otp: { status: 422, json: { code: 422, error_code: 'otp_disabled', msg: 'Signups not allowed for otp' } } });
  await page.goto('./#/anmelden');
  await page.getByLabel('E-Mail-Adresse').fill('fremd@example.org');
  await page.getByRole('button', { name: 'Anmeldelink senden' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Prüfe dein Postfach');
});

test('Sendesperre je Konto verrät nichts (sieht aus wie gesendet)', async ({ page }) => {
  await authNachbilden(page, { otp: { status: 429, json: { code: 429, error_code: 'over_email_send_rate_limit', msg: 'rate limit' } } });
  await page.goto('./#/anmelden');
  await page.getByLabel('E-Mail-Adresse').fill(CARLA);
  await page.getByRole('button', { name: 'Anmeldelink senden' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Prüfe dein Postfach');
});

test('zu viele Versuche vom Anschluss und Störungen werden gemeldet', async ({ page }) => {
  await authNachbilden(page, { otp: { status: 429, json: { code: 429, error_code: 'over_request_rate_limit', msg: 'rate limit' } } });
  await page.goto('./#/anmelden');
  await page.getByLabel('E-Mail-Adresse').fill(CARLA);
  await page.getByRole('button', { name: 'Anmeldelink senden' }).click();
  await expect(page.getByRole('alert')).toHaveText('Zu viele Versuche. Bitte in einer Minute erneut versuchen.');
  await expect(page).toHaveURL(/#\/anmelden$/);

  await page.unroute('**/auth/v1/otp*');
  await page.route('**/auth/v1/otp*', r => r.fulfill({ status: 500, json: { code: 500, error_code: 'unexpected_failure', msg: 'x' } }));
  await page.getByRole('button', { name: 'Anmeldelink senden' }).click();
  await expect(page.getByRole('alert')).toContainText('konnte nicht angefordert werden');
});

test('ungültige Adresse wird nicht abgeschickt', async ({ page }) => {
  const { otp } = await authNachbilden(page);
  await page.goto('./#/anmelden');
  await page.getByLabel('E-Mail-Adresse').fill('keine-adresse');
  await page.getByRole('button', { name: 'Anmeldelink senden' }).click();
  await expect(page).toHaveURL(/#\/anmelden$/);
  expect(otp).toHaveLength(0);
});

test('Anmeldelink aus der Mail: Token sofort aus der Adresse, Einlösen erst nach Klick', async ({ page }) => {
  const { verify } = await authNachbilden(page);
  await page.goto('./#/anmelden/link?token_hash=hash123&type=email');
  const knopf = page.getByRole('button', { name: 'Jetzt anmelden' });
  await expect(knopf).toBeVisible();
  await expect(page).toHaveURL(/#\/anmelden\/link$/);
  expect(await page.evaluate(() => location.href)).not.toContain('hash123');
  expect(verify).toHaveLength(0); // nur Laden (z. B. Mail-Scanner) löst nichts ein
  await knopf.click();
  await expect(page).toHaveURL(/#\/$/);
  expect(verify[0]).toMatchObject({ token_hash: 'hash123', type: 'email' });
  await expect(page.locator('.person-name')).toContainText(CARLA);
});

test('Einladung aus der Mail annehmen', async ({ page }) => {
  const { verify } = await authNachbilden(page);
  await page.goto('./#/anmelden/link?token_hash=einladung1&type=invite');
  await page.getByRole('button', { name: 'Einladung annehmen' }).click();
  await expect(page).toHaveURL(/#\/$/);
  expect(verify[0]).toMatchObject({ token_hash: 'einladung1', type: 'invite' });
});

test('abgelaufener oder benutzter Link wird erklärt', async ({ page }) => {
  await authNachbilden(page, { verify: { status: 403, json: { code: 403, error_code: 'otp_expired', msg: 'Email link is invalid or has expired' } } });
  await page.goto('./#/anmelden/link?token_hash=alt&type=email');
  await page.getByRole('button', { name: 'Jetzt anmelden' }).click();
  await expect(page.getByRole('alert')).toHaveText('Der Anmeldelink ist abgelaufen oder wurde schon benutzt. Bitte einen neuen anfordern.');
  await page.getByRole('link', { name: 'Neuen Anmeldelink anfordern' }).click();
  await expect(page.getByLabel('E-Mail-Adresse')).toBeVisible();
});

test('Link ohne Token wird als ungültig gemeldet', async ({ page }) => {
  await authNachbilden(page);
  await page.goto('./#/anmelden/link');
  await expect(page.getByRole('alert')).toContainText('hat nicht geklappt');
});

test('Bestätigungsseite ohne Eingabe führt zurück zum Formular', async ({ page }) => {
  await authNachbilden(page);
  await page.goto('./#/anmelden/gesendet');
  await expect(page).toHaveURL(/#\/anmelden$/);
});

test.describe('angemeldet', () => {
  test.beforeEach(async ({ page }) => { await angemeldet(page); });

  test('Kopfzeile zeigt die Person, Abmelden beendet die Sitzung', async ({ page }) => {
    await page.goto('./#/kasse');
    await expect(page.locator('.person-name')).toContainText('Carla Kasse');
    const abmeldung = page.waitForRequest(r => r.url().includes('/auth/v1/logout'));
    await page.getByRole('button', { name: 'Abmelden' }).click();
    const abmeldung_url = (await abmeldung).url();
    await expect(page).toHaveURL(/#\/anmelden$/);
    expect(await page.evaluate(() => localStorage.getItem('sb-beispiel-auth-token'))).toBeNull();
    expect(new URL(abmeldung_url).searchParams.get('scope')).toBe('local');
    await page.goto('./#/kasse');
    await expect(page).toHaveURL(/#\/anmelden$/);
  });

  test('Impressum angemeldet: im App-Rahmen mit Navigation', async ({ page }) => {
    await page.goto('./#/impressum');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Impressum');
    await expect(page.locator('nav.navi')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Zur Anmeldung' })).toHaveCount(0);
  });

  test('Anmeldeseite führt Angemeldete zur Übersicht', async ({ page }) => {
    await page.goto('./#/anmelden');
    await expect(page).toHaveURL(/#\/$/);
  });

  test('mobil: Kürzel in der Kopfzeile, Abmelden unter „Mehr“', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('./');
    await expect(page.getByLabel('Angemeldet als Carla Kasse')).toHaveText('CK');
    await page.getByRole('button', { name: 'Mehr' }).click();
    await page.getByRole('dialog').getByRole('button', { name: /Abmelden/ }).click();
    await expect(page).toHaveURL(/#\/anmelden$/);
  });
});
