# AGENTS.md – Hinweise für KI-Agenten und Menschen

Kompakte Projektregeln für KI-Coding-Agenten (Claude Code, Copilot, Codex u. a.) und Menschen. **Diese Datei ist die
einzige verbindliche Quelle der Regeln;** [CONTRIBUTING.md](CONTRIBUTING.md) beschreibt den Ablauf, die
[Roadmap](docs/ROADMAP.md) nur Schritt-spezifisches – beide verweisen hierher.

## Projekt

**Vereinsverwaltung des Fördervereins Sternschnuppe Wildeshausen** – Web-App für Mitglieder, Beiträge, Kasse, Spenden,
Förderung und Gremienarbeit eines gemeinnützigen Kita-Fördervereins. Statisches Frontend (Vite, Preact, Signals) auf
GitHub Pages, Supabase als Backend (Postgres mit RLS, Auth, Storage, Edge Functions), kostenfreier Betrieb.

Konzept: [docs/KONZEPT.md](docs/KONZEPT.md) · Plan: [docs/ROADMAP.md](docs/ROADMAP.md) ·
Entscheidungen: [docs/adr/](docs/adr/README.md) · Satzung: [docs/satzung/SATZUNG.md](docs/satzung/SATZUNG.md)

## Befehle

Node.js ≥ 22; für Supabase lokal Docker. Anleitung: [docs/dev/SUPABASE.md](docs/dev/SUPABASE.md).

| Zweck | Befehl |
|---|---|
| Abhängigkeiten | `npm ci` |
| Alles prüfen | `npm test` (Lint, Typprüfung, Unit, Build, E2E) |
| Einzeln | `npm run lint` · `npm run typecheck` · `npx vitest run [datei]` · `npm run build && npx playwright test [datei]` |
| Gebaute App ansehen | `npm run build && npm run preview` → `http://localhost:4173/` |
| Entwicklungsserver | `npm run dev` → `http://localhost:5173/` |
| Lokales Supabase | `npm run db:start` (Docker) · `npm run db:env` (schreibt `.env.local`) · `npx supabase db reset` (Migrationen + `seed.sql`) |
| Datenbank-Tests | `npm run db:test` (pgTAP) · `npx supabase db lint --level warning` |
| Neue Migration | `npx supabase migration new <name>` |
| Typen aus der DB | `npx supabase gen types typescript --local > js/daten/db-typen.d.ts` |

**Vor jedem Push:** `npm test` und – bei Änderungen unter `supabase/` – `npx supabase test db` grün.
Chromium ist in Agent-Umgebungen oft vorinstalliert; kein `playwright install` ohne Not.

E2E-Tests bauen selbst (`npm run test:e2e` = `vite build --mode e2e` nach `dist-e2e/` mit `.env.e2e`) und bilden
Supabase mit `page.route` nach (`tests/e2e/supabase.js`, angemeldet mit `angemeldet(page, email, rolle)`, Standard Carla/Kassenwart); einzeln: `npx vite build --mode e2e && npx playwright test <datei>`.
**Lockfile:** npm 10 scheitert beim Neuauflösen (`npm install`) an den Peer-Abhängigkeiten von Vitest
(„Cannot read properties of null (reading 'edgesOut')“). Abhängigkeiten daher mit `npx npm@11 install …` ändern;
`npm ci` funktioniert mit npm 10 (CI).

## Struktur

