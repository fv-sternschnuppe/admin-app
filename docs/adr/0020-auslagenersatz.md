# ADR 0020: Auslagenersatz – Antrag mit Beleg, Freigabe durch ein anderes Vorstandsmitglied, Erstattung als Buchung

- **Status:** Angenommen (2026-12-02)
- **Datum:** 2026-12-02
- **Bezug:** Mockup [K4](../mockups/k4-auslagen.html) (freigegeben, Entscheidungen F32–F34),
  [ADR 0018](0018-kasse-buchungen.md) (Buchungen, buchen nur Kassenwart), [ADR 0019](0019-belege.md) (Belege, Bucket),
  [ADR 0017](0017-lastschrift.md) (IBAN in eigener Tabelle nur für den Kassenwart), [ADR 0006](0006-berechtigungen-aemter-rls.md),
  [ADR 0011](0011-aenderungsprotokoll.md), Konzept 2.3, Kap. 4 und 10.1, Satzung § 7 Abs. 8, § 3

## Kontext

Satzung § 7 Abs. 8: Die Tätigkeit im Vorstand ist unentgeltlich, die Vorstandsmitglieder haben aber **nach Vorlage der
Belege Anspruch auf Ersatz ihrer Auslagen**. Konzept 2.3 verlangt dafür einen Antrag mit Beleg, die **Freigabe durch ein
anderes Vorstandsmitglied** und die Erstattung als Buchung; AGENTS.md verlangt das Vier-Augen-Prinzip **in der
Datenbank**. Mockup K4 ist freigegeben, mit den Entscheidungen:

- **F32:** Helfer ohne Konto – ein Vorstandsmitglied erfasst ihren Papierantrag.
- **F33:** Erstattung per Überweisung **oder** bar.
- **F34:** Freigabe durch **jedes andere** Vorstandsmitglied (Vorsitz, Stellvertretung, Kassenwart, Schriftwart) – nie
  durch die Person, für die der Antrag ist, und nie durch die Person, die ihn erfasst hat.

Neu sind eine Tabelle mit Personendaten (Name, IBAN, Belege von Antragstellern), geänderte Rechte am Bucket `belege`
(Hochladen auch durch Vorstandsmitglieder ohne Kassenwart-Amt) und eine Vier-Augen-Regel.

## Entscheidung

### Tabelle `auslagen` (RLS, pgTAP, Trigger `protokoll` mit Mitglied)

| Spalte | Inhalt |
|---|---|
| `id` | `uuid` |
| `fuer_mitglied_id` | `uuid references mitglieder` – für wen (Vorstandsmitglied selbst oder ein Mitglied als Helfer) |
| `fuer_name` | `text` (≤ 70) – nur für Helfer ohne Mitgliedschaft; genau eines von beiden ist gesetzt |
| `eingereicht_am`, `eingereicht_von_mitglied` | setzt der Trigger (wer den Antrag erfasst hat) |
| `ausgabe_am` | `date` – nicht in der Zukunft |
| `betrag` | `bigint` > 0 (Cent) |
| `bezahlt_bei` | `text` (1–70) – Firma oder Geschäft |
| `zweck` | `text` (1–140) – keine Angaben über Kinder (Hinweis in der Oberfläche) |
| `kategorie_id` | `uuid references kategorien` – Vorschlag, nur Ausgabe-Kategorien; der Kassenwart legt sie beim Erstatten fest |
| `beleg_pfad`, `beleg_sha256`, `beleg_art` | Datei im Bucket `belege` (Pflicht), Prüfsumme, `beleg` \| `eigenbeleg` |
| `erstattung` | `ueberweisung` \| `bar` |
| `iban_kurz` | `text` – nur bei Überweisung, z. B. `DE89 … 3000` (Anzeige für alle Lesenden) |
| `freigegeben_am`, `freigegeben_von` | Freigabe |
| `abgelehnt_am`, `abgelehnt_von`, `ablehnung_grund` | Ablehnung (Grund 1–200 Zeichen) |
| `zurueckgezogen_am` | Rückzug durch die erfassende Person (vor Freigabe oder Ablehnung) |
| `erstattet_am`, `buchung_id` | Erstattung: die Ausgabe-Buchung (`references buchungen`) |

