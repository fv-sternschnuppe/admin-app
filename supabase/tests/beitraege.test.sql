-- B2a (ADR 0013): Beiträge – Regeln wie js/regeln/beitrag.js (gleiche Fälle), Mindestbeitrag mit Zweidrittelmehrheit,
-- Beitrag, Ermäßigung/Erlass (nie für sich selbst, nach Sollstellung gesperrt), Sollstellung genau zum Sollbetrag,
-- Storno; Rechte je Rolle.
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

-- ---------- Regeln: dieselben Fälle wie tests/unit/beitrag.test.js ----------
-- Beitragsjahr ab Beitrittsmonat
select is(intern.beitragsjahr_beginn('2027-03-20', '2027-03-20'), '2027-03-01'::date, 'März 2027: erstes Beitragsjahr beginnt 01.03.');
select is(intern.beitragsjahr_beginn('2027-03-20', '2028-02-29'), '2027-03-01'::date, 'bis Ende Februar 2028');
select is(intern.beitragsjahr_beginn('2027-03-20', '2028-03-01'), '2028-03-01'::date, 'zweites ab 01.03.2028');
select is(intern.beitragsjahr_beginn('2027-01-15', '2027-12-31'), '2027-01-01'::date, 'Januar → Kalenderjahr');
select is(intern.beitragsjahr_beginn('2026-12-01', '2027-11-30'), '2026-12-01'::date, 'Dezember über den Jahreswechsel');
select is(intern.beitragsjahr_beginn('2026-12-01', '2030-12-01'), '2030-12-01'::date, 'fünftes Beitragsjahr');
select is(intern.beitragsjahr_beginn('2027-03-20', '2027-02-28'), null, 'vor dem Beitrittsmonat kein Beitragsjahr');
-- Einzug (Stundung, F23)
select is(intern.einzug_am('2027-03-01', 3), '2027-03-01'::date, 'Einzug im Beitrittsmonat = Fälligkeit');
select is(intern.einzug_am('2027-03-01', 9), '2027-09-01'::date, 'verschoben auf September');
select is(intern.einzug_am('2027-03-01', 1), '2028-01-01'::date, 'verschoben auf Januar');
select is(intern.einzug_am('2027-03-01', 2), '2028-02-01'::date, 'verschoben auf Februar');
select is(intern.einzug_am('2027-03-01', 13), null, 'ungültiger Monat');
-- Sollbetrag (F24)
select is(intern.sollbetrag(2400, 1200, null, null), 2400, 'gewählter Beitrag');
select is(intern.sollbetrag(1000, 1200, null, null), 1200, 'nie unter dem Mindestbeitrag');
select is(intern.sollbetrag(2400, 1200, 'erlass', 0), 0, 'Erlass');
select is(intern.sollbetrag(2400, 1200, 'ermaessigung', 600), 600, 'Ermäßigung auch unter dem Mindestbeitrag');
select is(intern.sollbetrag(1200, 1200, 'ermaessigung', 3000), 1200, 'Ermäßigung über dem Sollbetrag ändert nichts');
-- Mindestbeitrag ohne Beschluss
select is(intern.mindestbeitrag_am('2027-03-01'), 1200, 'ohne Beschluss 12,00 € laut Satzung');
select is(intern.einzug_am('2027-03-01', 0), null, 'Monat 0 ungültig');
-- Vorstandsbeschluss (§ 7 Abs. 5, wie js/regeln/vorstand.js)
select ok(intern.vorstand_beschlossen(3, 1, false), '3:1 beschlossen');
select ok(intern.vorstand_beschlossen(1, 0, false), '1:0 beschlossen');
select ok(not intern.vorstand_beschlossen(1, 2, false), '1:2 abgelehnt');
select ok(not intern.vorstand_beschlossen(2, 2, false), '2:2 ohne Stichentscheid abgelehnt');
select ok(intern.vorstand_beschlossen(2, 2, true), '2:2 mit Ja des Vorsitzes beschlossen');
select ok(not intern.vorstand_beschlossen(0, 0, true), 'ohne gültige Stimme kein Beschluss');
select ok(not intern.vorstand_beschlossen(-1, 0, false), 'ungültige Stimmen');

