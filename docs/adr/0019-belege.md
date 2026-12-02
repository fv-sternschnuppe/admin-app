# ADR 0019: Belege – Dateien zur Buchung in einem privaten Storage-Bucket

- **Status:** Angenommen (2026-12-02)
- **Datum:** 2026-12-02
- **Bezug:** [ADR 0018](0018-kasse-buchungen.md) (Buchungen, unveränderlich, buchen nur Kassenwart),
  [ADR 0002](0002-supabase-backend.md) (Supabase), [ADR 0011](0011-aenderungsprotokoll.md),
  [ADR 0006](0006-berechtigungen-aemter-rls.md), Mockup [K1](../mockups/k1-kasse.html) (S2: „Beleg anhängen folgt mit
  K2“), Konzept 2.3, 3.3, 5 (Storage), Satzung § 7 Abs. 2, § 9

## Kontext

Seit K1 bucht der Kassenwart Einnahmen und Ausgaben; die Belege liegen bisher nur auf Papier mit der Buchungsnummer.
Konzept 2.3 verlangt **Belege als Datei (Foto/PDF) an der Buchung, Pflicht bei Ausgaben**; der Kassenprüfer
(Schriftwart, § 7 Abs. 1 d, § 9) soll sie in der App einsehen. Die Roadmap sieht für K2 vor: Upload (Foto oder PDF,
Bilder im Browser verkleinert) in einen **privaten** Storage, Ansicht nur über signierte bzw. angemeldete Abrufe.

Das ist ein neuer Dienst-Bestandteil (Supabase Storage), eine neue Tabelle mit Bezug zu Personendaten (Belege können
Namen von Händlern, Mitgliedern oder – versehentlich – Familien enthalten) und neue Berechtigungen.

## Entscheidung

### Bucket `belege` (Supabase Storage)

- **Privat** (`public = false`), Grenze je Datei **5 MB**, erlaubte Typen nur **`image/jpeg` und `application/pdf`**
  (Bucket-Einstellungen `allowed_mime_types` und `file_size_limit` in der Migration, zusätzlich in der App geprüft –
  einschließlich der ersten Bytes: JPEG `FF D8 FF`, PDF `%PDF-`; der Bucket prüft nur den gesendeten Typ).
- **Pfad** `<Geschäftsjahr>/<uuid>.(jpg|pdf)` – UUID von `crypto.randomUUID()`, **kein Originaldateiname**
  (Dateinamen enthalten oft Namen). Muster `^[0-9]{4}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|pdf)$`.
- **Jedes Bild** (JPEG, PNG, HEIC/WebP, soweit der Browser es lesen kann) kodiert die App vor dem Hochladen **neu als
  JPEG** – auch kleine Bilder; die längste Seite höchstens 2000 px, Qualität etwa 0,8, Ausrichtung aus dem Foto
  übernommen (`createImageBitmap(…, { imageOrientation: 'from-image' })`, `<canvas>`, ohne Bibliothek). Das entfernt
  **Metadaten** (EXIF, auch GPS-Position und Kameradaten). PDF werden unverändert hochgeladen; sie können Metadaten
  (Autor, erzeugende App) enthalten – ohne Bibliothek nicht entfernbar, in der Abwägung hingenommen.
- **Policies auf `storage.objects`** (nur für `bucket_id = 'belege'`):
  - *lesen* (`select`, für Herunterladen): Vorstand und Administrator – wie die Buchungen;
  - *hochladen* (`insert`): nur der Kassenwart; Pfad muss dem Muster entsprechen;
  - *ändern* (`update`): niemand;
  - *löschen* (`delete`): nur der Kassenwart und nur Dateien, **die keinem Beleg zugeordnet sind** (abgebrochener
    Upload) – geprüft über `intern.beleg_zugeordnet(pfad)` (`security definer`, unabhängig von der RLS des Aufrufers);
    zugeordnete Dateien nur über „Beleg zurückziehen“ (s. u.).
- **Anzeigen** per angemeldetem Download (`storage.from('belege').download`) als `blob:`-URL im Browser – keine
  öffentlichen Links. Den Blob erzeugt die App **immer neu mit dem Typ aus `belege.typ`** (nur JPEG oder PDF, nie den
  Typ der Antwort, nie HTML), denn ein `blob:`-Dokument läuft mit der Herkunft der App. Signierte URLs (höchstens 60
  Sekunden) nur, wenn ein Beleg in einem neuen Tab geöffnet werden soll. Die Content-Security-Policy bekommt `blob:` in
  `img-src` und `frame-src` (PDF-Vorschau) und ausdrücklich `object-src 'none'`.

