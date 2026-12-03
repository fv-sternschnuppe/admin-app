import { describe, expect, it } from 'vitest';
import {
  vorstandAm, beratung, beschluss, ladeFoerderwuensche, ladeFrei, ladeVerlauf, loeschen, pruefeBeschluss, pruefeWunsch, speichern, zurueckziehen,
} from '../../js/daten/foerderung.js';
import { KATEGORIEN, beschlussHindernis, beschlussfaehigFraglich, offen, schritte, summeBeschlossen, ueberFrei } from '../../js/regeln/foerderung.js';

/** @param {Partial<import('../../js/regeln/foerderung.js').Stimmen>} x */
const st = x => ({ ja: 0, nein: 0, enthaltungen: 0, stichentscheid: false, ...x });

describe('Regeln zu Förderwünschen (ADR 0026)', () => {
  it('Kategorien nach § 2 Abs. 2 a–c, Teilhabe ist keine', () => {
    expect(KATEGORIEN).toEqual({ weiterleitung: 'a', material: 'b', projekt: 'c' });
    expect('teilhabe' in KATEGORIEN).toBe(false);
  });

  it('offen und mögliche Schritte; abgelehnt und zurückgezogen endgültig (F55)', () => {
    expect(offen('eingereicht')).toBe(true);
    expect(offen('beratung')).toBe(true);
    expect(offen('beschlossen')).toBe(false);
    expect(schritte('eingereicht')).toContain('loeschen');
    expect(schritte('beratung')).toEqual(['aendern', 'beratung', 'beschluss', 'zurueckziehen']);
    expect(schritte('beschlossen')).toEqual(['korrigieren']);
    expect(schritte('abgelehnt')).toEqual(['korrigieren']);
    expect(schritte('zurueckgezogen')).toEqual([]);
  });

  it('Sitzung: einfache Mehrheit der gültigen Stimmen, Enthaltungen zählen nicht, Stichentscheid (§ 7 Abs. 5)', () => {
    expect(beschlussHindernis('beschlossen', 'sitzung', st({ ja: 3, nein: 1 }), 4)).toBeNull();
    expect(beschlussHindernis('beschlossen', 'sitzung', st({ ja: 1, enthaltungen: 3 }), 4)).toBeNull();
    expect(beschlussHindernis('beschlossen', 'sitzung', st({ ja: 2, nein: 2 }), 4)).toBe('mehrheit');
    expect(beschlussHindernis('beschlossen', 'sitzung', st({ ja: 2, nein: 2, stichentscheid: true }), 4)).toBeNull();
    expect(beschlussHindernis('abgelehnt', 'sitzung', st({ ja: 2, nein: 2 }), 4)).toBeNull();
    expect(beschlussHindernis('abgelehnt', 'sitzung', st({ ja: 3, nein: 1 }), 4)).toBe('keine_mehrheit');
    expect(beschlussHindernis('abgelehnt', 'sitzung', st({ enthaltungen: 2 }), 4)).toBeNull();
    expect(beschlussHindernis('beschlossen', 'sitzung', st({}), 4)).toBe('keine');
    expect(beschlussHindernis('beschlossen', 'sitzung', st({ ja: 3, nein: 1, enthaltungen: 1 }), 4)).toBe('zuviele');
  });

  it('Umlauf: alle Vorstandsmitglieder stimmen dem Ergebnis zu (§ 7 Abs. 7)', () => {
    expect(beschlussHindernis('beschlossen', 'umlauf', st({ ja: 4 }), 4)).toBeNull();
    expect(beschlussHindernis('abgelehnt', 'umlauf', st({ ja: 4 }), 4)).toBeNull();
    expect(beschlussHindernis('beschlossen', 'umlauf', st({ ja: 3 }), 4)).toBe('umlauf');
    expect(beschlussHindernis('beschlossen', 'umlauf', st({ ja: 0 }), 0)).toBe('umlauf');
    expect(beschlussHindernis('beschlossen', 'umlauf', st({ ja: 5 }), 4)).toBe('umlauf');
    expect(beschlussHindernis('beschlossen', 'umlauf', st({ ja: 4, nein: 1 }), 4)).toBe('umlauf');
    expect(beschlussHindernis('beschlossen', 'umlauf', st({ ja: 4, enthaltungen: 1 }), 4)).toBe('umlauf');
    expect(beschlussHindernis('beschlossen', 'umlauf', st({ ja: 4, stichentscheid: true }), 4)).toBe('umlauf');
  });

  it('Beschlussfähigkeit nur als Hinweis: nicht mehr als die Hälfte hat abgestimmt (§ 7 Abs. 4)', () => {
    expect(beschlussfaehigFraglich(st({ ja: 2 }), 4)).toBe(true);
    expect(beschlussfaehigFraglich(st({ ja: 2, enthaltungen: 1 }), 4)).toBe(false);
    expect(beschlussfaehigFraglich(st({ ja: 2, nein: 1 }), 5)).toBe(false);
  });

  it('Summe der Beschlüsse je Jahr; Hinweis über frei verfügbar (F54)', () => {
    const w = [
      { stand: /** @type {const} */ ('beschlossen'), beschluss_am: '2027-02-03', betrag_beschlossen: 80000 },
      { stand: /** @type {const} */ ('beschlossen'), beschluss_am: '2027-03-10', betrag_beschlossen: 25000 },
      { stand: /** @type {const} */ ('beschlossen'), beschluss_am: '2026-12-01', betrag_beschlossen: 9900 },
      { stand: /** @type {const} */ ('abgelehnt'), beschluss_am: '2027-03-03', betrag_beschlossen: null },
      { stand: /** @type {const} */ ('eingereicht'), beschluss_am: null, betrag_beschlossen: null },
    ];
    expect(summeBeschlossen(w, 2027)).toBe(105000);
    expect(summeBeschlossen(w, 2026)).toBe(9900);
    expect(ueberFrei(80000, 63470)).toBe(true);
    expect(ueberFrei(63470, 63470)).toBe(false);
  });
});

