// Tiny WebAudio synth for Lantern Deep: no audio files, every sound is
// a few oscillators. Starts on the first user gesture, as browsers require.

let ctx = null;
let master = null;

export function ensureAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);
}

function tone(freq, dur, type, gain, slideTo, delay) {
  if (!ctx) return;
  const t0 = ctx.currentTime + (delay || 0);
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type || 'sine';
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain || 0.15, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

export const sfx = {
  step() { tone(140 + Math.random() * 40, 0.07, 'triangle', 0.045, 90); },
  bump() { tone(82, 0.12, 'square', 0.06, 60); },
  gem() { tone(1180, 0.16, 'sine', 0.14); tone(1770, 0.22, 'sine', 0.1, null, 0.06); },
  oil() { tone(420, 0.2, 'sine', 0.13, 760); },
  key() { tone(880, 0.14, 'triangle', 0.16); tone(1320, 0.2, 'triangle', 0.14, null, 0.09); },
  gate() { tone(196, 0.5, 'sawtooth', 0.07, 98); tone(392, 0.4, 'triangle', 0.1, null, 0.12); },
  trap() { tone(300, 0.25, 'square', 0.09, 110); },
  locked() { tone(220, 0.1, 'square', 0.08); tone(220, 0.1, 'square', 0.08, null, 0.13); },
  win() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.42, 'triangle', 0.16, null, i * 0.13)); },
  lose() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.45, 'sine', 0.15, null, i * 0.16)); },
  level() { tone(659, 0.25, 'triangle', 0.14); tone(988, 0.35, 'triangle', 0.14, null, 0.11); },
};
