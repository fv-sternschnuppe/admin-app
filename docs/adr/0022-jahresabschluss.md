# ADR 0022: Jahresabschluss – Jahresrechnung, Sperre des Geschäftsjahres, Wiederöffnen mit Freigabe

- **Status:** Angenommen (2026-12-02)
- **Datum:** 2026-12-02
- **Bezug:** [ADR 0018](0018-kasse-buchungen.md) (Buchungen unveränderlich, Storno), [ADR 0019](0019-belege.md),
  [ADR 0021](0021-zweckbindung.md), [ADR 0006](0006-berechtigungen-aemter-rls.md), [ADR 0011](0011-aenderungsprotokoll.md),
  Mockup [K6](../mockups/k6-jahresrechnung.html), Konzept 2.3, Kap. 10 F38–F40, Satzung § 1 Abs. 4, § 7 Abs. 2, § 8, § 9

## Kontext

Der Vorstand stellt die Jahresrechnung auf (§ 7 Abs. 2); die Mitgliederversammlung nimmt den Jahresbericht und den Bericht
des Kassenprüfers entgegen (§ 9 Abs. 1). Kassenprüfer ist der Schriftwart (§ 7 Abs. 1 d).
Konzept 2.3 verlangt Einnahmen und Ausgaben je Bereich und Kategorie, Anfangs- und Endbestände je Konto und die
gebundenen Mittel, als Druckansicht/PDF und CSV, und das Sperren gebuchter Jahre („Korrekturen danach nur als Storno“).
Entschieden (Mockup K6): Der Kassenwart schließt allein ab (F38), vor der Kassenprüfung (F40); Wiederöffnen nur mit
Grund und Freigabe durch Vorsitz oder Stellvertretung, solange die Kassenprüfung offen ist (F39).

Buchungen sind schon unveränderlich (ADR 0018). Was ein Jahr nachträglich ändern kann, sind neue Buchungen mit Datum
im Jahr (auch automatische aus Zahlungen, Lastschriftläufen und Rücklastschriften), Belege, Zuordnungen zu
Zweckbindungen, Anfangsbestand und Stichtag eines Kontos.

## Entscheidung

### Tabelle `jahresabschluesse` (RLS, pgTAP, Trigger `protokoll`)

| Spalte | Inhalt |
|---|---|
| `id` | `uuid` |
| `jahr` | `smallint` – Geschäftsjahr = Kalenderjahr (§ 1 Abs. 4) |
| `abgeschlossen_am`, `abgeschlossen_von_mitglied` | setzt die Datenbank |
| `rechnung` | `jsonb` – die Jahresrechnung zum Zeitpunkt des Abschlusses (Bestände je Konto, Summen je Kategorie mit Name und Bereich, gebundene Mittel je Bindung); keine Gegenparteien, keine Namen |
| `oeffnen_grund`, `oeffnen_beantragt_am`, `oeffnen_beantragt_von_mitglied` | Antrag auf Wiederöffnen (alle gesetzt oder alle leer; Grund 1–200 Zeichen) |
| `wiedergeoeffnet_am`, `wiedergeoeffnet_von_mitglied` | Freigabe des Antrags – danach ist das Jahr offen; die Zeile bleibt als Verlauf |

- Ein Jahr ist **abgeschlossen**, wenn es eine Zeile ohne `wiedergeoeffnet_am` gibt (höchstens eine, Teil-Index).
  Erneutes Abschließen legt eine neue Zeile an.
- **Unveränderlich** bis auf Antrag, Rücknahme/Ablehnung des Antrags und Freigabe (Trigger mit Kennzeichen in der
  Transaktion, auch im SQL Editor, wie ADR 0020/0021); kein `delete`, kein `truncate`.

### Abschließen (nur Kassenwart, F38)

Der Abschluss in der App ist die **Sperre** der Buchführung, nicht schon die Aufstellung der Jahresrechnung: Die stellt
der Vorstand auf (§ 7 Abs. 2) – ob er sie per Beschluss billigt, entscheidet er (Konzept Kap. 9 Nr. 27).

Funktion `jahr_abschliessen(jahr, bestaende jsonb)` – `bestaende` ordnet jedem eingerichteten Konto den Endbestand
laut Kontoauszug bzw. gezählter Barkasse zu. Die Datenbank prüft:

