-- S2a (ADR 0025): Zuwendungsbestätigungen – Bescheide als Verlauf (gültig 5 bzw. 3 Jahre, korrigieren nur ohne
-- Bestätigung); Bestätigung nur mit vollständiger Anschrift, nicht stornierte Spenden des Spenders ohne Verzicht bzw.
-- Beiträge des verknüpften Mitglieds, ein Kalenderjahr, Art aus den Posten, lückenlose Nummer je Ausstellungsjahr,
-- Doppel aus der Datenbank, jede Zuwendung auf höchstens einer gültigen Bestätigung; Storno mit Grund; bestätigte
-- Spenden und Zahlungen nicht stornierbar; unveränderlich; schreiben nur Kassenwart, lesen Vorstand und Administrator.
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
  ('00000000-0000-4000-8000-000000000006', 'ohne.mitglied@example.org'),
  ('00000000-0000-4000-8000-0000000000a1', 'admin@example.org');
insert into public.mitglieder (id, art, vorname, nachname, eingetreten_am) values
  ('10000000-0000-4000-8000-000000000001', 'natuerlich', 'Anna', 'Beispiel', '2020-01-01'),
  ('10000000-0000-4000-8000-000000000002', 'natuerlich', 'Ben', 'Muster', '2020-01-01'),
  ('10000000-0000-4000-8000-000000000003', 'natuerlich', 'Carla', 'Kasse', '2020-01-01'),
  ('10000000-0000-4000-8000-000000000004', 'natuerlich', 'David', 'Schreiber', '2020-01-01');
insert into public.mitglieder (id, art, vorname, nachname, strasse, plz, ort, eingetreten_am) values
  ('10000000-0000-4000-8000-000000000005', 'natuerlich', 'Emil', 'Regenbogen', 'Regenbogenweg 7', '27793', 'Wildeshausen', '2020-01-01');
insert into public.profile (user_id, mitglied_id) values
  ('00000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001'),
  ('00000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000002'),
  ('00000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000003'),
  ('00000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000004'),
  ('00000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000005');
insert into public.administratoren (user_id) values ('00000000-0000-4000-8000-0000000000a1');
insert into public.aemter (mitglied_id, amt, von) values
  ('10000000-0000-4000-8000-000000000001', 'vorsitz', '2020-01-01'),
  ('10000000-0000-4000-8000-000000000002', 'stv_vorsitz', '2020-01-01'),
  ('10000000-0000-4000-8000-000000000003', 'kassenwart', '2020-01-01'),
  ('10000000-0000-4000-8000-000000000004', 'schriftwart', '2020-01-01');

-- Jahre: b = Vorjahr (Kasse ab 1. 1.), c = laufendes Jahr; alle Zuwendungen im laufenden Jahr am 1. 1.
create temp table j as select extract(year from intern.heute())::int - 1 as b, extract(year from intern.heute())::int as c;
grant select on j to authenticated;
update public.konten set anfangsbestand = 100000, stichtag = make_date((select b from j), 1, 1), eingerichtet_am = now();
create temp table k as select (select id from public.konten where art = 'giro') as giro, (select id from public.konten where art = 'bar') as bar,
  (select id from public.kategorien where name = 'Spenden') as spenden;
grant select on k to authenticated;
create temp table ids (name text primary key, id uuid);
grant all on ids to authenticated;
create function pg_temp.id(n text) returns uuid language sql as $$ select id from ids where name = n $$;
grant execute on function pg_temp.id(text) to authenticated;
create function pg_temp.neujahr() returns date language sql as $$ select make_date((select c from j), 1, 1) $$;
grant execute on function pg_temp.neujahr() to authenticated;

-- Beiträge: Sollstellungen für Emil und Ben
insert into public.sollstellungen (id, mitglied_id, beitragsjahr_beginn, faellig_am, einzug_am, betrag)
  select x.id::uuid, x.m::uuid, make_date(c, 1, 1), make_date(c, 1, 1), intern.einzug_am(make_date(c, 1, 1), 1),
         intern.sollbetrag(0, intern.mindestbeitrag_am(make_date(c, 1, 1)), null, null)
    from j, (values ('30000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000005'),
                    ('30000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000002')) x (id, m);
