# ADR 0016: Mahnungen und Bankverbindung des Vereins

- **Status:** Angenommen (2026-12-01)
- **Datum:** 2026-12-01
- **Bezug:** [ADR 0013](0013-beitraege.md) (Sollstellungen), [ADR 0015](0015-zahlungen.md) (Zahlungen),
  [ADR 0006](0006-berechtigungen-aemter-rls.md), [ADR 0011](0011-aenderungsprotokoll.md), Mockup
  [B4](../mockups/b4-mahnung.html) (freigegeben), Regeln `js/regeln/beitrag.js` (B1, F23, F25, F26), Satzung § 4 Abs. 3–4,
  9, § 5 Abs. 3

## Kontext

Nach § 4 Abs. 3 kann der Vorstand ein Mitglied ausschließen, das „trotz Mahnung mit dem Beitrag länger als ein halbes
Jahr im Rückstand ist“. Den Rückstand kennt die App seit B3 (Regel `beitragsstand`), die Regel `ausschlussreif` (B1,
F26) braucht aber das Datum der Mahnung. B4 hält Mahnungen fest, erzeugt Brief bzw. E-Mail-Text und zeigt den Hinweis
„Ausschluss möglich“. Das ist eine neue Tabelle mit Personendaten (Zahlungsverzug).

Für das Mahnschreiben braucht es außerdem die Bankverbindung des Vereins. Die Tabelle `verein` ist bewusst ohne
Anmeldung lesbar (Impressum, ADR 0002/G7) und enthält „nur öffentliche Angaben“. B5 plant ohnehin eine Tabelle für
nicht öffentliche Vereinsdaten (Bankverbindung, Gläubiger-ID); sie wird hier vorgezogen – zunächst nur mit der
Bankverbindung (Entscheidung zum Mockup B4).

## Entscheidung

### Tabelle `mahnungen` (RLS, Policies je Amt, pgTAP, Trigger `protokoll` mit Mitglied)

Eine Zeile je gemahntem **Beitragsjahr** (Sollstellung); ein Schreiben über mehrere Beitragsjahre erzeugt mehrere
Zeilen mit derselben `schreiben_id`.

| Spalte | Inhalt |
|---|---|
| `id` | `uuid`, Primärschlüssel |
| `schreiben_id` | `uuid`, Pflicht – gleiche ID für alle Beitragsjahre eines Schreibens |
| `sollstellung_id` | `uuid`, Pflicht, `references sollstellungen on delete restrict` |
| `mitglied_id` | `uuid`, `references mitglieder on delete restrict` – setzt der Trigger aus der Sollstellung |
| `gemahnt_am` | `date` – Datum des Briefs bzw. der E-Mail |
| `form` | `text`: `brief` \| `email` |
| `frist_bis` | `date` – Zahlungsfrist im Schreiben |
| `offen` | `integer` (Cent) – offener Betrag bei der Mahnung; setzt der Trigger aus Sollstellung und Zahlungen |
| `erfasst_am`, `erfasst_von_mitglied` | wie bei Zahlungen (ADR 0015) – setzt der Trigger |
| `storniert_am`, `storniert_von_mitglied`, `storno_grund` | Storno einer Fehleingabe (Grund 1–200 Zeichen) |

**Ein Schreiben bleibt stimmig:** Der Trigger prüft, dass alle Zeilen einer `schreiben_id` dasselbe Mitglied,
dasselbe Datum, dieselbe Form und dieselbe Frist haben (sonst ließen sich über die API Schreiben mischen).

Spaltenrechte: anlegen nur `schreiben_id`, `sollstellung_id`, `gemahnt_am`, `form`, `frist_bis`; ändern nur
`storniert_am`, `storno_grund`; löschen niemand über die API; `truncate`/`trigger` entzogen.

### Regeln (Trigger; dieselben Regeln als reine Funktionen in `js/regeln/beitrag.js` mit Unit-Tests)

