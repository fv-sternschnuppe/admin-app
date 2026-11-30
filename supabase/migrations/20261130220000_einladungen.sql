-- G5c: Einladen in der App (ADR 0010). Protokoll der Einladungen, Konto-Status in profile, Recht zum Einladen.

-- Konto aktiv seit: gesetzt, sobald die eingeladene Person die Einladung angenommen hat (E-Mail bestätigt).
alter table public.profile add column konto_aktiv_seit timestamptz;
comment on column public.profile.konto_aktiv_seit is 'Einladung angenommen (E-Mail bestätigt); null = eingeladen, noch nicht angenommen.';

-- Den Status setzt nur die Datenbank (Trigger), nie die API: nur die Verknüpfung selbst ist anleg- und änderbar
revoke insert, update on public.profile from authenticated;
grant insert (user_id, mitglied_id), update (mitglied_id) on public.profile to authenticated;

-- Bestehende Konten (vor G5c im Dashboard eingeladen) übernehmen
update public.profile p set konto_aktiv_seit = u.email_confirmed_at
  from auth.users u where u.id = p.user_id and u.email_confirmed_at is not null;

-- Sobald ein Konto bestätigt wird, den Status in profile nachziehen (Trigger auf auth.users, wie von Supabase vorgesehen)
create function intern.konto_aktiv_setzen() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  if new.email_confirmed_at is not null then
    update public.profile set konto_aktiv_seit = coalesce(konto_aktiv_seit, new.email_confirmed_at) where user_id = new.id;
  end if;
  return null;
end $$;
revoke all on function intern.konto_aktiv_setzen() from public, anon, authenticated;
create trigger konto_aktiv_setzen after update of email_confirmed_at on auth.users
  for each row execute function intern.konto_aktiv_setzen();

-- Beim Anlegen der Verknüpfung den Status immer aus dem Konto übernehmen (nie einen mitgeschickten Wert)
create function intern.profil_status_setzen() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  select email_confirmed_at into new.konto_aktiv_seit from auth.users where id = new.user_id;
  return new;
end $$;
revoke all on function intern.profil_status_setzen() from public, anon, authenticated;
create trigger profil_status_setzen before insert on public.profile
  for each row execute function intern.profil_status_setzen();

-- Die E-Mail eines Mitglieds mit aktuellem oder künftigem Amt ändern nur Vorsitz, stellv. Vorsitz und Administrator
-- (sonst könnte z. B. der Kassenwart die Adresse eines Amtsträgers auf ein eigenes Postfach setzen und dessen
-- Einladung samt Rechten erhalten). Ersetzt die Prüfung aus G5a und behält deren Regeln für Ein-/Austritt.
create or replace function intern.mitglied_daten_pruefen() returns trigger
  language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon') and not (intern.hat_amt('vorsitz', 'stv_vorsitz') or intern.ist_admin()) then
    if new.eingetreten_am is distinct from old.eingetreten_am or new.ausgetreten_am is distinct from old.ausgetreten_am then
      raise exception 'Ein- und Austritt ändern nur Vorsitz, stellv. Vorsitz oder Administrator.' using errcode = '42501';
    end if;
    if new.email is distinct from old.email
       and exists (select 1 from public.aemter a where a.mitglied_id = new.id and (a.bis is null or a.bis >= intern.heute())) then
      raise exception 'Die E-Mail eines Amtsträgers ändern nur Vorsitz, stellv. Vorsitz oder Administrator.' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

-- Protokoll der Einladungen (Nachweis, Anzeige „Eingeladen am …“, Grenze gegen Missbrauch). Aufbewahrung: Konzept 3.3.
-- Geschrieben nur von der Edge Function `einladen` (service_role) – vor dem Versand, damit parallele Aufrufe mitzählen.
create table public.einladungen (
  id uuid primary key default gen_random_uuid(),
  mitglied_id uuid not null references public.mitglieder (id) on delete cascade,
  eingeladen_von uuid references auth.users (id) on delete set null,
  eingeladen_am timestamptz not null default now()
);
comment on table public.einladungen is 'Einladungen zur Vereinsverwaltung (ADR 0010); nur die Edge Function schreibt.';
create index einladungen_von_am on public.einladungen (eingeladen_von, eingeladen_am desc);
create index einladungen_mitglied_am on public.einladungen (mitglied_id, eingeladen_am desc);

alter table public.einladungen enable row level security;
revoke all on public.einladungen from anon, authenticated;
grant select on public.einladungen to authenticated;

-- Lesen: wer einladen darf (Vorsitz, stellv. Vorsitz, Administrator) – dieselben, die Verknüpfungen lesen dürfen
create policy einladungen_lesen on public.einladungen for select to authenticated
  using ((select intern.hat_amt('vorsitz', 'stv_vorsitz')) or (select intern.ist_admin()));

-- Darf die angemeldete Person einladen? (für die Oberfläche und die Edge Function; liefert nur einen Wahrheitswert)
create function public.darf_einladen() returns boolean
  language sql stable security invoker set search_path = '' as $$
  select intern.hat_amt('vorsitz', 'stv_vorsitz') or intern.ist_admin()
$$;
revoke all on function public.darf_einladen() from public, anon;
grant execute on function public.darf_einladen() to authenticated;
