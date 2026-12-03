import { describe, expect, it } from 'vitest';
import {
  bescheidErfassen, bescheidKorrigieren, bestaetigungErstellen, bestaetigungStornieren, ladeBestaetigung, ladeBuchungsnummern, ladeUnterzeichner, ladeZuwendung, pruefeBescheid,
} from '../../js/daten/zuwendung.js';
import {
  UNTERZEICHNER, beitragHindernis, bescheidAm, bescheidGueltigBis, bescheidStand, bestaetigteIds, bestaetigungsArt, inWorten, spendeHindernis,
  unterzeichnerHindernis, vereinfachterNachweis,
} from '../../js/regeln/zuwendung.js';

/** @param {'geld' | 'sach' | 'beitrag'} art @param {string} [datum] @returns {import('../../js/regeln/zuwendung.js').Posten} */
const p = (art, datum = '2027-03-01') => ({ art, datum, betrag: 100 });

describe('Regeln zu Zuwendungsbestätigungen (ADR 0025)', () => {
  it('Art aus den Posten', () => {
    expect(bestaetigungsArt([p('geld')])).toEqual({ art: 'einzel' });
    expect(bestaetigungsArt([p('beitrag')])).toEqual({ art: 'einzel' });
    expect(bestaetigungsArt([p('sach')])).toEqual({ art: 'sach' });
    expect(bestaetigungsArt([p('geld'), p('beitrag', '2027-12-31')])).toEqual({ art: 'sammel' });
    expect(bestaetigungsArt([])).toEqual({ hindernis: 'leer' });
    expect(bestaetigungsArt([p('sach'), p('geld')])).toEqual({ hindernis: 'sach' });
    expect(bestaetigungsArt([p('geld'), p('geld', '2026-12-31')])).toEqual({ hindernis: 'jahr' });
  });

  it('zulässige Spenden und Beiträge', () => {
    const s = { id: 's', spender_id: 'p', storniert_am: null, verzicht_bestaetigung: false };
    expect(spendeHindernis(s, new Set())).toBeNull();
    expect(spendeHindernis({ ...s, storniert_am: 't' }, new Set())).toBe('storniert');
    expect(spendeHindernis({ ...s, spender_id: null }, new Set())).toBe('anonym');
    expect(spendeHindernis({ ...s, verzicht_bestaetigung: true }, new Set())).toBe('verzicht');
    expect(spendeHindernis(s, new Set(['s']))).toBe('bestaetigt');
    const z = { id: 'z', mitglied_id: 'm', storniert_am: null };
    expect(beitragHindernis(z, { mitglied_id: 'm' }, new Set())).toBeNull();
    expect(beitragHindernis({ ...z, storniert_am: 't' }, { mitglied_id: 'm' }, new Set())).toBe('storniert');
    expect(beitragHindernis(z, { mitglied_id: null }, new Set())).toBe('mitglied');
    expect(beitragHindernis(z, { mitglied_id: 'x' }, new Set())).toBe('mitglied');
    expect(beitragHindernis(z, { mitglied_id: 'm' }, new Set(['z']))).toBe('bestaetigt');
    const ids = bestaetigteIds([
      { spende_id: 's1', zahlung_id: null, aktiv: true }, { spende_id: null, zahlung_id: 'z1', aktiv: true }, { spende_id: 's2', zahlung_id: null, aktiv: false },
    ]);
    expect([...ids.spenden]).toEqual(['s1']);
    expect([...ids.zahlungen]).toEqual(['z1']);
  });

  it('Bescheid: gültig 5 bzw. 3 Jahre, jüngster am Tag, Warnung 6 Monate vorher', () => {
    expect(bescheidGueltigBis('freistellung', '2025-02-28')).toBe('2030-02-28');
    expect(bescheidGueltigBis('feststellung', '2024-02-29')).toBe('2027-02-28');
    expect(bescheidGueltigBis('freistellung', '2024-02-29')).toBe('2029-02-28');
    /** @type {{ id: string, art: 'freistellung' | 'feststellung', datum: string, erfasst_am?: string }[]} */
    const liste = [
      { id: 'a', art: 'freistellung', datum: '2024-06-01', erfasst_am: '1' }, { id: 'b', art: 'feststellung', datum: '2026-05-01' },
      { id: 'c', art: 'freistellung', datum: '2024-06-01', erfasst_am: '2' }, { id: 'd', art: 'feststellung', datum: '2026-05-01', erfasst_am: '0' },
    ];
    expect(bescheidAm(liste, '2025-01-01')?.id).toBe('c');
    expect(bescheidAm(liste, '2027-01-01')?.id).toBe('d');
    expect(bescheidAm(liste, '2024-05-31')).toBeNull();
    expect(bescheidStand(null, '2027-01-01')).toEqual({ stand: 'fehlt' });
    const f = /** @type {const} */ ({ art: 'freistellung', datum: '2024-06-01' });
    expect(bescheidStand(f, '2028-12-01')).toEqual({ stand: 'gueltig', bis: '2029-06-01' });
    expect(bescheidStand(f, '2028-12-02')).toEqual({ stand: 'bald', bis: '2029-06-01' });
    expect(bescheidStand(f, '2029-06-01')).toEqual({ stand: 'bald', bis: '2029-06-01' });
    expect(bescheidStand(f, '2029-06-02')).toEqual({ stand: 'abgelaufen', bis: '2029-06-01' });
    expect(bescheidStand({ art: 'feststellung', datum: '2024-01-15' }, '2026-07-16')).toEqual({ stand: 'bald', bis: '2027-01-15' });
    expect(bescheidStand({ art: 'feststellung', datum: '2024-01-15' }, '2026-07-15')).toEqual({ stand: 'gueltig', bis: '2027-01-15' });
  });

  it('Unterzeichner: Kassenwart oder Vorsitz mit dem Amt am Tag', () => {
    expect(UNTERZEICHNER).toEqual(['kassenwart', 'vorsitz']);
    const aemter = [{ amt: 'kassenwart', von: '2026-01-01', bis: null }, { amt: 'vorsitz', von: '2024-01-01', bis: '2026-12-31' }, { amt: 'stv_vorsitz', von: '2024-01-01', bis: null }];
    expect(unterzeichnerHindernis('kassenwart', aemter, '2027-01-10')).toBeNull();
    expect(unterzeichnerHindernis('kassenwart', aemter, '2025-12-31')).toBe('unbesetzt');
    expect(unterzeichnerHindernis('vorsitz', aemter, '2026-12-31')).toBeNull();
    expect(unterzeichnerHindernis('vorsitz', aemter, '2027-01-01')).toBe('unbesetzt');
    expect(unterzeichnerHindernis('schriftwart', aemter, '2027-01-01')).toBe('amt');
  });

  it('vereinfachter Nachweis bis 300 €', () => {
    expect(vereinfachterNachweis(30000)).toBe(true);
    expect(vereinfachterNachweis(30001)).toBe(false);
  });

  it('Betrag in Worten', () => {
    expect(inWorten(42500)).toBe('vierhundertfünfundzwanzig Euro');
    expect(inWorten(0)).toBe('null Euro');
    expect(inWorten(100)).toBe('ein Euro');
    expect(inWorten(101)).toBe('ein Euro und ein Cent');
    expect(inWorten(1050)).toBe('zehn Euro und fünfzig Cent');
    expect(inWorten(2199)).toBe('einundzwanzig Euro und neunundneunzig Cent');
    expect(inWorten(10000)).toBe('einhundert Euro');
    expect(inWorten(10100)).toBe('einhunderteins Euro');
    expect(inWorten(1700)).toBe('siebzehn Euro');
    expect(inWorten(25000)).toBe('zweihundertfünfzig Euro');
    expect(inWorten(100000)).toBe('eintausend Euro');
    expect(inWorten(100100)).toBe('eintausendeins Euro');
    expect(inWorten(123456789)).toBe('eine Million zweihundertvierunddreißigtausendfünfhundertsiebenundsechzig Euro und neunundachtzig Cent');
    expect(inWorten(300000000)).toBe('drei Millionen Euro');
    expect(inWorten(99999999999)).toBe('neunhundertneunundneunzig Millionen neunhundertneunundneunzigtausendneunhundertneunundneunzig Euro und neunundneunzig Cent');
    expect(() => inWorten(-1)).toThrow(RangeError);
    expect(() => inWorten(1.5)).toThrow(RangeError);
    expect(() => inWorten(1e11)).toThrow(RangeError);
  });
});

