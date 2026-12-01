# ADR 0011: Änderungsprotokoll per Trigger

- **Status:** Angenommen (2026-11-30)
- **Datum:** 2026-12-01
- **Bezug:** [ADR 0006](0006-berechtigungen-aemter-rls.md), [ADR 0009](0009-mitglieder-aemter-konten.md), Konzept Kap. 3.3 und 6, Roadmap G6

## Kontext

Vorsitz und Stellvertretung können Ämter besetzen und beenden, der Vorstand bearbeitet Mitglieder, der Administrator
arbeitet zusätzlich per SQL. Bisher ist nicht nachvollziehbar, wer wann was geändert hat (offener Punkt aus G5a).
Später kommen Beiträge, Buchungen und Beschlüsse dazu, bei denen das für Kassenprüfung und Entlastung wichtig ist.

## Entscheidung

- **Tabelle `public.audit_log`:** Tabelle, ID des Datensatzes, betroffenes Mitglied (für Auskunft und Löschen je
  Mitglied, D1/D2), Aktion (`angelegt`, `geaendert`, `geloescht`), alte und
  neue Werte (`jsonb`), Konto (`auth.uid()`), Datenbankrolle, Zeitpunkt.
- **Datensparsam:** Bei Änderungen nur die geänderten Felder; Änderungen ohne Wirkung erzeugen keinen Eintrag. Beim
  Anlegen die neue, beim Löschen die alte Zeile.
- **Trigger `protokoll`** (after insert/update/delete, je Zeile) mit `intern.protokollieren()` (`security definer`,
  nicht aufrufbar) auf allen fachlichen Tabellen: `verein`, `mitglieder`, `aemter`, `profile`, `administratoren`.
  Neue fachliche Tabellen bekommen ihn in ihrer Migration; `rls_ueberall.test.sql` prüft das. Ausgenommen sind
  Protokolle selbst (`audit_log`, `einladungen`).
- **Wer:** Das Konto steht bei Änderungen aus der App. Ohne Konto zeigt die Rolle die Quelle: `postgres` (SQL Editor,
  Migration), `service_role` (Edge Function – wer eingeladen hat, steht in `einladungen`), `supabase_auth_admin`
  (Supabase Auth, z. B. Konto gelöscht).
- **Unveränderlich gegenüber der API:** nur lesen – auch der Administrator und der `service_role`-Schlüssel (Edge
  Functions) können Einträge weder ändern noch löschen; `TRUNCATE` und `TRIGGER` (Leeren bzw. Abschalten am Protokoll
  vorbei) hat auf den fachlichen Tabellen niemand außer dem Eigentümer. Der Datenbank-Eigentümer (SQL Editor) kann das
  Protokoll umgehen – das ist der bekannte Vollzugriff des Administrators (Konzept 10.1, Übergabe-Checkliste).
  Löschen nach Frist nur per SQL bzw. mit D2.
- **Lesen nach Tabelle und Amt:** Verlauf von Verein, Mitgliedern und Ämtern liest, wer diese Daten sieht (Vorstand,
  Administrator) – bewusst mit früheren Werten und gelöschten Mitgliedern, sonst wäre nichts nachvollziehbar; Verlauf
  der Verknüpfungen Konto ↔ Mitglied nur Vorsitz, stellv. Vorsitz und Administrator (wie `profile`); alles andere,
  auch der Verlauf der Administratoren, nur Administratoren (wie `administratoren`). Mitglieder ohne Amt sehen kein
  Protokoll.
- **Anzeige:** Die Ansicht „Verlauf“ an Datensätzen kommt mit der Detailseite des Mitglieds (M2, Mockup).

## Konsequenzen

- Jede Änderung ist nachvollziehbar, auch die per SQL; der offene Punkt aus G5a (Ämter neu besetzen) ist gelöst.
- Das Protokoll enthält Personendaten (alte Werte, z. B. frühere E-Mail-Adressen). Es wird nach 2 Jahren gelöscht
  (Konzept 3.3), also spätestens ab Ende 2028 – D2 muss bis dahin umgesetzt sein. Beim Löschen oder Anonymisieren
  eines Mitglieds (D2) löscht dieselbe Transaktion danach alle Einträge mit seiner `mitglied_id` – sonst stünden die
  entfernten Daten als „alt“ im Protokoll.
- Das Änderungsprotokoll kommt mit G7 ins Verarbeitungsverzeichnis.
- Schreiblast: ein Eintrag je geänderter Zeile – für einen kleinen Verein unerheblich (Free-Plan 500 MB).

## Nachtrag 2026-12-01 (M2b: Name im Verlauf)

Der Verlauf am Mitglied zeigt, wer geändert hat. Das Konto (`geaendert_von`) kann nur zuordnen, wer `profile` lesen
darf (Vorsitz, Stellv., Administrator). Deshalb hält der Trigger zusätzlich `geaendert_von_mitglied` fest (das Mitglied
der ändernden Person, `intern.eigenes_mitglied()`); den Namen liest der Vorstand ohnehin aus `mitglieder`. Ohne
Mitglied (SQL Editor, Edge Function, Supabase Auth) zeigt die App die Rolle als Quelle.

Damit sich aus Konto und Mitglied nicht die Zuordnung aus `profile` nachbauen lässt (die nur Vorsitz, Stellv. und
Administrator lesen), ist die Spalte `geaendert_von` über die API für niemanden mehr lesbar (Spaltenrechte); der
Administrator sieht sie im SQL Editor. Bewusst in Kauf genommen: Der Vorstand sieht, welches Mitglied geändert hat –
das sind nur Amtsträger und Administratoren, die ohnehin bekannt sind. Beim Löschen bzw. Anonymisieren eines
Mitglieds (D2) wird `geaendert_von_mitglied` in den Einträgen über andere Mitglieder auf `null` gesetzt.

## Datenschutz & Sicherheit

- RLS mit Policy je Tabellengruppe; keine Schreibrechte für `anon`, `authenticated`, `service_role`.
- Tests: `supabase/tests/aenderungsprotokoll.test.sql` (was protokolliert wird, Lesen und Ablehnung je Rolle,
  Unveränderlichkeit), `rls_ueberall.test.sql` (Trigger auf jeder fachlichen Tabelle). Zusätzlich lokal ausprobiert:
  Einladung über die Edge Function (Rolle `service_role`) und Löschen eines Kontos (Rolle `supabase_auth_admin`).

## Nachtrag 2026-12-01 (M6a: verworfene Online-Anträge)

Einzige Ausnahme von „unveränderlich“ (ADR 0012): Verwirft ein Vorstandsmitglied in der App einen unentschiedenen
Online-Antrag als Spam, ersetzt `intern.protokollieren()` die Einträge zu diesem Datensatz durch einen Eintrag
„gelöscht“ mit Person und Zeitpunkt, ohne Angaben (`alt` leer, `neu = {"verworfen": true}`, `mitglied_id` leer; nur
die zufällige ID des gelöschten Datensatzes bleibt). Auch Einträge anderer Tabellen zu diesem Datensatz entfallen. Sonst blieben Daten aus Spam zwei Jahre gespeichert. Löschen im SQL Editor bleibt unverändert.
