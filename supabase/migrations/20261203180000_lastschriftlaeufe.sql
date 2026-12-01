-- B5d (ADR 0017, Mockup B5 S6–S9): Lastschriftläufe je Monat – nur der Kassenwart. Ein Lauf fasst die Beiträge des
-- Monats mit gültigem Mandat und passender Vorabinformation zusammen (eine Sammellastschrift); die Datei pain.008
-- erzeugt der Browser des Kassenwarts aus diesen Zeilen. „Einzug gutgeschrieben“ trägt die Zahlungen (Art
-- „Lastschrift“) ein, eine Rücklastschrift storniert sie wieder (Beitrag wieder offen, Mahnung möglich); bei „Konto
-- erloschen“ bzw. „kein Mandat“ endet das Mandat. Keine Gebühren an Mitglieder.
-- Satzung: § 4 Abs. 3 und 5, § 5 Abs. 3

create table public.lastschrift_laeufe (
  id uuid primary key default gen_random_uuid(),
  monat date not null check (extract(day from monat) = 1),
  faellig_am date not null check (date_trunc('month', faellig_am) = monat),
  -- MsgId/PmtInfId der Datei (höchstens 35 Zeichen), gleich bei erneutem Herunterladen
  nachricht_id text not null unique check (nachricht_id ~ '^[A-Za-z0-9-]{1,35}$'),
  erstellt_am timestamptz not null default now(),
  erstellt_von_mitglied uuid,
  gutgeschrieben_am date,
  verworfen_am timestamptz,
  check (gutgeschrieben_am is null or verworfen_am is null)
);
create unique index lastschrift_laeufe_monat on public.lastschrift_laeufe (monat) where verworfen_am is null;
comment on table public.lastschrift_laeufe is 'Lastschriftlauf je Monat (Sammellastschrift, Datei pain.008 im Browser), nur Kassenwart (ADR 0017).';

create table public.lastschriften (
  id uuid primary key default gen_random_uuid(),
  lauf_id uuid not null references public.lastschrift_laeufe (id) on delete restrict,
  sollstellung_id uuid not null references public.sollstellungen (id) on delete restrict,
  mandat_id uuid not null references public.mandate (id) on delete restrict,
  mitglied_id uuid not null references public.mitglieder (id) on delete restrict,
  -- offener Betrag bei der Erstellung (Cent)
  betrag integer not null check (betrag > 0),
  end_to_end_id text not null check (end_to_end_id ~ '^[A-Za-z0-9-]{1,35}$'),
  zahlung_id uuid unique,
  rueckgabe_am date,
  -- Rückgabegrund (ISO 20022, z. B. AC04 Konto erloschen, AM04 Deckung, MD01 kein Mandat, MD06 Widerspruch)
  rueckgabe_grund text check (rueckgabe_grund ~ '^[A-Z]{2}[0-9]{2}$'),
  check ((rueckgabe_am is null) = (rueckgabe_grund is null)),
  unique (lauf_id, sollstellung_id)
);
create index lastschriften_sollstellung on public.lastschriften (sollstellung_id);
comment on table public.lastschriften is 'Einzelne Lastschrift eines Laufs: Sollstellung, Mandat, Betrag; nach dem Einzug die Zahlung, ggf. Rückgabe mit Grund (ADR 0017). Ohne IBAN.';

-- ---------------------------------------------------------------------------------------------------------------
-- Zahlungen: Art „Lastschrift“ (angekündigt in ADR 0015) – nur über „Einzug gutgeschrieben“, Storno nur als
-- Rücklastschrift
-- ---------------------------------------------------------------------------------------------------------------

