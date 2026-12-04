import { expect, test } from '@playwright/test';
import { angemeldet, mitgliederNachbilden, SUPABASE, vereinNachbilden } from './supabase.js';

/** @param {Partial<Record<string, any>>} x */
const ku = x => ({
  id: 'k', datum: '2027-03-01', art: 'ausflug', anlass: 'X', kinder: 1, betrag: 1000, umfang: 'ganz', angefragt_am: null, stand: 'zugesagt',
  zugesagt_am: '2027-02-20T10:00:00Z', zugesagt_von_mitglied: 'm-anna', buchung_id: null, bezahlt_am: null, bezahlt_von_mitglied: null, loesung_grund: null,
  zurueckgezogen_am: null, zurueckgezogen_von_mitglied: null, grund: null, ...x,
});
const LISTE = [
  ku({ id: 'k-wild', datum: '2027-05-20', anlass: 'Ausflug in den Wildpark', kinder: 2, betrag: 2400, angefragt_am: '2027-05-06', zugesagt_am: '2027-05-06T10:00:00Z' }),
  ku({ id: 'k-hof', datum: '2027-04-14', anlass: 'Ausflug zum Bauernhof', kinder: 3, betrag: 3600, stand: 'bezahlt', buchung_id: 'b31', bezahlt_am: '2027-04-20T10:00:00Z', bezahlt_von_mitglied: 'm-carla' }),
  ku({ id: 'k-theater', datum: '2027-03-26', art: 'bildungsangebot', anlass: 'Theaterbesuch „Der kleine Stern“', kinder: 2, betrag: 1000, umfang: 'teilweise', stand: 'bezahlt',
    buchung_id: 'b31', bezahlt_am: '2027-04-20T10:00:00Z', bezahlt_von_mitglied: 'm-carla' }),
  ku({ id: 'k-trommel', datum: '2027-03-10', art: 'projekt', anlass: 'Trommel-Projekt mit Musikschule', kinder: 4, betrag: 4800, stand: 'bezahlt', buchung_id: 'b28',
    bezahlt_am: '2027-03-12T10:00:00Z', bezahlt_von_mitglied: 'm-carla' }),
];
const RAHMEN = [{ id: 'r1', jahr: 2027, betrag: 50000, beschluss_am: '2027-02-03', verfahren: 'sitzung', ja_stimmen: 4, nein_stimmen: 0, enthaltungen: 0, stichentscheid: false,
  fundstelle: 'Protokoll Vorstandssitzung 03.02.2027, TOP 5', erfasst_am: '2027-02-03T20:00:00Z', erfasst_von_mitglied: 'm-anna' }];
const AEMTER = [['m-anna', 'vorsitz'], ['m-ben', 'stv_vorsitz'], ['m-carla', 'kassenwart'], ['m-david', 'schriftwart']].map(([mitglied_id, amt]) => ({ mitglied_id, amt, von: '2026-11-22', bis: null }));
const BUCHUNGEN = [
  { id: 'b31', nummer: '2027-0031', datum: '2027-04-20', betrag: -4600, gegenpartei: 'Sammelüberweisung an die Kita', text: 'Teilhabe April' },
  { id: 'b28', nummer: '2027-0028', datum: '2027-03-12', betrag: -4800, gegenpartei: 'Musikschule Beispiel', text: 'Trommel-Projekt' },
  { id: 'b38', nummer: '2027-0038', datum: '2027-05-09', betrag: -2400, gegenpartei: 'Kita Sternschnuppe', text: 'Teilhabe Mai' },
];