-- ---------- Beispieldaten ----------
insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000000001', 'anna.beispiel@example.org'),
  ('00000000-0000-4000-8000-000000000002', 'ben.muster@example.org'),
  ('00000000-0000-4000-8000-000000000003', 'carla.kasse@example.org'),
  ('00000000-0000-4000-8000-000000000004', 'david.schreiber@example.org'),
  ('00000000-0000-4000-8000-000000000005', 'emil.regenbogen@example.org'),
  ('00000000-0000-4000-8000-000000000006', 'ohne.mitglied@example.org'),
  ('00000000-0000-4000-8000-0000000000a1', 'admin@example.org');
insert into public.mitglieder (id, art, vorname, nachname, organisation, eingetreten_am) values
  ('10000000-0000-4000-8000-000000000001', 'natuerlich', 'Anna', 'Beispiel', null, '2026-11-22'),
  ('10000000-0000-4000-8000-000000000002', 'natuerlich', 'Ben', 'Muster', null, '2026-11-22'),
  ('10000000-0000-4000-8000-000000000003', 'natuerlich', 'Carla', 'Kasse', null, '2026-11-22'),
  ('10000000-0000-4000-8000-000000000004', 'natuerlich', 'David', 'Schreiber', null, '2026-11-22'),
  ('10000000-0000-4000-8000-000000000005', 'natuerlich', 'Emil', 'Regenbogen', null, '2026-11-22'),
  ('10000000-0000-4000-8000-000000000007', 'natuerlich', 'Familie', 'Sonnenschein', null, '2026-11-22'),
  ('10000000-0000-4000-8000-000000000009', 'juristisch', null, null, 'Bäckerei Krümel GmbH', '2026-11-22');
insert into public.mitglieder (id, art, vorname, nachname, status, antrag_am) values
  ('10000000-0000-4000-8000-000000000008', 'natuerlich', 'Sonja', 'Sonnenschein', 'beantragt', '2026-11-28');
insert into public.profile (user_id, mitglied_id) values
  ('00000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001'),
  ('00000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000002'),
  ('00000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000003'),
  ('00000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000004'),
  ('00000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000005');
insert into public.administratoren (user_id) values ('00000000-0000-4000-8000-0000000000a1');
insert into public.aemter (mitglied_id, amt, von) values
  ('10000000-0000-4000-8000-000000000001', 'vorsitz', '2026-11-22'),
  ('10000000-0000-4000-8000-000000000002', 'stv_vorsitz', '2026-11-22'),
  ('10000000-0000-4000-8000-000000000003', 'kassenwart', '2026-11-22'),
  ('10000000-0000-4000-8000-000000000004', 'schriftwart', '2026-11-22');

-- bisher geltender Mindestbeitrag (12,00 €), vor den ersten Sollstellungen beschlossen
insert into public.mindestbeitraege (betrag, gueltig_ab, beschluss_am, ja_stimmen, anwesende) values (1200, '2026-11-01', '2026-10-01', 3, 3);

-- ---------- Rechte ohne Amt ----------
-- anon: nur Spalten betrag, gueltig_ab des Mindestbeitrags (ADR 0014), keine Tabellenrechte
select table_privs_are('public', t, 'anon', array[]::text[], 'anon ohne Rechte auf ' || t)
  from unnest(array['mindestbeitraege', 'beitraege', 'nachlaesse', 'sollstellungen']) t;
