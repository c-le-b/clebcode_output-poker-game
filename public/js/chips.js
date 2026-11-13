// chips.js — shared chip denomination tray. Values in CENTS.
const Chips = (() => {
  const DENOMS = [500, 2500, 10000, 50000, 100000]; // $5,$25,$100,$500,$1000
  const CLASS = { 500: 'c5', 2500: 'c25', 10000: 'c100', 50000: 'c500', 100000: 'c1000' };
  const COLOR = { 500: '#4a5568', 2500: '#1f8a4c', 10000: '#2b3a67', 50000: '#7d2ea6', 100000: '#b8860b' };
  const LABEL = { 500: '5', 2500: '25', 10000: '100', 50000: '500', 100000: '1K' };

  function tray(container, onSelect) {
    let selected = 2500;
    container.classList.add('chip-tray');
    container.innerHTML = '';
    DENOMS.forEach(v => {
      const c = document.createElement('div');
      c.className = `chip ${CLASS[v]}` + (v === selected ? ' selected' : '');
      c.innerHTML = `<div class="val">${LABEL[v]}</div>`;
      c.dataset.v = v;
      c.onclick = () => {
        selected = v; Sound.sfx.click();
        container.querySelectorAll('.chip').forEach(x => x.classList.toggle('selected', +x.dataset.v === v));
        onSelect && onSelect(v);
      };
      container.appendChild(c);
    });
    return { get value() { return selected; }, color: v => COLOR[v] };
  }
  return { DENOMS, COLOR, LABEL, CLASS, tray };
})();
