-- M2b: Der Verlauf am Mitglied zeigt, wer geändert hat (Mockup M2, S3). Das Konto (auth.uid()) kann der Vorstand nicht
-- einem Namen zuordnen (profile lesen nur Vorsitz, Stellv., Administrator); das Mitglied der ändernden Person schon
-- (mitglieder liest der ganze Vorstand). Deshalb hält der Trigger zusätzlich dieses Mitglied fest (ADR 0011, Nachtrag).
alter table public.audit_log add column geaendert_von_mitglied uuid;
comment on column public.audit_log.geaendert_von_mitglied is 'Mitglied der ändernden Person (für die Anzeige des Namens im Verlauf); ohne Fremdschlüssel wie geaendert_von.';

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

-- Sonst ließe sich aus geaendert_von (Konto) und geaendert_von_mitglied die Zuordnung Konto ↔ Mitglied nachbauen,
-- die nur Vorsitz, Stellv. und Administrator (profile) lesen. Das Konto liest über die API deshalb niemand mehr;
-- der Administrator sieht es im SQL Editor.
revoke select on public.audit_log from authenticated;
grant select (id, tabelle, datensatz_id, mitglied_id, aktion, alt, neu, geaendert_von_mitglied, rolle, geaendert_am)
  on public.audit_log to authenticated;
