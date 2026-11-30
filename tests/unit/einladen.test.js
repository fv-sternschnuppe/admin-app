import { describe, expect, it } from 'vitest';
import { cors, eingabe, entscheide, GRENZE_PRO_STUNDE, heuteBerlin, imAmt, MAX_LAENGE, STANDARD_URSPRUENGE, STATUS, ursprungsliste } from '../../supabase/functions/einladen/regeln.js';
import { einladen, kontoStatus, ladeVorstand, plaetze } from '../../js/daten/konten.js';
import { datumKurz } from '../../js/zeit.js';

const ID = '10000000-0000-4000-8000-000000000004';

describe('Edge Function einladen: Eingabe', () => {
  it('nimmt genau eine gültige mitglied_id', () => {
    expect(eingabe(JSON.stringify({ mitglied_id: ID.toUpperCase() }))).toEqual({ mitgliedId: ID });
  });
  it.each([
    ['kein JSON', 'x'], ['Liste', '[]'], ['null', 'null'], ['falsche ID', '{"mitglied_id":"abc"}'],
    ['weitere Felder', JSON.stringify({ mitglied_id: ID, email: 'x@y.de' })], ['zu lang', ' '.repeat(MAX_LAENGE + 1)],
  ])('lehnt ab: %s', (_, text) => {
    expect(eingabe(text)).toEqual({ fehler: 'ungueltig' });
  });
});

describe('Edge Function einladen: Entscheidung', () => {
  const heute = '2026-11-30';
  const jetzt = new Date('2026-11-30T12:00:00Z');
  const basis = {
    mitglied: { email: 'david.schreiber@example.org', ausgetreten_am: null },
    aemter: [{ von: '2026-11-22', bis: null }],
    profil: null, einladungenLetzteStunde: 0, letzteEinladungMitglied: null, jetzt, heute,
  };

  it('neu einladen: im Amt, mit E-Mail, ohne Konto', () => {
    expect(entscheide(basis)).toEqual({ aktion: 'neu' });
  });
  it('erneut einladen: Konto verknüpft, Einladung nicht angenommen (auch ohne E-Mail beim Mitglied)', () => {
    expect(entscheide({ ...basis, profil: { konto_aktiv_seit: null }, mitglied: { email: null, ausgetreten_am: null } })).toEqual({ aktion: 'erneut' });
  });
  it.each([
    ['unbekanntes Mitglied', { mitglied: null }, 'unbekannt'],
    ['ohne Amt (F1: nur Vorstand)', { aemter: [] }, 'kein-vorstand'],
    ['Amt abgelaufen', { aemter: [{ von: '2026-11-22', bis: '2026-11-29' }] }, 'kein-vorstand'],
    ['ausgetreten', { mitglied: { email: 'x@example.org', ausgetreten_am: '2026-11-29' } }, 'kein-vorstand'],
    ['Konto aktiv', { profil: { konto_aktiv_seit: '2026-11-25T10:00:00Z' } }, 'hat-konto'],
    ['Grenze je Stunde', { einladungenLetzteStunde: GRENZE_PRO_STUNDE }, 'zu-viele'],
    ['zu schnell hintereinander', { letzteEinladungMitglied: '2026-11-30T11:59:00Z' }, 'zu-viele'],
    ['keine E-Mail', { mitglied: { email: null, ausgetreten_am: null } }, 'keine-email'],
  ])('lehnt ab: %s', (_, aenderung, fehler) => {
    expect(entscheide({ ...basis, ...aenderung })).toEqual({ fehler });
    expect(STATUS[/** @type {keyof typeof STATUS} */ (fehler)]).toBeGreaterThanOrEqual(400);
  });
  it('nach dem Mindestabstand wieder möglich', () => {
    expect(entscheide({ ...basis, letzteEinladungMitglied: '2026-11-30T11:57:00Z' })).toEqual({ aktion: 'neu' });
  });
  it('imAmt: Austrittstag zählt noch', () => {
    expect(imAmt([{ von: '2026-11-22', bis: null }], '2026-11-30', heute)).toBe(true);
  });
});

describe('Edge Function einladen: CORS und Datum', () => {
  it('nur erlaubte Ursprünge bekommen CORS-Kopfzeilen', () => {
    expect(cors('https://fv-sternschnuppe.github.io', STANDARD_URSPRUENGE)['Access-Control-Allow-Origin']).toBe('https://fv-sternschnuppe.github.io');
    expect(cors('https://boese.example', STANDARD_URSPRUENGE)).toEqual({ Vary: 'Origin' });
    expect(cors(null, STANDARD_URSPRUENGE)).toEqual({ Vary: 'Origin' });
  });
  it('Ursprungsliste aus der Umgebung, sonst Standard', () => {
    expect(ursprungsliste(' https://a.example , https://b.example ')).toEqual(['https://a.example', 'https://b.example']);
    expect(ursprungsliste(undefined)).toEqual(STANDARD_URSPRUENGE);
    expect(ursprungsliste('')).toEqual(STANDARD_URSPRUENGE);
  });
  it('heute in Berlin', () => {
    expect(heuteBerlin(new Date('2026-12-31T23:30:00Z'))).toBe('2027-01-01');
  });
});

