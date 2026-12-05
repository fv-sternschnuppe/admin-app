# Vereinsverwaltung Förderverein Sternschnuppe – Konzept

Stand: 2026-11-29 · Status: **Abgestimmt** (Fragen F1–F10 entschieden) · Grundlage: [Satzung vom 22.11.2026](satzung/SATZUNG.md)

Dieses Dokument beschreibt *was* die App leisten soll und *wie* sie technisch aufgebaut ist. Die Umsetzung in kleinen,
einzeln prüfbaren Schritten steht in der [Roadmap](ROADMAP.md), Entscheidungen mit Begründung in den [ADRs](adr/README.md),
die verbindlichen Arbeitsregeln in [AGENTS.md](../AGENTS.md).

---

## 1. Ziele & Abgrenzung

### 1.1 Vision

Eine schlanke Web-App, mit der der ehrenamtliche Vorstand den Förderverein **satzungskonform, nachvollziehbar und
datenschutzgerecht** führt – ohne Kosten, ohne eigenen Server und so einfach, dass auch ein künftiger Vorstand sie ohne
Einarbeitung übernehmen kann.

### 1.2 Kernziele

1. **Mitglieder** von der Beitrittserklärung bis zum Austritt verwalten (§ 4).
2. **Beiträge** je Beitragsjahr festsetzen, einziehen bzw. erfassen und Rückstände erkennen (§ 4 Abs. 8–9, § 5).
3. **Kasse** führen: Einnahmen, Ausgaben, Belege, Zweckbindungen, Auslagenersatz, Jahresrechnung und Kassenprüfung
   (§ 3, § 7 Abs. 2 und 8, § 9).
4. **Spenden** erfassen und **Zuwendungsbestätigungen** erstellen.
5. **Mittelverwendung** für den Kindergarten planen und belegen: Wünsche der Kita, Beschluss, Anschaffung bzw.
   Weiterleitung an den Träger, Kostenübernahme für Kinder (§ 2 Abs. 2–5).
6. **Gremienarbeit** unterstützen: Vorstandssitzungen, Umlaufbeschlüsse, Mitgliederversammlung mit Fristen,
   Tagesordnung, Beschlüssen, Wahlen und Protokollen (§§ 7–9).
7. **Datenschutz** nach § 11 der Satzung: Rechte der Mitglieder (Auskunft, Berichtigung, Löschung, Export) direkt in
   der App, Zugriff nur nach Funktion.
8. **Kostenfreier Betrieb**: GitHub Pages + Supabase Free Tier, keine laufenden Kosten (siehe Kap. 8).

### 1.3 Nicht-Ziele

- **Keine Finanzbuchhaltung im Sinne der doppelten Buchführung**; eine Einnahmen-Überschuss-Rechnung mit Zuordnung zu
  den steuerlichen Bereichen reicht für einen kleinen Förderverein.
- **Keine Steuererklärung** und keine ELSTER-Anbindung – die App liefert die Zahlen dafür.
- **Kein Online-Banking** (kein FinTS/PSD2); Kontoauszüge werden als CSV importiert, Lastschriften als SEPA-Datei
  exportiert.
- **Keine Daten über Kinder.** Kostenübernahmen nach § 2 Abs. 3 werden ohne Namen von Kindern oder Familien erfasst
  (siehe Kap. 3.5).
- **Keine Aufgaben des Trägers** (§ 2 Abs. 4–5): keine Kita-Verwaltung, keine Elternkommunikation der Kita.
- **Keine öffentliche Vereins-Website** (kann später separat entstehen).

### 1.4 Nutzergruppen

| Gruppe | Wer | Nutzt die App für |
|---|---|---|
| **Vorstand** (§ 7) | Vorsitz, stellv. Vorsitz, Kassenwart, Schriftwart/Kassenprüfer | alles nach Funktion (Kap. 4) |
| **Mitglied** (§ 4) | jedes Mitglied mit Zugang (optional) | eigene Daten sehen und berichtigen, Beitrag und Spendenbestätigungen sehen, Einladungen und Protokolle der MV lesen, Auslagen einreichen (nur Helfer) |
| **Interessent** | ohne Konto | Beitrittserklärung online ausfüllen (öffentliches Formular) |
| **Kita-Leitung** (optional) | Ansprechpartner der Einrichtung | Wünsche/Förderanträge einreichen und Stand sehen |

> **Entschieden (F1):** Zunächst nutzt nur der Vorstand die App; Konten für Mitglieder (Selbstauskunft) kommen als
> späterer Schritt (Roadmap D4), ebenso der Zugang der Kita-Leitung (F7, Roadmap F4).

---

## 2. Fachliches Modell

```
Mitglied ──< Beitrag (je Jahr) >── Zahlung ── Buchung >── Konto
   │                                            │
   ├──< Amt (Vorstand, mit Amtszeit)            ├── Beleg (Datei)
   ├──< SEPA-Mandat                             ├── Zweckbindung / Projekt
   └──< Spende ──> Zuwendungsbestätigung        └── Auslage (Erstattung)

Sitzung (Vorstand | MV) ──< Tagesordnungspunkt ──< Beschluss ──> (Projekt, Aufnahme, Ausschluss, Wahl …)
Förderantrag (Kita) ──> Beschluss ──> Projekt ──< Buchungen (Mittelverwendung)
```

### 2.1 Mitglied (§ 4)

- **Art:** natürliche Person oder juristische Person/Personenvereinigung (§ 4 Abs. 1).
- **Stammdaten:** Name, Anschrift, E-Mail, Telefon (optional), bei Organisationen Ansprechpartner.
- **Stimmrecht:** nur volljährige Mitglieder (§ 4 Abs. 7); juristische Personen siehe Kap. 9 Nr. 7. Gespeichert wird nur „volljährig ja/nein“ bzw. das
  Geburtsjahr, nicht das volle Geburtsdatum (Datensparsamkeit). *Entschieden (F2): nur „volljährig ja/nein“.*
- **Lebenszyklus:**

| Status | Übergang | Satzung |
|---|---|---|
| `beantragt` | schriftlicher Antrag eingegangen (Formular oder Papier) | § 4 Abs. 1 |
| `aufgenommen` | Vorstand nimmt an (Beschluss) | § 4 Abs. 2 |
| `aktiv` | schriftliche Aufnahmebestätigung ausgehändigt → **erst jetzt wirksam** | § 4 Abs. 2 |
| `abgelehnt` | Vorstand lehnt ab, Begründung nicht nötig | § 4 Abs. 2 |
| `zurueckgezogen` | Antrag vor der Aushändigung zurückgezogen oder erledigt (Kap. 9 Nr. 8) | – |
| `gekuendigt` | Kündigung eingegangen, wirksam zum Ende des Kalenderjahres (Frist 4 Wochen) | § 4 Abs. 3 |
| `ausgeschlossen` | Vorstandsbeschluss mit ⅔-Mehrheit | § 4 Abs. 3–4 |
| `verstorben` / `erloschen` | Tod bzw. Verlust der Rechtspersönlichkeit | § 4 Abs. 3 |
| `ausgetreten` | Ende der Mitgliedschaft erreicht; Daten werden nach Löschkonzept reduziert. Nach einer Kündigung bleibt der Status in der Datenbank „gekündigt“; maßgeblich ist das Austrittsdatum (Anzeige ab 1.1. als „ausgetreten“, Liste „ehemalig“, Stimmrecht und Ämter). Auf `ausgetreten` stellt erst das Löschkonzept (D2) um | § 4 Abs. 5, § 11 |

- **Regeln (als reine Funktionen umgesetzt, Kap. 5.3):**
  - Kündigung eingegangen ≥ 4 Wochen vor dem 31.12. → wirksam zum 31.12. desselben Jahres, sonst zum 31.12. des
    Folgejahres.
  - Mit Ende der Mitgliedschaft endet ein Vorstandsamt automatisch (§ 7 Abs. 1).
  - Keine Rückzahlung von Beiträgen/Spenden (§ 4 Abs. 5) – die App bietet keine „Erstattung“ für Beiträge an.

### 2.2 Beitrag (§ 4 Abs. 8–9, § 5)

- **Beitragsjahr = 12 Monate ab dem Beitrittsmonat** (rollierend, nicht Kalenderjahr). Die Satzung definiert das
  „Beitragsjahr“ nicht – anders als das Geschäftsjahr (§ 1 Abs. 4). Damit verteilen sich die Einzüge über das Jahr;
  das Konto hat voraussichtlich nur **50 freie Buchungen je Monat**. *Vorbehaltlich Beschluss der MV* (Kap. 9, Nr. 6).
  Beispiel: Aufnahme wirksam im März 2027 → Beitragsjahre März 2027–Februar 2028, März 2028–Februar 2029 …
- **Fälligkeit:** jeweils zu Beginn des Beitragsjahres im Beitrittsmonat (Vorauszahlung, § 5 Abs. 3). Der
  **Einzugsmonat** ist je Mitglied gespeichert (Standard: Monat, in dem die Mitgliedschaft wirksam wurde) und kann vom
  Kassenwart verschoben werden, um Spitzen auszugleichen (z. B. viele Beitritte zum Kita-Jahr im August/September).
- **Mindestbeitrag** (derzeit 12,00 €), festgesetzt von der MV (§ 5 Abs. 2, § 9) – in der App mit Verweis auf den
  Beschluss und **Gültigkeitsdatum**: maßgeblich ist der Mindestbeitrag, der zu Beginn des jeweiligen Beitragsjahres gilt.
- **Individueller Beitrag** je Mitglied ≥ Mindestbeitrag (§ 5 Abs. 1).
- **Ermäßigung/Erlass** nur auf Antrag und durch Vorstand, wenn das Mitglied durch gemeinnützige Arbeit fördert
  (§ 4 Abs. 9) – mit Begründung und Beschluss.
- **Monatlicher Beitragslauf:** Sollstellung für alle Mitglieder mit Einzugsmonat *M*, daraus eine SEPA-Datei bzw.
  eine Liste für Überweiser; **Zahlung** über Buchung, **Rückstand** ab Fälligkeit bzw. Einzug (Stundung, F23), **Mahnung**.
- **Ausschlussreife:** Rückstand > 6 Monate ab Fälligkeit bzw. Einzug (F23/F26) *trotz Mahnung* → Hinweis an den Vorstand (§ 4 Abs. 3),
  keine Automatik.
