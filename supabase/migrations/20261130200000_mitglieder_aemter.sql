-- G5a: Mitglieder (Grunddaten), Ämter mit Amtszeit, Konto ↔ Mitglied, Administratoren; Rechte nach Amt (ADR 0006, 0009).

create extension if not exists btree_gist with schema extensions;

-- Hilfsfunktionen für Policies in einem eigenen Schema, das die API nicht anbietet (nicht per RPC aufrufbar).
create schema if not exists intern;
revoke all on schema intern from public;
grant usage on schema intern to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- Typen
-- ---------------------------------------------------------------------------------------------------------------

-- Satzung: § 7 Abs. 1 – Vorsitz, stellv. Vorsitz, Kassenwart, Schriftwart und Kassenprüfer in einer Person
create type public.amt as enum ('vorsitz', 'stv_vorsitz', 'kassenwart', 'schriftwart');
-- Satzung: § 7 Abs. 1 – gewählt durch die MV oder hinzugewählt durch den Vorstand bei Ausscheiden
create type public.amt_art as enum ('gewaehlt', 'hinzugewaehlt');
-- Satzung: § 4 Abs. 1 – natürliche oder juristische Person bzw. Personenvereinigung
create type public.mitglied_art as enum ('natuerlich', 'juristisch');

-- ---------------------------------------------------------------------------------------------------------------
-- Tabellen
-- ---------------------------------------------------------------------------------------------------------------

-- Grunddaten; Anschrift, Status und Beitrag folgen mit Phase 2 (M1–M4).
create table public.mitglieder (
  id uuid primary key default gen_random_uuid(),
  art public.mitglied_art not null default 'natuerlich',
  vorname text check (length(vorname) <= 100),
  nachname text check (length(nachname) <= 100),
  organisation text check (length(organisation) <= 200),
  email text check (email ~ '^[^@\s]+@[^@\s]+$' and length(email) <= 254),
  eingetreten_am date not null,
  ausgetreten_am date,
  check (art = 'juristisch' or (nachname is not null and length(nachname) > 0)),
  check (art = 'natuerlich' or (organisation is not null and length(organisation) > 0)),
  check (ausgetreten_am is null or ausgetreten_am >= eingetreten_am)
);
comment on table public.mitglieder is 'Mitglieder (Grunddaten, Satzung § 4); Personendaten – Zugriff nur Vorstand und eigene Zeile.';

create table public.aemter (
  id uuid primary key default gen_random_uuid(),
  mitglied_id uuid not null references public.mitglieder (id) on delete restrict,
  amt public.amt not null,
  art public.amt_art not null default 'gewaehlt',
  von date not null,
  bis date,
  check (bis is null or bis >= von),
  -- Jedes Amt zu jedem Zeitpunkt höchstens einmal besetzt
  exclude using gist (amt with =, daterange(von, bis, '[]') with &&),
  -- Jede Person höchstens ein Amt zugleich (Satzung § 7 Abs. 1: vier getrennte Ämter; Kasse und Kassenprüfung
  -- nicht in einer Hand – Vier-Augen-Prinzip, Konzept 2.3)
  exclude using gist (mitglied_id with =, daterange(von, bis, '[]') with &&)
);
comment on table public.aemter is 'Vorstandsämter mit Amtszeit (Satzung § 7 Abs. 1); bis = null: im Amt bis zur Neuwahl.';
create index aemter_mitglied on public.aemter (mitglied_id);

-- Konto (Supabase Auth) ↔ Mitglied. Verknüpft durch Administrator bzw. ab G5c durch die Einladung.
create table public.profile (
  user_id uuid primary key references auth.users (id) on delete cascade,
  mitglied_id uuid not null unique references public.mitglieder (id) on delete restrict
);
comment on table public.profile is 'Verknüpfung Konto ↔ Mitglied; Rechte ergeben sich aus den Ämtern des Mitglieds.';

-- Technische Rolle für die Einrichtung (AGENTS.md). Pflege nur per SQL im Dashboard, nie über die API.
create table public.administratoren (
  user_id uuid primary key references auth.users (id) on delete cascade
);
comment on table public.administratoren is 'Administratoren (Einrichtung, Notfall); nur per SQL pflegen (docs/dev/SUPABASE.md).';

-- ---------------------------------------------------------------------------------------------------------------
-- Regeln aus der Satzung
-- ---------------------------------------------------------------------------------------------------------------

