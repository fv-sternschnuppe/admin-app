-- S2a (ADR 0025): Zuwendungsbestätigungen nach amtlichem Muster – Angaben zur Steuerbegünstigung als Verlauf von
-- Bescheiden; Bestätigungen (Einzel, Sammel, Sach) mit lückenloser Nummer je Ausstellungsjahr und einem Doppel, das die
-- Datenbank zusammenstellt und das sich danach nicht mehr ändert; Posten aus Spenden bzw. Mitgliedsbeiträgen (F50), jede
-- Zuwendung auf höchstens einer gültigen Bestätigung; Storno mit Grund. Schreiben nur der Kassenwart (F49), lesen Vorstand
-- und Administrator. Eine Spende bzw. Zahlung auf einer gültigen Bestätigung lässt sich erst nach deren Storno stornieren.
-- Zuwendungen dienen dem Satzungszweck (§ 2 Abs. 1); Form, Nummer, Gültigkeit des Bescheids folgen aus dem Steuerrecht
-- (§ 10b EStG, § 50 EStDV, § 63 Abs. 5 AO), nicht aus der Satzung.
-- Satzung: § 2 Abs. 1, § 2 Abs. 2 a, § 4 Abs. 8, § 7 Abs. 1

-- ---------------------------------------------------------------------------------------------------------------
-- Tabellen
-- ---------------------------------------------------------------------------------------------------------------

create table public.steuerbescheide (
  id uuid primary key default gen_random_uuid(),
  art text not null check (art in ('freistellung', 'feststellung')),
  finanzamt text not null check (length(btrim(finanzamt)) between 1 and 100 and finanzamt !~ '[[:cntrl:]]'),
  steuernummer text not null check (length(btrim(steuernummer)) between 1 and 30 and steuernummer !~ '[[:cntrl:]]'),
  datum date not null,
  veranlagungszeitraum text check (veranlagungszeitraum is null
                                   or (length(btrim(veranlagungszeitraum)) between 1 and 30 and veranlagungszeitraum !~ '[[:cntrl:]]')),
  zweck text not null check (length(btrim(zweck)) between 1 and 200 and zweck !~ '[[:cntrl:]]'),
  ort text not null check (length(btrim(ort)) between 1 and 60 and ort !~ '[[:cntrl:]]'),
  erfasst_am timestamptz not null default now(),
  erfasst_von_mitglied uuid,
  -- letzter Veranlagungszeitraum nur beim Freistellungsbescheid
  check ((art = 'freistellung') = (veranlagungszeitraum is not null))
);
comment on table public.steuerbescheide is 'Angaben zur Steuerbegünstigung (Freistellungsbescheid bzw. Feststellung nach § 60a AO) als Verlauf; es gilt der jüngste (ADR 0025).';

-- Fortlaufende Nummern je Ausstellungsjahr (JJJJ-NNN), lückenlos, nie wiederverwendet
create table intern.bestaetigung_nummern (
  jahr smallint primary key,
  letzte integer not null
);
alter table intern.bestaetigung_nummern enable row level security;
revoke all on intern.bestaetigung_nummern from public, anon, authenticated;

create table public.zuwendungsbestaetigungen (
  id uuid primary key default gen_random_uuid(),
  nummer text not null unique check (nummer ~ '^[0-9]{4}-[0-9]{3,}$'),
  art text not null check (art in ('einzel', 'sammel', 'sach')),
  spender_id uuid not null references public.spender (id) on delete restrict,
  bescheid_id uuid not null references public.steuerbescheide (id) on delete restrict,
  jahr smallint not null,
  betrag bigint not null check (betrag > 0),
  ausgestellt_am date not null,
  unterzeichner_amt text not null check (unterzeichner_amt in ('kassenwart', 'vorsitz')),
  -- Mitglied mit dem Amt am Ausstellungstag; Name und Amt stehen im Doppel (bleibt bis zum Ende der Frist, F52)
  unterzeichner_mitglied uuid,
  doppel jsonb not null check (jsonb_typeof(doppel) = 'object'),
  muster text not null check (muster ~ '^[a-z0-9-]{1,40}$'),
  ausgestellt_von_mitglied uuid,
  storniert_am timestamptz,
  storniert_von_mitglied uuid,
  storno_grund text check (storno_grund is null or (length(btrim(storno_grund)) between 1 and 200 and storno_grund !~ '[[:cntrl:]]')),
  check (num_nonnulls(storniert_am, storniert_von_mitglied, storno_grund) in (0, 3))
);
create index zuwendungsbestaetigungen_spender on public.zuwendungsbestaetigungen (spender_id);
create index zuwendungsbestaetigungen_bescheid on public.zuwendungsbestaetigungen (bescheid_id);
create index zuwendungsbestaetigungen_jahr on public.zuwendungsbestaetigungen (jahr);
comment on table public.zuwendungsbestaetigungen is 'Zuwendungsbestätigungen mit Nummer und Doppel (alle Angaben wie gedruckt); unveränderlich bis auf das Storno (ADR 0025).';

