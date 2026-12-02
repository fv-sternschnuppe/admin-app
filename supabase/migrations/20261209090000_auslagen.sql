-- K4a (ADR 0020): Auslagenersatz – Antrag mit Beleg (für sich oder für einen Helfer), Freigabe durch ein anderes
-- Vorstandsmitglied (nicht für sich selbst, nicht wer erfasst hat), Erstattung durch den Kassenwart als Ausgabe mit dem
-- Beleg aus dem Antrag. IBAN in auslage_konten nur für den Kassenwart und nur bis zur Erstattung, Ablehnung oder zum
-- Rückzug. Belege der Anträge im Bucket belege unter auslagen/<Jahr>/<uuid>.
-- Satzung: § 7 Abs. 8, § 3 Abs. 2

-- ---------------------------------------------------------------------------------------------------------------
-- Tabellen
-- ---------------------------------------------------------------------------------------------------------------

create table public.auslagen (
  id uuid primary key default gen_random_uuid(),
  -- für wen: ein Mitglied (Vorstandsmitglied selbst oder Helfer mit Mitgliedschaft) oder ein Name (Helfer ohne)
  fuer_mitglied_id uuid references public.mitglieder (id) on delete restrict,
  fuer_name text check (fuer_name is null or (length(btrim(fuer_name)) between 1 and 70 and fuer_name !~ '[[:cntrl:]]')),
  eingereicht_am timestamptz not null default now(),
  eingereicht_von_mitglied uuid not null,
  ausgabe_am date not null,
  betrag bigint not null check (betrag > 0),
  bezahlt_bei text not null check (length(btrim(bezahlt_bei)) between 1 and 70 and bezahlt_bei !~ '[[:cntrl:]]'),
  zweck text not null check (length(btrim(zweck)) between 1 and 140 and zweck !~ '[[:cntrl:]]'),
  kategorie_id uuid references public.kategorien (id) on delete restrict,
  beleg_pfad text not null unique
    check (beleg_pfad ~ '^auslagen/[0-9]{4}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|pdf)$'),
  beleg_sha256 text not null check (beleg_sha256 ~ '^[0-9a-f]{64}$'),
  beleg_art text not null check (beleg_art in ('beleg', 'eigenbeleg')),
  erstattung text not null check (erstattung in ('ueberweisung', 'bar')),
  iban_kurz text,
  freigegeben_am timestamptz,
  freigegeben_von uuid,
  abgelehnt_am timestamptz,
  abgelehnt_von uuid,
  ablehnung_grund text check (ablehnung_grund is null or (length(btrim(ablehnung_grund)) between 1 and 200 and ablehnung_grund !~ '[[:cntrl:]]')),
  zurueckgezogen_am timestamptz,
  erstattet_am timestamptz,
  buchung_id uuid unique references public.buchungen (id) on delete restrict,
  check (num_nonnulls(fuer_mitglied_id, fuer_name) = 1),
  check ((erstattung = 'ueberweisung') = (iban_kurz is not null)),
  check ((freigegeben_am is null) = (freigegeben_von is null)),
  check ((abgelehnt_am is null) = (abgelehnt_von is null) and (abgelehnt_am is null) = (ablehnung_grund is null)),
  check (num_nonnulls(freigegeben_am, abgelehnt_am, zurueckgezogen_am) <= 1),
  check ((erstattet_am is null) = (buchung_id is null)),
  check (erstattet_am is null or freigegeben_am is not null)
);
create index auslagen_fuer on public.auslagen (fuer_mitglied_id);
comment on table public.auslagen is 'Auslagenersatz (§ 7 Abs. 8): Antrag mit Beleg, Freigabe durch ein anderes Vorstandsmitglied, Erstattung als Buchung (ADR 0020).';

create table public.auslage_konten (
  auslage_id uuid primary key references public.auslagen (id) on delete cascade,
  iban text not null check (intern.iban_gueltig(iban) and intern.sepa_land(iban)),
  kontoinhaber text not null check (length(btrim(kontoinhaber)) between 1 and 70 and kontoinhaber !~ '[[:cntrl:]]')
);
comment on table public.auslage_konten is 'IBAN für die Überweisung einer Auslage – lesen nur der Kassenwart, gelöscht nach Erstattung, Ablehnung oder Rückzug (ADR 0020).';

