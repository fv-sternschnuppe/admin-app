-- G6 (ADR 0011): Änderungsprotokoll – was protokolliert wird, wer es lesen darf, dass niemand es ändern kann.
begin;
select * from no_plan();

create function pg_temp.als(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
$$;

insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-4000-8000-0000000000a1', 'admin@example.org', now()),
  ('00000000-0000-4000-8000-000000000001', 'anna.beispiel@example.org', now()),
  ('00000000-0000-4000-8000-000000000002', 'ben.muster@example.org', now()),
  ('00000000-0000-4000-8000-000000000004', 'david.schreiber@example.org', now()),
  ('00000000-0000-4000-8000-000000000003', 'carla.kasse@example.org', now()),
  ('00000000-0000-4000-8000-000000000005', 'emil.regenbogen@example.org', now()),
  ('00000000-0000-4000-8000-0000000000f1', 'ohne.mitglied@example.org', now());

insert into public.mitglieder (id, art, vorname, nachname, email, eingetreten_am) values
  ('10000000-0000-4000-8000-000000000001', 'natuerlich', 'Anna', 'Beispiel', 'anna.beispiel@example.org', '2026-11-22'),
  ('10000000-0000-4000-8000-000000000002', 'natuerlich', 'Ben', 'Muster', 'ben.muster@example.org', '2026-11-22'),
  ('10000000-0000-4000-8000-000000000004', 'natuerlich', 'David', 'Schreiber', 'david.schreiber@example.org', '2026-11-22'),
  ('10000000-0000-4000-8000-000000000003', 'natuerlich', 'Carla', 'Kasse', 'carla.kasse@example.org', '2026-11-22'),
  ('10000000-0000-4000-8000-000000000005', 'natuerlich', 'Emil', 'Regenbogen', 'emil.regenbogen@example.org', '2026-11-22');
insert into public.mitglieder (id, art, organisation, email, eingetreten_am) values
  ('10000000-0000-4000-8000-000000000007', 'juristisch', 'Bäckerei Krümel GmbH', 'kruemel@example.org', '2026-11-22');
insert into public.profile (user_id, mitglied_id) values
  ('00000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001'),
  ('00000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000002'),
  ('00000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000004'),
  ('00000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000003'),
  ('00000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000005');
insert into public.aemter (mitglied_id, amt, von) values
  ('10000000-0000-4000-8000-000000000001', 'vorsitz', '2026-11-22'),
  ('10000000-0000-4000-8000-000000000002', 'stv_vorsitz', '2026-11-22'),
  ('10000000-0000-4000-8000-000000000004', 'schriftwart', '2026-11-22'),
  ('10000000-0000-4000-8000-000000000003', 'kassenwart', '2026-11-22');
insert into public.administratoren (user_id) values ('00000000-0000-4000-8000-0000000000a1');

-- Rechte
select table_privs_are('public', 'audit_log', 'anon', array[]::text[], 'anon ohne Rechte auf audit_log');
select table_privs_are('public', 'audit_log', 'authenticated', array[]::text[], 'audit_log: keine Tabellenrechte, nur Spalten lesen');
select ok(has_column_privilege('authenticated', 'public.audit_log', 'geaendert_von_mitglied', 'SELECT')
  and not has_column_privilege('authenticated', 'public.audit_log', 'geaendert_von', 'SELECT'),
  'Konto der ändernden Person über die API nicht lesbar (sonst Zuordnung Konto ↔ Mitglied ohne Recht auf profile)');
select table_privs_are('public', 'audit_log', 'service_role', array['SELECT'], 'auch Edge Functions ändern das Protokoll nicht');
select ok(not has_table_privilege('service_role', 'public.mitglieder', 'truncate')
  and not has_table_privilege('service_role', 'public.mitglieder', 'trigger')
  and not has_table_privilege('authenticated', 'public.aemter', 'truncate'), 'niemand außer dem Eigentümer leert Tabellen am Protokoll vorbei');
select ok(not has_function_privilege('authenticated', 'intern.protokollieren()', 'execute')
  and not has_function_privilege('anon', 'intern.protokollieren()', 'execute'), 'Trigger-Funktion nicht aufrufbar');

-- Was protokolliert wird (Einrichtung per SQL)
select is((select count(*)::int from public.audit_log where tabelle = 'mitglieder' and aktion = 'angelegt'), 6, 'Anlegen per SQL protokolliert');
select is((select count(*)::int from public.audit_log where mitglied_id = '10000000-0000-4000-8000-000000000001'), 3, 'Mitglied, Verknüpfung und Amt dem Mitglied zugeordnet');
select ok((select mitglied_id is null from public.audit_log where tabelle = 'administratoren'), 'Administratoren ohne Mitglied');
select is((select rolle from public.audit_log where tabelle = 'mitglieder' limit 1), 'postgres', 'Rolle bei SQL: postgres');
select ok((select geaendert_von is null from public.audit_log where tabelle = 'mitglieder' limit 1), 'kein Konto bei SQL');
select is((select neu ->> 'organisation' from public.audit_log where datensatz_id = '10000000-0000-4000-8000-000000000007'), 'Bäckerei Krümel GmbH', 'angelegt: ganze Zeile');
select is((select count(*)::int from public.audit_log where tabelle = 'profile'), 5, 'Verknüpfungen protokolliert (ID = Konto)');
select is((select count(*)::int from public.audit_log where tabelle = 'administratoren'), 1, 'Administratoren protokolliert');

-- Kassenwart ändert ein Mitglied
select pg_temp.als('00000000-0000-4000-8000-000000000003');
update public.mitglieder set email = 'emil.neu@example.org' where id = '10000000-0000-4000-8000-000000000005';
update public.mitglieder set email = 'emil.neu@example.org' where id = '10000000-0000-4000-8000-000000000005';
reset role;
select is((select count(*)::int from public.audit_log where tabelle = 'mitglieder' and aktion = 'geaendert'), 1, 'Änderung protokolliert, Änderung ohne Wirkung nicht');
select results_eq(
  $$ select alt, neu, geaendert_von, rolle from public.audit_log where aktion = 'geaendert' and tabelle = 'mitglieder' and neu ? 'email' and rolle = 'authenticated' $$,
  $$ values ('{"email": "emil.regenbogen@example.org"}'::jsonb, '{"email": "emil.neu@example.org"}'::jsonb,
            '00000000-0000-4000-8000-000000000003'::uuid, 'authenticated') $$,
  'geändert: nur das geänderte Feld, mit Konto und Rolle');
select is((select geaendert_von_mitglied from public.audit_log where aktion = 'geaendert' and tabelle = 'mitglieder'),
  '10000000-0000-4000-8000-000000000003'::uuid, 'Mitglied der ändernden Person für die Anzeige im Verlauf');
select ok((select bool_and(geaendert_von_mitglied is null) from public.audit_log where rolle = 'postgres'), 'ohne Mitglied (SQL Editor): leer');

-- Administrator löscht ein Mitglied
select pg_temp.als('00000000-0000-4000-8000-0000000000a1');
delete from public.mitglieder where id = '10000000-0000-4000-8000-000000000007';
reset role;
select results_eq(
  $$ select aktion, alt ->> 'organisation', neu, geaendert_von from public.audit_log where tabelle = 'mitglieder' and aktion = 'geloescht' $$,
  $$ values ('geloescht', 'Bäckerei Krümel GmbH', null::jsonb, '00000000-0000-4000-8000-0000000000a1'::uuid) $$,
  'gelöscht: ganze Zeile vorher, mit Konto');

-- Vereinsdaten ändert bisher nur der Administrator per SQL; der Vorsitz beendet ein Amt
update public.verein set kurzname = kurzname || ' (Test)';
select pg_temp.als('00000000-0000-4000-8000-000000000001');
update public.aemter set bis = '2026-12-31' where amt = 'kassenwart';
select is((select count(*)::int from public.audit_log where tabelle in ('verein', 'aemter') and aktion = 'geaendert'), 2, 'Verein und Ämter protokolliert');
select is((select datensatz_id from public.audit_log where tabelle = 'verein' and aktion = 'geaendert'), '1', 'ID des Vereins');
select is((select count(*)::int from public.audit_log where tabelle = 'profile'), 5, 'Vorsitz liest den Verlauf der Verknüpfungen');
select is((select count(*)::int from public.audit_log where tabelle = 'administratoren'), 0, 'Vorsitz liest keinen Verlauf der Administratoren');
select throws_ok($$ delete from public.audit_log $$, '42501', null, 'Vorsitz löscht kein Protokoll');
reset role;

select pg_temp.als('00000000-0000-4000-8000-000000000002');
select is((select count(*)::int from public.audit_log where tabelle = 'profile'), 5, 'stellv. Vorsitz liest den Verlauf der Verknüpfungen');
select throws_ok($$ update public.audit_log set rolle = 'x' $$, '42501', null, 'stellv. Vorsitz ändert kein Protokoll');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000004');
select ok((select count(*) from public.audit_log where tabelle = 'mitglieder') > 0, 'Schriftwart liest den Verlauf der Mitglieder');
select is((select count(*)::int from public.audit_log where tabelle in ('profile', 'administratoren')), 0, 'Schriftwart liest keinen Verlauf der Konten');
reset role;

-- Edge Function (service_role): Rolle festgehalten, kein Konto, Protokoll nicht änderbar
select set_config('request.jwt.claims', '{"role": "service_role"}', true);
set local role service_role;
update public.mitglieder set email = 'anna.neu@example.org' where id = '10000000-0000-4000-8000-000000000001';
select throws_ok($$ delete from public.audit_log $$, '42501', null, 'service_role löscht kein Protokoll');
reset role;
select results_eq(
  $$ select rolle, geaendert_von, mitglied_id from public.audit_log where tabelle = 'mitglieder' and neu ->> 'email' = 'anna.neu@example.org' $$,
  $$ values ('service_role', null::uuid, '10000000-0000-4000-8000-000000000001'::uuid) $$,
  'Änderung über service_role mit Rolle, ohne Konto');

-- Kassenwart: Verlauf der Daten, die der Vorstand sieht – nicht der Konten
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select ok((select count(*) from public.audit_log where tabelle in ('mitglieder', 'aemter', 'verein')) > 0, 'Kassenwart liest den Verlauf von Mitgliedern, Ämtern, Verein');
select is((select count(*)::int from public.audit_log where tabelle in ('profile', 'administratoren')), 0, 'Kassenwart liest keinen Verlauf der Konten');
select throws_ok($$ insert into public.audit_log (tabelle, aktion, rolle) values ('mitglieder', 'angelegt', 'x') $$, '42501', null, 'Kassenwart schreibt kein Protokoll');
reset role;

-- Administrator: liest alles, ändert nichts
select set_config('test.gesamt', (select count(*) from public.audit_log)::text, true);
select pg_temp.als('00000000-0000-4000-8000-0000000000a1');
select is((select count(*)::text from public.audit_log), current_setting('test.gesamt'), 'Administrator liest alle Einträge');
select throws_ok($$ update public.audit_log set rolle = 'x' $$, '42501', null, 'Administrator ändert kein Protokoll');
select throws_ok($$ delete from public.audit_log $$, '42501', null, 'Administrator löscht kein Protokoll');
reset role;

-- Mitglied ohne Amt (Emil) und Konto ohne Mitglied: nichts
select pg_temp.als('00000000-0000-4000-8000-000000000005');
select is((select count(*)::int from public.audit_log), 0, 'Mitglied ohne Amt liest kein Protokoll (auch nicht die eigene Änderung)');
reset role;
select pg_temp.als('00000000-0000-4000-8000-0000000000f1');
select is((select count(*)::int from public.audit_log), 0, 'Konto ohne Mitglied liest kein Protokoll');
reset role;

select * from finish();
rollback;