create table public.zuwendungsbestaetigung_posten (
  id uuid primary key default gen_random_uuid(),
  bestaetigung_id uuid not null references public.zuwendungsbestaetigungen (id) on delete cascade,
  spende_id uuid references public.spenden (id) on delete restrict,
  zahlung_id uuid references public.zahlungen (id) on delete restrict,
  datum date not null,
  betrag bigint not null check (betrag > 0),
  aktiv boolean not null default true,
  check (num_nonnulls(spende_id, zahlung_id) = 1)
);
create index zuwendungsbestaetigung_posten_bestaetigung on public.zuwendungsbestaetigung_posten (bestaetigung_id);
-- Eine Zuwendung steht höchstens auf einer gültigen Bestätigung
create unique index zuwendungsbestaetigung_posten_spende on public.zuwendungsbestaetigung_posten (spende_id) where aktiv;
create unique index zuwendungsbestaetigung_posten_zahlung on public.zuwendungsbestaetigung_posten (zahlung_id) where aktiv;
create index zuwendungsbestaetigung_posten_spende_alle on public.zuwendungsbestaetigung_posten (spende_id);
create index zuwendungsbestaetigung_posten_zahlung_alle on public.zuwendungsbestaetigung_posten (zahlung_id);
comment on table public.zuwendungsbestaetigung_posten is 'Zuwendungen (Spende oder Mitgliedsbeitrag) einer Bestätigung; aktiv = false nach dem Storno (ADR 0025).';

-- ---------------------------------------------------------------------------------------------------------------
-- Hilfsfunktionen
-- ---------------------------------------------------------------------------------------------------------------

-- Bis wann ein Bescheid für neue Bestätigungen reicht (§ 63 Abs. 5 AO): Freistellungsbescheid 5 Jahre, Feststellung
-- nach § 60a AO 3 Jahre nach seinem Datum
create function intern.bescheid_gueltig_bis(art text, datum date) returns date
  language sql immutable set search_path = '' as $$
  select (datum + case when art = 'freistellung' then interval '5 years' else interval '3 years' end)::date
$$;

-- Steht die Zuwendung auf einer gültigen Bestätigung? Nummer der Bestätigung oder null (für Trigger)
create function intern.bestaetigt_durch(spende uuid, zahlung uuid) returns text
  language sql stable security definer set search_path = '' as $$
  select z.nummer from public.zuwendungsbestaetigung_posten p join public.zuwendungsbestaetigungen z on z.id = p.bestaetigung_id
   where p.aktiv and (p.spende_id = bestaetigt_durch.spende or p.zahlung_id = bestaetigt_durch.zahlung) limit 1
$$;

revoke all on function intern.bescheid_gueltig_bis(text, date), intern.bestaetigt_durch(uuid, uuid)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- Trigger (auch im SQL Editor)
-- ---------------------------------------------------------------------------------------------------------------

