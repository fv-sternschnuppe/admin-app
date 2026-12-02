import { expect, test } from '@playwright/test';
import { angemeldet, SUPABASE, vereinNachbilden } from './supabase.js';

/** Kleinstes PNG (1×1) als Beleg */
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==', 'base64');
const KONTEN = [{ id: 'giro', art: 'giro', bezeichnung: 'Girokonto' }, { id: 'bar', art: 'bar', bezeichnung: 'Barkasse' }];
const KATEGORIEN = [
  { id: 'k-verw', name: 'Verwaltung (Porto, Druck)', bereich: 'ideell', richtung: 'ausgabe', schluessel: null, aktiv: true },
  { id: 'k-einkauf', name: 'Wareneinkauf', bereich: 'wirtschaftlich', richtung: 'ausgabe', schluessel: null, aktiv: true },
  { id: 'k-spenden', name: 'Spenden', bereich: 'ideell', richtung: 'einnahme', schluessel: null, aktiv: true },
];
/** Mitglieder (fiktiv, AGENTS.md) */
const MITGLIEDER = [
  ['m-anna', 'Anna', 'Beispiel'], ['m-ben', 'Ben', 'Muster'], ['m-carla', 'Carla', 'Kasse'], ['m-david', 'David', 'Schreiber'], ['m-sonja', 'Sonja', 'Sonnenschein'],
].map(([id, vorname, nachname]) => ({ id, art: 'natuerlich', vorname, nachname, organisation: null, eingetreten_am: '2026-11-22', ausgetreten_am: null, status: 'aktiv' }));
const PFAD = (/** @type {number} */ n) => `auslagen/2027/00000000-0000-4000-8000-${String(n).padStart(12, '0')}.jpg`;
/** @param {Partial<Record<string, any>>} x */
const auslage = x => ({
  id: 'a', fuer_mitglied_id: 'm-carla', fuer_name: null, eingereicht_am: '2027-02-09T17:40:00Z', eingereicht_von_mitglied: 'm-carla', ausgabe_am: '2027-02-09',
  betrag: 850, bezahlt_bei: 'Post-Filiale Wildeshausen', zweck: 'Briefmarken', kategorie_id: 'k-verw', beleg_pfad: PFAD(1), beleg_sha256: 'b'.repeat(64), beleg_art: 'beleg',
  erstattung: 'ueberweisung', iban_kurz: 'DE89 •••• •••• •••• ••30 00', freigegeben_am: null, freigegeben_von: null, abgelehnt_am: null, abgelehnt_von: null,
  ablehnung_grund: null, zurueckgezogen_am: null, erstattet_am: null, buchung_id: null, ...x,
});
const AUSLAGEN = [
  auslage({ id: 'a-carla' }),
  auslage({ id: 'a-sonja', fuer_mitglied_id: 'm-sonja', zweck: 'Zutaten Elterncafé', bezahlt_bei: 'Bäckerei Krümel GmbH', betrag: 1530, kategorie_id: 'k-einkauf', erstattung: 'bar', iban_kurz: null, beleg_pfad: PFAD(2), eingereicht_am: '2027-02-08T10:00:00Z' }),
  auslage({ id: 'a-ben', fuer_mitglied_id: 'm-ben', eingereicht_von_mitglied: 'm-ben', zweck: 'Plakate Sommerfest', bezahlt_bei: 'Druckerei Beispiel', betrag: 2380, beleg_pfad: PFAD(3),
    eingereicht_am: '2027-02-05T10:00:00Z', freigegeben_am: '2027-02-06T09:00:00Z', freigegeben_von: 'm-anna' }),
];

/**
 * Auslagen, Kasse, Mitglieder und Speicher nachbilden; liefert die geschriebenen Anfragen.
 * @param {import('@playwright/test').Page} page
 */
