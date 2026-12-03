-- F2a (ADR 0027): Projekte – Ausgaben zuordnen (nur Kassenwart, nicht über das Budget, nur ideeller Bereich oder
-- Zweckbetrieb, ab dem Beschluss), Erhöhung nur mit Beschluss, umgesetzt melden (jedes Vorstandsmitglied), Zweckbindung mit
-- automatischer Verwendung, abrechnen mit Prüfliste (Belege, Verwendungsbestätigung bei Weiterleitung), zurücknehmen nur
-- durch ein anderes Vorstandsmitglied, Storno erst nach dem Lösen, Sperre abgeschlossener Jahre, Mittelverwendung;
-- lesen Vorstand und Administrator, Mitglied ohne Amt nichts.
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
  (select id from public.kategorien where name = 'Weiterleitung an den Träger') as weiter,
  (select id from public.kategorien where name = 'Anschaffungen für die Kita') as kita,
  (select id from public.kategorien where name = 'Bankgebühren') as gebuehr,
  (select id from public.kategorien where name = 'Wareneinkauf') as einkauf,
  (select id from public.kategorien where name = 'Veranstaltungen gegen Entgelt') as zweckbetrieb;
grant select on k to authenticated;
create temp table ids (name text primary key, id uuid);
grant all on ids to authenticated;
create function pg_temp.w(n text) returns uuid language sql as $$ select id from ids where name = n $$;
grant execute on function pg_temp.w(text) to authenticated;
create function pg_temp.pfad(n int) returns text language sql as $$
  select to_char(intern.heute(), 'YYYY') || '/00000000-0000-4000-8000-' || lpad(n::text, 12, '0') || '.jpg' $$;
grant execute on function pg_temp.pfad(int) to authenticated;
create function pg_temp.beleg(n int, art text default 'beleg') returns jsonb language plpgsql as $f$
begin
  insert into storage.objects (bucket_id, name, metadata) values ('belege', pg_temp.pfad(n), '{"mimetype": "image/jpeg", "size": 1000}') on conflict do nothing;
  return jsonb_build_array(jsonb_build_object('pfad', pg_temp.pfad(n), 'sha256', repeat('a', 64), 'art', art));
end $f$;
grant execute on function pg_temp.beleg(int, text) to authenticated;
create function pg_temp.stand(n text) returns text language sql as $$
  select (budget, ausgegeben, rest)::text from public.projekte_stand where id = pg_temp.w(n) $$;
grant execute on function pg_temp.stand(text) to authenticated;

