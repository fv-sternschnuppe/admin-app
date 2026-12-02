# ADR 0021: Zweckbindung – gebundene Mittel aus Spenden und Beschlüssen, Verbrauch durch Ausgaben

- **Status:** Angenommen (2026-12-02)
- **Datum:** 2026-12-02
- **Bezug:** [ADR 0018](0018-kasse-buchungen.md) (Buchungen, buchen nur Kassenwart), [ADR 0006](0006-berechtigungen-aemter-rls.md),
  [ADR 0011](0011-aenderungsprotokoll.md), Mockup [K5](../mockups/k5-zweckbindung.html) (Vorschlag), Konzept 2.3, 2.4, 2.5,
  3.3, Satzung § 2 Abs. 2–4, § 3 Abs. 2, § 7 Abs. 5 und 7; § 55 Abs. 1 Nr. 5, § 62 AO

## Kontext

Konzept 2.3: „Zweckgebundene Spenden und beschlossene Projekte binden Mittel; die App zeigt frei verfügbar vs. gebunden.“
Die Roadmap verlangt für K5 gebundene Mittel, die Anzeige frei/gebunden und den Verbrauch durch Ausgaben
(„Zweckgebundene Spende → gebunden sinkt bei passender Ausgabe“). Die Jahresrechnung (K6) weist gebundene Mittel aus.

- **Zweckbezogene Spenden:** § 2 Abs. 4 nimmt sie von der Hoheit des Trägers aus. Dass der Verein sie nur für den vom
  Spender genannten Zweck verwenden darf, folgt aus dem Zivil- und Spendenrecht (Zuwendung mit Zweckbestimmung); der Verein
  muss die Verwendung nachweisen können.
- **Vorstandsbeschlüsse** über eine Anschaffung oder ein Projekt binden Mittel, bevor sie ausgegeben werden – in der
  Sitzung mit einfacher Mehrheit (§ 7 Abs. 5) oder im Umlauf mit Zustimmung aller (§ 7 Abs. 7). Steuerlich ist das eine
  Projektrücklage (§ 62 Abs. 1 Nr. 1 AO), die die Frist der zeitnahen Mittelverwendung aussetzt.
- **Zeitnahe Mittelverwendung** (§ 55 Abs. 1 Nr. 5 AO): Zugeflossene Mittel sind spätestens in den zwei folgenden
  Kalenderjahren zu verwenden – außer bei jährlichen Einnahmen bis 45.000 € (Satz 4) und außer für zulässige Rücklagen.

Projekte mit Budget und Abrechnung kommen mit F1/F2; K5 schafft nur die Bindung und den Verbrauch (kein Vorgriff).

## Entscheidung

### Tabelle `zweckbindungen` (RLS, pgTAP, Trigger `protokoll`)

| Spalte | Inhalt |
|---|---|
| `id` | `uuid` |
| `bezeichnung` | `text` (1–80) – z. B. „Sommerfest 2027“; keine Angaben über Kinder, keine Namen oder Kontaktdaten von Spendern |
| `art` | `spende` \| `beschluss` |
| `betrag` | `bigint` > 0 (Cent) – gebundener Betrag |
| `seit` | `date` – bei `spende` das Datum der Einnahme (setzt die Datenbank), bei `beschluss` der Tag des Beschlusses |
| `buchung_id` | `uuid references buchungen on delete restrict` – nur bei `spende`: nicht stornierte Einnahme im ideellen Bereich (nicht Mitgliedsbeiträge; Nachtrag K5a), `betrag` ≤ noch nicht verwendeter Betrag der Einnahme |
| `verfahren`, `ja_stimmen`, `nein_stimmen`, `stichentscheid` | nur bei `beschluss`: `sitzung` (Mehrheit nach § 7 Abs. 5, wie `vorstandBeschlossen`) oder `umlauf` (§ 7 Abs. 7: alle zugestimmt, keine Nein-Stimme) |
| `angelegt_am`, `angelegt_von_mitglied` | setzt der Trigger |
| `aufgeloest_am`, `aufgeloest_von_mitglied`, `aufloesung_grund`, `aufloesung_text` | Auflösung (alle gesetzt oder alle leer): `erfuellt` (Zweck erreicht – mit Rest nur mit Erläuterung), `entfallen` (Zweck entfallen), `fehler` (falsch angelegt); `aufloesung_text` 1–200 Zeichen, bei `entfallen` und bei Rest Pflicht |
| `zustimmung_am`, `zustimmung_form`, `folge` | nur bei `entfallen` einer Spende: Zustimmung des Spenders (Datum, `schriftlich` \| `muendlich` \| `email`) und Folge `umgewidmet` (neue Bindung) \| `zurueckgezahlt` (Ausgabe) \| `frei` (Zustimmung zur freien Verwendung) |