select ok(not has_function_privilege('anon', 'intern.sollbetrag(int, int, text, int)', 'execute'), 'anon ohne Regeln');
select pg_temp.als('00000000-0000-4000-8000-000000000005');
select throws_ok($$ insert into public.beitraege (mitglied_id, betrag, einzugsmonat) values ('10000000-0000-4000-8000-000000000005', 2400, 11) $$, '42501', null, 'Mitglied ohne Amt legt keinen Beitrag an');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000006');
select throws_ok($$ insert into public.mindestbeitraege (betrag, gueltig_ab, beschluss_am, ja_stimmen, anwesende) values (1500, '2027-01-01', '2026-11-30', 3, 3) $$, '42501', null, 'Konto ohne Mitglied setzt keinen Mindestbeitrag');
reset role;

-- ---------- Mindestbeitrag (§ 5 Abs. 2) ----------
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select throws_ok($$ insert into public.mindestbeitraege (betrag, gueltig_ab, beschluss_am, ja_stimmen, anwesende) values (1500, '2028-01-01', '2026-11-30', 20, 24) $$, '42501', null, 'Kassenwart trägt keinen Mindestbeitrag ein');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000001');
select throws_ok($$ insert into public.mindestbeitraege (betrag, gueltig_ab, beschluss_am, ja_stimmen, anwesende) values (1500, '2028-01-01', '2026-11-30', 15, 24) $$, '23514', null, 'ohne Zweidrittelmehrheit der anwesenden Personen abgelehnt');
select throws_ok($$ insert into public.mindestbeitraege (betrag, gueltig_ab, beschluss_am, ja_stimmen, anwesende) values (1500, '2026-11-01', '2026-11-30', 20, 24) $$, '23514', null, 'nicht vor dem Beschluss gültig');
select lives_ok($$ insert into public.mindestbeitraege (betrag, gueltig_ab, beschluss_am, ja_stimmen, anwesende) values (1500, '2028-01-01', '2026-11-30', 16, 24) $$, 'Vorsitz trägt Beschluss mit genau zwei Dritteln ein');
select is(intern.mindestbeitrag_am('2027-12-31'), 1200, 'vor Gültigkeit weiter 12,00 €');
select is(intern.mindestbeitrag_am('2028-01-01'), 1500, 'ab Gültigkeit 15,00 €');
select is(pg_temp.zeilen($q$ delete from public.mindestbeitraege $q$), 0, 'Vorsitz löscht keinen Mindestbeitrag');
reset role;

-- ---------- Beitrag (§ 5 Abs. 1) ----------
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select throws_ok($$ insert into public.beitraege (mitglied_id, betrag, einzugsmonat) values ('10000000-0000-4000-8000-000000000005', 1100, 11) $$, '23514', null, 'unter dem Mindestbeitrag abgelehnt');
select throws_ok($$ insert into public.beitraege (mitglied_id, betrag, einzugsmonat) values ('10000000-0000-4000-8000-000000000005', 2400, 13) $$, '23514', null, 'Einzugsmonat 1–12');
select lives_ok($$ insert into public.beitraege (mitglied_id, betrag, einzugsmonat) values ('10000000-0000-4000-8000-000000000007', 2400, 11) $$, 'Kassenwart legt Beitrag an');
select lives_ok($$ insert into public.beitraege (mitglied_id, betrag, einzugsmonat) values ('10000000-0000-4000-8000-000000000009', 12000, 3) $$, 'Einzug verschoben auf März');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000004');
select is((select count(*)::int from public.beitraege), 2, 'Schriftwart liest Beiträge');
select is(pg_temp.zeilen($q$ update public.beitraege set betrag = 1200 $q$), 0, 'Schriftwart ändert keine Beiträge');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000005');
select is((select count(*)::int from public.beitraege), 0, 'Mitglied ohne Amt sieht keine Beiträge (bis D4)');
select is((select count(*)::int from public.mindestbeitraege), 2, 'Mitglied ohne Amt sieht die Mindestbeiträge (ADR 0014)');
select throws_ok($$ insert into public.mindestbeitraege (betrag, gueltig_ab, beschluss_am, ja_stimmen, anwesende) values (1500, '2028-01-01', '2026-11-30', 20, 24) $$, '42501', null, 'Mitglied ohne Amt setzt keinen Mindestbeitrag');
reset role;
-- den eigenen Beitrag trägt ein anderes Vorstandsmitglied ein
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select throws_ok($$ insert into public.beitraege (mitglied_id, betrag, einzugsmonat) values ('10000000-0000-4000-8000-000000000003', 2400, 5) $$, '42501', null, 'Kassenwart legt den eigenen Beitrag nicht an');
reset role;
-- Stellvertretung und Administrator pflegen Beiträge; anlegen nicht per upsert (mitglied_id nicht änderbar)
select pg_temp.als('00000000-0000-4000-8000-000000000002');
select lives_ok($$ insert into public.beitraege (mitglied_id, betrag, einzugsmonat) values ('10000000-0000-4000-8000-000000000003', 1800, 11) $$, 'Stellv. legt Beitrag der Kassenwartin an');
select throws_ok($$ insert into public.beitraege (mitglied_id, betrag, einzugsmonat) values ('10000000-0000-4000-8000-000000000003', 1800, 11)
  on conflict (mitglied_id) do update set mitglied_id = excluded.mitglied_id, betrag = excluded.betrag $$, '42501', null, 'mitglied_id nicht änderbar (kein upsert)');
