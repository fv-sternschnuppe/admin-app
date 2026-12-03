import { expect, test } from '@playwright/test';
import { angemeldet, mitgliederNachbilden, SUPABASE, vereinNachbilden } from './supabase.js';

/** @param {Partial<Record<string, any>>} x */
const projekt = x => ({
  id: 'w', titel: 'X', beschreibung: '', kategorie: 'material', herkunft: 'kita', eingereicht_am: '2027-01-12', betrag_geschaetzt: null, stand: 'beschlossen',
  beratung_am: null, beschluss_am: '2027-02-03', verfahren: 'sitzung', ja_stimmen: 3, nein_stimmen: 1, enthaltungen: 0, stichentscheid: false, fundstelle: null,
  betrag_beschlossen: 80000, grund: null, entschieden_am: '2027-02-03', erfasst_am: '2027-01-14T09:00:00Z', erfasst_von_mitglied: 'm-anna', entschieden_von_mitglied: 'm-anna',
  umgesetzt_am: null, umgesetzt_text: null, umgesetzt_von_mitglied: null, abgerechnet_am: null, bericht: null, abgerechnet_von_mitglied: null,
  ruecknahme_am: null, ruecknahme_grund: null, ruecknahme_von_mitglied: null, zweckbindung_id: null, ...x,
});
const PROJEKTE = [
  projekt({ id: 'w-bau', titel: 'Bewegungsbaustelle für die Igelgruppe', beschreibung: 'Schaumstoffelemente, Balancierbalken, Matten', betrag_geschaetzt: 85000,
    fundstelle: 'Protokoll Vorstandssitzung 03.02.2027, TOP 4', zweckbindung_id: 'z-bau' }),
  projekt({ id: 'w-lese', titel: 'Zuschuss Leseecke', kategorie: 'weiterleitung', herkunft: 'verein', stand: 'umgesetzt', beschluss_am: '2027-03-03', ja_stimmen: 4, nein_stimmen: 0,
    betrag_beschlossen: 70000, umgesetzt_am: '2027-04-02', umgesetzt_text: 'Leseecke eingerichtet', umgesetzt_von_mitglied: 'm-anna' }),
  projekt({ id: 'w-fest', titel: 'Sommerfest 2027', kategorie: 'projekt', herkunft: 'verein', beschluss_am: '2027-01-08', verfahren: 'umlauf', ja_stimmen: 4, nein_stimmen: 0, betrag_beschlossen: 25000 }),
  projekt({ id: 'w-wild', titel: 'Ausflug zum Wildpark', kategorie: 'projekt', stand: 'abgerechnet', beschluss_am: '2027-03-03', betrag_beschlossen: 60000, umgesetzt_am: '2027-04-23',
    abgerechnet_am: '2027-04-30', bericht: 'Busfahrt und Eintritt für die Vorschulgruppe; günstiger durch Gruppenrabatt.', abgerechnet_von_mitglied: 'm-carla' }),
];
/** @param {string} id @param {string} wunsch @param {string} buchung @param {number} betrag */
const ausgabe = (id, wunsch, buchung, betrag) => ({ id, wunsch_id: wunsch, buchung_id: buchung, betrag, verwendung_id: null, zugeordnet_am: '2027-02-10T10:00:00Z',
  zugeordnet_von_mitglied: 'm-carla', geloest_am: null, geloest_von_mitglied: null, loesung_grund: null });