-- Heutiges Datum in der Zeitzone des Vereins
create function intern.heute() returns date
  language sql stable set search_path = '' as $$ select (now() at time zone 'Europe/Berlin')::date $$;

-- Satzung: § 7 Abs. 1 – Vorstandsmitglieder können nur Mitglieder des Vereins werden.
-- Bewusst kein security definer: Der Trigger sieht nur Mitglieder, die die handelnde Person sehen darf
-- (kein Orakel über fremde Ein-/Austrittsdaten); findet er das Mitglied nicht, lehnt er ab.
create function intern.amt_pruefen() returns trigger
  language plpgsql set search_path = '' as $$
declare
  m public.mitglieder;
begin
  select * into m from public.mitglieder where id = new.mitglied_id;
  if not found then
    raise exception 'Mitglied nicht gefunden.' using errcode = '42501';
  end if;
  if new.von < m.eingetreten_am or (m.ausgetreten_am is not null and new.von > m.ausgetreten_am) then
    raise exception 'Ein Amt kann nur ein Mitglied übernehmen (Satzung § 7 Abs. 1).' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger aemter_nur_mitglieder before insert or update on public.aemter
  for each row execute function intern.amt_pruefen();

-- Ein- und Austritt ändern nur Vorsitz, stellv. Vorsitz und Administratoren (sonst könnte jedes
-- Vorstandsmitglied über den Austritt anderen die Rechte entziehen). Für Wartung per SQL im Dashboard
-- (Rolle postgres) gilt die Prüfung nicht.
create function intern.mitglied_daten_pruefen() returns trigger
  language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon')
     and (new.eingetreten_am is distinct from old.eingetreten_am or new.ausgetreten_am is distinct from old.ausgetreten_am)
     and not (intern.hat_amt('vorsitz', 'stv_vorsitz') or intern.ist_admin()) then
    raise exception 'Ein- und Austritt ändern nur Vorsitz, stellv. Vorsitz oder Administrator.' using errcode = '42501';
  end if;
  return new;
end $$;

-- Satzung: § 7 Abs. 1 – mit der Beendigung der Mitgliedschaft endet auch das Amt.
-- Der Austritt beendet die Ämter fest (aemter.bis); ein späteres Zurücksetzen lässt sie nicht wieder aufleben.
-- Danach dürfen keine Ämter außerhalb der Mitgliedschaft liegen.
create function intern.mitglied_aemter_anpassen() returns trigger
  language plpgsql set search_path = '' as $$
begin
  if new.ausgetreten_am is not null then
    update public.aemter set bis = new.ausgetreten_am
     where mitglied_id = new.id and von <= new.ausgetreten_am and (bis is null or bis > new.ausgetreten_am);
  end if;
  if exists (select 1 from public.aemter a
              where a.mitglied_id = new.id
                and (a.von < new.eingetreten_am or (new.ausgetreten_am is not null and a.von > new.ausgetreten_am))) then
    raise exception 'Ein Amt läge außerhalb der Mitgliedschaft (Satzung § 7 Abs. 1).' using errcode = '23514';
  end if;
  return null;
end $$;

create trigger mitglieder_daten_pruefen before update on public.mitglieder
  for each row execute function intern.mitglied_daten_pruefen();
create trigger mitglieder_aemter_anpassen after update of eingetreten_am, ausgetreten_am on public.mitglieder
  for each row execute function intern.mitglied_aemter_anpassen();

-- ---------------------------------------------------------------------------------------------------------------
-- Hilfsfunktionen für Policies (security definer: lesen profile/aemter an der RLS vorbei; liefern nur Angaben
-- über die angemeldete Person – Wahrheitswerte bzw. die eigene Mitglieds-ID)
-- ---------------------------------------------------------------------------------------------------------------

create function intern.eigenes_mitglied() returns uuid
  language sql stable security definer set search_path = '' as $$
  select mitglied_id from public.profile where user_id = (select auth.uid())
$$;

create function intern.ist_admin() returns boolean
  language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.administratoren where user_id = (select auth.uid()))
$$;

-- Hat die angemeldete Person heute eines der Ämter?
-- Satzung: § 7 Abs. 1 – Amtszeit; mit dem Ende der Mitgliedschaft endet auch das Amt
create function intern.hat_amt(variadic gesucht public.amt[]) returns boolean
  language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
      from public.profile p
      join public.aemter a on a.mitglied_id = p.mitglied_id
      join public.mitglieder m on m.id = p.mitglied_id
     where p.user_id = (select auth.uid())
       and a.amt = any (gesucht)
       and a.von <= intern.heute()
       and (a.bis is null or a.bis >= intern.heute())
       and (m.ausgetreten_am is null or m.ausgetreten_am >= intern.heute())
  )
