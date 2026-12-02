import { describe, expect, it } from 'vitest';
import {
  abschliessen, csv, darfFreigeben, ladeAbschluesse, ladeJahresrechnung, ladeOffenes, oeffnenBeantragen, oeffnenFreigeben, oeffnenZuruecknehmen,
  pruefeBestaende, pruefliste,
} from '../../js/daten/jahresabschluss.js';
import { abschlussHindernis, datumGesperrt, kategorienIm, offenAb, rechnungSummen, wiederoeffnenMoeglich } from '../../js/regeln/jahresabschluss.js';

/** @type {import('../../js/regeln/jahresabschluss.js').Rechnung} */
const rechnung = {
  jahr: 2027, abgeschlossen: false,
  konten: [
    { id: 'g', bezeichnung: 'Girokonto', art: 'giro', anfang_am: '2027-01-01', anfang: 102000, einnahmen: 324000, ausgaben: -194650, umbuchungen: 30000, ende: 261350 },
    { id: 'b', bezeichnung: 'Barkasse', art: 'bar', anfang_am: '2027-01-01', anfang: 4110, einnahmen: 61240, ausgaben: -18630, umbuchungen: -30000, ende: 16720 },
  ],
  kategorien: [
    { id: 'k1', name: 'Mitgliedsbeiträge', bereich: 'ideell', einnahmen: 144000, ausgaben: 0 },
    { id: 'k2', name: 'Spenden', bereich: 'ideell', einnahmen: 180000, ausgaben: 0 },
    { id: 'k3', name: 'Anschaffungen für die Kita', bereich: 'ideell', einnahmen: 0, ausgaben: -132400 },
    { id: 'k4', name: 'Weiterleitung an den Träger', bereich: 'ideell', einnahmen: 0, ausgaben: -50000 },
    { id: 'k5', name: 'Verwaltung (Porto, Druck)', bereich: 'ideell', einnahmen: 0, ausgaben: -9850 },
    { id: 'k6', name: 'Bankgebühren', bereich: 'ideell', einnahmen: 0, ausgaben: -2400 },
    { id: 'k7', name: 'Verkauf (Kuchen, Getränke)', bereich: 'wirtschaftlich', einnahmen: 61240, ausgaben: 0 },
    { id: 'k8', name: 'Wareneinkauf', bereich: 'wirtschaftlich', einnahmen: 0, ausgaben: -18630 },
    { id: 'k9', name: 'Zinsen', bereich: 'vermoegen', einnahmen: 0, ausgaben: 0 },
  ],
  zweckbindungen: [
    { id: 'z1', bezeichnung: 'Bewegungsbaustelle für die Igelgruppe', art: 'beschluss', seit: '2027-01-15', buchung_nummer: null, rest: 58600 },
    { id: 'z2', bezeichnung: 'Sommerfest 2027', art: 'spende', seit: '2027-02-03', buchung_nummer: '2027-0011', rest: 15000 },
  ],
};

