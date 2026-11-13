# 🎰 Lucky Felt — Play-Money Casino Suite

A polished, **play-money-only** web casino suite: Roulette, Blackjack, Baccarat,
Craps, and a featured **Video Poker** terminal. Built with Node/Express + SQLite.
**No real currency, no payment processing, local/LAN use only.**

---

## Quick start

```bash
npm install
cp .env.example .env      # optional; sensible defaults are baked in
npm start
```

Then open the URL printed in the console. The server **binds to `0.0.0.0`**, so
it is reachable from other devices on your network:

```
🎰  Casino Suite running
    Local:   http://localhost:3000
    Network: http://10.0.0.163:3000     <-- open this on your phone/tablet
    Bound to 0.0.0.0:3000 (reachable from other devices on your LAN)
```

Run the unit tests (pure payout math, zero dependencies):

```bash
npm test
```

---

## 🐳 Docker deployment (Ubuntu 22 + Nginx, port 8085)

One container based on **`ubuntu:22.04`** runs **Nginx** (reverse proxy on `8085`)
and **Node 20** (the app, internal `3000`) together under Supervisor. Only
`8085` is published. Node 20 is intentional — it keeps `better-sqlite3@11` on
its **prebuilt binary** (no native compile, no segfault).

```
┌───────────────── container (ubuntu:22.04) ─────────────────┐
│ supervisord                                                │
│  ├─ nginx  :8085 ── serves /app/public  ── /api/* ─┐       │
│  └─ node   :3000  (0.0.0.0, internal only) ◄───────┘       │
│ SQLite → /app/data/casino.db  (named volume: casino-data)  │
└────────────────────────────────────────────────────────────┘
        only 8085 published • internet egress ok
```

### Run it

```bash
docker compose up -d --build      # build + start
docker compose logs -f            # watch Nginx + Node logs
# open  http://<host-ip>:8085
docker compose down               # stop (bankroll volume is preserved)
docker compose down -v            # stop AND wipe the bankroll volume
```

### What's wired

- **Only port `8085`** is published (`ports: ["8085:8085"]`). Node's `3000` is
  never exposed to the host — Nginx proxies `/api/*` to it internally.
- **Bankroll persists** across restarts/rebuilds via the `casino-data` named
  volume mounted at `/app/data` (`DB_PATH=/app/data/casino.db`).
- **Config via env** in `docker-compose.yml`: `PORT`, `DB_PATH`,
  `STARTING_BANKROLL`, `VP_CREDIT_CENTS`.
- **Healthcheck** hits `http://127.0.0.1:8085/api/health`.
- **Hardening**: `no-new-privileges`, `server_tokens off`, gzip, static caching,
  log rotation (10 MB × 3).

### Networking — "internet yes, LAN no"

The container sits on an isolated bridge and is reachable only on `8085`. Docker
Compose can't natively express "allow internet, block the local network", so an
optional host-side firewall script is included:

```bash
sudo ./docker/harden-egress.sh          # block RFC1918 (LAN) egress, keep internet
sudo ./docker/harden-egress.sh --remove # revert
```

It inserts `DOCKER-USER` iptables rules that drop container→private-range traffic
while preserving internet egress, established/return traffic, and intra-Docker
DNS/`nginx→node`.

### Files

| File | Purpose |
|---|---|
| `Dockerfile` | Ubuntu 22.04 + Node 20 (NodeSource) + Nginx + Supervisor |
| `docker-compose.yml` | One service, publishes `8085`, `casino-data` volume |
| `docker/nginx.conf` | Reverse proxy: static + `/api/*` → `127.0.0.1:3000` |
| `docker/supervisord.conf` | Runs Nginx + Node, logs → container stdout/stderr |
| `docker/harden-egress.sh` | Optional LAN-egress firewall (internet-only) |
| `.dockerignore` | Keeps `node_modules`, `data`, logs out of the build |

---

## Architecture & the money rules (non-negotiable)

- **All money is stored & computed as integer CENTS.** Dollars appear *only* at
  the final render step (`UI.usd()` on the client, `formatUSD()` on the server).
  There is no `parseFloat`/`toFixed` anywhere in the money path, and every DB
  money column is `INTEGER`.
- **The server is the single source of truth for balance.** The client shows a
  `pending` state while a bet is in flight and then renders exactly whatever
  balance the server returns — it never guesses the outcome.
- **Every bet placement + resolution is one atomic `db.transaction()`**
  (`server/bankroll.js`). Debiting, recording, resolving, and crediting either
  all happen or none do. Multi-step games (Blackjack, Craps) use a two-phase
  atomic pattern (`placeWager` debit → `settleRound` credit), each phase atomic.
- **The UI locks all betting controls the instant a bet is submitted** and only
  unlocks after the server's resolution arrives (prevents double-submit).
- **Over-balance bets are rejected server-side** even if the client allowed it.

```
server/
  index.js            Express app — binds 0.0.0.0, serves /public + /api
  db.js               SQLite schema (all money = INTEGER cents)
  bankroll.js         Atomic wallet: resolveRound / placeWager / settleRound
  games/              PURE, unit-testable logic (no Express, no DB):
    money.js  cards.js  roulette.js  blackjack.js  baccarat.js  craps.js  videopoker.js
  routes/             Thin HTTP layer calling games/* + bankroll.js
public/               Vanilla JS/CSS/HTML front-end (no build step)
tests/                Zero-dependency payout-math test runner (npm test)
```

