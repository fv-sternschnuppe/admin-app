/**
 * Gemeinsame Typen – nur für die Typprüfung (tsc/Editor), wird vom Browser nicht geladen.
 */

/** Vom Build eingesetzt (vite.config.js, `define`) */
declare const __APP_VERSION__: string;
declare const __APP_COMMIT__: string;
declare const __APP_BUILT__: string;

/** Angaben zum laufenden Build */
interface BuildInfo {
  /** Version aus package.json, z. B. "0.1.0" */
  version: string;
  /** kurzer Commit, leer wenn unbekannt */
  commit: string;
  /** Build-Datum YYYY-MM-DD, leer wenn unbekannt */
  built: string;
}

/** Umgebungsvariablen des Builds (Vite), siehe docs/dev/SUPABASE.md */
interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_ANON_KEY?: string;
}
