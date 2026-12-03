-- F2a (ADR 0027): Projekte und Mittelverwendung – ein beschlossener Förderwunsch ist das Projekt; Budget = beschlossener
-- Betrag plus Erhöhungen (nur mit Beschluss, F58); Stand beschlossen („in Umsetzung“) → umgesetzt → abgerechnet;
-- Ausgaben ganz oder teilweise zuordnen und abrechnen nur der Kassenwart (F57), umgesetzt melden und Erhöhungen eintragen
-- jedes Vorstandsmitglied; optional eine Zweckbindung mit automatischer Verwendung (F59); Weiterleitung an den Träger nur
-- mit Verwendungsbestätigung als Beleg (F56); Abrechnung zurücknehmen durch ein anderes Vorstandsmitglied im offenen Jahr
-- (F60); Mittelverwendung je Jahr für den Jahresbericht.
-- Satzung: § 2 Abs. 2, § 2 Abs. 4, § 3 Abs. 2, § 7 Abs. 5, § 7 Abs. 7

-- ---------------------------------------------------------------------------------------------------------------
-- Förderwünsche: Stände umgesetzt und abgerechnet, Zweckbindung
-- ---------------------------------------------------------------------------------------------------------------

alter table public.foerderwuensche
  add column umgesetzt_am date,
  add column umgesetzt_text text check (umgesetzt_text is null or (length(btrim(umgesetzt_text)) between 1 and 200 and umgesetzt_text !~ '[[:cntrl:]]')),
  add column umgesetzt_von_mitglied uuid,
  add column abgerechnet_am date,
  add column bericht text check (bericht is null or (length(btrim(bericht)) between 1 and 1000 and translate(bericht, E'\n', '') !~ '[[:cntrl:]]')),
  add column abgerechnet_von_mitglied uuid,
  add column ruecknahme_am timestamptz,
  add column ruecknahme_grund text check (ruecknahme_grund is null or (length(btrim(ruecknahme_grund)) between 1 and 200 and ruecknahme_grund !~ '[[:cntrl:]]')),
  add column ruecknahme_von_mitglied uuid,
  add column zweckbindung_id uuid unique references public.zweckbindungen (id) on delete restrict;

alter table public.foerderwuensche drop constraint foerderwuensche_stand_check,
  drop constraint foerderwuensche_check2, drop constraint foerderwuensche_check8, drop constraint foerderwuensche_check10;
alter table public.foerderwuensche
  add constraint foerderwuensche_stand_check
    check (stand in ('eingereicht', 'beratung', 'beschlossen', 'abgelehnt', 'zurueckgezogen', 'umgesetzt', 'abgerechnet')),
  add constraint foerderwuensche_beschluss_vollstaendig
    check ((stand in ('beschlossen', 'abgelehnt', 'umgesetzt', 'abgerechnet'))
           = (num_nonnulls(beschluss_am, verfahren, ja_stimmen, nein_stimmen, enthaltungen, stichentscheid) = 6)),
  add constraint foerderwuensche_budget
    check ((stand in ('beschlossen', 'umgesetzt', 'abgerechnet')) = (betrag_beschlossen is not null)),
  add constraint foerderwuensche_entschieden
    check ((stand in ('beschlossen', 'abgelehnt', 'zurueckgezogen', 'umgesetzt', 'abgerechnet'))
           = (entschieden_am is not null and entschieden_von_mitglied is not null)),
  add constraint foerderwuensche_umgesetzt
    check ((stand in ('umgesetzt', 'abgerechnet')) = (umgesetzt_am is not null and umgesetzt_von_mitglied is not null)),
  add constraint foerderwuensche_umgesetzt_text check (umgesetzt_text is null or umgesetzt_am is not null),
  add constraint foerderwuensche_umgesetzt_nach_beschluss check (umgesetzt_am is null or umgesetzt_am >= beschluss_am),
  add constraint foerderwuensche_abgerechnet
    check ((stand = 'abgerechnet') = (abgerechnet_am is not null and bericht is not null and abgerechnet_von_mitglied is not null)),
  add constraint foerderwuensche_abgerechnet_nach_umsetzung check (abgerechnet_am is null or abgerechnet_am >= umgesetzt_am),
  add constraint foerderwuensche_ruecknahme check (num_nonnulls(ruecknahme_am, ruecknahme_grund, ruecknahme_von_mitglied) in (0, 3)),
  add constraint foerderwuensche_zweckbindung check (zweckbindung_id is null or stand in ('beschlossen', 'umgesetzt', 'abgerechnet'));
comment on column public.foerderwuensche.betrag_beschlossen is 'Beschlossener Betrag; Budget des Projekts zusammen mit den Erhöhungen (ADR 0027).';
comment on column public.foerderwuensche.ruecknahme_grund is 'Grund der letzten Rücknahme einer Abrechnung (F60), bis zum nächsten Abrechnen.';

-- ---------------------------------------------------------------------------------------------------------------
-- Beleg-Art: Verwendungsbestätigung des Trägers (F56)
-- ---------------------------------------------------------------------------------------------------------------

alter table public.belege drop constraint belege_art_check;
alter table public.belege add constraint belege_art_check check (art in ('beleg', 'eigenbeleg', 'verwendungsbestaetigung'));

-- ---------------------------------------------------------------------------------------------------------------
-- Tabellen
-- ---------------------------------------------------------------------------------------------------------------

