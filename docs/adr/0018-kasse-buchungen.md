# ADR 0018: Kasse – Konten und Buchungen

- **Status:** Angenommen (2026-12-01)
- **Datum:** 2026-12-01
- **Bezug:** [ADR 0015](0015-zahlungen.md) (Zahlungen), [ADR 0017](0017-lastschrift.md) (Lastschriftläufe,
  Rücklastschrift), [ADR 0016](0016-mahnungen.md) (`verein_intern`), [ADR 0011](0011-aenderungsprotokoll.md),
  [ADR 0006](0006-berechtigungen-aemter-rls.md), Mockup [K1](../mockups/k1-kasse.html), Konzept 2.3,
  Satzung § 1 Abs. 4, § 3, § 7 Abs. 2

## Kontext

Bisher kennt die App Beiträge, Zahlungen darauf und Lastschriftläufe, aber keine Kasse: keine Kontostände, keine
übrigen Einnahmen und Ausgaben (Spenden, Kuchenverkauf, Anschaffungen für die Kita, Bankgebühren) und keine Zuordnung
zu den steuerlichen Bereichen, die der Verein als gemeinnützige Körperschaft trennen muss (ideeller Bereich,
Vermögensverwaltung, Zweckbetrieb, wirtschaftlicher Geschäftsbetrieb). Der Kassenwart führt die Kasse und legt die
Jahresrechnung vor (§ 7 Abs. 2); das Geschäftsjahr ist das Kalenderjahr (§ 1 Abs. 4).

Mit dem Mockup K1 ist entschieden: **genau zwei Konten** (Girokonto, Barkasse) mit Anfangsbestand; Buchung mit Datum,
Konto, Betrag, Gegenpartei, Text und **Kategorie, die den steuerlichen Bereich festlegt**; Nummer je Geschäftsjahr;
**nichts ändern oder löschen, Fehler stornieren** (Gegenbuchung); Umbuchung zwischen den Konten; **buchen nur der
Kassenwart** (keine Vertretung); **Zahlungen zum Beitrag buchen automatisch**, ein Lastschriftlauf als eine
Sammelbuchung. Belege (K2), Kontoauszug-Import (K3), Zweckbindung (K5) und Jahresabschluss mit Sperre (K6) folgen.

Das sind neue Tabellen mit Personendaten (Gegenpartei: Mitglieder, Spender, Firmen) und neue Berechtigungen.

## Entscheidung

### Tabelle `konten` (zwei Zeilen, angelegt von der Migration)

| Spalte | Inhalt |
|---|---|
| `id` | `uuid` |
| `art` | `giro` \| `bar`, eindeutig – es gibt genau diese zwei Konten (Entscheidung zum Mockup) |
| `bezeichnung` | `text`, 1–40 Zeichen („Girokonto“, „Barkasse“) |
| `anfangsbestand` | `bigint`, Cent (darf bei der Barkasse nicht negativ sein) |
| `stichtag` | `date` – Stand laut Kontoauszug bzw. Kassenzählung; gebucht wird ab diesem Tag |
| `hinweis` | `text`, ≤ 100 Zeichen, z. B. „verwahrt vom Kassenwart“ – Amt statt Name, keine Angaben zur Person |

Kein Anlegen und Löschen über die API. Anfangsbestand und Stichtag ändert der Kassenwart nur, **solange das Konto keine
Buchungen hat**; die Bezeichnung und der Hinweis jederzeit. Die IBAN des Girokontos bleibt in `verein_intern` (ADR 0016).

### Tabelle `kategorien`

| Spalte | Inhalt |
|---|---|
| `id` | `uuid` |
| `name` | `text`, 1–60 Zeichen, eindeutig (ohne Groß-/Kleinschreibung) |
| `bereich` | `ideell` \| `vermoegen` \| `zweckbetrieb` \| `wirtschaftlich` |
| `richtung` | `einnahme` \| `ausgabe` \| `beide` |
| `schluessel` | `text`, nur für Kategorien, die die App selbst benutzt (`mitgliedsbeitraege`), eindeutig, nicht änderbar |
| `aktiv` | `boolean` – ausgeblendete Kategorien bleiben an alten Buchungen |

