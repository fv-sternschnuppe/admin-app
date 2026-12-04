-- K1a (ADR 0018): Kasse – Konten, Kategorien, Buchungen. Rechte je Rolle (lesen Vorstand und Administrator, buchen nur
-- der Kassenwart), Buchungen unveränderlich (auch als postgres), Storno als Gegenbuchung, Umbuchung, Barkasse nie
-- negativ, Kategorie und Konto mit Buchungen fest.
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
  ('00000000-0000-4000-8000-0000000000a1', 'admin@example.org'),
  ('00000000-0000-4000-8000-0000000000b1', 'ohne-mitglied@example.org');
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
  ('10000000-0000-4000-8000-000000000001', 'vorsitz', '2025-01-01', null),
  ('10000000-0000-4000-8000-000000000002', 'stv_vorsitz', '2025-01-01', null),
  ('10000000-0000-4000-8000-000000000006', 'kassenwart', '2024-01-01', '2024-12-31'),
  ('10000000-0000-4000-8000-000000000003', 'kassenwart', '2025-01-01', null),
  ('10000000-0000-4000-8000-000000000004', 'schriftwart', '2025-01-01', null);

create temp table k as select (select id from public.konten where art = 'giro') as giro, (select id from public.konten where art = 'bar') as bar,
  (select id from public.kategorien where name = 'Anschaffungen für die Kita') as kita, (select id from public.kategorien where name = 'Verkauf (Kuchen, Getränke)') as verkauf,
  (select id from public.kategorien where name = 'Wareneinkauf') as einkauf, (select id from public.kategorien where schluessel = 'mitgliedsbeitraege') as beitraege;
grant select on k to authenticated;

-- Beleg für Ausgaben (K2b): Datei im Bucket anlegen (wie die Storage-API) und als Liste für buchen zurückgeben
create function pg_temp.beleg(n int) returns jsonb language plpgsql as $f$
declare p text := to_char(intern.heute(), 'YYYY') || '/00000000-0000-4000-8000-' || lpad(n::text, 12, '0') || '.jpg';
begin
  insert into storage.objects (bucket_id, name, metadata) values ('belege', p, '{"mimetype": "image/jpeg", "size": 1000}') on conflict do nothing;
  return jsonb_build_array(jsonb_build_object('pfad', p, 'sha256', repeat('a', 64)));
end $f$;
grant execute on function pg_temp.beleg(int) to authenticated;

-- ---------- Rechte ----------
select table_privs_are('public', t, 'anon', array[]::text[], 'anon ohne Rechte auf ' || t) from unnest(array['konten', 'kategorien', 'buchungen', 'kontostaende']) t;
select table_privs_are('public', 'buchungen', 'authenticated', array['SELECT'], 'Buchungen nur lesen (schreiben über Funktionen)');
select table_privs_are('public', 'kontostaende', 'authenticated', array['SELECT'], 'Kontostände nur lesen');
select ok(not has_column_privilege('authenticated', 'public.konten', 'art', 'UPDATE'), 'Art eines Kontos nicht änderbar');
select ok(not has_table_privilege('authenticated', 'public.konten', 'INSERT') and not has_table_privilege('authenticated', 'public.konten', 'DELETE'), 'Konten weder anlegen noch löschen');
select ok(not has_column_privilege('authenticated', 'public.kategorien', 'schluessel', 'INSERT'), 'Schlüssel einer Kategorie nicht über die API');
select ok(not has_column_privilege('authenticated', 'public.konten', 'hinweis', 'UPDATE'), 'Hinweis an der Barkasse nicht über die API (keine Namen)');
select ok(not has_table_privilege('service_role', t, 'INSERT') and not has_table_privilege('service_role', t, 'UPDATE') and not has_table_privilege('service_role', t, 'DELETE'),
  'Edge Functions schreiben nicht in ' || t) from unnest(array['public.konten', 'public.kategorien', 'public.buchungen']) t;
select ok(not has_table_privilege('authenticated', 'intern.buchungsnummern', 'SELECT'), 'Zähler der Buchungsnummern nicht lesbar');
select ok(not has_function_privilege('authenticated', f, 'EXECUTE'), 'Triggerfunktion ohne Ausführungsrecht: ' || f)
  from unnest(array['intern.buchung_pruefen()', 'intern.buchung_unveraenderlich()', 'intern.konto_pruefen()', 'intern.kategorie_pruefen()', 'intern.naechste_buchungsnummer(smallint)']) f;
