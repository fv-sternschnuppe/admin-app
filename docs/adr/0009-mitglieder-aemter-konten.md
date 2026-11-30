# ADR 0009: Mitglieder, Ämter und Konten

- **Status:** Angenommen (2026-11-30)
- **Datum:** 2026-11-30
- **Bezug:** [ADR 0006](0006-berechtigungen-aemter-rls.md), Konzept Kap. 2.1, 2.6, 4; Satzung §§ 4, 7

## Kontext

G5 führt die ersten Tabellen mit Personendaten ein und legt fest, wie aus einem Konto (Supabase Auth) Rechte werden.
Die Rechte folgen dem Amt (ADR 0006); der Vorstand wechselt alle zwei Jahre; anfangs gibt es nur einen Administrator.

## Entscheidung

- **`mitglieder`**: Grunddaten (Art nach § 4 Abs. 1, Name bzw. Organisation, E-Mail, Ein-/Austritt). Anschrift, Status,
  Beitrag folgen mit Phase 2.
- **`aemter`**: Mitglied, Amt (§ 7 Abs. 1: Vorsitz, stellv. Vorsitz, Kassenwart, Schriftwart/Kassenprüfer), Art
  (gewählt/hinzugewählt), `von`, `bis` (`null` = im Amt bis zur Neuwahl). Jedes Amt zu jedem Zeitpunkt höchstens einmal
  und **jede Person höchstens ein Amt zugleich** (Ausschlussbedingungen; vier getrennte Ämter nach § 7 Abs. 1, Kasse
  und Kassenprüfung nie in einer Hand). Ein Amt nur für Mitglieder (Trigger, § 7 Abs. 1). Ämter werden beendet
  (`bis`), nicht gelöscht; `mitglied_id`, `amt` und `von` sind nach dem Eintragen nicht änderbar (Spaltenrechte) –
  Fehleingaben löscht der Administrator.
- **Austritt beendet Ämter fest:** Ein Trigger setzt beim Austritt `aemter.bis`; ein späteres Zurücksetzen des
  Austritts lässt ein Amt nicht wieder aufleben (§ 7 Abs. 1). **Ein- und Austritt ändern nur Vorsitz, stellv. Vorsitz
  und Administrator** – sonst könnte jedes Vorstandsmitglied über den Austritt anderen die Rechte entziehen.
  `mitglieder.id` ist nicht änderbar.
- **`profile`**: Konto ↔ Mitglied (1:1). Ein Konto ohne Verknüpfung sieht nichts.
- **`administratoren`**: technische Rolle für Einrichtung und Notfall; nur per SQL im Dashboard pflegbar (keine
  Schreibrechte über die API). Administratoren haben kein Amt, dürfen aber Mitglieder, Ämter und Verknüpfungen pflegen.
- **Hilfsfunktionen** `intern.hat_amt(…)`, `intern.ist_vorstand()`, `intern.ist_admin()`, `intern.eigenes_mitglied()`
  im Schema `intern` (von der API nicht angeboten, für `anon` gesperrt), `security definer`, fester `search_path`.
  Ein Amt zählt nur innerhalb der Amtszeit und solange die Mitgliedschaft besteht (§ 7 Abs. 1).

| Tabelle | lesen | anlegen/ändern | löschen |
|---|---|---|---|
| `mitglieder` | Vorstand, Admin, eigene Zeile | Vorstand, Admin (Ein-/Austritt: Vorsitz, stellv. Vorsitz, Admin) | Admin |
| `aemter` | Vorstand, Admin, eigene Ämter | eintragen/beenden: Vorsitz, stellv. Vorsitz, Admin | Admin (Fehleingaben) |
| `profile` | Vorsitz, stellv. Vorsitz, Admin, eigene Zeile | Admin (ab G5c: Einladung) | Admin |
| `administratoren` | eigene Zeile | – (nur SQL) | – (nur SQL) |

`anon` hat auf keine dieser Tabellen Rechte.

## Konsequenzen

