# ADR 0023: Kassenprüfung – Prüfvermerke, Rückfragen, Prüfpunkte und Abschluss der Prüfung

- **Status:** Angenommen (2026-12-02)
- **Datum:** 2026-12-02
- **Bezug:** [ADR 0022](0022-jahresabschluss.md) (Abschluss, Wiederöffnen), [ADR 0018](0018-kasse-buchungen.md),
  [ADR 0006](0006-berechtigungen-aemter-rls.md), [ADR 0011](0011-aenderungsprotokoll.md), Mockup
  [K7](../mockups/k7-kassenpruefung.html), Konzept 2.3, Kap. 10 F39–F44, Satzung § 7 Abs. 1 d, § 9 Abs. 1

## Kontext

Der Kassenprüfer ist zugleich Schriftwart und damit Vorstand (§ 7 Abs. 1 d, F41). Die Mitgliederversammlung nimmt seinen
Bericht entgegen und entlastet den Vorstand (§ 9 Abs. 1). Die Roadmap verlangt für K7 Prüfvermerke an Buchungen und einen
Prüfbericht für die Mitgliederversammlung. Entschieden mit dem Mockup K7: geprüft wird nur ein abgeschlossenes Jahr
(F40, F42), die Stichprobe wählt der Prüfer frei mit dem Filter „Ausgaben ab Betrag“ (F43), eine abgeschlossene Prüfung
lässt sich nicht wieder öffnen (F44) – und damit auch das Jahr nicht mehr (F39).

## Entscheidung

### Tabelle `kassenpruefungen` (eine je Geschäftsjahr; RLS, pgTAP, Trigger `protokoll`)

| Spalte | Inhalt |
|---|---|
| `jahr` | `smallint` Primärschlüssel – das geprüfte Geschäftsjahr |
| `begonnen_am`, `begonnen_von_mitglied` | setzt die Datenbank beim ersten Vermerk oder Prüfpunkt |
| `punkt_bestaende`, `punkt_belege`, `punkt_zweckbindungen`, `punkt_satzungszweck` | `timestamptz` – Prüfpunkt erledigt am (leer = offen); abhaken und zurücknehmen, solange die Prüfung offen ist |
| `abgeschlossen_am`, `abgeschlossen_von_mitglied` | Abschluss der Prüfung |
| `ergebnis` | `ordnungsgemaess` \| `mit_feststellungen` \| `nicht_ordnungsgemaess` |
| `feststellungen` | `text` (≤ 2000 Zeichen), Pflicht außer bei `ordnungsgemaess`; ohne Angaben über Kinder |
| `entlastung_empfohlen` | `boolean` – Empfehlung an die Mitgliederversammlung (§ 9 Abs. 1) |

Abschluss, Ergebnis und Empfehlung zusammen gesetzt oder alle leer. Nach dem Abschluss unveränderlich (Trigger).

### Tabelle `pruefvermerke` (nur anhängen; RLS, pgTAP, Trigger `protokoll`)

| Spalte | Inhalt |
|---|---|
| `id` | `uuid` |
| `buchung_id` | `uuid references buchungen on delete restrict` |
| `art` | `geprueft` \| `rueckfrage` (Kassenprüfer) \| `antwort` (Kassenwart) |
| `text` | `text` (1–500 Zeichen), Pflicht bei Rückfrage und Antwort, bei `geprueft` optional |
| `antwort_auf` | `uuid references pruefvermerke` – nur bei `antwort`: die zuletzt offene Rückfrage dieser Buchung |
| `erstellt_am`, `erstellt_von_mitglied` | setzt die Datenbank |

- **Stand einer Buchung** = letzter Vermerk: `geprueft`, `rueckfrage` (offen) oder `antwort` (beantwortet – der Prüfer
  setzt danach „geprüft“ oder fragt erneut). Verlauf statt Ändern: kein `update`, kein `delete`.
- Vermerke nur für Buchungen eines **abgeschlossenen** Jahres, solange dessen Prüfung **offen** ist (F42, F44).
- Der Prüfer vermerkt keine Buchung, die er selbst erfasst hat (Vier-Augen-Prinzip in der Datenbank).

### Funktionen und Regeln

- `pruefvermerk_setzen(buchung, art, text)` – nur Kassenprüfer (Amt Schriftwart); legt die Prüfung des Jahres an, falls
  nötig.
