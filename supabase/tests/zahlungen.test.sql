-- B3a (ADR 0015): Zahlungen – gegen eine gültige Sollstellung, höchstens offen, Eingang nicht in der Zukunft, Storno mit
-- Grund statt Löschen, auch die eigene Zahlung; Sollstellung erst nach Storno ihrer Zahlungen stornierbar; Rechte je
-- Rolle (Zugriff und Ablehnung), Verlauf für den Vorstand.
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

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000000001', 'anna.beispiel@example.org'),
  ('00000000-0000-4000-8000-000000000002', 'ben.muster@example.org'),
  ('00000000-0000-4000-8000-000000000003', 'carla.kasse@example.org'),
  ('00000000-0000-4000-8000-000000000004', 'david.schreiber@example.org'),
  ('00000000-0000-4000-8000-000000000005', 'emil.regenbogen@example.org'),
  ('00000000-0000-4000-8000-000000000006', 'ohne.mitglied@example.org'),
  ('00000000-0000-4000-8000-0000000000a1', 'admin@example.org');
insert into public.mitglieder (id, art, vorname, nachname, organisation, eingetreten_am) values
  ('10000000-0000-4000-8000-000000000001', 'natuerlich', 'Anna', 'Beispiel', null, '2026-11-01'),
  ('10000000-0000-4000-8000-000000000002', 'natuerlich', 'Ben', 'Muster', null, '2026-11-01'),
  ('10000000-0000-4000-8000-000000000003', 'natuerlich', 'Carla', 'Kasse', null, '2026-11-01'),
  ('10000000-0000-4000-8000-000000000004', 'natuerlich', 'David', 'Schreiber', null, '2026-11-01'),
  ('10000000-0000-4000-8000-000000000005', 'natuerlich', 'Emil', 'Regenbogen', null, '2026-11-01'),
  ('10000000-0000-4000-8000-000000000007', 'natuerlich', 'Familie', 'Sonnenschein', null, '2026-11-01'),
  ('10000000-0000-4000-8000-000000000009', 'juristisch', null, null, 'Bäckerei Krümel GmbH', '2026-11-01');
insert into public.profile (user_id, mitglied_id) values
  ('00000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001'),
  ('00000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000002'),
  ('00000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000003'),
  ('00000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000004'),
  ('00000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000005');
insert into public.administratoren (user_id) values ('00000000-0000-4000-8000-0000000000a1');
insert into public.aemter (mitglied_id, amt, von) values
  ('10000000-0000-4000-8000-000000000001', 'vorsitz', '2026-11-01'),
  ('10000000-0000-4000-8000-000000000002', 'stv_vorsitz', '2026-11-01'),
  ('10000000-0000-4000-8000-000000000003', 'kassenwart', '2026-11-01'),
  ('10000000-0000-4000-8000-000000000004', 'schriftwart', '2026-11-01');
-- Erlass für die Bäckerei (§ 4 Abs. 9), dann Sollstellungen des Beitragsjahres Nov 2026 (Mindestbeitrag 12,00 €)
insert into public.nachlaesse (mitglied_id, beitragsjahr_beginn, art, betrag, antrag_am, beschluss_am, ja_stimmen, nein_stimmen, taetigkeit)
  values ('10000000-0000-4000-8000-000000000009', '2026-11-01', 'erlass', 0, '2026-11-02', '2026-11-03', 3, 0, 'Kuchen für das Sommerfest');
insert into public.sollstellungen (id, mitglied_id, beitragsjahr_beginn, faellig_am, einzug_am, betrag) values
  ('30000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000003', '2026-11-01', '2026-11-01', '2026-11-01', 1200),
  ('30000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000005', '2026-11-01', '2026-11-01', '2026-11-01', 1200),
  ('30000000-0000-4000-8000-000000000007', '10000000-0000-4000-8000-000000000007', '2026-11-01', '2026-11-01', '2026-11-01', 1200),
  ('30000000-0000-4000-8000-000000000009', '10000000-0000-4000-8000-000000000009', '2026-11-01', '2026-11-01', '2026-11-01', 0);

