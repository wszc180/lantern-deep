// Lantern Deep soundscape: every sound is synthesized with WebAudio —
// footsteps on stone, a breathing lantern flame, wraith whispers, portal
// chimes, grinding crates and a low dungeon drone under it all.
// Starts on the first user gesture, as browsers require.

let ctx = null;
let master = null;
let ambientOn = false;

export function ensureAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.5;
  const comp = ctx.createDynamicsCompressor();
  master.connect(comp).connect(ctx.destination);
  startAmbient();
}

function startAmbient() {
  if (!ctx || ambientOn) return;
  ambientOn = true;
  // Low drone: two detuned sines through a slow-breathing gain.
  const g = ctx.createGain(); g.gain.value = 0.028; g.connect(master);
  for (const f of [55, 55.7, 110.4]) {
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f;
    o.connect(g); o.start();
  }
  const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07;
  const lfoG = ctx.createGain(); lfoG.gain.value = 0.012;
  lfo.connect(lfoG).connect(g.gain); lfo.start();
  // Wind / flame hiss: filtered noise, wandering cutoff.
  const len = ctx.sampleRate * 2;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; data[i] = last * 3.2; }
  const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
  const filt = ctx.createBiquadFilter(); filt.type = 'bandpass'; filt.frequency.value = 480; filt.Q.value = 0.6;
  const ng = ctx.createGain(); ng.gain.value = 0.016;
  src.connect(filt).connect(ng).connect(master); src.start();
  const wlfo = ctx.createOscillator(); wlfo.frequency.value = 0.11;
  const wlfoG = ctx.createGain(); wlfoG.gain.value = 220;
  wlfo.connect(wlfoG).connect(filt.frequency); wlfo.start();
}

function tone(freq, dur, type, gain, slideTo, delay) {
  if (!ctx) return;
  const t0 = ctx.currentTime + (delay || 0);
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type || 'sine';
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain || 0.15, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noise(dur, gain, freq, delay, q) {
  if (!ctx) return;
  const t0 = ctx.currentTime + (delay || 0);
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buf;
  const filt = ctx.createBiquadFilter(); filt.type = 'bandpass';
  filt.frequency.value = freq || 900; filt.Q.value = q || 0.8;
  const g = ctx.createGain(); g.gain.value = gain || 0.1;
  src.connect(filt).connect(g).connect(master);
  src.start(t0);
}

export const sfx = {
  step(run) { noise(0.07, run ? 0.05 : 0.035, 300 + Math.random() * 160, 0, 0.7); tone(96 + Math.random() * 26, 0.06, 'triangle', 0.03, 64); },
  bump() { tone(82, 0.12, 'square', 0.055, 58); noise(0.08, 0.04, 240); },
  gem(combo) {
    const base = 1046 * Math.pow(1.122, Math.min(8, combo || 0));
    tone(base, 0.18, 'sine', 0.13); tone(base * 1.5, 0.26, 'sine', 0.1, null, 0.055);
    noise(0.12, 0.02, 5200, 0, 3);
  },
  oil() { tone(392, 0.22, 'sine', 0.12, 784); noise(0.18, 0.03, 700, 0, 1.4); },
  key() { [880, 1174, 1568].forEach((f, i) => tone(f, 0.24, 'triangle', 0.14, null, i * 0.08)); },
  gate() { noise(0.7, 0.09, 180, 0, 0.6); tone(147, 0.7, 'sawtooth', 0.05, 98); tone(392, 0.45, 'triangle', 0.09, null, 0.18); },
  plate() { tone(262, 0.16, 'square', 0.07, 196); noise(0.14, 0.05, 420); },
  push() { noise(0.22, 0.07, 260, 0, 0.6); tone(74, 0.2, 'triangle', 0.05, 58); },
  portal() { tone(523, 0.5, 'sine', 0.12, 1568); tone(784, 0.5, 'sine', 0.08, 2093, 0.07); noise(0.45, 0.035, 2400, 0, 2.4); },
  monster() { tone(311, 0.42, 'sawtooth', 0.07, 155); tone(466, 0.36, 'sawtooth', 0.045, 233, 0.05); noise(0.3, 0.05, 1100, 0, 1.8); },
  hurt() { tone(220, 0.3, 'square', 0.11, 110); noise(0.22, 0.08, 650); },
  trap() { noise(0.1, 0.09, 3400, 0, 2); tone(300, 0.28, 'square', 0.09, 104, 0.03); },
  locked() { tone(220, 0.1, 'square', 0.08); tone(220, 0.1, 'square', 0.08, null, 0.13); noise(0.08, 0.04, 1800, 0, 2); },
  star(i) { tone(1318 * Math.pow(1.26, i || 0), 0.4, 'triangle', 0.15); noise(0.2, 0.02, 6000, 0, 3); },
  win() { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.5, 'triangle', 0.15, null, i * 0.12)); noise(0.8, 0.025, 4200, 0.2, 1.6); },
  lose() { [392, 330, 262, 175].forEach((f, i) => tone(f, 0.5, 'sine', 0.14, null, i * 0.17)); noise(0.9, 0.04, 320, 0, 0.7); },
  level() { tone(659, 0.28, 'triangle', 0.13); tone(988, 0.4, 'triangle', 0.13, null, 0.11); tone(1319, 0.5, 'sine', 0.09, null, 0.22); },
};
