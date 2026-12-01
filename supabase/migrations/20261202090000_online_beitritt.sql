-- M6a (ADR 0012): Online-Beitrittserklärung. Anträge aus dem öffentlichen Formular legt nur die Edge Function
-- `beitreten` über public.beitritt_anlegen an (service_role): feste Werte, Begrenzung, Dubletten ohne Auskunft – in
-- einer Transaktion. „Online“ kann sonst niemand setzen; unentschiedene Online-Anträge darf jedes Vorstandsmitglied
-- als Spam verwerfen, im Änderungsprotokoll bleibt dann nur „gelöscht“ mit Person und Zeitpunkt.
-- Satzung: § 4 Abs. 1–2

alter table public.mitglieder
  add column satzung_anerkannt boolean not null default false,
  -- Online nur mit den Erklärungen aus dem Formular (Satzung anerkannt, Datenschutzhinweise zur Kenntnis genommen)
  add constraint mitglieder_online check (antrag_form is distinct from 'online' or (datenschutzhinweis and satzung_anerkannt));
comment on column public.mitglieder.satzung_anerkannt is 'Im Online-Formular erklärt: Ziele fördern, Satzung anerkannt (§ 4 Abs. 1). Setzt nur beitritt_anlegen.';

-- Anlegen über die API nur mit den bisherigen Spalten (nicht satzung_anerkannt); ändern ohnehin nur freigegebene Spalten
revoke insert on public.mitglieder from authenticated;
grant insert (id, art, vorname, nachname, organisation, email, eingetreten_am, ausgetreten_am, strasse, plz, ort, telefon,
  ansprechperson, volljaehrig, status, antrag_am, antrag_form, datenschutzhinweis, beschluss_am, beschluss_form,
  ausgehaendigt_am, aushaendigung_art, kuendigung_am, kuendigung_form, ausschluss_am, ausschluss_form, ausschluss_ja,
  ausschluss_nein) on public.mitglieder to authenticated;

-- „Online“ setzt nur das Formular: angemeldete Nutzer dürfen einen Antrag weder als „online“ anlegen noch einen
-- Online-Antrag auf eine andere Form umstellen (sonst ließe sich ein Papier-Antrag samt Protokoll verwerfen).
create function intern.online_pruefen() returns trigger
  language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon')
     and ((tg_op = 'INSERT' and new.antrag_form = 'online')
          or (tg_op = 'UPDATE' and (new.antrag_form = 'online') is distinct from (old.antrag_form = 'online'))) then
    raise exception 'Online-Anträge entstehen nur über das öffentliche Formular.' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger mitglieder_online_pruefen before insert or update of antrag_form on public.mitglieder
  for each row execute function intern.online_pruefen();
revoke all on function intern.online_pruefen() from public, anon, authenticated;

-- Begrenzung (ADR 0012): Versuche je Absender (Hash aus IP-Adresse, Datum und Secret – nie die Adresse selbst).
-- Nur die Funktion beitritt_anlegen (service_role) liest und schreibt; nicht über die API erreichbar (Schema intern).
create table intern.beitritt_versuche (
  absender text not null check (absender ~ '^[0-9a-f]{64}$|^unbekannt$'),
  am timestamptz not null default now()
);
create index beitritt_versuche_am on intern.beitritt_versuche (am);
alter table intern.beitritt_versuche enable row level security;
comment on table intern.beitritt_versuche is 'Aufrufe des Online-Formulars für die Begrenzung (ADR 0012); Hash statt IP-Adresse, nach 24 Stunden gelöscht.';
revoke all on intern.beitritt_versuche from public, anon, authenticated;
grant usage on schema intern to service_role;
grant select, insert, delete on intern.beitritt_versuche to service_role;

-- Einen Aufruf des Formulars verarbeiten (nur service_role, aus der Edge Function `beitreten`).
-- absender: Hash (64 Hex-Zeichen) oder 'unbekannt'; eingabe: geprüfte Felder des Formulars oder null (nur zählen:
-- ungültige Eingabe, verstecktes Feld gefüllt, zu schnell ausgefüllt).
-- Ergebnis: 'zu-viele' | 'gezaehlt' (eingabe null) | 'eingegangen' (angelegt oder Dublette – dieselbe Antwort).
create function public.beitritt_anlegen(absender text, eingabe jsonb) returns text
  language plpgsql security invoker set search_path = '' as $$
declare
  nat boolean;
  t text;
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
  -- Dublette: offener Antrag oder bestehende Mitgliedschaft mit derselben Adresse → nichts anlegen, gleiche Antwort
  t := lower(btrim(eingabe ->> 'email'));
  if exists (select 1 from public.mitglieder m where lower(btrim(m.email)) = t
               and m.status in ('beantragt', 'aufgenommen', 'aktiv', 'gekuendigt')) then
    return 'eingegangen';
  end if;

  insert into public.mitglieder (art, vorname, nachname, organisation, ansprechperson, strasse, plz, ort, email, telefon,
    volljaehrig, status, antrag_am, antrag_form, datenschutzhinweis, satzung_anerkannt)
  values (
    (eingabe ->> 'art')::public.mitglied_art,
    case when nat then nullif(btrim(eingabe ->> 'vorname'), '') end,
    case when nat then nullif(btrim(eingabe ->> 'nachname'), '') end,
    case when not nat then nullif(btrim(eingabe ->> 'organisation'), '') end,
    case when not nat then nullif(btrim(eingabe ->> 'ansprechperson'), '') end,
    nullif(btrim(eingabe ->> 'strasse'), ''), nullif(btrim(eingabe ->> 'plz'), ''), nullif(btrim(eingabe ->> 'ort'), ''),
    btrim(eingabe ->> 'email'), nullif(btrim(eingabe ->> 'telefon'), ''),
    case when nat then true end,
    'beantragt', (now() at time zone 'Europe/Berlin')::date, 'online', true, true
  );
  return 'eingegangen';
end $$;
revoke all on function public.beitritt_anlegen(text, jsonb) from public, anon, authenticated;
grant execute on function public.beitritt_anlegen(text, jsonb) to service_role;
comment on function public.beitritt_anlegen(text, jsonb) is 'Online-Aufnahmeantrag anlegen (ADR 0012) – nur service_role (Edge Function beitreten).';

-- Spam verwerfen: jedes Vorstandsmitglied, nur unentschiedene Online-Anträge (sonst löscht weiter nur der Administrator)
create policy mitglieder_spam_verwerfen on public.mitglieder for delete to authenticated
  using ((select intern.ist_vorstand()) and status = 'beantragt' and antrag_form = 'online' and beschluss_am is null);

-- Protokoll: Wird ein unentschiedener Online-Antrag in der App verworfen, entfallen die Einträge zu diesem Datensatz
-- (sonst blieben die Angaben zwei Jahre gespeichert); es bleibt ein Eintrag „gelöscht“ mit Person und Zeitpunkt, ohne
-- Angaben und ohne Bezug auf das Mitglied (ADR 0011, Nachtrag M6a). Löschen im SQL Editor bleibt unverändert.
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
