-- Jede Tabelle im Schema public hat Row Level Security (AGENTS.md, ADR 0006).
begin;
select plan(1);

select is_empty(
  $$ select c.relname::text
       from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity $$,
  'alle Tabellen in public haben RLS'
);

select * from finish();
rollback;
