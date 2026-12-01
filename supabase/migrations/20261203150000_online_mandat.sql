-- B5c (ADR 0017, Mockup B5 S11–S14): Online-Mandat im Formular „Mitglied werden“. Wer online beantragt, erteilt das
-- SEPA-Lastschriftmandat im Formular (Pflicht; überweisen nur mit Papier-Antrag). Das Mandat hängt am Antrag und
-- verschwindet mit ihm (Ablehnung, Rückzug, Spam). Mit der Annahme vergibt die Datenbank die Mandatsreferenz (sie steht
-- in der Aufnahmebestätigung), mit der Aushändigung wird das Mandat gültig: Vorabinformation „Aufnahme“ mit Betrag und
-- erstem Einzug – frühestens am ersten Monatsersten mindestens 14 Tage nach der Aushändigung (Stundung, F23).
-- Satzung: § 4 Abs. 1–2, § 5 Abs. 1–3

-- Referenz schon vor der Gültigkeit (Online-Mandat zwischen Annahme und Aushändigung); gültig nie ohne Referenz
alter table public.mandate drop constraint mandate_check3;
alter table public.mandate add constraint mandate_gueltig_mit_referenz check (gueltig_ab is null or referenz is not null);

-- Fassung des Mandatstexts im Formular (js/texte.js); eine neue Fassung braucht eine neue Nummer hier und dort
create function intern.mandat_fassung() returns integer
  language sql immutable set search_path = '' as $$ select 1 $$;
revoke all on function intern.mandat_fassung() from public, anon, authenticated;
grant execute on function intern.mandat_fassung() to service_role;
grant execute on function intern.iban_gueltig(text) to service_role;
-- Trigger an mandate/mandat_konten setzen den Erfasser (für service_role leer)
grant execute on function intern.eigenes_mitglied() to service_role;

-- Einen Aufruf des Formulars verarbeiten (nur service_role, aus der Edge Function `beitreten`) – wie bisher (ADR 0012,
-- 0014), dazu das Online-Mandat: Kontoinhaber (1–70 Zeichen), IBAN (Prüfziffer, SEPA-Raum), Erklärung und Fassung.
create or replace function public.beitritt_anlegen(absender text, eingabe jsonb) returns text
  language plpgsql security invoker set search_path = '' as $$
declare
  nat boolean;
  t text;
  beitrag integer;
  iban text;
  inhaber text;
  neu uuid;
  mandat uuid;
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
  if jsonb_typeof(eingabe -> 'beitrag') is distinct from 'number' then
    raise exception 'Eingabe unvollständig.' using errcode = '23514';
  end if;
  if (eingabe ->> 'beitrag')::numeric <> trunc((eingabe ->> 'beitrag')::numeric)
     or (eingabe ->> 'beitrag')::numeric not between 1 and 1000000 then
    raise exception 'Eingabe unvollständig.' using errcode = '23514';
  end if;
  -- Online-Mandat (Pflicht): Erklärung, aktuelle Fassung, Kontoinhaber, IBAN – geprüft wie in der Edge Function
  iban := upper(regexp_replace(coalesce(eingabe ->> 'iban', ''), '\s', '', 'g'));
  inhaber := btrim(coalesce(eingabe ->> 'kontoinhaber', ''));
  if (eingabe -> 'mandat') is distinct from 'true'::jsonb
     or (eingabe -> 'mandat_fassung') is distinct from to_jsonb(intern.mandat_fassung())
     or length(inhaber) not between 1 and 70 or inhaber ~ '[[:cntrl:]]'
     or not (intern.iban_gueltig(iban) and intern.sepa_land(iban)) then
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
  )
  returning id into neu;
  -- Nachweis statt Unterschrift: Zeitpunkt, Fassung des Mandatstexts, bestätigte Erklärung – keine IP-Adresse
  insert into public.mandate (mitglied_id, form, kontoinhaber, iban_kurz, erteilt_am, online_nachweis)
  values (neu, 'online', inhaber, intern.iban_kurz(iban), intern.heute(),
          jsonb_build_object('zeitpunkt', now(), 'fassung', intern.mandat_fassung(), 'erklaerung', 'kontoinhaber_oder_verfuegungsberechtigt'))
  returning id into mandat;
  insert into public.mandat_konten (mandat_id, iban) values (mandat, iban);
  return 'eingegangen';
