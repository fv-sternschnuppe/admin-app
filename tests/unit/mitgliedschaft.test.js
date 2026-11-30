import { describe, expect, it } from 'vitest';
import {
  amtGiltBis, ausschlussBeschlossen, endeDerMitgliedschaft, istMitglied, kuendigungWirksamZum, spaetesterEingang, STATUS, stimmberechtigt,
  uebergangErlaubt, wirksamAb,
} from '../../js/regeln/mitgliedschaft.js';

describe('§ 4 Abs. 1–2: Antrag, Annahme, Aufnahmebestätigung', () => {
  it('über einen Antrag entscheidet der Vorstand: Annahme oder Ablehnung', () => {
    expect(uebergangErlaubt('beantragt', 'aufgenommen', 'natuerlich')).toBe(true);
    expect(uebergangErlaubt('beantragt', 'abgelehnt', 'natuerlich')).toBe(true);
  });
  it('ein Antrag wird nicht ohne Annahme wirksam', () => {
    expect(uebergangErlaubt('beantragt', 'aktiv', 'natuerlich')).toBe(false);
  });
  it('wirksam erst mit Aushändigung der Aufnahmebestätigung', () => {
    expect(uebergangErlaubt('aufgenommen', 'aktiv', 'juristisch')).toBe(true);
    expect(wirksamAb('2027-03-10', null)).toBeNull();
    expect(wirksamAb('2027-03-10', '2027-03-15')).toBe('2027-03-15');
    expect(wirksamAb('2027-03-10', '2027-03-10')).toBe('2027-03-10');
  });
  it('die Bestätigung kann nicht vor der Annahme ausgehändigt werden', () => {
    expect(() => wirksamAb('2027-03-10', '2027-03-09')).toThrow(RangeError);
  });
  it('nach der Annahme führt nur die Aushändigung weiter (keine Ablehnung mehr)', () => {
    for (const s of STATUS) expect(uebergangErlaubt('aufgenommen', s, 'natuerlich')).toBe(s === 'aktiv' || s === 'zurueckgezogen');
  });
  it('vor der Aushändigung kann der Antrag zurückgezogen werden oder sich erledigen (Konzept 9 Nr. 8)', () => {
    expect(uebergangErlaubt('beantragt', 'zurueckgezogen', 'natuerlich')).toBe(true);
    expect(uebergangErlaubt('aufgenommen', 'zurueckgezogen', 'juristisch')).toBe(true);
    expect(uebergangErlaubt('aktiv', 'zurueckgezogen', 'natuerlich')).toBe(false);
  });
  it('Ablehnung und Rückzug sind endgültig (neuer Antrag = neuer Vorgang)', () => {
    for (const s of STATUS) {
      expect(uebergangErlaubt('abgelehnt', s, 'natuerlich')).toBe(false);
      expect(uebergangErlaubt('zurueckgezogen', s, 'natuerlich')).toBe(false);
    }
  });
});

describe('§ 4 Abs. 3: Kündigung mindestens 4 Wochen vor Ende des Kalenderjahres', () => {
  it('spätester Eingang für das laufende Jahr ist der 3. Dezember', () => {
    expect(spaetesterEingang(2027)).toBe('2027-12-03');
    expect(spaetesterEingang(2028)).toBe('2028-12-03');
  });
  it.each([
    ['im Frühjahr', '2027-03-01', '2027-12-31'],
    ['am 3.12. (genau 4 Wochen)', '2027-12-03', '2027-12-31'],
    ['am 4.12. (zu spät)', '2027-12-04', '2028-12-31'],
    ['am 10.12. (Beispiel Roadmap M4)', '2027-12-10', '2028-12-31'],
    ['am 31.12.', '2027-12-31', '2028-12-31'],
    ['am 1.1.', '2028-01-01', '2028-12-31'],
  ])('Kündigung %s eingegangen → wirksam zum 31.12.', (_, eingang, wirksam) => {
    expect(kuendigungWirksamZum(eingang)).toBe(wirksam);
  });
  it('nach der Kündigung bleibt man bis zum Jahresende Mitglied', () => {
    expect(uebergangErlaubt('aktiv', 'gekuendigt', 'natuerlich')).toBe(true);
    expect(uebergangErlaubt('gekuendigt', 'ausgetreten', 'natuerlich')).toBe(true);
    const m = { wirksamAb: '2027-03-15', endeAm: kuendigungWirksamZum('2027-06-01') };
    expect(istMitglied(m, '2027-12-31')).toBe(true);
    expect(istMitglied(m, '2028-01-01')).toBe(false);
  });
});