create table public.projekt_ausgaben (
  id uuid primary key default gen_random_uuid(),
  wunsch_id uuid not null references public.foerderwuensche (id) on delete restrict,
  buchung_id uuid not null references public.buchungen (id) on delete restrict,
  betrag bigint not null check (betrag > 0),
  -- die beim Zuordnen angelegte Verwendung der Zweckbindung des Projekts (F59)
  verwendung_id uuid unique references public.zweckbindung_verwendungen (id) on delete restrict,
  zugeordnet_am timestamptz not null default now(),
  zugeordnet_von_mitglied uuid not null,
  geloest_am timestamptz,
  geloest_von_mitglied uuid,
  loesung_grund text check (loesung_grund is null or (length(btrim(loesung_grund)) between 1 and 200 and loesung_grund !~ '[[:cntrl:]]')),
  check (num_nonnulls(geloest_am, geloest_von_mitglied, loesung_grund) in (0, 3))
);
create index projekt_ausgaben_wunsch on public.projekt_ausgaben (wunsch_id);
create index projekt_ausgaben_buchung on public.projekt_ausgaben (buchung_id);
comment on table public.projekt_ausgaben is 'Ausgaben (ganz oder teilweise) eines Projekts; Lösen mit Grund statt Löschen (ADR 0027).';

