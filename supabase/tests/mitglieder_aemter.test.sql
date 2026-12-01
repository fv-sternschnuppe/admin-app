-- Rechte nach Amt (Konzept Kap. 4, ADR 0006/0009): Zugriff UND Ablehnung je Rolle, Satzungsregeln § 7 Abs. 1.
-- Personen (fiktiv): Anna Vorsitz, Ben stellv. Vorsitz, Carla Kassenwart, David Schriftwart, Emil Mitglied ohne Amt,
-- Frieda mit abgelaufenem Amt, Hugo mit künftigem Amt, Bäckerei Krümel GmbH ohne Konto, ein Konto ohne Mitglied,
-- ein Administrator ohne Amt, anon.
begin;
select * from no_plan();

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
  ('00000000-0000-4000-8000-000000000002', 'ben.muster@example.org'),
  ('00000000-0000-4000-8000-000000000003', 'carla.kasse@example.org'),
  ('00000000-0000-4000-8000-000000000004', 'david.schreiber@example.org'),
  ('00000000-0000-4000-8000-000000000005', 'emil.regenbogen@example.org'),
  ('00000000-0000-4000-8000-000000000006', 'frieda@example.org'),
  ('00000000-0000-4000-8000-000000000008', 'hugo@example.org'),
  ('00000000-0000-4000-8000-0000000000f1', 'fremd@example.org');

insert into public.mitglieder (id, art, vorname, nachname, organisation, eingetreten_am) values
  ('10000000-0000-4000-8000-000000000001', 'natuerlich', 'Anna', 'Beispiel', null, '2026-11-22'),
  ('10000000-0000-4000-8000-000000000002', 'natuerlich', 'Ben', 'Muster', null, '2026-11-22'),
  ('10000000-0000-4000-8000-000000000003', 'natuerlich', 'Carla', 'Kasse', null, '2026-11-22'),
  ('10000000-0000-4000-8000-000000000004', 'natuerlich', 'David', 'Schreiber', null, '2026-11-22'),
  ('10000000-0000-4000-8000-000000000005', 'natuerlich', 'Emil', 'Regenbogen', null, '2026-11-22'),
  ('10000000-0000-4000-8000-000000000006', 'natuerlich', 'Frieda', 'Früher', null, '2026-11-22'),
  ('10000000-0000-4000-8000-000000000008', 'natuerlich', 'Hugo', 'Später', null, '2026-11-22'),
  ('10000000-0000-4000-8000-000000000009', 'juristisch', null, null, 'Bäckerei Krümel GmbH', intern.heute());

insert into public.profile (user_id, mitglied_id) values
  ('00000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001'),
  ('00000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000002'),
  ('00000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000003'),
  ('00000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000004'),
  ('00000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000005'),
  ('00000000-0000-4000-8000-000000000006', '10000000-0000-4000-8000-000000000006'),
  ('00000000-0000-4000-8000-000000000008', '10000000-0000-4000-8000-000000000008');

insert into public.aemter (mitglied_id, amt, von, bis) values
  ('10000000-0000-4000-8000-000000000001', 'vorsitz', '2026-11-22', null),
  ('10000000-0000-4000-8000-000000000002', 'stv_vorsitz', '2026-11-22', null),
  ('10000000-0000-4000-8000-000000000006', 'kassenwart', '2026-11-22', '2026-11-25'),
  ('10000000-0000-4000-8000-000000000003', 'kassenwart', '2026-11-26', null),
  ('10000000-0000-4000-8000-000000000004', 'schriftwart', '2026-11-22', intern.heute() + 29),
  ('10000000-0000-4000-8000-000000000008', 'schriftwart', intern.heute() + 30, null);

insert into public.administratoren (user_id) values ('00000000-0000-4000-8000-0000000000a1');