/** Wert eines Filters aus der Adresse (`id=eq.x`, `id=in.(a,b)`) @param {URL} url @param {string} feld */
function filter(url, feld) {
  const w = url.searchParams.get(feld);
  if (!w) return null;
  return w.startsWith('eq.') ? [w.slice(3)] : w.replace(/^in\.\(|\)$/g, '').split(',').map(x => x.replace(/"/g, ''));
}

/**
 * Teilhabe nachbilden: Kostenübernahmen, Rahmen, Ämter, Kasse, Belege; liefert die Aufrufe der Funktionen.
 * @param {import('@playwright/test').Page} page
 * @param {{ rahmen?: object[], liste?: object[] }} [o]
 */
async function teilhabeNachbilden(page, o = {}) {
  /** @type {{ name: string, inhalt: any }[]} */
  const aufrufe = [];
  const liste = o.liste ?? LISTE;
  await page.route(`${SUPABASE}/rest/v1/kostenuebernahmen*`, route => {
    const url = new URL(route.request().url());
    if (url.searchParams.get('stand') === 'eq.bezahlt') return route.fulfill({ json: liste.filter((/** @type {any} */ k) => k.stand === 'bezahlt').map((/** @type {any} */ k) => ({ buchung_id: k.buchung_id, betrag: k.betrag })) });
    return route.fulfill({ json: liste });
  });
  await page.route(`${SUPABASE}/rest/v1/teilhabe_rahmen*`, route => route.fulfill({ json: o.rahmen ?? RAHMEN }));
  await page.route(`${SUPABASE}/rest/v1/aemter*`, route => {
    const m = new URL(route.request().url()).searchParams.get('mitglied_id')?.replace(/^eq\./, '');
    if (m) return route.fallback();
    return route.fulfill({ json: AEMTER });
  });
  await page.route(`${SUPABASE}/rest/v1/kategorien*`, route => route.fulfill({ json: { id: 'k-teilhabe' }, headers: { 'content-type': 'application/vnd.pgrst.object+json' } }));
  await page.route(`${SUPABASE}/rest/v1/buchungen*`, route => {
    const url = new URL(route.request().url());
    if (url.searchParams.get('art') === 'eq.storno') return route.fulfill({ json: [] });
    const ids = filter(url, 'id');
    return route.fulfill({ json: BUCHUNGEN.filter(b => !ids || ids.includes(b.id)) });
  });
  await page.route(`${SUPABASE}/rest/v1/belege*`, route => route.fulfill({ json: [{ buchung_id: 'b31' }] }));
  await page.route(`${SUPABASE}/rest/v1/zweckbindungen?*`, route => route.fulfill({ json: [] }));
  await page.route(`${SUPABASE}/rest/v1/zweckbindungen_stand*`, route => route.fulfill({ json: [] }));
  await page.route(`${SUPABASE}/rest/v1/zweckbindung_verwendungen*`, route => route.fulfill({ json: [] }));
  await page.route(`${SUPABASE}/rest/v1/kontostaende*`, route => route.fulfill({ json: [{ konto_id: 'giro', stand: 55850 }, { konto_id: 'bar', stand: 7620 }] }));
  await page.route(`${SUPABASE}/rest/v1/rpc/*`, route => {
    const name = new URL(route.request().url()).pathname.split('/').pop() ?? '';
    aufrufe.push({ name, inhalt: route.request().postDataJSON() });
    if (name === 'teilhabe_speichern' || name === 'teilhabe_rahmen_eintragen') return route.fulfill({ json: 'neu' });
    return route.fulfill({ status: 204 });
  });
  return aufrufe;
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-05-10T12:00:00+02:00'));
  await vereinNachbilden(page);
});

test('Teilhabe: Rahmen, übernommen, Rest, Liste ohne Namen, Bestätigung fehlt, Beschlüsse (Vorsitz, S1)', async ({ page }) => {
  await angemeldet(page, 'anna.beispiel@example.org', 'vorsitz');
  await mitgliederNachbilden(page);
  await teilhabeNachbilden(page);
  await page.goto('./#/foerderung/teilhabe');
  await expect(page.getByRole('navigation', { name: 'Förderung' }).getByRole('link', { name: 'Teilhabe' })).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('.kachel').filter({ hasText: 'Rahmen 2027' })).toContainText('500,00 €');
  await expect(page.locator('.kachel').filter({ hasText: 'Rahmen 2027' })).toContainText('Beschluss 03.02.2027');
  await expect(page.locator('.kachel').filter({ hasText: 'Übernommen 2027' })).toContainText('118,00 €');
  await expect(page.locator('.kachel').filter({ hasText: 'Übernommen 2027' })).toContainText('4 Kostenübernahmen · 11 Kinder · 24,00 € noch nicht bezahlt');
  await expect(page.locator('.kachel').filter({ hasText: 'Rest im Rahmen' })).toContainText('382,00 €');
  await expect(page.locator('.kachel').filter({ hasText: 'Rest im Rahmen' })).toContainText('frei verfügbar in der Kasse: 634,70 €');
  await expect(page.locator('.teilhabe-schutz')).toContainText('Ohne Namen');
  const tabelle = page.locator('table.teilhabe');
  await expect(tabelle.locator('tbody tr:not(.summe)')).toHaveCount(4);
  await expect(tabelle.getByRole('row', { name: /Wildpark/ })).toContainText('zugesagt von Anna Beispiel');
  await expect(tabelle.getByRole('row', { name: /Bauernhof/ })).toContainText('2027-0031');
  await expect(tabelle.getByRole('row', { name: /Bauernhof/ })).toContainText('Bestätigung liegt vor');
  await expect(tabelle.getByRole('row', { name: /Trommel/ })).toContainText('Bestätigung fehlt');
  await expect(tabelle.locator('tr.summe')).toContainText('118,00 €');
  await page.getByRole('button', { name: 'Bestätigung fehlt (1)' }).click();
  await expect(tabelle.locator('tbody tr:not(.summe)')).toHaveCount(1);
  await expect(page.locator('.teilhabe-rahmen')).toContainText('Protokoll Vorstandssitzung 03.02.2027, TOP 5');
  await expect(page.locator('.teilhabe-rahmen')).toContainText('Sitzung · Ja 4, Nein 0');
  // Vorsitz: ansehen, ändern und zurückziehen ja, als bezahlt nein
  await page.getByRole('button', { name: 'Alle (4)' }).click();
  await tabelle.getByRole('button', { name: 'Ausflug in den Wildpark' }).click();
  const ansicht = page.getByRole('dialog', { name: /Kostenübernahme/ });
  await expect(ansicht).toContainText('Angefragt durch die Kita am');
  await expect(ansicht.getByRole('button', { name: 'Ändern …' })).toBeVisible();
  await expect(ansicht.getByRole('button', { name: 'Als bezahlt eintragen …' })).toHaveCount(0);
});