-- Belege der Anträge: Pfad mit Präfix auslagen/ erlaubt (die Datei wird bei der Erstattung zum Beleg der Buchung)
alter table public.belege drop constraint belege_pfad_check;
alter table public.belege add constraint belege_pfad_check
  check (pfad ~ '^(auslagen/)?[0-9]{4}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|pdf)$');

-- ---------------------------------------------------------------------------------------------------------------
-- Hilfsfunktionen für die Speicher-Policies (security definer, nur ja/nein bzw. Stand)
-- ---------------------------------------------------------------------------------------------------------------

-- Stand der Datei eines Antrags: keiner | offen | erstattet | beendet (abgelehnt oder zurückgezogen)
create function intern.auslage_datei(pfad text) returns text
  language sql stable security definer set search_path = '' as $$
  select coalesce((
    select case when a.erstattet_am is not null then 'erstattet'
                when a.abgelehnt_am is not null or a.zurueckgezogen_am is not null then 'beendet'
                else 'offen' end
      from public.auslagen a where a.beleg_pfad = auslage_datei.pfad), 'keiner')
$$;
-- Darf die aufrufende Person die Datei eines abgelehnten oder zurückgezogenen Antrags löschen? Erfassende Person,
-- ablehnende Person, Kassenwart.
create function intern.auslage_datei_loeschbar(pfad text) returns boolean
  language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.auslagen a
     where a.beleg_pfad = auslage_datei_loeschbar.pfad and a.erstattet_am is null
       and (a.abgelehnt_am is not null or a.zurueckgezogen_am is not null)
       and (intern.hat_amt('kassenwart')
            or (intern.eigenes_mitglied() is not null
                and intern.eigenes_mitglied() in (a.eingereicht_von_mitglied, a.abgelehnt_von))))
$$;
revoke all on function intern.auslage_datei(text), intern.auslage_datei_loeschbar(text) from public, anon;
grant execute on function intern.auslage_datei(text), intern.auslage_datei_loeschbar(text) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- Trigger: Anlegen prüfen, unveränderlich bis auf die Übergänge (Vier-Augen-Prinzip auch im SQL Editor)
-- ---------------------------------------------------------------------------------------------------------------

create function intern.auslage_pruefen() returns trigger
  language plpgsql security definer set search_path = '' as $$
declare
  o storage.objects;
  k public.kategorien;
begin
  new.eingereicht_am := now();
  new.eingereicht_von_mitglied := intern.eigenes_mitglied();
  if new.eingereicht_von_mitglied is null then
    raise exception 'Einreichen nur mit eigenem Mitglied.' using errcode = '42501';
  end if;
  new.freigegeben_am := null; new.freigegeben_von := null;
  new.abgelehnt_am := null; new.abgelehnt_von := null; new.ablehnung_grund := null;
  new.zurueckgezogen_am := null; new.erstattet_am := null; new.buchung_id := null;
  if new.ausgabe_am > intern.heute() then
    raise exception 'Das Datum der Ausgabe liegt in der Zukunft.' using errcode = '23514';
  end if;
  if new.kategorie_id is not null then
    select * into k from public.kategorien x where x.id = new.kategorie_id;
    if not k.aktiv or k.richtung = 'einnahme' or k.schluessel = 'mitgliedsbeitraege' then
      raise exception 'Die Kategorie passt nicht zu einer Ausgabe.' using errcode = '23514';
    end if;
  end if;
  select * into o from storage.objects x where x.bucket_id = 'belege' and x.name = new.beleg_pfad;
  if o.id is null then
    raise exception 'Die Datei des Belegs fehlt im Speicher.' using errcode = '23514';
  end if;
  if intern.beleg_zugeordnet(new.beleg_pfad) then
    raise exception 'Die Datei gehört schon zu einem Beleg.' using errcode = '23514';
  end if;
  if o.owner_id is distinct from (select auth.uid())::text then
    raise exception 'Nur eine selbst hochgeladene Datei einreichen.' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger auslagen_pruefen before insert on public.auslagen
  for each row execute function intern.auslage_pruefen();

