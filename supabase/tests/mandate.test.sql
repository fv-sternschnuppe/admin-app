-- B5a (ADR 0017): Gläubiger-ID, Lastschrift-Mandate, Vorabinformationen. Vollständige IBAN nur für den Kassenwart (nicht
-- Vorsitz, Stellvertretung, Administrator), nie im Änderungsprotokoll; Mandate nur über „Mandat erfassen“, nicht
-- änderbar, einmal beendbar; Referenz fortlaufend; Rechte je Rolle (Zugriff und Ablehnung).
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
grant execute on function pg_temp.zeilen(text) to authenticated, anon;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000000001', 'anna.beispiel@example.org'),
  ('00000000-0000-4000-8000-000000000002', 'ben.muster@example.org'),
  ('00000000-0000-4000-8000-000000000003', 'carla.kasse@example.org'),
  ('00000000-0000-4000-8000-000000000004', 'david.schreiber@example.org'),
  ('00000000-0000-4000-8000-000000000005', 'emil.regenbogen@example.org'),
  ('00000000-0000-4000-8000-000000000006', 'ohne.mitglied@example.org'),
  ('00000000-0000-4000-8000-0000000000a1', 'admin@example.org'),
  ('00000000-0000-4000-8000-0000000000a2', 'admin.anna@example.org');
insert into public.mitglieder (id, art, vorname, nachname, eingetreten_am, ausgetreten_am) values
  ('10000000-0000-4000-8000-000000000001', 'natuerlich', 'Anna', 'Beispiel', '2025-11-01', null),
  ('10000000-0000-4000-8000-000000000002', 'natuerlich', 'Ben', 'Muster', '2025-11-01', null),
  ('10000000-0000-4000-8000-000000000003', 'natuerlich', 'Carla', 'Kasse', '2025-11-01', null),
  ('10000000-0000-4000-8000-000000000004', 'natuerlich', 'David', 'Schreiber', '2025-11-01', null),
  ('10000000-0000-4000-8000-000000000005', 'natuerlich', 'Emil', 'Regenbogen', '2026-03-01', null),
  ('10000000-0000-4000-8000-000000000007', 'natuerlich', 'Familie', 'Sonnenschein', '2025-11-01', null),
  ('10000000-0000-4000-8000-000000000009', 'natuerlich', 'Rita', 'Regenschirm', '2024-11-01', '2025-12-31'),
  ('10000000-0000-4000-8000-000000000011', 'natuerlich', 'Klara', 'Krümel', '2025-11-01', null);
insert into public.mitglieder (id, art, vorname, nachname, status, antrag_am, antrag_form) values
  ('10000000-0000-4000-8000-000000000010', 'natuerlich', 'Sonja', 'Sonnenschein', 'beantragt', '2026-11-20', 'papier');
insert into public.profile (user_id, mitglied_id) values
  ('00000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001'),
  ('00000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000002'),
  ('00000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000003'),
  ('00000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000004'),
  ('00000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000005'),
  ('00000000-0000-4000-8000-0000000000a2', '10000000-0000-4000-8000-000000000011');
insert into public.administratoren (user_id) values ('00000000-0000-4000-8000-0000000000a1'), ('00000000-0000-4000-8000-0000000000a2');
insert into public.aemter (mitglied_id, amt, von) values
  ('10000000-0000-4000-8000-000000000001', 'vorsitz', '2025-11-01'),
  ('10000000-0000-4000-8000-000000000002', 'stv_vorsitz', '2025-11-01'),
  ('10000000-0000-4000-8000-000000000003', 'kassenwart', '2025-11-01'),
  ('10000000-0000-4000-8000-000000000004', 'schriftwart', '2025-11-01');
insert into public.beitraege (mitglied_id, betrag, einzugsmonat) values ('10000000-0000-4000-8000-000000000007', 3600, 3);

