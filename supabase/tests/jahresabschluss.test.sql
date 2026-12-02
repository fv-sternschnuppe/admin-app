-- K6a (ADR 0022): Jahresrechnung (Bestände, Kategorien mit Storno auf der Seite der stornierten Buchung, gebundene
-- Mittel zum 31.12.); Abschluss nur Kassenwart, Jahr vorbei, Vorjahr zuerst, Endbestände stimmen, Belege vollständig;
-- Sperre für Buchungen, Storno mit Datum im Jahr, Belege, Zweckbindungen, Verwendungen, Konten; Storno im offenen Jahr
-- möglich; Wiederöffnen nur das letzte Jahr, Antrag Kassenwart, Freigabe Vorsitz/Stellvertretung (nicht der Antragsteller);
-- unveränderlich; lesen Vorstand und Administrator.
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
select table_privs_are('public', 'jahresabschluesse', 'anon', array[]::text[], 'anon ohne Rechte');
select table_privs_are('public', 'jahresabschluesse', 'authenticated', array['SELECT'], 'authenticated nur lesen');
select ok(not has_table_privilege('service_role', 'public.jahresabschluesse', p), 'service_role ohne ' || p)
  from unnest(array['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) p;
select ok(not has_function_privilege('anon', f, 'execute'), 'anon darf nicht: ' || f)
  from unnest(array['public.jahresrechnung(int)', 'public.jahr_abschliessen(int, jsonb)', 'public.jahr_oeffnen_beantragen(int, text)',
                    'public.jahr_oeffnen_zuruecknehmen(int)', 'public.jahr_oeffnen_freigeben(int)']) f;
select ok(not has_function_privilege(r, f, 'execute'), r || ' darf nicht: ' || f)
  from unnest(array['anon', 'authenticated']) r, unnest(array['intern.jahr_gesperrt(int)', 'intern.gesperrt_bis()']) f;
select ok(not has_function_privilege('anon', 'intern.jahresrechnung_berechnen(int)', 'execute'), 'anon rechnet nicht');
select policies_are('public', 'jahresabschluesse', array['jahresabschluesse_lesen'], 'nur eine Policy (lesen)');

-- ---------- Buchungen im ersten Jahr (Kassenwart) ----------
select pg_temp.als('00000000-0000-4000-8000-000000000003');
insert into ids values ('spende', public.buchen(pg_temp.tag((select a from j), 2, 1), (select giro from k), 20000, (select spenden from k), 'Bäckerei Krümel GmbH', 'Spende'));
insert into ids values ('kita', public.buchen(pg_temp.tag((select a from j), 4, 1), (select giro from k), -5000, (select kita from k), 'Spielzeugkiste', 'Bausteine', pg_temp.beleg(1)));
insert into ids values ('porto', public.buchen(pg_temp.tag((select a from j), 5, 1), (select giro from k), -700, (select verwaltung from k), 'Post', 'Porto', pg_temp.beleg(2)));
select lives_ok($$ select public.buchung_stornieren(pg_temp.id('porto'), 'doppelt erfasst', pg_temp.tag((select a from j), 6, 1)) $$, 'Storno im ersten Jahr');
insert into ids values ('verkauf', public.buchen(pg_temp.tag((select a from j), 6, 10), (select bar from k), 3000, (select verkauf from k), 'Elterncafé', 'Kuchenverkauf'));
insert into ids values ('einkauf', public.buchen(pg_temp.tag((select a from j), 6, 9), (select bar from k), -1000, (select einkauf from k), 'Markt', 'Zutaten', pg_temp.beleg(3)));
insert into ids values ('umbuchung', public.umbuchen((select giro from k), (select bar from k), pg_temp.tag((select a from j), 7, 1), 2000, 'Wechselgeld'));
insert into ids values ('baustelle', public.zweckbindung_anlegen('beschluss', 'Bewegungsbaustelle für die Igelgruppe', 8000, null, pg_temp.tag((select a from j), 3, 1), 'sitzung', 2, 0, false));
insert into ids values ('verwendung', public.zweckbindung_zuordnen(pg_temp.id('baustelle'), pg_temp.id('kita'), 5000));
insert into ids values ('fehler', public.zweckbindung_anlegen('beschluss', 'falsch angelegt', 1000, null, pg_temp.tag((select a from j), 3, 2), 'sitzung', 2, 0, false));
select lives_ok($$ select public.zweckbindung_aufloesen(pg_temp.id('fehler'), 'fehler', 'doppelt') $$, 'falsch angelegte Bindung aufgelöst');

-- ---------- Jahresrechnung ----------
create temp table r as select public.jahresrechnung((select a from j)) as x;
grant select on r to authenticated;
select is((select x -> 'abgeschlossen' from r), 'false'::jsonb, 'offen: berechnet');
select is((select (e ->> 'anfang')::bigint || '/' || (e ->> 'einnahmen') || '/' || (e ->> 'ausgaben') || '/' || (e ->> 'umbuchungen') || '/' || (e ->> 'ende')
             from r, jsonb_array_elements(x -> 'konten') e where e ->> 'art' = 'giro'), '100000/20000/-5000/-2000/113000',
          'Girokonto: Anfang, Einnahmen, Ausgaben (Storno auf der Seite der Ausgabe), Umbuchungen, Ende');
select is((select (e ->> 'anfang') || '/' || (e ->> 'einnahmen') || '/' || (e ->> 'ausgaben') || '/' || (e ->> 'umbuchungen') || '/' || (e ->> 'ende')
             from r, jsonb_array_elements(x -> 'konten') e where e ->> 'art' = 'bar'), '5000/3000/-1000/2000/9000', 'Barkasse');
select is((select x -> 'konten' -> 0 ->> 'art' from r), 'giro', 'Girokonto zuerst');
select is((select (e ->> 'ausgaben')::bigint from r, jsonb_array_elements(x -> 'kategorien') e where e ->> 'name' = 'Verwaltung (Porto, Druck)'), 0::bigint,
          'stornierte Ausgabe zählt nicht');
select is((select (e ->> 'einnahmen') || '/' || (e ->> 'bereich') from r, jsonb_array_elements(x -> 'kategorien') e where e ->> 'name' = 'Verkauf (Kuchen, Getränke)'),
          '3000/wirtschaftlich', 'Kategorie mit Bereich');
select is((select sum((e ->> 'einnahmen')::bigint + (e ->> 'ausgaben')::bigint) from r, jsonb_array_elements(x -> 'kategorien') e), 17000::numeric,
          'Ergebnis = Summe der Kategorien (ohne Umbuchung)');
select is((select jsonb_agg(e ->> 'bezeichnung') from r, jsonb_array_elements(x -> 'zweckbindungen') e), '["Bewegungsbaustelle für die Igelgruppe"]'::jsonb,
          'gebundene Mittel ohne falsch angelegte Bindung');
select is((select (x -> 'zweckbindungen' -> 0 ->> 'rest')::bigint from r), 3000::bigint, 'Rest der Bindung zum 31.12.');
select is((select x -> 'konten' -> 0 -> 'gegenpartei' from r), null, 'keine Gegenparteien in der Rechnung');
reset role;

-- Mitglied ohne Amt sieht nichts
select pg_temp.als('00000000-0000-4000-8000-000000000005');
select throws_ok($$ select public.jahresrechnung((select a from j)) $$, '42501', null, 'Mitglied ohne Amt liest die Jahresrechnung nicht');
select is(intern.jahresrechnung_berechnen((select a from j)) - 'jahr', '{"konten": [], "kategorien": [], "zweckbindungen": []}'::jsonb,
          'Mitglied ohne Amt: auch direkt berechnet nichts (RLS)');
select throws_ok($$ select intern.jahr_gesperrt(2020) $$, '42501', null, 'Hilfsfunktion der Sperre nicht direkt aufrufbar');
select throws_ok($$ select public.jahr_abschliessen((select a from j), '{}') $$, '42501', null, 'Mitglied schließt nicht ab');
select throws_ok($$ select public.jahr_oeffnen_beantragen((select a from j), 'X') $$, '42501', null, 'Mitglied beantragt nicht');
select throws_ok($$ select public.jahr_oeffnen_zuruecknehmen((select a from j)) $$, '42501', null, 'Mitglied nimmt nicht zurück');
select throws_ok($$ select public.jahr_oeffnen_freigeben((select a from j)) $$, '42501', null, 'Mitglied gibt nicht frei');
reset role;

-- ---------- Abschließen: Ablehnungen ----------
create temp table bst as select jsonb_build_object((select giro from k)::text, 113000, (select bar from k)::text, 9000) as ok;
grant select on bst to authenticated;
select pg_temp.als('00000000-0000-4000-8000-000000000001');
select throws_ok($$ select public.jahr_abschliessen((select a from j), (select ok from bst)) $$, '42501', null, 'Vorsitz schließt nicht ab');
reset role;
select pg_temp.als('00000000-0000-4000-8000-0000000000a1');
select throws_ok($$ select public.jahr_abschliessen((select a from j), (select ok from bst)) $$, '42501', null, 'Administrator schließt nicht ab');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select throws_ok($$ select public.jahr_abschliessen((select b from j) + 1, '{}') $$, '23514', 'Abschließen lässt sich nur ein vergangenes Geschäftsjahr.', 'laufendes Jahr nicht');
select throws_ok($$ select public.jahr_abschliessen((select b from j), jsonb_build_object((select giro from k)::text, 113000, (select bar from k)::text, 9000)) $$,
                 '23514', 'Erst das Geschäftsjahr ' || (select a from j) || ' abschließen.', 'Vorjahr zuerst');
select throws_ok($$ select public.jahr_abschliessen((select a from j) - 1, '{}') $$, '23514', 'Vor dem ersten Stichtag eines Kontos gibt es nichts abzuschließen.',
                 'nicht vor dem ersten Stichtag');
select throws_like($$ select public.jahr_abschliessen((select a from j), jsonb_build_object((select giro from k)::text, 113000, (select bar from k)::text, 9100)) $$,
                   '%Barkasse%stimmt nicht%', 'Endbestand Barkasse weicht ab');
select throws_like($$ select public.jahr_abschliessen((select a from j), jsonb_build_object((select giro from k)::text, 113000)) $$,
                   '%Barkasse%stimmt nicht%', 'Endbestand Barkasse fehlt');
select throws_like($$ select public.jahr_abschliessen((select a from j), jsonb_build_object((select giro from k)::text, '113000', (select bar from k)::text, 9000)) $$,
                   '%Girokonto%stimmt nicht%', 'Endbestand als Text abgelehnt');
-- Beleg wartet auf Freigabe zum Zurückziehen
select lives_ok($$ select public.beleg_rueckzug_beantragen((select id from public.belege where buchung_id = pg_temp.id('einkauf')), 'falsche Datei') $$, 'Rückzug beantragt');
select throws_ok($$ select public.jahr_abschliessen((select a from j), (select ok from bst)) $$, '23514', 'Ein Beleg aus dem Jahr wartet auf die Freigabe zum Zurückziehen.',
                 'nicht mit offenem Rückzug eines Belegs');
select lives_ok($$ select public.beleg_rueckzug_zuruecknehmen((select id from public.belege where buchung_id = pg_temp.id('einkauf'))) $$, 'Rückzug zurückgenommen');
reset role;
-- Ausgabe ohne Beleg (vor der Belegpflicht erfasst; hier direkt eingetragen)
insert into public.buchungen (datum, konto_id, betrag, art, kategorie_id, gegenpartei, text)
values (pg_temp.tag((select a from j), 8, 1), (select giro from k), -500, 'ausgabe', (select kita from k), 'Spielzeugkiste', 'Kreide');
insert into ids values ('kreide', (select id from public.buchungen where text = 'Kreide'));
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select throws_ok($$ select public.jahr_abschliessen((select a from j), jsonb_build_object((select giro from k)::text, 112500, (select bar from k)::text, 9000)) $$,
                 '23514', 'Nicht jede Ausgabe hat einen Beleg – erst Beleg oder Eigenbeleg nachreichen.', 'Belegpflicht vor dem Abschluss');
select lives_ok($$ select public.beleg_anhaengen(pg_temp.id('kreide'), pg_temp.datei(4), repeat('b', 64), 'eigenbeleg') $$, 'Eigenbeleg nachgereicht');

reset role;
-- Beitrag per Überweisung im ersten Jahr (automatisch gebucht, K1c)
insert into public.beitraege (mitglied_id, betrag, einzugsmonat) values ('10000000-0000-4000-8000-000000000005', 2400, 9);
insert into public.sollstellungen (id, mitglied_id, beitragsjahr_beginn, faellig_am, einzug_am, betrag) values
  ('30000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000005', make_date((select a from j), 1, 1), make_date((select a from j), 1, 1),
   intern.einzug_am(make_date((select a from j), 1, 1), 9), 2400);
select pg_temp.als('00000000-0000-4000-8000-000000000001');
select lives_ok($$ insert into public.zahlungen (sollstellung_id, eingang_am, betrag, art) values ('30000000-0000-4000-8000-000000000005', make_date((select a from j), 9, 2), 2400, 'ueberweisung') $$,
                'Überweisung im ersten Jahr');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000003');

-- ---------- Abschließen ----------
select lives_ok($$ select public.jahr_abschliessen((select a from j), jsonb_build_object((select giro from k)::text, 114900, (select bar from k)::text, 9000)) $$,
                'Kassenwart schließt ab');
select is((select abgeschlossen_von_mitglied from public.jahresabschluesse where jahr = (select a from j)), '10000000-0000-4000-8000-000000000003'::uuid, 'wer abgeschlossen hat');
select is(public.jahresrechnung((select a from j)) -> 'abgeschlossen', 'true'::jsonb, 'abgeschlossen: gespeicherter Stand');
select ok((select rechnung::text from public.jahresabschluesse where jahr = (select a from j)) !~* 'krümel|sonnenschein|elterncafé|gegenpartei|mitglied_id|_von',
          'gespeicherter Stand ohne Gegenparteien und Mitglieder');
select throws_ok($$ select public.jahr_abschliessen((select a from j), jsonb_build_object((select giro from k)::text, 114900, (select bar from k)::text, 9000)) $$,
                 '23514', 'Das Geschäftsjahr ' || (select a from j) || ' ist schon abgeschlossen.', 'nicht zweimal');
reset role;
-- Zahlungen: mit Eingang im abgeschlossenen Jahr abgelehnt; Storno einer Zahlung von damals bucht heute
select pg_temp.als('00000000-0000-4000-8000-000000000001');
select lives_ok($$ update public.zahlungen set storniert_am = now(), storno_grund = 'falsches Mitglied' where betrag = 2400 $$, 'Zahlung aus dem abgeschlossenen Jahr storniert');
select throws_like($$ insert into public.zahlungen (sollstellung_id, eingang_am, betrag, art) values ('30000000-0000-4000-8000-000000000005', make_date((select a from j), 12, 30), 100, 'ueberweisung') $$,
                   '%ist abgeschlossen%', 'Zahlung mit Eingang im abgeschlossenen Jahr abgelehnt');
reset role;
select is((select datum from public.buchungen where storno_von = (select id from public.buchungen where zahlung_id is not null)), intern.heute(),
          'Gegenbuchung der Zahlung zum heutigen Tag');
select pg_temp.als('00000000-0000-4000-8000-000000000003');

-- ---------- Sperre ----------
select throws_like($$ select public.buchen(pg_temp.tag((select a from j), 12, 30), (select giro from k), 100, (select spenden from k), 'X', 'Nachtrag') $$,
                   'Das Geschäftsjahr % ist abgeschlossen – bitte ein Datum ab 01.01.%', 'Buchung im abgeschlossenen Jahr abgelehnt');
select throws_like($$ select public.umbuchen((select giro from k), (select bar from k), pg_temp.tag((select a from j), 12, 30), 100, 'X') $$,
                   '%ist abgeschlossen%', 'Umbuchung im abgeschlossenen Jahr abgelehnt');
select throws_like($$ select public.buchung_stornieren(pg_temp.id('spende'), 'Irrtum', pg_temp.tag((select a from j), 12, 31)) $$,
                   '%ist abgeschlossen%', 'Storno mit Datum im abgeschlossenen Jahr abgelehnt');
select lives_ok($$ select public.buchung_stornieren(pg_temp.id('verkauf'), 'Irrtum') $$, 'Storno im offenen Jahr möglich');
select is((select datum from public.buchungen where storno_von = pg_temp.id('verkauf')), intern.heute(), 'Storno zum heutigen Tag');
select throws_like($$ select public.beleg_anhaengen(pg_temp.id('spende'), pg_temp.datei(5), repeat('c', 64)) $$, '%abgeschlossen%', 'kein Beleg mehr anhängen');
select throws_like($$ select public.beleg_rueckzug_beantragen((select id from public.belege where buchung_id = pg_temp.id('einkauf')), 'X') $$,
                   '%abgeschlossen%', 'kein Beleg mehr zurückziehen');
select throws_like($$ select public.zweckbindung_anlegen('beschluss', 'Nachtrag', 100, null, pg_temp.tag((select a from j), 12, 1), 'sitzung', 2, 0, false) $$,
                   '%ist abgeschlossen%', 'keine Zweckbindung mit Beginn im abgeschlossenen Jahr');
select throws_like($$ select public.zweckbindung_zuordnen(pg_temp.id('baustelle'), pg_temp.id('kreide'), 500) $$, '%abgeschlossen%',
                   'keine Zuordnung einer Ausgabe aus dem abgeschlossenen Jahr');
select throws_like($$ select public.zweckbindung_loesen(pg_temp.id('verwendung'), 'falsch') $$, '%abgeschlossen%', 'Zuordnung nicht lösen');
select is((select jsonb_agg(e ->> 'ende' order by e ->> 'art' desc) from jsonb_array_elements(public.jahresrechnung((select a from j)) -> 'konten') e),
          '["114900", "9000"]'::jsonb, 'Storno im Folgejahr ändert die abgeschlossene Rechnung nicht');
reset role;
-- Konto: Stichtag nicht im abgeschlossenen Jahr (Regel „nur ohne Buchungen“ hier ausgeschaltet)
alter table public.konten disable trigger konten_pruefen;
select throws_like($$ update public.konten set stichtag = make_date((select a from j), 6, 1) where art = 'bar' $$, '%ist abgeschlossen%Stichtag frühestens%',
                   'Stichtag im abgeschlossenen Jahr abgelehnt');
select throws_like($$ update public.konten set anfangsbestand = 1, stichtag = make_date((select b from j), 1, 1) where art = 'bar' $$, '%ist abgeschlossen%',
                   'Konto aus dem abgeschlossenen Jahr nicht neu einrichten');
alter table public.konten enable trigger konten_pruefen;

-- ---------- Zweites Jahr abschließen, Wiederöffnen ----------
select pg_temp.als('00000000-0000-4000-8000-000000000004');
select throws_ok($$ select public.jahr_abschliessen((select b from j), '{}') $$, '42501', null, 'Schriftwart schließt nicht ab');
select throws_ok($$ select public.jahr_oeffnen_beantragen((select a from j), 'X') $$, '42501', null, 'Schriftwart beantragt nicht');
reset role;
select pg_temp.als('00000000-0000-4000-8000-0000000000a1');
select throws_ok($$ select public.jahr_oeffnen_beantragen((select a from j), 'X') $$, '42501', null, 'Administrator beantragt nicht');
reset role;
-- Solange das Wiederöffnen beantragt ist, kein Abschluss des Folgejahres (sonst offenes Jahr vor abgeschlossenem)
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select lives_ok($$ select public.jahr_oeffnen_beantragen((select a from j), 'Prüfung') $$, 'Wiederöffnen des ersten Jahres beantragt');
select throws_ok($$ select public.jahr_abschliessen((select b from j), jsonb_build_object((select giro from k)::text, 114900, (select bar from k)::text, 9000)) $$,
                 '23514', 'Für ein Jahr ist das Wiederöffnen beantragt – erst darüber entscheiden.', 'kein Abschluss bei offenem Antrag');
select lives_ok($$ select public.jahr_oeffnen_zuruecknehmen((select a from j)) $$, 'Antrag zurückgenommen');
select is((select (e ->> 'anfang')::bigint from jsonb_array_elements(public.jahresrechnung((select b from j)) -> 'konten') e where e ->> 'art' = 'giro'), 114900::bigint,
          'Anfang = Ende des Vorjahres');
select lives_ok($$ select public.jahr_abschliessen((select b from j), jsonb_build_object((select giro from k)::text, 114900, (select bar from k)::text, 9000)) $$,
                'zweites Jahr abgeschlossen');
select throws_ok($$ select public.jahr_oeffnen_beantragen((select a from j), 'Fehler') $$, '23514', 'Wieder öffnen lässt sich nur das letzte abgeschlossene Geschäftsjahr.',
                 'nur das letzte Jahr');
select throws_ok($$ select public.jahr_oeffnen_beantragen((select b from j), ' ') $$, '23514', 'Bitte einen Grund angeben.', 'mit Grund');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000001');
select throws_ok($$ select public.jahr_oeffnen_beantragen((select b from j), 'Fehler') $$, '42501', null, 'Vorsitz beantragt nicht');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select lives_ok($$ select public.jahr_oeffnen_beantragen((select b from j), 'Spende vergessen') $$, 'Kassenwart beantragt');
select throws_ok($$ select public.jahr_oeffnen_beantragen((select b from j), 'nochmal') $$, '23514', 'Das Wiederöffnen ist schon beantragt.', 'nicht doppelt');
select throws_ok($$ select public.jahr_oeffnen_freigeben((select b from j)) $$, '42501', null, 'Kassenwart gibt nicht frei');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000004');
select throws_ok($$ select public.jahr_oeffnen_freigeben((select b from j)) $$, '42501', null, 'Schriftwart gibt nicht frei');
reset role;
select pg_temp.als('00000000-0000-4000-8000-0000000000a1');
select throws_ok($$ select public.jahr_oeffnen_freigeben((select b from j)) $$, '42501', null, 'Administrator gibt nicht frei');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000004');
select throws_ok($$ select public.jahr_oeffnen_zuruecknehmen((select b from j)) $$, '42501', null, 'Schriftwart lehnt nicht ab');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000002');
select lives_ok($$ select public.jahr_oeffnen_zuruecknehmen((select b from j)) $$, 'Stellvertretung lehnt ab');
select is((select oeffnen_beantragt_am from public.jahresabschluesse where jahr = (select b from j)), null, 'Antrag entfernt');
select throws_ok($$ select public.jahr_oeffnen_freigeben((select b from j)) $$, '23514', 'Für dieses Jahr ist kein Wiederöffnen beantragt.', 'ohne Antrag keine Freigabe');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select lives_ok($$ select public.jahr_oeffnen_beantragen((select b from j), 'Spende vergessen') $$, 'erneut beantragt');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000001');
select lives_ok($$ select public.jahr_oeffnen_freigeben((select b from j)) $$, 'Vorsitz gibt frei');
reset role;
select ok(not intern.jahr_gesperrt((select b from j)), 'Jahr wieder offen');
select ok(intern.jahr_gesperrt((select a from j)), 'Vorjahr bleibt abgeschlossen');
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select lives_ok($$ select public.buchen(pg_temp.tag((select b from j), 12, 20), (select giro from k), 1000, (select spenden from k), 'Familie Sonnenschein', 'Spende') $$,
                'Buchung im wieder geöffneten Jahr');
select lives_ok($$ select public.jahr_abschliessen((select b from j), jsonb_build_object((select giro from k)::text, 115900, (select bar from k)::text, 9000)) $$,
                'erneut abgeschlossen');
select is((select count(*) from public.jahresabschluesse where jahr = (select b from j)), 2::bigint, 'Verlauf: zwei Abschlüsse');
reset role;

-- Freigabe nicht durch die Person, die beantragt hat (auch im SQL Editor: Prüfbedingung)
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select lives_ok($$ select public.jahr_oeffnen_beantragen((select b from j), 'Prüfung') $$, 'beantragt');
reset role;
select throws_ok($$ select set_config('intern.jahresabschluss', 'an', true);
  update public.jahresabschluesse set wiedergeoeffnet_am = now(), wiedergeoeffnet_von_mitglied = '10000000-0000-4000-8000-000000000003'
   where jahr = (select b from j) and wiedergeoeffnet_am is null $$, '23514', null, 'Antragsteller gibt nicht selbst frei');
select set_config('intern.jahresabschluss', '', false);

-- ---------- Unveränderlich ----------
select throws_ok($$ update public.jahresabschluesse set rechnung = '{}' where jahr = (select a from j) $$, '42501', null, 'Stand nicht änderbar');
select throws_ok($$ delete from public.jahresabschluesse $$, '42501', null, 'nicht löschbar');
select throws_ok($$ truncate public.jahresabschluesse $$, '42501', null, 'nicht leerbar');
select throws_ok($$ select set_config('intern.jahresabschluss', 'an', true); update public.jahresabschluesse set jahr = 1999 where jahr = (select a from j) $$,
                 '42501', null, 'auch mit Kennzeichen nur die Übergänge');
select set_config('intern.jahresabschluss', '', false);
select throws_ok($$ insert into public.jahresabschluesse (jahr, abgeschlossen_von_mitglied, rechnung) values ((select a from j) - 5, '10000000-0000-4000-8000-000000000003', '{}') $$,
                 '23514', null, 'auch direkt eingetragen gelten die Regeln');

-- ---------- Lesen ----------
select pg_temp.als('00000000-0000-4000-8000-000000000004');
select is((select count(*) from public.jahresabschluesse), 3::bigint, 'Schriftwart (Vorstand) liest');
reset role;
select pg_temp.als('00000000-0000-4000-8000-0000000000a1');
select is((select count(*) from public.jahresabschluesse), 3::bigint, 'Administrator liest');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000005');
select is((select count(*) from public.jahresabschluesse), 0::bigint, 'Mitglied ohne Amt liest nichts');
select is((select count(*) from public.audit_log where tabelle = 'jahresabschluesse'), 0::bigint, 'Mitglied ohne Amt: kein Änderungsprotokoll');
select throws_ok($$ insert into public.jahresabschluesse (jahr, abgeschlossen_von_mitglied, rechnung) values (2000, '10000000-0000-4000-8000-000000000005', '{}') $$,
                 '42501', null, 'Mitglied schreibt nicht');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select is((select count(*) from public.audit_log where tabelle = 'jahresabschluesse') > 0, true, 'Änderungsprotokoll für den Vorstand');
reset role;

select * from finish();
rollback;