-- Bescheid: Eingaben trimmen, Zweck vorbelegen, Datum nicht in der Zukunft; korrigieren nur, solange keine
-- Bestätigung darauf verweist
create function intern.steuerbescheid_pruefen() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.erfasst_am := now();
    new.erfasst_von_mitglied := intern.eigenes_mitglied();
    if new.erfasst_von_mitglied is null then
      raise exception 'Erfassen nur mit eigenem Mitglied.' using errcode = '42501';
    end if;
  else
    if (new.id, new.erfasst_am, new.erfasst_von_mitglied) is distinct from (old.id, old.erfasst_am, old.erfasst_von_mitglied) then
      raise exception 'Erfasst am und von ändern sich nicht.' using errcode = '42501';
    end if;
    if exists (select 1 from public.zuwendungsbestaetigungen z where z.bescheid_id = old.id) then
      raise exception 'Auf diesen Bescheid verweisen Bestätigungen – bitte einen neuen Bescheid erfassen.' using errcode = '23514';
    end if;
  end if;
  new.finanzamt := btrim(new.finanzamt); new.steuernummer := btrim(new.steuernummer); new.ort := btrim(new.ort);
  new.veranlagungszeitraum := case when new.art = 'freistellung' then nullif(btrim(new.veranlagungszeitraum), '') end;
  new.zweck := coalesce(nullif(btrim(new.zweck), ''), 'der Erziehung und Bildung (§ 52 Abs. 2 Satz 1 Nr. 7 AO)');
  if new.datum > intern.heute() then
    raise exception 'Der Bescheid liegt in der Zukunft.' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger steuerbescheide_pruefen before insert or update on public.steuerbescheide
  for each row execute function intern.steuerbescheid_pruefen();

create function intern.nicht_leeren() returns trigger
  language plpgsql set search_path = '' as $$
begin
  raise exception 'Diese Tabelle wird nicht geleert.' using errcode = '42501';
end $$;
create trigger steuerbescheide_nicht_leeren before truncate on public.steuerbescheide
  for each statement execute function intern.nicht_leeren();

-- Bestätigung: nur über bestaetigung_erstellen (Kennzeichen in der Transaktion, Nummer = Stand des Zählers, also nicht am
-- Zähler vorbei); danach nur das Storno
create function intern.bestaetigung_unveraenderlich() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  if current_setting('intern.zuwendung', true) = 'an' then
    if tg_op = 'INSERT' and exists (select 1 from intern.bestaetigung_nummern n
                                     where n.jahr::text = left(new.nummer, 4)
                                       and new.nummer = n.jahr || '-' || lpad(n.letzte::text, greatest(3, length(n.letzte::text)), '0')) then
      return new;
    end if;
    if tg_op = 'UPDATE' and old.storniert_am is null
       and new.storniert_am is not null and new.storniert_von_mitglied is not null and new.storno_grund is not null
       and (new.id, new.nummer, new.art, new.spender_id, new.bescheid_id, new.jahr, new.betrag, new.ausgestellt_am, new.unterzeichner_amt,
            new.unterzeichner_mitglied, new.doppel, new.muster, new.ausgestellt_von_mitglied)
           is not distinct from
           (old.id, old.nummer, old.art, old.spender_id, old.bescheid_id, old.jahr, old.betrag, old.ausgestellt_am, old.unterzeichner_amt,
            old.unterzeichner_mitglied, old.doppel, old.muster, old.ausgestellt_von_mitglied) then
      return new;
    end if;
  end if;
  raise exception 'Zuwendungsbestätigungen werden nicht geändert oder gelöscht – falsche Bestätigungen stornieren.' using errcode = '42501';
end $$;
create trigger zuwendungsbestaetigungen_unveraenderlich before insert or update or delete on public.zuwendungsbestaetigungen
  for each row execute function intern.bestaetigung_unveraenderlich();
create trigger zuwendungsbestaetigungen_nicht_leeren before truncate on public.zuwendungsbestaetigungen
  for each statement execute function intern.nicht_leeren();

-- Posten: nur beim Erstellen; danach nur aktiv → nicht aktiv beim Storno
create function intern.posten_unveraenderlich() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  if current_setting('intern.zuwendung', true) = 'an' then
    if tg_op = 'INSERT' then
      return new;
    end if;
    if tg_op = 'UPDATE' and old.aktiv and not new.aktiv
       and (new.id, new.bestaetigung_id, new.spende_id, new.zahlung_id, new.datum, new.betrag)
           is not distinct from (old.id, old.bestaetigung_id, old.spende_id, old.zahlung_id, old.datum, old.betrag) then
      return new;
    end if;
  end if;
  raise exception 'Posten einer Zuwendungsbestätigung werden nicht geändert oder gelöscht.' using errcode = '42501';
end $$;
create trigger zuwendungsbestaetigung_posten_unveraenderlich before insert or update or delete on public.zuwendungsbestaetigung_posten
  for each row execute function intern.posten_unveraenderlich();