- **Einzug:** wahlweise Überweisung, bar oder SEPA-Lastschrift (Mandat, Mandatsreferenz, Gläubiger-ID; Export als
  `pain.008`-Datei für das Online-Banking). *Entschieden (F3): Lastschrift ja, sobald Konto und Gläubiger-ID vorhanden sind (Roadmap B5).*
  Online-Anträge zahlen per Lastschrift (Mandat im Formular „Mitglied werden“ Pflicht); Papier-Mandat für bestehende
  Mitglieder und Papier-Anträge; Mandate und SEPA-Läufe nur durch den Kassenwart (Mockup B5, ADR 0017).
- **Austritt:** Die Kündigung wirkt weiterhin zum 31.12. (§ 4 Abs. 3). Fällt in die Zeit bis dahin noch eine
  Fälligkeit, wird der Beitrag erhoben – die Mitgliedschaft besteht ja noch (entschieden F25: kein Verzicht);
  bereits gezahlte Beiträge werden nicht erstattet (§ 4 Abs. 5).
- **Buchungsbudget:** Die App zählt die Buchungen je Monat (aus dem Kontoauszug-Import und den geplanten Einzügen)
  und warnt, wenn ein Monat die freie Anzahl (einstellbar, derzeit 50) zu überschreiten droht – mit Vorschlag,
  Einzugsmonate zu verschieben. Ob eine Sammellastschrift als *eine* Buchung oder je Posten zählt, hängt von der Bank
  ab und ist einstellbar. *Umgesetzt (K3a):* Bis zum Kontoauszug-Import zählt die App die Buchungen des Girokontos
  laut Kasse (ohne Gegenbuchungen und stornierte), schätzt die übrigen Buchungen künftiger Monate aus dem Schnitt der
  letzten drei Monate und plant die Einzüge (Lastschrift = aktives Mandat, sonst je Mitglied eine Buchung) für zwölf
  Monate; Warnung ab 90 % bzw. über dem Budget, Vorschlag mit Überweisern in einen späteren Monat mit Platz.
  Einstellungen in `verein_intern` (Kassenwart, Vorsitz, Stellvertretung, Administrator).
- **Bank (geplant): Deutsche Skatbank, „TrumpfKonto Vereine“.** Laut Website (Stand 01.11.2026, noch nicht
  bestätigt): 50 Buchungen je Monat frei, jede weitere 0,10 €; Lastschriften und Sammelbuchungen zählen mit;
  Lastschriftvereinbarung 1 € je Monat; erstes Konto für **eingetragene** Vereine kostenlos, sonst 7,50 € je Monat.
  Offen: Zählt eine Sammellastschrift als eine Buchung oder jeder Einzug einzeln? → bei der Bank erfragen und hier
  eintragen.

### 2.3 Kasse & Buchungen (§ 3, § 7 Abs. 2 und 8)

- **Konten:** Girokonto und Barkasse (z. B. für Kuchenverkauf); keine weiteren (F31). Buchen nur der Kassenwart (F29),
  Zahlungen zum Beitrag buchen automatisch (F30) – erst wenn der Kassenwart das Konto eingerichtet hat (Anfangsbestand,
  Stichtag; die Einrichtung bucht ab dem Stichtag nach); ein Lastschriftlauf als eine Sammelbuchung, eine Rücklastschrift
  als Ausgabe in „Mitgliedsbeiträge“, die die Beitragseinnahmen mindert; das Storno einer Zahlung bucht zum Datum der
  ursprünglichen Buchung zurück. Buchungen unveränderlich, Fehler als Storno (ADR 0018).
- **Buchung:** Datum, Betrag (Cent, ganzzahlig), Konto, Gegenpartei, Text, **Kategorie** und **steuerlicher Bereich**:

| Bereich | Beispiele |
|---|---|
| Ideeller Bereich | Mitgliedsbeiträge, Spenden, Weiterleitung an den Träger, Anschaffungen für die Kita |
| Vermögensverwaltung | Zinsen |
| Zweckbetrieb | ggf. Bildungsveranstaltungen gegen Entgelt |
| Wirtschaftlicher Geschäftsbetrieb | Kuchen-/Getränkeverkauf, Flohmarkt-Standgebühren, Sponsoring |

- **Belege** als Datei (Foto/PDF) an der Buchung, Pflichtfeld für Ausgaben; ohne Beleg ein Eigenbeleg (Vorlage zum
  Unterschreiben). Privater Bucket, Bilder im Browser verkleinert und ohne Metadaten, unveränderlich (ADR 0019).
- **Zweckbindung:** zweckbezogene Spenden (vom Spender bestimmter Zweck; § 2 Abs. 4 nimmt sie von der Hoheit des
  Trägers aus) und Beschlüsse des Vorstands (Projektrücklage) binden Mittel; die App zeigt „frei verfügbar“ vs.
  „gebunden“, Ausgaben verbrauchen die Bindung ganz oder teilweise (ADR 0021, F35–F37).
- **Kontoauszug-Import** (CSV der Bank) mit Zuordnungsvorschlägen (Mitglied anhand IBAN/Verwendungszweck).
- **Auslagenersatz** (§ 7 Abs. 8): Antrag mit Beleg → Freigabe durch ein *anderes* Vorstandsmitglied →
  Erstattungsbuchung. Kein Ersatz ohne Beleg. Helfer ohne Konto über einen erfassten Papierantrag (F32), Erstattung
  per Überweisung oder bar (F33), IBAN nur für den Kassenwart und nur bis zur Erstattung (ADR 0020).
- **Jahresrechnung** (§ 7 Abs. 2): Einnahmen/Ausgaben je Bereich und Kategorie, Anfangs-/Endbestände je Konto,
  gebundene Mittel; als Druckansicht/PDF und CSV.
- **Kassenprüfung** (§ 7 Abs. 1 d, § 9 Abs. 1): Der Schriftwart ist laut Satzung zugleich Kassenprüfer. Er bekommt Lesezugriff auf alle
  Buchungen und Belege und kann Prüfvermerke setzen (Stichprobe, Bemerkung, Prüfbericht für die MV).
- **Abschluss eines Jahres:** gebuchte Jahre lassen sich sperren; Korrekturen danach nur als Storno-/Gegenbuchung
  (Nachvollziehbarkeit). Der Kassenwart schließt vor der Kassenprüfung ab (F38, F40); Wiederöffnen nur mit Freigabe
  durch Vorsitz oder Stellvertretung, solange die Kassenprüfung offen ist (F39).

### 2.4 Spenden & Zuwendungsbestätigungen (§ 2 Abs. 2 a, § 2 Abs. 4)

- **Geldspende** = gebuchte Einnahme im ideellen Bereich (nicht Mitgliedsbeiträge, § 5 Abs. 1) mit Spender (Mitglied oder
  externe Person/Firma), auch auf mehrere Spender verteilt; **anonym** ohne Spender (Spendendose, F48), ggf.
  Zweckbindung (ADR 0021). **Sachspende** mit Gegenstand, Wert, Wertermittlung, Herkunft und Nachweis – nur dokumentiert,
  nicht gebucht (F46, F47). Erfassen nur der Kassenwart (F45; ADR 0024).
- **Zuwendungsbestätigung** nach amtlichem Muster (Einzel- und Sammelbestätigung), fortlaufende Nummer, Doppel bleibt
  gespeichert. Grundlage sind die Angaben aus dem Freistellungsbescheid bzw. dem Feststellungsbescheid nach § 60a AO
  (Finanzamt, Datum, Steuernummer) – in den Vereinseinstellungen gepflegt.
- **Vereinfachter Nachweis** für Zuwendungen bis 300 € (Kontoauszug + Hinweisblatt) als Vorlage.
- Umsetzung nach ADR 0025: Bescheide mit Verlauf, Nummer `JJJJ-NNN` je Ausstellungsjahr ohne Lücken, Doppel aus der
  Datenbank, Storno mit Grund; erstellen nur der Kassenwart, Unterschrift Kassenwart bzw. vertretungsweise Vorsitz (F49),
  Mitgliedsbeiträge nur auf Wunsch (F50), Prüfung durch den Steuerberater vor der ersten Bestätigung (F51).
- Mitgliedsbeiträge sind bei Förderung von Erziehung und Bildung grundsätzlich bestätigungsfähig.

> **Hinweis:** Die genauen steuerlichen Regeln (Muster, Wortlaut, Grenzen) werden im jeweiligen Schritt gegen die
> aktuellen BMF-Vorgaben geprüft. Die App ersetzt keine Steuerberatung.

### 2.5 Förderung & Mittelverwendung (§ 2)

- **Förderwunsch** (von der Kita oder aus dem Verein): Titel, Beschreibung, geschätzter Betrag, Kategorie nach
  § 2 Abs. 2 (a Weiterleitung an Träger, b Material, c Projekte/Ausflüge/Veranstaltungen).
- **Ablauf:** eingereicht → beraten → beschlossen/abgelehnt → umgesetzt → abgerechnet. Der Beschluss hängt an einer
  Vorstandssitzung oder einem Umlaufbeschluss.
- **Weiterleitung an den Träger** (§ 2 Abs. 2a, § 58 Nr. 1 AO): als eigene Ausgabeart mit Empfänger „Ev.-luth.
  Kirchenkreis Delmenhorst/Oldenburg-Land“ und Verwendungszweck.
- **Teilhabe-Fonds** (§ 2 Abs. 3): Kostenübernahmen für Kinder werden **anonym** erfasst (Anlass, Betrag, Anzahl der
  Kinder, Bestätigung der Kita-Leitung ohne Namen). Der Kontakt zu Familien läuft über die Kita, nicht über die App.
- **Mittelverwendungsübersicht** für den Jahresbericht: was wurde für die Kita finanziert.
- Umsetzung nach ADR 0026: Förderwünsche mit Stand eingereicht → Beratung → beschlossen/abgelehnt/zurückgezogen,
  Beschluss am Wunsch (Sitzung mit Mehrheitsprüfung oder Umlauf mit allen, Fundstelle als Text bis V2), beschlossener
  Betrag als Obergrenze ohne Bindung von Geld (F54); pflegen darf jedes Vorstandsmitglied (F53); abgelehnt und
  zurückgezogen endgültig (F55).
