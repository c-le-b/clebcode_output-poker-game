// lobby.js — boot shared header + ensure player + name prompt.
(async () => {
  UI.mountHeader('lobby');
  document.addEventListener('click', () => Sound.resume(), { once: true });
  try {
    const p = await CasinoAPI.ensure();
    UI.setName(p.name);
    UI.setBalance(p.balanceCents, false);
  } catch (e) {
    UI.toast('Could not reach server', 'lose');
  }
})();
