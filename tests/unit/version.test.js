import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildInfo, versionText } from '../../js/version.js';

describe('versionText', () => {
  it('zeigt Version, Commit und Datum', () => {
    expect(versionText({ version: '0.1.0', commit: 'a1b2c3d', built: '2026-11-29' })).toBe('0.1.0 · a1b2c3d · 2026-11-29');
  });

  it('lässt fehlende Angaben weg', () => {
    expect(versionText({ version: '0.1.0', commit: '', built: '' })).toBe('0.1.0');
  });
});

describe('buildInfo', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('liest die vom Build eingesetzten Werte', () => {
    vi.stubGlobal('__APP_VERSION__', '9.9.9');
    vi.stubGlobal('__APP_COMMIT__', 'abc1234');
    vi.stubGlobal('__APP_BUILT__', '2026-12-01');
    expect(buildInfo()).toEqual({ version: '9.9.9', commit: 'abc1234', built: '2026-12-01' });
  });
});