- Umsetzung nach ADR 0027: Projekt = beschlossener Wunsch, Budget = beschlossener Betrag plus Erhöhungen (nur mit
  Beschluss, F58); Stand in Umsetzung → umgesetzt → abgerechnet; Ausgaben ganz oder teilweise zuordnen und abrechnen nur
  der Kassenwart (F57), optional mit Zweckbindung (F59); Weiterleitung an den Träger mit Verwendungsbestätigung als Beleg
  (F56); Abrechnung zurücknehmen durch ein anderes Vorstandsmitglied (F60); Mittelverwendung je Jahr nach § 2 Abs. 2.
- Umsetzung nach ADR 0028 (Teilhabe-Fonds): Kostenübernahme ohne Namensfeld (Tag, Art, Anlass bis 80 Zeichen, Anzahl
  der Kinder, Betrag, ganz/teilweise), zusagen jedes Vorstandsmitglied (F61), optionaler Rahmen je Jahr per Beschluss
  als Obergrenze (F62), bezahlt nur über eine Ausgabe der Kategorie „Teilhabe (§ 2 Abs. 3)“ an Kita oder Veranstalter
  (F64) durch den Kassenwart, Vordruck „Bestätigung der Kita-Leitung“ als Beleg (F63); in der Mittelverwendung nur
  Summen.

### 2.6 Gremien (§§ 6–9)

**Vorstand (§ 7)**

- **Ämter** mit Amtszeit (2 Jahre, bleibt bis zur Neuwahl im Amt), Art „gewählt“ (MV) oder „hinzugewählt“
  (Nachwahl durch den Vorstand bei Ausscheiden, § 7 Abs. 1), Verweis auf den Wahlbeschluss.
- **Sitzung:** Einladung (Soll-Frist 1 Woche), Teilnehmer, **Beschlussfähigkeit** (mehr als die Hälfte anwesend; sonst
  erneute Einberufung binnen einer Woche, dann immer beschlussfähig – Hinweis in der Einladung), Beschlüsse mit
  Ja/Nein/Enthaltung (**Enthaltungen ungültig**, einfache Mehrheit, Stichentscheid Vorsitz bzw. Stellvertretung),
  Niederschrift mit Unterzeichnung durch Vorsitz und Schriftwart.
- **Umlaufbeschluss** (§ 7 Abs. 7): nur wenn **alle** Vorstandsmitglieder dem Verfahren zustimmen – die App sammelt die
  Zustimmungen digital und dokumentiert sie.
- **Besondere Mehrheiten:** Ausschluss eines Mitglieds ⅔ (§ 4 Abs. 4).

**Mitgliederversammlung (§§ 8–9)**

- **Ordentliche MV** jährlich im 1. Quartal; **außerordentliche** auf Vorstandsbeschluss oder Verlangen von ≥ 10 % der
  Mitglieder (schriftlich mit Gründen) – die App rechnet die 10 % aus der Mitgliederzahl.
- **Einladung** in Textform mit Tagesordnung **≥ 4 Wochen vorher** (Fristrechner, Versand per E-Mail bzw. Briefliste,
  Nachweis des Versanddatums).
- **Ergänzungsanträge** bis 1 Woche vorher, Bekanntgabe zu Beginn der Versammlung.
- **Anwesenheit** (stimmberechtigt ja/nein), **Beschlussfähigkeit** immer gegeben (§ 8 Abs. 5).
- **Mehrheiten** je Beschlussart (Kap. 5.3): einfache Mehrheit der abgegebenen Stimmen; Satzungs-/Zweckänderung ⅔ der
  anwesenden Stimmberechtigten und nur wenn als eigener TOP angekündigt; Mindestbeitrag ⅔ der anwesenden *Personen*;
  Auflösung ⅔ der anwesenden *Mitglieder* und nur in eigens einberufener MV.
- **Wahlen** (Vorstand, Kassenprüfer), **Entlastung**, Benennung des Protokollführers, Protokoll mit Unterzeichnung
  durch Vorsitz/Stellvertretung und Protokollführer.
- **Satzungsfassungen** mit Historie (Anhang der Satzung) und Verweis auf den Beschluss.

### 2.7 Kommunikation

- E-Mail-Versand an Mitglieder (Einladung MV, Beitragsinformation) über einen kostenlosen SMTP-Dienst
  (Kap. 8.3), sonst als Fallback Serienbrief/Adressliste zum Ausdrucken und `mailto:`-Liste (BCC). **Mahnungen**
  versendet die App nicht: Brief zum Drucken oder E-Mail-Text zum Kopieren für das Vereinspostfach (ADR 0016).
- Vorlagen (Aufnahmebestätigung, Kündigungsbestätigung, Mahnung, Einladung) mit Platzhaltern.

### 2.8 Verein & Einstellungen

- Vereinsdaten (§ 1), Registerdaten (nach Eintragung), Finanzamt/Bescheide, Bankverbindung, Gläubiger-ID.
- **Gründungs-Checkliste** (optional): Eintragung ins Vereinsregister über Notar, Antrag auf Feststellung nach § 60a AO,
  Konto, ggf. Transparenzregister-Prüfung – als einfache Checkliste mit Erledigt-Vermerk.

---

## 3. Datenschutz (§ 11 Satzung, DS-GVO)

### 3.1 Grundsätze

- **Datensparsamkeit:** nur Felder, die für Mitgliedschaft, Beitrag, Spendenbescheinigung oder Gremienarbeit nötig sind.
- **Zweckbindung & Need-to-know:** Zugriff nach Funktion (Kap. 4), technisch erzwungen durch Row Level Security in der
  Datenbank – nicht nur durch die Oberfläche.
- **Speicherort EU:** Supabase-Projekt in der Region Frankfurt (`eu-central-1`); Auftragsverarbeitungsvertrag (DPA)
  mit Supabase wird abgeschlossen.
- **Keine Tracker, keine externen Schriften/CDNs** im Frontend.

### 3.2 Rechte der Mitglieder (§ 11 Abs. 2)

| Recht | Umsetzung |
|---|---|
| Auskunft (Art. 15) | Export „Meine Daten“ als PDF/JSON – vom Mitglied selbst (mit Konto) oder vom Vorstand für das Mitglied |
| Berichtigung (Art. 16) | Mitglied ändert Kontaktdaten selbst bzw. Vorstand ändert; Änderungen im Protokoll |
| Löschung (Art. 17) | Löschkonzept: nach Austritt Reduktion auf das steuerlich Nötige, Löschung nach Ablauf der Aufbewahrungsfristen |
| Einschränkung (Art. 18) | Sperrvermerk am Mitglied (keine Verwendung außer Aufbewahrung) |
| Datenübertragbarkeit (Art. 20) | JSON/CSV-Export |
| Widerspruch (Art. 21) | z. B. gegen Nennung in Protokollen/Listen: Vermerk am Mitglied |

### 3.3 Aufbewahrung & Löschkonzept

