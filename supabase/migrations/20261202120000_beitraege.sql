-- B2a (ADR 0013, Mockup B2): Beiträge – Mindestbeitrag nach Beschluss der Mitgliederversammlung, Beitrag und
-- Einzugsmonat je Mitglied, Ermäßigung bzw. Erlass je Beitragsjahr, Sollstellungen aus dem Beitragslauf.
-- Die Regeln stehen wie in js/regeln/beitrag.js (B1, F23–F26) als Funktionen im Schema intern; gleiche Testfälle
-- in tests/unit/beitrag.test.js und supabase/tests/beitraege.test.sql.
-- Satzung: § 4 Abs. 3, 5, 8, 9; § 5

-- ---------------------------------------------------------------------------------------------------------------
-- Regeln (wie js/regeln/beitrag.js)
-- ---------------------------------------------------------------------------------------------------------------

-- Beginn des Beitragsjahres an einem Tag: zwölf Monate ab dem Beitrittsmonat (Konzept Kap. 9 Nr. 6); vor dem
-- Beitrittsmonat null. Wie beitragsjahr().beginn.
-- Satzung: § 5 Abs. 1, 3
create function intern.beitragsjahr_beginn(wirksam_ab date, tag date) returns date
  language sql immutable set search_path = '' as $$
  select case when tag < make_date(extract(year from wirksam_ab)::int, extract(month from wirksam_ab)::int, 1) then null
    else (make_date(extract(year from wirksam_ab)::int, extract(month from wirksam_ab)::int, 1)
          + make_interval(months => 12 * ((
              (extract(year from tag)::int * 12 + extract(month from tag)::int)
              - (extract(year from wirksam_ab)::int * 12 + extract(month from wirksam_ab)::int)) / 12)))::date
  end
$$;

-- Einzug am Ersten des Einzugsmonats innerhalb des Beitragsjahres (Stundung bei verschobenem Monat, F23); wie einzugAm().
-- Satzung: § 5 Abs. 3
create function intern.einzug_am(beginn date, einzugsmonat int) returns date
  language sql immutable set search_path = '' as $$
  select case when einzugsmonat between 1 and 12 then
    (beginn + make_interval(months => ((einzugsmonat - extract(month from beginn)::int) % 12 + 12) % 12))::date end
$$;

-- Sollbetrag: Erlass 0, Ermäßigung höchstens der Sollbetrag, sonst gewählter Beitrag, mindestens der Mindestbeitrag
-- (F24); wie sollbetrag().
-- Satzung: § 4 Abs. 9, § 5 Abs. 1
create function intern.sollbetrag(beitrag int, mindestbeitrag int, nachlass_art text, nachlass_betrag int) returns integer
  language sql immutable set search_path = '' as $$
  select case nachlass_art
    when 'erlass' then 0
    when 'ermaessigung' then least(nachlass_betrag, greatest(beitrag, mindestbeitrag))
    else greatest(beitrag, mindestbeitrag)
  end
$$;

-- Beschluss des Vorstands: einfache Mehrheit der gültigen Stimmen, Enthaltungen zählen nicht; bei Stimmengleichheit
-- entscheidet die Stimme des Vorsitzenden bzw. der Stellvertretung (stichentscheid = deren Stimme war Ja). Wie
-- vorstandBeschlossen() in js/regeln/vorstand.js.
-- Satzung: § 7 Abs. 5
create function intern.vorstand_beschlossen(ja int, nein int, stichentscheid boolean) returns boolean
  language sql immutable set search_path = '' as $$
  select coalesce(ja >= 0 and nein >= 0 and ja + nein > 0 and (ja > nein or (ja = nein and stichentscheid)), false)
$$;

-- ---------------------------------------------------------------------------------------------------------------
-- Tabellen
-- ---------------------------------------------------------------------------------------------------------------

