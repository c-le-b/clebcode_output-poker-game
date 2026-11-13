'use strict';
const puppeteer = require('puppeteer');
const http = require('http');
function post(p, b) { return new Promise((res, rej) => { const d = JSON.stringify(b); const r = http.request('http://127.0.0.1:3000' + p, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(d) } }, x => { let s = ''; x.on('data', c => s += c); x.on('end', () => res(JSON.parse(s))); }); r.on('error', rej); r.write(d); r.end(); }); }
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function newPage(browser, name) {
  const login = await post('/api/login', { name });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 920 });
  page.on('pageerror', e => console.log(name, 'PAGEERROR:', e.message));
  await page.evaluateOnNewDocument(t => { localStorage.setItem('casino_token', t); localStorage.setItem('casino_muted', '1'); }, login.player.token);
  return page;
}

(async () => {
  const browser = await puppeteer.launch({ headless: 'new', args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu'] });

  // ---------- BACCARAT ----------
  let page = await newPage(browser, 'ShotBac');
  await page.goto('http://127.0.0.1:3000/games/baccarat.html', { waitUntil: 'networkidle0' });
  await sleep(500);
  await page.evaluate(() => { document.querySelector('.bbet[data-bet="banker"]').click(); document.querySelector('.bbet[data-bet="banker"]').click(); document.querySelector('.bbet[data-bet="tie"]').click(); });
  await sleep(300); await page.screenshot({ path: 'shots/baccarat-1-bets.png' });
  await page.click('#dealBtn'); await sleep(1500); await page.screenshot({ path: 'shots/baccarat-2-deal.png' });
  await sleep(1500); await page.screenshot({ path: 'shots/baccarat-3-result.png' });
  await page.close();

  // ---------- CRAPS ----------
  page = await newPage(browser, 'ShotCraps');
  await page.goto('http://127.0.0.1:3000/games/craps.html', { waitUntil: 'networkidle0' });
  await sleep(500);
  await page.evaluate(() => { document.querySelector('.zone[data-bet="passLine"]').click(); });
  await sleep(400);
  await page.evaluate(() => { document.querySelector('.zone[data-bet="field"]').click(); });
  await sleep(400); await page.screenshot({ path: 'shots/craps-1-bets.png' });
  await page.click('#rollBtn'); await sleep(800); await page.screenshot({ path: 'shots/craps-2-roll.png' });
  await sleep(1400); await page.screenshot({ path: 'shots/craps-3-result.png' });
  await page.close();

  // ---------- VIDEO POKER ----------
  page = await newPage(browser, 'ShotVP');
  await page.goto('http://127.0.0.1:3000/games/videopoker.html', { waitUntil: 'networkidle0' });
  await sleep(500);
  await page.screenshot({ path: 'shots/vp-1-select.png' });
  // bet max deal
  await page.evaluate(() => { document.getElementById('betMax').click(); });
  await sleep(1200);
  // hold first two cards
  await page.evaluate(() => { const h = document.querySelectorAll('.hold-btn'); if (h[0]) h[0].click(); if (h[1]) h[1].click(); });
  await sleep(400); await page.screenshot({ path: 'shots/vp-2-held.png' });
  await page.click('#dealDraw'); await sleep(1400); await page.screenshot({ path: 'shots/vp-3-result.png' });
  // deuces wild variant view
  await page.evaluate(() => { const b = [...document.querySelectorAll('#variantSelect button')].find(x => x.dataset.variant === 'deucesWild'); b.click(); });
  await sleep(300); await page.screenshot({ path: 'shots/vp-4-deuces.png' });
  await page.close();

  await browser.close();
  console.log('rest shots done');
})().catch(e => { console.error(e); process.exit(1); });
