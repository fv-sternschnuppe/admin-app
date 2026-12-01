# ADR 0012: Online-Beitrittserklärung über die Edge Function `beitreten`

- **Status:** Angenommen (2026-12-01)
- **Datum:** 2026-12-01
- **Bezug:** [ADR 0002](0002-supabase-backend.md), [ADR 0009](0009-mitglieder-aemter-konten.md),
  [ADR 0010](0010-einladen-edge-function.md), [ADR 0011](0011-aenderungsprotokoll.md), Mockup
  [M6](../mockups/m6-beitreten.html) (freigegeben), Satzung § 4 Abs. 1–2, § 11

## Kontext

Interessierte sollen die Mitgliedschaft ohne Konto online beantragen können (Konzept Kap. 1 „Interessent“, Roadmap
M6). Bisher erfasst der Vorstand jeden Antrag selbst (M3). Ein öffentliches Formular ist die erste Schnittstelle, die
ohne Anmeldung Daten in die Datenbank schreibt: Sie braucht den `service_role`-Schlüssel (der nie ins Frontend darf),
Schutz vor Missbrauch und eine Antwort, die nichts über vorhandene Daten verrät. Im Mockup freigegeben: online nur
Volljährige und Organisationen, kein externes Captcha, keine Bestätigungs-Mail, vorerst keine E-Mail an den Vorstand,
offensichtlichen Spam darf jedes Vorstandsmitglied verwerfen.

## Entscheidung

### Edge Function `beitreten`

- **Öffentlich:** `[functions.beitreten] verify_jwt = false` in `supabase/config.toml` (der Workflow „DB ausrollen“
  übernimmt das beim Ausrollen; im Test nachweisen). Die App sendet nur den öffentlichen `anon`-Schlüssel. Ohne
  Bibliotheken, Aufbau wie `einladen`: Regeln, Prüfungen und Ablauf in `regeln.js` (mit Vitest getestet), `index.js`
  nur Anfrage und Netzwerk.
- **Eingabe:** nur `POST` mit `Content-Type: application/json` (sonst 415 – einfache Formular-POSTs fremder Seiten
  gehen nicht durch), höchstens 4 KB (vor dem Lesen über `Content-Length` geprüft, danach erneut). Erlaubt sind genau
  die Felder des Formulars: `art`, `vorname`, `nachname`, `organisation`, `ansprechperson`, `strasse`, `plz`, `ort`,
  `email`, `telefon`, `volljaehrig`, `satzung`, `datenschutz` sowie die Schutzfelder `website` und `dauer` (Ganzzahl
  0–86400). Unbekannte Felder oder falsche Typen → 400.
- **Prüfungen** wie beim erfassten Antrag (`pruefe` in `js/daten/mitglieder.js`: Pflichtfelder, PLZ, E-Mail, Telefon,
  Längen), zusätzlich: E-Mail Pflicht; natürliche Person nur mit `volljaehrig = true` (Minderjährige auf Papier,
  Mockup M6); `satzung` und `datenschutz` müssen `true` sein. Fehler → 400 mit den Namen der Felder, ohne Werte.
- **Kein direkter Tabellenzugriff:** Die Funktion ruft mit dem `service_role`-Schlüssel nur die Datenbankfunktion
  `public.beitritt_anlegen(jsonb)` auf (siehe unten); sie liest keine Mitgliederdaten.
- **Antworten:** 201 `{ "ergebnis": "eingegangen" }` – auch bei Dublette, gefülltem verstecktem Feld und zu kurzer
  Ausfüllzeit; 400 `pruefung` (Feldnamen); 413 zu groß; 415 falscher Inhaltstyp; 429 `zu-viele`; sonst 500 `fehler`.
  Nie Meldungen der Datenbank oder interne Details.
- **Logging:** nur Status und ein fester Fehlercode – keine Eingabewerte, keine IP-Adresse, kein Hash, keine
  Fehlermeldung der Datenbank (sie kann Werte enthalten, z. B. „Failing row contains …“).
- **CORS** nur für die App (`ERLAUBTE_URSPRUENGE` wie bei `einladen`, ohne die erlaubten Ursprünge preiszugeben).
  CORS ist hier keine Sicherheitsgrenze; das sind Prüfungen und Begrenzung.

### Datenbank (M6a)

