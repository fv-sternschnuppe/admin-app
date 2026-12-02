import { describe, expect, it } from 'vitest';
import { ablehnen, einreichen, erstatten, freigeben, ladeAuslagen, ladeKonto, pruefeAntrag, zurueckziehen } from '../../js/daten/auslagen.js';
import { belegPfad, PFAD_MUSTER } from '../../js/daten/belege.js';
import { darfEntscheiden, darfZurueckziehen, entscheidenHindernis, erstattbar, gegenpartei, stand } from '../../js/regeln/auslagen.js';

/** @param {Partial<import('../../js/regeln/auslagen.js').AuslageKurz>} x */
const a = x => ({ fuer_mitglied_id: 'm-ben', eingereicht_von_mitglied: 'm-ben', freigegeben_am: null, abgelehnt_am: null, zurueckgezogen_am: null, erstattet_am: null, ...x });

describe('Regeln zum Auslagenersatz (§ 7 Abs. 8)', () => {
  it('Stand aus den Zeitpunkten', () => {
    expect(stand(a({}))).toBe('offen');
    expect(stand(a({ freigegeben_am: 't' }))).toBe('freigegeben');
    expect(stand(a({ freigegeben_am: 't', erstattet_am: 't' }))).toBe('erstattet');
    expect(stand(a({ abgelehnt_am: 't' }))).toBe('abgelehnt');
    expect(stand(a({ zurueckgezogen_am: 't' }))).toBe('zurueckgezogen');
  });

  it('freigeben: jedes andere Vorstandsmitglied, nicht für sich, nicht wer erfasst hat, nur offen', () => {
    expect(darfEntscheiden(a({}), 'm-anna', true)).toBe(true);
    expect(darfEntscheiden(a({}), 'm-ben', true)).toBe(false);
    const helfer = a({ fuer_mitglied_id: null, eingereicht_von_mitglied: 'm-carla' });
    expect(darfEntscheiden(helfer, 'm-carla', true)).toBe(false);
    expect(darfEntscheiden(helfer, 'm-david', true)).toBe(true);
    expect(darfEntscheiden(a({ fuer_mitglied_id: 'm-carla', eingereicht_von_mitglied: 'm-ben' }), 'm-carla', true)).toBe(false);
    expect(darfEntscheiden(a({}), 'm-anna', false)).toBe(false);
    expect(darfEntscheiden(a({}), null, true)).toBe(false);
    expect(darfEntscheiden(a({ freigegeben_am: 't' }), 'm-anna', true)).toBe(false);
    expect(entscheidenHindernis(a({}), 'm-ben')).toBe('eigener');
    expect(entscheidenHindernis(helfer, 'm-carla')).toBe('erfasst');
    expect(entscheidenHindernis(a({}), 'm-anna')).toBeNull();
  });

  it('zurückziehen nur, wer erfasst hat, solange offen; erstatten nur freigegeben', () => {
    expect(darfZurueckziehen(a({}), 'm-ben')).toBe(true);
    expect(darfZurueckziehen(a({}), 'm-anna')).toBe(false);
    expect(darfZurueckziehen(a({ freigegeben_am: 't' }), 'm-ben')).toBe(false);
    expect(darfZurueckziehen(a({}), null)).toBe(false);
    expect(erstattbar(a({ freigegeben_am: 't' }))).toBe(true);
    expect(erstattbar(a({}))).toBe(false);
    expect(erstattbar(a({ freigegeben_am: 't', erstattet_am: 't' }))).toBe(false);
  });

  it('Gegenpartei höchstens 70 Zeichen', () => {
    expect(gegenpartei(' Ben Muster ')).toBe('Ben Muster (Auslagenersatz)');
    expect(gegenpartei('x'.repeat(80))).toHaveLength(70);
  });

  it('Belegpfad mit Präfix auslagen/', () => {
    const p = belegPfad(2027, '0F8FAD5B-D9CB-469F-A165-70867728950E', 'image/jpeg', 'auslagen/');
    expect(p).toBe('auslagen/2027/0f8fad5b-d9cb-469f-a165-70867728950e.jpg');
    expect(PFAD_MUSTER.test(p)).toBe(true);
    expect(PFAD_MUSTER.test('andere/2027/0f8fad5b-d9cb-469f-a165-70867728950e.jpg')).toBe(false);
  });
});

const KATEGORIEN = [
  { id: 'verw', aktiv: true, richtung: 'ausgabe', schluessel: null },
  { id: 'spenden', aktiv: true, richtung: 'einnahme', schluessel: null },
  { id: 'beitraege', aktiv: true, richtung: 'beide', schluessel: 'mitgliedsbeitraege' },
];
/** @param {Partial<import('../../js/daten/auslagen.js').AntragFormular>} x @returns {import('../../js/daten/auslagen.js').AntragFormular} */
const f = x => ({
  fuer: 'ich', fuerMitglied: '', fuerName: '', ausgabeAm: '2027-02-05', betrag: '23,80', bezahltBei: 'Druckerei Beispiel', zweck: 'Plakate Sommerfest',
  kategorie: 'verw', erstattung: 'ueberweisung', iban: 'DE89 3704 0044 0532 0130 00', kontoinhaber: 'Ben Muster', ...x,
});