create trigger zuwendungsbestaetigung_posten_nicht_leeren before truncate on public.zuwendungsbestaetigung_posten
  for each statement execute function intern.nicht_leeren();

-- Storno einer Spende bzw. Zahlung (auch Rücklastschrift) erst nach dem Storno ihrer Bestätigung
create function intern.zuwendung_bestaetigt() returns trigger
  language plpgsql security definer set search_path = '' as $$
declare
  nr text;
begin
  nr := case tg_table_name when 'spenden' then intern.bestaetigt_durch(new.id, null) else intern.bestaetigt_durch(null, new.id) end;
  if nr is not null then
    raise exception 'Diese Zuwendung steht auf der Zuwendungsbestätigung % – erst die Bestätigung stornieren.', nr using errcode = '23514';
  end if;
  return new;
end $$;
create trigger spenden_bestaetigt before update on public.spenden
  for each row when (old.storniert_am is null and new.storniert_am is not null) execute function intern.zuwendung_bestaetigt();
create trigger zahlungen_bestaetigt before update on public.zahlungen
  for each row when (old.storniert_am is null and new.storniert_am is not null) execute function intern.zuwendung_bestaetigt();

-- ---------------------------------------------------------------------------------------------------------------
-- Funktionen (nur Kassenwart, F49)
-- ---------------------------------------------------------------------------------------------------------------

-- Bescheid erfassen (neue Zeile; ein neuer Bescheid ersetzt den alten für künftige Bestätigungen)
create function intern.steuerbescheid_erfassen(art text, finanzamt text, steuernummer text, datum date, veranlagungszeitraum text,
  zweck text, ort text) returns uuid
  language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  neu uuid;
begin
  if not intern.hat_amt('kassenwart') then
    raise exception 'Die Angaben zur Steuerbegünstigung pflegt der Kassenwart.' using errcode = '42501';
  end if;
  insert into public.steuerbescheide (art, finanzamt, steuernummer, datum, veranlagungszeitraum, zweck, ort)
  values (art, finanzamt, steuernummer, datum, veranlagungszeitraum, zweck, ort)
  returning id into neu;
  return neu;
end $$;
create function public.steuerbescheid_erfassen(art text, finanzamt text, steuernummer text, datum date, veranlagungszeitraum text default null,
  zweck text default null, ort text default null) returns uuid
  language sql security invoker set search_path = '' as $$
  select intern.steuerbescheid_erfassen(art, finanzamt, steuernummer, datum, veranlagungszeitraum, zweck, ort) $$;

-- Bescheid korrigieren (Tippfehler), solange keine Bestätigung darauf verweist
create function intern.steuerbescheid_korrigieren(bescheid uuid, art text, finanzamt text, steuernummer text, datum date,
  veranlagungszeitraum text, zweck text, ort text) returns void
  language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
begin
  if not intern.hat_amt('kassenwart') then
    raise exception 'Die Angaben zur Steuerbegünstigung pflegt der Kassenwart.' using errcode = '42501';
  end if;
  update public.steuerbescheide b set art = steuerbescheid_korrigieren.art, finanzamt = steuerbescheid_korrigieren.finanzamt,
    steuernummer = steuerbescheid_korrigieren.steuernummer, datum = steuerbescheid_korrigieren.datum,
    veranlagungszeitraum = steuerbescheid_korrigieren.veranlagungszeitraum, zweck = steuerbescheid_korrigieren.zweck,
    ort = steuerbescheid_korrigieren.ort
   where b.id = bescheid;
  if not found then
    raise exception 'Unbekannter Bescheid.' using errcode = '23514';
  end if;
end $$;
create function public.steuerbescheid_korrigieren(bescheid uuid, art text, finanzamt text, steuernummer text, datum date,
  veranlagungszeitraum text default null, zweck text default null, ort text default null) returns void
  language sql security invoker set search_path = '' as $$
  select intern.steuerbescheid_korrigieren(bescheid, art, finanzamt, steuernummer, datum, veranlagungszeitraum, zweck, ort) $$;

