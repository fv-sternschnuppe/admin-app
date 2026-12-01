# ADR 0014: Beitrag im Aufnahmeantrag

- **Status:** Vorgeschlagen (2026-12-01)
- **Datum:** 2026-12-01
- **Bezug:** [ADR 0012](0012-online-beitritt.md) (Online-Beitritt), [ADR 0013](0013-beitraege.md) (Beiträge),
  [ADR 0006](0006-berechtigungen-aemter-rls.md), [ADR 0011](0011-aenderungsprotokoll.md), Mockup
  [B2c](../mockups/b2c-beitrag-antrag.html) (freigegeben), Satzung § 4 Abs. 1–2, § 5 Abs. 1–3

## Kontext

Nach § 5 Abs. 1 wählt das Mitglied die Höhe seines Beitrags (mindestens der Mindestbeitrag). Die Aufnahme (M3) und
das Online-Formular (M6) fragen danach bisher nicht („folgt mit B2“), B2 hat den Beitrag aber nur in der Verwaltung
umgesetzt. Neue Mitglieder erscheinen deshalb mit „Beitrag fehlt“.

Mit dem Mockup B2c ist entschieden: Der Beitrag je Beitragsjahr ist im Antrag **Pflicht** (online und beim Erfassen
eines Papierantrags), vorbelegt mit dem Mindestbeitrag; der **Einzugsmonat ist nicht wählbar**, weil der
Beitrittsmonat erst mit der Aushändigung der Aufnahmebestätigung feststeht (§ 4 Abs. 2).

Offen ist, wo der Beitrag liegt, solange es nur einen Antrag gibt: `beitraege` verlangt einen Einzugsmonat, und
anlegen dürfen dort nur Vorsitz, stellv. Vorsitz, Kassenwart und Administrator – einen Antrag erfassen und die
Aufnahmebestätigung aushändigen darf dagegen jedes Vorstandsmitglied. Außerdem ändern sich eine öffentliche
Schnittstelle (Edge Function `beitreten`) und eine Berechtigung (Mindestbeitrag ohne Anmeldung lesen).

## Entscheidung

### Speicherort: Spalte am Antrag

- Neue Spalte **`mitglieder.antrag_beitrag`** (Cent, `integer`, > 0, optional): Beitrag je Beitragsjahr laut Antrag.
  Sie gehört zum Antrag wie `antrag_am` und `antrag_form`, folgt dessen Rechten (jedes Vorstandsmitglied, ADR 0009)
  und verschwindet mit ihm (Spam verwerfen, Löschung nach Ablehnung).
- **Nur am Antrag:** Beim Anlegen ist sie nur mit Status `beantragt` erlaubt – und dort Pflicht. Ein direkt als
  „aktiv“ angelegtes Mitglied (F15) hat keinen Beitrag laut Antrag.
- **Mindestbeitrag bei jeder Eingabe:** Ein Trigger prüft sie bei jedem Anlegen und Ändern (auch wenn `antrag_am`
  geändert wird) gegen den Mindestbeitrag am Tag des Antrags (`intern.mindestbeitrag_am(antrag_am)`, § 5 Abs. 1–2).
  Ein zurückdatierter Antrag kann so eine frühere, niedrigere Grenze treffen; das steht im Änderungsprotokoll, und
  die Sollstellung setzt ohnehin mindestens den Mindestbeitrag zu Beginn des Beitragsjahres an (F24).
- Bestehende Anträge ohne Angabe bleiben gültig; ein gesetzter Wert lässt sich nicht wieder leeren.
- **Änderbar nur bis zur Aufnahme:** Solange `eingetreten_am` leer ist (Antrag bearbeiten); danach bleibt sie als
  Nachweis der Erklärung stehen, maßgeblich ist dann `beitraege`.
- Mitglieder, die der Vorstand direkt als „aktiv“ anlegt (F15), bekommen ihren Beitrag wie bisher über „Beitrag
  ändern“ (B2b); dafür gibt es keine Pflicht.

