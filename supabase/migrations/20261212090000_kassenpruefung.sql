-- K7a (ADR 0023): Kassenprüfung – Prüfung je Geschäftsjahr (Prüfpunkte, Ergebnis, Empfehlung zur Entlastung) und
-- Prüfvermerke an Buchungen (geprüft, Rückfrage, Antwort; nur anhängen). Nur für abgeschlossene Jahre (F42), Vermerke und
-- Prüfpunkte nur der Kassenprüfer (Amt Schriftwart, F41), Antworten nur der Kassenwart; keine Vermerke zu eigenen
-- Buchungen; Abschluss der Prüfung nur ohne offene Rückfrage, danach unveränderlich und kein Wiederöffnen des Jahres
-- (F39, F44). Lesen Vorstand und Administrator.
-- Satzung: § 7 Abs. 1 d, § 9 Abs. 1

-- ---------------------------------------------------------------------------------------------------------------
-- Tabellen
-- ---------------------------------------------------------------------------------------------------------------

create table public.kassenpruefungen (
  jahr smallint primary key check (jahr between 2000 and 2999),
  begonnen_am timestamptz not null default now(),
  -- leer erst nach der Löschung des Mitglieds (D2); beim Anlegen setzt der Trigger sie
  begonnen_von_mitglied uuid,
  punkt_bestaende timestamptz,
  punkt_belege timestamptz,
  punkt_zweckbindungen timestamptz,
  punkt_satzungszweck timestamptz,
  abgeschlossen_am timestamptz,
  abgeschlossen_von_mitglied uuid,
  ergebnis text check (ergebnis in ('ordnungsgemaess', 'mit_feststellungen', 'nicht_ordnungsgemaess')),
  feststellungen text check (feststellungen is null or (length(btrim(feststellungen)) between 1 and 2000
    and feststellungen !~ E'[\\x01-\\x09\\x0b-\\x1f\\x7f]')),
  entlastung_empfohlen boolean,
  check (num_nonnulls(abgeschlossen_am, abgeschlossen_von_mitglied, ergebnis, entlastung_empfohlen) in (0, 4)),
  check (ergebnis is null or ergebnis = 'ordnungsgemaess' or feststellungen is not null)
);
comment on table public.kassenpruefungen is 'Kassenprüfung je Geschäftsjahr: Prüfpunkte, Ergebnis, Empfehlung zur Entlastung; nach dem Abschluss unveränderlich (ADR 0023).';

create table public.pruefvermerke (
  id uuid primary key default gen_random_uuid(),
  -- Reihenfolge innerhalb einer Buchung (mehrere Vermerke in derselben Transaktion haben dieselbe Zeit)
  nr bigint generated always as identity unique,
  buchung_id uuid not null references public.buchungen (id) on delete restrict,
  art text not null check (art in ('geprueft', 'rueckfrage', 'antwort')),
  text text check (text is null or (length(btrim(text)) between 1 and 500 and text !~ '[[:cntrl:]]')),
  antwort_auf uuid references public.pruefvermerke (id) on delete restrict,
  erstellt_am timestamptz not null default now(),
  erstellt_von_mitglied uuid,
  check ((art = 'antwort') = (antwort_auf is not null)),
  check (art = 'geprueft' or text is not null)
);
create index pruefvermerke_buchung on public.pruefvermerke (buchung_id, nr);
comment on table public.pruefvermerke is 'Prüfvermerke an Buchungen: geprüft, Rückfrage (Kassenprüfer), Antwort (Kassenwart); nur anhängen (ADR 0023).';

-- Ist die Prüfung des Jahres abgeschlossen? Unabhängig von der RLS (für Trigger und Funktionen); liefert nur ja/nein.
create function intern.pruefung_abgeschlossen(j int) returns boolean
  language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.kassenpruefungen k where k.jahr = j and k.abgeschlossen_am is not null)
$$;
-- Letzter Vermerk einer Buchung (bestimmt ihren Prüfstand)
create function intern.letzter_vermerk(buchung uuid) returns public.pruefvermerke
  language sql stable security definer set search_path = '' as $$
  select v from public.pruefvermerke v where v.buchung_id = buchung order by v.nr desc limit 1