- **Stand** ergibt sich aus den Zeitpunkten: *wartet auf Freigabe* → *freigegeben* → *erstattet*; daneben *abgelehnt*
  und *zurückgezogen*. Eine Prüfbedingung lässt nur stimmige Kombinationen zu.
- **Unveränderlich** bis auf die Übergänge (Trigger, auch gegen den SQL-Editor, wie ADR 0018/0019): Inhalt fest ab dem
  Einreichen; nur Freigabe, Ablehnung, Rückzug und Erstattung – jeweils genau einmal und in dieser Reihenfolge.
- **Lesen:** Vorstand und Administrator (alle Anträge, wie Buchungen – nötig für die Freigabe). Mitglieder ohne Amt
  lesen nichts (Einreichen durch Mitglieder erst mit D4).

### Tabelle `auslage_konten` (nur Kassenwart)

Wie `mandat_konten` (ADR 0017): `auslage_id` (Primärschlüssel), `iban` (Prüfziffer wie `intern.iban_gueltig`),
`kontoinhaber` (1–70). **Lesen nur der Kassenwart**; anlegen nur zusammen mit dem Antrag (`auslage_einreichen`).
Die Zeile wird **gelöscht**, sobald der Antrag erstattet, abgelehnt oder zurückgezogen ist (in denselben Funktionen) –
die IBAN wird nur so lange gespeichert, wie sie für die Überweisung gebraucht wird; danach bleibt `iban_kurz`.

### Schreiben nur über Funktionen

Öffentliche Wrapper (`security invoker`) auf Funktionen in `intern` (`security definer` mit eigener Amtsprüfung):

- `auslage_einreichen(…)` – jedes **Vorstandsmitglied** (aktuelles Amt); für sich (`fuer_mitglied_id` = eigenes
  Mitglied) oder für eine andere Person (Mitglied oder Name). Prüft die Felder, dass die Datei im Bucket liegt und noch
  keinem Beleg und keiner Auslage gehört, und legt bei Überweisung `auslage_konten` an.
- `auslage_zurueckziehen(id)` – nur, wer erfasst hat, solange weder freigegeben noch abgelehnt.
- `auslage_freigeben(id)` und `auslage_ablehnen(id, grund)` – jedes Vorstandsmitglied **außer** der Person, für die
  der Antrag ist (`fuer_mitglied_id`), und der Person, die ihn erfasst hat (`eingereicht_von_mitglied`). Der Trigger
  prüft das zusätzlich (Vier-Augen-Prinzip in der Datenbank, auch der Administrator im SQL-Editor kann nicht selbst
  freigeben, ohne als andere Person zu handeln).
- `auslage_erstatten(id, konto, datum, kategorie)` – nur der **Kassenwart**, nur freigegebene Anträge, auch der
  eigene (die Freigabe hat ein anderes Vorstandsmitglied erteilt). Bucht über `intern.buchen` eine **Ausgabe** (Giro oder
  Bar; die Barkasse muss gedeckt sein) mit Gegenpartei „<Name> (Auslagenersatz)“, Text = Zweck, Kategorie wie gewählt
  und **dem Beleg aus dem Antrag** (die Belegpflicht aus K2b ist erfüllt), setzt `erstattet_am`/`buchung_id` und löscht
  `auslage_konten`. Die Überweisung führt der Kassenwart im Online-Banking aus (wie ADR 0017: keine Bankschnittstelle).
- Ein Storno der Erstattungsbuchung (ADR 0018) macht die Auslage nicht wieder offen; ein Fehler wird storniert und neu
  eingereicht.

### Belege im Bucket `belege`

- **Pfad** für Belege zu Auslagen: `auslagen/<Jahr>/<uuid>.(jpg|pdf)`. Hochladen dürfen **alle Vorstandsmitglieder**,
  aber nur unter diesem Präfix (Policy `belege_auslage_hochladen`); unter `<Jahr>/…` weiter nur der Kassenwart.
