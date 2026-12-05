import { describe, expect, it } from 'vitest';
import {
  BEZUG,
  amtszeitEnde,
  einladungBeiSchliessungBis,
  ergaenzungRechtzeitig,
  ergaenzungsantragFrist,
  erneuteEinberufungBis,
  ergebnis,
  istErstesQuartal,
  minderheitsverlangenErreicht,
  minderheitsverlangenNoetig,
  mvEinladungSpaetestens,
  mvFristGewahrt,
  neuwahlFaellig,
  plusTage,
  stichentscheidDurch,
  umlaufMoeglich,
  vorstandBeschlussfaehig,
  vorstandEinberufungVerlangt,
  vorstandEinladungSpaetestens,
  vorstandFristGewahrt,
  vorstandJahressitzung,
} from '../../js/regeln/gremien.js';

describe('plusTage', () => {
  it('rechnet über Monats- und Jahresgrenzen', () => {
    expect(plusTage('2026-12-29', 7)).toBe('2027-01-05');
    expect(plusTage('2028-03-01', -1)).toBe('2028-02-29');
    expect(plusTage('2026-03-29', 1)).toBe('2026-03-30'); // Zeitumstellung spielt keine Rolle
  });
});

describe('Vorstand – Einberufung (§ 7 Abs. 3)', () => {
  it('Einladung spätestens eine Woche vorher (Soll)', () => {
    expect(vorstandEinladungSpaetestens('2026-05-12')).toBe('2026-05-05');
    expect(vorstandFristGewahrt('2026-05-05', '2026-05-12')).toBe(true);
    expect(vorstandFristGewahrt('2026-05-06', '2026-05-12')).toBe(false);
  });
  it('ein Drittel des Vorstands kann eine Sitzung verlangen', () => {
    expect(vorstandEinberufungVerlangt(1, 3)).toBe(true);
    expect(vorstandEinberufungVerlangt(1, 4)).toBe(false);
    expect(vorstandEinberufungVerlangt(2, 4)).toBe(true);
    expect(vorstandEinberufungVerlangt(2, 6)).toBe(true);
    expect(vorstandEinberufungVerlangt(0, 0)).toBe(false);
    expect(vorstandEinberufungVerlangt(0, 3)).toBe(false);
    expect(vorstandEinberufungVerlangt(1, 3)).toBe(true); // ein Amt frei: besetzte Ämter zählen
  });
  it('mindestens einmal jährlich', () => {
    expect(vorstandJahressitzung(['2025-11-02', '2026-03-10'], 2026)).toBe(true);
    expect(vorstandJahressitzung(['2025-11-02'], 2026)).toBe(false);
    expect(vorstandJahressitzung([], 2026)).toBe(false);
  });
});

describe('Vorstand – Beschlussfähigkeit (§ 7 Abs. 4)', () => {
  it('mehr als die Hälfte anwesend', () => {
    expect(vorstandBeschlussfaehig(3, 4)).toBe(true);
    expect(vorstandBeschlussfaehig(2, 4)).toBe(false);
    expect(vorstandBeschlussfaehig(3, 5)).toBe(true);
    expect(vorstandBeschlussfaehig(2, 5)).toBe(false);
    expect(vorstandBeschlussfaehig(2, 3)).toBe(true); // ein Amt frei
    expect(vorstandBeschlussfaehig(0, 4)).toBe(false);
  });
  it('erneut einberufene Sitzung immer beschlussfähig, binnen einer Woche', () => {
    expect(vorstandBeschlussfaehig(1, 4, true)).toBe(true);
    expect(erneuteEinberufungBis('2026-05-12')).toBe('2026-05-19');
  });
});

describe('Vorstand – Stichentscheid und Umlauf (§ 7 Abs. 5, 7)', () => {
  it('Vorsitz, sonst Stellvertretung, sonst niemand', () => {
    expect(stichentscheidDurch({ vorsitz: true, stellvertretung: true })).toBe('vorsitz');
    expect(stichentscheidDurch({ vorsitz: false, stellvertretung: true })).toBe('stv_vorsitz');
    expect(stichentscheidDurch({ vorsitz: false, stellvertretung: false })).toBe(null);
  });
  it('Umlauf nur, wenn alle zustimmen', () => {
    expect(umlaufMoeglich(4, 4)).toBe(true);
    expect(umlaufMoeglich(3, 4)).toBe(false);
    expect(umlaufMoeglich(0, 0)).toBe(false);
  });
});

