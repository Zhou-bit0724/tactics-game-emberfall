// audio.js — all sound is synthesized with WebAudio: soft UI ticks, sword
// and bow strikes, a heal chime, and a slow dusk-pad ambience. No files.

let ctx = null;
let master = null;
let muted = false;
let ambienceTimer = null;

export function ensureAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
    startAmbience();
  } catch { ctx = null; }
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}
export const isMuted = () => muted;

function tone(freq, dur, type = 'sine', vol = 0.18, slideTo = null, delay = 0) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain).connect(master);
  osc.start(t); osc.stop(t + dur + 0.02);
}

function noise(dur, vol = 0.12, freq = 900, delay = 0) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + delay;
  const len = Math.floor(ctx.sampleRate * dur);
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buffer;
  const filter = ctx.createBiquadFilter(); filter.type = 'bandpass'; filter.frequency.value = freq;
  const gain = ctx.createGain(); gain.gain.value = vol;
  src.connect(filter).connect(gain).connect(master);
  src.start(t);
}

export function sfx(name) {
  if (!ctx || muted) return;
  switch (name) {
    case 'select': tone(660, 0.09, 'triangle', 0.12); break;
    case 'move': noise(0.16, 0.05, 500); tone(220, 0.12, 'sine', 0.05, 180); break;
    case 'sword': noise(0.14, 0.16, 2400); tone(320, 0.16, 'square', 0.05, 90); break;
    case 'bow': tone(900, 0.14, 'sawtooth', 0.04, 300); noise(0.1, 0.07, 1800); break;
    case 'magic': tone(520, 0.32, 'sine', 0.14, 1180); tone(780, 0.3, 'triangle', 0.08, 1560, 0.05); break;
    case 'hit': noise(0.12, 0.18, 700); tone(140, 0.14, 'sine', 0.16, 70); break;
    case 'crit': noise(0.2, 0.22, 1100); tone(880, 0.22, 'square', 0.07, 220); break;
    case 'miss': noise(0.18, 0.06, 3000); break;
    case 'heal': [523, 659, 784].forEach((f, i) => tone(f, 0.34, 'sine', 0.1, null, i * 0.09)); break;
    case 'death': tone(300, 0.5, 'triangle', 0.14, 60); noise(0.4, 0.08, 400); break;
    case 'levelup': [392, 523, 659, 784].forEach((f, i) => tone(f, 0.3, 'triangle', 0.12, null, i * 0.1)); break;
    case 'turn': tone(440, 0.18, 'triangle', 0.1); tone(587, 0.22, 'triangle', 0.1, null, 0.12); break;
    case 'enemyturn': tone(233, 0.3, 'triangle', 0.12); tone(196, 0.36, 'triangle', 0.12, null, 0.16); break;
    case 'victory': [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.5, 'triangle', 0.14, null, i * 0.16)); break;
    case 'defeat': [392, 330, 262, 196].forEach((f, i) => tone(f, 0.55, 'triangle', 0.13, null, i * 0.2)); break;
    case 'error': tone(180, 0.14, 'square', 0.06); break;
  }
}

/** A slow, warm pad: two detuned chords alternating under the battle. */
function startAmbience() {
  const chords = [[220, 261.6, 329.6], [196, 246.9, 293.7], [174.6, 220, 261.6], [196, 293.7, 392]];
  let i = 0;
  const play = () => {
    if (!muted) for (const f of chords[i % chords.length]) tone(f, 4.6, 'sine', 0.028);
    i++;
    ambienceTimer = setTimeout(play, 4200);
  };
  play();
}
