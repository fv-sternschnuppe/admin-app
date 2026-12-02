-- K6a (ADR 0022): Jahresabschluss – Jahresrechnung (Bestände je Konto, Einnahmen und Ausgaben je Kategorie, gebundene
-- Mittel zum 31.12.), Abschluss durch den Kassenwart mit bestätigten Endbeständen (F38, vor der Kassenprüfung F40),
-- danach Sperre für Buchungen, Belege, Zweckbindungen und Konten im Jahr; Wiederöffnen des letzten abgeschlossenen
-- Jahres nur mit Antrag des Kassenwarts und Freigabe durch Vorsitz oder Stellvertretung (F39).
-- Satzung: § 1 Abs. 4, § 7 Abs. 2, § 9

-- ---------------------------------------------------------------------------------------------------------------
-- Tabelle
-- ---------------------------------------------------------------------------------------------------------------

create table public.jahresabschluesse (
  id uuid primary key default gen_random_uuid(),
  jahr smallint not null check (jahr between 2000 and 2999),
  abgeschlossen_am timestamptz not null default now(),
  abgeschlossen_von_mitglied uuid not null,
  -- Stand der Jahresrechnung beim Abschluss (ohne Gegenparteien)
  rechnung jsonb not null,
  oeffnen_grund text check (oeffnen_grund is null or (length(btrim(oeffnen_grund)) between 1 and 200 and oeffnen_grund !~ '[[:cntrl:]]')),
  oeffnen_beantragt_am timestamptz,
  oeffnen_beantragt_von_mitglied uuid,
  wiedergeoeffnet_am timestamptz,
  wiedergeoeffnet_von_mitglied uuid,
  check (num_nonnulls(oeffnen_grund, oeffnen_beantragt_am, oeffnen_beantragt_von_mitglied) in (0, 3)),
  check (num_nonnulls(wiedergeoeffnet_am, wiedergeoeffnet_von_mitglied) in (0, 2)),
  check (wiedergeoeffnet_am is null or oeffnen_beantragt_am is not null),
  check (wiedergeoeffnet_von_mitglied is distinct from oeffnen_beantragt_von_mitglied or wiedergeoeffnet_von_mitglied is null)
);
-- höchstens ein gültiger Abschluss je Jahr; nach dem Wiederöffnen bleibt die Zeile als Verlauf
create unique index jahresabschluesse_gueltig on public.jahresabschluesse (jahr) where wiedergeoeffnet_am is null;
comment on table public.jahresabschluesse is 'Abgeschlossene Geschäftsjahre mit dem Stand der Jahresrechnung; Wiederöffnen mit Antrag und Freigabe (ADR 0022).';

-- Ist das Jahr abgeschlossen? Bis zu welchem Jahr ist alles abgeschlossen? Unabhängig von der RLS des Aufrufers (für die
-- Trigger der Sperre); liefert nur ja/nein bzw. ein Jahr.
create function intern.jahr_gesperrt(j int) returns boolean
  language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.jahresabschluesse a where a.jahr = j and a.wiedergeoeffnet_am is null)
$$;
create function intern.gesperrt_bis() returns int
  language sql stable security definer set search_path = '' as $$
  select max(a.jahr)::int from public.jahresabschluesse a where a.wiedergeoeffnet_am is null
$$;
-- nur für die Trigger und Funktionen (security definer); nicht direkt aufrufbar
revoke all on function intern.jahr_gesperrt(int), intern.gesperrt_bis() from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- Jahresrechnung (mit den Rechten der lesenden Person; im Abschluss mit denen der Funktion)
-- ---------------------------------------------------------------------------------------------------------------

