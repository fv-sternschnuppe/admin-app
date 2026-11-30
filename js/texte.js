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
    unbesetztHinweis: 'Ein Amt ist noch unbesetzt? Mitglied und Amt trägt bis Schritt M2 der Administrator ein (Anleitung „Ersteinrichtung“ in docs/dev/SUPABASE.md). Danach erscheint die Person hier mit „Einladen“.',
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

  rechtliches: {
    zurAnmeldung: 'Zur Anmeldung',
    vereinsEmail: 'fv.sternschnuppe@web.de',
    /** Anschrift, falls die Datenbank nicht erreichbar ist (wie Satzung § 1 und Tabelle verein) */
    anschriftErsatz: ['Heidloge 16', '27793 Wildeshausen'],
    quelltextUrl: 'https://github.com/fv-sternschnuppe/admin-app',
    impressum: {
      angaben: 'Angaben nach § 5 DDG',
      vertretenDurch: 'Vertreten durch',
      vertretungAllgemein: 'den Vorstand nach § 26 BGB: Vorsitz und stellvertretender Vorsitz, jeweils einzeln vertretungsberechtigt (Satzung § 7)',
      kontakt: 'Kontakt',
      register: 'Registereintrag',
      hinweisTitel: 'Hinweis',
      hinweis: 'Diese Web-App ist die interne Verwaltung des Vereins und nur für den Vorstand bestimmt. Der Quelltext ist öffentlich (MIT-Lizenz):',
      quelltext: 'Quelltext auf GitHub',
    },
    datenschutz: {
      stand: 'Stand: 1. Dezember 2026',
      einleitung: 'Diese Web-App ist die interne Verwaltung des Fördervereins und wird nur vom Vorstand genutzt. Hier steht, welche personenbezogenen Daten dabei verarbeitet werden. Für Mitglieder gelten zusätzlich die Datenschutzhinweise in der Beitrittserklärung.',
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
          titel: 'E-Mails',
          absaetze: [
            'Einladungen und Anmeldelinks werden über das Postfach des Vereins bei WEB.DE (1&1 Mail & Media GmbH, Montabaur) versendet. Dabei werden die Empfängeradresse und der Inhalt der E-Mail verarbeitet. Rechtsgrundlage ist Art. 6 Abs. 1 lit. b DSGVO.',
          ],
        },
        {
          titel: 'Daten in der Verwaltung',
          absaetze: [
            'In der Verwaltung stehen Daten der Mitglieder (Name bzw. Organisation und Ansprechperson, Anschrift, E-Mail-Adresse, Telefon, volljährig ja/nein, Ein- und Austritt; Art. 6 Abs. 1 lit. b DSGVO, Satzung §§ 4 und 11) und die Vorstandsämter mit Amtszeit (lit. b und c, Satzung § 7). Zugriff hat nur, wer die Daten für sein Amt braucht; die Datenbank erzwingt das.',
            'Jede Änderung wird mit Konto, Zeitpunkt sowie altem und neuem Wert protokolliert; Einladungen werden mit einladender Person und Zeitpunkt festgehalten. Rechtsgrundlage ist Art. 6 Abs. 1 lit. f DSGVO (Nachvollziehbarkeit für Kassenprüfung und Entlastung, Schutz vor Missbrauch). Beide Protokolle löschen wir nach zwei Jahren, Einträge zu gelöschten Mitgliedern mit diesen.',
            'Mitgliederdaten speichern wir für die Dauer der Mitgliedschaft; danach nur noch, was gesetzliche Aufbewahrungsfristen verlangen (bis zu 10 Jahre für Buchungsbelege), anschließend werden sie gelöscht bzw. anonymisiert. Ämter bleiben als Teil der Vereinsgeschichte erhalten. Daten über Kinder werden nicht gespeichert.',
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
            'Soweit wir Daten auf Grundlage von Art. 6 Abs. 1 lit. f DSGVO verarbeiten (Bereitstellung über GitHub Pages, Anmelde- und Änderungsprotokolle, Einladungsprotokoll), kannst du aus Gründen, die sich aus deiner besonderen Situation ergeben, jederzeit widersprechen (Art. 21 DSGVO). Schreib dazu an den Vorstand (E-Mail oben).',
          ],
        },
      ],
    },
  },
};
