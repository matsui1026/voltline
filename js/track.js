// Track definitions + geometry sampling, elevation, procedural/hand-drawn courses and share codes.
// World: x/z ground plane, y up. Heading h: forward = (sin h, cos h). Positive lateral offset = left of travel.

// Visual presets per world. A course def = preset fields + {name, sub, laps, scale, half, wall, hills, pts}.
// theme: scenery set used by the renderer. ground/grid: ground fill + grid line colours. bloom: [strength, threshold].
export const THEMES = {
  city: { label: 'Neon City', jp: 'ネオン都市', colA: '#22e6ff', colB: '#ff2bd6', fog: 0x140a2c, skyTop: 0x04030f, skyHorizon: 0x5a1a7a, hills: 1 },
  desert: { label: 'Dusk Desert', jp: '夕暮れの砂漠', colA: '#ffb547', colB: '#ff4f6d', fog: 0x2a0f1c, skyTop: 0x150626, skyHorizon: 0xff6a3d, ground: '#1c0c10', grid: '#ff8a3d', hills: 2 },
  ice: { label: 'Ice Canyon', jp: '氷の峡谷', colA: '#1fb8ff', colB: '#6a5cff', fog: 0x9fb8cf, skyTop: 0x2f6aa8, skyHorizon: 0xcfe0ee, ground: '#9db5ca', grid: '#ffffff', bloom: [0.18, 0.9], fogNear: 160, fogFar: 1500, hills: 1 },
  void: { label: 'Crimson Void', jp: '深紅の虚空', colA: '#ff2a3d', colB: '#9b5cff', fog: 0x07000a, skyTop: 0x000000, skyHorizon: 0x3a0012, ground: '#040006', grid: '#ff2a3d', hills: 2 },
  coast: { label: 'Sunset Coast', jp: '夕陽の海岸', colA: '#ffd60a', colB: '#ff6a3d', fog: 0x3a1a2a, skyTop: 0x1a1446, skyHorizon: 0xff8a4a, ground: '#14121c', grid: '#ffb547', bloom: [0.34, 0.6], fogNear: 140, fogFar: 1300, hills: 1 },
  grove: { label: 'Glow Forest', jp: '発光の森', colA: '#3dffc8', colB: '#b26bff', fog: 0x03140f, skyTop: 0x010806, skyHorizon: 0x0c3a2c, ground: '#04120d', grid: '#3dffc8', fogNear: 90, fogFar: 900, hills: 1 },
  storm: { label: 'Thunderstorm', jp: '雷雨', colA: '#64d2ff', colB: '#f5f5f7', fog: 0x0d1118, skyTop: 0x05070b, skyHorizon: 0x26303e, ground: '#0a0d12', grid: '#64d2ff', fogNear: 110, fogFar: 1100, hills: 1 },
  candy: { label: 'Sweets Land', jp: 'お菓子の国', colA: '#ff7ab6', colB: '#7ee8fa', fog: 0xffd9ec, skyTop: 0x8fd3ff, skyHorizon: 0xffe0f0, ground: '#ffc4dd', grid: '#ffffff', bloom: [0.22, 0.85], fogNear: 220, fogFar: 1700, hills: 2 },
  reef: { label: 'Coral Reef', jp: '海の底', colA: '#4fffe0', colB: '#ff8a5c', fog: 0x0a4a5c, skyTop: 0x02121c, skyHorizon: 0x1a8aa0, ground: '#0b3440', grid: '#4fffe0', bloom: [0.3, 0.65], fogNear: 60, fogFar: 700, hills: 1 },
};
const course = (theme, o) => Object.assign({ theme, laps: 3, half: 12, wall: 17 }, THEMES[theme], o);