$$;
-- Zahl offener Rückfragen eines Jahres (letzter Vermerk einer Buchung ist eine Rückfrage)
create function intern.offene_rueckfragen(j int) returns int
  language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.buchungen b where b.jahr = j and (intern.letzter_vermerk(b.id)).art = 'rueckfrage'
$$;
revoke all on function intern.pruefung_abgeschlossen(int), intern.letzter_vermerk(uuid), intern.offene_rueckfragen(int)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- Trigger: anlegen prüfen, unveränderlich (auch im SQL Editor)
-- ---------------------------------------------------------------------------------------------------------------

-- Satzung: § 7 Abs. 1 d (nur abgeschlossene Jahre: F42)
create function intern.kassenpruefung_pruefen() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  new.begonnen_am := now();
  new.begonnen_von_mitglied := intern.eigenes_mitglied();
  if new.begonnen_von_mitglied is null then
    raise exception 'Prüfen nur mit eigenem Mitglied.' using errcode = '42501';
  end if;
  if not intern.jahr_gesperrt(new.jahr) then
    raise exception 'Geprüft wird nur ein abgeschlossenes Geschäftsjahr (F42).' using errcode = '23514';
  end if;
  new.punkt_bestaende := null; new.punkt_belege := null; new.punkt_zweckbindungen := null; new.punkt_satzungszweck := null;
  new.abgeschlossen_am := null; new.abgeschlossen_von_mitglied := null; new.ergebnis := null; new.feststellungen := null;
  new.entlastung_empfohlen := null;
  return new;
end $$;
create trigger kassenpruefungen_pruefen before insert on public.kassenpruefungen
  for each row execute function intern.kassenpruefung_pruefen();

create function intern.kassenpruefung_unveraenderlich() returns trigger
  language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and current_setting('intern.kassenpruefung', true) = 'an' and old.abgeschlossen_am is null
     and (new.jahr, new.begonnen_am, new.begonnen_von_mitglied) is not distinct from (old.jahr, old.begonnen_am, old.begonnen_von_mitglied) then
    return new;
  end if;
  raise exception 'Eine Kassenprüfung wird nach dem Abschluss nicht mehr geändert und nie gelöscht.' using errcode = '42501';
end $$;
create trigger kassenpruefungen_unveraenderlich before update or delete on public.kassenpruefungen
  for each row execute function intern.kassenpruefung_unveraenderlich();
create trigger kassenpruefungen_nicht_leeren before truncate on public.kassenpruefungen
  for each statement execute function intern.kassenpruefung_unveraenderlich();

-- Vermerk: Buchung eines abgeschlossenen Jahres mit offener Prüfung (F42, F44); geprüft/Rückfrage nicht zu Buchungen, die
-- den Prüfer selbst betreffen (selbst erfasst, eigener Beitrag, Erstattung einer eigenen Auslage – § 7 Abs. 8);
-- Antwort nur auf die letzte, noch offene Rückfrage der Buchung
-- Satzung: § 7 Abs. 1 d
create function intern.pruefvermerk_pruefen() returns trigger
  language plpgsql security definer set search_path = '' as $$
declare
  b public.buchungen;
  letzter public.pruefvermerke;
