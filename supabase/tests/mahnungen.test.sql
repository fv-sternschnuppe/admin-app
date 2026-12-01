-- B4a (ADR 0016): Mahnungen – gegen gültige Sollstellung mit offenem Betrag, frühestens vier Wochen nach Einzug, nicht in
-- der Zukunft, Schreiben stimmig, Storno mit Grund; Bankverbindung des Vereins (verein_intern) nur für den Vorstand,
-- IBAN mit Prüfziffer; Rechte je Rolle (Zugriff und Ablehnung), Verlauf für den Vorstand.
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
  ('00000000-0000-4000-8000-000000000003', 'carla.kasse@example.org'),
  ('00000000-0000-4000-8000-000000000004', 'david.schreiber@example.org'),
  ('00000000-0000-4000-8000-000000000005', 'emil.regenbogen@example.org'),
  ('00000000-0000-4000-8000-000000000006', 'ohne.mitglied@example.org'),
  ('00000000-0000-4000-8000-0000000000a1', 'admin@example.org');
insert into public.mitglieder (id, art, vorname, nachname, eingetreten_am) values
  ('10000000-0000-4000-8000-000000000001', 'natuerlich', 'Anna', 'Beispiel', '2025-11-01'),
  ('10000000-0000-4000-8000-000000000002', 'natuerlich', 'Ben', 'Muster', '2025-11-01'),
  ('10000000-0000-4000-8000-000000000003', 'natuerlich', 'Carla', 'Kasse', '2025-11-01'),
  ('10000000-0000-4000-8000-000000000004', 'natuerlich', 'David', 'Schreiber', '2025-11-01'),
  ('10000000-0000-4000-8000-000000000005', 'natuerlich', 'Emil', 'Regenbogen', '2026-11-01'),
  ('10000000-0000-4000-8000-000000000007', 'natuerlich', 'Familie', 'Sonnenschein', '2025-11-01');
insert into public.profile (user_id, mitglied_id) values
  ('00000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001'),
  ('00000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000002'),
  ('00000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000003'),
  ('00000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000004'),
  ('00000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000005');
insert into public.administratoren (user_id) values ('00000000-0000-4000-8000-0000000000a1');
insert into public.aemter (mitglied_id, amt, von) values
  ('10000000-0000-4000-8000-000000000001', 'vorsitz', '2025-11-01'),
  ('10000000-0000-4000-8000-000000000002', 'stv_vorsitz', '2025-11-01'),
  ('10000000-0000-4000-8000-000000000003', 'kassenwart', '2025-11-01'),
  ('10000000-0000-4000-8000-000000000004', 'schriftwart', '2025-11-01');
insert into public.sollstellungen (id, mitglied_id, beitragsjahr_beginn, faellig_am, einzug_am, betrag) values
  ('30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', '2026-11-01', '2026-11-01', '2026-11-01', 1200),
  ('30000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000003', '2026-11-01', '2026-11-01', '2026-11-01', 1200),
  ('30000000-0000-4000-8000-000000000031', '10000000-0000-4000-8000-000000000003', '2025-11-01', '2025-11-01', '2025-11-01', 1200),
  ('30000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000005', '2026-11-01', '2026-11-01', '2026-11-01', 1200),
  ('30000000-0000-4000-8000-000000000071', '10000000-0000-4000-8000-000000000007', '2025-11-01', '2025-11-01', '2025-11-01', 1200),
  ('30000000-0000-4000-8000-000000000072', '10000000-0000-4000-8000-000000000007', '2026-11-01', '2026-11-01', '2026-11-01', 1200);
-- Carla hat bezahlt, Emil zur Hälfte
insert into public.zahlungen (sollstellung_id, eingang_am, betrag, art) values
  ('30000000-0000-4000-8000-000000000003', '2026-11-03', 1200, 'ueberweisung'),
  ('30000000-0000-4000-8000-000000000005', '2026-11-05', 600, 'bar');

-- ---------- Rechte ----------
select table_privs_are('public', t, 'anon', array[]::text[], 'anon ohne Rechte auf ' || t) from unnest(array['mahnungen', 'verein_intern']) t;
select table_privs_are('public', t, 'authenticated', array['SELECT'], 'authenticated: lesen; ändern nur einzelne Spalten, kein Löschen auf ' || t) from unnest(array['mahnungen', 'verein_intern']) t;
select ok(has_column_privilege('authenticated', 'public.mahnungen', 'gemahnt_am', 'INSERT')
  and not has_column_privilege('authenticated', 'public.mahnungen', 'offen', 'INSERT')
  and not has_column_privilege('authenticated', 'public.mahnungen', 'mitglied_id', 'INSERT'), 'offen und Mitglied setzt nur der Trigger');