create table public.projekt_erhoehungen (
  id uuid primary key default gen_random_uuid(),
  wunsch_id uuid not null references public.foerderwuensche (id) on delete restrict,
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
create index projekt_erhoehungen_wunsch on public.projekt_erhoehungen (wunsch_id);
comment on table public.projekt_erhoehungen is 'Beschlüsse zur Erhöhung des Budgets eines Projekts (F58, ADR 0027).';

-- ---------------------------------------------------------------------------------------------------------------
-- Rechnen: Budget, ausgegeben, einer Ausgabe schon zugeordnet
-- ---------------------------------------------------------------------------------------------------------------

-- security invoker: in der Sicht mit den Rechten (RLS) der lesenden Person, in den Triggern mit denen der Funktion
create function intern.projekt_budget(wunsch uuid) returns bigint
  language sql stable security invoker set search_path = '' as $$
  select (coalesce((select w.betrag_beschlossen from public.foerderwuensche w where w.id = wunsch), 0)
        + coalesce((select sum(e.betrag) from public.projekt_erhoehungen e where e.wunsch_id = wunsch), 0))::bigint
$$;
create function intern.projekt_ausgegeben(wunsch uuid) returns bigint
  language sql stable security invoker set search_path = '' as $$
  select coalesce(sum(p.betrag), 0)::bigint from public.projekt_ausgaben p where p.wunsch_id = wunsch and p.geloest_am is null
$$;
create function intern.ausgabe_projekten_zugeordnet(buchung uuid) returns bigint
  language sql stable security invoker set search_path = '' as $$
  select coalesce(sum(p.betrag), 0)::bigint from public.projekt_ausgaben p where p.buchung_id = buchung and p.geloest_am is null
$$;
revoke all on function intern.projekt_budget(uuid), intern.projekt_ausgegeben(uuid), intern.ausgabe_projekten_zugeordnet(uuid) from public, anon;
grant execute on function intern.projekt_budget(uuid), intern.projekt_ausgegeben(uuid), intern.ausgabe_projekten_zugeordnet(uuid) to authenticated;

create view public.projekte_stand with (security_invoker = true) as
  select w.id, intern.projekt_budget(w.id) as budget, intern.projekt_ausgegeben(w.id) as ausgegeben,
         (intern.projekt_budget(w.id) - intern.projekt_ausgegeben(w.id))::bigint as rest
    from public.foerderwuensche w
   where w.stand in ('beschlossen', 'umgesetzt', 'abgerechnet');

-- Gültiger Beschluss des Vorstands (Erhöhung): Sitzung mit einfacher Mehrheit der gültigen Stimmen, Umlauf mit allen
-- Satzung: § 7 Abs. 5, § 7 Abs. 7
create function intern.erhoehung_beschluss_pruefen(e public.projekt_erhoehungen) returns void
  language plpgsql stable security definer set search_path = '' as $$
declare
  vorstand int := intern.vorstand_am(e.beschluss_am);
begin
  if e.verfahren = 'umlauf' then
    if e.ja_stimmen <> vorstand or e.nein_stimmen <> 0 or e.enthaltungen <> 0 or e.stichentscheid then
      raise exception 'Umlaufbeschluss nur mit Zustimmung aller Vorstandsmitglieder (§ 7 Abs. 7).' using errcode = '23514';
    end if;
  else
    if e.ja_stimmen + e.nein_stimmen + e.enthaltungen > vorstand then
      raise exception 'Mehr Stimmen als Vorstandsmitglieder.' using errcode = '23514';
    end if;
    if not intern.vorstand_beschlossen(e.ja_stimmen, e.nein_stimmen, e.stichentscheid) then
      raise exception 'Kein Beschluss: einfache Mehrheit der gültigen Stimmen, bei Gleichheit der Stichentscheid (§ 7 Abs. 5).'
        using errcode = '23514';
    end if;
  end if;
end $$;

-- ---------------------------------------------------------------------------------------------------------------
-- Förderwunsch: Übergänge bis „abgerechnet“ (ersetzt die Prüfung aus F1a)
-- ---------------------------------------------------------------------------------------------------------------

create or replace function intern.foerderwunsch_pruefen() returns trigger
  language plpgsql security definer set search_path = '' as $$
declare
  ich uuid := intern.eigenes_mitglied();
  offen boolean;
  beschluss_geaendert boolean;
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
  new.umgesetzt_text := nullif(btrim(new.umgesetzt_text), '');
  new.bericht := btrim(new.bericht);
  new.ruecknahme_grund := btrim(new.ruecknahme_grund);
  if tg_op = 'INSERT' then
    new.erfasst_am := now();
    new.erfasst_von_mitglied := ich;
    if new.stand <> 'eingereicht' or num_nonnulls(new.umgesetzt_am, new.abgerechnet_am, new.ruecknahme_am, new.zweckbindung_id) > 0 then
      raise exception 'Ein neuer Wunsch ist „eingereicht“.' using errcode = '23514';
    end if;
  else
    new.erfasst_am := old.erfasst_am;
    new.erfasst_von_mitglied := old.erfasst_von_mitglied;
    offen := old.stand in ('eingereicht', 'beratung');
    -- Übergänge: eingereicht → Beratung; offen → beschlossen, abgelehnt, zurückgezogen; beschlossen → umgesetzt →
    -- abgerechnet → (zurückgenommen) umgesetzt; abgelehnt und zurückgezogen bleiben endgültig (F55)
    if not (new.stand = old.stand or (old.stand = 'eingereicht' and new.stand = 'beratung')
            or (offen and new.stand in ('beschlossen', 'abgelehnt', 'zurueckgezogen'))
            or (old.stand = 'beschlossen' and new.stand = 'umgesetzt')
            or (old.stand = 'umgesetzt' and new.stand = 'abgerechnet')
            or (old.stand = 'abgerechnet' and new.stand = 'umgesetzt')) then
      raise exception 'Dieser Schritt ist nicht möglich (abgelehnt und zurückgezogen sind endgültig).' using errcode = '23514';
    end if;
    -- nach der Entscheidung sind die Angaben fest
    if not offen and (new.titel, new.beschreibung, new.kategorie, new.herkunft, new.eingereicht_am, new.betrag_geschaetzt, new.beratung_am,
                      new.grund, new.entschieden_von_mitglied)
                     is distinct from (old.titel, old.beschreibung, old.kategorie, old.herkunft, old.eingereicht_am, old.betrag_geschaetzt,
                      old.beratung_am, old.grund, old.entschieden_von_mitglied) then
      raise exception 'Nach der Entscheidung lassen sich nur die Beschlussangaben korrigieren.' using errcode = '23514';
    end if;
    if old.stand = 'zurueckgezogen' then
      raise exception 'Ein zurückgezogener Wunsch wird nicht mehr geändert.' using errcode = '23514';
    end if;
    -- Beschlussangaben: korrigieren nur, solange das Projekt nichts darauf aufbaut (ADR 0027)
    beschluss_geaendert := (new.beschluss_am, new.verfahren, new.ja_stimmen, new.nein_stimmen, new.enthaltungen, new.stichentscheid,
                            new.betrag_beschlossen, new.fundstelle)
                           is distinct from (old.beschluss_am, old.verfahren, old.ja_stimmen, old.nein_stimmen, old.enthaltungen,
                            old.stichentscheid, old.betrag_beschlossen, old.fundstelle);
    if beschluss_geaendert and not offen and (old.stand not in ('beschlossen', 'abgelehnt') or new.stand <> old.stand
        or old.zweckbindung_id is not null
        or exists (select 1 from public.projekt_ausgaben p where p.wunsch_id = old.id)
        or exists (select 1 from public.projekt_erhoehungen e where e.wunsch_id = old.id)) then
      raise exception 'Der Beschluss lässt sich nicht mehr korrigieren – das Projekt hat schon Ausgaben, Erhöhungen oder eine Zweckbindung.'
        using errcode = '23514';
    end if;
    -- entschieden am: Tag des Beschlusses (auch nach einer Korrektur) bzw. des Zurückziehens; wer, beim ersten Eintrag
    if offen and new.stand in ('beschlossen', 'abgelehnt', 'zurueckgezogen') then
      new.entschieden_von_mitglied := ich;
      new.entschieden_am := coalesce(new.beschluss_am, intern.heute());
    elsif new.stand in ('beschlossen', 'abgelehnt') then
      new.entschieden_am := new.beschluss_am;
    else
      new.entschieden_am := old.entschieden_am;
    end if;
    -- umgesetzt: melden und korrigieren im Stand „umgesetzt“, sonst fest
    if (new.umgesetzt_am, new.umgesetzt_text) is distinct from (old.umgesetzt_am, old.umgesetzt_text) then
      if new.stand <> 'umgesetzt' or old.stand not in ('beschlossen', 'umgesetzt') then
        raise exception '„Umgesetzt“ lässt sich nur vor dem Abrechnen melden oder korrigieren.' using errcode = '23514';
      end if;
      if new.umgesetzt_am > intern.heute() then
        raise exception 'Der Tag der Umsetzung liegt in der Zukunft.' using errcode = '23514';
      end if;
      new.umgesetzt_von_mitglied := ich;
    else
      new.umgesetzt_von_mitglied := old.umgesetzt_von_mitglied;
    end if;
    -- abrechnen: nur aus „umgesetzt“, mit Prüfliste (ADR 0027); Weiterleitung mit mindestens einer Verwendungsbestätigung
    -- Satzung: § 2 Abs. 2 a
    if new.stand = 'abgerechnet' and old.stand = 'umgesetzt' then
      if new.abgerechnet_am > intern.heute() then
        raise exception 'Der Tag der Abrechnung liegt in der Zukunft.' using errcode = '23514';
      end if;
      if intern.jahr_gesperrt(extract(year from new.abgerechnet_am)::int) then
        raise exception 'Das Geschäftsjahr % ist abgeschlossen – bitte ein späteres Datum.', extract(year from new.abgerechnet_am)
          using errcode = '23514';
      end if;
      if exists (select 1 from public.projekt_ausgaben p where p.wunsch_id = new.id and p.geloest_am is null
                   and not exists (select 1 from public.belege b where b.buchung_id = p.buchung_id and b.rueckzug_freigegeben_am is null)) then
        raise exception 'Zum Abrechnen braucht jede Ausgabe einen Beleg.' using errcode = '23514';
      end if;
      if new.kategorie = 'weiterleitung' and not exists (
          select 1 from public.projekt_ausgaben p join public.belege b on b.buchung_id = p.buchung_id
           where p.wunsch_id = new.id and p.geloest_am is null and b.art = 'verwendungsbestaetigung' and b.rueckzug_freigegeben_am is null) then
        raise exception 'Zum Abrechnen einer Weiterleitung fehlt die Verwendungsbestätigung des Trägers (§ 2 Abs. 2 a).' using errcode = '23514';
      end if;
      if exists (select 1 from public.zweckbindungen z where z.id = new.zweckbindung_id and z.aufgeloest_am is null) then
        raise exception 'Erst die Zweckbindung des Projekts auflösen.' using errcode = '23514';
      end if;
      new.abgerechnet_von_mitglied := ich;
      new.ruecknahme_am := null; new.ruecknahme_grund := null; new.ruecknahme_von_mitglied := null;
    -- zurücknehmen (F60): ein anderes Vorstandsmitglied, mit Grund, solange das Jahr der Abrechnung offen ist
    elsif new.stand = 'umgesetzt' and old.stand = 'abgerechnet' then
      if ich = old.abgerechnet_von_mitglied then
        raise exception 'Die Abrechnung nimmt ein anderes Vorstandsmitglied zurück.' using errcode = '42501';
      end if;
      if new.ruecknahme_grund is null then
        raise exception 'Bitte einen Grund angeben.' using errcode = '23514';
      end if;
      if intern.jahr_gesperrt(extract(year from old.abgerechnet_am)::int) then
        raise exception 'Das Geschäftsjahr der Abrechnung ist abgeschlossen.' using errcode = '23514';
      end if;
      new.abgerechnet_am := null; new.bericht := null; new.abgerechnet_von_mitglied := null;
      new.ruecknahme_am := now(); new.ruecknahme_von_mitglied := ich;
    elsif (new.abgerechnet_am, new.bericht, new.abgerechnet_von_mitglied, new.ruecknahme_am, new.ruecknahme_grund, new.ruecknahme_von_mitglied)
          is distinct from (old.abgerechnet_am, old.bericht, old.abgerechnet_von_mitglied, old.ruecknahme_am, old.ruecknahme_grund,
          old.ruecknahme_von_mitglied) then
      raise exception 'Abrechnung und Rücknahme ändern sich nur mit diesen Schritten.' using errcode = '23514';
    end if;
    -- Zweckbindung (F59): nur im Projekt vor dem Abrechnen, eine offene Bindung „aus Beschluss“; eine aufgelöste lässt sich ersetzen
    if new.zweckbindung_id is distinct from old.zweckbindung_id then
      if new.stand <> old.stand or old.stand not in ('beschlossen', 'umgesetzt') or new.zweckbindung_id is null
         or exists (select 1 from public.zweckbindungen z where z.id = old.zweckbindung_id and z.aufgeloest_am is null)
         or not exists (select 1 from public.zweckbindungen z where z.id = new.zweckbindung_id and z.art = 'beschluss' and z.aufgeloest_am is null) then
        raise exception 'Ein Projekt hat höchstens eine offene Zweckbindung aus dem Beschluss.' using errcode = '23514';
      end if;
    end if;
  end if;
  if new.eingereicht_am > intern.heute() then
    raise exception 'Das Eingangsdatum liegt in der Zukunft.' using errcode = '23514';
  end if;
  -- den Beschluss prüfen, wenn er eingetragen oder korrigiert wird
  if new.stand in ('beschlossen', 'abgelehnt') and (tg_op = 'INSERT' or offen or beschluss_geaendert) then
    perform intern.foerderbeschluss_pruefen(new);
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------------------------------------------------------
-- Ausgaben zuordnen: Prüfung, unveränderlich bis auf das Lösen, Storno erst nach dem Lösen (auch im SQL Editor)
-- ---------------------------------------------------------------------------------------------------------------

-- Satzung: § 3 Abs. 2, § 7 Abs. 5
create function intern.projekt_ausgabe_pruefen() returns trigger
  language plpgsql security definer set search_path = '' as $$
declare
  w public.foerderwuensche;
  b public.buchungen;
  k public.kategorien;
begin
  new.zugeordnet_am := now();
  new.zugeordnet_von_mitglied := intern.eigenes_mitglied();
  if new.zugeordnet_von_mitglied is null then
    raise exception 'Zuordnen nur mit eigenem Mitglied.' using errcode = '42501';
  end if;
  new.geloest_am := null; new.geloest_von_mitglied := null; new.loesung_grund := null;
  -- Sperre auf dem Projekt gegen gleichzeitiges Zuordnen über das Budget
  select * into w from public.foerderwuensche x where x.id = new.wunsch_id for update;
  select * into b from public.buchungen x where x.id = new.buchung_id for update;
  select * into k from public.kategorien x where x.id = b.kategorie_id;
  if w.id is null or w.stand not in ('beschlossen', 'umgesetzt') then
    raise exception 'Zuordnen nur im Projekt vor dem Abrechnen.' using errcode = '23514';
  end if;
  if b.id is null or b.art <> 'ausgabe' or exists (select 1 from public.buchungen s where s.storno_von = b.id) then
    raise exception 'Zuordnen lässt sich nur eine nicht stornierte Ausgabe.' using errcode = '23514';
  end if;
  if k.bereich not in ('ideell', 'zweckbetrieb') then
    raise exception 'Fördermittel nur für den ideellen Bereich oder den Zweckbetrieb (§ 3 Abs. 2).' using errcode = '23514';
  end if;
  if b.datum < w.beschluss_am then
    raise exception 'Die Ausgabe liegt vor dem Beschluss.' using errcode = '23514';
  end if;
  if intern.jahr_gesperrt(b.jahr) then
    raise exception 'Das Geschäftsjahr dieser Ausgabe ist abgeschlossen.' using errcode = '23514';
  end if;
  if new.betrag > -b.betrag - intern.ausgabe_projekten_zugeordnet(b.id) then
    raise exception 'Höchstens der noch keinem Projekt zugeordnete Teil der Ausgabe.' using errcode = '23514';
  end if;
  if new.betrag > intern.projekt_budget(w.id) - intern.projekt_ausgegeben(w.id) then
    raise exception 'Budget überschritten – mehr als beschlossen nur mit einem Beschluss zur Erhöhung.' using errcode = '23514';
  end if;
  if new.verwendung_id is not null and not exists (
      select 1 from public.zweckbindung_verwendungen v where v.id = new.verwendung_id and v.buchung_id = b.id and v.zweckbindung_id = w.zweckbindung_id) then
    raise exception 'Die Verwendung gehört nicht zur Zweckbindung des Projekts.' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger projekt_ausgaben_pruefen before insert on public.projekt_ausgaben
  for each row execute function intern.projekt_ausgabe_pruefen();

create function intern.projekt_ausgabe_unveraenderlich() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and current_setting('intern.projekt', true) = 'an' and old.geloest_am is null
     and new.geloest_am is not null and new.geloest_von_mitglied is not null and new.loesung_grund is not null
     and (new.id, new.wunsch_id, new.buchung_id, new.betrag, new.verwendung_id, new.zugeordnet_am, new.zugeordnet_von_mitglied)
         is not distinct from (old.id, old.wunsch_id, old.buchung_id, old.betrag, old.verwendung_id, old.zugeordnet_am, old.zugeordnet_von_mitglied)
     and exists (select 1 from public.foerderwuensche w where w.id = old.wunsch_id and w.stand in ('beschlossen', 'umgesetzt'))
     and not intern.jahr_gesperrt((select b.jahr from public.buchungen b where b.id = old.buchung_id)) then
    return new;
  end if;
  raise exception 'Zuordnungen werden nicht geändert oder gelöscht – nur mit Grund gelöst (vor dem Abrechnen, im offenen Jahr).'
    using errcode = '42501';
end $$;
create trigger projekt_ausgaben_unveraenderlich before update or delete on public.projekt_ausgaben
  for each row execute function intern.projekt_ausgabe_unveraenderlich();
create trigger projekt_ausgaben_nicht_leeren before truncate on public.projekt_ausgaben
  for each statement execute function intern.projekt_ausgabe_unveraenderlich();

create function intern.storno_projekt_pruefen() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.projekt_ausgaben p where p.buchung_id = new.storno_von and p.geloest_am is null) then
    raise exception 'Diese Ausgabe gehört zu einem Projekt – erst die Zuordnung lösen.' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger buchungen_projekt before insert on public.buchungen
  for each row when (new.storno_von is not null) execute function intern.storno_projekt_pruefen();