- **`public.beitritt_anlegen(eingabe jsonb)`** – `security invoker`, `set search_path = ''`, `execute` nur für
  `service_role` (ausdrücklich nicht `public`, `anon`, `authenticated`). In **einer** Transaktion unter
  `pg_advisory_xact_lock` (parallele Anfragen können Grenzen und Dublettenprüfung nicht umgehen):
  1. alte Versuche löschen, den Versuch zählen und die Grenzen prüfen (→ Ergebnis `zu-viele`);
  2. bei Schutzfeld-Treffer nichts weiter tun (→ `eingegangen`);
  3. Dublette (`lower(btrim(email))` mit unentschiedenem Antrag) → nichts anlegen (→ `eingegangen`);
  4. Zeile anlegen – nur die erlaubten Felder aus der Eingabe, die festen Werte setzt die Funktion selbst:
     `status = 'beantragt'`, `antrag_form = 'online'`, `antrag_am` = heute (Europe/Berlin),
     `datenschutzhinweis = true`, `satzung_anerkannt = true`; Beschluss, Aushändigung, Eintritt, Austritt leer.
- **Schema `intern`:** `usage` sowie `select`/`insert`/`delete` auf `intern.beitritt_versuche` nur für `service_role`
  (bisher hat nur `authenticated` `usage` auf `intern`); RLS an. Die Tabelle ist nicht über PostgREST erreichbar.
- **`mitglieder.satzung_anerkannt boolean not null default false`** (Nachweis der Erklärung im Formular; bei
  Papier-Anträgen steht sie auf dem unterschriebenen Antrag und bleibt `false`).
- **„Online“ setzt nur das Formular:** Ein Trigger verwehrt angemeldeten Nutzern, `antrag_form = 'online'` zu setzen
  oder einen Online-Antrag auf eine andere Form umzustellen; kein Spaltenrecht auf `satzung_anerkannt`. Die Auswahl
  „Online“ entfällt im Formular „Antrag erfassen“ (M6b). Prüfbedingung: `antrag_form = 'online'` nur mit
  `datenschutzhinweis` und `satzung_anerkannt`. Sonst könnte ein Vorstandsmitglied einen Papier-Antrag zu „Online“
  machen und ihn samt Protokoll verwerfen.
- **Eingangszeitpunkt** zeigt die App aus dem Änderungsprotokoll (`angelegt`, Rolle `service_role`); nach zwei Jahren
  (Löschung des Protokolls) bleibt nur `antrag_am`. Hingenommen.

### Schutz vor Missbrauch (ohne externen Dienst)

1. **Verstecktes Feld** `website`: für Menschen unsichtbar, auch für Screenreader und Tastatur ausgeschlossen.
   Gefüllt → Antwort wie bei Erfolg, nichts gespeichert.
2. **Mindest-Ausfüllzeit** `dauer` (Sekunden seit Anzeige des Formulars, von der Seite gemessen und damit fälschbar):
   unter 5 Sekunden wie 1. Hält nur einfache Bots ab.
3. **Begrenzung** in `intern.beitritt_versuche (absender text, am timestamptz)`:
   - **Jeder Aufruf zählt** als Versuch – auch Treffer bei 1 und 2, Dubletten und Antworten mit 400.
   - Je Absender höchstens 3 Versuche je Stunde. Absender = SHA-256 aus IP-Adresse (bei IPv6 das /64-Präfix), dem
     Datum und dem Secret `BEITRITT_SALZ` – das Salz wechselt damit täglich, ein Hash ist höchstens einen Tag
     zuordenbar. **Die IP-Adresse selbst wird nicht gespeichert.** Welche Kopfzeile am gehosteten Projekt die echte
     Adresse trägt (der vom letzten vertrauenswürdigen Proxy angehängte Eintrag in `X-Forwarded-For`, nicht der
     linke, vom Absender fälschbare), wird in M6a am Projekt geprüft und festgehalten; ohne ermittelbare Adresse
     gilt ein gemeinsamer Absender „unbekannt“.
   - Insgesamt höchstens 50 Versuche je Tag und höchstens 30 unentschiedene Online-Anträge gleichzeitig. Weil die
     Grenze je Absender umgangen werden kann, tragen **diese Gesamtgrenzen den eigentlichen Schutz** (auch der Grenzen
     des kostenlosen Tarifs).
   - Versuche werden bei jedem Aufruf nach 24 Stunden gelöscht, also spätestens beim nächsten Aufruf. Das tägliche
     Salz verhindert, dass Hashes über Tage verknüpft werden; wer das Secret kennt, könnte einen Hash zu einer
     vermuteten Adresse aber nachrechnen – maßgeblich ist daher die Löschung.
   Überschritten → 429 `zu-viele` (Mockup M6, S4, mit Hinweis auf Papier und E-Mail).
