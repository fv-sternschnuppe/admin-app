-- S1a (ADR 0024): Spender und Spenden – Spender als Mitglied (verknüpft) oder extern mit Name und Anschrift; Geldspenden
-- aus einer gebuchten Einnahme im ideellen Bereich (nicht Mitgliedsbeiträge), auch auf mehrere Spender verteilt;
-- Sachspenden ohne Buchung mit Gegenstand, Wert, Wertermittlung, Herkunft und Nachweis (optional Datei unter spenden/ im
-- Bucket belege, F47); anonyme Geldspenden ohne Spender (F48). Schreiben nur der Kassenwart (F45), lesen Vorstand und
-- Administrator. Spenden sind unveränderlich bis auf das Storno mit Grund; im abgeschlossenen Jahr gesperrt (ADR 0022);
-- eine Einnahme mit Spenden lässt sich erst nach deren Storno stornieren. Spenden sind neben Beiträgen eine eigene Art
-- der Mittelbeschaffung (§ 2 Abs. 2 a; ein Betrag über dem Mindestbeitrag bleibt Beitrag, § 5 Abs. 1); „ideeller Bereich“
-- folgt aus dem Steuerrecht (AO), nicht aus der Satzung.
-- Satzung: § 2 Abs. 2 a, § 5 Abs. 1

-- ---------------------------------------------------------------------------------------------------------------
-- Tabellen
-- ---------------------------------------------------------------------------------------------------------------

create table public.spender (
  id uuid primary key default gen_random_uuid(),
  mitglied_id uuid unique references public.mitglieder (id) on delete restrict,
  art text check (art in ('natuerlich', 'juristisch')),
  vorname text check (vorname is null or (length(btrim(vorname)) between 1 and 60 and vorname !~ '[[:cntrl:]]')),
  nachname text check (nachname is null or (length(btrim(nachname)) between 1 and 60 and nachname !~ '[[:cntrl:]]')),
  organisation text check (organisation is null or (length(btrim(organisation)) between 1 and 100 and organisation !~ '[[:cntrl:]]')),
  strasse text check (strasse is null or (length(btrim(strasse)) between 1 and 100 and strasse !~ '[[:cntrl:]]')),
  plz text check (plz is null or plz ~ '^[0-9A-Za-z -]{3,10}$'),
  ort text check (ort is null or (length(btrim(ort)) between 1 and 60 and ort !~ '[[:cntrl:]]')),
  hinweis text check (hinweis is null or (length(btrim(hinweis)) between 1 and 200 and hinweis !~ '[[:cntrl:]]')),
  angelegt_am timestamptz not null default now(),
  -- leer erst nach der Löschung des Mitglieds (D2); beim Anlegen setzt der Trigger sie
  angelegt_von_mitglied uuid,
  -- Mitglied: Name und Anschrift aus mitglieder, keine Kopie
  check (mitglied_id is null or (art is null and vorname is null and nachname is null and organisation is null
                                 and strasse is null and plz is null and ort is null)),
  -- extern: Person mit Vor- und Nachname bzw. Organisation
  check (mitglied_id is not null or (art = 'natuerlich' and vorname is not null and nachname is not null and organisation is null)
                                 or (art = 'juristisch' and organisation is not null and vorname is null and nachname is null)),
  -- Anschrift ganz oder gar nicht
  check (num_nonnulls(strasse, plz, ort) in (0, 3))
);
comment on table public.spender is 'Spender: Mitglied (verknüpft) oder extern mit Name und Anschrift (für Zuwendungsbestätigungen); ADR 0024.';

