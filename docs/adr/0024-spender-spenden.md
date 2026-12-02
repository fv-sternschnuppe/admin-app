# ADR 0024: Spender und Spenden – Geldspenden aus Buchungen, Sachspenden mit Wertermittlung

- **Status:** Angenommen (2026-12-02; Entscheidungen F45–F48 zum Mockup S1)
- **Datum:** 2026-12-02
- **Bezug:** [ADR 0018](0018-kasse-buchungen.md) (Buchungen, Gegenpartei), [ADR 0019](0019-belege.md),
  [ADR 0021](0021-zweckbindung.md), [ADR 0006](0006-berechtigungen-aemter-rls.md), [ADR 0011](0011-aenderungsprotokoll.md),
  Mockup [S1](../mockups/s1-spenden.html), Konzept 2.4, 3.3, Kap. 4, Satzung § 2 Abs. 4, § 3 Abs. 2

## Kontext

Konzept 2.4: „Spende = Einnahme-Buchung mit Spender (Mitglied oder externe Person/Firma), Art (Geld/Sach), ggf.
Zweckbindung.“ Die Roadmap verlangt für S1 Spender, die Spende aus einer Buchung und Sachspenden mit Wertermittlung;
S2 baut darauf die Zuwendungsbestätigungen (Einzel- und Sammelbestätigung, Doppel) auf.

Heute steht der Spender nur als Freitext in der Gegenpartei der Buchung (ADR 0018). Für eine Zuwendungsbestätigung
braucht der Verein Name und Anschrift des Spenders und alle Zuwendungen eines Jahres je Spender – auch Sachspenden, die
nicht über die Kasse laufen. Spender sind oft Mitglieder, häufig aber Eltern, Großeltern, Firmen aus dem Ort.

## Entscheidung

### Tabelle `spender` (RLS, pgTAP, Trigger `protokoll`)

| Spalte | Inhalt |
|---|---|
| `id` | `uuid` |
| `mitglied_id` | `uuid references mitglieder` – Spender ist ein Mitglied: Name und Anschrift kommen aus `mitglieder`, keine Kopie |
| `art` | `natuerlich` \| `juristisch` – nur bei externen Spendern |
| `vorname`, `nachname`, `organisation` | wie bei Mitgliedern (juristisch: Organisation) |
| `strasse`, `plz`, `ort` | Anschrift – Pflicht für eine Zuwendungsbestätigung (S2), sonst freiwillig |
| `hinweis` | `text` (≤ 200) – z. B. „möchte keine Bestätigung“; keine Angaben über Kinder |
| `angelegt_am`, `angelegt_von_mitglied` | setzt die Datenbank |

- Entweder `mitglied_id` **oder** die eigenen Namensfelder (Prüfbedingung); je Mitglied höchstens ein Spender.
- Keine E-Mail, kein Telefon, keine IBAN (Datensparsamkeit; Kontakt läuft über die Bank bzw. die Gegenpartei).
- Änderbar (Anschrift zieht um); Löschen nur, solange keine Spende darauf verweist.

### Tabelle `spenden` (RLS, pgTAP, Trigger `protokoll`)

| Spalte | Inhalt |
|---|---|
| `id` | `uuid` |
| `art` | `geld` \| `sach` |
| `spender_id` | `uuid references spender` – leer bei **anonymer** Spende (z. B. Spendendose; keine Bestätigung möglich) |
| `buchung_id` | `uuid references buchungen` – nur bei Geldspenden: nicht stornierte Einnahme im ideellen Bereich (nicht Mitgliedsbeiträge) |
| `betrag` | `bigint` > 0 (Cent) – bei Geld Teil oder ganzer Betrag der Einnahme (Summe je Buchung ≤ Betrag); bei Sach der ermittelte Wert |
| `datum` | `date` – bei Geld das Buchungsdatum (setzt die Datenbank), bei Sach der Tag der Übergabe |
| `gegenstand` | nur Sach: Bezeichnung, Alter, Zustand (≤ 200) – ohne Angaben über Kinder |
| `wertermittlung` | nur Sach: `rechnung` (Kaufbeleg, neu) \| `marktpreis` (vergleichbare Angebote) \| `gutachten` |
| `herkunft` | nur Sach: `privat` \| `betrieb` (aus einem Betriebsvermögen: Entnahmewert, Angabe in der Bestätigung) |
| `nachweis` | nur Sach: Beschreibung der Wertermittlung (≤ 300), ggf. Datei im Bucket `belege` (Entscheidung offen) |
| `verzicht_bestaetigung` | `boolean` – Spender wünscht keine Bestätigung |
| `erfasst_am`, `erfasst_von_mitglied` | setzt die Datenbank |

