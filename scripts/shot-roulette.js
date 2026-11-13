'use strict';
const puppeteer = require('puppeteer');
const http = require('http');
function post(path, body) {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify(body);
    const r = http.request('http://127.0.0.1:3000' + path, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } },
      res => { let b = ''; res.on('data', d => b += d); res.on('end', () => resolve(JSON.parse(b))); });
    r.on('error', reject); r.write(data); r.end();
  });
}
(async () => {
  const login = await post('/api/login', { name: 'ShotRoulette' });
  const token = login.player.token;
  const browser = await puppeteer.launch({ headless: 'new', args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 900, deviceScaleFactor: 1 });
  page.on('console', m => { if (m.type() === 'error') console.log('PAGE ERR:', m.text()); });
  page.on('pageerror', e => console.log('PAGEERROR:', e.message));
  await page.evaluateOnNewDocument((t) => { localStorage.setItem('casino_token', t); localStorage.setItem('casino_name', 'ShotRoulette'); localStorage.setItem('casino_muted', '1'); }, token);
  await page.goto('http://127.0.0.1:3000/games/roulette.html', { waitUntil: 'networkidle0' });
  await new Promise(r => setTimeout(r, 600));

  // place a few bets: click number 17, red, dozen
  await page.evaluate(() => {
    const cells = [...document.querySelectorAll('.cell')];
    const c17 = cells.find(c => c.textContent.trim() === '17'); if (c17) c17.click();
    const c20 = cells.find(c => c.textContent.trim() === '20'); if (c20) c20.click();
    [...document.querySelectorAll('.obet')].find(o => o.textContent === 'RED')?.click();
    [...document.querySelectorAll('.obet')].find(o => o.textContent === '1st 12')?.click();
  });
  await new Promise(r => setTimeout(r, 400));
  await page.screenshot({ path: 'shots/roulette-1-bets.png' });

  // start spin, capture mid-spin
  await page.click('#spinBtn');
  await new Promise(r => setTimeout(r, 1400));
  await page.screenshot({ path: 'shots/roulette-2-spin.png' });

  // wait for settle + reveal
  await new Promise(r => setTimeout(r, 4200));
  await page.screenshot({ path: 'shots/roulette-3-result.png' });

  await browser.close();
  console.log('roulette shots done');
})().catch(e => { console.error(e); process.exit(1); });