- **Prüfbedingungen:** `spende` ⇔ `buchung_id` gesetzt und Beschlussfelder leer; `beschluss` ⇔ `verfahren` gesetzt und
  `buchung_id` leer. Eine Einnahme hat höchstens **eine offene** Bindung (Teil-Index); nach dem Auflösen (Fehler,
  Umwidmung) lässt sich neu binden, höchstens über den noch nicht verwendeten Betrag (Nachtrag K5a).
- **Unveränderlich** bis auf die Auflösung (Trigger, auch im SQL Editor, wie ADR 0018).
- **Storno der Einnahme** einer offenen Bindung lehnt die Datenbank ab („erst die Zweckbindung auflösen“) – sonst wären
  Mittel gebunden, die es nicht gibt.
- Der Spender ist die Gegenpartei der Einnahme (ADR 0018); `zweckbindungen` speichert keinen weiteren Namen.

### Tabelle `zweckbindung_verwendungen` (RLS, pgTAP, Trigger `protokoll`)

| Spalte | Inhalt |
|---|---|
| `id` | `uuid` |
| `zweckbindung_id` | `uuid references zweckbindungen on delete restrict` |
| `buchung_id` | `uuid references buchungen on delete restrict` – eine **Ausgabe** (nicht Umbuchung, nicht Gegenbuchung) im ideellen Bereich oder im Zweckbetrieb (§ 3 Abs. 2), Datum ≥ `seit` |
| `betrag` | `bigint` > 0 – Teil der Ausgabe aus der Bindung |
| `zugeordnet_am`, `zugeordnet_von_mitglied` | setzt der Trigger |
| `geloest_am`, `geloest_von_mitglied`, `loesung_grund` | Zuordnung gelöst (Grund 1–200 Zeichen) |

- Summe der (nicht gelösten) Verwendungen einer Ausgabe ≤ Betrag der Ausgabe; Summe einer Bindung ≤ `betrag`
  (Datenbank prüft beides mit Sperre auf der Bindung). Eine Ausgabe kann auf mehrere Bindungen verteilt werden.
- **Unveränderlich**; „Lösen“ setzt nur `geloest_*` (Funktion, Trigger erzwingt es, auch im SQL Editor) – kein `delete`.
  Lösen nur, solange die Bindung offen ist; ab K6 nicht in gesperrten Jahren.
- **Stornierte Ausgaben zählen nicht**; ein Storno gibt die Mittel automatisch frei.

### Rechnen

- **Rest** = `betrag` − Verwendungen (nicht gelöst, Ausgabe nicht storniert); offen, solange nicht aufgelöst.
- **Gebunden** = Summe der Reste offener Bindungen; **frei verfügbar** = Summe der Kontostände − gebunden; negativ →
  Warnung (Bindungen nicht gedeckt).
- **Verwenden bis** nur bei **Spenden**: 31.12. des zweiten Jahres nach `seit` (§ 55 Abs. 1 Nr. 5 AO), Hinweis im letzten
  Jahr – **ausgeblendet**, solange der Verein unter der Freigrenze liegt (Einstellung „zeitnahe Mittelverwendung beachten“
  in `verein_intern`, Standard aus, Konzept Kap. 9). Bei **Beschlüssen** statt einer Frist der Hinweis „Rücklage: Zweck
  und Zeitraum prüfen“ (§ 62 AO).