- **Nur gegen eine gültige Sollstellung mit offenem Betrag** (Summe der gültigen Zahlungen kleiner als das Soll);
  dieselbe Transaktionssperre je Sollstellung wie bei Zahlungen (ADR 0015), damit `offen` stimmt.
- **Frühestens vier Wochen nach dem Einzug** (`gemahnt_am >= einzug_am + 28 Tage`, Entscheidung zum Mockup B4) – damit
  liegt jede Mahnung auch nach der Fälligkeit, wie `ausschlussreif` es verlangt (F26). Neue Regel `mahnbarAb(einzugAm)`.
- **Nicht in der Zukunft** (`gemahnt_am <= intern.heute()`); **Frist nach der Mahnung** (`frist_bis > gemahnt_am`).
- **Nicht änderbar**, nur einmal stornierbar mit Grund (z. B. „falsches Datum“); eine stornierte Mahnung zählt nicht.
- **Erneutes Mahnen** ist eine weitere Zeile; für den Hinweis zählt die **früheste gültige** Mahnung (sie lässt die
  Frist am frühesten wirken; die Frist selbst läuft ab Fälligkeit bzw. Einzug, F26).
- **Hinweis „Ausschluss möglich“** (nur Anzeige, keine Speicherung): die bestehende Regel `ausschlussreif({ faellig:
  einzugAm, bezahltAm, gemahntAm }, tag)` je Beitragsjahr (im Konzept Kap. 5.3 bisher als
  `ausschlussMoeglichWegenRueckstand` geführt – dort angeglichen); neue Hilfsregel `ausschlussMoeglichAb(einzugAm,
  gemahntAm)` = Tag nach sechs Monaten ab Einzug, frühestens der Tag der Mahnung (gemahnt nach der Fälligkeit und bis
  zum Stichtag, Konzept Kap. 9 Nr. 21); liegt dieser Tag nach dem Ende der Mitgliedschaft, keiner. Nicht mehr nach dem Ende der Mitgliedschaft (dann ist kein Ausschluss
  möglich; der Beitrag bleibt geschuldet, F25). Ausschließen bleibt ein Beschluss des Vorstands mit Zweidrittelmehrheit
  (§ 4 Abs. 4, M4) – die App schließt nie selbst aus.
- **Keine Mahngebühren**; eine Mahnung ändert weder Soll noch Zahlungen.
- Eine Sollstellung mit gültiger Mahnung lässt sich weiter stornieren, wenn keine Zahlungen bestehen (Fehler im
  Beitragslauf) – die Mahnung bleibt als Verlauf sichtbar, zählt aber nicht mehr, weil ihre Sollstellung ungültig ist.

### Tabelle `verein_intern` (vorgezogen aus B5)

| Spalte | Inhalt |
|---|---|
| `id` | `smallint`, Primärschlüssel, genau eine Zeile (`id = 1`, `check (id = 1)`), wie `verein`; die Migration legt sie leer an |
| `iban` | `text`, optional; geprüft mit Länge, Ländercode und Prüfziffer (Modulo 97) in `intern.iban_gueltig` |
| `kontoinhaber` | `text`, optional (Standard im Schreiben: Name aus `verein`) |
| `kreditinstitut` | `text`, optional |

- **Lesen:** Vorstand und Administrator (kein `anon`, keine Mitglieder ohne Amt). **Ändern:** Kassenwart, Vorsitz,
  stellv. Vorsitz, Administrator; **anlegen und löschen** über die API niemand; `truncate`/`trigger` entzogen; Trigger
  `protokoll`, den Verlauf liest der Vorstand (`audit_log_lesen` um `verein_intern` erweitert). B5 ergänzt die
  Gläubiger-ID.