test('Kostenübernahme erfassen: kein Namensfeld, Rest im Rahmen, über dem Rest gesperrt (S2, S4)', async ({ page }) => {
  await angemeldet(page, 'anna.beispiel@example.org', 'vorsitz');
  await mitgliederNachbilden(page);
  const aufrufe = await teilhabeNachbilden(page);
  await page.goto('./#/foerderung/teilhabe');
  await page.getByRole('button', { name: 'Kostenübernahme erfassen …' }).click();
  const d = page.getByRole('dialog', { name: 'Kostenübernahme erfassen' });
  await expect(d).toContainText('Keine Namen');
  await expect(d.getByLabel(/Name|Vorname|Gruppe/)).toHaveCount(0);
  await d.getByLabel('Datum des Angebots').fill('2027-06-12');
  await d.getByLabel('Anlass').fill('Ausflug zum Kürbisfeld');
  await d.getByLabel('Anzahl der Kinder').fill('6');
  await d.getByLabel('Übernommener Betrag').fill('400,00');
  await expect(d.locator('.kasten-warnung')).toContainText('Der Rest im Rahmen (382,00 €) reicht nicht.');
  await expect(d.getByRole('button', { name: 'Zusagen' })).toBeDisabled();
  await d.getByLabel('Übernommener Betrag').fill('72,00');
  await expect(d).toContainText('Rest 382,00 € – danach 310,00 €');
  await d.getByLabel('teilweise übernommen').check();
  await d.getByLabel('Angefragt durch die Kita am').fill('2027-05-08');
  await d.getByRole('button', { name: 'Zusagen' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Kostenübernahme gespeichert.' })).toBeVisible();
  expect(aufrufe).toContainEqual({ name: 'teilhabe_speichern', inhalt: {
    kostenuebernahme: null, datum: '2027-06-12', art: 'ausflug', anlass: 'Ausflug zum Kürbisfeld', kinder: 6, betrag: 7200, umfang: 'teilweise', angefragt_am: '2027-05-08',
  } });
});

test('Rahmen erhöhen mit Beschluss in der Sitzung (S4)', async ({ page }) => {
  await angemeldet(page, 'anna.beispiel@example.org', 'vorsitz');
  await mitgliederNachbilden(page);
  const aufrufe = await teilhabeNachbilden(page);
  await page.goto('./#/foerderung/teilhabe');
  await page.locator('.kachel').filter({ hasText: 'Rahmen 2027' }).getByRole('button', { name: 'erhöhen …' }).click();
  const d = page.getByRole('dialog', { name: 'Rahmen 2027 erhöhen' });
  await d.getByLabel('Erhöhung um').fill('200,00');
  await expect(d.getByLabel('Rahmen danach')).toHaveValue('700,00 €');
  await d.getByLabel('Beschlossen am').fill('2027-05-03');
  await d.getByLabel(/^Ja/).fill('3');
  await d.getByLabel('Fundstelle').fill('Protokoll Vorstandssitzung 03.05.2027, TOP 3');
  await d.getByRole('button', { name: 'Eintragen' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Rahmen eingetragen.' })).toBeVisible();
  expect(aufrufe).toContainEqual({ name: 'teilhabe_rahmen_eintragen', inhalt: {
    jahr: 2027, betrag: 20000, beschluss_am: '2027-05-03', verfahren: 'sitzung', ja_stimmen: 3, nein_stimmen: 0, enthaltungen: 0, stichentscheid: false,
    fundstelle: 'Protokoll Vorstandssitzung 03.05.2027, TOP 3',
  } });
});

test('ohne Rahmen: Zusage möglich, Hinweis auf frei verfügbares Geld (S8)', async ({ page }) => {
  await angemeldet(page, 'anna.beispiel@example.org', 'vorsitz');
  await mitgliederNachbilden(page);
  await teilhabeNachbilden(page, { rahmen: [] });
  await page.goto('./#/foerderung/teilhabe');
  await expect(page.locator('.kachel').filter({ hasText: 'Rahmen 2027' })).toContainText('kein Rahmen');
  await expect(page.locator('.kachel').filter({ hasText: 'Frei verfügbar' })).toContainText('634,70 €');
  await expect(page.locator('.teilhabe-rahmen')).toHaveCount(0);
  await page.getByRole('button', { name: 'Kostenübernahme erfassen …' }).click();
  const d = page.getByRole('dialog', { name: 'Kostenübernahme erfassen' });
  await d.getByLabel('Übernommener Betrag').fill('24,00');
  await expect(d.locator('.kasten-info')).toContainText('Kein Rahmen für 2027 beschlossen. Die Zusage ist trotzdem möglich (der Rahmen ist optional). Frei verfügbar in der Kasse: 634,70 € – danach 610,70 €.');
  await expect(d.getByRole('button', { name: 'Zusagen' })).toBeEnabled();
});

test('Kassenwart: als bezahlt eintragen mit Teilhabe-Ausgabe, lösen mit Grund (S3)', async ({ page }) => {
  await angemeldet(page);
  await mitgliederNachbilden(page);
  const aufrufe = await teilhabeNachbilden(page);
  await page.goto('./#/foerderung/teilhabe');
  await page.locator('table.teilhabe').getByRole('button', { name: 'Ausflug in den Wildpark' }).click();
  await page.getByRole('dialog', { name: /Kostenübernahme/ }).getByRole('button', { name: 'Als bezahlt eintragen …' }).click();
  const d = page.getByRole('dialog', { name: 'Als bezahlt eintragen' });
  const wahl = d.getByLabel('Ausgabe');
  await expect(wahl).toHaveValue('b38');
  await expect(wahl.locator('option')).toHaveCount(2);
  await expect(d).toContainText('noch nicht an der Ausgabe');
  await d.getByRole('button', { name: 'Zuordnen' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Als bezahlt eingetragen.' })).toBeVisible();
  expect(aufrufe).toContainEqual({ name: 'teilhabe_bezahlt', inhalt: { kostenuebernahme: 'k-wild', buchung: 'b38' } });
  await page.locator('table.teilhabe').getByRole('button', { name: 'Ausflug zum Bauernhof' }).click();
  await page.getByRole('dialog', { name: /Kostenübernahme/ }).getByRole('button', { name: 'Zahlung lösen …' }).click();
  const l = page.getByRole('dialog', { name: 'Zahlung lösen' });
  await l.getByRole('button', { name: 'Lösen' }).click();
  await expect(l).toContainText('Bitte einen Grund angeben.');
  await l.getByLabel('Grund').fill('falsche Ausgabe zugeordnet');
  await l.getByRole('button', { name: 'Lösen' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Zahlung gelöst' })).toBeVisible();
  expect(aufrufe).toContainEqual({ name: 'teilhabe_loesen', inhalt: { kostenuebernahme: 'k-hof', grund: 'falsche Ausgabe zugeordnet' } });
});

test('zurückziehen mit Grund; Vordruck A4 ohne Namen (S5)', async ({ page }) => {
  await angemeldet(page, 'anna.beispiel@example.org', 'vorsitz');
  await mitgliederNachbilden(page);
  const aufrufe = await teilhabeNachbilden(page);
  await page.goto('./#/foerderung/teilhabe');
  await page.locator('table.teilhabe').getByRole('button', { name: 'Ausflug in den Wildpark' }).click();
  await page.getByRole('dialog', { name: /Kostenübernahme/ }).getByRole('button', { name: 'Vordruck drucken' }).click();
  const a4 = page.locator('article.teilhabe-vordruck');
  await expect(a4).toContainText('Bestätigung der Kita-Leitung zur Kostenübernahme');
  await expect(a4).toContainText('Ausflug in den Wildpark');
  await expect(a4).toContainText('24,00 € (ganz)');
  await expect(a4).toContainText('Vom Förderverein vorausgefüllt aus der Zusage vom 06.05.2027');
  await expect(a4).not.toContainText('Anna');
  await page.getByRole('button', { name: 'Zurück' }).click();
  await page.locator('table.teilhabe').getByRole('button', { name: 'Ausflug in den Wildpark' }).click();
  await page.getByRole('dialog', { name: /Kostenübernahme/ }).getByRole('button', { name: 'Zurückziehen …' }).click();
  const z = page.getByRole('dialog', { name: 'Kostenübernahme zurückziehen' });
  await z.getByLabel('Grund').fill('Ausflug abgesagt');
  await z.getByRole('button', { name: 'Zurückziehen' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Kostenübernahme zurückgezogen.' })).toBeVisible();
  expect(aufrufe).toContainEqual({ name: 'teilhabe_zurueckziehen', inhalt: { kostenuebernahme: 'k-wild', grund: 'Ausflug abgesagt' } });
});

test('mobil: Kacheln und Karten lesen, kein Erfassen (S7)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await angemeldet(page, 'anna.beispiel@example.org', 'vorsitz');
  await mitgliederNachbilden(page);
  await teilhabeNachbilden(page);
  await page.goto('./#/foerderung/teilhabe');
  await expect(page.locator('.mkarte')).toHaveCount(4);
  await expect(page.locator('.mkarte').filter({ hasText: 'Trommel' })).toContainText('Bestätigung fehlt');
  await expect(page.locator('.mkarte').filter({ hasText: 'Theater' })).toContainText('2 Kinder · teilweise');
  await expect(page.getByRole('button', { name: 'Kostenübernahme erfassen …' })).toBeHidden();
  await expect(page.getByText('Erfassen und zuordnen am Computer.')).toBeVisible();
});

test('Mittelverwendung: Teilhabe als Summe mit Anzahl und Kindern (S6)', async ({ page }) => {
  await angemeldet(page, 'anna.beispiel@example.org', 'vorsitz');
  await mitgliederNachbilden(page);
  await page.route(`${SUPABASE}/rest/v1/rpc/mittelverwendung`, route => route.fulfill({ json: {
    jahr: 2027, ideell: 216850, ideell_projekte: 202630, ideell_teilhabe: 9400, teilhabe: { betrag: 9400, anzahl: 3, kinder: 9 },
    kategorien: { weiterleitung: 70000, material: 76390, projekt: 56240 }, projekte: [],
  } }));
  await page.route(`${SUPABASE}/rest/v1/foerderwuensche*`, route => route.fulfill({ json: [] }));
  await page.route(`${SUPABASE}/rest/v1/projekt_ausgaben*`, route => route.fulfill({ json: [] }));
  await page.route(`${SUPABASE}/rest/v1/projekt_erhoehungen*`, route => route.fulfill({ json: [] }));
  await page.route(`${SUPABASE}/rest/v1/belege*`, route => route.fulfill({ json: [] }));
  await page.goto('./#/foerderung/mittelverwendung');
  const summen = page.locator('.kat-summe');
  await expect(summen).toContainText('Teilhabe (§ 2 Abs. 3) · 3 Kostenübernahmen, 9 Kinder');
  await expect(summen).toContainText('94,00 €');
  await expect(summen).toContainText('48,20 €');
  await expect(summen).toContainText('2.168,50 €');
});