- Regeln als reine Funktionen in `js/regeln/zweckbindung.js` (Rest, gebunden, frei, Frist, Zuordnung zulässig,
  Beschluss gültig) mit Unit-Tests, in der Datenbank wiederholt.

### Rechte

- **Lesen:** Vorstand und Administrator (wie Buchungen).
- **Anlegen, zuordnen, lösen, auflösen:** nur der **Kassenwart** (wie Buchen, F29) – Funktionen
  `zweckbindung_anlegen`, `zweckbindung_zuordnen`, `zweckbindung_loesen`, `zweckbindung_aufloesen` (`security definer` in
  `intern` mit `search_path = ''` und Amtsprüfung, Wrapper `security invoker` nur für `authenticated`); keine
  Schreib-Policies, kein `truncate`, `service_role` ohne Schreibrecht. Personen (`*_von_mitglied`) setzt die Datenbank aus
  dem Konto; ohne eigenes Mitglied kein Schreiben.

### Oberfläche (Mockup K5)

Neuer Reiter „Zweckbindungen“ in der Kasse mit Kacheln „Kontostände“, „gebunden“, „frei verfügbar“; Liste mit Rest und
Frist bzw. Rücklage-Hinweis; Bindung anlegen (Spende: Einnahme wählen; Beschluss: Sitzung mit Stimmen oder Umlauf);
Bindung ansehen mit Verwendungen, „Ausgabe zuordnen“, „Lösen …“, „Auflösen …“; im Dialog „Buchung erfassen“ bei
Ausgaben „aus Zweckbindung“; Kachel „frei verfügbar“ auch auf „Buchungen“.

### Umsetzung (geteilt, Roadmap)

- **K5a:** Tabellen, Funktionen, Trigger, Policies, pgTAP; `js/regeln/zweckbindung.js`, `js/daten/zweckbindung.js`.
- **K5b:** Oberfläche nach Mockup K5, E2E.

## Begründung

- **Eigene Tabellen statt Kategorie:** Eine Kategorie beschreibt den steuerlichen Bereich (ADR 0018), nicht eine Zusage;
  Spenden können teilweise gebunden, Ausgaben teilweise aus einer Bindung bezahlt werden.
- **Bindung an die Einnahme:** Nachweis gegenüber Spender und Finanzamt ohne doppelte Namen; S1 baut darauf auf.
- **Rest statt Saldo-Buchung:** Gebundene Mittel sind Teil der Kontostände, kein Konto – keine Scheinbuchungen.
- **Lösen statt Löschen:** Nachvollziehbar wie Storno; die Kassenprüfung sieht, was wann umgehängt wurde.
- **Nur Kassenwart schreibt:** gleiche Verantwortung wie für Buchungen; der Vorstand sieht alles.
- **Frist nur als Hinweis und nur für Spenden:** Die steuerliche Würdigung (Freigrenze, Rücklagen) bleibt beim Vorstand
  und Steuerberater; die App macht sie sichtbar.

## Konsequenzen

- `audit_log_lesen` nimmt `zweckbindungen` und `zweckbindung_verwendungen` in die Vorstandsgruppe auf.
- `intern.buchung_stornieren` lehnt das Storno einer Einnahme mit offener Bindung ab.
- `verein_intern` bekommt die Einstellung „zeitnahe Mittelverwendung beachten“ (Kassenwart, Vorsitz, Stellvertretung).
- Konzept 2.3 (Wortlaut § 2 Abs. 4), 3.3 (Löschfrist) und Kap. 9 (Freigrenze, Umwidmung – zur Klärung mit dem
  Steuerberater) sowie Verarbeitungsverzeichnis 4c werden mit K5a ergänzt.
