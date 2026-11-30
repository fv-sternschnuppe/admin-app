# Vereinsverwaltung – Förderverein Sternschnuppe Wildeshausen

Web-App für die Verwaltung des gemeinnützigen Fördervereins des Kindergartens Sternschnuppe: Mitglieder, Beiträge,
Kasse, Spenden und Zuwendungsbestätigungen, Förderung der Kita sowie Vorstand und Mitgliederversammlung – nach der
[Satzung](docs/satzung/SATZUNG.md), datenschutzgerecht und **kostenfrei betrieben** (GitHub Pages + Supabase Free Tier).

> **Stand:** Anmeldung und Rollen nach Amt (Schritte G4/G5 der [Roadmap](docs/ROADMAP.md)); Einladen in der App (G5c); als Nächstes Änderungsprotokoll (G6).

| Dokument | Inhalt |
|---|---|
| [Konzept](docs/KONZEPT.md) | Ziele, fachliches Modell, Datenschutz, Rollen, Architektur, Betrieb, entschiedene Fragen |
| [Roadmap](docs/ROADMAP.md) | kleine, einzeln prüfbare Schritte bis zum Ziel |
| [ADRs](docs/adr/README.md) | Architekturentscheidungen mit Begründung |
| [AGENTS.md](AGENTS.md) | verbindliche Regeln für Mitwirkende und KI-Agenten |
| [CONTRIBUTING.md](CONTRIBUTING.md) | Ablauf für Beiträge |
| [Mockups](docs/mockups/README.md) | Entwürfe der Oberfläche vor der Umsetzung |

## Starten

Lokal (Node.js ≥ 22):

```sh
npm ci           # einmalig
npm run dev      # Entwicklungsserver, http://localhost:5173/
npm run build    # Build nach dist/
npm run preview  # gebaute App ansehen, http://localhost:4173/
npm test         # Lint, Typprüfung, Unit-Tests, Build, Browser-Tests
npm run db:start # lokales Supabase (Docker), dann npm run db:env – siehe docs/dev/SUPABASE.md
```

Auf `main` veröffentlicht die CI die App auf GitHub Pages, sobald alle Prüfungen grün sind
(einmalig: *Settings → Pages → Source: „GitHub Actions“*).

## Technik

[Vite](https://vite.dev) · [Preact](https://preactjs.com) mit Signals · JavaScript mit JSDoc · [Supabase](https://supabase.com)
(Postgres mit Row Level Security, Auth, Storage, Edge Functions; Region Frankfurt) · GitHub Actions · GitHub Pages.
Technische Vorlage: [method-commons/raci-app](https://github.com/method-commons/raci-app); Organisation von Repository
und Vorgehen nach [runnelhq/runnel](https://github.com/runnelhq/runnel).

## Lizenz

[MIT](LICENSE) – © 2026 Förderverein Sternschnuppe Wildeshausen.
