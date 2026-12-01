-- B5a (ADR 0017): SEPA-Lastschrift – Gläubiger-ID des Vereins, Lastschrift-Mandate und Vorabinformationen.
-- Die vollständige IBAN eines Mandats liegt in einer eigenen Tabelle, die nur der Kassenwart liest (RLS schützt Zeilen,
-- nicht Spalten je Amt); der übrige Vorstand sieht Mandat, Referenz und gekürzte IBAN. Das Änderungsprotokoll hält
-- statt der IBAN nur die gekürzte Form fest. Mandate werden nicht geändert, nur beendet; eine neue Kontoverbindung ist
-- ein neues Mandat. Online-Mandate (B5c) und Lastschriftläufe (B5d) folgen. Wer was darf, folgt aus ADR 0017 (Entscheidung
-- zum Mockup B5: Mandate und IBAN nur der Kassenwart), nicht aus der Satzung.
-- Satzung: § 4 Abs. 2–3, § 5 Abs. 3

-- ---------------------------------------------------------------------------------------------------------------
-- Gläubiger-ID des Vereins
-- ---------------------------------------------------------------------------------------------------------------

-- Gläubiger-Identifikationsnummer (Deutschland): DE, zwei Prüfziffern, drei Zeichen Geschäftsbereich, 11 Ziffern; die
-- Prüfziffern (ISO 7064 Mod 97-10) gelten für die nationale Kennung mit Ländercode, ohne Geschäftsbereich.
create function intern.glaeubiger_id_gueltig(id text) returns boolean
  language plpgsql immutable set search_path = '' as $$
declare
  ziffern text := '';
  zeichen text;
begin
  if id is null or id !~ '^DE[0-9]{2}[A-Z0-9]{3}[0-9]{11}$' then
    return false;
  end if;
  foreach zeichen in array regexp_split_to_array(substr(id, 8) || 'DE00', '') loop
    ziffern := ziffern || case when zeichen ~ '[0-9]' then zeichen else (ascii(zeichen) - 55)::text end;
  end loop;
  return 98 - (ziffern::numeric % 97) = substr(id, 3, 2)::int;
end $$;
revoke all on function intern.glaeubiger_id_gueltig(text) from public, anon;
grant execute on function intern.glaeubiger_id_gueltig(text) to authenticated, service_role;

alter table public.verein_intern
  add column glaeubiger_id text check (glaeubiger_id is null or intern.glaeubiger_id_gueltig(glaeubiger_id));
comment on table public.verein_intern is 'Nicht öffentliche Vereinsdaten (genau eine Zeile): Bankverbindung (Mahnungen, Lastschrift) und Gläubiger-ID (ADR 0016, 0017).';

create or replace function intern.verein_intern_vereinheitlichen() returns trigger
  language plpgsql set search_path = '' as $$
begin
  new.iban := nullif(upper(regexp_replace(coalesce(new.iban, ''), '\s', '', 'g')), '');
  new.glaeubiger_id := nullif(upper(regexp_replace(coalesce(new.glaeubiger_id, ''), '\s', '', 'g')), '');
  return new;
end $$;
grant update (glaeubiger_id) on public.verein_intern to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- IBAN: SEPA-Raum und gekürzte Anzeige
-- ---------------------------------------------------------------------------------------------------------------

-- Länder des SEPA-Raums (Lastschrift nur dorthin)
create function intern.sepa_land(iban text) returns boolean
  language sql immutable set search_path = '' as $$
  select left(iban, 2) = any (array['AD', 'AL', 'AT', 'BE', 'BG', 'CH', 'CY', 'CZ', 'DE', 'DK', 'EE', 'ES', 'FI', 'FR', 'GB', 'GI',
    'GR', 'HR', 'HU', 'IE', 'IS', 'IT', 'LI', 'LT', 'LU', 'LV', 'MC', 'MD', 'ME', 'MK', 'MT', 'NL', 'NO', 'PL', 'PT', 'RO',
    'SE', 'SI', 'SK', 'SM', 'VA'])
$$;

-- Gekürzte IBAN für alle außer dem Kassenwart: Land und Prüfziffer, die letzten vier Stellen, dazwischen Punkte, in
-- Vierergruppen („DE12 •••• •••• •••• ••98 90“). Verrät die Kontonummer nicht, lässt Verwechslungen erkennen.
create function intern.iban_kurz(iban text) returns text
  language sql immutable set search_path = '' as $$
  select case when iban is null then null else
    btrim(regexp_replace(left(iban, 4) || repeat('•', greatest(length(iban) - 8, 0)) || right(iban, 4), '(.{4})', '\1 ', 'g'))
  end
