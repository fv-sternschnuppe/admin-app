-- K5a (ADR 0021): Zweckbindung – gebundene Mittel aus zweckbezogenen Spenden (an der Einnahme) und aus Beschlüssen des
-- Vorstands (Sitzung § 7 Abs. 5 oder Umlauf § 7 Abs. 7); Verbrauch durch Ausgaben (ganz oder teilweise, nur ideeller
-- Bereich oder Zweckbetrieb); Lösen mit Grund statt Löschen; Auflösen mit Grund (bei entfallener Spende Zustimmung des
-- Spenders und Folge). Schreiben nur der Kassenwart (F35), lesen Vorstand und Administrator. Rest, gebunden und frei
-- verfügbar rechnet die Sicht zweckbindungen_stand; die Frist der zeitnahen Mittelverwendung ist nur ein Hinweis und
-- vorerst ausgeblendet (F37, Einstellung in verein_intern).
-- Satzung: § 2 Abs. 4, § 3 Abs. 2, § 7 Abs. 5, § 7 Abs. 7

-- ---------------------------------------------------------------------------------------------------------------
-- Einstellung: Frist der zeitnahen Mittelverwendung anzeigen (§ 55 Abs. 1 Nr. 5 AO; F37)
-- ---------------------------------------------------------------------------------------------------------------

alter table public.verein_intern add column mittelverwendung_frist boolean not null default false;
comment on column public.verein_intern.mittelverwendung_frist is 'Frist der zeitnahen Mittelverwendung bei zweckgebundenen Spenden anzeigen (aus, solange der Verein unter der Freigrenze liegt; F37).';
grant update (mittelverwendung_frist) on public.verein_intern to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- Tabellen
-- ---------------------------------------------------------------------------------------------------------------

create table public.zweckbindungen (
  id uuid primary key default gen_random_uuid(),
  bezeichnung text not null check (length(btrim(bezeichnung)) between 1 and 80 and bezeichnung !~ '[[:cntrl:]]'),
  art text not null check (art in ('spende', 'beschluss')),
  betrag bigint not null check (betrag > 0),
  seit date not null,
  buchung_id uuid references public.buchungen (id) on delete restrict,
  verfahren text check (verfahren in ('sitzung', 'umlauf')),
  ja_stimmen int check (ja_stimmen >= 0),
  nein_stimmen int check (nein_stimmen >= 0),
  stichentscheid boolean,
  angelegt_am timestamptz not null default now(),
  angelegt_von_mitglied uuid not null,
  aufgeloest_am timestamptz,
  aufgeloest_von_mitglied uuid,
  aufloesung_grund text check (aufloesung_grund in ('erfuellt', 'entfallen', 'fehler')),
  aufloesung_text text check (aufloesung_text is null or (length(btrim(aufloesung_text)) between 1 and 200 and aufloesung_text !~ '[[:cntrl:]]')),
  zustimmung_am date,
  zustimmung_form text check (zustimmung_form in ('schriftlich', 'muendlich', 'email')),
  folge text check (folge in ('umgewidmet', 'zurueckgezahlt', 'frei')),
  -- je Art genau die passenden Felder
  check ((art = 'spende') = (buchung_id is not null)),
  check ((art = 'beschluss') = (verfahren is not null and ja_stimmen is not null and nein_stimmen is not null and stichentscheid is not null)),
  check (art = 'beschluss' or (verfahren is null and ja_stimmen is null and nein_stimmen is null and stichentscheid is null)),
  -- Auflösung: Zeitpunkt, Person und Grund zusammen; Zustimmung des Spenders nur bei entfallener Spende, dann vollständig
  check (num_nonnulls(aufgeloest_am, aufgeloest_von_mitglied, aufloesung_grund) in (0, 3)),
  check (aufloesung_text is null or aufloesung_grund is not null),
  check ((art = 'spende' and aufloesung_grund = 'entfallen') = (zustimmung_am is not null and zustimmung_form is not null and folge is not null)),
  check (num_nonnulls(zustimmung_am, zustimmung_form, folge) in (0, 3))
);
-- höchstens eine offene Bindung je Einnahme (nach Auflösen – z. B. Fehler oder Umwidmung – neu anlegen)
create unique index zweckbindungen_offen_je_einnahme on public.zweckbindungen (buchung_id) where aufgeloest_am is null;
create index zweckbindungen_buchung on public.zweckbindungen (buchung_id);
comment on table public.zweckbindungen is 'Gebundene Mittel aus zweckbezogener Spende oder Vorstandsbeschluss; unveränderlich bis auf die Auflösung (ADR 0021).';