async function auslagenNachbilden(page) {
  /** @type {{ ziel: string, methode: string, inhalt: any }[]} */
  const geschrieben = [];
  await page.route(`${SUPABASE}/rest/v1/konten*`, route => route.fulfill({ json: KONTEN }));
  await page.route(`${SUPABASE}/rest/v1/kategorien*`, route => route.fulfill({ json: KATEGORIEN }));
  await page.route(`${SUPABASE}/rest/v1/auslagen*`, route => route.request().method() === 'HEAD'
    ? route.fulfill({ status: 200, headers: { 'content-range': '*/2', 'access-control-expose-headers': 'content-range' }, body: '' })
    : route.fulfill({ json: AUSLAGEN }));
  await page.route(`${SUPABASE}/rest/v1/auslage_konten*`, route => route.fulfill({ json: [{ iban: 'DE89370400440532013000', kontoinhaber: 'Ben Muster' }] }));
  await page.route(`${SUPABASE}/rest/v1/mitglieder*`, route => {
    if (route.request().method() === 'HEAD') return route.fulfill({ status: 200, headers: { 'content-range': '*/0', 'access-control-expose-headers': 'content-range' }, body: '' });
    const ids = new URL(route.request().url()).searchParams.get('id');
    return route.fulfill({ json: ids ? MITGLIEDER.filter(m => ids.includes(m.id)) : MITGLIEDER });
  });
  await page.route(`${SUPABASE}/storage/v1/object/**`, route => {
    const req = route.request();
    const pfad = new URL(req.url()).pathname.split('/object/belege/')[1] ?? '';
    if (req.method() === 'GET') return route.fulfill({ body: PNG, contentType: 'text/html' });
    if (req.method() === 'DELETE') {
      geschrieben.push({ ziel: 'speicher', methode: 'DELETE', inhalt: req.postDataJSON() });
      return route.fulfill({ json: req.postDataJSON().prefixes.map((/** @type {string} */ name) => ({ name })) });
    }
    const typ = req.postDataBuffer()?.toString('latin1').match(/Content-Type: ([^\r\n]+)/i)?.[1];
    geschrieben.push({ ziel: 'speicher', methode: req.method(), inhalt: { pfad, typ } });
    return route.fulfill({ json: { Key: `belege/${pfad}` } });
  });
  await page.route(`${SUPABASE}/rest/v1/rpc/*`, route => {
    const name = new URL(route.request().url()).pathname.split('/').pop() ?? '';
    const inhalt = route.request().postDataJSON();
    geschrieben.push({ ziel: name, methode: 'POST', inhalt });
    const antwort = { auslage_einreichen: 'a-neu', auslage_erstatten: 'b-neu', auslage_ablehnen: PFAD(2), auslage_zurueckziehen: PFAD(1) }[name];
    return antwort ? route.fulfill({ json: antwort }) : route.fulfill({ status: 204 });
  });
  return geschrieben;
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-02-10T12:00:00+01:00'));
  await vereinNachbilden(page);
});