describe('§ 4 Abs. 3–4: Tod, Ausschluss, Verlust der Rechtspersönlichkeit', () => {
  it('Tod nur bei natürlichen, Erlöschen nur bei juristischen Personen', () => {
    expect(uebergangErlaubt('aktiv', 'verstorben', 'natuerlich')).toBe(true);
    expect(uebergangErlaubt('aktiv', 'verstorben', 'juristisch')).toBe(false);
    expect(uebergangErlaubt('aktiv', 'erloschen', 'juristisch')).toBe(true);
    expect(uebergangErlaubt('aktiv', 'erloschen', 'natuerlich')).toBe(false);
  });
  it('Ausschluss, Tod oder Erlöschen auch während der Kündigungsfrist', () => {
    expect(uebergangErlaubt('aktiv', 'ausgeschlossen', 'natuerlich')).toBe(true);
    expect(uebergangErlaubt('gekuendigt', 'ausgeschlossen', 'natuerlich')).toBe(true);
    expect(uebergangErlaubt('gekuendigt', 'verstorben', 'natuerlich')).toBe(true);
    expect(uebergangErlaubt('gekuendigt', 'erloschen', 'juristisch')).toBe(true);
  });
  it('eine zugegangene Kündigung lässt sich nicht einseitig zurücknehmen', () => {
    expect(uebergangErlaubt('gekuendigt', 'aktiv', 'natuerlich')).toBe(false);
  });
  it('Ende am Tag des Ereignisses, bei Kündigung zum Jahresende', () => {
    expect(endeDerMitgliedschaft({ art: 'kuendigung', eingangAm: '2027-11-30' })).toBe('2027-12-31');
    expect(endeDerMitgliedschaft({ art: 'ausschluss', beschlossenAm: '2027-05-20' })).toBe('2027-05-20');
    expect(endeDerMitgliedschaft({ art: 'tod', am: '2027-08-01' })).toBe('2027-08-01');
    expect(endeDerMitgliedschaft({ art: 'erloschen', am: '2027-09-30' })).toBe('2027-09-30');
  });
  it('wer ausgeschieden ist, kommt nicht über einen Statuswechsel zurück', () => {
    for (const ende of /** @type {const} */ (['ausgeschlossen', 'verstorben', 'erloschen', 'ausgetreten'])) {
      for (const s of STATUS) expect(uebergangErlaubt(ende, s, 'natuerlich')).toBe(false);
    }
  });
});

describe('Mitglied an einem Tag', () => {
  it('erst ab dem Tag der Wirksamkeit, bis einschließlich zum letzten Tag', () => {
    const m = { wirksamAb: '2027-03-15', endeAm: '2027-05-20' };
    expect(istMitglied(m, '2027-03-14')).toBe(false);
    expect(istMitglied(m, '2027-03-15')).toBe(true);
    expect(istMitglied(m, '2027-05-20')).toBe(true);
    expect(istMitglied(m, '2027-05-21')).toBe(false);
  });
  it('angenommen, aber noch nicht ausgehändigt: noch kein Mitglied', () => {
    expect(istMitglied({ wirksamAb: null, endeAm: null }, '2027-03-15')).toBe(false);
  });
});