create table public.spenden (
  id uuid primary key default gen_random_uuid(),
  art text not null check (art in ('geld', 'sach')),
  spender_id uuid references public.spender (id) on delete restrict,
  buchung_id uuid references public.buchungen (id) on delete restrict,
  betrag bigint not null check (betrag > 0),
  datum date not null,
  gegenstand text check (gegenstand is null or (length(btrim(gegenstand)) between 1 and 200 and gegenstand !~ '[[:cntrl:]]')),
  wertermittlung text check (wertermittlung in ('rechnung', 'marktpreis', 'gutachten')),
  herkunft text check (herkunft in ('privat', 'betrieb')),
  nachweis text check (nachweis is null or (length(btrim(nachweis)) between 1 and 300 and nachweis !~ '[[:cntrl:]]')),
  -- optionale Datei zum Nachweis (F47): spenden/<Jahr>/<uuid>.(jpg|pdf) im Bucket belege
  nachweis_pfad text unique check (nachweis_pfad ~ '^spenden/[0-9]{4}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|pdf)$'),
  verzicht_bestaetigung boolean not null default false,
  erfasst_am timestamptz not null default now(),
  erfasst_von_mitglied uuid,
  storniert_am timestamptz,
  storniert_von_mitglied uuid,
  storno_grund text check (storno_grund is null or (length(btrim(storno_grund)) between 1 and 200 and storno_grund !~ '[[:cntrl:]]')),
  -- Geld: aus einer Einnahme, ohne Angaben einer Sachspende
  check (art <> 'geld' or (buchung_id is not null and gegenstand is null and wertermittlung is null and herkunft is null
                           and nachweis is null and nachweis_pfad is null)),
  -- Sach: ohne Buchung, mit Gegenstand, Wertermittlung, Herkunft und Nachweis; immer mit Spender
  check (art <> 'sach' or (buchung_id is null and spender_id is not null and gegenstand is not null and wertermittlung is not null
                           and herkunft is not null and nachweis is not null)),
  -- anonym (ohne Spender): kein Verzicht auf eine Bestätigung nötig
  check (spender_id is not null or not verzicht_bestaetigung),
  check (num_nonnulls(storniert_am, storniert_von_mitglied, storno_grund) in (0, 3))
);
create index spenden_spender on public.spenden (spender_id);
create index spenden_buchung on public.spenden (buchung_id);
create index spenden_datum on public.spenden (datum);
comment on table public.spenden is 'Geldspenden aus Einnahmen und Sachspenden mit Wertermittlung; unveränderlich bis auf das Storno (ADR 0024).';

-- Bisher (nicht storniert) aus einer Einnahme als Spende zugeordnet; unabhängig von der RLS (für Trigger)
create function intern.einnahme_gespendet(buchung uuid) returns bigint
  language sql stable security definer set search_path = '' as $$
  select coalesce(sum(s.betrag), 0)::bigint from public.spenden s where s.buchung_id = buchung and s.storniert_am is null
$$;
-- Gehört eine Datei zum Nachweis einer Sachspende? (für die Lösch-Policy; nur ja/nein)
create function intern.spende_nachweis(pfad text) returns boolean
  language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.spenden s where s.nachweis_pfad = spende_nachweis.pfad)
$$;
revoke all on function intern.einnahme_gespendet(uuid) from public, anon, authenticated;
revoke all on function intern.spende_nachweis(text) from public, anon;
grant execute on function intern.spende_nachweis(text) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- Trigger (auch im SQL Editor)
-- ---------------------------------------------------------------------------------------------------------------

-- Spender: Eingaben trimmen; beim Ändern bleiben Mitglied und Art
create function intern.spender_pruefen() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.angelegt_am := now();
    new.angelegt_von_mitglied := intern.eigenes_mitglied();
    if new.angelegt_von_mitglied is null then
      raise exception 'Anlegen nur mit eigenem Mitglied.' using errcode = '42501';
    end if;
  elsif (new.id, new.mitglied_id, new.art, new.angelegt_am, new.angelegt_von_mitglied)
        is distinct from (old.id, old.mitglied_id, old.art, old.angelegt_am, old.angelegt_von_mitglied) then
    raise exception 'Mitglied bzw. Art eines Spenders ändern sich nicht – neuen Spender anlegen.' using errcode = '23514';
  end if;
  new.vorname := nullif(btrim(new.vorname), ''); new.nachname := nullif(btrim(new.nachname), '');
  new.organisation := nullif(btrim(new.organisation), ''); new.strasse := nullif(btrim(new.strasse), '');
  new.plz := nullif(btrim(new.plz), ''); new.ort := nullif(btrim(new.ort), ''); new.hinweis := nullif(btrim(new.hinweis), '');
  return new;
end $$;
create trigger spender_pruefen before insert or update on public.spender
  for each row execute function intern.spender_pruefen();

-- Spender löschen nur ohne Spenden (die Fremdschlüssel lehnen sonst ab); kein Leeren der Tabelle
create function intern.spender_nicht_leeren() returns trigger
  language plpgsql set search_path = '' as $$
