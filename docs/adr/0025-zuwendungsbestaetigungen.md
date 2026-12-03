# ADR 0025: Zuwendungsbestätigungen – Nummer, Doppel, Bescheid

- **Status:** Angenommen (2026-12-03; Entscheidungen F49–F52 zum Mockup S2)
- **Datum:** 2026-12-03
- **Bezug:** [ADR 0024](0024-spender-spenden.md) (Spender, Spenden), [ADR 0015](0015-zahlungen.md) (Zahlungen),
  [ADR 0016](0016-mahnungen.md) (`verein_intern`), [ADR 0022](0022-jahresabschluss.md), [ADR 0006](0006-berechtigungen-aemter-rls.md),
  [ADR 0011](0011-aenderungsprotokoll.md), Mockup [S2](../mockups/s2-zuwendungsbestaetigungen.html), Konzept 2.4, Kap. 4,
  Kap. 9 (Löschfristen), Satzung § 2 Abs. 1; § 10b EStG, § 50 EStDV, § 63 Abs. 5 AO, amtliche Muster (BMF)

## Kontext

Konzept 2.4: Zuwendungsbestätigung nach amtlichem Muster (Einzel- und Sammelbestätigung), fortlaufende Nummer, Doppel
bleibt gespeichert; Grundlage sind die Angaben aus dem Freistellungsbescheid bzw. dem Feststellungsbescheid nach § 60a AO.
Spender und Spenden gibt es seit S1 (ADR 0024). Mockup S2 zeigt den Reiter „Bestätigungen“, das Erstellen, die A4-Vorlagen
nach den Mustern (Geld einzeln, Sammelbestätigung mit Anlage, Sachzuwendung), Doppel und Storno am Spender, die Angaben
zur Steuerbegünstigung unter Einstellungen → Verein und das Hinweisblatt für den vereinfachten Nachweis bis 300 €.

Eine Bestätigung ist ein Steuerdokument: Wer sie unrichtig ausstellt, haftet (§ 10b Abs. 4 EStG). Sie muss deshalb
genau das wiedergeben, was zum Zeitpunkt der Ausstellung galt, und darf sich später nicht verändern – auch wenn der Spender
umzieht oder der Verein einen neuen Bescheid erhält. Der Verein muss ein Doppel aufbewahren (§ 50 Abs. 7 EStDV).

## Entscheidung

### Tabelle `steuerbescheide` (RLS, pgTAP, Trigger `protokoll`)

Angaben zur Steuerbegünstigung mit Verlauf statt Feldern in `verein_intern`: Ein neuer Bescheid ist eine neue Zeile,
ausgestellte Bestätigungen verweisen auf den Bescheid, der bei ihrer Ausstellung galt.

| Spalte | Inhalt |
|---|---|
| `id` | `uuid` |
| `art` | `freistellung` (Freistellungsbescheid bzw. Anlage zum Körperschaftsteuerbescheid) \| `feststellung` (§ 60a AO) |
| `finanzamt`, `steuernummer` | Text (≤ 100 bzw. ≤ 30) |
| `datum` | `date` – Datum des Bescheids, nicht in der Zukunft |
| `veranlagungszeitraum` | nur bei `freistellung`: letzter Veranlagungszeitraum (z. B. „2025“, ≤ 30) |
| `zweck` | begünstigter Zweck, wie in Satzung und Bescheid (vorbelegt „der Erziehung und Bildung (§ 52 Abs. 2 Satz 1 Nr. 7 AO)“, ≤ 200) |
| `ort` | Ort der Ausstellung (≤ 60) |
| `erfasst_am`, `erfasst_von_mitglied` | setzt die Datenbank |

- Es gilt der Bescheid mit dem jüngsten `datum`. Korrigieren (Tippfehler) nur, solange keine Bestätigung darauf
  verweist; sonst neuer Bescheid.
- **Gültigkeit (§ 63 Abs. 5 AO):** Neue Bestätigungen nur, wenn das Datum des Bescheids am Ausstellungstag höchstens
  5 Jahre (`freistellung`) bzw. 3 Jahre (`feststellung`) zurückliegt. Die Oberfläche warnt 6 Monate vorher.
