# ADR 0003: Hosting auf GitHub Pages aus einem öffentlichen Repository

- **Status:** Angenommen (2026-11-29)
- **Datum:** 2026-11-29

## Kontext

GitHub Pages ist für Organisationen im Free-Plan nur aus **öffentlichen** Repositories verfügbar.

## Entscheidung

Das Repository ist öffentlich; die CI baut und veröffentlicht `dist/` auf GitHub Pages, sobald alle Prüfungen auf
`main` grün sind (wie raci-app).

## Begründung

Kostenlos, kein Server, automatisches HTTPS, Deployment direkt aus der CI.

## Konsequenzen

- **Der Code ist öffentlich** – Sicherheit darf nie davon abhängen, dass Code geheim ist; sie liegt in RLS und Auth.
- **Keine Daten, Geheimnisse oder echten Namen** im Repository, in Issues, PRs, Artefakten oder Screenshots.
- Artefakte öffentlicher Repos sind für angemeldete GitHub-Nutzer abrufbar → Sicherungen nur verschlüsselt.

## Datenschutz & Sicherheit

Siehe AGENTS.md, Abschnitt „Datenschutz & Sicherheit“.
