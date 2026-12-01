-- B5c (ADR 0017, Mockup B5 S11–S14): Online-Mandat im Formular „Mitglied werden“ – Pflicht, geprüft, mit Nachweis ohne
-- IP-Adresse; Referenz mit der Annahme, gültig mit der Aushändigung, erster Einzug frühestens 14 Tage danach,
-- Vorabinformation „Aufnahme“; mit dem Antrag gelöscht; IBAN nur für den Kassenwart.
begin;
select * from no_plan();

create function pg_temp.als(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
$$;
create function pg_temp.antrag(email text, zusatz jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object('art', 'natuerlich', 'vorname', 'Sonja', 'nachname', 'Sonnenschein', 'strasse', 'Sonnenallee 1',
    'plz', '27793', 'ort', 'Wildeshausen', 'email', email, 'volljaehrig', true, 'satzung', true, 'datenschutz', true, 'beitrag', 2400,
    'kontoinhaber', 'Sonja Sonnenschein', 'iban', 'de12 5001 0517 0648 4898 90', 'mandat', true, 'mandat_fassung', 1) || zusatz
$$;
grant execute on function pg_temp.antrag(text, jsonb) to service_role;
create function pg_temp.h(n int) returns text language sql as $$ select lpad(to_hex(n), 64, '0') $$;
grant execute on function pg_temp.h(int) to service_role;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000000001', 'anna.beispiel@example.org'),
  ('00000000-0000-4000-8000-000000000003', 'carla.kasse@example.org'),
  ('00000000-0000-4000-8000-000000000004', 'david.schreiber@example.org');
insert into public.mitglieder (id, art, vorname, nachname, eingetreten_am) values
  ('10000000-0000-4000-8000-000000000001', 'natuerlich', 'Anna', 'Beispiel', '2025-11-01'),
  ('10000000-0000-4000-8000-000000000003', 'natuerlich', 'Carla', 'Kasse', '2025-11-01'),
  ('10000000-0000-4000-8000-000000000004', 'natuerlich', 'David', 'Schreiber', '2025-11-01');
insert into public.profile (user_id, mitglied_id) values
  ('00000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001'),
  ('00000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000003'),
  ('00000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000004');
insert into public.aemter (mitglied_id, amt, von) values
  ('10000000-0000-4000-8000-000000000001', 'vorsitz', '2025-11-01'),
  ('10000000-0000-4000-8000-000000000003', 'kassenwart', '2025-11-01'),
  ('10000000-0000-4000-8000-000000000004', 'schriftwart', '2025-11-01');

-- ---------- Formular (service_role) ----------
set local role service_role;
select is(public.beitritt_anlegen(pg_temp.h(1), pg_temp.antrag('sonja.sonnenschein@example.org')), 'eingegangen', 'Antrag mit Online-Mandat');
select throws_ok($$ select public.beitritt_anlegen(pg_temp.h(2), pg_temp.antrag('a@example.org', '{"mandat": false}')) $$, '23514', null, 'Mandat ist Pflicht');
select throws_ok($$ select public.beitritt_anlegen(pg_temp.h(3), pg_temp.antrag('b@example.org') - 'iban') $$, '23514', null, 'IBAN ist Pflicht');
select throws_ok($$ select public.beitritt_anlegen(pg_temp.h(4), pg_temp.antrag('c@example.org', '{"iban": "DE12500105170648489891"}')) $$, '23514', null, 'IBAN mit falscher Prüfziffer');
select throws_ok($$ select public.beitritt_anlegen(pg_temp.h(5), pg_temp.antrag('d@example.org', '{"iban": "SA0380000000608010167519"}')) $$, '23514', null, 'IBAN außerhalb des SEPA-Raums');
select throws_ok($$ select public.beitritt_anlegen(pg_temp.h(6), pg_temp.antrag('e@example.org', '{"mandat_fassung": 2}')) $$, '23514', null, 'nur die aktuelle Fassung des Mandatstexts');
select throws_ok($$ select public.beitritt_anlegen(pg_temp.h(7), pg_temp.antrag('f@example.org', '{"kontoinhaber": ""}')) $$, '23514', null, 'Kontoinhaber Pflicht');
select throws_ok($$ select public.beitritt_anlegen(pg_temp.h(8), pg_temp.antrag('g@example.org', jsonb_build_object('kontoinhaber', E'Sonja\nX'))) $$, '23514', null, 'Kontoinhaber ohne Steuerzeichen');
select is(public.beitritt_anlegen(pg_temp.h(9), pg_temp.antrag(' Sonja.Sonnenschein@Example.org ')), 'eingegangen', 'Dublette: gleiche Antwort');
reset role;

create temp table antrag as select id from public.mitglieder where email = 'sonja.sonnenschein@example.org';
grant select on antrag to authenticated;
select is((select count(*)::int from public.mitglieder where lower(btrim(email)) = 'sonja.sonnenschein@example.org'), 1, 'Dublette: kein zweiter Antrag');
select results_eq($$ select form, kontoinhaber, iban_kurz, referenz, gueltig_ab, erteilt_am, (online_nachweis ->> 'fassung')::int, online_nachweis ? 'zeitpunkt'
                      from public.mandate where mitglied_id = (select id from antrag) $$,
  $$ values ('online'::text, 'Sonja Sonnenschein'::text, 'DE12 •••• •••• •••• ••98 90'::text, null::text, null::date, intern.heute(), 1, true) $$,
  'Online-Mandat am Antrag: noch ohne Referenz und Gültigkeit, Nachweis mit Zeitpunkt und Fassung');
select ok(not ((select online_nachweis from public.mandate where mitglied_id = (select id from antrag))::text ~* 'ip|adresse|absender'), 'Nachweis ohne IP-Adresse');
select is((select iban from public.mandat_konten where mitglied_id = (select id from antrag)), 'DE12500105170648489890', 'IBAN vereinheitlicht gespeichert');
select is((select count(*)::int from public.audit_log where coalesce(alt::text, '') || coalesce(neu::text, '') ~ 'DE12500105170648489890'), 0, 'keine IBAN im Protokoll');

-- Sichtbarkeit am Antrag: Vorstand ja (gekürzt), IBAN nur Kassenwart
select pg_temp.als('00000000-0000-4000-8000-000000000004');
select is((select count(*)::int from public.mandate where mitglied_id = (select id from antrag)), 1, 'Schriftwart sieht das Mandat am Antrag');
select is((select count(*)::int from public.mandat_konten), 0, 'Schriftwart sieht keine IBAN');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select is((select count(*)::int from public.mandat_konten where mitglied_id = (select id from antrag)), 1, 'Kassenwart sieht die IBAN');
reset role;

-- ---------- Annahme: Referenz; Aushändigung: gültig, erster Einzug, Vorabinformation (Schriftwart) ----------
select pg_temp.als('00000000-0000-4000-8000-000000000004');
select lives_ok($$ update public.mitglieder set status = 'aufgenommen', beschluss_am = intern.heute(), beschluss_form = 'sitzung' where id = (select id from antrag) $$, 'Annahme');
select is((select referenz from public.mandate where mitglied_id = (select id from antrag)), 'FVS-' || extract(year from intern.heute()) || '-0001', 'Referenz mit der Annahme');
select is((select gueltig_ab from public.mandate where mitglied_id = (select id from antrag)), null::date, 'noch nicht gültig');
select lives_ok($$ update public.mitglieder set status = 'aktiv', ausgehaendigt_am = intern.heute(), eingetreten_am = intern.heute(), aushaendigung_art = 'persoenlich'
  where id = (select id from antrag) $$, 'Aushändigung durch den Schriftwart');
reset role;
create temp table erwartet as
  select case when extract(day from intern.heute() + 14) = 1 then intern.heute() + 14
              else (date_trunc('month', intern.heute() + 14) + interval '1 month')::date end as erster;
select is((select gueltig_ab from public.mandate where mitglied_id = (select id from antrag)), intern.heute(), 'gültig mit der Aushändigung');
select is((select einzugsmonat::int from public.beitraege where mitglied_id = (select id from antrag)), (select extract(month from erster)::int from erwartet),
  'Einzugsmonat: erster Monatserster mindestens 14 Tage nach der Aushändigung');
select results_eq($$ select betrag, einzugsmonat::int, erster_einzug, mitgeteilt_am, form from public.vorabinformationen where mitglied_id = (select id from antrag) $$,
  $$ select 2400, extract(month from erster)::int, erster, intern.heute(), 'aufnahme'::text from erwartet $$, 'Vorabinformation mit der Aufnahmebestätigung');

-- ---------- Ablehnung: Mandat mit dem Antrag gelöscht; Papier-Antrag ohne Mandat unverändert ----------
set local role service_role;
select is(public.beitritt_anlegen(pg_temp.h(10), pg_temp.antrag('emil.regenbogen@example.org')), 'eingegangen', 'zweiter Antrag');
reset role;
update public.mitglieder set status = 'abgelehnt', beschluss_am = intern.heute(), beschluss_form = 'sitzung' where email = 'emil.regenbogen@example.org';
select is((select referenz from public.mandate m join public.mitglieder x on x.id = m.mitglied_id where x.email = 'emil.regenbogen@example.org'), null::text, 'bei Ablehnung keine Referenz');
delete from public.mitglieder where email = 'emil.regenbogen@example.org';
select is((select count(*)::int from public.mandat_konten k where not exists (select 1 from public.mitglieder x where x.id = k.mitglied_id)), 0, 'IBAN mit dem Antrag gelöscht');
select is((select count(*)::int from public.mandate), 1, 'nur das Mandat des aufgenommenen Mitglieds bleibt');

-- Spam verwerfen (Vorstand): auch Mandat und Konto ohne Spur im Protokoll (ADR 0012)
set local role service_role;
select is(public.beitritt_anlegen(pg_temp.h(11), pg_temp.antrag('spam@example.org', '{"kontoinhaber": "Spam Konto"}')), 'eingegangen', 'Spam-Antrag');
reset role;
create temp table spam as select id from public.mitglieder where email = 'spam@example.org';
grant select on spam to authenticated;
select pg_temp.als('00000000-0000-4000-8000-000000000001');
select lives_ok($$ delete from public.mitglieder where id = (select id from spam) $$, 'Vorsitz verwirft den Online-Antrag');
reset role;
select is((select count(*)::int from public.audit_log where mitglied_id = (select id from spam) or alt ->> 'mitglied_id' = (select id::text from spam)
             or neu ->> 'mitglied_id' = (select id::text from spam)), 0, 'keine Einträge zum verworfenen Antrag, auch nicht zu Mandat und Konto');
select is((select count(*)::int from public.audit_log where coalesce(alt::text, '') || coalesce(neu::text, '') ~ 'Spam Konto'), 0, 'Kontoinhaber nicht im Protokoll');
select is((select count(*)::int from public.audit_log where tabelle = 'mitglieder' and aktion = 'geloescht' and datensatz_id = (select id::text from spam)), 1, 'nur „gelöscht“ mit Person bleibt');

-- Rechte: angemeldete Personen legen kein Online-Mandat an
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select throws_ok($$ insert into public.mandate (mitglied_id, form, kontoinhaber, iban_kurz, erteilt_am, online_nachweis)
  values ('10000000-0000-4000-8000-000000000001', 'online', 'X', 'DE12 •••• •••• •••• ••98 90', intern.heute(), '{}') $$, '42501', null, 'kein Online-Mandat über die API');
reset role;
select ok(not has_function_privilege('authenticated', 'intern.online_mandat_aufnahme()', 'execute'), 'Trigger-Funktion nicht aufrufbar');

select * from finish();
rollback;
