-- B5b (ADR 0017, Mockup B5 S4/S5): Die Mandatsreferenz steht schon auf dem gedruckten Formular. Beim Drucken reserviert
-- der Kassenwart sie für das Mitglied (erneutes Drucken liefert dieselbe); „Mandat erfassen“ übernimmt die reservierte
-- Referenz. Reservierungen verschwinden mit dem Mitglied; jede Referenz bleibt einmalig. Die Reservierungen sind eine
-- technische Tabelle im Schema intern ohne Änderungsprotokoll (wie intern.mandatsreferenzen): Nachweis ist das Mandat.
-- Satzung: § 4 Abs. 2–3

create table intern.mandatsreferenzen_reserviert (
  referenz text primary key,
  mitglied_id uuid not null references public.mitglieder (id) on delete cascade,
  reserviert_am timestamptz not null default now()
);
alter table intern.mandatsreferenzen_reserviert enable row level security;
revoke all on intern.mandatsreferenzen_reserviert from public, anon, authenticated;

-- Mitglied, für das ein Mandat erfasst werden darf (wirksame, nicht beendete Mitgliedschaft)
create function intern.mandat_moeglich(mitglied uuid) returns boolean
  language sql stable set search_path = '' as $$
  select exists (select 1 from public.mitglieder m where m.id = mitglied and m.eingetreten_am is not null
                   and (m.ausgetreten_am is null or m.ausgetreten_am >= intern.heute()))
$$;
revoke all on function intern.mandat_moeglich(uuid) from public, anon, authenticated;

-- Referenz für das Formular: eine noch nicht verwendete Reservierung des Mitglieds oder eine neue
create function intern.mandatsreferenz_reservieren(mitglied uuid) returns text
  language plpgsql security definer set search_path = '' as $$
declare
  ref text;
begin
  if not intern.hat_amt('kassenwart') then
    raise exception 'Mandatsformulare druckt nur der Kassenwart.' using errcode = '42501';
  end if;
  if not intern.mandat_moeglich(mitglied) then
    raise exception 'Mandate nur für Mitglieder.' using errcode = '23514';
  end if;
  perform pg_advisory_xact_lock(hashtext('mandatsreferenz:' || mitglied::text));
  select r.referenz into ref from intern.mandatsreferenzen_reserviert r
   where r.mitglied_id = mitglied and not exists (select 1 from public.mandate m where m.referenz = r.referenz)
   order by r.reserviert_am desc limit 1;
  if ref is null then
    ref := intern.naechste_mandatsreferenz();
    insert into intern.mandatsreferenzen_reserviert (referenz, mitglied_id) values (ref, mitglied);
  end if;
  return ref;
end $$;
revoke all on function intern.mandatsreferenz_reservieren(uuid) from public, anon;
grant execute on function intern.mandatsreferenz_reservieren(uuid) to authenticated;

create function public.mandatsreferenz_reservieren(mitglied uuid) returns text
  language sql security invoker set search_path = '' as $$
  select intern.mandatsreferenz_reservieren(mitglied)
$$;
revoke all on function public.mandatsreferenz_reservieren(uuid) from public, anon;
grant execute on function public.mandatsreferenz_reservieren(uuid) to authenticated;

-- „Mandat erfassen“ mit der reservierten Referenz (sonst eine neue); sonst wie B5a.
-- Satzung: § 4 Abs. 2–3 und 9, § 5 Abs. 1–3
drop function public.mandat_erfassen(uuid, text, text, date, boolean);
drop function intern.mandat_anlegen(uuid, text, text, date, boolean);

create function intern.mandat_anlegen(mitglied uuid, kontoinhaber text, iban text, erteilt_am date, ersetzen boolean, referenz text)
  returns uuid
  language plpgsql security definer set search_path = '' as $$
declare
  m public.mitglieder;
  normal text := upper(regexp_replace(coalesce(iban, ''), '\s', '', 'g'));
  neu uuid;
  ref text := referenz;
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
  if not intern.mandat_moeglich(mitglied) then
    raise exception 'Mandate nur für Mitglieder.' using errcode = '23514';
  end if;
  if not (intern.iban_gueltig(normal) and intern.sepa_land(normal)) then
    raise exception 'IBAN ungültig oder nicht im SEPA-Raum.' using errcode = '23514';
  end if;
  if ref is not null and not exists (select 1 from intern.mandatsreferenzen_reserviert r
                                      where r.referenz = ref and r.mitglied_id = mitglied) then
    raise exception 'Diese Mandatsreferenz ist nicht für dieses Mitglied reserviert.' using errcode = '23514';
  end if;
  if ersetzen then
    update public.mandate x set beendet_am = intern.heute(), ende_grund = 'ersetzt'
     where x.mitglied_id = mitglied and x.beendet_am is null;
  end if;
  insert into public.mandate (mitglied_id, referenz, form, kontoinhaber, iban_kurz, erteilt_am, gueltig_ab)
  values (mitglied, coalesce(ref, intern.naechste_mandatsreferenz()), 'papier', btrim(kontoinhaber), intern.iban_kurz(normal), erteilt_am, intern.heute())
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
revoke all on function intern.mandat_anlegen(uuid, text, text, date, boolean, text) from public, anon;
grant execute on function intern.mandat_anlegen(uuid, text, text, date, boolean, text) to authenticated;

create function public.mandat_erfassen(mitglied uuid, kontoinhaber text, iban text, erteilt_am date, ersetzen boolean default false,
  referenz text default null)
  returns uuid
  language sql security invoker set search_path = '' as $$
  select intern.mandat_anlegen(mitglied, kontoinhaber, iban, erteilt_am, ersetzen, referenz)
$$;
revoke all on function public.mandat_erfassen(uuid, text, text, date, boolean, text) from public, anon;
grant execute on function public.mandat_erfassen(uuid, text, text, date, boolean, text) to authenticated;