create function intern.auslage_unveraenderlich() returns trigger
  language plpgsql security definer set search_path = '' as $$
declare
  gebucht bigint;
  im_amt boolean;
begin
  if tg_op = 'UPDATE' then
    -- Hat die entscheidende Person (Mitglied) heute ein Vorstandsamt? (auch bei Änderungen im SQL Editor)
    im_amt := exists (select 1 from public.aemter x where x.mitglied_id = coalesce(new.freigegeben_von, new.abgelehnt_von)
                       and x.von <= intern.heute() and (x.bis is null or x.bis >= intern.heute()));
  end if;
  if tg_op = 'UPDATE' and current_setting('intern.auslage', true) = 'an'
     and (new.id, new.fuer_mitglied_id, new.fuer_name, new.eingereicht_am, new.eingereicht_von_mitglied, new.ausgabe_am, new.betrag,
          new.bezahlt_bei, new.zweck, new.kategorie_id, new.beleg_pfad, new.beleg_sha256, new.beleg_art, new.erstattung, new.iban_kurz)
         is not distinct from
         (old.id, old.fuer_mitglied_id, old.fuer_name, old.eingereicht_am, old.eingereicht_von_mitglied, old.ausgabe_am, old.betrag,
          old.bezahlt_bei, old.zweck, old.kategorie_id, old.beleg_pfad, old.beleg_sha256, old.beleg_art, old.erstattung, old.iban_kurz) then
    -- offen: freigeben oder ablehnen (andere Person mit Mitglied), zurückziehen
    if num_nonnulls(old.freigegeben_am, old.abgelehnt_am, old.zurueckgezogen_am) = 0 and new.erstattet_am is null then
      if new.freigegeben_am is not null and new.abgelehnt_am is null and new.zurueckgezogen_am is null
         and new.freigegeben_von is not null and im_amt
         and new.freigegeben_von is distinct from old.eingereicht_von_mitglied and new.freigegeben_von is distinct from old.fuer_mitglied_id then
        return new;
      end if;
      if new.abgelehnt_am is not null and new.freigegeben_am is null and new.zurueckgezogen_am is null
         and new.abgelehnt_von is not null and im_amt
         and new.abgelehnt_von is distinct from old.eingereicht_von_mitglied and new.abgelehnt_von is distinct from old.fuer_mitglied_id then
        return new;
      end if;
      if new.zurueckgezogen_am is not null and new.freigegeben_am is null and new.abgelehnt_am is null then
        return new;
      end if;
    end if;
    -- freigegeben: erstatten mit genau dem Betrag
    if old.freigegeben_am is not null and old.erstattet_am is null
       and (new.freigegeben_am, new.freigegeben_von) is not distinct from (old.freigegeben_am, old.freigegeben_von)
       and new.abgelehnt_am is null and new.zurueckgezogen_am is null
       and new.erstattet_am is not null and new.buchung_id is not null then
      select b.betrag into gebucht from public.buchungen b where b.id = new.buchung_id and b.art = 'ausgabe';
      if gebucht = -old.betrag then
        return new;
      end if;
    end if;
  end if;
  raise exception 'Auslagen werden nicht geändert oder gelöscht – nur freigeben, ablehnen, zurückziehen, erstatten.' using errcode = '42501';
end $$;
create trigger auslagen_unveraenderlich before update or delete on public.auslagen
  for each row execute function intern.auslage_unveraenderlich();
create trigger auslagen_nicht_leeren before truncate on public.auslagen
  for each statement execute function intern.auslage_unveraenderlich();

-- IBAN einheitlich (ohne Leerzeichen, Großbuchstaben); nie ändern (nur anlegen und mit dem Antrag löschen)
create function intern.auslage_konto_pruefen() returns trigger
  language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    raise exception 'Die Kontoverbindung einer Auslage wird nicht geändert.' using errcode = '42501';
  end if;
  new.iban := upper(regexp_replace(coalesce(new.iban, ''), '\s', '', 'g'));
  new.kontoinhaber := btrim(new.kontoinhaber);
  return new;
