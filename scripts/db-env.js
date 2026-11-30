/*
 * Schreibt .env.local für die Entwicklung gegen das lokale Supabase (`npm run db:start` vorher):
 * VITE_SUPABASE_URL und VITE_SUPABASE_ANON_KEY aus `supabase status -o env`.
 */
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const ausgabe = execFileSync('npx', ['supabase', 'status', '-o', 'env'], { encoding: 'utf8' });
/** @param {string} name */
const wert = name => ausgabe.match(new RegExp(`^${name}="?([^"\\n]+)"?$`, 'm'))?.[1];
const url = wert('API_URL');
const schluessel = wert('ANON_KEY');
if (!url || !schluessel) {
  console.error('Lokales Supabase läuft nicht vollständig – erst `npm run db:start`.');
  process.exit(1);
}
writeFileSync('.env.local', `VITE_SUPABASE_URL=${url}\nVITE_SUPABASE_ANON_KEY=${schluessel}\n`);
console.log('.env.local geschrieben (lokales Supabase).');
