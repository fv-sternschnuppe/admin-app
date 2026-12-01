# ADR 0013: Beiträge, Ermäßigungen und Sollstellungen

- **Status:** Vorgeschlagen
- **Datum:** 2026-12-01
- **Bezug:** [ADR 0006](0006-berechtigungen-aemter-rls.md), [ADR 0007](0007-satzungsregeln-als-code.md),
  [ADR 0009](0009-mitglieder-aemter-konten.md), [ADR 0011](0011-aenderungsprotokoll.md), Mockup
  [B2](../mockups/b2-beitraege.html) (freigegeben), Regeln `js/regeln/beitrag.js` (B1, F23–F26), Satzung § 4 Abs. 8–9,
  § 5

## Kontext

Mit B2 kommen die ersten Beitragsdaten in die Datenbank: Mindestbeitrag (Beschluss der Mitgliederversammlung), Beitrag
und Einzugsmonat je Mitglied, Ermäßigung bzw. Erlass (§ 4 Abs. 9) und der monatliche Beitragslauf, der die Sollbeträge
festlegt. Das sind neue Tabellen mit Personendaten (Höhe des Beitrags, Ermäßigung mit Angabe zur gemeinnützigen
Arbeit) und neue Berechtigungen. Zahlungen (B3), Mahnung (B4) und Lastschrift mit Bankverbindung (B5) folgen später
und bekommen eigene Tabellen.

## Entscheidung

### Tabellen (alle mit RLS, Policies je Amt, pgTAP und Trigger `protokoll`)

| Tabelle | Inhalt | Personendaten |
|---|---|---|
| `mindestbeitraege` | `betrag` (Cent, > 0), `gueltig_ab` (eindeutig), `beschluss_am`, `ja_stimmen`, `anwesende` | nein |
| `beitraege` | je Mitglied höchstens eine Zeile: `betrag` (Cent), `einzugsmonat` (1–12) | ja |
| `nachlaesse` | je Mitglied und Beitragsjahr höchstens eine: `art` (`ermaessigung` \| `erlass`), `betrag` (Cent, bei Erlass 0), `antrag_am`, `beschluss_am`, `taetigkeit` (≤ 200 Zeichen) | ja |
| `sollstellungen` | je Mitglied und Beitragsjahr höchstens eine: `beitragsjahr_beginn`, `faellig_am`, `einzug_am`, `betrag` (Cent), `angelegt_am` | ja |

- **Geld in Cent** (`integer`, nicht negativ), Daten als `date` (Europe/Berlin).
- **Ohne Zeile in `beitraege`** gelten Mindestbeitrag und Beitrittsmonat; die App markiert das als „Beitrag nicht
  festgelegt“ (Mockup B2, S1).
- **Änderung von Beitrag oder Einzugsmonat** gilt für alle Beitragsjahre, für die noch keine Sollstellung angelegt
  ist; eine angelegte Sollstellung bleibt (Mockup B2, S4).

### Regeln in der Datenbank (wie `js/regeln/beitrag.js`, gleiche Testfälle)

- `beitraege.betrag` ≥ dem zum Zeitpunkt der Eingabe geltenden Mindestbeitrag (§ 5 Abs. 1, Trigger) – ein späterer
  höherer Mindestbeitrag gilt ab dem jeweiligen Beitragsjahr über die Sollstellung.
- `mindestbeitraege`: Zweidrittelmehrheit der anwesenden Personen (`ja_stimmen * 3 >= anwesende * 2`, § 5 Abs. 2),
  `gueltig_ab` nicht vor dem Beschluss.
- `nachlaesse`: `beitragsjahr_beginn` ist der Erste des Beitrittsmonats bzw. ein Vielfaches von zwölf Monaten danach;
  Erlass = 0; Beschluss nicht vor dem Antrag (§ 4 Abs. 9).
- `sollstellungen`: Ein Trigger prüft beim Anlegen, dass die Mitgliedschaft bei Fälligkeit besteht (auch nach einer
  Kündigung bis zu deren Ende, F25), dass Beitragsjahr, Fälligkeit und Einzug zusammenpassen (F23) und dass der Betrag
  dem Sollbetrag entspricht: Nachlass für dieses Beitragsjahr, sonst höchstens der gewählte Beitrag, mindestens der
  Mindestbeitrag zu Beginn des Beitragsjahres (F24). Hilfsfunktionen dafür im Schema `intern` (`intern.beitragsjahr`,
  `intern.mindestbeitrag_am`, `intern.sollbetrag`) mit Satzungsverweis und denselben Fällen wie die Unit-Tests.
