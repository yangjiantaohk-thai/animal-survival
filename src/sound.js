// All sounds are made in the browser with Web Audio: no audio files to download.
let ctx = null, master = null, sfxBus = null, ambBus = null;
let muted = localStorage.getItem('as_muted') === '1';
let noiseBuf = null;
const amb = {};

export const isMuted = () => muted;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.8;
  master.connect(ctx.destination);
  sfxBus = ctx.createGain(); sfxBus.gain.value = 0.9; sfxBus.connect(master);
  ambBus = ctx.createGain(); ambBus.gain.value = 0.5; ambBus.connect(master);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  startAmbience();
}

export function toggleMute() {
  muted = !muted;
  localStorage.setItem('as_muted', muted ? '1' : '0');
  if (master) master.gain.setTargetAtTime(muted ? 0 : 0.8, ctx.currentTime, 0.05);
  return muted;
}

function noise(dur, filterType, freq, q = 1, gain = 0.5, when = 0, out = sfxBus) {
  const t = ctx.currentTime + when;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  src.loop = true;
  const f = ctx.createBiquadFilter();
  f.type = filterType; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(out);
  src.start(t, Math.random());
  src.stop(t + dur + 0.05);
  return f;
}

function tone(type, f0, f1, dur, gain = 0.3, when = 0, out = sfxBus) {
  const t = ctx.currentTime + when;
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + dur + 0.05);
  return { o, g };
}

export function sfx(name, vol = 1) {
  if (!ctx || muted) return;
  switch (name) {
    case 'swing': noise(0.18, 'bandpass', 900, 0.8, 0.35 * vol); break;
    case 'hit': tone('sine', 160, 60, 0.22, 0.6 * vol); noise(0.12, 'lowpass', 1200, 1, 0.4 * vol); break;
    case 'hurt': tone('triangle', 220, 90, 0.3, 0.45 * vol); noise(0.15, 'lowpass', 700, 1, 0.35 * vol); break;
    case 'coin': tone('square', 988, 988, 0.08, 0.08); tone('square', 1319, 1319, 0.25, 0.08, 0.08); break;
    case 'level': [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, f, 0.3, 0.18, i * 0.1)); break;
    case 'discover': [784, 988, 1175].forEach((f, i) => tone('sine', f, f, 0.6, 0.15, i * 0.12)); break;
    case 'home': [392, 494, 587, 784].forEach((f) => tone('sine', f, f, 1.4, 0.1)); break;
    case 'buy': [659, 880, 1319].forEach((f, i) => tone('triangle', f, f, 0.25, 0.15, i * 0.07)); break;
    case 'eat': for (let i = 0; i < 3; i++) noise(0.07, 'bandpass', 2500, 2, 0.3, i * 0.12); break;
    case 'drink': for (let i = 0; i < 3; i++) tone('sine', 500, 900, 0.1, 0.18, i * 0.18); break;
    case 'flap': noise(0.12, 'lowpass', 600, 1, 0.25 * vol); break;
    case 'splash': noise(0.4, 'lowpass', 1800, 0.7, 0.4 * vol); break;
    case 'step': noise(0.06, 'lowpass', 400, 1, 0.12 * vol); break;
    case 'die': tone('sawtooth', 300, 60, 1.2, 0.15); break;
    case 'click': tone('sine', 700, 700, 0.05, 0.12); break;
    case 'dash': noise(0.35, 'bandpass', 600, 0.5, 0.35); break;
  }
}

// animal calls: vol 0..1 by distance
export function call(kind, vol = 1) {
  if (!ctx || muted || vol < 0.03) return;
  const out = sfxBus;
  if (kind === 'howl') {
    const t = ctx.currentTime;
    const { o } = tone('sine', 330, 330, 2.2, 0.22 * vol, 0, out);
    o.frequency.linearRampToValueAtTime(520, t + 0.6);
    o.frequency.linearRampToValueAtTime(470, t + 1.6);
    o.frequency.linearRampToValueAtTime(300, t + 2.2);
  } else if (kind === 'roar') {
    const { o } = tone('sawtooth', 110, 70, 1.3, 0.25 * vol, 0, out);
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 500;
    o.disconnect(); o.connect(f).connect(out);
    noise(1.1, 'lowpass', 400, 1, 0.3 * vol);
  } else if (kind === 'screech') {
    tone('sawtooth', 2400, 1300, 0.7, 0.07 * vol, 0, out);
  } else if (kind === 'chirp') {
    for (let i = 0; i < 3; i++) tone('sine', 2600 + Math.random() * 800, 3800, 0.08, 0.06 * vol, i * 0.13, out);
  } else if (kind === 'squeak') {
    tone('sine', 1400, 1800, 0.12, 0.08 * vol, 0, out);
  } else if (kind === 'grunt') {
    tone('sawtooth', 90, 70, 0.4, 0.15 * vol, 0, out);
  } else if (kind === 'trumpet') {
    tone('sawtooth', 420, 560, 1.0, 0.12 * vol, 0, out);
  } else if (kind === 'click') {
    for (let i = 0; i < 6; i++) tone('square', 3000, 3000, 0.02, 0.05 * vol, i * 0.05, out);
  }
}

// ---------- ambience: wind, rain, birds, water
function loopNoise(type, freq, q) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf; src.loop = true;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain(); g.gain.value = 0;
  src.connect(f).connect(g).connect(ambBus);
  src.start();
  return { f, g };
}
function startAmbience() {
  amb.wind = loopNoise('lowpass', 400, 0.5);
  amb.rain = loopNoise('highpass', 2500, 0.3);
  amb.water = loopNoise('lowpass', 300, 0.8);
}

let birdT = 3;
// state: { biome, underwater, height, dt, flying }
export function updateAmbience(st) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const windy = st.biome === 'snow' || st.biome === 'mountain' ? 0.5 : 0.18;
  const w = st.underwater ? 0 : windy + Math.min(0.4, st.height / 80) + (st.flying ? 0.15 : 0);
  amb.wind.g.gain.setTargetAtTime(w * (0.7 + 0.3 * Math.sin(t * 0.3)), t, 0.5);
  amb.wind.f.frequency.setTargetAtTime(300 + Math.sin(t * 0.21) * 150 + (st.flying ? 300 : 0), t, 0.5);
  amb.rain.g.gain.setTargetAtTime(st.biome === 'rainforest' && !st.underwater ? 0.22 : 0, t, 0.5);
  amb.water.g.gain.setTargetAtTime(st.underwater ? 0.6 : 0, t, 0.3);
  birdT -= st.dt;
  if (birdT <= 0 && !st.underwater) {
    birdT = 2 + Math.random() * 6;
    if (st.biome === 'grassland' || st.biome === 'rainforest' || st.biome === 'super') call('chirp', 0.6);
    if (st.biome === 'rainforest' && Math.random() < 0.3) call('squeak', 0.6);
  }
}
