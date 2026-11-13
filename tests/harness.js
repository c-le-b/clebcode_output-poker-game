'use strict';
// Minimal zero-dependency test harness so `node tests/run.js` needs no jest.
let passed = 0, failed = 0;
const failures = [];

function eq(actual, expected, msg) {
  const a = JSON.stringify(actual), e = JSON.stringify(expected);
  if (a === e) { passed++; }
  else { failed++; failures.push(`FAIL: ${msg}\n   expected ${e}\n   got      ${a}`); }
}
function ok(cond, msg) {
  if (cond) passed++; else { failed++; failures.push(`FAIL: ${msg}`); }
}
function section(name) { console.log(`\n=== ${name} ===`); }
function report() {
  console.log(`\n${'-'.repeat(50)}`);
  for (const f of failures) console.log(f);
  console.log(`\nRESULT: ${passed} passed, ${failed} failed`);
  return failed === 0;
}
module.exports = { eq, ok, section, report };