- Keine Personendaten; nicht öffentlich (anders als Name und Anschrift im Impressum).

### Tabelle `zuwendungsbestaetigungen` (RLS, pgTAP, Trigger `protokoll`)

| Spalte | Inhalt |
|---|---|
| `id` | `uuid` |
| `nummer` | `text` unique, `JJJJ-NNN` (Ausstellungsjahr, laufend ab 001, mindestens dreistellig) |
| `art` | `einzel` (eine Geldzuwendung oder ein Mitgliedsbeitrag) \| `sammel` (mehrere aus einem Kalenderjahr, mit Anlage) \| `sach` (eine Sachzuwendung) |
| `spender_id` | `uuid references spender` (restrict) |
| `bescheid_id` | `uuid references steuerbescheide` (restrict) |
| `jahr` | Kalenderjahr der Zuwendungen |
| `betrag` | `bigint` > 0 (Cent) – Summe der Posten |
| `ausgestellt_am` | `date` – nicht in der Zukunft, nicht vor der letzten Zuwendung |
| `unterzeichner_amt`, `unterzeichner_mitglied` | `kassenwart` \| `vorsitz` und das Mitglied, das das Amt am Ausstellungstag hat |
| `doppel` | `jsonb` – alle Angaben wie gedruckt (siehe unten), setzt die Datenbank |
| `muster` | Fassung der Vorlage (z. B. `bmf-2013-11-07`), setzt die Datenbank |
| `ausgestellt_von_mitglied` | setzt die Datenbank |
| `storniert_am`, `storniert_von_mitglied`, `storno_grund` | Storno mit Grund (≤ 200) |

### Tabelle `zuwendungsbestaetigung_posten` (RLS, pgTAP, Trigger `protokoll`)

| Spalte | Inhalt |
|---|---|
| `bestaetigung_id` | `uuid references zuwendungsbestaetigungen` (cascade nur für die Löschung nach Frist) |
| `spende_id` | `uuid references spenden` – Geld- oder Sachzuwendung |
| `zahlung_id` | `uuid references zahlungen` – Mitgliedsbeitrag (F50) |
| `datum`, `betrag` | aus der Spende bzw. Zahlung (setzt die Datenbank) |
| `aktiv` | `boolean` – `false` nach dem Storno der Bestätigung |

- Genau eins von `spende_id` und `zahlung_id`; eindeutige Indizes auf `spende_id` und `zahlung_id` jeweils `where aktiv`:
  Eine Zuwendung steht höchstens auf **einer gültigen** Bestätigung („keine weiteren Bestätigungen“, Muster der
  Sammelbestätigung).

### Doppel und Muster

- Die Funktion `bestaetigung_erstellen` stellt das Doppel **in der Datenbank** zusammen, nicht der Browser: Aussteller
  (Name und Anschrift aus `verein`), Zuwendender (Name und Anschrift des Spenders bzw. Mitglieds am Ausstellungstag),
  Posten (Datum, Art Geldzuwendung/Mitgliedsbeitrag bzw. Sach mit Gegenstand, Herkunft, Wertermittlung), Betrag,
  Zeitraum, Bescheid (Art, Finanzamt, Steuernummer, Datum, Veranlagungszeitraum, Zweck), Ort, Ausstellungsdatum,
  Unterzeichner (Name, Amt). Danach ist die Zeile bis auf das Storno unveränderlich (Trigger wie `intern.spende`).
- Den **Betrag in Buchstaben** und den Wortlaut des Musters rendert die Oberfläche aus dem Doppel: `js/regeln/` bekommt
  eine reine, getestete Funktion für Euro-Beträge in Worten; der Wortlaut hängt an der Spalte `muster`, damit ein Doppel
  auch nach einer neuen Fassung des Musters unverändert gedruckt wird.
- **Doppel drucken** jederzeit mit dem Vermerk „Doppel“; Ausgabe über den Druck bzw. „Als PDF speichern“ des Browsers
  (wie Mahnungen, ADR 0016) – keine PDF-Bibliothek, kein Versand.
