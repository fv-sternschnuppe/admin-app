# ADR 0007: Satzungsregeln als reine, getestete Funktionen

- **Status:** Angenommen (2026-11-29)
- **Datum:** 2026-11-29

## Kontext

Viele Abläufe hängen an Fristen und Mehrheiten der Satzung (Kündigung, Einladung zur MV, ⅔-Mehrheiten mit
unterschiedlicher Bezugsgröße). Fehler hier haben rechtliche Folgen; die Satzung kann sich ändern.

## Entscheidung

Alle aus der Satzung berechneten Regeln stehen in `js/regeln/` als reine Funktionen ohne DOM und ohne Datenbank, mit
JSDoc-Verweis auf den Paragraphen und Unit-Tests, deren Namen den Satzungstext wiedergeben. Wo die Datenbank eine Regel
zusätzlich erzwingt (z. B. Mindestbeitrag), gibt es einen pgTAP-Test mit denselben Fällen.

## Konsequenzen

Bei Satzungsänderungen ist klar, welche Stellen anzupassen sind (Agent `satzung-pruefer`). Auslegungsfragen werden im
Konzept (Kap. 9) dokumentiert und als Parameter abgebildet, nicht fest verdrahtet.
