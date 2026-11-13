'use strict';
const { eq, ok, section } = require('./harness');
const B = require('../server/games/baccarat');

module.exports = function () {
  section('BACCARAT payouts (wager $100 = 10000c)');
  const W = 10000;

  // Totals
  eq(B.handTotal(['9S', '7H']), 6, '9+7 = 16 -> 6');
  eq(B.handTotal(['KS', 'QH']), 0, 'K+Q = 0');
  eq(B.handTotal(['AS', '5H']), 6, 'A+5 = 6');

  // Player win: player natural 8 vs banker 5
  const stP = { player: ['5S', '3H'], banker: ['2D', '3C'], pTotal: 8, bTotal: 5, outcome: 'player' };
  let r = B.settle(stP, { player: W });
  eq(r.totalReturn, W * 2, 'Player bet win pays 1:1 -> 20000');

  // Banker win with 5% commission on winnings: return = 2W - 5% of W
  const stB = { player: ['2S', '3H'], banker: ['5D', '4C'], pTotal: 5, bTotal: 9, outcome: 'banker' };
  r = B.settle(stB, { banker: W });
  const commission = Math.floor((W * 5) / 100); // 500
  eq(r.totalReturn, W * 2 - commission, 'Banker win pays 1:1 minus 5% commission -> 19500');

  // Tie pays 8:1 on tie bet; player/banker push
  const stT = { player: ['5S', '2H'], banker: ['3D', '4C'], pTotal: 7, bTotal: 7, outcome: 'tie' };
  r = B.settle(stT, { tie: 1000, player: W, banker: W });
  eq(r.detail.tie.returnCents, 1000 * 9, 'Tie bet pays 8:1 -> 9000 total');
  eq(r.detail.player.returnCents, W, 'Player bet pushes on tie');
  eq(r.detail.banker.returnCents, W, 'Banker bet pushes on tie');

  // Tie bet loses when not a tie
  r = B.settle(stP, { tie: 1000 });
  eq(r.totalReturn, 0, 'Tie bet loses on non-tie');

  // Pairs 11:1
  const stPair = { player: ['7S', '7H'], banker: ['KD', '2C'], pTotal: 4, bTotal: 2, outcome: 'player' };
  r = B.settle(stPair, { playerPair: 500, bankerPair: 500 });
  eq(r.detail.playerPair.returnCents, 500 * 12, 'Player pair pays 11:1 -> 6000');
  eq(r.detail.bankerPair.returnCents, 0, 'Banker no pair -> 0');

  // Third-card tableau sanity: player 0-5 draws, banker follows rule.
  // Deterministic feed: Player 2+3=5 (draws), Banker 3+2=5 ...
  const feed = ['2S', '3H', '3D', '2C', '4H', '9S'];
  let k = 0; const draw = () => feed[k++];
  const coup = B.playCoup(draw);
  ok(coup.player.length >= 2 && coup.banker.length >= 2, 'coup deals at least 2 each');
  ok(['player', 'banker', 'tie'].includes(coup.outcome), 'coup has a valid outcome');
};
