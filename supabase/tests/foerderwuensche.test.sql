-- F1a (ADR 0026): Förderwünsche – erfassen, ändern (nur offen), Beratung, Beschluss nur passend zu den Stimmen
-- (Sitzung § 7 Abs. 5 mit Stichentscheid, Umlauf § 7 Abs. 7 mit allen), Korrektur ohne Ergebnis, abgelehnt und
-- zurückgezogen endgültig, löschen nur „eingereicht“; schreiben jedes Vorstandsmitglied, lesen Vorstand und
-- Administrator, Mitglied ohne Amt nichts.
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
  ('00000000-0000-4000-8000-000000000006', 'rita.regenschirm@example.org'),
  ('00000000-0000-4000-8000-0000000000a1', 'admin@example.org');
insert into public.mitglieder (id, art, vorname, nachname, eingetreten_am) values
  ('10000000-0000-4000-8000-000000000001', 'natuerlich', 'Anna', 'Beispiel', '2024-01-01'),
  ('10000000-0000-4000-8000-000000000002', 'natuerlich', 'Ben', 'Muster', '2024-01-01'),
  ('10000000-0000-4000-8000-000000000003', 'natuerlich', 'Carla', 'Kasse', '2024-01-01'),
  ('10000000-0000-4000-8000-000000000004', 'natuerlich', 'David', 'Schreiber', '2024-01-01'),
  ('10000000-0000-4000-8000-000000000005', 'natuerlich', 'Emil', 'Regenbogen', '2024-01-01'),
  ('10000000-0000-4000-8000-000000000006', 'natuerlich', 'Rita', 'Regenschirm', '2024-01-01');
insert into public.profile (user_id, mitglied_id) values
  ('00000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001'),
  ('00000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000002'),
  ('00000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000003'),
  ('00000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000004'),
  ('00000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000005'),
  ('00000000-0000-4000-8000-000000000006', '10000000-0000-4000-8000-000000000006');
insert into public.administratoren (user_id) values ('00000000-0000-4000-8000-0000000000a1');
insert into public.aemter (mitglied_id, amt, von, bis) values
  ('10000000-0000-4000-8000-000000000001', 'vorsitz', '2024-01-01', null),
  -- Amtswechsel: Rita bis heute − 90 (einschließlich), Lücke, Ben ab heute − 60
  ('10000000-0000-4000-8000-000000000006', 'stv_vorsitz', '2024-01-01', intern.heute() - 90),
  ('10000000-0000-4000-8000-000000000002', 'stv_vorsitz', intern.heute() - 60, null),
  ('10000000-0000-4000-8000-000000000003', 'kassenwart', '2024-01-01', null),
  ('10000000-0000-4000-8000-000000000004', 'schriftwart', '2024-01-01', null);

create temp table ids (name text primary key, id uuid);
grant all on ids to authenticated;
create function pg_temp.w(n text) returns uuid language sql as $$ select id from ids where name = n $$;
grant execute on function pg_temp.w(text) to authenticated;

