-- K2a (ADR 0019): Belege – Bucket belege (privat, JPEG/PDF, 5 MB), Storage-Policies je Rolle, Tabelle belege
-- (Datei muss existieren, Typ und Größe aus den Metadaten, unveränderlich), Zurückziehen mit Vier-Augen-Prinzip.
begin;
select * from no_plan();

create function pg_temp.als(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
$$;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000000001', 'anna.beispiel@example.org'),
  ('00000000-0000-4000-8000-000000000002', 'ben.muster@example.org'),
  ('00000000-0000-4000-8000-000000000003', 'carla.kasse@example.org'),
  ('00000000-0000-4000-8000-000000000004', 'david.schreiber@example.org'),
  ('00000000-0000-4000-8000-000000000005', 'emil.regenbogen@example.org'),
  ('00000000-0000-4000-8000-0000000000a1', 'admin@example.org'),
  ('00000000-0000-4000-8000-0000000000b1', 'ohne-mitglied@example.org');
insert into public.mitglieder (id, art, vorname, nachname, eingetreten_am) values
  ('10000000-0000-4000-8000-000000000001', 'natuerlich', 'Anna', 'Beispiel', '2024-01-01'),
  ('10000000-0000-4000-8000-000000000002', 'natuerlich', 'Ben', 'Muster', '2024-01-01'),
  ('10000000-0000-4000-8000-000000000003', 'natuerlich', 'Carla', 'Kasse', '2024-01-01'),
  ('10000000-0000-4000-8000-000000000004', 'natuerlich', 'David', 'Schreiber', '2024-01-01'),
  ('10000000-0000-4000-8000-000000000005', 'natuerlich', 'Emil', 'Regenbogen', '2024-01-01');
insert into public.profile (user_id, mitglied_id) values
  ('00000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001'),
  ('00000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000002'),
  ('00000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000003'),
  ('00000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000004'),
  ('00000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000005');
insert into public.administratoren (user_id) values ('00000000-0000-4000-8000-0000000000a1');
insert into public.aemter (mitglied_id, amt, von) values
  ('10000000-0000-4000-8000-000000000001', 'vorsitz', '2024-01-01'),
  ('10000000-0000-4000-8000-000000000002', 'stv_vorsitz', '2024-01-01'),
  ('10000000-0000-4000-8000-000000000003', 'kassenwart', '2024-01-01'),
  ('10000000-0000-4000-8000-000000000004', 'schriftwart', '2024-01-01');
update public.konten set anfangsbestand = 100000, stichtag = intern.heute() - 30, eingerichtet_am = now();

create temp table k as select (select id from public.konten where art = 'giro') as giro, (select id from public.kategorien where name = 'Anschaffungen für die Kita') as kita,
  to_char(intern.heute(), 'YYYY') as j;
grant select on k to authenticated;
create function pg_temp.pfad(n int, endung text default 'jpg') returns text language sql as $$
  select (select j from k) || '/00000000-0000-4000-8000-' || lpad(n::text, 12, '0') || '.' || endung
$$;
grant execute on function pg_temp.pfad(int, text) to authenticated;
-- Datei „hochladen“ (Zeile in storage.objects wie die Storage-API)
create function pg_temp.datei(n int, endung text default 'jpg') returns void language sql as $$
  insert into storage.objects (bucket_id, name, metadata)
  values ('belege', pg_temp.pfad(n, endung), json_build_object('mimetype', case endung when 'pdf' then 'application/pdf' else 'image/jpeg' end, 'size', 1000 + n)::jsonb)
$$;
grant execute on function pg_temp.datei(int, text) to authenticated;
create function pg_temp.beleg(n int) returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object('pfad', pg_temp.pfad(n), 'sha256', repeat('a', 64)))
$$;
grant execute on function pg_temp.beleg(int) to authenticated;

-- ---------- Bucket und Rechte ----------
select results_eq($$ select public, file_size_limit, allowed_mime_types from storage.buckets where id = 'belege' $$,
  $$ values (false, 5242880::bigint, array['image/jpeg', 'application/pdf']) $$, 'Bucket privat, 5 MB, nur JPEG und PDF');
