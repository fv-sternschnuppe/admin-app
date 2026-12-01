# ADR 0017: SEPA-Lastschrift – Mandate, Online-Mandat, Lastschriftläufe

- **Status:** Angenommen (2026-12-01)
- **Datum:** 2026-12-01
- **Bezug:** [ADR 0012](0012-online-beitritt.md) (Edge Function `beitreten`), [ADR 0013](0013-beitraege.md)
  (Sollstellungen, Einzugsmonat), [ADR 0014](0014-beitrag-im-antrag.md) (Übernahme mit der Aushändigung),
  [ADR 0015](0015-zahlungen.md) (Zahlungen), [ADR 0016](0016-mahnungen.md) (`verein_intern`, Rücklastschrift als
  Anlass für Mahnungen), [ADR 0011](0011-aenderungsprotokoll.md), Mockup [B5](../mockups/b5-lastschrift.html)
  (freigegeben), Konzept 2.2 (F3), Satzung § 4 Abs. 5, § 5 Abs. 3, § 7

## Kontext

Der Verein will Beiträge per SEPA-Lastschrift einziehen, sobald Konto und Gläubiger-ID vorhanden sind (F3). Mit dem
Mockup B5 ist entschieden: SEPA-Basislastschrift (wiederkehrend), je Monatslauf eine Sammellastschrift, Datei
`pain.008` für das Online-Banking (die App reicht nichts ein), Mandat **online im Formular „Mitglied werden“ (dort
Pflicht, keine Überweisung)** oder auf Papier, Mandatsreferenz `FVS-JJJJ-NNNN`, Vorabinformation mit Mandat bzw.
Aufnahmebestätigung und neu bei Änderung (mindestens 14 Tage vorher), **IBAN der Mitglieder vollständig nur für den
Kassenwart**, **Mandate pflegen und Lastschriften erstellen nur der Kassenwart** (auch bei Abwesenheit keine
Vertretung), keine Rücklastschriftgebühren an Mitglieder.

Das bringt neue Personendaten (Bankverbindungen, auch von Kontoinhabern, die nicht Mitglied sind), eine erweiterte
öffentliche Schnittstelle (IBAN im Online-Antrag) und Rechte, die enger sind als die Zeilenrechte des Vorstands –
die vollständige IBAN darf nicht einmal im Änderungsprotokoll für andere sichtbar werden.

## Entscheidung

### Vereinsdaten: Gläubiger-ID (`verein_intern`, ADR 0016)

- Neue Spalte `glaeubiger_id text` – geprüft in `intern.glaeubiger_id_gueltig`: `DE`, zwei Prüfziffern, drei
  Zeichen Geschäftsbereich, 11 Ziffern; Prüfziffern nach ISO 7064 Mod 97-10 über die nationale Kennung (ohne
  Geschäftsbereich). Gespeichert ohne Leerzeichen in Großbuchstaben (wie die IBAN).
- Rechte unverändert (lesen Vorstand und Administrator; ändern Kassenwart, Vorsitz, Stellv., Administrator); die
  Eingabemaske kommt mit B5b (Einstellungen → Verein, Mockup S1/S2). Ohne Gläubiger-ID und IBAN bietet die App keine
  Lastschrift an.
- Eine geänderte Vereins-IBAN gilt für den nächsten Lauf; bestehende Mandate bleiben gültig (sie hängen an
  Gläubiger-ID und Mandatsreferenz, nicht am Konto des Vereins).

### Mandate: zwei Tabellen, weil die IBAN nur der Kassenwart sieht

RLS schützt Zeilen, nicht Spalten je Amt. Deshalb liegt die vollständige Bankverbindung getrennt:

**`mandate`** (Vorstand liest; RLS, pgTAP, Trigger `protokoll` mit Mitglied)

