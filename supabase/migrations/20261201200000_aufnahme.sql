-- M3a (ADR 0009, Nachtrag M3): Aufnahme nach Satzung § 4 Abs. 1–2 und Mockup M3.
-- Antrag (Eingang, Form, Datenschutzhinweise) → Beschluss des Vorstands (Annahme oder Ablehnung) → Aushändigung der
-- Aufnahmebestätigung; erst die Aushändigung macht die Mitgliedschaft wirksam (eingetreten_am = ausgehaendigt_am).
-- Status wie js/regeln/mitgliedschaft.js (M1, F12); erlaubte Übergänge erzwingt ein Trigger.

create type public.mitglied_status as enum (
  'beantragt', 'aufgenommen', 'aktiv', 'abgelehnt', 'zurueckgezogen',
  'gekuendigt', 'ausgeschlossen', 'verstorben', 'erloschen', 'ausgetreten'
);

alter table public.mitglieder
  add column status public.mitglied_status not null default 'aktiv',
  add column antrag_am date,
  add column antrag_form text check (antrag_form in ('papier', 'email', 'online')),
  add column datenschutzhinweis boolean not null default false,
  add column beschluss_am date,
  add column beschluss_vermerk text check (length(btrim(beschluss_vermerk)) between 1 and 200),
  add column ausgehaendigt_am date,
  add column aushaendigung_art text check (aushaendigung_art in ('persoenlich', 'zugang')),
  alter column eingetreten_am drop not null;

-- Bestand: Wer schon ausgetreten ist, bekommt den Endzustand
update public.mitglieder set status = 'ausgetreten' where ausgetreten_am is not null and ausgetreten_am < intern.heute();

alter table public.mitglieder
  -- Vor der Aushändigung besteht keine Mitgliedschaft, danach immer (Satzung § 4 Abs. 2)
  add constraint mitglieder_eintritt_je_status check (
    (status in ('beantragt', 'aufgenommen', 'abgelehnt', 'zurueckgezogen')) = (eingetreten_am is null)),
  add constraint mitglieder_antrag check (status <> 'beantragt' or antrag_am is not null),
  add constraint mitglieder_beschluss check (status not in ('aufgenommen', 'abgelehnt') or beschluss_am is not null),
  add constraint mitglieder_reihenfolge check (
    (beschluss_am is null or antrag_am is null or beschluss_am >= antrag_am)
    and (ausgehaendigt_am is null or beschluss_am is null or ausgehaendigt_am >= beschluss_am)),
  add constraint mitglieder_aushaendigung check (ausgehaendigt_am is null or eingetreten_am = ausgehaendigt_am);

comment on column public.mitglieder.status is 'Status der Mitgliedschaft (Konzept 2.1, js/regeln/mitgliedschaft.js); Übergänge per Trigger.';
comment on column public.mitglieder.beschluss_am is 'Datum des Vorstandsbeschlusses über Annahme oder Ablehnung (§ 4 Abs. 2); keine Begründung gespeichert.';
comment on column public.mitglieder.ausgehaendigt_am is 'Aushändigung der Aufnahmebestätigung – ab diesem Tag wirksam (§ 4 Abs. 2) = eingetreten_am.';
create index mitglieder_status on public.mitglieder (status);

grant update (status, antrag_am, antrag_form, datenschutzhinweis, beschluss_am, beschluss_vermerk, ausgehaendigt_am,
  aushaendigung_art) on public.mitglieder to authenticated;

-- Erlaubte Übergänge (wie UEBERGAENGE in js/regeln/mitgliedschaft.js). Neu angelegt wird ein Antrag („beantragt“) oder
-- ein bestehendes Mitglied („aktiv“, z. B. Gründungsmitglieder, M2). Gilt für die App; der Administrator kann im
-- SQL Editor Fehleingaben korrigieren (steht im Änderungsprotokoll).
-- Satzung: § 4 Abs. 1–3
create function intern.status_pruefen() returns trigger
  language plpgsql set search_path = '' as $$
declare
  erlaubt boolean;
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;
  if tg_op = 'INSERT' then
    erlaubt := new.status in ('beantragt', 'aktiv');
  elsif new.status is not distinct from old.status then
    return new;
  else
    erlaubt := case old.status
      when 'beantragt' then new.status in ('aufgenommen', 'abgelehnt', 'zurueckgezogen')
      when 'aufgenommen' then new.status in ('aktiv', 'zurueckgezogen')
      when 'aktiv' then new.status in ('gekuendigt', 'ausgeschlossen', 'verstorben', 'erloschen')
      when 'gekuendigt' then new.status in ('ausgetreten', 'ausgeschlossen', 'verstorben', 'erloschen')
      else false
    end;
  end if;
  if not erlaubt
     or (new.status = 'verstorben' and new.art <> 'natuerlich')
     or (new.status = 'erloschen' and new.art <> 'juristisch') then
    raise exception 'Dieser Statuswechsel ist nach der Satzung nicht vorgesehen (§ 4).' using errcode = '23514';
  end if;
  return new;
end $$;
revoke all on function intern.status_pruefen() from public, anon, authenticated;
create trigger mitglieder_status_pruefen before insert or update of status on public.mitglieder
  for each row execute function intern.status_pruefen();

-- Eintritt: Die Aushändigung (erster Eintritt, vorher leer) trägt jedes Vorstandsmitglied ein (Mockup M3,
-- Entscheidung 3); einen bestehenden Eintritt oder einen Austritt ändern weiter nur Vorsitz, Stellv., Administrator.
create or replace function intern.mitglied_daten_pruefen() returns trigger
  language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon') and not (intern.hat_amt('vorsitz', 'stv_vorsitz') or intern.ist_admin()) then
    if (old.eingetreten_am is not null and new.eingetreten_am is distinct from old.eingetreten_am)
       or new.ausgetreten_am is distinct from old.ausgetreten_am then
      raise exception 'Ein- und Austritt ändern nur Vorsitz, stellv. Vorsitz oder Administrator.' using errcode = '42501';
    end if;
    if new.email is distinct from old.email
       and exists (select 1 from public.aemter a where a.mitglied_id = new.id and (a.bis is null or a.bis >= intern.heute())) then
      raise exception 'Die E-Mail eines Amtsträgers ändern nur Vorsitz, stellv. Vorsitz oder Administrator.' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

-- Ein Amt nur für Mitglieder: auch nicht für Antragsteller ohne Eintritt (Satzung § 7 Abs. 1)
create or replace function intern.amt_pruefen() returns trigger
  language plpgsql set search_path = '' as $$
declare
  m public.mitglieder;
begin
  select * into m from public.mitglieder where id = new.mitglied_id;
  if not found then
    raise exception 'Mitglied nicht gefunden.' using errcode = '42501';
  end if;
  if m.eingetreten_am is null or new.von < m.eingetreten_am or (m.ausgetreten_am is not null and new.von > m.ausgetreten_am) then
    raise exception 'Ein Amt kann nur ein Mitglied übernehmen (Satzung § 7 Abs. 1).' using errcode = '23514';
  end if;
  return new;
end $$;
