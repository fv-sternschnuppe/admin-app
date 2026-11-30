-- M2a: Anschrift, Telefon, Ansprechperson, volljährig – Prüfungen, Spaltenrechte, Zugriff und Ablehnung je Rolle,
-- Verlauf im Änderungsprotokoll.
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

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-0000000000a1', 'admin@example.org'),
  ('00000000-0000-4000-8000-000000000001', 'anna.beispiel@example.org'),
  ('00000000-0000-4000-8000-000000000003', 'carla.kasse@example.org'),
  ('00000000-0000-4000-8000-000000000006', 'frieda@example.org'),
  ('00000000-0000-4000-8000-000000000004', 'david.schreiber@example.org'),
  ('00000000-0000-4000-8000-000000000005', 'emil.regenbogen@example.org'),
  ('00000000-0000-4000-8000-0000000000f1', 'fremd@example.org');
insert into public.mitglieder (id, art, vorname, nachname, organisation, eingetreten_am) values
  ('10000000-0000-4000-8000-000000000001', 'natuerlich', 'Anna', 'Beispiel', null, '2026-11-22'),
  ('10000000-0000-4000-8000-000000000003', 'natuerlich', 'Carla', 'Kasse', null, '2026-11-22'),
  ('10000000-0000-4000-8000-000000000006', 'natuerlich', 'Frieda', 'Früher', null, '2026-11-22'),
  ('10000000-0000-4000-8000-000000000004', 'natuerlich', 'David', 'Schreiber', null, '2026-11-22'),
  ('10000000-0000-4000-8000-000000000005', 'natuerlich', 'Emil', 'Regenbogen', null, '2026-11-22'),
  ('10000000-0000-4000-8000-000000000009', 'juristisch', null, null, 'Bäckerei Krümel GmbH', '2026-11-22');
insert into public.profile (user_id, mitglied_id) values
  ('00000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001'),
  ('00000000-0000-4000-8000-000000000006', '10000000-0000-4000-8000-000000000006'),
  ('00000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000003'),
  ('00000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000004'),
  ('00000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000005');
insert into public.aemter (mitglied_id, amt, von, bis) values
  ('10000000-0000-4000-8000-000000000001', 'vorsitz', '2026-11-22', null),
  ('10000000-0000-4000-8000-000000000006', 'kassenwart', '2026-11-22', '2026-11-25'),
  ('10000000-0000-4000-8000-000000000003', 'kassenwart', '2026-11-26', null),
  ('10000000-0000-4000-8000-000000000004', 'schriftwart', '2026-11-22', null);
insert into public.administratoren (user_id) values ('00000000-0000-4000-8000-0000000000a1');

-- Spalten und Rechte
select has_column('public', 'mitglieder', c, 'Spalte ' || c) from unnest(array['strasse', 'plz', 'ort', 'telefon', 'ansprechperson', 'volljaehrig']) c;
select ok(bool_and(has_column_privilege('authenticated', 'public.mitglieder', c, 'UPDATE')), 'neue Spalten für authenticated änderbar (Policy entscheidet)')
  from unnest(array['strasse', 'plz', 'ort', 'telefon', 'ansprechperson', 'volljaehrig']) c;
select ok(not bool_or(has_column_privilege('anon', 'public.mitglieder', c, 'SELECT')), 'anon liest keine neue Spalte')
  from unnest(array['strasse', 'plz', 'ort', 'telefon', 'ansprechperson', 'volljaehrig']) c;

-- Prüfungen
select lives_ok($$ update public.mitglieder set strasse = 'Regenbogenweg 7', plz = '27793', ort = 'Wildeshausen', telefon = '04431 000000', volljaehrig = true
  where nachname = 'Regenbogen' $$, 'vollständige Anschrift, Telefon, volljährig');