-- ---------------------------------------------------------------------------------------------------------------
-- Erhöhungen: Beschluss prüfen, löschen nur bei Fehleingabe vor dem Abrechnen
-- ---------------------------------------------------------------------------------------------------------------

create function intern.projekt_erhoehung_pruefen() returns trigger
  language plpgsql security definer set search_path = '' as $$
declare
  w public.foerderwuensche;
begin
  if tg_op = 'UPDATE' then
    raise exception 'Erhöhungen werden nicht geändert – bei einem Tippfehler löschen und neu eintragen.' using errcode = '42501';
  end if;
  select * into w from public.foerderwuensche x where x.id = coalesce(new.wunsch_id, old.wunsch_id) for update;
  if w.stand not in ('beschlossen', 'umgesetzt') then
    raise exception 'Erhöhungen nur im Projekt vor dem Abrechnen.' using errcode = '23514';
  end if;
  if tg_op = 'DELETE' then
    if intern.projekt_budget(w.id) - old.betrag < intern.projekt_ausgegeben(w.id) then
      raise exception 'Ohne diese Erhöhung wären die zugeordneten Ausgaben höher als das Budget.' using errcode = '23514';
    end if;
    return old;
  end if;
  new.erfasst_am := now();
  new.erfasst_von_mitglied := intern.eigenes_mitglied();
  if new.erfasst_von_mitglied is null then
    raise exception 'Erfassen nur mit eigenem Mitglied.' using errcode = '42501';
  end if;
  new.fundstelle := nullif(btrim(new.fundstelle), '');
  if new.beschluss_am < w.beschluss_am or new.beschluss_am > intern.heute() then
    raise exception 'Die Erhöhung liegt zwischen dem ersten Beschluss und heute.' using errcode = '23514';
  end if;
  perform intern.erhoehung_beschluss_pruefen(new);
  return new;
