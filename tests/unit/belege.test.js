import { describe, expect, it } from 'vitest';
import {
  BELEG_MAX, belegAnhaengen, belegPfad, dateiArt, dateiVorhanden, entfernen, herunterladen, hochladen, ladeBelege, pruefeDatei, pruefsumme, rueckzugBeantragen, rueckzugFreigeben,
  rueckzugZuruecknehmen, zielGroesse,
} from '../../js/daten/belege.js';
import { belegFehlt, belegPflicht } from '../../js/regeln/kasse.js';

/** @param {string | number[]} anfang */
const bytes = anfang => {
  const b = new Uint8Array(16);
  b.set(typeof anfang === 'string' ? [...anfang].map(z => z.charCodeAt(0)) : anfang);
  return b;
};

describe('Datei prüfen (ADR 0019)', () => {
  it('Art an den ersten Bytes, nicht am Namen', () => {
    expect(dateiArt(bytes([0xff, 0xd8, 0xff, 0xe0]))).toBe('jpeg');
    expect(dateiArt(bytes([0x89, 0x50, 0x4e, 0x47]))).toBe('png');
    expect(dateiArt(bytes('RIFF\0\0\0\0WEBP'))).toBe('webp');
    expect(dateiArt(bytes('GIF89a'))).toBe('gif');
    expect(dateiArt(bytes('\0\0\0\x18ftypheic'))).toBe('heic');
    expect(dateiArt(bytes('%PDF-1.7'))).toBe('pdf');
    expect(dateiArt(bytes('<html>'))).toBeNull();
  });
  it('PDF unverändert bis 5 MB, Bilder immer neu als JPEG, sonst abgelehnt', () => {
    expect(pruefeDatei({ art: 'pdf', groesse: BELEG_MAX })).toEqual({ ok: true, neuKodieren: false, typ: 'application/pdf' });
    expect(pruefeDatei({ art: 'pdf', groesse: BELEG_MAX + 1 })).toEqual({ ok: false, fehler: 'gross' });
    expect(pruefeDatei({ art: 'jpeg', groesse: 100 })).toEqual({ ok: true, neuKodieren: true, typ: 'image/jpeg' });
    expect(pruefeDatei({ art: 'png', groesse: 20 * BELEG_MAX })).toEqual({ ok: true, neuKodieren: true, typ: 'image/jpeg' });
    expect(pruefeDatei({ art: null, groesse: 100 })).toEqual({ ok: false, fehler: 'typ' });
    expect(pruefeDatei({ art: 'jpeg', groesse: 0 })).toEqual({ ok: false, fehler: 'leer' });
  });
  it('Zielgröße: längste Seite 2000 px, nie vergrößern', () => {
    expect(zielGroesse(4032, 3024)).toEqual({ breite: 2000, hoehe: 1500 });
    expect(zielGroesse(3000, 4000)).toEqual({ breite: 1500, hoehe: 2000 });
    expect(zielGroesse(800, 600)).toEqual({ breite: 800, hoehe: 600 });
  });
  it('Pfad ohne Dateinamen, Muster wie in der Datenbank', () => {
    expect(belegPfad(2027, '0F8FAD5B-D9CB-469F-A165-70867728950E', 'image/jpeg')).toBe('2027/0f8fad5b-d9cb-469f-a165-70867728950e.jpg');
    expect(belegPfad(2027, '0f8fad5b-d9cb-469f-a165-70867728950e', 'application/pdf')).toBe('2027/0f8fad5b-d9cb-469f-a165-70867728950e.pdf');
    expect(() => belegPfad(2027, '../rechnung', 'image/jpeg')).toThrow();
  });
  it('Prüfsumme SHA-256', async () => {
    expect(await pruefsumme(new TextEncoder().encode('abc').buffer)).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });
});