- **Geldspenden** entstehen aus einer gebuchten Einnahme (Kasse bleibt die Quelle des Geldes); eine Einnahme kann auf
  mehrere Spender verteilt werden (z. B. Sammelüberweisung einer Kollekte mit Liste). Storno der Einnahme ist erst
  möglich, wenn ihre Spenden gelöst sind (wie bei Zweckbindungen, ADR 0021).
- **Sachspenden** laufen nicht über die Kasse (kein Geldfluss); sie werden nur dokumentiert (Entscheidung offen).
- **Ändern:** Spender, Betrag und Angaben nur, solange keine Zuwendungsbestätigung darauf verweist (ab S2); danach nur
  Storno der Spende mit Grund (Spalten `storniert_am`, `storniert_von_mitglied`, `storno_grund`).
- **Gesperrtes Jahr** (ADR 0022): keine neuen oder geänderten Spenden mit Datum in einem abgeschlossenen Jahr.
- **Mitgliedsbeiträge** sind keine Spenden (eigene Kategorie, ADR 0018); ihre Bestätigung kommt mit S2.

### Rechte

- **Lesen:** Vorstand und Administrator (Konzept Kap. 4: „Spenden … lesen“).
- **Schreiben** (Spender anlegen, ändern; Spende erfassen, ändern, stornieren): Entscheidung zum Mockup offen –
  Vorschlag nur der **Kassenwart** (wie Buchen, F29, und Zweckbindungen, F35). Funktionen `security definer` in `intern`
  mit `search_path = ''` und Amtsprüfung, Wrapper `security invoker`; keine Schreib-Policies, `service_role` ohne
  Schreibrecht.

### Regeln

`js/regeln/spenden.js` (Spende zulässig aus einer Einnahme, offener Teil einer Einnahme, Summen je Spender und Jahr,
Anschrift vollständig für eine Bestätigung) mit Unit-Tests, in der Datenbank wiederholt.

### Oberfläche (Mockup S1)

Bereich „Spenden“ (bisher Platzhalter): Liste je Jahr mit Summe, Geld/Sach, Spender, offene Spendeneingänge aus der
Kasse („Spender zuordnen“); Spende erfassen (aus Einnahme oder Sachspende); Spender ansehen mit Spenden je Jahr; externen
Spender anlegen oder Mitglied wählen; am Mitglied „Spenden“; an der Buchung „Spende von …“.

### Umsetzung (geteilt, Roadmap)

- **S1a:** Tabellen, Funktionen, Trigger, Policies, pgTAP; `js/regeln/spenden.js`, `js/daten/spenden.js`.
- **S1b:** Oberfläche nach Mockup S1, E2E.

## Begründung

- **Spender als eigene Tabelle:** Name und Anschrift einmal gepflegt, für Sammelbestätigungen nötig; Mitglieder werden
  verknüpft statt kopiert.
- **Spende neben der Buchung:** Eine Buchung bleibt unveränderlich (ADR 0018); die Zuordnung zum Spender ist eine eigene,
  nachvollziehbare Angabe – auch für Sachspenden ohne Buchung.
- **Anonyme Spenden:** Spendendose und Kollekte haben keinen Spender; sie zählen in der Kasse, aber nicht für
  Bestätigungen.
- **Nur Kassenwart schreibt (Vorschlag):** gleiche Verantwortung wie für Buchungen; der Vorstand sieht alles.

## Konsequenzen

- `audit_log_lesen` nimmt `spender` und `spenden` in die Vorstandsgruppe auf.
- `intern.buchung_stornieren` lehnt das Storno einer Einnahme mit zugeordneten Spenden ab.
- Datenschutzerklärung (`js/texte.js`) und Verarbeitungsverzeichnis bekommen einen Abschnitt „Spenden“
  (Informationspflicht gegenüber Spendern, die keine Mitglieder sind, Art. 13/14 DSGVO).
- S2 (Zuwendungsbestätigungen) verweist auf Spenden; ab dann sind bestätigte Spenden fest.

## Datenschutz & Sicherheit

- **Neue Personendaten:** Name und Anschrift externer Spender (Art. 6 Abs. 1 lit. c DSGVO – steuerliche Nachweis- und
  Aufbewahrungspflichten, auch für Bestätigungen, § 50 EStDV); bei Mitgliedern nur die Verknüpfung. Keine E-Mail, kein
  Telefon, keine Bankdaten, keine Angaben über Kinder.
- **Rechte in der Datenbank:** RLS, Funktionen mit Amtsprüfung, pgTAP je Rolle (Zugriff und Ablehnung).
- **Löschfrist:** Spenden wie die Buchungen 10 Jahre ab Ende des Kalenderjahres; externe Spender 10 Jahre nach der
  letzten Spende (bzw. der letzten Bestätigung, S2), dann Löschung; Spender ohne Spende nach 1 Jahr. Bei Mitgliedern
  folgt die Anonymisierung dem Mitglied (D2), die Verknüpfung bleibt bis zum Ende der Frist der Spende.

