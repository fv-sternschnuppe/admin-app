# ADR 0018: Kasse – Konten und Buchungen

- **Status:** Vorgeschlagen (2026-12-01)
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
| `hinweis` | `text`, ≤ 100 Zeichen, z. B. „verwahrt von Carla Kasse“ – keine weiteren Angaben zur Person |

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
| `mitglied_id` | `uuid`, nur bei Buchungen aus Zahlungen (`on delete restrict`, wie `zahlungen`) |
| `zahlung_id` | `uuid unique`, Buchung aus einer Zahlung (Überweisung, bar) |
| `lauf_id` | `uuid unique`, Sammelbuchung eines Lastschriftlaufs |
| `lastschrift_id` | `uuid unique`, Rückgabe einer Lastschrift |
| `umbuchung_id` | `uuid` – verbindet die beiden Hälften einer Umbuchung |
| `storno_von` | `uuid unique`, `references buchungen` – die Gegenbuchung zeigt auf die stornierte Buchung |
| `storno_grund` | `text`, 1–200 Zeichen, nur bei `storno` |
| `erfasst_am`, `erfasst_von_mitglied` | setzt der Trigger |

- **Unveränderlich:** kein `update` und kein `delete` über die API (auch nicht für den Kassenwart). Eine Buchung gilt
  als storniert, wenn eine Gegenbuchung auf sie zeigt; die Gegenbuchung hat den umgekehrten Betrag, dasselbe Konto,
  dieselbe Kategorie, das Datum des Stornos und einen Grund. Eine Gegenbuchung lässt sich nicht stornieren (richtig
  neu buchen). Eine Umbuchung wird als Ganzes storniert (beide Hälften).
- **Umbuchung** = zwei Buchungen mit gleicher `umbuchung_id` (Abgang und Zugang, Summe 0), ohne Kategorie; zählt in
  keinem Bereich und nicht als Einnahme oder Ausgabe.
- **Steuerlicher Bereich** nur über die Kategorie (keine eigene Spalte, keine Abweichung je Buchung).
- **Barkasse nie negativ:** Eine Buchung, nach der der Bestand der Barkasse am Buchungsdatum oder danach unter 0 läge,
  lehnt die Datenbank ab.

### Schreiben nur über Funktionen (Kassenwart)

Angemeldete Personen haben kein Schreibrecht auf `buchungen`. Funktionen in `intern` (`security definer`,
`search_path = ''`, prüfen zuerst `intern.hat_amt('kassenwart')`), aufgerufen über Wrapper in `public`
(`security invoker`):

- `buchen(datum, konto, betrag, kategorie, gegenpartei, text)` – Einnahme bzw. Ausgabe nach dem Vorzeichen,
- `umbuchen(von, nach, datum, betrag, text)`,
- `buchung_stornieren(buchung, grund)` – nicht für Buchungen aus Zahlungen, Läufen oder Rücklastschriften (die
  storniert die Zahlung bzw. Rücklastschrift, s. u.).

`konten` und `kategorien` ändert der Kassenwart direkt (Spaltenrechte, Policies, Trigger für die Regeln oben).
**Keine Vertretung:** Vorsitz, Stellvertretung und Administrator buchen nicht (Entscheidung zum Mockup).

### Buchungen aus Zahlungen und Lastschriftläufen (automatisch)

Triggerfunktionen in `intern` (`security definer`, ohne Amtsprüfung – sie laufen nur als Folge einer erlaubten
Zahlung bzw. eines Laufs, deren Rechte ADR 0015/0017 regeln):

| Anlass | Buchung |
|---|---|
| Zahlung Überweisung erfasst | Einnahme auf dem Girokonto, Datum = Eingang, Kategorie `mitgliedsbeitraege`, Gegenpartei = Name des Mitglieds, Text „Mitgliedsbeitrag <Beitragsjahr> · Überweisung“ |
| Zahlung bar erfasst | dasselbe auf der Barkasse |
| Zahlung storniert | Gegenbuchung (Art `storno`, Grund = Storno-Grund der Zahlung) |
| „Einzug gutgeschrieben“ | **eine** Einnahme auf dem Girokonto über die Summe des Laufs (Sammelbuchung, wie auf dem Kontoauszug), Gegenpartei „Beitragslauf <Monat>“, Text „Sammellastschrift · n Beiträge“; die einzelnen Zahlungen (Art `lastschrift`) buchen nicht einzeln |
| Rücklastschrift | Ausgabe auf dem Girokonto über den Betrag, Datum der Rückbuchung, Kategorie `mitgliedsbeitraege`, Gegenpartei = Mitglied, Text „Rücklastschrift <Grund>“ – die Sammelbuchung bleibt unverändert |

- Liegt das Datum vor dem Stichtag des Kontos, entsteht keine Buchung (Bestand vor dem Start steckt im
  Anfangsbestand); ein späteres Storno einer solchen Zahlung bucht ebenfalls nicht.
- Bankgebühren für Rücklastschriften bucht der Kassenwart selbst (Kategorie „Bankgebühren“).
- Bestehende Zahlungen werden nicht nachträglich gebucht; der Anfangsbestand zum Stichtag enthält sie.

### Lesen

`konten`, `kategorien`, `buchungen`: Vorstand (alle Ämter) und Administrator lesen (Schriftwart zugleich
Kassenprüfer, § 7 Abs. 1d; Prüfvermerke K7). Mitglieder ohne Amt und `anon`: nichts. Änderungsprotokoll der drei
Tabellen: wie Zahlungen (Vorstand, Administrator).

### Regeln (`js/regeln/kasse.js`, getestet, in der Datenbank wiederholt)

Geschäftsjahr einer Buchung (Kalenderjahr, § 1 Abs. 4), Buchungsnummer, Kontostand zu einem Tag (Anfangsbestand +
Buchungen bis einschließlich), Summen nach Bereich und Kategorie ohne Umbuchungen (Grundlage der Jahresrechnung K6),
Storno erlaubt (nicht schon storniert, keine Gegenbuchung, nicht aus Zahlung), Barkasse nicht negativ.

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
  Storno) stehen an einer Stelle und gelten auch für den SQL Editor nur dort, wo Trigger sie prüfen.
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
  Zahlungen der Bezug zum Mitglied. Keine IBAN, keine Anschrift, **keine Angaben über Kinder** im Text (Hinweis im
  Formular). Hinweis bei der Barkasse nur „verwahrt von <Name>“.
- **Rechtsgrundlage:** Art. 6 Abs. 1 lit. c DSGVO (Buchführung, § 147 AO), lit. b (Mitgliedschaft), lit. f
  (Gegenparteien, die nicht Mitglied sind).
- **Aufbewahrung:** Buchungen 10 Jahre (§ 147 AO); das Mitglied wird in dieser Zeit anonymisiert statt gelöscht (D2),
  der Name in der Buchung bleibt als Teil des Buchungssatzes. Danach Löschung (D2).
- **Rechte:** RLS auf allen drei Tabellen, lesen nur Vorstand und Administrator, schreiben nur der Kassenwart über
  Funktionen bzw. Policies; `anon` nichts. pgTAP je Rolle (Zugriff und Ablehnung), auch: Zahlung durch den Vorsitz
  bucht, der Vorsitz selbst bucht nicht; keine Änderung oder Löschung einer Buchung, auch nicht durch den Kassenwart.
- **Änderungsprotokoll** (Trigger `protokoll`) auf allen drei Tabellen; lesen wie die Tabellen.
- Verarbeitungsverzeichnis: neue Verarbeitung „Kasse und Buchführung“ (Daten, Empfänger, Frist) mit K1a.