-- ---------- Rechte ----------
select table_privs_are('public', t, 'anon', array[]::text[], 'anon ohne Rechte auf ' || t) from unnest(array['mandate', 'mandat_konten', 'vorabinformationen']) t;
select table_privs_are('public', 'mandate', 'authenticated', array['SELECT'], 'Mandate: lesen; ändern nur das Ende');
select table_privs_are('public', 'mandat_konten', 'authenticated', array['SELECT'], 'Konten: nur lesen (Policy: Kassenwart)');
select table_privs_are('public', 'vorabinformationen', 'authenticated', array['SELECT'], 'Vorabinformationen: lesen; eintragen nur einzelne Spalten');
select ok(has_column_privilege('authenticated', 'public.mandate', 'beendet_am', 'UPDATE')
  and not has_column_privilege('authenticated', 'public.mandate', 'kontoinhaber', 'UPDATE')
  and not has_column_privilege('authenticated', 'public.mandate', 'referenz', 'INSERT'), 'Mandat: nur Ende ändern, nicht anlegen');
select ok(not has_column_privilege('authenticated', 'public.mandat_konten', 'iban', 'INSERT')
  and not has_column_privilege('authenticated', 'public.mandat_konten', 'iban', 'UPDATE'), 'IBAN nur über „Mandat erfassen“');
select ok(has_column_privilege('authenticated', 'public.verein_intern', 'glaeubiger_id', 'UPDATE'), 'Gläubiger-ID änderbar (Policy: Kassenwart, Vorsitz, Stellv., Admin)');
select ok(not has_table_privilege('service_role', 'public.mandat_konten', 'TRUNCATE'), 'kein truncate am Protokoll vorbei');
select function_privs_are('public', 'mandat_erfassen', array['uuid', 'text', 'text', 'date', 'boolean', 'text'], 'anon', array[]::text[], 'anon erfasst keine Mandate');
select function_privs_are('intern', 'naechste_mandatsreferenz', array[]::text[], 'authenticated', array[]::text[], 'Referenzen nur über „Mandat erfassen“');

-- ---------- Prüfregeln ----------
select ok(intern.glaeubiger_id_gueltig('DE98ZZZ09999999999'), 'Test-Gläubiger-ID der Bundesbank gültig');
select ok(not intern.glaeubiger_id_gueltig('DE97ZZZ09999999999'), 'falsche Prüfziffer');
select ok(not intern.glaeubiger_id_gueltig('DE98ZZZ0999999999'), 'falsche Länge');
select is(intern.iban_kurz('DE12500105170648489890'), 'DE12 •••• •••• •••• ••98 90', 'gekürzte IBAN');
select ok(intern.sepa_land('CH9300762011623852957') and not intern.sepa_land('US12345678901234567890'), 'SEPA-Raum');

-- ---------- Gläubiger-ID ----------
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select is(pg_temp.zeilen($q$ update public.verein_intern set glaeubiger_id = 'de98 zzz0 9999 9999 99' $q$), 1, 'Kassenwart trägt die Gläubiger-ID ein');
select is((select glaeubiger_id from public.verein_intern), 'DE98ZZZ09999999999', 'Gläubiger-ID vereinheitlicht');
select throws_ok($$ update public.verein_intern set glaeubiger_id = 'DE97ZZZ09999999999' $$, '23514', null, 'Gläubiger-ID mit falscher Prüfziffer abgelehnt');
reset role;
select pg_temp.als('00000000-0000-4000-8000-000000000004');
select is(pg_temp.zeilen($q$ update public.verein_intern set glaeubiger_id = null $q$), 0, 'Schriftwart ändert die Gläubiger-ID nicht');
reset role;

-- ---------- Mandat erfassen: Kassenwart ----------
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select lives_ok($$ select public.mandat_erfassen('10000000-0000-4000-8000-000000000005', 'Emil Regenbogen', 'de89 3704 0044 0532 0130 00', '2026-11-28') $$,
  'Kassenwart erfasst ein Papier-Mandat');
select is((select referenz from public.mandate where mitglied_id = '10000000-0000-4000-8000-000000000005'),
  'FVS-' || extract(year from intern.heute()) || '-0001', 'Referenz fortlaufend je Jahr');