### Tabelle `belege` (RLS, pgTAP, Trigger `protokoll`)

| Spalte | Inhalt |
|---|---|
| `id` | `uuid` |
| `buchung_id` | `uuid`, `references buchungen on delete restrict` |
| `pfad` | `text unique` – Objekt im Bucket (Muster oben) |
| `typ` | `text` – `image/jpeg` \| `application/pdf`, aus `storage.objects.metadata` übernommen |
| `groesse` | `integer` – Bytes (≤ 5 MB), aus `storage.objects.metadata` übernommen |
| `sha256` | `text` – Prüfsumme beim Hochladen (vom Browser berechnet; Hinweis auf doppelte Belege; deckt spätere Änderungen der Datei auf, verhindert sie nicht) |
| `art` | `beleg` \| `eigenbeleg` |
| `hochgeladen_am`, `hochgeladen_von_mitglied` | setzt der Trigger |
| `rueckzug_grund`, `rueckzug_beantragt_am`, `rueckzug_beantragt_von`, `rueckzug_freigegeben_am`, `rueckzug_freigegeben_von` | nur bei „Beleg zurückziehen“ (s. u.; Namen wie umgesetzt, K2a) |

- **Mehrere Belege je Buchung** sind erlaubt (z. B. Rechnung und Lieferschein).
- **Unveränderlich** wie Buchungen (Trigger auch gegen `update`, `delete`, `truncate`); Ausnahmen nur „Beleg
  zurückziehen“ und später die Löschung nach Ablauf der Frist (D2).
- **Eintragen nur über Funktionen** (Kassenwart): `buchen(…, belege)` legt Buchung und Belege in einer Transaktion an;
  `beleg_anhaengen(buchung, …)` hängt einen Beleg nachträglich an (auch an Buchungen aus K1 ohne Beleg, an
  Sammelbuchungen oder Gegenbuchungen). Die Funktionen prüfen, dass das Objekt im Bucket existiert
  (`storage.objects`, `bucket_id = 'belege'`), noch keinem Beleg gehört, und übernehmen Typ und Größe aus dessen
  Metadaten (nicht aus den Angaben des Aufrufers).
- **Lesen:** Vorstand und Administrator (wie `buchungen`).

### Beleg zurückziehen (Vier-Augen-Prinzip)

Ein versehentlich falsches Foto (z. B. mit Kindern) oder ein Beleg mit Daten, die nicht gespeichert werden dürfen, ist
kein Buchungsbeleg und darf nicht 8 Jahre bleiben (Art. 5 Abs. 1 lit. c, Art. 17 DSGVO; Konzept 3.5). Deshalb:
der **Kassenwart beantragt** das Zurückziehen mit Grund (≤ 200 Zeichen, ohne den Inhalt zu beschreiben), **ein anderes
Vorstandsmitglied gibt frei** (Vorsitz oder Stellvertretung, nicht die beantragende Person). Mit der Freigabe wird die Datei
gelöscht (durch die App über die Storage-API, s. Nachtrag K2a); die Zeile bleibt als Platzhalter mit Grund, Personen und Zeitpunkten (Änderungsprotokoll). Danach
gilt die Pflicht bei Ausgaben wieder („Beleg fehlt“, richtigen Beleg nachreichen). Vor dem Hochladen zeigt die App
immer eine **Vorschau**, die bestätigt werden muss.

### Pflicht bei Ausgaben

- **Eine Ausgabe von Hand** (`buchen` mit Betrag < 0) braucht mindestens einen Beleg – die Datenbank lehnt sie sonst
  ab. Nicht betroffen: Umbuchungen, Gegenbuchungen (der Grund steht in der Buchung) und automatische Buchungen (die
  Rücklastschrift belegt der Kontoauszug, K3).
- **Kein Beleg vorhanden** (verloren, Automat, Kleinbetrag ohne Quittung): der Kassenwart erstellt einen
  **Eigenbeleg** – die App erzeugt dafür eine Druckvorlage (Datum, Betrag, Zweck, Grund für das Fehlen, Unterschrift);
  hochgeladen wird das unterschriebene Foto bzw. PDF mit `art = 'eigenbeleg'`.
