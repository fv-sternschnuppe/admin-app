import { describe, expect, it } from 'vitest';
import {
  geldspende, ladeMitgliederKurz, ladeSpenden, pruefeSachspende, pruefeSpender, sachspende, spendeStornieren, spenderAendern, spenderAnlegen, spenderLoeschen,
} from '../../js/daten/spenden.js';
import { anschriftVollstaendig, jahresSummen, jeJahr, offeneEingaenge, offenerTeil, spendeHindernis, spenderName } from '../../js/regeln/spenden.js';

/** @param {Partial<import('../../js/regeln/spenden.js').SpendeKurz>} x */
const s = x => /** @type {import('../../js/regeln/spenden.js').SpendeKurz} */ ({ id: 's', art: 'geld', spender_id: 'p1', buchung_id: 'b1', betrag: 5000, datum: '2027-02-03', storniert_am: null, ...x });
const ideell = { bereich: 'ideell', schluessel: null };

describe('Regeln zu Spenden (ADR 0024)', () => {
  it('nur nicht stornierte Einnahmen im ideellen Bereich, nicht Mitgliedsbeiträge', () => {
    expect(spendeHindernis({ art: 'einnahme' }, ideell, false)).toBeNull();
    expect(spendeHindernis({ art: 'ausgabe' }, ideell, false)).toBe('art');
    expect(spendeHindernis({ art: 'einnahme' }, { bereich: 'ideell', schluessel: 'mitgliedsbeitraege' }, false)).toBe('beitraege');
    expect(spendeHindernis({ art: 'einnahme' }, { bereich: 'wirtschaftlich', schluessel: null }, false)).toBe('bereich');
    expect(spendeHindernis({ art: 'einnahme' }, undefined, false)).toBe('bereich');
    expect(spendeHindernis({ art: 'einnahme' }, ideell, true)).toBe('storniert');
  });

  it('offener Teil und Eingänge ohne Spender', () => {
    const spenden = [s({}), s({ id: 's2', betrag: 3000, storniert_am: 't' }), s({ id: 's3', buchung_id: 'b2', betrag: 6230 })];
    expect(offenerTeil({ id: 'b1', betrag: 20000 }, spenden)).toBe(15000);
    const b = (/** @type {object} */ x) => ({ id: 'b', art: 'einnahme', betrag: 100, datum: '2027-01-01', kategorie_id: 'k', ...x });
    const liste = [b({ id: 'b1', betrag: 20000, datum: '2027-02-01' }), b({ id: 'b2', betrag: 6230 }), b({ id: 'b3', datum: '2027-03-01' }), b({ id: 'b4' }), b({ id: 'b5', kategorie_id: 'w' }), b({ id: 'b6', kategorie_id: null })];
    const kat = new Map([['k', ideell], ['w', { bereich: 'wirtschaftlich', schluessel: null }]]);
    expect(offeneEingaenge(liste, kat, spenden, new Set(['b4'])).map(x => x.id)).toEqual(['b3', 'b1']);
  });

  it('Summen je Jahr und je Spender, ohne stornierte', () => {
    const spenden = [s({}), s({ id: 'a', spender_id: null, betrag: 6230 }), s({ id: 'x', art: 'sach', betrag: 4500 }), s({ id: 'st', betrag: 99, storniert_am: 't' }),
      s({ id: 'alt', datum: '2026-06-12', spender_id: 'p2', betrag: 300 }), s({ id: 'alt2', art: 'sach', datum: '2026-06-12', betrag: 120 })];
    expect(jahresSummen(spenden, 2027)).toEqual({ geld: 11230, anonym: 6230, sach: 4500, anzahlGeld: 2, anzahlSach: 1, spender: 1 });
    expect(jeJahr(spenden, 'p1')).toEqual([{ jahr: 2027, geld: 5000, sach: 4500 }, { jahr: 2026, geld: 0, sach: 120 }]);
    expect(jeJahr(spenden, 'p9')).toEqual([]);
  });

  it('Name und Anschrift: Mitglied aus den Mitgliedsdaten, extern aus den eigenen Feldern', () => {
    const leer = { vorname: null, nachname: null, organisation: null, strasse: null, plz: null, ort: null };
    const mitglied = { id: '1', mitglied_id: 'm', art: null, ...leer };
    const m = { art: 'juristisch', vorname: null, nachname: null, organisation: 'Bäckerei Krümel GmbH', strasse: 'Backstube 1', plz: '27793', ort: 'Wildeshausen' };
    expect(spenderName(mitglied, m)).toBe('Bäckerei Krümel GmbH');
    expect(anschriftVollstaendig(mitglied, m)).toBe(true);
    expect(spenderName(mitglied, undefined)).toBe('');
    expect(anschriftVollstaendig(mitglied, undefined)).toBe(false);
    const extern = { id: '2', mitglied_id: null, art: /** @type {const} */ ('natuerlich'), ...leer, vorname: 'Holger', nachname: 'Beispiel' };
    expect(spenderName(extern, undefined)).toBe('Holger Beispiel');
    expect(anschriftVollstaendig(extern, undefined)).toBe(false);
    expect(anschriftVollstaendig({ ...extern, strasse: 'Lindenweg 3', plz: '27793', ort: 'Wildeshausen' }, undefined)).toBe(true);
  });
});