$$;
revoke all on function intern.sepa_land(text), intern.iban_kurz(text) from public, anon;
grant execute on function intern.sepa_land(text), intern.iban_kurz(text) to authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------------------
-- Mandate
-- ---------------------------------------------------------------------------------------------------------------

-- Fortlaufende Mandatsreferenzen je Jahr (FVS-JJJJ-NNNN), nie wiederverwendet
create table intern.mandatsreferenzen (
  jahr smallint primary key,
  letzte integer not null
);
alter table intern.mandatsreferenzen enable row level security;
revoke all on intern.mandatsreferenzen from public, anon, authenticated;

create function intern.naechste_mandatsreferenz() returns text
  language plpgsql security definer set search_path = '' as $$
declare
  j smallint := extract(year from intern.heute())::smallint;
  n integer;
begin
  insert into intern.mandatsreferenzen as r (jahr, letzte) values (j, 1)
    on conflict (jahr) do update set letzte = r.letzte + 1
    returning letzte into n;
  return 'FVS-' || j || '-' || lpad(n::text, 4, '0');
end $$;
revoke all on function intern.naechste_mandatsreferenz() from public, anon, authenticated;

create table public.mandate (
  id uuid primary key default gen_random_uuid(),
  -- beim Online-Mandat (B5c) zunächst der Antrag; verschwindet mit ihm
  mitglied_id uuid not null references public.mitglieder (id) on delete cascade,
  referenz text unique check (referenz ~ '^FVS-[0-9]{4}-[0-9]{4,}$'),
  form text not null check (form in ('online', 'papier')),
  kontoinhaber text not null check (length(btrim(kontoinhaber)) between 1 and 70 and kontoinhaber !~ '[[:cntrl:]]'),
  -- nur gekürzt: Land, Prüfziffer, letzte vier Stellen, dazwischen Punkte – nie die volle IBAN (auch nicht als service_role)
  iban_kurz text not null check (iban_kurz ~ '^[A-Z]{2}[0-9]{2} [ •0-9A-Z]+$' and iban_kurz like '%••••%'
    and length(regexp_replace(iban_kurz, '[^0-9A-Z]', '', 'g')) = 8),
  erteilt_am date not null,
  -- nur Online-Mandat: Zeitpunkt, Fassung des Mandatstexts, bestätigte Erklärungen – keine IP-Adresse
  online_nachweis jsonb,
  gueltig_ab date,
  letzter_einzug date,
  beendet_am date,
  ende_grund text check (ende_grund in ('widerruf', 'mitgliedschaft', 'konto_erloschen', 'kein_mandat', 'verfallen', 'ersetzt')),
  erfasst_am timestamptz not null default now(),
  erfasst_von_mitglied uuid,
  check ((beendet_am is null) = (ende_grund is null)),
  check ((form = 'online') = (online_nachweis is not null)),
  check (form = 'online' or (referenz is not null and gueltig_ab is not null)),
  check ((referenz is null) = (gueltig_ab is null))
);
create unique index mandate_offen on public.mandate (mitglied_id) where beendet_am is null;
comment on table public.mandate is 'SEPA-Lastschriftmandat je Mitglied: Referenz, Kontoinhaber, gekürzte IBAN, Erteilung, Gültigkeit, Ende (ADR 0017). Die IBAN steht in mandat_konten (nur Kassenwart).';

create table public.mandat_konten (
  mandat_id uuid primary key references public.mandate (id) on delete cascade,
  -- aus dem Mandat (Trigger), für Protokoll und Löschung mit dem Mitglied
  mitglied_id uuid not null references public.mitglieder (id) on delete cascade,
  iban text not null check (intern.iban_gueltig(iban) and intern.sepa_land(iban))
);
comment on table public.mandat_konten is 'Vollständige IBAN eines Mandats – lesen nur der Kassenwart (ADR 0017); im Änderungsprotokoll nur gekürzt.';