- **Einnahmen** können einen Beleg haben (z. B. Spendenbrief), müssen aber nicht.
- Ausgaben aus K1 ohne Beleg zeigt die Kasse als „Beleg fehlt“; der Kassenwart kann ihn nachreichen.

### Papier bleibt maßgeblich

Bis Sicherung und Verfahrensdokumentation stehen (D3, Konzept 7.3), **bleibt das Papieroriginal maßgeblich und wird
aufbewahrt** (kein ersetzendes Scannen nach GoBD). Der Hinweis steht an der Upload-Stelle.

### Oberfläche (ohne eigenes Mockup)

Die Felder kündigt Mockup K1 an (S2 „Beleg anhängen“, S4 „Beleg“). Umgesetzt als: im Dialog „Buchung erfassen“ zwei
Knöpfe **„Foto aufnehmen“** (`accept="image/*"`, `capture="environment"`) und **„Datei wählen“**
(`accept="image/*,application/pdf"`), Vorschau zum Bestätigen; in der Buchungsansicht die Belege mit Vorschau bzw.
„Öffnen“, „Beleg nachreichen“ und „Beleg zurückziehen“ (Antrag bzw. Freigabe); in der Liste „Beleg fehlt“ bei
Ausgaben ohne Beleg; Druckvorlage Eigenbeleg.

### Umsetzung (geteilt, Roadmap)

- **K2a:** Bucket, Policies, Tabelle `belege`, Funktionen (`buchen` mit Belegen, `beleg_anhaengen`, Zurückziehen
  beantragen und freigeben), Pflicht bei Ausgaben, pgTAP; `js/daten/belege.js` (Datei und erste Bytes prüfen, Bild neu
  kodieren, Pfad, Prüfsumme, hochladen, herunterladen) mit Unit-Tests.
- **K2b:** Oberfläche (Dialog, Buchungsansicht, „Beleg fehlt“, Eigenbeleg), CSP, E2E.

## Begründung

- **Supabase Storage** gehört zum bestehenden Dienst (ADR 0002); kein weiterer Anbieter, Policies mit denselben
  Hilfsfunktionen wie die Tabellen.
- **Verkleinern im Browser** spart Speicher (Free-Plan 1 GB; ein Foto etwa 300 KB statt 4 MB) und entfernt
  Metadaten, ohne Bibliothek (Konzept: keine externen Laufzeit-Ressourcen, keine neuen Abhängigkeiten).
- **Eigene Tabelle statt nur Objekte im Bucket:** Zuordnung zur Buchung, Protokoll, Prüfsumme, unveränderlich;
  Policies auf `storage.objects` allein könnten das nicht abbilden.
- **Pflicht in der Datenbank**, nicht nur in der Oberfläche (AGENTS.md: Prüfungen in der Datenbank erzwingen).
- **Eigenbeleg** statt Ausnahme ohne Nachweis: Kassenprüfung und Finanzamt akzeptieren einen begründeten Eigenbeleg;
  eine Ausgabe ohne jeden Nachweis nicht.
- **Keine Originaldateinamen, keine EXIF-Daten:** Datenminimierung (Art. 5 Abs. 1 lit. c DSGVO).

## Konsequenzen

- `buchen` bekommt einen Parameter für Belege (neue Fassung der Funktion; alte Aufrufe ohne Beleg nur für Einnahmen).
- Ein abgebrochener Upload hinterlässt eine Datei ohne Beleg; der Kassenwart darf sie löschen, die App räumt nach
  einem Fehler beim Buchen selbst auf. Übrig gebliebene Dateien findet eine Abfrage in SUPABASE.md.
- Sicherung (Konzept 7.3): `pg_dump` sichert nur die Verwaltungszeilen in `storage.objects`, nicht die Dateien. D3
  muss die Dateien verschlüsselt mitsichern, die Aufbewahrung der Sicherung begrenzen und Löschungen (Frist,
  Zurückziehen) dort wirksam werden lassen. Bis dahin: Papier aufbewahren (s. o.).
- Auslagenersatz (K4) und Kontoauszug-Import (K3) nutzen denselben Bucket und dieselbe Tabelle (Belege von Helfern
  dann mit eigener Policy).
- Die Jahressperre (K6) gilt auch für das Nachreichen von Belegen nicht – ein fehlender Beleg darf auch im gesperrten
  Jahr nachgereicht werden (wird in K6 entschieden).

## Datenschutz & Sicherheit