select is(pg_temp.zeilen($q$ update public.beitraege set betrag = 2000 where mitglied_id = '10000000-0000-4000-8000-000000000003' $q$), 1, 'Stellv. ändert Beitrag');
reset role;

-- ---------- Ermäßigung / Erlass (§ 4 Abs. 9) ----------
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select throws_ok($$ insert into public.nachlaesse (mitglied_id, beitragsjahr_beginn, art, betrag, antrag_am, beschluss_am, ja_stimmen, nein_stimmen, taetigkeit)
  values ('10000000-0000-4000-8000-000000000003', '2026-11-01', 'erlass', 0, '2026-11-25', '2026-11-28', 3, 0, 'Kasse') $$, '42501', null, 'nie für das eigene Mitglied');
select throws_ok($$ insert into public.nachlaesse (mitglied_id, beitragsjahr_beginn, art, betrag, antrag_am, beschluss_am, ja_stimmen, nein_stimmen, taetigkeit)
  values ('10000000-0000-4000-8000-000000000007', '2026-11-01', 'ermaessigung', 600, '2026-11-25', '2026-11-28', 2, 2, 'Sommerfest') $$, '23514', null, 'ohne Mehrheit kein Beschluss');
select throws_ok($$ insert into public.nachlaesse (mitglied_id, beitragsjahr_beginn, art, betrag, antrag_am, beschluss_am, ja_stimmen, nein_stimmen, taetigkeit)
  values ('10000000-0000-4000-8000-000000000007', '2026-12-01', 'ermaessigung', 600, '2026-11-25', '2026-11-28', 3, 0, 'Sommerfest') $$, '23514', null, 'Beitragsjahr muss zum Beitritt passen');
select throws_ok($$ insert into public.nachlaesse (mitglied_id, beitragsjahr_beginn, art, betrag, antrag_am, beschluss_am, ja_stimmen, nein_stimmen, taetigkeit)
  values ('10000000-0000-4000-8000-000000000007', '2026-11-01', 'erlass', 600, '2026-11-25', '2026-11-28', 3, 0, 'Sommerfest') $$, '23514', null, 'Erlass ist 0');
select throws_ok($$ insert into public.nachlaesse (mitglied_id, beitragsjahr_beginn, art, betrag, antrag_am, beschluss_am, ja_stimmen, nein_stimmen, taetigkeit)
  values ('10000000-0000-4000-8000-000000000007', '2026-11-01', 'ermaessigung', 600, '2026-11-28', '2026-11-25', 3, 0, 'Sommerfest') $$, '23514', null, 'Beschluss nicht vor dem Antrag');
