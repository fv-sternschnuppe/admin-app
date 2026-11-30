-- G5c: Einladen in der App (ADR 0010). Protokoll der Einladungen, Konto-Status in profile, Recht zum Einladen.

-- Konto aktiv seit: gesetzt, sobald die eingeladene Person die Einladung angenommen hat (E-Mail bestätigt).
alter table public.profile add column konto_aktiv_seit timestamptz;
comment on column public.profile.konto_aktiv_seit is 'Einladung angenommen (E-Mail bestätigt); null = eingeladen, noch nicht angenommen.';

-- Den Status setzt nur die Datenbank (Trigger), nie die API: nur die Verknüpfung selbst ist änderbar
revoke update on public.profile from authenticated;
grant update (mitglied_id) on public.profile to authenticated;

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
revoke all on function intern.konto_aktiv_setzen() from public, authenticated;
create trigger konto_aktiv_setzen after update of email_confirmed_at on auth.users
  for each row execute function intern.konto_aktiv_setzen();

-- Wird die Verknüpfung angelegt, nachdem das Konto schon bestätigt ist (bestehendes Konto), den Status sofort setzen
create function intern.profil_status_setzen() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  if new.konto_aktiv_seit is null then
    select email_confirmed_at into new.konto_aktiv_seit from auth.users where id = new.user_id;
  end if;
  return new;
end $$;
revoke all on function intern.profil_status_setzen() from public, authenticated;
create trigger profil_status_setzen before insert on public.profile
  for each row execute function intern.profil_status_setzen();

-- Protokoll der Einladungen (Nachweis, Anzeige „Eingeladen am …“, Grenze gegen Missbrauch).
-- Geschrieben nur von der Edge Function `einladen` (service_role).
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
