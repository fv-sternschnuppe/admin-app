-- K2a (ADR 0019): Belege zur Buchung – privater Storage-Bucket `belege` (nur JPEG und PDF, ≤ 5 MB) mit Policies je
-- Operation und Tabelle `belege` (unveränderlich, Typ und Größe aus den Metadaten der Datei, Prüfsumme). Hochladen,
-- zuordnen und nachreichen nur der Kassenwart; lesen Vorstand und Administrator. Falsche Dateien zieht der Kassenwart
-- mit Freigabe eines anderen Vorstandsmitglieds (Vorsitz, Stellvertretung) zurück.
-- Die Pflicht „Ausgabe nur mit Beleg“ schaltet K2b mit der Oberfläche ein (sonst könnte die App bis dahin keine
-- Ausgaben buchen).
-- Satzung: § 7 Abs. 2, § 9

-- ---------------------------------------------------------------------------------------------------------------
-- Bucket
-- ---------------------------------------------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('belege', 'belege', false, 5242880, array['image/jpeg', 'application/pdf'])
on conflict (id) do update set public = false, file_size_limit = 5242880, allowed_mime_types = array['image/jpeg', 'application/pdf'];

-- ---------------------------------------------------------------------------------------------------------------
-- Tabelle
-- ---------------------------------------------------------------------------------------------------------------

create table public.belege (
  id uuid primary key default gen_random_uuid(),
  buchung_id uuid not null references public.buchungen (id) on delete restrict,
  -- Objekt im Bucket: <Jahr>/<uuid>.jpg|pdf, ohne Originaldateinamen
  pfad text not null unique check (pfad ~ '^[0-9]{4}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|pdf)$'),
  typ text not null check (typ in ('image/jpeg', 'application/pdf')),
  groesse integer not null check (groesse between 1 and 5242880),
  -- Prüfsumme beim Hochladen (Browser); deckt spätere Änderungen auf
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  art text not null check (art in ('beleg', 'eigenbeleg')),
  hochgeladen_am timestamptz not null default now(),
  hochgeladen_von_mitglied uuid,
  -- Zurückziehen (Vier-Augen-Prinzip): Antrag durch den Kassenwart, Freigabe durch Vorsitz oder Stellvertretung
  rueckzug_grund text check (rueckzug_grund is null or (length(btrim(rueckzug_grund)) between 1 and 200 and rueckzug_grund !~ '[[:cntrl:]]')),
  rueckzug_beantragt_am timestamptz,
  rueckzug_beantragt_von uuid,
  rueckzug_freigegeben_am timestamptz,
  rueckzug_freigegeben_von uuid,
  check ((rueckzug_grund is null) = (rueckzug_beantragt_am is null)),
  check (rueckzug_freigegeben_am is null or rueckzug_beantragt_am is not null),
  check ((typ = 'image/jpeg') = (pfad like '%.jpg'))
);
create index belege_buchung on public.belege (buchung_id);
comment on table public.belege is 'Belege (Dateien im Bucket belege) zur Buchung, unveränderlich; Zurückziehen nur mit Freigabe (ADR 0019).';

-- Gehört eine Datei zu einem Beleg (auch zurückgezogen) bzw. ist sie freigegeben zurückgezogen? Unabhängig von der RLS des Aufrufers (für die
-- Lösch-Policy); liefert nur ja/nein.
create function intern.beleg_zugeordnet(pfad text) returns boolean
  language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.belege b where b.pfad = beleg_zugeordnet.pfad)
$$;
create function intern.beleg_zurueckgezogen(pfad text) returns boolean
  language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.belege b where b.pfad = beleg_zurueckgezogen.pfad and b.rueckzug_freigegeben_am is not null)
$$;
revoke all on function intern.beleg_zugeordnet(text), intern.beleg_zurueckgezogen(text) from public, anon;
grant execute on function intern.beleg_zugeordnet(text), intern.beleg_zurueckgezogen(text) to authenticated;

-- Beim Anlegen: Datei muss im Bucket liegen und darf noch keinem Beleg gehören; Typ und Größe aus deren Metadaten;
-- Erfasser setzt die Datenbank. Gilt für alle (auch im SQL Editor).
create function intern.beleg_pruefen() returns trigger
  language plpgsql security definer set search_path = '' as $$
declare
  o storage.objects;
begin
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
create trigger belege_pruefen before insert on public.belege
  for each row execute function intern.beleg_pruefen();