describe('Pflicht bei Ausgaben', () => {
  it('Ausgaben von Hand ja, automatische und andere nicht', () => {
    expect(belegPflicht({ art: 'ausgabe', zahlung_id: null })).toBe(true);
    expect(belegPflicht({ art: 'ausgabe', zahlung_id: null, lastschrift_id: 'l' })).toBe(false);
    expect(belegPflicht({ art: 'einnahme', zahlung_id: null })).toBe(false);
    expect(belegPflicht({ art: 'storno', zahlung_id: null })).toBe(false);
    expect(belegPflicht({ art: 'umbuchung', zahlung_id: null })).toBe(false);
  });
  it('fehlt: kein gültiger Beleg (zurückgezogene zählen nicht)', () => {
    const a = { art: /** @type {const} */ ('ausgabe'), zahlung_id: null };
    expect(belegFehlt(a, [])).toBe(true);
    expect(belegFehlt(a, [{ rueckzug_freigegeben_am: '2027-02-10T10:00:00Z' }])).toBe(true);
    expect(belegFehlt(a, [{ rueckzug_freigegeben_am: null }])).toBe(false);
    expect(belegFehlt({ art: 'einnahme', zahlung_id: null }, [])).toBe(false);
  });
});

/**
 * Nachgebildeter Client mit Speicher.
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
  const speicher = (/** @type {string} */ name) => async (/** @type {any[]} */ ...x) => { aufrufe.push(['storage', name, ...x]); return { data: null, error: null, ...antwort[`storage.${name}`] }; };
  return {
    aufrufe,
    from: (/** @type {string} */ t) => kette(t),
    rpc: (/** @type {string} */ name, /** @type {object} */ args) => { aufrufe.push(['rpc', name, args]); return kette(name); },
    storage: { from: (/** @type {string} */ bucket) => { aufrufe.push(['bucket', bucket]); return { upload: speicher('upload'), download: speicher('download'), remove: speicher('remove'), list: speicher('list') }; } },
  };
}
const PFAD = '2027/0f8fad5b-d9cb-469f-a165-70867728950e.jpg';

