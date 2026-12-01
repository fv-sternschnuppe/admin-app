# ADR 0015: Zahlungen auf Beiträge

- **Status:** Angenommen (2026-12-01)
- **Datum:** 2026-12-01
- **Bezug:** [ADR 0013](0013-beitraege.md) (Beiträge, Sollstellungen), [ADR 0006](0006-berechtigungen-aemter-rls.md),
  [ADR 0011](0011-aenderungsprotokoll.md), Mockup [B3](../mockups/b3-zahlungen.html) (freigegeben), Regeln
  `js/regeln/beitrag.js` (B1, F23–F26), Satzung § 4 Abs. 3 und 5, § 5 Abs. 3

## Kontext

Mit B2 stellt der Beitragslauf fest, was ein Mitglied je Beitragsjahr schuldet (`sollstellungen`). Ob und wann
bezahlt wurde, kennt die App noch nicht; damit fehlen „offen/bezahlt“, der Rückstand (Grundlage für Mahnung B4 und den
Hinweis auf Ausschlussreife, § 4 Abs. 3) und der Beitragsstand am Mitglied. B3 erfasst Zahlungen von Hand (Überweisung,
bar). Das ist eine neue Tabelle mit Personendaten und neuen Berechtigungen. Lastschriften (B5) und die Verknüpfung mit
Buchungen der Kasse (K1, Kontoauszug-Import K3b) folgen später und bauen auf dieser Tabelle auf.

Mit dem Mockup B3 ist entschieden: Zahlung immer gegen eine Sollstellung, Teilzahlungen erlaubt, höchstens der offene
Betrag, Arten Überweisung und bar, Storno statt Löschen – und **Vorstandsmitglieder dürfen auch ihre eigene Zahlung
eintragen**.

## Entscheidung

### Tabelle `zahlungen` (RLS, Policies je Amt, pgTAP, Trigger `protokoll` mit Mitglied)

| Spalte | Inhalt |
|---|---|
| `id` | `uuid`, Primärschlüssel |
| `sollstellung_id` | `uuid`, Pflicht, `references sollstellungen on delete restrict` |
| `mitglied_id` | `uuid`, `references mitglieder on delete restrict` (wie `sollstellungen`) – setzt der Trigger aus der Sollstellung (nicht über die API wählbar); für Verlauf am Mitglied und Auswertungen |
| `eingang_am` | `date`, Tag der Gutschrift bzw. Barzahlung (Europe/Berlin), nicht in der Zukunft |
| `betrag` | `integer` (Cent), > 0 |
| `art` | `text`: `ueberweisung` \| `bar` (B5 ergänzt `lastschrift`) |
| `erfasst_am`, `erfasst_von_mitglied` | Zeitpunkt; Mitglied der erfassenden Person (wie `angelegt_von_mitglied`, ADR 0013) – setzt der Trigger |
| `storniert_am`, `storniert_von_mitglied`, `storno_grund` | Storno (Grund 1–200 Zeichen, Pflicht mit Storno); setzt bzw. prüft der Trigger |

- Spaltenrechte: anlegen nur `sollstellung_id`, `eingang_am`, `betrag`, `art`; ändern nur `storniert_am`,
  `storno_grund`. Löschen über die API für niemanden; `truncate` und `trigger` für `authenticated`, `anon` und
  `service_role` entzogen (am Protokoll vorbei, Muster ADR 0011).

### Regeln in der Datenbank (Trigger, Satzung § 5 Abs. 3)

- **Nur gegen eine gültige Sollstellung** (nicht storniert); `mitglied_id` kommt aus ihr.
- **Höchstens der offene Betrag:** Summe der nicht stornierten Zahlungen einer Sollstellung ≤ ihr Betrag. Damit
  gleichzeitige Eingaben die Grenze nicht gemeinsam überschreiten, nimmt der Trigger eine Transaktionssperre je
  Sollstellung (`pg_advisory_xact_lock` über ihre ID) – nicht `select … for update`, denn das unterläge der
  Update-Policy der Sollstellungen, die der Kassenwart nicht hat. Dieselbe Sperre nimmt der Storno-Zweig von
  `intern.sollstellung_pruefen`. Eine erlassene Sollstellung (0 €) nimmt keine Zahlung an.