select throws_ok($$ insert into public.nachlaesse (mitglied_id, beitragsjahr_beginn, art, betrag, antrag_am, beschluss_am, ja_stimmen, nein_stimmen, taetigkeit)
  values ('10000000-0000-4000-8000-000000000007', '2026-11-01', 'ermaessigung', 600, '2026-11-25', '2026-11-28', 3, 0, repeat('x', 101)) $$, '23514', null, 'Tätigkeit höchstens 100 Zeichen');
select throws_ok($$ insert into public.nachlaesse (mitglied_id, beitragsjahr_beginn, art, betrag, antrag_am, beschluss_am, ja_stimmen, nein_stimmen, taetigkeit)
  values ('10000000-0000-4000-8000-000000000007', '2026-11-01', 'ermaessigung', 600, '2026-11-20', '2026-11-28', 4, 1, 'Sommerfest') $$, '23514', null, 'höchstens vier Stimmen');
select lives_ok($$ insert into public.nachlaesse (mitglied_id, beitragsjahr_beginn, art, betrag, antrag_am, beschluss_am, ja_stimmen, nein_stimmen, taetigkeit)
  values ('10000000-0000-4000-8000-000000000007', '2026-11-01', 'ermaessigung', 600, '2026-11-20', '2026-11-28', 3, 1, 'Aufbau Bewegungsbaustelle für die Igelgruppe') $$, 'Ermäßigung mit Vorstandsbeschluss');
select lives_ok($$ insert into public.nachlaesse (mitglied_id, beitragsjahr_beginn, art, betrag, antrag_am, beschluss_am, ja_stimmen, nein_stimmen, stichentscheid, taetigkeit)
  values ('10000000-0000-4000-8000-000000000002', '2026-11-01', 'erlass', 0, '2026-11-20', '2026-11-28', 2, 2, true, 'Mitarbeit Sommerfest') $$, 'Stimmengleichheit mit Ja des Vorsitzes (§ 7 Abs. 5)');
select throws_ok($$ update public.nachlaesse set mitglied_id = '10000000-0000-4000-8000-000000000005' where mitglied_id = '10000000-0000-4000-8000-000000000002' $$, '42501', null, 'Nachlass nicht umhängen');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000004');
select throws_ok($$ insert into public.nachlaesse (mitglied_id, beitragsjahr_beginn, art, betrag, antrag_am, beschluss_am, ja_stimmen, nein_stimmen, taetigkeit)
  values ('10000000-0000-4000-8000-000000000005', '2026-11-01', 'erlass', 0, '2026-11-25', '2026-11-28', 3, 0, 'Sommerfest') $$, '42501', null, 'Schriftwart trägt keine Ermäßigung ein');
select is((select count(*)::int from public.nachlaesse), 2, 'Schriftwart liest Nachlässe');
select is(pg_temp.zeilen($q$ delete from public.nachlaesse $q$), 0, 'Schriftwart löscht keine Nachlässe');
select throws_ok($$ insert into public.sollstellungen (mitglied_id, beitragsjahr_beginn, faellig_am, einzug_am, betrag)
  values ('10000000-0000-4000-8000-000000000005', '2026-11-01', '2026-11-01', '2026-11-01', 1200) $$, '42501', null, 'Schriftwart legt keine Sollstellung an');
reset role;
-- Administratorkonto ohne Mitglied trägt keinen Nachlass ein (sonst griffe „nie für sich selbst“ nicht)
select pg_temp.als('00000000-0000-4000-8000-0000000000a1');
select throws_ok($$ insert into public.nachlaesse (mitglied_id, beitragsjahr_beginn, art, betrag, antrag_am, beschluss_am, ja_stimmen, nein_stimmen, taetigkeit)
  values ('10000000-0000-4000-8000-000000000005', '2026-11-01', 'erlass', 0, '2026-11-25', '2026-11-28', 3, 0, 'Sommerfest') $$, '42501', null, 'Admin ohne Mitglied: kein Nachlass');