/** @type {import('../../js/daten/spenden.js').SpenderFormular} */
const sf = { von: 'natuerlich', mitglied: '', vorname: 'Holger', nachname: 'Beispiel', organisation: '', strasse: '', plz: '', ort: '', hinweis: '' };
/** @type {import('../../js/daten/spenden.js').SachFormular} */
const sach = { spender: 'p1', datum: '2027-09-14', gegenstand: 'Laufrad, gebraucht', wert: '45,00', wertermittlung: 'marktpreis', herkunft: 'privat', nachweis: 'drei Angebote', verzicht: false };

describe('Spenden prüfen, laden und schreiben', () => {
  it('Spender prüfen', () => {
    expect(pruefeSpender(sf)).toEqual({});
    expect(pruefeSpender({ ...sf, nachname: ' ' })).toEqual({ nachname: 'fehlt' });
    expect(pruefeSpender({ ...sf, von: 'juristisch', organisation: '' })).toEqual({ organisation: 'fehlt' });
    expect(pruefeSpender({ ...sf, von: 'mitglied' })).toEqual({ mitglied: 'fehlt' });
    expect(pruefeSpender({ ...sf, von: 'mitglied', mitglied: 'm', vorname: '' })).toEqual({});
    expect(pruefeSpender({ ...sf, strasse: 'Lindenweg 3' })).toEqual({ plz: 'fehlt', ort: 'fehlt' });
    expect(pruefeSpender({ ...sf, strasse: 'Lindenweg 3', plz: '2!', ort: 'Wildeshausen' })).toEqual({ plz: 'format' });
    expect(pruefeSpender({ ...sf, strasse: 'Lindenweg 3', plz: '27793', ort: 'Wildeshausen', hinweis: 'x'.repeat(201) })).toEqual({ hinweis: 'lang' });
    expect(pruefeSpender({ ...sf, vorname: 'a\nb' })).toEqual({ vorname: 'format' });
  });

  it('Sachspende prüfen', () => {
    expect(pruefeSachspende(sach, '2027-09-20')).toEqual({});
    expect(pruefeSachspende({ ...sach, datum: '2027-09-21' }, '2027-09-20')).toEqual({ datum: 'zukunft' });
    expect(pruefeSachspende({ ...sach, spender: '', datum: '', gegenstand: '', wert: '', wertermittlung: '', herkunft: '', nachweis: '' }, '2027-09-20'))
      .toEqual({ spender: 'fehlt', datum: 'fehlt', gegenstand: 'fehlt', wert: 'fehlt', wertermittlung: 'fehlt', herkunft: 'fehlt', nachweis: 'fehlt' });
    expect(pruefeSachspende({ ...sach, datum: '14.09.2027', wert: '0' }, '2027-09-20')).toEqual({ datum: 'format', wert: 'format' });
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
    const d = await ladeSpenden(client({ spender: { data: [{ id: 'p1' }] }, spenden: { data: [{ id: 's', betrag: '5000' }] } }));
    expect(d).toEqual({ spender: [{ id: 'p1' }], spenden: [{ id: 's', betrag: 5000 }] });
    expect(await ladeSpenden(client({}))).toEqual({ spender: [], spenden: [] });
    expect(await ladeSpenden(client({ spenden: { error: { code: '42501' } } }))).toBeNull();
    expect(await ladeSpenden(client({ spender: { data: [], count: 2 } }))).toBeNull();
  });

  it('Mitglieder für die Auswahl', async () => {
    const c = client({ mitglieder: { data: [{ id: 'm' }] } });
    expect(await ladeMitgliederKurz(c)).toEqual([{ id: 'm' }]);
    expect(c.aufrufe).toContainEqual(['mitglieder', 'not', 'eingetreten_am', 'is', null]);
    expect(await ladeMitgliederKurz(client({}))).toEqual([]);
    expect(await ladeMitgliederKurz(client({ mitglieder: { error: { code: 'x' } } }))).toBeNull();
  });

  it('anlegen, ändern, löschen, erfassen, stornieren', async () => {
    const c = client({ spender_anlegen: { data: 'neu' } });
    expect(await spenderAnlegen(c, { ...sf, strasse: ' Lindenweg 3 ', plz: '27793', ort: 'Wildeshausen' })).toEqual({ id: 'neu' });
    await spenderAnlegen(c, { ...sf, von: 'mitglied', mitglied: 'm', hinweis: ' ' });
    await spenderAnlegen(c, { ...sf, von: 'juristisch', organisation: 'Autohaus Beispiel GmbH' });
    await spenderAendern(c, 'p1', { ...sf, hinweis: 'keine Bestätigung' });
    await spenderLoeschen(c, 'p1');
    await geldspende(c, { buchung: 'b1', spender: null, betrag: 6230, verzicht: true });
    await sachspende(c, sach, 'spenden/2027/x.jpg');
    await spendeStornieren(c, 's1', ' falscher Spender ');
    expect(c.aufrufe.map(a => [a[1], a[2]])).toEqual([
      ['spender_anlegen', { art: 'natuerlich', vorname: 'Holger', nachname: 'Beispiel', organisation: null, strasse: 'Lindenweg 3', plz: '27793', ort: 'Wildeshausen', hinweis: null }],
      ['spender_anlegen', { mitglied: 'm', hinweis: null }],
      ['spender_anlegen', { art: 'juristisch', vorname: null, nachname: null, organisation: 'Autohaus Beispiel GmbH', strasse: null, plz: null, ort: null, hinweis: null }],
      ['spender_aendern', { spender: 'p1', vorname: 'Holger', nachname: 'Beispiel', organisation: null, strasse: null, plz: null, ort: null, hinweis: 'keine Bestätigung' }],
      ['spender_loeschen', { spender: 'p1' }],
      ['spende_erfassen', { art: 'geld', spender: null, buchung: 'b1', betrag: 6230, verzicht_bestaetigung: false }],
      ['spende_erfassen', { art: 'sach', spender: 'p1', betrag: 4500, datum: '2027-09-14', gegenstand: 'Laufrad, gebraucht', wertermittlung: 'marktpreis', herkunft: 'privat', nachweis: 'drei Angebote', nachweis_pfad: 'spenden/2027/x.jpg', verzicht_bestaetigung: false }],
      ['spende_stornieren', { spende: 's1', grund: 'falscher Spender' }],
    ]);
    expect(await geldspende(client({ spende_erfassen: { error: { code: '23514' } } }), { buchung: 'b', spender: 'p', betrag: 1, verzicht: true })).toEqual({ fehler: 'pruefung' });
    expect(await spenderLoeschen({ from: () => null }, 'p')).toEqual({ fehler: 'fehler' });
  });
});
