-- K3a: Buchungsbudget – Einstellungen in verein_intern: Startwert 50 und „Sammellastschrift = eine Buchung“, Grenzen,
-- ändern wie die Bankverbindung (Vorsitz, Stellvertretung, Kassenwart, Administrator), lesen nur der Vorstand.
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
grant execute on function pg_temp.zeilen(text) to authenticated, anon;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000000001', 'anna.beispiel@example.org'),
  ('00000000-0000-4000-8000-000000000002', 'ben.muster@example.org'),
  ('00000000-0000-4000-8000-0000000000a1', 'admin@example.org'),
  ('00000000-0000-4000-8000-000000000003', 'carla.kasse@example.org'),
  ('00000000-0000-4000-8000-000000000004', 'david.schreiber@example.org'),
  ('00000000-0000-4000-8000-000000000005', 'emil.regenbogen@example.org'),
  ('00000000-0000-4000-8000-000000000006', 'ohne.mitglied@example.org');
insert into public.mitglieder (id, art, vorname, nachname, eingetreten_am) values
  ('10000000-0000-4000-8000-000000000001', 'natuerlich', 'Anna', 'Beispiel', '2025-11-01'),
  ('10000000-0000-4000-8000-000000000002', 'natuerlich', 'Ben', 'Muster', '2025-11-01'),
  ('10000000-0000-4000-8000-000000000003', 'natuerlich', 'Carla', 'Kasse', '2025-11-01'),
  ('10000000-0000-4000-8000-000000000004', 'natuerlich', 'David', 'Schreiber', '2025-11-01'),
  ('10000000-0000-4000-8000-000000000005', 'natuerlich', 'Emil', 'Regenbogen', '2026-11-01');
insert into public.profile (user_id, mitglied_id) values
  ('00000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001'),
  ('00000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000002'),
  ('00000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000003'),
  ('00000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000004'),
  ('00000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000005');
insert into public.aemter (mitglied_id, amt, von) values
  ('10000000-0000-4000-8000-000000000001', 'vorsitz', '2025-11-01'),
  ('10000000-0000-4000-8000-000000000002', 'stv_vorsitz', '2025-11-01'),
  ('10000000-0000-4000-8000-000000000003', 'kassenwart', '2025-11-01'),
  ('10000000-0000-4000-8000-000000000004', 'schriftwart', '2025-11-01');
insert into public.administratoren (user_id) values ('00000000-0000-4000-8000-0000000000a1');

select is((select freie_buchungen::int || '/' || sammellastschrift_einzeln::text from public.verein_intern), '50/false', 'Startwert 50, Sammellastschrift eine Buchung');
select column_privs_are('public', 'verein_intern', 'freie_buchungen', 'authenticated', array['SELECT', 'UPDATE'], 'freie Buchungen änderbar (RLS entscheidet)');
select column_privs_are('public', 'verein_intern', 'sammellastschrift_einzeln', 'authenticated', array['SELECT', 'UPDATE'], 'Zählweise änderbar (RLS entscheidet)');
select column_privs_are('public', 'verein_intern', 'freie_buchungen', 'anon', array[]::text[], 'anon ohne Rechte');

select pg_temp.als('00000000-0000-4000-8000-000000000003');
select is((select freie_buchungen::int from public.verein_intern), 50, 'Kassenwart liest');
select is(pg_temp.zeilen($q$ update public.verein_intern set freie_buchungen = 60, sammellastschrift_einzeln = true $q$), 1, 'Kassenwart stellt das Budget ein');
select throws_ok($$ update public.verein_intern set freie_buchungen = -1 $$, '23514', null, 'nicht negativ');
select throws_ok($$ update public.verein_intern set freie_buchungen = null $$, '23502', null, 'nicht leer');
reset role;
select is((select count(*)::int from public.audit_log where tabelle = 'verein_intern' and neu ? 'freie_buchungen'), 1, 'Änderung im Protokoll');

select pg_temp.als('00000000-0000-4000-8000-000000000001');
select is(pg_temp.zeilen($q$ update public.verein_intern set freie_buchungen = 55 $q$), 1, 'Vorsitz ändert das Budget');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000002');
select is(pg_temp.zeilen($q$ update public.verein_intern set freie_buchungen = 45 $q$), 1, 'Stellvertretung ändert das Budget');
reset role;
select pg_temp.als('00000000-0000-4000-8000-0000000000a1');
select is((select freie_buchungen::int from public.verein_intern), 45, 'Administrator liest');
select is(pg_temp.zeilen($q$ update public.verein_intern set freie_buchungen = 50 $q$), 1, 'Administrator ändert das Budget');
reset role;

select pg_temp.als('00000000-0000-4000-8000-000000000004');
select is((select freie_buchungen::int from public.verein_intern), 50, 'Schriftwart liest');
select is(pg_temp.zeilen($q$ update public.verein_intern set freie_buchungen = 10 $q$), 0, 'Schriftwart ändert nicht');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000005');
select is((select count(*)::int from public.verein_intern), 0, 'Mitglied ohne Amt liest nicht');
select is(pg_temp.zeilen($q$ update public.verein_intern set freie_buchungen = 10 $q$), 0, 'Mitglied ohne Amt ändert nicht');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000006');
select is(pg_temp.zeilen($q$ update public.verein_intern set freie_buchungen = 10 $q$), 0, 'Konto ohne Mitglied ändert nicht');
reset role;
set local role anon;
select throws_ok($$ select freie_buchungen from public.verein_intern $$, '42501', null, 'anon liest nicht');
reset role;
select is((select freie_buchungen::int from public.verein_intern), 50, 'unverändert durch Abgelehnte');

select * from finish();
rollback;
