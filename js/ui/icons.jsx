/*
 * Symbole und Bildmarke als Inline-SVG (keine externen Ressourcen). Strichstärke und Farbe über CSS (.i).
 */

/** @type {Record<string, preact.JSX.Element>} */
const PFADE = {
  start: <path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  mitglieder: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.6-3.5 3.3-5.5 6.5-5.5s5.9 2 6.5 5.5" /><circle cx="17" cy="9" r="2.5" /><path d="M16.5 14.3c2.6.2 4.4 2 5 4.7" /></>,
  beitraege: <><rect x="3" y="5" width="18" height="15" rx="2" /><path d="M3 10h18M8 3v4M16 3v4M7 14h4" /></>,
  kasse: <><rect x="2.5" y="6" width="19" height="13" rx="2" /><path d="M2.5 10h19" /><circle cx="16.5" cy="14.5" r="1.5" /></>,
  spenden: <path d="M12 20s-7.5-4.4-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10C19.5 15.6 12 20 12 20z" />,
  foerderung: <path d="M12 3l2.6 5.6 6 .6-4.5 4.1 1.3 6L12 16.3 6.6 19.3l1.3-6L3.4 9.2l6-.6z" />,
  gremien: <><rect x="3" y="4" width="18" height="17" rx="2" /><path d="M3 9h18M8 2.5v3M16 2.5v3M7.5 13l2.5 2.5L16 12" /></>,
  einstellungen: <><circle cx="12" cy="12" r="3" /><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1" /></>,
  satzung: <><path d="M6 3h9l4 4v14H6z" /><path d="M15 3v4h4M9 11h7M9 15h7M9 19h4" /></>,
  mehr: <><circle cx="5" cy="12" r="1.3" /><circle cx="12" cy="12" r="1.3" /><circle cx="19" cy="12" r="1.3" /></>,
  post: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 7l9 6 9-6" /></>,
  ok: <><circle cx="12" cy="12" r="9" /><path d="M8 12.5l2.7 2.7L16 9.5" /></>,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7.5h.01" /></>,
  bau: <><path d="M3 21h18M5 21V10l7-5 7 5v11" /><path d="M9 21v-6h6v6" /></>,
  schliessen: <path d="M6 6l12 12M18 6L6 18" />,
  bank: <path d="M3 10l9-6 9 6M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 21h18" />,
  personPlus: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.6-3.5 3.3-5.5 6.5-5.5s5.9 2 6.5 5.5M19 8v6M16 11h6" /></>,
  drucken: <><path d="M6 9V3h12v6M6 18H4a1 1 0 0 1-1-1v-6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v6a1 1 0 0 1-1 1h-2" /><rect x="6" y="14" width="12" height="7" /></>,
  uhr: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  strich: <><circle cx="12" cy="12" r="9" /><path d="M8 12h8" /></>,
  schloss: <><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></>,
  warnung: <><path d="M12 3l10 18H2z" /><path d="M12 10v5M12 18h.01" /></>,
  abmelden: <path d="M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4M10 16l-4-4 4-4M6 12h10" />,
  suche: <><circle cx="11" cy="11" r="6.5" /><path d="M16 16l5 5" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  stift: <><path d="M4 20h4L19 9l-4-4L4 16z" /><path d="M13.5 6.5l4 4" /></>,
  haus: <path d="M3 21h18M5 21V8l7-5 7 5v13M9 21v-5h6v5M9 11h.01M15 11h.01" />,
  person: <><circle cx="12" cy="8" r="4" /><path d="M4 21c.8-4 4-6 8-6s7.2 2 8 6" /></>,
  verlauf: <><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5M12 7v5l3 2" /></>,
  haken: <path d="M4 12l5 5L20 6" />,
  datei: <><path d="M6 3h9l4 4v14H6z" /><path d="M15 3v4h4M12 10v7M9 14l3 3 3-3" /></>,
  umbuchen: <path d="M4 8h14l-3-3M20 16H6l3 3" />,
  storno: <><circle cx="12" cy="12" r="9" /><path d="M6 6l12 12" /></>,
  beleg: <><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" /><path d="M9 8h6M9 12h6" /></>,
  zurueck: <path d="M9 14l-5-5 5-5M4 9h10a6 6 0 0 1 0 12h-3" />,
};

/**
 * Symbol (dekorativ, für Screenreader ausgeblendet – die Bedeutung steht immer im Text daneben).
 * @param {{ name: string }} props
 */
export function Icon({ name }) {
  return <svg class="i" viewBox="0 0 24 24" aria-hidden="true">{PFADE[name]}</svg>;
}

/** Bildmarke: Stern mit Schweif auf Nachtblau (vorläufig, Mockup G2). */
export function Bildmarke() {
  return (
    <svg class="marke" viewBox="0 0 32 32" aria-hidden="true">
      <rect class="marke-grund" width="32" height="32" rx="8" />
      <path class="marke-schweif" d="M4 24 C10 20 14 18 17 16" />
      <path class="marke-stern" d="M20 6l2.1 4.6 5 .5-3.8 3.4 1.1 4.9L20 17l-4.4 2.4 1.1-4.9-3.8-3.4 5-.5z" />
    </svg>
  );
}