select is((select count(*)::int from public.beitraege), 3, 'Administrator liest Beiträge');
reset role;

-- ---------- Sollstellungen ----------
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select throws_ok($$ insert into public.sollstellungen (mitglied_id, beitragsjahr_beginn, faellig_am, einzug_am, betrag)
  values ('10000000-0000-4000-8000-000000000007', '2026-11-01', '2026-11-01', '2026-11-01', 2400) $$, '23514', null, 'Betrag muss dem Sollbetrag entsprechen (Ermäßigung)');
select throws_ok($$ insert into public.sollstellungen (mitglied_id, beitragsjahr_beginn, faellig_am, einzug_am, betrag)
  values ('10000000-0000-4000-8000-000000000005', '2026-11-01', '2026-11-01', '2026-11-01', 1000) $$, '23514', null, 'nicht unter dem Mindestbeitrag');
select throws_ok($$ insert into public.sollstellungen (mitglied_id, beitragsjahr_beginn, faellig_am, einzug_am, betrag)
  values ('10000000-0000-4000-8000-000000000009', '2026-11-01', '2026-11-01', '2026-11-01', 12000) $$, '23514', null, 'Einzug passt nicht zum Einzugsmonat (März)');
select throws_ok($$ insert into public.sollstellungen (mitglied_id, beitragsjahr_beginn, faellig_am, einzug_am, betrag)
  values ('10000000-0000-4000-8000-000000000008', '2026-11-01', '2026-11-01', '2026-11-01', 1200) $$, '23514', null, 'Antrag ohne Mitgliedschaft: keine Sollstellung');
select throws_ok($$ insert into public.sollstellungen (mitglied_id, beitragsjahr_beginn, faellig_am, einzug_am, betrag)
  values ('10000000-0000-4000-8000-000000000005', '2026-12-01', '2026-12-01', '2026-12-01', 1200) $$, '23514', null, 'Beitragsjahr muss zum Beitritt passen');
select throws_ok($$ insert into public.sollstellungen (mitglied_id, beitragsjahr_beginn, faellig_am, einzug_am, betrag)
  values ('10000000-0000-4000-8000-000000000005', '2027-11-01', '2027-11-01', '2027-11-01', 1200) $$, '23514', null, 'nur begonnene Beitragsjahre');
select throws_ok($$ insert into public.sollstellungen (mitglied_id, beitragsjahr_beginn, faellig_am, einzug_am, betrag, angelegt_von_mitglied)
  values ('10000000-0000-4000-8000-000000000005', '2026-11-01', '2026-11-01', '2026-11-01', 1200, '10000000-0000-4000-8000-000000000001') $$, '42501', null, 'angelegt von nicht fälschbar');
select lives_ok($$ insert into public.sollstellungen (mitglied_id, beitragsjahr_beginn, faellig_am, einzug_am, betrag) values
  ('10000000-0000-4000-8000-000000000007', '2026-11-01', '2026-11-01', '2026-11-01', 600),
  ('10000000-0000-4000-8000-000000000009', '2026-11-01', '2026-11-01', '2027-03-01', 12000),
  ('10000000-0000-4000-8000-000000000005', '2026-11-01', '2026-11-01', '2026-11-01', 1200),
  ('10000000-0000-4000-8000-000000000003', '2026-11-01', '2026-11-01', '2026-11-01', 2000),
  ('10000000-0000-4000-8000-000000000002', '2026-11-01', '2026-11-01', '2026-11-01', 0) $$, 'Beitragslauf: mehrere Sollstellungen in einem Aufruf');
