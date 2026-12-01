import { expect, test } from '@playwright/test';
import { angemeldet, mindestbeitragNachbilden, SUPABASE, vereinNachbilden } from './supabase.js';

/** Online-Antrag mit Mandat (Mockup B5, S13/S14; fiktiv, Test-IBAN, Test-Gläubiger-ID) */
const ANTRAG = {
  id: 'a-online', art: 'natuerlich', vorname: 'Sonja', nachname: 'Sonnenschein', organisation: null, ansprechperson: null, strasse: 'Sonnenallee 1',
  plz: '27793', ort: 'Wildeshausen', email: 'sonja.sonnenschein@example.org', telefon: null, volljaehrig: true, eingetreten_am: null, ausgetreten_am: null,
  aemter: [], status: 'aufgenommen', antrag_am: '2026-12-01', antrag_form: 'online', datenschutzhinweis: true, satzung_anerkannt: true,
  beschluss_am: '2026-12-10', beschluss_form: 'sitzung', ausgehaendigt_am: null, aushaendigung_art: null, antrag_beitrag: 2400,
};
const MANDAT = {
  id: 'ma-online', mitglied_id: 'a-online', referenz: 'FVS-2026-0007', form: 'online', kontoinhaber: 'Sonja Sonnenschein', iban_kurz: 'DE12 •••• •••• •••• ••98 90',
  erteilt_am: '2026-12-01', online_nachweis: { zeitpunkt: '2026-12-01T13:32:00Z', fassung: 1, erklaerung: 'kontoinhaber_oder_verfuegungsberechtigt' },
  gueltig_ab: null, letzter_einzug: null, beendet_am: null, ende_grund: null, erfasst_am: '2026-12-01T13:32:00Z', erfasst_von_mitglied: null,
};

/**
 * Antrag, Mandat und Vereinsdaten nachbilden.
 * @param {import('@playwright/test').Page} page
 * @param {{ konten?: any[] }} [o]
 */
async function nachbilden(page, o = {}) {
  await page.route(`${SUPABASE}/rest/v1/mitglieder*`, route => {
    const req = route.request();
    if (req.method() === 'HEAD') return route.fulfill({ status: 200, headers: { 'content-range': '*/1', 'access-control-expose-headers': 'content-range' }, body: '' });
    return route.fulfill({ json: [ANTRAG] });
  });
  await page.route(`${SUPABASE}/rest/v1/audit_log*`, route => route.fulfill({ json: [] }));
  await page.route(`${SUPABASE}/rest/v1/mandate*`, route => route.fulfill({ json: [MANDAT] }));
  await page.route(`${SUPABASE}/rest/v1/vorabinformationen*`, route => route.fulfill({ json: [] }));
  await page.route(`${SUPABASE}/rest/v1/mandat_konten*`, route => route.fulfill({ json: o.konten ?? [] }));
  await page.route(`${SUPABASE}/rest/v1/verein_intern*`, route => route.fulfill({ json: [{ iban: 'DE02120300000000202051', kontoinhaber: null, kreditinstitut: null, glaeubiger_id: 'DE98ZZZ09999999999' }] }));
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-15T12:00:00+01:00'));
  await vereinNachbilden(page);
  await mindestbeitragNachbilden(page);
});

test('Aufnahme: Online-Antrag mit Lastschriftmandat – Schriftwart sieht die IBAN gekürzt', async ({ page }) => {
  await angemeldet(page, 'david.schreiber@example.org', 'schriftwart');
  await nachbilden(page);
  await page.goto('./#/mitglieder/aufnahme/a-online');
  const box = page.getByRole('region', { name: 'Lastschriftmandat' });
  await expect(box).toContainText('Sonja Sonnenschein');
  await expect(box).toContainText('DE12 •••• •••• •••• ••98 90');
  await expect(box).toContainText('vollständig nur für den Kassenwart');
  await expect(box).toContainText('01.12.2026, 14:32 · Online-Formular');
  await expect(box).toContainText('Mandatstext Fassung 1');
  await expect(box).toContainText('mit der Aushändigung der Aufnahmebestätigung; Mandatsreferenz FVS-2026-0007');
  await expect(box).toContainText('Bei Ablehnung oder Rückzug wird die Bankverbindung mit dem Antrag gelöscht.');
});

test('Aufnahme: Kassenwart sieht die vollständige IBAN', async ({ page }) => {
  await angemeldet(page);
  await nachbilden(page, { konten: [{ mandat_id: 'ma-online', iban: 'DE12500105170648489890' }] });
  await page.goto('./#/mitglieder/aufnahme/a-online');
  await expect(page.getByRole('region', { name: 'Lastschriftmandat' })).toContainText('DE12 5001 0517 0648 4898 90');
});

test('Aufnahmebestätigung mit Mandatsreferenz und Vorabinformation (Mockup B5, S14)', async ({ page }) => {
  await angemeldet(page, 'anna.beispiel@example.org', 'vorsitz');
  await nachbilden(page);
  await page.goto('./#/mitglieder/aufnahme/a-online/bestaetigung');
  const brief = page.getByRole('article', { name: 'Bestätigung der Aufnahme' });
  await expect(brief).toContainText('Ihr Beitrag beträgt 24,00 € je Beitragsjahr. Sie haben uns ein SEPA-Lastschriftmandat erteilt:');
  await expect(brief).toContainText('DE98ZZZ09999999999');
  await expect(brief).toContainText('FVS-2026-0007');
  await expect(brief).toContainText('Sonja Sonnenschein · DE12 •••• •••• •••• ••98 90');
  // Aushändigung am 15.12.2026: frühestens 14 Tage danach → 01.01.2027
  await expect(brief).toContainText('24,00 € erstmals am 01.01.2027, danach jährlich zum 1. Januar');
  await expect(brief).toContainText('Diese Mitteilung ist die Vorabinformation zur Lastschrift.');
  await expect(brief).not.toContainText('Ihren Beitrag und den Monat des Einzugs teilen wir Ihnen gesondert mit.');
});
