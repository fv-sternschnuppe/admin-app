# Änderungen

## Unveröffentlicht

### Neu

- Konzept, Roadmap, Regeln für Mitwirkende und KI-Agenten, Architekturentscheidungen (Vorschlag), Satzung als Markdown.
- Entscheidungen F1–F10 im Konzept, ADRs 0001–0008 angenommen, MIT-Lizenz.
- Startseite mit Versionsanzeige, Prüfungen in der CI und Veröffentlichung auf GitHub Pages (G1).
- App-Rahmen nach Mockup G2: Farben „Sternschnuppe“ hell/dunkel, Navigation links bzw. unten mit „Mehr“, Platzhalter je Bereich mit Roadmap-Schritt, Anmeldeseiten als Vorschau, Druckstile (G2).
- Supabase-Grundlage: Tabelle `verein` mit RLS und pgTAP-Tests, Datenbank-Prüfung in der CI, Workflows „DB ausrollen“ und „Keep-alive“, Verbindungsstatus mit Vereinsname auf der Übersicht, Anleitungen `docs/dev/SUPABASE.md` und `UEBERGABE.md` (G3).
- CI prüft vor dem Build, ob das Supabase-Projekt erreichbar ist, und meldet Tippfehler in Adresse oder Schlüssel.
- Anmeldung per E-Mail-Link für eingeladene Vorstandsmitglieder, Abmelden, Bereiche nur nach Anmeldung, deutsche Mails für Einladung und Anmeldelink; die App verrät nicht, ob eine Adresse eingeladen ist (G4).
- Datenbank für Mitglieder (Grunddaten), Vorstandsämter mit Amtszeit, Verknüpfung Konto ↔ Mitglied und Administratoren; Rechte nach Amt mit Tests (G5a).
- Kopfzeile mit Name und Amt, Begrüßung mit Vornamen; Verwaltungsbereiche nur für Vorstand und Administrator, Hinweise für Mitglieder ohne Amt und Konten ohne Zuordnung (G5b).
- Einstellungen → Vorstand & Konten: Besetzung der Ämter, Konto-Status, Vorstandsmitglieder in der App einladen (Vorsitz, stellv. Vorsitz, Administrator; G5c). Die E-Mail von Amtsträgern ändern nur Vorsitz, stellv. Vorsitz und Administrator; bestehende Konten verknüpft weiterhin der Administrator.

