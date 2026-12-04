-- F3a (ADR 0028): Teilhabe-Fonds – Kostenübernahmen für Kinder nach § 2 Abs. 3 ohne Namen (Datum, Art, Anlass, Anzahl der
-- Kinder, Betrag); zusagen, ändern und zurückziehen jedes Vorstandsmitglied (F61); optionaler Rahmen je Jahr per Beschluss
-- als Obergrenze (F62); bezahlt nur über eine Ausgabe der Kategorie „Teilhabe (§ 2 Abs. 3)“ (Kassenwart, Zahlung an Kita
-- oder Veranstalter, F64); Nachweis per Vordruck der Kita-Leitung als Beleg (F63); Summen in der Mittelverwendung.
-- Lesen nur der Vorstand.
-- Satzung: § 2 Abs. 3, § 7 Abs. 5, § 7 Abs. 7

-- ---------------------------------------------------------------------------------------------------------------
-- Kategorie und Beleg-Art
-- ---------------------------------------------------------------------------------------------------------------

insert into public.kategorien (name, bereich, richtung, schluessel) values ('Teilhabe (§ 2 Abs. 3)', 'ideell', 'ausgabe', 'teilhabe');

alter table public.belege drop constraint belege_art_check;
alter table public.belege add constraint belege_art_check
  check (art in ('beleg', 'eigenbeleg', 'verwendungsbestaetigung', 'bestaetigung_kita'));

-- ---------------------------------------------------------------------------------------------------------------
-- Tabellen
-- ---------------------------------------------------------------------------------------------------------------

create table public.kostenuebernahmen (
  id uuid primary key default gen_random_uuid(),
  datum date not null,
  art text not null check (art in ('ausflug', 'projekt', 'bildungsangebot')),
  -- was ermöglicht wird – keine Namen, keine Gruppe (Konzept 3.5)
  anlass text not null check (length(btrim(anlass)) between 1 and 80 and anlass !~ '[[:cntrl:]]'),
  kinder int not null check (kinder between 1 and 99),
  betrag bigint not null check (betrag > 0),
  umfang text not null check (umfang in ('ganz', 'teilweise')),
  angefragt_am date,
  stand text not null default 'zugesagt' check (stand in ('zugesagt', 'bezahlt', 'zurueckgezogen')),
  zugesagt_am timestamptz not null default now(),
  zugesagt_von_mitglied uuid not null,
  buchung_id uuid references public.buchungen (id) on delete restrict,
  bezahlt_am timestamptz,
  bezahlt_von_mitglied uuid,
  loesung_grund text check (loesung_grund is null or (length(btrim(loesung_grund)) between 1 and 200 and loesung_grund !~ '[[:cntrl:]]')),
  zurueckgezogen_am timestamptz,
  zurueckgezogen_von_mitglied uuid,
  grund text check (grund is null or (length(btrim(grund)) between 1 and 200 and grund !~ '[[:cntrl:]]')),
  check ((stand = 'bezahlt') = (buchung_id is not null and bezahlt_am is not null and bezahlt_von_mitglied is not null)),
  check (num_nonnulls(buchung_id, bezahlt_am, bezahlt_von_mitglied) in (0, 3)),
  check ((stand = 'zurueckgezogen') = (num_nonnulls(zurueckgezogen_am, zurueckgezogen_von_mitglied, grund) = 3)),
  check (num_nonnulls(zurueckgezogen_am, zurueckgezogen_von_mitglied, grund) in (0, 3)),
  check (angefragt_am is null or angefragt_am <= datum + 366)
);
create index kostenuebernahmen_datum on public.kostenuebernahmen (datum);
create index kostenuebernahmen_buchung on public.kostenuebernahmen (buchung_id);
comment on table public.kostenuebernahmen is 'Teilhabe (§ 2 Abs. 3): Kostenübernahmen ohne Namen von Kindern oder Familien (ADR 0028).';

