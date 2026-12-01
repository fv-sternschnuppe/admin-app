-- B3a (ADR 0015): Zahlungen auf Beiträge. Jede Zahlung gehört zu einer Sollstellung (Mitglied und Beitragsjahr),
-- höchstens bis zum offenen Betrag; Teilzahlungen erlaubt; nicht änderbar, Storno mit Grund statt Löschen. Erfassen
-- dürfen Kassenwart, Vorsitz, stellv. Vorsitz und Administrator – auch die eigene Zahlung (Entscheidung zum Mockup B3).
-- Satzung: § 4 Abs. 3 und 5, § 5 Abs. 3

create table public.zahlungen (
  id uuid primary key default gen_random_uuid(),
  sollstellung_id uuid not null references public.sollstellungen (id) on delete restrict,
  -- aus der Sollstellung (Trigger), nicht über die API wählbar
  mitglied_id uuid not null references public.mitglieder (id) on delete restrict,
  eingang_am date not null,
  betrag integer not null check (betrag > 0),
  art text not null check (art in ('ueberweisung', 'bar')),
  erfasst_am timestamptz not null default now(),
  -- Mitglied der erfassenden Person (nicht das Konto, ADR 0013); leer bei einem Administratorkonto ohne Mitglied
  erfasst_von_mitglied uuid,
  storniert_am timestamptz,
  storniert_von_mitglied uuid,
  storno_grund text check (length(btrim(storno_grund)) between 1 and 200),
  check ((storniert_am is null) = (storno_grund is null))
);
create index zahlungen_sollstellung on public.zahlungen (sollstellung_id);
create index zahlungen_mitglied on public.zahlungen (mitglied_id);
comment on table public.zahlungen is 'Zahlungen (Überweisung, bar) auf eine Sollstellung, höchstens der offene Betrag; Storno mit Grund statt Löschen (ADR 0015).';
comment on column public.zahlungen.storno_grund is 'Nur der Anlass des Stornos (z. B. „doppelt erfasst“) – keine Angaben zu persönlichen Umständen.';

-- Zahlung: nur gegen eine gültige Sollstellung, höchstens der offene Betrag (Sperre je Sollstellung, nicht
-- „for update“ – das unterläge der Update-Policy der Sollstellungen, die der Kassenwart nicht hat), Eingang nicht in
-- der Zukunft; danach nur einmal stornierbar.
-- Satzung: § 5 Abs. 3, § 4 Abs. 5
create function intern.zahlung_pruefen() returns trigger
  language plpgsql set search_path = '' as $$
declare
  s public.sollstellungen;
  bisher integer;
begin
  -- Rechte zuerst (die Policies prüfen erst nach dem Trigger): erfassen und stornieren Kassenwart, Vorsitz, Stellv.,
  -- Administrator – auch die eigene Zahlung
  if current_user in ('authenticated', 'anon') and not (intern.hat_amt('vorsitz', 'stv_vorsitz', 'kassenwart') or intern.ist_admin()) then
    raise exception 'Zahlungen erfassen Kassenwart, Vorsitz, stellv. Vorsitz oder Administrator.' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' then
    if (new.sollstellung_id, new.mitglied_id, new.eingang_am, new.betrag, new.art, new.erfasst_am, new.erfasst_von_mitglied)
       is distinct from (old.sollstellung_id, old.mitglied_id, old.eingang_am, old.betrag, old.art, old.erfasst_am, old.erfasst_von_mitglied)
       or old.storniert_am is not null or new.storniert_am is null then
      raise exception 'Zahlungen werden nicht geändert, nur einmal storniert.' using errcode = '23514';
    end if;
    new.storniert_am := now();
    new.storniert_von_mitglied := intern.eigenes_mitglied();
    return new;
  end if;

  perform pg_advisory_xact_lock(hashtext('zahlung:' || new.sollstellung_id::text));
  -- Sollstellung und Summe lesen mit den Rechten der erfassenden Person (RLS): richtig, solange jede Rolle, die erfassen
  -- darf, alle Sollstellungen und Zahlungen lesen darf – pgTAP prüft das („Erfassende sehen alle …“).
  select * into s from public.sollstellungen x where x.id = new.sollstellung_id;
  if s.id is null or s.storniert_am is not null then
    raise exception 'Keine gültige Sollstellung für diese Zahlung.' using errcode = '23514';
  end if;
  if new.eingang_am > intern.heute() then
    raise exception 'Der Eingang liegt in der Zukunft.' using errcode = '23514';
  end if;
  select coalesce(sum(z.betrag), 0) into bisher from public.zahlungen z
   where z.sollstellung_id = new.sollstellung_id and z.storniert_am is null;
  if bisher + new.betrag > s.betrag then
    raise exception 'Höchstens der offene Betrag (% Cent).', greatest(s.betrag - bisher, 0) using errcode = '23514';
  end if;
  new.mitglied_id := s.mitglied_id;
  new.erfasst_am := now();
  new.erfasst_von_mitglied := intern.eigenes_mitglied();
  new.storniert_am := null;
  new.storniert_von_mitglied := null;
  new.storno_grund := null;
  return new;