Gesamtbild: [Konzept, Kap. 6](docs/KONZEPT.md#6-repository-struktur). Neue Ordner oder Module → Tabelle hier ergänzen.

| Pfad | Inhalt |
|---|---|
| `index.html`, `styles.css` | Einstieg, Stile (bindet `css/*.css` in Kaskaden-Ebenen ein) |
| `css/tokens.css` | Design-Tokens hell/dunkel (freigegeben mit Mockup G2) |
| `css/basis.css`, `bausteine.css`, `rahmen.css`, `seiten.css`, `druck.css` | Grundstile, Schaltflächen/Felder/Logo, App-Rahmen mit Navigation (breit/schmal ab 48rem), Seiten, Druck (A4) |
| `js/texte.js` | alle Texte der Oberfläche |
| `js/version.js` | Versionsanzeige (Version aus `package.json`, Commit, Build-Datum über `define` in `vite.config.js`) |
| `js/bereiche.js` | Bereiche der App: Titel, Gruppe, Symbol, Roadmap-Schritt, mobile Navigation |
| `js/route.js` | Hash-Routing: `#/<bereich>`, `#/mitglieder/neu`, `#/mitglieder/<id>[/bearbeiten|/kuendigung|/mandat]`, `#/mitglieder/aufnahme[/neu|/<id>[/bearbeiten|/bestaetigung]]`, `#/beitraege[/lauf/<JJJJ-MM>[/vorab/<sollstellung-id>]|/zahlungen|/mahnungen[/<mitglied-id>]]`, `#/kasse[/konten|/auslagen|/auslage/<id>|/zweckbindungen|/zweckbindung/<id>|/jahresrechnung|/pruefung|/eigenbeleg|/buchung/<id>[/eigenbeleg]]`, `#/spenden[/spender[/<id>]|/bestaetigungen|/bestaetigung/<id>[/doppel]|/hinweisblatt]`, `#/foerderung[/projekte|/mittelverwendung|/teilhabe|/wunsch/<id>]` (Wunsch ab dem Beschluss als Projekt), `#/einstellungen[/verein]`, `#/anmelden`, `#/anmelden/gesendet`, `#/impressum`, `#/datenschutz`, `#/beitreten[/gesendet|/datenschutz]` (öffentlich) |
| `js/zugang.js` | Wer sieht welche Seite: ohne Anmeldung nur Anmeldung, Impressum, Datenschutz, „Mitglied werden“; ohne Verwaltung (Mitglied ohne Amt, Konto ohne Mitglied) nur Übersicht – reine Navigation |
| `js/regeln/` | Satzungsregeln als reine Funktionen: `aemter.js` (aktuelles Amt, Bezeichnungen; § 7 Abs. 1), `mitgliedschaft.js` (Status und Übergänge, Wirksamkeit, Kündigung, Ausschluss mit Zweidrittelmehrheit, Stimmrecht, Amt endet mit Mitgliedschaft; § 4, § 7 Abs. 1), `beitrag.js` (Beitragsjahr, Fälligkeit und Einzug, Mindestbeitrag, Sollbetrag mit Ermäßigung/Erlass, Beitrag bis zum Ende der Mitgliedschaft, Rückstand, Stand je Beitragsjahr, mahnbar ab, Ausschluss möglich ab, Ausschlussreife; § 4 Abs. 3, 5, 9, § 5), `vorstand.js` (Vorstandsbeschluss mit einfacher Mehrheit und Stichentscheid; § 7 Abs. 5), `gremien.js` (Fristen der Einladung zu Vorstand und MV, Ergänzungsantrag, erstes Quartal, 10 %-Verlangen, Drittel-Verlangen im Vorstand, Beschlussfähigkeit und erneute Einberufung, Stichentscheid, Umlauf, Amtszeit und Neuwahl, Einladung bei Schließung der Kita, Ergebnis je Beschlussart mit Bezugsgröße und Mehrheit; § 4 Abs. 4, § 5 Abs. 2, § 7 Abs. 1, 3–5, 7, § 8, § 10), `kasse.js` (Geschäftsjahr, Buchungsnummer, Kontostand, Summen je Bereich und Kategorie, Storno, Barkasse, passende Kategorie, Belegpflicht; § 1 Abs. 4, § 4 Abs. 5, § 7 Abs. 2), `auslagen.js` (Stand eines Antrags auf Auslagenersatz, wer freigibt, zurückzieht, erstattet; § 7 Abs. 8), `zweckbindung.js` (Rest, gebunden, frei verfügbar, verwenden bis, Zuordnung zulässig, Beschluss in Sitzung oder Umlauf, Auflösung; § 2 Abs. 4, § 3 Abs. 2, § 7 Abs. 5 und 7), `jahresabschluss.js` (Datum gesperrt, offen ab, Jahr abschließbar, wiederöffnen möglich, Summen der Jahresrechnung je Bereich, Bestände, gebunden, frei; § 1 Abs. 4, § 7 Abs. 2), `kassenpruefung.js` (Prüfstand je Buchung, offene Rückfragen, Abdeckung der Stichprobe, Vermerk möglich, Prüfung abschließbar, offene Prüfpunkte; § 7 Abs. 1 d, § 9 Abs. 1), `spenden.js` (Einnahme als Spende zulässig, offener Teil, Eingänge ohne Spender, Summen je Jahr und Spender, Name, Anschrift vollständig; § 2 Abs. 2 a, § 5 Abs. 1), `zuwendung.js` (Art der Bestätigung aus den Posten, Spende bzw. Beitrag bestätigbar, bestätigte Zuwendungen, Bescheid gültig bis, Bescheid am Tag, Stand mit Warnung, vereinfachter Nachweis, Betrag in Worten; § 2 Abs. 1, § 2 Abs. 2 a, § 5 Abs. 1), `lastschrift.js` (erster und nächster Einzug, Vorabinformation, Verfall eines Mandats, Bankarbeitstage TARGET2, Termin des Laufs, Hindernisse für die Lastschrift; § 5 Abs. 3), `foerderung.js` (Kategorien a–c, offen, mögliche Schritte, Beschluss passt zum Ergebnis – Sitzung mit Mehrheit, Umlauf mit allen –, Hinweis Beschlussfähigkeit, Summe beschlossen je Jahr, über frei verfügbar; § 2 Abs. 2, § 7 Abs. 4, 5 und 7), `projekte.js` (Projekt aus beschlossenem Wunsch, Budget mit Erhöhungen, ausgegeben, Rest, Anteil, Zuordnung zulässig, Schritte je Stand und Recht, Prüfliste zum Abrechnen, Summen der Mittelverwendung mit Teilhabe, Jahr; § 2 Abs. 2 und 4, § 3 Abs. 2, § 7 Abs. 2 und 5), `teilhabe.js` (Rahmen optional, zugesagt, Rest, im Rahmen, Rahmen löschbar, Schritte je Stand und Recht, Bestätigung der Kita-Leitung fehlt, Summen eines Jahres; § 2 Abs. 3, § 7 Abs. 5) |
| `js/zeit.js` | Datum/Uhrzeit in Europe/Berlin (Begrüßung, Datum, Geschäftsjahr) |
| `js/daten/` | Zugriff auf Supabase: `supabase.js` (Client aus `VITE_SUPABASE_*`), `verein.js` (Stammdaten), `anmeldung.js` (Anmeldelink, Sitzung, keine Auskunft über eingeladene Adressen), `rolle.js` (Vorstand/Administrator/Mitglied/Konto ohne Mitglied für die Anzeige; wer Beiträge pflegt, mahnt, Mahnungen storniert, Mandate pflegt, Förderwünsche pflegt, bucht, prüft (Kassenprüfer), das Zurückziehen eines Belegs freigibt), `konten.js` (Besetzung, Konto-Status, Einladen), `mitglieder.js` (Liste, Filter, Formular prüfen, Speichern, Verlauf), `aufnahme.js` (Anträge, nächster Schritt, Löschfrist, Schritte), `austritt.js` (Stand, mögliche Schritte zum Ende, Kündigungstermin, Mehrheit), `beitritt.js` (Online-Antrag mit Beitrag und Lastschriftmandat prüfen und senden, Spam verwerfen), `beitraege.js` (Mindestbeiträge – der heutige auch ohne Anmeldung –, Beitrag, Ermäßigung, Sollstellungen; Beitragslauf und Einzüge je Monat), `zahlungen.js` (Zahlungen erfassen und stornieren, offene und bezahlte Beiträge mit Stand und Summen), `mahnungen.js` (Mahnliste mit Hinweis „Ausschluss möglich“, Mahnung prüfen, eintragen, stornieren; Bankverbindung des Vereins), `mandate.js` (IBAN und Gläubiger-ID prüfen, gekürzte IBAN, Lastschrift-Mandate laden, erfassen, beenden – vollständige IBAN nur Kassenwart; Mandatsreferenz für das Formular reservieren, Vorabinformation fürs Formular, Hinweise; Bankverbindung laden, prüfen, speichern), `kasse.js` (Konten, Kategorien, Kontostände, Buchungen und Belege je Geschäftsjahr laden, Buchung prüfen, buchen, umbuchen, stornieren, Konten und Kategorien pflegen – buchen nur Kassenwart), `auslagen.js` (Auslagenersatz: Anträge laden, prüfen, einreichen, zurückziehen, freigeben, ablehnen, erstatten; IBAN nur Kassenwart), `zweckbindung.js` (Zweckbindungen mit Stand und Verwendungen laden, alles für die Oberfläche, Anlegen prüfen, bindbarer Betrag einer Spende, offener Teil einer Ausgabe, Vorstand am Tag, anlegen, zuordnen, lösen, auflösen – nur Kassenwart; Einstellung Frist), `jahresabschluss.js` (Jahresrechnung aus der Datenbank, Abschlüsse und abgeschlossene Jahre laden, Offenes vor dem Abschluss, Prüfliste, Endbestände prüfen, abschließen, Wiederöffnen beantragen, zurücknehmen, freigeben; Buchungen eines Jahres als CSV), `kassenpruefung.js` (Prüfung und Vermerke eines Jahres bzw. einer Buchung laden, offene Rückfragen, vermerken, Prüfpunkt, beantworten, Prüfung abschließen, Text prüfen), `spenden.js` (Spender und Spenden laden, Spender und Sachspende prüfen, Spender anlegen, ändern, löschen, Geld- und Sachspende erfassen, stornieren – nur Kassenwart), `zuwendung.js` (Bescheide, Zuwendungsbestätigungen und Posten laden, Bescheid prüfen, erfassen, korrigieren, Bestätigung erstellen und stornieren – nur Kassenwart; Nummer und Doppel aus der Datenbank; eine Bestätigung mit Doppel erst zum Drucken laden), `buchungsbudget.js` (Buchungen des Girokontos je Monat, Schätzung, geplante Einzüge nach Zahlweise, Stand, Vorschlag zum Verschieben, Einstellungen), `belege.js` (Datei an den ersten Bytes prüfen, Zielgröße, Pfad ohne Dateinamen, Prüfsumme, hoch- und herunterladen mit festem Typ, entfernen, Belege laden, nachreichen, zurückziehen), `lastschrift.js` (Lastschriftlauf eines Monats laden, Zahlweise je Beitrag, Lauf anlegen, verwerfen, gutschreiben, Rücklastschrift, Vorabinformation eintragen; SEPA-Datei `pain.008.001.08` im SEPA-Zeichensatz – nur Kassenwart), `foerderung.js` (Förderwünsche und Ämter laden, frei verfügbar, Verlauf, Wunsch und Beschluss prüfen, erfassen, ändern, Beratung, Beschluss eintragen bzw. korrigieren, zurückziehen, löschen – jedes Vorstandsmitglied), `projekte.js` (Projekte mit Budget, Ausgaben und Erhöhungen laden, ein Projekt mit Buchungen und Belegen, zuordenbare Ausgaben, Mittelverwendung je Jahr; Buchungen mit Verwendungsbestätigung, Hinweis „Bestätigung fehlt“; umgesetzt, Erhöhung, Abrechnung und Grund prüfen; zuordnen, lösen, Geld binden, abrechnen – nur Kassenwart –, umgesetzt melden, Erhöhung eintragen bzw. löschen, Abrechnung zurücknehmen – Vorstand), `teilhabe.js` (Kostenübernahmen ohne Namen und Rahmen laden, Ausgaben der Kategorie Teilhabe mit offenem Teil, Buchungen mit Bestätigung der Kita-Leitung; Zusage, Rahmen und Grund prüfen; zusagen, ändern, zurückziehen, Rahmen eintragen bzw. löschen – Vorstand –, als bezahlt eintragen, lösen – nur Kassenwart) |
| `js/ui/` | Oberfläche: `main.js` Einstieg, `app.jsx` Seitenwahl, `core.js` Route und Zustand, `rahmen.jsx` Kopf und Navigation, `seiten.jsx` Übersicht/Platzhalter/Satzung, `anmeldung.jsx`, `einstellungen.jsx` (Vorstand & Konten), `mandate.jsx` (Einstellungen → Verein: Bankverbindung, Gläubiger-ID, Kasten Steuerbegünstigung; Lastschriftmandat am Mitglied mit Hinweisen, erfassen, Kontoverbindung ändern, beenden; Mandatsformular zum Drucken; Mandat im Online-Antrag, Lastschrift in der Aufnahmebestätigung), `mitglieder.jsx` (Liste, Detail mit Verlauf, Anlegen/Bearbeiten), `aufnahme.jsx` (Anträge, Entscheidung, Aufnahmebestätigung – mit Online-Mandat als Vorabinformation –, Aushändigung), `austritt.jsx` (Mitgliedschaft beenden, Kündigungsbestätigung), `beitraege.jsx` (Mindestbeitrag, Einzüge je Monat, Beitragslauf mit Sollstellung, Beitrag und Ermäßigung am Mitglied), `zahlungen.jsx` (Reiter „Zahlungen“: offene und bezahlte Beiträge, Zahlung erfassen und stornieren, Zahlungen am Mitglied), `mahnungen.jsx` (Reiter „Mahnungen“: Rückstände mit Hinweis zum Ausschluss, Mahnung erstellen als Brief oder E-Mail-Text, als gemahnt eintragen, Mahnungen und Hinweis „Ausschluss möglich“ am Mitglied), `kasse.jsx` (Kasse: Kontostände, Buchungen mit Filter und Summen, Buchung erfassen, Umbuchung, Buchung ansehen und stornieren, „Beleg fehlt“, Konten und Kategorien – buchen nur Kassenwart), `auslagen.jsx` (Kasse → Auslagen: offene Anträge, einreichen mit Beleg für sich oder Helfer, ansehen, freigeben, ablehnen, zurückziehen, erstatten; mobil „Meine Auslagen“), `zweckbindungen.jsx` (Kasse → Zweckbindungen: Kontostände, gebunden, frei verfügbar, anlegen aus Spende oder Beschluss, ansehen, Ausgabe zuordnen, lösen, auflösen; „aus Zweckbindung“ beim Buchen, Kachel „frei verfügbar“, Einstellung Frist), `jahresabschluss.jsx` (Kasse → Jahresrechnung: Bestände, Bereiche, gebundene Mittel, CSV, Druckansicht A4, Jahr abschließen mit Prüfliste und Endbeständen – nur Kassenwart –, Wiederöffnen beantragen bzw. freigeben; Hinweis und Schloss an Buchungen abgeschlossener Jahre, Datum im gesperrten Jahr abgelehnt; mobil lesen), `kassenpruefung.jsx` (Kasse → Kassenprüfung: Fortschritt, Prüfpunkte, Stichprobe, Prüfstand je Buchung, „Geprüft“, Prüfung abschließen, Prüfbericht zum Drucken; Prüfvermerke an der Buchung, Rückfrage beantworten, Hinweis auf offene Rückfragen; mobil Rückfragen), `spenden.jsx` (Spenden: Kacheln, Spendeneingänge ohne Spender zuordnen oder anonym, Liste je Jahr, Sachspende erfassen mit optionaler Datei, stornieren; Reiter „Spender“: Liste, ansehen mit Summen je Jahr, anlegen, bearbeiten, löschen; Spenden am Mitglied, „Spende“ an der Buchung – erfassen nur Kassenwart, mobil lesen), `zuwendung.jsx` (Spenden → Bestätigungen: Kacheln, Stand je Spender, Erstellen mit Beiträgen auf Wunsch und Unterschrift; Druck DIN A4 nach den amtlichen Mustern – Einzel, Sammel mit Anlage, Sach – aus dem Doppel, Doppel mit Vermerk; am Spender: Bestätigungen, Doppel, stornieren mit Grund; Hinweisblatt bis 300 €; Einstellungen → Verein: Steuerbegünstigung mit Bescheid erfassen bzw. korrigieren – nur Kassenwart, mobil lesen), `foerderung.jsx` (Förderung → Förderwünsche: Kacheln mit frei verfügbar, Liste mit Filter nach Stand und Jahr, erfassen, bearbeiten, ansehen mit Ablauf und Verlauf, Beratung, Beschluss in Sitzung oder Umlauf eintragen bzw. korrigieren, zurückziehen, löschen – jedes Vorstandsmitglied, mobil lesen), `projekte.jsx` (Förderung → Projekte: Kacheln, Liste mit Budget, ausgegeben, Rest, Filter; Projekt ansehen mit Ablauf, Budget, Zweckbindung, Ausgaben, Beschluss, Erhöhungen, Prüfliste; Ausgabe zuordnen mit Budget-Warnung, lösen, Geld binden, abrechnen – nur Kassenwart –, umgesetzt melden, Erhöhung eintragen bzw. löschen – Vorstand –, Abrechnung zurücknehmen; Reiter und Stand für Förderung; „für Projekt“ beim Buchen; mobil lesen), `mittelverwendung.jsx` (Förderung → Mittelverwendung: Summen je Kategorie, Teilhabe mit Anzahl und Kindern, ohne Projekt, gesamt, Projekte des Jahres, Druckansicht A4 mit Kurzberichten), `teilhabe.jsx` (Förderung → Teilhabe: Kacheln mit Rahmen, übernommen, Rest bzw. frei verfügbar, Hinweis „ohne Namen“, Liste mit Filter und Jahr, Beschlüsse zum Rahmen; Kostenübernahme ansehen, erfassen und ändern ohne Namensfeld, zurückziehen, Rahmen eintragen bzw. erhöhen und löschen – Vorstand –, als bezahlt eintragen, Zahlung lösen – Kassenwart; Vordruck „Bestätigung der Kita-Leitung“ A4; mobil lesen), `buchungsbudget.jsx` (Hinweis in der Kasse, Übersicht der nächsten zwölf Monate und Einstellungen unter „Konten & Kategorien“), `belege.jsx` (Beleg wählen per Kamera oder Datei, Bild neu als JPEG ohne Metadaten, Vorschau bestätigen, hochladen; Belege an der Buchung ansehen, nachreichen – an Ausgaben auch als Verwendungsbestätigung des Trägers bzw. an Teilhabe-Ausgaben als Bestätigung der Kita-Leitung –, zurückziehen mit Freigabe; Druckvorlage Eigenbeleg), `lastschrift.jsx` (SEPA-Lastschrift im Beitragslauf: Prüfliste, Zahlweise, Datei erstellen und herunterladen, Einzug gutgeschrieben, Lauf verwerfen, Rücklastschrift; Vorabinformation bei Änderung als E-Mail-Text oder Brief – nur Kassenwart), `dialog.jsx` (Dialog mit Formular), `brief.jsx` (Brief DIN A4 zum Drucken, auch Mahnschreiben), `beitreten.jsx` (öffentliches Formular „Mitglied werden“ mit Online-Mandat, Datenschutzhinweise), `rechtliches.jsx` (Impressum, Datenschutz), `icons.jsx` |
| `tests/unit/`, `tests/e2e/` | Vitest (Logik, Mindestabdeckung) und Playwright (gegen den Build) |
| `vite.config.js` | Build, Content-Security-Policy (nur Build), Unit-Test-Konfiguration |
| `jsconfig.json`, `tsconfig.logic.json`, `types.d.ts` | Typprüfung; streng (ohne implizites `any`) für `js/*.js`, `js/regeln/`, `js/daten/` |
| `supabase/` | `config.toml`, `migrations/` (Schema, RLS), `tests/` (pgTAP), `templates/` (deutsche Auth-Mails), `functions/` (Edge Functions `einladen`, `beitreten` in Deno-JS ohne Bibliotheken; Regeln in `regeln.js`, mit Vitest getestet) – siehe docs/dev/SUPABASE.md. Hilfsfunktionen für Policies im Schema `intern` (`hat_amt`, `ist_vorstand`, `ist_admin`, `eigenes_mitglied`), nie `security definer` in `public` |
| `scripts/db-env.js` | `.env.local` aus dem lokalen Supabase |
| `scripts/supabase-pruefen.sh` | CI: prüft vor dem Build, ob das Supabase-Projekt aus den Repository-Variablen antwortet |
| `docs/datenschutz/` | Verarbeitungsverzeichnis, Dienstleister/AVV, Datenschutzhinweise für Mitglieder, Verpflichtung auf Vertraulichkeit – bei neuen Verarbeitungen mitpflegen |
| `docs/dev/` | Entwickleranleitungen: `SUPABASE.md`, `UEBERGABE.md` (Notfallzugang, Amtswechsel) |
| `docs/mockups/`, `scripts/mockup-screenshots.js` | Mockups (HTML) und Screenshots (`node scripts/mockup-screenshots.js <datei>`) |
| `.github/workflows/ci.yml` | Prüfungen (Job `check`: Frontend, Job `datenbank`: Migrationen, Lint, pgTAP) und Veröffentlichung auf GitHub Pages (nur `main`) |
| `.github/workflows/db-ausrollen.yml`, `keep-alive.yml` | Migrationen und Edge Functions auf Supabase ausrollen; zweimal wöchentlich Abfrage gegen das Pausieren |

## Konventionen

- **Sprache:** Oberfläche, Kommentare, Dokumentation, Commits und PRs **deutsch**; Bezeichner im Code deutsch für
  Fachbegriffe (`mitglied`, `beitrag`, `buchung`), technische Begriffe dürfen englisch bleiben (ADR 0005).
- **Satzung ist die Fachquelle:** Jede Regel, die aus der Satzung folgt, steht als reine Funktion in `js/regeln/` mit
  JSDoc-Verweis als eigene Zeile `Satzung: § 4 Abs. 3` (nicht als `@see` – tsc lehnt `§` dort ab) und Unit-Test. Keine Satzungslogik in Komponenten oder SQL verstecken,
  ohne dass sie dort ebenfalls getestet und auf den Paragraphen verwiesen ist.
- **Geld in Cent** (`integer`/`bigint`), nie Gleitkomma. Datum ohne Uhrzeit als `date` bzw. `YYYY-MM-DD`; Fristen in
  der Zeitzone `Europe/Berlin`.
- **Logik ohne DOM** in `js/regeln/` und `js/daten/`, Oberfläche in `js/ui/` (wie raci-app).
- **Texte** nur in `js/texte.js`.
- **Design-Tokens** aus `css/tokens.css`, keine Hex-Werte in Komponenten.
- **Kein Vorgriff:** nur umsetzen, was der aktuelle Roadmap-Schritt verlangt.

## Datenschutz & Sicherheit

- **Keine echten Personendaten im Repository** – weder in Tests, Seeds, Screenshots, Mockups noch in Issues/PRs.
  Testdaten sind fiktiv (Kap. „Beispieldaten“ unten).
- **Keine Geheimnisse im Repository.** Der Supabase-`anon`-Key und die Projekt-URL dürfen ins Frontend; der
  `service_role`-Key, SMTP-Zugänge und Sicherungsschlüssel nur als GitHub- bzw. Supabase-Secrets.
- **Row Level Security auf jeder Tabelle** und jedem Storage-Bucket, ab der ersten Migration. Eine neue Tabelle ohne
  Policies und ohne pgTAP-Test (Zugriff *und* Ablehnung je Rolle) wird nicht gemergt. Jede fachliche Tabelle bekommt
  den Trigger `protokoll` (`intern.protokollieren('<id-spalte>')`, Änderungsprotokoll, ADR 0011).
- **Rechte folgen dem Amt** (`aemter` mit Zeitraum, ADR 0009), nicht einer frei setzbaren Rolle; Ausnahme
  `administratoren` für Einrichtung (nur per SQL pflegbar). In Policies `intern.hat_amt(…)`/`intern.ist_vorstand()`
  verwenden, nie pauschal `authenticated`.
- **Vier-Augen-Prinzip** wo die Satzung oder das Konzept es vorsehen (z. B. Auslagen nicht selbst freigeben) – in der
  Datenbank erzwingen, nicht nur in der Oberfläche.
- **Keine Daten über Kinder** (Konzept Kap. 3.5).
- **Keine externen Laufzeit-Ressourcen** (CDNs, Schriften, Tracker) außer Supabase.
- **Edge Functions** prüfen Eingaben (Größe, Format), haben Rate-Limits bei öffentlichen Endpunkten und geben keine
  internen Details in Fehlermeldungen zurück.

## Oberfläche (UI)

- **Erst Mockup, dann Umsetzung:** Vor jeder neuen oder deutlich geänderten Oberfläche (🎨 in der Roadmap) ein Mockup
  unter `docs/mockups/` (statisches HTML mit den Design-Tokens, hell und dunkel, mobil und Desktop, dazu PNG-Screenshots)
  als **eigener PR**. Umgesetzt wird nach Freigabe (Merge).
- **Umsetzung folgt dem Mockup;** Abweichungen erst im Mockup ändern.
- **Barrierearm:** Tastaturbedienung, Labels an allen Feldern, ausreichender Kontrast, keine Information nur über Farbe.
- **Für Ehrenamtliche:** klare Begriffe aus der Satzung, Fristen und Hinweise sichtbar, nichts Wichtiges hinter Menüs.

## Arbeitsweise

- **Arten von PRs:** Schritt (ein Roadmap-Schritt), Mockup, ADR, Roadmap/Backlog, Fix, Qualität. Jeder PR hat genau
  eine Art.
- **Ein Roadmap-Schritt = ein PR.** Richtwert ≤ ca. 600 geänderte Zeilen Produktivcode (JS/JSX/SQL); Tests, Doku,
  Mockups und Lockfiles zählen nicht. Größere Schritte vorher teilen (`M3a`, `M3b`) und in der Roadmap vermerken.
- **Lauffähig nach jedem PR:** `main` baut, alle Tests grün, die veröffentlichte App funktioniert; jeder Schritt nennt
  unter „Prüfen“, wie man das Ergebnis ausprobiert.
- **Migrationen nur vorwärts:** veröffentlichte Migrationen nie ändern, sondern eine neue anlegen.
- **Doku im selben PR:** Konzept, Roadmap (Schritt ✅), ADRs, README, CHANGELOG („Unveröffentlicht“).
- **ADR nötig** bei: neuer Abhängigkeit oder neuem Dienst, neuer Tabelle mit Personendaten, geänderter Berechtigung,
  neuer öffentlicher Schnittstelle (Formular, Edge Function), Abkehr von einer ADR. Nächste freie Nummer, in
  `docs/adr/README.md` eintragen.
- **Satzungsänderungen:** neue Fassung unter `docs/satzung/`, Agent `satzung-pruefer` prüft `js/regeln/` und Konzept.
- **Neue Abhängigkeiten** nur mit Begründung, MIT-kompatible Lizenz, Version fest gepinnt.
- **Commit-Nachrichten und PR-Titel deutsch**, Format `<Art oder Schritt>: <Inhalt>`, z. B. `M2: Mitgliederliste`,
  `Mockup M2: …`, `ADR 0007: …`, `Fix: …`, `Q-Doku: …`.
- **Pull Requests nur auf Nachfrage.** Keine Modellbezeichnungen in Commits, PRs oder Code.
- **Nicht tun:** Tests überspringen oder abschwächen; RLS abschalten oder `service_role` im Frontend verwenden;
  echte Daten in Tests; Änderungen an Deploy-/Sicherungs-Workflows ohne Auftrag.

## Agenten

Spezialisierte Prüf-Agenten liegen unter [`.claude/agents/`](.claude/agents/):

| Agent | Wann |
|---|---|
| `satzung-pruefer` | bei Änderungen an `js/regeln/`, fachlichen Abläufen oder der Satzung |
| `datenschutz-pruefer` | bei neuen/geänderten Tabellen, Policies, Storage, Edge Functions, Exporten |

## Beispieldaten

Fiktiv und durchgehend gleich (Seeds, Tests, Mockups): Vorstand *Anna Beispiel* (Vorsitz), *Ben Muster* (stellv.),
*Carla Kasse* (Kassenwart), *David Schreiber* (Schriftwart/Kassenprüfer); Mitglieder *Familie Sonnenschein*,
*Emil Regenbogen*, *Bäckerei Krümel GmbH* (juristische Person, Ansprechperson *Klara Krümel*), ehemaliges Mitglied
*Rita Regenschirm*, neues Mitglied *Sonja Sonnenschein*; externe Spender *Holger Beispiel* (Lindenweg 3) und
*Autohaus Beispiel GmbH* (Industriestraße 1);
Anschriften wie *Regenbogenweg 7, 27793 Wildeshausen*, Telefon *0000 123456*; Förderwunsch „Bewegungsbaustelle für die
Igelgruppe“. Keine realen Namen, Adressen oder IBANs (für IBANs die offiziellen Test-IBANs verwenden).
