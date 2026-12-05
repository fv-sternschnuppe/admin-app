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
| G5c | [Vorstand & Konten, Einladen](g5c-einladen.html) | freigegeben, umgesetzt (G5c) |
| M2 | [Mitgliederliste & Detail](m2-mitglieder.html) | freigegeben, umgesetzt (M2a/M2b) |
| M3 | [Aufnahme](m3-aufnahme.html) | freigegeben, umgesetzt (M3a/M3b) |
| M4 | [Austritt & Ende](m4-austritt.html) | umgesetzt (M4a/M4b) |
| M6 | [Online-Beitrittserklärung](m6-beitreten.html) | freigegeben, umgesetzt (M6a/M6b) |
| B2 | [Beiträge & Beitragslauf](b2-beitraege.html) | freigegeben, umgesetzt (B2a/B2b) |
| B2c | [Beitrag im Aufnahmeantrag](b2c-beitrag-antrag.html) | freigegeben, umgesetzt (B2c) |
| B3 | [Zahlungen erfassen](b3-zahlungen.html) | freigegeben, umgesetzt (B3a/B3b) |
| B4 | [Mahnung](b4-mahnung.html) | umgesetzt (B4a/B4b) |
| B5 | [SEPA-Lastschrift](b5-lastschrift.html) | freigegeben, umgesetzt (B5a–B5d) |
| K1 | [Konten & Buchungen](k1-kasse.html) | freigegeben, umgesetzt (K1a–K1c) |
| F1 | [Förderwünsche](f1-foerderwuensche.html) | freigegeben (ADR 0026) |
| F2 | [Projekte und Mittelverwendung](f2-projekte.html) | freigegeben (ADR 0027) |

| V2 | [Vorstandssitzungen](v2-vorstandssitzungen.html) | Entwurf |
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

---

## G5c – Vorstand & Konten, Einladen in der App

Quelle: [`g5c-einladen.html`](g5c-einladen.html) (Rahmen und Farben aus G2, Tokens aus `css/tokens.css`).

| # | Ansicht | Hell | Dunkel |
|---|---|---|---|
| S1 | **Vorstand & Konten** (Vorsitz): die vier Ämter mit Person, Amtsbeginn, Konto-Status (aktiv / eingeladen am … / kein Konto) und „Einladen“ bzw. „Erneut einladen“ | ![](g5c-s1-konten-hell.png) | ![](g5c-s1-konten-dunkel.png) |
| S2 | **Einladung senden**: Bestätigung mit Person, Amt, E-Mail und Vorschau der Mail | ![](g5c-s2-dialog-hell.png) | ![](g5c-s2-dialog-dunkel.png) |
| S3 | **Gesendet**: Meldung, Status „Eingeladen am …“ | ![](g5c-s3-gesendet-hell.png) | ![](g5c-s3-gesendet-dunkel.png) |
| S4 | **Fehler**: z. B. zu viele Einladungen in kurzer Zeit | ![](g5c-s4-fehler-hell.png) | ![](g5c-s4-fehler-dunkel.png) |
| S5 | **Ansicht Kassenwart/Schriftwart**: Vorstand ohne Konto-Spalte, Hinweis, wer einladen kann | ![](g5c-s5-kassenwart-hell.png) | ![](g5c-s5-kassenwart-dunkel.png) |
| S6 | **Mobil**: Karten je Amt | ![](g5c-s6-mobil-hell.png) | ![](g5c-s6-mobil-dunkel.png) |

### Entscheidungen zur Freigabe

1. **Ort:** Einstellungen → Reiter „Vorstand & Konten“ (der Reiter „Verein“ ist Platzhalter für spätere Schritte).
2. **Nur Vorstandsmitglieder bekommen ein Konto** (Frage F1). Die Liste zeigt die vier Ämter mit der aktuellen
   Besetzung; Mitglieder ohne Amt erscheinen nicht (Konten für Mitglieder erst mit D4).
3. **Einladen dürfen Vorsitz, stellv. Vorsitz und Administrator** – dieselben, die nach G5a sehen dürfen, wer ein
   Konto hat. Kassenwart und Schriftwart sehen die Besetzung ohne Konto-Spalte (S5).
4. **Konto-Status** mit Symbol und Text: „Konto aktiv“ (Einladung angenommen), „Eingeladen am …“ (noch nicht
   angenommen, „Erneut einladen“ möglich – der Link gilt eine Stunde), „Kein Konto“ („Einladen“).
5. **Einladen nur mit hinterlegter E-Mail** und nur für Personen ohne bestehendes Konto (Schutz davor, über eine
   geänderte Adresse ein fremdes Postfach an das Konto eines Amtsträgers zu bringen). E-Mail ändern geht erst über den
   Bereich Mitglieder (M2); bis dahin der Administrator.
6. **Bestätigung vor dem Senden** (S2) mit Vorschau der Mail; danach Meldung (S3).
7. **Grenze gegen Missbrauch:** höchstens wenige Einladungen pro Stunde je Person (S4); jede Einladung wird mit
   Datum und einladender Person gespeichert (Nachweis, Anzeige „Eingeladen am …“).

**Technik (folgt mit der Umsetzung, eigene ADR):** Edge Function `einladen` prüft Amt bzw. Administrator der
aufrufenden Person, legt das Konto mit der deutschen Einladungsvorlage an und verknüpft es mit dem Mitglied
(`profile`); Protokoll in einer Tabelle `einladungen`.

---

## M2 – Mitgliederliste & Detail

Quelle: [`m2-mitglieder.html`](m2-mitglieder.html) (Rahmen und Farben aus G2). Alle Namen, Anschriften und Nummern fiktiv.

| # | Ansicht | Hell | Dunkel |
|---|---|---|---|
| S1 | **Liste** (Kassenwart): Suche, Filter Status (aktuell/ehemalig/alle) und stimmberechtigt, Zusammenfassung, Tabelle mit Art, Kontakt, Mitglied seit, Status, Stimmrecht, Amt | ![](m2-s1-liste-hell.png) | ![](m2-s1-liste-dunkel.png) |
| S2 | **Suche und Filter**: Treffer über alle Mitglieder, ehemaliges Mitglied grau, „Filter zurücksetzen“ | ![](m2-s2-suche-hell.png) | ![](m2-s2-suche-dunkel.png) |
| S3 | **Detail** mit Kontakt, Mitgliedschaft (Stimmrecht mit Begründung, Amt), Platzhalter Beiträge und **Verlauf** aus dem Änderungsprotokoll (G6) | ![](m2-s3-detail-hell.png) | ![](m2-s3-detail-dunkel.png) |
| S4 | **Anlegen** (natürliche Person): Pflichtfelder mit *, Prüfungen am Feld und als Zusammenfassung oben | ![](m2-s4-anlegen-hell.png) | ![](m2-s4-anlegen-dunkel.png) |
| S5 | **Bearbeiten** (Organisation, als Kassenwart): Name der Organisation, Ansprechperson; „Mitglied seit“ gesperrt | ![](m2-s5-bearbeiten-hell.png) | ![](m2-s5-bearbeiten-dunkel.png) |
| S6 | **Liste mobil**: Karten, Filter, „Anlegen“ schwebend | ![](m2-s6-liste-mobil-hell.png) | ![](m2-s6-liste-mobil-dunkel.png) |
| S7 | **Detail mobil** mit kurzem Verlauf | ![](m2-s7-detail-mobil-hell.png) | ![](m2-s7-detail-mobil-dunkel.png) |

### Entscheidungen zur Freigabe

1. **Wer:** Liste, Detail, Anlegen und Bearbeiten für alle Vorstandsmitglieder und den Administrator (wie die Rechte
   aus G5a). Mitglieder ohne Amt sehen den Bereich nicht. **Ein- und Austritt** sowie die **E-Mail von Amtsträgern**
   ändern nur Vorsitz, stellv. Vorsitz und Administrator (gesperrtes Feld mit Hinweis, S5) – die Datenbank erzwingt das.
2. **Felder** (Konzept 2.1, Datensparsamkeit): Art; Vorname und Nachname bzw. Name der Organisation und
   Ansprechperson; Anschrift (Pflicht, für Briefe und Zuwendungsbestätigungen); E-Mail und Telefon optional;
   **volljährig ja/nein** statt Geburtsdatum (F2); „Mitglied seit“. Kein Geburtsdatum, keine Daten über Kinder.
3. **Stimmrecht** wird berechnet (`stimmberechtigt` aus M1): ohne Angabe zur Volljährigkeit „nein · Alter offen“;
   Organisationen stimmberechtigt (F11).
4. **Status in M2:** „aktiv“ bzw. „ausgetreten am …“ aus Ein- und Austrittsdatum. Aufnahme mit Antrag (M3) und
   Kündigung, Tod, Ausschluss (M4) kommen mit diesen Schritten; bis dahin legt M2 **bestehende Mitglieder** direkt
   mit „Mitglied seit“ an (z. B. die Gründungsmitglieder).
5. **Verlauf** am Mitglied aus dem Änderungsprotokoll (G6): wer, wann, welches Feld, alt → neu. Kassenwart und
   Schriftwart sehen den Verlauf der Mitgliederdaten, nicht den der Konten.
6. **Prüfungen** am Feld und als Liste oben mit Sprungmarken (barrierearm): Pflichtfelder, PLZ fünf Ziffern,
   E-Mail-Format; dieselben Regeln prüft die Datenbank.