- Löschen einer noch nicht eingereichten Datei: die hochladende Person (`owner = auth.uid()`), solange die Datei keinem
  Antrag und keinem Beleg gehört (abgebrochenes Einreichen).
- Wird ein Antrag **abgelehnt oder zurückgezogen**, ist die Datei kein Buchungsbeleg: die App löscht sie danach über die
  Storage-API (wie das Zurückziehen in ADR 0019, Nachtrag K2a); die Policy erlaubt das der erfassenden Person,
  dem Kassenwart und der ablehnenden Person.
- Bei der **Erstattung** wird die Datei zum Beleg der Buchung (`belege.pfad` = `beleg_pfad`): die Prüfbedingung für
  `belege.pfad` und `intern.beleg_zugeordnet` werden um das Präfix erweitert; ab dann gilt ADR 0019 (unveränderlich,
  8 Jahre, Zurückziehen mit Freigabe).
- Bilder werden wie in K2b neu als JPEG kodiert (ohne Metadaten), die Vorschau muss bestätigt werden.

### Rechte und Prüfungen im Einzelnen (aus der Datenschutz-Prüfung)

- **Keine `insert`/`update`/`delete`-Policies** auf `auslagen` und `auslage_konten` (schreiben nur die Funktionen);
  `revoke truncate, trigger` auch für `service_role`; keine Policy für `anon`. `auslage_konten` liest nur der
  Kassenwart – pgTAP prüft auch die Ablehnung für Vorsitz, Stellvertretung, Schriftwart und Administrator.
- **Personen nie leer:** `eingereicht_von_mitglied`, `freigegeben_von`, `abgelehnt_von` sind `not null`, wo der Stand
  es verlangt, und setzt der Trigger aus `intern.eigenes_mitglied()`; wer freigibt oder ablehnt, braucht ein **aktuelles
  Amt** und ein eigenes Mitglied. Ein Konto ohne Mitglied (z. B. Administrator) kann deshalb weder einreichen noch
  freigeben – sonst würde der Vergleich mit `NULL` das Vier-Augen-Prinzip umgehen.
- **Betrag fest:** die Erstattung bucht genau den freigegebenen `betrag`; der Trigger lehnt eine abweichende Buchung ab.
- **IBAN im Änderungsprotokoll gekürzt:** `intern.protokollieren` kürzt `iban` auch für `auslage_konten` (wie für
  `mandat_konten`); `audit_log_lesen` gibt `auslage_konten` nur dem Kassenwart, `auslagen` dem Vorstand.
- **Datei eines Antrags geschützt:** Hilfsfunktion `intern.auslage_datei(pfad)` (`security definer`,
  `search_path = ''`, liefert nur den Stand: keiner, offen, erstattet, abgelehnt/zurückgezogen). Alle Lösch-Policies
  verlangen „keinem Beleg und keinem Antrag zugeordnet“ (abgebrochenes Hochladen, nur `owner = auth.uid()`) bzw.
  „Antrag abgelehnt oder zurückgezogen“ (erfassende Person, ablehnende Person, Kassenwart). Die bisherige Policy
  `belege_loeschen` wird so ersetzt, dass auch der Kassenwart Dateien offener Anträge nicht löschen kann.
- **Hochladen unter `auslagen/`** nur mit Pfadmuster `^auslagen/[0-9]{4}/<uuid>\.(jpg|pdf)$`; keine `update`-Policy
  (nie überschreiben, `upsert` aus). Verwaiste Dateien unter dem Präfix findet die Abfrage in SUPABASE.md und löscht
  D2 nach 30 Tagen (wie ADR 0019).
- **Freitexte:** Hinweis „keine Angaben über Kinder“ auch beim Ablehnungsgrund.

### Regeln (`js/regeln/auslagen.js`, getestet, in der Datenbank wiederholt)

Stand eines Antrags, wer freigeben darf (nicht für sich selbst, nicht wer erfasst hat), wer zurückziehen darf, ob
erstattet werden kann – jeweils mit Verweis `Satzung: § 7 Abs. 8`.

