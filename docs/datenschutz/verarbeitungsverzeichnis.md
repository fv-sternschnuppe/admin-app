# Verzeichnis der Verarbeitungstätigkeiten (Art. 30 Abs. 1 DSGVO)

**Entwurf, Stand 1. Dezember 2026 (Roadmap G7).** Wird mit jedem Schritt ergänzt, der neue Personendaten verarbeitet
(z. B. Beiträge B1–B5, Kasse K1–K7, Spenden S1–S3).

## Verantwortlicher

Förderverein Sternschnuppe Wildeshausen, Heidloge 16, 27793 Wildeshausen, `fv.sternschnuppe@web.de`;
gesetzlich vertreten durch Vorsitz und stellvertretenden Vorsitz (§ 26 BGB, Satzung § 7 Abs. 1) – Namen siehe
Impressum der App bzw. Vereinsregister. Ein Datenschutzbeauftragter ist nicht zu benennen (§ 38 BDSG, Satzung § 11
Abs. 4).

## Verarbeitungen

### 1. Mitgliederverwaltung

| | |
|---|---|
| Zweck | Führen der Mitgliedschaft (Satzung § 4), Kommunikation mit Mitgliedern |
| Rechtsgrundlage | Art. 6 Abs. 1 lit. b DSGVO (Mitgliedschaft nach Satzung); Telefon freiwillig zur Kommunikation, jederzeit löschbar |
| Betroffene | Mitglieder und Antragsteller (natürliche Personen; Ansprechpartner juristischer Personen) |
| Daten | Art, Name bzw. Organisation und Ansprechperson, Anschrift, E-Mail-Adresse, Telefon (freiwillig), volljährig ja/nein (kein Geburtsdatum), Ein- und Austrittsdatum; Aufnahme: Eingang und Form des Antrags, Beitrag je Beitragsjahr laut Antrag (B2c, mit der Aufnahme in „Beiträge“ übernommen), Datenschutzhinweise erhalten, Datum des Vorstandsbeschlusses (ohne Begründung), Aushändigung der Bestätigung; Ende: Eingang und Form der Kündigung, Beschluss über einen Ausschluss mit Stimmen (ohne Gründe), Todes- bzw. Erlöschensdatum; Bankverbindung folgt mit B5. Aufnahme- und Kündigungsbestätigung werden nur gedruckt, nicht gespeichert |
| Empfänger | Vorstand (je Amt, Konzept Kap. 4), Administrator; später Mitglieder mit Konto die eigenen Daten (D4); Auftragsverarbeiter Supabase |
| Drittland | kein Speicherort außerhalb der EU; Zugriff von Supabase aus den USA nur über Standardvertragsklauseln (siehe [Dienstleister](dienstleister.md)) |
| Löschfrist | Konzept 3.3: nach Austritt Reduktion auf das steuerlich Nötige, dann Anonymisierung (D2); abgelehnte und zurückgezogene Aufnahmeanträge nach 6 Monaten |
| Tabellen | `mitglieder` |

### 2. Vorstandsämter

| | |
|---|---|
| Zweck | Nachweis der Besetzung (Satzung § 7), Rechte in der App nach Amt |
| Rechtsgrundlage | Art. 6 Abs. 1 lit. b und c DSGVO (Satzung, Vereinsregister § 67 BGB) |
| Betroffene | Vorstandsmitglieder |
| Daten | Amt, gewählt/hinzugewählt, Amtszeit |
| Empfänger | Vorstand, Administrator; Namen der Vertreter öffentlich im Impressum (§ 5 DDG) |
| Löschfrist | dauerhaft (Vereinsgeschichte, Entlastung) |
| Tabellen | `aemter`; Impressum: `verein.vertreten_durch` |

### 3. Konten und Anmeldung

