'use strict';
/**
 * bankroll.js — THE single source of truth for money.
 *
 * Every bet placement + resolution goes through `resolveRound`, which runs
 * inside ONE better-sqlite3 transaction: it re-reads the balance, rejects
 * over-balance bets, debits the stake, credits the return, updates lifetime
 * + per-game stats, and appends a history row — all atomically. A crash mid
 * sequence rolls the whole thing back.
 */
const crypto = require('crypto');
const { db, STARTING_BANKROLL } = require('./db');
const { assertCents } = require('./games/money');

const now = () => Date.now();
const genToken = () => crypto.randomBytes(16).toString('hex');

// ---- Prepared statements ----
const qPlayerByToken = db.prepare('SELECT * FROM players WHERE token = ?');
const qPlayerByName = db.prepare('SELECT * FROM players WHERE name = ?');
const qInsertPlayer = db.prepare(
  `INSERT INTO players (name, token, balance_cents, created_at, updated_at)
   VALUES (@name, @token, @balance, @ts, @ts)`
);
const qUpdateBalance = db.prepare(
  `UPDATE players SET balance_cents=@balance, total_wagered=total_wagered+@wagered,
     total_won=total_won+@won, total_lost=total_lost+@lost, updated_at=@ts WHERE id=@id`
);
const qGetStats = db.prepare('SELECT * FROM game_stats WHERE player_id=? AND game=?');
const qUpsertStatsInsert = db.prepare(
  `INSERT INTO game_stats (player_id, game) VALUES (?, ?)
   ON CONFLICT(player_id, game) DO NOTHING`
);
const qUpdateStats = db.prepare(
  `UPDATE game_stats SET hands_played=hands_played+1, wins=wins+@win, losses=losses+@loss,
     pushes=pushes+@push, biggest_win=MAX(biggest_win,@bwin), biggest_loss=MAX(biggest_loss,@bloss),
     wagered=wagered+@wagered, won=won+@won WHERE player_id=@pid AND game=@game`
);
const qInsertHistory = db.prepare(
  `INSERT INTO history (player_id, ts, game, bet_cents, return_cents, net_cents, balance_after, detail)
   VALUES (@pid, @ts, @game, @bet, @ret, @net, @bal, @detail)`
);
const qHistory = db.prepare('SELECT * FROM history WHERE player_id=? ORDER BY ts DESC LIMIT ?');
const qAllStats = db.prepare('SELECT * FROM game_stats WHERE player_id=?');

/** Get-or-create a player profile by name; returns the full row. */
function getOrCreatePlayer(name) {
  name = String(name || '').trim().slice(0, 40) || 'Player';
  let p = qPlayerByName.get(name);
  if (!p) {
    const token = genToken();
    const info = qInsertPlayer.run({ name, token, balance: STARTING_BANKROLL, ts: now() });
    p = db.prepare('SELECT * FROM players WHERE id=?').get(info.lastInsertRowid);
  }
  return p;
}

function getPlayerByToken(token) { return qPlayerByToken.get(token); }

function publicPlayer(p) {
  return {
    id: p.id, name: p.name, token: p.token,
    balanceCents: p.balance_cents,
    totalWagered: p.total_wagered, totalWon: p.total_won, totalLost: p.total_lost,
  };
}

/**
 * Resolve a full round atomically.
 * @param {number} playerId
 * @param {string} game
 * @param {number} betCents   total staked this round (integer cents)
 * @param {number} returnCents total returned this round (integer cents)
 * @param {object} detail     JSON-serialisable round summary
 * @returns {{balanceCents:number, netCents:number, historyId:number}}
 * Throws {code:'INSUFFICIENT_FUNDS'} if bet exceeds current balance.
 */
