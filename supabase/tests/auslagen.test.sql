-- K4a (ADR 0020): Auslagenersatz – einreichen (Vorstand, für sich oder Helfer), Freigabe nur durch eine andere Person
-- (nicht für sich selbst, nicht wer erfasst hat), ablehnen, zurückziehen, erstatten nur Kassenwart (Ausgabe mit dem
-- Beleg, genau der Betrag), IBAN nur für den Kassenwart und danach gelöscht, im Protokoll gekürzt; Speicher-Policies
-- für auslagen/; Rechte je Rolle (Zugriff und Ablehnung).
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
  ('00000000-0000-4000-8000-0000000000a1', 'admin@example.org');
insert into public.mitglieder (id, art, vorname, nachname, eingetreten_am) values
  ('10000000-0000-4000-8000-000000000001', 'natuerlich', 'Anna', 'Beispiel', '2024-01-01'),
  ('10000000-0000-4000-8000-000000000002', 'natuerlich', 'Ben', 'Muster', '2024-01-01'),
  ('10000000-0000-4000-8000-000000000003', 'natuerlich', 'Carla', 'Kasse', '2024-01-01'),
  ('10000000-0000-4000-8000-000000000004', 'natuerlich', 'David', 'Schreiber', '2024-01-01'),
  ('10000000-0000-4000-8000-000000000005', 'natuerlich', 'Emil', 'Regenbogen', '2024-01-01'),
  ('10000000-0000-4000-8000-000000000006', 'natuerlich', 'Sonja', 'Sonnenschein', '2024-01-01');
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

create temp table k as select (select id from public.konten where art = 'giro') as giro, (select id from public.konten where art = 'bar') as bar,
  (select id from public.kategorien where name = 'Verwaltung (Porto, Druck)') as verwaltung,
  (select id from public.kategorien where name = 'Spenden') as spenden,
  to_char(intern.heute(), 'YYYY') as j;
grant select on k to authenticated;
create function pg_temp.pfad(n int) returns text language sql as $$
  select 'auslagen/' || (select j from k) || '/00000000-0000-4000-8000-' || lpad(n::text, 12, '0') || '.jpg'
$$;
grant execute on function pg_temp.pfad(int) to authenticated;
-- Datei „hochladen“ wie die Storage-API (Eigentümer = angemeldete Person)
create function pg_temp.datei(n int) returns void language sql as $$
  insert into storage.objects (bucket_id, name, owner_id, metadata)
  values ('belege', pg_temp.pfad(n), (select auth.uid())::text, '{"mimetype": "image/jpeg", "size": 1000}')
$$;
grant execute on function pg_temp.datei(int) to authenticated;
-- Datei löschen wie die Storage-API (die Policies entscheiden); liefert die Zahl gelöschter Dateien
create function pg_temp.loeschen(n int) returns int language plpgsql as $$
declare z int;
begin
  perform set_config('storage.allow_delete_query', 'true', true);
  with x as (delete from storage.objects where bucket_id = 'belege' and name = pg_temp.pfad(n) returning 1) select count(*)::int into z from x;
  return z;
end $$;
grant execute on function pg_temp.loeschen(int) to authenticated;
-- Antrag einreichen (für sich bzw. für ein Mitglied oder einen Namen)
create function pg_temp.einreichen(n int, fuer uuid default null, name text default null, betrag bigint default 2380, art text default 'ueberweisung')
  returns uuid language sql as $$
  select public.auslage_einreichen(fuer, name, intern.heute() - 1, betrag, 'Druckerei Beispiel', 'Plakate Sommerfest', (select verwaltung from k),
    pg_temp.pfad(n), repeat('b', 64), 'beleg', art, case art when 'ueberweisung' then 'DE89 3704 0044 0532 0130 00' end,
    case art when 'ueberweisung' then 'Ben Muster' end)
$$;
grant execute on function pg_temp.einreichen(int, uuid, text, bigint, text) to authenticated;
create temp table ids (name text primary key, id uuid);
grant all on ids to authenticated;