describe('§ 4 Abs. 6–7: Stimmrecht', () => {
  const tag = '2027-04-20';
  const mitglied = { wirksamAb: '2027-03-15', endeAm: null };
  it('volljährige Mitglieder sind stimmberechtigt', () => {
    expect(stimmberechtigt({ ...mitglied, art: 'natuerlich', volljaehrig: true }, tag)).toBe(true);
  });
  it('Minderjährige nicht, unbekanntes Alter zählt als nicht volljährig', () => {
    expect(stimmberechtigt({ ...mitglied, art: 'natuerlich', volljaehrig: false }, tag)).toBe(false);
    expect(stimmberechtigt({ ...mitglied, art: 'natuerlich', volljaehrig: null }, tag)).toBe(false);
  });
  it('juristische Personen sind stimmberechtigt (Auslegung, Konzept 9 Nr. 7)', () => {
    expect(stimmberechtigt({ ...mitglied, art: 'juristisch', volljaehrig: null }, tag)).toBe(true);
  });
  it('wer gekündigt hat, bleibt bis zum 31.12. stimmberechtigt', () => {
    const m = { art: /** @type {const} */ ('natuerlich'), volljaehrig: true, wirksamAb: '2027-03-15', endeAm: kuendigungWirksamZum('2027-06-01') };
    expect(stimmberechtigt(m, '2027-12-31')).toBe(true);
    expect(stimmberechtigt(m, '2028-01-01')).toBe(false);
  });
  it('am Tag des Ausschlusses noch stimmberechtigt, am Tag danach nicht (Konzept 9 Nr. 10)', () => {
    const m = { art: /** @type {const} */ ('natuerlich'), volljaehrig: true, wirksamAb: '2027-03-15', endeAm: endeDerMitgliedschaft({ art: 'ausschluss', beschlossenAm: '2027-05-20' }) };
    expect(stimmberechtigt(m, '2027-05-20')).toBe(true);
    expect(stimmberechtigt(m, '2027-05-21')).toBe(false);
  });
  it('nur wer am Tag der Versammlung Mitglied ist', () => {
    expect(stimmberechtigt({ art: 'natuerlich', volljaehrig: true, wirksamAb: '2027-04-21', endeAm: null }, tag)).toBe(false);
    expect(stimmberechtigt({ art: 'natuerlich', volljaehrig: true, wirksamAb: '2027-03-15', endeAm: '2027-04-19' }, tag)).toBe(false);
    expect(stimmberechtigt({ art: 'juristisch', volljaehrig: null, wirksamAb: null, endeAm: null }, tag)).toBe(false);
  });
});

describe('§ 7 Abs. 1: ein Amt endet spätestens mit der Mitgliedschaft', () => {
  it.each([
    ['offene Amtszeit, Mitgliedschaft offen', null, null, null],
    ['offene Amtszeit, Mitgliedschaft endet', null, '2027-12-31', '2027-12-31'],
    ['Amtszeit endet, Mitgliedschaft offen', '2028-11-30', null, '2028-11-30'],
    ['Mitgliedschaft endet vor der Amtszeit', '2028-11-30', '2027-12-31', '2027-12-31'],
    ['Amtszeit endet vor der Mitgliedschaft', '2027-06-30', '2027-12-31', '2027-06-30'],
  ])('%s', (_, amtBis, mitgliedBis, erwartet) => {
    expect(amtGiltBis(amtBis, mitgliedBis)).toBe(erwartet);
  });
});

describe('§ 4 Abs. 4: Ausschluss mit Zweidrittelmehrheit des Vorstands (Enthaltungen ungültig, § 7 Abs. 5)', () => {
  it.each([
    ['3 ja, 1 nein', 3, 1, true],
    ['2 ja, 1 nein (genau zwei Drittel)', 2, 1, true],
    ['2 ja, 2 nein', 2, 2, false],
    ['1 ja, 1 nein', 1, 1, false],
    ['4 ja, 0 nein', 4, 0, true],
    ['keine gültige Stimme', 0, 0, false],
  ])('%s', (_, ja, nein, erwartet) => {
    expect(ausschlussBeschlossen({ ja, nein })).toBe(erwartet);
  });
  it('ungültige Eingaben ergeben keinen Beschluss', () => {
    expect(ausschlussBeschlossen({ ja: -1, nein: 0 })).toBe(false);
    expect(ausschlussBeschlossen({ ja: 2.5, nein: 0 })).toBe(false);
  });
});