Vorbelegt mit der Liste aus Mockup K1 (S5). Der Kassenwart legt Kategorien an, benennt sie um und blendet sie aus;
**Bereich und Richtung einer Kategorie mit Buchungen bleiben fest** (sonst änderte sich die Zuordnung alter Jahre).
Löschen nur ohne Buchungen. Die Kategorie mit Schlüssel `mitgliedsbeitraege` lässt sich nicht ausblenden.

### Tabelle `buchungen` (RLS, pgTAP, Trigger `protokoll` mit Mitglied)

| Spalte | Inhalt |
|---|---|
| `id` | `uuid` |
| `nummer` | `text unique`, `JJJJ-NNNN` – vergibt die Datenbank fortlaufend je Geschäftsjahr (Jahr des Buchungsdatums; `intern.buchungsnummern`), nie doppelt |
| `datum` | `date` – Tag der Zahlung laut Kontoauszug bzw. Kasse; nicht in der Zukunft, nicht vor dem Stichtag des Kontos |
| `konto_id` | `uuid`, `references konten` |
| `betrag` | `bigint`, Cent, **mit Vorzeichen**: Einnahme positiv, Ausgabe negativ, nie 0 |
| `art` | `einnahme` \| `ausgabe` \| `umbuchung` \| `storno` |
| `kategorie_id` | `uuid`, Pflicht außer bei `umbuchung`; Richtung muss passen |
| `gegenpartei` | `text`, 1–70 Zeichen (bei Umbuchung leer) |
| `text` | `text`, 1–140 Zeichen |
| `mitglied_id` | `uuid`, nur bei Buchungen aus Zahlungen und Rücklastschriften (`on delete restrict`, wie `zahlungen`) |
| `zahlung_id` | `uuid unique`, Buchung aus einer Zahlung (Überweisung, bar) |
| `lauf_id` | `uuid unique`, Sammelbuchung eines Lastschriftlaufs |
| `lastschrift_id` | `uuid unique`, Rückgabe einer Lastschrift |
| `umbuchung_id` | `uuid` – verbindet die beiden Hälften einer Umbuchung |
| `storno_von` | `uuid unique`, `references buchungen` – die Gegenbuchung zeigt auf die stornierte Buchung |
| `storno_grund` | `text`, 1–200 Zeichen, nur bei `storno` |
| `erfasst_am`, `erfasst_von_mitglied` | setzt der Trigger |

- **Unveränderlich:** kein `update` und kein `delete` – ein Trigger `before update or delete` weist jede Änderung ab,
  **auch im SQL Editor** (`postgres`, Konzept 10.1); einzige Ausnahme ist später die Löschung nach Ablauf der Frist
  über eine eigene Funktion (D2). Eine Buchung gilt
  als storniert, wenn eine Gegenbuchung auf sie zeigt; die Gegenbuchung hat den umgekehrten Betrag, dasselbe Konto,
  dieselbe Kategorie, das Datum des Stornos und einen Grund. Eine Gegenbuchung lässt sich nicht stornieren (richtig
  neu buchen). Eine Umbuchung wird als Ganzes storniert (beide Hälften).
- **Umbuchung** = zwei Buchungen mit gleicher `umbuchung_id` (Abgang und Zugang, Summe 0), ohne Kategorie; zählt in
  keinem Bereich und nicht als Einnahme oder Ausgabe.
