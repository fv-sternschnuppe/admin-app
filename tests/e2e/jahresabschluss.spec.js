import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { angemeldet, mitgliederNachbilden, SUPABASE, vereinNachbilden } from './supabase.js';

/** Beispiel wie Mockup K6 (fiktiv, Geschäftsjahr 2027, heute 15.01.2028) */
const KONTEN = [
  { id: 'giro', art: 'giro', bezeichnung: 'Girokonto', anfangsbestand: 102000, stichtag: '2027-01-01', hinweis: null, eingerichtet_am: '2027-01-01T10:00:00Z' },
  { id: 'bar', art: 'bar', bezeichnung: 'Barkasse', anfangsbestand: 4110, stichtag: '2027-01-01', hinweis: 'verwahrt vom Kassenwart', eingerichtet_am: '2027-01-01T10:00:00Z' },
];
const KATEGORIEN = [
  { id: 'k1', name: 'Mitgliedsbeiträge', bereich: 'ideell', richtung: 'beide', schluessel: 'mitgliedsbeitraege', aktiv: true },
  { id: 'k2', name: 'Spenden', bereich: 'ideell', richtung: 'einnahme', schluessel: null, aktiv: true },
  { id: 'k3', name: 'Anschaffungen für die Kita', bereich: 'ideell', richtung: 'ausgabe', schluessel: null, aktiv: true },
];
/** @param {Partial<Record<string, any>>} x */
const buchung = x => ({
  id: 'b', nummer: '2027-0001', jahr: 2027, datum: '2027-02-01', konto_id: 'giro', betrag: 100, art: 'einnahme', kategorie_id: 'k2', gegenpartei: 'X', text: 'Y',
  mitglied_id: null, zahlung_id: null, lauf_id: null, lastschrift_id: null, umbuchung_id: null, storno_von: null, storno_grund: null,
  erfasst_am: '2027-02-09T18:00:00Z', erfasst_von_mitglied: 'm-carla', ...x,
});
const BUCHUNGEN = [
  buchung({ id: 'b2', nummer: '2027-0002', datum: '2027-03-01', betrag: -132400, art: 'ausgabe', kategorie_id: 'k3', gegenpartei: 'Turnhallen-Bedarf Beispiel', text: 'Bewegungsbaustelle' }),
  buchung({ id: 'b1', nummer: '2027-0001', datum: '2027-02-03', betrag: 15000, gegenpartei: 'Bäckerei Krümel GmbH', text: 'Spende für das Sommerfest' }),
];
const RECHNUNG = {
  jahr: 2027,
  konten: [
    { id: 'giro', bezeichnung: 'Girokonto', art: 'giro', anfang_am: '2027-01-01', anfang: 102000, einnahmen: 324000, ausgaben: -194650, umbuchungen: 30000, ende: 261350 },
    { id: 'bar', bezeichnung: 'Barkasse', art: 'bar', anfang_am: '2027-01-01', anfang: 4110, einnahmen: 61240, ausgaben: -18630, umbuchungen: -30000, ende: 16720 },
  ],
  kategorien: [
    { id: 'k1', name: 'Mitgliedsbeiträge', bereich: 'ideell', einnahmen: 144000, ausgaben: 0 },
    { id: 'k2', name: 'Spenden', bereich: 'ideell', einnahmen: 180000, ausgaben: 0 },
    { id: 'k3', name: 'Anschaffungen für die Kita', bereich: 'ideell', einnahmen: 0, ausgaben: -132400 },
    { id: 'k4', name: 'Weiterleitung an den Träger', bereich: 'ideell', einnahmen: 0, ausgaben: -50000 },
    { id: 'k5', name: 'Verwaltung (Porto, Druck)', bereich: 'ideell', einnahmen: 0, ausgaben: -9850 },
    { id: 'k6', name: 'Bankgebühren', bereich: 'ideell', einnahmen: 0, ausgaben: -2400 },
    { id: 'k7', name: 'Verkauf (Kuchen, Getränke)', bereich: 'wirtschaftlich', einnahmen: 61240, ausgaben: 0 },
    { id: 'k8', name: 'Wareneinkauf', bereich: 'wirtschaftlich', einnahmen: 0, ausgaben: -18630 },
  ],
  zweckbindungen: [
    { id: 'z1', bezeichnung: 'Bewegungsbaustelle für die Igelgruppe', art: 'beschluss', seit: '2027-01-15', buchung_nummer: null, rest: 58600 },
    { id: 'z2', bezeichnung: 'Sommerfest 2027', art: 'spende', seit: '2027-02-03', buchung_nummer: '2027-0001', rest: 15000 },
  ],
};
/** @param {Partial<Record<string, any>>} x */
const abschluss = x => ({
  id: 'a1', jahr: 2027, abgeschlossen_am: '2028-01-15T10:00:00Z', abgeschlossen_von_mitglied: 'm-carla', oeffnen_grund: null, oeffnen_beantragt_am: null,
  oeffnen_beantragt_von_mitglied: null, wiedergeoeffnet_am: null, wiedergeoeffnet_von_mitglied: null, ...x,
});
const ZAHL = (/** @type {number} */ n) => ({ status: 200, headers: { 'content-range': `*/${n}`, 'access-control-expose-headers': 'content-range' }, body: '' });

