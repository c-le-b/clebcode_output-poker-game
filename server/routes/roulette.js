'use strict';
const express = require('express');
const router = express.Router();
const { auth } = require('./player');
const B = require('../bankroll');
const R = require('../games/roulette');
const { assertCents } = require('../games/money');

/**
 * POST /api/roulette/spin
 * body: { bets:[{type, numbers, amountCents}], american:false }
 * Server determines the spin, resolves atomically, returns result + balance.
 * The CLIENT holds the result and animates before revealing.
 */
router.post('/spin', auth, (req, res) => {
  const { bets = [], american = false } = req.body;
  if (!Array.isArray(bets) || bets.length === 0) return res.status(400).json({ error: 'no bets' });

  let totalStake = 0;
  for (const b of bets) {
    try { assertCents(b.amountCents, 'bet'); } catch (e) { return res.status(400).json({ error: e.message }); }
    if (b.amountCents <= 0) return res.status(400).json({ error: 'bet must be positive' });
    totalStake += b.amountCents;
  }

  const { number, pocketIndex } = R.spin(american);
  const resolved = R.resolve(bets, number);

  try {
    const money = B.resolveRound(req.player.id, 'roulette', totalStake, resolved.totalReturn, {
      number, bets: resolved.breakdown, american,
    });
    res.json({
      result: { number, pocketIndex, american },
      breakdown: resolved.breakdown,
      totalStake, totalReturn: resolved.totalReturn,
      netCents: money.netCents,
      balanceCents: money.balanceCents,
    });
  } catch (e) {
    if (e.code === 'INSUFFICIENT_FUNDS') return res.status(402).json({ error: 'insufficient funds' });
    throw e;
  }
});

module.exports = router;