- Die Jahresrechnung (K6) zeigt die gebundenen Mittel zum 31.12.; Förderprojekte (F2) können auf eine Bindung aus
  Beschluss verweisen.

## Datenschutz & Sicherheit

- **Keine neuen Personendaten:** Der Spender steht nur als Gegenpartei der Einnahme (ADR 0018); Bezeichnung und Texte
  ohne Angaben über Kinder und ohne Namen oder Kontaktdaten von Spendern (Hinweis an den Feldern). Wer angelegt,
  zugeordnet, gelöst oder aufgelöst hat, steht als Mitglied wie bei Buchungen.
- **Rechte in der Datenbank:** RLS, Funktionen mit Amtsprüfung, Unveränderlichkeit per Trigger, pgTAP je Rolle (Zugriff
  und Ablehnung), Prüfbedingungen gegen leere Pflichtfelder.
- **Löschfrist:** 10 Jahre ab Ende des Kalenderjahres der Auflösung (bzw. der letzten Verwendung), wie die Buchungen;
  offene Bindungen nie. Der Beschluss selbst bleibt dauerhaft im Protokoll der Sitzung (Konzept 3.3, Phase 6) – die
  Bindung ist nur sein Abbild in der Kasse. Löschung mit D2.

## Nachtrag K5a (Umsetzung)

- Migration `zweckbindungen`: Tabellen wie oben, Sicht `zweckbindungen_stand` (verwendet, Rest; `security_invoker`),
  Hilfsfunktionen `intern.zweckbindung_verwendet` und `intern.ausgabe_zugeordnet`, Trigger `zweckbindungen_pruefen`,
  `verwendungen_pruefen` (Sperre auf Bindung und Ausgabe), `*_unveraenderlich` (Auflösen bzw. Lösen nur mit Kennzeichen
  in der Transaktion, auch im SQL Editor), `buchungen_zweckbindung` (kein Storno einer Spende mit offener Bindung);
  Funktionen `zweckbindung_anlegen`, `_zuordnen`, `_loesen`, `_aufloesen`; Einstellung
  `verein_intern.mittelverwendung_frist` (Standard aus, F37).
- **Spende** ist eine nicht stornierte Einnahme im **ideellen Bereich** (nicht Mitgliedsbeiträge) – nicht an den Namen
  der Kategorie „Spenden“ gebunden, weil Kategorien umbenannt werden können. Pro Einnahme höchstens **eine offene**
  Bindung; eine neue Bindung derselben Einnahme (z. B. nach Umwidmung) höchstens über den noch nicht verwendeten Betrag.
- JS: `js/regeln/zweckbindung.js` (verwendet, Rest, gebunden, frei, verwenden bis, Frist bald, Zuordnung zulässig,
  Beschluss gefasst, Erläuterung bzw. Zustimmung nötig), `js/daten/zweckbindung.js` (laden mit Stand und Einstellung,
  Anlegen prüfen, anlegen, zuordnen, lösen, auflösen, Einstellung speichern).

## Nachtrag K5b (Umsetzung)

- Oberfläche nach Mockup K5: `#/kasse/zweckbindungen` und `#/kasse/zweckbindung/<id>`; Anlegen, Zuordnen, Lösen,
  Auflösen nur für den Kassenwart sichtbar; die Einstellung „Frist anzeigen“ für Kassenwart, Vorsitz, Stellvertretung
  und Administrator (wie die übrigen Vereinsdaten in `verein_intern`).
- „Aus Zweckbindung“ beim Buchen ordnet nach dem Buchen den Betrag zu, höchstens den Rest (zwei Aufrufe; scheitert
  das Zuordnen, meldet die App es und die Zuordnung lässt sich in der Bindung nachholen).
- Die Kachel „frei verfügbar“ steht bei den Buchungen zusätzlich zu den Kontoständen und dem Ergebnis des Jahres
  (nur, wenn etwas gebunden ist); die Kacheln „Kontostände – gebunden – frei verfügbar“ auf „Zweckbindungen“.