-- ---------- Rechte ----------
select table_privs_are('public', t, 'anon', array[]::text[], 'anon ohne Rechte auf ' || t) from unnest(array['auslagen', 'auslage_konten']) t;
select table_privs_are('public', t, 'authenticated', array['SELECT'], 'nur lesen (schreiben über Funktionen): ' || t) from unnest(array['auslagen', 'auslage_konten']) t;
select ok(not has_table_privilege('service_role', 'public.' || t, p), 'service_role ohne ' || p || ' auf ' || t)
  from unnest(array['auslagen', 'auslage_konten']) t, unnest(array['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) p;
select function_privs_are('public', f, a, 'anon', array[]::text[], 'anon ohne ' || f)
  from (values ('auslage_einreichen', array['uuid', 'text', 'date', 'bigint', 'text', 'text', 'uuid', 'text', 'text', 'text', 'text', 'text', 'text']),
               ('auslage_zurueckziehen', array['uuid']), ('auslage_freigeben', array['uuid']), ('auslage_ablehnen', array['uuid', 'text']),
               ('auslage_erstatten', array['uuid', 'uuid', 'date', 'uuid'])) x(f, a);
select ok(not has_function_privilege('authenticated', f, 'EXECUTE'), 'kein Ausführungsrecht: ' || f)
  from unnest(array['intern.auslage_pruefen()', 'intern.auslage_unveraenderlich()']) f;
select is((select count(*)::int from pg_policies where schemaname = 'public' and tablename in ('auslagen', 'auslage_konten') and cmd <> 'SELECT'), 0,
  'keine Schreib-Policies');

-- ---------- Ben (Stellvertretung) reicht für sich ein ----------
select pg_temp.als('00000000-0000-4000-8000-000000000002');
select lives_ok($$ select pg_temp.datei(1) $$, 'Vorstandsmitglied lädt unter auslagen/ hoch');
select throws_ok($$ insert into storage.objects (bucket_id, name, owner_id, metadata) values ('belege', (select j from k) || '/00000000-0000-4000-8000-000000000099.jpg', (select auth.uid())::text, '{"mimetype": "image/jpeg", "size": 1}') $$,
  '42501', null, 'ohne Präfix nur der Kassenwart');
select throws_ok($$ select pg_temp.einreichen(2) $$, '23514', 'Die Datei des Belegs fehlt im Speicher.', 'Datei muss im Speicher liegen');
select throws_ok($$ select public.auslage_einreichen(null, null, intern.heute() + 1, 100, 'X', 'Y', null, pg_temp.pfad(1), repeat('b', 64), 'beleg', 'bar') $$,
  '23514', null, 'Datum nicht in der Zukunft');
select throws_ok($$ select public.auslage_einreichen(null, null, intern.heute(), 100, 'X', 'Y', (select spenden from k), pg_temp.pfad(1), repeat('b', 64), 'beleg', 'bar') $$,
  '23514', 'Die Kategorie passt nicht zu einer Ausgabe.', 'Kategorie einer Einnahme abgelehnt');
select throws_ok($$ select public.auslage_einreichen(null, null, intern.heute(), 100, 'X', 'Y', null, pg_temp.pfad(1), repeat('b', 64), 'beleg', 'ueberweisung', 'DE89370400440532013001', 'Ben') $$,
  '23514', 'Bitte eine gültige IBAN angeben.', 'IBAN mit falscher Prüfziffer abgelehnt');
insert into ids values ('ben', pg_temp.einreichen(1));
select is((select fuer_mitglied_id::text || '/' || eingereicht_von_mitglied::text || '/' || iban_kurz from public.auslagen where id = (select id from ids where name = 'ben')),
  '10000000-0000-4000-8000-000000000002/10000000-0000-4000-8000-000000000002/DE89 •••• •••• •••• ••30 00', 'für sich, erfasst von sich, IBAN gekürzt');
select is((select count(*)::int from public.auslage_konten), 0, 'Stellvertretung liest die IBAN nicht');
select throws_ok($$ select public.auslage_freigeben((select id from ids where name = 'ben')) $$, '23514', null, 'eigenen Antrag nicht freigeben');
select throws_ok($$ select public.auslage_ablehnen((select id from ids where name = 'ben'), 'nein') $$, '23514', null, 'eigenen Antrag nicht ablehnen');
select throws_ok($$ select public.auslage_erstatten((select id from ids where name = 'ben'), (select giro from k), intern.heute(), (select verwaltung from k)) $$,
  '42501', null, 'Stellvertretung erstattet nicht');
select is(pg_temp.loeschen(1), 0, 'Datei eines offenen Antrags nicht löschen (eigene)');
select throws_ok($$ select pg_temp.einreichen(1) $$, '23505', null, 'eine Datei nur für einen Antrag');
reset role;

-- ---------- Kassenwart: liest IBAN, kann offene Datei nicht löschen; eigener Antrag ----------
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select is((select iban || '/' || kontoinhaber from public.auslage_konten), 'DE89370400440532013000/Ben Muster', 'Kassenwart liest die IBAN');
select is(pg_temp.loeschen(1), 0, 'auch der Kassenwart löscht die Datei eines offenen Antrags nicht');
select throws_ok($$ select public.auslage_erstatten((select id from ids where name = 'ben'), (select giro from k), intern.heute(), (select verwaltung from k)) $$,
  '23514', null, 'nicht vor der Freigabe erstatten');
select lives_ok($$ select pg_temp.datei(3) $$, 'Kassenwart lädt für den eigenen Antrag hoch');
insert into ids values ('carla', pg_temp.einreichen(3, null, null, 850, 'bar'));
-- Helferin (Mitglied) und Helfer ohne Mitgliedschaft, erfasst vom Kassenwart
select lives_ok($$ select pg_temp.datei(4) $$, 'Datei für Helferin');
insert into ids values ('sonja', pg_temp.einreichen(4, '10000000-0000-4000-8000-000000000006', null, 1530, 'bar'));
select lives_ok($$ select pg_temp.datei(5) $$, 'Datei für Helfer ohne Mitgliedschaft');
insert into ids values ('helfer', pg_temp.einreichen(5, null, 'Klara Krümel', 990, 'bar'));
select throws_ok($$ select public.auslage_freigeben((select id from ids where name = 'carla')) $$, '23514', null, 'Kassenwart gibt eigenen Antrag nicht frei');
select throws_ok($$ select public.auslage_freigeben((select id from ids where name = 'sonja')) $$, '23514', null, 'wer erfasst hat, gibt nicht frei');
reset role;

-- ---------- fremde Datei, Datei eines Antrags an eine Buchung ----------
select pg_temp.als('00000000-0000-4000-8000-000000000002');
select lives_ok($$ select pg_temp.datei(9) $$, 'Ben lädt eine Datei hoch (noch kein Antrag)');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000001');
select throws_ok($$ select pg_temp.einreichen(9) $$, '42501', 'Nur eine selbst hochgeladene Datei einreichen.', 'fremde Datei nicht einreichen');
select is((select count(*)::int from public.auslage_konten), 0, 'Vorsitz liest keine IBAN');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select throws_ok($$ select public.buchen(intern.heute(), (select giro from k), -100, (select verwaltung from k), 'X', 'Y', jsonb_build_array(jsonb_build_object('pfad', pg_temp.pfad(1), 'sha256', repeat('b', 64)))) $$,
  '23514', 'Belege eines Antrags auf Auslagenersatz werden mit der Erstattung zugeordnet.', 'Datei eines Antrags nicht per buchen zuordnen');
select throws_ok($$ select public.beleg_anhaengen(public.buchen(intern.heute(), (select giro from k), 100, (select spenden from k), 'X', 'Y'), pg_temp.pfad(1), repeat('b', 64)) $$,
  '23514', 'Belege eines Antrags auf Auslagenersatz werden mit der Erstattung zugeordnet.', 'auch nicht per beleg_anhaengen');
reset role;

-- ---------- Vier-Augen-Prinzip auch im SQL Editor ----------
select throws_ok($$ update public.auslagen set betrag = 1 where id = (select id from ids where name = 'ben') $$, '42501', null, 'Inhalt unveränderlich');
select throws_ok($$ delete from public.auslagen where id = (select id from ids where name = 'ben') $$, '42501', null, 'nicht löschen');
select throws_ok($$ truncate public.auslagen cascade $$, '42501', null, 'nicht leeren');
select throws_ok($$ select set_config('intern.auslage', 'an', true); update public.auslagen set freigegeben_am = now(), freigegeben_von = '10000000-0000-4000-8000-000000000002' where id = (select id from ids where name = 'ben') $$,
  '42501', null, 'auch mit Kennzeichen keine Freigabe durch sich selbst');
select throws_ok($$ select set_config('intern.auslage', 'an', true); update public.auslagen set freigegeben_am = now(), freigegeben_von = null where id = (select id from ids where name = 'ben') $$,
  '42501', null, 'Freigabe nie ohne Person');
select throws_ok($$ select set_config('intern.auslage', 'an', true); update public.auslagen set freigegeben_am = now(), freigegeben_von = '10000000-0000-4000-8000-000000000006' where id = (select id from ids where name = 'ben') $$,
  '42501', null, 'Freigabe nur durch eine Person mit Vorstandsamt');
select set_config('intern.auslage', '', false);

-- ---------- Administrator ohne Mitglied, Mitglied ohne Amt, anon ----------
select pg_temp.als('00000000-0000-4000-8000-0000000000a1');
select is((select count(*)::int from public.auslagen), 4, 'Administrator liest Anträge');
select is((select count(*)::int from public.auslage_konten), 0, 'Administrator liest keine IBAN');
select throws_ok($$ select public.auslage_freigeben((select id from ids where name = 'ben')) $$, '42501', null, 'Administrator ohne Mitglied gibt nicht frei');
select throws_ok($$ select pg_temp.einreichen(6) $$, '42501', null, 'Administrator ohne Mitglied reicht nicht ein');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000005');
select is((select count(*)::int from public.auslagen), 0, 'Mitglied ohne Amt liest keine Anträge');
select throws_ok($$ select public.auslage_freigeben((select id from ids where name = 'ben')) $$, '42501', null, 'Mitglied ohne Amt gibt nicht frei');
select throws_ok($$ select pg_temp.datei(7) $$, '42501', null, 'Mitglied ohne Amt lädt nicht hoch');
reset role;
set local role anon;
select throws_ok($$ select count(*) from public.auslagen $$, '42501', null, 'anon liest nicht');
select throws_ok($$ select public.auslage_freigeben(gen_random_uuid()) $$, '42501', null, 'anon gibt nicht frei');
reset role;

-- ---------- Schriftwart: liest, keine IBAN; gibt frei ----------
select pg_temp.als('00000000-0000-4000-8000-000000000004');
select is((select count(*)::int from public.auslage_konten), 0, 'Schriftwart liest keine IBAN');
select lives_ok($$ select public.auslage_freigeben((select id from ids where name = 'carla')) $$, 'Schriftwart gibt den Antrag des Kassenwarts frei');
select throws_ok($$ select public.auslage_freigeben((select id from ids where name = 'carla')) $$, '23514', null, 'nicht zweimal');
select is((select public.auslage_ablehnen((select id from ids where name = 'helfer'), 'ohne Bezug zum Verein')), pg_temp.pfad(5), 'Schriftwart lehnt ab, Pfad zurück');
select is(pg_temp.loeschen(5), 1, 'ablehnende Person löscht die Datei');
reset role;

-- ---------- Kassenwart und Stellvertretung geben Anträge des Vorsitz frei ----------
select pg_temp.als('00000000-0000-4000-8000-000000000001');
select lives_ok($$ select pg_temp.datei(10) $$, 'Datei Vorsitz 1');
select lives_ok($$ select pg_temp.datei(11) $$, 'Datei Vorsitz 2');
insert into ids values ('anna1', pg_temp.einreichen(10, null, null, 500, 'bar')), ('anna2', pg_temp.einreichen(11, null, null, 600, 'bar'));
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select lives_ok($$ select public.auslage_freigeben((select id from ids where name = 'anna1')) $$, 'Kassenwart gibt frei');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000002');
select lives_ok($$ select public.auslage_freigeben((select id from ids where name = 'anna2')) $$, 'Stellvertretung gibt frei');
reset role;
-- ---------- Vorsitz gibt Bens Antrag frei; Ben zieht nicht mehr zurück ----------
select pg_temp.als('00000000-0000-4000-8000-000000000001');
select lives_ok($$ select public.auslage_freigeben((select id from ids where name = 'ben')) $$, 'Vorsitz gibt frei');
select throws_ok($$ select public.auslage_zurueckziehen((select id from ids where name = 'sonja')) $$, '23514', null, 'nur wer erfasst hat, zieht zurück');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000002');
select throws_ok($$ select public.auslage_zurueckziehen((select id from ids where name = 'ben')) $$, '23514', null, 'nach der Freigabe kein Rückzug');
reset role;

-- ---------- Kassenwart erstattet; zieht den Helferinnen-Antrag zurück ----------
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select throws_ok($$ select public.auslage_erstatten((select id from ids where name = 'ben'), (select giro from k), intern.heute() + 1, (select verwaltung from k)) $$,
  '23514', null, 'Datum in der Zukunft (Prüfung der Buchung)');
insert into ids values ('buchung_ben', public.auslage_erstatten((select id from ids where name = 'ben'), (select giro from k), intern.heute(), (select verwaltung from k)));
select results_eq($$ select b.betrag, b.art, b.gegenpartei, b.text from public.buchungen b where b.id = (select id from ids where name = 'buchung_ben') $$,
  $$ values (-2380::bigint, 'ausgabe', 'Ben Muster (Auslagenersatz)', 'Plakate Sommerfest') $$, 'Ausgabe mit genau dem Betrag');
select is((select pfad from public.belege where buchung_id = (select id from ids where name = 'buchung_ben')), pg_temp.pfad(1), 'Beleg aus dem Antrag an der Buchung');
select is((select count(*)::int from public.auslage_konten), 0, 'IBAN nach der Erstattung gelöscht');
select is((select iban_kurz from public.auslagen where id = (select id from ids where name = 'ben')), 'DE89 •••• •••• •••• ••30 00', 'gekürzte IBAN bleibt');
select throws_ok($$ select public.auslage_erstatten((select id from ids where name = 'ben'), (select giro from k), intern.heute(), (select verwaltung from k)) $$,
  '23514', null, 'nicht zweimal erstatten');
select lives_ok($$ select public.auslage_erstatten((select id from ids where name = 'carla'), (select bar from k), intern.heute(), (select verwaltung from k)) $$,
  'eigene Auslage nach fremder Freigabe, bar aus der Barkasse');
select is(public.auslage_zurueckziehen((select id from ids where name = 'sonja')), pg_temp.pfad(4), 'erfassende Person zieht zurück');
select is(pg_temp.loeschen(4), 1, 'Datei des zurückgezogenen Antrags löschen');
select is(pg_temp.loeschen(1), 0, 'Beleg der Erstattung nicht löschen');
reset role;

-- Erstattung nur mit genau dem Betrag (auch im SQL Editor)
select throws_ok($$ select set_config('intern.auslage', 'an', true); update public.auslagen set erstattet_am = now(), buchung_id = (select id from ids where name = 'buchung_ben') where id = (select id from ids where name = 'anna1') $$,
  '42501', null, 'Erstattung mit anderem Betrag abgelehnt');
select set_config('intern.auslage', '', false);

-- ---------- abgebrochenes Einreichen; fremde Datei ----------
select pg_temp.als('00000000-0000-4000-8000-000000000002');
select lives_ok($$ select pg_temp.datei(8) $$, 'Datei ohne Antrag');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000001');
select is(pg_temp.loeschen(8), 0, 'fremde Datei ohne Antrag nicht löschen');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000002');
select is(pg_temp.loeschen(8), 1, 'eigene Datei ohne Antrag löschen');
reset role;

-- ---------- Protokoll ----------
select is((select count(*)::int from public.audit_log where tabelle = 'auslage_konten' and coalesce(neu, alt) ->> 'iban' = 'DE89 •••• •••• •••• ••30 00'), 2,
  'IBAN im Protokoll nur gekürzt (angelegt, gelöscht)');
select is((select count(*)::int from public.audit_log where tabelle = 'auslage_konten' and coalesce(neu, alt)::text like '%0532013000%'), 0, 'volle IBAN nie im Protokoll');
select is((select count(*)::int from public.audit_log where tabelle = 'auslagen' and mitglied_id = '10000000-0000-4000-8000-000000000002'), 3,
  'Protokoll am Mitglied (eingereicht, freigegeben, erstattet)');
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select ok((select count(*)::int from public.audit_log where tabelle = 'auslage_konten') > 0, 'Kassenwart sieht das IBAN-Protokoll');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000004');
select is((select count(*)::int from public.audit_log where tabelle = 'auslage_konten'), 0, 'Schriftwart sieht das IBAN-Protokoll nicht');
select ok((select count(*)::int from public.audit_log where tabelle = 'auslagen') > 0, 'Schriftwart sieht das Protokoll der Anträge');
reset role;

select * from finish();
rollback;
