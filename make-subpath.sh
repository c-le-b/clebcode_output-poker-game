#!/usr/bin/env bash
# ------------------------------------------------------------------------------
# make-subpath.sh — convert the casino front-end from "lives at domain root"
# to "lives under any base path" (e.g. /claude-poker).
#
# It does three things, idempotently:
#   1. Injects <base href="__BASE_HREF__"> into every HTML page (the container's
#      Nginx replaces __BASE_HREF__ at serve time from the BASE_PATH env var).
#   2. Rewrites absolute asset URLs (/css /js /games) to be RELATIVE so they
#      resolve against <base>.
#   3. Patches the API client + header so fetch()/nav links also honor <base>.
#
# Run once from the project root:   bash make-subpath.sh
# ------------------------------------------------------------------------------
set -euo pipefail
cd "$(dirname "$0")"

HTML_FILES=(public/index.html public/games/*.html)

echo "→ 1/3  Injecting <base> tag + relativizing asset URLs in HTML"
for f in "${HTML_FILES[@]}"; do
  [ -f "$f" ] || continue
  # 1a. add <base> right after the charset meta (only once)
  if ! grep -q '<base href=' "$f"; then
    sed -i '/<meta charset="utf-8">/a \    <base href="__BASE_HREF__">' "$f"
  fi
  # 1b. absolute -> relative for assets and internal page links
  sed -i \
    -e 's#href="/css/#href="css/#g' \
    -e 's#src="/js/#src="js/#g' \
    -e 's#href="/games/#href="games/#g' \
    "$f"
  echo "     patched $f"
done

echo "→ 2/3  Patching API client (fetch honors <base>)"
# strip a leading slash so '/api/x' becomes 'api/x' (relative → resolves to base)
sed -i 's#await fetch(url, {#await fetch(url.replace(/^\\//, ""), {#' public/js/api.js
echo "     patched public/js/api.js"

echo "→ 3/3  Patching header links (relative to <base>)"
sed -i 's#href="/"#href="."#g' public/js/ui.js
# any JS-built /games/ links -> relative as well (defensive; harmless if absent)
sed -i "s#'/games/#'games/#g; s#\"/games/#\"games/#g" public/js/ui.js
echo "     patched public/js/ui.js"

echo
echo "✅ Front-end is now base-path aware."
echo "   Set BASE_PATH in docker-compose (e.g. BASE_PATH=/claude-poker)."