/** @type {import('../../js/daten/zuwendung.js').BescheidFormular} */
const bf = { art: 'freistellung', finanzamt: ' Finanzamt Beispielstadt ', steuernummer: '00/000/00000', datum: '2026-06-01', veranlagungszeitraum: ' 2024 ', zweck: '', ort: 'Wildeshausen' };

describe('Zuwendungsbestätigungen laden und schreiben', () => {
  it('Bescheid prüfen', () => {
    expect(pruefeBescheid(bf, '2027-01-01')).toEqual({});
    expect(pruefeBescheid({ ...bf, datum: '2027-01-02' }, '2027-01-01')).toEqual({ datum: 'zukunft' });
    expect(pruefeBescheid({ ...bf, art: 'feststellung', veranlagungszeitraum: '' }, '2027-01-01')).toEqual({});
    expect(pruefeBescheid({ art: '', finanzamt: '', steuernummer: '', datum: '', veranlagungszeitraum: '', zweck: '', ort: '' }, '2027-01-01'))
      .toEqual({ art: 'fehlt', finanzamt: 'fehlt', steuernummer: 'fehlt', datum: 'fehlt', ort: 'fehlt' });
    expect(pruefeBescheid({ ...bf, veranlagungszeitraum: '' }, '2027-01-01')).toEqual({ veranlagungszeitraum: 'fehlt' });
    expect(pruefeBescheid({ ...bf, datum: '01.06.2026', steuernummer: 'x'.repeat(31), zweck: 'a\tb' }, '2027-01-01'))
      .toEqual({ datum: 'format', steuernummer: 'lang', zweck: 'format' });
  });

  /**
   * @param {Record<string, { data?: any, error?: any, count?: number }>} antwort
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
    return { aufrufe, from: (/** @type {string} */ t) => kette(t), rpc: (/** @type {string} */ n, /** @type {object} */ a) => { aufrufe.push(['rpc', n, a]); return kette(n); } };
  }

  it('laden; Fehler oder abgeschnitten: null', async () => {
    const d = await ladeZuwendung(client({
      steuerbescheide: { data: [{ id: 'b' }] }, zuwendungsbestaetigungen: { data: [{ id: 'z', betrag: '5000' }] },
      zuwendungsbestaetigung_posten: { data: [{ id: 'p', betrag: '5000' }] },
    }));
    expect(d).toEqual({ bescheide: [{ id: 'b' }], bestaetigungen: [{ id: 'z', betrag: 5000 }], posten: [{ id: 'p', betrag: 5000 }] });
    expect(await ladeZuwendung(client({}))).toEqual({ bescheide: [], bestaetigungen: [], posten: [] });
    expect(await ladeZuwendung(client({ zuwendungsbestaetigung_posten: { error: { code: '42501' } } }))).toBeNull();
    expect(await ladeZuwendung(client({ steuerbescheide: { data: [], count: 1 } }))).toBeNull();
    // die Liste lädt kein Doppel (Name und Anschrift erst zum Drucken)
    const c = client({});
    await ladeZuwendung(c);
    expect(String(c.aufrufe.find(x => x[0] === 'zuwendungsbestaetigungen' && x[1] === 'select')?.[2])).not.toMatch(/doppel/);
  });

  it('Unterzeichner am Tag und Buchungsnummern', async () => {
    const c = client({ aemter: { data: [
      { amt: 'vorsitz', mitglieder: { art: 'natuerlich', vorname: 'Anna', nachname: 'Beispiel', organisation: null } },
      { amt: 'kassenwart', mitglieder: { art: 'natuerlich', vorname: 'Carla', nachname: 'Kasse', organisation: null } },
      { amt: 'kassenwart', mitglieder: null },
    ] } });
    expect(await ladeUnterzeichner(c, '2028-01-10')).toEqual([{ amt: 'kassenwart', name: 'Carla Kasse' }, { amt: 'vorsitz', name: 'Anna Beispiel' }]);
    expect(c.aufrufe).toContainEqual(['aemter', 'in', 'amt', ['kassenwart', 'vorsitz']]);
    expect(String(c.aufrufe.find(x => x[1] === 'select')?.[2])).not.toMatch(/email/);
    expect(await ladeUnterzeichner(client({ aemter: { error: { code: '42501' } } }), '2028-01-10')).toBeNull();
    expect(await ladeBuchungsnummern(client({ buchungen: { data: [{ id: 'b1', nummer: '2027-0012' }] } }), ['b1'])).toEqual(new Map([['b1', '2027-0012']]));
    expect(await ladeBuchungsnummern(client({ buchungen: { error: { code: '42501' } } }), ['b1'])).toEqual(new Map());
    expect(await ladeBuchungsnummern(client({}), [])).toEqual(new Map());
  });

  it('eine Bestätigung mit Doppel laden', async () => {
    const c = client({ zuwendungsbestaetigungen: { data: { id: 'z', betrag: '5000', doppel: { nummer: '2027-001' } } } });
    expect(await ladeBestaetigung(c, 'z')).toEqual({ id: 'z', betrag: 5000, doppel: { nummer: '2027-001' } });
    expect(c.aufrufe).toContainEqual(['zuwendungsbestaetigungen', 'eq', 'id', 'z']);
    expect(String(c.aufrufe.find(a => a[1] === 'select')?.[2])).toMatch(/doppel$/);
    expect(await ladeBestaetigung(client({}), 'z')).toBe('fehlt');
    expect(await ladeBestaetigung(client({ zuwendungsbestaetigungen: { error: { code: '42501' } } }), 'z')).toBeNull();
  });

  it('Bescheid erfassen und korrigieren, Bestätigung erstellen und stornieren', async () => {
    const c = client({ bestaetigung_erstellen: { data: 'neu' } });
    await bescheidErfassen(c, bf);
    await bescheidKorrigieren(c, 'b1', { ...bf, art: 'feststellung', zweck: ' der Erziehung ' });
    expect(await bestaetigungErstellen(c, { spender: 'p1', spenden: ['s1'], zahlungen: ['z1'], ausgestelltAm: '2027-01-10', unterzeichner: 'vorsitz' }))
      .toEqual({ id: 'neu' });
    await bestaetigungStornieren(c, 'z', ' falsche Anschrift ');
    expect(c.aufrufe.map(a => [a[1], a[2]])).toEqual([
      ['steuerbescheid_erfassen', { art: 'freistellung', finanzamt: 'Finanzamt Beispielstadt', steuernummer: '00/000/00000', datum: '2026-06-01', veranlagungszeitraum: '2024', zweck: null, ort: 'Wildeshausen' }],
      ['steuerbescheid_korrigieren', { bescheid: 'b1', art: 'feststellung', finanzamt: 'Finanzamt Beispielstadt', steuernummer: '00/000/00000', datum: '2026-06-01', veranlagungszeitraum: null, zweck: 'der Erziehung', ort: 'Wildeshausen' }],
      ['bestaetigung_erstellen', { spender: 'p1', spenden: ['s1'], zahlungen: ['z1'], ausgestellt_am: '2027-01-10', unterzeichner: 'vorsitz' }],
      ['bestaetigung_stornieren', { bestaetigung: 'z', grund: 'falsche Anschrift' }],
    ]);
    expect(await bestaetigungErstellen(client({ bestaetigung_erstellen: { error: { code: '23505' } } }),
      { spender: 'p', spenden: [], zahlungen: [], ausgestelltAm: '2027-01-10', unterzeichner: 'kassenwart' })).toEqual({ fehler: 'doppelt' });
    expect(await bestaetigungStornieren({ from: () => null }, 'z', 'x')).toEqual({ fehler: 'fehler' });
    expect(await bescheidErfassen(client({}), bf)).toEqual({ id: '' });
  });
});