export const TRACKS = [
  course('city', { name: 'NEON HARBOR', sub: 'ネオン港湾 / 夜の都市', scale: 1.45,
    pts: [[0, 0], [120, 0], [220, -30], [280, -110], [250, -200], [160, -230], [90, -180], [20, -200],
      [-60, -260], [-160, -240], [-200, -150], [-150, -70], [-190, 10], [-140, 60], [-60, 30]] }),
  course('desert', { name: 'DUSK MESA', sub: '夕暮れの砂漠 / 高速', scale: 1.6, half: 13, wall: 18,
    pts: [[0, 0], [160, 0], [280, 30], [340, 120], [300, 210], [200, 230], [130, 180], [60, 220],
      [-40, 260], [-150, 230], [-210, 140], [-190, 40], [-110, 0]] }),
  course('ice', { name: 'CRYO VAULT', sub: '氷の峡谷 / テクニカル', scale: 1.35,
    pts: [[0, 0], [140, 0], [200, -50], [180, -130], [100, -140], [60, -200], [120, -270], [220, -280],
      [260, -350], [180, -420], [40, -400], [-60, -330], [-40, -240], [-120, -180], [-160, -90], [-100, -20]] }),
  course('void', { name: 'CRIMSON VOID', sub: '深紅の虚空 / 浮遊回廊', scale: 1.4,
    pts: [[0, 0], [130, -20], [230, 40], [250, 150], [170, 225], [80, 215], [0, 165], [-80, 215],
      [-170, 225], [-250, 150], [-230, 40], [-130, -20]] }),
  course('city', { name: 'ORBITAL SPIRE', sub: '軌道都市 / 複合', scale: 1.35, half: 11.5, wall: 16.5,
    colA: '#7cff4f', colB: '#ffc531', fog: 0x061a22, skyTop: 0x01060c, skyHorizon: 0x0e5a6a,
    pts: [[0, 0], [150, 0], [230, 40], [240, 130], [170, 170], [90, 130], [30, 170], [40, 260],
      [-50, 300], [-140, 250], [-120, 150], [-200, 90], [-210, -10], [-120, -50]] }),
  course('coast', { name: 'SOLAR COAST', sub: '夕陽の海岸線 / 超高速', scale: 1.5, half: 13, wall: 18,
    pts: [[0, 0], [170, 0], [300, -20], [390, -90], [400, -190], [330, -250], [220, -240], [130, -290],
      [20, -320], [-100, -290], [-170, -210], [-150, -110], [-80, -50]] }),
  course('grove', { name: 'BIOLUME GROVE', sub: '発光の森 / テクニカル', scale: 1.3,
    pts: [[0, 0], [100, 0], [160, -50], [150, -130], [80, -160], [60, -240], [120, -300], [210, -290],
      [260, -220], [340, -230], [370, -310], [320, -390], [200, -420], [60, -400], [-40, -340], [-60, -250],
      [-120, -190], [-130, -90], [-70, -30]] }),
  course('storm', { name: 'TEMPEST GRID', sub: '雷雨の工業地帯 / 複合', scale: 1.45,
    pts: [[0, 0], [210, 0], [290, -50], [280, -130], [330, -190], [400, -200], [420, -280], [340, -340],
      [200, -330], [90, -290], [-10, -330], [-110, -300], [-160, -210], [-140, -130], [-170, -60], [-110, -5]] }),
  course('candy', { name: 'SUGAR RUSH', sub: 'お菓子の国 / ジャンプ多め', scale: 1.4,
    pts: [[0, 0], [140, 0], [230, -40], [250, -130], [190, -190], [200, -270], [290, -310], [360, -260],
      [380, -170], [440, -110], [420, -20], [330, 40], [230, 110], [100, 130], [-20, 110], [-90, 60], [-70, 10]] }),
  course('reef', { name: 'CORAL DEEP', sub: '海の底 / ゆったり起伏', scale: 1.3,
    pts: [[0, 0], [150, 0], [240, -60], [230, -160], [140, -200], [110, -280], [180, -360], [300, -360],
      [360, -280], [330, -180], [400, -100], [390, 10], [290, 80], [160, 120], [30, 110], [-70, 60], [-60, 10]] }),
];

// ---------------------------------------------------------------- utilities
function cr(a, b, c, d, t) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
}

export function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

// Small deterministic RNG (mulberry32) + string hash, so a seed always gives the same course.
export function rng(seed) {
  let a = typeof seed === 'number' ? seed >>> 0 : hashStr(String(seed));
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function hashStr(s) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return h;
}
const smooth = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);

