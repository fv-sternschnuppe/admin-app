# ADR 0010: Einladen in der App über die Edge Function `einladen`

- **Status:** Angenommen (2026-11-30)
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
  3. Eingabe genau `{ "mitglied_id": "<uuid>", "email": "<im Dialog bestätigte Adresse>" }`, höchstens 1 KB (vor dem
     Lesen über `Content-Length` geprüft) → sonst 400;
  4. Mitglied hat heute ein Amt (Konten nur für den Vorstand, F1; § 7 Abs. 1) → sonst 422;
  5. kein aktives Konto → sonst 409;
  6. Grenze: höchstens 10 Einladungen je einladender Person und Stunde, 2 Minuten Abstand je Mitglied → sonst 429;
  7. die bestätigte Adresse ist noch die gespeicherte (sonst `adresse-geaendert`, 409).
- **Lesen mit den Rechten der aufrufenden Person** (RLS); der `service_role`-Schlüssel nur für Konto anlegen bzw.
  lesen, Verknüpfung und Protokoll.
- **Neu** (kein Konto): Einladung an die E-Mail des Mitglieds (Supabase „Invite user“, deutsche Vorlage), Verknüpfung
  in `profile`. **Bestehende, bestätigte Konten werden nie automatisch verknüpft** (es könnte das Konto des
  Administrators oder einer anderen Person sein) → `konto-vorhanden`, die Zuordnung prüft der Administrator per SQL.
- **Erneut** (eingeladen, nicht angenommen): an die Adresse **des bestehenden Kontos** und nur, wenn sie noch die des
  Mitglieds ist – nie an eine geänderte Adresse (sonst ließe sich das Konto eines Amtsträgers in ein fremdes Postfach
  leiten).
- **E-Mail von Amtsträgern** (aktuelles oder künftiges Amt) ändern nur Vorsitz, stellv. Vorsitz und Administrator
  (Trigger) – sonst könnte z. B. der Kassenwart die Adresse kurz vor der Einladung auf ein eigenes Postfach setzen.
- **Protokoll** `public.einladungen` (Mitglied, einladende Person, Zeitpunkt): Nachweis, Anzeige „Eingeladen am …“,
  Grenze. Geschrieben **vor** dem Versand (parallele Aufrufe zählen mit), bei fehlgeschlagenem Versand wieder entfernt.
  Schreiben nur die Funktion; lesen Vorsitz, stellv. Vorsitz, Administrator.
- **Konto-Status** `profile.konto_aktiv_seit`: gesetzt durch Trigger, sobald das Konto bestätigt ist (Einladung
  angenommen), beim Verknüpfen aus dem Konto übernommen; über die API weder anleg- noch änderbar (Spaltenrechte:
  anlegen `user_id`, `mitglied_id`; ändern nur `mitglied_id`).
- **Ohne Bibliotheken:** Die Funktion ruft Auth und PostgREST direkt mit `fetch` auf – keine Abhängigkeit, die zur
  Laufzeit nachgeladen wird. Die Regeln und der Ablauf (Eingabe, Entscheidung, Reihenfolge der Aufrufe, CORS) liegen in
  `regeln.js` und sind mit Vitest getestet; `index.js` enthält nur Anfrage, Berechtigung und Netzwerk.
- **CORS** nur für die App (`ERLAUBTE_URSPRUENGE`, Standard: GitHub Pages und lokale Entwicklung). CORS ist keine
  Sicherheitsgrenze – die Anmeldung ist es (Aufrufe ohne gültigen Token: 401).
- **Ausrollen** mit dem Workflow „DB ausrollen“ (`supabase functions deploy`).

## Konsequenzen

- Vorsitz bzw. Stellvertretung können Vorstandsmitglieder ohne Dashboard einladen; der Administrator bleibt für
  Sonderfälle (Mitglied anlegen bis M2, E-Mail korrigieren, Fehleingaben).
- Mitglieder ohne Amt bekommen weiterhin kein Konto (bis D4).

## Datenschutz & Sicherheit

- Neue Personendaten: Protokoll der Einladungen (wer wen wann eingeladen hat). Aufbewahrung 2 Jahre (Konzept 3.3),
  mit dem Mitglied gelöscht; Löschen der Altdaten mit D2, Verarbeitungsverzeichnis mit G7.
- Fehlerantworten nur als Code (`zu-viele`, `hat-konto`, `konto-vorhanden` …); ins Funktions-Log nur Status und
  Fehlercode, keine Adressen.
- Tests: `supabase/tests/einladungen.test.sql` (Rechte, Status, Protokoll je Rolle), `tests/unit/einladen.test.js`
  (Eingabe, Entscheidung, Ablauf, CORS), Browser-Tests `tests/e2e/einstellungen.spec.js`; der Ablauf wurde zusätzlich gegen
  ein lokales Supabase mit Edge Runtime und Mailpit ausprobiert.
