// VOLTLINE audio engine — everything synthesized with Web Audio, no assets.
// Public API: audio.unlock / setMusic / setEngine / sfx / setVolumes / setMuted
//             audio.setTheme(theme) / audio.duck(amount, seconds)
// Every public method is a safe no-op before unlock() and never throws.
// Themes: city | desert | ice | void | coast | grove | storm | candy | reef
// (unknown -> city). Race / final / results music takes the world's flavour;
// menu stays neutral. Theme changes land on the next bar.

const MAX_SFX_VOICES = 24;
const MAX_MUSIC_VOICES = 30;
const LOOKAHEAD = 0.1;      // seconds scheduled ahead
const TICK_MS = 25;
const FADE = 0.6;           // music crossfade seconds

let ctx = null;
let master = null, comp = null, musicBus = null, sfxBus = null, engineBus = null;
let noiseBuf = null;
let listenersInstalled = false;

const vol = { master: 0.9, music: 0.35, sfx: 0.8 };
let muted = false;

const live = { m: 0, s: 0 }; // live voice counters (music / sfx)

let wantMusic = null;   // requested music name (may be set before unlock)
let track = null;       // currently playing track object
let timer = null;

let eng = null;         // engine node graph
let engLastT = -1;
let engSilent = true;
let lastRoulette = 0;
let lastDraw = 0;

let duckNode = null;    // global music duck (replays, eliminations)
let duckLevel = 1;
let duckEnd = 0;

let curTheme = 'city';  // requested world theme (may be set before unlock)

/* ------------------------------------------------------------------ utils */

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function num(v, d) { return (typeof v === 'number' && isFinite(v)) ? v : d; }
function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }
function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }

function resumeCtx() {
  try {
    if (!ctx || ctx.state === 'running' || ctx.state === 'closed') return;
    const p = ctx.resume();
    if (p && typeof p.catch === 'function') p.catch(function () {});
  } catch (e) { /* ignore */ }
}

function applyVolumes() {
  if (!ctx) return;
  try {
    const t = ctx.currentTime;
    master.gain.setTargetAtTime(muted ? 0 : vol.master, t, 0.03);
    musicBus.gain.setTargetAtTime(vol.music, t, 0.03);
    sfxBus.gain.setTargetAtTime(vol.sfx, t, 0.03);
  } catch (e) { /* ignore */ }
}

function installListeners() {
  if (listenersInstalled || typeof document === 'undefined') return;
  listenersInstalled = true;
  const onGesture = function () { resumeCtx(); };
  try {
    document.addEventListener('visibilitychange', function () {
      try {
        if (!ctx || ctx.state === 'closed') return;
        if (document.hidden) {
          if (ctx.state === 'running') {
            const p = ctx.suspend();
            if (p && typeof p.catch === 'function') p.catch(function () {});
          }
        } else {
          resumeCtx();
        }
      } catch (e) { /* ignore */ }
    });
    document.addEventListener('touchend', onGesture, { passive: true });
    document.addEventListener('pointerup', onGesture, { passive: true });
    document.addEventListener('keydown', onGesture);
  } catch (e) { /* ignore */ }
}

function initContext() {
  const AC = (typeof window !== 'undefined') && (window.AudioContext || window.webkitAudioContext);
  if (!AC) return false;
  let c;
  try { c = new AC({ latencyHint: 'interactive' }); }
  catch (e) { c = new AC(); }

  // shared 2s white-noise buffer
  const len = Math.floor(c.sampleRate * 2);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

  const m = c.createGain();
  const cp = c.createDynamicsCompressor();
  cp.threshold.value = -14;
  cp.knee.value = 12;
  cp.ratio.value = 6;
  cp.attack.value = 0.003;
  cp.release.value = 0.2;
  const mb = c.createGain();
  const sb = c.createGain();
  const eb = c.createGain();
  m.gain.value = muted ? 0 : vol.master;
  mb.gain.value = vol.music;
  sb.gain.value = vol.sfx;
  eb.gain.value = 0.55;
  const dn = c.createGain();
  dn.gain.value = 1;
  mb.connect(dn);
  dn.connect(m);
  sb.connect(m);
  eb.connect(sb);
  m.connect(cp);
  cp.connect(c.destination);

  ctx = c; noiseBuf = buf; master = m; comp = cp; musicBus = mb; sfxBus = sb; engineBus = eb;
  duckNode = dn;
  return true;
}

/* ------------------------------------------------------- one-shot voices */

// kind: 'm' (music) or 's' (sfx)
function track1(src, kind, extra, extra2) {
  live[kind]++;
  src.onended = function () {
    live[kind]--;
    if (live[kind] < 0) live[kind] = 0;
    try { if (extra) extra.disconnect(); } catch (e) { /* ignore */ }
    try { if (extra2) extra2.disconnect(); } catch (e) { /* ignore */ }
  };
}

function envPerc(g, t, atk, dur, peak) {
  atk = Math.min(atk || 0.004, dur * 0.5);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(Math.max(0.0002, peak), t + atk);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
}

// SFX tone: oscillator with optional exponential pitch glide and percussive envelope.
function tone(dest, t, type, f0, f1, dur, peak, atk) {
  if (live.s >= MAX_SFX_VOICES) return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
  envPerc(g, t, atk, dur, peak);
  o.connect(g); g.connect(dest);
  o.start(t); o.stop(t + dur + 0.03);
  track1(o, 's', g);
}

// SFX noise: shared noise buffer through a swept biquad with percussive envelope.
function nz(dest, t, ftype, f0, f1, q, dur, peak, atk) {
  if (live.s >= MAX_SFX_VOICES) return;
  const s = ctx.createBufferSource();
  const f = ctx.createBiquadFilter();
  const g = ctx.createGain();
  s.buffer = noiseBuf; s.loop = true;
  f.type = ftype;
  f.frequency.setValueAtTime(f0, t);
  if (f1 && f1 !== f0) f.frequency.exponentialRampToValueAtTime(Math.max(10, f1), t + dur);
  f.Q.value = q;
  envPerc(g, t, atk, dur, peak);
  s.connect(f); f.connect(g); g.connect(dest);
  s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.03);
  track1(s, 's', g);
}

/* -------------------------------------------------------------------- SFX */

function sparks(o, t, base, shimmer) {
  for (let i = 0; i < 3; i++) {
    tone(o, t + i * 0.045, 'square', base * (1 + 0.25 * i), base * (1.5 + 0.25 * i), 0.07, 0.15);
  }
  nz(o, t, 'highpass', 5000, 8000, 0.7, 0.14, 0.16);
  if (shimmer) {
    tone(o, t + 0.09, 'sine', base * 3, base * 3.02, 0.35, 0.14);
    tone(o, t + 0.135, 'square', base * 2, base * 3, 0.08, 0.13);
  }
}