create table public.zweckbindung_verwendungen (
  id uuid primary key default gen_random_uuid(),
  zweckbindung_id uuid not null references public.zweckbindungen (id) on delete restrict,
  buchung_id uuid not null references public.buchungen (id) on delete restrict,
  betrag bigint not null check (betrag > 0),
  zugeordnet_am timestamptz not null default now(),
  zugeordnet_von_mitglied uuid not null,
  geloest_am timestamptz,
  geloest_von_mitglied uuid,
  loesung_grund text check (loesung_grund is null or (length(btrim(loesung_grund)) between 1 and 200 and loesung_grund !~ '[[:cntrl:]]')),
  check (num_nonnulls(geloest_am, geloest_von_mitglied, loesung_grund) in (0, 3))
);
create index zweckbindung_verwendungen_bindung on public.zweckbindung_verwendungen (zweckbindung_id);
create index zweckbindung_verwendungen_buchung on public.zweckbindung_verwendungen (buchung_id);
comment on table public.zweckbindung_verwendungen is 'Ausgaben (ganz oder teilweise) aus einer Zweckbindung; Lösen mit Grund statt Löschen (ADR 0021).';

-- ---------------------------------------------------------------------------------------------------------------
-- Rechnen: verwendet (nicht gelöst, Ausgabe nicht storniert) und Rest je Bindung
-- ---------------------------------------------------------------------------------------------------------------

-- security invoker: in der Sicht mit den Rechten (RLS) der lesenden Person, in den Triggern mit denen der Funktion
create function intern.zweckbindung_verwendet(bindung uuid) returns bigint
  language sql stable security invoker set search_path = '' as $$
  select coalesce(sum(v.betrag), 0)::bigint from public.zweckbindung_verwendungen v
   where v.zweckbindung_id = bindung and v.geloest_am is null
     and not exists (select 1 from public.buchungen s where s.storno_von = v.buchung_id)
$$;
-- Aus einer Ausgabe schon zugeordnet (nicht gelöst)
create function intern.ausgabe_zugeordnet(buchung uuid) returns bigint
  language sql stable security invoker set search_path = '' as $$
  select coalesce(sum(v.betrag), 0)::bigint from public.zweckbindung_verwendungen v where v.buchung_id = buchung and v.geloest_am is null
$$;
revoke all on function intern.zweckbindung_verwendet(uuid), intern.ausgabe_zugeordnet(uuid) from public, anon;
grant execute on function intern.zweckbindung_verwendet(uuid), intern.ausgabe_zugeordnet(uuid) to authenticated;

create view public.zweckbindungen_stand with (security_invoker = true) as
  select z.id, intern.zweckbindung_verwendet(z.id) as verwendet,
         case when z.aufgeloest_am is null then z.betrag - intern.zweckbindung_verwendet(z.id) else 0 end::bigint as rest
    from public.zweckbindungen z;

-- ---------------------------------------------------------------------------------------------------------------
-- Trigger: Anlegen prüfen, unveränderlich bis auf Auflösung bzw. Lösen (auch im SQL Editor)
-- ---------------------------------------------------------------------------------------------------------------

create function intern.zweckbindung_pruefen() returns trigger
  language plpgsql security definer set search_path = '' as $$
declare
  b public.buchungen;
  k public.kategorien;
  frueher bigint;
