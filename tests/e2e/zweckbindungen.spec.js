import { expect, test } from '@playwright/test';
import { angemeldet, mitgliederNachbilden, SUPABASE, vereinNachbilden } from './supabase.js';

const KATEGORIEN = [
  { id: 'k-spenden', name: 'Spenden', bereich: 'ideell', richtung: 'einnahme', schluessel: null, aktiv: true },
  { id: 'k-kita', name: 'Anschaffungen für die Kita', bereich: 'ideell', richtung: 'ausgabe', schluessel: null, aktiv: true },
  { id: 'k-einkauf', name: 'Wareneinkauf', bereich: 'wirtschaftlich', richtung: 'ausgabe', schluessel: null, aktiv: true },
];
/** @param {Partial<Record<string, any>>} x */
const buchung = x => ({ id: 'b', nummer: '2027-0001', datum: '2027-02-01', betrag: 100, art: 'einnahme', kategorie_id: 'k-spenden', gegenpartei: 'X', text: 'Y', storno_von: null, ...x });
const BUCHUNGEN = [
  buchung({ id: 'b17', nummer: '2027-0017', datum: '2027-02-09', betrag: -34990, art: 'ausgabe', kategorie_id: 'k-kita', gegenpartei: 'Turnhallen-Bedarf Beispiel', text: 'Kletterbogen' }),
  buchung({ id: 'b14', nummer: '2027-0014', datum: '2027-02-09', betrag: -21400, art: 'ausgabe', kategorie_id: 'k-kita', gegenpartei: 'Spielzeugkiste Wildeshausen', text: 'Bausteine für die Igelgruppe' }),
  buchung({ id: 'b12', nummer: '2027-0012', datum: '2027-02-06', betrag: -1840, art: 'ausgabe', kategorie_id: 'k-einkauf', gegenpartei: 'Markt', text: 'Zutaten' }),
  buchung({ id: 'b11', nummer: '2027-0011', datum: '2027-02-03', betrag: 15000, gegenpartei: 'Bäckerei Krümel GmbH', text: 'Spende für das Sommerfest' }),
  buchung({ id: 'b08', nummer: '2027-0008', datum: '2027-01-20', betrag: 4000, gegenpartei: 'Emil Regenbogen', text: 'Spende' }),
];
/** @param {Partial<Record<string, any>>} x */
const bindung = x => ({
  id: 'z', bezeichnung: 'X', art: 'spende', betrag: 100, seit: '2027-01-01', buchung_id: null, verfahren: null, ja_stimmen: null, nein_stimmen: null, stichentscheid: null,
  angelegt_am: '2027-01-15T10:00:00Z', angelegt_von_mitglied: 'm-carla', aufgeloest_am: null, aufgeloest_von_mitglied: null, aufloesung_grund: null, aufloesung_text: null,
  zustimmung_am: null, zustimmung_form: null, folge: null, ...x,
});
const BINDUNGEN = [
  bindung({ id: 'z-sf', bezeichnung: 'Sommerfest 2027', betrag: 15000, seit: '2027-02-03', buchung_id: 'b11' }),
  bindung({ id: 'z-bau', bezeichnung: 'Bewegungsbaustelle für die Igelgruppe', art: 'beschluss', betrag: 80000, seit: '2027-01-15', verfahren: 'sitzung', ja_stimmen: 4, nein_stimmen: 0, stichentscheid: false }),
  bindung({ id: 'z-lese', bezeichnung: 'Lesekiste Bücherei', betrag: 6000, seit: '2025-03-10', buchung_id: 'b-alt' }),
];
const STAND = [{ id: 'z-sf', verwendet: 0, rest: 15000 }, { id: 'z-bau', verwendet: 21400, rest: 58600 }, { id: 'z-lese', verwendet: 6000, rest: 0 }];
const VERWENDUNGEN = [{ id: 'v1', zweckbindung_id: 'z-bau', buchung_id: 'b14', betrag: 21400, zugeordnet_am: '2027-02-09T18:00:00Z', zugeordnet_von_mitglied: 'm-carla', geloest_am: null, geloest_von_mitglied: null, loesung_grund: null }];
const AEMTER = [['m-anna', 'vorsitz'], ['m-ben', 'stv_vorsitz'], ['m-carla', 'kassenwart'], ['m-david', 'schriftwart']].map(([mitglied_id, amt]) => ({ mitglied_id, amt, von: '2026-11-22', bis: null }));