- **Eingang nicht in der Zukunft** (`eingang_am <= intern.heute()`).
- **Nicht änderbar**, nur **einmal stornierbar** mit Grund; danach zählt die Zahlung nicht mehr, bleibt aber sichtbar.
  Ein Storno ist keine Erstattung (§ 4 Abs. 5) – Rückzahlungen bietet die App nicht an.
- **Sollstellung:** Storno nur, wenn keine gültige Zahlung mehr besteht (erst die Zahlungen stornieren) – in
  `intern.sollstellung_pruefen` ergänzt (angekündigt in ADR 0013).
- **Eigene Zahlung erlaubt** (Entscheidung zum Mockup B3): anders als bei Beitrag, Nachlass und Sollstellungs-Storno
  gibt es hier keine Sperre „nie für das eigene Mitglied“. Begründung: Eine Zahlung ändert nicht, was geschuldet ist,
  sondern hält einen Geldeingang fest, der sich am Konto bzw. in der Barkasse prüfen lässt; wer erfasst hat, steht an
  jeder Zahlung und im Änderungsprotokoll, und die Kassenprüfung (K7) gleicht mit den Buchungen ab. Folgerichtig darf
  auch ein Administratorkonto ohne Mitglied erfassen. **Lücke, bewusst hingenommen:** `erfasst_von_mitglied` bleibt
  dann leer; das Protokoll hält das Konto fest, das Kassenwart und Schriftwart aber keiner Person zuordnen können. Die
  Oberfläche zeigt dann „Administrator“; der Administrator ist derzeit der Kassenwart (F10), mit einem zweiten
  Administrator (Backlog) wird die Zuordnung eindeutig über dessen verknüpftes Mitglied.

### Stand je Beitragsjahr (Regel in `js/regeln/beitrag.js`, mit Unit-Tests)

Neue reine Funktion `beitragsstand({ soll, bezahlt, einzugAm }, heute)` mit Satzungsverweis § 5 Abs. 3:

| Stand | Bedingung |
|---|---|
| `erlassen` | Soll 0 € |
| `bezahlt` | bezahlt ≥ Soll |
| `teilweise` | 0 < bezahlt < Soll |
| `offen` | nichts bezahlt, Einzug noch nicht erreicht (Stundung, F23) |
| `rueckstand` | nichts oder nicht alles bezahlt und Einzug erreicht (Stundung F23, F26) – mit Monaten aus `monateImRueckstand` |

„Teilweise“ und „Rückstand“ können zusammentreffen; die Oberfläche zeigt dann „teilweise bezahlt“ mit „offen seit
Einzug …“ (Mockup B3, S1). Die Datenbank speichert keinen Stand, sie liefert Sollstellungen und Zahlungen; die
Berechnung bleibt eine getestete Regel (wie der Beitragslauf in B2). B4 (Mahnung) nutzt dieselbe Funktion.

### Rechte (Konzept Kap. 4)

| Aktion | wer |
|---|---|
| lesen | Vorstand, Administrator (Mitglieder ohne Amt sehen eigene Zahlungen erst mit D4); Verlauf (`audit_log`) zu `zahlungen` ebenso – die Policy `audit_log_lesen` wird um `zahlungen` erweitert (sonst sähe nur der Administrator Zahlungen und Storno im Verlauf, Mockup S4) |
| erfassen | Kassenwart, Vorsitz, stellv. Vorsitz, Administrator – auch für das eigene Mitglied |
| stornieren | dieselben |
| löschen | niemand über die API (Administrator per SQL nur zur Korrektur, steht im Protokoll) |

### Datenzugriff und Umsetzung