begin
  new.erstellt_am := now();
  new.erstellt_von_mitglied := intern.eigenes_mitglied();
  if new.erstellt_von_mitglied is null then
    raise exception 'Vermerke nur mit eigenem Mitglied.' using errcode = '42501';
  end if;
  new.text := nullif(btrim(new.text), '');
  perform pg_advisory_xact_lock(hashtext('pruefvermerk:' || coalesce(new.buchung_id::text, '')));
  select * into b from public.buchungen x where x.id = new.buchung_id;
  if b.id is null or not intern.jahr_gesperrt(b.jahr) then
    raise exception 'Vermerke nur zu Buchungen eines abgeschlossenen Geschäftsjahres (F42).' using errcode = '23514';
  end if;
  -- gegen gleichzeitiges Wiederöffnen bzw. Abschließen der Prüfung (gleiche Reihenfolge wie dort)
  perform 1 from public.jahresabschluesse a where a.jahr = b.jahr and a.wiedergeoeffnet_am is null for share;
  perform 1 from public.kassenpruefungen k where k.jahr = b.jahr for share;
  if intern.pruefung_abgeschlossen(b.jahr) then
    raise exception 'Die Kassenprüfung % ist abgeschlossen.', b.jahr using errcode = '23514';
  end if;
  letzter := intern.letzter_vermerk(b.id);
  if new.art = 'antwort' then
    if letzter.id is null or letzter.art <> 'rueckfrage' or new.antwort_auf is distinct from letzter.id then
      raise exception 'Beantworten lässt sich nur die offene Rückfrage dieser Buchung.' using errcode = '23514';
    end if;
  elsif new.erstellt_von_mitglied in (b.erfasst_von_mitglied, b.mitglied_id)
        or exists (select 1 from public.auslagen a where a.buchung_id = b.id
                    and new.erstellt_von_mitglied in (a.fuer_mitglied_id, a.eingereicht_von_mitglied)) then
    raise exception 'Eigene Buchungen prüft der Kassenprüfer nicht (Vier-Augen-Prinzip).' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger pruefvermerke_pruefen before insert on public.pruefvermerke
  for each row execute function intern.pruefvermerk_pruefen();

create function intern.pruefvermerk_unveraenderlich() returns trigger
  language plpgsql set search_path = '' as $$
begin
  raise exception 'Prüfvermerke werden nicht geändert oder gelöscht – ein neuer Vermerk ergänzt sie.' using errcode = '42501';
end $$;
create trigger pruefvermerke_unveraenderlich before update or delete on public.pruefvermerke
  for each row execute function intern.pruefvermerk_unveraenderlich();
create trigger pruefvermerke_nicht_leeren before truncate on public.pruefvermerke
  for each statement execute function intern.pruefvermerk_unveraenderlich();

-- ---------------------------------------------------------------------------------------------------------------
-- Funktionen
-- ---------------------------------------------------------------------------------------------------------------

-- Prüfung des Jahres anlegen, falls es sie noch nicht gibt
create function intern.kassenpruefung_sicherstellen(j int) returns void
  language plpgsql security definer set search_path = '' as $$
begin
  insert into public.kassenpruefungen (jahr, begonnen_von_mitglied) values (j, intern.eigenes_mitglied()) on conflict (jahr) do nothing;
end $$;

-- Vermerk „geprüft“ oder „Rückfrage“ (Kassenprüfer)
-- Satzung: § 7 Abs. 1 d
create function intern.pruefvermerk_setzen(buchung uuid, art text, text text) returns uuid
  language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  neu uuid;
begin
  if not intern.hat_amt('schriftwart') then
    raise exception 'Prüfvermerke setzt der Kassenprüfer.' using errcode = '42501';
  end if;
  if art not in ('geprueft', 'rueckfrage') then
    raise exception 'Vermerk „geprüft“ oder „Rückfrage“.' using errcode = '23514';
  end if;
  if not exists (select 1 from public.buchungen b where b.id = buchung) then
    raise exception 'Unbekannte Buchung.' using errcode = '23514';
  end if;
  perform intern.kassenpruefung_sicherstellen((select b.jahr from public.buchungen b where b.id = buchung));
  insert into public.pruefvermerke (buchung_id, art, text, erstellt_von_mitglied)
  values (buchung, art, text, intern.eigenes_mitglied())
  returning id into neu;
  return neu;
end $$;
create function public.pruefvermerk_setzen(buchung uuid, art text, text text default null) returns uuid
  language sql security invoker set search_path = '' as $$ select intern.pruefvermerk_setzen(buchung, art, text) $$;

-- Rückfrage beantworten (Kassenwart)
create function intern.rueckfrage_beantworten(rueckfrage uuid, text text) returns uuid
  language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  neu uuid;
begin
  if not intern.hat_amt('kassenwart') then
    raise exception 'Rückfragen beantwortet der Kassenwart.' using errcode = '42501';
  end if;
  insert into public.pruefvermerke (buchung_id, art, text, antwort_auf, erstellt_von_mitglied)
  values ((select v.buchung_id from public.pruefvermerke v where v.id = rueckfrage), 'antwort', text, rueckfrage, intern.eigenes_mitglied())
  returning id into neu;
  return neu;
