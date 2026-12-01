import { describe, expect, it } from 'vitest';
import { anfrage, beitrittSenden, formularFeld, ladeEingang, ladeZuletztVerworfen, leererBeitritt, nameAlsInhaber, pruefeBeitritt, verwerfbar, verwerfen } from '../../js/daten/beitritt.js';
import { eingabe, pruefen } from '../../supabase/functions/beitreten/regeln.js';

/** Gültiges Formular (fiktiv, AGENTS.md) */
const sonja = () => ({
  ...leererBeitritt(), vorname: 'Sonja', nachname: 'Sonnenschein', strasse: 'Sonnenallee 1', plz: '27793', ort: 'Wildeshausen',
  email: 'sonja.sonnenschein@example.org', volljaehrig: true, satzung: true, datenschutzhinweis: true, antrag_beitrag: '24,00',
  kontoinhaber: 'Sonja Sonnenschein', iban: 'DE12 5001 0517 0648 4898 90', mandat: true,
});

/**
 * Nachgebildeter Client: jede Kette endet in `antwort`.
 * @param {{ data?: any, error?: any }} antwort
 * @param {any} [funktion] Ergebnis von functions.invoke
 */
function client(antwort, funktion) {
  /** @type {any[]} */
  const aufrufe = [];
  const kette = new Proxy({}, {
    get: (_, name) => name === 'then'
      ? (/** @type {any} */ ok) => Promise.resolve({ data: null, error: null, ...antwort }).then(ok)
      : (/** @type {any[]} */ ...a) => { aufrufe.push([name, ...a]); return kette; },
  });
  return {
    aufrufe,
    from: (/** @type {string} */ t) => { aufrufe.push(['from', t]); return kette; },
    functions: { invoke: async (/** @type {string} */ name, /** @type {any} */ o) => { aufrufe.push(['invoke', name, o.body]); return funktion; } },
  };
}

describe('pruefeBeitritt', () => {
  it('gültig', () => expect(pruefeBeitritt(sonja())).toEqual({}));
  it('leer: Pflichtfelder und Erklärungen', () => {
    expect(pruefeBeitritt(leererBeitritt())).toEqual({
      vorname: 'fehlt', nachname: 'fehlt', strasse: 'fehlt', plz: 'fehlt', ort: 'fehlt', email: 'fehlt',
      volljaehrig: 'bestaetigen', satzung: 'bestaetigen', datenschutzhinweis: 'bestaetigen', antrag_beitrag: 'fehlt',
      kontoinhaber: 'fehlt', iban: 'fehlt', mandat: 'bestaetigen',
    });
  });
  it('Beitrag: unter dem Mindestbeitrag, wenn bekannt (sonst prüft der Server)', () => {
    expect(pruefeBeitritt({ ...sonja(), antrag_beitrag: '10' }, 1200)).toEqual({ antrag_beitrag: 'zuNiedrig' });
    expect(pruefeBeitritt({ ...sonja(), antrag_beitrag: '10' })).toEqual({});
    expect(pruefeBeitritt({ ...sonja(), antrag_beitrag: '10.000' })).toEqual({ antrag_beitrag: 'format' });
  });
  it('Formate wie beim erfassten Antrag', () => {
    expect(pruefeBeitritt({ ...sonja(), plz: '2779', email: 'sonja@', telefon: 'abc' })).toEqual({ plz: 'format', email: 'format', telefon: 'format' });
  });
  it('Online-Mandat: IBAN mit Prüfziffer und aus dem SEPA-Raum, Kontoinhaber, Erklärung', () => {
    expect(pruefeBeitritt({ ...sonja(), iban: 'DE12 5001 0517 0648 4898 91' })).toEqual({ iban: 'format' });
    expect(pruefeBeitritt({ ...sonja(), iban: 'SA0380000000608010167519' })).toEqual({ iban: 'format' });
    expect(pruefeBeitritt({ ...sonja(), kontoinhaber: 'x'.repeat(71), mandat: false })).toEqual({ kontoinhaber: 'format', mandat: 'bestaetigen' });
    expect(nameAlsInhaber({ ...sonja(), vorname: ' Sonja ' })).toBe('Sonja Sonnenschein');
    expect(nameAlsInhaber({ ...sonja(), art: 'juristisch', organisation: 'Bäckerei Krümel GmbH' })).toBe('Bäckerei Krümel GmbH');
  });
  it('Organisation ohne Volljährigkeit', () => {
    expect(pruefeBeitritt({ ...sonja(), art: 'juristisch', organisation: 'Bäckerei Krümel GmbH', volljaehrig: false })).toEqual({});
  });
});

describe('anfrage', () => {
  it('nur die Felder des Formulars – passt zur Edge Function', () => {
    const a = anfrage({ ...sonja(), vorname: ' Sonja ', organisation: 'soll weg' }, 12.4, 1);
    expect(a).toEqual({
      art: 'natuerlich', vorname: 'Sonja', nachname: 'Sonnenschein', volljaehrig: true, strasse: 'Sonnenallee 1', plz: '27793',
      ort: 'Wildeshausen', email: 'sonja.sonnenschein@example.org', telefon: '', satzung: true, datenschutz: true, beitrag: 2400, website: '', dauer: 12,
      kontoinhaber: 'Sonja Sonnenschein', iban: 'DE12500105170648489890', mandat: true, mandat_fassung: 1,
    });
    const e = eingabe(JSON.stringify(a));
    expect('daten' in e && pruefen(e.daten)).toEqual([]);
  });
  it('Organisation; Dauer begrenzt', () => {
    const a = anfrage({ ...sonja(), art: 'juristisch', organisation: 'Bäckerei Krümel GmbH', ansprechperson: 'Klara Krümel' }, 1e9, 1);
    expect(a).not.toHaveProperty('vorname');
    expect(a).not.toHaveProperty('volljaehrig');
    expect(a).toMatchObject({ organisation: 'Bäckerei Krümel GmbH', ansprechperson: 'Klara Krümel', dauer: 86400 });
    expect(anfrage(sonja(), -5, 1).dauer).toBe(0);
  });
});