- **Pflege bis B5:** Der Administrator trägt die IBAN im SQL Editor ein (Anleitung in `docs/dev/SUPABASE.md`); eine
  Eingabemaske kommt mit B5 (dort mit Mockup). **Abweichung vom Mockup B4, Entscheidung 9** („aus den Vereinsdaten
  (Einstellungen)“): Die Daten liegen dort, nur die Maske folgt später – im Mockup-README vermerkt. Fehlt die IBAN, zeigt das Schreiben eine leere Zeile zum Ausfüllen und
  die App einen Hinweis.
- Die IBAN des **Vereins** ist keine Personendatum; Bankdaten von Mitgliedern kommen erst mit B5 (eigene ADR).

### Rechte

| Aktion | wer |
|---|---|
| Mahnungen lesen, Verlauf (`audit_log_lesen` erweitert) | Vorstand, Administrator |
| Mahnung eintragen, stornieren | Kassenwart, Vorsitz, stellv. Vorsitz, Administrator – die eigene Mahnung nur der **Kassenwart**; ein Administratorkonto ohne Mitglied storniert nicht |
| `verein_intern` lesen | Vorstand, Administrator |
| `verein_intern` ändern | Kassenwart, Vorsitz, stellv. Vorsitz, Administrator |

### Mahnschreiben und E-Mail

- Brief (DIN A4, wie die Aufnahmebestätigung, `js/ui/brief.jsx`) und E-Mail-Text entstehen im Browser aus Texten in
  `js/texte.js`; gespeichert wird nur die Mahnung selbst, nicht der Text (wie bei Aufnahme- und
  Kündigungsbestätigung).
- **Kein Versand aus der App:** Hauptweg ist „Text kopieren“; zusätzlich öffnet ein `mailto:`-Link das eigene
  E-Mail-Programm (lange Texte können dessen Längengrenze überschreiten – dann Text kopieren). Keine Schnittstelle,
  kein neuer Dienst (Entscheidung „vorerst keine E-Mail aus der App“); Konzept Kap. 2.7 angeglichen.

### Umsetzung

- **B4a:** Migration (`mahnungen`, `verein_intern`, `intern.iban_gueltig`, Policies, Trigger), pgTAP je Rolle
  (Zugriff und Ablehnung; „Erfassende sehen alle Sollstellungen und Zahlungen“, weil der Trigger `offen` mit ihren
  Rechten liest; ein Schreiben mischt keine Mitglieder; `anon` und Mitglied ohne Amt lesen `verein_intern` nicht;
  `verein` hat keine IBAN; `rls_ueberall`/`standardrechte` erweitert), Regeln `mahnbarAb`, `ausschlussMoeglichAb` (mit
  `ausschlussreif`), `js/daten/mahnungen.js`.
- **B4b:** Oberfläche nach Mockup B4 (Reiter „Mahnungen“, Mahnung erstellen, Brief, E-Mail-Text, Eintragen, Hinweis am
  Mitglied), E2E-Tests.

## Begründung

- Eine Zeile je Beitragsjahr: `ausschlussreif` gilt je Beitrag; ein Schreiben über mehrere Jahre bleibt über
  `schreiben_id` zusammen sichtbar.
- Gespeicherter `offen`-Betrag: Nachweis, worüber gemahnt wurde, auch wenn später Teilzahlungen eingehen.
- Mindestabstand von vier Wochen in der Datenbank: Er sichert die Bedingung „gemahnt nach Fälligkeit“ aus F26 und
  verhindert Mahnungen, bevor Überweisungen eingehen konnten.
- `verein_intern` statt Spalte an `verein`: `verein` ist öffentlich lesbar; die Trennung war für B5 ohnehin geplant.

## Konsequenzen

- B5 ergänzt `verein_intern` (Gläubiger-ID) und baut die Eingabemaske; die Lastschrift bringt Rücklastschriften als
  Anlass für Mahnungen.
- Der Hinweis „Ausschluss möglich“ erscheint in der Mahnliste und am Mitglied; Startseite und M4b bleiben unverändert.

## Datenschutz & Sicherheit

