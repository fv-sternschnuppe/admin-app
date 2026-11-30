-- Jede Tabelle im Schema public hat Row Level Security und mindestens eine Policy; Views laufen mit den Rechten
-- der aufrufenden Person (AGENTS.md, ADR 0006). Hilfsfunktionen liegen in „intern“ und sind für anon gesperrt.
begin;
select plan(4);

select is_empty(
  $$ select c.relname::text
       from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity $$,
  'alle Tabellen in public haben RLS'
);

select is_empty(
  $$ select c.relname::text
       from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind in ('r', 'p')
        and not exists (select 1 from pg_policies p where p.schemaname = 'public' and p.tablename = c.relname) $$,
  'jede Tabelle in public hat mindestens eine Policy'
);

select is_empty(
  $$ select c.relname::text
       from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'v'
        and not coalesce(c.reloptions @> array['security_invoker=true'], false) $$,
  'Views in public mit security_invoker'
);

select is_empty(
  $$ select p.proname::text
       from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.prosecdef $$,
  'keine security-definer-Funktionen in public (gehören nach „intern“)'
);

select * from finish();
rollback;
