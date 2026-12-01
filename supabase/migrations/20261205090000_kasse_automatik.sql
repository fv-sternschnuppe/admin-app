-- K1c (ADR 0018, Mockup K1 S6): Zahlungen zum Beitrag buchen automatisch in der Kasse – Überweisung auf das
-- Girokonto, bar in die Barkasse, Storno der Zahlung als Gegenbuchung; „Einzug gutgeschrieben“ als eine Sammelbuchung
-- je Lauf, Rücklastschrift genau einmal als Ausgabe. Wer eine Zahlung erfassen darf (ADR 0015), löst die Buchung aus,
-- ohne selbst buchen zu dürfen. Vor dem Stichtag des Kontos entsteht keine Buchung (steckt im Anfangsbestand).
-- Automatisch gebucht wird erst, wenn der Kassenwart das Konto eingerichtet hat (Anfangsbestand und Stichtag);
-- die Einrichtung bucht Zahlungen, Läufe und Rücklastschriften ab dem Stichtag nach.
-- Satzung: § 5 Abs. 3, § 7 Abs. 2

alter table public.konten add column eingerichtet_am timestamptz;
comment on column public.konten.eingerichtet_am is 'Vom Kassenwart eingerichtet (Anfangsbestand, Stichtag); erst dann buchen Zahlungen automatisch (K1c).';
-- Konten, auf die schon gebucht wurde, gelten als eingerichtet
update public.konten k set eingerichtet_am = now() where exists (select 1 from public.buchungen b where b.konto_id = k.id);

-- Edge Functions (service_role) schreiben keine Zahlungen – sonst buchten sie über den Trigger in die Kasse (K1a)
revoke insert, update, delete on public.zahlungen from service_role;

-- Kategorien: eine Richtung darf auf „beides“ erweitert werden (ändert die Bedeutung alter Buchungen nicht);
-- Kategorien, die die App benutzt, behalten Bereich und Richtung sonst immer
create or replace function intern.kategorie_pruefen() returns trigger
  language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if old.schluessel is not null then
      raise exception 'Diese Kategorie benutzt die App selbst.' using errcode = '23514';
    end if;
    return old;
  end if;
  if new.schluessel is distinct from old.schluessel then
    raise exception 'Der Schlüssel einer Kategorie ändert sich nicht.' using errcode = '23514';
  end if;
  if (new.bereich, new.richtung) is distinct from (old.bereich, old.richtung)
     and not (new.bereich = old.bereich and new.richtung = 'beide')
     and (old.schluessel is not null or exists (select 1 from public.buchungen b where b.kategorie_id = old.id)) then
    raise exception 'Bereich und Richtung einer Kategorie mit Buchungen bleiben fest.' using errcode = '23514';
  end if;
  if new.schluessel is not null and not new.aktiv then
    raise exception 'Diese Kategorie benutzt die App selbst.' using errcode = '23514';
  end if;
  return new;
end $$;

-- Rücklastschriften buchen als Ausgabe in „Mitgliedsbeiträge“ (sie mindern die Beitragseinnahmen): Richtung „beides“.
-- Von Hand bucht der Kassenwart dort keine Ausgabe (keine Rückzahlung von Beiträgen, Satzung § 4 Abs. 5; s. buchen).
update public.kategorien set richtung = 'beide' where schluessel = 'mitgliedsbeitraege';

-- Einnahme bzw. Ausgabe buchen (wie K1a), aber keine Ausgabe in „Mitgliedsbeiträge“ von Hand
-- Satzung: § 4 Abs. 5, § 7 Abs. 2
create or replace function intern.buchen(datum date, konto uuid, betrag bigint, kategorie uuid, gegenpartei text, text text) returns uuid
  language plpgsql security definer set search_path = '' as $$
declare
  neu uuid;
begin
  if not intern.hat_amt('kassenwart') then
    raise exception 'Buchen darf nur der Kassenwart.' using errcode = '42501';
  end if;
  if betrag is null or betrag = 0 or kategorie is null then
    raise exception 'Betrag und Kategorie fehlen.' using errcode = '23514';
  end if;
  if betrag < 0 and exists (select 1 from public.kategorien x where x.id = kategorie and x.schluessel = 'mitgliedsbeitraege') then
    raise exception 'Beiträge werden nicht zurückgezahlt (§ 4 Abs. 5); Rücklastschriften bucht der Beitragslauf.' using errcode = '23514';
  end if;
  insert into public.buchungen (datum, konto_id, betrag, art, kategorie_id, gegenpartei, text)
  values (buchen.datum, konto, buchen.betrag, case when buchen.betrag > 0 then 'einnahme' else 'ausgabe' end, kategorie,
          btrim(buchen.gegenpartei), btrim(buchen.text))
  returning buchungen.id into neu;
  return neu;