-- Konten: eingerichtet, Stichtag bis 31.12.; Anfang 01.01. bzw. Stichtag; ein Storno zählt auf der Seite der stornierten
-- Buchung, im Jahr seines Datums. Kategorien: Einnahmen und Ausgaben (Ausgaben negativ), Umbuchungen in keinem Bereich.
-- Zweckbindungen: Rest zum 31.12. (Verwendungen mit Ausgaben bis 31.12., die bis dahin nicht storniert sind).
-- Satzung: § 1 Abs. 4, § 7 Abs. 2
create function intern.jahresrechnung_berechnen(j int) returns jsonb
  language sql stable security invoker set search_path = '' as $$
  with grenzen as (select make_date(j, 1, 1) as anfang, make_date(j, 12, 31) as ende),
  b as (
    -- eine Rücklastschrift mindert die Beitragseinnahmen (netto, wie js/regeln/kasse.js „seite“)
    select x.*, case when x.lastschrift_id is not null then 'einnahme' when x.art = 'storno' then o.art else x.art end as seite
      from public.buchungen x left join public.buchungen o on o.id = x.storno_von
     where x.jahr = j
  ),
  konten as (
    select k.id, k.bezeichnung, k.art, greatest(k.stichtag, g.anfang) as anfang_am,
           (k.anfangsbestand + coalesce((select sum(y.betrag) from public.buchungen y where y.konto_id = k.id and y.datum < g.anfang), 0))::bigint as anfang,
           coalesce((select sum(b.betrag) from b where b.konto_id = k.id and b.seite = 'einnahme'), 0)::bigint as einnahmen,
           coalesce((select sum(b.betrag) from b where b.konto_id = k.id and b.seite = 'ausgabe'), 0)::bigint as ausgaben,
           coalesce((select sum(b.betrag) from b where b.konto_id = k.id and b.seite = 'umbuchung'), 0)::bigint as umbuchungen
      from public.konten k, grenzen g
     where k.eingerichtet_am is not null and k.stichtag <= g.ende
  ),
  kategorien as (
    select c.id, c.name, c.bereich,
           coalesce(sum(b.betrag) filter (where b.seite = 'einnahme'), 0)::bigint as einnahmen,
           coalesce(sum(b.betrag) filter (where b.seite = 'ausgabe'), 0)::bigint as ausgaben
      from b join public.kategorien c on c.id = b.kategorie_id
     group by c.id, c.name, c.bereich
  ),
  bindungen as (
    select z.id, z.bezeichnung, z.art, z.seit, s.nummer as buchung_nummer,
           (z.betrag - coalesce((
              select sum(v.betrag) from public.zweckbindung_verwendungen v join public.buchungen a on a.id = v.buchung_id
               where v.zweckbindung_id = z.id and v.geloest_am is null and a.datum <= g.ende
                 and not exists (select 1 from public.buchungen r where r.storno_von = a.id and r.datum <= g.ende)), 0))::bigint as rest
      from public.zweckbindungen z left join public.buchungen s on s.id = z.buchung_id, grenzen g
     where z.seit <= g.ende
       and (z.aufgeloest_am is null or (z.aufloesung_grund <> 'fehler' and (z.aufgeloest_am at time zone 'Europe/Berlin')::date > g.ende))
  )
  select jsonb_build_object(
    'jahr', j,
    'konten', coalesce((select jsonb_agg(jsonb_build_object('id', k.id, 'bezeichnung', k.bezeichnung, 'art', k.art, 'anfang_am', k.anfang_am,
                 'anfang', k.anfang, 'einnahmen', k.einnahmen, 'ausgaben', k.ausgaben, 'umbuchungen', k.umbuchungen,
                 'ende', k.anfang + k.einnahmen + k.ausgaben + k.umbuchungen) order by k.art desc) from konten k), '[]'::jsonb),
    'kategorien', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'bereich', c.bereich,
                 'einnahmen', c.einnahmen, 'ausgaben', c.ausgaben) order by c.bereich, c.name) from kategorien c), '[]'::jsonb),
    'zweckbindungen', coalesce((select jsonb_agg(jsonb_build_object('id', z.id, 'bezeichnung', z.bezeichnung, 'art', z.art, 'seit', z.seit,
                 'buchung_nummer', z.buchung_nummer, 'rest', z.rest) order by z.seit, z.bezeichnung) from bindungen z where z.rest > 0), '[]'::jsonb)
  )