begin
  raise exception 'Spender werden einzeln gelöscht.' using errcode = '42501';
end $$;
create trigger spender_nicht_leeren before truncate on public.spender
  for each statement execute function intern.spender_nicht_leeren();

-- Spende: Geld aus einer nicht stornierten Einnahme im ideellen Bereich (nicht Mitgliedsbeiträge), höchstens der noch
-- nicht zugeordnete Betrag, Datum der Buchung; Sach nicht in der Zukunft, Datei vorhanden; nie im abgeschlossenen Jahr
-- Satzung: § 2 Abs. 2 a, § 5 Abs. 1
create function intern.spende_pruefen() returns trigger
  language plpgsql security definer set search_path = '' as $$
declare
  b public.buchungen;
  k public.kategorien;
begin
  new.erfasst_am := now();
  new.erfasst_von_mitglied := intern.eigenes_mitglied();
  if new.erfasst_von_mitglied is null then
    raise exception 'Erfassen nur mit eigenem Mitglied.' using errcode = '42501';
  end if;
  new.storniert_am := null; new.storniert_von_mitglied := null; new.storno_grund := null;
  new.gegenstand := nullif(btrim(new.gegenstand), ''); new.nachweis := nullif(btrim(new.nachweis), '');
  if new.art = 'geld' then
    perform pg_advisory_xact_lock(hashtext('spende:' || coalesce(new.buchung_id::text, '')));
    select * into b from public.buchungen x where x.id = new.buchung_id;
    select * into k from public.kategorien x where x.id = b.kategorie_id;
    if b.id is null or b.art <> 'einnahme' or k.bereich <> 'ideell' or k.schluessel = 'mitgliedsbeitraege'
       or exists (select 1 from public.buchungen s where s.storno_von = b.id) then
      raise exception 'Eine Geldspende ist eine nicht stornierte Einnahme im ideellen Bereich (keine Mitgliedsbeiträge).' using errcode = '23514';
    end if;
    if new.betrag > b.betrag - intern.einnahme_gespendet(b.id) then
      raise exception 'Höchstens der noch nicht zugeordnete Betrag der Einnahme.' using errcode = '23514';
    end if;
    new.datum := b.datum;
  else
    if new.datum is null or new.datum > intern.heute() then
      raise exception 'Die Sachspende liegt in der Zukunft.' using errcode = '23514';
    end if;
    if new.nachweis_pfad is not null
       and not exists (select 1 from storage.objects o where o.bucket_id = 'belege' and o.name = new.nachweis_pfad) then
      raise exception 'Die Datei des Nachweises fehlt im Speicher.' using errcode = '23514';
    end if;
  end if;
  if intern.jahr_gesperrt(extract(year from new.datum)::int) then
    raise exception 'Das Geschäftsjahr % ist abgeschlossen.', extract(year from new.datum) using errcode = '23514';
  end if;
  return new;
end $$;
create trigger spenden_pruefen before insert on public.spenden
  for each row execute function intern.spende_pruefen();

-- Unveränderlich bis auf das Storno (mit Kennzeichen in der Transaktion), nicht im abgeschlossenen Jahr
create function intern.spende_unveraenderlich() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and current_setting('intern.spende', true) = 'an' and old.storniert_am is null
     and new.storniert_am is not null and new.storniert_von_mitglied is not null and new.storno_grund is not null
     and (new.id, new.art, new.spender_id, new.buchung_id, new.betrag, new.datum, new.gegenstand, new.wertermittlung, new.herkunft,
          new.nachweis, new.nachweis_pfad, new.verzicht_bestaetigung, new.erfasst_am, new.erfasst_von_mitglied)
         is not distinct from
         (old.id, old.art, old.spender_id, old.buchung_id, old.betrag, old.datum, old.gegenstand, old.wertermittlung, old.herkunft,
          old.nachweis, old.nachweis_pfad, old.verzicht_bestaetigung, old.erfasst_am, old.erfasst_von_mitglied) then
    if intern.jahr_gesperrt(extract(year from old.datum)::int) then
      raise exception 'Das Geschäftsjahr % ist abgeschlossen.', extract(year from old.datum) using errcode = '23514';
    end if;
    return new;
  end if;
  raise exception 'Spenden werden nicht geändert oder gelöscht – falsche Spenden stornieren.' using errcode = '42501';