create table public.teilhabe_rahmen (
  id uuid primary key default gen_random_uuid(),
  jahr smallint not null check (jahr between 2000 and 2100),
  betrag bigint not null check (betrag > 0),
  beschluss_am date not null,
  verfahren text not null check (verfahren in ('sitzung', 'umlauf')),
  ja_stimmen int not null check (ja_stimmen between 0 and 99),
  nein_stimmen int not null check (nein_stimmen between 0 and 99),
  enthaltungen int not null check (enthaltungen between 0 and 99),
  stichentscheid boolean not null,
  fundstelle text check (fundstelle is null or (length(btrim(fundstelle)) between 1 and 200 and fundstelle !~ '[[:cntrl:]]')),
  erfasst_am timestamptz not null default now(),
  erfasst_von_mitglied uuid not null,
  check (verfahren <> 'umlauf' or (nein_stimmen = 0 and enthaltungen = 0 and not stichentscheid and ja_stimmen >= 1)),
  check (verfahren <> 'sitzung' or ja_stimmen + nein_stimmen + enthaltungen >= 1)
);
create index teilhabe_rahmen_jahr on public.teilhabe_rahmen (jahr);
comment on table public.teilhabe_rahmen is 'Beschlüsse über den optionalen Rahmen des Teilhabe-Fonds je Jahr; die Summe ist die Obergrenze (F62, ADR 0028).';

-- ---------------------------------------------------------------------------------------------------------------
-- Rechnen
-- ---------------------------------------------------------------------------------------------------------------

-- Rahmen eines Jahres (null = kein Rahmen) und Summe der nicht zurückgezogenen Kostenübernahmen
create function intern.teilhabe_rahmen_summe(j int) returns bigint
  language sql stable security definer set search_path = '' as $$
  select sum(r.betrag)::bigint from public.teilhabe_rahmen r where r.jahr = j
$$;
create function intern.teilhabe_zugesagt(j int, ohne uuid default null) returns bigint
  language sql stable security definer set search_path = '' as $$
  select coalesce(sum(k.betrag), 0)::bigint from public.kostenuebernahmen k
   where extract(year from k.datum) = j and k.stand <> 'zurueckgezogen' and k.id is distinct from ohne
$$;

-- Zusage nicht über den Rahmen (falls einer beschlossen ist); Sperre je Jahr gegen gleichzeitiges Zusagen
-- Satzung: § 2 Abs. 3, § 7 Abs. 5
create function intern.teilhabe_im_rahmen(j int, ohne uuid, betrag bigint) returns void
  language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  rahmen bigint;
begin
  perform pg_advisory_xact_lock(hashtext('teilhabe'), j);
  rahmen := intern.teilhabe_rahmen_summe(j);
  if rahmen is not null and intern.teilhabe_zugesagt(j, ohne) + betrag > rahmen then
    raise exception 'Der Rahmen % ist überschritten – mehr nur mit einem Beschluss zur Erhöhung.', j using errcode = '23514';
  end if;
end $$;

-- ---------------------------------------------------------------------------------------------------------------
-- Kostenübernahmen: Prüfung (auch im SQL Editor)
-- ---------------------------------------------------------------------------------------------------------------

create function intern.kostenuebernahme_pruefen() returns trigger
  language plpgsql security definer set search_path = '' as $$
declare
  ich uuid := intern.eigenes_mitglied();
  angaben_geaendert boolean;
  b public.buchungen;
  k public.kategorien;
