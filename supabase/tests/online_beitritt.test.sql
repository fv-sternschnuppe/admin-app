-- M6a (ADR 0012): Online-Beitritt – beitritt_anlegen (nur service_role, feste Werte, Begrenzung, Dubletten),
-- „Online“ nur über das Formular, Spam verwerfen je Rolle, Protokoll ohne Angaben.
begin;
select * from no_plan();

create function pg_temp.als(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
$$;
create function pg_temp.zeilen(befehl text) returns int language plpgsql as $$
declare n int;
begin
  execute 'with x as (' || befehl || ' returning 1) select count(*)::int from x' into n;
  return n;
end $$;
grant execute on function pg_temp.zeilen(text) to authenticated;

create function pg_temp.antrag(email text, nachname text default 'Sonnenschein') returns jsonb language sql as $$
  select jsonb_build_object('art', 'natuerlich', 'vorname', 'Sonja', 'nachname', nachname, 'strasse', 'Sonnenallee 1',
    'plz', '27793', 'ort', 'Wildeshausen', 'email', email, 'volljaehrig', true, 'satzung', true, 'datenschutz', true, 'beitrag', 2400,
    'kontoinhaber', 'Sonja Sonnenschein', 'iban', 'DE12 5001 0517 0648 4898 90', 'mandat', true, 'mandat_fassung', 1)
$$;
grant execute on function pg_temp.antrag(text, text) to service_role;
-- Hashes (64 Hex-Zeichen) für Absender
create function pg_temp.h(n int) returns text language sql as $$ select lpad(to_hex(n), 64, '0') $$;
grant execute on function pg_temp.h(int) to service_role;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000000001', 'anna.beispiel@example.org'),
  ('00000000-0000-4000-8000-000000000004', 'david.schreiber@example.org'),
  ('00000000-0000-4000-8000-000000000003', 'carla.kasse@example.org'),
  ('00000000-0000-4000-8000-000000000005', 'emil.regenbogen@example.org'),
  ('00000000-0000-4000-8000-000000000006', 'ohne.mitglied@example.org'),
  ('00000000-0000-4000-8000-0000000000a1', 'admin@example.org');
insert into public.mitglieder (id, art, vorname, nachname, eingetreten_am) values
  ('10000000-0000-4000-8000-000000000001', 'natuerlich', 'Anna', 'Beispiel', '2026-11-22'),
  ('10000000-0000-4000-8000-000000000003', 'natuerlich', 'Carla', 'Kasse', '2026-11-22'),
  ('10000000-0000-4000-8000-000000000004', 'natuerlich', 'David', 'Schreiber', '2026-11-22'),
  ('10000000-0000-4000-8000-000000000005', 'natuerlich', 'Emil', 'Regenbogen', '2026-11-22');
update public.mitglieder set email = 'emil.regenbogen@example.org' where nachname = 'Regenbogen';
insert into public.profile (user_id, mitglied_id) values
  ('00000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001'),
  ('00000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000003'),
  ('00000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000004'),
  ('00000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000005');
insert into public.administratoren (user_id) values ('00000000-0000-4000-8000-0000000000a1');
insert into public.aemter (mitglied_id, amt, von) values
  ('10000000-0000-4000-8000-000000000001', 'vorsitz', '2026-11-22'),
  ('10000000-0000-4000-8000-000000000003', 'kassenwart', '2026-11-22'),
  ('10000000-0000-4000-8000-000000000004', 'schriftwart', '2026-11-22');

-- Rechte: nur service_role ruft beitritt_anlegen; die Tabelle der Versuche erreicht niemand über die API
select ok(has_function_privilege('service_role', 'public.beitritt_anlegen(text, jsonb)', 'execute'), 'service_role darf beitritt_anlegen');
select ok(not has_function_privilege('anon', 'public.beitritt_anlegen(text, jsonb)', 'execute'), 'anon nicht');
select ok(not has_function_privilege('authenticated', 'public.beitritt_anlegen(text, jsonb)', 'execute'), 'authenticated nicht');
select ok(not has_table_privilege('anon', 'intern.beitritt_versuche', 'select') and not has_table_privilege('authenticated', 'intern.beitritt_versuche', 'select'), 'Versuche für anon und authenticated unsichtbar');
select ok(not has_column_privilege('authenticated', 'public.mitglieder', 'satzung_anerkannt', 'INSERT')
  and not has_column_privilege('authenticated', 'public.mitglieder', 'satzung_anerkannt', 'UPDATE'), 'satzung_anerkannt setzt kein angemeldeter Nutzer');
select ok(has_column_privilege('authenticated', 'public.mitglieder', 'antrag_form', 'INSERT'), 'Anlegen mit den übrigen Spalten weiter möglich');
select table_privs_are('intern', 'beitritt_versuche', 'anon', array[]::text[], 'Versuche: anon ohne Rechte');
select table_privs_are('intern', 'beitritt_versuche', 'authenticated', array[]::text[], 'Versuche: authenticated ohne Rechte');
select table_privs_are('intern', 'beitritt_versuche', 'service_role', array['SELECT', 'INSERT', 'DELETE'], 'Versuche: service_role lesen, zählen, aufräumen');

-- Anlegen als service_role: feste Werte
set local role service_role;
select is(public.beitritt_anlegen(pg_temp.h(1), pg_temp.antrag('sonja.sonnenschein@example.org')), 'eingegangen', 'Antrag angenommen');
reset role;
select is((select row(status::text, antrag_form, antrag_am, datenschutzhinweis, satzung_anerkannt, volljaehrig, eingetreten_am, beschluss_am)::text
  from public.mitglieder where email = 'sonja.sonnenschein@example.org'),
  row('beantragt', 'online', (now() at time zone 'Europe/Berlin')::date, true, true, true, null::date, null::date)::text, 'feste Werte: beantragt, online, heute, Erklärungen, kein Eintritt');
select is((select count(*)::int from public.audit_log where tabelle = 'mitglieder' and aktion = 'angelegt' and rolle = 'service_role'), 1, 'Eingang im Protokoll (Zeitpunkt)');

set local role service_role;
-- Dublette (andere Schreibweise): gleiche Antwort, nichts angelegt
select is(public.beitritt_anlegen(pg_temp.h(2), pg_temp.antrag(' Sonja.Sonnenschein@Example.org ')), 'eingegangen', 'Dublette: gleiche Antwort');
-- nur zählen (ungültige Eingabe, verstecktes Feld, zu schnell)
select is(public.beitritt_anlegen(pg_temp.h(3), null), 'gezaehlt', 'nur gezählt');
-- zusätzliche Schlüssel ändern nichts an den festen Werten
select is(public.beitritt_anlegen(pg_temp.h(13), pg_temp.antrag('trick@example.org', 'Trick') || '{"status": "aktiv", "eingetreten_am": "2026-01-01", "antrag_form": "papier", "beschluss_am": "2026-01-01", "id": "10000000-0000-4000-8000-000000000001"}'), 'eingegangen', 'Antrag mit Zusatzschlüsseln');
-- bestehendes Mitglied mit derselben Adresse: gleiche Antwort, nichts angelegt
select is(public.beitritt_anlegen(pg_temp.h(14), pg_temp.antrag('Emil.Regenbogen@example.org', 'Regenbogen')), 'eingegangen', 'Mitglied mit derselben Adresse: gleiche Antwort');
select throws_ok($$ select public.beitritt_anlegen(pg_temp.h(15), pg_temp.antrag('ohne.art@example.org') - 'art') $$, '23514', null, 'ohne Art abgelehnt');
-- Organisation: Felder der Person werden nicht übernommen
select is(public.beitritt_anlegen(pg_temp.h(4), jsonb_build_object('art', 'juristisch', 'vorname', 'X', 'organisation', 'Bäckerei Krümel GmbH',
  'ansprechperson', 'Klara Krümel', 'strasse', 'Backstube 1', 'plz', '27793', 'ort', 'Wildeshausen', 'email', 'kruemel@example.org',
  'volljaehrig', false, 'satzung', true, 'datenschutz', true, 'beitrag', 12000, 'kontoinhaber', 'Bäckerei Krümel GmbH',
  'iban', 'DE02120300000000202051', 'mandat', true, 'mandat_fassung', 1)), 'eingegangen', 'Organisation angenommen');
-- unvollständig: Minderjährige, ohne Erklärungen, ohne E-Mail
select throws_ok($$ select public.beitritt_anlegen(pg_temp.h(5), pg_temp.antrag('minder@example.org') || '{"volljaehrig": false}') $$, '23514', null, 'Minderjährige nicht online');
select throws_ok($$ select public.beitritt_anlegen(pg_temp.h(6), pg_temp.antrag('ohne@example.org') || '{"satzung": false}') $$, '23514', null, 'Satzung muss anerkannt sein');
select throws_ok($$ select public.beitritt_anlegen(pg_temp.h(7), pg_temp.antrag('ohne2@example.org') || '{"datenschutz": "ja"}') $$, '23514', null, 'Datenschutzhinweise müssen bestätigt sein');
select throws_ok($$ select public.beitritt_anlegen(pg_temp.h(8), pg_temp.antrag('') ) $$, '23514', null, 'E-Mail Pflicht');
select throws_ok($$ select public.beitritt_anlegen(pg_temp.h(9), pg_temp.antrag('plz@example.org') || '{"plz": "123"}') $$, '23514', null, 'Formate prüft die Tabelle');
reset role;
select is((select row(organisation, ansprechperson, vorname, volljaehrig)::text from public.mitglieder where email = 'kruemel@example.org'),
  row('Bäckerei Krümel GmbH', 'Klara Krümel', null::text, null::boolean)::text, 'Organisation ohne Personenfelder');
select is((select row(status::text, antrag_form, eingetreten_am, beschluss_am, id <> '10000000-0000-4000-8000-000000000001')::text from public.mitglieder where nachname = 'Trick'),
  row('beantragt', 'online', null::date, null::date, true)::text, 'Zusatzschlüssel ignoriert: feste Werte');
select is((select count(*)::int from public.mitglieder where nachname = 'Regenbogen'), 1, 'kein Antrag für ein bestehendes Mitglied');
delete from public.mitglieder where nachname = 'Trick';
select is((select count(*)::int from public.mitglieder where antrag_form = 'online'), 2, 'zwei Online-Anträge, keine Dublette');

-- Begrenzung je Absender: 3 je Stunde
set local role service_role;
select is(public.beitritt_anlegen(pg_temp.h(1), null), 'gezaehlt', 'zweiter Versuch');
select is(public.beitritt_anlegen(pg_temp.h(1), null), 'gezaehlt', 'dritter Versuch');
select is(public.beitritt_anlegen(pg_temp.h(1), pg_temp.antrag('vierter@example.org')), 'zu-viele', 'vierter Versuch je Stunde abgelehnt');
select is(public.beitritt_anlegen(pg_temp.h(10), null), 'gezaehlt', 'anderer Absender geht noch');
reset role;
-- alte Versuche werden gelöscht
insert into intern.beitritt_versuche (absender, am) values (pg_temp.h(11), now() - interval '25 hours');
set local role service_role;
select is(public.beitritt_anlegen(pg_temp.h(12), null), 'gezaehlt', 'aufräumen beim Aufruf');
reset role;
select is((select count(*)::int from intern.beitritt_versuche where am < now() - interval '24 hours'), 0, 'Versuche älter als 24 Stunden gelöscht');
select throws_ok($$ insert into intern.beitritt_versuche (absender) values ('192.0.2.1') $$, '23514', null, 'keine IP-Adresse speicherbar, nur Hash');
-- Gesamtgrenze: 50 Versuche in 24 Stunden
insert into intern.beitritt_versuche (absender) select pg_temp.h(1000 + g) from generate_series(1, 50) g;
set local role service_role;
select is(public.beitritt_anlegen(pg_temp.h(99), pg_temp.antrag('viele@example.org')), 'zu-viele', 'Gesamtgrenze je Tag');
reset role;
delete from intern.beitritt_versuche;
-- höchstens 30 unentschiedene Online-Anträge
set local role service_role;
select is((select count(*)::int from generate_series(1, 28) g where public.beitritt_anlegen(pg_temp.h(2000 + g), pg_temp.antrag('a' || g || '@example.org', 'Nr' || g)) = 'eingegangen'), 28, '28 weitere angelegt (30 offen)');
reset role;
delete from intern.beitritt_versuche;
set local role service_role;
select is(public.beitritt_anlegen(pg_temp.h(3000), pg_temp.antrag('zu.viel@example.org')), 'zu-viele', 'mehr als 30 offene Online-Anträge abgelehnt');
reset role;
delete from public.mitglieder where email like 'a%@example.org' and antrag_form = 'online';

-- „Online“ nur über das Formular
select pg_temp.als('00000000-0000-4000-8000-000000000001');
select throws_ok($$ insert into public.mitglieder (art, vorname, nachname, status, antrag_am, antrag_form, antrag_beitrag) values ('natuerlich', 'Fritz', 'Falsch', 'beantragt', intern.heute(), 'online', 1200) $$,
  '42501', null, 'Vorstand legt keinen Online-Antrag an');
select lives_ok($$ insert into public.mitglieder (art, vorname, nachname, status, antrag_am, antrag_form, antrag_beitrag) values ('natuerlich', 'Paula', 'Papier', 'beantragt', intern.heute(), 'papier', 1200) $$,
  'Papier-Antrag erfassen geht weiter');
select throws_ok($$ update public.mitglieder set antrag_form = 'online' where nachname = 'Papier' $$, '42501', null, 'Papier-Antrag nicht zu „online“ umstellen');
select throws_ok($$ update public.mitglieder set antrag_form = 'papier' where email = 'sonja.sonnenschein@example.org' $$, '42501', null, 'Online-Antrag nicht auf Papier umstellen');
select lives_ok($$ update public.mitglieder set ort = 'Wildeshausen', antrag_form = 'online' where email = 'sonja.sonnenschein@example.org' $$, 'Online-Antrag bearbeiten (Form unverändert) geht');
select throws_ok($$ update public.mitglieder set satzung_anerkannt = true where nachname = 'Papier' $$, '42501', null, 'satzung_anerkannt nicht änderbar');
reset role;

-- Spam verwerfen: Rechte je Rolle
select pg_temp.als('00000000-0000-4000-8000-000000000005');
select is(pg_temp.zeilen($q$ delete from public.mitglieder where email = 'kruemel@example.org' $q$), 0, 'Mitglied ohne Amt verwirft nicht');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000006');
select is(pg_temp.zeilen($q$ delete from public.mitglieder where email = 'kruemel@example.org' $q$), 0, 'Konto ohne Mitglied verwirft nicht');
reset role;
set local role anon;
select throws_ok($$ delete from public.mitglieder where email = 'kruemel@example.org' $$, '42501', null, 'anon verwirft nicht');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select is(pg_temp.zeilen($q$ delete from public.mitglieder where nachname = 'Papier' $q$), 0, 'Papier-Antrag wird nicht verworfen');
select is(pg_temp.zeilen($q$ delete from public.mitglieder where nachname = 'Regenbogen' $q$), 0, 'Mitglied wird nicht verworfen');
select is(pg_temp.zeilen($q$ delete from public.mitglieder where email = 'kruemel@example.org' $q$), 1, 'Kassenwart verwirft einen Online-Antrag');
reset role;
select is((select count(*)::int from public.audit_log l where l.neu ->> 'organisation' = 'Bäckerei Krümel GmbH' or l.alt ->> 'organisation' = 'Bäckerei Krümel GmbH'), 0, 'Protokoll ohne Angaben des verworfenen Antrags');
select is((select row(aktion, mitglied_id, alt, neu, geaendert_von_mitglied)::text from public.audit_log l
  where l.tabelle = 'mitglieder' and l.neu ->> 'verworfen' = 'true'),
  row('geloescht', null::uuid, null::jsonb, '{"verworfen": true}'::jsonb, '10000000-0000-4000-8000-000000000003'::uuid)::text, 'ein Eintrag „gelöscht“ mit Person, ohne Bezug');
-- bearbeitet, dann verworfen (Schriftwart): auch die Änderungen mit Angaben entfallen
set local role service_role;
select is(public.beitritt_anlegen(pg_temp.h(20), pg_temp.antrag('bearbeitet@example.org', 'Bearbeitet')), 'eingegangen', 'weiterer Online-Antrag');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000004');
select lives_ok($$ update public.mitglieder set nachname = 'Geändert', telefon = '0000 123456' where email = 'bearbeitet@example.org' $$, 'Online-Antrag bearbeiten');
select is(pg_temp.zeilen($q$ delete from public.mitglieder where email = 'bearbeitet@example.org' $q$), 1, 'Schriftwart verwirft');
reset role;
select is((select count(*)::int from public.audit_log l where l.alt::text like '%Bearbeitet%' or l.neu::text like '%Bearbeitet%' or l.neu::text like '%Geändert%' or l.alt::text like '%Geändert%'), 0, 'auch Änderungen mit Angaben entfallen');
-- abgelehnte und zurückgezogene Online-Anträge werden nicht verworfen
set local role service_role;
select public.beitritt_anlegen(pg_temp.h(21), pg_temp.antrag('abgelehnt@example.org', 'Abgelehnt'));
select public.beitritt_anlegen(pg_temp.h(22), pg_temp.antrag('zurueck@example.org', 'Zurueck'));
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000001');
select lives_ok($$ update public.mitglieder set status = 'abgelehnt', beschluss_am = intern.heute() where nachname = 'Abgelehnt' $$, 'Online-Antrag abgelehnt');
select lives_ok($$ update public.mitglieder set status = 'zurueckgezogen' where nachname = 'Zurueck' $$, 'Online-Antrag zurückgezogen');
select is(pg_temp.zeilen($q$ delete from public.mitglieder where nachname in ('Abgelehnt', 'Zurueck') $q$), 0, 'abgelehnte und zurückgezogene nicht verwerfbar');
reset role;
-- Administrator in der App: verwirft mit Protokoll ohne Angaben; löscht ein Mitglied mit vollem Protokoll
set local role service_role;
select public.beitritt_anlegen(pg_temp.h(23), pg_temp.antrag('admin.spam@example.org', 'Adminspam'));
reset role;
insert into public.mitglieder (art, vorname, nachname, eingetreten_am) values ('natuerlich', 'Lotte', 'Loeschbar', '2026-11-22');
select pg_temp.als('00000000-0000-4000-8000-0000000000a1');
select is(pg_temp.zeilen($q$ delete from public.mitglieder where nachname = 'Adminspam' $q$), 1, 'Administrator verwirft in der App');
select is(pg_temp.zeilen($q$ delete from public.mitglieder where nachname = 'Loeschbar' $q$), 1, 'Administrator löscht ein Mitglied');
reset role;
select is((select count(*)::int from public.audit_log l where l.neu::text like '%Adminspam%' or l.alt::text like '%Adminspam%'), 0, 'Verwerfen durch den Administrator: ohne Angaben');
select is((select count(*)::int from public.audit_log l where l.aktion = 'geloescht' and l.alt ->> 'nachname' = 'Loeschbar'), 1, 'Löschen eines Mitglieds: Protokoll mit Angaben');
-- Vorsitz verwirft ebenfalls
set local role service_role;
select public.beitritt_anlegen(pg_temp.h(24), pg_temp.antrag('vorsitz.spam@example.org', 'Vorsitzspam'));
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000001');
select is(pg_temp.zeilen($q$ delete from public.mitglieder where nachname = 'Vorsitzspam' $q$), 1, 'Vorsitz verwirft');
reset role;

-- entschiedener Online-Antrag wird nicht mehr verworfen
select pg_temp.als('00000000-0000-4000-8000-000000000001');
select lives_ok($$ update public.mitglieder set status = 'aufgenommen', beschluss_am = intern.heute() where email = 'sonja.sonnenschein@example.org' $$, 'Online-Antrag angenommen');
select is(pg_temp.zeilen($q$ delete from public.mitglieder where email = 'sonja.sonnenschein@example.org' $q$), 0, 'angenommener Online-Antrag wird nicht verworfen');
reset role;
-- Löschen im SQL Editor: Protokoll wie bisher (mit Angaben)
delete from public.mitglieder where nachname = 'Papier';
select is((select count(*)::int from public.audit_log where tabelle = 'mitglieder' and aktion = 'geloescht' and alt ->> 'nachname' = 'Papier'), 1, 'Löschen im SQL Editor: Protokoll unverändert');

select * from finish();
rollback;
