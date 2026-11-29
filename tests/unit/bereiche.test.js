import { describe, expect, it } from 'vitest';
import { BEREICHE, bereich, gruppen, mobileBereiche, START } from '../../js/bereiche.js';

describe('Bereiche', () => {
  it('haben eindeutige IDs, die als Adresse taugen', () => {
    const ids = BEREICHE.map(b => b.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z]+$/);
  });

  it('nennen für jeden noch fehlenden Bereich einen Roadmap-Schritt', () => {
    for (const b of BEREICHE.filter(x => x.schritt)) expect(b.schritt).toMatch(/^[A-Z]\d+[a-z]?$/);
  });

  it('finden einen Bereich über die ID', () => {
    expect(bereich('kasse')?.titel).toBe('Kasse');
    expect(bereich('gibtsnicht')).toBeUndefined();
    expect(bereich(START)?.titel).toBe('Übersicht');
  });

  it('gruppieren die Navigation wie im Mockup: ohne Gruppe, Verein, Finanzen, Gremien, unten', () => {
    const g = gruppen();
    expect(g.map(x => x.gruppe)).toEqual(['', 'Verein', 'Finanzen', 'Gremien', 'unten']);
    expect(g[1].bereiche.map(b => b.id)).toEqual(['mitglieder', 'beitraege']);
    expect(g[4].bereiche.map(b => b.id)).toEqual(['satzung', 'einstellungen']);
  });

  it('zeigen mobil unten vier Bereiche, die übrigen unter „Mehr“', () => {
    expect(mobileBereiche(true).map(b => b.id)).toEqual(['uebersicht', 'mitglieder', 'kasse', 'gremien']);
    expect(mobileBereiche(false).map(b => b.id)).toEqual(['beitraege', 'spenden', 'foerderung', 'satzung', 'einstellungen']);
  });
});