create table public.mindestbeitraege (
  id uuid primary key default gen_random_uuid(),
  betrag integer not null check (betrag > 0),
  gueltig_ab date not null unique,
  beschluss_am date not null,
  ja_stimmen integer not null check (ja_stimmen >= 0),
  anwesende integer not null check (anwesende > 0),
  check (ja_stimmen <= anwesende),
  -- Zweidrittelmehrheit der anwesenden Personen (§ 5 Abs. 2)
  check (ja_stimmen * 3 >= anwesende * 2),
  check (gueltig_ab >= beschluss_am)
);
comment on table public.mindestbeitraege is 'Mindestbeitrag je Beitragsjahr nach Beschluss der Mitgliederversammlung (§ 5 Abs. 1–2); ohne Zeile 12,00 € laut Satzung.';
comment on column public.mindestbeitraege.anwesende is 'Anwesende Personen der MV ohne Gäste (F27); auch unter 12,00 € zulässig (F27).';

-- Mindestbeitrag, der an einem Tag gilt: jüngster Beschluss der MV bis dahin, sonst 12,00 € laut Satzung (in Cent);
-- wie mindestbeitragAm(). Läuft mit den Rechten der aufrufenden Person (Vorstand liest mindestbeitraege).
-- Satzung: § 5 Abs. 1–2
create function intern.mindestbeitrag_am(tag date) returns integer
  language sql stable set search_path = '' as $$
  select coalesce((select m.betrag from public.mindestbeitraege m where m.gueltig_ab <= tag
                    order by m.gueltig_ab desc limit 1), 1200)
$$;


create table public.beitraege (
  mitglied_id uuid primary key references public.mitglieder (id) on delete cascade,
  betrag integer not null check (betrag > 0),
  einzugsmonat smallint not null check (einzugsmonat between 1 and 12),
  erklaert_am date
);
comment on table public.beitraege is 'Gewählter Beitrag (Cent, § 5 Abs. 1) und Einzugsmonat (Konzept 2.2) je Mitglied; ohne Zeile Mindestbeitrag und Beitrittsmonat.';

create table public.nachlaesse (
  id uuid primary key default gen_random_uuid(),
  mitglied_id uuid not null references public.mitglieder (id) on delete cascade,
  beitragsjahr_beginn date not null,
  art text not null check (art in ('ermaessigung', 'erlass')),
  betrag integer not null,
  antrag_am date not null,
  beschluss_am date not null,
  ja_stimmen integer not null check (ja_stimmen >= 0),
  nein_stimmen integer not null check (nein_stimmen >= 0),
  -- bei Stimmengleichheit: Stimme des Vorsitzes bzw. der Stellvertretung war Ja (§ 7 Abs. 5 Satz 2)
  stichentscheid boolean not null default false,
  taetigkeit text not null check (length(btrim(taetigkeit)) between 1 and 100),
  unique (mitglied_id, beitragsjahr_beginn),
  check ((art = 'erlass' and betrag = 0) or (art = 'ermaessigung' and betrag > 0)),
  check (beschluss_am >= antrag_am),
  -- höchstens vier Vorstandsmitglieder stimmen (§ 7 Abs. 1)
  check (ja_stimmen + nein_stimmen <= 4),
  -- Beschluss des Vorstands: einfache Mehrheit der gültigen Stimmen, Stichentscheid (§ 7 Abs. 5)
  check (intern.vorstand_beschlossen(ja_stimmen, nein_stimmen, stichentscheid))
);
comment on table public.nachlaesse is 'Ermäßigung oder Erlass je Beitragsjahr auf Antrag, Beschluss des Vorstands, gemeinnützige Arbeit (§ 4 Abs. 9).';
comment on column public.nachlaesse.taetigkeit is 'Nur die Tätigkeit für den Verein (z. B. „Mitarbeit Sommerfest“) – keine Angaben zu Einkommen, Gesundheit oder sozialen Umständen.';