const SFX = {
  ui_move: function (o, t) {
    tone(o, t, 'triangle', 880, 1100, 0.05, 0.28);
  },
  ui_select: function (o, t) {
    tone(o, t, 'square', 660, 0, 0.07, 0.16);
    tone(o, t + 0.06, 'square', 990, 0, 0.13, 0.16);
    tone(o, t + 0.06, 'triangle', 1980, 0, 0.16, 0.12);
  },
  ui_back: function (o, t) {
    tone(o, t, 'triangle', 520, 290, 0.13, 0.3);
    tone(o, t, 'square', 260, 150, 0.1, 0.08);
  },
  count_beep: function (o, t) {
    tone(o, t, 'square', 440, 0, 0.18, 0.2);
    tone(o, t, 'sine', 880, 0, 0.2, 0.2);
  },
  count_go: function (o, t) {
    tone(o, t, 'square', 880, 0, 0.55, 0.2);
    tone(o, t, 'sawtooth', 1320, 0, 0.5, 0.1);
    tone(o, t, 'sine', 440, 0, 0.55, 0.25);
    nz(o, t, 'highpass', 3000, 7000, 0.7, 0.25, 0.18);
  },
  boost: function (o, t) {
    nz(o, t, 'bandpass', 400, 5200, 1.2, 0.65, 0.5, 0.04);
    tone(o, t, 'sawtooth', 120, 540, 0.5, 0.22, 0.02);
    tone(o, t, 'sine', 140, 55, 0.3, 0.5);
    tone(o, t + 0.05, 'triangle', 600, 1800, 0.35, 0.12, 0.05);
  },
  drift_start: function (o, t) {
    nz(o, t, 'bandpass', 2800, 1500, 5, 0.26, 0.4, 0.01);
    tone(o, t, 'sawtooth', 520, 380, 0.12, 0.08);
  },
  drift_tier1: function (o, t) { sparks(o, t, 700, false); },
  drift_tier2: function (o, t) { sparks(o, t, 1000, false); },
  drift_tier3: function (o, t) { sparks(o, t, 1400, true); },
  item_pick: function (o, t) {
    const f = [784, 988, 1175, 1568];
    for (let i = 0; i < 4; i++) tone(o, t + i * 0.045, 'triangle', f[i], 0, 0.12, 0.26);
    tone(o, t + 0.135, 'sine', 3136, 0, 0.2, 0.08);
  },
  item_roulette: function (o, t) {
    tone(o, t, 'square', 1150 + Math.random() * 250, 0, 0.03, 0.11, 0.002);
  },
  item_ready: function (o, t) {
    tone(o, t, 'sine', 1047, 0, 0.22, 0.26);
    tone(o, t, 'triangle', 2094, 0, 0.12, 0.08);
    tone(o, t + 0.09, 'sine', 1568, 0, 0.34, 0.26);
    tone(o, t + 0.09, 'triangle', 3136, 0, 0.2, 0.07);
  },
  item_use: function (o, t) {
    tone(o, t, 'sawtooth', 300, 950, 0.18, 0.18);
    nz(o, t, 'bandpass', 1000, 3400, 2, 0.22, 0.3, 0.02);
  },
  bolt_fire: function (o, t) {
    tone(o, t, 'sawtooth', 1900, 200, 0.24, 0.26);
    tone(o, t, 'square', 2500, 320, 0.16, 0.11);
    nz(o, t, 'highpass', 4000, 0, 0.7, 0.08, 0.25);
  },
  trap_drop: function (o, t) {
    tone(o, t, 'sine', 420, 90, 0.24, 0.4);
    tone(o, t + 0.2, 'square', 170, 120, 0.09, 0.14);
    nz(o, t + 0.2, 'lowpass', 900, 300, 0.7, 0.1, 0.3);
    tone(o, t + 0.26, 'sine', 1400, 0, 0.08, 0.1);
  },
  shield_on: function (o, t) {
    tone(o, t, 'sine', 300, 1200, 0.42, 0.26, 0.03);
    tone(o, t, 'triangle', 450, 1800, 0.42, 0.13, 0.03);
    nz(o, t, 'bandpass', 4000, 8000, 3, 0.45, 0.12, 0.1);
    tone(o, t + 0.36, 'sine', 2400, 0, 0.3, 0.1);
  },
  shield_hit: function (o, t) {
    tone(o, t, 'triangle', 1500, 480, 0.26, 0.3);
    tone(o, t, 'sine', 2250, 2000, 0.32, 0.14);
    nz(o, t, 'bandpass', 3000, 1200, 2, 0.12, 0.3);
  },
  storm: function (o, t) {
    nz(o, t, 'lowpass', 7000, 180, 0.9, 1.25, 0.6, 0.01);
    tone(o, t, 'sawtooth', 95, 30, 1.0, 0.32);
    tone(o, t, 'sine', 70, 38, 0.7, 0.6);
    for (let i = 0; i < 8; i++) {
      const tt = t + 0.03 + Math.random() * 0.8;
      const f = 900 + Math.random() * 3200;
      tone(o, tt, 'square', f, f * (0.4 + Math.random() * 0.4), 0.035 + Math.random() * 0.04, 0.14, 0.002);
    }
  },
  hit: function (o, t) {
    nz(o, t, 'lowpass', 2000, 200, 0.8, 0.26, 0.6);
    tone(o, t, 'sine', 165, 45, 0.3, 0.6);
    tone(o, t, 'square', 230, 80, 0.15, 0.16);
  },
  spinout: function (o, t) {
    for (let i = 0; i < 4; i++) {
      tone(o, t + i * 0.15, 'triangle', 1000 - 150 * i, 420 - 60 * i, 0.15, 0.24);
    }
    nz(o, t, 'bandpass', 1900, 700, 3, 0.7, 0.2, 0.02);
  },
  wall: function (o, t) {
    nz(o, t, 'lowpass', 1000, 150, 0.8, 0.18, 0.6);
    tone(o, t, 'sine', 115, 50, 0.2, 0.6);
    tone(o, t, 'square', 95, 60, 0.08, 0.18);
  },
  lap: function (o, t) {
    tone(o, t, 'triangle', 784, 0, 0.16, 0.26);
    tone(o, t, 'square', 784, 0, 0.1, 0.08);
    tone(o, t + 0.1, 'triangle', 1175, 0, 0.36, 0.26);
    tone(o, t + 0.1, 'square', 1175, 0, 0.22, 0.08);
  },
  final_lap: function (o, t) {
    const seq = [[0, 880, 0.1], [0.11, 880, 0.1], [0.22, 1319, 0.5]];
    for (let i = 0; i < seq.length; i++) {
      tone(o, t + seq[i][0], 'square', seq[i][1], 0, seq[i][2], 0.15);
      tone(o, t + seq[i][0], 'sawtooth', seq[i][1] * 1.005, 0, seq[i][2], 0.1);
    }
    tone(o, t + 0.22, 'sine', 659.5, 0, 0.5, 0.18);
  },
  finish: function (o, t) {
    const up = [523.25, 659.25, 783.99, 1046.5];
    for (let i = 0; i < 4; i++) {
      tone(o, t + i * 0.09, 'triangle', up[i], 0, 0.16, 0.24);
      tone(o, t + i * 0.09, 'sawtooth', up[i], 0, 0.12, 0.07);
    }
    const ch = [1046.5, 1318.5, 1568];
    for (let i = 0; i < 3; i++) {
      tone(o, t + 0.36, 'triangle', ch[i], 0, 1.0, 0.17, 0.01);
      tone(o, t + 0.36, 'sawtooth', ch[i] * 0.5 * 1.004, 0, 0.9, 0.06, 0.01);
    }
    nz(o, t + 0.36, 'highpass', 6000, 9000, 0.7, 0.6, 0.1, 0.01);
  },
  overtake: function (o, t) {
    tone(o, t, 'triangle', 600, 1200, 0.09, 0.25);
    tone(o, t + 0.07, 'triangle', 900, 1800, 0.11, 0.22);
  },
  slipstream: function (o, t) {
    nz(o, t, 'bandpass', 800, 2600, 1.5, 0.55, 0.32, 0.2);
    tone(o, t, 'sine', 500, 720, 0.5, 0.07, 0.2);
  },
  // springy whoosh-up leaving a ramp
  jump: function (o, t) {
    tone(o, t, 'sine', 160, 640, 0.26, 0.4, 0.01);
    tone(o, t + 0.02, 'triangle', 320, 1100, 0.2, 0.14, 0.01);
    nz(o, t, 'bandpass', 500, 3800, 1.4, 0.36, 0.3, 0.03);
  },
  // soft thud + short hiss (scaled by opts.vol through the voice gain)
  land: function (o, t) {
    tone(o, t, 'sine', 130, 46, 0.24, 0.6, 0.003);
    nz(o, t, 'lowpass', 1400, 180, 0.8, 0.16, 0.4, 0.003);
    nz(o, t + 0.02, 'highpass', 3500, 6500, 0.7, 0.22, 0.12, 0.02);
  },
  // quick rising sparkle sweep while flipping
  trick: function (o, t) {
    const f = [1047, 1319, 1568, 2093, 2637];
    for (let i = 0; i < f.length; i++) tone(o, t + i * 0.04, 'sine', f[i], f[i] * 1.06, 0.1, 0.14, 0.003);
    tone(o, t, 'triangle', 400, 1600, 0.25, 0.08, 0.02);
    nz(o, t, 'bandpass', 1500, 9000, 2, 0.32, 0.18, 0.05);
  },
  // bright reward chord stab + shimmer
  trick_land: function (o, t) {
    const ch = [587.33, 739.99, 880, 1174.66];
    for (let i = 0; i < ch.length; i++) tone(o, t, 'triangle', ch[i], 0, 0.42, 0.16, 0.004);
    tone(o, t, 'sawtooth', ch[0] * 1.003, 0, 0.18, 0.06, 0.004);
    tone(o, t, 'sawtooth', ch[2] * 0.997, 0, 0.18, 0.05, 0.004);
    tone(o, t + 0.08, 'sine', 2349.3, 0, 0.5, 0.1, 0.005);
    tone(o, t + 0.14, 'sine', 2960, 0, 0.45, 0.08, 0.005);
    nz(o, t + 0.04, 'highpass', 6500, 9000, 0.7, 0.6, 0.1, 0.02);
  },
  // dramatic falling buzz + explosion burst
  eliminated: function (o, t) {
    tone(o, t, 'sawtooth', 520, 48, 1.1, 0.3, 0.005);
    tone(o, t, 'square', 390, 36, 1.0, 0.14, 0.005);
    nz(o, t + 0.05, 'lowpass', 4000, 120, 0.9, 1.3, 0.7, 0.005);
    nz(o, t + 0.05, 'bandpass', 1200, 300, 1.5, 0.5, 0.35, 0.003);
    tone(o, t + 0.05, 'sine', 110, 28, 0.9, 0.7, 0.003);
  },
  // two short tense ticks
  ko_warn: function (o, t) {
    for (let i = 0; i < 2; i++) {
      const k = t + i * 0.17;
      tone(o, k, 'square', 1760, 1700, 0.05, 0.16, 0.001);
      tone(o, k, 'triangle', 880, 0, 0.07, 0.2, 0.001);
    }
  },
  // tape-rewind style whoosh
  replay: function (o, t) {
    nz(o, t, 'bandpass', 250, 4200, 3, 0.55, 0.4, 0.25);
    tone(o, t, 'sawtooth', 90, 1100, 0.5, 0.07, 0.2);
    tone(o, t + 0.47, 'triangle', 1800, 600, 0.1, 0.12, 0.003);
  },
  // wings out: big airy lift
  launch: function (o, t) {
    nz(o, t, 'bandpass', 300, 6500, 1.1, 0.75, 0.5, 0.06);
    tone(o, t, 'sine', 130, 780, 0.5, 0.4, 0.02);
    tone(o, t + 0.06, 'triangle', 392, 1568, 0.45, 0.14, 0.03);
    tone(o, t + 0.3, 'sine', 1568, 0, 0.5, 0.1, 0.02);
  },
  // rivals' ring pickups (quiet); the player's own use ring_run, which climbs a pentatonic scale with the streak
  ring: function (o, t) { tone(o, t, 'sine', 1319, 0, 0.12, 0.06, 0.003); },
  ring_run: function (o, t, opts) {
    const P = [0, 2, 4, 7, 9], n = Math.min(14, Math.max(0, ((opts && opts.step) || 1) - 1));
    const f = 587.33 * Math.pow(2, (P[n % 5] + 12 * Math.floor(n / 5)) / 12);
    tone(o, t, 'sine', f, 0, 0.32, 0.28, 0.003);
    tone(o, t, 'triangle', f * 2, 0, 0.16, 0.1, 0.003);
    tone(o, t + 0.05, 'sine', f * 1.5, 0, 0.3, 0.14, 0.003);
  },
  volt_ready: function (o, t) {
    const f = [523.25, 783.99, 1046.5];
    for (let i = 0; i < 3; i++) { tone(o, t + i * 0.07, 'square', f[i], 0, 0.12, 0.09, 0.003); tone(o, t + i * 0.07, 'sine', f[i] * 2, 0, 0.3, 0.14, 0.003); }
    nz(o, t, 'highpass', 5000, 9000, 0.8, 0.4, 0.1, 0.02);
  },
  volt_end: function (o, t) { tone(o, t, 'triangle', 900, 300, 0.22, 0.18, 0.005); },
  volt_arc: function (o, t) {
    tone(o, t, 'sine', 220, 32, 0.8, 0.8, 0.003);
    nz(o, t, 'lowpass', 6000, 160, 0.9, 0.8, 0.6, 0.004);
    tone(o, t, 'sawtooth', 1200, 90, 0.35, 0.16, 0.003);
  },
  volt_lance: function (o, t) {
    nz(o, t, 'bandpass', 700, 9000, 1.4, 1.1, 0.5, 0.05);
    tone(o, t, 'sawtooth', 90, 1300, 0.7, 0.24, 0.02);
    tone(o, t, 'sine', 60, 240, 0.6, 0.5, 0.01);
  },
  volt_wisp: function (o, t) {
    const f = [659.25, 987.77, 1318.5, 1975.5];
    for (let i = 0; i < 4; i++) tone(o, t + i * 0.05, 'sine', f[i], f[i] * 0.99, 0.7, 0.14, 0.05);
    nz(o, t, 'bandpass', 6000, 1200, 3, 0.7, 0.16, 0.1);
  },
  volt_razor: function (o, t) {
    for (let i = 0; i < 4; i++) tone(o, t + i * 0.055, 'sawtooth', 330 * (1 + i * 0.5), 440 * (1 + i * 0.5), 0.08, 0.2, 0.002);
    nz(o, t, 'highpass', 3000, 8000, 0.8, 0.45, 0.28, 0.01);
  },
  volt_bastion: function (o, t) {
    tone(o, t, 'square', 73.4, 0, 0.6, 0.26, 0.01);
    tone(o, t, 'sawtooth', 146.8, 0, 0.6, 0.2, 0.01);
    tone(o, t + 0.12, 'sawtooth', 220, 0, 0.6, 0.16, 0.01);
    nz(o, t, 'lowpass', 900, 200, 0.9, 0.4, 0.6, 0.004);
  },
  volt_halo: function (o, t) {
    const f = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    for (let i = 0; i < 5; i++) tone(o, t + i * 0.045, 'triangle', f[i], 0, 0.5, 0.15, 0.01);
    nz(o, t, 'bandpass', 500, 7000, 1.2, 0.7, 0.3, 0.05);
  },
  combo_end: function (o, t) { tone(o, t, 'triangle', 520, 220, 0.24, 0.2, 0.005); },
  star: function (o, t) {
    tone(o, t, 'triangle', 1046.5, 0, 0.14, 0.2, 0.003);
    tone(o, t + 0.09, 'triangle', 1568, 0, 0.4, 0.22, 0.003);
    tone(o, t + 0.09, 'sine', 3136, 0, 0.4, 0.08, 0.003);
  },
  level_up: function (o, t) {
    const f = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1568];
    for (let i = 0; i < 6; i++) { tone(o, t + i * 0.08, 'triangle', f[i], 0, 0.3, 0.2, 0.004); tone(o, t + i * 0.08, 'square', f[i], 0, 0.1, 0.05, 0.004); }
    for (const q of [1046.5, 1318.5, 1568]) tone(o, t + 0.5, 'triangle', q, 0, 0.9, 0.14, 0.01);
  },
  studio_draw: function (o, t) {
    nz(o, t, 'highpass', 3500, 5000, 0.8, 0.03, 0.07, 0.002);
  },
  studio_ok: function (o, t) {
    tone(o, t, 'sine', 784, 0, 0.12, 0.18, 0.005);
    tone(o, t + 0.08, 'sine', 1175, 0, 0.2, 0.18, 0.005);
    tone(o, t + 0.08, 'triangle', 2350, 0, 0.12, 0.04, 0.005);
  },
  studio_bad: function (o, t) {
    tone(o, t, 'triangle', 196, 150, 0.16, 0.24, 0.005);
    tone(o, t, 'sine', 98, 0, 0.16, 0.2, 0.005);
  },
};

