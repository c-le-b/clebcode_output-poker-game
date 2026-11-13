'use strict';
/**
 * blackjack.js — hand evaluation, dealer strategy, and settlement math.
 * Money in integer cents. Payouts returned are TOTAL amounts returned to
 * the player for the given wager (stake + winnings), 0 on a loss.
 */
const { parseCard } = require('./cards');

function cardValue(rank) {
  if (rank === 'A') return 11;
  if (['K', 'Q', 'J', '10'].includes(rank)) return 10;
  return parseInt(rank, 10);
}

/** Best hand total treating aces as 1 or 11. Returns {total, soft, blackjack}. */
function handValue(cards) {
  let total = 0, aces = 0;
  for (const c of cards) {
    const { rank } = parseCard(c);
    total += cardValue(rank);
    if (rank === 'A') aces++;
  }
  let soft = aces > 0;
  while (total > 21 && aces > 0) { total -= 10; aces--; }
  soft = aces > 0 && total <= 21; // still counting an ace as 11
  const blackjack = cards.length === 2 && total === 21;
  return { total, soft, blackjack, bust: total > 21 };
}

/** Dealer plays. standSoft17=true => dealer stands on soft 17 (S17). */
function playDealer(cards, drawFn, standSoft17 = true) {
  const hand = [...cards];
  for (;;) {
    const v = handValue(hand);
    if (v.total > 21) break;
    if (v.total > 17) break;
    if (v.total === 17) {
      if (v.soft && !standSoft17) { hand.push(drawFn()); continue; }
      break;
    }
    hand.push(drawFn());
  }
  return hand;
}

/**
 * Settle a single player hand vs dealer.
 * opts: { wagerCents, isBlackjackNatural, doubled, surrendered, splitAce }
 * Returns TOTAL cents returned to player for this hand.
 *   - Natural blackjack pays 3:2 -> return = wager * 5/2 (integer safe: wager*5/2)
 *   - Win pays 1:1 -> return = wager * 2
 *   - Push -> return = wager
 *   - Loss -> return = 0
 *   - Surrender -> return = wager / 2 (half back)
 * doubled means wager already reflects the doubled stake.
 */
function settleHand(playerCards, dealerCards, opts) {
  const wager = opts.wagerCents;
  if (opts.surrendered) return Math.floor(wager / 2);

  const p = handValue(playerCards);
  const d = handValue(dealerCards);

  // Natural blackjack (only on original 2-card, non-split-ace hands).
  const playerNatural = p.blackjack && !opts.splitAce && playerCards.length === 2;
  const dealerNatural = d.blackjack && dealerCards.length === 2;

  if (playerNatural && dealerNatural) return wager;          // push
  if (playerNatural && !dealerNatural) {
    // 3:2 => wager + wager*3/2 = wager*5/2. wagerCents*5 is safe int, /2 floors.
    return wager + Math.floor((wager * 3) / 2);
  }
  if (!playerNatural && dealerNatural) return 0;             // dealer BJ beats non-natural

  if (p.bust) return 0;
  if (d.bust) return wager * 2;
  if (p.total > d.total) return wager * 2;
  if (p.total < d.total) return 0;
  return wager; // push
}

/** Insurance: pays 2:1 if dealer has blackjack. insBet in cents. */
function settleInsurance(dealerCards, insBetCents) {
  const d = handValue(dealerCards);
  const dealerBJ = dealerCards.length === 2 && d.blackjack;
  return dealerBJ ? insBetCents * 3 : 0; // stake + 2:1
}

module.exports = { cardValue, handValue, playDealer, settleHand, settleInsurance };
