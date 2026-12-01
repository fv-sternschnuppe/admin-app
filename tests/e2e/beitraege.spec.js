import { expect, test } from '@playwright/test';
import { angemeldet, mitgliederNachbilden, SUPABASE, vereinNachbilden } from './supabase.js';

/** Beitragsdaten (fiktiv): Beitritt aller am 22.11.2026, Krümel mit Einzug im März (Stundung), Anna ermäßigt */
const DATEN = {
  mindestbeitraege: [],
  beitraege: [
    { mitglied_id: 'm-anna', betrag: 2400, einzugsmonat: 11, erklaert_am: null },
    { mitglied_id: 'm-carla', betrag: 1800, einzugsmonat: 11, erklaert_am: null },
    { mitglied_id: 'm-kruemel', betrag: 12000, einzugsmonat: 3, erklaert_am: '2026-11-20' },
  ],
  nachlaesse: [{ id: 'n1', mitglied_id: 'm-anna', beitragsjahr_beginn: '2026-11-01', art: 'ermaessigung', betrag: 600, antrag_am: '2026-11-20',
    beschluss_am: '2026-11-28', ja_stimmen: 2, nein_stimmen: 1, stichentscheid: false, taetigkeit: 'Bewegungsbaustelle für die Igelgruppe' }],
  sollstellungen: [
    { id: 's1', mitglied_id: 'm-anna', beitragsjahr_beginn: '2026-11-01', faellig_am: '2026-11-01', einzug_am: '2026-11-01', betrag: 600, angelegt_am: '2026-11-30T10:00:00Z', storniert_am: null, storno_grund: null },
    { id: 's2', mitglied_id: 'm-carla', beitragsjahr_beginn: '2026-11-01', faellig_am: '2026-11-01', einzug_am: '2026-11-01', betrag: 1800, angelegt_am: '2026-11-30T10:00:00Z', storniert_am: null, storno_grund: null },
    { id: 's3', mitglied_id: 'm-emil', beitragsjahr_beginn: '2026-11-01', faellig_am: '2026-11-01', einzug_am: '2026-11-01', betrag: 1200, angelegt_am: '2026-11-30T10:00:00Z', storniert_am: null, storno_grund: null },
    { id: 's4', mitglied_id: 'm-rita', beitragsjahr_beginn: '2026-11-01', faellig_am: '2026-11-01', einzug_am: '2026-11-01', betrag: 1200, angelegt_am: '2026-11-30T10:00:00Z', storniert_am: null, storno_grund: null },
  ],
  zahlungen: [],
};

/**
 * Tabellen der Beiträge nachbilden; liefert die geschriebenen Anfragen.
 * @param {import('@playwright/test').Page} page
 * @param {{ fehler?: { status: number, json: object } }} [o]
 */
async function beitraegeNachbilden(page, o = {}) {
  /** @type {{ tabelle: string, methode: string, url: string, inhalt: any }[]} */
  const geschrieben = [];
  for (const tabelle of Object.keys(DATEN)) {
    await page.route(`${SUPABASE}/rest/v1/${tabelle}*`, route => {
      const req = route.request();
      const url = new URL(req.url());
      if (req.method() === 'GET') {
        const id = url.searchParams.get('mitglied_id')?.replace(/^eq\./, '');
        const zeilen = /** @type {any[]} */ (DATEN[/** @type {keyof typeof DATEN} */ (tabelle)]);
        return route.fulfill({ json: id ? zeilen.filter(z => z.mitglied_id === id) : zeilen });
      }
      geschrieben.push({ tabelle, methode: req.method(), url: req.url(), inhalt: req.postDataJSON() });
      if (o.fehler) return route.fulfill(o.fehler);
      // Ändern ohne Treffer (Beitrag noch nicht angelegt) → leere Liste, dann anlegen
      return route.fulfill({ status: req.method() === 'POST' ? 201 : 200, json: req.method() === 'PATCH' ? [] : null });
    });
  }
  return geschrieben;
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-03-15T12:00:00+01:00'));
  await vereinNachbilden(page);
});