$$;
revoke all on function intern.jahresrechnung_berechnen(int) from public, anon;
grant execute on function intern.jahresrechnung_berechnen(int) to authenticated;

-- Lesen: abgeschlossenes Jahr aus dem Abschluss, sonst berechnet; 'abgeschlossen' sagt, welches
create function public.jahresrechnung(jahr int) returns jsonb
  language plpgsql stable security invoker set search_path = '' as $$
begin
  if not (intern.ist_vorstand() or intern.ist_admin()) then
    raise exception 'Die Jahresrechnung lesen Vorstand und Administrator.' using errcode = '42501';
  end if;
  return coalesce(
    (select a.rechnung || jsonb_build_object('abgeschlossen', true) from public.jahresabschluesse a
      where a.jahr = jahresrechnung.jahr and a.wiedergeoeffnet_am is null),
    intern.jahresrechnung_berechnen(jahresrechnung.jahr) || jsonb_build_object('abgeschlossen', false));
end $$;
revoke all on function public.jahresrechnung(int) from public, anon;
grant execute on function public.jahresrechnung(int) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- Trigger: Abschluss prüfen (auch im SQL Editor), unveränderlich bis auf Antrag, Rücknahme und Freigabe
-- ---------------------------------------------------------------------------------------------------------------

-- Satzung: § 1 Abs. 4, § 7 Abs. 2
create function intern.jahresabschluss_pruefen() returns trigger
  language plpgsql security definer set search_path = '' as $$
declare
  erstes int;
begin
  new.abgeschlossen_am := now();
  new.abgeschlossen_von_mitglied := intern.eigenes_mitglied();
  if new.abgeschlossen_von_mitglied is null then
    raise exception 'Abschließen nur mit eigenem Mitglied.' using errcode = '42501';
  end if;
  new.oeffnen_grund := null; new.oeffnen_beantragt_am := null; new.oeffnen_beantragt_von_mitglied := null;
  new.wiedergeoeffnet_am := null; new.wiedergeoeffnet_von_mitglied := null;
  perform pg_advisory_xact_lock(hashtext('jahresabschluss'));
  if new.jahr >= extract(year from intern.heute()) then
    raise exception 'Abschließen lässt sich nur ein vergangenes Geschäftsjahr.' using errcode = '23514';
  end if;
  if intern.jahr_gesperrt(new.jahr) then
    raise exception 'Das Geschäftsjahr % ist schon abgeschlossen.', new.jahr using errcode = '23514';
  end if;
  -- solange das Wiederöffnen eines Jahres beantragt ist, kein weiterer Abschluss (sonst stünde danach ein offenes Jahr
  -- vor einem abgeschlossenen)
  if exists (select 1 from public.jahresabschluesse a where a.wiedergeoeffnet_am is null and a.oeffnen_beantragt_am is not null) then
    raise exception 'Für ein Jahr ist das Wiederöffnen beantragt – erst darüber entscheiden.' using errcode = '23514';
  end if;
  select min(extract(year from k.stichtag))::int into erstes from public.konten k where k.eingerichtet_am is not null;
  if erstes is null or new.jahr < erstes then
    raise exception 'Vor dem ersten Stichtag eines Kontos gibt es nichts abzuschließen.' using errcode = '23514';
  end if;
  if new.jahr > erstes and not intern.jahr_gesperrt(new.jahr - 1) then
    raise exception 'Erst das Geschäftsjahr % abschließen.', new.jahr - 1 using errcode = '23514';
  end if;
  -- Belegpflicht (ADR 0019): jede nicht stornierte Ausgabe hat einen Beleg; Rücklastschriften belegt der Kontoauszug
  if exists (select 1 from public.buchungen b
              where b.jahr = new.jahr and b.art = 'ausgabe' and b.lastschrift_id is null
                and not exists (select 1 from public.buchungen s where s.storno_von = b.id)
                and not exists (select 1 from public.belege l where l.buchung_id = b.id and l.rueckzug_freigegeben_am is null)) then
    raise exception 'Nicht jede Ausgabe hat einen Beleg – erst Beleg oder Eigenbeleg nachreichen.' using errcode = '23514';
  end if;
  if exists (select 1 from public.belege l join public.buchungen b on b.id = l.buchung_id
              where b.jahr = new.jahr and l.rueckzug_beantragt_am is not null and l.rueckzug_freigegeben_am is null) then
    raise exception 'Ein Beleg aus dem Jahr wartet auf die Freigabe zum Zurückziehen.' using errcode = '23514';
  end if;
  new.rechnung := intern.jahresrechnung_berechnen(new.jahr);
  return new;