-- ---------- Rechte ----------
select table_privs_are('public', t, 'anon', array[]::text[], 'anon ohne Rechte auf ' || t) from unnest(array['projekt_ausgaben', 'projekt_erhoehungen', 'projekte_stand']) t;
select table_privs_are('public', t, 'authenticated', array['SELECT'], 'nur lesen: ' || t) from unnest(array['projekt_ausgaben', 'projekt_erhoehungen', 'projekte_stand']) t;
select ok(not has_table_privilege('service_role', 'public.' || t, p), 'service_role ohne ' || p || ' auf ' || t)
  from unnest(array['projekt_ausgaben', 'projekt_erhoehungen']) t, unnest(array['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) p;
select is((select count(*)::int from pg_policies where schemaname = 'public' and tablename in ('projekt_ausgaben', 'projekt_erhoehungen') and cmd <> 'SELECT'), 0, 'keine Schreib-Policies');
select function_privs_are('public', f, a, 'anon', array[]::text[], 'anon ohne ' || f)
  from (values ('projekt_zuordnen', array['uuid', 'uuid', 'bigint']), ('projekt_loesen', array['uuid', 'text']),
               ('projekt_umgesetzt', array['uuid', 'date', 'text']),
               ('projekt_erhoehen', array['uuid', 'bigint', 'date', 'text', 'integer', 'integer', 'integer', 'boolean', 'text']),
               ('projekt_erhoehung_loeschen', array['uuid']), ('projekt_binden', array['uuid']), ('projekt_abrechnen', array['uuid', 'date', 'text']),
               ('projekt_abrechnung_zuruecknehmen', array['uuid', 'text']), ('mittelverwendung', array['integer'])) x(f, a);
select ok(not has_function_privilege('authenticated', f, 'EXECUTE'), 'nicht aufrufbar: ' || f)
  from unnest(array['intern.projekt_ausgabe_pruefen()', 'intern.projekt_ausgabe_unveraenderlich()', 'intern.storno_projekt_pruefen()',
                    'intern.projekt_erhoehung_pruefen()', 'intern.projekt_kassenwart()',
                    'intern.erhoehung_beschluss_pruefen(public.projekt_erhoehungen)']) f;

-- ---------- Vorbereitung: Wünsche beschließen (Schriftwart), Buchungen (Kassenwart) ----------
select pg_temp.als('00000000-0000-4000-8000-000000000004');
insert into ids values ('bewegung', public.foerderwunsch_speichern(null, 'Bewegungsbaustelle für die Igelgruppe', '', 'material', 'kita', intern.heute() - 35, 85000));
select public.foerderwunsch_beschluss(pg_temp.w('bewegung'), 'beschlossen', intern.heute() - 30, 'sitzung', 2, 1, 0, false, 80000, 'Protokoll, TOP 4');
insert into ids values ('leseecke', public.foerderwunsch_speichern(null, 'Zuschuss Leseecke', '', 'weiterleitung', 'verein', intern.heute() - 35, 70000));
select public.foerderwunsch_beschluss(pg_temp.w('leseecke'), 'beschlossen', intern.heute() - 30, 'umlauf', 3, 0, 0, false, 70000);
insert into ids values ('ausflug', public.foerderwunsch_speichern(null, 'Ausflug zum Wildpark', '', 'projekt', 'kita', intern.heute() - 35, 60000));
select public.foerderwunsch_beschluss(pg_temp.w('ausflug'), 'beschlossen', intern.heute() - 30, 'sitzung', 3, 0, 0, false, 60000);
insert into ids values ('offen', public.foerderwunsch_speichern(null, 'Sommerfest', '', 'projekt', 'verein', intern.heute() - 5, 25000));

reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000003');
insert into ids values ('vorher', public.buchen(intern.heute() - 31, (select giro from k), -5000, (select kita from k), 'Spielzeugkiste', 'vor dem Beschluss', pg_temp.beleg(1)));
insert into ids values ('matten', public.buchen(intern.heute() - 20, (select giro from k), -21400, (select kita from k), 'Spielzeugkiste', 'Matten', pg_temp.beleg(2)));
insert into ids values ('schaum', public.buchen(intern.heute() - 10, (select giro from k), -54990, (select kita from k), 'Turnhallen-Bedarf', 'Schaumstoff', pg_temp.beleg(3)));
insert into ids values ('bezug', public.buchen(intern.heute() - 5, (select giro from k), -5840, (select kita from k), 'Spielzeugkiste', 'Bezüge', pg_temp.beleg(7)));
insert into ids values ('einkauf', public.buchen(intern.heute() - 5, (select giro from k), -1840, (select einkauf from k), 'Markt', 'Zutaten', pg_temp.beleg(4)));
insert into ids values ('gebuehr', public.buchen(intern.heute() - 5, (select giro from k), -820, (select gebuehr from k), 'Bank', 'Kontoführung', pg_temp.beleg(5)));
insert into ids values ('am_tag', public.buchen(intern.heute() - 30, (select giro from k), -1000, (select kita from k), 'Spielzeugkiste', 'am Tag des Beschlusses', pg_temp.beleg(10)));
insert into ids values ('bus', public.buchen(intern.heute() - 4, (select giro from k), -3000, (select zweckbetrieb from k), 'Busunternehmen', 'Bus zum Wildpark', pg_temp.beleg(11)));
insert into ids values ('weiter', public.buchen(intern.heute() - 15, (select giro from k), -70000, (select weiter from k), 'Träger der Kita', 'Zuschuss Leseecke', pg_temp.beleg(6)));

-- ---------- Zuordnen nur Kassenwart (F57) ----------
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000001');
select throws_ok($$ select public.projekt_zuordnen(pg_temp.w('bewegung'), pg_temp.w('matten'), 21400) $$, '42501', 'Das macht der Kassenwart.', 'Vorsitz ordnet nicht zu');
select throws_ok($$ insert into public.projekt_ausgaben (wunsch_id, buchung_id, betrag, zugeordnet_von_mitglied)
  values (pg_temp.w('bewegung'), pg_temp.w('matten'), 100, '10000000-0000-4000-8000-000000000001') $$, '42501', null, 'kein direktes Schreiben');

reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select throws_ok($$ select public.projekt_zuordnen(pg_temp.w('offen'), pg_temp.w('matten'), 1000) $$, '23514', 'Zuordnen nur im Projekt vor dem Abrechnen.', 'nur beschlossene Wünsche');
select throws_ok($$ select public.projekt_zuordnen(pg_temp.w('bewegung'), pg_temp.w('vorher'), 1000) $$, '23514', 'Die Ausgabe liegt vor dem Beschluss.', 'nicht vor dem Beschluss');
select throws_ok($$ select public.projekt_zuordnen(pg_temp.w('bewegung'), pg_temp.w('einkauf'), 1000) $$,
  '23514', 'Fördermittel nur für den ideellen Bereich oder den Zweckbetrieb (§ 3 Abs. 2).', 'nicht im wirtschaftlichen Geschäftsbetrieb');
select throws_ok($$ select public.projekt_zuordnen(pg_temp.w('bewegung'), pg_temp.w('matten'), 21401) $$,
  '23514', 'Höchstens der noch keinem Projekt zugeordnete Teil der Ausgabe.', 'nicht mehr als die Ausgabe');
insert into ids values ('z1', public.projekt_zuordnen(pg_temp.w('bewegung'), pg_temp.w('matten'), 21400));
select is((select zugeordnet_von_mitglied from public.projekt_ausgaben where id = pg_temp.w('z1')), '10000000-0000-4000-8000-000000000003'::uuid, 'Person aus dem Konto');
select is(pg_temp.stand('bewegung'), '(80000,21400,58600)', 'Budget, ausgegeben, Rest');
select throws_ok($$ select public.projekt_zuordnen(pg_temp.w('leseecke'), pg_temp.w('matten'), 100) $$,
  '23514', 'Höchstens der noch keinem Projekt zugeordnete Teil der Ausgabe.', 'Ausgabe schon ganz beim anderen Projekt');

-- ---------- Zweckbindung aus dem Projekt (F59) ----------
insert into ids values ('bindung', public.projekt_binden(pg_temp.w('bewegung')));
select is((select (art, betrag, seit, verfahren)::text from public.zweckbindungen where id = pg_temp.w('bindung')),
  ('beschluss', 58600, intern.heute() - 30, 'sitzung')::text, 'Bindung über den Rest, mit dem Beschluss');
select is((select zweckbindung_id from public.foerderwuensche where id = pg_temp.w('bewegung')), pg_temp.w('bindung'), 'mit dem Projekt verknüpft');
select throws_ok($$ select public.projekt_binden(pg_temp.w('bewegung')) $$, '23514', 'Ein Projekt hat höchstens eine offene Zweckbindung aus dem Beschluss.', 'eine Bindung je Projekt');
insert into ids values ('z2', public.projekt_zuordnen(pg_temp.w('bewegung'), pg_temp.w('schaum'), 54990));
select isnt((select verwendung_id from public.projekt_ausgaben where id = pg_temp.w('z2')), null, 'Verwendung automatisch angelegt');
select is((select rest from public.zweckbindungen_stand where id = pg_temp.w('bindung')), 3610::bigint, 'Rest der Bindung sinkt mit');

-- ---------- Budget überschritten nur mit Erhöhung (F58) ----------
select throws_ok($$ select public.projekt_zuordnen(pg_temp.w('bewegung'), pg_temp.w('bezug'), 5840) $$,
  '23514', 'Budget überschritten – mehr als beschlossen nur mit einem Beschluss zur Erhöhung.', 'nicht über das Budget');
insert into ids values ('z3', public.projekt_zuordnen(pg_temp.w('bewegung'), pg_temp.w('bezug'), 3610));
select is(pg_temp.stand('bewegung'), '(80000,80000,0)', 'Teilbetrag bis zum Rest');
select throws_ok($$ select public.projekt_erhoehen(pg_temp.w('bewegung'), 2230, intern.heute() - 2, 'sitzung', 1, 1, 0, false) $$,
  '23514', 'Kein Beschluss: einfache Mehrheit der gültigen Stimmen, bei Gleichheit der Stichentscheid (§ 7 Abs. 5).', 'Erhöhung nur mit Mehrheit');
select throws_ok($$ select public.projekt_erhoehen(pg_temp.w('bewegung'), 2230, intern.heute() - 2, 'umlauf', 2) $$,
  '23514', 'Umlaufbeschluss nur mit Zustimmung aller Vorstandsmitglieder (§ 7 Abs. 7).', 'Umlauf mit allen');
select throws_ok($$ select public.projekt_erhoehen(pg_temp.w('bewegung'), 2230, intern.heute() - 2, 'sitzung', 1, 0, 3) $$,
  '23514', 'Mehr Stimmen als Vorstandsmitglieder.', 'nicht mehr Stimmen als Vorstand');
select throws_ok($$ select public.projekt_erhoehen(pg_temp.w('bewegung'), 2230, intern.heute() - 31, 'sitzung', 3) $$,
  '23514', 'Die Erhöhung liegt zwischen dem ersten Beschluss und heute.', 'nicht vor dem ersten Beschluss');
insert into ids values ('erh', public.projekt_erhoehen(pg_temp.w('bewegung'), 2230, intern.heute() - 2, 'sitzung', 2, 1, 0, false, 'Protokoll, TOP 2'));
select is(pg_temp.stand('bewegung'), '(82230,80000,2230)', 'Budget mit Erhöhung');
select lives_ok($$ select public.projekt_zuordnen(pg_temp.w('bewegung'), pg_temp.w('bezug'), 2230) $$, 'nach der Erhöhung zuordnen');
select throws_ok($$ select public.projekt_erhoehung_loeschen(pg_temp.w('erh')) $$,
  '23514', 'Ohne diese Erhöhung wären die zugeordneten Ausgaben höher als das Budget.', 'Erhöhung bleibt, solange sie gebraucht wird');
select throws_ok($$ update public.projekt_erhoehungen set betrag = 1 $$, '42501', null, 'Erhöhung nicht änderbar');

-- ---------- Beschluss nicht mehr korrigierbar ----------
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000004');
select throws_ok($$ select public.foerderwunsch_beschluss(pg_temp.w('bewegung'), 'beschlossen', intern.heute() - 30, 'sitzung', 2, 1, 0, false, 90000) $$,
  '23514', 'Der Beschluss lässt sich nicht mehr korrigieren – das Projekt hat schon Ausgaben, Erhöhungen oder eine Zweckbindung.', 'Beschluss fest mit Ausgaben');

-- ---------- Storno erst nach dem Lösen, Lösen mit Verwendung ----------
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select throws_ok($$ select public.buchung_stornieren(pg_temp.w('bezug'), 'falsch') $$, '23514', 'Diese Ausgabe gehört zu einem Projekt – erst die Zuordnung lösen.', 'Storno erst nach dem Lösen');
select throws_ok($$ update public.projekt_ausgaben set betrag = 1 where id = pg_temp.w('z1') $$, '42501', null, 'Zuordnung nicht änderbar');
select lives_ok($$ select public.projekt_loesen((select id from public.projekt_ausgaben where buchung_id = pg_temp.w('bezug') and verwendung_id is not null), 'falsche Rechnung') $$, 'lösen');
select is((select count(*)::int from public.zweckbindung_verwendungen where buchung_id = pg_temp.w('bezug') and geloest_am is null), 0, 'Verwendung mitgelöst');
select throws_ok($$ select public.projekt_loesen(pg_temp.w('z1'), '') $$, '23514', null, 'Lösen nur mit Grund');

-- ---------- umgesetzt (jedes Vorstandsmitglied) und abrechnen (Kassenwart) ----------
select throws_ok($$ select public.projekt_abrechnen(pg_temp.w('bewegung'), intern.heute(), 'Bericht') $$, '23514', 'Abrechnen lässt sich nur ein umgesetztes Projekt.', 'erst umgesetzt');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000004');
select throws_ok($$ select public.projekt_umgesetzt(pg_temp.w('bewegung'), intern.heute() + 1) $$, '23514', 'Der Tag der Umsetzung liegt in der Zukunft.', 'nicht in der Zukunft');
select lives_ok($$ select public.projekt_umgesetzt(pg_temp.w('bewegung'), intern.heute() - 1, 'Baustelle aufgebaut') $$, 'Schriftwart meldet umgesetzt');
select is((select (stand, umgesetzt_von_mitglied)::text from public.foerderwuensche where id = pg_temp.w('bewegung')),
  ('umgesetzt', '10000000-0000-4000-8000-000000000004')::text, 'umgesetzt mit Person');
select throws_ok($$ select public.projekt_abrechnen(pg_temp.w('bewegung'), intern.heute(), 'Bericht') $$, '42501', 'Das macht der Kassenwart.', 'Schriftwart rechnet nicht ab');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000003');
insert into ids values ('z4', public.projekt_zuordnen(pg_temp.w('bewegung'), pg_temp.w('bezug'), 2230));
-- Beleg freigegeben zurückgezogen (Vier-Augen-Ablauf aus K3 hier abgekürzt)
reset role;
set local session_replication_role = replica;
update public.belege set rueckzug_grund = 'falsche Datei', rueckzug_beantragt_am = now(), rueckzug_beantragt_von = '10000000-0000-4000-8000-000000000003',
  rueckzug_freigegeben_am = now(), rueckzug_freigegeben_von = '10000000-0000-4000-8000-000000000001' where buchung_id = pg_temp.w('bezug');
set local session_replication_role = origin;
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select throws_ok($$ select public.projekt_abrechnen(pg_temp.w('bewegung'), intern.heute(), 'Bericht') $$, '23514', 'Zum Abrechnen braucht jede Ausgabe einen Beleg.', 'Prüfliste: Belege');
select public.beleg_anhaengen(pg_temp.w('bezug'), (pg_temp.beleg(9) -> 0 ->> 'pfad'), repeat('a', 64));
select throws_ok($$ select public.projekt_abrechnen(pg_temp.w('bewegung'), intern.heute(), ' ') $$, '23514', null, 'Kurzbericht nötig');
select lives_ok($$ select public.projekt_abrechnen(pg_temp.w('bewegung'), intern.heute(), 'Bewegungsbaustelle aufgebaut.') $$, 'abrechnen');
select is((select aufloesung_grund from public.zweckbindungen where id = pg_temp.w('bindung')), 'erfuellt', 'Zweckbindung aufgelöst, Rest frei');
select throws_ok($$ select public.projekt_zuordnen(pg_temp.w('bewegung'), pg_temp.w('gebuehr'), 100) $$, '23514', 'Zuordnen nur im Projekt vor dem Abrechnen.', 'nach dem Abrechnen nichts mehr');
select throws_ok($$ select public.projekt_loesen(pg_temp.w('z1'), 'zu spät') $$, '42501', null, 'nach dem Abrechnen nicht lösen');
select throws_ok($$ select public.projekt_abrechnung_zuruecknehmen(pg_temp.w('bewegung'), 'Fehler') $$,
  '42501', 'Die Abrechnung nimmt ein anderes Vorstandsmitglied zurück.', 'nicht durch dieselbe Person (F60)');

-- ---------- zurücknehmen (F60) ----------
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000005');
select throws_ok($$ select public.projekt_abrechnung_zuruecknehmen(pg_temp.w('bewegung'), 'Fehler') $$, '42501', null, 'Mitglied ohne Amt nicht');
select throws_ok(x.sql, '42501', null, 'Mitglied ohne Amt: ' || x.name) from (values
  ('umgesetzt', $$ select public.projekt_umgesetzt(pg_temp.w('ausflug'), intern.heute()) $$),
  ('erhöhen', $$ select public.projekt_erhoehen(pg_temp.w('ausflug'), 100, intern.heute(), 'sitzung', 3) $$),
  ('Erhöhung löschen', $$ select public.projekt_erhoehung_loeschen(pg_temp.w('erh')) $$),
  ('zuordnen', $$ select public.projekt_zuordnen(pg_temp.w('ausflug'), pg_temp.w('gebuehr'), 100) $$),
  ('binden', $$ select public.projekt_binden(pg_temp.w('ausflug')) $$),
  ('abrechnen', $$ select public.projekt_abrechnen(pg_temp.w('ausflug'), intern.heute(), 'X') $$)) x(name, sql);
select is((select count(*)::int from public.projekt_ausgaben), 0, 'Mitglied ohne Amt sieht keine Ausgaben');
select is((select count(*)::int from public.projekt_erhoehungen), 0, 'keine Erhöhungen');
select is((select count(*)::int from public.projekte_stand), 0, 'keinen Stand (Sicht mit den Rechten der lesenden Person)');
select is((select count(*)::int from public.audit_log where tabelle in ('projekt_ausgaben', 'projekt_erhoehungen')), 0, 'kein Protokoll');
select throws_ok($$ select public.mittelverwendung(extract(year from intern.heute())::int) $$, '42501', null, 'Mitglied ohne Amt: keine Mittelverwendung');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000001');
select throws_ok($$ select public.projekt_abrechnung_zuruecknehmen(pg_temp.w('bewegung'), ' ') $$, '23514', null, 'nur mit Grund');
select lives_ok($$ select public.projekt_abrechnung_zuruecknehmen(pg_temp.w('bewegung'), 'Rechnung fehlte') $$, 'Vorsitz nimmt zurück');
select is((select (stand, abgerechnet_am, ruecknahme_grund, ruecknahme_von_mitglied)::text from public.foerderwuensche where id = pg_temp.w('bewegung')),
  ('umgesetzt', null, 'Rechnung fehlte', '10000000-0000-4000-8000-000000000001')::text, 'wieder umgesetzt, Grund und Person');

-- ---------- Weiterleitung: nur mit Verwendungsbestätigung (F56) ----------
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select public.projekt_zuordnen(pg_temp.w('leseecke'), pg_temp.w('weiter'), 70000);
select public.projekt_umgesetzt(pg_temp.w('leseecke'), intern.heute() - 3, 'Leseecke eingerichtet');
select throws_ok($$ select public.projekt_abrechnen(pg_temp.w('leseecke'), intern.heute(), 'Leseecke eingerichtet.') $$,
  '23514', 'Zum Abrechnen einer Weiterleitung fehlt die Verwendungsbestätigung des Trägers (§ 2 Abs. 2 a).', 'Weiterleitung ohne Bestätigung');
select public.beleg_anhaengen(pg_temp.w('weiter'), (pg_temp.beleg(8) -> 0 ->> 'pfad'), repeat('a', 64), 'verwendungsbestaetigung');
select lives_ok($$ select public.projekt_abrechnen(pg_temp.w('leseecke'), intern.heute(), 'Leseecke eingerichtet.') $$, 'mit Bestätigung abrechnen');

-- ---------- Ausflug: Zweckbetrieb, am Tag des Beschlusses, Erhöhungen mit Stichentscheid und Enthaltungen ----------
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select lives_ok($$ select public.projekt_zuordnen(pg_temp.w('ausflug'), pg_temp.w('am_tag'), 1000) $$, 'Ausgabe am Tag des Beschlusses');
select lives_ok($$ select public.projekt_zuordnen(pg_temp.w('ausflug'), pg_temp.w('bus'), 3000) $$, 'Ausgabe im Zweckbetrieb (§ 3 Abs. 2)');
select lives_ok($$ select public.projekt_erhoehen(pg_temp.w('ausflug'), 100, intern.heute() - 30, 'sitzung', 1, 1, 0, true) $$, 'Erhöhung am Tag des ersten Beschlusses, Stichentscheid');
select lives_ok($$ select public.projekt_erhoehen(pg_temp.w('ausflug'), 100, intern.heute() - 1, 'sitzung', 1, 0, 2) $$, 'Enthaltungen zählen nicht');

-- ---------- Mittelverwendung; Schriftwart liest und trägt Erhöhungen ein (jedes Vorstandsmitglied) ----------
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000004');
select ok((select count(*) from public.projekt_ausgaben) > 0, 'Schriftwart liest Ausgaben');
select ok((select count(*) from public.projekt_erhoehungen) > 0, 'Schriftwart liest Erhöhungen');
insert into ids values ('erh2', public.projekt_erhoehen(pg_temp.w('ausflug'), 5000, intern.heute() - 1, 'umlauf', 3));
select is((select erfasst_von_mitglied from public.projekt_erhoehungen where id = pg_temp.w('erh2')), '10000000-0000-4000-8000-000000000004'::uuid, 'Erhöhung mit Person');
select lives_ok($$ select public.projekt_erhoehung_loeschen(pg_temp.w('erh2')) $$, 'Fehleingabe löschen');
select is(pg_temp.stand('ausflug'), '(60200,4000,56200)', 'Budget ohne die gelöschte Erhöhung');
select ok((select count(*) from public.audit_log where tabelle = 'projekt_erhoehungen') >= 2, 'Erhöhungen im Änderungsprotokoll');
select is((public.mittelverwendung(extract(year from intern.heute())::int) -> 'kategorien')::text, '{"projekt": 4000, "material": 80850, "weiterleitung": 70000}', 'Summen je Kategorie')
  where extract(month from intern.heute()) > 2;
select is((public.mittelverwendung(extract(year from intern.heute())::int) ->> 'ideell')::bigint - (public.mittelverwendung(extract(year from intern.heute())::int) ->> 'ideell_projekte')::bigint, 5000::bigint + 820 + (5840 - 2230 - 2230),
  'ohne Projekt: übrige Ausgaben des ideellen Bereichs') where extract(month from intern.heute()) > 2;
select is(jsonb_array_length(public.mittelverwendung(extract(year from intern.heute())::int) -> 'projekte'), 3, 'drei Projekte, auch laufend ohne Ausgaben') where extract(month from intern.heute()) > 2;

-- ---------- Sperre abgeschlossener Jahre ----------
reset role;
create or replace function intern.jahr_gesperrt(j int) returns boolean language sql stable as $$ select true $$;
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select throws_ok($$ select public.projekt_loesen(pg_temp.w('z1'), 'Jahr zu') $$, '42501', null, 'im abgeschlossenen Jahr nicht lösen');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000004');
select throws_ok($$ select public.projekt_abrechnung_zuruecknehmen(pg_temp.w('leseecke'), 'Jahr zu') $$,
  '23514', 'Das Geschäftsjahr der Abrechnung ist abgeschlossen.', 'Rücknahme nur im offenen Jahr');

-- ---------- Administrator liest ----------
reset role;
select pg_temp.als('00000000-0000-4000-8000-0000000000a1');
select ok((select count(*) from public.projekt_ausgaben) > 0, 'Administrator liest Ausgaben');
select ok((select count(*) from public.audit_log where tabelle = 'projekt_ausgaben') > 0, 'Änderungsprotokoll');
select throws_ok($$ select public.projekt_umgesetzt(pg_temp.w('bewegung'), intern.heute()) $$, '42501', null, 'Administrator ohne Amt schreibt nicht');

reset role;
set local role anon;
select throws_ok('select * from public.' || t, '42501', null, 'anon liest nicht: ' || t) from unnest(array['projekt_ausgaben', 'projekt_erhoehungen', 'projekte_stand']) t;

reset role;
select * from finish();
rollback;
