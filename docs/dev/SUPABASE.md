# Supabase – Einrichtung und Entwicklung

Backend nach [ADR 0002](../adr/0002-supabase-backend.md): Postgres mit Row Level Security, später Auth, Storage und
Edge Functions. Schema **nur über Migrationen** (`supabase/migrations/`), Tests mit pgTAP (`supabase/tests/`).

## Lokal entwickeln

Voraussetzung: Docker.

```sh
npm run db:start      # lokales Supabase (erster Start lädt Images, einige Minuten)
npm run db:env        # schreibt .env.local mit URL und anon-Key des lokalen Supabase
npm run dev           # App gegen das lokale Supabase, http://localhost:5173/
npm run db:test       # pgTAP-Tests (Zugriff und Ablehnung je Rolle)
npx supabase db reset # Datenbank neu aus den Migrationen (+ seed.sql, falls vorhanden)
npx supabase migration new <name>   # neue Migration anlegen
npx supabase stop     # beenden
```

Nur die Datenbank (schneller, z. B. für Tests): `npx supabase db start`. Weniger Dienste mit API:
`npx supabase start -x studio,imgproxy,storage-api,edge-runtime,logflare,vector,supavisor,mailpit,postgres-meta,realtime`.

Ohne `.env.local` läuft die App „nicht eingerichtet“ (Hinweis auf der Übersicht). Browser-Tests (`npm run test:e2e`)
bauen mit `--mode e2e` und `.env.e2e`; die Supabase-API bilden sie mit `page.route` nach (`tests/e2e/supabase.js`).

## Regeln für Migrationen

- Neue Objekte in `public` bekommen **keine** Standardrechte für `anon`/`authenticated` (erste Migration,
  Test `standardrechte.test.sql`).
- Jede Tabelle: `enable row level security`, Rechte ausdrücklich (`revoke all … from anon, authenticated`, dann nur
  das Nötige `grant`), Policies je Operation, pgTAP-Test für Zugriff **und** Ablehnung je Rolle
  (`supabase/tests/<tabelle>.test.sql`). `rls_ueberall.test.sql` schlägt fehl, sobald eine Tabelle ohne RLS existiert.
- Veröffentlichte Migrationen nie ändern, sondern eine neue anlegen (AGENTS.md).
- Die CI (Job `datenbank`) wendet alle Migrationen auf ein frisches Postgres an, prüft mit `supabase db lint` und
  führt die pgTAP-Tests aus.

## Produktion einrichten (einmalig, Administrator)

Administrator ist anfangs nur der Kassenwart (Konzept 10.1). Nur fiktive Daten in Screenshots oder Issues.

1. **Konto** auf supabase.com anlegen, **Zwei-Faktor-Anmeldung** einschalten (Account → Security),
   Wiederherstellungscodes sichern (für den Notfallzugang, [UEBERGABE.md](UEBERGABE.md)).
2. **Organisation** „Förderverein Sternschnuppe“ (Plan *Free*), **Projekt** `sternschnuppe`,
   Region **Central EU (Frankfurt)**, starkes Datenbank-Passwort (Passwort-Manager).
3. **Auth → Sign In / Providers:** *Allow new users to sign up* **aus** (ADR 0004). Die übrige Auth-Einrichtung
   (SMTP, Redirect-URLs, Mindestlänge für Passwörter 12 wie in `supabase/config.toml`) folgt mit G4.
4. **Werte notieren** (Project Settings):
   - *Project ID / Reference* (General) → `SUPABASE_PROJECT_REF`
   - *Project URL* und *anon / publishable key* (API Keys) → `SUPABASE_URL`, `SUPABASE_ANON_KEY` (öffentlich vorgesehen)
   - Den **`service_role` / secret key nie** in GitHub, Code oder Chat.
5. **Access Token** (Account → Access Tokens, Name „GitHub DB ausrollen“) → `SUPABASE_ACCESS_TOKEN`.
6. **GitHub** (Repository → Settings → Secrets and variables → Actions):

   | Art | Name | Wert |
   |---|---|---|
   | Variable | `SUPABASE_URL` | Project URL, z. B. `https://abcd….supabase.co` (Endung **`.co`**, nicht `.com`) |
   | Variable | `SUPABASE_ANON_KEY` | anon / publishable key |
   | Variable | `SUPABASE_PROJECT_REF` | Project Reference |
   | Secret | `SUPABASE_ACCESS_TOKEN` | Access Token aus Schritt 5 |
   | Secret | `SUPABASE_DB_PASSWORD` | Datenbank-Passwort aus Schritt 2 |

   Empfohlen: Settings → Environments → `produktion` → *Required reviewers* (Freigabe vor jedem Ausrollen – beim Push
   auf `main` wird sonst ohne Probelauf ausgerollt).
7. **Ausrollen:** Actions → „DB ausrollen“ → *Run workflow* mit „Probelauf“ (zeigt die Migrationen), danach ohne
   Probelauf. Danach Actions → „CI“ → *Run workflow* auf `main`, damit die App mit den Variablen neu gebaut wird.
8. **Prüfen:** Die CI prüft vor jedem Build mit `scripts/supabase-pruefen.sh`, ob das Projekt antwortet, und bricht
   bei falscher Adresse, abgelehntem Schlüssel oder fehlender Tabelle mit einer Meldung ab (Schritt
   „Supabase-Verbindung prüfen“). Danach: Die Übersicht der App zeigt „Datenbank: Verbunden: Förderverein Sternschnuppe Wildeshausen, …“.
   Actions → „Keep-alive“ → *Run workflow* ist grün.
9. **AVV:** Auftragsverarbeitungsvertrag (DPA) mit Supabase abschließen (Organization → Legal Documents) und unter
   `docs/datenschutz/` vermerken (Schritt G7).

## Betrieb

- **Keep-alive** (`.github/workflows/keep-alive.yml`): Montag und Donnerstag eine Leseabfrage, damit das Projekt im
  Free-Plan nicht nach 7 Tagen pausiert. Schlägt er fehl, im Supabase-Dashboard prüfen, ob das Projekt pausiert ist
  (*Restore project*).
- **DB ausrollen** (`.github/workflows/db-ausrollen.yml`): bei neuen Migrationen auf `main` automatisch, sonst von Hand.
  Neue Frontend-Funktionen, die eine neue Migration brauchen, erst nach erfolgreichem Ausrollen nutzen.
- **Sicherung:** folgt mit Schritt D3 (verschlüsselt). Bis dahin enthält die Datenbank nur die öffentlichen Vereinsdaten.