$$;

create function intern.ist_vorstand() returns boolean
  language sql stable security definer set search_path = '' as $$
  select intern.hat_amt('vorsitz', 'stv_vorsitz', 'kassenwart', 'schriftwart')
$$;

revoke all on all functions in schema intern from public;
grant execute on function intern.eigenes_mitglied(), intern.ist_admin(), intern.hat_amt(public.amt[]),
  intern.ist_vorstand(), intern.heute() to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- Rechte und Policies (Konzept Kap. 4); anon bekommt nichts
-- ---------------------------------------------------------------------------------------------------------------

alter table public.mitglieder enable row level security;
alter table public.aemter enable row level security;
alter table public.profile enable row level security;
alter table public.administratoren enable row level security;

revoke all on public.mitglieder, public.aemter, public.profile, public.administratoren from anon, authenticated;
-- Spaltenrechte: id nie änderbar; bei Ämtern nur Ende und Art (Fehleingaben korrigiert der Administrator)
grant select, insert, delete on public.mitglieder to authenticated;
grant update (art, vorname, nachname, organisation, email, eingetreten_am, ausgetreten_am) on public.mitglieder to authenticated;
grant select, insert, delete on public.aemter to authenticated;
grant update (bis, art) on public.aemter to authenticated;
grant select, insert, update, delete on public.profile to authenticated;
grant select on public.administratoren to authenticated;

-- Mitglieder: Vorstand und Administratoren lesen und bearbeiten; jede Person liest die eigene Zeile.
-- Löschen nur Administratoren (Löschkonzept folgt mit D2).
create policy mitglieder_lesen on public.mitglieder for select to authenticated
  using ((select intern.ist_vorstand()) or (select intern.ist_admin()) or id = (select intern.eigenes_mitglied()));
create policy mitglieder_anlegen on public.mitglieder for insert to authenticated
  with check ((select intern.ist_vorstand()) or (select intern.ist_admin()));
create policy mitglieder_aendern on public.mitglieder for update to authenticated
  using ((select intern.ist_vorstand()) or (select intern.ist_admin()))
  with check ((select intern.ist_vorstand()) or (select intern.ist_admin()));
create policy mitglieder_loeschen on public.mitglieder for delete to authenticated
  using ((select intern.ist_admin()));

-- Ämter: Vorstand und Administratoren lesen alle, Mitglieder die eigenen; eintragen und beenden nur Vorsitz/Stellv.
-- und Administratoren; löschen (Fehleingaben) nur Administratoren – sonst ginge die Historie verloren.
create policy aemter_lesen on public.aemter for select to authenticated
  using ((select intern.ist_vorstand()) or (select intern.ist_admin()) or mitglied_id = (select intern.eigenes_mitglied()));
create policy aemter_anlegen on public.aemter for insert to authenticated
  with check ((select intern.hat_amt('vorsitz', 'stv_vorsitz')) or (select intern.ist_admin()));
create policy aemter_aendern on public.aemter for update to authenticated
  using ((select intern.hat_amt('vorsitz', 'stv_vorsitz')) or (select intern.ist_admin()))
  with check ((select intern.hat_amt('vorsitz', 'stv_vorsitz')) or (select intern.ist_admin()));
create policy aemter_loeschen on public.aemter for delete to authenticated
  using ((select intern.ist_admin()));

-- Profile: eigene Zeile, Vorsitz/Stellv. und Administratoren lesen (wer hat ein Konto); verknüpfen nur
-- Administratoren (ab G5c die Einladung).
create policy profile_lesen on public.profile for select to authenticated
  using (user_id = (select auth.uid()) or (select intern.hat_amt('vorsitz', 'stv_vorsitz')) or (select intern.ist_admin()));
create policy profile_anlegen on public.profile for insert to authenticated
  with check ((select intern.ist_admin()));
create policy profile_aendern on public.profile for update to authenticated
  using ((select intern.ist_admin())) with check ((select intern.ist_admin()));
create policy profile_loeschen on public.profile for delete to authenticated
  using ((select intern.ist_admin()));

-- Administratoren: nur die eigene Zeile lesen (die App erkennt so die Rolle); keine Schreibrechte über die API.
create policy administratoren_lesen on public.administratoren for select to authenticated
  using (user_id = (select auth.uid()));
