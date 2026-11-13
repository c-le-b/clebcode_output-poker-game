// api.js — thin client for the server (server is source of truth for money).
const CasinoAPI = (() => {
  const TKEY = 'casino_token';
  const NKEY = 'casino_name';
  let token = localStorage.getItem(TKEY) || null;
  let name = localStorage.getItem(NKEY) || null;

  async function call(method, url, body) {
    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token ? { 'x-token': token } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(data.error || 'error'), { status: res.status, data });
    return data;
  }

  async function login(playerName) {
    const d = await call('POST', '/api/login', { name: playerName });
    token = d.player.token; name = d.player.name;
    localStorage.setItem(TKEY, token); localStorage.setItem(NKEY, name);
    return d.player;
  }
  async function ensure() {
    if (token) {
      try { return (await call('GET', '/api/me')).player; }
      catch (e) { token = null; localStorage.removeItem(TKEY); }
    }
    const nm = name || prompt('Enter a player name:', 'Player') || 'Player';
    return login(nm);
  }
  const me = () => call('GET', '/api/me').then(d => d.player);
  const history = (limit = 50) => call('GET', `/api/history?limit=${limit}`).then(d => d.history);
  const stats = () => call('GET', '/api/stats');
  const reset = () => call('POST', '/api/reset');

  return {
    get token() { return token; }, get name() { return name; },
    login, ensure, me, history, stats, reset, call,
    roulette: (bets, american) => call('POST', '/api/roulette/spin', { bets, american }),
    baccarat: (bets) => call('POST', '/api/baccarat/deal', { bets }),
    vpDeal: (variant, bet) => call('POST', '/api/videopoker/deal', { variant, bet }),
    vpDraw: (handId, holds) => call('POST', '/api/videopoker/draw', { handId, holds }),
    vpPaytables: () => call('GET', '/api/videopoker/paytables'),
    bjDeal: (betCents, allowSurrender) => call('POST', '/api/blackjack/deal', { betCents, allowSurrender }),
    bjAction: (a, body) => call('POST', `/api/blackjack/${a}`, body || {}),
    crapsBet: (type, amountCents, number) => call('POST', '/api/craps/bet', { type, amountCents, number }),
    crapsRoll: () => call('POST', '/api/craps/roll', {}),
  };
})();