function playSfx(name, opts) {
  if (!ctx || ctx.state !== 'running') return;
  if (typeof name !== 'string' || !has(SFX, name)) return;
  if (live.s >= MAX_SFX_VOICES) return;
  const now = ctx.currentTime;
  if (name === 'item_roulette') {
    if (now - lastRoulette < 0.03) return;
    lastRoulette = now;
  } else if (name === 'studio_draw') {
    if (now - lastDraw < 0.035 && now >= lastDraw) return;
    lastDraw = now;
  }
  const v = clamp(num(opts && opts.vol, 1), 0, 1);
  const pan = clamp(num(opts && opts.pan, 0), -1, 1);
  if (v <= 0) return;
  const o = ctx.createGain();
  o.gain.value = v;
  let p = null;
  if (pan !== 0 && typeof ctx.createStereoPanner === 'function') {
    p = ctx.createStereoPanner();
    p.pan.value = pan;
    o.connect(p);
    p.connect(sfxBus);
  } else {
    o.connect(sfxBus);
  }
  try {
    SFX[name](o, now + 0.005, opts);
  } finally {
    setTimeout(function () {
      try { o.disconnect(); if (p) p.disconnect(); } catch (e) { /* ignore */ }
    }, 3500);
  }
}

/* ------------------------------------------------------------------ MUSIC */

const _ = null;

// chords: [semitone offset from root, third (3 = minor, 4 = major)]
const RACE = {
  bpm: 140, transpose: 0,
  root: 45, padBase: 57, arpBase: 69, leadBase: 69,
  chords: [[0, 3], [-4, 4], [-2, 4], [-5, 3]],          // Am F G Em
  kick:  'x.....x...x.....',
  snare: '....x.......x...',
  hat:   'x.x.x.x.x.x.x.o.',
  bass:  [1, 0, 1, 1, 0, 1, 2, 0, 1, 0, 1, 1, 0, 1, 2, 1],
  bassType: 'saw', bassLen: 0.9, bassCut: 900,
  arpEvery: 1, arp: [0, 2, 3, 2, 4, 2, 3, 1, 0, 2, 3, 2, 5, 4, 3, 2], arpType: 'square',
  leadType: 'saw',
  lead: [
    [12, _, _, 7, _, _, 10, _, 12, _, _, 15, _, 14, _, _],
    [12, _, _, 8, _, _, 12, _, 17, _, _, 15, _, _, 12, _],
    [14, _, _, 10, _, _, 14, _, 19, _, _, 17, _, 14, _, _],
    [19, _, _, _, 14, _, _, 10, _, _, 7, _, 10, _, 14, _],
  ],
  fill: true, duck: 0.3, padCut: 1500,
  lv: { kick: 0.95, snare: 0.5, hat: 0.2, bass: 0.26, arp: 0.085, pad: 0.07, lead: 0.11 },
};