select is((select count(*)::int from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname like 'belege%'
  and (roles && array['anon', 'public']::name[] or cmd = 'UPDATE')), 0, 'keine Policy für anon/public, keine zum Ändern');
select table_privs_are('public', 'belege', 'anon', array[]::text[], 'anon ohne Rechte auf belege');
select table_privs_are('public', 'belege', 'authenticated', array['SELECT'], 'belege nur lesen (eintragen über Funktionen)');
select ok(not has_table_privilege('service_role', 'public.belege', 'INSERT'), 'Edge Functions tragen keine Belege ein');
select ok(not has_function_privilege('authenticated', f, 'EXECUTE'), 'kein Ausführungsrecht: ' || f)
  from unnest(array['intern.belege_eintragen(uuid,jsonb)', 'intern.beleg_pruefen()', 'intern.beleg_unveraenderlich()']) f;
select function_privs_are('public', f, a, 'anon', array[]::text[], 'anon ohne ' || f)
  from (values ('beleg_anhaengen', array['uuid', 'text', 'text', 'text']), ('beleg_rueckzug_beantragen', array['uuid', 'text']),
               ('beleg_rueckzug_freigeben', array['uuid']), ('beleg_rueckzug_zuruecknehmen', array['uuid']),
               ('buchen', array['date', 'uuid', 'bigint', 'uuid', 'text', 'text', 'jsonb'])) x(f, a);

-- ---------- Kassenwart: hochladen, buchen mit Beleg, nachreichen ----------
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select lives_ok($$ select pg_temp.datei(1) $$, 'Kassenwart lädt hoch');
select lives_ok($$ select pg_temp.datei(2, 'pdf') $$, 'auch PDF');
select throws_ok($$ insert into storage.objects (bucket_id, name, metadata) values ('belege', 'rechnung-mueller.jpg', '{"mimetype":"image/jpeg","size":1}') $$,
  '42501', null, 'Pfad mit Dateinamen abgelehnt');
select throws_ok($$ insert into storage.objects (bucket_id, name, metadata) values ('belege', (select j from k) || '/../x.jpg', '{}') $$, '42501', null, 'Pfad mit .. abgelehnt');
select lives_ok($$ select public.buchen(intern.heute(), (select giro from k), -21400, (select kita from k), 'Spielzeugkiste', 'Bausteine', pg_temp.beleg(1)) $$, 'Ausgabe mit Beleg');
select results_eq($$ select typ, groesse, art, hochgeladen_von_mitglied::text from public.belege $$,
  $$ values ('image/jpeg', 1001, 'beleg', '10000000-0000-4000-8000-000000000003') $$, 'Typ und Größe aus den Metadaten der Datei');