begin
  new.angelegt_am := now();
  new.angelegt_von_mitglied := intern.eigenes_mitglied();
  if new.angelegt_von_mitglied is null then
    raise exception 'Anlegen nur mit eigenem Mitglied.' using errcode = '42501';
  end if;
  new.bezeichnung := btrim(new.bezeichnung);
  new.aufgeloest_am := null; new.aufgeloest_von_mitglied := null; new.aufloesung_grund := null; new.aufloesung_text := null;
  new.zustimmung_am := null; new.zustimmung_form := null; new.folge := null;
  if new.art = 'spende' then
    select * into b from public.buchungen x where x.id = new.buchung_id;
    select * into k from public.kategorien x where x.id = b.kategorie_id;
    if b.id is null or b.art <> 'einnahme' or k.bereich <> 'ideell' or k.schluessel = 'mitgliedsbeitraege'
       or exists (select 1 from public.buchungen s where s.storno_von = b.id) then
      raise exception 'Eine Spende ist eine nicht stornierte Einnahme im ideellen Bereich (keine Mitgliedsbeiträge).' using errcode = '23514';
    end if;
    -- was frühere (nicht falsch angelegte) Bindungen dieser Einnahme schon verbraucht haben, ist nicht mehr frei
    select coalesce(sum(intern.zweckbindung_verwendet(z.id)), 0) into frueher from public.zweckbindungen z
     where z.buchung_id = b.id and z.aufloesung_grund is distinct from 'fehler';
    if new.betrag > b.betrag - frueher then
      raise exception 'Gebunden werden kann höchstens der (noch nicht verwendete) Betrag der Spende.' using errcode = '23514';
    end if;
    new.seit := b.datum;
  else
    if new.seit > intern.heute() then
      raise exception 'Der Beschluss liegt in der Zukunft.' using errcode = '23514';
    end if;
    if new.verfahren = 'sitzung' and not intern.vorstand_beschlossen(new.ja_stimmen, new.nein_stimmen, new.stichentscheid) then
      raise exception 'Kein Beschluss: einfache Mehrheit der abgegebenen Stimmen (§ 7 Abs. 5).' using errcode = '23514';
    end if;
    -- Umlauf: alle Vorstandsmitglieder (am Tag des Beschlusses im Amt) haben zugestimmt – erfüllt beide Lesarten von
    -- § 7 Abs. 7 (Konzept Kap. 9 Nr. 16, F21)
    if new.verfahren = 'umlauf' and (new.nein_stimmen <> 0 or new.stichentscheid or new.ja_stimmen < 1 or new.ja_stimmen <> (
        select count(distinct a.mitglied_id) from public.aemter a where a.von <= new.seit and (a.bis is null or a.bis >= new.seit))) then
      raise exception 'Umlaufbeschluss nur mit Zustimmung aller Vorstandsmitglieder (§ 7 Abs. 7).' using errcode = '23514';
    end if;
  end if;
  return new;
end $$;
create trigger zweckbindungen_pruefen before insert on public.zweckbindungen
  for each row execute function intern.zweckbindung_pruefen();

create function intern.zweckbindung_unveraenderlich() returns trigger
  language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and current_setting('intern.zweckbindung', true) = 'an' and old.aufgeloest_am is null
     and new.aufgeloest_am is not null and new.aufgeloest_von_mitglied is not null
     and (new.id, new.bezeichnung, new.art, new.betrag, new.seit, new.buchung_id, new.verfahren, new.ja_stimmen, new.nein_stimmen,
          new.stichentscheid, new.angelegt_am, new.angelegt_von_mitglied)
         is not distinct from
         (old.id, old.bezeichnung, old.art, old.betrag, old.seit, old.buchung_id, old.verfahren, old.ja_stimmen, old.nein_stimmen,
          old.stichentscheid, old.angelegt_am, old.angelegt_von_mitglied) then
    return new;
  end if;
  raise exception 'Zweckbindungen werden nicht geändert oder gelöscht – nur aufgelöst.' using errcode = '42501';
end $$;
create trigger zweckbindungen_unveraenderlich before update or delete on public.zweckbindungen
  for each row execute function intern.zweckbindung_unveraenderlich();
create trigger zweckbindungen_nicht_leeren before truncate on public.zweckbindungen
  for each statement execute function intern.zweckbindung_unveraenderlich();

-- Verwendung: nur eine nicht stornierte Ausgabe (ideeller Bereich oder Zweckbetrieb, ab Beginn der Bindung) und nur bis
-- zum Rest der Bindung bzw. zum noch nicht zugeordneten Teil der Ausgabe; Sperre auf der Bindung gegen gleichzeitiges Zuordnen
create function intern.verwendung_pruefen() returns trigger
  language plpgsql security definer set search_path = '' as $$
declare
  z public.zweckbindungen;
  b public.buchungen;
  k public.kategorien;