end $$;
create trigger projekt_erhoehungen_pruefen before insert or update or delete on public.projekt_erhoehungen
  for each row execute function intern.projekt_erhoehung_pruefen();
create trigger projekt_erhoehungen_nicht_leeren before truncate on public.projekt_erhoehungen
  for each statement execute function intern.foerderwuensche_nicht_leeren();

-- ---------------------------------------------------------------------------------------------------------------
-- Funktionen
-- ---------------------------------------------------------------------------------------------------------------

create function intern.projekt_kassenwart() returns void
  language plpgsql stable security definer set search_path = '' as $$
begin
  if not intern.hat_amt('kassenwart') or intern.eigenes_mitglied() is null then
    raise exception 'Das macht der Kassenwart.' using errcode = '42501';
  end if;
end $$;

-- Ausgabe zuordnen (Kassenwart, F57); mit offener Zweckbindung zugleich als Verwendung (F59)
-- Satzung: § 2 Abs. 4, § 3 Abs. 2
create function intern.projekt_zuordnen(wunsch uuid, buchung uuid, betrag bigint) returns uuid
  language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  w public.foerderwuensche;
  b public.buchungen;
  gebunden bigint;
  verwendung uuid;
  neu uuid;
begin
  perform intern.projekt_kassenwart();
  select * into w from public.foerderwuensche x where x.id = wunsch for update;
  select * into b from public.buchungen x where x.id = buchung;
  if exists (select 1 from public.zweckbindungen z where z.id = w.zweckbindung_id and z.aufgeloest_am is null) and b.id is not null then
    gebunden := least(betrag,
                      (select z.betrag from public.zweckbindungen z where z.id = w.zweckbindung_id) - intern.zweckbindung_verwendet(w.zweckbindung_id),
                      -b.betrag - intern.ausgabe_zugeordnet(b.id));
    if gebunden > 0 then
      insert into public.zweckbindung_verwendungen (zweckbindung_id, buchung_id, betrag, zugeordnet_von_mitglied)
      values (w.zweckbindung_id, b.id, gebunden, intern.eigenes_mitglied())
      returning id into verwendung;
    end if;
  end if;
  insert into public.projekt_ausgaben (wunsch_id, buchung_id, betrag, verwendung_id, zugeordnet_von_mitglied)
  values (wunsch, buchung, betrag, verwendung, intern.eigenes_mitglied())
  returning id into neu;
  return neu;
