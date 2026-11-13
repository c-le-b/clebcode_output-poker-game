// craps.js — dice tumble, point puck, phase-aware betting.
(async () => {
  UI.mountHeader('craps');
  document.addEventListener('click', () => Sound.resume(), { once: true });
  const player = await CasinoAPI.ensure();
  UI.setName(player.name); UI.setBalance(player.balanceCents, false);

  const chipTray = Chips.tray(document.getElementById('chipTray'));
  const puck = document.getElementById('puck');
  const die1 = document.getElementById('die1'), die2 = document.getElementById('die2');
  const rollBtn = document.getElementById('rollBtn');
  const onTableEl = document.getElementById('onTable');
  const logEl = document.getElementById('log');
  let phase = 'comeout', point = null, locked = false;
  const D = ms => new Promise(r => setTimeout(r, ms * UI.speed()));

  // pip layouts
  const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
  function drawDie(el, n) {
    el.innerHTML = '';
    for (let i = 0; i < 9; i++) { const c = document.createElement('div'); if (PIPS[n].includes(i)) { const p = document.createElement('div'); p.className = 'pip'; c.appendChild(p); } el.appendChild(c); }
  }
  drawDie(die1, 5); drawDie(die2, 2);

  // place bets grid
  const placeRow = document.getElementById('placeRow');
  [4, 5, 6, 8, 9, 10].forEach(n => {
    const z = document.createElement('div'); z.className = 'zone'; z.dataset.bet = 'place'; z.dataset.number = n;
    z.innerHTML = `<div class="zt">PLACE ${n}</div><div class="zp">${{4:'9:5',5:'7:5',6:'7:6',8:'7:6',9:'7:5',10:'9:5'}[n]}</div><div class="za" id="za-place-${n}"></div>`;
    placeRow.appendChild(z);
  });

  const local = {}; // display amounts on zones (server is source of truth for money)
  function setZoneAmt(key, amt) { const el = document.getElementById('za-' + key); if (el) el.textContent = amt ? UI.usd(amt) : ''; }

  document.querySelectorAll('.zone').forEach(z => {
    z.onclick = async () => {
      if (locked) return;
      const type = z.dataset.bet; const number = z.dataset.number ? +z.dataset.number : undefined;
      const amt = chipTray.value;
      if (UI.getBalance() < amt) { UI.toast('Insufficient balance', 'lose'); return; }
      try {
        const r = await CasinoAPI.crapsBet(type, amt, number);
        Sound.sfx.chipStack();
        applyTable(r.table);
      } catch (e) { UI.toast(e.data?.error || 'Bet not allowed', 'lose'); Sound.sfx.lose(); }
    };
  });

  function applyTable(t) {
    phase = t.phase; point = t.point;
    puck.classList.toggle('on', phase === 'point');
    puck.querySelector('.txt').textContent = phase === 'point' ? point : 'OFF';
    onTableEl.textContent = UI.usd(t.stakeOnTable);
    const b = t.bets;
    setZoneAmt('passLine', b.passLine); setZoneAmt('dontPass', b.dontPass);
    setZoneAmt('passOdds', b.passOdds); setZoneAmt('dontOdds', b.dontOdds);
    setZoneAmt('field', b.field); setZoneAmt('come', b.comeWaiting); setZoneAmt('dontCome', b.dontComeWaiting);
    [4, 5, 6, 8, 9, 10].forEach(n => setZoneAmt('place-' + n, b.place[n] || 0));
    // phase-based disabling
    const comeout = phase === 'comeout';
    document.querySelectorAll('.zone').forEach(z => {
      const type = z.dataset.bet;
      let dis = false;
      if ((type === 'passLine' || type === 'dontPass') && !comeout) dis = true;
      if ((type === 'come' || type === 'dontCome') && comeout) dis = true;
      if (type === 'passOdds' && (comeout || b.passLine === 0)) dis = true;
      if (type === 'dontOdds' && (comeout || b.dontPass === 0)) dis = true;
      z.classList.toggle('disabled', dis);
    });
  }

  async function tumble(d1, d2) {
    die1.classList.add('rolling'); die2.classList.add('rolling');
    Sound.sfx.dice();
    const dur = 1400 * UI.speed(); const t0 = performance.now();
    return new Promise(res => {
      const iv = setInterval(() => { drawDie(die1, 1 + Math.floor(Math.random() * 6)); drawDie(die2, 1 + Math.floor(Math.random() * 6)); }, 90);
      setTimeout(() => {
        clearInterval(iv); die1.classList.remove('rolling'); die2.classList.remove('rolling');
        drawDie(die1, d1); drawDie(die2, d2); Sound.sfx.click(); res();
      }, dur);
    });
  }

  rollBtn.onclick = async () => {
    if (locked) return;
    locked = true; rollBtn.classList.add('locked'); UI.setPending(true); rollBtn.textContent = 'ROLLING…';
    let resp;
    try { resp = await CasinoAPI.crapsRoll(); }
    catch (e) { locked = false; rollBtn.classList.remove('locked'); UI.setPending(false); rollBtn.textContent = 'ROLL DICE'; UI.toast('Roll failed', 'lose'); return; }
    await tumble(resp.roll.d1, resp.roll.d2);
    UI.setPending(false);

    // highlight resolved winning zones
    document.querySelectorAll('.zone.win').forEach(z => z.classList.remove('win'));
    applyTable(resp.table);
    UI.setBalance(resp.balanceCents);

    // log + toast
    const line = document.createElement('div');
    line.textContent = `🎲 ${resp.roll.d1}+${resp.roll.d2}=${resp.roll.total}` +
      (resp.events.length ? ' · ' + resp.events.map(e => `${e.label} ${e.won ? '✓+' + UI.usd(e.returnCents - e.stake) : (e.returnCents > 0 ? '↩' : '✗')}`).join(', ') : '');
    logEl.prepend(line); while (logEl.children.length > 20) logEl.lastChild.remove();

    const net = resp.netCents;
    if (net > 0) { UI.toast(`Rolled ${resp.roll.total} · Won ${UI.usd(net)}`, 'win'); UI.celebrate(net >= 20000); }
    else if (net < 0) { UI.toast(`Rolled ${resp.roll.total} · −${UI.usd(-net)}`, 'lose'); Sound.sfx.lose(); }
    else if (resp.events.length) { UI.toast(`Rolled ${resp.roll.total}`, ''); }

    locked = false; rollBtn.classList.remove('locked'); rollBtn.textContent = 'ROLL DICE';
  };
})();