-- Mandat: anlegen nur über intern.mandat_anlegen bzw. (Online-Mandat) als service_role; angemeldete Personen ändern nur
-- das Ende, einmal, nur der Kassenwart. Referenz, Erfasser und Zeitpunkte setzt die Datenbank.
create function intern.mandat_pruefen() returns trigger
  language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon') then
    if not intern.hat_amt('kassenwart') then
      raise exception 'Lastschrift-Mandate pflegt nur der Kassenwart.' using errcode = '42501';
    end if;
    if tg_op = 'INSERT' then
      raise exception 'Mandate werden über „Mandat erfassen“ angelegt.' using errcode = '42501';
    end if;
    if (new.mitglied_id, new.referenz, new.form, new.kontoinhaber, new.iban_kurz, new.erteilt_am, new.online_nachweis, new.gueltig_ab,
        new.letzter_einzug, new.erfasst_am, new.erfasst_von_mitglied)
       is distinct from (old.mitglied_id, old.referenz, old.form, old.kontoinhaber, old.iban_kurz, old.erteilt_am, old.online_nachweis,
        old.gueltig_ab, old.letzter_einzug, old.erfasst_am, old.erfasst_von_mitglied)
       or old.beendet_am is not null or new.beendet_am is null then
      raise exception 'Mandate werden nicht geändert, nur einmal beendet (neue Kontoverbindung = neues Mandat).' using errcode = '23514';
    end if;
  end if;
  if tg_op = 'UPDATE' and new.beendet_am is not null and old.beendet_am is null
     and (new.beendet_am > intern.heute() or new.beendet_am < new.erteilt_am) then
    raise exception 'Ende des Mandats nicht in der Zukunft und nicht vor der Erteilung.' using errcode = '23514';
  end if;
  if tg_op = 'INSERT' then
    if new.erteilt_am > intern.heute() then
      raise exception 'Das Mandat ist nicht in der Zukunft erteilt.' using errcode = '23514';
    end if;
    new.erfasst_am := now();
    new.erfasst_von_mitglied := intern.eigenes_mitglied();
    new.letzter_einzug := null;
    new.beendet_am := null;
    new.ende_grund := null;
  end if;
  return new;
end $$;
create trigger mandate_pruefen before insert or update on public.mandate
  for each row execute function intern.mandat_pruefen();

-- Konto eines Mandats: einheitlich schreiben, Mitglied aus dem Mandat, nie ändern
create function intern.mandat_konto_pruefen() returns trigger
  language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    raise exception 'Die Kontoverbindung eines Mandats wird nicht geändert (neues Mandat).' using errcode = '23514';
  end if;
  new.iban := upper(regexp_replace(new.iban, '\s', '', 'g'));
  select m.mitglied_id into new.mitglied_id from public.mandate m where m.id = new.mandat_id;
  -- die gekürzte IBAN am Mandat muss zu dieser IBAN passen (Anzeige für den Vorstand, Protokoll)
  if not exists (select 1 from public.mandate m where m.id = new.mandat_id and m.iban_kurz = intern.iban_kurz(new.iban)) then
    raise exception 'Gekürzte IBAN am Mandat passt nicht zur Kontoverbindung.' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger mandat_konten_pruefen before insert or update on public.mandat_konten
  for each row execute function intern.mandat_konto_pruefen();

-- ---------------------------------------------------------------------------------------------------------------
-- Vorabinformationen
-- ---------------------------------------------------------------------------------------------------------------

create table public.vorabinformationen (
  id uuid primary key default gen_random_uuid(),
  mandat_id uuid not null references public.mandate (id) on delete cascade,
  -- aus dem Mandat (Trigger), für Protokoll und Verlauf am Mitglied
  mitglied_id uuid not null references public.mitglieder (id) on delete cascade,
  betrag integer not null check (betrag > 0),
  einzugsmonat smallint not null check (einzugsmonat between 1 and 12),
  erster_einzug date,
  mitgeteilt_am date not null,
  -- mandat: auf dem Papier-Mandat; aufnahme: in der Aufnahmebestätigung (B5c); brief/email: bei Änderung (B5d)
  form text not null check (form in ('mandat', 'aufnahme', 'brief', 'email')),
  erfasst_am timestamptz not null default now(),
  erfasst_von_mitglied uuid
);
create index vorabinformationen_mandat on public.vorabinformationen (mandat_id);
comment on table public.vorabinformationen is 'Vorabinformation zur Lastschrift: Betrag und Einzugsmonat, mitgeteilt am, Form (ADR 0017); in den Lauf nur bei passender letzter Vorabinformation.';

