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