/**
 * Zweckbindungen und Kasse nachbilden; liefert die geschriebenen Anfragen.
 * @param {import('@playwright/test').Page} page
 * @param {{ frist?: boolean }} [o]
 */
async function zweckNachbilden(page, o = {}) {
  /** @type {{ ziel: string, methode: string, inhalt: any }[]} */
  const geschrieben = [];
  await page.route(`${SUPABASE}/rest/v1/zweckbindungen?*`, route => route.fulfill({ json: BINDUNGEN }));
  await page.route(`${SUPABASE}/rest/v1/zweckbindungen_stand*`, route => route.fulfill({ json: STAND }));
  await page.route(`${SUPABASE}/rest/v1/zweckbindung_verwendungen*`, route => route.fulfill({ json: VERWENDUNGEN }));
  await page.route(`${SUPABASE}/rest/v1/kontostaende*`, route => route.fulfill({ json: [{ konto_id: 'giro', stand: 128450 }, { konto_id: 'bar', stand: 8620 }] }));
  await page.route(`${SUPABASE}/rest/v1/kategorien*`, route => route.fulfill({ json: KATEGORIEN }));
  await page.route(`${SUPABASE}/rest/v1/buchungen*`, route => route.fulfill({ json: BUCHUNGEN }));
  await page.route(`${SUPABASE}/rest/v1/auslagen*`, route => route.fulfill({ status: 200, headers: { 'content-range': '*/0', 'access-control-expose-headers': 'content-range' }, body: route.request().method() === 'HEAD' ? '' : '[]' }));
  await page.route(`${SUPABASE}/rest/v1/aemter*`, route => {
    const m = new URL(route.request().url()).searchParams.get('mitglied_id')?.replace(/^eq\./, '');
    return route.fulfill({ json: m ? AEMTER.filter(a => a.mitglied_id === m) : AEMTER });
  });
  await page.route(`${SUPABASE}/rest/v1/verein_intern*`, route => {
    const req = route.request();
    if (req.method() === 'GET') return route.fulfill({ json: [{ mittelverwendung_frist: o.frist ?? false }] });
    geschrieben.push({ ziel: 'verein_intern', methode: req.method(), inhalt: req.postDataJSON() });
    return route.fulfill({ json: [{ id: 1 }] });
  });
  await page.route(`${SUPABASE}/rest/v1/rpc/*`, route => {
    const name = new URL(route.request().url()).pathname.split('/').pop() ?? '';
    geschrieben.push({ ziel: name, methode: 'POST', inhalt: route.request().postDataJSON() });
    return name === 'zweckbindung_loesen' || name === 'zweckbindung_aufloesen' ? route.fulfill({ status: 204 }) : route.fulfill({ json: 'neu' });
  });
  return geschrieben;
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-02-10T12:00:00+01:00'));
  await vereinNachbilden(page);
});

test('Kasse → Zweckbindungen: gebunden, frei verfügbar, Rest, Rücklage (Kassenwart, S1)', async ({ page }) => {
  await angemeldet(page);
  await mitgliederNachbilden(page);
  await zweckNachbilden(page);
  await page.goto('./#/kasse/zweckbindungen');
  await expect(page.locator('.kachel').filter({ hasText: 'Kontostände' })).toContainText('1.370,70 €');
  await expect(page.locator('.kachel').filter({ hasText: 'Gebunden' })).toContainText('736,00 €');
  await expect(page.locator('.kachel').filter({ hasText: 'Frei verfügbar' })).toContainText('634,70 €');
  const tabelle = page.locator('table.zweckbindungen');
  await expect(tabelle.getByRole('row', { name: /Bewegungsbaustelle/ })).toContainText('Sitzung · 4 Ja · 0 Nein');
  await expect(tabelle.getByRole('row', { name: /Bewegungsbaustelle/ })).toContainText('586,00 €');
  await expect(tabelle.getByRole('row', { name: /Bewegungsbaustelle/ })).toContainText('Rücklage');
  await expect(tabelle.getByRole('row', { name: /Sommerfest/ })).toContainText('Spende 2027-0011');
  await expect(tabelle.getByRole('row', { name: /Lesekiste/ })).toContainText('verwendet – auflösen');
  await expect(tabelle.getByRole('row', { name: /3 offene Zweckbindungen/ })).toContainText('736,00 €');
  // Frist ausgeblendet (F37), Einstellung für den Kassenwart
  await expect(tabelle.getByRole('row', { name: /Sommerfest/ })).not.toContainText('31.12.2029');
  await expect(page.getByLabel(/Frist der zeitnahen Mittelverwendung anzeigen/)).not.toBeChecked();
});

