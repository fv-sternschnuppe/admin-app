-- F1a (ADR 0026): Förderwünsche – Kategorie nach § 2 Abs. 2, Herkunft Kita oder Verein, Stand eingereicht → Beratung →
-- beschlossen, abgelehnt oder zurückgezogen; Beschluss am Wunsch (Sitzung mit einfacher Mehrheit der gültigen Stimmen und
-- Stichentscheid, Umlauf nur mit Zustimmung aller); abgelehnt und zurückgezogen endgültig (F55); beschlossener Betrag
-- bindet kein Geld (F54). Lesen Vorstand und Administrator, schreiben jedes Vorstandsmitglied über Funktionen (F53).
-- Satzung: § 2 Abs. 2, § 7 Abs. 5, § 7 Abs. 7

-- ---------------------------------------------------------------------------------------------------------------
-- Tabelle
-- ---------------------------------------------------------------------------------------------------------------

create table public.foerderwuensche (
  id uuid primary key default gen_random_uuid(),
  titel text not null check (length(btrim(titel)) between 1 and 80 and titel !~ '[[:cntrl:]]'),
  beschreibung text not null default '' check (length(beschreibung) <= 1000 and translate(beschreibung, E'\n', '') !~ '[[:cntrl:]]'),
  kategorie text not null check (kategorie in ('weiterleitung', 'material', 'projekt')),
  herkunft text not null check (herkunft in ('kita', 'verein')),
  eingereicht_am date not null,
  betrag_geschaetzt bigint check (betrag_geschaetzt > 0),
  stand text not null default 'eingereicht' check (stand in ('eingereicht', 'beratung', 'beschlossen', 'abgelehnt', 'zurueckgezogen')),
  beratung_am date,
  beschluss_am date,
  verfahren text check (verfahren in ('sitzung', 'umlauf')),
  ja_stimmen int check (ja_stimmen between 0 and 99),
  nein_stimmen int check (nein_stimmen between 0 and 99),
  enthaltungen int check (enthaltungen between 0 and 99),
  stichentscheid boolean,
  fundstelle text check (fundstelle is null or (length(btrim(fundstelle)) between 1 and 200 and fundstelle !~ '[[:cntrl:]]')),
  betrag_beschlossen bigint check (betrag_beschlossen > 0),
  grund text check (grund is null or (length(btrim(grund)) between 1 and 200 and grund !~ '[[:cntrl:]]')),
  entschieden_am date,
  erfasst_am timestamptz not null default now(),
  erfasst_von_mitglied uuid not null,
  entschieden_von_mitglied uuid,
  -- Beratung mit Sitzungsdatum
  check (stand <> 'beratung' or beratung_am is not null),
  check (beratung_am is null or beratung_am >= eingereicht_am),
  -- Beschluss genau bei „beschlossen“ und „abgelehnt“, vollständig; Fundstelle nur mit Beschluss
  check ((stand in ('beschlossen', 'abgelehnt')) = (num_nonnulls(beschluss_am, verfahren, ja_stimmen, nein_stimmen, enthaltungen, stichentscheid) = 6)),
  check (num_nonnulls(beschluss_am, verfahren, ja_stimmen, nein_stimmen, enthaltungen, stichentscheid) in (0, 6)),
  check (fundstelle is null or beschluss_am is not null),
  check (beschluss_am is null or beschluss_am >= eingereicht_am),
  -- Umlauf: nur Zustimmung (§ 7 Abs. 7); die Zahl prüft der Trigger
  check (verfahren is distinct from 'umlauf' or (nein_stimmen = 0 and enthaltungen = 0 and not stichentscheid and ja_stimmen >= 1)),
  -- Sitzung: es wurde abgestimmt
  check (verfahren is distinct from 'sitzung' or ja_stimmen + nein_stimmen + enthaltungen >= 1),
  check ((stand = 'beschlossen') = (betrag_beschlossen is not null)),
  check ((stand in ('abgelehnt', 'zurueckgezogen')) = (grund is not null)),
  check ((stand in ('beschlossen', 'abgelehnt', 'zurueckgezogen')) = (entschieden_am is not null and entschieden_von_mitglied is not null)),
  check (num_nonnulls(entschieden_am, entschieden_von_mitglied) in (0, 2))
);
create index foerderwuensche_stand on public.foerderwuensche (stand);
comment on column public.foerderwuensche.ja_stimmen is 'Sitzung: Stimmen für den Wunsch; Umlauf: Zustimmungen aller Vorstandsmitglieder zum Ergebnis (auch zur Ablehnung).';
comment on table public.foerderwuensche is 'Förderwünsche der Kita oder aus dem Verein mit Stand und Beschluss des Vorstands; abgelehnt und zurückgezogen endgültig (ADR 0026).';

