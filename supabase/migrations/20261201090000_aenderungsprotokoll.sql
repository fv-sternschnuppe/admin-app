-- G6 (ADR 0011): Änderungsprotokoll für alle fachlichen Tabellen.
-- Wer (Konto bzw. Datenbankrolle), wann, welche Tabelle, welcher Datensatz, was (nur die geänderten Felder).
-- Einträge sind über die API unveränderlich; gelöscht wird nach Konzept 3.3 (2 Jahre) – mit D2.

create table public.audit_log (
  id bigint generated always as identity primary key,
  tabelle text not null,
  datensatz_id text,          -- ID des Datensatzes (uuid; bei verein die feste 1)
  mitglied_id uuid,           -- betroffenes Mitglied (für Auskunft und Löschen je Mitglied, D1/D2); ohne Fremdschlüssel
  aktion text not null check (aktion in ('angelegt', 'geaendert', 'geloescht')),
  -- angelegt: neu = ganze Zeile; geändert: alt/neu nur die geänderten Felder; gelöscht: alt = ganze Zeile
  alt jsonb,
  neu jsonb,
  geaendert_von uuid,         -- Konto (auth.uid()); leer bei SQL, Edge Function (service_role) und Supabase Auth
  rolle text not null,        -- authenticated, service_role, postgres (SQL Editor, Migration), supabase_auth_admin …
  geaendert_am timestamptz not null default now()
);
comment on table public.audit_log is 'Änderungsprotokoll (ADR 0011); schreiben nur Trigger, lesen nach Tabelle und Amt.';
comment on column public.audit_log.geaendert_von is 'Konto der ändernden Person; ohne Fremdschlüssel, damit der Eintrag das Löschen des Kontos überdauert.';
create index audit_log_datensatz on public.audit_log (tabelle, datensatz_id, geaendert_am desc);
create index audit_log_am on public.audit_log (geaendert_am);
create index audit_log_mitglied on public.audit_log (mitglied_id) where mitglied_id is not null;

alter table public.audit_log enable row level security;
revoke all on public.audit_log from anon, authenticated, service_role;
grant select on public.audit_log to authenticated, service_role;  -- auch die Edge Functions ändern das Protokoll nicht

-- Lesen: Vorstand und Administrator lesen den Verlauf der Daten, die sie ohnehin sehen (Verein, Mitglieder, Ämter) –
-- bewusst auch frühere Werte und gelöschte Mitglieder (Nachvollziehbarkeit, ADR 0011); Verlauf der Verknüpfungen nur
-- Vorsitz, stellv. Vorsitz und Administrator (wie profile); alles andere (z. B. administratoren) nur Administratoren.
create policy audit_log_lesen on public.audit_log for select to authenticated
  using (
    case
      when tabelle in ('verein', 'mitglieder', 'aemter') then (select intern.ist_vorstand()) or (select intern.ist_admin())
      when tabelle = 'profile' then (select intern.hat_amt('vorsitz', 'stv_vorsitz')) or (select intern.ist_admin())
      else (select intern.ist_admin())
    end
  );

-- Trigger-Funktion: läuft als Eigentümer (schreibt trotz fehlender Rechte der aufrufenden Rolle). Die ursprüngliche
-- Rolle steht in der Einstellung `role` (SET ROLE durch PostgREST bzw. Tests), sonst ist es der angemeldete Benutzer.
create function intern.protokollieren() returns trigger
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

  insert into public.audit_log (tabelle, datensatz_id, mitglied_id, aktion, alt, neu, geaendert_von, rolle)
  values (
    tg_table_name,
    coalesce(nachher, vorher) ->> schluessel,
    (coalesce(nachher, vorher) ->> mitglied_spalte)::uuid,
    case tg_op when 'INSERT' then 'angelegt' when 'UPDATE' then 'geaendert' else 'geloescht' end,
    alt_teil, neu_teil, auth.uid(), rolle
  );
  return null;
end $$;
revoke all on function intern.protokollieren() from public, anon, authenticated;

-- Fachliche Tabellen (Argumente: Spalte mit der ID des Datensatzes, Spalte mit dem betroffenen Mitglied). Neue fachliche Tabellen bekommen den Trigger in
-- ihrer Migration; rls_ueberall prüft das. Ausgenommen sind Protokolle selbst (audit_log, einladungen).
create trigger protokoll after insert or update or delete on public.verein
  for each row execute function intern.protokollieren('id');
create trigger protokoll after insert or update or delete on public.mitglieder
  for each row execute function intern.protokollieren('id', 'id');
create trigger protokoll after insert or update or delete on public.aemter
  for each row execute function intern.protokollieren('id', 'mitglied_id');
create trigger protokoll after insert or update or delete on public.profile
  for each row execute function intern.protokollieren('user_id', 'mitglied_id');
create trigger protokoll after insert or update or delete on public.administratoren
  for each row execute function intern.protokollieren('user_id');

-- Am Protokoll vorbei: TRUNCATE löst keine Zeilentrigger aus, TRIGGER erlaubt das Abschalten. Beides braucht niemand
-- außer dem Eigentümer (SQL Editor) – auch nicht der service_role-Schlüssel der Edge Functions.
revoke truncate, trigger on public.verein, public.mitglieder, public.aemter, public.profile, public.administratoren,
  public.einladungen from anon, authenticated, service_role;
