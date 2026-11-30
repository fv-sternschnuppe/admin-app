# Mockups

Statische Entwürfe (HTML mit den Design-Tokens, hell und dunkel, Desktop und mobil) **vor** jeder Oberfläche –
siehe [AGENTS.md, „Oberfläche“](../../AGENTS.md#oberfläche-ui) und die mit 🎨 markierten Schritte der
[Roadmap](../ROADMAP.md). Je Mockup: `<schritt>-<name>.html` und Screenshots `<schritt>-<ansicht>-hell.png` /
`-dunkel.png`. Nur fiktive [Beispieldaten](../../AGENTS.md#beispieldaten).

Screenshots neu erzeugen: `node scripts/mockup-screenshots.js docs/mockups/<datei>.html`
(jede `<section class="screen">` hell und dunkel, Druckvorlagen `.a4` nur hell, Faktor 1,5).

| Schritt | Mockup | Status |
|---|---|---|
| G2 | [App-Rahmen, Navigation, Startseite, Anmeldung, Druck](g2-app-rahmen.html) | freigegeben, umgesetzt (G2) |

---

## G2 – App-Rahmen, Navigation, Startseite, Anmeldung, Druck

Quelle: [`g2-app-rahmen.html`](g2-app-rahmen.html) (im Browser öffnen), Tokens: [`g2-tokens.css`](g2-tokens.css).

| # | Ansicht | Hell | Dunkel |
|---|---|---|---|
| S1 | **Anmeldung** (Desktop): Anmeldelink per E-Mail, Hinweis „nur eingeladene Vorstandsmitglieder“, Impressum/Datenschutz, Passwort als Alternative | ![](g2-s1-anmeldung-hell.png) | ![](g2-s1-anmeldung-dunkel.png) |
| S2 | **Link gesendet** (mobil): gleiche Meldung für jede Adresse, Link gilt 1 h und einmal, erneut senden nach 60 s | ![](g2-s2-link-gesendet-hell.png) | ![](g2-s2-link-gesendet-dunkel.png) |
| S3 | **Startseite** (Desktop, Kassenwart): Kopfzeile mit Person und Amt, Navigation links nach Gruppen (Verein, Finanzen, Gremien), „Jetzt wichtig“ mit Fristen und Satzungsverweis, „Auf einen Blick“ als Kacheln | ![](g2-s3-start-hell.png) | ![](g2-s3-start-dunkel.png) |
| S4 | **Startseite mobil**: Navigation unten (Übersicht, Mitglieder, Kasse, Gremien, Mehr), Kacheln zweispaltig | ![](g2-s4-start-mobil-hell.png) | ![](g2-s4-start-mobil-dunkel.png) |
| S5 | **„Mehr“ mobil**: Blatt mit den übrigen Bereichen, Abmelden, Impressum, Version | ![](g2-s5-mehr-mobil-hell.png) | ![](g2-s5-mehr-mobil-dunkel.png) |
| S6 | **Bereich noch nicht umgesetzt**: Platzhalter mit Roadmap-Schritt (so sehen alle Bereiche nach G2 aus) | ![](g2-s6-bereich-leer-hell.png) | ![](g2-s6-bereich-leer-dunkel.png) |
| S7 | **Druckvorlage** (DIN A4, Beispiel Aufnahmebestätigung aus M3): Briefkopf, Anschriftfeld, Unterschriften, Fußzeile mit Vorstand, Bank, Verein | ![](g2-s7-druck-hell.png) | – |

### Was G2 davon umsetzt

- Design-Tokens (`g2-tokens.css` → `css/tokens.css`), Logo, Kopfzeile, Navigation Desktop/mobil inkl. „Mehr“, Hash-Routing
  für alle Bereiche, Platzhalter S6 je Bereich, Druck-CSS (A4-Ränder, Rahmen ausgeblendet). Der Briefkopf aus S7
  kommt mit dem ersten Schritt, der einen Brief druckt (M3).
- Die Startseite zeigt in G2 nur Begrüßung und Datum; **„Jetzt wichtig“ und die Kacheln kommen mit den jeweiligen
  Schritten** (im Mockup als „Beispielinhalt“ markiert).
- Die Anmeldeseiten S1/S2 werden in G2 als Oberfläche gebaut, die Anmeldung selbst funktioniert erst mit G4 (bis dahin
  mit Vorschau-Hinweis). „Mit Passwort anmelden“ entfällt vorerst (Backlog, ADR 0004 Nachtrag); Name und Amt in der
  Kopfzeile: in G4 die E-Mail-Adresse, Name und Amt ab G5.
- Person und Amt in der Kopfzeile sind bis G4/G5 ein Platzhalter.

### Entscheidungen zur Freigabe

1. **Farben „Sternschnuppe“:** Nachtblau als Grundfarbe, Sternengelb als Akzent (Logo, aktive Navigation, Fortschritt).
   Kontraste nach WCAG 2.1 AA geprüft: Text 15,7 : 1 (hell) bzw. 14,9 : 1 (dunkel), leiser Text 5,9 bzw. 8,7,
   Zustandsfarben ≥ 6,3 : 1. Zustände immer mit Symbol und Wort, nie nur Farbe.
2. **Logo:** vorläufige Bildmarke (Stern mit Schweif auf Nachtblau) – kann später durch ein echtes Vereinslogo ersetzt werden.
3. **Schrift:** Systemschriften, keine Webfonts (Datenschutz, keine externen Ressourcen).
4. **Anrede:** Die Oberfläche **duzt** (Vorstand untereinander), Briefe an Mitglieder **siezen**.
5. **Navigation:** Desktop links mit Gruppen nach Satzungsbereichen; mobil unten die vier häufigsten Bereiche + „Mehr“.
   Zahlen an Bereichen nur für offene Aufgaben (z. B. Aufnahmeanträge).
6. **Hinweise mit Satzungsverweis** (z. B. „§ 8 Abs. 1–2“) auf der Startseite, damit Fristen nachvollziehbar sind.
7. **Anmeldung ohne Hinweis, ob eine Adresse eingeladen ist** (S2: gleiche Meldung für alle) – verhindert das Ausprobieren
   von Adressen.
8. **Druck über den Browser** („Drucken → Als PDF speichern“) mit eigenem Druck-CSS; DIN-5008-naher Briefaufbau.