- **Verzicht auf Erstattung von Aufwendungen** (Aufwandsspenden) unterstützt die App nicht; das Feld steht fest auf
  „Nein“. Sachzuwendung: „Unterlagen zur Wertermittlung liegen vor“ ist angekreuzt, weil der Nachweis Pflicht ist
  (ADR 0024).
- Die nicht zutreffende Variante (Freistellungsbescheid bzw. § 60a AO) steht wie im Muster ohne Kreuz; ob sie entfallen
  darf, klärt der Steuerberater (F51) – nur eine Frage der Vorlage, nicht der Daten.

### Regeln beim Erstellen (Datenbank und `js/regeln/`)

- Nur für einen Spender mit **vollständiger Anschrift** (ADR 0024, `anschriftVollstaendig`).
- Nur **nicht stornierte** Spenden ohne `verzicht_bestaetigung`; keine anonymen Spenden (kein Spender).
- **Mitgliedsbeiträge** (F50): nur auf ausdrücklichen Wunsch – nicht stornierte Zahlungen des Mitglieds, mit dem der
  Spender verknüpft ist; nur in `einzel` oder `sammel`, nie in `sach`.
- **Ein Kalenderjahr** je Bestätigung; `sammel` mit mindestens zwei Posten, `einzel` und `sach` mit genau einem.
- **Gültiger Bescheid** am Ausstellungstag (§ 63 Abs. 5 AO, s. o.).
- **Nummer** aus einem Zähler je Ausstellungsjahr (`bestaetigung_nummern`, Zeile gesperrt mit `for update`): lückenlos
  und nie doppelt, auch bei gleichzeitigen Aufrufen; eine stornierte Nummer wird nicht wiederverwendet.

### Storno und Folgen

- `bestaetigung_stornieren(bestaetigung, grund)`: setzt die Posten auf `aktiv = false`; die Zuwendungen sind wieder offen
  und bekommen eine neue Bestätigung mit neuer Nummer. Das Doppel der stornierten Bestätigung bleibt (Nachvollziehbarkeit).
- Eine **Spende** auf einer gültigen Bestätigung lässt sich nicht stornieren (Trigger `spenden`), eine **Zahlung** auf
  einer gültigen Bestätigung ebenfalls nicht (auch keine Rücklastschrift): erst die Bestätigung stornieren. Die
  Oberfläche nennt die Nummer.
- **Spender:** Name und Anschrift bleiben änderbar; das ändert nur künftige Bestätigungen. Löschen nur ohne Bestätigung
  (restrict).
- **Abgeschlossenes Jahr** (ADR 0022): Bestätigungen dürfen auch für ein abgeschlossenes Jahr ausgestellt werden – sie
  ändern weder Buchungen noch Spenden.

### Rechte

- **Lesen** (Bestätigungen, Posten, Bescheide): Vorstand und Administrator, wie Spenden (Konzept Kap. 4).
- **Schreiben** (Bescheid erfassen und korrigieren, Bestätigung erstellen und stornieren): nur der **Kassenwart** (wie
  F45). Funktionen `security definer` in `intern` mit `search_path = ''` und Amtsprüfung, Wrapper `security invoker` in
  `public`; keine Schreib-Policies, `anon` und `service_role` ohne Rechte.
- **Unterschrift** (F49): der Kassenwart; ist er verhindert, unterschreibt der Vorsitz – im Dialog wählbar, erstellt
  wird trotzdem vom Kassenwart. Unterschrieben wird handschriftlich auf dem Ausdruck (eine maschinelle Bestätigung ohne
  Unterschrift müsste beim Finanzamt angezeigt werden).

### Vereinfachter Nachweis bis 300 €

Druckvorlage „Hinweisblatt“ (Mockup S2, S9) aus dem gültigen Bescheid – keine Daten, keine Tabelle. In der Liste der
Hinweis „bis 300 €: Kontoauszug genügt“ (§ 50 Abs. 4 EStDV); eine Bestätigung gibt es trotzdem auf Wunsch.