const FINAL = Object.assign({}, RACE, {
  bpm: 151.2, transpose: 1,
  hat: 'x-x-x-x-x-x-x-o-',
});

const MENU = {
  bpm: 100, transpose: 0,
  root: 50, padBase: 62, arpBase: 62, leadBase: 62,
  chords: [[0, 3], [-2, 4], [-4, 4], [-7, 3]],          // Dm C Bb Gm
  kick:  'x.........x.....',
  snare: '........x.......',
  hat:   '..-...-...-...-.',
  bass:  [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0],
  bassType: 'sub', bassLen: 5.5, bassCut: 600,
  arpEvery: 2, arp: [0, 2, 4, 3, 2, 4, 5, 3], arpType: 'triangle',
  leadType: 'bell',
  lead: [
    [_, _, _, _, 12, _, _, _, _, _, 15, _, _, _, 14, _],
    [12, _, _, _, _, _, _, _, 10, _, _, _, 7, _, _, _],
    [_, _, _, _, 8, _, _, _, _, _, 12, _, _, _, 10, _],
    [12, _, _, _, _, _, _, _, 8, _, _, _, 5, _, _, _],
  ],
  fill: false, duck: 0.75, padCut: 1100,
  lv: { kick: 0.5, snare: 0.14, hat: 0.1, bass: 0.3, arp: 0.1, pad: 0.11, lead: 0.13 },
};

const RESULTS = {
  bpm: 112, transpose: 0,
  root: 48, padBase: 60, arpBase: 72, leadBase: 60,
  chords: [[0, 4], [5, 4], [-3, 3], [-5, 4]],           // C F Am G
  kick:  'x...x...x...x...',
  snare: '....x.......x...',
  hat:   '..x...x...x...o.',
  bass:  [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 2, 0],
  bassType: 'saw', bassLen: 1.6, bassCut: 700,
  arpEvery: 2, arp: [0, 1, 2, 3, 2, 3, 4, 5], arpType: 'triangle',
  leadType: 'saw',
  lead: [
    [12, _, _, _, 16, _, _, _, 19, _, _, _, _, _, 16, _],
    [21, _, _, _, _, _, 17, _, _, _, _, _, 12, _, _, _],
    [16, _, _, _, _, _, 21, _, _, _, _, _, 24, _, _, _],
    [23, _, _, _, _, _, 19, _, _, _, 14, _, _, _, 19, _],
  ],
  fill: false, duck: 0.5, padCut: 1800,
  lv: { kick: 0.7, snare: 0.3, hat: 0.13, bass: 0.22, arp: 0.1, pad: 0.09, lead: 0.1 },
};

const SONGS = { menu: MENU, race: RACE, final: FINAL, results: RESULTS };

/* --- melodic timbres (lead, and arp when arpType names one) ---
   osc: [waveform, freq multiple, detune cents, partial amp]; decay 0 = sustained */
const TIMBRES = {
  saw:       { osc: [['sawtooth', 1, -6, 1], ['square', 1, 7, 1]], atk: 0.012, decay: 0, gm: 1 },
  bell:      { osc: [['sine', 1, 0, 1], ['triangle', 2, 3, 1]], atk: 0.004, decay: 0.5, gm: 1 },
  reed:      { osc: [['sawtooth', 1, -4, 1], ['triangle', 2, 4, 0.4]], atk: 0.025, decay: 0, gm: 0.85, slide: 0.95 },
  glass:     { osc: [['sine', 1, 0, 1], ['sine', 3, 3, 0.3]], atk: 0.003, decay: 0.8, gm: 1.15 },
  marimba:   { osc: [['sine', 1, 0, 1], ['sine', 4, 0, 0.3]], atk: 0.002, decay: 0.35, gm: 1.25 },
  flute:     { osc: [['sine', 1, 0, 1], ['triangle', 2, 0, 0.18]], atk: 0.06, decay: 0, gm: 1.15, slide: 0.985 },
  pluck:     { osc: [['triangle', 1, 0, 1], ['sawtooth', 1, 7, 0.35]], atk: 0.003, decay: 0.3, gm: 1 },
  pluckbell: { osc: [['sine', 1, 0, 1], ['square', 4, 0, 0.1]], atk: 0.002, decay: 0.32, gm: 1.15 },
  drone:     { osc: [['sine', 0.5, 0, 1], ['square', 1, 0, 0.5]], atk: 0.05, decay: 0, gm: 0.9 },
};

/* --- modes --- */
const AEOLIAN = [0, 2, 3, 5, 7, 8, 10];
const DORIAN = [0, 2, 3, 5, 7, 9, 10];
const PHRYGIAN = [0, 1, 3, 5, 7, 8, 10];
const PHRYG_DOM = [0, 1, 4, 5, 7, 8, 10];
const LYDIAN = [0, 2, 4, 6, 7, 9, 11];
const MIXO = [0, 2, 4, 5, 7, 9, 10];
const IONIAN = [0, 2, 4, 5, 7, 9, 11];
const HARM = [0, 2, 3, 5, 7, 8, 11];

/* --- world themes ---
   prog: chord roots as scale degrees (one per bar). lead rows: one char per
   16th, hex scale degree from leadBase ('.' = rest). bass: '1' root,
   '2' octave, '3' fifth. perc: h/l hand drum, s shaker, b wood block,
   c chime, u bubble. All patterns are original. */
