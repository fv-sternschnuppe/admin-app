-- Neue Objekte in public bekommen keine Rechte für anon/authenticated (Migration 20261129230000_verein.sql).
begin;
select plan(3);

create table public.probe_rechte (id int);
create function public.probe_funktion() returns int language sql as 'select 1';

select table_privs_are('public', 'probe_rechte', 'anon', array[]::text[], 'neue Tabelle: anon ohne Rechte');
select table_privs_are('public', 'probe_rechte', 'authenticated', array[]::text[], 'neue Tabelle: authenticated ohne Rechte');
select function_privs_are('public', 'probe_funktion', array[]::text[], 'anon', array[]::text[], 'neue Funktion: anon darf nicht ausführen');

select * from finish();
rollback;