4. Ein **Captcha-Dienst** (z. B. Cloudflare Turnstile) kommt nur, wenn das nicht reicht – mit neuer ADR, weil er eine
   externe Ressource und ein weiterer Dienstleister wäre.

### Spam verwerfen

- **Jedes Vorstandsmitglied** (Mockup M6, entschieden) darf einen Antrag löschen, solange er `beantragt`,
  `antrag_form = 'online'` und ohne Beschluss ist – sonst wie bisher nur der Administrator. Neue Policy auf
  `mitglieder` für `delete` mit `intern.ist_vorstand()` und dieser Bedingung.
- **Protokoll ohne Angaben:** behandelt in `intern.protokollieren()` selbst (neue Migration, `create or replace`):
  Beim Löschen eines unentschiedenen Online-Antrags durch eine angemeldete Person werden die Einträge zu diesem
  Datensatz entfernt und durch **einen** Eintrag „gelöscht“ ersetzt – mit Person und Zeitpunkt, ohne `alt` und ohne
  Bezug auf das Mitglied. Abweichung von ADR 0011 (unveränderlich) nur für diesen Fall, dort als Nachtrag vermerkt;
  sonst blieben Spam-Daten zwei Jahre gespeichert.
- **Nachweis:** Der Ersatzeintrag bleibt und wird dem Vorstand angezeigt (wer wann einen Online-Antrag verworfen
  hat). Die Oberfläche fragt nach und weist darauf hin, dass echte Anträge abgelehnt (§ 4 Abs. 2), nicht verworfen
  werden; dann gilt die Löschfrist von 6 Monaten (Konzept 3.3).

### Oberfläche (M6b)

- Öffentliche Seite `#/beitreten` nach Mockup M6, Verweis auf der Anmeldeseite; `js/zugang.js` erlaubt sie ohne
  Anmeldung. Vor dem Absenden lesbar: Datenschutzhinweise für Mitglieder und die Datenschutzerklärung der App.
- Vorstand: Form „Online“ und Hinweis „ungeprüft“ in der Aufnahme (M3), „Als Spam verwerfen“ mit Rückfrage, Anzeige
  verworfener Anträge (Person, Zeitpunkt).

## Begründung

- Die Edge Function ist der einzige Weg, ohne Anmeldung kontrolliert zu schreiben; ein offenes `insert` für `anon`
  per RLS würde Prüfung, Begrenzung und feste Werte nicht sicher erzwingen.
- Eine Datenbankfunktion statt mehrerer Aufrufe: Begrenzung, Dublettenprüfung und Anlegen sind atomar, die festen
  Werte stehen in der Datenbank, und die Funktion braucht keine Leserechte auf Mitglieder.
- Verstecktes Feld, Mindestzeit und Begrenzung genügen für ein kleines Vereinsformular, ohne Dritte einzubinden
  (AGENTS.md: keine externen Laufzeit-Ressourcen) und ohne Cookies.
- Gleiche Antwort bei Erfolg, Spam und Dubletten verrät weder, ob eine Adresse bekannt ist, noch, woran ein Bot
  scheitert.

## Nachtrag 2026-12-01 (M6a umgesetzt)

- `public.beitritt_anlegen(absender, eingabe)`: `eingabe = null` zählt nur (ungültig, verstecktes Feld, zu schnell);
  Ergebnis `zu-viele`, `gezaehlt` oder `eingegangen`. Unvollständige Eingaben lehnt sie zusätzlich ab (23514).
- Absender aus `X-Forwarded-For`: Stelle über das Secret `ABSENDER_STELLE` einstellbar (Standard: erster Eintrag,
  fälschbar); am gehosteten Projekt noch zu klären (`docs/dev/SUPABASE.md`).