select function_privs_are('public', f, a, 'anon', array[]::text[], 'anon ohne ' || f)
  from (values ('buchen', array['date', 'uuid', 'bigint', 'uuid', 'text', 'text', 'jsonb']), ('umbuchen', array['uuid', 'uuid', 'date', 'bigint', 'text']),
               ('buchung_stornieren', array['uuid', 'text', 'date'])) x(f, a);
select is((select count(*)::int from public.konten), 2, 'genau zwei Konten');
select is((select count(*)::int from public.kategorien), 12, 'Kategorien vorbelegt (mit Teilhabe, F3a)');

-- ---------- Kassenwart ----------
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select lives_ok($$ update public.konten set anfangsbestand = 102000, stichtag = intern.heute() - 30 where art = 'giro' $$, 'Anfangsbestand Girokonto');
select lives_ok($$ update public.konten set anfangsbestand = 4110, stichtag = intern.heute() - 30 where art = 'bar' $$, 'Anfangsbestand Barkasse');
select throws_ok($$ update public.konten set anfangsbestand = -1 where art = 'bar' $$, '23514', null, 'Barkasse nicht negativ');
select throws_ok($$ update public.konten set stichtag = intern.heute() + 1 where art = 'bar' $$, '23514', null, 'Stichtag nicht in der Zukunft');

select lives_ok($$ select public.buchen(intern.heute() - 1, (select giro from k), -21400, (select kita from k), 'Spielzeugkiste Wildeshausen', 'Bausteine für die Igelgruppe', pg_temp.beleg(1)) $$, 'Ausgabe buchen');
select results_eq($$ select nummer ~ ('^' || extract(year from datum) || '-[0-9]{4}$'), art, betrag, erfasst_von_mitglied::text from public.buchungen $$,
  $$ values (true, 'ausgabe', -21400::bigint, '10000000-0000-4000-8000-000000000003') $$, 'Nummer je Geschäftsjahr, Art aus dem Vorzeichen, Erfasser');
select throws_ok($$ select public.buchen(intern.heute(), (select giro from k), 5000, (select kita from k), 'X', 'Y') $$, '23514', null, 'Kategorie passt nicht (Einnahme auf Ausgabe-Kategorie)');
select throws_ok($$ select public.buchen(intern.heute() + 1, (select giro from k), -100, (select kita from k), 'X', 'Y', pg_temp.beleg(3)) $$, '23514', null, 'nicht in der Zukunft');
select throws_ok($$ select public.buchen(intern.heute() - 31, (select giro from k), -100, (select kita from k), 'X', 'Y', pg_temp.beleg(4)) $$, '23514', null, 'nicht vor dem Stichtag');
select throws_ok($$ select public.buchen(intern.heute(), (select giro from k), 0, (select kita from k), 'X', 'Y') $$, '23514', null, 'Betrag nicht 0');
select throws_ok($$ select public.buchen(intern.heute(), (select giro from k), -100, (select kita from k), '', 'Y', pg_temp.beleg(6)) $$, '23514', null, 'Gegenpartei nötig');
select throws_ok($$ select public.buchen(intern.heute(), (select bar from k), -5000, (select einkauf from k), 'Elterncafé', 'Zutaten', pg_temp.beleg(7)) $$, '23514', null, 'Barkasse nicht unter 0');
select lives_ok($$ select public.buchen(intern.heute() - 5, (select bar from k), 6350, (select verkauf from k), 'Elterncafé', 'Kuchenverkauf') $$, 'Bareinnahme');
select throws_ok($$ select public.buchen(intern.heute() - 10, (select bar from k), -5000, (select einkauf from k), 'Elterncafé', 'Zutaten', pg_temp.beleg(9)) $$, '23514', null, 'rückdatiert: Barkasse wäre an dem Tag negativ');
select lives_ok($$ select public.buchen(intern.heute() - 5, (select bar from k), -1840, (select einkauf from k), 'Elterncafé', 'Zutaten, Becher', pg_temp.beleg(10)) $$, 'Barausgabe');
savepoint genau_null;
select lives_ok($$ select public.buchen(intern.heute() - 4, (select bar from k), -(4110 + 6350 - 1840), (select einkauf from k), 'Elterncafé', 'Rest', pg_temp.beleg(50)) $$, 'Barkasse genau auf 0');
rollback to savepoint genau_null;
select lives_ok($$ select public.umbuchen((select bar from k), (select giro from k), intern.heute(), 6000, 'Einzahlung Elterncafé') $$, 'Umbuchung Bar → Giro');
select throws_ok($$ select public.umbuchen((select bar from k), (select bar from k), intern.heute(), 100, null) $$, '23514', null, 'Umbuchung zwischen zwei Konten');
select throws_ok($$ select public.umbuchen((select bar from k), (select giro from k), intern.heute(), 99999, null) $$, '23514', null, 'Umbuchung deckt die Barkasse nicht');
select results_eq($$ select (select stand from public.kontostaende s where s.konto_id = k.giro), (select stand from public.kontostaende s where s.konto_id = k.bar) from k $$,
  $$ values (102000::bigint - 21400 + 6000, 4110::bigint + 6350 - 1840 - 6000) $$, 'Kontostände');