| | |
|---|---|
| Zweck | Zugang des Vorstands zur Vereinsverwaltung, Schutz vor Missbrauch |
| Rechtsgrundlage | Art. 6 Abs. 1 lit. b DSGVO (Tätigkeit im Vorstand) und lit. f (Sicherheit) |
| Betroffene | Vorstandsmitglieder mit Konto, Administrator |
| Daten | E-Mail-Adresse, Konto-ID, Zeitpunkte (Einladung, Bestätigung, letzte Anmeldung); Sitzungen (IP-Adresse, Browserkennung); Auth-Protokolle (IP-Adresse, Zeitpunkt, Ereignis); Logs der Edge Function (Zeitpunkt, Status, Fehlercode) |
| Empfänger | Administrator; Verknüpfung Konto ↔ Mitglied auch Vorsitz und stellv. Vorsitz; Auftragsverarbeiter Supabase |
| Löschfrist | Konto bis zum Ende von Amt bzw. Mitgliedschaft (Übergabe-Checkliste); Sitzungen und Auth-Protokolle 90 Tage (bis D2 von Hand, SUPABASE.md); Logs im Supabase-Dashboard nach den Fristen des Free-Plans (wenige Tage) |
| Tabellen | `auth.users`, `auth.sessions`, `auth.refresh_tokens`, `auth.audit_log_entries`, `profile`, `administratoren` |

### 4. Einladungsprotokoll

| | |
|---|---|
| Zweck | Nachweis, wer wen eingeladen hat; Grenze gegen Missbrauch (ADR 0010) |
| Rechtsgrundlage | Art. 6 Abs. 1 lit. f DSGVO |
| Daten | Mitglied, einladende Person, Zeitpunkt |
| Empfänger | Vorsitz, stellv. Vorsitz, Administrator |
| Löschfrist | 2 Jahre, mit dem Mitglied (Konzept 3.3); bis D2 von Hand (SUPABASE.md) |
| Tabellen | `einladungen` |

### 4a. Online-Aufnahmeantrag (M6, ADR 0012)

| | |
|---|---|
| Zweck | Aufnahmeantrag über das öffentliche Formular „Mitglied werden“; Schutz des Formulars vor Missbrauch |
| Rechtsgrundlage | Antrag: Art. 6 Abs. 1 lit. b DSGVO (vorvertraglich); Begrenzung: Art. 6 Abs. 1 lit. f (Schutz vor Missbrauch) |
| Betroffene | volljährige Antragsteller, Ansprechpersonen von Organisationen; Absender des Formulars |
| Daten | wie beim Aufnahmeantrag (Nr. 1, einschließlich Beitrag je Beitragsjahr), dazu „Satzung anerkannt“; SEPA-Lastschriftmandat (Pflicht, ADR 0017: Kontoinhaber, IBAN, Zeitpunkt, Fassung des Mandatstexts, bestätigte Erklärung – keine IP-Adresse); Begrenzung: Hash aus IP-Adresse, Datum und Secret (nicht die Adresse selbst), Zeitpunkt; Logs der Edge Function (Zeitpunkt, Status, Fehlercode) |
| Empfänger | Vorstand, Administrator; Auftragsverarbeiter Supabase |
| Löschfrist | Antrag wie Nr. 1 (abgelehnt/zurückgezogen nach 6 Monaten), das Online-Mandat mit ihm; als Spam verworfen sofort samt Änderungsprotokoll; Hash nach 24 Stunden, spätestens beim nächsten Aufruf des Formulars (kein zeitgesteuerter Job; mit dem Secret ließe sich ein Hash zu einer vermuteten Adresse nachrechnen – deshalb zählt die Löschung); Logs nach den Fristen des Free-Plans |
| Tabellen | `mitglieder`, `mandate`, `mandat_konten`, `intern.beitritt_versuche` |

### 4b. Beiträge (B2, ADR 0013)

