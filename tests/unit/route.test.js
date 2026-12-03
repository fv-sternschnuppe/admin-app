import { describe, expect, it } from 'vitest';
import { adresse, routeAus } from '../../js/route.js';

describe('routeAus', () => {
  it.each(['', '#', '#/', '#//'])('führt %j zur Übersicht', hash => {
    expect(routeAus(hash)).toEqual({ seite: 'bereich', id: 'uebersicht' });
  });

  it('erkennt Bereiche, auch mit Schrägstrich am Ende', () => {
    expect(routeAus('#/mitglieder')).toEqual({ seite: 'bereich', id: 'mitglieder' });
    expect(routeAus('#/kasse/')).toEqual({ seite: 'bereich', id: 'kasse' });
  });

  it('erkennt Unterseiten der Spenden (S1b)', () => {
    expect(routeAus('#/spenden/spender')).toEqual({ seite: 'bereich', id: 'spenden', unter: 'spender' });
    expect(routeAus('#/foerderung/wunsch/w1')).toEqual({ seite: 'bereich', id: 'foerderung', unter: 'wunsch/w1' });
    expect(routeAus('#/spenden/spender/s2')).toEqual({ seite: 'bereich', id: 'spenden', unter: 'spender/s2' });
  });

  it('erkennt die Seiten außerhalb der Bereiche', () => {
    expect(routeAus('#/anmelden')).toEqual({ seite: 'anmelden' });
    expect(routeAus('#/anmelden/gesendet')).toEqual({ seite: 'gesendet' });
    expect(routeAus('#/impressum')).toEqual({ seite: 'impressum' });
    expect(routeAus('#/datenschutz')).toEqual({ seite: 'datenschutz' });
  });

  it('meldet unbekannte Adressen', () => {
    expect(routeAus('#/gibtsnicht')).toEqual({ seite: 'unbekannt', pfad: 'gibtsnicht' });
    expect(routeAus('#/toString')).toEqual({ seite: 'unbekannt', pfad: 'toString' });
  });
});

describe('adresse', () => {
  it('bildet Hash-Adressen, die Übersicht ist #/', () => {
    expect(adresse('uebersicht')).toBe('#/');
    expect(adresse('mitglieder')).toBe('#/mitglieder');
    expect(adresse('anmelden/gesendet')).toBe('#/anmelden/gesendet');
  });

  it('passt zu routeAus', () => {
    for (const ziel of ['uebersicht', 'kasse', 'anmelden', 'impressum']) {
      const r = routeAus(adresse(ziel));
      expect(r.seite === 'bereich' ? r.id : r.seite).toBe(ziel);
    }
  });

  it('öffentliche Seiten „Mitglied werden“ (M6b)', () => {
    expect(routeAus('#/beitreten')).toEqual({ seite: 'beitreten' });
    expect(routeAus('#/beitreten/gesendet')).toEqual({ seite: 'beitreten-gesendet' });
    expect(routeAus('#/beitreten/datenschutz/')).toEqual({ seite: 'beitreten-datenschutz' });
  });
});