7. **Kein Löschen in der App** – Fehleingaben löscht der Administrator, das Löschkonzept folgt mit D2.
8. **Suche** über Name, E-Mail und Ort; Standard „aktuelle Mitglieder“, sortiert nach Name.

**Umsetzung (M2b):** Mobil steht der Filter „stimmberechtigt“ wie am Desktop als Umschalter (egal/ja/nein) statt als
einzelner Knopf – gleiche Funktion, einheitlich. Die Volljährigkeit bleibt „nicht angegeben“, bis jemand das Häkchen
setzt oder entfernt.

**Technik (folgt mit der Umsetzung):** neue Spalten in `mitglieder` (Anschrift, Telefon, Ansprechperson,
volljährig) mit Prüfungen und pgTAP-Tests, Lesen des Verlaufs aus `audit_log` (Policy aus G6), ADR-Nachtrag zu
ADR 0009 für die neuen Personendaten; Verarbeitungsverzeichnis anpassen.

---

## M3 – Aufnahme (Antrag → Annahme → Aufnahmebestätigung → aktiv)

Quelle: [`m3-aufnahme.html`](m3-aufnahme.html) (Rahmen und Farben aus G2, Briefvorlage aus G2 S7). Alle Namen fiktiv.

| # | Ansicht | Hell | Dunkel |
|---|---|---|---|
| S1 | **Aufnahmeanträge**: Reiter „Aufnahme“ unter Mitglieder, Zahl offener Anträge an „Mitglieder“, Ablauf nach § 4 Abs. 1–2, Stand und nächster Schritt je Antrag | ![](m3-s1-antraege-hell.png) | ![](m3-s1-antraege-dunkel.png) |
| S2 | **Antrag erfassen**: Eingang und Form (Papier, E-Mail; online ab M6), Angaben wie bei Mitgliedern, Datenschutzhinweise zur Kenntnis genommen | ![](m3-s2-erfassen-hell.png) | ![](m3-s2-erfassen-dunkel.png) |
| S3 | **Antrag mit offener Entscheidung**: Schritte 1–4, Annehmen / Ablehnen / zurückgezogen | ![](m3-s3-entscheiden-hell.png) | ![](m3-s3-entscheiden-dunkel.png) |
| S4 | **Annehmen** mit Datum des Vorstandsbeschlusses und Vermerk | ![](m3-s4-annehmen-hell.png) | ![](m3-s4-annehmen-dunkel.png) |
| S5 | **Ablehnen** ohne Begründung, Hinweis auf Löschung nach 6 Monaten | ![](m3-s5-ablehnen-hell.png) | ![](m3-s5-ablehnen-dunkel.png) |
| S6 | **Aufnahmebestätigung** (DIN A4, Druck über den Browser) | ![](m3-s6-bestaetigung-hell.png) | – |
| S7 | **Aushändigung eintragen** → „Mitglied seit“, Status aktiv | ![](m3-s7-aushaendigen-hell.png) | ![](m3-s7-aushaendigen-dunkel.png) |
| S8 | **Mobil**: Anträge als Karten mit nächstem Schritt | ![](m3-s8-mobil-hell.png) | ![](m3-s8-mobil-dunkel.png) |

### Entscheidungen zur Freigabe

1. **Ort:** Mitglieder → Reiter „Aufnahme“; die Zahl an „Mitglieder“ (Navigation) zeigt Anträge mit offenem Schritt
   (Entscheidung oder Aushändigung).
2. **Ablauf nach § 4 Abs. 1–2** in vier sichtbaren Schritten: Antrag eingegangen → Entscheidung des Vorstands
   (Annahme oder Ablehnung, mit Datum des Beschlusses) → Aufnahmebestätigung drucken und aushändigen → Mitglied.
   **Erst die Aushändigung** macht die Mitgliedschaft wirksam; ihr Datum wird „Mitglied seit“ (M1: `wirksamAb`).
3. **Wer:** Anträge erfassen und Entscheidungen eintragen kann jedes Vorstandsmitglied – es wird der **Beschluss
   des Vorstands** (Datum, optional Vermerk) festgehalten, nicht die Meinung einer Person. Wer was eingetragen hat,
   steht im Verlauf (G6). Die Sitzung mit Abstimmung kommt mit Phase 6 (V-Schritte).
4. **Ablehnung ohne Begründung** (§ 4 Abs. 2) – es gibt kein Feld dafür. Abgelehnte Anträge werden nach
   **6 Monaten** gelöscht (Konzept 3.3); bis D2 zeigt die Liste das Löschdatum.
5. **Zurückgezogen** (F12) für Anträge, die sich vor der Aushändigung erledigen.
6. **Aufnahmebestätigung:** Briefvorlage aus G2, **neutrale Anrede** („Guten Tag Vorname Name“) – wir speichern
   keine Anrede (Datensparsamkeit). Beitrag und Einzugsmonat kommen mit Phase 3 in den Brief. Unterschrift durch den
   Vorstand (§ 26 BGB, Namen aus dem Impressum).
7. **Datenschutz:** Beim Antrag wird vermerkt, dass die Datenschutzhinweise für Mitglieder ausgehändigt bzw. zur
   Kenntnis genommen wurden (Art. 13). Der Papierantrag selbst bleibt in den Vereinsunterlagen.

**Umsetzung (M3a/M3b):** Statt eines freien Vermerks beim Beschluss gibt es die Auswahl „Vorstandssitzung“ oder
„Umlauf“ (Datenschutz-Prüfung M3a: kein Freitext, damit keine Ablehnungsgründe notiert werden). „Antrag
zurückgezogen“ gibt es auch nach der Annahme, solange nicht ausgehändigt ist (F12). Die Aushändigung ist nicht in
der Zukunft möglich.

**Technik (folgt mit der Umsetzung):** Status der Mitgliedschaft in `mitglieder` (beantragt, aufgenommen, aktiv,
abgelehnt, zurückgezogen) mit Datumsfeldern (Eingang, Form, Beschluss, Aushändigung), `eingetreten_am` erst mit der
Aushändigung; Übergänge nach `uebergangErlaubt` (M1) per Trigger erzwungen; Druck-CSS mit Briefkopf; pgTAP-Tests.

---

## M4 – Austritt & Ende (Kündigung, Tod/Erlöschen, Ausschluss, Jahreswechsel)

Quelle: [`m4-austritt.html`](m4-austritt.html) (Rahmen und Farben aus G2, Briefvorlage wie M3). Alle Namen fiktiv.

| # | Ansicht | Hell | Dunkel |
|---|---|---|---|
| S1 | **Mitglied** (Vorsitz): Abschnitt „Mitgliedschaft beenden“ mit Kündigung, Tod, Ausschluss | ![](m4-s1-detail-hell.png) | ![](m4-s1-detail-dunkel.png) |
| S2 | **Kündigung erfassen**: Eingang und Form, berechnetes Ende „zum 31.12.“ (bis 3.12. eingegangen) | ![](m4-s2-kuendigung-hell.png) | ![](m4-s2-kuendigung-dunkel.png) |
| S3 | **Kündigung zu spät**: Eingang nach dem 3.12. → Ende zum 31.12. des Folgejahres | ![](m4-s3-kuendigung-spaet-hell.png) | ![](m4-s3-kuendigung-spaet-dunkel.png) |
| S4 | **Kündigungsbestätigung** (DIN A4) | ![](m4-s4-bestaetigung-hell.png) | – |
| S5 | **Gekündigt**: Mitglied mit allen Rechten bis zum Ende, Verlauf | ![](m4-s5-gekuendigt-hell.png) | ![](m4-s5-gekuendigt-dunkel.png) |
| S6 | **Ausschluss**: Beschlussdatum, Stimmen, Prüfung der Zweidrittelmehrheit | ![](m4-s6-ausschluss-hell.png) | ![](m4-s6-ausschluss-dunkel.png) |
| S7 | **Tod eines Amtsträgers**: Hinweis, dass das Amt endet | ![](m4-s7-tod-hell.png) | ![](m4-s7-tod-dunkel.png) |
| S8 | **Liste**: Hinweis zum Jahreswechsel, gekündigte und beendete Mitgliedschaften | ![](m4-s8-liste-hell.png) | ![](m4-s8-liste-dunkel.png) |
| S9 | **Mobil**: gekündigtes Mitglied | ![](m4-s9-mobil-hell.png) | ![](m4-s9-mobil-dunkel.png) |

### Entscheidungen zur Freigabe

1. **Wer:** Das Ende einer Mitgliedschaft tragen Vorsitz, stellv. Vorsitz und Administrator ein (wie Ein- und
   Austritt seit G5a); andere Vorstandsmitglieder sehen den Abschnitt nicht.
2. **Kündigung** (§ 4 Abs. 3, F13): Eingang und Form (Brief, E-Mail); die App rechnet das Ende aus – bis 3.12.
   eingegangen zum 31.12., sonst zum 31.12. des Folgejahres – und zeigt es vor dem Speichern. Bis zum Ende bleibt die
   Person Mitglied mit Stimmrecht (Status „gekündigt zum …“). Keine Rücknahme in der App (Kap. 9 Nr. 9).
3. **Kündigungsbestätigung** als Brief wie die Aufnahmebestätigung (neutrale Anrede, kein Erstatten von Beiträgen,
   § 4 Abs. 5).
4. **Ausschluss** (§ 4 Abs. 3–4, F14): Beschlussdatum, Sitzung/Umlauf und die Stimmen (ja, nein, Enthaltungen); die
   App prüft die **Zweidrittelmehrheit der gültigen Stimmen** (Enthaltungen zählen nicht, wie § 7 Abs. 5) und
   speichert nur bei erreichter Mehrheit. **Keine Gründe in der App** – die stehen im Protokoll. Ende am Tag des
   Beschlusses.