describe('Amtszeit (§ 7 Abs. 1)', () => {
  it('zwei Jahre ab der Wahl', () => {
    expect(amtszeitEnde('2026-03-15')).toBe('2028-03-15');
    expect(amtszeitEnde('2024-02-29')).toBe('2026-02-28'); // § 188 Abs. 3 BGB
    expect(amtszeitEnde('2026-02-28')).toBe('2028-02-28');
    expect(amtszeitEnde('2026-12-31')).toBe('2028-12-31');
  });
  it('Neuwahl in der MV im Jahr des Amtsendes; Hinzuwahl ohne eigene Amtszeit', () => {
    expect(neuwahlFaellig('2026-03-15', '2027-03-20')).toBe(false);
    expect(neuwahlFaellig('2026-03-15', '2028-03-10')).toBe(true);
    expect(neuwahlFaellig('2026-03-15', '2029-02-01')).toBe(true);
    expect(neuwahlFaellig(null, '2026-06-01')).toBe(true);
  });
});

describe('Mitgliederversammlung – Fristen (§ 8 Abs. 1, 2; § 10 Abs. 2)', () => {
  it('ordentliche MV im ersten Quartal', () => {
    expect(istErstesQuartal('2027-03-31')).toBe(true);
    expect(istErstesQuartal('2027-01-01')).toBe(true);
    expect(istErstesQuartal('2027-04-01')).toBe(false);
  });
  it('Einladung mindestens 4 Wochen vorher', () => {
    expect(mvEinladungSpaetestens('2027-03-15')).toBe('2027-02-15');
    expect(mvFristGewahrt('2027-02-15', '2027-03-15')).toBe(true);
    expect(mvFristGewahrt('2027-02-16', '2027-03-15')).toBe(false);
    expect(mvEinladungSpaetestens('2027-01-20')).toBe('2026-12-23');
    expect(mvEinladungSpaetestens('2028-03-14')).toBe('2028-02-15'); // Schaltjahr
  });
  it('Ergänzungsantrag bis eine Woche vorher', () => {
    expect(ergaenzungsantragFrist('2027-03-15')).toBe('2027-03-08');
    expect(ergaenzungRechtzeitig('2027-03-08', '2027-03-15')).toBe(true);
    expect(ergaenzungRechtzeitig('2027-03-09', '2027-03-15')).toBe(false);
  });
  it('Minderheitsverlangen: mindestens 10 %, aufgerundet, mindestens eines', () => {
    expect(minderheitsverlangenNoetig(40)).toBe(4);
    expect(minderheitsverlangenNoetig(41)).toBe(5);
    expect(minderheitsverlangenNoetig(5)).toBe(1);
    expect(minderheitsverlangenNoetig(0)).toBe(1);
    expect(minderheitsverlangenErreicht(4, 40)).toBe(true);
    expect(minderheitsverlangenErreicht(4, 41)).toBe(false);
    expect(minderheitsverlangenErreicht(0, 0)).toBe(false);
  });
  it('Einladung bei Schließung des Kindergartens binnen 4 Wochen', () => {
    expect(einladungBeiSchliessungBis('2027-06-01')).toBe('2027-06-29');
  });
});

