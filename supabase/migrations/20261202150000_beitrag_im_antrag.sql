-- B2c (ADR 0014): Beitrag im Aufnahmeantrag. Der Beitrag je Beitragsjahr laut Antrag liegt am Antrag
-- (mitglieder.antrag_beitrag), folgt dessen Rechten und verschwindet mit ihm; mit der Aushändigung der
-- Aufnahmebestätigung wird er in public.beitraege übernommen (Einzugsmonat = Beitrittsmonat).
-- Satzung: § 4 Abs. 1–2, § 5 Abs. 1–3

alter table public.mitglieder
  add column antrag_beitrag integer check (antrag_beitrag > 0);
comment on column public.mitglieder.antrag_beitrag is 'Beitrag je Beitragsjahr laut Antrag in Cent (§ 5 Abs. 1, ADR 0014); mit der Aushändigung in beitraege übernommen.';

grant insert (antrag_beitrag), update (antrag_beitrag) on public.mitglieder to authenticated;

-- Beitrag laut Antrag: nur am Antrag, dort Pflicht (Eingaben über die API), nie unter dem Mindestbeitrag am Tag des
-- Antrags, nicht wieder leeren, nach der Aufnahme nicht mehr ändern.
-- Satzung: § 5 Abs. 1–2
create function intern.antrag_beitrag_pruefen() returns trigger
  language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.antrag_beitrag is not null and new.status <> 'beantragt' then
      raise exception 'Einen Beitrag laut Antrag gibt es nur bei einem Antrag.' using errcode = '23514';
    end if;
    if new.status = 'beantragt' and new.antrag_beitrag is null and current_user in ('authenticated', 'anon') then
      raise exception 'Bitte den Beitrag laut Antrag angeben (§ 5 Abs. 1).' using errcode = '23514';
    end if;
  else
    if old.antrag_beitrag is not null and new.antrag_beitrag is null then
      raise exception 'Der Beitrag laut Antrag lässt sich nicht leeren.' using errcode = '23514';
    end if;
    if new.antrag_beitrag is distinct from old.antrag_beitrag and old.eingetreten_am is not null then
      raise exception 'Nach der Aufnahme gilt der Beitrag des Mitglieds – bitte dort ändern.' using errcode = '23514';
    end if;
  end if;
  if new.antrag_beitrag is not null and new.eingetreten_am is null
     and (tg_op = 'INSERT' or new.antrag_beitrag is distinct from old.antrag_beitrag or new.antrag_am is distinct from old.antrag_am)
     and new.antrag_beitrag < intern.mindestbeitrag_am(coalesce(new.antrag_am, intern.heute())) then
    raise exception 'Der Beitrag liegt unter dem Mindestbeitrag (§ 5 Abs. 1).' using errcode = '23514';
  end if;
  return new;
end $$;
revoke all on function intern.antrag_beitrag_pruefen() from public, anon, authenticated;
create trigger mitglieder_antrag_beitrag_pruefen before insert or update of antrag_beitrag, antrag_am on public.mitglieder
  for each row execute function intern.antrag_beitrag_pruefen();

-- Übernahme: nur beim Übergang „aufgenommen“ → „aktiv“ mit der Aushändigung (nie beim Anlegen eines Mitglieds).
-- security definer, weil auch der Schriftwart aushändigen, aber keinen Beitrag anlegen darf; schreibt nur diese Zeile.
-- Satzung: § 4 Abs. 2, § 5 Abs. 1
create function intern.antrag_beitrag_uebernehmen() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  if old.status = 'aufgenommen' and new.status = 'aktiv' and old.eingetreten_am is null
     and new.eingetreten_am is not null and new.antrag_beitrag is not null then
    insert into public.beitraege (mitglied_id, betrag, einzugsmonat, erklaert_am)
    values (new.id, new.antrag_beitrag, extract(month from new.eingetreten_am)::smallint, new.antrag_am)
    on conflict (mitglied_id) do nothing;
  end if;
  return null;
end $$;
revoke all on function intern.antrag_beitrag_uebernehmen() from public, anon, authenticated;
create trigger mitglieder_antrag_beitrag_uebernehmen after update of status on public.mitglieder
  for each row execute function intern.antrag_beitrag_uebernehmen();

-- Mindestbeitrag nur für Eingaben über die API prüfen: die Übernahme aus dem Antrag behält die damals zulässige Höhe;
-- liegt sie inzwischen darunter, setzt die Sollstellung den Mindestbeitrag an (F24, ADR 0013/0014).
-- Satzung: § 5 Abs. 1
create or replace function intern.beitrag_pruefen() returns trigger
  language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon') and new.mitglied_id = intern.eigenes_mitglied() then
    raise exception 'Den eigenen Beitrag trägt ein anderes Vorstandsmitglied ein.' using errcode = '42501';
  end if;
  if current_user in ('authenticated', 'anon') and (tg_op = 'INSERT' or new.betrag is distinct from old.betrag)
     and new.betrag < intern.mindestbeitrag_am(intern.heute()) then
    raise exception 'Der Beitrag liegt unter dem Mindestbeitrag (§ 5 Abs. 1).' using errcode = '23514';
  end if;
  return new;
end $$;