begin
  if tg_op = 'DELETE' then
    raise exception 'Kostenübernahmen werden nicht gelöscht – zurückziehen mit Grund.' using errcode = '42501';
  end if;
  if ich is null then
    raise exception 'Ändern nur mit eigenem Mitglied.' using errcode = '42501';
  end if;
  new.anlass := btrim(new.anlass);
  new.grund := btrim(new.grund);
  new.loesung_grund := btrim(new.loesung_grund);
  if tg_op = 'INSERT' then
    new.zugesagt_am := now();
    new.zugesagt_von_mitglied := ich;
    if new.stand <> 'zugesagt' or num_nonnulls(new.buchung_id, new.bezahlt_am, new.zurueckgezogen_am, new.loesung_grund) > 0 then
      raise exception 'Eine neue Kostenübernahme ist „zugesagt“.' using errcode = '23514';
    end if;
    angaben_geaendert := true;
  else
    if (new.id, new.zugesagt_am, new.zugesagt_von_mitglied) is distinct from (old.id, old.zugesagt_am, old.zugesagt_von_mitglied) then
      raise exception 'Wer wann zugesagt hat, bleibt fest.' using errcode = '23514';
    end if;
    if old.stand = 'zurueckgezogen' then
      raise exception 'Eine zurückgezogene Kostenübernahme wird nicht mehr geändert.' using errcode = '23514';
    end if;
    angaben_geaendert := (new.datum, new.art, new.anlass, new.kinder, new.betrag, new.umfang, new.angefragt_am)
                         is distinct from (old.datum, old.art, old.anlass, old.kinder, old.betrag, old.umfang, old.angefragt_am);
    if angaben_geaendert and (old.stand <> 'zugesagt' or new.stand <> 'zugesagt') then
      raise exception 'Die Angaben lassen sich nur ändern, solange nichts bezahlt ist.' using errcode = '23514';
    end if;
    if angaben_geaendert and intern.jahr_gesperrt(extract(year from old.datum)::int) then
      raise exception 'Das Geschäftsjahr % ist abgeschlossen.', extract(year from old.datum) using errcode = '23514';
    end if;
    -- Übergänge: zugesagt → bezahlt → (gelöst) zugesagt; zugesagt → zurückgezogen (endgültig)
    if new.stand = 'bezahlt' and old.stand = 'zugesagt' then
      select * into b from public.buchungen x where x.id = new.buchung_id for update;
      select * into k from public.kategorien x where x.id = b.kategorie_id;
      if b.id is null or b.art <> 'ausgabe' or exists (select 1 from public.buchungen s where s.storno_von = b.id) then
        raise exception 'Bezahlt wird mit einer nicht stornierten Ausgabe.' using errcode = '23514';
      end if;
      if k.schluessel is distinct from 'teilhabe' then
        raise exception 'Nur eine Ausgabe der Kategorie „Teilhabe (§ 2 Abs. 3)“ – gezahlt wird an die Kita oder den Veranstalter.'
          using errcode = '23514';
      end if;
      if intern.jahr_gesperrt(b.jahr) then
        raise exception 'Das Geschäftsjahr dieser Ausgabe ist abgeschlossen.' using errcode = '23514';
      end if;
      if new.betrag > -b.betrag - coalesce((select sum(x.betrag) from public.kostenuebernahmen x
                                              where x.buchung_id = b.id and x.stand = 'bezahlt' and x.id <> new.id), 0) then
        raise exception 'Höchstens der noch keiner Kostenübernahme zugeordnete Teil der Ausgabe.' using errcode = '23514';
      end if;
      new.bezahlt_am := now(); new.bezahlt_von_mitglied := ich; new.loesung_grund := null;
    elsif new.stand = 'zugesagt' and old.stand = 'bezahlt' then
      if new.loesung_grund is null then
        raise exception 'Bitte einen Grund angeben.' using errcode = '23514';
      end if;
      if intern.jahr_gesperrt((select x.jahr from public.buchungen x where x.id = old.buchung_id)) then
        raise exception 'Das Geschäftsjahr dieser Ausgabe ist abgeschlossen.' using errcode = '23514';
      end if;
      new.buchung_id := null; new.bezahlt_am := null; new.bezahlt_von_mitglied := null;
    elsif new.stand = 'zurueckgezogen' and old.stand = 'zugesagt' then
      if new.grund is null then
        raise exception 'Bitte einen Grund angeben.' using errcode = '23514';
      end if;
      if intern.jahr_gesperrt(extract(year from old.datum)::int) then
        raise exception 'Das Geschäftsjahr % ist abgeschlossen.', extract(year from old.datum) using errcode = '23514';
      end if;
      new.zurueckgezogen_am := now(); new.zurueckgezogen_von_mitglied := ich;
    elsif new.stand <> old.stand then
      raise exception 'Dieser Schritt ist nicht möglich (bezahlt erst lösen, zurückgezogen ist endgültig).' using errcode = '23514';
    elsif (new.buchung_id, new.bezahlt_am, new.bezahlt_von_mitglied, new.loesung_grund, new.zurueckgezogen_am,
           new.zurueckgezogen_von_mitglied, new.grund)
          is distinct from (old.buchung_id, old.bezahlt_am, old.bezahlt_von_mitglied, old.loesung_grund, old.zurueckgezogen_am,
           old.zurueckgezogen_von_mitglied, old.grund) then
      raise exception 'Zahlung und Rückzug ändern sich nur mit diesen Schritten.' using errcode = '23514';
    end if;
  end if;
  if angaben_geaendert then
    if intern.jahr_gesperrt(extract(year from new.datum)::int) then
      raise exception 'Das Geschäftsjahr % ist abgeschlossen.', extract(year from new.datum) using errcode = '23514';
    end if;
    if new.angefragt_am > intern.heute() then
      raise exception 'Die Anfrage der Kita liegt in der Zukunft.' using errcode = '23514';
    end if;
    perform intern.teilhabe_im_rahmen(extract(year from new.datum)::int, new.id, new.betrag);
  end if;
  return new;