5. **Tod bzw. Erlöschen** (Organisationen) mit Datum; Ende an diesem Tag.
6. **Ämter enden mit der Mitgliedschaft** (§ 7 Abs. 1): Ist die Person Amtsträger, weist der Dialog darauf hin;
   die Datenbank beendet das Amt zum selben Tag (wie seit G5a beim Austritt) – auch die Rechte in der App enden.
7. **Jahreswechsel:** Gekündigte bleiben bis zum 31.12. aktuelle Mitglieder; ab dem 1.1. gelten sie als ausgetreten
   (die App leitet das aus dem Datum ab – kein nächtlicher Lauf nötig). Die Liste zeigt vorher einen Hinweis.

**Technik (folgt mit der Umsetzung):** Kündigung (Eingang, Form), Ausschluss (Stimmen) als Angaben an `mitglieder`;
der Trigger setzt `ausgetreten_am` aus dem Status und gibt die Endzustände frei (Vorsitz/Stellv./Admin);
Mehrheitsregel als reine Funktion in `js/regeln/`; pgTAP-Tests.

## M6 – Online-Beitrittserklärung

Quelle: [`m6-beitreten.html`](m6-beitreten.html) (Anmeldeseite aus G2, Aufnahme aus M3). Alle Namen fiktiv.

| # | Ansicht | Hell | Dunkel |
|---|---|---|---|
| S1 | **Öffentliches Formular** „Mitglied werden“ (`#/beitreten`, ohne Anmeldung) | ![](m6-s1-formular-hell.png) | ![](m6-s1-formular-dunkel.png) |
| S2 | **Mobil mit Prüfungen**: Fehlerliste, Feldfehler, fehlende Bestätigung | ![](m6-s2-fehler-mobil-hell.png) | ![](m6-s2-fehler-mobil-dunkel.png) |
| S3 | **Gesendet**: was als Nächstes passiert | ![](m6-s3-gesendet-hell.png) | ![](m6-s3-gesendet-dunkel.png) |
| S4 | **Begrenzung und Fehler**: zu viele Anträge, sonstiger Fehler ohne technische Details | ![](m6-s4-zu-viele-mobil-hell.png) | ![](m6-s4-zu-viele-mobil-dunkel.png) |
| S5 | **Anmeldeseite** mit Verweis „Mitglied werden“ | ![](m6-s5-anmelden-mobil-hell.png) | ![](m6-s5-anmelden-mobil-dunkel.png) |
| S6 | **Vorstand**: Online-Antrag in der Aufnahme (Form „Online“, Zahl am Reiter) | ![](m6-s6-aufnahme-hell.png) | ![](m6-s6-aufnahme-dunkel.png) |
| S7 | **Vorstand**: Online-Antrag prüfen, Hinweis „ungeprüft“ | ![](m6-s7-antrag-hell.png) | ![](m6-s7-antrag-dunkel.png) |
| S8 | **Spam verwerfen**: sofort löschen, nur unentschiedene Online-Anträge | ![](m6-s8-verwerfen-hell.png) | ![](m6-s8-verwerfen-dunkel.png) |

### Entscheidungen zur Freigabe

1. **Wo:** öffentliche Seite `#/beitreten` ohne Anmeldung, verlinkt von der Anmeldeseite und von der Vereinswebsite;
   Fuß mit Impressum, Datenschutz und Satzung.
2. **Wer online:** volljährige Personen und Organisationen. Minderjährige stellen den Antrag auf Papier mit
   Unterschrift der Eltern (keine Daten über Kinder über ein öffentliches Formular; § 4 Abs. 7, Konzept 3.5).
3. **Felder:** wie beim erfassten Antrag (M3) – Art, Name bzw. Organisation und Ansprechperson, Anschrift, E-Mail
   (online Pflicht), Telefon freiwillig, „volljährig“; dazu Pflicht-Häkchen „Satzung anerkannt“ und
   „Datenschutzhinweise zur Kenntnis genommen“. Kein Beitrag, keine Bankverbindung (folgen mit B2/B5).
4. **Missbrauchsschutz ohne externes Captcha** (keine externen Laufzeit-Ressourcen): verstecktes Feld,
   Mindest-Ausfüllzeit, Begrenzung je Absender und insgesamt in der Edge Function, Größen- und Formatprüfung.
   Ein Captcha-Dienst nur, falls das nicht reicht (dann neue ADR).
5. **Keine Bestätigungs-Mail an Antragstellende** (kein Double-Opt-in): die Seite „Gesendet“ genügt; der Vorstand
   prüft die Angaben spätestens mit der Aufnahmebestätigung.
6. **Benachrichtigung:** vorerst keine E-Mail; neue Anträge zeigt die Zahl an „Aufnahme“ (wie M3). Eine E-Mail an das
   Vereinspostfach ist für später vorgemerkt (Backlog).
7. **Spam verwerfen:** unentschiedene Online-Anträge kann jedes Vorstandsmitglied sofort löschen (im Änderungsprotokoll nur
   „gelöscht“); echte Anträge werden abgelehnt (Löschfrist 6 Monate).
8. **Technik** (Edge Function, Rechte) entscheidet eine eigene ADR vor der Umsetzung (M6a/M6b).

## B2 – Beiträge & monatlicher Beitragslauf

Quelle: [`b2-beitraege.html`](b2-beitraege.html) (Rahmen aus G2). Alle Namen fiktiv. Regeln aus B1 (F23–F26).

| # | Ansicht | Hell | Dunkel |
|---|---|---|---|
| S1 | **Beiträge**: Mindestbeitrag, Einzüge je Monat (Anzahl, Summe), Beiträge der Mitglieder mit Hinweisen | ![](b2-s1-uebersicht-hell.png) | ![](b2-s1-uebersicht-dunkel.png) |
| S2 | **Beitragslauf** für einen Monat: Vorschau mit Fälligkeit, Stundung, Kündigung (F23, F25), Summe, Sollstellung anlegen | ![](b2-s2-beitragslauf-hell.png) | ![](b2-s2-beitragslauf-dunkel.png) |
| S3 | **Mitglied**: Beitrag, Ermäßigung, Einzugsmonat, Beitragsjahr, nächste Fälligkeit | ![](b2-s3-mitglied-hell.png) | ![](b2-s3-mitglied-dunkel.png) |
| S4 | **Beitrag ändern**: Betrag (≥ Mindestbeitrag), Einzugsmonat mit Hinweis auf Stundung | ![](b2-s4-beitrag-hell.png) | ![](b2-s4-beitrag-dunkel.png) |
| S5 | **Ermäßigung oder Erlass** (§ 4 Abs. 9): Beschluss, Antrag, gemeinnützige Arbeit | ![](b2-s5-ermaessigung-hell.png) | ![](b2-s5-ermaessigung-dunkel.png) |
| S6 | **Mindestbeitrag** nach Beschluss der MV mit Zweidrittelmehrheit der anwesenden Personen (§ 5 Abs. 2) | ![](b2-s6-mindestbeitrag-hell.png) | ![](b2-s6-mindestbeitrag-dunkel.png) |
| S7 | **Mobil**: Beitragslauf | ![](b2-s7-mobil-hell.png) | ![](b2-s7-mobil-dunkel.png) |

### Entscheidungen zur Freigabe

1. **Bereich „Beiträge“:** Mindestbeitrag, Vorschau der Einzüge der nächsten zwölf Monate (Anzahl und Summe je Monat,
   hilft beim Verteilen der Buchungen) und Liste der Beiträge aller Mitglieder mit Hinweisen.
2. **Beitrag und Einzugsmonat** am Mitglied pflegt der Kassenwart (außerdem Vorsitz, stellv. Vorsitz, Administrator);
   Standard sind Mindestbeitrag und Beitrittsmonat. Ein verschobener Einzugsmonat gilt ab dem nächsten Beitragsjahr und
   ist eine Stundung (F23).
3. **Ermäßigung oder Erlass** (§ 4 Abs. 9) nur mit Datum des Vorstandsbeschlusses, Datum des Antrags und kurzer
   Angabe der gemeinnützigen Arbeit – je Beitragsjahr, auch unter dem Mindestbeitrag (F24). Keine Angaben zu
   Einkommen oder Gesundheit.
4. **Mindestbeitrag** nur mit Beschluss der Mitgliederversammlung (Datum, Ja-Stimmen, anwesende Personen,
   Zweidrittelmehrheit, § 5 Abs. 2) und Gültigkeitsdatum; eintragen dürfen Vorsitz, stellv. Vorsitz, Administrator.
   Maßgeblich ist der Mindestbeitrag zu Beginn des Beitragsjahres.
5. **Beitragslauf je Monat:** Vorschau aller Beiträge, die im Monat fällig bzw. eingezogen werden (auch nach einer
   Kündigung bis zu deren Ende, F25) → „Sollstellung anlegen“ legt die Sollbeträge fest (je Mitglied und Beitragsjahr
   einmal). Zahlungen (B3), Mahnung (B4), Lastschrift (B5) folgen.
6. **Umsetzung** in B2a (Datenbank, ADR) und B2b (Oberfläche).

---

## B2c – Beitrag im Aufnahmeantrag

