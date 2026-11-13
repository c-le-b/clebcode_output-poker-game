# syntax=docker/dockerfile:1
# ------------------------------------------------------------------------------
# Lucky Felt — Casino Suite (subpath-aware build)
# Ubuntu 22.04 + Node 20 + Nginx + Supervisor, single container.
# Node 20 keeps better-sqlite3@11 on its PREBUILT binary (no native compile).
# ------------------------------------------------------------------------------
FROM ubuntu:22.04

ENV DEBIAN_FRONTEND=noninteractive \
    NODE_MAJOR=20 \
    NODE_ENV=production \
    PORT=3000 \
    DB_PATH=/app/data/casino.db \
    STARTING_BANKROLL=500000 \
    VP_CREDIT_CENTS=25 \
    BASE_PATH=""

# ---- System packages: Node 20, Nginx, Supervisor, envsubst (gettext-base) ----
RUN apt-get update \
 && apt-get install -y --no-install-recommends \
      curl ca-certificates gnupg build-essential python3 nginx supervisor gettext-base \
 && mkdir -p /etc/apt/keyrings \
 && curl -fsSL https://deb.nodesource.com/gpgkey/nodesource-repo.gpg.key \
      | gpg --dearmor -o /etc/apt/keyrings/nodesource.gpg \
 && echo "deb [signed-by=/etc/apt/keyrings/nodesource.gpg] https://deb.nodesource.com/node_${NODE_MAJOR}.x nodistro main" \
      > /etc/apt/sources.list.d/nodesource.list \
 && apt-get update \
 && apt-get install -y --no-install-recommends nodejs \
 && node -v && npm -v \
 && apt-get purge -y --auto-remove gnupg \
 && apt-get clean \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# ---- App dependencies (better layer caching) ----
COPY package.json package-lock.json* ./
RUN npm install --omit=dev --no-audit --no-fund

# ---- App source ----
COPY . .

# ---- Nginx (template) + Supervisor + entrypoint ----
RUN rm -f /etc/nginx/sites-enabled/default
COPY docker/nginx.conf.template /etc/nginx/conf.d/casino.conf.template
COPY docker/supervisord.conf    /etc/supervisor/supervisord.conf
COPY docker/entrypoint.sh       /usr/local/bin/entrypoint.sh
RUN chmod +x /usr/local/bin/entrypoint.sh

RUN mkdir -p /app/data

EXPOSE 8085

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD curl -fsS http://127.0.0.1:8085/api/health || exit 1

# entrypoint renders the Nginx conf from BASE_PATH, then runs supervisord.
ENTRYPOINT ["/usr/local/bin/entrypoint.sh"]
CMD ["/usr/bin/supervisord", "-c", "/etc/supervisor/supervisord.conf"]
