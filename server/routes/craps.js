'use strict';
const express = require('express');
const router = express.Router();
const { auth } = require('./player');
const B = require('../bankroll');
const C = require('../games/craps');

// Persistent per-player table state.
const tables = new Map();

function freshTable() {
  return {
    phase: 'comeout', point: null,
    passLine: 0, passOdds: 0,
    dontPass: 0, dontOdds: 0,
    place: {}, // number -> stake
    come: {}, // point -> {stake, odds}
    comeWaiting: 0,
    dontCome: {}, dontComeWaiting: 0,
    field: 0, // one-roll, set each roll then cleared
    stakeOnTable: 0,
  };
}
function getTable(pid) {
  let t = tables.get(pid);
  if (!t) { t = freshTable(); tables.set(pid, t); }
  return t;
}

function publicTable(t) {
  return {
    phase: t.phase, point: t.point,
    bets: {
      passLine: t.passLine, passOdds: t.passOdds,
      dontPass: t.dontPass, dontOdds: t.dontOdds,
      place: t.place, come: t.come, comeWaiting: t.comeWaiting,
      dontCome: t.dontCome, dontComeWaiting: t.dontComeWaiting,
      field: t.field,
    },
    stakeOnTable: t.stakeOnTable,
  };
}

// ---- PLACE BETS ----
router.post('/bet', auth, (req, res) => {
  const pid = req.player.id;
  const t = getTable(pid);
  const { type, number, amountCents } = req.body;
  const amt = parseInt(amountCents, 10);
  if (!Number.isInteger(amt) || amt <= 0) return res.status(400).json({ error: 'bad amount' });

  // Phase legality
  const comeout = t.phase === 'comeout';
  if (type === 'passLine' && !comeout) return res.status(409).json({ error: 'Pass Line only on come-out' });
  if (type === 'dontPass' && !comeout) return res.status(409).json({ error: "Don't Pass only on come-out" });
  if (type === 'passOdds' && (comeout || t.passLine === 0)) return res.status(409).json({ error: 'need pass line + point' });
  if (type === 'dontOdds' && (comeout || t.dontPass === 0)) return res.status(409).json({ error: "need don't pass + point" });
  if ((type === 'come' || type === 'dontCome') && comeout) return res.status(409).json({ error: 'Come bets only during point' });

  try { B.placeWager(pid, 'craps', amt); }
  catch (e) {
    if (e.code === 'INSUFFICIENT_FUNDS') return res.status(402).json({ error: 'insufficient funds' });
    throw e;
  }
  t.stakeOnTable += amt;

  switch (type) {
    case 'passLine': t.passLine += amt; break;
    case 'dontPass': t.dontPass += amt; break;
    case 'passOdds': t.passOdds += amt; break;
    case 'dontOdds': t.dontOdds += amt; break;
    case 'field': t.field += amt; break;
    case 'come': t.comeWaiting += amt; break;
    case 'dontCome': t.dontComeWaiting += amt; break;
    case 'place': {
      const n = parseInt(number, 10);
      if (![4, 5, 6, 8, 9, 10].includes(n)) return res.status(400).json({ error: 'bad place number' });
      t.place[n] = (t.place[n] || 0) + amt; break;
    }
    default: return res.status(400).json({ error: 'unknown bet' });
  }
  res.json({ table: publicTable(t) });
});