-- ---------------------------------------------------------------------------------------------------------------
-- Regeln in der Datenbank (auch im SQL Editor)
-- ---------------------------------------------------------------------------------------------------------------

-- Zahl der Vorstandsmitglieder an einem Tag (wie bei Zweckbindungen, ADR 0021)
create function intern.vorstand_am(tag date) returns int
  language sql stable security definer set search_path = '' as $$
  select count(distinct a.mitglied_id)::int from public.aemter a where a.von <= tag and (a.bis is null or a.bis >= tag)
$$;

-- Passt der eingetragene Beschluss zum Ergebnis?
-- Satzung: § 7 Abs. 5, § 7 Abs. 7
create function intern.foerderbeschluss_pruefen(w public.foerderwuensche) returns void
  language plpgsql stable security definer set search_path = '' as $$
declare
  vorstand int := intern.vorstand_am(w.beschluss_am);
begin
  if w.beschluss_am > intern.heute() then
    raise exception 'Der Beschluss liegt in der Zukunft.' using errcode = '23514';
  end if;
  if w.verfahren = 'umlauf' then
    if w.ja_stimmen <> vorstand or w.nein_stimmen <> 0 or w.enthaltungen <> 0 or w.stichentscheid then
      raise exception 'Umlaufbeschluss nur mit Zustimmung aller Vorstandsmitglieder (§ 7 Abs. 7).' using errcode = '23514';
    end if;
  else
    if w.ja_stimmen + w.nein_stimmen + w.enthaltungen > vorstand then
      raise exception 'Mehr Stimmen als Vorstandsmitglieder.' using errcode = '23514';
    end if;
    if (w.stand = 'beschlossen') <> intern.vorstand_beschlossen(w.ja_stimmen, w.nein_stimmen, w.stichentscheid) then
      raise exception 'Das Ergebnis passt nicht zu den Stimmen: einfache Mehrheit der gültigen Stimmen, bei Gleichheit der Stichentscheid (§ 7 Abs. 5).'
        using errcode = '23514';
    end if;
  end if;
end $$;

create function intern.foerderwunsch_pruefen() returns trigger
  language plpgsql security definer set search_path = '' as $$
declare
  ich uuid := intern.eigenes_mitglied();
  offen boolean;