- `rueckfrage_beantworten(rueckfrage, text)` – nur Kassenwart; nur die letzte, noch offene Rückfrage einer Buchung.
- `pruefpunkt_setzen(jahr, punkt, erledigt)` – nur Kassenprüfer.
- `pruefung_abschliessen(jahr, ergebnis, feststellungen, entlastung_empfohlen)` – nur Kassenprüfer; das Jahr ist
  abgeschlossen, **keine Rückfrage offen**; offene Prüfpunkte sind nur ein Hinweis (Oberfläche).
- **Wiederöffnen** (ADR 0022): `jahr_oeffnen_beantragen` und `jahr_oeffnen_freigeben` lehnen ab, sobald die Prüfung des
  Jahres abgeschlossen ist (F39, F44). Wird ein Jahr vor dem Prüfungsabschluss wieder geöffnet, bleiben die Vermerke
  stehen; neue sind erst nach dem erneuten Abschluss möglich.
- Alle Funktionen `security definer` in `intern` mit `search_path = ''` und Amtsprüfung, Wrapper `security invoker` nur
  für `authenticated`; keine Schreib-Policies, `service_role` ohne Schreibrecht, kein `truncate`.
- Regeln als reine Funktionen in `js/regeln/kassenpruefung.js` (Stand je Buchung, offene Rückfragen, geprüft und
  Abdeckung der Stichprobe, Vermerk möglich, Prüfung abschließbar) mit Unit-Tests, in der Datenbank wiederholt.

### Rechte

- **Lesen** (`kassenpruefungen`, `pruefvermerke`): Vorstand und Administrator – der Kassenwart sieht Rückfragen, der
  Vorstand den Stand vor der Mitgliederversammlung.
- **Schreiben** nur über die Funktionen: Kassenprüfer (Vermerke, Prüfpunkte, Abschluss), Kassenwart (Antworten).

### Prüfbericht

Druckansicht in der App (wie Jahresrechnung, ADR 0022): Umfang (geprüfte Buchungen, Ausgaben ab Betrag, Prüfpunkte),
Bestände aus dem gespeicherten Stand der Jahresrechnung, Feststellungen aus Rückfragen und Antworten sowie dem Text des
Prüfers, Ergebnis, Empfehlung zur Entlastung, Unterschriftszeile. Kein eigener Speicher – der Bericht entsteht aus den
unveränderlichen Daten.

### Umsetzung (geteilt, Roadmap)

- **K7a:** Tabellen, Funktionen, Trigger, Policies, pgTAP, Sperre des Wiederöffnens; `js/regeln/kassenpruefung.js`,
  `js/daten/kassenpruefung.js`.
- **K7b:** Oberfläche nach Mockup K7, Prüfbericht, E2E.

## Begründung

- **Anhängen statt Ändern:** Vermerke und Antworten sind Teil der Nachweise für die Entlastung; der Verlauf bleibt
  vollständig.
- **Nur abgeschlossene Jahre:** Geprüft wird ein fester Stand (F40); keine Vermerke zu Buchungen, die sich noch ändern.
- **Prüfung je Jahr als eigene Zeile:** Prüfpunkte, Ergebnis und Empfehlung gehören zum Jahr, nicht zu einer Buchung;
  der Abschluss sperrt das Wiederöffnen.
- **Keine Zufallsauswahl:** Die Auswahl ist Sache des Prüfers (F43); die App zeigt die Abdeckung.

## Konsequenzen

- `audit_log_lesen` nimmt `kassenpruefungen` und `pruefvermerke` in die Vorstandsgruppe auf.
- `intern.jahr_oeffnen_beantragen` und `intern.jahr_oeffnen_freigeben` werden neu definiert (Sperre nach der Prüfung).
- Verarbeitungsverzeichnis (Kasse) und Konzept 3.3 (Löschfrist) werden mit K7a ergänzt.

## Datenschutz & Sicherheit

- **Personendaten:** wer vermerkt, gefragt, geantwortet, abgeschlossen hat (Mitglied); Freitexte (Rückfragen, Antworten,
  Feststellungen) mit Hinweis „ohne Angaben über Kinder“ und ohne unnötige Namen – die Gegenpartei steht schon an der
  Buchung.
- **Rechte in der Datenbank:** RLS, Amtsprüfung, Vier-Augen-Prinzip (keine Vermerke zu eigenen Buchungen), pgTAP je Rolle
  (Zugriff und Ablehnung), Unveränderlichkeit per Trigger.