end $$;
create trigger auslage_konten_pruefen before insert or update on public.auslage_konten
  for each row execute function intern.auslage_konto_pruefen();
create function intern.auslage_konto_nicht_leeren() returns trigger
  language plpgsql set search_path = '' as $$
begin
  raise exception 'Kontoverbindungen von Auslagen werden einzeln gelöscht.' using errcode = '42501';
end $$;
create trigger auslage_konten_nicht_leeren before truncate on public.auslage_konten
  for each statement execute function intern.auslage_konto_nicht_leeren();

-- ---------------------------------------------------------------------------------------------------------------
-- Funktionen (security definer im Schema intern, prüfen zuerst Amt und Mitglied)
-- ---------------------------------------------------------------------------------------------------------------

-- Einreichen: jedes Vorstandsmitglied, für sich (fuer_mitglied und fuer_name leer) oder für eine andere Person
create function intern.auslage_einreichen(fuer_mitglied uuid, fuer_name text, ausgabe_am date, betrag bigint, bezahlt_bei text, zweck text,
  kategorie uuid, beleg_pfad text, beleg_sha256 text, beleg_art text, erstattung text, iban text, kontoinhaber text) returns uuid
  language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  ich uuid := intern.eigenes_mitglied();
  normal text := nullif(upper(regexp_replace(coalesce(iban, ''), '\s', '', 'g')), '');
  neu uuid;
begin
  if ich is null or not intern.ist_vorstand() then
    raise exception 'Auslagen reichen Vorstandsmitglieder ein.' using errcode = '42501';
  end if;
  if fuer_mitglied is null and nullif(btrim(fuer_name), '') is null then
    fuer_mitglied := ich;
  end if;
  if erstattung = 'ueberweisung' and (normal is null or not intern.iban_gueltig(normal) or not intern.sepa_land(normal)) then
    raise exception 'Bitte eine gültige IBAN angeben.' using errcode = '23514';
  end if;
  if erstattung = 'bar' and (normal is not null or kontoinhaber is not null) then
    raise exception 'Bei Barauszahlung keine Kontoverbindung.' using errcode = '23514';
  end if;
  insert into public.auslagen (fuer_mitglied_id, fuer_name, eingereicht_von_mitglied, ausgabe_am, betrag, bezahlt_bei, zweck, kategorie_id,
                               beleg_pfad, beleg_sha256, beleg_art, erstattung, iban_kurz)
  values (fuer_mitglied, nullif(btrim(fuer_name), ''), ich, ausgabe_am, betrag, btrim(bezahlt_bei), btrim(zweck), kategorie,
          beleg_pfad, beleg_sha256, coalesce(beleg_art, 'beleg'), erstattung, intern.iban_kurz(normal))
  returning id into neu;
  if erstattung = 'ueberweisung' then
    insert into public.auslage_konten (auslage_id, iban, kontoinhaber) values (neu, normal, kontoinhaber);
  end if;
  return neu;
end $$;
create function public.auslage_einreichen(fuer_mitglied uuid, fuer_name text, ausgabe_am date, betrag bigint, bezahlt_bei text, zweck text,
  kategorie uuid, beleg_pfad text, beleg_sha256 text, beleg_art text, erstattung text, iban text default null, kontoinhaber text default null) returns uuid
  language sql security invoker set search_path = '' as $$
  select intern.auslage_einreichen(fuer_mitglied, fuer_name, ausgabe_am, betrag, bezahlt_bei, zweck, kategorie, beleg_pfad, beleg_sha256,
                                   beleg_art, erstattung, iban, kontoinhaber) $$;

-- Zurückziehen: nur wer erfasst hat, solange offen; liefert den Pfad (die App löscht die Datei)
create function intern.auslage_zurueckziehen(auslage uuid) returns text
  language plpgsql security definer set search_path = '' as $$
declare
  p text;
