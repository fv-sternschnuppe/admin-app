# ADR 0004: Anmeldung per Magic Link, Konten nur per Einladung

- **Status:** Angenommen (2026-11-29)
- **Datum:** 2026-11-29

## Kontext

Die Nutzer sind wenige Ehrenamtliche (später ggf. Mitglieder). Passwörter werden vergessen; offene Registrierung
wäre ein Risiko.

## Entscheidung

- Anmeldung per **Magic Link** (E-Mail), alternativ E-Mail + Passwort.
- **Selbstregistrierung aus**; Konten legt der Vorstand per Einladung an (Edge Function mit `service_role`).
- Eigener SMTP-Dienst mit Free Tier für Auth-Mails (Anbieter in Schritt G4 festlegen).

## Konsequenzen

- Ohne funktionierenden E-Mail-Versand keine Anmeldung → SMTP ist Voraussetzung für G4.
- Redirect-URL der Auth = GitHub-Pages-Adresse (+ `localhost` für Entwicklung).

## Datenschutz & Sicherheit

SMTP-Anbieter mit Sitz/Verarbeitung in der EU bevorzugen und im Verarbeitungsverzeichnis aufführen.