select is((select sum(betrag)::int from public.buchungen where art = 'umbuchung'), 0, 'Umbuchung gleicht sich aus');

-- Storno
select throws_ok($$ select public.buchung_stornieren((select id from public.buchungen where betrag = -21400), 'x', intern.heute() - 2) $$, '23514', null, 'Storno nicht vor der Buchung');
select throws_ok($$ select public.buchung_stornieren((select id from public.buchungen where betrag = -21400), 'x', intern.heute() + 1) $$, '23514', null, 'Storno nicht in der Zukunft');
select lives_ok($$ select public.buchung_stornieren((select id from public.buchungen where betrag = -21400), 'Betrag vertippt', intern.heute() - 1) $$, 'Ausgabe stornieren (am Tag der Buchung)');
select results_eq($$ select betrag, art, text like 'Storno zu %', storno_grund, kategorie_id = (select kita from k), datum = intern.heute() - 1 from public.buchungen where storno_von is not null $$,
  $$ values (21400::bigint, 'storno', true, 'Betrag vertippt', true, true) $$, 'Gegenbuchung mit umgekehrtem Betrag und Grund');
select throws_ok($$ select public.buchung_stornieren((select id from public.buchungen where betrag = -21400), 'nochmal') $$, '23514', null, 'nicht doppelt');
select throws_ok($$ select public.buchung_stornieren((select id from public.buchungen where art = 'storno'), 'x') $$, '23514', null, 'Gegenbuchung nicht stornieren');
select throws_ok($$ select public.buchung_stornieren((select id from public.buchungen where betrag = -1840), '') $$, '23514', null, 'Grund nötig');
select throws_ok($$ select public.buchung_stornieren((select id from public.buchungen where betrag = 6350), 'x') $$, '23514', null, 'Storno der Bareinnahme deckt die Barkasse nicht');
select lives_ok($$ select public.buchung_stornieren((select id from public.buchungen where art = 'umbuchung' and betrag < 0), 'falsches Konto') $$, 'Umbuchung stornieren');
select is((select count(*)::int from public.buchungen where art = 'storno' and umbuchung_id is not null), 2, 'Umbuchung als Ganzes storniert');
select throws_ok($$ select public.buchung_stornieren((select id from public.buchungen where art = 'umbuchung' and betrag > 0), 'x') $$, '23514', null, 'andere Hälfte schon storniert');

-- unveränderlich
select throws_ok($$ update public.buchungen set text = 'x' $$, '42501', null, 'Kassenwart ändert keine Buchung');
select throws_ok($$ delete from public.buchungen $$, '42501', null, 'Kassenwart löscht keine Buchung');
select throws_ok($$ update public.konten set anfangsbestand = 1 where art = 'giro' $$, '23514', null, 'Anfangsbestand fest, sobald gebucht');
select throws_ok($$ update public.konten set stichtag = intern.heute() - 40 where art = 'giro' $$, '23514', null, 'Stichtag fest, sobald gebucht');
select throws_ok($$ select public.buchen(intern.heute(), (select giro from k), -100, (select kita from k), E'Spielzeug\nkiste', 'Y', pg_temp.beleg(12)) $$, '23514', null, 'keine Steuerzeichen');
select lives_ok($$ update public.konten set bezeichnung = 'Girokonto Beispielbank' where art = 'giro' $$, 'Bezeichnung änderbar');

