'use strict';
const express = require('express');
const router = express.Router();
const { auth } = require('./player');
const B = require('../bankroll');
const Bac = require('../games/baccarat');
const { buildDeck, shuffle } = require('../games/cards');
const { assertCents } = require('../games/money');

/**
 * POST /api/baccarat/deal
 * body: { bets:{ player, banker, tie, playerPair, bankerPair } } (cents)
 * Deals a full coup server-side, resolves atomically. Client animates reveal.
 */
router.post('/deal', auth, (req, res) => {
  const bets = req.body.bets || {};
  let totalStake = 0;
  for (const k of ['player', 'banker', 'tie', 'playerPair', 'bankerPair']) {
    const v = bets[k] || 0;
    try { assertCents(v, k); } catch (e) { return res.status(400).json({ error: e.message }); }
    if (v < 0) return res.status(400).json({ error: 'negative bet' });
    totalStake += v;
  }
  if (totalStake <= 0) return res.status(400).json({ error: 'no bets' });

  const shoe = shuffle(buildDeck());
  let i = 0;
  const draw = () => shoe[i++];
  const coup = Bac.playCoup(draw);
  const settled = Bac.settle(coup, bets);

  try {
    const money = B.resolveRound(req.player.id, 'baccarat', totalStake, settled.totalReturn, {
      outcome: coup.outcome, pTotal: coup.pTotal, bTotal: coup.bTotal, detail: settled.detail,
    });
    res.json({
      result: {
        player: coup.player, banker: coup.banker,
        pTotal: coup.pTotal, bTotal: coup.bTotal,
        outcome: coup.outcome, natural: coup.natural,
      },
      detail: settled.detail,
      totalStake, totalReturn: settled.totalReturn,
      netCents: money.netCents, balanceCents: money.balanceCents,
    });
  } catch (e) {
    if (e.code === 'INSUFFICIENT_FUNDS') return res.status(402).json({ error: 'insufficient funds' });
    throw e;
  }
});

module.exports = router;