| | |
|---|---|
| Zweck | Mitgliedsbeiträge festlegen und einziehen (Satzung § 4 Abs. 8–9, § 5) |
| Rechtsgrundlage | Art. 6 Abs. 1 lit. b DSGVO (Mitgliedschaft, gewählte Zahlweise); Sollstellungen als Buchungsgrundlage zusätzlich lit. c (§ 147 AO); Kontoinhaber, die nicht Mitglied sind: lit. f (Einzug mit ihrem Mandat, ADR 0017) |
| Betroffene | Mitglieder; Kontoinhaber eines Lastschrift-Mandats |
| Daten | gewählter Beitrag, Einzugsmonat, Datum der Erklärung; Ermäßigung bzw. Erlass mit Beitragsjahr, Antrag, Beschluss (Stimmen) und kurzer Angabe der gemeinnützigen Arbeit (≤ 100 Zeichen, keine Angaben zu Einkommen, Gesundheit oder sozialen Umständen); Sollbeträge je Beitragsjahr mit Fälligkeit, Einzug, Storno und Grund; Zahlungen (Eingang, Betrag, Art Überweisung/bar, wer erfasst bzw. storniert hat, Storno-Grund ≤ 200 Zeichen ohne persönliche Umstände; keine Bankverbindung, kein Verwendungszweck); Mahnungen je Beitragsjahr (Datum, Form Brief/E-Mail, Frist, offener Betrag, wer erfasst bzw. storniert hat, Storno-Grund); Mahnschreiben und E-Mail-Text entstehen im Browser und werden nicht gespeichert – versendet wird über das Vereinspostfach und dessen E-Mail-Anbieter bzw. per Post; Lastschrift-Mandate (Mandatsreferenz, Kontoinhaber – auch Personen, die nicht Mitglied sind –, IBAN, Datum und Form der Erteilung, Gültigkeit, letzter Einzug, Ende und Grund, wer erfasst hat) und Vorabinformationen (Betrag, Einzugsmonat, mitgeteilt am, Form); Lastschriftläufe je Monat (Fälligkeit, Nachrichten-ID, erstellt von, gutgeschrieben bzw. verworfen) mit Lastschriften (Mitglied, Sollstellung, Mandat, Betrag, End-to-End-ID, Rückgabe mit Grund; ohne IBAN); die SEPA-Datei `pain.008` mit Kontoinhaber, IBAN und Mandatsreferenz entsteht im Browser des Kassenwarts und wird nicht gespeichert – er lädt sie im Online-Banking hoch; Vorabinformation bei Änderung als E-Mail-Text oder Brief im Browser, versendet über das Vereinspostfach bzw. per Post; Mindestbeiträge, Bankverbindung und Gläubiger-ID des Vereins sowie das Buchungsbudget des Girokontos (freie Buchungen, Zählweise; keine Personendaten); im Buchungsbudget (K3a) sieht der Vorstand in der Kasse die Namen von Mitgliedern ohne Lastschrift-Mandat, deren Einzugsmonat sich verschieben ließe (Zahlweise; nur Anzeige, nicht gespeichert) |
| Empfänger | Vorstand (lesen), Kassenwart, Vorsitz, stellv. Vorsitz, Administrator (bearbeiten; Zahlungen auch die eigene, ADR 0015); Lastschrift-Mandate: Vorstand liest Mandat mit gekürzter IBAN, **vollständige IBAN und Pflege nur der Kassenwart** (ADR 0017); Lastschriftläufe nur der Kassenwart; Kreditinstitut des Vereins (SEPA-Datei, vom Kassenwart im Online-Banking eingereicht) und darüber die Bank des Zahlungspflichtigen; Auftragsverarbeiter Supabase |
| Löschfrist | Beitrag und Ermäßigung wie die Stammdaten nach Austritt; Angabe zur gemeinnützigen Arbeit ein Jahr nach Ende des Beitragsjahres samt Änderungsprotokoll; Sollstellungen und Zahlungen 10 Jahre (§ 147 AO), bei Anonymisierung des Mitglieds mit dem anonymisierten Datensatz (D2); Mahnungen ein Jahr nach Ende des Jahres der Begleichung bzw. des Stornos, nach einem Ausschluss wie die Angaben zum Ende (bis D2 von Hand, SUPABASE.md); IBAN eines Mandats 14 Monate nach dem letzten Einzug bzw. dem Ende des Mandats (Erstattungsfrist 13 Monate), Mandat mit gekürzter IBAN und Vorabinformationen bis zur Anonymisierung des Mitglieds (D2); Lastschriftläufe und Lastschriften 10 Jahre wie Zahlungen (§ 147 AO) – Mandate mit Lastschriften bis dahin anonymisiert statt gelöscht (D2); mit dem Mitglied gelöscht |
| Tabellen | `mindestbeitraege`, `beitraege`, `nachlaesse`, `sollstellungen`, `zahlungen`, `mahnungen`, `verein_intern`, `mandate`, `mandat_konten`, `vorabinformationen`, `lastschrift_laeufe`, `lastschriften`; `intern.mandatsreferenzen_reserviert` (Mandatsreferenz je Mitglied für das gedruckte Formular, mit dem Mitglied gelöscht) |