const resolveRound = db.transaction((playerId, game, betCents, returnCents, detail) => {
  assertCents(betCents, 'betCents');
  assertCents(returnCents, 'returnCents');

  const p = db.prepare('SELECT * FROM players WHERE id=?').get(playerId);
  if (!p) throw Object.assign(new Error('player not found'), { code: 'NO_PLAYER' });

  // SERVER-SIDE guard: never trust the client. Reject over-balance bets.
  if (betCents > p.balance_cents) {
    throw Object.assign(new Error('insufficient funds'), { code: 'INSUFFICIENT_FUNDS' });
  }

  const net = returnCents - betCents;
  const newBalance = p.balance_cents - betCents + returnCents;

  const won = net > 0 ? net : 0;
  const lost = net < 0 ? -net : 0;

  qUpdateBalance.run({
    id: playerId, balance: newBalance, wagered: betCents,
    won, lost, ts: now(),
  });

  qUpsertStatsInsert.run(playerId, game);
  qUpdateStats.run({
    pid: playerId, game,
    win: net > 0 ? 1 : 0, loss: net < 0 ? 1 : 0, push: net === 0 ? 1 : 0,
    bwin: won, bloss: lost, wagered: betCents, won: returnCents,
  });

  const info = qInsertHistory.run({
    pid: playerId, ts: now(), game, bet: betCents, ret: returnCents,
    net, bal: newBalance, detail: JSON.stringify(detail || {}),
  });

  return { balanceCents: newBalance, netCents: net, historyId: info.lastInsertRowid };
});

/** Reset a player's bankroll to the starting amount (does not wipe history/stats). */
const resetBankroll = db.transaction((playerId) => {
  db.prepare('UPDATE players SET balance_cents=?, updated_at=? WHERE id=?')
    .run(STARTING_BANKROLL, now(), playerId);
  return STARTING_BANKROLL;
});

/**
 * Two-phase money for multi-step games (blackjack, craps) where player
 * decisions span several HTTP requests. Each phase is its OWN atomic
 * transaction so the wallet can never be left partially updated.
 */

// Phase 1: debit a wager the instant it is committed. Funds-checked server-side.
const placeWager = db.transaction((playerId, game, wagerCents) => {
  assertCents(wagerCents, 'wagerCents');
  const p = db.prepare('SELECT * FROM players WHERE id=?').get(playerId);
  if (!p) throw Object.assign(new Error('player not found'), { code: 'NO_PLAYER' });
  if (wagerCents > p.balance_cents) {
    throw Object.assign(new Error('insufficient funds'), { code: 'INSUFFICIENT_FUNDS' });
  }
  const newBalance = p.balance_cents - wagerCents;
  db.prepare('UPDATE players SET balance_cents=?, total_wagered=total_wagered+?, updated_at=? WHERE id=?')
    .run(newBalance, wagerCents, now(), playerId);
  qUpsertStatsInsert.run(playerId, game);
  db.prepare('UPDATE game_stats SET wagered=wagered+? WHERE player_id=? AND game=?')
    .run(wagerCents, playerId, game);
  return newBalance;
});

// Phase 2: credit the total return at settlement + finalise stats/history.
const settleRound = db.transaction((playerId, game, totalStake, totalReturn, detail) => {
  assertCents(totalStake, 'totalStake');
  assertCents(totalReturn, 'totalReturn');
  const p = db.prepare('SELECT * FROM players WHERE id=?').get(playerId);
  const newBalance = p.balance_cents + totalReturn; // stake already debited in phase 1
  const net = totalReturn - totalStake;
  const won = net > 0 ? net : 0;
  const lost = net < 0 ? -net : 0;
  db.prepare('UPDATE players SET balance_cents=?, total_won=total_won+?, total_lost=total_lost+?, updated_at=? WHERE id=?')
    .run(newBalance, won, lost, now(), playerId);
  qUpsertStatsInsert.run(playerId, game);
  qUpdateStats.run({
    pid: playerId, game,
    win: net > 0 ? 1 : 0, loss: net < 0 ? 1 : 0, push: net === 0 ? 1 : 0,
    bwin: won, bloss: lost, wagered: 0, won: totalReturn,
  });
  const info = qInsertHistory.run({
    pid: playerId, ts: now(), game, bet: totalStake, ret: totalReturn,
    net, bal: newBalance, detail: JSON.stringify(detail || {}),
  });
  return { balanceCents: newBalance, netCents: net, historyId: info.lastInsertRowid };
});

function getHistory(playerId, limit = 50) { return qHistory.all(playerId, limit); }
function getAllStats(playerId) { return qAllStats.all(playerId); }

module.exports = {
  getOrCreatePlayer, getPlayerByToken, publicPlayer, resolveRound,
  placeWager, settleRound, resetBankroll, getHistory, getAllStats, STARTING_BANKROLL,
};