-- Kategorien
select throws_ok($$ update public.kategorien set bereich = 'wirtschaftlich' where name = 'Anschaffungen für die Kita' $$, '23514', null, 'Bereich einer benutzten Kategorie fest');
select throws_ok($$ update public.kategorien set richtung = 'einnahme' where name = 'Anschaffungen für die Kita' $$, '23514', null, 'Richtung einer benutzten Kategorie fest');
select throws_ok($$ delete from public.kategorien where name = 'Anschaffungen für die Kita' $$, '23503', null, 'benutzte Kategorie nicht löschen (nur ausblenden)');
select lives_ok($$ update public.kategorien set name = 'Anschaffungen Kita' where name = 'Anschaffungen für die Kita' $$, 'umbenennen');
select throws_ok($$ update public.kategorien set aktiv = false where schluessel = 'mitgliedsbeitraege' $$, '23514', null, 'Mitgliedsbeiträge bleiben aktiv');
select throws_ok($$ delete from public.kategorien where schluessel = 'mitgliedsbeitraege' $$, '23514', null, 'Kategorie der App nicht löschen');
select lives_ok($$ insert into public.kategorien (name, bereich, richtung) values ('Flohmarkt', 'wirtschaftlich', 'einnahme') $$, 'Kategorie anlegen');
select throws_ok($$ insert into public.kategorien (name, bereich, richtung) values ('flohmarkt ', 'ideell', 'einnahme') $$, '23505', null, 'Name eindeutig');
select lives_ok($$ delete from public.kategorien where name = 'Flohmarkt' $$, 'unbenutzte Kategorie löschen');
select lives_ok($$ update public.kategorien set aktiv = false where name = 'Zinsen' $$, 'ausblenden');
select throws_ok($$ select public.buchen(intern.heute(), (select giro from k), 12, (select id from public.kategorien where name = 'Zinsen'), 'Beispielbank', 'Zinsen') $$, '23514', null, 'ausgeblendete Kategorie nicht buchen');
select ok((select count(*) from public.audit_log where tabelle in ('konten', 'kategorien', 'buchungen')) > 0, 'Kassenwart liest das Protokoll der Kasse');
reset role;

-- Nummernkreis je Geschäftsjahr, auch über 9999
select is(intern.naechste_buchungsnummer(2031::smallint), '2031-0001', 'neues Jahr beginnt bei 0001');
select is(intern.naechste_buchungsnummer(2032::smallint), '2032-0001', 'eigener Zähler je Jahr');
update intern.buchungsnummern set letzte = 9999 where jahr = 2031;
select is(intern.naechste_buchungsnummer(2031::smallint), '2031-10000', 'fünfstellig ab 10000');

-- auch im SQL Editor (postgres) unveränderlich
select throws_ok($$ update public.buchungen set betrag = 1 where art = 'ausgabe' $$, '42501', null, 'postgres ändert keine Buchung');
select throws_ok($$ delete from public.buchungen $$, '42501', null, 'postgres löscht keine Buchung');
select throws_ok($$ truncate public.buchungen cascade $$, '42501', null, 'postgres leert die Buchungen nicht');
select throws_ok($$ truncate public.konten cascade $$, '42501', null, 'auch nicht über cascade');
select throws_ok($$ update public.konten set art = 'bar' where art = 'giro' $$, '23514', null, 'Art eines Kontos fest (auch postgres)');

-- ---------- übrige Rollen ----------
-- Konto ändern, Kategorie ändern und löschen: die Policies lassen keine Zeile zu (0 Zeilen)
create function pg_temp.schreibt_nicht() returns int language plpgsql as $$
declare n int; summe int := 0;
begin
  update public.konten set bezeichnung = 'X' where art = 'bar';
  get diagnostics n = row_count; summe := summe + n;
  update public.kategorien set name = 'X' where name = 'Spenden';
  get diagnostics n = row_count; summe := summe + n;
  delete from public.kategorien where name = 'Bankgebühren';
  get diagnostics n = row_count; summe := summe + n;
  return summe;
end $$;
grant execute on function pg_temp.schreibt_nicht() to authenticated;