-- Mindestbeitrag ohne Anmeldung lesen (Vorbelegung im Formular „Mitglied werden“): anon nur Betrag und Gültigkeit;
-- angemeldete Personen ohne Amt sehen auch Datum und Stimmen des MV-Beschlusses (keine Personendaten).
-- Bewusste Ausnahme von „nie pauschal authenticated“ (ADR 0014): keine Personendaten, öffentlich beschlossen – kein Muster.
grant select (betrag, gueltig_ab) on public.mindestbeitraege to anon;
create policy mindestbeitraege_lesen_alle on public.mindestbeitraege for select to anon, authenticated using (true);

-- Online-Antrag mit Beitrag (ADR 0014): Mindestbeitrag in beitritt_anlegen
grant execute on function intern.heute(), intern.mindestbeitrag_am(date) to service_role;

-- Einen Aufruf des Formulars verarbeiten (nur service_role, aus der Edge Function `beitreten`).
-- Ergebnis zusätzlich 'beitrag-zu-niedrig' (gezählt, nichts angelegt).
create or replace function public.beitritt_anlegen(absender text, eingabe jsonb) returns text
  language plpgsql security invoker set search_path = '' as $$
declare
  nat boolean;
  t text;
  beitrag integer;
begin
  -- parallele Aufrufe nacheinander: Grenzen und Dublettenprüfung gelten auch bei gleichzeitigen Anfragen
  perform pg_advisory_xact_lock(hashtext('public.beitritt_anlegen'));
  delete from intern.beitritt_versuche v where v.am < now() - interval '24 hours';
  if (select count(*) from intern.beitritt_versuche v where v.absender = beitritt_anlegen.absender and v.am > now() - interval '1 hour') >= 3
     or (select count(*) from intern.beitritt_versuche) >= 50 then
    return 'zu-viele';
  end if;
  insert into intern.beitritt_versuche (absender) values (beitritt_anlegen.absender);
  if eingabe is null then
    return 'gezaehlt';
  end if;
  if (select count(*) from public.mitglieder m where m.status = 'beantragt' and m.antrag_form = 'online') >= 30 then
    return 'zu-viele';
  end if;

  nat := eingabe ->> 'art' = 'natuerlich';
  if coalesce(eingabe ->> 'art', '') not in ('natuerlich', 'juristisch')
     or nullif(btrim(eingabe ->> 'email'), '') is null
     or (nat and (eingabe -> 'volljaehrig') is distinct from 'true'::jsonb)
     or (eingabe -> 'satzung') is distinct from 'true'::jsonb
     or (eingabe -> 'datenschutz') is distinct from 'true'::jsonb then
    raise exception 'Eingabe unvollständig.' using errcode = '23514';
  end if;
  -- Beitrag je Beitragsjahr (Cent, ADR 0014): ganze Zahl bis 10 000 € prüft schon die Edge Function; den
  -- Mindestbeitrag prüft nur die Datenbank – ohne Exception, damit der Versuch gezählt bleibt
  -- erst den Typ prüfen, dann umwandeln (Postgres garantiert keine Reihenfolge in einer or-Kette)
  if jsonb_typeof(eingabe -> 'beitrag') is distinct from 'number' then
    raise exception 'Eingabe unvollständig.' using errcode = '23514';
  end if;
  if (eingabe ->> 'beitrag')::numeric <> trunc((eingabe ->> 'beitrag')::numeric)
     or (eingabe ->> 'beitrag')::numeric not between 1 and 1000000 then
    raise exception 'Eingabe unvollständig.' using errcode = '23514';
  end if;
  beitrag := (eingabe ->> 'beitrag')::integer;
  if beitrag < intern.mindestbeitrag_am(intern.heute()) then
    return 'beitrag-zu-niedrig';
  end if;
  -- Dublette: offener Antrag oder bestehende Mitgliedschaft mit derselben Adresse → nichts anlegen, gleiche Antwort
  t := lower(btrim(eingabe ->> 'email'));
  if exists (select 1 from public.mitglieder m where lower(btrim(m.email)) = t
               and m.status in ('beantragt', 'aufgenommen', 'aktiv', 'gekuendigt')) then
    return 'eingegangen';
  end if;

  insert into public.mitglieder (art, vorname, nachname, organisation, ansprechperson, strasse, plz, ort, email, telefon,
    volljaehrig, status, antrag_am, antrag_form, datenschutzhinweis, satzung_anerkannt, antrag_beitrag)
  values (
    (eingabe ->> 'art')::public.mitglied_art,
    case when nat then nullif(btrim(eingabe ->> 'vorname'), '') end,
    case when nat then nullif(btrim(eingabe ->> 'nachname'), '') end,
    case when not nat then nullif(btrim(eingabe ->> 'organisation'), '') end,
    case when not nat then nullif(btrim(eingabe ->> 'ansprechperson'), '') end,
    nullif(btrim(eingabe ->> 'strasse'), ''), nullif(btrim(eingabe ->> 'plz'), ''), nullif(btrim(eingabe ->> 'ort'), ''),
    btrim(eingabe ->> 'email'), nullif(btrim(eingabe ->> 'telefon'), ''),
    case when nat then true end,
    'beantragt', intern.heute(), 'online', true, true, beitrag
  );
  return 'eingegangen';
end $$;
