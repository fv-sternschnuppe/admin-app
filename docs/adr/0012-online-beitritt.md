# ADR 0012: Online-Beitrittserklärung über die Edge Function `beitreten`

- **Status:** Vorgeschlagen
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

- **Öffentlich** (`verify_jwt = false`; die App sendet nur den öffentlichen `anon`-Schlüssel). Ohne Bibliotheken,
  Aufbau wie `einladen`: Regeln, Prüfungen und Ablauf in `regeln.js` (mit Vitest getestet), `index.js` nur Anfrage
  und Netzwerk.
- **Eingabe:** nur `POST` mit JSON, höchstens 4 KB (vor dem Lesen über `Content-Length` geprüft, danach erneut).
  Erlaubt sind genau die Felder des Formulars: `art`, `vorname`, `nachname`, `organisation`, `ansprechperson`,
  `strasse`, `plz`, `ort`, `email`, `telefon`, `volljaehrig`, `satzung`, `datenschutz` sowie die Schutzfelder
  `website` und `dauer`. Unbekannte Felder → 400.
- **Prüfungen** wie beim erfassten Antrag (`pruefe` in `js/daten/mitglieder.js`: Pflichtfelder, PLZ, E-Mail, Telefon,
  Längen), zusätzlich: E-Mail Pflicht; natürliche Person nur mit `volljaehrig = true` (Minderjährige auf Papier,
  Mockup M6); `satzung` und `datenschutz` müssen `true` sein. Fehler → 400 mit den Namen der Felder, ohne Werte.
- **Angelegt wird immer** eine Zeile in `mitglieder` mit festen Werten: `status = 'beantragt'`,
  `antrag_form = 'online'`, `antrag_am` = heute (Europe/Berlin), `datenschutzhinweis = true`,
  `satzung_anerkannt = true`; nie `eingetreten_am`, Beschluss oder Aushändigung. Der Status-Trigger gilt nur für
  angemeldete Aufrufe (ADR 0009) – die Funktion setzt diese Werte selbst, eine Prüfbedingung sichert sie zusätzlich
  in der Datenbank (siehe unten).
- **Doppelte Anträge:** Gibt es zur selben E-Mail-Adresse schon einen unentschiedenen Antrag, wird nichts angelegt;
  die Antwort ist dieselbe wie bei Erfolg (keine Auskunft, ob eine Adresse bekannt ist).
- **Antworten:** 201 `{ "ergebnis": "eingegangen" }`; 400 `pruefung` (Felder); 413 zu groß; 429 `zu-viele`;
  sonst 500 `fehler` – nie Meldungen der Datenbank oder interne Details. Ins Funktions-Log nur Status und Fehlercode.
- **CORS** nur für die App (`ERLAUBTE_URSPRUENGE` wie bei `einladen`). CORS ist hier keine Sicherheitsgrenze; das
  sind Prüfungen und Begrenzung.

### Schutz vor Missbrauch (ohne externen Dienst)

1. **Verstecktes Feld** `website`: für Menschen unsichtbar (nicht nur per CSS ausgeblendet, sondern auch für
   Screenreader und Tastatur ausgeschlossen). Ist es gefüllt, antwortet die Funktion wie bei Erfolg und speichert
   nichts.
2. **Mindest-Ausfüllzeit** `dauer` (Sekunden seit Anzeige des Formulars, von der Seite gemessen): unter 5 Sekunden
   wie 1. Das hält nur einfache Bots ab – deshalb zusätzlich 3.
3. **Begrenzung** in der Tabelle `intern.beitritt_versuche` (nur für die Funktion, nicht über die API):
   - je Absender höchstens 3 Anträge je Stunde; Absender = SHA-256 aus IP-Adresse und einem geheimen Salz
     (`BEITRITT_SALZ`, Supabase-Secret) – **die IP-Adresse selbst wird nicht gespeichert**;
   - insgesamt höchstens 20 Anträge je Tag und höchstens 30 unentschiedene Online-Anträge gleichzeitig (schützt
     auch die Grenzen des kostenlosen Tarifs);
   - Einträge werden bei jedem Aufruf nach 24 Stunden gelöscht.
   Überschritten → 429 `zu-viele` (Mockup M6, S4).
4. Ein **Captcha-Dienst** (z. B. Cloudflare Turnstile) kommt nur, wenn das nicht reicht – mit neuer ADR, weil er eine
   externe Ressource und ein weiterer Dienstleister wäre.

### Datenbank (M6a)

- Neue Spalte `mitglieder.satzung_anerkannt boolean not null default false` (Nachweis der Erklärung im Formular; bei
  Papier-Anträgen steht sie auf dem unterschriebenen Antrag und bleibt `false`).
