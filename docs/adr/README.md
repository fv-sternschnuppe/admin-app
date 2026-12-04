# Architekturentscheidungen (ADRs)

Neue ADRs starten als *Vorgeschlagen* und werden per Merge eines PRs,
der den Status auf *Angenommen* setzt, freigegeben. 0001–0008 angenommen am 2026-11-29.

| Nr. | Titel | Status |
|---|---|---|
| [0001](0001-frontend-stack.md) | Frontend wie raci-app: Vite, Preact, Signals, JavaScript mit JSDoc | Angenommen |
| [0002](0002-supabase-backend.md) | Supabase als Backend (EU, Free Tier) | Angenommen |
| [0003](0003-github-pages.md) | Hosting auf GitHub Pages aus einem öffentlichen Repository | Angenommen |
| [0004](0004-anmeldung-einladung.md) | Anmeldung per Magic Link, Konten nur per Einladung | Angenommen |
| [0005](0005-sprache.md) | Sprache: Deutsch in Oberfläche, Doku und Fachbegriffen im Code | Angenommen |
| [0006](0006-berechtigungen-aemter-rls.md) | Berechtigungen aus Ämtern, erzwungen per Row Level Security | Angenommen |
| [0007](0007-satzungsregeln-als-code.md) | Satzungsregeln als reine, getestete Funktionen | Angenommen |
| [0008](0008-lizenz.md) | Lizenz MIT | Angenommen |
| [0009](0009-mitglieder-aemter-konten.md) | Mitglieder, Ämter und Konten | Angenommen |
| [0010](0010-einladen-edge-function.md) | Einladen in der App über die Edge Function `einladen` | Angenommen |
| [0011](0011-aenderungsprotokoll.md) | Änderungsprotokoll per Trigger | Angenommen |
| [0012](0012-online-beitritt.md) | Online-Beitrittserklärung über die Edge Function `beitreten` | Angenommen |
| [0013](0013-beitraege.md) | Beiträge, Ermäßigungen und Sollstellungen | Angenommen |
| [0014](0014-beitrag-im-antrag.md) | Beitrag im Aufnahmeantrag | Angenommen |
| [0015](0015-zahlungen.md) | Zahlungen auf Beiträge | Angenommen |
| [0016](0016-mahnungen.md) | Mahnungen und Bankverbindung des Vereins | Angenommen |
| [0017](0017-lastschrift.md) | SEPA-Lastschrift: Mandate, Online-Mandat, Lastschriftläufe | Angenommen |
| [0018](0018-kasse-buchungen.md) | Kasse: Konten und Buchungen | Angenommen |
| [0019](0019-belege.md) | Belege in einem privaten Storage-Bucket | Angenommen |
| [0020](0020-auslagenersatz.md) | Auslagenersatz: Antrag, Freigabe durch ein anderes Vorstandsmitglied, Erstattung | Angenommen |
| [0021](0021-zweckbindung.md) | Zweckbindung: gebundene Mittel aus Spenden und Beschlüssen | Angenommen |
| [0022](0022-jahresabschluss.md) | Jahresabschluss: Jahresrechnung, Sperre des Geschäftsjahres, Wiederöffnen mit Freigabe | Angenommen |
| [0023](0023-kassenpruefung.md) | Kassenprüfung: Prüfvermerke, Rückfragen, Prüfpunkte, Abschluss der Prüfung | Angenommen |
| [0024](0024-spender-spenden.md) | Spender und Spenden: Geldspenden aus Buchungen, Sachspenden mit Wertermittlung | Angenommen |
| [0025](0025-zuwendungsbestaetigungen.md) | Zuwendungsbestätigungen: Nummer, Doppel, Bescheid | Angenommen |
| [0026](0026-foerderwuensche.md) | Förderwünsche: Stand, Beschluss des Vorstands, Rechte | Angenommen |
| [0027](0027-projekte-mittelverwendung.md) | Projekte und Mittelverwendung: Budget, Ausgaben, Abrechnung | Angenommen |
| [0028](0028-teilhabe-fonds.md) | Teilhabe-Fonds: Kostenübernahmen ohne Namen, Rahmen, Nachweis | Angenommen |

## Vorlage

```
# ADR NNNN: Titel
- **Status:** Vorgeschlagen | Angenommen | Abgelöst durch NNNN
- **Datum:** JJJJ-MM-TT
## Kontext
## Entscheidung
## Begründung
## Konsequenzen
## Datenschutz & Sicherheit
```

## Wann eine ADR?

Siehe [AGENTS.md, „Arbeitsweise“](../../AGENTS.md#arbeitsweise).