begin
  if intern.eigenes_mitglied() is null or not intern.ist_vorstand() then
    raise exception 'Zurückziehen nur durch die erfassende Person.' using errcode = '42501';
  end if;
  perform set_config('intern.auslage', 'an', true);
  update public.auslagen a set zurueckgezogen_am = now()
   where a.id = auslage and a.eingereicht_von_mitglied = intern.eigenes_mitglied()
     and a.freigegeben_am is null and a.abgelehnt_am is null and a.zurueckgezogen_am is null
  returning a.beleg_pfad into p;
  if p is null then
    raise exception 'Zurückziehen nur durch die erfassende Person und nur vor der Freigabe.' using errcode = '23514';
  end if;
  delete from public.auslage_konten k where k.auslage_id = auslage;
  perform set_config('intern.auslage', '', true);
  return p;
end $$;
create function public.auslage_zurueckziehen(auslage uuid) returns text
  language sql security invoker set search_path = '' as $$ select intern.auslage_zurueckziehen(auslage) $$;

-- Freigeben: jedes Vorstandsmitglied außer der Person, für die der Antrag ist, und der erfassenden Person
-- Satzung: § 7 Abs. 8
create function intern.auslage_freigeben(auslage uuid) returns void
  language plpgsql security definer set search_path = '' as $$
declare
  ich uuid := intern.eigenes_mitglied();
begin
  if ich is null or not intern.ist_vorstand() then
    raise exception 'Freigeben dürfen Vorstandsmitglieder.' using errcode = '42501';
  end if;
  perform set_config('intern.auslage', 'an', true);
  update public.auslagen a set freigegeben_am = now(), freigegeben_von = ich
   where a.id = auslage and a.freigegeben_am is null and a.abgelehnt_am is null and a.zurueckgezogen_am is null
     and ich is distinct from a.eingereicht_von_mitglied and ich is distinct from a.fuer_mitglied_id;
  if not found then
    raise exception 'Freigabe nur für einen offenen Antrag einer anderen Person (nicht für sich selbst, nicht wer erfasst hat).' using errcode = '23514';
  end if;
  perform set_config('intern.auslage', '', true);
end $$;
create function public.auslage_freigeben(auslage uuid) returns void
  language sql security invoker set search_path = '' as $$ select intern.auslage_freigeben(auslage) $$;

-- Ablehnen mit Grund: wie Freigeben; liefert den Pfad (die App löscht die Datei)
create function intern.auslage_ablehnen(auslage uuid, grund text) returns text
  language plpgsql security definer set search_path = '' as $$
declare
  ich uuid := intern.eigenes_mitglied();
  p text;
begin
  if ich is null or not intern.ist_vorstand() then
    raise exception 'Ablehnen dürfen Vorstandsmitglieder.' using errcode = '42501';
  end if;
  perform set_config('intern.auslage', 'an', true);
  update public.auslagen a set abgelehnt_am = now(), abgelehnt_von = ich, ablehnung_grund = btrim(grund)
   where a.id = auslage and a.freigegeben_am is null and a.abgelehnt_am is null and a.zurueckgezogen_am is null
     and ich is distinct from a.eingereicht_von_mitglied and ich is distinct from a.fuer_mitglied_id
  returning a.beleg_pfad into p;
  if p is null then
    raise exception 'Ablehnen nur für einen offenen Antrag einer anderen Person.' using errcode = '23514';
  end if;
  delete from public.auslage_konten k where k.auslage_id = auslage;
  perform set_config('intern.auslage', '', true);
  return p;
end $$;
create function public.auslage_ablehnen(auslage uuid, grund text) returns text
  language sql security invoker set search_path = '' as $$ select intern.auslage_ablehnen(auslage, grund) $$;

-- Erstatten: nur der Kassenwart, nur freigegebene Anträge; bucht die Ausgabe mit dem Beleg aus dem Antrag und löscht
-- die IBAN. Die Überweisung führt der Kassenwart im Online-Banking aus.
-- Satzung: § 7 Abs. 8 (Gegenpartei und Beleg der Buchung: Konzept 2.3)
create function intern.auslage_erstatten(auslage uuid, konto uuid, datum date, kategorie uuid) returns uuid
  language plpgsql security definer set search_path = '' as $$