- Die Ersteinrichtung (eigenes Mitglied, Amt, Verknüpfung, Administrator) erfolgt einmalig per SQL im Dashboard
  (docs/dev/SUPABASE.md); danach pflegen Vorsitz bzw. Administrator in der App (G5b/G5c, Phase 2).
- Mitglieder ohne Amt sehen nur sich selbst; Änderungen an den eigenen Daten kommen mit der Selbstauskunft (D4).
- Ein Amtswechsel nach der MV wirkt sofort auf die Rechte (Datum `bis`/`von`).
- **Restrisiko bis zum Änderungsprotokoll (G6):** Vorsitz bzw. stellv. Vorsitz können Ämter beenden und neu besetzen
  – das ist ihre Aufgabe (§ 7 Abs. 1, Hinzuwahl), lässt sich aber bis G6 nicht nachvollziehen. Ebenso behalten
  Administratoren ihre Rechte unabhängig von Amt und Mitgliedschaft; beim Wechsel des Administrators den Eintrag in
  `administratoren` entfernen (docs/dev/UEBERGABE.md).

## Datenschutz & Sicherheit

Neue Personendaten: Name, Organisation, E-Mail, Ein-/Austrittsdatum, Ämter. Zugriff nur Vorstand und Administrator;
Tests in `supabase/tests/mitglieder_aemter.test.sql` (Zugriff und Ablehnung je Rolle). Aufnahme ins
Verarbeitungsverzeichnis und Löschkonzept mit G7/D2.

## Nachtrag 2026-12-01 (M4a: Ende der Mitgliedschaft)

- Angaben zur Kündigung (`kuendigung_am` Eingang, `kuendigung_form`) und zum Ausschluss (`ausschluss_am`,
  `ausschluss_form`, Stimmen ja/nein/Enthaltungen – **keine Gründe**, die stehen im Protokoll).
- Der Status-Trigger gibt die Endzustände frei – nur für Vorsitz, stellv. Vorsitz und Administrator – und setzt das
  Austrittsdatum selbst: Kündigung → `intern.kuendigung_wirksam_zum` (31.12., ab 4.12. Folgejahr, F13), Ausschluss →
  Beschlusstag (F14) nur bei Zweidrittelmehrheit der gültigen Stimmen (`intern.ausschluss_beschlossen`, § 4 Abs. 4,
  § 7 Abs. 5), Tod/Erlöschen → angegebenes Datum (nicht in der Zukunft). Beide Funktionen spiegeln
  `js/regeln/mitgliedschaft.js` und sind mit denselben Fällen getestet.
- Ämter enden mit dem Austritt (Trigger aus G5a, jetzt auch, wenn der Status-Trigger das Datum setzt) – damit enden
  auch die Rechte (`hat_amt`). Bestand: Mitglieder mit künftigem Austritt gelten als gekündigt.
- Angaben zu Kündigung und Ausschluss **und das Austrittsdatum** nur zusammen mit dem Statuswechsel, danach fest
  (Trigger, auch für den Vorsitz; Korrekturen per SQL durch den Administrator); an aktiven Mitgliedern gar nicht
  (Constraint). Ein „ausgetreten“ übernimmt das feste Ende der Kündigung (kein Vorziehen). Ausschluss oder Tod nach
  einer Kündigung nur vor deren Ende. Auslegungen zum Ausschluss und zur Kündigung: Konzept Kap. 9 Nr. 11–14. Enthaltungen werden nicht gespeichert (für die
  Zweidrittelmehrheit ohne Bedeutung).
- **Hingenommen:** Kein Vier-Augen-Prinzip beim Ausschluss – der stellv. Vorsitz kann z. B. allein den Ausschluss
  des Vorsitzes mit Stimmen eintragen (wie seit G5a beim Austritt). Der Beschluss selbst fällt im Vorstand und steht
  im Protokoll; die Änderung steht im Änderungsprotokoll.
- Tests: `supabase/tests/austritt.test.sql`.

## Nachtrag 2026-12-01 (M3a: Aufnahme)