const THEMES = {
  city: null, // the original VOLTLINE race set
  desert: {
    bpm: 126, root: 40, padBase: 52, arpBase: 64, leadBase: 64, scale: PHRYG_DOM, prog: [0, 1, 0, 6],
    lead: ['7...8.7.5...4...', '4..5..4.2...1.0.', '7..8..9.a...9.8.', '7.....5.4.2.1...'],
    leadType: 'reed', resLead: 'pluck', leadFrom: 4, leadCut: 2600,
    arpType: 'pluck', arp: [0, 1, 2, 1, 3, 2, 1, 2], arpEvery: 2, arpCut: 2400,
    padWave: 'triangle', padAtk: 0.5, padCut: 1000,
    bass: '1..1..2.1.1...2.', bassType: 'saw', bassLen: 1.6, bassCut: 520,
    kick: 'x.....x...x.....', snare: '....x.......x...', hat: '..-...-...-...-.', perc: 'l.h...h.l...h.hs',
    kickType: 'soft', snareType: 'clap', swing: 0.12, fill: false, duck: 0.5, dly: 3, fb: 0.3, wet: 0.25,
    lv: { kick: 0.8, snare: 0.32, hat: 0.12, bass: 0.26, arp: 0.09, pad: 0.08, lead: 0.12, perc: 0.4 },
  },
  ice: {
    bpm: 124, root: 50, padBase: 62, arpBase: 74, leadBase: 62, scale: LYDIAN, prog: [0, 1, 5, 1],
    lead: ['9...b...a...7...', '8...9...6...4...', '9...b...c...b.a.', '9.......8...6...'],
    leadType: 'glass', resLead: 'glass', leadFrom: 4, leadCut: 6500,
    arpType: 'triangle', arp: [0, 2, 3, 2, 4, 3, 2, 1, 0, 2, 3, 4, 5, 4, 3, 2], arpEvery: 1, arpCut: 3600,
    padWave: 'triangle', padAtk: 0.7, padCut: 2200,
    bass: '1.......1...1...', bassType: 'sub', bassLen: 3.5, bassCut: 600,
    kick: 'x.......x..x....', snare: '....x.......x...', hat: 'x-x-x-x-x-x-x-x-', perc: '...c.......c..c.',
    kickType: 'std', snareType: 'rim', swing: 0, fill: true, duck: 0.45, dly: 3, fb: 0.4, wet: 0.36,
    lv: { kick: 0.85, snare: 0.3, hat: 0.08, bass: 0.3, arp: 0.07, pad: 0.08, lead: 0.14, perc: 0.07 },
  },
  void: {
    bpm: 116, root: 38, padBase: 50, arpBase: 62, leadBase: 62, scale: PHRYGIAN, prog: [0, 1, 0, 5],
    lead: ['4.......5...4...', '1.......0.......', '4.......7...6...', '5.......4...1...'],
    leadType: 'drone', resLead: 'bell', leadFrom: 4, leadCut: 1500,
    arpType: 'square', arp: [0, 1, 2, 1, 0, 2, 1, 0], arpEvery: 2, arpCut: 1200,
    padWave: 'sawtooth', padAtk: 1.0, padCut: 700,
    bass: '1.........1.....', bassType: 'saw', bassLen: 4, bassCut: 380,
    kick: 'x.......x.......', snare: '........x.......', hat: '..-...-...-...-.', perc: 'l.............l.',
    kickType: 'heavy', snareType: 'clap', swing: 0, fill: false, duck: 0.4, dly: 3, fb: 0.48, wet: 0.38,
    lv: { kick: 0.95, snare: 0.3, hat: 0.09, bass: 0.28, arp: 0.06, pad: 0.1, lead: 0.1, perc: 0.35 },
  },
  coast: {
    bpm: 106, root: 43, padBase: 55, arpBase: 67, leadBase: 67, scale: MIXO, prog: [0, 6, 3, 0],
    lead: ['4..5.4..2...4...', '6..5.4..3...2...', '4..5.7..9...8.7.', '6...5...4..2.1..'],
    leadType: 'pluck', resLead: 'pluck', leadFrom: 4, leadCut: 3000,
    arpType: 'triangle', arp: [0, 2, 1, 3, 2, 4, 3, 2], arpEvery: 2, arpCut: 2200,
    padWave: 'sawtooth', padAtk: 0.45, padCut: 1200,
    bass: '1..3.1.21..3.12.', bassType: 'saw', bassLen: 1.4, bassCut: 640,
    kick: 'x......x..x.....', snare: '....x.......x...', hat: '..x...x...x...o.', perc: '.s.s.s.s.s.s.s.s',
    kickType: 'soft', snareType: 'clap', swing: 0.18, fill: false, duck: 0.55, dly: 3, fb: 0.32, wet: 0.26,
    lv: { kick: 0.8, snare: 0.3, hat: 0.12, bass: 0.24, arp: 0.08, pad: 0.08, lead: 0.14, perc: 0.12 },
  },
  grove: {
    bpm: 114, root: 40, padBase: 52, arpBase: 64, leadBase: 64, scale: DORIAN, prog: [0, 3, 0, 6],
    lead: ['4.......5.4.2...', '3.......2...1...', '4.......7.8.9...', '8.......7...4...'],
    leadType: 'flute', resLead: 'marimba', leadFrom: 4, leadCut: 2400,
    arpType: 'marimba', arp: [0, 2, 1, 3, 2, 4, 3, 1, 0, 2, 4, 5, 4, 2, 3, 1], arpEvery: 1, arpCut: 3200,
    padWave: 'triangle', padAtk: 0.8, padCut: 900,
    bass: '1.....1...1.....', bassType: 'sub', bassLen: 3, bassCut: 500,
    kick: 'x.....x.........', snare: '....x.......x...', hat: '..............-.', perc: 'b..b..h.b..l..h.',
    kickType: 'soft', snareType: 'rim', swing: 0.1, fill: false, duck: 0.7, dly: 3, fb: 0.3, wet: 0.24,
    lv: { kick: 0.6, snare: 0.22, hat: 0.06, bass: 0.3, arp: 0.09, pad: 0.07, lead: 0.12, perc: 0.22 },
  },
  storm: {
    bpm: 150, root: 36, padBase: 48, arpBase: 60, leadBase: 60, scale: HARM, prog: [0, 5, 3, 4],
    lead: ['7..9..b.a..9.8..', '7..6..7.4.......', '9..a..c.b..9.a..', 'b...a...9...8.6.'],
    leadType: 'saw', resLead: 'saw', leadFrom: 4, leadCut: 3400,
    arpType: 'square', arp: [0, 1, 2, 3, 2, 1, 2, 4, 0, 1, 2, 3, 5, 4, 3, 2], arpEvery: 1, arpCut: 2200,
    padWave: 'sawtooth', padAtk: 0.2, padCut: 1100,
    bass: '2111211121112121', bassType: 'saw', bassLen: 0.8, bassCut: 950,
    kick: 'x...x...x...x.x.', snare: '....x.......x...', hat: 'x-x-x-x-x-x-x-o-', perc: '...............l',
    kickType: 'heavy', snareType: 'snare', swing: 0, fill: true, duck: 0.25, dly: 3, fb: 0.28, wet: 0.22,
    lv: { kick: 1.0, snare: 0.55, hat: 0.18, bass: 0.24, arp: 0.07, pad: 0.07, lead: 0.11, perc: 0.35 },
  },
  candy: {
    bpm: 132, root: 41, padBase: 53, arpBase: 65, leadBase: 65, scale: IONIAN, prog: [0, 5, 3, 4],
    lead: ['4.7.9.7.8...7...', '5.7.9.a.9...7...', '3.5.7.5.6...5...', '4.6.8.6.7...8.9.'],
    leadType: 'pluckbell', resLead: 'pluckbell', leadFrom: 2, leadCut: 5200,
    arpType: 'triangle', arp: [0, 2, 1, 3, 2, 4, 3, 5], arpEvery: 2, arpCut: 3000,
    padWave: 'square', padAtk: 0.15, padCut: 1000,
    bass: '1.2.1.2.1.2.1.22', bassType: 'saw', bassLen: 0.75, bassCut: 800,
    kick: 'x.....x.x.......', snare: '....x.......x...', hat: '..x...x...x...x.', perc: '.b.....b...b..c.',
    kickType: 'std', snareType: 'clap', swing: 0.22, fill: true, duck: 0.5, dly: 2, fb: 0.25, wet: 0.22,
    lv: { kick: 0.85, snare: 0.4, hat: 0.12, bass: 0.22, arp: 0.08, pad: 0.05, lead: 0.15, perc: 0.16 },
  },
  reef: {
    bpm: 90, root: 39, padBase: 51, arpBase: 63, leadBase: 63, scale: IONIAN, prog: [0, 3, 5, 4],
    lead: ['9.......8.......', '7...........4...', '9.......b.......', 'a.......9...6...'],
    leadType: 'bell', resLead: 'glass', leadFrom: 4, leadCut: 2800,
    arpType: 'sine', arp: [0, 2, 4, 3], arpEvery: 4, arpCut: 2000,
    padWave: 'sawtooth', padAtk: 1.2, padCut: 560,
    bass: '1.........1.....', bassType: 'sub', bassLen: 6, bassCut: 420,
    kick: 'x.........x.....', snare: '........x.......', hat: '......-.......-.', perc: '...u.......u..u.',
    kickType: 'soft', snareType: 'rim', swing: 0, fill: false, duck: 0.8, dly: 4, fb: 0.5, wet: 0.42,
    lv: { kick: 0.5, snare: 0.14, hat: 0.08, bass: 0.3, arp: 0.08, pad: 0.12, lead: 0.12, perc: 0.08 },
  },
};

function scaleDeg(sc, d) {
  const o = Math.floor(d / 7);
  return sc[d - o * 7] + 12 * o;
}

function buildRace(th) {
  const sc = th.scale || AEOLIAN;
  const chords = th.prog.map(function (d) {
    let r = scaleDeg(sc, d);
    const third = scaleDeg(sc, d + 2) - r;
    if (r > 6) r -= 12;
    return [r, third];
  });
  const lead = th.lead.map(function (row) {
    const out = [];
    for (let i = 0; i < 16; i++) {
      const ch = row.charAt(i);
      const n = parseInt(ch, 16);
      out.push(isNaN(n) ? null : scaleDeg(sc, n));
    }
    return out;
  });
  const bass = [];
  for (let i = 0; i < 16; i++) {
    const n = parseInt(th.bass.charAt(i), 10);
    bass.push(isNaN(n) ? 0 : n);
  }
  const s = Object.assign({}, th);
  s.transpose = 0;
  s.chords = chords;
  s.lead = lead;
  s.bass = bass;
  s.lv = Object.assign({}, th.lv);
  return s;
}

function denserHat(h) {
  let o = '';
  for (let i = 0; i < h.length; i++) {
    const c = h.charAt(i);
    o += (c === '.' && (i & 1)) ? '-' : c;
  }
  return o;
}

const songCache = {};

// Resolve the song object for a music name under the current theme.
function songFor(name) {
  if (!has(SONGS, name)) return null;
  if (name === 'menu' || !THEMES[curTheme]) return SONGS[name];
  const key = curTheme + ':' + name;
  if (has(songCache, key)) return songCache[key];
  const th = THEMES[curTheme];
  let s;
  if (name === 'race') {
    s = buildRace(th);
  } else if (name === 'final') {
    const r = songFor('race');
    s = Object.assign({}, r, {
      bpm: r.bpm * 1.08, transpose: 1, hat: denserHat(r.hat), fill: true,
    });
  } else { // results: lightly flavoured
    s = Object.assign({}, RESULTS, {
      leadType: th.resLead || RESULTS.leadType,
      arpType: th.arpType === 'marimba' ? 'marimba' : RESULTS.arpType,
      padWave: th.padWave, padAtk: th.padAtk,
      swing: (th.swing || 0) * 0.6,
      perc: th.perc, kickType: th.kickType === 'heavy' ? 'std' : th.kickType,
      snareType: th.snareType, dly: th.dly, fb: th.fb, wet: th.wet,
      lv: Object.assign({}, RESULTS.lv, { perc: (th.lv.perc || 0) * 0.8 }),
    });
  }
  songCache[key] = s;
  return s;
}

