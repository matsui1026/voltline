// Three.js renderer: themed scenery, track ribbon, six hover-craft designs, garage showcase, effects, chase camera.
import * as THREE from 'three';
import { C } from './sim.js?v=8';

function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  return t;
}

function glowTex() {
  return canvasTex(64, 64, (g) => {
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,0.5)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  });
}

// Transparent centre, white edges; tinted via material colour.
function vignetteTex() {
  return canvasTex(128, 128, (g) => {
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 91);
    r.addColorStop(0, 'rgba(255,255,255,0)'); r.addColorStop(0.5, 'rgba(255,255,255,0)');
    r.addColorStop(0.78, 'rgba(255,255,255,0.35)'); r.addColorStop(1, 'rgba(255,255,255,1)');
    g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  });
}

function pillPath(g, x, y, w, h) {
  const r = h / 2;
  g.beginPath();
  g.moveTo(x + r, y);
  g.lineTo(x + w - r, y); g.arcTo(x + w, y, x + w, y + r, r); g.arcTo(x + w, y + h, x + w - r, y + h, r);
  g.lineTo(x + r, y + h); g.arcTo(x, y + h, x, y + r, r); g.arcTo(x, y, x + r, y, r);
  g.closePath();
}

// Racer name on a dark translucent pill with a colour dot. 4:1 aspect.
function nameTagTex(name, color) {
  return canvasTex(512, 128, (g, w, h) => {
    g.font = '600 54px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
    g.textBaseline = 'middle';
    const full = String(name == null ? '' : name).trim() || '?';
    const dotW = 46, padL = 26, padR = 32, maxText = w - 8 - padL - dotW - padR;
    let s = full;
    if (g.measureText(s).width > maxText) {
      while (s.length > 1 && g.measureText(s + '…').width > maxText) s = s.slice(0, -1);
      s += '…';
    }
    const tw = g.measureText(s).width;
    const ph = 88, pw = Math.min(w - 4, padL + dotW + tw + padR), px = (w - pw) / 2, py = (h - ph) / 2;
    pillPath(g, px, py, pw, ph);
    g.fillStyle = 'rgba(8,10,20,0.66)'; g.fill();
    g.lineWidth = 3; g.strokeStyle = 'rgba(255,255,255,0.14)'; g.stroke();
    g.beginPath(); g.arc(px + padL + 14, h / 2, 14, 0, Math.PI * 2);
    g.fillStyle = color || '#ffffff'; g.fill();
    g.fillStyle = '#ffffff';
    g.fillText(s, px + padL + dotW, h / 2 + 2);
  });
}

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth01 = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };
const sstep = (a, b, x) => smooth01((x - a) / (b - a));

// ---------- geometry helpers (build time only) ----------
const _xm = new THREE.Matrix4(), _xq = new THREE.Quaternion(), _xe = new THREE.Euler(), _xp = new THREE.Vector3(), _xs = new THREE.Vector3();
// Bake scale → rotation (XYZ euler) → translation into a freshly made geometry.
function xf(g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  _xe.set(rx, ry, rz, 'XYZ');
  _xq.setFromEuler(_xe);
  _xm.compose(_xp.set(x, y, z), _xq, _xs.set(sx, sy, sz));
  return g.applyMatrix4(_xm);
}
// Merge geometries into one non-indexed geometry (position + normal [+ colour per source geometry]).
function mergeGeos(list, cols) {
  const parts = list.map(g => (g.index ? g.toNonIndexed() : g));
  let n = 0;
  for (const g of parts) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = cols ? new Float32Array(n * 3) : null;
  let o = 0;
  for (let k = 0; k < parts.length; k++) {
    const g = parts[k], c = g.attributes.position.count;
    if (!g.attributes.normal) g.computeVertexNormals();
    pos.set(g.attributes.position.array.subarray(0, c * 3), o * 3);
    nor.set(g.attributes.normal.array.subarray(0, c * 3), o * 3);
    if (col) {
      const cc = cols[k];
      for (let v = 0; v < c; v++) { const i3 = (o + v) * 3; col[i3] = cc.r; col[i3 + 1] = cc.g; col[i3 + 2] = cc.b; }
    }
    o += c;
  }
  for (const g of parts) g.dispose();
  for (const g of list) g.dispose();
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  if (col) out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.computeBoundingSphere();
  return out;
}
// Shared/cached geometry: never disposed by the renderer's cleanup paths.
const keepGeo = (g) => { g.userData.keep = true; return g; };

// ---------- craft designs (geometry built once per design, shared by every kart) ----------
const CRAFT_IDS = ['arc', 'lance', 'wisp', 'razor', 'bastion', 'halo'];
const craftKey = (id) => (CRAFT_IDS.indexOf(id) >= 0 ? id : 'arc');
const CRAFT_SLOTS = ['dark', 'col', 'lit', 'glass', 'jet'];
const craftCache = Object.create(null);

// Local frame: +z = nose (forward), +y = up. Returns merged geometry per material slot + engine list.
function craftDef(id) {
  id = craftKey(id);
  if (craftCache[id]) return craftCache[id];
  const S = { dark: [], col: [], lit: [], glass: [], jet: [] };
  const out = { engines: [], under: [1, 1], ring: null, ringPos: null, ringRx: 0 };
  const box = (slot, w, h, d, x, y, z, rx, ry, rz) => { S[slot].push(xf(new THREE.BoxGeometry(w, h, d), x, y, z, rx, ry, rz)); };
  // cylinder along z: rf = front (nose-side) radius, rb = rear radius
  const tube = (slot, rf, rb, len, seg, x, y, z, sx = 1, sy = 1) => {
    S[slot].push(xf(new THREE.CylinderGeometry(rf, rb, len, seg).rotateX(Math.PI / 2), x, y, z, 0, 0, 0, sx, sy, 1));
  };
  const glass = (x, y, z, sx, sy, sz) => { S.glass.push(xf(new THREE.SphereGeometry(0.5, 10, 8), x, y, z, 0, 0, 0, sx, sy, sz)); };
  const jet = (x, y, z, r) => { S.jet.push(xf(new THREE.CircleGeometry(r, 10), x, y, z, 0, Math.PI, 0)); };
  const eng = (x, y, z, r) => { out.engines.push([x, y, z, r]); };
  const deform = (g, fn) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) fn(p, i, p.getX(i), p.getY(i), p.getZ(i)); return g; };

  if (id === 'lance') {
    // long needle fuselage (diamond section), one big rear engine, thin forward canards
    S.dark.push(xf(new THREE.CylinderGeometry(0.02, 0.46, 3.4, 6).rotateX(Math.PI / 2), 0, -0.02, 0.6, 0, 0, 0, 1.2, 0.55, 1));
    tube('col', 0.5, 0.58, 1.5, 10, 0, -0.02, -1.5, 1, 0.85);
    jet(0, -0.02, -2.27, 0.46);
    eng(0, -0.02, -2.25, 1.15);
    S.lit.push(xf(new THREE.TorusGeometry(0.53, 0.04, 4, 14), 0, -0.02, -0.78, 0, 0, 0, 1, 0.85, 1));
    glass(0, 0.16, 0.25, 0.5, 0.42, 1.6);
    box('lit', 0.07, 0.03, 2.4, 0, 0.11, 0.9, 0.07);
    box('col', 0.06, 0.5, 0.9, 0, 0.42, -1.55, -0.4);
    box('lit', 0.07, 0.06, 0.5, 0, 0.64, -1.68, -0.4);
    for (const s of [-1, 1]) {
      box('col', 0.85, 0.04, 0.32, s * 0.55, -0.02, 1.55, 0, s * 0.45, -s * 0.08);
      box('col', 1.2, 0.05, 0.75, s * 0.95, -0.08, -1.35, 0, s * 0.6, -s * 0.12);
      box('dark', 0.25, 0.22, 0.8, s * 0.42, -0.05, -0.6);
    }
    out.under = [0.85, 1.15];
  } else if (id === 'wisp') {
    // short, light: open frame, twin pods on outriggers, tall slim fin
    S.dark.push(xf(new THREE.SphereGeometry(0.5, 8, 6), 0, 0, 0.55, 0, 0, 0, 1.3, 0.85, 2.3));
    glass(0, 0.24, 0.6, 0.8, 0.55, 1.2);
    box('dark', 0.2, 0.16, 1.6, 0, 0.02, -1.0);
    for (const s of [-1, 1]) {
      tube('col', 0.22, 0.27, 1.6, 8, s * 1.45, 0, -0.7);
      S.col.push(xf(new THREE.ConeGeometry(0.22, 0.6, 8).rotateX(Math.PI / 2), s * 1.45, 0, 0.4));
      box('dark', 1.25, 0.07, 0.14, s * 0.78, 0.03, -1.1);
      box('dark', 1.3, 0.07, 0.14, s * 0.75, 0.0, 0.0, 0, -s * 0.35, 0);
      box('lit', 0.05, 0.03, 1.3, s * 1.45, 0.27, -0.7);
      jet(s * 1.45, 0, -1.52, 0.2);
      eng(s * 1.45, 0, -1.5, 0.62);
    }
    box('col', 0.05, 1.15, 0.75, 0, 0.72, -1.25, -0.35);
    box('lit', 0.07, 0.07, 0.45, 0, 1.27, -1.45, -0.35);
    out.under = [0.95, 0.9];
  } else if (id === 'razor') {
    // aggressive wedge, swept blade wings angled down, two side-by-side engines
    const w = new THREE.BoxGeometry(1.4, 0.5, 4.0);
    deform(w, (p, i, x, y, z) => {
      if (z > 0) { p.setX(i, x * 0.1); p.setY(i, y > 0 ? -0.1 : -0.24); } else p.setY(i, y > 0 ? 0.3 : -0.24);
    });
    S.dark.push(w);
    glass(0, 0.14, -0.35, 0.55, 0.32, 1.3);
    box('lit', 0.1, 0.04, 0.3, 0, -0.17, 1.95);
    for (const s of [-1, 1]) {
      const blade = (slot, bw, bh, bd, zOff, yOff) => {
        const b = new THREE.BoxGeometry(bw, bh, bd).translate(0, yOff, zOff);
        deform(b, (p, i, x, y, z) => { if (x * s > 0) p.setZ(i, z * 0.4 - 0.3); });
        S[slot].push(xf(b, s * 1.12, -0.1, -0.7, 0, s * 0.45, -s * 0.3));
      };
      blade('col', 1.6, 0.05, 1.1, 0, 0);
      blade('lit', 1.6, 0.06, 0.08, 0.55, 0.012);
      tube('col', 0.28, 0.32, 1.3, 10, s * 0.38, 0.04, -1.75);
      jet(s * 0.38, 0.04, -2.42, 0.26);
      eng(s * 0.38, 0.04, -2.4, 0.78);
      box('col', 0.05, 0.5, 0.7, s * 0.5, 0.38, -1.85, -0.45, 0, -s * 0.3);
      box('lit', 0.05, 0.03, 3.0, s * 0.34, 0.13, -0.1, 0.1, -s * 0.12, 0);
    }
    out.under = [1.05, 1.1];
  } else if (id === 'bastion') {
    // wide and heavy: armoured slab sides, 2×2 engine block, low stance
    const hb = new THREE.BoxGeometry(1.5, 0.55, 3.7);
    deform(hb, (p, i, x, y, z) => { if (z > 0) { p.setX(i, x * 0.82); if (y > 0) p.setY(i, y - 0.08); } });
    S.dark.push(xf(hb, 0, -0.02, 0));
    glass(0, 0.28, 0.35, 0.8, 0.42, 1.1);
    for (const s of [-1, 1]) {
      const slab = new THREE.BoxGeometry(0.38, 0.62, 3.6);
      deform(slab, (p, i, x, y, z) => { if (z > 0 && y > 0) p.setY(i, y - 0.22); });
      S.col.push(xf(slab, s * 0.98, -0.04, -0.05));
      box('dark', 0.46, 0.1, 3.0, s * 0.98, 0.3, -0.25);
      box('lit', 0.04, 0.07, 2.6, s * 1.18, 0.05, -0.1);
      box('dark', 0.5, 0.2, 0.5, s * 0.98, -0.32, 1.1);
    }
    box('dark', 1.7, 0.85, 0.9, 0, 0.12, -2.1);
    box('col', 1.8, 0.12, 1.0, 0, 0.6, -2.1);
    for (const ex of [-0.4, 0.4]) for (const ey of [-0.07, 0.31]) { jet(ex, ey, -2.56, 0.18); eng(ex, ey, -2.55, 0.5); }
    box('col', 1.9, 0.22, 0.25, 0, -0.12, 1.92);
    box('lit', 1.2, 0.06, 0.03, 0, -0.12, 2.06);
    out.under = [1.25, 1.1];
  } else if (id === 'halo') {
    // rounded teardrop body ringed by a floating halo around the tail
    const prof = [[0, -1.65], [0.3, -1.6], [0.46, -1.05], [0.64, -0.3], [0.7, 0.4], [0.6, 1.1], [0.36, 1.6], [0, 1.85]]
      .map(p => new THREE.Vector2(p[0], p[1]));
    S.dark.push(xf(new THREE.LatheGeometry(prof, 10).rotateX(Math.PI / 2), 0, 0, 0, 0, 0, 0, 1, 0.62, 1));
    glass(0, 0.36, 0.45, 0.62, 0.42, 1.15);
    tube('col', 0.3, 0.34, 0.45, 10, 0, 0, -1.75);
    jet(0, 0, -1.98, 0.27);
    eng(0, 0, -1.95, 0.85);
    for (const s of [-1, 1]) {
      tube('col', 0.17, 0.2, 1.3, 8, s * 0.66, -0.12, -0.15);
      box('lit', 0.04, 0.04, 1.1, s * 0.66, 0.08, -0.15);
      box('col', 0.05, 0.5, 0.6, s * 0.25, 0.35, -1.25, -0.4, 0, -s * 0.35);
    }
    out.ring = keepGeo(new THREE.TorusGeometry(1.12, 0.07, 6, 36));
    out.ringPos = [0, 0.1, -1.15]; out.ringRx = 0.2;
    out.under = [1, 1];
  } else {
    // arc: balanced all-rounder
    const hull = new THREE.BoxGeometry(1.5, 0.42, 3.6, 1, 1, 2);
    deform(hull, (p, i, x, y, z) => {
      if (z > 1) { p.setX(i, x * 0.25); p.setY(i, y * 0.4 - 0.08); } else if (z < -1) p.setY(i, y * 1.25 + 0.05);
    });
    S.dark.push(hull);
    glass(0, 0.28, -0.1, 0.9, 0.55, 1.7);
    box('lit', 0.22, 0.05, 3.0, 0, 0.24, 0.1, 0.06);
    for (const s of [-1, 1]) {
      box('col', 0.55, 0.36, 2.1, s * 1.05, -0.05, -0.5);
      box('col', 0.08, 0.55, 0.9, s * 1.05, 0.35, -1.2, -0.3);
      box('dark', 0.6, 0.1, 0.6, s * 0.65, -0.02, -0.5);
      box('lit', 0.04, 0.06, 1.6, s * 1.33, -0.02, -0.5);
      jet(s * 1.05, -0.05, -1.56, 0.2);
    }
    eng(0, 0, -1.75, 1);
  }
  for (const k of CRAFT_SLOTS) out[k] = S[k].length ? keepGeo(mergeGeos(S[k])) : null;
  craftCache[id] = out;
  return out;
}