end $$;

-- Zuordnung lösen (Kassenwart, mit Grund), die Verwendung der Zweckbindung gleich mit
create function intern.projekt_loesen(ausgabe uuid, grund text) returns void
  language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  p public.projekt_ausgaben;
begin
  perform intern.projekt_kassenwart();
  perform set_config('intern.projekt', 'an', true);
  update public.projekt_ausgaben x set geloest_am = now(), geloest_von_mitglied = intern.eigenes_mitglied(), loesung_grund = btrim(grund)
   where x.id = ausgabe and x.geloest_am is null
  returning * into p;
  if p.id is null then
    raise exception 'Diese Zuordnung ist schon gelöst.' using errcode = '23514';
  end if;
  perform set_config('intern.projekt', '', true);
  if p.verwendung_id is not null and exists (
      select 1 from public.zweckbindung_verwendungen v join public.zweckbindungen z on z.id = v.zweckbindung_id
       where v.id = p.verwendung_id and v.geloest_am is null and z.aufgeloest_am is null) then
    perform set_config('intern.zweckbindung', 'an', true);
    update public.zweckbindung_verwendungen v set geloest_am = now(), geloest_von_mitglied = intern.eigenes_mitglied(), loesung_grund = btrim(grund)
     where v.id = p.verwendung_id;
    perform set_config('intern.zweckbindung', '', true);
  end if;
end $$;

-- Umgesetzt melden bzw. korrigieren (jedes Vorstandsmitglied, F57)
create function intern.projekt_umgesetzt(wunsch uuid, am date, text text) returns void
  language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
begin
  perform intern.foerderung_recht();
  update public.foerderwuensche w set stand = 'umgesetzt', umgesetzt_am = am, umgesetzt_text = text
   where w.id = wunsch and w.stand in ('beschlossen', 'umgesetzt');
  if not found then
    raise exception 'Umgesetzt melden lässt sich nur ein Projekt vor dem Abrechnen.' using errcode = '23514';
  end if;
end $$;

