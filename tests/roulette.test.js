'use strict';
const { eq, section } = require('./harness');
const R = require('../server/games/roulette');

module.exports = function () {
  section('ROULETTE payouts (wager $10 = 1000c)');
  const W = 1000;

  // Winning number 17 (BLACK, odd, low, column 2 [17%3=2], dozen 2).
  eq(R.betPayout({ type: 'straight', numbers: [17], amountCents: W }, 17), W * 36, 'straight up 35:1');
  eq(R.betPayout({ type: 'split', numbers: [17, 20], amountCents: W }, 17), W * 18, 'split 17:1');
  eq(R.betPayout({ type: 'street', numbers: [16, 17, 18], amountCents: W }, 17), W * 12, 'street 11:1');
  eq(R.betPayout({ type: 'corner', numbers: [16, 17, 19, 20], amountCents: W }, 17), W * 9, 'corner 8:1');
  eq(R.betPayout({ type: 'sixline', numbers: [16, 17, 18, 19, 20, 21], amountCents: W }, 17), W * 6, 'six-line 5:1');
  eq(R.betPayout({ type: 'column', numbers: [2], amountCents: W }, 17), W * 3, 'column 2:1 (17 in col2)');
  eq(R.betPayout({ type: 'dozen', numbers: [2], amountCents: W }, 17), W * 3, 'dozen 2:1 (17 in 2nd dozen)');
  eq(R.betPayout({ type: 'black', numbers: [], amountCents: W }, 17), W * 2, 'black 1:1 (17 is black)');
  eq(R.betPayout({ type: 'red', numbers: [], amountCents: W }, 17), 0, 'red loses (17 is black)');
  eq(R.betPayout({ type: 'odd', numbers: [], amountCents: W }, 17), W * 2, 'odd 1:1');
  eq(R.betPayout({ type: 'even', numbers: [], amountCents: W }, 17), 0, 'even loses on odd');
  eq(R.betPayout({ type: 'low', numbers: [], amountCents: W }, 17), W * 2, 'low 1:1 (1-18)');
  eq(R.betPayout({ type: 'high', numbers: [], amountCents: W }, 17), 0, 'high loses (17<19)');
  // Verify a genuinely red number (1) pays on red.
  eq(R.betPayout({ type: 'red', numbers: [], amountCents: W }, 1), W * 2, 'red 1:1 on 1 (red)');

  // Zero behaviour: outside bets lose, straight on 0 wins.
  eq(R.betPayout({ type: 'red', numbers: [], amountCents: W }, 0), 0, 'red loses on 0');
  eq(R.betPayout({ type: 'even', numbers: [], amountCents: W }, 0), 0, 'even loses on 0');
  eq(R.betPayout({ type: 'straight', numbers: [0], amountCents: W }, 0), W * 36, 'straight on 0 wins 35:1');

  // Resolve aggregate
  const res = R.resolve([
    { type: 'red', numbers: [], amountCents: 500 }, // 17 is black -> loses
    { type: 'straight', numbers: [17], amountCents: 500 },
  ], 17);
  eq(res.totalReturn, 0 + 500 * 36, 'aggregate resolve (red loses, straight wins)');
};