-- ===== Struktur und Rechte =====
select table_privs_are('public', t, 'anon', array[]::text[], 'anon ohne Rechte auf ' || t)
  from unnest(array['mitglieder', 'aemter', 'profile', 'administratoren']) t;
select table_privs_are('public', 'mitglieder', 'authenticated', array['SELECT', 'DELETE'], 'mitglieder: Tabellenrechte (anlegen nur einzelne Spalten, M6a)');
select table_privs_are('public', 'aemter', 'authenticated', array['SELECT', 'INSERT', 'DELETE'], 'aemter: Tabellenrechte');
select table_privs_are('public', 'profile', 'authenticated', array['SELECT', 'DELETE'], 'profile: Tabellenrechte (anlegen und ändern nur einzelne Spalten, G5c)');
select ok(has_column_privilege('authenticated', 'public.profile', 'mitglied_id', 'UPDATE') and not has_column_privilege('authenticated', 'public.profile', 'konto_aktiv_seit', 'UPDATE'), 'profile: nur die Verknüpfung änderbar');
select table_privs_are('public', 'administratoren', 'authenticated', array['SELECT'], 'administratoren: nur lesen');
select ok(not has_column_privilege('authenticated', 'public.mitglieder', 'id', 'UPDATE'), 'mitglieder.id nicht änderbar');
select ok(has_column_privilege('authenticated', 'public.mitglieder', 'nachname', 'UPDATE'), 'mitglieder.nachname änderbar');
select ok(not has_column_privilege('authenticated', 'public.aemter', c, 'UPDATE'), 'aemter.' || c || ' nicht änderbar')
  from unnest(array['id', 'mitglied_id', 'amt', 'von']) c;
select ok(has_column_privilege('authenticated', 'public.aemter', 'bis', 'UPDATE'), 'aemter.bis änderbar');
select ok(not has_function_privilege('anon', 'intern.ist_vorstand()', 'execute'), 'anon kann Hilfsfunktionen nicht aufrufen');
select ok(not has_schema_privilege('anon', 'intern', 'usage'), 'Schema intern für anon nicht nutzbar');

-- ===== Satzungsregeln (§ 7 Abs. 1) und Prüfbedingungen =====
select throws_ok(
  $$ insert into public.aemter (mitglied_id, amt, von) values ('10000000-0000-4000-8000-000000000009', 'schriftwart', '2026-11-22') $$,
  '23514', null, 'Amt vor Eintritt abgelehnt (nur Mitglieder)');
select throws_ok(
  $$ insert into public.aemter (mitglied_id, amt, von) values ('10000000-0000-4000-8000-000000000005', 'kassenwart', intern.heute()) $$,
  '23P01', null, 'Amt nicht doppelt besetzt');
select throws_ok(
  $$ insert into public.aemter (mitglied_id, amt, von, bis) values ('10000000-0000-4000-8000-000000000001', 'schriftwart', intern.heute() + 30, null) $$,
  '23P01', null, 'eine Person höchstens ein Amt zugleich');
select throws_ok($$ update public.aemter set von = '2026-11-01' where amt = 'vorsitz' $$, '23514', null, 'Amtsbeginn vor Eintritt auch beim Ändern abgelehnt');
select throws_ok($$ update public.mitglieder set eingetreten_am = '2026-11-28' where nachname = 'Beispiel' $$, '23514', null, 'Eintritt nach Amtsbeginn abgelehnt');
select throws_ok($$ insert into public.mitglieder (art, eingetreten_am) values ('natuerlich', '2026-11-22') $$, '23514', null, 'natürliche Person braucht Nachnamen');
select throws_ok($$ insert into public.mitglieder (art, nachname, eingetreten_am) values ('juristisch', 'X', '2026-11-22') $$, '23514', null, 'juristische Person braucht Organisation');

-- ===== anon =====
set local role anon;
select throws_ok($$ select count(*) from public.mitglieder $$, '42501', null, 'anon liest keine Mitglieder');
select throws_ok($$ select count(*) from public.aemter $$, '42501', null, 'anon liest keine Ämter');
reset role;