end $$;
create trigger kostenuebernahmen_pruefen before insert or update or delete on public.kostenuebernahmen
  for each row execute function intern.kostenuebernahme_pruefen();

create function intern.teilhabe_nicht_leeren() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  raise exception 'Teilhabe-Fonds: nichts löschen oder leeren.' using errcode = '42501';
end $$;
create trigger kostenuebernahmen_nicht_leeren before truncate on public.kostenuebernahmen
  for each statement execute function intern.teilhabe_nicht_leeren();

-- Storno einer Ausgabe erst nach dem Lösen; Teilhabe-Ausgaben gehören zu keinem Projekt
create function intern.storno_teilhabe_pruefen() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.kostenuebernahmen k where k.buchung_id = new.storno_von and k.stand = 'bezahlt') then
    raise exception 'Diese Ausgabe bezahlt eine Kostenübernahme (Teilhabe) – erst die Zahlung lösen.' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger buchungen_teilhabe before insert on public.buchungen
  for each row when (new.storno_von is not null) execute function intern.storno_teilhabe_pruefen();

create function intern.projekt_ausgabe_nicht_teilhabe() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.buchungen b join public.kategorien c on c.id = b.kategorie_id
              where b.id = new.buchung_id and c.schluessel = 'teilhabe') then
    raise exception 'Ausgaben der Teilhabe (§ 2 Abs. 3) gehören zu keinem Projekt.' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger projekt_ausgaben_teilhabe before insert on public.projekt_ausgaben
  for each row execute function intern.projekt_ausgabe_nicht_teilhabe();

-- ---------------------------------------------------------------------------------------------------------------
-- Rahmen: Beschluss prüfen, unveränderlich, löschen nur bei Fehleingabe
-- ---------------------------------------------------------------------------------------------------------------

-- Satzung: § 7 Abs. 5, § 7 Abs. 7
create function intern.teilhabe_rahmen_pruefen() returns trigger
  language plpgsql security definer set search_path = '' as $$
declare
  vorstand int;
  rest bigint;
begin
  if tg_op = 'UPDATE' then
    raise exception 'Beschlüsse zum Rahmen werden nicht geändert – bei einem Tippfehler löschen und neu eintragen.' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtext('teilhabe'), coalesce(new.jahr, old.jahr));
  if intern.jahr_gesperrt(coalesce(new.jahr, old.jahr)) then
    raise exception 'Das Geschäftsjahr % ist abgeschlossen.', coalesce(new.jahr, old.jahr) using errcode = '23514';
  end if;
  if tg_op = 'DELETE' then
    rest := intern.teilhabe_rahmen_summe(old.jahr) - old.betrag;
    -- F62: bleibt ein Rahmen, muss er die Zusagen decken; ohne Rahmen gibt es keine Grenze
    if exists (select 1 from public.teilhabe_rahmen r where r.jahr = old.jahr and r.id <> old.id)
       and rest < intern.teilhabe_zugesagt(old.jahr) then
      raise exception 'Ohne diesen Beschluss wären die Zusagen höher als der Rahmen.' using errcode = '23514';
    end if;
    return old;
  end if;
  new.erfasst_am := now();
  new.erfasst_von_mitglied := intern.eigenes_mitglied();
  if new.erfasst_von_mitglied is null then
    raise exception 'Erfassen nur mit eigenem Mitglied.' using errcode = '42501';
  end if;
  new.fundstelle := nullif(btrim(new.fundstelle), '');
  if new.beschluss_am > intern.heute() then
    raise exception 'Der Beschluss liegt in der Zukunft.' using errcode = '23514';
  end if;
  if new.jahr not in (extract(year from new.beschluss_am), extract(year from new.beschluss_am) + 1) then
    raise exception 'Den Rahmen beschließt der Vorstand im Jahr selbst oder im Vorjahr.' using errcode = '23514';
  end if;
  vorstand := intern.vorstand_am(new.beschluss_am);
  if new.verfahren = 'umlauf' then
    if new.ja_stimmen <> vorstand or new.nein_stimmen <> 0 or new.enthaltungen <> 0 or new.stichentscheid then
      raise exception 'Umlaufbeschluss nur mit Zustimmung aller Vorstandsmitglieder (§ 7 Abs. 7).' using errcode = '23514';
    end if;
  else
    if new.ja_stimmen + new.nein_stimmen + new.enthaltungen > vorstand then
      raise exception 'Mehr Stimmen als Vorstandsmitglieder.' using errcode = '23514';
    end if;
    if not intern.vorstand_beschlossen(new.ja_stimmen, new.nein_stimmen, new.stichentscheid) then
      raise exception 'Kein Beschluss: einfache Mehrheit der gültigen Stimmen, bei Gleichheit der Stichentscheid (§ 7 Abs. 5).'
        using errcode = '23514';
    end if;
  end if;
  return new;