create table public.sollstellungen (
  id uuid primary key default gen_random_uuid(),
  mitglied_id uuid not null references public.mitglieder (id) on delete restrict,
  beitragsjahr_beginn date not null,
  faellig_am date not null,
  einzug_am date not null,
  betrag integer not null check (betrag >= 0),
  angelegt_am timestamptz not null default now(),
  -- Mitglied der handelnden Person (nicht das Konto: die Zuordnung Konto ↔ Mitglied sehen nur Vorsitz, Stellv., Admin)
  angelegt_von_mitglied uuid,
  storniert_am timestamptz,
  storniert_von_mitglied uuid,
  storno_grund text check (length(btrim(storno_grund)) between 1 and 200),
  check ((storniert_am is null) = (storno_grund is null))
);
-- je Mitglied und Beitragsjahr höchstens eine gültige Sollstellung (nach Storno neu möglich)
create unique index sollstellungen_einmal on public.sollstellungen (mitglied_id, beitragsjahr_beginn) where storniert_am is null;
create index sollstellungen_einzug on public.sollstellungen (einzug_am);
comment on table public.sollstellungen is 'Sollbetrag je Mitglied und Beitragsjahr aus dem Beitragslauf (§ 5 Abs. 3); nicht änderbar, Storno mit Grund.';

-- ---------------------------------------------------------------------------------------------------------------
-- Prüfungen (Trigger)
-- ---------------------------------------------------------------------------------------------------------------

-- Beitrag mindestens der heute geltende Mindestbeitrag – nur wenn der Betrag neu gesetzt wird (ein später zu niedrig
-- gewordener Beitrag bleibt; die Sollstellung setzt dann den Mindestbeitrag an, F24). Den eigenen Beitrag und
-- Einzugsmonat (verschobener Einzug = Stundung, F23) trägt ein anderes Vorstandsmitglied ein.
-- Hinweis: mindestbeitrag_am liest mit den Rechten der aufrufenden Person – wer Beiträge anlegen darf, muss
-- mindestbeitraege lesen dürfen (Test in beitraege.test.sql).
-- Satzung: § 5 Abs. 1
create function intern.beitrag_pruefen() returns trigger
  language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon') and new.mitglied_id = intern.eigenes_mitglied() then
    raise exception 'Den eigenen Beitrag trägt ein anderes Vorstandsmitglied ein.' using errcode = '42501';
  end if;
  if (tg_op = 'INSERT' or new.betrag is distinct from old.betrag) and new.betrag < intern.mindestbeitrag_am(intern.heute()) then
    raise exception 'Der Beitrag liegt unter dem Mindestbeitrag (§ 5 Abs. 1).' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger beitraege_pruefen before insert or update on public.beitraege
  for each row execute function intern.beitrag_pruefen();

-- Mindestbeitrag: nicht nachträglich für schon festgestellte Beitragsjahre eintragen, ändern oder löschen
-- Satzung: § 5 Abs. 1–2
create function intern.mindestbeitrag_pruefen() returns trigger
  language plpgsql set search_path = '' as $$
begin
  if exists (select 1 from public.sollstellungen s where s.storniert_am is null
               and s.beitragsjahr_beginn >= least(case when tg_op <> 'INSERT' then old.gueltig_ab end,
                                                  case when tg_op <> 'DELETE' then new.gueltig_ab end)) then
    raise exception 'Dieser Mindestbeitrag ist schon in Sollstellungen eingegangen.' using errcode = '23514';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
create trigger mindestbeitraege_pruefen before insert or update or delete on public.mindestbeitraege
  for each row execute function intern.mindestbeitrag_pruefen();

-- Nachlass: Beitragsjahr passt zum Beitritt, nie für das eigene Mitglied, nach der Sollstellung gesperrt
-- Satzung: § 4 Abs. 9
create function intern.nachlass_pruefen() returns trigger
  language plpgsql set search_path = '' as $$
declare
  wirksam date;
  zeile public.nachlaesse := case when tg_op = 'DELETE' then old else new end;