- **Inhalt der Belege:** Rechnungen und Quittungen enthalten Namen und Anschriften von Händlern, bei Mitgliedern auch
  deren Namen; Kontoauszüge Namen und IBANs Dritter. Hinweis an der Upload-Stelle: **keine Belege mit Daten über
  Kinder** (Konzept 3.5) – wenn unvermeidbar, vor dem Fotografieren schwärzen; Kontoauszüge nur mit der betreffenden
  Zeile.
- **Rechtsgrundlage:** Art. 6 Abs. 1 lit. c DSGVO (§ 147 AO, Belege als Buchungsgrundlage), lit. f für Dritte.
- **Aufbewahrung:** Belege **8 Jahre ab Ende des Kalenderjahres** der Buchung (§ 147 Abs. 3 und 4 AO; meist dasselbe
  Jahr wie die Entstehung), danach Löschung von Datei und Zeile (D2, eigene Funktion; Ablaufhemmung bei offener
  Festsetzungsfrist, § 147 Abs. 3 Satz 5 AO, bei der Löschbestätigung beachten). Bei Anonymisierung eines Mitglieds
  bleiben Belege bis zum Fristende; `hochgeladen_von_mitglied` und die Personen beim Zurückziehen werden wie
  `erfasst_von_mitglied` geleert. Falsche Dateien: „Beleg zurückziehen“ (s. o.).
- **Auskunft (Art. 15):** Namen in Belegen sind Bildinhalt und nicht durchsuchbar; die Auskunft umfasst die Belege der
  Buchungen, die dem Mitglied über `mitglied_id` bzw. die Gegenpartei zugeordnet sind (D4).
- **Zugriff:** Bucket privat, lesen nur Vorstand und Administrator, hochladen und nachreichen nur Kassenwart, keine
  öffentlichen URLs; signierte URLs höchstens 60 Sekunden. `service_role` (Edge Functions) schreibt nicht in den
  Bucket.
- **Metadaten:** jedes Bild wird neu kodiert (keine EXIF/GPS-Daten); nur JPEG und PDF im Bucket; keine
  Originaldateinamen; PDF-Metadaten bleiben (s. o.).
- **Grenze:** Policies und Trigger verhindern Versehen; mit `service_role` bzw. im Dashboard lassen sich Dateien
  trotzdem ändern oder löschen – die Prüfsumme deckt das auf, die Kassenprüfung sieht es.
- **Tests (pgTAP):** Policies auf `storage.objects` je Rolle (Kassenwart lädt hoch; Vorstand und Administrator lesen;
  Mitglied ohne Amt, Konto ohne Mitglied, `anon` nichts; löschen nur unzugeordnet; kein `update`; falsches Pfadmuster
  abgelehnt; keine Policy für `anon`/`public`), Tabelle `belege` je Rolle, Pflicht bei Ausgaben mit Ausnahmen (mit K2b), Objekt
  muss im Bucket existieren, nicht doppelt zuordnen, Typ/Größe aus den Metadaten, unveränderlich auch als `postgres`
  (auch `truncate`), Zurückziehen nur mit Freigabe durch ein anderes Vorstandsmitglied, Protokoll für den Vorstand
  (`audit_log_lesen`). Unit-Tests für Typ- und Byteprüfung, Pfad und Neukodierung.
- **Verarbeitungsverzeichnis** (4c Kasse: Belegdateien, Tabelle und Bucket, Frist, Zurückziehen), Konzept 3.3 (Frist
  Belege) und 5.4 (Abruf als Blob, signierte URL höchstens 60 s) sowie SUPABASE.md (verwaiste Dateien, Sicherung)
  werden mit K2a ergänzt; Dienstleister unverändert (Supabase Storage unter dem bestehenden AVV).

## Nachtrag K2a (Umsetzung)

- **Pflicht bei Ausgaben** schaltet K2b mit der Oberfläche ein (`intern.buchen` prüft sie dann); bis dahin könnte die
  App sonst keine Ausgaben buchen. `buchen` hat den neuen Parameter `belege` (Liste `{pfad, sha256, art}`, höchstens
  10), die alte Fassung ohne Parameter ist entfernt.
