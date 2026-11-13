// sound.js — Web Audio tone engine (no assets needed) + global mute.
const Sound = (() => {
  let ctx = null;
  let muted = localStorage.getItem('casino_muted') === '1';
  function ac() { if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)(); return ctx; }

  function tone(freq, dur = 0.12, type = 'sine', gain = 0.15, when = 0) {
    if (muted) return;
    const a = ac(); const t = a.currentTime + when;
    const o = a.createOscillator(); const g = a.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(a.destination);
    o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(dur = 0.15, gain = 0.12) {
    if (muted) return;
    const a = ac(); const n = a.sampleRate * dur;
    const buf = a.createBuffer(1, n, a.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const src = a.createBufferSource(); src.buffer = buf;
    const g = a.createGain(); g.gain.value = gain;
    src.connect(g); g.connect(a.destination); src.start();
  }

  const sfx = {
    chip() { tone(880, 0.05, 'square', 0.08); tone(1200, 0.04, 'square', 0.05, 0.03); },
    chipStack() { for (let i = 0; i < 3; i++) tone(700 + i * 120, 0.04, 'square', 0.06, i * 0.05); },
    deal() { noise(0.08, 0.08); tone(400, 0.05, 'sine', 0.06); },
    flip() { tone(300, 0.06, 'triangle', 0.08); },
    click() { tone(600, 0.04, 'square', 0.06); },
    hold() { tone(520, 0.05, 'square', 0.09); tone(780, 0.05, 'square', 0.06, 0.04); },
    spin() { /* handled as loop by roulette */ },
    dice() { noise(0.18, 0.1); },
    win() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.18, 'triangle', 0.14, i * 0.09)); },
    bigwin() { [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => tone(f, 0.22, 'triangle', 0.16, i * 0.08)); noise(0.3, 0.05); },
    lose() { tone(300, 0.25, 'sawtooth', 0.1); tone(200, 0.3, 'sawtooth', 0.1, 0.12); },
    push() { tone(440, 0.15, 'sine', 0.08); },
    coin() { tone(1200, 0.05, 'square', 0.1); tone(1600, 0.05, 'square', 0.08, 0.05); },
  };

  function ball() { // roulette rolling loop; returns stop fn
    if (muted) return () => {};
    const a = ac(); const o = a.createOscillator(); const g = a.createGain();
    o.type = 'sawtooth'; o.frequency.value = 60; g.gain.value = 0.04;
    o.connect(g); g.connect(a.destination); o.start();
    const iv = setInterval(() => { if (!muted) tone(1500 + Math.random() * 400, 0.02, 'square', 0.03); }, 90);
    return () => { clearInterval(iv); try { o.stop(); } catch (e) {} };
  }

  return {
    sfx, ball,
    get muted() { return muted; },
    toggle() { muted = !muted; localStorage.setItem('casino_muted', muted ? '1' : '0'); return muted; },
    resume() { try { ac().resume(); } catch (e) {} },
  };
})();
