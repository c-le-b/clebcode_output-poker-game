'use strict';
/**
 * videopoker.js — five-card draw evaluation for three variants:
 *   - jacksOrBetter (52-card, no wild)
 *   - deucesWild   (52-card, all four 2s wild)
 *   - jokerPoker   (53-card, single joker wild, Kings-or-Better paytable)
 *
 * Paytables are per-credit multipliers for bets 1..5 (index 0 = 1 credit).
 * Payout returned by `evaluate` is in CREDITS; the route multiplies by the
 * per-credit cent value to get integer cents.
 *
 * ---- STANDARD PAYTABLES (documented in README, swappable) ----
 */
const { parseCard, buildDeck } = require('./cards');

// 9/6 Jacks or Better (full-pay)
const PAY_JACKS = {
  royalFlush:     [250, 500, 750, 1000, 4000], // 4000 on 5-credit bonus row
  straightFlush:  [50, 100, 150, 200, 250],
  fourKind:       [25, 50, 75, 100, 125],
  fullHouse:      [9, 18, 27, 36, 45],
  flush:          [6, 12, 18, 24, 30],
  straight:       [4, 8, 12, 16, 20],
  threeKind:      [3, 6, 9, 12, 15],
  twoPair:        [2, 4, 6, 8, 10],
  jacksOrBetter:  [1, 2, 3, 4, 5],
};

// Full-pay Deuces Wild (25/15/9/5/3/2/2/1 ... "not so ugly"/full-pay variant)
const PAY_DEUCES = {
  royalFlush:      [250, 500, 750, 1000, 4000], // natural royal
  fourDeuces:      [200, 400, 600, 800, 1000],
  wildRoyal:       [25, 50, 75, 100, 125],
  fiveKind:        [15, 30, 45, 60, 75],
  straightFlush:   [9, 18, 27, 36, 45],
  fourKind:        [5, 10, 15, 20, 25],
  fullHouse:       [3, 6, 9, 12, 15],
  flush:           [2, 4, 6, 8, 10],
  straight:        [2, 4, 6, 8, 10],
  threeKind:       [1, 2, 3, 4, 5],
};

// Joker Poker (Kings or Better) — common 53-card paytable
const PAY_JOKER = {
  royalFlush:      [250, 500, 750, 1000, 4000], // natural royal
  fiveKind:        [200, 400, 600, 800, 1000],
  wildRoyal:       [100, 200, 300, 400, 500],
  straightFlush:   [50, 100, 150, 200, 250],
  fourKind:        [20, 40, 60, 80, 100],
  fullHouse:       [7, 14, 21, 28, 35],
  flush:           [5, 10, 15, 20, 25],
  straight:        [3, 6, 9, 12, 15],
  threeKind:       [2, 4, 6, 8, 10],
  twoPair:         [1, 2, 3, 4, 5],
  kingsOrBetter:   [1, 2, 3, 4, 5],
};

const PAYTABLES = {
  jacksOrBetter: PAY_JACKS,
  deucesWild: PAY_DEUCES,
  jokerPoker: PAY_JOKER,
};

// Human-readable labels for the winning row banner.
const LABELS = {
  royalFlush: 'ROYAL FLUSH', straightFlush: 'STRAIGHT FLUSH', fourKind: 'FOUR OF A KIND',
  fullHouse: 'FULL HOUSE', flush: 'FLUSH', straight: 'STRAIGHT', threeKind: 'THREE OF A KIND',
  twoPair: 'TWO PAIR', jacksOrBetter: 'JACKS OR BETTER', kingsOrBetter: 'KINGS OR BETTER',
  fourDeuces: 'FOUR DEUCES', wildRoyal: 'WILD ROYAL FLUSH', fiveKind: 'FIVE OF A KIND',
};

function rankToNum(rank) {
  if (rank === 'A') return 14;
  if (rank === 'K') return 13;
  if (rank === 'Q') return 12;
  if (rank === 'J') return 11;
  return parseInt(rank, 10);
}

/** Is a card wild for the given variant? */
function isWild(card, variant) {
  const { rank, isJoker } = parseCard(card);
  if (variant === 'deucesWild') return rank === '2';
  if (variant === 'jokerPoker') return isJoker;
  return false;
}

