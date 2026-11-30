# Dienstleister und Auftragsverarbeitung

**Stand 1. Dezember 2026 (Roadmap G7).** Unterzeichnete bzw. akzeptierte Verträge als PDF in den Vereinsunterlagen
ablegen, nicht im Repository.

## Supabase (Datenbank, Anmeldung, Edge Functions) – Auftragsverarbeiter

- **Anbieter:** Supabase, Inc. (USA); Projekt in der Region Frankfurt (`eu-central-1`, AWS).
- **Vertrag:** Data Processing Addendum (DPA) mit EU-Standardvertragsklauseln (Durchführungsbeschluss (EU) 2021/914) –
  veröffentlicht unter <https://supabase.com/legal/dpa>. Nach Angaben von Supabase wird er mit den Nutzungsbedingungen
  Teil des Vertrags; eine unterschriebene Fassung lässt sich im Dashboard bzw. über den Support anfordern.
  Supabase stellt außerdem ein Transfer Impact Assessment (TIA) bereit.
- **To do (Administrator):**
  - [ ] Aktuelle DPA-Fassung (Datum notieren) als PDF herunterladen und ablegen; ggf. unterschriebene Fassung anfordern
  - [ ] TIA als PDF ablegen
  - [ ] Im Vorstandsprotokoll vermerken: AVV mit Supabase abgeschlossen (Datum, Fassung)

## GitHub Pages (Bereitstellung der App)

- **Anbieter:** GitHub, Inc. (USA), Tochter von Microsoft.
- **Verarbeitung:** Beim Aufruf der App verarbeitet GitHub IP-Adresse und Zugriffsdaten (Auslieferung, Schutz vor
  Angriffen). Die App selbst enthält keine Personendaten; sie liegen nur in Supabase.
- **Bewertung:** Für kostenlose GitHub-Konten gibt es keinen gesonderten AVV; GitHub verarbeitet die Zugriffsdaten nach
  seiner Datenschutzerklärung (GitHub General Privacy Statement). Übermittlung in die USA: GitHub gibt an, unter dem
  EU-US Data Privacy Framework zertifiziert zu sein. Rechtsgrundlage für den Verein: Art. 6 Abs. 1 lit. f DSGVO; in der
  Datenschutzerklärung der App genannt.
- **To do (Administrator):**
  - [ ] Zertifizierung von GitHub, Inc. auf <https://www.dataprivacyframework.gov> nachsehen und mit Datum hier
        vermerken; falls nicht (mehr) zertifiziert, Datenschutzerklärung anpassen
- **Alternative**, falls der Vorstand das nicht möchte: die App bei einem EU-Hoster mit AVV ablegen (statische Dateien,
  z. B. bei einem Webhosting-Paket) – Aufwand gering, nicht kostenfrei.

## WEB.DE (Postfach `fv.sternschnuppe@web.de`, SMTP-Versand der App)

- **Anbieter:** 1&1 Mail & Media GmbH, Montabaur (Deutschland).
- **Verarbeitung:** Versand von Einladungen und Anmeldelinks (Empfängeradresse, Inhalt), Postfach des Vereins.
- **Bewertung – offen:** Für das kostenlose WEB.DE-FreeMail ist kein Auftragsverarbeitungsvertrag bekannt, und es ist
  zu klären, ob die Nutzungsbedingungen die Nutzung durch einen Verein abdecken. Die Daten bleiben in Deutschland.
- **To do (Vorstand):**
  - [ ] Bei WEB.DE nachfragen (Kontakt des Datenschutzbeauftragten aus der aktuellen WEB.DE-Datenschutzerklärung), ob für die Vereinsnutzung ein AVV möglich ist
        bzw. ob WEB.DE hier als eigenverantwortlicher E-Mail-Dienst gilt; Antwort ablegen
  - [ ] Falls nein: Wechsel zu einem Anbieter mit AVV prüfen (z. B. E-Mail-Paket mit eigener Domain; auch nötig für
        Rundmails, V7) – das betrifft nur die SMTP-Einstellungen in Supabase und den Absender in den Vorlagen
  - [ ] Prüfen, ob per SMTP versandte Mails im Gesendet-Ordner landen; falls ja, regelmäßig leeren (Vorschlag: älter als 6 Monate)
