import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  aufbereiten, filtere, formular, ladeMitglied, ladeMitglieder, ladeNamen, ladeVerlauf, pruefe, speichere, zeileAus,
} from '../../js/daten/mitglieder.js';
import { darfEintritt } from '../../js/daten/rolle.js';
import { routeAus } from '../../js/route.js';

const HEUTE = '2026-12-01';
/** @param {Partial<import('../../js/daten/mitglieder.js').Zeile>} z */
const zeile = z => /** @type {import('../../js/daten/mitglieder.js').Zeile} */ ({
  id: 'm', art: 'natuerlich', vorname: null, nachname: null, organisation: null, ansprechperson: null, strasse: null,
  plz: null, ort: null, email: null, telefon: null, volljaehrig: true, eingetreten_am: '2026-11-22', ausgetreten_am: null,
  aemter: [], ...z,
});
const ANNA = zeile({ id: 'a', vorname: 'Anna', nachname: 'Beispiel', ort: 'Wildeshausen', email: 'anna.beispiel@example.org', aemter: [{ amt: 'vorsitz', von: '2026-11-22', bis: null }] });
const EMIL = zeile({ id: 'e', vorname: 'Emil', nachname: 'Regenbogen', volljaehrig: null, eingetreten_am: '2026-12-01' });
const KRUEMEL = zeile({ id: 'k', art: 'juristisch', organisation: 'Bäckerei Krümel GmbH', ansprechperson: 'Klara Krümel', volljaehrig: null });
const RITA = zeile({ id: 'r', vorname: 'Rita', nachname: 'Regenschirm', ausgetreten_am: '2026-11-30' });

describe('Mitglieder aufbereiten (M1-Regeln)', () => {
  it('Name, Status, Stimmrecht, Amt', () => {
    expect(aufbereiten(ANNA, HEUTE)).toMatchObject({ name: 'Anna Beispiel', aktuell: true, stimmberechtigt: true, amt: 'vorsitz', amtstraeger: true });
    expect(aufbereiten(EMIL, HEUTE)).toMatchObject({ aktuell: true, stimmberechtigt: false, amt: null, amtstraeger: false });
    expect(aufbereiten(KRUEMEL, HEUTE)).toMatchObject({ name: 'Bäckerei Krümel GmbH', stimmberechtigt: true });
    expect(aufbereiten(RITA, HEUTE)).toMatchObject({ aktuell: false, stimmberechtigt: false });
  });
  it('Austrittstag zählt noch als aktuell; künftiges Amt macht zum Amtsträger', () => {
    expect(aufbereiten(zeile({ ausgetreten_am: HEUTE }), HEUTE).aktuell).toBe(true);
    expect(aufbereiten(zeile({ aemter: [{ amt: 'kassenwart', von: '2027-01-01', bis: null }] }), HEUTE)).toMatchObject({ amt: null, amtstraeger: true });
    expect(aufbereiten(zeile({ aemter: undefined }), HEUTE).aemter).toEqual([]);
  });
});

describe('filtere', () => {
  const liste = [ANNA, EMIL, KRUEMEL, RITA].map(z => aufbereiten(z, HEUTE));
  const f = { suche: '', status: /** @type {const} */ ('aktuell'), stimme: /** @type {const} */ ('egal') };
  it('Standard: aktuelle Mitglieder nach Name (Organisation bzw. Nachname, „Bäckerei“ vor „Beispiel“)', () => {
    expect(filtere(liste, f).map(m => m.id)).toEqual(['k', 'a', 'e']);
  });
  it('ehemalig, alle, stimmberechtigt ja/nein', () => {
    expect(filtere(liste, { ...f, status: 'ehemalig' }).map(m => m.id)).toEqual(['r']);
    expect(filtere(liste, { ...f, status: 'alle' })).toHaveLength(4);
    expect(filtere(liste, { ...f, stimme: 'nein' }).map(m => m.id)).toEqual(['e']);
    expect(filtere(liste, { ...f, stimme: 'ja' }).map(m => m.id)).toEqual(['k', 'a']);
  });
  it('Suche über Name, E-Mail, Ort, Ansprechperson – ohne Groß-/Kleinschreibung', () => {
    expect(filtere(liste, { ...f, status: 'alle', suche: ' REGEN ' }).map(m => m.id)).toEqual(['e', 'r']);
    expect(filtere(liste, { ...f, suche: 'klara' }).map(m => m.id)).toEqual(['k']);
    expect(filtere(liste, { ...f, suche: 'wildes' }).map(m => m.id)).toEqual(['a']);
    expect(filtere(liste, { ...f, suche: 'example.org' }).map(m => m.id)).toEqual(['a']);
  });
});