Quelle: [`b2c-beitrag-antrag.html`](b2c-beitrag-antrag.html) (Formular aus M6, Aufnahme aus M3, Beitrag aus B2). Alle
Namen fiktiv. Schließt die Lücke aus M3 und M6 („Beitrag folgt mit B2“). Neues ist im Mockup gestrichelt umrandet.

| # | Ansicht | Hell | Dunkel |
|---|---|---|---|
| S1 | **Öffentliches Formular** „Mitglied werden“ mit Pflichtfeld Beitrag je Beitragsjahr (vorbelegt mit dem Mindestbeitrag) und Hinweisen | ![](b2c-s1-formular-hell.png) | ![](b2c-s1-formular-dunkel.png) |
| S2 | **Mobil**: Beitrag unter dem Mindestbeitrag | ![](b2c-s2-fehler-mobil-hell.png) | ![](b2c-s2-fehler-mobil-dunkel.png) |
| S3 | **Gesendet**: Beitrag in „So geht es weiter“ | ![](b2c-s3-gesendet-hell.png) | ![](b2c-s3-gesendet-dunkel.png) |
| S4 | **Papierantrag erfassen** mit Beitrag laut Antrag | ![](b2c-s4-erfassen-hell.png) | ![](b2c-s4-erfassen-dunkel.png) |
| S5 | **Antrag prüfen**: Beitrag laut Antrag, Einzugsmonat steht mit der Aushändigung fest | ![](b2c-s5-antrag-hell.png) | ![](b2c-s5-antrag-dunkel.png) |
| S6 | **Nach der Aushändigung**: Beitrag aus dem Antrag übernommen, Einzug im Beitrittsmonat | ![](b2c-s6-mitglied-hell.png) | ![](b2c-s6-mitglied-dunkel.png) |

### Entscheidungen zur Freigabe

1. **Beitrag ist Pflicht** im Antrag – online und beim Erfassen eines Papierantrags –, vorbelegt mit dem aktuellen
   Mindestbeitrag; weniger wird nicht angenommen (§ 5 Abs. 1–2). *(entschieden)*
2. **Einzugsmonat nicht wählbar:** Er ist der Beitrittsmonat, der erst mit der Aushändigung der Aufnahmebestätigung
   feststeht; verschieben (Stundung, F23) lässt er sich danach am Mitglied. *(entschieden)*
3. **Hinweise am Feld:** Mindestbeitrag, Beitragsjahr ab dem Aufnahmemonat, Fälligkeit im Voraus (§ 5 Abs. 3),
   Ermäßigung auf Antrag bei gemeinnütziger Arbeit (§ 4 Abs. 9).
4. Die angegebene Höhe gilt als **Erklärung des Mitglieds** zur Höhe (§ 5 Abs. 1) mit dem Antragsdatum.
5. Der Vorstand sieht den Beitrag im Antrag; mit der Aufnahme wird er **ohne weiteren Schritt übernommen** – „Beitrag
   fehlt“ entfällt für neue Mitglieder. Bei Ablehnung oder Spam verschwindet er mit dem Antrag.
6. Bankverbindung und Lastschrift bleiben bei B5.
7. **Umsetzung** als B2c nach einer ADR (Speicherort, Edge Function `beitreten`, `beitritt_anlegen`).

---

## B3 – Zahlungen erfassen

Quelle: [`b3-zahlungen.html`](b3-zahlungen.html) (Rahmen aus G2, Beiträge aus B2). Alle Namen fiktiv, Stichtag
15.03.2027. Neues gegenüber B2 ist gestrichelt umrandet.

| # | Ansicht | Hell | Dunkel |
|---|---|---|---|
| S1 | **Beiträge → Zahlungen**: offene Beiträge mit Soll, bezahlt, offen und Stand (Rückstand ab Einzug), Summen, Filter | ![](b3-s1-offen-hell.png) | ![](b3-s1-offen-dunkel.png) |
| S2 | **Zahlung erfassen**: Eingang, Betrag (vorbelegt mit dem offenen Betrag), Art (Überweisung, bar) | ![](b3-s2-erfassen-hell.png) | ![](b3-s2-erfassen-dunkel.png) |
| S3 | **Mehr als offen**: Fehler, Hinweis auf Spende; Teilzahlung möglich | ![](b3-s3-ueberzahlung-hell.png) | ![](b3-s3-ueberzahlung-dunkel.png) |
| S4 | **Mitglied**: Stand je Beitragsjahr, Zahlungen mit Storno im Verlauf | ![](b3-s4-mitglied-hell.png) | ![](b3-s4-mitglied-dunkel.png) |
| S5 | **Zahlung stornieren** (Fehleingabe, mit Grund; keine Erstattung) | ![](b3-s5-storno-hell.png) | ![](b3-s5-storno-dunkel.png) |
| S6 | **Bezahlte Beiträge**, Schriftwart nur lesend | ![](b3-s6-bezahlt-hell.png) | ![](b3-s6-bezahlt-dunkel.png) |
| S7 | **Mobil**: offene Beiträge | ![](b3-s7-mobil-hell.png) | ![](b3-s7-mobil-dunkel.png) |

### Entscheidungen zur Freigabe

1. **Zahlung gegen Sollstellung:** Jede Zahlung gehört zu einer Sollstellung (Mitglied und Beitragsjahr) aus dem
   Beitragslauf; Teilzahlungen und mehrere Zahlungen je Beitragsjahr sind möglich.
2. **Höchstens der offene Betrag:** Ein Mehrbetrag ist kein Beitrag – er ist eine Spende (Phase 5) oder geht zurück;
   ein höherer Beitrag für die Zukunft wird unter „Beitrag ändern“ festgelegt.
3. **Arten:** Überweisung und bar. Lastschriften kommen mit B5 automatisch aus dem Einzug (Rücklastschrift dort).
4. **Eingangsdatum** (Gutschrift bzw. Barzahlung) nicht in der Zukunft.
5. **Stand je Beitragsjahr:** bezahlt, teilweise bezahlt, offen (bis zum Einzug, Stundung F23), im Rückstand seit dem
   Einzug (F26); ein erlassener Beitrag (0 €) ist ohne Zahlung erledigt.
6. **Rechte wie bei Beiträgen:** erfassen Kassenwart, Vorsitz, Stellvertretung, Administrator – **auch die eigene
   Zahlung** (entschieden; „erfasst von …“ steht an jeder Zahlung und im Verlauf); Schriftwart und Kassenprüfer lesen.
7. **Storno statt Löschen**, mit Grund (höchstens 200 Zeichen), nur für Fehleingaben; die stornierte Zahlung bleibt
   sichtbar. Gezahlte Beiträge werden nicht erstattet (§ 4 Abs. 5).
8. **Kasse:** Mit K1 wird jede Zahlung mit einer Buchung verknüpft; der Kontoauszug-Import (K3b) schlägt Zuordnungen
   vor. Bis dahin führt der Kassenwart das Kassenbuch wie bisher.
9. **Mahnung** (B4): Der Rückstand ist hier sichtbar; Mahnliste und Ausschlussreife folgen mit B4.
10. **Umsetzung** in B3a (Datenbank, ADR) und B3b (Oberfläche).

---

## B4 – Mahnung

Quelle: [`b4-mahnung.html`](b4-mahnung.html) (Rahmen aus G2, Beiträge und Zahlungen aus B2/B3, Brief wie M3). Alle
Namen fiktiv, Stichtag 15.06.2027, die IBAN ist die offizielle Test-IBAN. Neues ist gestrichelt umrandet.

| # | Ansicht | Hell | Dunkel |
|---|---|---|---|
| S1 | **Beiträge → Mahnungen**: Rückstände je Mitglied mit offenem Betrag, Stand der Mahnung und Hinweis zum Ausschluss | ![](b4-s1-mahnliste-hell.png) | ![](b4-s1-mahnliste-dunkel.png) |
| S2 | **Mahnung erstellen** als Brief: Beitragsjahre, Zahlungsfrist, Vorschau, drucken, eintragen | ![](b4-s2-brief-hell.png) | ![](b4-s2-brief-dunkel.png) |
| S3 | **Mahnschreiben** (DIN A4 wie M3) mit Bankverbindung, Hinweis auf Ermäßigung (§ 4 Abs. 9) und § 4 Abs. 3 | ![](b4-s3-mahnschreiben-hell.png) | – |
| S4 | **Mahnung als E-Mail-Text**: kopieren oder im eigenen E-Mail-Programm öffnen | ![](b4-s4-email-hell.png) | ![](b4-s4-email-dunkel.png) |
| S5 | **Als gemahnt eintragen**: Datum, ab wann ein Ausschluss möglich wäre | ![](b4-s5-eintragen-hell.png) | ![](b4-s5-eintragen-dunkel.png) |
| S6 | **Mitglied**: Mahnung im Kasten „Beitrag“, Hinweis „Ausschluss möglich“ mit Weg zu „Mitgliedschaft beenden“ | ![](b4-s6-mitglied-hell.png) | ![](b4-s6-mitglied-dunkel.png) |
| S7 | **Mobil**: Mahnliste | ![](b4-s7-mobil-hell.png) | ![](b4-s7-mobil-dunkel.png) |

### Entscheidungen zur Freigabe

1. **Reiter „Mahnungen“** unter Beiträge: alle Beiträge im Rückstand (ab Einzug, F23) je Mitglied mit offenem
   Betrag, Monaten, Stand der Mahnung und Hinweis zum Ausschluss.
2. **Ein Schreiben je Mitglied** über alle rückständigen Beitragsjahre; eingetragen wird die Mahnung je Beitragsjahr.
3. **Brief zum Drucken** (DIN A4 wie M3) oder **E-Mail-Text** zum Kopieren bzw. Öffnen im eigenen E-Mail-Programm –
   die App versendet nichts.