end $$;
create trigger spenden_unveraenderlich before update or delete on public.spenden
  for each row execute function intern.spende_unveraenderlich();
create trigger spenden_nicht_leeren before truncate on public.spenden
  for each statement execute function intern.spende_unveraenderlich();

-- Storno einer Einnahme erst nach dem Storno ihrer Spenden
create function intern.storno_spende_pruefen() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  if intern.einnahme_gespendet(new.storno_von) > 0 then
    raise exception 'Zu dieser Einnahme gibt es Spenden – erst die Spenden stornieren.' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger buchungen_spenden before insert on public.buchungen
  for each row when (new.storno_von is not null) execute function intern.storno_spende_pruefen();

-- ---------------------------------------------------------------------------------------------------------------
-- Funktionen (nur Kassenwart, F45)
-- ---------------------------------------------------------------------------------------------------------------

-- Spender anlegen: Mitglied (nur die ID) oder extern
create function intern.spender_anlegen(mitglied uuid, art text, vorname text, nachname text, organisation text, strasse text, plz text,
  ort text, hinweis text) returns uuid
  language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  neu uuid;
begin
  if not intern.hat_amt('kassenwart') then
    raise exception 'Spender legt der Kassenwart an.' using errcode = '42501';
  end if;
  if mitglied is not null and exists (select 1 from public.spender s where s.mitglied_id = mitglied) then
    raise exception 'Dieses Mitglied ist schon Spender.' using errcode = '23505';
  end if;
  insert into public.spender (mitglied_id, art, vorname, nachname, organisation, strasse, plz, ort, hinweis, angelegt_von_mitglied)
  values (mitglied, case when mitglied is null then art end, case when mitglied is null then vorname end,
          case when mitglied is null then nachname end, case when mitglied is null then organisation end,
          case when mitglied is null then strasse end, case when mitglied is null then plz end, case when mitglied is null then ort end,
          hinweis, intern.eigenes_mitglied())
  returning id into neu;
  return neu;
end $$;
create function public.spender_anlegen(mitglied uuid default null, art text default null, vorname text default null, nachname text default null,
  organisation text default null, strasse text default null, plz text default null, ort text default null, hinweis text default null) returns uuid
  language sql security invoker set search_path = '' as $$
  select intern.spender_anlegen(mitglied, art, vorname, nachname, organisation, strasse, plz, ort, hinweis) $$;

-- Spender ändern (Name, Anschrift, Hinweis; bei Mitgliedern nur der Hinweis)
create function intern.spender_aendern(spender uuid, vorname text, nachname text, organisation text, strasse text, plz text, ort text,
  hinweis text) returns void
  language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
begin
  if not intern.hat_amt('kassenwart') then
    raise exception 'Spender ändert der Kassenwart.' using errcode = '42501';
  end if;
  update public.spender s set
    vorname = case when s.mitglied_id is null then vorname end, nachname = case when s.mitglied_id is null then nachname end,
    organisation = case when s.mitglied_id is null then organisation end, strasse = case when s.mitglied_id is null then strasse end,
    plz = case when s.mitglied_id is null then plz end, ort = case when s.mitglied_id is null then ort end, hinweis = spender_aendern.hinweis
   where s.id = spender;
  if not found then
    raise exception 'Unbekannter Spender.' using errcode = '23514';
  end if;
end $$;
create function public.spender_aendern(spender uuid, vorname text default null, nachname text default null, organisation text default null,
  strasse text default null, plz text default null, ort text default null, hinweis text default null) returns void
  language sql security invoker set search_path = '' as $$
  select intern.spender_aendern(spender, vorname, nachname, organisation, strasse, plz, ort, hinweis) $$;

-- Spender löschen, solange es keine Spende von ihm gibt (auch keine stornierte)
create function intern.spender_loeschen(spender uuid) returns void
  language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
begin
  if not intern.hat_amt('kassenwart') then
    raise exception 'Spender löscht der Kassenwart.' using errcode = '42501';
  end if;
  if exists (select 1 from public.spenden s where s.spender_id = spender) then
    raise exception 'Zu diesem Spender gibt es Spenden – er bleibt erhalten.' using errcode = '23514';
  end if;
  delete from public.spender s where s.id = spender;
  if not found then
    raise exception 'Unbekannter Spender.' using errcode = '23514';
  end if;