declare
  a public.auslagen;
  name text;
  neu uuid;
begin
  if not intern.hat_amt('kassenwart') then
    raise exception 'Erstatten darf nur der Kassenwart.' using errcode = '42501';
  end if;
  select * into a from public.auslagen x where x.id = auslage for update;
  if a.id is null or a.freigegeben_am is null or a.erstattet_am is not null then
    raise exception 'Erstatten nur für freigegebene, noch nicht erstattete Anträge.' using errcode = '23514';
  end if;
  select coalesce(a.fuer_name, case when m.art = 'juristisch' then m.organisation else concat_ws(' ', m.vorname, m.nachname) end)
    into name from (select 1) e left join public.mitglieder m on m.id = a.fuer_mitglied_id;
  -- nur hier darf die Datei eines Antrags (auslagen/…) zum Beleg werden
  perform set_config('intern.auslage_beleg', a.beleg_pfad, true);
  neu := intern.buchen(datum, konto, -a.betrag, kategorie, left(name, 53) || ' (Auslagenersatz)', a.zweck,
                       jsonb_build_array(jsonb_build_object('pfad', a.beleg_pfad, 'sha256', a.beleg_sha256, 'art', a.beleg_art)));
  perform set_config('intern.auslage_beleg', '', true);
  perform set_config('intern.auslage', 'an', true);
  update public.auslagen x set erstattet_am = now(), buchung_id = neu where x.id = auslage;
  delete from public.auslage_konten k where k.auslage_id = auslage;
  perform set_config('intern.auslage', '', true);
  return neu;
end $$;
create function public.auslage_erstatten(auslage uuid, konto uuid, datum date, kategorie uuid) returns uuid
  language sql security invoker set search_path = '' as $$ select intern.auslage_erstatten(auslage, konto, datum, kategorie) $$;

revoke all on function intern.auslage_einreichen(uuid, text, date, bigint, text, text, uuid, text, text, text, text, text, text),
  intern.auslage_zurueckziehen(uuid), intern.auslage_freigeben(uuid), intern.auslage_ablehnen(uuid, text),
  intern.auslage_erstatten(uuid, uuid, date, uuid), intern.auslage_pruefen(), intern.auslage_unveraenderlich(),
  intern.auslage_konto_pruefen(), intern.auslage_konto_nicht_leeren() from public, anon;
grant execute on function intern.auslage_einreichen(uuid, text, date, bigint, text, text, uuid, text, text, text, text, text, text),
  intern.auslage_zurueckziehen(uuid), intern.auslage_freigeben(uuid), intern.auslage_ablehnen(uuid, text),
  intern.auslage_erstatten(uuid, uuid, date, uuid) to authenticated;
revoke all on function intern.auslage_pruefen(), intern.auslage_unveraenderlich(), intern.auslage_konto_pruefen(),
  intern.auslage_konto_nicht_leeren() from authenticated;
revoke all on function public.auslage_einreichen(uuid, text, date, bigint, text, text, uuid, text, text, text, text, text, text),
  public.auslage_zurueckziehen(uuid), public.auslage_freigeben(uuid), public.auslage_ablehnen(uuid, text),
  public.auslage_erstatten(uuid, uuid, date, uuid) from public, anon;
grant execute on function public.auslage_einreichen(uuid, text, date, bigint, text, text, uuid, text, text, text, text, text, text),
  public.auslage_zurueckziehen(uuid), public.auslage_freigeben(uuid), public.auslage_ablehnen(uuid, text),
  public.auslage_erstatten(uuid, uuid, date, uuid) to authenticated;

-- Belege (ADR 0019) mit Pfad auslagen/… nur über die Erstattung des Antrags (nicht per buchen oder beleg_anhaengen)
create or replace function intern.beleg_pruefen() returns trigger
  language plpgsql security definer set search_path = '' as $$
declare
  o storage.objects;