end $$;
create trigger zahlungen_pruefen before insert or update on public.zahlungen
  for each row execute function intern.zahlung_pruefen();

-- Sollstellung: Storno erst, wenn ihre Zahlungen storniert sind (angekündigt in ADR 0013)
create or replace function intern.sollstellung_pruefen() returns trigger
  language plpgsql set search_path = '' as $$
declare
  m public.mitglieder;
  b public.beitraege;
  n public.nachlaesse;
  erwartet_einzug date;
  erwartet_betrag int;
begin
  if tg_op = 'UPDATE' then
    if (new.mitglied_id, new.beitragsjahr_beginn, new.faellig_am, new.einzug_am, new.betrag, new.angelegt_am, new.angelegt_von_mitglied)
       is distinct from (old.mitglied_id, old.beitragsjahr_beginn, old.faellig_am, old.einzug_am, old.betrag, old.angelegt_am, old.angelegt_von_mitglied)
       or old.storniert_am is not null or new.storniert_am is null then
      raise exception 'Sollstellungen werden nicht geändert, nur einmal storniert.' using errcode = '23514';
    end if;
    if current_user in ('authenticated', 'anon') then
      if not (intern.hat_amt('vorsitz', 'stv_vorsitz') or intern.ist_admin()) then
        raise exception 'Stornieren dürfen Vorsitz, stellv. Vorsitz oder Administrator.' using errcode = '42501';
      end if;
      -- nie für sich selbst; ein Administratorkonto ohne Mitglied storniert nicht (sonst griffe die Sperre nicht)
      if intern.eigenes_mitglied() is null or old.mitglied_id = intern.eigenes_mitglied() then
        raise exception 'Die eigene Sollstellung storniert ein anderes Vorstandsmitglied.' using errcode = '42501';
      end if;
    end if;
    -- erst die Zahlungen stornieren (ADR 0015); dieselbe Sperre wie beim Erfassen einer Zahlung
    perform pg_advisory_xact_lock(hashtext('zahlung:' || old.id::text));
    if exists (select 1 from public.zahlungen z where z.sollstellung_id = old.id and z.storniert_am is null) then
      raise exception 'Für diese Sollstellung gibt es Zahlungen – bitte erst die Zahlungen stornieren.' using errcode = '23514';
    end if;
    new.storniert_am := now();
    new.storniert_von_mitglied := intern.eigenes_mitglied();
    return new;
  end if;

  select * into m from public.mitglieder x where x.id = new.mitglied_id;
  if m.id is null or m.eingetreten_am is null then
    raise exception 'Kein Mitglied mit wirksamer Mitgliedschaft.' using errcode = '23514';
  end if;
  select * into b from public.beitraege x where x.mitglied_id = new.mitglied_id;
  select * into n from public.nachlaesse x where x.mitglied_id = new.mitglied_id and x.beitragsjahr_beginn = new.beitragsjahr_beginn;
  erwartet_einzug := intern.einzug_am(new.beitragsjahr_beginn, coalesce(b.einzugsmonat, extract(month from m.eingetreten_am)::int));
  erwartet_betrag := intern.sollbetrag(coalesce(b.betrag, 0), intern.mindestbeitrag_am(new.beitragsjahr_beginn), n.art, n.betrag);
  if intern.beitragsjahr_beginn(m.eingetreten_am, new.beitragsjahr_beginn) is distinct from new.beitragsjahr_beginn
     -- nur begonnene Beitragsjahre (sonst gingen spätere Beschlüsse zu Mindestbeitrag oder Nachlass ins Leere)
     or new.beitragsjahr_beginn > intern.heute()
     or new.faellig_am <> new.beitragsjahr_beginn
     or new.einzug_am <> erwartet_einzug
     -- Beitrag bis zum Ende der Mitgliedschaft (F25): bei Fälligkeit Mitglied
     or (m.ausgetreten_am is not null and new.faellig_am > m.ausgetreten_am)
     or new.betrag <> erwartet_betrag then
    raise exception 'Die Sollstellung passt nicht zu Beitrag, Beitragsjahr oder Mitgliedschaft.' using errcode = '23514';
  end if;
  new.angelegt_am := now();
  new.angelegt_von_mitglied := intern.eigenes_mitglied();
  new.storniert_am := null;
  new.storniert_von_mitglied := null;
  new.storno_grund := null;
  return new;