## Nachtrag S1a (Umsetzung)

- Entschieden (Konzept F45–F48): nur der Kassenwart schreibt; Sachspenden nur dokumentiert; Nachweis als Beschreibung,
  optional Datei unter `spenden/<Jahr>/<uuid>` im Bucket `belege` (hochladen nur Kassenwart, löschen nur solange keine
  Spende darauf verweist); anonyme Geldspenden erlaubt (Sachspenden immer mit Spender).
- Migration `spenden`: Tabellen `spender` (Mitglied je höchstens einmal; Prüfbedingungen für Person/Organisation und
  Anschrift ganz oder gar nicht; Mitglied und Art fest) und `spenden` (Prüfbedingungen je Art); Hilfsfunktionen
  `intern.einnahme_gespendet` (nur intern), `intern.spende_nachweis` (Lösch-Policy); Trigger `spender_pruefen`,
  `spenden_pruefen` (Einnahme im ideellen Bereich, nicht Beiträge, nicht storniert, höchstens offener Betrag, Datum der
  Buchung; Sachspende nicht in der Zukunft, Datei vorhanden; nicht im abgeschlossenen Jahr), `spenden_unveraenderlich`
  (nur Storno mit Kennzeichen, nicht im abgeschlossenen Jahr), `buchungen_spenden` (kein Storno einer Einnahme mit
  Spenden); Funktionen `spender_anlegen`, `spender_aendern` (beim Mitglied nur der Hinweis), `spender_loeschen` (nur ohne
  Spenden), `spende_erfassen`, `spende_stornieren`.
- **Ändern einer Spende** gibt es nicht: falsche Spenden werden storniert und neu erfasst (Verlauf bleibt); ab S2 verhindern
  ausgestellte Bestätigungen das Storno.
- **Abgeschlossenes Jahr:** Spenden eines Jahres sollten vor dem Jahresabschluss zugeordnet sein; danach sind sie fest.
- **Storno einer Spende** korrigiert nur die Zuordnung, es ist keine Rückzahlung (§ 4 Abs. 5); eine Rückzahlung bei
  entfallenem Zweck bleibt Konzept Kap. 9 Nr. 26.
- **Satzungsbezug:** Spenden sind neben Beiträgen eine eigene Art der Mittelbeschaffung (§ 2 Abs. 2 a), ein Betrag über
  dem Mindestbeitrag bleibt Beitrag (§ 5 Abs. 1); „ideeller Bereich“ ist steuerlich (AO).
- **Information externer Spender (Art. 14 DSGVO):** öffentliche Datenschutzerklärung (Abschnitt „Spenden“ mit Herkunft der
  Daten) und Hinweis auf der Zuwendungsbestätigung (S2); Freitexte in der Oberfläche mit „ohne Angaben über Kinder“ (S1b).
- **Offen für S1b/S2:** Eine Zweckbindung aus Spende (ADR 0021) hängt an der Einnahme, nicht an der Spende. Ist eine
  Einnahme geteilt, soll die Bindung künftig auf die Spende verweisen bzw. höchstens ihren Anteil binden – Entscheidung mit
  S2; bis dahin kein Vorgriff. Die gemeinsame Prüfung „spendenfähige Einnahme“ steht in beiden Migrationen und lässt sich
  später in eine Funktion ziehen.

## Nachtrag S1b (Umsetzung)

- Bereich „Spenden“ (`#/spenden`, `#/spenden/spender[/<id>]`) nach Mockup S1; Spenden am Mitglied, „Spende“ an der
  Einnahme. Keine Migration.
- Auswahl des Spenders: ohne Suche die bekannten Spender, mit Suche auch Mitglieder ohne Spender-Eintrag; wird ein
  solches Mitglied gewählt, legt die App es beim Speichern als Spender an (`spender_anlegen`).
- „anonym“ erfasst den ganzen offenen Teil der Einnahme als anonyme Geldspende.
- Datei zur Sachspende über die Belegwahl (höchstens eine; Bild neu als JPEG ohne Metadaten) unter `spenden/<Jahr>/`;
  scheitert das Speichern der Spende, wird die Datei wieder entfernt.
- Spendeneingänge und Erfassen nur am Computer; mobil lesen.
- JS: `js/regeln/spenden.js` (zulässig, offener Teil, Eingänge ohne Spender, Summen je Jahr und Spender, Name, Anschrift
  vollständig), `js/daten/spenden.js` (laden, Spender und Sachspende prüfen, anlegen, ändern, löschen, Geld- und
  Sachspende erfassen, stornieren).