| Daten | Aufbewahrung | danach |
|---|---|---|
| Stammdaten aktiver Mitglieder | Dauer der Mitgliedschaft | – |
| Stammdaten nach Austritt | Telefon, Volljährigkeit, Ansprechperson und E-Mail: beim Austritt leeren; Name und Anschrift bis Ende der steuerlichen Aufbewahrungsfrist der zugehörigen Buchungen | Anonymisierung (Name → „Ehemaliges Mitglied #123“, Anschrift entfernt; Verlauf des Mitglieds gelöscht) |
| Buchungen (mit Gegenpartei; ADR 0018) | 10 Jahre ab Ende des Kalenderjahres (§ 147 Abs. 1, 3 und 4 AO); der Name in der Gegenpartei bleibt bis dahin | Löschung (D2, eigene Funktion – Buchungen sind sonst unveränderlich) |
| Auslagen (ADR 0020) | erstattet: 8 Jahre ab Ende des Kalenderjahres der Erstattung (wie der Beleg); abgelehnt oder zurückgezogen: Datei sofort gelöscht, Antrag 1 Jahr; IBAN nur bis zur Erstattung, Ablehnung oder zum Rückzug | Löschung (D2) |
| Zweckbindungen (ADR 0021) | 10 Jahre ab Ende des Kalenderjahres der Auflösung bzw. der letzten Verwendung, wie die Buchungen; offene Bindungen nie | Löschung (D2) |
| Förderwünsche und Projekte (ADR 0026, 0027) | beschlossene 10 Jahre ab Ende des Kalenderjahres des Beschlusses, Projekte mit Ausgaben und Erhöhungen ab der Abrechnung (Nachweis der Mittelverwendung); abgelehnte und zurückgezogene 2 Jahre ab Ende des Kalenderjahres der Entscheidung; offene nie; wer erfasst, entschieden, zugeordnet, abgerechnet oder zurückgenommen hat, bleibt bis dahin | Löschung (D2) |
| Teilhabe-Fonds (ADR 0028) | bezahlte Kostenübernahmen 10 Jahre ab Ende des Kalenderjahres der Ausgabe; zurückgezogene 1 Jahr ab Ende des Jahres des Angebots; Beschlüsse zum Rahmen 10 Jahre ab Ende des Jahres | Löschung (D2) |
| Spenden und Spender (ADR 0024) | Spenden und ihr Nachweis (auch die Datei) 10 Jahre ab Ende des Kalenderjahres der Spende, wie die Buchungen; nicht zugeordnete Dateien unter `spenden/` bei der Bereinigung; externe Spender 10 Jahre nach der letzten Spende, ohne Spende 1 Jahr; bei Mitgliedern folgt die Anonymisierung dem Mitglied (die Spender-Zeile vorher behandeln); wer angelegt, erfasst, storniert hat, wird mit dem Mitglied geleert | Löschung, Leeren (D2) |
| Kassenprüfungen und Prüfvermerke (ADR 0023) | Prüfung 10 Jahre ab Ende des Kalenderjahres des Prüfungsabschlusses; Vermerke mit ihrer Buchung (10 Jahre ab Ende des Buchungsjahres); wer vermerkt, gefragt, geantwortet, abgeschlossen hat, wird mit dem Mitglied geleert | Löschung, Leeren (D2) |
| Jahresabschlüsse (ADR 0022) | 10 Jahre ab Ende des Kalenderjahres des Abschlusses (§ 147 AO, wie die Buchungen); der Stand der Rechnung enthält keine Gegenparteien; wer abgeschlossen, beantragt, freigegeben hat, wird mit dem Mitglied geleert | Löschung, Leeren (D2) |
| Belege (Datei und Zeile; ADR 0019) | 8 Jahre ab Ende des Kalenderjahres (§ 147 Abs. 3 und 4 AO); falsche Dateien vorher zurückziehen (Vier-Augen-Prinzip); Dateien ohne Beleg (abgebrochener Upload) nur bis zur Bereinigung | Löschung von Datei und Zeile (D2, eigene Funktion; Dateien ohne Beleg nach 30 Tagen) |
| Zuwendungsbestätigungen (Doppel und Posten; ADR 0025) | 10 Jahre ab Ende des Kalenderjahres der Ausstellung (§ 50 Abs. 7 EStDV, F52), stornierte ebenso; das Doppel bleibt bis dahin auch bei der Anonymisierung von Mitglied oder Spender unverändert; wer ausgestellt, unterschrieben, storniert hat, wird danach geleert | Löschung (D2) |
| Konten und Kategorien | dauerhaft (keine Personendaten; Hinweis an der Barkasse nur mit Amt) | – |
| Protokolle, Beschlüsse | dauerhaft (Vereinsgeschichte, Register) | – |
| Ämter (wer hatte wann welches Amt) | dauerhaft wie Beschlüsse (Wahl, Entlastung) | – |
| Konto (Anmeldung) und Verknüpfung mit dem Mitglied | bis zum Ende von Amt bzw. Mitgliedschaft | Konto löschen (Übergabe-Checkliste) |
| Protokoll der Einladungen (wer wen wann eingeladen hat) | 2 Jahre wie das Änderungsprotokoll; mit dem Mitglied gelöscht | Löschung (D2) |
| Angaben zum Ende (Eingang und Form der Kündigung; Datum, Form und Stimmen eines Ausschlusses) | wie die Stammdaten nach Austritt (Nachweis) | mit der Anonymisierung leeren (D2); der Ausschlussbeschluss bleibt im Protokoll der Vorstandssitzung |
| Anmelde- und Sitzungsprotokolle (Supabase Auth: IP-Adresse, Browser) | 90 Tage | Löschung (bis D2 von Hand, SUPABASE.md) |
| Abgelehnte und zurückgezogene Aufnahmeanträge (samt Online-Mandat) | 6 Monate nach Beschluss (abgelehnt) bzw. Antrag (zurückgezogen) | Löschung samt Verlauf (bis D2 von Hand, SUPABASE.md) |
| Online-Anträge, als Spam verworfen (ADR 0012) | sofort, samt Online-Mandat (Kontoinhaber, IBAN) | samt Änderungsprotokoll (nur „gelöscht“ mit Person und Zeitpunkt bleibt) |
| Begrenzung des Online-Formulars (Hash aus IP-Adresse, Datum und Secret) | 24 Stunden (Löschung spätestens beim nächsten Aufruf des Formulars) | Löschung |
| Beitrag, Einzugsmonat, Ermäßigung/Erlass (ADR 0013) | wie die Stammdaten nach Austritt | Löschung bzw. Anonymisierung (D2) |
| Angabe der gemeinnützigen Arbeit bei Ermäßigung/Erlass | ein Jahr nach Ende des Beitragsjahres | leeren, auch im Änderungsprotokoll (D2) |
| Sollstellungen (Beitrag je Beitragsjahr) | 10 Jahre als Buchungsgrundlage (§ 147 AO) | Löschung; bis dahin am anonymisierten Mitglied |
| Zahlungen auf Beiträge (mit Storno-Grund) | 10 Jahre als Buchungsgrundlage (§ 147 AO) | Löschung; bis dahin am anonymisierten Mitglied |
| Lastschrift-Mandat: IBAN (ADR 0017) | 14 Monate nach dem letzten Einzug bzw. dem Ende des Mandats (Erstattungsfrist bei bestrittenem Mandat 13 Monate) | Löschung (bis D2 von Hand, SUPABASE.md) |
| Lastschrift-Mandat mit gekürzter IBAN, Vorabinformationen (ADR 0017) | wie die Stammdaten nach Austritt | Löschung bzw. Anonymisierung (D2); mit dem Mitglied gelöscht |
| Reservierte Mandatsreferenz (Referenz, Mitglied, Zeitpunkt; ADR 0017) | wie das Mitglied | mit dem Mitglied gelöscht |
| Lastschriftläufe und Lastschriften (ohne IBAN; ADR 0017) | 10 Jahre als Buchungsgrundlage wie Zahlungen (§ 147 AO) | Löschung; bis dahin am anonymisierten Mitglied – Mandate mit Lastschriften werden bis dahin nicht gelöscht, sondern anonymisiert (Kontoinhaber, gekürzte IBAN; D2) |
| Mahnungen (ADR 0016) | ein Jahr nach Ende des Jahres, in dem der gemahnte Beitrag beglichen oder storniert wurde; nach einem Ausschluss wie die Angaben zum Ende | Löschung (bis D2 von Hand, SUPABASE.md); spätestens mit der Anonymisierung |
| Anträge ohne Entscheidung bzw. ohne Aushändigung | nach 12 Monaten prüfen (zurückziehen oder abschließen) | Anzeige fälliger Fälle mit D2 |
| Änderungsprotokoll (Audit, ADR 0011) | 2 Jahre; Einträge zu gelöschten oder anonymisierten Mitgliedern mit diesen, ihre Nennung als ändernde Person (`geaendert_von_mitglied`) geleert | Löschung (D2) |

Die App zeigt fällige Löschungen an; gelöscht wird erst nach Bestätigung durch den Vorstand.

### 3.4 Pflichtdokumente

Verzeichnis der Verarbeitungstätigkeiten, Datenschutzhinweise für Mitglieder (Beitrittserklärung), Verpflichtung der
Vorstandsmitglieder auf Vertraulichkeit (§ 11 Abs. 3), Impressum/Datenschutzerklärung der Web-App. Vorlagen liegen
unter [`docs/datenschutz/`](datenschutz/README.md) (G7); Impressum und Datenschutzerklärung stehen in der App, die
Namen der Vertreter pflegt der Administrator in der Tabelle `verein` (nicht im Repository).

### 3.5 Besonders schutzwürdig: Kostenübernahmen für Kinder

Ob eine Familie Kosten nicht tragen kann, ist eine sensible Information. Daher: **keine Namen von Kindern oder Eltern**
in der App. Erfasst werden Anlass, Betrag, Anzahl und die Bestätigung der Kita-Leitung.

---

## 4. Rollen & Berechtigungen

Berechtigungen ergeben sich aus dem **aktuellen Amt** (Tabelle `aemter` mit Zeitraum) – endet die Amtszeit, endet der
Zugriff automatisch. Zusätzlich gibt es die technische Rolle `admin` (Einrichtung, Notfall) und optional `kita`.

| Bereich | Vorsitz / Stellv. | Kassenwart | Schriftwart & Kassenprüfer | Mitglied (eigenes) | Kita |
|---|---|---|---|---|---|
| Mitglieder: lesen | ✅ | ✅ | ✅ | nur sich | – |
| Mitglieder: bearbeiten, aufnehmen | ✅ | ✅ | ✅ | Kontaktdaten | – |
| Beiträge, SEPA | ✅ (Vertretung; Mindestbeitrag nach MV-Beschluss, Storno; Mandate nur mit gekürzter IBAN, keine Lastschriftläufe) | ✅ (nicht für sich selbst: Ermäßigung, Storno; Zahlungen auch die eigene; eigene Mahnung nur der Kassenwart); Lastschrift-Mandate, IBAN der Mitglieder und SEPA-Läufe **nur der Kassenwart** (ADR 0017) | lesen; Beitrag laut Antrag wird mit der Aushändigung übernommen (B2c) | nur eigene (D4) | – |
| Mindestbeitrag (Betrag, gültig ab) lesen | ✅ | ✅ | ✅ | ✅ (auch ohne Anmeldung, Formular „Mitglied werden“) | ✅ |
| Buchungen, Belege | lesen | ✅ + Rückfragen der Kassenprüfung beantworten | lesen + Prüfvermerk (nicht zu Buchungen, die ihn betreffen) | – | – |
| Auslagen freigeben | ✅ (nicht eigene) | ✅ (nicht eigene) | ✅ (nicht eigene) | einreichen | – |
| Spenden, Zuwendungsbestätigungen | lesen | ✅ | lesen | nur eigene (D4; bis dahin nichts, ADR 0024/0025) | – |
| Förderwünsche | ✅ | ✅ | ✅ | – | einreichen, eigene sehen |
| Teilhabe-Fonds (Kostenübernahmen ohne Namen, ADR 0028) | ✅ (zusagen, Rahmen) | ✅ + als bezahlt eintragen | ✅ (zusagen, Rahmen) | – | – |
| Sitzungen, Beschlüsse, Protokolle | ✅ | ✅ | ✅ (Protokoll) | MV-Protokolle lesen | – |
| Einstellungen, Ämter | ✅ | lesen | lesen | – | – |
| Ein-/Austritt eines Mitglieds (Aushändigung nach Aufnahme: jedes Vorstandsmitglied, M3) | ✅ | – | – | – | – |
| Konten verknüpfen (wer hat ein Konto) | lesen (Einladen ab G5c) | – | – | nur sich | – |

> Festgeschrieben in [ADR 0009](adr/0009-mitglieder-aemter-konten.md) (Beiträge: [ADR 0013](adr/0013-beitraege.md), Beitrag im Antrag: [ADR 0014](adr/0014-beitrag-im-antrag.md), Zahlungen: [ADR 0015](adr/0015-zahlungen.md), Mahnungen und Bankverbindung des Vereins (`verein_intern`, nur Vorstand): [ADR 0016](adr/0016-mahnungen.md)) und `supabase/tests/mitglieder_aemter.test.sql`.
> Dazu: Jede Person hat höchstens ein Amt zugleich; Ämter werden beendet, nicht gelöscht; der technische
> Administrator (Einrichtung, nur per SQL eingetragen) darf Mitglieder, Ämter und Verknüpfungen pflegen.
> Die genaue Matrix wird je Schritt als Test (pgTAP) festgeschrieben; jede Tabelle hat Policies, und für jede Policy
> gibt es einen Test, der Zugriff *und* Ablehnung prüft.

---

## 5. Technische Architektur

### 5.1 Überblick

```
┌──────────────────────────── Browser ────────────────────────────┐
│  Web-App (statisch, GitHub Pages)                                │
│  Preact + Signals · Vite · Hash-Routing                          │
│  ├─ js/regeln/   Satzungsregeln als reine Funktionen (Fristen,   │
│  │               Mehrheiten, Beiträge) – ohne DOM, voll getestet │
│  ├─ js/daten/    Zugriffsschicht auf Supabase (supabase-js)      │
│  └─ js/ui/       Oberfläche (JSX)                                │
└───────────────┬─────────────────────────────────────────────────┘
                │ HTTPS (anon key + JWT des Nutzers)
┌───────────────▼──────────── Supabase (Free, EU) ────────────────┐
│ Auth (Magic Link / Passwort) · Postgres mit RLS · Storage (Belege)│
│ Edge Functions (nur wo nötig: Einladen, E-Mail, öffentlicher     │
│ Beitrittsantrag mit Spam-Schutz)                                 │
└──────────────────────────────────────────────────────────────────┘
GitHub Actions: CI (Lint, Typprüfung, Unit, DB-Tests, E2E), Deploy Pages,
                Migrationen ausrollen, wöchentlicher Keep-alive, verschlüsselte Sicherung
```

### 5.2 Frontend (wie [method-commons/raci-app](https://github.com/method-commons/raci-app))

- **Vite** als Build, **Preact 10** mit **@preact/signals**, JavaScript mit **JSDoc-Typen** und `tsc --noEmit`
  (kein TypeScript-Build-Schritt), **ESLint**.
- **Hash-Routing** (`#/mitglieder/42`) – GitHub Pages kennt keine Rewrites; `base: './'` in Vite.
- **Design-Tokens** in `css/tokens.css` (hell/dunkel nach Systemeinstellung), Kaskaden-Ebenen, Druck-CSS für
  Bestätigungen, Protokolle und Jahresrechnung (PDF über „Drucken“ des Browsers).
- **Texte** zentral in `js/texte.js` (nur Deutsch; ADR 0005).
- **Mobil nutzbar** (Belege fotografieren, Anwesenheit in der MV erfassen).
- **Keine externen Ressourcen** zur Laufzeit außer Supabase (Datenschutz, CSP).

### 5.3 Satzungsregeln als Code (`js/regeln/`)

Alles, was aus der Satzung *berechnet* wird, ist eine reine Funktion mit Unit-Tests (hohe Mindestabdeckung) und
Verweis auf den Paragraphen im JSDoc. Beispiele:

| Funktion | Satzung |
|---|---|
| `kuendigungWirksamZum(eingangsdatum)` | § 4 Abs. 3 |
| `ausschlussreif(beitrag, stichtag)`, `ausschlussMoeglichAb(einzugAm, gemahntAm)` | § 4 Abs. 3 |
| `mvEinladungSpaetestens(termin)`, `ergaenzungsantragFrist(termin)`, `istErstesQuartal(termin)`, `einladungBeiSchliessungBis(bekannt)` | § 8 Abs. 1–2, § 10 Abs. 2 |
| `minderheitsverlangenErreicht(anzahlAntragsteller, mitgliederzahl)` | § 8 Abs. 1 |
| `vorstandEinladungSpaetestens(sitzung)`, `vorstandEinberufungVerlangt(verlangen, vorstand)`, `vorstandBeschlussfaehig(anwesend, vorstand, erneut)`, `erneuteEinberufungBis(sitzung)` | § 7 Abs. 3–4 |
| `stichentscheidDurch(anwesend)`, `umlaufMoeglich(zustimmungen, vorstand)` | § 7 Abs. 5, 7 |
| `ergebnis(beschlussart, stimmen, versammlung)` – je Art die richtige Bezugsgröße und Mehrheit | § 4 Abs. 4, § 5 Abs. 2, § 7 Abs. 5, § 8 Abs. 3–6, § 10 |
| `amtszeitEnde(wahldatum)`, `neuwahlFaellig(wahl, tag)` | § 7 Abs. 1 |
| `mindestbeitrag(jahr, beschluesse)`, `beitragGueltig(betrag, jahr)` | § 5 |
| `spendeHindernis(buchung, kategorie, storniert)` – Spende nur aus einer Einnahme, nicht aus Beiträgen | § 2 Abs. 2 a, § 5 Abs. 1 |

Ändert die MV die Satzung, werden zuerst diese Funktionen und ihre Tests angepasst (Agent `satzung-pruefer`).

### 5.4 Backend: Supabase

- **Datenbankschema als Migrationen** unter `supabase/migrations/*.sql` (Supabase CLI), lokal mit `supabase start`
  (Docker) – identisch in CI.
- **Row Level Security auf jeder Tabelle**, Hilfsfunktionen wie `hat_amt('kassenwart')` (`security definer`, stabil),
  Policies getrennt für `select/insert/update/delete`.
- **Tests der Policies mit pgTAP** (`supabase test db`) – Zugriff und Ablehnung je Rolle.
- **Integrität in der Datenbank:** Beträge in Cent (`bigint`), Prüfbedingungen (z. B. Beitrag ≥ Mindestbeitrag),
  gesperrte Jahre per Trigger, Änderungsprotokoll (`audit_log`, ADR 0011) per Trigger auf jeder fachlichen Tabelle.
- **Storage:** privater Bucket `belege` mit Policies analog zu den Buchungen; Abruf angemeldet als Blob (Fotos als Vorschau,
  PDF zum Herunterladen), keine signierten oder öffentlichen Links (ADR 0019, Nachtrag K2b).
- **Edge Functions** (Deno) nur für Dinge, die den Service-Key brauchen: Nutzer einladen, E-Mails versenden,
  öffentliches Beitrittsformular annehmen (mit Rate-Limit/Captcha).
- **Generierte Typen** (`supabase gen types`) als JSDoc-Grundlage für die Zugriffsschicht.

### 5.5 Authentifizierung

- **Magic Link per E-Mail** (kein Passwort zu merken); Passwort-Anmeldung vorerst nicht (Backlog).
- **Kein offenes Registrieren:** Konten entstehen nur durch Einladung (zunächst im Supabase-Dashboard durch den
  Administrator, ab G5 in der App durch den Vorstand); Selbstregistrierung ist in Supabase abgeschaltet.
- Redirect-URL auf die GitHub-Pages-Adresse; Sitzung im Browser (supabase-js).

### 5.6 Qualität & Tests

| Ebene | Werkzeug | Läuft |
|---|---|---|
| Lint | ESLint | jeder PR |
| Typen | `tsc --noEmit` (JSDoc) | jeder PR |
| Regeln/Logik | Vitest mit Mindestabdeckung | jeder PR |
| Datenbank, RLS | pgTAP über `supabase test db` | jeder PR |
| Oberfläche | Playwright gegen den Build und lokales Supabase | jeder PR |
| Manuell | Testplan `docs/TESTPLAN.md` (z. B. echte E-Mail, Bank-Import, Druck) | je Schritt mit Begründung |

---

## 6. Repository-Struktur

```
admin-app/
├─ AGENTS.md                 # verbindliche Regeln (Menschen + KI-Agenten)
├─ CLAUDE.md                 # → AGENTS.md
├─ CONTRIBUTING.md           # Ablauf für Beiträge
├─ CHANGELOG.md
├─ README.md
├─ .claude/agents/           # spezialisierte Prüf-Agenten (Satzung, RLS/Datenschutz)
├─ .github/                  # CI, Deploy, Keep-alive, PR-Vorlage
├─ docs/
│  ├─ KONZEPT.md             # dieses Dokument
│  ├─ ROADMAP.md             # Schritte mit „Prüfen“
│  ├─ TESTPLAN.md            # manuelle Tests
│  ├─ adr/                   # Architekturentscheidungen
│  ├─ satzung/               # Satzung als Markdown + Fassungen
│  ├─ datenschutz/           # VVT, Hinweise, Löschkonzept
│  └─ mockups/               # statische HTML-Mockups + PNG, vor jeder Oberfläche
├─ supabase/
│  ├─ config.toml
│  ├─ migrations/            # Schema, RLS, Trigger
│  ├─ tests/                 # pgTAP
│  ├─ functions/             # Edge Functions
│  └─ seed.sql               # fiktive Testdaten
├─ js/
│  ├─ regeln/                # Satzungsregeln (rein, getestet)
│  ├─ daten/                 # Supabase-Zugriff
│  ├─ ui/                    # Oberfläche
│  └─ texte.js
├─ css/
├─ tests/unit/, tests/e2e/
├─ index.html, vite.config.js, package.json
```

---

## 7. Betrieb

### 7.1 Umgebungen

| Umgebung | Frontend | Supabase |
|---|---|---|
| Lokal | `npm run dev` | `supabase start` (Docker), Testdaten aus `seed.sql` |
| CI | Build | `supabase start` im Runner |
| Produktion | GitHub Pages (`main`) | Supabase-Projekt „sternschnuppe“ (Free, Frankfurt) |

Eine eigene Staging-Instanz ist nicht nötig (Free Tier erlaubt zwei Projekte; bei Bedarf möglich).

### 7.2 Ausrollen

- Push auf `main` → CI grün → Pages-Deployment.
- Migrationen: Workflow „DB ausrollen“ (manuell gestartet oder bei Änderungen unter `supabase/migrations/`) mit
  `supabase db push`; Zugangsdaten als GitHub-Secrets.

### 7.3 Sicherung

- Supabase Free enthält keine herunterladbaren Backups. Daher: wöchentlicher GitHub-Action-Lauf mit `pg_dump`,
  **verschlüsselt** (age/GPG, Schlüssel nur beim Vorstand) und als Artefakt mit begrenzter Aufbewahrung – bei einem
  öffentlichen Repository wäre ein unverschlüsseltes Artefakt für Dritte abrufbar.
- Zusätzlich Export „Alles als CSV/JSON“ in der App für den Kassenwart.
- Belege (Storage) werden in die Sicherung einbezogen.

---

## 8. Kostenfreier Betrieb – Grenzen und Gegenmaßnahmen

| Dienst | Kostenlos | Grenze | Bedeutung für uns / Gegenmaßnahme |
|---|---|---|---|
| GitHub Pages | ja, für **öffentliche** Repos (Free-Organisation) | 1 GB, 100 GB Traffic/Monat | Code ist öffentlich – kein Problem, solange **keine Daten und Geheimnisse** im Repo liegen (anon key ist öffentlich vorgesehen) |
| GitHub Actions | unbegrenzt für öffentliche Repos | – | CI, Deploy, Keep-alive, Sicherung |
| Supabase Free | ja | 500 MB DB, 1 GB Storage, 50.000 MAU, 2 Projekte | für einen Kita-Förderverein weit ausreichend; Belege komprimieren (Bilder verkleinern im Browser) |
| Supabase Pausierung | – | **Pausiert nach 7 Tagen ohne Aktivität** | wöchentlicher Keep-alive-Workflow (einfache Abfrage) |
| Supabase Auth-E-Mails | eingebauter Versand nur sehr begrenzt (wenige Mails/Stunde, nur für Test) | – | Versand über das web.de-Postfach des Vereins als SMTP (F4, ADR 0004 Nachtrag); für Rundmails (V7) ggf. eigene Domain |

> Die Grenzen werden im jeweiligen Roadmap-Schritt gegen die aktuellen Bedingungen der Anbieter geprüft und hier
> nachgetragen.

---

## 9. Hinweise zur Satzung (keine Rechtsberatung)

Beim Lesen der Satzung aufgefallen – relevant für die App, ggf. für eine künftige Satzungsänderung:

1. **Kassenprüfer im Vorstand** (§ 7 Abs. 1d): Der Schriftwart ist zugleich Kassenprüfer und damit Teil des Vorstands,
   der geprüft und entlastet wird. Die App bildet das so ab (Lesezugriff + Prüfvermerke); unabhängige Kassenprüfer
   wären üblicher. *Entschieden (F41):* Kassenprüfer ist das Vorstandsamt Schriftwart, keine Prüfer außerhalb.
   *Auslegung zu § 9 Abs. 1:* Die Empfehlung im Prüfbericht gilt der Entlastung des Vorstands; die Mitgliederversammlung
   entscheidet über die Entlastung des Vorstands und die des Kassenprüfers gesondert. Der Prüfer prüft keine Buchungen,
   die ihn selbst betreffen (eigener Beitrag, eigene Auslage – ADR 0023) – *zur Bestätigung durch den Vorstand.*
2. **Unterschiedliche Bezugsgrößen für ⅔-Mehrheiten:** „anwesende Personen“ (§ 5 Abs. 2), „anwesende
   Stimmberechtigte“ (§ 8 Abs. 6), „anwesende Mitglieder“ (§ 10 Abs. 1). Die App rechnet je Beschlussart mit der
   jeweiligen Bezugsgröße und zeigt sie an.
3. **Enthaltungen in der MV:** Für den Vorstand sind Enthaltungen ausdrücklich ungültig (§ 7 Abs. 5), für die MV nicht
   geregelt. Die App wertet „Mehrheit der abgegebenen Stimmen“ ohne Enthaltungen (übliche Auslegung) – *entschieden (F5)*.
4. **Doppelte Nennung** der Einberufung in § 7 Abs. 2, Tippfehler „dass“ in § 4 Abs. 7 – redaktionell.
5. **„Schriftlich“** bei Kündigung/Antrag: Ob eine E-Mail genügt, ist eine Auslegungsfrage; die App erfasst die Form
   (Brief, E-Mail, Formular) mit Eingangsdatum.
6. **Beitragsjahr** (§ 5): nicht definiert. Die App nutzt 12 Monate ab Beitrittsmonat (Kap. 2.2). Empfehlung: in der
   ersten MV (Q1 2027) beschließen, z. B. *„Das Beitragsjahr umfasst zwölf Monate und beginnt mit dem Monat, in dem die
   Mitgliedschaft wirksam wird. Der Beitrag ist zu Beginn des Beitragsjahres fällig.“* – samt Regel für den Austritt.
   Würde das Beitragsjahr als Kalenderjahr verstanden, wäre ein Einzug erst im Beitrittsmonat des Folgejahres keine
   Vorauszahlung mehr (§ 5 Abs. 3).
7. **Stimmrecht juristischer Personen** (§ 4 Abs. 6–7): Die Altersgrenze kann eine Organisation nie erfüllen. Die App
   legt aus: juristische Personen und Personenvereinigungen sind stimmberechtigt und stimmen durch eine
   vertretungsberechtigte bzw. bevollmächtigte Person ab („persönlich“, Abs. 6). Alternativen: nicht stimmberechtigt
   (strenger Wortlaut) oder nur, wenn die abstimmende Person volljährig ist.
   *Entschieden (F11)* (`JURISTISCHE_PERSONEN_STIMMBERECHTIGT` in `js/regeln/mitgliedschaft.js`).
8. **Antrag zurückgezogen** (§ 4 Abs. 1–2): Die Satzung regelt nicht, was mit einem Antrag geschieht, der zurückgezogen
   wird oder sich vor der Aushändigung erledigt (z. B. Tod). Die App kennt dafür den Status `zurueckgezogen` – es besteht
   dann nie eine Mitgliedschaft. *Entschieden (F12).*
9. **Kündigung wirkt zum 31.12.** (§ 4 Abs. 3): Die Satzung nennt nur die Frist („mindestens 4 Wochen vor Ende des
   Kalenderjahres“). Die App legt aus: wirksam zum 31.12.; spätester Eingang 3.12.; verspätet zum 31.12. des
   Folgejahres (nächster zulässiger Termin). Eine zugegangene Kündigung lässt sich nicht einseitig zurücknehmen;
   Fehleingaben korrigiert der Administrator. Eine außerordentliche Kündigung aus wichtigem Grund ist gesetzlich
   immer möglich, wird von der App aber nicht eigens abgebildet. Einen späteren Wunschtermin bildet die App nicht ab
   (Nr. 14). *Entschieden (F13).*
10. **Ausschluss wirksam am Tag des Beschlusses** (§ 4 Abs. 3): Üblich ist auch „mit Zugang der Mitteilung“. Die App
    legt den Beschlusstag zugrunde; Amt und Stimmrecht bestehen bis zum Ende dieses Tages. *Entschieden (F14).*
11. **Zweidrittelmehrheit beim Ausschluss** (§ 4 Abs. 4): Die Satzung nennt keine Bezugsgröße. Die App zählt wie bei
    allen Vorstandsbeschlüssen nur gültige Stimmen, Enthaltungen nicht (§ 7 Abs. 5). Folge: 1 Ja, 0 Nein, 3
    Enthaltungen wäre ein Ausschluss. Alternativen: ⅔ der anwesenden oder aller Vorstandsmitglieder (bei vier
    Mitgliedern dann 3 Ja). *Entschieden (F16):* nur gültige Stimmen.
12. **Beschlussfähigkeit und Umlauf beim Ausschluss** (§ 7 Abs. 4 und 7): Die App prüft nicht, ob mehr als die Hälfte
    des Vorstands mitgestimmt hat bzw. alle dem Umlaufverfahren zugestimmt haben – das kommt mit den Sitzungen
    (Phase 6). Bis dahin trägt der Vorstand nur ordnungsgemäß gefasste Beschlüsse ein; der Dialog weist darauf hin.
    *Entschieden (F17).* Gilt ebenso für Beschlüsse über Förderwünsche (ADR 0026): Hinweis, wenn nicht mehr als die
    Hälfte der Vorstandsmitglieder am Tag abgestimmt hat (Anwesende ohne Stimme und die erneut einberufene Sitzung kennt
    die App erst mit V2).
13. **Kündigung per E-Mail** (§ 4 Abs. 3, „schriftlich“, vgl. Nr. 5): Die App nimmt Brief und E-Mail an.
    *Entschieden (F18):* Eine E-Mail genügt.
14. **Späterer Wunschtermin bei der Kündigung** (F13): Die App setzt immer den frühestmöglichen Termin. Einen
    späteren 31.12. auf Wunsch des Mitglieds kann sie mit einem eigenen Feld nachtragen. *Entschieden (F19):* wird
    nicht gebraucht; ein Mitglied, das später gehen möchte, kündigt später.
15. **Erlöschen bei Personenvereinigungen** (§ 4 Abs. 3): Die Satzung nennt nur den „Verlust der Rechtspersönlichkeit
    bei juristischen Personen“. Die App behandelt auch die Auflösung einer Personenvereinigung (ohne
    Rechtspersönlichkeit) als Erlöschen. *Vom Vorstand zu bestätigen (F20).*
16. **Ausschluss im Umlaufverfahren** (§ 7 Abs. 7): „wenn alle Vorstandsmitglieder dem Gegenstand der
    Beschlussfassung zustimmen“ lässt sich als Zustimmung zum Verfahren (dann gilt die Zweidrittelmehrheit) oder als
    Einstimmigkeit in der Sache lesen (dann wäre ein Ausschluss im Umlauf nur einstimmig möglich). Die App folgt
    bisher der ersten Lesart (Kap. 2.6). *Vom Vorstand zu entscheiden (F21).* Für Zweckbindungen aus einem
    Umlaufbeschluss (ADR 0021) und für Beschlüsse über Förderwünsche (ADR 0026) verlangt die App die Zustimmung aller
    Vorstandsmitglieder in der Sache – bei Förderwünschen auch für eine Ablehnung; das erfüllt beide Lesarten.
17. **Ausschluss eines Vorstandsmitglieds** (§ 4 Abs. 4, § 7 Abs. 5): Ob das betroffene Vorstandsmitglied mitstimmt,
    regelt die Satzung nicht. Die App zählt die eingetragenen Stimmen. *Vom Vorstand zu entscheiden (F22).*
18. **Verschobener Einzugsmonat** (§ 5 Abs. 3, Kap. 2.2): Fällig ist der Beitrag zu Beginn des Beitragsjahres. Verschiebt
    der Kassenwart den Einzugsmonat, wertet die App das als Stundung: Rückstand und Frist für den Ausschluss beginnen
    erst am Ersten des Einzugsmonats (`einzugAm`). *Entschieden (F23).*
19. **Ermäßigung unter dem Mindestbeitrag** (§ 4 Abs. 9, § 5 Abs. 1): Der Vorstand kann den Beitrag „ermäßigen oder
    erlassen“; die App lässt eine Ermäßigung auch unter den Mindestbeitrag zu (ein Erlass ist 0 €). *Entschieden (F24).*
20. **Beitrag nach einer Kündigung** (§ 5 Abs. 3, Kap. 2.2): Die Satzung verlangt den Beitrag bis zum Ende der
    Mitgliedschaft. Erwogen war, auf Beiträge zu verzichten, die nach Eingang einer Kündigung fällig werden.
    *Entschieden (F25): kein Verzicht* – der Beitrag wird erhoben, solange bei Fälligkeit die Mitgliedschaft besteht.
21. **Frist für den Ausschluss wegen Rückstands** (§ 4 Abs. 3): „trotz Mahnung länger als ein halbes Jahr im Rückstand“.
    Die App rechnet das halbe Jahr ab Fälligkeit (bzw. Einzug, Nr. 18); gemahnt sein muss irgendwann danach und bis
    zum Stichtag. Alternative: Frist erst ab der Mahnung. *Entschieden (F26): ab Fälligkeit.*
22. **Mindestbeitrag unter 12,00 €?** (§ 5 Abs. 1–2): § 5 Abs. 1 nennt „mindestens 12,00 EUR“, Abs. 2 lässt die MV den
    Mindestbeitrag ändern. Ob sie ihn auch unter 12,00 € senken darf, ist offen; die App erlaubt jeden Betrag über 0 €.
    Ebenso offen war, ob Gäste zu den „anwesenden Personen“ der Zweidrittelmehrheit zählen. *Entschieden (F27):* Die
    MV darf den Mindestbeitrag auch unter 12,00 € senken (die App verlangt nur mehr als 0 €); Gäste zählen nicht –
    „anwesende Personen“ sind die anwesenden Mitglieder bzw. deren Vertretung.
23. **Auslagenersatz für Helfer** (§ 7 Abs. 8, § 3 Abs. 3; F32): § 7 Abs. 8 gibt den Anspruch nur Vorstandsmitgliedern.
    Die App erstattet auch Helfern (mit oder ohne Mitgliedschaft) ihre belegten Auslagen. *Auslegung:* Das ist Ersatz von
    Aufwendungen für einen Auftrag des Vereins (§ 670 BGB), keine Zuwendung und keine Vergütung im Sinne von § 3 Abs. 3
    – zur Bestätigung durch den Vorstand.
24. **Eigenbeleg als „Vorlage der Belege“** (§ 7 Abs. 8): Fehlt die Quittung (verloren, Automat), akzeptiert die App
    einen unterschriebenen Eigenbeleg (ADR 0019). *Auslegung:* Ein begründeter Eigenbeleg genügt, die Freigabe durch ein
    anderes Vorstandsmitglied prüft ihn – zur Bestätigung durch den Vorstand.
25. **Freigrenze der zeitnahen Mittelverwendung** (§ 55 Abs. 1 Nr. 5 Satz 4 AO; F37): Bei jährlichen Einnahmen bis
    45.000 € gilt die Frist nicht. Die App blendet „verwenden bis“ deshalb vorerst aus; der Kassenwart schaltet es ein,
    falls der Verein darüber liegt – *mit dem Steuerberater zu klären*.
26. **Umwidmung zweckbezogener Spenden** (§ 2 Abs. 4, § 3 Abs. 2; ADR 0021): Entfällt der Zweck, verwendet der Verein den
    Rest nur mit Zustimmung des Spenders anders (umwidmen, frei verwenden) oder zahlt ihn zurück; die App hält Datum
    und Form der Zustimmung fest – *mit dem Steuerberater zu klären*, ob eine Rückzahlung nötig ist.
27. **Abschluss und Aufstellung der Jahresrechnung** (§ 7 Abs. 2; F38, ADR 0022): Die Satzung weist die Aufstellung dem
    Vorstand zu. *Auslegung:* Der Abschluss in der App durch den Kassenwart ist nur die Sperre der Buchführung; der
    Vorstand stellt die Jahresrechnung auf bzw. billigt sie gesondert (ggf. als Beschluss nach § 7 Abs. 5) vor der
    Vorlage an die Mitgliederversammlung – *vom Vorstand zu entscheiden*, ob ein Beschluss gewollt ist.
28. **Ende der Amtszeit und fällige Neuwahl** (§ 7 Abs. 1, § 8 Abs. 1; V1): „auf die Dauer von 2 Jahren“ – die App
    rechnet das Ende nach §§ 187 f. BGB auf den zweiten Jahrestag der Wahl. Weil die ordentliche MV im ersten Quartal
    liegt und der Tag schwankt, gilt die Neuwahl als fällig in jeder MV im Kalenderjahr des Amtsendes oder später (z. B.
    gewählt am 15.03.2026 → Neuwahl in der MV 2028, auch am 10.03.2028). Hinzugewählte (Nachwahl durch den Vorstand)
    wählt die nächste MV. *Auslegung – zur Bestätigung durch den Vorstand.*
29. **Einladungsfrist der MV ab Versand oder Zugang** (§ 8 Abs. 2): „mindestens 4 Wochen vorher“. Die App rechnet ab dem
    Versand und empfiehlt bei Briefen einige Tage Puffer. *Auslegung – zur Bestätigung durch den Vorstand.*
30. **Einladung bei Schließung der Kita** (§ 10 Abs. 2): „mit einer Frist von vier Wochen nach Bekanntwerden“ liest die
    App als Einladung spätestens vier Wochen nach Bekanntwerden (die Einladungsfrist von 4 Wochen nach § 8 Abs. 2 gilt
    zusätzlich). Alternative: Versammlung binnen vier Wochen. *Auslegung – vom Vorstand zu klären.*
31. **Bezugsgröße „Vorstandsmitglieder“ bei freiem Amt** (§ 7 Abs. 3, 4, 7): Ein Drittel (Verlangen), mehr als die Hälfte
    (Beschlussfähigkeit) und „alle“ (Umlauf) rechnet die App mit den besetzten Ämtern, nicht mit den vier Sitzen der
    Satzung. *Auslegung – zur Bestätigung durch den Vorstand.*
32. **Stichentscheid ohne Vorsitz und Stellvertretung** (§ 7 Abs. 5, § 8 Abs. 4): Fehlen im Vorstand beide, gibt es keinen
    Stichentscheid – bei Gleichstand ist der Antrag abgelehnt. In der MV entscheidet bei Gleichstand nur der/die
    Vorsitzende; ist er/sie abwesend, ist der Antrag abgelehnt (§ 8 Abs. 4 kennt keine Vertretung). *Auslegung – zur
    Bestätigung durch den Vorstand.*


---

## 10. Entschiedene Fragen

Beantwortet vom Vorstand am 2026-11-29.

| Nr. | Frage | Entscheidung |
|---|---|---|
| F1 | Bekommen Mitglieder ein eigenes Konto? | zunächst nur Vorstand; Selbstauskunft später (Roadmap D4) |
| F2 | Geburtsdatum speichern oder nur „volljährig“? | nur „volljährig ja/nein“ |
| F3 | SEPA-Lastschrift? Gläubiger-ID? | ja, sobald Konto und Gläubiger-ID da sind (Roadmap B5) |
| F4 | Absender für E-Mails und SMTP-Dienst | `fv.sternschnuppe@web.de` über SMTP von web.de (statt Brevo, siehe ADR 0004 Nachtrag) |
| F5 | Enthaltungen in der MV | zählen nicht als abgegebene Stimmen |
| F6 | Gibt es bereits Daten (Excel-Listen, Bank)? | einmaliger CSV-Import (M5) – zurückgestellt (Backlog), Import/Export vorerst nicht benötigt |
| F7 | Soll die Kita-Leitung Zugang bekommen? | später (Roadmap F4), zunächst erfasst der Vorstand die Wünsche |
| F8 | Lizenz des Codes | MIT, Rechteinhaber der Verein ([ADR 0008](adr/0008-lizenz.md)) |
| F9 | Adresse der App | `fv-sternschnuppe.github.io/admin-app`; eigene Domain später möglich |
| F10 | Wer administriert GitHub und Supabase? | **anfangs nur der Kassenwart** (abweichend von der Empfehlung „zwei Personen“), siehe Kap. 10.1 |
| F11 | Stimmrecht juristischer Personen (Kap. 9 Nr. 7) | stimmberechtigt, Abstimmung durch eine vertretungsberechtigte Person (2026-11-30) |
| F12 | Antrag zurückgezogen oder erledigt (Kap. 9 Nr. 8) | eigener Status `zurueckgezogen` (2026-11-30) |
| F13 | Termin einer Kündigung (Kap. 9 Nr. 9) | zum 31.12., spätester Eingang 3.12.; verspätet zum 31.12. des Folgejahres (2026-11-30) |
| F14 | Wirksamkeit des Ausschlusses (Kap. 9 Nr. 10) | am Tag des Beschlusses (2026-11-30) |
| F15 | Bestehende Mitglieder direkt als „aktiv“ anlegen (ohne Aufnahmeverfahren)? | ja, jedes Vorstandsmitglied (Ersterfassung, Altbestand); steht im Änderungsprotokoll (2026-11-30) |
| F16 | Bezugsgröße der Zweidrittelmehrheit beim Ausschluss (Kap. 9 Nr. 11) | gültige Stimmen, Enthaltungen zählen nicht (§ 7 Abs. 5) (2026-12-01) |
| F17 | Beschlussfähigkeit und Umlauf beim Ausschluss prüfen (Kap. 9 Nr. 12) | erst mit den Sitzungen (Phase 6); bis dahin Hinweis im Dialog (2026-12-01) |
| F18 | Kündigung per E-Mail (Kap. 9 Nr. 13) | genügt als „schriftlich“ (2026-12-01) |
| F19 | Späterer Wunschtermin bei der Kündigung (Kap. 9 Nr. 14) | nicht abgebildet, immer der frühestmögliche Termin (2026-12-01) |
| F23 | Verschobener Einzugsmonat (Kap. 9 Nr. 18) | Stundung: Rückstand und Frist für den Ausschluss erst ab Einzug (2026-12-01) |
| F24 | Ermäßigung unter dem Mindestbeitrag (Kap. 9 Nr. 19) | zulässig (§ 4 Abs. 9) (2026-12-01) |
| F25 | Beitrag nach einer Kündigung (Kap. 9 Nr. 20) | kein Verzicht: erhoben, solange bei Fälligkeit die Mitgliedschaft besteht (2026-12-01) |
| F26 | Frist für den Ausschluss wegen Rückstands (Kap. 9 Nr. 21) | ab Fälligkeit (bzw. Einzug, F23); Mahnung bis zum Stichtag (2026-12-01) |
| F27 | Mindestbeitrag unter 12,00 €; Gäste bei der Zweidrittelmehrheit (Kap. 9 Nr. 22) | Senken unter 12,00 € zulässig; Gäste zählen nicht zu den anwesenden Personen (2026-12-01) |
| F28 | Lastschrift-Mandat verfällt nach 36 Monaten ohne Einzug (z. B. bei Erlass über mehrere Jahre) | nur Hinweis am Mitglied; der Kassenwart holt ein neues Mandat ein, bis dahin Überweisung (Mockup B5, S15; 2026-12-01) |
| F29 | Wer bucht in der Kasse? | nur der Kassenwart, keine Vertretung durch Vorsitz oder Stellvertretung (Mockup K1, ADR 0018; 2026-12-01) |
| F30 | Zahlungen zum Beitrag in der Kasse | werden automatisch gebucht; ein Lastschriftlauf als eine Sammelbuchung (Mockup K1, ADR 0018; 2026-12-01) |
| F31 | Weitere Konten (z. B. PayPal) | nicht benötigt: nur Girokonto und Barkasse (Mockup K1, ADR 0018; 2026-12-01) |
| F32 | Auslagen von Helfern ohne Konto | ein Vorstandsmitglied erfasst den Papierantrag; wer erfasst, gibt nicht frei (Mockup K4, ADR 0020; 2026-12-02) |
| F33 | Erstattung von Auslagen | per Überweisung oder bar (Mockup K4, ADR 0020; 2026-12-02) |
| F34 | Wer gibt Auslagen frei? | jedes andere Vorstandsmitglied – nicht für sich selbst, nicht wer den Antrag erfasst hat (Mockup K4, ADR 0020; 2026-12-02) |
| F35 | Wer pflegt Zweckbindungen? | nur der Kassenwart (anlegen, zuordnen, lösen, auflösen); der Vorstand liest (Mockup K5, ADR 0021; 2026-12-02) |
| F36 | Ausgabe einer Zweckbindung zuordnen | schon beim Buchen („aus Zweckbindung“) und nachträglich in der Bindung (Mockup K5; 2026-12-02) |
| F37 | Frist der zeitnahen Mittelverwendung (§ 55 Abs. 1 Nr. 5 AO) | vorerst ausgeblendet, bis der Steuerberater die Freigrenze von 45.000 € Einnahmen bestätigt; einschaltbar (Mockup K5, ADR 0021; 2026-12-02) |
| F38 | Wer schließt ein Geschäftsjahr ab? | der Kassenwart allein, nach Prüfliste und bestätigten Endbeständen (Mockup K6; 2026-12-02) |
| F39 | Abgeschlossenes Jahr wieder öffnen | nur mit Grund, beantragt vom Kassenwart, freigegeben von Vorsitz oder Stellvertretung, und nur solange die Kassenprüfung des Jahres nicht abgeschlossen ist (Mockup K6; 2026-12-02) |
| F40 | Abschluss vor oder nach der Kassenprüfung | vorher – der Kassenprüfer prüft einen festen Stand (Mockup K6; 2026-12-02) |
| F41 | Wer ist Kassenprüfer? (Kap. 9 Nr. 1) | das Vorstandsamt Schriftwart (§ 7 Abs. 1 d) – keine Prüfer außerhalb des Vorstands; die App gibt dem Amt die Prüfrechte (Mockup K7; 2026-12-02) |
| F42 | Prüfvermerke wann? | nur für abgeschlossene Geschäftsjahre (nach F40), keine Zwischenprüfung in der App (Mockup K7; 2026-12-02) |
| F43 | Stichprobe der Kassenprüfung | wählt der Prüfer frei, mit Filter „Ausgaben ab Betrag“; keine Zufallsauswahl durch die App (Mockup K7; 2026-12-02) |
| F44 | Abgeschlossene Kassenprüfung wieder öffnen | nie – der Bericht ist der Mitgliederversammlung vorgelegt; damit endet auch das Wiederöffnen des Jahres (F39) (Mockup K7; 2026-12-02) |
| F45 | Wer erfasst Spenden und Spender? | nur der Kassenwart (wie Buchen, F29); der Vorstand liest (Mockup S1, ADR 0024; 2026-12-02) |
| F46 | Sachspenden in der Kasse? | nur dokumentieren, nicht buchen – mit dem Steuerberater zu bestätigen (Mockup S1; 2026-12-02) |
| F47 | Nachweis einer Sachspende | Beschreibung der Wertermittlung, optional eine Datei (Foto, Rechnung) im Bucket „belege“ (Mockup S1, ADR 0024; 2026-12-02) |
| F48 | Anonyme Spenden | erlaubt (Spendendose, Kollekte), ohne Spender und ohne Bestätigung (Mockup S1, ADR 0024; 2026-12-02) |
| F49 | Wer unterschreibt Zuwendungsbestätigungen? | der Kassenwart, vertretungsweise der Vorsitz; erstellt werden sie nur vom Kassenwart (Mockup S2, ADR 0025; 2026-12-03) |
| F50 | Mitgliedsbeiträge bestätigen? | nur auf Wunsch, als Posten einer Einzel- oder Sammelbestätigung; bis 300 € genügt der Kontoauszug (Mockup S2, ADR 0025; 2026-12-03) |
| F51 | Prüfung durch den Steuerberater | Wortlaut und Ablauf vor der ersten Bestätigung (Mockup S2, ADR 0025; 2026-12-03) |
| F52 | Aufbewahrung der Doppel | 10 Jahre ab Ende des Kalenderjahres der Ausstellung (Mockup S2, ADR 0025; 2026-12-03) |
| F53 | Wer pflegt Förderwünsche? | jedes Vorstandsmitglied erfasst und ändert Wünsche und trägt Beschlüsse ein; die Kita erst mit F4 (Mockup F1, ADR 0026; 2026-12-03) |
| F54 | Beschluss über dem frei verfügbaren Geld | nur Hinweis – ein Beschluss bindet noch kein Geld (Zweckbindung bzw. Projekt mit F2) (Mockup F1, ADR 0026; 2026-12-03) |
| F55 | Abgelehnte und zurückgezogene Wünsche | endgültig; ein neuer Anlauf ist ein neuer Wunsch (Mockup F1, ADR 0026; 2026-12-03) |
| F56 | Weiterleitung an den Träger (§ 2 Abs. 2 a, § 58 Nr. 1 AO) | Zweckangabe und Nachweis der Verwendung mit dem Steuerberater zu klären; bis dahin gilt die Verwendungsbestätigung des Trägers als Nachweis (Mockup F1, F2, ADR 0027; 2026-12-03) |
| F57 | Wer ordnet Ausgaben Projekten zu und rechnet ab? | nur der Kassenwart; „umgesetzt“ melden darf jedes Vorstandsmitglied (Mockup F2, ADR 0027; 2026-12-03) |
| F58 | Budget eines Projekts überschritten | nur mit Beschluss zur Erhöhung, keine Toleranz (Mockup F2, ADR 0027; 2026-12-03) |
| F59 | Projekt und Zweckbindung | optional, höchstens eine Zweckbindung je Projekt; Verwendung wird automatisch mitgebucht (Mockup F2, ADR 0027; 2026-12-03) |
| F60 | Abrechnung eines Projekts rückgängig | zurücknehmen mit Grund durch ein anderes Vorstandsmitglied, solange das Geschäftsjahr nicht abgeschlossen ist (Mockup F2, ADR 0027; 2026-12-03) |
| F61 | Wer sagt eine Kostenübernahme (Teilhabe, § 2 Abs. 3) zu? | jedes Vorstandsmitglied; ist ein Rahmen beschlossen, gilt er als Beschluss dafür (Mockup F3; 2026-12-04) |
| F62 | Rahmen für den Teilhabe-Fonds je Jahr | optional; ist einer beschlossen, ist er die Obergrenze (mehr nur mit Erhöhungsbeschluss); ohne Rahmen nur Hinweis auf das frei verfügbare Geld (Mockup F3; 2026-12-04) |
| F63 | Nachweis einer Kostenübernahme | Vordruck „Bestätigung der Kita-Leitung“ ohne Namen als Beleg an der Ausgabe (Mockup F3; 2026-12-04) |
| F64 | Empfänger der Zahlung bei Kostenübernahmen | nur die Kita (Träger) oder der Veranstalter, nie Familien – keine Bankdaten von Eltern (Mockup F3; 2026-12-04) |
| F65 | Kostenübernahme für ein einzelnes Kind | zulässig; der Anlass nennt keine Gruppe, im Druck erscheinen nur Jahressummen (Mockup F3; 2026-12-04) |

### 10.1 Folgen aus F10: ein Administrator

Der Kassenwart ist zugleich einziger Administrator von GitHub-Organisation, Repository und Supabase-Projekt. Daraus folgt:

- **Ausfallrisiko:** Fällt der Administrator aus, kommt niemand an Datenbank, Sicherung oder Deployment. Gegenmaßnahme
  (Roadmap G3/D3): **Notfallzugang** – Zugangsdaten des Supabase-Kontos, Wiederherstellungscodes der Zwei-Faktor-
  Anmeldung und der Sicherungsschlüssel versiegelt beim Vorsitz hinterlegen; Hinterlegung und Datum im Vorstand
  protokollieren. Die Übergabe an einen zweiten Administrator bleibt im [Backlog](ROADMAP.md#backlog).
- **Zwei-Faktor-Anmeldung** für GitHub und Supabase ist Pflicht.
- **Vier-Augen-Prinzip:** Über das Supabase-Dashboard (SQL-Editor) kann der Administrator RLS umgehen. Deshalb
  laufen Änderungsprotokoll (G6) und Sperren abgeschlossener Jahre (K6) als **Datenbank-Trigger**, die auch bei
  Änderungen im Dashboard greifen; der Kassenprüfer sieht das Änderungsprotokoll ein. Eigene Auslagen des Kassenwarts
  gibt weiterhin ein anderes Vorstandsmitglied frei.
- **Datenschutz:** Der Vollzugriff des Administrators wird im Verarbeitungsverzeichnis und in der Verpflichtung auf
  Vertraulichkeit (G7) benannt.
- **Amtswechsel:** Endet das Amt des Kassenwarts, werden die Administratorrechte im selben Zug übertragen
  (Checkliste in `docs/dev/UEBERGABE.md`, Schritt G3).

---

## 11. Entscheidungen

Siehe [docs/adr/](adr/README.md). Die ADRs 0001–0008 sind seit 2026-11-29 angenommen.