describe('Konten in der App', () => {
  const profile = [{ mitglied_id: 'a', konto_aktiv_seit: '2026-11-25T10:00:00Z' }, { mitglied_id: 'b', konto_aktiv_seit: null }];
  const einladungen = [{ mitglied_id: 'b', eingeladen_am: '2026-11-29T18:00:00Z' }, { mitglied_id: 'b', eingeladen_am: '2026-11-28T18:00:00Z' }];

  it('Konto-Status: aktiv, eingeladen (letzte Einladung), keins', () => {
    expect(kontoStatus('a', profile, einladungen)).toEqual({ art: 'aktiv' });
    expect(kontoStatus('b', profile, einladungen)).toEqual({ art: 'eingeladen', am: '2026-11-29T18:00:00Z' });
    expect(kontoStatus('b', profile, [])).toEqual({ art: 'eingeladen', am: '' });
    expect(kontoStatus('c', profile, einladungen)).toEqual({ art: 'keins' });
  });

  it('Plätze in Satzungsreihenfolge, unbesetzte Ämter, ohne Status für Nicht-Einladende', () => {
    const aemter = [
      { amt: 'kassenwart', von: '2026-11-22', mitglied_id: 'a', mitglieder: { art: 'natuerlich', vorname: 'Carla', nachname: 'Kasse', organisation: null, email: 'carla.kasse@example.org' } },
      { amt: 'vorsitz', von: '2026-11-22', mitglied_id: 'b', mitglieder: { art: 'natuerlich', vorname: 'Anna', nachname: 'Beispiel', organisation: null, email: null } },
    ];
    const mit = plaetze(aemter, { profile, einladungen });
    expect(mit.map(p => p.amt)).toEqual(['vorsitz', 'stv_vorsitz', 'kassenwart', 'schriftwart']);
    expect(mit[1].besetzung).toBeNull();
    expect(mit[0].besetzung).toMatchObject({ name: 'Anna Beispiel', email: null, konto: { art: 'eingeladen' } });
    expect(mit[2].besetzung?.konto).toEqual({ art: 'aktiv' });
    expect(plaetze(aemter, null)[2].besetzung?.konto).toBeNull();
  });

  it('Datum kurz', () => {
    expect(datumKurz('2026-11-22')).toBe('22.11.2026');
    expect(datumKurz('2026-11-29T23:30:00Z')).toBe('30.11.2026');
  });
});

/**
 * Nachbildung des Supabase-Clients für ladeVorstand.
 * @param {{ darf: boolean, fehler?: string }} o
 */
function client(o) {
  const ergebnis = (/** @type {any} */ data) => {
    const p = Promise.resolve(o.fehler === 'tabelle' ? { data: null, error: { code: 'x' } } : { data, error: null });
    return Object.assign(p, { lte: () => ({ or: () => p }), order: () => p });
  };
  return {
    from: (/** @type {string} */ t) => ({ select: () => ergebnis(t === 'aemter' ? [] : []) }),
    rpc: async () => (o.fehler === 'rpc' ? { data: null, error: { code: 'y' } } : { data: o.darf, error: null }),
  };
}

describe('ladeVorstand und einladen', () => {
  it('lädt Besetzung; Konten nur mit Recht zum Einladen', async () => {
    expect(await ladeVorstand(client({ darf: true }), '2026-11-30')).toMatchObject({ darfEinladen: true });
    const ohne = await ladeVorstand(client({ darf: false }), '2026-11-30');
    expect(ohne?.darfEinladen).toBe(false);
    expect(ohne?.plaetze).toHaveLength(4);
  });
  it('Fehler beim Laden ergibt null', async () => {
    const warn = console.warn; console.warn = () => {};
    expect(await ladeVorstand(client({ darf: true, fehler: 'rpc' }), '2026-11-30')).toBeNull();
    expect(await ladeVorstand(client({ darf: true, fehler: 'tabelle' }), '2026-11-30')).toBeNull();
    console.warn = warn;
  });
  it('einladen: Ergebnis und Fehlercodes der Edge Function', async () => {
    const fn = (/** @type {any} */ antwort) => ({ functions: { invoke: async () => antwort } });
    expect(await einladen(fn({ data: { ergebnis: 'eingeladen' }, error: null }), ID)).toEqual({ ergebnis: 'eingeladen' });
    expect(await einladen(fn({ data: { ergebnis: 'verknuepft' }, error: null }), ID)).toEqual({ ergebnis: 'verknuepft' });
    expect(await einladen(fn({ data: null, error: { context: { json: async () => ({ fehler: 'zu-viele' }) } } }), ID)).toEqual({ fehler: 'zu-viele' });
    expect(await einladen(fn({ data: null, error: { context: { json: async () => { throw new Error('kein JSON'); } } } }), ID)).toEqual({ fehler: 'fehler' });
    expect(await einladen(fn({ data: null, error: {} }), ID)).toEqual({ fehler: 'fehler' });
    expect(await einladen({ functions: { invoke: async () => { throw new Error('offline'); } } }, ID)).toEqual({ fehler: 'fehler' });
  });
});