const AUSGABEN = [ausgabe('a1', 'w-bau', 'b14', 21400), ausgabe('a2', 'w-bau', 'b21', 54990), ausgabe('a3', 'w-lese', 'b31', 70000), ausgabe('a4', 'w-wild', 'b40', 56240)];
/** @param {string} id @param {string} nummer @param {string} datum @param {number} betrag @param {string} wer @param {string} text */
const buchung = (id, nummer, datum, betrag, wer, text) => ({ id, nummer, datum, betrag, art: 'ausgabe', kategorie_id: 'k-material', gegenpartei: wer, text, storno_von: null });
const BUCHUNGEN = [
  buchung('b14', '2027-0014', '2027-02-09', -21400, 'Spielzeugkiste Wildeshausen', 'Matten und Balancierbalken'),
  buchung('b21', '2027-0021', '2027-02-24', -54990, 'Turnhallen-Bedarf Beispiel', 'Schaumstoffelemente'),
  buchung('b31', '2027-0031', '2027-03-15', -70000, 'Träger der Kita Sternschnuppe', 'Zuschuss Leseecke'),
  buchung('b40', '2027-0040', '2027-04-23', -56240, 'Busunternehmen Beispiel', 'Busfahrt Wildpark'),
  buchung('b27', '2027-0027', '2027-03-02', -5840, 'Spielzeugkiste Wildeshausen', 'Bezüge für Matten'),
];
const BELEGE = ['b14', 'b21', 'b31', 'b40'].map(b => ({ id: `l-${b}`, buchung_id: b, art: 'beleg', rueckzug_freigegeben_am: null }));
const AEMTER = [['m-anna', 'vorsitz'], ['m-ben', 'stv_vorsitz'], ['m-carla', 'kassenwart'], ['m-david', 'schriftwart']].map(([mitglied_id, amt]) => ({ mitglied_id, amt, von: '2026-11-22', bis: null }));

/** Mittelverwendung 2027 wie die Datenbank (`mittelverwendung(jahr)`) */
const MITTEL = {
  jahr: 2027, ideell: 207450, ideell_projekte: 202630, kategorien: { weiterleitung: 70000, material: 76390, projekt: 56240 },
  projekte: PROJEKTE.map(p => ({ id: p.id, titel: p.titel, kategorie: p.kategorie, herkunft: p.herkunft, stand: p.stand, umgesetzt_am: p.umgesetzt_am,
    abgerechnet_am: p.abgerechnet_am, bericht: p.bericht, ausgegeben: AUSGABEN.filter(a => a.wunsch_id === p.id).reduce((s, a) => s + a.betrag, 0) })),
};

