-- B5b (ADR 0017, Mockup B5 S4/S5): Mandatsreferenz beim Drucken des Formulars reservieren und beim Erfassen übernehmen;
-- nur der Kassenwart; dieselbe Referenz bei erneutem Drucken; nur für das Mitglied, für das sie reserviert ist.
begin;
select * from no_plan();

create function pg_temp.als(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
$$;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000000001', 'anna.beispiel@example.org'),
  ('00000000-0000-4000-8000-000000000003', 'carla.kasse@example.org'),
  ('00000000-0000-4000-8000-0000000000a1', 'admin@example.org');
insert into public.mitglieder (id, art, vorname, nachname, eingetreten_am, ausgetreten_am) values
  ('10000000-0000-4000-8000-000000000001', 'natuerlich', 'Anna', 'Beispiel', '2025-11-01', null),
  ('10000000-0000-4000-8000-000000000003', 'natuerlich', 'Carla', 'Kasse', '2025-11-01', null),
  ('10000000-0000-4000-8000-000000000005', 'natuerlich', 'Emil', 'Regenbogen', '2026-03-01', null),
  ('10000000-0000-4000-8000-000000000007', 'natuerlich', 'Familie', 'Sonnenschein', '2025-11-01', null),
  ('10000000-0000-4000-8000-000000000009', 'natuerlich', 'Rita', 'Regenschirm', '2024-11-01', '2025-12-31');
insert into public.profile (user_id, mitglied_id) values
  ('00000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001'),
  ('00000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000003');
insert into public.administratoren (user_id) values ('00000000-0000-4000-8000-0000000000a1');
insert into public.aemter (mitglied_id, amt, von) values
  ('10000000-0000-4000-8000-000000000001', 'vorsitz', '2025-11-01'),
  ('10000000-0000-4000-8000-000000000003', 'kassenwart', '2025-11-01');

select function_privs_are('public', 'mandatsreferenz_reservieren', array['uuid'], 'anon', array[]::text[], 'anon reserviert keine Referenz');
select ok(not has_table_privilege('authenticated', 'intern.mandatsreferenzen_reserviert', 'SELECT'), 'Reservierungen nicht direkt lesbar');

select pg_temp.als('00000000-0000-4000-8000-000000000003');
select is(public.mandatsreferenz_reservieren('10000000-0000-4000-8000-000000000005'), 'FVS-' || extract(year from intern.heute()) || '-0001', 'Kassenwart reserviert eine Referenz');
select is(public.mandatsreferenz_reservieren('10000000-0000-4000-8000-000000000005'), 'FVS-' || extract(year from intern.heute()) || '-0001', 'erneutes Drucken: dieselbe Referenz');
select is(public.mandatsreferenz_reservieren('10000000-0000-4000-8000-000000000007'), 'FVS-' || extract(year from intern.heute()) || '-0002', 'anderes Mitglied: nächste Referenz');
select throws_ok($$ select public.mandatsreferenz_reservieren('10000000-0000-4000-8000-000000000009') $$, '23514', null, 'nicht nach dem Austritt');
select throws_ok($$ select public.mandat_erfassen('10000000-0000-4000-8000-000000000007', 'Sonja Sonnenschein', 'DE02120300000000202051', '2026-11-29', false,
  'FVS-' || extract(year from intern.heute()) || '-0001') $$, '23514', null, 'Referenz eines anderen Mitglieds abgelehnt');
select lives_ok($$ select public.mandat_erfassen('10000000-0000-4000-8000-000000000005', 'Emil Regenbogen', 'DE89370400440532013000', '2026-11-29', false,
  'FVS-' || extract(year from intern.heute()) || '-0001') $$, 'Mandat mit reservierter Referenz');
select is((select referenz from public.mandate where mitglied_id = '10000000-0000-4000-8000-000000000005'), 'FVS-' || extract(year from intern.heute()) || '-0001', 'Referenz übernommen');
select throws_ok($$ select public.mandat_erfassen('10000000-0000-4000-8000-000000000005', 'Emil Regenbogen', 'DE89370400440532013000', '2026-11-30', true,
  'FVS-' || extract(year from intern.heute()) || '-0001') $$, '23505', null, 'verwendete Referenz nicht ein zweites Mal');
select is(public.mandatsreferenz_reservieren('10000000-0000-4000-8000-000000000005'), 'FVS-' || extract(year from intern.heute()) || '-0003', 'nach dem Erfassen: neue Referenz für ein späteres Formular');
select lives_ok($$ select public.mandat_erfassen('10000000-0000-4000-8000-000000000007', 'Sonja Sonnenschein', 'DE02120300000000202051', '2026-11-29') $$,
  'ohne Referenz: neue Referenz');
select is((select referenz from public.mandate where mitglied_id = '10000000-0000-4000-8000-000000000007'), 'FVS-' || extract(year from intern.heute()) || '-0004', 'neue statt reservierter (Reservierung bleibt ungenutzt)');
reset role;

select pg_temp.als('00000000-0000-4000-8000-000000000001');
select throws_ok($$ select public.mandatsreferenz_reservieren('10000000-0000-4000-8000-000000000005') $$, '42501', null, 'Vorsitz druckt kein Mandatsformular');
reset role;
select pg_temp.als('00000000-0000-4000-8000-0000000000a1');
select throws_ok($$ select public.mandatsreferenz_reservieren('10000000-0000-4000-8000-000000000005') $$, '42501', null, 'Administrator druckt kein Mandatsformular');
reset role;
set local role anon;
select throws_ok($$ select public.mandatsreferenz_reservieren('10000000-0000-4000-8000-000000000005') $$, '42501', null, 'anon reserviert nicht');
reset role;

-- mit dem Mitglied gelöscht
delete from public.mitglieder where id = '10000000-0000-4000-8000-000000000007';
select is((select count(*)::int from intern.mandatsreferenzen_reserviert where mitglied_id = '10000000-0000-4000-8000-000000000007'), 0, 'Reservierung mit dem Mitglied gelöscht');

select * from finish();
rollback;
