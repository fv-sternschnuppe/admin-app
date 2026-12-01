-- K1a (ADR 0018, Mockup K1): Kasse – Konten (genau Girokonto und Barkasse), Kategorien mit steuerlichem Bereich und
-- Buchungen. Buchungen sind unveränderlich (auch im SQL Editor); Fehler werden storniert (Gegenbuchung). Buchen,
-- umbuchen und stornieren nur der Kassenwart über Funktionen; lesen Vorstand und Administrator.
-- Satzung: § 1 Abs. 4, § 3, § 7 Abs. 2

-- ---------------------------------------------------------------------------------------------------------------
-- Konten
-- ---------------------------------------------------------------------------------------------------------------

create table public.konten (
  id uuid primary key default gen_random_uuid(),
  art text not null unique check (art in ('giro', 'bar')),
  bezeichnung text not null check (length(btrim(bezeichnung)) between 1 and 40),
  -- Cent; Stand zu Beginn des Stichtags (= Endstand des Vortags); Buchungen ab dem Stichtag kommen hinzu
  anfangsbestand bigint not null default 0,
  stichtag date not null,
  hinweis text check (hinweis is null or length(btrim(hinweis)) between 1 and 100),
  check (art <> 'bar' or anfangsbestand >= 0)
);
comment on table public.konten is 'Konten der Kasse: genau Girokonto und Barkasse (ADR 0018), Anfangsbestand zum Stichtag.';
insert into public.konten (art, bezeichnung, stichtag, hinweis) values
  ('giro', 'Girokonto', intern.heute(), null),
  ('bar', 'Barkasse', intern.heute(), 'verwahrt vom Kassenwart');

-- ---------------------------------------------------------------------------------------------------------------
-- Kategorien
-- ---------------------------------------------------------------------------------------------------------------

create table public.kategorien (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 60),
  bereich text not null check (bereich in ('ideell', 'vermoegen', 'zweckbetrieb', 'wirtschaftlich')),
  richtung text not null check (richtung in ('einnahme', 'ausgabe', 'beide')),
  -- nur für Kategorien, die die App selbst benutzt
  schluessel text unique check (schluessel ~ '^[a-z_]{1,40}$'),
  aktiv boolean not null default true
);
create unique index kategorien_name on public.kategorien (lower(btrim(name)));
comment on table public.kategorien is 'Kategorien der Buchungen; der steuerliche Bereich folgt aus der Kategorie (ADR 0018).';
insert into public.kategorien (name, bereich, richtung, schluessel) values
  ('Mitgliedsbeiträge', 'ideell', 'einnahme', 'mitgliedsbeitraege'),
  ('Spenden', 'ideell', 'einnahme', null),
  ('Weiterleitung an den Träger', 'ideell', 'ausgabe', null),
  ('Anschaffungen für die Kita', 'ideell', 'ausgabe', null),
  ('Verwaltung (Porto, Druck)', 'ideell', 'ausgabe', null),
  ('Bankgebühren', 'ideell', 'ausgabe', null),
  ('Zinsen', 'vermoegen', 'einnahme', null),
  ('Veranstaltungen gegen Entgelt', 'zweckbetrieb', 'beide', null),
  ('Verkauf (Kuchen, Getränke)', 'wirtschaftlich', 'einnahme', null),
  ('Wareneinkauf', 'wirtschaftlich', 'ausgabe', null),
  ('Standgebühren, Sponsoring', 'wirtschaftlich', 'einnahme', null);

-- ---------------------------------------------------------------------------------------------------------------
-- Buchungen
-- ---------------------------------------------------------------------------------------------------------------

-- Fortlaufende Nummern je Geschäftsjahr (JJJJ-NNNN), nie wiederverwendet
create table intern.buchungsnummern (
  jahr smallint primary key,
  letzte integer not null
);
alter table intern.buchungsnummern enable row level security;
revoke all on intern.buchungsnummern from public, anon, authenticated;