describe('Antrag prüfen', () => {
  const k = { heute: '2027-02-10', kategorien: KATEGORIEN };
  it('gültig', () => expect(pruefeAntrag(f({}), k)).toEqual({}));
  it('Fehler je Feld', () => {
    expect(pruefeAntrag(f({ fuer: 'mitglied' }), k).fuer).toBe('fehlt');
    expect(pruefeAntrag(f({ fuer: 'name', fuerName: ' ' }), k).fuer).toBe('fehlt');
    expect(pruefeAntrag(f({ ausgabeAm: '2027-02-11' }), k).ausgabeAm).toBe('zukunft');
    expect(pruefeAntrag(f({ ausgabeAm: '' }), k).ausgabeAm).toBe('fehlt');
    expect(pruefeAntrag(f({ betrag: '0' }), k).betrag).toBe('format');
    expect(pruefeAntrag(f({ bezahltBei: 'x'.repeat(71) }), k).bezahltBei).toBe('lang');
    expect(pruefeAntrag(f({ zweck: 'a\nb' }), k).zweck).toBe('format');
    expect(pruefeAntrag(f({ kategorie: 'spenden' }), k).kategorie).toBe('richtung');
    expect(pruefeAntrag(f({ kategorie: 'beitraege' }), k).kategorie).toBe('richtung');
    expect(pruefeAntrag(f({ kategorie: '' }), k).kategorie).toBeUndefined();
    expect(pruefeAntrag(f({ iban: 'DE89370400440532013001' }), k).iban).toBe('pruefziffer');
    expect(pruefeAntrag(f({ iban: '' }), k).iban).toBe('fehlt');
    expect(pruefeAntrag(f({ kontoinhaber: '' }), k).kontoinhaber).toBe('fehlt');
    expect(pruefeAntrag(f({ erstattung: 'bar', iban: '', kontoinhaber: '' }), k)).toEqual({});
  });
});

/**
 * Nachgebildeter Client mit Speicher: jede Kette endet in der Antwort.
 * @param {Record<string, { data?: any, error?: any }>} antwort
 */
function client(antwort) {
  /** @type {any[]} */
  const aufrufe = [];
  const kette = (/** @type {string} */ t) => {
    const k = new Proxy({}, {
      get: (_, name) => name === 'then'
        ? (/** @type {any} */ ok) => Promise.resolve({ data: null, error: null, ...antwort[t] }).then(ok)
        : (/** @type {any[]} */ ...x) => { aufrufe.push([t, name, ...x]); return k; },
    });
    return k;
  };
  return {
    aufrufe,
    from: (/** @type {string} */ t) => kette(t),
    rpc: (/** @type {string} */ name, /** @type {object} */ args) => { aufrufe.push(['rpc', name, args]); return kette(name); },
    storage: { from: () => ({ remove: async (/** @type {string[]} */ p) => { aufrufe.push(['storage', 'remove', p]); return { data: antwort.remove?.data ?? p.map(name => ({ name })), error: null }; } }) },
  };
}
const PFAD = 'auslagen/2027/0f8fad5b-d9cb-469f-a165-70867728950e.jpg';

