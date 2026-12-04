# ADR 0027: Projekte und Mittelverwendung – Budget, Ausgaben, Abrechnung

- **Status:** Angenommen (2026-12-03; Entscheidungen F57–F60 zum Mockup F2)
- **Datum:** 2026-12-03
- **Bezug:** [ADR 0026](0026-foerderwuensche.md) (Förderwünsche), [ADR 0021](0021-zweckbindung.md) (Zweckbindung),
  [ADR 0018](0018-kasse-buchungen.md) (Buchungen), [ADR 0019](0019-belege.md) (Belege), [ADR 0022](0022-jahresabschluss.md)
  (Sperre abgeschlossener Jahre), [ADR 0011](0011-aenderungsprotokoll.md), Mockup [F2](../mockups/f2-projekte.html),
  Konzept 2.5, Kap. 4, Satzung § 2 Abs. 2–4, § 3 Abs. 2, § 7 Abs. 5 und 7; § 58 Nr. 1 AO

## Kontext

Roadmap F2: „Projekt mit Budget, Ausgaben/Weiterleitung an den Träger zuordnen, Abrechnung, Übersicht für den
Jahresbericht“ – geprüft mit „Projekt abrechnen, Übersicht zeigt Verwendung“. ADR 0026 hat die Stände `umgesetzt` und
`abgerechnet` sowie die Verknüpfung mit Ausgaben und Zweckbindung an F2 übergeben. Das Mockup F2 ist freigegeben
(PR #94); entschieden (2026-12-03):

- **F57:** Ausgaben zuordnen und abrechnen darf nur der **Kassenwart**; „umgesetzt“ melden darf jedes Vorstandsmitglied.
- **F58:** Das Budget lässt sich nur mit einem **Beschluss zur Erhöhung** überschreiten, keine Toleranz.
- **F59:** Eine **Zweckbindung** ist optional, höchstens eine je Projekt; zugeordnete Ausgaben zählen automatisch als
  Verwendung.
- **F60:** Eine Abrechnung **nimmt ein anderes Vorstandsmitglied mit Grund zurück**, solange das Geschäftsjahr der
  Abrechnung nicht abgeschlossen ist.
- **F56** bleibt mit dem Steuerberater offen; bis dahin gilt die **Verwendungsbestätigung des Trägers** als Nachweis bei
  der Weiterleitung (Kategorie a).

## Entscheidung

### Projekt = beschlossener Förderwunsch

Kein zweites Objekt: Ein Wunsch im Stand `beschlossen` ist ein Projekt „in Umsetzung“, sein beschlossener Betrag plus
Erhöhungen ist das **Budget**. `foerderwuensche` bekommt (neue Migration, ADR 0026 bleibt gültig):

| Spalte | Inhalt |
|---|---|
| `stand` | zusätzlich `umgesetzt`, `abgerechnet` |
| `umgesetzt_am`, `umgesetzt_text`, `umgesetzt_von_mitglied` | Tag (≥ Beschluss, ≤ heute), kurze Angabe (0–200, z. B. „Leseecke eingerichtet“), Person aus dem Konto – ab `umgesetzt` Pflicht |
| `abgerechnet_am`, `bericht`, `abgerechnet_von_mitglied` | Tag (≥ umgesetzt, ≤ heute, Jahr nicht abgeschlossen), Kurzbericht (1–1000, keine Angaben über Kinder), Person – genau bei `abgerechnet` |
| `zweckbindung_id` | optional, `unique`, Verweis auf eine Zweckbindung „aus Beschluss“ (F59) |

Übergänge zusätzlich zu ADR 0026: `beschlossen` → `umgesetzt` (jedes Vorstandsmitglied, F57; Datum und Text lassen
sich im Stand `umgesetzt` korrigieren) → `abgerechnet` (nur Kassenwart) → zurück nach `umgesetzt` (F60). Die Angaben des
Wunsches bleiben ab dem Beschluss fest; die **Beschlussangaben** lassen sich nur noch korrigieren, solange der Wunsch
`beschlossen` ist und weder Ausgaben, Erhöhungen noch eine Zweckbindung hat.

### Tabelle `projekt_ausgaben` (RLS, pgTAP, Trigger `protokoll`)

Ausgaben (ganz oder teilweise) eines Projekts – gebaut wie `zweckbindung_verwendungen` (ADR 0021): `wunsch_id`,
`buchung_id`, `betrag` > 0, `verwendung_id` (die automatisch angelegte Zweckbindungs-Verwendung, sonst leer),
zugeordnet am/von, gelöst am/von mit Grund (1–200). Unveränderlich bis auf das Lösen.

Zuordnen (Prüfung in der Datenbank, auch im SQL Editor):

- nur in `beschlossen` und `umgesetzt` (nicht nach dem Abrechnen);
- nur eine nicht stornierte **Ausgabe im ideellen Bereich oder Zweckbetrieb** (§ 3 Abs. 2) mit Datum ab dem Beschluss,
  auch Auslagenersatz;
- höchstens der noch keinem Projekt zugeordnete Teil der Ausgabe;
- höchstens der **Rest des Budgets** (F58) – sonst abgelehnt mit dem Hinweis auf die Erhöhung;
- nicht im abgeschlossenen Geschäftsjahr der Ausgabe (wie ADR 0022); Lösen ebenso.

Hat das Projekt eine offene Zweckbindung, legt das Zuordnen zugleich eine Verwendung der Bindung an (Betrag höchstens
Rest der Bindung und der noch nicht gebundene Teil der Ausgabe) und das Lösen löst sie mit (F59).

Eine Ausgabe mit Projekt wird erst nach dem Lösen storniert (Trigger an `buchungen`, wie bei zweckgebundenen
Spenden) – so stimmen Projekt, Abrechnung und Übersicht immer mit der Kasse überein.

### Tabelle `projekt_erhoehungen` (RLS, pgTAP, Trigger `protokoll`)

Beschluss zur Erhöhung des Budgets (F58): `wunsch_id`, `betrag` > 0, `beschluss_am` (≥ erster Beschluss, ≤ heute),
`verfahren`, Stimmen, Stichentscheid, `fundstelle`, erfasst am/von. Geprüft wie der Beschluss am Wunsch (Sitzung:
einfache Mehrheit der gültigen Stimmen mit Stichentscheid, § 7 Abs. 5; Umlauf: Zustimmung aller, § 7 Abs. 7). Erfassen
darf **jedes Vorstandsmitglied** (wie Beschlüsse, F53), nur in `beschlossen` und `umgesetzt`. Löschen (Fehleingabe) nur
vor dem Abrechnen und nur, wenn das Budget danach noch die zugeordneten Ausgaben deckt.

### Zweckbindung aus dem Projekt (F59)

`projekt_binden` (Kassenwart) legt eine Zweckbindung „aus Beschluss“ mit Bezeichnung, Tag, Verfahren und Stimmen des
Beschlusses an – Betrag: Rest des Budgets – und verknüpft sie. Höchstens eine offene Bindung je Projekt; ist sie
aufgelöst, darf neu gebunden werden. Beim **Abrechnen** wird eine offene Bindung aufgelöst (`erfuellt`, mit Text bei
Rest) – der Rest ist wieder frei verfügbar.

### Abrechnen und Zurücknehmen

- **Abrechnen** (`projekt_abrechnen`, nur Kassenwart, F57) aus `umgesetzt` mit Prüfliste in der Datenbank: jede
  zugeordnete Ausgabe hat einen Beleg (nicht freigegeben zurückgezogen); bei Kategorie a (Weiterleitung) liegt an einer
  zugeordneten Ausgabe ein Beleg der Art **`verwendungsbestaetigung`** (neue Art in `belege`, F56). Kurzbericht Pflicht.
- **Zurücknehmen** (`projekt_abrechnung_zuruecknehmen`, F60): jedes Vorstandsmitglied außer der Person, die
  abgerechnet hat, mit Grund (1–200), solange das Jahr von `abgerechnet_am` nicht abgeschlossen ist → `umgesetzt`. Grund
  und Person stehen im Änderungsprotokoll (`ruecknahme_grund` an der Zeile bis zum nächsten Abrechnen). Eine beim
  Abrechnen aufgelöste Zweckbindung bleibt aufgelöst (ADR 0021); bei Bedarf neu binden.

### Mittelverwendung (Übersicht für den Jahresbericht)

`mittelverwendung(jahr)` (lesen Vorstand und Administrator, `security invoker`) rechnet je Jahr nach Tag der Ausgabe:
zugeordnete Beträge je Kategorie a/b/c, je Projekt (mit Stand und Bericht) und „ohne Projekt“ = Ausgaben des ideellen
Bereichs (netto nach Storno, wie die Jahresrechnung K6) abzüglich der ihm zugeordneten Beträge. Laufende Projekte zählen
mit dem bisher Ausgegebenen. Die Teilhabe (§ 2 Abs. 3) ergänzt F3.

### Rechnen und Regeln

`js/regeln/projekte.js` als reine Funktionen mit Unit-Tests und „Satzung: § …“: Budget, ausgegeben, Rest, Anteil,
Hindernis beim Zuordnen (Budget, Ausgabe, Bereich, Datum, Stand), mögliche Schritte (umgesetzt, abrechnen, zurücknehmen,
binden, Erhöhung), Prüfliste zum Abrechnen, Summen der Mittelverwendung. Die Datenbank wiederholt alle Prüfungen.

### Rechte

| Schritt | Wer |
|---|---|
| Lesen (Projekte, Ausgaben, Erhöhungen, Mittelverwendung) | Vorstand und Administrator |
| umgesetzt melden bzw. korrigieren, Erhöhung eintragen bzw. löschen | jedes Vorstandsmitglied (F53, F57) |
| Ausgabe zuordnen und lösen, Zweckbindung anlegen, abrechnen | nur Kassenwart (F57) |
| Abrechnung zurücknehmen | jedes Vorstandsmitglied außer der Person, die abgerechnet hat (F60) |

Funktionen `security definer` in `intern` mit `search_path = ''`, Wrapper `security invoker` nur für `authenticated`;
keine Schreib-Policies, kein `truncate`, `service_role` ohne Schreibrecht; Personen setzt die Datenbank aus dem Konto.

### Oberfläche (Mockup F2)

Reiter „Projekte“ (`#/foerderung/projekte`, Projekt unter `#/foerderung/wunsch/<id>`) und „Mittelverwendung“
(`#/foerderung/mittelverwendung[/druck]`) im Bereich Förderung; „für Projekt“ beim Buchen; Verwendungsbestätigung als
Beleg an der Buchung; mobil lesen.

### Umsetzung (geteilt, Roadmap)

- **F2a:** Migration (Stände, `projekt_ausgaben`, `projekt_erhoehungen`, Beleg-Art, Funktionen, Sperren, Sicht),
  pgTAP; `js/regeln/projekte.js`, `js/daten/projekte.js`.
- **F2b:** Oberfläche Projekte (Liste, ansehen, zuordnen, Erhöhung, umgesetzt, binden, abrechnen, zurücknehmen), E2E.
- **F2c:** Mittelverwendung mit Druckansicht A4, „für Projekt“ beim Buchen, Verwendungsbestätigung hochladen, E2E.

## Begründung

- **Wunsch und Projekt in einer Zeile:** Der Beschluss bezieht sich auf den Wunsch; ein eigenes Projektobjekt würde nur
  Felder doppeln. Verlauf und Löschfristen bleiben an einer Stelle.
- **Zuordnung wie bei Zweckbindungen:** bekanntes Muster für den Kassenwart (Teilbeträge, Lösen mit Grund) und für die
  Prüfung in der Datenbank.
- **Budget hart begrenzt:** Die Satzung legt die Verwendung in die Hand des Vorstands (§ 7); mehr Geld braucht einen
  neuen Beschluss (F58), sonst wäre der Beschluss nur eine Schätzung.
- **Storno erst nach dem Lösen:** verhindert Projekte, deren Ausgaben stillschweigend verschwinden.
- **Zurücknehmen durch eine zweite Person:** Vier-Augen-Prinzip für das Öffnen einer fertigen Abrechnung (F60).

## Konsequenzen

- ADR 0026: Stände, Korrektur des Beschlusses und Löschfrist (10 Jahre ab der Abrechnung) werden mit F2a nachgetragen.
- `audit_log_lesen` nimmt `projekt_ausgaben` und `projekt_erhoehungen` in die Vorstandsgruppe auf.
- `belege.art` erhält `verwendungsbestaetigung`; die Belegpflicht gilt dafür wie für Belege.
- Konzept 2.5 und das Verarbeitungsverzeichnis werden mit F2a ergänzt; F3 ergänzt die Teilhabe in der Mittelverwendung.

## Datenschutz & Sicherheit

- **Keine Daten über Kinder:** Kurzbericht und „umgesetzt“-Text sind Freitext über Vorhaben; die Oberfläche weist darauf
  hin. Personen in den neuen Tabellen sind nur Vorstandsmitglieder (wer zugeordnet, erfasst, abgerechnet hat).
- **Rechte in der Datenbank:** RLS, Funktionen mit Amtsprüfung, Übergänge, Budget, Prüfliste und Sperren per Trigger
  (auch im SQL Editor), pgTAP je Rolle (Zugriff und Ablehnung).
- **Löschfrist:** wie der Wunsch – 10 Jahre ab Ende des Kalenderjahres der Abrechnung (Nachweis der Mittelverwendung);
  Löschung mit D2.

## Nachtrag F2a (Umsetzung)

- Migration `projekte`: neue Spalten und Prüfbedingungen am Förderwunsch (Stand, umgesetzt, abgerechnet, Rücknahme,
  Zweckbindung), `intern.foerderwunsch_pruefen` ersetzt (Übergänge bis „abgerechnet“, Prüfliste, Rücknahme nicht durch
  die Person der Abrechnung, Jahressperre); Beleg-Art `verwendungsbestaetigung`; `projekt_ausgaben` und
  `projekt_erhoehungen` mit Prüf- und Unveränderlich-Triggern, Sicht `projekte_stand` (Budget, ausgegeben, Rest),
  Storno einer zugeordneten Ausgabe erst nach dem Lösen; Funktionen `projekt_zuordnen`, `_loesen`, `_umgesetzt`,
  `_erhoehen`, `_erhoehung_loeschen`, `_binden`, `_abrechnen`, `_abrechnung_zuruecknehmen`, `mittelverwendung(jahr)`.
- Eine Erhöhung ist unveränderlich; bei einem Tippfehler wird sie gelöscht (nur vor dem Abrechnen und nur, wenn das
  Budget danach die Ausgaben deckt) und neu eingetragen. Eine Erhöhung vergrößert eine schon angelegte Zweckbindung
  nicht – darüber hinaus Zugeordnetes zählt ohne Bindung.
- Mittelverwendung: `ideell` (Ausgaben des ideellen Bereichs netto) und `ideell_projekte` (davon Projekten
  zugeordnet); „ohne Projekt“ ist die Differenz. Zugeordnete Ausgaben des Zweckbetriebs zählen in den Kategorien mit.
- Eine Erhöhung darf auch eine schon gebuchte Ausgabe nachträglich decken: Zugeordnet wird erst nach dem Beschluss
  (die Datenbank lehnt vorher ab); maßgeblich ist das Budget beim Zuordnen.
- Geld binden: höchstens der Betrag des ersten Beschlusses minus ausgegeben, weil die Bindung dessen Tag und Stimmen
  übernimmt.
- Abrechnen ohne zugeordnete Ausgabe ist möglich (gesponsert, entfallen); der Kurzbericht erklärt es. Bei einer
  Weiterleitung genügt bis zur Klärung von F56 eine Verwendungsbestätigung an einer zugeordneten Ausgabe.
- JS: `js/regeln/projekte.js`, `js/daten/projekte.js`; `summeBeschlossen` zählt umgesetzte und abgerechnete Projekte mit.

## Nachtrag F2b (Oberfläche)

- Ein Förderwunsch ab dem Beschluss zeigt unter `#/foerderung/wunsch/<id>` die Projektansicht; Beschreibung und Verlauf
  des Wunsches stehen dort mit (statt des Links „Förderwunsch ansehen“ im Mockup). „Beschluss korrigieren“ bietet sie an,
  solange die Datenbank es zulässt (keine Ausgabe, keine Erhöhung, keine Zweckbindung).
- Als Projekt heißt der Stand „beschlossen“ „in Umsetzung“; in der Liste der Förderwünsche zählt der Filter
  „Beschlossen“ umgesetzte und abgerechnete Projekte mit.
- Die Verwendungsbestätigung des Trägers hochladen kommt mit F2c (Beleg-Art beim Nachreichen); bis dahin zeigt die
  Prüfliste sie als fehlend und das Abrechnen einer Weiterleitung bleibt gesperrt.

## Nachtrag F2c (Mittelverwendung)

- Mit [ADR 0028](0028-teilhabe-fonds.md) (F3a) hat die Mittelverwendung eine Zeile „Teilhabe“ (§ 2 Abs. 3); „ohne
  Projekt“ zieht sie ab.

- Die Druckansicht öffnet sich auf der Seite „Mittelverwendung“ (Knopf „Druckansicht“, zurück mit „Zurück“) statt unter
  einer eigenen Adresse `…/druck`; gedruckt wird das gewählte Jahr. Mobil ist die Mittelverwendung ein Reiter wie am
  Computer (statt der Summen unter der Projektliste wie im Mockup S8).
- Die Verwendungsbestätigung des Trägers ist eine Beleg-Art: beim Nachreichen an einer Ausgabe bzw. beim Buchen „für
  Projekt“ lässt sich eine Datei so kennzeichnen (statt „Eigenbeleg“). Die Prüfliste im Projekt verweist mit „Beleg
  nachreichen“ auf die Buchung der Weiterleitung.
- „für Projekt“ beim Buchen ordnet nach dem Buchen höchstens den Rest des Budgets zu; scheitert das, bleibt die Buchung
  und ein Hinweis bittet, im Projekt zuzuordnen. Mit „für Projekt“ entfällt „aus Zweckbindung“ – die Zweckbindung des
  Projekts verwendet die Datenbank zuerst.