-- ---------- Rechte ----------
select table_privs_are('public', 'zahlungen', 'anon', array[]::text[], 'anon ohne Rechte');
select table_privs_are('public', 'zahlungen', 'authenticated', array['SELECT'], 'authenticated: lesen; anlegen/ändern nur einzelne Spalten, kein Löschen, kein truncate/trigger');
select ok(has_column_privilege('authenticated', 'public.zahlungen', 'betrag', 'INSERT')
  and not has_column_privilege('authenticated', 'public.zahlungen', 'mitglied_id', 'INSERT')
  and not has_column_privilege('authenticated', 'public.zahlungen', 'erfasst_von_mitglied', 'INSERT'), 'Mitglied und Erfasser setzt nur der Trigger');
select ok(has_column_privilege('authenticated', 'public.zahlungen', 'storno_grund', 'UPDATE')
  and not has_column_privilege('authenticated', 'public.zahlungen', 'betrag', 'UPDATE'), 'ändern nur Storno');
select ok(not has_table_privilege('service_role', 'public.zahlungen', 'TRUNCATE'), 'service_role: kein truncate am Protokoll vorbei');
select ok(not has_function_privilege('anon', 'intern.zahlung_pruefen()', 'execute'), 'anon ohne Prüffunktion');
set local role anon;
select throws_ok($$ select count(*) from public.zahlungen $$, '42501', null, 'anon liest keine Zahlungen');
select throws_ok($$ insert into public.zahlungen (sollstellung_id, eingang_am, betrag, art) values ('30000000-0000-4000-8000-000000000007', '2026-11-05', 100, 'bar') $$, '42501', null, 'anon erfasst nicht');
select throws_ok($$ update public.zahlungen set storniert_am = now(), storno_grund = 'x' $$, '42501', null, 'anon storniert nicht');
reset role;

-- ---------- Kassenwart erfasst (Teilzahlung, höchstens offen) ----------
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select lives_ok($$ insert into public.zahlungen (sollstellung_id, eingang_am, betrag, art) values ('30000000-0000-4000-8000-000000000005', intern.heute(), 600, 'ueberweisung') $$, 'Kassenwart erfasst Teilzahlung');
select is((select row(mitglied_id, erfasst_von_mitglied)::text from public.zahlungen where betrag = 600 limit 1),
  row('10000000-0000-4000-8000-000000000005'::uuid, '10000000-0000-4000-8000-000000000003'::uuid)::text, 'Mitglied aus der Sollstellung, erfasst von Carla');
