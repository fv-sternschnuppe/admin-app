import { describe, expect, it } from 'vitest';
import { begruessung, datumLang, geschaeftsjahr, stunde } from '../../js/zeit.js';

/** Zeitpunkt in UTC */
const utc = (/** @type {string} */ s) => new Date(s);

describe('Zeit in Europe/Berlin', () => {
  it('rechnet die Stunde in Winter- und Sommerzeit um', () => {
    expect(stunde(utc('2026-11-29T21:30:00Z'))).toBe(22); // MEZ, UTC+1
    expect(stunde(utc('2027-07-01T21:30:00Z'))).toBe(23); // MESZ, UTC+2
    expect(stunde(utc('2026-11-29T23:30:00Z'))).toBe(0);
  });

  it.each([
    ['2026-11-29T03:00:00Z', 'Guten Morgen'], // 04:00
    ['2026-11-29T09:59:00Z', 'Guten Morgen'], // 10:59
    ['2026-11-29T10:00:00Z', 'Guten Tag'],    // 11:00
    ['2026-11-29T16:59:00Z', 'Guten Tag'],    // 17:59
    ['2026-11-29T17:00:00Z', 'Guten Abend'],  // 18:00
    ['2026-11-29T02:59:00Z', 'Guten Abend'],  // 03:59
  ])('begrüßt um %s mit „%s“', (zeit, gruss) => {
    expect(begruessung(utc(zeit))).toBe(gruss);
  });

  it('schreibt das Datum aus', () => {
    expect(datumLang(utc('2026-11-29T12:00:00Z'))).toBe('Sonntag, 29. November 2026');
  });

  it('Geschäftsjahr ist das Kalenderjahr in Berlin (Silvester 23:30 UTC ist schon Neujahr)', () => {
    expect(geschaeftsjahr(utc('2026-12-31T12:00:00Z'))).toBe(2026);
    expect(geschaeftsjahr(utc('2026-12-31T23:30:00Z'))).toBe(2027);
  });
});
