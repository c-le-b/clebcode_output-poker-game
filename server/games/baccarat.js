'use strict';
/**
 * baccarat.js — Punto Banco. Correct third-card drawing tableau.
 * Money in integer cents. Banker win pays 1:1 minus 5% commission,
 * Tie pays 8:1, Player pays 1:1. Pair side bets pay 11:1.
 */
const { parseCard } = require('./cards');

function pip(rank) {
  if (rank === 'A') return 1;
  if (['10', 'J', 'Q', 'K'].includes(rank)) return 0;
  return parseInt(rank, 10);
}
function handTotal(cards) {
  return cards.reduce((s, c) => s + pip(parseCard(c).rank), 0) % 10;
}

/**
 * Deal a full coup from a draw function. Returns full state.
 * drawFn() returns next card string.
 */
function playCoup(drawFn) {
  const player = [drawFn(), drawFn()];
  const banker = [drawFn(), drawFn()];

  let pTotal = handTotal(player);
  let bTotal = handTotal(banker);

  const natural = pTotal >= 8 || bTotal >= 8;
  let playerThird = null;

  if (!natural) {
    // Player rule
    if (pTotal <= 5) {
      playerThird = drawFn();
      player.push(playerThird);
    }
    pTotal = handTotal(player);

    // Banker rule (depends on player's third card)
    const pt = playerThird ? pip(parseCard(playerThird).rank) : null;
    let bankerDraws;
    if (playerThird === null) {
      bankerDraws = bTotal <= 5;
    } else {
      if (bTotal <= 2) bankerDraws = true;
      else if (bTotal === 3) bankerDraws = pt !== 8;
      else if (bTotal === 4) bankerDraws = pt >= 2 && pt <= 7;
      else if (bTotal === 5) bankerDraws = pt >= 4 && pt <= 7;
      else if (bTotal === 6) bankerDraws = pt === 6 || pt === 7;
      else bankerDraws = false; // 7 stands
    }
    if (bankerDraws) banker.push(drawFn());
    bTotal = handTotal(banker);
  }

  const outcome = pTotal > bTotal ? 'player' : bTotal > pTotal ? 'banker' : 'tie';
  return { player, banker, pTotal, bTotal, outcome, natural };
}

function isPair(cards) {
  return parseCard(cards[0]).rank === parseCard(cards[1]).rank;
}

/**
 * Settle bets. bets = { player, banker, tie, playerPair, bankerPair } in cents.
 * Returns { totalStake, totalReturn, detail } — totals in cents.
 * On tie, Player and Banker bets PUSH (stake returned).
 */
function settle(state, bets) {
  const b = {
    player: bets.player || 0, banker: bets.banker || 0, tie: bets.tie || 0,
    playerPair: bets.playerPair || 0, bankerPair: bets.bankerPair || 0,
  };
  let totalStake = 0, totalReturn = 0;
  const detail = {};
  const add = (k, stake, ret) => {
    if (stake <= 0) return;
    totalStake += stake; totalReturn += ret; detail[k] = { stake, returnCents: ret, won: ret > stake };
  };

  // Player bet
  if (state.outcome === 'player') add('player', b.player, b.player * 2);
  else if (state.outcome === 'tie') add('player', b.player, b.player); // push
  else add('player', b.player, 0);

  // Banker bet (1:1 minus 5% commission on winnings)
  if (state.outcome === 'banker') {
    const commission = Math.floor((b.banker * 5) / 100); // 5% of stake winnings
    add('banker', b.banker, b.banker * 2 - commission);
  } else if (state.outcome === 'tie') add('banker', b.banker, b.banker); // push
  else add('banker', b.banker, 0);

  // Tie bet 8:1
  if (state.outcome === 'tie') add('tie', b.tie, b.tie * 9);
  else add('tie', b.tie, 0);

  // Pairs 11:1
  const pPair = isPair(state.player.slice(0, 2));
  const bPair = isPair(state.banker.slice(0, 2));
  add('playerPair', b.playerPair, pPair ? b.playerPair * 12 : 0);
  add('bankerPair', b.bankerPair, bPair ? b.bankerPair * 12 : 0);

  return { totalStake, totalReturn, detail };
}

module.exports = { pip, handTotal, playCoup, isPair, settle };
