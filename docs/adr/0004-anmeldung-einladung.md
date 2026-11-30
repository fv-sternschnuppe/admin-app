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
- **Verfahren „token_hash“:** Der Link in der Mail führt direkt in die App
  (`{{ .SiteURL }}#/anmelden/link?token_hash=…&type=email|invite`); die App entfernt den Token sofort aus Adresse und
  Verlauf und löst ihn erst nach einem Klick auf „Jetzt anmelden“ mit `verifyOtp` ein. Gegenüber dem impliziten
  Verfahren (Zugangs-Token im URL-Fragment) bleiben keine Token im Browserverlauf, Mail-Scanner, die Links vorab
  öffnen, verbrauchen den Link nicht, und untergeschobene Sitzungen sind ausgeschlossen
  (`detectSessionInUrl: false`). Gegenüber PKCE funktioniert der Link auch, wenn er am PC angefordert und am Handy
  geöffnet wird. Selbstregistrierung ist aus (`[auth] enable_signup = false`); der E-Mail-Anbieter bleibt an
  (`[auth.email] enable_signup = true` – heißt in der CLI so, schaltet aber nur die Anmeldung per E-Mail ein).
- **Abmelden nur auf dem Gerät** (`signOut({ scope: 'local' })`); andere Geräte bleiben angemeldet. Die Sitzung
  bleibt im Browser gespeichert, bis man abmeldet – auf gemeinsam genutzten Geräten abmelden (Hinweis in G7).
- **Keine Auskunft, ob eine Adresse eingeladen ist – in der Oberfläche:** Die App zeigt nach dem Anfordern immer
  dieselbe Bestätigung, auch bei der Sendesperre je Konto (60 s). Wer eingeladen ist, die Einladung aber noch nicht
  angenommen hat, bekommt ebenfalls keinen Anmeldelink – erst die Einladung annehmen.
- **Restrisiko:** Die Auth-API von Supabase selbst unterscheidet (Antwortcode und Laufzeit), und der anon-Key ist
  öffentlich. Wer die API direkt aufruft, kann also prüfen, ob eine Adresse ein Konto hat. Für die wenigen
  Vorstandskonten akzeptiert; **vor Konten für Mitglieder (D4) neu bewerten**, z. B. Anforderung über eine Edge
  Function mit einheitlicher Antwort und Antwortzeit.
- **Missbrauch des Versands:** Je Konto höchstens eine Mail pro Minute; zusätzlich im Dashboard eine niedrige
  Grenze für Mails pro Stunde, damit das web.de-Postfach nicht wegen Spam-Verdachts gesperrt wird.