select is((select iban_kurz from public.mandate where mitglied_id = '10000000-0000-4000-8000-000000000005'), 'DE89 •••• •••• •••• ••30 00', 'gekürzte IBAN am Mandat');
select is((select iban from public.mandat_konten where mitglied_id = '10000000-0000-4000-8000-000000000005'), 'DE89370400440532013000', 'Kassenwart liest die IBAN, vereinheitlicht');
select is((select gueltig_ab from public.mandate where mitglied_id = '10000000-0000-4000-8000-000000000005'), intern.heute(), 'Papier-Mandat gilt ab dem Erfassen');
select is((select erfasst_von_mitglied from public.mandate where mitglied_id = '10000000-0000-4000-8000-000000000005'), '10000000-0000-4000-8000-000000000003'::uuid, 'Erfasser gesetzt');
select results_eq($$ select v.betrag, v.einzugsmonat::int, v.form, v.mitgeteilt_am from public.vorabinformationen v join public.mandate m on m.id = v.mandat_id
                      where m.mitglied_id = '10000000-0000-4000-8000-000000000005' $$,
  $$ values (1200, 3, 'mandat', '2026-11-28'::date) $$, 'Vorabinformation vom Formular: Mindestbeitrag, Beitrittsmonat');
select lives_ok($$ select public.mandat_erfassen('10000000-0000-4000-8000-000000000007', 'Sonja Sonnenschein', 'DE02500105170137075030', '2026-11-29') $$,
  'zweites Mandat');
select is((select referenz from public.mandate where mitglied_id = '10000000-0000-4000-8000-000000000007'),
  'FVS-' || extract(year from intern.heute()) || '-0002', 'nächste Referenz');
select results_eq($$ select betrag, einzugsmonat::int from public.vorabinformationen where mitglied_id = '10000000-0000-4000-8000-000000000007' $$,
  $$ values (3600, 3) $$, 'Vorabinformation mit gewähltem Beitrag und Einzugsmonat');
select lives_ok($$ select public.mandat_erfassen('10000000-0000-4000-8000-000000000003', 'Carla Kasse', 'DE02120300000000202051', '2026-11-29') $$,
  'Kassenwart erfasst sein eigenes Mandat');

select throws_ok($$ select public.mandat_erfassen('10000000-0000-4000-8000-000000000005', 'Emil Regenbogen', 'DE12500105170648489890', '2026-11-29') $$,
  '23505', null, 'nur ein offenes Mandat je Mitglied');
select throws_ok($$ select public.mandat_erfassen('10000000-0000-4000-8000-000000000002', 'Ben Muster', 'DE12500105170648489891', '2026-11-29') $$,
  '23514', null, 'IBAN mit falscher Prüfziffer');
select throws_ok($$ select public.mandat_erfassen('10000000-0000-4000-8000-000000000002', 'Ben Muster', 'US12345678901234567890', '2026-11-29') $$,
  '23514', null, 'IBAN außerhalb des SEPA-Raums');
select throws_ok($$ select public.mandat_erfassen('10000000-0000-4000-8000-000000000002', 'Ben Muster', 'DE12500105170648489890', intern.heute() + 1) $$,
  '23514', null, 'nicht in der Zukunft erteilt');
select throws_ok($$ select public.mandat_erfassen('10000000-0000-4000-8000-000000000002', '', 'DE12500105170648489890', '2026-11-29') $$,
  '23514', null, 'Kontoinhaber Pflicht');
select throws_ok($$ select public.mandat_erfassen('10000000-0000-4000-8000-000000000010', 'Sonja Sonnenschein', 'DE12500105170648489890', '2026-11-29') $$,
  '23514', null, 'kein Papier-Mandat für einen Antrag');
select throws_ok($$ select public.mandat_erfassen('10000000-0000-4000-8000-000000000009', 'Rita Regenschirm', 'DE12500105170648489890', '2026-11-29') $$,
  '23514', null, 'kein Mandat nach dem Austritt');

