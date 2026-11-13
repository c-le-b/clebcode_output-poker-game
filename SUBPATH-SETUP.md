# Serving Lucky Felt under a subpath (e.g. https://c-le-b.com/claude-poker)

Your host Nginx terminates TLS and reverse-proxies `/claude-poker/` to the
container on `:8085`. The app previously assumed it lived at the domain root, so
it used absolute URLs (`/css/…`, `/js/…`, `/api/…`) that break under a subpath.
These changes make it **base-path aware** and configurable via one env var.

## What changes (and why)

| Change | Why |
|---|---|
| `<base href="…">` injected into every HTML page | Browser builds asset/API URLs relative to the public subpath |
| Absolute `/css /js /games` → **relative** | So they resolve against `<base>` |
| API client strips the leading `/` before `fetch` | So `/api/x` becomes `api/x` and honors `<base>` |
| Container Nginx `sub_filter` replaces `__BASE_HREF__` from `BASE_PATH` | One env var controls the whole prefix; image stays generic |
| Host Nginx `proxy_pass …:8085/` (trailing slash) | Strips `/claude-poker` so the container serves at its own root |

## Apply it (5 steps)

From your project root (the folder with `docker-compose.yml`):

**1. Copy in the new/updated files from this add-on:**
```
make-subpath.sh                      ->  ./make-subpath.sh
Dockerfile                           ->  ./Dockerfile              (replaces yours)
docker-compose.override.yml          ->  ./docker-compose.override.yml
docker/nginx.conf.template           ->  ./docker/nginx.conf.template   (new)
docker/entrypoint.sh                 ->  ./docker/entrypoint.sh         (new)
host-nginx-claude-poker.conf         ->  (paste into your HOST nginx)
```
> You can delete the old `docker/nginx.conf` — it's superseded by the template.

**2. Run the front-end migration once:**
```bash
bash make-subpath.sh
```
It injects `<base>` and relativizes URLs in `public/**`. It's idempotent.

**3. Confirm the subpath in `docker-compose.override.yml`** (already set):
```yaml
services:
  casino:
    environment:
      BASE_PATH: "/claude-poker"
```

**4. Rebuild + start the container:**
```bash
docker compose up -d --build
docker compose logs -f        # you should see: <base href="/claude-poker/">
```

**5. Add the host Nginx block** (inside your existing `server{}` for
c-le-b.com that owns the TLS cert), then reload:
```bash
sudo nginx -t && sudo systemctl reload nginx
```
Contents are in `host-nginx-claude-poker.conf`.

Visit **https://c-le-b.com/claude-poker/** — done.

## Request flow (verified)

```
Browser: https://c-le-b.com/claude-poker/css/main.css
  → host nginx  location /claude-poker/  proxy_pass …:8085/   (strips prefix)
  → container   /css/main.css                                  (nginx static)

Browser: https://c-le-b.com/claude-poker/api/roulette/spin
  → host nginx  (strips prefix) → container /api/roulette/spin
  → container nginx  location /api/  → Node 127.0.0.1:3000/api/roulette/spin
```

## Notes

- **Go back to root** anytime: set `BASE_PATH: ""` (or delete the override) and
  rebuild. Base becomes `/` and everything works at the domain root.
- **Different subpath**: change `BASE_PATH` (e.g. `/casino`) and update the host
  Nginx `location` block to match. Nothing else to touch.
- **HTTPS**: the host terminates TLS; `X-Forwarded-Proto $scheme` is passed so
  the app knows it's https. No cert management inside the container.
- Only port **8085** is published by the container; Node stays internal on 3000.