select ok(not has_column_privilege('authenticated', 'public.mahnungen', 'gemahnt_am', 'UPDATE'), 'ändern nur Storno');
select ok(not has_table_privilege('service_role', 'public.mahnungen', 'TRUNCATE') and not has_table_privilege('service_role', 'public.verein_intern', 'TRUNCATE'), 'kein truncate am Protokoll vorbei');
select hasnt_column('public', 'verein', 'iban', 'öffentliche Tabelle verein ohne IBAN');

-- ---------- IBAN ----------
select ok(intern.iban_gueltig('DE02120300000000202051'), 'Test-IBAN gültig');
select ok(not intern.iban_gueltig('DE02120300000000202052'), 'falsche Prüfziffer');
select ok(not intern.iban_gueltig('DE0212030000000020205'), 'DE mit falscher Länge');
select ok(intern.iban_gueltig('GB82WEST12345698765432'), 'ausländische IBAN');
select ok(not intern.iban_gueltig('de02120300000000202051'), 'nur Großbuchstaben (vereinheitlicht der Trigger)');
select is((select count(*)::int from public.verein_intern), 1, 'genau eine Zeile');

-- ---------- Bankverbindung: Zugriff und Ablehnung ----------
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select is(pg_temp.zeilen($q$ update public.verein_intern set iban = 'de02 1203 0000 0000 2020 51', kontoinhaber = 'Förderverein Sternschnuppe Wildeshausen' $q$), 1, 'Kassenwart trägt IBAN ein');
select is((select iban from public.verein_intern), 'DE02120300000000202051', 'IBAN vereinheitlicht');
select throws_ok($$ update public.verein_intern set iban = 'DE02120300000000202052' $$, '23514', null, 'IBAN mit falscher Prüfziffer abgelehnt');
select throws_ok($$ insert into public.verein_intern (id) values (2) $$, '42501', null, 'keine zweite Zeile');
select throws_ok($$ delete from public.verein_intern $$, '42501', null, 'nicht löschen');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000004');
select is((select iban from public.verein_intern), 'DE02120300000000202051', 'Schriftwart liest die Bankverbindung');
select is(pg_temp.zeilen($q$ update public.verein_intern set kreditinstitut = 'x' $q$), 0, 'Schriftwart ändert nicht');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000005');
select is((select count(*)::int from public.verein_intern), 0, 'Mitglied ohne Amt liest keine Bankverbindung');
select is(pg_temp.zeilen($q$ update public.verein_intern set iban = null $q$), 0, 'Mitglied ohne Amt ändert keine Bankverbindung');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000006');
select is((select count(*)::int from public.verein_intern), 0, 'Konto ohne Mitglied liest keine Bankverbindung');
select is(pg_temp.zeilen($q$ update public.verein_intern set iban = null $q$), 0, 'Konto ohne Mitglied ändert keine Bankverbindung');
reset role;
set local role anon;
select throws_ok($$ select iban from public.verein_intern $$, '42501', null, 'anon liest keine Bankverbindung');
select throws_ok($$ select count(*) from public.mahnungen $$, '42501', null, 'anon liest keine Mahnungen');
select throws_ok($$ insert into public.mahnungen (schreiben_id, sollstellung_id, gemahnt_am, form, frist_bis) values (gen_random_uuid(), '30000000-0000-4000-8000-000000000005', '2026-12-01', 'brief', '2026-12-15') $$, '42501', null, 'anon mahnt nicht');
reset role;

-- ---------- Mahnung eintragen (Kassenwart) ----------
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select lives_ok($$ insert into public.mahnungen (schreiben_id, sollstellung_id, gemahnt_am, form, frist_bis) values
  ('40000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000071', '2026-11-29', 'brief', '2026-12-13'),
  ('40000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000072', '2026-11-29', 'brief', '2026-12-13') $$, 'ein Schreiben über zwei Beitragsjahre');
select is((select string_agg(offen::text || '/' || (mitglied_id = '10000000-0000-4000-8000-000000000007')::text || '/' || (erfasst_von_mitglied = '10000000-0000-4000-8000-000000000003')::text, ',' order by sollstellung_id) from public.mahnungen),
  '1200/true/true,1200/true/true', 'offen, Mitglied und Erfasser aus dem Trigger');