- Änderungsprotokoll: Jede Änderung an Verein, Mitgliedern, Ämtern, Konten und Administratoren wird mit Konto, Zeitpunkt und geänderten Feldern festgehalten, unveränderlich; lesen nach Amt (G6).
- Impressum und Datenschutzerklärung in der App; Angaben zur Vertretung aus der Datenbank; Datenschutz-Dokumente unter `docs/datenschutz/` (Verarbeitungsverzeichnis, Dienstleister, Hinweise für Mitglieder, Verpflichtung auf Vertraulichkeit) (G7).
- Satzungsregeln zur Mitgliedschaft als getestete Funktionen: Statusübergänge, Wirksamkeit mit Aushändigung, Kündigung zum 31.12. (spätester Eingang 3.12.), Ende je Grund, Stimmrecht, Ende eines Amts mit der Mitgliedschaft; Auslegungen im Konzept Kap. 9 Nr. 7–10 zur Bestätigung durch den Vorstand (M1).
- Mitglieder: Anschrift, Telefon, Ansprechperson (Organisationen) und „volljährig ja/nein“ in der Datenbank mit Prüfungen und Tests je Rolle (M2a).
- Verein → Mitglieder nach Mockup M2: Liste mit Suche und Filtern (Status, stimmberechtigt), Detail mit Kontakt, Stimmrecht und Verlauf aus dem Änderungsprotokoll, Anlegen und Bearbeiten (natürliche Person, Organisation) mit Prüfungen; gesperrte Felder für Ein-/Austritt und die E-Mail von Amtsträgern (M2b).
- Aufnahme in der Datenbank: Status der Mitgliedschaft, Antrag, Beschluss des Vorstands, Aushändigung der Aufnahmebestätigung; erlaubte Übergänge nach der Satzung, Eintritt erst mit der Aushändigung (M3a).
- Mitglieder → Aufnahme nach Mockup M3: Anträge erfassen, Entscheidung des Vorstands (annehmen, ablehnen ohne Begründung, zurückgezogen), Aufnahmebestätigung als Brief zum Drucken, Aushändigung macht zum Mitglied; Zahl offener Anträge an „Mitglieder“ (M3b).
- Entscheidung F15: bestehende Mitglieder legt jedes Vorstandsmitglied direkt als „aktiv“ an.
- Ende der Mitgliedschaft in der Datenbank: Kündigung mit berechnetem Austritt (31.12., ab 4.12. Folgejahr), Ausschluss mit Zweidrittelmehrheit, Tod bzw. Erlöschen; Ämter enden mit; nur Vorsitz, stellv. Vorsitz, Administrator (M4a).
- Mitglied → „Mitgliedschaft beenden“ nach Mockup M4: Kündigung erfassen mit Termin (zu spät → Folgejahr), Kündigungsbestätigung als Brief, Ausschluss mit Ja-/Nein-Stimmen und Zweidrittelmehrheit, Tod bzw. Erlöschen; Hinweis, wenn ein Amt endet; Stand und „stimmberechtigt bis“ in Liste und Detail, Hinweis zum Jahreswechsel. Entscheidungen F16–F19 (M4b).
- Online-Beitritt in der Datenbank: Edge Function `beitreten` (öffentlich, Prüfungen, verstecktes Feld, Mindest-Ausfüllzeit, Begrenzung per gesalzenem Hash, Dubletten ohne Auskunft) und `beitritt_anlegen`; „Online“ nur über das Formular; Spam verwerfen durch jedes Vorstandsmitglied mit Protokoll ohne Angaben (M6a, ADR 0012).
- „Mitglied werden“ nach Mockup M6: öffentliches Formular `#/beitreten` (Person oder Organisation, Prüfungen, Satzung und Datenschutzhinweise bestätigen, verstecktes Feld gegen Bots), Seite „Gesendet“, Datenschutzhinweise ohne Anmeldung, Verweis auf der Anmeldeseite; im Vorstand Form „Online“, Hinweis „ungeprüft“, Uhrzeit des Eingangs und „Als Spam verwerfen“ mit Rückfrage; Datenschutzerklärung ergänzt (M6b).
- Beitragsregeln als getestete Funktionen: Beitragsjahr ab Beitrittsmonat, Fälligkeit im Voraus, Einzug im (verschobenen) Einzugsmonat, Mindestbeitrag zu Beginn des Beitragsjahres, Sollbetrag mit Ermäßigung/Erlass, Beitrag bis zum Ende der Mitgliedschaft, Rückstand und Ausschlussreife; Entscheidungen F23–F26 (B1).
- Beiträge in der Datenbank: Mindestbeitrag nach MV-Beschluss (Zweidrittelmehrheit), Beitrag und Einzugsmonat je Mitglied, Ermäßigung/Erlass mit Vorstandsbeschluss (nie für sich selbst), Sollstellungen genau zum Sollbetrag mit Storno statt Löschen; Regeln aus B1 auch als SQL mit gleichen Testfällen; Beitragslauf und Einzüge je Monat in `js/daten/beitraege.js` (B2a, ADR 0013).
- Bereich „Beiträge“ nach Mockup B2: Mindestbeitrag mit neuem MV-Beschluss (Zweidrittelmehrheit, Gäste zählen nicht; F27), Einzüge je Monat für die nächsten zwölf Monate, Beiträge aller Mitglieder mit Hinweisen (Stundung, Ermäßigung, Beitrag fehlt); Beitragslauf je Monat mit nachzuholenden Beitragsjahren, Sollstellung in einem Schritt und Liste zum Drucken; am Mitglied Beitrag und Einzugsmonat ändern sowie Ermäßigung/Erlass mit Vorstandsbeschluss und Stichentscheid – nie für sich selbst, der Schriftwart sieht nur (B2b).
- Beitrag im Aufnahmeantrag nach Mockup B2c: Pflichtfeld „Beitrag je Beitragsjahr“ im Formular „Mitglied werden“ und beim Erfassen eines Antrags, vorbelegt mit dem Mindestbeitrag, nicht darunter (§ 5 Abs. 1–2), kein Einzugsmonat; Beitrag laut Antrag in der Antragsansicht; mit der Aushändigung der Aufnahmebestätigung automatisch als Beitrag übernommen (Einzug im Beitrittsmonat, „laut Antrag vom …“ am Mitglied); Mindestbeitrag ohne Anmeldung lesbar; Edge Function `beitreten` mit Feld `beitrag`; Datenschutzhinweise und Verarbeitungsverzeichnis ergänzt (B2c, ADR 0014).
- Zahlungen in der Datenbank: Zahlung (Überweisung, bar) gegen eine Sollstellung, Teilzahlungen, höchstens der offene Betrag (auch bei gleichzeitiger Eingabe), Eingang nicht in der Zukunft, Storno mit Grund statt Löschen, auch die eigene Zahlung; Sollstellung erst nach Storno ihrer Zahlungen stornierbar; Verlauf für den Vorstand; Stand je Beitragsjahr (bezahlt, teilweise, offen bis zum Einzug, Rückstand ab Einzug) als getestete Regel; `js/daten/zahlungen.js` (B3a, ADR 0015).
- Beiträge → Zahlungen nach Mockup B3: offene und bezahlte Beiträge mit Soll, bezahlt, offen und Stand (im Rückstand seit …, teilweise bezahlt, bezahlt am …, erlassen), Summen, Kennzahlen (offen, Rückstand seit mehr als drei Monaten, Eingänge im Jahr) und Filter; Zahlung erfassen (vorbelegt mit dem offenen Betrag, Teilzahlung, höchstens offen mit Hinweis auf Spende, Überweisung oder bar); am Mitglied Stand und Zahlungen je Beitragsjahr mit „erfasst von“ und Storno mit Grund; Schriftwart nur lesend; mobil als Karten (B3b).
- Mahnungen in der Datenbank: Mahnung je Beitragsjahr (nur offener Beitrag, frühestens vier Wochen nach dem Einzug, nicht in der Zukunft, Frist nach dem Mahndatum, offener Betrag als Nachweis), ein Schreiben über mehrere Beitragsjahre, Storno mit Grund; Bankverbindung des Vereins in `verein_intern` (nur Vorstand, IBAN mit Prüfziffer, Eintrag bis B5 im SQL Editor); Regeln „mahnbar ab“ und „Ausschluss möglich ab“; Mahnliste in `js/daten/mahnungen.js` (B4a, ADR 0016).

### Behoben

- Druck-Symbol an „Bestätigung drucken“ fehlte (Aufnahme).

- Vorstand & Konten: Bei unbesetzten Ämtern erklärt ein Hinweis, wie weitere Vorstandsmitglieder dazukommen (vorher gab es dann keinen Knopf und keine Erklärung).
- Impressum und Datenschutz zeigen ohne Anmeldung nicht mehr den App-Rahmen mit Navigation.