### 4c. Kasse und Buchführung (K1, ADR 0018)

| | |
|---|---|
| Zweck | Kasse des Vereins führen: Konten, Einnahmen und Ausgaben nach steuerlichem Bereich, Jahresrechnung (Satzung § 7 Abs. 2, § 3) |
| Rechtsgrundlage | Art. 6 Abs. 1 lit. c DSGVO (Aufzeichnungspflichten § 63 Abs. 3, § 147 AO; Rechenschaft des Vorstands § 27 Abs. 3, § 666 BGB); lit. b (Mitgliedschaft, Verträge mit Händlern); lit. f (Spender und andere Dritte) |
| Betroffene | Mitglieder (Beiträge), Dritte als Gegenpartei (Spender, Händler, Firmen), Vorstandsmitglieder (wer erfasst hat); Vorstandsmitglieder und Helfer (auch ohne Mitgliedschaft) mit Auslagen (ADR 0020) |
| Daten | Konten (Girokonto, Barkasse) mit Anfangsbestand und Hinweis „verwahrt vom Kassenwart“ (Amt statt Name); Kategorien (keine Personendaten); Buchungen: Nummer, Datum, Konto, Betrag, Art, Kategorie, Gegenpartei (Name), Text (≤ 140 Zeichen), bei Beiträgen der Bezug zum Mitglied, Storno mit Grund, wer und wann erfasst – keine IBAN, keine Anschrift, **keine Angaben über Kinder und ihre Familien** (auch nicht als Gegenpartei); Belege als Datei (Foto als JPEG neu kodiert ohne Metadaten, oder PDF unverändert – dessen Metadaten wie Autor bleiben, Hinweis an der Upload-Stelle; Inhalt: Händler, Mitglieder, ggf. Dritte) mit Typ, Größe, Prüfsumme, Art (Beleg/Eigenbeleg), wer und wann hochgeladen, ggf. Zurückziehen mit Grund – ohne Originaldateinamen; Neukodieren und Vorschau im Browser des Kassenwarts vor dem Hochladen (bestätigt), Anzeige nur angemeldet über die Speicher-API (keine öffentlichen Links); Eigenbeleg als Druckvorlage im Browser (nicht gespeichert, nur das unterschriebene Foto bzw. PDF); Auslagenersatz (K4): Antrag mit Name bzw. Mitglied, wer erfasst hat, Datum, Betrag, bezahlt bei, Zweck (≤ 140 Zeichen, keine Angaben über Kinder), Kategorie, Beleg (Datei unter `auslagen/`), Erstattungsart, gekürzte IBAN, Freigabe/Ablehnung mit Person und Grund, Rückzug, Erstattung mit Buchung; IBAN und Kontoinhaber getrennt; Zweckbindungen (K5): Bezeichnung (keine Angaben über Kinder, keine Namen von Spendern), Herkunft (Einnahme bzw. Beschluss mit Stimmen), Betrag, Verwendungen (Ausgabe, Betrag), Auflösung mit Grund, bei Spenden Datum und Form der Zustimmung des Spenders; wer angelegt, zugeordnet, gelöst, aufgelöst hat – der Spender selbst nur als Gegenpartei der Buchung; Jahresabschluss (K6): Stand der Jahresrechnung (Bestände, Summen je Kategorie, gebundene Mittel – ohne Gegenparteien), wer und wann abgeschlossen, Antrag auf Wiederöffnen mit Grund und Person, Freigabe mit Person; Export der Buchungen eines Jahres als CSV (mit Gegenparteien) nur für Vorstand und Administrator, lokal beim Nutzer, Hinweis zur Löschung nach der Prüfung; Kassenprüfung (K7): je Jahr Prüfpunkte, Ergebnis, Feststellungen (Freitext), Empfehlung zur Entlastung, wer begonnen und abgeschlossen hat; Prüfvermerke an Buchungen (geprüft, Rückfrage, Antwort mit Freitext, ohne Angaben über Kinder) mit Person und Zeit – lesen Vorstand und Administrator |
| Empfänger | Vorstand und Administrator (lesen; der Schriftwart zugleich als Kassenprüfer); buchen nur der Kassenwart (ADR 0018); Finanzamt und Mitgliederversammlung über die Jahresrechnung (K6, ohne Einzelbuchungen); Auftragsverarbeiter Supabase; Auslagen: lesen Vorstand und Administrator, einreichen jedes Vorstandsmitglied, freigeben jedes andere, erstatten der Kassenwart; **IBAN nur der Kassenwart**. Helfer ohne Konto erhalten die Information nach Art. 13 DSGVO mit dem Papierantrag (Abschnitt „Auslagenersatz“ der Datenschutzerklärung) |
| Löschfrist | Buchungen 10 Jahre ab Ende des Kalenderjahres (§ 147 Abs. 1, 3 und 4 AO), der Name in der Gegenpartei bleibt als Teil des Buchungssatzes bis dahin (Art. 17 Abs. 3 lit. b DSGVO); Belege (Datei und Zeile) 8 Jahre ab Ende des Kalenderjahres (§ 147 Abs. 3 AO), falsche Dateien vorher per „Beleg zurückziehen“ (Vier-Augen-Prinzip, Datei gelöscht, Platzhalter mit Grund bleibt); `erfasst_von_mitglied`, `hochgeladen_von_mitglied` und die Personen beim Zurückziehen mit dem Mitglied geleert (D2); bis zur Sicherung (D3) bleibt das Papieroriginal maßgeblich; Auslagen: erstattet 8 Jahre ab Ende des Kalenderjahres der Erstattung, abgelehnt oder zurückgezogen 1 Jahr (Datei sofort gelöscht), IBAN mit Erstattung, Ablehnung oder Rückzug gelöscht (im Änderungsprotokoll nur gekürzt; der Kontoinhaber steht dort bis zur Löschung des Protokolls, D2); Zweckbindungen 10 Jahre ab Ende des Kalenderjahres der Auflösung bzw. letzten Verwendung, offene nie (D2); Jahresabschlüsse 10 Jahre ab Ende des Kalenderjahres des Abschlusses, die Personen (abgeschlossen, beantragt, freigegeben von) vorher mit dem Mitglied geleert (D2); Kassenprüfungen 10 Jahre ab Ende des Kalenderjahres des Prüfungsabschlusses, Prüfvermerke mit ihrer Buchung; Personen mit dem Mitglied geleert (D2) |
| Tabellen | `konten`, `kategorien`, `buchungen`, `belege`; Speicherbereich `belege` (Supabase Storage, privat); `intern.buchungsnummern` (Zähler, keine Personendaten); `auslagen`, `auslage_konten` (IBAN, nur Kassenwart); `zweckbindungen`, `zweckbindung_verwendungen` (Sicht `zweckbindungen_stand`); `jahresabschluesse` (Funktion `jahresrechnung`); `kassenpruefungen`, `pruefvermerke` |