begin
  if new.pfad ~ '^auslagen/' and current_setting('intern.auslage_beleg', true) is distinct from new.pfad then
    raise exception 'Belege eines Antrags auf Auslagenersatz werden mit der Erstattung zugeordnet.' using errcode = '23514';
  end if;
  select * into o from storage.objects x where x.bucket_id = 'belege' and x.name = new.pfad;
  if o.id is null then
    raise exception 'Die Datei des Belegs fehlt im Speicher.' using errcode = '23514';
  end if;
  new.typ := o.metadata ->> 'mimetype';
  new.groesse := (o.metadata ->> 'size')::integer;
  new.hochgeladen_am := now();
  new.hochgeladen_von_mitglied := intern.eigenes_mitglied();
  new.rueckzug_grund := null;
  new.rueckzug_beantragt_am := null;
  new.rueckzug_beantragt_von := null;
  new.rueckzug_freigegeben_am := null;
  new.rueckzug_freigegeben_von := null;
  return new;
end $$;
revoke all on function intern.beleg_pruefen() from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- Rechte
-- ---------------------------------------------------------------------------------------------------------------

alter table public.auslagen enable row level security;
alter table public.auslage_konten enable row level security;
revoke all on public.auslagen, public.auslage_konten from anon, authenticated;
revoke insert, update, delete, truncate, trigger on public.auslagen, public.auslage_konten from service_role;
grant select on public.auslagen, public.auslage_konten to authenticated;
create policy auslagen_lesen on public.auslagen for select to authenticated
  using ((select intern.ist_vorstand()) or (select intern.ist_admin()));
create policy auslage_konten_lesen on public.auslage_konten for select to authenticated
  using ((select intern.hat_amt('kassenwart')));
create trigger protokoll after insert or update or delete on public.auslagen
  for each row execute function intern.protokollieren('id', 'fuer_mitglied_id');
create trigger protokoll after insert or update or delete on public.auslage_konten
  for each row execute function intern.protokollieren('auslage_id');

-- Speicher: Belege der Anträge unter auslagen/ hochladen alle Vorstandsmitglieder (mit eigenem Mitglied); löschen
-- nur unzugeordnete eigene Dateien bzw. Dateien abgelehnter oder zurückgezogener Anträge. Dateien offener Anträge löscht
-- niemand (auch nicht der Kassenwart).
create policy belege_auslage_hochladen on storage.objects for insert to authenticated
  with check (bucket_id = 'belege' and (select intern.ist_vorstand()) and (select intern.eigenes_mitglied()) is not null
              and not intern.beleg_zugeordnet(name) and intern.auslage_datei(name) = 'keiner'
              and name ~ '^auslagen/[0-9]{4}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|pdf)$');
drop policy belege_loeschen on storage.objects;
create policy belege_loeschen on storage.objects for delete to authenticated
  using (bucket_id = 'belege' and (
    -- abgebrochenes Hochladen (Kassenwart, Buchungsbelege)
    ((select intern.hat_amt('kassenwart')) and name !~ '^auslagen/' and not intern.beleg_zugeordnet(name))
    -- freigegeben zurückgezogener Beleg (ADR 0019)
    or ((select intern.hat_amt('kassenwart', 'vorsitz', 'stv_vorsitz')) and intern.beleg_zurueckgezogen(name))
    -- abgebrochenes Einreichen: eigene Datei ohne Antrag und ohne Beleg
    or (name ~ '^auslagen/' and owner_id = (select auth.uid())::text and not intern.beleg_zugeordnet(name)
        and intern.auslage_datei(name) = 'keiner')
    -- abgelehnter oder zurückgezogener Antrag
    or (name ~ '^auslagen/' and not intern.beleg_zugeordnet(name) and intern.auslage_datei_loeschbar(name))));

-- ---------------------------------------------------------------------------------------------------------------
-- Änderungsprotokoll: IBAN auch für auslage_konten nur gekürzt; Lesen nach Tabelle
-- ---------------------------------------------------------------------------------------------------------------

create or replace function intern.protokollieren() returns trigger
  language plpgsql security definer set search_path = '' as $$
declare
  vorher jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end;
  nachher jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end;
  alt_teil jsonb;
  neu_teil jsonb;
  rolle text := coalesce(nullif(current_setting('role', true), 'none'), session_user);
  schluessel text := tg_argv[0];
  mitglied_spalte text := tg_argv[1];  -- Spalte mit dem betroffenen Mitglied, falls vorhanden