alter table public.zahlungen drop constraint zahlungen_art_check;
alter table public.zahlungen add constraint zahlungen_art_check check (art in ('ueberweisung', 'bar', 'lastschrift'));
alter table public.zahlungen add column lastschrift_id uuid references public.lastschriften (id) on delete restrict;
alter table public.zahlungen add constraint zahlungen_lastschrift check ((art = 'lastschrift') = (lastschrift_id is not null));
alter table public.lastschriften add constraint lastschriften_zahlung foreign key (zahlung_id) references public.zahlungen (id) on delete restrict;

-- Steht eine Lastschrift eingereicht, aber weder gutgeschrieben noch verworfen? security definer, damit Trigger es
-- unabhängig von der RLS des Aufrufers sehen; liefert nur ja/nein.
create function intern.lastschrift_eingereicht(sollstellung uuid, mandat uuid) returns boolean
  language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.lastschriften l join public.lastschrift_laeufe la on la.id = l.lauf_id
                  where (l.sollstellung_id = sollstellung or l.mandat_id = mandat)
                    and la.gutgeschrieben_am is null and la.verworfen_am is null)
$$;
revoke all on function intern.lastschrift_eingereicht(uuid, uuid) from public, anon;
grant execute on function intern.lastschrift_eingereicht(uuid, uuid) to authenticated, service_role;

-- Satzung: § 5 Abs. 3, § 4 Abs. 5
create or replace function intern.zahlung_pruefen() returns trigger
  language plpgsql set search_path = '' as $$
declare
  s public.sollstellungen;
  bisher integer;
begin
  if current_user in ('authenticated', 'anon') and not (intern.hat_amt('vorsitz', 'stv_vorsitz', 'kassenwart') or intern.ist_admin()) then
    raise exception 'Zahlungen erfassen Kassenwart, Vorsitz, stellv. Vorsitz oder Administrator.' using errcode = '42501';
  end if;
  -- Lastschriften nur über „Einzug gutgeschrieben“ bzw. „Rücklastschrift“ (B5d)
  if current_user in ('authenticated', 'anon')
     and ((tg_op = 'INSERT' and new.art = 'lastschrift') or (tg_op = 'UPDATE' and old.lastschrift_id is not null)) then
    raise exception 'Lastschriften trägt der Lastschriftlauf ein; zurück nur als Rücklastschrift.' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' then
    if (new.sollstellung_id, new.mitglied_id, new.eingang_am, new.betrag, new.art, new.erfasst_am, new.erfasst_von_mitglied, new.lastschrift_id)
       is distinct from (old.sollstellung_id, old.mitglied_id, old.eingang_am, old.betrag, old.art, old.erfasst_am, old.erfasst_von_mitglied, old.lastschrift_id)
       or old.storniert_am is not null or new.storniert_am is null then
      raise exception 'Zahlungen werden nicht geändert, nur einmal storniert.' using errcode = '23514';
    end if;
    new.storniert_am := now();
    new.storniert_von_mitglied := intern.eigenes_mitglied();
    return new;
  end if;

  perform pg_advisory_xact_lock(hashtext('zahlung:' || new.sollstellung_id::text));
  select * into s from public.sollstellungen x where x.id = new.sollstellung_id;
  if s.id is null or s.storniert_am is not null then
    raise exception 'Keine gültige Sollstellung für diese Zahlung.' using errcode = '23514';
  end if;
  -- eingereichte Lastschrift: erst gutschreiben oder den Lauf verwerfen (sonst ließe sich der Einzug nicht buchen)
  if new.art <> 'lastschrift' and intern.lastschrift_eingereicht(new.sollstellung_id, null) then
    raise exception 'Für diesen Beitrag läuft eine Lastschrift – erst gutschreiben oder den Lauf verwerfen.' using errcode = '23514';
  end if;
  if new.eingang_am > intern.heute() then
    raise exception 'Der Eingang liegt in der Zukunft.' using errcode = '23514';
  end if;
  select coalesce(sum(z.betrag), 0) into bisher from public.zahlungen z
   where z.sollstellung_id = new.sollstellung_id and z.storniert_am is null;
  if bisher + new.betrag > s.betrag then
    raise exception 'Höchstens der offene Betrag (% Cent).', greatest(s.betrag - bisher, 0) using errcode = '23514';
  end if;
  new.mitglied_id := s.mitglied_id;
  new.erfasst_am := now();
  new.erfasst_von_mitglied := intern.eigenes_mitglied();
  new.storniert_am := null;
  new.storniert_von_mitglied := null;
  new.storno_grund := null;
  return new;