end $$;

-- Name eines Mitglieds als Gegenpartei (nur der Name, keine Anschrift)
create function intern.mitglied_name(mitglied uuid) returns text
  language sql stable security definer set search_path = '' as $$
  select left(coalesce(nullif(btrim(case m.art when 'juristisch' then m.organisation else concat_ws(' ', m.vorname, m.nachname) end), ''), 'Mitglied'), 70)
    from public.mitglieder m where m.id = mitglied
$$;
revoke all on function intern.mitglied_name(uuid) from public, anon, authenticated;

-- Beitragsjahr als Text „03/2027–02/2028“
create function intern.beitragsjahr_text(beginn date) returns text
  language sql immutable set search_path = '' as $$
  select to_char(beginn, 'MM/YYYY') || '–' || to_char((beginn + interval '11 months')::date, 'MM/YYYY')
$$;
revoke all on function intern.beitragsjahr_text(date) from public, anon, authenticated;

-- Einnahme aus einer Zahlung (Überweisung → Girokonto, bar → Barkasse), wenn das Konto eingerichtet ist und der Eingang
-- ab dem Stichtag liegt; bei einer stornierten Zahlung zugleich die Gegenbuchung zum Datum der Einnahme
-- Satzung: § 5 Abs. 3, § 7 Abs. 2
create function intern.zahlung_einnahme(z public.zahlungen) returns void
  language plpgsql security definer set search_path = '' as $$
declare
  k public.konten;
  s public.sollstellungen;
  neu public.buchungen;
begin
  if z.art not in ('ueberweisung', 'bar') then
    return;
  end if;
  select * into k from public.konten x where x.art = case z.art when 'bar' then 'bar' else 'giro' end;
  if k.eingerichtet_am is null or z.eingang_am < k.stichtag then
    return;  -- noch nicht eingerichtet bzw. vor dem Stichtag (im Anfangsbestand enthalten)
  end if;
  select * into s from public.sollstellungen x where x.id = z.sollstellung_id;
  insert into public.buchungen (datum, konto_id, betrag, art, kategorie_id, gegenpartei, text, mitglied_id, zahlung_id)
  values (z.eingang_am, k.id, z.betrag, 'einnahme', (select x.id from public.kategorien x where x.schluessel = 'mitgliedsbeitraege'),
          intern.mitglied_name(z.mitglied_id),
          'Mitgliedsbeitrag ' || intern.beitragsjahr_text(s.beitragsjahr_beginn) || ' · ' || case z.art when 'bar' then 'bar' else 'Überweisung' end,
          z.mitglied_id, z.id)
  returning * into neu;
  if z.storniert_am is not null then
    perform intern.zahlung_storno_buchen(neu, z.storno_grund);
  end if;
end $$;

-- Gegenbuchung zum Storno einer Zahlung – zum Datum der stornierten Buchung (eine Fehleingabe bleibt so im richtigen
-- Geschäftsjahr; Jahressperre folgt mit K6)
create function intern.zahlung_storno_buchen(b public.buchungen, grund text) returns void
  language plpgsql security definer set search_path = '' as $$
begin
  if b.id is null or exists (select 1 from public.buchungen x where x.storno_von = b.id) then
    return;
  end if;
  insert into public.buchungen (datum, konto_id, betrag, art, kategorie_id, gegenpartei, text, mitglied_id, storno_von, storno_grund)
  values (b.datum, b.konto_id, -b.betrag, 'storno', b.kategorie_id, b.gegenpartei, 'Storno zu ' || b.nummer, b.mitglied_id, b.id,
          left(regexp_replace(coalesce(grund, 'Storno der Zahlung'), '[[:cntrl:]]', ' ', 'g'), 200));
end $$;

-- Sammelbuchung eines gutgeschriebenen Laufs (eingerichtetes Girokonto, ab dem Stichtag)
create function intern.lauf_buchen(lauf uuid) returns void
  language plpgsql security definer set search_path = '' as $$