-- ---------- Rechte ----------
select table_privs_are('public', 'foerderwuensche', 'anon', array[]::text[], 'anon ohne Rechte');
select table_privs_are('public', 'foerderwuensche', 'authenticated', array['SELECT'], 'nur lesen');
select ok(not has_table_privilege('service_role', 'public.foerderwuensche', p), 'service_role ohne ' || p)
  from unnest(array['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) p;
select is((select count(*)::int from pg_policies where schemaname = 'public' and tablename = 'foerderwuensche' and cmd <> 'SELECT'), 0, 'keine Schreib-Policies');
select function_privs_are('public', f, a, 'anon', array[]::text[], 'anon ohne ' || f)
  from (values ('foerderwunsch_speichern', array['uuid', 'text', 'text', 'text', 'text', 'date', 'bigint']),
               ('foerderwunsch_beratung', array['uuid', 'date']),
               ('foerderwunsch_beschluss', array['uuid', 'text', 'date', 'text', 'integer', 'integer', 'integer', 'boolean', 'bigint', 'text', 'text']),
               ('foerderwunsch_zurueckziehen', array['uuid', 'text']), ('foerderwunsch_loeschen', array['uuid'])) x(f, a);
select ok(not has_function_privilege('authenticated', f, 'EXECUTE'), 'nicht aufrufbar: ' || f)
  from unnest(array['intern.foerderwunsch_pruefen()', 'intern.vorstand_am(date)', 'intern.foerderbeschluss_pruefen(public.foerderwuensche)',
                    'intern.foerderung_recht()', 'intern.foerderwuensche_nicht_leeren()']) f;

-- ---------- Mitglied ohne Amt: nichts ----------
select pg_temp.als('00000000-0000-4000-8000-000000000005');
select throws_ok($$ select public.foerderwunsch_speichern(null, 'Bewegungsbaustelle', '', 'material', 'kita', intern.heute()) $$,
  '42501', 'Förderwünsche pflegt der Vorstand.', 'Mitglied ohne Amt erfasst nicht');
select throws_ok($$ insert into public.foerderwuensche (titel, kategorie, herkunft, eingereicht_am, erfasst_von_mitglied)
  values ('X', 'material', 'kita', intern.heute(), '10000000-0000-4000-8000-000000000005') $$, '42501', null, 'kein direktes Schreiben');

-- ---------- Schriftwart erfasst (jedes Vorstandsmitglied, F53) ----------
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000004');
insert into ids values ('bewegung', public.foerderwunsch_speichern(null, '  Bewegungsbaustelle für die Igelgruppe ', E'Schaumstoffelemente,\nBalancierbalken', 'material', 'kita', intern.heute() - 30, 85000));
select is((select (titel, stand, erfasst_von_mitglied)::text from public.foerderwuensche where id = pg_temp.w('bewegung')),
  ('Bewegungsbaustelle für die Igelgruppe', 'eingereicht', '10000000-0000-4000-8000-000000000004')::text, 'erfasst, getrimmt, Person aus dem Konto');
select throws_ok($$ select public.foerderwunsch_speichern(null, 'Zukunft', '', 'material', 'kita', intern.heute() + 1) $$,
  '23514', 'Das Eingangsdatum liegt in der Zukunft.', 'Eingang nicht in der Zukunft');
select throws_ok($$ select public.foerderwunsch_speichern(null, 'X', '', 'teilhabe', 'kita', intern.heute()) $$, '23514', null, 'nur Kategorien nach § 2 Abs. 2 a–c');
select throws_ok($$ select public.foerderwunsch_speichern(null, repeat('x', 81), '', 'material', 'kita', intern.heute()) $$, '23514', null, 'Titel höchstens 80 Zeichen');
select throws_ok($$ select public.foerderwunsch_speichern(null, 'X', '', 'material', 'kita', intern.heute(), 0) $$, '23514', null, 'Betrag > 0');
insert into ids values ('ausflug', public.foerderwunsch_speichern(null, 'Ausflug zum Wildpark', '', 'projekt', 'kita', intern.heute() - 20, 60000));
insert into ids values ('leseecke', public.foerderwunsch_speichern(null, 'Zuschuss Leseecke', '', 'weiterleitung', 'verein', intern.heute() - 10));
insert into ids values ('gardinen', public.foerderwunsch_speichern(null, 'Gardinen', '', 'material', 'kita', intern.heute() - 10, 40000));
insert into ids values ('trommeln', public.foerderwunsch_speichern(null, 'Trommeln', '', 'material', 'kita', intern.heute() - 10, 18000));
insert into ids values ('fehler', public.foerderwunsch_speichern(null, 'Doppelt erfasst', '', 'material', 'kita', intern.heute()));

-- ---------- Ändern und Beratung (Stellvertretung) ----------
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000002');
select lives_ok($$ select public.foerderwunsch_speichern(pg_temp.w('bewegung'), 'Bewegungsbaustelle für die Igelgruppe', 'Matten', 'material', 'kita', intern.heute() - 30, 80000) $$, 'offener Wunsch änderbar');
select throws_ok($$ select public.foerderwunsch_beratung(pg_temp.w('bewegung'), intern.heute() - 31) $$, '23514', null, 'Sitzung nicht vor dem Eingang');
select lives_ok($$ select public.foerderwunsch_beratung(pg_temp.w('bewegung'), intern.heute() + 7) $$, 'in Beratung, Sitzung geplant');
select lives_ok($$ select public.foerderwunsch_beratung(pg_temp.w('bewegung'), intern.heute() - 1) $$, 'Sitzungsdatum geändert');
select is((select (stand, beratung_am)::text from public.foerderwuensche where id = pg_temp.w('bewegung')), ('beratung', intern.heute() - 1)::text, 'Stand Beratung');
select throws_ok($$ update public.foerderwuensche set stand = 'eingereicht' where id = pg_temp.w('bewegung') $$, '42501', null, 'direkt ändern geht nicht');

-- ---------- Beschluss: Sitzung (§ 7 Abs. 5) ----------
select throws_ok($$ select public.foerderwunsch_beschluss(pg_temp.w('bewegung'), 'beschlossen', intern.heute() - 1, 'sitzung', 2, 2, 0, false, 80000) $$,
  '23514', 'Das Ergebnis passt nicht zu den Stimmen: einfache Mehrheit der gültigen Stimmen, bei Gleichheit der Stichentscheid (§ 7 Abs. 5).', 'Gleichstand ohne Stichentscheid ist nicht beschlossen');
select throws_ok($$ select public.foerderwunsch_beschluss(pg_temp.w('bewegung'), 'abgelehnt', intern.heute() - 1, 'sitzung', 3, 1, 0, false, null, null, 'nein') $$,
  '23514', null, 'Mehrheit ist nicht abgelehnt');
select throws_ok($$ select public.foerderwunsch_beschluss(pg_temp.w('bewegung'), 'beschlossen', intern.heute() - 1, 'sitzung', 3, 1, 1, false, 80000) $$,
  '23514', 'Mehr Stimmen als Vorstandsmitglieder.', 'nicht mehr Stimmen als Vorstand');
select throws_ok($$ select public.foerderwunsch_beschluss(pg_temp.w('bewegung'), 'beschlossen', intern.heute() + 1, 'sitzung', 3, 1, 0, false, 80000) $$,
  '23514', 'Der Beschluss liegt in der Zukunft.', 'Beschluss nicht in der Zukunft');
select throws_ok($$ select public.foerderwunsch_beschluss(pg_temp.w('bewegung'), 'beschlossen', intern.heute() - 1, 'sitzung', 3, 1, 0, false, null) $$,
  '23514', null, 'beschlossen braucht einen Betrag');
select throws_ok($$ select public.foerderwunsch_beschluss(pg_temp.w('bewegung'), 'beschlossen', intern.heute() - 1, 'sitzung', 0, 0, 0, false, 80000) $$,
  '23514', null, 'ohne Stimmen kein Beschluss');
select lives_ok($$ select public.foerderwunsch_beschluss(pg_temp.w('bewegung'), 'beschlossen', intern.heute() - 1, 'sitzung', 2, 2, 0, true, 80000, 'Protokoll, TOP 4') $$,
  'Gleichstand mit Stichentscheid ist beschlossen');
select is((select (stand, betrag_beschlossen, entschieden_am, entschieden_von_mitglied)::text from public.foerderwuensche where id = pg_temp.w('bewegung')),
  ('beschlossen', 80000, intern.heute() - 1, '10000000-0000-4000-8000-000000000002')::text, 'beschlossen mit Betrag, Tag und Person');
-- Enthaltungen zählen nicht: 1 Ja, 0 Nein, 3 Enthaltungen ist eine Mehrheit
select lives_ok($$ select public.foerderwunsch_beschluss(pg_temp.w('ausflug'), 'beschlossen', intern.heute() - 1, 'sitzung', 1, 0, 3, false, 60000) $$,
  'Enthaltungen sind ungültige Stimmen');

-- ---------- nach dem Beschluss: nur Beschlussangaben korrigieren ----------
select throws_ok($$ select public.foerderwunsch_speichern(pg_temp.w('bewegung'), 'Anders', '', 'material', 'kita', intern.heute() - 30) $$,
  '23514', 'Nur offene Wünsche lassen sich ändern.', 'Angaben nach dem Beschluss fest');
select throws_ok($$ select public.foerderwunsch_beschluss(pg_temp.w('bewegung'), 'abgelehnt', intern.heute() - 1, 'sitzung', 1, 3, 0, false, null, null, 'doch nicht') $$,
  '23514', 'Das Ergebnis eines Beschlusses lässt sich nicht ändern.', 'Ergebnis bleibt');
select lives_ok($$ select public.foerderwunsch_beschluss(pg_temp.w('bewegung'), 'beschlossen', intern.heute() - 2, 'sitzung', 3, 1, 0, false, 75000, 'Protokoll, TOP 5') $$,
  'Tippfehler im Beschluss korrigiert');
select is((select (betrag_beschlossen, entschieden_am, entschieden_von_mitglied)::text from public.foerderwuensche where id = pg_temp.w('bewegung')),
  (75000, intern.heute() - 2, '10000000-0000-4000-8000-000000000002')::text, 'Korrektur: Tag folgt dem Beschluss, Person bleibt');
select throws_ok($$ select public.foerderwunsch_zurueckziehen(pg_temp.w('bewegung'), 'X') $$, '23514', null, 'beschlossen nicht zurückziehen');
select throws_ok($$ select public.foerderwunsch_loeschen(pg_temp.w('bewegung')) $$, '42501', null, 'beschlossen nicht löschen');

-- ---------- Umlauf (§ 7 Abs. 7): nur mit allen ----------
select throws_ok($$ select public.foerderwunsch_beschluss(pg_temp.w('leseecke'), 'beschlossen', intern.heute(), 'umlauf', 3, 0, 0, false, 70000) $$,
  '23514', 'Umlaufbeschluss nur mit Zustimmung aller Vorstandsmitglieder (§ 7 Abs. 7).', 'Umlauf ohne alle ist kein Beschluss');
select throws_ok($$ select public.foerderwunsch_beschluss(pg_temp.w('leseecke'), 'beschlossen', intern.heute(), 'umlauf', 5, 0, 0, false, 70000) $$,
  '23514', null, 'Umlauf: nicht mehr Zustimmungen als Vorstandsmitglieder');
select throws_ok($$ select public.foerderwunsch_beschluss(pg_temp.w('leseecke'), 'beschlossen', intern.heute(), 'umlauf', 4, 1, 0, false, 70000) $$,
  '23514', 'Umlaufbeschluss nur mit Zustimmung aller Vorstandsmitglieder (§ 7 Abs. 7).', 'Umlauf mit Nein-Stimme ist kein Beschluss');
select throws_ok($$ select public.foerderwunsch_beschluss(pg_temp.w('leseecke'), 'beschlossen', intern.heute(), 'umlauf', 4, 0, 1, false, 70000) $$,
  '23514', null, 'Umlauf mit Enthaltung ist kein Beschluss');
select throws_ok($$ select public.foerderwunsch_beschluss(pg_temp.w('leseecke'), 'beschlossen', intern.heute(), 'umlauf', 4, 0, 0, true, 70000) $$,
  '23514', null, 'Umlauf ohne Stichentscheid');
select lives_ok($$ select public.foerderwunsch_beschluss(pg_temp.w('leseecke'), 'beschlossen', intern.heute(), 'umlauf', 4, 0, 0, false, 70000) $$,
  'Umlauf mit allen, heute');

-- ---------- Umlauf: Vorstand am Tag (Amtswechsel), Ablehnung im Umlauf ----------
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000001');
insert into ids values ('alt1', public.foerderwunsch_speichern(null, 'Sandkasten', '', 'material', 'kita', intern.heute() - 100));
insert into ids values ('alt2', public.foerderwunsch_speichern(null, 'Laternenfest', '', 'projekt', 'verein', intern.heute() - 100));
insert into ids values ('alt3', public.foerderwunsch_speichern(null, 'Puppenecke', '', 'material', 'kita', intern.heute() - 100));
select throws_ok($$ select public.foerderwunsch_beschluss(pg_temp.w('alt1'), 'beschlossen', intern.heute() - 90, 'umlauf', 3, 0, 0, false, 5000) $$,
  '23514', null, 'am letzten Amtstag zählt das Amt noch mit (4 nötig)');
select lives_ok($$ select public.foerderwunsch_beschluss(pg_temp.w('alt1'), 'beschlossen', intern.heute() - 89, 'umlauf', 3, 0, 0, false, 5000) $$,
  'in der Lücke reichen 3 von 3');
select throws_ok($$ select public.foerderwunsch_beschluss(pg_temp.w('alt2'), 'abgelehnt', intern.heute() - 60, 'umlauf', 3, 0, 0, false, null, null, 'kein Bedarf') $$,
  '23514', null, 'am ersten Amtstag zählt das neue Amt (4 nötig)');
select lives_ok($$ select public.foerderwunsch_beschluss(pg_temp.w('alt2'), 'abgelehnt', intern.heute() - 60, 'umlauf', 4, 0, 0, false, null, null, 'kein Bedarf') $$,
  'Ablehnung im Umlauf mit allen');
select is((select stand from public.foerderwuensche where id = pg_temp.w('alt2')), 'abgelehnt', 'im Umlauf abgelehnt');

-- ---------- Kassenwart: Sitzung heute, Beratung ----------
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select lives_ok($$ select public.foerderwunsch_beratung(pg_temp.w('alt3'), intern.heute()) $$, 'Kassenwart nimmt in Beratung');
select lives_ok($$ select public.foerderwunsch_beschluss(pg_temp.w('alt3'), 'beschlossen', intern.heute(), 'sitzung', 4, 0, 0, false, 3000) $$, 'Beschluss heute in der Sitzung');
select is((select count(*)::int from public.foerderwuensche), 9, 'Kassenwart liest alle');

-- ---------- Amt beendet: nichts ----------
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000006');
select is((select count(*)::int from public.foerderwuensche), 0, 'Amt beendet: liest nichts');
select throws_ok($$ select public.foerderwunsch_speichern(null, 'X', '', 'material', 'kita', intern.heute()) $$, '42501', null, 'Amt beendet: schreibt nicht');

reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000002');
-- ---------- abgelehnt und zurückgezogen: endgültig (F55) ----------
select throws_ok($$ select public.foerderwunsch_beschluss(pg_temp.w('gardinen'), 'abgelehnt', intern.heute(), 'sitzung', 0, 4, 0, false) $$,
  '23514', null, 'Ablehnung braucht einen Grund');
select lives_ok($$ select public.foerderwunsch_beschluss(pg_temp.w('gardinen'), 'abgelehnt', intern.heute(), 'sitzung', 0, 4, 0, false, null, null, 'Aufgabe des Trägers (§ 2 Abs. 5)') $$,
  'abgelehnt mit Grund');
select lives_ok($$ select public.foerderwunsch_beschluss(pg_temp.w('gardinen'), 'abgelehnt', intern.heute(), 'sitzung', 1, 3, 0, false, null, 'Protokoll, TOP 6', 'anderer Grund') $$,
  'Ablehnung: Stimmen korrigierbar');
select is((select grund from public.foerderwuensche where id = pg_temp.w('gardinen')), 'Aufgabe des Trägers (§ 2 Abs. 5)', 'Grund bleibt bei der Korrektur');
select throws_ok($$ select public.foerderwunsch_beratung(pg_temp.w('gardinen'), intern.heute()) $$, '23514', null, 'abgelehnt nicht wieder in Beratung');
select lives_ok($$ select public.foerderwunsch_zurueckziehen(pg_temp.w('trommeln'), 'von der Kita selbst beschafft') $$, 'zurückgezogen');
select is((select (stand, entschieden_am)::text from public.foerderwuensche where id = pg_temp.w('trommeln')), ('zurueckgezogen', intern.heute())::text, 'zurückgezogen heute');
select throws_ok($$ select public.foerderwunsch_beschluss(pg_temp.w('trommeln'), 'beschlossen', intern.heute(), 'sitzung', 4, 0, 0, false, 18000) $$,
  '23514', null, 'zurückgezogen nicht beschließen');
select throws_ok($$ select public.foerderwunsch_zurueckziehen(pg_temp.w('ausflug'), '  ') $$, '23514', null, 'zurückziehen braucht einen Grund');

-- ---------- Löschen nur „eingereicht“ ----------
select lives_ok($$ select public.foerderwunsch_loeschen(pg_temp.w('fehler')) $$, 'Fehleingabe gelöscht');
select is((select count(*)::int from public.foerderwuensche where id = pg_temp.w('fehler')), 0, 'weg');
select throws_ok($$ select public.foerderwunsch_loeschen(pg_temp.w('fehler')) $$, '23514', 'Diesen Wunsch gibt es nicht.', 'zweimal löschen');

-- ---------- Lesen: Vorstand, Administrator; Mitglied ohne Amt nichts; Protokoll ----------
select is((select count(*)::int from public.foerderwuensche), 8, 'Stellvertretung liest alle');
select ok((select count(*) from public.audit_log where tabelle = 'foerderwuensche') > 0, 'Vorstand liest das Änderungsprotokoll');
reset role;
select pg_temp.als('00000000-0000-4000-8000-0000000000a1');
select is((select count(*)::int from public.foerderwuensche), 8, 'Administrator liest');
select throws_ok($$ select public.foerderwunsch_speichern(null, 'X', '', 'material', 'kita', intern.heute()) $$, '42501', null, 'Administrator ohne Amt schreibt nicht');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000005');
select is((select count(*)::int from public.foerderwuensche), 0, 'Mitglied ohne Amt liest nichts');
select is((select count(*)::int from public.audit_log where tabelle = 'foerderwuensche'), 0, 'und kein Protokoll');

-- ---------- auch im SQL Editor: endgültig ----------
reset role;
select throws_ok($$ update public.foerderwuensche set stand = 'beratung', beratung_am = intern.heute() where id = pg_temp.w('gardinen') $$,
  '23514', 'Dieser Schritt ist nicht möglich (abgelehnt und zurückgezogen sind endgültig).', 'abgelehnt bleibt abgelehnt');
select set_config('request.jwt.claims', '', true);
select throws_ok($$ update public.foerderwuensche set titel = 'X' where id = pg_temp.w('ausflug') $$, '42501', null, 'ohne Konto keine Änderung');
-- mit F2 (ADR 0027) verweisen Projekt-Tabellen auf die Wünsche; auch mit cascade bleibt Leeren verboten
select throws_ok($$ truncate public.foerderwuensche cascade $$, '42501', null, 'nicht leeren');

select * from finish();
rollback;