test('Frist eingeschaltet: verwenden bis nur bei Spenden, Warnung im letzten Jahr', async ({ page }) => {
  await angemeldet(page);
  await mitgliederNachbilden(page);
  const geschrieben = await zweckNachbilden(page, { frist: true });
  await page.goto('./#/kasse/zweckbindungen');
  const tabelle = page.locator('table.zweckbindungen');
  await expect(tabelle.getByRole('row', { name: /Sommerfest/ })).toContainText('31.12.2029');
  await page.getByRole('button', { name: 'Alle' }).click();
  await page.getByLabel(/Frist der zeitnahen Mittelverwendung anzeigen/).uncheck();
  await expect.poll(() => geschrieben.find(g => g.ziel === 'verein_intern')?.inhalt).toEqual({ mittelverwendung_frist: false });
});

test('Zweckbindung anlegen: aus Spende (Betrag vorbelegt) und aus Beschluss im Umlauf (S2)', async ({ page }) => {
  await angemeldet(page);
  await mitgliederNachbilden(page);
  const geschrieben = await zweckNachbilden(page);
  await page.goto('./#/kasse/zweckbindungen');
  await page.getByRole('button', { name: 'Zweckbindung anlegen' }).click();
  const d = page.getByRole('dialog', { name: 'Zweckbindung anlegen' });
  // b11 ist schon gebunden, nur b08 bleibt
  await expect(d.getByLabel('Spende (Einnahme)').locator('option')).toHaveCount(2);
  await d.getByLabel('Spende (Einnahme)').selectOption('b08');
  await expect(d.getByLabel('Gebundener Betrag')).toHaveValue('40,00');
  await d.getByLabel('Gebundener Betrag').fill('41');
  await d.getByLabel('Bezeichnung').fill('Lesekiste');
  await d.getByRole('button', { name: 'Anlegen' }).click();
  await expect(d.getByText('Höchstens der noch nicht verwendete Betrag der Spende.')).toBeVisible();
  await d.getByLabel('Gebundener Betrag').fill('40');
  await d.getByRole('button', { name: 'Anlegen' }).click();
  await expect(d).toBeHidden();
  expect(geschrieben.find(g => g.ziel === 'zweckbindung_anlegen')?.inhalt).toEqual({ art: 'spende', bezeichnung: 'Lesekiste', betrag: 4000, buchung: 'b08', seit: null, verfahren: null, ja_stimmen: null, nein_stimmen: null, stichentscheid: null });
  // Beschluss im Umlauf: alle vier Vorstandsmitglieder
  await page.getByRole('button', { name: 'Zweckbindung anlegen' }).click();
  const d2 = page.getByRole('dialog', { name: 'Zweckbindung anlegen' });
  await d2.getByText('aus Beschluss des Vorstands').click();
  await d2.getByLabel('Verfahren').selectOption('umlauf');
  await expect(d2.getByText('4 Vorstandsmitglieder am Tag des Beschlusses – alle müssen zugestimmt haben')).toBeVisible();
  await d2.getByLabel('Ja-Stimmen').fill('3');
  await d2.getByLabel('Bezeichnung').fill('Bewegungsbaustelle');
  await d2.getByLabel('Gebundener Betrag').fill('800');
  await d2.getByRole('button', { name: 'Anlegen' }).click();
  await expect(d2.getByText('Im Umlauf müssen alle Vorstandsmitglieder zugestimmt haben.')).toBeVisible();
  await d2.getByLabel('Ja-Stimmen').fill('4');
  await d2.getByRole('button', { name: 'Anlegen' }).click();
  await expect(d2).toBeHidden();
  expect(geschrieben.filter(g => g.ziel === 'zweckbindung_anlegen')[1].inhalt).toMatchObject({ art: 'beschluss', verfahren: 'umlauf', ja_stimmen: 4, nein_stimmen: 0, seit: '2027-02-10', betrag: 80000 });
});

