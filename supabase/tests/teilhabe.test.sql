-- F3a (ADR 0028): Teilhabe-Fonds – Kostenübernahmen ohne Namen; zusagen, ändern, zurückziehen jedes Vorstandsmitglied
-- (F61); optionaler Rahmen je Jahr als Obergrenze (F62); bezahlt nur Kassenwart mit einer Teilhabe-Ausgabe (F64), auch
-- als Sammelüberweisung; Storno erst nach dem Lösen; keine Teilhabe-Ausgabe in Projekten; Beleg-Art Bestätigung der
-- Kita-Leitung (F63); Summen in der Mittelverwendung; lesen nur der Vorstand – Administrator ohne Amt nur Summen,
-- Mitglied ohne Amt nichts.
begin;
select * from no_plan();

create function pg_temp.als(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
$$;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000000001', 'anna.beispiel@example.org'),
  ('00000000-0000-4000-8000-000000000003', 'carla.kasse@example.org'),
  ('00000000-0000-4000-8000-000000000004', 'david.schreiber@example.org'),
  ('00000000-0000-4000-8000-000000000005', 'emil.regenbogen@example.org'),
  ('00000000-0000-4000-8000-0000000000a1', 'admin@example.org');
insert into public.mitglieder (id, art, vorname, nachname, eingetreten_am) values
  ('10000000-0000-4000-8000-000000000001', 'natuerlich', 'Anna', 'Beispiel', '2024-01-01'),
  ('10000000-0000-4000-8000-000000000003', 'natuerlich', 'Carla', 'Kasse', '2024-01-01'),
  ('10000000-0000-4000-8000-000000000004', 'natuerlich', 'David', 'Schreiber', '2024-01-01'),
  ('10000000-0000-4000-8000-000000000005', 'natuerlich', 'Emil', 'Regenbogen', '2024-01-01');
insert into public.profile (user_id, mitglied_id) values
  ('00000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001'),
  ('00000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000003'),
  ('00000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000004'),
  ('00000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000005');
insert into public.administratoren (user_id) values ('00000000-0000-4000-8000-0000000000a1');
insert into public.aemter (mitglied_id, amt, von) values
  ('10000000-0000-4000-8000-000000000001', 'vorsitz', '2024-01-01'),
  ('10000000-0000-4000-8000-000000000003', 'kassenwart', '2024-01-01'),
  ('10000000-0000-4000-8000-000000000004', 'schriftwart', '2024-01-01');
update public.konten set anfangsbestand = 500000, stichtag = intern.heute() - 40, eingerichtet_am = now();

create temp table k as select (select id from public.konten where art = 'giro') as giro,
  (select id from public.kategorien where schluessel = 'teilhabe') as teilhabe,
  (select id from public.kategorien where name = 'Anschaffungen für die Kita') as kita,
  extract(year from intern.heute())::int as jahr;
grant select on k to authenticated;
create temp table ids (name text primary key, id uuid);
grant all on ids to authenticated;
create function pg_temp.w(n text) returns uuid language sql as $$ select id from ids where name = n $$;
grant execute on function pg_temp.w(text) to authenticated;
create function pg_temp.beleg(n int, art text default 'beleg') returns jsonb language plpgsql as $f$
declare
  pfad text := to_char(intern.heute(), 'YYYY') || '/00000000-0000-4000-8000-' || lpad(n::text, 12, '0') || '.jpg';
begin
  insert into storage.objects (bucket_id, name, metadata) values ('belege', pfad, '{"mimetype": "image/jpeg", "size": 1000}') on conflict do nothing;
  return jsonb_build_array(jsonb_build_object('pfad', pfad, 'sha256', repeat('a', 64), 'art', art));
end $f$;
grant execute on function pg_temp.beleg(int, text) to authenticated;

-- ---------- Rechte und Aufbau ----------
select table_privs_are('public', t, 'anon', array[]::text[], 'anon ohne Rechte auf ' || t) from unnest(array['kostenuebernahmen', 'teilhabe_rahmen']) t;
select table_privs_are('public', t, 'authenticated', array['SELECT'], 'nur lesen: ' || t) from unnest(array['kostenuebernahmen', 'teilhabe_rahmen']) t;
select ok(not has_table_privilege('service_role', 'public.' || t, p), 'service_role ohne ' || p || ' auf ' || t)
  from unnest(array['kostenuebernahmen', 'teilhabe_rahmen']) t, unnest(array['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) p;
select is((select count(*)::int from pg_policies where schemaname = 'public' and tablename in ('kostenuebernahmen', 'teilhabe_rahmen') and cmd <> 'SELECT'),
  0, 'keine Schreib-Policies');
select function_privs_are('public', f, a, 'anon', array[]::text[], 'anon ohne ' || f)
  from (values ('teilhabe_speichern', array['uuid', 'date', 'text', 'text', 'integer', 'bigint', 'text', 'date']),
               ('teilhabe_zurueckziehen', array['uuid', 'text']), ('teilhabe_bezahlt', array['uuid', 'uuid']), ('teilhabe_loesen', array['uuid', 'text']),
               ('teilhabe_rahmen_eintragen', array['integer', 'bigint', 'date', 'text', 'integer', 'integer', 'integer', 'boolean', 'text']),
               ('teilhabe_rahmen_loeschen', array['uuid'])) x(f, a);
select ok(not has_function_privilege('authenticated', f, 'EXECUTE'), 'nicht aufrufbar: ' || f)
  from unnest(array['intern.kostenuebernahme_pruefen()', 'intern.teilhabe_rahmen_pruefen()', 'intern.teilhabe_im_rahmen(integer, uuid, bigint)',
                    'intern.teilhabe_recht()', 'intern.storno_teilhabe_pruefen()', 'intern.projekt_ausgabe_nicht_teilhabe()']) f;
select hasnt_column('public', 'kostenuebernahmen', c, 'kein Feld ' || c) from unnest(array['name', 'vorname', 'kind', 'gruppe', 'familie', 'geburtsdatum']) c;
select is((select (bereich, richtung)::text from public.kategorien where schluessel = 'teilhabe'), '(ideell,ausgabe)', 'Kategorie Teilhabe im ideellen Bereich');

-- ---------- Zusagen ohne Rahmen (F61, F62) ----------
select pg_temp.als('00000000-0000-4000-8000-000000000005');
select throws_ok($$ select public.teilhabe_speichern(null, intern.heute(), 'ausflug', 'Ausflug', 2, 2400, 'ganz') $$,
  '42501', 'Kostenübernahmen pflegt der Vorstand.', 'Mitglied ohne Amt sagt nicht zu');
select is((select count(*)::int from public.kostenuebernahmen), 0, 'Mitglied ohne Amt liest nichts');
select is((select count(*)::int from public.teilhabe_rahmen), 0, 'Mitglied ohne Amt liest keinen Rahmen');
select is((select count(*)::int from public.audit_log where tabelle in ('kostenuebernahmen', 'teilhabe_rahmen')), 0, 'Mitglied ohne Amt liest kein Protokoll dazu');

reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000004');
insert into ids values ('bauernhof', public.teilhabe_speichern(null, intern.heute(), 'ausflug', '  Ausflug zum Bauernhof ', 3, 3600, 'ganz', intern.heute()));
select is((select (stand, anlass, zugesagt_von_mitglied)::text from public.kostenuebernahmen where id = pg_temp.w('bauernhof')),
  ('zugesagt', 'Ausflug zum Bauernhof', '10000000-0000-4000-8000-000000000004')::text, 'Schriftwart sagt zu, ohne Rahmen');
select throws_ok($$ select public.teilhabe_speichern(null, intern.heute(), 'ausflug', repeat('x', 81), 1, 100, 'ganz') $$,
  '23514', null, 'Anlass höchstens 80 Zeichen');
select throws_ok($$ select public.teilhabe_speichern(null, intern.heute(), 'ausflug', 'Ausflug', 0, 100, 'ganz') $$, '23514', null, 'mindestens ein Kind');
select throws_ok($$ select public.teilhabe_speichern(null, intern.heute(), 'urlaub', 'Ausflug', 1, 100, 'ganz') $$, '23514', null, 'nur Arten nach § 2 Abs. 3');
select throws_ok($$ select public.teilhabe_speichern(null, intern.heute(), 'ausflug', 'Ausflug', 1, 100, 'ganz', intern.heute() + 1) $$,
  '23514', 'Die Anfrage der Kita liegt in der Zukunft.', 'Anfrage nicht in der Zukunft');
insert into ids values ('einzeln', public.teilhabe_speichern(null, intern.heute(), 'bildungsangebot', 'Theaterbesuch', 1, 1000, 'teilweise'));
select pass('ein einzelnes Kind ist zulässig (F65)');
select throws_ok($$ insert into public.kostenuebernahmen (datum, art, anlass, kinder, betrag, umfang, zugesagt_von_mitglied)
  values (intern.heute(), 'ausflug', 'x', 1, 100, 'ganz', '10000000-0000-4000-8000-000000000004') $$, '42501', null, 'kein direktes Schreiben');

insert into ids values ('wunsch', public.foerderwunsch_speichern(null, 'Bewegungsbaustelle für die Igelgruppe', '', 'material', 'kita', intern.heute() - 5, 85000));
select public.foerderwunsch_beschluss(pg_temp.w('wunsch'), 'beschlossen', intern.heute() - 1, 'sitzung', 3, 0, 0, false, 80000);

-- ---------- Rahmen (F62) ----------
select throws_ok($$ select public.teilhabe_rahmen_eintragen((select jahr from k), 5000, intern.heute(), 'sitzung', 1, 1, 0, false) $$,
  '23514', 'Kein Beschluss: einfache Mehrheit der gültigen Stimmen, bei Gleichheit der Stichentscheid (§ 7 Abs. 5).', 'Rahmen nur mit Mehrheit');
select throws_ok($$ select public.teilhabe_rahmen_eintragen((select jahr from k), 5000, intern.heute(), 'umlauf', 2) $$,
  '23514', 'Umlaufbeschluss nur mit Zustimmung aller Vorstandsmitglieder (§ 7 Abs. 7).', 'Umlauf mit allen');
select throws_ok($$ select public.teilhabe_rahmen_eintragen((select jahr from k) + 2, 5000, intern.heute(), 'sitzung', 3) $$,
  '23514', 'Den Rahmen beschließt der Vorstand im Jahr selbst oder im Vorjahr.', 'nicht für ein fernes Jahr');
select throws_ok($$ select public.teilhabe_rahmen_eintragen((select jahr from k), 5000, intern.heute() + 1, 'sitzung', 3) $$,
  '23514', 'Der Beschluss liegt in der Zukunft.', 'Beschluss nicht in der Zukunft');
insert into ids values ('rahmen', public.teilhabe_rahmen_eintragen((select jahr from k), 5000, intern.heute(), 'sitzung', 3, 0, 0, false, ' Protokoll, TOP 5 '));
select is((select (betrag, fundstelle, erfasst_von_mitglied)::text from public.teilhabe_rahmen where id = pg_temp.w('rahmen')),
  (5000, 'Protokoll, TOP 5', '10000000-0000-4000-8000-000000000004')::text, 'Rahmen eingetragen');
select throws_ok($$ select public.teilhabe_speichern(null, intern.heute(), 'ausflug', 'Wildpark', 2, 401, 'ganz') $$,
  '23514', format('Der Rahmen %s ist überschritten – mehr nur mit einem Beschluss zur Erhöhung.', (select jahr from k)), 'nicht über den Rahmen');
insert into ids values ('wildpark', public.teilhabe_speichern(null, intern.heute(), 'ausflug', 'Wildpark', 2, 400, 'ganz'));
select pass('bis zum Rest des Rahmens');
select throws_ok($$ select public.teilhabe_speichern(pg_temp.w('wildpark'), intern.heute(), 'ausflug', 'Wildpark', 2, 500, 'ganz') $$,
  '23514', null, 'Ändern prüft den Rahmen');
select public.teilhabe_speichern(pg_temp.w('wildpark'), intern.heute(), 'ausflug', 'Ausflug in den Wildpark', 2, 300, 'ganz');
select is((select anlass from public.kostenuebernahmen where id = pg_temp.w('wildpark')), 'Ausflug in den Wildpark', 'Zusage geändert');
insert into ids values ('erhoehung', public.teilhabe_rahmen_eintragen((select jahr from k), 2000, intern.heute(), 'umlauf', 3));
insert into ids values ('trommel', public.teilhabe_speichern(null, intern.heute(), 'projekt', 'Trommel-Projekt', 4, 2000, 'ganz'));
select pass('nach der Erhöhung mehr möglich');
select throws_ok($$ select public.teilhabe_rahmen_loeschen(pg_temp.w('erhoehung')) $$,
  '23514', 'Ohne diesen Beschluss wären die Zusagen höher als der Rahmen.', 'Erhöhung nicht löschen, wenn Zusagen darauf bauen');
select throws_ok($$ update public.teilhabe_rahmen set betrag = 1 $$, '42501', null, 'Rahmen nicht ändern');

-- ---------- Zurückziehen ----------
select throws_ok($$ select public.teilhabe_zurueckziehen(pg_temp.w('einzeln'), '  ') $$, '23514', null, 'nur mit Grund');
select public.teilhabe_zurueckziehen(pg_temp.w('einzeln'), 'Angebot ist ausgefallen');
select is((select (stand, zurueckgezogen_von_mitglied)::text from public.kostenuebernahmen where id = pg_temp.w('einzeln')),
  ('zurueckgezogen', '10000000-0000-4000-8000-000000000004')::text, 'zurückgezogen');
select throws_ok($$ select public.teilhabe_speichern(pg_temp.w('einzeln'), intern.heute(), 'ausflug', 'x', 1, 100, 'ganz') $$,
  '23514', 'Eine zurückgezogene Kostenübernahme wird nicht mehr geändert.', 'zurückgezogen ist endgültig');

-- ---------- Bezahlt nur Kassenwart, nur Teilhabe-Ausgabe (F64) ----------
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000003');
insert into ids values ('sammel', public.buchen(intern.heute(), (select giro from k), -3900, (select teilhabe from k), 'Kita Sternschnuppe', 'Teilhabe',
  pg_temp.beleg(1, 'bestaetigung_kita')));
insert into ids values ('kita', public.buchen(intern.heute(), (select giro from k), -3600, (select kita from k), 'Spielzeugkiste', 'Matten', pg_temp.beleg(2)));
select is((select art from public.belege where buchung_id = pg_temp.w('sammel')), 'bestaetigung_kita', 'Beleg-Art Bestätigung der Kita-Leitung');

reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000001');
select throws_ok($$ select public.teilhabe_bezahlt(pg_temp.w('bauernhof'), pg_temp.w('sammel')) $$, '42501', 'Das macht der Kassenwart.', 'Vorsitz trägt nicht bezahlt ein');
select throws_ok($$ select public.teilhabe_loesen(pg_temp.w('bauernhof'), 'falsch') $$, '42501', 'Das macht der Kassenwart.', 'Vorsitz löst keine Zahlung');

reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select throws_ok($$ select public.teilhabe_bezahlt(pg_temp.w('bauernhof'), pg_temp.w('kita')) $$,
  '23514', 'Nur eine Ausgabe der Kategorie „Teilhabe (§ 2 Abs. 3)“ – gezahlt wird an die Kita oder den Veranstalter.', 'nur Teilhabe-Ausgaben');
select public.teilhabe_bezahlt(pg_temp.w('bauernhof'), pg_temp.w('sammel'));
select public.teilhabe_bezahlt(pg_temp.w('wildpark'), pg_temp.w('sammel'));
select is((select count(*)::int from public.kostenuebernahmen where buchung_id = pg_temp.w('sammel') and stand = 'bezahlt'), 2, 'Sammelüberweisung deckt zwei');
select throws_ok($$ select public.teilhabe_bezahlt(pg_temp.w('trommel'), pg_temp.w('sammel')) $$,
  '23514', 'Höchstens der noch keiner Kostenübernahme zugeordnete Teil der Ausgabe.', 'nicht mehr als die Ausgabe');
select throws_ok($$ select public.teilhabe_bezahlt(pg_temp.w('einzeln'), pg_temp.w('sammel')) $$,
  '23514', 'Als bezahlt eintragen lässt sich nur eine Zusage.', 'zurückgezogen nicht bezahlen');
select throws_ok($$ select public.teilhabe_speichern(pg_temp.w('bauernhof'), intern.heute(), 'ausflug', 'Bauernhof', 3, 3600, 'ganz') $$,
  '23514', 'Die Angaben lassen sich nur ändern, solange nichts bezahlt ist.', 'bezahlt: Angaben fest');
select throws_ok($$ select public.teilhabe_zurueckziehen(pg_temp.w('bauernhof'), 'x') $$,
  '23514', 'Zurückziehen lässt sich nur eine Zusage ohne Zahlung.', 'bezahlt nicht zurückziehen');
select throws_ok($$ select public.buchung_stornieren(pg_temp.w('sammel'), 'falsch') $$,
  '23514', 'Diese Ausgabe bezahlt eine Kostenübernahme (Teilhabe) – erst die Zahlung lösen.', 'Storno erst nach dem Lösen');
select throws_ok($$ select public.projekt_zuordnen(pg_temp.w('wunsch'), pg_temp.w('sammel'), 100) $$,
  '23514', 'Ausgaben der Teilhabe (§ 2 Abs. 3) gehören zu keinem Projekt.', 'Teilhabe-Ausgabe nicht ins Projekt');
select throws_ok($$ select public.teilhabe_loesen(pg_temp.w('wildpark'), '') $$, '23514', null, 'lösen nur mit Grund');
select public.teilhabe_loesen(pg_temp.w('wildpark'), 'falsche Ausgabe');
select is((select (stand, buchung_id is null, loesung_grund)::text from public.kostenuebernahmen where id = pg_temp.w('wildpark')),
  ('zugesagt', true, 'falsche Ausgabe')::text, 'Zahlung gelöst');
select public.teilhabe_bezahlt(pg_temp.w('wildpark'), pg_temp.w('sammel'));

-- ---------- Mittelverwendung: Summen ----------
select is(public.mittelverwendung((select jahr from k)) -> 'teilhabe', '{"anzahl": 2, "betrag": 3900, "kinder": 5}'::jsonb, 'Teilhabe: Summe, Anzahl, Kinder');
select is((public.mittelverwendung((select jahr from k)) ->> 'ideell_teilhabe')::bigint, 3900::bigint, 'Teilhabe im ideellen Bereich');

-- ---------- Administrator ohne Amt: nur Summen ----------
reset role;
select pg_temp.als('00000000-0000-4000-8000-0000000000a1');
select is((select count(*)::int from public.kostenuebernahmen), 0, 'Administrator liest keine Kostenübernahmen');
select is((select count(*)::int from public.teilhabe_rahmen), 0, 'Administrator liest keinen Rahmen');
select is((select count(*)::int from public.audit_log where tabelle in ('kostenuebernahmen', 'teilhabe_rahmen')), 0, 'Administrator liest kein Protokoll dazu');
select is((public.mittelverwendung((select jahr from k)) -> 'teilhabe' ->> 'betrag')::bigint, 3900::bigint, 'Administrator sieht die Summe');
select throws_ok($$ select public.teilhabe_speichern(null, intern.heute(), 'ausflug', 'x', 1, 100, 'ganz') $$, '42501', null, 'Administrator sagt nicht zu');

reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000005');
select throws_ok($$ select intern.teilhabe_summen((select jahr from k)) $$, '42501', null, 'Mitglied ohne Amt: keine Summen');

reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000001');
select ok((select count(*) from public.audit_log where tabelle = 'kostenuebernahmen') > 0, 'Vorstand liest das Änderungsprotokoll');
select ok((select count(*) from public.kostenuebernahmen) = 4, 'Vorstand liest alle Kostenübernahmen');

-- ---------- Rahmen löschen: ohne Rahmen gibt es keine Grenze ----------
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select public.teilhabe_loesen(pg_temp.w('bauernhof'), 'Test');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000001');
select public.teilhabe_zurueckziehen(pg_temp.w('trommel'), 'doch nicht');
select public.teilhabe_rahmen_loeschen(pg_temp.w('erhoehung'));
select public.teilhabe_rahmen_loeschen(pg_temp.w('rahmen'));
select is((select count(*)::int from public.teilhabe_rahmen), 0, 'letzter Rahmen gelöscht – Rahmen ist optional');
insert into ids values ('gross', public.teilhabe_speichern(null, intern.heute(), 'ausflug', 'Ausflug', 10, 99000, 'ganz'));
select pass('ohne Rahmen keine Obergrenze');

-- ---------- Sperre abgeschlossener Jahre ----------
reset role;
create or replace function intern.jahr_gesperrt(j int) returns boolean language sql stable as $$ select true $$;
select pg_temp.als('00000000-0000-4000-8000-000000000001');
select throws_ok($$ select public.teilhabe_zurueckziehen(pg_temp.w('gross'), 'Jahr zu') $$, '23514', null, 'im abgeschlossenen Jahr nicht zurückziehen');
select throws_ok($$ select public.teilhabe_speichern(null, intern.heute(), 'ausflug', 'x', 1, 100, 'ganz') $$, '23514', null, 'im abgeschlossenen Jahr nicht zusagen');

reset role;
set local role anon;
select throws_ok('select * from public.' || t, '42501', null, 'anon liest nicht: ' || t) from unnest(array['kostenuebernahmen', 'teilhabe_rahmen']) t;

reset role;
select * from finish();
rollback;