/** Wert eines Filters aus der Adresse (`id=eq.x`, `id=in.(a,b)`) @param {URL} url @param {string} feld */
function filter(url, feld) {
  const w = url.searchParams.get(feld);
  if (!w) return null;
  return w.startsWith('eq.') ? [w.slice(3)] : w.replace(/^in\.\(|\)$/g, '').split(',').map(x => x.replace(/"/g, ''));
}

/**
 * Projekte, Ausgaben, Buchungen, Belege, Zweckbindung, Ämter nachbilden; liefert die Aufrufe der Funktionen.
 * @param {import('@playwright/test').Page} page
 * @param {{ antwort?: { status: number, json: object }, belege?: object[] }} [o]
 */
async function projekteNachbilden(page, o = {}) {
  /** @type {{ name: string, inhalt: any }[]} */
  const aufrufe = [];
  await page.route(`${SUPABASE}/rest/v1/foerderwuensche*`, route => {
    const url = new URL(route.request().url());
    const id = filter(url, 'id');
    if (id && route.request().headers().accept?.includes('vnd.pgrst.object')) {
      return route.fulfill({ json: PROJEKTE.find(p => p.id === id[0]) ?? null, headers: { 'content-type': 'application/vnd.pgrst.object+json' } });
    }
    return route.fulfill({ json: PROJEKTE.filter(p => !id || id.includes(p.id)) });
  });
  await page.route(`${SUPABASE}/rest/v1/projekt_ausgaben*`, route => {
    const url = new URL(route.request().url());
    const w = filter(url, 'wunsch_id');
    return route.fulfill({ json: AUSGABEN.filter(a => !w || w.includes(a.wunsch_id)) });
  });
  await page.route(`${SUPABASE}/rest/v1/projekt_erhoehungen*`, route => route.fulfill({ json: [] }));
  await page.route(`${SUPABASE}/rest/v1/buchungen*`, route => {
    const url = new URL(route.request().url());
    const ids = filter(url, 'id');
    if (url.searchParams.get('art') === 'eq.storno') return route.fulfill({ json: [] });
    return route.fulfill({ json: BUCHUNGEN.filter(b => !ids || ids.includes(b.id)) });
  });
  await page.route(`${SUPABASE}/rest/v1/belege*`, route => {
    const url = new URL(route.request().url());
    const ids = filter(url, 'buchung_id');
    const alle = o.belege ?? BELEGE;
    if (url.searchParams.get('art') === 'eq.verwendungsbestaetigung') return route.fulfill({ json: alle.filter((/** @type {any} */ b) => b.art === 'verwendungsbestaetigung') });
    return route.fulfill({ json: alle.filter((/** @type {any} */ b) => !ids || ids.includes(b.buchung_id)) });
  });
  await page.route(`${SUPABASE}/rest/v1/kategorien*`, route => route.fulfill({ json: [{ id: 'k-material', bereich: 'ideell' }] }));
  await page.route(`${SUPABASE}/rest/v1/zweckbindungen?*`, route => route.fulfill({ json: [{ id: 'z-bau', bezeichnung: 'Bewegungsbaustelle für die Igelgruppe', art: 'beschluss', betrag: 80000, seit: '2027-02-04', aufgeloest_am: null }] }));
  await page.route(`${SUPABASE}/rest/v1/zweckbindungen_stand*`, route => route.fulfill({ json: [{ id: 'z-bau', verwendet: 76390, rest: 3610 }] }));
  await page.route(`${SUPABASE}/rest/v1/zweckbindung_verwendungen*`, route => route.fulfill({ json: [] }));
  await page.route(`${SUPABASE}/rest/v1/kontostaende*`, route => route.fulfill({ json: [{ konto_id: 'giro', stand: 128450 }, { konto_id: 'bar', stand: 8620 }] }));
  await page.route(`${SUPABASE}/rest/v1/audit_log*`, route => route.fulfill({ json: [] }));
  await page.route(`${SUPABASE}/rest/v1/aemter*`, route => {
    const m = new URL(route.request().url()).searchParams.get('mitglied_id')?.replace(/^eq\./, '');
    if (m && !AEMTER.some(a => a.mitglied_id === m)) return route.fallback();
    return route.fulfill({ json: m ? AEMTER.filter(a => a.mitglied_id === m) : AEMTER });
  });
  await page.route(`${SUPABASE}/rest/v1/rpc/*`, route => {
    const name = new URL(route.request().url()).pathname.split('/').pop() ?? '';
    aufrufe.push({ name, inhalt: route.request().postDataJSON() });
    if (o.antwort) return route.fulfill(o.antwort);
    if (name === 'mittelverwendung') return route.fulfill({ json: MITTEL });
    return route.fulfill({ status: 204 });
  });
  return aufrufe;
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-05-10T12:00:00+02:00'));
  await vereinNachbilden(page);
});

test('Projekte: Kacheln, laufende mit Budget und Rest, Filter, Hinweis Bestätigung (Vorsitz, S1)', async ({ page }) => {
  await angemeldet(page, 'anna.beispiel@example.org', 'vorsitz');
  await mitgliederNachbilden(page);
  await projekteNachbilden(page);
  await page.goto('./#/foerderung/projekte');
  await expect(page.getByRole('navigation', { name: 'Förderung' }).getByRole('link', { name: 'Projekte' })).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('.kachel').filter({ hasText: 'In Umsetzung' })).toContainText('Budget 1.750,00 € · ausgegeben 1.463,90 €');
  await expect(page.locator('.kachel').filter({ hasText: 'Abgerechnet 2027' })).toContainText('562,40 €');
  await expect(page.locator('.kachel').filter({ hasText: 'Abgerechnet 2027' })).toContainText('1 Projekt · 37,60 € wieder frei');
  const tabelle = page.locator('table.projekte');
  await expect(tabelle.locator('tbody tr:not(.summe)')).toHaveCount(3);
  const bau = tabelle.getByRole('row', { name: /Bewegungsbaustelle/ });
  await expect(bau).toContainText('2 Ausgaben · Zweckbindung');
  await expect(bau).toContainText('Sitzung · 3 : 1');
  await expect(bau).toContainText('763,90 €');
  await expect(bau).toContainText('36,10 €');
  await expect(bau).toContainText('in Umsetzung');
  await expect(tabelle.getByRole('row', { name: /Leseecke/ })).toContainText('Bestätigung des Trägers fehlt');
  await expect(tabelle.getByRole('row', { name: /Sommerfest/ })).toContainText('Umlauf · alle');
  await expect(tabelle.locator('tr.summe')).toContainText('286,10 €');
  await page.getByRole('button', { name: 'Abgerechnet (1)' }).click();
  await expect(tabelle.getByRole('row', { name: /Wildpark/ })).toContainText('abgerechnet 30.04.2027');
  await page.getByRole('button', { name: 'Alle', exact: true }).click();
  await expect(tabelle.locator('tbody tr:not(.summe)')).toHaveCount(4);
  await page.getByRole('link', { name: 'Förderwünsche' }).click();
  await page.getByRole('button', { name: 'Beschlossen (4)' }).click();
  await expect(page.locator('table.foerderwuensche').getByRole('row', { name: /Wildpark/ })).toContainText('abgerechnet');
});