/**
 * Kasse und Jahresabschluss nachbilden; liefert die Aufrufe der Funktionen.
 * @param {import('@playwright/test').Page} page
 * @param {{ abschluesse?: any[], belege?: any[], offeneAuslagen?: number }} [o]
 */
async function jahrNachbilden(page, o = {}) {
  /** @type {{ name: string, inhalt: any }[]} */
  const aufrufe = [];
  const abschluesse = o.abschluesse ?? [];
  await mitgliederNachbilden(page);
  await page.route(`${SUPABASE}/rest/v1/konten*`, route => route.fulfill({ json: KONTEN }));
  await page.route(`${SUPABASE}/rest/v1/kategorien*`, route => route.fulfill({ json: KATEGORIEN }));
  await page.route(`${SUPABASE}/rest/v1/kontostaende*`, route => route.fulfill({ json: [{ konto_id: 'giro', stand: 261350 }, { konto_id: 'bar', stand: 16720 }] }));
  await page.route(`${SUPABASE}/rest/v1/buchungen*`, route => {
    const p = new URL(route.request().url()).searchParams;
    if (p.get('jahr')?.startsWith('gt.') || p.get('jahr') === 'eq.2028') return route.fulfill({ json: [] });
    const id = p.get('id')?.replace(/^eq\./, '');
    return route.fulfill({ json: id ? BUCHUNGEN.filter(b => b.id === id) : BUCHUNGEN });
  });
  await page.route(`${SUPABASE}/rest/v1/belege*`, route => {
    if (route.request().method() === 'HEAD') return route.fulfill(ZAHL(0));
    const ids = new URL(route.request().url()).searchParams.get('buchung_id');
    const belege = o.belege ?? [{ id: 'bl1', buchung_id: 'b2', pfad: '2027/00000000-0000-4000-8000-000000000001.jpg', rueckzug_freigegeben_am: null, rueckzug_beantragt_am: null }];
    return route.fulfill({ json: ids ? belege.filter(b => ids.includes(b.buchung_id)) : belege.map(b => ({ ...b, buchungen: { jahr: 2027 } })) });
  });
  await page.route(`${SUPABASE}/rest/v1/auslagen*`, route => route.fulfill(route.request().method() === 'HEAD' ? ZAHL(o.offeneAuslagen ?? 0) : { json: [] }));
  await page.route(`${SUPABASE}/rest/v1/lastschrift_laeufe*`, route => route.fulfill(ZAHL(0)));
  await page.route(`${SUPABASE}/rest/v1/jahresabschluesse*`, route => route.fulfill({ json: abschluesse }));
  for (const t of ['zweckbindungen', 'zweckbindungen_stand', 'zweckbindung_verwendungen', 'mindestbeitraege', 'beitraege', 'nachlaesse', 'sollstellungen', 'mandate']) {
    await page.route(`${SUPABASE}/rest/v1/${t}*`, route => route.fulfill({ json: [] }));
  }
  await page.route(`${SUPABASE}/rest/v1/verein_intern*`, route => route.fulfill({ json: [{ freie_buchungen: 50, sammellastschrift_einzeln: false, mittelverwendung_frist: false }] }));
  await page.route(`${SUPABASE}/rest/v1/rpc/*`, route => {
    const name = new URL(route.request().url()).pathname.split('/').pop() ?? '';
    const inhalt = route.request().postDataJSON();
    if (name === 'jahresrechnung') {
      const zu = abschluesse.some(a => a.jahr === inhalt.jahr && !a.wiedergeoeffnet_am);
      return route.fulfill({ json: inhalt.jahr === 2027 ? { ...RECHNUNG, abgeschlossen: zu } : { jahr: inhalt.jahr, abgeschlossen: false, konten: [], kategorien: [], zweckbindungen: [] } });
    }
    aufrufe.push({ name, inhalt });
    return route.fulfill({ status: 204 });
  });
  return aufrufe;
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2028-01-15T12:00:00+01:00'));
  await vereinNachbilden(page);
});