end $$;
create trigger jahresabschluesse_pruefen before insert on public.jahresabschluesse
  for each row execute function intern.jahresabschluss_pruefen();

create function intern.jahresabschluss_unveraenderlich() returns trigger
  language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and current_setting('intern.jahresabschluss', true) = 'an' and old.wiedergeoeffnet_am is null
     and (new.id, new.jahr, new.abgeschlossen_am, new.abgeschlossen_von_mitglied, new.rechnung)
         is not distinct from (old.id, old.jahr, old.abgeschlossen_am, old.abgeschlossen_von_mitglied, old.rechnung)
     and (
       -- Antrag
       (old.oeffnen_beantragt_am is null and new.oeffnen_beantragt_am is not null and new.wiedergeoeffnet_am is null)
       -- Rücknahme bzw. Ablehnung
       or (old.oeffnen_beantragt_am is not null and new.oeffnen_beantragt_am is null and new.oeffnen_grund is null
           and new.oeffnen_beantragt_von_mitglied is null and new.wiedergeoeffnet_am is null)
       -- Freigabe durch eine andere Person
       or (old.oeffnen_beantragt_am is not null
           and (new.oeffnen_grund, new.oeffnen_beantragt_am, new.oeffnen_beantragt_von_mitglied)
               is not distinct from (old.oeffnen_grund, old.oeffnen_beantragt_am, old.oeffnen_beantragt_von_mitglied)
           and new.wiedergeoeffnet_am is not null and new.wiedergeoeffnet_von_mitglied is not null)) then
    return new;
  end if;
  raise exception 'Ein Jahresabschluss wird nicht geändert oder gelöscht – nur mit Freigabe wieder geöffnet.' using errcode = '42501';
end $$;
create trigger jahresabschluesse_unveraenderlich before update or delete on public.jahresabschluesse
  for each row execute function intern.jahresabschluss_unveraenderlich();
create trigger jahresabschluesse_nicht_leeren before truncate on public.jahresabschluesse
  for each statement execute function intern.jahresabschluss_unveraenderlich();

-- ---------------------------------------------------------------------------------------------------------------
-- Sperre im abgeschlossenen Jahr (für alle, auch im SQL Editor)
-- ---------------------------------------------------------------------------------------------------------------

-- Buchungen mit Datum im Jahr: von Hand, Umbuchung, Storno und automatisch (Zahlung, Lauf, Rücklastschrift, Erstattung)
create function intern.buchung_sperre() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  if new.datum is not null and intern.jahr_gesperrt(extract(year from new.datum)::int) then
    raise exception 'Das Geschäftsjahr % ist abgeschlossen – bitte ein Datum ab %.', extract(year from new.datum),
      to_char(make_date(intern.gesperrt_bis() + 1, 1, 1), 'DD.MM.YYYY') using errcode = '23514';
  end if;
  return new;
end $$;
-- Name vor „buchungen_pruefen“: keine Buchungsnummer für eine abgelehnte Buchung
create trigger buchungen_jahressperre before insert on public.buchungen
  for each row execute function intern.buchung_sperre();

