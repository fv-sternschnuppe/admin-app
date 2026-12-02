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

## Anmeldung einrichten (G4, einmalig, Administrator)

**web.de-Postfach** `fv.sternschnuppe@web.de`:

1. Bei web.de anmelden → *Einstellungen → POP3/IMAP Abruf* → „POP3 und IMAP Zugriff erlauben“ einschalten (sonst lehnt
   web.de den Versand über SMTP ab).
2. Das Postfach-Passwort kommt nur ins Supabase-Dashboard (Schritt 4) und in den Notfallumschlag
   ([UEBERGABE.md](UEBERGABE.md)) – nirgends sonst. Wer es kennt, hat vollen Zugriff auf das Postfach.

**Supabase-Dashboard** (Projekt `sternschnuppe`):

3. *Authentication → Sign In / Providers:* **Email** eingeschaltet, *Allow new users to sign up* **aus**,
   *Confirm email* an (Standard). *Email OTP Expiration* 3600 Sekunden (= „Link gilt eine Stunde“).
4. *Authentication → Emails → SMTP Settings:* *Enable custom SMTP* an
   - Sender email `fv.sternschnuppe@web.de`, Sender name `Förderverein Sternschnuppe`
   - Host `smtp.web.de`, Port `587`, Username `fv.sternschnuppe@web.de`, Password: Postfach-Passwort
   - *Minimum interval between emails* 60 Sekunden (passt zu „Erneut senden“ in der App)
   - *Authentication → Rate Limits → Emails sent per hour*: niedrig, z. B. 15 – schützt das web.de-Postfach vor
     einer Sperre, falls jemand massenhaft Anmeldelinks anfordert
5. *Authentication → Emails → Templates:* Inhalt und Betreff aus dem Repository übernehmen:
   - *Invite user*: Betreff „Einladung zur Vereinsverwaltung“, Inhalt `supabase/templates/invite.html`
   - *Magic Link*: Betreff „Dein Anmeldelink“, Inhalt `supabase/templates/magic_link.html`
   (jeweils ohne die Kommentarzeilen am Anfang). Die Vorlagen verlinken auf `{{ .SiteURL }}#/anmelden/link?…`
   – die App löst den Link erst nach einem Klick ein (ADR 0004 Nachtrag).
6. *Authentication → URL Configuration:* *Site URL* `https://fv-sternschnuppe.github.io/admin-app/` – **mit „/“ am
   Ende**, die Vorlagen hängen `#/anmelden/link…` direkt an. Unter *Redirect URLs* nur dieselbe Adresse (kein
   `localhost`).

**Ausprobieren:**

7. *Authentication → Users → Invite user* mit der eigenen Adresse. Die Einladung (deutsch) kommt von
   `fv.sternschnuppe@web.de`; der Link öffnet die App, „Einladung annehmen“ meldet an. Einladungen gelten wie
   Anmeldelinks eine Stunde – sonst im Dashboard erneut einladen.
8. Abmelden, auf der Anmeldeseite die Adresse eingeben → Mail „Dein Anmeldelink“ → Link öffnen → „Jetzt anmelden“.
9. Eine nicht eingeladene Adresse eingeben: Die App zeigt dieselbe Bestätigung, es kommt aber keine Mail.

Weitere Vorstandsmitglieder lädt der Administrator bis G5 ebenso im Dashboard ein. Wer eingeladen ist, muss zuerst die
Einladung annehmen; vorher kommt auch kein Anmeldelink. Kommt keine Mail an: Spam-Ordner, dann *Authentication →
Logs* im Dashboard (z. B. Anmeldung bei web.de abgelehnt → Schritt 1 prüfen). Das genaue Tageslimit von web.de für
den Versand ist nicht veröffentlicht; für einige Anmeldelinks am Tag reicht es.

