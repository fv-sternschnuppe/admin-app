import { afterEach, describe, expect, it, vi } from 'vitest';
import { aenderung, ladeAntraege, ladeAntrag, loeschenAb, naechsterSchritt, schritt, zaehleOffene } from '../../js/daten/aufnahme.js';
import { antragMindest, formular, pruefe, zeileAus } from '../../js/daten/mitglieder.js';

/**
 * Nachgebildeter Client: jede Kette endet in `antwort`.
 * @param {{ data?: any, error?: any, count?: number }} antwort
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

const HEUTE = '2026-12-01';
const ANTRAG = { id: 'a', art: 'natuerlich', vorname: 'Sonja', nachname: 'Sonnenschein', organisation: null, ansprechperson: null, strasse: 'Sonnenallee 1', plz: '27793', ort: 'Wildeshausen', email: null, telefon: null, volljaehrig: true, eingetreten_am: null, ausgetreten_am: null, aemter: [], status: 'beantragt', antrag_am: '2026-11-28', antrag_form: 'papier', datenschutzhinweis: true, beschluss_am: null, beschluss_form: null, ausgehaendigt_am: null, aushaendigung_art: null };

describe('§ 4 Abs. 1–2: Schritte der Aufnahme', () => {
  it('nächster Schritt: entscheiden, aushändigen, sonst keiner', () => {
    expect(naechsterSchritt({ status: 'beantragt' })).toBe('entscheiden');
    expect(naechsterSchritt({ status: 'aufgenommen' })).toBe('aushaendigen');
    for (const status of ['aktiv', 'abgelehnt', 'zurueckgezogen']) expect(naechsterSchritt({ status })).toBeNull();
  });
  it('Änderungen je Schritt (wie die Datenbank sie verlangt)', () => {
    expect(aenderung('annehmen', { datum: '2026-11-30', form: 'umlauf' })).toEqual({ status: 'aufgenommen', beschluss_am: '2026-11-30', beschluss_form: 'umlauf' });
    expect(aenderung('ablehnen', { datum: '2026-11-30' })).toEqual({ status: 'abgelehnt', beschluss_am: '2026-11-30', beschluss_form: null });
    expect(aenderung('zurueckziehen', {})).toEqual({ status: 'zurueckgezogen' });
    // erst die Aushändigung macht wirksam: Eintritt = Tag der Aushändigung
    expect(aenderung('aushaendigen', { datum: '2026-12-01' })).toEqual({ status: 'aktiv', ausgehaendigt_am: '2026-12-01', eingetreten_am: '2026-12-01', aushaendigung_art: 'persoenlich' });
    expect(aenderung('aushaendigen', { datum: '2026-12-01', art: 'zugang' }).aushaendigung_art).toBe('zugang');
  });
  it('Löschfrist: 6 Monate nach Beschluss bzw. Antrag, nur für abgelehnt und zurückgezogen (Konzept 3.3)', () => {
    expect(loeschenAb({ status: 'abgelehnt', beschluss_am: '2026-11-22', antrag_am: '2026-11-10' })).toBe('2027-05-22');
    expect(loeschenAb({ status: 'zurueckgezogen', beschluss_am: null, antrag_am: '2026-08-31' })).toBe('2027-03-03');
    // angenommen, dann vor der Aushändigung zurückgezogen: es zählt der Antrag, nicht der Beschluss
    expect(loeschenAb({ status: 'zurueckgezogen', beschluss_am: '2026-11-25', antrag_am: '2026-11-20' })).toBe('2027-05-20');
    expect(loeschenAb({ status: 'zurueckgezogen', beschluss_am: null, antrag_am: null })).toBeNull();
    expect(loeschenAb({ status: 'beantragt', beschluss_am: null, antrag_am: '2026-11-10' })).toBeNull();
  });
});

describe('Antrag erfassen (Formular)', () => {
  const f = { ...formular(null, HEUTE), vorname: 'Sonja', nachname: 'Sonnenschein', strasse: 'Sonnenallee 1', plz: '27793', ort: 'Wildeshausen', antrag_beitrag: '24' };
  it('Antrag braucht Eingang statt Eintritt', () => {
    expect(pruefe({ ...f, eingetreten_am: '' }, 'antrag')).toEqual({});
    expect(pruefe({ ...f, antrag_am: '' }, 'antrag')).toEqual({ antrag_am: 'fehlt' });
    expect(pruefe({ ...f, antrag_am: '28.11.2026' }, 'antrag')).toEqual({ antrag_am: 'format' });
    expect(pruefe({ ...f, eingetreten_am: '' })).toEqual({ eingetreten_am: 'fehlt' });
  });
  it('Beitrag laut Antrag (B2c): Pflicht, Euro, nicht unter dem Mindestbeitrag', () => {
    expect(pruefe({ ...f, antrag_beitrag: ' ' }, 'antrag')).toEqual({ antrag_beitrag: 'fehlt' });
    expect(pruefe({ ...f, antrag_beitrag: 'zwölf' }, 'antrag')).toEqual({ antrag_beitrag: 'format' });
    expect(pruefe({ ...f, antrag_beitrag: '0' }, 'antrag')).toEqual({ antrag_beitrag: 'format' });
    expect(pruefe({ ...f, antrag_beitrag: '11,99' }, 'antrag', 1200)).toEqual({ antrag_beitrag: 'zuNiedrig' });
    expect(pruefe({ ...f, antrag_beitrag: '12' }, 'antrag', 1200)).toEqual({});
    expect(pruefe({ ...f, antrag_beitrag: '11,99' }, 'antrag')).toEqual({});
    // ein Mitglied (ohne Antrag) braucht keinen Beitrag laut Antrag
    expect(pruefe({ ...f, antrag_beitrag: '' })).toEqual({});
    expect(zeileAus(f, 'neuer-antrag')).toMatchObject({ antrag_beitrag: 2400 });
    expect(zeileAus(f)).not.toHaveProperty('antrag_beitrag');
    expect(formular(/** @type {any} */ ({ ...ANTRAG, antrag_beitrag: 120000 }), HEUTE).antrag_beitrag).toBe('1200,00');
    expect(formular(null, HEUTE).antrag_beitrag).toBe('');
  });
  it('Mindestbeitrag am Antragstag, nur bei neuem Betrag oder Antragstag (wie die Datenbank)', () => {
    const beschluesse = [{ betrag: 1200, gueltigAb: '2026-01-01' }, { betrag: 1500, gueltigAb: '2027-01-01' }];
    const papier = { ...f, antrag_am: '2026-12-20', antrag_beitrag: '12' };
    expect(antragMindest(papier, null, beschluesse, '2027-01-05')).toBe(1200);
    expect(antragMindest({ ...papier, antrag_am: '2027-01-02' }, null, beschluesse, '2027-01-05')).toBe(1500);
    expect(antragMindest(papier, papier, beschluesse, '2027-01-05')).toBeNull();
    expect(antragMindest({ ...papier, telefon: '0000 123456' }, papier, beschluesse, '2027-01-05')).toBeNull();
    expect(antragMindest({ ...papier, antrag_am: '2027-01-02' }, papier, beschluesse, '2027-01-05')).toBe(1500);
    expect(antragMindest({ ...papier, antrag_am: 'kaputt' }, null, beschluesse, '2027-01-05')).toBe(1500);
    expect(antragMindest(papier, null, null, '2027-01-05')).toBeNull();
  });
  it('Zeile: neuer Antrag mit Status, ohne Eintritt; bestehender Antrag ohne Statusänderung', () => {
    const neu = zeileAus({ ...f, datenschutzhinweis: true, antrag_form: 'email' }, 'neuer-antrag');
    expect(neu).toMatchObject({ status: 'beantragt', antrag_am: HEUTE, antrag_form: 'email', datenschutzhinweis: true });
    expect(neu).not.toHaveProperty('eingetreten_am');
    expect(zeileAus(f, 'antrag')).not.toHaveProperty('status');
    expect(formular(/** @type {any} */ (ANTRAG), HEUTE)).toMatchObject({ antrag_am: '2026-11-28', antrag_form: 'papier', datenschutzhinweis: true });
  });
});