// Catmull-Rom spline through the control points, resampled every ~2 m. Returns flat geometry arrays.
function sampleLoop(pts, sx, sz) {
  const P = pts.map(p => [p[0] * sx, p[1] * sz]);
  const m = P.length;
  const dense = [];
  for (let i = 0; i < m; i++) {
    const a = P[(i - 1 + m) % m], b = P[i], c = P[(i + 1) % m], d = P[(i + 2) % m];
    for (let j = 0; j < 32; j++) {
      const t = j / 32;
      dense.push([cr(a[0], b[0], c[0], d[0], t), cr(a[1], b[1], c[1], d[1], t)]);
    }
  }
  const dn = dense.length;
  const cum = [0];
  for (let i = 0; i < dn; i++) {
    const p = dense[i], q = dense[(i + 1) % dn];
    cum.push(cum[i] + Math.hypot(q[0] - p[0], q[1] - p[1]));
  }
  const len = cum[dn];
  const n = Math.max(16, Math.round(len / 2));
  const step = len / n;
  const px = new Float32Array(n), pz = new Float32Array(n);
  let di = 0;
  for (let i = 0; i < n; i++) {
    const s = i * step;
    while (di < dn - 1 && cum[di + 1] < s) di++;
    const p = dense[di], q = dense[(di + 1) % dn];
    const f = (s - cum[di]) / Math.max(1e-6, cum[di + 1] - cum[di]);
    px[i] = p[0] + (q[0] - p[0]) * f;
    pz[i] = p[1] + (q[1] - p[1]) * f;
  }
  const tx = new Float32Array(n), tz = new Float32Array(n), nx = new Float32Array(n), nz = new Float32Array(n);
  const heading = new Float32Array(n), curv = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = (i - 1 + n) % n, b = (i + 1) % n;
    let dx = px[b] - px[a], dz = pz[b] - pz[a];
    const l = Math.hypot(dx, dz) || 1;
    dx /= l; dz /= l;
    tx[i] = dx; tz[i] = dz;
    nx[i] = dz; nz[i] = -dx;
    heading[i] = Math.atan2(dx, dz);
  }
  for (let i = 0; i < n; i++) {
    const a = (i - 2 + n) % n, b = (i + 2) % n;
    curv[i] = wrapAngle(heading[b] - heading[a]) / (4 * step);
  }
  return { n, step, len, px, pz, tx, tz, nx, nz, heading, curv };
}

// Geometry check: tightest corner radius and closest approach of parts of the loop > 120 m apart.
function checkGeom(g, wall) {
  let maxC = 0;
  for (let i = 0; i < g.n; i++) maxC = Math.max(maxC, Math.abs(g.curv[i]));
  const minR = maxC > 0 ? 1 / maxC : 1e9;
  const gap = Math.ceil(120 / g.step), n = g.n;
  let sep = 1e9;
  for (let i = 0; i < n; i += 3) {
    for (let j = i + gap; j < n; j += 3) {
      if (n - (j - i) <= gap) break;
      const dx = g.px[i] - g.px[j], dz = g.pz[i] - g.pz[j];
      const d = dx * dx + dz * dz;
      if (d < sep) sep = d;
    }
  }
  sep = Math.sqrt(sep);
  const need = 2 * wall + 6;
  return { minR, sep, need, len: g.len, ok: minR >= 26 && sep > need };
}

export function validateDef(def) {
  const g = sampleLoop(def.pts, def.scale, def.scale);
  const c = checkGeom(g, def.wall || 17);
  c.msg = c.ok ? 'OK' : c.sep <= c.need ? 'Too close to itself / コース同士が近すぎます' : 'Corner too tight / カーブがきつすぎます';
  return c;
}

