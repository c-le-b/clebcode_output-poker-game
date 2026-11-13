'use strict';
const express = require('express');
const router = express.Router();
const { auth } = require('./player');
const B = require('../bankroll');
const BJ = require('../games/blackjack');
const { buildShoe, shuffle } = require('../games/cards');

const NUM_DECKS = 6;
const PENETRATION = 0.75; // reshuffle after 75% dealt
const STAND_SOFT_17 = true;

// Persistent per-player shoe + active round.
const shoes = new Map();  // playerId -> {cards, idx}
const rounds = new Map(); // playerId -> round state

function getShoe(pid) {
  let s = shoes.get(pid);
  const cut = Math.floor(NUM_DECKS * 52 * PENETRATION);
  if (!s || s.idx >= cut) {
    s = { cards: shuffle(buildShoe(NUM_DECKS)), idx: 0, justShuffled: true };
    shoes.set(pid, s);
  } else { s.justShuffled = false; }
  return s;
}
function draw(pid) {
  const s = shoes.get(pid);
  return s.cards[s.idx++];
}

function handInfo(cards) {
  const v = BJ.handValue(cards);
  return { cards, total: v.total, soft: v.soft, blackjack: v.blackjack, bust: v.bust };
}

// Which actions are legal for the active hand right now.
function legalActions(round) {
  const acts = [];
  if (round.phase !== 'player') return acts;
  const h = round.playerHands[round.active];
  if (!h || h.done) return acts;
  acts.push('hit', 'stand');
  if (h.cards.length === 2) {
    acts.push('double');
    const r0 = h.cards[0].replace(/[SHDC]$/, '').replace('10', 'T');
    const r1 = h.cards[1].replace(/[SHDC]$/, '').replace('10', 'T');
    if (r0 === r1 && round.playerHands.length < 4) acts.push('split');
    if (round.allowSurrender) acts.push('surrender');
  }
  return acts;
}

function publicRound(round, pid) {
  const showDealer = round.phase !== 'player';
  return {
    roundId: round.roundId,
    phase: round.phase,
    dealer: showDealer ? handInfo(round.dealer)
      : { cards: [round.dealer[0], 'BACK'], total: BJ.handValue([round.dealer[0]]).total, hole: true },
    hands: round.playerHands.map((h, i) => ({
      cards: h.cards, bet: h.bet, ...BJ.handValue(h.cards),
      done: h.done, doubled: h.doubled, split: h.splitAce || h.split, surrendered: h.surrendered,
    })),
    active: round.active,
    legal: legalActions(round),
    insuranceOffered: round.insuranceOffered,
    justShuffled: !!round.justShuffled,
  };
}

async function maybeSettle(round, pid, res) {
  // Advance to next unfinished hand; if all done, dealer plays + settle.
  while (round.active < round.playerHands.length && round.playerHands[round.active].done) round.active++;
  if (round.active < round.playerHands.length) {
    return res.json({ round: publicRound(round, pid) });
  }
  // All player hands resolved -> dealer plays (only if any hand still live).
  round.phase = 'dealer';
  const anyLive = round.playerHands.some((h) => !h.bust && !h.surrendered);
  if (anyLive) round.dealer = BJ.playDealer(round.dealer, () => draw(pid), STAND_SOFT_17);

  let totalReturn = 0;
  const perHand = round.playerHands.map((h) => {
    const ret = BJ.settleHand(h.cards, round.dealer, {
      wagerCents: h.bet, surrendered: h.surrendered, doubled: h.doubled,
      splitAce: h.splitAce, isBlackjackNatural: h.blackjack,
    });
    totalReturn += ret;
    return { bet: h.bet, returnCents: ret };
  });
  // Insurance settle
  let insuranceReturn = 0;
  if (round.insurance > 0) {
    insuranceReturn = BJ.settleInsurance(round.dealer, round.insurance);
    totalReturn += insuranceReturn;
  }

  const totalStake = round.totalStake;
  const money = B.settleRound(pid, 'blackjack', totalStake, totalReturn, {
    dealer: round.dealer, hands: round.playerHands.map((h) => h.cards),
    perHand, insurance: round.insurance, insuranceReturn,
  });
  rounds.delete(pid);
  res.json({
    round: { ...publicRound({ ...round, phase: 'settled' }, pid), phase: 'settled' },
    settlement: { perHand, insuranceReturn, totalStake, totalReturn },
    netCents: money.netCents, balanceCents: money.balanceCents,
  });
}