-- Bestätigung erstellen: Spender mit vollständiger Anschrift; Posten aus nicht stornierten Spenden des Spenders ohne
-- Verzicht und – nur auf Wunsch (F50) – Zahlungen des verknüpften Mitglieds; alle aus einem Kalenderjahr und noch auf
-- keiner gültigen Bestätigung; Art aus den Posten (eine Sachspende → sach, eine Zuwendung → einzel, mehrere → sammel);
-- Ausstellungsdatum im laufenden Jahr, nicht vor der letzten Zuwendung; gültiger Bescheid am Ausstellungstag (§ 63 Abs. 5 AO); Unterzeichner Kassenwart bzw. vertretungsweise Vorsitz mit dem
-- Amt am Ausstellungstag (F49, wie js/regeln/zuwendung.js). Das Doppel enthält alle Angaben wie gedruckt; den Betrag in
-- Worten und den Wortlaut des Musters setzt die Oberfläche.
-- Satzung: § 2 Abs. 1, § 2 Abs. 2 a, § 4 Abs. 8, § 7 Abs. 1
create function intern.bestaetigung_erstellen(spender uuid, spenden uuid[], zahlungen uuid[], ausgestellt_am date, unterzeichner text)
  returns uuid
  language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  s public.spender;
  m public.mitglieder;
  v public.verein;
  b public.steuerbescheide;
  tag date := coalesce(ausgestellt_am, intern.heute());
  posten jsonb;
  n integer;
  n_sach integer;
  jahre integer;
  j smallint;
  letzter date;
  erster date;
  summe bigint;
  zw_name text; zw_strasse text; zw_plz text; zw_ort text;
  u_mitglied uuid;
  u_name text;
  bestaetigungsart text;
  nr integer;
  nummer text;
  sach jsonb;
  neu uuid;