### 4d. Spender, Spenden und Zuwendungsbestätigungen (S1, S2, ADR 0024, ADR 0025)

| | |
|---|---|
| Zweck | Spenden nachweisen (Mittelverwendung, Zweckbindung) und Zuwendungsbestätigungen nach amtlichem Muster ausstellen, Doppel aufbewahren (§ 50 Abs. 7 EStDV) |
| Rechtsgrundlage | Art. 6 Abs. 1 lit. c DSGVO (Aufzeichnungs- und Nachweispflichten § 63 Abs. 3 und 5, § 147 AO, § 50 EStDV, auch für Zuwendungsbestätigungen) |
| Herkunft und Information | Name und Anschrift meist aus der Überweisung (Kontoauszug) bzw. vom Spender; Information externer Spender nach Art. 14 DSGVO über die öffentliche Datenschutzerklärung (`#/datenschutz`, Abschnitt „Spenden“) und mit der Zuwendungsbestätigung (S2); ohne Anschrift ist eine Benachrichtigung unmöglich (Art. 14 Abs. 5 lit. b) |
| Betroffene | Spender (Mitglieder sowie Personen und Firmen, die keine Mitglieder sind), Vorstandsmitglieder (wer erfasst hat) |
| Daten | Spender: bei Mitgliedern nur die Verknüpfung; extern Art (Person/Organisation), Vor- und Nachname bzw. Organisation, Anschrift (nur für eine Bestätigung nötig), Hinweis (≤ 200 Zeichen) – keine E-Mail, kein Telefon, keine Bankdaten, keine Angaben über Kinder; Spenden: Art (Geld/Sach), Betrag bzw. Wert, Datum, Bezug zur Buchung, bei Sachspenden Gegenstand, Wertermittlung, Herkunft, Nachweis (Text, optional Datei unter `spenden/` im Speicherbereich `belege`), Verzicht auf eine Bestätigung, Storno mit Grund, wer und wann erfasst bzw. storniert hat; anonyme Spenden ohne Spender; Bescheide des Finanzamts (Art, Finanzamt, Steuernummer, Datum, Veranlagungszeitraum, Zweck, Ort – keine Personendaten außer wer erfasst hat); Zuwendungsbestätigungen: Nummer, Art, Spender, Jahr, Betrag, Ausstellungsdatum, Unterzeichner (Amt, Mitglied), Doppel (Name und Anschrift des Zuwendenden am Ausstellungstag, Posten mit Datum, Art und Betrag – auch Mitgliedsbeiträge auf Wunsch –, bei Sachzuwendungen Gegenstand, Herkunft, Wertermittlung, Nachweis; Bescheid; Unterzeichner mit Name), wer ausgestellt bzw. storniert hat, Storno mit Grund; Posten mit Verweis auf Spende bzw. Zahlung – keine Bankdaten, keine Angaben über Kinder; Ausgabe nur als Druck bzw. PDF im Browser, kein Versand |
| Empfänger | Vorstand und Administrator (lesen); erfassen nur der Kassenwart (F45); Supabase als Auftragsverarbeiter |
| Löschfrist | Spenden und ihr Nachweis (auch die Datei) 10 Jahre ab Ende des Kalenderjahres der Spende (wie die Buchungen); nicht zugeordnete Dateien unter `spenden/` (abgebrochenes Erfassen) bei der Bereinigung (D2); externe Spender 10 Jahre nach ihrer letzten Spende, ohne Spende nach 1 Jahr; bei Mitgliedern folgt die Anonymisierung dem Mitglied (D2); wer angelegt, erfasst, storniert hat, wird mit dem Mitglied geleert; Zuwendungsbestätigungen mit Doppel und Posten (auch stornierte) 10 Jahre ab Ende des Kalenderjahres der Ausstellung (F52), das Doppel bleibt bis dahin auch bei der Anonymisierung unverändert (Art. 17 Abs. 3 lit. b DSGVO), der Spender lässt sich bis dahin nicht löschen |
| Tabellen | `spender`, `spenden`; Dateien `belege/spenden/`; `steuerbescheide`, `zuwendungsbestaetigungen`, `zuwendungsbestaetigung_posten`; `intern.bestaetigung_nummern` (Zähler, keine Personendaten) |