select throws_ok($$ select public.buchen(intern.heute(), (select giro from k), -100, (select kita from k), 'X', 'Y', pg_temp.beleg(9)) $$, '23514', null, 'Datei muss im Speicher liegen');
select throws_ok($$ select public.buchen(intern.heute(), (select giro from k), -100, (select kita from k), 'X', 'Y') $$, '23514', 'Ausgaben brauchen einen Beleg – ohne Quittung einen Eigenbeleg.', 'Ausgabe ohne Beleg abgelehnt (K2b)');
select throws_ok($$ select public.buchen(intern.heute(), (select giro from k), -100, (select kita from k), 'X', 'Y', '[]') $$, '23514', null, 'leere Liste zählt nicht');
select lives_ok($$ select public.buchen(intern.heute(), (select giro from k), 100, (select id from public.kategorien where name = 'Spenden'), 'X', 'Y') $$, 'Einnahme ohne Beleg erlaubt');
select is((select count(*)::int from public.buchungen where betrag = -100), 0, '… dann auch keine Buchung');
select throws_ok($$ select public.buchen(intern.heute(), (select giro from k), -100, (select kita from k), 'X', 'Y', pg_temp.beleg(1)) $$, '23505', null, 'Datei nicht doppelt zuordnen');
select lives_ok($$ select public.beleg_anhaengen((select id from public.buchungen limit 1), pg_temp.pfad(2, 'pdf'), repeat('b', 64), 'eigenbeleg') $$, 'Eigenbeleg nachreichen');
select is((select typ from public.belege where art = 'eigenbeleg'), 'application/pdf', 'PDF als Eigenbeleg');
select throws_ok($$ select public.beleg_anhaengen('00000000-0000-4000-8000-000000000000', pg_temp.pfad(1), repeat('a', 64)) $$, '23514', null, 'nur an vorhandene Buchungen');
select lives_ok($$ select pg_temp.datei(3) $$, 'noch eine Datei (abgebrochener Upload)');
select set_config('storage.allow_delete_query', 'true', true);
create temp table geloescht (n int);
grant all on geloescht to authenticated;
with x as (delete from storage.objects where bucket_id = 'belege' and name = pg_temp.pfad(3) returning 1) insert into geloescht select count(*) from x;
with x as (delete from storage.objects where bucket_id = 'belege' and name = pg_temp.pfad(1) returning 1) insert into geloescht select count(*) from x;
select results_eq($$ select n::int from geloescht $$, $$ values (1), (0) $$, 'unzugeordnete Datei löschbar, zugeordnete nicht');
with x as (update storage.objects set metadata = '{}' where bucket_id = 'belege' returning 1) insert into geloescht select count(*) + 10 from x;
select is((select max(n)::int from geloescht), 10, 'Dateien nicht änderbar (keine Update-Policy)');
select throws_ok($$ update public.belege set art = 'eigenbeleg' $$, '42501', null, 'Kassenwart ändert keinen Beleg');
select throws_ok($$ delete from public.belege $$, '42501', null, 'Kassenwart löscht keinen Beleg');
select ok((select count(*) from public.audit_log where tabelle = 'belege') > 0, 'Protokoll der Belege');
reset role;
select throws_ok($$ update public.belege set art = 'eigenbeleg' $$, '42501', null, 'auch postgres ändert keinen Beleg');
select throws_ok($$ delete from public.belege $$, '42501', null, 'auch postgres löscht keinen Beleg');
select throws_ok($$ truncate public.belege $$, '42501', null, 'auch postgres leert die Belege nicht');

-- ---------- Zurückziehen (Vier-Augen-Prinzip) ----------
select pg_temp.als('00000000-0000-4000-8000-000000000001');
select throws_ok($$ select public.beleg_rueckzug_beantragen((select id from public.belege where art = 'beleg'), 'falsches Foto') $$, '42501', null, 'Vorsitz beantragt nicht');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select lives_ok($$ select public.beleg_rueckzug_beantragen((select id from public.belege where art = 'beleg'), 'falsches Foto') $$, 'Kassenwart beantragt mit Grund');
select throws_ok($$ select public.beleg_rueckzug_beantragen((select id from public.belege where art = 'beleg'), 'nochmal') $$, '23514', null, 'nicht doppelt beantragen');
select throws_ok($$ select public.beleg_rueckzug_freigeben((select id from public.belege where art = 'beleg')) $$, '42501', null, 'Kassenwart gibt nicht selbst frei');
with x as (delete from storage.objects where bucket_id = 'belege' and name = pg_temp.pfad(1) returning 1) insert into geloescht select count(*) + 20 from x;
select is((select max(n)::int from geloescht), 20, 'vor der Freigabe bleibt die Datei');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000004');
select throws_ok($$ select public.beleg_rueckzug_freigeben((select id from public.belege where art = 'beleg')) $$, '42501', null, 'Schriftwart gibt nicht frei');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000001');
select is(public.beleg_rueckzug_freigeben((select id from public.belege where art = 'beleg')), pg_temp.pfad(1), 'Vorsitz gibt frei (Pfad zurück zum Löschen)');
select throws_ok($$ select public.beleg_rueckzug_freigeben((select id from public.belege where art = 'beleg')) $$, '23514', null, 'nur einmal');
select set_config('storage.allow_delete_query', 'true', true);
with x as (delete from storage.objects where bucket_id = 'belege' and name = pg_temp.pfad(1) returning 1) insert into geloescht select count(*) + 30 from x;
select is((select max(n)::int from geloescht), 31, 'nach der Freigabe löscht die Freigebende die Datei');
select results_eq($$ select rueckzug_grund, rueckzug_beantragt_von::text, rueckzug_freigegeben_von::text from public.belege where art = 'beleg' $$,
  $$ values ('falsches Foto', '10000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001') $$, 'Platzhalter mit Grund und Personen bleibt');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select lives_ok($$ select public.beleg_rueckzug_beantragen((select id from public.belege where art = 'eigenbeleg'), 'versehentlich') $$, 'zweiter Antrag');
