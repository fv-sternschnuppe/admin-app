# ADR 0006: Berechtigungen aus Ämtern, erzwungen per Row Level Security

- **Status:** Angenommen (2026-11-29)
- **Datum:** 2026-11-29

## Kontext

Der Vorstand wechselt alle zwei Jahre (§ 7 Satzung). Zugriffe müssen mit dem Amt beginnen und enden; das Frontend ist
öffentlich und darf nicht die Sicherheitsgrenze sein.

## Entscheidung

- Tabelle `aemter` (Mitglied, Amt, von, bis, Wahlbeschluss). Berechtigung = aktuelles Amt.
- SQL-Hilfsfunktionen (`hat_amt(...)`, `ist_vorstand()`, `eigenes_mitglied()`), `security definer`, fester `search_path`.
- RLS auf jeder Tabelle und jedem Bucket; Policies je Operation; pgTAP-Tests für Zugriff und Ablehnung.
- Vier-Augen-Regeln (z. B. Auslagenfreigabe) als Policy/Trigger.
- Technische Rolle `admin` nur für Einrichtung; optional `kita`.

## Konsequenzen

Amtswechsel nach der MV wirkt automatisch auf die Rechte. Jede neue Tabelle braucht Policies und Tests (AGENTS.md).
