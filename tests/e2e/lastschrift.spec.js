import { expect, test } from '@playwright/test';
import { angemeldet, mindestbeitragNachbilden, mitgliederNachbilden, SUPABASE, vereinNachbilden } from './supabase.js';

/** Beispiel wie Mockup B5 (fiktiv, Stichtag 10.02.2027, offizielle Test-IBANs, Test-Gläubiger-ID) */
const BANK = { iban: 'DE02120300000000202051', kontoinhaber: null, kreditinstitut: 'Beispielbank Wildeshausen', glaeubiger_id: 'DE98ZZZ09999999999' };
/** @param {Partial<Record<string, any>>} x */
const mandat = x => ({
  id: 'ma-1', mitglied_id: 'm-emil', referenz: 'FVS-2027-0003', form: 'papier', kontoinhaber: 'Emil Regenbogen', iban_kurz: 'DE89 •••• •••• •••• ••30 00',
  erteilt_am: '2027-02-08', online_nachweis: null, gueltig_ab: '2027-02-09', letzter_einzug: null, beendet_am: null, ende_grund: null,
  erfasst_am: '2027-02-09T18:05:00Z', erfasst_von_mitglied: 'm-carla', ...x,
});
const VORAB = [{ id: 'v-1', mandat_id: 'ma-1', betrag: 1200, einzugsmonat: 11, erster_einzug: '2027-11-01', mitgeteilt_am: '2027-02-08', form: 'mandat', erfasst_am: '2027-02-09T18:05:00Z' }];

/**
 * Tabellen und Funktionen nachbilden; liefert die geschriebenen Anfragen.
 * @param {import('@playwright/test').Page} page
 * @param {{ mandate?: any[], vorab?: any[], konten?: any[], bank?: any }} [o]
 */
async function nachbilden(page, o = {}) {
  /** @type {{ ziel: string, methode: string, url: string, inhalt: any }[]} */
  const geschrieben = [];
  const daten = /** @type {Record<string, any[]>} */ ({
    mandate: o.mandate ?? [], vorabinformationen: o.vorab ?? [], mandat_konten: o.konten ?? [],
    beitraege: [], nachlaesse: [], sollstellungen: [], zahlungen: [], mahnungen: [],
  });
  for (const t of Object.keys(daten)) {
    await page.route(`${SUPABASE}/rest/v1/${t}*`, route => {
      const req = route.request();
      if (req.method() === 'GET') return route.fulfill({ json: daten[t] });
      geschrieben.push({ ziel: t, methode: req.method(), url: req.url(), inhalt: req.postDataJSON() });
      return route.fulfill({ json: [{ id: 'ma-1' }] });
    });
  }
  await page.route(`${SUPABASE}/rest/v1/verein_intern*`, route => {
    const req = route.request();
    if (req.method() === 'GET') return route.fulfill({ json: [o.bank ?? BANK] });
    geschrieben.push({ ziel: 'verein_intern', methode: req.method(), url: req.url(), inhalt: req.postDataJSON() });
    return route.fulfill({ json: [{ id: 1 }] });
  });
  await page.route(`${SUPABASE}/rest/v1/rpc/*`, route => {
    const req = route.request();
    const name = new URL(req.url()).pathname.split('/').pop() ?? '';
    geschrieben.push({ ziel: name, methode: 'POST', url: req.url(), inhalt: req.postDataJSON() });
    if (name === 'mandatsreferenz_reservieren') return route.fulfill({ json: 'FVS-2027-0004' });
    // nach dem Erfassen liefert die Tabelle das neue Mandat
    daten.mandate = [mandat({ id: 'ma-neu', referenz: 'FVS-2027-0004', erteilt_am: '2027-02-09', gueltig_ab: '2027-02-10' })];
    daten.mandat_konten = [{ mandat_id: 'ma-neu', iban: 'DE89370400440532013000' }];
    return route.fulfill({ json: 'ma-neu' });
  });
  return geschrieben;
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-02-10T12:00:00+01:00'));
  await vereinNachbilden(page);
  await mindestbeitragNachbilden(page);
});

