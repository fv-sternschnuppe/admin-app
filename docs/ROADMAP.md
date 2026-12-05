# Vereinsverwaltung – Roadmap in kleinen Schritten

Die Ziele aus dem [Konzept](KONZEPT.md) sind hier in **kleine, einzeln prüfbare Schritte** zerlegt. Nach jedem Schritt
ist die App lauffähig und auf GitHub Pages veröffentlicht. Erledigte Schritte sind mit ✅ markiert.

## Regeln für jeden Schritt

Es gelten die Regeln aus [AGENTS.md](../AGENTS.md) (ein Schritt = ein PR, Tests, Doku im selben PR, Mockup vor
Oberfläche, Datenschutz). Hier nur, was die Roadmap betrifft:

- **Spalte „Prüfen“:** wie man das Ergebnis selbst ausprobiert – ohne Entwicklerwissen, wo möglich direkt in der
  veröffentlichten App mit den fiktiven Testdaten.
- **🎨 = Mockup zuerst:** Der Schritt beginnt mit einem Mockup-PR unter `docs/mockups/`; umgesetzt wird nach Freigabe.
- **Nummern bleiben:** Präfix je Phase (G Grundlage, M Mitglieder, B Beiträge, K Kasse, S Spenden, F Förderung,
  V Versammlungen/Vorstand, D Datenschutz & Betrieb, Q Qualität). Geteilte Schritte bekommen Ziffern (`M3a`, `M3b`),
  verschobene Teile wandern mit Nummer ins [Backlog](#backlog).
- **Reihenfolge:** Phasen bauen aufeinander auf; innerhalb einer Phase ist die Reihenfolge eine Empfehlung.

---

## Phase 0 – Konzept ✅ (dieser Stand)

| Nr. | Schritt | Inhalt | Prüfen |
|---|---|---|---|
| K0 ✅ | Konzept & Regeln | `docs/KONZEPT.md`, `docs/ROADMAP.md`, `AGENTS.md`, ADRs, Satzung als Markdown, Prüf-Agenten | Fragen F1–F10 entschieden, ADRs angenommen (2026-11-29) |

---

## Phase 1 – Grundlage: leere App, Anmeldung, Rollen

Ziel: Der Vorstand kann sich in der veröffentlichten App anmelden und sieht je nach Amt einen eigenen Startbildschirm.

| Nr. | Schritt | Inhalt | Prüfen |
|---|---|---|---|
| G1 ✅ | Projektgerüst & Pages | Vite + Preact + Signals, ESLint, `tsc` (JSDoc), Vitest, Playwright, `npm test`; CI wie raci-app; Deploy auf GitHub Pages; Seite „Förderverein Sternschnuppe – Verwaltung“ mit Version | `https://fv-sternschnuppe.github.io/admin-app/` zeigt die Seite; CI grün |
| G2 ✅ | Design & App-Rahmen | Mockup [`g2-app-rahmen.html`](mockups/g2-app-rahmen.html) (freigegeben): Kopfzeile, Navigation (Desktop links, mobil unten), Startseite mit Kacheln, hell/dunkel, Druckansicht; danach Umsetzung mit Design-Tokens und Hash-Routing (leere Seiten je Bereich) | Mockup ansehen; App auf Handy und PC öffnen, Bereiche anklicken |
| G3 ✅ | Supabase-Grundlage | `supabase/` mit `config.toml`, erste Migration (Tabelle `verein`), lokales Supabase in CI, pgTAP-Grundtest, Workflow „DB ausrollen“, Keep-alive-Workflow, Supabase-Projekt in Frankfurt angelegt, Doku `docs/dev/SUPABASE.md`, Übergabe- und Notfall-Checkliste `docs/dev/UEBERGABE.md` (2FA, versiegelter Notfallzugang beim Vorsitz; Konzept 10.1) | App zeigt Vereinsname aus der Datenbank; Keep-alive-Lauf in Actions grün |
| G4 ✅ | Anmeldung | Magic Link, Abmelden, Selbstregistrierung aus, Versand über das web.de-Postfach des Vereins, deutsche Vorlagen für Einladung und Anmeldelink, Konto nur per Einladung (zunächst im Supabase-Dashboard), Bereiche nur nach Anmeldung, Anmeldeseite nach Mockup G2 | Testkonto im Dashboard einladen, „Einladung annehmen“, abmelden, Anmeldelink anfordern, öffnen, „Jetzt anmelden“ → angemeldet; fremde Adresse bekommt keine Mail |
| G5a ✅ | Mitglieder, Ämter, Konten (Datenbank) | Tabellen `mitglieder` (Grunddaten), `aemter` (Amt, Art, von, bis), `profile` (Konto ↔ Mitglied), `administratoren`; Hilfsfunktionen in `intern` (`hat_amt`, `ist_vorstand`, `ist_admin`), Policies nach Konzept Kap. 4, Satzungsregeln § 7 Abs. 1 (nur Mitglieder, Austritt beendet Ämter fest, jedes Amt einmal, jede Person ein Amt), Ein-/Austritt nur Vorsitz/Stellv./Admin, Spaltenrechte; pgTAP-Tests je Rolle; `rls_ueberall` erweitert (Policy je Tabelle, Views mit `security_invoker`, keine `security definer` in `public`); ADR 0009; Ersteinrichtung per SQL in `docs/dev/SUPABASE.md` | `supabase test db` grün; nach dem Ausrollen Ersteinrichtung per SQL |
| G5b ✅ | Person und Amt in der App | Kopfzeile mit Name und Amt (Mockup G2), Startseite je Rolle (Vorstand, Administrator, Mitglied ohne Amt, Konto ohne Mitglied); Verwaltungsbereiche nur für Vorstand und Administrator (Navigation; Daten schützt RLS) | Mit Testkonten „Kassenwart“ und „Mitglied“ anmelden: unterschiedliche Startseiten |
| G5c 🎨 ✅ | Einladen in der App | Mockup [`g5c-einladen.html`](mockups/g5c-einladen.html) (freigegeben); Edge Function `einladen` (nur Vorstand/Admin, Eingabeprüfung, Rate-Limit), legt Konto an und verknüpft es mit dem Mitglied – nur für Mitglieder ohne bestehende Verknüpfung (sonst könnte über eine geänderte E-Mail-Adresse ein fremdes Postfach das Konto eines Amtsträgers erhalten); ADR | Als Vorsitz ein Mitglied einladen, Einladung kommt an, Verknüpfung stimmt |
| G6 ✅ | Änderungsprotokoll | Tabelle `audit_log` mit Trigger auf allen fachlichen Tabellen (wer, wann, was – nur geänderte Felder), unveränderlich, Lesen nach Tabelle und Amt; ADR 0011. Die Ansicht „Verlauf“ kommt mit der Detailseite in M2 | `supabase test db` grün; nach dem Ausrollen im SQL Editor ein Mitglied ändern → `select * from audit_log order by id desc` zeigt die Änderung |
| G7 ✅ | Datenschutz-Grundlagen | Impressum und Datenschutzerklärung in der App (u. a. Sitzung im Browser, Hinweis „auf gemeinsam genutzten Geräten abmelden“), `docs/datenschutz/` (Verarbeitungsverzeichnis inkl. Auth-Konten und -Logs, Versand über web.de – AVV bzw. Bewertung FreeMail; Löschen der Konten ausgeschiedener Vorstandsmitglieder; Datenschutzhinweise für Mitglieder, Verpflichtung auf Vertraulichkeit), AVV mit Supabase dokumentiert | Seiten in der App aufrufbar; Dokumente im Vorstand abgestimmt |

**Ergebnis Phase 1:** Leere, aber sichere App: Anmeldung, Rollen nach Amt, Protokoll, Datenschutz-Basis.

---

## Phase 2 – Mitglieder (§ 4)

Ziel: Die Mitgliederliste wird nur noch in der App geführt.

| Nr. | Schritt | Inhalt | Prüfen |
|---|---|---|---|
| M1 ✅ | Satzungsregeln Mitgliedschaft | `js/regeln/mitgliedschaft.js`: Statusübergänge, `kuendigungWirksamZum`, Stimmrecht, Ende eines Amts mit Mitgliedschaft – reine Funktionen mit Tests | `npm run test:unit`; Testfälle lesen sich wie die Satzung |
| M2a ✅ | Mitglieder: weitere Grunddaten (Datenbank) | Mockup [`m2-mitglieder.html`](mockups/m2-mitglieder.html) (freigegeben); Spalten Anschrift, Telefon, Ansprechperson, volljährig mit Prüfungen und pgTAP-Tests je Rolle; ADR 0009 Nachtrag | `supabase test db` grün |
| M2b 🎨 ✅ | Mitgliederliste & Detail (Oberfläche) | Liste mit Suche/Filter (Status, stimmberechtigt), Detailseite mit „Verlauf“ (aus G6), Anlegen/Bearbeiten (natürliche/juristische Person), Pflichtfelder, Prüfungen – nach Mockup M2 | Testmitglied anlegen, suchen, bearbeiten; Mitglied ohne Rolle sieht die Liste nicht |
| M3a ✅ | Aufnahme (Datenbank) | Mockup [`m3-aufnahme.html`](mockups/m3-aufnahme.html) (freigegeben); Status und Angaben zu Antrag, Beschluss, Aushändigung; Übergänge per Trigger (M1), Eintritt erst mit der Aushändigung, kein Amt für Antragsteller; pgTAP | `supabase test db` grün |
| M3b 🎨 ✅ | Aufnahme (Oberfläche) | Antrag erfassen → Vorstandsentscheidung (Annahme/Ablehnung mit Datum) → Aufnahmebestätigung drucken (PDF über Druck) → „ausgehändigt am“ macht die Mitgliedschaft wirksam | Antrag durchspielen bis „aktiv“; Bestätigung als PDF |
| M4a ✅ | Austritt & Ende (Regeln, Datenbank) | Mockup [`m4-austritt.html`](mockups/m4-austritt.html) (freigegeben); Zweidrittelmehrheit als Regel; Kündigung, Ausschluss, Tod/Erlöschen in der Datenbank, Austrittsdatum aus dem Status, Ämter enden mit; pgTAP | `supabase test db` grün |
| M4b ✅ | Austritt & Ende (Oberfläche) | Kündigung erfassen (Form, Eingang) mit berechnetem Wirksamkeitsdatum, Kündigungsbestätigung, Ausschluss mit Stimmen, Tod/Erlöschen, Hinweis zum Jahreswechsel; ab 1.1. „ausgetreten“ aus dem Datum (der Status bleibt „gekündigt“, alle Auswertungen nutzen das Datum); Entscheidungen F16–F19 | Kündigung am 4.12. → wirksam zum 31.12. Folgejahr angezeigt |
| M6a ✅ | Online-Beitritt (Datenbank, Edge Function) | [ADR 0012](adr/0012-online-beitritt.md); Spalte `satzung_anerkannt`, Prüfbedingung für Online-Anträge, Datenbankfunktion `beitritt_anlegen` mit Begrenzung (`intern.beitritt_versuche`), „Online“ nur über das Formular, Edge Function `beitreten` (öffentlich, Prüfungen, verstecktes Feld, Mindestzeit, Begrenzung, Dubletten ohne Auskunft), Spam verwerfen durch jedes Vorstandsmitglied mit Protokoll ohne Angaben; pgTAP und Unit-Tests | `supabase test db` grün; Aufruf gegen lokales Supabase legt Antrag als „beantragt“/„Online“ an |
| M6b 🎨 ✅ | Online-Beitritt (Oberfläche) | Mockup [`m6-beitreten.html`](mockups/m6-beitreten.html) (freigegeben); öffentliche Seite `#/beitreten`, Verweis auf der Anmeldeseite, Datenschutzhinweise ohne Anmeldung, Form „Online“ und „ungeprüft“ in der Aufnahme, Spam verwerfen mit Rückfrage (nur offensichtlicher Spam, sonst ablehnen); Datenschutzhinweise und -erklärung zum Formular (IP-Hash, 24 Stunden, keine Bestätigungs-Mail); vor dem Freischalten `BEITRITT_SALZ`, `ERLAUBTE_URSPRUENGE` und `ABSENDER_STELLE` am Projekt setzen; vorerst keine E-Mail an den Vorstand | Formular ausfüllen → Antrag erscheint in der Aufnahme |

**Ergebnis Phase 2:** Mitgliederverwaltung vollständig nach § 4.

---

## Phase 3 – Beiträge (§ 4 Abs. 8–9, § 5)

| Nr. | Schritt | Inhalt | Prüfen |
|---|---|---|---|
| B1 ✅ | Regeln Beitrag | `js/regeln/beitrag.js`: Beitragsjahr ab Beitrittsmonat, Fälligkeit, Mindestbeitrag zum Beginn des Beitragsjahres, Gültigkeit, Rückstand, Ausschlussreife (> 6 Monate trotz Mahnung), Beitrag bis zum Ende der Mitgliedschaft (F25: kein Verzicht nach Kündigung); Entscheidungen F23–F26 | Unit-Tests |
| B2a ✅ | Beiträge (Datenbank) | [ADR 0013](adr/0013-beitraege.md); Tabellen `mindestbeitraege`, `beitraege`, `nachlaesse`, `sollstellungen` mit RLS je Amt, Prüfungen nach § 4 Abs. 9 und § 5 (wie `js/regeln/beitrag.js`), Sollstellung nur passend zum Sollbetrag; `js/daten/beitraege.js`; pgTAP | `supabase test db` grün |
| B2b ✅ | Beiträge & monatlicher Beitragslauf (Oberfläche) | Mockup [`b2-beitraege.html`](mockups/b2-beitraege.html) (freigegeben); `js/ui/beitraege.jsx`; Bereich „Beiträge“ mit Mindestbeitrag und Einzügen je Monat, Beitragslauf mit Sollstellung, Beitrag/Einzugsmonat und Ermäßigung am Mitglied | Beitragslauf März 2027 → nur Mitglieder mit Einzugsmonat März |
| B2c ✅ | Beitrag im Aufnahmeantrag | Mockup [`b2c-beitrag-antrag.html`](mockups/b2c-beitrag-antrag.html) (freigegeben); [ADR 0014](adr/0014-beitrag-im-antrag.md): Spalte `mitglieder.antrag_beitrag`, Übernahme in `beitraege` mit der Aushändigung, `beitreten` mit Feld `beitrag`, Mindestbeitrag für `anon` lesbar; Pflichtfeld „Beitrag je Beitragsjahr“ (≥ Mindestbeitrag, kein Einzugsmonat) im öffentlichen Formular und beim Erfassen eines Antrags, Anzeige im Antrag, Übernahme mit der Aufnahme | Online-Antrag mit 24 € → nach Aushändigung Beitrag 24 €, Einzug im Beitrittsmonat |
| B3a ✅ | Zahlungen (Datenbank) | [ADR 0015](adr/0015-zahlungen.md); Tabelle `zahlungen` mit RLS je Amt (gegen Sollstellung, höchstens offen mit Sperre je Sollstellung, Eingang nicht in der Zukunft, Storno mit Grund, auch die eigene Zahlung), Sollstellung erst nach Storno ihrer Zahlungen stornierbar, Verlauf für den Vorstand; Regel `beitragsstand`; `js/daten/zahlungen.js`; pgTAP | `supabase test db` grün |
| B3b ✅ | Zahlungen erfassen (Oberfläche) | Mockup [`b3-zahlungen.html`](mockups/b3-zahlungen.html) (freigegeben); `js/ui/zahlungen.jsx`; Reiter „Zahlungen“ in „Beiträge“ (offen/bezahlt, Summen), Zahlung erfassen und stornieren, Stand und Zahlungen am Mitglied | Zahlung buchen → Mitglied „bezahlt“ |
| B4a ✅ | Mahnungen (Datenbank) | [ADR 0016](adr/0016-mahnungen.md); Tabelle `mahnungen` je Beitragsjahr (gegen gültige Sollstellung mit offenem Betrag, frühestens 4 Wochen nach Einzug, nicht in der Zukunft, Schreiben stimmig, Storno mit Grund), `verein_intern` mit IBAN des Vereins (Prüfziffer, nur Vorstand; vorgezogen aus B5); Regeln `mahnbarAb`, `ausschlussMoeglichAb`; `js/daten/mahnungen.js`; pgTAP | `supabase test db` grün |
| B4b ✅ | Mahnung (Oberfläche) | Mockup [`b4-mahnung.html`](mockups/b4-mahnung.html) (umgesetzt); Reiter „Mahnungen“, Mahnung erstellen (Brief, E-Mail-Text), als gemahnt eintragen, Hinweis „Ausschluss möglich“ am Mitglied | Rückständiges Testmitglied erscheint nach Stichtag |
| B5a ✅ | Lastschrift-Mandate (Datenbank) | [ADR 0017](adr/0017-lastschrift.md); `verein_intern.glaeubiger_id` (Prüfziffer), `mandate` (Vorstand liest, gekürzte IBAN) und `mandat_konten` (IBAN nur Kassenwart), Mandatsreferenz `FVS-JJJJ-NNNN`, `vorabinformationen`, Änderungsprotokoll ohne IBAN; Regeln (Gläubiger-ID, Vorabinformation, Mandat erloschen, erster Einzug), `js/daten/mandate.js`; pgTAP | `supabase test db` grün; Vorsitz liest keine IBAN |
| B5b ✅ | Bankverbindung und Mandate (Oberfläche) | Mockup [`b5-lastschrift.html`](mockups/b5-lastschrift.html) S1–S5, S10, S15–S19: Einstellungen → Verein (Bankverbindung, Gläubiger-ID), Mandat am Mitglied, Mandatsformular drucken, Mandat erfassen und beenden | Papier-Mandat für ein Testmitglied erfassen; IBAN nur als Kassenwart vollständig |
| B5c ✅ | Online-Mandat im Beitrittsformular | Mockup S11–S14: Pflichtfelder Kontoinhaber, IBAN, Mandat in `beitreten` und `beitritt_anlegen`, Mandat in der Aufnahme, Mandatsreferenz und erster Einzug mit der Aushändigung, Aufnahmebestätigung als Vorabinformation | Online-Antrag mit Test-IBAN, Aufnahme, Bestätigung zeigt Referenz |
| B5d ✅ | Lastschriftläufe und SEPA-Datei | Mockup S6–S9: Läufe je Monat (nur Kassenwart), Datei `pain.008.001.08` im Browser, „Einzug gutgeschrieben“ → Zahlungen Art Lastschrift, Rücklastschrift, Vorabinformation bei Änderung | Beitragslauf eines Monats als Kassenwart: Prüfliste, „SEPA-Datei erstellen“, Datei gegen das XSD `pain.008.001.08` prüfen und im Online-Banking (Testzugang) hochladen, ohne freizugeben; nach dem Einzug „Einzug gutgeschrieben“, Rücklastschrift erfassen |

---

## Phase 4 – Kasse (§ 3, § 7)

| Nr. | Schritt | Inhalt | Prüfen |
|---|---|---|---|
| K1a ✅ | Konten & Buchungen: Datenbank | ADR 0018: `konten` (genau Giro und Bar, Anfangsbestand, Stichtag), `kategorien` mit steuerlichem Bereich, `buchungen` (Betrag mit Vorzeichen, Nummer je Geschäftsjahr, unveränderlich, Storno als Gegenbuchung, Umbuchung), Funktionen nur Kassenwart, Regeln `js/regeln/kasse.js`, `js/daten/kasse.js` | pgTAP je Rolle; Vorsitz bucht nicht, Kassenwart ändert keine Buchung |
| K1b ✅ | Konten & Buchungen: Oberfläche | nach Mockup K1 S1–S5, S7, S8: Kasse mit Kontoständen, Liste mit Filter und Summen, Buchung erfassen, Umbuchung, Storno, Konten & Kategorien, Lesesicht, mobil | Einnahme und Ausgabe buchen, Kontostand stimmt; Storno zeigt beide Buchungen |
| K1c ✅ | Buchungen aus Zahlungen | Mockup K1 S6: Zahlung (Überweisung, bar) bucht automatisch, Storno bucht zurück, „Einzug gutgeschrieben“ als eine Sammelbuchung, Rücklastschrift als Ausgabe | Zahlung als Vorsitz erfassen → Buchung in der Kasse; Lauf gutschreiben → eine Buchung |
| K2a ✅ | Belege: Datenbank und Storage | ADR 0019: privater Bucket `belege` mit Policies, Tabelle `belege` (unveränderlich, Prüfsumme), `buchen` mit Belegen, `beleg_anhaengen`, Beleg zurückziehen mit Vier-Augen-Prinzip (Pflicht bei Ausgaben folgt mit K2b); `js/daten/belege.js` (Datei prüfen, Bild verkleinern ohne Metadaten, hochladen, herunterladen) | pgTAP je Rolle: Datei muss existieren, nur Kassenwart lädt hoch, Zurückziehen nur mit Freigabe einer anderen Person |
| K2b ✅ | Belege: Oberfläche | Pflicht bei Ausgaben einschalten; Beleg im Dialog „Buchung erfassen“ (auch Kamera, Bild neu kodiert), Belege in der Buchungsansicht mit Vorschau, „Beleg nachreichen“, „Beleg zurückziehen“ (Antrag, Freigabe), „Beleg fehlt“ in der Liste, Druckvorlage Eigenbeleg; CSP `blob:` | Beleg mit Handy fotografieren und anhängen; als Schriftwart ansehen |
| K3a ✅ | Buchungsbudget | Buchungen auf dem Girokonto je Monat zählen (gebucht + geplante Einzüge aus dem Beitragslauf), Warnung vor Überschreiten der freien Buchungen (einstellbar, 50), Vorschlag zum Verschieben von Einzugsmonaten – braucht keine Bankdatei | Monat mit 48 Buchungen + 5 geplanten Einzügen → Warnung |
| K3b | Kontoauszug-Import | CSV der Skatbank einlesen, Dubletten erkennen, Zuordnung Beitrag/Mitglied vorschlagen. **Voraussetzung:** Beispiel-CSV aus dem Vereinskonto liegt vor (nur Kopfzeile und Aufbau übernehmen, Inhalte fiktiv mit Test-IBANs nachbauen); sonst K4 oder Phase 5 vorziehen | Nachgebauten Beispiel-Auszug importieren; zweiter Import erzeugt keine Dubletten |
| K4a ✅ | Auslagenersatz: Datenbank | ADR 0020: `auslagen` (Stand über Zeitpunkte, unveränderlich bis auf die Übergänge), `auslage_konten` (IBAN nur Kassenwart, gelöscht nach der Erstattung), Funktionen einreichen, zurückziehen, freigeben, ablehnen, erstatten (bucht die Ausgabe mit dem Beleg), Bucket-Präfix `auslagen/`; `js/regeln/auslagen.js`, `js/daten/auslagen.js` | pgTAP: eigener und selbst erfasster Antrag kann nicht freigegeben werden, jedes andere Amt schon; Erstattung nur Kassenwart, IBAN danach weg |
| K4b ✅ | Auslagenersatz: Oberfläche | nach Mockup [K4](mockups/k4-auslagen.html) (freigegeben): Reiter „Auslagen“, Einreichen mit Beleg, Freigabe/Ablehnung, Erstatten, Meine Auslagen | Als Stellvertretung einreichen, als Vorsitz freigeben, als Kassenwart erstatten – Buchung mit Beleg erscheint |
| K5a ✅ | Zweckbindung: Datenbank | ADR 0021: `zweckbindungen` (Spende an Einnahme, Beschluss mit Stimmen, Auflösung mit Grund), `zweckbindung_verwendungen` (Ausgabe ganz oder teilweise), Funktionen anlegen, zuordnen, lösen, auflösen (Kassenwart); `js/regeln/zweckbindung.js` (Rest, gebunden, frei, Frist), `js/daten/zweckbindung.js` | pgTAP: Bindung nicht über die Spende, Verwendung nicht über den Rest, Storno gibt frei, nur Kassenwart schreibt |
| K5b 🎨 ✅ | Zweckbindung: Oberfläche | nach Mockup [K5](mockups/k5-zweckbindung.html): Reiter „Zweckbindungen“ mit gebunden/frei verfügbar, Bindung anlegen, ansehen, Ausgabe zuordnen, auflösen; „aus Zweckbindung“ beim Buchen | Zweckgebundene Spende → „gebunden“ sinkt bei passender Ausgabe |
| K6a ✅ | Jahresabschluss: Datenbank | ADR 0022: `jahresabschluesse` (Stand der Rechnung, Wiederöffnen mit Antrag und Freigabe), Funktionen `jahresrechnung`, abschließen (Kassenwart, Endbestände bestätigt, Belege vollständig), wiederöffnen (Freigabe Vorsitz/Stellvertretung); Sperre für Buchungen, Belege, Zweckbindungen, Konten im abgeschlossenen Jahr; `js/regeln/jahresabschluss.js`, `js/daten/jahresabschluss.js` (CSV) | pgTAP: Buchung, Zahlung, Beleg mit Datum im abgeschlossenen Jahr abgelehnt, Storno im offenen Jahr möglich; abschließen nur Kassenwart mit passenden Endbeständen; Wiederöffnen nicht durch den Antragsteller |
| K6b 🎨 ✅ | Jahresabschluss: Oberfläche | nach Mockup [K6](mockups/k6-jahresrechnung.html): Reiter „Jahresrechnung“ mit Beständen, Bereichen, gebundenen Mitteln; CSV, Druckansicht A4; Jahr abschließen mit Prüfliste; Wiederöffnen; Hinweis an gesperrten Buchungen | Jahresrechnung 2027 mit Testdaten drucken; gesperrte Buchung lässt sich nicht ändern |
| K7a ✅ | Kassenprüfung: Datenbank | ADR 0023: `kassenpruefungen` (je Jahr: Prüfpunkte, Ergebnis, Empfehlung zur Entlastung), `pruefvermerke` (geprüft, Rückfrage, Antwort – nur anhängen); Funktionen für Kassenprüfer und Kassenwart; kein Wiederöffnen nach der Prüfung; `js/regeln/kassenpruefung.js`, `js/daten/kassenpruefung.js` | pgTAP: Vermerke nur Kassenprüfer, nur im abgeschlossenen Jahr, nicht zu eigenen Buchungen; Antwort nur Kassenwart; Abschluss nur ohne offene Rückfrage; danach kein Wiederöffnen |
| K7b 🎨 ✅ | Kassenprüfung: Oberfläche | nach Mockup [K7](mockups/k7-kassenpruefung.html): Reiter „Kassenprüfung“, Vermerk an der Buchung, Rückfragen beantworten, Prüfung abschließen, Prüfbericht drucken | Als Schriftwart anmelden, Vermerk setzen, Bericht drucken |

---

## Phase 5 – Spenden & Förderung (§ 2)

| Nr. | Schritt | Inhalt | Prüfen |
|---|---|---|---|
| S1a ✅ | Spender & Spenden: Datenbank | ADR 0024: `spender` (Mitglied verknüpft oder extern mit Name und Anschrift), `spenden` (Geld aus Einnahme, auch geteilt; Sach mit Wertermittlung; anonym möglich; Storno mit Grund); Funktionen; kein Storno einer Einnahme mit Spenden; `js/regeln/spenden.js`, `js/daten/spenden.js` | pgTAP: Spende nicht über die Einnahme, nicht aus Mitgliedsbeiträgen; nur berechtigte Ämter schreiben; Sachspende ohne Buchung |
| S1b ✅ | Spender & Spenden: Oberfläche | nach Mockup [S1](mockups/s1-spenden.html): Bereich „Spenden“ mit Liste, offenen Spendeneingängen, Spende erfassen, Spender ansehen und anlegen; Spenden am Mitglied | Spende erfassen, beim Spender sichtbar |
| S2a ✅ | Zuwendungsbestätigungen: Datenbank | ADR 0025: `steuerbescheide` (mit Verlauf, Gültigkeit § 63 Abs. 5 AO), `zuwendungsbestaetigungen` (Nummer `JJJJ-NNN` ohne Lücken, Doppel aus der Datenbank, Storno mit Grund), `zuwendungsbestaetigung_posten` (Spende oder Mitgliedsbeitrag, höchstens eine gültige Bestätigung); Funktionen nur Kassenwart; kein Storno einer bestätigten Spende oder Zahlung; `js/regeln/zuwendung.js` (Betrag in Worten), `js/daten/zuwendung.js` | pgTAP: Nummer läuft weiter, auch nach Storno; keine Bestätigung ohne Anschrift, bei Verzicht, mit abgelaufenem Bescheid; nur Kassenwart schreibt |
| S2b ✅ | Zuwendungsbestätigungen: Oberfläche | nach Mockup [S2](mockups/s2-zuwendungsbestaetigungen.html): Reiter „Bestätigungen“ mit Stand je Spender, Erstellen (Beiträge auf Wunsch, Unterschrift), A4 nach den amtlichen Mustern (Einzel, Sammel mit Anlage, Sach), Doppel, Bescheid unter Einstellungen → Verein | Bestätigung erstellen und als PDF drucken; Nummer läuft weiter |
| S2c ✅ | Zuwendungsbestätigungen am Spender | nach Mockup [S2](mockups/s2-zuwendungsbestaetigungen.html) (S7, S9): Bestätigungen am Spender mit Doppel und Storno, Hinweisblatt bis 300 € (vereinfachter Nachweis) | Bestätigung stornieren, neu erstellen; Hinweisblatt drucken |
| F1a ✅ | Förderwünsche: Datenbank | ADR 0026: `foerderwuensche` (Kategorie nach § 2 Abs. 2, Kita oder Verein, Stand eingereicht → Beratung → beschlossen/abgelehnt/zurückgezogen, Beschluss in Sitzung oder Umlauf mit Prüfung der Mehrheit, beschlossener Betrag, Grund); Funktionen für jedes Vorstandsmitglied; `js/regeln/foerderung.js`, `js/daten/foerderung.js` | pgTAP: kein „beschlossen“ ohne Mehrheit, Umlauf nur mit allen; abgelehnt endgültig; Mitglied ohne Amt liest und schreibt nichts |
| F1b ✅ | Förderwünsche: Oberfläche | nach Mockup [F1](mockups/f1-foerderwuensche.html): Bereich „Förderung“ mit Liste, Kacheln, Wunsch erfassen, ansehen mit Ablauf und Verlauf, Beschluss eintragen, zurückziehen; mobil lesen | Wunsch „Bewegungsbaustelle“ bis „beschlossen“ |
| F2a ✅ | Projekte: Datenbank | ADR 0027: Stände `umgesetzt` und `abgerechnet` am Förderwunsch, `projekt_ausgaben` (Ausgabe ganz oder teilweise, Budget nicht überschreiten), `projekt_erhoehungen` (Beschluss zur Erhöhung), Zweckbindung aus dem Projekt, abrechnen mit Prüfliste, zurücknehmen, `mittelverwendung(jahr)`; `js/regeln/projekte.js`, `js/daten/projekte.js` | pgTAP: Zuordnung nicht über das Budget, nur Kassenwart ordnet zu und rechnet ab, Weiterleitung nur mit Verwendungsbestätigung, Zurücknehmen nicht durch dieselbe Person |
| F2b ✅ | Projekte: Oberfläche | nach Mockup [F2](mockups/f2-projekte.html): Reiter „Projekte“, Projekt ansehen, Ausgabe zuordnen, Erhöhung, umgesetzt, Geld binden, abrechnen, zurücknehmen | Projekt „Bewegungsbaustelle“ mit Ausgaben abrechnen |
| F2c ✅ | Mittelverwendung | nach Mockup [F2](mockups/f2-projekte.html): Reiter „Mittelverwendung“ mit Druckansicht A4, „für Projekt“ beim Buchen, Verwendungsbestätigung als Beleg | Übersicht zeigt Verwendung je Kategorie und Projekt |
| F3a ✅ | Teilhabe-Fonds: Datenbank | ADR 0028: `kostenuebernahmen` (Datum, Art, Anlass, Anzahl der Kinder, Betrag – kein Namensfeld; zugesagt → bezahlt bzw. zurückgezogen), `teilhabe_rahmen` (optionaler Rahmen je Jahr per Beschluss, Erhöhung), Kasse-Kategorie „Teilhabe (§ 2 Abs. 3)“, Beleg-Art `bestaetigung_kita`, Teilhabe in `mittelverwendung(jahr)`; `js/regeln/teilhabe.js`, `js/daten/teilhabe.js` | pgTAP: Zusage nicht über den Rahmen, ohne Rahmen möglich; nur Kassenwart trägt „bezahlt“ ein, nur Teilhabe-Ausgaben; Administrator ohne Amt liest keine Einzelfälle |
| F3b ✅ | Teilhabe-Fonds: Oberfläche | nach Mockup [F3](mockups/f3-teilhabe.html): Reiter „Teilhabe“ mit Rahmen, Liste, Zusage erfassen, als bezahlt eintragen, zurückziehen, Rahmen eintragen; Vordruck „Bestätigung der Kita-Leitung“; Teilhabe in der Mittelverwendung; mobil lesen | Erfassen; es gibt kein Namensfeld |
| F4 | Zugang Kita-Leitung (später, Frage F7) | Rolle `kita`: Wünsche einreichen, Stand sehen | Als Kita anmelden, nur eigene Wünsche sichtbar |

---

## Phase 6 – Vorstand & Mitgliederversammlung (§§ 7–9)

| Nr. | Schritt | Inhalt | Prüfen |
|---|---|---|---|
| V1 ✅ | Regeln Gremien | `js/regeln/gremien.js`: Fristen MV/Vorstand, Q1-Prüfung, 10 %-Verlangen, Beschlussfähigkeit, Mehrheiten je Beschlussart mit Bezugsgröße, Stichentscheid, Amtszeit | Unit-Tests je Paragraph |
| V2 🎨 | Vorstandssitzungen | Termin, Einladung (Frist), Anwesenheit, Beschlussfähigkeit, TOPs, Beschlüsse mit Stimmen, Niederschrift als PDF | Sitzung mit 2 von 4 Anwesenden → „nicht beschlussfähig“ und Hinweis zweite Sitzung |
| V3 | Umlaufbeschluss | Vorschlag an alle Vorstandsmitglieder, Zustimmung zum Verfahren und Abstimmung digital, Dokumentation | Ein Nein zum Verfahren → Umlaufbeschluss nicht möglich |
| V4 🎨 | Mitgliederversammlung vorbereiten | Termin, Fristrechner, Tagesordnung, Einladung (E-Mail/Brief), Versandnachweis, Ergänzungsanträge | MV am 15.03. → Einladung spätestens 15.02. angezeigt |
| V5 | Mitgliederversammlung durchführen | Anwesenheitsliste (mobil), Abstimmungen mit richtiger Mehrheit, Wahlen → Ämter mit Amtszeit, Entlastung, Protokoll | MV mit Testdaten durchspielen; Satzungsänderung ohne angekündigten TOP wird abgelehnt |
| V6 | Ämter & Amtszeiten | Übersicht Vorstand, ablaufende Amtszeiten, Hinzuwahl bei Ausscheiden, Satzungsfassungen mit Historie | Amtszeit läuft ab → Hinweis auf Startseite |
| V7 | E-Mail-Versand | Rundmail an Gruppen (alle, stimmberechtigt, Vorstand) über Edge Function + SMTP, Vorlagen | Testmail an Testgruppe |

---

## Phase 7 – Datenschutz-Funktionen & Betrieb

| Nr. | Schritt | Inhalt | Prüfen |
|---|---|---|---|
| D1 | Auskunft & Export | „Daten eines Mitglieds“ als PDF/JSON (Art. 15/20) | Export für Testmitglied vollständig |
| D2 | Löschkonzept | Fällige Löschungen/Anonymisierungen anzeigen und nach Bestätigung durch den Vorstand ausführen (bis dahin löscht nur der Administrator), Sperrvermerk; beim Austritt Telefon, Volljährigkeit, Ansprechperson und E-Mail leeren (Konzept 3.3); Einträge im Änderungsprotokoll je Mitglied und nach 2 Jahren löschen (spätestens Ende 2028, ADR 0011); Lösch-Sperren des Teilhabe-Fonds gezielt öffnen (ADR 0028) | Ausgetretenes Testmitglied nach Frist → Anonymisierung |
| D3 | Sicherung | Wöchentlicher `pg_dump` + Storage, verschlüsselt, als Artefakt; Anleitung Wiederherstellung (Testplan) | Sicherung in lokales Supabase einspielen |
| D4 | Mitglieder-Selbstauskunft (später, Frage F1) | Konto für Mitglieder: eigene Daten, Beiträge, Bestätigungen, MV-Unterlagen; vorher Restrisiko „Auth-API verrät, ob eine Adresse ein Konto hat“ lösen (ADR 0004 Nachtrag, z. B. Edge Function) | Als Mitglied anmelden, nur eigene Daten |
| D5 | Jahresbericht | Bericht des Vorstands aus Mitgliederzahlen, Mittelverwendung, Jahresrechnung | Bericht 2027 drucken |

---

## Backlog

- M5 Import & Export der Mitglieder (CSV-Import vorhandener Listen, Export, Adressliste/Etiketten) – vorerst nicht benötigt (2026-11-30)
- Anmeldung mit Passwort inkl. „Passwort festlegen/vergessen“ (aus G4 verschoben, ADR 0004 Nachtrag)
- Zweiter Administrator für GitHub und Supabase (Frage F10, Konzept 10.1)
- Veranstaltungen (Helferlisten, Kuchenspenden, Kassenabrechnung Barkasse)
- Gründungs-Checkliste (Eintragung, Finanzamt, Konto)
- PWA/Offline für die Anwesenheitsliste
- Eigene Domain
- PDF-Erzeugung mit Bibliothek statt Druck-CSS (falls Druck nicht reicht)
- E-Mail an das Vereinspostfach bei neuem Online-Antrag (ohne Personendaten; aus M6 verschoben, 2026-12-01)
- Prüfhilfe für `ABSENDER_STELLE`: zeitweise Anzeige der Einträge in `X-Forwarded-For` (per Secret freigeschaltet), um am Projekt die echte Absenderadresse zu bestimmen; bis dahin schützen die Gesamtgrenzen (2026-12-01)

## Verlauf

- 2026-11-29: Konzept und Roadmap angelegt (Phase 0).
- 2026-11-30: M5 (Import & Export) ins Backlog verschoben – vorerst nicht benötigt.
- 2026-11-30: G5c umgesetzt (Einstellungen → Vorstand & Konten, Edge Function `einladen`, ADR 0010).
- 2026-11-30: G5a ausgerollt und eingerichtet, G5b umgesetzt.
- 2026-12-01: M4 geteilt in M4a (Regeln, Datenbank) und M4b (Oberfläche).
- 2026-12-01: M6 geteilt in M6a (Datenbank, Edge Function) und M6b (Oberfläche); ADR 0012.
- 2026-12-01: B2 geteilt in B2a (Datenbank) und B2b (Oberfläche); ADR 0013.
- 2026-12-01: B2c ergänzt – Beitrag im Aufnahmeantrag (Lücke aus M3/M6; Pflichtfeld, Einzugsmonat nicht wählbar).
- 2026-12-01: M3 geteilt in M3a (Datenbank) und M3b (Oberfläche).
- 2026-12-01: M2 geteilt in M2a (Datenbank) und M2b (Oberfläche).
- 2026-12-01: Ansicht „Verlauf“ aus G6 nach M2 verschoben (braucht die Detailseite des Mitglieds).
- 2026-12-02: S1 geteilt in S1a (Datenbank, ADR 0024) und S1b (Oberfläche, Mockup S1).
- 2026-12-03: S2 geteilt in S2a (Datenbank, ADR 0025) und S2b (Oberfläche, Mockup S2).
- 2026-12-03: S2b geteilt in S2b (Reiter „Bestätigungen“, Erstellen, Druck, Bescheid) und S2c (am Spender mit Storno, Hinweisblatt bis 300 €).
- 2026-12-03: F1 geteilt in F1a (Datenbank, ADR 0026) und F1b (Oberfläche, Mockup F1).
- 2026-12-02: K7 geteilt in K7a (Datenbank, ADR 0023) und K7b (Oberfläche, Mockup K7).
- 2026-12-02: K6 geteilt in K6a (Datenbank, ADR 0022) und K6b (Oberfläche, Mockup K6); Entscheidungen F38–F40 zum Mockup K6.
- 2026-12-02: K5 geteilt in K5a (Datenbank, ADR 0021) und K5b (Oberfläche, Mockup K5).
- 2026-12-02: K4 geteilt in K4a (Datenbank, ADR 0020) und K4b (Oberfläche); Entscheidungen F32–F34 zum Mockup K4.
- 2026-11-30: K3 geteilt in K3a Buchungsbudget (ohne Bankdatei) und K3b Kontoauszug-Import (erst mit einer Beispiel-CSV der Skatbank).
- 2026-11-30: G5 vor der Umsetzung geteilt (G5a Datenbank, G5b App, G5c Einladen). Nicht öffentliche Vereinsdaten (Bank, Gläubiger-ID, Finanzamt) erst mit dem Schritt, der sie braucht (B5, S2).
- 2026-11-30: G4 abgeschlossen: Anmeldung in der Produktion eingerichtet (web.de, Vorlagen, Einladung).
- 2026-11-30: G4 lokal umgesetzt; Einladung in der App nach G5, Passwort-Anmeldung ins Backlog.
- 2026-11-30: Supabase-Projekt eingerichtet, Migration ausgerollt, App zeigt den Verein aus der Datenbank – G3 abgeschlossen.
- 2026-11-29: G3 umgesetzt (lokal und CI); das Supabase-Projekt legt der Administrator nach docs/dev/SUPABASE.md an.
- 2026-11-29: G2 umgesetzt (Design-Tokens, App-Rahmen, Navigation, Platzhalter, Anmeldeseiten als Vorschau, Druck-CSS).
- 2026-11-29: G1 umgesetzt (Projektgerüst, CI, Pages).
- 2026-11-29: Beitragsjahr ab Beitrittsmonat statt Kalenderjahr (50 freie Buchungen je Monat), vorbehaltlich MV-Beschluss.
- 2026-11-29: Fragen F1–F10 entschieden, ADRs 0001–0008 angenommen; F10 abweichend: anfangs nur der Kassenwart als Administrator.