| Spalte | Inhalt |
|---|---|
| `id` | `uuid` |
| `mitglied_id` | `uuid`, `references mitglieder on delete cascade` – beim Online-Mandat zunächst der Antrag |
| `referenz` | `text unique`, `FVS-JJJJ-NNNN`; leer, bis das Mandat gültig wird; vergibt die Datenbank fortlaufend je Jahr (`intern.mandatsreferenzen`), nie doppelt, nie wiederverwendet |
| `form` | `online` \| `papier` |
| `kontoinhaber` | `text`, 1–70 Zeichen (Grenze im SEPA-Format) |
| `iban_kurz` | `text`, gekürzte Anzeige (`DE12 •••• •••• •••• ••98 90`) – setzt der Trigger aus der IBAN |
| `erteilt_am` | `date` – Unterschrift bzw. Online-Antrag; nicht in der Zukunft |
| `online_nachweis` | `jsonb`, nur bei `online`: Zeitpunkt, Fassung des Mandatstexts, bestätigte Erklärungen – keine IP-Adresse |
| `gueltig_ab` | `date` – Papier: mit dem Erfassen; online: mit der Aushändigung der Aufnahmebestätigung |
| `letzter_einzug` | `date` – setzt „Einzug gutgeschrieben“ |
| `beendet_am`, `ende_grund` | Widerruf, Ende der Mitgliedschaft, Rückgabe `AC04`/`MD01`, 36 Monate ohne Einzug, ersetzt |
| `erfasst_am`, `erfasst_von_mitglied` | setzt der Trigger |

Höchstens ein offenes Mandat je Mitglied (eindeutiger Teilindex auf `mitglied_id` ohne `beendet_am`). Neue
Kontoverbindung = altes Mandat beenden (`ersetzt`) und neues erfassen – ein Mandat bleibt unveränderlich, so bleibt
jeder Einzug einem Mandat zuordenbar.

**`mandat_konten`** (nur Kassenwart; RLS, pgTAP)

| Spalte | Inhalt |
|---|---|
| `mandat_id` | `uuid`, Primärschlüssel, `references mandate on delete cascade` |
| `iban` | `text`, `intern.iban_gueltig` (ADR 0016), nur Länder des SEPA-Raums |

- **Lesen, anlegen:** nur Kassenwart (`intern.hat_amt('kassenwart')`) – nicht Vorsitz, Stellvertretung,
  Administrator (Entscheidung zum Mockup). Online-Mandate legt `public.beitritt_anlegen` als `service_role` an.
  Ändern und löschen über die API: niemand (neues Mandat statt Änderung; Löschen mit der Löschfrist, siehe unten).
- **Änderungsprotokoll ohne IBAN:** `intern.protokollieren` speichert für `mandat_konten` statt der IBAN nur die
  gekürzte Form (sonst stünde sie für den Administrator lesbar in `audit_log`). Der Eintrag zu `mandate` genügt
  als Nachweis, wer wann was erfasst hat.
- Die gekürzte Form ist bewusst so knapp (Land, Prüfziffer, letzte vier Stellen), dass sie die IBAN nicht verrät,
  aber Verwechslungen erkennen lässt.

**Rechte an `mandate`:** lesen Vorstand und Administrator (für Aufnahme, Mitglied, Aufnahmebestätigung – auch der
Schriftwart händigt aus); anlegen und beenden nur Kassenwart; auch sein eigenes Mandat (es ermächtigt nur zum
Einzug von seinem Konto, Kontrolle durch Kontoauszug und Kassenprüfung). Spaltenrechte: anlegen nur `mitglied_id`,
`form = 'papier'`, `kontoinhaber`, `erteilt_am`; ändern nur `beendet_am`, `ende_grund`. Eine Datenbankfunktion
`public.mandat_erfassen(mitglied, kontoinhaber, iban, erteilt_am)` legt beide Zeilen in einer Transaktion an
(`security invoker`, Rechte über die Policies).

### Online-Mandat im Formular „Mitglied werden“ (Edge Function `beitreten`, ADR 0012)

- Neue Pflichtfelder `kontoinhaber` (1–70 Zeichen), `iban` (Prüfziffer, SEPA-Land; Leerzeichen erlaubt) und
  `mandat` (muss `true` sein: „Ich erteile dieses Mandat und bin Kontoinhaber/in bzw. verfügungsberechtigt“).
  Größengrenze 4 KB bleibt. Fehler → wie bisher 400 mit Feldnamen, ohne Werte; nie die IBAN im Log.
- **Pflicht, keine Überweisung:** Ohne Mandat kein Online-Antrag (Entscheidung zum Mockup); wer überweisen will oder
  wessen Konto einer anderen Person gehört, stellt den Antrag auf Papier.