create table public.buchungen (
  id uuid primary key default gen_random_uuid(),
  nummer text not null unique check (nummer ~ '^[0-9]{4}-[0-9]{4,}$'),
  jahr smallint not null,
  datum date not null,
  konto_id uuid not null references public.konten (id) on delete restrict,
  -- Cent mit Vorzeichen: Einnahme positiv, Ausgabe negativ
  betrag bigint not null check (betrag <> 0),
  art text not null check (art in ('einnahme', 'ausgabe', 'umbuchung', 'storno')),
  kategorie_id uuid references public.kategorien (id) on delete restrict,
  gegenpartei text check (gegenpartei is null or (length(btrim(gegenpartei)) between 1 and 70 and gegenpartei !~ '[[:cntrl:]]')),
  text text not null check (length(btrim(text)) between 1 and 140 and text !~ '[[:cntrl:]]'),
  mitglied_id uuid references public.mitglieder (id) on delete restrict,
  zahlung_id uuid unique references public.zahlungen (id) on delete restrict,
  lauf_id uuid unique references public.lastschrift_laeufe (id) on delete restrict,
  lastschrift_id uuid unique references public.lastschriften (id) on delete restrict,
  -- verbindet die beiden Hälften einer Umbuchung (und deren Storno)
  umbuchung_id uuid,
  storno_von uuid unique references public.buchungen (id) on delete restrict,
  storno_grund text check (storno_grund is null or (length(btrim(storno_grund)) between 1 and 200 and storno_grund !~ '[[:cntrl:]]')),
  erfasst_am timestamptz not null default now(),
  erfasst_von_mitglied uuid,
  check (jahr = extract(year from datum)),
  check (art <> 'einnahme' or betrag > 0),
  check (art <> 'ausgabe' or betrag < 0),
  check ((art = 'storno') = (storno_von is not null)),
  check ((art = 'storno') = (storno_grund is not null)),
  check (art <> 'umbuchung' or umbuchung_id is not null),
  check (art not in ('einnahme', 'ausgabe') or umbuchung_id is null),
  -- Umbuchungen (und ihr Storno) ohne Kategorie und Gegenpartei, alle anderen mit
  check ((umbuchung_id is null) = (kategorie_id is not null)),
  check ((umbuchung_id is null) = (gegenpartei is not null)),
  -- Herkunft nur an der ursprünglichen Buchung, nie an der Gegenbuchung
  check (art <> 'storno' or (zahlung_id is null and lauf_id is null and lastschrift_id is null))
);
create index buchungen_konto_datum on public.buchungen (konto_id, datum);
create index buchungen_jahr on public.buchungen (jahr);
create index buchungen_mitglied on public.buchungen (mitglied_id) where mitglied_id is not null;
comment on table public.buchungen is 'Buchungen der Kasse, unveränderlich; Storno als Gegenbuchung (ADR 0018).';

-- Nächste Buchungsnummer im Jahr des Buchungsdatums
create function intern.naechste_buchungsnummer(j smallint) returns text
  language plpgsql security definer set search_path = '' as $$
declare
  n integer;
begin
  insert into intern.buchungsnummern as r (jahr, letzte) values (j, 1)
    on conflict (jahr) do update set letzte = r.letzte + 1
    returning letzte into n;
  return j || '-' || lpad(n::text, greatest(4, length(n::text)), '0');
end $$;
revoke all on function intern.naechste_buchungsnummer(smallint) from public, anon, authenticated;

-- Prüfungen beim Anlegen (für alle, auch im SQL Editor): Datum, Stichtag, Kategorie, Barkasse nie negativ; Nummer,
-- Jahr und Erfasser setzt die Datenbank.
-- Satzung: § 1 Abs. 4, § 7 Abs. 2
create function intern.buchung_pruefen() returns trigger
  language plpgsql security definer set search_path = '' as $$
