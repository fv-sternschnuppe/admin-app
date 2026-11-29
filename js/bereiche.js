/*
 * Bereiche der App (Navigation, Seitentitel, Platzhalter bis zum jeweiligen Roadmap-Schritt).
 * Ohne DOM, getestet.
 */

/**
 * @typedef {object} Bereich
 * @property {string} id         Teil der Adresse (#/<id>)
 * @property {string} titel      Name in Navigation und Seitentitel
 * @property {string} [kurz]     kürzerer Name für die mobile Navigation
 * @property {string} gruppe     Gruppe in der Navigation ('' = ohne Gruppe, 'unten' = am Ende)
 * @property {string} icon       Symbol (js/ui/icons.jsx)
 * @property {string} schritt    Roadmap-Schritt, mit dem der Bereich entsteht ('' = vorhanden)
 * @property {boolean} mobil     in der mobilen Navigation unten (sonst unter „Mehr“)
 */

/** @type {readonly Bereich[]} */
export const BEREICHE = Object.freeze([
  { id: 'uebersicht', titel: 'Übersicht', gruppe: '', icon: 'start', schritt: '', mobil: true },
  { id: 'mitglieder', titel: 'Mitglieder', gruppe: 'Verein', icon: 'mitglieder', schritt: 'M2', mobil: true },
  { id: 'beitraege', titel: 'Beiträge', gruppe: 'Verein', icon: 'beitraege', schritt: 'B2', mobil: false },
  { id: 'kasse', titel: 'Kasse', gruppe: 'Finanzen', icon: 'kasse', schritt: 'K1', mobil: true },
  { id: 'spenden', titel: 'Spenden', gruppe: 'Finanzen', icon: 'spenden', schritt: 'S1', mobil: false },
  { id: 'foerderung', titel: 'Förderung', gruppe: 'Finanzen', icon: 'foerderung', schritt: 'F1', mobil: false },
  { id: 'gremien', titel: 'Vorstand & MV', kurz: 'Gremien', gruppe: 'Gremien', icon: 'gremien', schritt: 'V2', mobil: true },
  { id: 'satzung', titel: 'Satzung', gruppe: 'unten', icon: 'satzung', schritt: '', mobil: false },
  { id: 'einstellungen', titel: 'Einstellungen', gruppe: 'unten', icon: 'einstellungen', schritt: 'G5', mobil: false },
]);

/** Startbereich */
export const START = 'uebersicht';

/**
 * Bereich zu einer ID.
 * @param {string} id
 * @returns {Bereich | undefined}
 */
export function bereich(id) {
  return BEREICHE.find(b => b.id === id);
}

/**
 * Bereiche für die Navigation am Rand, nach Gruppen in fester Reihenfolge ('' zuerst, 'unten' zuletzt).
 * @returns {{ gruppe: string, bereiche: Bereich[] }[]}
 */
export function gruppen() {
  /** @type {{ gruppe: string, bereiche: Bereich[] }[]} */
  const liste = [];
  for (const b of BEREICHE) {
    let g = liste.find(x => x.gruppe === b.gruppe);
    if (!g) liste.push(g = { gruppe: b.gruppe, bereiche: [] });
    g.bereiche.push(b);
  }
  return liste;
}

/**
 * Bereiche der mobilen Navigation unten bzw. im Blatt „Mehr“.
 * @param {boolean} mobil true = unten, false = „Mehr“
 * @returns {Bereich[]}
 */
export function mobileBereiche(mobil) {
  return BEREICHE.filter(b => b.mobil === mobil);
}