### Zweckbindung bei geteilter Einnahme (offen aus ADR 0024)

Bestätigungen nennen den Satzungszweck, nicht den Zweck einer Bindung – sie hängen nicht von Zweckbindungen ab. Die
Bindung bleibt an der Einnahme (ADR 0021); bei einer geteilten Einnahme bindet der Kassenwart höchstens den Anteil der
Spende. Keine Änderung in S2.

### Umsetzung (geteilt, Roadmap)

- **S2a:** Migration (Tabellen, Zähler, Funktionen, Trigger, Policies, Anpassung der Trigger für Spenden und Zahlungen,
  `audit_log_lesen`), pgTAP je Rolle; `js/regeln/zuwendung.js` (Art aus den Posten, zulässige Posten, Bescheid gültig
  bis, Betrag in Worten), `js/daten/zuwendung.js`; Datenschutzerklärung „Spenden“ ergänzen.
- **S2b:** Oberfläche nach Mockup S2 (Reiter „Bestätigungen“, Erstellen, A4-Vorlagen, Doppel, Storno, Bescheid unter
  Einstellungen → Verein, Hinweisblatt), E2E.

## Begründung

- **Doppel in der Datenbank erzeugt:** Das Doppel ist der Nachweis des Vereins; es darf nicht von dem abhängen, was ein
  Browser schickt, und nicht davon, was sich später am Spender oder Bescheid ändert.
- **Bescheide als Verlauf:** Alte Bestätigungen verweisen auf den Bescheid, der damals galt; der Kassenwart pflegt den
  neuen Bescheid, ohne Altes zu überschreiben.
- **Zähler mit Zeilensperre statt `max()+1` oder Sequenz:** Sequenzen haben Lücken bei abgebrochenen Transaktionen;
  `max()+1` ist bei gleichzeitigen Aufrufen nicht sicher.
- **Posten mit `aktiv` statt Löschen:** Das Storno bleibt nachvollziehbar, und der eindeutige Index verhindert doppelte
  Bestätigungen in der Datenbank.
- **Nur Kassenwart:** gleiche Verantwortung wie für Spenden und Buchungen; der Vorstand sieht alles.

## Konsequenzen

- Neue Tabellen `steuerbescheide`, `zuwendungsbestaetigungen`, `zuwendungsbestaetigung_posten`, `bestaetigung_nummern`
  (nur intern, ohne Policies für `authenticated`).
- `intern.spende` (Storno) und der Trigger der Zahlungen (Storno, Rücklastschrift) lehnen ab, solange eine gültige
  Bestätigung darauf verweist.
- `audit_log_lesen` nimmt die neuen Tabellen in die Vorstandsgruppe auf.
- Datenschutzerklärung und Verarbeitungsverzeichnis: Abschnitt „Spenden“ um die Bestätigung und ihr Doppel ergänzen.
- Konzept Kap. 9: Löschfrist der Doppel (statt „wird mit S2 geprüft“).
- Wortlaut und Ablauf prüft der Steuerberater vor der ersten Bestätigung (F51); bis dahin steht in der Oberfläche ein
  Hinweis, dass der Wortlaut den amtlichen Mustern folgt und die App keine Steuerberatung ersetzt.

## Datenschutz & Sicherheit

- **Personendaten:** Name und Anschrift des Zuwendenden im Doppel und die Beträge seiner Zuwendungen (Art. 6 Abs. 1
  lit. c DSGVO – § 50 Abs. 7 EStDV); keine weiteren Angaben, keine Bankdaten, keine Angaben über Kinder (auch nicht im
  Gegenstand einer Sachzuwendung).
- **Aufbewahrung (F52):** Doppel und Posten 10 Jahre ab Ende des Kalenderjahres der Ausstellung, dann Löschung (D2);
  stornierte Bestätigungen ebenso. Solange ein Doppel aufzubewahren ist, bleibt es auch bei der Anonymisierung eines
  Mitglieds bzw. Spenders unverändert (gesetzliche Pflicht); der Spender lässt sich bis dahin nicht löschen.
