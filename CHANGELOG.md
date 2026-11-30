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

### Behoben

- Vorstand & Konten: Bei unbesetzten Ämtern erklärt ein Hinweis, wie weitere Vorstandsmitglieder dazukommen (vorher gab es dann keinen Knopf und keine Erklärung).
- Impressum und Datenschutz zeigen ohne Anmeldung nicht mehr den App-Rahmen mit Navigation.