begin
  if tg_op = 'DELETE' then
    if old.stand <> 'eingereicht' then
      raise exception 'Löschen nur im Stand „eingereicht“ – sonst zurückziehen.' using errcode = '42501';
    end if;
    return old;
  end if;
  if ich is null then
    raise exception 'Ändern nur mit eigenem Mitglied.' using errcode = '42501';
  end if;
  new.titel := btrim(new.titel);
  new.fundstelle := nullif(btrim(new.fundstelle), '');
  new.grund := btrim(new.grund);
  if tg_op = 'INSERT' then
    new.erfasst_am := now();
    new.erfasst_von_mitglied := ich;
    if new.stand <> 'eingereicht' then
      raise exception 'Ein neuer Wunsch ist „eingereicht“.' using errcode = '23514';
    end if;
  else
    new.erfasst_am := old.erfasst_am;
    new.erfasst_von_mitglied := old.erfasst_von_mitglied;
    offen := old.stand in ('eingereicht', 'beratung');
    -- Übergänge: eingereicht → Beratung; offen → beschlossen, abgelehnt, zurückgezogen; endgültig bleibt endgültig (F55)
    if not (new.stand = old.stand or (old.stand = 'eingereicht' and new.stand = 'beratung')
            or (offen and new.stand in ('beschlossen', 'abgelehnt', 'zurueckgezogen'))) then
      raise exception 'Dieser Schritt ist nicht möglich (abgelehnt und zurückgezogen sind endgültig).' using errcode = '23514';
    end if;
    -- nach der Entscheidung sind die Angaben fest; nur Beschlussangaben ohne Ergebnis lassen sich korrigieren
    if not offen and (new.titel, new.beschreibung, new.kategorie, new.herkunft, new.eingereicht_am, new.betrag_geschaetzt, new.beratung_am,
                      new.grund, new.entschieden_von_mitglied)
                     is distinct from (old.titel, old.beschreibung, old.kategorie, old.herkunft, old.eingereicht_am, old.betrag_geschaetzt,
                      old.beratung_am, old.grund, old.entschieden_von_mitglied) then
      raise exception 'Nach der Entscheidung lassen sich nur die Beschlussangaben korrigieren.' using errcode = '23514';
    end if;
    if old.stand = 'zurueckgezogen' then
      raise exception 'Ein zurückgezogener Wunsch wird nicht mehr geändert.' using errcode = '23514';
    end if;
    -- entschieden am: Tag des Beschlusses (auch nach einer Korrektur) bzw. des Zurückziehens; wer, beim ersten Eintrag
    if offen and new.stand in ('beschlossen', 'abgelehnt', 'zurueckgezogen') then
      new.entschieden_von_mitglied := ich;
      new.entschieden_am := coalesce(new.beschluss_am, intern.heute());
    elsif new.stand in ('beschlossen', 'abgelehnt') then
      new.entschieden_am := new.beschluss_am;
    end if;
  end if;
  if new.eingereicht_am > intern.heute() then
    raise exception 'Das Eingangsdatum liegt in der Zukunft.' using errcode = '23514';
  end if;
  if new.stand in ('beschlossen', 'abgelehnt') then
    perform intern.foerderbeschluss_pruefen(new);
  end if;
  return new;
end $$;
create trigger foerderwuensche_pruefen before insert or update or delete on public.foerderwuensche
  for each row execute function intern.foerderwunsch_pruefen();

create function intern.foerderwuensche_nicht_leeren() returns trigger
  language plpgsql set search_path = '' as $$
begin
  raise exception 'Förderwünsche werden einzeln gelöscht.' using errcode = '42501';
end $$;
create trigger foerderwuensche_nicht_leeren before truncate on public.foerderwuensche
  for each statement execute function intern.foerderwuensche_nicht_leeren();

-- ---------------------------------------------------------------------------------------------------------------
-- Funktionen (jedes Vorstandsmitglied, F53)
-- ---------------------------------------------------------------------------------------------------------------

create function intern.foerderung_recht() returns void
  language plpgsql stable security definer set search_path = '' as $$
begin
  if not intern.ist_vorstand() or intern.eigenes_mitglied() is null then
    raise exception 'Förderwünsche pflegt der Vorstand.' using errcode = '42501';
  end if;
end $$;

-- Erfassen (wunsch leer) oder ändern (nur offen)
-- Satzung: § 2 Abs. 2
create function intern.foerderwunsch_speichern(wunsch uuid, titel text, beschreibung text, kategorie text, herkunft text,
  eingereicht_am date, betrag_geschaetzt bigint) returns uuid
  language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  neu uuid;
begin
  perform intern.foerderung_recht();
  if wunsch is null then
    insert into public.foerderwuensche (titel, beschreibung, kategorie, herkunft, eingereicht_am, betrag_geschaetzt, erfasst_von_mitglied)
    values (titel, coalesce(beschreibung, ''), kategorie, herkunft, eingereicht_am, betrag_geschaetzt, intern.eigenes_mitglied())
    returning id into neu;
    return neu;
  end if;
  update public.foerderwuensche w set titel = titel, beschreibung = coalesce(beschreibung, ''), kategorie = kategorie, herkunft = herkunft,
         eingereicht_am = eingereicht_am, betrag_geschaetzt = betrag_geschaetzt
   where w.id = wunsch and w.stand in ('eingereicht', 'beratung');
  if not found then
    raise exception 'Nur offene Wünsche lassen sich ändern.' using errcode = '23514';
  end if;
  return wunsch;
end $$;