// ---------------------------------------------------------------- elevation
// Smooth rolling hills from a few seeded sine waves, flat around the start, plus 0–3 jump kickers placed on
// straights. Kicker: ease up 2.6 m over 14 m, then the road drops away — fast craft take off.
function buildElevation(g, def) {
  const n = g.n, len = g.len, step = g.step;
  const y = new Float32Array(n);
  const hills = def.hills != null ? def.hills : 1;
  const R = rng('elev:' + def.name + ':' + (def.seed || 0));
  const ramps = [];
  if (hills > 0) {
    const amp = hills === 2 ? 11 : 6;
    const waves = [];
    for (let k = 0; k < 3; k++) waves.push({ f: [2, 3, 5][k] + (R() < 0.5 ? 0 : 1), a: amp * [0.55, 0.3, 0.15][k], p: R() * Math.PI * 2 });
    for (let i = 0; i < n; i++) {
      const s = i * step;
      let v = 0;
      for (const w of waves) v += w.a * (Math.sin(w.p + 2 * Math.PI * w.f * s / len) - Math.sin(w.p));
      const ds = Math.min(s, len - s);
      y[i] = v * smooth((ds - 50) / 110);
    }
    // jump kickers on the straightest stretches away from the start
    const want = hills === 2 ? 3 : 2;
    const span = Math.round(60 / step);
    const score = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      let c = 0;
      for (let q = -span; q <= span; q++) c = Math.max(c, Math.abs(g.curv[(i + q + n) % n]));
      score[i] = c;
    }
    const used = [];
    for (let r = 0; r < want; r++) {
      // first kicker goes on the straightest stretch wherever it is; later ones only on genuinely straight bits
      let best = -1, bc = r === 0 ? 0.02 : hills === 2 ? 0.013 : 0.009;
      for (let i = 0; i < n; i++) {
        const s = i * step;
        if (s < 260 || s > len - 160) continue;
        if (used.some(u => Math.min(Math.abs(u - s), len - Math.abs(u - s)) < 380)) continue;
        if (score[i] < bc) { bc = score[i]; best = i; }
      }
      if (best < 0) break;
      used.push(best * step);
      ramps.push({ s: best * step, i: best });
    }
    // kicker: ease-in rise (steepest at the lip, so the craft leaves it with real upward speed), then a drop
    for (const rp of ramps) {
      const up = Math.round(14 / step), down = Math.round(6 / step);
      for (let q = -up; q <= down; q++) {
        const i = (rp.i + q + n) % n;
        const u = (q + up) / up;
        const h = q <= 0 ? 2.2 * u * u : 2.2 * (1 - smooth(q / down));
        y[i] += h;
      }
    }
  }
  const slope = new Float32Array(n);
  for (let i = 0; i < n; i++) slope[i] = (y[(i + 1) % n] - y[(i - 1 + n) % n]) / (2 * step);
  return { y, slope, ramps };
}

// ---------------------------------------------------------------- build
// mirror: flip the layout left↔right (every left turn becomes a right turn).
export function buildTrack(def, mirror) {
  const g = sampleLoop(def.pts, mirror ? -def.scale : def.scale, def.scale);
  const { n, step, len, px, pz, tx, tz, nx, nz, heading, curv } = g;
  const el = buildElevation(g, def);
  const track = { def, mirror: !!mirror, n, step, len, px, pz, tx, tz, nx, nz, heading, curv, y: el.y, slope: el.slope, ramps: el.ramps, half: def.half, wall: def.wall };

  // Nearest centreline sample. hint<0 => full search. Result written to out {i, lat, s}.
  track.locate = (x, z, hint, out) => {
    let best = 0, bd = 1e18;
    if (hint < 0) {
      for (let i = 0; i < n; i++) {
        const dx = x - px[i], dz = z - pz[i], d = dx * dx + dz * dz;
        if (d < bd) { bd = d; best = i; }
      }
    } else {
      for (let k = -16; k <= 40; k++) {
        const i = (hint + k + n) % n;
        const dx = x - px[i], dz = z - pz[i], d = dx * dx + dz * dz;
        if (d < bd) { bd = d; best = i; }
      }
    }
    const dx = x - px[best], dz = z - pz[best];
    out.i = best;
    out.lat = dx * nx[best] + dz * nz[best];
    out.s = best * step + dx * tx[best] + dz * tz[best];
    return out;
  };

  // World position for distance s along the track and lateral offset.
  track.posAt = (s, lat) => {
    s = ((s % len) + len) % len;
    const i = Math.floor(s / step) % n, f = s - i * step;
    return {
      i, h: heading[i],
      x: px[i] + tx[i] * f + nx[i] * lat,
      z: pz[i] + tz[i] * f + nz[i] * lat,
      y: track.yAt(s),
    };
  };
  track.yAt = s => {
    s = ((s % len) + len) % len;
    const f = s / step, i = Math.floor(f) % n, t = f - Math.floor(f);
    return el.y[i] + (el.y[(i + 1) % n] - el.y[i]) * t;
  };
  track.slopeAt = s => {
    s = ((s % len) + len) % len;
    const f = s / step, i = Math.floor(f) % n, t = f - Math.floor(f);
    return el.slope[i] + (el.slope[(i + 1) % n] - el.slope[i]) * t;
  };

  track.grid = k => track.posAt(-(9 + 7 * Math.floor(k / 2)) - (k % 2) * 3.5, (k % 2) ? -4.5 : 4.5);

  const nearRamp = s => el.ramps.some(r => { let d = Math.abs(r.s - s); d = Math.min(d, len - d); return d < 45; });
  track.boxes = [];
  for (let f of [0.1, 0.34, 0.6, 0.84]) {
    let s = f * len;
    while (nearRamp(s)) s += 20;
    for (const lat of [-6, -2, 2, 6]) {
      const p = track.posAt(s, lat * def.half / 10);
      track.boxes.push({ x: p.x, z: p.z, y: p.y });
    }
  }
  track.pads = [];
  [0.22, 0.47, 0.72, 0.93].forEach((f, k) => {
    let s = f * len;
    while (nearRamp(s)) s += 20;
    const p = track.posAt(s, (k % 2 ? -1 : 1) * def.half * 0.45);
    track.pads.push({ x: p.x, z: p.z, h: p.h, y: p.y });
  });
  track.gates = placeGates(track);
  track.skyRings = buildSkyRings(track);
  return track;
}

