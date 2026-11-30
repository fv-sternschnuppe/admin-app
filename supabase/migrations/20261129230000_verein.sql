-- G3: Grundeinstellungen der Rechte und Stammdaten des Vereins.

-- Supabase vergibt für neue Objekte in public standardmäßig alle Rechte an anon/authenticated
-- (Tabellen, Sequenzen, Funktionen). Abschalten: Jede Migration vergibt Rechte ausdrücklich (AGENTS.md, ADR 0006).
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated;
-- EXECUTE für PUBLIC ist eine globale Voreinstellung von Postgres (nicht je Schema)
alter default privileges revoke execute on functions from public;

-- Stammdaten (eine Zeile). Öffentlich lesbar – NUR Angaben, die in der Satzung (§ 1) bzw. im Vereinsregister stehen.
-- Bankverbindung, Gläubiger-ID, Finanzamt/Bescheide gehören NICHT hierher, sondern in eine eigene Tabelle mit
-- Policies je Amt (G5). Ändern nur über Migrationen bzw. später über die Einstellungen (G5, eigene Policy).
create table public.verein (
  id smallint primary key default 1 check (id = 1),
  name text not null check (length(name) between 1 and 200),
  kurzname text not null check (length(kurzname) between 1 and 100),
  strasse text not null check (length(strasse) between 1 and 200),
  plz text not null check (plz ~ '^[0-9]{5}$'),
  ort text not null check (length(ort) between 1 and 100),
  satzung_vom date not null
);

comment on table public.verein is 'Stammdaten des Vereins (genau eine Zeile, id = 1), nur öffentliche Angaben; Satzung § 1.';
comment on column public.verein.satzung_vom is 'Datum der gültigen Satzungsfassung (docs/satzung/FASSUNGEN.md).';

alter table public.verein enable row level security;

revoke all on table public.verein from anon, authenticated;
grant select on table public.verein to anon, authenticated;

-- Lesen für alle: Name und Sitz sind öffentlich (Satzung, Vereinsregister). Keine Schreib-Policies.
create policy verein_lesen on public.verein
  for select to anon, authenticated
  using (true);

insert into public.verein (id, name, kurzname, strasse, plz, ort, satzung_vom)
values (1, 'Förderverein Sternschnuppe Wildeshausen', 'Förderverein Sternschnuppe', 'Heidloge 16', '27793', 'Wildeshausen', '2026-11-22');
