# ADR 0026: Förderwünsche – Stand, Beschluss des Vorstands, Rechte

- **Status:** Angenommen (2026-12-03; Entscheidungen F53–F56 zum Mockup F1)
- **Datum:** 2026-12-03
- **Bezug:** [ADR 0021](0021-zweckbindung.md) (Beschluss in Sitzung oder Umlauf), [ADR 0006](0006-berechtigungen-aemter-rls.md),
  [ADR 0009](0009-mitglieder-aemter-konten.md), [ADR 0011](0011-aenderungsprotokoll.md), Mockup
  [F1](../mockups/f1-foerderwuensche.html), Konzept 2.5, Kap. 4, Kap. 9 (Löschfristen), Satzung § 2 Abs. 2–5,
  § 7 Abs. 5 und 7; § 58 Nr. 1 AO

## Kontext

Konzept 2.5: Ein **Förderwunsch** kommt von der Kita oder aus dem Verein und hat Titel, Beschreibung, geschätzten
Betrag und eine Kategorie nach § 2 Abs. 2 (a Weiterleitung an den Träger, b Material, c Projekte, Ausflüge,
Veranstaltungen). Ablauf: eingereicht → beraten → beschlossen/abgelehnt → umgesetzt → abgerechnet; der Beschluss fällt
in einer Vorstandssitzung (§ 7 Abs. 5) oder im Umlauf (§ 7 Abs. 7). Die Roadmap verlangt für F1 Wunsch, Stand,
Beschlussverweis und Kategorie („Wunsch ‚Bewegungsbaustelle‘ bis ‚beschlossen‘“); Umsetzung, Ausgaben, Weiterleitung und
Abrechnung folgen mit F2, der Teilhabe-Fonds (§ 2 Abs. 3) mit F3, der Zugang der Kita-Leitung mit F4. Sitzungen mit
Tagesordnung und Protokoll kommen erst mit V2.

Entschieden zum Mockup F1 (2026-12-03): Wünsche pflegt **jedes Vorstandsmitglied** (F53); ein Beschluss über dem frei
verfügbaren Geld ist **nur ein Hinweis** (F54); **abgelehnt** und **zurückgezogen** sind endgültig (F55); was die
Weiterleitung an den Träger nachweisen muss, klärt der Vorstand bis F2 mit dem Steuerberater (F56).

## Entscheidung

### Tabelle `foerderwuensche` (RLS, pgTAP, Trigger `protokoll`)

| Spalte | Inhalt |
|---|---|
| `id` | `uuid` |
| `titel` | `text` (1–80) – keine Angaben über Kinder |
| `beschreibung` | `text` (0–1000) – keine Angaben über einzelne Kinder (Namen, Gesundheit, Familien) |
| `kategorie` | `weiterleitung` (§ 2 Abs. 2 a) \| `material` (b) \| `projekt` (c) |
| `herkunft` | `kita` \| `verein` |
| `eingereicht_am` | `date` ≤ heute |
| `betrag_geschaetzt` | `bigint` > 0 (Cent) oder leer |
| `stand` | `eingereicht` \| `beratung` \| `beschlossen` \| `abgelehnt` \| `zurueckgezogen` (F2 ergänzt `umgesetzt`, `abgerechnet` mit einer neuen Migration) |
| `beratung_am` | `date` – geplante oder stattgefundene Sitzung; ab `beratung` Pflicht |
| `beschluss_am`, `verfahren`, `ja_stimmen`, `nein_stimmen`, `enthaltungen`, `stichentscheid`, `fundstelle` | Beschluss bei `beschlossen` und `abgelehnt`: Datum (≥ `eingereicht_am`, ≤ heute), `sitzung` \| `umlauf`, Stimmen (ganze Zahlen ≥ 0), Fundstelle als Text (0–200, z. B. „Protokoll 03.02.2027, TOP 4“) bis V2 |
| `betrag_beschlossen` | `bigint` > 0 – nur bei `beschlossen`, Obergrenze für die Umsetzung (F2) |
| `grund` | `text` (1–200) – bei `abgelehnt` und `zurueckgezogen` Pflicht, sonst leer |
| `entschieden_am` | `date` – Tag von Beschluss bzw. Zurückziehen (setzt die Datenbank) |
| `erfasst_am`, `erfasst_von_mitglied`, `entschieden_von_mitglied` | setzt der Trigger aus dem Konto |

