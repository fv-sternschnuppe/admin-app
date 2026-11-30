-- G5c (ADR 0010): Protokoll der Einladungen, Recht zum Einladen, Konto-Status in profile.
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
  ('00000000-0000-4000-8000-000000000003', 'carla.kasse@example.org', now()),
  ('00000000-0000-4000-8000-000000000005', 'emil.regenbogen@example.org', now()),
  ('00000000-0000-4000-8000-000000000004', 'david.schreiber@example.org', null),
  ('00000000-0000-4000-8000-0000000000f1', 'ohne.mitglied@example.org', now());

insert into public.mitglieder (id, art, vorname, nachname, email, eingetreten_am) values
  ('10000000-0000-4000-8000-000000000001', 'natuerlich', 'Anna', 'Beispiel', 'anna.beispiel@example.org', '2026-11-22'),
  ('10000000-0000-4000-8000-000000000002', 'natuerlich', 'Ben', 'Muster', 'ben.muster@example.org', '2026-11-22'),
  ('10000000-0000-4000-8000-000000000003', 'natuerlich', 'Carla', 'Kasse', 'carla.kasse@example.org', '2026-11-22'),
  ('10000000-0000-4000-8000-000000000004', 'natuerlich', 'David', 'Schreiber', 'david.schreiber@example.org', '2026-11-22'),
  ('10000000-0000-4000-8000-000000000005', 'natuerlich', 'Emil', 'Regenbogen', 'emil.regenbogen@example.org', '2025-01-01');

insert into public.profile (user_id, mitglied_id) values
  ('00000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001'),
  ('00000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000002'),
  ('00000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000003'),
  ('00000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000005'),
  ('00000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000004');

insert into public.aemter (mitglied_id, amt, von) values
  ('10000000-0000-4000-8000-000000000001', 'vorsitz', '2026-11-22'),
  ('10000000-0000-4000-8000-000000000002', 'stv_vorsitz', '2026-11-22'),
  ('10000000-0000-4000-8000-000000000003', 'kassenwart', '2026-11-22'),
  ('10000000-0000-4000-8000-000000000004', 'schriftwart', '2026-11-22');
-- Emil war bis vor G5c Vorsitzender (beendetes Amt)
insert into public.aemter (mitglied_id, amt, von, bis) values
  ('10000000-0000-4000-8000-000000000005', 'vorsitz', '2025-11-01', '2026-11-21');

insert into public.administratoren (user_id) values ('00000000-0000-4000-8000-0000000000a1');
insert into public.einladungen (mitglied_id, eingeladen_von) values
  ('10000000-0000-4000-8000-000000000004', '00000000-0000-4000-8000-000000000001');

-- Rechte
select table_privs_are('public', 'einladungen', 'anon', array[]::text[], 'anon ohne Rechte auf einladungen');
select table_privs_are('public', 'einladungen', 'authenticated', array['SELECT'], 'einladungen nur lesen (schreibt die Edge Function)');
select ok(not has_function_privilege('anon', 'public.darf_einladen()', 'execute'), 'anon kann darf_einladen nicht aufrufen');
select ok(not has_function_privilege('authenticated', 'intern.konto_aktiv_setzen()', 'execute')
  and not has_function_privilege('anon', 'intern.konto_aktiv_setzen()', 'execute')
  and not has_function_privilege('authenticated', 'intern.profil_status_setzen()', 'execute')
  and not has_function_privilege('anon', 'intern.profil_status_setzen()', 'execute'), 'Trigger-Funktionen nicht aufrufbar');
select ok(has_column_privilege('authenticated', 'public.profile', 'mitglied_id', 'INSERT')
  and not has_column_privilege('authenticated', 'public.profile', 'konto_aktiv_seit', 'INSERT')
  and not has_column_privilege('authenticated', 'public.profile', 'konto_aktiv_seit', 'UPDATE'), 'Konto-Status über die API weder anleg- noch änderbar');

-- Konto-Status
select ok((select konto_aktiv_seit is not null from public.profile where user_id = '00000000-0000-4000-8000-000000000003'), 'bestätigtes Konto: aktiv beim Verknüpfen');
select ok((select konto_aktiv_seit is null from public.profile where user_id = '00000000-0000-4000-8000-000000000004'), 'unbestätigtes Konto: eingeladen');
delete from public.profile where user_id = '00000000-0000-4000-8000-000000000004';
insert into public.profile (user_id, mitglied_id, konto_aktiv_seit) values
  ('00000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000004', now());
