-- B4a (ADR 0016): Mahnungen je Beitragsjahr und Bankverbindung des Vereins (verein_intern, vorgezogen aus B5).
-- Eine Mahnung gehört zu einer gültigen Sollstellung mit offenem Betrag, frühestens vier Wochen nach dem Einzug; ein
-- Schreiben über mehrere Beitragsjahre teilt eine schreiben_id. Nicht änderbar, Storno mit Grund. Die App versendet
-- nichts und schließt nie selbst aus – der Hinweis „Ausschluss möglich“ ist eine Regel in js/regeln/beitrag.js.
-- Satzung: § 4 Abs. 3–4, § 5 Abs. 3

create table public.mahnungen (
  id uuid primary key default gen_random_uuid(),
  schreiben_id uuid not null,
  sollstellung_id uuid not null references public.sollstellungen (id) on delete restrict,
  -- aus der Sollstellung (Trigger), nicht über die API wählbar
  mitglied_id uuid not null references public.mitglieder (id) on delete restrict,
  gemahnt_am date not null,
  form text not null check (form in ('brief', 'email')),
  frist_bis date not null,
  -- offener Betrag bei der Mahnung in Cent (Trigger, Nachweis)
  offen integer not null check (offen > 0),
  erfasst_am timestamptz not null default now(),
  erfasst_von_mitglied uuid,
  storniert_am timestamptz,
  storniert_von_mitglied uuid,
  storno_grund text check (length(btrim(storno_grund)) between 1 and 200),
  check (frist_bis > gemahnt_am),
  check ((storniert_am is null) = (storno_grund is null)),
  unique (schreiben_id, sollstellung_id)
);
create index mahnungen_sollstellung on public.mahnungen (sollstellung_id);
create index mahnungen_mitglied on public.mahnungen (mitglied_id);
comment on table public.mahnungen is 'Mahnung je Beitragsjahr (Sollstellung): Datum, Form, Frist, offener Betrag; Storno mit Grund statt Löschen (ADR 0016).';
comment on column public.mahnungen.storno_grund is 'Nur der Anlass des Stornos (z. B. „falsches Datum“) – keine Angaben zu persönlichen Umständen.';

-- Mahnung: nie für das eigene Mitglied (Vier-Augen, wie Sollstellungen) – außer beim Kassenwart; nur gegen eine gültige Sollstellung mit offenem Betrag (Sperre je Sollstellung wie bei Zahlungen),
-- frühestens vier Wochen nach dem Einzug (damit auch nach der Fälligkeit, F26), nicht in der Zukunft; alle Zeilen eines
-- Schreibens mit gleichem Mitglied, Datum, Form und Frist; danach nur einmal stornierbar.
-- Satzung: § 4 Abs. 3, § 5 Abs. 3
create function intern.mahnung_pruefen() returns trigger
  language plpgsql set search_path = '' as $$
declare
  s public.sollstellungen;
  bisher integer;