// ---- DEAL ----
router.post('/deal', auth, (req, res) => {
  const pid = req.player.id;
  const bet = parseInt(req.body.betCents, 10);
  const allowSurrender = !!req.body.allowSurrender;
  if (!Number.isInteger(bet) || bet <= 0) return res.status(400).json({ error: 'bad bet' });
  if (rounds.has(pid)) return res.status(409).json({ error: 'round in progress' });

  let balanceCents;
  try { balanceCents = B.placeWager(pid, 'blackjack', bet); }
  catch (e) {
    if (e.code === 'INSUFFICIENT_FUNDS') return res.status(402).json({ error: 'insufficient funds' });
    throw e;
  }

  const s = getShoe(pid);
  const p1 = draw(pid), d1 = draw(pid), p2 = draw(pid), d2 = draw(pid);
  const round = {
    roundId: `${pid}:${Date.now()}`, phase: 'player', active: 0,
    dealer: [d1, d2],
    playerHands: [{ cards: [p1, p2], bet, done: false, doubled: false, splitAce: false, split: false, surrendered: false, blackjack: BJ.handValue([p1, p2]).blackjack }],
    totalStake: bet, insurance: 0, insuranceOffered: false,
    allowSurrender, justShuffled: s.justShuffled,
  };

  // Insurance offer if dealer up-card is Ace.
  const upRank = d1.replace(/[SHDC]$/, '');
  if (upRank === 'A') { round.insuranceOffered = true; }

  // Immediate settle if player has natural and no insurance decision pending
  rounds.set(pid, round);

  if (round.playerHands[0].blackjack && !round.insuranceOffered) {
    return maybeSettle(round, pid, res);
  }
  res.json({ round: publicRound(round, pid), balanceCents });
});

// ---- INSURANCE (take/decline) ----
router.post('/insurance', auth, (req, res) => {
  const pid = req.player.id;
  const round = rounds.get(pid);
  if (!round || !round.insuranceOffered) return res.status(409).json({ error: 'no insurance offer' });
  const take = !!req.body.take;
  round.insuranceOffered = false;
  if (take) {
    const insBet = Math.floor(round.playerHands[0].bet / 2);
    try { B.placeWager(pid, 'blackjack', insBet); }
    catch (e) {
      if (e.code === 'INSUFFICIENT_FUNDS') return res.status(402).json({ error: 'insufficient funds' });
      throw e;
    }
    round.insurance = insBet;
    round.totalStake += insBet;
  }
  // If player has blackjack, settle now.
  if (round.playerHands[0].blackjack) return maybeSettle(round, pid, res);
  res.json({ round: publicRound(round, pid) });
});

function activeHand(round) { return round.playerHands[round.active]; }

// ---- HIT ----
router.post('/hit', auth, (req, res) => {
  const pid = req.player.id;
  const round = rounds.get(pid);
  if (!round || !legalActions(round).includes('hit')) return res.status(409).json({ error: 'illegal' });
  const h = activeHand(round);
  h.cards.push(draw(pid));
  const v = BJ.handValue(h.cards);
  if (v.bust || v.total === 21) h.done = true;
  if (h.done) return maybeSettle(round, pid, res);
  res.json({ round: publicRound(round, pid) });
});

// ---- STAND ----
router.post('/stand', auth, (req, res) => {
  const pid = req.player.id;
  const round = rounds.get(pid);
  if (!round || !legalActions(round).includes('stand')) return res.status(409).json({ error: 'illegal' });
  activeHand(round).done = true;
  round.active++;
  return maybeSettle(round, pid, res);
});

// ---- DOUBLE ----
router.post('/double', auth, (req, res) => {
  const pid = req.player.id;
  const round = rounds.get(pid);
  if (!round || !legalActions(round).includes('double')) return res.status(409).json({ error: 'illegal' });
  const h = activeHand(round);
  try { B.placeWager(pid, 'blackjack', h.bet); }
  catch (e) {
    if (e.code === 'INSUFFICIENT_FUNDS') return res.status(402).json({ error: 'insufficient funds' });
    throw e;
  }
  round.totalStake += h.bet;
  h.bet *= 2; h.doubled = true;
  h.cards.push(draw(pid));
  h.done = true;
  round.active++;
  return maybeSettle(round, pid, res);
});

// ---- SPLIT ----
router.post('/split', auth, (req, res) => {
  const pid = req.player.id;
  const round = rounds.get(pid);
  if (!round || !legalActions(round).includes('split')) return res.status(409).json({ error: 'illegal' });
  const h = activeHand(round);
  try { B.placeWager(pid, 'blackjack', h.bet); }
  catch (e) {
    if (e.code === 'INSUFFICIENT_FUNDS') return res.status(402).json({ error: 'insufficient funds' });
    throw e;
  }
  round.totalStake += h.bet;
  const isAce = h.cards[0].replace(/[SHDC]$/, '') === 'A';
  const c2 = h.cards.pop();
  const newHand = { cards: [c2, draw(pid)], bet: h.bet, done: false, doubled: false, splitAce: isAce, split: true, surrendered: false, blackjack: false };
  h.cards.push(draw(pid));
  h.split = true; h.splitAce = isAce;
  // Insert new hand right after current
  round.playerHands.splice(round.active + 1, 0, newHand);
  // Split aces: one card each, both auto-stand.
  if (isAce) {
    h.done = true; newHand.done = true;
    round.active++;
    return maybeSettle(round, pid, res);
  }
  res.json({ round: publicRound(round, pid) });
});

// ---- SURRENDER ----
router.post('/surrender', auth, (req, res) => {
  const pid = req.player.id;
  const round = rounds.get(pid);
  if (!round || !legalActions(round).includes('surrender')) return res.status(409).json({ error: 'illegal' });
  const h = activeHand(round);
  h.surrendered = true; h.done = true;
  round.active++;
  return maybeSettle(round, pid, res);
});

module.exports = router;
