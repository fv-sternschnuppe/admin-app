import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

/** Kurzer Commit des Builds: in der CI aus GITHUB_SHA, lokal aus git, sonst leer. */
function commit() {
  if (process.env.GITHUB_SHA) return process.env.GITHUB_SHA.slice(0, 7);
  try {
    return execSync('git rev-parse --short HEAD', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return '';
  }
}

/**
 * Content-Security-Policy nur im Build: Der Entwicklungsserver braucht Inline-Skripte und WebSocket.
 * Erlaubt ist nur die eigene Herkunft und – falls eingerichtet – das Supabase-Projekt (connect-src).
 * @param {string} supabaseUrl
 */
function csp(supabaseUrl) {
  let ziel = '';
  try { ziel = supabaseUrl ? ` ${new URL(supabaseUrl).origin}` : ''; } catch { /* ungültig: nicht erlauben */ }
  const richtlinie = `default-src 'self'; img-src 'self' data: blob:; object-src 'none'; style-src 'self'; script-src 'self'; connect-src 'self'${ziel}; base-uri 'self'; form-action 'self'`;
  return {
    name: 'csp',
    apply: /** @type {const} */ ('build'),
    // direkt hinter <meta charset>, also vor allen Skripten und Stilen
    transformIndexHtml: (/** @type {string} */ html) =>
      html.replace('<meta charset="utf-8">', `<meta charset="utf-8">\n  <meta http-equiv="Content-Security-Policy" content="${richtlinie}">`),
  };
}

export default defineConfig(({ mode }) => ({
  // Relative Pfade: läuft unter https://<org>.github.io/<repo>/ ebenso wie lokal mit `vite preview`
  base: './',
  // JSX der Oberfläche für Preact übersetzen (js/ui/*.jsx)
  oxc: { jsx: { runtime: 'automatic', importSource: 'preact' } },
  resolve: { dedupe: ['preact'] },
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __APP_COMMIT__: JSON.stringify(commit()),
    __APP_BUILT__: JSON.stringify(new Date().toISOString().slice(0, 10)),
  },
  plugins: [csp(loadEnv(mode, process.cwd(), 'VITE_').VITE_SUPABASE_URL ?? '')],
  // Browser-Tests bauen mit --mode e2e (.env.e2e, Supabase wird im Test nachgebildet) in einen eigenen Ordner
  build: { target: 'es2022', outDir: mode === 'e2e' ? 'dist-e2e' : 'dist', emptyOutDir: true },
  server: { port: 5173 },
  preview: { port: 4173, strictPort: true },
  // Unit-Tests der DOM-freien Logik (Browser-Tests: Playwright, tests/e2e/)
  test: {
    include: ['tests/unit/**/*.test.js'],
    environment: 'node',
    coverage: {
      provider: 'v8',
      // DOM-freie Logik; Texte enthalten nur Textbausteine
      include: ['js/*.js', 'js/regeln/**/*.js', 'js/daten/**/*.js', 'supabase/functions/*/regeln.js'],
      exclude: ['js/texte.js'],
      reporter: ['text'],
      // Mindestabdeckung; ein Rückgang lässt `npm test` scheitern
      thresholds: { statements: 95, branches: 90, functions: 95, lines: 95 },
    },
  },
}));