let flameGeo = null, underGeo = null, shieldGeo = null;
function fxGeos() {
  if (flameGeo) return;
  flameGeo = keepGeo(new THREE.ConeGeometry(0.42, 2.4, 8).rotateX(-Math.PI / 2).translate(0, 0, -1.2));
  underGeo = keepGeo(new THREE.PlaneGeometry(5, 6).rotateX(-Math.PI / 2));
  shieldGeo = keepGeo(new THREE.IcosahedronGeometry(2.3, 1));
}

// default fog range per theme (track defs may override with fogNear / fogFar)
const FOG_DEF = { city: [120, 1100], desert: [120, 1100], ice: [120, 1100], void: [120, 1100], coast: [160, 1700], grove: [30, 900], storm: [50, 850] };
// lightning flash envelope: double flash then a short decay (seconds)
const flashAt = (t) => (t < 0 ? 0 : t < 0.06 ? 1 : t < 0.1 ? 0.15 : t < 0.16 ? 0.85 : t < 0.34 ? 0.85 * (1 - (t - 0.16) / 0.18) : 0);

export async function createRenderer(canvas, quality) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: quality === 'high', powerPreference: 'high-performance' });
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(70, 1, 0.3, 5000);
  camera.position.set(0, 30, -60);
  scene.add(camera);         // so camera-attached FX (speed lines, vignette) render
  let composer = null, bloom = null, useBloom = false;
  const R = { renderer, scene, camera };
  const glow = glowTex();
  let world = null;          // per-track group
  let dyn = null;            // per-race group
  let craft = [];            // [{k, g, body, flames, fR, flameMat, shield, under, ring, col, sAcc, bAcc, pt}]
  let tags = [];             // [{k, s, tex}]
  let boxMeshes = [], trapPool = [], boltPool = [];
  let ghost = null, localCraft = 'arc';
  let camH = 0, camShake = 0, fov = 70, time = 0;
  const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
  const tmpV = new THREE.Vector3(), camFwd = new THREE.Vector3();
  let resScale = 1;
  let TH = null;             // per-track theme animation state
  // per-frame temporaries for theme animation (no allocations in the loop)
  const _tm = new THREE.Matrix4(), _tq = new THREE.Quaternion(), _te = new THREE.Euler(0, 0, 0, 'YXZ'), _tp = new THREE.Vector3(), _ts = new THREE.Vector3();

  const WHITE = new THREE.Color(1, 1, 1);
  const TIER_COL = ['#ffffff', '#0a84ff', '#ff9f0a', '#bf5af2'];
  const TIER_C = TIER_COL.map(c => new THREE.Color(c));
  const SPARK_RATE = [34, 48, 66, 92], SPARK_SIZE = [0.75, 0.95, 1.15, 1.4], SPARK_BRIGHT = [1, 1.15, 1.35, 1.65];
  const STORM_C = new THREE.Color('#ffff66'), BOLT_C = new THREE.Color('#22e6ff');
  const celebCol = new THREE.Color('#ffd60a');
  const CONF_C = [celebCol, ...['#ffd60a', '#ff375f', '#30d158', '#0a84ff', '#bf5af2', '#ffffff', '#64d2ff'].map(c => new THREE.Color(c))];
  const FW_C = ['#ffd60a', '#ff375f', '#64d2ff', '#bf5af2', '#30d158'].map(c => new THREE.Color(c));

  // ---------- particles (single Points, per-particle size/gravity/drag/fade) ----------
  const PN = 512;
  const pPos = new Float32Array(PN * 3), pCol = new Float32Array(PN * 3), pBase = new Float32Array(PN * 3), pVel = new Float32Array(PN * 3);
  const pLife = new Float32Array(PN), pFade = new Float32Array(PN), pGrav = new Float32Array(PN), pDrag = new Float32Array(PN);
  const pSize = new Float32Array(PN).fill(1);
  for (let i = 0; i < PN; i++) pPos[i * 3 + 1] = -999;
  let pNext = 0;
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
  pGeo.setAttribute('psize', new THREE.BufferAttribute(pSize, 1));
  const pMat = new THREE.PointsMaterial({
    size: 0.9, map: glow, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  pMat.onBeforeCompile = (sh) => {
    const v = sh.vertexShader;
    if (v.includes('uniform float size;') && v.includes('gl_PointSize = size;')) {
      sh.vertexShader = v.replace('uniform float size;', 'uniform float size;\nattribute float psize;')
        .replace('gl_PointSize = size;', 'gl_PointSize = size * psize;');
    }
  };
  const particles = new THREE.Points(pGeo, pMat);
  particles.frustumCulled = false;
  scene.add(particles);
  const tmpC = new THREE.Color();
  // col: THREE.Color. size/bright multiply the base point size / colour; grav in m/s², drag in 1/s.
  function emit(x, y, z, vx, vy, vz, col, life, size = 1, bright = 1, grav = 9, drag = 0) {
    const i = pNext; pNext = (pNext + 1) % PN;
    const i3 = i * 3;
    pPos[i3] = x; pPos[i3 + 1] = y; pPos[i3 + 2] = z;
    pVel[i3] = vx; pVel[i3 + 1] = vy; pVel[i3 + 2] = vz;
    pBase[i3] = col.r * bright; pBase[i3 + 1] = col.g * bright; pBase[i3 + 2] = col.b * bright;
    pCol[i3] = pBase[i3]; pCol[i3 + 1] = pBase[i3 + 1]; pCol[i3 + 2] = pBase[i3 + 2];
    pLife[i] = life; pFade[i] = life * 0.4; pGrav[i] = grav; pDrag[i] = drag; pSize[i] = size;
  }
  function clearParticles() {
    pLife.fill(0); pCol.fill(0);
    for (let i = 0; i < PN; i++) pPos[i * 3 + 1] = -999;
    pGeo.attributes.position.needsUpdate = true;
    pGeo.attributes.color.needsUpdate = true;
  }

  // ---------- speed lines (camera space) ----------
  const SLN = 64;
  const slPos = new Float32Array(SLN * 6), slColA = new Float32Array(SLN * 6);
  const slZ = new Float32Array(SLN), slCos = new Float32Array(SLN), slSin = new Float32Array(SLN), slR = new Float32Array(SLN);
  const slLen = new Float32Array(SLN), slSpd = new Float32Array(SLN);
  function slSpawn(i, initial) {
    const a = Math.random() * Math.PI * 2;
    slCos[i] = Math.cos(a); slSin[i] = Math.sin(a);
    slR[i] = (3.4 + Math.random() * 3.2) * (slSin[i] < -0.5 ? 1.45 : 1);   // edges of the view; clear of the craft below centre
    slZ[i] = initial ? -(1 + Math.random() * 43) : -(20 + Math.random() * 24);
    slLen[i] = 0.6 + Math.random() * 0.8;
    slSpd[i] = 0.8 + Math.random() * 0.45;
  }
  for (let i = 0; i < SLN; i++) slSpawn(i, true);
  const slGeo = new THREE.BufferGeometry();
  slGeo.setAttribute('position', new THREE.BufferAttribute(slPos, 3));
  slGeo.setAttribute('color', new THREE.BufferAttribute(slColA, 3));
  const slMat = new THREE.LineBasicMaterial({
    vertexColors: true, transparent: true, opacity: 0, depthWrite: false, fog: false, blending: THREE.AdditiveBlending,
  });
  const speedLines = new THREE.LineSegments(slGeo, slMat);
  speedLines.frustumCulled = false; speedLines.renderOrder = 10; speedLines.visible = false;
  camera.add(speedLines);
  let slI = 0, slBoost = 0;

  // ---------- boost vignette (camera space quad just past the near plane) ----------
  const VIG_D = 0.32;
  const vigMat = new THREE.MeshBasicMaterial({
    map: vignetteTex(), transparent: true, opacity: 0, depthTest: false, depthWrite: false, fog: false, blending: THREE.AdditiveBlending,
  });
  const vig = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), vigMat);
  vig.position.z = -VIG_D; vig.renderOrder = 999; vig.frustumCulled = false; vig.visible = false;
  camera.add(vig);
  let vigI = 0;

  // camera event state
  const KICK_T = 0.4;
  let kickT = 0, wasBoost = false, kickFocus = null;
  let winT = 0, winA = 0;
  let celebT = -1, celebCf = 0, celebFw = 0;
  const CONF_T = [0, 0.45], FW_T = [0.25, 0.8, 1.35, 1.9, 2.45];

  const hemi = new THREE.HemisphereLight(0x8fb4ff, 0x1a0830, 1.6);
  scene.add(hemi);
  let hemiBase = 1.6;
  const sun = new THREE.DirectionalLight(0xffffff, 1.4);
  sun.position.set(0.4, 1, 0.3);
  scene.add(sun);
  // per-theme light rig (lightning flashes modulate hemi around hemiBase)
  function setLights(theme) {
    let hs = 0x8fb4ff, hg = 0x1a0830, hi = 1.6, sc = 0xffffff, si = 1.4, sx = 0.4, sy = 1, sz = 0.3;
    if (theme === 'coast') { hs = 0xffb98a; hg = 0x2a1630; hi = 1.5; sc = 0xffb070; si = 1.7; sx = 0.94; sy = 0.35; sz = 0.34; }
    else if (theme === 'grove') { hs = 0x6fe8d0; hg = 0x0c1a12; hi = 1.35; sc = 0xb8a0ff; si = 0.9; }
    else if (theme === 'storm') { hs = 0x8a9ab8; hg = 0x101418; hi = 1.2; sc = 0xc8d4ff; si = 0.8; }
    hemi.color.setHex(hs); hemi.groundColor.setHex(hg); hemi.intensity = hi; hemiBase = hi;
    sun.color.setHex(sc); sun.intensity = si; sun.position.set(sx, sy, sz);
  }

  const basePR = () => Math.min(window.devicePixelRatio || 1, quality === 'high' ? 2 : 1.25);
  const applyPR = () => renderer.setPixelRatio(basePR() * resScale);

  R.setQuality = async (q) => {
    quality = q;
    applyPR();
    useBloom = false;
    if (q === 'high') {
      try {
        if (!composer) {
          const [{ EffectComposer }, { RenderPass }, { UnrealBloomPass }, { OutputPass }] = await Promise.all([
            import('three/addons/postprocessing/EffectComposer.js'),
            import('three/addons/postprocessing/RenderPass.js'),
            import('three/addons/postprocessing/UnrealBloomPass.js'),
            import('three/addons/postprocessing/OutputPass.js'),
          ]);
          composer = new EffectComposer(renderer);
          composer.addPass(new RenderPass(scene, camera));
          bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.42, 0.45, 0.72);
          composer.addPass(bloom);
          composer.addPass(new OutputPass());
        }
        if (R.bloomCfg) { bloom.strength = R.bloomCfg[0]; bloom.threshold = R.bloomCfg[1]; }
        useBloom = true;
      } catch (e) { console.warn('bloom unavailable', e); }
    }
    R.resize();
  };

  R.resize = () => {
    const w = window.innerWidth, h = window.innerHeight;
    if (Math.abs(renderer.getPixelRatio() - basePR() * resScale) > 1e-4) applyPR();
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (composer) { composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h); }
  };
  window.addEventListener('resize', R.resize);
  window.addEventListener('orientationchange', () => setTimeout(R.resize, 250));

  // Adaptive resolution: effective pixel ratio = base(quality) × s, s ∈ [0.5, 1].
  R.setResolutionScale = (s) => {
    s = +s;
    if (!Number.isFinite(s)) s = 1;
    s = Math.min(1, Math.max(0.5, s));
    if (Math.abs(s - resScale) < 0.005) return;
    resScale = s;
    applyPR();
    R.resize();
  };
  R.getResolutionScale = () => resScale;

  function ribbon(track, latA, yA, latB, yB, vScale) {
    const n = track.n, pos = new Float32Array((n + 1) * 6), uv = new Float32Array((n + 1) * 4), idx = [];
    for (let j = 0; j <= n; j++) {
      const i = j % n;
      pos.set([track.px[i] + track.nx[i] * latA, yA, track.pz[i] + track.nz[i] * latA,
        track.px[i] + track.nx[i] * latB, yB, track.pz[i] + track.nz[i] * latB], j * 6);
      uv.set([0, j * track.step / vScale, 1, j * track.step / vScale], j * 4);
      if (j < n) idx.push(j * 2, j * 2 + 1, j * 2 + 2, j * 2 + 1, j * 2 + 3, j * 2 + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(idx);
    return g;
  }

  // Free everything a track group owns (shared glow texture and cached geometry are left alone).
  function disposeWorld(root) {
    root.traverse(o => {
      if (o.geometry && !o.geometry.userData.keep) o.geometry.dispose();
      if (o.isInstancedMesh) o.dispose();
      const m = o.material;
      if (m) {
        if (m.map && m.map !== glow) m.map.dispose();
        if (m.alphaMap && m.alphaMap !== glow) m.alphaMap.dispose();
        m.dispose();
      }
    });
  }

  R.loadTrack = (track) => {
    const def = track.def;
    if (world) { scene.remove(world); disposeWorld(world); }
    world = new THREE.Group();
    scene.add(world);
    const theme = def.theme || 'city';
    TH = { theme };
    const fogC = def.fog != null ? def.fog : 0x0a0a14;
    const fd = FOG_DEF[theme] || FOG_DEF.city;
    scene.fog = new THREE.Fog(fogC, def.fogNear || fd[0], def.fogFar || fd[1]);
    renderer.setClearColor(fogC);
    const A = def.colA || '#22e6ff', B = def.colB || '#ff2bd6';
    R.bloomCfg = def.bloom || [0.42, 0.72];
    if (bloom) { bloom.strength = R.bloomCfg[0]; bloom.threshold = R.bloomCfg[1]; }
    setLights(theme);
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const SN = track.n, TPX = track.px, TPZ = track.pz;
    let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
    for (let i = 0; i < SN; i++) {
      minX = Math.min(minX, TPX[i]); maxX = Math.max(maxX, TPX[i]);
      minZ = Math.min(minZ, TPZ[i]); maxZ = Math.max(maxZ, TPZ[i]);
    }
    const cxT = (minX + maxX) / 2, czT = (minZ + maxZ) / 2;
    const mat = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), po = new THREE.Vector3(), eu = new THREE.Euler(), up = new THREE.Vector3();
    // squared distance to the nearest centreline sample
    const nearD2 = (x, z) => {
      let b = 1e18;
      for (let i = 0; i < SN; i += 3) { const dx = x - TPX[i], dz = z - TPZ[i], d = dx * dx + dz * dz; if (d < b) b = d; }
      return b;
    };
    // random spot whose distance to the course lies in [dMin, dMax] (within bbox ± pad); result in P
    const P = { x: 0, z: 0 };
    const spot = (dMin, dMax, pad) => {
      const lo = dMin * dMin, hi = dMax * dMax;
      for (let t = 0; t < 40; t++) {
        const x = minX - pad + Math.random() * (maxX - minX + 2 * pad), z = minZ - pad + Math.random() * (maxZ - minZ + 2 * pad);
        const d = nearD2(x, z);
        if (d >= lo && d <= hi) { P.x = x; P.z = z; return true; }
      }
      return false;
    };

    // sky dome
    const sky = new THREE.Mesh(new THREE.SphereGeometry(3500, 24, 12), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: {
        top: { value: new THREE.Color(def.skyTop != null ? def.skyTop : 0x04030f) },
        hor: { value: new THREE.Color(def.skyHorizon != null ? def.skyHorizon : 0x5a1a7a) },
        low: { value: new THREE.Color(fogC) },
        flash: { value: 0 },
      },
      vertexShader: 'varying vec3 p; void main(){ p=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: 'varying vec3 p; uniform vec3 top; uniform vec3 hor; uniform vec3 low; uniform float flash; void main(){ float h=clamp(p.y,0.0,1.0); vec3 c=mix(hor,top,pow(h,0.45)); c=mix(low,c,smoothstep(0.0,0.08,p.y)); c=mix(c,vec3(0.72,0.78,0.95),flash); gl_FragColor=vec4(c,1.0); }',
    }));
    sky.renderOrder = -10;
    world.add(sky);
    R.sky = sky;
    // stars
    if (theme !== 'ice' && theme !== 'coast' && theme !== 'storm') {
      const sp = new Float32Array(900 * 3);
      for (let i = 0; i < 900; i++) {
        const a = Math.random() * Math.PI * 2, y = 0.08 + Math.random() * 0.9, r = Math.sqrt(1 - y * y);
        sp.set([Math.cos(a) * r * 3200, y * 3200, Math.sin(a) * r * 3200], i * 3);
      }
      const sg = new THREE.BufferGeometry();
      sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
      world.add(new THREE.Points(sg, new THREE.PointsMaterial({
        color: theme === 'void' ? 0xff9aa8 : theme === 'grove' ? 0xbfffe8 : 0xcfe8ff, size: 2.2, sizeAttenuation: false, fog: false,
        transparent: true, opacity: theme === 'grove' ? 0.5 : 0.8,
      })));
    }
    if (theme === 'void') {
      // giant tilted halo rings instead of a planet
      for (const [r, c, y] of [[760, A, 520], [600, B, 560]]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 10, 6, 120), new THREE.MeshBasicMaterial({ color: c, fog: false }));
        ring.position.set(200, y, 2700); ring.rotation.set(1.15, 0.3, 0);
        world.add(ring);
      }
    } else if (theme === 'ice') {
      // pale daytime sun
      const s = new THREE.Mesh(new THREE.CircleGeometry(260, 40), new THREE.MeshBasicMaterial({ map: glow, color: 0xffffff, fog: false, transparent: true, depthWrite: false }));
      s.position.set(800, 1500, 2600); s.lookAt(0, 0, 0);
      world.add(s);
    }
    // distant planet (city) / setting striped sun (desert)
    if (theme === 'city' || theme === 'desert') {
      const planet = new THREE.Mesh(new THREE.CircleGeometry(theme === 'desert' ? 900 : 520, 48), new THREE.MeshBasicMaterial({
        fog: false, transparent: true, depthWrite: false,
        map: canvasTex(256, 256, (g) => {
          const gr = g.createLinearGradient(0, 0, 0, 256);
          gr.addColorStop(0, A); gr.addColorStop(1, B);
          g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
          g.globalCompositeOperation = 'destination-out';
          for (let y = 120; y < 256; y += 18) g.fillRect(0, y, 256, 3 + (y - 120) * 0.06);
        }),
      }));
      if (theme === 'desert') planet.position.set(300, 250, 3000); else planet.position.set(-900, 420, 2900);
      planet.lookAt(0, 200, 0);
      world.add(planet);
    }

    // ground grid (coast uses land strip + ocean instead)
    if (theme !== 'coast') {
      const gFill = def.ground || (theme === 'grove' ? '#061209' : theme === 'storm' ? '#07090d' : '#05060d');
      const gLine = def.grid || (theme === 'grove' ? '#1f7a55' : theme === 'storm' ? '#2c3a52' : B);
      const gridT = canvasTex(128, 128, (g) => {
        g.fillStyle = gFill; g.fillRect(0, 0, 128, 128);
        g.strokeStyle = gLine; g.globalAlpha = theme === 'ice' ? 0.7 : theme === 'grove' ? 0.35 : 0.55; g.lineWidth = 2; g.strokeRect(0, 0, 128, 128);
      }, true);
      gridT.repeat.set(260, 260); gridT.anisotropy = maxAniso;
      const ground = new THREE.Mesh(new THREE.PlaneGeometry(7000, 7000), new THREE.MeshBasicMaterial({ map: gridT }));
      ground.rotation.x = -Math.PI / 2; ground.position.y = -0.6;
      world.add(ground);
    }

    // road
    const shoulder = (track.wall - track.half) / (2 * track.wall);
    const roadT = canvasTex(512, 256, (g, w, h) => {
      g.fillStyle = '#0a0c16'; g.fillRect(0, 0, w, h);
      const sw = shoulder * w;
      if (theme === 'storm') {
        // wet tarmac: long faint reflection streaks
        for (let i = 0; i < 46; i++) {
          g.globalAlpha = 0.05 + Math.random() * 0.09;
          g.fillStyle = Math.random() < 0.5 ? A : '#9fc4ff';
          g.fillRect(sw + Math.random() * (w - 2 * sw), Math.random() * h, 2 + Math.random() * 3, 30 + Math.random() * 120);
        }
        g.globalAlpha = 1;
      }
      g.fillStyle = '#12091c'; g.fillRect(0, 0, sw, h); g.fillRect(w - sw, 0, sw, h);
      g.strokeStyle = B; g.globalAlpha = 0.35; g.lineWidth = 6;
      for (let y = -64; y < h + 64; y += 32) {
        g.beginPath(); g.moveTo(0, y); g.lineTo(sw, y + 40); g.stroke();
        g.beginPath(); g.moveTo(w, y); g.lineTo(w - sw, y + 40); g.stroke();
      }
      g.globalAlpha = 0.09; g.fillStyle = '#ffffff';
      for (let y = 0; y < h; y += 64) g.fillRect(sw, y, w - 2 * sw, 2);
      g.globalAlpha = 1; g.fillStyle = A;
      g.fillRect(sw - 5, 0, 10, h); g.fillRect(w - sw - 5, 0, 10, h);
      g.fillStyle = '#ffffff'; g.globalAlpha = 0.5;
      g.fillRect(w / 2 - 3, 0, 6, h * 0.45);
      g.globalAlpha = 0.16; g.fillStyle = A;
      g.beginPath(); g.moveTo(w / 2 - 60, 200); g.lineTo(w / 2, 160); g.lineTo(w / 2 + 60, 200); g.lineTo(w / 2 + 60, 215); g.lineTo(w / 2, 175); g.lineTo(w / 2 - 60, 215); g.fill();
    }, true);
    roadT.anisotropy = maxAniso;
    const road = new THREE.Mesh(ribbon(track, -track.wall, 0, track.wall, 0, 24), new THREE.MeshBasicMaterial({ map: roadT, side: THREE.DoubleSide }));
    world.add(road);
    TH.roadMat = road.material;

    // walls
    const wallT = canvasTex(64, 64, (g) => {
      g.fillStyle = '#080a14'; g.fillRect(0, 0, 64, 64);
      g.fillStyle = A; g.fillRect(0, 0, 64, 8);
      g.fillStyle = B; g.fillRect(0, 40, 26, 6);
    }, true);
    const wm = new THREE.MeshBasicMaterial({ map: wallT, side: THREE.DoubleSide });
    world.add(new THREE.Mesh(ribbon(track, -track.wall, 0, -track.wall - 0.4, 1.6, 12), wm));
    world.add(new THREE.Mesh(ribbon(track, track.wall, 0, track.wall + 0.4, 1.6, 12), wm));

    // arches
    const archG = new THREE.TorusGeometry(track.wall + 1.5, 0.45, 6, 28, Math.PI);
    const mA = new THREE.MeshBasicMaterial({ color: A }), mB = new THREE.MeshBasicMaterial({ color: B });
    const NA = 14;
    for (let a = 0; a < NA; a++) {
      const i = Math.floor((a + 0.5) / NA * SN);
      const m = new THREE.Mesh(archG, a % 2 ? mA : mB);
      m.position.set(TPX[i], 0, TPZ[i]);
      m.rotation.y = track.heading[i];
      world.add(m);
    }
    // start gate
    const gate = new THREE.Group();
    const gm = new THREE.MeshBasicMaterial({ color: 0x2a3350 });
    const beam = new THREE.Mesh(new THREE.BoxGeometry(track.wall * 2 + 4, 1.2, 1.2), gm);
    beam.position.y = 11; gate.add(beam);
    for (const s of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(1.2, 11, 1.2), gm);
      p.position.set(s * (track.wall + 1.4), 5.5, 0); gate.add(p);
    }
    const holo = new THREE.Mesh(new THREE.PlaneGeometry(track.wall * 2, 3.2), new THREE.MeshBasicMaterial({
      transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending,
      map: canvasTex(512, 64, (g) => {
        g.fillStyle = A;
        for (let x = 0; x < 512; x += 32) for (let y = 0; y < 64; y += 16) if (((x / 32) + (y / 16)) % 2 === 0) g.fillRect(x, y, 32, 16);
      }),
    }));
    holo.position.y = 8.6; gate.add(holo);
    const line = new THREE.Mesh(new THREE.PlaneGeometry(track.half * 2, 1.6), new THREE.MeshBasicMaterial({ color: 0x9aa6c8 }));
    line.rotation.x = -Math.PI / 2; line.position.y = 0.03; gate.add(line);
    gate.position.set(TPX[0], 0, TPZ[0]);
    gate.rotation.y = track.heading[0];
    world.add(gate);

    // boost pads
    const padT = canvasTex(128, 128, (g) => {
      g.strokeStyle = '#ffc531'; g.lineWidth = 12; g.lineJoin = 'miter';
      for (let y = 20; y < 128; y += 36) { g.beginPath(); g.moveTo(14, y + 30); g.lineTo(64, y); g.lineTo(114, y + 30); g.stroke(); }
    });
    const padM = new THREE.MeshBasicMaterial({ map: padT, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    R.padMat = padM;
    const padG = new THREE.PlaneGeometry(5.5, 7).rotateX(Math.PI / 2);   // +PI/2 keeps the chevrons pointing forward
    for (const p of track.pads) {
      const m = new THREE.Mesh(padG, padM);
      m.rotation.y = p.h;
      m.position.set(p.x, 0.06, p.z);
      world.add(m);
    }

    const HQ = quality === 'high';
    const NB0 = HQ ? 260 : 150;

    if (theme === 'coast') {
      // ---------- SOLAR COAST: land strip along the road, ocean beyond, low sun, offshore turbines and rigs ----------
      const LAND = track.wall + 64;
      const sx = 0.94, sz = 0.342;                 // horizontal direction to the sun
      TH.sunX = sx; TH.sunZ = sz;
      // flat colour, so folds where the strip overlaps itself on tight corners are invisible
      world.add(new THREE.Mesh(ribbon(track, -LAND, -0.4, LAND, -0.4, 24), new THREE.MeshBasicMaterial({ color: def.ground || '#2a1a16', side: THREE.DoubleSide })));
      world.add(new THREE.Mesh(ribbon(track, -LAND - 12, -0.75, LAND + 12, -0.75, 24), new THREE.MeshBasicMaterial({ color: '#a8714c', side: THREE.DoubleSide })));
      // ocean: scrolling streak texture, teal near → orange toward the sun (vertex colours). No depth write: it is the lowest surface.
      const oT = canvasTex(256, 256, (g, w, h) => {
        g.fillStyle = '#9fb8bc'; g.fillRect(0, 0, w, h);
        for (let i = 0; i < 340; i++) {
          const x = Math.random() * w, y = Math.random() * h, l = 8 + Math.random() * 30;
          g.globalAlpha = 0.15 + Math.random() * 0.35;
          g.fillStyle = Math.random() < 0.5 ? '#ffffff' : '#5d7f86';
          g.fillRect(x, y, l, 2); if (x + l > w) g.fillRect(x - w, y, l, 2);
        }
      }, true);
      oT.repeat.set(60, 60); oT.anisotropy = maxAniso;
      const oGeo = new THREE.PlaneGeometry(7000, 7000, 20, 20).rotateX(-Math.PI / 2);
      const op = oGeo.attributes.position, oc = new Float32Array(op.count * 3);
      const deep = new THREE.Color('#0b4250'), warm = new THREE.Color('#ff8a4a');
      for (let i = 0; i < op.count; i++) {
        const x = op.getX(i), z = op.getZ(i), d = Math.hypot(x, z) || 1;
        const tw = Math.max(0, (x * sx + z * sz) / d);
        tmpC.copy(deep).lerp(warm, tw * tw * Math.min(1, d / 2500) * 0.85);
        oc[i * 3] = tmpC.r; oc[i * 3 + 1] = tmpC.g; oc[i * 3 + 2] = tmpC.b;
      }
      oGeo.setAttribute('color', new THREE.BufferAttribute(oc, 3));
      const ocean = new THREE.Mesh(oGeo, new THREE.MeshBasicMaterial({ map: oT, vertexColors: true, depthWrite: false }));
      ocean.position.set(cxT, -2.5, czT); ocean.renderOrder = -5;
      world.add(ocean);
      TH.oceanT = oT;
      // sun: warm disc fading into haze at the bottom + additive halo
      const sunT = canvasTex(256, 256, (g) => {
        const r = g.createRadialGradient(128, 128, 0, 128, 128, 128);
        r.addColorStop(0, 'rgba(255,250,225,1)'); r.addColorStop(0.6, 'rgba(255,205,125,1)');
        r.addColorStop(0.7, 'rgba(255,150,80,0.85)'); r.addColorStop(1, 'rgba(255,120,60,0)');
        g.fillStyle = r; g.fillRect(0, 0, 256, 256);
        g.globalCompositeOperation = 'destination-out';
        for (let y = 140; y < 256; y += 13) { g.globalAlpha = Math.min(1, 0.3 + (y - 140) / 116 * 0.6); g.fillRect(0, y, 256, 3 + (y - 140) * 0.05); }
        const lg = g.createLinearGradient(0, 165, 0, 215);
        lg.addColorStop(0, 'rgba(0,0,0,0)'); lg.addColorStop(1, 'rgba(0,0,0,1)');
        g.globalAlpha = 1; g.fillStyle = lg; g.fillRect(0, 165, 256, 91);
      });
      const sunDisc = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), new THREE.MeshBasicMaterial({ map: sunT, fog: false, transparent: true, depthWrite: false }));
      sunDisc.position.set(cxT + sx * 3000, 160, czT + sz * 3000); sunDisc.lookAt(cxT, 160, czT);
      const halo = new THREE.Mesh(new THREE.PlaneGeometry(3200, 1600), new THREE.MeshBasicMaterial({
        map: glow, color: '#ff7a3a', fog: false, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending,
      }));
      halo.position.set(cxT + sx * 3040, 140, czT + sz * 3040); halo.lookAt(cxT, 140, czT);
      world.add(halo, sunDisc);
      // sun glitter path on the water: follows the camera, always pointing at the sun
      const gT = canvasTex(64, 256, (g, w, h) => {
        g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#fff';
        for (let i = 0; i < 260; i++) {
          const x = Math.random() * w, y = Math.random() * h, l = 2 + Math.random() * 12;
          g.globalAlpha = 0.25 + Math.random() * 0.75;
          g.fillRect(x, y, l, 1.5); if (x + l > w) g.fillRect(x - w, y, l, 1.5);
        }
      }, true);
      gT.repeat.set(3, 16);
      const fT = canvasTex(32, 128, (g, w, h) => {
        const im = g.createImageData(w, h);
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
          const v = y / (h - 1);              // canvas top = end nearest the camera
          const fv = sstep(0, 0.35, v) * (1 - sstep(0.93, 1, v));
          const u = Math.abs(x / (w - 1) - 0.5) * 2;
          const val = Math.round(255 * fv * (1 - u * u) * (0.55 + 0.45 * v));
          const o = (y * w + x) * 4;
          im.data[o] = val; im.data[o + 1] = val; im.data[o + 2] = val; im.data[o + 3] = 255;
        }
        g.putImageData(im, 0, 0);
      });
      const glint = new THREE.Mesh(new THREE.PlaneGeometry(420, 2600).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({
        map: gT, alphaMap: fT, color: '#ffbf7a', transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending,
      }));
      glint.rotation.y = Math.atan2(sx, sz);
      glint.frustumCulled = false;
      world.add(glint);
      TH.glint = glint; TH.glintT = gT;
      // offshore wind turbines (instanced towers + instanced rotors spun in themeTick)
      const towerG = mergeGeos([
        new THREE.CylinderGeometry(0.9, 1.7, 74, 8).translate(0, 37, 0),
        new THREE.CylinderGeometry(4.5, 4.5, 2, 10).translate(0, 1, 0),
        new THREE.BoxGeometry(3.2, 3.4, 9).translate(0, 75, -0.5),
      ]);
      const blade = (b) => {
        const g = new THREE.BoxGeometry(2.4, 32, 0.4);
        const p = g.attributes.position;
        for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setX(i, p.getX(i) * 0.3);
        return g.translate(0, 17, 0).rotateZ(b * Math.PI * 2 / 3);
      };
      const rotorG = mergeGeos([new THREE.SphereGeometry(1.9, 8, 6).scale(1, 1, 1.4), blade(0), blade(1), blade(2)]);
      const tws = [];
      for (let tries = 0; tws.length < (HQ ? 16 : 11) && tries < 200; tries++) {
        if (!spot(LAND + 110, LAND + 700, LAND + 720)) continue;
        let ok = true;
        for (const o of tws) if ((o.x - P.x) ** 2 + (o.z - P.z) ** 2 < 120 * 120) { ok = false; break; }
        if (ok) tws.push({ x: P.x, z: P.z, s: 0.85 + Math.random() * 0.35 });
      }
      const beacons = [];
      if (tws.length) {
        const tMat = new THREE.MeshLambertMaterial({ color: 0xeae3da });
        const towers = new THREE.InstancedMesh(towerG, tMat, tws.length);
        const rotors = new THREE.InstancedMesh(rotorG, tMat, tws.length);
        rotors.frustumCulled = false;
        const n = tws.length;
        const rot = { mesh: rotors, n, x: new Float32Array(n), y: new Float32Array(n), z: new Float32Array(n), yaw: new Float32Array(n), s: new Float32Array(n), ph: new Float32Array(n) };
        for (let i = 0; i < n; i++) {
          const t = tws[i], yaw = Math.atan2(cxT - t.x, czT - t.z) + (Math.random() - 0.5) * 0.3;
          po.set(t.x, -2.5, t.z); q.setFromEuler(eu.set(0, yaw, 0, 'XYZ')); sc.setScalar(t.s);
          mat.compose(po, q, sc); towers.setMatrixAt(i, mat);
          rot.x[i] = t.x + Math.sin(yaw) * 4.4 * t.s; rot.y[i] = -2.5 + 75 * t.s; rot.z[i] = t.z + Math.cos(yaw) * 4.4 * t.s;
          rot.yaw[i] = yaw; rot.s[i] = t.s; rot.ph[i] = Math.random() * Math.PI * 2;
          beacons.push(t.x - Math.sin(yaw) * 0.5 * t.s, -2.5 + 77.2 * t.s, t.z - Math.cos(yaw) * 0.5 * t.s);
        }
        towers.instanceMatrix.needsUpdate = true;
        world.add(towers, rotors);
        TH.rot = rot;
      } else { towerG.dispose(); rotorG.dispose(); }
      // distant rig silhouettes toward the sunset
      const rigParts = [];
      for (const lx of [-14, 14]) for (const lz of [-10, 10]) rigParts.push(new THREE.CylinderGeometry(1.4, 2.0, 26, 6).translate(lx, 13, lz));
      rigParts.push(
        new THREE.BoxGeometry(36, 5, 26).translate(0, 28, 0),
        new THREE.BoxGeometry(14, 9, 12).translate(-8, 35, -4),
        new THREE.CylinderGeometry(0.6, 4.5, 34, 4).translate(10, 47, 4),
        new THREE.BoxGeometry(1.4, 1.4, 30).rotateX(-0.5).translate(-4, 44, 10),
        new THREE.CylinderGeometry(0.6, 0.8, 30, 6).rotateZ(-0.6).translate(-24, 38, -6),
      );
      const rigG = mergeGeos(rigParts);
      const NR = 4, rigs = new THREE.InstancedMesh(rigG, new THREE.MeshBasicMaterial({ color: 0x2a1822, fog: false }), NR);
      const baseA = Math.atan2(sz, sx), Rb = Math.hypot(maxX - minX, maxZ - minZ) / 2;
      for (let r = 0; r < NR; r++) {
        const a = baseA + (r - 1.5) * 0.42 + (Math.random() - 0.5) * 0.15, d = Rb + 520 + Math.random() * 520, s = 1 + Math.random() * 0.4;
        const x = cxT + Math.cos(a) * d, z = czT + Math.sin(a) * d, yaw = Math.random() * Math.PI * 2;
        po.set(x, -2.5, z); q.setFromEuler(eu.set(0, yaw, 0, 'XYZ')); sc.setScalar(s);
        mat.compose(po, q, sc); rigs.setMatrixAt(r, mat);
        const cy = Math.cos(yaw), sy = Math.sin(yaw);
        beacons.push(x + (10 * cy + 4 * sy) * s, -2.5 + 64.5 * s, z + (-10 * sy + 4 * cy) * s);
      }
      rigs.instanceMatrix.needsUpdate = true;
      world.add(rigs);
      if (beacons.length) {
        const bg = new THREE.BufferGeometry();
        bg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(beacons), 3));
        const beacon = new THREE.Points(bg, new THREE.PointsMaterial({
          color: 0xff3b30, size: 5, sizeAttenuation: false, map: glow, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending,
        }));
        beacon.frustumCulled = false;
        world.add(beacon);
        TH.beacon = beacon;
      }
      // palms along the roadside (vertex-coloured trunk + fronds, one instanced draw)
      const pl = [], pc = [], trunkC = new THREE.Color('#4a2e22'), leafC = new THREE.Color('#24452a');
      pl.push(new THREE.CylinderGeometry(0.26, 0.42, 11, 5).translate(0, 5.5, 0).rotateZ(-0.08)); pc.push(trunkC);
      for (let k = 0; k < 7; k++) {
        pl.push(new THREE.BoxGeometry(0.9, 0.1, 5.2).translate(0, 0, 2.5).rotateX(0.5 + (k % 2) * 0.25).rotateY(k * Math.PI * 2 / 7).translate(0.86, 10.9, 0));
        pc.push(leafC);
      }
      const NP = HQ ? 120 : 75, palms = new THREE.InstancedMesh(mergeGeos(pl, pc), new THREE.MeshLambertMaterial({ vertexColors: true }), NP);
      let np = 0;
      for (let t = 0; t < NP * 3 && np < NP; t++) {
        if (!spot(track.wall + 9, LAND - 3, LAND)) continue;
        po.set(P.x, -0.4, P.z); q.setFromEuler(eu.set(0, Math.random() * Math.PI * 2, 0, 'XYZ')); sc.setScalar(0.8 + Math.random() * 0.55);
        mat.compose(po, q, sc); palms.setMatrixAt(np++, mat);
      }
      palms.count = np; palms.instanceMatrix.needsUpdate = true;
      world.add(palms);
      // low seaside villas with warm windows
      const vT = canvasTex(64, 64, (g) => {
        g.fillStyle = '#2a1c1e'; g.fillRect(0, 0, 64, 64);
        for (let y = 8; y < 64; y += 14) for (let x = 4; x < 60; x += 12) {
          if (Math.random() < 0.55) { g.fillStyle = Math.random() < 0.6 ? '#ffcf87' : '#ff8f5a'; g.globalAlpha = 0.55 + Math.random() * 0.45; g.fillRect(x, y, 7, 6); }
        }
        g.globalAlpha = 1; g.fillStyle = '#f2d7b8'; g.fillRect(0, 0, 64, 3);
      }, true);
      const NV = HQ ? 46 : 30, villas = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ map: vT }), NV);
      let nv = 0;
      for (let t = 0; t < NV * 3 && nv < NV; t++) {
        if (!spot(track.wall + 24, LAND - 9, LAND)) continue;
        po.set(P.x, -0.4, P.z); q.setFromEuler(eu.set(0, Math.random() * Math.PI * 2, 0, 'XYZ'));
        sc.set(8 + Math.random() * 8, 5 + Math.random() * 10, 8 + Math.random() * 6);
        mat.compose(po, q, sc); villas.setMatrixAt(nv, mat);
        tmpC.setHSL(0.06 + Math.random() * 0.05, 0.3, 0.75 + Math.random() * 0.25); villas.setColorAt(nv, tmpC);
        nv++;
      }
      villas.count = nv; villas.instanceMatrix.needsUpdate = true;
      if (villas.instanceColor) villas.instanceColor.needsUpdate = true;
      world.add(villas);
    } else if (theme === 'grove') {
      // ---------- BIOLUME GROVE: giant glowing mushroom trees + drifting spores ----------
      const NM = HQ ? 150 : 95, NS = HQ ? 90 : 60, NT = NM + NS;
      const trunkG = new THREE.CylinderGeometry(0.3, 0.55, 1, 7).translate(0, 0.5, 0);
      const capG = mergeGeos([
        new THREE.SphereGeometry(1, 12, 5, 0, Math.PI * 2, 0, Math.PI * 0.5).scale(1, 0.42, 1),
        new THREE.CircleGeometry(1, 12).rotateX(Math.PI / 2),
      ]);
      const trunks = new THREE.InstancedMesh(trunkG, new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x0b0716 }), NT);
      const caps = new THREE.InstancedMesh(capG, new THREE.MeshBasicMaterial({ color: 0xffffff }), NT);
      const CAP_C = ['#19ffd1', '#9dff3a', '#b45cff', '#3fd8ff', '#ff5ce1'].map(c => new THREE.Color(c));
      let nt = 0;
      for (let t = 0; t < NT * 3 && nt < NT; t++) {
        const big = nt < NM;
        const rr = Math.random();
        const h = big ? 16 + rr * rr * 50 : 2 + rr * 5;
        const cr = big ? 6 + Math.random() * 10 + h * 0.12 : 1.2 + Math.random() * 2.2;
        if (!(big ? spot(track.wall + 8 + cr, 1e5, 320) : spot(track.wall + 3 + cr, track.wall + 30, 40))) continue;
        const tw = big ? 1.2 + h * 0.04 : 0.35 + h * 0.06;
        q.setFromEuler(eu.set((Math.random() - 0.5) * 0.2, Math.random() * Math.PI * 2, (Math.random() - 0.5) * 0.2, 'XYZ'));
        po.set(P.x, -0.6, P.z); sc.set(tw, h, tw);
        mat.compose(po, q, sc); trunks.setMatrixAt(nt, mat);
        tmpC.setHSL(0.72 + Math.random() * 0.12, 0.35, 0.12 + Math.random() * 0.08); trunks.setColorAt(nt, tmpC);
        up.set(0, h, 0).applyQuaternion(q).add(po);
        sc.set(cr, cr * (0.75 + Math.random() * 0.5), cr);
        mat.compose(up, q, sc); caps.setMatrixAt(nt, mat);
        tmpC.copy(CAP_C[(Math.random() * CAP_C.length) | 0]).multiplyScalar(big ? 0.85 + Math.random() * 0.3 : 1.1); caps.setColorAt(nt, tmpC);
        nt++;
      }
      trunks.count = nt; caps.count = nt;
      trunks.instanceMatrix.needsUpdate = true; caps.instanceMatrix.needsUpdate = true;
      if (trunks.instanceColor) trunks.instanceColor.needsUpdate = true;
      if (caps.instanceColor) caps.instanceColor.needsUpdate = true;
      world.add(trunks, caps);
      // spores: one Points cloud wrapped around the camera
      const SPN = HQ ? 360 : 220, SPR = 45;
      const spPos = new Float32Array(SPN * 3), spCol = new Float32Array(SPN * 3), spPh = new Float32Array(SPN);
      const cp = camera.position;
      for (let i = 0; i < SPN; i++) {
        spPos[i * 3] = cp.x + (Math.random() * 2 - 1) * SPR;
        spPos[i * 3 + 1] = 0.3 + Math.random() * 25;
        spPos[i * 3 + 2] = cp.z + (Math.random() * 2 - 1) * SPR;
        spPh[i] = Math.random() * Math.PI * 2;
        const c = CAP_C[(Math.random() * 3) | 0];
        spCol[i * 3] = c.r; spCol[i * 3 + 1] = c.g; spCol[i * 3 + 2] = c.b;
      }
      const spGeo = new THREE.BufferGeometry();
      spGeo.setAttribute('position', new THREE.BufferAttribute(spPos, 3));
      spGeo.setAttribute('color', new THREE.BufferAttribute(spCol, 3));
      const spores = new THREE.Points(spGeo, new THREE.PointsMaterial({
        size: 1.1, map: glow, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      }));
      spores.frustumCulled = false;
      world.add(spores);
      TH.spores = { pos: spPos, ph: spPh, n: SPN, r: SPR, geo: spGeo };
    } else {
      // ---------- generic scatter: city towers / desert mesas / ice crystals / void monoliths / storm industry ----------
      const NB = theme === 'storm' ? Math.round(NB0 * 0.55) : NB0;
      let bg, smat;
      if (theme === 'desert') {
        bg = new THREE.CylinderGeometry(0.42, 0.5, 1, 7).translate(0, 0.5, 0);
        smat = new THREE.MeshLambertMaterial({ flatShading: true });
      } else if (theme === 'ice') {
        bg = new THREE.OctahedronGeometry(0.5, 0).translate(0, 0.18, 0);
        smat = new THREE.MeshPhongMaterial({ flatShading: true, shininess: 90, specular: 0xffffff, transparent: true, opacity: 0.88 });
      } else if (theme === 'void') {
        bg = new THREE.BoxGeometry(1, 1, 1);
        smat = new THREE.MeshBasicMaterial({
          map: canvasTex(32, 128, (g) => {
            g.fillStyle = '#050006'; g.fillRect(0, 0, 32, 128);
            g.fillStyle = A; g.fillRect(0, 0, 32, 3); g.fillRect(0, 125, 32, 3); g.fillRect(0, 0, 2, 128); g.fillRect(30, 0, 2, 128);
            g.globalAlpha = 0.5; g.fillRect(14, 20, 4, 88);
          }),
        });
      } else if (theme === 'storm') {
        bg = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
        smat = new THREE.MeshBasicMaterial({
          map: canvasTex(64, 128, (g) => {
            g.fillStyle = '#0b0d12'; g.fillRect(0, 0, 64, 128);
            g.fillStyle = '#1a1f28';
            for (let y = 0; y < 128; y += 24) g.fillRect(0, y, 64, 3);
            for (let y = 6; y < 128; y += 12) for (let x = 4; x < 64; x += 10) {
              const r = Math.random();
              if (r < 0.1) { g.fillStyle = r < 0.04 ? '#ffb347' : '#9fc4ff'; g.globalAlpha = 0.4 + Math.random() * 0.5; g.fillRect(x, y, 5, 3); g.globalAlpha = 1; }
            }
          }, true),
        });
      } else {
        bg = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
        smat = new THREE.MeshBasicMaterial({
          map: canvasTex(64, 128, (g) => {
            g.fillStyle = '#070912'; g.fillRect(0, 0, 64, 128);
            for (let y = 4; y < 128; y += 8) for (let x = 4; x < 64; x += 8) {
              const r = Math.random();
              if (r < 0.45) { g.fillStyle = r < 0.15 ? '#ffffff' : r < 0.3 ? A : B; g.globalAlpha = 0.25 + Math.random() * 0.6; g.fillRect(x, y, 4, 3); }
            }
          }, true),
        });
      }
      const city = new THREE.InstancedMesh(bg, smat, NB);
      const clear = (track.wall + 22) ** 2;
      let placed = 0, tries = 0;
      while (placed < NB && tries++ < NB * 30) {
        const x = minX - 320 + Math.random() * (maxX - minX + 640), z = minZ - 320 + Math.random() * (maxZ - minZ + 640);
        const w = 14 + Math.random() * 26, d = 14 + Math.random() * 26;
        let ok = true;
        const lim = clear + (w * w + d * d) / 4 + 2 * Math.sqrt(clear) * Math.hypot(w, d) / 2;
        for (let i = 0; i < SN; i += 4) {
          const dx = x - TPX[i], dz = z - TPZ[i];
          if (dx * dx + dz * dz < lim) { ok = false; break; }
        }
        if (!ok) continue;
        const rr = Math.random();
        if (theme === 'desert') {
          po.set(x, -0.6, z); sc.set(w * 1.6, 8 + rr * rr * 70, d * 1.6); q.setFromEuler(eu.set(0, rr * 6, 0, 'XYZ'));
          tmpC.setHSL(0.02 + Math.random() * 0.06, 0.55, 0.22 + Math.random() * 0.2);
        } else if (theme === 'ice') {
          po.set(x, -0.6, z); sc.set(w * 0.7, 20 + rr * rr * 160, d * 0.7); q.setFromEuler(eu.set((Math.random() - 0.5) * 0.5, rr * 6, (Math.random() - 0.5) * 0.5, 'XYZ'));
          tmpC.setHSL(0.53 + Math.random() * 0.1, 0.6, 0.62 + Math.random() * 0.25);
        } else if (theme === 'void') {
          const h = 30 + rr * 120;
          po.set(x, 20 + Math.random() * 90 + h / 2, z); sc.set(w * 0.35, h, d * 0.35); q.setFromEuler(eu.set((Math.random() - 0.5) * 0.6, rr * 6, (Math.random() - 0.5) * 0.6, 'XYZ'));
          tmpC.setHSL(0.95 + Math.random() * 0.1, 0.4, 0.5 + Math.random() * 0.4);
        } else if (theme === 'storm') {
          po.set(x, -0.6, z); sc.set(w, 10 + rr * rr * 70, d); q.setFromEuler(eu.set(0, rr * 6, 0, 'XYZ'));
          tmpC.setHSL(0.58 + Math.random() * 0.06, 0.15, 0.45 + Math.random() * 0.35);
        } else {
          po.set(x, -0.6, z); sc.set(w, 18 + rr * Math.random() * 190, d); q.identity();
          tmpC.setHSL(0.6 + Math.random() * 0.25, 0.5, 0.45 + Math.random() * 0.4);
        }
        mat.compose(po, q, sc);
        city.setMatrixAt(placed, mat);
        city.setColorAt(placed, tmpC);
        placed++;
      }
      city.count = placed;
      city.instanceMatrix.needsUpdate = true;
      if (city.instanceColor) city.instanceColor.needsUpdate = true;
      world.add(city);
    }

    if (theme === 'storm') {
      // ---------- TEMPEST GRID: transmission towers + wires, cloud ceiling, rain, lightning ----------
      const tp = [];
      for (const lx of [-1, 1]) for (const lz of [-1, 1]) tp.push(xf(new THREE.BoxGeometry(0.5, 40.2, 0.5), lx * 2.0, 20, lz * 1.4, -lz * 0.044, 0, lx * 0.06));
      for (const y of [10, 22]) {
        const hw = 3.2 - 0.06 * y, hz = 2.2 - 0.04 * y;
        tp.push(new THREE.BoxGeometry(hw * 2, 0.3, 0.3).translate(0, y, hz), new THREE.BoxGeometry(hw * 2, 0.3, 0.3).translate(0, y, -hz),
          new THREE.BoxGeometry(0.3, 0.3, hz * 2).translate(hw, y, 0), new THREE.BoxGeometry(0.3, 0.3, hz * 2).translate(-hw, y, 0));
      }
      tp.push(new THREE.BoxGeometry(18, 0.7, 0.9).translate(0, 30, 0), new THREE.BoxGeometry(13, 0.7, 0.9).translate(0, 36, 0),
        new THREE.BoxGeometry(0.35, 5, 0.35).translate(0, 42.5, 0));
      for (const s of [-1, 1]) {
        tp.push(new THREE.BoxGeometry(0.25, 2.2, 0.25).translate(s * 8.6, 28.8, 0), new THREE.BoxGeometry(0.25, 2.2, 0.25).translate(s * 6.2, 34.8, 0));
      }
      const towerG = mergeGeos(tp);
      const TL = track.wall + 16, GAP = 70, minD2 = (track.wall + 12) ** 2;
      const towers = [], links = [];
      for (const side of [-1, 1]) {
        let prev = null;
        for (let s = side > 0 ? 0 : GAP / 2; s < track.len - GAP * 0.5; s += GAP) {
          const i = Math.floor(s / track.step) % SN;
          const x = TPX[i] + track.nx[i] * side * TL, z = TPZ[i] + track.nz[i] * side * TL;
          if (nearD2(x, z) < minD2) { prev = null; continue; }
          const tw = { x, z, h: track.heading[i] };
          towers.push(tw);
          if (prev && Math.hypot(x - prev.x, z - prev.z) < GAP * 1.6) links.push(prev, tw);
          prev = tw;
        }
      }
      const beacons = [];
      if (towers.length) {
        const tim = new THREE.InstancedMesh(towerG, new THREE.MeshLambertMaterial({ color: 0x3a4250 }), towers.length);
        for (let i = 0; i < towers.length; i++) {
          const t = towers[i];
          po.set(t.x, -0.6, t.z); q.setFromEuler(eu.set(0, t.h, 0, 'XYZ')); sc.set(1, 1, 1);
          mat.compose(po, q, sc); tim.setMatrixAt(i, mat);
          beacons.push(t.x, 44.6, t.z);
        }
        tim.instanceMatrix.needsUpdate = true;
        world.add(tim);
      } else towerG.dispose();
      if (links.length) {
        // sagging wires between neighbouring towers (local x = track normal under rotation.y = heading)
        const WS = 6, ATT = [-8.6, 27.1, 8.6, 27.1, -6.2, 33.1, 6.2, 33.1];
        const wp = new Float32Array((links.length / 2) * 4 * WS * 6);
        let o = 0;
        for (let w = 0; w < links.length; w += 2) {
          const a = links[w], b = links[w + 1];
          const ca = Math.cos(a.h), sa = Math.sin(a.h), cb = Math.cos(b.h), sb = Math.sin(b.h);
          for (let k = 0; k < 8; k += 2) {
            const lx = ATT[k], ly = ATT[k + 1];
            const ax = a.x + lx * ca, az = a.z - lx * sa, bx = b.x + lx * cb, bz = b.z - lx * sb;
            for (let j = 0; j < WS; j++) {
              for (let e = 0; e < 2; e++) {
                const t = (j + e) / WS;
                wp[o++] = ax + (bx - ax) * t; wp[o++] = ly - 12 * t * (1 - t); wp[o++] = az + (bz - az) * t;
              }
            }
          }
        }
        const wg = new THREE.BufferGeometry();
        wg.setAttribute('position', new THREE.BufferAttribute(wp, 3));
        world.add(new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: 0x55606e })));
      }
      if (beacons.length) {
        const bg = new THREE.BufferGeometry();
        bg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(beacons), 3));
        const beacon = new THREE.Points(bg, new THREE.PointsMaterial({
          color: 0xff3b30, size: 4, sizeAttenuation: false, map: glow, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending,
        }));
        beacon.frustumCulled = false;
        world.add(beacon);
        TH.beacon = beacon;
      }
      // heavy cloud ceiling (opaque, fogged into the horizon)
      const cT = canvasTex(256, 256, (g, w, h) => {
        g.fillStyle = '#20252e'; g.fillRect(0, 0, w, h);
        for (let i = 0; i < 150; i++) {
          const x = Math.random() * w, y = Math.random() * h, r = 14 + Math.random() * 46, dark = Math.random() < 0.55;
          for (let ox = -w; ox <= w; ox += w) for (let oy = -h; oy <= h; oy += h) {
            const bx = x + ox, by = y + oy;
            if (bx + r < 0 || bx - r > w || by + r < 0 || by - r > h) continue;
            const gr = g.createRadialGradient(bx, by, 0, bx, by, r);
            gr.addColorStop(0, dark ? 'rgba(6,8,12,0.55)' : 'rgba(86,96,114,0.45)');
            gr.addColorStop(1, dark ? 'rgba(6,8,12,0)' : 'rgba(86,96,114,0)');
            g.fillStyle = gr; g.fillRect(bx - r, by - r, r * 2, r * 2);
          }
        }
      }, true);
      cT.repeat.set(8, 8);
      const cloudMat = new THREE.MeshBasicMaterial({ map: cT });
      const clouds = new THREE.Mesh(new THREE.PlaneGeometry(7000, 7000).rotateX(Math.PI / 2), cloudMat);
      clouds.position.set(cxT, 240, czT);
      world.add(clouds);
      TH.cloudT = cT;
      // rain: line streaks wrapped around the camera
      const RN = HQ ? 700 : 420, RR = 28;
      const rPos = new Float32Array(RN * 6), rSpd = new Float32Array(RN);
      const cp = camera.position;
      for (let i = 0; i < RN; i++) {
        rSpd[i] = 0.8 + Math.random() * 0.4;
        const o = i * 6;
        rPos[o] = cp.x + (Math.random() * 2 - 1) * RR; rPos[o + 1] = Math.random() * 24; rPos[o + 2] = cp.z + (Math.random() * 2 - 1) * RR;
        rPos[o + 3] = rPos[o]; rPos[o + 4] = rPos[o + 1] + 1; rPos[o + 5] = rPos[o + 2];
      }
      const rGeo = new THREE.BufferGeometry();
      rGeo.setAttribute('position', new THREE.BufferAttribute(rPos, 3));
      const rMat = new THREE.LineBasicMaterial({ color: 0xa8bcd8, transparent: true, opacity: 0.4, depthWrite: false });
      const rain = new THREE.LineSegments(rGeo, rMat);
      rain.frustumCulled = false;
      world.add(rain);
      TH.rain = { pos: rPos, spd: rSpd, n: RN, r: RR, geo: rGeo, mat: rMat };
      // lightning bolt: camera-facing jagged ribbon, rebuilt into the same buffer each strike
      const BN = 14;
      const boltPos = new Float32Array((BN + 1) * 6), bIdx = [];
      for (let j = 0; j < BN; j++) { const a = j * 2; bIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      const boltGeo = new THREE.BufferGeometry();
      boltGeo.setAttribute('position', new THREE.BufferAttribute(boltPos, 3));
      boltGeo.setIndex(bIdx);
      const boltMat = new THREE.MeshBasicMaterial({
        color: 0xdfe8ff, transparent: true, opacity: 0, depthWrite: false, fog: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      });
      const bolt = new THREE.Mesh(boltGeo, boltMat);
      bolt.frustumCulled = false; bolt.visible = false;
      world.add(bolt);
      TH.storm = {
        next: 2 + Math.random() * 3, t: -1, f: 0, amp: 1, bn: BN, bolt, boltGeo, boltPos, boltMat, cloudMat,
        fogBase: new THREE.Color(fogC), fogFlash: new THREE.Color(0x9aa6c8),
      };
    }

    R.track = track;
    if (show.active) placeShowcase();
  };

  // ---------- theme animation (runs from update() and orbit(); no allocations) ----------
  function strike(L) {
    const cp = camera.position;
    camera.getWorldDirection(camFwd);
    let fx = camFwd.x, fz = camFwd.z;
    const fl = Math.hypot(fx, fz) || 1; fx /= fl; fz /= fl;
    const a = (Math.random() - 0.5) * 1.3, ca = Math.cos(a), sa = Math.sin(a);
    const dx = fx * ca - fz * sa, dz = fx * sa + fz * ca;
    const dist = 420 + Math.random() * 480;
    const bx = cp.x + dx * dist, bz = cp.z + dz * dist, qx = -dz, qz = dx;
    const bp = L.boltPos, BN = L.bn;
    let off = 0;
    for (let j = 0; j <= BN; j++) {
      const y = 430 * (1 - j / BN);
      if (j > 0) off += (Math.random() - 0.5) * 46;
      const w = 4.5 * (1 - 0.6 * j / BN), x = bx + qx * off, z = bz + qz * off, o = j * 6;
      bp[o] = x - qx * w; bp[o + 1] = y; bp[o + 2] = z - qz * w;
      bp[o + 3] = x + qx * w; bp[o + 4] = y; bp[o + 5] = z + qz * w;
    }
    L.boltGeo.attributes.position.needsUpdate = true;
  }

  function themeTick(dt) {
    const T = TH;
    if (!T) return;
    const cp = camera.position;
    if (T.rot) {
      const Rt = T.rot;
      for (let i = 0; i < Rt.n; i++) {
        _te.set(0, Rt.yaw[i], time * 0.9 + Rt.ph[i], 'YXZ');
        _tq.setFromEuler(_te);
        _tp.set(Rt.x[i], Rt.y[i], Rt.z[i]); _ts.setScalar(Rt.s[i]);
        _tm.compose(_tp, _tq, _ts);
        Rt.mesh.setMatrixAt(i, _tm);
      }
      Rt.mesh.instanceMatrix.needsUpdate = true;
    }
    if (T.oceanT) {
      T.oceanT.offset.x = (T.oceanT.offset.x + dt * 0.0035) % 1;
      T.oceanT.offset.y = (T.oceanT.offset.y + dt * 0.0015) % 1;
    }
    if (T.glint) {
      T.glint.position.set(cp.x + T.sunX * 1450, -2.2, cp.z + T.sunZ * 1450);
      T.glintT.offset.y = (T.glintT.offset.y + dt * 0.05) % 1;
      T.glintT.offset.x = Math.sin(time * 0.4) * 0.05;
    }
    if (T.beacon) T.beacon.material.opacity = Math.sin(time * 2.4) > 0.3 ? 1 : 0.12;
    if (T.spores) {
      const S = T.spores, sp = S.pos, r = S.r, r2 = r * 2;
      for (let i = 0; i < S.n; i++) {
        const o = i * 3, ph = S.ph[i];
        let x = sp[o] + Math.sin(time * 0.7 + ph) * 0.5 * dt;
        let y = sp[o + 1] + (0.3 + 0.25 * Math.sin(ph * 3.1)) * dt;
        let z = sp[o + 2] + Math.cos(time * 0.55 + ph * 1.7) * 0.5 * dt;
        if (y > 26) y -= 25.5;
        x = cp.x + ((((x - cp.x + r) % r2) + r2) % r2) - r;
        z = cp.z + ((((z - cp.z + r) % r2) + r2) % r2) - r;
        sp[o] = x; sp[o + 1] = y; sp[o + 2] = z;
      }
      S.geo.attributes.position.needsUpdate = true;
    }
    if (T.rain) {
      const Rn = T.rain, rp = Rn.pos, r = Rn.r, r2 = r * 2;
      const fall = 30 * dt, wx = 2.5 * dt, wz = 1.2 * dt;
      for (let i = 0; i < Rn.n; i++) {
        const o = i * 6, s = Rn.spd[i];
        let x = rp[o] + wx * s, y = rp[o + 1] - fall * s, z = rp[o + 2] + wz * s;
        if (y < 0) y = cp.y + 12 + Math.random() * 10;
        x = cp.x + ((((x - cp.x + r) % r2) + r2) % r2) - r;
        z = cp.z + ((((z - cp.z + r) % r2) + r2) % r2) - r;
        rp[o] = x; rp[o + 1] = y; rp[o + 2] = z;
        rp[o + 3] = x - 0.08 * s; rp[o + 4] = y + 1.1 * s; rp[o + 5] = z - 0.04 * s;
      }
      Rn.geo.attributes.position.needsUpdate = true;
    }
    if (T.cloudT) T.cloudT.offset.x = (T.cloudT.offset.x + dt * 0.0025) % 1;
    if (T.storm) {
      const L = T.storm;
      L.next -= dt;
      if (L.next <= 0) { L.next = 4 + Math.random() * 5; L.t = 0; L.amp = 0.75 + Math.random() * 0.25; strike(L); }
      let f = 0;
      if (L.t >= 0) { f = flashAt(L.t) * L.amp; L.t += dt; if (L.t > 0.4) L.t = -1; }
      if (f > 0 || L.f > 0) {
        hemi.intensity = hemiBase + f * 2.6;
        if (R.sky) R.sky.material.uniforms.flash.value = f * 0.55;
        if (scene.fog) scene.fog.color.copy(L.fogBase).lerp(L.fogFlash, f * 0.55);
        L.cloudMat.color.setScalar(1 + f * 2.2);
        if (T.roadMat) T.roadMat.color.setScalar(1 + f * 0.6);
        if (T.rain) T.rain.mat.opacity = 0.4 + f * 0.45;
        L.boltMat.opacity = f;
        L.bolt.visible = f > 0.03;
        L.f = f;
      }
    }
  }

  // ---------- craft ----------
  function buildCraft(color, craftId) {
    const cd = craftDef(craftId);
    fxGeos();
    const g = new THREE.Group(), body = new THREE.Group();
    g.add(body);
    const mats = {
      dark: new THREE.MeshPhongMaterial({ color: 0x232a3f, specular: 0x99bbff, shininess: 80, flatShading: true }),
      col: new THREE.MeshPhongMaterial({ color, emissive: color, emissiveIntensity: 0.35, flatShading: true }),
      lit: new THREE.MeshBasicMaterial({ color }),
      glass: new THREE.MeshPhongMaterial({ color: 0x0a1020, specular: 0xffffff, shininess: 120 }),
      jet: new THREE.MeshBasicMaterial({ color: 0xffffff }),
    };
    for (const s of CRAFT_SLOTS) if (cd[s]) body.add(new THREE.Mesh(cd[s], mats[s]));
    let ring = null, ringY = 0;
    if (cd.ring) {
      ring = new THREE.Mesh(cd.ring, mats.lit);
      ring.position.set(cd.ringPos[0], cd.ringPos[1], cd.ringPos[2]);
      ring.rotation.x = cd.ringRx;
      ringY = cd.ringPos[1];
      body.add(ring);
    }
    const flameMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false });
    const flames = [], fR = [];
    for (const e of cd.engines) {
      const f = new THREE.Mesh(flameGeo, flameMat);
      f.position.set(e[0], e[1], e[2]);
      f.scale.setScalar(e[3]);
      body.add(f);
      flames.push(f); fR.push(e[3]);
    }
    const under = new THREE.Mesh(underGeo,
      new THREE.MeshBasicMaterial({ map: glow, color, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
    under.position.y = -0.5; under.scale.set(cd.under[0], 1, cd.under[1]);
    g.add(under);
    const shield = new THREE.Mesh(shieldGeo,
      new THREE.MeshBasicMaterial({ color: 0x66f0ff, wireframe: true, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
    shield.visible = false; g.add(shield);
    return { g, body, flame: flames[0], flames, fR, flameMat, shield, under, ring, ringY };
  }

  // Dispose a subtree's GPU resources (shared textures like `glow` and cached craft geometry are left alone).
  function disposeTree(root) {
    root.traverse(o => {
      if (o.geometry && !o.isSprite && !o.geometry.userData.keep) o.geometry.dispose();   // Sprite geometry is shared by three.js
      if (o.material) o.material.dispose();
    });
  }

  function resetFx() {
    slI = 0; slBoost = 0; speedLines.visible = false; slMat.opacity = 0;
    vigI = 0; vig.visible = false; vigMat.opacity = 0;
    kickT = 0; wasBoost = false; kickFocus = null;
    winT = 0; celebT = -1;
  }

  // Remove and dispose everything created by setRace / setGhost.
  function cleanupRace() {
    if (dyn) { scene.remove(dyn); disposeTree(dyn); dyn = null; }
    for (const t of tags) t.tex.dispose();
    tags = []; craft = []; boxMeshes = []; trapPool = []; boltPool = []; ghost = null;
    clearParticles();
    resetFx();
  }

  // ---------- garage showcase ----------
  const show = { active: false, id: null, color: null, c: null, spin: -0.9, pop: 1, h: 0 };
  let showRoot = null, showRingMat = null, showSpotMat = null;
  function ensureShowRoot() {
    if (showRoot) return;
    showRoot = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(2.9, 3.1, 0.14, 48),
      new THREE.MeshPhongMaterial({ color: 0x141a2a, specular: 0x6688cc, shininess: 60 }));
    base.position.y = 0.07;
    showRingMat = new THREE.MeshBasicMaterial({ color: 0x22e6ff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(new THREE.RingGeometry(2.55, 2.8, 64).rotateX(-Math.PI / 2), showRingMat);
    ring.position.y = 0.15;
    const ring2 = new THREE.Mesh(new THREE.RingGeometry(1.6, 1.68, 48).rotateX(-Math.PI / 2), showRingMat);
    ring2.position.y = 0.15;
    showSpotMat = new THREE.MeshBasicMaterial({ map: glow, color: 0x22e6ff, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false });
    const spot = new THREE.Mesh(new THREE.PlaneGeometry(8, 8).rotateX(-Math.PI / 2), showSpotMat);
    spot.position.y = 0.16;
    showRoot.add(base, ring, ring2, spot);
  }
  function placeShowcase() {
    const t = R.track;
    if (!t || !showRoot) return;
    const i = Math.min(t.n - 1, Math.round(24 / t.step));
    showRoot.position.set(t.px[i], 0, t.pz[i]);
    show.h = t.heading[i];
  }
  // Shift the projection so the subject sits centred in the left ~55% of the screen.
  function setShowView(on) {
    const v = camera.view;
    if (on) {
      const w = window.innerWidth || 1, h = window.innerHeight || 1;
      if (!v || !v.enabled || v.fullWidth !== w || v.fullHeight !== h) camera.setViewOffset(w, h, w * 0.225, 0, w, h);
    } else if (v && v.enabled) camera.clearViewOffset();
  }
  function endShowcase() {
    if (show.c) { showRoot.remove(show.c.g); disposeTree(show.c.g); show.c = null; }
    if (showRoot && showRoot.parent) showRoot.parent.remove(showRoot);
    show.active = false; show.id = null; show.color = null;
    setShowView(false);
  }
  R.showcase = (craftId, color) => {
    if (craftId == null) { endShowcase(); return; }
    const id = craftKey(craftId);
    const col = color == null ? '#22e6ff' : color;
    ensureShowRoot();
    if (!show.c || show.id !== id || show.color !== col) {
      if (show.c) { showRoot.remove(show.c.g); disposeTree(show.c.g); }
      const c = buildCraft(col, id);
      c.col = new THREE.Color(col);
      show.c = c; show.id = id; show.color = col; show.pop = 0;
      showRoot.add(c.g);
      showRingMat.color.copy(c.col);
      showSpotMat.color.copy(c.col);
    }
    if (!show.active) { show.active = true; show.spin = -0.9; }
    if (!showRoot.parent) scene.add(showRoot);
    showRoot.visible = true;
    placeShowcase();
  };
  function tickShowcase(dt) {
    const c = show.c;
    show.spin += 0.5 * dt;
    show.pop = Math.min(1, show.pop + dt / 0.25);
    showRoot.visible = true;
    c.g.scale.setScalar(0.85 + 0.15 * smooth01(show.pop));
    c.g.position.set(0, 1.05 + Math.sin(time * 2) * 0.08, 0);
    c.g.rotation.y = show.h + show.spin;
    c.body.rotation.set(0, 0, Math.sin(time * 1.3) * 0.035, 'YXZ');
    const fl = 0.4 + Math.sin(time * 23) * 0.04 + Math.random() * 0.05;
    for (let f = 0; f < c.flames.length; f++) { const r = c.fR[f]; c.flames[f].scale.set(r, r, fl * r); }
    c.flameMat.color.copy(c.col);
    if (c.ring) c.ring.position.y = c.ringY + Math.sin(time * 2.6) * 0.05;
    c.under.material.opacity = 0.5 + Math.sin(time * 2) * 0.08;
    showRingMat.opacity = 0.65 + 0.25 * Math.sin(time * 2.2);
    const px = showRoot.position.x, pz = showRoot.position.z, a = show.h + 0.55 + Math.sin(time * 0.21) * 0.1;
    // ~7.2 m on wide landscape phones; back off on narrower screens so the craft fits the left 55%
    const dist = Math.min(10, Math.max(7.2, 12 / (camera.aspect || 1.6)));
    camera.position.set(px + Math.sin(a) * dist, 1.0 + dist * 0.24, pz + Math.cos(a) * dist);
    camera.lookAt(px, 1.0, pz);
    if (camera.fov !== 46) { camera.fov = 46; camera.updateProjectionMatrix(); }
    setShowView(true);
  }

  R.setRace = (race) => {
    cleanupRace();
    dyn = new THREE.Group();
    scene.add(dyn);
    craft = race.karts.map(k => {
      const c = buildCraft(k.color, k.craft);
      c.k = k;
      c.col = new THREE.Color(k.color);
      c.sAcc = 0; c.bAcc = 0; c.pt = k.tier | 0;
      dyn.add(c.g);
      return c;
    });
    const lk = race.local || race.karts[0];
    localCraft = craftKey(lk && lk.craft);
    // name tags for everyone except the local player
    for (const k of race.karts) {
      if (k === race.local) continue;
      const tex = nameTagTex(k.name, k.color);
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false, opacity: 0 }));
      s.center.set(0.5, 0);
      s.renderOrder = 5;
      s.visible = false;
      dyn.add(s);
      tags.push({ k, s, tex });
    }
    const boxG = new THREE.OctahedronGeometry(1.15);
    const boxW = new THREE.MeshBasicMaterial({ color: 0xffc531, wireframe: true });
    const boxS = new THREE.MeshBasicMaterial({ color: 0xff2bd6, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });
    boxMeshes = race.boxes.map(b => {
      const m = new THREE.Group();
      m.add(new THREE.Mesh(boxG, boxW));
      const inner = new THREE.Mesh(boxG, boxS); inner.scale.setScalar(0.6); m.add(inner);
      m.position.set(b.x, 1.5, b.z);
      dyn.add(m);
      return m;
    });
    trapPool = []; boltPool = [];
    const trapG = new THREE.IcosahedronGeometry(1.0, 0), trapM = new THREE.MeshBasicMaterial({ color: 0xff3355, wireframe: true });
    const boltG = new THREE.SphereGeometry(0.6, 8, 6), boltM = new THREE.MeshBasicMaterial({ color: 0xffffff });
    for (let i = 0; i < 14; i++) {
      const t = new THREE.Mesh(trapG, trapM); t.visible = false; dyn.add(t); trapPool.push(t);
      const b = new THREE.Mesh(boltG, boltM); b.scale.set(1, 1, 3.5); b.visible = false; dyn.add(b); boltPool.push(b);
    }
    const k = race.local || race.karts[0];
    if (k) {
      // intro: start in front of the craft, looking back at it, and swing round behind during the countdown
      camH = k.h + Math.PI * 0.85;
      camPos.set(k.x + Math.sin(k.h) * 12 + Math.cos(k.h) * 5, 4.5, k.z + Math.cos(k.h) * 12 - Math.sin(k.h) * 5);
      camLook.set(k.x, 1, k.z);
    }
    fov = 60;
  };

  // Translucent ghost craft for time trial (uses the local player's design).
  R.setGhost = (on) => {
    if (!dyn) return;
    if (ghost) { dyn.remove(ghost.g); disposeTree(ghost.g); ghost = null; }
    if (!on) return;
    ghost = buildCraft('#ffffff', localCraft);
    ghost.g.traverse(o => {
      if (o.material) { const m = o.material; o.material = m.clone(); m.dispose(); o.material.transparent = true; o.material.opacity = 0.28; o.material.depthWrite = false; }
    });
    for (const f of ghost.flames) f.visible = false;
    ghost.under.visible = false;
    ghost.g.visible = false;
    dyn.add(ghost.g);
  };
  R.updateGhost = (x, z, h, visible) => {
    if (!ghost) return;
    ghost.g.visible = visible;
    if (visible) { ghost.g.position.set(x, 0.75 + Math.sin(time * 3) * 0.07, z); ghost.g.rotation.y = h; }
  };

  R.shake = (a) => { camShake = Math.max(camShake, a); };

  // Victory celebration: confetti around the focus craft + fireworks in the sky ahead (~2.5 s).
  R.celebrate = (color) => {
    celebCol.set(typeof color === 'string' || typeof color === 'number' ? color : '#ffd60a');
    celebT = 0; celebCf = 0; celebFw = 0;
  };
  function confetti(k, n) {
    const sh = Math.sin(k.h), ch = Math.cos(k.h), fwd = Math.max(0, k.speed) * 0.85;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, r = Math.random() * 1.6, out = 2 + Math.random() * 5;
      const ca = Math.cos(a), sa = Math.sin(a);
      emit(k.x + ca * r, 1.2 + Math.random(), k.z + sa * r,
        sh * fwd + ca * out, 7 + Math.random() * 7, ch * fwd + sa * out,
        CONF_C[(Math.random() * CONF_C.length) | 0], 2.4 + Math.random() * 1.2,
        0.6 + Math.random() * 0.35, 1.4, 2.6, 0.35);
    }
  }
  function firework(idx) {
    camera.getWorldDirection(camFwd);
    let fx = camFwd.x, fz = camFwd.z;
    const fl = Math.hypot(fx, fz) || 1; fx /= fl; fz /= fl;
    const dist = 48 + Math.random() * 14, lat = (idx % 2 ? 1 : -1) * (4 + Math.random() * 16);
    const cx = camera.position.x + fx * dist - fz * lat, cz = camera.position.z + fz * dist + fx * lat;
    const cy = 11 + Math.random() * 7;
    const col = idx % 2 === 0 ? celebCol : FW_C[(Math.random() * FW_C.length) | 0];
    emit(cx, cy, cz, 0, 0, 0, WHITE, 0.25, 9, 2, 0, 0);       // flash
    for (let i = 0; i < 46; i++) {
      const z = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, rr = Math.sqrt(1 - z * z);
      const s = 11 + Math.random() * 4;
      emit(cx, cy, cz, Math.cos(a) * rr * s, z * s + 1.5, Math.sin(a) * rr * s,
        i % 4 === 0 ? WHITE : col, 1.3 + Math.random() * 0.5, 2.2 + Math.random() * 0.8, 1.6, 3.2, 1.5);
    }
  }
  function runCeleb(dt, k) {
    if (celebT < 0) return;
    celebT += dt;
    while (celebCf < CONF_T.length && celebT >= CONF_T[celebCf]) { if (k) confetti(k, celebCf === 0 ? 70 : 45); celebCf++; }
    while (celebFw < FW_T.length && celebT >= FW_T[celebFw]) { firework(celebFw); celebFw++; }
    if (celebCf >= CONF_T.length && celebFw >= FW_T.length) celebT = -1;
  }

  // Speed lines + boost vignette, both camera-attached.
  function updateFx(k, col, dt) {
    const live = !!k && !k.finished;
    const boosting = live && k.boostT > 0;
    const speed = k ? Math.max(0, k.speed) : 0, sp01 = speed / C.MAX;
    const tgt = live ? Math.min(1, clamp01((sp01 - 0.72) / 0.28) * 0.5 + (boosting ? 0.5 : 0)) : 0;
    slI += (tgt - slI) * Math.min(1, dt * (tgt > slI ? 5 : 3));
    slBoost += ((boosting ? 1 : 0) - slBoost) * Math.min(1, dt * 5);
    if (slI < 0.01) speedLines.visible = false;
    else {
      speedLines.visible = true;
      const mv = (26 + speed * 1.7) * (1 + slBoost * 0.35) * dt;
      const len = 2 + 7 * slI;
      const xs = Math.min(1.6, Math.max(1, 1 + (camera.aspect - 1) * 0.5));
      for (let i = 0; i < SLN; i++) {
        slZ[i] += mv * slSpd[i];
        if (slZ[i] > -0.8) slSpawn(i, false);
        const z = slZ[i], x = slCos[i] * slR[i] * xs, y = slSin[i] * slR[i], i6 = i * 6;
        slPos[i6] = x; slPos[i6 + 1] = y; slPos[i6 + 2] = z;
        slPos[i6 + 3] = x; slPos[i6 + 4] = y; slPos[i6 + 5] = z - len * slLen[i];
        const b = clamp01(1 - (-z - 6) / 30);   // dim far away, full near the lens
        slColA[i6] = b; slColA[i6 + 1] = b; slColA[i6 + 2] = b;   // head; tail stays black (additive → fades)
      }
      slGeo.attributes.position.needsUpdate = true;
      slGeo.attributes.color.needsUpdate = true;
      slMat.opacity = slI * 0.65;
      slMat.color.copy(WHITE);
      if (col) slMat.color.lerp(col, slBoost * 0.75);
    }
    const vt = boosting ? 0.35 : 0;
    vigI += (vt - vigI) * Math.min(1, dt * (vt > vigI ? 7 : 2.2));
    if (vigI < 0.005) vig.visible = false;
    else {
      vig.visible = true;
      vigMat.opacity = vigI;
      vigMat.color.copy(WHITE);
      if (col) vigMat.color.lerp(col, 0.8);
      const hh = VIG_D * Math.tan(camera.fov * Math.PI / 360) * 1.04;
      vig.scale.set(hh * 2 * camera.aspect, hh * 2, 1);
    }
  }

  // Name tags: fade with distance, hidden behind the camera / for gone craft / for the focus.
  function updateTags(focus) {
    if (!tags.length) return;
    camera.getWorldDirection(camFwd);
    const cp = camera.position;
    for (let i = 0; i < tags.length; i++) {
      const t = tags[i], k = t.k, s = t.s;
      if (k.gone || k === focus) { s.visible = false; continue; }
      const dx = k.x - cp.x, dy = 2.4 - cp.y, dz = k.z - cp.z;
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      const front = dx * camFwd.x + dy * camFwd.y + dz * camFwd.z > 0.5;
      const a = front ? sstep(6, 10, d) * (1 - sstep(70, 110, d)) : 0;
      if (a < 0.02) { s.visible = false; continue; }
      s.visible = true;
      s.material.opacity = a;
      const h = 0.6 + 0.075 * d;     // grows with distance so it stays legible from 15 to 80 m
      s.scale.set(h * 4, h, 1);
      s.position.set(k.x, 2.2 + Math.sin(time * 3 + k.slot) * 0.07 + (k.hop || 0) * 0.35, k.z);
    }
  }

  // Update scene from race state. focus = craft the camera follows.
  R.update = (race, focus, dt) => {
    time += dt;
    if (showRoot && showRoot.visible) showRoot.visible = false;
    setShowView(false);
    if (R.padMat) R.padMat.opacity = 0.6 + 0.4 * Math.sin(time * 8);
    const cpos = camera.position;
    let focusCol = null;
    for (const c of craft) {
      const k = c.k;
      c.g.visible = !k.gone;
      if (k.gone) continue;
      if (k === focus) focusCol = c.col;
      const bob = Math.sin(time * 3 + k.slot) * 0.07;
      c.g.position.set(k.x, 0.75 + bob + k.hop * 0.35, k.z);
      c.g.rotation.y = k.h;
      c.body.rotation.set(0, k.yawVis + k.spin, k.lean, 'YXZ');
      const boosting = k.boostT > 0, sp01 = Math.max(0, k.speed) / C.MAX;
      const fl = (boosting ? 1.5 : 0.25 + sp01 * 0.6) * (0.85 + Math.random() * 0.3);
      const fs = boosting ? 1.5 : 1;
      for (let f = 0; f < c.flames.length; f++) { const r = c.fR[f]; c.flames[f].scale.set(fs * r, fs * r, fl * r); }
      c.flameMat.color.copy(boosting ? WHITE : c.col);
      if (c.ring) {
        c.ring.position.y = c.ringY + Math.sin(time * 2.6 + k.slot) * 0.05;
        const rs = boosting ? 1.12 : 1;
        c.ring.scale.set(rs, rs, 1);
      }
      c.shield.visible = k.shield > 0;
      if (c.shield.visible) c.shield.rotation.y = time * 2;
      c.g.visible = !(k.inv > 0 && k.spinT <= 0 && Math.floor(time * 14) % 2 === 0);
      // particle emission only for craft the camera can plausibly see
      const ex = k.x - cpos.x, ez = k.z - cpos.z;
      const near = k === focus || ex * ex + ez * ez < 150 * 150;
      const sh = Math.sin(k.h), ch = Math.cos(k.h);
      const tr = Math.min(3, Math.max(0, k.tier | 0));
      if (k.drifting && near) {
        const side = -k.driftDir;   // sparks from the outside rear pod
        const spread = 6 + tr * 2;
        c.sAcc = Math.min(6, c.sAcc + SPARK_RATE[tr] * dt);
        while (c.sAcc >= 1) {
          c.sAcc -= 1;
          emit(k.x - sh * 1.4 + ch * side * 1.1, 0.25, k.z - ch * 1.4 - sh * side * 1.1,
            // world velocity ~55% of the craft's, so sparks spray a few metres behind instead of into the chase camera
            sh * k.speed * 0.55 + ch * side * 4 + (Math.random() - 0.5) * spread, 2 + Math.random() * (4 + tr), ch * k.speed * 0.55 - sh * side * 4 + (Math.random() - 0.5) * spread,
            TIER_C[tr], 0.3 + tr * 0.04, SPARK_SIZE[tr], SPARK_BRIGHT[tr]);
        }
        if (tr > c.pt) {
          // tier-up burst: radial ring in the tier colour, carried along with the craft
          const n = 10 + tr * 6, vx = sh * k.speed * 0.7, vz = ch * k.speed * 0.7;
          const bx = k.x - sh * 1.6, bz = k.z - ch * 1.6;
          for (let i = 0; i < n; i++) {
            const a = (i / n) * Math.PI * 2 + Math.random() * 0.3, s = 7 + Math.random() * 4;
            emit(bx, 0.5, bz, vx + Math.cos(a) * s, 1 + Math.random() * 3, vz + Math.sin(a) * s,
              TIER_C[tr], 0.35 + Math.random() * 0.15, 1.2 + tr * 0.15, 1.6, 4, 2);
          }
        }
      } else c.sAcc = 0;
      c.pt = tr;
      if (boosting && near) {
        c.bAcc = Math.min(6, c.bAcc + 48 * dt);
        while (c.bAcc >= 1) {
          c.bAcc -= 1;
          // carried along at ~80% of craft speed so the trail stays short and never washes over the chase camera
          const fv = Math.max(0, k.speed) * 0.8;
          emit(k.x - sh * 2.2 + (Math.random() - 0.5) * 0.6, 0.7, k.z - ch * 2.2 + (Math.random() - 0.5) * 0.6,
            sh * fv + (Math.random() - 0.5) * 2, Math.random() * 1.5, ch * fv + (Math.random() - 0.5) * 2, c.col, 0.28, 0.6);
        }
      } else c.bAcc = 0;
      if (k.stormT > 0 && near && Math.random() < 0.5) emit(k.x + (Math.random() - 0.5) * 3, 1 + Math.random() * 2, k.z + (Math.random() - 0.5) * 3, 0, 3, 0, STORM_C, 0.3);
    }
    for (let i = 0; i < PN; i++) {
      if (pLife[i] <= 0) continue;
      pLife[i] -= dt;
      const i3 = i * 3;
      if (pLife[i] <= 0) { pPos[i3 + 1] = -999; pCol[i3] = 0; pCol[i3 + 1] = 0; pCol[i3 + 2] = 0; continue; }
      if (pDrag[i] > 0) {
        const dr = Math.max(0, 1 - pDrag[i] * dt);
        pVel[i3] *= dr; pVel[i3 + 1] *= dr; pVel[i3 + 2] *= dr;
      }
      pPos[i3] += pVel[i3] * dt; pPos[i3 + 1] += pVel[i3 + 1] * dt; pPos[i3 + 2] += pVel[i3 + 2] * dt;
      pVel[i3 + 1] -= pGrav[i] * dt;
      const f = pLife[i] < pFade[i] ? pLife[i] / pFade[i] : 1;
      pCol[i3] = pBase[i3] * f; pCol[i3 + 1] = pBase[i3 + 1] * f; pCol[i3 + 2] = pBase[i3 + 2] * f;
    }
    pGeo.attributes.position.needsUpdate = true;
    pGeo.attributes.color.needsUpdate = true;
    pGeo.attributes.psize.needsUpdate = true;

    for (let i = 0; i < boxMeshes.length; i++) {
      const m = boxMeshes[i], b = race.boxes[i];
      m.visible = b.t <= 0;
      m.rotation.y = time * 1.6 + i; m.rotation.x = time * 0.9;
      m.position.y = 1.5 + Math.sin(time * 2 + i) * 0.2;
    }
    for (let i = 0; i < trapPool.length; i++) {
      const m = trapPool[i], t = race.traps[i];
      m.visible = !!t;
      if (t) { m.position.set(t.x, 0.9, t.z); m.rotation.y = time * 3; m.scale.setScalar(1 + 0.2 * Math.sin(time * 10)); }
    }
    for (let i = 0; i < boltPool.length; i++) {
      const m = boltPool[i], b = race.bolts[i];
      m.visible = !!b;
      if (b) {
        m.position.set(b.x, 0.9, b.z); m.rotation.y = b.h;
        emit(b.x, 0.9, b.z, (Math.random() - 0.5) * 4, 1, (Math.random() - 0.5) * 4, BOLT_C, 0.3);
      }
    }

    // chase camera
    const k = focus;
    if (!k) {
      updateFx(null, null, dt);
      updateTags(null);
      runCeleb(dt, null);
      themeTick(dt);
      return;
    }
    const boosting = k.boostT > 0, sp01 = Math.max(0, k.speed) / C.MAX;
    // boost-start kick (FOV punch + small shake) on the 0 → >0 edge
    if (k !== kickFocus) { kickFocus = k; wasBoost = boosting; }
    else if (boosting && !wasBoost && !k.finished) { kickT = KICK_T; camShake = Math.max(camShake, 0.15); }
    wasBoost = boosting;
    kickT = Math.max(0, kickT - dt);

    camH += Math.atan2(Math.sin(k.h - camH), Math.cos(k.h - camH)) * Math.min(1, dt * (race.state === 'count' ? 1.3 : k.spinT > 0 ? 2 : 5.5));
    const back = 8.4 + sp01 * 1.2 + (boosting ? 1.4 : 0), up = 3.6;
    const tx = k.x - Math.sin(camH) * back, tz = k.z - Math.cos(camH) * back;
    const a = Math.min(1, dt * (race.state === 'count' ? 1.6 : 9));
    camPos.x += (tx - camPos.x) * a; camPos.z += (tz - camPos.z) * a; camPos.y += (up - camPos.y) * Math.min(1, dt * 4);
    camLook.x += (k.x + Math.sin(k.h) * 7 - camLook.x) * Math.min(1, dt * 12);
    camLook.z += (k.z + Math.cos(k.h) * 7 - camLook.z) * Math.min(1, dt * 12);
    camLook.y = 1.4;

    // victory orbit, blended in from the chase cam over ~1.2 s
    if (k.finished) {
      if (winT === 0) winA = Math.atan2(camPos.x - k.x, camPos.z - k.z);
      winT += dt; winA += 0.35 * dt;
    } else winT = 0;
    const wb = smooth01(winT / 1.2);

    camShake = Math.max(0, camShake - dt * 2.5);
    const shk = camShake * (1 - wb * 0.8);
    const sx = (Math.random() - 0.5) * shk, sy = (Math.random() - 0.5) * shk;
    let cx = camPos.x, cy = camPos.y, cz = camPos.z, lx = camLook.x, ly = camLook.y, lz = camLook.z;
    if (wb > 0) {
      const ox = k.x + Math.sin(winA) * 9, oz = k.z + Math.cos(winA) * 9;
      cx += (ox - cx) * wb; cy += (3.2 - cy) * wb; cz += (oz - cz) * wb;
      lx += (k.x - lx) * wb; ly += (1.5 - ly) * wb; lz += (k.z - lz) * wb;
    }
    camera.position.set(cx + sx, cy + sy + (boosting ? Math.random() * 0.05 * (1 - wb) : 0), cz);
    tmpV.set(lx, ly, lz);
    camera.lookAt(tmpV);
    camera.rotateZ((-k.steer * 0.045 * sp01 - (k.driftAmt || 0) * k.driftDir * 0.05) * (1 - wb));
    const fovT = (66 + sp01 * 8 + (boosting ? 10 : 0)) * (1 - wb) + 58 * wb;
    fov += (fovT - fov) * Math.min(1, dt * (fovT > fov ? 6 : 2));
    const kk = kickT / KICK_T, fovF = fov + 4 * kk * kk;
    if (Math.abs(camera.fov - fovF) > 0.05) { camera.fov = fovF; camera.updateProjectionMatrix(); }
    if (R.sky) R.sky.position.copy(camera.position);

    updateFx(k, focusCol, dt);
    updateTags(k);
    runCeleb(dt, k);
    themeTick(dt);
  };

  // Slow orbit for menus (or a close turntable shot while the garage showcase is active).
  R.orbit = (dt) => {
    time += dt;
    if (dyn) cleanupRace();
    speedLines.visible = false; vig.visible = false; celebT = -1;
    const t = R.track;
    if (!t) return;
    if (show.active && show.c && showRoot) tickShowcase(dt);
    else {
      setShowView(false);
      const i = Math.floor((time * 9) % t.n), j = (i + 30) % t.n;
      camera.position.set(t.px[i] + t.nx[i] * 4, 9 + Math.sin(time * 0.3) * 3, t.pz[i] + t.nz[i] * 4);
      camera.lookAt(t.px[j], 2, t.pz[j]);
      if (camera.fov !== 75) { camera.fov = 75; camera.updateProjectionMatrix(); }
    }
    if (R.sky) R.sky.position.copy(camera.position);
    themeTick(dt);
  };

  R.render = () => { if (useBloom && composer) composer.render(); else renderer.render(scene, camera); };

  await R.setQuality(quality);
  return R;
}