-- Belege an Buchungen aus dem Jahr: anhängen und zurückziehen
create function intern.beleg_sperre() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  if intern.jahr_gesperrt((select b.jahr from public.buchungen b where b.id = new.buchung_id)) then
    raise exception 'Das Geschäftsjahr dieser Buchung ist abgeschlossen – Belege bleiben, wie sie sind.' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger belege_jahressperre before insert or update on public.belege
  for each row execute function intern.beleg_sperre();

-- Zweckbindungen ab einem Tag im Jahr (Name nach „zweckbindungen_pruefen“, das bei Spenden „seit“ setzt)
create function intern.zweckbindung_sperre() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  if new.seit is not null and intern.jahr_gesperrt(extract(year from new.seit)::int) then
    raise exception 'Das Geschäftsjahr % ist abgeschlossen – keine neue Zweckbindung mit Beginn darin.', extract(year from new.seit)
      using errcode = '23514';
  end if;
  return new;
end $$;
create trigger zweckbindungen_sperre before insert on public.zweckbindungen
  for each row execute function intern.zweckbindung_sperre();

-- Verwendungen (zuordnen, lösen) zu Ausgaben aus dem Jahr
create function intern.verwendung_sperre() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  if intern.jahr_gesperrt((select b.jahr from public.buchungen b where b.id = new.buchung_id)) then
    raise exception 'Das Geschäftsjahr dieser Ausgabe ist abgeschlossen – die Zuordnung bleibt, wie sie ist.' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger verwendungen_sperre before insert or update on public.zweckbindung_verwendungen
  for each row execute function intern.verwendung_sperre();

-- Konten: Anfangsbestand, Stichtag und Einrichten nicht in oder vor einem abgeschlossenen Jahr
create function intern.konto_sperre() returns trigger
  language plpgsql security definer set search_path = '' as $$
declare
  bis int := intern.gesperrt_bis();
begin
  if bis is not null
     and (new.anfangsbestand, new.stichtag, new.eingerichtet_am) is distinct from (old.anfangsbestand, old.stichtag, old.eingerichtet_am)
     and (extract(year from new.stichtag) <= bis or (old.eingerichtet_am is not null and extract(year from old.stichtag) <= bis)) then
    raise exception 'Das Geschäftsjahr % ist abgeschlossen – Stichtag frühestens %.', bis, to_char(make_date(bis + 1, 1, 1), 'DD.MM.YYYY')
      using errcode = '23514';
  end if;
  return new;
end $$;
create trigger konten_sperre before update on public.konten
  for each row execute function intern.konto_sperre();

-- Storno einer Zahlung: Gegenbuchung zum Datum der Einnahme, liegt dieses in einem abgeschlossenen Jahr zum heutigen Tag
-- Satzung: § 5 Abs. 3, § 7 Abs. 2
create or replace function intern.zahlung_storno_buchen(b public.buchungen, grund text) returns void
  language plpgsql security definer set search_path = '' as $$
begin
  if b.id is null or exists (select 1 from public.buchungen x where x.storno_von = b.id) then
    return;
  end if;
  insert into public.buchungen (datum, konto_id, betrag, art, kategorie_id, gegenpartei, text, mitglied_id, storno_von, storno_grund)
  values (case when intern.jahr_gesperrt(b.jahr) then intern.heute() else b.datum end, b.konto_id, -b.betrag, 'storno', b.kategorie_id,
          b.gegenpartei, 'Storno zu ' || b.nummer, b.mitglied_id, b.id,
          left(regexp_replace(coalesce(grund, 'Storno der Zahlung'), '[[:cntrl:]]', ' ', 'g'), 200));