select throws_ok($$ insert into public.zahlungen (sollstellung_id, eingang_am, betrag, art) values ('30000000-0000-4000-8000-000000000005', intern.heute(), 601, 'bar') $$, '23514', null, 'nicht mehr als offen (6,00 €)');
select lives_ok($$ insert into public.zahlungen (sollstellung_id, eingang_am, betrag, art) values ('30000000-0000-4000-8000-000000000005', intern.heute(), 600, 'bar') $$, 'Rest bar: bezahlt');
select throws_ok($$ insert into public.zahlungen (sollstellung_id, eingang_am, betrag, art) values ('30000000-0000-4000-8000-000000000005', intern.heute(), 1, 'bar') $$, '23514', null, 'bezahlt: keine weitere Zahlung');
select throws_ok($$ insert into public.zahlungen (sollstellung_id, eingang_am, betrag, art) values ('30000000-0000-4000-8000-000000000007', intern.heute() + 1, 1200, 'bar') $$, '23514', 'Der Eingang liegt in der Zukunft.', 'Eingang nicht in der Zukunft');
select throws_ok($$ insert into public.zahlungen (sollstellung_id, eingang_am, betrag, art) values ('30000000-0000-4000-8000-000000000009', intern.heute(), 100, 'bar') $$, '23514', null, 'Erlass (0 €): keine Zahlung');
select throws_ok($$ insert into public.zahlungen (sollstellung_id, eingang_am, betrag, art) values ('30000000-0000-4000-8000-000000000007', intern.heute(), 1200, 'lastschrift') $$, '42501', null, 'Lastschrift nur über den Lastschriftlauf (B5d)');
select throws_ok($$ insert into public.zahlungen (sollstellung_id, eingang_am, betrag, art) values ('30000000-0000-4000-8000-000000000007', intern.heute(), 0, 'bar') $$, '23514', null, 'Betrag größer 0');
select throws_ok($$ insert into public.zahlungen (sollstellung_id, eingang_am, betrag, art) values ('30000000-0000-4000-8000-0000000000ff', intern.heute(), 100, 'bar') $$, '23514', null, 'nur gegen eine Sollstellung');
select throws_ok($$ insert into public.zahlungen (sollstellung_id, mitglied_id, eingang_am, betrag, art) values ('30000000-0000-4000-8000-000000000007', '10000000-0000-4000-8000-000000000001', intern.heute(), 100, 'bar') $$, '42501', null, 'Mitglied nicht wählbar');
select lives_ok($$ insert into public.zahlungen (sollstellung_id, eingang_am, betrag, art) values ('30000000-0000-4000-8000-000000000003', intern.heute(), 1200, 'ueberweisung') $$, 'eigene Zahlung erlaubt (Entscheidung Mockup B3)');
-- nicht ändern, nicht löschen; Storno mit Grund
select throws_ok($$ update public.zahlungen set betrag = 700 where betrag = 600 $$, '42501', null, 'Betrag nicht änderbar');
select throws_ok($$ delete from public.zahlungen $$, '42501', null, 'nicht löschen');
select throws_ok($$ update public.zahlungen set storniert_am = now() where art = 'bar' $$, '23514', null, 'Storno nur mit Grund');
select is(pg_temp.zeilen($q$ update public.zahlungen set storniert_am = now(), storno_grund = 'doppelt erfasst' where art = 'bar' $q$), 1, 'Kassenwart storniert mit Grund');
select is((select storniert_von_mitglied from public.zahlungen where art = 'bar'), '10000000-0000-4000-8000-000000000003'::uuid, 'storniert von Carla');
select throws_ok($$ update public.zahlungen set storniert_am = now(), storno_grund = 'noch einmal' where art = 'bar' $$, '23514', null, 'nur einmal stornieren');
select lives_ok($$ insert into public.zahlungen (sollstellung_id, eingang_am, betrag, art) values ('30000000-0000-4000-8000-000000000005', intern.heute(), 600, 'ueberweisung') $$, 'nach Storno wieder offen');
reset role;

-- ---------- Sollstellung erst nach Storno ihrer Zahlungen stornierbar ----------
select pg_temp.als('00000000-0000-4000-8000-000000000001');
select throws_ok($$ update public.sollstellungen set storniert_am = now(), storno_grund = 'falsch' where id = '30000000-0000-4000-8000-000000000005' $$,
  '23514', 'Für diese Sollstellung gibt es Zahlungen – bitte erst die Zahlungen stornieren.', 'Sollstellung mit Zahlungen nicht stornierbar');
select is(pg_temp.zeilen($q$ update public.zahlungen set storniert_am = now(), storno_grund = 'Sollstellung falsch' where sollstellung_id = '30000000-0000-4000-8000-000000000005' and storniert_am is null $q$), 2, 'Vorsitz storniert die Zahlungen');
select lives_ok($$ update public.sollstellungen set storniert_am = now(), storno_grund = 'falsch' where id = '30000000-0000-4000-8000-000000000005' $$, 'danach Sollstellung stornierbar');
select throws_ok($$ insert into public.zahlungen (sollstellung_id, eingang_am, betrag, art) values ('30000000-0000-4000-8000-000000000005', intern.heute(), 100, 'bar') $$, '23514', 'Keine gültige Sollstellung für diese Zahlung.', 'nicht auf stornierte Sollstellung');
reset role;

-- ---------- Stellvertretung, Administrator ohne Mitglied ----------
select pg_temp.als('00000000-0000-4000-8000-000000000002');
select lives_ok($$ insert into public.zahlungen (sollstellung_id, eingang_am, betrag, art) values ('30000000-0000-4000-8000-000000000007', intern.heute(), 200, 'bar') $$, 'Stellvertretung erfasst');
reset role;
select pg_temp.als('00000000-0000-4000-8000-0000000000a1');
select lives_ok($$ insert into public.zahlungen (sollstellung_id, eingang_am, betrag, art) values ('30000000-0000-4000-8000-000000000007', intern.heute(), 300, 'ueberweisung') $$, 'Administrator ohne Mitglied erfasst');
select is((select erfasst_von_mitglied from public.zahlungen where betrag = 300), null, 'erfasst von: leer (Lücke, ADR 0015)');
select throws_ok($$ delete from public.zahlungen $$, '42501', null, 'Administrator löscht nicht über die API');
reset role;