4. **Erst senden, dann eintragen:** Datum (nicht in der Zukunft), Form, Zahlungsfrist (Vorschlag 14 Tage).
5. Mahnen frühestens **4 Wochen nach dem Einzug** (Überweisungen brauchen Zeit). Eine Mahnung genügt für § 4 Abs. 3;
   erneutes Mahnen ist möglich und wird ebenfalls eingetragen.
6. **Keine Mahngebühren** (die Satzung sieht keine vor).
7. **Hinweis „Ausschluss möglich“** nach der Regel aus B1 (trotz Mahnung, sechs Monate ab Fälligkeit bzw. Einzug,
   F26) in der Liste und am Mitglied, mit Weg zu „Mitgliedschaft beenden“ – die App schließt nie selbst aus. Nach dem
   Austritt kein Hinweis mehr; der Beitrag bleibt geschuldet (F25).
8. **Im Schreiben** ein Hinweis auf Ermäßigung oder Erlass auf Antrag (§ 4 Abs. 9) und auf § 4 Abs. 3.
9. **Bankverbindung des Vereins** im Schreiben aus den Vereinsdaten (Einstellungen): Das Feld IBAN des Vereins aus B5
   wird vorgezogen – nur das Vereinskonto, keine Daten von Mitgliedern. *Umsetzung (ADR 0016):* Tabelle
   `verein_intern` (nur Vorstand); die Eingabemaske in den Einstellungen folgt mit B5, bis dahin trägt der
   Administrator die IBAN im SQL Editor ein.
10. **Rechte wie bei Zahlungen:** Kassenwart, Vorsitz, Stellvertretung, Administrator; Schriftwart und Kassenprüfer
    lesen.
11. **Umsetzung** in B4a (Datenbank, ADR) und B4b (Oberfläche).

---

## B5 – SEPA-Lastschrift

Quelle: [`b5-lastschrift.html`](b5-lastschrift.html) (Rahmen aus G2, Beiträge aus B2–B4, Beitrittsformular aus M6/B2c, Briefe wie M3/B4). Alle
Namen fiktiv, Stichtag 10.02.2027; IBANs sind offizielle Test-IBANs, die Gläubiger-ID ist die Test-ID der
Bundesbank (`DE98ZZZ09999999999`). Neues ist gestrichelt umrandet.

| # | Ansicht | Hell | Dunkel |
|---|---|---|---|
| S1 | **Einstellungen → Verein**: Bankverbindung, Gläubiger-ID, Verfahren und Vorabinformation | ![](b5-s1-verein-hell.png) | ![](b5-s1-verein-dunkel.png) |
| S2 | **Bearbeiten** mit Prüfung der IBAN (Prüfziffer) und der Gläubiger-ID | ![](b5-s2-bearbeiten-hell.png) | ![](b5-s2-bearbeiten-dunkel.png) |
| S3 | **Mitglied**: Zahlweise Lastschrift, Mandat mit Referenz, IBAN (vollständig nur für den Kassenwart), Vorabinformation | ![](b5-s3-mitglied-hell.png) | ![](b5-s3-mitglied-dunkel.png) |
| S4 | **Mandat erfassen** nach Eingang des unterschriebenen Formulars | ![](b5-s4-mandat-erfassen-hell.png) | ![](b5-s4-mandat-erfassen-dunkel.png) |
| S5 | **Mandatsformular** (DIN A4, vorausgefüllt, mit Vorabinformation) | ![](b5-s5-mandatsformular-hell.png) | – |
| S6 | **Beitragslauf** mit Zahlweise, Prüfliste und „SEPA-Datei erstellen (pain.008)“ | ![](b5-s6-beitragslauf-hell.png) | ![](b5-s6-beitragslauf-dunkel.png) |
| S7 | **Nach dem Erstellen**: Datei, Einzug gutgeschrieben, Stand je Lastschrift | ![](b5-s7-eingereicht-hell.png) | ![](b5-s7-eingereicht-dunkel.png) |
| S8 | **Rücklastschrift erfassen** mit Rückgabegrund | ![](b5-s8-ruecklastschrift-hell.png) | ![](b5-s8-ruecklastschrift-dunkel.png) |
| S9 | **Vorabinformation** nach Änderung von Betrag oder Termin (E-Mail-Text oder Brief wie B4) | ![](b5-s9-vorabinformation-hell.png) | ![](b5-s9-vorabinformation-dunkel.png) |
| S10 | **Mobil**: Lastschriftmandat am Mitglied | ![](b5-s10-mobil-hell.png) | ![](b5-s10-mobil-dunkel.png) |
| S11 | **Mitglied werden**: Online-Mandat ist Pflicht (Kontoinhaber, IBAN, Mandatstext, Bestätigung) | ![](b5-s11-beitreten-hell.png) | ![](b5-s11-beitreten-dunkel.png) |
| S12 | **Mobil**: Lastschrift mit Fehlern (Prüfziffer, Mandat nicht bestätigt) | ![](b5-s12-beitreten-mobil-hell.png) | ![](b5-s12-beitreten-mobil-dunkel.png) |
| S13 | **Aufnahme**: Online-Antrag mit Lastschriftmandat (gültig ab der Aufnahme) | ![](b5-s13-antrag-hell.png) | ![](b5-s13-antrag-dunkel.png) |
| S14 | **Aufnahmebestätigung** mit Mandatsreferenz und Vorabinformation (DIN A4) | ![](b5-s14-aufnahmebestaetigung-hell.png) | – |
| S15 | **Mitglied (Sicht Vorsitz)**: Mandat verfallen – nur Hinweis; frühere Mandate mit gekürzter IBAN | ![](b5-s15-verfallen-hell.png) | ![](b5-s15-verfallen-dunkel.png) |
| S16 | **Mandat beenden** mit Datum und Grund (Kassenwart) | ![](b5-s16-beenden-hell.png) | ![](b5-s16-beenden-dunkel.png) |
| S17 | **Nach dem Erfassen**: Unterschrift weniger als 14 Tage vor dem Einzug – dieser Einzug noch nicht per Lastschrift | ![](b5-s17-knapp-hell.png) | ![](b5-s17-knapp-dunkel.png) |
| S18 | **Mitglied ohne Mandat**: Mandatsformular drucken, Mandat erfassen | ![](b5-s18-ohne-mandat-hell.png) | ![](b5-s18-ohne-mandat-dunkel.png) |
| S19 | **Einstellungen → Verein** ohne Gläubiger-ID: Lastschrift noch nicht möglich | ![](b5-s19-ohne-glaeubiger-hell.png) | ![](b5-s19-ohne-glaeubiger-dunkel.png) |

### Entscheidungen zur Freigabe

1. **Einstellungen → Verein:** Eingabemaske für die Bankverbindung (bisher SQL Editor, ADR 0016) und die
   **Gläubiger-ID** mit Prüfziffer; ändern wie bisher Kassenwart, Vorsitz, Stellvertretung, Administrator.
2. **SEPA-Basislastschrift, wiederkehrend**; je Monatslauf **eine Sammellastschrift** (eine Buchung auf dem Konto,
   Buchungsbudget Konzept 2.2) zum Einzugstag.
3. **Mandat online oder auf Papier:** Im Formular „Mitglied werden“ ist das **Online-Mandat Pflicht** – bei
   Online-Anträgen keine Überweisung (wer überweisen will, stellt den Antrag auf Papier). Erteilt wird es mit
   Kontoinhaber, IBAN, Mandatstext, Bestätigung „Kontoinhaber bzw. verfügungsberechtigt“; gespeichert
   werden Zeitpunkt und Fassung des Textes). Es gilt ab der Aufnahme; Mandatsreferenz, Betrag und erster Einzug stehen
   in der Aufnahmebestätigung (zugleich Vorabinformation). Liegt der Einzug im Beitrittsmonat weniger als 14 Tage nach
   der Bestätigung, zieht die App im Folgemonat ein. Bei Ablehnung oder Rückzug wird die Bankverbindung mit dem Antrag
   gelöscht. Bestehende Mitglieder, Papier-Anträge und abweichende Kontoinhaber: vorausgefülltes **Papierformular**, das der
   Kassenwart nach Eingang erfasst (Original oder unterschriebener Scan).
4. **Mandatsreferenz** vergibt die App fortlaufend (`FVS-JJJJ-NNNN`), nie doppelt.
5. **Vorabinformation** einmal mit dem Mandat (Betrag und Termin, jährlich gleich). Ändern sich Betrag oder
   Einzugsmonat, verlangt die App eine neue Vorabinformation mindestens **14 Tage** vor dem Einzug (E-Mail-Text oder
   Brief wie B4); sonst bleibt der Beitrag aus der Datei.
6. **IBAN der Mitglieder** vollständig nur für den **Kassenwart**; andere Vorstandsmitglieder sehen sie gekürzt, im
   Verlauf steht sie nie. Mandate erfassen, ändern, beenden und die SEPA-Datei erstellen: nur der Kassenwart.
7. **SEPA-Datei (pain.008)** im Beitragslauf mit Prüfliste (Sollstellung, Gläubiger-ID, gültige Mandate,
   Vorabinformation, Einreichfrist). Die App reicht nichts bei der Bank ein.
8. **„Einzug gutgeschrieben“** trägt die Zahlungen (Art „Lastschrift“) zum Fälligkeitstag ein; eine **Rücklastschrift**
   storniert die Zahlung mit Rückgabegrund, der Beitrag ist wieder offen (Mahnung B4).