-- Erhöhung eintragen bzw. löschen (jedes Vorstandsmitglied, F58)
-- Satzung: § 7 Abs. 5, § 7 Abs. 7
create function intern.projekt_erhoehen(wunsch uuid, betrag bigint, beschluss_am date, verfahren text, ja_stimmen int, nein_stimmen int,
  enthaltungen int, stichentscheid boolean, fundstelle text) returns uuid
  language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  neu uuid;
begin
  perform intern.foerderung_recht();
  insert into public.projekt_erhoehungen (wunsch_id, betrag, beschluss_am, verfahren, ja_stimmen, nein_stimmen, enthaltungen, stichentscheid,
    fundstelle, erfasst_von_mitglied)
  values (wunsch, betrag, beschluss_am, verfahren, ja_stimmen, coalesce(nein_stimmen, 0), coalesce(enthaltungen, 0),
    coalesce(stichentscheid, false), fundstelle, intern.eigenes_mitglied())
  returning id into neu;
  return neu;
end $$;
create function intern.projekt_erhoehung_loeschen(erhoehung uuid) returns void
  language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
begin
  perform intern.foerderung_recht();
  delete from public.projekt_erhoehungen e where e.id = erhoehung;
  if not found then
    raise exception 'Diese Erhöhung gibt es nicht.' using errcode = '23514';
  end if;
end $$;

-- Geld binden: Zweckbindung „aus Beschluss“ über den Rest des Budgets (Kassenwart, F59)
-- Satzung: § 2 Abs. 4
create function intern.projekt_binden(wunsch uuid) returns uuid
  language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  w public.foerderwuensche;
  rest bigint;
  neu uuid;
begin
  perform intern.projekt_kassenwart();
  select * into w from public.foerderwuensche x where x.id = wunsch for update;
  if w.id is null or w.stand not in ('beschlossen', 'umgesetzt') then
    raise exception 'Binden lässt sich nur ein Projekt vor dem Abrechnen.' using errcode = '23514';
  end if;
  -- gebunden wird mit den Angaben des ersten Beschlusses, also höchstens dessen Betrag (Erhöhungen haben eigene Beschlüsse)
  rest := least(intern.projekt_budget(w.id), w.betrag_beschlossen) - intern.projekt_ausgegeben(w.id);
  if rest <= 0 then
    raise exception 'Das Budget ist schon ausgegeben – nichts zu binden.' using errcode = '23514';
  end if;
  neu := intern.zweckbindung_anlegen('beschluss', w.titel, rest, null, w.beschluss_am, w.verfahren, w.ja_stimmen, w.nein_stimmen,
    w.stichentscheid);
  update public.foerderwuensche x set zweckbindung_id = neu where x.id = wunsch;
  return neu;
end $$;

-- Abrechnen (Kassenwart, F57): offene Zweckbindung auflösen, Rest wird frei; Prüfliste im Trigger
create function intern.projekt_abrechnen(wunsch uuid, am date, bericht text) returns void
  language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  w public.foerderwuensche;
  zrest bigint;
begin
  perform intern.projekt_kassenwart();
  select * into w from public.foerderwuensche x where x.id = wunsch for update;
  if w.id is null or w.stand <> 'umgesetzt' then
    raise exception 'Abrechnen lässt sich nur ein umgesetztes Projekt.' using errcode = '23514';
  end if;
  if exists (select 1 from public.zweckbindungen z where z.id = w.zweckbindung_id and z.aufgeloest_am is null) then
    select z.betrag - intern.zweckbindung_verwendet(z.id) into zrest from public.zweckbindungen z where z.id = w.zweckbindung_id;
    perform intern.zweckbindung_aufloesen(w.zweckbindung_id, 'erfuellt',
      case when zrest > 0 then 'Projekt abgerechnet – der Rest ist wieder frei verfügbar.' end, null, null, null);
  end if;
  update public.foerderwuensche x set stand = 'abgerechnet', abgerechnet_am = am, bericht = bericht where x.id = wunsch;
end $$;

-- Abrechnung zurücknehmen (anderes Vorstandsmitglied, mit Grund, F60); Prüfung im Trigger
create function intern.projekt_abrechnung_zuruecknehmen(wunsch uuid, grund text) returns void
  language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
begin
  perform intern.foerderung_recht();
  update public.foerderwuensche w set stand = 'umgesetzt', ruecknahme_grund = grund where w.id = wunsch and w.stand = 'abgerechnet';
  if not found then
    raise exception 'Nur eine Abrechnung lässt sich zurücknehmen.' using errcode = '23514';
  end if;
end $$;

create function public.projekt_zuordnen(wunsch uuid, buchung uuid, betrag bigint) returns uuid
  language sql security invoker set search_path = '' as $$ select intern.projekt_zuordnen(wunsch, buchung, betrag) $$;
create function public.projekt_loesen(ausgabe uuid, grund text) returns void
  language sql security invoker set search_path = '' as $$ select intern.projekt_loesen(ausgabe, grund) $$;
create function public.projekt_umgesetzt(wunsch uuid, am date, text text default null) returns void
  language sql security invoker set search_path = '' as $$ select intern.projekt_umgesetzt(wunsch, am, text) $$;
create function public.projekt_erhoehen(wunsch uuid, betrag bigint, beschluss_am date, verfahren text, ja_stimmen int,
  nein_stimmen int default 0, enthaltungen int default 0, stichentscheid boolean default false, fundstelle text default null) returns uuid
  language sql security invoker set search_path = '' as $$
  select intern.projekt_erhoehen(wunsch, betrag, beschluss_am, verfahren, ja_stimmen, nein_stimmen, enthaltungen, stichentscheid, fundstelle) $$;