test('Projekt ansehen: Ablauf, Budget, Zweckbindung, Ausgaben; zuordnen mit Budget-Warnung (Kassenwart, S2, S3)', async ({ page }) => {
  await angemeldet(page);
  await mitgliederNachbilden(page);
  const aufrufe = await projekteNachbilden(page);
  await page.goto('./#/foerderung/wunsch/w-bau');
  await expect(page.getByRole('heading', { name: 'Bewegungsbaustelle für die Igelgruppe', level: 1 })).toBeVisible();
  const ablauf = page.getByRole('list', { name: 'Ablauf' });
  await expect(ablauf.locator('li.jetzt')).toContainText('in Umsetzung');
  await expect(ablauf).toContainText('03.02.2027 · 800,00 €');
  const budget = page.locator('#projekt-budget').locator('..');
  await expect(budget).toContainText('800,00 €');
  await expect(budget).toContainText('763,90 €');
  await expect(budget).toContainText('36,10 €');
  await expect(budget.getByRole('link', { name: 'Bewegungsbaustelle für die Igelgruppe' })).toHaveAttribute('href', '#/kasse/zweckbindung/z-bau');
  await expect(budget).toContainText('Rest 36,10 € gebunden');
  const ausgaben = page.locator('#projekt-ausgaben').locator('..');
  await expect(ausgaben.getByRole('link', { name: '2027-0014' })).toBeVisible();
  await expect(ausgaben).toContainText('Turnhallen-Bedarf Beispiel');
  await expect(page.locator('#projekt-beschluss').locator('..')).toContainText('800,00 € (geschätzt 850,00 €)');
  await expect(page.getByRole('button', { name: 'Geld binden …' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Abrechnen …' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Beschluss korrigieren …' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Ausgabe zuordnen …' }).click();
  const dialog = page.getByRole('dialog', { name: 'Ausgabe zuordnen' });
  await expect(dialog).toContainText('Rest 36,10 €');
  await dialog.getByLabel('Ausgabe').selectOption({ label: '2027-0027 · 02.03.2027 · Spielzeugkiste Wildeshausen · 58,40 € · Bezüge für Matten' });
  await expect(dialog.getByLabel('Betrag')).toHaveValue('58,40');
  await expect(dialog).toContainText('Das sind 22,30 € mehr als der Rest des Budgets.');
  await expect(dialog.getByRole('button', { name: 'Zuordnen', exact: true })).toBeDisabled();
  await expect(dialog.getByRole('button', { name: 'Erhöhung eintragen …' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Nur 36,10 € zuordnen' }).click();
  await dialog.getByRole('button', { name: 'Zuordnen', exact: true }).click();
  await expect(page.getByText('Die Ausgabe ist zugeordnet.')).toBeVisible();
  expect(aufrufe).toContainEqual({ name: 'projekt_zuordnen', inhalt: { wunsch: 'w-bau', buchung: 'b27', betrag: 3610 } });

  await page.getByRole('button', { name: 'Zuordnung von Buchung 2027-0014 lösen' }).click();
  const loesen = page.getByRole('dialog', { name: 'Zuordnung lösen' });
  await expect(loesen.getByRole('button', { name: 'Lösen' })).toBeDisabled();
  await loesen.getByLabel('Grund').fill('falsches Projekt');
  await loesen.getByRole('button', { name: 'Lösen' }).click();
  await expect(page.getByText('Die Zuordnung ist gelöst.')).toBeVisible();
  expect(aufrufe).toContainEqual({ name: 'projekt_loesen', inhalt: { ausgabe: 'a1', grund: 'falsches Projekt' } });
});

test('Erhöhung im Umlauf, umgesetzt melden (Vorsitz ohne Kasse)', async ({ page }) => {
  await angemeldet(page, 'anna.beispiel@example.org', 'vorsitz');
  await mitgliederNachbilden(page);
  const aufrufe = await projekteNachbilden(page);
  await page.goto('./#/foerderung/wunsch/w-bau');
  await expect(page.getByRole('heading', { name: 'Bewegungsbaustelle für die Igelgruppe', level: 1 })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Ausgabe zuordnen …' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Lösen' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Erhöhung eintragen …' }).click();
  const dialog = page.getByRole('dialog', { name: 'Erhöhung eintragen' });
  await dialog.getByLabel('Zusätzlicher Betrag').fill('22,30');
  await expect(dialog).toContainText('Neues Budget: 822,30 €');
  await dialog.getByLabel('Umlaufbeschluss (§ 7 Abs. 7)').check();
  await expect(dialog.getByLabel('Ja')).toHaveValue('4');
  await dialog.getByLabel('Fundstelle').fill('Umlauf per E-Mail');
  await dialog.getByRole('button', { name: 'Erhöhung eintragen' }).click();
  await expect(page.getByText('Die Erhöhung ist eingetragen.')).toBeVisible();
  expect(aufrufe).toContainEqual({ name: 'projekt_erhoehen', inhalt: {
    wunsch: 'w-bau', betrag: 2230, beschluss_am: '2027-05-10', verfahren: 'umlauf', ja_stimmen: 4, nein_stimmen: 0, enthaltungen: 0, stichentscheid: false, fundstelle: 'Umlauf per E-Mail',
  } });

  await page.getByRole('button', { name: 'Umgesetzt …' }).click();
  const um = page.getByRole('dialog', { name: 'Umgesetzt melden' });
  await um.getByLabel('Umgesetzt am').fill('2027-05-08');
  await um.getByLabel('Was wurde umgesetzt?').fill('Baustelle aufgebaut');
  await um.getByRole('button', { name: 'Speichern' }).click();
  await expect(page.getByText('Die Umsetzung ist eingetragen.')).toBeVisible();
  expect(aufrufe).toContainEqual({ name: 'projekt_umgesetzt', inhalt: { wunsch: 'w-bau', am: '2027-05-08', text: 'Baustelle aufgebaut' } });
});

test('Weiterleitung: Bestätigung des Trägers fehlt, Abrechnen gesperrt; mit Bestätigung abrechnen (Kassenwart, S4, S5)', async ({ page }) => {
  await angemeldet(page);
  await mitgliederNachbilden(page);
  await projekteNachbilden(page);
  await page.goto('./#/foerderung/wunsch/w-lese');
  await expect(page.getByText('Zum Abrechnen fehlt die Verwendungsbestätigung des Trägers.')).toBeVisible();
  const pruef = page.locator('#projekt-pruef').locator('..');
  await expect(pruef.locator('li.warn')).toContainText('Verwendungsbestätigung des Trägers – noch nicht hochgeladen');
  await expect(pruef).toContainText('umgesetzt gemeldet am 02.04.2027');
  await page.getByRole('button', { name: 'Abrechnen …' }).click();
  await expect(page.getByRole('dialog', { name: 'Projekt abrechnen' }).getByRole('button', { name: 'Abrechnen' })).toBeDisabled();

  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await vereinNachbilden(page);
  await angemeldet(page);
  await mitgliederNachbilden(page);
  const aufrufe = await projekteNachbilden(page, { belege: [...BELEGE, { id: 'l-best', buchung_id: 'b31', art: 'verwendungsbestaetigung', rueckzug_freigegeben_am: null }] });
  await page.reload();
  await expect(page.getByText('Zum Abrechnen fehlt die Verwendungsbestätigung des Trägers.')).toHaveCount(0);
  await page.getByRole('button', { name: 'Abrechnen …' }).click();
  const dialog = page.getByRole('dialog', { name: 'Projekt abrechnen' });
  await expect(dialog).toContainText('Verwendungsbestätigung des Trägers liegt vor');
  await expect(dialog).toContainText('wird frei');
  await dialog.getByRole('button', { name: 'Abrechnen' }).click();
  await expect(dialog).toContainText('Bitte einen kurzen Bericht schreiben.');
  await dialog.getByLabel('Kurzbericht').fill('Regale und Bücher für die Leseecke.');
  await dialog.getByRole('button', { name: 'Abrechnen' }).click();
  await expect(page.getByText('Das Projekt ist abgerechnet.')).toBeVisible();
  expect(aufrufe).toContainEqual({ name: 'projekt_abrechnen', inhalt: { wunsch: 'w-lese', am: '2027-05-10', bericht: 'Regale und Bücher für die Leseecke.' } });
});

test('Abgerechnet: Bericht; zurücknehmen nur ein anderes Vorstandsmitglied; Fehler der Datenbank', async ({ page }) => {
  await angemeldet(page);
  await mitgliederNachbilden(page);
  await projekteNachbilden(page);
  await page.goto('./#/foerderung/wunsch/w-wild');
  await expect(page.locator('#projekt-beschluss').locator('..')).toContainText('günstiger durch Gruppenrabatt');
  await expect(page.getByRole('list', { name: 'Ablauf' }).locator('li.jetzt')).toContainText('30.04.2027');
  await expect(page.getByRole('button', { name: 'Abrechnung zurücknehmen …' })).toHaveCount(0);

  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await vereinNachbilden(page);
  await angemeldet(page, 'anna.beispiel@example.org', 'vorsitz');
  await mitgliederNachbilden(page);
  await projekteNachbilden(page, { antwort: { status: 400, json: { code: '23514', message: 'x' } } });
  await page.reload();
  await page.getByRole('button', { name: 'Abrechnung zurücknehmen …' }).click();
  const dialog = page.getByRole('dialog', { name: 'Abrechnung zurücknehmen' });
  await dialog.getByLabel('Grund').fill('Rechnung kam nachträglich');
  await dialog.getByRole('button', { name: 'Zurücknehmen' }).click();
  await expect(dialog).toContainText('Die Datenbank hat abgelehnt');
});

test('Beschlossen ohne Ausgaben: Beschluss korrigieren, Geld binden (Kassenwart)', async ({ page }) => {
  await angemeldet(page);
  await mitgliederNachbilden(page);
  const aufrufe = await projekteNachbilden(page);
  await page.goto('./#/foerderung/wunsch/w-fest');
  await expect(page.getByText('Noch keine Ausgaben zugeordnet.')).toBeVisible();
  await expect(page.getByText(/Kein Geld gebunden/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Beschluss korrigieren …' })).toBeVisible();
  await page.getByRole('button', { name: 'Geld binden …' }).click();
  const dialog = page.getByRole('dialog', { name: 'Geld binden' });
  await expect(dialog).toContainText('Zweckbindung über 250,00 €');
  await dialog.getByRole('button', { name: 'Binden' }).click();
  await expect(page.getByText('Das Geld ist gebunden.')).toBeVisible();
  expect(aufrufe).toContainEqual({ name: 'projekt_binden', inhalt: { wunsch: 'w-fest' } });
});

test('Mobil: Projekte als Karten lesen, keine Schaltflächen (Schriftwart, S8)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await angemeldet(page, 'david.schreiber@example.org', 'schriftwart');
  await mitgliederNachbilden(page);
  await projekteNachbilden(page);
  await page.goto('./#/foerderung/projekte');
  const karten = page.locator('.karten.nur-schmal-karten li');
  await expect(karten).toHaveCount(3);
  await expect(karten.filter({ hasText: 'Bewegungsbaustelle' })).toContainText('763,90 € von 800,00 €');
  await expect(karten.filter({ hasText: 'Leseecke' })).toContainText('Bestätigung des Trägers fehlt');
  await expect(page.getByText('Zuordnen und abrechnen am Computer.')).toBeVisible();
  await page.goto('./#/foerderung/wunsch/w-bau');
  await expect(page.getByRole('heading', { name: 'Bewegungsbaustelle für die Igelgruppe', level: 1 })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Erhöhung eintragen …' })).toBeHidden();
});

test('Mittelverwendung: Summen je Kategorie, Projekte, Druckansicht A4 (Vorsitz, S6, S7)', async ({ page }) => {
  await angemeldet(page, 'anna.beispiel@example.org', 'vorsitz');
  await mitgliederNachbilden(page);
  const aufrufe = await projekteNachbilden(page);
  await page.goto('./#/foerderung/projekte');
  await page.getByRole('link', { name: 'Mittelverwendung' }).click();
  const summen = page.locator('#mittel-summen').locator('..');
  await expect(summen).toContainText('Für die Kita ausgegeben 2027');
  await expect(summen.locator('.kat-summe')).toContainText('a · Weiterleitung an den Träger700,00 €');
  await expect(summen.locator('.kat-summe')).toContainText('Ausgaben im ideellen Bereich ohne Projekt48,20 €');
  await expect(summen.locator('.kat-summe')).toContainText('Summe2.074,50 €');
  expect(aufrufe).toContainEqual({ name: 'mittelverwendung', inhalt: { jahr: 2027 } });
  const projekte = page.locator('#mittel-projekte').locator('..');
  await expect(projekte.getByRole('row', { name: /Wildpark/ })).toContainText('562,40 €');
  await expect(projekte.getByRole('row', { name: /Wildpark/ })).toContainText('abgerechnet');

  await page.getByRole('button', { name: 'Druckansicht' }).click();
  const a4 = page.getByRole('article', { name: 'Mittelverwendung 2027' });
  await expect(a4).toContainText('Nach Art der Förderung (§ 2 Abs. 2 und 3)');
  await expect(a4).toContainText('sonstige Ausgaben im ideellen Bereich');
  const wild = a4.locator('.projekt').filter({ hasText: 'Wildpark' });
  await expect(wild).toContainText('beschlossen 600,00 € · verwendet 562,40 €');
  await expect(wild).toContainText('c · Wunsch der Kita · Beschluss 03.03.2027 · abgerechnet 30.04.2027');
  await expect(wild).toContainText('Gruppenrabatt');
  await expect(a4.locator('.projekt').filter({ hasText: 'Leseecke' })).toContainText('Bestätigung des Trägers ausstehend');
  await expect(a4.locator('.projekt').filter({ hasText: 'Sommerfest' })).toContainText('Umlaufbeschluss 08.01.2027 · in Umsetzung');
  await page.getByRole('button', { name: 'Zurück' }).click();
  await expect(page.locator('#mittel-summen')).toBeVisible();
});

test('Weiterleitung: Beleg nachreichen führt zur Buchung (Kassenwart, S4)', async ({ page }) => {
  await angemeldet(page);
  await mitgliederNachbilden(page);
  await projekteNachbilden(page);
  await page.goto('./#/foerderung/wunsch/w-lese');
  await expect(page.getByRole('link', { name: 'Beleg nachreichen …' })).toHaveAttribute('href', '#/kasse/buchung/b31');
});
