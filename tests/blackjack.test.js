'use strict';
const { eq, ok, section } = require('./harness');
const BJ = require('../server/games/blackjack');

module.exports = function () {
  section('BLACKJACK payouts (wager $10 = 1000c)');
  const W = 1000;

  // Hand value checks
  eq(BJ.handValue(['AS', 'KS']).total, 21, 'A+K = 21');
  ok(BJ.handValue(['AS', 'KS']).blackjack, 'A+K is blackjack');
  eq(BJ.handValue(['AS', '6H']).total, 17, 'soft 17 total');
  ok(BJ.handValue(['AS', '6H']).soft, 'A+6 is soft');
  eq(BJ.handValue(['AS', '6H', 'KD']).total, 17, 'A+6+K downgrades ace -> 17 hard');
  eq(BJ.handValue(['KS', 'QD', '5C']).total, 25, 'bust total 25');
  ok(BJ.handValue(['KS', 'QD', '5C']).bust, 'K+Q+5 busts');

  // Natural blackjack pays 3:2 => return 2500 on 1000 wager
  eq(BJ.settleHand(['AS', 'KS'], ['9D', '7C'], { wagerCents: W }), 2500, 'blackjack 3:2 returns 2500');
  // Both natural => push
  eq(BJ.settleHand(['AS', 'KS'], ['AD', 'QC'], { wagerCents: W }), W, 'BJ vs BJ push');
  // Dealer natural beats player 20
  eq(BJ.settleHand(['KS', 'QD'], ['AD', 'QC'], { wagerCents: W }), 0, 'dealer BJ beats 20');
  // Regular win
  eq(BJ.settleHand(['KS', 'QD'], ['9D', '8C'], { wagerCents: W }), W * 2, 'player 20 beats 17 -> 2000');
  // Dealer bust
  eq(BJ.settleHand(['KS', '7D'], ['9D', '5C', 'KH'], { wagerCents: W }), W * 2, 'dealer bust -> win 2000');
  // Push
  eq(BJ.settleHand(['KS', '8D'], ['9D', '9C'], { wagerCents: W }), W, 'both 18 push -> 1000');
  // Player bust loses even if dealer busts (player resolves first, but settle checks p.bust)
  eq(BJ.settleHand(['KS', 'QD', '5C'], ['9D', '9C'], { wagerCents: W }), 0, 'player bust -> lose');
  // Surrender returns half
  eq(BJ.settleHand(['KS', '6D'], ['9D', '7C'], { wagerCents: W, surrendered: true }), 500, 'surrender -> 500');

  // Double down: wager passed is already doubled (2000). Win returns 4000.
  eq(BJ.settleHand(['KS', '2D', '9C'], ['9D', '8C'], { wagerCents: 2000, doubled: true }), 4000, 'double win -> 4000');

  // Split hand (ace-split 21 is NOT a natural blackjack)
  eq(BJ.settleHand(['AS', 'KD'], ['9D', '9C'], { wagerCents: W, splitAce: true }), W * 2,
    'split-ace 21 pays 1:1 not 3:2 -> 2000');

  // Insurance (bet 500): dealer BJ pays 2:1 -> return 1500
  eq(BJ.settleInsurance(['AD', 'KC'], 500), 1500, 'insurance vs dealer BJ -> 1500');
  eq(BJ.settleInsurance(['AD', '9C'], 500), 0, 'insurance loses no dealer BJ');

  // Dealer strategy: stands on soft 17 (S17)
  let feed = ['6D']; let i = 0;
  const draw = () => feed[i++];
  const dealer = BJ.playDealer(['AS', '6H'], draw, true); // soft 17 -> stand
  eq(dealer.length, 2, 'S17: dealer stands on soft 17');
};
