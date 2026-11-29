# ADR 0001: Frontend wie raci-app – Vite, Preact, Signals, JavaScript mit JSDoc

- **Status:** Angenommen (2026-11-29)
- **Datum:** 2026-11-29

## Kontext

Die App muss als statische Seite laufen (GitHub Pages), soll von wechselnden Ehrenamtlichen gepflegt werden können und
ohne lange Einarbeitung verständlich sein. Als technische Vorlage dient
[method-commons/raci-app](https://github.com/method-commons/raci-app).

## Entscheidung

- **Vite** (Build, Dev-Server), **Preact 10** mit **@preact/signals**, JSX nur in `js/ui/`.
- **JavaScript mit JSDoc-Typen**, geprüft mit `tsc --noEmit` – kein TypeScript-Build.
- **ESLint**, **Vitest** (Logik mit Mindestabdeckung), **Playwright** (gegen den Build).
- **Hash-Routing**, `base: './'`.
- CSS ohne Framework: Design-Tokens, Kaskaden-Ebenen, Druck-CSS.

## Begründung

- Kleines Bundle, schnelle Ladezeit auf Handys; wenige Abhängigkeiten.
- Bewährter Aufbau aus der Vorlage (CI, Tests, Pages-Deployment) kann übernommen werden.
- JSDoc hält die Einstiegshürde niedrig und gibt trotzdem Typprüfung.

## Konsequenzen

- Kein Komponenten-Framework (z. B. shadcn/ui); Bausteine entstehen selbst nach Mockup.
- Formulare und Tabellen werden selbst gebaut – bewusst schlicht.

## Datenschutz & Sicherheit

Keine externen Ressourcen zur Laufzeit; Content-Security-Policy per `<meta>` (nur eigene Herkunft + Supabase-Projekt).
