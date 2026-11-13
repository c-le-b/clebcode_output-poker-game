'use strict';
const puppeteer = require('puppeteer');
const http = require('http');
function post(p, b) { return new Promise((res, rej) => { const d = JSON.stringify(b); const r = http.request('http://127.0.0.1:3000' + p, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(d) } }, x => { let s = ''; x.on('data', c => s += c); x.on('end', () => res(JSON.parse(s))); }); r.on('error', rej); r.write(d); r.end(); }); }
(async () => {
  const login = await post('/api/login', { name: 'ShotBJ' });
  const token = login.player.token;
  const b = await puppeteer.launch({ headless: 'new', args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu'] });
  const page = await b.newPage(); await page.setViewport({ width: 1280, height: 860 });
  page.on('pageerror', e => console.log('PAGEERROR:', e.message));
  await page.evaluateOnNewDocument(t => { localStorage.setItem('casino_token', t); localStorage.setItem('casino_muted', '1'); }, token);
  await page.goto('http://127.0.0.1:3000/games/blackjack.html', { waitUntil: 'networkidle0' });
  await new Promise(r => setTimeout(r, 500));
  // add two $100 chips (click the c100 chip twice)
  await page.evaluate(() => { const c = [...document.querySelectorAll('.chip')].find(x => x.classList.contains('c100')); c.click(); document.querySelector('#chipTray').click(); document.querySelector('#chipTray').click(); });
  await new Promise(r => setTimeout(r, 300));
  await page.screenshot({ path: 'shots/blackjack-1-bet.png' });
  await page.click('#dealBtn');
  await new Promise(r => setTimeout(r, 700));
  await page.screenshot({ path: 'shots/blackjack-2-deal.png' });
  await new Promise(r => setTimeout(r, 1400));
  // take an action if available (stand) to reach a settle sometimes
  const acted = await page.evaluate(() => { const btns = [...document.querySelectorAll('#actions .btn')]; const stand = btns.find(x => x.textContent === 'STAND'); if (stand) { stand.click(); return true; } return false; });
  await new Promise(r => setTimeout(r, 2200));
  await page.screenshot({ path: 'shots/blackjack-3-result.png' });
  await b.close(); console.log('blackjack shots done, acted=', acted);
})().catch(e => { console.error(e); process.exit(1); });
