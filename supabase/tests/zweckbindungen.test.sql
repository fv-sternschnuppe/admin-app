-- K5a (ADR 0021): Zweckbindung – aus Spende (Einnahme im ideellen Bereich, höchstens deren Betrag) und aus Beschluss
-- (Sitzung mit Mehrheit, Umlauf einstimmig); Verwendung durch Ausgaben (ideell/Zweckbetrieb, ab Beginn, höchstens Rest
-- bzw. offener Teil), Storno gibt frei, Lösen mit Grund, Auflösen mit Grund (Spende: Zustimmung und Folge); Storno einer
-- gebundenen Spende gesperrt; unveränderlich; schreiben nur Kassenwart, lesen Vorstand und Administrator.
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
update public.konten set anfangsbestand = 100000, stichtag = intern.heute() - 30, eingerichtet_am = now();

create temp table k as select (select id from public.konten where art = 'giro') as giro,
  (select id from public.kategorien where name = 'Spenden') as spenden,
  (select id from public.kategorien where name = 'Anschaffungen für die Kita') as kita,
  (select id from public.kategorien where name = 'Wareneinkauf') as einkauf,
  (select id from public.kategorien where name = 'Verkauf (Kuchen, Getränke)') as verkauf;
grant select on k to authenticated;
create temp table ids (name text primary key, id uuid);
grant all on ids to authenticated;
-- Beleg für Ausgaben (K2b)
create function pg_temp.beleg(n int) returns jsonb language plpgsql as $f$
declare p text := to_char(intern.heute(), 'YYYY') || '/00000000-0000-4000-8000-' || lpad(n::text, 12, '0') || '.jpg';
begin
  insert into storage.objects (bucket_id, name, metadata) values ('belege', p, '{"mimetype": "image/jpeg", "size": 1000}') on conflict do nothing;
  return jsonb_build_array(jsonb_build_object('pfad', p, 'sha256', repeat('a', 64)));
end $f$;
grant execute on function pg_temp.beleg(int) to authenticated;
create function pg_temp.rest(name text) returns bigint language sql as $$
  select rest from public.zweckbindungen_stand where id = (select id from ids where ids.name = rest.name)
$$;
grant execute on function pg_temp.rest(text) to authenticated;