end $$;

-- Mandat nicht beenden, solange eine Lastschrift darauf noch nicht gutgeschrieben oder verworfen ist
create function intern.mandat_lauf_pruefen() returns trigger
  language plpgsql set search_path = '' as $$
begin
  if new.beendet_am is not null and old.beendet_am is null and intern.lastschrift_eingereicht(null, new.id) then
    raise exception 'Auf dieses Mandat läuft noch eine Lastschrift – erst gutschreiben oder den Lauf verwerfen.' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger mandate_lauf_pruefen before update on public.mandate
  for each row execute function intern.mandat_lauf_pruefen();

-- Sollstellung nicht stornieren, solange eine Lastschrift darauf eingereicht ist
create function intern.sollstellung_lauf_pruefen() returns trigger
  language plpgsql set search_path = '' as $$
begin
  if new.storniert_am is not null and old.storniert_am is null and intern.lastschrift_eingereicht(new.id, null) then
    raise exception 'Für diesen Beitrag läuft eine Lastschrift – erst gutschreiben oder den Lauf verwerfen.' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger sollstellungen_lauf_pruefen before update on public.sollstellungen
  for each row execute function intern.sollstellung_lauf_pruefen();

-- ---------------------------------------------------------------------------------------------------------------
-- Funktionen (nur Kassenwart; security definer im Schema intern, prüfen zuerst das Amt)
-- ---------------------------------------------------------------------------------------------------------------

-- Bankarbeitstag für SEPA-Lastschriften (TARGET2): nicht Samstag, Sonntag, Neujahr, Karfreitag, Ostermontag, 1. Mai,
-- 25. und 26. Dezember (wie bankarbeitstag in js/regeln/lastschrift.js; Ostern nach Meeus/Jones/Butcher)
create function intern.bankarbeitstag(tag date) returns boolean
  language plpgsql stable set search_path = '' as $$
declare
  j int := extract(year from tag);
  a int := j % 19; b int := j / 100; c int := j % 100; d int := b / 4; e int := b % 4;
  f int := (b + 8) / 25; g int := (b - f + 1) / 3; h int := (19 * a + b - d - g + 15) % 30;
  i int := c / 4; k int := c % 4; l int := (32 + 2 * e + 2 * i - h - k) % 7; m int := (a + 11 * h + 22 * l) / 451;
  ostern date := make_date(j, (h + l - 7 * m + 114) / 31, ((h + l - 7 * m + 114) % 31) + 1);
begin
  return extract(isodow from tag) < 6 and to_char(tag, 'MM-DD') not in ('01-01', '05-01', '12-25', '12-26')
    and tag not in (ostern - 2, ostern + 1);
end $$;

-- Lauf anlegen: Sollstellungen des Monats mit offenem Betrag, gültigem und nicht verfallenem Mandat mit IBAN und
-- passender Vorabinformation (gleicher Betrag und Einzugsmonat, mindestens 14 Tage vor dem Einzug), die noch in keinem
-- Lauf stehen. Einzug an einem Bankarbeitstag nach heute im Monat des Laufs, Verfall des Mandats zum Einzugstag; Gläubiger-ID und IBAN des Vereins nötig.
-- Satzung: § 5 Abs. 3
create function intern.lastschriftlauf_anlegen(monat date, faellig_am date) returns uuid
  language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  v public.verein_intern;
  lauf uuid;
  n int;
