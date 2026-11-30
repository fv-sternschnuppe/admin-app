-- M4a (ADR 0009, Nachtrag M4): Ende der Mitgliedschaft nach Satzung § 4 Abs. 3–5 und Mockup M4.
-- Kündigung (Eingang, Form) → Ende zum 31.12. bzw. Folgejahr (F13); Ausschluss mit Zweidrittelmehrheit der gültigen
-- Stimmen am Tag des Beschlusses (F14, keine Gründe in der App); Tod bzw. Erlöschen mit Datum. Das Austrittsdatum
-- setzt die Datenbank aus dem Status; Ämter enden mit der Mitgliedschaft (Trigger aus G5a, § 7 Abs. 1).

alter table public.mitglieder
  add column kuendigung_am date,
  add column kuendigung_form text check (kuendigung_form in ('brief', 'email')),
  add column ausschluss_am date,
  add column ausschluss_form text check (ausschluss_form in ('sitzung', 'umlauf')),
  add column ausschluss_ja smallint check (ausschluss_ja >= 0),
  add column ausschluss_nein smallint check (ausschluss_nein >= 0);

comment on column public.mitglieder.kuendigung_am is 'Eingang der schriftlichen Kündigung beim Verein (§ 4 Abs. 3); Ende daraus berechnet (F13).';
comment on column public.mitglieder.ausschluss_am is 'Beschluss des Vorstands über den Ausschluss (§ 4 Abs. 3–4); Gründe nur im Protokoll, nicht hier.';

-- Bestand: Mitglieder mit eingetragenem Austritt gelten als gekündigt bzw. (Datum vorbei) ausgetreten
update public.mitglieder set status = case when ausgetreten_am < intern.heute() then 'ausgetreten'::public.mitglied_status else 'gekuendigt' end
  where status = 'aktiv' and ausgetreten_am is not null;

alter table public.mitglieder
  add constraint mitglieder_ende_je_status check (
    status not in ('gekuendigt', 'ausgeschlossen', 'verstorben', 'erloschen', 'ausgetreten') or ausgetreten_am is not null),
  -- Angaben zum Ende nur bei einem Ende (keine bedeutungslosen Angaben an aktiven Mitgliedern)
  add constraint mitglieder_kuendigung_je_status check (
    (kuendigung_am is null and kuendigung_form is null) or status in ('gekuendigt', 'ausgetreten', 'ausgeschlossen', 'verstorben', 'erloschen')),
  add constraint mitglieder_ausschluss_je_status check (
    (ausschluss_am is null and ausschluss_form is null and ausschluss_ja is null and ausschluss_nein is null) or status = 'ausgeschlossen');

grant update (kuendigung_am, kuendigung_form, ausschluss_am, ausschluss_form, ausschluss_ja, ausschluss_nein)
  on public.mitglieder to authenticated;

-- Wann wirkt eine Kündigung? Bis zum 3.12. (4 Wochen vor Jahresende) eingegangen → 31.12. desselben Jahres, sonst zum
-- 31.12. des Folgejahres – wie kuendigungWirksamZum in js/regeln/mitgliedschaft.js.
-- Satzung: § 4 Abs. 3
create function intern.kuendigung_wirksam_zum(eingang date) returns date
  language sql immutable set search_path = '' as $$
  select case when eingang <= make_date(extract(year from eingang)::int, 12, 31) - 28
              then make_date(extract(year from eingang)::int, 12, 31)
              else make_date(extract(year from eingang)::int + 1, 12, 31) end
$$;

-- Zweidrittelmehrheit der gültigen Stimmen (Enthaltungen ungültig, § 7 Abs. 5) – wie ausschlussBeschlossen in JS.
-- Satzung: § 4 Abs. 4
create function intern.ausschluss_beschlossen(ja integer, nein integer) returns boolean
  language sql immutable set search_path = '' as $$
  select coalesce(ja >= 0 and nein >= 0 and ja + nein > 0 and ja * 3 >= (ja + nein) * 2, false)
$$;
revoke all on function intern.kuendigung_wirksam_zum(date), intern.ausschluss_beschlossen(integer, integer) from public, anon;
-- reine Rechenfunktionen ohne Datenzugriff; der Status-Trigger läuft mit den Rechten der aufrufenden Person
grant execute on function intern.kuendigung_wirksam_zum(date), intern.ausschluss_beschlossen(integer, integer) to authenticated;

-- Übergänge wie M3a; jetzt auch das Ende (nur Vorsitz, Stellv., Administrator), Austrittsdatum aus dem Status.
-- Satzung: § 4 Abs. 3–4
create or replace function intern.status_pruefen() returns trigger
  language plpgsql set search_path = '' as $$