end $$;
create function public.rueckfrage_beantworten(rueckfrage uuid, text text) returns uuid
  language sql security invoker set search_path = '' as $$ select intern.rueckfrage_beantworten(rueckfrage, text) $$;

-- Prüfpunkt abhaken oder zurücknehmen (Kassenprüfer); Zweckbindungen und Satzungszweck nach § 2 Abs. 4, § 3 Abs. 2
-- Satzung: § 2 Abs. 4, § 3 Abs. 2
create function intern.pruefpunkt_setzen(jahr int, punkt text, erledigt boolean) returns void
  language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  wert timestamptz := case when erledigt then now() end;
begin
  if not intern.hat_amt('schriftwart') then
    raise exception 'Prüfpunkte hakt der Kassenprüfer ab.' using errcode = '42501';
  end if;
  if punkt not in ('bestaende', 'belege', 'zweckbindungen', 'satzungszweck') or erledigt is null then
    raise exception 'Unbekannter Prüfpunkt.' using errcode = '23514';
  end if;
  perform intern.kassenpruefung_sicherstellen(jahr);
  perform set_config('intern.kassenpruefung', 'an', true);
  update public.kassenpruefungen k set
    punkt_bestaende = case when punkt = 'bestaende' then wert else k.punkt_bestaende end,
    punkt_belege = case when punkt = 'belege' then wert else k.punkt_belege end,
    punkt_zweckbindungen = case when punkt = 'zweckbindungen' then wert else k.punkt_zweckbindungen end,
    punkt_satzungszweck = case when punkt = 'satzungszweck' then wert else k.punkt_satzungszweck end
   where k.jahr = jahr;
  perform set_config('intern.kassenpruefung', '', true);
end $$;
create function public.pruefpunkt_setzen(jahr int, punkt text, erledigt boolean) returns void
  language sql security invoker set search_path = '' as $$ select intern.pruefpunkt_setzen(jahr, punkt, erledigt) $$;

-- Prüfung abschließen (Kassenprüfer): Jahr abgeschlossen, keine Rückfrage offen; Feststellungen Pflicht außer bei
-- „ordnungsgemäß“. Danach unveränderlich und kein Wiederöffnen des Jahres (F39, F44).
-- Satzung: § 9 Abs. 1
create function intern.pruefung_abschliessen(jahr int, ergebnis text, feststellungen text, entlastung_empfohlen boolean) returns void
  language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
begin
  if not intern.hat_amt('schriftwart') or intern.eigenes_mitglied() is null then
    raise exception 'Die Kassenprüfung schließt der Kassenprüfer ab.' using errcode = '42501';
  end if;
  perform intern.kassenpruefung_sicherstellen(jahr);
  -- Reihenfolge der Sperren wie beim Wiederöffnen: erst der Abschluss des Jahres, dann die Prüfung
  perform 1 from public.jahresabschluesse a where a.jahr = jahr and a.wiedergeoeffnet_am is null for update;
  perform 1 from public.kassenpruefungen k where k.jahr = jahr for update;
  if not intern.jahr_gesperrt(jahr) then
    raise exception 'Geprüft wird nur ein abgeschlossenes Geschäftsjahr (F42).' using errcode = '23514';
  end if;
  if intern.pruefung_abgeschlossen(jahr) then
    raise exception 'Die Kassenprüfung % ist schon abgeschlossen.', jahr using errcode = '23514';
  end if;
  if intern.offene_rueckfragen(jahr) > 0 then
    raise exception 'Erst alle Rückfragen klären.' using errcode = '23514';
  end if;
  if exists (select 1 from public.jahresabschluesse a where a.jahr = jahr and a.wiedergeoeffnet_am is null and a.oeffnen_beantragt_am is not null) then
    raise exception 'Erst den Antrag auf Wiederöffnen klären.' using errcode = '23514';
  end if;
  if ergebnis not in ('ordnungsgemaess', 'mit_feststellungen', 'nicht_ordnungsgemaess') or entlastung_empfohlen is null
     or (ergebnis <> 'ordnungsgemaess' and nullif(btrim(feststellungen), '') is null) then
    raise exception 'Bitte Ergebnis, Empfehlung und – außer bei „ordnungsgemäß“ – die Feststellungen angeben.' using errcode = '23514';
  end if;
  perform set_config('intern.kassenpruefung', 'an', true);
  update public.kassenpruefungen k set abgeschlossen_am = now(), abgeschlossen_von_mitglied = intern.eigenes_mitglied(),
         ergebnis = pruefung_abschliessen.ergebnis, feststellungen = nullif(btrim(pruefung_abschliessen.feststellungen), ''),
         entlastung_empfohlen = pruefung_abschliessen.entlastung_empfohlen
   where k.jahr = jahr;
  perform set_config('intern.kassenpruefung', '', true);
