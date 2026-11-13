'use strict';
/**
 * roulette.js — European (single-zero) and American (double-zero) roulette.
 * Pure logic: spin RNG + payout evaluation in integer cents.
 *
 * Payout convention: `payout` returned is the TOTAL returned to the player
 * for a winning bet = stake + winnings (stake * (ratio + 1)). Losing bets
 * return 0. This keeps the money math a single "credit" per resolution.
 */
const { randInt } = require('./cards');

// Physical pocket order on a real European wheel (0 at top, clockwise).
const EUROPEAN_WHEEL = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5,
  24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26,
];
// American wheel order (00 represented as '00').
const AMERICAN_WHEEL = [
  0, 28, 9, 26, 30, 11, 7, 20, 32, 17, 5, 22, 34, 15, 3, 24, 36, 13, 1, '00',
  27, 10, 25, 29, 12, 8, 19, 31, 18, 6, 21, 33, 16, 4, 23, 35, 14, 2,
];

const RED_NUMBERS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);

// Winning multiplier (winnings-to-1). Total return = stake * (ratio + 1).
const PAYOUT_RATIO = {
  straight: 35, split: 17, street: 11, corner: 8, sixline: 5, basket: 6,
  column: 2, dozen: 2, red: 1, black: 1, odd: 1, even: 1, high: 1, low: 1,
};

function wheel(american = false) { return american ? AMERICAN_WHEEL : EUROPEAN_WHEEL; }

function isRed(n) { return RED_NUMBERS.has(n); }

/** Spin: returns { number, pocketIndex } using unbiased RNG. */
function spin(american = false, rng = randInt) {
  const w = wheel(american);
  const idx = rng(w.length);
  return { number: w[idx], pocketIndex: idx };
}

/**
 * Does a single bet win against `num`?
 * bet = { type, numbers:[...], amountCents }
 * `numbers` holds the specific covered pockets for inside bets, or the
 * group id for column/dozen. Zero/00 lose all outside even-money bets.
 */
function betWins(bet, num) {
  const t = bet.type;
  const n = num; // may be 0 or '00'
  const isZero = n === 0 || n === '00';
  switch (t) {
    case 'straight': return bet.numbers.includes(n);
    case 'split':
    case 'street':
    case 'corner':
    case 'sixline':
    case 'basket':
      return bet.numbers.includes(n);
    case 'column': {
      if (isZero) return false;
      // bet.numbers = [columnId 1..3]
      const col = ((n - 1) % 3) + 1;
      return bet.numbers[0] === col;
    }
    case 'dozen': {
      if (isZero) return false;
      const dz = Math.ceil(n / 12); // 1..3
      return bet.numbers[0] === dz;
    }
    case 'red': return !isZero && isRed(n);
    case 'black': return !isZero && !isRed(n);
    case 'odd': return !isZero && n % 2 === 1;
    case 'even': return !isZero && n % 2 === 0;
    case 'high': return !isZero && n >= 19 && n <= 36;
    case 'low': return !isZero && n >= 1 && n <= 18;
    default: throw new Error(`Unknown bet type: ${t}`);
  }
}

/** Total return in cents for a single bet given winning number. */
function betPayout(bet, num) {
  if (!betWins(bet, num)) return 0;
  const ratio = PAYOUT_RATIO[bet.type];
  if (ratio == null) throw new Error(`No payout ratio for ${bet.type}`);
  return bet.amountCents * (ratio + 1);
}

/** Resolve a list of bets. Returns { number, totalStake, totalReturn, breakdown }. */
function resolve(bets, num) {
  let totalStake = 0, totalReturn = 0;
  const breakdown = bets.map((b) => {
    const ret = betPayout(b, num);
    totalStake += b.amountCents;
    totalReturn += ret;
    return { ...b, won: ret > 0, returnCents: ret };
  });
  return { number: num, totalStake, totalReturn, breakdown };
}

module.exports = {
  EUROPEAN_WHEEL, AMERICAN_WHEEL, RED_NUMBERS, PAYOUT_RATIO,
  wheel, isRed, spin, betWins, betPayout, resolve,
};