### Umsetzung (geteilt, Roadmap)

- **K4a:** Tabellen, Policies, Funktionen, Trigger, Bucket-Policies, pgTAP je Rolle; `js/regeln/auslagen.js`,
  `js/daten/auslagen.js` mit Unit-Tests.
- **K4b:** Oberfläche nach Mockup K4 (Reiter „Auslagen“, Einreichen, Freigabe, Erstatten, Meine Auslagen), E2E.

## Begründung

- **Eigene Tabelle statt Buchung mit Status:** Buchungen sind unveränderlich und entstehen nur durch den Kassenwart
  (ADR 0018); ein Antrag hat einen eigenen Ablauf und eigene Rechte.
- **IBAN getrennt und nur auf Zeit:** Nur der Kassenwart braucht sie für die Überweisung; nach der Erstattung ist sie
  nicht mehr nötig (Art. 5 Abs. 1 lit. c und e DSGVO). Dasselbe Muster wie bei den Mandaten.
- **Freigabe durch jedes andere Vorstandsmitglied (F34):** entspricht Konzept Kap. 4; bei vier Ämtern ist immer jemand
  da, auch wenn Vorsitz oder Stellvertretung selbst Auslagen haben.
- **Helfer über Papierantrag (F32):** Helfer haben kein Konto (Mitglieder-Zugang erst D4); die erfassende Person darf
  dann nicht freigeben – so bleiben immer zwei Personen beteiligt.
- **Beleg wandert zur Buchung:** kein zweites Hochladen, die Prüfsumme bleibt gleich, die Belegpflicht ist erfüllt.

## Konsequenzen

- Die Lösch- und Lese-Policies des Buckets `belege` bekommen das Präfix `auslagen/`; `belege.pfad` erlaubt es (neue
  Migration, ADR 0019 bleibt sonst gültig).
- `audit_log_lesen` nimmt `auslagen` in die Vorstandsgruppe auf; `auslage_konten` nur Kassenwart (wie `mandat_konten`).
- Konzept Kap. 4: „Auslagen freigeben“ bleibt wie beschrieben; „einreichen“ für Mitglieder ohne Amt erst mit D4.
- Löschkonzept (Konzept 3.3): erstattete Anträge **8 Jahre ab Ende des Kalenderjahres der Erstattung** (wie der
  Beleg); abgelehnte und zurückgezogene Anträge (Datei sofort gelöscht) 1 Jahr, dann Löschung mit D2. Wird ein
  Mitglied anonymisiert (D2), bleibt `fuer_mitglied_id` auf den anonymisierten Datensatz gerichtet; der Name steht dann
  nur noch in der Gegenpartei der Buchung (Teil des Buchungssatzes, ADR 0018).

## Datenschutz & Sicherheit

- **Personendaten:** Name der Person, für die erstattet wird (Vorstandsmitglied, Mitglied als Helfer oder Name eines
  Helfers ohne Mitgliedschaft), IBAN und Kontoinhaber (nur Kassenwart, bis zur Erstattung), Beleg (Händler, ggf. Name).
  **Keine Angaben über Kinder** – Hinweis an „Wofür“ und am Beleg (Vorschau bestätigen).
- **Rechtsgrundlage:** Art. 6 Abs. 1 lit. b DSGVO (Anspruch aus § 7 Abs. 8 bzw. Auftrag des Helfers), lit. c
  (Aufzeichnungspflichten § 147 AO für die Buchung).
- **Helfer ohne Konto** erhalten die Information nach Art. 13 DSGVO mit dem Papierantrag (Hinweis im Verarbeitungsverzeichnis;
  Text mit K4b); die Datenschutzhinweise für Mitglieder (`docs/datenschutz/`) nennen den Auslagenersatz (mit K4a).
- **Vier-Augen-Prinzip** in Funktion und Trigger; pgTAP prüft Freigabe durch sich selbst, durch die erfassende Person,
  durch Mitglieder ohne Amt und anon (abgelehnt) sowie durch jedes andere Amt (erlaubt).
