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

## Nachtrag 2026-11-30 (Umsetzung G4)

- **Versand über das Postfach des Vereins** `fv.sternschnuppe@web.de` (SMTP `smtp.web.de`, Port 587, STARTTLS) statt
  Brevo: Ein Dienst wie Brevo darf nicht im Namen einer @web.de-Adresse senden (Absenderprüfung von web.de, Mails
  landen im Spam oder werden abgewiesen). Für wenige Anmeldelinks reicht web.de; für Rundmails an alle Mitglieder (V7)
  ggf. eigene Domain. Das Postfach-Passwort steht nur im Supabase-Dashboard und im Notfallumschlag.
- **Nur Magic Link.** Die Anmeldung mit Passwort entfällt vorerst (Backlog): Sie bräuchte zusätzlich „Passwort
  festlegen/vergessen“; für wenige Ehrenamtliche ist der Link einfacher.
- **Einladung zunächst im Supabase-Dashboard** (Authentication → Users → Invite user) durch den Administrator. Die
  Einladung in der App (Edge Function `einladen`) kommt mit G5, weil erst die Ämter festlegen, wer einladen darf.
- **Implizites Verfahren** (Token im URL-Fragment) statt PKCE: Der Link funktioniert dadurch auch, wenn er am PC
  angefordert und am Handy geöffnet wird. supabase-js liest das Fragment beim Start und entfernt es. Selbstregistrierung
  ist aus (`[auth] enable_signup = false`); der E-Mail-Anbieter bleibt an (`[auth.email] enable_signup = true` – heißt in
  der CLI so, schaltet aber nur die Anmeldung per E-Mail ein).
- **Keine Auskunft, ob eine Adresse eingeladen ist:** Die App zeigt nach dem Anfordern immer dieselbe Bestätigung.
  Wer eingeladen ist, die Einladung aber noch nicht angenommen hat, bekommt ebenfalls keinen Anmeldelink – erst die
  Einladung annehmen.
