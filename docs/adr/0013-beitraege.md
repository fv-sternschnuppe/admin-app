# ADR 0013: Beiträge, Ermäßigungen und Sollstellungen

- **Status:** Angenommen (2026-12-01)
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
| `mindestbeitraege` | `betrag` (Cent, > 0), `gueltig_ab` (eindeutig), `beschluss_am`, `ja_stimmen`, `anwesende` (> 0, Ja ≤ anwesend) | nein |
| `beitraege` | `mitglied_id` (Primärschlüssel, `on delete cascade`), `betrag` (Cent), `einzugsmonat` (1–12), `erklaert_am` (optional: Erklärung des Mitglieds zur Höhe, § 5 Abs. 1) | ja |
| `nachlaesse` | `mitglied_id` (`on delete cascade`), `beitragsjahr_beginn`, eindeutig je Mitglied und Beitragsjahr; `art` (`ermaessigung` mit `betrag` > 0 \| `erlass` mit 0), `antrag_am`, `beschluss_am`, `ja_stimmen`, `nein_stimmen`, `taetigkeit` (≤ 100 Zeichen) | ja |
| `sollstellungen` | `mitglied_id` (`on delete restrict` – Buchungsgrundlage), `beitragsjahr_beginn`, eindeutig je Mitglied und Beitragsjahr; `faellig_am`, `einzug_am`, `betrag` (Cent), `angelegt_am`, `angelegt_von`; Storno: `storniert_am`, `storniert_von`, `storno_grund` | ja |

- **Geld in Cent** (`integer`, nicht negativ), Daten als `date` (Europe/Berlin).
- **Ohne Zeile in `beitraege`** gelten Mindestbeitrag und Beitrittsmonat; die App markiert das als „Beitrag nicht
  festgelegt“ (Mockup B2, S1).
- **Änderung von Beitrag oder Einzugsmonat** gilt für alle Beitragsjahre, für die noch keine Sollstellung angelegt
  ist; eine angelegte Sollstellung bleibt (Mockup B2, S4).

### Regeln in der Datenbank (wie `js/regeln/beitrag.js`, gleiche Testfälle)

- `beitraege.betrag` ≥ dem am Tag der Eingabe (`intern.heute()`, Europe/Berlin) geltenden Mindestbeitrag (§ 5 Abs. 1,
  Trigger) – ein späterer höherer Mindestbeitrag gilt ab dem jeweiligen Beitragsjahr über die Sollstellung.
- `mindestbeitraege`: Zweidrittelmehrheit der anwesenden Personen (`ja_stimmen * 3 >= anwesende * 2`, § 5 Abs. 2),
  `gueltig_ab` nicht vor dem Beschluss. Ändern und Löschen gesperrt, sobald eine Sollstellung ein Beitragsjahr ab
  `gueltig_ab` hat.
- `nachlaesse` (§ 4 Abs. 9): `beitragsjahr_beginn` ist der Erste des Beitrittsmonats bzw. zwölf Monate später usw.;
  Beschluss nicht vor dem Antrag; **Beschluss des Vorstands mit einfacher Mehrheit der gültigen Stimmen**
  (`ja_stimmen > nein_stimmen`, § 7 Abs. 5; die Oberfläche weist wie bei F17 darauf hin, nur ordnungsgemäß gefasste
  Beschlüsse einzutragen); **nie für das eigene Mitglied** der eintragenden Person (`intern.eigenes_mitglied()`).
  Ändern und Löschen gesperrt, sobald für dieses Beitragsjahr eine Sollstellung besteht.
- `sollstellungen`: Ein Trigger prüft beim Anlegen, dass die Mitgliedschaft bei Fälligkeit besteht (auch nach einer
  Kündigung bis zu deren Ende, F25), dass Beitragsjahr, Fälligkeit und Einzug zusammenpassen (F23) und dass der Betrag
  **genau** dem Sollbetrag entspricht – wie `sollbetrag()`: Erlass 0, Ermäßigung `min(ermäßigt, max(Beitrag,
  Mindestbeitrag))`, sonst `max(Beitrag, Mindestbeitrag)` mit dem Mindestbeitrag zu Beginn des Beitragsjahres (F24);
  ohne Zeile in `beitraege` Mindestbeitrag und Beitrittsmonat. Nicht änderbar; **kein Löschen, sondern Storno** mit
  Pflichtgrund (sichtbar für die Kassenprüfung), nur durch Vorsitz, stellv. Vorsitz oder Administrator und nie für das
  eigene Mitglied. Ab B3 kein Storno mehr, wenn Zahlungen bestehen.
- **Hilfsfunktionen** im Schema `intern` (`intern.beitragsjahr_beginn`, `intern.einzug_am`, `intern.mindestbeitrag_am`, `intern.sollbetrag`, `intern.vorstand_beschlossen`):
  `security invoker`, `set search_path = ''`, für `anon` gesperrt, mit Satzungsverweis.
- **Gleiche Fälle in JS und SQL:** Zu jedem Testfall von `beitrag.js` in `tests/unit/beitrag.test.js` gibt es einen
  pgTAP-Gegenfall für die SQL-Funktionen; `satzung-pruefer` prüft das bei Änderungen.
- **Beitragslauf:** Die Oberfläche berechnet die Vorschau mit `js/regeln/beitrag.js` und legt die Sollstellungen
  eines Monats in **einem** Aufruf an (eine Transaktion: ganz oder gar nicht); die Datenbank prüft jede Zeile und
  verhindert Dubletten. Fehlermeldungen ohne interne Details. Kein serverseitiger Lauf ohne Zutun (kein Cron).

### Rechte (Konzept Kap. 4, angepasst an Mockup B2)