- **Steuerlicher Bereich** nur über die Kategorie (keine eigene Spalte, keine Abweichung je Buchung).
- **Barkasse nie negativ:** Eine Buchung, nach der der Bestand der Barkasse am Buchungsdatum oder danach unter 0 läge,
  lehnt die Datenbank ab (Sperre je Konto per Advisory Lock gegen gleichzeitige Buchungen). Das gilt auch für die
  automatische Gegenbuchung eines Bar-Stornos: Dann wird das Storno der Zahlung mit einer verständlichen Meldung
  abgewiesen („erst die Barkasse ausgleichen“) – lieber keine Buchung als ein falscher Bestand.
- **Gegenbuchung** trägt nur `storno_von` (keine `zahlung_id`, `lauf_id`, `lastschrift_id`), damit die Eindeutigkeit
  der Herkunft bleibt.

### Schreiben nur über Funktionen (Kassenwart)

Angemeldete Personen haben kein Schreibrecht auf `buchungen`. Funktionen in `intern` (`security definer`,
`search_path = ''`, prüfen zuerst `intern.hat_amt('kassenwart')`), aufgerufen über Wrapper in `public`
(`security invoker`):

- `buchen(datum, konto, betrag, kategorie, gegenpartei, text)` – Einnahme bzw. Ausgabe nach dem Vorzeichen,
- `umbuchen(von, nach, datum, betrag, text)`,
- `buchung_stornieren(buchung, grund)` – für eigene Buchungen und Umbuchungen; für die **Sammelbuchung eines Laufs**
  und die **Buchung einer Rücklastschrift** ebenfalls (Korrekturweg, z. B. falsches Datum: stornieren und als normale
  Buchung richtig neu buchen – Zahlungen und Lauf bleiben davon unberührt). Nicht für Buchungen aus einer Zahlung
  (Überweisung, bar): die bucht nur das Storno der Zahlung zurück.

`konten` und `kategorien` ändert der Kassenwart direkt (Spaltenrechte, Policies, Trigger für die Regeln oben).
**Keine Vertretung:** Vorsitz, Stellvertretung und Administrator buchen nicht (Entscheidung zum Mockup).

### Buchungen aus Zahlungen und Lastschriftläufen (automatisch)

Triggerfunktionen bzw. Ergänzungen in `intern` (`security definer`, ohne eigene Amtsprüfung – sie laufen nur als
Folge einer erlaubten Zahlung bzw. eines Laufs, deren Rechte ADR 0015/0017 regeln; `returns trigger` bzw. nur aus den
Funktionen des Laufs aufgerufen, kein Ausführungsrecht für `authenticated` oder `anon`). Alle Werte stammen aus der
Zahlung bzw. dem Lauf und dem Mitglied, nichts aus der Eingabe; `erfasst_von_mitglied` ist, wer die Zahlung erfasst
hat. Auslöser sind eindeutig, damit nichts doppelt bucht:

| Anlass | Buchung |
|---|---|
| Zahlung Überweisung erfasst (nur `art = 'ueberweisung'`) | Einnahme auf dem Girokonto, Datum = Eingang, Kategorie `mitgliedsbeitraege`, Gegenpartei = Name des Mitglieds, Text „Mitgliedsbeitrag <Beitragsjahr> · Überweisung“ |
| Zahlung bar erfasst (nur `art = 'bar'`) | dasselbe auf der Barkasse |
| Zahlung Überweisung oder bar storniert | Gegenbuchung (Art `storno`, Grund = Storno-Grund der Zahlung) |
| „Einzug gutgeschrieben“ (in `intern.lastschriftlauf_gutschreiben`) | **eine** Einnahme auf dem Girokonto über die Summe des Laufs (Sammelbuchung, wie auf dem Kontoauszug), Datum = Tag der Gutschrift, Kategorie `mitgliedsbeitraege`, Gegenpartei „Beitragslauf <Monat>“, Text „Sammellastschrift · n Beiträge“, `lauf_id`; Zahlungen mit `art = 'lastschrift'` buchen **nicht** einzeln |
| Rücklastschrift (in `intern.ruecklastschrift_erfassen`) | **genau eine** Ausgabe auf dem Girokonto über den Betrag, Datum der Rückbuchung, Kategorie `mitgliedsbeitraege`, Gegenpartei = Mitglied (nicht der Kontoinhaber), `mitglied_id`, `lastschrift_id`, Text „Rücklastschrift“ ohne Rückgabecode (der bleibt in `lastschriften`, nur Kassenwart); das Storno der Lastschrift-Zahlung bucht nicht zusätzlich; die Sammelbuchung bleibt unverändert |