9. **Keine Rücklastschriftgebühren** an Mitglieder (die Satzung sieht keine vor); die Gebühr ist eine Ausgabe des
   Vereins (Kasse, K1).
10. **Mandat endet** mit Widerruf, Ende der Mitgliedschaft (nach dem letzten Einzug), Rücklastschrift „Konto
    erloschen“ bzw. „kein Mandat“ oder nach **36 Monaten ohne Einzug**.
11. **Umsetzung geteilt:** B5a Datenbank (ADR), B5b Einstellungen, Mandate und Formular, B5c Online-Mandat im
    Beitrittsformular (Edge Function `beitreten`) und Aufnahmebestätigung, B5d SEPA-Datei, Einzug, Rücklastschrift und
    Vorabinformation. *Technik:* [ADR 0017](../adr/0017-lastschrift.md) (IBAN in eigener Tabelle nur für den
    Kassenwart, Datei `pain.008.001.08` im Browser).

**Ergänzung für B5b (S15–S19):**

12. **Mandat verfallen** (36 Monate ohne Einzug, z. B. bei Erlass): **nur ein Hinweis am Mitglied** (Entscheidung des
    Vorstands) – der Kassenwart holt ein neues Mandat ein, bis dahin Überweisung; die App beendet nichts selbst.
13. **Frühere Mandate** bleiben am Mitglied mit gekürzter IBAN, Gültigkeit und Ende sichtbar.
14. **Mandat beenden** mit Datum (nicht in der Zukunft) und Grund (Widerruf, Ende der Mitgliedschaft, Konto
    erloschen, kein Mandat, verfallen); neue Kontoverbindung über „Kontoverbindung ändern“ (altes endet „ersetzt“).
15. **Vorabinformation zu knapp:** Liegt die Unterschrift weniger als 14 Tage vor dem nächsten Einzug, weist die App
    nach dem Erfassen darauf hin, dass dieser Einzug noch nicht per Lastschrift läuft.
16. **Ohne Mandat** zeigt der Kasten „Beitrag“ die Zahlweise Überweisung mit „Mandatsformular drucken“ und „Mandat
    erfassen“ (nur Kassenwart); **ohne Gläubiger-ID** zeigen die Einstellungen „Lastschrift noch nicht möglich“.

**Mit der Bank zu klären:** Lässt die Lastschriftvereinbarung Online-Mandate (ohne Unterschrift) zu? Risiko: Bei
einem bestrittenen Mandat kann die Belastung bis zu 13 Monate zurückgegeben werden, mit Papier-Mandat nur 8 Wochen.

**Entschieden:** Lastschriften (SEPA-Datei) erstellt **nur der Kassenwart** – auch bei längerer Abwesenheit keine
Vertretung durch Vorsitz oder Stellvertretung; dann Übergabe an einen neuen Kassenwart (`docs/dev/UEBERGABE.md`).

---

## K1 – Konten & Buchungen

Quelle: [`k1-kasse.html`](k1-kasse.html). Stichtag 10.02.2027, fiktive Daten. Satzung § 1 Abs. 4, § 3, § 7 Abs. 2;
Konzept 2.3. Vorschläge zur Freigabe stehen oben im Mockup. **Entschieden:** buchen nur der Kassenwart (keine
Vertretung); Zahlungen zum Beitrag werden automatisch gebucht; nur Girokonto und Barkasse (keine weiteren Konten).

| # | Ansicht | Hell | Dunkel |
|---|---|---|---|
| S1 | **Kasse** (Kassenwart): Kontostände Giro und Bar, Ergebnis des Geschäftsjahres, Buchungen mit Nummer, Gegenpartei, Kategorie und steuerlichem Bereich, Filter (Zeitraum, Konto, Bereich, Kategorie, Einnahmen/Ausgaben, Suche) und Summen | ![](k1-s1-kasse-hell.png) | ![](k1-s1-kasse-dunkel.png) |
| S2 | **Buchung erfassen**: Einnahme/Ausgabe/Umbuchung, Datum, Konto, Betrag, Gegenpartei, Text, Kategorie – der Bereich folgt aus der Kategorie; Belegnummer für den Papierbeleg bis K2 | ![](k1-s2-erfassen-hell.png) | ![](k1-s2-erfassen-dunkel.png) |
| S3 | **Umbuchung** zwischen eigenen Konten (Bareinzahlung), weder Einnahme noch Ausgabe | ![](k1-s3-umbuchung-hell.png) | ![](k1-s3-umbuchung-dunkel.png) |
| S4 | **Buchung ansehen und stornieren**: nichts ändern oder löschen, Storno als Gegenbuchung mit Grund, Verlauf | ![](k1-s4-buchung-hell.png) | ![](k1-s4-buchung-dunkel.png) |
| S5 | **Konten & Kategorien**: Anfangsbestand zum Stichtag, Stand heute; Kategorien je steuerlichem Bereich, vom Kassenwart ergänzbar | ![](k1-s5-konten-hell.png) | ![](k1-s5-konten-dunkel.png) |
| S6 | **Zahlung zum Beitrag bucht automatisch** (Vorschlag): Überweisung → Giro, bar → Barkasse, Sammellastschrift als eine Buchung je Lauf, Storno über die Zahlung | ![](k1-s6-zahlung-hell.png) | ![](k1-s6-zahlung-dunkel.png) |
| S7 | **Nur lesen** (Schriftwart/Kassenprüfer, Vorsitz): gleiche Liste ohne Knöpfe | ![](k1-s7-lesen-hell.png) | ![](k1-s7-lesen-dunkel.png) |
| S8 | **Mobil**: Kontostände, „Buchung erfassen“, letzte Buchungen als Karten | ![](k1-s8-mobil-hell.png) | ![](k1-s8-mobil-dunkel.png) |


## K4 – Auslagenersatz

Quelle: [`k4-auslagen.html`](k4-auslagen.html). Stichtag 10.02.2027, fiktive Daten, Test-IBAN. Satzung § 7 Abs. 8
(Ersatz der Auslagen nach Vorlage der Belege), § 3; Konzept 2.3 und Kap. 4. Vorschläge zur Freigabe stehen oben im Mockup; die Technik regelt ADR 0026.
**Entschieden:** Helfer über einen erfassten Papierantrag (F32), Erstattung per Überweisung oder bar (F33), Freigabe
durch jedes andere Vorstandsmitglied (F34); Technik: ADR 0020.

| # | Ansicht | Hell | Dunkel |
|---|---|---|---|
| S1 | **Kasse → Auslagen** (Kassenwart): offene Anträge mit Stand, eigener Antrag und erfasster Helfer-Antrag nur durch andere freizugeben, „Erstatten …“ bei freigegebenen | ![](k4-s1-auslagen-hell.png) | ![](k4-s1-auslagen-dunkel.png) |
| S2 | **Auslage einreichen**: für mich oder eine andere Person, Datum, Betrag, bezahlt bei, wofür, Kategorie als Vorschlag, Beleg Pflicht mit Vorschau, Erstattung per Überweisung (IBAN nur Kassenwart, danach gelöscht) oder bar | ![](k4-s2-einreichen-hell.png) | ![](k4-s2-einreichen-dunkel.png) |
| S3 | **Antrag ansehen und freigeben** (Vorsitz): Beleg, Ablauf Eingereicht → Freigabe → Erstattung, „Ablehnen …“ mit Grund | ![](k4-s3-freigabe-hell.png) | ![](k4-s3-freigabe-dunkel.png) |
| S4 | **Erstatten** (Kassenwart): Konto, Datum, Kategorie; bucht eine Ausgabe mit dem Beleg aus dem Antrag, IBAN wird gelöscht | ![](k4-s4-erstatten-hell.png) | ![](k4-s4-erstatten-dunkel.png) |
| S5 | **Mobil: Meine Auslagen** mit Stand (freigegeben, abgelehnt mit Grund) | ![](k4-s5-mobil-hell.png) | ![](k4-s5-mobil-dunkel.png) |

## K5 – Zweckbindung

Quelle: [`k5-zweckbindung.html`](k5-zweckbindung.html). Stichtag 10.02.2027, fiktive Daten. Satzung § 2 Abs. 4, § 3 Abs. 2,
§ 7 Abs. 5 und 7; § 55 Abs. 1 Nr. 5, § 62 AO. Vorschläge zur Freigabe stehen oben im Mockup; Technik: ADR 0021. **Entschieden:** nur der Kassenwart
schreibt (F35); „aus Zweckbindung“ beim Buchen und nachträglich (F36); Frist der zeitnahen Mittelverwendung vorerst
ausgeblendet, einschaltbar (F37).

