#!/usr/bin/env bash
# Assemble supabase/functions/evenly-api from server/src + edge-specific files.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
out="$here/functions/evenly-api"
rm -rf "$out" && mkdir -p "$out/src"
cp -r "$here/../server/src/." "$out/src/"
rm -f "$out/src/index.js" "$out/src/db/migrate.js" "$out/src/db/schema.sql"
cp -r "$here/edge-src/." "$out/"
echo "built $out"