select throws_ok($$ insert into public.sollstellungen (mitglied_id, beitragsjahr_beginn, faellig_am, einzug_am, betrag)
  values ('10000000-0000-4000-8000-000000000005', '2026-11-01', '2026-11-01', '2026-11-01', 1200) $$, '23505', null, 'je Mitglied und Beitragsjahr nur einmal');
select is((select angelegt_von_mitglied from public.sollstellungen where mitglied_id = '10000000-0000-4000-8000-000000000005'), '10000000-0000-4000-8000-000000000003'::uuid, 'angelegt vom Mitglied der handelnden Person (kein Konto)');
select throws_ok($$ insert into public.nachlaesse (mitglied_id, beitragsjahr_beginn, art, betrag, antrag_am, beschluss_am, ja_stimmen, nein_stimmen, taetigkeit)
  values ('10000000-0000-4000-8000-000000000005', '2026-11-01', 'erlass', 0, '2026-11-25', '2026-11-28', 3, 0, 'Sommerfest') $$, '23514', null, 'kein neuer Nachlass nach der Sollstellung');
-- nach der Sollstellung gesperrt
select throws_ok($$ update public.nachlaesse set betrag = 300 where mitglied_id = '10000000-0000-4000-8000-000000000007' $$, '23514', null, 'Ermäßigung nach Sollstellung nicht änderbar');
select throws_ok($$ delete from public.nachlaesse where mitglied_id = '10000000-0000-4000-8000-000000000007' $$, '23514', null, 'Ermäßigung nach Sollstellung nicht löschbar');
-- nicht ändern, Kassenwart storniert nicht
select is(pg_temp.zeilen($q$ update public.sollstellungen set storniert_am = now(), storno_grund = 'Fehler' where mitglied_id = '10000000-0000-4000-8000-000000000005' $q$), 0, 'Kassenwart storniert nicht');
select throws_ok($$ delete from public.sollstellungen $$, '42501', null, 'Sollstellungen löscht niemand');
select throws_ok($$ update public.sollstellungen set betrag = 0 $$, '42501', null, 'Betrag nicht änderbar');
reset role;
-- Storno durch Vorsitz, nie für sich selbst
select pg_temp.als('00000000-0000-4000-8000-000000000001');
select lives_ok($$ update public.sollstellungen set storniert_am = now(), storno_grund = 'Doppelt erfasst' where mitglied_id = '10000000-0000-4000-8000-000000000005' $$, 'Vorsitz storniert mit Grund');
select is((select storniert_von_mitglied from public.sollstellungen where mitglied_id = '10000000-0000-4000-8000-000000000005'), '10000000-0000-4000-8000-000000000001'::uuid, 'storniert vom Mitglied der handelnden Person');
select throws_ok($$ insert into public.mindestbeitraege (betrag, gueltig_ab, beschluss_am, ja_stimmen, anwesende) values (1500, '2026-11-01', '2026-10-15', 20, 24) $$, '23514', null, 'kein zweiter Beschluss für festgestellte Beitragsjahre');
select throws_ok($$ insert into public.mindestbeitraege (betrag, gueltig_ab, beschluss_am, ja_stimmen, anwesende) values (1500, '2026-10-20', '2026-10-15', 20, 24) $$, '23514', null, 'kein Mindestbeitrag rückwirkend für festgestellte Beitragsjahre');
select throws_ok($$ update public.sollstellungen set storno_grund = 'anders' where mitglied_id = '10000000-0000-4000-8000-000000000005' $$, '23514', null, 'nur einmal stornieren');
select throws_ok($$ update public.sollstellungen set storniert_am = now() where mitglied_id = '10000000-0000-4000-8000-000000000003' $$, '23514', null, 'Storno nur mit Grund');
insert into public.sollstellungen (mitglied_id, beitragsjahr_beginn, faellig_am, einzug_am, betrag)
  values ('10000000-0000-4000-8000-000000000001', '2026-11-01', '2026-11-01', '2026-11-01', 1200);