declare
  la public.lastschrift_laeufe;
  k public.konten;
  summe bigint;
  n int;
begin
  select * into la from public.lastschrift_laeufe x where x.id = lauf;
  select * into k from public.konten x where x.art = 'giro';
  select coalesce(sum(l.betrag), 0), count(*) into summe, n from public.lastschriften l where l.lauf_id = lauf;
  if la.gutgeschrieben_am is null or n = 0 or k.eingerichtet_am is null or la.gutgeschrieben_am < k.stichtag then
    return;
  end if;
  insert into public.buchungen (datum, konto_id, betrag, art, kategorie_id, gegenpartei, text, lauf_id)
  values (la.gutgeschrieben_am, k.id, summe, 'einnahme', (select x.id from public.kategorien x where x.schluessel = 'mitgliedsbeitraege'),
          'Beitragslauf ' || to_char(la.monat, 'MM/YYYY'), 'Sammellastschrift · ' || n || case when n = 1 then ' Beitrag' else ' Beiträge' end, lauf);
end $$;

-- Ausgabe einer Rücklastschrift (eingerichtetes Girokonto, ab dem Stichtag); ohne Rückgabecode
create function intern.rueckgabe_buchen(lastschrift uuid) returns void
  language plpgsql security definer set search_path = '' as $$
declare
  l public.lastschriften;
  k public.konten;
begin
  select * into l from public.lastschriften x where x.id = lastschrift;
  select * into k from public.konten x where x.art = 'giro';
  if l.rueckgabe_am is null or k.eingerichtet_am is null or l.rueckgabe_am < k.stichtag then
    return;
  end if;
  insert into public.buchungen (datum, konto_id, betrag, art, kategorie_id, gegenpartei, text, mitglied_id, lastschrift_id)
  values (l.rueckgabe_am, k.id, -l.betrag, 'ausgabe', (select x.id from public.kategorien x where x.schluessel = 'mitgliedsbeitraege'),
          intern.mitglied_name(l.mitglied_id), 'Rücklastschrift', l.mitglied_id, l.id);
end $$;

-- Trigger: Zahlung erfasst → Einnahme; storniert → Gegenbuchung. Lastschrift-Zahlungen buchen nicht einzeln.
-- Satzung: § 5 Abs. 3, § 7 Abs. 2
create function intern.zahlung_buchen() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  if new.art not in ('ueberweisung', 'bar') then
    return null;
  end if;
  if tg_op = 'INSERT' then
    perform intern.zahlung_einnahme(new);
  elsif old.storniert_am is null and new.storniert_am is not null then
    perform intern.zahlung_storno_buchen((select x from public.buchungen x where x.zahlung_id = new.id), new.storno_grund);
  end if;
  return null;
end $$;
revoke all on function intern.zahlung_buchen(), intern.zahlung_einnahme(public.zahlungen), intern.zahlung_storno_buchen(public.buchungen, text),
  intern.lauf_buchen(uuid), intern.rueckgabe_buchen(uuid) from public, anon, authenticated;
create trigger zahlungen_buchen after insert or update on public.zahlungen
  for each row execute function intern.zahlung_buchen();

-- „Einzug gutgeschrieben“: wie bisher (ADR 0017), dazu eine Sammelbuchung auf dem Girokonto (ab dem Stichtag)
-- Satzung: § 5 Abs. 3, § 7 Abs. 2
create or replace function intern.lastschriftlauf_gutschreiben(lauf uuid, am date) returns void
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
  perform intern.lauf_buchen(lauf);
end $$;

-- Rücklastschrift: wie bisher (ADR 0017), dazu genau eine Ausgabe auf dem Girokonto (ab dem Stichtag); der
-- Rückgabecode steht nicht in der Buchung (wohl aber, wie seit ADR 0017, im Storno-Grund der Zahlung)
-- Satzung: § 4 Abs. 3 und 5, § 5 Abs. 3, § 7 Abs. 2
create or replace function intern.ruecklastschrift_erfassen(lastschrift uuid, am date, grund text) returns void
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
  perform intern.rueckgabe_buchen(lastschrift);
end $$;