- Liegt das Datum vor dem Stichtag des Kontos, entsteht keine Buchung (Bestand vor dem Start steckt im
  Anfangsbestand); ein späteres Storno einer solchen Zahlung bucht ebenfalls nicht.
- Bankgebühren für Rücklastschriften bucht der Kassenwart selbst (Kategorie „Bankgebühren“).
- Bestehende Zahlungen werden nicht nachträglich gebucht; der Anfangsbestand zum Stichtag enthält sie.

### Lesen

`konten`, `kategorien`, `buchungen`: Vorstand (alle Ämter) und Administrator lesen (Schriftwart zugleich
Kassenprüfer, § 7 Abs. 1d; Prüfvermerke K7). Mitglieder ohne Amt und `anon`: nichts. Änderungsprotokoll der drei
Tabellen: wie Zahlungen (Vorstand, Administrator) – die Policy `audit_log_lesen` nimmt sie in die Vorstandsgruppe auf.
Der Zähler `intern.buchungsnummern` hat keine Rechte für angemeldete Personen.

Wer Zahlungen erfassen darf (Kassenwart, Vorsitz, Stellvertretung, **Administrator**, ADR 0015), löst damit
Buchungen aus, ohne selbst buchen zu dürfen.

### Regeln (`js/regeln/kasse.js`, getestet, in der Datenbank wiederholt)

Geschäftsjahr einer Buchung (Kalenderjahr, § 1 Abs. 4), Buchungsnummer, Kontostand zu einem Tag (Anfangsbestand +
Buchungen bis einschließlich), Summen nach Bereich und Kategorie ohne Umbuchungen (Grundlage der Jahresrechnung K6),
Storno erlaubt (nicht schon storniert, keine Gegenbuchung, nicht aus Zahlung), Barkasse nicht negativ.

### Abweichung von ADR 0015

ADR 0015 kündigte `zahlungen.buchung_id` an; verknüpft wird umgekehrt über `buchungen.zahlung_id` (die Zahlung
entsteht zuerst, die Buchung folgt ihr; `zahlungen` bleibt unverändert).

### Umsetzung (geteilt, Roadmap)

- **K1a:** Migration (`konten`, `kategorien`, `buchungen`, Nummern, Funktionen, RLS, Protokoll), Regeln, `js/daten/kasse.js`; pgTAP je Rolle.
- **K1b:** Oberfläche nach Mockup K1 (S1–S5, S7, S8).
- **K1c:** automatische Buchungen aus Zahlungen, „Einzug gutgeschrieben“ und Rücklastschrift (S6).

## Begründung

- **Betrag mit Vorzeichen** statt Betrag plus Richtung: Kontostand und Summen sind einfache Summen, Storno ist der
  umgekehrte Betrag. Die Art hält trotzdem fest, was gemeint war.
- **Unveränderliche Buchungen mit Storno** entsprechen den Grundsätzen ordnungsmäßiger Buchführung (GoBD:
  Unveränderbarkeit, Nachvollziehbarkeit) und dem Konzept (Kap. 2.3); das Änderungsprotokoll allein würde Änderungen
  nur dokumentieren, nicht verhindern.
- **Nummer je Geschäftsjahr** trägt der Papierbeleg bis K2; lückenlos ist sie nicht garantiert (abgebrochene
  Transaktionen), aber eindeutig und fortlaufend – für einen Verein dieser Größe ausreichend; Stornos bekommen eine
  eigene Nummer.