/** Straight detection over a set of distinct rank numbers (allowing wheel A-5). */
function isStraightSet(nums) {
  const uniq = [...new Set(nums)].sort((a, b) => a - b);
  if (uniq.length !== 5) return false;
  // Ace-low wheel: A,2,3,4,5
  if (uniq.join(',') === '2,3,4,5,14') return true;
  return uniq[4] - uniq[0] === 4;
}

/**
 * Evaluate a 5-card hand for a variant. Returns { key, label } of the best
 * paying category, or { key:null } for no win. Handles wild cards by brute
 * forcing the best assignment.
 */
function evaluate(hand, variant) {
  const naturals = hand.filter((c) => !isWild(c, variant));
  const wildCount = hand.length - naturals.length;

  // Precompute natural card properties
  const nCards = naturals.map((c) => {
    const p = parseCard(c);
    return { rank: p.rank, suit: p.suit, num: rankToNum(p.rank) };
  });

  const best = classifyBest(nCards, wildCount, variant);
  return best;
}

/**
 * Core classifier. Given natural cards + number of wilds, determine the
 * highest-ranking category achievable. We evaluate structurally rather than
 * substituting every card (faster and exact for 5-card hands).
 */
function classifyBest(nCards, wilds, variant) {
  const suits = nCards.map((c) => c.suit);
  const nums = nCards.map((c) => c.num);
  const rankCounts = {};
  for (const n of nums) rankCounts[n] = (rankCounts[n] || 0) + 1;
  const counts = Object.values(rankCounts).sort((a, b) => b - a);
  const distinctNums = Object.keys(rankCounts).map(Number);

  const allSameSuit = suits.length === 0 || suits.every((s) => s === suits[0]);
  const naturalCount = nCards.length;

  // --- N of a kind (with wilds added to the largest group) ---
  const topGroup = (counts[0] || 0) + wilds;

  // Helper: can we make a straight using wilds to fill gaps? (distinct ranks)
  function canStraight(needFlush) {
    if (needFlush && !allSameSuit) return false;
    // Need 5 distinct ranks forming a run; wilds fill missing.
    // Try every window of 5 consecutive ranks (incl. wheel: A as 1..? handle 10-A and A-5)
    const present = new Set(distinctNums);
    // duplicate rank kills a straight only if we can't spare — but with 5 cards,
    // a duplicate natural rank means <5 distinct so straight impossible unless wild covers.
    const windows = [];
    for (let lo = 1; lo <= 10; lo++) windows.push([lo, lo + 1, lo + 2, lo + 3, lo + 4]);
    windows.push([14, 2, 3, 4, 5]); // wheel A-5 (A as high sentinel here)
    // Represent ace-low: also allow window starting effectively at A=1
    windows.push([1, 2, 3, 4, 5]);
    for (const w of windows) {
      let need = 0, ok = true; const used = new Set();
      for (const n of w) {
        const cardNum = (n === 1) ? 14 : n; // ace low uses 14 as ace token
        if (present.has(cardNum) && !used.has(cardNum)) { used.add(cardNum); }
        else need++;
      }
      // Every natural card must fit inside the window (no stray cards).
      const windowNums = new Set(w.map((n) => (n === 1 ? 14 : n)));
      const stray = distinctNums.some((d) => !windowNums.has(d));
      const duplicates = naturalCount - distinctNums.length; // repeated natural ranks
      if (!stray && duplicates === 0 && need <= wilds) return true;
    }
    return false;
  }

  const isRoyalWindow = () => {
    // royal = 10,J,Q,K,A
    const royal = new Set([10, 11, 12, 13, 14]);
    const stray = distinctNums.some((d) => !royal.has(d));
    const duplicates = naturalCount - distinctNums.length;
    if (stray || duplicates > 0) return false;
    const need = 5 - distinctNums.length;
    return need <= wilds;
  };

  const flushPossible = allSameSuit; // wilds can be any suit
  const straightAny = canStraight(false);
  const straightFlush = canStraight(true);
  const royal = isRoyalWindow() && allSameSuit;

  const P = PAYTABLES[variant];
  const has = (k) => Object.prototype.hasOwnProperty.call(P, k);

  // Natural royal requires zero wilds used inside the royal (i.e. wilds==0 here).
  if (royal && wilds === 0) return cat('royalFlush');

  if (variant === 'deucesWild') {
    if (topGroup >= 4 && wilds === 4) return cat('fourDeuces');
    if (royal && wilds > 0 && has('wildRoyal')) return cat('wildRoyal');
    if (topGroup >= 5) return cat('fiveKind');
    if (straightFlush) return cat('straightFlush');
    if (topGroup >= 4) return cat('fourKind');
    if (isFullHouse(counts, wilds)) return cat('fullHouse');
    if (flushPossible && naturalCount + wilds >= 5) return cat('flush');
    if (straightAny) return cat('straight');
    if (topGroup >= 3) return cat('threeKind');
    return cat(null);
  }

  if (variant === 'jokerPoker') {
    if (royal && wilds > 0 && has('wildRoyal')) return cat('wildRoyal');
    if (topGroup >= 5) return cat('fiveKind');
    if (straightFlush) return cat('straightFlush');
    if (topGroup >= 4) return cat('fourKind');
    if (isFullHouse(counts, wilds)) return cat('fullHouse');
    if (flushPossible && naturalCount + wilds >= 5) return cat('flush');
    if (straightAny) return cat('straight');
    if (topGroup >= 3) return cat('threeKind');
    if (isTwoPair(counts, wilds)) return cat('twoPair');
    if (isKingsOrBetterPair(rankCounts, wilds)) return cat('kingsOrBetter');
    return cat(null);
  }

  // jacksOrBetter (no wilds ever)
  if (straightFlush) return cat('straightFlush');
  if (topGroup >= 4) return cat('fourKind');
  if (isFullHouse(counts, 0)) return cat('fullHouse');
  if (flushPossible) return cat('flush');
  if (straightAny) return cat('straight');
  if (topGroup >= 3) return cat('threeKind');
  if (isTwoPair(counts, 0)) return cat('twoPair');
  if (isJacksOrBetterPair(rankCounts)) return cat('jacksOrBetter');
  return cat(null);

  function cat(key) { return { key, label: key ? LABELS[key] : null }; }
}