begin
  new.zugeordnet_am := now();
  new.zugeordnet_von_mitglied := intern.eigenes_mitglied();
  if new.zugeordnet_von_mitglied is null then
    raise exception 'Zuordnen nur mit eigenem Mitglied.' using errcode = '42501';
  end if;
  new.geloest_am := null; new.geloest_von_mitglied := null; new.loesung_grund := null;
  select * into z from public.zweckbindungen x where x.id = new.zweckbindung_id for update;
  select * into b from public.buchungen x where x.id = new.buchung_id for update;
  select * into k from public.kategorien x where x.id = b.kategorie_id;
  if z.id is null or z.aufgeloest_am is not null then
    raise exception 'Nur offene Zweckbindungen.' using errcode = '23514';
  end if;
  if b.id is null or b.art <> 'ausgabe' or exists (select 1 from public.buchungen s where s.storno_von = b.id) then
    raise exception 'Zuordnen lässt sich nur eine nicht stornierte Ausgabe.' using errcode = '23514';
  end if;
  if k.bereich not in ('ideell', 'zweckbetrieb') then
    raise exception 'Gebundene Mittel nur für den ideellen Bereich oder den Zweckbetrieb (§ 3 Abs. 2).' using errcode = '23514';
  end if;
  if b.datum < z.seit then
    raise exception 'Die Ausgabe liegt vor dem Beginn der Zweckbindung.' using errcode = '23514';
  end if;
  if new.betrag > z.betrag - intern.zweckbindung_verwendet(z.id) then
    raise exception 'Höchstens der Rest der Zweckbindung.' using errcode = '23514';
  end if;
  if new.betrag > -b.betrag - intern.ausgabe_zugeordnet(b.id) then
    raise exception 'Höchstens der noch nicht zugeordnete Teil der Ausgabe.' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger verwendungen_pruefen before insert on public.zweckbindung_verwendungen
  for each row execute function intern.verwendung_pruefen();

create function intern.verwendung_unveraenderlich() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and current_setting('intern.zweckbindung', true) = 'an' and old.geloest_am is null
     and new.geloest_am is not null and new.geloest_von_mitglied is not null and new.loesung_grund is not null
     and (new.id, new.zweckbindung_id, new.buchung_id, new.betrag, new.zugeordnet_am, new.zugeordnet_von_mitglied)
         is not distinct from (old.id, old.zweckbindung_id, old.buchung_id, old.betrag, old.zugeordnet_am, old.zugeordnet_von_mitglied)
     and exists (select 1 from public.zweckbindungen z where z.id = old.zweckbindung_id and z.aufgeloest_am is null) then
    return new;
  end if;
  raise exception 'Zuordnungen werden nicht geändert oder gelöscht – nur mit Grund gelöst (solange die Zweckbindung offen ist).' using errcode = '42501';
end $$;
create trigger verwendungen_unveraenderlich before update or delete on public.zweckbindung_verwendungen
  for each row execute function intern.verwendung_unveraenderlich();
create trigger verwendungen_nicht_leeren before truncate on public.zweckbindung_verwendungen
  for each statement execute function intern.verwendung_unveraenderlich();

-- Storno einer Einnahme mit offener Zweckbindung erst nach dem Auflösen (sonst wären Mittel gebunden, die es nicht gibt)
create function intern.storno_zweckbindung_pruefen() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.zweckbindungen z where z.buchung_id = new.storno_von and z.aufgeloest_am is null) then
    raise exception 'Diese Spende ist zweckgebunden – erst die Zweckbindung auflösen.' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger buchungen_zweckbindung before insert on public.buchungen
  for each row when (new.storno_von is not null) execute function intern.storno_zweckbindung_pruefen();

-- ---------------------------------------------------------------------------------------------------------------
-- Funktionen (nur Kassenwart, F35)
-- ---------------------------------------------------------------------------------------------------------------

-- Anlegen: art 'spende' mit Einnahme, art 'beschluss' mit Tag, Verfahren und Stimmen
-- Satzung: § 2 Abs. 4, § 7 Abs. 5, § 7 Abs. 7
create function intern.zweckbindung_anlegen(art text, bezeichnung text, betrag bigint, buchung uuid, seit date, verfahren text,
  ja_stimmen int, nein_stimmen int, stichentscheid boolean) returns uuid
  language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  neu uuid;
begin
  if not intern.hat_amt('kassenwart') then
    raise exception 'Zweckbindungen legt der Kassenwart an.' using errcode = '42501';
  end if;
  insert into public.zweckbindungen (bezeichnung, art, betrag, seit, buchung_id, verfahren, ja_stimmen, nein_stimmen, stichentscheid, angelegt_von_mitglied)
  values (bezeichnung, art, betrag, coalesce(seit, intern.heute()), case when art = 'spende' then buchung end,
          case when art = 'beschluss' then verfahren end, case when art = 'beschluss' then ja_stimmen end,
          case when art = 'beschluss' then nein_stimmen end, case when art = 'beschluss' then coalesce(stichentscheid, false) end,
          intern.eigenes_mitglied())
  returning id into neu;
  return neu;