All RNG (shuffles, dice, wheel, draws) uses a CSPRNG with **rejection sampling**
(`cards.randInt`) and **Fisher–Yates** shuffling (`cards.shuffle`).

---

## Bankroll / profiles

- New players start with **$5,000.00** (`500000` cents).
- One shared wallet across all five games.
- Name-based profiles (no auth). A token is stored in `localStorage` and mapped
  to a DB row server-side.
- Persisted: balance, lifetime wagered/won/lost, per-game stats (hands, biggest
  win/loss, win rate) and a full hand-history log. Survives restarts.
- **Reset Bankroll to $5,000** lives in the ⚙️ Settings modal (with confirmation).

---

## Environment (`.env`)

| Var                | Default            | Meaning                                  |
|--------------------|--------------------|------------------------------------------|
| `PORT`             | `3000`             | Listen port (bound to `0.0.0.0`)         |
| `STARTING_BANKROLL`| `500000`           | New-player bankroll, **in cents**        |
| `DB_PATH`          | `./data/casino.db` | SQLite file path                         |
| `VP_CREDIT_CENTS`  | `25`               | Video-poker credit value (quarter = 25¢) |

---

## Game rules summary

- **Roulette** — European single-zero (American double-zero supported in logic).
  Full board: straight/split/street/corner/six-line/column/dozen and all
  even-money bets. Real wheel sequence + animated ball. Straight 35:1 … 1:1.
- **Blackjack** — 6-deck shoe, dealer **stands on soft 17**, blackjack pays
  **3:2**, insurance on dealer Ace (2:1), double, split (to 4 hands, split-aces
  get one card), optional surrender.
- **Baccarat** — Punto Banco with the correct third-card tableau. Player 1:1,
  **Banker 1:1 minus 5% commission**, **Tie 8:1**, Player/Banker Pair 11:1.
- **Craps** — Pass/Don't Pass, Come/Don't Come, Field (2 & 12 pay 2:1), Place
  (4,5,6,8,9,10) and **true-odds** Pass/Don't odds. Come-out vs point phase with
  an ON/OFF puck; bets enforced per phase.

---

## Video Poker paytables (exact — swap here to re-pay)

Values are **credits paid per credit bet**, columns = bet level 1–5. Edit
`server/games/videopoker.js` (`PAY_JACKS`, `PAY_DEUCES`, `PAY_JOKER`) to change.

### Jacks or Better (9/6 full-pay)
| Hand | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|
| Royal Flush | 250 | 500 | 750 | 1000 | 4000 |
| Straight Flush | 50 | 100 | 150 | 200 | 250 |
| Four of a Kind | 25 | 50 | 75 | 100 | 125 |
| Full House | 9 | 18 | 27 | 36 | 45 |
| Flush | 6 | 12 | 18 | 24 | 30 |
| Straight | 4 | 8 | 12 | 16 | 20 |
| Three of a Kind | 3 | 6 | 9 | 12 | 15 |
| Two Pair | 2 | 4 | 6 | 8 | 10 |
| Jacks or Better | 1 | 2 | 3 | 4 | 5 |

### Deuces Wild (full-pay; all four 2s wild)
| Hand | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|
| Royal Flush (natural) | 250 | 500 | 750 | 1000 | 4000 |
| Four Deuces | 200 | 400 | 600 | 800 | 1000 |
| Wild Royal Flush | 25 | 50 | 75 | 100 | 125 |
| Five of a Kind | 15 | 30 | 45 | 60 | 75 |
| Straight Flush | 9 | 18 | 27 | 36 | 45 |
| Four of a Kind | 5 | 10 | 15 | 20 | 25 |
| Full House | 3 | 6 | 9 | 12 | 15 |
| Flush | 2 | 4 | 6 | 8 | 10 |
| Straight | 2 | 4 | 6 | 8 | 10 |
| Three of a Kind | 1 | 2 | 3 | 4 | 5 |

### Joker Poker (Kings or Better; single joker wild, 53-card deck)
| Hand | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|
| Royal Flush (natural) | 250 | 500 | 750 | 1000 | 4000 |
| Five of a Kind | 200 | 400 | 600 | 800 | 1000 |
| Wild Royal Flush | 100 | 200 | 300 | 400 | 500 |
| Straight Flush | 50 | 100 | 150 | 200 | 250 |
| Four of a Kind | 20 | 40 | 60 | 80 | 100 |
| Full House | 7 | 14 | 21 | 28 | 35 |
| Flush | 5 | 10 | 15 | 20 | 25 |
| Straight | 3 | 6 | 9 | 12 | 15 |
| Three of a Kind | 2 | 4 | 6 | 8 | 10 |
| Two Pair | 1 | 2 | 3 | 4 | 5 |
| Kings or Better | 1 | 2 | 3 | 4 | 5 |

---

## Testing / verification

- `npm test` runs `tests/run.js`: one assertion per bet type / paytable row for
  every game (108 assertions), verifying exact cent payouts.
- `node scripts/trace.js` (server must be running) places a real bet in each
  game through the HTTP API and asserts the persisted SQLite balance equals
  `pre-bet − stake + payout`, to the cent.
- `node scripts/shot-*.js` capture headless-browser screenshots of key states.

---

## Notes / assumptions

- No age gating, no external gambling APIs, no real money — by design.
- Video-poker credit denomination defaults to a 25¢ machine; change with
  `VP_CREDIT_CENTS`.
- Blackjack/Craps keep per-player round state in server memory keyed by player;
  the **wallet** is always in SQLite and updated atomically.