// ---- ROLL ----
router.post('/roll', auth, (req, res) => {
  const pid = req.player.id;
  const t = getTable(pid);
  const { d1, d2, total } = C.rollDice();

  let resolvedStake = 0, resolvedReturn = 0;
  const events = [];
  const resolve = (label, stake, ret) => { resolvedStake += stake; resolvedReturn += ret; events.push({ label, stake, returnCents: ret, won: ret > stake }); };

  // FIELD (one-roll, always resolves)
  if (t.field > 0) {
    const ret = C.fieldPayout(t.field, total);
    resolve('Field', t.field, ret);
    t.field = 0;
  }

  if (t.phase === 'comeout') {
    const r = C.comeOutResult(total);
    // Pass line
    if (t.passLine > 0) {
      if (r === 'win') { resolve('Pass Line', t.passLine, t.passLine * 2); t.passLine = 0; }
      else if (r === 'lose') { resolve('Pass Line', t.passLine, 0); t.passLine = 0; }
    }
    // Don't pass (12 is a push -> stake returned)
    if (t.dontPass > 0) {
      if (r === 'win') { resolve("Don't Pass", t.dontPass, 0); t.dontPass = 0; }
      else if (r === 'lose') {
        if (total === 12) { resolve("Don't Pass (bar 12 push)", t.dontPass, t.dontPass); t.dontPass = 0; }
        else { resolve("Don't Pass", t.dontPass, t.dontPass * 2); t.dontPass = 0; }
      }
    }
    if (r === 'point') { t.phase = 'point'; t.point = total; }
  } else {
    // POINT phase
    const p = t.point;
    if (total === 7) {
      // Seven-out: pass loses, place loses, come points lose; don't pass/odds win.
      if (t.passLine > 0) { resolve('Pass Line', t.passLine, 0); t.passLine = 0; }
      if (t.passOdds > 0) { resolve('Pass Odds', t.passOdds, 0); t.passOdds = 0; }
      for (const n of Object.keys(t.place)) { resolve(`Place ${n}`, t.place[n], 0); }
      t.place = {};
      // Don't pass wins 1:1, don't odds win at lay odds
      if (t.dontPass > 0) { resolve("Don't Pass", t.dontPass, t.dontPass * 2); t.dontPass = 0; }
      if (t.dontOdds > 0) { resolve("Don't Odds", t.dontOdds, C.layOddsPayout(t.dontOdds, p, true)); t.dontOdds = 0; }
      // Come points lose; don't come points win
      for (const cp of Object.keys(t.come)) { resolve(`Come ${cp}`, t.come[cp].stake + t.come[cp].odds, 0); }
      t.come = {};
      for (const dp of Object.keys(t.dontCome)) {
        const stake = t.dontCome[dp];
        resolve(`Don't Come ${dp}`, stake, stake * 2);
      }
      t.dontCome = {};
      // Waiting come/dont-come on a 7: come loses, dont come wins
      if (t.comeWaiting > 0) { resolve('Come', t.comeWaiting, 0); t.comeWaiting = 0; }
      if (t.dontComeWaiting > 0) { resolve("Don't Come", t.dontComeWaiting, t.dontComeWaiting * 2); t.dontComeWaiting = 0; }
      t.phase = 'comeout'; t.point = null;
    } else {
      // Point made?
      if (total === p) {
        if (t.passLine > 0) { resolve('Pass Line', t.passLine, t.passLine * 2); t.passLine = 0; }
        if (t.passOdds > 0) { resolve('Pass Odds', t.passOdds, C.oddsPayout(t.passOdds, p, true)); t.passOdds = 0; }
        if (t.dontPass > 0) { resolve("Don't Pass", t.dontPass, 0); t.dontPass = 0; }
        if (t.dontOdds > 0) { resolve("Don't Odds", t.dontOdds, 0); t.dontOdds = 0; }
        t.phase = 'comeout'; t.point = null;
      }
      // Place bets hit on their number (stay working; winnings credited, stake stays)
      if (t.place[total]) {
        const stake = t.place[total];
        const ret = C.placePayout(stake, total, true);
        // credit winnings only; stake remains on table
        resolve(`Place ${total}`, 0, ret - stake);
      }
      // Come bets
      if (t.comeWaiting > 0) {
        const r = C.comeOutResult(total);
        if (r === 'win') { resolve('Come', t.comeWaiting, t.comeWaiting * 2); t.comeWaiting = 0; }
        else if (r === 'lose') { resolve('Come', t.comeWaiting, 0); t.comeWaiting = 0; }
        else { t.come[total] = { stake: (t.come[total]?.stake || 0) + t.comeWaiting, odds: 0 }; t.comeWaiting = 0; }
      } else if (t.come[total]) {
        // come point repeats -> wins 1:1 (+odds true)
        const cb = t.come[total];
        let ret = cb.stake * 2;
        if (cb.odds > 0) ret += C.oddsPayout(cb.odds, total, true);
        resolve(`Come ${total}`, cb.stake + cb.odds, ret);
        delete t.come[total];
      }
      // Don't come
      if (t.dontComeWaiting > 0) {
        const r = C.comeOutResult(total);
        if (r === 'win') { resolve("Don't Come", t.dontComeWaiting, 0); t.dontComeWaiting = 0; }
        else if (r === 'lose') {
          if (total === 12) { resolve("Don't Come (push)", t.dontComeWaiting, t.dontComeWaiting); }
          else { resolve("Don't Come", t.dontComeWaiting, t.dontComeWaiting * 2); }
          t.dontComeWaiting = 0;
        } else { t.dontCome[total] = (t.dontCome[total] || 0) + t.dontComeWaiting; t.dontComeWaiting = 0; }
      } else if (t.dontCome[total]) {
        resolve(`Don't Come ${total}`, t.dontCome[total], 0);
        delete t.dontCome[total];
      }
    }
  }

  // Recompute stake still on table.
  t.stakeOnTable = t.passLine + t.passOdds + t.dontPass + t.dontOdds + t.field
    + Object.values(t.place).reduce((a, b) => a + b, 0)
    + t.comeWaiting + t.dontComeWaiting
    + Object.values(t.come).reduce((a, c) => a + c.stake + c.odds, 0)
    + Object.values(t.dontCome).reduce((a, b) => a + b, 0);

  const money = B.settleRound(pid, 'craps', resolvedStake, resolvedReturn, {
    d1, d2, total, events, phase: t.phase, point: t.point,
  });

  res.json({
    roll: { d1, d2, total },
    events,
    table: publicTable(t),
    resolvedStake, resolvedReturn,
    netCents: money.netCents, balanceCents: money.balanceCents,
  });
});

// Clear all working bets (returns nothing; for a fresh start UI convenience).
router.post('/reset', auth, (req, res) => {
  tables.set(pid_of(req), freshTable());
  res.json({ table: publicTable(getTable(req.player.id)) });
});
function pid_of(req) { return req.player.id; }

module.exports = router;