begin
  if not intern.hat_amt('kassenwart') then
    raise exception 'Lastschriften erstellt nur der Kassenwart.' using errcode = '42501';
  end if;
  if monat is null or faellig_am is null or extract(day from monat) <> 1 or date_trunc('month', faellig_am) <> monat or faellig_am <= intern.heute()
     or not intern.bankarbeitstag(faellig_am) then
    raise exception 'Einzug an einem Bankarbeitstag nach heute im Monat des Laufs.' using errcode = '23514';
  end if;
  select * into v from public.verein_intern where id = 1;
  if v.iban is null or v.glaeubiger_id is null then
    raise exception 'Gläubiger-ID und IBAN des Vereins fehlen.' using errcode = '23514';
  end if;
  perform pg_advisory_xact_lock(hashtext('lastschriftlauf:' || monat::text));
  if exists (select 1 from public.lastschrift_laeufe l where l.monat = lastschriftlauf_anlegen.monat and l.verworfen_am is null) then
    raise exception 'Für diesen Monat gibt es schon einen Lauf.' using errcode = '23505';
  end if;
  insert into public.lastschrift_laeufe (monat, faellig_am, nachricht_id, erstellt_von_mitglied)
  values (monat, faellig_am, 'FVS-' || to_char(monat, 'YYYYMM') || '-' || substr(md5(gen_random_uuid()::text), 1, 8), intern.eigenes_mitglied())
  returning id into lauf;
  insert into public.lastschriften (lauf_id, sollstellung_id, mandat_id, mitglied_id, betrag, end_to_end_id)
  select lauf, s.id, ma.id, s.mitglied_id, s.betrag - coalesce(z.summe, 0), ma.referenz || '-' || to_char(s.beitragsjahr_beginn, 'YYMM')
    from public.sollstellungen s
    join public.mandate ma on ma.mitglied_id = s.mitglied_id and ma.beendet_am is null and ma.gueltig_ab is not null and ma.gueltig_ab <= intern.heute()
     and (coalesce(ma.letzter_einzug, ma.gueltig_ab) + interval '36 months')::date >= faellig_am
    join public.mandat_konten k on k.mandat_id = ma.id
    left join lateral (select sum(x.betrag) as summe from public.zahlungen x where x.sollstellung_id = s.id and x.storniert_am is null) z on true
    join lateral (select vi.betrag, vi.einzugsmonat, vi.mitgeteilt_am from public.vorabinformationen vi where vi.mandat_id = ma.id
                   order by vi.mitgeteilt_am desc, vi.erfasst_am desc limit 1) vo on true
   where s.storniert_am is null and date_trunc('month', s.einzug_am) = lastschriftlauf_anlegen.monat
     and s.betrag - coalesce(z.summe, 0) > 0
     and vo.betrag = s.betrag and vo.einzugsmonat = extract(month from s.einzug_am) and vo.mitgeteilt_am + 14 <= faellig_am
     and not exists (select 1 from public.lastschriften l2 join public.lastschrift_laeufe la on la.id = l2.lauf_id
                      where l2.sollstellung_id = s.id and la.verworfen_am is null);
  get diagnostics n = row_count;
  if n = 0 then
    raise exception 'Keine Lastschrift möglich (Mandat, Vorabinformation oder offener Beitrag fehlt).' using errcode = '23514';
  end if;
  return lauf;
end $$;

-- Lauf verwerfen (Datei nicht eingereicht), nur vor „gutgeschrieben“
create function intern.lastschriftlauf_verwerfen(lauf uuid) returns void
  language plpgsql security definer set search_path = '' as $$
begin
  if not intern.hat_amt('kassenwart') then
    raise exception 'Lastschriften verwirft nur der Kassenwart.' using errcode = '42501';
  end if;
  update public.lastschrift_laeufe l set verworfen_am = now()
   where l.id = lauf and l.gutgeschrieben_am is null and l.verworfen_am is null;
  if not found then
    raise exception 'Dieser Lauf lässt sich nicht verwerfen.' using errcode = '23514';
  end if;
