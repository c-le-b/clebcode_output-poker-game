'use strict';
const { eq, section } = require('./harness');
const C = require('../server/games/craps');

module.exports = function () {
  section('CRAPS payouts');
  const W = 3000; // $30 chosen divisible by 2,3,5,6 for exact true-odds cents

  // Pass line come-out
  eq(C.passComeOutPayout(W, 7), W * 2, 'Pass line wins on 7 (come-out) 1:1');
  eq(C.passComeOutPayout(W, 11), W * 2, 'Pass line wins on 11 (come-out)');
  eq(C.passComeOutPayout(W, 2), 0, 'Pass line loses on 2 (craps)');
  eq(C.passComeOutPayout(W, 12), 0, 'Pass line loses on 12');
  eq(C.comeOutResult(6), 'point', 'establishes point on 6');

  // Point made 1:1
  eq(C.passPointPayout(W, true), W * 2, 'Point made pays 1:1');
  eq(C.passPointPayout(W, false), 0, 'Seven-out loses');

  // True odds at each point number (stake chosen divisible for exact cents)
  eq(C.oddsPayout(3000, 4, true), 3000 + 6000, 'Odds on 4 pays 2:1 -> 9000');
  eq(C.oddsPayout(3000, 10, true), 3000 + 6000, 'Odds on 10 pays 2:1 -> 9000');
  eq(C.oddsPayout(3000, 5, true), 3000 + 4500, 'Odds on 5 pays 3:2 -> 7500');
  eq(C.oddsPayout(3000, 9, true), 3000 + 4500, 'Odds on 9 pays 3:2 -> 7500');
  eq(C.oddsPayout(3000, 6, true), 3000 + 3600, 'Odds on 6 pays 6:5 -> 6600');
  eq(C.oddsPayout(3000, 8, true), 3000 + 3600, 'Odds on 8 pays 6:5 -> 6600');

  // Don't-pass lay odds (7 out wins)
  eq(C.layOddsPayout(6000, 4, true), 6000 + 3000, "Don't lay odds on 4 pays 1:2 -> 9000");

  // Place bets
  eq(C.placePayout(3000, 6, true), 3000 + 3500, 'Place 6 pays 7:6 -> 6500');
  eq(C.placePayout(3000, 5, true), 3000 + 4200, 'Place 5 pays 7:5 -> 7200');
  eq(C.placePayout(3000, 4, true), 3000 + 5400, 'Place 4 pays 9:5 -> 8400');

  // Field bet incl. 2/12 double
  eq(C.fieldPayout(1000, 2), 3000, 'Field: 2 pays 2:1 -> 3000');
  eq(C.fieldPayout(1000, 12), 3000, 'Field: 12 pays 2:1 -> 3000');
  eq(C.fieldPayout(1000, 3), 2000, 'Field: 3 pays 1:1 -> 2000');
  eq(C.fieldPayout(1000, 4), 2000, 'Field: 4 pays 1:1');
  eq(C.fieldPayout(1000, 11), 2000, 'Field: 11 pays 1:1');
  eq(C.fieldPayout(1000, 7), 0, 'Field: 7 loses');
  eq(C.fieldPayout(1000, 5), 0, 'Field: 5 loses');
};