-- Unveränderlich – nur die Spalten des Zurückziehens ändern die Funktionen dafür (Kennzeichen in der Transaktion), und
-- auch dann nur in den erlaubten Übergängen (Antrag, Rücknahme, Freigabe durch eine andere Person) – so gilt das
-- Vier-Augen-Prinzip auch im SQL Editor. Kein Löschen, kein Leeren. Die Löschung nach Fristablauf und das Leeren der
-- Personen bei der Anonymisierung bekommen mit D2 eigene Wege.
create function intern.beleg_unveraenderlich() returns trigger
  language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and current_setting('intern.beleg_rueckzug', true) = 'an'
     and (new.id, new.buchung_id, new.pfad, new.typ, new.groesse, new.sha256, new.art, new.hochgeladen_am, new.hochgeladen_von_mitglied)
         is not distinct from (old.id, old.buchung_id, old.pfad, old.typ, old.groesse, old.sha256, old.art, old.hochgeladen_am, old.hochgeladen_von_mitglied)
     and (
       -- Antrag
       (old.rueckzug_beantragt_am is null and new.rueckzug_beantragt_am is not null and new.rueckzug_grund is not null
        and new.rueckzug_beantragt_von is not null and new.rueckzug_freigegeben_am is null and new.rueckzug_freigegeben_von is null)
       -- Rücknahme (nur vor der Freigabe)
       or (old.rueckzug_beantragt_am is not null and old.rueckzug_freigegeben_am is null and new.rueckzug_beantragt_am is null
           and new.rueckzug_grund is null and new.rueckzug_beantragt_von is null and new.rueckzug_freigegeben_am is null)
       -- Freigabe durch eine andere Person
       or (old.rueckzug_beantragt_am is not null and old.rueckzug_freigegeben_am is null
           and (new.rueckzug_grund, new.rueckzug_beantragt_am, new.rueckzug_beantragt_von)
               is not distinct from (old.rueckzug_grund, old.rueckzug_beantragt_am, old.rueckzug_beantragt_von)
           and new.rueckzug_freigegeben_am is not null and new.rueckzug_freigegeben_von is not null
           and new.rueckzug_freigegeben_von is distinct from old.rueckzug_beantragt_von)) then
    return new;
  end if;
  raise exception 'Belege werden nicht geändert oder gelöscht – falsche Dateien zurückziehen.' using errcode = '42501';
end $$;
create trigger belege_unveraenderlich before update or delete on public.belege
  for each row execute function intern.beleg_unveraenderlich();
create trigger belege_nicht_leeren before truncate on public.belege
  for each statement execute function intern.beleg_unveraenderlich();

-- ---------------------------------------------------------------------------------------------------------------
-- Funktionen (security definer im Schema intern, prüfen zuerst das Amt)
-- ---------------------------------------------------------------------------------------------------------------

-- Belege an eine Buchung hängen (Liste [{pfad, sha256, art}]) – ohne Amtsprüfung, nur aus den Funktionen unten
create function intern.belege_eintragen(buchung uuid, belege jsonb) returns void
  language plpgsql security definer set search_path = '' as $$
declare
  b jsonb;
begin
  if belege is null or jsonb_typeof(belege) <> 'array' or jsonb_array_length(belege) > 10 then
    raise exception 'Belege als Liste (höchstens 10).' using errcode = '23514';
  end if;
  for b in select * from jsonb_array_elements(belege) loop
    insert into public.belege (buchung_id, pfad, typ, groesse, sha256, art)
    values (buchung, b ->> 'pfad', 'application/pdf', 1, b ->> 'sha256', coalesce(b ->> 'art', 'beleg'));
  end loop;
end $$;
revoke all on function intern.belege_eintragen(uuid, jsonb) from public, anon, authenticated;

-- Buchen (K1a/K1c) mit Belegen: Buchung und Belege in einer Transaktion
-- Satzung: § 4 Abs. 5, § 7 Abs. 2
drop function public.buchen(date, uuid, bigint, uuid, text, text);
drop function intern.buchen(date, uuid, bigint, uuid, text, text);
create function intern.buchen(datum date, konto uuid, betrag bigint, kategorie uuid, gegenpartei text, text text, belege jsonb default '[]')
  returns uuid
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
  if betrag < 0 and exists (select 1 from public.kategorien x where x.id = kategorie and x.schluessel = 'mitgliedsbeitraege') then
    raise exception 'Beiträge werden nicht zurückgezahlt (§ 4 Abs. 5); Rücklastschriften bucht der Beitragslauf.' using errcode = '23514';
  end if;
  insert into public.buchungen (datum, konto_id, betrag, art, kategorie_id, gegenpartei, text)
  values (buchen.datum, konto, buchen.betrag, case when buchen.betrag > 0 then 'einnahme' else 'ausgabe' end, kategorie,
          btrim(buchen.gegenpartei), btrim(buchen.text))
  returning buchungen.id into neu;
  perform intern.belege_eintragen(neu, coalesce(buchen.belege, '[]'));
  return neu;