1. Das Jahr ist vorbei (vor dem heutigen Jahr in Europe/Berlin) und nicht abgeschlossen.
2. Das Vorjahr ist abgeschlossen – außer es liegt vor dem ersten Stichtag eines eingerichteten Kontos (erstes Jahr).
3. Jeder bestätigte Endbestand stimmt mit der Kasse überein; eine Abweichung klärt der Kassenwart vorher als Buchung.
4. Jede Ausgabe des Jahres, die nicht storniert ist, hat einen Beleg (Belegpflicht, ADR 0019) – Rücklastschriften
   ausgenommen (Beleg ist der Kontoauszug). Nach dem Abschluss lässt sich kein Beleg mehr anhängen.

Die Prüfliste der Oberfläche zeigt dazu Hinweise ohne Sperre: offene Auslagen und nicht gutgeschriebene Lastschriftläufe
aus dem Jahr, Zweckbindungen aus Spenden mit Frist im Folgejahr (nur bei eingeschalteter Frist, F37).

### Sperre (Datenbank, für alle – auch im SQL Editor)

In einem abgeschlossenen Jahr lehnt die Datenbank ab:

- **Buchungen** mit Datum im Jahr – von Hand, Umbuchung, Storno mit Datum im Jahr und automatisch aus Zahlungen,
  Lastschriftläufen, Rücklastschriften und Erstattungen. Damit scheitert auch eine Zahlung oder Gutschrift mit Datum
  im Jahr („Geschäftsjahr abgeschlossen“).
- **Storno** einer Buchung aus dem Jahr ist möglich, aber mit Datum im offenen Jahr (ADR 0018 lässt das Datum wählen;
  Standard heute). Das Storno einer **Zahlung** bucht die Gegenbuchung bisher zum Datum der Einnahme; liegt dieses in
  einem abgeschlossenen Jahr, bucht es zum heutigen Tag.
- **Belege** an Buchungen aus dem Jahr: anhängen und zurückziehen.
- **Zweckbindungen** mit `seit` im Jahr; **Verwendungen** (zuordnen, lösen) zu Ausgaben aus dem Jahr. Auflösen bleibt
  möglich (wirkt ab dem Tag der Auflösung).
- **Konten:** Anfangsbestand und Stichtag (auch Einrichten) mit Stichtag in oder vor einem abgeschlossenen Jahr.

Hilfsfunktion `intern.jahr_gesperrt(jahr)` (`security definer`, `search_path = ''`, nur lesend), genutzt von den
Triggern; Regel in `js/regeln/jahresabschluss.js` wiederholt (Datum gesperrt, abschließbar, wiederöffnen möglich), damit
die Oberfläche vor dem Speichern hinweist.

### Jahresrechnung (berechnet)

Funktion `jahresrechnung(jahr)` (`security invoker`, liest mit den Rechten der Person): für ein abgeschlossenes Jahr
`rechnung` aus dem Abschluss, sonst live berechnet:

- **Bestände je Konto** (eingerichtet, Stichtag ≤ 31.12.): Anfang (01.01. bzw. Stichtag, wenn er im Jahr liegt),
  Einnahmen, Ausgaben, Umbuchungen, Ende 31.12. Ein Storno zählt auf der Seite der stornierten Buchung, im Jahr seines
  Datums.
- **Je Bereich und Kategorie** (ideell, Vermögensverwaltung, Zweckbetrieb, wirtschaftlicher Geschäftsbetrieb):
  Einnahmen, Ausgaben, Ergebnis; Umbuchungen in keinem Bereich.
- **Gebundene Mittel zum 31.12.:** je Bindung mit `seit` ≤ 31.12., nicht bis dahin aufgelöst (wegen „Fehler“ aufgelöste
  nie), der Rest nach den Verwendungen mit Ausgaben bis 31.12., die bis dahin nicht storniert sind; dazu „frei
  verfügbar“ = Endbestand − gebunden.

Der gespeicherte Stand sichert die vorgelegte Rechnung gegen spätere Umbenennungen (Kategorie, Konto, Bindung). Die
**CSV** (alle Buchungen des Jahres: Nummer, Datum, Konto, Art, Betrag, Kategorie, Bereich, Gegenpartei, Text, Storno
von, Belege) und die **Druckansicht** (A4 über den Browser, auch als PDF) erstellt die Oberfläche aus den gelesenen
Daten; kein Dienst, keine Bibliothek.

### Wiederöffnen (F39)

- `jahr_oeffnen_beantragen(jahr, grund)` – nur Kassenwart; nur das **letzte** abgeschlossene Jahr (sonst stimmten die
  Anfangsbestände des Folgejahres nicht mehr).