describe('Auslagen laden und schreiben', () => {
  it('laden; Fehler: null', async () => {
    expect(await ladeAuslagen(client({ auslagen: { data: [{ id: 'a1' }] } }))).toEqual([{ id: 'a1' }]);
    expect(await ladeAuslagen(client({ auslagen: { error: { code: '42501' } } }))).toBeNull();
    const c = client({ auslage_konten: { data: { iban: 'DE89370400440532013000', kontoinhaber: 'Ben Muster' } } });
    expect(await ladeKonto(c, 'a1')).toEqual({ iban: 'DE89370400440532013000', kontoinhaber: 'Ben Muster' });
    expect(c.aufrufe).toContainEqual(['auslage_konten', 'eq', 'auslage_id', 'a1']);
    expect(await ladeKonto(client({}), 'a1')).toBeNull();
  });

  it('einreichen: für mich, für ein Mitglied, für einen Namen; bar ohne IBAN', async () => {
    const c = client({ auslage_einreichen: { data: 'a1' } });
    const beleg = { pfad: PFAD, sha256: 'b'.repeat(64), art: /** @type {const} */ ('beleg') };
    expect(await einreichen(c, f({}), beleg)).toEqual({ wert: 'a1' });
    expect(c.aufrufe[0]).toEqual(['rpc', 'auslage_einreichen', {
      fuer_mitglied: null, fuer_name: null, ausgabe_am: '2027-02-05', betrag: 2380, bezahlt_bei: 'Druckerei Beispiel', zweck: 'Plakate Sommerfest',
      kategorie: 'verw', beleg_pfad: PFAD, beleg_sha256: 'b'.repeat(64), beleg_art: 'beleg', erstattung: 'ueberweisung', iban: 'DE89370400440532013000', kontoinhaber: 'Ben Muster',
    }]);
    await einreichen(c, f({ fuer: 'mitglied', fuerMitglied: 'm-sonja', erstattung: 'bar', kategorie: '' }), beleg);
    expect(c.aufrufe[1][2]).toMatchObject({ fuer_mitglied: 'm-sonja', fuer_name: null, iban: null, kontoinhaber: null, kategorie: null });
    await einreichen(c, f({ fuer: 'name', fuerName: ' Klaus Kleister ' }), beleg);
    expect(c.aufrufe[2][2]).toMatchObject({ fuer_mitglied: null, fuer_name: 'Klaus Kleister' });
    expect(await einreichen(client({ auslage_einreichen: { error: { code: '42501' } } }), f({}), beleg)).toEqual({ fehler: 'recht' });
  });

  it('zurückziehen und ablehnen entfernen die Datei; freigeben; erstatten', async () => {
    const c = client({ auslage_zurueckziehen: { data: PFAD }, auslage_ablehnen: { data: PFAD }, auslage_erstatten: { data: 'b1' } });
    expect(await zurueckziehen(c, 'a1')).toBe(true);
    expect(c.aufrufe).toContainEqual(['storage', 'remove', [PFAD]]);
    expect(await ablehnen(c, 'a1', ' ohne Bezug ')).toBe(true);
    expect(c.aufrufe).toContainEqual(['rpc', 'auslage_ablehnen', { auslage: 'a1', grund: 'ohne Bezug' }]);
    expect(await freigeben(c, 'a1')).toBe(true);
    expect(await erstatten(c, 'a1', { konto: 'giro', datum: '2027-02-10', kategorie: 'verw' })).toEqual({ wert: 'b1' });
    expect(c.aufrufe).toContainEqual(['rpc', 'auslage_erstatten', { auslage: 'a1', konto: 'giro', datum: '2027-02-10', kategorie: 'verw' }]);
    expect(await freigeben(client({ auslage_freigeben: { error: { code: '23514' } } }), 'a1')).toEqual({ fehler: 'pruefung' });
    expect(await zurueckziehen(client({ auslage_zurueckziehen: { data: PFAD }, remove: { data: [] } }), 'a1')).toEqual({ fehler: 'datei' });
    expect(await ablehnen(client({ auslage_ablehnen: { error: { code: '42501' } } }), 'a1', 'x')).toEqual({ fehler: 'recht' });
  });
});

describe('Auslagen: Daten der Kasse und offene Anträge', () => {
  it('laden mit Konten und Kategorien; Fehler: null', async () => {
    const { ladeAuslagenDaten, offeneAuslagen } = await import('../../js/daten/auslagen.js');
    const d = await ladeAuslagenDaten(client({ auslagen: { data: [] }, konten: { data: [{ id: 'giro' }] }, kategorien: { data: [] } }));
    expect(d?.konten).toEqual([{ id: 'giro' }]);
    expect(await ladeAuslagenDaten(client({ kategorien: { error: { code: '42501' } } }))).toBeNull();
    expect(await ladeAuslagenDaten(client({ auslagen: { error: { code: '42501' } } }))).toBeNull();
    const c = client({ auslagen: { count: 2 } });
    expect(await offeneAuslagen(c)).toBe(2);
    expect(c.aufrufe).toContainEqual(['auslagen', 'is', 'freigegeben_am', null]);
    expect(await offeneAuslagen(client({ auslagen: { error: { code: '42501' } } }))).toBeNull();
  });
});

describe('Mitglieder zur Auswahl', () => {
  it('nur Name, nur aktuelle, sortiert; Fehler: leer', async () => {
    const { ladeMitgliederKurz } = await import('../../js/daten/auslagen.js');
    const c = client({ mitglieder: { data: [
      { id: 'm2', art: 'natuerlich', vorname: 'Sonja', nachname: 'Sonnenschein', organisation: null, ausgetreten_am: null },
      { id: 'm1', art: 'juristisch', vorname: null, nachname: null, organisation: 'Bäckerei Krümel GmbH', ausgetreten_am: null },
      { id: 'm3', art: 'natuerlich', vorname: 'Rita', nachname: 'Regenschirm', organisation: null, ausgetreten_am: '2026-11-25' },
    ] } });
    expect(await ladeMitgliederKurz(c, '2027-02-10')).toEqual([{ id: 'm1', name: 'Bäckerei Krümel GmbH' }, { id: 'm2', name: 'Sonja Sonnenschein' }]);
    expect(c.aufrufe[0]).toEqual(['mitglieder', 'select', 'id, art, vorname, nachname, organisation, ausgetreten_am']);
    expect(await ladeMitgliederKurz(client({ mitglieder: { error: { code: '42501' } } }), '2027-02-10')).toEqual([]);
  });
});