select lives_ok($$ select public.beleg_rueckzug_zuruecknehmen((select id from public.belege where art = 'eigenbeleg')) $$, 'Antrag zurücknehmen');
select is((select rueckzug_beantragt_am from public.belege where art = 'eigenbeleg'), null, 'Antrag weg');
reset role;

-- ---------- übrige Rollen ----------
create function pg_temp.lesend(uid uuid, wer text) returns setof text language plpgsql as $$
begin
  perform pg_temp.als(uid);
  return next ok((select count(*) from public.belege) = 2 and (select count(*) from storage.objects where bucket_id = 'belege') = 1, wer || ' liest Belege und Dateien');
  return next ok((select count(*) from public.audit_log where tabelle = 'belege') > 0, wer || ' liest das Protokoll der Belege');
  return next throws_ok($q$ select pg_temp.datei(7) $q$, '42501', null, wer || ' lädt nicht hoch');
  return next throws_ok($q$ select public.beleg_anhaengen((select id from public.buchungen limit 1), pg_temp.pfad(2, 'pdf'), repeat('c', 64)) $q$, '42501', null, wer || ' reicht nicht nach');
  reset role;
end $$;
select * from pg_temp.lesend('00000000-0000-4000-8000-000000000001', 'Vorsitz');
select * from pg_temp.lesend('00000000-0000-4000-8000-000000000002', 'stellv. Vorsitz');
select * from pg_temp.lesend('00000000-0000-4000-8000-000000000004', 'Schriftwart');
select * from pg_temp.lesend('00000000-0000-4000-8000-0000000000a1', 'Administrator');
create function pg_temp.ohne(uid uuid, wer text) returns setof text language plpgsql as $$
begin
  perform pg_temp.als(uid);
  return next is((select count(*)::int from public.belege) + (select count(*)::int from storage.objects where bucket_id = 'belege'), 0, wer || ' sieht keine Belege');
  return next is((select count(*)::int from public.audit_log where tabelle = 'belege'), 0, wer || ' liest kein Protokoll der Belege');
  return next throws_ok($q$ select pg_temp.datei(8) $q$, '42501', null, wer || ' lädt nicht hoch');
  reset role;
end $$;
select * from pg_temp.ohne('00000000-0000-4000-8000-000000000005', 'Mitglied ohne Amt');
select * from pg_temp.ohne('00000000-0000-4000-8000-0000000000b1', 'Konto ohne Mitglied');