create function public.projekt_erhoehung_loeschen(erhoehung uuid) returns void
  language sql security invoker set search_path = '' as $$ select intern.projekt_erhoehung_loeschen(erhoehung) $$;
create function public.projekt_binden(wunsch uuid) returns uuid
  language sql security invoker set search_path = '' as $$ select intern.projekt_binden(wunsch) $$;
create function public.projekt_abrechnen(wunsch uuid, am date, bericht text) returns void
  language sql security invoker set search_path = '' as $$ select intern.projekt_abrechnen(wunsch, am, bericht) $$;
create function public.projekt_abrechnung_zuruecknehmen(wunsch uuid, grund text) returns void
  language sql security invoker set search_path = '' as $$ select intern.projekt_abrechnung_zuruecknehmen(wunsch, grund) $$;

-- ---------------------------------------------------------------------------------------------------------------
-- Mittelverwendung je Jahr (nach Tag der Ausgabe; ideeller Bereich netto wie die Jahresrechnung)
-- Satzung: § 2 Abs. 2
-- ---------------------------------------------------------------------------------------------------------------

create function public.mittelverwendung(jahr int) returns jsonb
  language plpgsql stable security invoker set search_path = '' as $$
#variable_conflict use_variable
declare
  ergebnis jsonb;
begin
  if not (intern.ist_vorstand() or intern.ist_admin()) then
    raise exception 'Die Mittelverwendung lesen Vorstand und Administrator.' using errcode = '42501';
  end if;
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

revoke all on function intern.erhoehung_beschluss_pruefen(public.projekt_erhoehungen), intern.projekt_ausgabe_pruefen(),
  intern.projekt_ausgabe_unveraenderlich(), intern.storno_projekt_pruefen(), intern.projekt_erhoehung_pruefen(), intern.projekt_kassenwart(),
  intern.projekt_zuordnen(uuid, uuid, bigint), intern.projekt_loesen(uuid, text), intern.projekt_umgesetzt(uuid, date, text),
  intern.projekt_erhoehen(uuid, bigint, date, text, int, int, int, boolean, text), intern.projekt_erhoehung_loeschen(uuid),
  intern.projekt_binden(uuid), intern.projekt_abrechnen(uuid, date, text), intern.projekt_abrechnung_zuruecknehmen(uuid, text)
  from public, anon, authenticated;
grant execute on function intern.projekt_zuordnen(uuid, uuid, bigint), intern.projekt_loesen(uuid, text), intern.projekt_umgesetzt(uuid, date, text),
  intern.projekt_erhoehen(uuid, bigint, date, text, int, int, int, boolean, text), intern.projekt_erhoehung_loeschen(uuid),
  intern.projekt_binden(uuid), intern.projekt_abrechnen(uuid, date, text), intern.projekt_abrechnung_zuruecknehmen(uuid, text) to authenticated;
revoke all on function public.projekt_zuordnen(uuid, uuid, bigint), public.projekt_loesen(uuid, text), public.projekt_umgesetzt(uuid, date, text),
  public.projekt_erhoehen(uuid, bigint, date, text, int, int, int, boolean, text), public.projekt_erhoehung_loeschen(uuid),
  public.projekt_binden(uuid), public.projekt_abrechnen(uuid, date, text), public.projekt_abrechnung_zuruecknehmen(uuid, text),
  public.mittelverwendung(int) from public, anon;
grant execute on function public.projekt_zuordnen(uuid, uuid, bigint), public.projekt_loesen(uuid, text), public.projekt_umgesetzt(uuid, date, text),
  public.projekt_erhoehen(uuid, bigint, date, text, int, int, int, boolean, text), public.projekt_erhoehung_loeschen(uuid),
  public.projekt_binden(uuid), public.projekt_abrechnen(uuid, date, text), public.projekt_abrechnung_zuruecknehmen(uuid, text),
  public.mittelverwendung(int) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- Rechte
-- ---------------------------------------------------------------------------------------------------------------

alter table public.projekt_ausgaben enable row level security;
alter table public.projekt_erhoehungen enable row level security;
revoke all on public.projekt_ausgaben, public.projekt_erhoehungen, public.projekte_stand from anon, authenticated;
revoke insert, update, delete, truncate, trigger on public.projekt_ausgaben, public.projekt_erhoehungen from service_role;
grant select on public.projekt_ausgaben, public.projekt_erhoehungen, public.projekte_stand to authenticated;
create policy projekt_ausgaben_lesen on public.projekt_ausgaben for select to authenticated
  using ((select intern.ist_vorstand()) or (select intern.ist_admin()));
create policy projekt_erhoehungen_lesen on public.projekt_erhoehungen for select to authenticated
  using ((select intern.ist_vorstand()) or (select intern.ist_admin()));
create trigger protokoll after insert or update or delete on public.projekt_ausgaben
  for each row execute function intern.protokollieren('id');
create trigger protokoll after insert or update or delete on public.projekt_erhoehungen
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
      when tabelle in ('mandat_konten', 'lastschrift_laeufe', 'lastschriften', 'auslage_konten') then (select intern.hat_amt('kassenwart'))
      when tabelle = 'profile' then (select intern.hat_amt('vorsitz', 'stv_vorsitz')) or (select intern.ist_admin())
      else (select intern.ist_admin())
    end
  );