- **Kein `service_role`-Schreiben** auf `auslagen`, `auslage_konten` (wie Buchungen); keine Policy für `anon`.
- **Verarbeitungsverzeichnis** 4c um Auslagen ergänzt (mit K4a).

## Nachtrag K4a (Umsetzung)

- Migration `auslagen`: Tabellen, Trigger `auslagen_pruefen` (Datei im Speicher, nicht schon Beleg, Datum, Kategorie
  einer Ausgabe; erfassende Person aus dem Konto) und `auslagen_unveraenderlich` (nur Freigabe/Ablehnung durch eine
  andere Person mit Mitglied, Rückzug, Erstattung mit genau dem Betrag – Kennzeichen in der Transaktion wie ADR 0019),
  Funktionen `auslage_einreichen`, `auslage_zurueckziehen` und `auslage_ablehnen` (liefern den Pfad, die App löscht die
  Datei), `auslage_freigeben`, `auslage_erstatten` (bucht über `intern.buchen`, Gegenpartei „<Name> (Auslagenersatz)“
  mit höchstens 53 Zeichen Name).
- Speicher: Policy `belege_auslage_hochladen` (Vorstand mit Mitglied, Präfix `auslagen/`); `belege_loeschen` ersetzt –
  Kassenwart löscht unzugeordnete Dateien nur ohne Präfix, eigene Datei ohne Antrag die hochladende Person
  (`owner_id`), Dateien abgelehnter bzw. zurückgezogener Anträge die erfassende bzw. ablehnende Person und der
  Kassenwart (`intern.auslage_datei_loeschbar`). `belege.pfad` erlaubt das Präfix.
- `intern.protokollieren` kürzt die IBAN auch für `auslage_konten`; `audit_log_lesen` um `auslagen` (Vorstand) und
  `auslage_konten` (Kassenwart) ergänzt.
- JS: `js/regeln/auslagen.js` (Stand, wer entscheidet, zurückzieht, erstattet; Gegenpartei), `js/daten/auslagen.js`
  (laden, prüfen, einreichen, zurückziehen, freigeben, ablehnen, erstatten, IBAN laden); `belegPfad` mit Präfix.
- Aus den Prüfungen (Datenschutz, Satzung): Belege mit Pfad `auslagen/` ordnet `intern.beleg_pruefen` nur bei der
  Erstattung des Antrags zu (nicht per `buchen` oder `beleg_anhaengen`); eingereicht wird nur eine selbst hochgeladene
  Datei (`owner_id`); Freigabe und Ablehnung auch im SQL Editor nur durch eine Person mit aktuellem Vorstandsamt.
  Auslegungen zu Helfern und Eigenbeleg stehen im Konzept Kap. 9 Nr. 23 und 24 zur Bestätigung durch den Vorstand.

## Nachtrag K4b (Umsetzung)

- Oberfläche nach Mockup K4: Reiter „Auslagen“ (`#/kasse/auslagen`, Zahl offener Anträge), Antrag `#/kasse/auslage/<id>`
  mit Ablauf, Freigeben/Ablehnen nur bei `darfEntscheiden`, Zurückziehen nur für die erfassende Person, Erstatten nur
  für den Kassenwart (danach die Buchung). Einreichen „für mich“, „für ein Mitglied (Helfer)“ oder „für eine andere
  Person“; genau ein Beleg (mehrere Seiten als ein PDF), hochgeladen unter `auslagen/`; scheitert das Einreichen, entfernt
  die App die Datei wieder. Die vollständige IBAN lädt nur der Erstatten-Dialog des Kassenwarts.
- In der Spalte „Für“ steht „eigener Antrag“ (aus Sicht der angemeldeten Person) bzw. „selbst eingereicht“ statt des
  Amts wie im Mockup (das Amt braucht eine weitere Abfrage; die Angabe ist für die Freigabe nicht nötig).
- Information nach Art. 13 DSGVO für Helfer: Abschnitt „Auslagenersatz“ in der Datenschutzerklärung der App.