test('Kasse → Jahresrechnung 2027: Bestände, Bereiche, gebundene Mittel, CSV (Kassenwart, S1)', async ({ page }) => {
  await angemeldet(page);
  await jahrNachbilden(page);
  await page.goto('./#/kasse/jahresrechnung');
  await expect(page.getByRole('link', { name: 'Jahresrechnung' })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByLabel('Geschäftsjahr')).toHaveValue('2027');
  await expect(page.locator('.jahr-stand')).toHaveText('offen – Buchungen noch möglich');
  await expect(page.locator('.kachel').filter({ hasText: 'Einnahmen' })).toContainText('3.852,40 €');
  await expect(page.locator('.jahr-breit .kachel').filter({ hasText: 'Ergebnis 2027' })).toContainText('+ 1.719,60 €');
  const bestaende = page.getByRole('region', { name: '1 · Bestände' });
  await expect(bestaende.getByRole('row', { name: /Girokonto/ })).toContainText('1.020,00 €3.240,00 €− 1.946,50 €+ 300,00 €2.613,50 €');
  await expect(bestaende.getByRole('row', { name: /Gesamt/ })).toContainText('2.780,70 €');
  const bereiche = page.getByRole('region', { name: /Einnahmen und Ausgaben/ });
  await expect(bereiche.getByRole('row', { name: /Ideeller Bereich/ })).toContainText('3.240,00 €1.946,50 €+ 1.293,50 €');
  await expect(bereiche.getByRole('row', { name: /Wirtschaftlicher Geschäftsbetrieb/ })).toContainText('+ 426,10 €');
  await expect(bereiche.getByRole('row', { name: /Vermögensverwaltung/ })).toContainText('0,00 €');
  await expect(bereiche).toContainText('§ 64 Abs. 3 AO');
  const gebunden = page.getByRole('region', { name: /Gebundene Mittel zum 31.12.2027/ });
  await expect(gebunden.getByRole('row', { name: /Bewegungsbaustelle/ })).toContainText('Beschluss 15.01.2027 (Rücklage)586,00 €');
  await expect(gebunden.getByRole('row', { name: /Frei verfügbar/ })).toContainText('2.044,70 €');
  await expect(page.getByText('nicht weitergeben und nach der Prüfung löschen')).toBeVisible();

  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'CSV' }).click()]);
  expect(download.suggestedFilename()).toBe('kasse-2027-buchungen.csv');
  const text = await readFile(/** @type {string} */ (await download.path()), 'utf8');
  expect(text.split('\r\n')[0]).toBe('﻿Nummer;Datum;Konto;Art;Betrag;Kategorie;Bereich;Gegenpartei;Text;Storno von;Storno-Grund;Belege');
  expect(text).toContain('2027-0002;01.03.2027;Girokonto;Ausgabe;-1324,00;Anschaffungen für die Kita;ideeller Bereich;Turnhallen-Bedarf Beispiel;Bewegungsbaustelle;;;1');

  // Druckansicht: Kopf und Unterschriften, ohne Navigation und Knöpfe
  await page.emulateMedia({ media: 'print' });
  await expect(page.getByRole('heading', { name: 'Jahresrechnung 2027 (Einnahmen-Überschuss-Rechnung)' })).toBeVisible();
  await expect(page.getByText('Geprüft (Kassenprüfer, § 9 Abs. 1)')).toBeVisible();
  await expect(page.getByRole('button', { name: 'CSV' })).toBeHidden();
  await expect(page.getByRole('navigation', { name: 'Kasse' })).toBeHidden();
});