end $$;
create trigger teilhabe_rahmen_pruefen before insert or update or delete on public.teilhabe_rahmen
  for each row execute function intern.teilhabe_rahmen_pruefen();
create trigger teilhabe_rahmen_nicht_leeren before truncate on public.teilhabe_rahmen
  for each statement execute function intern.teilhabe_nicht_leeren();

-- ---------------------------------------------------------------------------------------------------------------
-- Funktionen
-- ---------------------------------------------------------------------------------------------------------------

create function intern.teilhabe_recht() returns void
  language plpgsql stable security definer set search_path = '' as $$
begin
  if not intern.ist_vorstand() or intern.eigenes_mitglied() is null then
    raise exception 'Kostenübernahmen pflegt der Vorstand.' using errcode = '42501';
  end if;
end $$;

-- Zusagen (kostenuebernahme leer) oder ändern, solange nichts bezahlt ist (jedes Vorstandsmitglied, F61)
-- Satzung: § 2 Abs. 3
create function intern.teilhabe_speichern(kostenuebernahme uuid, datum date, art text, anlass text, kinder int, betrag bigint, umfang text,
  angefragt_am date) returns uuid
  language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  neu uuid;
begin
  perform intern.teilhabe_recht();
  if kostenuebernahme is null then
    insert into public.kostenuebernahmen (datum, art, anlass, kinder, betrag, umfang, angefragt_am, zugesagt_von_mitglied)
    values (datum, art, anlass, kinder, betrag, umfang, angefragt_am, intern.eigenes_mitglied())
    returning id into neu;
    return neu;
  end if;
  update public.kostenuebernahmen k set datum = datum, art = art, anlass = anlass, kinder = kinder, betrag = betrag, umfang = umfang,
    angefragt_am = angefragt_am
   where k.id = kostenuebernahme;
  if not found then
    raise exception 'Diese Kostenübernahme gibt es nicht.' using errcode = '23514';
  end if;
  return kostenuebernahme;
end $$;

create function intern.teilhabe_zurueckziehen(kostenuebernahme uuid, grund text) returns void
  language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
begin
  perform intern.teilhabe_recht();
  update public.kostenuebernahmen k set stand = 'zurueckgezogen', grund = grund where k.id = kostenuebernahme and k.stand = 'zugesagt';
  if not found then
    raise exception 'Zurückziehen lässt sich nur eine Zusage ohne Zahlung.' using errcode = '23514';
  end if;
end $$;

-- Als bezahlt eintragen bzw. die Zahlung lösen (Kassenwart)
create function intern.teilhabe_bezahlt(kostenuebernahme uuid, buchung uuid) returns void
  language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
begin
  perform intern.projekt_kassenwart();
  update public.kostenuebernahmen k set stand = 'bezahlt', buchung_id = buchung where k.id = kostenuebernahme and k.stand = 'zugesagt';
  if not found then
    raise exception 'Als bezahlt eintragen lässt sich nur eine Zusage.' using errcode = '23514';
  end if;