/** @param {Partial<import('../../js/daten/foerderung.js').WunschFormular>} x @returns {import('../../js/daten/foerderung.js').WunschFormular} */
const wf = x => ({ titel: 'Bewegungsbaustelle für die Igelgruppe', beschreibung: 'Matten', kategorie: 'material', herkunft: 'kita', eingereicht: '2027-01-12', betrag: '850,00 €', ...x });
/** @param {Partial<import('../../js/daten/foerderung.js').BeschlussFormular>} x @returns {import('../../js/daten/foerderung.js').BeschlussFormular} */
const bf = x => ({ ergebnis: 'beschlossen', datum: '2027-02-03', verfahren: 'sitzung', ja: '3', nein: '1', enthaltungen: '0', stichentscheid: false, betrag: '800', fundstelle: 'Protokoll, TOP 4', grund: '', ...x });
const k = { heute: '2027-02-10', eingereicht: '2027-01-12', vorstand: 4 };

describe('Förderwünsche prüfen', () => {
  it('Wunsch: Pflichtfelder, Längen, Datum, Betrag optional', () => {
    expect(pruefeWunsch(wf({}), '2027-02-10')).toEqual({});
    expect(pruefeWunsch(wf({ betrag: '', beschreibung: 'Zeile 1\nZeile 2' }), '2027-02-10')).toEqual({});
    expect(pruefeWunsch(wf({ titel: ' ', kategorie: '', herkunft: '', eingereicht: '' }), '2027-02-10'))
      .toEqual({ titel: 'fehlt', kategorie: 'fehlt', herkunft: 'fehlt', eingereicht: 'fehlt' });
    expect(pruefeWunsch(wf({ titel: 'x'.repeat(81), beschreibung: 'x'.repeat(1001), eingereicht: '2027-02-11', betrag: '0' }), '2027-02-10'))
      .toEqual({ titel: 'lang', beschreibung: 'lang', eingereicht: 'zukunft', betrag: 'format' });
    expect(pruefeWunsch(wf({ titel: 'a\tb', beschreibung: 'a\u0007', eingereicht: '12.01.2027', kategorie: /** @type {any} */ ('teilhabe') }), '2027-02-10'))
      .toEqual({ titel: 'format', beschreibung: 'format', eingereicht: 'format', kategorie: 'fehlt' });
  });

  it('Beschluss: Datum, Stimmen zum Ergebnis, Betrag, Grund, Fundstelle', () => {
    expect(pruefeBeschluss(bf({}), k)).toEqual({});
    expect(pruefeBeschluss(bf({ ja: '2', nein: '2' }), k)).toEqual({ stimmen: 'mehrheit' });
    expect(pruefeBeschluss(bf({ ja: '2', nein: '2', stichentscheid: true }), k)).toEqual({});
    expect(pruefeBeschluss(bf({ verfahren: 'umlauf', ja: '4', nein: '', enthaltungen: '' }), k)).toEqual({});
    expect(pruefeBeschluss(bf({ verfahren: 'umlauf', ja: '4', nein: '1', enthaltungen: '' }), k)).toEqual({ stimmen: 'umlauf' });
    expect(pruefeBeschluss(bf({ verfahren: 'umlauf', ja: '4', nein: 'x' }), k)).toEqual({ stimmen: 'format' });
    expect(pruefeBeschluss(bf({ ja: 'drei' }), k)).toEqual({ stimmen: 'format' });
    expect(pruefeBeschluss(bf({ datum: '2027-02-11', betrag: '' }), k)).toEqual({ datum: 'zukunft', betrag: 'fehlt' });
    expect(pruefeBeschluss(bf({ datum: '2027-01-11', betrag: '-5' }), k)).toEqual({ datum: 'vor_eingang', betrag: 'format' });
    expect(pruefeBeschluss(bf({ datum: '' }), k)).toEqual({ datum: 'fehlt' });
    expect(pruefeBeschluss(bf({ datum: '3.2.2027', fundstelle: 'x'.repeat(201) }), k)).toEqual({ datum: 'format', fundstelle: 'format' });
    expect(pruefeBeschluss(bf({ ergebnis: 'abgelehnt', ja: '0', nein: '4', betrag: '' }), k)).toEqual({ grund: 'fehlt' });
    expect(pruefeBeschluss(bf({ ergebnis: 'abgelehnt', ja: '0', nein: '4', grund: 'x'.repeat(201) }), k)).toEqual({ grund: 'format' });
    expect(pruefeBeschluss(bf({ ergebnis: 'abgelehnt', ja: '0', nein: '4' }), { ...k, korrektur: true })).toEqual({});
    expect(pruefeBeschluss(bf({ ergebnis: 'abgelehnt' }), { ...k, korrektur: true })).toEqual({ stimmen: 'keine_mehrheit' });
  });
});

