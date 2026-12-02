-- K3a: Buchungsbudget des Girokontos (Konzept 2.2) – Einstellungen in den nicht öffentlichen Vereinsdaten.
-- Freie Buchungen je Monat (Startwert 50, bis die Bank es bestätigt) und ob eine Sammellastschrift als eine Buchung
-- oder je Einzug zählt. Keine Personendaten; Rechte wie die Bankverbindung (Vorsitz, Stellvertretung, Kassenwart,
-- Administrator ändern; Vorstand liest), Änderungen im Protokoll (Trigger protokoll besteht).

alter table public.verein_intern
  add column freie_buchungen smallint not null default 50 check (freie_buchungen between 0 and 9999),
  add column sammellastschrift_einzeln boolean not null default false;
comment on column public.verein_intern.freie_buchungen is 'Freie Buchungen je Monat auf dem Girokonto (Buchungsbudget, K3a).';
comment on column public.verein_intern.sammellastschrift_einzeln is 'Zählt die Bank jede Lastschrift einer Sammellastschrift als eigene Buchung? (K3a)';
grant update (freie_buchungen, sammellastschrift_einzeln) on public.verein_intern to authenticated;