describe('Formular prüfen und umwandeln', () => {
  const gut = { ...formular(null, HEUTE), vorname: 'Emil', nachname: 'Regenbogen', strasse: 'Regenbogenweg 7', plz: '27793', ort: 'Wildeshausen' };
  it('leeres Formular: heute als Eintritt, natürliche Person, Volljährigkeit nicht angegeben', () => {
    expect(formular(null, HEUTE)).toMatchObject({ art: 'natuerlich', eingetreten_am: HEUTE, volljaehrig: null, email: '' });
    expect(formular(ANNA, HEUTE)).toMatchObject({ vorname: 'Anna', volljaehrig: true, plz: '' });
    // „nicht angegeben“ bleibt beim Speichern erhalten (wird nicht still zu „nein“)
    expect(zeileAus(formular(EMIL, HEUTE)).volljaehrig).toBeNull();
  });
  it('Pflichtfelder je Art', () => {
    expect(pruefe(gut)).toEqual({});
    expect(pruefe({ ...gut, nachname: ' ', strasse: '' })).toEqual({ nachname: 'fehlt', strasse: 'fehlt' });
    expect(pruefe({ ...gut, art: 'juristisch' })).toEqual({ organisation: 'fehlt' });
    expect(pruefe({ ...gut, eingetreten_am: '' })).toEqual({ eingetreten_am: 'fehlt' });
  });
  it('Formate: PLZ, E-Mail, Telefon, Datum', () => {
    expect(pruefe({ ...gut, plz: '2779', email: 'emil@', telefon: 'ruf an', eingetreten_am: '1.12.2026' }))
      .toEqual({ plz: 'format', email: 'format', telefon: 'format', eingetreten_am: 'format' });
    expect(pruefe({ ...gut, email: 'emil.regenbogen@example.org', telefon: '(0000) 123456' })).toEqual({});
  });
  it('Zeile: getrimmt, leer → null, Felder der anderen Art geleert', () => {
    expect(zeileAus({ ...gut, vorname: ' Emil ', organisation: 'X', ansprechperson: 'Y', volljaehrig: true })).toEqual({
      art: 'natuerlich', vorname: 'Emil', nachname: 'Regenbogen', organisation: null, ansprechperson: null, volljaehrig: true,
      strasse: 'Regenbogenweg 7', plz: '27793', ort: 'Wildeshausen', email: null, telefon: null, eingetreten_am: HEUTE,
    });
    expect(zeileAus({ ...gut, art: 'juristisch', organisation: 'Bäckerei Krümel GmbH', ansprechperson: 'Klara Krümel' }))
      .toMatchObject({ vorname: null, nachname: null, volljaehrig: null, organisation: 'Bäckerei Krümel GmbH', ansprechperson: 'Klara Krümel' });
  });
});

/**
 * Nachgebildeter Client: jede Kette endet in `antwort`.
 * @param {{ data?: any, error?: any }} antwort
 */
function client(antwort) {
  /** @type {any[]} */
  const aufrufe = [];
  const kette = new Proxy({}, {
    get: (_, name) => name === 'then'
      ? (/** @type {any} */ ok) => Promise.resolve({ data: null, error: null, ...antwort }).then(ok)
      : (/** @type {any[]} */ ...a) => { aufrufe.push([name, ...a]); return kette; },
  });
  return { aufrufe, from: (/** @type {string} */ t) => { aufrufe.push(['from', t]); return kette; } };
}