- **Rechte in der Datenbank:** RLS auf jeder Tabelle, Schreiben nur über Funktionen mit Amtsprüfung, pgTAP je Rolle
  (Zugriff und Ablehnung), Unveränderlichkeit per Trigger.
- **Ausgabe:** nur Druck bzw. PDF im Browser des Kassenwarts; die App versendet nichts und legt keine Dateien ab.

## Nachtrag S2a (Umsetzung)

- Migration `zuwendungsbestaetigungen`: Tabellen `steuerbescheide`, `zuwendungsbestaetigungen`,
  `zuwendungsbestaetigung_posten` (eindeutig je Spende bzw. Zahlung `where aktiv`) und der Zähler
  `intern.bestaetigung_nummern` (wie `intern.buchungsnummern`, ohne Rechte); Hilfsfunktionen `intern.bescheid_gueltig_bis`,
  `intern.bestaetigt_durch` (nur intern); Trigger `steuerbescheide_pruefen` (Zweck vorbelegt, nicht in der Zukunft,
  korrigieren nur ohne Bestätigung), `zuwendungsbestaetigungen_unveraenderlich` und `…_posten_unveraenderlich` (nur mit
  Kennzeichen `intern.zuwendung`; eine neue Bestätigung nur mit der Nummer, die der Zähler gerade vergeben hat; danach
  nur das Storno bzw. Posten aktiv → inaktiv), `spenden_bestaetigt` und `zahlungen_bestaetigt` (kein Storno, keine
  Rücklastschrift einer bestätigten Zuwendung; die Meldung nennt die Nummer); Funktionen `steuerbescheid_erfassen`,
  `steuerbescheid_korrigieren`, `bestaetigung_erstellen` (Spender, Spenden, Zahlungen, Ausstellungsdatum, Unterzeichner),
  `bestaetigung_stornieren`.
- **Ausstellungsdatum:** nicht in der Zukunft, nicht vor der letzten Zuwendung und **nicht in einem Vorjahr** (strenger
  als oben: die Nummer folgt dem Ausstellungsjahr, eine zurückdatierte Bestätigung käme sonst nachträglich in die Reihe
  eines abgeschlossenen Jahres). Bescheid und Unterzeichner gelten am Ausstellungstag.
- **Unterzeichner (F49):** Kassenwart bzw. vertretungsweise Vorsitz, Regel `unterzeichnerHindernis` in
  `js/regeln/zuwendung.js` (Satzung § 7 Abs. 1). Hinweis der Satzungsprüfung: Gesetzliche Vertreter nach § 26 BGB sind
  Vorsitz und stellv. Vorsitz (§ 7 Abs. 1); der Kassenwart unterschreibt als Vorstandsmitglied im Auftrag – ob dafür ein
  Vorstandsbeschluss (Vollmacht) nötig ist und ob der stellv. Vorsitz zusätzlich unterschreiben soll, klärt der Vorstand
  mit dem Steuerberater (F51). Bis dahin bleibt es bei F49.
- **Zweck:** vorbelegt mit dem Satzungszweck (§ 2 Abs. 1); S2b warnt, wenn er davon abweicht. Ob die Weiterleitung an den
  Träger (§ 2 Abs. 2 a, § 58 Nr. 1 AO) auf der Bestätigung stehen muss, gehört zur Prüfung durch den Steuerberater (F51).
- **Lesen:** wie bei Spenden nur Vorstand und Administrator; „nur eigene“ für Mitglieder (Konzept Kap. 4) folgt mit D4,
  bis dahin sieht ein Mitglied keine Bestätigung in der App.
- **Änderungsprotokoll:** `intern.protokollieren('id')` speichert beim Erstellen die ganze Zeile, also auch das Doppel mit
  Name und Anschrift (lesen nur Vorstand und Administrator, wie die Tabelle). Die Einträge haben keine `mitglied_id`; D2
  findet sie über `datensatz_id` → `spender_id` und löscht sie mit dem Doppel nach der Frist (F52).