- `public.beitritt_anlegen` legt im selben Schritt `mandate` (`form = 'online'`, ohne Referenz, ohne `gueltig_ab`,
  `online_nachweis` mit Zeitpunkt und Fassung des Mandatstexts) und `mandat_konten` an. Dubletten, Begrenzung und
  Antworten bleiben unverändert.
- **Mandatstext versioniert:** Der Wortlaut steht in `js/texte.js` mit Fassungsnummer; die Edge Function nimmt nur
  die aktuelle Fassung an (Feld `mandat_fassung`), damit der Nachweis zum angezeigten Text passt. Eine neue Fassung
  braucht eine neue Nummer.
- **Gültig ab der Aufnahme:** Bei der Aushändigung (Übergang „aufgenommen“ → „aktiv“, Trigger aus ADR 0014) vergibt
  die Datenbank die Mandatsreferenz und setzt `gueltig_ab`. Wird der Antrag abgelehnt, zurückgezogen oder als Spam
  verworfen, wird das Mandat mit ihm gelöscht (`on delete cascade`; Löschfrist abgelehnter Anträge 6 Monate,
  Konzept 3.3).
- **Erster Einzug:** Liegt der Beginn des Beitragsjahres weniger als 14 Tage nach der Aushändigung (Vorabinformation),
  setzt die Übernahme den Einzugsmonat auf den ersten Monat, dessen Erster mindestens 14 Tage nach der Aushändigung
  liegt (Stundung, F23); sonst Beitrittsmonat wie bisher.
- **Aufnahmebestätigung** (Mockup S14) nennt Gläubiger-ID, Mandatsreferenz, gekürzte IBAN, Betrag und ersten Einzug;
  sie ist zugleich die Vorabinformation und wird als solche eingetragen (siehe unten).
- **Risiko, bewusst getragen:** Ohne Unterschrift kann ein bestrittenes Mandat bis zu 13 Monate nach der Belastung
  zurückgegeben werden (statt 8 Wochen). Vor dem ersten Lauf ist mit der Bank zu klären, ob die
  Lastschriftvereinbarung Online-Mandate zulässt; sonst bleibt nur das Papier-Mandat (dann wäre die Pflicht im
  Formular neu zu entscheiden).

### Vorabinformation

Tabelle **`vorabinformationen`** (Vorstand liest, Kassenwart trägt ein; Trigger `protokoll`): `mandat_id`, `betrag`
(Cent), `einzugsmonat`, `erster_einzug` (`date`), `mitgeteilt_am`, `form` (`mandat` | `aufnahme` | `brief` |
`email`). Die Datenbank legt sie selbst an beim Papier-Mandat (Formular nennt Betrag und Termin) und bei der
Aushändigung mit Online-Mandat. Eine Sollstellung darf in einen Lauf, wenn die **letzte** Vorabinformation ihres
Mandats denselben Betrag und Einzugsmonat nennt und mindestens 14 Tage vor dem Einzug mitgeteilt wurde (Regel
`vorabinformiert` in `js/regeln/`, mit Unit-Test, in der Datenbank wiederholt).

### Lastschriftläufe und Datei

- **`lastschrift_laeufe`**: `id`, `monat` (`date`, Erster des Monats), `faellig_am` (Einzugstag, nächster
  Bankarbeitstag nach TARGET2-Kalender), `nachricht_id` (eindeutig, für `MsgId`/`PmtInfId`), `erstellt_am`,
  `erstellt_von_mitglied`, `gutgeschrieben_am`, `verworfen_am`. Höchstens ein nicht verworfener Lauf je Monat.
- **`lastschriften`**: `lauf_id`, `sollstellung_id` (eindeutig über nicht verworfene Läufe), `mandat_id`, `betrag`
  (offener Betrag bei Erstellung, Cent), `zahlung_id` (nach „gutgeschrieben“), `rueckgabe_am`, `rueckgabe_grund`
  (ISO-Code: `AC04`, `AC06`, `AM04`, `MD01`, `MD06`, `MS02`, `MS03`, `SL01` …).