begin
  if not intern.hat_amt('kassenwart') or intern.eigenes_mitglied() is null then
    raise exception 'Zuwendungsbestätigungen erstellt der Kassenwart.' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtext('zuwendung:' || coalesce(spender::text, '')));
  select * into s from public.spender x where x.id = spender;
  if s.id is null then
    raise exception 'Unbekannter Spender.' using errcode = '23514';
  end if;
  if s.mitglied_id is not null then
    select * into m from public.mitglieder x where x.id = s.mitglied_id;
    zw_name := case when m.art = 'juristisch' then m.organisation else concat_ws(' ', m.vorname, m.nachname) end;
    zw_strasse := m.strasse; zw_plz := m.plz; zw_ort := m.ort;
  else
    zw_name := case when s.art = 'juristisch' then s.organisation else concat_ws(' ', s.vorname, s.nachname) end;
    zw_strasse := s.strasse; zw_plz := s.plz; zw_ort := s.ort;
  end if;
  if zw_strasse is null or zw_plz is null or zw_ort is null then
    raise exception 'Für eine Bestätigung braucht der Spender eine vollständige Anschrift.' using errcode = '23514';
  end if;

  -- Posten sammeln und prüfen
  if exists (select 1 from unnest(coalesce(spenden, '{}')) x group by x having count(*) > 1)
     or exists (select 1 from unnest(coalesce(zahlungen, '{}')) x group by x having count(*) > 1) then
    raise exception 'Jede Zuwendung nur einmal.' using errcode = '23514';
  end if;
  if exists (select 1 from unnest(coalesce(spenden, '{}')) x left join public.spenden p on p.id = x
              where p.id is null or p.spender_id is distinct from s.id or p.storniert_am is not null or p.verzicht_bestaetigung) then
    raise exception 'Nur nicht stornierte Spenden dieses Spenders ohne Verzicht auf eine Bestätigung.' using errcode = '23514';
  end if;
  if exists (select 1 from unnest(coalesce(zahlungen, '{}')) x left join public.zahlungen p on p.id = x
              where p.id is null or s.mitglied_id is null or p.mitglied_id <> s.mitglied_id or p.storniert_am is not null) then
    raise exception 'Nur nicht stornierte Beiträge des Mitglieds, mit dem der Spender verknüpft ist.' using errcode = '23514';
  end if;
  if exists (select 1 from unnest(coalesce(spenden, '{}')) x where intern.bestaetigt_durch(x, null) is not null)
     or exists (select 1 from unnest(coalesce(zahlungen, '{}')) x where intern.bestaetigt_durch(null, x) is not null) then
    raise exception 'Eine dieser Zuwendungen steht schon auf einer gültigen Bestätigung.' using errcode = '23505';
  end if;

  select coalesce(jsonb_agg(q order by q->>'datum', q->>'art', q->>'id'), '[]') into posten from (
    select jsonb_build_object('id', p.id, 'quelle', 'spende', 'datum', p.datum, 'art', p.art, 'betrag', p.betrag) as q
      from public.spenden p where p.id = any (coalesce(spenden, '{}'))
    union all
    select jsonb_build_object('id', p.id, 'quelle', 'zahlung', 'datum', p.eingang_am, 'art', 'beitrag', 'betrag', p.betrag::bigint)
      from public.zahlungen p where p.id = any (coalesce(zahlungen, '{}'))
  ) t;
  n := jsonb_array_length(posten);
  select count(*) filter (where e->>'art' = 'sach'), count(distinct extract(year from (e->>'datum')::date)),
         min((e->>'datum')::date), max((e->>'datum')::date), sum((e->>'betrag')::bigint)
    into n_sach, jahre, erster, letzter, summe from jsonb_array_elements(posten) e;
  if n = 0 then
    raise exception 'Bitte mindestens eine Zuwendung wählen.' using errcode = '23514';
  end if;
  if n_sach > 0 and n > 1 then
    raise exception 'Eine Sachzuwendung bekommt eine eigene Bestätigung.' using errcode = '23514';
  end if;
  if jahre > 1 then
    raise exception 'Eine Bestätigung umfasst nur Zuwendungen eines Kalenderjahres.' using errcode = '23514';
  end if;
  bestaetigungsart := case when n_sach = 1 then 'sach' when n = 1 then 'einzel' else 'sammel' end;
  j := extract(year from erster)::smallint;

  -- Datum, Bescheid, Unterzeichner
  if tag > intern.heute() then
    raise exception 'Das Ausstellungsdatum liegt in der Zukunft.' using errcode = '23514';
  end if;
  if tag < letzter then
    raise exception 'Das Ausstellungsdatum liegt vor der Zuwendung.' using errcode = '23514';
  end if;
  -- nicht zurückdatiert in ein Vorjahr (die Nummer folgt dem Ausstellungsjahr)
  if extract(year from tag) < extract(year from intern.heute()) then
    raise exception 'Das Ausstellungsdatum liegt vor dem laufenden Jahr.' using errcode = '23514';
  end if;
  select * into b from public.steuerbescheide x where x.datum <= tag order by x.datum desc, x.erfasst_am desc limit 1;
  if b.id is null or tag > intern.bescheid_gueltig_bis(b.art, b.datum) then
    raise exception 'Kein gültiger Bescheid am Ausstellungstag (§ 63 Abs. 5 AO) – bitte den aktuellen Bescheid erfassen.' using errcode = '23514';
  end if;
  if unterzeichner is null or unterzeichner not in ('kassenwart', 'vorsitz') then
    raise exception 'Es unterschreibt der Kassenwart oder der Vorsitz.' using errcode = '23514';
  end if;
  select a.mitglied_id into u_mitglied from public.aemter a
   where a.amt::text = unterzeichner and a.von <= tag and (a.bis is null or a.bis >= tag) limit 1;
  if u_mitglied is null then
    raise exception 'Das Amt ist am Ausstellungstag nicht besetzt.' using errcode = '23514';
  end if;
  select concat_ws(' ', x.vorname, x.nachname) into u_name from public.mitglieder x where x.id = u_mitglied;
  select * into v from public.verein x where x.id = 1;

  -- Nummer je Ausstellungsjahr (Zeile gesperrt bis zum Ende der Transaktion: lückenlos)
  insert into intern.bestaetigung_nummern as r (jahr, letzte) values (extract(year from tag)::smallint, 1)
    on conflict (jahr) do update set letzte = r.letzte + 1
    returning letzte into nr;
  nummer := extract(year from tag)::int || '-' || lpad(nr::text, greatest(3, length(nr::text)), '0');

  if bestaetigungsart = 'sach' then
    select jsonb_build_object('gegenstand', p.gegenstand, 'herkunft', p.herkunft, 'wertermittlung', p.wertermittlung,
                              'nachweis', p.nachweis)
      into sach from public.spenden p where p.id = (posten->0->>'id')::uuid;
  end if;

  perform set_config('intern.zuwendung', 'an', true);
  insert into public.zuwendungsbestaetigungen (nummer, art, spender_id, bescheid_id, jahr, betrag, ausgestellt_am, unterzeichner_amt,
    unterzeichner_mitglied, doppel, muster, ausgestellt_von_mitglied)
  values (nummer, bestaetigungsart, s.id, b.id, j, summe, tag, unterzeichner, u_mitglied,
    jsonb_build_object(
      'nummer', nummer, 'art', bestaetigungsart, 'jahr', j, 'betrag', summe,
      'aussteller', jsonb_build_object('name', v.name, 'strasse', v.strasse, 'plz', v.plz, 'ort', v.ort),
      'zuwendender', jsonb_build_object('name', zw_name, 'strasse', zw_strasse, 'plz', zw_plz, 'ort', zw_ort),
      'zeitraum', case when bestaetigungsart = 'sammel'
                    then jsonb_build_object('von', make_date(j, 1, 1), 'bis', make_date(j, 12, 31))
                    else jsonb_build_object('von', erster, 'bis', erster) end,
      'posten', (select jsonb_agg(jsonb_build_object('datum', e->'datum', 'art', e->'art', 'betrag', e->'betrag', 'verzicht', false))
                   from jsonb_array_elements(posten) e),
      'sach', sach,
      'bescheid', jsonb_build_object('art', b.art, 'finanzamt', b.finanzamt, 'steuernummer', b.steuernummer, 'datum', b.datum,
                                     'veranlagungszeitraum', b.veranlagungszeitraum, 'zweck', b.zweck),
      'ort', b.ort, 'ausgestellt_am', tag,
      'unterzeichner', jsonb_build_object('name', u_name, 'amt', unterzeichner)),
    'bmf-2013-11-07', intern.eigenes_mitglied())
  returning id into neu;
  insert into public.zuwendungsbestaetigung_posten (bestaetigung_id, spende_id, zahlung_id, datum, betrag)
  select neu, case when e->>'quelle' = 'spende' then (e->>'id')::uuid end, case when e->>'quelle' = 'zahlung' then (e->>'id')::uuid end,
         (e->>'datum')::date, (e->>'betrag')::bigint
    from jsonb_array_elements(posten) e;
  perform set_config('intern.zuwendung', '', true);
  return neu;