-- ===== David, Schriftwart/Kassenprüfer im Amt =====
select pg_temp.als('00000000-0000-4000-8000-000000000004');
select ok(intern.ist_vorstand(), 'Schriftwart ist Vorstand');
select is((select count(*)::int from public.mitglieder), 8, 'Schriftwart liest alle Mitglieder');
select is((select count(*)::int from public.aemter), 6, 'Schriftwart liest alle Ämter');
select is(pg_temp.zeilen($q$ update public.aemter set bis = intern.heute() $q$), 0, 'Schriftwart beendet keine Ämter');
select throws_ok($$ insert into public.aemter (mitglied_id, amt, von) values ('10000000-0000-4000-8000-000000000005', 'schriftwart', intern.heute() + 60) $$, '42501', null, 'Schriftwart vergibt keine Ämter');
reset role;

-- ===== Carla, Kassenwart =====
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select ok(intern.hat_amt('kassenwart') and not intern.hat_amt('vorsitz', 'stv_vorsitz'), 'Kassenwart hat sein Amt, nicht Vorsitz');
select is((select count(*)::int from public.mitglieder), 8, 'Kassenwart liest alle Mitglieder');
select lives_ok($$ insert into public.mitglieder (art, nachname, eingetreten_am) values ('natuerlich', 'Sonnenschein', intern.heute()) $$, 'Kassenwart legt Mitglied an');
select is(pg_temp.zeilen($q$ update public.mitglieder set vorname = 'Emilia' where nachname = 'Regenbogen' $q$), 1, 'Kassenwart ändert Namen');
select throws_ok($$ update public.mitglieder set ausgetreten_am = intern.heute() where nachname = 'Beispiel' $$, '42501', null, 'Kassenwart setzt keinen Austritt (entzöge sonst dem Vorsitz die Rechte)');
select throws_ok($$ update public.mitglieder set eingetreten_am = '2026-11-21' where nachname = 'Regenbogen' $$, '42501', null, 'Kassenwart ändert keinen Eintritt');
select throws_ok($$ update public.mitglieder set id = gen_random_uuid() where nachname = 'Sonnenschein' $$, '42501', null, 'Kassenwart ändert keine ID');
select is(pg_temp.zeilen($q$ delete from public.mitglieder where nachname = 'Sonnenschein' $q$), 0, 'Kassenwart löscht keine Mitglieder');
select throws_ok($$ insert into public.aemter (mitglied_id, amt, von) values ('10000000-0000-4000-8000-000000000005', 'schriftwart', intern.heute() + 60) $$, '42501', null, 'Kassenwart vergibt keine Ämter');
select is(pg_temp.zeilen($q$ update public.aemter set bis = intern.heute() $q$), 0, 'Kassenwart beendet keine Ämter');
select is(pg_temp.zeilen($q$ delete from public.aemter $q$), 0, 'Kassenwart löscht keine Ämter');
select is((select count(*)::int from public.profile), 1, 'Kassenwart liest nur die eigene Verknüpfung');
select throws_ok($$ insert into public.profile (user_id, mitglied_id) values ('00000000-0000-4000-8000-0000000000f1', '10000000-0000-4000-8000-000000000009') $$, '42501', null, 'Kassenwart verknüpft keine Konten');
select is(pg_temp.zeilen($q$ update public.profile set mitglied_id = mitglied_id $q$), 0, 'Kassenwart ändert keine Verknüpfungen');
select is(pg_temp.zeilen($q$ delete from public.profile $q$), 0, 'Kassenwart löscht keine Verknüpfungen');
select is((select count(*)::int from public.administratoren), 0, 'Kassenwart sieht keine Administratoren');
reset role;