select lives_ok($$ insert into public.mahnungen (schreiben_id, sollstellung_id, gemahnt_am, form, frist_bis) values ('40000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000005', '2026-11-29', 'email', '2026-12-13') $$, 'Mahnung nach Teilzahlung');
select is((select offen from public.mahnungen where schreiben_id = '40000000-0000-4000-8000-000000000002'), 600, 'gemahnt wird nur der offene Rest');
-- der Kassenwart darf die eigene Mahnung eintragen und stornieren (Entscheidung des Vorstands)
select lives_ok($$ insert into public.mahnungen (schreiben_id, sollstellung_id, gemahnt_am, form, frist_bis) values ('40000000-0000-4000-8000-000000000004', '30000000-0000-4000-8000-000000000031', '2026-11-29', 'brief', '2026-12-13') $$, 'Kassenwart mahnt sich selbst');
select is(pg_temp.zeilen($q$ update public.mahnungen set storniert_am = now(), storno_grund = 'bezahlt in bar' where schreiben_id = '40000000-0000-4000-8000-000000000004' $q$), 1, 'Kassenwart storniert die eigene Mahnung');
select throws_ok($$ insert into public.mahnungen (schreiben_id, sollstellung_id, gemahnt_am, form, frist_bis) values
  ('40000000-0000-4000-8000-000000000009', '30000000-0000-4000-8000-000000000005', '2026-11-29', 'brief', '2026-12-13'),
  ('40000000-0000-4000-8000-000000000009', '30000000-0000-4000-8000-000000000072', '2026-11-29', 'brief', '2026-12-13') $$,
  '23514', null, 'zwei Mitglieder in einer Einfügung abgelehnt');
select lives_ok($$ insert into public.mahnungen (schreiben_id, sollstellung_id, gemahnt_am, form, frist_bis) values ('40000000-0000-4000-8000-000000000005', '30000000-0000-4000-8000-000000000001', '2026-11-29', 'brief', '2026-12-13') $$, 'Kassenwart mahnt die Vorsitzende');
select throws_ok($$ insert into public.mahnungen (schreiben_id, sollstellung_id, gemahnt_am, form, frist_bis) values (gen_random_uuid(), '30000000-0000-4000-8000-000000000005', '2026-11-28', 'brief', '2026-12-13') $$,
  '23514', null, 'frühestens vier Wochen nach dem Einzug');
select throws_ok($$ insert into public.mahnungen (schreiben_id, sollstellung_id, gemahnt_am, form, frist_bis) values (gen_random_uuid(), '30000000-0000-4000-8000-000000000005', intern.heute() + 1, 'brief', intern.heute() + 15) $$,
  '23514', 'Die Mahnung liegt in der Zukunft.', 'nicht in der Zukunft');
select throws_ok($$ insert into public.mahnungen (schreiben_id, sollstellung_id, gemahnt_am, form, frist_bis) values (gen_random_uuid(), '30000000-0000-4000-8000-000000000005', '2026-11-29', 'brief', '2026-11-29') $$,
  '23514', null, 'Frist nach dem Mahndatum');
select throws_ok($$ insert into public.mahnungen (schreiben_id, sollstellung_id, gemahnt_am, form, frist_bis) values (gen_random_uuid(), '30000000-0000-4000-8000-000000000005', '2026-11-29', 'fax', '2026-12-13') $$,
  '23514', null, 'nur Brief oder E-Mail');
-- ein Schreiben mischt nichts
select throws_ok($$ insert into public.mahnungen (schreiben_id, sollstellung_id, gemahnt_am, form, frist_bis) values ('40000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000005', '2026-11-29', 'brief', '2026-12-13') $$,
  '23514', 'Ein Schreiben gilt für ein Mitglied mit einem Datum, einer Form und einer Frist.', 'kein anderes Mitglied im Schreiben');
select throws_ok($$ insert into public.mahnungen (schreiben_id, sollstellung_id, gemahnt_am, form, frist_bis) values ('40000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000005', '2026-11-29', 'email', '2026-12-13') $$,
  '23505', null, 'ein Beitragsjahr nur einmal je Schreiben');
