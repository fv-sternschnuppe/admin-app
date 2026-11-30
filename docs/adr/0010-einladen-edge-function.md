# ADR 0010: Einladen in der App über die Edge Function `einladen`

- **Status:** Vorgeschlagen
- **Datum:** 2026-11-30
- **Bezug:** [ADR 0004](0004-anmeldung-einladung.md), [ADR 0009](0009-mitglieder-aemter-konten.md), Mockup G5c, Frage F1

## Kontext

Bisher lud nur der Administrator im Supabase-Dashboard ein und verknüpfte Konto und Mitglied per SQL. Konten
anlegen braucht den `service_role`-Schlüssel, der nie ins Frontend darf.

## Entscheidung

- **Edge Function `einladen`** (`supabase/functions/einladen/`), Aufruf nur mit gültiger Anmeldung (`verify_jwt`).
  Sie prüft in dieser Reihenfolge:
  1. angemeldet (Token gültig) → sonst 401;
  2. `public.darf_einladen()` als die aufrufende Person (Vorsitz, stellv. Vorsitz, Administrator) → sonst 403;
  3. Eingabe genau `{ "mitglied_id": "<uuid>" }`, höchstens 1 KB → sonst 400;
  4. Mitglied hat heute ein Amt (Konten nur für den Vorstand, F1; § 7 Abs. 1) → sonst 422;
  5. kein aktives Konto → sonst 409;
  6. Grenze: höchstens 10 Einladungen je einladender Person und Stunde, 2 Minuten Abstand je Mitglied → sonst 429.
- **Neu** (kein Konto): Einladung an die E-Mail des Mitglieds (Supabase „Invite user“, deutsche Vorlage), Verknüpfung
  in `profile`. Gibt es schon ein Konto mit dieser Adresse, das noch keinem Mitglied gehört, wird es verknüpft.
- **Erneut** (eingeladen, nicht angenommen): an die Adresse **des bestehenden Kontos** – nie an eine inzwischen
  geänderte Adresse des Mitglieds (sonst ließe sich das Konto eines Amtsträgers in ein fremdes Postfach leiten).
- **Protokoll** `public.einladungen` (Mitglied, einladende Person, Zeitpunkt): Nachweis, Anzeige „Eingeladen am …“,
  Grenze. Schreiben nur die Funktion; lesen Vorsitz, stellv. Vorsitz, Administrator.
- **Konto-Status** `profile.konto_aktiv_seit`: gesetzt durch Trigger, sobald das Konto bestätigt ist (Einladung
  angenommen); über die API nicht änderbar (Spaltenrechte: nur `profile.mitglied_id`).
- **Ohne Bibliotheken:** Die Funktion ruft Auth und PostgREST direkt mit `fetch` auf – keine Abhängigkeit, die zur
  Laufzeit nachgeladen wird. Die Regeln (Eingabe, Entscheidung, CORS) liegen in `regeln.js` und sind mit Vitest getestet.
- **CORS** nur für die App (`ERLAUBTE_URSPRUENGE`, Standard: GitHub Pages und lokale Entwicklung). CORS ist keine
  Sicherheitsgrenze – die Anmeldung ist es (Aufrufe ohne gültigen Token: 401).
- **Ausrollen** mit dem Workflow „DB ausrollen“ (`supabase functions deploy`).

## Konsequenzen

- Vorsitz bzw. Stellvertretung können Vorstandsmitglieder ohne Dashboard einladen; der Administrator bleibt für
  Sonderfälle (Mitglied anlegen bis M2, E-Mail korrigieren, Fehleingaben).
- Mitglieder ohne Amt bekommen weiterhin kein Konto (bis D4).

## Datenschutz & Sicherheit

- Neue Personendaten: Protokoll der Einladungen (wer wen wann eingeladen hat). Aufbewahrung wie Konten (Löschen mit
  dem Konto bzw. Mitglied); Verarbeitungsverzeichnis mit G7.
- Fehlerantworten nur als Code (`zu-viele`, `hat-konto` …), Details nur im Funktions-Log.
- Tests: `supabase/tests/einladungen.test.sql` (Rechte, Status, Protokoll je Rolle), `tests/unit/einladen.test.js`
  (Eingabe, Entscheidung, CORS), Browser-Tests `tests/e2e/einstellungen.spec.js`; der Ablauf wurde zusätzlich gegen
  ein lokales Supabase mit Edge Runtime und Mailpit ausprobiert.