- `jahr_oeffnen_zuruecknehmen(jahr)` – Kassenwart; `jahr_oeffnen_ablehnen(jahr)` – Vorsitz oder Stellvertretung.
- `jahr_oeffnen_freigeben(jahr)` – **Vorsitz oder Stellvertretung**, nicht wer beantragt hat (Vier-Augen-Prinzip in der
  Datenbank). Danach ist das Jahr offen; Korrekturen, dann erneut abschließen.
- „Nur solange die Kassenprüfung offen ist“ prüft die Datenbank ab K7 (Prüfbericht); bis dahin gibt es keine
  abgeschlossene Kassenprüfung.

### Rechte

- **Lesen** (`jahresabschluesse`, `jahresrechnung`): Vorstand und Administrator (wie Buchungen); der Kassenprüfer ist
  zugleich Schriftwart und damit Vorstand (§ 7 Abs. 1 d); ein Prüfer außerhalb des Vorstands (Konzept Kap. 9 Nr. 1) erst
  mit K7.
- **Schreiben** nur über die Funktionen oben (`security definer` in `intern` mit `search_path = ''` und Amtsprüfung,
  Wrapper `security invoker` nur für `authenticated`); keine Schreib-Policies, kein `truncate`, `service_role` ohne
  Schreibrecht; ohne eigenes Mitglied kein Schreiben.

### Oberfläche (Mockup K6)

Reiter „Jahresrechnung“ in der Kasse (`#/kasse/jahresrechnung[/<jahr>]`): Jahr wählen, Stand offen/abgeschlossen,
Kacheln, Bestände, Bereiche, gebundene Mittel; CSV, Drucken; „Jahr abschließen …“ mit Prüfliste und Endbeständen;
Wiederöffnen beantragen bzw. freigeben/ablehnen; Hinweis und Schloss an Buchungen abgeschlossener Jahre; Datum im
gesperrten Jahr beim Buchen abgelehnt; mobil nur lesen und drucken.

### Umsetzung (geteilt, Roadmap)

- **K6a:** Tabelle, Funktionen, Trigger der Sperre, Policies, pgTAP; `js/regeln/jahresabschluss.js`,
  `js/daten/jahresabschluss.js` (laden, Prüfliste, abschließen, wiederöffnen, CSV).
- **K6b:** Oberfläche nach Mockup K6, Druckansicht, E2E.

## Begründung

- **Sperre in der Datenbank:** Nur so gilt sie auch für automatische Buchungen und im SQL Editor; die Oberfläche allein
  ließe Zahlungen mit altem Datum durch.
- **Bestätigte Endbestände:** Der Abgleich mit Kontoauszug und gezählter Barkasse ist die wichtigste Prüfung vor dem
  Abschluss; Abweichungen werden sichtbar gebucht, nicht still übernommen.
- **Gespeicherter Stand statt Neuberechnung:** Die der Mitgliederversammlung vorgelegte Rechnung bleibt gleich, auch wenn
  später Kategorien umbenannt werden.
- **Berechnung in SQL:** eine Quelle für Anzeige und Abschluss; die Oberfläche rechnet nicht nach.
- **Wiederöffnen nur das letzte Jahr, mit Freigabe:** Fehler vor der Prüfung bleiben korrigierbar, ohne dass der
  Kassenwart allein ein geprüftes Jahr ändern kann.

## Konsequenzen

- Trigger an `buchungen`, `belege`, `zweckbindungen`, `zweckbindung_verwendungen`, `konten`; `intern.zahlung_storno_buchen`
  neu (Datum im offenen Jahr).
- `audit_log_lesen` nimmt `jahresabschluesse` in die Vorstandsgruppe auf.
- K7 (Kassenprüfung) baut auf dem Abschluss auf und sperrt das Wiederöffnen nach dem Prüfbericht.
- Verarbeitungsverzeichnis (Kasse) und Konzept 3.3 (Löschfrist) werden mit K6a ergänzt.

## Datenschutz & Sicherheit

- **Keine neuen Personendaten:** `rechnung` enthält keine Gegenparteien; wer abgeschlossen, beantragt oder freigegeben
  hat, steht als Mitglied wie bei Buchungen.
- **CSV mit Gegenparteien** (Namen von Mitgliedern und Spendern) nur für Vorstand und Administrator, wie die Buchungen in
  der App; Hinweis in der Oberfläche, die Datei nicht weiterzugeben und nach der Prüfung zu löschen.
- **Rechte in der Datenbank:** RLS, Amtsprüfung, Vier-Augen-Prinzip beim Wiederöffnen, Unveränderlichkeit per Trigger,
  pgTAP je Rolle (Zugriff und Ablehnung).