-- ersetzen: altes Mandat endet mit „ersetzt“, neues mit neuer Referenz
select lives_ok($$ select public.mandat_erfassen('10000000-0000-4000-8000-000000000005', 'Emil Regenbogen', 'DE12500105170648489890', '2026-11-30', true) $$,
  'neue Kontoverbindung = neues Mandat');
select results_eq($$ select ende_grund from public.mandate where mitglied_id = '10000000-0000-4000-8000-000000000005' order by erfasst_am, referenz $$,
  $$ values ('ersetzt'::text), (null::text) $$, 'altes Mandat ersetzt, neues offen');

-- nicht ändern, einmal beenden
select throws_ok($$ insert into public.mandate (mitglied_id, form, kontoinhaber, iban_kurz, erteilt_am) values ('10000000-0000-4000-8000-000000000002', 'papier', 'x', 'x', '2026-11-29') $$,
  '42501', null, 'Mandat nicht direkt anlegen');
select throws_ok($$ insert into public.mandat_konten (mandat_id, iban) select id, 'DE12500105170648489890' from public.mandate limit 1 $$,
  '42501', null, 'IBAN nicht direkt anlegen');
select throws_ok($$ update public.mandat_konten set iban = 'DE12500105170648489890' $$, '42501', null, 'IBAN nicht ändern');
select throws_ok($$ update public.mandate set kontoinhaber = 'X', beendet_am = intern.heute(), ende_grund = 'widerruf' where mitglied_id = '10000000-0000-4000-8000-000000000007' $$,
  '42501', null, 'Kontoinhaber nicht ändern (Spaltenrecht)');
select throws_ok($$ update public.mandate set beendet_am = intern.heute() + 1, ende_grund = 'widerruf' where mitglied_id = '10000000-0000-4000-8000-000000000007' $$,
  '23514', null, 'Ende nicht in der Zukunft');
select is(pg_temp.zeilen($q$ update public.mandate set beendet_am = intern.heute(), ende_grund = 'widerruf' where mitglied_id = '10000000-0000-4000-8000-000000000007' $q$), 1,
  'Kassenwart beendet ein Mandat (Widerruf)');
select throws_ok($$ update public.mandate set beendet_am = intern.heute(), ende_grund = 'verfallen' where mitglied_id = '10000000-0000-4000-8000-000000000007' $$,
  '23514', null, 'nur einmal beenden');
select throws_ok($$ delete from public.mandate $$, '42501', null, 'Mandate nicht löschen');

-- Vorabinformation per Brief oder E-Mail
select lives_ok($$ insert into public.vorabinformationen (mandat_id, betrag, einzugsmonat, erster_einzug, mitgeteilt_am, form)
  select id, 2400, 3, '2027-03-01', intern.heute(), 'email' from public.mandate where mitglied_id = '10000000-0000-4000-8000-000000000005' and beendet_am is null $$,
  'Kassenwart trägt eine Vorabinformation ein');
select throws_ok($$ insert into public.vorabinformationen (mandat_id, betrag, einzugsmonat, mitgeteilt_am, form)
  select id, 2400, 3, intern.heute(), 'aufnahme' from public.mandate where mitglied_id = '10000000-0000-4000-8000-000000000005' and beendet_am is null $$,
  '23514', null, 'Formen „mandat“ und „aufnahme“ setzt nur die Datenbank');
select throws_ok($$ insert into public.vorabinformationen (mandat_id, betrag, einzugsmonat, mitgeteilt_am, form)
  select id, 2400, 3, intern.heute() + 1, 'brief' from public.mandate where mitglied_id = '10000000-0000-4000-8000-000000000005' and beendet_am is null $$,
  '23514', null, 'nicht in der Zukunft');
reset role;