| # | Ansicht | Hell | Dunkel |
|---|---|---|---|
| S1 | **Kasse → Zweckbindungen**: Kontostände, gebunden, frei verfügbar; Bindungen mit Herkunft, Rest und Frist bzw. Rücklage-Hinweis | ![](k5-s1-zweckbindungen-hell.png) | ![](k5-s1-zweckbindungen-dunkel.png) |
| S2 | **Zweckbindung anlegen**: aus zweckbezogener Spende (Einnahme wählen) oder aus Beschluss (Sitzung oder Umlauf) | ![](k5-s2-anlegen-hell.png) | ![](k5-s2-anlegen-dunkel.png) |
| S3 | **Zweckbindung ansehen**: Verwendungen, Ausgabe zuordnen (auch teilweise), Lösen mit Grund | ![](k5-s3-zweckbindung-hell.png) | ![](k5-s3-zweckbindung-dunkel.png) |
| S4 | **Auflösen** mit Grund; bei entfallener Spende Zustimmung des Spenders (Datum, Form) und Folge | ![](k5-s4-aufloesen-hell.png) | ![](k5-s4-aufloesen-dunkel.png) |
| S5 | **Buchung erfassen** mit „aus Zweckbindung“; Kachel „frei verfügbar“ bei den Buchungen | ![](k5-s5-buchen-hell.png) | ![](k5-s5-buchen-dunkel.png) |
| S6 | **Mobil**: gebunden und frei verfügbar (Vorsitz) | ![](k5-s6-mobil-hell.png) | ![](k5-s6-mobil-dunkel.png) |

## K6 – Jahresrechnung & Abschluss

Quelle: [`k6-jahresrechnung.html`](k6-jahresrechnung.html). Geschäftsjahr 2027, abgeschlossen im Januar 2028, fiktive
Daten. Satzung § 1 Abs. 4, § 7 Abs. 2, § 8, § 9; Konzept 2.3. Vorschläge zur Freigabe und offene Entscheidungen stehen
oben im Mockup; die Sperre in der Datenbank entscheidet eine ADR. **Entschieden:** der Kassenwart schließt allein ab
(F38); Wiederöffnen nur mit Grund und Freigabe durch Vorsitz oder Stellvertretung, solange die Kassenprüfung offen ist
(F39); Abschluss vor der Kassenprüfung (F40).

| # | Ansicht | Hell | Dunkel |
|---|---|---|---|
| S1 | **Kasse → Jahresrechnung**: Bestände je Konto, Einnahmen und Ausgaben je Bereich und Kategorie, gebundene Mittel; CSV, Drucken, Jahr abschließen | ![](k6-s1-jahresrechnung-hell.png) | ![](k6-s1-jahresrechnung-dunkel.png) |
| S2 | **Jahr abschließen**: Prüfliste, Endbestände laut Kontoauszug und gezählter Barkasse bestätigen | ![](k6-s2-abschliessen-hell.png) | ![](k6-s2-abschliessen-dunkel.png) |
| S3 | **Abgeschlossenes Jahr**: Hinweis, Buchungen gesperrt, Datum im Jahr abgelehnt; Wiederöffnen (F39) | ![](k6-s3-abgeschlossen-hell.png) | ![](k6-s3-abgeschlossen-dunkel.png) |
| S4 | **Druckansicht A4**: Jahresrechnung für die Mitgliederversammlung | ![](k6-s4-druck-hell.png) | – |
| S5 | **Mobil**: Jahresrechnung lesen (Vorsitz) | ![](k6-s5-mobil-hell.png) | ![](k6-s5-mobil-dunkel.png) |

## K7 – Kassenprüfung

Quelle: [`k7-kassenpruefung.html`](k7-kassenpruefung.html). Geschäftsjahr 2027, geprüft im Februar 2028, fiktive Daten.
Satzung § 7 Abs. 1 d, § 9 Abs. 1; Konzept 2.3, F39, F40. **Entschieden:** Kassenprüfer ist das Vorstandsamt Schriftwart
(F41); Prüfvermerke nur für abgeschlossene Jahre (F42); Stichprobe frei mit Filter „Ausgaben ab Betrag“ (F43); abgeschlossene
Prüfung nicht wieder öffnen (F44). Vorschläge zur Freigabe und offene Entscheidungen stehen oben im Mockup; die Technik entscheidet eine ADR.

| # | Ansicht | Hell | Dunkel |
|---|---|---|---|
| S1 | **Kasse → Kassenprüfung**: Fortschritt, Prüfpunkte, Stichprobe „Ausgaben ab“, Prüfstand je Buchung (Kassenprüfer) | ![](k7-s1-pruefung-hell.png) | ![](k7-s1-pruefung-dunkel.png) |
| S2 | **Buchung mit Prüfvermerk**: geprüft oder Rückfrage an den Kassenwart | ![](k7-s2-vermerk-hell.png) | ![](k7-s2-vermerk-dunkel.png) |
| S3 | **Kassenwart**: offene Rückfrage bei den Buchungen, Antwort | ![](k7-s3-antworten-hell.png) | ![](k7-s3-antworten-dunkel.png) |
| S4 | **Prüfung abschließen**: Ergebnis, Feststellungen, Empfehlung zur Entlastung | ![](k7-s4-abschliessen-hell.png) | ![](k7-s4-abschliessen-dunkel.png) |
| S5 | **Prüfbericht A4** für die Mitgliederversammlung | ![](k7-s5-bericht-hell.png) | – |
| S6 | **Mobil**: Rückfragen beantworten (Kassenwart) | ![](k7-s6-mobil-hell.png) | ![](k7-s6-mobil-dunkel.png) |

## S1 – Spender & Spenden

Quelle: [`s1-spenden.html`](s1-spenden.html). Geschäftsjahr 2027, fiktive Daten. Konzept 2.4, ADR 0024; Satzung § 2 Abs. 4,
§ 3 Abs. 2. Vorschläge zur Freigabe stehen oben im Mockup. **Entschieden:** nur der Kassenwart erfasst (F45); Sachspenden nur
dokumentiert (F46); Nachweis als Beschreibung, optional mit Datei (F47); anonyme Spenden erlaubt (F48).

| # | Ansicht | Hell | Dunkel |
|---|---|---|---|
| S1 | **Spenden**: Kacheln Geld/Sach/Spender, Spendeneingänge ohne Spender, Liste (Kassenwart) | ![](s1-s1-spenden-hell.png) | ![](s1-s1-spenden-dunkel.png) |
| S2 | **Spender zuordnen**: Spende aus einer Einnahme, ganz oder geteilt | ![](s1-s2-zuordnen-hell.png) | ![](s1-s2-zuordnen-dunkel.png) |
| S3 | **Sachspende erfassen**: Gegenstand, Wert, Wertermittlung, Herkunft, Nachweis | ![](s1-s3-sachspende-hell.png) | ![](s1-s3-sachspende-dunkel.png) |
| S4 | **Spender ansehen**: Anschrift, Spenden je Jahr | ![](s1-s4-spender-hell.png) | ![](s1-s4-spender-dunkel.png) |
| S5 | **Spender anlegen**: Mitglied oder extern (Person, Organisation) | ![](s1-s5-anlegen-hell.png) | ![](s1-s5-anlegen-dunkel.png) |
| S6 | **Mobil**: Spenden lesen (Vorsitz) | ![](s1-s6-mobil-hell.png) | ![](s1-s6-mobil-dunkel.png) |

## S2 – Zuwendungsbestätigungen

Quelle: [`s2-zuwendungsbestaetigungen.html`](s2-zuwendungsbestaetigungen.html). Spenden 2027, ausgestellt im Januar 2028;
Namen, Finanzamt und Steuernummer fiktiv. Konzept 2.4, ADR 0024; Satzung § 2 Abs. 1; amtliche Muster (BMF, § 50 EStDV),
§ 63 Abs. 5 AO. Vorschläge zur Freigabe stehen oben im Mockup; die Technik regelt ADR 0025. **Entschieden:** Unterschrift
Kassenwart, vertretungsweise Vorsitz (F49); Mitgliedsbeiträge nur auf Wunsch (F50); Steuerberater prüft vor der ersten
Bestätigung (F51); Doppel 10 Jahre aufbewahren (F52).

| # | Ansicht | Hell | Dunkel |
|---|---|---|---|
| S1 | **Spenden → Bestätigungen**: offene und ausgestellte Bestätigungen je Jahr, Hinweise (Kassenwart) | ![](s2-s1-uebersicht-hell.png) | ![](s2-s1-uebersicht-dunkel.png) |
| S2 | **Bestätigung erstellen**: Zuwendungen wählen, Einzel- oder Sammelbestätigung, Nummer | ![](s2-s2-erstellen-hell.png) | ![](s2-s2-erstellen-dunkel.png) |
| S3 | **Einzelbestätigung** Geldzuwendung A4 | ![](s2-s3-einzel-hell.png) | – |
| S4 | **Sammelbestätigung** A4, Seite 1 | ![](s2-s4-sammel-hell.png) | – |
| S5 | **Anlage zur Sammelbestätigung** A4 | ![](s2-s5-anlage-hell.png) | – |
| S6 | **Bestätigung über Sachzuwendungen** A4 | ![](s2-s6-sach-hell.png) | – |
| S7 | **Spender ansehen**: ausgestellte Bestätigungen, Doppel, Storno | ![](s2-s7-spender-hell.png) | ![](s2-s7-spender-dunkel.png) |
| S8 | **Einstellungen → Verein**: Angaben zur Steuerbegünstigung | ![](s2-s8-einstellungen-hell.png) | ![](s2-s8-einstellungen-dunkel.png) |
| S9 | **Hinweisblatt** vereinfachter Nachweis bis 300 € A4 | ![](s2-s9-hinweisblatt-hell.png) | – |
| S10 | **Mobil**: Bestätigungen lesen (Vorsitz) | ![](s2-s10-mobil-hell.png) | ![](s2-s10-mobil-dunkel.png) |

## F1 – Förderwünsche