describe('ergebnis – Mehrheiten je Beschlussart', () => {
  it('Vorstand: einfache Mehrheit der gültigen Stimmen, Stichentscheid (§ 7 Abs. 5)', () => {
    expect(ergebnis('vorstand', { ja: 2, nein: 1, enthaltungen: 1 }).angenommen).toBe(true);
    expect(ergebnis('vorstand', { ja: 2, nein: 2 }).angenommen).toBe(false);
    expect(ergebnis('vorstand', { ja: 2, nein: 2, stichentscheid: true }).angenommen).toBe(true);
    expect(ergebnis('vorstand', { ja: 0, nein: 0, enthaltungen: 4 }).angenommen).toBe(false);
    expect(ergebnis('vorstand', { ja: 1, nein: 0 }).bezug).toBe('gueltige');
  });
  it('Ausschluss: Zweidrittelmehrheit (§ 4 Abs. 4)', () => {
    expect(ergebnis('ausschluss', { ja: 2, nein: 1 }).angenommen).toBe(true);
    expect(ergebnis('ausschluss', { ja: 3, nein: 2 }).angenommen).toBe(false);
    expect(ergebnis('ausschluss', { ja: 1, nein: 0, enthaltungen: 3 }).angenommen).toBe(true); // F16
    expect(ergebnis('ausschluss', { ja: 1, nein: 1, stichentscheid: true }).angenommen).toBe(false);
  });
  it('MV: Mehrheit der abgegebenen Stimmen ohne Enthaltungen, Gleichstand → Vorsitz (§ 8 Abs. 3–5)', () => {
    expect(ergebnis('mv', { ja: 10, nein: 9, enthaltungen: 30 }).angenommen).toBe(true);
    expect(ergebnis('mv', { ja: 9, nein: 9 }).angenommen).toBe(false);
    expect(ergebnis('mv', { ja: 9, nein: 9, stichentscheid: true }).angenommen).toBe(true);
    expect(ergebnis('mv', { ja: 0, nein: 0, enthaltungen: 5, stichentscheid: true }).angenommen).toBe(false);
    // Vorsitz abwesend: kein Stichentscheid, Gleichstand abgelehnt (Kap. 9 Nr. 32)
    expect(ergebnis('mv', { ja: 9, nein: 9, stichentscheid: false }).angenommen).toBe(false);
    // beschlussfähig unabhängig von der Zahl der Anwesenden
    expect(ergebnis('mv', { ja: 1, nein: 0 }).hindernis).toBe(null);
    expect(ergebnis('mv', { ja: 1, nein: 0 }).bezug).toBe('abgegebene');
  });
  it('Mindestbeitrag: ⅔ der anwesenden Personen (§ 5 Abs. 2)', () => {
    const r = ergebnis('mindestbeitrag', { ja: 14, nein: 2, enthaltungen: 5 }, { anwesendePersonen: 21 });
    expect(r).toEqual({ angenommen: true, bezug: 'anwesende_personen', noetig: 14, hindernis: null });
    // Enthaltungen wirken wie Nein: 13 von 21 reichen nicht, obwohl kein Nein
    expect(ergebnis('mindestbeitrag', { ja: 13, nein: 0, enthaltungen: 8 }, { anwesendePersonen: 21 }).angenommen).toBe(false);
    expect(ergebnis('mindestbeitrag', { ja: 13, nein: 0 }, {}).hindernis).toBe('anwesende');
  });
  it('Satzung und Zweck: ⅔ der anwesenden Stimmberechtigten, nur als angekündigter TOP (§ 8 Abs. 6)', () => {
    const v = { anwesendeStimmberechtigte: 30, topAngekuendigt: true };
    expect(ergebnis('satzung', { ja: 20, nein: 10 }, v).angenommen).toBe(true);
    expect(ergebnis('satzung', { ja: 19, nein: 1 }, v).angenommen).toBe(false);
    expect(ergebnis('zweck', { ja: 20, nein: 0 }, v).noetig).toBe(20);
    expect(ergebnis('satzung', { ja: 30, nein: 0 }, { anwesendeStimmberechtigte: 30 }).hindernis).toBe('top');
    expect(ergebnis('zweck', { ja: 30, nein: 0 }, { anwesendeStimmberechtigte: 30 }).hindernis).toBe('top');
    // nur Stimmberechtigte zählen – Personen ohne Stimmrecht bleiben außen vor
    expect(ergebnis('satzung', { ja: 20, nein: 0 }, { anwesendePersonen: 40, anwesendeStimmberechtigte: 30, topAngekuendigt: true }).angenommen).toBe(true);
  });
  it('Auflösung: ⅔ der anwesenden Mitglieder, nur in eigens einberufener MV (§ 10 Abs. 1)', () => {
    expect(ergebnis('aufloesung', { ja: 8, nein: 4 }, { anwesendeMitglieder: 12, eigensEinberufen: true }).angenommen).toBe(true);
    expect(ergebnis('aufloesung', { ja: 7, nein: 4 }, { anwesendeMitglieder: 12, eigensEinberufen: true }).angenommen).toBe(false);
    expect(ergebnis('aufloesung', { ja: 12, nein: 0 }, { anwesendeMitglieder: 12 }).hindernis).toBe('eigens');
    // Enthaltungen wirken wie Nein
    expect(ergebnis('aufloesung', { ja: 7, nein: 0, enthaltungen: 5 }, { anwesendeMitglieder: 12, eigensEinberufen: true }).angenommen).toBe(false);
    // Mitglieder ohne Stimmrecht zählen mit: 8 Ja von 10 Stimmberechtigten reichen bei 13 Anwesenden nicht
    expect(ergebnis('aufloesung', { ja: 8, nein: 2 }, { anwesendeMitglieder: 13, anwesendeStimmberechtigte: 10, eigensEinberufen: true }).angenommen).toBe(false);
  });
  it('lehnt unplausible Stimmen ab', () => {
    expect(ergebnis('satzung', { ja: 20, nein: 11 }, { anwesendeStimmberechtigte: 30, topAngekuendigt: true }).hindernis).toBe('zuviele');
    expect(ergebnis('mv', { ja: -1, nein: 0 }).hindernis).toBe('stimmen');
    expect(ergebnis('mv', { ja: 1.5, nein: 0 }).hindernis).toBe('stimmen');
    expect(ergebnis('aufloesung', { ja: 1, nein: 0 }, { anwesendeMitglieder: 0, eigensEinberufen: true }).hindernis).toBe('anwesende');
  });
  it('kennt die Bezugsgröße jeder Art', () => {
    expect(Object.keys(BEZUG).sort()).toEqual(['aufloesung', 'ausschluss', 'mindestbeitrag', 'mv', 'satzung', 'vorstand', 'zweck']);
  });
});