### Übernahme mit der Aushändigung

- **Nur beim Übergang „aufgenommen“ → „aktiv“** mit der Aushändigung (UPDATE mit `old.status = 'aufgenommen'`,
  `old.eingetreten_am` leer, neu gesetzt; § 4 Abs. 2) und gesetztem `antrag_beitrag` legt ein Trigger die Zeile in
  `beitraege` an – nie beim Anlegen eines Mitglieds: `betrag = antrag_beitrag`, `einzugsmonat` = Beitrittsmonat,
  `erklaert_am = antrag_am`. Gibt es schon eine Zeile, bleibt sie (`on conflict do nothing`).
- Die Funktion liegt im Schema `intern` als `security definer` (nie in `public`, AGENTS.md), weil auch der Schriftwart
  aushändigen darf, `beitraege` aber nicht anlegen darf. Sie schreibt nur diese eine Zeile; das Änderungsprotokoll
  hält sie mit der aushändigenden Person fest (Trigger `protokoll` an `beitraege`).
- **Mindestbeitrag zwischen Antrag und Aufnahme erhöht:** Die Höhe wird unverändert übernommen (sie war bei der
  Erklärung zulässig). Die Prüfung „nicht unter dem Mindestbeitrag“ in `intern.beitrag_pruefen` gilt weiter für
  Eingaben über die API; für die Übernahme greift stattdessen die bestehende Regel: Die Sollstellung setzt den
  Mindestbeitrag an, und die App weist darauf hin (F24, ADR 0013).

### Öffentliches Formular (Edge Function `beitreten`, ADR 0012)

- Neues Pflichtfeld **`beitrag`** in Cent: ganze Zahl (`Number.isInteger`), größer 0, höchstens
  **1 000 000 Cent (10 000 €)** als Plausibilitätsgrenze gegen Tippfehler und Missbrauch des öffentlichen Formulars
  (höhere Beiträge trägt der Vorstand ein). Verstößt es dagegen → wie andere ungültige Eingaben (nur gezählt, feste
  Antwort ohne Details).
- Den Mindestbeitrag prüft **`public.beitritt_anlegen`** (die Edge Function kennt ihn nicht): nach dem Zählen des
  Versuchs, ohne Exception (sonst würde das Zählen zurückgerollt). Liegt der Beitrag darunter, legt sie nichts an und
  antwortet `'beitrag-zu-niedrig'`; die Edge Function gibt das als eigenen festen Code weiter, das Formular lädt den
  Mindestbeitrag neu und zeigt ihn am Feld. Das verrät nichts außer dem ohnehin öffentlichen Mindestbeitrag.
  Sonst übernimmt sie den Wert in `antrag_beitrag`; Begrenzung, Dubletten und übrige Antworten bleiben unverändert.
- Die Prüfregeln stehen in `supabase/functions/beitreten/regeln.js` (Vitest), die Formularprüfung in
  `js/daten/beitritt.js`.

### Mindestbeitrag ohne Anmeldung lesen

- Das Formular braucht den aktuellen Mindestbeitrag für Vorbelegung und Hinweis – auch für angemeldete Personen ohne
  Amt. `anon` bekommt das Spaltenrecht nur auf `betrag` und `gueltig_ab`; die Lese-Policy gilt für `anon` und
  `authenticated`. Angemeldete sehen damit auch Datum und Stimmen des MV-Beschlusses (in der Versammlung ohnehin
  bekannt, keine Personendaten). Das Formular fragt die beiden Spalten ausdrücklich ab (`select=*` scheitert für
  `anon` am Spaltenrecht). Der Mindestbeitrag ist ohnehin öffentlich (Satzung,
  Mitgliederversammlung), Personendaten enthält die Tabelle nicht.
- Kann der Wert nicht geladen werden, bleibt das Feld leer, der Hinweis nennt „den Mindestbeitrag laut Satzung“, und
  die Edge Function prüft wie oben.

## Begründung

