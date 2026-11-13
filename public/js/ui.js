// ui.js — shared rendering: HUD, money formatting, animated balance,
// toasts, modals, confetti, flying chips, and 3D card elements.
const UI = (() => {
  // ---- money formatting (dollars ONLY at render) ----
  function usd(cents) {
    const neg = cents < 0; const abs = Math.abs(cents);
    const d = Math.trunc(abs / 100), c = abs % 100;
    return `${neg ? '-' : ''}$${d.toLocaleString('en-US')}.${String(c).padStart(2, '0')}`;
  }

  // ---- HUD ----
  let balEl, nameEl, state = { balanceCents: 0, muted: false };

  function mountHeader(active) {
    const games = [
      ['lobby', '/', 'Lobby'], ['roulette', '/games/roulette.html', 'Roulette'],
      ['blackjack', '/games/blackjack.html', 'Blackjack'], ['baccarat', '/games/baccarat.html', 'Baccarat'],
      ['craps', '/games/craps.html', 'Craps'], ['videopoker', '/games/videopoker.html', 'Video Poker'],
    ];
    const hud = document.createElement('div'); hud.className = 'hud';
    hud.innerHTML = `
      <a class="brand" href="/"><span class="chip-ico">🎰</span> LUCKY FELT</a>
      <a class="btn ghost" href="/" ${active === 'lobby' ? 'style="display:none"' : ''}>⟵ Lobby</a>
      <div class="spacer"></div>
      <div class="balance-wrap">
        <span class="balance-label">Balance <span class="pending-badge hidden" id="pendingBadge">● pending</span></span>
        <span class="balance" id="hudBalance">$0.00</span>
      </div>
      <span class="player-name" id="hudName"></span>
      <button class="icon-btn" id="muteBtn" title="Mute">🔊</button>
      <button class="icon-btn" id="statsBtn" title="Stats">📊</button>
      <button class="icon-btn" id="gearBtn" title="Settings">⚙️</button>`;
    document.body.prepend(hud);
    balEl = hud.querySelector('#hudBalance');
    nameEl = hud.querySelector('#hudName');
    hud.querySelector('#muteBtn').onclick = () => {
      const m = Sound.toggle(); hud.querySelector('#muteBtn').textContent = m ? '🔇' : '🔊';
    };
    hud.querySelector('#muteBtn').textContent = Sound.muted ? '🔇' : '🔊';
    hud.querySelector('#gearBtn').onclick = openSettings;
    hud.querySelector('#statsBtn').onclick = openStats;
  }

  function setPending(p) {
    const b = document.getElementById('pendingBadge');
    if (b) b.classList.toggle('hidden', !p);
    if (balEl) balEl.classList.toggle('pending', p);
  }

  // Animated count from current -> target cents.
  function setBalance(targetCents, animate = true) {
    if (!balEl) { state.balanceCents = targetCents; return; }
    const from = state.balanceCents;
    state.balanceCents = targetCents;
    if (!animate || from === targetCents) { balEl.textContent = usd(targetCents); return; }
    const up = targetCents > from;
    const dur = 700; const t0 = performance.now();
    function step(t) {
      const k = Math.min(1, (t - t0) / dur);
      const ease = 1 - Math.pow(1 - k, 3);
      const cur = Math.round(from + (targetCents - from) * ease);
      balEl.textContent = usd(cur);
      balEl.style.color = up ? '#7dffb0' : '#ff9b8a';
      if (k < 1) requestAnimationFrame(step);
      else balEl.style.color = '';
    }
    requestAnimationFrame(step);
  }
  function setName(n) { if (nameEl) nameEl.textContent = n; state.name = n; }
  const getBalance = () => state.balanceCents;

  // ---- toasts ----
  function toast(msg, type = '') {
    let wrap = document.querySelector('.toast-wrap');
    if (!wrap) { wrap = document.createElement('div'); wrap.className = 'toast-wrap'; document.body.appendChild(wrap); }
    const t = document.createElement('div'); t.className = `toast ${type}`; t.textContent = msg;
    wrap.appendChild(t);
    setTimeout(() => t.remove(), 2900);
  }

  // ---- modal ----
  function modal({ title, html, buttons }) {
    const bg = document.createElement('div'); bg.className = 'modal-bg';
    const m = document.createElement('div'); m.className = 'modal';
    m.innerHTML = `<h3>${title || ''}</h3><div>${html || ''}</div><div class="row"></div>`;
    const row = m.querySelector('.row');
    (buttons || [{ label: 'OK' }]).forEach(b => {
      const btn = document.createElement('button'); btn.className = 'btn ' + (b.cls || '');
      btn.textContent = b.label; btn.onclick = () => { const keep = b.onClick && b.onClick(); if (!keep) bg.remove(); };
      row.appendChild(btn);
    });
    bg.appendChild(m); document.body.appendChild(bg);
    bg.addEventListener('click', e => { if (e.target === bg && !buttons) bg.remove(); });
    return bg;
  }

  // ---- confetti / celebration ----
  function celebrate(big = false) {
    Sound.sfx[big ? 'bigwin' : 'win']();
    const c = document.createElement('div'); c.className = 'confetti';
    const colors = ['#e7c874', '#3fe08a', '#e74c3c', '#4aa3ff', '#fff', '#c9a24a'];
    const n = big ? 120 : 60;
    for (let i = 0; i < n; i++) {
      const p = document.createElement('i');
      p.style.left = Math.random() * 100 + 'vw';
      p.style.background = colors[i % colors.length];
      p.style.animationDuration = (1.6 + Math.random() * 1.6) + 's';
      p.style.animationDelay = (Math.random() * 0.4) + 's';
      p.style.transform = `translateY(-20px) rotate(${Math.random() * 360}deg)`;
      c.appendChild(p);
    }
    document.body.appendChild(c);
    setTimeout(() => c.remove(), 3400);
  }

  // ---- flying chip from src el -> dst el ----
  function flyChip(srcEl, dstEl, color = '#c0392b', delay = 0) {
    const s = srcEl.getBoundingClientRect(), d = dstEl.getBoundingClientRect();
    const el = document.createElement('div'); el.className = 'fly-chip';
    el.style.setProperty('--c', color);
    el.style.left = (s.left + s.width / 2 - 22) + 'px';
    el.style.top = (s.top + s.height / 2 - 22) + 'px';
    document.body.appendChild(el);
    const dx = (d.left + d.width / 2 - 22) - parseFloat(el.style.left);
    const dy = (d.top + d.height / 2 - 22) - parseFloat(el.style.top);
    el.animate([
      { transform: 'translate(0,0) scale(1)', offset: 0 },
      { transform: `translate(${dx * 0.5}px,${dy * 0.5 - 40}px) scale(1.1)`, offset: 0.5 },
      { transform: `translate(${dx}px,${dy}px) scale(.9)`, offset: 1 },
    ], { duration: 520, delay, easing: 'cubic-bezier(.3,.7,.3,1)', fill: 'forwards' });
    setTimeout(() => { Sound.sfx.chip(); el.remove(); }, delay + 520);
  }

  // ---- 3D card element ----
  const SUIT = { S: '♠', H: '♥', D: '♦', C: '♣' };
  function cardEl(code, faceUp = false) {
    const el = document.createElement('div'); el.className = 'card';
    let rank = '', suit = '', red = false;
    if (code && code !== 'BACK') {
      if (code === 'XJ') { rank = 'JOKER'; suit = '★'; }
      else { suit = code.slice(-1); rank = code.slice(0, -1); red = (suit === 'H' || suit === 'D'); }
    }
    el.classList.add(red ? 'red-suit' : 'black-suit');
    const sym = code === 'XJ' ? '★' : (SUIT[suit] || '');
    const rlabel = code === 'XJ' ? '★' : rank;
    el.innerHTML = `
      <div class="inner">
        <div class="back"></div>
        <div class="face">
          <div class="corner tl"><span>${rlabel}</span><span>${sym}</span></div>
          <div class="pip">${sym}</div>
          <div class="corner br"><span>${rlabel}</span><span>${sym}</span></div>
        </div>
      </div>`;
    if (faceUp) el.classList.add('faceup');
    el.dataset.code = code;
    return el;
  }
  function flip(cardElement, up = true) {
    Sound.sfx.flip();
    cardElement.classList.toggle('faceup', up);
  }

  // ---- settings + stats panels ----
  function openSettings() {
    const speed = localStorage.getItem('anim_speed') || '1';
    modal({
      title: '⚙️ Settings',
      html: `
        <div style="text-align:left;display:flex;flex-direction:column;gap:14px">
          <label style="display:flex;justify-content:space-between;align-items:center">
            Sound <input type="checkbox" id="setSound" ${Sound.muted ? '' : 'checked'}></label>
          <label style="display:flex;justify-content:space-between;align-items:center;gap:10px">
            Animation speed
            <select id="setSpeed">
              <option value="0.6" ${speed==='0.6'?'selected':''}>Fast</option>
              <option value="1" ${speed==='1'?'selected':''}>Normal</option>
              <option value="1.5" ${speed==='1.5'?'selected':''}>Slow</option>
            </select></label>
          <label style="display:flex;justify-content:space-between;align-items:center;gap:10px">
            Felt theme
            <select id="setFelt">
              <option value="green">Emerald</option><option value="blue">Sapphire</option>
              <option value="red">Ruby</option>
            </select></label>
          <hr style="border-color:rgba(255,255,255,.1);width:100%">
          <button class="btn red" id="resetBtn">Reset Bankroll to $5,000</button>
        </div>`,
      buttons: [{ label: 'Close' }],
    });
    document.getElementById('setSound').onchange = e => {
      if (Sound.muted === e.target.checked) Sound.toggle();
      const mb = document.getElementById('muteBtn'); if (mb) mb.textContent = Sound.muted ? '🔇' : '🔊';
    };
    document.getElementById('setSpeed').onchange = e => localStorage.setItem('anim_speed', e.target.value);
    document.getElementById('setFelt').onchange = e => applyFelt(e.target.value);
    document.getElementById('resetBtn').onclick = confirmReset;
  }
  function applyFelt(theme) {
    localStorage.setItem('felt_theme', theme);
    const map = { green: '#0e7a4e', blue: '#1e5aa8', red: '#8b1a1a' };
    document.querySelectorAll('.felt').forEach(f => f.style.setProperty('--felt-accent', map[theme]));
  }
  function confirmReset() {
    modal({
      title: 'Reset Bankroll?',
      html: `This sets your balance back to <b>$5,000.00</b>. Stats & history are kept.`,
      buttons: [
        { label: 'Cancel' },
        { label: 'Reset', cls: 'red', onClick: async () => {
          const r = await CasinoAPI.reset(); setBalance(r.balanceCents); toast('Bankroll reset to $5,000', 'win');
        } },
      ],
    });
  }
  async function openStats() {
    const { player, stats } = await CasinoAPI.stats();
    const rows = stats.map(s => {
      const played = s.hands_played || 0; const wr = played ? Math.round(100 * s.wins / played) : 0;
      return `<tr><td style="text-transform:capitalize">${s.game}</td><td>${played}</td>
        <td>${wr}%</td><td>${usd(s.biggest_win)}</td><td>${usd(s.biggest_loss)}</td></tr>`;
    }).join('') || '<tr><td colspan="5" class="muted">No games played yet</td></tr>';
    modal({
      title: '📊 Player Stats',
      html: `
        <div class="muted" style="margin-bottom:8px">Lifetime wagered ${usd(player.totalWagered)} ·
          won ${usd(player.totalWon)} · lost ${usd(player.totalLost)}</div>
        <table style="width:100%;border-collapse:collapse;text-align:left;font-size:14px">
          <thead><tr style="color:var(--gold)"><th>Game</th><th>Hands</th><th>Win%</th><th>Big Win</th><th>Big Loss</th></tr></thead>
          <tbody>${rows}</tbody></table>`,
      buttons: [{ label: 'Close' }],
    });
  }

  function speed() { return parseFloat(localStorage.getItem('anim_speed') || '1'); }

  return {
    usd, mountHeader, setBalance, setName, getBalance, setPending,
    toast, modal, celebrate, flyChip, cardEl, flip, speed, openStats, openSettings, confirmReset,
  };
})();