- **Nur Kassenwart** liest die Läufe mit Bankdaten, legt sie an, verwirft sie (nur vor „gutgeschrieben“), meldet
  „gutgeschrieben“ und Rücklastschriften (Entscheidung zum Mockup). Der übrige Vorstand sieht Lastschriften als
  Zahlungen mit Art `lastschrift` (ADR 0015) und den Stand im Beitragslauf.
- **Prüfungen beim Anlegen** (Trigger): Gläubiger-ID und Vereins-IBAN vorhanden; je Sollstellung gültiges Mandat
  (`gueltig_ab` erreicht, nicht beendet, nicht 36 Monate ungenutzt), offener Betrag > 0, Vorabinformation erfüllt;
  `faellig_am` mindestens ein Bankarbeitstag nach dem Erstellen.
- **Datei `pain.008.001.08`** (Basislastschrift `CORE`, Sequenz `RCUR`, Sammelbuchung `BtchBookg = true`) erzeugt der
  Browser des Kassenwarts aus den gespeicherten Zeilen und den IBANs aus `mandat_konten` – ohne Bibliothek, mit
  Zeichensatz-Umsetzung auf den SEPA-Zeichensatz und XML-Maskierung (`js/daten/sepa.js`, Unit-Tests gegen
  Beispieldateien, Prüfung mit dem Validator der Bank laut Testplan). Gespeichert wird die Datei nicht; erneutes
  Herunterladen erzeugt sie gleich (dieselbe `nachricht_id`). Solange ein Lauf nicht gutgeschrieben ist, lässt sich
  das Mandat einer seiner Lastschriften nicht beenden.
- **„Einzug gutgeschrieben“** (Funktion, nur Kassenwart): legt je Lastschrift eine Zahlung (`art = 'lastschrift'`,
  `eingang_am = faellig_am`, `lastschrift_id`) an und setzt `letzter_einzug` am Mandat. `zahlungen.art` wird um
  `lastschrift` erweitert (angekündigt in ADR 0015); eine Lastschrift-Zahlung legt nur diese Funktion an.
- **Rücklastschrift:** storniert die Zahlung mit Grund „Rücklastschrift …“ (ADR 0015: Storno, keine Erstattung im
  Sinne von § 4 Abs. 5), der Beitrag ist wieder offen und kann gemahnt werden (ADR 0016). Bei `AC04` und `MD01` endet
  das Mandat. **Keine Gebühr** an das Mitglied; die Bankgebühr ist eine Ausgabe des Vereins (K1).
- **Verfall:** Ein Mandat ohne Einzug seit 36 Monaten gilt als erloschen (Regel `mandatErloschen`, Anzeige und
  Prüfung im Lauf; beendet wird es beim nächsten Lauf mit Grund „36 Monate ohne Einzug“).

### Umsetzung (geteilt, Roadmap)

- **B5a:** Migration `verein_intern.glaeubiger_id`, `mandate`, `mandat_konten`, `vorabinformationen`, Referenzen,
  Protokoll ohne IBAN, `mandat_erfassen`; Regeln (`glaeubigerIdGueltig`, `vorabinformiert`, `mandatErloschen`,
  `ersterEinzug`), `js/daten/mandate.js`; pgTAP je Rolle.
- **B5b:** Einstellungen → Verein (Bankverbindung, Gläubiger-ID), Mandat am Mitglied, Mandatsformular, Mandat
  erfassen und beenden (Mockup S1–S5, S10).
- **B5c:** Online-Mandat: Edge Function `beitreten`, `beitritt_anlegen`, Formular, Aufnahme, Aufnahmebestätigung,
  erster Einzug (Mockup S11–S14).
- **B5d:** Lastschriftläufe, `zahlungen.art = 'lastschrift'`, Datei `pain.008`, gutgeschrieben, Rücklastschrift,
  Vorabinformation bei Änderung (Mockup S6–S9); bei Bedarf geteilt (Datenbank/Oberfläche).

### Nachtrag B5a (Umsetzung)

- **Anlegen nur über eine Funktion:** Angemeldete Personen haben kein Anlegerecht auf `mandate` und `mandat_konten`.
  `public.mandat_erfassen` (`security invoker`, nur `authenticated`) ruft `intern.mandat_anlegen` auf – `security
  definer` im Schema `intern`, `search_path = ''`, prüft zuerst das Amt Kassenwart und legt Mandat, Konto und
  Vorabinformation in einer Transaktion an. Enger als oben beschrieben (keine Spaltenrechte zum Anlegen).
