/*
 * Alle Texte der Oberfläche (ADR 0005: nur Deutsch, aber zentral an einer Stelle).
 * Die Oberfläche duzt (Vorstand untereinander), Briefe an Mitglieder siezen (Mockup G2).
 */
export const Texte = {
  verein: 'Förderverein Sternschnuppe Wildeshausen',
  vereinKurz: 'Förderverein Sternschnuppe',
  vereinMobil: 'Sternschnuppe',
  app: 'Verwaltung',
  titel: 'Förderverein Sternschnuppe – Verwaltung',
  zumInhalt: 'Zum Inhalt springen',
  navigation: 'Bereiche',
  mehr: 'Mehr',
  weitereBereiche: 'Weitere Bereiche',
  schliessen: 'Schließen',
  version: 'Version',
  roadmap: 'Roadmap ansehen',
  roadmapUrl: 'https://github.com/fv-sternschnuppe/admin-app/blob/main/docs/ROADMAP.md',
  satzungUrl: 'https://github.com/fv-sternschnuppe/admin-app/blob/main/docs/satzung/SATZUNG.md',
  impressum: 'Impressum',
  datenschutz: 'Datenschutz',
  anmelden: 'Anmelden',
  vorschauKopf: 'Vorschau ohne Datenbank',
  abmelden: 'Abmelden',
  angemeldetAls: 'Angemeldet als',
  rolle: {
    vorstand: 'Vorstand',
    admin: 'Administrator',
    mitglied: 'Mitglied',
    ohneMitglied: 'Konto ohne Zuordnung',
    laedt: '…',
  },
  einenMoment: 'Einen Moment …',

  start: {
    geschaeftsjahr: 'Geschäftsjahr',
    datenbank: 'Datenbank',
    nichtEingerichtet: 'Noch nicht eingerichtet – die App läuft ohne gespeicherte Daten.',
    laedt: 'Verbindung wird aufgebaut …',
    /** @param {string} name @param {string} anschrift */
    verbunden: (name, anschrift) => `Verbunden: ${name}, ${anschrift}`,
    fehler: 'Nicht erreichbar. Bitte später erneut versuchen.',
    aufbau: 'Die Verwaltung wird Schritt für Schritt nach der Roadmap aufgebaut. Hinweise zu Fristen und Kennzahlen erscheinen hier, sobald die Bereiche fertig sind.',
    /** @param {string} vorname */
    gruss: vorname => vorname ? `, ${vorname}` : '',
    hinweisAdmin: 'Du bist als Administrator angemeldet, ohne Vorstandsamt. Du kannst Mitglieder, Ämter und Konten pflegen.',
    hinweisMitglied: 'Du bist als Mitglied angemeldet. Die Verwaltung ist dem Vorstand vorbehalten; eigene Angaben ansehen und ändern kommt später.',
    hinweisOhneMitglied: 'Dein Konto ist noch keinem Mitglied zugeordnet. Bitte wende dich an den Vorstand.',
    hinweisFehler: 'Deine Rolle konnte nicht geladen werden. Bitte später erneut versuchen.',
  },

  platzhalter: {
    titel: 'Dieser Bereich entsteht gerade',
    /** @param {string} bereich @param {string} schritt */
    text: (bereich, schritt) => `${bereich} kommt mit Schritt ${schritt} der Roadmap.`,
  },

  satzung: {
    text: 'Die Satzung vom 22.11.2026 steht als Text im Repository.',
    link: 'Satzung lesen',
  },

  unbekannt: {
    titel: 'Seite nicht gefunden',
    text: 'Diese Adresse gibt es nicht.',
    zurueck: 'Zur Übersicht',
  },

  anmeldung: {
    hinweis: 'Wir schicken dir einen Anmeldelink per E-Mail – ohne Passwort.',
    email: 'E-Mail-Adresse',
    senden: 'Anmeldelink senden',
    nurEingeladen: 'Nur für eingeladene Vorstandsmitglieder. Noch kein Zugang? Bitte beim Kassenwart melden.',
    pruefen: 'Prüfe dein Postfach',
    /** @param {string} email */
    gesendet: email => `Wenn ${email} eingeladen ist, kommt gleich eine E-Mail mit dem Anmeldelink. Der Link gilt eine Stunde und nur einmal.`,
    keineMail: 'Keine E-Mail da? Spam-Ordner prüfen.',
    /** @param {number} s */
    erneutIn: s => `Erneut senden (${s} s)`,
    erneut: 'Erneut senden',
    andereAdresse: 'Andere Adresse verwenden',
    vorschau: 'Vorschau ohne Datenbank: Es wurde keine E-Mail verschickt.',
    zuViele: 'Zu viele Versuche. Bitte in einer Minute erneut versuchen.',
    fehler: 'Der Anmeldelink konnte nicht angefordert werden. Bitte später erneut versuchen.',
    linkAbgelaufen: 'Der Anmeldelink ist abgelaufen oder wurde schon benutzt. Bitte einen neuen anfordern.',
    linkUngueltig: 'Die Anmeldung über den Link hat nicht geklappt. Bitte einen neuen Link anfordern.',
    linkText: 'Klicke auf „Jetzt anmelden“, um die Anmeldung auf diesem Gerät abzuschließen.',
    einladungText: 'Klicke auf „Einladung annehmen“, um dich auf diesem Gerät anzumelden.',
    jetztAnmelden: 'Jetzt anmelden',
    einladungAnnehmen: 'Einladung annehmen',
    neuerLink: 'Neuen Anmeldelink anfordern',
  },

  einstellungen: {
    titel: 'Einstellungen',
    reiterKonten: 'Vorstand & Konten',
    reiterVerein: 'Verein',
    hinweis: 'Ein Konto für die Verwaltung bekommen nur Vorstandsmitglieder. Die Einladung kommt per E-Mail von fv.sternschnuppe@web.de; der Link gilt eine Stunde. Ämter eintragen oder beenden: bis Schritt V6 der Administrator.',
    nurEinladende: 'Konten verwalten und einladen können Vorsitz, stellvertretender Vorsitz und der Administrator.',
    spalten: { amt: 'Amt', person: 'Person', seit: 'im Amt seit', konto: 'Konto', aktion: 'Aktion' },
    unbesetzt: 'unbesetzt',
    unbesetztHinweis: 'Ein Amt ist noch unbesetzt? Die Person unter „Mitglieder“ anlegen; das Amt trägt bis Schritt V6 der Administrator ein (Anleitung „Ersteinrichtung“ in docs/dev/SUPABASE.md). Danach erscheint die Person hier mit „Einladen“.',
    keineEmail: 'Keine E-Mail-Adresse hinterlegt',
    /** @param {string} datum */
    seit: datum => `seit ${datum}`,
    status: {
      aktiv: 'Konto aktiv',
      /** @param {string} datum */
      eingeladen: datum => datum ? `Eingeladen am ${datum}` : 'Eingeladen',
      keins: 'Kein Konto',
    },
    einladen: 'Einladen',
    erneut: 'Erneut einladen',
    laedt: 'Vorstand wird geladen …',
    ladeFehler: 'Der Vorstand konnte nicht geladen werden. Bitte später erneut versuchen.',
    dialog: {
      titel: 'Einladung senden',
      person: 'Person',
      email: 'E-Mail',
      vorschau: '„Du wurdest zur Verwaltung des Fördervereins Sternschnuppe Wildeshausen eingeladen. [Einladung annehmen] Der Link gilt eine Stunde …“',
      betreff: 'Betreff:',
      betreffText: 'Einladung zur Vereinsverwaltung',
      adresseFalsch: 'Stimmt die Adresse nicht? Erst im Bereich Mitglieder korrigieren (ab Schritt M2), dann einladen.',
      abbrechen: 'Abbrechen',
      senden: 'Einladung senden',
      sendet: 'Wird gesendet …',
    },
    /** @param {string} email */
    gesendet: email => `Einladung an ${email} gesendet.`,
    fehler: {
      'zu-viele': 'Zu viele Einladungen in kurzer Zeit. Bitte später erneut versuchen.',
      'hat-konto': 'Diese Person hat bereits ein aktives Konto.',
      'konto-vorhanden': 'Für diese Adresse gibt es schon ein Konto. Die Zuordnung übernimmt der Administrator.',
      'adresse-geaendert': 'Die E-Mail-Adresse wurde inzwischen geändert. Bitte die Seite neu laden und erneut prüfen.',
      'kein-vorstand': 'Konten gibt es nur für Personen mit einem Vorstandsamt.',
      'keine-email': 'Für diese Person ist keine E-Mail-Adresse hinterlegt.',
      'nicht-berechtigt': 'Einladen können nur Vorsitz, stellvertretender Vorsitz und der Administrator.',
      'fehler': 'Die Einladung konnte nicht gesendet werden. Bitte später erneut versuchen.',
    },
    schliessen: 'Meldung schließen',
  },

  mitglieder: {
    titel: 'Mitglieder',
    pfad: 'Verein',
    anlegen: 'Mitglied anlegen',
    anlegenKurz: 'Anlegen',
    suche: 'Name, E-Mail oder Ort suchen …',
    sucheLabel: 'Suche',
    status: 'Status',
    stati: { aktuell: 'aktuell', ehemalig: 'ehemalig', alle: 'alle' },
    stimme: 'stimmberechtigt',
    stimmen: { egal: 'egal', ja: 'ja', nein: 'nein' },
    /** @param {number} n @param {number} s @param {string} status */
    zusammenfassung: (n, s, status) => `${n} ${status === 'alle' ? '' : `${status}${n === 1 ? 'es' : 'e'} `}Mitglied${n === 1 ? '' : 'er'}, davon ${s} stimmberechtigt`,
    zuruecksetzen: 'Filter zurücksetzen',
    keine: 'Keine Mitglieder gefunden.',
    laedt: 'Mitglieder werden geladen …',
    ladeFehler: 'Die Mitglieder konnten nicht geladen werden. Bitte später erneut versuchen.',
    unbekannt: 'Dieses Mitglied gibt es nicht (mehr).',
    zumAntrag: 'Noch kein Mitglied – zum Aufnahmeantrag',
    spalten: { name: 'Name', kontakt: 'Kontakt', seit: 'Mitglied seit', status: 'Status', stimme: 'stimmberechtigt', amt: 'Amt / Hinweis' },
    art: { natuerlich: 'natürliche Person', juristisch: 'Organisation' },
    aktiv: 'aktiv',
    /** Stand der Mitgliedschaft (M4b) mit letztem Tag */
    stand: {
      /** @param {string} d */ gekuendigt: d => `gekündigt zum ${d}`,
      /** @param {string} d */ ausgetreten: d => `ausgetreten ${d}`,
      /** @param {string} d */ ausgeschlossen: d => `ausgeschlossen ${d}`,
      /** @param {string} d */ verstorben: d => `verstorben ${d}`,
      /** @param {string} d */ erloschen: d => `erloschen ${d}`,
    },
    /** @param {string} d */
    jaBis: d => `ja (bis ${d})`,
    /** @param {number} n @param {string} d */
    jahreswechsel: (n, d) => `Zum Jahreswechsel ${n === 1 ? 'endet 1 Mitgliedschaft' : `enden ${n} Mitgliedschaften`} (Kündigung zum ${d}). Ab dem 1.1. ${n === 1 ? 'erscheint sie' : 'erscheinen sie'} unter „ehemalig“.`,
    ja: 'ja',
    nein: 'nein',
    alterOffen: 'nein · Alter offen',
    keineEmail: '– keine E-Mail –',
    /** @param {string} n */
    ansprech: n => `Ansprechperson: ${n}`,
    bearbeiten: 'Bearbeiten',
    zurueck: 'Mitglieder',
    kontakt: 'Kontakt',
    anschrift: 'Anschrift',
    email: 'E-Mail',
    telefon: 'Telefon',
    nichtAngegeben: 'nicht angegeben',
    mitgliedschaft: 'Mitgliedschaft',
    seit: 'Mitglied seit',
    ende: 'Ende',
    endeOffen: 'offen',
    /** Grund des Endes in der Detailansicht */
    endeGrund: {
      /** @param {string} d @param {string} form */ kuendigung: (d, form) => `Kündigung eingegangen am ${d} (${form})`,
      /** @param {string} form */ ausschluss: form => `Ausschluss durch Beschluss des Vorstands (${form})`,
      verstorben: 'verstorben',
      erloschen: 'erloschen (Verlust der Rechtspersönlichkeit bzw. Auflösung)',
    },
    /** @param {string} d */
    stimmBis: d => `ja – bis ${d}`,
    volljaehrig: 'Volljährig',
    stimmberechtigt: 'Stimmberechtigt',
    stimmJa: 'ja',
    stimmOrg: 'ja – durch die Ansprechperson (F11)',
    stimmNein: 'nein – nicht volljährig',
    stimmOffen: 'nein – Volljährigkeit nicht angegeben',
    stimmEnde: 'nein – kein aktuelles Mitglied',
    amt: 'Amt',
    keinAmt: 'kein Vorstandsamt',
    beitraege: 'Beiträge',
    verlauf: 'Verlauf',
    verlaufLeer: 'Noch keine Änderungen protokolliert.',
    verlaufHinweis: 'Änderungsprotokoll: jede Änderung mit Person und Zeitpunkt, 2 Jahre gespeichert.',
    aktionen: { angelegt: 'Angelegt', geaendert: 'Geändert', geloescht: 'Gelöscht' },
    amtVerlauf: 'Amt',
    kontoVerlauf: 'Konto',
    /** Bezeichnung weiterer Tabellen im Verlauf (Beiträge, Zahlungen, Mahnungen) @type {Record<string, string>} */
    tabelleVerlauf: { sollstellungen: 'Sollstellung', zahlungen: 'Zahlung', mahnungen: 'Mahnung', beitraege: 'Beitrag', nachlaesse: 'Ermäßigung', mandate: 'Lastschrift-Mandat', mandat_konten: 'Kontoverbindung', vorabinformationen: 'Vorabinformation' },
    /** @type {Record<string, string>} */
    quelle: { postgres: 'Administrator (SQL Editor)', service_role: 'App (Einladung)', supabase_auth_admin: 'Anmeldung' },
    unbekannteQuelle: 'Vorstand',
    /** @type {Record<string, string>} */
    felder: {
      art: 'Art', vorname: 'Vorname', nachname: 'Nachname', organisation: 'Organisation', ansprechperson: 'Ansprechperson',
      strasse: 'Straße', plz: 'PLZ', ort: 'Ort', email: 'E-Mail', telefon: 'Telefon', volljaehrig: 'Volljährig',
      eingetreten_am: 'Mitglied seit', ausgetreten_am: 'Austritt', amt: 'Amt', von: 'von', bis: 'bis',
      status: 'Status', antrag_am: 'Antrag vom', antrag_form: 'Form des Antrags', datenschutzhinweis: 'Datenschutzhinweise',
      beschluss_am: 'Beschluss am', beschluss_form: 'Beschluss', ausgehaendigt_am: 'Ausgehändigt am', aushaendigung_art: 'Aushändigung',
      kuendigung_am: 'Kündigung eingegangen', kuendigung_form: 'Form der Kündigung', ausschluss_am: 'Ausschluss beschlossen am',
      ausschluss_form: 'Beschluss', ausschluss_ja: 'Ja-Stimmen', ausschluss_nein: 'Nein-Stimmen', satzung_anerkannt: 'Satzung anerkannt',
    },
    leer: '–',
    formular: {
      neu: 'Mitglied anlegen',
      bearbeiten: 'Mitglied bearbeiten',
      pfadNeu: 'Neues Mitglied',
      art: 'Art des Mitglieds',
      natuerlich: 'natürliche Person',
      juristisch: 'juristische Person / Personenvereinigung',
      person: 'Person',
      organisationTitel: 'Organisation',
      vorname: 'Vorname',
      nachname: 'Nachname',
      organisation: 'Name der Organisation',
      ansprechperson: 'Ansprechperson',
      ansprechHilfe: 'Stimmt in der Versammlung für die Organisation ab (F11).',
      volljaehrig: 'volljährig (18 Jahre oder älter) – nur dann stimmberechtigt, § 4 Abs. 7',
      volljaehrigHilfe: 'Kein Geburtsdatum – gespeichert wird nur „volljährig ja/nein“ (Frage F2).',
      kontakt: 'Kontakt',
      strasse: 'Straße und Hausnummer',
      plz: 'PLZ',
      ort: 'Ort',
      email: 'E-Mail',
      emailHilfe: 'Für Einladungen zur Mitgliederversammlung; ohne E-Mail per Post.',
      emailGesperrt: 'Die E-Mail eines Amtsträgers ändern nur Vorsitz, stellv. Vorsitz und Administrator.',
      telefon: 'Telefon',
      optional: 'optional',
      mitgliedschaft: 'Mitgliedschaft',
      seit: 'Mitglied seit',
      seitHilfe: 'Tag der Aushändigung der Aufnahmebestätigung (§ 4 Abs. 2). Für neue Anträge gibt es ab M3 den Ablauf „Aufnahme“.',
      seitGesperrt: 'Ein- und Austritt ändern nur Vorsitz, stellv. Vorsitz und Administrator.',
      pflicht: 'Pflichtfeld',
      pruefen: 'Bitte prüfen:',
      /** @type {Record<string, string>} */
      fehlt: { antrag_am: 'Eingangsdatum fehlt.', vorname: 'Vorname fehlt.', nachname: 'Nachname fehlt.', organisation: 'Name der Organisation fehlt.', strasse: 'Straße fehlt.', plz: 'PLZ fehlt.', ort: 'Ort fehlt.', eingetreten_am: '„Mitglied seit“ fehlt.', antrag_beitrag: 'Beitrag laut Antrag fehlt.' },
      /** @type {Record<string, string>} */
      format: { antrag_am: 'Eingangsdatum ist nicht gültig.', plz: 'PLZ hat fünf Ziffern.', email: 'E-Mail-Adresse ist nicht gültig.', telefon: 'Telefon: nur Ziffern, Leerzeichen und + ( ) / -.', eingetreten_am: 'Datum ist nicht gültig.', antrag_beitrag: 'Beitrag: Betrag in Euro angeben, z. B. 24 oder 24,50.' },
      /** @param {string} m */
      zuNiedrig: m => `Beitrag: mindestens ${m} je Beitragsjahr (§ 5 Abs. 1–2).`,
      abbrechen: 'Abbrechen',
      speichern: 'Speichern',
      speichert: 'Wird gespeichert …',
      /** @type {Record<string, string>} */
      fehler: {
        recht: 'Keine Berechtigung für diese Änderung (z. B. Eintritt oder E-Mail eines Amtsträgers).',
        pruefung: 'Die Angaben wurden nicht angenommen. Bitte die Felder prüfen.',
        fehler: 'Speichern fehlgeschlagen. Bitte später erneut versuchen.',
      },
      gespeichert: 'Gespeichert.',
    },
  },

  aufnahme: {
    titel: 'Aufnahme',
    /** @param {number} n */
    offen: n => `${n} offene${n === 1 ? 'r' : ''} Aufnahmeantr${n === 1 ? 'ag' : 'äge'}`,
    erfassen: 'Antrag erfassen',
    bearbeiten: 'Antrag bearbeiten',
    speichern: 'Antrag speichern',
    hinweis: 'Ablauf nach § 4 Abs. 1–2: schriftlicher Antrag → Annahme durch den Vorstand → Aufnahmebestätigung aushändigen; erst mit der Aushändigung ist die Mitgliedschaft wirksam. Abgelehnte und zurückgezogene Anträge werden nach 6 Monaten gelöscht.',
    spalten: { von: 'Antrag von', eingang: 'Eingang', form: 'Form', stand: 'Stand', schritt: 'Nächster Schritt' },
    keine: 'Keine Aufnahmeanträge.',
    laedt: 'Anträge werden geladen …',
    ladeFehler: 'Die Anträge konnten nicht geladen werden. Bitte später erneut versuchen.',
    unbekannt: 'Diesen Antrag gibt es nicht (mehr).',
    antrag: 'Antrag',
    eingang: 'Eingang am',
    form: 'Form',
    /** @type {Record<string, string>} */
    formen: { papier: 'Papier', email: 'E-Mail', online: 'Online' },
    datenschutzhinweis: 'Datenschutzhinweise für Mitglieder ausgehändigt bzw. mit dem Antrag zur Kenntnis genommen',
    antragHilfe: 'Den unterschriebenen Antrag in den Vereinsunterlagen ablegen; hier nur die Angaben.',
    beitragTitel: 'Mitgliedsbeitrag',
    beitragLabel: 'Beitrag je Beitragsjahr laut Antrag',
    /** @param {string} m */
    beitragHilfe: m => `Mindestens ${m} (§ 5 Abs. 1–2). Steht im Antrag nichts, den Mindestbeitrag eintragen.`,
    beitragHilfeOhne: 'Mindestens der Mindestbeitrag (§ 5 Abs. 1–2). Steht im Antrag nichts, den Mindestbeitrag eintragen.',
    einzugHinweis: 'Einzugsmonat ist der Beitrittsmonat (Aushändigung der Aufnahmebestätigung); verschieben lässt er sich später am Mitglied unter „Beitrag ändern“.',
    beitragBox: 'Beitrag',
    lautAntrag: 'Beitrag laut Antrag',
    /** @param {string} b */
    jeJahr: b => `${b} je Beitragsjahr`,
    /** @param {string} d @param {string} form */
    erklaert: (d, form) => `erklärt am ${d}${form ? ` (${form})` : ''}`,
    einzugsmonat: 'Einzugsmonat',
    einzugOffen: 'Beitrittsmonat – steht mit der Aushändigung fest',
    uebernahme: 'Wird übernommen, wenn der Antrag zur Mitgliedschaft führt; bei Ablehnung mit dem Antrag gelöscht.',
    ohneBeitrag: 'nicht angegeben – nach der Aufnahme am Mitglied unter „Beitrag ändern“ eintragen',
    /** @type {Record<string, string>} */
    stati: {
      beantragt: 'beantragt', aufgenommen: 'aufgenommen · Bestätigung offen', abgelehnt: 'abgelehnt', zurueckgezogen: 'zurückgezogen', aktiv: 'aktiv',
      gekuendigt: 'gekündigt', ausgeschlossen: 'ausgeschlossen', verstorben: 'verstorben', erloschen: 'erloschen', ausgetreten: 'ausgetreten',
    },
    /** @param {string} d */
    angenommenAm: d => `angenommen am ${d}`,
    /** @param {string} d @param {string} l */
    beendetAm: (d, l) => `am ${d} · Löschung ab ${l}`,
    entscheiden: 'Entscheiden',
    bestaetigung: 'Bestätigung',
    schritte: {
      eingang: 'Antrag eingegangen',
      entscheidung: 'Entscheidung des Vorstands',
      entscheidungOffen: 'offen – Annahme oder Ablehnung (§ 4 Abs. 2)',
      /** @param {string} d */
      angenommen: d => `angenommen am ${d}`,
      /** @param {string} d */
      abgelehnt: d => `abgelehnt am ${d}`,
      zurueckgezogen: 'Antrag zurückgezogen',
      aushaendigen: 'Aufnahmebestätigung aushändigen',
      nachAnnahme: 'nach der Annahme',
      ausstehend: 'noch nicht ausgehändigt',
      /** @param {string} d */
      ausgehaendigt: d => `ausgehändigt am ${d}`,
      mitglied: 'Mitglied',
      wirksam: 'wirksam ab der Aushändigung (§ 4 Abs. 2)',
      /** @param {string} d */
      seit: d => `Mitglied seit ${d}`,
    },
    /** @param {string} d @param {string} f */
    eingangText: (d, f) => `${d} · ${f}`,
    annehmen: 'Annehmen',
    ablehnen: 'Ablehnen',
    zurueckziehen: 'Antrag zurückgezogen',
    drucken: 'Bestätigung drucken',
    aushaendigungEintragen: 'Aushändigung eintragen',
    angaben: 'Angaben aus dem Antrag',
    zurKenntnis: 'zur Kenntnis genommen',
    datenschutzLabel: 'Datenschutzhinweise',
    nichtVermerkt: 'nicht vermerkt',
    zumMitglied: 'Zum Mitglied',
    bearbeitenKurz: 'Angaben bearbeiten',
    dialog: {
      annehmen: 'Antrag annehmen',
      ablehnen: 'Antrag ablehnen',
      zurueckziehen: 'Antrag zurückgezogen',
      aushaendigen: 'Aushändigung eintragen',
      beschlussAm: 'Beschluss des Vorstands am',
      beschlussForm: 'Wie beschlossen?',
      /** @type {Record<string, string>} */
      formen: { sitzung: 'in einer Vorstandssitzung', umlauf: 'im Umlauf (z. B. per E-Mail)' },
      annehmenText: 'Mit der Annahme beginnt die Mitgliedschaft; wirksam wird sie erst mit der Aushändigung der Aufnahmebestätigung (§ 4 Abs. 2). Die Bestätigung kannst du danach drucken.',
      ablehnenText: 'Eine Begründung ist nicht nötig und wird nicht gespeichert (§ 4 Abs. 2). Die Angaben werden 6 Monate nach der Ablehnung gelöscht.',
      zurueckziehenText: 'Der Antrag hat sich vor der Aushändigung erledigt (zurückgezogen, F12). Eine Mitgliedschaft entsteht nicht; die Angaben werden nach 6 Monaten gelöscht.',
      ausgehaendigtAm: 'Ausgehändigt am',
      wie: 'Wie ausgehändigt?',
      /** @type {Record<string, string>} */
      arten: { persoenlich: 'persönlich übergeben', zugang: 'per Post bzw. E-Mail zugegangen' },
      /** @param {string} name */
      aushaendigenText: name => `Ab diesem Tag ist ${name} Mitglied („Mitglied seit“, § 4 Abs. 2) – nicht vor dem Tag der Annahme und nicht in der Zukunft.`,
      bestaetigen: 'Bestätigen',
      abbrechen: 'Abbrechen',
      eintragen: 'Eintragen – Mitglied ist aktiv',
    },
    /** @type {Record<string, string>} */
    fehler: {
      recht: 'Keine Berechtigung für diesen Schritt.',
      pruefung: 'Dieser Schritt passt nicht (Datum oder Reihenfolge nach § 4). Bitte prüfen.',
      fehler: 'Speichern fehlgeschlagen. Bitte später erneut versuchen.',
    },
    online: {
      form: 'Online',
      eingang: 'Online-Formular',
      erklaert: 'Satzung anerkannt, Datenschutzhinweise bestätigt',
      hinweis: 'Online-Anträge kommen direkt hierher (Form „Online“). Angaben sind ungeprüft – offensichtlich unsinnige Anträge kann jedes Vorstandsmitglied verwerfen.',
      ungeprueft: 'Online-Antrag – Angaben ungeprüft.',
      ungeprueftText: 'Name, Anschrift und E-Mail stammen aus dem öffentlichen Formular. Spätestens mit der Aufnahmebestätigung (Post oder persönlich) zeigt sich, ob sie stimmen.',
      verwerfen: 'Als Spam verwerfen',
      dialogTitel: 'Online-Antrag verwerfen?',
      dialogText: 'Nur für offensichtlich unsinnige oder missbräuchliche Eingaben (z. B. Werbung, Fantasienamen, Anträge im Namen anderer). Der Antrag wird sofort gelöscht; im Änderungsprotokoll bleibt nur „gelöscht“ mit Person und Zeitpunkt.',
      dialogHinweis: 'Echte Anträge nicht verwerfen, sondern ablehnen (§ 4 Abs. 2) – dann gilt die Löschfrist von 6 Monaten.',
      verwerfenKnopf: 'Verwerfen und löschen',
      /** @param {string} d */
      online: d => `online am ${d}`,
      selbstErklaert: 'ja (selbst erklärt)',
      satzung: 'Satzung',
      /** @param {string} d */
      anerkannt: d => `anerkannt am ${d}`,
      /** @param {string} d @param {string} wer */
      verworfen: (d, wer) => `Als Spam verworfen: ${d}${wer ? ` von ${wer}` : ''}`,
      /** @type {Record<string, string>} */
      fehler: { recht: 'Dieser Antrag kann nicht mehr verworfen werden (nur unentschiedene Online-Anträge, nur Vorstand).', fehler: 'Verwerfen fehlgeschlagen. Bitte später erneut versuchen.' },
    },
    brief: {
      titel: 'Bestätigung der Aufnahme',
      /** @param {string} antrag @param {string} beschluss */
      text: (antrag, beschluss) => `der Vorstand hat Ihren Antrag auf Mitgliedschaft vom ${antrag} am ${beschluss} angenommen. Mit der Aushändigung dieser Bestätigung wird Ihre Mitgliedschaft wirksam (§ 4 Abs. 2 der Satzung).`,
      beitrag: 'Ihren Beitrag und den Monat des Einzugs teilen wir Ihnen gesondert mit.',
      // mit Online-Mandat (B5c, Mockup B5 S14)
      /** @param {string} b */
      beitragMandat: b => `Ihr Beitrag beträgt ${b} je Beitragsjahr. Sie haben uns ein SEPA-Lastschriftmandat erteilt:`,
      glaeubiger: 'Gläubiger-ID',
      referenz: 'Mandatsreferenz',
      konto: 'Konto',
      einzug: 'Einzug',
      /** @param {string} b @param {string} erster @param {string} monat */
      einzugText: (b, erster, monat) => `${b} erstmals am ${erster}, danach jährlich zum 1. ${monat}`,
      vorab: 'Diese Mitteilung ist die Vorabinformation zur Lastschrift. Ändern sich Betrag oder Termin, informieren wir Sie mindestens 14 Tage vorher.',
      leer: '____________',
      gruss: 'Die Datenschutzhinweise für Mitglieder haben Sie mit dem Antrag erhalten. Herzlich willkommen im Förderverein!',
      ausgehaendigt: 'Ausgehändigt am ____________',
      zurueck: 'Zurück zum Antrag',
      erstNachAnnahme: 'Die Aufnahmebestätigung gibt es erst, wenn der Vorstand den Antrag angenommen hat.',
    },
  },

  /** Ende der Mitgliedschaft (M4b, Mockup M4) */
  austritt: {
    titel: 'Mitgliedschaft beenden',
    wer: 'Vorsitz, stellv. Vorsitz, Administrator',
    knopf: { kuendigung: 'Kündigung erfassen', tod: 'Tod eintragen', erloschen: 'Erlöschen eintragen', ausschluss: 'Ausschluss eintragen' },
    bestaetigungDrucken: 'Kündigungsbestätigung drucken',
    mitglied: 'Mitglied',
    /** @param {string} d */
    seit: d => `Mitglied seit ${d}`,
    dialog: {
      kuendigung: 'Kündigung erfassen',
      tod: 'Tod eintragen',
      erloschen: 'Erlöschen eintragen',
      ausschluss: 'Ausschluss eintragen',
      eingang: 'Eingang am',
      form: 'Form',
      formen: { brief: 'Brief', email: 'E-Mail' },
      formHilfe: 'Schriftlich heißt Brief oder E-Mail (§ 4 Abs. 3, F18).',
      /** @param {string} zum @param {string} frist @param {string} name */
      rechtzeitig: (zum, frist, name) => `Wirksam zum ${zum} – eingegangen bis ${frist} (mindestens 4 Wochen vor Jahresende, § 4 Abs. 3, F13). Bis dahin bleibt ${name} Mitglied mit allen Rechten.`,
      /** @param {string} frist */
      rechtzeitigZusatz: frist => `Nach dem ${frist} eingegangen wäre die Kündigung erst zum 31.12. des Folgejahres wirksam. Eine zugegangene Kündigung lässt sich nicht einseitig zurücknehmen; der Termin ist immer der frühestmögliche (F19).`,
      /** @param {string} jahr @param {string} frist @param {string} zum */
      zuSpaet: (jahr, frist, zum) => `Zu spät für ${jahr}: Eingang nach dem ${frist} – wirksam erst zum ${zum} (§ 4 Abs. 3, F13). Die Kündigungsbestätigung nennt dieses Datum.`,
      beschlussAm: 'Beschluss des Vorstands am',
      beschluss: 'Beschluss',
      beschlussFormen: { sitzung: 'Sitzung', umlauf: 'Umlauf' },
      ja: 'Ja-Stimmen',
      nein: 'Nein-Stimmen',
      enthaltungen: 'Enthaltungen',
      enthaltungenHilfe: 'Zählen nicht und werden nicht gespeichert (§ 7 Abs. 5, F16).',
      /** @param {number} ja @param {number} gueltig */
      erreicht: (ja, gueltig) => `Zweidrittelmehrheit erreicht (${ja} von ${gueltig} gültigen Stimmen; Enthaltungen zählen nicht, § 4 Abs. 4, § 7 Abs. 5).`,
      /** @param {number} ja @param {number} gueltig */
      verfehlt: (ja, gueltig) => `Keine Zweidrittelmehrheit (${ja} von ${gueltig} gültigen Stimmen) – der Ausschluss ist nicht beschlossen (§ 4 Abs. 4).`,
      stimmenFehlen: 'Ja- und Nein-Stimmen eintragen (ganze Zahlen).',
      ausschlussText: 'Gründe nach § 4 Abs. 3: schwerer Verstoß gegen Ziele und Interessen des Vereins, Schaden für das Ansehen oder Beitragsrückstand über ein halbes Jahr trotz Mahnung. Die Mitgliedschaft endet am Tag des Beschlusses (F14). Gründe stehen im Protokoll der Vorstandssitzung, nicht in der App. Nur ordnungsgemäß gefasste Beschlüsse eintragen: beschlussfähig (§ 7 Abs. 4), im Umlauf mit Zustimmung aller zum Verfahren (§ 7 Abs. 7, F17).',
      verstorbenAm: 'Verstorben am',
      erloschenAm: 'Erloschen am',
      todText: 'Die Mitgliedschaft endet mit dem Todestag. Die Daten werden nach dem Löschkonzept reduziert.',
      erloschenText: 'Verlust der Rechtspersönlichkeit bzw. Auflösung der Organisation; die Mitgliedschaft endet an diesem Tag. Die Daten werden nach dem Löschkonzept reduziert.',
      /** @param {string} name @param {string} amt @param {string} bis */
      amtEndet: (name, amt, bis) => `Amt endet: ${name} ist ${amt}. Mit der Mitgliedschaft endet auch das Amt, spätestens am ${bis} (§ 7 Abs. 1).`,
      hinzuwahl: 'Der Vorstand ergänzt sich bis zur nächsten Wahl durch Hinzuwahl (§ 7 Abs. 1).',
      amtVertretung: 'Bis dahin vertritt die andere Person nach § 26 BGB den Verein allein, sofern das Amt besetzt ist. Impressum („vertreten durch“) aktualisieren.',
      abbrechen: 'Abbrechen',
      eintragen: { kuendigung: 'Kündigung eintragen', tod: 'Eintragen', erloschen: 'Eintragen', ausschluss: 'Ausschluss eintragen' },
    },
    /** @type {Record<string, string>} */
    fehler: {
      recht: 'Das Ende einer Mitgliedschaft tragen nur Vorsitz, stellv. Vorsitz oder Administrator ein.',
      pruefung: 'Das passt nicht (Datum, Mehrheit oder Reihenfolge nach § 4). Bitte prüfen.',
      fehler: 'Speichern fehlgeschlagen. Bitte später erneut versuchen.',
    },
    brief: {
      titel: 'Bestätigung Ihrer Kündigung',
      /** @param {string} eingang @param {string} ende */
      text: (eingang, ende) => `Ihre Kündigung der Mitgliedschaft ist am ${eingang} bei uns eingegangen. Nach § 4 Abs. 3 der Satzung endet Ihre Mitgliedschaft mit Ablauf des ${ende}. Bis dahin bleiben Sie Mitglied mit allen Rechten und Pflichten.`,
      /** @param {string} frist @param {string} ende */
      spaet: (frist, ende) => `Ihre Kündigung ist nach dem ${frist} eingegangen, also weniger als 4 Wochen vor Jahresende; der nächste zulässige Termin ist daher der ${ende}.`,
      beitrag: 'Geleistete Beiträge, Spenden oder sonstige Aufwendungen werden nicht zurückgezahlt (§ 4 Abs. 5). Ihre Daten löschen wir nach Ende der gesetzlichen Aufbewahrungsfristen.',
      gruss: 'Vielen Dank für Ihre Unterstützung des Fördervereins!',
      zurueck: 'Zurück zum Mitglied',
      keineKuendigung: 'Für dieses Mitglied ist keine Kündigung eingetragen.',
    },
  },

  /** Beiträge (B2b, Mockup B2, ADR 0013) */
  /** Zahlungen auf Beiträge (Mockup B3, ADR 0015) */
  zahlungen: {
    reiter: { uebersicht: 'Übersicht', zahlungen: 'Zahlungen', mahnungen: 'Mahnungen' },
    pfad: 'Verein',
    titel: 'Beiträge',
    laedt: 'Zahlungen werden geladen …',
    ladeFehler: 'Die Zahlungen konnten nicht geladen werden. Bitte später erneut versuchen.',
    offen: 'Offen',
    /** @param {number} n @param {number} t */
    offenText: (n, t) => `${n} ${n === 1 ? 'Beitragsjahr' : 'Beitragsjahre'}${t > 0 ? ` · davon ${t} teilweise bezahlt` : ''}`,
    rueckstand: 'Im Rückstand seit mehr als 3 Monaten',
    rueckstandText: 'Mahnungen im Reiter „Mahnungen“; Ausschluss erst nach Mahnung (§ 4 Abs. 3)',
    /** @param {string} j */
    eingegangen: j => `Eingegangen ${j}`,
    /** @param {number} n */
    eingegangenText: n => `${n} ${n === 1 ? 'Zahlung' : 'Zahlungen'} · Geschäftsjahr = Kalenderjahr`,
    filterLabel: 'Stand',
    filter: {
      /** @param {number} n */ offen: n => `Offen (${n})`,
      /** @param {number} n */ bezahlt: n => `Bezahlt (${n})`,
      /** @param {number} n */ alle: n => `Alle (${n})`,
    },
    spalten: { mitglied: 'Mitglied', jahr: 'Beitragsjahr', soll: 'Soll', bezahlt: 'Bezahlt', offen: 'Offen', stand: 'Stand' },
    aktion: 'Aktion',
    /** @param {string} d */
    faellig: d => `fällig ${d}`,
    /** @param {string} d */
    einzug: d => `Einzug ${d}`,
    /** @param {number} n */
    summe: n => `${n} ${n === 1 ? 'Beitragsjahr' : 'Beitragsjahre'}`,
    keine: { offen: 'Keine offenen Beiträge.', bezahlt: 'Noch keine bezahlten Beiträge.', alle: 'Noch keine Sollstellungen – zuerst den Beitragslauf anlegen.' },
    hinweis: 'Grundlage sind die Sollstellungen aus dem Beitragslauf. Rückstand ab Einzug (Fälligkeit bzw. gestundeter Einzug, F23/F26). Lastschriften trägt der Kassenwart im Beitragslauf mit „Einzug gutgeschrieben“ ein.',
    nurLesen: 'Schriftwart und Kassenprüfer sehen Zahlungen, erfassen und stornieren aber nicht.',
    stand: {
      rueckstand: 'im Rückstand', teilweise: 'teilweise bezahlt', offen: 'offen', erlassen: 'erlassen (§ 4 Abs. 9)',
      /** @param {string} d */ bezahlt: d => `bezahlt am ${d}`,
    },
    /** @param {string} d @param {number} n */
    seit: (d, n) => `seit ${d} (${n} ${n === 1 ? 'Monat' : 'Monate'})`,
    /** @param {string} d */
    offenSeit: d => `offen seit Einzug ${d}`,
    /** @param {string} d */
    offenBis: d => `Einzug ${d} (Stundung)`,
    /** @param {string} d */
    gekuendigt: d => `gekündigt zum ${d}`,
    arten: { ueberweisung: 'Überweisung', bar: 'bar', lastschrift: 'Lastschrift' },
    /** @param {string} n */
    erfasstVon: n => `erfasst von ${n}`,
    administrator: 'Administrator',
    erfassen: 'Zahlung erfassen',
    /** @param {string} n */
    erfassenFuer: n => `Zahlung erfassen: ${n}`,
    // am Mitglied (Mockup B3, S4)
    standLabel: 'Stand',
    /** @param {string} o */
    standOffen: o => `offen ${o}`,
    zahlungenTitel: 'Zahlungen',
    boxSpalten: { eingang: 'Eingang', jahr: 'Beitragsjahr', art: 'Art', betrag: 'Betrag' },
    keineZahlungen: 'Noch keine Zahlungen.',
    keineSoll: 'Noch keine Sollstellung – Zahlungen erst nach dem Beitragslauf.',
    stornieren: 'Stornieren',
    /** @param {string} g */
    storniert: g => `storniert: ${g}`,
    dialog: {
      titel: 'Zahlung erfassen',
      mitglied: 'Mitglied',
      jahr: 'Beitragsjahr',
      offen: 'Offen',
      /** @param {string} o @param {string} s */
      offenVon: (o, s) => `${o} von ${s}`,
      eingang: 'Eingang am',
      eingangHilfe: 'Tag der Gutschrift bzw. der Barzahlung, nicht in der Zukunft',
      betrag: 'Betrag',
      betragHilfe: 'vorbelegt mit dem offenen Betrag',
      art: 'Art',
      lastschrift: 'Lastschrift: über den Beitragslauf (Einzug gutgeschrieben)',
      danachBezahlt: 'Danach: bezahlt',
      /** @param {string} o */
      danachTeilweise: o => `Danach: teilweise bezahlt, offen ${o}`,
      hinweis: 'Wer die Zahlung erfasst, steht im Verlauf. Die Zahlung bucht automatisch in der Kasse (Überweisung auf das Girokonto, bar in die Barkasse; ab dem Stichtag des Kontos).',
      speichern: 'Zahlung speichern',
      fehler: {
        eingang_am: { fehlt: 'Bitte das Eingangsdatum angeben.', format: 'Das Datum ist nicht gültig.', zukunft: 'Der Eingang liegt in der Zukunft.' },
        betrag: { fehlt: 'Bitte den Betrag angeben.', format: 'Betrag in Euro, z. B. 12 oder 12,50.' },
        /** @param {string} o */
        zuViel: o => `Höchstens der offene Betrag (${o}).`,
        art: 'Bitte die Art wählen.',
      },
      mehrHinweis: 'Mehr als offen? Den Mehrbetrag nicht als Beitrag erfassen – er ist eine Spende (Erfassung folgt mit Phase 5) oder geht zurück. Ein höherer Beitrag für die nächsten Jahre wird unter „Beitrag ändern“ festgelegt.',
      storno: {
        titel: 'Zahlung stornieren?',
        zahlung: 'Zahlung',
        text: 'Nur für Fehleingaben (falscher Betrag, falsches Mitglied, doppelt erfasst). Die Zahlung bleibt mit Grund sichtbar und zählt nicht mehr; der Beitrag ist danach wieder offen.',
        grund: 'Grund',
        grundHilfe: 'höchstens 200 Zeichen, keine Angaben zu persönlichen Umständen',
        keineErstattung: 'Gezahlte Beiträge werden nicht erstattet (§ 4 Abs. 5) – das Storno ist keine Rückzahlung. In der Kasse entsteht eine Gegenbuchung.',
        knopf: 'Stornieren',
      },
    },
    /** @type {Record<string, string>} */
    fehler: {
      recht: 'Keine Berechtigung für diese Zahlung.',
      pruefung: 'Nicht gespeichert: Betrag höher als offen, Datum in der Zukunft, Sollstellung storniert – oder beim Storno einer Barzahlung reicht die Barkasse nicht. Bitte neu laden und prüfen.',
      doppelt: 'Diese Zahlung gibt es schon.',
      fehler: 'Speichern fehlgeschlagen. Bitte später erneut versuchen.',
    },
  },
  /** Mahnungen (B4b, Mockup B4, ADR 0016) */
  mahnungen: {
    laedt: 'Mahnungen werden geladen …',
    ladeFehler: 'Die Mahnungen konnten nicht geladen werden. Bitte später erneut versuchen.',
    rueckstand: 'Im Rückstand',
    /** @param {number} n */
    rueckstandText: n => `${n} ${n === 1 ? 'Mitglied' : 'Mitglieder'} · ab Einzug (F23)`,
    ungemahnt: 'Noch nicht gemahnt',
    ungemahntText: 'Mahnung frühestens 4 Wochen nach Einzug',
    ausschluss: 'Ausschluss möglich',
    ausschlussText: 'trotz Mahnung länger als ein halbes Jahr im Rückstand – entscheidet der Vorstand (§ 4 Abs. 3–4)',
    spalten: { mitglied: 'Mitglied', jahr: 'Beitragsjahr', offen: 'Offen', mahnung: 'Mahnung', ausschluss: 'Ausschluss (§ 4 Abs. 3)' },
    aktion: 'Aktion',
    /** @param {string} d @param {number} n */
    seit: (d, n) => `im Rückstand seit ${d} · ${n} ${n === 1 ? 'Monat' : 'Monate'}`,
    teilweise: 'teilweise bezahlt',
    /** @param {string} d */
    gemahnt: d => `gemahnt ${d}`,
    formen: { brief: 'Brief', email: 'E-Mail' },
    /** @param {string} form @param {string} d */
    formFrist: (form, d) => `${form} · Frist ${d}`,
    nochNicht: 'noch nicht gemahnt',
    teilsNicht: 'ein Beitragsjahr noch nicht gemahnt',
    /** @param {string} d */
    moeglichSeit: d => `seit ${d}`,
    /** @param {string} d */
    moeglichAb: d => `möglich ab ${d}, wenn bis dahin nicht bezahlt`,
    /** @param {string} d */
    fruehestens: d => `frühestens ab ${d}, nur nach Mahnung`,
    nurNachMahnung: 'erst nach einer Mahnung',
    /** @param {string} d */
    ausgetreten: d => `ausgetreten ${d}`,
    /** @param {string} d */
    endet: d => `endet am ${d}`,
    keinAusschluss: 'kein Ausschluss mehr; Beitrag bleibt (F25)',
    mahnen: 'Mahnen',
    erneut: 'Erneut mahnen',
    /** @param {string} n */
    mahnenFuer: n => `Mahnung erstellen: ${n}`,
    /** @param {string} d */
    mahnbarAb: d => `mahnbar ab ${d}`,
    /** @param {number} n */
    summe: n => `${n} ${n === 1 ? 'Mitglied' : 'Mitglieder'} im Rückstand`,
    keine: 'Kein Beitrag im Rückstand.',
    /** @param {string} d */
    hinweis: d => `Stichtag heute (${d}). Das halbe Jahr läuft ab Fälligkeit bzw. Einzug, gemahnt sein muss bis dahin (F26). Die App schließt nicht aus – sie weist nur darauf hin.`,
    nurLesen: 'Schriftwart und Kassenprüfer sehen Mahnungen, erstellen und tragen sie aber nicht ein.',
    // Mahnung erstellen (Mockup B4, S2–S5)
    erstellen: 'Mahnung erstellen',
    mahnung: 'Mahnung',
    mitglied: 'Mitglied',
    jahre: 'Beitragsjahre',
    frist: 'Zahlungsfrist',
    fristHilfe: 'Vorschlag: 14 Tage',
    form: 'Form',
    erstSenden: 'Erst drucken bzw. senden, dann eintragen: Das Datum der Mahnung zählt für den Hinweis auf einen möglichen Ausschluss (§ 4 Abs. 3, F26).',
    keinVersand: 'Die App versendet keine E-Mails: Den Text aus dem Vereinspostfach senden, dann eintragen.',
    keineAnschrift: 'Keine Anschrift hinterlegt – bitte zuerst beim Mitglied ergänzen oder per E-Mail mahnen.',
    keineEmail: 'Keine E-Mail-Adresse hinterlegt – bitte per Brief mahnen.',
    keineIban: 'Die IBAN des Vereins ist noch nicht eingetragen (Administrator, siehe Anleitung); im Schreiben bleibt die Zeile zum Ausfüllen frei.',
    nichtsMahnbar: 'Für dieses Mitglied ist derzeit kein Beitrag zu mahnen.',
    keinRecht: 'Mahnungen tragen Kassenwart, Vorsitz, stellv. Vorsitz oder Administrator ein – die eigene nur der Kassenwart.',
    vorschau: 'Vorschau',
    briefDrucken: 'Brief drucken',
    eintragen: 'Als gemahnt eintragen',
    emailText: 'E-Mail-Text (bearbeitbar)',
    kopieren: 'Text kopieren',
    kopiert: 'Text kopiert.',
    nichtKopiert: 'Kopieren nicht möglich – bitte den Text markieren und kopieren.',
    emailOeffnen: 'Im E-Mail-Programm öffnen',
    zurueck: 'Zurück zur Mahnung',
    briefHinweis: 'Tipp: Im Druckdialog „Als PDF speichern“ wählen, wenn das Schreiben per E-Mail gehen soll.',
    fehlerFrist: { fehlt: 'Bitte die Zahlungsfrist angeben.', format: 'Das Datum ist nicht gültig.', vorMahnung: 'Die Frist muss nach dem Datum der Mahnung liegen.' },
    fehlerJahre: 'Bitte mindestens ein Beitragsjahr wählen.',
    // Schreiben (Brief und E-Mail)
    schreiben: {
      titel: 'Mahnung: Mitgliedsbeitrag',
      betreff: 'Mahnung Mitgliedsbeitrag – Förderverein Sternschnuppe',
      betreffZeile: 'Betreff: ',
      einleitung: 'Ihr Mitgliedsbeitrag ist nach § 5 Abs. 3 der Satzung jeweils im Voraus für das Beitragsjahr fällig. Bei uns ist bisher kein vollständiger Zahlungseingang verbucht:',
      spalten: { jahr: 'Beitragsjahr', seit: 'fällig seit', offen: 'offen' },
      /** @param {string} jahr @param {string} seit @param {string} offen */
      zeileEmail: (jahr, seit, offen) => `Für das Beitragsjahr ${jahr} sind seit dem ${seit} noch ${offen} offen.`,
      bitte: ['Bitte überweisen Sie ', ' bis zum ', ':'],
      /** @param {string} betrag @param {string} frist */
      bitteEmail: (betrag, frist) => `Bitte überweisen Sie ${betrag} bis zum ${frist} an`,
      empfaenger: 'Empfänger',
      iban: 'IBAN',
      zweck: 'Verwendungszweck',
      /** @param {string} jahre @param {string} name */
      zweckText: (jahre, name) => `Mitgliedsbeitrag ${jahre}, ${name}`,
      ibanLeer: '____________________________',
      gegenstandslos: 'Haben Sie inzwischen gezahlt, ist dieses Schreiben gegenstandslos. Wenn Ihnen die Zahlung schwerfällt, sprechen Sie uns bitte an: Fördern Sie den Verein durch gemeinnützige Arbeit, kann der Vorstand den Beitrag auf Antrag ermäßigen oder erlassen (§ 4 Abs. 9).',
      gegenstandslosEmail: 'Haben Sie inzwischen gezahlt, ist diese Nachricht gegenstandslos. Wenn Ihnen die Zahlung schwerfällt, sprechen Sie uns bitte an: Fördern Sie den Verein durch gemeinnützige Arbeit, kann der Vorstand den Beitrag auf Antrag ermäßigen oder erlassen (§ 4 Abs. 9).',
      satzung: 'Hinweis nach § 4 Abs. 3 der Satzung: Ein Mitglied, das trotz Mahnung mit dem Beitrag länger als ein halbes Jahr im Rückstand ist, kann durch Beschluss des Vorstands ausgeschlossen werden.',
      gruss: 'Mit freundlichen Grüßen',
      /** @param {string} verein */
      grussEmail: verein => `Mit freundlichen Grüßen\nder Vorstand des ${verein}`,
    },
    // Als gemahnt eintragen (Mockup B4, S5)
    dialog: {
      titel: 'Als gemahnt eintragen',
      offen: 'offen',
      am: 'Gemahnt am',
      amHilfe: 'Datum des Briefs bzw. der E-Mail, nicht in der Zukunft',
      fehler: {
        fehlt: 'Bitte das Datum angeben.', format: 'Das Datum ist nicht gültig.', zukunft: 'Das Datum liegt in der Zukunft.',
        /** @param {string} d */
        zuFrueh: d => `Frühestens 4 Wochen nach dem Einzug (ab ${d}).`,
      },
      /** @param {string} ab @param {string} einzug */
      ausschlussAb: (ab, einzug) => `Ausschluss wegen Rückstands möglich ab ${ab}, wenn bis dahin nicht bezahlt (sechs Monate ab Einzug ${einzug}, F26).`,
      /** @param {string} ende */
      keinAusschluss: ende => `Die Mitgliedschaft endet ${ende} – danach ist kein Ausschluss mehr möglich; der Beitrag bleibt geschuldet (F25).`,
      knopf: 'Eintragen',
    },
    // am Mitglied (Mockup B4, S6)
    amMitglied: 'Mahnung',
    /** @param {string} d @param {string} form @param {string} frist */
    eintrag: (d, form, frist) => `${d} · ${form} · Frist ${frist}`,
    /** @param {string} n */
    eingetragenVon: n => `eingetragen von ${n}`,
    /** @param {string} g */
    storniert: g => `storniert: ${g}`,
    stornieren: 'Stornieren',
    warnTitel: 'Ausschluss wegen Beitragsrückstands möglich (§ 4 Abs. 3).',
    /** @param {string} gemahnt @param {string} offen @param {string} faellig */
    warnText: (gemahnt, offen, faellig) => `Trotz Mahnung vom ${gemahnt} seit mehr als einem halben Jahr im Rückstand (${offen}, fällig ${faellig}). Ausschließen kann nur der Vorstand mit Zweidrittelmehrheit (§ 4 Abs. 4) – oder er wartet ab bzw. ermäßigt auf Antrag.`,
    zumEnde: 'Mitgliedschaft beenden …',
    storno: {
      titel: 'Mahnung stornieren?',
      text: 'Nur für Fehleingaben (falsches Datum, nicht versandt). Das ganze Schreiben bleibt mit Grund sichtbar und zählt nicht mehr für den Hinweis auf einen Ausschluss.',
      grund: 'Grund',
      grundHilfe: 'höchstens 200 Zeichen, keine Angaben zu persönlichen Umständen',
      knopf: 'Stornieren',
    },
    /** @type {Record<string, string>} */
    fehler: {
      recht: 'Keine Berechtigung für diese Mahnung.',
      pruefung: 'Nicht gespeichert: Beitrag inzwischen bezahlt, Datum zu früh oder in der Zukunft. Bitte neu laden und prüfen.',
      doppelt: 'Diese Mahnung gibt es schon.',
      fehler: 'Speichern fehlgeschlagen. Bitte später erneut versuchen.',
    },
  },
  /** SEPA-Lastschrift: Bankverbindung, Gläubiger-ID, Mandate (B5b, Mockup B5, ADR 0017) */
  lastschrift: {
    /** Lastschriftlauf je Monat, nur Kassenwart (B5d, Mockup B5 S6–S9) */
    lauf: {
      /** @param {string} monat */
      titel: monat => `SEPA-Lastschrift ${monat}`,
      laedt: 'Lastschrift wird geladen …',
      ladeFehler: 'Lastschrift konnte nicht geladen werden. Bitte später erneut versuchen.',
      /** @param {string} monat @param {string} am */
      sollOk: (monat, am) => `Sollstellung für ${monat} angelegt (${am})`,
      sollFehlt: 'Noch keine Sollstellung für diesen Monat – zuerst oben anlegen.',
      vereinOk: 'Gläubiger-ID und Bankverbindung des Vereins eingetragen',
      vereinFehlt: 'Gläubiger-ID oder IBAN des Vereins fehlen –',
      vereinEintragen: 'unter Einstellungen → Verein eintragen',
      /** @param {number} n */
      mandateOk: n => `${n} ${n === 1 ? 'Beitrag' : 'Beiträge'} mit gültigem Mandat (unterschrieben, nicht beendet, in den letzten 36 Monaten genutzt oder neu) und Vorabinformation`,
      /** @param {string} name @param {string} bis */
      vorabFehlt: (name, bis) => [name, `: Betrag oder Einzug seit der letzten Vorabinformation geändert – Vorabinformation senden und eintragen (Frist: 14 Tage vor dem Einzug, also bis ${bis}) oder per Überweisung zahlen lassen.`],
      vorabErstellen: 'Vorabinformation erstellen …',
      faellig: 'Fälligkeit (Einzug am)',
      /** @param {string} wochentag @param {string} bis */
      faelligHilfe: (wochentag, bis) => `${wochentag} · Datei bei der Bank einreichen bis ${bis} (ein Bankarbeitstag vorher; Frist der Bank prüfen)`,
      faelligFehler: 'Bitte einen Bankarbeitstag in diesem Monat wählen, frühestens am vorgeschlagenen Tag (die Datei braucht einen Bankarbeitstag Vorlauf). Ist der Monat vorbei, bleiben die Beiträge für Überweisung.',
      wochentage: ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'],
      spalten: { mitglied: 'Mitglied', jahr: 'Beitragsjahr', betrag: 'Offen', zahlweise: 'Zahlweise' },
      lastschrift: 'Lastschrift',
      ueberweisung: 'Überweisung',
      gruende: {
        'bezahlt': 'bereits bezahlt', 'kein-mandat': 'kein Mandat', 'nicht-gueltig': 'Mandat noch nicht gültig', 'verfallen': 'Mandat verfallen',
        'keine-iban': 'IBAN fehlt', 'vorab': 'Vorabinformation fehlt',
      },
      /** @param {number} n @param {number} l */
      summe: (n, l) => `${n} ${n === 1 ? 'Beitrag' : 'Beiträge'} · ${l} per Lastschrift`,
      sammel: 'Sammellastschrift',
      /** @param {number} n */
      sammelText: n => `${n} ${n === 1 ? 'Einzug' : 'Einzüge'} · eine Buchung auf dem Konto`,
      listeDrucken: 'Liste für Überweiser drucken',
      erstellen: 'SEPA-Datei erstellen (pain.008)',
      erstellt: 'Erstellt …',
      dateiHinweis: 'Die Datei enthält nur Beiträge mit gültigem Mandat und erfüllter Vorabinformation; die übrigen bleiben offen für Überweisung. Die App reicht nichts bei der Bank ein: Datei im Online-Banking hochladen und freigeben.',
      /** @param {string} datei @param {string} am @param {string} von @param {number} n @param {string} summe @param {string} faellig */
      datei: (datei, am, von, n, summe, faellig) => [datei, ` · erstellt ${am}${von ? ` von ${von}` : ''} · ${n} ${n === 1 ? 'Einzug' : 'Einzüge'} · ${summe} · Fälligkeit ${faellig}`],
      herunterladen: 'Erneut herunterladen',
      keineIban: 'Datei nicht möglich: Für ein Mandat fehlt die IBAN. Bitte neu laden.',
      laufSpalten: { mitglied: 'Mitglied', mandat: 'Mandat', betrag: 'Betrag', stand: 'Stand', aktion: 'Aktion' },
      /** @param {string} d */
      eingereicht: d => `eingereicht · Einzug ${d}`,
      /** @param {string} d */
      bezahlt: d => `bezahlt am ${d}`,
      /** @param {string} d */
      rueckgabe: d => `Rücklastschrift ${d}`,
      /** @param {string} grund */
      wiederOffen: grund => `${grund} · wieder offen`,
      eingezogen: 'eingezogen',
      gutschreiben: 'Einzug gutgeschrieben',
      /** @param {string} d */
      gutschreibenAb: d => `„Einzug gutgeschrieben“ ab dem Einzugstag (${d}), wenn die Sammelbuchung auf dem Konto steht.`,
      verwerfen: 'Lauf verwerfen',
      ruecklastschrift: 'Rücklastschrift',
      /** @param {string} am @param {string} von */
      gutgeschriebenHinweis: (am, von) => `„Einzug gutgeschrieben“ (am ${am}${von ? ` von ${von}` : ''}) hat die Zahlungen mit Art „Lastschrift“ eingetragen. Eine Rücklastschrift storniert die Zahlung mit Rückgabegrund; der Beitrag ist dann wieder offen (Mahnung, B4). Bankgebühren für Rücklastschriften trägt der Verein – die Satzung sieht keine Umlage vor.`,
      offenHinweis: 'Datei im Online-Banking hochladen. Wurde sie nicht eingereicht, den Lauf verwerfen – dann lässt sich eine neue Datei erstellen.',
      /** @param {string} ref @param {string} jahr */
      zweck: (ref, jahr) => `Mitgliedsbeitrag ${jahr} Mandat ${ref}`,
      angelegt: 'SEPA-Datei erstellt und heruntergeladen.',
      gutgeschrieben: 'Zahlungen „Lastschrift“ eingetragen.',
      verworfen: 'Lauf verworfen.',
      rueckErfasst: 'Rücklastschrift erfasst – der Beitrag ist wieder offen.',
      fehler: {
        recht: 'Lastschriften erstellt nur der Kassenwart.',
        pruefung: 'Nicht möglich: Datum, Mandat oder Vorabinformation passen nicht (oder keine Lastschrift im Monat). Bitte neu laden und prüfen.',
        doppelt: 'Für diesen Monat gibt es schon einen Lauf. Bitte neu laden.',
        fehler: 'Speichern fehlgeschlagen. Bitte später erneut versuchen.',
      },
      gutschriftDialog: {
        titel: 'Einzug gutgeschrieben',
        am: 'Gutgeschrieben am',
        amHilfe: 'Tag der Sammelbuchung auf dem Kontoauszug – nicht vor dem Einzug, nicht in der Zukunft',
        /** @param {number} n @param {string} summe */
        text: (n, summe) => `Trägt für ${n} ${n === 1 ? 'Beitrag' : 'Beiträge'} (${summe}) je eine Zahlung „Lastschrift“ ein und setzt den letzten Einzug am Mandat.`,
        knopf: 'Gutschrift eintragen',
        fehler: 'Bitte ein Datum ab dem Einzugstag, nicht in der Zukunft.',
      },
      verwerfenDialog: {
        titel: 'Lauf verwerfen',
        text: 'Nur, wenn die Datei nicht bei der Bank eingereicht wurde (oder die Bank sie abgelehnt hat). Danach lässt sich eine neue Datei erstellen; im Verlauf bleibt der Lauf als verworfen stehen.',
        knopf: 'Lauf verwerfen',
      },
      rueckDialog: {
        titel: 'Rücklastschrift erfassen',
        lastschrift: 'Lastschrift',
        am: 'Rückbuchung am',
        grund: 'Grund',
        grundHilfe: 'aus dem Kontoauszug: AC04 Konto erloschen, AM04 Deckung, MD01 kein Mandat, MD06 Widerspruch, MS02/MS03 sonstiger Grund',
        gruende: {
          AC04: 'AC04 – Konto erloschen', AM04: 'AM04 – keine Deckung', MD01: 'MD01 – kein Mandat', MD06: 'MD06 – Widerspruch des Zahlers',
          MS02: 'MS02 – Grund nicht genannt (Zahler)', MS03: 'MS03 – Grund nicht genannt (Bank)',
        },
        /** @param {string} offen @param {boolean} endet */
        danach: (offen, endet) => `Danach: Zahlung storniert, Beitrag wieder offen ${offen}. ${endet ? 'Das Mandat wird beendet – für den nächsten Einzug ein neues Mandat einholen.' : 'Das Mandat bleibt; der Kassenwart klärt mit dem Mitglied.'}`,
        knopf: 'Rücklastschrift speichern',
        fehler: 'Bitte ein Datum ab dem Einzug, nicht in der Zukunft.',
      },
    },
    /** Vorabinformation bei Änderung (Mockup B5 S9) */
    vorabSeite: {
      titel: 'Vorabinformation zur Lastschrift',
      box: 'Vorabinformation',
      mitglied: 'Mitglied',
      grund: 'Grund',
      /** @param {string} alt @param {string} neu */
      betragGeaendert: (alt, neu) => `Betrag geändert: ${alt} → ${neu}`,
      /** @param {string} alt @param {string} neu */
      monatGeaendert: (alt, neu) => `Einzugsmonat geändert: ${alt} → ${neu}`,
      zuSpaet: 'letzte Vorabinformation zu spät für diesen Einzug',
      keine: 'noch keine Vorabinformation',
      einzug: 'Einzug',
      form: 'Form',
      formen: { brief: 'Brief', email: 'E-Mail' },
      /** @param {string} bis @param {string} name */
      frist: (bis, name) => `Spätestens am ${bis} senden (14 Tage vor dem Einzug). Danach eintragen – erst dann kommt ${name} in die SEPA-Datei.`,
      /** @param {string} name */
      zuSpaetFuerLauf: name => `Die Frist für diesen Einzug ist verstrichen – ${name} zahlt diesmal per Überweisung; die Vorabinformation gilt ab dem nächsten Einzug.`,
      kopieren: 'Text kopieren',
      kopiert: 'Text kopiert.',
      nichtKopiert: 'Kopieren nicht möglich – Text bitte markieren und kopieren.',
      emailOeffnen: 'Im E-Mail-Programm öffnen',
      briefDrucken: 'Brief drucken',
      eintragen: 'Als mitgeteilt eintragen',
      eingetragen: 'Vorabinformation eingetragen.',
      emailText: 'E-Mail-Text (bearbeitbar)',
      keineEmail: 'Keine E-Mail-Adresse hinterlegt – bitte per Brief.',
      keineAnschrift: 'Keine Anschrift hinterlegt – bitte per E-Mail.',
      nichtNoetig: 'Für diesen Beitrag ist keine neue Vorabinformation nötig.',
      unbekannt: 'Diesen Beitrag gibt es in diesem Monat nicht.',
      zurueck: 'Zurück',
      briefTitel: 'Vorabinformation zur SEPA-Lastschrift',
      betreffZeile: 'Betreff: ',
      /** @param {string} d */
      betreff: d => `Ihr Mitgliedsbeitrag – Lastschrift am ${d}`,
      /** @param {{ betrag: string, datum: string, monat: string, iban: string, glaeubigerId: string, referenz: string }} x */
      absaetze: x => [
        `Ihr Mitgliedsbeitrag beträgt ${x.betrag} je Beitragsjahr. Wir ziehen ihn am ${x.datum} und danach jährlich im ${x.monat} per SEPA-Lastschrift von Ihrem Konto ${x.iban} ein.`,
        `Gläubiger-ID: ${x.glaeubigerId}\nMandatsreferenz: ${x.referenz}`,
        'Bitte sorgen Sie für ausreichende Deckung. Fragen? Antworten Sie einfach auf diese E-Mail.',
      ],
      /** @param {string} anrede */
      anrede: anrede => `Guten Tag ${anrede},`,
      /** @param {string} name @param {string} verein */
      gruss: (name, verein) => `Mit freundlichen Grüßen\n${name ? `${name}, ` : ''}Kassenwart\n${verein}`,
      fehler: {
        recht: 'Vorabinformationen trägt nur der Kassenwart ein.',
        pruefung: 'Nicht gespeichert: Datum oder Angaben passen nicht. Bitte neu laden.',
        doppelt: 'Schon eingetragen.',
        fehler: 'Speichern fehlgeschlagen. Bitte später erneut versuchen.',
      },
    },
    // Einstellungen → Verein (S1, S2, S19)
    bankTitel: 'Bankverbindung des Vereins',
    sepaTitel: 'SEPA-Lastschrift',
    kontoinhaber: 'Kontoinhaber',
    iban: 'IBAN',
    kreditinstitut: 'Kreditinstitut',
    verwendetIn: 'Verwendet in',
    verwendetText: 'Mahnschreiben, Mandatsformular, SEPA-Datei (Auftraggeber)',
    glaeubigerId: 'Gläubiger-ID',
    vonBundesbank: 'von der Deutschen Bundesbank',
    verfahren: 'Verfahren',
    verfahrenText: 'SEPA-Basislastschrift, wiederkehrend; eine Sammellastschrift je Monat',
    vorab: 'Vorabinformation',
    vorabText: 'mit dem Mandat (Betrag und Einzugsmonat, jährlich gleich); neu bei Änderung, mindestens 14 Tage vor dem Einzug',
    moeglich: 'Lastschrift möglich',
    bereit: 'bereit',
    nochNicht: 'noch nicht',
    nameDesVereins: 'Name des Vereins',
    nichtAngegeben: 'nicht angegeben',
    nichtEingetragen: 'noch nicht eingetragen',
    ohneGlaeubiger: 'Die Gläubiger-ID beantragt der Verein online bei der Deutschen Bundesbank. Bis dahin lassen sich Mandate erfassen, aber keine Lastschriften einziehen.',
    bearbeiten: 'Bearbeiten',
    rechteHinweis: 'Ändern dürfen Kassenwart, Vorsitz, stellv. Vorsitz und Administrator; jede Änderung steht im Verlauf. Nicht öffentlich – anders als Name und Anschrift im Impressum. Fehlt die Gläubiger-ID, bietet die App keine Lastschrift an.',
    laedt: 'Wird geladen …',
    ladeFehler: 'Konnte nicht geladen werden. Bitte später erneut versuchen.',
    bankDialog: {
      titel: 'Bankverbindung und Lastschrift',
      kontoinhaberHilfe: 'leer: Name des Vereins',
      ibanHilfe: 'wird auf die Prüfziffer geprüft',
      glaeubigerHilfe: 'Format DE, zwei Prüfziffern, ZZZ, 11 Stellen – wird auf die Prüfziffer geprüft',
      hinweis: 'Wird die Bankverbindung geändert, gilt sie für die nächste SEPA-Datei; bestehende Mandate bleiben gültig. Eine neue Gläubiger-ID braucht eine Mitteilung an alle Mitglieder mit Mandat.',
      speichern: 'Speichern',
      fehler: {
        format: 'Das Format stimmt nicht.',
        pruefziffer: 'Die Prüfziffer passt nicht – bitte Zahlendreher prüfen.',
        lang: 'Höchstens 200 Zeichen.',
      },
    },
    // Mitglied (S3, S15–S18, S10)
    zahlweise: 'Zahlweise',
    lastschrift: 'SEPA-Lastschrift',
    ueberweisung: 'Überweisung',
    keinMandat: 'kein Lastschriftmandat',
    mandatTitel: 'Lastschriftmandat',
    referenz: 'Mandatsreferenz',
    nurKassenwart: 'vollständig nur für den Kassenwart',
    unterschrieben: 'Unterschrieben am',
    /** @param {string} d @param {boolean} online */
    erteilt: (d, online) => online ? `${d} · online im Antrag` : `${d} · Original liegt vor`,
    /** @param {string} n @param {string} d */
    erfasstVon: (n, d) => `erfasst von ${n} am ${d}`,
    /** @param {string} betrag @param {string} tag @param {string} form */
    vorabWert: (betrag, tag, form) => `${betrag} jährlich zum ${tag} – ${form}`,
    vorabFormen: { mandat: 'mit dem Mandat mitgeteilt', aufnahme: 'mit der Aufnahmebestätigung mitgeteilt', brief: 'per Brief mitgeteilt', email: 'per E-Mail mitgeteilt' },
    letzterEinzug: 'Letzter Einzug',
    /** @param {string} d */
    nochKeiner: d => `noch keiner · erster Einzug ${d}`,
    nochKeinerOhne: 'noch keiner',
    verfallenTitel: 'Mandat verfallen:',
    /** @param {string} d */
    verfallenText: d => `seit ${d} mehr als 36 Monate ohne Lastschrift (z. B. wegen Erlass). Für den nächsten Einzug ein neues Mandat einholen – bis dahin Überweisung.`,
    /** @param {string} unterschrieben @param {string} einzug @param {string} naechster */
    zuKnapp: (unterschrieben, einzug, naechster) => `Unterschrieben am ${unterschrieben} – weniger als 14 Tage vor dem Einzug am ${einzug}. Dieser Beitrag kommt nicht in die Lastschrift (Vorabinformation zu spät); bitte überweisen lassen. Ab dem nächsten Einzug am ${naechster} per Lastschrift.`,
    frueher: 'Frühere Mandate',
    spalten: { referenz: 'Referenz', iban: 'IBAN', gueltig: 'gültig', ende: 'Ende' },
    endeGruende: {
      widerruf: 'Widerruf durch das Mitglied', mitgliedschaft: 'Ende der Mitgliedschaft', konto_erloschen: 'Konto erloschen',
      kein_mandat: 'kein Mandat (Rückgabe)', verfallen: 'verfallen (36 Monate ohne Einzug)', ersetzt: 'ersetzt (neue Kontoverbindung)',
    },
    formularDrucken: 'Mandatsformular drucken',
    formularKurz: 'Formular',
    erfassen: 'Mandat erfassen',
    kontoAendern: 'Kontoverbindung ändern',
    beenden: 'Mandat beenden',
    nurKassenwartAktion: 'Mandate erfassen und beenden kann nur der Kassenwart.',
    ohneMandatHinweis: 'Das Formular nennt Mandatsreferenz, Betrag und Einzugsmonat (Vorabinformation); erfassen erst mit dem unterschriebenen Original bzw. Scan.',
    /** @param {string} r */
    erfasst: r => `Mandat ${r} erfasst.`,
    // Mandat im Online-Antrag (S13)
    antragTitel: 'Lastschriftmandat',
    erteiltOnline: 'Erteilt',
    /** @param {string} d @param {string} zeit */
    erteiltAm: (d, zeit) => `${d}${zeit ? `, ${zeit}` : ''} · Online-Formular`,
    /** @param {number} f */
    nachweis: f => `Mandatstext Fassung ${f}, Bestätigung „Kontoinhaber/in bzw. verfügungsberechtigt“`,
    gueltig: 'Gültig',
    /** @param {string} r */
    gueltigMitAushaendigung: r => r ? `mit der Aushändigung der Aufnahmebestätigung; Mandatsreferenz ${r}` : 'mit der Aushändigung der Aufnahmebestätigung; die Mandatsreferenz vergibt die App mit der Annahme',
    /** @param {string} d */
    gueltigSeit: d => `seit ${d}`,
    antragHinweis: 'Bei Ablehnung oder Rückzug wird die Bankverbindung mit dem Antrag gelöscht. Stimmt etwas nicht (z. B. Kontoinhaber ist eine andere Person), vor der Aufnahme klären – ggf. mit einem Papier-Mandat.',
    // Mandat erfassen (S4)
    erfassenDialog: {
      titel: 'Lastschriftmandat erfassen',
      titelAendern: 'Neue Kontoverbindung (neues Mandat)',
      mitglied: 'Mitglied',
      /** @param {string} betrag @param {string} monat */
      beitrag: (betrag, monat) => `Beitrag ${betrag} · Einzug im ${monat}`,
      referenz: 'Mandatsreferenz',
      referenzHilfe: '(vergibt die App, steht auf dem Formular)',
      kontoinhaberHilfe: 'wie auf dem Formular unterschrieben',
      ibanOk: 'Prüfziffer stimmt',
      unterschrieben: 'Unterschrieben am',
      unterschriebenHilfe: 'nicht in der Zukunft',
      original: 'Original',
      originalText: 'liegt unterschrieben vor',
      /** @param {string} d @param {string} betrag */
      vorschau: (d, betrag) => `Erster Einzug ${d} · ${betrag}. Vorabinformation: mit dem Mandat (Betrag und Einzugsmonat stehen auf dem Formular).`,
      erlass: 'Für das nächste Beitragsjahr gilt ein Erlass (§ 4 Abs. 9) – kein Einzug.',
      ersetzen: 'Das bisherige Mandat endet mit „ersetzt“.',
      hinweis: 'Nur mit unterschriebenem Original (Papier oder unterschriebener Scan). Aufbewahren, solange das Mandat gilt, und 14 Monate nach dem letzten Einzug.',
      speichern: 'Mandat speichern',
      fehler: {
        kontoinhaber: { fehlt: 'Bitte den Kontoinhaber angeben.', lang: 'Höchstens 70 Zeichen.' },
        iban: { fehlt: 'Bitte die IBAN angeben.', format: 'Die IBAN ist unvollständig.', pruefziffer: 'Die Prüfziffer passt nicht – bitte Zahlendreher prüfen.', land: 'Lastschrift nur aus dem SEPA-Raum.' },
        erteilt_am: { fehlt: 'Bitte das Datum angeben.', format: 'Das Datum ist nicht gültig.', zukunft: 'Das Datum liegt in der Zukunft.' },
        original: 'Bitte bestätigen, dass das unterschriebene Original vorliegt.',
      },
    },
    // Mandat beenden (S16)
    beendenDialog: {
      titel: 'Mandat beenden',
      mandat: 'Mandat',
      am: 'Beendet am',
      amHilfe: 'nicht in der Zukunft',
      grund: 'Grund',
      /** @param {string} n */
      vorschau: n => `Danach zahlt ${n} per Überweisung, bis ein neues Mandat erfasst ist. Für eine neue Kontoverbindung stattdessen „Kontoverbindung ändern“ (neues Mandat, das alte endet als „ersetzt“).`,
      hinweis: 'Ein beendetes Mandat bleibt mit gekürzter IBAN sichtbar; die vollständige IBAN wird 14 Monate nach dem letzten Einzug gelöscht.',
      knopf: 'Mandat beenden',
      fehler: { fehlt: 'Bitte das Datum angeben.', zukunft: 'Das Datum liegt in der Zukunft.', vorErteilung: 'Das Datum liegt vor der Erteilung.' },
    },
    // Mandatsformular (S5)
    formular: {
      titel: 'SEPA-Lastschriftmandat',
      empfaenger: 'Zahlungsempfänger',
      glaeubiger: 'Gläubiger-Identifikationsnummer',
      referenz: 'Mandatsreferenz',
      referenzZusatz: '(wird für jeden Einzug angegeben)',
      zahlungsart: 'Zahlungsart',
      zahlungsartText: 'wiederkehrende Zahlung (Mitgliedsbeitrag)',
      /** @param {string} verein */
      ermaechtigung: verein => `Ich ermächtige den ${verein}, Zahlungen von meinem Konto mittels Lastschrift einzuziehen. Zugleich weise ich mein Kreditinstitut an, die vom ${verein} auf mein Konto gezogenen Lastschriften einzulösen.`,
      erstattung: 'Hinweis: Ich kann innerhalb von acht Wochen, beginnend mit dem Belastungsdatum, die Erstattung des belasteten Betrages verlangen. Es gelten dabei die mit meinem Kreditinstitut vereinbarten Bedingungen.',
      vorabTitel: 'Vorabinformation:',
      /** @param {string} name @param {string} betrag @param {string} monat @param {string} erster */
      vorab: (name, betrag, monat, erster) => ` Eingezogen wird der Mitgliedsbeitrag für ${name} von ${betrag} jährlich zum 1. ${monat} (fällt der Tag nicht auf einen Bankarbeitstag, am nächsten), erstmals am ${erster}. Ändern sich Betrag oder Termin, informieren wir Sie mindestens 14 Tage vorher.`,
      vorabErlass: ' Für das nächste Beitragsjahr ist der Beitrag erlassen (§ 4 Abs. 9); den Termin des ersten Einzugs teilen wir Ihnen mindestens 14 Tage vorher mit.',
      inhaber: 'Kontoinhaber/in',
      /** @param {string} n */
      inhaberVorschlag: n => `${n} (bitte ändern, falls abweichend)`,
      anschrift: 'Anschrift',
      ortDatum: 'Ort, Datum',
      unterschrift: 'Unterschrift Kontoinhaber/in',
      rueckgabe: 'Bitte unterschrieben an den Kassenwart zurückgeben (Briefkasten im Kindergarten oder per Post). Ein Scan per E-Mail genügt, wenn das Original nachgereicht wird. Die Bankverbindung verwenden wir nur für den Einzug des Mitgliedsbeitrags (Datenschutzhinweise für Mitglieder).',
      zurueck: 'Zurück zum Mitglied',
      hinweis: 'Tipp: Im Druckdialog „Als PDF speichern“ wählen, um das Formular per E-Mail zu schicken.',
      keineGlaeubiger: 'Ohne Gläubiger-ID (Einstellungen → Verein) lässt sich kein Mandatsformular drucken.',
      keinRecht: 'Mandatsformulare druckt nur der Kassenwart.',
    },
    /** @type {Record<string, string>} */
    fehler: {
      recht: 'Keine Berechtigung – Mandate pflegt nur der Kassenwart.',
      pruefung: 'Nicht gespeichert: Angaben ungültig oder Mitgliedschaft beendet. Bitte prüfen.',
      doppelt: 'Für dieses Mitglied gibt es schon ein offenes Mandat – „Kontoverbindung ändern“ verwenden.',
      fehler: 'Speichern fehlgeschlagen. Bitte später erneut versuchen.',
    },
  },
  /** Kasse: Konten und Buchungen (K1b, K1c, Mockup K1, ADR 0018) */
  kasse: {
    titel: 'Kasse',
    laedt: 'Kasse wird geladen …',
    ladeFehler: 'Kasse konnte nicht geladen werden. Bitte später erneut versuchen.',
    reiter: { buchungen: 'Buchungen', auslagen: 'Auslagen', zweck: 'Zweckbindungen', jahr: 'Jahresrechnung', pruefung: 'Kassenprüfung', konten: 'Konten & Kategorien' },
    /** @param {number} n */
    offen: n => `${n} offen`,
    erfassen: 'Buchung erfassen',
    umbuchung: 'Umbuchung',
    konten: { giro: 'Girokonto', bar: 'Barkasse' },
    kontoKurz: { giro: 'Giro', bar: 'Bar' },
    /** @param {string} d */
    standAm: d => `Stand ${d}`,
    /** @param {number} jahr */
    geschaeftsjahr: jahr => `Geschäftsjahr ${jahr}`,
    /** @param {string} e @param {string} a */
    einAus: (e, a) => `Einnahmen ${e} · Ausgaben ${a}`,
    bereiche: { ideell: 'ideeller Bereich', vermoegen: 'Vermögensverwaltung', zweckbetrieb: 'Zweckbetrieb', wirtschaftlich: 'wirtschaftlicher Geschäftsbetrieb' },
    bereicheTitel: { ideell: 'Ideeller Bereich', vermoegen: 'Vermögensverwaltung', zweckbetrieb: 'Zweckbetrieb', wirtschaftlich: 'Wirtschaftlicher Geschäftsbetrieb' },
    richtungen: { einnahme: 'Einnahme', ausgabe: 'Ausgabe', beide: 'beides' },
    filter: {
      zeitraum: 'Zeitraum', konto: 'Konto', bereich: 'Bereich', kategorie: 'Kategorie', suche: 'Suche', sucheHilfe: 'Gegenpartei, Text, Nr.',
      /** @param {number} j */
      jahr: j => `${j} (Geschäftsjahr)`,
      alleKonten: 'alle Konten', alleBereiche: 'alle Bereiche', alleKategorien: 'alle Kategorien',
      richtung: 'Richtung', richtungen: { alle: 'Alle', einnahmen: 'Einnahmen', ausgaben: 'Ausgaben' },
    },
    spalten: { nr: 'Nr.', datum: 'Datum', gegenpartei: 'Gegenpartei · Text', kategorie: 'Kategorie · Bereich', konto: 'Konto', betrag: 'Betrag', hinweis: 'Hinweis' },
    /** @param {number} n @param {string} e @param {string} a */
    summe: (n, e, a) => `${n} ${n === 1 ? 'Buchung' : 'Buchungen'} · Einnahmen ${e} · Ausgaben ${a}`,
    keine: 'Keine Buchungen für diese Auswahl.',
    umbuchungText: 'Umbuchung',
    storniert: 'storniert',
    /** @param {string} nr */
    stornoZu: nr => `Storno zu ${nr}`,
    ausZahlung: 'aus Zahlung',
    ausLauf: 'aus Beitragslauf',
    ausRuecklastschrift: 'Rücklastschrift',
    hinweis: 'Beträge in Cent gespeichert; Nummer je Geschäftsjahr (Kalenderjahr, § 1 Abs. 4) fortlaufend. Ausgaben brauchen einen Beleg; der Kontoauszug-Import folgt mit K3. Gebuchtes wird nicht geändert, nur storniert (Gegenbuchung).',
    nurLesen: 'Buchen, umbuchen und stornieren: nur der Kassenwart. Vorsitz, Stellvertretung und Schriftwart (zugleich Kassenprüfer) lesen alles; Prüfvermerke folgen mit K7.',
    mobilHinweis: 'Z. B. beim Elterncafé direkt die Bareinnahme buchen; Filter und Summen am Computer.',
    dialog: {
      titel: 'Buchung erfassen',
      arten: { einnahme: 'Einnahme', ausgabe: 'Ausgabe', umbuchung: 'Umbuchung' },
      art: 'Art',
      datum: 'Datum',
      datumHilfe: 'Tag der Zahlung (Kontoauszug bzw. Kasse), nicht in der Zukunft',
      konto: 'Konto',
      betrag: 'Betrag',
      betragHilfe: 'in Euro, z. B. 214 oder 18,40',
      gegenpartei: 'Gegenpartei',
      gegenparteiHilfe: 'Firma oder Person – bei Mitgliedern nur der Name; nie Kinder oder Eltern (bei Kostenübernahmen der Träger bzw. die Kita, beim Verkauf kein Käufername)',
      text: 'Text',
      textHilfe: 'höchstens 140 Zeichen; keine Angaben über Kinder',
      kategorie: 'Kategorie',
      kategorieWaehlen: 'Bitte wählen …',
      /** @param {string} b */
      bereichHilfe: b => `Bereich: ${b} (aus der Kategorie, § 3 – Mittel nur für satzungsgemäße Zwecke)`,
      speichern: 'Buchung speichern',
      /** @param {string} nr */
      gebucht: nr => `Gebucht als ${nr} – bitte die Nummer auf den Beleg schreiben.`,
      gebuchtKurz: 'Gebucht.',
      von: 'Von',
      nach: 'Nach',
      /** @param {string} name @param {string} stand */
      kontoMitStand: (name, stand) => `${name} (${stand})`,
      umbuchungTextHilfe: 'z. B. „Einzahlung Elterncafé“; leer: „Umbuchung“',
      /** @param {string} von @param {string} vonStand @param {string} nach @param {string} nachStand */
      danach: (von, vonStand, nach, nachStand) => `Danach: ${von} ${vonStand}, ${nach} ${nachStand}. Eine Umbuchung ist weder Einnahme noch Ausgabe und zählt in keinem Bereich.`,
      umbuchungSpeichern: 'Umbuchung speichern',
      fehler: {
        datum: { fehlt: 'Bitte das Datum angeben.', format: 'Das Datum ist nicht gültig.', zukunft: 'Das Datum liegt in der Zukunft.', vorStichtag: 'Das Datum liegt vor dem Stichtag des Kontos.' },
        konto: { fehlt: 'Bitte ein Konto wählen.', gleich: 'Bitte zwei verschiedene Konten wählen.' },
        betrag: { fehlt: 'Bitte den Betrag angeben.', format: 'Betrag in Euro über 0, z. B. 12 oder 12,50.' },
        kategorie: { fehlt: 'Bitte eine Kategorie wählen.', richtung: 'Die Kategorie passt nicht zu Einnahme bzw. Ausgabe.' },
        gegenpartei: { fehlt: 'Bitte die Gegenpartei angeben.', lang: 'Höchstens 70 Zeichen.', format: 'Bitte ohne Zeilenumbrüche.' },
        text: { fehlt: 'Bitte einen Text angeben.', lang: 'Höchstens 140 Zeichen.', format: 'Bitte ohne Zeilenumbrüche.' },
      },
    },
    detail: {
      /** @param {string} nr */
      titel: nr => `Buchung ${nr}`,
      arten: { einnahme: 'Einnahme', ausgabe: 'Ausgabe', umbuchung: 'Umbuchung', storno: 'Storno (Gegenbuchung)' },
      datum: 'Datum', konto: 'Konto', betrag: 'Betrag', gegenpartei: 'Gegenpartei', text: 'Text', kategorie: 'Kategorie', beleg: 'Beleg',
      erfasst: 'Erfasst',
      /** @param {string} am @param {string} von */
      erfasstAm: (am, von) => von ? `${am} von ${von}` : am,
      herkunft: 'Herkunft',
      grund: 'Storno-Grund',
      /** @param {string} nr */
      stornoVon: nr => `Gegenbuchung zu ${nr}`,
      /** @param {string} nr */
      storniertDurch: nr => `storniert durch ${nr}`,
      unbekannt: 'Diese Buchung gibt es nicht.',
      stornieren: 'Stornieren …',
      hinweis: 'Gebuchtes lässt sich nicht ändern oder löschen. Ein Fehler wird storniert: Die App legt eine Gegenbuchung mit Grund an (beide bleiben sichtbar), danach wird richtig neu gebucht.',
      zahlungHinweis: 'Buchung aus einer Zahlung zum Beitrag: Storno über Beiträge → Zahlungen (bucht automatisch zurück).',
      rueckHinweis: 'Buchung aus einer Rücklastschrift: entsteht mit der Rücklastschrift im Beitragslauf und mindert die Beitragseinnahmen; nicht einzeln stornieren.',
      laufHinweis: 'Sammelbuchung aus dem Beitragslauf („Einzug gutgeschrieben“). Bei einem Fehler (z. B. falsches Datum) stornieren und richtig neu buchen – die Zahlungen bleiben.',
    },
    belege: {
      titel: 'Beleg',
      foto: 'Foto aufnehmen',
      datei: 'Datei wählen',
      pflicht: 'Pflicht bei Ausgaben: Quittung oder Rechnung als Foto oder PDF (bis 5 MB). Ohne Quittung einen Eigenbeleg ausfüllen, unterschreiben und fotografieren.',
      freiwillig: 'Bei Einnahmen freiwillig (z. B. Spendenbrief): Foto oder PDF (bis 5 MB).',
      vorlage: 'Vorlage Eigenbeleg',
      hinweis: 'Fotos werden neu gespeichert (ohne Ort und Kameradaten), Dateinamen nicht übernommen. PDFs bleiben unverändert – möglichst ohne Autor und andere Angaben speichern. Keine Kinder, keine fremden Daten – ggf. vorher abdecken. Das Papier bleibt maßgeblich und wird aufbewahrt; die Buchungsnummer daraufschreiben.',
      bestaetigen: 'Vorschau geprüft: Der Beleg zeigt nur, was zur Buchung gehört.',
      eigenbeleg: 'ist ein Eigenbeleg',
      verwendungsbestaetigung: 'ist die Verwendungsbestätigung des Trägers',
      kitaBestaetigung: 'ist die Bestätigung der Kita-Leitung (Teilhabe)',
      art: { beleg: 'Beleg', eigenbeleg: 'Eigenbeleg', verwendungsbestaetigung: 'Verwendungsbestätigung des Trägers', bestaetigung_kita: 'Bestätigung der Kita-Leitung' },
      entfernen: 'Entfernen',
      /** @param {number} bytes */
      groesse: bytes => bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} MB`,
      /** @param {string} groesse */
      pdf: groesse => `PDF, ${groesse}`,
      /** @param {string} groesse */
      bild: groesse => `Foto, ${groesse}`,
      /** @param {number} n */
      vorschau: n => `Vorschau Beleg ${n}`,
      bereitet: 'Beleg wird vorbereitet …',
      laedt: 'wird geladen …',
      fehler: {
        typ: 'Nur Fotos (JPEG, PNG, WebP, HEIC) oder PDF.',
        gross: 'Zu groß: höchstens 5 MB.',
        leer: 'Die Datei ist leer.',
        bild: 'Das Foto ließ sich nicht lesen (z. B. HEIC in diesem Browser) – bitte als JPEG oder PDF.',
        fehlt: 'Bitte einen Beleg anhängen – ohne Quittung einen Eigenbeleg.',
        bestaetigen: 'Bitte die Vorschau prüfen und bestätigen.',
        hochladen: 'Beleg nicht hochgeladen. Bitte erneut versuchen.',
        laden: 'Beleg nicht geladen.',
        reste: 'Hochgeladene Dateien konnten nicht entfernt werden – bitte dem Administrator melden (Abfrage in SUPABASE.md).',
      },
      fehlt: 'Beleg fehlt',
      keiner: 'kein Beleg',
      oeffnen: 'Öffnen',
      herunterladen: 'Herunterladen',
      /** @param {string} am */
      hochgeladen: am => `angehängt am ${am}`,
      nachreichen: 'Beleg nachreichen …',
      /** @param {string} nr */
      nachreichenTitel: nr => `Beleg zu ${nr} nachreichen`,
      anhaengen: 'Anhängen',
      angehaengt: 'Beleg angehängt.',
      rueckzug: {
        beantragen: 'Zurückziehen …',
        titel: 'Beleg zurückziehen',
        grund: 'Grund',
        grundHilfe: 'höchstens 200 Zeichen; den Inhalt nicht beschreiben (z. B. „falsches Foto“)',
        hinweis: 'Nur für ein falsches Foto oder Daten, die nicht gespeichert werden dürfen. Vorsitz oder Stellvertretung gibt frei; dann wird die Datei gelöscht – Grund, Antrag und Freigabe bleiben. Danach den richtigen Beleg nachreichen.',
        knopf: 'Beantragen',
        /** @param {string} am @param {string} grund */
        beantragt: (am, grund) => `Zurückziehen beantragt am ${am}: „${grund}“ – wartet auf Freigabe durch Vorsitz oder Stellvertretung.`,
        zuruecknehmen: 'Antrag zurücknehmen',
        freigeben: 'Freigeben …',
        freigebenTitel: 'Zurückziehen freigeben',
        freigebenText: 'Die Datei wird endgültig gelöscht. Grund, Antrag und Freigabe bleiben im Protokoll. Danach fehlt der Beleg, bis der Kassenwart den richtigen nachreicht.',
        freigebenKnopf: 'Freigeben und Datei löschen',
        /** @param {string} am @param {string} grund */
        zurueckgezogen: (am, grund) => `zurückgezogen am ${am}: „${grund}“ – Datei gelöscht`,
        beantragtOk: 'Zurückziehen beantragt.',
        zurueckOk: 'Antrag zurückgenommen.',
        freiOk: 'Freigegeben, Datei gelöscht.',
        datei: 'Freigegeben, aber die Datei ließ sich nicht löschen. Bitte erneut versuchen.',
        dateiErneut: 'Datei löschen',
      },
      recht: 'Belege anhängen und zurückziehen beantragen: nur der Kassenwart; freigeben: Vorsitz oder Stellvertretung (nicht wer beantragt hat).',
    },
    budget: {
      titel: 'Buchungsbudget Girokonto',
      /** @param {number} frei @param {boolean} einzeln */
      einstellung: (frei, einzeln) => `${frei} freie Buchungen je Monat · Sammellastschrift zählt ${einzeln ? 'je Einzug' : 'als eine Buchung'}`,
      einstellen: 'Einstellen',
      spalten: { monat: 'Monat', uebrige: 'Übrige', beitraege: 'Beiträge', summe: 'Buchungen', rest: 'Frei', stand: 'Stand' },
      /** @param {number} n */
      geschaetzt: n => `≈ ${n}`,
      geschaetztHilfe: 'geschätzt: Schnitt der übrigen Buchungen der letzten drei Monate',
      staende: { ok: 'im Rahmen', knapp: 'knapp', ueber: 'über dem Budget' },
      erklaerung: 'Zählt die Buchungen auf dem Girokonto laut Kasse (ohne Gegenbuchungen und stornierte) und plant die Einzüge aus dem Beitragslauf dazu: Lastschriften als Sammellastschrift, Überweisungen und Barzahler je Mitglied. Ohne Kontoauszug-Import eine Schätzung – die Bank zählt verbindlich.',
      /** @param {string} monat @param {number} summe @param {number} frei */
      warnung: (monat, summe, frei) => `${monat}: voraussichtlich ${summe} Buchungen auf dem Girokonto, frei sind ${frei}.`,
      /** @param {string} monat @param {number} summe @param {number} frei */
      knapp: (monat, summe, frei) => `${monat}: voraussichtlich ${summe} von ${frei} freien Buchungen.`,
      /** @param {number} n @param {string} von @param {string} nach */
      vorschlag: (n, von, nach) => `Vorschlag: ${n === 1 ? 'einen Einzug' : `${n} Einzüge`} von ${von} nach ${nach} verschieben (Einzugsmonat am Mitglied → Beitrag).`,
      /** @param {string} namen */
      zumBeispiel: namen => `z. B. ${namen}`,
      lastschriftHilft: 'Verschieben hilft hier nicht (nur Lastschriften in einer Sammellastschrift); jede Lastschrift statt Überweisung spart eine Buchung.',
      mehr: 'Buchungsbudget ansehen',
      keinGiro: 'Kein Girokonto angelegt.',
      dialog: {
        titel: 'Buchungsbudget einstellen',
        frei: 'Freie Buchungen je Monat',
        freiHilfe: 'laut Preisverzeichnis der Bank; Startwert 50, bis die Bank es bestätigt',
        zaehlweise: 'Sammellastschrift zählt',
        eine: 'als eine Buchung',
        einzeln: 'je Einzug',
        speichern: 'Speichern',
        fehler: 'Bitte eine ganze Zahl von 0 bis 9999.',
        recht: 'Einstellen dürfen Kassenwart, Vorsitz, Stellvertretung und Administrator.',
      },
      gespeichert: 'Buchungsbudget gespeichert.',
    },
    // Kassenprüfung (K7b, Mockup K7, ADR 0023)
    pruefung: {
      laedt: 'Kassenprüfung wird geladen …',
      ladeFehler: 'Kassenprüfung konnte nicht geladen werden.',
      keinJahr: 'Geprüft wird ein abgeschlossenes Geschäftsjahr (F42). Noch ist kein Jahr abgeschlossen – siehe „Jahresrechnung“.',
      jahrWahl: 'Geschäftsjahr',
      /** @param {number} j @param {string} am */
      jahrOption: (j, am) => `${j} · abgeschlossen am ${am}`,
      nichtBegonnen: 'Prüfung noch nicht begonnen',
      /** @param {string} am @param {string} wer */
      laeuft: (am, wer) => `Prüfung läuft seit ${am} – ${wer}`,
      /** @param {string} am */
      abgeschlossen: am => `Prüfung abgeschlossen am ${am}`,
      bericht: 'Prüfbericht drucken',
      abschliessen: 'Prüfung abschließen …',
      kacheln: {
        geprueft: 'Geprüft',
        /** @param {number} g @param {number} n */
        gepruefVon: (g, n) => `${g} von ${n}`,
        /** @param {string} ab @param {number} g @param {number} n */
        abdeckung: (ab, g, n) => `Ausgaben ab ${ab}: ${g} von ${n} geprüft`,
        rueckfragen: 'Rückfragen',
        /** @param {number} o @param {number} b */
        rueckfragenText: (o, b) => `${o} offen beim Kassenwart · ${b} beantwortet`,
        punkte: 'Prüfpunkte',
        /** @param {number} e */
        punkteWert: e => `${e} von 4`,
      },
      punkteTitel: 'Prüfpunkte',
      punkte: {
        bestaende: 'Bestände 31.12. mit Kontoauszug und Kassenzählung abgeglichen',
        belege: 'Belege der Stichprobe vollständig und zur Buchung passend',
        zweckbindungen: 'Zweckbindungen und Rücklagen nachvollzogen (§ 2 Abs. 4)',
        satzungszweck: 'Ausgaben satzungsgemäß (§ 2, § 3 Abs. 2) und Beschlüsse vorhanden',
      },
      stichprobe: 'Stichprobe',
      ausgabenAb: 'Ausgaben ab',
      stichprobeHilfe: 'Zeigt die Abdeckung der Ausgaben ab dem Betrag; welche Buchungen Sie prüfen, wählen Sie selbst (F43). Geprüft heißt: Beleg gesehen, Betrag, Datum und Kategorie stimmen.',
      anzeigen: 'Anzeigen',
      filter: { alle: 'alle Buchungen', ungeprueft: 'ungeprüft', geprueft: 'geprüft', rueckfrage: 'mit Rückfrage', ausgaben: 'Ausgaben ab Betrag' },
      spalten: { nr: 'Nr.', datum: 'Datum', text: 'Gegenpartei · Text', kategorie: 'Kategorie', betrag: 'Betrag', stand: 'Prüfung', aktion: 'Aktion' },
      stand: { ungeprueft: '–', geprueft: 'geprüft', rueckfrage: 'Rückfrage offen', beantwortet: 'beantwortet' },
      gepruefKnopf: 'Geprüft',
      antwortenKnopf: 'Antworten …',
      keine: 'Keine Buchungen für diese Auswahl.',
      mobilTitel: 'Rückfragen der Kassenprüfung',
      mobilKeine: 'Keine Rückfragen.',
      mobilHinweis: 'Prüfen und Bericht am Computer.',
      /** @param {string} wer @param {string} am */
      von: (wer, am) => `${wer} · ${am}`,
      /** @param {string} t */
      antwortKurz: t => `Antwort: ${t}`,
      // Hinweis bei den Buchungen (Kassenwart)
      /** @param {number} j @param {number} n */
      offenHinweis: (j, n) => `Kassenprüfung ${j}: ${n === 1 ? '1 Rückfrage' : `${n} Rückfragen`} offen.`,
      zurPruefung: 'Zur Kassenprüfung',
      // an der Buchung
      anBuchung: 'Kassenprüfung',
      keineVermerke: 'Noch kein Prüfvermerk.',
      arten: { geprueft: 'Geprüft', rueckfrage: 'Rückfrage', antwort: 'Antwort' },
      vermerk: 'Vermerk',
      vermerkArten: { geprueft: 'Geprüft, ohne Beanstandung', rueckfrage: 'Rückfrage an den Kassenwart' },
      text: 'Text',
      rueckfrageText: 'Rückfrage',
      textHilfe: 'Sieht der ganze Vorstand; ohne Angaben über Kinder.',
      speichern: 'Vermerk speichern',
      vermerkHinweis: 'Offen, bis der Kassenwart antwortet; danach setzen Sie „geprüft“ oder fragen erneut. Fehler korrigiert der Kassenwart per Storno im laufenden Jahr.',
      hindernis: {
        offen: 'Geprüft wird erst nach dem Abschluss des Geschäftsjahres (F42).',
        geprueft: 'Die Kassenprüfung dieses Jahres ist abgeschlossen.',
        ohneMitglied: 'Prüfen nur mit eigenem Mitglied.',
        eigene: 'Diese Buchung betrifft Sie selbst – prüfen Sie sie nicht (Vier-Augen-Prinzip).',
      },
      textFehler: { fehlt: 'Bitte einen Text angeben.', lang: 'Höchstens 500 Zeichen.', format: 'Bitte ohne Zeilenumbrüche.' },
      /** @param {string} nr */
      antwortTitel: nr => `Rückfrage zu ${nr} beantworten`,
      antwort: 'Antwort',
      antwortSenden: 'Antwort senden',
      gespeichert: 'Vermerk gespeichert.',
      beantwortet: 'Antwort gesendet.',
      // Abschluss
      dialog: {
        /** @param {number} j */
        titel: j => `Kassenprüfung ${j} abschließen`,
        /** @param {number} g @param {number} n */
        geprueft: (g, n) => `${g} von ${n} Buchungen geprüft.`,
        keineOffen: 'Keine Rückfrage mehr offen.',
        /** @param {number} n */
        offen: n => `${n === 1 ? 'Eine Rückfrage ist' : `${n} Rückfragen sind`} noch offen – erst klären.`,
        antrag: 'Ein Antrag auf Wiederöffnen des Jahres ist offen – erst klären.',
        alleePunkte: 'Alle Prüfpunkte abgehakt.',
        /** @param {string} p */
        punkteOffen: p => `Prüfpunkte offen: ${p} (Hinweis).`,
        ergebnis: 'Ergebnis',
        ergebnisse: { ordnungsgemaess: 'Kasse ordnungsgemäß geführt – keine Beanstandungen', mit_feststellungen: 'Ordnungsgemäß mit Feststellungen', nicht_ordnungsgemaess: 'Nicht ordnungsgemäß' },
        feststellungen: 'Feststellungen',
        feststellungenHilfe: 'Für den Bericht; Pflicht außer bei „ordnungsgemäß“. Ohne Angaben über Kinder.',
        entlastung: 'Ich empfehle der Mitgliederversammlung die Entlastung des Vorstands (§ 9 Abs. 1).',
        warnung: 'Danach sind die Prüfvermerke fest, und das Jahr lässt sich nicht mehr wieder öffnen (F39, F44). Der Prüfbericht steht zum Drucken bereit.',
        knopf: 'Prüfung abschließen',
        fertig: 'Kassenprüfung abgeschlossen.',
        fehler: { ergebnis: 'Bitte ein Ergebnis wählen.', feststellungen: 'Bitte die Feststellungen angeben.' },
      },
      // Prüfbericht (Druck)
      druck: {
        /** @param {number} j */
        titel: j => `Bericht des Kassenprüfers über das Geschäftsjahr ${j}`,
        /** @param {string} wer @param {string} zeit */
        unterzeile: (wer, zeit) => `für die Mitgliederversammlung (§ 9 Abs. 1) · Kassenprüfer: ${wer} (Schriftwart und Kassenprüfer, § 7 Abs. 1 d) · ${zeit}`,
        /** @param {string} von @param {string} bis */
        zeitraum: (von, bis) => `Prüfung vom ${von} bis ${bis}`,
        entwurf: 'Entwurf – die Prüfung ist noch nicht abgeschlossen.',
        umfang: '1. Umfang der Prüfung',
        /** @param {number} j @param {string} e @param {string} a @param {string} r */
        rechnung: (j, e, a, r) => `Jahresrechnung ${j}: Einnahmen ${e}, Ausgaben ${a}, Ergebnis ${r}`,
        /** @param {number} g @param {number} n @param {string} ab @param {number} ag @param {number} an */
        stichprobe: (g, n, ab, ag, an) => `${g} von ${n} Buchungen geprüft, darunter ${ag} von ${an} Ausgaben ab ${ab}, mit Belegen`,
        bestaende: '2. Bestände zum 31.12.',
        spalten: { konto: 'Konto', kasse: 'laut Kasse', nachweis: 'laut Nachweis' },
        /** @param {string} betrag */
        nachweis: betrag => `${betrag} (beim Abschluss des Jahres bestätigt)`,
        feststellungen: '3. Feststellungen',
        keineFeststellungen: 'Keine.',
        /** @param {string} nr @param {string} frage @param {string} antwort */
        frage: (nr, frage, antwort) => `${nr}: ${frage}${antwort ? ` – ${antwort}` : ''}`,
        ergebnis: '4. Ergebnis',
        ergebnisse: {
          ordnungsgemaess: 'Die Kasse wurde ordnungsgemäß geführt; es gab keine Beanstandungen.',
          mit_feststellungen: 'Die Kasse wurde ordnungsgemäß geführt; die Feststellungen sind oben genannt.',
          nicht_ordnungsgemaess: 'Die Kasse wurde nicht ordnungsgemäß geführt; siehe Feststellungen.',
        },
        entlastung: 'Ich empfehle der Mitgliederversammlung die Entlastung des Vorstands.',
        keineEntlastung: 'Eine Entlastung des Vorstands empfehle ich nicht.',
        ort: 'Ort, Datum',
        /** @param {string} wer */
        pruefer: wer => `${wer}, Kassenprüfer`,
      },
      fehler: {
        recht: 'Dafür fehlt die Berechtigung.',
        pruefung: 'Die Datenbank hat abgelehnt – bitte Stand und Eingaben prüfen.',
        doppelt: 'Das ist schon erledigt.',
        fehler: 'Das hat nicht geklappt. Bitte später erneut versuchen.',
      },
    },
    // Jahresrechnung und Abschluss (K6b, Mockup K6, ADR 0022)
    jahr: {
      laedt: 'Jahresrechnung wird geladen …',
      jahrWahl: 'Geschäftsjahr',
      /** @param {number} j */
      jahrOption: j => `${j} (01.01.–31.12., § 1 Abs. 4)`,
      offen: 'offen – Buchungen noch möglich',
      laufend: 'läuft noch',
      /** @param {string} am */
      abgeschlossenAm: am => `abgeschlossen am ${am}`,
      csv: 'CSV',
      drucken: 'Drucken / PDF',
      abschliessen: 'Jahr abschließen …',
      kacheln: {
        einnahmen: 'Einnahmen', ausgaben: 'Ausgaben',
        /** @param {number} j */
        ergebnis: j => `Ergebnis ${j}`,
        /** @param {string} b */
        davonWirtschaftlich: b => `davon wirtsch. Geschäftsbetrieb ${b}`,
        alleBelegt: 'alle mit Beleg',
        /** @param {number} n */
        belegeFehlen: n => n === 1 ? '1 ohne Beleg' : `${n} ohne Beleg`,
        /** @param {string} e @param {string} g */
        endbestand: (e, g) => `Endbestand ${e} · gebunden ${g}`,
        endbestandKurz: 'Endbestand',
      },
      bestaende: {
        titel: '1 · Bestände',
        spalten: { konto: 'Konto', anfang: 'Anfang', einnahmen: 'Einnahmen', ausgaben: 'Ausgaben', umbuchungen: 'Umbuchungen', ende: 'Ende 31.12.' },
        /** @param {string} d */
        anfangAm: d => `Anfang ${d}`,
        gesamt: 'Gesamt',
        keine: 'Kein Konto war in diesem Jahr eingerichtet.',
      },
      bereiche: {
        titel: '2 · Einnahmen und Ausgaben nach Bereichen',
        spalten: { bereich: 'Bereich · Kategorie', einnahmen: 'Einnahmen', ausgaben: 'Ausgaben', ergebnis: 'Ergebnis' },
        gesamt: 'Gesamt',
        /** @param {string} b */
        hinweis: b => `Einnahmen im wirtschaftlichen Geschäftsbetrieb ${b} – die Besteuerungsgrenze liegt bei 50.000 € (§ 64 Abs. 3 AO; Hinweis, mit dem Steuerberater prüfen). Stornos mindern die Seite der stornierten Buchung, Rücklastschriften die Beitragseinnahmen; Umbuchungen zählen in keinem Bereich. Ein Storno aus dem Folgejahr steht in dessen Rechnung.`,
      },
      gebunden: {
        /** @param {number} j */
        titel: j => `3 · Gebundene Mittel zum 31.12.${j}`,
        spalten: { bezeichnung: 'Zweckbindung', herkunft: 'Herkunft', rest: 'Rest 31.12.' },
        /** @param {string} d */
        beschluss: d => `Beschluss ${d} (Rücklage)`,
        /** @param {string} n */
        spende: n => `Spende ${n}`,
        summe: 'Gebundene Mittel',
        frei: 'Frei verfügbar (Endbestand − gebunden)',
        /** @param {string} b */
        freiKurz: b => `frei verfügbar ${b}`,
        keine: 'Zum 31.12. waren keine Mittel gebunden.',
      },
      druck: {
        /** @param {number} j */
        titel: j => `Jahresrechnung ${j} (Einnahmen-Überschuss-Rechnung)`,
        /** @param {number} j @param {string} stand */
        unterzeile: (j, stand) => `Geschäftsjahr 01.01.–31.12.${j} (§ 1 Abs. 4) · aufgestellt vom Vorstand (§ 7 Abs. 2) · ${stand} · Beträge in Euro`,
        /** @param {string} am */
        standAbgeschlossen: am => `Stand: abgeschlossen am ${am}`,
        /** @param {string} am */
        standOffen: am => `Stand: ${am}, noch nicht abgeschlossen`,
        kassenwart: 'Ort, Datum · Kassenwart',
        pruefer: 'Geprüft (Kassenprüfer, § 9 Abs. 1)',
      },
      csvHinweis: 'Die CSV enthält Namen der Gegenparteien – nur für Vorstand und Kassenprüfung, nicht weitergeben und nach der Prüfung löschen.',
      csvKopf: ['Nummer', 'Datum', 'Konto', 'Art', 'Betrag', 'Kategorie', 'Bereich', 'Gegenpartei', 'Text', 'Storno von', 'Storno-Grund', 'Belege'],
      csvArten: { einnahme: 'Einnahme', ausgabe: 'Ausgabe', umbuchung: 'Umbuchung', storno: 'Storno' },
      /** @param {number} j */
      csvDatei: j => `kasse-${j}-buchungen.csv`,
      mobilHinweis: 'Für die Mitgliederversammlung; Abschluss und CSV am Computer.',
      /** @param {number} j @param {string} am @param {string} wer */
      gesperrt: (j, am, wer) => `Geschäftsjahr ${j} abgeschlossen am ${am} von ${wer}.`,
      gesperrtText: 'Buchungen mit Datum in diesem Jahr lassen sich nicht mehr erfassen oder ändern; Fehler im laufenden Jahr stornieren.',
      gesperrtMarke: 'abgeschlossen',
      /** @param {string} ab */
      datumGesperrt: ab => `Das Geschäftsjahr ist abgeschlossen – bitte ein Datum ab ${ab}.`,
      hindernis: {
        laufend: 'Das Jahr läuft noch – abschließen ab dem 01.01. des Folgejahres.',
        vorErstem: 'Vor dem ersten Stichtag eines Kontos gibt es nichts abzuschließen.',
        /** @param {number} j */
        vorjahr: j => `Erst das Geschäftsjahr ${j} abschließen.`,
      },
      dialog: {
        /** @param {number} j */
        titel: j => `Geschäftsjahr ${j} abschließen`,
        laedt: 'Prüfliste wird geladen …',
        ladeFehler: 'Prüfliste konnte nicht geladen werden.',
        alleBelegt: 'Alle Ausgaben haben einen Beleg.',
        /** @param {number} n */
        belegeFehlen: n => `${n === 1 ? 'Eine Ausgabe hat' : `${n} Ausgaben haben`} keinen Beleg – erst Beleg oder Eigenbeleg nachreichen.`,
        keinRueckzug: 'Kein Beleg wartet auf die Freigabe zum Zurückziehen.',
        /** @param {number} n */
        rueckzug: n => `${n === 1 ? 'Ein Beleg wartet' : `${n} Belege warten`} auf die Freigabe zum Zurückziehen – erst entscheiden.`,
        keineAuslagen: 'Keine offenen Auslagen aus dem Jahr.',
        /** @param {number} n */
        auslagen: n => `${n === 1 ? 'Ein Antrag' : `${n} Anträge`} auf Auslagenersatz aus dem Jahr noch nicht erstattet (Hinweis: die Erstattung bucht im Folgejahr).`,
        keineLaeufe: 'Kein offener Beitragslauf aus dem Jahr.',
        /** @param {number} n */
        laeufe: n => `${n === 1 ? 'Ein Beitragslauf' : `${n} Beitragsläufe`} aus dem Jahr noch nicht gutgeschrieben.`,
        /** @param {string} konto */
        bestand: konto => konto === 'bar' ? 'Barkasse gezählt am 31.12.' : 'Girokonto laut Kontoauszug 31.12.',
        /** @param {string} bez */
        bestandAnders: bez => `${bez} am 31.12.`,
        /** @param {string} betrag */
        passt: betrag => `stimmt mit der Kasse überein (${betrag}) ✓`,
        /** @param {string} betrag */
        abweichung: betrag => `weicht von der Kasse ab (${betrag}) – erst die Abweichung buchen`,
        fehlt: 'Bitte den Betrag in Euro eingeben.',
        warnung: 'Danach sind Buchungen mit Datum im Jahr gesperrt – auch Belege anhängen und Zuordnungen zu Zweckbindungen. Fehler werden im Folgejahr storniert. Die Endbestände werden Anfangsbestände des Folgejahres.',
        knopf: 'Abschließen',
        /** @param {number} j */
        fertig: j => `Geschäftsjahr ${j} abgeschlossen.`,
      },
      oeffnen: {
        beantragen: 'Wiederöffnen beantragen …',
        /** @param {number} j */
        titel: j => `Geschäftsjahr ${j} wieder öffnen`,
        grund: 'Grund',
        grundHilfe: 'Was muss korrigiert werden? Ohne Namen; Vorsitz oder Stellvertretung geben frei (F39).',
        knopf: 'Beantragen',
        /** @param {string} am @param {string} wer */
        beantragt: (am, wer) => `Wiederöffnen beantragt am ${am} von ${wer}`,
        zuruecknehmen: 'Antrag zurücknehmen',
        freigeben: 'Freigeben – Jahr wieder öffnen',
        ablehnen: 'Ablehnen',
        selbst: 'Freigeben müssen Vorsitz oder Stellvertretung.',
        nurLetztes: 'Wieder öffnen lässt sich nur das letzte abgeschlossene Jahr.',
        regel: 'Wiederöffnen: nur mit Grund, beantragt vom Kassenwart und freigegeben von Vorsitz oder Stellvertretung; nur solange die Kassenprüfung des Jahres noch nicht abgeschlossen ist (F39).',
        /** @param {number} j */
        beantragtMeldung: j => `Wiederöffnen von ${j} beantragt.`,
        zurueckMeldung: 'Antrag entfernt.',
        /** @param {number} j */
        freigegebenMeldung: j => `Geschäftsjahr ${j} ist wieder offen.`,
      },
      fehler: {
        recht: 'Dafür fehlt die Berechtigung.',
        pruefung: 'Die Datenbank hat abgelehnt – bitte Prüfliste und Endbestände prüfen.',
        doppelt: 'Das ist schon erledigt.',
        fehler: 'Das hat nicht geklappt. Bitte später erneut versuchen.',
      },
      ladeFehler: 'Jahresrechnung konnte nicht geladen werden.',
    },
    zweck: {
      anlegen: 'Zweckbindung anlegen',
      laedt: 'Zweckbindungen werden geladen …',
      kacheln: {
        konten: 'Kontostände',
        gebunden: 'Gebunden',
        /** @param {number} n */
        gebundenText: n => `${n} ${n === 1 ? 'Zweckbindung' : 'Zweckbindungen'}`,
        frei: 'Frei verfügbar',
        freiText: 'für neue Beschlüsse und laufende Ausgaben',
        ungedeckt: 'Bindungen nicht gedeckt – Kontostände reichen nicht',
      },
      filter: { offen: 'Offen', aufgeloest: 'Aufgelöst', alle: 'Alle' },
      filterTitel: 'Stand',
      spalten: { zweck: 'Zweck', herkunft: 'Herkunft', gebunden: 'Gebunden', verwendet: 'Verwendet', rest: 'Rest', frist: 'Verwenden bis' },
      keine: 'Keine Zweckbindungen für diese Auswahl.',
      /** @param {string} d */
      seit: d => `seit ${d}`,
      /** @param {string} nr */
      spende: nr => `Spende ${nr}`,
      /** @param {string} d */
      beschluss: d => `Beschluss vom ${d}`,
      verfahren: { sitzung: 'Sitzung', umlauf: 'Umlauf' },
      /** @param {string} v @param {number} ja @param {number} nein */
      stimmen: (v, ja, nein) => `${v} · ${ja} Ja · ${nein} Nein`,
      ruecklage: 'Rücklage – Zweck und Zeitraum prüfen',
      verwendetAufloesen: 'verwendet – auflösen',
      aufgeloest: { erfuellt: 'erfüllt', entfallen: 'entfallen', fehler: 'Fehler' },
      /** @param {number} n */
      summe: n => `${n} ${n === 1 ? 'offene Zweckbindung' : 'offene Zweckbindungen'}`,
      hinweis: 'Gebundene Mittel sind Teil der Kontostände, kein eigenes Konto. Zweckbezogene Spenden werden nur für den Zweck des Spenders verwendet (§ 2 Abs. 4: ausgenommen von der Hoheit des Trägers); Beschlüsse des Vorstands (§ 7 Abs. 5) binden Mittel bis zur Anschaffung. Anlegen, zuordnen und auflösen: nur der Kassenwart.',
      fristHinweis: '„Verwenden bis“ nur bei Spenden: zeitnahe Mittelverwendung bis Ende des zweiten Folgejahres (§ 55 Abs. 1 Nr. 5 AO) – nur Hinweis; Beschlüsse sind Rücklagen (§ 62 AO).',
      fristEinstellung: 'Frist der zeitnahen Mittelverwendung anzeigen (nur über der Freigrenze von 45.000 € Einnahmen im Jahr)',
      mobilHinweis: 'Vor einem Beschluss sehen, was frei verfügbar ist; anlegen und zuordnen am Computer durch den Kassenwart.',
      anlegenDialog: {
        titel: 'Zweckbindung anlegen',
        arten: { spende: 'aus zweckbezogener Spende', beschluss: 'aus Beschluss des Vorstands' },
        art: 'Herkunft',
        spende: 'Spende (Einnahme)',
        spendeHilfe: 'nicht stornierte Einnahmen im ideellen Bereich ohne offene Zweckbindung',
        spendeWaehlen: 'Bitte wählen …',
        /** @param {string} nr @param {string} d @param {string} wer @param {string} betrag @param {string} text */
        spendeOption: (nr, d, wer, betrag, text) => `${nr} · ${d} · ${wer} · ${betrag} · ${text}`,
        bezeichnung: 'Bezeichnung',
        bezeichnungHilfe: 'höchstens 80 Zeichen; keine Angaben über Kinder, keine Namen von Spendern',
        betrag: 'Gebundener Betrag',
        /** @param {string} max */
        betragHilfe: max => `höchstens ${max}`,
        betragHilfeBeschluss: 'laut Beschluss, in Euro',
        seit: 'Tag des Beschlusses',
        verfahren: 'Verfahren',
        verfahren2: { sitzung: 'Sitzung (einfache Mehrheit, § 7 Abs. 5)', umlauf: 'Umlauf (alle Vorstandsmitglieder zugestimmt, § 7 Abs. 7)' },
        ja: 'Ja-Stimmen',
        nein: 'Nein-Stimmen',
        stichentscheid: 'Stimmengleichheit: Stichentscheid des Vorsitzes (bzw. der Stellvertretung) mit Ja',
        /** @param {number} n */
        umlaufHilfe: n => `${n} Vorstandsmitglieder am Tag des Beschlusses – alle müssen zugestimmt haben`,
        knopf: 'Anlegen',
        angelegt: 'Zweckbindung angelegt.',
        fehler: {
          bezeichnung: { fehlt: 'Bitte eine Bezeichnung angeben.', lang: 'Höchstens 80 Zeichen.', format: 'Bitte ohne Zeilenumbrüche.' },
          betrag: { fehlt: 'Bitte den Betrag angeben.', format: 'Betrag in Euro über 0.', spende: 'Höchstens der noch nicht verwendete Betrag der Spende.' },
          buchung: { fehlt: 'Bitte die Spende wählen.' },
          seit: { fehlt: 'Bitte den Tag des Beschlusses angeben.', format: 'Das Datum ist nicht gültig.', zukunft: 'Das Datum liegt in der Zukunft.' },
          stimmen: { format: 'Bitte die Stimmen als Zahlen angeben.', mehrheit: 'Kein Beschluss: einfache Mehrheit der abgegebenen Stimmen nötig.', umlauf: 'Im Umlauf müssen alle Vorstandsmitglieder zugestimmt haben.' },
        },
      },
      detail: {
        zweckbindung: 'Zweckbindung',
        herkunft: 'Herkunft',
        /** @param {string} nr @param {string} wer */
        spendeVon: (nr, wer) => `Spende ${nr} · ${wer}`,
        /** @param {string} d */
        beschlussVom: d => `Beschluss des Vorstands vom ${d}`,
        gebunden: 'Gebunden',
        verwendet: 'Verwendet',
        rest: 'Rest',
        verwendenBis: 'Verwenden bis',
        fristText: 'zeitnahe Mittelverwendung, § 55 Abs. 1 Nr. 5 AO – Hinweis',
        ruecklage: 'Rücklage',
        ruecklageText: 'Projektrücklage (§ 62 AO) – Zweck und Zeitraum prüfen',
        angelegt: 'Angelegt',
        /** @param {string} am @param {string} von */
        amVon: (am, von) => von ? `${am} von ${von}` : am,
        aufloesung: 'Aufgelöst',
        /** @param {string} grund @param {string} am */
        aufgeloestText: (grund, am) => `${grund} am ${am}`,
        /** @param {string} am @param {string} form @param {string} folge */
        zustimmung: (am, form, folge) => `Zustimmung des Spenders am ${am} (${form}) · ${folge}`,
        verwendungen: 'Verwendungen',
        keineVerwendung: 'Noch keine Ausgabe zugeordnet.',
        spalten: { buchung: 'Buchung', text: 'Text', betrag: 'Betrag' },
        /** @param {string} grund */
        geloest: grund => `gelöst: ${grund}`,
        storniert: 'Ausgabe storniert – zählt nicht',
        verwendungHinweis: 'Eine Ausgabe kann ganz oder teilweise aus der Bindung bezahlt werden. Wird sie storniert, zählt sie nicht mehr – der Betrag ist wieder gebunden. „Lösen …“ mit Grund; die Zuordnung bleibt als gelöst sichtbar.',
        zuordnen: 'Ausgabe zuordnen',
        loesen: 'Lösen …',
        aufloesen: 'Auflösen …',
        unbekannt: 'Diese Zweckbindung gibt es nicht.',
        zugeordnet: 'Zugeordnet.',
        geloestOk: 'Zuordnung gelöst.',
        aufgeloestOk: 'Zweckbindung aufgelöst.',
      },
      zuordnenDialog: {
        titel: 'Ausgabe zuordnen',
        zweckbindung: 'Zweckbindung',
        /** @param {string} name @param {string} rest */
        restText: (name, rest) => `${name} · Rest ${rest}`,
        ausgabe: 'Ausgabe',
        ausgabeHilfe: 'Ausgaben ab Beginn der Bindung im ideellen Bereich oder Zweckbetrieb (§ 3 Abs. 2), nicht storniert, noch nicht vollständig zugeordnet',
        waehlen: 'Bitte wählen …',
        /** @param {string} nr @param {string} d @param {string} wer @param {string} offen @param {string} text */
        option: (nr, d, wer, offen, text) => `${nr} · ${d} · ${wer} · offen ${offen} · ${text}`,
        betrag: 'Betrag aus der Bindung',
        betragHilfe: 'höchstens der Rest der Bindung und der noch offene Teil der Ausgabe',
        /** @param {string} rest */
        danach: rest => `Danach: Rest ${rest}; frei verfügbar unverändert (die Ausgabe hat die Kontostände schon gemindert).`,
        keine: 'Keine passende Ausgabe.',
        knopf: 'Zuordnen',
        fehler: { art: 'Nur offene Bindungen und Ausgaben.', storniert: 'Die Ausgabe ist storniert.', bereich: 'Nur Ausgaben im ideellen Bereich oder Zweckbetrieb.', datum: 'Die Ausgabe liegt vor dem Beginn der Bindung.', betrag: 'Betrag in Euro über 0.', rest: 'Höchstens der Rest der Bindung.', ausgabe: 'Höchstens der noch offene Teil der Ausgabe.' },
      },
      loesenDialog: { titel: 'Zuordnung lösen', grund: 'Grund', grundHilfe: 'höchstens 200 Zeichen', knopf: 'Lösen' },
      aufloesenDialog: {
        titel: 'Zweckbindung auflösen',
        zweckbindung: 'Zweckbindung',
        grund: 'Grund',
        gruende: { erfuellt: 'Zweck erfüllt', entfallen: 'Zweck entfallen', fehler: 'Fehler' },
        text: 'Erläuterung',
        textHilfe: 'höchstens 200 Zeichen; ohne Namen oder Kontaktdaten; Pflicht bei „entfallen“ und bei Rest',
        zustimmungAm: 'Zustimmung des Spenders am',
        form: 'Form',
        formen: { email: 'E-Mail', schriftlich: 'schriftlich', muendlich: 'mündlich' },
        folge: 'Folge',
        folgen: { umgewidmet: 'umwidmen (neue Bindung)', zurueckgezahlt: 'zurückzahlen', frei: 'frei verwenden' },
        warnung: 'Bei einer zweckbezogenen Spende darf der Rest nur mit Zustimmung des Spenders anders verwendet werden (Zweckbestimmung des Spenders); sonst zurückzahlen oder neu binden.',
        /** @param {string} gebunden @param {string} frei */
        danach: (gebunden, frei) => `Danach: gebunden ${gebunden}, frei verfügbar ${frei}. Die Bindung bleibt mit Grund sichtbar.`,
        knopf: 'Auflösen',
      },
      buchen: {
        feld: 'Aus Zweckbindung',
        keine: '– keine –',
        /** @param {string} name @param {string} rest */
        option: (name, rest) => `${name} (Rest ${rest})`,
        hilfe: 'optional; der ganze Betrag bzw. höchstens der Rest wird zugeordnet, Teilbeträge in der Zweckbindung',
        teilweise: 'Gebucht, aber nicht der Zweckbindung zugeordnet – bitte in der Zweckbindung nachholen.',
      },
      fehler: {
        recht: 'Zweckbindungen pflegt nur der Kassenwart.',
        pruefung: 'Nicht gespeichert: Die Datenbank hat die Angaben abgelehnt (z. B. Betrag über dem Rest, Spende schon gebunden, Beschluss ohne Mehrheit). Bitte prüfen.',
        doppelt: 'Diese Spende ist schon gebunden.',
        fehler: 'Speichern fehlgeschlagen. Bitte später erneut versuchen.',
      },
    },
    auslagen: {
      einreichen: 'Auslage einreichen',
      meine: 'Meine Auslagen',
      kacheln: {
        freigabe: 'Zur Freigabe',
        /** @param {string} summe @param {number} eigene */
        freigabeText: (summe, eigene) => eigene > 0 ? `${summe} · davon ${eigene === 1 ? 'einer' : eigene} von mir` : summe,
        erstatten: 'Zu erstatten',
        /** @param {string} summe */
        erstattenText: summe => `${summe} · freigegeben`,
        /** @param {number} jahr */
        erstattet: jahr => `Erstattet ${jahr}`,
        /** @param {number} n */
        erstattetText: n => `${n} ${n === 1 ? 'Auslage' : 'Auslagen'}`,
      },
      filter: { offen: 'Offen', erstattet: 'Erstattet', abgelehnt: 'Abgelehnt', alle: 'Alle' },
      filterTitel: 'Stand',
      spalten: { eingereicht: 'Eingereicht', fuer: 'Für', wofuer: 'Wofür', erstattung: 'Erstattung', betrag: 'Betrag', stand: 'Stand', aktion: 'Aktion' },
      keine: 'Keine Anträge für diese Auswahl.',
      eigener: 'eigener Antrag',
      selbst: 'selbst eingereicht',
      helfer: 'Helfer',
      /** @param {string} name */
      erfasstVon: name => `erfasst von ${name}`,
      erstattungen: { ueberweisung: 'Überweisung', bar: 'bar' },
      staende: { offen: 'wartet auf Freigabe', freigegeben: 'freigegeben', erstattet: 'erstattet', abgelehnt: 'abgelehnt', zurueckgezogen: 'zurückgezogen' },
      hindernis: { eigener: 'Freigabe durch ein anderes Vorstandsmitglied', erfasst: 'Freigabe nicht durch die erfassende Person' },
      erstatten: 'Erstatten …',
      hinweis: '§ 7 Abs. 8: Vorstandsmitglieder haben nach Vorlage der Belege Anspruch auf Ersatz ihrer Auslagen – keine Vergütung, keine Pauschalen. Freigeben darf jedes andere Vorstandsmitglied (nicht wer beantragt oder erfasst hat), erstatten nur der Kassenwart (Buchung mit dem Beleg aus dem Antrag).',
      mobilHinweis: 'Z. B. direkt an der Kasse die Quittung fotografieren und einreichen; Zurückziehen geht, bis freigegeben ist.',
      laedt: 'Auslagen werden geladen …',
      dialog: {
        titel: 'Auslage einreichen',
        fuer: 'Für',
        fuerWahl: { ich: 'für mich', mitglied: 'für ein Mitglied (Helfer)', name: 'für eine andere Person (Helfer, Papierantrag)' },
        mitglied: 'Mitglied',
        mitgliedWaehlen: 'Bitte wählen …',
        name: 'Name',
        nameHilfe: 'nur der Name, sonst nichts; der Helfer bekommt mit dem Papierantrag die Datenschutzhinweise',
        ausgabeAm: 'Datum der Ausgabe',
        betrag: 'Betrag',
        betragHilfe: 'laut Beleg, in Euro',
        bezahltBei: 'Bezahlt bei',
        bezahltBeiHilfe: 'Firma oder Geschäft',
        kategorie: 'Kategorie',
        kategorieHilfe: 'Vorschlag; der Kassenwart prüft sie beim Erstatten',
        keineKategorie: 'weiß nicht',
        zweck: 'Wofür',
        zweckHilfe: 'höchstens 140 Zeichen; keine Angaben über Kinder',
        erstattung: 'Erstattung',
        erstattungen: { ueberweisung: 'Überweisung', bar: 'bar aus der Barkasse' },
        iban: 'IBAN',
        ibanHilfe: 'sieht nur der Kassenwart; nach der Erstattung gelöscht',
        kontoinhaber: 'Kontoinhaber',
        knopf: 'Einreichen',
        nurEinBeleg: 'Bitte genau einen Beleg anhängen (mehrere Seiten als ein PDF).',
        eingereicht: 'Eingereicht – ein anderes Vorstandsmitglied gibt frei.',
        fehler: {
          fuer: { fehlt: 'Bitte angeben, für wen.', lang: 'Höchstens 70 Zeichen.', format: 'Bitte ohne Zeilenumbrüche.' },
          ausgabeAm: { fehlt: 'Bitte das Datum angeben.', format: 'Das Datum ist nicht gültig.', zukunft: 'Das Datum liegt in der Zukunft.' },
          betrag: { fehlt: 'Bitte den Betrag angeben.', format: 'Betrag in Euro über 0, z. B. 12 oder 12,50.' },
          bezahltBei: { fehlt: 'Bitte angeben, wo bezahlt wurde.', lang: 'Höchstens 70 Zeichen.', format: 'Bitte ohne Zeilenumbrüche.' },
          zweck: { fehlt: 'Bitte angeben, wofür.', lang: 'Höchstens 140 Zeichen.', format: 'Bitte ohne Zeilenumbrüche.' },
          kategorie: { richtung: 'Bitte eine Kategorie für Ausgaben wählen.' },
          iban: { fehlt: 'Bitte die IBAN angeben.', pruefziffer: 'Die IBAN ist nicht gültig (Prüfziffer).', land: 'Nur IBANs aus dem SEPA-Raum.' },
          kontoinhaber: { fehlt: 'Bitte den Kontoinhaber angeben.', lang: 'Höchstens 70 Zeichen.', format: 'Bitte ohne Zeilenumbrüche.' },
        },
      },
      detail: {
        /** @param {string} zweck */
        titel: zweck => `Auslage: ${zweck}`,
        antrag: 'Antrag',
        fuer: 'Für',
        /** @param {string} am @param {string} von */
        eingereicht: (am, von) => `eingereicht ${am} von ${von}`,
        ausgabe: 'Ausgabe',
        /** @param {string} am @param {string} bei */
        ausgabeText: (am, bei) => `${am} bei ${bei}`,
        betrag: 'Betrag',
        wofuer: 'Wofür',
        kategorie: 'Kategorie',
        vorschlag: 'Vorschlag',
        erstattung: 'Erstattung',
        /** @param {string} name @param {string} iban */
        ueberweisungAn: (name, iban) => `Überweisung an ${name} · ${iban}`,
        bar: 'bar aus der Barkasse',
        beleg: 'Beleg',
        ablauf: 'Ablauf',
        schritte: {
          eingereicht: 'Eingereicht',
          freigabe: 'Freigabe',
          freigabeOffen: 'durch ein anderes Vorstandsmitglied – nicht für sich selbst, nicht wer den Antrag erfasst hat',
          /** @param {string} am @param {string} von */
          freigegeben: (am, von) => `${am} von ${von}`,
          /** @param {string} am @param {string} von @param {string} grund */
          abgelehnt: (am, von, grund) => `abgelehnt ${am} von ${von}: „${grund}“`,
          /** @param {string} am */
          zurueckgezogen: am => `zurückgezogen ${am}`,
          erstattung: 'Erstattung',
          erstattungOffen: 'der Kassenwart bucht die Ausgabe mit diesem Beleg (Giro oder Bar); die IBAN wird danach gelöscht',
          /** @param {string} am */
          erstattet: am => `erstattet ${am}`,
          buchung: 'Buchung ansehen',
        },
        pruefHinweis: 'Freigeben heißt: Auslage für den Verein, Betrag stimmt mit dem Beleg, satzungsgemäßer Zweck (§ 3). Ablehnen nur mit Grund; der Antrag bleibt sichtbar.',
        freigeben: 'Freigeben',
        ablehnen: 'Ablehnen …',
        zurueckziehen: 'Zurückziehen',
        unbekannt: 'Diesen Antrag gibt es nicht.',
        freigegebenOk: 'Freigegeben.',
        abgelehntOk: 'Abgelehnt.',
        zurueckgezogenOk: 'Zurückgezogen.',
        dateiRest: 'Erledigt, aber die Datei des Belegs ließ sich nicht löschen – bitte dem Administrator melden.',
        erstattetOk: 'Erstattet und gebucht.',
      },
      ablehnen: {
        titel: 'Antrag ablehnen',
        grund: 'Grund',
        grundHilfe: 'höchstens 200 Zeichen; keine Angaben über Kinder',
        knopf: 'Ablehnen',
      },
      erstattenDialog: {
        titel: 'Auslage erstatten',
        auslage: 'Auslage',
        /** @param {string} betrag @param {string} name @param {string} zweck @param {string} am */
        auslageText: (betrag, name, zweck, am) => `${betrag} · ${name} · ${zweck} · freigegeben ${am}`,
        ueberweisungAn: 'Überweisung an',
        konto: 'Konto',
        datum: 'Datum',
        datumHilfe: 'Tag der Überweisung bzw. Auszahlung',
        kategorie: 'Kategorie',
        /** @param {string} betrag @param {string} konto @param {string} gegenpartei */
        danach: (betrag, konto, gegenpartei) => `Danach: Ausgabe über − ${betrag} (${konto}), Gegenpartei „${gegenpartei}“, mit dem Beleg aus dem Antrag. Die IBAN wird gelöscht. Bitte die Überweisung im Online-Banking ausführen.`,
        knopf: 'Erstattet – buchen',
        kategorieFehlt: 'Bitte eine Kategorie wählen.',
        kontoFehlt: 'Kontoverbindung nicht geladen – bitte erneut öffnen; ohne IBAN nicht überweisen.',
      },
      fehler: {
        recht: 'Dafür fehlt das Recht (Freigabe nicht für sich selbst und nicht durch die erfassende Person; erstatten nur der Kassenwart).',
        pruefung: 'Nicht gespeichert: Die Datenbank hat die Angaben abgelehnt (z. B. Antrag nicht mehr offen, Datum, Barkasse würde negativ). Bitte prüfen.',
        doppelt: 'Diesen Beleg gibt es schon.',
        fehler: 'Speichern fehlgeschlagen. Bitte später erneut versuchen.',
        datei: 'Erledigt, aber die Datei des Belegs ließ sich nicht löschen – bitte dem Administrator melden.',
      },
    },
    eigenbeleg: {
      titel: 'Eigenbeleg',
      zurueck: 'Zurück',
      drucken: 'Drucken',
      hinweis: 'Ausfüllen, unterschreiben, fotografieren und an die Buchung hängen („ist ein Eigenbeleg“); das Papier mit den anderen Belegen aufbewahren.',
      einleitung: 'Ersatz für einen fehlenden Beleg (Quittung verloren, Automat, Kleinbetrag ohne Quittung). Keine Angaben über Kinder.',
      felder: {
        nummer: 'Buchungsnummer', datum: 'Datum der Zahlung', betrag: 'Betrag', konto: 'Bezahlt über', empfaenger: 'Empfänger (Firma oder Person)',
        zweck: 'Zweck, Gegenstand', grund: 'Warum fehlt der Originalbeleg?',
      },
      ortDatum: 'Ort, Datum',
      unterschrift: 'Unterschrift Kassenwart',
      zeuge: 'Bestätigt (zweite Person, wenn möglich)',
    },
    storno: {
      /** @param {string} nr */
      titel: nr => `Buchung ${nr} stornieren`,
      buchung: 'Buchung',
      grund: 'Grund',
      grundHilfe: 'höchstens 200 Zeichen',
      datum: 'Datum des Stornos',
      datumHilfe: 'heute oder ein Tag zwischen Buchung und heute – z. B. noch im alten Geschäftsjahr',
      /** @param {string} betrag @param {string} datum */
      danach: (betrag, datum) => `Danach: Gegenbuchung über ${betrag} am ${datum} („Storno zu …“); beide Buchungen bleiben sichtbar.`,
      umbuchung: 'Eine Umbuchung wird als Ganzes storniert (beide Hälften).',
      knopf: 'Stornieren',
      erledigt: 'Storniert.',
    },
    kontenTitel: 'Konten',
    kontenSpalten: { konto: 'Konto', anfangsbestand: 'Anfangsbestand', stand: 'Stand heute' },
    /** @param {string} betrag @param {string} d */
    anfangAm: (betrag, d) => `${betrag} zu Beginn des ${d}`,
    kontenHinweis: 'Genau zwei Konten: Girokonto und Barkasse. Anfangsbestand = Stand zu Beginn des Stichtags (Endstand des Vortags laut Kontoauszug bzw. Kassenzählung); ändern nur, solange das Konto keine Buchungen hat. Empfohlen: 01.01. bzw. Tag der Kontoeröffnung.',
    bearbeiten: 'Bearbeiten',
    nichtEingerichtet: 'Noch nicht eingerichtet:',
    /** @param {string} konten */
    einrichtenHinweis: konten => `${konten} – Zahlungen zum Beitrag buchen erst nach der Einrichtung in die Kasse (Anfangsbestand und Stichtag unter „Konten & Kategorien“); dann bucht die App alles ab dem Stichtag nach.`,
    einrichten: 'Einrichten',
    eingerichtet: 'eingerichtet',
    einrichtenDialog: {
      titel: 'Konto einrichten',
      hinweis: 'Einmalig: Anfangsbestand zu Beginn des Stichtags (Endstand des Vortags laut Kontoauszug bzw. Kassenzählung). Danach bucht die App erfasste Zahlungen, Beitragsläufe und Rücklastschriften ab dem Stichtag nach; Anfangsbestand und Stichtag sind dann fest.',
      speichern: 'Einrichten',
    },
    kontoDialog: {
      titel: 'Konto bearbeiten',
      bezeichnung: 'Bezeichnung',
      anfangsbestand: 'Anfangsbestand',
      anfangsbestandHilfe: 'Stand zu Beginn des Stichtags; nur ohne Buchungen änderbar',
      stichtag: 'Stichtag',
      speichern: 'Speichern',
      fehler: { bezeichnung: 'Bitte 1–40 Zeichen.', anfangsbestand: 'Betrag in Euro, z. B. 1020 oder 41,10 (Barkasse nicht negativ).', stichtag: 'Bitte ein Datum, nicht in der Zukunft.' },
    },
    kategorienTitel: 'Kategorien',
    kategorienHinweis: 'Vorbelegt nach Konzept 2.3; der Kassenwart kann Kategorien ergänzen, umbenennen und ausblenden. Bereich und Richtung einer benutzten Kategorie bleiben fest (Jahresrechnung, K6); löschen nur ohne Buchungen.',
    kategorieAnlegen: 'Kategorie anlegen',
    ausgeblendet: 'ausgeblendet',
    vonApp: 'von der App benutzt',
    ausblenden: 'Ausblenden',
    einblenden: 'Einblenden',
    umbenennen: 'Umbenennen',
    loeschen: 'Löschen',
    kategorieDialog: {
      titelNeu: 'Kategorie anlegen',
      titelAendern: 'Kategorie umbenennen',
      name: 'Name',
      bereich: 'Bereich',
      richtung: 'Richtung',
      speichern: 'Speichern',
      fehlerName: 'Bitte 1–60 Zeichen.',
    },
    fehler: {
      recht: 'Buchen und Pflegen darf nur der Kassenwart.',
      pruefung: 'Nicht gespeichert: Die Datenbank hat die Angaben abgelehnt (z. B. Datum vor dem Stichtag, Barkasse würde negativ, Konto oder Kategorie schon benutzt). Bitte prüfen.',
      doppelt: 'Diesen Namen gibt es schon.',
      fehler: 'Speichern fehlgeschlagen. Bitte später erneut versuchen.',
    },
  },
  // Spender und Spenden (S1b, Mockup S1, ADR 0024)
  spenden: {
    titel: 'Spenden',
    laedt: 'Spenden werden geladen …',
    ladeFehler: 'Spenden konnten nicht geladen werden. Bitte später erneut versuchen.',
    reiter: { spenden: 'Spenden', spender: 'Spender', bestaetigungen: 'Bestätigungen' },
    jahr: 'Jahr',
    sachErfassen: 'Sachspende erfassen',
    spenderAnlegen: 'Spender anlegen',
    kacheln: {
      geld: 'Geldspenden', sach: 'Sachspenden', spender: 'Spender',
      /** @param {number} n @param {string} anonym */
      geldText: (n, anonym) => `${n === 1 ? '1 Spende' : `${n} Spenden`} · davon anonym ${anonym}`,
      /** @param {number} n */
      sachText: n => `${n === 1 ? '1 Sachspende' : `${n} Sachspenden`} (Wert)`,
      /** @param {number} n */
      spenderText: n => `davon ${n} Mitglieder`,
    },
    eingaenge: {
      /** @param {number} n */
      titel: n => `${n === 1 ? '1 Spendeneingang' : `${n} Spendeneingänge`} ohne Spender`,
      /** @param {string} gegenpartei @param {string} kategorie */
      unter: (gegenpartei, kategorie) => `Gegenpartei „${gegenpartei}“ · Kategorie ${kategorie}`,
      /** @param {string} betrag */
      offen: betrag => `noch offen ${betrag}`,
      zuordnen: 'Spender zuordnen …',
      anonym: 'anonym',
      hinweis: 'Einnahmen im ideellen Bereich (nicht Mitgliedsbeiträge), die noch keinem Spender zugeordnet sind. Anonyme Spenden (Spendendose) bekommen keine Bestätigung.',
    },
    spalten: { datum: 'Datum', spender: 'Spender', art: 'Art', betrag: 'Betrag / Wert', herkunft: 'Herkunft', aktion: 'Aktion' },
    arten: { geld: 'Geld', sach: 'Sach' },
    anonym: 'anonym',
    mitglied: 'Mitglied',
    extern: 'extern',
    /** @param {string} nr */
    buchung: nr => `Buchung ${nr}`,
    storniert: 'storniert',
    keine: 'Keine Spenden in diesem Jahr.',
    hinweis: 'Zuwendungsbestätigungen unter „Bestätigungen“. Geldspenden kommen aus der Kasse (Kassenwart bucht die Einnahme); Sachspenden laufen nicht über die Kasse.',
    nurLesen: 'Spenden und Spender erfasst der Kassenwart (F45).',
    mobilHinweis: 'Erfassen am Computer (Kassenwart).',
    stornieren: 'Stornieren …',
    wertermittlungen: { rechnung: 'Rechnung (neu gekauft)', marktpreis: 'Marktpreis (vergleichbare Angebote)', gutachten: 'Gutachten' },
    wertermittlungKurz: { rechnung: 'Rechnung', marktpreis: 'Marktpreis', gutachten: 'Gutachten' },
    herkuenfte: { privat: 'Privatvermögen', betrieb: 'Betriebsvermögen (Entnahmewert)' },
    zuordnen: {
      /** @param {string} nr */
      titel: nr => `Spende aus Einnahme ${nr}`,
      einnahme: 'Einnahme',
      /** @param {string} betrag @param {string} datum @param {string} gegenpartei @param {string} kategorie */
      zeile: (betrag, datum, gegenpartei, kategorie) => `${betrag} · ${datum} · Gegenpartei „${gegenpartei}“ · ${kategorie}`,
      spender: 'Spender',
      suche: 'Spender suchen',
      sucheHilfe: 'Mitglieder und bekannte Spender; ein neuer Spender braucht Name und – für die Bestätigung – Anschrift.',
      keinTreffer: 'Kein Treffer.',
      neu: '+ neuen Spender anlegen …',
      betrag: 'Betrag',
      /** @param {string} offen */
      betragHilfe: offen => `höchstens ${offen}; kleiner, wenn mehrere Spender zusammen überwiesen haben`,
      verzicht: 'Spender wünscht keine Bestätigung',
      zweck: 'Zweckgebunden (z. B. „für das Sommerfest“)? Danach unter Kasse → Zweckbindungen anlegen.',
      knopf: 'Spende speichern',
      fertig: 'Spende gespeichert.',
      anonymFertig: 'Als anonyme Spende gespeichert.',
      fehler: { spender: 'Bitte einen Spender wählen.', betrag: 'Betrag in Euro über 0, höchstens der offene Betrag.' },
    },
    sach: {
      titel: 'Sachspende erfassen',
      spender: 'Spender', datum: 'Übergeben am', gegenstand: 'Gegenstand', gegenstandHilfe: 'Bezeichnung, Alter, Zustand – keine Angaben über Kinder',
      wert: 'Wert', wertHilfe: 'gemeiner Wert (Marktwert) am Tag der Übergabe', wertermittlung: 'Wertermittlung', waehlen: 'bitte wählen',
      herkunft: 'Herkunft', nachweis: 'Nachweis', nachweisHilfe: 'Wie der Wert ermittelt wurde; optional eine Datei (Foto, Rechnung) anhängen.',
      knopf: 'Sachspende speichern', fertig: 'Sachspende gespeichert.',
      fehler: {
        spender: { fehlt: 'Bitte einen Spender wählen.' },
        datum: { fehlt: 'Bitte das Datum angeben.', format: 'Datum ungültig.', zukunft: 'Nicht in der Zukunft.' },
        gegenstand: { fehlt: 'Bitte den Gegenstand beschreiben.', lang: 'Höchstens 200 Zeichen.', format: 'Bitte ohne Zeilenumbrüche.' },
        wert: { fehlt: 'Bitte den Wert angeben.', format: 'Betrag in Euro über 0.' },
        wertermittlung: { fehlt: 'Bitte wählen.' },
        herkunft: { fehlt: 'Bitte wählen.' },
        nachweis: { fehlt: 'Bitte beschreiben, wie der Wert ermittelt wurde.', lang: 'Höchstens 300 Zeichen.', format: 'Bitte ohne Zeilenumbrüche.' },
      },
    },
    spender: {
      anlegenTitel: 'Spender anlegen', aendernTitel: 'Spender bearbeiten',
      ist: 'Spender ist', von: { mitglied: 'ein Mitglied', natuerlich: 'extern: Person', juristisch: 'extern: Organisation' },
      mitglied: 'Mitglied', mitgliedWaehlen: 'Mitglied wählen',
      vorname: 'Vorname', nachname: 'Nachname', organisation: 'Name der Organisation',
      strasse: 'Straße und Hausnummer', plz: 'PLZ', ort: 'Ort',
      anschriftHilfe: 'Anschrift nur nötig, wenn eine Zuwendungsbestätigung ausgestellt wird. Keine E-Mail, kein Telefon, keine Bankdaten.',
      hinweis: 'Hinweis', hinweisHilfe: 'z. B. „möchte keine Bestätigung“ – ohne Angaben über Kinder',
      mitgliedHinweis: 'Name und Anschrift kommen aus den Mitgliedsdaten.',
      knopf: 'Spender anlegen', speichern: 'Speichern',
      angelegt: 'Spender angelegt.', gespeichert: 'Spender gespeichert.', geloescht: 'Spender gelöscht.',
      fehler: {
        mitglied: 'Bitte ein Mitglied wählen.', fehlt: 'Bitte ausfüllen.', lang: 'Zu lang.', format: 'Bitte prüfen.',
        doppelt: 'Dieses Mitglied ist schon Spender.',
      },
    },
    liste: {
      spalten: { name: 'Spender', art: 'Art', anschrift: 'Anschrift', summe: 'Spenden' },
      /** @param {number} j @param {string} b */
      summe: (j, b) => `${j}: ${b}`,
      vollstaendig: 'vollständig', fehlt: 'fehlt',
      keine: 'Noch keine Spender.',
    },
    detail: {
      zurueck: 'Spender',
      spender: 'Spender', art: 'Art', anschrift: 'Anschrift', hinweis: 'Hinweis', angelegt: 'Angelegt',
      organisation: 'Organisation', person: 'Person',
      /** @param {string} art */
      mitgliedArt: art => `${art} · Mitglied`,
      /** @param {string} art */
      externArt: art => `${art} · extern (kein Mitglied)`,
      /** @param {string} am @param {string} wer */
      angelegtVon: (am, wer) => `${am} von ${wer}`,
      spenden: 'Spenden',
      jahrSpalten: { jahr: 'Jahr', geld: 'Geld', sach: 'Sach', bestaetigung: 'Bestätigung' },
      bearbeiten: 'Bearbeiten', loeschen: 'Löschen', zumMitglied: 'Zum Mitglied',
      unbekannt: 'Diesen Spender gibt es nicht (mehr).',
      keineSpenden: 'Noch keine Spenden.',
    },
    storno: {
      /** @param {string} wer */
      titel: wer => `Spende von ${wer} stornieren`,
      grund: 'Grund', grundHilfe: 'z. B. „falscher Spender“ – danach lässt sich die Einnahme neu zuordnen.',
      knopf: 'Stornieren', fertig: 'Spende storniert.',
    },
    amMitglied: {
      titel: 'Spenden',
      /** @param {number} j @param {string} g @param {string} s */
      jahr: (j, g, s) => `${j}: Geld ${g} · Sach ${s}`,
      zumSpender: 'Zum Spender',
    },
    anBuchung: {
      titel: 'Spende',
      /** @param {string} wer @param {string} betrag */
      von: (wer, betrag) => `${wer} · ${betrag}`,
    },
    fehler: { recht: 'Dafür fehlt die Berechtigung.', pruefung: 'Die Datenbank hat abgelehnt – bitte die Angaben prüfen.', doppelt: 'Das gibt es schon.', fehler: 'Das hat nicht geklappt. Bitte später erneut versuchen.' },
  },
  // Zuwendungsbestätigungen (S2b, Mockup S2, ADR 0025)
  zuwendung: {
    laedt: 'Bestätigungen werden geladen …',
    ladeFehler: 'Bestätigungen konnten nicht geladen werden. Bitte später erneut versuchen.',
    jahr: 'Zuwendungen aus',
    bescheidArten: { freistellung: 'Freistellungsbescheid bzw. Anlage zum KSt-Bescheid', feststellung: 'Feststellung nach § 60a AO' },
    /** @param {string} art @param {string} datum @param {string} bis */
    bescheid: (art, datum, bis) => `Bescheid: ${art} vom ${datum} · gültig für neue Bestätigungen bis ${bis}`,
    /** @param {string} bis */
    bescheidBald: bis => `Der Bescheid reicht nur noch bis ${bis} – bitte rechtzeitig den neuen Bescheid erfassen (Einstellungen → Verein).`,
    /** @param {string} bis */
    bescheidAbgelaufen: bis => `Der Bescheid reichte bis ${bis} (§ 63 Abs. 5 AO) – neue Bestätigungen erst mit dem neuen Bescheid (Einstellungen → Verein).`,
    bescheidFehlt: 'Noch keine Angaben zur Steuerbegünstigung – ohne Bescheid keine Bestätigungen (Einstellungen → Verein).',
    kacheln: {
      offen: 'Offen zu bestätigen',
      /** @param {number} n */
      offenWert: n => `${n} Spender`,
      /** @param {string} geld @param {string} sach */
      offenText: (geld, sach) => `${geld} Geld · ${sach} Sach`,
      /** @param {number} jahr */
      ausgestellt: jahr => `Ausgestellt für ${jahr}`,
      /** @param {string} nr @param {string} am */
      zuletzt: (nr, am) => `zuletzt Nr. ${nr} am ${am}`,
      ohne: 'Ohne Bestätigung',
      /** @param {string} anonym @param {number} verzicht @param {number} anschrift */
      ohneText: (anonym, verzicht, anschrift) => `anonym ${anonym} · ${verzicht} Verzicht · ${anschrift} Anschrift fehlt`,
    },
    spalten: { spender: 'Spender', summe: 'Summe', anschrift: 'Anschrift', stand: 'Stand', aktion: 'Aktion' },
    /** @param {number} jahr */
    zuwendungenJahr: jahr => `Zuwendungen ${jahr}`,
    /** @param {number} geld @param {number} sach */
    anzahl: (geld, sach) => [geld ? `${geld} ${geld === 1 ? 'Geldzuwendung' : 'Geldzuwendungen'}` : '', sach ? `${sach} ${sach === 1 ? 'Sachzuwendung' : 'Sachzuwendungen'}` : ''].filter(Boolean).join(' · '),
    vollstaendig: 'vollständig', fehlt: 'fehlt',
    stand: {
      offen: 'offen', keine: 'keine', nichtMoeglich: 'nicht möglich', storniert: 'storniert',
      arten: { einzel: 'Einzelbestätigung', sammel: 'Sammelbestätigung', sach: 'Sachzuwendung (einzeln)' },
      gemischt: 'Geld und Sach getrennt bestätigen',
      bis300: 'bis 300 €: Kontoauszug genügt',
      verzicht: 'Spender wünscht keine Bestätigung',
      anschriftFehlt: 'erst Anschrift ergänzen',
      /** @param {string} nr */
      nr: nr => `Nr. ${nr}`,
    },
    artenKurz: { einzel: 'Einzelbestätigung', sammel: 'Sammelbestätigung', sach: 'Sachzuwendung' },
    erstellen: 'Erstellen …', doppel: 'Doppel', anschrift: 'Anschrift',
    keine: 'Keine Zuwendungen in diesem Jahr.',
    /** @param {string} anonym */
    hinweis: anonym => `Anonyme Spenden (${anonym}) bekommen keine Bestätigung. Mehrere Geldzuwendungen eines Jahres fasst die App zu einer Sammelbestätigung zusammen; Sachzuwendungen werden einzeln bestätigt. Erstellen nur Kassenwart.`,
    nurLesen: 'Bestätigungen erstellt der Kassenwart; Sie sehen die Übersicht.',
    mobil: {
      offen: 'offen',
      hinweis: 'Erstellen und drucken am Computer (Kassenwart).',
    },
    dialog: {
      /** @param {string} name */
      titel: name => `Zuwendungsbestätigung für ${name}`,
      spender: 'Spender', jahr: 'Jahr',
      /** @param {number} jahr */
      jahrText: jahr => `${jahr} (Kalenderjahr der Zuwendungen)`,
      zuwendungen: 'Zuwendungen',
      /** @param {string} nr */
      geldBuchung: nr => `Geld · Buchung ${nr}`,
      geld: 'Geld',
      /** @param {string} gegenstand */
      sach: gegenstand => `Sach · ${gegenstand}`,
      /** @param {number} jahr @param {string} betrag */
      beitraege: (jahr, betrag) => `Mitgliedsbeiträge ${jahr} aufnehmen (gezahlt: ${betrag})`,
      beitraegeHilfe: 'nur auf Wunsch des Mitglieds (F50)',
      /** @param {string} art @param {string} anzahl */
      gesamt: (art, anzahl) => `${art} · ${anzahl}`,
      auswahlHilfe: 'Alle offenen Geldzuwendungen des Jahres sind vorausgewählt; eine einzelne ergibt eine Einzelbestätigung.',
      hindernis: { leer: 'Bitte mindestens eine Zuwendung wählen.', sach: 'Eine Sachzuwendung bekommt eine eigene Bestätigung.', jahr: 'Nur Zuwendungen eines Kalenderjahres.' },
      ausgestelltAm: 'Ausgestellt am', nummer: 'Nummer',
      /** @param {string} nr */
      nummerWert: nr => `${nr} (nächste freie)`,
      nummerHilfe: 'vergibt die App beim Erstellen',
      datumFehler: { fehlt: 'Bitte ein Datum angeben.', zukunft: 'Nicht in der Zukunft.', vorjahr: 'Nicht in einem Vorjahr.', vorZuwendung: 'Nicht vor der letzten Zuwendung.', bescheid: 'Am Ausstellungstag gilt kein Bescheid (§ 63 Abs. 5 AO).' },
      unterzeichner: 'Unterschrift',
      /** @param {string} amt @param {string} name */
      unterzeichnerOption: (amt, name) => `${amt} (${name})`,
      unterzeichnerHilfe: 'Kassenwart, vertretungsweise Vorsitz (F49); unterschrieben wird von Hand auf dem Ausdruck.',
      info: 'Verzicht auf Erstattung von Aufwendungen: nein (Aufwandsspenden unterstützt die App nicht). Der Wortlaut folgt den amtlichen Mustern und ersetzt keine Steuerberatung.',
      warnung: 'Nach dem Erstellen sind Nummer und Inhalt fest (Doppel). Korrektur nur durch Storno und neue Bestätigung.',
      knopf: 'Erstellen und drucken',
    },
    druck: {
      zurueck: 'Zurück', drucken: 'Drucken',
      hinweis: 'Über „Drucken“ bzw. „Als PDF speichern“ des Browsers, DIN A4; von Hand unterschreiben.',
      doppelHinweis: 'Doppel für die Akten des Vereins bzw. als Ersatz für den Spender – trägt den Vermerk „Doppel“.',
      unbekannt: 'Diese Bestätigung gibt es nicht.',
      musterUnbekannt: 'Für diese Fassung des Musters gibt es keine Vorlage.',
      /** @param {string} am @param {string} grund */
      storniert: (am, grund) => `Storniert am ${am}: ${grund} – nicht mehr gültig.`,
      kopf: { einzel: 'Zuwendungsbestätigung', sammel: 'Sammelbestätigung', sach: 'Zuwendungsbestätigung' },
      /** @param {string} nr */
      nr: nr => `Nr. ${nr}`,
      doppel: 'Doppel',
      aussteller: 'Aussteller (Bezeichnung und Anschrift der steuerbegünstigten Einrichtung)',
      titel: { einzel: 'Bestätigung über Geldzuwendungen/Mitgliedsbeitrag', sammel: 'Sammelbestätigung über Geldzuwendungen/Mitgliedsbeiträge', sach: 'Bestätigung über Sachzuwendungen' },
      untertitel: 'im Sinne des § 10b des Einkommensteuergesetzes an eine der in § 5 Abs. 1 Nr. 9 des Körperschaftsteuergesetzes bezeichneten Körperschaften, Personenvereinigungen oder Vermögensmassen',
      zuwendender: 'Name und Anschrift des Zuwendenden:',
      betrag: { einzel: 'Betrag der Zuwendung – in Ziffern –', sammel: 'Gesamtbetrag der Zuwendung – in Ziffern –', sach: 'Wert der Zuwendung – in Ziffern –' },
      buchstaben: '– in Buchstaben –',
      tag: 'Tag der Zuwendung:', zeitraum: 'Zeitraum der Sammelbestätigung:',
      verzicht: 'Es handelt sich um den Verzicht auf Erstattung von Aufwendungen', ja: 'Ja', nein: 'Nein',
      bezeichnung: 'Genaue Bezeichnung der Sachzuwendung mit Alter, Zustand, Kaufpreis usw.',
      /** @param {string} gegenstand @param {string} wertermittlung @param {string} nachweis */
      sachText: (gegenstand, wertermittlung, nachweis) => `${gegenstand}; Wert nach ${wertermittlung}${nachweis ? ` (${nachweis})` : ''}`,
      wertermittlung: { rechnung: 'Rechnung', marktpreis: 'Marktpreis', gutachten: 'Gutachten' },
      betrieb: 'Die Sachzuwendung stammt nach den Angaben des Zuwendenden aus dem Betriebsvermögen. Die Zuwendung wurde nach dem Wert der Entnahme (ggf. mit dem niedrigeren gemeinen Wert) und nach der Umsatzsteuer, die auf die Entnahme entfällt, bewertet.',
      privat: 'Die Sachzuwendung stammt nach den Angaben des Zuwendenden aus dem Privatvermögen.',
      keineAngaben: 'Der Zuwendende hat trotz Aufforderung keine Angaben zur Herkunft der Sachzuwendung gemacht.',
      unterlagen: 'Geeignete Unterlagen, die zur Wertermittlung gedient haben, z. B. Rechnung, Gutachten, liegen vor.',
      freistellung: { a: 'Wir sind wegen Förderung', b: 'nach dem Freistellungsbescheid bzw. nach der Anlage zum Körperschaftsteuerbescheid des Finanzamtes', stnr: 'StNr.', vom: 'vom', c: 'für den letzten Veranlagungszeitraum', d: 'nach § 5 Abs. 1 Nr. 9 des Körperschaftsteuergesetzes von der Körperschaftsteuer und nach § 3 Nr. 6 des Gewerbesteuergesetzes von der Gewerbesteuer befreit.' },
      feststellung: { a: 'Die Einhaltung der satzungsmäßigen Voraussetzungen nach den §§ 51, 59, 60 und 61 AO wurde vom', stnr: ', StNr.', vom: 'mit Bescheid vom', b: 'nach § 60a AO gesondert festgestellt. Wir fördern nach unserer Satzung', c: '.' },
      verwendung: { a: 'Es wird bestätigt, dass die Zuwendung nur zur Förderung', b: 'verwendet wird.' },
      sammelKeine: 'Es wird bestätigt, dass über die in der Gesamtsumme enthaltenen Zuwendungen keine weiteren Bestätigungen, weder formelle Zuwendungsbestätigungen noch Beitragsquittungen oder ähnliches ausgestellt wurden und werden.',
      sammelVerzicht: 'Ob es sich um den Verzicht auf Erstattung von Aufwendungen handelt, ist der Anlage zur Sammelbestätigung zu entnehmen.',
      /** @param {string} ort @param {string} datum @param {string} name @param {string} amt */
      unterschrift: (ort, datum, name, amt) => `${ort}, ${datum} · ${name} (${amt})`,
      unterschriftUnter: '(Ort, Datum und Unterschrift des Zuwendungsempfängers)',
      hinweisTitel: 'Hinweis:',
      hinweise: [
        'Wer vorsätzlich oder grob fahrlässig eine unrichtige Zuwendungsbestätigung erstellt oder veranlasst, dass Zuwendungen nicht zu den in der Zuwendungsbestätigung angegebenen steuerbegünstigten Zwecken verwendet werden, haftet für die entgangene Steuer (§ 10b Abs. 4 EStG, § 9 Abs. 3 KStG, § 9 Nr. 5 GewStG).',
        'Diese Bestätigung wird nicht als Nachweis für die steuerliche Berücksichtigung der Zuwendung anerkannt, wenn das Datum des Freistellungsbescheides länger als 5 Jahre bzw. das Datum der Feststellung der Einhaltung der satzungsmäßigen Voraussetzungen nach § 60a Abs. 1 AO länger als 3 Jahre seit Ausstellung des Bescheides zurückliegt (§ 63 Abs. 5 AO).',
        'Ihre Angaben verarbeiten wir zur Erstellung dieser Bestätigung und zur Aufbewahrung des Doppels (Art. 6 Abs. 1 lit. c DSGVO); mehr in der Datenschutzerklärung des Vereins.',
      ],
      anlageKopf: 'Anlage zur Sammelbestätigung',
      /** @param {string} nr */
      anlageTitel: nr => `Anlage zur Sammelbestätigung Nr. ${nr}`,
      /** @param {string} wer @param {string} zeitraum */
      anlageZuwendender: (wer, zeitraum) => `Zuwendender: ${wer} · Zeitraum ${zeitraum}`,
      anlageSpalten: { datum: 'Datum der Zuwendung', art: 'Art der Zuwendung (Geldzuwendung/Mitgliedsbeitrag)', verzicht: 'Verzicht auf die Erstattung von Aufwendungen (ja/nein)', betrag: 'Betrag' },
      postenArten: { geld: 'Geldzuwendung', beitrag: 'Mitgliedsbeitrag', sach: 'Sachzuwendung' },
      gesamtsumme: 'Gesamtsumme',
    },
    steuer: {
      titel: 'Steuerbegünstigung',
      bescheid: 'Bescheid', finanzamt: 'Finanzamt', vom: 'vom', zweck: 'Zweck', ort: 'Ort', unterzeichnet: 'Unterzeichnet',
      /** @param {string} fa @param {string} stnr */
      finanzamtWert: (fa, stnr) => `${fa} · StNr. ${stnr}`,
      /** @param {string} vz */
      zeitraum: vz => `letzter Veranlagungszeitraum ${vz}`,
      /** @param {string} bis */
      gueltig: bis => `gültig bis ${bis}`,
      /** @param {string} bis */
      bald: bis => `läuft ab am ${bis}`,
      /** @param {string} bis */
      abgelaufen: bis => `abgelaufen am ${bis}`,
      /** @param {string} name */
      unterzeichnetText: name => `Kassenwart (aktuell ${name}), vertretungsweise Vorsitz`,
      unterzeichnetOhne: 'Kassenwart, vertretungsweise Vorsitz',
      keiner: 'Noch kein Bescheid erfasst – ohne Bescheid keine Zuwendungsbestätigungen.',
      neu: 'Neuer Bescheid', korrigieren: 'Korrigieren',
      gesperrt: 'Auf diesen Bescheid verweisen Bestätigungen – Änderungen nur als neuer Bescheid.',
      rechte: 'Pflegt der Kassenwart; ein neuer Bescheid gilt für künftige Bestätigungen, ausgestellte behalten ihren Bescheid.',
      dialog: {
        titel: 'Angaben zur Steuerbegünstigung',
        art: 'Bescheid', artHilfe: 'Neu gegründete Vereine haben zunächst nur die Feststellung nach § 60a AO.',
        finanzamt: 'Finanzamt', steuernummer: 'Steuernummer',
        datum: 'Datum des Bescheids', datumHilfe: 'gültig für Bestätigungen 3 Jahre (Freistellung: 5 Jahre), § 63 Abs. 5 AO',
        zeitraum: 'Letzter Veranlagungszeitraum', zeitraumPlatzhalter: 'nur beim Freistellungsbescheid',
        zweck: 'Begünstigter Zweck', zweckHilfe: 'wie in der Satzung (§ 2 Abs. 1) und im Bescheid',
        zweckAnders: 'Weicht vom Satzungszweck ab – bitte mit Satzung und Bescheid vergleichen.',
        zweckVorgabe: 'der Erziehung und Bildung (§ 52 Abs. 2 Satz 1 Nr. 7 AO)',
        ort: 'Ort der Ausstellung',
        speichern: 'Speichern',
        neuHinweis: 'Ein neuer Bescheid gilt für künftige Bestätigungen; ausgestellte behalten ihren Bescheid.',
        fehler: { fehlt: 'Bitte ausfüllen.', lang: 'Zu lang.', format: 'Ungültiges Format.', zukunft: 'Nicht in der Zukunft.' },
      },
    },
    amSpender: {
      titel: 'Zuwendungsbestätigungen',
      spalten: { nummer: 'Nummer', art: 'Art', zeitraum: 'Zeitraum / Tag', betrag: 'Betrag', ausgestellt: 'Ausgestellt', aktion: 'Aktion' },
      /** @param {string} art @param {string} anzahl */
      art: (art, anzahl) => `${art} · ${anzahl}`,
      /** @param {string} am @param {string} wer */
      ausgestellt: (am, wer) => (wer ? `${am} · ${wer}` : am),
      /** @param {string} am @param {string} grund */
      storniertAm: (am, grund) => `storniert ${am}: ${grund}`,
      keine: 'Noch keine Bestätigung ausgestellt.',
      stornieren: 'Stornieren …',
      hinweis: 'Stornieren mit Grund; die Zuwendungen sind danach wieder offen. Eine Spende mit Bestätigung lässt sich erst nach dem Storno der Bestätigung stornieren. Nummern werden nie wiederverwendet. Ein Doppel trägt den Vermerk „Doppel“.',
      anschriftHinweis: 'Eine geänderte Anschrift gilt nur für neue Bestätigungen; Doppel bleiben wie ausgestellt.',
      keineNr: '–',
    },
    storno: {
      /** @param {string} nr */
      titel: nr => `Zuwendungsbestätigung ${nr} stornieren?`,
      bestaetigung: 'Bestätigung',
      text: 'Nur bei Fehlern (falscher Betrag, falsche Anschrift, falsche Zuwendungen). Die Nummer bleibt belegt, das Doppel mit Vermerk „storniert“ erhalten; die Zuwendungen sind danach wieder offen und lassen sich neu bestätigen. Bitte den Spender bitten, die alte Bestätigung zu vernichten.',
      grund: 'Grund', grundHilfe: 'höchstens 200 Zeichen, z. B. „Betrag falsch, ersetzt durch neue Bestätigung“',
      knopf: 'Stornieren',
      fertig: 'Bestätigung storniert. Die Zuwendungen sind wieder offen.',
    },
    hinweisblatt: {
      knopf: 'Hinweisblatt bis 300 €',
      titel: 'Hinweis für Spenden und Mitgliedsbeiträge bis 300 €',
      einleitung: 'Für Zuwendungen bis 300 € genügt dem Finanzamt als Nachweis der Kontoauszug bzw. die Buchungsbestätigung Ihrer Bank zusammen mit diesem Beleg (§ 50 Abs. 4 EStDV). Auf Wunsch stellen wir Ihnen trotzdem eine Zuwendungsbestätigung aus.',
      empfaenger: 'Empfänger', zweck: 'Steuerbegünstigter Zweck', beguenstigung: 'Steuerbegünstigung', art: 'Art der Zuwendung',
      artText: 'Spende oder Mitgliedsbeitrag – wie im Verwendungszweck der Überweisung angegeben',
      /** @param {string} zweck */
      zweckText: zweck => `Förderung ${zweck}`,
      /** @param {string} fa @param {string} stnr @param {string} datum */
      feststellung: (fa, stnr, datum) => `Die Einhaltung der satzungsmäßigen Voraussetzungen nach den §§ 51, 59, 60 und 61 AO wurde vom ${fa}, StNr. ${stnr}, mit Bescheid vom ${datum} nach § 60a AO gesondert festgestellt.`,
      /** @param {string} zweck @param {string} fa @param {string} stnr @param {string} datum @param {string} vz */
      freistellung: (zweck, fa, stnr, datum, vz) => `Wir sind wegen Förderung ${zweck} nach dem Freistellungsbescheid bzw. nach der Anlage zum Körperschaftsteuerbescheid des ${fa}, StNr. ${stnr}, vom ${datum} für den letzten Veranlagungszeitraum ${vz} nach § 5 Abs. 1 Nr. 9 des Körperschaftsteuergesetzes von der Körperschaftsteuer und nach § 3 Nr. 6 des Gewerbesteuergesetzes von der Gewerbesteuer befreit.`,
      /** @param {string} zweck */
      verwendung: zweck => `Es wird bestätigt, dass die Zuwendung nur zur Förderung ${zweck} verwendet wird.`,
      soTitel: 'So nutzen Sie den vereinfachten Nachweis',
      so: 'Bewahren Sie diesen Beleg zusammen mit dem Kontoauszug auf, auf dem Name und Kontonummer bzw. IBAN von Ihnen und dem Verein sowie Betrag und Buchungstag stehen. Bei Bareinzahlungen und Beträgen über 300 € erhalten Sie von uns eine Zuwendungsbestätigung.',
      /** @param {string} datum */
      stand: datum => `Stand der Angaben: ${datum}.`,
      ohneBescheid: 'Ohne gültigen Bescheid gibt es kein Hinweisblatt – bitte den Bescheid unter Einstellungen → Verein erfassen.',
      hinweis: 'Ohne Namen und Beträge – zum Auslegen oder Mitschicken; über „Drucken“ bzw. „Als PDF speichern“ des Browsers.',
    },
    fehler: { recht: 'Dafür fehlt die Berechtigung.', pruefung: 'Die Datenbank hat abgelehnt – bitte die Angaben prüfen.', doppelt: 'Eine dieser Zuwendungen ist schon bestätigt.', fehler: 'Das hat nicht geklappt. Bitte später erneut versuchen.' },
  },
  // Förderwünsche (F1b, Mockup F1, ADR 0026)
  foerderung: {
    titel: 'Förderung',
    laedt: 'Förderwünsche werden geladen …',
    ladeFehler: 'Die Förderwünsche konnten nicht geladen werden. Bitte später erneut versuchen.',
    reiter: { wuensche: 'Förderwünsche', projekte: 'Projekte', mittelverwendung: 'Mittelverwendung', teilhabe: 'Teilhabe' },
    erfassen: 'Wunsch erfassen',
    kacheln: {
      offen: 'Offen',
      /** @param {string} betrag @param {number} n */
      offenText: (betrag, n) => `geschätzt ${betrag} · ${n} in Beratung`,
      /** @param {number} jahr */
      beschlossen: jahr => `Beschlossen ${jahr}`,
      /** @param {number} n */
      beschlossenText: n => (n === 1 ? '1 Wunsch' : `${n} Wünsche`),
      frei: 'Frei verfügbar',
      freiText: 'aus der Kasse, ohne Zweckbindungen',
    },
    filterTitel: 'Stand',
    filter: { offen: 'Offen', beschlossen: 'Beschlossen', beendet: 'Abgelehnt / zurückgezogen', alle: 'Alle' },
    /** @param {string} f @param {number} n */
    filterZahl: (f, n) => `${f} (${n})`,
    suchen: 'Titel suchen',
    jahr: 'Jahr',
    spalten: { eingereicht: 'Eingereicht', wunsch: 'Wunsch', kategorie: 'Kategorie', von: 'Von', geschaetzt: 'geschätzt', beschlossen: 'beschlossen', stand: 'Stand' },
    kategorien: { weiterleitung: 'a · Weiterleitung', material: 'b · Material', projekt: 'c · Projekt' },
    kategorienLang: {
      weiterleitung: '§ 2 Abs. 2 a – Weiterleitung von Mitteln an den Träger für Zwecke der Kita',
      material: '§ 2 Abs. 2 b – Anschaffung von Spiel-, Lern- und Beschäftigungsmaterial',
      projekt: '§ 2 Abs. 2 c – pädagogische Projekte, Ausflüge, Veranstaltungen',
    },
    herkunft: { kita: 'Kita', verein: 'Verein' },
    staende: { eingereicht: 'eingereicht', beratung: 'in Beratung', beschlossen: 'beschlossen', abgelehnt: 'abgelehnt', zurueckgezogen: 'zurückgezogen', umgesetzt: 'umgesetzt', abgerechnet: 'abgerechnet' },
    /** @param {string} datum */
    sitzung: datum => `Sitzung ${datum}`,
    /** @param {string} datum */
    umlauf: datum => `Umlauf ${datum}`,
    /** @param {number} ja @param {number} nein */
    stimmen: (ja, nein) => `${ja} : ${nein}`,
    alleZugestimmt: 'alle zugestimmt',
    /** @param {string} datum */
    zurueckgezogenAm: datum => `zurückgezogen ${datum}`,
    /** @param {number} jahr */
    summe: jahr => `Beschlossen ${jahr}`,
    keine: 'Keine Förderwünsche in dieser Auswahl.',
    hinweis: 'Wünsche erfasst der Vorstand – auch die der Kita, bis die Kita-Leitung einen eigenen Zugang bekommt (F4). Ein beschlossener Wunsch ist ein Projekt: Ausgaben und Abrechnung unter „Projekte“.',
    hinweisEndgueltig: 'Abgelehnt und zurückgezogen mit Grund; beides lässt sich nicht rückgängig machen – ein neuer Anlauf ist ein neuer Wunsch.',
    nurLesen: 'Förderwünsche pflegt der Vorstand (F53).',
    mobilHinweis: 'Erfassen und Beschlüsse eintragen am Computer.',
    geschaetzt: 'geschätzt',
    detail: {
      pfad: 'Förderwünsche',
      unbekannt: 'Diesen Förderwunsch gibt es nicht (mehr).',
      bearbeiten: 'Bearbeiten',
      beratung: 'In Beratung …',
      beratungAendern: 'Sitzung ändern …',
      beschluss: 'Beschluss eintragen …',
      korrigieren: 'Beschluss korrigieren …',
      zurueckziehen: 'Zurückziehen …',
      loeschen: 'Löschen …',
      ablauf: 'Ablauf',
      ablaufSchritte: { eingereicht: 'eingereicht', beratung: 'in Beratung', entscheidung: 'beschlossen / abgelehnt', umgesetzt: 'umgesetzt', abgerechnet: 'abgerechnet' },
      beschlussVorstand: 'Beschluss des Vorstands',
      alsProjekt: 'als Projekt',
      wunsch: 'Wunsch',
      beschreibung: 'Beschreibung',
      keineBeschreibung: 'keine',
      kategorie: 'Kategorie',
      von: 'Von',
      /** @param {string} herkunft @param {string} datum */
      vonText: (herkunft, datum) => `${herkunft}, eingereicht am ${datum}`,
      geschaetzt: 'Geschätzter Betrag',
      ohneBetrag: 'nicht angegeben',
      beratungTitel: 'Beratung',
      /** @param {string} datum */
      beratungText: datum => `Vorstandssitzung am ${datum}`,
      beschlussTitel: 'Beschluss',
      /** @param {string} verfahren @param {string} datum */
      beschlussText: (verfahren, datum) => `${verfahren} am ${datum}`,
      verfahren: { sitzung: 'Vorstandssitzung', umlauf: 'Umlaufbeschluss' },
      /** @param {number} ja @param {number} nein @param {number} enth */
      stimmenText: (ja, nein, enth) => `Ja ${ja}, Nein ${nein}, Enthaltungen ${enth}`,
      stichentscheid: 'Stichentscheid bei Stimmengleichheit',
      betragBeschlossen: 'Beschlossener Betrag',
      fundstelle: 'Fundstelle',
      grund: 'Grund',
      erfasst: 'Erfasst',
      /** @param {string} datum @param {string} wer */
      amVon: (datum, wer) => (wer ? `${datum} von ${wer}` : datum),
      infoOffen: 'Nach dem Beschluss wird der Wunsch zum Projekt: Ausgaben zuordnen, umgesetzt melden, abrechnen. Aus einer zweckgebundenen Spende lässt sich der Wunsch schon jetzt über Kasse → Zweckbindungen finanzieren.',
      verlauf: 'Verlauf',
      verlaufLeer: 'Noch keine Einträge.',
      aktionen: { angelegt: 'erfasst', geaendert: 'geändert', geloescht: 'gelöscht' },
      felder: {
        titel: 'Titel', beschreibung: 'Beschreibung', kategorie: 'Kategorie', herkunft: 'Von', eingereicht_am: 'Eingereicht am',
        betrag_geschaetzt: 'Geschätzter Betrag', stand: 'Stand', beratung_am: 'Sitzung', beschluss_am: 'Beschluss am', verfahren: 'Verfahren',
        ja_stimmen: 'Ja', nein_stimmen: 'Nein', enthaltungen: 'Enthaltungen', stichentscheid: 'Stichentscheid', fundstelle: 'Fundstelle',
        betrag_beschlossen: 'Beschlossener Betrag', grund: 'Grund', umgesetzt_am: 'Umgesetzt am', umgesetzt_text: 'Umsetzung', abgerechnet_am: 'Abgerechnet am',
        bericht: 'Kurzbericht', ruecknahme_am: 'Abrechnung zurückgenommen am', ruecknahme_grund: 'Grund der Rücknahme', zweckbindung_id: 'Zweckbindung',
      },
      gebunden: 'Geld gebunden',
      ja: 'ja', nein: 'nein',
      vorstand: 'Vorstand',
    },
    wunschDialog: {
      titel: 'Förderwunsch erfassen',
      titelAendern: 'Förderwunsch bearbeiten',
      knopf: 'Erfassen',
      knopfAendern: 'Speichern',
      titelFeld: 'Titel',
      titelHilfe: 'höchstens 80 Zeichen',
      beschreibung: 'Beschreibung',
      beschreibungHilfe: 'keine Angaben über einzelne Kinder (Namen, Gesundheit, Familien)',
      kategorie: 'Kategorie nach § 2 Abs. 2',
      kategorien: { weiterleitung: 'a · Weiterleitung an den Träger', material: 'b · Spiel-, Lern-, Beschäftigungsmaterial', projekt: 'c · Projekt, Ausflug, Veranstaltung' },
      von: 'Von',
      eingereicht: 'Eingereicht am',
      betrag: 'Geschätzter Betrag',
      betragHilfe: 'optional, in Euro',
      info: 'Der Verein übernimmt keine Aufgaben des Trägers (§ 2 Abs. 5) – z. B. Personal, Reparaturen am Gebäude, Pflichtausstattung. Kosten für einzelne Kinder (Teilhabe, § 2 Abs. 3) laufen anonym über den Teilhabe-Fonds (F3).',
      fehler: {
        titel: { fehlt: 'Bitte einen Titel angeben.', lang: 'Höchstens 80 Zeichen.', format: 'Bitte ohne Steuerzeichen.' },
        beschreibung: { lang: 'Höchstens 1000 Zeichen.', format: 'Bitte ohne Steuerzeichen.' },
        kategorie: { fehlt: 'Bitte eine Kategorie wählen.' },
        herkunft: { fehlt: 'Bitte Kita oder Verein wählen.' },
        eingereicht: { fehlt: 'Bitte das Datum angeben.', format: 'Bitte ein gültiges Datum angeben.', zukunft: 'Das Datum liegt in der Zukunft.' },
        betrag: { format: 'Bitte einen Betrag über 0 angeben, z. B. 850,00.' },
      },
      erfasst: 'Der Förderwunsch ist erfasst.',
      gespeichert: 'Die Änderungen sind gespeichert.',
    },
    beratungDialog: {
      titel: 'In Beratung nehmen',
      knopf: 'Speichern',
      datum: 'Vorstandssitzung am',
      hilfe: 'auch eine geplante Sitzung; nicht vor dem Eingang',
      fehler: 'Bitte ein Datum ab dem Eingang angeben.',
      gespeichert: 'Der Wunsch ist in Beratung.',
    },
    beschlussDialog: {
      titel: 'Beschluss eintragen',
      titelKorrektur: 'Beschluss korrigieren',
      knopf: 'Beschluss eintragen',
      knopfKorrektur: 'Speichern',
      ergebnis: 'Ergebnis',
      ergebnisse: { beschlossen: 'beschlossen', abgelehnt: 'abgelehnt' },
      ergebnisFest: 'Das Ergebnis lässt sich nicht ändern – nur die Angaben zum Beschluss.',
      verfahren: 'Verfahren',
      verfahren2: { sitzung: 'Vorstandssitzung (§ 7 Abs. 5)', umlauf: 'Umlaufbeschluss (§ 7 Abs. 7)' },
      datum: 'Datum',
      betrag: 'Beschlossener Betrag',
      /** @param {string} geschaetzt */
      betragHilfe: geschaetzt => `Obergrenze für die Umsetzung; geschätzt ${geschaetzt}`,
      betragHilfeOhne: 'Obergrenze für die Umsetzung',
      ja: 'Ja', nein: 'Nein', enthaltungen: 'Enthaltungen',
      /** @param {number} n */
      umlaufHilfe: n => `${n} Vorstandsmitglieder am Tag des Beschlusses – alle müssen zugestimmt haben`,
      stichentscheid: 'Stimmengleichheit: Stichentscheid des Vorsitzes (bzw. der Stellvertretung)',
      angenommen: 'angenommen',
      abgelehnt: 'abgelehnt',
      /** @param {number} ja @param {number} gueltig */
      mehrheitText: (ja, gueltig) => ` – einfache Mehrheit der abgegebenen gültigen Stimmen (${ja} von ${gueltig}, Enthaltungen zählen nicht); bei Gleichstand entscheidet der Vorsitz, in seiner Abwesenheit die Stellvertretung.`,
      /** @param {number} n */
      umlaufText: n => ` – alle ${n} Vorstandsmitglieder haben zugestimmt (§ 7 Abs. 7).`,
      /** @param {number} n */
      beschlussfaehig: n => `Hinweis: Beschlussfähig ist der Vorstand, wenn mehr als die Hälfte seiner ${n} Mitglieder anwesend ist (§ 7 Abs. 4) – sonst nur in einer erneut einberufenen Sitzung.`,
      fundstelle: 'Fundstelle',
      fundstelleHilfe: 'bis zu den Sitzungen in der App (V2) als Text, z. B. „Protokoll Vorstandssitzung, TOP 4“',
      grund: 'Grund der Ablehnung',
      grundHilfe: 'höchstens 200 Zeichen, z. B. „Aufgabe des Trägers (§ 2 Abs. 5)“',
      /** @param {string} frei */
      info: frei => `Umlauf (schriftlich): nur wenn alle Vorstandsmitglieder zustimmen (§ 7 Abs. 7). Ein abgelehnter Wunsch kann neu erfasst werden. Frei verfügbar sind derzeit ${frei} – ein Beschluss bindet noch kein Geld – das geschieht im Projekt („Geld binden“).`,
      infoOhneFrei: 'Umlauf (schriftlich): nur wenn alle Vorstandsmitglieder zustimmen (§ 7 Abs. 7). Ein abgelehnter Wunsch kann neu erfasst werden. Ein Beschluss bindet noch kein Geld – das geschieht im Projekt („Geld binden“).',
      /** @param {string} frei */
      ueberFrei: frei => `Der Betrag liegt über dem frei verfügbaren Geld (${frei}). Das ist nur ein Hinweis – vor der Umsetzung muss das Geld da sein.`,
      fehler: {
        datum: { fehlt: 'Bitte das Datum angeben.', format: 'Bitte ein gültiges Datum angeben.', zukunft: 'Der Beschluss liegt in der Zukunft.', vor_eingang: 'Der Beschluss liegt vor dem Eingang des Wunsches.' },
        stimmen: {
          format: 'Bitte die Stimmen als ganze Zahlen angeben.',
          umlauf: 'Umlauf nur, wenn alle Vorstandsmitglieder zugestimmt haben (§ 7 Abs. 7).',
          zuviele: 'Mehr Stimmen als Vorstandsmitglieder.',
          keine: 'Bitte die Stimmen angeben.',
          mehrheit: 'Ohne einfache Mehrheit ist der Wunsch nicht beschlossen (§ 7 Abs. 5).',
          keine_mehrheit: 'Mit dieser Mehrheit ist der Wunsch beschlossen, nicht abgelehnt.',
        },
        betrag: { fehlt: 'Bitte den beschlossenen Betrag angeben.', format: 'Bitte einen Betrag über 0 angeben, z. B. 800,00.' },
        grund: { fehlt: 'Bitte einen Grund angeben.', format: 'Höchstens 200 Zeichen, ohne Steuerzeichen.' },
        fundstelle: { format: 'Höchstens 200 Zeichen, ohne Steuerzeichen.' },
      },
      eingetragen: 'Der Beschluss ist eingetragen.',
      korrigiert: 'Der Beschluss ist korrigiert.',
    },
    zurueckziehenDialog: {
      titel: 'Wunsch zurückziehen',
      knopf: 'Zurückziehen',
      grund: 'Grund',
      hilfe: 'höchstens 200 Zeichen, z. B. „von der Kita selbst beschafft“. Zurückziehen lässt sich nicht rückgängig machen.',
      gespeichert: 'Der Wunsch ist zurückgezogen.',
    },
    loeschenDialog: {
      titel: 'Wunsch löschen',
      knopf: 'Löschen',
      text: 'Nur für Fehleingaben: Der Wunsch verschwindet aus der Liste; das Änderungsprotokoll bleibt. Einen echten Wunsch, der nicht mehr verfolgt wird, bitte zurückziehen.',
    },
    fehler: { recht: 'Dafür fehlt die Berechtigung.', pruefung: 'Die Datenbank hat abgelehnt – bitte die Angaben prüfen.', doppelt: 'Das gibt es schon.', fehler: 'Das hat nicht geklappt. Bitte später erneut versuchen.' },
  },
  // Teilhabe-Fonds (F3b, Mockup F3, ADR 0028)
  teilhabe: {
    laedt: 'Kostenübernahmen werden geladen …',
    ladeFehler: 'Die Kostenübernahmen konnten nicht geladen werden. Bitte später erneut versuchen.',
    erfassen: 'Kostenübernahme erfassen …',
    kacheln: {
      /** @param {number} jahr */
      rahmen: jahr => `Rahmen ${jahr}`,
      /** @param {string} datum */
      beschluss: datum => `Beschluss ${datum}`,
      /** @param {number} n */
      beschluesse: n => `${n} Beschlüsse`,
      erhoehen: 'erhöhen …',
      keinRahmen: 'kein Rahmen',
      keinRahmenText: 'optional – Zusagen ohne Obergrenze',
      eintragen: 'Rahmen eintragen …',
      /** @param {number} jahr */
      uebernommen: jahr => `Übernommen ${jahr}`,
      /** @param {number} n @param {number} kinder @param {string} offen */
      uebernommenText: (n, kinder, offen) => `${n === 1 ? '1 Kostenübernahme' : `${n} Kostenübernahmen`} · ${kinder === 1 ? '1 Kind' : `${kinder} Kinder`} · ${offen} noch nicht bezahlt`,
      rest: 'Rest im Rahmen',
      /** @param {string} frei */
      restText: frei => `frei verfügbar in der Kasse: ${frei}`,
      /** @param {string} rahmen */
      restVon: rahmen => `von ${rahmen}`,
      frei: 'Frei verfügbar',
      freiText: 'aus der Kasse, ohne Zweckbindungen',
    },
    schutzTitel: 'Ohne Namen (§ 2 Abs. 3, Konzept 3.5).',
    schutz: 'Erfasst werden nur Anlass, Datum, Anzahl der Kinder und Betrag. Welche Familien es betrifft, weiß nur die Kita – sie fragt beim Vorstand an und bestätigt auf dem Vordruck, ebenfalls ohne Namen. Gezahlt wird an die Kita oder den Veranstalter, nie an Familien.',
    filterTitel: 'Stand',
    filter: { alle: 'Alle', zugesagt: 'Zugesagt', fehlt: 'Bestätigung fehlt' },
    jahr: 'Jahr',
    keine: 'Keine Kostenübernahmen in dieser Auswahl.',
    spalten: { datum: 'Datum', anlass: 'Anlass', art: 'Art', kinder: 'Kinder', betrag: 'übernommen', ausgabe: 'Ausgabe', stand: 'Stand' },
    arten: { ausflug: 'Ausflug', projekt: 'Projekt', bildungsangebot: 'Bildungsangebot' },
    artenLang: { ausflug: 'Ausflug', projekt: 'Projekt', bildungsangebot: 'sonstiges Bildungsangebot' },
    umfang: { ganz: 'ganz', teilweise: 'teilweise' },
    staende: { zugesagt: 'zugesagt', bezahlt: 'bezahlt', zurueckgezogen: 'zurückgezogen' },
    /** @param {string} name */
    zugesagtVon: name => `zugesagt von ${name}`,
    bestaetigungDa: 'Bestätigung liegt vor',
    bestaetigungFehlt: 'Bestätigung fehlt',
    /** @param {string} grund */
    geloest: grund => `Zahlung gelöst: ${grund}`,
    /** @param {number} n */
    kinder: n => (n === 1 ? '1 Kind' : `${n} Kinder`),
    hinweis: 'Zusagen erfasst jedes Vorstandsmitglied; die Ausgabe ordnet der Kassenwart zu. Die Bestätigung der Kita-Leitung (Vordruck) hängt als Beleg an der Ausgabe.',
    mobilHinweis: 'Erfassen und zuordnen am Computer.',
    nurLesen: 'Kostenübernahmen pflegt der Vorstand.',
    rahmenTitel: /** @param {number} jahr */ jahr => `Rahmen ${jahr} – Beschlüsse`,
    rahmenSpalten: { beschluss: 'Beschluss', fundstelle: 'Fundstelle', betrag: 'Betrag' },
    /** @param {number} ja @param {number} nein */
    sitzung: (ja, nein) => `Sitzung · Ja ${ja}, Nein ${nein}`,
    umlauf: 'Umlauf · alle zugestimmt',
    loeschen: 'Löschen',
    /** @param {string} datum */
    loeschenLabel: datum => `Beschluss vom ${datum} löschen`,
    summe: 'Summe',
    ansicht: {
      titel: 'Kostenübernahme',
      datum: 'Datum des Angebots', art: 'Art', kinder: 'Anzahl der Kinder', betrag: 'Übernommen', angefragt: 'Angefragt durch die Kita am',
      stand: 'Stand', ausgabe: 'Ausgabe', zugesagt: 'Zugesagt', zurueckgezogen: 'Zurückgezogen', grund: 'Grund',
      /** @param {string} datum @param {string} name */
      wann: (datum, name) => (name ? `${datum} von ${name}` : datum),
      vordruck: 'Vordruck drucken',
      bezahlt: 'Als bezahlt eintragen …',
      aendern: 'Ändern …',
      zurueckziehen: 'Zurückziehen …',
      loesen: 'Zahlung lösen …',
      schliessen: 'Schließen',
    },
    zusage: {
      titel: 'Kostenübernahme erfassen',
      titelAendern: 'Kostenübernahme ändern',
      knopf: 'Zusagen',
      knopfAendern: 'Speichern',
      schutzTitel: 'Keine Namen',
      schutz: ' von Kindern oder Eltern, keine Gruppe, keine Initialen. Die Kita kennt die Familien – hier steht nur, wofür und für wie viele Kinder.',
      datum: 'Datum des Angebots', art: 'Art', anlass: 'Anlass',
      anlassHilfe: 'Was wird ermöglicht, z. B. „Ausflug zum Bauernhof“ (höchstens 80 Zeichen)',
      kinder: 'Anzahl der Kinder', betrag: 'Übernommener Betrag', betragHilfe: 'für alle Kinder zusammen',
      umfang: 'Kosten', umfaenge: { ganz: 'ganz übernommen', teilweise: 'teilweise übernommen' },
      angefragt: 'Angefragt durch die Kita am',
      angefragtHilfe: 'Die Kita-Leitung bestätigt auf dem Vordruck, dass die Familien die Kosten nicht oder nicht vollständig tragen können.',
      /** @param {number} jahr */
      rahmen: jahr => `Rahmen ${jahr}`,
      /** @param {string} rest @param {string} danach */
      rest: (rest, danach) => `Rest ${rest} – danach ${danach}`,
      /** @param {string} rest */
      ueberTitel: rest => `Der Rest im Rahmen (${rest}) reicht nicht.`,
      ueber: ' Mehr als beschlossen geht nur mit einem neuen Beschluss des Vorstands (§ 7 Abs. 5 bzw. 7).',
      erhoehen: 'Rahmen erhöhen …',
      /** @param {number} jahr */
      ohneTitel: jahr => `Kein Rahmen für ${jahr} beschlossen.`,
      /** @param {string} frei @param {string} danach */
      ohne: (frei, danach) => ` Die Zusage ist trotzdem möglich (der Rahmen ist optional). Frei verfügbar in der Kasse: ${frei} – danach ${danach}.`,
      ohneOhneFrei: ' Die Zusage ist trotzdem möglich (der Rahmen ist optional).',
      eintragen: 'Rahmen eintragen …',
      fehler: {
        datum: { fehlt: 'Bitte das Datum des Angebots angeben.', format: 'Bitte ein gültiges Datum angeben.' },
        art: { fehlt: 'Bitte die Art wählen.' },
        anlass: { fehlt: 'Bitte den Anlass angeben – ohne Namen.', lang: 'Höchstens 80 Zeichen.', format: 'Ohne Steuerzeichen.' },
        kinder: { fehlt: 'Bitte die Anzahl angeben.', format: 'Bitte eine Zahl von 1 bis 99 angeben.' },
        betrag: { fehlt: 'Bitte den Betrag angeben.', format: 'Bitte einen Betrag über 0 angeben, z. B. 24,00.' },
        angefragt: { format: 'Bitte ein gültiges Datum angeben.', zukunft: 'Die Anfrage liegt in der Zukunft.', spaet: 'Die Anfrage liegt mehr als ein Jahr nach dem Angebot.' },
      },
    },
    bezahlt: {
      titel: 'Als bezahlt eintragen',
      knopf: 'Zuordnen',
      kostenuebernahme: 'Kostenübernahme',
      /** @param {string} anlass @param {string} datum @param {string} kinder @param {string} betrag */
      zeile: (anlass, datum, kinder, betrag) => `${anlass} · ${datum} · ${kinder} · ${betrag}`,
      ausgabe: 'Ausgabe',
      waehlen: 'bitte wählen',
      /** @param {string} nummer @param {string} datum @param {string} gegen @param {string} offen @param {string} text */
      option: (nummer, datum, gegen, offen, text) => `${nummer} · ${datum} · ${gegen} · ${offen} offen · ${text}`,
      hilfe: 'Ausgaben der Kategorie „Teilhabe (§ 2 Abs. 3)“, noch nicht ganz zugeordnet. Eine Sammelüberweisung an die Kita kann mehrere Kostenübernahmen abdecken.',
      keine: 'Keine passende Ausgabe. Zuerst in der Kasse die Zahlung an Kita oder Veranstalter mit der Kategorie „Teilhabe (§ 2 Abs. 3)“ buchen.',
      /** @param {string} offen */
      zuWenig: offen => `An dieser Ausgabe sind nur noch ${offen} offen.`,
      bestaetigung: 'Bestätigung der Kita-Leitung',
      bestaetigungDa: 'liegt als Beleg an der Ausgabe',
      bestaetigungFehlt: 'noch nicht an der Ausgabe',
      bestaetigungHilfe: 'Vordruck ohne Namen, unterschrieben von der Kita-Leitung; sonst an der Buchung als Beleg nachreichen (Art „Bestätigung der Kita-Leitung“).',
    },
    grund: {
      zurueckziehen: { titel: 'Kostenübernahme zurückziehen', knopf: 'Zurückziehen', hilfe: 'z. B. „Ausflug abgesagt“ – zurückgezogen ist endgültig.' },
      loesen: { titel: 'Zahlung lösen', knopf: 'Lösen', hilfe: 'z. B. „falsche Ausgabe zugeordnet“ – die Kostenübernahme ist danach wieder zugesagt.' },
      label: 'Grund',
      fehler: { fehlt: 'Bitte einen Grund angeben.', lang: 'Höchstens 200 Zeichen.', format: 'Ohne Steuerzeichen.' },
    },
    rahmenDialog: {
      /** @param {number} jahr */
      titel: jahr => `Rahmen ${jahr} eintragen`,
      /** @param {number} jahr */
      titelErhoehen: jahr => `Rahmen ${jahr} erhöhen`,
      knopf: 'Eintragen',
      jahr: 'Jahr',
      betrag: 'Betrag',
      erhoehung: 'Erhöhung um',
      danach: 'Rahmen danach',
      beschluss: 'Beschluss',
      am: 'Beschlossen am',
      info: 'Den ersten Rahmen eines Jahres trägt der Vorstand genauso ein. Der Rahmen ist optional – ohne Rahmen sind Zusagen ohne Obergrenze möglich, die App zeigt dann nur das frei verfügbare Geld.',
      fehler: {
        jahr: { fehlt: 'Bitte das Jahr angeben.', jahr: 'Nur für das Jahr des Beschlusses oder das folgende Jahr.' },
        datum: { fehlt: 'Bitte das Datum angeben.', format: 'Bitte ein gültiges Datum angeben.', zukunft: 'Der Beschluss liegt in der Zukunft.' },
        betrag: { fehlt: 'Bitte den Betrag angeben.', format: 'Bitte einen Betrag über 0 angeben, z. B. 500,00.' },
        fundstelle: { format: 'Höchstens 200 Zeichen, ohne Steuerzeichen.' },
      },
    },
    rahmenLoeschen: {
      titel: 'Beschluss zum Rahmen löschen',
      knopf: 'Löschen',
      /** @param {string} datum @param {string} betrag */
      text: (datum, betrag) => `Den Beschluss vom ${datum} über ${betrag} löschen? Nur für Fehleingaben – ein aufgehobener Rahmen ist ein neuer Beschluss.`,
      nicht: 'Der verbleibende Rahmen deckt die Zusagen nicht – erst Zusagen zurückziehen.',
    },
    vordruck: {
      zurueck: 'Zurück',
      drucken: 'Drucken',
      hinweis: 'Ohne Namen – zum Ausfüllen durch die Kita-Leitung; über „Drucken“ bzw. „Als PDF speichern“ des Browsers.',
      titel: 'Bestätigung der Kita-Leitung zur Kostenübernahme',
      unterzeileA: 'Teilhabe nach § 2 Abs. 3 der Satzung · bitte ',
      unterzeileB: 'ohne Namen',
      unterzeileC: ' von Kindern oder Eltern ausfüllen',
      einleitung: 'Der Förderverein übernimmt die Kosten für die Teilnahme von Kindern des Kindergartens Sternschnuppe, deren Familien diese nicht oder nicht vollständig tragen können.',
      anlass: 'Angebot (Anlass)', datum: 'Datum', art: 'Art', kinder: 'Anzahl der Kinder', betrag: 'Übernommener Betrag', an: 'Zahlung an',
      /** @param {string} betrag @param {string} umfang */
      betragText: (betrag, umfang) => `${betrag} (${umfang})`,
      punkte: [
        'Ich bestätige, dass die Familien der genannten Anzahl von Kindern die Kosten nicht oder nicht vollständig tragen können.',
        'Die Namen sind nur der Kita bekannt und werden nicht an den Förderverein weitergegeben.',
        'Das Angebot hat stattgefunden; die Kinder haben teilgenommen.',
      ],
      /** @param {string} datum */
      fuss: datum => `Vom Förderverein vorausgefüllt aus der Zusage vom ${datum}. Bitte nach dem Angebot unterschrieben an den Kassenwart; er legt die Bestätigung als Beleg zur Ausgabe.`,
      ort: 'Ort, Datum',
      leitung: 'Leitung Kindergarten Sternschnuppe',
    },
    fehler: { recht: 'Dafür fehlt die Berechtigung.', pruefung: 'Die Datenbank hat abgelehnt – bitte die Angaben prüfen (Rahmen, abgeschlossenes Jahr, Ausgabe).', doppelt: 'Das ist schon eingetragen.', fehler: 'Das hat nicht geklappt. Bitte später erneut versuchen.' },
    gespeichert: 'Kostenübernahme gespeichert.',
    zurueckgezogen: 'Kostenübernahme zurückgezogen.',
    alsBezahlt: 'Als bezahlt eingetragen.',
    geloestMeldung: 'Zahlung gelöst – die Kostenübernahme ist wieder zugesagt.',
    rahmenEingetragen: 'Rahmen eingetragen.',
    rahmenGeloescht: 'Beschluss zum Rahmen gelöscht.',
  },
  mittelverwendung: {
    laedt: 'Mittelverwendung wird geladen …',
    ladeFehler: 'Die Mittelverwendung konnte nicht geladen werden. Bitte später erneut versuchen.',
    druckansicht: 'Druckansicht',
    drucken: 'Drucken',
    zurueck: 'Zurück',
    /** @param {number} jahr */
    summeTitel: jahr => `Für die Kita ausgegeben ${jahr}`,
    kurz: {
      weiterleitung: 'a · Weiterleitung an den Träger', material: 'b · Spiel-, Lern- und Beschäftigungsmaterial', projekt: 'c · Projekte, Ausflüge, Veranstaltungen',
      teilhabe: 'Teilhabe (§ 2 Abs. 3)', ohne: 'Ausgaben im ideellen Bereich ohne Projekt', summe: 'Summe',
    },
    lang: {
      weiterleitung: 'a – Weiterleitung von Mitteln an den Träger für Zwecke der Kita', material: 'b – Anschaffung von Spiel-, Lern- und Beschäftigungsmaterial',
      projekt: 'c – pädagogische Projekte, Ausflüge, Veranstaltungen', teilhabe: 'Teilhabe einzelner Kinder (anonym)', ohne: 'sonstige Ausgaben im ideellen Bereich', summe: 'Summe',
    },
    /** @param {number} n @param {number} kinder */
    teilhabeZahlen: (n, kinder) => ` · ${n === 1 ? '1 Kostenübernahme' : `${n} Kostenübernahmen`}, ${kinder === 1 ? '1 Kind' : `${kinder} Kinder`}`,
    teilhabeHinweis: 'Teilhabe: bezahlte Kostenübernahmen nach Tag der Ausgabe. Im Druck nur Summe und Anzahl – keine einzelnen Anlässe.',
    summeHinweis: 'Nach Tag der Ausgabe; stimmt mit den Ausgaben des ideellen Bereichs in der Jahresrechnung (K6) überein. Laufende Projekte zählen mit, was bisher ausgegeben ist.',
    /** @param {number} jahr */
    projekteTitel: jahr => `Projekte ${jahr}`,
    keine: 'Keine Projekte in diesem Jahr.',
    spalten: { projekt: 'Projekt', ausgegeben: 'ausgegeben', stand: 'Stand' },
    /** @param {string} kat @param {string} herkunft */
    unter: (kat, herkunft) => `${kat} · ${herkunft}`,
    hinweis: 'Für den Jahresbericht des Vorstands an die Mitgliederversammlung (§ 7 Abs. 2, § 9). Die Druckansicht enthält die Kurzberichte der abgerechneten Projekte.',
    druck: {
      /** @param {number} jahr */
      titel: jahr => `Mittelverwendung ${jahr}`,
      /** @param {string} stand */
      unterzeile: stand => `Verwendung der Mittel für die Kita Sternschnuppe nach § 2 der Satzung · Stand ${stand} · laufende Projekte mit dem bisher Ausgegebenen`,
      nachArt: 'Nach Art der Förderung (§ 2 Abs. 2 und 3)',
      projekte: 'Projekte',
      /** @param {string} budget @param {string} aus @param {boolean} fertig */
      zahlen: (budget, aus, fertig) => `beschlossen ${budget} · ${fertig ? 'verwendet' : 'bisher'} ${aus}`,
      herkunft: { kita: 'Wunsch der Kita', verein: 'Vorschlag aus dem Verein' },
      /** @param {string} datum @param {boolean} umlauf */
      beschluss: (datum, umlauf) => `${umlauf ? 'Umlaufbeschluss' : 'Beschluss'} ${datum}`,
      /** @param {string} datum */
      umgesetzt: datum => `umgesetzt ${datum}`,
      /** @param {string} datum */
      abgerechnet: datum => `abgerechnet ${datum}`,
      inUmsetzung: 'in Umsetzung',
      bestaetigungFehlt: 'Bestätigung des Trägers ausstehend',
      /** @param {string} datum */
      fuss: datum => `Abgelehnte und zurückgezogene Wünsche sind nicht aufgeführt. Erstellt mit der Vereinsverwaltung am ${datum}.`,
      vorsitz: 'Vorsitz',
      kassenwart: 'Kassenwart',
      hinweis: 'Seite A4 über den Druckdialog des Browsers drucken oder als PDF speichern.',
    },
  },
  projekte: {
    laedt: 'Projekte werden geladen …',
    ladeFehler: 'Die Projekte konnten nicht geladen werden. Bitte später erneut versuchen.',
    pfad: 'Projekte',
    inUmsetzung: 'in Umsetzung',
    kacheln: {
      laufend: 'In Umsetzung',
      /** @param {string} budget @param {string} aus */
      laufendText: (budget, aus) => `Budget ${budget} · ausgegeben ${aus}`,
      /** @param {number} jahr */
      abgerechnet: jahr => `Abgerechnet ${jahr}`,
      /** @param {number} n @param {string} frei */
      abgerechnetText: (n, frei) => `${n === 1 ? '1 Projekt' : `${n} Projekte`} · ${frei} wieder frei`,
    },
    filter: { laufend: 'Laufend', abgerechnet: 'Abgerechnet', alle: 'Alle' },
    spalten: { projekt: 'Projekt', kategorie: 'Kategorie', beschluss: 'Beschluss', budget: 'Budget', ausgegeben: 'ausgegeben', rest: 'Rest', stand: 'Stand' },
    /** @param {number} n */
    ausgaben: n => (n === 1 ? '1 Ausgabe' : `${n} Ausgaben`),
    mitBindung: 'Zweckbindung',
    /** @param {string} datum */
    abgerechnetAm: datum => `abgerechnet ${datum}`,
    /** @param {number} ja @param {number} nein */
    sitzung: (ja, nein) => `Sitzung · ${ja} : ${nein}`,
    umlauf: 'Umlauf · alle',
    /** @param {number} n */
    erhoehungen: n => (n === 1 ? '+ 1 Erhöhung' : `+ ${n} Erhöhungen`),
    bestaetigungFehlt: 'Bestätigung des Trägers fehlt',
    summe: { laufend: 'Laufende Projekte', abgerechnet: 'Abgerechnete Projekte', alle: 'Summe' },
    /** @param {string} aus @param {string} bud */
    vonBudget: (aus, bud) => `${aus} von ${bud}`,
    keine: 'Keine Projekte in dieser Auswahl.',
    hinweis: 'Ein Projekt entsteht mit dem Beschluss über einen Förderwunsch; der beschlossene Betrag ist das Budget (Obergrenze). Ausgaben bucht der Kassenwart in der Kasse und ordnet sie hier oder beim Buchen zu.',
    mobilHinweis: 'Zuordnen und abrechnen am Computer.',
    nurLesen: 'Projekte pflegt der Vorstand; zuordnen, Geld binden und abrechnen der Kassenwart (F57).',
    detail: {
      unbekannt: 'Dieses Projekt gibt es nicht (mehr).',
      umgesetzt: 'Umgesetzt …',
      umgesetztKorrigieren: 'Umsetzung korrigieren …',
      erhoehung: 'Erhöhung eintragen …',
      binden: 'Geld binden …',
      abrechnen: 'Abrechnen …',
      zuruecknehmen: 'Abrechnung zurücknehmen …',
      korrigieren: 'Beschluss korrigieren …',
      zuordnen: 'Ausgabe zuordnen …',
      ablauf: 'Ablauf',
      schritte: { eingereicht: 'eingereicht', beschlossen: 'beschlossen', laeuft: 'in Umsetzung', umgesetzt: 'umgesetzt', abgerechnet: 'abgerechnet' },
      datumMelden: 'Datum melden',
      mitBericht: 'mit Bericht',
      budget: 'Budget',
      beschlossen: 'beschlossen',
      mitErhoehung: 'mit Erhöhung',
      ausgegeben: 'ausgegeben',
      rest: 'Rest',
      /** @param {string} rest */
      bindung: rest => ` – Rest ${rest} gebunden (Kasse → Zweckbindungen)`,
      zweckbindung: 'Zweckbindung',
      bindungAufgeloest: ' – aufgelöst',
      keineBindung: 'Kein Geld gebunden. „Geld binden“ legt eine Zweckbindung über den Rest an, damit es nicht anderweitig ausgegeben wird.',
      ausgabenTitel: 'Ausgaben',
      buchung: 'Buchung',
      empfaenger: 'Empfänger / Text',
      betrag: 'Betrag',
      /** @param {string} gesamt */
      vonGesamt: gesamt => `von ${gesamt}`,
      loesen: 'Lösen',
      /** @param {string} nr */
      loesenLabel: nr => `Zuordnung von Buchung ${nr} lösen`,
      summe: 'Summe',
      keineAusgaben: 'Noch keine Ausgaben zugeordnet.',
      ausgabenHinweis: 'Zuordnen und lösen: Kassenwart. Ausgaben mit Beleg an der Buchung (K3).',
      beschlussTitel: 'Beschluss',
      /** @param {string} geschaetzt */
      geschaetzt: geschaetzt => ` (geschätzt ${geschaetzt})`,
      erhoehungenTitel: 'Erhöhungen',
      /** @param {string} betrag @param {string} wie */
      erhoehungText: (betrag, wie) => `+ ${betrag} · ${wie}`,
      erhoehungLoeschen: 'Löschen',
      /** @param {string} datum */
      erhoehungLoeschenLabel: datum => `Erhöhung vom ${datum} löschen`,
      beschreibung: 'Beschreibung',
      umgesetztTitel: 'Umgesetzt',
      abrechnungTitel: 'Abrechnung',
      /** @param {string} datum @param {string} wer */
      amVon: (datum, wer) => (wer ? `${datum} von ${wer}` : datum),
      /** @param {string} datum @param {string} grund */
      zurueckgenommen: (datum, grund) => `Abrechnung am ${datum} zurückgenommen: ${grund}`,
      pruefTitel: 'Vor dem Abrechnen',
      /** @param {string} datum */
      pUmgesetzt: datum => `umgesetzt gemeldet am ${datum}`,
      pNichtUmgesetzt: 'noch nicht als umgesetzt gemeldet',
      /** @param {number} n */
      pBelege: n => (n === 0 ? 'keine Ausgaben zugeordnet – der Kurzbericht erklärt es' : `${n === 1 ? '1 Ausgabe' : `${n} Ausgaben`} zugeordnet, alle mit Beleg`),
      pBelegeFehlen: 'Beleg fehlt an mindestens einer Ausgabe – an der Buchung nachreichen',
      pBestaetigung: 'Verwendungsbestätigung des Trägers liegt vor',
      pBestaetigungFehlt: 'Verwendungsbestätigung des Trägers – noch nicht hochgeladen',
      pBindung: 'offene Zweckbindung wird aufgelöst (Zweck erfüllt)',
      pKeineBindung: 'keine offene Zweckbindung – nichts aufzulösen',
      weiterleitungFehlt: 'Zum Abrechnen fehlt die Verwendungsbestätigung des Trägers.',
      weiterleitungText: 'Weitergeleitete Mittel muss der Träger für steuerbegünstigte Zwecke der Kita verwenden (§ 2 Abs. 2 a der Satzung, § 58 Nr. 1 AO). Die Bestätigung als Beleg an der Buchung der Weiterleitung hochladen. Wortlaut und Nachweis klärt der Vorstand mit dem Steuerberater (F56).',
      zurBuchung: 'zur Buchung',
      nachreichen: 'Beleg nachreichen …',
    },
    buchen: {
      feld: 'für Projekt',
      keins: 'kein Projekt',
      /** @param {string} titel @param {string} rest */
      option: (titel, rest) => `${titel} – Rest ${rest}`,
      hilfe: 'ordnet die Ausgabe nach dem Buchen dem Projekt zu (höchstens der Rest des Budgets); eine Zweckbindung des Projekts wird zuerst verwendet',
      teilweise: 'Gebucht – die Zuordnung zum Projekt hat nicht geklappt. Bitte im Projekt zuordnen.',
    },
    zuordnenDialog: {
      titel: 'Ausgabe zuordnen',
      knopf: 'Zuordnen',
      projekt: 'Projekt',
      /** @param {string} titel @param {string} rest */
      projektText: (titel, rest) => `${titel} – Rest ${rest}`,
      ausgabe: 'Ausgabe',
      waehlen: 'bitte wählen',
      /** @param {string} nr @param {string} datum @param {string} wer @param {string} offen @param {string} text */
      option: (nr, datum, wer, offen, text) => [nr, datum, wer, offen, text].filter(Boolean).join(' · '),
      ausgabeHilfe: 'Ausgaben im ideellen Bereich oder Zweckbetrieb ab dem Beschluss, noch nicht ganz zugeordnet; auch Auslagenersatz',
      keine: 'Keine passende Ausgabe: Ausgaben ab dem Beschluss im ideellen Bereich oder Zweckbetrieb, die noch keinem Projekt ganz zugeordnet sind. Erst in der Kasse buchen.',
      laedt: 'Ausgaben werden geladen …',
      betrag: 'Betrag',
      betragHilfe: 'auch ein Teil der Ausgabe',
      fehler: {
        betrag: 'Bitte einen Betrag über 0 angeben, z. B. 58,40.',
        /** @param {string} offen */
        ausgabe_rest: offen => `Höchstens ${offen} – der Rest der Ausgabe ist schon zugeordnet.`,
        /** @param {string} mehr */
        budget: mehr => `Das sind ${mehr} mehr als der Rest des Budgets.`,
        ausgabe: 'Bitte eine Ausgabe wählen.',
      },
      ueberTitel: 'Budget überschritten.',
      /** @param {string} rest */
      ueberText: rest => `Mehr als beschlossen geht nur mit einem neuen Beschluss des Vorstands (Erhöhung, § 7 Abs. 5 bzw. 7). Entweder nur ${rest} zuordnen – der Rest der Ausgabe bleibt ohne Projekt – oder zuerst die Erhöhung eintragen.`,
      /** @param {string} rest */
      nurRest: rest => `Nur ${rest} zuordnen`,
      erhoehung: 'Erhöhung eintragen …',
      gespeichert: 'Die Ausgabe ist zugeordnet.',
    },
    loesenDialog: {
      titel: 'Zuordnung lösen',
      knopf: 'Lösen',
      grund: 'Grund',
      hilfe: 'höchstens 200 Zeichen, z. B. „falsches Projekt“. Die Buchung bleibt; eine Verwendung aus der Zweckbindung wird mit gelöst.',
      gespeichert: 'Die Zuordnung ist gelöst.',
    },
    umgesetztDialog: {
      titel: 'Umgesetzt melden',
      titelKorrektur: 'Umsetzung korrigieren',
      knopf: 'Speichern',
      datum: 'Umgesetzt am',
      text: 'Was wurde umgesetzt?',
      textHilfe: 'optional, höchstens 200 Zeichen – keine Namen oder Angaben über einzelne Kinder',
      fehler: {
        datum: { fehlt: 'Bitte das Datum angeben.', format: 'Bitte ein gültiges Datum angeben.', zukunft: 'Das Datum liegt in der Zukunft.', frueh: 'Das Datum liegt vor dem Beschluss.' },
        text: { lang: 'Höchstens 200 Zeichen.', format: 'Bitte ohne Steuerzeichen.' },
      },
      gespeichert: 'Die Umsetzung ist eingetragen.',
    },
    erhoehungDialog: {
      titel: 'Erhöhung eintragen',
      knopf: 'Erhöhung eintragen',
      betrag: 'Zusätzlicher Betrag',
      /** @param {string} budget */
      betragHilfe: budget => `Budget bisher ${budget}`,
      datum: 'Beschluss am',
      /** @param {string} neu */
      neuesBudget: neu => `Neues Budget: ${neu}`,
      info: 'Mehr als beschlossen nur mit eigenem Beschluss des Vorstands: Sitzung mit einfacher Mehrheit (§ 7 Abs. 5) oder Umlauf, wenn alle zustimmen (§ 7 Abs. 7). Löschen lässt sich eine Erhöhung nur als Fehleingabe, solange das Budget die Ausgaben deckt.',
      fehler: {
        datum: { fehlt: 'Bitte das Datum angeben.', format: 'Bitte ein gültiges Datum angeben.', zukunft: 'Der Beschluss liegt in der Zukunft.', frueh: 'Der Beschluss liegt vor dem Beschluss über den Wunsch.' },
        betrag: { fehlt: 'Bitte den Betrag angeben.', format: 'Bitte einen Betrag über 0 angeben, z. B. 100,00.' },
        fundstelle: { format: 'Höchstens 200 Zeichen, ohne Steuerzeichen.' },
      },
      gespeichert: 'Die Erhöhung ist eingetragen.',
    },
    erhoehungLoeschenDialog: {
      titel: 'Erhöhung löschen',
      knopf: 'Löschen',
      text: 'Nur für Fehleingaben: Das Budget sinkt um diesen Betrag; das geht nur, solange es die zugeordneten Ausgaben deckt. Das Änderungsprotokoll bleibt.',
      gespeichert: 'Die Erhöhung ist gelöscht.',
    },
    bindenDialog: {
      titel: 'Geld binden',
      knopf: 'Binden',
      /** @param {string} betrag */
      text: betrag => `Legt eine Zweckbindung über ${betrag} an (beschlossener Betrag minus bisher ausgegeben). Zugeordnete Ausgaben werden zuerst aus ihr bezahlt; beim Abrechnen wird sie aufgelöst und der Rest wieder frei.`,
      /** @param {string} frei */
      ueberFrei: frei => `Frei verfügbar sind nur ${frei}. Binden geht trotzdem – das Geld fehlt dann an anderer Stelle.`,
      gespeichert: 'Das Geld ist gebunden.',
    },
    abrechnenDialog: {
      titel: 'Projekt abrechnen',
      knopf: 'Abrechnen',
      budget: 'Budget',
      ausgegeben: 'ausgegeben',
      frei: 'wird frei',
      datum: 'Abgerechnet am',
      bericht: 'Kurzbericht',
      berichtHilfe: 'erscheint in der Mittelverwendung für den Jahresbericht – keine Namen oder Angaben über einzelne Kinder',
      info: 'Nach dem Abrechnen lassen sich keine Ausgaben mehr zuordnen. Zurücknehmen kann ein anderes Vorstandsmitglied mit Grund, solange das Geschäftsjahr nicht abgeschlossen ist.',
      fehler: {
        datum: { fehlt: 'Bitte das Datum angeben.', format: 'Bitte ein gültiges Datum angeben.', zukunft: 'Das Datum liegt in der Zukunft.', frueh: 'Das Datum liegt vor der Umsetzung.' },
        bericht: { fehlt: 'Bitte einen kurzen Bericht schreiben.', lang: 'Höchstens 1000 Zeichen.', format: 'Bitte ohne Steuerzeichen.' },
      },
      gespeichert: 'Das Projekt ist abgerechnet.',
    },
    zuruecknehmenDialog: {
      titel: 'Abrechnung zurücknehmen',
      knopf: 'Zurücknehmen',
      grund: 'Grund',
      hilfe: 'höchstens 200 Zeichen, z. B. „Rechnung kam nachträglich“. Das Projekt ist danach wieder umgesetzt; eine aufgelöste Zweckbindung bleibt aufgelöst.',
      gespeichert: 'Die Abrechnung ist zurückgenommen.',
    },
  },
  beitraege: {
    titel: 'Beiträge',
    pfad: 'Verein',
    laedt: 'Beiträge werden geladen …',
    ladeFehler: 'Die Beiträge konnten nicht geladen werden. Bitte später erneut versuchen.',
    monate: ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'],
    monateKurz: ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'],
    /** @param {string} m Monatsname @param {string} j Jahr */
    lauf: (m, j) => `Beitragslauf ${m} ${j}`,
    mindest: 'Mindestbeitrag je Beitragsjahr',
    /** @param {string} d */
    mindestSeit: d => `gilt seit ${d} · Beschluss der MV, § 5 Abs. 2`,
    mindestSatzung: 'laut Satzung § 5 Abs. 1',
    neuerBeschluss: 'Neuer Beschluss der MV',
    naechstesJahr: 'Einzüge in den nächsten 12 Monaten',
    /** @param {number} n */
    mitglieder: n => `${n} ${n === 1 ? 'Beitrag' : 'Beiträge'}`,
    nachlass: 'Ermäßigt bzw. erlassen',
    nachlassText: 'im laufenden Beitragsjahr · § 4 Abs. 9',
    einzuege: 'Einzüge je Monat',
    einzuegeZusatz: 'nächste 12 Monate · Anzahl und Summe',
    erklaerung: 'Beitragsjahr = zwölf Monate ab dem Beitrittsmonat (Konzept Kap. 9 Nr. 6); fällig im Voraus (§ 5 Abs. 3). Ein verschobener Einzugsmonat gilt als Stundung (F23).',
    /** @param {number} n */
    nachholen: n => `${n} ${n === 1 ? 'Beitragsjahr ist' : 'Beitragsjahre sind'} schon fällig, aber noch nicht festgestellt – im Beitragslauf des laufenden Monats nachholen.`,
    liste: 'Beiträge der Mitglieder',
    spalten: { name: 'Mitglied', betrag: 'Beitrag je Jahr', monat: 'Einzugsmonat', jahr: 'Beitragsjahr', hinweis: 'Hinweis' },
    nichtFestgelegt: 'nicht festgelegt',
    /** @param {string} b */
    statt: b => `statt ${b}`,
    hinweise: {
      gestundet: 'Einzug verschoben', ermaessigt: 'ermäßigt (§ 4 Abs. 9)', erlass: 'erlassen (§ 4 Abs. 9)', 'nicht-festgelegt': 'Beitrag fehlt',
      endet: 'Mitgliedschaft endet', mindestbeitrag: 'unter Mindestbeitrag', nachholen: 'nachholen',
    },
    /** @param {string} d */
    gekuendigt: d => `gekündigt zum ${d}`,
    keine: 'Noch keine Mitglieder.',
    laufInfo: 'Alle Mitglieder, deren Beitrag in diesem Monat eingezogen wird (§ 5 Abs. 3). Die Sollstellung legt die Beträge fest; Zahlungen unter „Zahlungen“, die SEPA-Lastschrift darunter (nur Kassenwart).',
    laufSpalten: { name: 'Mitglied', jahr: 'Beitragsjahr', faellig: 'Fällig', soll: 'Soll', hinweis: 'Hinweis' },
    /** @param {string} f @param {string} e */
    gestundetBis: (f, e) => `${f} · Einzug ${e}`,
    /** @param {number} n */
    summe: n => `${n} ${n === 1 ? 'Beitrag' : 'Beiträge'}`,
    laufLeer: 'In diesem Monat ist kein Beitrag einzuziehen.',
    laufErledigt: 'Alle Beiträge dieses Monats sind festgestellt.',
    laufNicht: 'Nicht dabei: Mitglieder, deren Mitgliedschaft bei Fälligkeit endet oder noch nicht wirksam ist, und schon festgestellte Beiträge.',
    /** @param {number} n */
    schonAngelegt: n => `${n} ${n === 1 ? 'Beitrag ist' : 'Beiträge sind'} für diesen Monat schon festgestellt.`,
    zukunft: 'Sollstellung erst ab Beginn des Beitragsjahres möglich.',
    drucken: 'Liste drucken',
    /** @param {string} m */
    anlegen: m => `Sollstellung für ${m} anlegen`,
    legtAn: 'Wird angelegt …',
    /** @param {number} n */
    angelegt: n => `${n} ${n === 1 ? 'Sollstellung' : 'Sollstellungen'} angelegt.`,
    /** @type {Record<string, string>} */
    fehler: {
      recht: 'Keine Berechtigung (Kassenwart, Vorsitz, stellv. Vorsitz oder Administrator; nie für sich selbst).',
      pruefung: 'Die Angaben passen nicht zu den Regeln (Satzung § 4 Abs. 9, § 5). Bitte prüfen.',
      doppelt: 'Schon vorhanden – bitte die Seite neu laden.',
      fehler: 'Speichern fehlgeschlagen. Bitte später erneut versuchen.',
    },
    zurueck: 'Beiträge',
    /** Am Mitglied */
    box: 'Beitrag',
    gewaehlt: 'Gewählter Beitrag',
    jeJahr: 'je Beitragsjahr',
    /** @param {string} d */
    lautAntrag: d => `laut Antrag vom ${d}`,
    /** @param {string} m */
    mindestStatt: m => `nicht festgelegt – es gilt der Mindestbeitrag (${m})`,
    ermaessigung: 'Ermäßigung',
    keine2: 'keine',
    /** @param {string} b @param {string} j @param {string} d */
    ermaessigtAuf: (b, j, d) => `auf ${b} für das Beitragsjahr ${j} · Beschluss des Vorstands vom ${d}`,
    /** @param {string} j @param {string} d */
    erlassen: (j, d) => `erlassen für das Beitragsjahr ${j} · Beschluss des Vorstands vom ${d}`,
    einzugsmonat: 'Einzugsmonat',
    beitrittsmonat: '(Beitrittsmonat)',
    beitragsjahr: 'Beitragsjahr',
    /** @param {number} nr */
    nr: nr => `(${nr}.)`,
    naechste: 'Nächste Fälligkeit',
    beitragAendern: 'Beitrag ändern',
    nachlassKnopf: 'Ermäßigung / Erlass',
    eigenes: 'Den eigenen Beitrag pflegt ein anderes Vorstandsmitglied.',
    keinMitglied: 'Beiträge gibt es erst ab der Aushändigung der Aufnahmebestätigung.',
    dialog: {
      beitrag: 'Beitrag ändern',
      betrag: 'Beitrag je Beitragsjahr',
      /** @param {string} m */
      betragHilfe: m => `mindestens ${m} (§ 5 Abs. 1–2), sonst frei`,
      monat: 'Einzugsmonat',
      /** @param {string} m */
      monatHilfe: m => `Beitrittsmonat: ${m}`,
      /** @param {string} m @param {string} b */
      stundung: (m, b) => `Einzug im ${m} statt ${b}: Der Beitrag ist zu Beginn des Beitragsjahres fällig und wird bis zum Einzug gestundet (F23); Rückstand erst danach. Gut, um Monate mit vielen Buchungen zu entlasten.`,
      gilt: 'Gilt für alle Beitragsjahre, deren Beitrag noch nicht festgestellt ist; eine angelegte Sollstellung bleibt.',
      betragUngueltig: 'Bitte einen Betrag in Euro angeben, z. B. 24 oder 24,50.',
      zuVieleStimmen: 'Höchstens vier Stimmen – der Vorstand hat vier Mitglieder (§ 7 Abs. 1).',
      /** @param {string} m */
      unterMindest: m => `Mindestens ${m} (§ 5 Abs. 1–2).`,
      nachlass: 'Ermäßigung oder Erlass',
      arten: { ermaessigung: 'Ermäßigung', erlass: 'Erlass (0,00 €)' },
      ermaessigt: 'Ermäßigter Beitrag',
      ermaessigtHilfe: 'auch unter dem Mindestbeitrag (F24)',
      fuerJahr: 'Für das Beitragsjahr',
      beschlussAm: 'Beschluss des Vorstands am',
      antragAm: 'Antrag vom',
      ja: 'Ja-Stimmen',
      nein: 'Nein-Stimmen',
      stich: 'Bei Stimmengleichheit: Vorsitz (bzw. Stellvertretung) hat mit Ja gestimmt',
      /** @param {number} j @param {number} n */
      beschlossen: (j, n) => `Beschlossen (${j} : ${n} gültige Stimmen, § 7 Abs. 5).`,
      nichtBeschlossen: 'Kein Beschluss: einfache Mehrheit der gültigen Stimmen nötig; bei Gleichheit entscheidet der Vorsitz (§ 7 Abs. 5).',
      taetigkeit: 'Gemeinnützige Arbeit (kurz)',
      taetigkeitHilfe: 'Nur die Tätigkeit für den Verein, höchstens 100 Zeichen – keine Angaben zu Einkommen, Gesundheit o. Ä.',
      nachlassText: 'Nur auf Antrag und wenn das Mitglied den Verein durch gemeinnützige Arbeit fördert (§ 4 Abs. 9). Nur ordnungsgemäß gefasste Beschlüsse eintragen.',
      mindest: 'Mindestbeitrag – Beschluss der Mitgliederversammlung',
      neu: 'Neuer Mindestbeitrag',
      giltAb: 'Gilt ab',
      mvAm: 'Beschluss der MV am',
      anwesende: 'Anwesende Personen',
      anwesendeHilfe: 'Mitglieder bzw. deren Vertretung – Gäste zählen nicht (F27)',
      /** @param {number} j @param {number} a @param {number} noetig */
      zweiDrittel: (j, a, noetig) => `Zweidrittelmehrheit der anwesenden Personen erreicht (${j} von ${a}; nötig ${noetig}, § 5 Abs. 2).`,
      /** @param {number} j @param {number} a @param {number} noetig */
      keineZweiDrittel: (j, a, noetig) => `Keine Zweidrittelmehrheit (${j} von ${a}; nötig ${noetig}, § 5 Abs. 2).`,
      mindestText: 'Maßgeblich ist der Mindestbeitrag zu Beginn des jeweiligen Beitragsjahres; schon festgestellte Beitragsjahre bleiben. Die MV kann ihn auch unter 12,00 € festsetzen (F27).',
      abbrechen: 'Abbrechen',
      speichern: 'Speichern',
      eintragen: 'Eintragen',
      beschlussEintragen: 'Beschluss eintragen',
    },
  },

  /** Öffentliches Formular „Mitglied werden“ (M6b, Mockup M6, ADR 0012) */
  beitreten: {
    titel: 'Mitglied werden',
    ort: 'Wildeshausen',
    schonMitglied: 'Schon Mitglied? Anmelden',
    einleitung: 'Mit diesem Formular beantragen Sie die Mitgliedschaft im Förderverein Sternschnuppe Wildeshausen. Über die Aufnahme entscheidet der Vorstand; wirksam wird sie mit der schriftlichen Aufnahmebestätigung (Satzung § 4 Abs. 1–2).',
    als: 'Ich beantrage die Mitgliedschaft als',
    arten: { natuerlich: 'Person', juristisch: 'Organisation (z. B. Firma, Verein)' },
    person: 'Person',
    organisation: 'Organisation',
    organisationName: 'Name der Organisation',
    ansprechperson: 'Ansprechperson',
    volljaehrig: 'Ich bin volljährig',
    volljaehrigZusatz: '(18 Jahre oder älter).',
    minderjaehrig: 'Minderjährige stellen den Antrag bitte auf Papier mit Unterschrift der Eltern.',
    kontakt: 'Anschrift und Kontakt',
    emailHilfe: 'Für Rückfragen und Einladungen zur Mitgliederversammlung.',
    erklaerungen: 'Erklärungen',
    satzungVor: 'Ich möchte die Ziele des Vereins fördern und erkenne die ',
    satzungLink: 'Satzung',
    satzungNach: ' an.',
    datenschutzVor: 'Ich habe die ',
    datenschutzLink: 'Datenschutzhinweise für Mitglieder',
    datenschutzNach: ' zur Kenntnis genommen.',
    beitragTitel: 'Mitgliedsbeitrag',
    beitragLabel: 'Mein Beitrag je Beitragsjahr',
    /** @param {string} m */
    beitragHilfe: m => `Mindestens ${m} (Satzung § 5 Abs. 1–2), darüber hinaus frei wählbar.`,
    beitragHilfeOhne: 'Mindestens der Mindestbeitrag laut Satzung (§ 5 Abs. 1–2), darüber hinaus frei wählbar.',
    beitragText: 'Das Beitragsjahr beginnt mit dem Monat Ihrer Aufnahme; der Beitrag ist jeweils im Voraus für das Beitragsjahr fällig (§ 5 Abs. 3). Wer den Verein durch gemeinnützige Arbeit fördert, kann eine Ermäßigung beantragen (§ 4 Abs. 9).',
    /** @param {string} m */
    beitragZuNiedrig: m => `Mindestens ${m} je Beitragsjahr (§ 5 Abs. 1–2).`,
    beitragZuNiedrigOhne: 'Der Beitrag liegt unter dem Mindestbeitrag (§ 5 Abs. 1–2).',
    hinweis: 'Ihre Angaben sieht nur der Vorstand; bei Ablehnung löschen wir sie nach 6 Monaten. Eine Bestätigungs-Mail gibt es nicht.',
    // Online-Mandat (B5c, Mockup B5 S11/S12, ADR 0017) – bei Änderung des Mandatstexts die Fassung erhöhen (auch in der Edge Function und der Datenbank)
    mandatFassung: 1,
    lastschriftTitel: 'SEPA-Lastschrift',
    lastschriftPflicht: 'Online beantragte Mitgliedschaften zahlen den Beitrag per Lastschrift. Lieber überweisen oder das Konto gehört einer anderen Person? Dann bitte den Antrag auf Papier stellen (fv.sternschnuppe@web.de).',
    kontoinhaber: 'Kontoinhaber/in',
    kontoinhaberHilfe: 'vorbelegt mit Ihrem Namen',
    iban: 'IBAN',
    ibanHilfe: 'wird auf die Prüfziffer geprüft',
    mandatText: {
      kopf: 'SEPA-Lastschriftmandat',
      /** @param {string} glaeubiger */
      angaben: glaeubiger => `Zahlungsempfänger: Förderverein Sternschnuppe Wildeshausen · Gläubiger-ID ${glaeubiger} · Mandatsreferenz: teilen wir mit der Aufnahmebestätigung mit`,
      glaeubigerOhne: 'wird mit der Aufnahmebestätigung mitgeteilt',
      ermaechtigung: 'Ich ermächtige den Förderverein Sternschnuppe Wildeshausen, Zahlungen von meinem Konto mittels Lastschrift einzuziehen. Zugleich weise ich mein Kreditinstitut an, die vom Förderverein auf mein Konto gezogenen Lastschriften einzulösen.',
      erstattung: 'Hinweis: Ich kann innerhalb von acht Wochen, beginnend mit dem Belastungsdatum, die Erstattung des belasteten Betrages verlangen. Es gelten dabei die mit meinem Kreditinstitut vereinbarten Bedingungen.',
    },
    mandatVor: 'Ich erteile dieses ',
    mandatFett: 'SEPA-Lastschriftmandat',
    mandatNach: ' für meinen Mitgliedsbeitrag und bin Kontoinhaber/in bzw. berechtigt, über das Konto zu verfügen.',
    mandatGilt: 'Das Mandat gilt erst, wenn Sie Mitglied werden. Mit der Aufnahmebestätigung erhalten Sie Mandatsreferenz, Betrag und Termin des ersten Einzugs (Vorabinformation). Bei Ablehnung löschen wir die Bankverbindung mit dem Antrag.',
    falle: 'Dieses Feld bitte leer lassen',
    absenden: 'Antrag absenden',
    sendet: 'Wird gesendet …',
    pruefen: 'Bitte prüfen:',
    /** @type {Record<string, string>} */
    fehler: {
      vorname: 'Vorname fehlt.', nachname: 'Nachname fehlt.', organisation: 'Name der Organisation fehlt.', strasse: 'Straße fehlt.',
      plz: 'PLZ hat fünf Ziffern.', ort: 'Ort fehlt.', email: 'Bitte eine gültige E-Mail-Adresse angeben.', telefon: 'Telefon: nur Ziffern, Leerzeichen und + ( ) / -.',
      volljaehrig: 'Online nur für Volljährige – Minderjährige bitte auf Papier.', satzung: 'Bitte die Satzung anerkennen.',
      datenschutzhinweis: 'Bitte die Datenschutzhinweise bestätigen.', datenschutz: 'Bitte die Datenschutzhinweise bestätigen.',
      art: 'Bitte die Art auswählen.', ansprechperson: 'Ansprechperson ist zu lang.',
      antrag_beitrag: 'Bitte den Beitrag in Euro angeben, z. B. 24 oder 24,50 (höchstens 10.000 €).',
      kontoinhaber: 'Bitte den Kontoinhaber angeben (höchstens 70 Zeichen).',
      iban: 'Die IBAN stimmt nicht (Prüfziffer, nur SEPA-Raum) – bitte Zahlendreher prüfen.',
      mandat: 'Bitte das Mandat bestätigen – ohne Lastschrift bitte den Antrag auf Papier stellen.',
      mandat_fassung: 'Das Formular ist veraltet – bitte die Seite neu laden.',
    },
    zuViele: 'Gerade sind zu viele Anträge eingegangen.',
    zuVieleText: 'Bitte versuchen Sie es in einer Stunde erneut oder schreiben Sie an fv.sternschnuppe@web.de. Ihre Eingaben bleiben auf dieser Seite erhalten.',
    nichtGesendet: 'Der Antrag konnte nicht gesendet werden.',
    nichtGesendetText: 'Bitte später erneut versuchen oder an fv.sternschnuppe@web.de schreiben.',
    ohneDatenbank: 'Vorschau ohne Datenbank – der Antrag wird nicht gespeichert.',
    gesendetTitel: 'Vielen Dank – Ihr Antrag ist eingegangen',
    gesendetText: 'Der Vorstand entscheidet über die Aufnahme (Satzung § 4 Abs. 2). So geht es weiter:',
    schritte: [
      'Der Vorstand prüft Ihren Antrag, in der Regel bei der nächsten Vorstandssitzung.',
      'Bei Annahme erhalten Sie die schriftliche Aufnahmebestätigung – damit sind Sie Mitglied.',
      'Mit der Aufnahmebestätigung erhalten Sie Mandatsreferenz und Termin des ersten Einzugs.',
    ],
    /** @param {string} b */
    beitragSchritt: b => `Ihr Beitrag (${b} je Beitragsjahr) ist ab dem Monat der Aufnahme jährlich im Voraus fällig; wir ziehen ihn per Lastschrift ein – Mandatsreferenz und ersten Termin nennt die Aufnahmebestätigung.`,
    fragen: 'Fragen? Schreiben Sie an',
    zumFormular: 'Zum Formular',
    datenschutzTitel: 'Datenschutzhinweise für Mitglieder',
    /** Datenschutzhinweise (Art. 13 DSGVO): Online-Fassung von docs/datenschutz/datenschutzhinweise-mitglieder.md */
    /** @type {{ titel: string, absaetze: string[] }[]} */
    hinweise: [
      { titel: 'Verantwortlich', absaetze: ['Förderverein Sternschnuppe Wildeshausen, Heidloge 16, 27793 Wildeshausen, E-Mail fv.sternschnuppe@web.de, vertreten durch den Vorstand nach § 26 BGB (Vorsitz und stellvertretender Vorsitz).'] },
      { titel: 'Welche Daten und wofür', absaetze: ['Wir verarbeiten die Angaben aus Ihrem Antrag (Name bzw. Organisation, bei Organisationen die Ansprechperson, Anschrift, E-Mail-Adresse, Telefon, „volljährig ja/nein“ für das Stimmrecht nach § 4 Abs. 7 – kein Geburtsdatum –, Eingang des Antrags, gewählter Beitrag je Beitragsjahr, Bestätigung von Satzung und Datenschutzhinweisen, das SEPA-Lastschriftmandat mit Kontoinhaber, IBAN und Zeitpunkt der Erteilung) und als Mitglied Angaben zu Beitrag, Spenden und Ämtern. Zweck ist die Entscheidung über die Aufnahme und die Verwaltung der Mitgliedschaft (Satzung §§ 4, 5, 8, 11). Über Kinder speichern wir keine Daten.'] },
      { titel: 'Online-Formular', absaetze: ['Zum Schutz vor Missbrauch speichern wir statt Ihrer IP-Adresse nur einen pseudonymisierten Prüfwert (Hash) und löschen ihn nach 24 Stunden, spätestens beim nächsten Aufruf des Formulars (Art. 6 Abs. 1 lit. f DSGVO). Unser Dienstleister Supabase protokolliert Aufrufe technisch und löscht diese Protokolle nach wenigen Tagen. Eine Bestätigungs-Mail gibt es nicht. Online ist die E-Mail-Adresse erforderlich. Der Vorstand prüft die Angaben spätestens bei der Aushändigung der Aufnahmebestätigung; Anträge im Namen anderer Personen und offensichtlicher Missbrauch werden sofort gelöscht.'] },
      { titel: 'Lastschrift', absaetze: ['Ihre Bankverbindung verwenden wir nur für den Einzug des Mitgliedsbeitrags. Vollständig sieht sie nur der Kassenwart; andere Vorstandsmitglieder sehen sie gekürzt. Wir geben sie nur mit dem Einzug an unsere Bank weiter. Gespeichert bleibt sie bis 14 Monate nach dem letzten Einzug bzw. dem Ende des Mandats (Frist für Rückfragen zu Lastschriften), bei Ablehnung des Antrags wird sie mit diesem gelöscht. Sie können das Mandat jederzeit widerrufen.'] },
      { titel: 'Rechtsgrundlage', absaetze: ['Art. 6 Abs. 1 lit. b DSGVO (Antrag und Mitgliedschaft); für den Schutz des Online-Formulars Art. 6 Abs. 1 lit. f DSGVO (berechtigtes Interesse); für Buchungen und Zuwendungsbestätigungen Art. 6 Abs. 1 lit. c DSGVO (Aufbewahrungspflichten nach Abgabenordnung).'] },
      { titel: 'Wer Ihre Daten sieht', absaetze: ['Nur die Vorstandsmitglieder, die sie für ihr Amt brauchen, und der technische Administrator der Vereinsverwaltung. Gespeichert werden die Daten bei Supabase, Inc. als Auftragsverarbeiter (Rechenzentrum Frankfurt am Main); für einen möglichen Zugriff aus den USA gelten EU-Standardvertragsklauseln. E-Mails versenden wir über das Vereinspostfach bei WEB.DE (1&1 Mail & Media GmbH). Eine Weitergabe an andere Dritte erfolgt nicht, außer wir sind gesetzlich dazu verpflichtet (z. B. Finanzamt).'] },
      { titel: 'Wie lange', absaetze: ['Wird Ihr Antrag abgelehnt oder ziehen Sie ihn zurück, löschen wir Ihre Angaben nach 6 Monaten; über Anträge ohne Entscheidung entscheiden wir spätestens nach 12 Monaten. Sonst für die Dauer der Mitgliedschaft; danach, soweit gesetzliche Aufbewahrungsfristen bestehen (in der Regel bis zu 10 Jahre für Buchungsbelege), nur noch die dafür nötigen Angaben. Anschließend werden die Daten gelöscht bzw. anonymisiert.'] },
      { titel: 'Ihre Rechte', absaetze: ['Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung, Datenübertragbarkeit und Widerspruch (Art. 15–21 DSGVO, Satzung § 11 Abs. 2). Schreiben Sie dazu an fv.sternschnuppe@web.de. Der Verarbeitung zum Schutz des Formulars (Art. 6 Abs. 1 lit. f DSGVO) können Sie aus Gründen, die sich aus Ihrer besonderen Situation ergeben, jederzeit widersprechen (Art. 21 DSGVO). Sie können sich außerdem bei einer Aufsichtsbehörde beschweren, z. B. beim LfD Niedersachsen, Prinzenstraße 5, 30159 Hannover.'] },
      { titel: 'Organisationen', absaetze: ['Bitte informieren Sie Ihre Ansprechperson darüber, dass wir ihren Namen für die Mitgliedschaft speichern (Art. 14 DSGVO); diese Hinweise gelten für sie entsprechend.'] },
      { titel: 'Pflichtangaben', absaetze: ['Name, Anschrift, die Höhe Ihres Beitrags je Beitragsjahr (§ 5 Abs. 1) und – online – die E-Mail-Adresse und das Lastschriftmandat sind für den Antrag erforderlich; ohne sie ist eine Aufnahme über das Formular nicht möglich. Telefon ist freiwillig.'] },
    ],
    anmelden: 'Noch kein Mitglied?',
    anmeldenLink: 'Jetzt Mitglied werden',
    anmeldenZusatz: ' – Antrag online stellen.',
  },

  /** Gemeinsames der Briefe (Aufnahme- und Kündigungsbestätigung), Druck über den Browser */
  brief: {
    unterzeile: 'Förderverein des Kindergartens Sternschnuppe',
    /** @param {string} name */
    anrede: name => `Guten Tag ${name},`,
    /** @param {string} wer */
    unterschrift: wer => `Für den Vorstand: ${wer}`,
    vorstand: 'Vorstand nach § 26 BGB',
    kontakt: 'Kontakt',
    verein: 'Verein',
    register: 'Vereinsregister: nach Eintragung',
    /** @param {string} ort @param {string} d */
    ortDatum: (ort, d) => `${ort}, ${d}`,
    drucken: 'Drucken',
    hinweis: 'Tipp: Im Druckdialog „Als PDF speichern“ wählen, wenn die Bestätigung per E-Mail gehen soll.',
  },

  rechtliches: {
    zurAnmeldung: 'Zur Anmeldung',
    vereinsEmail: 'fv.sternschnuppe@web.de',
    /** Anschrift, falls die Datenbank nicht erreichbar ist (wie Satzung § 1 und Tabelle verein) */
    anschriftErsatz: ['Heidloge 16', '27793 Wildeshausen'],
    ortErsatz: 'Wildeshausen',
    quelltextUrl: 'https://github.com/fv-sternschnuppe/admin-app',
    impressum: {
      angaben: 'Angaben nach § 5 DDG',
      vertretenDurch: 'Vertreten durch',
      vertretungAllgemein: 'den Vorstand nach § 26 BGB: Vorsitz und stellvertretender Vorsitz, jeweils einzeln vertretungsberechtigt (Satzung § 7)',
      kontakt: 'Kontakt',
      register: 'Registereintrag',
      hinweisTitel: 'Hinweis',
      hinweis: 'Diese Web-App ist die interne Verwaltung des Vereins und nur für den Vorstand bestimmt; öffentlich ist nur das Formular „Mitglied werden“. Der Quelltext ist öffentlich (MIT-Lizenz):',
      quelltext: 'Quelltext auf GitHub',
    },
    datenschutz: {
      stand: 'Stand: 1. Dezember 2026',
      einleitung: 'Diese Web-App ist die interne Verwaltung des Fördervereins und wird vom Vorstand genutzt; öffentlich ist nur das Formular „Mitglied werden“. Hier steht, welche personenbezogenen Daten dabei verarbeitet werden. Für Mitglieder gelten zusätzlich die Datenschutzhinweise in der Beitrittserklärung.',
      verantwortlich: 'Verantwortlich',
      keinDsb: 'Einen Datenschutzbeauftragten muss der Verein nicht benennen, weil weniger als 20 Personen regelmäßig Daten verarbeiten (§ 38 BDSG).',
      /** @type {{ titel: string, absaetze: string[] }[]} */
      abschnitte: [
        {
          titel: 'Aufruf der App',
          absaetze: [
            'Die App wird über GitHub Pages bereitgestellt (GitHub, Inc., USA). Beim Aufruf verarbeitet GitHub technisch notwendige Daten wie IP-Adresse, Zeitpunkt und aufgerufene Seite, um die Seiten auszuliefern und vor Angriffen zu schützen. Rechtsgrundlage ist Art. 6 Abs. 1 lit. f DSGVO (berechtigtes Interesse an einer sicheren, kostenfreien Bereitstellung). GitHub gibt an, unter dem EU-US Data Privacy Framework zertifiziert zu sein; darauf stützt sich die Übermittlung in die USA.',
            'Die App setzt keine Cookies und lädt keine externen Schriften, Skripte oder Tracker. Außer GitHub Pages wird nur die Datenbank des Vereins (Supabase) angesprochen.',
          ],
        },
        {
          titel: 'Anmeldung und Sitzung',
          absaetze: [
            'Konten gibt es nur für Vorstandsmitglieder und den technischen Administrator, und nur auf Einladung. Für die Anmeldung wird deine E-Mail-Adresse verarbeitet; der Anmeldelink kommt per E-Mail. Das Konto besteht, bis dein Amt endet.',
            'Nach der Anmeldung speichert dein Browser die Sitzung (einen Zugangsschlüssel im lokalen Speicher des Browsers, kein Cookie), bis du dich abmeldest. Das ist für die Anmeldung unbedingt erforderlich und braucht keine Einwilligung (§ 25 Abs. 2 Nr. 2 TDDDG). Melde dich auf gemeinsam genutzten Geräten immer ab.',
            'Zur Sicherheit protokolliert Supabase Anmeldungen und Sitzungen (u. a. IP-Adresse, Browserkennung, Zeitpunkt); diese Protokolle löschen wir nach 90 Tagen. Rechtsgrundlage ist Art. 6 Abs. 1 lit. b DSGVO (Tätigkeit im Vorstand nach Satzung § 7) und lit. f (Schutz vor Missbrauch).',
          ],
        },
        {
          titel: 'Datenbank und Serverfunktionen (Supabase)',
          absaetze: [
            'Datenbank, Anmeldung und Serverfunktionen (z. B. das Einladen) betreibt Supabase, Inc. (USA) im Auftrag des Vereins (Art. 28 DSGVO). Die Daten liegen in der Region Frankfurt am Main (EU). Für einen möglichen Zugriff aus den USA gelten die Standardvertragsklauseln im Vertrag zur Auftragsverarbeitung.',
          ],
        },
        {
          titel: 'Online-Antrag „Mitglied werden“',
          absaetze: [
            'Mit dem Formular „Mitglied werden“ beantragen volljährige Personen und Organisationen die Mitgliedschaft (Art. 6 Abs. 1 lit. b DSGVO, Satzung § 4 Abs. 1). Gespeichert werden die Angaben aus dem Formular einschließlich des gewählten Beitrags und des SEPA-Lastschriftmandats (Kontoinhaber, IBAN, Zeitpunkt und Fassung des Mandatstexts), das Datum des Eingangs und dass Satzung und Datenschutzhinweise bestätigt wurden; die vollständige IBAN sieht nur der Kassenwart. Sie sieht nur der Vorstand; was weiter mit ihnen geschieht, steht in den Datenschutzhinweisen für Mitglieder. Eine Bestätigungs-Mail gibt es nicht.',
            'Zum Schutz vor Missbrauch begrenzen wir die Zahl der Anträge. Dafür speichern wir statt der IP-Adresse nur einen pseudonymisierten Prüfwert (Hash aus IP-Adresse, Datum und einem geheimen Schlüssel) und löschen ihn nach 24 Stunden, spätestens beim nächsten Aufruf des Formulars. Rechtsgrundlage ist Art. 6 Abs. 1 lit. f DSGVO (Schutz des Formulars). Supabase protokolliert Aufrufe technisch (u. a. IP-Adresse, Zeitpunkt) und löscht diese Protokolle nach wenigen Tagen.',
            'Wird ein Antrag abgelehnt oder zurückgezogen, löschen wir die Angaben nach 6 Monaten. Offensichtlich missbräuchliche Eingaben (Spam, Anträge im Namen anderer) löscht der Vorstand sofort.',
          ],
        },
        {
          titel: 'E-Mails',
          absaetze: [
            'Einladungen und Anmeldelinks werden über das Postfach des Vereins bei WEB.DE (1&1 Mail & Media GmbH, Montabaur) versendet. Dabei werden die Empfängeradresse und der Inhalt der E-Mail verarbeitet. Rechtsgrundlage ist Art. 6 Abs. 1 lit. b DSGVO.',
          ],
        },
        {
          titel: 'Daten in der Verwaltung',
          absaetze: [
            'In der Verwaltung stehen Daten der Mitglieder (Name bzw. Organisation und Ansprechperson, Anschrift, E-Mail-Adresse, Telefon, volljährig ja/nein, Ein- und Austritt, Angaben zum Aufnahmeantrag und zum Ende der Mitgliedschaft (Kündigung, Vorstandsbeschluss ohne Gründe); Art. 6 Abs. 1 lit. b DSGVO, Satzung §§ 4 und 11) und die Vorstandsämter mit Amtszeit (lit. b und c, Satzung § 7). Zugriff hat nur, wer die Daten für sein Amt braucht; die Datenbank erzwingt das.',
            'Jede Änderung wird mit Konto, Zeitpunkt sowie altem und neuem Wert protokolliert; Einladungen werden mit einladender Person und Zeitpunkt festgehalten. Rechtsgrundlage ist Art. 6 Abs. 1 lit. f DSGVO (Nachvollziehbarkeit für Kassenprüfung und Entlastung, Schutz vor Missbrauch). Beide Protokolle löschen wir nach zwei Jahren, Einträge zu gelöschten Mitgliedern mit diesen.',
            'Angaben aus abgelehnten oder zurückgezogenen Aufnahmeanträgen löschen wir nach 6 Monaten. Mitgliederdaten speichern wir für die Dauer der Mitgliedschaft; danach nur noch, was gesetzliche Aufbewahrungsfristen verlangen (bis zu 10 Jahre für Buchungsbelege), anschließend werden sie gelöscht bzw. anonymisiert. Ämter bleiben als Teil der Vereinsgeschichte erhalten. Daten über Kinder werden nicht gespeichert.',
          ],
        },
        {
          titel: 'Auslagenersatz',
          absaetze: [
            'Wer für den Verein Geld auslegt (Vorstandsmitglieder nach § 7 Abs. 8 der Satzung, auch Helferinnen und Helfer), bekommt es gegen Beleg erstattet. Dafür speichern wir Name bzw. Mitglied, Datum, Betrag, Geschäft, Zweck, den Beleg (Foto ohne Ort und Kameradaten oder PDF), Freigabe bzw. Ablehnung mit Person und Grund und die Erstattung; bei Überweisung IBAN und Kontoinhaber – die sieht nur der Kassenwart, und sie werden nach der Erstattung, Ablehnung oder dem Rückzug gelöscht. Helfer ohne Konto reichen auf Papier ein; ein Vorstandsmitglied erfasst den Antrag. Rechtsgrundlage ist Art. 6 Abs. 1 lit. b DSGVO (Ersatz der Aufwendungen), für die Buchung lit. c (Abgabenordnung).',
            'Die Anträge sehen die Vorstandsmitglieder (darunter der Schriftwart als Kassenprüfer) und der technische Administrator; gespeichert werden sie bei Supabase als Auftragsverarbeiter (siehe oben). Erstattete Anträge bewahren wir wie die Belege 8 Jahre ab Ende des Jahres der Erstattung auf, der Name steht als Gegenpartei in der Buchung 10 Jahre (Abgabenordnung); abgelehnte oder zurückgezogene Anträge 1 Jahr (der Beleg wird sofort gelöscht). Helfer, die auf Papier einreichen, finden diese Hinweise unter „Datenschutz“ in der App bzw. bekommen sie mit dem Antrag.',
          ],
        },
        {
          titel: 'Spenden',
          absaetze: [
            'Für Spenden speichern wir den Spender – bei Mitgliedern nur den Verweis auf das Mitglied, sonst Name bzw. Firma und Anschrift (die Anschrift nur für eine Zuwendungsbestätigung) –, Betrag bzw. Wert, Datum und bei Sachspenden Gegenstand, Wertermittlung und Nachweis (Beschreibung, ggf. Foto oder Rechnung). Keine E-Mail, kein Telefon, keine Bankdaten. Name und Anschrift stammen aus Ihrer Überweisung (Kontoauszug des Vereins) oder von Ihnen selbst. Rechtsgrundlage ist Art. 6 Abs. 1 lit. c DSGVO (Aufzeichnungs- und Nachweispflichten der Abgabenordnung und der Einkommensteuer-Durchführungsverordnung, auch für Zuwendungsbestätigungen). Anonyme Spenden (z. B. Spendendose) speichern wir ohne Namen.',
            'Die Angaben sehen die Vorstandsmitglieder und der technische Administrator; erfasst werden sie vom Kassenwart, gespeichert bei Supabase als Auftragsverarbeiter (siehe oben). Spenden und ihre Nachweise bewahren wir wie die Buchungen 10 Jahre ab Ende des Jahres der Spende auf, Spender, die keine Mitglieder sind, bis 10 Jahre nach ihrer letzten Spende; ein Spender ohne Spende wird nach einem Jahr gelöscht. Spender, die keine Mitglieder sind, finden diese Hinweise öffentlich unter „Datenschutz“ und mit der Zuwendungsbestätigung.',
            'Für eine Zuwendungsbestätigung speichern wir eine fortlaufende Nummer und ein Doppel mit allen Angaben wie gedruckt: Name und Anschrift des Zuwendenden am Ausstellungstag, Datum, Art und Betrag der Zuwendungen (auf Wunsch auch Mitgliedsbeiträge), die Angaben aus dem Bescheid des Finanzamts und wer unterschreibt. Das Doppel ändert sich danach nicht mehr, auch wenn Sie umziehen; eine falsche Bestätigung wird mit Grund storniert und neu ausgestellt. Rechtsgrundlage ist Art. 6 Abs. 1 lit. c DSGVO (§ 50 Abs. 7 EStDV). Doppel und stornierte Bestätigungen bewahren wir 10 Jahre ab Ende des Jahres der Ausstellung auf; die App versendet nichts.',
          ],
        },
        {
          titel: 'Deine Rechte',
          absaetze: [
            'Du hast das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung und Datenübertragbarkeit (Art. 15 bis 20 DSGVO, Satzung § 11 Abs. 2). Wende dich dazu an den Vorstand (E-Mail oben).',
            'Du kannst dich außerdem bei einer Datenschutz-Aufsichtsbehörde beschweren, zum Beispiel beim LfD Niedersachsen, Prinzenstraße 5, 30159 Hannover.',
          ],
        },
        {
          titel: 'Widerspruchsrecht',
          absaetze: [
            'Soweit wir Daten auf Grundlage von Art. 6 Abs. 1 lit. f DSGVO verarbeiten (Bereitstellung über GitHub Pages, Anmelde- und Änderungsprotokolle, Einladungsprotokoll, Begrenzung des Online-Formulars), kannst du aus Gründen, die sich aus deiner besonderen Situation ergeben, jederzeit widersprechen (Art. 21 DSGVO). Schreib dazu an den Vorstand (E-Mail oben).',
          ],
        },
      ],
    },
  },
};