- **Neue Personendaten:** Mahnungen (Datum, Form, Frist, offener Betrag, wer erfasst/storniert hat, Storno-Grund ohne
  persönliche Umstände). Rechtsgrundlage Art. 6 Abs. 1 lit. b DSGVO (Beitragspflicht aus der Mitgliedschaft) und
  lit. f (Nachweis der Mahnung für § 4 Abs. 3).
- **Zugriff** nur Vorstand und Administrator; Ändern nach Amt in der Datenbank erzwungen; Spaltenrechte verhindern das
  Setzen von Mitglied, Betrag, Erfasser und Zeitpunkten.
- **Löschfrist:** Eine Mahnung dient der Durchsetzung des Beitrags und als Nachweis für einen möglichen Ausschluss.
  Gelöscht wird sie **ein Jahr nach Ende des Jahres, in dem der gemahnte Beitrag beglichen oder seine Sollstellung
  storniert wurde**; spätestens mit der Anonymisierung des Mitglieds (D2). **Nach einem Ausschluss** bleibt sie so
  lange wie die „Angaben zum Ende“ (Konzept 3.3, Nachweis des Ausschlussgrundes). Bis D2 von Hand (Anleitung in
  `docs/dev/SUPABASE.md`).
- **E-Mail-Text:** entsteht im Browser; versendet wird über das eigene Postfach der Person (Vereinspostfach) und deren
  E-Mail-Anbieter – im Verarbeitungsverzeichnis vermerkt. Der `mailto:`-Link übergibt Adresse und Text nur an das
  E-Mail-Programm auf dem Gerät; die App protokolliert nichts davon.
- **Mahnschreiben** enthalten den Hinweis auf Ermäßigung auf Antrag (§ 4 Abs. 9), aber keine Angaben zu Gründen des
  Rückstands.
- **`verein_intern`:** keine Personendaten; nicht für `anon`; IBAN geprüft (Prüfziffer).
- **Dokumente:** mit dieser ADR Konzept Kap. 2.7 (kein Versand aus der App), 4 (Rechte) und 5.3 (Regelname),
  Roadmap B4/B5 (`verein_intern` vorgezogen) und Mockup-README (Abweichung); im Umsetzungs-PR B4a
  Verarbeitungsverzeichnis (Tätigkeit „Beiträge“: Daten, Versand über das eigene Postfach, Löschfrist, Tabellen; Nr. 5
  Änderungsprotokoll), Datenschutzhinweise für Mitglieder (Mahnungen), Konzept Kap. 3.3 (Löschfrist), AGENTS.md,
  CHANGELOG, Text `rueckstandText` (Mahnung folgt nicht mehr mit B4).
- **Prüfung:** `datenschutz-pruefer` und `satzung-pruefer` für B4a; pgTAP je Rolle (Vorsitz, Stellv., Kassenwart,
  Schriftwart, Mitglied ohne Amt, Konto ohne Mitglied, Administrator mit und ohne Mitglied, `anon`).

## Nachtrag 2026-12-01 (B4a umgesetzt, Datenschutzprüfung)

- **Eigene Mahnung:** Die Datenschutzprüfung wies darauf hin, dass das Storno der eigenen Mahnung einen Vorteil für
  sich selbst bringt (der Hinweis „Ausschluss möglich“ ließe sich verhindern). *Entscheidung des Vorstands:* Der
  **Kassenwart** darf seine eigene Mahnung eintragen und stornieren; für Vorsitz, stellv. Vorsitz und Administrator
  bleibt sie gesperrt, ein Administratorkonto ohne verknüpftes Mitglied storniert nicht. Jedes Storno steht mit Grund
  und Person im Änderungsprotokoll.
- Ein Schreiben lässt sich auch als Ganzes stornieren; die Zeilen werden in fester Reihenfolge eingefügt (keine
  gegenseitige Blockade paralleler Schreiben).
- `verein_intern` pflegt bis B5 nur der Administrator im SQL Editor (der Dienst `service_role` darf die IBAN-Prüfung
  nicht ausführen).