| Tabelle | lesen | anlegen / ändern | löschen |
|---|---|---|---|
| `mindestbeitraege` | Vorstand, Administrator | Vorsitz, stellv. Vorsitz, Administrator | Administrator (Fehleingabe, nur solange unbenutzt) |
| `beitraege` | Vorstand, Administrator | Kassenwart, Vorsitz, stellv. Vorsitz, Administrator | – (mit dem Mitglied) |
| `nachlaesse` | Vorstand, Administrator | Kassenwart, Vorsitz, stellv. Vorsitz, Administrator – nie für das eigene Mitglied | dieselben, solange keine Sollstellung für dieses Beitragsjahr besteht |
| `sollstellungen` | Vorstand, Administrator | anlegen: Kassenwart, Vorsitz, stellv. Vorsitz, Administrator; Storno: Vorsitz, stellv. Vorsitz, Administrator – nie für das eigene Mitglied | niemand über die API |

- Mitglieder ohne Amt sehen ihre eigenen Beiträge erst mit D4 (eigene Daten).
- **Abweichung von Konzept Kap. 4** (dort angepasst): Vorsitz und Stellvertretung bearbeiten Beiträge zusätzlich zum
  Kassenwart (Vertretung, Mockup B2); Schriftwart und Kassenprüfer lesen.
- **Administrator = Kassenwart** (F10): Wo der Administrator mehr darf als der Kassenwart (Mindestbeitrag, Storno),
  verhindert „nie für das eigene Mitglied“ den Vorteil für sich selbst; jeder Eintrag steht im Änderungsprotokoll.
  Mit einem zweiten Administrator (Backlog) entfällt die Doppelrolle.

### Umsetzung

- **B2a:** Migration (Tabellen, Policies, Trigger, Hilfsfunktionen), pgTAP je Rolle, Datenzugriff
  `js/daten/beitraege.js` (ohne Oberfläche).
- **B2b:** Oberfläche nach Mockup B2 (Bereich „Beiträge“, Beitragslauf, Beitrag am Mitglied, Dialoge), E2E-Tests.

## Nachtrag 2026-12-01 (B2a umgesetzt, Befunde der Prüfungen)

- **Stichentscheid** (§ 7 Abs. 5 Satz 2): `nachlaesse.stichentscheid` – bei Stimmengleichheit entscheidet die Stimme des
  Vorsitzes bzw. der Stellvertretung; Regel `vorstandBeschlossen` in `js/regeln/vorstand.js` und
  `intern.vorstand_beschlossen` (gleiche Fälle); höchstens vier Stimmen (§ 7 Abs. 1).
- **Nie für sich selbst** gilt auch für den eigenen Beitrag und Einzugsmonat (ein verschobener Einzug ist eine
  Stundung, F23). Ein Administratorkonto **ohne verknüpftes Mitglied** trägt keine Nachlässe ein und storniert nicht
  (sonst griffe die Sperre nicht) – das Administratorkonto des Kassenwarts muss mit seinem Mitglied verknüpft sein.
- **Gesperrt nach der Sollstellung** auch für neue Einträge: kein Nachlass und kein Mindestbeitrag für schon
  festgestellte Beitragsjahre (sonst Storno und neue Sollstellung); Sollstellungen nur für begonnene Beitragsjahre.
- **Wer angelegt bzw. storniert hat**, steht als Mitglied (`angelegt_von_mitglied`, `storniert_von_mitglied`), nicht
  als Konto – die Zuordnung Konto ↔ Mitglied sehen nur Vorsitz, Stellv. und Administrator (ADR 0011, Nachtrag M2b).
- Beitrag anlegen ohne `upsert` (erst ändern, sonst anlegen); `mitglied_id` und Beitragsjahr eines Nachlasses sind
  nicht änderbar. Ein später zu niedrig gewordener Beitrag bleibt änderbar (Einzugsmonat); geprüft wird nur ein neuer
  Betrag.
- **F27:** Die MV darf den Mindestbeitrag auch unter 12,00 € senken (geprüft wird nur > 0 €); bei der
  Zweidrittelmehrheit zählen Gäste nicht zu den anwesenden Personen (Hinweis im Dialog, B2b).
- **Nachholen:** `nachzuholen()` findet begonnene Beitragsjahre mit vergangenem Einzug ohne Sollstellung (z. B. nach
  zurückverlegtem Einzugsmonat) – Hinweis im Beitragslauf (B2b).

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
- **Freitext `taetigkeit`:** höchstens 100 Zeichen, nur die Tätigkeit für den Verein (z. B. „Mitarbeit Sommerfest“);
  der Dialog und die Datenschutzhinweise sagen: keine Angaben zu Einkommen, Gesundheit oder sozialen Umständen.
- **Löschfristen** (Konzept 3.3, bei D2): Beitrag und Nachlässe wie die Stammdaten nach Austritt; die Angabe zur
  gemeinnützigen Arbeit ein Jahr nach Ende des Beitragsjahres leeren – samt den Einträgen im Änderungsprotokoll, die
  sie enthalten; Sollstellungen als Buchungsgrundlage 10 Jahre (§ 147 AO, § 63 Abs. 3 AO; Frist wird mit den
  Buchungen geprüft), nach der Anonymisierung des Mitglieds mit dem anonymisierten Datensatz.
- **Verarbeitungsverzeichnis** (Tätigkeit „Beiträge“), Datenschutzhinweise und Konzept 3.3 werden in B2a ergänzt.
- **Prüfung:** `datenschutz-pruefer` und `satzung-pruefer` für B2a; pgTAP je Rolle (Vorsitz, Stellv., Kassenwart,
  Schriftwart, Mitglied ohne Amt, Konto ohne Mitglied, `anon`) einschließlich Ablehnung für das eigene Mitglied.