create function pg_temp.lesend(uid uuid, wer text) returns setof text language plpgsql as $$
begin
  perform pg_temp.als(uid);
  return next ok((select count(*) from public.buchungen) > 0 and (select count(*) from public.konten) = 2 and (select count(*) from public.kontostaende) = 2, wer || ' liest die Kasse');
  return next ok((select count(*) from public.audit_log where tabelle = 'buchungen') > 0, wer || ' liest das Protokoll der Buchungen');
  return next throws_ok($q$ select public.buchen(intern.heute(), (select giro from k), 100, (select beitraege from k), 'X', 'Y') $q$, '42501', null, wer || ' bucht nicht');
  return next throws_ok($q$ select intern.buchen(intern.heute(), (select giro from k), 100, (select beitraege from k), 'X', 'Y') $q$, '42501', null, wer || ' bucht nicht (direkt)');
  return next throws_ok($q$ select public.umbuchen((select bar from k), (select giro from k), intern.heute(), 1, null) $q$, '42501', null, wer || ' bucht nicht um');
  return next throws_ok($q$ select public.buchung_stornieren((select id from public.buchungen where betrag = -1840), 'x') $q$, '42501', null, wer || ' storniert nicht');
  return next throws_ok($q$ select intern.umbuchen((select bar from k), (select giro from k), intern.heute(), 1, null) $q$, '42501', null, wer || ' bucht nicht um (direkt)');
  return next throws_ok($q$ select intern.buchung_stornieren((select id from public.buchungen where betrag = -1840), 'x') $q$, '42501', null, wer || ' storniert nicht (direkt)');
  return next is((select count(*)::int from public.kategorien), 12, wer || ' liest die Kategorien');
  return next is(pg_temp.schreibt_nicht(), 0, wer || ' ändert kein Konto und keine Kategorie');
  return next throws_ok($q$ insert into public.kategorien (name, bereich, richtung) values ('Test', 'ideell', 'einnahme') $q$, '42501', null, wer || ' legt keine Kategorie an');
  reset role;
end $$;
select * from pg_temp.lesend('00000000-0000-4000-8000-000000000001', 'Vorsitz');
select * from pg_temp.lesend('00000000-0000-4000-8000-000000000002', 'stellv. Vorsitz');
select * from pg_temp.lesend('00000000-0000-4000-8000-000000000004', 'Schriftwart (Kassenprüfer)');
select * from pg_temp.lesend('00000000-0000-4000-8000-0000000000a1', 'Administrator');

create function pg_temp.ohne(uid uuid, wer text) returns setof text language plpgsql as $$
begin
  perform pg_temp.als(uid);
  return next is((select count(*)::int from public.buchungen) + (select count(*)::int from public.konten) + (select count(*)::int from public.kategorien)
    + (select count(*)::int from public.kontostaende), 0, wer || ' liest nichts aus der Kasse');
  return next is((select count(*)::int from public.audit_log where tabelle in ('konten', 'kategorien', 'buchungen')), 0, wer || ' liest kein Protokoll der Kasse');
  return next throws_ok($q$ select public.buchen(intern.heute(), (select giro from k), 100, (select beitraege from k), 'X', 'Y') $q$, '42501', null, wer || ' bucht nicht');
  return next throws_ok($q$ select public.umbuchen((select bar from k), (select giro from k), intern.heute(), 1, null) $q$, '42501', null, wer || ' bucht nicht um');
  return next throws_ok($q$ select public.buchung_stornieren('00000000-0000-4000-8000-000000000000', 'x') $q$, '42501', null, wer || ' storniert nicht');
  return next is(pg_temp.schreibt_nicht(), 0, wer || ' ändert kein Konto und keine Kategorie');
  return next throws_ok($q$ insert into public.kategorien (name, bereich, richtung) values ('Test', 'ideell', 'einnahme') $q$, '42501', null, wer || ' legt keine Kategorie an');
  reset role;
end $$;
select * from pg_temp.ohne('00000000-0000-4000-8000-000000000005', 'Mitglied ohne Amt');
select * from pg_temp.ohne('00000000-0000-4000-8000-0000000000b1', 'Konto ohne Mitglied');
select * from pg_temp.ohne('00000000-0000-4000-8000-000000000006', 'früherer Kassenwart');
set local role anon;
select throws_ok($$ select count(*) from public.buchungen $$, '42501', null, 'anon liest keine Buchungen');
select throws_ok($$ select count(*) from public.konten $$, '42501', null, 'anon liest keine Konten');
reset role;

select * from finish();
rollback;