declare
  k public.konten;
  kat public.kategorien;
  tiefst bigint;
begin
  select * into k from public.konten x where x.id = new.konto_id;
  if k.id is null then
    raise exception 'Unbekanntes Konto.' using errcode = '23514';
  end if;
  if new.datum is null or new.datum > intern.heute() or new.datum < k.stichtag then
    raise exception 'Datum nicht in der Zukunft und nicht vor dem Stichtag des Kontos (%).', to_char(k.stichtag, 'DD.MM.YYYY') using errcode = '23514';
  end if;
  if new.kategorie_id is not null then
    select * into kat from public.kategorien x where x.id = new.kategorie_id;
    if new.art = 'einnahme' and kat.richtung not in ('einnahme', 'beide')
       or new.art = 'ausgabe' and kat.richtung not in ('ausgabe', 'beide')
       or new.art in ('einnahme', 'ausgabe') and not kat.aktiv then
      raise exception 'Die Kategorie passt nicht zu Einnahme bzw. Ausgabe.' using errcode = '23514';
    end if;
  end if;
  -- Barkasse: Bestand am Buchungsdatum und an jedem späteren Buchungstag nicht unter 0
  if k.art = 'bar' and new.betrag < 0 then
    perform pg_advisory_xact_lock(hashtext('konto:' || k.id::text));
    select min(k.anfangsbestand + (select coalesce(sum(b.betrag), 0) from public.buchungen b where b.konto_id = k.id and b.datum <= t.tag))
      into tiefst
      from (select new.datum as tag union select b.datum from public.buchungen b where b.konto_id = k.id and b.datum > new.datum) t;
    if tiefst + new.betrag < 0 then
      raise exception 'Die Barkasse darf nicht unter 0 fallen – erst die Barkasse ausgleichen.' using errcode = '23514';
    end if;
  end if;
  new.jahr := extract(year from new.datum)::smallint;
  new.nummer := intern.naechste_buchungsnummer(new.jahr);
  new.erfasst_am := now();
  new.erfasst_von_mitglied := intern.eigenes_mitglied();
  return new;
end $$;
create trigger buchungen_pruefen before insert on public.buchungen
  for each row execute function intern.buchung_pruefen();

-- Unveränderlich: kein Ändern und kein Löschen, auch nicht im SQL Editor (Konzept 10.1). Die Löschung nach Ablauf der
-- Aufbewahrungsfrist (D2) bekommt eine eigene Funktion.
create function intern.buchung_unveraenderlich() returns trigger
  language plpgsql set search_path = '' as $$
begin
  raise exception 'Buchungen werden nicht geändert oder gelöscht – Fehler stornieren.' using errcode = '42501';
end $$;
create trigger buchungen_unveraenderlich before update or delete on public.buchungen
  for each row execute function intern.buchung_unveraenderlich();
-- auch kein Leeren der Tabelle (truncate, auch über cascade von Konten, Mitgliedern oder Zahlungen)
create trigger buchungen_nicht_leeren before truncate on public.buchungen
  for each statement execute function intern.buchung_unveraenderlich();

-- Konten: Anfangsbestand und Stichtag nur ohne Buchungen; die Art nie
create function intern.konto_pruefen() returns trigger
  language plpgsql set search_path = '' as $$
begin
  if new.art is distinct from old.art then
    raise exception 'Die Art eines Kontos ändert sich nicht.' using errcode = '23514';
  end if;
  if (new.anfangsbestand, new.stichtag) is distinct from (old.anfangsbestand, old.stichtag)
     and exists (select 1 from public.buchungen b where b.konto_id = old.id) then
    raise exception 'Anfangsbestand und Stichtag ändern sich nur, solange das Konto keine Buchungen hat.' using errcode = '23514';
  end if;
  if new.stichtag > intern.heute() then
    raise exception 'Der Stichtag liegt in der Zukunft.' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger konten_pruefen before update on public.konten
  for each row execute function intern.konto_pruefen();

