# ADR 0002: Supabase als Backend (EU, Free Tier)

- **Status:** Angenommen (2026-11-29)
- **Datum:** 2026-11-29

## Kontext

Mitgliederdaten, Buchungen und Belege müssen zentral, geräteübergreifend und mit Zugriffsschutz gespeichert werden.
Ein eigener Server soll vermieden werden, der Betrieb soll kostenlos sein.

## Entscheidung

Supabase (Free Tier, Region Frankfurt) für Postgres, Auth, Storage und Edge Functions. Schema ausschließlich über
Migrationen (`supabase/migrations/`), lokale Entwicklung und CI mit `supabase start`, Tests mit pgTAP.

## Begründung

- Postgres mit Row Level Security erlaubt Berechtigungen direkt an den Daten (ADR 0006).
- Auth, Storage und Functions aus einer Hand; Free Tier reicht für die Größe des Vereins.
- Open Source, lokal lauffähig, Daten exportierbar (`pg_dump`) – kein Lock-in.

## Konsequenzen

- **Pausierung nach 7 Tagen Inaktivität** → wöchentlicher Keep-alive-Workflow.
- **Keine herunterladbaren Backups im Free Tier** → eigene verschlüsselte Sicherung (Roadmap D3).
- **E-Mail-Versand der Auth** nur mit eigenem SMTP-Dienst praxistauglich.
- Grenzen (500 MB DB, 1 GB Storage) im Blick behalten; Belege verkleinern.

## Datenschutz & Sicherheit

AVV (DPA) mit Supabase abschließen und unter `docs/datenschutz/` dokumentieren. `service_role`-Key nur in Edge
Functions bzw. GitHub-Secrets, nie im Frontend. Administration anfangs nur durch den Kassenwart mit Zwei-Faktor-
Anmeldung und versiegeltem Notfallzugang beim Vorsitz ([Konzept 10.1](../KONZEPT.md#101-folgen-aus-f10-ein-administrator)).