- **Zurückziehen:** Die Datenbank kann Dateien im Speicher nicht selbst löschen (Supabase verbietet `delete` auf
  `storage.objects` per SQL, damit keine verwaisten Dateien entstehen). Die Freigabe (`beleg_rueckzug_freigeben`) gibt
  daher den Pfad zurück, und die App löscht die Datei sofort über die Storage-API; die Lösch-Policy erlaubt das nach der
  Freigabe Vorsitz, Stellvertretung und Kassenwart. Bleibt die Datei durch einen Fehler liegen, zeigt die App das an
  (erneut löschen); SUPABASE.md nennt die Abfrage dafür. Einen offenen Antrag nimmt der Kassenwart mit
  `beleg_rueckzug_zuruecknehmen` zurück.
- **Vier-Augen-Prinzip in der Datenbank:** Der Trigger lässt an den Spalten des Zurückziehens nur die Übergänge
  Antrag, Rücknahme (vor der Freigabe) und Freigabe durch eine andere Person zu – auch im SQL Editor. Unter dem Pfad
  eines (zurückgezogenen) Belegs lässt sich keine neue Datei hochladen.
- **Offen für D2:** Das Leeren von `hochgeladen_von_mitglied` und der Personen beim Zurückziehen (Anonymisierung) und die
  Löschung nach Fristablauf brauchen eigene Wege; der Trigger verbietet heute jede andere Änderung.
- **Typ und Größe** übernimmt der Trigger `belege_pruefen` aus `storage.objects.metadata`; die Datei muss im Bucket
  liegen. Die Speicher-API lehnt andere Typen (z. B. HTML) und das Überschreiben ab; geprüft auch gegen die laufende
  Storage-API (von Hand: Upload mit HTML-Inhalt bzw. erneuter Upload unter demselben Pfad werden abgelehnt).
- **Regeln:** `belegPflicht`, `belegFehlt` in `js/regeln/kasse.js`; `js/daten/belege.js` mit Byte-Prüfung,
  Zielgröße, Pfad, Prüfsumme, Hoch- und Herunterladen (fester Typ), Entfernen, Zurückziehen. Das Neukodieren mit
  `<canvas>` folgt in der Oberfläche (K2b).

## Nachtrag K2b (Umsetzung)

- **Pflicht bei Ausgaben** ist eingeschaltet: `intern.buchen` lehnt eine Ausgabe ohne Beleg ab (Migration
  `belegpflicht`); Einnahmen, Umbuchungen, Gegenbuchungen und automatische Buchungen bleiben ohne Beleg möglich.
- **Dialog „Buchung erfassen“ und „Beleg nachreichen“:** „Foto aufnehmen“ und „Datei wählen“; Bilder werden mit
  `createImageBitmap` (Ausrichtung übernommen) und `<canvas>` neu als JPEG kodiert, PDF unverändert; Vorschau mit
  Bestätigung, je Datei „ist ein Eigenbeleg“. Hochgeladen wird erst beim Speichern; scheitert die Buchung, entfernt die
  App die Dateien wieder.
- **Anzeige:** Fotos als Vorschaubild (`blob:`), PDF zum **Herunterladen** statt eingebetteter Vorschau – deshalb kein
  `frame-src blob:`; die CSP hat `img-src … blob:` und `object-src 'none'`. Signierte URLs werden nicht gebraucht.
- **„Beleg fehlt“** in der Liste und der Buchungsansicht nach `belegFehlt` (nicht bei stornierten Buchungen);
  „Zurückziehen …“ und „Antrag zurücknehmen“ für den Kassenwart, „Freigeben …“ nur für Vorsitz und Stellvertretung,
  wenn sie nicht selbst beantragt haben (`darfRueckzugFreigeben`, nur Anzeige).
- **Liegengebliebene Dateien:** Bei freigegeben zurückgezogenen Belegen prüft die App beim Laden, ob die Datei noch im
  Speicher liegt (`dateiVorhanden`), und bietet Kassenwart, Vorsitz und Stellvertretung „Datei löschen“ an. Scheitert
  das Aufräumen nach einem Fehler beim Buchen, meldet die App es; Dateien ohne Beleg findet die Abfrage in SUPABASE.md
  (Löschung nach Frist mit D2). PDFs werden nicht verändert – ihre Metadaten (z. B. Autor) bleiben; der Hinweis an der
  Upload-Stelle bittet, sie ohne solche Angaben zu speichern. Fotos über 30 MB lehnt die App vor dem Neukodieren ab.
- **Eigenbeleg:** Druckvorlage `#/kasse/eigenbeleg` (leer) bzw. `#/kasse/buchung/<id>/eigenbeleg` (mit Nummer,
  Datum, Betrag, Konto, Empfänger, Zweck); Grund, Ort/Datum und Unterschriften von Hand.