-- Kategorien: Bereich und Richtung fest, sobald gebucht; Schlüssel fest; Mitgliedsbeiträge bleiben aktiv
create function intern.kategorie_pruefen() returns trigger
  language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if old.schluessel is not null then
      raise exception 'Diese Kategorie benutzt die App selbst.' using errcode = '23514';
    end if;
    return old;
  end if;
  if new.schluessel is distinct from old.schluessel then
    raise exception 'Der Schlüssel einer Kategorie ändert sich nicht.' using errcode = '23514';
  end if;
  if (new.bereich, new.richtung) is distinct from (old.bereich, old.richtung)
     and exists (select 1 from public.buchungen b where b.kategorie_id = old.id) then
    raise exception 'Bereich und Richtung einer Kategorie mit Buchungen bleiben fest.' using errcode = '23514';
  end if;
  if new.schluessel is not null and not new.aktiv then
    raise exception 'Diese Kategorie benutzt die App selbst.' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger kategorien_pruefen before update or delete on public.kategorien
  for each row execute function intern.kategorie_pruefen();

-- ---------------------------------------------------------------------------------------------------------------
-- Funktionen (nur Kassenwart; security definer im Schema intern, prüfen zuerst das Amt)
-- ---------------------------------------------------------------------------------------------------------------

-- Einnahme (Betrag > 0) bzw. Ausgabe (Betrag < 0) buchen
-- Satzung: § 7 Abs. 2
create function intern.buchen(datum date, konto uuid, betrag bigint, kategorie uuid, gegenpartei text, text text) returns uuid
  language plpgsql security definer set search_path = '' as $$
declare
  neu uuid;
begin
  if not intern.hat_amt('kassenwart') then
    raise exception 'Buchen darf nur der Kassenwart.' using errcode = '42501';
  end if;
  if betrag is null or betrag = 0 or kategorie is null then
    raise exception 'Betrag und Kategorie fehlen.' using errcode = '23514';
  end if;
  insert into public.buchungen (datum, konto_id, betrag, art, kategorie_id, gegenpartei, text)
  values (buchen.datum, konto, buchen.betrag, case when buchen.betrag > 0 then 'einnahme' else 'ausgabe' end, kategorie,
          btrim(buchen.gegenpartei), btrim(buchen.text))
  returning buchungen.id into neu;
  return neu;
end $$;

-- Umbuchung zwischen den beiden Konten: Abgang und Zugang mit gleicher umbuchung_id
create function intern.umbuchen(von uuid, nach uuid, datum date, betrag bigint, text text) returns uuid
  language plpgsql security definer set search_path = '' as $$
declare
  u uuid := gen_random_uuid();
  t text := coalesce(nullif(btrim(umbuchen.text), ''), 'Umbuchung');
begin
  if not intern.hat_amt('kassenwart') then
    raise exception 'Umbuchen darf nur der Kassenwart.' using errcode = '42501';
  end if;
  if von is null or nach is null or von = nach or betrag is null or betrag <= 0 then
    raise exception 'Zwei verschiedene Konten und ein Betrag über 0.' using errcode = '23514';
  end if;
  insert into public.buchungen (datum, konto_id, betrag, art, text, umbuchung_id) values (umbuchen.datum, von, -umbuchen.betrag, 'umbuchung', t, u);
  insert into public.buchungen (datum, konto_id, betrag, art, text, umbuchung_id) values (umbuchen.datum, nach, umbuchen.betrag, 'umbuchung', t, u);
  return u;
end $$;