- Löschen im SQL Editor (Administrator) lässt das Protokoll unverändert; in der App verwirft auch der Administrator
  mit Protokoll ohne Angaben.
- Im Formular „Antrag erfassen“ (M3) ist „Online“ nicht mehr wählbar; bestehende Online-Anträge behalten die Form.
- Dubletten auch gegen bestehende Mitgliedschaften (aktiv, gekündigt) mit derselben Adresse – gleiche Antwort.
- Ohne `Content-Length` liest die Funktion höchstens 4 KB.

## Nachtrag 2026-12-01 (B5c, ADR 0017)

- Neue Pflichtfelder für das Online-Mandat: `kontoinhaber`, `iban`, `mandat` (true), `mandat_fassung` (aktuelle Fassung
  des Mandatstexts). `beitritt_anlegen` legt Mandat und Konto mit dem Antrag an; ohne Mandat kein Online-Antrag.

## Konsequenzen

- Umsetzung in zwei PRs: **M6a** (Migration, Datenbankfunktion, Edge Function, pgTAP und Unit-Tests; „DB ausrollen“
  rollt die Funktion mit aus) und **M6b** (Oberfläche nach Mockup M6, E2E-Tests).
- Nach M6a einmalig das Secret `BEITRITT_SALZ` in Supabase setzen (Anleitung in `docs/dev/SUPABASE.md`).
- **Hingenommen:** Wer die Gesamtgrenzen gezielt ausschöpft, sperrt für einen Tag echte Interessenten aus; sie werden
  auf Papier und E-Mail verwiesen. Gelegentliche Spam-Anträge verwirft der Vorstand mit einem Klick.
- **Anträge im Namen Dritter** sind möglich (keine Bestätigungs-Mail). Der Vorstand prüft die Identität vor dem
  Beschluss bzw. spätestens bei der Aushändigung (Hinweis „ungeprüft“); Fremdanträge werden verworfen. Die
  Datenschutzhinweise erwähnen das.
- Die Zahl an „Aufnahme“ zeigt neue Anträge; eine E-Mail an das Vereinspostfach steht im Backlog.

## Datenschutz & Sicherheit

- **Rechtsgrundlagen:** Antrag Art. 6 Abs. 1 lit. b DSGVO (vorvertraglich); Begrenzung mit gesalzenem Hash der
  IP-Adresse – ein pseudonymes, weiter personenbezogenes Datum – Art. 6 Abs. 1 lit. f (Schutz vor Missbrauch).
- **Informationspflicht (Art. 13) vor dem Absenden:** Zweck und Empfänger der Angaben, Verarbeitung der IP-Adresse
  als Hash für höchstens einen Tag, Protokolle von Supabase (Anfragedaten nach deren Fristen), keine
  Bestätigungs-Mail, Löschung bei Ablehnung (6 Monate) bzw. sofort beim Verwerfen. Datenschutzerklärung der App und
  Datenschutzhinweise für Mitglieder werden ergänzt und im Formular verlinkt.
- **Verarbeitungsverzeichnis:** eigene Tätigkeit „Online-Aufnahmeantrag“ mit `beitritt_versuche` und Fristen.
- **Datensparsamkeit:** nur die Felder des Papier-Antrags, kein Geburtsdatum, keine Bankverbindung, keine Daten über
  Kinder (online nur Volljährige).
- **Zugriff:** Online-Anträge sehen nur Vorstand und Administrator (bestehende RLS); nichts geht an den Absender
  zurück. `service_role` nur in der Edge Function, dort nur für `beitritt_anlegen`.
- **Prüfung:** `datenschutz-pruefer` für M6a und M6b. pgTAP: feste Werte, Grenzen und Dubletten in
  `beitritt_anlegen`; keine Rechte für `anon`/`authenticated` auf Funktion und Tabelle; „Online“ nicht setzbar durch
  angemeldete Nutzer; Verwerfen erlaubt bzw. abgelehnt je Rolle (Vorstand je Amt, Mitglied, Konto ohne Mitglied,
  `anon`) und bei Papier- bzw. entschiedenen Anträgen; nach dem Verwerfen genau ein Protokolleintrag ohne Angaben,
  beim Löschen durch den Administrator Protokoll unverändert. Vitest: Eingabe, Typen, Größe, Inhaltstyp, CORS,
  Antworten, Ermittlung des Absenders.
