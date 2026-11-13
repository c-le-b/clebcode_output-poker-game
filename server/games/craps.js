'use strict';
/**
 * craps.js — dice + bet resolution with TRUE odds.
 * Money in integer cents. Payouts returned are TOTAL returned (stake+win),
 * 0 on loss, stake on push/return.
 */
const { randInt } = require('./cards');

function rollDice(rng = randInt) {
  const d1 = rng(6) + 1, d2 = rng(6) + 1;
  return { d1, d2, total: d1 + d2 };
}

// True odds multipliers (winnings-to-stake) for Pass/Come odds bets.
const TRUE_ODDS = { 4: [2, 1], 5: [3, 2], 6: [6, 5], 8: [6, 5], 9: [3, 2], 10: [2, 1] };
// Don't-pass/Don't-come lay odds (winnings-to-stake), inverse of above.
const LAY_ODDS = { 4: [1, 2], 5: [2, 3], 6: [5, 6], 8: [5, 6], 9: [2, 3], 10: [1, 2] };
// Place bet payouts (winnings-to-stake) — house-edge version standard.
const PLACE_ODDS = { 4: [9, 5], 5: [7, 5], 6: [7, 6], 8: [7, 6], 9: [7, 5], 10: [9, 5] };

/** Pass line on come-out. Returns 'win' | 'lose' | 'point'. */
function comeOutResult(total) {
  if (total === 7 || total === 11) return 'win';
  if (total === 2 || total === 3 || total === 12) return 'lose';
  return 'point';
}

/** Pass line total return for a come-out win (1:1). */
function passComeOutPayout(stake, total) {
  return comeOutResult(total) === 'win' ? stake * 2 : 0;
}

/** Point-made pass line payout (1:1). */
function passPointPayout(stake, made) {
  return made ? stake * 2 : 0;
}

/** True-odds bet total return when point is made. */
function oddsPayout(stake, point, made) {
  if (!made) return 0;
  const [num, den] = TRUE_ODDS[point];
  // winnings = stake * num/den ; require stake divisible by den for exact cents.
  const winnings = Math.floor((stake * num) / den);
  return stake + winnings;
}

/** Don't-pass lay odds total return when 7 rolls before point. */
function layOddsPayout(stake, point, sevenOut) {
  if (!sevenOut) return 0;
  const [num, den] = LAY_ODDS[point];
  const winnings = Math.floor((stake * num) / den);
  return stake + winnings;
}

/** Place bet total return if the place number hits. */
function placePayout(stake, number, hit) {
  if (!hit) return 0;
  const [num, den] = PLACE_ODDS[number];
  const winnings = Math.floor((stake * num) / den);
  return stake + winnings;
}

/**
 * Field bet: wins on 2,3,4,9,10,11,12. 2 and 12 pay double (2:1), rest 1:1.
 * Returns total return in cents.
 */
function fieldPayout(stake, total) {
  if (total === 2 || total === 12) return stake * 3; // 2:1 => stake + 2*stake
  if ([3, 4, 9, 10, 11].includes(total)) return stake * 2; // 1:1
  return 0; // 5,6,7,8 lose
}

module.exports = {
  rollDice, TRUE_ODDS, LAY_ODDS, PLACE_ODDS, comeOutResult,
  passComeOutPayout, passPointPayout, oddsPayout, layOddsPayout,
  placePayout, fieldPayout,
};