test('Einstellungen → Verein: Bankverbindung und Gläubiger-ID ansehen und ändern (Prüfziffer)', async ({ page }) => {
  await angemeldet(page);
  const geschrieben = await nachbilden(page);
  await page.goto('./#/einstellungen');
  await page.getByRole('navigation', { name: 'Einstellungen' }).getByRole('link', { name: 'Verein' }).click();
  await expect(page).toHaveURL(/#\/einstellungen\/verein$/);
  const bank = page.getByRole('region', { name: 'Bankverbindung des Vereins' });
  await expect(bank).toContainText('DE02 1203 0000 0000 2020 51');
  await expect(bank).toContainText('Name des Vereins');
  const sepa = page.getByRole('region', { name: 'SEPA-Lastschrift' });
  await expect(sepa).toContainText('DE98ZZZ09999999999');
  await expect(sepa).toContainText('bereit');
  await sepa.getByRole('button', { name: 'Bearbeiten' }).click();
  const dialog = page.getByRole('dialog', { name: 'Bankverbindung und Lastschrift' });
  await dialog.getByLabel('IBAN').fill('DE02 1203 0000 0000 2020 15');
  await expect(dialog).toContainText('Die Prüfziffer passt nicht');
  await expect(dialog.getByRole('button', { name: 'Speichern' })).toBeDisabled();
  await dialog.getByLabel('IBAN').fill('de02 1203 0000 0000 2020 51');
  await dialog.getByLabel('Gläubiger-ID').fill('de98 zzz0 9999 9999 99');
  await dialog.getByRole('button', { name: 'Speichern' }).click();
  await expect(dialog).toBeHidden();
  const patch = geschrieben.find(g => g.ziel === 'verein_intern');
  expect(patch?.inhalt).toEqual({ kontoinhaber: null, iban: 'DE02120300000000202051', kreditinstitut: 'Beispielbank Wildeshausen', glaeubiger_id: 'DE98ZZZ09999999999' });
});

test('Einstellungen ohne Gläubiger-ID: Lastschrift noch nicht möglich; Schriftwart ändert nicht', async ({ page }) => {
  await angemeldet(page, 'david.schreiber@example.org', 'schriftwart');
  await nachbilden(page, { bank: { ...BANK, glaeubiger_id: null } });
  await page.goto('./#/einstellungen/verein');
  const sepa = page.getByRole('region', { name: 'SEPA-Lastschrift' });
  await expect(sepa).toContainText('noch nicht eingetragen');
  await expect(sepa).toContainText('noch nicht');
  await expect(sepa).toContainText('Deutschen Bundesbank');
  await expect(page.getByRole('button', { name: 'Bearbeiten' })).toHaveCount(0);
});

test('Kassenwart: Mitglied ohne Mandat – Formular drucken, Mandat erfassen mit reservierter Referenz', async ({ page }) => {
  await angemeldet(page);
  await mitgliederNachbilden(page);
  const geschrieben = await nachbilden(page);
  await page.goto('./#/mitglieder/m-emil');
  const box = page.locator('.mandat-am-mitglied');
  await expect(box).toContainText('Überweisung');
  await expect(box).toContainText('kein Lastschriftmandat');
  await expect(box.getByRole('link', { name: 'Mandatsformular drucken' })).toHaveAttribute('href', '#/mitglieder/m-emil/mandat');
  await box.getByRole('button', { name: 'Mandat erfassen' }).click();
  const dialog = page.getByRole('dialog', { name: 'Lastschriftmandat erfassen' });
  await expect(dialog).toContainText('FVS-2027-0004');
  await expect(dialog).toContainText('Beitrag 12,00 € · Einzug im November');
  await expect(dialog).toContainText('Erster Einzug 01.11.2027 · 12,00 €');
  await expect(dialog.getByLabel('Kontoinhaber')).toHaveValue('Emil Regenbogen');
  await dialog.getByLabel('IBAN').fill('DE89 3704 0044 0532 0130 01');
  await expect(dialog).toContainText('Die Prüfziffer passt nicht');
  await dialog.getByLabel('IBAN').fill('DE89 3704 0044 0532 0130 00');
  await expect(dialog).toContainText('Prüfziffer stimmt');
  await dialog.getByLabel('Unterschrieben am').fill('2027-02-09');
  await expect(dialog.getByRole('button', { name: 'Mandat speichern' })).toBeDisabled();
  await dialog.getByLabel('liegt unterschrieben vor').check();
  await dialog.getByRole('button', { name: 'Mandat speichern' }).click();
  await expect(dialog).toBeHidden();
  const rpc = geschrieben.find(g => g.ziel === 'mandat_erfassen');
  expect(rpc?.inhalt).toEqual({ mitglied: 'm-emil', kontoinhaber: 'Emil Regenbogen', iban: 'DE89370400440532013000', erteilt_am: '2027-02-09', ersetzen: false, referenz: 'FVS-2027-0004' });
  await expect(box).toContainText('Mandat FVS-2027-0004 erfasst.');
  await expect(box).toContainText('SEPA-Lastschrift');
  await expect(box).toContainText('DE89 3704 0044 0532 0130 00');
});

test('Kassenwart: Mandat mit voller IBAN, Vorabinformation; beenden mit Grund', async ({ page }) => {
  await angemeldet(page);
  await mitgliederNachbilden(page);
  const geschrieben = await nachbilden(page, { mandate: [mandat({})], vorab: VORAB, konten: [{ mandat_id: 'ma-1', iban: 'DE89370400440532013000' }] });
  await page.goto('./#/mitglieder/m-emil');
  const box = page.locator('.mandat-am-mitglied');
  await expect(box).toContainText('FVS-2027-0003');
  await expect(box).toContainText('DE89 3704 0044 0532 0130 00');
  await expect(box).toContainText('08.02.2027 · Original liegt vor');
  await expect(box).toContainText('erfasst von Carla Kasse am 09.02.2027');
  await expect(box).toContainText('12,00 € jährlich zum 01.11. – mit dem Mandat mitgeteilt');
  await expect(box).toContainText('noch keiner · erster Einzug 01.11.2027');
  await expect(box.getByRole('link', { name: 'Mandatsformular drucken' })).toHaveCount(0);
  await box.getByRole('button', { name: 'Mandat beenden' }).click();
  const dialog = page.getByRole('dialog', { name: 'Mandat beenden' });
  await dialog.getByLabel('Beendet am').fill('2027-02-11');
  await expect(dialog).toContainText('Das Datum liegt in der Zukunft.');
  await dialog.getByLabel('Beendet am').fill('2027-02-10');
  await dialog.getByLabel('Grund').selectOption('konto_erloschen');
  await dialog.getByRole('button', { name: 'Mandat beenden' }).click();
  await expect(dialog).toBeHidden();
  const patch = geschrieben.find(g => g.ziel === 'mandate' && g.methode === 'PATCH');
  expect(patch?.inhalt).toEqual({ beendet_am: '2027-02-10', ende_grund: 'konto_erloschen' });
  expect(patch?.url).toContain('id=eq.ma-1');
});

test('Kassenwart: Unterschrift zu knapp vor dem Einzug – Hinweis', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-10-25T12:00:00+02:00'));
  await angemeldet(page);
  await mitgliederNachbilden(page);
  await nachbilden(page, { mandate: [mandat({ erteilt_am: '2027-10-24', gueltig_ab: '2027-10-25' })], vorab: [{ ...VORAB[0], mitgeteilt_am: '2027-10-24' }] });
  await page.goto('./#/mitglieder/m-emil');
  await expect(page.locator('.mandat-am-mitglied')).toContainText('Unterschrieben am 24.10.2027 – weniger als 14 Tage vor dem Einzug am 01.11.2027');
  await expect(page.locator('.mandat-am-mitglied')).toContainText('Ab dem nächsten Einzug am 01.11.2028 per Lastschrift.');
});

