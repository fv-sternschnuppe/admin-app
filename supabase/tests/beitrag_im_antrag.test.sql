-- B2c (ADR 0014): Beitrag im Aufnahmeantrag – Pflicht und Mindestbeitrag am Antrag, Übernahme in beitraege nur mit
-- der Aushändigung (auch durch den Schriftwart), nie beim Anlegen eines Mitglieds; Online-Antrag mit Beitrag;
-- Mindestbeitrag für anon lesbar (nur Betrag und Gültigkeit).
begin;
select * from no_plan();

create function pg_temp.als(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
$$;
create function pg_temp.antrag(email text, beitrag jsonb) returns jsonb language sql as $$
  select jsonb_build_object('art', 'natuerlich', 'vorname', 'Sonja', 'nachname', 'Sonnenschein', 'strasse', 'Sonnenallee 1',
    'plz', '27793', 'ort', 'Wildeshausen', 'email', email, 'volljaehrig', true, 'satzung', true, 'datenschutz', true, 'beitrag', beitrag,
    'kontoinhaber', 'Sonja Sonnenschein', 'iban', 'DE12 5001 0517 0648 4898 90', 'mandat', true, 'mandat_fassung', 1)
$$;
grant execute on function pg_temp.antrag(text, jsonb) to service_role;
create function pg_temp.h(n int) returns text language sql as $$ select lpad(to_hex(n), 64, '0') $$;
grant execute on function pg_temp.h(int) to service_role;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000000001', 'anna.beispiel@example.org'),
  ('00000000-0000-4000-8000-000000000003', 'carla.kasse@example.org'),
  ('00000000-0000-4000-8000-000000000004', 'david.schreiber@example.org'),
  ('00000000-0000-4000-8000-000000000005', 'emil.regenbogen@example.org'),
  ('00000000-0000-4000-8000-000000000006', 'ohne.mitglied@example.org');
insert into public.mitglieder (id, art, vorname, nachname, eingetreten_am) values
  ('10000000-0000-4000-8000-000000000001', 'natuerlich', 'Anna', 'Beispiel', '2026-01-10'),
  ('10000000-0000-4000-8000-000000000003', 'natuerlich', 'Carla', 'Kasse', '2026-01-10'),
  ('10000000-0000-4000-8000-000000000004', 'natuerlich', 'David', 'Schreiber', '2026-01-10'),
  ('10000000-0000-4000-8000-000000000005', 'natuerlich', 'Emil', 'Regenbogen', '2026-01-10');
insert into public.profile (user_id, mitglied_id) values
  ('00000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001'),
  ('00000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000003'),
  ('00000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000004'),
  ('00000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000005');
insert into public.aemter (mitglied_id, amt, von) values
  ('10000000-0000-4000-8000-000000000001', 'vorsitz', '2026-01-10'),
  ('10000000-0000-4000-8000-000000000003', 'kassenwart', '2026-01-10'),
  ('10000000-0000-4000-8000-000000000004', 'schriftwart', '2026-01-10');
-- Mindestbeitrag: 12,00 € ab 01.01.2026, 15,00 € ab 01.11.2026
insert into public.mindestbeitraege (betrag, gueltig_ab, beschluss_am, ja_stimmen, anwesende) values
  (1200, '2026-01-01', '2025-11-01', 3, 3), (1500, '2026-11-01', '2026-10-01', 20, 24);

-- ---------- Rechte ----------
select ok(has_column_privilege('authenticated', 'public.mitglieder', 'antrag_beitrag', 'INSERT')
  and has_column_privilege('authenticated', 'public.mitglieder', 'antrag_beitrag', 'UPDATE'), 'Beitrag laut Antrag: Rechte wie der Antrag');
select ok(not has_column_privilege('anon', 'public.mitglieder', 'antrag_beitrag', 'UPDATE'), 'anon ändert keinen Antrag');
select ok(not has_function_privilege('authenticated', 'intern.antrag_beitrag_uebernehmen()', 'execute')
  and not has_function_privilege('anon', 'intern.antrag_beitrag_uebernehmen()', 'execute'), 'Übernahme nicht aufrufbar');
select ok(has_column_privilege('anon', 'public.mindestbeitraege', 'betrag', 'SELECT')
  and has_column_privilege('anon', 'public.mindestbeitraege', 'gueltig_ab', 'SELECT'), 'anon liest Betrag und Gültigkeit');
select ok(not has_column_privilege('anon', 'public.mindestbeitraege', 'ja_stimmen', 'SELECT')
  and not has_column_privilege('anon', 'public.mindestbeitraege', 'beschluss_am', 'SELECT'), 'anon liest keine Stimmen und kein Beschlussdatum');
set local role anon;
select is((select betrag from public.mindestbeitraege where gueltig_ab <= '2026-12-01' order by gueltig_ab desc limit 1), 1500, 'anon: aktueller Mindestbeitrag');
select throws_ok($$ select ja_stimmen from public.mindestbeitraege $$, '42501', null, 'anon: Stimmen nicht lesbar');
select throws_ok($$ insert into public.mindestbeitraege (betrag, gueltig_ab, beschluss_am, ja_stimmen, anwesende) values (100, '2030-01-01', '2029-01-01', 1, 1) $$, '42501', null, 'anon setzt keinen Mindestbeitrag');
reset role;

-- ---------- Antrag erfassen (Schriftwart) ----------
select pg_temp.als('00000000-0000-4000-8000-000000000004');
select throws_ok($$ insert into public.mitglieder (art, vorname, nachname, status, antrag_am) values ('natuerlich', 'Ohne', 'Beitrag', 'beantragt', '2026-11-20') $$,
  '23514', 'Bitte den Beitrag laut Antrag angeben (§ 5 Abs. 1).', 'Beitrag ist Pflicht');
select throws_ok($$ insert into public.mitglieder (art, vorname, nachname, status, antrag_am, antrag_beitrag) values ('natuerlich', 'Zu', 'Wenig', 'beantragt', '2026-11-20', 1200) $$,
  '23514', null, 'unter dem Mindestbeitrag am Antragstag (15,00 €)');
select lives_ok($$ insert into public.mitglieder (id, art, vorname, nachname, status, antrag_am, antrag_beitrag) values
  ('20000000-0000-4000-8000-000000000001', 'natuerlich', 'Sonja', 'Sonnenschein', 'beantragt', '2026-10-15', 1200) $$, 'Antrag vom Oktober: damals 12,00 €');
select throws_ok($$ update public.mitglieder set antrag_am = '2026-11-20' where id = '20000000-0000-4000-8000-000000000001' $$,
  '23514', null, 'Antragstag verschoben: Mindestbeitrag neu geprüft');
select throws_ok($$ update public.mitglieder set antrag_beitrag = 1000 where id = '20000000-0000-4000-8000-000000000001' $$, '23514', null, 'Änderung unter dem Mindestbeitrag');
select throws_ok($$ update public.mitglieder set antrag_beitrag = null where id = '20000000-0000-4000-8000-000000000001' $$, '23514', null, 'nicht leeren');
select lives_ok($$ update public.mitglieder set antrag_beitrag = 1300 where id = '20000000-0000-4000-8000-000000000001' $$, 'Änderung vor der Aufnahme');
-- Mitglied direkt „aktiv“ (F15): kein Beitrag laut Antrag, keine Übernahme
select throws_ok($$ insert into public.mitglieder (art, vorname, nachname, eingetreten_am, antrag_beitrag) values ('natuerlich', 'Familie', 'Sonnenschein', '2026-11-22', 2400) $$,
  '23514', 'Einen Beitrag laut Antrag gibt es nur bei einem Antrag.', 'nicht beim Anlegen als „aktiv“');
select lives_ok($$ insert into public.mitglieder (id, art, vorname, nachname, eingetreten_am) values ('20000000-0000-4000-8000-000000000009', 'natuerlich', 'Familie', 'Sonnenschein', '2026-11-22') $$, 'aktiv ohne Beitrag laut Antrag');
select is((select count(*)::int from public.beitraege where mitglied_id = '20000000-0000-4000-8000-000000000009'), 0, 'kein Beitrag beim Anlegen als „aktiv“');

-- ---------- Annahme und Aushändigung (Schriftwart) → Übernahme ----------
select lives_ok($$ update public.mitglieder set status = 'aufgenommen', beschluss_am = '2026-11-20', beschluss_form = 'sitzung' where id = '20000000-0000-4000-8000-000000000001' $$, 'Annahme');
select is((select count(*)::int from public.beitraege where mitglied_id = '20000000-0000-4000-8000-000000000001'), 0, 'mit der Annahme noch kein Beitrag');
select lives_ok($$ update public.mitglieder set status = 'aktiv', ausgehaendigt_am = intern.heute(), eingetreten_am = intern.heute(), aushaendigung_art = 'persoenlich'
  where id = '20000000-0000-4000-8000-000000000001' $$, 'Aushändigung durch den Schriftwart');
select is((select row(betrag, einzugsmonat, erklaert_am)::text from public.beitraege where mitglied_id = '20000000-0000-4000-8000-000000000001'),
  row(1300, extract(month from intern.heute())::smallint, '2026-10-15'::date)::text, 'übernommen: Betrag laut Antrag (auch unter dem heutigen Mindestbeitrag), Beitrittsmonat, Antragstag');
select throws_ok($$ update public.mitglieder set antrag_beitrag = 5000 where id = '20000000-0000-4000-8000-000000000001' $$, '23514', null, 'nach der Aufnahme nicht mehr am Antrag ändern');
select throws_ok($$ insert into public.beitraege (mitglied_id, betrag, einzugsmonat) values ('20000000-0000-4000-8000-000000000009', 2400, 11) $$, '42501', null, 'Schriftwart legt Beiträge weiter nicht selbst an');
reset role;
select is((select row(aktion, geaendert_von)::text from public.audit_log where tabelle = 'beitraege' and datensatz_id = '20000000-0000-4000-8000-000000000001'),
  row('angelegt', '00000000-0000-4000-8000-000000000004'::uuid)::text, 'Protokoll: angelegt mit der aushändigenden Person');

-- vorhandener Beitrag bleibt; Antrag ohne Beitrag (Altfall) → keine Übernahme
insert into public.mitglieder (id, art, vorname, nachname, status, antrag_am, antrag_beitrag) values
  ('20000000-0000-4000-8000-000000000002', 'natuerlich', 'Emil', 'Zwei', 'beantragt', '2026-11-20', 2400);
update public.mitglieder set status = 'aufgenommen', beschluss_am = '2026-11-25', beschluss_form = 'sitzung' where id = '20000000-0000-4000-8000-000000000002';
insert into public.mitglieder (id, art, vorname, nachname, status, antrag_am, beschluss_am, beschluss_form) values
  ('20000000-0000-4000-8000-000000000003', 'natuerlich', 'Alt', 'Fall', 'aufgenommen', '2026-11-20', '2026-11-25', 'sitzung');
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select lives_ok($$ insert into public.beitraege (mitglied_id, betrag, einzugsmonat) values ('20000000-0000-4000-8000-000000000002', 5000, 3) $$, 'Kassenwart legt vorab einen Beitrag an');
select lives_ok($$ update public.mitglieder set status = 'aktiv', ausgehaendigt_am = intern.heute(), eingetreten_am = intern.heute(), aushaendigung_art = 'persoenlich'
  where id in ('20000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000003') $$, 'Aushändigung');
select is((select betrag from public.beitraege where mitglied_id = '20000000-0000-4000-8000-000000000002'), 5000, 'vorhandener Beitrag bleibt');
select is((select count(*)::int from public.beitraege where mitglied_id = '20000000-0000-4000-8000-000000000003'), 0, 'Altfall ohne Beitrag laut Antrag: keine Übernahme');
reset role;

-- ---------- Ablehnung: Mitglied ohne Amt, Konto ohne Mitglied, anon; Lesen des Mindestbeitrags ----------
create function pg_temp.zeilen(befehl text) returns int language plpgsql as $$
declare n int;
begin
  execute 'with x as (' || befehl || ' returning 1) select count(*)::int from x' into n;
  return n;
end $$;
grant execute on function pg_temp.zeilen(text) to authenticated, anon;
select pg_temp.als('00000000-0000-4000-8000-000000000005');
select is(pg_temp.zeilen($q$ update public.mitglieder set antrag_beitrag = 9900 where status = 'beantragt' $q$), 0, 'Mitglied ohne Amt ändert keinen Beitrag laut Antrag');
select throws_ok($$ insert into public.mitglieder (art, nachname, status, antrag_am, antrag_beitrag) values ('natuerlich', 'X', 'beantragt', intern.heute(), 2400) $$, '42501', null, 'Mitglied ohne Amt erfasst keinen Antrag mit Beitrag');
select is((select count(*)::int from public.mindestbeitraege), 2, 'Mitglied ohne Amt liest den Mindestbeitrag');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000006');
select is(pg_temp.zeilen($q$ update public.mitglieder set antrag_beitrag = 9900 where status = 'beantragt' $q$), 0, 'Konto ohne Mitglied ändert keinen Beitrag laut Antrag');
select is((select count(*)::int from public.mindestbeitraege), 2, 'Konto ohne Mitglied liest den Mindestbeitrag');
reset role;
set local role anon;
select throws_ok($$ update public.mitglieder set antrag_beitrag = 9900 $$, '42501', null, 'anon ändert keinen Beitrag laut Antrag');
reset role;
-- Vorsitz erfasst einen Antrag mit Beitrag
select pg_temp.als('00000000-0000-4000-8000-000000000001');
select lives_ok($$ insert into public.mitglieder (art, vorname, nachname, status, antrag_am, antrag_beitrag) values ('natuerlich', 'Rita', 'Regenschirm', 'beantragt', intern.heute(), 1500) $$, 'Vorsitz erfasst Antrag mit Beitrag');
reset role;

-- ---------- Online-Antrag (service_role) ----------
set local role service_role;
select is(public.beitritt_anlegen(pg_temp.h(1), pg_temp.antrag('wenig@example.org', '1200')), 'beitrag-zu-niedrig', 'unter dem Mindestbeitrag: eigene Antwort');
select is(public.beitritt_anlegen(pg_temp.h(2), pg_temp.antrag('online@example.org', '2400')), 'eingegangen', 'mit Beitrag angenommen');
select throws_ok($$ select public.beitritt_anlegen(pg_temp.h(3), pg_temp.antrag('komma@example.org', '2400.5')) $$, '23514', null, 'nur ganze Cent');
select throws_ok($$ select public.beitritt_anlegen(pg_temp.h(4), pg_temp.antrag('text@example.org', '"2400"')) $$, '23514', null, 'kein Text');
select throws_ok($$ select public.beitritt_anlegen(pg_temp.h(7), pg_temp.antrag('abc@example.org', '"abc"')) $$, '23514', null, 'Text ohne Zahl: Prüfung, kein Umwandlungsfehler');
select throws_ok($$ select public.beitritt_anlegen(pg_temp.h(5), pg_temp.antrag('viel@example.org', '1000001')) $$, '23514', null, 'höchstens 10 000 €');
select throws_ok($$ select public.beitritt_anlegen(pg_temp.h(6), pg_temp.antrag('ohne@example.org', null) - 'beitrag') $$, '23514', null, 'ohne Beitrag abgelehnt');
reset role;
select is((select count(*)::int from intern.beitritt_versuche where absender = pg_temp.h(1)), 1, 'zu niedriger Beitrag bleibt gezählt');
select is((select count(*)::int from public.mitglieder where email = 'wenig@example.org'), 0, 'zu niedrig: nichts angelegt');
select is((select antrag_beitrag from public.mitglieder where email = 'online@example.org'), 2400, 'Beitrag laut Antrag gespeichert');

select * from finish();
rollback;