-- ---------- weitere Fälle: Stellvertretung, Kassenwart löscht nach Freigabe, Ablehnungen ----------
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select lives_ok($$ select pg_temp.datei(4) $$, 'Datei 4');
select lives_ok($$ select public.beleg_anhaengen((select id from public.buchungen limit 1), pg_temp.pfad(4), repeat('d', 64)) $$, 'Beleg 4 nachgereicht');
select lives_ok($$ select pg_temp.datei(5) $$, 'Datei 5 (unzugeordnet)');
select lives_ok($$ select public.beleg_rueckzug_beantragen((select id from public.belege where pfad = pg_temp.pfad(4)), 'unscharf') $$, 'Antrag für Beleg 4');
select throws_ok($$ select pg_temp.datei(1) $$, '42501', null, 'kein neuer Upload unter dem Pfad eines (zurückgezogenen) Belegs');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000001');
select set_config('storage.allow_delete_query', 'true', true);
with x as (delete from storage.objects where bucket_id = 'belege' and name = pg_temp.pfad(5) returning 1) insert into geloescht select count(*) + 40 from x;
select is((select max(n)::int from geloescht), 40, 'Vorsitz löscht keine unzugeordnete Datei');
reset role;
select pg_temp.als('00000000-0000-4000-8000-0000000000a1');
select throws_ok($$ select public.beleg_rueckzug_freigeben((select id from public.belege where pfad = pg_temp.pfad(4))) $$, '42501', null, 'Administrator gibt nicht frei');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000005');
select throws_ok($$ select public.beleg_rueckzug_freigeben((select id from public.belege where pfad = pg_temp.pfad(4))) $$, '42501', null, 'Mitglied ohne Amt gibt nicht frei');
select throws_ok($$ select public.beleg_rueckzug_zuruecknehmen((select id from public.belege where pfad = pg_temp.pfad(4))) $$, '42501', null, 'Mitglied nimmt nicht zurück');
select throws_ok($$ select public.buchen(intern.heute(), (select giro from k), -100, (select kita from k), 'X', 'Y', '[]') $$, '42501', null, 'Mitglied bucht nicht');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000002');
select is(public.beleg_rueckzug_freigeben((select id from public.belege where pfad = pg_temp.pfad(4))), pg_temp.pfad(4), 'Stellvertretung gibt frei');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000004');
select set_config('storage.allow_delete_query', 'true', true);
with x as (delete from storage.objects where bucket_id = 'belege' and name = pg_temp.pfad(4) returning 1) insert into geloescht select count(*) + 50 from x;
select is((select max(n)::int from geloescht), 50, 'Schriftwart löscht keine zurückgezogene Datei');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select throws_ok($$ select public.beleg_rueckzug_zuruecknehmen((select id from public.belege where pfad = pg_temp.pfad(4))) $$, '23514', null, 'nach der Freigabe nicht mehr zurücknehmen');
select set_config('storage.allow_delete_query', 'true', true);
with x as (delete from storage.objects where bucket_id = 'belege' and name = pg_temp.pfad(4) returning 1) insert into geloescht select count(*) + 60 from x;
select is((select max(n)::int from geloescht), 61, 'Kassenwart löscht die zurückgezogene Datei');
-- Kennzeichen selbst setzen hilft nicht (kein Recht zum Ändern)
select set_config('intern.beleg_rueckzug', 'an', true);
select throws_ok($$ update public.belege set rueckzug_grund = null $$, '42501', null, 'Kennzeichen selbst gesetzt: trotzdem kein Ändern');
reset role;
-- auch als postgres mit Kennzeichen nur erlaubte Übergänge
select set_config('intern.beleg_rueckzug', 'an', true);
select throws_ok($$ update public.belege set rueckzug_grund = 'x', rueckzug_beantragt_am = now(), rueckzug_beantragt_von = '10000000-0000-4000-8000-000000000003',
    rueckzug_freigegeben_am = now(), rueckzug_freigegeben_von = '10000000-0000-4000-8000-000000000003' where art = 'eigenbeleg' $$,
  '42501', null, 'postgres: Antrag und Freigabe in einem Schritt durch dieselbe Person abgelehnt');
select lives_ok($$ update public.belege set rueckzug_grund = 'x', rueckzug_beantragt_am = now(), rueckzug_beantragt_von = '10000000-0000-4000-8000-000000000003' where art = 'eigenbeleg' $$,
  'postgres: Antrag allein erlaubt');
select throws_ok($$ update public.belege set rueckzug_freigegeben_am = now(), rueckzug_freigegeben_von = '10000000-0000-4000-8000-000000000003' where art = 'eigenbeleg' $$,
  '42501', null, 'postgres: Freigabe durch die beantragende Person abgelehnt');
select throws_ok($$ update public.belege set sha256 = repeat('0', 64) where art = 'eigenbeleg' $$, '42501', null, 'postgres: Kernspalten auch mit Kennzeichen fest');
select set_config('intern.beleg_rueckzug', '', true);

set local role anon;
select throws_ok($$ select count(*) from public.belege $$, '42501', null, 'anon liest keine Belege');
select is((select count(*)::int from storage.objects where bucket_id = 'belege'), 0, 'anon sieht keine Dateien');
reset role;

select * from finish();
rollback;
