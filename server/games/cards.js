'use strict';
/**
 * cards.js — deck construction + unbiased Fisher-Yates shuffle.
 * Pure, deterministic-when-seeded, and unit-testable.
 */
const crypto = require('crypto');

const SUITS = ['S', 'H', 'D', 'C']; // Spades, Hearts, Diamonds, Clubs
const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];

/** Cryptographically-strong unbiased integer in [0, max). */
function randInt(max) {
  if (max <= 0) throw new RangeError('max must be > 0');
  // Rejection sampling to remove modulo bias.
  const limit = Math.floor(0xffffffff / max) * max;
  let x;
  do {
    x = crypto.randomBytes(4).readUInt32BE(0);
  } while (x >= limit);
  return x % max;
}

/** Build a fresh 52-card deck (optionally include one Joker => 'XJ'). */
function buildDeck(joker = false) {
  const deck = [];
  for (const s of SUITS) for (const r of RANKS) deck.push(r + s);
  if (joker) deck.push('XJ'); // single wild joker
  return deck;
}

/** Build a multi-deck shoe (e.g. 6 or 8 decks) for blackjack. */
function buildShoe(numDecks = 6) {
  const shoe = [];
  for (let i = 0; i < numDecks; i++) shoe.push(...buildDeck(false));
  return shoe;
}

/**
 * Fisher-Yates in-place shuffle.
 * `rng` may be injected for deterministic tests; defaults to CSPRNG.
 */
function shuffle(arr, rng = randInt) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = rng(i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** Parse a card string 'AS' | '10H' | 'XJ' into {rank, suit, isJoker}. */
function parseCard(card) {
  if (card === 'XJ') return { rank: 'X', suit: 'J', isJoker: true };
  const suit = card.slice(-1);
  const rank = card.slice(0, -1);
  return { rank, suit, isJoker: false };
}

/** Numeric rank value; ace high by default. */
function rankValue(rank, aceHigh = true) {
  if (rank === 'A') return aceHigh ? 14 : 1;
  if (rank === 'K') return 13;
  if (rank === 'Q') return 12;
  if (rank === 'J') return 11;
  return parseInt(rank, 10);
}

module.exports = {
  SUITS, RANKS, randInt, buildDeck, buildShoe, shuffle, parseCard, rankValue,
};
