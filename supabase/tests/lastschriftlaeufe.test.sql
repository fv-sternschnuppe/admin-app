-- B5d (ADR 0017): Lastschriftläufe – nur Kassenwart; Auswahl (Mandat, Vorabinformation, offen), Gutschrift als
-- Zahlung „Lastschrift“, Rücklastschrift storniert und beendet bei AC04/MD01 das Mandat; Lastschrift-Zahlungen nicht
-- über die API; Rechte je Rolle.
begin;
select * from no_plan();

create function pg_temp.als(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
$$;

-- Daten relativ zu heute: n = Erster des nächsten Monats, v = Erster des Vormonats
create temp table d as select (date_trunc('month', intern.heute()) + interval '1 month')::date as n,
                              (date_trunc('month', intern.heute()) - interval '1 month')::date as v;
grant select on d to authenticated;
-- Einzug am ersten Bankarbeitstag ab n
create temp table f as select min(x)::date as faellig from d, generate_series(d.n, d.n + 6, interval '1 day') x where intern.bankarbeitstag(x::date);
grant select on f to authenticated;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000000001', 'anna.beispiel@example.org'),
  ('00000000-0000-4000-8000-000000000003', 'carla.kasse@example.org'),
  ('00000000-0000-4000-8000-000000000004', 'david.schreiber@example.org'),
  ('00000000-0000-4000-8000-0000000000a1', 'admin@example.org'),
  ('00000000-0000-4000-8000-000000000002', 'ben.muster@example.org'),
  ('00000000-0000-4000-8000-000000000009', 'emil.regenbogen@example.org'),
  ('00000000-0000-4000-8000-0000000000b1', 'ohne-mitglied@example.org');
insert into public.mitglieder (id, art, vorname, nachname, eingetreten_am) values
  ('10000000-0000-4000-8000-000000000001', 'natuerlich', 'Anna', 'Beispiel', '2025-11-01'),
  ('10000000-0000-4000-8000-000000000003', 'natuerlich', 'Carla', 'Kasse', '2025-11-01'),
  ('10000000-0000-4000-8000-000000000004', 'natuerlich', 'David', 'Schreiber', '2025-11-01'),
  ('10000000-0000-4000-8000-000000000002', 'natuerlich', 'Ben', 'Stellvertreter', '2025-11-01');
-- Emil: Einzug im nächsten Monat (Stundung); Krümel: ohne Mandat; Sonne: Vorabinformation zu spät; Ben: Einzug im Vormonat
insert into public.mitglieder (id, art, vorname, nachname, organisation, eingetreten_am)
select x.id::uuid, x.art::public.mitglied_art, x.vn, x.nn, x.org, x.ein from d, (values
  ('10000000-0000-4000-8000-000000000005', 'natuerlich', 'Emil', 'Regenbogen', null, (select n - interval '2 months' from d)::date),
  ('10000000-0000-4000-8000-000000000006', 'juristisch', null, null, 'Bäckerei Krümel GmbH', (select n - interval '2 months' from d)::date),
  ('10000000-0000-4000-8000-000000000007', 'natuerlich', 'Familie', 'Sonnenschein', null, (select n - interval '2 months' from d)::date),
  ('10000000-0000-4000-8000-000000000008', 'natuerlich', 'Ben', 'Muster', null, (select v from d))) x(id, art, vn, nn, org, ein);
insert into public.beitraege (mitglied_id, betrag, einzugsmonat)
select x::uuid, 2400, extract(month from d.n)::smallint from d, unnest(array['10000000-0000-4000-8000-000000000005',
  '10000000-0000-4000-8000-000000000006', '10000000-0000-4000-8000-000000000007']) x;
insert into public.profile (user_id, mitglied_id) values
  ('00000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001'),
  ('00000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000003'),
  ('00000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000004'),
  ('00000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000002'),
  ('00000000-0000-4000-8000-000000000009', '10000000-0000-4000-8000-000000000005');
insert into public.administratoren (user_id) values ('00000000-0000-4000-8000-0000000000a1');
insert into public.aemter (mitglied_id, amt, von) values
  ('10000000-0000-4000-8000-000000000001', 'vorsitz', '2025-11-01'),
  ('10000000-0000-4000-8000-000000000003', 'kassenwart', '2025-11-01'),
  ('10000000-0000-4000-8000-000000000004', 'schriftwart', '2025-11-01'),
  ('10000000-0000-4000-8000-000000000002', 'stv_vorsitz', '2025-11-01');
update public.verein_intern set iban = 'DE02120300000000202051', glaeubiger_id = 'DE98ZZZ09999999999';
insert into public.sollstellungen (id, mitglied_id, beitragsjahr_beginn, faellig_am, einzug_am, betrag)
select x.id::uuid, x.m::uuid, x.b, x.b, x.e, x.betrag from d, lateral (values
  ('30000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000005', (d.n - interval '2 months')::date, d.n, 2400),
  ('30000000-0000-4000-8000-000000000006', '10000000-0000-4000-8000-000000000006', (d.n - interval '2 months')::date, d.n, 2400),
  ('30000000-0000-4000-8000-000000000007', '10000000-0000-4000-8000-000000000007', (d.n - interval '2 months')::date, d.n, 2400),
  ('30000000-0000-4000-8000-000000000008', '10000000-0000-4000-8000-000000000008', d.v, d.v, 1200)) x(id, m, b, e, betrag);

-- Mandate (Kassenwart)
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select lives_ok($$ select public.mandat_erfassen('10000000-0000-4000-8000-000000000005', 'Emil Regenbogen', 'DE89370400440532013000', intern.heute() - 20) $$, 'Mandat Emil');
select lives_ok($$ select public.mandat_erfassen('10000000-0000-4000-8000-000000000007', 'Sonja Sonnenschein', 'DE12500105170648489890', intern.heute() - 1) $$, 'Mandat Sonne');
select lives_ok($$ select public.mandat_erfassen('10000000-0000-4000-8000-000000000008', 'Ben Muster', 'DE02120300000000202051', intern.heute() - 40) $$, 'Mandat Ben');
reset role;

-- Sonne: zuletzt ein anderer Betrag mitgeteilt (30 €) → Vorabinformation passt nicht zur Sollstellung (24 €)
insert into public.vorabinformationen (mandat_id, mitglied_id, betrag, einzugsmonat, mitgeteilt_am, form)
select m.id, m.mitglied_id, 3000, extract(month from d.n)::smallint, intern.heute(), 'brief'
  from public.mandate m, d where m.mitglied_id = '10000000-0000-4000-8000-000000000007';

-- ---------- Rechte ----------
select table_privs_are('public', t, 'anon', array[]::text[], 'anon ohne Rechte auf ' || t) from unnest(array['lastschrift_laeufe', 'lastschriften']) t;
select table_privs_are('public', t, 'authenticated', array['SELECT'], 'nur lesen (Policy: Kassenwart) auf ' || t) from unnest(array['lastschrift_laeufe', 'lastschriften']) t;
select ok(not has_column_privilege('authenticated', 'public.zahlungen', 'lastschrift_id', 'INSERT'), 'Lastschrift-Bezug nicht über die API');
select function_privs_are('public', 'lastschriftlauf_anlegen', array['date', 'date'], 'anon', array[]::text[], 'anon legt keinen Lauf an');
select function_privs_are('public', 'lastschriftlauf_verwerfen', array['uuid'], 'anon', array[]::text[], 'anon verwirft keinen Lauf');
select function_privs_are('public', 'lastschriftlauf_gutschreiben', array['uuid', 'date'], 'anon', array[]::text[], 'anon schreibt nicht gut');
select function_privs_are('public', 'ruecklastschrift_erfassen', array['uuid', 'date', 'text'], 'anon', array[]::text[], 'anon erfasst keine Rücklastschrift');

-- ---------- Lauf anlegen (Kassenwart) ----------
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select throws_ok($$ select public.lastschriftlauf_anlegen((select n from d), intern.heute()) $$, '23514', null, 'Einzug nach heute');
select throws_ok($$ select public.lastschriftlauf_anlegen((select n + 1 from d), (select faellig from f)) $$, '23514', null, 'Monat ist ein Monatserster');
select throws_ok($$ select public.lastschriftlauf_anlegen((select n from d), (select (n + interval '1 month')::date + 3 from d)) $$, '23514', null, 'Einzug im Monat des Laufs');
reset role;
select ok(not intern.bankarbeitstag('2027-03-26') and not intern.bankarbeitstag('2027-03-29') and not intern.bankarbeitstag('2027-01-01')
  and not intern.bankarbeitstag('2026-12-26') and not intern.bankarbeitstag('2027-05-01') and intern.bankarbeitstag('2027-03-25')
  and intern.bankarbeitstag('2028-04-18') and not intern.bankarbeitstag('2028-04-17'), 'Bankarbeitstage TARGET2 (Karfreitag, Ostermontag, Feiertage)');
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select lives_ok($$ select public.lastschriftlauf_anlegen((select n from d), (select faellig from f)) $$, 'Kassenwart legt den Lauf an');
select results_eq($$ select mitglied_id::text, betrag, end_to_end_id ~ '^FVS-[0-9]{4}-[0-9]{4}-[0-9]{4}$' from public.lastschriften order by mitglied_id $$,
  $$ values ('10000000-0000-4000-8000-000000000005', 2400, true) $$, 'nur Emil: Krümel ohne Mandat, Sonne mit anderem Betrag in der Vorabinformation');
select ok((select nachricht_id ~ '^FVS-[0-9]{6}-[0-9a-f]{8}$' from public.lastschrift_laeufe), 'Nachrichten-ID für die Datei');
select throws_ok($$ select public.lastschriftlauf_anlegen((select n from d), (select faellig from f)) $$, '23505', null, 'ein Lauf je Monat');
select throws_ok($$ update public.mandate set beendet_am = intern.heute(), ende_grund = 'widerruf' where mitglied_id = '10000000-0000-4000-8000-000000000005' $$,
  '23514', null, 'Mandat mit offener Lastschrift nicht beenden');
select throws_ok($$ select public.lastschriftlauf_gutschreiben((select id from public.lastschrift_laeufe), intern.heute()) $$, '23514', null, 'nicht vor dem Einzugstag gutschreiben');
select throws_ok($$ insert into public.zahlungen (sollstellung_id, eingang_am, betrag, art) values ('30000000-0000-4000-8000-000000000005', intern.heute(), 100, 'ueberweisung') $$,
  '23514', null, 'keine Zahlung von Hand, solange die Lastschrift eingereicht ist');
reset role;
select throws_ok($$ update public.sollstellungen set storniert_am = now(), storno_grund = 'x' where id = '30000000-0000-4000-8000-000000000005' $$,
  '23514', null, 'Sollstellung mit eingereichter Lastschrift nicht stornieren (auch nicht im SQL Editor)');
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select throws_ok($$ select public.lastschriftlauf_anlegen(null, null) $$, '23514', null, 'ohne Monat und Datum abgelehnt');
select lives_ok($$ select public.lastschriftlauf_verwerfen((select id from public.lastschrift_laeufe)) $$, 'Lauf verwerfen (nicht eingereicht)');
select lives_ok($$ select public.lastschriftlauf_anlegen((select n from d), (select faellig from f)) $$, 'nach dem Verwerfen neu anlegen');
select is((select count(*)::int from public.lastschrift_laeufe where verworfen_am is null), 1, 'ein gültiger Lauf');
reset role;

-- ---------- Gutschrift und Rücklastschrift (Lauf für den Vormonat: Ben) ----------
insert into public.lastschrift_laeufe (id, monat, faellig_am, nachricht_id) select '40000000-0000-4000-8000-000000000001', v, v, 'FVS-TEST-1' from d;
insert into public.lastschriften (id, lauf_id, sollstellung_id, mandat_id, mitglied_id, betrag, end_to_end_id)
select '50000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000008', m.id, m.mitglied_id, 1200, 'FVS-TEST-E1'
  from public.mandate m where m.mitglied_id = '10000000-0000-4000-8000-000000000008';
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select throws_ok($$ select public.ruecklastschrift_erfassen('50000000-0000-4000-8000-000000000001', intern.heute(), 'MD06') $$, '23514', null, 'Rücklastschrift erst nach der Gutschrift');
select throws_ok($$ select public.lastschriftlauf_gutschreiben('40000000-0000-4000-8000-000000000001', intern.heute() + 1) $$, '23514', null, 'Gutschrift nicht in der Zukunft');
select lives_ok($$ select public.lastschriftlauf_gutschreiben('40000000-0000-4000-8000-000000000001', (select v from d)) $$, 'Einzug gutgeschrieben');
select results_eq($$ select art, betrag, eingang_am, lastschrift_id::text from public.zahlungen where mitglied_id = '10000000-0000-4000-8000-000000000008' $$,
  $$ select 'lastschrift'::text, 1200, v, '50000000-0000-4000-8000-000000000001'::text from d $$, 'Zahlung „Lastschrift“ zum Tag der Gutschrift');
select is((select letzter_einzug from public.mandate where mitglied_id = '10000000-0000-4000-8000-000000000008'), (select v from d), 'letzter Einzug am Mandat');
select throws_ok($$ select public.lastschriftlauf_verwerfen('40000000-0000-4000-8000-000000000001') $$, '23514', null, 'gutgeschrieben: nicht mehr verwerfen');
select throws_ok($$ update public.zahlungen set storniert_am = now(), storno_grund = 'x' where mitglied_id = '10000000-0000-4000-8000-000000000008' $$,
  '42501', null, 'Lastschrift-Zahlung nicht direkt stornieren');
select throws_ok($$ insert into public.zahlungen (sollstellung_id, eingang_am, betrag, art) values ('30000000-0000-4000-8000-000000000006', intern.heute(), 100, 'lastschrift') $$,
  '42501', null, 'keine Lastschrift-Zahlung von Hand');
select throws_ok($$ select public.ruecklastschrift_erfassen('50000000-0000-4000-8000-000000000001', intern.heute(), null) $$, '23514', null, 'Grund nötig');
select is((select count(*)::int from public.audit_log where tabelle in ('lastschrift_laeufe', 'lastschriften')) > 0, true, 'Kassenwart liest das Protokoll der Läufe');
select throws_ok($$ select public.ruecklastschrift_erfassen('50000000-0000-4000-8000-000000000001', intern.heute(), 'kaputt') $$, '23514', null, 'Grund als Code');
select lives_ok($$ select public.ruecklastschrift_erfassen('50000000-0000-4000-8000-000000000001', intern.heute(), 'MD01') $$, 'Rücklastschrift „kein Mandat“');
select is((select storno_grund from public.zahlungen where mitglied_id = '10000000-0000-4000-8000-000000000008'), 'Rücklastschrift MD01', 'Zahlung storniert – Beitrag wieder offen');
select is((select ende_grund from public.mandate where mitglied_id = '10000000-0000-4000-8000-000000000008'), 'kein_mandat', 'Mandat beendet (MD01)');
select throws_ok($$ select public.ruecklastschrift_erfassen('50000000-0000-4000-8000-000000000001', intern.heute(), 'MD06') $$, '23514', null, 'nur einmal');
reset role;

-- ---------- übrige Rollen ----------
create function pg_temp.abgelehnt(uid uuid, wer text) returns setof text language plpgsql as $$
declare n int;
begin
  perform pg_temp.als(uid);
  return next is((select count(*)::int from public.lastschrift_laeufe) + (select count(*)::int from public.lastschriften), 0, wer || ' liest keine Läufe');
  return next throws_ok($q$ select public.lastschriftlauf_verwerfen((select id from public.lastschrift_laeufe limit 1)) $q$, '42501', null, wer || ' verwirft keinen Lauf');
  return next throws_ok($q$ select public.lastschriftlauf_anlegen((select n from d), (select faellig from f)) $q$, '42501', null, wer || ' legt keinen Lauf an');
  return next throws_ok($q$ select public.lastschriftlauf_gutschreiben('40000000-0000-4000-8000-000000000001', intern.heute()) $q$, '42501', null, wer || ' schreibt nicht gut');
  return next throws_ok($q$ select public.ruecklastschrift_erfassen('50000000-0000-4000-8000-000000000001', intern.heute(), 'AM04') $q$, '42501', null, wer || ' erfasst keine Rücklastschrift');
  return next is((select count(*)::int from public.audit_log where tabelle in ('lastschrift_laeufe', 'lastschriften')), 0, wer || ' liest kein Protokoll der Läufe');
  begin
    update public.zahlungen set storniert_am = now(), storno_grund = 'x' where art = 'lastschrift';
    get diagnostics n = row_count;
  exception when insufficient_privilege then n := 0;
  end;
  return next is(n, 0, wer || ' storniert keine Lastschrift-Zahlung');
  reset role;
end $$;
select * from pg_temp.abgelehnt('00000000-0000-4000-8000-000000000001', 'Vorsitz');
select * from pg_temp.abgelehnt('00000000-0000-4000-8000-000000000004', 'Schriftwart');
select * from pg_temp.abgelehnt('00000000-0000-4000-8000-0000000000a1', 'Administrator');
select * from pg_temp.abgelehnt('00000000-0000-4000-8000-000000000002', 'stellv. Vorsitz');
select * from pg_temp.abgelehnt('00000000-0000-4000-8000-000000000009', 'Mitglied ohne Amt');
select * from pg_temp.abgelehnt('00000000-0000-4000-8000-0000000000b1', 'Konto ohne Mitglied');
set local role anon;
select throws_ok($$ select count(*) from public.lastschrift_laeufe $$, '42501', null, 'anon liest keine Läufe');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000001');
select is((select count(*)::int from public.zahlungen where art = 'lastschrift'), 1, 'Vorsitz sieht Lastschrift-Zahlungen (Zahlungen wie bisher)');
reset role;
set local role anon;
select throws_ok($$ select count(*) from public.lastschriften $$, '42501', null, 'anon liest nichts');
reset role;

select * from finish();
rollback;
