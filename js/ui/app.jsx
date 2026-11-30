/*
 * Wurzel der Oberfläche: wählt nach der Route die Seite (Anmeldung ohne Rahmen, sonst im App-Rahmen).
 */
import { useEffect } from 'preact/hooks';
import { bereich, START } from '../bereiche.js';
import { Texte } from '../texte.js';
import { ziel } from '../zugang.js';
import { Anmelden, Gesendet, Rueckkehr } from './anmeldung.jsx';
import { gehe, route, zugang } from './core.js';
import { Rahmen } from './rahmen.jsx';
import { Platzhalter, Rechtliches, Satzung, Uebersicht, Unbekannt } from './seiten.jsx';

/**
 * Titel des Browser-Tabs zur Route.
 * @param {import('../route.js').Route} r
 * @returns {string}
 */
function tabTitel(r) {
  const seite = r.seite === 'bereich' ? (r.id === START ? '' : bereich(r.id)?.titel)
    : r.seite === 'anmelden' || r.seite === 'gesendet' || r.seite === 'rueckkehr' ? Texte.anmelden
    : r.seite === 'impressum' ? Texte.impressum
    : r.seite === 'datenschutz' ? Texte.datenschutz
    : Texte.unbekannt.titel;
  return seite ? `${seite} – ${Texte.titel}` : Texte.titel;
}

export function App() {
  const r = route.value;
  const z = ziel(r, zugang.value);
  const umleiten = z.zeigen ? null : z.umleiten;
  useEffect(() => { document.title = tabTitel(r); }, [r]);
  useEffect(() => { if (umleiten) gehe(umleiten); }, [umleiten]);

  if (!z.zeigen) return <p class="einen-moment" role="status">{Texte.einenMoment}</p>;
  if (r.seite === 'anmelden') return <Anmelden linkFehler={'linkFehler' in r ? r.linkFehler : undefined} />;
  if (r.seite === 'gesendet') return <Gesendet />;
  if (r.seite === 'rueckkehr') return <Rueckkehr />;
  if (r.seite === 'impressum') return <Rahmen aktiv=""><Rechtliches titel={Texte.impressum} /></Rahmen>;
  if (r.seite === 'datenschutz') return <Rahmen aktiv=""><Rechtliches titel={Texte.datenschutz} /></Rahmen>;
  if (r.seite === 'unbekannt') return <Rahmen aktiv=""><Unbekannt pfad={r.pfad} /></Rahmen>;
  return (
    <Rahmen aktiv={r.id}>
      {r.id === START ? <Uebersicht /> : r.id === 'satzung' ? <Satzung /> : <Platzhalter id={r.id} />}
    </Rahmen>
  );
}