test('Kasse → Auslagen: offene Anträge, Hinweise zur Freigabe, erstatten (Kassenwart, S1/S4)', async ({ page }) => {
  await angemeldet(page);
  const geschrieben = await auslagenNachbilden(page);
  await page.goto('./#/kasse/auslagen');
  await expect(page.getByRole('link', { name: /Auslagen/ })).toContainText('2 offen');
  const tabelle = page.locator('table.auslagen');
  await expect(tabelle.locator('tbody tr')).toHaveCount(3);
  await expect(tabelle.getByRole('row', { name: /Briefmarken/ })).toContainText('eigener Antrag');
  await expect(tabelle.getByRole('row', { name: /Briefmarken/ })).toContainText('Freigabe durch ein anderes Vorstandsmitglied');
  await expect(tabelle.getByRole('row', { name: /Zutaten/ })).toContainText('Helfer · erfasst von Carla Kasse');
  await expect(tabelle.getByRole('row', { name: /Zutaten/ })).toContainText('Freigabe nicht durch die erfassende Person');
  await expect(tabelle.getByRole('row', { name: /Plakate/ })).toContainText('freigegeben');
  await expect(tabelle.getByRole('row', { name: /Plakate/ })).toContainText('selbst eingereicht');
  await expect(page.locator('.kachel').filter({ hasText: 'Zur Freigabe' })).toContainText('23,80 € · davon 2 von mir');
  await tabelle.getByRole('row', { name: /Plakate/ }).getByRole('link', { name: 'Erstatten …' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Auslage: Plakate Sommerfest');
  await expect(page.getByText(/23.02.2027|06.02.2027 von Anna Beispiel/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Freigeben' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Erstatten …' }).click();
  const d = page.getByRole('dialog', { name: 'Auslage erstatten' });
  await expect(d).toContainText('DE89 3704 0044 0532 0130 00');
  await expect(d.getByLabel('Konto')).toHaveValue('giro');
  await expect(d.getByLabel('Kategorie')).toHaveValue('k-verw');
  await expect(d).toContainText('Gegenpartei „Ben Muster (Auslagenersatz)“');
  await d.getByRole('button', { name: 'Erstattet – buchen' }).click();
  await expect(page).toHaveURL(/#\/kasse\/buchung\/b-neu$/);
  expect(geschrieben).toContainEqual({ ziel: 'auslage_erstatten', methode: 'POST', inhalt: { auslage: 'a-ben', konto: 'giro', datum: '2027-02-10', kategorie: 'k-verw' } });
});

test('Freigeben und ablehnen durch ein anderes Vorstandsmitglied (Vorsitz, S3)', async ({ page }) => {
  await angemeldet(page, 'anna.beispiel@example.org', 'vorsitz');
  const geschrieben = await auslagenNachbilden(page);
  await page.goto('./#/kasse/auslage/a-carla');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Auslage: Briefmarken');
  await expect(page.getByRole('img', { name: 'Vorschau Beleg 1' })).toBeVisible();
  await expect(page.getByText('Überweisung an Carla Kasse · DE89 •••• •••• •••• ••30 00')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Erstatten …' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Freigeben' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Freigegeben.' })).toBeVisible();
  expect(geschrieben).toContainEqual({ ziel: 'auslage_freigeben', methode: 'POST', inhalt: { auslage: 'a-carla' } });
  await page.goto('./#/kasse/auslage/a-sonja');
  await page.getByRole('button', { name: 'Ablehnen …' }).click();
  const d = page.getByRole('dialog', { name: 'Antrag ablehnen' });
  await expect(d.getByRole('button', { name: 'Ablehnen' })).toBeDisabled();
  await d.getByLabel('Grund').fill('ohne Bezug zum Verein');
  await d.getByRole('button', { name: 'Ablehnen' }).click();
  await expect(d).toBeHidden();
  expect(geschrieben).toContainEqual({ ziel: 'auslage_ablehnen', methode: 'POST', inhalt: { auslage: 'a-sonja', grund: 'ohne Bezug zum Verein' } });
  expect(geschrieben).toContainEqual({ ziel: 'speicher', methode: 'DELETE', inhalt: { prefixes: [PFAD(2)] } });
});

test('Auslage einreichen: Beleg Pflicht, IBAN geprüft, für mich (Vorsitz, S2)', async ({ page }) => {
  await angemeldet(page, 'anna.beispiel@example.org', 'vorsitz');
  const geschrieben = await auslagenNachbilden(page);
  await page.goto('./#/kasse/auslagen');
  await page.getByRole('button', { name: 'Auslage einreichen' }).first().click();
  const d = page.getByRole('dialog', { name: 'Auslage einreichen' });
  await expect(d.getByLabel('Kontoinhaber')).toHaveValue('Anna Beispiel');
  await d.getByRole('button', { name: 'Einreichen' }).click();
  await expect(d.getByText('Bitte den Betrag angeben.')).toBeVisible();
  await expect(d.getByText('Bitte einen Beleg anhängen – ohne Quittung einen Eigenbeleg.')).toBeVisible();
  await expect(d.getByLabel('Kategorie').locator('option')).toHaveText(['weiß nicht', 'Verwaltung (Porto, Druck)', 'Wareneinkauf']);
  await d.getByLabel('Betrag').fill('12,40');
  await d.getByLabel('Bezahlt bei').fill('Papeterie Beispiel');
  await d.getByLabel('Wofür').fill('Briefumschläge');
  await d.getByLabel('Kategorie').selectOption('k-verw');
  await d.getByLabel('IBAN').fill('DE89370400440532013001');
  await d.getByLabel('Datei wählen').setInputFiles({ name: 'quittung.png', mimeType: 'image/png', buffer: PNG });
  await d.getByLabel(/Vorschau geprüft/).check();
  await d.getByRole('button', { name: 'Einreichen' }).click();
  await expect(d.getByText('Die IBAN ist nicht gültig (Prüfziffer).')).toBeVisible();
  await d.getByLabel('IBAN').fill('DE89 3704 0044 0532 0130 00');
  await d.getByRole('button', { name: 'Einreichen' }).click();
  await expect(d).toBeHidden();
  const hoch = geschrieben.find(g => g.ziel === 'speicher' && g.methode === 'POST')?.inhalt;
  expect(hoch.pfad).toMatch(/^auslagen\/2027\/[0-9a-f-]{36}\.jpg$/);
  expect(geschrieben.find(g => g.ziel === 'auslage_einreichen')?.inhalt).toEqual({
    fuer_mitglied: null, fuer_name: null, ausgabe_am: '2027-02-10', betrag: 1240, bezahlt_bei: 'Papeterie Beispiel', zweck: 'Briefumschläge', kategorie: 'k-verw',
    beleg_pfad: hoch.pfad, beleg_sha256: expect.stringMatching(/^[0-9a-f]{64}$/), beleg_art: 'beleg', erstattung: 'ueberweisung', iban: 'DE89370400440532013000', kontoinhaber: 'Anna Beispiel',
  });
  await expect(page.getByRole('status').filter({ hasText: 'Eingereicht' })).toBeVisible();
});

test('Auslage für eine andere Person, bar; für ein Mitglied (Kassenwart)', async ({ page }) => {
  await angemeldet(page);
  const geschrieben = await auslagenNachbilden(page);
  await page.goto('./#/kasse/auslagen');
  await page.getByRole('button', { name: 'Auslage einreichen' }).first().click();
  const d = page.getByRole('dialog', { name: 'Auslage einreichen' });
  await d.getByText('für eine andere Person (Helfer, Papierantrag)').click();
  await d.getByRole('button', { name: 'Einreichen' }).click();
  await expect(d.getByText('Bitte angeben, für wen.')).toBeVisible();
  await d.getByLabel(/^Name/).fill('Klara Krümel');
  await d.getByText('bar aus der Barkasse').click();
  await expect(d.getByLabel('IBAN')).toHaveCount(0);
  await d.getByLabel('Betrag').fill('9,90');
  await d.getByLabel('Bezahlt bei').fill('Bäckerei Krümel GmbH');
  await d.getByLabel('Wofür').fill('Zutaten Sommerfest');
  await d.getByLabel('Datei wählen').setInputFiles({ name: 'q.png', mimeType: 'image/png', buffer: PNG });
  await d.getByLabel(/Vorschau geprüft/).check();
  await d.getByRole('button', { name: 'Einreichen' }).click();
  await expect(d).toBeHidden();
  expect(geschrieben.find(g => g.ziel === 'auslage_einreichen')?.inhalt).toMatchObject({ fuer_mitglied: null, fuer_name: 'Klara Krümel', erstattung: 'bar', iban: null, kontoinhaber: null, kategorie: null });
  // für ein Mitglied
  await page.getByRole('button', { name: 'Auslage einreichen' }).first().click();
  const d2 = page.getByRole('dialog', { name: 'Auslage einreichen' });
  await d2.getByText('für ein Mitglied (Helfer)').click();
  await expect(d2.getByLabel('Mitglied').locator('option')).toContainText(['Sonja Sonnenschein']);
  await expect(d2.getByLabel('Mitglied').locator('option')).not.toContainText(['Carla Kasse']);
});

test('Zurückziehen nur durch die erfassende Person; mobil „Meine Auslagen“ (S5)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await angemeldet(page);
  const geschrieben = await auslagenNachbilden(page);
  await page.goto('./#/kasse/auslagen');
  await expect(page.getByRole('heading', { name: 'Meine Auslagen' })).toBeVisible();
  const karten = page.locator('.nur-schmal .mkarte');
  await expect(karten).toHaveCount(2);
  await expect(karten.first()).toContainText('wartet auf Freigabe');
  await karten.first().getByRole('link', { name: 'Briefmarken' }).click();
  await page.getByRole('button', { name: 'Zurückziehen' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Zurückgezogen.' })).toBeVisible();
  expect(geschrieben).toContainEqual({ ziel: 'auslage_zurueckziehen', methode: 'POST', inhalt: { auslage: 'a-carla' } });
  expect(geschrieben).toContainEqual({ ziel: 'speicher', methode: 'DELETE', inhalt: { prefixes: [PFAD(1)] } });
});

test('Schriftwart: kein Erstatten, Freigabe des Kassenwart-Antrags möglich', async ({ page }) => {
  await angemeldet(page, 'david.schreiber@example.org', 'schriftwart');
  await auslagenNachbilden(page);
  await page.goto('./#/kasse/auslagen');
  await expect(page.locator('table.auslagen').getByRole('link', { name: 'Erstatten …' })).toHaveCount(0);
  await page.goto('./#/kasse/auslage/a-ben');
  await expect(page.getByRole('button', { name: 'Erstatten …' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Freigeben' })).toHaveCount(0);
});