/**
 * Nachgebildeter Client: jede Kette endet in der Antwort je Tabelle bzw. Funktion.
 * @param {Record<string, { data?: any, error?: any }>} antwort
 */
function client(antwort) {
  /** @type {any[]} */
  const aufrufe = [];
  const kette = (/** @type {string} */ t) => {
    const p = new Proxy({}, {
      get: (_, name) => name === 'then'
        ? (/** @type {any} */ ok) => Promise.resolve({ data: null, error: null, ...antwort[t] }).then(ok)
        : (/** @type {any[]} */ ...x) => { aufrufe.push([t, name, ...x]); return p; },
    });
    return p;
  };
  return {
    aufrufe,
    from: (/** @type {string} */ t) => kette(t),
    rpc: (/** @type {string} */ name, /** @type {object} */ args) => { aufrufe.push(['rpc', name, args]); return kette(name); },
  };
}

describe('Förderwünsche laden und schreiben', () => {
  it('laden mit Ämtern; Fehler: null', async () => {
    const c = client({ foerderwuensche: { data: [{ id: 'w1' }] }, aemter: { data: [{ mitglied_id: 'm1', von: '2024-01-01', bis: null }] } });
    expect(await ladeFoerderwuensche(c)).toEqual({ wuensche: [{ id: 'w1' }], aemter: [{ mitglied_id: 'm1', von: '2024-01-01', bis: null }] });
    expect(c.aufrufe).toContainEqual(['foerderwuensche', 'order', 'eingereicht_am', { ascending: false }]);
    expect(await ladeFoerderwuensche(client({ foerderwuensche: { error: { code: '42501' } } }))).toBeNull();
    expect(await ladeFoerderwuensche(client({}))).toEqual({ wuensche: [], aemter: [] });
  });

  it('Vorstand am Tag: Amtsende einschließlich, Lücke, Beginn (für den Umlauf)', () => {
    const aemter = [
      { mitglied_id: 'anna', von: '2024-01-01', bis: null }, { mitglied_id: 'rita', von: '2024-01-01', bis: '2027-01-31' },
      { mitglied_id: 'ben', von: '2027-03-01', bis: null }, { mitglied_id: 'carla', von: '2024-01-01', bis: null },
    ];
    expect(vorstandAm(aemter, '2027-01-31')).toBe(3);
    expect(vorstandAm(aemter, '2027-02-15')).toBe(2);
    expect(vorstandAm(aemter, '2027-03-01')).toBe(3);
  });

  it('speichern, Beratung, Beschluss (Sitzung, Umlauf, Ablehnung), zurückziehen, löschen; Fehler', async () => {
    const c = client({ foerderwunsch_speichern: { data: 'w1' }, foerderwunsch_loeschen: { error: { code: '42501' } } });
    expect(await speichern(c, null, wf({ titel: ' Bewegungsbaustelle ', beschreibung: ' Matten ' }))).toEqual({ wert: 'w1' });
    expect(c.aufrufe[0]).toEqual(['rpc', 'foerderwunsch_speichern', {
      wunsch: null, titel: 'Bewegungsbaustelle', beschreibung: 'Matten', kategorie: 'material', herkunft: 'kita', eingereicht_am: '2027-01-12', betrag_geschaetzt: 85000,
    }]);
    await speichern(c, 'w1', wf({ betrag: ' ' }));
    expect(c.aufrufe[1][2]).toMatchObject({ wunsch: 'w1', betrag_geschaetzt: null });
    await beratung(c, 'w1', '2027-02-03');
    expect(c.aufrufe[2]).toEqual(['rpc', 'foerderwunsch_beratung', { wunsch: 'w1', beratung_am: '2027-02-03' }]);
    await beschluss(c, 'w1', bf({ ja: '2', nein: '2', stichentscheid: true }));
    expect(c.aufrufe[3][2]).toEqual({
      wunsch: 'w1', ergebnis: 'beschlossen', beschluss_am: '2027-02-03', verfahren: 'sitzung', ja_stimmen: 2, nein_stimmen: 2, enthaltungen: 0,
      stichentscheid: true, betrag_beschlossen: 80000, fundstelle: 'Protokoll, TOP 4', grund: null,
    });
    await beschluss(c, 'w1', bf({ verfahren: 'umlauf', ja: '4', nein: '', enthaltungen: '', fundstelle: ' ' }));
    expect(c.aufrufe[4][2]).toMatchObject({ verfahren: 'umlauf', ja_stimmen: 4, nein_stimmen: 0, enthaltungen: 0, stichentscheid: false, fundstelle: null });
    await beschluss(c, 'w2', bf({ ergebnis: 'abgelehnt', ja: '0', nein: '4', grund: ' Aufgabe des Trägers ' }));
    expect(c.aufrufe[5][2]).toMatchObject({ ergebnis: 'abgelehnt', betrag_beschlossen: null, grund: 'Aufgabe des Trägers' });
    await zurueckziehen(c, 'w3', ' selbst beschafft ');
    expect(c.aufrufe[6]).toEqual(['rpc', 'foerderwunsch_zurueckziehen', { wunsch: 'w3', grund: 'selbst beschafft' }]);
    expect(await loeschen(c, 'w4')).toEqual({ fehler: 'recht' });
    expect(await speichern({ from: () => null }, null, wf({}))).toEqual({ fehler: 'fehler' });
  });

  it('frei verfügbar: Kontostände ohne gebundene Rest-Beträge; ohne Daten null', async () => {
    const c = client({
      zweckbindungen: { data: [{ id: 'z1', aufgeloest_am: null }] }, zweckbindungen_stand: { data: [{ id: 'z1', verwendet: 1000, rest: 4000 }] },
      kontostaende: { data: [{ stand: 10000 }, { stand: '2000' }] },
    });
    expect(await ladeFrei(c)).toBe(8000);
    expect(await ladeFrei(client({ kontostaende: { error: { code: '42501' } } }))).toBeNull();
    expect(await ladeFrei(client({ zweckbindungen: { error: { code: '42501' } } }))).toBeNull();
  });

  it('Verlauf: nur geänderte Felder ohne technische, Name der ändernden Person; Fehler: null', async () => {
    const c = client({
      audit_log: { data: [
        { geaendert_am: '2027-01-20T18:00:00Z', aktion: 'geaendert', alt: { stand: 'eingereicht', entschieden_am: null }, neu: { stand: 'beratung', entschieden_am: null }, geaendert_von_mitglied: 'm-anna', rolle: 'authenticated' },
        { geaendert_am: '2027-01-14T09:00:00Z', aktion: 'angelegt', alt: null, neu: { id: 'w1', titel: 'X' }, geaendert_von_mitglied: null, rolle: 'postgres' },
      ] },
      mitglieder: { data: [{ id: 'm-anna', art: 'natuerlich', vorname: 'Anna', nachname: 'Beispiel', organisation: null }] },
    });
    expect(await ladeVerlauf(c, 'w1')).toEqual([
      { am: '2027-01-20T18:00:00Z', aktion: 'geaendert', rolle: 'authenticated', felder: [{ feld: 'stand', alt: 'eingereicht', neu: 'beratung' }], von: 'Anna Beispiel' },
      { am: '2027-01-14T09:00:00Z', aktion: 'angelegt', rolle: 'postgres', felder: [], von: null },
    ]);
    expect(c.aufrufe).toContainEqual(['audit_log', 'eq', 'tabelle', 'foerderwuensche']);
    expect(c.aufrufe).toContainEqual(['audit_log', 'eq', 'datensatz_id', 'w1']);
    expect(await ladeVerlauf(client({ audit_log: { error: { code: '42501' } } }), 'w1')).toBeNull();
  });
});