end $$;
revoke all on function intern.zahlung_storno_buchen(public.buchungen, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- Funktionen: abschließen (Kassenwart, F38), wiederöffnen (Antrag Kassenwart, Freigabe Vorsitz/Stellvertretung, F39)
-- ---------------------------------------------------------------------------------------------------------------

-- bestaende: {"<konto-id>": <Endbestand in Cent laut Kontoauszug bzw. gezählter Barkasse>, …} für jedes Konto der Rechnung
-- Satzung: § 7 Abs. 2
create function intern.jahr_abschliessen(jahr int, bestaende jsonb) returns uuid
  language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  r jsonb;
  k jsonb;
  neu uuid;
begin
  if not intern.hat_amt('kassenwart') then
    raise exception 'Ein Geschäftsjahr schließt der Kassenwart ab.' using errcode = '42501';
  end if;
  -- erst eintragen (der Trigger prüft Jahr, Vorjahr und Belege und speichert den Stand), dann die Endbestände vergleichen
  insert into public.jahresabschluesse (jahr, abgeschlossen_von_mitglied, rechnung)
  values (jahr, intern.eigenes_mitglied(), '{}')
  returning id, rechnung into neu, r;
  for k in select * from jsonb_array_elements(r -> 'konten') loop
    if jsonb_typeof(bestaende -> (k ->> 'id')) is distinct from 'number'
       or (bestaende ->> (k ->> 'id'))::numeric is distinct from (k ->> 'ende')::numeric then
      raise exception 'Der Endbestand von „%“ stimmt nicht mit der Kasse überein – erst die Abweichung buchen.', k ->> 'bezeichnung'
        using errcode = '23514';
    end if;
  end loop;
  return neu;
end $$;
create function public.jahr_abschliessen(jahr int, bestaende jsonb) returns uuid
  language sql security invoker set search_path = '' as $$ select intern.jahr_abschliessen(jahr, bestaende) $$;

-- Antrag: nur das letzte abgeschlossene Jahr (sonst stimmten die Anfangsbestände des Folgejahres nicht mehr)
create function intern.jahr_oeffnen_beantragen(jahr int, grund text) returns void
  language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
begin
  if not intern.hat_amt('kassenwart') or intern.eigenes_mitglied() is null then
    raise exception 'Das Wiederöffnen beantragt der Kassenwart.' using errcode = '42501';
  end if;
  if jahr is distinct from intern.gesperrt_bis() then
    raise exception 'Wieder öffnen lässt sich nur das letzte abgeschlossene Geschäftsjahr.' using errcode = '23514';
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
create function public.jahr_oeffnen_beantragen(jahr int, grund text) returns void
  language sql security invoker set search_path = '' as $$ select intern.jahr_oeffnen_beantragen(jahr, grund) $$;

-- Rücknahme (Kassenwart) bzw. Ablehnung (Vorsitz, Stellvertretung)
create function intern.jahr_oeffnen_zuruecknehmen(jahr int) returns void
  language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
begin
  if not intern.hat_amt('kassenwart', 'vorsitz', 'stv_vorsitz') or intern.eigenes_mitglied() is null then
    raise exception 'Zurücknehmen darf der Kassenwart, ablehnen Vorsitz oder Stellvertretung.' using errcode = '42501';
  end if;
  perform set_config('intern.jahresabschluss', 'an', true);
  update public.jahresabschluesse a set oeffnen_grund = null, oeffnen_beantragt_am = null, oeffnen_beantragt_von_mitglied = null
   where a.jahr = jahr and a.wiedergeoeffnet_am is null and a.oeffnen_beantragt_am is not null;
  if not found then
    raise exception 'Für dieses Jahr ist kein Wiederöffnen beantragt.' using errcode = '23514';
  end if;
  perform set_config('intern.jahresabschluss', '', true);
end $$;
create function public.jahr_oeffnen_zuruecknehmen(jahr int) returns void
  language sql security invoker set search_path = '' as $$ select intern.jahr_oeffnen_zuruecknehmen(jahr) $$;

-- Freigabe: Vorsitz oder Stellvertretung, nicht wer beantragt hat (Vier-Augen-Prinzip). „Nur solange die Kassenprüfung
-- offen ist“ prüft die Datenbank ab K7.
create function intern.jahr_oeffnen_freigeben(jahr int) returns void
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
  if a.oeffnen_beantragt_von_mitglied = intern.eigenes_mitglied() then
    raise exception 'Wer das Wiederöffnen beantragt hat, gibt es nicht selbst frei.' using errcode = '42501';
  end if;
  perform set_config('intern.jahresabschluss', 'an', true);
  update public.jahresabschluesse x set wiedergeoeffnet_am = now(), wiedergeoeffnet_von_mitglied = intern.eigenes_mitglied()
   where x.id = a.id;
  perform set_config('intern.jahresabschluss', '', true);
end $$;
create function public.jahr_oeffnen_freigeben(jahr int) returns void
  language sql security invoker set search_path = '' as $$ select intern.jahr_oeffnen_freigeben(jahr) $$;

revoke all on function intern.jahr_abschliessen(int, jsonb), intern.jahr_oeffnen_beantragen(int, text), intern.jahr_oeffnen_zuruecknehmen(int),
  intern.jahr_oeffnen_freigeben(int) from public, anon;
grant execute on function intern.jahr_abschliessen(int, jsonb), intern.jahr_oeffnen_beantragen(int, text), intern.jahr_oeffnen_zuruecknehmen(int),
  intern.jahr_oeffnen_freigeben(int) to authenticated;
revoke all on function intern.jahresabschluss_pruefen(), intern.jahresabschluss_unveraenderlich(), intern.buchung_sperre(), intern.beleg_sperre(),
  intern.zweckbindung_sperre(), intern.verwendung_sperre(), intern.konto_sperre() from public, anon, authenticated;
revoke all on function public.jahr_abschliessen(int, jsonb), public.jahr_oeffnen_beantragen(int, text), public.jahr_oeffnen_zuruecknehmen(int),
  public.jahr_oeffnen_freigeben(int) from public, anon;
grant execute on function public.jahr_abschliessen(int, jsonb), public.jahr_oeffnen_beantragen(int, text), public.jahr_oeffnen_zuruecknehmen(int),
  public.jahr_oeffnen_freigeben(int) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- Rechte
-- ---------------------------------------------------------------------------------------------------------------

alter table public.jahresabschluesse enable row level security;
revoke all on public.jahresabschluesse from anon, authenticated;
revoke insert, update, delete, truncate, trigger on public.jahresabschluesse from service_role;
grant select on public.jahresabschluesse to authenticated;
create policy jahresabschluesse_lesen on public.jahresabschluesse for select to authenticated
  using ((select intern.ist_vorstand()) or (select intern.ist_admin()));
create trigger protokoll after insert or update or delete on public.jahresabschluesse
  for each row execute function intern.protokollieren('id');

drop policy audit_log_lesen on public.audit_log;
create policy audit_log_lesen on public.audit_log for select to authenticated
  using (
    case
      when tabelle in ('verein', 'mitglieder', 'aemter', 'mindestbeitraege', 'beitraege', 'nachlaesse', 'sollstellungen', 'zahlungen',
                       'mahnungen', 'verein_intern', 'mandate', 'vorabinformationen', 'konten', 'kategorien', 'buchungen', 'belege', 'auslagen',
                       'zweckbindungen', 'zweckbindung_verwendungen', 'jahresabschluesse')
        then (select intern.ist_vorstand()) or (select intern.ist_admin())
      when tabelle in ('mandat_konten', 'lastschrift_laeufe', 'lastschriften', 'auslage_konten') then (select intern.hat_amt('kassenwart'))
      when tabelle = 'profile' then (select intern.hat_amt('vorsitz', 'stv_vorsitz')) or (select intern.ist_admin())
      else (select intern.ist_admin())
    end
  );
