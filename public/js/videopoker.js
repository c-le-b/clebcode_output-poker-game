// videopoker.js — coin-op terminal: 3 variants, hold/draw, paytable highlight.
(async () => {
  UI.mountHeader('videopoker');
  document.addEventListener('click', () => Sound.resume(), { once: true });
  const player = await CasinoAPI.ensure();
  UI.setName(player.name); UI.setBalance(player.balanceCents, false);

  const { paytables, labels, creditValueCents } = await CasinoAPI.vpPaytables();
  const ORDER = {
    jacksOrBetter: ['royalFlush', 'straightFlush', 'fourKind', 'fullHouse', 'flush', 'straight', 'threeKind', 'twoPair', 'jacksOrBetter'],
    deucesWild: ['royalFlush', 'fourDeuces', 'wildRoyal', 'fiveKind', 'straightFlush', 'fourKind', 'fullHouse', 'flush', 'straight', 'threeKind'],
    jokerPoker: ['royalFlush', 'fiveKind', 'wildRoyal', 'straightFlush', 'fourKind', 'fullHouse', 'flush', 'straight', 'threeKind', 'twoPair', 'kingsOrBetter'],
  };
  const TITLE = { jacksOrBetter: 'JACKS OR BETTER', deucesWild: 'DEUCES WILD', jokerPoker: 'JOKER POKER' };

  let variant = 'jacksOrBetter';
  let bet = 1;
  let phase = 'idle'; // idle -> dealt -> resolved
  let handId = null, hand = [], holds = [false, false, false, false, false];
  let busy = false;
  const D = ms => new Promise(r => setTimeout(r, ms * UI.speed()));

  const ptEl = document.getElementById('paytable');
  const ptTitle = document.getElementById('ptTitle');
  const cardsEl = document.getElementById('cards');
  const holdsEl = document.getElementById('holds');
  const creditsEl = document.getElementById('credits');
  const betValEl = document.getElementById('betVal');
  const winValEl = document.getElementById('winVal');
  const banner = document.getElementById('banner');
  const dealBtn = document.getElementById('dealDraw');

  function creditsAvailable() { return Math.floor(UI.getBalance() / creditValueCents); }
  function refreshMeters() { creditsEl.textContent = creditsAvailable().toLocaleString(); betValEl.textContent = bet; }

  function renderPaytable(winKey) {
    const rows = ORDER[variant]; const table = paytables[variant];
    ptTitle.textContent = TITLE[variant];
    let html = '<tr><th class="rowname">Hand</th>';
    for (let c = 1; c <= 5; c++) html += `<th>${c}</th>`;
    html += '</tr>';
    for (const key of rows) {
      const row = table[key]; if (!row) continue;
      const cls = key === winKey ? ' class="win"' : '';
      html += `<tr${cls}><td class="rowname">${labels[key]}</td>`;
      for (let c = 1; c <= 5; c++) {
        const active = c === bet ? ' active' : '';
        html += `<td class="betcol${active}">${row[c - 1]}</td>`;
      }
      html += '</tr>';
    }
    ptEl.innerHTML = html;
  }

  // flat terminal card
  const SUIT = { S: '♠', H: '♥', D: '♦', C: '♣' };
  function makeCard(code, faceDown) {
    const el = document.createElement('div'); el.className = 'vp-card';
    if (faceDown || !code) { el.classList.add('back'); return el; }
    if (code === 'XJ') { el.classList.add('joker'); el.innerHTML = `<div class="r">★</div><div class="s">JOKER</div><div class="r bottom">★</div>`; return el; }
    const suit = code.slice(-1), rank = code.slice(0, -1);
    el.classList.add(suit === 'H' || suit === 'D' ? 'red' : 'black');
    el.innerHTML = `<div class="r">${rank}<br>${SUIT[suit]}</div><div class="s">${SUIT[suit]}</div><div class="r bottom">${rank}<br>${SUIT[suit]}</div>`;
    return el;
  }

  function renderCards(faceDown) {
    cardsEl.innerHTML = ''; holdsEl.innerHTML = '';
    for (let i = 0; i < 5; i++) {
      const el = makeCard(faceDown ? null : hand[i], faceDown);
      if (holds[i]) el.classList.add('held');
      el.onclick = () => toggleHold(i);
      cardsEl.appendChild(el);
      const hb = document.createElement('button'); hb.className = 'hold-btn' + (holds[i] ? ' held' : '');
      hb.textContent = holds[i] ? 'HELD' : 'HOLD';
      hb.onclick = () => toggleHold(i);
      holdsEl.appendChild(hb);
    }
  }
  function toggleHold(i) {
    if (phase !== 'dealt' || busy) return;
    holds[i] = !holds[i]; Sound.sfx.hold();
    cardsEl.children[i].classList.toggle('held', holds[i]);
    const hb = holdsEl.children[i]; hb.classList.toggle('held', holds[i]); hb.textContent = holds[i] ? 'HELD' : 'HOLD';
  }

  // variant select
  document.querySelectorAll('#variantSelect button').forEach(b => {
    b.onclick = () => {
      if (phase === 'dealt' || busy) return;
      variant = b.dataset.variant;
      document.querySelectorAll('#variantSelect button').forEach(x => x.classList.toggle('active', x === b));
      renderPaytable(null); Sound.sfx.click();
    };
  });
  document.getElementById('betOne').onclick = () => {
    if (phase === 'dealt' || busy) return;
    bet = bet >= 5 ? 1 : bet + 1; refreshMeters(); renderPaytable(null); Sound.sfx.click();
  };
  document.getElementById('betMax').onclick = () => {
    if (phase === 'dealt' || busy) return;
    bet = 5; refreshMeters(); renderPaytable(null); Sound.sfx.coin();
    dealBtn.click();
  };

  dealBtn.onclick = async () => {
    if (busy) return;
    if (phase === 'idle' || phase === 'resolved') return doDeal();
    if (phase === 'dealt') return doDraw();
  };

  async function doDeal() {
    if (creditsAvailable() < bet) { UI.toast('Not enough credits', 'lose'); Sound.sfx.lose(); return; }
    busy = true; dealBtn.classList.add('locked'); UI.setPending(true); banner.textContent = '';
    winValEl.textContent = '0'; renderPaytable(null);
    let resp;
    try { resp = await CasinoAPI.vpDeal(variant, bet); }
    catch (e) { busy = false; dealBtn.classList.remove('locked'); UI.setPending(false); UI.toast(e.status === 402 ? 'Not enough credits' : 'Deal failed', 'lose'); return; }
    UI.setBalance(resp.balanceCents); UI.setPending(false);
    handId = resp.handId; hand = resp.hand; holds = [false, false, false, false, false];
    // flat quick reveal, staggered
    cardsEl.innerHTML = ''; holdsEl.innerHTML = '';
    for (let i = 0; i < 5; i++) {
      const el = makeCard(null, true); cardsEl.appendChild(el);
      const hb = document.createElement('button'); hb.className = 'hold-btn'; hb.textContent = 'HOLD'; hb.onclick = () => toggleHold(i); holdsEl.appendChild(hb);
    }
    for (let i = 0; i < 5; i++) {
      await D(0.09);
      const el = makeCard(hand[i], false); el.classList.add('flip');
      el.onclick = () => toggleHold(i); cardsEl.replaceChild(el, cardsEl.children[i]);
      Sound.sfx.deal();
    }
    phase = 'dealt'; busy = false; dealBtn.classList.remove('locked'); dealBtn.textContent = 'DRAW';
    refreshMeters();
  }

  async function doDraw() {
    busy = true; dealBtn.classList.add('locked'); UI.setPending(true);
    let resp;
    try { resp = await CasinoAPI.vpDraw(handId, holds); }
    catch (e) { busy = false; dealBtn.classList.remove('locked'); UI.setPending(false); UI.toast('Draw failed', 'lose'); return; }
    // replace non-held with a quick flip
    for (let i = 0; i < 5; i++) {
      if (!holds[i]) {
        await D(0.06);
        const el = makeCard(resp.finalHand[i], false); el.classList.add('flip');
        el.onclick = () => {}; cardsEl.replaceChild(el, cardsEl.children[i]);
        holdsEl.children[i].classList.remove('held'); holdsEl.children[i].textContent = '';
        Sound.sfx.flip();
      }
    }
    hand = resp.finalHand;
    UI.setPending(false);
    UI.setBalance(resp.balanceCents);
    renderPaytable(resp.result.key);
    if (resp.payoutCredits > 0) {
      banner.textContent = `${resp.result.label} — PAYS ${resp.payoutCredits}`;
      // roll up win meter
      rollUp(winValEl, resp.payoutCredits);
      Sound.sfx[resp.payoutCredits >= 50 ? 'bigwin' : 'win']();
    } else {
      banner.textContent = 'NO WIN — GAME OVER';
      Sound.sfx.lose();
    }
    phase = 'resolved'; busy = false; dealBtn.classList.remove('locked'); dealBtn.textContent = 'DEAL';
    refreshMeters();
  }

  function rollUp(el, target) {
    let cur = 0; const step = Math.max(1, Math.ceil(target / 30));
    const iv = setInterval(() => {
      cur = Math.min(target, cur + step); el.textContent = cur;
      Sound.sfx.coin();
      if (cur >= target) clearInterval(iv);
    }, 40);
  }

  // init
  renderPaytable(null); refreshMeters();
  renderCards(true); // face-down cabinet look pre-deal
  dealBtn.textContent = 'DEAL';
})();