### 4e. Förderwünsche und Projekte (F1, F2, ADR 0026, 0027)

| | |
|---|---|
| Zweck | Förderwünsche der Kita und aus dem Verein beraten und beschließen (§ 2 Abs. 2, § 7 Abs. 5 und 7), Mittelverwendung nachweisen |
| Rechtsgrundlage | Art. 6 Abs. 1 lit. b DSGVO (Vorstandsarbeit nach der Satzung) und lit. c (Nachweis der Mittelverwendung, § 63 Abs. 3 AO) |
| Betroffene | Vorstandsmitglieder (wer erfasst, entschieden, Ausgaben zugeordnet, umgesetzt gemeldet, abgerechnet oder zurückgenommen hat); Gegenparteien der zugeordneten Buchungen nur über die Kasse |
| Daten | Titel, Beschreibung, Kategorie, Herkunft (Kita oder Verein), Beträge, Stand, Beschluss (Datum, Verfahren, Stimmenzahlen ohne Namen, Fundstelle), Grund; Projekt: Erhöhungen mit Beschluss, zugeordnete Ausgaben (Verweis auf die Buchung), umgesetzt mit kurzer Angabe, Kurzbericht der Abrechnung, Grund einer Rücknahme; wer erfasst und entschieden hat (Mitglied) – **keine Angaben über Kinder** (Hinweis an den Freitextfeldern; Kosten für einzelne Kinder anonym im Teilhabe-Fonds, 4f) |
| Empfänger | Vorstand und Administrator (lesen); erfassen und Beschlüsse eintragen jedes Vorstandsmitglied (F53), Ausgaben zuordnen und abrechnen nur der Kassenwart (F57); Supabase als Auftragsverarbeiter |
| Löschfrist | beschlossene Wünsche 10 Jahre ab Ende des Kalenderjahres des Beschlusses, Projekte mit Ausgaben und Erhöhungen ab der Abrechnung; abgelehnte und zurückgezogene 2 Jahre ab Ende des Kalenderjahres der Entscheidung; offene nie (D2) |
| Tabellen | `foerderwuensche`, `projekt_ausgaben`, `projekt_erhoehungen` |