end $$;
create function public.zweckbindung_anlegen(art text, bezeichnung text, betrag bigint, buchung uuid default null, seit date default null,
  verfahren text default null, ja_stimmen int default null, nein_stimmen int default null, stichentscheid boolean default null) returns uuid
  language sql security invoker set search_path = '' as $$
  select intern.zweckbindung_anlegen(art, bezeichnung, betrag, buchung, seit, verfahren, ja_stimmen, nein_stimmen, stichentscheid) $$;

-- Ausgabe zuordnen (ganz oder teilweise)
create function intern.zweckbindung_zuordnen(zweckbindung uuid, buchung uuid, betrag bigint) returns uuid
  language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  neu uuid;
begin
  if not intern.hat_amt('kassenwart') then
    raise exception 'Zuordnen darf nur der Kassenwart.' using errcode = '42501';
  end if;
  insert into public.zweckbindung_verwendungen (zweckbindung_id, buchung_id, betrag, zugeordnet_von_mitglied)
  values (zweckbindung, buchung, betrag, intern.eigenes_mitglied())
  returning id into neu;
  return neu;
end $$;
create function public.zweckbindung_zuordnen(zweckbindung uuid, buchung uuid, betrag bigint) returns uuid
  language sql security invoker set search_path = '' as $$ select intern.zweckbindung_zuordnen(zweckbindung, buchung, betrag) $$;

-- Zuordnung lösen (mit Grund), solange die Bindung offen ist
create function intern.zweckbindung_loesen(verwendung uuid, grund text) returns void
  language plpgsql security definer set search_path = '' as $$
begin
  if not intern.hat_amt('kassenwart') or intern.eigenes_mitglied() is null then
    raise exception 'Lösen darf nur der Kassenwart.' using errcode = '42501';
  end if;
  perform set_config('intern.zweckbindung', 'an', true);
  update public.zweckbindung_verwendungen v set geloest_am = now(), geloest_von_mitglied = intern.eigenes_mitglied(), loesung_grund = btrim(grund)
   where v.id = verwendung and v.geloest_am is null;
  if not found then
    raise exception 'Diese Zuordnung ist schon gelöst.' using errcode = '23514';
  end if;
  perform set_config('intern.zweckbindung', '', true);
end $$;
create function public.zweckbindung_loesen(verwendung uuid, grund text) returns void
  language sql security invoker set search_path = '' as $$ select intern.zweckbindung_loesen(verwendung, grund) $$;

-- Auflösen mit Grund; Erläuterung Pflicht bei „entfallen“ und bei Rest; bei entfallener Spende Zustimmung und Folge
-- Satzung: § 2 Abs. 4
create function intern.zweckbindung_aufloesen(zweckbindung uuid, grund text, text text, zustimmung_am date, zustimmung_form text, folge text)
  returns void
  language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  z public.zweckbindungen;
  rest bigint;
begin
  if not intern.hat_amt('kassenwart') or intern.eigenes_mitglied() is null then
    raise exception 'Auflösen darf nur der Kassenwart.' using errcode = '42501';
  end if;
  select * into z from public.zweckbindungen x where x.id = zweckbindung for update;
  if z.id is null or z.aufgeloest_am is not null then
    raise exception 'Nur offene Zweckbindungen.' using errcode = '23514';
  end if;
  rest := z.betrag - intern.zweckbindung_verwendet(z.id);
  if (grund = 'entfallen' or rest > 0) and nullif(btrim(text), '') is null then
    raise exception 'Bitte erläutern (Zweck entfallen oder Rest vorhanden).' using errcode = '23514';
  end if;
  if zustimmung_am > intern.heute() then
    raise exception 'Die Zustimmung liegt in der Zukunft.' using errcode = '23514';
  end if;
  perform set_config('intern.zweckbindung', 'an', true);
  update public.zweckbindungen x set aufgeloest_am = now(), aufgeloest_von_mitglied = intern.eigenes_mitglied(), aufloesung_grund = grund,
         aufloesung_text = nullif(btrim(text), ''),
         zustimmung_am = case when z.art = 'spende' and grund = 'entfallen' then zustimmung_am end,
         zustimmung_form = case when z.art = 'spende' and grund = 'entfallen' then zustimmung_form end,
         folge = case when z.art = 'spende' and grund = 'entfallen' then folge end
   where x.id = zweckbindung;
  perform set_config('intern.zweckbindung', '', true);
