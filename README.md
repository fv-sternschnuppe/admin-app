# Vereinsverwaltung – Förderverein Sternschnuppe Wildeshausen

Web-App für die Verwaltung des gemeinnützigen Fördervereins des Kindergartens Sternschnuppe: Mitglieder, Beiträge,
Kasse, Spenden und Zuwendungsbestätigungen, Förderung der Kita sowie Vorstand und Mitgliederversammlung – nach der
[Satzung](docs/satzung/SATZUNG.md), datenschutzgerecht und **kostenfrei betrieben** (GitHub Pages + Supabase Free Tier).

> **Stand:** Konzept abgestimmt, Entscheidungen angenommen. Es gibt noch keinen lauffähigen Code; der erste Schritt ist G1 der [Roadmap](docs/ROADMAP.md).

| Dokument | Inhalt |
|---|---|
| [Konzept](docs/KONZEPT.md) | Ziele, fachliches Modell, Datenschutz, Rollen, Architektur, Betrieb, entschiedene Fragen |
| [Roadmap](docs/ROADMAP.md) | kleine, einzeln prüfbare Schritte bis zum Ziel |
| [ADRs](docs/adr/README.md) | Architekturentscheidungen mit Begründung |
| [AGENTS.md](AGENTS.md) | verbindliche Regeln für Mitwirkende und KI-Agenten |
| [CONTRIBUTING.md](CONTRIBUTING.md) | Ablauf für Beiträge |
| [Mockups](docs/mockups/README.md) | Entwürfe der Oberfläche vor der Umsetzung |

## Technik

[Vite](https://vite.dev) · [Preact](https://preactjs.com) mit Signals · JavaScript mit JSDoc · [Supabase](https://supabase.com)
(Postgres mit Row Level Security, Auth, Storage, Edge Functions; Region Frankfurt) · GitHub Actions · GitHub Pages.
Technische Vorlage: [method-commons/raci-app](https://github.com/method-commons/raci-app); Organisation von Repository
und Vorgehen nach [runnelhq/runnel](https://github.com/runnelhq/runnel).

## Lizenz

[MIT](LICENSE) – © 2026 Förderverein Sternschnuppe Wildeshausen.
