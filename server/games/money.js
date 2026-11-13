'use strict';
/**
 * money.js
 * ------------------------------------------------------------------
 * ALL money in this codebase is an INTEGER number of CENTS.
 * There is deliberately NO parseFloat / no decimals anywhere in the
 * money path. Dollars only ever appear at the final UI render step.
 *
 * These helpers are the ONLY sanctioned way to talk about money so
 * that we never accidentally introduce a float.
 * ------------------------------------------------------------------
 */

/** Assert that a value is a safe, non-negative integer cent amount. */
function assertCents(n, label = 'amount') {
  if (typeof n !== 'number' || !Number.isInteger(n)) {
    throw new TypeError(`${label} must be an integer number of cents, got: ${n}`);
  }
  if (!Number.isSafeInteger(n)) {
    throw new RangeError(`${label} exceeds safe integer range: ${n}`);
  }
  return n;
}

/** Convert whole dollars (integer) to cents. Used for chip denominations only. */
function dollarsToCents(dollars) {
  assertCents(dollars, 'dollars');
  return dollars * 100;
}

/**
 * Format an integer cent amount as a US dollar string for DISPLAY ONLY.
 * This is the single place where a decimal point is allowed to exist.
 */
function formatUSD(cents) {
  assertCents(cents, 'cents');
  const neg = cents < 0;
  const abs = Math.abs(cents);
  const d = Math.trunc(abs / 100);
  const c = abs % 100;
  const dStr = d.toLocaleString('en-US');
  return `${neg ? '-' : ''}$${dStr}.${String(c).padStart(2, '0')}`;
}

module.exports = { assertCents, dollarsToCents, formatUSD };
