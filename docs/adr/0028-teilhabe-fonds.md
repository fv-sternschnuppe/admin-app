# ADR 0028: Teilhabe-Fonds – Kostenübernahmen ohne Namen, Rahmen, Nachweis

- **Status:** Angenommen (2026-12-04; Entscheidungen F61–F65 zum Mockup F3)
- **Datum:** 2026-12-04
- **Bezug:** [ADR 0027](0027-projekte-mittelverwendung.md) (Projekte, Mittelverwendung), [ADR 0026](0026-foerderwuensche.md)
  (Beschlüsse), [ADR 0018](0018-kasse-buchungen.md) (Buchungen), [ADR 0019](0019-belege.md) (Belege),
  [ADR 0022](0022-jahresabschluss.md) (Sperre abgeschlossener Jahre), [ADR 0011](0011-aenderungsprotokoll.md), Mockup
  [F3](../mockups/f3-teilhabe.html), Konzept 2.5, 3.5, Kap. 4, Satzung § 2 Abs. 3, § 7 Abs. 5 und 7

## Kontext

Roadmap F3: „Anonyme Kostenübernahmen (§ 2 Abs. 3) ohne Personendaten“ – geprüft mit „Erfassen; es gibt kein
Namensfeld“. Ob eine Familie Kosten nicht tragen kann, ist eine besonders schutzwürdige Information (Konzept 3.5), und
die Vorstandsmitglieder sind oft selbst Eltern in der Kita. Das Mockup F3 ist freigegeben (PR #99); entschieden
(2026-12-04):

- **F61:** Eine Kostenübernahme **sagt jedes Vorstandsmitglied zu**; ist ein Rahmen beschlossen, gilt er als Beschluss.
- **F62:** Der **Rahmen je Jahr ist optional**. Ist einer beschlossen, ist er die Obergrenze (mehr nur mit
  Erhöhungsbeschluss, wie F58); ohne Rahmen zeigt die App nur das frei verfügbare Geld als Hinweis (wie F54).
- **F63:** Nachweis ist der **Vordruck „Bestätigung der Kita-Leitung“** ohne Namen als Beleg an der Ausgabe.
- **F64:** Gezahlt wird **nur an die Kita (Träger) oder den Veranstalter**, nie an Familien.
- **F65:** Eine Kostenübernahme für **ein einzelnes Kind** ist zulässig.

## Entscheidung

### Tabelle `kostenuebernahmen` (RLS, pgTAP, Trigger `protokoll`)

| Spalte | Inhalt |
|---|---|
| `datum` | Tag des Angebots (Ausflug, Projekt …); bestimmt das Jahr (Rahmen, Übersicht) |
| `art` | `ausflug`, `projekt`, `bildungsangebot` (§ 2 Abs. 3) |
| `anlass` | kurzer Text 1–80 Zeichen ohne Steuerzeichen – was ermöglicht wird, **keine Namen, keine Gruppe** |
| `kinder` | Anzahl 1–99 (F65) |
| `betrag` | Cent > 0, für alle Kinder zusammen |
| `umfang` | `ganz` oder `teilweise` übernommen |
| `angefragt_am` | optional, Tag der Anfrage der Kita (≤ heute, höchstens 366 Tage nach dem Angebot) |
| `stand` | `zugesagt` → `bezahlt`; `zugesagt` → `zurueckgezogen` (endgültig) |
| `zugesagt_am`, `zugesagt_von_mitglied` | aus dem Konto |
| `buchung_id`, `bezahlt_am`, `bezahlt_von_mitglied` | die Ausgabe der Kasse – genau bei `bezahlt` |
| `zurueckgezogen_am`, `_von_mitglied`, `grund` | genau bei `zurueckgezogen`; Grund 1–200 |
| `loesung_grund` | Grund der letzten gelösten Zahlung, bis zum nächsten Zuordnen |

**Es gibt kein Feld für Namen, Gruppe, Geburtsdatum oder Familie.** Angaben ändern lässt sich nur im Stand `zugesagt`.
Gelöscht wird nichts (Fehleingabe: zurückziehen mit Grund).

### Tabelle `teilhabe_rahmen` (RLS, pgTAP, Trigger `protokoll`)

Beschlüsse über den Rahmen eines Jahres: `jahr`, `betrag` > 0, `beschluss_am` (≤ heute, im Jahr oder im Vorjahr),
`verfahren`, Stimmen, Stichentscheid, `fundstelle`, erfasst am/von. Der Rahmen ist die Summe der Zeilen eines Jahres:
die erste setzt ihn, jede weitere erhöht ihn. Geprüft wie die Erhöhung eines Projekts (Sitzung: einfache Mehrheit der
gültigen Stimmen mit Stichentscheid, § 7 Abs. 5; Umlauf: alle, § 7 Abs. 7). Unveränderlich; löschen (Fehleingabe) nur
im offenen Jahr und nur, wenn der verbleibende Rahmen die Zusagen deckt oder gar kein Rahmen mehr bleibt (F62).

### Regeln (Prüfung in der Datenbank, auch im SQL Editor)

- **Rahmen (F62):** Gibt es für das Jahr des Angebots einen Rahmen, darf die Summe der nicht zurückgezogenen
  Kostenübernahmen ihn nicht überschreiten (Sperre je Jahr gegen gleichzeitiges Zusagen). Ohne Rahmen keine Grenze.
- **Bezahlt** (zuordnen): nur eine nicht stornierte **Ausgabe der Kategorie „Teilhabe (§ 2 Abs. 3)“** (neue Kategorie
  mit Schlüssel `teilhabe`, ideeller Bereich – dadurch zahlt der Kassenwart bewusst an Kita oder Veranstalter, F64),
  höchstens der noch keiner Kostenübernahme zugeordnete Teil der Ausgabe; eine Ausgabe kann mehrere Kostenübernahmen
  abdecken (Sammelüberweisung); nicht im abgeschlossenen Jahr der Ausgabe. Lösen mit Grund zurück nach `zugesagt`.
- Eine Ausgabe mit Kostenübernahme wird erst nach dem Lösen storniert; Ausgaben der Kategorie Teilhabe lassen sich
  keinem Projekt zuordnen (getrennte Zeilen in der Mittelverwendung).
- Zusagen, ändern und zurückziehen nicht in einem abgeschlossenen Jahr des Angebots.

### Nachweis (F63)

Neue Beleg-Art **`bestaetigung_kita`**. Der Vordruck (A4, aus der Zusage vorausgefüllt, ohne Namen) wird unterschrieben
als Beleg an die Ausgabe gehängt. Die App zeigt „Bestätigung fehlt“, solange an der Ausgabe einer bezahlten
Kostenübernahme kein solcher Beleg hängt (nicht freigegeben zurückgezogen) – ein Hinweis, keine Sperre.

### Mittelverwendung

`mittelverwendung(jahr)` erhält `teilhabe` (Summe, Anzahl der Kostenübernahmen, Anzahl der Kinder – bezahlte nach Tag der
Ausgabe) und `ideell_teilhabe`; „ohne Projekt“ zieht beides ab. Die Summen kommen aus `intern.teilhabe_summen(jahr)`
(`security definer`, nur Zahlen), damit auch der Administrator die Übersicht vollständig sieht, ohne einzelne
Kostenübernahmen lesen zu dürfen. Im Druck erscheinen nur Jahressummen (F65).

### Rechte

| Schritt | Wer |
|---|---|
| Kostenübernahmen und Rahmen lesen | nur der Vorstand (nicht der Administrator ohne Amt) |
| zusagen, ändern, zurückziehen; Rahmen eintragen bzw. löschen | jedes Vorstandsmitglied (F61) |
| als bezahlt eintragen (Ausgabe zuordnen), Zahlung lösen | nur Kassenwart |
| Summen in der Mittelverwendung | Vorstand und Administrator |

Funktionen `security definer` in `intern` mit `search_path = ''`, Wrapper `security invoker` nur für `authenticated`;
keine Schreib-Policies, kein `truncate`, `service_role` ohne Schreibrecht; Personen setzt die Datenbank aus dem Konto.
Das Änderungsprotokoll der beiden Tabellen liest nur der Vorstand.

### Rechnen und Regeln

`js/regeln/teilhabe.js` als reine Funktionen mit Unit-Tests und „Satzung: § 2 Abs. 3“: Rahmen, zugesagt, Rest (ohne
Rahmen `null`), Hindernis beim Zusagen, mögliche Schritte je Stand und Recht, Bestätigung fehlt, Summen eines Jahres,
Angaben prüfen. Die Datenbank wiederholt alle Prüfungen.

### Oberfläche (Mockup F3)

Reiter „Teilhabe“ (`#/foerderung/teilhabe`) im Bereich Förderung mit Kacheln, Liste, Rahmen; Dialoge zusagen bzw. ändern,
als bezahlt eintragen, lösen, zurückziehen, Rahmen eintragen bzw. löschen; Vordruck A4; Beleg-Art beim Nachreichen an
einer Teilhabe-Ausgabe; Zeile „Teilhabe“ in der Mittelverwendung und ihrem Druck; mobil lesen.

### Umsetzung (geteilt, Roadmap)

- **F3a:** Migration (Tabellen, Kategorie, Beleg-Art, Funktionen, Sperren, Mittelverwendung), pgTAP;
  `js/regeln/teilhabe.js`, `js/daten/teilhabe.js`.
- **F3b:** Oberfläche nach Mockup F3, E2E.

## Begründung

- **Keine Namen im System** ist die einzige wirksame Sicherung: Was nicht erfasst wird, kann nicht durchsickern. Die Kita
  kennt die Familien ohnehin; der Verein braucht für Nachweis und Mittelverwendung nur Anlass, Anzahl und Betrag.
- **Zahlung an Kita oder Veranstalter** hält Bankdaten von Eltern aus der Kasse und verhindert Rückschlüsse über
  Kontoauszüge (F64).
- **Rahmen optional:** kleine Beträge sollen schnell und diskret gehen (F61); wer eine Obergrenze will, beschließt sie
  (F62) – dann gilt sie hart wie das Budget eines Projekts.
- **Eigene Kategorie in der Kasse:** trennt Teilhabe von Projekten, macht die Mittelverwendung eindeutig und lässt die
  Kassenprüfung Teilhabe-Ausgaben gezielt ansehen.
- **Lesen nur der Vorstand:** der Administrator braucht für die Einrichtung keine Einzelfälle; Summen reichen.

## Konsequenzen

- Konzept 2.5, Kap. 4 und das Verarbeitungsverzeichnis werden mit F3a ergänzt; ADR 0027 (Mittelverwendung) bekommt die
  Zeile Teilhabe.
- `belege.art` erhält `bestaetigung_kita`; `kategorien` die Kategorie „Teilhabe (§ 2 Abs. 3)“ (Schlüssel `teilhabe`,
  von der App benutzt, nicht löschbar).

## Datenschutz & Sicherheit

- **Keine Daten über Kinder oder Familien:** kein Namensfeld; der Anlass ist auf 80 Zeichen begrenzt, die Oberfläche
  weist auf „keine Namen, keine Gruppe, keine Initialen“ hin. Personen in den Tabellen sind nur Vorstandsmitglieder.
- **Rechte in der Datenbank:** RLS, Funktionen mit Amtsprüfung, Rahmen, Zuordnung und Sperren per Trigger, pgTAP je
  Rolle (Zugriff und Ablehnung, auch Administrator ohne Amt).
- **Löschfrist:** bezahlte Kostenübernahmen 10 Jahre ab Ende des Kalenderjahres der Ausgabe (Buchungsgrundlage),
  zurückgezogene ein Jahr nach Ende des Jahres des Angebots; Rahmen 10 Jahre; Löschung mit D2.

## Nachtrag F3a (Umsetzung)

- Migration `20261217090000_teilhabe.sql`, pgTAP `supabase/tests/teilhabe.test.sql`; Regeln `js/regeln/teilhabe.js`,
  Datenzugriff `js/daten/teilhabe.js`.
- Die Ausgaben, die sich einem Projekt zuordnen lassen (`ladeZuordenbar`), lassen die Kategorie Teilhabe weg; die
  Summen der Mittelverwendung (`mittelverwendungSummen`) haben eine Zeile `teilhabe`, „ohne Projekt“ zieht sie ab.
  Ausgaben der Kategorie Teilhabe ohne zugeordnete Kostenübernahme bleiben in „ohne Projekt“.
- Kostenübernahmen und Rahmen sind per Trigger gegen `delete` und `truncate` gesperrt. Die Löschfristen setzt D2 um und
  muss dafür diese Sperren gezielt öffnen (wie bei den übrigen unveränderlichen Tabellen).

## Nachtrag F3b (Oberfläche)

- Eine Kostenübernahme öffnet sich per Klick auf den Anlass als **Ansicht** (Dialog mit Angaben und den möglichen
  Schritten: Vordruck drucken, als bezahlt eintragen, ändern, zurückziehen, Zahlung lösen) – das Mockup zeigt keine
  eigene Ansicht.
- Der Rahmen-Dialog heißt „Rahmen eintragen“, solange es für das Jahr keinen gibt, sonst „Rahmen erhöhen“; das Datum
  heißt „Beschlossen am“. Ein Beschluss lässt sich in der Box „Rahmen – Beschlüsse“ löschen, wenn der verbleibende Rahmen
  die Zusagen deckt.
- Die Beleg-Art „Bestätigung der Kita-Leitung“ ist beim Nachreichen an einer Ausgabe der Kategorie Teilhabe und beim
  Buchen einer solchen Ausgabe wählbar (statt „Verwendungsbestätigung des Trägers“); „für Projekt“ entfällt dort.
- Der Vordruck öffnet sich auf der Seite (Knopf „Zurück“), ohne eigene Adresse – wie die Druckansicht der
  Mittelverwendung.