-- ---------- Schriftwart, Mitglied ohne Amt, Konto ohne Mitglied ----------
select pg_temp.als('00000000-0000-4000-8000-000000000004');
select is((select count(*)::int from public.zahlungen), 6, 'Schriftwart liest Zahlungen (auch stornierte)');
select ok((select count(*) from public.audit_log where tabelle = 'zahlungen') > 0, 'Schriftwart liest den Verlauf der Zahlungen');
select throws_ok($$ insert into public.zahlungen (sollstellung_id, eingang_am, betrag, art) values ('30000000-0000-4000-8000-000000000007', intern.heute(), 100, 'bar') $$, '42501', null, 'Schriftwart erfasst nicht');
select is(pg_temp.zeilen($q$ update public.zahlungen set storniert_am = now(), storno_grund = 'x' where storniert_am is null $q$), 0, 'Schriftwart storniert nicht');
reset role;
-- „höchstens offen“ liest mit den Rechten der Erfassenden: jede erfassende Rolle sieht alle Sollstellungen und Zahlungen
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select is((select count(*)::int from public.sollstellungen) || '/' || (select count(*)::int from public.zahlungen), '4/6', 'Erfassende sehen alle Sollstellungen und Zahlungen (Kassenwart)');
reset role;
select pg_temp.als('00000000-0000-4000-8000-0000000000a1');
select is((select count(*)::int from public.sollstellungen) || '/' || (select count(*)::int from public.zahlungen), '4/6', 'Erfassende sehen alle Sollstellungen und Zahlungen (Administrator ohne Mitglied)');
select is(pg_temp.zeilen($q$ update public.zahlungen set storniert_am = now(), storno_grund = 'Testbuchung' where betrag = 300 $q$), 1, 'Administrator storniert');
reset role;
select is((select count(*)::int from public.audit_log where tabelle = 'zahlungen' and aktion = 'geaendert' and neu ? 'storno_grund'), 4, 'jedes Storno steht als Änderung im Protokoll');
select pg_temp.als('00000000-0000-4000-8000-000000000005');
select is((select count(*)::int from public.zahlungen), 0, 'Mitglied ohne Amt sieht keine Zahlungen (bis D4)');
select is((select count(*)::int from public.audit_log where tabelle = 'zahlungen'), 0, 'Mitglied ohne Amt liest keinen Verlauf der Zahlungen');
select throws_ok($$ insert into public.zahlungen (sollstellung_id, eingang_am, betrag, art) values ('30000000-0000-4000-8000-000000000005', intern.heute(), 100, 'bar') $$, '42501', null, 'Mitglied ohne Amt erfasst nicht');
select is(pg_temp.zeilen($q$ update public.zahlungen set storniert_am = now(), storno_grund = 'x' $q$), 0, 'Mitglied ohne Amt storniert nicht');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000006');
select is((select count(*)::int from public.zahlungen), 0, 'Konto ohne Mitglied sieht keine Zahlungen');
select throws_ok($$ insert into public.zahlungen (sollstellung_id, eingang_am, betrag, art) values ('30000000-0000-4000-8000-000000000007', intern.heute(), 100, 'bar') $$, '42501', null, 'Konto ohne Mitglied erfasst nicht');
select is(pg_temp.zeilen($q$ update public.zahlungen set storniert_am = now(), storno_grund = 'x' $q$), 0, 'Konto ohne Mitglied storniert nicht');
reset role;

-- Protokoll: Zahlung erfasst mit Mitglied (Verlauf am Mitglied)
select ok((select count(*) from public.audit_log where tabelle = 'zahlungen' and mitglied_id = '10000000-0000-4000-8000-000000000007' and aktion = 'angelegt') = 2, 'Verlauf am Mitglied');

select * from finish();
rollback;