- `mitglieder.status` (Enum wie `js/regeln/mitgliedschaft.js`) mit Angaben zum Antrag (`antrag_am`, `antrag_form`,
  `datenschutzhinweis`), zum Beschluss des Vorstands (`beschluss_am`, `beschluss_form` Sitzung/Umlauf – bewusst kein
  Freitext, damit keine Ablehnungsgründe notiert werden, § 4 Abs. 2) und zur Aushändigung (`ausgehaendigt_am`, `aushaendigung_art`). `eingetreten_am` ist leer,
  solange keine Mitgliedschaft besteht, und gleich dem Tag der Aushändigung (§ 4 Abs. 2).
- Trigger `status_pruefen` erzwingt die Übergänge aus M1 (inkl. F12 „zurückgezogen“, Tod/Erlöschen je Art) für die
  App; der Administrator kann im SQL Editor korrigieren (Änderungsprotokoll). Neu angelegt wird nur „beantragt“ oder
  „aktiv“ (bestehendes Mitglied, M2).
- Den **ersten** Eintritt trägt jedes Vorstandsmitglied ein, aber nur als Aushändigung nach der Annahme
  (`eingetreten_am = ausgehaendigt_am`, nicht in der Zukunft; Mockup M3, Entscheidung 3); einen bestehenden Eintritt,
  und den Austritt ändern weiter nur Vorsitz, Stellv., Administrator. Kein Amt ohne Eintritt. Das Ende der
  Mitgliedschaft (Status gekündigt, ausgeschlossen, verstorben, erloschen, ausgetreten) ist in der App erst mit M4
  möglich – dann mit Austrittsdatum und Folgen für Amt und Rechte. Die Edge Function für Online-Anträge (M6) muss
  „beantragt“ selbst sicherstellen (der Trigger gilt nur für `authenticated`).
- **Entschieden (F15):** Bestehende Mitglieder (Altbestand, M2) legt jedes Vorstandsmitglied direkt als „aktiv“
  mit Eintritt an; das umgeht das Aufnahmeverfahren, ist aber für die Ersterfassung nötig und steht im
  Änderungsprotokoll. Status und Austrittsdatum werden mit M4 aneinander gekoppelt.
- Anträge sehen wie alle Mitgliederdaten nur Vorstand und Administrator. Abgelehnte und zurückgezogene Anträge werden
  nach 6 Monaten gelöscht (Konzept 3.3; bis D2 von Hand). Tests: `supabase/tests/aufnahme.test.sql`.

## Nachtrag 2026-12-01 (M2a: weitere Grunddaten)

- Neue Spalten in `mitglieder` (Konzept 2.1, Mockup M2): `strasse`, `plz`, `ort` (Anschrift für Briefe,
  Einladungen per Post und Zuwendungsbestätigungen), `telefon` (freiwillig), `ansprechperson` (nur Organisationen,
  stimmt für sie ab – F11), `volljaehrig` (ja/nein/nicht angegeben, nur natürliche Personen – F2, kein Geburtsdatum).
- Prüfungen in der Datenbank: Anschrift nur vollständig (Straße, PLZ, Ort zusammen), PLZ fünf Ziffern (nur
  Deutschland), Telefon nur Ziffern und Trennzeichen, keine leeren Texte, Ansprechperson und Volljährigkeit je Art.
  **Pflicht** ist die Anschrift in der Oberfläche (M2b); die Datenbank lässt sie für den Bestand leer.
- Rechte unverändert: Lesen und Ändern wie die übrigen Grunddaten (Vorstand, Administrator; Mitglieder lesen sich
  selbst). **Abweichung von Konzept Kap. 4:** Mitglieder ändern ihre Kontaktdaten noch nicht selbst; Berichtigung über
  den Vorstand, bis zur Selbstauskunft (D4). Ein Wechsel der Art verlangt das Leeren von Ansprechperson bzw.
  Volljährigkeit (die Oberfläche M2b erledigt das). Änderungen landen im Änderungsprotokoll (ADR 0011). Tests: `supabase/tests/mitglieder_kontakt.test.sql`.
