-- K7a (ADR 0023): Kassenprüfung – nur abgeschlossene Jahre (F42); Vermerke und Prüfpunkte nur Kassenprüfer (Schriftwart),
-- nicht zu eigenen Buchungen; Rückfrage mit Text; Antwort nur Kassenwart und nur auf die offene Rückfrage; Abschluss nur
-- ohne offene Rückfrage, mit Ergebnis und Empfehlung; danach unveränderlich und kein Wiederöffnen des Jahres (F39, F44);
-- nur anhängen; lesen Vorstand und Administrator.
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
  stichtag = make_date((select a from j), 1, 1), eingerichtet_am = now();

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
select table_privs_are('public', t, 'anon', array[]::text[], 'anon ohne Rechte auf ' || t) from unnest(array['kassenpruefungen', 'pruefvermerke']) t;
select table_privs_are('public', t, 'authenticated', array['SELECT'], 'nur lesen: ' || t) from unnest(array['kassenpruefungen', 'pruefvermerke']) t;
select ok(not has_table_privilege('service_role', 'public.' || t, p), 'service_role ohne ' || p || ' auf ' || t)
  from unnest(array['kassenpruefungen', 'pruefvermerke']) t, unnest(array['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) p;
select ok(not has_function_privilege('anon', f, 'execute'), 'anon darf nicht: ' || f)
  from unnest(array['public.pruefvermerk_setzen(uuid, text, text)', 'public.rueckfrage_beantworten(uuid, text)', 'public.pruefpunkt_setzen(int, text, boolean)',
                    'public.pruefung_abschliessen(int, text, text, boolean)']) f;
select ok(not has_function_privilege('authenticated', f, 'execute'), 'nicht direkt: ' || f)
  from unnest(array['intern.pruefung_abgeschlossen(int)', 'intern.letzter_vermerk(uuid)', 'intern.offene_rueckfragen(int)', 'intern.kassenpruefung_sicherstellen(int)']) f;
select policies_are('public', 'kassenpruefungen', array['kassenpruefungen_lesen'], 'kassenpruefungen: nur lesen');
select policies_are('public', 'pruefvermerke', array['pruefvermerke_lesen'], 'pruefvermerke: nur lesen');

-- ---------- Buchungen im ersten Jahr ----------
select pg_temp.als('00000000-0000-4000-8000-000000000003');
insert into ids values ('spende', public.buchen(pg_temp.tag((select a from j), 2, 1), (select giro from k), 20000, (select spenden from k), 'Bäckerei Krümel GmbH', 'Spende'));
insert into ids values ('kita', public.buchen(pg_temp.tag((select a from j), 4, 1), (select giro from k), -5000, (select kita from k), 'Spielzeugkiste', 'Bausteine', pg_temp.beleg(1)));
reset role;
-- vom Schriftwart erfasste Buchung (hier direkt eingetragen) – prüft er nicht selbst
select pg_temp.als('00000000-0000-4000-8000-000000000004');
reset role;
insert into public.buchungen (datum, konto_id, betrag, art, kategorie_id, gegenpartei, text)
values (pg_temp.tag((select a from j), 6, 10), (select bar from k), 3000, 'einnahme', (select verkauf from k), 'Elterncafé', 'Kuchenverkauf');
insert into ids values ('eigene', (select id from public.buchungen where text = 'Kuchenverkauf'));
select is((select erfasst_von_mitglied from public.buchungen where id = pg_temp.id('eigene')), '10000000-0000-4000-8000-000000000004'::uuid, 'vom Schriftwart erfasst');

-- Beitrag des Schriftwarts (Buchung mit seinem Mitglied) und Erstattung seiner Auslage – prüft er nicht selbst
insert into public.buchungen (datum, konto_id, betrag, art, kategorie_id, gegenpartei, text, mitglied_id)
values (pg_temp.tag((select a from j), 7, 1), (select giro from k), 1000, 'einnahme', (select spenden from k), 'David Schreiber', 'Spende', '10000000-0000-4000-8000-000000000004');
insert into ids values ('eigenesMitglied', (select id from public.buchungen where text = 'Spende' and mitglied_id is not null));
select pg_temp.als('00000000-0000-4000-8000-000000000004');
insert into storage.objects (bucket_id, name, owner_id, metadata)
values ('belege', 'auslagen/' || (select a from j) || '/00000000-0000-4000-8000-000000000009.jpg', (select auth.uid())::text, '{"mimetype": "image/jpeg", "size": 1000}');
insert into ids values ('auslage', public.auslage_einreichen(null, null, pg_temp.tag((select a from j), 3, 1), 1200, 'Druckerei Beispiel', 'Plakate Sommerfest',
  (select verwaltung from k), 'auslagen/' || (select a from j) || '/00000000-0000-4000-8000-000000000009.jpg', repeat('b', 64), 'beleg', 'bar'));
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000001');
select lives_ok($$ select public.auslage_freigeben(pg_temp.id('auslage')) $$, 'Auslage des Schriftwarts freigegeben');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000003');
insert into ids values ('erstattung', public.auslage_erstatten(pg_temp.id('auslage'), (select bar from k), pg_temp.tag((select a from j), 3, 5), (select verwaltung from k)));
reset role;

-- Jahr noch offen: keine Prüfung (F42)
select pg_temp.als('00000000-0000-4000-8000-000000000004');
select throws_ok($$ select public.pruefvermerk_setzen(pg_temp.id('spende'), 'geprueft') $$, '23514', 'Geprüft wird nur ein abgeschlossenes Geschäftsjahr (F42).',
                 'offenes Jahr: kein Vermerk');
select throws_ok($$ select public.pruefpunkt_setzen((select a from j), 'belege', true) $$, '23514', null, 'offenes Jahr: kein Prüfpunkt');
reset role;
select is((select count(*) from public.kassenpruefungen), 0::bigint, 'keine Prüfung angelegt');

-- Jahr abschließen
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select lives_ok($$ select public.jahr_abschliessen((select a from j), jsonb_build_object((select giro from k)::text, 116000, (select bar from k)::text, 6800)) $$, 'Jahr abgeschlossen');
reset role;

-- ---------- Vermerke ----------
select pg_temp.als('00000000-0000-4000-8000-000000000004');
select lives_ok($$ select public.pruefvermerk_setzen(pg_temp.id('spende'), 'geprueft') $$, 'Kassenprüfer: geprüft');
select is((select begonnen_von_mitglied from public.kassenpruefungen where jahr = (select a from j)), '10000000-0000-4000-8000-000000000004'::uuid, 'Prüfung begonnen');
select throws_ok($$ select public.pruefvermerk_setzen(pg_temp.id('kita'), 'rueckfrage') $$, '23514', null, 'Rückfrage nur mit Text');
select throws_ok($$ select public.pruefvermerk_setzen(pg_temp.id('kita'), 'antwort', 'x') $$, '23514', 'Vermerk „geprüft“ oder „Rückfrage“.', 'keine Antwort durch den Prüfer');
insert into ids values ('frage1', public.pruefvermerk_setzen(pg_temp.id('kita'), 'rueckfrage', 'Beleg nennt 52,00 €, gebucht 50,00 €'));
select throws_ok($$ select public.pruefvermerk_setzen(pg_temp.id('eigene'), 'geprueft') $$, '42501', 'Eigene Buchungen prüft der Kassenprüfer nicht (Vier-Augen-Prinzip).',
                 'nicht zu selbst erfassten Buchungen');
select throws_ok($$ select public.pruefvermerk_setzen(pg_temp.id('eigenesMitglied'), 'geprueft') $$, '42501', null, 'nicht zum eigenen Beitrag bzw. zur eigenen Spende');
select throws_ok($$ select public.pruefvermerk_setzen(pg_temp.id('erstattung'), 'geprueft') $$, '42501', null, 'nicht zur Erstattung der eigenen Auslage');
select throws_ok($$ select public.rueckfrage_beantworten(pg_temp.id('frage1'), 'x') $$, '42501', null, 'Prüfer beantwortet nicht');
reset role;
select is(intern.offene_rueckfragen((select a from j)), 1, 'eine Rückfrage offen');
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select throws_ok($$ select public.pruefvermerk_setzen(pg_temp.id('kita'), 'geprueft') $$, '42501', null, 'Kassenwart setzt keine Vermerke');
select throws_ok($$ select public.pruefpunkt_setzen((select a from j), 'belege', true) $$, '42501', null, 'Kassenwart hakt keine Prüfpunkte ab');
select throws_ok($$ select public.rueckfrage_beantworten(pg_temp.id('frage1'), ' ') $$, '23514', null, 'Antwort nur mit Text');
select lives_ok($$ select public.rueckfrage_beantworten(pg_temp.id('frage1'), 'Zahlendreher, im Folgejahr nachgebucht') $$, 'Kassenwart antwortet');
select throws_ok($$ select public.rueckfrage_beantworten(pg_temp.id('frage1'), 'nochmal') $$, '23514', 'Beantworten lässt sich nur die offene Rückfrage dieser Buchung.',
                 'nur die offene Rückfrage');
reset role;
select is((intern.letzter_vermerk(pg_temp.id('kita'))).art, 'antwort', 'Stand: beantwortet');
select pg_temp.als('00000000-0000-4000-8000-000000000001');
select throws_ok($$ select public.pruefvermerk_setzen(pg_temp.id('kita'), 'geprueft') $$, '42501', null, 'Vorsitz setzt keine Vermerke');
select throws_ok($$ select public.rueckfrage_beantworten(pg_temp.id('frage1'), 'x') $$, '42501', null, 'Vorsitz beantwortet nicht');
select throws_ok($$ select public.pruefung_abschliessen((select a from j), 'ordnungsgemaess', null, true) $$, '42501', null, 'Vorsitz schließt die Prüfung nicht ab');
reset role;
select pg_temp.als('00000000-0000-4000-8000-0000000000a1');
select throws_ok($$ select public.pruefvermerk_setzen(pg_temp.id('kita'), 'geprueft') $$, '42501', null, 'Administrator setzt keine Vermerke');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000005');
select throws_ok($$ select public.pruefvermerk_setzen(pg_temp.id('kita'), 'geprueft') $$, '42501', null, 'Mitglied setzt keine Vermerke');
select throws_ok($$ select public.rueckfrage_beantworten(pg_temp.id('frage1'), 'x') $$, '42501', null, 'Mitglied beantwortet nicht');
select is((select count(*) from public.pruefvermerke), 0::bigint, 'Mitglied liest keine Vermerke');
select is((select count(*) from public.kassenpruefungen), 0::bigint, 'Mitglied liest keine Prüfung');
select is((select count(*) from public.audit_log where tabelle in ('kassenpruefungen', 'pruefvermerke')), 0::bigint, 'Mitglied: kein Änderungsprotokoll');
reset role;

-- erneute Rückfrage, dann Abschluss gesperrt
select pg_temp.als('00000000-0000-4000-8000-000000000004');
insert into ids values ('frage2', public.pruefvermerk_setzen(pg_temp.id('kita'), 'rueckfrage', 'Bitte Nachbuchung zeigen'));
select throws_ok($$ select public.pruefung_abschliessen((select a from j), 'ordnungsgemaess', null, true) $$, '23514', 'Erst alle Rückfragen klären.',
                 'nicht mit offener Rückfrage');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select lives_ok($$ select public.rueckfrage_beantworten(pg_temp.id('frage2'), 'Buchung im Folgejahr') $$, 'zweite Antwort');
-- Antrag auf Wiederöffnen vor dem Abschluss der Prüfung: erst klären
select lives_ok($$ select public.jahr_oeffnen_beantragen((select a from j), 'Prüfung zeigt Fehler') $$, 'Wiederöffnen beantragt');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000004');
select lives_ok($$ select public.pruefvermerk_setzen(pg_temp.id('kita'), 'geprueft', 'in Ordnung') $$, 'geprüft');
select throws_ok($$ select public.pruefung_abschliessen((select a from j), 'ordnungsgemaess', null, true) $$, '23514', 'Erst den Antrag auf Wiederöffnen klären.',
                 'nicht bei offenem Antrag auf Wiederöffnen');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000002');
select lives_ok($$ select public.jahr_oeffnen_zuruecknehmen((select a from j)) $$, 'Stellvertretung lehnt den Antrag ab');
reset role;

-- ---------- Prüfpunkte ----------
select pg_temp.als('00000000-0000-4000-8000-000000000004');
select lives_ok($$ select public.pruefpunkt_setzen((select a from j), 'bestaende', true) $$, 'Prüfpunkt abgehakt');
select isnt((select punkt_bestaende from public.kassenpruefungen where jahr = (select a from j)), null, 'Bestände erledigt');
select lives_ok($$ select public.pruefpunkt_setzen((select a from j), 'belege', true) $$, 'Belege abgehakt');
select lives_ok($$ select public.pruefpunkt_setzen((select a from j), 'bestaende', false) $$, 'Prüfpunkt zurückgenommen');
select is((select punkt_bestaende from public.kassenpruefungen where jahr = (select a from j)), null, 'Bestände wieder offen');
select isnt((select punkt_belege from public.kassenpruefungen where jahr = (select a from j)), null, 'Belege bleiben erledigt');
select throws_ok($$ select public.pruefpunkt_setzen((select a from j), 'kaffee', true) $$, '23514', 'Unbekannter Prüfpunkt.', 'unbekannter Prüfpunkt');

-- ---------- Abschluss ----------
select throws_ok($$ select public.pruefung_abschliessen((select a from j), 'mit_feststellungen', ' ', true) $$, '23514', null, 'Feststellungen Pflicht');
select throws_ok($$ select public.pruefung_abschliessen((select a from j), 'gut', null, true) $$, '23514', null, 'unbekanntes Ergebnis');
select throws_ok($$ select public.pruefung_abschliessen((select a from j), 'ordnungsgemaess', null, null) $$, '23514', null, 'Empfehlung Pflicht');
select throws_ok($$ select public.pruefung_abschliessen((select b from j), 'ordnungsgemaess', null, true) $$, '23514', null, 'nicht für ein offenes Jahr');
select lives_ok($$ select public.pruefung_abschliessen((select a from j), 'mit_feststellungen', 'Ein Zahlendreher, im Folgejahr korrigiert.', true) $$,
                'Kassenprüfer schließt ab');
select results_eq($$ select ergebnis, entlastung_empfohlen, abgeschlossen_von_mitglied from public.kassenpruefungen where jahr = (select a from j) $$,
                  $$ values ('mit_feststellungen'::text, true, '10000000-0000-4000-8000-000000000004'::uuid) $$, 'Ergebnis gespeichert');
select throws_ok($$ select public.pruefung_abschliessen((select a from j), 'ordnungsgemaess', null, true) $$, '23514', null, 'nicht zweimal');
select throws_ok($$ select public.pruefvermerk_setzen(pg_temp.id('spende'), 'rueckfrage', 'noch etwas') $$, '23514', 'Die Kassenprüfung ' || (select a from j) || ' ist abgeschlossen.',
                 'danach keine Vermerke');
select throws_ok($$ select public.pruefpunkt_setzen((select a from j), 'zweckbindungen', true) $$, '42501', null, 'danach keine Prüfpunkte');
reset role;

-- kein Wiederöffnen nach der Prüfung (F39, F44)
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select throws_ok($$ select public.jahr_oeffnen_beantragen((select a from j), 'Fehler') $$, '23514', 'Die Kassenprüfung ' || (select a from j) || ' ist abgeschlossen – das Jahr bleibt abgeschlossen (F39).',
                 'Antrag nach der Prüfung abgelehnt');
reset role;

-- ---------- weitere Rollen ----------
select ok(not has_function_privilege('anon', f, 'execute'), 'anon darf nicht: ' || f)
  from unnest(array['intern.pruefvermerk_setzen(uuid, text, text)', 'intern.rueckfrage_beantworten(uuid, text)', 'intern.pruefpunkt_setzen(int, text, boolean)',
                    'intern.pruefung_abschliessen(int, text, text, boolean)']) f;
select pg_temp.als('00000000-0000-4000-8000-000000000002');
select is((select count(*) from public.kassenpruefungen), 1::bigint, 'Stellvertretung liest die Prüfung');
select throws_ok($$ select public.pruefvermerk_setzen(pg_temp.id('spende'), 'geprueft') $$, '42501', null, 'Stellvertretung: kein Vermerk');
select throws_ok($$ select public.pruefpunkt_setzen((select a from j), 'belege', true) $$, '42501', null, 'Stellvertretung: kein Prüfpunkt');
select throws_ok($$ select public.pruefung_abschliessen((select a from j), 'ordnungsgemaess', null, true) $$, '42501', null, 'Stellvertretung: kein Abschluss');
select throws_ok($$ select public.rueckfrage_beantworten(pg_temp.id('frage1'), 'x') $$, '42501', null, 'Stellvertretung: keine Antwort');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000001');
select is((select count(*) from public.pruefvermerke), 6::bigint, 'Vorsitz liest die Vermerke');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select throws_ok($$ select public.pruefung_abschliessen((select a from j), 'ordnungsgemaess', null, true) $$, '42501', null, 'Kassenwart: kein Abschluss der Prüfung');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000005');
select throws_ok($$ select public.pruefpunkt_setzen((select a from j), 'belege', true) $$, '42501', null, 'Mitglied: kein Prüfpunkt');
select throws_ok($$ select public.pruefung_abschliessen((select a from j), 'ordnungsgemaess', null, true) $$, '42501', null, 'Mitglied: kein Abschluss');
reset role;
select pg_temp.als('00000000-0000-4000-8000-0000000000a1');
select throws_ok($$ select public.rueckfrage_beantworten(pg_temp.id('frage1'), 'x') $$, '42501', null, 'Administrator: keine Antwort');
select throws_ok($$ select public.pruefpunkt_setzen((select a from j), 'belege', true) $$, '42501', null, 'Administrator: kein Prüfpunkt');
select throws_ok($$ select public.pruefung_abschliessen((select a from j), 'ordnungsgemaess', null, true) $$, '42501', null, 'Administrator: kein Abschluss');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000006');
select is((select count(*) from public.pruefvermerke) + (select count(*) from public.kassenpruefungen), 0::bigint, 'Konto ohne Mitglied liest nichts');
select throws_ok($$ select public.pruefvermerk_setzen(pg_temp.id('spende'), 'geprueft') $$, '42501', null, 'Konto ohne Mitglied: kein Vermerk');
select throws_ok($$ select public.rueckfrage_beantworten(pg_temp.id('frage1'), 'x') $$, '42501', null, 'Konto ohne Mitglied: keine Antwort');
select throws_ok($$ select public.pruefpunkt_setzen((select a from j), 'belege', true) $$, '42501', null, 'Konto ohne Mitglied: kein Prüfpunkt');
select throws_ok($$ select public.pruefung_abschliessen((select a from j), 'ordnungsgemaess', null, true) $$, '42501', null, 'Konto ohne Mitglied: kein Abschluss');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000007');
select throws_ok($$ select public.pruefvermerk_setzen(pg_temp.id('spende'), 'geprueft') $$, '42501', null, 'ehemaliger Schriftwart: kein Vermerk');
select is((select count(*) from public.pruefvermerke), 0::bigint, 'ehemaliger Schriftwart liest nichts');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000004');
select throws_ok($$ select public.pruefvermerk_setzen('00000000-0000-4000-8000-00000000dead', 'geprueft') $$, '23514', 'Unbekannte Buchung.', 'unbekannte Buchung');
reset role;

-- ---------- Unveränderlich, auch im SQL Editor ----------
select throws_ok($$ update public.pruefvermerke set text = 'anders' $$, '42501', null, 'Vermerke nicht änderbar');
select throws_ok($$ delete from public.pruefvermerke $$, '42501', null, 'Vermerke nicht löschbar');
select throws_ok($$ truncate public.pruefvermerke cascade $$, '42501', null, 'Vermerke nicht leerbar');
select throws_ok($$ select set_config('intern.kassenpruefung', 'an', true); update public.kassenpruefungen set ergebnis = 'ordnungsgemaess' $$, '42501', null,
                 'abgeschlossene Prüfung fest, auch mit Kennzeichen');
select set_config('intern.kassenpruefung', '', false);
select throws_ok($$ delete from public.kassenpruefungen $$, '42501', null, 'Prüfung nicht löschbar');
select throws_ok($$ insert into public.kassenpruefungen (jahr, begonnen_von_mitglied) values ((select b from j), '10000000-0000-4000-8000-000000000004') $$,
                 '23514', null, 'direkt eingetragen: nur abgeschlossenes Jahr');

-- ---------- Lesen ----------
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select is((select count(*) from public.pruefvermerke), 6::bigint, 'Kassenwart liest alle Vermerke');
select is((select count(*) from public.audit_log where tabelle = 'pruefvermerke') > 0, true, 'Änderungsprotokoll für den Vorstand');
reset role;
select pg_temp.als('00000000-0000-4000-8000-0000000000a1');
select is((select count(*) from public.kassenpruefungen), 1::bigint, 'Administrator liest');
reset role;

select * from finish();
rollback;