create function intern.vorabinformation_pruefen() returns trigger
  language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon') then
    if not intern.hat_amt('kassenwart') then
      raise exception 'Vorabinformationen trägt nur der Kassenwart ein.' using errcode = '42501';
    end if;
    if tg_op = 'UPDATE' or new.form not in ('brief', 'email') then
      raise exception 'Vorabinformation per Brief oder E-Mail eintragen; ändern nicht.' using errcode = '23514';
    end if;
  end if;
  if new.mitgeteilt_am > intern.heute() then
    raise exception 'Die Vorabinformation liegt in der Zukunft.' using errcode = '23514';
  end if;
  select m.mitglied_id into new.mitglied_id from public.mandate m where m.id = new.mandat_id;
  if new.mitglied_id is null then
    raise exception 'Kein Mandat für diese Vorabinformation.' using errcode = '23514';
  end if;
  new.erfasst_am := now();
  new.erfasst_von_mitglied := intern.eigenes_mitglied();
  return new;
end $$;
create trigger vorabinformationen_pruefen before insert or update on public.vorabinformationen
  for each row execute function intern.vorabinformation_pruefen();

-- ---------------------------------------------------------------------------------------------------------------
-- Papier-Mandat erfassen (Kassenwart)
-- ---------------------------------------------------------------------------------------------------------------

-- Legt Mandat und Konto in einer Transaktion an, vergibt die Referenz, setzt die gekürzte IBAN und trägt die
-- Vorabinformation vom Formular ein: nächster Einzug (heute oder später) mit dem Betrag, den die Sollstellung dafür
-- ansetzt (gewählter Beitrag, mindestens der Mindestbeitrag zu Beginn des Beitragsjahres, Ermäßigung; bei Erlass keine).
-- Mit „ersetzen“ wird ein offenes Mandat des Mitglieds beendet (Grund „ersetzt“). security definer, weil die IBAN-Tabelle
-- keine Schreibrechte für angemeldete Personen hat – daher prüft die Funktion das Amt selbst.
-- Satzung: § 4 Abs. 2–3 und 9, § 5 Abs. 1–3
create function intern.mandat_anlegen(mitglied uuid, kontoinhaber text, iban text, erteilt_am date, ersetzen boolean)
  returns uuid
  language plpgsql security definer set search_path = '' as $$
declare
  m public.mitglieder;
  normal text := upper(regexp_replace(coalesce(iban, ''), '\s', '', 'g'));
  neu uuid;
  b public.beitraege;
  n public.nachlaesse;
  monat int;
  beginn date;
  betrag int;
begin
  if not intern.hat_amt('kassenwart') then
    raise exception 'Lastschrift-Mandate erfasst nur der Kassenwart.' using errcode = '42501';
  end if;
  select * into m from public.mitglieder x where x.id = mitglied;
  if m.id is null or m.eingetreten_am is null or (m.ausgetreten_am is not null and m.ausgetreten_am < intern.heute()) then
    raise exception 'Mandate nur für Mitglieder.' using errcode = '23514';
  end if;
  if not (intern.iban_gueltig(normal) and intern.sepa_land(normal)) then
    raise exception 'IBAN ungültig oder nicht im SEPA-Raum.' using errcode = '23514';
  end if;
  if ersetzen then
    update public.mandate x set beendet_am = intern.heute(), ende_grund = 'ersetzt'
     where x.mitglied_id = mitglied and x.beendet_am is null;
  end if;
  insert into public.mandate (mitglied_id, referenz, form, kontoinhaber, iban_kurz, erteilt_am, gueltig_ab)
  values (mitglied, intern.naechste_mandatsreferenz(), 'papier', btrim(kontoinhaber), intern.iban_kurz(normal), erteilt_am, intern.heute())
  returning id into neu;
  insert into public.mandat_konten (mandat_id, iban) values (neu, normal);
  -- nächster Einzug: im laufenden Beitragsjahr, sonst im folgenden (wie die Sollstellung)
  select * into b from public.beitraege x where x.mitglied_id = mitglied;
  monat := coalesce(b.einzugsmonat, extract(month from m.eingetreten_am)::int);
  beginn := coalesce(intern.beitragsjahr_beginn(m.eingetreten_am, intern.heute()), m.eingetreten_am);
  if intern.einzug_am(beginn, monat) < intern.heute() then
    beginn := (beginn + interval '12 months')::date;
  end if;
  select * into n from public.nachlaesse x where x.mitglied_id = mitglied and x.beitragsjahr_beginn = beginn;
  betrag := intern.sollbetrag(coalesce(b.betrag, 0), intern.mindestbeitrag_am(beginn), n.art, n.betrag);
  if betrag > 0 then
    insert into public.vorabinformationen (mandat_id, betrag, einzugsmonat, erster_einzug, mitgeteilt_am, form)
    values (neu, betrag, monat, intern.einzug_am(beginn, monat), erteilt_am, 'mandat');
  end if;
  return neu;