**Lokal:** `npm run db:start` startet auch Mailpit (Postfach für Tests, http://127.0.0.1:54324). Einladen lokal:
`curl -X POST "$API_URL/auth/v1/invite" -H "apikey: $SERVICE_ROLE_KEY" -H "Authorization: Bearer $SERVICE_ROLE_KEY"
-H "Content-Type: application/json" -d '{"email":"carla.kasse@example.org"}'` (Werte aus `npx supabase status -o env`).

## Ersteinrichtung von Mitglied, Amt und Administrator (G5a, einmalig)

Nach dem Ausrollen der Migration `20261130200000_mitglieder_aemter.sql` hat noch niemand Rechte. Der Administrator
richtet sich einmalig im Dashboard unter *SQL Editor* ein (Werte anpassen; die E-Mail ist die des eigenen Kontos):

```sql
-- 1. Sich selbst als Administrator eintragen (Konto muss existieren: Einladung angenommen)
insert into public.administratoren (user_id)
select id from auth.users where email = 'eigene.adresse@example.org';

-- 2. Sich selbst als Mitglied anlegen, mit dem Konto verknüpfen und das Amt eintragen
with m as (
  insert into public.mitglieder (art, vorname, nachname, email, eingetreten_am)
  values ('natuerlich', 'Vorname', 'Nachname', 'eigene.adresse@example.org', '2026-11-22')
  returning id
), p as (
  insert into public.profile (user_id, mitglied_id)
  select u.id, m.id from auth.users u, m where u.email = 'eigene.adresse@example.org'
)
insert into public.aemter (mitglied_id, amt, art, von)
select id, 'kassenwart', 'gewaehlt', '2026-11-22' from m;
```

Ämter: `vorsitz`, `stv_vorsitz`, `kassenwart`, `schriftwart`. Weitere Vorstandsmitglieder: Mitglied und Amt per SQL anlegen (ohne Schritt 1 und ohne `profile`),
dann in der App unter *Einstellungen → Vorstand & Konten* einladen (G5c). Mitglieder anlegen in der App folgt mit M2. Prüfen: *Table Editor* → `aemter` zeigt die Einträge;
ein Doppelbesetzen desselben Amts lehnt die Datenbank ab.

## Edge Function `einladen` (G5c)

- **Ausrollen:** automatisch mit „DB ausrollen“, sobald sich `supabase/functions/` auf `main` ändert (oder von Hand
  ohne Probelauf). Prüfen im Dashboard unter *Edge Functions*: `einladen` ist vorhanden.
- **Optional:** *Edge Functions → Secrets* `ERLAUBTE_URSPRUENGE` = `https://fv-sternschnuppe.github.io` (ohne den
  Eintrag gilt dieser Wert plus lokale Entwicklung).
- **Lokal:** `npx supabase start` startet die Edge Runtime mit (Docker). Aufruf aus der App unter
  *Einstellungen → Vorstand & Konten*; die Mail landet in Mailpit (http://127.0.0.1:54324).
- **Fehlersuche:** Dashboard → *Edge Functions → einladen → Logs* (dort nur Status und Fehlercode; die App zeigt
  verständliche Meldungen).
- **„Für diese Adresse gibt es schon ein Konto“:** Die Funktion verknüpft bestehende, bestätigte Konten nie selbst
  (es könnte z. B. das Konto des Administrators sein). Der Administrator prüft unter *Authentication → Users*, ob das
  Konto der Person gehört, und verknüpft es per SQL wie in der Ersteinrichtung (`insert into public.profile …`).

## Edge Function `beitreten` (M6a, ADR 0012)

Öffentliches Formular „Mitglied werden“ – ohne Anmeldung (`verify_jwt = false`). Schreibt nur über
`public.beitritt_anlegen` (Begrenzung, Dubletten, feste Werte).

- **Pflicht nach dem ersten Ausrollen:** *Edge Functions → Secrets* `BEITRITT_SALZ` = langer Zufallswert (z. B.
  `openssl rand -hex 32`), nirgends sonst speichern. Ohne Salz antwortet die Funktion mit 500 (Log: `kein-salz`).
  Ein neues Salz macht nur die Begrenzung des laufenden Tages wirkungslos.
- **Absender:** Die Funktion nimmt die IP-Adresse aus `X-Forwarded-For` (nur als Hash mit Datum und Salz).
  Standard ist der erste Eintrag (vom Absender fälschbar; die Gesamtgrenzen schützen trotzdem). Ist am Projekt
  geklärt, welcher Eintrag von Supabase stammt, setzt *Edge Functions → Secrets* `ABSENDER_STELLE` = Stelle von
  rechts (1 = letzter Eintrag).
- **Grenzen** (in `beitritt_anlegen`): 3 Versuche je Absender und Stunde, 50 Versuche in 24 Stunden, 30
  unentschiedene Online-Anträge. Erreicht → die Seite verweist auf Papier und E-Mail.
- **Lokal:** `printf 'BEITRITT_SALZ=lokal\n' > /tmp/beitritt.env && npx supabase functions serve --env-file /tmp/beitritt.env`;
  Aufruf `POST http://127.0.0.1:54321/functions/v1/beitreten` mit `Content-Type: application/json`.
- **Spam:** verwirft jedes Vorstandsmitglied in der App (nur unentschiedene Online-Anträge); im Änderungsprotokoll
  bleibt nur „gelöscht“ mit Person und Zeitpunkt. Wer wann verworfen hat:
  `select geaendert_am, geaendert_von_mitglied from public.audit_log where neu ->> 'verworfen' = 'true';`

## Impressum (G7)

Name und Anschrift kommen aus der Tabelle `verein`. Die Namen der gesetzlichen Vertreter (Vorsitz und stellv.
Vorsitz, § 26 BGB) und – nach der Eintragung – das Vereinsregister trägt der Administrator im SQL Editor ein; sie
gehören nicht ins Repository. Solange sie fehlen, nennt das Impressum allgemein „den Vorstand nach § 26 BGB“.

```sql
update public.verein set
  vertreten_durch = 'Vorname Name (Vorsitz), Vorname Name (stellv. Vorsitz)',
  registereintrag = 'Amtsgericht …, VR …';   -- bis zur Eintragung weglassen (null)
```

**Vor der Inbetriebnahme Pflicht** (§ 5 DDG verlangt die Namen der Vertretungsberechtigten), danach nach jeder
Vorstandswahl ([Übergabe-Checkliste](UEBERGABE.md)). Nur Namen und Amt, keine privaten Anschriften.

## Bankverbindung des Vereins (B4a, ADR 0016)

Die IBAN für Mahnschreiben liegt in `public.verein_intern` (nicht öffentlich; lesen nur Vorstand und Administrator).
Bis zur Eingabemaske in B5 trägt der Administrator sie im SQL Editor ein – Leerzeichen und Kleinbuchstaben sind
erlaubt, die Datenbank vereinheitlicht und prüft die Prüfziffer:

```sql
update public.verein_intern set
  iban = 'DE.. .... .... .... .... ..',        -- Vereinskonto
  kontoinhaber = null,                          -- null: Name aus `verein`
  kreditinstitut = 'Name der Bank';
```

Fehlt die IBAN, enthält das Mahnschreiben eine leere Zeile zum Ausfüllen. Nur im SQL Editor pflegen – über den Dienst
`service_role` scheitert die Änderung (keine Ausführung der IBAN-Prüfung).

Die **Gläubiger-ID** (B5a, ADR 0017; von der Deutschen Bundesbank) steht in derselben Zeile und wird ebenso geprüft
(Prüfziffer). Seit B5b pflegen Kassenwart, Vorsitz, Stellvertretung und Administrator Bankverbindung und Gläubiger-ID
in der App unter **Einstellungen → Verein**; im SQL Editor nur noch zur Einrichtung:

```sql
update public.verein_intern set glaeubiger_id = 'DE..ZZZ...........';
```

**Lastschrift-Mandate** (`mandate`, `mandat_konten`, `vorabinformationen`): Die vollständige IBAN eines Mandats liest
in der App nur der Kassenwart; im Änderungsprotokoll steht sie nur gekürzt. Im SQL Editor ist sie sichtbar – dort
nur zur Löschung (unten) oder zur Klärung mit dem Kassenwart ansehen.

**Lastschriftläufe** (`lastschrift_laeufe`, `lastschriften`, B5d): lesen nur der Kassenwart, schreiben nur über
`lastschriftlauf_anlegen`, `lastschriftlauf_verwerfen`, `lastschriftlauf_gutschreiben` und `ruecklastschrift_erfassen`.
Die SEPA-Datei entsteht im Browser und wird nicht gespeichert. Zahlungen mit Art „Lastschrift“ entstehen nur über
„Einzug gutgeschrieben“; im SQL Editor nichts davon von Hand ändern.

**Kasse** (`konten`, `kategorien`, `buchungen`, K1a, ADR 0018): buchen, umbuchen und stornieren nur der Kassenwart über
`buchen`, `umbuchen` und `buchung_stornieren`. Buchungen sind **auch im SQL Editor unveränderlich** (Trigger, auch gegen `truncate`) – Fehler
stornieren. Trigger nie abschalten (`disable trigger`, `session_replication_role`); das Änderungsprotokoll und die
Kassenprüfung würden es zeigen. Auskunft an Dritte (Spender, Händler): Suche in `buchungen.gegenpartei` (D4).
Zahlungen zum Beitrag, „Einzug gutgeschrieben“ und Rücklastschriften buchen automatisch (K1c) – sobald das Konto
eingerichtet ist, ab dessen Stichtag. Anfangsbestand und Stichtag trägt der Kassenwart in der App ein (Kasse → Konten &
Kategorien → „Einrichten“, einmalig; die Einrichtung bucht ab dem Stichtag nach, danach fest). Im SQL Editor
gleichwertig (nur mit dem Konto des Kassenwarts sinnvoll, da die Funktion das Amt prüft):

```sql
select public.konto_einrichten((select id from public.konten where art = 'giro'), 102000, '2027-01-01');  -- Cent
```

Die Migration K1c hat `zahlungen` für `service_role` schreibgeschützt (sonst buchten Edge Functions über den Trigger).

**Belege** (`belege`, Speicherbereich `belege`, K2a, ADR 0019): hochladen nur der Kassenwart, lesen Vorstand und
Administrator; Dateien im Dashboard nie ersetzen oder löschen (die Prüfsumme würde es zeigen). Dateien ohne Beleg
(abgebrochener Upload) bzw. zurückgezogene, die noch im Speicher liegen – auch unter `auslagen/` (Belege zu Anträgen
auf Auslagenersatz, K4a, ADR 0020: Datei ohne Antrag, oder Antrag abgelehnt bzw. zurückgezogen):

```sql
select o.name, o.created_at from storage.objects o
 where o.bucket_id = 'belege'
   and ((not exists (select 1 from public.belege b where b.pfad = o.name)
         and intern.auslage_datei(o.name) in ('keiner', 'beendet'))
        or exists (select 1 from public.belege b where b.pfad = o.name and b.rueckzug_freigegeben_am is not null));
```

**Auslagen** (`auslagen`, `auslage_konten`, K4a, ADR 0020): einreichen jedes Vorstandsmitglied, freigeben bzw. ablehnen
jedes andere (nicht für sich, nicht wer erfasst hat – auch im SQL Editor), erstatten nur der Kassenwart; die IBAN liest nur
der Kassenwart, sie wird mit Erstattung, Ablehnung oder Rückzug gelöscht.

Löschen nur über die App bzw. die Storage-API (SQL-`delete` auf `storage.objects` ist gesperrt). **Sicherung:**
`pg_dump` sichert die Dateien nicht – bis D3 bleiben die Papierbelege maßgeblich; Dateien bei Bedarf im Dashboard
(Storage → belege) herunterladen.

## Änderungsprotokoll (G6)

Jede Änderung an Verein, Mitgliedern, Ämtern, Konten und Administratoren landet in `public.audit_log` (ADR 0011) – auch
Änderungen im SQL Editor (Rolle `postgres`). Ansehen im SQL Editor:

```sql
select geaendert_am, tabelle, aktion, alt, neu, rolle, u.email as von
from public.audit_log l left join auth.users u on u.id = l.geaendert_von
order by l.id desc limit 50;
```

Einträge lassen sich über die API nicht ändern oder löschen.

### Fristen von Hand löschen (bis D2, jedes Quartal)

Die Datenschutzerklärung sagt zu: Anmelde- und Sitzungsprotokolle nach 90 Tagen, Änderungs- und Einladungsprotokoll
nach 2 Jahren (Konzept 3.3). Bis D2 das automatisch erledigt, führt der Administrator im SQL Editor jedes Quartal aus
(Termin im Vorstandskalender):

```sql
delete from auth.audit_log_entries where created_at < now() - interval '90 days';
delete from auth.sessions where coalesce(refreshed_at, updated_at, created_at) < now() - interval '90 days';
delete from public.audit_log where geaendert_am < now() - interval '2 years';
delete from public.einladungen where eingeladen_am < now() - interval '2 years';
```

Abgelehnte und zurückgezogene Aufnahmeanträge nach 6 Monaten löschen – samt Verlauf und Löscheintrag (in einem
Block ausführen; getrennte Anweisungen, damit auch der vom Trigger geschriebene Löscheintrag erfasst wird):

```sql
begin;
create temp table weg on commit drop as
  select id from public.mitglieder
  where (status = 'abgelehnt' and beschluss_am < intern.heute() - interval '6 months')
     or (status = 'zurueckgezogen' and antrag_am < intern.heute() - interval '6 months');
delete from public.mitglieder where id in (select id from weg);
delete from public.audit_log where mitglied_id in (select id from weg);
commit;
```

IBAN beendeter Lastschrift-Mandate 14 Monate nach dem letzten Einzug bzw. dem Ende löschen (ADR 0017; Mandat mit
gekürzter IBAN bleibt):

```sql
delete from public.mandat_konten k
 using public.mandate m
 where m.id = k.mandat_id
   and (
     -- beendet: 14 Monate nach dem letzten Einzug bzw. dem Ende
     (m.beendet_am is not null
      and greatest(m.beendet_am, coalesce(m.letzter_einzug, m.beendet_am)) < intern.heute() - interval '14 months')
     -- nicht beendet, aber Mitglied ausgetreten oder Mandat verfallen (36 Monate ohne Einzug) – dann auch beenden lassen
     or exists (select 1 from public.mitglieder x where x.id = m.mitglied_id
                 and x.ausgetreten_am < intern.heute() - interval '14 months')
     or coalesce(m.letzter_einzug, m.gueltig_ab) < intern.heute() - interval '50 months'
   );
```

Mahnungen ein Jahr nach Ende des Jahres löschen, in dem der gemahnte Beitrag beglichen oder seine Sollstellung
storniert wurde – nicht bei ausgeschlossenen Mitgliedern (dort gilt die Frist der Angaben zum Ende, ADR 0016):

```sql
delete from public.mahnungen m
 using public.sollstellungen s
 where s.id = m.sollstellung_id
   and not exists (select 1 from public.mitglieder x where x.id = m.mitglied_id and x.status = 'ausgeschlossen')
   and coalesce(
         s.storniert_am::date,
         (select max(z.eingang_am) from public.zahlungen z
           where z.sollstellung_id = s.id and z.storniert_am is null
          having sum(z.betrag) >= s.betrag)
       ) < make_date(extract(year from intern.heute())::int - 1, 1, 1);
```

Wird ein Mitglied gelöscht, auch seine Protokolleinträge löschen:
`delete from public.audit_log where mitglied_id = '<id>';` (Einladungen fallen mit dem Mitglied weg).

## Betrieb

- **Keep-alive** (`.github/workflows/keep-alive.yml`): Montag und Donnerstag eine Leseabfrage, damit das Projekt im
  Free-Plan nicht nach 7 Tagen pausiert. Schlägt er fehl, im Supabase-Dashboard prüfen, ob das Projekt pausiert ist
  (*Restore project*).
- **DB ausrollen** (`.github/workflows/db-ausrollen.yml`): bei neuen Migrationen auf `main` automatisch, sonst von Hand.
  Neue Frontend-Funktionen, die eine neue Migration brauchen, erst nach erfolgreichem Ausrollen nutzen.
- **Sicherung:** folgt mit Schritt D3 (verschlüsselt). Bis dahin enthält die Datenbank nur die öffentlichen Vereinsdaten.