end $$;
create function public.buchen(datum date, konto uuid, betrag bigint, kategorie uuid, gegenpartei text, text text, belege jsonb default '[]')
  returns uuid
  language sql security invoker set search_path = '' as $$ select intern.buchen(datum, konto, betrag, kategorie, gegenpartei, text, belege) $$;

-- Beleg nachreichen (auch an Buchungen ohne Beleg aus K1, Sammelbuchungen, Gegenbuchungen)
create function intern.beleg_anhaengen(buchung uuid, pfad text, sha256 text, art text) returns uuid
  language plpgsql security definer set search_path = '' as $$
declare
  neu uuid;
begin
  if not intern.hat_amt('kassenwart') then
    raise exception 'Belege lädt nur der Kassenwart hoch.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.buchungen b where b.id = buchung) then
    raise exception 'Unbekannte Buchung.' using errcode = '23514';
  end if;
  insert into public.belege (buchung_id, pfad, typ, groesse, sha256, art)
  values (buchung, beleg_anhaengen.pfad, 'application/pdf', 1, beleg_anhaengen.sha256, coalesce(beleg_anhaengen.art, 'beleg'))
  returning id into neu;
  return neu;
end $$;
create function public.beleg_anhaengen(buchung uuid, pfad text, sha256 text, art text default 'beleg') returns uuid
  language sql security invoker set search_path = '' as $$ select intern.beleg_anhaengen(buchung, pfad, sha256, art) $$;

-- Zurückziehen beantragen (Kassenwart, mit Grund)
create function intern.beleg_rueckzug_beantragen(beleg uuid, grund text) returns void
  language plpgsql security definer set search_path = '' as $$
begin
  if not intern.hat_amt('kassenwart') then
    raise exception 'Das Zurückziehen beantragt der Kassenwart.' using errcode = '42501';
  end if;
  perform set_config('intern.beleg_rueckzug', 'an', true);
  update public.belege b set rueckzug_grund = btrim(grund), rueckzug_beantragt_am = now(), rueckzug_beantragt_von = intern.eigenes_mitglied()
   where b.id = beleg and b.rueckzug_beantragt_am is null;
  if not found then
    raise exception 'Dieser Beleg lässt sich nicht (mehr) zurückziehen.' using errcode = '23514';
  end if;
  perform set_config('intern.beleg_rueckzug', '', true);
end $$;
create function public.beleg_rueckzug_beantragen(beleg uuid, grund text) returns void
  language sql security invoker set search_path = '' as $$ select intern.beleg_rueckzug_beantragen(beleg, grund) $$;

-- Antrag zurücknehmen (Kassenwart), solange nicht freigegeben
create function intern.beleg_rueckzug_zuruecknehmen(beleg uuid) returns void
  language plpgsql security definer set search_path = '' as $$
begin
  if not intern.hat_amt('kassenwart') then
    raise exception 'Den Antrag nimmt der Kassenwart zurück.' using errcode = '42501';
  end if;
  perform set_config('intern.beleg_rueckzug', 'an', true);
  update public.belege b set rueckzug_grund = null, rueckzug_beantragt_am = null, rueckzug_beantragt_von = null
   where b.id = beleg and b.rueckzug_beantragt_am is not null and b.rueckzug_freigegeben_am is null;
  if not found then
    raise exception 'Kein offener Antrag.' using errcode = '23514';
  end if;
  perform set_config('intern.beleg_rueckzug', '', true);
end $$;
create function public.beleg_rueckzug_zuruecknehmen(beleg uuid) returns void
  language sql security invoker set search_path = '' as $$ select intern.beleg_rueckzug_zuruecknehmen(beleg) $$;

-- Zurückziehen freigeben (Vorsitz oder Stellvertretung, nicht die beantragende Person); danach löscht die App die Datei
-- über die Storage-API (Policy unten) – die Zeile bleibt als Platzhalter mit Grund
create function intern.beleg_rueckzug_freigeben(beleg uuid) returns text
  language plpgsql security definer set search_path = '' as $$
declare
  p text;
begin
  if not intern.hat_amt('vorsitz', 'stv_vorsitz') then
    raise exception 'Das Zurückziehen geben Vorsitz oder Stellvertretung frei.' using errcode = '42501';
  end if;
  perform set_config('intern.beleg_rueckzug', 'an', true);
  update public.belege b set rueckzug_freigegeben_am = now(), rueckzug_freigegeben_von = intern.eigenes_mitglied()
   where b.id = beleg and b.rueckzug_beantragt_am is not null and b.rueckzug_freigegeben_am is null
     and b.rueckzug_beantragt_von is distinct from intern.eigenes_mitglied()
  returning b.pfad into p;
  if p is null then
    raise exception 'Freigabe nur für einen offenen Antrag einer anderen Person.' using errcode = '23514';
  end if;
  perform set_config('intern.beleg_rueckzug', '', true);
  return p;