-- ===== Ben, stellv. Vorsitz =====
select pg_temp.als('00000000-0000-4000-8000-000000000002');
select ok(intern.hat_amt('stv_vorsitz'), 'stellv. Vorsitz im Amt');
select is(pg_temp.zeilen($q$ update public.aemter set bis = intern.heute() + 60 where amt = 'schriftwart' and von > intern.heute() $q$), 1, 'stellv. Vorsitz begrenzt ein Amt');
select is((select count(*)::int from public.profile), 7, 'stellv. Vorsitz liest alle Verknüpfungen');
reset role;

-- ===== Anna, Vorsitz: Austritt beendet Ämter fest =====
select pg_temp.als('00000000-0000-4000-8000-000000000001');
select ok(intern.ist_vorstand(), 'Vorsitz ist Vorstand');
select is((select count(*)::int from public.mitglieder), 9, 'Vorsitz liest alle Mitglieder');
select lives_ok($$ update public.mitglieder set status = 'verstorben', ausgetreten_am = intern.heute() - 1 where nachname = 'Schreiber' $$, 'Vorsitz trägt das Ende ein (seit M4 über den Status)');
select is((select bis from public.aemter where amt = 'schriftwart' and mitglied_id = '10000000-0000-4000-8000-000000000004'), intern.heute() - 1, 'Austritt beendet das Amt (§ 7 Abs. 1)');
select throws_ok($$ update public.mitglieder set ausgetreten_am = null where nachname = 'Schreiber' $$, '42501', null, 'Austritt nicht in der App zurücknehmen (seit M4)');
select lives_ok(
  $$ insert into public.aemter (mitglied_id, amt, art, von, bis) values ('10000000-0000-4000-8000-000000000005', 'schriftwart', 'hinzugewaehlt', intern.heute(), intern.heute() + 29) $$,
  'Vorsitz trägt Hinzuwahl ein');
select is(pg_temp.zeilen($q$ delete from public.aemter $q$), 0, 'Vorsitz löscht keine Ämter (Historie)');
select is(pg_temp.zeilen($q$ delete from public.mitglieder where nachname = 'Sonnenschein' $q$), 0, 'Vorsitz löscht keine Mitglieder');
select throws_ok($$ insert into public.profile (user_id, mitglied_id) values ('00000000-0000-4000-8000-0000000000f1', '10000000-0000-4000-8000-000000000009') $$, '42501', null, 'Vorsitz verknüpft keine Konten');
select throws_ok($$ insert into public.administratoren (user_id) values ('00000000-0000-4000-8000-000000000001') $$, '42501', null, 'Vorsitz macht sich nicht zum Administrator');
reset role;

-- ===== David nach zurückgenommenem Austritt: Amt bleibt beendet =====
select pg_temp.als('00000000-0000-4000-8000-000000000004');
select ok(not intern.ist_vorstand(), 'zurückgenommener Austritt lässt das Amt nicht aufleben');
select is((select count(*)::int from public.mitglieder), 1, 'ohne Amt nur die eigene Zeile');
reset role;

-- ===== Frieda, Amt abgelaufen / Hugo, Amt beginnt später =====
select pg_temp.als('00000000-0000-4000-8000-000000000006');
select ok(not intern.ist_vorstand(), 'abgelaufenes Amt zählt nicht');
select is((select count(*)::int from public.mitglieder), 1, 'abgelaufenes Amt: nur eigene Zeile');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000008');
select ok(not intern.ist_vorstand(), 'Amt zählt erst ab Beginn');
reset role;