- **Bereich über die Kategorie**: Ehrenamtliche wählen eine verständliche Kategorie, die steuerliche Zuordnung bleibt
  einheitlich; die Jahresrechnung (K6) summiert danach.
- **Schreiben über Funktionen** wie bei Mandaten und Läufen: die Regeln (Nummer, Vorzeichen, Bestand der Barkasse,
  Storno) stehen an einer Stelle; die Unveränderlichkeit sichert zusätzlich ein Trigger, der auch im SQL Editor greift.
- **Automatisch buchen** (Entscheidung): keine doppelte Erfassung, Beiträge in der Kasse stimmen mit den Zahlungen
  überein; die Sammelbuchung entspricht dem Kontoauszug und dem Buchungsbudget der Bank.
- **Nur zwei Konten** (Entscheidung): kein Anlegen, weniger Oberfläche; ein drittes Konto bräuchte eine neue ADR.

## Konsequenzen

- Zahlungen (B3) und Lastschriftläufe (B5d) bekommen Trigger bzw. Ergänzungen in den Funktionen (K1c); deren Rechte
  bleiben unverändert – wer eine Zahlung erfassen darf, löst die Buchung aus, ohne selbst buchen zu dürfen.
- Ohne Stichtag und Anfangsbestand (beides setzt der Kassenwart einmal) zeigt die Kasse keinen verlässlichen Stand;
  die Migration legt die Konten mit Anfangsbestand 0 und Stichtag = Tag der Migration an.
- Jahressperre (K6) und Prüfvermerke (K7) bauen auf `buchungen` auf; Belege (K2) hängen an `buchungen.id`.
- Ein Konto oder eine Kategorie mit Buchungen lässt sich nicht löschen.

## Datenschutz & Sicherheit

- **Personendaten:** Gegenpartei (Name von Mitgliedern, Spendern, Firmen, Händlern) und Text; bei Buchungen aus
  Zahlungen und Rücklastschriften der Bezug zum Mitglied. Keine IBAN, keine Anschrift.
- **Keine Daten über Kinder und ihre Familien** (Konzept 3.5) – weder im Text noch in der **Gegenpartei**: bei
  Kostenübernahmen ist die Gegenpartei der Träger bzw. die Kita, nie Eltern; bei Barverkäufen kein Käufername
  („Kuchenverkauf Sommerfest“). Hilfetext an beiden Feldern.
- **Rechtsgrundlage:** Art. 6 Abs. 1 lit. c DSGVO (Aufzeichnungspflichten § 63 Abs. 3, § 147 AO; Rechenschaft des
  Vorstands § 27 Abs. 3, § 666 BGB), lit. b (Mitgliedschaft; Verträge mit Händlern), lit. f (Spender und andere
  Dritte). Das Verarbeitungsverzeichnis bekommt die Betroffenengruppe „Dritte (Spender, Händler)“; die Information nach
  Art. 14 DSGVO für Dritte klärt spätestens S1 (Spenden).
- **Aufbewahrung:** Buchungen 10 Jahre ab Ende des Kalenderjahres (§ 147 Abs. 1, 3 und 4 AO), Belege (K2) 8 Jahre.
  **Der Name in der Gegenpartei bleibt als Teil des Buchungssatzes bis zur Löschung der Buchung** (Art. 17 Abs. 3
  lit. b DSGVO) – wie im Konzept 3.3 („Name und Anschrift bis Ende der steuerlichen Aufbewahrungsfrist der zugehörigen
  Buchungen“); eine frühere Anonymisierung des Mitglieds ändert Buchungen nicht. `erfasst_von_mitglied` wird wie im
  Änderungsprotokoll mit dem Mitglied geleert (D2). Buchungen mit Bezug zum Mitglied gehören in die Auskunft (D4).
