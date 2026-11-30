-- M2a (ADR 0009, Nachtrag M2): weitere Grunddaten der Mitglieder nach Konzept Kap. 2.1 und Mockup M2.
-- Anschrift (für Briefe, Einladungen per Post, Zuwendungsbestätigungen), Telefon, Ansprechperson bei Organisationen,
-- „volljährig ja/nein“ für das Stimmrecht (Satzung § 4 Abs. 7, Frage F2 – kein Geburtsdatum).
-- Pflicht ist die Anschrift in der Oberfläche; die Datenbank lässt sie für bestehende Zeilen leer zu, verlangt aber
-- eine vollständige Anschrift (Straße, PLZ, Ort zusammen) und prüft das Format.
alter table public.mitglieder
  add column strasse text check (length(btrim(strasse)) between 1 and 200),
  add column plz text check (plz ~ '^[0-9]{5}$'),
  add column ort text check (length(btrim(ort)) between 1 and 100),
  add column telefon text check (telefon ~ '^\+?[0-9(][0-9 /()-]{2,29}$'),
  add column ansprechperson text check (length(btrim(ansprechperson)) between 1 and 200),
  add column volljaehrig boolean,
  -- Anschrift ganz oder gar nicht
  add constraint mitglieder_anschrift_vollstaendig
    check ((strasse is null) = (plz is null) and (plz is null) = (ort is null)),
  -- Ansprechperson nur bei Organisationen, Volljährigkeit nur bei natürlichen Personen (Satzung § 4 Abs. 1, 7; F11)
  add constraint mitglieder_ansprechperson_nur_juristisch check (art = 'juristisch' or ansprechperson is null),
  add constraint mitglieder_volljaehrig_nur_natuerlich check (art = 'natuerlich' or volljaehrig is null);

comment on column public.mitglieder.plz is 'Deutsche Postleitzahl (fünf Ziffern); Anschriften im Ausland sind derzeit nicht vorgesehen.';
comment on column public.mitglieder.volljaehrig is 'Volljährig ja/nein (Satzung § 4 Abs. 7, F2); null = nicht angegeben (zählt als nicht stimmberechtigt).';
comment on column public.mitglieder.ansprechperson is 'Nur bei juristischen Personen bzw. Personenvereinigungen; stimmt für sie ab (F11).';

-- Ändern wie die übrigen Grunddaten (Vorstand und Administrator, Policy mitglieder_aendern)
grant update (strasse, plz, ort, telefon, ansprechperson, volljaehrig) on public.mitglieder to authenticated;