end $$;

-- Einzug gutgeschrieben: je Lastschrift eine Zahlung (Art „Lastschrift“) zum Tag der Gutschrift; letzter Einzug am
-- Mandat. Gutschrift frühestens am Einzugstag, nicht in der Zukunft.
-- Satzung: § 5 Abs. 3
create function intern.lastschriftlauf_gutschreiben(lauf uuid, am date) returns void
  language plpgsql security definer set search_path = '' as $$
declare
  la public.lastschrift_laeufe;
  l public.lastschriften;
  z uuid;
begin
  if not intern.hat_amt('kassenwart') then
    raise exception 'Lastschriften schreibt nur der Kassenwart gut.' using errcode = '42501';
  end if;
  select * into la from public.lastschrift_laeufe x where x.id = lauf for update;
  if am is null or la.id is null or la.gutgeschrieben_am is not null or la.verworfen_am is not null or am < la.faellig_am or am > intern.heute() then
    raise exception 'Gutschrift frühestens am Einzugstag, nicht in der Zukunft, einmal je Lauf.' using errcode = '23514';
  end if;
  for l in select * from public.lastschriften x where x.lauf_id = lauf loop
    insert into public.zahlungen (sollstellung_id, eingang_am, betrag, art, lastschrift_id)
    values (l.sollstellung_id, am, l.betrag, 'lastschrift', l.id)
    returning id into z;
    update public.lastschriften x set zahlung_id = z where x.id = l.id;
    update public.mandate m set letzter_einzug = greatest(coalesce(m.letzter_einzug, la.faellig_am), la.faellig_am) where m.id = l.mandat_id;
  end loop;
  update public.lastschrift_laeufe x set gutgeschrieben_am = am where x.id = lauf;
end $$;

-- Rücklastschrift: Zahlung stornieren (Beitrag wieder offen; keine Gebühr an das Mitglied), Rückgabe mit Grund; bei
-- AC04 (Konto erloschen) und MD01 (kein Mandat) endet das Mandat.
-- Satzung: § 4 Abs. 3 und 5, § 5 Abs. 3
create function intern.ruecklastschrift_erfassen(lastschrift uuid, am date, grund text) returns void
  language plpgsql security definer set search_path = '' as $$
declare
  l public.lastschriften;
  la public.lastschrift_laeufe;
begin
  if not intern.hat_amt('kassenwart') then
    raise exception 'Rücklastschriften erfasst nur der Kassenwart.' using errcode = '42501';
  end if;
  select * into l from public.lastschriften x where x.id = lastschrift for update;
  select * into la from public.lastschrift_laeufe x where x.id = l.lauf_id;
  if am is null or grund is null or l.id is null or l.zahlung_id is null or l.rueckgabe_am is not null or am < la.faellig_am or am > intern.heute()
     or grund !~ '^[A-Z]{2}[0-9]{2}$' then
    raise exception 'Rücklastschrift nur nach der Gutschrift, einmal, mit Datum und Grund.' using errcode = '23514';
  end if;
  update public.zahlungen z set storniert_am = now(), storno_grund = 'Rücklastschrift ' || grund where z.id = l.zahlung_id;
  update public.lastschriften x set rueckgabe_am = am, rueckgabe_grund = grund where x.id = lastschrift;
  if grund in ('AC04', 'MD01') then
    update public.mandate m set beendet_am = greatest(am, m.erteilt_am), ende_grund = case grund when 'AC04' then 'konto_erloschen' else 'kein_mandat' end
     where m.id = l.mandat_id and m.beendet_am is null;
  end if;
end $$;

revoke all on function intern.bankarbeitstag(date) from public, anon;
revoke all on function intern.lastschriftlauf_anlegen(date, date), intern.lastschriftlauf_verwerfen(uuid),
  intern.lastschriftlauf_gutschreiben(uuid, date), intern.ruecklastschrift_erfassen(uuid, date, text),
  intern.mandat_lauf_pruefen(), intern.sollstellung_lauf_pruefen() from public, anon;