- **Beschluss passt zum Ergebnis** (Prüfung in der Datenbank wie ADR 0021, Mehrheitsregel `vorstandBeschlossen` bzw.
  `intern.vorstand_beschlossen`; der Umlauf ist für die Ablehnung erweitert):
  - *Sitzung* (§ 7 Abs. 5): `beschlossen` ⇔ einfache Mehrheit der gültigen Stimmen (Ja > Nein; bei Gleichstand
    `stichentscheid`); `abgelehnt` ⇔ keine Mehrheit. Enthaltungen sind ungültige Stimmen und zählen nicht;
    `ja + nein + enthaltungen` ≤ Zahl der Vorstandsmitglieder am Tag.
  - *Umlauf* (§ 7 Abs. 7): nur wenn **alle** Vorstandsmitglieder am Tag dem Ergebnis zustimmen (`ja_stimmen` = Zahl der
    Vorstandsmitglieder, Nein und Enthaltungen 0, kein Stichentscheid; sonst kein Beschluss) – das gilt für „beschlossen“
    wie für „abgelehnt“. `ja_stimmen` heißt im Umlauf „Zustimmungen zum Ergebnis“ (Kommentar an der Spalte).
    Ein Umlauf ohne Zustimmung aller ist kein Beschluss; der Wunsch bleibt offen und geht in die Sitzung.
  - *Beschlussfähigkeit* (§ 7 Abs. 4: mehr als die Hälfte anwesend, sonst erneute Sitzung ohne Mindestzahl) prüft die
    App nicht – sie kennt Anwesenheit und Wiederholungssitzung erst mit V2. Die Oberfläche weist darauf hin, wenn
    `ja + nein + enthaltungen` nicht mehr als die Hälfte des Vorstands ist.
- **Übergänge:** `eingereicht` → `beratung`; `eingereicht` \| `beratung` → `beschlossen` \| `abgelehnt` \|
  `zurueckgezogen`. `abgelehnt` und `zurueckgezogen` sind endgültig (F55) – ein neuer Anlauf ist ein neuer Wunsch.
  `beschlossen` bleibt bis F2 der letzte Stand.
- **Ändern:** Titel, Beschreibung, Kategorie, Herkunft, Eingangsdatum, geschätzter Betrag und Sitzungsdatum nur in
  `eingereicht` und `beratung`. Nach dem Beschluss sind die Angaben fest (der Beschluss bezieht sich auf sie); nur die
  **Beschlussangaben** (Datum, Stimmen, beschlossener Betrag, Fundstelle) lassen sich bei einem Tippfehler korrigieren,
  solange F2 kein Projekt dazu kennt – das Ergebnis selbst nicht. Alles im Änderungsprotokoll.
- **Löschen** nur im Stand `eingereicht` (Fehleingabe); danach zurückziehen mit Grund.
- **Geld bindet ein Beschluss nicht** (F54): keine Prüfung gegen „frei verfügbar“ in der Datenbank; die Oberfläche zeigt
  den Hinweis. Gebunden wird erst über eine Zweckbindung (ADR 0021) bzw. mit dem Projekt (F2).

### Rechnen und Regeln

`js/regeln/foerderung.js` als reine Funktionen mit Unit-Tests und JSDoc „Satzung: § …“:
Kategorien mit Absatz (§ 2 Abs. 2 a–c), nächste mögliche Stände, Wunsch änderbar, Beschluss passt zum Ergebnis
(Sitzung über `vorstandBeschlossen` aus `js/regeln/vorstand.js`, Umlauf mit allen), offen (eingereicht, Beratung), Summe beschlossen je Jahr
(nach `beschluss_am`), Hinweis „über frei verfügbar“. Die Datenbank wiederholt Übergänge, Änderbarkeit und Beschluss.

### Rechte

- **Lesen:** Vorstand und Administrator (Konzept Kap. 4: Vorsitz, Stellvertretung, Kassenwart, Schriftwart).
  Mitglieder ohne Amt sehen nichts.
