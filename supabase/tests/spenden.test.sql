-- S1a (ADR 0024): Spender (Mitglied verknüpft oder extern mit Name und Anschrift) und Spenden (Geld aus Einnahme im
-- ideellen Bereich, auch geteilt, höchstens der Betrag; Sach mit Wertermittlung und Nachweis; anonym ohne Spender);
-- unveränderlich bis auf das Storno; kein Storno einer Einnahme mit Spenden; gesperrt im abgeschlossenen Jahr; Nachweis-
-- Dateien unter spenden/; schreiben nur Kassenwart, lesen Vorstand und Administrator.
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
  ('00000000-0000-4000-8000-0000000000a1', 'admin@example.org');
insert into public.mitglieder (id, art, vorname, nachname, eingetreten_am) values
  ('10000000-0000-4000-8000-000000000001', 'natuerlich', 'Anna', 'Beispiel', '2020-01-01'),
  ('10000000-0000-4000-8000-000000000002', 'natuerlich', 'Ben', 'Muster', '2020-01-01'),
  ('10000000-0000-4000-8000-000000000003', 'natuerlich', 'Carla', 'Kasse', '2020-01-01'),
  ('10000000-0000-4000-8000-000000000004', 'natuerlich', 'David', 'Schreiber', '2020-01-01'),
  ('10000000-0000-4000-8000-000000000005', 'natuerlich', 'Emil', 'Regenbogen', '2020-01-01');
insert into public.profile (user_id, mitglied_id) values
  ('00000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001'),
  ('00000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000002'),
  ('00000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000003'),
  ('00000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000004'),
  ('00000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000005');
insert into public.administratoren (user_id) values ('00000000-0000-4000-8000-0000000000a1');
insert into auth.users (id, email) values ('00000000-0000-4000-8000-000000000006', 'ohne.mitglied@example.org'),
  ('00000000-0000-4000-8000-000000000007', 'rita.regenschirm@example.org');
insert into public.mitglieder (id, art, vorname, nachname, eingetreten_am) values ('10000000-0000-4000-8000-000000000007', 'natuerlich', 'Rita', 'Regenschirm', '2018-01-01');
insert into public.profile (user_id, mitglied_id) values ('00000000-0000-4000-8000-000000000007', '10000000-0000-4000-8000-000000000007');
insert into public.aemter (mitglied_id, amt, von, bis) values ('10000000-0000-4000-8000-000000000007', 'schriftwart', '2018-01-01', '2019-12-31');
insert into public.aemter (mitglied_id, amt, von) values
  ('10000000-0000-4000-8000-000000000001', 'vorsitz', '2020-01-01'),
  ('10000000-0000-4000-8000-000000000002', 'stv_vorsitz', '2020-01-01'),
  ('10000000-0000-4000-8000-000000000003', 'kassenwart', '2020-01-01'),
  ('10000000-0000-4000-8000-000000000004', 'schriftwart', '2020-01-01');

-- Jahre: a = vorletztes (erstes Jahr der Kasse), b = letztes, heute im laufenden Jahr
create temp table j as select extract(year from intern.heute())::int - 2 as a, extract(year from intern.heute())::int - 1 as b;
grant select on j to authenticated;
update public.konten set anfangsbestand = case art when 'giro' then 100000 else 5000 end,
  stichtag = make_date((select a from j) + 1, 1, 1), eingerichtet_am = now();

create temp table k as select (select id from public.konten where art = 'giro') as giro, (select id from public.konten where art = 'bar') as bar,
  (select id from public.kategorien where name = 'Spenden') as spenden,
  (select id from public.kategorien where name = 'Anschaffungen für die Kita') as kita,
  (select id from public.kategorien where name = 'Verwaltung (Porto, Druck)') as verwaltung,
  (select id from public.kategorien where name = 'Wareneinkauf') as einkauf,
  (select id from public.kategorien where name = 'Verkauf (Kuchen, Getränke)') as verkauf;
grant select on k to authenticated;
create temp table ids (name text primary key, id uuid);
grant all on ids to authenticated;
create function pg_temp.datei(n int) returns text language plpgsql as $f$
declare p text := (select a from j) || '/00000000-0000-4000-8000-' || lpad(n::text, 12, '0') || '.jpg';
begin
  insert into storage.objects (bucket_id, name, metadata) values ('belege', p, '{"mimetype": "image/jpeg", "size": 1000}') on conflict do nothing;
  return p;