end $$;
create function public.pruefung_abschliessen(jahr int, ergebnis text, feststellungen text, entlastung_empfohlen boolean) returns void
  language sql security invoker set search_path = '' as $$ select intern.pruefung_abschliessen(jahr, ergebnis, feststellungen, entlastung_empfohlen) $$;

-- Wiederöffnen (ADR 0022) nicht mehr nach dem Abschluss der Kassenprüfung (F39, F44)
-- Satzung: § 7 Abs. 2, § 9 Abs. 1
create or replace function intern.jahr_oeffnen_beantragen(jahr int, grund text) returns void
  language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
begin
  if not intern.hat_amt('kassenwart') or intern.eigenes_mitglied() is null then
    raise exception 'Das Wiederöffnen beantragt der Kassenwart.' using errcode = '42501';
  end if;
  if jahr is distinct from intern.gesperrt_bis() then
    raise exception 'Wieder öffnen lässt sich nur das letzte abgeschlossene Geschäftsjahr.' using errcode = '23514';
  end if;
  perform 1 from public.jahresabschluesse a where a.jahr = jahr and a.wiedergeoeffnet_am is null for update;
  perform 1 from public.kassenpruefungen k where k.jahr = jahr for share;
  if intern.pruefung_abgeschlossen(jahr) then
    raise exception 'Die Kassenprüfung % ist abgeschlossen – das Jahr bleibt abgeschlossen (F39).', jahr using errcode = '23514';
  end if;
  if nullif(btrim(grund), '') is null then
    raise exception 'Bitte einen Grund angeben.' using errcode = '23514';
  end if;
  perform set_config('intern.jahresabschluss', 'an', true);
  update public.jahresabschluesse a set oeffnen_grund = btrim(grund), oeffnen_beantragt_am = now(),
         oeffnen_beantragt_von_mitglied = intern.eigenes_mitglied()
   where a.jahr = jahr and a.wiedergeoeffnet_am is null and a.oeffnen_beantragt_am is null;
  if not found then
    raise exception 'Das Wiederöffnen ist schon beantragt.' using errcode = '23514';
  end if;
  perform set_config('intern.jahresabschluss', '', true);
end $$;

-- Satzung: § 7 Abs. 2, § 9 Abs. 1
create or replace function intern.jahr_oeffnen_freigeben(jahr int) returns void
  language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  a public.jahresabschluesse;
begin
  if not intern.hat_amt('vorsitz', 'stv_vorsitz') or intern.eigenes_mitglied() is null then
    raise exception 'Das Wiederöffnen geben Vorsitz oder Stellvertretung frei.' using errcode = '42501';
  end if;
  select * into a from public.jahresabschluesse x where x.jahr = jahr and x.wiedergeoeffnet_am is null for update;
  if a.id is null or a.oeffnen_beantragt_am is null then
    raise exception 'Für dieses Jahr ist kein Wiederöffnen beantragt.' using errcode = '23514';
  end if;
  if jahr is distinct from intern.gesperrt_bis() then
    raise exception 'Wieder öffnen lässt sich nur das letzte abgeschlossene Geschäftsjahr.' using errcode = '23514';
  end if;
  perform 1 from public.kassenpruefungen k where k.jahr = jahr for share;
  if intern.pruefung_abgeschlossen(jahr) then
    raise exception 'Die Kassenprüfung % ist abgeschlossen – das Jahr bleibt abgeschlossen (F39).', jahr using errcode = '23514';
  end if;
  if a.oeffnen_beantragt_von_mitglied = intern.eigenes_mitglied() then
    raise exception 'Wer das Wiederöffnen beantragt hat, gibt es nicht selbst frei.' using errcode = '42501';
  end if;
  perform set_config('intern.jahresabschluss', 'an', true);
  update public.jahresabschluesse x set wiedergeoeffnet_am = now(), wiedergeoeffnet_von_mitglied = intern.eigenes_mitglied()
   where x.id = a.id;
  perform set_config('intern.jahresabschluss', '', true);