describe('Supabase-Zugriff', () => {
  afterEach(() => vi.restoreAllMocks());
  it('Anträge laden: nur Status ohne Mitgliedschaft, neueste zuerst', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const c = client({ data: [ANTRAG] });
    expect((await ladeAntraege(c, HEUTE))?.[0]).toMatchObject({ name: 'Sonja Sonnenschein', status: 'beantragt' });
    expect(c.aufrufe).toContainEqual(['in', 'status', ['beantragt', 'aufgenommen', 'abgelehnt', 'zurueckgezogen']]);
    expect(c.aufrufe).toContainEqual(['order', 'antrag_am', { ascending: false }]);
    const spalten = c.aufrufe.find(a => a[0] === 'select')?.[1];
    expect(spalten).not.toMatch(/strasse|email|telefon/);
    expect(await ladeAntraege(client({ data: null }), HEUTE)).toEqual([]);
    expect(await ladeAntraege(client({ error: { code: 'x' } }), HEUTE)).toBeNull();
  });
  it('Antrag laden', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await ladeAntrag(client({ data: ANTRAG }), 'a', HEUTE)).toMatchObject({ id: 'a' });
    expect(await ladeAntrag(client({ data: null }), 'a', HEUTE)).toBe('unbekannt');
    expect(await ladeAntrag(client({ error: { code: 'x' } }), 'a', HEUTE)).toBeNull();
  });
  it('offene Anträge zählen (beantragt, aufgenommen)', async () => {
    const c = client({ count: 2 });
    expect(await zaehleOffene(c)).toBe(2);
    expect(c.aufrufe).toContainEqual(['in', 'status', ['beantragt', 'aufgenommen']]);
    expect(await zaehleOffene(client({ count: undefined }))).toBe(0);
    expect(await zaehleOffene(client({ error: { code: 'x' } }))).toBe(0);
  });
  it('Schritt speichern: Erfolg und Fehlercodes', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await schritt(client({ data: { id: 'a' } }), 'a', {})).toBe(true);
    expect(await schritt(client({ data: null }), 'a', {})).toEqual({ fehler: 'recht' });
    expect(await schritt(client({ error: { code: '42501' } }), 'a', {})).toEqual({ fehler: 'recht' });
    expect(await schritt(client({ error: { code: '23514' } }), 'a', {})).toEqual({ fehler: 'pruefung' });
    expect(await schritt(client({ error: { code: 'x' } }), 'a', {})).toEqual({ fehler: 'fehler' });
  });
});