-- ---------- übrige Rollen: lesen ohne IBAN, nichts ändern ----------
create function pg_temp.lesen_ohne_iban(uid uuid, wer text) returns setof text language plpgsql as $$
begin
  perform pg_temp.als(uid);
  return next is((select count(*)::int from public.mandate), 4, wer || ' liest Mandate (gekürzte IBAN)');
  return next is((select count(*)::int from public.mandat_konten), 0, wer || ' liest keine vollständige IBAN');
  return next is((select count(*)::int from public.vorabinformationen), 5, wer || ' liest Vorabinformationen');
  return next is(pg_temp.zeilen($q$ update public.mandate set beendet_am = intern.heute(), ende_grund = 'widerruf' where beendet_am is null $q$), 0, wer || ' beendet kein Mandat');
  return next throws_ok($q$ select public.mandat_erfassen('10000000-0000-4000-8000-000000000002', 'Ben Muster', 'DE12500105170648489890', '2026-11-29') $q$,
    '42501', null, wer || ' erfasst kein Mandat');
  return next throws_ok($q$ insert into public.vorabinformationen (mandat_id, betrag, einzugsmonat, mitgeteilt_am, form)
    select id, 1200, 3, intern.heute(), 'brief' from public.mandate limit 1 $q$, '42501', null, wer || ' trägt keine Vorabinformation ein');
  return next is((select count(*)::int from public.audit_log where tabelle = 'mandat_konten'), 0, wer || ' sieht keinen Verlauf der Konten');
  reset role;
end $$;
select * from pg_temp.lesen_ohne_iban('00000000-0000-4000-8000-000000000001', 'Vorsitz');
select * from pg_temp.lesen_ohne_iban('00000000-0000-4000-8000-000000000002', 'Stellv. Vorsitz');
select * from pg_temp.lesen_ohne_iban('00000000-0000-4000-8000-000000000004', 'Schriftwart');
select * from pg_temp.lesen_ohne_iban('00000000-0000-4000-8000-0000000000a1', 'Administrator ohne Mitglied');
select * from pg_temp.lesen_ohne_iban('00000000-0000-4000-8000-0000000000a2', 'Administrator mit Mitglied');

select pg_temp.als('00000000-0000-4000-8000-000000000001');
select is((select count(*)::int from public.audit_log where tabelle = 'mandate'), 6, 'Vorstand sieht den Verlauf der Mandate');
reset role;

-- Mitglied ohne Amt, Konto ohne Mitglied, anon
create function pg_temp.nichts(uid uuid, wer text) returns setof text language plpgsql as $$
begin
  perform pg_temp.als(uid);
  return next is((select count(*)::int from public.mandate), 0, wer || ' liest keine Mandate');
  return next is((select count(*)::int from public.mandat_konten), 0, wer || ' liest keine IBAN');
  return next is((select count(*)::int from public.vorabinformationen), 0, wer || ' liest keine Vorabinformationen');
  return next throws_ok($q$ select public.mandat_erfassen('10000000-0000-4000-8000-000000000002', 'Ben Muster', 'DE12500105170648489890', '2026-11-29') $q$,
    '42501', null, wer || ' erfasst kein Mandat');
  reset role;
end $$;
select * from pg_temp.nichts('00000000-0000-4000-8000-000000000005', 'Mitglied ohne Amt');
select * from pg_temp.nichts('00000000-0000-4000-8000-000000000006', 'Konto ohne Mitglied');
set local role anon;
select throws_ok($$ select count(*) from public.mandate $$, '42501', null, 'anon liest keine Mandate');
select throws_ok($$ select count(*) from public.mandat_konten $$, '42501', null, 'anon liest keine IBAN');
select throws_ok($$ select public.mandat_erfassen('10000000-0000-4000-8000-000000000002', 'Ben Muster', 'DE12500105170648489890', '2026-11-29') $$,
  '42501', null, 'anon erfasst kein Mandat');
reset role;