begin
  -- Rechte zuerst (die Policies prüfen erst nach dem Trigger)
  if current_user in ('authenticated', 'anon') and not (intern.hat_amt('vorsitz', 'stv_vorsitz', 'kassenwart') or intern.ist_admin()) then
    raise exception 'Mahnungen tragen Kassenwart, Vorsitz, stellv. Vorsitz oder Administrator ein.' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' then
    if (new.schreiben_id, new.sollstellung_id, new.mitglied_id, new.gemahnt_am, new.form, new.frist_bis, new.offen, new.erfasst_am, new.erfasst_von_mitglied)
       is distinct from (old.schreiben_id, old.sollstellung_id, old.mitglied_id, old.gemahnt_am, old.form, old.frist_bis, old.offen, old.erfasst_am, old.erfasst_von_mitglied)
       or old.storniert_am is not null or new.storniert_am is null then
      raise exception 'Mahnungen werden nicht geändert, nur einmal storniert.' using errcode = '23514';
    end if;
    -- die eigene Mahnung storniert ein anderes Vorstandsmitglied (sonst ließe sich „Ausschluss möglich“ verhindern) –
    -- ausgenommen der Kassenwart (Entscheidung des Vorstands); ein Administratorkonto ohne Mitglied storniert nicht
    if current_user in ('authenticated', 'anon') and not intern.hat_amt('kassenwart')
       and (intern.eigenes_mitglied() is null or old.mitglied_id = intern.eigenes_mitglied()) then
      raise exception 'Die eigene Mahnung storniert ein anderes Vorstandsmitglied.' using errcode = '42501';
    end if;
    new.storniert_am := now();
    new.storniert_von_mitglied := intern.eigenes_mitglied();
    return new;
  end if;

  -- Sollstellung und Zahlungen lesen mit den Rechten der erfassenden Person (RLS): richtig, solange jede Rolle, die
  -- mahnen darf, alle Sollstellungen und Zahlungen lesen darf – pgTAP prüft das.
  perform pg_advisory_xact_lock(hashtext('zahlung:' || new.sollstellung_id::text));
  perform pg_advisory_xact_lock(hashtext('mahnung:' || new.schreiben_id::text));
  select * into s from public.sollstellungen x where x.id = new.sollstellung_id;
  if s.id is null or s.storniert_am is not null then
    raise exception 'Keine gültige Sollstellung für diese Mahnung.' using errcode = '23514';
  end if;
  if current_user in ('authenticated', 'anon') and not intern.hat_amt('kassenwart') and s.mitglied_id = intern.eigenes_mitglied() then
    raise exception 'Die eigene Mahnung trägt ein anderes Vorstandsmitglied ein.' using errcode = '42501';
  end if;
  select coalesce(sum(z.betrag), 0) into bisher from public.zahlungen z
   where z.sollstellung_id = new.sollstellung_id and z.storniert_am is null;
  if s.betrag - bisher <= 0 then
    raise exception 'Dieser Beitrag ist nicht offen.' using errcode = '23514';
  end if;
  if new.gemahnt_am > intern.heute() then
    raise exception 'Die Mahnung liegt in der Zukunft.' using errcode = '23514';
  end if;
  if new.gemahnt_am < s.einzug_am + 28 then
    raise exception 'Mahnen frühestens vier Wochen nach dem Einzug (%).', s.einzug_am + 28 using errcode = '23514';
  end if;
  if exists (select 1 from public.mahnungen m where m.schreiben_id = new.schreiben_id
               and (m.mitglied_id, m.gemahnt_am, m.form, m.frist_bis) is distinct from (s.mitglied_id, new.gemahnt_am, new.form, new.frist_bis)) then
    raise exception 'Ein Schreiben gilt für ein Mitglied mit einem Datum, einer Form und einer Frist.' using errcode = '23514';
  end if;
  new.mitglied_id := s.mitglied_id;
  new.offen := s.betrag - bisher;
  new.erfasst_am := now();
  new.erfasst_von_mitglied := intern.eigenes_mitglied();
  new.storniert_am := null;
  new.storniert_von_mitglied := null;
  new.storno_grund := null;
  return new;
end $$;
create trigger mahnungen_pruefen before insert or update on public.mahnungen
  for each row execute function intern.mahnung_pruefen();

alter table public.mahnungen enable row level security;
-- Mitglied, offen, Erfasser und Zeitpunkte setzt der Trigger (vor der Prüfung auf „nicht null“) – nicht über die API
grant select, insert (schreiben_id, sollstellung_id, gemahnt_am, form, frist_bis), update (storniert_am, storno_grund) on public.mahnungen to authenticated;
create policy mahnungen_lesen on public.mahnungen for select to authenticated
  using ((select intern.ist_vorstand()) or (select intern.ist_admin()));
create policy mahnungen_eintragen on public.mahnungen for insert to authenticated
  with check ((select intern.hat_amt('vorsitz', 'stv_vorsitz', 'kassenwart')) or (select intern.ist_admin()));
create policy mahnungen_stornieren on public.mahnungen for update to authenticated
  using ((select intern.hat_amt('vorsitz', 'stv_vorsitz', 'kassenwart')) or (select intern.ist_admin()))
  with check ((select intern.hat_amt('vorsitz', 'stv_vorsitz', 'kassenwart')) or (select intern.ist_admin()));
create trigger protokoll after insert or update or delete on public.mahnungen
  for each row execute function intern.protokollieren('id', 'mitglied_id');