// ---------------------------------------------------------------- flight
// A ring floats `alt` metres above the road at distance s, lateral offset lat.
function ringAt(track, s, lat, alt, gold) {
  const p = track.posAt(s, lat);
  return { s: ((s % track.len) + track.len) % track.len, lat, alt, x: p.x, y: p.y + alt, z: p.z, h: p.h, gold: !!gold };
}

// Launch gates: 1–2 per lap. The gate covers one side of the road only, so taking the sky line (rings) or staying on
// the ground (items, pads) is a choice. Derived from geometry alone, so every client in an online race agrees.
function placeGates(track) {
  const { n, step, len, curv, ramps, half } = track;
  const L = Math.min(280, len * 0.17), want = len > 1500 ? 2 : 1, out = [];
  const apart = (a, b) => { const d = Math.abs(a - b) % len; return Math.min(d, len - d); };
  for (let g = 0; g < want; g++) {
    let best = -1, bv = 1e9;
    for (let s = 170; s < len - L - 90; s += 10) {
      if (ramps.some(r => apart(r.s, s) < 70 || apart(r.s, s + L) < 45)) continue;   // run-up and landing clear of kickers
      if (out.some(o => apart(o.s + L / 2, s + L / 2) < L + 260)) continue;
      const i0 = Math.floor(s / step), N = Math.floor(L / step);
      let lead = 0, sum = 0;
      for (let q = -18; q < 14; q++) lead = Math.max(lead, Math.abs(curv[(i0 + q + n) % n]));
      for (let q = 0; q < N; q += 2) sum += Math.abs(curv[(i0 + q) % n]);
      let v = lead * 2.2 + sum / (N / 2);            // straight run-up matters most; bends in the air are fun
      for (const r of ramps) if (r.s > s && r.s < s + L) v += 0.02;   // don't fly over the jumps if it can be helped
      if (v < bv) { bv = v; best = s; }
    }
    if (best < 0) break;
    out.push({ s: best });
  }
  out.sort((a, b) => a.s - b.s);
  return out.map((o, k) => {
    const side = k % 2 ? -1 : 1, lat = side * half * 0.5, rings = [];
    const m = Math.floor((L - 60) / 32);
    for (let r = 0; r <= m; r++) {
      const u = r / m;
      rings.push(ringAt(track, o.s + 48 + r * 32, Math.sin(u * Math.PI * 2) * -side * half * 0.5 + lat * (1 - u), 7.5 + 4 * Math.sin(u * Math.PI * 1.5), r === m));
    }
    const p = track.posAt(o.s, lat);
    return { s: o.s, len: L, lat, w: half * 0.92, x: p.x, y: p.y, z: p.z, h: p.h, rings };
  });
}