-- ---------- Änderungsprotokoll ohne IBAN ----------
select is((select count(*)::int from public.audit_log where tabelle = 'mandat_konten'), 4, 'Konten im Protokoll');
select is((select count(*)::int from public.audit_log where tabelle = 'mandat_konten' and neu ->> 'iban' !~ '•'), 0, 'Protokoll enthält nur die gekürzte IBAN');
select is((select count(*)::int from public.audit_log where tabelle <> 'verein_intern' and coalesce(alt::text, '') || coalesce(neu::text, '') ~ '[A-Z]{2}[0-9]{2}[0-9A-Z]{11,30}'), 0,
  'keine vollständige IBAN irgendwo im Protokoll');
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select is((select count(*)::int from public.audit_log where tabelle = 'mandat_konten'), 4, 'Kassenwart sieht den Verlauf der Konten (gekürzt)');
reset role;

-- ---------- Löschen mit dem Mitglied (Antrag, Löschfrist) ----------
select lives_ok($$ delete from public.mitglieder where id = '10000000-0000-4000-8000-000000000007' $$, 'Mitglied löschen (Administrator per SQL)');
select is((select count(*)::int from public.mandat_konten where mitglied_id = '10000000-0000-4000-8000-000000000007'), 0, 'IBAN mit dem Mitglied gelöscht');
select is((select count(*)::int from public.mandate where mitglied_id = '10000000-0000-4000-8000-000000000007')
        + (select count(*)::int from public.vorabinformationen where mitglied_id = '10000000-0000-4000-8000-000000000007'), 0, 'Mandat und Vorabinformation mit dem Mitglied gelöscht');
select is((select count(*)::int from public.audit_log where tabelle = 'mandat_konten' and aktion = 'geloescht' and alt ->> 'iban' ~ '•'), 1, 'Löschen protokolliert nur die gekürzte IBAN');
select is((select count(*)::int from public.audit_log where tabelle <> 'verein_intern' and coalesce(alt::text, '') || coalesce(neu::text, '') ~ '[A-Z]{2}[0-9]{2}[0-9A-Z]{11,30}'), 0,
  'auch nach dem Löschen keine vollständige IBAN im Protokoll');

-- volle IBAN nie als gekürzte (auch nicht als service_role, z. B. Online-Mandat B5c)
set local role service_role;
select throws_ok($$ insert into public.mandate (mitglied_id, form, kontoinhaber, iban_kurz, erteilt_am, online_nachweis)
  values ('10000000-0000-4000-8000-000000000002', 'online', 'Ben Muster', 'DE89370400440532013000', '2026-11-29', '{}') $$, '23514', null, 'gekürzte IBAN: volle IBAN abgelehnt');
select throws_ok($$ insert into public.mandate (mitglied_id, form, kontoinhaber, iban_kurz, erteilt_am, online_nachweis)
  values ('10000000-0000-4000-8000-000000000002', 'online', E'Ben\nMuster', 'DE89 •••• •••• •••• ••30 00', '2026-11-29', '{}') $$, '23514', null, 'Kontoinhaber ohne Steuerzeichen');
reset role;
insert into public.mandate (id, mitglied_id, form, kontoinhaber, iban_kurz, erteilt_am, online_nachweis)
  values ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002', 'online', 'Ben Muster', 'DE89 •••• •••• •••• ••30 00', '2026-11-29', '{}');
select throws_ok($$ insert into public.mandat_konten (mandat_id, iban) values ('20000000-0000-4000-8000-000000000001', 'DE12500105170648489890') $$,
  '23514', null, 'Konto muss zur gekürzten IBAN passen');
select lives_ok($$ insert into public.mandat_konten (mandat_id, iban) values ('20000000-0000-4000-8000-000000000001', 'DE89370400440532013000') $$,
  'passendes Konto');

-- weitere Ablehnungen
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select throws_ok($$ update public.vorabinformationen set betrag = 1 $$, '42501', null, 'Kassenwart ändert keine Vorabinformation');
select throws_ok($$ delete from public.vorabinformationen $$, '42501', null, 'Vorabinformationen nicht löschen');
select throws_ok($$ delete from public.mandat_konten $$, '42501', null, 'Konten nicht löschen');
reset role;
update public.aemter set bis = intern.heute() - 1 where mitglied_id = '10000000-0000-4000-8000-000000000003';
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select is((select count(*)::int from public.mandat_konten), 0, 'ehemaliger Kassenwart liest keine IBAN');
select throws_ok($$ select public.mandat_erfassen('10000000-0000-4000-8000-000000000002', 'Ben Muster', 'DE12500105170648489890', '2026-11-29') $$,
  '42501', null, 'ehemaliger Kassenwart erfasst kein Mandat');