- **Rechte:** RLS auf allen drei Tabellen, lesen nur Vorstand und Administrator, schreiben nur der Kassenwart über
  Funktionen bzw. Policies; `anon` nichts. pgTAP je Rolle (Kassenwart, Kassenwart mit beendetem Amt, Vorsitz,
  Stellvertretung, Schriftwart, Administrator, Mitglied ohne Amt, Konto ohne Mitglied, `anon`): Lesen, Funktionen und
  direkte Aufrufe der `intern`-Funktionen; Triggerfunktionen ohne Ausführungsrecht. Fachlich: Zahlung durch Vorsitz
  bzw. Administrator bucht, sie selbst buchen nicht; Lastschrift-Zahlung bucht nicht einzeln, Lauf bucht einmal,
  Rücklastschrift genau einmal; Zahlung vor dem Stichtag bucht nicht (auch ihr Storno nicht); Barkasse nicht negativ
  (auch rückdatiert, auch beim Bar-Storno); Storno einer Gegenbuchung und doppeltes Storno abgewiesen; Umbuchung nur als
  Ganzes; Bereich/Richtung einer benutzten Kategorie fest, `mitgliedsbeitraege` nicht ausblendbar; Anfangsbestand mit
  Buchungen fest, Konten weder anlegen noch löschen; **`update`/`delete` einer Buchung auch als `postgres` abgewiesen**;
  Protokoll für den Vorstand sichtbar, nicht für Mitglieder.
- **Änderungsprotokoll** (Trigger `protokoll`) auf allen drei Tabellen; lesen wie die Tabellen.
- Verarbeitungsverzeichnis: neue Verarbeitung „Kasse und Buchführung“ (Daten, Empfänger, Frist, Dritte) und
  Konzept 3.3 (Frist für Buchungen und Belege festlegen) mit K1a.
- Die Jahressperre (K6) muss auch automatische Buchungen mit zurückdatiertem Eingang abfangen.

## Nachtrag K1a (Umsetzung)

- **Kontostände** liefert die Sicht `kontostaende` (`security_invoker`, Anfangsbestand + Buchungen bis heute), damit
  die App nicht alle Buchungen seit dem Stichtag laden muss; Buchungen lädt sie je Geschäftsjahr.
- **Storno** erhält standardmäßig das heutige Datum, wahlweise einen Tag zwischen der stornierten Buchung und heute
  (z. B. noch im alten Geschäftsjahr, solange es nicht gesperrt ist – K6; sonst stünde die Korrektur im neuen Jahr und
  der Endbestand zum 31.12. wiche vom Kontoauszug ab), und den Text „Storno zu <Nummer>“; das Storno einer Umbuchung bekommt
  eine eigene `umbuchung_id` (Paar wie die Umbuchung, ohne Kategorie und Gegenpartei) und zählt wie diese in keinem
  Bereich. Auch ein Storno darf die Barkasse nicht unter 0 bringen.
- **Konten** legt die Migration an (Anfangsbestand 0, Stichtag = Tag der Migration, Hinweis „verwahrt vom
  Kassenwart“ – über die API nicht änderbar, damit dort kein Name steht); der Kassenwart trägt Anfangsbestand und
  Stichtag vor der ersten Buchung ein. Der **Anfangsbestand ist der Stand zu Beginn des Stichtags** (Endstand des
  Vortags); Umsätze am Stichtag werden gebucht. Empfohlen: der 01.01. bzw. der Tag der Kontoeröffnung.
- **Unveränderlich** auch gegen `truncate` (Statement-Trigger, auch bei `cascade`). Grenze: Der Eigentümer der
  Datenbank kann Trigger abschalten – der Schutz verhindert Versehen, nicht Absicht; Nachweis über Änderungsprotokoll
  und Kassenprüfung (nach K6 lückenlose Nummern je Jahr).
- **D2:** Die spätere Löschung nach Fristablauf braucht eine eigene Funktion mit Ausnahme im Trigger (auch zum Leeren
  von `erfasst_von_mitglied` mit dem Mitglied).