end $$;
create function intern.teilhabe_loesen(kostenuebernahme uuid, grund text) returns void
  language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
begin
  perform intern.projekt_kassenwart();
  update public.kostenuebernahmen k set stand = 'zugesagt', loesung_grund = grund where k.id = kostenuebernahme and k.stand = 'bezahlt';
  if not found then
    raise exception 'Lösen lässt sich nur eine bezahlte Kostenübernahme.' using errcode = '23514';
  end if;
end $$;

-- Rahmen eintragen bzw. erhöhen und löschen (jedes Vorstandsmitglied, F62)
-- Satzung: § 7 Abs. 5, § 7 Abs. 7
create function intern.teilhabe_rahmen_eintragen(jahr int, betrag bigint, beschluss_am date, verfahren text, ja_stimmen int, nein_stimmen int,
  enthaltungen int, stichentscheid boolean, fundstelle text) returns uuid
  language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  neu uuid;
begin
  perform intern.teilhabe_recht();
  insert into public.teilhabe_rahmen (jahr, betrag, beschluss_am, verfahren, ja_stimmen, nein_stimmen, enthaltungen, stichentscheid, fundstelle,
    erfasst_von_mitglied)
  values (jahr, betrag, beschluss_am, verfahren, ja_stimmen, coalesce(nein_stimmen, 0), coalesce(enthaltungen, 0),
    coalesce(stichentscheid, false), fundstelle, intern.eigenes_mitglied())
  returning id into neu;
  return neu;
end $$;
create function intern.teilhabe_rahmen_loeschen(rahmen uuid) returns void
  language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
begin
  perform intern.teilhabe_recht();
  delete from public.teilhabe_rahmen r where r.id = rahmen;
  if not found then
    raise exception 'Diesen Beschluss gibt es nicht.' using errcode = '23514';
  end if;
end $$;

create function public.teilhabe_speichern(kostenuebernahme uuid, datum date, art text, anlass text, kinder int, betrag bigint, umfang text,
  angefragt_am date default null) returns uuid
  language sql security invoker set search_path = '' as $$
  select intern.teilhabe_speichern(kostenuebernahme, datum, art, anlass, kinder, betrag, umfang, angefragt_am) $$;
create function public.teilhabe_zurueckziehen(kostenuebernahme uuid, grund text) returns void
  language sql security invoker set search_path = '' as $$ select intern.teilhabe_zurueckziehen(kostenuebernahme, grund) $$;
create function public.teilhabe_bezahlt(kostenuebernahme uuid, buchung uuid) returns void
  language sql security invoker set search_path = '' as $$ select intern.teilhabe_bezahlt(kostenuebernahme, buchung) $$;
create function public.teilhabe_loesen(kostenuebernahme uuid, grund text) returns void
  language sql security invoker set search_path = '' as $$ select intern.teilhabe_loesen(kostenuebernahme, grund) $$;
create function public.teilhabe_rahmen_eintragen(jahr int, betrag bigint, beschluss_am date, verfahren text, ja_stimmen int,
  nein_stimmen int default 0, enthaltungen int default 0, stichentscheid boolean default false, fundstelle text default null) returns uuid
  language sql security invoker set search_path = '' as $$
  select intern.teilhabe_rahmen_eintragen(jahr, betrag, beschluss_am, verfahren, ja_stimmen, nein_stimmen, enthaltungen, stichentscheid,
    fundstelle) $$;
create function public.teilhabe_rahmen_loeschen(rahmen uuid) returns void
  language sql security invoker set search_path = '' as $$ select intern.teilhabe_rahmen_loeschen(rahmen) $$;

-- ---------------------------------------------------------------------------------------------------------------
-- Mittelverwendung: Teilhabe nur als Summen (bezahlt, nach Tag der Ausgabe) – auch für den Administrator
-- Satzung: § 2 Abs. 2, § 2 Abs. 3
-- ---------------------------------------------------------------------------------------------------------------

create function intern.teilhabe_summen(j int) returns jsonb
  language plpgsql stable security definer set search_path = '' as $$
declare
  ergebnis jsonb;
