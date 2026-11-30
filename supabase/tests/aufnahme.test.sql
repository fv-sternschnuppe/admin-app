-- M3a: Aufnahme nach Satzung § 4 Abs. 1–2 – Statusübergänge, Pflichtangaben je Status, Eintritt erst mit der
-- Aushändigung, Rechte je Rolle, kein Amt für Antragsteller.
begin;
select * from no_plan();

create function pg_temp.als(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
$$;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000000001', 'anna.beispiel@example.org'),
  ('00000000-0000-4000-8000-000000000003', 'carla.kasse@example.org'),
  ('00000000-0000-4000-8000-000000000005', 'emil.regenbogen@example.org'),
  ('00000000-0000-4000-8000-0000000000f1', 'fremd@example.org');
insert into public.mitglieder (id, art, vorname, nachname, eingetreten_am) values
  ('10000000-0000-4000-8000-000000000001', 'natuerlich', 'Anna', 'Beispiel', '2026-11-22'),
  ('10000000-0000-4000-8000-000000000003', 'natuerlich', 'Carla', 'Kasse', '2026-11-22'),
  ('10000000-0000-4000-8000-000000000005', 'natuerlich', 'Emil', 'Regenbogen', '2026-11-22');
insert into public.profile (user_id, mitglied_id) values
  ('00000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001'),
  ('00000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000003'),
  ('00000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000005');
insert into public.aemter (mitglied_id, amt, von) values
  ('10000000-0000-4000-8000-000000000001', 'vorsitz', '2026-11-22'),
  ('10000000-0000-4000-8000-000000000003', 'kassenwart', '2026-11-22');

select is((select status::text from public.mitglieder where nachname = 'Beispiel'), 'aktiv', 'Bestand: aktiv');
select ok(has_column_privilege('authenticated', 'public.mitglieder', 'status', 'UPDATE'), 'Status über die API änderbar (Trigger prüft)');
select ok(not has_function_privilege('authenticated', 'intern.status_pruefen()', 'execute'), 'Trigger-Funktion nicht aufrufbar');

-- Kassenwart erfasst einen Antrag und führt ihn bis „aktiv“ (Beschluss des Vorstands eintragen)
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select lives_ok($$ insert into public.mitglieder (id, art, vorname, nachname, strasse, plz, ort, status, antrag_am, antrag_form, datenschutzhinweis)
  values ('20000000-0000-4000-8000-000000000001', 'natuerlich', 'Sonja', 'Sonnenschein', 'Sonnenallee 1', '27793', 'Wildeshausen', 'beantragt', '2026-11-28', 'papier', true) $$,
  'Antrag erfassen (ohne Eintritt)');
select throws_ok($$ insert into public.mitglieder (art, nachname, status) values ('natuerlich', 'Ohne', 'beantragt') $$, '23514', null, 'Antrag braucht Eingangsdatum');
select throws_ok($$ insert into public.mitglieder (art, nachname, status, antrag_am, eingetreten_am) values ('natuerlich', 'X', 'beantragt', '2026-11-28', '2026-11-28') $$, '23514', null, 'Antrag hat noch keinen Eintritt');
select throws_ok($$ insert into public.mitglieder (art, nachname, status, beschluss_am) values ('natuerlich', 'X', 'aufgenommen', '2026-11-28') $$, '23514', null, 'neu nur als Antrag oder bestehendes Mitglied');
select throws_ok($$ update public.mitglieder set status = 'aktiv', eingetreten_am = '2026-11-30' where nachname = 'Sonnenschein' $$, '23514', null, 'ohne Annahme nicht aktiv (§ 4 Abs. 2)');
select throws_ok($$ update public.mitglieder set status = 'aufgenommen' where nachname = 'Sonnenschein' $$, '23514', null, 'Annahme braucht das Beschlussdatum');
select throws_ok($$ update public.mitglieder set status = 'aufgenommen', beschluss_am = '2026-11-27' where nachname = 'Sonnenschein' $$, '23514', null, 'Beschluss nicht vor dem Antrag');
select lives_ok($$ update public.mitglieder set status = 'aufgenommen', beschluss_am = '2026-11-30', beschluss_vermerk = 'Umlaufbeschluss per E-Mail' where nachname = 'Sonnenschein' $$, 'Annahme eintragen');
select throws_ok($$ update public.mitglieder set status = 'abgelehnt' where nachname = 'Sonnenschein' $$, '23514', null, 'nach der Annahme keine Ablehnung mehr');
select throws_ok($$ insert into public.aemter (mitglied_id, amt, von) values ('20000000-0000-4000-8000-000000000001', 'schriftwart', '2026-12-01') $$, '23514', null, 'kein Amt vor der Aushändigung (§ 7 Abs. 1)');
select throws_ok($$ update public.mitglieder set status = 'aktiv', ausgehaendigt_am = '2026-11-29', eingetreten_am = '2026-11-29' where nachname = 'Sonnenschein' $$, '23514', null, 'Aushändigung nicht vor der Annahme');
select throws_ok($$ update public.mitglieder set status = 'aktiv', ausgehaendigt_am = '2026-12-01', eingetreten_am = '2026-12-02' where nachname = 'Sonnenschein' $$, '23514', null, 'Eintritt = Tag der Aushändigung');
select lives_ok($$ update public.mitglieder set status = 'aktiv', ausgehaendigt_am = '2026-12-01', aushaendigung_art = 'persoenlich', eingetreten_am = '2026-12-01' where nachname = 'Sonnenschein' $$,
  'Kassenwart trägt die Aushändigung ein – ab jetzt Mitglied');
select throws_ok($$ update public.mitglieder set eingetreten_am = '2026-12-02', ausgehaendigt_am = '2026-12-02' where nachname = 'Sonnenschein' $$, '42501', null, 'bestehenden Eintritt ändert der Kassenwart nicht');
select throws_ok($$ update public.mitglieder set status = 'beantragt' where nachname = 'Sonnenschein' $$, '23514', null, 'kein Weg zurück');
-- Ablehnen und Zurückziehen
select lives_ok($$ insert into public.mitglieder (id, art, nachname, organisation, status, antrag_am) values
  ('20000000-0000-4000-8000-000000000002', 'natuerlich', 'Regenschirm', null, 'beantragt', '2026-11-10'),
  ('20000000-0000-4000-8000-000000000003', 'juristisch', null, 'Bäckerei Krümel GmbH', 'beantragt', '2026-11-12') $$, 'weitere Anträge');
select lives_ok($$ update public.mitglieder set status = 'abgelehnt', beschluss_am = '2026-11-22' where nachname = 'Regenschirm' $$, 'Ablehnen ohne Begründung');
select throws_ok($$ update public.mitglieder set status = 'aufgenommen' where nachname = 'Regenschirm' $$, '23514', null, 'Ablehnung ist endgültig');
select lives_ok($$ update public.mitglieder set status = 'zurueckgezogen' where organisation = 'Bäckerei Krümel GmbH' $$, 'Antrag zurückgezogen (F12)');
select throws_ok($$ update public.mitglieder set status = 'aktiv', eingetreten_am = '2026-12-01' where organisation = 'Bäckerei Krümel GmbH' $$, '23514', null, 'zurückgezogen ist endgültig');
reset role;

-- Satzung § 4 Abs. 3: Tod nur natürliche, Erlöschen nur juristische Personen (Übergänge für M4 schon erzwungen)
select pg_temp.als('00000000-0000-4000-8000-000000000001');
select throws_ok($$ update public.mitglieder set status = 'erloschen' where nachname = 'Regenbogen' $$, '23514', null, 'natürliche Person erlischt nicht');
select lives_ok($$ update public.mitglieder set status = 'gekuendigt' where nachname = 'Regenbogen' $$, 'Kündigung (Status)');
select throws_ok($$ update public.mitglieder set status = 'aktiv' where nachname = 'Regenbogen' $$, '23514', null, 'Kündigung nicht einseitig zurück');
reset role;

-- Der Administrator kann im SQL Editor korrigieren (postgres, außerhalb der App-Regeln)
select lives_ok($$ update public.mitglieder set status = 'aktiv' where nachname = 'Regenbogen' $$, 'Korrektur per SQL');

-- Lesen und Ändern je Rolle (Policies aus G5a): Mitglied ohne Amt und Konto ohne Mitglied sehen keine Anträge
select pg_temp.als('00000000-0000-4000-8000-000000000005');
select is((select count(*)::int from public.mitglieder where status in ('beantragt', 'abgelehnt', 'zurueckgezogen')), 0, 'Mitglied ohne Amt sieht keine Anträge');
select throws_ok($$ insert into public.mitglieder (art, nachname, status, antrag_am) values ('natuerlich', 'X', 'beantragt', '2026-11-30') $$, '42501', null, 'Mitglied ohne Amt erfasst keine Anträge');
reset role;
select pg_temp.als('00000000-0000-4000-8000-0000000000f1');
select is((select count(*)::int from public.mitglieder), 0, 'Konto ohne Mitglied sieht nichts');
reset role;
set local role anon;
select throws_ok($$ select status from public.mitglieder $$, '42501', null, 'anon liest keine Anträge');
reset role;

-- Bestand bleibt gültig: bestehendes Mitglied direkt anlegen (M2)
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select lives_ok($$ insert into public.mitglieder (art, nachname, eingetreten_am) values ('natuerlich', 'Gründer', '2026-11-22') $$, 'bestehendes Mitglied direkt (aktiv)');
select throws_ok($$ insert into public.mitglieder (art, nachname) values ('natuerlich', 'Ohne Eintritt') $$, '23514', null, 'aktives Mitglied braucht den Eintritt');
reset role;

select * from finish();
rollback;
