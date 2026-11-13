'use strict';
const h = require('./harness');
const only = process.argv[2]; // optional single game name
const suites = {
  roulette: require('./roulette.test'),
  blackjack: require('./blackjack.test'),
  baccarat: require('./baccarat.test'),
  craps: require('./craps.test'),
  videopoker: require('./videopoker.test'),
};
for (const [name, fn] of Object.entries(suites)) {
  if (only && only !== name) continue;
  fn();
}
process.exit(h.report() ? 0 : 1);