describe('Speicher und Funktionen', () => {
  it('hochladen ohne Überschreiben, Fehler ohne Details', async () => {
    const c = client({});
    const blob = new Blob(['x'], { type: 'image/jpeg' });
    expect(await hochladen(c, PFAD, blob, 'image/jpeg')).toBe(true);
    expect(c.aufrufe).toContainEqual(['bucket', 'belege']);
    expect(c.aufrufe).toContainEqual(['storage', 'upload', PFAD, blob, { contentType: 'image/jpeg', upsert: false }]);
    expect(await hochladen(client({ 'storage.upload': { error: { statusCode: '403' } } }), PFAD, blob, 'image/jpeg')).toEqual({ fehler: 'recht' });
    expect(await hochladen(client({ 'storage.upload': { error: { statusCode: '500' } } }), PFAD, blob, 'image/jpeg')).toEqual({ fehler: 'fehler' });
    expect(await hochladen(c, 'rechnung.jpg', blob, 'image/jpeg')).toEqual({ fehler: 'fehler' });
    expect(await hochladen({ from: () => null }, PFAD, blob, 'image/jpeg')).toEqual({ fehler: 'fehler' });
  });
  it('herunterladen immer mit festem Typ (nie HTML)', async () => {
    const c = client({ 'storage.download': { data: new Blob(['<html>'], { type: 'text/html' }) } });
    const b = await herunterladen(c, PFAD, 'image/jpeg');
    expect(b?.type).toBe('image/jpeg');
    expect(await herunterladen(c, PFAD, /** @type {any} */ ('text/html'))).toBeNull();
    expect(await herunterladen(client({ 'storage.download': { error: { statusCode: '404' } } }), PFAD, 'application/pdf')).toBeNull();
  });
  it('dateiVorhanden: Suche im Ordner des Jahres nach dem Namen', async () => {
    const c = client({ 'storage.list': { data: [{ name: '0f8fad5b-d9cb-469f-a165-70867728950e.jpg' }] } });
    expect(await dateiVorhanden(c, PFAD)).toBe(true);
    expect(c.aufrufe).toContainEqual(['storage', 'list', '2027', { search: '0f8fad5b-d9cb-469f-a165-70867728950e.jpg', limit: 1 }]);
    expect(await dateiVorhanden(client({ 'storage.list': { data: [] } }), PFAD)).toBe(false);
    expect(await dateiVorhanden(client({ 'storage.list': { error: { statusCode: '500' } } }), PFAD)).toBeNull();
    expect(await dateiVorhanden(client({}), '../x.jpg')).toBeNull();
  });
  it('entfernen: eine Datei, sonst kein Recht', async () => {
    expect(await entfernen(client({ 'storage.remove': { data: [{ name: PFAD }] } }), PFAD)).toBe(true);
    expect(await entfernen(client({ 'storage.remove': { data: [] } }), PFAD)).toEqual({ fehler: 'recht' });
    expect(await entfernen(client({ 'storage.remove': { error: { statusCode: '500' } } }), PFAD)).toEqual({ fehler: 'fehler' });
    expect(await entfernen({ from: () => null }, PFAD)).toEqual({ fehler: 'fehler' });
  });
  it('Belege je Buchung laden', async () => {
    const c = client({ belege: { data: [{ id: 'b1', buchung_id: 'x' }, { id: 'b2', buchung_id: 'x' }, { id: 'b3', buchung_id: 'y' }] } });
    const m = await ladeBelege(c, ['x', 'y']);
    expect(m?.get('x')?.map(b => b.id)).toEqual(['b1', 'b2']);
    expect(c.aufrufe).toContainEqual(['belege', 'in', 'buchung_id', ['x', 'y']]);
    expect(await ladeBelege(c, [])).toEqual(new Map());
    expect(await ladeBelege(client({ belege: { error: { code: '42501' } } }), ['x'])).toBeNull();
  });
  it('nachreichen, Zurückziehen beantragen, zurücknehmen, freigeben und Datei entfernen', async () => {
    const c = client({ beleg_rueckzug_freigeben: { data: PFAD }, 'storage.remove': { data: [{ name: PFAD }] } });
    expect(await belegAnhaengen(c, 'buchung', { pfad: PFAD, sha256: 'a'.repeat(64), art: 'eigenbeleg' })).toEqual({ wert: null });
    expect(c.aufrufe).toContainEqual(['rpc', 'beleg_anhaengen', { buchung: 'buchung', pfad: PFAD, sha256: 'a'.repeat(64), art: 'eigenbeleg' }]);
    await rueckzugBeantragen(c, 'b1', ' falsches Foto ');
    expect(c.aufrufe).toContainEqual(['rpc', 'beleg_rueckzug_beantragen', { beleg: 'b1', grund: 'falsches Foto' }]);
    await rueckzugZuruecknehmen(c, 'b1');
    expect(c.aufrufe).toContainEqual(['rpc', 'beleg_rueckzug_zuruecknehmen', { beleg: 'b1' }]);
    expect(await rueckzugFreigeben(c, 'b1')).toBe(true);
    expect(c.aufrufe).toContainEqual(['storage', 'remove', [PFAD]]);
    expect(await rueckzugFreigeben(client({ beleg_rueckzug_freigeben: { data: PFAD }, 'storage.remove': { data: [] } }), 'b1')).toEqual({ fehler: 'datei' });
    expect(await rueckzugFreigeben(client({ beleg_rueckzug_freigeben: { error: { code: '42501' } } }), 'b1')).toEqual({ fehler: 'recht' });
    expect(await belegAnhaengen({ from: () => null }, 'x', { pfad: PFAD, sha256: '', art: 'beleg' })).toEqual({ fehler: 'fehler' });
  });
});
