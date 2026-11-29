-- G3: Stammdaten des Vereins (eine Zeile). Öffentlich lesbar – die Angaben stehen in der Satzung (§ 1).
-- Ändern nur über Migrationen bzw. später über die Einstellungen (G5, mit eigener Policy).

create table public.verein (
  id smallint primary key default 1 check (id = 1),
  name text not null check (length(name) between 1 and 200),
  kurzname text not null check (length(kurzname) between 1 and 100),
  strasse text not null,
  plz text not null check (plz ~ '^[0-9]{5}$'),
  ort text not null,
  satzung_vom date not null,
  geaendert_am timestamptz not null default now()
);

comment on table public.verein is 'Stammdaten des Vereins (genau eine Zeile, id = 1); Satzung § 1.';
comment on column public.verein.satzung_vom is 'Datum der gültigen Satzungsfassung (docs/satzung/FASSUNGEN.md).';

alter table public.verein enable row level security;

-- Supabase vergibt in public standardmäßig alle Rechte an anon/authenticated: ausdrücklich zurücknehmen.
revoke all on table public.verein from anon, authenticated;
grant select on table public.verein to anon, authenticated;

-- Lesen für alle: Name und Sitz sind öffentlich (Satzung, Vereinsregister). Keine Schreib-Policies.
create policy verein_lesen on public.verein
  for select to anon, authenticated
  using (true);

insert into public.verein (id, name, kurzname, strasse, plz, ort, satzung_vom)
values (1, 'Förderverein Sternschnuppe Wildeshausen', 'Förderverein Sternschnuppe', 'Heidloge 16', '27793', 'Wildeshausen', '2026-11-22');