describe('Regeln zum Jahresabschluss (ADR 0022)', () => {
  it('Datum gesperrt, offen ab', () => {
    expect(datumGesperrt('2027-12-31', [2026, 2027])).toBe(true);
    expect(datumGesperrt('2028-01-01', [2026, 2027])).toBe(false);
    expect(datumGesperrt('2027-06-01', [])).toBe(false);
    expect(offenAb([2026, 2027])).toBe('2028-01-01');
    expect(offenAb([])).toBeNull();
  });

  it('abschließbar: vergangen, offen, ab dem ersten Stichtag, nach dem Vorjahr', () => {
    const k = { heute: '2028-01-15', erstesJahr: 2026, abgeschlossen: [2026] };
    expect(abschlussHindernis(2027, k)).toBeNull();
    expect(abschlussHindernis(2028, k)).toBe('laufend');
    expect(abschlussHindernis(2026, k)).toBe('abgeschlossen');
    expect(abschlussHindernis(2025, k)).toBe('vorErstem');
    expect(abschlussHindernis(2027, { ...k, abgeschlossen: [] })).toBe('vorjahr');
    expect(abschlussHindernis(2026, { ...k, abgeschlossen: [] })).toBeNull();
    expect(abschlussHindernis(2026, { ...k, erstesJahr: null, abgeschlossen: [] })).toBe('vorErstem');
    // Silvester: das Jahr läuft noch
    expect(abschlussHindernis(2027, { ...k, heute: '2027-12-31' })).toBe('laufend');
    expect(abschlussHindernis(2027, { ...k, heute: '2028-01-01' })).toBeNull();
  });

  it('wiederöffnen nur das letzte abgeschlossene Jahr', () => {
    expect(wiederoeffnenMoeglich(2027, [2026, 2027])).toBe(true);
    expect(wiederoeffnenMoeglich(2026, [2026, 2027])).toBe(false);
    expect(wiederoeffnenMoeglich(2027, [])).toBe(false);
  });

  it('Summen der Jahresrechnung (Mockup K6)', () => {
    const s = rechnungSummen(rechnung);
    expect(s.jeBereich.ideell).toEqual({ einnahmen: 324000, ausgaben: 194650, ergebnis: 129350 });
    expect(s.jeBereich.wirtschaftlich).toEqual({ einnahmen: 61240, ausgaben: 18630, ergebnis: 42610 });
    expect(s.jeBereich.vermoegen.ergebnis).toBe(0);
    expect(s.gesamt).toEqual({ einnahmen: 385240, ausgaben: 213280, ergebnis: 171960 });
    expect(s.konten).toEqual({ anfang: 106110, einnahmen: 385240, ausgaben: -213280, umbuchungen: 0, ende: 278070 });
    expect(s.gebunden).toBe(73600);
    expect(s.frei).toBe(204470);
    // Bestände und Bereiche passen zusammen
    expect(s.konten.anfang + s.gesamt.ergebnis).toBe(s.konten.ende);
  });

  it('Kategorien eines Bereichs: Einnahmen zuerst, ohne leere', () => {
    expect(kategorienIm(rechnung, 'ideell').map(k => k.id)).toEqual(['k1', 'k2', 'k3', 'k6', 'k5', 'k4']);
    expect(kategorienIm(rechnung, 'vermoegen')).toEqual([]);
  });
});

/**
 * Nachgebildeter Client: jede Kette endet in der Antwort je Tabelle bzw. Funktion.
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
  return {
    aufrufe,
    from: (/** @type {string} */ t) => kette(t),
    rpc: (/** @type {string} */ name, /** @type {object} */ args) => { aufrufe.push(['rpc', name, args]); return kette(name); },
  };
}