### 4f. Teilhabe-Fonds (F3, ADR 0028)

| | |
|---|---|
| Zweck | Kosten für Kinder übernehmen, deren Familien sie nicht tragen können (§ 2 Abs. 3), und die Verwendung nachweisen |
| Rechtsgrundlage | Art. 6 Abs. 1 lit. b DSGVO (Vorstandsarbeit nach der Satzung) und lit. c (Nachweis der Mittelverwendung, § 63 Abs. 3 AO) |
| Betroffene | Vorstandsmitglieder (wer zugesagt, bezahlt eingetragen, zurückgezogen, einen Rahmen erfasst hat); **keine Kinder oder Familien** – es gibt kein Feld für Namen, Gruppe oder Geburtsdatum; gezahlt wird nur an Kita oder Veranstalter (F64) |
| Daten | Tag und Art des Angebots, kurzer Anlass (bis 80 Zeichen, Hinweis „keine Namen, keine Gruppe, keine Initialen“), Anzahl der Kinder, Betrag, ganz/teilweise, Tag der Anfrage der Kita, Stand, Verweis auf die Ausgabe, Grund; Rahmen je Jahr mit Beschluss (Stimmenzahlen ohne Namen, Fundstelle); Vordruck „Bestätigung der Kita-Leitung“ ohne Namen als Beleg |
| Empfänger | nur der Vorstand (lesen; zusagen und Rahmen jedes Vorstandsmitglied, als bezahlt eintragen nur der Kassenwart); der Administrator sieht nur Summen in der Mittelverwendung; Supabase als Auftragsverarbeiter |
| Löschfrist | bezahlte 10 Jahre ab Ende des Kalenderjahres der Ausgabe; zurückgezogene 1 Jahr ab Ende des Jahres des Angebots; Rahmen 10 Jahre (D2) |
| Tabellen | `kostenuebernahmen`, `teilhabe_rahmen` |

### 5. Änderungsprotokoll