select throws_ok($$ update public.mitglieder set plz = '2779' where nachname = 'Regenbogen' $$, '23514', null, 'PLZ hat fünf Ziffern');
select throws_ok($$ update public.mitglieder set plz = 'ABCDE' where nachname = 'Regenbogen' $$, '23514', null, 'PLZ nur Ziffern');
select throws_ok($$ update public.mitglieder set ort = null where nachname = 'Regenbogen' $$, '23514', null, 'Anschrift nur vollständig');
select throws_ok($$ update public.mitglieder set strasse = '   ' where nachname = 'Regenbogen' $$, '23514', null, 'Straße nicht leer');
select lives_ok($$ update public.mitglieder set strasse = null, plz = null, ort = null where nachname = 'Regenbogen' $$, 'Anschrift ganz leeren (Altbestand)');
select throws_ok($$ update public.mitglieder set telefon = 'ruf an' where nachname = 'Regenbogen' $$, '23514', null, 'Telefon nur Ziffern und Trennzeichen');
select lives_ok($$ update public.mitglieder set telefon = '+49 4431 000000' where nachname = 'Regenbogen' $$, 'Telefon mit Ländervorwahl');
select lives_ok($$ update public.mitglieder set telefon = '(04431) 000000' where nachname = 'Regenbogen' $$, 'Telefon mit Vorwahl in Klammern');
select throws_ok($$ update public.mitglieder set ansprechperson = 'Jemand' where nachname = 'Regenbogen' $$, '23514', null, 'Ansprechperson nur bei Organisationen');
select lives_ok($$ update public.mitglieder set ansprechperson = 'Klara Krümel' where organisation = 'Bäckerei Krümel GmbH' $$, 'Ansprechperson einer Organisation');
select throws_ok($$ update public.mitglieder set volljaehrig = true where organisation = 'Bäckerei Krümel GmbH' $$, '23514', null, 'volljährig nur bei natürlichen Personen');
select throws_ok($$ update public.mitglieder set art = 'natuerlich', nachname = 'Krümel' where organisation = 'Bäckerei Krümel GmbH' $$, '23514', null, 'Artwechsel ohne Leeren der Ansprechperson abgelehnt');
select lives_ok($$ update public.mitglieder set art = 'natuerlich', nachname = 'Krümel', ansprechperson = null where organisation = 'Bäckerei Krümel GmbH' $$, 'Artwechsel mit Leeren der Ansprechperson');
update public.mitglieder set art = 'juristisch', nachname = null, ansprechperson = 'Klara Krümel' where organisation = 'Bäckerei Krümel GmbH';

-- Kassenwart und Schriftwart bearbeiten Kontaktdaten; der Verlauf zeigt es
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select is(pg_temp.zeilen($q$ update public.mitglieder set strasse = 'Regenbogenweg 8', plz = '27793', ort = 'Wildeshausen' where nachname = 'Regenbogen' $q$), 1, 'Kassenwart ändert die Anschrift');
select is((select neu ->> 'strasse' from public.audit_log where mitglied_id = '10000000-0000-4000-8000-000000000005' and neu ? 'strasse' order by id desc limit 1),
  'Regenbogenweg 8', 'Kassenwart sieht die Änderung im Verlauf des Mitglieds');
select lives_ok($$ insert into public.mitglieder (art, vorname, nachname, strasse, plz, ort, volljaehrig, eingetreten_am)
  values ('natuerlich', 'Familie', 'Sonnenschein', 'Sonnenallee 1', '27793', 'Wildeshausen', true, '2026-11-22') $$, 'Kassenwart legt Mitglied mit Anschrift an');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000004');
select is(pg_temp.zeilen($q$ update public.mitglieder set volljaehrig = false where nachname = 'Regenbogen' $q$), 1, 'Schriftwart ändert volljährig');
reset role;

-- Vorsitz ändert; ehemaliger Kassenwart (Amt beendet) liest und ändert nichts mehr
select pg_temp.als('00000000-0000-4000-8000-000000000001');
select is(pg_temp.zeilen($q$ update public.mitglieder set telefon = '04431 111111' where nachname = 'Regenbogen' $q$), 1, 'Vorsitz ändert Kontaktdaten');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000006');
select is((select count(*)::int from public.mitglieder where strasse is not null), 0, 'ehemaliger Kassenwart liest keine fremden Anschriften');
select is(pg_temp.zeilen($q$ update public.mitglieder set telefon = '0000 111111' where nachname = 'Regenbogen' $q$), 0, 'ehemaliger Kassenwart ändert nichts');
reset role;

-- Mitglied ohne Amt liest die eigene Zeile, ändert aber nichts (Berichtigung über den Vorstand, bis D4)
select pg_temp.als('00000000-0000-4000-8000-000000000005');
select is((select strasse from public.mitglieder), 'Regenbogenweg 8', 'Mitglied liest die eigene Anschrift');
select is((select count(*)::int from public.mitglieder), 1, 'Mitglied liest nur sich selbst');
select is(pg_temp.zeilen($q$ update public.mitglieder set telefon = '0000 111111' $q$), 0, 'Mitglied ändert die eigenen Daten nicht');
reset role;

-- Konto ohne Mitglied und anon: nichts
select pg_temp.als('00000000-0000-4000-8000-0000000000f1');
select is((select count(*)::int from public.mitglieder), 0, 'Konto ohne Mitglied liest keine Anschriften');
select is(pg_temp.zeilen($q$ update public.mitglieder set telefon = '0000 111111' $q$), 0, 'Konto ohne Mitglied ändert nichts');
reset role;
set local role anon;
select throws_ok($$ select strasse from public.mitglieder $$, '42501', null, 'anon liest keine Anschriften');
reset role;

-- Administrator bearbeitet
select pg_temp.als('00000000-0000-4000-8000-0000000000a1');
select is(pg_temp.zeilen($q$ update public.mitglieder set telefon = null where nachname = 'Regenbogen' $q$), 1, 'Administrator ändert Kontaktdaten');
reset role;

select * from finish();
rollback;