test('Jahr abschließen: Prüfliste, Endbestände müssen stimmen (S2)', async ({ page }) => {
  await angemeldet(page);
  const aufrufe = await jahrNachbilden(page, { offeneAuslagen: 1 });
  await page.goto('./#/kasse/jahresrechnung');
  await page.getByRole('button', { name: 'Jahr abschließen …' }).click();
  const dialog = page.getByRole('dialog', { name: 'Geschäftsjahr 2027 abschließen' });
  await expect(dialog.getByText('Alle Ausgaben haben einen Beleg.')).toBeVisible();
  await expect(dialog.getByText(/Ein Antrag auf Auslagenersatz aus dem Jahr noch nicht erstattet/)).toBeVisible();
  await dialog.getByLabel('Girokonto laut Kontoauszug 31.12.').fill('2613,40');
  await expect(dialog.getByText('weicht von der Kasse ab (2.613,50 €)')).toBeVisible();
  await dialog.getByRole('button', { name: 'Abschließen' }).click();
  expect(aufrufe).toEqual([]);
  await expect(dialog.getByText('Bitte den Betrag in Euro eingeben.')).toBeVisible();
  await dialog.getByLabel('Girokonto laut Kontoauszug 31.12.').fill('2613,50');
  await dialog.getByLabel('Barkasse gezählt am 31.12.').fill('167,20');
  await expect(dialog.getByText('stimmt mit der Kasse überein (167,20 €) ✓')).toBeVisible();
  await dialog.getByRole('button', { name: 'Abschließen' }).click();
  await expect(page.getByText('Geschäftsjahr 2027 abgeschlossen.')).toBeVisible();
  expect(aufrufe).toEqual([{ name: 'jahr_abschliessen', inhalt: { jahr: 2027, bestaende: { giro: 261350, bar: 16720 } } }]);
});

test('Fehlender Beleg sperrt den Abschluss', async ({ page }) => {
  await angemeldet(page);
  await jahrNachbilden(page, { belege: [] });
  await page.goto('./#/kasse/jahresrechnung');
  await expect(page.locator('.kachel').filter({ hasText: 'Ausgaben' })).toContainText('1 ohne Beleg');
  await page.getByRole('button', { name: 'Jahr abschließen …' }).click();
  const dialog = page.getByRole('dialog', { name: 'Geschäftsjahr 2027 abschließen' });
  await expect(dialog.getByText('Eine Ausgabe hat keinen Beleg – erst Beleg oder Eigenbeleg nachreichen.')).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Abschließen' })).toBeDisabled();
});

