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
  vorschauKopf: 'Vorschau – Anmeldung folgt mit Schritt G4',

  start: {
    geschaeftsjahr: 'Geschäftsjahr',
    datenbank: 'Datenbank',
    nichtEingerichtet: 'Noch nicht eingerichtet – die App läuft ohne gespeicherte Daten.',
    laedt: 'Verbindung wird aufgebaut …',
    /** @param {string} name @param {string} anschrift */
    verbunden: (name, anschrift) => `Verbunden: ${name}, ${anschrift}`,
    fehler: 'Nicht erreichbar. Bitte später erneut versuchen.',
    aufbau: 'Die Verwaltung wird Schritt für Schritt nach der Roadmap aufgebaut. Hinweise zu Fristen und Kennzahlen erscheinen hier, sobald die Bereiche fertig sind.',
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
    mitPasswort: 'Mit Passwort anmelden',
    pruefen: 'Prüfe dein Postfach',
    /** @param {string} email */
    gesendet: email => `Wenn ${email} eingeladen ist, kommt gleich eine E-Mail mit dem Anmeldelink. Der Link gilt eine Stunde und nur einmal.`,
    keineMail: 'Keine E-Mail da? Spam-Ordner prüfen.',
    /** @param {number} s */
    erneutIn: s => `Erneut senden (${s} s)`,
    erneut: 'Erneut senden',
    andereAdresse: 'Andere Adresse verwenden',
    vorschau: 'Vorschau: Die Anmeldung wird mit Schritt G4 freigeschaltet. Es wurde keine E-Mail verschickt.',
  },

  rechtliches: {
    /** @param {string} titel */
    text: titel => `${titel} folgt mit Schritt G7 der Roadmap.`,
  },
};
