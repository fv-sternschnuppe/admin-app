# Mitarbeiten

**Die Regeln stehen verbindlich in [AGENTS.md](AGENTS.md)** – für Menschen wie für KI-Agenten; hier steht nur der Ablauf.

## Voraussetzungen (ab Schritt G1/G3)

- Node.js 22 LTS
- Docker (für das lokale Supabase)
- Zugang zum GitHub-Repository; für das Ausrollen zusätzlich Zugang zum Supabase-Projekt (nur Administratoren)

## Ablauf

1. **Thema wählen:** nächster offener Schritt der [Roadmap](docs/ROADMAP.md) oder ein Issue.
2. **Bei 🎨-Schritten zuerst das Mockup** als eigenen PR (`docs/mockups/`), Umsetzung nach Freigabe.
3. **Branch** von `main` anlegen.
4. **Umsetzen** nach [AGENTS.md](AGENTS.md); bei fachlichen Regeln den Agenten `satzung-pruefer`, bei Datenbank und
   Personendaten `datenschutz-pruefer` laufen lassen.
5. **Prüfen:** `npm test`, bei `supabase/`-Änderungen `npx supabase test db`.
6. **Pull Request** nach `main` mit der Vorlage; die CI prüft alles, nach Merge wird automatisch veröffentlicht.
7. **Abnahme:** Ein Vorstandsmitglied probiert den Schritt nach „Prüfen“ in der veröffentlichten App aus.