test('Abgeschlossenes Jahr: Hinweis, Schloss an Buchungen, Datum im Jahr abgelehnt, Wiederöffnen beantragen (S3)', async ({ page }) => {
  await angemeldet(page);
  const aufrufe = await jahrNachbilden(page, { abschluesse: [abschluss({})] });
  await page.goto('./#/kasse/jahresrechnung');
  await expect(page.locator('.jahr-stand')).toHaveText('abgeschlossen am 15.01.2028');
  await expect(page.getByRole('button', { name: 'Jahr abschließen …' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Wiederöffnen beantragen …' }).click();
  const dialog = page.getByRole('dialog', { name: 'Geschäftsjahr 2027 wieder öffnen' });
  await dialog.getByLabel('Grund').fill('Spende vom 30.12. fehlt');
  await dialog.getByRole('button', { name: 'Beantragen' }).click();
  await expect(page.getByText('Wiederöffnen von 2027 beantragt.')).toBeVisible();
  expect(aufrufe).toEqual([{ name: 'jahr_oeffnen_beantragen', inhalt: { jahr: 2027, grund: 'Spende vom 30.12. fehlt' } }]);

  await page.goto('./#/kasse');
  await page.getByLabel('Zeitraum').selectOption('2027');
  await expect(page.getByText('Geschäftsjahr 2027 abgeschlossen am 15.01.2028 von Carla Kasse.')).toBeVisible();
  await expect(page.locator('table.buchungen').getByRole('row', { name: /2027-0002/ })).toContainText('abgeschlossen');
  await expect(page.locator('table.buchungen')).not.toContainText('Beleg fehlt');
  await page.getByRole('button', { name: 'Buchung erfassen' }).first().click();
  const b = page.getByRole('dialog', { name: 'Buchung erfassen' });
  await b.getByLabel('Datum').fill('2027-12-30');
  await b.getByRole('button', { name: 'Buchung speichern' }).click();
  await expect(b.getByText('Das Geschäftsjahr ist abgeschlossen – bitte ein Datum ab 01.01.2028.')).toBeVisible();
});

test('Wiederöffnen freigeben: Vorsitz, nicht der Kassenwart', async ({ page }) => {
  await angemeldet(page, 'anna.beispiel@example.org', 'vorsitz');
  const aufrufe = await jahrNachbilden(page, { abschluesse: [abschluss({ oeffnen_grund: 'Spende fehlt', oeffnen_beantragt_am: '2028-01-20T09:00:00Z', oeffnen_beantragt_von_mitglied: 'm-carla' })] });
  await page.goto('./#/kasse/jahresrechnung');
  await expect(page.getByText('Wiederöffnen beantragt am 20.01.2028 von Carla Kasse')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Antrag zurücknehmen' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Freigeben – Jahr wieder öffnen' }).click();
  await expect(page.getByText('Geschäftsjahr 2027 ist wieder offen.')).toBeVisible();
  expect(aufrufe).toEqual([{ name: 'jahr_oeffnen_freigeben', inhalt: { jahr: 2027 } }]);
});

test('Kassenwart nimmt den eigenen Antrag zurück, gibt ihn nicht frei', async ({ page }) => {
  await angemeldet(page);
  const aufrufe = await jahrNachbilden(page, { abschluesse: [abschluss({ oeffnen_grund: 'Spende fehlt', oeffnen_beantragt_am: '2028-01-20T09:00:00Z', oeffnen_beantragt_von_mitglied: 'm-carla' })] });
  await page.goto('./#/kasse/jahresrechnung');
  await expect(page.getByRole('button', { name: 'Freigeben – Jahr wieder öffnen' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Antrag zurücknehmen' }).click();
  await expect(page.getByText('Antrag entfernt.')).toBeVisible();
  expect(aufrufe).toEqual([{ name: 'jahr_oeffnen_zuruecknehmen', inhalt: { jahr: 2027 } }]);
});

test('Mobil: Jahresrechnung lesen (Vorsitz, S5)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await angemeldet(page, 'anna.beispiel@example.org', 'vorsitz');
  await jahrNachbilden(page, { abschluesse: [abschluss({})] });
  await page.goto('./#/kasse/jahresrechnung');
  await expect(page.locator('.jahr-stand')).toHaveText('abgeschlossen am 15.01.2028');
  await expect(page.locator('.jahr-schmal .kachel').filter({ hasText: 'Ergebnis 2027' })).toContainText('+ 1.719,60 €');
  await expect(page.locator('.jahr-schmal .kachel').filter({ hasText: 'Endbestand' })).toContainText('2.780,70 €');
  await expect(page.locator('.mkarte').filter({ hasText: 'Ideeller Bereich' })).toContainText('+ 1.293,50 €');
  await expect(page.locator('.mkarte').filter({ hasText: 'Gebundene Mittel' })).toContainText('frei verfügbar 2.044,70 €');
  await expect(page.getByRole('region', { name: '1 · Bestände' })).toBeHidden();
  await expect(page.getByRole('button', { name: 'Drucken / PDF' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'CSV' })).toBeHidden();
  await expect(page.getByText('Abschluss und CSV am Computer')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Wiederöffnen beantragen …' })).toHaveCount(0);
});