-- In Beratung nehmen bzw. Sitzungsdatum ändern
create function intern.foerderwunsch_beratung(wunsch uuid, beratung_am date) returns void
  language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
begin
  perform intern.foerderung_recht();
  update public.foerderwuensche w set stand = 'beratung', beratung_am = beratung_am
   where w.id = wunsch and w.stand in ('eingereicht', 'beratung');
  if not found then
    raise exception 'Nur offene Wünsche gehen in die Beratung.' using errcode = '23514';
  end if;
end $$;

-- Beschluss eintragen (offen → beschlossen/abgelehnt) oder Beschlussangaben korrigieren (Ergebnis bleibt)
-- Satzung: § 7 Abs. 5, § 7 Abs. 7
create function intern.foerderwunsch_beschluss(wunsch uuid, ergebnis text, beschluss_am date, verfahren text, ja_stimmen int,
  nein_stimmen int, enthaltungen int, stichentscheid boolean, betrag_beschlossen bigint, fundstelle text, grund text) returns void
  language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  w public.foerderwuensche;
begin
  perform intern.foerderung_recht();
  if ergebnis not in ('beschlossen', 'abgelehnt') then
    raise exception 'Ergebnis: beschlossen oder abgelehnt.' using errcode = '23514';
  end if;
  select * into w from public.foerderwuensche x where x.id = wunsch for update;
  if w.id is null or not (w.stand in ('eingereicht', 'beratung') or w.stand = ergebnis) then
    raise exception 'Das Ergebnis eines Beschlusses lässt sich nicht ändern.' using errcode = '23514';
  end if;
  update public.foerderwuensche x set stand = ergebnis, beschluss_am = beschluss_am, verfahren = verfahren,
         ja_stimmen = ja_stimmen, nein_stimmen = coalesce(nein_stimmen, 0), enthaltungen = coalesce(enthaltungen, 0),
         stichentscheid = coalesce(stichentscheid, false),
         betrag_beschlossen = case when ergebnis = 'beschlossen' then betrag_beschlossen end,
         fundstelle = fundstelle,
         grund = case when ergebnis = 'abgelehnt' then coalesce(case when w.stand = 'abgelehnt' then w.grund end, grund) end
   where x.id = wunsch;
end $$;

-- Zurückziehen mit Grund (endgültig, F55)
create function intern.foerderwunsch_zurueckziehen(wunsch uuid, grund text) returns void
  language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
begin
  perform intern.foerderung_recht();
  update public.foerderwuensche w set stand = 'zurueckgezogen', grund = grund
   where w.id = wunsch and w.stand in ('eingereicht', 'beratung');
  if not found then
    raise exception 'Nur offene Wünsche lassen sich zurückziehen.' using errcode = '23514';
  end if;
end $$;

-- Löschen (nur „eingereicht“, Fehleingabe)
create function intern.foerderwunsch_loeschen(wunsch uuid) returns void
  language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
begin
  perform intern.foerderung_recht();
  delete from public.foerderwuensche w where w.id = wunsch;
  if not found then
    raise exception 'Diesen Wunsch gibt es nicht.' using errcode = '23514';
  end if;
end $$;

create function public.foerderwunsch_speichern(wunsch uuid, titel text, beschreibung text, kategorie text, herkunft text,
  eingereicht_am date, betrag_geschaetzt bigint default null) returns uuid
  language sql security invoker set search_path = '' as $$
  select intern.foerderwunsch_speichern(wunsch, titel, beschreibung, kategorie, herkunft, eingereicht_am, betrag_geschaetzt) $$;
create function public.foerderwunsch_beratung(wunsch uuid, beratung_am date) returns void
  language sql security invoker set search_path = '' as $$ select intern.foerderwunsch_beratung(wunsch, beratung_am) $$;
create function public.foerderwunsch_beschluss(wunsch uuid, ergebnis text, beschluss_am date, verfahren text, ja_stimmen int,
  nein_stimmen int default 0, enthaltungen int default 0, stichentscheid boolean default false, betrag_beschlossen bigint default null,
  fundstelle text default null, grund text default null) returns void
  language sql security invoker set search_path = '' as $$
  select intern.foerderwunsch_beschluss(wunsch, ergebnis, beschluss_am, verfahren, ja_stimmen, nein_stimmen, enthaltungen, stichentscheid,
    betrag_beschlossen, fundstelle, grund) $$;