- Spalte am Antrag statt Zeile in `beitraege`: Der Einzugsmonat bleibt in `beitraege` Pflicht (keine Sonderfälle im
  Beitragslauf), die Rechte des Antrags gelten weiter, und Löschen des Antrags löscht den Beitrag ohne eigene Regel.
- Automatische Übernahme statt eigenem Schritt: Die Erklärung des Mitglieds gilt (§ 5 Abs. 1); ein zusätzlicher
  Klick würde vergessen, und „Beitrag fehlt“ soll nur noch bei Altfällen erscheinen.
- Grenze nur im öffentlichen Formular: Die Satzung kennt keine Obergrenze; sie schützt allein vor offensichtlichen
  Fehleingaben ohne Anmeldung.
- Lesen des Mindestbeitrags über ein Spaltenrecht statt einer zusätzlichen Abfrage an die Edge Function: kein
  weiterer öffentlicher Endpunkt, wie beim Lesen von `verein` für das Impressum.

## Konsequenzen

- Migration (vorwärts): Spalte, Trigger für Pflicht/Änderbarkeit und Übernahme, angepasstes `beitritt_anlegen`,
  `beitrag_pruefen` (Mindestbeitrag nur für Eingaben über die API), Spaltenrecht für `anon`; pgTAP je Rolle.
- Oberfläche (B2c): Feld im öffentlichen Formular und beim Erfassen/Bearbeiten eines Antrags, Box „Beitrag“ im Antrag,
  „laut Antrag vom …“ am Mitglied; Texte in `js/texte.js`.
- Die Edge Function `beitreten` wird neu ausgerollt (Workflow „DB ausrollen“).
- Bestehende offene Anträge ohne Beitrag: nach der Aufnahme wie bisher „Beitrag fehlt“ → „Beitrag ändern“.

## Datenschutz & Sicherheit

- **Personendaten:** Die Höhe des gewählten Beitrags wird jetzt schon mit dem Antrag erhoben (bisher erst nach der
  Aufnahme); Zweck und Rechtsgrundlage wie bei `beitraege` (Art. 6 Abs. 1 lit. b DSGVO, Anbahnung der
  Mitgliedschaft). Sichtbar nur für Vorstand und Administrator (wie der Antrag).
- **Löschung:** mit dem Antrag (Spam sofort, abgelehnt/zurückgezogen nach 6 Monaten, Konzept 3.3); nach der Aufnahme
  wie die Stammdaten. Beim Verwerfen als Spam entfallen die Protokolleinträge zum Antrag samt Beitrag (ADR 0012);
  beim Löschen abgelehnter Anträge nennt die Anleitung in `docs/dev/SUPABASE.md` das Änderungsprotokoll mit.
- **Öffentliche Schnittstelle:** nur ein zusätzliches Zahlenfeld mit fester Unter- und Obergrenze; keine neuen
  Fehlermeldungen mit Details, Begrenzung unverändert (ADR 0012).
- **`anon`** liest nur Betrag und Gültigkeitsdatum des Mindestbeitrags – keine Personendaten, keine Stimmen.
- **`security definer`** nur in `intern`, ohne Ausführungsrecht für `anon`/`authenticated`, schreibt nur die eine Zeile
  aus Daten des Antrags und nur beim Übergang „aufgenommen“ → „aktiv“; pgTAP prüft, dass ein direkt als „aktiv“
  angelegtes Mitglied (z. B. durch den Schriftwart) keine Zeile in `beitraege` erzeugt.
- **Dokumente** im Umsetzungs-PR B2c (zusammen mit der Migration): Verarbeitungsverzeichnis (Tätigkeiten „Aufnahme“
  und „Online-Beitritt“, „Beiträge“), Datenschutzhinweise für Mitglieder (Beitrag als Pflichtangabe im Antrag) und
  Datenschutzerklärung zum Online-Formular in `js/texte.js`.
- **Prüfung:** `datenschutz-pruefer` und `satzung-pruefer` für B2c.
