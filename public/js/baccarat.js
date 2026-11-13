// baccarat.js — punto banco with card-flip reveal + bead road.
(async () => {
  UI.mountHeader('baccarat');
  document.addEventListener('click', () => Sound.resume(), { once: true });
  const player = await CasinoAPI.ensure();
  UI.setName(player.name); UI.setBalance(player.balanceCents, false);

  const chipTray = Chips.tray(document.getElementById('chipTray'));
  const bets = { player: 0, banker: 0, tie: 0, playerPair: 0, bankerPair: 0 };
  const totalBetEl = document.getElementById('totalBet');
  const banner = document.getElementById('banner');
  const dealBtn = document.getElementById('dealBtn');
  const beads = document.getElementById('beads');
  let locked = false;
  const D = ms => new Promise(r => setTimeout(r, ms * UI.speed()));

  function total() { return Object.values(bets).reduce((a, b) => a + b, 0); }
  function refresh() {
    for (const k in bets) document.getElementById('amt-' + k).textContent = bets[k] ? UI.usd(bets[k]) : '$0';
    totalBetEl.textContent = UI.usd(total());
  }
  document.querySelectorAll('.bbet').forEach(el => {
    el.onclick = () => {
      if (locked) return;
      const k = el.dataset.bet; const amt = chipTray.value;
      if (UI.getBalance() < total() + amt) { UI.toast('Insufficient balance', 'lose'); return; }
      bets[k] += amt; Sound.sfx.chipStack(); refresh();
    };
  });
  document.getElementById('clearBtn').onclick = () => { if (locked) return; for (const k in bets) bets[k] = 0; refresh(); };

  async function dealCard(container, code, delay) {
    await D(delay);
    const el = UI.cardEl(code, false); el.classList.add('dealing'); container.appendChild(el);
    Sound.sfx.deal(); await D(0.25); UI.flip(el, true);
  }

  dealBtn.onclick = async () => {
    if (locked) return;
    if (total() <= 0) { UI.toast('Place a bet', 'lose'); return; }
    locked = true; dealBtn.classList.add('locked'); UI.setPending(true); banner.textContent = '';
    let resp;
    try { resp = await CasinoAPI.baccarat({ ...bets }); }
    catch (e) { locked = false; dealBtn.classList.remove('locked'); UI.setPending(false); UI.toast(e.status === 402 ? 'Insufficient balance' : 'Deal failed', 'lose'); return; }
    UI.setBalance(UI.getBalance() - total());
    UI.setPending(false);

    const pc = document.getElementById('playerCards'), bc = document.getElementById('bankerCards');
    const pv = document.getElementById('playerVal'), bv = document.getElementById('bankerVal');
    pc.innerHTML = ''; bc.innerHTML = ''; pv.textContent = ''; bv.textContent = '';
    const R = resp.result;
    // deal order: P1,B1,P2,B2, then thirds
    await dealCard(pc, R.player[0], 0);
    await dealCard(bc, R.banker[0], 0.15);
    await dealCard(pc, R.player[1], 0.15);
    await dealCard(bc, R.banker[1], 0.15);
    if (R.player[2]) await dealCard(pc, R.player[2], 0.3);
    if (R.banker[2]) await dealCard(bc, R.banker[2], 0.3);
    pv.textContent = R.pTotal; bv.textContent = R.bTotal;

    // highlight winning bet(s)
    document.querySelectorAll('.bbet.win').forEach(e => e.classList.remove('win'));
    for (const k in (resp.detail || {})) if (resp.detail[k].won) { const el = document.querySelector(`.bbet[data-bet="${k}"]`); if (el) el.classList.add('win'); }

    // bead road
    const bd = document.createElement('div'); bd.className = 'bead ' + R.outcome;
    bd.textContent = R.outcome[0].toUpperCase(); beads.appendChild(bd);
    while (beads.children.length > 60) beads.removeChild(beads.firstChild);

    const net = resp.netCents;
    UI.setBalance(resp.balanceCents);
    const label = R.outcome.toUpperCase() + ` (${R.pTotal}-${R.bTotal})`;
    if (net > 0) { banner.textContent = `${label} · Won ${UI.usd(net)}`; banner.style.color = '#3fe08a'; UI.celebrate(net >= 20000); }
    else if (net < 0) { banner.textContent = `${label} · Lost ${UI.usd(-net)}`; banner.style.color = '#ff9b8a'; Sound.sfx.lose(); }
    else { banner.textContent = `${label} · Push`; banner.style.color = 'var(--gold)'; Sound.sfx.push(); }

    locked = false; dealBtn.classList.remove('locked');
    setTimeout(() => { for (const k in bets) bets[k] = 0; refresh(); }, 1200);
  };
  refresh();
})();