describe('Jahresabschluss laden und schreiben', () => {
  it('Abschlüsse: Verlauf und abgeschlossene Jahre; Fehler: null', async () => {
    const c = client({ jahresabschluesse: { data: [{ id: 'a2', jahr: 2027, wiedergeoeffnet_am: null }, { id: 'a1', jahr: 2027, wiedergeoeffnet_am: 't' }, { id: 'a0', jahr: 2026, wiedergeoeffnet_am: null }] } });
    expect((await ladeAbschluesse(c))?.abgeschlossen).toEqual([2027, 2026]);
    expect((await ladeAbschluesse(client({})))?.abgeschlossen).toEqual([]);
    expect(await ladeAbschluesse(client({ jahresabschluesse: { error: { code: '42501' } } }))).toBeNull();
  });

  it('Jahresrechnung: Zahlen aus jsonb; Fehler: null', async () => {
    const c = client({ jahresrechnung: { data: { jahr: 2027, abgeschlossen: true, konten: [{ id: 'g', anfang: '100', einnahmen: 5, ausgaben: -2, umbuchungen: 0, ende: 103 }], kategorien: [{ id: 'k', einnahmen: '5', ausgaben: null }], zweckbindungen: [{ id: 'z', rest: '7' }] } } });
    const r = await ladeJahresrechnung(c, 2027);
    expect(c.aufrufe[0]).toEqual(['rpc', 'jahresrechnung', { jahr: 2027 }]);
    expect(r).toMatchObject({ jahr: 2027, abgeschlossen: true, konten: [{ anfang: 100, ende: 103 }], kategorien: [{ einnahmen: 5, ausgaben: 0 }], zweckbindungen: [{ rest: 7 }] });
    expect(await ladeJahresrechnung(client({ jahresrechnung: { data: { jahr: 2026 } } }), 2026)).toEqual({ jahr: 2026, abgeschlossen: false, konten: [], kategorien: [], zweckbindungen: [] });
    expect(await ladeJahresrechnung(client({ jahresrechnung: { error: { code: '42501' } } }), 2027)).toBeNull();
    expect(await ladeJahresrechnung({ from: () => null }, 2027)).toBeNull();
  });

  it('Offenes vor dem Abschluss und Prüfliste', async () => {
    const c = client({ belege: { count: 1 }, auslagen: { count: 2 }, lastschrift_laeufe: { count: 0 } });
    const offen = await ladeOffenes(c, 2027);
    expect(offen).toEqual({ rueckzugOffen: 1, auslagenOffen: 2, laeufeOffen: 0 });
    expect(c.aufrufe).toContainEqual(['auslagen', 'gte', 'ausgabe_am', '2027-01-01']);
    expect(c.aufrufe).toContainEqual(['lastschrift_laeufe', 'lte', 'faellig_am', '2027-12-31']);
    expect(await ladeOffenes(client({ auslagen: { error: { code: '42501' } } }), 2027)).toBeNull();
    expect(await ladeOffenes(client({}), 2027)).toEqual({ rueckzugOffen: 0, auslagenOffen: 0, laeufeOffen: 0 });

    const b = (/** @type {object} */ x) => /** @type {any} */ ({ art: 'ausgabe', zahlung_id: null, lauf_id: null, lastschrift_id: null, storno_von: null, ...x });
    const kasse = {
      buchungen: [b({ id: '1' }), b({ id: '2' }), b({ id: '3' }), b({ id: '4', lastschrift_id: 'l' }), b({ id: '5', art: 'einnahme' })],
      spaetereStornos: [b({ id: 's', art: 'storno', storno_von: '3' })],
      belege: new Map([['1', [{ rueckzug_freigegeben_am: null }]], ['2', [{ rueckzug_freigegeben_am: 't' }]]]),
    };
    expect(pruefliste(kasse, { rueckzugOffen: 0, auslagenOffen: 2, laeufeOffen: 0 })).toEqual({ belegeFehlen: 1, rueckzugOffen: 0, auslagenOffen: 2, laeufeOffen: 0, sperrt: true });
    expect(pruefliste({ ...kasse, buchungen: [kasse.buchungen[0]] }, { rueckzugOffen: 0, auslagenOffen: 2, laeufeOffen: 1 }).sperrt).toBe(false);
    expect(pruefliste({ ...kasse, buchungen: [] }, { rueckzugOffen: 1, auslagenOffen: 0, laeufeOffen: 0 }).sperrt).toBe(true);
  });

  it('Endbestände prüfen', () => {
    expect(pruefeBestaende(rechnung, new Map([['g', 261350], ['b', 16720]]))).toEqual({});
    expect(pruefeBestaende(rechnung, new Map([['g', 261300], ['b', null]]))).toEqual({ g: 'abweichung', b: 'fehlt' });
  });

  it('abschließen, beantragen, zurücknehmen, freigeben; Fehler übersetzt', async () => {
    const c = client({});
    expect(await abschliessen(c, 2027, new Map([['g', 261350], ['b', 16720]]))).toBe(true);
    expect(c.aufrufe[0]).toEqual(['rpc', 'jahr_abschliessen', { jahr: 2027, bestaende: { g: 261350, b: 16720 } }]);
    await oeffnenBeantragen(c, 2027, ' Spende vergessen ');
    await oeffnenZuruecknehmen(c, 2027);
    await oeffnenFreigeben(c, 2027);
    expect(c.aufrufe.slice(1).map(a => a[2])).toEqual([{ jahr: 2027, grund: 'Spende vergessen' }, { jahr: 2027 }, { jahr: 2027 }]);
    expect(await abschliessen(client({ jahr_abschliessen: { error: { code: '23514' } } }), 2027, new Map())).toEqual({ fehler: 'pruefung' });
    expect(await oeffnenFreigeben(client({ jahr_oeffnen_freigeben: { error: { code: '42501' } } }), 2027)).toEqual({ fehler: 'recht' });
    expect(await oeffnenFreigeben({ from: () => null }, 2027)).toEqual({ fehler: 'fehler' });
  });

  it('freigeben darf Vorsitz/Stellvertretung, nicht wer beantragt hat', () => {
    const a = /** @type {any} */ ({ oeffnen_beantragt_am: 't', oeffnen_beantragt_von_mitglied: 'carla', wiedergeoeffnet_am: null });
    expect(darfFreigeben(a, 'anna', true)).toBe(true);
    expect(darfFreigeben(a, 'carla', true)).toBe(false);
    expect(darfFreigeben(a, 'anna', false)).toBe(false);
    expect(darfFreigeben(a, null, true)).toBe(false);
    expect(darfFreigeben({ ...a, oeffnen_beantragt_am: null }, 'anna', true)).toBe(false);
    expect(darfFreigeben({ ...a, wiedergeoeffnet_am: 't' }, 'anna', true)).toBe(false);
    expect(darfFreigeben(undefined, 'anna', true)).toBe(false);
  });

  it('CSV: Semikolon, Komma, BOM, älteste zuerst, keine Formeln', () => {
    const b = (/** @type {object} */ x) => /** @type {any} */ ({ konto_id: 'g', kategorie_id: 'k1', gegenpartei: 'Familie Sonnenschein', storno_von: null, storno_grund: null, ...x });
    const t = {
      kopf: ['Nummer', 'Datum', 'Konto', 'Art', 'Betrag', 'Kategorie', 'Bereich', 'Gegenpartei', 'Text', 'Storno von', 'Storno-Grund', 'Belege'],
      arten: { einnahme: 'Einnahme', ausgabe: 'Ausgabe', umbuchung: 'Umbuchung', storno: 'Storno' },
      bereiche: { ideell: 'ideeller Bereich', vermoegen: 'Vermögensverwaltung', zweckbetrieb: 'Zweckbetrieb', wirtschaftlich: 'wirtschaftlicher Geschäftsbetrieb' },
    };
    const text = csv({
      buchungen: [
        b({ id: '2', nummer: '2027-0010', datum: '2027-03-01', art: 'storno', betrag: -2400, text: 'Storno zu 2027-0002', storno_von: '1', storno_grund: 'doppelt; "falsch"' }),
        b({ id: '1', nummer: '2027-0002', datum: '2027-02-01', art: 'einnahme', betrag: 2400, text: '=SUMME(A1)' }),
        b({ id: '3', nummer: '2027-0011', datum: '2027-03-02', art: 'umbuchung', betrag: -30000, kategorie_id: null, gegenpartei: null, text: 'Wechselgeld' }),
        b({ id: '4', nummer: '2027-0012', datum: '2027-03-03', art: 'storno', betrag: 500, konto_id: 'x', kategorie_id: 'k?', text: 'Storno zu 2026-0099', storno_von: 'alt' }),
      ],
      konten: /** @type {any} */ ([{ id: 'g', bezeichnung: 'Girokonto' }]),
      kategorien: /** @type {any} */ ([{ id: 'k1', name: 'Mitgliedsbeiträge', bereich: 'ideell' }]),
      belege: new Map([['1', [{ rueckzug_freigegeben_am: null }, { rueckzug_freigegeben_am: 't' }]]]),
    }, t);
    const zeilen = text.split('\r\n');
    expect(zeilen[0]).toBe('\uFEFFNummer;Datum;Konto;Art;Betrag;Kategorie;Bereich;Gegenpartei;Text;Storno von;Storno-Grund;Belege');
    expect(zeilen[1]).toBe("2027-0002;01.02.2027;Girokonto;Einnahme;24,00;Mitgliedsbeiträge;ideeller Bereich;Familie Sonnenschein;'=SUMME(A1);;;1");
    expect(zeilen[2]).toBe('2027-0010;01.03.2027;Girokonto;Storno;-24,00;Mitgliedsbeiträge;ideeller Bereich;Familie Sonnenschein;Storno zu 2027-0002;2027-0002;"doppelt; ""falsch""";0');
    expect(zeilen[3]).toBe('2027-0011;02.03.2027;Girokonto;Umbuchung;-300,00;;;;Wechselgeld;;;0');
    expect(zeilen[4]).toBe('2027-0012;03.03.2027;;Storno;5,00;;;Familie Sonnenschein;Storno zu 2026-0099;;;0');
    expect(zeilen[5]).toBe('');
    const nur = (/** @type {string} */ text) => csv({ buchungen: [b({ id: '9', nummer: '2027-0001', datum: '2027-01-02', art: 'einnahme', betrag: 1, text })], konten: [], kategorien: [], belege: new Map() }, t).split('\r\n')[1].split(';')[8];
    expect(nur(' =1+1')).toBe("' =1+1");
    expect(nur('\uFF1D1')).toBe("'\uFF1D1");
    expect(nur('\tx')).toBe("'\tx");
    expect(nur('Spende - Rest')).toBe('Spende - Rest');
  });
});