- **Löschung (D2):** Die Trigger verbieten Ändern und Löschen ohne Ausnahme; D2 ergänzt in einer neuen Migration einen
  eigenen Löschweg nach Ablauf der Frist. `unterzeichner_mitglied`, `ausgestellt_von_mitglied` und
  `storniert_von_mitglied` haben bewusst keinen Fremdschlüssel (Name und Amt stehen im Doppel).
- **Bewusst offen:** Der Kassenwart kann sich selbst eine Bestätigung ausstellen (auch über eigene Beiträge); ein
  Vier-Augen-Prinzip sieht F49 nicht vor – Frage an den Vorstand. `service_role` darf wie bei Spenden lesen (keine Edge
  Function braucht es; Schreiben ist entzogen). S2b lädt das Doppel möglichst erst zum Ansehen bzw. Drucken.

## Nachtrag S2b (Oberfläche)

- **Unterschrift im Erstellen-Dialog:** Mockup S2 (S8) zeigt „Unterzeichnet“ als Einstellung beim Bescheid. Umgesetzt ist
  die Wahl im Erstellen-Dialog (Kassenwart bzw. vertretungsweise Vorsitz mit Namen aus der Besetzung), weil die Datenbank
  den Unterzeichner je Bestätigung am Ausstellungstag prüft (S2a). Unter Einstellungen → Verein steht nur die Anzeige
  „Kassenwart (aktuell …), vertretungsweise Vorsitz“.
- **Bescheid korrigieren** bietet die Oberfläche nur an, solange keine Bestätigung auf ihn verweist; sonst nur „Neuer
  Bescheid“ (die Datenbank lehnt die Korrektur ohnehin ab).
- **Doppel nur zum Drucken:** Die Liste lädt Bestätigungen ohne `doppel`; `ladeBestaetigung` lädt das Doppel (Name und
  Anschrift) erst auf der Druckseite.
- **Original nur einmal:** Ohne Vermerk „Doppel“ druckt nur der Kassenwart, und nur direkt nach dem Erstellen; jeder
  spätere Aufruf zeigt die Bestätigung als Doppel. Andere Vorstandsmitglieder sehen sie nur an, ohne Druckknopf. Für den
  Dialog lädt die App nur Namen von Kassenwart und Vorsitz und die Nummern der gewählten Einnahmen (Datenschutzprüfung).
- **Druck:** Der Wortlaut folgt den amtlichen Mustern (BMF-Schreiben vom 7. 11. 2013, `muster = 'bmf-2013-11-07'`); für
  ein anderes Muster zeigt die App keine Vorlage. Die Vorlage füllt nur aus dem Doppel – spätere Änderungen an Spender,
  Verein oder Bescheid ändern eine ausgestellte Bestätigung nicht. Ein Doppel trägt den Vermerk „Doppel“, eine stornierte
  Bestätigung den Vermerk „storniert“ und lässt sich nicht drucken.
- **Geteilt:** Bestätigungen am Spender mit Storno und das Hinweisblatt bis 300 € folgen mit S2c.

## Nachtrag S2c (Oberfläche am Spender)

- **Am Spender:** Liste der Bestätigungen mit Art, Zeitraum bzw. Tag, Betrag und wer ausgestellt hat; „Doppel“ für alle,
  die die Bestätigung lesen dürfen (immer mit Vermerk), „Stornieren …“ nur für den Kassenwart. Eine stornierte
  Bestätigung bleibt mit Datum und Grund sichtbar. In der Übersicht je Jahr steht die Nummer der gültigen Bestätigung.
- **Storno:** Grund Pflicht (höchstens 200 Zeichen); danach sind die Zuwendungen wieder offen und erscheinen unter
  „Bestätigungen“ zum neuen Erstellen.
- **Hinweisblatt bis 300 €:** aus dem am Tag gültigen Bescheid und den Stammdaten des Vereins, ohne Namen und Beträge;
  ohne gültigen Bescheid kein Hinweisblatt. Der Knopf steht im Reiter „Bestätigungen“.