-- Storno als Gegenbuchung (eine Umbuchung als Ganzes); nicht für Gegenbuchungen, nicht doppelt, nicht für Buchungen
-- aus einer Zahlung (die bucht das Storno der Zahlung zurück, K1c). Datum: heute oder ein Tag zwischen der stornierten
-- Buchung und heute (z. B. noch im alten Geschäftsjahr, solange es nicht gesperrt ist – K6).
-- Satzung: § 1 Abs. 4, § 7 Abs. 2
create function intern.buchung_stornieren(buchung uuid, grund text, datum date default null) returns uuid
  language plpgsql security definer set search_path = '' as $$
declare
  b public.buchungen;
  x public.buchungen;
  u uuid;
  neu uuid;
  erste uuid;
  g text := btrim(grund);
begin
  if not intern.hat_amt('kassenwart') then
    raise exception 'Stornieren darf nur der Kassenwart.' using errcode = '42501';
  end if;
  select * into b from public.buchungen y where y.id = buchung;
  if b.id is null or b.art = 'storno' or b.zahlung_id is not null or g is null or length(g) not between 1 and 200
     or coalesce(datum, intern.heute()) < b.datum or coalesce(datum, intern.heute()) > intern.heute()
     or exists (select 1 from public.buchungen y where y.storno_von = b.id) then
    raise exception 'Diese Buchung lässt sich nicht stornieren.' using errcode = '23514';
  end if;
  if b.umbuchung_id is not null then
    u := gen_random_uuid();
  end if;
  -- bei einer Umbuchung beide Hälften (Barkasse je Hälfte geprüft); zurück kommt die erste Gegenbuchung
  for x in select * from public.buchungen y
            where (y.id = b.id or (b.umbuchung_id is not null and y.umbuchung_id = b.umbuchung_id and y.art = 'umbuchung'))
            order by y.betrag desc loop
    insert into public.buchungen (datum, konto_id, betrag, art, kategorie_id, gegenpartei, text, mitglied_id, umbuchung_id, storno_von, storno_grund)
    values (coalesce(buchung_stornieren.datum, intern.heute()), x.konto_id, -x.betrag, 'storno', x.kategorie_id, x.gegenpartei, 'Storno zu ' || x.nummer,
            x.mitglied_id, u, x.id, g)
    returning id into neu;
    erste := coalesce(erste, neu);
  end loop;
  return erste;
end $$;

revoke all on function intern.buchen(date, uuid, bigint, uuid, text, text), intern.umbuchen(uuid, uuid, date, bigint, text),
  intern.buchung_stornieren(uuid, text, date), intern.buchung_pruefen(), intern.buchung_unveraenderlich(), intern.konto_pruefen(),
  intern.kategorie_pruefen() from public, anon;
grant execute on function intern.buchen(date, uuid, bigint, uuid, text, text), intern.umbuchen(uuid, uuid, date, bigint, text),
  intern.buchung_stornieren(uuid, text, date) to authenticated;
revoke all on function intern.buchung_pruefen(), intern.buchung_unveraenderlich(), intern.konto_pruefen(), intern.kategorie_pruefen()
  from authenticated;

-- Aufrufe für die App (PostgREST), mit den Rechten der aufrufenden Person
create function public.buchen(datum date, konto uuid, betrag bigint, kategorie uuid, gegenpartei text, text text) returns uuid
  language sql security invoker set search_path = '' as $$ select intern.buchen(datum, konto, betrag, kategorie, gegenpartei, text) $$;
create function public.umbuchen(von uuid, nach uuid, datum date, betrag bigint, text text) returns uuid
  language sql security invoker set search_path = '' as $$ select intern.umbuchen(von, nach, datum, betrag, text) $$;
create function public.buchung_stornieren(buchung uuid, grund text, datum date default null) returns uuid
  language sql security invoker set search_path = '' as $$ select intern.buchung_stornieren(buchung, grund, datum) $$;
revoke all on function public.buchen(date, uuid, bigint, uuid, text, text), public.umbuchen(uuid, uuid, date, bigint, text),
  public.buchung_stornieren(uuid, text, date) from public, anon;
