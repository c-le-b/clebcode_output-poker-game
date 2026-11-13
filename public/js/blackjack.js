// blackjack.js — deal/flip animations + action buttons driven by server legal state.
(async () => {
  UI.mountHeader('blackjack');
  document.addEventListener('click', () => Sound.resume(), { once: true });
  const player = await CasinoAPI.ensure();
  UI.setName(player.name); UI.setBalance(player.balanceCents, false);

  const dealerEl = document.getElementById('dealer');
  const dealerVal = document.getElementById('dealerVal');
  const playerEl = document.getElementById('player');
  const actionsEl = document.getElementById('actions');
  const banner = document.getElementById('banner');
  const shoeEl = document.getElementById('shoe');
  const betAmtEl = document.getElementById('betAmt');
  const betSpot = document.getElementById('betSpot');
  const dealBtn = document.getElementById('dealBtn');
  const chipTray = Chips.tray(document.getElementById('chipTray'));

  let betCents = 0, inRound = false, busy = false;
  const D = ms => new Promise(r => setTimeout(r, ms * UI.speed()));

  document.getElementById('chipTray').addEventListener('click', () => {
    if (inRound || busy) return;
    betCents += chipTray.value;
    if (betCents > UI.getBalance()) { betCents -= chipTray.value; UI.toast('Insufficient balance', 'lose'); return; }
    betAmtEl.textContent = UI.usd(betCents);
    // chip land animation
    const disc = document.createElement('div'); disc.className = 'disc';
    disc.style.setProperty('--c', Chips.COLOR[chipTray.value]);
    disc.style.bottom = (betSpot.querySelectorAll('.disc').length * 4) + 'px';
    betSpot.appendChild(disc); Sound.sfx.chip();
  });
  document.getElementById('clearBet').onclick = () => {
    if (inRound || busy) return; betCents = 0; betAmtEl.textContent = '$0';
    betSpot.querySelectorAll('.disc').forEach(d => d.remove());
  };

  async function dealCardTo(container, code, faceUp, delay = 0) {
    await D(delay / 1000);
    const el = UI.cardEl(code, false);
    el.classList.add('dealing');
    container.appendChild(el); Sound.sfx.deal();
    await D(0.28);
    if (faceUp) { UI.flip(el, true); }
    return el;
  }

  function renderActions(legal) {
    actionsEl.innerHTML = '';
    const map = { hit: 'HIT', stand: 'STAND', double: 'DOUBLE', split: 'SPLIT', surrender: 'SURRENDER' };
    legal.forEach(a => {
      const b = document.createElement('button'); b.className = 'btn'; b.textContent = map[a] || a.toUpperCase();
      b.onclick = () => act(a); actionsEl.appendChild(b);
    });
  }

  function renderState(round, animateDealer = false) {
    // dealer
    dealerEl.innerHTML = '';
    round.dealer.cards.forEach((c, i) => {
      const up = !(round.dealer.hole && i === 1);
      const el = UI.cardEl(c === 'BACK' ? 'BACK' : c, up);
      dealerEl.appendChild(el);
    });
    dealerVal.textContent = round.dealer.hole ? '?' : round.dealer.total;
    dealerVal.className = 'hand-val' + (round.dealer.bust ? ' bust' : '');
    // player hands
    playerEl.innerHTML = '';
    round.hands.forEach((h, i) => {
      const area = document.createElement('div'); area.className = 'hand-area hand' + (i === round.active && round.phase === 'player' ? ' active' : '');
      const cards = document.createElement('div'); cards.className = 'hand-row';
      h.cards.forEach(c => cards.appendChild(UI.cardEl(c, true)));
      const val = document.createElement('div');
      val.className = 'hand-val' + (h.bust ? ' bust' : h.blackjack ? ' bj' : '');
      val.textContent = (h.blackjack ? 'BJ ' : '') + h.total + (h.soft ? ' (soft)' : '');
      const lbl = document.createElement('div'); lbl.className = 'hand-label';
      lbl.textContent = (round.hands.length > 1 ? `Hand ${i + 1} · ` : '') + UI.usd(h.bet);
      area.append(lbl, cards, val); playerEl.appendChild(area);
    });
  }

  dealBtn.onclick = async () => {
    if (inRound || busy) return;
    if (betCents <= 0) { UI.toast('Place a bet', 'lose'); return; }
    busy = true; inRound = true; UI.setPending(true); dealBtn.classList.add('locked');
    banner.textContent = '';
    let resp;
    try { resp = await CasinoAPI.bjDeal(betCents, true); }
    catch (e) { busy = false; inRound = false; UI.setPending(false); dealBtn.classList.remove('locked'); UI.toast(e.status === 402 ? 'Insufficient balance' : 'Deal failed', 'lose'); return; }
    UI.setBalance(UI.getBalance() - betCents); // reflect debit shown by server response
    if (resp.balanceCents != null) UI.setBalance(resp.balanceCents);
    UI.setPending(false);
    shoeEl.textContent = resp.round.justShuffled ? 'Shoe: shuffled ♻' : 'Shoe: in play';

    // animated deal: player, dealer, player, dealer(hole)
    const r = resp.round;
    dealerEl.innerHTML = ''; playerEl.innerHTML = '';
    const pcards = r.hands[0].cards, dcards = r.dealer.cards;
    const pRow = document.createElement('div'); pRow.className = 'hand-row'; 
    const pArea = document.createElement('div'); pArea.className = 'hand-area hand active';
    const pLbl = document.createElement('div'); pLbl.className = 'hand-label'; pLbl.textContent = UI.usd(r.hands[0].bet);
    const pVal = document.createElement('div'); pVal.className = 'hand-val';
    pArea.append(pLbl, pRow, pVal); playerEl.appendChild(pArea);

    await dealCardTo(pRow, pcards[0], true, 0);
    const dc0 = await dealCardTo(dealerEl, dcards[0], true, 180);
    await dealCardTo(pRow, pcards[1], true, 180);
    const dc1 = await dealCardTo(dealerEl, 'BACK', false, 180); // hole face-down
    pVal.textContent = r.hands[0].total + (r.hands[0].blackjack ? ' BJ' : '');
    dealerVal.textContent = '?';

    handleRound(resp);
    busy = false;
  };

  async function act(a) {
    if (busy) return; busy = true;
    actionsEl.classList.add('locked');
    let resp;
    try {
      if (a === 'insurance-yes') resp = await CasinoAPI.bjAction('insurance', { take: true });
      else if (a === 'insurance-no') resp = await CasinoAPI.bjAction('insurance', { take: false });
      else resp = await CasinoAPI.bjAction(a);
    } catch (e) { busy = false; actionsEl.classList.remove('locked'); UI.toast('Action failed', 'lose'); return; }
    if (resp.balanceCents != null && (a === 'double' || a === 'split' || a === 'insurance-yes')) UI.setBalance(resp.balanceCents);
    await D(0.15);
    handleRound(resp);
    actionsEl.classList.remove('locked'); busy = false;
  }

  function handleRound(resp) {
    const r = resp.round;
    if (r.phase === 'settled') { renderState(r); return settle(resp); }
    renderState(r);
    // insurance prompt
    if (r.insuranceOffered) {
      actionsEl.innerHTML = '';
      const lbl = document.createElement('div'); lbl.className = 'hand-label'; lbl.textContent = 'Insurance?';
      const y = document.createElement('button'); y.className = 'btn'; y.textContent = 'TAKE'; y.onclick = () => act('insurance-yes');
      const n = document.createElement('button'); n.className = 'btn ghost'; n.textContent = 'NO'; n.onclick = () => act('insurance-no');
      actionsEl.append(lbl, y, n);
      return;
    }
    renderActions(r.legal);
    Sound.sfx.flip();
  }

  async function settle(resp) {
    // flip dealer hole card
    const holeCard = dealerEl.children[1];
    if (holeCard) { holeCard.dataset.code = resp.round.dealer.cards[1]; }
    // re-render dealer fully face up with flip
    dealerEl.innerHTML = '';
    resp.round.dealer.cards.forEach((c, i) => {
      const el = UI.cardEl(c, i === 0); dealerEl.appendChild(el);
      if (i > 0) setTimeout(() => UI.flip(el, true), 120 * i);
    });
    await D(0.5);
    dealerVal.textContent = resp.round.dealer.total;
    dealerVal.className = 'hand-val' + (resp.round.dealer.bust ? ' bust' : '');
    actionsEl.innerHTML = '';

    const net = resp.netCents;
    UI.setBalance(resp.balanceCents);
    if (net > 0) { banner.textContent = `You win ${UI.usd(net)}!`; banner.style.color = '#3fe08a';
      UI.celebrate(net >= betCents * 2); }
    else if (net < 0) { banner.textContent = `You lose ${UI.usd(-net)}`; banner.style.color = '#ff9b8a'; Sound.sfx.lose(); }
    else { banner.textContent = 'Push'; banner.style.color = 'var(--gold)'; Sound.sfx.push(); }

    inRound = false; UI.setPending(false); dealBtn.classList.remove('locked');
    // reset bet spot for next hand
    setTimeout(() => { betCents = 0; betAmtEl.textContent = '$0'; betSpot.querySelectorAll('.disc').forEach(d => d.remove()); }, 1200);
  }
})();