test('Zweckbindung ansehen: zuordnen (vorbelegt), lösen mit Grund, auflösen mit Zustimmung (S3, S4)', async ({ page }) => {
  await angemeldet(page);
  await mitgliederNachbilden(page);
  const geschrieben = await zweckNachbilden(page);
  await page.goto('./#/kasse/zweckbindung/z-bau');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bewegungsbaustelle für die Igelgruppe');
  await expect(page.getByText('Projektrücklage (§ 62 AO) – Zweck und Zeitraum prüfen')).toBeVisible();
  await expect(page.getByRole('row', { name: /2027-0014/ })).toContainText('214,00 €');
  await page.getByRole('button', { name: 'Ausgabe zuordnen' }).click();
  const z = page.getByRole('dialog', { name: 'Ausgabe zuordnen' });
  // nur b17: b14 ganz zugeordnet, b12 wirtschaftlich
  await expect(z.getByLabel('Ausgabe').locator('option')).toHaveCount(2);
  await z.getByLabel('Ausgabe').selectOption('b17');
  await expect(z.getByLabel('Betrag aus der Bindung')).toHaveValue('349,90');
  await expect(z).toContainText('Danach: Rest 236,10 €');
  await z.getByLabel('Betrag aus der Bindung').fill('600');
  await expect(z.getByRole('button', { name: 'Zuordnen' })).toBeDisabled();
  await z.getByLabel('Betrag aus der Bindung').fill('349,90');
  await z.getByRole('button', { name: 'Zuordnen' }).click();
  await expect(z).toBeHidden();
  expect(geschrieben).toContainEqual({ ziel: 'zweckbindung_zuordnen', methode: 'POST', inhalt: { zweckbindung: 'z-bau', buchung: 'b17', betrag: 34990 } });
  await page.getByRole('button', { name: 'Lösen …', exact: true }).click();
  const l = page.getByRole('dialog', { name: 'Zuordnung lösen' });
  await l.getByLabel('Grund').fill('falsche Bindung');
  await l.getByRole('button', { name: 'Lösen' }).click();
  await expect(l).toBeHidden();
  expect(geschrieben).toContainEqual({ ziel: 'zweckbindung_loesen', methode: 'POST', inhalt: { verwendung: 'v1', grund: 'falsche Bindung' } });
  // Spende auflösen: entfallen mit Zustimmung
  await page.goto('./#/kasse/zweckbindung/z-sf');
  await page.getByRole('button', { name: 'Auflösen …' }).click();
  const a = page.getByRole('dialog', { name: 'Zweckbindung auflösen' });
  await expect(a.getByRole('button', { name: 'Auflösen' })).toBeDisabled();
  await a.getByLabel('Erläuterung').fill('Fest abgesagt; Spende für Spielmaterial');
  await a.getByLabel('Zustimmung des Spenders am').fill('2027-02-08');
  await expect(a).toContainText('Danach: gebunden 586,00 €, frei verfügbar 784,70 €');
  await a.getByRole('button', { name: 'Auflösen' }).click();
  await expect(a).toBeHidden();
  expect(geschrieben).toContainEqual({ ziel: 'zweckbindung_aufloesen', methode: 'POST', inhalt: { zweckbindung: 'z-sf', grund: 'entfallen', text: 'Fest abgesagt; Spende für Spielmaterial', zustimmung_am: '2027-02-08', zustimmung_form: 'email', folge: 'umgewidmet' } });
});

test('Vorsitz liest nur; mobil gebunden und frei verfügbar (S6)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await angemeldet(page, 'anna.beispiel@example.org', 'vorsitz');
  await mitgliederNachbilden(page);
  await zweckNachbilden(page);
  await page.goto('./#/kasse/zweckbindungen');
  await expect(page.locator('.kachel').filter({ hasText: 'Frei verfügbar' })).toContainText('634,70 €');
  await expect(page.locator('.mkarte')).toHaveCount(3);
  await expect(page.getByRole('button', { name: 'Zweckbindung anlegen' })).toHaveCount(0);
  await page.goto('./#/kasse/zweckbindung/z-bau');
  await expect(page.getByRole('button', { name: 'Ausgabe zuordnen' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Lösen …', exact: true })).toHaveCount(0);
});