select lives_ok($$ insert into public.mahnungen (schreiben_id, sollstellung_id, gemahnt_am, form, frist_bis) values ('40000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000005', '2026-11-30', 'brief', '2026-12-14') $$, 'erneut mahnen');
-- nicht ändern, nicht löschen; Storno mit Grund
select throws_ok($$ update public.mahnungen set gemahnt_am = '2026-11-30' $$, '42501', null, 'Datum nicht änderbar');
select throws_ok($$ delete from public.mahnungen $$, '42501', null, 'nicht löschen');
select throws_ok($$ update public.mahnungen set storniert_am = now() where schreiben_id = '40000000-0000-4000-8000-000000000003' $$, '23514', null, 'Storno nur mit Grund');
select is(pg_temp.zeilen($q$ update public.mahnungen set storniert_am = now(), storno_grund = 'falsches Datum' where schreiben_id = '40000000-0000-4000-8000-000000000003' $q$), 1, 'Kassenwart storniert mit Grund');
select throws_ok($$ update public.mahnungen set storniert_am = now(), storno_grund = 'noch einmal' where schreiben_id = '40000000-0000-4000-8000-000000000003' $$, '23514', null, 'nur einmal stornieren');
select is((select count(*)::int from public.sollstellungen) || '/' || (select count(*)::int from public.zahlungen), '6/2', 'Erfassende sehen alle Sollstellungen und Zahlungen (Kassenwart)');
reset role;

-- Vorsitz: bezahlter Beitrag, eigene Mahnung nicht stornieren, fremde schon
select pg_temp.als('00000000-0000-4000-8000-000000000001');
select is((select count(*)::int from public.sollstellungen) || '/' || (select count(*)::int from public.zahlungen), '6/2', 'Erfassende sehen alle Sollstellungen und Zahlungen (Vorsitz)');
select throws_ok($$ insert into public.mahnungen (schreiben_id, sollstellung_id, gemahnt_am, form, frist_bis) values (gen_random_uuid(), '30000000-0000-4000-8000-000000000003', '2026-11-29', 'brief', '2026-12-13') $$,
  '23514', 'Dieser Beitrag ist nicht offen.', 'bezahlter Beitrag wird nicht gemahnt');
select throws_ok($$ update public.mahnungen set storniert_am = now(), storno_grund = 'zu streng' where schreiben_id = '40000000-0000-4000-8000-000000000005' $$,
  '42501', 'Die eigene Mahnung storniert ein anderes Vorstandsmitglied.', 'eigene Mahnung nicht stornieren');
select throws_ok($$ insert into public.mahnungen (schreiben_id, sollstellung_id, gemahnt_am, form, frist_bis) values (gen_random_uuid(), '30000000-0000-4000-8000-000000000001', '2026-11-30', 'brief', '2026-12-14') $$,
  '42501', null, 'eigene Mahnung nicht eintragen (Vorsitz)');
select lives_ok($$ insert into public.mahnungen (schreiben_id, sollstellung_id, gemahnt_am, form, frist_bis) values ('40000000-0000-4000-8000-000000000006', '30000000-0000-4000-8000-000000000005', '2026-11-30', 'email', '2026-12-14') $$, 'Vorsitz mahnt');
select is(pg_temp.zeilen($q$ update public.mahnungen set storniert_am = now(), storno_grund = 'doppelt' where schreiben_id = '40000000-0000-4000-8000-000000000006' $q$), 1, 'Vorsitz storniert fremde Mahnung');
select is(pg_temp.zeilen($q$ update public.verein_intern set kreditinstitut = 'Beispielbank' $q$), 1, 'Vorsitz ändert die Bankverbindung');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000002');
select is((select count(*)::int from public.sollstellungen) || '/' || (select count(*)::int from public.zahlungen), '6/2', 'Erfassende sehen alle Sollstellungen und Zahlungen (Stellvertretung)');
select lives_ok($$ insert into public.mahnungen (schreiben_id, sollstellung_id, gemahnt_am, form, frist_bis) values ('40000000-0000-4000-8000-000000000007', '30000000-0000-4000-8000-000000000005', '2026-11-30', 'brief', '2026-12-14') $$, 'Stellvertretung mahnt');
select is((select offen from public.mahnungen where schreiben_id = '40000000-0000-4000-8000-000000000007'), 600, 'offen nach Teilzahlung (Stellvertretung)');
select is(pg_temp.zeilen($q$ update public.verein_intern set kreditinstitut = 'Beispielbank eG' $q$), 1, 'Stellvertretung ändert die Bankverbindung');
reset role;

