#!/usr/bin/env bash
# Prüft vor dem Build, ob das Supabase-Projekt aus SUPABASE_URL/SUPABASE_ANON_KEY antwortet (CI, Schritt
# „Supabase-Verbindung prüfen“). Fehlen beide Werte, läuft die App „nicht eingerichtet“ – dann nur ein Hinweis.
# Aufruf: SUPABASE_URL=… SUPABASE_ANON_KEY=… scripts/supabase-pruefen.sh
set -u

fehler() { echo "::error title=Supabase-Verbindung::$1"; exit 1; }

if [ -z "${SUPABASE_URL:-}" ] && [ -z "${SUPABASE_ANON_KEY:-}" ]; then
  echo "::notice::Supabase ist nicht eingerichtet (Variablen SUPABASE_URL/SUPABASE_ANON_KEY fehlen) – App läuft ohne Datenbank."
  exit 0
fi
[ -n "${SUPABASE_URL:-}" ] || fehler "Variable SUPABASE_URL fehlt (SUPABASE_ANON_KEY ist gesetzt)."
[ -n "${SUPABASE_ANON_KEY:-}" ] || fehler "Variable SUPABASE_ANON_KEY fehlt (SUPABASE_URL ist gesetzt)."

url="${SUPABASE_URL%/}"
case "$url" in
  https://*|http://127.0.0.1:*|http://localhost:*) ;;
  *) fehler "SUPABASE_URL muss mit https:// beginnen: $url" ;;
esac

antwort=$(mktemp)
status=$(curl --silent --output "$antwort" --write-out '%{http_code}' --retry 3 --retry-delay 5 --max-time 20 \
  "$url/rest/v1/verein?select=id" -H "apikey: $SUPABASE_ANON_KEY") || status=000
rm -f "$antwort"

case "$status" in
  200) echo "Supabase erreichbar: $url" ;;
  000) fehler "$url ist nicht erreichbar. Adresse in der Variable SUPABASE_URL prüfen (Endung .supabase.co) bzw. ob das Projekt pausiert ist." ;;
  401|403) fehler "$url lehnt den Schlüssel ab (HTTP $status). Variable SUPABASE_ANON_KEY prüfen (anon / publishable key)." ;;
  404) fehler "$url antwortet, aber die Tabelle verein fehlt (HTTP 404). Workflow „DB ausrollen“ ausführen." ;;
  *) fehler "$url antwortet unerwartet mit HTTP $status." ;;
esac