describe('Supabase-Zugriff', () => {
  afterEach(() => vi.restoreAllMocks());
  it('Liste und Einzelnes laden, Fehler und unbekannt', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const liste = client({ data: [ANNA] });
    expect((await ladeMitglieder(liste, HEUTE))?.[0].name).toBe('Anna Beispiel');
    expect(liste.aufrufe).toContainEqual(['not', 'eingetreten_am', 'is', null]);
    expect(await ladeMitglieder(client({ data: null }), HEUTE)).toEqual([]);
    expect(await ladeMitglieder(client({ error: { code: 'x' } }), HEUTE)).toBeNull();
    expect(await ladeMitglied(client({ data: null }), 'x', HEUTE)).toBe('unbekannt');
    expect(await ladeMitglied(client({ error: { code: 'x' } }), 'x', HEUTE)).toBeNull();
    const c = client({ data: EMIL });
    expect((await ladeMitglied(c, 'e', HEUTE))).toMatchObject({ name: 'Emil Regenbogen' });
    expect(c.aufrufe).toContainEqual(['eq', 'id', 'e']);
  });
  it('speichern: anlegen, ändern, Fehlercodes, keine Zeile (RLS)', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const neu = client({ data: { id: 'n' } });
    expect(await speichere(neu, null, { art: 'natuerlich' })).toEqual({ id: 'n' });
    expect(neu.aufrufe.map(a => a[0])).toContain('insert');
    const alt = client({ data: { id: 'e' } });
    expect(await speichere(alt, 'e', {})).toEqual({ id: 'e' });
    expect(alt.aufrufe).toContainEqual(['eq', 'id', 'e']);
    expect(await speichere(client({ error: { code: '42501' } }), 'e', {})).toEqual({ fehler: 'recht' });
    expect(await speichere(client({ error: { code: '23514' } }), 'e', {})).toEqual({ fehler: 'pruefung' });
    expect(await speichere(client({ error: { code: '08006' } }), 'e', {})).toEqual({ fehler: 'fehler' });
    expect(await speichere(client({ data: null }), 'e', {})).toEqual({ fehler: 'recht' });
  });
  it('Verlauf: geänderte Felder ohne technische, Namen der ändernden Person', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const c = client({ data: [
      { geaendert_am: '2026-11-30T19:42:00+00:00', tabelle: 'mitglieder', aktion: 'geaendert', alt: { email: 'a@example.org' }, neu: { email: 'b@example.org' }, geaendert_von_mitglied: 'c', rolle: 'authenticated' },
      { geaendert_am: '2026-11-22T20:15:00+00:00', tabelle: 'aemter', aktion: 'angelegt', alt: null, neu: { id: 'x', mitglied_id: 'e', amt: 'vorsitz' }, geaendert_von_mitglied: null, rolle: 'postgres' },
    ] });
    const v = await ladeVerlauf(c, 'e');
    // derselbe nachgebildete Client antwortet auch auf die Namensabfrage – dort ohne passende Zeile
    expect(v?.[0]).toEqual({ am: '2026-11-30T19:42:00+00:00', tabelle: 'mitglieder', aktion: 'geaendert', felder: [{ feld: 'email', alt: 'a@example.org', neu: 'b@example.org' }], von: null, rolle: 'authenticated' });
    expect(c.aufrufe).toContainEqual(['in', 'id', ['c']]);
    expect(v?.[1]).toMatchObject({ felder: [{ feld: 'amt', alt: null, neu: 'vorsitz' }], von: null, rolle: 'postgres' });
    expect(c.aufrufe).toContainEqual(['eq', 'mitglied_id', 'e']);
    expect(await ladeVerlauf(client({ data: null }), 'e')).toEqual([]);
    expect(await ladeVerlauf(client({ error: { code: 'x' } }), 'e')).toBeNull();
  });
  it('Namen: nur Name, gezielt nach IDs; leer und Fehler', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const c = client({ data: [{ id: 'c', art: 'natuerlich', vorname: 'Carla', nachname: 'Kasse', organisation: null }] });
    expect(await ladeNamen(c, ['c'])).toEqual(new Map([['c', 'Carla Kasse']]));
    expect(c.aufrufe).toContainEqual(['select', 'id, art, vorname, nachname, organisation']);
    expect(await ladeNamen(c, [])).toEqual(new Map());
    expect(await ladeNamen(client({ error: { code: 'x' } }), ['c'])).toEqual(new Map());
    expect(await ladeNamen(client({ data: null }), ['c'])).toEqual(new Map());
  });
});

describe('Rechte für die Anzeige und Routen', () => {
  it('darfEintritt: Vorsitz, Stellv., Administrator (auch als Vorstand)', () => {
    const v = (/** @type {any} */ amt, admin = false) => ({ art: /** @type {const} */ ('vorstand'), name: '', vorname: '', amt, admin });
    expect(darfEintritt(v('vorsitz'))).toBe(true);
    expect(darfEintritt(v('stv_vorsitz'))).toBe(true);
    expect(darfEintritt(v('kassenwart'))).toBe(false);
    expect(darfEintritt(v('kassenwart', true))).toBe(true);
    expect(darfEintritt({ art: 'admin', name: '', vorname: '' })).toBe(true);
    expect(darfEintritt({ art: 'mitglied', name: '', vorname: '' })).toBe(false);
    expect(darfEintritt(null)).toBe(false);
  });
  it('Unterseiten der Mitglieder', () => {
    expect(routeAus('#/mitglieder/neu')).toEqual({ seite: 'bereich', id: 'mitglieder', unter: 'neu' });
    expect(routeAus('#/mitglieder/abc/bearbeiten')).toEqual({ seite: 'bereich', id: 'mitglieder', unter: 'abc/bearbeiten' });
    expect(routeAus('#/foerderung/abc')).toEqual({ seite: 'unbekannt', pfad: 'foerderung/abc' });
    expect(routeAus('#/kasse/buchung/b1')).toEqual({ seite: 'bereich', id: 'kasse', unter: 'buchung/b1' });
    expect(routeAus('#/mitglieder//x')).toEqual({ seite: 'unbekannt', pfad: 'mitglieder//x' });
  });
});