end $$;
create function public.spender_loeschen(spender uuid) returns void
  language sql security invoker set search_path = '' as $$ select intern.spender_loeschen(spender) $$;

-- Spende erfassen: Geld aus Einnahme (buchung, betrag; Spender leer = anonym) oder Sach (Spender, Datum, Angaben)
-- Satzung: § 2 Abs. 2 a
create function intern.spende_erfassen(art text, spender uuid, buchung uuid, betrag bigint, datum date, gegenstand text, wertermittlung text,
  herkunft text, nachweis text, nachweis_pfad text, verzicht_bestaetigung boolean) returns uuid
  language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  neu uuid;
begin
  if not intern.hat_amt('kassenwart') then
    raise exception 'Spenden erfasst der Kassenwart.' using errcode = '42501';
  end if;
  insert into public.spenden (art, spender_id, buchung_id, betrag, datum, gegenstand, wertermittlung, herkunft, nachweis, nachweis_pfad,
                              verzicht_bestaetigung, erfasst_von_mitglied)
  values (art, spender, case when art = 'geld' then buchung end, betrag, coalesce(datum, intern.heute()),
          case when art = 'sach' then gegenstand end, case when art = 'sach' then wertermittlung end, case when art = 'sach' then herkunft end,
          case when art = 'sach' then nachweis end, case when art = 'sach' then nachweis_pfad end,
          spender is not null and coalesce(verzicht_bestaetigung, false), intern.eigenes_mitglied())
  returning id into neu;
  return neu;
end $$;
create function public.spende_erfassen(art text, spender uuid default null, buchung uuid default null, betrag bigint default null,
  datum date default null, gegenstand text default null, wertermittlung text default null, herkunft text default null, nachweis text default null,
  nachweis_pfad text default null, verzicht_bestaetigung boolean default false) returns uuid
  language sql security invoker set search_path = '' as $$
  select intern.spende_erfassen(art, spender, buchung, betrag, datum, gegenstand, wertermittlung, herkunft, nachweis, nachweis_pfad, verzicht_bestaetigung) $$;

-- Spende stornieren (mit Grund): Korrektur der Zuordnung, keine Rückzahlung (§ 4 Abs. 5); danach lässt sich die
-- Einnahme neu zuordnen bzw. stornieren
create function intern.spende_stornieren(spende uuid, grund text) returns void
  language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
begin
  if not intern.hat_amt('kassenwart') or intern.eigenes_mitglied() is null then
    raise exception 'Spenden storniert der Kassenwart.' using errcode = '42501';
  end if;
  if nullif(btrim(grund), '') is null then
    raise exception 'Bitte einen Grund angeben.' using errcode = '23514';
  end if;
  perform set_config('intern.spende', 'an', true);
  update public.spenden s set storniert_am = now(), storniert_von_mitglied = intern.eigenes_mitglied(), storno_grund = btrim(grund)
   where s.id = spende and s.storniert_am is null;
  if not found then
    raise exception 'Diese Spende ist schon storniert.' using errcode = '23514';
  end if;
  perform set_config('intern.spende', '', true);
end $$;
create function public.spende_stornieren(spende uuid, grund text) returns void
  language sql security invoker set search_path = '' as $$ select intern.spende_stornieren(spende, grund) $$;

revoke all on function intern.spender_pruefen(), intern.spender_nicht_leeren(), intern.spende_pruefen(), intern.spende_unveraenderlich(),
  intern.storno_spende_pruefen() from public, anon, authenticated;
revoke all on function intern.spender_anlegen(uuid, text, text, text, text, text, text, text, text),
  intern.spender_aendern(uuid, text, text, text, text, text, text, text), intern.spender_loeschen(uuid),
  intern.spende_erfassen(text, uuid, uuid, bigint, date, text, text, text, text, text, boolean), intern.spende_stornieren(uuid, text) from public, anon;
grant execute on function intern.spender_anlegen(uuid, text, text, text, text, text, text, text, text),
  intern.spender_aendern(uuid, text, text, text, text, text, text, text), intern.spender_loeschen(uuid),
  intern.spende_erfassen(text, uuid, uuid, bigint, date, text, text, text, text, text, boolean), intern.spende_stornieren(uuid, text) to authenticated;