-- ---------------------------------------------------------------------------------------------------------------
-- Bankverbindung des Vereins (nicht öffentlich; vorgezogen aus B5, ADR 0016)
-- ---------------------------------------------------------------------------------------------------------------

-- IBAN prüfen: Ländercode, Prüfziffer, Länge (DE: 22 Zeichen), Modulo 97 (ISO 13616); erwartet die Schreibweise ohne
-- Leerzeichen in Großbuchstaben.
create function intern.iban_gueltig(iban text) returns boolean
  language plpgsql immutable set search_path = '' as $$
declare
  umgestellt text;
  ziffern text := '';
  zeichen text;
begin
  if iban is null or iban !~ '^[A-Z]{2}[0-9]{2}[A-Z0-9]{11,30}$' or (left(iban, 2) = 'DE' and length(iban) <> 22) then
    return false;
  end if;
  umgestellt := substr(iban, 5) || left(iban, 4);
  foreach zeichen in array regexp_split_to_array(umgestellt, '') loop
    ziffern := ziffern || case when zeichen ~ '[0-9]' then zeichen else (ascii(zeichen) - 55)::text end;
  end loop;
  return ziffern::numeric % 97 = 1;
end $$;
revoke all on function intern.iban_gueltig(text) from public, anon;
grant execute on function intern.iban_gueltig(text) to authenticated;

create table public.verein_intern (
  id smallint primary key default 1 check (id = 1),
  iban text check (iban is null or intern.iban_gueltig(iban)),
  kontoinhaber text check (length(btrim(kontoinhaber)) between 1 and 200),
  kreditinstitut text check (length(btrim(kreditinstitut)) between 1 and 200)
);
comment on table public.verein_intern is 'Nicht öffentliche Vereinsdaten (genau eine Zeile): Bankverbindung für Mahnungen; B5 ergänzt die Gläubiger-ID (ADR 0016).';
insert into public.verein_intern (id) values (1);

-- IBAN einheitlich speichern (ohne Leerzeichen, Großbuchstaben), auch bei Eingabe im SQL Editor
create function intern.verein_intern_vereinheitlichen() returns trigger
  language plpgsql set search_path = '' as $$
begin
  new.iban := nullif(upper(regexp_replace(coalesce(new.iban, ''), '\s', '', 'g')), '');
  return new;
end $$;
create trigger verein_intern_vereinheitlichen before insert or update on public.verein_intern
  for each row execute function intern.verein_intern_vereinheitlichen();
revoke all on function intern.mahnung_pruefen(), intern.verein_intern_vereinheitlichen() from public, anon;

alter table public.verein_intern enable row level security;
revoke all on public.verein_intern from anon, authenticated;
grant select, update (iban, kontoinhaber, kreditinstitut) on public.verein_intern to authenticated;
create policy verein_intern_lesen on public.verein_intern for select to authenticated
  using ((select intern.ist_vorstand()) or (select intern.ist_admin()));
create policy verein_intern_aendern on public.verein_intern for update to authenticated
  using ((select intern.hat_amt('vorsitz', 'stv_vorsitz', 'kassenwart')) or (select intern.ist_admin()))
  with check ((select intern.hat_amt('vorsitz', 'stv_vorsitz', 'kassenwart')) or (select intern.ist_admin()));
create trigger protokoll after insert or update or delete on public.verein_intern
  for each row execute function intern.protokollieren('id');

revoke truncate, trigger on public.mahnungen, public.verein_intern from authenticated, anon, service_role;

-- Verlauf: Mahnungen und interne Vereinsdaten liest der Vorstand wie Beiträge und Zahlungen
drop policy audit_log_lesen on public.audit_log;
create policy audit_log_lesen on public.audit_log for select to authenticated
  using (
    case
      when tabelle in ('verein', 'mitglieder', 'aemter', 'mindestbeitraege', 'beitraege', 'nachlaesse', 'sollstellungen', 'zahlungen',
                       'mahnungen', 'verein_intern')
        then (select intern.ist_vorstand()) or (select intern.ist_admin())
      when tabelle = 'profile' then (select intern.hat_amt('vorsitz', 'stv_vorsitz')) or (select intern.ist_admin())
      else (select intern.ist_admin())
    end
  );