create function public.foerderwunsch_zurueckziehen(wunsch uuid, grund text) returns void
  language sql security invoker set search_path = '' as $$ select intern.foerderwunsch_zurueckziehen(wunsch, grund) $$;
create function public.foerderwunsch_loeschen(wunsch uuid) returns void
  language sql security invoker set search_path = '' as $$ select intern.foerderwunsch_loeschen(wunsch) $$;

revoke all on function intern.vorstand_am(date), intern.foerderbeschluss_pruefen(public.foerderwuensche), intern.foerderwunsch_pruefen(),
  intern.foerderwuensche_nicht_leeren(), intern.foerderung_recht(),
  intern.foerderwunsch_speichern(uuid, text, text, text, text, date, bigint), intern.foerderwunsch_beratung(uuid, date),
  intern.foerderwunsch_beschluss(uuid, text, date, text, int, int, int, boolean, bigint, text, text),
  intern.foerderwunsch_zurueckziehen(uuid, text), intern.foerderwunsch_loeschen(uuid) from public, anon, authenticated;
grant execute on function intern.foerderwunsch_speichern(uuid, text, text, text, text, date, bigint), intern.foerderwunsch_beratung(uuid, date),
  intern.foerderwunsch_beschluss(uuid, text, date, text, int, int, int, boolean, bigint, text, text),
  intern.foerderwunsch_zurueckziehen(uuid, text), intern.foerderwunsch_loeschen(uuid) to authenticated;
revoke all on function public.foerderwunsch_speichern(uuid, text, text, text, text, date, bigint), public.foerderwunsch_beratung(uuid, date),
  public.foerderwunsch_beschluss(uuid, text, date, text, int, int, int, boolean, bigint, text, text),
  public.foerderwunsch_zurueckziehen(uuid, text), public.foerderwunsch_loeschen(uuid) from public, anon;
grant execute on function public.foerderwunsch_speichern(uuid, text, text, text, text, date, bigint), public.foerderwunsch_beratung(uuid, date),
  public.foerderwunsch_beschluss(uuid, text, date, text, int, int, int, boolean, bigint, text, text),
  public.foerderwunsch_zurueckziehen(uuid, text), public.foerderwunsch_loeschen(uuid) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- Rechte
-- ---------------------------------------------------------------------------------------------------------------

alter table public.foerderwuensche enable row level security;
revoke all on public.foerderwuensche from anon, authenticated;
revoke insert, update, delete, truncate, trigger on public.foerderwuensche from service_role;
grant select on public.foerderwuensche to authenticated;
create policy foerderwuensche_lesen on public.foerderwuensche for select to authenticated
  using ((select intern.ist_vorstand()) or (select intern.ist_admin()));
create trigger protokoll after insert or update or delete on public.foerderwuensche
  for each row execute function intern.protokollieren('id');

drop policy audit_log_lesen on public.audit_log;
create policy audit_log_lesen on public.audit_log for select to authenticated
  using (
    case
      when tabelle in ('verein', 'mitglieder', 'aemter', 'mindestbeitraege', 'beitraege', 'nachlaesse', 'sollstellungen', 'zahlungen',
                       'mahnungen', 'verein_intern', 'mandate', 'vorabinformationen', 'konten', 'kategorien', 'buchungen', 'belege', 'auslagen',
                       'zweckbindungen', 'zweckbindung_verwendungen', 'jahresabschluesse', 'kassenpruefungen', 'pruefvermerke',
                       'spender', 'spenden', 'steuerbescheide', 'zuwendungsbestaetigungen', 'zuwendungsbestaetigung_posten', 'foerderwuensche')
        then (select intern.ist_vorstand()) or (select intern.ist_admin())
      when tabelle in ('mandat_konten', 'lastschrift_laeufe', 'lastschriften', 'auslage_konten') then (select intern.hat_amt('kassenwart'))
      when tabelle = 'profile' then (select intern.hat_amt('vorsitz', 'stv_vorsitz')) or (select intern.ist_admin())
      else (select intern.ist_admin())
    end
  );