end $$;
create function public.beleg_rueckzug_freigeben(beleg uuid) returns text
  language sql security invoker set search_path = '' as $$ select intern.beleg_rueckzug_freigeben(beleg) $$;

revoke all on function intern.buchen(date, uuid, bigint, uuid, text, text, jsonb), intern.beleg_anhaengen(uuid, text, text, text),
  intern.beleg_rueckzug_beantragen(uuid, text), intern.beleg_rueckzug_zuruecknehmen(uuid), intern.beleg_rueckzug_freigeben(uuid),
  intern.beleg_pruefen(), intern.beleg_unveraenderlich() from public, anon;
grant execute on function intern.buchen(date, uuid, bigint, uuid, text, text, jsonb), intern.beleg_anhaengen(uuid, text, text, text),
  intern.beleg_rueckzug_beantragen(uuid, text), intern.beleg_rueckzug_zuruecknehmen(uuid), intern.beleg_rueckzug_freigeben(uuid) to authenticated;
revoke all on function intern.beleg_pruefen(), intern.beleg_unveraenderlich() from authenticated;
revoke all on function public.buchen(date, uuid, bigint, uuid, text, text, jsonb), public.beleg_anhaengen(uuid, text, text, text),
  public.beleg_rueckzug_beantragen(uuid, text), public.beleg_rueckzug_zuruecknehmen(uuid), public.beleg_rueckzug_freigeben(uuid) from public, anon;
grant execute on function public.buchen(date, uuid, bigint, uuid, text, text, jsonb), public.beleg_anhaengen(uuid, text, text, text),
  public.beleg_rueckzug_beantragen(uuid, text), public.beleg_rueckzug_zuruecknehmen(uuid), public.beleg_rueckzug_freigeben(uuid) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- Rechte
-- ---------------------------------------------------------------------------------------------------------------

alter table public.belege enable row level security;
revoke all on public.belege from anon, authenticated;
revoke insert, update, delete, truncate, trigger on public.belege from service_role;
grant select on public.belege to authenticated;
create policy belege_lesen on public.belege for select to authenticated
  using ((select intern.ist_vorstand()) or (select intern.ist_admin()));
create trigger protokoll after insert or update or delete on public.belege
  for each row execute function intern.protokollieren('id');

-- Storage: nur der Bucket belege; lesen Vorstand und Administrator, hochladen Kassenwart (Pfadmuster), nie ändern,
-- löschen nur unzugeordnete Dateien (Kassenwart) bzw. freigegeben zurückgezogene (Vorsitz, Stellvertretung, Kassenwart)
create policy belege_lesen on storage.objects for select to authenticated
  using (bucket_id = 'belege' and ((select intern.ist_vorstand()) or (select intern.ist_admin())));
create policy belege_hochladen on storage.objects for insert to authenticated
  with check (bucket_id = 'belege' and (select intern.hat_amt('kassenwart')) and not intern.beleg_zugeordnet(name)
              and name ~ '^[0-9]{4}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|pdf)$');
create policy belege_loeschen on storage.objects for delete to authenticated
  using (bucket_id = 'belege' and (
    ((select intern.hat_amt('kassenwart')) and not intern.beleg_zugeordnet(name))
    or ((select intern.hat_amt('kassenwart', 'vorsitz', 'stv_vorsitz')) and intern.beleg_zurueckgezogen(name))));

drop policy audit_log_lesen on public.audit_log;
create policy audit_log_lesen on public.audit_log for select to authenticated
  using (
    case
      when tabelle in ('verein', 'mitglieder', 'aemter', 'mindestbeitraege', 'beitraege', 'nachlaesse', 'sollstellungen', 'zahlungen',
                       'mahnungen', 'verein_intern', 'mandate', 'vorabinformationen', 'konten', 'kategorien', 'buchungen', 'belege')
        then (select intern.ist_vorstand()) or (select intern.ist_admin())
      when tabelle in ('mandat_konten', 'lastschrift_laeufe', 'lastschriften') then (select intern.hat_amt('kassenwart'))
      when tabelle = 'profile' then (select intern.hat_amt('vorsitz', 'stv_vorsitz')) or (select intern.ist_admin())
      else (select intern.ist_admin())
    end
  );
