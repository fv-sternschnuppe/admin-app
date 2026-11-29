/*
 * Startseite (Schritt G1): Name des Vereins, Hinweis auf den Aufbau, Version.
 * App-Rahmen und Navigation folgen mit G2 nach Mockup.
 */
import { Texte } from '../texte.js';
import { buildInfo, versionText } from '../version.js';

export function App() {
  return (
    <main class="start">
      <h1>{Texte.verein}</h1>
      <p class="untertitel">{Texte.app}</p>
      <p>{Texte.willkommen}</p>
      <p>{Texte.stand} <a href={Texte.roadmapUrl}>{Texte.roadmap}</a></p>
      <footer>
        <small data-testid="version">{Texte.version} {versionText(buildInfo())}</small>
      </footer>
    </main>
  );
}