grant execute on function public.buchen(date, uuid, bigint, uuid, text, text), public.umbuchen(uuid, uuid, date, bigint, text),
  public.buchung_stornieren(uuid, text, date) to authenticated;

-- Kontostand heute je Konto (Anfangsbestand + Buchungen), mit den Rechten der lesenden Person
create view public.kontostaende with (security_invoker = true) as
  select k.id as konto_id, (k.anfangsbestand + coalesce(sum(b.betrag) filter (where b.datum <= intern.heute()), 0))::bigint as stand
    from public.konten k left join public.buchungen b on b.konto_id = k.id
   group by k.id, k.anfangsbestand;

-- ---------------------------------------------------------------------------------------------------------------
-- Rechte: lesen Vorstand und Administrator; Konten und Kategorien pflegt der Kassenwart; Buchungen nur über Funktionen
-- ---------------------------------------------------------------------------------------------------------------

alter table public.konten enable row level security;
alter table public.kategorien enable row level security;
alter table public.buchungen enable row level security;
revoke all on public.konten, public.kategorien, public.buchungen, public.kontostaende from anon, authenticated;
grant select, update (bezeichnung, anfangsbestand, stichtag) on public.konten to authenticated;
grant select, insert (name, bereich, richtung), update (name, bereich, richtung, aktiv), delete on public.kategorien to authenticated;
grant select on public.buchungen, public.kontostaende to authenticated;

create policy konten_lesen on public.konten for select to authenticated
  using ((select intern.ist_vorstand()) or (select intern.ist_admin()));
create policy konten_aendern on public.konten for update to authenticated
  using ((select intern.hat_amt('kassenwart'))) with check ((select intern.hat_amt('kassenwart')));
create policy kategorien_lesen on public.kategorien for select to authenticated
  using ((select intern.ist_vorstand()) or (select intern.ist_admin()));
create policy kategorien_anlegen on public.kategorien for insert to authenticated
  with check ((select intern.hat_amt('kassenwart')));
create policy kategorien_aendern on public.kategorien for update to authenticated
  using ((select intern.hat_amt('kassenwart'))) with check ((select intern.hat_amt('kassenwart')));
create policy kategorien_loeschen on public.kategorien for delete to authenticated
  using ((select intern.hat_amt('kassenwart')));
create policy buchungen_lesen on public.buchungen for select to authenticated
  using ((select intern.ist_vorstand()) or (select intern.ist_admin()));

create trigger protokoll after insert or update or delete on public.konten
  for each row execute function intern.protokollieren('id');
create trigger protokoll after insert or update or delete on public.kategorien
  for each row execute function intern.protokollieren('id');
create trigger protokoll after insert or update or delete on public.buchungen
  for each row execute function intern.protokollieren('id', 'mitglied_id');
revoke truncate, trigger on public.konten, public.kategorien, public.buchungen from authenticated, anon, service_role;
-- Edge Functions (service_role) schreiben nicht in die Kasse
revoke insert, update, delete on public.konten, public.kategorien, public.buchungen from service_role;

drop policy audit_log_lesen on public.audit_log;
create policy audit_log_lesen on public.audit_log for select to authenticated
  using (
    case
      when tabelle in ('verein', 'mitglieder', 'aemter', 'mindestbeitraege', 'beitraege', 'nachlaesse', 'sollstellungen', 'zahlungen',
                       'mahnungen', 'verein_intern', 'mandate', 'vorabinformationen', 'konten', 'kategorien', 'buchungen')
        then (select intern.ist_vorstand()) or (select intern.ist_admin())
      when tabelle in ('mandat_konten', 'lastschrift_laeufe', 'lastschriften') then (select intern.hat_amt('kassenwart'))
      when tabelle = 'profile' then (select intern.hat_amt('vorsitz', 'stv_vorsitz')) or (select intern.ist_admin())
      else (select intern.ist_admin())
    end
  );