grant execute on function intern.lastschriftlauf_anlegen(date, date), intern.lastschriftlauf_verwerfen(uuid),
  intern.lastschriftlauf_gutschreiben(uuid, date), intern.ruecklastschrift_erfassen(uuid, date, text) to authenticated;
revoke all on function intern.mandat_lauf_pruefen(), intern.sollstellung_lauf_pruefen() from authenticated;

-- Aufrufe für die App (PostgREST), mit den Rechten der aufrufenden Person
create function public.lastschriftlauf_anlegen(monat date, faellig_am date) returns uuid
  language sql security invoker set search_path = '' as $$ select intern.lastschriftlauf_anlegen(monat, faellig_am) $$;
create function public.lastschriftlauf_verwerfen(lauf uuid) returns void
  language sql security invoker set search_path = '' as $$ select intern.lastschriftlauf_verwerfen(lauf) $$;
create function public.lastschriftlauf_gutschreiben(lauf uuid, am date) returns void
  language sql security invoker set search_path = '' as $$ select intern.lastschriftlauf_gutschreiben(lauf, am) $$;
create function public.ruecklastschrift_erfassen(lastschrift uuid, am date, grund text) returns void
  language sql security invoker set search_path = '' as $$ select intern.ruecklastschrift_erfassen(lastschrift, am, grund) $$;
revoke all on function public.lastschriftlauf_anlegen(date, date), public.lastschriftlauf_verwerfen(uuid),
  public.lastschriftlauf_gutschreiben(uuid, date), public.ruecklastschrift_erfassen(uuid, date, text) from public, anon;
grant execute on function public.lastschriftlauf_anlegen(date, date), public.lastschriftlauf_verwerfen(uuid),
  public.lastschriftlauf_gutschreiben(uuid, date), public.ruecklastschrift_erfassen(uuid, date, text) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- Rechte: lesen nur Kassenwart; schreiben nur über die Funktionen
-- ---------------------------------------------------------------------------------------------------------------

alter table public.lastschrift_laeufe enable row level security;
alter table public.lastschriften enable row level security;
revoke all on public.lastschrift_laeufe, public.lastschriften from anon, authenticated;
grant select on public.lastschrift_laeufe, public.lastschriften to authenticated;
create policy lastschrift_laeufe_lesen on public.lastschrift_laeufe for select to authenticated using ((select intern.hat_amt('kassenwart')));
create policy lastschriften_lesen on public.lastschriften for select to authenticated using ((select intern.hat_amt('kassenwart')));
create trigger protokoll after insert or update or delete on public.lastschrift_laeufe
  for each row execute function intern.protokollieren('id');
create trigger protokoll after insert or update or delete on public.lastschriften
  for each row execute function intern.protokollieren('id', 'mitglied_id');
revoke truncate, trigger on public.lastschrift_laeufe, public.lastschriften from authenticated, anon, service_role;

drop policy audit_log_lesen on public.audit_log;
create policy audit_log_lesen on public.audit_log for select to authenticated
  using (
    case
      when tabelle in ('verein', 'mitglieder', 'aemter', 'mindestbeitraege', 'beitraege', 'nachlaesse', 'sollstellungen', 'zahlungen',
                       'mahnungen', 'verein_intern', 'mandate', 'vorabinformationen')
        then (select intern.ist_vorstand()) or (select intern.ist_admin())
      when tabelle in ('mandat_konten', 'lastschrift_laeufe', 'lastschriften') then (select intern.hat_amt('kassenwart'))
      when tabelle = 'profile' then (select intern.hat_amt('vorsitz', 'stv_vorsitz')) or (select intern.ist_admin())
      else (select intern.ist_admin())
    end
  );
