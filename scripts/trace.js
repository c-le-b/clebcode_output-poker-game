'use strict';
// End-to-end money trace: hit the live API, then read the SQLite row directly
// and assert the persisted balance matches expected pre-bet ± exact payout.
const http = require('http');
const Database = require('better-sqlite3');
const path = require('path');

const BASE = 'http://127.0.0.1:3000';
const db = new Database(path.join(__dirname, '..', 'data', 'casino.db'), { readonly: true });

function req(method, url, body, token) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null;
    const u = new URL(BASE + url);
    const r = http.request(u, {
      method, headers: {
        'Content-Type': 'application/json',
        ...(token ? { 'x-token': token } : {}),
        ...(data ? { 'Content-Length': Buffer.byteLength(data) } : {}),
      },
    }, (res) => {
      let buf = '';
      res.on('data', (d) => (buf += d));
      res.on('end', () => resolve({ status: res.statusCode, body: JSON.parse(buf || '{}') }));
    });
    r.on('error', reject);
    if (data) r.write(data);
    r.end();
  });
}
const dbBal = (id) => db.prepare('SELECT balance_cents FROM players WHERE id=?').get(id).balance_cents;
let ok = true;
function check(label, a, b) {
  const pass = a === b;
  if (!pass) ok = false;
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${label}: api=${a} db=${b}`);
}

(async () => {
  const name = 'TraceBot_' + Date.now();
  const login = await req('POST', '/api/login', { name });
  const token = login.body.player.token;
  const id = login.body.player.id;
  const start = login.body.player.balanceCents;
  console.log(`\nPlayer ${name} (id=${id}) start balance = ${start}c`);

  // --- ROULETTE: $10 straight up on 17, forced check vs db ---
  let before = dbBal(id);
  let r = await req('POST', '/api/roulette/spin', { bets: [{ type: 'red', numbers: [], amountCents: 1000 }] }, token);
  let expected = before - 1000 + r.body.totalReturn;
  console.log(`Roulette: number=${r.body.result.number} stake=1000 return=${r.body.totalReturn} net=${r.body.netCents}`);
  check('roulette balance', r.body.balanceCents, dbBal(id));
  check('roulette expected math', expected, dbBal(id));

  // --- BACCARAT: $100 on banker ---
  before = dbBal(id);
  r = await req('POST', '/api/baccarat/deal', { bets: { banker: 10000 } }, token);
  expected = before - 10000 + r.body.totalReturn;
  console.log(`Baccarat: outcome=${r.body.result.outcome} return=${r.body.totalReturn}`);
  check('baccarat balance', r.body.balanceCents, dbBal(id));
  check('baccarat expected math', expected, dbBal(id));

  // --- VIDEO POKER: bet 5 credits jacks, hold all, draw ---
  before = dbBal(id);
  let deal = await req('POST', '/api/videopoker/deal', { variant: 'jacksOrBetter', bet: 5 }, token);
  const afterDeal = dbBal(id);
  check('vp debit at deal', deal.body.balanceCents, afterDeal);
  console.log(`Video Poker deal: hand=${deal.body.hand.join(' ')} wager=${deal.body.wagerCents} bal=${afterDeal}`);
  let draw = await req('POST', '/api/videopoker/draw', { handId: deal.body.handId, holds: [false, false, false, false, false] }, token);
  expected = before - deal.body.wagerCents + draw.body.returnCents;
  console.log(`Video Poker draw: final=${draw.body.finalHand.join(' ')} result=${draw.body.result.label} return=${draw.body.returnCents}`);
  check('vp balance', draw.body.balanceCents, dbBal(id));
  check('vp expected math', expected, dbBal(id));

  // --- BLACKJACK: $50, then stand; verify settle vs db ---
  before = dbBal(id);
  let bj = await req('POST', '/api/blackjack/deal', { betCents: 5000 }, token);
  const afterBjDeal = dbBal(id);
  check('bj debit at deal', before - 5000, afterBjDeal);
  // resolve: if insurance offered, decline; then stand until settled
  let round = bj.body.round;
  if (round && round.insuranceOffered) { bj = await req('POST', '/api/blackjack/insurance', { take: false }, token); round = bj.body.round; }
  let guard = 0;
  while (bj.body.round && bj.body.round.phase === 'player' && guard++ < 10) {
    bj = await req('POST', '/api/blackjack/stand', {}, token);
  }
  const settle = bj.body.settlement || { totalReturn: 0, totalStake: 5000 };
  expected = before - settle.totalStake + settle.totalReturn;
  console.log(`Blackjack: totalStake=${settle.totalStake} totalReturn=${settle.totalReturn} bal=${bj.body.balanceCents}`);
  check('bj balance', bj.body.balanceCents, dbBal(id));
  check('bj expected math', expected, dbBal(id));

  // --- CRAPS: $30 pass line, roll until resolved ---
  before = dbBal(id);
  await req('POST', '/api/craps/bet', { type: 'passLine', amountCents: 3000 }, token);
  const afterCrapsBet = dbBal(id);
  check('craps debit at bet', before - 3000, afterCrapsBet);
  let roll = await req('POST', '/api/craps/roll', {}, token);
  let g = 0;
  // roll until pass line resolves (phase back to comeout with no pass line) or a few rolls
  while (g++ < 20 && roll.body.table.bets.passLine > 0) {
    roll = await req('POST', '/api/craps/roll', {}, token);
  }
  console.log(`Craps: last roll=${roll.body.roll.d1}+${roll.body.roll.d2}=${roll.body.roll.total} bal=${roll.body.balanceCents}`);
  check('craps balance', roll.body.balanceCents, dbBal(id));

  console.log(`\n${ok ? '✅ ALL API↔DB MONEY TRACES MATCH' : '❌ MISMATCH DETECTED'}`);
  process.exit(ok ? 0 : 1);
})();