- Prüfbedingung: `antrag_form = 'online'` nur mit `datenschutzhinweis` und `satzung_anerkannt`.
- Tabelle `intern.beitritt_versuche (absender text, am timestamptz)` im Schema `intern` – nicht über PostgREST
  erreichbar, RLS an, keine Rechte für `anon`/`authenticated`.
- Den Zeitpunkt des Eingangs zeigt die App aus dem Änderungsprotokoll (`angelegt`, Rolle `service_role`); keine
  weitere Spalte.

### Spam verwerfen

- **Jedes Vorstandsmitglied** (Mockup M6, entschieden) darf einen Antrag löschen, solange er `beantragt` und
  `antrag_form = 'online'` ist – sonst wie bisher nur der Administrator. Neue Policy auf `mitglieder` für `delete`
  mit `intern.ist_vorstand()` und dieser Bedingung; pgTAP für Zugriff und Ablehnung je Rolle.
- **Protokoll ohne Angaben:** Beim Verwerfen bleiben im Änderungsprotokoll keine Angaben des Antrags stehen – die
  Einträge zu diesem Datensatz werden durch einen einzigen Eintrag „gelöscht“ mit Person und Zeitpunkt ersetzt
  (Trigger im Schema `intern`). Abweichung von ADR 0011 (unveränderlich) nur für diesen Fall; sonst blieben
  Spam-Daten zwei Jahre gespeichert.
- Echte Anträge werden abgelehnt (§ 4 Abs. 2), nicht verworfen; Löschfrist dann 6 Monate (Konzept 3.3).

### Oberfläche (M6b)

- Öffentliche Seite `#/beitreten` nach Mockup M6, Verweis auf der Anmeldeseite; `js/zugang.js` erlaubt sie ohne
  Anmeldung. Die Datenschutzhinweise für Mitglieder sind ohne Anmeldung lesbar (Verweis im Formular).
- Vorstand: Form „Online“ und Hinweis „ungeprüft“ in der Aufnahme (M3), „Als Spam verwerfen“.

## Begründung

- Die Edge Function ist der einzige Weg, ohne Anmeldung kontrolliert zu schreiben; ein offenes `insert` für `anon`
  per RLS würde Prüfung, Begrenzung und feste Werte nicht sicher erzwingen.
- Verstecktes Feld, Mindestzeit und Begrenzung genügen für ein kleines Vereinsformular, ohne Dritte einzubinden
  (AGENTS.md: keine externen Laufzeit-Ressourcen) und ohne Cookies.
- Gleiche Antwort bei Erfolg, Spam und Dubletten verrät weder, ob eine Adresse bekannt ist, noch, woran ein Bot
  scheitert.

## Konsequenzen

- Umsetzung in zwei PRs: **M6a** (Migration, Edge Function, pgTAP und Unit-Tests, Workflow „DB ausrollen“ rollt die
  Funktion mit aus) und **M6b** (Oberfläche nach Mockup M6, E2E-Tests).
- Nach M6a einmalig das Secret `BEITRITT_SALZ` in Supabase setzen (Anleitung in `docs/dev/SUPABASE.md`).
- Gelegentliche Spam-Anträge sind möglich; der Vorstand verwirft sie mit einem Klick. Die Zahl an „Aufnahme“ zeigt
  neue Anträge; eine E-Mail an das Vereinspostfach steht im Backlog.

## Datenschutz & Sicherheit

- **Neue Verarbeitung:** Aufnahmeanträge über das Internet von Personen ohne Konto (Art. 6 Abs. 1 lit. b DSGVO,
  vorvertraglich). Verarbeitungsverzeichnis, Datenschutzerklärung der App und Datenschutzhinweise für Mitglieder
  werden in M6a/M6b ergänzt; die Hinweise sind vor dem Absenden ohne Anmeldung lesbar.
- **Datensparsamkeit:** nur die Felder des Papier-Antrags, kein Geburtsdatum, keine Bankverbindung, keine Daten über
  Kinder (online nur Volljährige); IP-Adresse nur als gesalzener Hash, höchstens 24 Stunden.
- **Löschfristen:** abgelehnte und zurückgezogene Anträge nach 6 Monaten (wie M3), verworfener Spam sofort samt
  Protokoll.
- **Zugriff:** Online-Anträge sehen nur Vorstand und Administrator (bestehende RLS); die Funktion liest keine Daten
  zurück an den Absender.
- **Prüfung:** `datenschutz-pruefer` für M6a und M6b; Tests für Eingabe, Begrenzung, feste Werte, Dubletten und die
  Rechte beim Verwerfen.