- **Gekürzte IBAN abgesichert:** Eine Prüfbedingung lässt in `mandate.iban_kurz` nur die gekürzte Form zu (acht
  sichtbare Zeichen); der Trigger an `mandat_konten` verlangt, dass sie zur IBAN passt – auch für `service_role`
  (Online-Mandat, B5c).
- **Vorabinformation vom Papier-Mandat** mit dem Betrag, den die Sollstellung für den nächsten Einzug ansetzt
  (gewählter Beitrag, mindestens der Mindestbeitrag zu Beginn des Beitragsjahres, Ermäßigung; bei Erlass keine) und
  dem Tag des nächsten Einzugs. Liegt die Unterschrift weniger als 14 Tage davor, fällt dieser Einzug aus der Datei
  (Hinweis in B5b/B5d).

### Nachtrag B5b (Umsetzung)

- **Referenz auf dem Formular:** Beim Drucken des Mandatsformulars reserviert der Kassenwart die Mandatsreferenz
  (`public.mandatsreferenz_reservieren` → `intern.mandatsreferenz_reservieren`, `security definer`, prüft zuerst das
  Amt Kassenwart, dann die Mitgliedschaft); erneutes Drucken liefert dieselbe. `public.mandat_erfassen(mitglied,
  kontoinhaber, iban, erteilt_am, ersetzen, referenz)` übernimmt die reservierte Referenz – nur die des Mitglieds,
  nur einmal. Reservierungen (`intern.mandatsreferenzen_reserviert`, technische Tabelle ohne Änderungsprotokoll)
  verschwinden mit dem Mitglied.
- **Verfallenes Mandat** (F28): nur ein Hinweis am Mitglied; die App beendet nichts selbst.

### Nachtrag B5c (Umsetzung)

- **Referenz mit der Annahme** (nicht erst mit der Aushändigung), damit sie in der Aufnahmebestätigung steht; gültig
  wird das Mandat mit der Aushändigung (`gueltig_ab` = Eintritt). Prüfbedingung dafür gelockert: gültig nie ohne
  Referenz, Referenz aber schon vorher.
- **Erster Einzug und Vorabinformation** setzt die Datenbank bei der Aushändigung (Trigger
  `intern.online_mandat_aufnahme`): Einzugsmonat auf den ersten Monatsersten mindestens 14 Tage nach dem Eintritt,
  Vorabinformation „Aufnahme“ mit diesem Tag. Die gedruckte Bestätigung rechnet vorab mit dem Tag des Drucks; wird
  später ausgehändigt, kann der erste Einzug einen Monat später liegen – der Lauf (B5d) prüft die gespeicherte
  Vorabinformation.
- **Gläubiger-ID im Formular:** Das öffentliche Formular kann `verein_intern` nicht lesen; der Mandatstext nennt die
  Gläubiger-ID daher „mit der Aufnahmebestätigung“ (dort steht sie mit der Referenz).
- **Fassung des Mandatstexts:** `MANDAT_FASSUNG` in der Edge Function, `mandatFassung` in `js/texte.js` und
  `intern.mandat_fassung()` – eine Änderung des Texts erhöht alle drei.

### Nachtrag B5d (Umsetzung)

- **Tabellen** `lastschrift_laeufe` (je Monat höchstens ein gültiger Lauf; Nachrichten-ID für die Datei, Fälligkeit,
  gutgeschrieben bzw. verworfen) und `lastschriften` (Sollstellung, Mandat, Betrag, End-to-End-ID, Zahlung, Rückgabe
  mit Grund) – **ohne IBAN**; lesen nur der Kassenwart, schreiben nur über Funktionen (`security definer` in `intern`,
  prüfen zuerst das Amt Kassenwart; Aufrufe in `public` mit `security invoker`).
