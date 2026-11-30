-- Rechte nach Amt (Konzept Kap. 4, ADR 0006/0009): Zugriff UND Ablehnung je Rolle.
-- Personen: Administrator (ohne Amt), Anna (Vorsitz), Carla (Kassenwart), Emil (Mitglied ohne Amt),
-- David (Schriftwart, aber ausgetreten), Ben (stellv. Vorsitz ab morgen), Fremd (Konto ohne Mitglied), anon.
begin;
select plan(45);

-- Als bestimmte Person handeln
create function pg_temp.als(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
$$;

-- Anzahl betroffener Zeilen einer Änderung (RLS filtert still, statt einen Fehler zu melden)
create function pg_temp.zeilen(befehl text) returns int language plpgsql as $$
declare n int;
begin
  execute 'with x as (' || befehl || ' returning 1) select count(*)::int from x' into n;
  return n;
end $$;
-- Neue Funktionen haben keine Standardrechte (erste Migration) – auch Testfunktionen nicht
grant execute on function pg_temp.zeilen(text) to authenticated;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-0000000000a1', 'admin@example.org'),
  ('00000000-0000-4000-8000-000000000001', 'anna.beispiel@example.org'),
  ('00000000-0000-4000-8000-000000000003', 'carla.kasse@example.org'),
  ('00000000-0000-4000-8000-000000000005', 'emil.regenbogen@example.org'),
  ('00000000-0000-4000-8000-000000000004', 'david.schreiber@example.org'),
  ('00000000-0000-4000-8000-000000000002', 'ben.muster@example.org'),
  ('00000000-0000-4000-8000-0000000000f1', 'fremd@example.org');

insert into public.mitglieder (id, art, vorname, nachname, organisation, eingetreten_am, ausgetreten_am) values
  ('10000000-0000-4000-8000-000000000001', 'natuerlich', 'Anna', 'Beispiel', null, '2026-11-22', null),
  ('10000000-0000-4000-8000-000000000003', 'natuerlich', 'Carla', 'Kasse', null, '2026-11-22', null),
  ('10000000-0000-4000-8000-000000000005', 'natuerlich', 'Emil', 'Regenbogen', null, '2026-11-22', null),
  ('10000000-0000-4000-8000-000000000004', 'natuerlich', 'David', 'Schreiber', null, '2026-11-22', intern.heute() - 1),
  ('10000000-0000-4000-8000-000000000002', 'natuerlich', 'Ben', 'Muster', null, '2026-11-22', null),
  ('10000000-0000-4000-8000-000000000009', 'juristisch', null, null, 'Bäckerei Krümel GmbH', intern.heute(), null);

insert into public.profile (user_id, mitglied_id) values
  ('00000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001'),
  ('00000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000003'),
  ('00000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000005'),
  ('00000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000004'),
  ('00000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000002');

insert into public.aemter (mitglied_id, amt, von, bis) values
  ('10000000-0000-4000-8000-000000000001', 'vorsitz', '2026-11-22', null),
  ('10000000-0000-4000-8000-000000000003', 'kassenwart', '2026-11-22', null),
  ('10000000-0000-4000-8000-000000000004', 'schriftwart', '2026-11-22', null),
  ('10000000-0000-4000-8000-000000000002', 'stv_vorsitz', intern.heute() + 1, null);

insert into public.administratoren (user_id) values ('00000000-0000-4000-8000-0000000000a1');

-- Struktur und Schutz der Hilfsfunktionen
select table_privs_are('public', t, 'anon', array[]::text[], 'anon ohne Rechte auf ' || t)
  from unnest(array['mitglieder', 'aemter', 'profile', 'administratoren']) t;
select ok(not has_function_privilege('anon', 'intern.ist_vorstand()', 'execute'), 'anon kann Hilfsfunktionen nicht aufrufen');
select ok(not has_schema_privilege('anon', 'intern', 'usage'), 'Schema intern für anon nicht nutzbar');

-- Satzungsregeln
select throws_ok(
  $$ insert into public.aemter (mitglied_id, amt, von) values ('10000000-0000-4000-8000-000000000009', 'schriftwart', '2026-11-22') $$,
  '23514', null, 'Amt vor Eintritt abgelehnt (§ 7 Abs. 1: nur Mitglieder)');
select throws_ok(
  $$ insert into public.aemter (mitglied_id, amt, von) values ('10000000-0000-4000-8000-000000000005', 'kassenwart', intern.heute()) $$,
  '23P01', null, 'Amt nicht doppelt besetzt');
select throws_ok(
  $$ insert into public.mitglieder (art, eingetreten_am) values ('natuerlich', '2026-11-22') $$,
  '23514', null, 'natürliche Person braucht Nachnamen');
select throws_ok(
  $$ insert into public.mitglieder (art, nachname, eingetreten_am) values ('juristisch', 'X', '2026-11-22') $$,
  '23514', null, 'juristische Person braucht Organisation');

-- anon
set local role anon;
select throws_ok($$ select count(*) from public.mitglieder $$, '42501', null, 'anon liest keine Mitglieder');
reset role;

-- Anna, Vorsitz
select pg_temp.als('00000000-0000-4000-8000-000000000001');
select ok(intern.ist_vorstand(), 'Vorsitz ist Vorstand');
select is((select count(*)::int from public.mitglieder), 6, 'Vorsitz liest alle Mitglieder');
select is((select count(*)::int from public.aemter), 4, 'Vorsitz liest alle Ämter');
select lives_ok($$ update public.aemter set bis = intern.heute() - 1 where amt = 'schriftwart' $$, 'Vorsitz beendet ein Amt');
select lives_ok(
  $$ insert into public.aemter (mitglied_id, amt, art, von) values ('10000000-0000-4000-8000-000000000005', 'schriftwart', 'hinzugewaehlt', intern.heute()) $$,
  'Vorsitz trägt Hinzuwahl ein (§ 7 Abs. 1)');
reset role;

-- Carla, Kassenwart
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select ok(intern.hat_amt('kassenwart'), 'Kassenwart hat sein Amt');
select ok(not intern.hat_amt('vorsitz', 'stv_vorsitz'), 'Kassenwart ist nicht Vorsitz');
select is((select count(*)::int from public.mitglieder), 6, 'Kassenwart liest alle Mitglieder');
select lives_ok($$ insert into public.mitglieder (art, nachname, eingetreten_am) values ('natuerlich', 'Sonnenschein', intern.heute()) $$, 'Kassenwart legt Mitglied an');
select is(pg_temp.zeilen($q$ update public.mitglieder set vorname = 'Emilia' where nachname = 'Regenbogen' $q$), 1, 'Kassenwart ändert Mitglied');
select is(pg_temp.zeilen($q$ delete from public.mitglieder where nachname = 'Sonnenschein' $q$), 0, 'Kassenwart löscht keine Mitglieder');
select throws_ok(
  $$ insert into public.aemter (mitglied_id, amt, von) values ('10000000-0000-4000-8000-000000000003', 'stv_vorsitz', intern.heute()) $$,
  '42501', null, 'Kassenwart vergibt keine Ämter');
select is(pg_temp.zeilen($q$ update public.aemter set bis = intern.heute() $q$), 0, 'Kassenwart ändert keine Ämter');
select is((select count(*)::int from public.profile), 5, 'Kassenwart liest alle Verknüpfungen');
select throws_ok(
  $$ insert into public.profile (user_id, mitglied_id) values ('00000000-0000-4000-8000-0000000000f1', '10000000-0000-4000-8000-000000000009') $$,
  '42501', null, 'Kassenwart verknüpft keine Konten');
select is((select count(*)::int from public.administratoren), 0, 'Kassenwart sieht keine Administratoren');
reset role;

-- Emil, Mitglied ohne Amt (die Hinzuwahl oben wieder entfernen)
delete from public.aemter where mitglied_id = '10000000-0000-4000-8000-000000000005';
select pg_temp.als('00000000-0000-4000-8000-000000000005');
select ok(not intern.ist_vorstand(), 'Mitglied ohne Amt ist nicht Vorstand');
select is((select count(*)::int from public.mitglieder), 1, 'Mitglied liest nur sich selbst');
select is((select count(*)::int from public.aemter), 0, 'Mitglied ohne Amt liest keine Ämter anderer');
select is((select count(*)::int from public.profile), 1, 'Mitglied liest nur eigene Verknüpfung');
select throws_ok($$ insert into public.mitglieder (art, nachname, eingetreten_am) values ('natuerlich', 'X', intern.heute()) $$, '42501', null, 'Mitglied legt keine Mitglieder an');
select is(pg_temp.zeilen($q$ update public.mitglieder set vorname = 'X' $q$), 0, 'Mitglied ändert keine Mitglieder (auch nicht sich selbst – kommt mit D4)');
reset role;

-- David, Schriftwart aber ausgetreten (Amt endet mit der Mitgliedschaft, § 7 Abs. 1)
update public.aemter set bis = null where amt = 'schriftwart' and mitglied_id = '10000000-0000-4000-8000-000000000004';
select pg_temp.als('00000000-0000-4000-8000-000000000004');
select ok(not intern.ist_vorstand(), 'Ausgetretenes Mitglied hat kein Amt mehr');
select is((select count(*)::int from public.mitglieder), 1, 'Ausgetretener liest nur sich selbst');
reset role;

-- Ben, stellv. Vorsitz erst ab morgen
select pg_temp.als('00000000-0000-4000-8000-000000000002');
select ok(not intern.ist_vorstand(), 'Amt gilt erst ab Beginn der Amtszeit');
select is((select count(*)::int from public.mitglieder), 1, 'Vor Amtsbeginn nur eigene Zeile');
reset role;

-- Konto ohne Mitglied
select pg_temp.als('00000000-0000-4000-8000-0000000000f1');
select is((select count(*)::int from public.mitglieder), 0, 'Konto ohne Mitglied liest nichts');
select is((select count(*)::int from public.aemter), 0, 'Konto ohne Mitglied liest keine Ämter');
reset role;

-- Administrator (ohne Amt)
select pg_temp.als('00000000-0000-4000-8000-0000000000a1');
select ok(intern.ist_admin() and not intern.ist_vorstand(), 'Administrator ist kein Vorstand');
select is((select count(*)::int from public.mitglieder), 7, 'Administrator liest alle Mitglieder');
select lives_ok(
  $$ insert into public.profile (user_id, mitglied_id) values ('00000000-0000-4000-8000-0000000000f1', '10000000-0000-4000-8000-000000000009') $$,
  'Administrator verknüpft Konto und Mitglied');
select is(pg_temp.zeilen($q$ delete from public.mitglieder where nachname = 'Sonnenschein' $q$), 1, 'Administrator löscht Mitglied');
select is((select count(*)::int from public.administratoren), 1, 'Administrator sieht sich selbst');
select throws_ok($$ insert into public.administratoren (user_id) values ('00000000-0000-4000-8000-000000000003') $$, '42501', null, 'Administratoren nur per SQL');
reset role;

select * from finish();
rollback;