-- ===== Emil, Mitglied ohne Amt (Hinzuwahl von oben wieder entfernt) =====
delete from public.aemter where mitglied_id = '10000000-0000-4000-8000-000000000005';
select pg_temp.als('00000000-0000-4000-8000-000000000005');
select ok(not intern.ist_vorstand(), 'Mitglied ohne Amt ist nicht Vorstand');
select is((select count(*)::int from public.mitglieder), 1, 'Mitglied liest nur sich selbst');
select is((select count(*)::int from public.aemter), 0, 'Mitglied liest keine fremden Ämter');
select is((select count(*)::int from public.profile), 1, 'Mitglied liest nur die eigene Verknüpfung');
select is((select count(*)::int from public.administratoren), 0, 'Mitglied sieht keine Administratoren');
select throws_ok($$ insert into public.mitglieder (art, nachname, eingetreten_am) values ('natuerlich', 'X', intern.heute()) $$, '42501', null, 'Mitglied legt keine Mitglieder an');
select is(pg_temp.zeilen($q$ update public.mitglieder set vorname = 'X' $q$), 0, 'Mitglied ändert keine Mitglieder (Selbstauskunft kommt mit D4)');
select is(pg_temp.zeilen($q$ delete from public.mitglieder $q$), 0, 'Mitglied löscht keine Mitglieder');
select throws_ok($$ insert into public.aemter (mitglied_id, amt, von) values ('10000000-0000-4000-8000-000000000005', 'vorsitz', intern.heute() + 60) $$, '42501', null, 'Mitglied vergibt sich kein Amt');
select throws_ok($$ insert into public.profile (user_id, mitglied_id) values ('00000000-0000-4000-8000-0000000000f1', '10000000-0000-4000-8000-000000000009') $$, '42501', null, 'Mitglied verknüpft keine Konten');
reset role;

-- ===== Konto ohne Mitglied =====
select pg_temp.als('00000000-0000-4000-8000-0000000000f1');
select is((select count(*)::int from public.mitglieder), 0, 'Konto ohne Mitglied liest keine Mitglieder');
select is((select count(*)::int from public.aemter), 0, 'Konto ohne Mitglied liest keine Ämter');
select is((select count(*)::int from public.profile), 0, 'Konto ohne Mitglied liest keine Verknüpfungen');
select throws_ok($$ insert into public.mitglieder (art, nachname, eingetreten_am) values ('natuerlich', 'X', intern.heute()) $$, '42501', null, 'Konto ohne Mitglied legt nichts an');
select throws_ok($$ insert into public.aemter (mitglied_id, amt, von) values ('10000000-0000-4000-8000-000000000001', 'vorsitz', intern.heute() + 60) $$, '42501', null, 'Konto ohne Mitglied vergibt keine Ämter (auch nicht über den Trigger)');
reset role;

-- ===== Administrator (ohne Amt) =====
select pg_temp.als('00000000-0000-4000-8000-0000000000a1');
select ok(intern.ist_admin() and not intern.ist_vorstand(), 'Administrator ist kein Vorstand');
select is((select count(*)::int from public.mitglieder), 9, 'Administrator liest alle Mitglieder');
select lives_ok($$ insert into public.profile (user_id, mitglied_id) values ('00000000-0000-4000-8000-0000000000f1', '10000000-0000-4000-8000-000000000009') $$, 'Administrator verknüpft Konto und Mitglied');
select is(pg_temp.zeilen($q$ delete from public.aemter where amt = 'schriftwart' and von > intern.heute() $q$), 1, 'Administrator löscht Fehleingabe bei Ämtern');
select is(pg_temp.zeilen($q$ delete from public.mitglieder where nachname = 'Sonnenschein' $q$), 1, 'Administrator löscht Mitglied');
select is((select count(*)::int from public.administratoren), 1, 'Administrator sieht sich selbst');
select throws_ok($$ insert into public.administratoren (user_id) values ('00000000-0000-4000-8000-000000000003') $$, '42501', null, 'Administratoren nicht über die API anlegen');
select throws_ok($$ update public.administratoren set user_id = user_id $$, '42501', null, 'Administratoren nicht über die API ändern');
select throws_ok($$ delete from public.administratoren $$, '42501', null, 'Administratoren nicht über die API löschen');
reset role;

select * from finish();
rollback;