begin
  -- nie für sich selbst; ein Administratorkonto ohne Mitglied trägt keine Nachlässe ein (sonst griffe die Sperre nicht)
  if current_user in ('authenticated', 'anon')
     and (intern.eigenes_mitglied() is null or zeile.mitglied_id = intern.eigenes_mitglied()
          or (tg_op = 'UPDATE' and old.mitglied_id = intern.eigenes_mitglied())) then
    raise exception 'Eine Ermäßigung für das eigene Mitglied trägt ein anderes Vorstandsmitglied ein.' using errcode = '42501';
  end if;
  -- nach der Sollstellung gesperrt (neu, geändert, gelöscht) – sonst Storno und neue Sollstellung
  if exists (select 1 from public.sollstellungen s where s.storniert_am is null
       and ((tg_op <> 'INSERT' and s.mitglied_id = old.mitglied_id and s.beitragsjahr_beginn = old.beitragsjahr_beginn)
         or (tg_op <> 'DELETE' and s.mitglied_id = new.mitglied_id and s.beitragsjahr_beginn = new.beitragsjahr_beginn))) then
    raise exception 'Für dieses Beitragsjahr ist der Beitrag schon festgestellt (Sollstellung).' using errcode = '23514';
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  select m.eingetreten_am into wirksam from public.mitglieder m where m.id = new.mitglied_id;
  if wirksam is null or intern.beitragsjahr_beginn(wirksam, new.beitragsjahr_beginn) is distinct from new.beitragsjahr_beginn then
    raise exception 'Das Beitragsjahr passt nicht zum Beitritt.' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger nachlaesse_pruefen before insert or update or delete on public.nachlaesse
  for each row execute function intern.nachlass_pruefen();

-- Sollstellung: nur bei bestehender Mitgliedschaft, Beitragsjahr, Fälligkeit, Einzug und Betrag genau wie die Regeln
-- (F23–F26). Storno nur durch Vorsitz, stellv. Vorsitz, Administrator, nie für das eigene Mitglied; sonst nichts ändern.
-- Satzung: § 4 Abs. 3, 9; § 5
create function intern.sollstellung_pruefen() returns trigger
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
create trigger sollstellungen_pruefen before insert or update on public.sollstellungen
  for each row execute function intern.sollstellung_pruefen();

revoke all on function intern.vorstand_beschlossen(int, int, boolean), intern.beitragsjahr_beginn(date, date), intern.einzug_am(date, int), intern.mindestbeitrag_am(date),
  intern.sollbetrag(int, int, text, int), intern.beitrag_pruefen(), intern.mindestbeitrag_pruefen(), intern.nachlass_pruefen(),
  intern.sollstellung_pruefen() from public, anon;
grant execute on function intern.vorstand_beschlossen(int, int, boolean), intern.beitragsjahr_beginn(date, date), intern.einzug_am(date, int), intern.mindestbeitrag_am(date),
  intern.sollbetrag(int, int, text, int) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- Rechte und Policies (ADR 0013, Konzept Kap. 4)
-- ---------------------------------------------------------------------------------------------------------------

alter table public.mindestbeitraege enable row level security;
alter table public.beitraege enable row level security;
alter table public.nachlaesse enable row level security;
alter table public.sollstellungen enable row level security;

grant select, insert, delete on public.mindestbeitraege to authenticated;
grant select, insert, update (betrag, einzugsmonat, erklaert_am) on public.beitraege to authenticated;
grant select, insert, delete on public.nachlaesse to authenticated;
grant update (art, betrag, antrag_am, beschluss_am, ja_stimmen, nein_stimmen, stichentscheid, taetigkeit) on public.nachlaesse to authenticated;
grant select, insert (mitglied_id, beitragsjahr_beginn, faellig_am, einzug_am, betrag) on public.sollstellungen to authenticated;
grant update (storniert_am, storno_grund) on public.sollstellungen to authenticated;

create policy mindestbeitraege_lesen on public.mindestbeitraege for select to authenticated
  using ((select intern.ist_vorstand()) or (select intern.ist_admin()));
create policy mindestbeitraege_anlegen on public.mindestbeitraege for insert to authenticated
  with check ((select intern.hat_amt('vorsitz', 'stv_vorsitz')) or (select intern.ist_admin()));