test('Übersicht: Mindestbeitrag, Einzüge je Monat, Beiträge mit Hinweisen, Nachholen', async ({ page }) => {
  await angemeldet(page);
  await mitgliederNachbilden(page);
  await beitraegeNachbilden(page);
  await page.goto('./#/beitraege');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Beiträge');
  await expect(page.getByText('12,00 €', { exact: true })).toBeVisible();
  await expect(page.getByText('laut Satzung § 5 Abs. 1')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Neuer Beschluss der MV' })).toHaveCount(0);
  // März: Krümel (Stundung); November: Anna, Carla, Emil
  await expect(page.getByRole('listitem', { name: /März 2027: 1 Beitrag, 120,00 €/ })).toBeVisible();
  await expect(page.getByRole('listitem', { name: /November 2027: 3 Beiträge/ })).toBeVisible();
  const tabelle = page.locator('table.tabelle');
  await expect(tabelle.getByRole('row', { name: /Bäckerei Krümel GmbH/ })).toContainText('Einzug verschoben');
  await expect(tabelle.getByRole('row', { name: /Anna Beispiel/ })).toContainText('6,00 € statt 24,00 €');
  await expect(tabelle.getByRole('row', { name: /Emil Regenbogen/ })).toContainText('Beitrag fehlt');
  await expect(page.getByText(/1 Beitragsjahr ist schon fällig, aber noch nicht festgestellt/)).toBeVisible();
});

test('Beitragslauf März 2027: Stundung, Sollstellung in einem Aufruf', async ({ page }) => {
  await angemeldet(page);
  await mitgliederNachbilden(page);
  const geschrieben = await beitraegeNachbilden(page);
  await page.goto('./#/beitraege/lauf/2027-03');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Beitragslauf März 2027');
  const zeile = page.locator('table.tabelle').getByRole('row', { name: /Bäckerei Krümel GmbH/ });
  await expect(zeile).toContainText('01.11.2026 · Einzug 01.03.2027');
  await expect(zeile).toContainText('120,00 €');
  await expect(zeile).toContainText('Einzug verschoben');
  await expect(page.getByRole('row', { name: /1 Beitrag/ })).toContainText('120,00 €');
  await page.getByRole('button', { name: 'Sollstellung für März anlegen' }).click();
  await expect(page.getByRole('status').filter({ hasText: '1 Sollstellung angelegt.' })).toBeVisible();
  const post = geschrieben.filter(g => g.tabelle === 'sollstellungen' && g.methode === 'POST');
  expect(post).toHaveLength(1);
  expect(post[0].inhalt).toEqual([{ mitglied_id: 'm-kruemel', beitragsjahr_beginn: '2026-11-01', faellig_am: '2026-11-01', einzug_am: '2027-03-01', betrag: 12000 }]);
});

test('Beitragslauf: Fehler der Datenbank verständlich', async ({ page }) => {
  await angemeldet(page);
  await mitgliederNachbilden(page);
  await beitraegeNachbilden(page, { fehler: { status: 400, json: { code: '23514', message: 'x' } } });
  await page.goto('./#/beitraege/lauf/2027-03');
  await page.getByRole('button', { name: 'Sollstellung für März anlegen' }).click();
  await expect(page.getByRole('alert')).toContainText('passen nicht zu den Regeln');
});

test('Schriftwart: lesen, aber keine Knöpfe zum Ändern', async ({ page }) => {
  await angemeldet(page, 'david.schreiber@example.org', 'schriftwart');
  await mitgliederNachbilden(page);
  await beitraegeNachbilden(page);
  await page.goto('./#/beitraege/lauf/2027-03');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Beitragslauf März 2027');
  await expect(page.locator('table.tabelle')).toContainText('Bäckerei Krümel GmbH');
  await expect(page.getByRole('button', { name: /Sollstellung/ })).toHaveCount(0);
  await page.goto('./#/mitglieder/m-emil');
  await expect(page.getByText('Gewählter Beitrag')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Beitrag ändern' })).toHaveCount(0);
});

test('Mitglied: Beitrag ändern (erst ändern, sonst anlegen) mit Hinweis auf Stundung', async ({ page }) => {
  await angemeldet(page);
  await mitgliederNachbilden(page);
  const geschrieben = await beitraegeNachbilden(page);
  await page.goto('./#/mitglieder/m-emil');
  const box = page.getByRole('region', { name: /Beitrag/ }).or(page.locator('section.box').filter({ hasText: 'Gewählter Beitrag' }));
  await expect(box.first()).toContainText('nicht festgelegt – es gilt der Mindestbeitrag (12,00 €)');
  await expect(box.first()).toContainText('November (Beitrittsmonat)');
  await page.getByRole('button', { name: 'Beitrag ändern' }).click();
  const dialog = page.getByRole('dialog', { name: 'Beitrag ändern' });
  await dialog.getByLabel('Beitrag je Beitragsjahr').fill('10');
  await expect(dialog.getByText('Mindestens 12,00 € (§ 5 Abs. 1–2).')).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Speichern' })).toBeDisabled();
  await dialog.getByLabel('Beitrag je Beitragsjahr').fill('24,50');
  await dialog.getByLabel('Einzugsmonat').selectOption('3');
  await expect(dialog).toContainText('Einzug im März statt November');
  await dialog.getByRole('button', { name: 'Speichern' }).click();
  await expect(dialog).toBeHidden();
  const b = geschrieben.filter(g => g.tabelle === 'beitraege');
  expect(b.map(g => g.methode)).toEqual(['PATCH', 'POST']);
  expect(b[1].inhalt).toEqual({ mitglied_id: 'm-emil', erklaert_am: null, betrag: 2450, einzugsmonat: 3 });
});

test('Mitglied: Ermäßigung mit Vorstandsbeschluss und Stichentscheid', async ({ page }) => {
  await angemeldet(page);
  await mitgliederNachbilden(page);
  const geschrieben = await beitraegeNachbilden(page);
  await page.goto('./#/mitglieder/m-emil');
  await page.getByRole('button', { name: 'Ermäßigung / Erlass' }).click();
  const dialog = page.getByRole('dialog', { name: 'Ermäßigung oder Erlass' });
  const knopf = dialog.getByRole('button', { name: 'Eintragen' });
  await dialog.getByLabel('Ermäßigter Beitrag').fill('6');
  await dialog.getByLabel('Ja-Stimmen').fill('2');
  await dialog.getByLabel('Nein-Stimmen').fill('2');
  await expect(dialog.getByRole('status')).toContainText('Kein Beschluss');
  await dialog.getByLabel(/Vorsitz \(bzw. Stellvertretung\) hat mit Ja gestimmt/).check();
  await expect(dialog.getByRole('status')).toContainText('Beschlossen (2 : 2');
  await dialog.getByLabel('Ja-Stimmen').fill('3');
  await dialog.getByLabel('Nein-Stimmen').fill('3');
  await expect(dialog.getByRole('status')).toContainText('Höchstens vier Stimmen');
  await dialog.getByLabel('Ja-Stimmen').fill('2');
  await dialog.getByLabel('Nein-Stimmen').fill('2');
  await expect(dialog.getByRole('status')).toContainText('Beschlossen (2 : 2');
  await expect(knopf).toBeDisabled();
  await dialog.getByLabel('Gemeinnützige Arbeit (kurz)').fill('Mitarbeit Sommerfest');
  await knopf.click();
  await expect(dialog).toBeHidden();
  const n = geschrieben.find(g => g.tabelle === 'nachlaesse');
  expect(n?.inhalt).toMatchObject({ mitglied_id: 'm-emil', beitragsjahr_beginn: '2026-11-01', art: 'ermaessigung', betrag: 600, ja_stimmen: 2, nein_stimmen: 2, stichentscheid: true, taetigkeit: 'Mitarbeit Sommerfest' });
});

test('Eigener Beitrag: keine Knöpfe, Hinweis', async ({ page }) => {
  await angemeldet(page);
  await mitgliederNachbilden(page);
  await beitraegeNachbilden(page);
  await page.goto('./#/mitglieder/m-carla');
  await expect(page.getByText('Den eigenen Beitrag pflegt ein anderes Vorstandsmitglied.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Beitrag ändern' })).toHaveCount(0);
});

test('Vorsitz: Mindestbeitrag nur mit Zweidrittelmehrheit, Gäste zählen nicht', async ({ page }) => {
  await angemeldet(page, 'anna.beispiel@example.org', 'vorsitz');
  await mitgliederNachbilden(page);
  const geschrieben = await beitraegeNachbilden(page);
  await page.goto('./#/beitraege');
  await page.getByRole('button', { name: 'Neuer Beschluss der MV' }).click();
  const dialog = page.getByRole('dialog', { name: /Mindestbeitrag/ });
  await expect(dialog).toContainText('Gäste zählen nicht');
  await dialog.getByLabel('Neuer Mindestbeitrag').fill('15');
  await dialog.getByLabel('Gilt ab').fill('2028-01-01');
  await dialog.getByLabel('Ja-Stimmen').fill('15');
  await dialog.getByLabel('Anwesende Personen').fill('24');
  await expect(dialog.getByRole('status')).toContainText('Keine Zweidrittelmehrheit (15 von 24; nötig 16');
  await expect(dialog.getByRole('button', { name: 'Beschluss eintragen' })).toBeDisabled();
  await dialog.getByLabel('Ja-Stimmen').fill('16');
  await dialog.getByRole('button', { name: 'Beschluss eintragen' }).click();
  await expect(dialog).toBeHidden();
  expect(geschrieben.find(g => g.tabelle === 'mindestbeitraege')?.inhalt).toEqual({ betrag: 1500, gueltig_ab: '2028-01-01', beschluss_am: '2027-03-15', ja_stimmen: 16, anwesende: 24 });
});

test('Mitglied mit Stundung: Fälligkeit und Einzug getrennt', async ({ page }) => {
  await angemeldet(page);
  await mitgliederNachbilden(page);
  await beitraegeNachbilden(page);
  await page.goto('./#/mitglieder/m-kruemel');
  await expect(page.locator('dd').filter({ hasText: '01.11.2026 · Einzug 01.03.2027' })).toContainText('120,00 €');
  // aus dem Aufnahmeantrag übernommen (B2c)
  await expect(page.locator('dd').filter({ hasText: '120,00 € je Beitragsjahr' })).toContainText('laut Antrag vom 20.11.2026');
});

test('Administrator ohne Mitglied: Beitrag ändern, aber keine Ermäßigung', async ({ page }) => {
  await angemeldet(page, 'admin@example.org', 'admin');
  await mitgliederNachbilden(page);
  await beitraegeNachbilden(page);
  await page.goto('./#/mitglieder/m-emil');
  await expect(page.getByRole('button', { name: 'Beitrag ändern' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Ermäßigung / Erlass' })).toHaveCount(0);
});