describe('beitrittSenden', () => {
  /** @param {number} status @param {any} inhalt */
  const fehler = (status, inhalt) => ({ error: { context: { status, json: async () => inhalt } } });
  it('eingegangen', async () => {
    const c = client({}, { data: { ergebnis: 'eingegangen' }, error: null });
    expect(await beitrittSenden(c, sonja(), 30, 1)).toEqual({ ergebnis: 'eingegangen' });
    expect(c.aufrufe[0][1]).toBe('beitreten');
  });
  it('Fehler der Funktion', async () => {
    expect(await beitrittSenden(client({}, fehler(429, { fehler: 'zu-viele' })), sonja(), 30, 1)).toEqual({ fehler: 'zu-viele' });
    expect(await beitrittSenden(client({}, fehler(400, { fehler: 'pruefung', felder: ['plz'] })), sonja(), 30, 1)).toEqual({ fehler: 'pruefung', felder: ['plz'] });
    expect(await beitrittSenden(client({}, fehler(400, { fehler: 'pruefung' })), sonja(), 30, 1)).toEqual({ fehler: 'pruefung', felder: [] });
    expect(await beitrittSenden(client({}, fehler(500, { fehler: 'fehler' })), sonja(), 30, 1)).toEqual({ fehler: 'fehler' });
    expect(await beitrittSenden(client({}, fehler(400, { fehler: 'beitrag-zu-niedrig' })), sonja(), 30, 1)).toEqual({ fehler: 'beitrag-zu-niedrig' });
    expect(await beitrittSenden(client({}, { error: { context: { json: async () => { throw new Error('x'); } } } }), sonja(), 30, 1)).toEqual({ fehler: 'fehler' });
    expect(await beitrittSenden({ functions: { invoke: async () => { throw new Error('Netz'); } } }, sonja(), 30, 1)).toEqual({ fehler: 'fehler' });
  });
});

describe('Spam verwerfen', () => {
  it('nur unentschiedene Online-Anträge', () => {
    expect(verwerfbar({ status: 'beantragt', antrag_form: 'online', beschluss_am: null })).toBe(true);
    expect(verwerfbar({ status: 'beantragt', antrag_form: 'papier', beschluss_am: null })).toBe(false);
    expect(verwerfbar({ status: 'aufgenommen', antrag_form: 'online', beschluss_am: '2026-12-01' })).toBe(false);
    expect(verwerfbar({ status: 'abgelehnt', antrag_form: 'online', beschluss_am: '2026-12-01' })).toBe(false);
  });
  it('löschen und Ergebnis', async () => {
    const c = client({ data: [{ id: 'a1' }] });
    expect(await verwerfen(c, 'a1')).toBe(true);
    expect(c.aufrufe).toContainEqual(['delete']);
    expect(c.aufrufe).toContainEqual(['eq', 'id', 'a1']);
    expect(await verwerfen(client({ data: [] }), 'a1')).toEqual({ fehler: 'recht' });
    expect(await verwerfen(client({ error: { code: '42501' } }), 'a1')).toEqual({ fehler: 'recht' });
    expect(await verwerfen(client({ error: { code: 'XX000' } }), 'a1')).toEqual({ fehler: 'fehler' });
  });
  it('zuletzt verworfen (nur einer, Name ohne Kontaktdaten)', async () => {
    const c = client({ data: [{ geaendert_am: '2026-12-01T14:32:00+00:00', geaendert_von_mitglied: 'm-carla' }] });
    expect((await ladeZuletztVerworfen(c))?.am).toBe('2026-12-01T14:32:00+00:00');
    expect(c.aufrufe).toContainEqual(['contains', 'neu', { verworfen: true }]);
    expect(c.aufrufe).toContainEqual(['limit', 1]);
    expect(await ladeZuletztVerworfen(client({ data: [{ geaendert_am: '2026-11-30T10:00:00+00:00', geaendert_von_mitglied: null }] }))).toEqual({ am: '2026-11-30T10:00:00+00:00', von: null });
    expect(await ladeZuletztVerworfen(client({ data: [] }))).toBeNull();
    expect(await ladeZuletztVerworfen(client({ error: { code: 'XX000' } }))).toBeNull();
  });
  it('Eingang: nur der Zeitpunkt', async () => {
    const c = client({ data: [{ geaendert_am: '2026-12-01T13:32:00+00:00' }] });
    expect(await ladeEingang(c, 'a1')).toBe('2026-12-01T13:32:00+00:00');
    expect(c.aufrufe).toContainEqual(['select', 'geaendert_am']);
    expect(await ladeEingang(client({ data: [] }), 'a1')).toBeNull();
    expect(await ladeEingang(client({ error: { code: 'x' } }), 'a1')).toBeNull();
  });
  it('Feldnamen der Edge Function', () => {
    expect(formularFeld('datenschutz')).toBe('datenschutzhinweis');
    expect(formularFeld('plz')).toBe('plz');
    expect(formularFeld('beitrag')).toBe('antrag_beitrag');
  });
});