create policy mindestbeitraege_loeschen on public.mindestbeitraege for delete to authenticated
  using ((select intern.ist_admin()));

create policy beitraege_lesen on public.beitraege for select to authenticated
  using ((select intern.ist_vorstand()) or (select intern.ist_admin()));
create policy beitraege_anlegen on public.beitraege for insert to authenticated
  with check ((select intern.hat_amt('vorsitz', 'stv_vorsitz', 'kassenwart')) or (select intern.ist_admin()));
create policy beitraege_aendern on public.beitraege for update to authenticated
  using ((select intern.hat_amt('vorsitz', 'stv_vorsitz', 'kassenwart')) or (select intern.ist_admin()))
  with check ((select intern.hat_amt('vorsitz', 'stv_vorsitz', 'kassenwart')) or (select intern.ist_admin()));

create policy nachlaesse_lesen on public.nachlaesse for select to authenticated
  using ((select intern.ist_vorstand()) or (select intern.ist_admin()));
create policy nachlaesse_anlegen on public.nachlaesse for insert to authenticated
  with check ((select intern.hat_amt('vorsitz', 'stv_vorsitz', 'kassenwart')) or (select intern.ist_admin()));
create policy nachlaesse_aendern on public.nachlaesse for update to authenticated
  using ((select intern.hat_amt('vorsitz', 'stv_vorsitz', 'kassenwart')) or (select intern.ist_admin()))
  with check ((select intern.hat_amt('vorsitz', 'stv_vorsitz', 'kassenwart')) or (select intern.ist_admin()));
create policy nachlaesse_loeschen on public.nachlaesse for delete to authenticated
  using ((select intern.hat_amt('vorsitz', 'stv_vorsitz', 'kassenwart')) or (select intern.ist_admin()));

create policy sollstellungen_lesen on public.sollstellungen for select to authenticated
  using ((select intern.ist_vorstand()) or (select intern.ist_admin()));
create policy sollstellungen_anlegen on public.sollstellungen for insert to authenticated
  with check ((select intern.hat_amt('vorsitz', 'stv_vorsitz', 'kassenwart')) or (select intern.ist_admin()));
-- Storno (nur Storno-Spalten änderbar; wer stornieren darf, prüft der Trigger)
create policy sollstellungen_stornieren on public.sollstellungen for update to authenticated
  using ((select intern.hat_amt('vorsitz', 'stv_vorsitz')) or (select intern.ist_admin()))
  with check ((select intern.hat_amt('vorsitz', 'stv_vorsitz')) or (select intern.ist_admin()));

-- Änderungsprotokoll (ADR 0011); den Verlauf der Beitragstabellen liest der Vorstand wie den der Mitglieder
create trigger protokoll after insert or update or delete on public.mindestbeitraege
  for each row execute function intern.protokollieren('id');
create trigger protokoll after insert or update or delete on public.beitraege
  for each row execute function intern.protokollieren('mitglied_id', 'mitglied_id');
create trigger protokoll after insert or update or delete on public.nachlaesse
  for each row execute function intern.protokollieren('id', 'mitglied_id');
create trigger protokoll after insert or update or delete on public.sollstellungen
  for each row execute function intern.protokollieren('id', 'mitglied_id');
revoke truncate, trigger on public.mindestbeitraege, public.beitraege, public.nachlaesse, public.sollstellungen
  from authenticated, anon, service_role;

drop policy audit_log_lesen on public.audit_log;
create policy audit_log_lesen on public.audit_log for select to authenticated
  using (
    case
      when tabelle in ('verein', 'mitglieder', 'aemter', 'mindestbeitraege', 'beitraege', 'nachlaesse', 'sollstellungen')
        then (select intern.ist_vorstand()) or (select intern.ist_admin())
      when tabelle = 'profile' then (select intern.hat_amt('vorsitz', 'stv_vorsitz')) or (select intern.ist_admin())
      else (select intern.ist_admin())
    end
  );