begin
  if not (intern.ist_vorstand() or intern.ist_admin()) then
    raise exception 'Die Mittelverwendung lesen Vorstand und Administrator.' using errcode = '42501';
  end if;
  select jsonb_build_object(
    'betrag', coalesce(sum(k.betrag), 0)::bigint,
    'anzahl', count(*)::int,
    'kinder', coalesce(sum(k.kinder), 0)::int,
    'ideell', coalesce(sum(k.betrag) filter (where c.bereich = 'ideell'), 0)::bigint)
    from public.kostenuebernahmen k join public.buchungen b on b.id = k.buchung_id join public.kategorien c on c.id = b.kategorie_id
   where k.stand = 'bezahlt' and b.jahr = j
  into ergebnis;
  return ergebnis;
end $$;

create or replace function public.mittelverwendung(jahr int) returns jsonb
  language plpgsql stable security invoker set search_path = '' as $$
#variable_conflict use_variable
declare
  ergebnis jsonb;
  teilhabe jsonb;
begin
  if not (intern.ist_vorstand() or intern.ist_admin()) then
    raise exception 'Die Mittelverwendung lesen Vorstand und Administrator.' using errcode = '42501';
  end if;
  teilhabe := intern.teilhabe_summen(jahr);
  with b as (
    select x.betrag, case when x.art = 'storno' then o.art else x.art end as seite, c.bereich
      from public.buchungen x left join public.buchungen o on o.id = x.storno_von join public.kategorien c on c.id = x.kategorie_id
     where x.jahr = jahr
  ),
  zu as (
    select p.wunsch_id, p.betrag, c.bereich
      from public.projekt_ausgaben p join public.buchungen a on a.id = p.buchung_id join public.kategorien c on c.id = a.kategorie_id
     where p.geloest_am is null and a.jahr = jahr
  ),
  projekte as (
    select w.id, w.titel, w.kategorie, w.herkunft, w.stand, w.umgesetzt_am, w.abgerechnet_am, w.bericht,
           coalesce((select sum(z.betrag) from zu z where z.wunsch_id = w.id), 0)::bigint as ausgegeben
      from public.foerderwuensche w
     where w.stand in ('beschlossen', 'umgesetzt', 'abgerechnet')
       and (exists (select 1 from zu z where z.wunsch_id = w.id)
            or (w.stand <> 'abgerechnet' and extract(year from w.beschluss_am) <= jahr)
            or extract(year from w.abgerechnet_am) = jahr)
  )
  select jsonb_build_object(
    'jahr', jahr,
    'ideell', coalesce((select -sum(b.betrag) from b where b.bereich = 'ideell' and b.seite = 'ausgabe'), 0)::bigint,
    'ideell_projekte', coalesce((select sum(z.betrag) from zu z where z.bereich = 'ideell'), 0)::bigint,
    'ideell_teilhabe', (teilhabe ->> 'ideell')::bigint,
    'teilhabe', teilhabe - 'ideell',
    'kategorien', jsonb_build_object(
      'weiterleitung', coalesce((select sum(p.ausgegeben) from projekte p where p.kategorie = 'weiterleitung'), 0)::bigint,
      'material', coalesce((select sum(p.ausgegeben) from projekte p where p.kategorie = 'material'), 0)::bigint,
      'projekt', coalesce((select sum(p.ausgegeben) from projekte p where p.kategorie = 'projekt'), 0)::bigint),
    'projekte', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'titel', p.titel, 'kategorie', p.kategorie, 'herkunft', p.herkunft,
                 'stand', p.stand, 'umgesetzt_am', p.umgesetzt_am, 'abgerechnet_am', p.abgerechnet_am, 'bericht', p.bericht,
                 'ausgegeben', p.ausgegeben) order by p.kategorie desc, p.titel) from projekte p), '[]'::jsonb)
  ) into ergebnis;
  return ergebnis;
end $$;

revoke all on function intern.teilhabe_rahmen_summe(int), intern.teilhabe_zugesagt(int, uuid), intern.teilhabe_im_rahmen(int, uuid, bigint),
  intern.kostenuebernahme_pruefen(), intern.teilhabe_nicht_leeren(), intern.storno_teilhabe_pruefen(), intern.projekt_ausgabe_nicht_teilhabe(),
  intern.teilhabe_rahmen_pruefen(), intern.teilhabe_recht(), intern.teilhabe_summen(int),
  intern.teilhabe_speichern(uuid, date, text, text, int, bigint, text, date), intern.teilhabe_zurueckziehen(uuid, text),
  intern.teilhabe_bezahlt(uuid, uuid), intern.teilhabe_loesen(uuid, text),
  intern.teilhabe_rahmen_eintragen(int, bigint, date, text, int, int, int, boolean, text), intern.teilhabe_rahmen_loeschen(uuid)
  from public, anon, authenticated;
