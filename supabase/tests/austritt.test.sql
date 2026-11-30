-- M4a: Ende der Mitgliedschaft nach Satzung § 4 Abs. 3–5 – Kündigungstermin, Ausschluss mit Zweidrittelmehrheit,
-- Tod/Erlöschen, Austrittsdatum aus dem Status, Ämter enden mit, Rechte je Rolle.
begin;
select * from no_plan();

create function pg_temp.als(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
$$;

-- § 4 Abs. 3: Kündigungstermin (wie kuendigungWirksamZum in JS)
select is(intern.kuendigung_wirksam_zum('2027-03-01'), '2027-12-31'::date, 'Frühjahr → 31.12. desselben Jahres');
select is(intern.kuendigung_wirksam_zum('2027-12-03'), '2027-12-31'::date, '3.12. (genau 4 Wochen) → noch dieses Jahr');
select is(intern.kuendigung_wirksam_zum('2027-12-04'), '2028-12-31'::date, '4.12. → Folgejahr');
select is(intern.kuendigung_wirksam_zum('2028-12-03'), '2028-12-31'::date, 'Schaltjahr: 3.12. → dieses Jahr');
select is(intern.kuendigung_wirksam_zum('2027-12-31'), '2028-12-31'::date, '31.12. → Folgejahr');
-- § 4 Abs. 4: Zweidrittelmehrheit der gültigen Stimmen (wie ausschlussBeschlossen in JS)
select ok(intern.ausschluss_beschlossen(3, 1), '3:1 erreicht');
select ok(intern.ausschluss_beschlossen(2, 1), '2:1 (genau zwei Drittel) erreicht');
select ok(not intern.ausschluss_beschlossen(2, 2), '2:2 nicht erreicht');
select ok(not intern.ausschluss_beschlossen(0, 0), 'ohne gültige Stimme kein Beschluss');
select ok(not intern.ausschluss_beschlossen(null, 1), 'fehlende Stimmen: kein Beschluss');

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000000001', 'anna.beispiel@example.org'),
  ('00000000-0000-4000-8000-000000000002', 'ben.muster@example.org'),
  ('00000000-0000-4000-8000-000000000003', 'carla.kasse@example.org');
insert into public.mitglieder (id, art, vorname, nachname, organisation, eingetreten_am) values
  ('10000000-0000-4000-8000-000000000001', 'natuerlich', 'Anna', 'Beispiel', null, '2026-11-22'),
  ('10000000-0000-4000-8000-000000000002', 'natuerlich', 'Ben', 'Muster', null, '2026-11-22'),
  ('10000000-0000-4000-8000-000000000003', 'natuerlich', 'Carla', 'Kasse', null, '2026-11-22'),
  ('10000000-0000-4000-8000-000000000005', 'natuerlich', 'Emil', 'Regenbogen', null, '2026-11-22'),
  ('10000000-0000-4000-8000-000000000006', 'natuerlich', 'Rita', 'Regenschirm', null, '2026-11-22'),
  ('10000000-0000-4000-8000-000000000007', 'natuerlich', 'Familie', 'Sonnenschein', null, '2026-11-22'),
  ('10000000-0000-4000-8000-000000000009', 'juristisch', null, null, 'Bäckerei Krümel GmbH', '2026-11-22');
insert into public.profile (user_id, mitglied_id) values
  ('00000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001'),
  ('00000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000002'),
  ('00000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000003');
insert into public.aemter (mitglied_id, amt, von) values
  ('10000000-0000-4000-8000-000000000001', 'vorsitz', '2026-11-22'),
  ('10000000-0000-4000-8000-000000000002', 'stv_vorsitz', '2026-11-22'),
  ('10000000-0000-4000-8000-000000000003', 'kassenwart', '2026-11-22');

-- Kassenwart trägt kein Ende ein
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select throws_ok($$ update public.mitglieder set status = 'gekuendigt', kuendigung_am = intern.heute() where nachname = 'Regenbogen' $$, '42501', null, 'Kassenwart erfasst keine Kündigung');
select throws_ok($$ update public.mitglieder set status = 'verstorben', ausgetreten_am = intern.heute() where nachname = 'Regenbogen' $$, '42501', null, 'Kassenwart trägt keinen Tod ein');
reset role;

-- Vorsitz: Kündigung, Austrittsdatum aus dem Eingang
select pg_temp.als('00000000-0000-4000-8000-000000000001');
select throws_ok($$ update public.mitglieder set status = 'gekuendigt' where nachname = 'Regenbogen' $$, '23514', null, 'Kündigung braucht den Eingang');
select throws_ok($$ update public.mitglieder set status = 'gekuendigt', kuendigung_am = intern.heute() + 1 where nachname = 'Regenbogen' $$, '23514', null, 'Eingang nicht in der Zukunft');
select lives_ok($$ update public.mitglieder set status = 'gekuendigt', kuendigung_am = intern.heute(), kuendigung_form = 'brief' where nachname = 'Regenbogen' $$, 'Kündigung eintragen');
select is((select ausgetreten_am from public.mitglieder where nachname = 'Regenbogen'), intern.kuendigung_wirksam_zum(intern.heute()), 'Ende berechnet (zum 31.12.)');
select ok((select ausgetreten_am >= intern.heute() from public.mitglieder where nachname = 'Regenbogen'), 'bis zum Ende weiter Mitglied');
select throws_ok($$ update public.mitglieder set status = 'aktiv' where nachname = 'Regenbogen' $$, '23514', null, 'Kündigung nicht einseitig zurück');
select throws_ok($$ update public.mitglieder set status = 'ausgetreten' where nachname = 'Regenbogen' $$, '23514', null, 'ausgetreten erst nach dem Ende');
-- Ausschluss während der Kündigungsfrist: früheres Ende gilt
select throws_ok($$ update public.mitglieder set status = 'ausgeschlossen', ausschluss_am = intern.heute(), ausschluss_ja = 2, ausschluss_nein = 2 where nachname = 'Regenschirm' $$, '23514', null, 'Ausschluss ohne Zweidrittelmehrheit abgelehnt');
select lives_ok($$ update public.mitglieder set status = 'ausgeschlossen', ausschluss_am = intern.heute(), ausschluss_form = 'sitzung', ausschluss_ja = 3, ausschluss_nein = 1, ausschluss_enthaltungen = 0 where nachname = 'Regenschirm' $$, 'Ausschluss mit Zweidrittelmehrheit');
select is((select ausgetreten_am from public.mitglieder where nachname = 'Regenschirm'), intern.heute(), 'Ende am Tag des Beschlusses (F14)');
select throws_ok($$ update public.mitglieder set status = 'aktiv' where nachname = 'Regenschirm' $$, '23514', null, 'Ausschluss ist endgültig');
-- Tod und Erlöschen
select throws_ok($$ update public.mitglieder set status = 'verstorben' where nachname = 'Sonnenschein' $$, '23514', null, 'Tod braucht das Datum');
select lives_ok($$ update public.mitglieder set status = 'verstorben', ausgetreten_am = intern.heute() - 1 where nachname = 'Sonnenschein' $$, 'Tod eintragen');
select throws_ok($$ update public.mitglieder set status = 'verstorben', ausgetreten_am = intern.heute() where organisation = 'Bäckerei Krümel GmbH' $$, '23514', null, 'Organisation verstirbt nicht');
select lives_ok($$ update public.mitglieder set status = 'erloschen', ausgetreten_am = intern.heute() where organisation = 'Bäckerei Krümel GmbH' $$, 'Organisation erlischt');
select throws_ok($$ update public.mitglieder set status = 'erloschen', ausgetreten_am = '2026-11-01' where nachname = 'Regenbogen' $$, '23514', null, 'natürliche Person erlischt nicht');
reset role;

-- § 7 Abs. 1: Amt endet mit der Mitgliedschaft – Kündigung der Kassenwartin (eingetragen durch den stellv. Vorsitz)
select pg_temp.als('00000000-0000-4000-8000-000000000002');
select lives_ok($$ update public.mitglieder set status = 'gekuendigt', kuendigung_am = intern.heute(), kuendigung_form = 'email' where nachname = 'Kasse' $$, 'stellv. Vorsitz trägt Kündigung ein');
reset role;
select is((select bis from public.aemter where amt = 'kassenwart'), intern.kuendigung_wirksam_zum(intern.heute()), 'Amt endet mit dem Austritt');
-- Tod des Vorsitzes: Amt und Rechte enden am selben Tag
select pg_temp.als('00000000-0000-4000-8000-000000000002');
select lives_ok($$ update public.mitglieder set status = 'verstorben', ausgetreten_am = intern.heute() - 1 where nachname = 'Beispiel' $$, 'Tod der Vorsitzenden eintragen');
reset role;
select is((select bis from public.aemter where amt = 'vorsitz'), intern.heute() - 1, 'Amt endet am Todestag');
select pg_temp.als('00000000-0000-4000-8000-000000000001');
select ok(not intern.hat_amt('vorsitz'), 'kein Recht mehr nach dem Ende');
reset role;

-- Bestand: Endzustand ohne Austrittsdatum gibt es nicht
select throws_ok($$ update public.mitglieder set ausgetreten_am = null where nachname = 'Sonnenschein' $$, '23514', null, 'Endzustand braucht das Austrittsdatum');

select * from finish();
rollback;