- **Erfassen, ändern, in Beratung nehmen, Beschluss eintragen und korrigieren, zurückziehen, löschen:** **jedes
  Vorstandsmitglied** (F53) – Funktionen `foerderwunsch_speichern`, `_beratung`, `_beschluss`, `_zurueckziehen`,
  `_loeschen` (`security definer` in `intern` mit `search_path = ''` und `intern.ist_vorstand()`, Wrapper
  `security invoker` nur für `authenticated`); keine Schreib-Policies, kein `truncate`, `service_role` ohne Schreibrecht.
  Personen (`*_von_mitglied`) setzt die Datenbank aus dem Konto; ohne eigenes Mitglied kein Schreiben.
- Kein Vier-Augen-Prinzip: Der Beschluss selbst ist die Kontrolle (Mehrheit bzw. alle im Umlauf); wer ihn einträgt,
  steht im Änderungsprotokoll.
- **Kita-Leitung** (F4, später): eigene Rolle mit Policies „einreichen, eigene sehen“ – eine eigene ADR.

### Oberfläche (Mockup F1)

Bereich „Förderung“ (`#/foerderung`, bisher Platzhalter) mit Reiter „Förderwünsche“: Kacheln offen, beschlossen im
Jahr, frei verfügbar (aus ADR 0021); Liste mit Filter nach Stand und Jahr; Wunsch erfassen und bearbeiten
(`#/foerderung/wunsch/<id>`); Ablauf und Verlauf am Wunsch; Beschluss eintragen (Sitzung mit Ja/Nein/Enthaltungen und
Stichentscheid oder Umlauf); zurückziehen mit Grund; mobil lesen.

### Umsetzung (geteilt, Roadmap)

- **F1a:** Tabelle, Funktionen, Trigger, Policies, pgTAP; `js/regeln/foerderung.js`, `js/daten/foerderung.js`.
- **F1b:** Oberfläche nach Mockup F1, E2E.

## Begründung

- **Eine Tabelle mit Stand statt Beschluss-Tabelle:** Sitzungen und Beschlüsse als eigene Objekte kommen erst mit V2;
  bis dahin steht der Beschluss am Wunsch (wie bei Zweckbindungen), mit Fundstelle als Text. V2 kann einen Verweis auf
  den Tagesordnungspunkt ergänzen, ohne die Angaben zu verlieren.
- **Ergebnis aus den Stimmen geprüft:** Die Satzung legt die Mehrheit fest; die App lässt keinen „beschlossenen“ Wunsch
  ohne Mehrheit zu – gleiche Regel wie bei Zweckbindungen, nur einmal implementiert.
- **Jedes Vorstandsmitglied schreibt:** Förderung ist Sache des ganzen Vorstands (§ 7), nicht nur der Kasse; die
  Verantwortung fürs Geld bleibt beim Kassenwart (Buchen, Zweckbindungen).
- **Endgültige Ablehnung:** klarer Verlauf und einfache Rechte; ein neuer Anlauf wird neu beraten (F55).
- **Kein Geld gebunden:** Beschluss und Bindung sind getrennte Schritte mit getrennter Verantwortung (F54).

## Konsequenzen

- `audit_log_lesen` nimmt `foerderwuensche` in die Vorstandsgruppe auf.
- Konzept 2.5 (Stand, Rechte), 3.3 (Löschfrist) und das Verarbeitungsverzeichnis werden mit F1a ergänzt.
- F2 ergänzt die Stände `umgesetzt` und `abgerechnet` und verknüpft einen beschlossenen Wunsch mit Projekt, Ausgaben,
  Weiterleitung und ggf. Zweckbindung; dort fällt auch F56.
- F4 (Kita-Zugang) braucht eine eigene ADR für Rolle und Policies.

## Datenschutz & Sicherheit

- **Keine Daten über Kinder** (Konzept 3.5): Titel und Beschreibung sind Freitext über Anschaffungen und Vorhaben; die
  Oberfläche weist an beiden Feldern darauf hin. Kosten für einzelne Kinder laufen anonym über den Teilhabe-Fonds (F3).
- **Personendaten** nur, wer erfasst und entschieden hat (Mitglieder des Vorstands), wie bei Buchungen.
- **Rechte in der Datenbank:** RLS, Funktionen mit Amtsprüfung, Übergänge und Unveränderlichkeit per Trigger (auch im
  SQL Editor), pgTAP je Rolle (Zugriff und Ablehnung).