- **Auswahl in der Datenbank:** `lastschriftlauf_anlegen(monat, faellig_am)` nimmt die Sollstellungen mit Einzug im
  Monat und offenem Betrag, gültigem, zum Einzugstag nicht verfallenem Mandat mit IBAN und passender letzter
  Vorabinformation (Betrag der Sollstellung, Einzugsmonat, mindestens 14 Tage vor dem Einzug). Einzug an einem
  Bankarbeitstag (TARGET2, `intern.bankarbeitstag`) nach heute **im Monat des Laufs** – das Mitglied wurde für diesen
  Monat informiert; ist der Monat vorbei, bleibt nur die Überweisung. Die Oberfläche schlägt den ersten Bankarbeitstag
  vor, der sich noch einen Bankarbeitstag vorher einreichen lässt.
- **Teilzahlung:** Die Vorabinformation nennt den vollen Beitrag (Sollstellung); eingezogen wird nur der offene Rest –
  also höchstens der angekündigte Betrag.
- **Während ein Lauf eingereicht ist** (weder gutgeschrieben noch verworfen), lassen sich für seine Beiträge keine
  Zahlungen von Hand erfassen und keine Sollstellungen stornieren (sonst ließe sich der Einzug nicht buchen); die
  Prüfung sieht die Läufe über `intern.lastschrift_eingereicht` (`security definer`, liefert nur ja/nein).
- **Abweichungen vom Entwurf oben:** Zahlung zum Tag der Gutschrift (nicht `faellig_am`); ein verfallenes Mandat
  wird nicht beendet, nur nicht eingezogen (F28); die Datei entsteht in `js/daten/lastschrift.js`. Nach einer
  Rücklastschrift wird nicht erneut eingezogen (Überweisung bzw. Mahnung).
- **Datei im Browser:** `pain.008.001.08`, eine Sammellastschrift (`BtchBookg`), Sequenz `RCUR` auch beim ersten
  Einzug, ohne BIC (`NOTPROVIDED`), Zeichensatz SEPA (Umlaute umgeschrieben). Sie entsteht aus dem gespeicherten Lauf,
  „Erneut herunterladen“ liefert dieselbe Datei. Die IBAN liest dafür nur der Browser des Kassenwarts.
- **Zahlungen:** Art `lastschrift` mit `lastschrift_id`, nur über „Einzug gutgeschrieben“ (setzt auch den letzten
  Einzug am Mandat); Storno nur als Rücklastschrift mit Rückgabegrund (ISO 20022), bei AC04 und MD01 endet das Mandat.
  Ein Mandat mit eingereichter, noch nicht gutgeschriebener Lastschrift lässt sich nicht beenden (erst gutschreiben
  oder den Lauf verwerfen).
- **Vorabinformation bei Änderung** trägt der Kassenwart nach dem Senden ein (Brief oder E-Mail, mitgeteilt heute);
  erst dann kommt der Beitrag in den Lauf. Die App versendet nichts.
- **Aufbewahrung:** Läufe und Lastschriften als Buchungsgrundlage wie Zahlungen 10 Jahre (§ 147 AO); sie verhindern
  das Löschen von Mitglied, Mandat und Sollstellung (Anonymisierung mit D2).

## Begründung

- **Zwei Tabellen statt einer Spalte:** Nur so erzwingt die Datenbank „IBAN nur Kassenwart“, während Vorstand und
  Schriftwart Mandat, Referenz und gekürzte IBAN für Aufnahme und Bestätigung sehen.
- **Unveränderliche Mandate:** Ein Einzug muss nachweisbar zu dem Mandat passen, unter dem er lief; eine neue
  Kontoverbindung ist ein neues Mandat (SEPA verlangt bei Änderung ohnehin eine Mitteilung im nächsten Einzug, die
  ein neues Mandat vermeidet).
- **Datei im Browser statt Edge Function:** Die IBANs liest ohnehin nur der Kassenwart; eine Funktion mit
  `service_role` würde sie an einer weiteren Stelle verarbeiten. Kein neuer Dienst, keine Bibliothek.
- **Sammellastschrift:** eine Buchung je Monat (Buchungsbudget, Konzept 2.2).
- **Online-Mandat im Antrag:** weniger Papier, keine zweite Erfassung; der Nachweis (Zeitpunkt, Textfassung,
  Erklärung) ersetzt die Unterschrift, das höhere Rückgaberisiko trägt der Verein.