end $$;

-- Annahme (beantragt → aufgenommen): Mandatsreferenz für das Online-Mandat (steht in der Aufnahmebestätigung).
-- Aushändigung (aufgenommen → aktiv): Mandat gültig, erster Einzug frühestens 14 Tage nach der Aushändigung,
-- Vorabinformation „Aufnahme“. security definer, weil jedes Vorstandsmitglied annimmt bzw. aushändigt; schreibt nur
-- Mandat, Einzugsmonat und Vorabinformation dieses Mitglieds. Läuft nach der Übernahme des Beitrags (Name des Triggers).
-- Satzung: § 4 Abs. 2, § 5 Abs. 1–3
create function intern.online_mandat_aufnahme() returns trigger
  language plpgsql security definer set search_path = '' as $$
declare
  ma public.mandate;
  b public.beitraege;
  beginn date;
  frueh date;
  erster date;
  betrag int;
begin
  select * into ma from public.mandate x
   where x.mitglied_id = new.id and x.form = 'online' and x.beendet_am is null and x.gueltig_ab is null;
  if ma.id is null then
    return null;
  end if;
  if old.status = 'beantragt' and new.status = 'aufgenommen' and ma.referenz is null then
    update public.mandate x set referenz = intern.naechste_mandatsreferenz() where x.id = ma.id;
  elsif old.status = 'aufgenommen' and new.status = 'aktiv' and old.eingetreten_am is null and new.eingetreten_am is not null then
    beginn := date_trunc('month', new.eingetreten_am)::date;
    frueh := new.eingetreten_am + 14;
    erster := case when beginn >= frueh then beginn
                   when date_trunc('month', frueh)::date = frueh then frueh
                   else (date_trunc('month', frueh) + interval '1 month')::date end;
    update public.mandate x set referenz = coalesce(x.referenz, intern.naechste_mandatsreferenz()), gueltig_ab = new.eingetreten_am
     where x.id = ma.id;
    update public.beitraege x set einzugsmonat = extract(month from erster)::smallint
     where x.mitglied_id = new.id and x.einzugsmonat <> extract(month from erster);
    select * into b from public.beitraege x where x.mitglied_id = new.id;
    betrag := intern.sollbetrag(coalesce(b.betrag, 0), intern.mindestbeitrag_am(beginn), null, null);
    insert into public.vorabinformationen (mandat_id, betrag, einzugsmonat, erster_einzug, mitgeteilt_am, form)
    values (ma.id, betrag, extract(month from erster)::smallint, erster, new.eingetreten_am, 'aufnahme');
  end if;
  return null;
end $$;
revoke all on function intern.online_mandat_aufnahme() from public, anon, authenticated;
create trigger mitglieder_online_mandat_aufnahme after update of status on public.mitglieder
  for each row execute function intern.online_mandat_aufnahme();

-- Spam verwerfen (ADR 0012): Auch die mit dem Antrag gelöschten Zeilen (Online-Mandat, Konto) bleiben nicht im
-- Protokoll – die Kaskade läuft nach dem Trigger an mitglieder, der sich den verworfenen Antrag für die Transaktion merkt.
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
    -- Zeilen, die mit dem Antrag gelöscht werden (z. B. Online-Mandat), laufen danach durch diesen Trigger: merken
    perform set_config('intern.verworfen', vorher ->> 'id', true);
    return null;
  end if;
  -- mit einem verworfenen Online-Antrag gelöschte Zeilen (Kaskade) nicht protokollieren (B5c, ADR 0012/0017)
  if tg_op = 'DELETE' and mitglied_spalte is not null
     and vorher ->> mitglied_spalte = nullif(current_setting('intern.verworfen', true), '') then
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
