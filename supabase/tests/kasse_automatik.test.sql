-- K1c (ADR 0018): Zahlungen zum Beitrag buchen automatisch – Überweisung auf Giro, bar in die Barkasse, Storno als
-- Gegenbuchung, vor dem Stichtag nichts; Lastschriftlauf als eine Sammelbuchung, Rücklastschrift genau einmal als
-- Ausgabe; wer Zahlungen erfasst, bucht damit, ohne selbst buchen zu dürfen.
begin;
select * from no_plan();

create function pg_temp.als(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
$$;

create temp table d as select date_trunc('month', intern.heute())::date as m;
grant select on d to authenticated;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000000001', 'anna.beispiel@example.org'),
  ('00000000-0000-4000-8000-000000000003', 'carla.kasse@example.org'),
  ('00000000-0000-4000-8000-0000000000a1', 'admin@example.org');
insert into public.mitglieder (id, art, vorname, nachname, organisation, eingetreten_am) values
  ('10000000-0000-4000-8000-000000000001', 'natuerlich', 'Anna', 'Beispiel', null, '2024-01-01'),
  ('10000000-0000-4000-8000-000000000003', 'natuerlich', 'Carla', 'Kasse', null, '2024-01-01');
-- Emil und Krümel: Beitragsjahr beginnt in diesem Monat
insert into public.mitglieder (id, art, vorname, nachname, organisation, eingetreten_am)
select x.id::uuid, x.art::public.mitglied_art, x.vn, x.nn, x.org, (d.m - interval '12 months')::date from d, (values
  ('10000000-0000-4000-8000-000000000005', 'natuerlich', 'Emil', 'Regenbogen', null),
  ('10000000-0000-4000-8000-000000000006', 'juristisch', null, null, 'Bäckerei Krümel GmbH')) x(id, art, vn, nn, org);
insert into public.beitraege (mitglied_id, betrag, einzugsmonat)
select x.mitglied::uuid, x.betrag, extract(month from d.m)::smallint from d, (values
  ('10000000-0000-4000-8000-000000000005', 2400), ('10000000-0000-4000-8000-000000000006', 12000)) x(mitglied, betrag);
insert into public.profile (user_id, mitglied_id) values
  ('00000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001'),
  ('00000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000003');
insert into public.administratoren (user_id) values ('00000000-0000-4000-8000-0000000000a1');
insert into public.aemter (mitglied_id, amt, von) values
  ('10000000-0000-4000-8000-000000000001', 'vorsitz', '2024-01-01'),
  ('10000000-0000-4000-8000-000000000003', 'kassenwart', '2024-01-01');
insert into public.sollstellungen (id, mitglied_id, beitragsjahr_beginn, faellig_am, einzug_am, betrag)
select x.id::uuid, x.mitglied::uuid, d.m, d.m, d.m, x.betrag from d, (values
  ('30000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000005', 2400),
  ('30000000-0000-4000-8000-000000000006', '10000000-0000-4000-8000-000000000006', 12000)) x(id, mitglied, betrag);
update public.konten set anfangsbestand = 0, stichtag = intern.heute() - 30, eingerichtet_am = now() where art = 'bar';

create temp table k as select (select id from public.konten where art = 'giro') as giro, (select id from public.konten where art = 'bar') as bar,
  (select id from public.kategorien where schluessel = 'mitgliedsbeitraege') as beitraege, (select id from public.kategorien where name = 'Wareneinkauf') as einkauf;
grant select on k to authenticated;

-- Beleg für Ausgaben (K2b): Datei im Bucket anlegen (wie die Storage-API) und als Liste für buchen zurückgeben
create function pg_temp.beleg(n int) returns jsonb language plpgsql as $f$
declare p text := to_char(intern.heute(), 'YYYY') || '/00000000-0000-4000-8000-' || lpad(n::text, 12, '0') || '.jpg';
begin
  insert into storage.objects (bucket_id, name, metadata) values ('belege', p, '{"mimetype": "image/jpeg", "size": 1000}') on conflict do nothing;
  return jsonb_build_array(jsonb_build_object('pfad', p, 'sha256', repeat('a', 64)));
end $f$;
grant execute on function pg_temp.beleg(int) to authenticated;

select ok(not has_function_privilege('authenticated', f, 'EXECUTE'), 'kein Ausführungsrecht: ' || f)
  from unnest(array['intern.zahlung_buchen()', 'intern.mitglied_name(uuid)', 'intern.beitragsjahr_text(date)']) f;
select is((select richtung from public.kategorien where schluessel = 'mitgliedsbeitraege'), 'beide', 'Mitgliedsbeiträge für Rücklastschriften auch als Ausgabe');
select ok(not has_table_privilege('service_role', 'public.zahlungen', 'INSERT') and not has_table_privilege('service_role', 'public.zahlungen', 'UPDATE')
  and not has_table_privilege('service_role', 'public.buchungen', 'INSERT'), 'Edge Functions schreiben weder Zahlungen noch Buchungen');
select ok(has_function_privilege('authenticated', f, 'EXECUTE') and not has_function_privilege('anon', f, 'EXECUTE'), 'Rechte erhalten: ' || f)
  from unnest(array['intern.lastschriftlauf_gutschreiben(uuid,date)', 'intern.ruecklastschrift_erfassen(uuid,date,text)', 'intern.buchen(date,uuid,bigint,uuid,text,text,jsonb)']) f;
select throws_ok($$ update public.kategorien set richtung = 'einnahme' where schluessel = 'mitgliedsbeitraege' $$, '23514', null, 'Richtung der Mitgliedsbeiträge fest');
select lives_ok($$ update public.kategorien set richtung = 'beide' where name = 'Spenden' $$, 'Erweitern auf „beides“ erlaubt');

-- ---------- Girokonto noch nicht eingerichtet: Zahlung bucht nicht; Einrichten bucht nach ----------
select pg_temp.als('00000000-0000-4000-8000-000000000001');
select lives_ok($$ insert into public.zahlungen (sollstellung_id, eingang_am, betrag, art) values ('30000000-0000-4000-8000-000000000005', intern.heute() - 1, 1000, 'ueberweisung') $$, 'Vorsitz erfasst eine Überweisung');
select is((select count(*)::int from public.buchungen), 0, 'Girokonto nicht eingerichtet: noch keine Buchung (Anfangsbestand bleibt änderbar)');
select throws_ok($$ select public.konto_einrichten((select giro from k), 0, intern.heute() - 30) $$, '42501', null, 'nur der Kassenwart richtet ein');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select throws_ok($$ select public.konto_einrichten((select bar from k), 0, intern.heute() - 30) $$, '23514', null, 'nur einmal');
select lives_ok($$ select public.konto_einrichten((select giro from k), 0, intern.heute() - 30) $$, 'Kassenwart richtet das Girokonto ein');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000001');
select results_eq($$ select konto_id = (select giro from k), betrag, art, kategorie_id = (select beitraege from k), gegenpartei, text ~ '^Mitgliedsbeitrag [0-9]{2}/[0-9]{4}–[0-9]{2}/[0-9]{4} · Überweisung$',
    mitglied_id::text, erfasst_von_mitglied::text from public.buchungen $$,
  $$ values (true, 1000::bigint, 'einnahme', true, 'Emil Regenbogen', true, '10000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000003') $$,
  'nachgebucht: Einnahme auf dem Girokonto, Gegenpartei = Mitglied, gebucht mit der Einrichtung (Kassenwart)');
select lives_ok($$ insert into public.zahlungen (sollstellung_id, eingang_am, betrag, art) values ('30000000-0000-4000-8000-000000000005', intern.heute(), 50, 'ueberweisung') $$, 'Vorsitz erfasst noch eine Überweisung');
select is((select erfasst_von_mitglied::text from public.buchungen where betrag = 50), '10000000-0000-4000-8000-000000000001', 'danach bucht sie sofort (erfasst vom Vorsitz)');
select lives_ok($$ insert into public.zahlungen (sollstellung_id, eingang_am, betrag, art) values ('30000000-0000-4000-8000-000000000006', intern.heute(), 500, 'bar') $$, 'Vorsitz erfasst eine Barzahlung');
select is((select konto_id = (select bar from k) and gegenpartei = 'Bäckerei Krümel GmbH' and text like '% · bar' from public.buchungen where betrag = 500), true, 'Barzahlung in die Barkasse');
select throws_ok($$ select public.buchen(intern.heute(), (select giro from k), 100, (select beitraege from k), 'X', 'Y') $$, '42501', null, 'Vorsitz bucht trotzdem nicht selbst');
select lives_ok($$ insert into public.zahlungen (sollstellung_id, eingang_am, betrag, art) values ('30000000-0000-4000-8000-000000000005', intern.heute() - 30, 100, 'ueberweisung') $$, 'Zahlung genau am Stichtag');
select is((select count(*)::int from public.buchungen where betrag = 100), 1, 'am Stichtag gebucht');
select lives_ok($$ insert into public.zahlungen (sollstellung_id, eingang_am, betrag, art) values ('30000000-0000-4000-8000-000000000005', intern.heute() - 40, 200, 'ueberweisung') $$, 'Zahlung vor dem Stichtag');
select is((select count(*)::int from public.buchungen where betrag = 200), 0, 'vor dem Stichtag keine Buchung');
select lives_ok($$ update public.zahlungen set storniert_am = now(), storno_grund = 'doppelt' where betrag = 200 $$, 'Storno der Zahlung vor dem Stichtag');
select is((select count(*)::int from public.buchungen where art = 'storno'), 0, '… bucht auch nichts');
select lives_ok($$ update public.zahlungen set storniert_am = now(), storno_grund = E'falsches\nMitglied' where betrag = 1000 $$, 'Vorsitz storniert die Überweisung (Grund mit Zeilenumbruch)');
select results_eq($$ select betrag, storno_grund, storno_von = (select id from public.buchungen where betrag = 1000), zahlung_id is null, datum = intern.heute() - 1 from public.buchungen where art = 'storno' $$,
  $$ values (-1000::bigint, 'falsches Mitglied', true, true, true) $$, 'Gegenbuchung zum Datum der Buchung, Grund der Zahlung ohne Steuerzeichen');
reset role;

-- ---------- Barkasse reicht nicht für das Storno ----------
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select throws_ok($$ select public.buchen(intern.heute(), (select giro from k), -500, (select beitraege from k), 'Emil', 'Rückzahlung', pg_temp.beleg(101)) $$, '23514', null, 'keine Ausgabe in Mitgliedsbeiträge von Hand (§ 4 Abs. 5)');
select lives_ok($$ select public.buchen(intern.heute(), (select bar from k), -500, (select einkauf from k), 'Elterncafé', 'Zutaten', pg_temp.beleg(102)) $$, 'Barkasse ausgegeben');
select throws_ok($$ update public.zahlungen set storniert_am = now(), storno_grund = 'x' where betrag = 500 $$, '23514', null, 'Bar-Storno ohne Deckung abgewiesen');
select is((select storniert_am from public.zahlungen where betrag = 500), null, 'Zahlung bleibt gültig');
select throws_ok($$ select public.buchung_stornieren((select id from public.buchungen where betrag = 500), 'x') $$, '23514', null, 'Buchung aus einer Zahlung nicht direkt stornieren');
reset role;

-- ---------- Administrator ----------
select pg_temp.als('00000000-0000-4000-8000-0000000000a1');
select lives_ok($$ insert into public.zahlungen (sollstellung_id, eingang_am, betrag, art) values ('30000000-0000-4000-8000-000000000006', intern.heute(), 300, 'ueberweisung') $$, 'Administrator erfasst eine Zahlung');
select is((select count(*)::int from public.buchungen where betrag = 300 and erfasst_von_mitglied is null), 1, 'bucht (Erfasser ohne Mitglied)');
reset role;

-- ---------- Lastschriftlauf und Rücklastschrift ----------
update public.verein_intern set iban = 'DE02120300000000202051', glaeubiger_id = 'DE98ZZZ09999999999';
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select lives_ok($$ select public.mandat_erfassen('10000000-0000-4000-8000-000000000005', 'Emil Regenbogen', 'DE89370400440532013000', intern.heute() - 50) $$, 'Mandat');
reset role;
insert into public.lastschrift_laeufe (id, monat, faellig_am, nachricht_id) select '40000000-0000-4000-8000-000000000001', m, m, 'FVS-TEST-1' from d;
insert into public.lastschriften (id, lauf_id, sollstellung_id, mandat_id, mitglied_id, betrag, end_to_end_id)
select '50000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000005', id, mitglied_id, 1400, 'FVS-TEST-E1'
  from public.mandate where mitglied_id = '10000000-0000-4000-8000-000000000005';
insert into public.lastschriften (id, lauf_id, sollstellung_id, mandat_id, mitglied_id, betrag, end_to_end_id)
select '50000000-0000-4000-8000-000000000002', '40000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000006', id, '10000000-0000-4000-8000-000000000006', 1000, 'FVS-TEST-E2'
  from public.mandate where mitglied_id = '10000000-0000-4000-8000-000000000005';
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select lives_ok($$ select public.lastschriftlauf_gutschreiben('40000000-0000-4000-8000-000000000001', intern.heute()) $$, 'Einzug gutgeschrieben');
select results_eq($$ select betrag, konto_id = (select giro from k), gegenpartei like 'Beitragslauf %', text, zahlung_id is null from public.buchungen where lauf_id is not null $$,
  $$ values (2400::bigint, true, true, 'Sammellastschrift · 2 Beiträge', true) $$, 'eine Sammelbuchung je Lauf über die Summe');
create temp table vorher as select count(*) as n from public.buchungen;
select throws_ok($$ select public.lastschriftlauf_gutschreiben('40000000-0000-4000-8000-000000000001', intern.heute()) $$, '23514', null, 'nicht zweimal gutschreiben');
select is((select count(*) from public.buchungen), (select n from vorher), '… und nichts zusätzlich gebucht');
select is((select count(*)::int from public.buchungen b join public.zahlungen z on z.id = b.zahlung_id where z.art = 'lastschrift'), 0, 'Lastschrift-Zahlungen buchen nicht einzeln');
select lives_ok($$ select public.ruecklastschrift_erfassen('50000000-0000-4000-8000-000000000001', intern.heute(), 'MD06') $$, 'Rücklastschrift');
select results_eq($$ select betrag, art, text, gegenpartei, mitglied_id::text from public.buchungen where lastschrift_id is not null $$,
  $$ values (-1400::bigint, 'ausgabe', 'Rücklastschrift', 'Emil Regenbogen', '10000000-0000-4000-8000-000000000005') $$, 'genau eine Ausgabe ohne Rückgabecode');
select is((select count(*)::int from public.buchungen where art = 'storno'), 1, 'Storno der Lastschrift-Zahlung bucht nicht zusätzlich');
select throws_ok($$ select public.ruecklastschrift_erfassen('50000000-0000-4000-8000-000000000001', intern.heute(), 'MD06') $$, '23514', null, 'Rücklastschrift nicht zweimal');
select is((select count(*)::int from public.buchungen where lastschrift_id is not null), 1, '… genau eine Ausgabe');
select is((select count(*)::int from public.audit_log where tabelle = 'buchungen' and (neu::text like '%MD06%' or alt::text like '%MD06%')), 0, 'kein Rückgabecode im Protokoll der Buchungen');
select throws_ok($$ select public.buchung_stornieren((select id from public.buchungen where lastschrift_id is not null), 'x') $$, '23514', null, 'Rücklastschrift-Buchung folgt der Rückgabe (nicht direkt stornieren)');
select lives_ok($$ select public.buchung_stornieren((select id from public.buchungen where lauf_id is not null), 'falsches Datum') $$, 'Sammelbuchung lässt sich korrigieren');
select is((select stand::int from public.kontostaende where konto_id = (select giro from k)), 50 + 100 + 300 + 2400 - 1400 - 2400, 'Girokonto: Zahlungen, Sammelbuchung, Rücklastschrift und Korrektur gehen auf');
reset role;

select * from finish();
rollback;