- **Löschfrist:** 10 Jahre ab Ende des Kalenderjahres des Prüfungsabschlusses, wie die Buchungen; Personen werden mit
  dem Mitglied geleert (D2).

## Nachtrag K7a (Umsetzung)

- Migration `kassenpruefung`: Tabellen `kassenpruefungen` (Primärschlüssel `jahr`) und `pruefvermerke` (fortlaufende
  `nr` für die Reihenfolge je Buchung); Hilfsfunktionen `intern.pruefung_abgeschlossen`, `intern.letzter_vermerk`,
  `intern.offene_rueckfragen` (nur für Trigger und Funktionen); Trigger `kassenpruefungen_pruefen` (nur abgeschlossenes
  Jahr, auch direkt eingetragen), `pruefvermerke_pruefen` (abgeschlossenes Jahr, Prüfung offen, nicht eigene Buchung,
  Antwort nur auf die offene Rückfrage; Sperre je Buchung), `*_unveraenderlich`; Funktionen `pruefvermerk_setzen`,
  `rueckfrage_beantworten`, `pruefpunkt_setzen`, `pruefung_abschliessen`; `intern.jahr_oeffnen_beantragen` und
  `_freigeben` neu (abgelehnt nach dem Prüfungsabschluss).
- Die Prüfung entsteht beim ersten Vermerk oder Prüfpunkt (bzw. beim Abschluss) – kein eigenes „Prüfung beginnen“.
- **Vier-Augen-Prinzip** weiter gefasst: Der Prüfer vermerkt keine Buchung, die er erfasst hat, die sein Mitglied betrifft
  (eigener Beitrag, eigene Spende) oder mit der seine eigene bzw. von ihm eingereichte Auslage erstattet wurde (§ 7 Abs. 8).
- **Sperren gegen gleichzeitige Abläufe:** Vermerk, Abschluss der Prüfung und Wiederöffnen sperren in gleicher Reihenfolge
  erst den Abschluss des Jahres, dann die Prüfung – so lässt sich ein Jahr nicht in dem Moment öffnen, in dem die Prüfung
  abschließt, und kein Vermerk rutscht nach dem Abschluss hinein.
- **Offener Antrag auf Wiederöffnen** verhindert den Abschluss der Prüfung („erst klären“). Nach einem Wiederöffnen bleiben
  abgehakte Prüfpunkte stehen; der Prüfer nimmt sie bei Bedarf zurück.
- **Feststellungen** dürfen Zeilenumbrüche enthalten (Bericht), sonst keine Steuerzeichen.
- **D2:** Die Personenspalten sind leer erlaubt (der Trigger setzt sie beim Anlegen); Leeren mit dem Mitglied und Löschen
  brauchen eine eigene Funktion mit Ausnahme in den `*_unveraenderlich`-Triggern (wie bei Buchungen und
  Jahresabschlüssen). Prüfvermerke werden mit ihrer Buchung gelöscht, nicht nach eigener Frist.
- JS: `js/regeln/kassenpruefung.js`, `js/daten/kassenpruefung.js`.

## Nachtrag K7b (Umsetzung)

- Oberfläche nach Mockup K7 unter `#/kasse/pruefung` (Reiter „Kassenprüfung“): Jahr wählen (nur abgeschlossene,
  Standard das letzte), Stand der Prüfung, Kacheln, Prüfpunkte zum Abhaken (Kassenprüfer), Stichprobe „Ausgaben ab“ mit
  Abdeckung und Filter, Tabelle mit Prüfstand und „Geprüft“ bzw. „Antworten …“.
- An der Buchung: Verlauf der Vermerke; der Kassenprüfer setzt „geprüft“ oder eine Rückfrage (Hinweis, wenn die Buchung
  ihn selbst betrifft oder das Jahr noch offen ist); der Kassenwart antwortet.
- Bei den Buchungen eines abgeschlossenen Jahres sieht der Kassenwart „Kassenprüfung …: n Rückfragen offen“.
- Prüfung abschließen mit Prüfliste (offene Rückfrage und offener Antrag auf Wiederöffnen sperren), Ergebnis,
  Feststellungen und Empfehlung zur Entlastung des Vorstands (Auslegung Konzept Kap. 9 Nr. 1).
- Prüfbericht als Druckansicht aus den Daten; vor dem Abschluss als „Entwurf“ gekennzeichnet. Rolle `darfPruefen`
  (Schriftwart) in `js/daten/rolle.js`.