revoke all on function public.spender_anlegen(uuid, text, text, text, text, text, text, text, text),
  public.spender_aendern(uuid, text, text, text, text, text, text, text), public.spender_loeschen(uuid),
  public.spende_erfassen(text, uuid, uuid, bigint, date, text, text, text, text, text, boolean), public.spende_stornieren(uuid, text) from public, anon;
grant execute on function public.spender_anlegen(uuid, text, text, text, text, text, text, text, text),
  public.spender_aendern(uuid, text, text, text, text, text, text, text), public.spender_loeschen(uuid),
  public.spende_erfassen(text, uuid, uuid, bigint, date, text, text, text, text, text, boolean), public.spende_stornieren(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- Rechte, Speicher, Protokoll
-- ---------------------------------------------------------------------------------------------------------------

alter table public.spender enable row level security;
alter table public.spenden enable row level security;
revoke all on public.spender, public.spenden from anon, authenticated;
revoke insert, update, delete, truncate, trigger on public.spender, public.spenden from service_role;
grant select on public.spender, public.spenden to authenticated;
create policy spender_lesen on public.spender for select to authenticated
  using ((select intern.ist_vorstand()) or (select intern.ist_admin()));
create policy spenden_lesen on public.spenden for select to authenticated
  using ((select intern.ist_vorstand()) or (select intern.ist_admin()));
create trigger protokoll after insert or update or delete on public.spender
  for each row execute function intern.protokollieren('id', 'mitglied_id');
create trigger protokoll after insert or update or delete on public.spenden
  for each row execute function intern.protokollieren('id');

-- Nachweis einer Sachspende hochladen (Kassenwart, spenden/<Jahr>/<uuid>); löschen nur, solange keine Spende darauf
-- verweist (abgebrochenes Erfassen) – zugeordnete Nachweise bleiben (Aufbewahrung wie die Spende)
create policy belege_spende_hochladen on storage.objects for insert to authenticated
  with check (bucket_id = 'belege' and (select intern.hat_amt('kassenwart')) and not intern.spende_nachweis(name)
              and name ~ '^spenden/[0-9]{4}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|pdf)$');
drop policy belege_loeschen on storage.objects;
create policy belege_loeschen on storage.objects for delete to authenticated
  using (bucket_id = 'belege' and (
    -- abgebrochenes Hochladen (Kassenwart, Buchungsbelege)
    ((select intern.hat_amt('kassenwart')) and name !~ '^(auslagen|spenden)/' and not intern.beleg_zugeordnet(name))
    -- freigegeben zurückgezogener Beleg (ADR 0019)
    or ((select intern.hat_amt('kassenwart', 'vorsitz', 'stv_vorsitz')) and intern.beleg_zurueckgezogen(name))
    -- abgebrochenes Einreichen: eigene Datei ohne Antrag und ohne Beleg
    or (name ~ '^auslagen/' and owner_id = (select auth.uid())::text and not intern.beleg_zugeordnet(name)
        and intern.auslage_datei(name) = 'keiner')
    -- abgelehnter oder zurückgezogener Antrag
    or (name ~ '^auslagen/' and not intern.beleg_zugeordnet(name) and intern.auslage_datei_loeschbar(name))
    -- abgebrochenes Erfassen einer Sachspende (Kassenwart)
    or ((select intern.hat_amt('kassenwart')) and name ~ '^spenden/' and not intern.spende_nachweis(name))));

drop policy audit_log_lesen on public.audit_log;
create policy audit_log_lesen on public.audit_log for select to authenticated
  using (
    case
      when tabelle in ('verein', 'mitglieder', 'aemter', 'mindestbeitraege', 'beitraege', 'nachlaesse', 'sollstellungen', 'zahlungen',
                       'mahnungen', 'verein_intern', 'mandate', 'vorabinformationen', 'konten', 'kategorien', 'buchungen', 'belege', 'auslagen',
                       'zweckbindungen', 'zweckbindung_verwendungen', 'jahresabschluesse', 'kassenpruefungen', 'pruefvermerke',
                       'spender', 'spenden')
        then (select intern.ist_vorstand()) or (select intern.ist_admin())
      when tabelle in ('mandat_konten', 'lastschrift_laeufe', 'lastschriften', 'auslage_konten') then (select intern.hat_amt('kassenwart'))
      when tabelle = 'profile' then (select intern.hat_amt('vorsitz', 'stv_vorsitz')) or (select intern.ist_admin())
      else (select intern.ist_admin())
    end
  );