function mkFilter(type, freq, q) {
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  return f;
}

function makeTrack(song) {
  const now = ctx.currentTime;
  const stepDur = 60 / song.bpm / 4;
  const out = ctx.createGain();
  out.gain.setValueAtTime(0.0001, now);
  out.gain.linearRampToValueAtTime(1, now + FADE);
  out.connect(musicBus);

  const duck = ctx.createGain();
  duck.connect(out);

  const bassF = mkFilter('lowpass', song.bassCut, 3);
  const padF = mkFilter('lowpass', song.padCut, 0.7);
  const arpF = mkFilter('lowpass', num(song.arpCut, 2800), 1.5);
  const leadF = mkFilter('lowpass', num(song.leadCut, 4200), 0.8);
  const hatF = mkFilter('highpass', 7500, 0.7);
  const snF = mkFilter('highpass', 1300, 0.7);
  bassF.connect(duck);
  padF.connect(duck);
  arpF.connect(duck);
  leadF.connect(out);
  hatF.connect(out);
  snF.connect(out);

  // light feedback delay for arp + lead
  const send = ctx.createGain();
  const delay = ctx.createDelay(1.0);
  const fb = ctx.createGain();
  const wet = ctx.createGain();
  send.gain.value = 1;
  delay.delayTime.value = Math.min(0.95, stepDur * num(song.dly, 3));
  fb.gain.value = clamp(num(song.fb, 0.3), 0, 0.7);
  wet.gain.value = num(song.wet, 0.28);
  arpF.connect(send);
  leadF.connect(send);
  send.connect(delay);
  delay.connect(fb);
  fb.connect(delay);
  delay.connect(wet);
  wet.connect(out);

  return {
    song: song, out: out, duck: duck, bassF: bassF, padF: padF, arpF: arpF,
    leadF: leadF, hatF: hatF, snF: snF, delay: delay, fb: fb, wet: wet,
    nodes: [out, duck, bassF, padF, arpF, leadF, hatF, snF, send, delay, fb, wet],
    step: 0, next: now + 0.08, stepDur: stepDur, pending: null,
  };
}

// Swap a playing track onto a new song (called on a bar boundary).
function applySong(tr, S) {
  tr.pending = null;
  tr.song = S;
  tr.stepDur = 60 / S.bpm / 4;
  const t = ctx.currentTime;
  tr.bassF.frequency.setTargetAtTime(S.bassCut, t, 0.1);
  tr.padF.frequency.setTargetAtTime(S.padCut, t, 0.1);
  tr.arpF.frequency.setTargetAtTime(num(S.arpCut, 2800), t, 0.1);
  tr.leadF.frequency.setTargetAtTime(num(S.leadCut, 4200), t, 0.1);
  tr.delay.delayTime.setTargetAtTime(Math.min(0.95, tr.stepDur * num(S.dly, 3)), t, 0.25);
  tr.fb.gain.setTargetAtTime(clamp(num(S.fb, 0.3), 0, 0.7), t, 0.2);
  tr.wet.gain.setTargetAtTime(num(S.wet, 0.28), t, 0.2);
}

function killTrack(tr) {
  if (!tr) return;
  try {
    const now = ctx.currentTime;
    const g = tr.out.gain;
    const cur = Math.max(0.0001, g.value);
    g.cancelScheduledValues(now);
    g.setValueAtTime(cur, now);
    g.linearRampToValueAtTime(0, now + FADE);
  } catch (e) { /* ignore */ }
  setTimeout(function () {
    for (let i = 0; i < tr.nodes.length; i++) {
      try { tr.nodes[i].disconnect(); } catch (e) { /* ignore */ }
    }
  }, (FADE + 1.2) * 1000);
}

/* --- music instruments --- */

// [start Hz, end Hz, sweep s, decay s]
const KICKS = { std: [165, 46, 0.11, 0.26], heavy: [200, 36, 0.15, 0.42], soft: [135, 52, 0.08, 0.2] };

function mKick(tr, t, v) {
  if (live.m >= MAX_MUSIC_VOICES) return;
  const k = KICKS[tr.song.kickType] || KICKS.std;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = 'sine';
  o.frequency.setValueAtTime(k[0], t);
  o.frequency.exponentialRampToValueAtTime(k[1], t + k[2]);
  g.gain.setValueAtTime(v, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + k[3]);
  o.connect(g); g.connect(tr.out);
  o.start(t); o.stop(t + k[3] + 0.02);
  track1(o, 'm', g);
  // sidechain pump
  const dk = tr.duck.gain;
  dk.setValueAtTime(tr.song.duck, t);
  dk.linearRampToValueAtTime(1, t + Math.min(0.24, tr.stepDur * 1.8));
}

function mClap(tr, t, v) {
  if (live.m >= MAX_MUSIC_VOICES) return;
  const s = ctx.createBufferSource();
  const g = ctx.createGain();
  s.buffer = noiseBuf; s.loop = true;
  const G = g.gain;
  G.setValueAtTime(0.0001, t);
  G.linearRampToValueAtTime(v, t + 0.002);
  G.exponentialRampToValueAtTime(v * 0.15, t + 0.012);
  G.setValueAtTime(v * 0.85, t + 0.014);
  G.exponentialRampToValueAtTime(v * 0.15, t + 0.026);
  G.setValueAtTime(v * 0.75, t + 0.028);
  G.exponentialRampToValueAtTime(0.0001, t + 0.2);
  s.connect(g); g.connect(tr.snF);
  s.start(t, Math.random() * 1.5); s.stop(t + 0.22);
  track1(s, 'm', g);
}

