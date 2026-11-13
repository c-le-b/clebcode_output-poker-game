#!/bin/sh
# Compute the public base href from BASE_PATH and render the Nginx config,
# then hand off to the container's main command (supervisord).
#
#   BASE_PATH=""             -> base href "/"                (served at domain root)
#   BASE_PATH="/claude-poker" -> base href "/claude-poker/"  (served under subpath)
set -eu

BP="${BASE_PATH:-}"
if [ -n "$BP" ]; then
  # normalize: strip leading/trailing slashes, then wrap -> /claude-poker/
  BP=$(printf '%s' "$BP" | sed 's#^/*##; s#/*$##')
  BASE_HREF="/${BP}/"
else
  BASE_HREF="/"
fi
export BASE_HREF

# Only substitute ${BASE_HREF}; leave Nginx's own $variables ($host, $uri, ...) intact.
envsubst '${BASE_HREF}' \
  < /etc/nginx/conf.d/casino.conf.template \
  > /etc/nginx/conf.d/casino.conf

echo "[entrypoint] BASE_PATH='${BASE_PATH:-}'  ->  <base href=\"${BASE_HREF}\">"
exec "$@"