- `js/daten/zahlungen.js`: Zahlungen und Sollstellungen laden, offene Beiträge mit Stand und Summen, Zahlung
  erfassen (Prüfung wie in der Datenbank: Betrag in Cent, höchstens offen, Datum), stornieren; Fehlermeldungen ohne
  interne Details.
- **B3a:** Migration, pgTAP je Rolle (Zugriff und Ablehnung; u. a. „Kassenwart erfasst“, „Schriftwart liest Zahlungen
  und deren Verlauf“, „höchstens offen auch bei zwei Zahlungen nacheinander“), Regel `beitragsstand`,
  `js/daten/zahlungen.js`.
- **B3b:** Oberfläche nach Mockup B3 (Reiter „Zahlungen“, Dialoge, Box am Mitglied), E2E-Tests.

## Begründung

- Zahlung als eigene Tabelle statt eines Status an der Sollstellung: Teilzahlungen, Storno mit Nachweis und später die
  Verknüpfung mit Buchungen (K1) und Lastschriften (B5) brauchen einzelne Zeilen.
- Grenze „höchstens offen“ in der Datenbank: Ein Mehrbetrag ist kein Beitrag (§ 5 Abs. 1: Höhe wählt das Mitglied
  vorab, nicht durch Überweisen); als Spende braucht er eine eigene Erfassung (Phase 5, Zuwendungsbestätigung).
- Stand als Regel statt als gespeicherte Spalte: kein Auseinanderlaufen bei Storno oder neuem Stichtag, getestet wie
  die übrigen Beitragsregeln.
- Eigene Zahlung erlaubt: Entscheidung des Vorstands; die Kontrolle liegt im Abgleich mit Konto und Kasse, nicht in
  der Eingabe.

## Konsequenzen

- K1 ergänzt `zahlungen.buchung_id` (Verknüpfung, eigene ADR); B5 ergänzt die Art `lastschrift` und Rücklastschriften.
- Eine Sollstellung mit Zahlungen lässt sich erst nach deren Storno stornieren – Fehleingaben bleiben nachvollziehbar.
- Bis K1 führt der Kassenwart das Kassenbuch außerhalb der App; doppelte Pflege ist für diese Zeit in Kauf genommen.

## Datenschutz & Sicherheit

- **Neue Personendaten:** Geldeingänge je Mitglied (Datum, Betrag, Art), wer erfasst bzw. storniert hat,
  Storno-Grund (höchstens 200 Zeichen; der Dialog weist darauf hin: keine Angaben zu persönlichen Umständen). Keine
  Bankverbindung (B5), kein Verwendungszweck-Freitext.
- **Rechtsgrundlage:** Art. 6 Abs. 1 lit. b DSGVO (Mitgliedschaft, Beitragspflicht), als Buchungsgrundlage zusätzlich
  lit. c.
- **Zugriff** nur Vorstand und Administrator, Ändern nach Amt in der Datenbank erzwungen; Spaltenrechte verhindern das
  Setzen von Mitglied, Erfasser und Zeitpunkten über die API.
- **Löschfrist:** wie Sollstellungen 10 Jahre als Buchungsgrundlage (§ 147 AO), nach der Anonymisierung des Mitglieds
  mit dem anonymisierten Datensatz (D2); der Storno-Grund ebenso (Nachweis für die Kassenprüfung).
- **Dokumente:** Konzept Kap. 4 (Ausnahme „auch die eigene Zahlung“) mit dieser ADR; im Umsetzungs-PR B3a
  Verarbeitungsverzeichnis (Tätigkeit „Beiträge“; Nr. 5 Änderungsprotokoll, Empfänger um `zahlungen` ergänzt),
  Datenschutzhinweise für Mitglieder und Konzept 3.3 (Löschfristen).
- **Prüfung:** `datenschutz-pruefer` und `satzung-pruefer` für B3a; pgTAP je Rolle (Vorsitz, Stellv., Kassenwart,
  Schriftwart, Mitglied ohne Amt, Konto ohne Mitglied, Administrator mit und ohne Mitglied, `anon`).