select throws_ok($$ update public.sollstellungen set storniert_am = now(), storno_grund = 'x' where mitglied_id = '10000000-0000-4000-8000-000000000001' $$, '42501', null, 'eigene Sollstellung nicht stornieren');
reset role;
-- nach Storno neu anlegen
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select lives_ok($$ insert into public.sollstellungen (mitglied_id, beitragsjahr_beginn, faellig_am, einzug_am, betrag)
  values ('10000000-0000-4000-8000-000000000005', '2026-11-01', '2026-11-01', '2026-11-01', 1200) $$, 'nach Storno neu anlegen');
reset role;

-- F25: Beitrag bis zum Ende der Mitgliedschaft
update public.mitglieder set status = 'gekuendigt', kuendigung_am = '2026-11-30', kuendigung_form = 'brief', ausgetreten_am = '2026-12-31' where nachname = 'Schreiber';
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select lives_ok($$ insert into public.sollstellungen (mitglied_id, beitragsjahr_beginn, faellig_am, einzug_am, betrag)
  values ('10000000-0000-4000-8000-000000000004', '2026-11-01', '2026-11-01', '2026-11-01', 1200) $$, 'nach Kündigung bis zum Ende weiter erhoben');
reset role;
-- Administratorkonto ohne Mitglied storniert nicht
select pg_temp.als('00000000-0000-4000-8000-0000000000a1');
select throws_ok($$ update public.sollstellungen set storniert_am = now(), storno_grund = 'x' where mitglied_id = '10000000-0000-4000-8000-000000000004' $$, '42501', null, 'Admin ohne Mitglied storniert nicht');
reset role;

-- Mindestbeitrag nach Verwendung gesperrt; Administrator löscht nur unbenutzte
select pg_temp.als('00000000-0000-4000-8000-0000000000a1');
select is(pg_temp.zeilen($q$ delete from public.mindestbeitraege where gueltig_ab = '2028-01-01' $q$), 1, 'Administrator löscht unbenutzten Mindestbeitrag');
select throws_ok($$ delete from public.mindestbeitraege where gueltig_ab = '2026-11-01' $$, '23514', null, 'verwendeter Mindestbeitrag bleibt');
reset role;
-- Einzugsmonat ändern, obwohl der Beitrag inzwischen unter dem Mindestbeitrag liegt
update public.beitraege set betrag = 1200 where mitglied_id = '10000000-0000-4000-8000-000000000009';
insert into public.mindestbeitraege (betrag, gueltig_ab, beschluss_am, ja_stimmen, anwesende) values (1500, '2026-12-01', '2026-11-30', 3, 3);
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select is(pg_temp.zeilen($q$ update public.beitraege set einzugsmonat = 4 where mitglied_id = '10000000-0000-4000-8000-000000000009' $q$), 1, 'Einzugsmonat änderbar trotz höherem Mindestbeitrag');
select throws_ok($$ update public.beitraege set betrag = 1300 where mitglied_id = '10000000-0000-4000-8000-000000000009' $$, '23514', null, 'neuer Betrag unter dem Mindestbeitrag abgelehnt');
select is(intern.mindestbeitrag_am(intern.heute()), 1500, 'Kassenwart liest den geltenden Mindestbeitrag (Trigger mit seinen Rechten)');
reset role;

-- Verlauf: Vorstand liest Protokoll der Beitragstabellen, Mitglied ohne Amt nicht
select pg_temp.als('00000000-0000-4000-8000-000000000004');
select ok((select count(*) from public.audit_log where tabelle = 'beitraege') > 0, 'Schriftwart liest den Verlauf der Beiträge');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000005');
select is((select count(*)::int from public.audit_log where tabelle in ('beitraege', 'nachlaesse', 'sollstellungen')), 0, 'Mitglied ohne Amt liest keinen Verlauf der Beiträge');
reset role;

select * from finish();
rollback;