end $$;

revoke all on function intern.kassenpruefung_sicherstellen(int), intern.kassenpruefung_pruefen(), intern.kassenpruefung_unveraenderlich(),
  intern.pruefvermerk_pruefen(), intern.pruefvermerk_unveraenderlich() from public, anon, authenticated;
revoke all on function intern.pruefvermerk_setzen(uuid, text, text), intern.rueckfrage_beantworten(uuid, text), intern.pruefpunkt_setzen(int, text, boolean),
  intern.pruefung_abschliessen(int, text, text, boolean) from public, anon;
grant execute on function intern.pruefvermerk_setzen(uuid, text, text), intern.rueckfrage_beantworten(uuid, text), intern.pruefpunkt_setzen(int, text, boolean),
  intern.pruefung_abschliessen(int, text, text, boolean) to authenticated;
revoke all on function public.pruefvermerk_setzen(uuid, text, text), public.rueckfrage_beantworten(uuid, text), public.pruefpunkt_setzen(int, text, boolean),
  public.pruefung_abschliessen(int, text, text, boolean) from public, anon;
grant execute on function public.pruefvermerk_setzen(uuid, text, text), public.rueckfrage_beantworten(uuid, text), public.pruefpunkt_setzen(int, text, boolean),
  public.pruefung_abschliessen(int, text, text, boolean) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- Rechte
-- ---------------------------------------------------------------------------------------------------------------

alter table public.kassenpruefungen enable row level security;
alter table public.pruefvermerke enable row level security;
revoke all on public.kassenpruefungen, public.pruefvermerke from anon, authenticated;
revoke insert, update, delete, truncate, trigger on public.kassenpruefungen, public.pruefvermerke from service_role;
grant select on public.kassenpruefungen, public.pruefvermerke to authenticated;
create policy kassenpruefungen_lesen on public.kassenpruefungen for select to authenticated
  using ((select intern.ist_vorstand()) or (select intern.ist_admin()));
create policy pruefvermerke_lesen on public.pruefvermerke for select to authenticated
  using ((select intern.ist_vorstand()) or (select intern.ist_admin()));
create trigger protokoll after insert or update or delete on public.kassenpruefungen
  for each row execute function intern.protokollieren('jahr');
create trigger protokoll after insert or update or delete on public.pruefvermerke
  for each row execute function intern.protokollieren('id');

drop policy audit_log_lesen on public.audit_log;
create policy audit_log_lesen on public.audit_log for select to authenticated
  using (
    case
      when tabelle in ('verein', 'mitglieder', 'aemter', 'mindestbeitraege', 'beitraege', 'nachlaesse', 'sollstellungen', 'zahlungen',
                       'mahnungen', 'verein_intern', 'mandate', 'vorabinformationen', 'konten', 'kategorien', 'buchungen', 'belege', 'auslagen',
                       'zweckbindungen', 'zweckbindung_verwendungen', 'jahresabschluesse', 'kassenpruefungen', 'pruefvermerke')
        then (select intern.ist_vorstand()) or (select intern.ist_admin())
      when tabelle in ('mandat_konten', 'lastschrift_laeufe', 'lastschriften', 'auslage_konten') then (select intern.hat_amt('kassenwart'))
      when tabelle = 'profile' then (select intern.hat_amt('vorsitz', 'stv_vorsitz')) or (select intern.ist_admin())
      else (select intern.ist_admin())
    end
  );