select ok((select konto_aktiv_seit is null from public.profile where user_id = '00000000-0000-4000-8000-000000000004'), 'mitgeschickter Status wird ignoriert');
-- wie Supabase Auth beim Annehmen der Einladung (der Trigger läuft unabhängig von der Rolle; supabase_auth_admin
-- ist im Test nicht annehmbar)
update auth.users set email_confirmed_at = now() where id = '00000000-0000-4000-8000-000000000004';
select ok((select konto_aktiv_seit is not null from public.profile where user_id = '00000000-0000-4000-8000-000000000004'), 'Einladung angenommen: Konto aktiv');

-- Vorsitz
select pg_temp.als('00000000-0000-4000-8000-000000000001');
select ok(public.darf_einladen(), 'Vorsitz darf einladen');
select is((select count(*)::int from public.einladungen), 1, 'Vorsitz liest Einladungen');
select throws_ok($$ insert into public.einladungen (mitglied_id, eingeladen_von) values ('10000000-0000-4000-8000-000000000005', '00000000-0000-4000-8000-000000000001') $$, '42501', null, 'Vorsitz schreibt kein Protokoll an der Edge Function vorbei');
select throws_ok($$ delete from public.einladungen $$, '42501', null, 'Vorsitz löscht kein Protokoll');
select throws_ok($$ update public.einladungen set eingeladen_am = now() $$, '42501', null, 'Vorsitz ändert kein Protokoll');
select lives_ok($$ update public.mitglieder set email = 'david.neu@example.org' where id = '10000000-0000-4000-8000-000000000004' $$, 'Vorsitz ändert die E-Mail eines Amtsträgers');
reset role;

-- stellv. Vorsitz, Administrator
select pg_temp.als('00000000-0000-4000-8000-000000000002');
select ok(public.darf_einladen(), 'stellv. Vorsitz darf einladen');
reset role;
select pg_temp.als('00000000-0000-4000-8000-0000000000a1');
select ok(public.darf_einladen(), 'Administrator darf einladen');
select is((select count(*)::int from public.einladungen), 1, 'Administrator liest Einladungen');
select throws_ok($$ update public.profile set konto_aktiv_seit = null $$, '42501', null, 'auch der Administrator setzt keinen Konto-Status');
reset role;

-- Kassenwart, Mitglied ohne Amt
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select ok(not public.darf_einladen(), 'Kassenwart darf nicht einladen');
select is((select count(*)::int from public.einladungen), 0, 'Kassenwart liest keine Einladungen');
select throws_ok($$ update public.profile set konto_aktiv_seit = now() $$, '42501', null, 'Kassenwart setzt keinen Konto-Status');
select throws_ok($$ update public.mitglieder set email = 'carla.kasse@example.org' where id = '10000000-0000-4000-8000-000000000001' $$, '42501', null, 'Kassenwart leitet die E-Mail eines Amtsträgers nicht um');
select lives_ok($$ update public.mitglieder set email = 'emil.neu@example.org' where id = '10000000-0000-4000-8000-000000000005' $$, 'Kassenwart ändert die E-Mail eines Mitglieds ohne aktuelles Amt');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000004');
select ok(not public.darf_einladen(), 'Schriftwart darf nicht einladen');
select is((select count(*)::int from public.einladungen), 0, 'Schriftwart liest keine Einladungen');
select throws_ok($$ update public.mitglieder set email = 'david.schreiber@example.org' where id = '10000000-0000-4000-8000-000000000002' $$, '42501', null, 'Schriftwart ändert keine E-Mail eines Amtsträgers');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000005');
select ok(not public.darf_einladen(), 'ehemaliger Vorsitz (Amt beendet) darf nicht einladen');
select is((select count(*)::int from public.einladungen), 0, 'ehemaliger Vorsitz liest keine Einladungen');
reset role;
select pg_temp.als('00000000-0000-4000-8000-0000000000f1');
select ok(not public.darf_einladen(), 'Konto ohne Mitglied darf nicht einladen');
select is((select count(*)::int from public.einladungen), 0, 'Konto ohne Mitglied liest keine Einladungen');
reset role;

select * from finish();
rollback;