-- stornierte Sollstellung (ohne Zahlungen) nimmt keine Mahnung mehr an
select pg_temp.als('00000000-0000-4000-8000-000000000001');
select lives_ok($$ update public.sollstellungen set storniert_am = now(), storno_grund = 'Beitragslauf falsch' where id = '30000000-0000-4000-8000-000000000071' $$, 'Sollstellung mit Mahnung stornierbar');
select throws_ok($$ insert into public.mahnungen (schreiben_id, sollstellung_id, gemahnt_am, form, frist_bis) values (gen_random_uuid(), '30000000-0000-4000-8000-000000000071', '2026-11-29', 'brief', '2026-12-13') $$,
  '23514', 'Keine gültige Sollstellung für diese Mahnung.', 'keine Mahnung auf stornierte Sollstellung');
reset role;

-- ---------- übrige Rollen ----------
select pg_temp.als('00000000-0000-4000-8000-0000000000a1');
select is((select count(*)::int from public.sollstellungen) || '/' || (select count(*)::int from public.zahlungen), '6/2', 'Erfassende sehen alle Sollstellungen und Zahlungen (Administrator)');
select lives_ok($$ insert into public.mahnungen (schreiben_id, sollstellung_id, gemahnt_am, form, frist_bis) values ('40000000-0000-4000-8000-000000000008', '30000000-0000-4000-8000-000000000072', '2026-11-30', 'email', '2026-12-14') $$, 'Administrator ohne Mitglied mahnt');
select throws_ok($$ update public.mahnungen set storniert_am = now(), storno_grund = 'x' where schreiben_id = '40000000-0000-4000-8000-000000000008' $$,
  '42501', null, 'Administrator ohne Mitglied storniert nicht');
select is((select iban from public.verein_intern), 'DE02120300000000202051', 'Administrator liest die Bankverbindung');
select is(pg_temp.zeilen($q$ update public.verein_intern set kontoinhaber = null $q$), 1, 'Administrator ändert die Bankverbindung');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000004');
select is((select count(*)::int from public.mahnungen), 9, 'Schriftwart liest Mahnungen (auch stornierte)');
select ok((select count(*) from public.audit_log where tabelle = 'mahnungen') > 0 and (select count(*) from public.audit_log where tabelle = 'verein_intern') > 0, 'Schriftwart liest den Verlauf');
select throws_ok($$ insert into public.mahnungen (schreiben_id, sollstellung_id, gemahnt_am, form, frist_bis) values (gen_random_uuid(), '30000000-0000-4000-8000-000000000005', '2026-11-30', 'brief', '2026-12-14') $$, '42501', null, 'Schriftwart mahnt nicht');
select is(pg_temp.zeilen($q$ update public.mahnungen set storniert_am = now(), storno_grund = 'x' where storniert_am is null $q$), 0, 'Schriftwart storniert nicht');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000005');
select is((select count(*)::int from public.mahnungen), 0, 'Mitglied ohne Amt sieht keine Mahnungen');
select is((select count(*)::int from public.audit_log where tabelle in ('mahnungen', 'verein_intern')), 0, 'Mitglied ohne Amt liest keinen Verlauf dazu');
select throws_ok($$ insert into public.mahnungen (schreiben_id, sollstellung_id, gemahnt_am, form, frist_bis) values (gen_random_uuid(), '30000000-0000-4000-8000-000000000005', '2026-11-30', 'brief', '2026-12-14') $$, '42501', null, 'Mitglied ohne Amt mahnt nicht');
select is(pg_temp.zeilen($q$ update public.mahnungen set storniert_am = now(), storno_grund = 'x' $q$), 0, 'Mitglied ohne Amt storniert nicht');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000006');
select is((select count(*)::int from public.mahnungen), 0, 'Konto ohne Mitglied sieht keine Mahnungen');
select throws_ok($$ insert into public.mahnungen (schreiben_id, sollstellung_id, gemahnt_am, form, frist_bis) values (gen_random_uuid(), '30000000-0000-4000-8000-000000000005', '2026-11-30', 'brief', '2026-12-14') $$, '42501', null, 'Konto ohne Mitglied mahnt nicht');
reset role;
select ok((select count(*) from public.audit_log where tabelle = 'mahnungen' and mitglied_id = '10000000-0000-4000-8000-000000000007' and aktion = 'angelegt') = 3, 'Verlauf am Mitglied');

select * from finish();
rollback;
