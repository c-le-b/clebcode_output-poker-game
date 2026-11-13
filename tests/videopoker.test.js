'use strict';
const { eq, section } = require('./harness');
const VP = require('../server/games/videopoker');

// Helper: evaluate + payout in credits at a bet level.
function pay(hand, variant, bet) {
  const r = VP.evaluate(hand, variant);
  return { key: r.key, credits: VP.payoutCredits(r.key, variant, bet) };
}

module.exports = function () {
  section('VIDEO POKER — Jacks or Better (bet 1, then royal at bet 5)');
  eq(pay(['10S', 'JS', 'QS', 'KS', 'AS'], 'jacksOrBetter', 5), { key: 'royalFlush', credits: 4000 }, 'Royal Flush bet5 -> 4000');
  eq(pay(['5H', '6H', '7H', '8H', '9H'], 'jacksOrBetter', 1), { key: 'straightFlush', credits: 50 }, 'Straight Flush -> 50');
  eq(pay(['9S', '9H', '9D', '9C', '2S'], 'jacksOrBetter', 1), { key: 'fourKind', credits: 25 }, 'Four of a Kind -> 25');
  eq(pay(['9S', '9H', '9D', 'KC', 'KS'], 'jacksOrBetter', 1), { key: 'fullHouse', credits: 9 }, 'Full House -> 9');
  eq(pay(['2H', '5H', '9H', 'JH', 'KH'], 'jacksOrBetter', 1), { key: 'flush', credits: 6 }, 'Flush -> 6');
  eq(pay(['5S', '6H', '7D', '8C', '9S'], 'jacksOrBetter', 1), { key: 'straight', credits: 4 }, 'Straight -> 4');
  eq(pay(['9S', '9H', '9D', 'KC', '2S'], 'jacksOrBetter', 1), { key: 'threeKind', credits: 3 }, 'Three of a Kind -> 3');
  eq(pay(['9S', '9H', 'KD', 'KC', '2S'], 'jacksOrBetter', 1), { key: 'twoPair', credits: 2 }, 'Two Pair -> 2');
  eq(pay(['JS', 'JH', '3D', '7C', '9S'], 'jacksOrBetter', 1), { key: 'jacksOrBetter', credits: 1 }, 'Jacks -> 1');
  eq(pay(['9S', '9H', '3D', '7C', '5S'], 'jacksOrBetter', 1), { key: null, credits: 0 }, 'Low pair -> nothing');
  eq(pay(['TS', 'JS', 'QS', 'KS', 'AS'].map(c => c.replace('T', '10')), 'jacksOrBetter', 1), { key: 'royalFlush', credits: 250 }, 'Royal bet1 -> 250');

  section('VIDEO POKER — Deuces Wild');
  eq(pay(['10S', 'JS', 'QS', 'KS', 'AS'], 'deucesWild', 5), { key: 'royalFlush', credits: 4000 }, 'Natural Royal bet5 -> 4000');
  eq(pay(['2S', '2H', '2D', '2C', 'AS'], 'deucesWild', 1), { key: 'fourDeuces', credits: 200 }, 'Four Deuces -> 200');
  eq(pay(['2S', 'JS', 'QS', 'KS', 'AS'], 'deucesWild', 1), { key: 'wildRoyal', credits: 25 }, 'Wild Royal -> 25');
  eq(pay(['2S', '2H', '9D', '9C', '9S'], 'deucesWild', 1), { key: 'fiveKind', credits: 15 }, 'Five of a Kind -> 15');
  eq(pay(['2S', '6H', '7H', '8H', '9H'], 'deucesWild', 1), { key: 'straightFlush', credits: 9 }, 'Wild Straight Flush -> 9');
  eq(pay(['2S', '9H', '9D', '9C', '4S'], 'deucesWild', 1), { key: 'fourKind', credits: 5 }, 'Deuce + trip 9s -> four of a kind 5');
  eq(pay(['2S', '9H', '9D', '4C', '7S'], 'deucesWild', 1), { key: 'threeKind', credits: 1 }, 'Deuce + pair 9s -> three of a kind 1');
  eq(pay(['2S', '9H', '9D', '4C', '4S'], 'deucesWild', 1), { key: 'fullHouse', credits: 3 }, 'Wild fills full house -> 3');
  eq(pay(['2S', '9H', '9D', '9C', 'KS'], 'deucesWild', 1), { key: 'fourKind', credits: 5 }, 'Wild completes 4 of a kind -> 5');
  // Wild-specific: deuce upgrades a pair to trips
  const trip = VP.evaluate(['2S', '5H', '5D', '9C', 'KS'], 'deucesWild');
  eq(trip.key, 'threeKind', 'Deuce upgrades pair -> three of a kind');

  section('VIDEO POKER — Joker Poker (Kings or Better)');
  eq(pay(['10S', 'JS', 'QS', 'KS', 'AS'], 'jokerPoker', 5), { key: 'royalFlush', credits: 4000 }, 'Natural Royal bet5 -> 4000');
  eq(pay(['XJ', '9H', '9D', '9C', '9S'], 'jokerPoker', 1), { key: 'fiveKind', credits: 200 }, 'Joker Five of a Kind -> 200');
  eq(pay(['XJ', 'JS', 'QS', 'KS', 'AS'], 'jokerPoker', 1), { key: 'wildRoyal', credits: 100 }, 'Joker Wild Royal -> 100');
  eq(pay(['XJ', '6H', '7H', '8H', '9H'], 'jokerPoker', 1), { key: 'straightFlush', credits: 50 }, 'Joker Straight Flush -> 50');
  eq(pay(['XJ', '9H', '9D', '9C', 'KS'], 'jokerPoker', 1), { key: 'fourKind', credits: 20 }, 'Joker Four of a Kind -> 20');
  eq(pay(['XJ', '9H', '9D', '4C', '4S'], 'jokerPoker', 1), { key: 'fullHouse', credits: 7 }, 'Joker Full House -> 7');
  eq(pay(['XJ', '2H', '5H', '9H', 'KH'], 'jokerPoker', 1), { key: 'flush', credits: 5 }, 'Joker Flush -> 5');
  eq(pay(['XJ', '5S', '6H', '7D', '8C'], 'jokerPoker', 1), { key: 'straight', credits: 3 }, 'Joker Straight -> 3');
  eq(pay(['XJ', '9H', '9D', '4C', '7S'], 'jokerPoker', 1), { key: 'threeKind', credits: 2 }, 'Joker three of a kind -> 2');
  eq(pay(['9S', '9H', 'KD', 'KC', '2S'], 'jokerPoker', 1), { key: 'twoPair', credits: 1 }, 'Two Pair -> 1');
  eq(pay(['XJ', 'KH', '3D', '7C', '9S'], 'jokerPoker', 1), { key: 'kingsOrBetter', credits: 1 }, 'Joker+King -> Kings or Better 1');
  eq(pay(['QS', 'QH', '3D', '7C', '9S'], 'jokerPoker', 1), { key: null, credits: 0 }, 'Pair of Queens -> nothing (Kings+ only)');
};
