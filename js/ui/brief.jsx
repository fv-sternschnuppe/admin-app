/*
 * Brief DIN A4 mit Briefkopf und Fußzeile (Mockups M3 S6, M4 S4), Druck über den Browser. Neutrale Anrede, keine
 * Anrede gespeichert. Für Aufnahme- und Kündigungsbestätigung.
 */
import { Texte } from '../texte.js';
import { datumIso, datumKurz } from '../zeit.js';
import { vereinStatus } from './core.js';
import { Icon } from './icons.jsx';

const B = Texte.brief;

/**
 * @param {{ titel: string, zurueck: { href: string, text: string },
 *   an: { name: string, ansprechperson: string | null, strasse: string | null, plz: string | null, ort: string | null },
 *   absaetze: string[], zusatz?: string }} props zusatz: zweites Unterschriftsfeld (z. B. „Ausgehändigt am …“)
 */
export function Brief({ titel, zurueck, an, absaetze, zusatz }) {
  const v = vereinStatus.value.zustand === 'verbunden' ? vereinStatus.value.verein : null;
  const vereinName = v?.name ?? Texte.verein;
  const anschrift = v ? [v.strasse, `${v.plz} ${v.ort}`] : Texte.rechtliches.anschriftErsatz;
  const vertretung = v?.vertretenDurch ?? Texte.rechtliches.impressum.vertretungAllgemein;
  return (
    <>
      <div class="nicht-drucken knoepfe-leiste">
        <a class="knopf sekundaer" href={zurueck.href}>{zurueck.text}</a>
        <button type="button" class="knopf primaer" onClick={() => window.print()}><Icon name="drucken" />{B.drucken}</button>
        <span class="leise klein-text">{B.hinweis}</span>
      </div>
      <article class="brief" aria-label={titel}>
        <header class="briefkopf">
          <span class="brief-logo"><b>{vereinName}</b><small>{B.unterzeile}</small></span>
          <span class="brief-anschrift">{anschrift[0]}<br />{anschrift[1]}<br />{Texte.rechtliches.vereinsEmail}</span>
        </header>
        <p class="absender">{vereinName} · {anschrift[0]} · {anschrift[1]}</p>
        <p class="empfaenger">{an.name}{an.ansprechperson && <><br />{an.ansprechperson}</>}<br />{an.strasse}<br />{an.plz} {an.ort}</p>
        <p class="brief-datum">{B.ortDatum(v?.ort ?? Texte.rechtliches.ortErsatz, datumKurz(datumIso(new Date())))}</p>
        <h1>{titel}</h1>
        <p>{B.anrede(an.ansprechperson ?? an.name)}</p>
        {absaetze.map((t, i) => <p key={i}>{t}</p>)}
        <div class="unterschriften"><span>{B.unterschrift(vertretung)}</span>{zusatz && <span>{zusatz}</span>}</div>
        <footer class="brief-fuss">
          <span><b>{B.vorstand}</b><br />{vertretung}</span>
          <span><b>{B.kontakt}</b><br />{Texte.rechtliches.vereinsEmail}</span>
          <span><b>{B.verein}</b><br />{v?.registereintrag ?? B.register}</span>
        </footer>
      </article>
    </>
  );
}
