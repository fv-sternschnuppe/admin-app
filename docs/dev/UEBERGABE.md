# Übergabe und Notfallzugang

Nach [Konzept 10.1](../KONZEPT.md#101-folgen-aus-f10-ein-administrator): Anfangs ist nur der Kassenwart Administrator von
GitHub-Organisation, Repository und Supabase. Diese Liste sorgt dafür, dass der Verein trotzdem handlungsfähig bleibt.
**In diese Datei gehören keine Zugangsdaten** – nur, *was* wo hinterlegt ist.

## Notfallzugang (einmalig einrichten, bei Änderungen erneuern)

- [ ] Zwei-Faktor-Anmeldung für GitHub und Supabase eingeschaltet
- [ ] Versiegelter Umschlag beim Vorsitz mit:
  - Zugangsdaten GitHub-Konto des Administrators und Wiederherstellungscodes (2FA)
  - Zugangsdaten Supabase-Konto und Wiederherstellungscodes (2FA)
  - Datenbank-Passwort des Supabase-Projekts
  - Zugangsdaten des Vereinspostfachs `fv.sternschnuppe@web.de` (auch SMTP-Versand der App, G4)
  - später: Schlüssel der verschlüsselten Sicherung (D3)
- [ ] Hinterlegung im Vorstandsprotokoll vermerkt (Datum, Inhalt ohne Werte, wer hat den Umschlag)
- [ ] Bei jeder Änderung eines Passworts oder Schlüssels: Umschlag erneuern, alten vernichten, Protokollvermerk

## Übergabe bei Amtswechsel des Administrators

- [ ] Neuen Administrator als Owner der GitHub-Organisation `fv-sternschnuppe` hinzufügen
- [ ] Neuen Administrator als Owner der Supabase-Organisation hinzufügen
- [ ] Bisherigen Administrator entfernen (GitHub, Supabase), eigene Access Tokens löschen
- [ ] In der Datenbank (SQL Editor): neuen Administrator eintragen, bisherigen entfernen –
      `insert into public.administratoren (user_id) select id from auth.users where email = '…';`
      `delete from public.administratoren where user_id = (select id from auth.users where email = '…');`
- [ ] Datenbank-Passwort ändern → GitHub-Secret `SUPABASE_DB_PASSWORD` aktualisieren
- [ ] Neuen Access Token erzeugen → GitHub-Secret `SUPABASE_ACCESS_TOKEN` aktualisieren
- [ ] Workflow „DB ausrollen“ mit Probelauf starten (prüft die neuen Zugänge)
- [ ] Passwort des Vereinspostfachs ändern → im Supabase-Dashboard unter SMTP Settings eintragen
- [ ] Notfallumschlag erneuern (oben)
- [ ] Ämter anpassen: altes Amt beenden (`bis`), neues eintragen (ab G5; bis G5b/Phase 2 per SQL)
- [ ] Konto (Authentication → Users) ausgeschiedener Vorstandsmitglieder löschen
- [ ] Verpflichtung auf Vertraulichkeit unterschrieben (§ 11 Abs. 3 Satzung, ab G7)

- **Administratorkonto mit dem eigenen Mitglied verknüpfen** (`profile`), wenn der Administrator zugleich Mitglied
  ist: Nur dann greifen die Sperren „nie für sich selbst“ bei Ermäßigung und Storno (ADR 0013); ein Konto ohne
  Mitglied darf beides nicht.

## Inbetriebnahme (einmalig)

- [ ] Impressum: `vertreten_durch` (und nach der Eintragung `registereintrag`) setzen ([SUPABASE.md](SUPABASE.md#impressum-g7))
- [ ] AVV mit Supabase ablegen, WEB.DE klären ([Dienstleister](../datenschutz/dienstleister.md))
- [ ] Verzeichnis, Datenschutzhinweise und Verpflichtung im Vorstand abstimmen ([docs/datenschutz](../datenschutz/README.md))

## Regelmäßig

- [ ] Jedes Quartal: Fristen von Hand löschen, bis D2 das übernimmt ([SUPABASE.md](SUPABASE.md#fristen-von-hand-löschen-bis-d2-jedes-quartal))

## Wechsel im Vorstand (nach jeder Wahl)

- [ ] Ämter anpassen (siehe oben)
- [ ] Impressum aktualisieren, wenn Vorsitz oder Stellvertretung wechseln (SQL Editor, siehe
      [SUPABASE.md](SUPABASE.md#impressum-g7)) – die Namen stehen nicht im Repository
- [ ] [Verpflichtung auf Vertraulichkeit](../datenschutz/verpflichtung-vertraulichkeit.md) von allen neuen
      Vorstandsmitgliedern unterschreiben lassen
- [ ] Konten ausgeschiedener Vorstandsmitglieder löschen (Authentication → Users)