function isFullHouse(counts, wilds) {
  // three + pair, possibly aided by wilds.
  const c = [...counts];
  // Greedy: assign wilds to boost.
  if (c.length === 0) return false;
  let top = (c[0] || 0), second = (c[1] || 0);
  // Use wilds toward making top=3, second=2
  let w = wilds;
  while (top < 3 && w > 0) { top++; w--; }
  while (second < 2 && w > 0) { second++; w--; }
  return top >= 3 && second >= 2;
}

function isTwoPair(counts, wilds) {
  let pairs = 0; let w = wilds;
  const c = [...counts];
  for (let i = 0; i < c.length; i++) if (c[i] >= 2) pairs++;
  // wilds each can create/complete a pair from a singleton
  const singles = c.filter((x) => x === 1).length;
  while (w > 0 && pairs < 2 && singles - (pairs) > 0) { pairs++; w--; }
  return pairs >= 2;
}

function isJacksOrBetterPair(rankCounts) {
  for (const [num, cnt] of Object.entries(rankCounts)) {
    if (cnt >= 2 && Number(num) >= 11) return true; // J,Q,K,A
  }
  return false;
}
function isKingsOrBetterPair(rankCounts, wilds) {
  for (const [num, cnt] of Object.entries(rankCounts)) {
    const n = Number(num);
    if ((cnt + (n >= 13 ? wilds : 0)) >= 2 && n >= 13) return true; // K,A
  }
  // a wild + a single K/A also qualifies
  if (wilds >= 1) {
    for (const [num, cnt] of Object.entries(rankCounts)) {
      if (Number(num) >= 13 && cnt >= 1) return true;
    }
  }
  return false;
}

/** Payout in CREDITS for a hand result at bet level (1..5). */
function payoutCredits(resultKey, variant, bet) {
  if (!resultKey) return 0;
  const table = PAYTABLES[variant];
  const row = table[resultKey];
  if (!row) return 0;
  return row[bet - 1];
}

module.exports = {
  PAYTABLES, LABELS, evaluate, payoutCredits, isWild, rankToNum, isStraightSet,
};