end $$;

revoke all on function intern.zahlung_pruefen(), intern.sollstellung_pruefen() from public, anon;

-- Rechte (ADR 0015): lesen Vorstand und Administrator; erfassen und stornieren Kassenwart, Vorsitz, Stellv.,
-- Administrator; löschen niemand über die API
alter table public.zahlungen enable row level security;
grant select, insert (sollstellung_id, eingang_am, betrag, art), update (storniert_am, storno_grund) on public.zahlungen to authenticated;
create policy zahlungen_lesen on public.zahlungen for select to authenticated
  using ((select intern.ist_vorstand()) or (select intern.ist_admin()));
create policy zahlungen_erfassen on public.zahlungen for insert to authenticated
  with check ((select intern.hat_amt('vorsitz', 'stv_vorsitz', 'kassenwart')) or (select intern.ist_admin()));
create policy zahlungen_stornieren on public.zahlungen for update to authenticated
  using ((select intern.hat_amt('vorsitz', 'stv_vorsitz', 'kassenwart')) or (select intern.ist_admin()))
  with check ((select intern.hat_amt('vorsitz', 'stv_vorsitz', 'kassenwart')) or (select intern.ist_admin()));

-- Änderungsprotokoll (ADR 0011); den Verlauf der Zahlungen liest der Vorstand wie den der Beiträge
create trigger protokoll after insert or update or delete on public.zahlungen
  for each row execute function intern.protokollieren('id', 'mitglied_id');
revoke truncate, trigger on public.zahlungen from authenticated, anon, service_role;

drop policy audit_log_lesen on public.audit_log;
create policy audit_log_lesen on public.audit_log for select to authenticated
  using (
    case
      when tabelle in ('verein', 'mitglieder', 'aemter', 'mindestbeitraege', 'beitraege', 'nachlaesse', 'sollstellungen', 'zahlungen')
        then (select intern.ist_vorstand()) or (select intern.ist_admin())
      when tabelle = 'profile' then (select intern.hat_amt('vorsitz', 'stv_vorsitz')) or (select intern.ist_admin())
      else (select intern.ist_admin())
    end
  );