## Konsequenzen

- ADR 0012 und 0014 werden erweitert (Felder im Formular, Übernahme mit Mandatsreferenz und erstem Einzug); ADR 0015
  bekommt die Art `lastschrift`.
- Online-Anträge ohne Lastschrift gibt es nicht mehr; das Formular verweist für Überweiser auf den Papier-Antrag.
- Ist kein Kassenwart im Amt, gibt es keine Lastschriftläufe (bewusst; Übergabe nach `docs/dev/UEBERGABE.md`).
- Vor dem ersten Lauf: Testplan (Validator der Bank, Test-Upload), Lastschriftvereinbarung mit Online-Mandaten
  klären, Gläubiger-ID bei der Bundesbank beantragen.

## Datenschutz & Sicherheit

- **Neue Personendaten:** Kontoinhaber, IBAN (auch von Nichtmitgliedern), Datum und Form des Mandats, Nachweis des
  Online-Mandats (Zeitpunkt, Textfassung, Erklärungen – keine IP-Adresse), Vorabinformationen, Einzüge und
  Rückgaben mit Grund. **Rechtsgrundlage:** Art. 6 Abs. 1 lit. b DSGVO (Beitragspflicht, gewählte Zahlweise); für
  Kontoinhaber, die nicht Mitglied sind, lit. f (Einzug mit deren Mandat); Einzüge als Buchungsgrundlage lit. c.
- **Zugriff:** vollständige IBAN nur Kassenwart (Datenbank, nicht nur Oberfläche); sonst gekürzt; nie im
  Änderungsprotokoll, nie in Logs der Edge Function. Spaltenrechte verhindern das Setzen von Referenz, gekürzter IBAN,
  Erfasser und Zeitpunkten über die API.
- **Datei `pain.008`** enthält IBANs und entsteht auf dem Gerät des Kassenwarts: Hinweis in der App, sie nach dem
  Hochladen ins Online-Banking zu löschen; keine Speicherung in der App oder in Supabase.
- **Empfänger:** die Bank des Vereins (eigener Verantwortlicher im Zahlungsverkehr, kein Auftragsverarbeiter) über
  den Upload des Kassenwarts; Supabase wie bisher (AVV, EU).
- **Löschfristen** (Konzept 3.3, im Umsetzungs-PR B5a): Online-Mandat eines abgelehnten oder zurückgezogenen Antrags
  mit dem Antrag (6 Monate), als Spam sofort. Mandat und IBAN **14 Monate nach dem letzten Einzug bzw. nach dem Ende
  des Mandats** (Erstattungsfrist bei bestrittenem Mandat 13 Monate), danach `mandat_konten` löschen, `mandate`
  mit gekürzter IBAN bis zur Anonymisierung des Mitglieds (D2). Lastschriften und Rückgaben ohne IBAN 10 Jahre als
  Buchungsgrundlage (§ 147 AO). Vorabinformationen wie das Mandat. Bis D2 von Hand (Anleitung in
  `docs/dev/SUPABASE.md`).
- **Keine Verschlüsselung einzelner Spalten:** Der Schlüssel läge ebenfalls in der Datenbank bzw. im Browser; der
  Schutz kommt aus RLS, getrennter Tabelle und Spaltenrechten (Supabase verschlüsselt die Datenbank im Ruhezustand).
- **Dokumente** in den Umsetzungs-PRs: Verarbeitungsverzeichnis (Tätigkeit „Beiträge“, neue Datenkategorien,
  Empfänger Bank), Datenschutzhinweise für Mitglieder und im Formular „Mitglied werden“, Datenschutzerklärung der App
  (Online-Mandat), Konzept 3.3 und 4.
- **Prüfung:** `datenschutz-pruefer` für B5a, B5c und B5d, `satzung-pruefer` für B5a und B5d; pgTAP je Rolle
  (Vorsitz, Stellv., Kassenwart, Schriftwart, Mitglied ohne Amt, Konto ohne Mitglied, Administrator mit und ohne
  Mitglied, `anon`) – insbesondere: „Vorsitz und Administrator lesen `mandat_konten` nicht“, „Audit enthält keine
  IBAN“, „nur Kassenwart legt Läufe an“.