reset role;
update public.aemter set bis = null where mitglied_id = '10000000-0000-4000-8000-000000000003';
set local role anon;
select throws_ok($$ select count(*) from public.vorabinformationen $$, '42501', null, 'anon liest keine Vorabinformationen');
reset role;

-- ---------- Vorabinformation wie die Sollstellung des nächsten Einzugs (§ 4 Abs. 9, § 5 Abs. 1–3) ----------
-- Beitrittsmonat = nächster Monat: nächster Einzug am Ersten des nächsten Monats (unabhängig vom Testdatum)
create temp table t as select (date_trunc('month', intern.heute()) + interval '1 month')::date as naechster;
grant select on t to authenticated;
insert into public.mitglieder (id, art, vorname, nachname, organisation, eingetreten_am, ausgetreten_am)
select x.id::uuid, x.art::public.mitglied_art, x.vorname, x.nachname, x.org, (t.naechster - interval '1 year')::date, x.aus
  from t, (values
    ('10000000-0000-4000-8000-000000000012', 'juristisch', null, null, 'Bäckerei Krümel GmbH', null::date),
    ('10000000-0000-4000-8000-000000000013', 'natuerlich', 'Lina', 'Lerche', null, null),
    ('10000000-0000-4000-8000-000000000014', 'natuerlich', 'Mia', 'Mond', null, null),
    ('10000000-0000-4000-8000-000000000015', 'natuerlich', 'Nils', 'Nebel', null, intern.heute() + 30),
    ('10000000-0000-4000-8000-000000000016', 'natuerlich', 'Olga', 'Ozean', null, intern.heute())) x(id, art, vorname, nachname, org, aus);
insert into public.mindestbeitraege (betrag, gueltig_ab, beschluss_am, ja_stimmen, anwesende) select 1500, naechster, intern.heute(), 3, 3 from t;
insert into public.nachlaesse (mitglied_id, beitragsjahr_beginn, art, betrag, antrag_am, beschluss_am, ja_stimmen, nein_stimmen, taetigkeit)
select '10000000-0000-4000-8000-000000000013'::uuid, naechster, 'erlass', 0, intern.heute(), intern.heute(), 3, 0, 'Kuchenbasar' from t
union all
select '10000000-0000-4000-8000-000000000014'::uuid, naechster, 'ermaessigung', 600, intern.heute(), intern.heute(), 3, 0, 'Gartenaktion' from t;
select pg_temp.als('00000000-0000-4000-8000-000000000003');
select lives_ok($$ select public.mandat_erfassen(x::uuid, 'Kontoinhaber', 'DE02120300000000202051', intern.heute())
  from unnest(array['10000000-0000-4000-8000-000000000012', '10000000-0000-4000-8000-000000000013', '10000000-0000-4000-8000-000000000014',
                    '10000000-0000-4000-8000-000000000015', '10000000-0000-4000-8000-000000000016']) x $$,
  'Mandate auch bei Kündigung zum späteren Tag und mit Austritt heute');
select results_eq($$ select betrag, erster_einzug from public.vorabinformationen where mitglied_id = '10000000-0000-4000-8000-000000000012' $$,
  $$ select 1500, naechster from t $$, 'Mindestbeitrag zu Beginn des Beitragsjahres des nächsten Einzugs (erhöht)');
select is((select count(*)::int from public.vorabinformationen where mitglied_id = '10000000-0000-4000-8000-000000000013'), 0, 'bei Erlass keine Vorabinformation');
select is((select betrag from public.vorabinformationen where mitglied_id = '10000000-0000-4000-8000-000000000014'), 600, 'Ermäßigung in der Vorabinformation');
reset role;

select * from finish();
rollback;