end $$;
create function public.zweckbindung_aufloesen(zweckbindung uuid, grund text, text text default null, zustimmung_am date default null,
  zustimmung_form text default null, folge text default null) returns void
  language sql security invoker set search_path = '' as $$
  select intern.zweckbindung_aufloesen(zweckbindung, grund, text, zustimmung_am, zustimmung_form, folge) $$;

revoke all on function intern.zweckbindung_anlegen(text, text, bigint, uuid, date, text, int, int, boolean),
  intern.zweckbindung_zuordnen(uuid, uuid, bigint), intern.zweckbindung_loesen(uuid, text),
  intern.zweckbindung_aufloesen(uuid, text, text, date, text, text), intern.zweckbindung_pruefen(), intern.zweckbindung_unveraenderlich(),
  intern.verwendung_pruefen(), intern.verwendung_unveraenderlich(), intern.storno_zweckbindung_pruefen() from public, anon;
grant execute on function intern.zweckbindung_anlegen(text, text, bigint, uuid, date, text, int, int, boolean),
  intern.zweckbindung_zuordnen(uuid, uuid, bigint), intern.zweckbindung_loesen(uuid, text),
  intern.zweckbindung_aufloesen(uuid, text, text, date, text, text) to authenticated;
revoke all on function intern.zweckbindung_pruefen(), intern.zweckbindung_unveraenderlich(), intern.verwendung_pruefen(),
  intern.verwendung_unveraenderlich(), intern.storno_zweckbindung_pruefen() from authenticated;
revoke all on function public.zweckbindung_anlegen(text, text, bigint, uuid, date, text, int, int, boolean),
  public.zweckbindung_zuordnen(uuid, uuid, bigint), public.zweckbindung_loesen(uuid, text),
  public.zweckbindung_aufloesen(uuid, text, text, date, text, text) from public, anon;
grant execute on function public.zweckbindung_anlegen(text, text, bigint, uuid, date, text, int, int, boolean),
  public.zweckbindung_zuordnen(uuid, uuid, bigint), public.zweckbindung_loesen(uuid, text),
  public.zweckbindung_aufloesen(uuid, text, text, date, text, text) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- Rechte
-- ---------------------------------------------------------------------------------------------------------------

alter table public.zweckbindungen enable row level security;
alter table public.zweckbindung_verwendungen enable row level security;
revoke all on public.zweckbindungen, public.zweckbindung_verwendungen, public.zweckbindungen_stand from anon, authenticated;
revoke insert, update, delete, truncate, trigger on public.zweckbindungen, public.zweckbindung_verwendungen from service_role;
grant select on public.zweckbindungen, public.zweckbindung_verwendungen, public.zweckbindungen_stand to authenticated;
create policy zweckbindungen_lesen on public.zweckbindungen for select to authenticated
  using ((select intern.ist_vorstand()) or (select intern.ist_admin()));
create policy verwendungen_lesen on public.zweckbindung_verwendungen for select to authenticated
  using ((select intern.ist_vorstand()) or (select intern.ist_admin()));
create trigger protokoll after insert or update or delete on public.zweckbindungen
  for each row execute function intern.protokollieren('id');
create trigger protokoll after insert or update or delete on public.zweckbindung_verwendungen
  for each row execute function intern.protokollieren('id');

drop policy audit_log_lesen on public.audit_log;
create policy audit_log_lesen on public.audit_log for select to authenticated
  using (
    case
      when tabelle in ('verein', 'mitglieder', 'aemter', 'mindestbeitraege', 'beitraege', 'nachlaesse', 'sollstellungen', 'zahlungen',
                       'mahnungen', 'verein_intern', 'mandate', 'vorabinformationen', 'konten', 'kategorien', 'buchungen', 'belege', 'auslagen',
                       'zweckbindungen', 'zweckbindung_verwendungen')
        then (select intern.ist_vorstand()) or (select intern.ist_admin())
      when tabelle in ('mandat_konten', 'lastschrift_laeufe', 'lastschriften', 'auslage_konten') then (select intern.hat_amt('kassenwart'))
      when tabelle = 'profile' then (select intern.hat_amt('vorsitz', 'stv_vorsitz')) or (select intern.ist_admin())
      else (select intern.ist_admin())
    end
  );
