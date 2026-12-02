-- K2b (ADR 0019): Pflicht „Ausgabe von Hand nur mit Beleg“ – jetzt, da die Oberfläche Belege hochladen kann. Ohne
-- Beleg erstellt der Kassenwart einen Eigenbeleg (Vorlage in der App) und lädt ihn hoch. Nicht betroffen: Einnahmen,
-- Umbuchungen, Gegenbuchungen und automatische Buchungen (Zahlung, Lauf, Rücklastschrift).
-- Satzung: § 4 Abs. 5, § 7 Abs. 2
create or replace function intern.buchen(datum date, konto uuid, betrag bigint, kategorie uuid, gegenpartei text, text text, belege jsonb default '[]')
  returns uuid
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
  if betrag < 0 and (buchen.belege is null or jsonb_typeof(buchen.belege) <> 'array' or jsonb_array_length(buchen.belege) = 0) then
    raise exception 'Ausgaben brauchen einen Beleg – ohne Quittung einen Eigenbeleg.' using errcode = '23514';
  end if;
  insert into public.buchungen (datum, konto_id, betrag, art, kategorie_id, gegenpartei, text)
  values (buchen.datum, konto, buchen.betrag, case when buchen.betrag > 0 then 'einnahme' else 'ausgabe' end, kategorie,
          btrim(buchen.gegenpartei), btrim(buchen.text))
  returning buchungen.id into neu;
  perform intern.belege_eintragen(neu, coalesce(buchen.belege, '[]'));
  return neu;
end $$;
