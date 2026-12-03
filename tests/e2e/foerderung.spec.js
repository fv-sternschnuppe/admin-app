import { expect, test } from '@playwright/test';
import { angemeldet, mitgliederNachbilden, SUPABASE, vereinNachbilden } from './supabase.js';

/** @param {Partial<Record<string, any>>} x */
const wunsch = x => ({
  id: 'w', titel: 'X', beschreibung: '', kategorie: 'material', herkunft: 'kita', eingereicht_am: '2027-01-12', betrag_geschaetzt: null, stand: 'eingereicht',
  beratung_am: null, beschluss_am: null, verfahren: null, ja_stimmen: null, nein_stimmen: null, enthaltungen: null, stichentscheid: null, fundstelle: null,
  betrag_beschlossen: null, grund: null, entschieden_am: null, erfasst_am: '2027-01-14T09:00:00Z', erfasst_von_mitglied: 'm-anna', entschieden_von_mitglied: null, ...x,
});
const WUENSCHE = [
  wunsch({ id: 'w-lese', titel: 'Zuschuss Leseecke', kategorie: 'weiterleitung', herkunft: 'verein', eingereicht_am: '2027-01-25', betrag_geschaetzt: 70000 }),
  wunsch({ id: 'w-wild', titel: 'Ausflug zum Wildpark', beschreibung: 'Bus und Eintritt für die Vorschulkinder', kategorie: 'projekt', eingereicht_am: '2027-01-20', betrag_geschaetzt: 60000 }),
  wunsch({ id: 'w-bau', titel: 'Bewegungsbaustelle für die Igelgruppe', beschreibung: 'Schaumstoffelemente, Balancierbalken, Matten', eingereicht_am: '2027-01-12', betrag_geschaetzt: 85000, stand: 'beratung', beratung_am: '2027-02-03' }),
  wunsch({ id: 'w-fest', titel: 'Sommerfest 2027', kategorie: 'projekt', herkunft: 'verein', eingereicht_am: '2027-01-05', betrag_geschaetzt: 25000, stand: 'beschlossen', beschluss_am: '2027-01-08', verfahren: 'umlauf', ja_stimmen: 4, nein_stimmen: 0, enthaltungen: 0, stichentscheid: false, betrag_beschlossen: 25000, entschieden_am: '2027-01-08', entschieden_von_mitglied: 'm-anna' }),
  wunsch({ id: 'w-gard', titel: 'Neue Gardinen Gruppenraum', eingereicht_am: '2027-01-04', betrag_geschaetzt: 40000, stand: 'abgelehnt', beschluss_am: '2027-01-06', verfahren: 'sitzung', ja_stimmen: 0, nein_stimmen: 4, enthaltungen: 0, stichentscheid: false, grund: 'Aufgabe des Trägers (§ 2 Abs. 5)', entschieden_am: '2027-01-06', entschieden_von_mitglied: 'm-anna' }),
];
const AEMTER = [['m-anna', 'vorsitz'], ['m-ben', 'stv_vorsitz'], ['m-carla', 'kassenwart'], ['m-david', 'schriftwart']].map(([mitglied_id, amt]) => ({ mitglied_id, amt, von: '2026-11-22', bis: null }));
const VERLAUF = [
  { geaendert_am: '2027-01-20T18:00:00+00:00', aktion: 'geaendert', alt: { stand: 'eingereicht', beratung_am: null }, neu: { stand: 'beratung', beratung_am: '2027-02-03' }, geaendert_von_mitglied: 'm-anna', rolle: 'authenticated' },
  { geaendert_am: '2027-01-14T09:00:00+00:00', aktion: 'angelegt', alt: null, neu: { id: 'w-bau', titel: 'Bewegungsbaustelle für die Igelgruppe' }, geaendert_von_mitglied: 'm-anna', rolle: 'authenticated' },
];

/**
 * Förderwünsche, Ämter, Kasse (frei verfügbar) und Verlauf nachbilden; liefert die Aufrufe der Funktionen.
 * @param {import('@playwright/test').Page} page
 * @param {{ antwort?: { status: number, json: object } }} [o]
 */