-- Konto einrichten (Kassenwart): Anfangsbestand und Stichtag setzen, danach Zahlungen, Läufe und Rücklastschriften ab
-- dem Stichtag nachbuchen. Nur einmal; danach gelten die Regeln aus K1a (fest, sobald gebucht).
-- Satzung: § 7 Abs. 2
create function intern.konto_einrichten(konto uuid, anfangsbestand bigint, stichtag date) returns void
  language plpgsql security definer set search_path = '' as $$
declare
  k public.konten;
  z public.zahlungen;
  x uuid;
begin
  if not intern.hat_amt('kassenwart') then
    raise exception 'Konten richtet nur der Kassenwart ein.' using errcode = '42501';
  end if;
  select * into k from public.konten y where y.id = konto for update;
  if k.id is null or k.eingerichtet_am is not null or anfangsbestand is null or stichtag is null then
    raise exception 'Dieses Konto ist schon eingerichtet.' using errcode = '23514';
  end if;
  update public.konten y set anfangsbestand = konto_einrichten.anfangsbestand, stichtag = konto_einrichten.stichtag, eingerichtet_am = now()
   where y.id = konto;
  for z in select * from public.zahlungen y where y.art = case k.art when 'bar' then 'bar' else 'ueberweisung' end
            order by y.eingang_am, y.erfasst_am loop
    perform intern.zahlung_einnahme(z);
  end loop;
  if k.art = 'giro' then
    for x in select y.id from public.lastschrift_laeufe y where y.gutgeschrieben_am is not null order by y.gutgeschrieben_am loop
      perform intern.lauf_buchen(x);
    end loop;
    for x in select y.id from public.lastschriften y where y.rueckgabe_am is not null order by y.rueckgabe_am loop
      perform intern.rueckgabe_buchen(x);
    end loop;
  end if;
end $$;
revoke all on function intern.konto_einrichten(uuid, bigint, date) from public, anon;
grant execute on function intern.konto_einrichten(uuid, bigint, date) to authenticated;
create function public.konto_einrichten(konto uuid, anfangsbestand bigint, stichtag date) returns void
  language sql security invoker set search_path = '' as $$ select intern.konto_einrichten(konto, anfangsbestand, stichtag) $$;
revoke all on function public.konto_einrichten(uuid, bigint, date) from public, anon;
grant execute on function public.konto_einrichten(uuid, bigint, date) to authenticated;

-- Storno (K1a), aber Rücklastschrift-Buchungen wie Zahlungs-Buchungen nicht direkt (sie folgen der Rückgabe)
-- Satzung: § 1 Abs. 4, § 7 Abs. 2
create or replace function intern.buchung_stornieren(buchung uuid, grund text, datum date default null) returns uuid
  language plpgsql security definer set search_path = '' as $$
declare
  b public.buchungen;
  x public.buchungen;
  u uuid;
  neu uuid;
  erste uuid;
  g text := btrim(grund);
begin
  if not intern.hat_amt('kassenwart') then
    raise exception 'Stornieren darf nur der Kassenwart.' using errcode = '42501';
  end if;
  select * into b from public.buchungen y where y.id = buchung;
  if b.id is null or b.art = 'storno' or b.zahlung_id is not null or b.lastschrift_id is not null or g is null or length(g) not between 1 and 200
     or coalesce(datum, intern.heute()) < b.datum or coalesce(datum, intern.heute()) > intern.heute()
     or exists (select 1 from public.buchungen y where y.storno_von = b.id) then
    raise exception 'Diese Buchung lässt sich nicht stornieren.' using errcode = '23514';
  end if;
  if b.umbuchung_id is not null then
    u := gen_random_uuid();
  end if;
  for x in select * from public.buchungen y
            where (y.id = b.id or (b.umbuchung_id is not null and y.umbuchung_id = b.umbuchung_id and y.art = 'umbuchung'))
            order by y.betrag desc loop
    insert into public.buchungen (datum, konto_id, betrag, art, kategorie_id, gegenpartei, text, mitglied_id, umbuchung_id, storno_von, storno_grund)
    values (coalesce(buchung_stornieren.datum, intern.heute()), x.konto_id, -x.betrag, 'storno', x.kategorie_id, x.gegenpartei, 'Storno zu ' || x.nummer,
            x.mitglied_id, u, x.id, g)
    returning id into neu;
    erste := coalesce(erste, neu);
  end loop;
  return erste;
end $$;