- **Löschfrist:** beschlossene Wünsche 10 Jahre ab Ende des Kalenderjahres des Beschlusses (Nachweis der
  Mittelverwendung, wie die Buchungen; mit F2 ab der Abrechnung); abgelehnte und zurückgezogene 2 Jahre ab Ende des
  Kalenderjahres der Entscheidung; offene nie. Der Beschluss bleibt dauerhaft im Protokoll der Sitzung (Konzept 3.3).
  Löschung mit D2.

## Nachtrag F1a (Umsetzung)

- Migration `foerderwuensche`: Tabelle wie oben mit Prüfbedingungen je Stand (Beratung mit Datum, Beschluss vollständig
  genau bei „beschlossen“ und „abgelehnt“, Umlauf ohne Nein, Enthaltungen und Stichentscheid, beschlossener Betrag, Grund,
  entschieden am/von). Trigger `foerderwuensche_pruefen` (auch im SQL Editor): Person aus dem Konto, Übergänge, Angaben
  nach der Entscheidung fest, Eingang und Beschluss nicht in der Zukunft, Beschluss passt zu den Stimmen
  (`intern.foerderbeschluss_pruefen` mit `intern.vorstand_beschlossen` und `intern.vorstand_am`), löschen nur
  „eingereicht“; kein `truncate`. Funktionen `foerderwunsch_speichern`, `_beratung`, `_beschluss` (eintragen bzw.
  korrigieren; der Grund einer Ablehnung bleibt bei der Korrektur), `_zurueckziehen`, `_loeschen` mit
  `intern.foerderung_recht()` (Vorstand mit eigenem Mitglied).
- `entschieden_am` folgt bei einer Korrektur dem Tag des Beschlusses; `entschieden_von_mitglied` bleibt die Person des
  ersten Eintrags. `erfasst_von_mitglied` und `entschieden_von_mitglied` sind Pflicht, solange der Wunsch aufbewahrt wird
  (Konzept 3.3); ob D2 sie beim Löschen eines Mitglieds vorher leert, entscheidet D2 mit einer eigenen Migration.
- Ein Umlauf mit Nein-Stimme, Enthaltung oder Stichentscheid wird abgelehnt, nicht stillschweigend bereinigt.
- JS: `js/regeln/foerderung.js` (Kategorien, offen, Schritte, Beschluss-Hindernis, Hinweis Beschlussfähigkeit, Summe je
  Jahr, über frei verfügbar), `js/daten/foerderung.js` (laden mit Ämtern, Wunsch und Beschluss prüfen, speichern,
  Beratung, Beschluss, zurückziehen, löschen).

## Nachtrag F1b (Oberfläche)

- Bereich „Förderung“ (`#/foerderung`, `#/foerderung/wunsch/<id>`) nach Mockup F1 in `js/ui/foerderung.jsx`; die Reiter
  „Projekte“ und „Teilhabe“ stehen ausgegraut bis F2 und F3.
- Liste: Filter „offen“ (alle Jahre), „beschlossen“, „abgelehnt / zurückgezogen“ und „alle“ je Jahr – das Jahr eines
  Wunsches ist das des Beschlusses bzw. der Entscheidung, sonst des Eingangs; Summe der Beschlüsse je Jahr.
- „Frei verfügbar“ (Kontostände ohne gebundene Mittel, `ladeFrei`) erscheint als Kachel und im Beschluss-Dialog nur als
  Hinweis (F54). Der Stichentscheid wird nur bei Stimmengleichheit gesendet; im Umlauf ist „Ja“ mit der Zahl des
  Vorstands am Tag vorbelegt, Nein und Enthaltungen entfallen.
- Verlauf aus dem Änderungsprotokoll (`audit_log`, Tabelle `foerderwuensche`); Schaltflächen nur für Vorstandsmitglieder
  mit eigenem Mitglied (`darfFoerderung`) und nur am breiten Bildschirm, mobil lesen.

## Nachtrag F2a (Projekte, ADR 0027)

- Stände `umgesetzt` und `abgerechnet` mit neuer Migration (`projekte`); die Prüfung `intern.foerderwunsch_pruefen` ist
  dort ersetzt. Die Beschlussangaben lassen sich nur noch korrigieren, solange das Projekt keine Ausgaben, Erhöhungen
  oder Zweckbindung hat. Löschfrist beschlossener Wünsche: 10 Jahre ab der Abrechnung.