async function foerderungNachbilden(page, o = {}) {
  /** @type {{ name: string, inhalt: any }[]} */
  const aufrufe = [];
  await page.route(`${SUPABASE}/rest/v1/foerderwuensche*`, route => route.fulfill({ json: WUENSCHE }));
  await page.route(`${SUPABASE}/rest/v1/zweckbindungen?*`, route => route.fulfill({ json: [{ id: 'z', bezeichnung: 'Sommerfest', art: 'spende', betrag: 73600, seit: '2027-01-01', aufgeloest_am: null }] }));
  await page.route(`${SUPABASE}/rest/v1/zweckbindungen_stand*`, route => route.fulfill({ json: [{ id: 'z', verwendet: 0, rest: 73600 }] }));
  await page.route(`${SUPABASE}/rest/v1/zweckbindung_verwendungen*`, route => route.fulfill({ json: [] }));
  await page.route(`${SUPABASE}/rest/v1/kontostaende*`, route => route.fulfill({ json: [{ konto_id: 'giro', stand: 128450 }, { konto_id: 'bar', stand: 8620 }] }));
  await page.route(`${SUPABASE}/rest/v1/audit_log*`, route => route.fulfill({ json: VERLAUF }));
  await page.route(`${SUPABASE}/rest/v1/aemter*`, route => {
    const m = new URL(route.request().url()).searchParams.get('mitglied_id')?.replace(/^eq\./, '');
    return route.fulfill({ json: m ? AEMTER.filter(a => a.mitglied_id === m) : AEMTER });
  });
  await page.route(`${SUPABASE}/rest/v1/rpc/*`, route => {
    const name = new URL(route.request().url()).pathname.split('/').pop() ?? '';
    aufrufe.push({ name, inhalt: route.request().postDataJSON() });
    if (o.antwort) return route.fulfill(o.antwort);
    return name === 'foerderwunsch_speichern' ? route.fulfill({ json: 'w-lese' }) : route.fulfill({ status: 204 });
  });
  return aufrufe;
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-02-10T12:00:00+01:00'));
  await vereinNachbilden(page);
});

test('Förderung: Kacheln, offene Wünsche, Filter mit Summe (Vorsitz, S1, S5)', async ({ page }) => {
  await angemeldet(page, 'anna.beispiel@example.org', 'vorsitz');
  await mitgliederNachbilden(page);
  await foerderungNachbilden(page);
  await page.goto('./#/foerderung');
  await expect(page.getByRole('heading', { name: 'Förderung', level: 1 })).toBeVisible();
  await expect(page.locator('.kachel').filter({ hasText: 'Offen' })).toContainText('3');
  await expect(page.locator('.kachel').filter({ hasText: 'Offen' })).toContainText('geschätzt 2.150,00 € · 1 in Beratung');
  await expect(page.locator('.kachel').filter({ hasText: 'Beschlossen 2027' })).toContainText('250,00 €');
  await expect(page.locator('.kachel').filter({ hasText: 'Frei verfügbar' })).toContainText('634,70 €');
  const tabelle = page.locator('table.foerderwuensche');
  await expect(tabelle.locator('tbody tr')).toHaveCount(3);
  await expect(tabelle.getByRole('row', { name: /Bewegungsbaustelle/ })).toContainText('in Beratung');
  await expect(tabelle.getByRole('row', { name: /Bewegungsbaustelle/ })).toContainText('Sitzung 03.02.2027');
  await expect(tabelle.getByRole('row', { name: /Leseecke/ })).toContainText('a · Weiterleitung');
  await page.getByRole('button', { name: 'Beschlossen (1)' }).click();
  await expect(tabelle.getByRole('row', { name: /Sommerfest/ })).toContainText('Umlauf 08.01.2027 · alle zugestimmt');
  await expect(tabelle.locator('tr.summe')).toContainText('250,00 €');
  await page.getByRole('button', { name: 'Abgelehnt / zurückgezogen (1)' }).click();
  await expect(tabelle.getByRole('row', { name: /Gardinen/ })).toContainText('0 : 4 · Aufgabe des Trägers');
  await page.getByRole('button', { name: 'Alle', exact: true }).click();
  await expect(tabelle.locator('tbody tr:not(.summe)')).toHaveCount(5);
  await page.getByRole('searchbox', { name: 'Titel suchen' }).fill('wild');
  await expect(tabelle.locator('tbody tr:not(.summe)')).toHaveCount(1);
});