test('Vorsitz: gekürzte IBAN, Mandat verfallen nur als Hinweis, frühere Mandate, keine Aktionen', async ({ page }) => {
  await angemeldet(page, 'anna.beispiel@example.org', 'vorsitz');
  await mitgliederNachbilden(page);
  await nachbilden(page, {
    mandate: [
      mandat({ referenz: 'FVS-2023-0002', erteilt_am: '2023-10-20', gueltig_ab: '2023-10-21', letzter_einzug: '2023-11-01' }),
      mandat({ id: 'ma-0', referenz: 'FVS-2023-0001', iban_kurz: 'DE12 •••• •••• •••• ••98 90', erteilt_am: '2023-03-01', gueltig_ab: '2023-03-02', beendet_am: '2023-10-21', ende_grund: 'ersetzt' }),
    ],
  });
  await page.goto('./#/mitglieder/m-emil');
  const box = page.locator('.mandat-am-mitglied');
  await expect(box).toContainText('Mandat verfallen:');
  await expect(box).toContainText('seit 01.11.2023 mehr als 36 Monate ohne Lastschrift');
  await expect(box).toContainText('DE89 •••• •••• •••• ••30 00');
  await expect(box).toContainText('vollständig nur für den Kassenwart');
  await expect(box.locator('table')).toContainText('FVS-2023-0001');
  await expect(box.locator('table')).toContainText('ersetzt (neue Kontoverbindung)');
  await expect(box.getByRole('button')).toHaveCount(0);
  await expect(box).toContainText('Mandate erfassen und beenden kann nur der Kassenwart.');
});

test('Mandatsformular: Gläubiger-ID, reservierte Referenz, Vorabinformation; nur Kassenwart', async ({ page }) => {
  await angemeldet(page);
  await mitgliederNachbilden(page);
  const geschrieben = await nachbilden(page);
  await page.goto('./#/mitglieder/m-emil/mandat');
  const formular = page.getByRole('article', { name: 'SEPA-Lastschriftmandat' });
  await expect(formular).toContainText('DE98ZZZ09999999999');
  await expect(formular).toContainText('FVS-2027-0004');
  await expect(formular).toContainText('Eingezogen wird der Mitgliedsbeitrag für Emil Regenbogen von 12,00 € jährlich zum 1. November');
  await expect(formular).toContainText('erstmals am 01.11.2027');
  await expect(formular).toContainText('Regenbogenweg 7, 27793 Wildeshausen');
  expect(geschrieben.filter(g => g.ziel === 'mandatsreferenz_reservieren')).toHaveLength(1);
  await page.getByRole('link', { name: 'Zurück zum Mitglied' }).click();
  await expect(page).toHaveURL(/#\/mitglieder\/m-emil$/);
});

test('Mandatsformular: ohne Gläubiger-ID bzw. ohne Recht nicht', async ({ page }) => {
  await angemeldet(page, 'anna.beispiel@example.org', 'vorsitz');
  await mitgliederNachbilden(page);
  await nachbilden(page);
  await page.goto('./#/mitglieder/m-emil/mandat');
  await expect(page.getByText('Mandatsformulare druckt nur der Kassenwart.')).toBeVisible();
});
