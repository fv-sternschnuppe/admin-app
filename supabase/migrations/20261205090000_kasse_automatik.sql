-- K1c (ADR 0018, Mockup K1 S6): Zahlungen zum Beitrag buchen automatisch in der Kasse – Überweisung auf das
-- Girokonto, bar in die Barkasse, Storno der Zahlung als Gegenbuchung; „Einzug gutgeschrieben“ als eine Sammelbuchung
-- je Lauf, Rücklastschrift genau einmal als Ausgabe. Wer eine Zahlung erfassen darf (ADR 0015), löst die Buchung aus,
-- ohne selbst buchen zu dürfen. Vor dem Stichtag des Kontos entsteht keine Buchung (steckt im Anfangsbestand).
-- Satzung: § 5 Abs. 3, § 7 Abs. 2

-- Rücklastschriften buchen als Ausgabe in „Mitgliedsbeiträge“ (sie mindern die Beitragseinnahmen): Richtung „beides“.
-- Die Oberfläche bietet die Kategorie bei Ausgaben nicht an (keine Rückzahlung von Beiträgen, Satzung § 4 Abs. 5);
-- die Prüfung „Richtung fest, sobald gebucht“ wird dafür einmalig umgangen – alte Buchungen ändern ihre Bedeutung nicht.
alter table public.kategorien disable trigger kategorien_pruefen;
update public.kategorien set richtung = 'beide' where schluessel = 'mitgliedsbeitraege';
alter table public.kategorien enable trigger kategorien_pruefen;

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

-- Zahlung (Überweisung, bar) erfasst → Einnahme; storniert → Gegenbuchung. Lastschrift-Zahlungen buchen nicht einzeln.
-- Satzung: § 5 Abs. 3, § 7 Abs. 2
create function intern.zahlung_buchen() returns trigger
  language plpgsql security definer set search_path = '' as $$
declare
  k public.konten;
  s public.sollstellungen;
  b public.buchungen;
begin
  if new.art not in ('ueberweisung', 'bar') then
    return null;
  end if;
  if tg_op = 'INSERT' then
    select * into k from public.konten x where x.art = case new.art when 'bar' then 'bar' else 'giro' end;
    if new.eingang_am < k.stichtag then
      return null;  -- vor dem Stichtag: im Anfangsbestand enthalten
    end if;
    select * into s from public.sollstellungen x where x.id = new.sollstellung_id;
    insert into public.buchungen (datum, konto_id, betrag, art, kategorie_id, gegenpartei, text, mitglied_id, zahlung_id)
    values (new.eingang_am, k.id, new.betrag, 'einnahme', (select x.id from public.kategorien x where x.schluessel = 'mitgliedsbeitraege'),
            intern.mitglied_name(new.mitglied_id),
            'Mitgliedsbeitrag ' || intern.beitragsjahr_text(s.beitragsjahr_beginn) || ' · ' || case new.art when 'bar' then 'bar' else 'Überweisung' end,
            new.mitglied_id, new.id);
  elsif old.storniert_am is null and new.storniert_am is not null then
    select * into b from public.buchungen x where x.zahlung_id = new.id;
    if b.id is null or exists (select 1 from public.buchungen x where x.storno_von = b.id) then
      return null;  -- vor dem Stichtag nicht gebucht bzw. schon storniert
    end if;
    insert into public.buchungen (datum, konto_id, betrag, art, kategorie_id, gegenpartei, text, mitglied_id, storno_von, storno_grund)
    values (intern.heute(), b.konto_id, -b.betrag, 'storno', b.kategorie_id, b.gegenpartei, 'Storno zu ' || b.nummer, b.mitglied_id, b.id,
            left(new.storno_grund, 200));
  end if;
  return null;
end $$;
revoke all on function intern.zahlung_buchen() from public, anon, authenticated;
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
  k public.konten;
  summe bigint := 0;
  n int := 0;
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
    summe := summe + l.betrag;
    n := n + 1;
  end loop;
  update public.lastschrift_laeufe x set gutgeschrieben_am = am where x.id = lauf;
  select * into k from public.konten x where x.art = 'giro';
  if n > 0 and am >= k.stichtag then
    insert into public.buchungen (datum, konto_id, betrag, art, kategorie_id, gegenpartei, text, lauf_id)
    values (am, k.id, summe, 'einnahme', (select x.id from public.kategorien x where x.schluessel = 'mitgliedsbeitraege'),
            'Beitragslauf ' || to_char(la.monat, 'MM/YYYY'), 'Sammellastschrift · ' || n || case when n = 1 then ' Beitrag' else ' Beiträge' end, lauf);
  end if;
end $$;

-- Rücklastschrift: wie bisher (ADR 0017), dazu genau eine Ausgabe auf dem Girokonto (ab dem Stichtag); der
-- Rückgabecode bleibt in lastschriften (nur Kassenwart), nicht im Buchungstext
-- Satzung: § 4 Abs. 3 und 5, § 5 Abs. 3, § 7 Abs. 2
create or replace function intern.ruecklastschrift_erfassen(lastschrift uuid, am date, grund text) returns void
  language plpgsql security definer set search_path = '' as $$
declare
  l public.lastschriften;
  la public.lastschrift_laeufe;
  k public.konten;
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
  select * into k from public.konten x where x.art = 'giro';
  if am >= k.stichtag then
    insert into public.buchungen (datum, konto_id, betrag, art, kategorie_id, gegenpartei, text, mitglied_id, lastschrift_id)
    values (am, k.id, -l.betrag, 'ausgabe', (select x.id from public.kategorien x where x.schluessel = 'mitgliedsbeitraege'),
            intern.mitglied_name(l.mitglied_id), 'Rücklastschrift', l.mitglied_id, l.id);
  end if;
end $$;