- **Beitragslauf:** Die Oberfläche berechnet die Vorschau mit `js/regeln/beitrag.js` und legt die Sollstellungen
  eines Monats in einem Aufruf an; die Datenbank prüft jede Zeile (siehe oben) und verhindert Dubletten
  (eindeutig je Mitglied und Beitragsjahr). Kein serverseitiger Lauf ohne Zutun (kein Cron).

### Rechte (Konzept Kap. 4, angepasst an Mockup B2)

| Tabelle | lesen | anlegen / ändern | löschen |
|---|---|---|---|
| `mindestbeitraege` | Vorstand, Administrator | Vorsitz, stellv. Vorsitz, Administrator | Administrator (Fehleingabe) |
| `beitraege` | Vorstand, Administrator | Kassenwart, Vorsitz, stellv. Vorsitz, Administrator | – (mit dem Mitglied) |
| `nachlaesse` | Vorstand, Administrator | Kassenwart, Vorsitz, stellv. Vorsitz, Administrator | dieselben, solange keine Sollstellung für dieses Beitragsjahr besteht |
| `sollstellungen` | Vorstand, Administrator | anlegen: Kassenwart, Vorsitz, stellv. Vorsitz, Administrator; nicht ändern | Kassenwart, Administrator (bis B3: solange keine Zahlung) |

- Mitglieder ohne Amt sehen ihre eigenen Beiträge erst mit D4 (eigene Daten).
- Konzept Kap. 4: Vorsitz und Stellvertretung bearbeiten Beiträge zusätzlich zum Kassenwart (Vertretung, Mockup B2);
  Schriftwart und Kassenprüfer lesen.

### Umsetzung

- **B2a:** Migration (Tabellen, Policies, Trigger, Hilfsfunktionen), pgTAP je Rolle, Datenzugriff
  `js/daten/beitraege.js` (ohne Oberfläche).
- **B2b:** Oberfläche nach Mockup B2 (Bereich „Beiträge“, Beitragslauf, Beitrag am Mitglied, Dialoge), E2E-Tests.

## Begründung

- Getrennte Tabellen statt Spalten an `mitglieder`: eigene Rechte (Kassenwart statt Mitgliederpflege), eigene
  Löschfristen, und `mitglieder` bleibt schlank.
- Sollstellungen als feste Zeilen: Der Betrag eines Beitragsjahres darf sich nach dem Beitragslauf nicht mehr durch
  spätere Änderungen verschieben (Nachweis für Kassenprüfung, Grundlage für Zahlungen und Lastschrift).
- Prüfung in der Datenbank zusätzlich zur Oberfläche: Satzungsregeln dürfen nicht nur in der App gelten (AGENTS.md);
  dieselben Testfälle in JS und SQL halten beide gleich (wie M4a).
- Kein automatischer Lauf: Der Kassenwart entscheidet, wann ein Monat angelegt wird; kein weiterer Dienst.

## Konsequenzen

- Die Regeln aus B1 stehen zusätzlich als SQL-Funktionen; Änderungen an `js/regeln/beitrag.js` brauchen die passende
  Migration (gleiche Testfälle).
- Mindestbeitrag gilt ab Beginn des Beitragsjahres; liegt ein gewählter Beitrag darunter, wird der Mindestbeitrag
  angesetzt und die App weist darauf hin.
- Bis B3 gibt es keinen Zahlungsstand; „offen“/„bezahlt“ kommt mit den Zahlungen.

## Datenschutz & Sicherheit

- **Neue Personendaten:** Höhe des Beitrags, Einzugsmonat, Ermäßigung bzw. Erlass mit Antrag, Beschluss und kurzer
  Angabe zur gemeinnützigen Arbeit (keine Angaben zu Einkommen, Gesundheit oder sozialen Umständen – Hinweis im
  Dialog, Länge begrenzt), Sollbeträge. Rechtsgrundlage Art. 6 Abs. 1 lit. b DSGVO (Mitgliedschaft), für
  Sollstellungen als Buchungsgrundlage zusätzlich lit. c.
- **Zugriff** nur Vorstand und Administrator (Konzept Kap. 4); Ändern nach Amt wie oben, in der Datenbank erzwungen.
- **Löschfristen** (Konzept 3.3, bei D2): Beitrag und Nachlässe wie die Stammdaten nach Austritt; die Angabe zur
  gemeinnützigen Arbeit nach Ende des Beitragsjahres plus ein Jahr leeren; Sollstellungen als Teil der
  Buchhaltung bis zum Ende der steuerlichen Aufbewahrungsfrist (§ 147 AO).
- **Verarbeitungsverzeichnis** (Tätigkeit „Beiträge“), Datenschutzhinweise und Konzept 3.3 werden in B2a ergänzt.
- **Prüfung:** `datenschutz-pruefer` und `satzung-pruefer` für B2a.
