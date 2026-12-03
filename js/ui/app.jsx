/*
 * Wurzel der Oberfläche: wählt nach der Route die Seite (Anmeldung ohne Rahmen, sonst im App-Rahmen).
 */
import { useEffect } from 'preact/hooks';
import { bereich, START } from '../bereiche.js';
import { Texte } from '../texte.js';
import { ziel } from '../zugang.js';
import { Anmelden, Gesendet, Link, RechtlichesOffen } from './anmeldung.jsx';
import { Beitreten, BeitretenDatenschutz, BeitretenGesendet } from './beitreten.jsx';
import { verwaltet } from '../daten/rolle.js';
import { gehe, rolle, route, zugang } from './core.js';
import { Einstellungen } from './einstellungen.jsx';
import { Mitglieder } from './mitglieder.jsx';
import { Beitraege } from './beitraege.jsx';
import { Kasse } from './kasse.jsx';
import { Spenden } from './spenden.jsx';
import { Foerderung } from './foerderung.jsx';
import { Rahmen } from './rahmen.jsx';
import { Platzhalter, Rechtliches, Satzung, Uebersicht, Unbekannt } from './seiten.jsx';

/**
 * Titel des Browser-Tabs zur Route.
 * @param {import('../route.js').Route} r
 * @returns {string}
 */
function tabTitel(r) {
  const seite = r.seite === 'bereich' ? (r.id === START ? '' : bereich(r.id)?.titel)
    : r.seite === 'anmelden' || r.seite === 'gesendet' || r.seite === 'link' ? Texte.anmelden
    : r.seite === 'impressum' ? Texte.impressum
    : r.seite === 'datenschutz' ? Texte.datenschutz
    : r.seite === 'beitreten' || r.seite === 'beitreten-gesendet' ? Texte.beitreten.titel
    : r.seite === 'beitreten-datenschutz' ? Texte.beitreten.datenschutzTitel
    : Texte.unbekannt.titel;
  return seite ? `${seite} – ${Texte.titel}` : Texte.titel;
}

export function App() {
  const r = route.value;
  const ro = rolle.value;
  const verwaltung = zugang.value !== 'angemeldet' ? 'ja' : ro === null ? 'laedt' : verwaltet(ro) ? 'ja' : 'nein';
  const z = ziel(r, zugang.value, verwaltung);
  const umleiten = z.zeigen ? null : z.umleiten;
  useEffect(() => { document.title = tabTitel(r); }, [r]);
  useEffect(() => { if (umleiten) gehe(umleiten); }, [umleiten]);

  if (!z.zeigen) return <p class="einen-moment" role="status">{Texte.einenMoment}</p>;
  if (r.seite === 'anmelden') return <Anmelden />;
  if (r.seite === 'gesendet') return <Gesendet />;
  if (r.seite === 'link') return <Link tokenHash={r.tokenHash} art={r.art} />;
  // „Mitglied werden“: öffentlich, immer ohne App-Rahmen (auch für Angemeldete)
  if (r.seite === 'beitreten') return <Beitreten />;
  if (r.seite === 'beitreten-gesendet') return <BeitretenGesendet />;
  if (r.seite === 'beitreten-datenschutz') return <BeitretenDatenschutz />;
  if (r.seite === 'impressum' || r.seite === 'datenschutz') {
    const titel = r.seite === 'impressum' ? Texte.impressum : Texte.datenschutz;
    // Ohne Anmeldung ohne App-Rahmen (sonst sähe es aus, als wäre man angemeldet)
    if (zugang.value === 'laedt') return <p class="einen-moment" role="status">{Texte.einenMoment}</p>;
    if (zugang.value === 'abgemeldet') return <RechtlichesOffen titel={titel} seite={r.seite} />;
    return <Rahmen aktiv=""><Rechtliches titel={titel} seite={r.seite} /></Rahmen>;
  }
  if (r.seite === 'unbekannt') return <Rahmen aktiv=""><Unbekannt pfad={r.pfad} /></Rahmen>;
  return (
    <Rahmen aktiv={r.id}>
      {r.id === START ? <Uebersicht /> : r.id === 'satzung' ? <Satzung /> : r.id === 'einstellungen' ? <Einstellungen unter={r.unter} />
        : r.id === 'mitglieder' ? <Mitglieder unter={r.unter} /> : r.id === 'beitraege' ? <Beitraege unter={r.unter} />
        : r.id === 'kasse' ? <Kasse unter={r.unter} /> : r.id === 'spenden' ? <Spenden unter={r.unter} />
        : r.id === 'foerderung' ? <Foerderung unter={r.unter} /> : <Platzhalter id={r.id} />}
    </Rahmen>
  );
}