Quelle: [`f1-foerderwuensche.html`](f1-foerderwuensche.html). Geschäftsjahr 2027, alle Wünsche fiktiv. Konzept 2.5
und Kap. 4 (Rechte); Satzung § 2 Abs. 2–5, § 7 Abs. 5 und 7. Vorschläge zur Freigabe stehen oben im Mockup.
**Entschieden (2026-12-03):** jedes Vorstandsmitglied erfasst Wünsche und trägt Beschlüsse ein (F53); Betrag über dem
frei verfügbaren Geld nur als Hinweis (F54); abgelehnt und zurückgezogen endgültig (F55); Nachweis bei der Weiterleitung
an den Träger mit dem Steuerberater bis F2 (F56). Umsetzung und Abrechnung folgen mit F2, Teilhabe mit F3, der Zugang der Kita mit F4.

| # | Ansicht | Hell | Dunkel |
|---|---|---|---|
| S1 | **Förderung → Förderwünsche**: Kacheln, offene Wünsche mit Kategorie, Herkunft, Stand | ![](f1-s1-liste-hell.png) | ![](f1-s1-liste-dunkel.png) |
| S2 | **Wunsch erfassen**: Kategorie nach § 2 Abs. 2, Kita oder Verein, Hinweis § 2 Abs. 5 | ![](f1-s2-erfassen-hell.png) | ![](f1-s2-erfassen-dunkel.png) |
| S3 | **Wunsch ansehen**: Ablauf, Angaben, Verlauf | ![](f1-s3-ansehen-hell.png) | ![](f1-s3-ansehen-dunkel.png) |
| S4 | **Beschluss eintragen**: Sitzung (§ 7 Abs. 5) oder Umlauf (§ 7 Abs. 7), beschlossener Betrag | ![](f1-s4-beschluss-hell.png) | ![](f1-s4-beschluss-dunkel.png) |
| S5 | **Alle Wünsche des Jahres**: beschlossen, abgelehnt, zurückgezogen, Summe | ![](f1-s5-alle-hell.png) | ![](f1-s5-alle-dunkel.png) |
| S6 | **Mobil**: Förderwünsche lesen (Schriftwart) | ![](f1-s6-mobil-hell.png) | ![](f1-s6-mobil-dunkel.png) |

## F2 – Projekte und Mittelverwendung

Quelle: [`f2-projekte.html`](f2-projekte.html). Geschäftsjahr 2027, alle Projekte fiktiv. Konzept 2.5; Satzung § 2
Abs. 2–4, § 3 Abs. 2, § 7 Abs. 5 und 7. Vorschläge zur Freigabe stehen oben im Mockup.
**Entschieden (2026-12-03):** zuordnen und abrechnen nur der Kassenwart, „umgesetzt“ jedes Vorstandsmitglied (F57);
Budget überschreiten nur mit Erhöhungsbeschluss (F58); Zweckbindung optional, eine je Projekt (F59); Abrechnung
zurücknehmen durch ein anderes Vorstandsmitglied im offenen Jahr (F60); Nachweis bei der Weiterleitung weiter mit dem
Steuerberater zu klären (F56). Teilhabe folgt mit F3.

| # | Ansicht | Hell | Dunkel |
|---|---|---|---|
| S1 | **Förderung → Projekte**: Kacheln, laufende Projekte mit Budget, ausgegeben, Rest, Stand | ![](f2-s1-projekte-hell.png) | ![](f2-s1-projekte-dunkel.png) |
| S2 | **Projekt ansehen**: Ablauf, Budget mit Zweckbindung, zugeordnete Ausgaben, Beschluss, Verlauf | ![](f2-s2-projekt-hell.png) | ![](f2-s2-projekt-dunkel.png) |
| S3 | **Ausgabe zuordnen**: Budget überschritten – nur mit Beschluss zur Erhöhung | ![](f2-s3-zuordnen-hell.png) | ![](f2-s3-zuordnen-dunkel.png) |
| S4 | **Weiterleitung an den Träger** (§ 2 Abs. 2 a): Verwendungsbestätigung, Prüfliste | ![](f2-s4-weiterleitung-hell.png) | ![](f2-s4-weiterleitung-dunkel.png) |
| S5 | **Projekt abrechnen**: Prüfliste, Rest wird frei, Kurzbericht | ![](f2-s5-abrechnen-hell.png) | ![](f2-s5-abrechnen-dunkel.png) |
| S6 | **Mittelverwendung** je Jahr: nach Kategorie, Projekte, ohne Projekt | ![](f2-s6-mittelverwendung-hell.png) | ![](f2-s6-mittelverwendung-dunkel.png) |
| S7 | **Druckansicht** Mittelverwendung für den Jahresbericht A4 | ![](f2-s7-druck-hell.png) | – |
| S8 | **Mobil**: Projekte und Mittelverwendung lesen (Schriftwart) | ![](f2-s8-mobil-hell.png) | ![](f2-s8-mobil-dunkel.png) |

## F3 – Teilhabe-Fonds

Quelle: [`f3-teilhabe.html`](f3-teilhabe.html). Geschäftsjahr 2027, alle Anlässe fiktiv. Konzept 2.5 und 3.5; Satzung
§ 2 Abs. 3, § 7 Abs. 5 und 7. Vorschläge zur Freigabe stehen oben im Mockup.
**Entschieden (2026-12-04):** zusagen darf jedes Vorstandsmitglied (F61); Rahmen je Jahr optional, wenn beschlossen die
Obergrenze (F62); Nachweis per Vordruck der Kita-Leitung ohne Namen (F63); Zahlung nur an Kita oder Veranstalter (F64);
ein einzelnes Kind zulässig (F65).

| # | Ansicht | Hell | Dunkel |
|---|---|---|---|
| S1 | **Förderung → Teilhabe**: Rahmen, übernommen, Rest; Kostenübernahmen ohne Namen; Beschlüsse zum Rahmen | ![](f3-s1-teilhabe-hell.png) | ![](f3-s1-teilhabe-dunkel.png) |
| S2 | **Kostenübernahme erfassen**: Datum, Art, Anlass, Anzahl der Kinder, Betrag – kein Namensfeld | ![](f3-s2-erfassen-hell.png) | ![](f3-s2-erfassen-dunkel.png) |
| S3 | **Als bezahlt eintragen**: Ausgabe zuordnen, Bestätigung der Kita-Leitung als Beleg (Kassenwart) | ![](f3-s3-bezahlt-hell.png) | ![](f3-s3-bezahlt-dunkel.png) |
| S4 | **Rahmen erhöhen**: nur mit Beschluss (Sitzung oder Umlauf) | ![](f3-s4-rahmen-hell.png) | ![](f3-s4-rahmen-dunkel.png) |
| S5 | **Vordruck** A4: Bestätigung der Kita-Leitung ohne Namen | ![](f3-s5-vordruck-hell.png) | – |
| S6 | **Mittelverwendung**: Teilhabe als Summe mit Anzahl | ![](f3-s6-mittelverwendung-hell.png) | ![](f3-s6-mittelverwendung-dunkel.png) |
| S7 | **Mobil**: Teilhabe lesen (Schriftwart) | ![](f3-s7-mobil-hell.png) | ![](f3-s7-mobil-dunkel.png) |
| S8 | **Erfassen ohne Rahmen**: Hinweis auf das frei verfügbare Geld | ![](f3-s8-ohne-rahmen-hell.png) | ![](f3-s8-ohne-rahmen-dunkel.png) |

## V2 – Vorstandssitzungen

Quelle: [`v2-vorstandssitzungen.html`](v2-vorstandssitzungen.html). Geschäftsjahr 2027, alle Angaben fiktiv. Konzept 2.6;
Satzung § 7 Abs. 3–6; Regeln aus V1 (`js/regeln/gremien.js`). Vorschläge zur Freigabe und Fragen an den Vorstand
(F66–F70) stehen oben im Mockup.

| # | Ansicht | Hell | Dunkel |
|---|---|---|---|
| S1 | **Vorstand & MV → Vorstandssitzungen**: nächste Sitzung, Sitzungen im Jahr, offene Niederschriften; Liste mit Einladungsfrist, Anwesenheit, Beschlussfähigkeit | ![](v2-s1-liste-hell.png) | ![](v2-s1-liste-dunkel.png) |
| S2 | **Sitzung anlegen**: Termin, Ort, Einladung mit Soll-Frist, Tagesordnung, erneut einberufen, Einladungstext zum Kopieren | ![](v2-s2-anlegen-hell.png) | ![](v2-s2-anlegen-dunkel.png) |
| S3 | **Sitzung**: Tagesordnung mit Beschlüssen, Anwesenheit, beschlussfähig, Gäste nur mit Funktion, Ablauf | ![](v2-s3-sitzung-hell.png) | ![](v2-s3-sitzung-dunkel.png) |
| S4 | **Nicht beschlussfähig** (2 von 4): Hinweis auf erneute Einberufung binnen einer Woche, Beschlüsse gesperrt | ![](v2-s4-nicht-beschlussfaehig-hell.png) | ![](v2-s4-nicht-beschlussfaehig-dunkel.png) |
| S5 | **Beschluss eintragen**: Wortlaut, Art, Stimmen, Stichentscheid bei Gleichstand, Ergebnis, „Gehört zu“ | ![](v2-s5-beschluss-hell.png) | ![](v2-s5-beschluss-dunkel.png) |
| S6 | **Niederschrift A4** mit Anwesenheit, Beschlüssen und Stimmen, Unterschriften, Freigabe | ![](v2-s6-niederschrift-hell.png) | – |
| S7 | **Mobil**: Sitzung lesen, Anwesenheit abhaken | ![](v2-s7-mobil-hell.png) | ![](v2-s7-mobil-dunkel.png) |
