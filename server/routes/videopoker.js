'use strict';
const express = require('express');
const router = express.Router();
const { auth } = require('./player');
const B = require('../bankroll');
const VP = require('../games/videopoker');
const { buildDeck, shuffle } = require('../games/cards');

// 1 credit = 25 cents (classic quarter machine). Configurable via env.
const CREDIT_VALUE_CENTS = parseInt(process.env.VP_CREDIT_CENTS || '25', 10);

// In-memory hand sessions (single active hand per player). Cleared on draw.
const sessions = new Map();

function variantDeck(variant) {
  return shuffle(buildDeck(variant === 'jokerPoker'));
}

/**
 * POST /api/videopoker/deal
 * body: { variant, bet(1..5) }
 * Debits bet*creditValue atomically, deals 5 cards, stores remaining deck.
 */
router.post('/deal', auth, (req, res) => {
  const variant = req.body.variant;
  const bet = parseInt(req.body.bet, 10);
  if (!['jacksOrBetter', 'deucesWild', 'jokerPoker'].includes(variant)) {
    return res.status(400).json({ error: 'bad variant' });
  }
  if (!(bet >= 1 && bet <= 5)) return res.status(400).json({ error: 'bet must be 1..5 credits' });

  const wagerCents = bet * CREDIT_VALUE_CENTS;
  let balanceCents;
  try {
    balanceCents = B.placeWager(req.player.id, 'videopoker', wagerCents);
  } catch (e) {
    if (e.code === 'INSUFFICIENT_FUNDS') return res.status(402).json({ error: 'insufficient funds' });
    throw e;
  }

  const deck = variantDeck(variant);
  const hand = deck.slice(0, 5);
  const rest = deck.slice(5);
  const handId = `${req.player.id}:${Date.now()}`;
  sessions.set(req.player.id, { handId, variant, bet, wagerCents, hand, rest });

  res.json({ handId, variant, bet, wagerCents, creditValueCents: CREDIT_VALUE_CENTS, hand, balanceCents });
});

/**
 * POST /api/videopoker/draw
 * body: { handId, holds:[bool x5] }
 * Replaces non-held cards, evaluates, credits payout atomically.
 */
router.post('/draw', auth, (req, res) => {
  const s = sessions.get(req.player.id);
  if (!s || s.handId !== req.body.handId) return res.status(409).json({ error: 'no active hand' });
  const holds = req.body.holds || [false, false, false, false, false];

  const final = s.hand.slice();
  let r = 0;
  for (let k = 0; k < 5; k++) {
    if (!holds[k]) final[k] = s.rest[r++];
  }

  const evalRes = VP.evaluate(final, s.variant);
  const payoutCredits = VP.payoutCredits(evalRes.key, s.variant, s.bet);
  const returnCents = payoutCredits * CREDIT_VALUE_CENTS;

  sessions.delete(req.player.id);

  const money = B.settleRound(req.player.id, 'videopoker', s.wagerCents, returnCents, {
    variant: s.variant, bet: s.bet, initial: s.hand, final, result: evalRes.key, payoutCredits,
  });

  res.json({
    finalHand: final,
    result: { key: evalRes.key, label: evalRes.label },
    payoutCredits, returnCents, creditValueCents: CREDIT_VALUE_CENTS,
    netCents: money.netCents, balanceCents: money.balanceCents,
  });
});

// Expose paytables for the UI.
router.get('/paytables', (req, res) => {
  res.json({ paytables: VP.PAYTABLES, labels: VP.LABELS, creditValueCents: CREDIT_VALUE_CENTS });
});

module.exports = router;
