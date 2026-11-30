-- G7: Angaben für das Impressum (§ 5 DDG) in der öffentlichen Tabelle verein. Die Namen der gesetzlichen Vertreter
-- (Satzung § 7 Abs. 1: Vorsitz und stellv. Vorsitz, je einzeln) stehen ohnehin im Vereinsregister und müssen im
-- Impressum genannt werden; sie gehören nicht ins Repository und werden vom Administrator per SQL gepflegt
-- (docs/dev/SUPABASE.md, Übergabe-Checkliste beim Amtswechsel).
alter table public.verein
  add column vertreten_durch text check (length(vertreten_durch) between 1 and 300),
  add column registereintrag text check (length(registereintrag) between 1 and 200);

comment on column public.verein.vertreten_durch is 'Gesetzliche Vertreter nach § 26 BGB für das Impressum, z. B. „Vorname Name (Vorsitz), Vorname Name (stellv. Vorsitz)“; leer bis eingetragen.';
comment on column public.verein.registereintrag is 'Registergericht und Nummer, z. B. „Amtsgericht Oldenburg, VR 200000“; leer bis zur Eintragung.';