- `service_role` (Edge Functions) schreibt nicht in die Kasse; Freitexte ohne Steuerzeichen (auch in der Datenbank).
- **Kategorien** vorbelegt wie im Mockup; der Name ist ohne Groß-/Kleinschreibung eindeutig; eine Kategorie mit
  Buchungen lässt sich nicht löschen (Fremdschlüssel), nur ausblenden.
- Regeln in `js/regeln/kasse.js` (Geschäftsjahr, Nummer, Kontostand, Seite und Summen, Storno, Barkasse), Datenzugriff in
  `js/daten/kasse.js`; Oberfläche K1b, automatische Buchungen K1c.

## Nachtrag K1c (Umsetzung)

- **Konto einrichten:** Automatisch gebucht wird erst, wenn der Kassenwart das Konto eingerichtet hat
  (`konten.eingerichtet_am`, Funktion `konto_einrichten(konto, anfangsbestand, stichtag)`, einmalig). Die Einrichtung
  bucht Zahlungen, gutgeschriebene Läufe und Rücklastschriften ab dem Stichtag nach (Erfasser: der Kassenwart). Sonst
  hätte die erste Zahlung des Vorsitzes Anfangsbestand und Stichtag (0, Tag der Migration) festgeschrieben. Konten mit
  Buchungen gelten bei der Migration als eingerichtet.
- **Trigger `zahlungen_buchen`** (`security definer`, ohne Ausführungsrecht für angemeldete Personen) bucht nur
  Zahlungen mit Art `ueberweisung` bzw. `bar`: beim Anlegen die Einnahme, beim Storno die Gegenbuchung **zum Datum der
  stornierten Buchung** (eine Fehleingabe bleibt im richtigen Geschäftsjahr; die Jahressperre folgt mit K6) mit dem
  Storno-Grund der Zahlung (ohne Steuerzeichen). Reicht die Barkasse für das Storno einer Barzahlung nicht, lehnt die
  Datenbank das ganze Storno ab (Meldung im Zahlungsdialog).
- **„Einzug gutgeschrieben“** und **Rücklastschrift**: `intern.lastschriftlauf_gutschreiben` und
  `intern.ruecklastschrift_erfassen` (ADR 0017) neu angelegt (`create or replace`) mit der Sammelbuchung bzw. der
  Ausgabe am Ende; Rechte und Prüfungen unverändert. Eine Rücklastschrift-Buchung wird nicht einzeln storniert (sie
  folgt der Rückgabe), die Sammelbuchung schon (z. B. falsches Datum: stornieren, richtig neu buchen).
- **Kategorie „Mitgliedsbeiträge“** hat die Richtung „beides“: Rücklastschriften buchen als Ausgabe dort und **mindern
  die Beitragseinnahmen** (netto wie das Storno einer Zahlung; Regel `seite`). Von Hand bucht der Kassenwart dort keine
  Ausgabe (keine Rückzahlung von Beiträgen, § 4 Abs. 5 – `intern.buchen` und Regel `kategoriePasst`). Die Prüfung
  `kategorie_pruefen` erlaubt dafür das Erweitern einer Richtung auf „beides“; Kategorien der App behalten sonst
  Bereich und Richtung immer.
- **Gegenpartei** ist der Name des Mitglieds (`intern.mitglied_name`, ohne Anschrift), auch bei der Rücklastschrift –
  nicht der Kontoinhaber des Mandats; der Text nennt das Beitragsjahr (`MM/JJJJ–MM/JJJJ`) und die Zahlart. Der
  Rückgabecode steht nicht in der Buchung (wohl aber, wie seit ADR 0017, im Storno-Grund der Zahlung).
- **`service_role`** hat keine Schreibrechte mehr auf `zahlungen` – sonst schrieben Edge Functions über den Trigger in
  die Kasse.