-- ---------- Rechte ----------
select table_privs_are('public', t, 'anon', array[]::text[], 'anon ohne Rechte auf ' || t) from unnest(array['zweckbindungen', 'zweckbindung_verwendungen', 'zweckbindungen_stand']) t;
select table_privs_are('public', t, 'authenticated', array['SELECT'], 'nur lesen: ' || t) from unnest(array['zweckbindungen', 'zweckbindung_verwendungen', 'zweckbindungen_stand']) t;
select ok(not has_table_privilege('service_role', 'public.' || t, p), 'service_role ohne ' || p || ' auf ' || t)
  from unnest(array['zweckbindungen', 'zweckbindung_verwendungen']) t, unnest(array['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) p;
select is((select count(*)::int from pg_policies where schemaname = 'public' and tablename in ('zweckbindungen', 'zweckbindung_verwendungen') and cmd <> 'SELECT'), 0, 'keine Schreib-Policies');
select function_privs_are('public', f, a, 'anon', array[]::text[], 'anon ohne ' || f)
  from (values ('zweckbindung_anlegen', array['text', 'text', 'bigint', 'uuid', 'date', 'text', 'integer', 'integer', 'boolean']),
               ('zweckbindung_zuordnen', array['uuid', 'uuid', 'bigint']), ('zweckbindung_loesen', array['uuid', 'text']),
               ('zweckbindung_aufloesen', array['uuid', 'text', 'text', 'date', 'text', 'text'])) x(f, a);
select is((select mittelverwendung_frist from public.verein_intern), false, 'Frist vorerst ausgeblendet (F37)');

-- ---------- Kassenwart: Buchungen, Bindung aus Spende ----------
select pg_temp.als('00000000-0000-4000-8000-000000000003');
insert into ids values ('spende', public.buchen(intern.heute() - 20, (select giro from k), 15000, (select spenden from k), 'Bäckerei Krümel GmbH', 'Spende für das Sommerfest'));
insert into ids values ('verkauf', public.buchen(intern.heute() - 20, (select giro from k), 5000, (select verkauf from k), 'Elterncafé', 'Kuchenverkauf'));
insert into ids values ('ausgabe', public.buchen(intern.heute() - 10, (select giro from k), -21400, (select kita from k), 'Spielzeugkiste', 'Bausteine', pg_temp.beleg(1)));
insert into ids values ('ausgabe2', public.buchen(intern.heute() - 5, (select giro from k), -9000, (select kita from k), 'Spielzeugkiste', 'Bälle', pg_temp.beleg(2)));
insert into ids values ('einkauf', public.buchen(intern.heute() - 5, (select giro from k), -1840, (select einkauf from k), 'Markt', 'Zutaten', pg_temp.beleg(3)));
select throws_ok($$ select public.zweckbindung_anlegen('spende', 'Sommerfest', 15001, (select id from ids where name = 'spende')) $$,
  '23514', 'Gebunden werden kann höchstens der (noch nicht verwendete) Betrag der Spende.', 'nicht mehr als die Spende');
select throws_ok($$ select public.zweckbindung_anlegen('spende', 'Kuchen', 100, (select id from ids where name = 'verkauf')) $$,
  '23514', null, 'Einnahme im wirtschaftlichen Geschäftsbetrieb ist keine Spende');
select throws_ok($$ select public.zweckbindung_anlegen('spende', 'X', 100, (select id from ids where name = 'ausgabe')) $$, '23514', null, 'Ausgabe ist keine Spende');
select throws_ok($$ select public.zweckbindung_anlegen('spende', ' ', 100, (select id from ids where name = 'spende')) $$, '23514', null, 'Bezeichnung nötig');
insert into ids values ('sommerfest', public.zweckbindung_anlegen('spende', 'Sommerfest 2027', 15000, (select id from ids where name = 'spende'), intern.heute()));
select is((select seit from public.zweckbindungen where id = (select id from ids where name = 'sommerfest')), intern.heute() - 20, 'seit = Datum der Spende');
select is((select angelegt_von_mitglied from public.zweckbindungen where id = (select id from ids where name = 'sommerfest')), '10000000-0000-4000-8000-000000000003'::uuid, 'Kassenwart als Anleger');
select throws_ok($$ select public.zweckbindung_anlegen('spende', 'Nochmal', 100, (select id from ids where name = 'spende')) $$, '23505', null, 'eine offene Bindung je Spende');

-- ---------- Bindung aus Beschluss ----------
select throws_ok($$ select public.zweckbindung_anlegen('beschluss', 'Baustelle', 80000, null, intern.heute() - 15, 'sitzung', 2, 2, false) $$,
  '23514', 'Kein Beschluss: einfache Mehrheit der abgegebenen Stimmen (§ 7 Abs. 5).', 'Stimmengleichheit ohne Stichentscheid');
select throws_ok($$ select public.zweckbindung_anlegen('beschluss', 'Baustelle', 80000, null, intern.heute() - 15, 'umlauf', 3, 1, false) $$,
  '23514', 'Umlaufbeschluss nur mit Zustimmung aller Vorstandsmitglieder (§ 7 Abs. 7).', 'Umlauf mit Gegenstimme');
select throws_ok($$ select public.zweckbindung_anlegen('beschluss', 'Baustelle', 80000, null, intern.heute() - 15, 'umlauf', 1, 0, false) $$,
  '23514', null, 'Umlauf: eine Zustimmung reicht nicht, alle drei im Amt');
select throws_ok($$ select public.zweckbindung_anlegen('beschluss', 'Baustelle', 80000, null, intern.heute() + 1, 'sitzung', 4, 0, false) $$,
  '23514', null, 'Beschluss nicht in der Zukunft');
select lives_ok($$ select public.zweckbindung_anlegen('beschluss', 'Umlauf', 1000, null, intern.heute() - 2, 'umlauf', 3, 0, false) $$, 'Umlauf: alle drei Vorstandsmitglieder zugestimmt');
insert into ids values ('baustelle', public.zweckbindung_anlegen('beschluss', 'Bewegungsbaustelle für die Igelgruppe', 80000, null, intern.heute() - 15, 'sitzung', 2, 2, true));
select is((select buchung_id from public.zweckbindungen where id = (select id from ids where name = 'baustelle')), null, 'Beschluss ohne Einnahme (Stichentscheid)');

-- ---------- Verwendung ----------
select throws_ok($$ select public.zweckbindung_zuordnen((select id from ids where name = 'baustelle'), (select id from ids where name = 'einkauf'), 1000) $$,
  '23514', 'Gebundene Mittel nur für den ideellen Bereich oder den Zweckbetrieb (§ 3 Abs. 2).', 'nicht im wirtschaftlichen Geschäftsbetrieb');
select throws_ok($$ select public.zweckbindung_zuordnen((select id from ids where name = 'baustelle'), (select id from ids where name = 'spende'), 1000) $$,
  '23514', null, 'nur Ausgaben');
select throws_ok($$ select public.zweckbindung_zuordnen((select id from ids where name = 'baustelle'), (select id from ids where name = 'ausgabe'), 21401) $$,
  '23514', 'Höchstens der noch nicht zugeordnete Teil der Ausgabe.', 'nicht mehr als die Ausgabe');
insert into ids values ('v1', public.zweckbindung_zuordnen((select id from ids where name = 'baustelle'), (select id from ids where name = 'ausgabe'), 21400));
select is(pg_temp.rest('baustelle'), 58600::bigint, 'Rest sinkt bei passender Ausgabe (Roadmap K5)');
select throws_ok($$ select public.zweckbindung_zuordnen((select id from ids where name = 'sommerfest'), (select id from ids where name = 'ausgabe'), 100) $$,
  '23514', 'Höchstens der noch nicht zugeordnete Teil der Ausgabe.', 'Ausgabe schon ganz zugeordnet');
insert into ids values ('v2', public.zweckbindung_zuordnen((select id from ids where name = 'sommerfest'), (select id from ids where name = 'ausgabe2'), 9000));
select throws_ok($$ select public.zweckbindung_zuordnen((select id from ids where name = 'sommerfest'), (select id from ids where name = 'ausgabe2'), 1) $$,
  '23514', null, 'nicht doppelt');
select is(pg_temp.rest('sommerfest'), 6000::bigint, 'Rest der Spende');
-- Storno der Ausgabe gibt frei
select lives_ok($$ select public.buchung_stornieren((select id from ids where name = 'ausgabe2'), 'falsch gebucht') $$, 'Ausgabe storniert');
select is(pg_temp.rest('sommerfest'), 15000::bigint, 'Storno gibt die Mittel frei');
select throws_ok($$ select public.zweckbindung_zuordnen((select id from ids where name = 'sommerfest'), (select id from ids where name = 'ausgabe2'), 100) $$,
  '23514', 'Zuordnen lässt sich nur eine nicht stornierte Ausgabe.', 'stornierte Ausgabe nicht zuordnen');
-- Storno der gebundenen Spende gesperrt
select throws_ok($$ select public.buchung_stornieren((select id from ids where name = 'spende'), 'falsch') $$,
  '23514', 'Diese Spende ist zweckgebunden – erst die Zweckbindung auflösen.', 'Storno einer gebundenen Spende gesperrt');
-- Lösen mit Grund
select throws_ok($$ select public.zweckbindung_loesen((select id from ids where name = 'v1'), ' ') $$, '23514', null, 'Lösen nur mit Grund');
select lives_ok($$ select public.zweckbindung_loesen((select id from ids where name = 'v1'), 'falsche Bindung') $$, 'Zuordnung gelöst');
select is(pg_temp.rest('baustelle'), 80000::bigint, 'nach dem Lösen wieder gebunden');
select throws_ok($$ select public.zweckbindung_loesen((select id from ids where name = 'v1'), 'nochmal') $$, '23514', null, 'nicht zweimal lösen');
insert into ids values ('v3', public.zweckbindung_zuordnen((select id from ids where name = 'baustelle'), (select id from ids where name = 'ausgabe'), 21400));

-- ---------- Auflösen ----------
select throws_ok($$ select public.zweckbindung_aufloesen((select id from ids where name = 'sommerfest'), 'entfallen') $$, '23514', null, 'entfallen nur mit Erläuterung');
select throws_ok($$ select public.zweckbindung_aufloesen((select id from ids where name = 'sommerfest'), 'entfallen', 'Fest abgesagt') $$,
  '23514', null, 'entfallene Spende nur mit Zustimmung und Folge');
select lives_ok($$ select public.zweckbindung_aufloesen((select id from ids where name = 'sommerfest'), 'entfallen', 'Fest abgesagt; für Spielmaterial', intern.heute() - 1, 'email', 'umgewidmet') $$,
  'entfallene Spende mit Zustimmung aufgelöst');
select is(pg_temp.rest('sommerfest'), 0::bigint, 'aufgelöst: nichts mehr gebunden');
select lives_ok($$ select public.zweckbindung_anlegen('spende', 'Spielmaterial', 15000, (select id from ids where name = 'spende')) $$, 'umgewidmet: neue Bindung derselben Spende');
select throws_ok($$ select public.zweckbindung_aufloesen((select id from ids where name = 'baustelle'), 'erfuellt') $$, '23514', null, 'Rest nur mit Erläuterung');
select throws_ok($$ select public.zweckbindung_loesen((select id from ids where name = 'v2'), 'x') $$, '42501', null, 'Zuordnung einer aufgelösten Bindung nicht lösen');
select throws_ok($$ insert into public.zweckbindungen (bezeichnung, art, betrag, seit, verfahren, ja_stimmen, nein_stimmen, stichentscheid, angelegt_von_mitglied) values ('X', 'beschluss', 1, intern.heute(), 'sitzung', 3, 0, false, '10000000-0000-4000-8000-000000000003') $$,
  '42501', null, 'Kassenwart schreibt nicht direkt in die Tabelle');
select throws_ok($$ update public.zweckbindung_verwendungen set betrag = 1 $$, '42501', null, 'Kassenwart ändert Verwendungen nicht direkt');
reset role;

-- ---------- Unveränderlich (auch im SQL Editor) ----------
select throws_ok($$ update public.zweckbindungen set betrag = 1 where id = (select id from ids where name = 'baustelle') $$, '42501', null, 'Bindung unveränderlich');
select throws_ok($$ delete from public.zweckbindungen where id = (select id from ids where name = 'baustelle') $$, '42501', null, 'nicht löschen');
select throws_ok($$ truncate public.zweckbindungen cascade $$, '42501', null, 'nicht leeren');
select throws_ok($$ delete from public.zweckbindung_verwendungen where id = (select id from ids where name = 'v3') $$, '42501', null, 'Zuordnung nicht löschen');
select throws_ok($$ select set_config('intern.zweckbindung', 'an', true); update public.zweckbindung_verwendungen set betrag = 1 where id = (select id from ids where name = 'v3') $$,
  '42501', null, 'Zuordnung nicht ändern (auch mit Kennzeichen)');
select set_config('intern.zweckbindung', '', false);

-- ---------- andere Rollen ----------
select pg_temp.als('00000000-0000-4000-8000-000000000001');
select is((select count(*)::int from public.zweckbindungen), 4, 'Vorsitz liest');
select is((select count(*)::int from public.zweckbindungen_stand), 4, 'Vorsitz liest den Stand');
select throws_ok($$ select public.zweckbindung_anlegen('beschluss', 'X', 100, null, intern.heute(), 'sitzung', 3, 0, false) $$, '42501', null, 'Vorsitz legt nicht an (F35)');
select throws_ok($$ select public.zweckbindung_zuordnen((select id from ids where name = 'baustelle'), (select id from ids where name = 'ausgabe'), 1) $$, '42501', null, 'Vorsitz ordnet nicht zu');
select throws_ok($$ select public.zweckbindung_aufloesen((select id from ids where name = 'baustelle'), 'fehler', 'x') $$, '42501', null, 'Vorsitz löst nicht auf');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000004');
select ok((select count(*)::int from public.zweckbindung_verwendungen) > 0, 'Schriftwart (Kassenprüfer) liest Verwendungen');
select throws_ok($$ select public.zweckbindung_loesen((select id from ids where name = 'v3'), 'x') $$, '42501', null, 'Schriftwart löst nicht');
select ok((select count(*)::int from public.audit_log where tabelle = 'zweckbindungen') > 0, 'Protokoll für den Vorstand');
reset role;
select pg_temp.als('00000000-0000-4000-8000-0000000000a1');
select is((select count(*)::int from public.zweckbindungen), 4, 'Administrator liest');
select throws_ok($$ select public.zweckbindung_anlegen('beschluss', 'X', 100, null, intern.heute(), 'sitzung', 3, 0, false) $$, '42501', null, 'Administrator legt nicht an');
select throws_ok($$ select public.zweckbindung_zuordnen((select id from ids where name = 'baustelle'), (select id from ids where name = 'ausgabe'), 1) $$, '42501', null, 'Administrator ordnet nicht zu');
select throws_ok($$ select public.zweckbindung_loesen((select id from ids where name = 'v3'), 'x') $$, '42501', null, 'Administrator löst nicht');
select throws_ok($$ select public.zweckbindung_aufloesen((select id from ids where name = 'baustelle'), 'fehler', 'x') $$, '42501', null, 'Administrator löst nicht auf');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000005');
select is((select count(*)::int from public.zweckbindungen) + (select count(*)::int from public.zweckbindung_verwendungen) + (select count(*)::int from public.zweckbindungen_stand), 0, 'Mitglied ohne Amt liest nichts');
select throws_ok($$ select public.zweckbindung_anlegen('beschluss', 'X', 100, null, intern.heute(), 'sitzung', 3, 0, false) $$, '42501', null, 'Mitglied ohne Amt legt nicht an');
select throws_ok($$ select public.zweckbindung_zuordnen((select id from ids where name = 'baustelle'), (select id from ids where name = 'ausgabe'), 1) $$, '42501', null, 'Mitglied ohne Amt ordnet nicht zu');
select throws_ok($$ select public.zweckbindung_loesen((select id from ids where name = 'v3'), 'x') $$, '42501', null, 'Mitglied ohne Amt löst nicht');
select throws_ok($$ select public.zweckbindung_aufloesen((select id from ids where name = 'baustelle'), 'fehler', 'x') $$, '42501', null, 'Mitglied ohne Amt löst nicht auf');
select is(intern.zweckbindung_verwendet((select id from ids where name = 'baustelle')), 0::bigint, 'Summen nur mit Leserecht (security invoker)');
reset role;
set local role anon;
select throws_ok($$ select count(*) from public.zweckbindungen $$, '42501', null, 'anon liest nicht');
select throws_ok($$ select count(*) from public.zweckbindung_verwendungen $$, '42501', null, 'anon liest keine Verwendungen');
select throws_ok($$ select count(*) from public.zweckbindungen_stand $$, '42501', null, 'anon liest keinen Stand');
select throws_ok($$ select public.zweckbindung_zuordnen(gen_random_uuid(), gen_random_uuid(), 1) $$, '42501', null, 'anon ordnet nicht zu');
reset role;

select * from finish();
rollback;
