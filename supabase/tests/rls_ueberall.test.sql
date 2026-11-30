-- Jede Tabelle im Schema public hat Row Level Security und mindestens eine Policy; Views laufen mit den Rechten
-- der aufrufenden Person (AGENTS.md, ADR 0006). Hilfsfunktionen liegen in „intern“ und sind für anon gesperrt.
-- Jede fachliche Tabelle hat den Trigger für das Änderungsprotokoll (ADR 0011).
begin;
select plan(5);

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

select is_empty(
  $$ select c.relname::text
       from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind in ('r', 'p')
        and c.relname not in ('audit_log', 'einladungen')
        and not exists (select 1 from pg_trigger t join pg_proc f on f.oid = t.tgfoid
                         where t.tgrelid = c.oid and f.proname = 'protokollieren' and not t.tgisinternal
                           -- je Zeile (1), nach der Änderung (nicht 2), bei insert (4), delete (8) und update (16)
                           and (t.tgtype & 31) = 29) $$,
  'jede fachliche Tabelle schreibt ins Änderungsprotokoll (G6, after insert/update/delete je Zeile)'
);

select * from finish();
rollback;