end $$;
revoke all on function intern.mandat_anlegen(uuid, text, text, date, boolean) from public, anon;
grant execute on function intern.mandat_anlegen(uuid, text, text, date, boolean) to authenticated;

-- Aufruf für die App (PostgREST): läuft mit den Rechten der aufrufenden Person; die Prüfung liegt in intern.
create function public.mandat_erfassen(mitglied uuid, kontoinhaber text, iban text, erteilt_am date, ersetzen boolean default false)
  returns uuid
  language sql security invoker set search_path = '' as $$
  select intern.mandat_anlegen(mitglied, kontoinhaber, iban, erteilt_am, ersetzen)
$$;
revoke all on function public.mandat_erfassen(uuid, text, text, date, boolean) from public, anon;
grant execute on function public.mandat_erfassen(uuid, text, text, date, boolean) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- Rechte
-- ---------------------------------------------------------------------------------------------------------------

alter table public.mandate enable row level security;
alter table public.mandat_konten enable row level security;
alter table public.vorabinformationen enable row level security;
revoke all on public.mandate, public.mandat_konten, public.vorabinformationen from anon, authenticated;
grant select, update (beendet_am, ende_grund) on public.mandate to authenticated;
grant select on public.mandat_konten to authenticated;
grant select, insert (mandat_id, betrag, einzugsmonat, erster_einzug, mitgeteilt_am, form) on public.vorabinformationen to authenticated;

create policy mandate_lesen on public.mandate for select to authenticated
  using ((select intern.ist_vorstand()) or (select intern.ist_admin()));
create policy mandate_beenden on public.mandate for update to authenticated
  using ((select intern.hat_amt('kassenwart'))) with check ((select intern.hat_amt('kassenwart')));
-- die vollständige IBAN: nur der Kassenwart (nicht Vorsitz, Stellvertretung, Administrator – Entscheidung zum Mockup B5)
create policy mandat_konten_lesen on public.mandat_konten for select to authenticated
  using ((select intern.hat_amt('kassenwart')));
create policy vorabinformationen_lesen on public.vorabinformationen for select to authenticated
  using ((select intern.ist_vorstand()) or (select intern.ist_admin()));
create policy vorabinformationen_eintragen on public.vorabinformationen for insert to authenticated
  with check ((select intern.hat_amt('kassenwart')));

create trigger protokoll after insert or update or delete on public.mandate
  for each row execute function intern.protokollieren('id', 'mitglied_id');
create trigger protokoll after insert or update or delete on public.mandat_konten
  for each row execute function intern.protokollieren('mandat_id', 'mitglied_id');
create trigger protokoll after insert or update or delete on public.vorabinformationen
  for each row execute function intern.protokollieren('id', 'mitglied_id');

revoke truncate, trigger on public.mandate, public.mandat_konten, public.vorabinformationen from authenticated, anon, service_role;
revoke all on function intern.mandat_pruefen(), intern.mandat_konto_pruefen(), intern.vorabinformation_pruefen() from public, anon;

-- ---------------------------------------------------------------------------------------------------------------
-- Änderungsprotokoll: nie die vollständige IBAN eines Mandats (ADR 0017); Verlauf für den Vorstand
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
    return null;
  end if;

  -- IBAN eines Mandats nur gekürzt
  if tg_table_name = 'mandat_konten' then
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
                       'mahnungen', 'verein_intern', 'mandate', 'vorabinformationen')
        then (select intern.ist_vorstand()) or (select intern.ist_admin())
      when tabelle = 'mandat_konten' then (select intern.hat_amt('kassenwart'))
      when tabelle = 'profile' then (select intern.hat_amt('vorsitz', 'stv_vorsitz')) or (select intern.ist_admin())
      else (select intern.ist_admin())
    end
  );