create temp table soll as select betrag::bigint from public.sollstellungen limit 1;
grant select on soll to authenticated;

-- ---------- Rechte ----------
select table_privs_are('public', t, 'anon', array[]::text[], 'anon ohne Rechte auf ' || t)
  from unnest(array['steuerbescheide', 'zuwendungsbestaetigungen', 'zuwendungsbestaetigung_posten']) t;
select table_privs_are('public', t, 'authenticated', array['SELECT'], 'nur lesen: ' || t)
  from unnest(array['steuerbescheide', 'zuwendungsbestaetigungen', 'zuwendungsbestaetigung_posten']) t;
select ok(not has_table_privilege('service_role', 'public.' || t, p), 'service_role ohne ' || p || ' auf ' || t)
  from unnest(array['steuerbescheide', 'zuwendungsbestaetigungen', 'zuwendungsbestaetigung_posten']) t, unnest(array['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) p;
select table_privs_are('intern', 'bestaetigung_nummern', r, array[]::text[], 'Zähler ohne Rechte für ' || r)
  from unnest(array['anon', 'authenticated', 'service_role']) r;
select ok(not has_function_privilege('anon', f, 'execute'), 'anon darf nicht: ' || f)
  from unnest(array['public.steuerbescheid_erfassen(text, text, text, date, text, text, text)',
                    'public.steuerbescheid_korrigieren(uuid, text, text, text, date, text, text, text)',
                    'public.bestaetigung_erstellen(uuid, uuid[], uuid[], date, text)', 'public.bestaetigung_stornieren(uuid, text)',
                    'intern.bestaetigung_erstellen(uuid, uuid[], uuid[], date, text)']) f;
select ok(not has_function_privilege('authenticated', f, 'execute'), 'Hilfsfunktion nicht direkt: ' || f)
  from unnest(array['intern.bestaetigt_durch(uuid, uuid)', 'intern.bescheid_gueltig_bis(text, date)']) f;
select policies_are('public', 'steuerbescheide', array['steuerbescheide_lesen'], 'steuerbescheide: nur lesen');
select policies_are('public', 'zuwendungsbestaetigungen', array['zuwendungsbestaetigungen_lesen'], 'zuwendungsbestaetigungen: nur lesen');
select policies_are('public', 'zuwendungsbestaetigung_posten', array['zuwendungsbestaetigung_posten_lesen'], 'posten: nur lesen');
select is(intern.bescheid_gueltig_bis('freistellung', '2025-02-28'), '2030-02-28'::date, 'Freistellungsbescheid: 5 Jahre');
select is(intern.bescheid_gueltig_bis('feststellung', '2024-02-29'), '2027-02-28'::date, 'Feststellung: 3 Jahre');

-- ---------- Zuwendungen ----------
select pg_temp.als('00000000-0000-4000-8000-000000000003');
insert into ids values ('e1', public.buchen(pg_temp.neujahr(), (select giro from k), 20000, (select spenden from k), 'Sammelüberweisung', 'Spenden'));
insert into ids values ('e2', public.buchen(pg_temp.neujahr(), (select giro from k), 5000, (select spenden from k), 'Emil Regenbogen', 'Spende'));
insert into ids values ('e3', public.buchen(pg_temp.neujahr(), (select bar from k), 3000, (select spenden from k), 'Spendendose', 'Sommerfest'));
insert into ids values ('alt', public.buchen(make_date((select b from j), 11, 1), (select giro from k), 10000, (select spenden from k), 'Holger Beispiel', 'Spende'));
insert into ids values ('emil', public.spender_anlegen('10000000-0000-4000-8000-000000000005'));
insert into ids values ('holger', public.spender_anlegen(null, 'natuerlich', 'Holger', 'Beispiel', null, 'Lindenweg 3', '27793', 'Wildeshausen'));
insert into ids values ('autohaus', public.spender_anlegen(null, 'juristisch', null, null, 'Autohaus Beispiel GmbH'));
insert into ids values ('g1', public.spende_erfassen('geld', pg_temp.id('emil'), pg_temp.id('e1'), 5000));
insert into ids values ('g2', public.spende_erfassen('geld', pg_temp.id('holger'), pg_temp.id('e1'), 15000));
insert into ids values ('g3', public.spende_erfassen('geld', pg_temp.id('emil'), pg_temp.id('e2'), 5000));
insert into ids values ('verzicht', public.spende_erfassen('geld', pg_temp.id('holger'), pg_temp.id('e3'), 1000, null, null, null, null, null, null, true));
insert into ids values ('auto', public.spende_erfassen('geld', pg_temp.id('autohaus'), pg_temp.id('e3'), 1500));
insert into ids values ('anonym', public.spende_erfassen('geld', null, pg_temp.id('e3'), 500));
insert into ids values ('h-alt', public.spende_erfassen('geld', pg_temp.id('holger'), pg_temp.id('alt'), 10000));
insert into ids values ('sach', public.spende_erfassen('sach', pg_temp.id('holger'), null, 25000, pg_temp.neujahr(), 'Bobbycar (neuwertig)', 'rechnung', 'privat', 'Rechnung vom Kauf'));
insert into public.zahlungen (sollstellung_id, eingang_am, betrag, art) values ('30000000-0000-4000-8000-000000000005', pg_temp.neujahr(), (select betrag from soll), 'ueberweisung');
insert into ids values ('z-emil', (select id from public.zahlungen where mitglied_id = '10000000-0000-4000-8000-000000000005'));
insert into public.zahlungen (sollstellung_id, eingang_am, betrag, art) values ('30000000-0000-4000-8000-000000000002', pg_temp.neujahr(), (select betrag from soll), 'bar');
insert into ids values ('z-ben', (select id from public.zahlungen where mitglied_id = '10000000-0000-4000-8000-000000000002'));

-- ---------- Bescheide ----------
select throws_ok($$ select public.bestaetigung_erstellen(pg_temp.id('emil'), array[pg_temp.id('g1')]) $$, '23514', null, 'ohne Bescheid keine Bestätigung');
insert into ids values ('alt-bescheid', public.steuerbescheid_erfassen('feststellung', 'Finanzamt Beispielstadt', '00/000/00000',
  (intern.heute() - interval '3 years 1 day')::date, '2020', null, 'Wildeshausen'));
select results_eq($$ select veranlagungszeitraum, zweck from public.steuerbescheide where id = pg_temp.id('alt-bescheid') $$,
                  $$ values (null::text, 'der Erziehung und Bildung (§ 52 Abs. 2 Satz 1 Nr. 7 AO)'::text) $$, 'Feststellung ohne Zeitraum, Zweck vorbelegt');
select throws_ok($$ select public.bestaetigung_erstellen(pg_temp.id('emil'), array[pg_temp.id('g1')]) $$, '23514',
                 'Kein gültiger Bescheid am Ausstellungstag (§ 63 Abs. 5 AO) – bitte den aktuellen Bescheid erfassen.', 'Feststellung älter als 3 Jahre');
select lives_ok($$ select public.steuerbescheid_korrigieren(pg_temp.id('alt-bescheid'), 'feststellung', 'Finanzamt Beispielstadt', '00/000/00001',
                   (intern.heute() - interval '3 years 1 day')::date, null, null, 'Wildeshausen') $$, 'korrigieren ohne Bestätigung');
select throws_ok($$ select public.steuerbescheid_erfassen('freistellung', 'Finanzamt Beispielstadt', '00/000/00000', intern.heute() + 1, '2025') $$,
                 '23514', 'Der Bescheid liegt in der Zukunft.', 'nicht in der Zukunft');
select throws_ok($$ select public.steuerbescheid_erfassen('freistellung', 'Finanzamt Beispielstadt', '00/000/00000', intern.heute(), null, null, 'Wildeshausen') $$,
                 '23514', null, 'Freistellungsbescheid mit Veranlagungszeitraum');
select throws_ok($$ select public.steuerbescheid_erfassen('freistellung', 'Finanzamt Beispielstadt', null, intern.heute(), '2025', null, 'Wildeshausen') $$,
                 '23502', null, 'Steuernummer nötig');
insert into ids values ('bescheid', public.steuerbescheid_erfassen('freistellung', ' Finanzamt Beispielstadt ', '00/000/00000',
  make_date((select b from j), 6, 1), '2024', null, 'Wildeshausen'));
select is((select finanzamt from public.steuerbescheide where id = pg_temp.id('bescheid')), 'Finanzamt Beispielstadt', 'getrimmt');

-- ---------- Erstellen ----------
insert into ids values ('b-g1', public.bestaetigung_erstellen(pg_temp.id('emil'), array[pg_temp.id('g1')]));
select results_eq($$ select nummer, art, jahr::int, betrag, ausgestellt_am, unterzeichner_amt, unterzeichner_mitglied, bescheid_id, muster
                       from public.zuwendungsbestaetigungen where id = pg_temp.id('b-g1') $$,
                  $$ values ((select c from j) || '-001', 'einzel', (select c from j), 5000::bigint, intern.heute(), 'kassenwart',
                             '10000000-0000-4000-8000-000000000003'::uuid, pg_temp.id('bescheid'), 'bmf-2013-11-07') $$, 'Einzelbestätigung mit Nummer');
select results_eq($$ select doppel->'zuwendender'->>'name', doppel->'zuwendender'->>'strasse', doppel->'aussteller'->>'name',
                            doppel->'bescheid'->>'steuernummer', doppel->'bescheid'->>'veranlagungszeitraum', doppel->'unterzeichner'->>'name',
                            doppel->'unterzeichner'->>'amt', doppel->>'ort', jsonb_array_length(doppel->'posten'), doppel->'posten'->0->>'art',
                            (doppel->'posten'->0->>'verzicht')::boolean, doppel->'zeitraum'->>'von'
                       from public.zuwendungsbestaetigungen where id = pg_temp.id('b-g1') $$,
                  $$ values ('Emil Regenbogen', 'Regenbogenweg 7', 'Förderverein Sternschnuppe Wildeshausen', '00/000/00000', '2024', 'Carla Kasse',
                             'kassenwart', 'Wildeshausen', 1, 'geld', false, pg_temp.neujahr()::text) $$, 'Doppel mit allen Angaben');
select results_eq($$ select spende_id, zahlung_id, datum, betrag, aktiv from public.zuwendungsbestaetigung_posten where bestaetigung_id = pg_temp.id('b-g1') $$,
                  $$ values (pg_temp.id('g1'), null::uuid, pg_temp.neujahr(), 5000::bigint, true) $$, 'Posten aus der Spende');
select throws_ok($$ select public.bestaetigung_erstellen(pg_temp.id('emil'), array[pg_temp.id('g1')]) $$, '23505', null, 'höchstens eine gültige Bestätigung');
select throws_ok($$ select public.spende_stornieren(pg_temp.id('g1'), 'falsch') $$, '23514',
                 'Diese Zuwendung steht auf der Zuwendungsbestätigung ' || (select c from j) || '-001 – erst die Bestätigung stornieren.', 'bestätigte Spende nicht stornierbar');
select throws_ok($$ select public.steuerbescheid_korrigieren(pg_temp.id('bescheid'), 'freistellung', 'Finanzamt Beispielstadt', '00/000/00002',
                   make_date((select b from j), 6, 1), '2024', null, 'Wildeshausen') $$, '23514', null, 'Bescheid mit Bestätigung nicht korrigierbar');

-- Sammelbestätigung mit Mitgliedsbeitrag (F50), Unterschrift Vorsitz (F49)
insert into ids values ('b-sammel', public.bestaetigung_erstellen(pg_temp.id('emil'), array[pg_temp.id('g3')], array[pg_temp.id('z-emil')], null, 'vorsitz'));
select results_eq($$ select nummer, art, betrag, unterzeichner_mitglied, doppel->'unterzeichner'->>'name', doppel->'zeitraum'->>'bis',
                            (select array_agg(e->>'art' order by e->>'art') from jsonb_array_elements(doppel->'posten') e)
                       from public.zuwendungsbestaetigungen where id = pg_temp.id('b-sammel') $$,
                  $$ values ((select c from j) || '-002', 'sammel', 5000 + (select betrag from soll), '10000000-0000-4000-8000-000000000001'::uuid, 'Anna Beispiel',
                             make_date((select c from j), 12, 31)::text, array['beitrag', 'geld']) $$, 'Sammelbestätigung mit Beitrag, Zeitraum ganzes Jahr');
select throws_ok($$ update public.zahlungen set storniert_am = now(), storno_grund = 'Rücklastschrift' where id = pg_temp.id('z-emil') $$, '23514', null,
                 'bestätigte Zahlung nicht stornierbar (auch keine Rücklastschrift)');

-- Sachzuwendung
insert into ids values ('b-sach', public.bestaetigung_erstellen(pg_temp.id('holger'), array[pg_temp.id('sach')]));
select results_eq($$ select art, betrag, doppel->'sach'->>'gegenstand', doppel->'sach'->>'wertermittlung', doppel->'zuwendender'->>'name'
                       from public.zuwendungsbestaetigungen where id = pg_temp.id('b-sach') $$,
                  $$ values ('sach', 25000::bigint, 'Bobbycar (neuwertig)', 'rechnung', 'Holger Beispiel') $$, 'Sachzuwendung mit Angaben');

-- Ablehnungen
select throws_ok($$ select public.bestaetigung_erstellen(pg_temp.id('autohaus'), array[pg_temp.id('auto')]) $$, '23514',
                 'Für eine Bestätigung braucht der Spender eine vollständige Anschrift.', 'nur mit vollständiger Anschrift');
select throws_ok($$ select public.bestaetigung_erstellen(pg_temp.id('holger'), array[pg_temp.id('verzicht')]) $$, '23514', null, 'nicht bei Verzicht');
select throws_ok($$ select public.bestaetigung_erstellen(pg_temp.id('holger'), array[pg_temp.id('anonym')]) $$, '23514', null, 'keine anonyme Spende');
select throws_ok($$ select public.bestaetigung_erstellen(pg_temp.id('holger'), array[pg_temp.id('g3')]) $$, '23514', null, 'nur Spenden dieses Spenders');
select throws_ok($$ select public.bestaetigung_erstellen(pg_temp.id('emil'), '{}', array[pg_temp.id('z-ben')]) $$, '23514', null, 'nur Beiträge des eigenen Mitglieds');
select throws_ok($$ select public.bestaetigung_erstellen(pg_temp.id('holger'), '{}', array[pg_temp.id('z-emil')]) $$, '23514', null, 'Beiträge nur bei Mitgliedern');
select throws_ok($$ select public.bestaetigung_erstellen(pg_temp.id('holger'), array[pg_temp.id('g2'), pg_temp.id('h-alt')]) $$, '23514',
                 'Eine Bestätigung umfasst nur Zuwendungen eines Kalenderjahres.', 'ein Kalenderjahr');
select throws_ok($$ select public.bestaetigung_erstellen(pg_temp.id('holger'), array[pg_temp.id('g2'), pg_temp.id('g2')]) $$, '23514', 'Jede Zuwendung nur einmal.', 'nicht doppelt');
select throws_ok($$ select public.bestaetigung_erstellen(pg_temp.id('holger')) $$, '23514', null, 'mindestens eine Zuwendung');
select throws_ok($$ select public.bestaetigung_erstellen(pg_temp.id('holger'), array[pg_temp.id('g2')], '{}', intern.heute() + 1) $$, '23514', null, 'nicht in der Zukunft');
select throws_ok($$ select public.bestaetigung_erstellen(pg_temp.id('holger'), array[pg_temp.id('g2')], '{}', pg_temp.neujahr() - 1) $$, '23514',
                 'Das Ausstellungsdatum liegt vor der Zuwendung.', 'nicht vor der Zuwendung');
select throws_ok($$ select public.bestaetigung_erstellen(pg_temp.id('holger'), array[pg_temp.id('h-alt')], '{}', make_date((select b from j), 12, 31)) $$, '23514',
                 'Das Ausstellungsdatum liegt vor dem laufenden Jahr.', 'nicht zurückdatiert in ein Vorjahr');
select throws_ok($$ select public.bestaetigung_erstellen(pg_temp.id('holger'), array[pg_temp.id('g2')], '{}', null, 'schriftwart') $$, '23514', null,
                 'Unterschrift Kassenwart oder Vorsitz');
-- Vorjahr: eigene Bestätigung, Nummer nach dem Ausstellungsjahr
insert into ids values ('b-alt', public.bestaetigung_erstellen(pg_temp.id('holger'), array[pg_temp.id('h-alt')]));
select results_eq($$ select nummer, jahr::int from public.zuwendungsbestaetigungen where id = pg_temp.id('b-alt') $$,
                  $$ values ((select c from j) || '-004', (select b from j)) $$, 'Vorjahr: Jahr der Zuwendung, Nummer des Ausstellungsjahres');

-- ---------- Storno ----------
select throws_ok($$ select public.bestaetigung_stornieren(pg_temp.id('b-g1'), ' ') $$, '23514', 'Bitte einen Grund angeben.', 'Storno mit Grund');
select lives_ok($$ select public.bestaetigung_stornieren(pg_temp.id('b-g1'), ' falsche Anschrift ') $$, 'Kassenwart storniert');
select results_eq($$ select z.storno_grund, z.storniert_von_mitglied, p.aktiv, z.doppel->>'nummer' from public.zuwendungsbestaetigungen z
                       join public.zuwendungsbestaetigung_posten p on p.bestaetigung_id = z.id where z.id = pg_temp.id('b-g1') $$,
                  $$ values ('falsche Anschrift', '10000000-0000-4000-8000-000000000003'::uuid, false, (select c from j) || '-001') $$, 'Posten inaktiv, Doppel bleibt');
select throws_ok($$ select public.bestaetigung_stornieren(pg_temp.id('b-g1'), 'noch einmal') $$, '23514', 'Diese Bestätigung ist schon storniert.', 'nur einmal');
insert into ids values ('b-g1-neu', public.bestaetigung_erstellen(pg_temp.id('emil'), array[pg_temp.id('g1')]));
select is((select nummer from public.zuwendungsbestaetigungen where id = pg_temp.id('b-g1-neu')), (select c from j) || '-005', 'neue Nummer, keine Wiederverwendung');
select is((select array_agg(nummer order by nummer) from public.zuwendungsbestaetigungen),
          (select array_agg((select c from j) || '-00' || n) from generate_series(1, 5) n), 'Nummern lückenlos trotz abgelehnter Versuche');
select lives_ok($$ select public.bestaetigung_stornieren(pg_temp.id('b-sammel'), 'Betrag falsch') $$, 'Sammelbestätigung storniert');
select lives_ok($$ update public.zahlungen set storniert_am = now(), storno_grund = 'doppelt erfasst' where id = pg_temp.id('z-emil') $$, 'danach Zahlung stornierbar');
select lives_ok($$ select public.spende_stornieren(pg_temp.id('g3'), 'falsch zugeordnet') $$, 'danach Spende stornierbar');
select throws_ok($$ select public.bestaetigung_erstellen(pg_temp.id('emil'), array[pg_temp.id('g3')]) $$, '23514', null, 'keine stornierte Spende');
select throws_ok($$ select public.spender_loeschen(pg_temp.id('emil')) $$, '23514', null, 'Spender mit Bestätigung bleibt');
reset role;

-- ---------- Rollen ----------
select pg_temp.als('00000000-0000-4000-8000-000000000001');
select is((select count(*) from public.zuwendungsbestaetigungen), 5::bigint, 'Vorsitz liest Bestätigungen');
select is((select count(*) from public.zuwendungsbestaetigung_posten) > 0 and (select count(*) from public.steuerbescheide) = 2, true, 'Vorsitz liest Posten und Bescheide');
select throws_ok($$ select public.bestaetigung_erstellen(pg_temp.id('holger'), array[pg_temp.id('g2')]) $$, '42501', null, 'Vorsitz erstellt nicht');
select throws_ok($$ select public.bestaetigung_stornieren(pg_temp.id('b-sach'), 'x') $$, '42501', null, 'Vorsitz storniert nicht');
select throws_ok($$ select public.steuerbescheid_erfassen('freistellung', 'Finanzamt Beispielstadt', '00/000/00000', intern.heute(), '2025') $$, '42501', null,
                 'Vorsitz erfasst keinen Bescheid');
select is((select count(*) from public.audit_log where tabelle in ('zuwendungsbestaetigungen', 'zuwendungsbestaetigung_posten', 'steuerbescheide')) > 0, true,
          'Änderungsprotokoll für den Vorstand');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000002');
select is((select count(*) from public.zuwendungsbestaetigungen), 5::bigint, 'stellv. Vorsitz liest');
select throws_ok($$ select public.bestaetigung_erstellen(pg_temp.id('holger'), array[pg_temp.id('g2')]) $$, '42501', null, 'stellv. Vorsitz erstellt nicht');
select throws_ok($$ select public.steuerbescheid_korrigieren(pg_temp.id('alt-bescheid'), 'feststellung', 'Finanzamt Beispielstadt', '00/000/00000', intern.heute() - 1) $$,
                 '42501', null, 'stellv. Vorsitz korrigiert keinen Bescheid');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000004');
select is((select count(*) from public.zuwendungsbestaetigungen), 5::bigint, 'Schriftwart liest');
select throws_ok($$ select public.bestaetigung_erstellen(pg_temp.id('holger'), array[pg_temp.id('g2')]) $$, '42501', null, 'Schriftwart erstellt nicht');
reset role;
select pg_temp.als('00000000-0000-4000-8000-0000000000a1');
select is((select count(*) from public.zuwendungsbestaetigungen), 5::bigint, 'Administrator liest');
select throws_ok($$ select public.bestaetigung_erstellen(pg_temp.id('holger'), array[pg_temp.id('g2')]) $$, '42501', null, 'Administrator erstellt nicht');
select throws_ok($$ select public.bestaetigung_stornieren(pg_temp.id('b-sach'), 'x') $$, '42501', null, 'Administrator storniert nicht');
select throws_ok($$ select public.steuerbescheid_erfassen('freistellung', 'Finanzamt Beispielstadt', '00/000/00000', intern.heute(), '2025', null, 'X') $$, '42501', null,
                 'Administrator erfasst keinen Bescheid');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000005');
select is((select count(*) from public.zuwendungsbestaetigungen) + (select count(*) from public.zuwendungsbestaetigung_posten)
          + (select count(*) from public.steuerbescheide), 0::bigint, 'Mitglied liest nichts, auch nicht die eigene Bestätigung');
select throws_ok($$ select public.bestaetigung_erstellen(pg_temp.id('emil'), array[pg_temp.id('g1')]) $$, '42501', null, 'Mitglied erstellt nicht');
select throws_ok($$ select count(*) from intern.bestaetigung_nummern $$, '42501', null, 'Zähler nicht lesbar');
select throws_ok($$ select public.bestaetigung_stornieren(pg_temp.id('b-sach'), 'x') $$, '42501', null, 'Mitglied storniert nicht');
select throws_ok($$ select public.steuerbescheid_korrigieren(pg_temp.id('alt-bescheid'), 'feststellung', 'Finanzamt Beispielstadt', '00/000/00000', intern.heute() - 1) $$,
                 '42501', null, 'Mitglied korrigiert keinen Bescheid');
select is((select count(*) from public.audit_log where tabelle in ('zuwendungsbestaetigungen', 'zuwendungsbestaetigung_posten', 'steuerbescheide')), 0::bigint,
          'Mitglied sieht kein Protokoll dazu');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000006');
select is((select count(*) from public.zuwendungsbestaetigungen), 0::bigint, 'Konto ohne Mitglied liest nichts');
select throws_ok($$ select public.bestaetigung_stornieren(pg_temp.id('b-sach'), 'x') $$, '42501', null, 'Konto ohne Mitglied storniert nicht');
reset role;
set local role anon;
select throws_ok($$ select count(*) from public.zuwendungsbestaetigungen $$, '42501', null, 'anon liest nicht');
select throws_ok($$ select public.bestaetigung_erstellen(pg_temp.id('holger'), array[pg_temp.id('g2')]) $$, '42501', null, 'anon ruft nichts auf');
reset role;

-- ---------- Unveränderlich, auch im SQL Editor ----------
select throws_ok($$ update public.zuwendungsbestaetigungen set betrag = 1 $$, '42501', null, 'Bestätigungen nicht änderbar');
select throws_ok($$ update public.zuwendungsbestaetigungen set doppel = '{}' where id = pg_temp.id('b-sach') $$, '42501', null, 'Doppel nicht änderbar');
select throws_ok($$ delete from public.zuwendungsbestaetigungen $$, '42501', null, 'Bestätigungen nicht löschbar');
select throws_ok($$ truncate public.zuwendungsbestaetigungen cascade $$, '42501', null, 'Bestätigungen nicht leerbar');
select throws_ok($$ select set_config('intern.zuwendung', 'an', true); update public.zuwendungsbestaetigungen set betrag = 1, storniert_am = now(),
                   storniert_von_mitglied = '10000000-0000-4000-8000-000000000003', storno_grund = 'x' where id = pg_temp.id('b-sach') $$,
                 '42501', null, 'auch mit Kennzeichen nur das Storno');
select throws_ok($$ select set_config('intern.zuwendung', 'an', true); update public.zuwendungsbestaetigung_posten set aktiv = true where not aktiv $$,
                 '42501', null, 'Posten nicht wieder aktiv');
select throws_ok($$ select set_config('intern.zuwendung', 'an', true); insert into public.zuwendungsbestaetigungen (nummer, art, spender_id, bescheid_id, jahr, betrag,
                   ausgestellt_am, unterzeichner_amt, doppel, muster) values ((select c from j) || '-099', 'einzel', pg_temp.id('holger'), pg_temp.id('bescheid'),
                   (select c from j), 1, intern.heute(), 'kassenwart', '{}', 'x') $$, '42501', null, 'auch mit Kennzeichen nicht am Zähler vorbei');
select set_config('intern.zuwendung', '', false);
select throws_ok($$ update public.zuwendungsbestaetigung_posten set betrag = 1 $$, '42501', null, 'Posten nicht änderbar');
select throws_ok($$ delete from public.zuwendungsbestaetigung_posten $$, '42501', null, 'Posten nicht löschbar');
select throws_ok($$ insert into public.zuwendungsbestaetigung_posten (bestaetigung_id, spende_id, datum, betrag) values (pg_temp.id('b-sach'), pg_temp.id('g2'), current_date, 1) $$,
                 '42501', null, 'Posten nur beim Erstellen');
select throws_ok($$ truncate public.steuerbescheide cascade $$, '42501', null, 'Bescheide nicht leerbar');

-- ---------- Unterzeichner mit dem Amt am Ausstellungstag ----------
update public.aemter set bis = intern.heute() - 1 where amt in ('vorsitz', 'kassenwart');
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select throws_ok($$ select public.bestaetigung_erstellen(pg_temp.id('holger'), array[pg_temp.id('g2')]) $$, '42501', null, 'früherer Kassenwart erstellt nicht');
reset role;
update public.aemter set bis = null where amt = 'kassenwart';
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select throws_ok($$ select public.bestaetigung_erstellen(pg_temp.id('holger'), array[pg_temp.id('g2')], '{}', null, 'vorsitz') $$, '23514',
                 'Das Amt ist am Ausstellungstag nicht besetzt.', 'Vorsitz am Ausstellungstag nicht besetzt');
select throws_ok($$ select public.bestaetigung_erstellen(pg_temp.id('holger'), array[pg_temp.id('g2')], '{}', null, 'stv_vorsitz') $$, '23514',
                 'Es unterschreibt der Kassenwart oder der Vorsitz.', 'nur Kassenwart oder Vorsitz (F49)');
reset role;

select * from finish();
rollback;