end $$;
create function public.bestaetigung_erstellen(spender uuid, spenden uuid[] default '{}', zahlungen uuid[] default '{}',
  ausgestellt_am date default null, unterzeichner text default 'kassenwart') returns uuid
  language sql security invoker set search_path = '' as $$
  select intern.bestaetigung_erstellen(spender, spenden, zahlungen, ausgestellt_am, unterzeichner) $$;

-- Bestätigung stornieren (mit Grund): Posten werden inaktiv, die Zuwendungen sind wieder offen; das Doppel bleibt
create function intern.bestaetigung_stornieren(bestaetigung uuid, grund text) returns void
  language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
begin
  if not intern.hat_amt('kassenwart') or intern.eigenes_mitglied() is null then
    raise exception 'Zuwendungsbestätigungen storniert der Kassenwart.' using errcode = '42501';
  end if;
  if nullif(btrim(grund), '') is null then
    raise exception 'Bitte einen Grund angeben.' using errcode = '23514';
  end if;
  perform set_config('intern.zuwendung', 'an', true);
  update public.zuwendungsbestaetigungen z set storniert_am = now(), storniert_von_mitglied = intern.eigenes_mitglied(),
    storno_grund = btrim(grund)
   where z.id = bestaetigung and z.storniert_am is null;
  if not found then
    raise exception 'Diese Bestätigung ist schon storniert.' using errcode = '23514';
  end if;
  update public.zuwendungsbestaetigung_posten p set aktiv = false where p.bestaetigung_id = bestaetigung and p.aktiv;
  perform set_config('intern.zuwendung', '', true);
end $$;
create function public.bestaetigung_stornieren(bestaetigung uuid, grund text) returns void
  language sql security invoker set search_path = '' as $$ select intern.bestaetigung_stornieren(bestaetigung, grund) $$;

revoke all on function intern.steuerbescheid_pruefen(), intern.nicht_leeren(), intern.bestaetigung_unveraenderlich(),
  intern.posten_unveraenderlich(), intern.zuwendung_bestaetigt() from public, anon, authenticated;