// Sky Race: rings all the way round, weaving in height and width. Every 6th is gold.
function buildSkyRings(track) {
  const { len, half } = track, m = Math.floor((len - 90) / 46), out = [];
  for (let r = 0; r < m; r++) {
    const s = 80 + r * 46, u = s / len * Math.PI * 2;
    out.push(ringAt(track, s, half * 0.6 * Math.sin(u * 5 + 0.6), 7.5 + 3.4 * Math.sin(u * 3) + 1.8 * Math.sin(u * 8 + 1), r % 6 === 5));
  }
  return out;
}

// ---------------------------------------------------------------- generated + drawn courses
// Rotate the control points so the start line sits on the straightest part of the loop.
function startOnStraight(pts) {
  const m = pts.length;
  let best = 0, bv = 1e9;
  for (let i = 0; i < m; i++) {
    const a = pts[(i - 1 + m) % m], b = pts[i], c = pts[(i + 1) % m], d = pts[(i + 2) % m];
    const t1 = Math.atan2(c[0] - a[0], c[1] - a[1]), t2 = Math.atan2(d[0] - b[0], d[1] - b[1]);
    const v = Math.abs(wrapAngle(t2 - t1)) - Math.hypot(c[0] - b[0], c[1] - b[1]) * 0.002;
    if (v < bv) { bv = v; best = i; }
  }
  return pts.slice(best).concat(pts.slice(0, best));
}

function polyLen(pts) {
  let L = 0;
  for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; L += Math.hypot(q[0] - p[0], q[1] - p[1]); }
  return L;
}

// Centre, scale to a target length and round. Returns control points in world units (scale 1).
function normalise(pts, target) {
  let cx = 0, cz = 0;
  for (const p of pts) { cx += p[0]; cz += p[1]; }
  cx /= pts.length; cz /= pts.length;
  const k = target / Math.max(1, polyLen(pts));
  return pts.map(p => [Math.round((p[0] - cx) * k), Math.round((p[1] - cz) * k)]);
}

export function themeIds() { return Object.keys(THEMES); }

// Make a full course def from bare control points.
export function makeDef(o) {
  const theme = THEMES[o.theme] ? o.theme : 'city';
  return course(theme, {
    name: (o.name || 'CUSTOM').slice(0, 16), sub: o.sub || (THEMES[theme].jp + ' / 自作コース'),
    scale: 1, hills: o.hills != null ? o.hills : THEMES[theme].hills, pts: o.pts, custom: !!o.custom, id: o.id, seed: o.seed || 0,
  });
}

// Procedural course from a seed: a wobbly closed loop, validated; retries with the same RNG until it passes.
export function generateDef(seed, o) {
  o = o || {};
  const R = rng('gen:' + seed);
  const themes = themeIds();
  const theme = o.theme || themes[Math.floor(R() * themes.length)];
  for (let attempt = 0; attempt < 60; attempt++) {
    const m = 10 + Math.floor(R() * 6);
    const lobes = 2 + Math.floor(R() * 3), lp = R() * 6.28, aspect = 0.7 + R() * 0.6;
    const raw = [];
    for (let i = 0; i < m; i++) {
      const a = (i / m) * Math.PI * 2 + (R() - 0.5) * (Math.PI / m) * 0.8;
      const r = 1 + 0.32 * Math.sin(lobes * a + lp) + (R() - 0.5) * 0.36;
      raw.push([Math.cos(a) * r * 200 * aspect, Math.sin(a) * r * 200 / aspect]);
    }
    const pts = startOnStraight(normalise(raw, 1700 + R() * 500));
    const def = makeDef({ name: o.name || ('GEN-' + String(seed).slice(-6).toUpperCase()), theme, hills: o.hills != null ? o.hills : 1 + Math.floor(R() * 2), pts, seed: hashStr(String(seed)) });
    if (validateDef(def).ok) return def;
  }
  return makeDef({ name: 'FALLBACK', theme, pts: TRACKS[0].pts.map(p => [p[0] * TRACKS[0].scale, p[1] * TRACKS[0].scale]) });
}