test('Wunsch erfassen: Pflichtfelder, Kategorie, Aufruf, weiter zum Wunsch (S2)', async ({ page }) => {
  await angemeldet(page, 'anna.beispiel@example.org', 'vorsitz');
  await mitgliederNachbilden(page);
  const aufrufe = await foerderungNachbilden(page);
  await page.goto('./#/foerderung');
  await page.getByRole('button', { name: 'Wunsch erfassen' }).click();
  const dialog = page.getByRole('dialog', { name: 'Förderwunsch erfassen' });
  await expect(dialog).toContainText('§ 2 Abs. 5');
  await dialog.getByRole('button', { name: 'Erfassen' }).click();
  await expect(dialog).toContainText('Bitte einen Titel angeben.');
  await expect(dialog).toContainText('Bitte eine Kategorie wählen.');
  expect(aufrufe).toHaveLength(0);
  await dialog.getByLabel('Titel').fill('Zuschuss Leseecke');
  await dialog.getByLabel('a · Weiterleitung an den Träger').check();
  await dialog.getByLabel('Verein').check();
  await dialog.getByLabel('Geschätzter Betrag').fill('700,00');
  await dialog.getByRole('button', { name: 'Erfassen' }).click();
  await expect(page).toHaveURL(/#\/foerderung\/wunsch\/w-lese$/);
  expect(aufrufe[0]).toEqual({ name: 'foerderwunsch_speichern', inhalt: {
    wunsch: null, titel: 'Zuschuss Leseecke', beschreibung: '', kategorie: 'weiterleitung', herkunft: 'verein', eingereicht_am: '2027-02-10', betrag_geschaetzt: 70000,
  } });
  await expect(page.getByRole('heading', { name: 'Zuschuss Leseecke' })).toBeVisible();
});

test('Wunsch ansehen: Ablauf, Angaben, Verlauf; Beschluss in der Sitzung eintragen (S3, S4)', async ({ page }) => {
  await angemeldet(page, 'anna.beispiel@example.org', 'vorsitz');
  await mitgliederNachbilden(page);
  const aufrufe = await foerderungNachbilden(page);
  await page.goto('./#/foerderung/wunsch/w-bau');
  await expect(page.getByRole('heading', { name: 'Bewegungsbaustelle für die Igelgruppe' })).toBeVisible();
  const ablauf = page.getByRole('list', { name: 'Ablauf' });
  await expect(ablauf.locator('li.jetzt')).toContainText('in Beratung');
  await expect(ablauf.locator('li.spaeter')).toHaveCount(2);
  await expect(page.locator('#wunsch-box').locator('..')).toContainText('§ 2 Abs. 2 b – Anschaffung von Spiel-, Lern- und Beschäftigungsmaterial');
  await expect(page.locator('#wunsch-box').locator('..')).toContainText('Vorstandssitzung am 03.02.2027');
  const verlauf = page.locator('ol.verlauf');
  await expect(verlauf).toContainText('Stand: eingereicht → in Beratung');
  await expect(verlauf).toContainText('Anna Beispiel');
  await expect(page.getByRole('button', { name: 'Löschen …' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Beschluss eintragen …' }).click();
  const dialog = page.getByRole('dialog', { name: 'Beschluss eintragen' });
  await expect(dialog.getByLabel('Datum')).toHaveValue('2027-02-03');
  await expect(dialog.getByLabel('Beschlossener Betrag')).toHaveValue('850,00');
  await expect(dialog).toContainText('Obergrenze für die Umsetzung; geschätzt 850,00 €');
  await dialog.getByLabel('Beschlossener Betrag').fill('800,00');
  await dialog.locator('#beschluss-ja').fill('1');
  await dialog.locator('#beschluss-nein').fill('1');
  await expect(dialog).toContainText('Ohne einfache Mehrheit ist der Wunsch nicht beschlossen');
  await dialog.getByLabel(/Stichentscheid/).check();
  await expect(dialog.locator('.berechnet')).toContainText('angenommen');
  await expect(dialog).toContainText('mehr als die Hälfte seiner 4 Mitglieder');
  await dialog.locator('#beschluss-ja').fill('3');
  await expect(dialog.locator('.berechnet')).toContainText('angenommen – einfache Mehrheit der abgegebenen gültigen Stimmen (3 von 4');
  await expect(dialog).not.toContainText('mehr als die Hälfte');
  await expect(dialog).toContainText('Frei verfügbar sind derzeit 634,70 €');
  await expect(dialog).toContainText('über dem frei verfügbaren Geld');
  await dialog.getByLabel('Fundstelle').fill('Protokoll Vorstandssitzung 03.02.2027, TOP 4');
  await dialog.getByRole('button', { name: 'Beschluss eintragen' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Der Beschluss ist eingetragen.' })).toBeVisible();
  expect(aufrufe[0]).toEqual({ name: 'foerderwunsch_beschluss', inhalt: {
    wunsch: 'w-bau', ergebnis: 'beschlossen', beschluss_am: '2027-02-03', verfahren: 'sitzung', ja_stimmen: 3, nein_stimmen: 1, enthaltungen: 0, stichentscheid: false,
    betrag_beschlossen: 80000, fundstelle: 'Protokoll Vorstandssitzung 03.02.2027, TOP 4', grund: null,
  } });
});

test('Beschluss im Umlauf: alle Vorstandsmitglieder; Ablehnung mit Grund (S4)', async ({ page }) => {
  await angemeldet(page, 'anna.beispiel@example.org', 'vorsitz');
  await mitgliederNachbilden(page);
  const aufrufe = await foerderungNachbilden(page);
  await page.goto('./#/foerderung/wunsch/w-wild');
  await page.getByRole('button', { name: 'Beschluss eintragen …' }).click();
  const dialog = page.getByRole('dialog', { name: 'Beschluss eintragen' });
  await dialog.getByLabel('abgelehnt').check();
  await dialog.getByLabel(/Umlaufbeschluss/).check();
  await expect(dialog.locator('#beschluss-ja')).toHaveValue('4');
  await expect(dialog.locator('#beschluss-nein')).toHaveCount(0);
  await expect(dialog.locator('.berechnet')).toContainText('abgelehnt – alle 4 Vorstandsmitglieder haben zugestimmt');
  await dialog.locator('#beschluss-ja').fill('3');
  await expect(dialog).toContainText('Umlauf nur, wenn alle Vorstandsmitglieder zugestimmt haben');
  await dialog.locator('#beschluss-ja').fill('4');
  await dialog.getByRole('button', { name: 'Beschluss eintragen' }).click();
  await expect(dialog).toContainText('Bitte einen Grund angeben.');
  await dialog.getByLabel('Grund der Ablehnung').fill('Ausflug zahlt der Träger');
  await dialog.getByRole('button', { name: 'Beschluss eintragen' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Der Beschluss ist eingetragen.' })).toBeVisible();
  expect(aufrufe[0].inhalt).toMatchObject({ ergebnis: 'abgelehnt', verfahren: 'umlauf', ja_stimmen: 4, nein_stimmen: 0, enthaltungen: 0, stichentscheid: false, betrag_beschlossen: null, grund: 'Ausflug zahlt der Träger' });
});

test('In Beratung, zurückziehen, löschen; Fehler der Datenbank (S3)', async ({ page }) => {
  await angemeldet(page, 'anna.beispiel@example.org', 'vorsitz');
  await mitgliederNachbilden(page);
  const aufrufe = await foerderungNachbilden(page);
  await page.goto('./#/foerderung/wunsch/w-lese');
  await page.getByRole('button', { name: 'In Beratung …' }).click();
  const beratung = page.getByRole('dialog', { name: 'In Beratung nehmen' });
  await beratung.getByLabel('Vorstandssitzung am').fill('2027-03-03');
  await beratung.getByRole('button', { name: 'Speichern' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Der Wunsch ist in Beratung.' })).toBeVisible();
  expect(aufrufe.at(-1)).toEqual({ name: 'foerderwunsch_beratung', inhalt: { wunsch: 'w-lese', beratung_am: '2027-03-03' } });

  await page.getByRole('button', { name: 'Zurückziehen …' }).click();
  const zurueck = page.getByRole('dialog', { name: 'Wunsch zurückziehen' });
  await expect(zurueck.getByRole('button', { name: 'Zurückziehen' })).toBeDisabled();
  await zurueck.getByLabel('Grund').fill('vom Träger übernommen');
  await zurueck.getByRole('button', { name: 'Zurückziehen' }).click();
  expect(aufrufe.at(-1)).toEqual({ name: 'foerderwunsch_zurueckziehen', inhalt: { wunsch: 'w-lese', grund: 'vom Träger übernommen' } });

  await page.getByRole('button', { name: 'Löschen …' }).click();
  await page.getByRole('dialog', { name: 'Wunsch löschen' }).getByRole('button', { name: 'Löschen' }).click();
  await expect(page).toHaveURL(/#\/foerderung$/);
  expect(aufrufe.at(-1)).toEqual({ name: 'foerderwunsch_loeschen', inhalt: { wunsch: 'w-lese' } });
});

test('Ablehnung der Datenbank erscheint im Dialog; Entscheidung endgültig (S5)', async ({ page }) => {
  await angemeldet(page, 'anna.beispiel@example.org', 'vorsitz');
  await mitgliederNachbilden(page);
  await foerderungNachbilden(page, { antwort: { status: 400, json: { code: '23514', message: 'x' } } });
  await page.goto('./#/foerderung/wunsch/w-gard');
  await expect(page.getByRole('button', { name: 'Zurückziehen …' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Bearbeiten' })).toHaveCount(0);
  await expect(page.locator('#wunsch-box').locator('..')).toContainText('Aufgabe des Trägers (§ 2 Abs. 5)');
  await page.getByRole('button', { name: 'Beschluss korrigieren …' }).click();
  const dialog = page.getByRole('dialog', { name: 'Beschluss korrigieren' });
  await expect(dialog.getByLabel('abgelehnt')).toBeDisabled();
  await expect(dialog.getByLabel('Grund der Ablehnung')).toHaveCount(0);
  await dialog.getByLabel('Fundstelle').fill('Protokoll 06.01.2027, TOP 2');
  await dialog.getByRole('button', { name: 'Speichern' }).click();
  await expect(dialog).toContainText('Die Datenbank hat abgelehnt');
});

test('Ohne Amt (Administrator) nur lesen; mobil Karten ohne Erfassen (S6)', async ({ page }) => {
  await angemeldet(page, 'admin@example.org', 'admin');
  await foerderungNachbilden(page);
  await page.goto('./#/foerderung');
  await expect(page.locator('table.foerderwuensche')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Wunsch erfassen' })).toHaveCount(0);
  await expect(page.getByText('Förderwünsche pflegt der Vorstand (F53).')).toBeVisible();
  await page.goto('./#/foerderung/wunsch/w-bau');
  await expect(page.getByRole('button', { name: 'Beschluss eintragen …' })).toHaveCount(0);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('./#/foerderung');
  const karten = page.locator('.karten.nur-schmal-karten');
  await expect(karten.locator('li')).toHaveCount(3);
  await expect(karten.locator('li').filter({ hasText: 'Bewegungsbaustelle' })).toContainText('in Beratung');
  await expect(page.getByText('Erfassen und Beschlüsse eintragen am Computer.')).toBeVisible();
});

test('Mobil: Wunsch lesen ohne Schaltflächen, Ablauf untereinander (Vorsitz, S6)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await angemeldet(page, 'anna.beispiel@example.org', 'vorsitz');
  await mitgliederNachbilden(page);
  await foerderungNachbilden(page);
  await page.goto('./#/foerderung/wunsch/w-bau');
  await expect(page.getByRole('list', { name: 'Ablauf' })).toContainText('in Beratung');
  await expect(page.getByRole('button', { name: 'Beschluss eintragen …' })).toBeHidden();
  await expect(page.getByRole('button', { name: 'Bearbeiten' })).toBeHidden();
});
