-- Tabelle verein: öffentlich lesbar, für niemanden über die API änderbar, genau eine Zeile.
begin;
select plan(19);

select has_table('public', 'verein', 'Tabelle verein existiert');
select results_eq(
  $$ select name, plz, ort from public.verein $$,
  $$ values ('Förderverein Sternschnuppe Wildeshausen'::text, '27793'::text, 'Wildeshausen'::text) $$,
  'Stammdaten nach Satzung § 1'
);
select throws_ok(
  $$ insert into public.verein (id, name, kurzname, strasse, plz, ort, satzung_vom)
     values (2, 'Zweiter', 'Z', 'Weg 1', '12345', 'Ort', '2026-11-22') $$,
  '23514', null, 'nur eine Zeile (id = 1)'
);
select throws_ok(
  $$ update public.verein set plz = '1234' $$,
  '23514', null, 'PLZ hat fünf Ziffern'
);

-- Alles in verein ist öffentlich (Policy using true): neue Spalten müssen hier bewusst ergänzt werden
select columns_are('public', 'verein',
  array['id', 'name', 'kurzname', 'strasse', 'plz', 'ort', 'satzung_vom', 'vertreten_durch', 'registereintrag'],
  'nur öffentliche Spalten in verein (neue Spalte → prüfen, ob sie öffentlich sein darf)');
select ok((select vertreten_durch is null and registereintrag is null from public.verein), 'Impressumsangaben anfangs leer (Namen nicht im Repository)');
select throws_ok($$ update public.verein set vertreten_durch = '' $$, '23514', null, 'Vertretung nicht leer, wenn gesetzt');

-- anon (nicht angemeldet)
set local role anon;
select results_eq($$ select count(*)::int from public.verein $$, $$ values (1) $$, 'anon liest den Verein');
select throws_ok($$ update public.verein set name = 'x' $$, '42501', null, 'anon darf nicht ändern');
select throws_ok($$ delete from public.verein $$, '42501', null, 'anon darf nicht löschen');
select throws_ok(
  $$ insert into public.verein (id, name, kurzname, strasse, plz, ort, satzung_vom)
     values (1, 'x', 'x', 'x', '12345', 'x', '2026-11-22') $$,
  '42501', null, 'anon darf nicht anlegen'
);
reset role;

-- authenticated (angemeldet, ohne Amt – Ämter kommen mit G5)
set local role authenticated;
select results_eq($$ select count(*)::int from public.verein $$, $$ values (1) $$, 'authenticated liest den Verein');
select throws_ok($$ update public.verein set name = 'x' $$, '42501', null, 'authenticated darf nicht ändern');
select throws_ok($$ delete from public.verein $$, '42501', null, 'authenticated darf nicht löschen');
select throws_ok(
  $$ insert into public.verein (id, name, kurzname, strasse, plz, ort, satzung_vom)
     values (1, 'x', 'x', 'x', '12345', 'x', '2026-11-22') $$,
  '42501', null, 'authenticated darf nicht anlegen'
);
reset role;

-- Rechte genau festgeschrieben (auch truncate, references, trigger ausgeschlossen)
select table_privs_are('public', 'verein', 'anon', array['SELECT'], 'anon hat nur SELECT');
select table_privs_are('public', 'verein', 'authenticated', array['SELECT'], 'authenticated hat nur SELECT');

select is(
  (select name from public.verein), 'Förderverein Sternschnuppe Wildeshausen',
  'Name unverändert nach abgelehnten Versuchen'
);
select policies_are('public', 'verein', array['verein_lesen'], 'nur die Lese-Policy');

select * from finish();
rollback;