declare
  erlaubt boolean;
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;
  if tg_op = 'INSERT' then
    erlaubt := new.status in ('beantragt', 'aktiv');
  elsif new.status is not distinct from old.status then
    -- Angaben zu Kündigung und Ausschluss nur zusammen mit dem Statuswechsel, danach fest (Nachweis, § 4 Abs. 3–4)
    -- Austrittsdatum ebenso: nur über den Status (Kündigung, Ausschluss, Tod/Erlöschen), sonst ließe sich F13 umgehen
    if (new.kuendigung_am, new.kuendigung_form, new.ausschluss_am, new.ausschluss_form, new.ausschluss_ja, new.ausschluss_nein, new.ausgetreten_am)
       is distinct from (old.kuendigung_am, old.kuendigung_form, old.ausschluss_am, old.ausschluss_form, old.ausschluss_ja, old.ausschluss_nein, old.ausgetreten_am) then
      raise exception 'Ende und Angaben dazu werden nur mit dem Statuswechsel eingetragen und danach nicht geändert.' using errcode = '42501';
    end if;
    -- Art nach einem Ende (Tod/Erlöschen) nicht mehr passend umstellen
    if (new.status = 'verstorben' and new.art <> 'natuerlich') or (new.status = 'erloschen' and new.art <> 'juristisch') then
      raise exception 'Die Art passt nicht zum Status.' using errcode = '23514';
    end if;
    return new;
  else
    erlaubt := case old.status
      when 'beantragt' then new.status in ('aufgenommen', 'abgelehnt', 'zurueckgezogen')
      when 'aufgenommen' then new.status in ('aktiv', 'zurueckgezogen')
      when 'aktiv' then new.status in ('gekuendigt', 'ausgeschlossen', 'verstorben', 'erloschen')
      when 'gekuendigt' then new.status in ('ausgetreten', 'ausgeschlossen', 'verstorben', 'erloschen')
      else false
    end;
  end if;
  if erlaubt and new.status = 'aktiv' and tg_op = 'UPDATE'
     and (new.ausgehaendigt_am is null or new.ausgehaendigt_am > intern.heute()) then
    raise exception 'Wirksam erst mit eingetragener Aushändigung der Aufnahmebestätigung (§ 4 Abs. 2).' using errcode = '23514';
  end if;
  if erlaubt and new.status in ('gekuendigt', 'ausgeschlossen', 'verstorben', 'erloschen', 'ausgetreten') then
    -- Das Ende tragen wie den Austritt nur Vorsitz, stellv. Vorsitz und Administrator ein (G5a, Mockup M4)
    if not (intern.hat_amt('vorsitz', 'stv_vorsitz') or intern.ist_admin()) then
      raise exception 'Das Ende einer Mitgliedschaft tragen nur Vorsitz, stellv. Vorsitz oder Administrator ein.' using errcode = '42501';
    end if;
    case new.status
      when 'gekuendigt' then
        if new.kuendigung_am is null or new.kuendigung_am > intern.heute() then
          raise exception 'Kündigung braucht den Eingang (nicht in der Zukunft).' using errcode = '23514';
        end if;
        new.ausgetreten_am := intern.kuendigung_wirksam_zum(new.kuendigung_am);
      when 'ausgeschlossen' then
        if new.ausschluss_am is null or new.ausschluss_am > intern.heute()
           or not intern.ausschluss_beschlossen(new.ausschluss_ja, new.ausschluss_nein) then
          raise exception 'Ausschluss nur mit Beschlussdatum und Zweidrittelmehrheit (§ 4 Abs. 4).' using errcode = '23514';
        end if;
        new.ausgetreten_am := new.ausschluss_am;
      when 'verstorben', 'erloschen' then
        if new.ausgetreten_am is null or new.ausgetreten_am > intern.heute() then
          raise exception 'Tod bzw. Erlöschen braucht das Datum (nicht in der Zukunft).' using errcode = '23514';
        end if;
      else
        -- ausgetreten: das Ende steht seit der Kündigung fest und ist vorbei
        new.ausgetreten_am := old.ausgetreten_am;
        if new.ausgetreten_am is null or new.ausgetreten_am >= intern.heute() then
          raise exception 'Ausgetreten erst nach dem letzten Tag der Mitgliedschaft.' using errcode = '23514';
        end if;
    end case;
    -- Ende nicht vor dem Eintritt; bei Kündigung während der Frist gilt das frühere Ende
    if new.ausgetreten_am < new.eingetreten_am then
      raise exception 'Ende nicht vor dem Eintritt.' using errcode = '23514';
    end if;
    -- Nach einer Kündigung: Ausschluss oder Tod nur vor deren Ende (dann gilt das frühere Ende); danach ist die
    -- Mitgliedschaft schon beendet
    if old.status = 'gekuendigt' and new.status <> 'ausgetreten' and old.ausgetreten_am < new.ausgetreten_am then
      raise exception 'Die Mitgliedschaft ist zu diesem Tag schon durch die Kündigung beendet.' using errcode = '23514';
    end if;
  end if;
  if not erlaubt
     or (new.status = 'verstorben' and new.art <> 'natuerlich')
     or (new.status = 'erloschen' and new.art <> 'juristisch') then
    raise exception 'Dieser Statuswechsel ist nach der Satzung nicht vorgesehen (§ 4).' using errcode = '23514';
  end if;
  return new;
end $$;

-- Ämter an das Ende anpassen, auch wenn der Status-Trigger das Austrittsdatum setzt (vorher nur bei Änderung der
-- Spalten in der Anweisung selbst).
-- Status-Trigger auch bei Änderung der Angaben zum Ende (sonst ließen sie sich am Statuswechsel vorbei ändern)
drop trigger mitglieder_status_pruefen on public.mitglieder;
create trigger mitglieder_status_pruefen before insert or update of status, art, ausgetreten_am, kuendigung_am, kuendigung_form,
  ausschluss_am, ausschluss_form, ausschluss_ja, ausschluss_nein on public.mitglieder
  for each row execute function intern.status_pruefen();

drop trigger mitglieder_aemter_anpassen on public.mitglieder;
create trigger mitglieder_aemter_anpassen after update on public.mitglieder
  for each row when (new.ausgetreten_am is distinct from old.ausgetreten_am or new.eingetreten_am is distinct from old.eingetreten_am)
  execute function intern.mitglied_aemter_anpassen();