end $f$;
create function pg_temp.beleg(n int) returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object('pfad', pg_temp.datei(n), 'sha256', repeat('a', 64)))
$$;
grant execute on function pg_temp.datei(int), pg_temp.beleg(int) to authenticated;
create function pg_temp.tag(jahr int, monat int, t int) returns date language sql as $$ select make_date(jahr, monat, t) $$;
grant execute on function pg_temp.tag(int, int, int) to authenticated;
create function pg_temp.id(n text) returns uuid language sql as $$ select id from ids where name = n $$;
grant execute on function pg_temp.id(text) to authenticated;

-- ---------- Rechte ----------
select table_privs_are('public', t, 'anon', array[]::text[], 'anon ohne Rechte auf ' || t) from unnest(array['spender', 'spenden']) t;
select table_privs_are('public', t, 'authenticated', array['SELECT'], 'nur lesen: ' || t) from unnest(array['spender', 'spenden']) t;
select ok(not has_table_privilege('service_role', 'public.' || t, p), 'service_role ohne ' || p || ' auf ' || t)
  from unnest(array['spender', 'spenden']) t, unnest(array['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) p;
select ok(not has_function_privilege('anon', f, 'execute'), 'anon darf nicht: ' || f)
  from unnest(array['public.spender_anlegen(uuid, text, text, text, text, text, text, text, text)', 'public.spender_aendern(uuid, text, text, text, text, text, text, text)',
                    'public.spender_loeschen(uuid)', 'public.spende_erfassen(text, uuid, uuid, bigint, date, text, text, text, text, text, boolean)',
                    'public.spende_stornieren(uuid, text)', 'intern.spende_erfassen(text, uuid, uuid, bigint, date, text, text, text, text, text, boolean)']) f;
select ok(not has_function_privilege('authenticated', 'intern.einnahme_gespendet(uuid)', 'execute'), 'Hilfsfunktion nicht direkt');
select policies_are('public', 'spender', array['spender_lesen'], 'spender: nur lesen');
select policies_are('public', 'spenden', array['spenden_lesen'], 'spenden: nur lesen');

-- ---------- Buchungen im Vorjahr (wird abgeschlossen) und im laufenden Jahr ----------
select pg_temp.als('00000000-0000-4000-8000-000000000003');
insert into ids values ('alt', public.buchen(pg_temp.tag((select a from j) + 1, 11, 1), (select giro from k), 10000, (select spenden from k), 'Emil Regenbogen', 'Spende'));
insert into ids values ('spende', public.buchen(intern.heute() - 3, (select giro from k), 20000, (select spenden from k), 'Sammelüberweisung', 'Spenden Laternenfest'));
insert into ids values ('dose', public.buchen(intern.heute() - 2, (select bar from k), 6230, (select spenden from k), 'Spendendose', 'Sommerfest'));
insert into ids values ('beitrag', public.buchen(intern.heute() - 2, (select giro from k), 2400, (select id from public.kategorien where schluessel = 'mitgliedsbeitraege'), 'Emil Regenbogen', 'Beitrag'));
insert into ids values ('verkauf', public.buchen(intern.heute() - 2, (select bar from k), 3000, (select verkauf from k), 'Elterncafé', 'Kuchen'));
insert into ids values ('ausgabe', public.buchen(intern.heute() - 1, (select giro from k), -1000, (select kita from k), 'Spielzeugkiste', 'Kreide', pg_temp.beleg(1)));

-- ---------- Spender ----------
insert into ids values ('emil', public.spender_anlegen('10000000-0000-4000-8000-000000000005', 'natuerlich', 'X', 'Y'));
select results_eq($$ select art, vorname, strasse from public.spender where id = pg_temp.id('emil') $$, $$ values (null::text, null::text, null::text) $$,
                  'Mitglied: keine Kopie von Name und Anschrift');
select throws_ok($$ select public.spender_anlegen('10000000-0000-4000-8000-000000000005') $$, '23505', 'Dieses Mitglied ist schon Spender.', 'ein Spender je Mitglied');
insert into ids values ('holger', public.spender_anlegen(null, 'natuerlich', ' Holger ', 'Beispiel', null, 'Lindenweg 3', '27793', 'Wildeshausen'));
select is((select vorname from public.spender where id = pg_temp.id('holger')), 'Holger', 'getrimmt');
insert into ids values ('autohaus', public.spender_anlegen(null, 'juristisch', null, null, 'Autohaus Beispiel GmbH'));
select throws_ok($$ select public.spender_anlegen(null, 'natuerlich', 'Nur', null) $$, '23514', null, 'Person mit Vor- und Nachname');
select throws_ok($$ select public.spender_anlegen(null, 'juristisch', 'A', 'B', 'Firma') $$, '23514', null, 'Organisation ohne Personennamen');
select throws_ok($$ select public.spender_anlegen(null, 'natuerlich', 'A', 'B', null, 'Weg 1') $$, '23514', null, 'Anschrift ganz oder gar nicht');
select lives_ok($$ select public.spender_aendern(pg_temp.id('autohaus'), null, null, 'Autohaus Beispiel GmbH', 'Industriestraße 1', '27793', 'Wildeshausen') $$, 'Anschrift ergänzt');
select lives_ok($$ select public.spender_aendern(pg_temp.id('emil'), 'X', 'Y', null, 'Weg', '1', 'Ort', 'keine Bestätigung') $$, 'Mitglied: nur Hinweis');
select results_eq($$ select vorname, hinweis from public.spender where id = pg_temp.id('emil') $$, $$ values (null::text, 'keine Bestätigung'::text) $$, 'Name bleibt beim Mitglied');
select throws_ok($$ select public.spender_aendern('00000000-0000-4000-8000-00000000dead') $$, '23514', 'Unbekannter Spender.', 'unbekannter Spender');

-- ---------- Geldspenden ----------
insert into ids values ('g-emil', public.spende_erfassen('geld', pg_temp.id('emil'), pg_temp.id('spende'), 5000));
insert into ids values ('g-holger', public.spende_erfassen('geld', pg_temp.id('holger'), pg_temp.id('spende'), 15000));
select is((select datum from public.spenden where id = pg_temp.id('g-emil')), intern.heute() - 3, 'Datum der Buchung');
select throws_ok($$ select public.spende_erfassen('geld', pg_temp.id('autohaus'), pg_temp.id('spende'), 1) $$, '23514', 'Höchstens der noch nicht zugeordnete Betrag der Einnahme.',
                 'nicht über den Betrag der Einnahme');
select throws_ok($$ select public.spende_erfassen('geld', pg_temp.id('emil'), pg_temp.id('beitrag'), 100) $$, '23514', null, 'nicht aus Mitgliedsbeiträgen');
select throws_ok($$ select public.spende_erfassen('geld', pg_temp.id('emil'), pg_temp.id('verkauf'), 100) $$, '23514', null, 'nicht aus dem wirtschaftlichen Geschäftsbetrieb');
select throws_ok($$ select public.spende_erfassen('geld', pg_temp.id('emil'), pg_temp.id('ausgabe'), 100) $$, '23514', null, 'nicht aus einer Ausgabe');
select throws_ok($$ select public.spende_erfassen('geld', pg_temp.id('emil'), null, 100) $$, '23514', null, 'Geld nur aus einer Einnahme');
insert into ids values ('g-dose', public.spende_erfassen('geld', null, pg_temp.id('dose'), 6230, null, null, null, null, null, null, true));
select results_eq($$ select spender_id, verzicht_bestaetigung from public.spenden where id = pg_temp.id('g-dose') $$, $$ values (null::uuid, false) $$,
                  'anonyme Spende ohne Spender');

-- ---------- Sachspenden ----------
select throws_ok($$ select public.spende_erfassen('sach', null, null, 4500, intern.heute() - 1, 'Laufrad', 'marktpreis', 'privat', 'drei Angebote') $$,
                 '23514', null, 'Sachspende nur mit Spender');
select throws_ok($$ select public.spende_erfassen('sach', pg_temp.id('emil'), null, 4500, intern.heute() - 1, 'Laufrad', 'marktpreis', 'privat') $$,
                 '23514', null, 'Sachspende mit Nachweis');
select throws_ok($$ select public.spende_erfassen('sach', pg_temp.id('emil'), null, 4500, intern.heute() + 1, 'Laufrad', 'marktpreis', 'privat', 'drei Angebote') $$,
                 '23514', 'Die Sachspende liegt in der Zukunft.', 'nicht in der Zukunft');
select throws_ok($$ select public.spende_erfassen('sach', pg_temp.id('emil'), null, 4500, intern.heute() - 1, 'Laufrad', 'schaetzung', 'privat', 'x') $$,
                 '23514', null, 'Wertermittlung aus der Liste');
select throws_ok($$ select public.spende_erfassen('sach', pg_temp.id('emil'), null, 4500, intern.heute() - 1, 'Laufrad', 'marktpreis', 'privat', 'x',
                    'spenden/2027/00000000-0000-4000-8000-000000000099.jpg') $$, '23514', 'Die Datei des Nachweises fehlt im Speicher.', 'Datei muss da sein');
-- Nachweis hochladen wie die Storage-API (Kassenwart)
select lives_ok($$ insert into storage.objects (bucket_id, name, owner_id, metadata) values ('belege', 'spenden/' || extract(year from intern.heute())::int || '/00000000-0000-4000-8000-000000000042.jpg',
                   (select auth.uid())::text, '{"mimetype": "image/jpeg", "size": 1000}') $$, 'Kassenwart lädt einen Nachweis hoch');
insert into ids values ('s-laufrad', public.spende_erfassen('sach', pg_temp.id('emil'), null, 4500, intern.heute() - 1, 'Laufrad, gebraucht', 'marktpreis', 'privat',
  'Drei vergleichbare Angebote', 'spenden/' || extract(year from intern.heute())::int || '/00000000-0000-4000-8000-000000000042.jpg'));
select results_eq($$ select buchung_id, datum, herkunft from public.spenden where id = pg_temp.id('s-laufrad') $$,
                  $$ values (null::uuid, intern.heute() - 1, 'privat'::text) $$, 'Sachspende ohne Buchung');
select set_config('storage.allow_delete_query', 'true', true);
delete from storage.objects where name like 'spenden/%00042.jpg';
select is((select count(*) from storage.objects where name like 'spenden/%00042.jpg'), 1::bigint, 'zugeordneter Nachweis bleibt (Lösch-Policy)');
select throws_ok($$ insert into storage.objects (bucket_id, name, owner_id, metadata) values ('belege', 'spenden/2027/kaputt.jpg', (select auth.uid())::text, '{}') $$,
                 '42501', null, 'nur gültige Pfade');
-- nicht zugeordnete Datei (abgebrochenes Erfassen): Vorsitz löscht nicht, Kassenwart schon
insert into storage.objects (bucket_id, name, owner_id, metadata) values ('belege', 'spenden/' || extract(year from intern.heute())::int || '/00000000-0000-4000-8000-000000000044.jpg',
  (select auth.uid())::text, '{"mimetype": "image/jpeg", "size": 1000}');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000001');
select set_config('storage.allow_delete_query', 'true', true);
delete from storage.objects where name like 'spenden/%00044.jpg';
reset role;
select is((select count(*) from storage.objects where name like 'spenden/%00044.jpg'), 1::bigint, 'Vorsitz löscht keinen Nachweis');
select pg_temp.als('00000000-0000-4000-8000-000000000005');
select is((select count(*) from storage.objects where name like 'spenden/%'), 0::bigint, 'Mitglied liest keine Nachweise');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select set_config('storage.allow_delete_query', 'true', true);
delete from storage.objects where name like 'spenden/%00044.jpg';
reset role;
select is((select count(*) from storage.objects where name like 'spenden/%00044.jpg'), 0::bigint, 'Kassenwart löscht eine nicht zugeordnete Datei');
select pg_temp.als('00000000-0000-4000-8000-000000000003');
reset role;

-- ---------- Storno ----------
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select throws_ok($$ select public.buchung_stornieren(pg_temp.id('spende'), 'Irrtum') $$, '23514', 'Zu dieser Einnahme gibt es Spenden – erst die Spenden stornieren.',
                 'Einnahme mit Spenden nicht stornierbar');
select throws_ok($$ select public.spende_stornieren(pg_temp.id('g-holger'), ' ') $$, '23514', 'Bitte einen Grund angeben.', 'Storno mit Grund');
select lives_ok($$ select public.spende_stornieren(pg_temp.id('g-holger'), 'falscher Spender') $$, 'Spende storniert');
select throws_ok($$ select public.spende_stornieren(pg_temp.id('g-holger'), 'nochmal') $$, '23514', 'Diese Spende ist schon storniert.', 'nicht zweimal');
select lives_ok($$ select public.spende_erfassen('geld', pg_temp.id('autohaus'), pg_temp.id('spende'), 15000) $$, 'freier Betrag neu zugeordnet');
select lives_ok($$ select public.spende_stornieren(id, 'Einnahme falsch gebucht') from public.spenden where buchung_id = pg_temp.id('spende') and storniert_am is null $$,
                'alle Spenden der Einnahme storniert');
select lives_ok($$ select public.buchung_stornieren(pg_temp.id('spende'), 'Irrtum') $$, 'danach Storno der Einnahme');
select throws_ok($$ select public.spende_erfassen('geld', pg_temp.id('emil'), pg_temp.id('spende'), 1) $$, '23514', null, 'nicht aus einer stornierten Einnahme');
select throws_ok($$ select public.spender_loeschen(pg_temp.id('holger')) $$, '23514', 'Zu diesem Spender gibt es Spenden – er bleibt erhalten.', 'Spender mit Spenden bleibt');
insert into ids values ('leer', public.spender_anlegen(null, 'natuerlich', 'Sonja', 'Sonnenschein'));
select lives_ok($$ select public.spender_loeschen(pg_temp.id('leer')) $$, 'Spender ohne Spenden gelöscht');
reset role;

-- ---------- Abgeschlossenes Jahr ----------
select pg_temp.als('00000000-0000-4000-8000-000000000003');
insert into ids values ('g-alt', public.spende_erfassen('geld', pg_temp.id('emil'), pg_temp.id('alt'), 4000));
select lives_ok($$ select public.jahr_abschliessen((select a from j) + 1, jsonb_build_object((select giro from k)::text, 110000, (select bar from k)::text, 5000)) $$,
                'Vorjahr abgeschlossen');
select throws_ok($$ select public.spende_erfassen('geld', pg_temp.id('holger'), pg_temp.id('alt'), 1000) $$, '23514', null, 'keine neue Spende im abgeschlossenen Jahr');
select throws_ok($$ select public.spende_erfassen('sach', pg_temp.id('emil'), null, 100, pg_temp.tag((select a from j) + 1, 12, 1), 'Buch', 'rechnung', 'privat', 'Rechnung') $$,
                 '23514', null, 'keine Sachspende im abgeschlossenen Jahr');
select throws_ok($$ select public.spende_stornieren(pg_temp.id('g-alt'), 'Irrtum') $$, '23514', null, 'kein Storno im abgeschlossenen Jahr');
reset role;

-- ---------- Andere Rollen ----------
select pg_temp.als('00000000-0000-4000-8000-000000000001');
select is((select count(*) from public.spenden) > 0 and (select count(*) from public.spender) > 0, true, 'Vorsitz liest');
select throws_ok($$ select public.spender_anlegen(null, 'natuerlich', 'A', 'B') $$, '42501', null, 'Vorsitz legt keine Spender an');
select throws_ok($$ select public.spende_erfassen('geld', null, pg_temp.id('dose'), 1) $$, '42501', null, 'Vorsitz erfasst keine Spende');
select throws_ok($$ select public.spende_stornieren(pg_temp.id('g-dose'), 'x') $$, '42501', null, 'Vorsitz storniert keine Spende');
select throws_ok($$ insert into storage.objects (bucket_id, name, owner_id, metadata) values ('belege', 'spenden/2027/00000000-0000-4000-8000-000000000043.jpg', (select auth.uid())::text, '{}') $$,
                 '42501', null, 'Vorsitz lädt keinen Nachweis hoch');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000002');
select throws_ok($$ select public.spender_aendern(pg_temp.id('emil'), hinweis => 'x') $$, '42501', null, 'Stellvertretung ändert keine Spender');
select is((select count(*) from public.spender) > 0 and (select count(*) from public.spenden) > 0, true, 'Stellvertretung liest');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000004');
select is((select count(*) from public.spenden) > 0, true, 'Schriftwart liest');
select throws_ok($$ select public.spender_loeschen(pg_temp.id('holger')) $$, '42501', null, 'Schriftwart löscht keine Spender');
reset role;
select pg_temp.als('00000000-0000-4000-8000-0000000000a1');
select is((select count(*) from public.spender) > 0, true, 'Administrator liest');
select throws_ok($$ select public.spende_erfassen('geld', null, pg_temp.id('dose'), 1) $$, '42501', null, 'Administrator erfasst keine Spende');
select throws_ok($$ select public.spender_anlegen(null, 'natuerlich', 'A', 'B') $$, '42501', null, 'Administrator legt keine Spender an');
select throws_ok($$ select public.spender_aendern(pg_temp.id('emil'), hinweis => 'x') $$, '42501', null, 'Administrator ändert keine Spender');
select throws_ok($$ select public.spender_loeschen(pg_temp.id('holger')) $$, '42501', null, 'Administrator löscht keine Spender');
select throws_ok($$ select public.spende_stornieren(pg_temp.id('g-dose'), 'x') $$, '42501', null, 'Administrator storniert keine Spende');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000005');
select is((select count(*) from public.spenden) + (select count(*) from public.spender), 0::bigint, 'Mitglied liest nichts');
select throws_ok($$ select public.spender_anlegen(null, 'natuerlich', 'A', 'B') $$, '42501', null, 'Mitglied legt nichts an');
select is((select count(*) from public.audit_log where tabelle in ('spender', 'spenden')), 0::bigint, 'Mitglied: kein Änderungsprotokoll');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000006');
select is((select count(*) from public.spenden) + (select count(*) from public.spender), 0::bigint, 'Konto ohne Mitglied liest nichts');
select throws_ok($$ select public.spende_stornieren(pg_temp.id('g-dose'), 'x') $$, '42501', null, 'Konto ohne Mitglied storniert nicht');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000007');
select throws_ok($$ select public.spende_erfassen('geld', null, pg_temp.id('dose'), 1) $$, '42501', null, 'ehemaliger Schriftwart erfasst nicht');
select is((select count(*) from public.spenden) + (select count(*) from public.spender), 0::bigint, 'ehemaliger Schriftwart liest nichts');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select is((select count(*) from public.audit_log where tabelle = 'spenden') > 0, true, 'Änderungsprotokoll für den Vorstand');
select is((select count(*) from public.spender) > 0, true, 'Kassenwart liest');
reset role;
set local role anon;
select throws_ok($$ select count(*) from public.spenden $$, '42501', null, 'anon liest keine Spenden');
select throws_ok($$ select public.spende_erfassen('geld', null, pg_temp.id('dose'), 1) $$, '42501', null, 'anon ruft nichts auf');
reset role;

-- ---------- Unveränderlich, auch im SQL Editor ----------
select throws_ok($$ update public.spenden set betrag = 1 $$, '42501', null, 'Spenden nicht änderbar');
select throws_ok($$ delete from public.spenden $$, '42501', null, 'Spenden nicht löschbar');
select throws_ok($$ truncate public.spenden cascade $$, '42501', null, 'Spenden nicht leerbar');
select throws_ok($$ select set_config('intern.spende', 'an', true); update public.spenden set betrag = 1, storniert_am = now(), storniert_von_mitglied = '10000000-0000-4000-8000-000000000003', storno_grund = 'x' where id = pg_temp.id('g-dose') $$,
                 '42501', null, 'auch mit Kennzeichen nur das Storno');
select set_config('intern.spende', '', false);
select throws_ok($$ update public.spender set art = 'juristisch', organisation = 'X', vorname = null, nachname = null where id = pg_temp.id('holger') $$, '23514', null, 'Mitglied bzw. Art eines Spenders fest');
select throws_ok($$ truncate public.spender cascade $$, '42501', null, 'Spender nicht leerbar');

select * from finish();
rollback;