// Hand-drawn stroke (screen points) → course def. Returns {ok, msg, def?}.
// The stroke is resampled, smoothed, reduced to ~16 control points and scaled to race length;
// if corners are too tight it is relaxed and grown a few times before giving up.
export function strokeToDef(stroke, o) {
  o = o || {};
  if (!stroke || stroke.length < 12) return { ok: false, msg: 'Draw a bigger loop / もっと大きく描いてください' };
  const P = stroke.map(p => [p.x, p.y]);
  let L = 0;
  for (let i = 1; i < P.length; i++) L += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
  const gapEnd = Math.hypot(P[0][0] - P[P.length - 1][0], P[0][1] - P[P.length - 1][1]);
  if (L < 150) return { ok: false, msg: 'Draw a bigger loop / もっと大きく描いてください' };
  if (gapEnd > Math.max(60, L * 0.12)) return { ok: false, msg: 'Close the loop — end near the start / 始点に戻って一周させてください' };
  // resample to 96 points along the (closed) stroke
  const closed = P.concat([P[0]]);
  const cum = [0];
  for (let i = 1; i < closed.length; i++) cum.push(cum[i - 1] + Math.hypot(closed[i][0] - closed[i - 1][0], closed[i][1] - closed[i - 1][1]));
  const total = cum[cum.length - 1], N = 96;
  let res = [];
  for (let k = 0, j = 0; k < N; k++) {
    const s = (k / N) * total;
    while (j < cum.length - 2 && cum[j + 1] < s) j++;
    const f = (s - cum[j]) / Math.max(1e-6, cum[j + 1] - cum[j]);
    res.push([closed[j][0] + (closed[j + 1][0] - closed[j][0]) * f, closed[j][1] + (closed[j + 1][1] - closed[j][1]) * f]);
  }
  const relax = (arr, passes) => {
    for (let p = 0; p < passes; p++) arr = arr.map((q, i) => { const a = arr[(i - 1 + arr.length) % arr.length], b = arr[(i + 1) % arr.length]; return [(a[0] + 2 * q[0] + b[0]) / 4, (a[1] + 2 * q[1] + b[1]) / 4]; });
    return arr;
  };
  res = relax(res, 3);
  let last = null;
  for (let attempt = 0; attempt < 7; attempt++) {
    const M = 16;
    const ctrl = [];
    for (let k = 0; k < M; k++) ctrl.push(res[Math.floor((k / M) * res.length)]);
    const target = 2000 + attempt * 220;
    const pts = startOnStraight(normalise(ctrl, target));
    const def = makeDef({ name: o.name, theme: o.theme, hills: o.hills, pts, custom: true });
    const v = validateDef(def);
    last = { ok: v.ok, msg: v.ok ? 'Ready to race / 走れます' : v.msg, def, check: v };
    if (v.ok) return last;
    if (v.sep <= v.need && attempt >= 2) break;   // crossing / touching sections won't be fixed by smoothing
    res = relax(res, 4);
  }
  return last;
}

// ---------------------------------------------------------------- share codes
export function encodeDef(def) {
  const o = { n: def.name, t: def.theme, h: def.hills, p: [].concat(...def.pts.map(p => [Math.round(p[0] * def.scale), Math.round(p[1] * def.scale)])) };
  const bin = unescape(encodeURIComponent(JSON.stringify(o)));
  return 'V1' + btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeDef(code) {
  try {
    if (typeof code !== 'string' || code.slice(0, 2) !== 'V1' || code.length > 4000) return null;
    let b = code.slice(2).replace(/-/g, '+').replace(/_/g, '/');
    while (b.length % 4) b += '=';
    const o = JSON.parse(decodeURIComponent(escape(atob(b))));
    if (!o || !Array.isArray(o.p) || o.p.length < 12 || o.p.length > 120 || o.p.length % 2) return null;
    const pts = [];
    for (let i = 0; i < o.p.length; i += 2) {
      const x = Number(o.p[i]), z = Number(o.p[i + 1]);
      if (!isFinite(x) || !isFinite(z) || Math.abs(x) > 5000 || Math.abs(z) > 5000) return null;
      pts.push([x, z]);
    }
    const def = makeDef({ name: String(o.n || 'SHARED').replace(/[<>&"]/g, ''), theme: String(o.t), hills: [0, 1, 2].includes(o.h) ? o.h : 1, pts, custom: true });
    return validateDef(def).ok ? def : null;
  } catch (e) { return null; }
}