begin
  if tg_op = 'DELETE' and tg_table_name = 'mitglieder' and rolle = 'authenticated'
     and vorher ->> 'status' = 'beantragt' and vorher ->> 'antrag_form' = 'online' and vorher ->> 'beschluss_am' is null then
    delete from public.audit_log l
     where (l.tabelle = 'mitglieder' and l.datensatz_id = vorher ->> 'id') or l.mitglied_id = (vorher ->> 'id')::uuid;
    insert into public.audit_log (tabelle, datensatz_id, mitglied_id, aktion, alt, neu, geaendert_von, geaendert_von_mitglied, rolle)
    values ('mitglieder', vorher ->> 'id', null, 'geloescht', null, '{"verworfen": true}'::jsonb, auth.uid(), intern.eigenes_mitglied(), rolle);
    -- Zeilen, die mit dem Antrag gelöscht werden (z. B. Online-Mandat), laufen danach durch diesen Trigger: merken
    perform set_config('intern.verworfen', vorher ->> 'id', true);
    return null;
  end if;
  -- mit einem verworfenen Online-Antrag gelöschte Zeilen (Kaskade) nicht protokollieren (B5c, ADR 0012/0017)
  if tg_op = 'DELETE' and mitglied_spalte is not null
     and vorher ->> mitglied_spalte = nullif(current_setting('intern.verworfen', true), '') then
    return null;
  end if;

  -- IBAN eines Mandats bzw. einer Auslage nur gekürzt (ADR 0017, 0020)
  if tg_table_name in ('mandat_konten', 'auslage_konten') then
    vorher := case when vorher is not null then jsonb_set(vorher, '{iban}', to_jsonb(intern.iban_kurz(vorher ->> 'iban'))) end;
    nachher := case when nachher is not null then jsonb_set(nachher, '{iban}', to_jsonb(intern.iban_kurz(nachher ->> 'iban'))) end;
  end if;

  if tg_op = 'UPDATE' then
    select jsonb_object_agg(k, vorher -> k), jsonb_object_agg(k, nachher -> k)
      into alt_teil, neu_teil
      from jsonb_object_keys(nachher) k
     where vorher -> k is distinct from nachher -> k;
    if neu_teil is null then
      return null;  -- nichts geändert
    end if;
  elsif tg_op = 'INSERT' then
    neu_teil := nachher;
  else
    alt_teil := vorher;
  end if;

  insert into public.audit_log (tabelle, datensatz_id, mitglied_id, aktion, alt, neu, geaendert_von, geaendert_von_mitglied, rolle)
  values (
    tg_table_name,
    coalesce(nachher, vorher) ->> schluessel,
    (coalesce(nachher, vorher) ->> mitglied_spalte)::uuid,
    case tg_op when 'INSERT' then 'angelegt' when 'UPDATE' then 'geaendert' else 'geloescht' end,
    alt_teil, neu_teil, auth.uid(), intern.eigenes_mitglied(), rolle
  );
  return null;
end $$;
revoke all on function intern.protokollieren() from public, anon, authenticated;

drop policy audit_log_lesen on public.audit_log;
create policy audit_log_lesen on public.audit_log for select to authenticated
  using (
    case
      when tabelle in ('verein', 'mitglieder', 'aemter', 'mindestbeitraege', 'beitraege', 'nachlaesse', 'sollstellungen', 'zahlungen',
                       'mahnungen', 'verein_intern', 'mandate', 'vorabinformationen', 'konten', 'kategorien', 'buchungen', 'belege', 'auslagen')
        then (select intern.ist_vorstand()) or (select intern.ist_admin())
      when tabelle in ('mandat_konten', 'lastschrift_laeufe', 'lastschriften', 'auslage_konten') then (select intern.hat_amt('kassenwart'))
      when tabelle = 'profile' then (select intern.hat_amt('vorsitz', 'stv_vorsitz')) or (select intern.ist_admin())
      else (select intern.ist_admin())
    end
  );
