/*
 * Angaben zum Build für die Anzeige in der App (ohne DOM, getestet).
 */

/**
 * Text für die Versionsanzeige, z. B. „0.1.0 · a1b2c3d · 2026-11-29“.
 * Fehlende Angaben (lokaler Build ohne git) werden weggelassen.
 * @param {BuildInfo} info
 * @returns {string}
 */
export function versionText(info) {
  return [info.version, info.commit, info.built].filter(Boolean).join(' · ');
}

/**
 * Angaben des laufenden Builds (vom Build über `define` eingesetzt).
 * @returns {BuildInfo}
 */
export function buildInfo() {
  return { version: __APP_VERSION__, commit: __APP_COMMIT__, built: __APP_BUILT__ };
}