| | |
|---|---|
| Zweck | Nachvollziehbarkeit von Änderungen (Kassenprüfung, Entlastung, Integrität, Art. 5 Abs. 2 DSGVO) |
| Rechtsgrundlage | Art. 6 Abs. 1 lit. f DSGVO |
| Daten | geänderte Tabelle und Felder (alte und neue Werte), Konto (nur im SQL Editor lesbar) bzw. Datenbankrolle, Mitglied der ändernden Person, Zeitpunkt, betroffenes Mitglied |
| Empfänger | nach Amt (ADR 0011): Vorstand für Mitglieder, Ämter, Verein und Beiträge (Mindestbeiträge, Beiträge, Nachlässe, Sollstellungen, Zahlungen, Mahnungen, Bankverbindung des Vereins, Lastschrift-Mandate und Vorabinformationen); Kassenwart für die Konten der Mandate (IBAN dort nur gekürzt, ADR 0017) und die Lastschriftläufe; Vorstand und Administrator für die Kasse (Konten der Kasse, Kategorien, Buchungen mit Gegenpartei und Text, ADR 0018); Vorsitz/Stellv./Admin für Anmeldekonten (`profile`); Administratoren für den Rest |
| Löschfrist | 2 Jahre; Einträge gelöschter oder anonymisierter Mitglieder mit diesen (Konzept 3.3); die Angabe der gemeinnützigen Arbeit bei Nachlässen ein Jahr nach Ende des Beitragsjahres (ADR 0013); bis D2 von Hand (SUPABASE.md) |
| Tabellen | `audit_log` |

### 6. E-Mail-Versand (Einladungen, Anmeldelinks)

| | |
|---|---|
| Zweck | Anmeldung ohne Passwort |
| Rechtsgrundlage | Art. 6 Abs. 1 lit. b DSGVO |
| Daten | E-Mail-Adresse, Inhalt (Link) |
| Empfänger | WEB.DE (Postfach des Vereins, SMTP) – Bewertung siehe [Dienstleister](dienstleister.md) |
| Löschfrist | Beim Versand per SMTP legt WEB.DE in der Regel keine Kopie im Gesendet-Ordner ab – prüfen; falls doch, regelmäßig leeren (Vorschlag: 6 Monate) |

### 7. Bereitstellung der App (GitHub Pages)

| | |
|---|---|
| Zweck | Ausliefern der Web-App |
| Rechtsgrundlage | Art. 6 Abs. 1 lit. f DSGVO |
| Betroffene | alle, die die App aufrufen |
| Daten | IP-Adresse, Zeitpunkt, aufgerufene Seite, Browserkennung (Protokolle von GitHub) |
| Empfänger | GitHub, Inc. (USA) – nach eigenen Angaben unter dem EU-US Data Privacy Framework zertifiziert (prüfen, siehe [Dienstleister](dienstleister.md)) |
| Löschfrist | nach den Fristen von GitHub |

## Technische und organisatorische Maßnahmen (Art. 32 DSGVO)

- **Zugriff nach Amt** in der Datenbank erzwungen (Row Level Security auf jeder Tabelle, mit Tests je Rolle, ADR 0006,
  0009); keine frei setzbaren Rollen; Administrator nur per SQL.
- **Anmeldung** nur per Einladung, ohne Passwort (Link per E-Mail, eine Stunde gültig); Selbstregistrierung aus.
- **Verschlüsselung** bei der Übertragung (HTTPS, SMTP mit STARTTLS); Speicherung bei Supabase verschlüsselt.
- **Speicherort EU** (Frankfurt); Auftragsverarbeitungsvertrag mit Supabase.
- **Änderungsprotokoll** jeder Änderung, über die App unveränderlich (ADR 0011).
- **Keine Tracker, Cookies oder externen Ressourcen** in der App; Content-Security-Policy.
- **Geheimnisse** (Datenbank-Passwort, `service_role`-Schlüssel, SMTP-Passwort) nur in GitHub- bzw. Supabase-Secrets und
  im versiegelten Notfallumschlag ([Übergabe](../dev/UEBERGABE.md)); Zwei-Faktor-Anmeldung für GitHub und Supabase.
- **Vertraulichkeit:** Jedes Vorstandsmitglied unterschreibt die [Verpflichtung](verpflichtung-vertraulichkeit.md).
- **Datensparsamkeit:** keine Daten über Kinder (Konzept 3.5); nur Felder, die für Satzungszwecke nötig sind.
- **Sicherung:** folgt mit D3 (verschlüsselt).
