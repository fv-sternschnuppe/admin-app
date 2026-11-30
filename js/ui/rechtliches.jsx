/*
 * Impressum und Datenschutzerklärung (G7). Anschrift und Vertretung aus der Tabelle verein (öffentlich lesbar);
 * ist die Datenbank nicht erreichbar, steht die Anschrift aus Satzung § 1 da. Texte in js/texte.js.
 */
import { Texte } from '../texte.js';
import { vereinStatus } from './core.js';

const T = Texte.rechtliches;

/** Angaben zum Verein aus der Datenbank, sonst Name und Anschrift aus der Satzung */
function vereinsangaben() {
  const s = vereinStatus.value;
  if (s.zustand === 'verbunden') {
    const v = s.verein;
    return { name: v.name, anschrift: [v.strasse, `${v.plz} ${v.ort}`], vertretenDurch: v.vertretenDurch, register: v.registereintrag };
  }
  return { name: Texte.verein, anschrift: T.anschriftErsatz, vertretenDurch: null, register: null };
}

/** @param {{ name: string, anschrift: string[] }} props */
function Anschrift({ name, anschrift }) {
  return <p>{name}<br />{anschrift[0]}<br />{anschrift[1]}</p>;
}

const Email = () => <a href={`mailto:${T.vereinsEmail}`}>{T.vereinsEmail}</a>;

/** Inhalt des Impressums (ohne Seitentitel) */
export function Impressum() {
  const v = vereinsangaben();
  return (
    <div class="rechtstext">
      <h2>{T.impressum.angaben}</h2>
      <Anschrift name={v.name} anschrift={v.anschrift} />
      <h2>{T.impressum.vertretenDurch}</h2>
      <p>{v.vertretenDurch ?? T.impressum.vertretungAllgemein}</p>
      <h2>{T.impressum.kontakt}</h2>
      <p>E-Mail: <Email /></p>
      {v.register && <>
        <h2>{T.impressum.register}</h2>
        <p>{v.register}</p>
      </>}
      <h2>{T.impressum.hinweisTitel}</h2>
      <p>{T.impressum.hinweis} <a href={T.quelltextUrl}>{T.impressum.quelltext}</a></p>
    </div>
  );
}

/** Inhalt der Datenschutzerklärung (ohne Seitentitel) */
export function Datenschutz() {
  const v = vereinsangaben();
  const D = T.datenschutz;
  return (
    <div class="rechtstext">
      <p class="leise">{D.stand}</p>
      <p>{D.einleitung}</p>
      <h2>{D.verantwortlich}</h2>
      <Anschrift name={v.name} anschrift={v.anschrift} />
      <p>{T.impressum.vertretenDurch}: {v.vertretenDurch ?? T.impressum.vertretungAllgemein}<br />E-Mail: <Email /></p>
      <p>{D.keinDsb}</p>
      {D.abschnitte.map(a => (
        <section key={a.titel}>
          <h2>{a.titel}</h2>
          {a.absaetze.map((t, i) => <p key={i}>{t}</p>)}
        </section>
      ))}
    </div>
  );
}