grant execute on function intern.teilhabe_summen(int),
  intern.teilhabe_speichern(uuid, date, text, text, int, bigint, text, date), intern.teilhabe_zurueckziehen(uuid, text),
  intern.teilhabe_bezahlt(uuid, uuid), intern.teilhabe_loesen(uuid, text),
  intern.teilhabe_rahmen_eintragen(int, bigint, date, text, int, int, int, boolean, text), intern.teilhabe_rahmen_loeschen(uuid)
  to authenticated;
revoke all on function public.teilhabe_speichern(uuid, date, text, text, int, bigint, text, date), public.teilhabe_zurueckziehen(uuid, text),
  public.teilhabe_bezahlt(uuid, uuid), public.teilhabe_loesen(uuid, text),
  public.teilhabe_rahmen_eintragen(int, bigint, date, text, int, int, int, boolean, text), public.teilhabe_rahmen_loeschen(uuid)
  from public, anon;
grant execute on function public.teilhabe_speichern(uuid, date, text, text, int, bigint, text, date), public.teilhabe_zurueckziehen(uuid, text),
  public.teilhabe_bezahlt(uuid, uuid), public.teilhabe_loesen(uuid, text),
  public.teilhabe_rahmen_eintragen(int, bigint, date, text, int, int, int, boolean, text), public.teilhabe_rahmen_loeschen(uuid)
  to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- Rechte: lesen nur der Vorstand (nicht der Administrator ohne Amt)
-- ---------------------------------------------------------------------------------------------------------------

alter table public.kostenuebernahmen enable row level security;
alter table public.teilhabe_rahmen enable row level security;
revoke all on public.kostenuebernahmen, public.teilhabe_rahmen from anon, authenticated;
revoke insert, update, delete, truncate, trigger on public.kostenuebernahmen, public.teilhabe_rahmen from service_role;
grant select on public.kostenuebernahmen, public.teilhabe_rahmen to authenticated;
create policy kostenuebernahmen_lesen on public.kostenuebernahmen for select to authenticated using ((select intern.ist_vorstand()));
create policy teilhabe_rahmen_lesen on public.teilhabe_rahmen for select to authenticated using ((select intern.ist_vorstand()));
create trigger protokoll after insert or update or delete on public.kostenuebernahmen
  for each row execute function intern.protokollieren('id');
create trigger protokoll after insert or update or delete on public.teilhabe_rahmen
  for each row execute function intern.protokollieren('id');

drop policy audit_log_lesen on public.audit_log;
create policy audit_log_lesen on public.audit_log for select to authenticated
  using (
    case
      when tabelle in ('verein', 'mitglieder', 'aemter', 'mindestbeitraege', 'beitraege', 'nachlaesse', 'sollstellungen', 'zahlungen',
                       'mahnungen', 'verein_intern', 'mandate', 'vorabinformationen', 'konten', 'kategorien', 'buchungen', 'belege', 'auslagen',
                       'zweckbindungen', 'zweckbindung_verwendungen', 'jahresabschluesse', 'kassenpruefungen', 'pruefvermerke',
                       'spender', 'spenden', 'steuerbescheide', 'zuwendungsbestaetigungen', 'zuwendungsbestaetigung_posten', 'foerderwuensche',
                       'projekt_ausgaben', 'projekt_erhoehungen')
        then (select intern.ist_vorstand()) or (select intern.ist_admin())
      when tabelle in ('kostenuebernahmen', 'teilhabe_rahmen') then (select intern.ist_vorstand())
      when tabelle in ('mandat_konten', 'lastschrift_laeufe', 'lastschriften', 'auslage_konten') then (select intern.hat_amt('kassenwart'))
      when tabelle = 'profile' then (select intern.hat_amt('vorsitz', 'stv_vorsitz')) or (select intern.ist_admin())
      else (select intern.ist_admin())
    end
  );