- **Löschfrist:** 10 Jahre ab Ende des Kalenderjahres des Abschlusses (§ 147 AO, wie die Buchungen); Löschung mit D2.

## Nachtrag K6a (Umsetzung)

- Migration `jahresabschluss`: Tabelle `jahresabschluesse` (gültiger Abschluss je Jahr über Teil-Index), Hilfsfunktionen
  `intern.jahr_gesperrt`, `intern.gesperrt_bis`, `intern.jahresrechnung_berechnen` (`security invoker`), Wrapper
  `public.jahresrechnung`; Trigger `jahresabschluesse_pruefen` (Jahr vorbei, Vorjahr, Belege, kein offener Rückzug eines
  Belegs – auch direkt eingetragen), `*_unveraenderlich`; Sperre `buchungen_jahressperre` (vor der Buchungsnummer),
  `belege_jahressperre`, `zweckbindungen_sperre`, `verwendungen_sperre`, `konten_sperre`; `intern.zahlung_storno_buchen`
  neu; Funktionen `jahr_abschliessen` (vergleicht die Endbestände nach dem Eintragen), `jahr_oeffnen_beantragen`,
  `_zuruecknehmen` (Kassenwart bzw. Vorsitz/Stellvertretung), `_freigeben`.
- Eine **Rücklastschrift** mindert in der Jahresrechnung die Beitragseinnahmen (netto, wie die Summen der Kasse seit K1),
  statt als Ausgabe zu zählen.
- Ein **offener Antrag auf Zurückziehen eines Belegs** verhindert den Abschluss (danach ließe er sich weder freigeben
  noch zurücknehmen).
- **Solange das Wiederöffnen beantragt ist,** lässt sich kein Jahr abschließen, und freigegeben wird nur das letzte
  abgeschlossene Jahr – sonst stünde nach der Freigabe ein offenes Jahr vor einem abgeschlossenen.
- `public.jahresrechnung` lehnt ab (42501), wer weder Vorstand noch Administrator ist; `intern.jahr_gesperrt` und
  `intern.gesperrt_bis` sind nur für Trigger und Funktionen.
- **Auflösen einer Zweckbindung** bleibt auch für Bindungen aus abgeschlossenen Jahren möglich (wirkt ab dem Tag der
  Auflösung); der gespeicherte Stand des abgeschlossenen Jahres ändert sich dadurch nicht.
- **D2** braucht eine Ausnahme vom Trigger `jahresabschluesse_unveraenderlich`: Löschen nach 10 Jahren und Leeren der
  Personen (`*_von_mitglied`) mit dem Mitglied.
- JS: `js/regeln/jahresabschluss.js` (Datum gesperrt, offen ab, abschließbar, wiederöffnen möglich, Summen),
  `js/daten/jahresabschluss.js` (laden, Offenes und Prüfliste, Endbestände prüfen, abschließen, wiederöffnen, CSV mit
  Schutz vor Formeln in Tabellenkalkulationen).

## Nachtrag K6b (Umsetzung)

- Oberfläche nach Mockup K6 unter `#/kasse/jahresrechnung` (Reiter „Jahresrechnung“): Jahr wählen (Standard: Vorjahr),
  Stand offen/abgeschlossen, Kacheln, Bestände, Bereiche, gebundene Mittel; CSV (nur am Computer) mit Hinweis zum
  Umgang; Druckansicht über den Browser mit Vereinsname, Stand und Unterschriftszeilen (Kassenwart, Kassenprüfer).
- „Jahr abschließen …“ nur für den Kassenwart, wenn das Jahr abschließbar ist; die Prüfliste sperrt bei fehlenden Belegen
  und offenem Rückzug, offene Auslagen und Läufe sind Hinweise; die Endbestände werden eingegeben und vor dem Senden mit
  der Rechnung verglichen.
- Wiederöffnen: Kassenwart beantragt (letztes abgeschlossenes Jahr) und nimmt zurück; Vorsitz oder Stellvertretung geben
  frei oder lehnen ab – nicht, wer beantragt hat.
- Buchungen: Hinweis und Schloss an Buchungen abgeschlossener Jahre (ohne „Beleg fehlt“), Belege dort nicht mehr
  nachreichen oder zurückziehen; Datum im abgeschlossenen Jahr beim Buchen, Umbuchen und Stornieren schon in der App
  abgelehnt.
- Mobil (Mockup S5): Ergebnis, Endbestand, Bereiche und gebundene Mittel als Karten; Drucken möglich, Abschluss und CSV
  am Computer.