revoke all on function intern.steuerbescheid_erfassen(text, text, text, date, text, text, text),
  intern.steuerbescheid_korrigieren(uuid, text, text, text, date, text, text, text),
  intern.bestaetigung_erstellen(uuid, uuid[], uuid[], date, text), intern.bestaetigung_stornieren(uuid, text) from public, anon;
grant execute on function intern.steuerbescheid_erfassen(text, text, text, date, text, text, text),
  intern.steuerbescheid_korrigieren(uuid, text, text, text, date, text, text, text),
  intern.bestaetigung_erstellen(uuid, uuid[], uuid[], date, text), intern.bestaetigung_stornieren(uuid, text) to authenticated;
revoke all on function public.steuerbescheid_erfassen(text, text, text, date, text, text, text),
  public.steuerbescheid_korrigieren(uuid, text, text, text, date, text, text, text),
  public.bestaetigung_erstellen(uuid, uuid[], uuid[], date, text), public.bestaetigung_stornieren(uuid, text) from public, anon;
grant execute on function public.steuerbescheid_erfassen(text, text, text, date, text, text, text),
  public.steuerbescheid_korrigieren(uuid, text, text, text, date, text, text, text),
  public.bestaetigung_erstellen(uuid, uuid[], uuid[], date, text), public.bestaetigung_stornieren(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- Rechte, Protokoll
-- ---------------------------------------------------------------------------------------------------------------

alter table public.steuerbescheide enable row level security;
alter table public.zuwendungsbestaetigungen enable row level security;
alter table public.zuwendungsbestaetigung_posten enable row level security;
revoke all on public.steuerbescheide, public.zuwendungsbestaetigungen, public.zuwendungsbestaetigung_posten from anon, authenticated;
revoke insert, update, delete, truncate, trigger on public.steuerbescheide, public.zuwendungsbestaetigungen,
  public.zuwendungsbestaetigung_posten from service_role;
revoke all on intern.bestaetigung_nummern from service_role;
grant select on public.steuerbescheide, public.zuwendungsbestaetigungen, public.zuwendungsbestaetigung_posten to authenticated;
create policy steuerbescheide_lesen on public.steuerbescheide for select to authenticated
  using ((select intern.ist_vorstand()) or (select intern.ist_admin()));
create policy zuwendungsbestaetigungen_lesen on public.zuwendungsbestaetigungen for select to authenticated
  using ((select intern.ist_vorstand()) or (select intern.ist_admin()));
create policy zuwendungsbestaetigung_posten_lesen on public.zuwendungsbestaetigung_posten for select to authenticated
  using ((select intern.ist_vorstand()) or (select intern.ist_admin()));
create trigger protokoll after insert or update or delete on public.steuerbescheide
  for each row execute function intern.protokollieren('id');
create trigger protokoll after insert or update or delete on public.zuwendungsbestaetigungen
  for each row execute function intern.protokollieren('id');
create trigger protokoll after insert or update or delete on public.zuwendungsbestaetigung_posten
  for each row execute function intern.protokollieren('id');

drop policy audit_log_lesen on public.audit_log;
create policy audit_log_lesen on public.audit_log for select to authenticated
  using (
    case
      when tabelle in ('verein', 'mitglieder', 'aemter', 'mindestbeitraege', 'beitraege', 'nachlaesse', 'sollstellungen', 'zahlungen',
                       'mahnungen', 'verein_intern', 'mandate', 'vorabinformationen', 'konten', 'kategorien', 'buchungen', 'belege', 'auslagen',
                       'zweckbindungen', 'zweckbindung_verwendungen', 'jahresabschluesse', 'kassenpruefungen', 'pruefvermerke',
                       'spender', 'spenden', 'steuerbescheide', 'zuwendungsbestaetigungen', 'zuwendungsbestaetigung_posten')
        then (select intern.ist_vorstand()) or (select intern.ist_admin())
      when tabelle in ('mandat_konten', 'lastschrift_laeufe', 'lastschriften', 'auslage_konten') then (select intern.hat_amt('kassenwart'))
      when tabelle = 'profile' then (select intern.hat_amt('vorsitz', 'stv_vorsitz')) or (select intern.ist_admin())
      else (select intern.ist_admin())
    end
  );