function mRim(tr, t, v) {
  if (live.m >= MAX_MUSIC_VOICES) return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = 'triangle';
  o.frequency.setValueAtTime(900, t);
  o.frequency.exponentialRampToValueAtTime(760, t + 0.04);
  g.gain.setValueAtTime(v * 0.8, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
  o.connect(g); g.connect(tr.out);
  o.start(t); o.stop(t + 0.08);
  track1(o, 'm', g);
}

function mSnare(tr, t, v) {
  const ty = tr.song.snareType;
  if (ty === 'clap') { mClap(tr, t, v); return; }
  if (ty === 'rim') { mRim(tr, t, v); return; }
  if (live.m >= MAX_MUSIC_VOICES - 1) return;
  const s = ctx.createBufferSource();
  const g = ctx.createGain();
  s.buffer = noiseBuf; s.loop = true;
  g.gain.setValueAtTime(v, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
  s.connect(g); g.connect(tr.snF);
  s.start(t, Math.random() * 1.5); s.stop(t + 0.18);
  track1(s, 'm', g);

  const o = ctx.createOscillator();
  const g2 = ctx.createGain();
  o.type = 'triangle';
  o.frequency.setValueAtTime(215, t);
  o.frequency.exponentialRampToValueAtTime(150, t + 0.09);
  g2.gain.setValueAtTime(v * 0.7, t);
  g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
  o.connect(g2); g2.connect(tr.out);
  o.start(t); o.stop(t + 0.12);
  track1(o, 'm', g2);
}

function mHat(tr, t, v, open) {
  if (live.m >= MAX_MUSIC_VOICES) return;
  const d = open ? 0.2 : 0.04;
  const s = ctx.createBufferSource();
  const g = ctx.createGain();
  s.buffer = noiseBuf; s.loop = true;
  g.gain.setValueAtTime(v, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  s.connect(g); g.connect(tr.hatF);
  s.start(t, Math.random() * 1.5); s.stop(t + d + 0.02);
  track1(s, 'm', g);
}

function mBass(tr, t, midi, dur, v) {
  const sub = tr.song.bassType === 'sub';
  if (live.m >= MAX_MUSIC_VOICES - 2) return;
  const f = mtof(midi);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(v, t + (sub ? 0.04 : 0.006));
  g.gain.setValueAtTime(v, t + dur * 0.65);
  g.gain.linearRampToValueAtTime(0.0001, t + dur);
  g.connect(tr.bassF);
  const types = sub ? ['triangle', 'sine'] : ['sawtooth', 'sawtooth', 'sine'];
  const det = sub ? [0, 0] : [-9, 9, 0];
  for (let i = 0; i < types.length; i++) {
    const o = ctx.createOscillator();
    o.type = types[i];
    o.frequency.value = f;
    o.detune.value = det[i];
    o.connect(g);
    o.start(t); o.stop(t + dur + 0.02);
    track1(o, 'm', i === 0 ? g : null);
  }
}

// Multi-partial melodic note through a timbre definition.
function mNote(tr, t, midi, dur, v, tb, dest, rel) {
  const oscs = tb.osc;
  if (live.m >= MAX_MUSIC_VOICES - oscs.length + 1) return;
  const f = mtof(midi);
  const vv = v * (tb.gm || 1);
  const atk = Math.min(tb.atk, dur * 0.5);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vv, t + atk);
  let stopAt;
  if (tb.decay > 0) {
    const end = t + dur + rel;
    g.gain.exponentialRampToValueAtTime(0.0001, end);
    stopAt = end + 0.02;
  } else {
    g.gain.setValueAtTime(vv, t + Math.max(atk, dur * 0.7));
    g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.04);
    stopAt = t + dur + 0.06;
  }
  g.connect(dest);
  for (let i = 0; i < oscs.length; i++) {
    const p = oscs[i];
    const o = ctx.createOscillator();
    const fr = f * p[1];
    o.type = p[0];
    if (tb.slide) {
      o.frequency.setValueAtTime(fr * tb.slide, t);
      o.frequency.exponentialRampToValueAtTime(fr, t + 0.08);
    } else {
      o.frequency.value = fr;
    }
    o.detune.value = p[2];
    let pg = null;
    if (p[3] !== 1) {
      pg = ctx.createGain();
      pg.gain.value = p[3];
      o.connect(pg); pg.connect(g);
    } else {
      o.connect(g);
    }
    o.start(t); o.stop(stopAt);
    if (i === 0) track1(o, 'm', g, pg);
    else track1(o, 'm', pg);
  }
}

// Hand percussion / colour hits. chordMidi is used by the chime.
function mPerc(tr, t, ch, v, chordMidi) {
  if (live.m >= MAX_MUSIC_VOICES) return;
  if (ch === 's') {
    const s = ctx.createBufferSource();
    const g = ctx.createGain();
    s.buffer = noiseBuf; s.loop = true;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(v, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
    s.connect(g); g.connect(tr.snF);
    s.start(t, Math.random() * 1.5); s.stop(t + 0.09);
    track1(s, 'm', g);
    return;
  }
  // [wave, f0, f1, sweep, decay, dest]
  let p;
  if (ch === 'h') p = ['sine', 340, 250, 0.05, 0.13, tr.out];
  else if (ch === 'l') p = ['sine', 180, 118, 0.08, 0.24, tr.out];
  else if (ch === 'b') p = ['triangle', 1250, 1180, 0.03, 0.05, tr.out];
  else if (ch === 'c') { const fc = mtof(chordMidi); p = ['sine', fc, fc, 0, 0.45, tr.leadF]; }
  else if (ch === 'u') p = ['sine', 480, 1500, 0.08, 0.1, tr.leadF];
  else return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = p[0];
  o.frequency.setValueAtTime(p[1], t);
  if (p[3] > 0 && p[2] !== p[1]) o.frequency.exponentialRampToValueAtTime(p[2], t + p[3]);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(v, t + 0.002);
  g.gain.exponentialRampToValueAtTime(0.0001, t + p[4]);
  o.connect(g); g.connect(p[5]);
  o.start(t); o.stop(t + p[4] + 0.02);
  track1(o, 'm', g);
}

function mArp(tr, t, midi, dur, v) {
  const tb = has(TIMBRES, tr.song.arpType) ? TIMBRES[tr.song.arpType] : null;
  if (tb) { mNote(tr, t, midi, dur, v, tb, tr.arpF, tb.decay * 0.5); return; }
  if (live.m >= MAX_MUSIC_VOICES) return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = tr.song.arpType;
  o.frequency.value = mtof(midi);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(v, t + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(tr.arpF);
  o.start(t); o.stop(t + dur + 0.02);
  track1(o, 'm', g);
}

function mPad(tr, t, midis, dur, v) {
  if (live.m >= MAX_MUSIC_VOICES - 3) return;
  const g = ctx.createGain();
  const end = t + dur + 0.35;
  const atk = Math.min(num(tr.song.padAtk, 0.25), dur * 0.6);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(v, t + atk);
  g.gain.setValueAtTime(v, t + dur);
  g.gain.linearRampToValueAtTime(0.0001, end);
  g.connect(tr.padF);
  const wave = tr.song.padWave || 'sawtooth';
  for (let i = 0; i < midis.length; i++) {
    const o = ctx.createOscillator();
    o.type = wave;
    o.frequency.value = mtof(midis[i]);
    o.detune.value = (i % 2 ? 8 : -8);
    o.connect(g);
    o.start(t); o.stop(end + 0.02);
    track1(o, 'm', i === 0 ? g : null);
  }
}

function mLead(tr, t, midi, dur, v) {
  const tb = has(TIMBRES, tr.song.leadType) ? TIMBRES[tr.song.leadType] : TIMBRES.saw;
  mNote(tr, t, midi, dur, v, tb, tr.leadF, tb.decay);
}

function scheduleStep(tr, step, t) {
  const S = tr.song;
  const lv = S.lv;
  const sd = tr.stepDur;
  const s16 = step % 16;
  const bar = Math.floor(step / 16);
  const chord = S.chords[bar % S.chords.length];
  const off = chord[0] + S.transpose;
  const third = chord[1];
  const inFill = S.fill && (bar % 8 === 7) && s16 >= 12;

  // swing: push odd 16ths late
  if (S.swing && (s16 & 1)) t += S.swing * sd;

  // drums
  if (S.kick.charAt(s16) !== '.' && !inFill && lv.kick > 0) mKick(tr, t, lv.kick);
  if (lv.snare > 0) {
    if (inFill) {
      mSnare(tr, t, lv.snare * (0.45 + 0.18 * (s16 - 12)));
    } else if (S.snare.charAt(s16) !== '.') {
      mSnare(tr, t, lv.snare);
    }
  }
  const h = S.hat.charAt(s16);
  if (lv.hat > 0) {
    if (h === 'x') mHat(tr, t, lv.hat, false);
    else if (h === '-') mHat(tr, t, lv.hat * 0.5, false);
    else if (h === 'o') mHat(tr, t, lv.hat * 0.9, true);
  }
  if (S.perc && lv.perc > 0) {
    const pc = S.perc.charAt(s16);
    if (pc && pc !== '.') {
      const ct = [0, third, 7];
      mPerc(tr, t, pc, lv.perc, S.arpBase + off + 12 + ct[(bar + s16) % 3]);
    }
  }

  // bass
  const b = S.bass[s16];
  if (b) mBass(tr, t, S.root + off + (b === 2 ? 12 : b === 3 ? 7 : 0), sd * S.bassLen, lv.bass);

  // pad: one chord per bar
  if (s16 === 0) {
    const pb = S.padBase + off;
    mPad(tr, t, [pb, pb + third, pb + 7], sd * 16, lv.pad);
  }

  // arpeggio
  if (s16 % S.arpEvery === 0) {
    const tones = [0, third, 7, 12, 12 + third, 19];
    const idx = S.arp[(s16 / S.arpEvery) % S.arp.length];
    const accent = (s16 % 4 === 0) ? 1 : 0.75;
    mArp(tr, t, S.arpBase + off + tones[idx], sd * S.arpEvery * 0.95, lv.arp * accent);
  }

  // lead motif: second half of every 8-bar phrase
  if (S.lead && (bar % 8) >= (S.leadFrom == null ? 4 : S.leadFrom)) {
    const row = S.lead[bar % S.lead.length];
    const n = row[s16];
    if (n !== null && n !== undefined) {
      let len = 1;
      while (len < 4 && s16 + len < 16 && (row[s16 + len] === null || row[s16 + len] === undefined)) len++;
      mLead(tr, t, S.leadBase + S.transpose + n, sd * len * 0.92, lv.lead);
    }
  }
}

function musicTick() {
  try {
    if (!ctx || !track || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    if (track.next < now - 0.05) {
      // fell behind (throttled timer): skip ahead, keep step grid moving
      const missed = Math.ceil((now + 0.03 - track.next) / track.stepDur);
      track.step += missed;
      track.next += missed * track.stepDur;
    }
    let guard = 0;
    while (track.next < now + LOOKAHEAD && guard < 8) {
      if (track.pending && (track.step % 16) === 0) applySong(track, track.pending);
      scheduleStep(track, track.step, Math.max(track.next, now + 0.002));
      track.next += track.stepDur;
      track.step++;
      guard++;
    }
  } catch (e) { /* ignore */ }
}

function startMusic(name) {
  if (!ctx) return;
  if (track) { killTrack(track); track = null; }
  if (name && has(SONGS, name)) {
    track = makeTrack(songFor(name));
    if (timer === null) timer = setInterval(musicTick, TICK_MS);
  } else if (timer !== null) {
    clearInterval(timer);
    timer = null;
  }
}

/* ----------------------------------------------------------------- ENGINE */

function buildEngine() {
  const t = ctx.currentTime;
  const e = {};

  // turbine core: two detuned saws + sub (+ boost layer) -> lowpass -> gain
  e.lp = mkFilter('lowpass', 300, 2);
  e.gain = ctx.createGain();
  e.gain.gain.value = 0;
  e.lp.connect(e.gain);
  e.gain.connect(engineBus);

  e.saw1 = ctx.createOscillator();
  e.saw2 = ctx.createOscillator();
  e.sub = ctx.createOscillator();
  e.bst = ctx.createOscillator();
  e.saw1.type = 'sawtooth';
  e.saw2.type = 'sawtooth';
  e.sub.type = 'triangle';
  e.bst.type = 'sawtooth';
  e.saw1.frequency.value = 52;
  e.saw2.frequency.value = 52;
  e.saw2.detune.value = 14;
  e.sub.frequency.value = 26;
  e.bst.frequency.value = 104;
  e.bst.detune.value = -9;

  const g1 = ctx.createGain(); g1.gain.value = 0.45;
  const g2 = ctx.createGain(); g2.gain.value = 0.45;
  const g3 = ctx.createGain(); g3.gain.value = 0.7;
  e.bstGain = ctx.createGain(); e.bstGain.gain.value = 0;
  e.saw1.connect(g1); g1.connect(e.lp);
  e.saw2.connect(g2); g2.connect(e.lp);
  e.sub.connect(g3); g3.connect(e.lp);
  e.bst.connect(e.bstGain); e.bstGain.connect(e.lp);

  // one looping noise source feeds whoosh, drift screech and offroad rumble
  e.noise = ctx.createBufferSource();
  e.noise.buffer = noiseBuf;
  e.noise.loop = true;

  e.whF = mkFilter('bandpass', 600, 0.8);
  e.whGain = ctx.createGain(); e.whGain.gain.value = 0;
  e.noise.connect(e.whF); e.whF.connect(e.whGain); e.whGain.connect(engineBus);

  e.drF = mkFilter('bandpass', 2000, 6);
  const drAM = ctx.createGain(); drAM.gain.value = 0.55;
  e.drGain = ctx.createGain(); e.drGain.gain.value = 0;
  e.drLfo = ctx.createOscillator();
  e.drLfo.type = 'sawtooth';
  e.drLfo.frequency.value = 47;
  const drDepth = ctx.createGain(); drDepth.gain.value = 0.45;
  e.drLfo.connect(drDepth); drDepth.connect(drAM.gain);
  e.noise.connect(e.drF); e.drF.connect(drAM); drAM.connect(e.drGain); e.drGain.connect(engineBus);

  e.ruF = mkFilter('lowpass', 320, 1.2);
  const ruAM = ctx.createGain(); ruAM.gain.value = 0.55;
  e.ruGain = ctx.createGain(); e.ruGain.gain.value = 0;
  e.ruLfo = ctx.createOscillator();
  e.ruLfo.type = 'square';
  e.ruLfo.frequency.value = 17;
  const ruDepth = ctx.createGain(); ruDepth.gain.value = 0.45;
  e.ruLfo.connect(ruDepth); ruDepth.connect(ruAM.gain);
  e.noise.connect(e.ruF); e.ruF.connect(ruAM); ruAM.connect(e.ruGain); e.ruGain.connect(engineBus);

  e.saw1.start(t); e.saw2.start(t); e.sub.start(t); e.bst.start(t);
  e.drLfo.start(t); e.ruLfo.start(t); e.noise.start(t);
  return e;
}

function updateEngine(s) {
  if (!ctx) return;
  const active = !!(s && s.active);
  if (!eng) {
    if (!active) return;
    eng = buildEngine();
  }
  const t = ctx.currentTime;
  const e = eng;

  if (!active) {
    if (engSilent) return;
    engSilent = true;
    engLastT = -1;
    e.gain.gain.setTargetAtTime(0, t, 0.12);
    e.whGain.gain.setTargetAtTime(0, t, 0.12);
    e.bstGain.gain.setTargetAtTime(0, t, 0.1);
    e.drGain.gain.setTargetAtTime(0, t, 0.08);
    e.ruGain.gain.setTargetAtTime(0, t, 0.08);
    return;
  }

  // throttle automation to ~30Hz (frames arrive at 60-120Hz)
  if (!engSilent && engLastT >= 0 && t - engLastT < 0.03 && t >= engLastT) return;
  engLastT = t;
  engSilent = false;

  const sp = clamp(num(s.speed01, 0), 0, 1.4);
  const boost = !!s.boost;
  const drift = !!s.drifting;
  const off = !!s.offroad;

  const f = (52 + 95 * sp) * (boost ? 1.12 : 1);
  const cut = Math.min(6000, (280 + 2100 * sp * sp) * (boost ? 1.6 : 1));
  const tc = 0.08;

  e.saw1.frequency.setTargetAtTime(f, t, tc);
  e.saw2.frequency.setTargetAtTime(f, t, tc);
  e.sub.frequency.setTargetAtTime(f * 0.5, t, tc);
  e.bst.frequency.setTargetAtTime(f * 2, t, tc);
  e.lp.frequency.setTargetAtTime(cut, t, tc);
  e.gain.gain.setTargetAtTime(0.1 + 0.1 * Math.min(sp, 1), t, 0.1);
  e.bstGain.gain.setTargetAtTime(boost ? 0.35 : 0, t, 0.07);

  e.whF.frequency.setTargetAtTime(500 + 2600 * sp, t, tc);
  e.whGain.gain.setTargetAtTime(0.02 + 0.15 * sp * sp + (boost ? 0.08 : 0), t, 0.1);

  e.drF.frequency.setTargetAtTime(1800 + 900 * sp, t, tc);
  e.drGain.gain.setTargetAtTime(drift ? 0.1 + 0.07 * sp : 0, t, 0.05);

  e.ruGain.gain.setTargetAtTime(off ? 0.25 * (0.3 + Math.min(sp, 1)) : 0, t, 0.06);
}

/* ------------------------------------------------------------- public API */

export const audio = {
  unlock() {
    try {
      try {
        if (typeof navigator !== 'undefined' && navigator.audioSession) {
          navigator.audioSession.type = 'playback';
        }
      } catch (e) { /* ignore */ }

      const fresh = !ctx;
      if (fresh) {
        if (!initContext()) return;
      }
      installListeners();
      resumeCtx();

      // iOS: play a silent buffer inside the gesture to fully unlock output
      try {
        const b = ctx.createBufferSource();
        b.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
        b.connect(ctx.destination);
        b.start(0);
      } catch (e) { /* ignore */ }

      if (fresh && wantMusic) startMusic(wantMusic);
    } catch (e) { /* never throw */ }
  },

  setMusic(name) {
    try {
      const n = (typeof name === 'string' && has(SONGS, name)) ? name : null;
      if (n === wantMusic) return;
      wantMusic = n;
      if (ctx) startMusic(n);
    } catch (e) { /* never throw */ }
  },

  setEngine(s) {
    try { updateEngine(s); } catch (e) { /* never throw */ }
  },

  sfx(name, opts) {
    try { playSfx(name, opts); } catch (e) { /* never throw */ }
  },

  setVolumes(v) {
    try {
      if (!v || typeof v !== 'object') return;
      if (typeof v.master === 'number' && isFinite(v.master)) vol.master = clamp(v.master, 0, 1);
      if (typeof v.music === 'number' && isFinite(v.music)) vol.music = clamp(v.music, 0, 1);
      if (typeof v.sfx === 'number' && isFinite(v.sfx)) vol.sfx = clamp(v.sfx, 0, 1);
      applyVolumes();
    } catch (e) { /* never throw */ }
  },

  setMuted(m) {
    try {
      muted = !!m;
      applyVolumes();
    } catch (e) { /* never throw */ }
  },

  // World flavour for race / final / results music; lands on the next bar.
  setTheme(theme) {
    try {
      const th = (typeof theme === 'string' && has(THEMES, theme)) ? theme : 'city';
      if (th === curTheme) return;
      curTheme = th;
      if (ctx && track && wantMusic) {
        const s = songFor(wantMusic);
        track.pending = (s && s !== track.song) ? s : null;
      }
    } catch (e) { /* never throw */ }
  },

  // Lower music by amount (0..1) for seconds, then restore smoothly.
  duck(amount, seconds) {
    try {
      if (!ctx || !duckNode) return;
      const a = clamp(num(amount, 0.5), 0, 1);
      const s = clamp(num(seconds, 1.5), 0, 60);
      const now = ctx.currentTime;
      let level = 1 - a;
      let end = now + s;
      if (now < duckEnd) {
        level = Math.min(level, duckLevel);
        end = Math.max(end, duckEnd);
      }
      duckLevel = level;
      duckEnd = end;
      const g = duckNode.gain;
      if (typeof g.cancelAndHoldAtTime === 'function') {
        g.cancelAndHoldAtTime(now);
      } else {
        const cur = g.value;
        g.cancelScheduledValues(now);
        g.setValueAtTime(cur, now);
      }
      g.setTargetAtTime(level, now, 0.08);
      g.setTargetAtTime(1, end, 0.4);
    } catch (e) { /* never throw */ }
  },
};

export default audio;
