// Three.js renderer: themed scenery, elevated track ribbon + supports + kickers, six hover-craft designs, garage showcase,
// effects / event bursts, chase + broadcast cameras, course-studio overview.
import * as THREE from 'three';
import { C } from './sim.js?v=11';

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
// Merge geometries into one non-indexed geometry (position + normal [+ colour per source geometry] [+ uv]).
function mergeGeos(list, cols, withUV) {
  const parts = list.map(g => (g.index ? g.toNonIndexed() : g));
  let n = 0;
  for (const g of parts) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = cols ? new Float32Array(n * 3) : null;
  const uv = withUV ? new Float32Array(n * 2) : null;
  let o = 0;
  for (let k = 0; k < parts.length; k++) {
    const g = parts[k], c = g.attributes.position.count;
    if (!g.attributes.normal) g.computeVertexNormals();
    pos.set(g.attributes.position.array.subarray(0, c * 3), o * 3);
    nor.set(g.attributes.normal.array.subarray(0, c * 3), o * 3);
    if (uv && g.attributes.uv) uv.set(g.attributes.uv.array.subarray(0, c * 2), o * 2);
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
  if (uv) out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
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
let auraGeo = null, wingGeo = null, spearGeo = null;
function fxGeos() {
  if (flameGeo) return;
  flameGeo = keepGeo(new THREE.ConeGeometry(0.42, 2.4, 8).rotateX(-Math.PI / 2).translate(0, 0, -1.2));
  underGeo = keepGeo(new THREE.PlaneGeometry(5, 6).rotateX(-Math.PI / 2));
  shieldGeo = keepGeo(new THREE.IcosahedronGeometry(2.3, 1));
  auraGeo = keepGeo(new THREE.SphereGeometry(2.5, 20, 14));
  // glide wings: one swept, slightly raised blade per side (double-sided, drawn as two triangles + a winglet)
  const w = [];
  for (const d of [-1, 1]) {
    const q = [[0.5, 0.05, 1.1], [0.5, 0.05, -1.3], [3.7, 0.55, -1.5], [3.9, 0.6, -0.75], [3.7, 0.55, -1.5], [3.75, 1.3, -1.75]].map(v => [v[0] * d, v[1], v[2]]);
    for (const t of [[0, 1, 2], [0, 2, 3], [3, 4, 5]]) for (const i of t) w.push(...q[i]);
  }
  wingGeo = keepGeo(new THREE.BufferGeometry());
  wingGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(w), 3));
  wingGeo.computeVertexNormals();
  spearGeo = keepGeo(new THREE.ConeGeometry(1.9, 7.5, 20, 1, true).rotateX(Math.PI / 2).translate(0, 0, 1.4));
}

// default fog range per theme (track defs may override with fogNear / fogFar)
const FOG_DEF = { city: [120, 1100], desert: [120, 1100], ice: [120, 1100], void: [120, 1100], coast: [160, 1700], grove: [30, 900], storm: [50, 850], candy: [200, 1600] };
// fallback palette for themes whose track def leaves colours out
const THEME_DEF = {
  candy: { fog: 0xffd6ea, skyTop: 0x8fe6dc, skyHorizon: 0xffc8e0, bloom: [0.12, 0.97], ground: '#bff0dd' },
  reef: { fog: 0x05404c, skyTop: 0x5fd8e8, skyHorizon: 0x05404c, bloom: [0.5, 0.62], ground: '#2f6f6c' },
};
const DUST_COL = { candy: '#ffc9e4', reef: '#bff0e4', desert: '#ffc38a', ice: '#e6f6ff', coast: '#ffd2a0' };

// Tileable cell-border pattern for underwater caustics (greyscale, used as a mask).
function causticTex() {
  const N = 128, P = 12, pts = [];
  for (let i = 0; i < P; i++) pts.push(Math.random() * N, Math.random() * N);
  const t = canvasTex(N, N, (g) => {
    const im = g.createImageData(N, N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      let d1 = 1e9, d2 = 1e9;
      for (let p = 0; p < P * 2; p += 2) {
        let dx = Math.abs(x - pts[p]), dy = Math.abs(y - pts[p + 1]);
        if (dx > N / 2) dx = N - dx;
        if (dy > N / 2) dy = N - dy;
        const d = dx * dx + dy * dy;
        if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
      }
      const e = Math.sqrt(d2) - Math.sqrt(d1);          // 0 on cell borders
      const v = Math.round(255 * Math.pow(Math.max(0, 1 - e / 10), 2));
      const o = (y * N + x) * 4;
      im.data[o] = v; im.data[o + 1] = v; im.data[o + 2] = v; im.data[o + 3] = 255;
    }
    g.putImageData(im, 0, 0);
  }, true);
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

// Two drifting layers of the caustic mask, sampled in world xz, brighten the surface (shared time uniform uT).
function addCaustics(m, tex, uT, k) {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uCaus = { value: tex }; sh.uniforms.uCausT = uT; sh.uniforms.uCausK = { value: k };
    sh.vertexShader = 'varying vec2 vCausW;\n' + sh.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\n  vCausW = (modelMatrix * vec4(transformed, 1.0)).xz;');
    sh.fragmentShader = 'uniform sampler2D uCaus;\nuniform float uCausT;\nuniform float uCausK;\nvarying vec2 vCausW;\n' + sh.fragmentShader.replace('#include <map_fragment>',
      '#include <map_fragment>\n  vec2 cw = vCausW * 0.045;\n'
      + '  float c1 = texture(uCaus, cw + vec2(uCausT * 0.031, uCausT * 0.017)).r;\n'
      + '  float c2 = texture(uCaus, cw * 1.37 + vec2(-uCausT * 0.022, uCausT * 0.027)).r;\n'
      + '  diffuseColor.rgb *= 0.8 + uCausK * min(c1, c2);');
  };
}

// Vertex sway for instanced kelp / sea fans: bend grows with local height² (local y in 0..1), phase from instance position.
function addSway(m, uT, amp) {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uSwayT = uT; sh.uniforms.uSwayA = { value: amp };
    sh.vertexShader = 'uniform float uSwayT;\nuniform float uSwayA;\n' + sh.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n  float swPh = 0.0;\n#ifdef USE_INSTANCING\n  swPh = instanceMatrix[3].x * 0.071 + instanceMatrix[3].z * 0.053;\n#endif\n'
      + '  float swH = max(position.y, 0.0); swH *= swH;\n'
      + '  transformed.x += sin(uSwayT * 1.1 + swPh + position.y * 2.2) * uSwayA * swH;\n'
      + '  transformed.z += cos(uSwayT * 0.83 + swPh * 1.3 + position.y * 1.7) * uSwayA * 0.6 * swH;');
  };
}

// Support structure (skirts under the road edges, bridge pillars): 64 px = 8 m tile; canvas x = along, canvas y = height.
function supportTex(theme, A, B) {
  return canvasTex(64, 64, (g, w, h) => {
    const rnd = Math.random;
    if (theme === 'candy') {
      // wafer: cream base, diamond grid, light cream layer line
      g.fillStyle = '#efc98f'; g.fillRect(0, 0, w, h);
      g.strokeStyle = '#c98f52'; g.lineWidth = 3;
      for (let x = -64; x <= 64; x += 16) {
        g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 64, 64); g.stroke();
        g.beginPath(); g.moveTo(x, 64); g.lineTo(x + 64, 0); g.stroke();
      }
      g.fillStyle = '#fff4e2'; g.fillRect(0, 30, w, 5);
    } else if (theme === 'reef') {
      g.fillStyle = '#15424b'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 60; i++) {
        const warm = rnd() < 0.15;
        g.globalAlpha = warm ? 0.2 + rnd() * 0.25 : 0.25 + rnd() * 0.5;
        g.fillStyle = warm ? ['#ff7a5c', '#ffb347', '#d07bff'][(rnd() * 3) | 0] : rnd() < 0.5 ? '#0a2a31' : '#21606a';
        g.fillRect(4 + rnd() * 56, 4 + rnd() * 56, 2 + rnd() * 5, 2 + rnd() * 4);
      }
    } else if (theme === 'desert' || theme === 'coast') {
      const cols = theme === 'desert' ? ['#7a3a26', '#8f4a2c', '#a65b33', '#6a3020'] : ['#3a2a2c', '#4a3430', '#5a3e34', '#2e2226'];
      for (let y = 0; y < h; y += 8) { g.fillStyle = cols[(y / 8) % cols.length]; g.fillRect(0, y, w, 8); }
      g.globalAlpha = 0.25; g.fillStyle = '#000';
      for (let i = 0; i < 30; i++) g.fillRect(rnd() * w, rnd() * h, 6 + rnd() * 14, 1);
    } else if (theme === 'ice') {
      g.fillStyle = '#9fc2da'; g.fillRect(0, 0, w, h);
      g.globalAlpha = 0.45; g.fillStyle = '#eaf6ff';
      for (let i = 0; i < 14; i++) g.fillRect(rnd() * w, 0, 1 + rnd() * 2, h);
    } else if (theme === 'grove') {
      g.fillStyle = '#0b1a12'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 26; i++) { g.globalAlpha = 0.3 + rnd() * 0.6; g.fillStyle = rnd() < 0.5 ? A : B; g.fillRect(4 + rnd() * 56, 4 + rnd() * 56, 2, 2); }
    } else {
      // city / void / storm: dark panels, seams, a lit band
      g.fillStyle = theme === 'void' ? '#060009' : theme === 'storm' ? '#1a1f28' : '#141826'; g.fillRect(0, 0, w, h);
      g.fillStyle = theme === 'void' ? '#12001a' : '#0b0d16';
      g.fillRect(0, 0, 2, h); g.fillRect(32, 0, 2, h); g.fillRect(0, 31, w, 2);
      g.fillStyle = theme === 'storm' ? '#ffb347' : A; g.globalAlpha = theme === 'storm' ? 0.35 : 0.8;
      g.fillRect(0, 2, w, 2);
    }
    g.globalAlpha = 1;
  }, true);
}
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
  let craft = [];            // [{k, g, body, flames, fR, flameMat, shield, under, ring, col, sAcc, bAcc, pt, ky, ry, pv, u0, u1}]
  let tags = [];             // [{k, s, tex, c}]
  let boxMeshes = [], trapPool = [], boltPool = [];
  let ghost = null, localCraft = 'arc';
  let glideA = 0;            // chase camera: 0 on the ground → 1 while gliding
  let camH = 0, camShake = 0, fov = 70, time = 0, camLift = 0;
  let boxY = [], ghostHint = -1, preview = false;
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
  const PN = 768;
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

  // ---------- shockwave rings (small global pool; landing / trick / knock-out bursts) ----------
  const SHN = 6, shockGeo = new THREE.RingGeometry(0.8, 1, 40).rotateX(-Math.PI / 2), shocks = [];
  for (let i = 0; i < SHN; i++) {
    const m = new THREE.Mesh(shockGeo, new THREE.MeshBasicMaterial({
      color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false,
    }));
    m.visible = false; m.frustumCulled = false; m.renderOrder = 4;
    scene.add(m);
    shocks.push({ m, t: -1, dur: 1, r0: 1, r1: 2, a: 1 });
  }
  let shockI = 0;
  function shock(x, y, z, col, r0, r1, dur, a) {
    const S = shocks[shockI]; shockI = (shockI + 1) % SHN;
    S.t = 0; S.dur = dur; S.r0 = r0; S.r1 = r1; S.a = a;
    S.m.position.set(x, y, z); S.m.scale.setScalar(r0); S.m.material.color.copy(col); S.m.material.opacity = a; S.m.visible = true;
  }
  function tickShocks(dt) {
    for (let i = 0; i < SHN; i++) {
      const S = shocks[i];
      if (S.t < 0) continue;
      S.t += dt;
      const f = S.t / S.dur;
      if (f >= 1) { S.t = -1; S.m.visible = false; continue; }
      const e = 1 - (1 - f) * (1 - f) * (1 - f);
      S.m.scale.setScalar(S.r0 + (S.r1 - S.r0) * e);
      S.m.material.opacity = S.a * (1 - f) * (1 - f);
    }
  }
  function clearShocks() { for (const S of shocks) { S.t = -1; S.m.visible = false; } }

  // ---------- track height helpers (runtime; no allocations) ----------
  const _loc = { i: 0, lat: 0, s: 0 };
  // centreline elevation at distance s (any range; wrapped)
  function yAtS(s) {
    const t = R.track;
    if (!t || (!t.yAt && !t.y)) return 0;
    const L = t.len;
    s = ((s % L) + L) % L;
    if (t.yAt) { const v = t.yAt(s); return Number.isFinite(v) ? v : 0; }
    const f = s / t.step, i = Math.floor(f) % t.n, j = (i + 1) % t.n, u = f - Math.floor(f);
    return (t.y[i] || 0) + ((t.y[j] || 0) - (t.y[i] || 0)) * u;
  }
  const kartS = (k) => (Number.isFinite(k.lastS) ? k.lastS : (k.dist || 0));
  const kartY = (k) => (Number.isFinite(k.y) ? k.y : yAtS(kartS(k)));
  // pitch (nose up +) of the road surface at s for a craft heading h
  function slopePitch(s, h) {
    const t = R.track;
    if (!t || (!t.yAt && !t.y)) return 0;
    const gr = (yAtS(s + 2) - yAtS(s - 2)) / 4;
    const L = t.len, ss = ((s % L) + L) % L, i = Math.floor(ss / t.step) % t.n;
    return Math.atan(gr * Math.cos(h - t.heading[i]));
  }
  // road height nearest (x, z); hint = sample index to search around (-1 = full search). Leaves s in _loc.
  function roadYXZ(x, z, hint) {
    const t = R.track;
    if (!t || !t.locate) { _loc.s = 0; _loc.i = 0; return 0; }
    t.locate(x, z, hint, _loc);
    return yAtS(_loc.s);
  }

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
    else if (theme === 'candy') { hs = 0xfff2fa; hg = 0x9fe0cf; hi = 1.75; sc = 0xfff6e0; si = 1.15; sx = 0.3; sy = 1; sz = 0.5; }
    else if (theme === 'reef') { hs = 0x7fe8ff; hg = 0x0a2a3a; hi = 1.45; sc = 0xa8f2ff; si = 0.85; sx = 0.1; sy = 1; sz = 0.2; }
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

  // Strip along the whole loop between lateral offsets latA → latB.
  // yA / yB: number = offset above the centreline elevation (absolute height when flat), or a per-sample array of absolute heights.
  function ribbon(track, latA, yA, latB, yB, vScale, flat) {
    const n = track.n, ty = flat ? null : track.y, pos = new Float32Array((n + 1) * 6), uv = new Float32Array((n + 1) * 4), idx = [];
    for (let j = 0; j <= n; j++) {
      const i = j % n, base = ty ? (ty[i] || 0) : 0, o = j * 6;
      pos[o] = track.px[i] + track.nx[i] * latA; pos[o + 1] = typeof yA === 'number' ? yA + base : yA[i]; pos[o + 2] = track.pz[i] + track.nz[i] * latA;
      pos[o + 3] = track.px[i] + track.nx[i] * latB; pos[o + 4] = typeof yB === 'number' ? yB + base : yB[i]; pos[o + 5] = track.pz[i] + track.nz[i] * latB;
      uv[j * 4] = 0; uv[j * 4 + 1] = j * track.step / vScale; uv[j * 4 + 2] = 1; uv[j * 4 + 3] = j * track.step / vScale;
      if (j < n) idx.push(j * 2, j * 2 + 1, j * 2 + 2, j * 2 + 1, j * 2 + 3, j * 2 + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(idx);
    return g;
  }
  // Vertical wall at lateral offset lat from top[i] down to bot[i]; world-space UVs (8 m tile) so tall drops never stretch.
  function skirtGeo(track, lat, top, bot) {
    const n = track.n, pos = new Float32Array((n + 1) * 6), uv = new Float32Array((n + 1) * 4), idx = [];
    for (let j = 0; j <= n; j++) {
      const i = j % n, o = j * 6, u = j * track.step / 8;
      const x = track.px[i] + track.nx[i] * lat, z = track.pz[i] + track.nz[i] * lat;
      pos[o] = x; pos[o + 1] = top[i]; pos[o + 2] = z;
      pos[o + 3] = x; pos[o + 4] = bot[i]; pos[o + 5] = z;
      uv[j * 4] = u; uv[j * 4 + 1] = top[i] / 8; uv[j * 4 + 2] = u; uv[j * 4 + 3] = bot[i] / 8;
      if (j < n) idx.push(j * 2, j * 2 + 1, j * 2 + 2, j * 2 + 1, j * 2 + 3, j * 2 + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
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
    if (TH && TH.extra) for (const x of TH.extra) x.dispose();
    world = new THREE.Group();
    scene.add(world);
    R.track = track;               // height helpers read it while building
    const theme = def.theme || 'city';
    const TD = THEME_DEF[theme] || {};
    TH = { theme, extra: [] };
    const fogC = def.fog != null ? def.fog : TD.fog != null ? TD.fog : 0x0a0a14;
    const fd = FOG_DEF[theme] || FOG_DEF.city;
    if (theme === 'reef') scene.fog = new THREE.FogExp2(fogC, def.fogDensity || 0.0052);
    else scene.fog = new THREE.Fog(fogC, def.fogNear || fd[0], def.fogFar || fd[1]);
    TH.fog0 = { near: scene.fog.near || 0, far: scene.fog.far || 0, density: scene.fog.density || 0 };
    renderer.setClearColor(fogC);
    const A = def.colA || '#22e6ff', B = def.colB || '#ff2bd6';
    R.bloomCfg = def.bloom || TD.bloom || [0.42, 0.72];
    if (bloom) { bloom.strength = R.bloomCfg[0]; bloom.threshold = R.bloomCfg[1]; }
    setLights(theme);
    TH.dust = new THREE.Color(DUST_COL[theme] || '#cfd6e6');
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const SN = track.n, TPX = track.px, TPZ = track.pz;
    // centreline elevation per sample (0 for flat / legacy tracks)
    const TY = new Float32Array(SN);
    if (track.y) for (let i = 0; i < SN; i++) TY[i] = +track.y[i] || 0;
    let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9, minY = 1e9, maxY = -1e9;
    for (let i = 0; i < SN; i++) {
      minX = Math.min(minX, TPX[i]); maxX = Math.max(maxX, TPX[i]);
      minZ = Math.min(minZ, TPZ[i]); maxZ = Math.max(maxZ, TPZ[i]);
      minY = Math.min(minY, TY[i]); maxY = Math.max(maxY, TY[i]);
    }
    const cxT = (minX + maxX) / 2, czT = (minZ + maxZ) / 2;
    // ground level: always below the lowest dip so it never cuts through the road
    const G = Math.min(-0.6, minY - 2);
    TH.G = G;
    TH.bounds = { cx: cxT, cy: (minY + maxY) / 2, cz: czT, r: Math.hypot(maxX - minX, maxZ - minZ) / 2 };
    const mat = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), po = new THREE.Vector3(), eu = new THREE.Euler(), up = new THREE.Vector3();
    // squared distance to the nearest centreline sample
    const nearD2 = (x, z) => {
      let b = 1e18;
      for (let i = 0; i < SN; i += 3) { const dx = x - TPX[i], dz = z - TPZ[i], d = dx * dx + dz * dz; if (d < b) b = d; }
      return b;
    };
    // index of the nearest centreline sample (for local road height under nearby scenery)
    const nearI = (x, z) => {
      let b = 1e18, bi = 0;
      for (let i = 0; i < SN; i += 2) { const dx = x - TPX[i], dz = z - TPZ[i], d = dx * dx + dz * dz; if (d < b) { b = d; bi = i; } }
      return bi;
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
        top: { value: new THREE.Color(def.skyTop != null ? def.skyTop : TD.skyTop != null ? TD.skyTop : 0x04030f) },
        hor: { value: new THREE.Color(def.skyHorizon != null ? def.skyHorizon : TD.skyHorizon != null ? TD.skyHorizon : 0x5a1a7a) },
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
    if (theme !== 'ice' && theme !== 'coast' && theme !== 'storm' && theme !== 'candy' && theme !== 'reef') {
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
    } else if (theme === 'ice' || theme === 'candy') {
      // pale daytime sun
      const s = new THREE.Mesh(new THREE.CircleGeometry(260, 40), new THREE.MeshBasicMaterial({ map: glow, color: theme === 'candy' ? 0xfff6dc : 0xffffff, fog: false, transparent: true, depthWrite: false }));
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
    // reef: one caustic mask + one time uniform shared by the seabed and the road
    const causT = theme === 'reef' ? causticTex() : null;
    if (causT) { TH.extra.push(causT); TH.causT = { value: 0 }; }
    if (theme !== 'coast') {
      const gFill = def.ground || TD.ground || (theme === 'grove' ? '#061209' : theme === 'storm' ? '#07090d' : '#05060d');
      const gLine = def.grid || (theme === 'grove' ? '#1f7a55' : theme === 'storm' ? '#2c3a52' : B);
      const gridT = canvasTex(128, 128, (g) => {
        g.fillStyle = gFill; g.fillRect(0, 0, 128, 128);
        if (theme === 'candy') {
          // frosting ground with scattered sprinkles
          const sc2 = ['#ff7eb6', '#ffd36e', '#a98bff', '#7ec8ff', '#ffffff'];
          for (let i = 0; i < 26; i++) {
            g.save(); g.translate(8 + Math.random() * 112, 8 + Math.random() * 112); g.rotate(Math.random() * Math.PI);
            g.fillStyle = sc2[i % sc2.length]; g.globalAlpha = 0.85; g.fillRect(-5, -1.5, 10, 3); g.restore();
          }
        } else if (theme === 'reef') {
          // rippled sand
          for (let i = 0; i < 160; i++) {
            g.globalAlpha = 0.1 + Math.random() * 0.2; g.fillStyle = Math.random() < 0.5 ? '#4f938c' : '#1e5456';
            g.fillRect(Math.random() * 128, Math.random() * 128, 2 + Math.random() * 10, 1 + Math.random() * 2);
          }
        } else {
          g.strokeStyle = gLine; g.globalAlpha = theme === 'ice' ? 0.7 : theme === 'grove' ? 0.35 : 0.55; g.lineWidth = 2; g.strokeRect(0, 0, 128, 128);
        }
        g.globalAlpha = 1;
      }, true);
      gridT.repeat.set(260, 260); gridT.anisotropy = maxAniso;
      const gMat = new THREE.MeshBasicMaterial({ map: gridT });
      if (causT) addCaustics(gMat, causT, TH.causT, 1.6);
      const ground = new THREE.Mesh(new THREE.PlaneGeometry(7000, 7000), gMat);
      ground.rotation.x = -Math.PI / 2; ground.position.y = G;
      world.add(ground);
    }

    // road
    const shoulder = (track.wall - track.half) / (2 * track.wall);
    const roadT = canvasTex(512, 256, (g, w, h) => {
      const sw = shoulder * w;
      const chev = (a) => {
        g.globalAlpha = a; g.fillStyle = A;
        g.beginPath(); g.moveTo(w / 2 - 60, 200); g.lineTo(w / 2, 160); g.lineTo(w / 2 + 60, 200); g.lineTo(w / 2 + 60, 215); g.lineTo(w / 2, 175); g.lineTo(w / 2 - 60, 215); g.fill();
        g.globalAlpha = 1;
      };
      if (theme === 'candy') {
        // strawberry-cream surface with a soft waffle grid, candy-stripe shoulders
        g.fillStyle = '#efc6d8'; g.fillRect(0, 0, w, h);
        g.strokeStyle = '#e0a9c2'; g.lineWidth = 3;
        for (let x = sw + 16; x < w - sw; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
        for (let y = 16; y < h; y += 32) { g.beginPath(); g.moveTo(sw, y); g.lineTo(w - sw, y); g.stroke(); }
        for (const x0 of [0, w - sw]) {
          g.save(); g.beginPath(); g.rect(x0, 0, sw, h); g.clip();
          for (let y = -64, k = 0; y < h + 64; y += 16, k++) {
            g.fillStyle = k % 4 === 0 ? A : k % 4 === 2 ? B : '#ffffff';
            g.beginPath(); g.moveTo(x0, y); g.lineTo(x0 + sw, y + 40); g.lineTo(x0 + sw, y + 56); g.lineTo(x0, y + 16); g.fill();
          }
          g.restore();
        }
        g.fillStyle = '#ffffff'; g.fillRect(sw - 6, 0, 12, h); g.fillRect(w - sw - 6, 0, 12, h);
        g.fillStyle = B; g.globalAlpha = 0.5; g.fillRect(w / 2 - 4, 0, 8, h * 0.45);
        chev(0.3);
        return;
      }
      g.fillStyle = theme === 'reef' ? '#0b2b34' : '#0a0c16'; g.fillRect(0, 0, w, h);
      if (theme === 'reef') {
        // worn stone slabs
        for (let i = 0; i < 240; i++) {
          g.globalAlpha = 0.12 + Math.random() * 0.2; g.fillStyle = Math.random() < 0.5 ? '#16464f' : '#061a20';
          g.beginPath(); g.arc(sw + Math.random() * (w - 2 * sw), Math.random() * h, 3 + Math.random() * 9, 0, Math.PI * 2); g.fill();
        }
        g.globalAlpha = 1;
      }
      if (theme === 'storm') {
        // wet tarmac: long faint reflection streaks
        for (let i = 0; i < 46; i++) {
          g.globalAlpha = 0.05 + Math.random() * 0.09;
          g.fillStyle = Math.random() < 0.5 ? A : '#9fc4ff';
          g.fillRect(sw + Math.random() * (w - 2 * sw), Math.random() * h, 2 + Math.random() * 3, 30 + Math.random() * 120);
        }
        g.globalAlpha = 1;
      }
      g.fillStyle = theme === 'reef' ? '#061c24' : '#12091c'; g.fillRect(0, 0, sw, h); g.fillRect(w - sw, 0, sw, h);
      g.strokeStyle = B; g.globalAlpha = theme === 'reef' ? 0.25 : 0.35; g.lineWidth = 6;
      for (let y = -64; y < h + 64; y += 32) {
        g.beginPath(); g.moveTo(0, y); g.lineTo(sw, y + 40); g.stroke();
        g.beginPath(); g.moveTo(w, y); g.lineTo(w - sw, y + 40); g.stroke();
      }
      g.globalAlpha = 0.09; g.fillStyle = '#ffffff';
      for (let y = 0; y < h; y += 64) g.fillRect(sw, y, w - 2 * sw, 2);
      g.globalAlpha = 1; g.fillStyle = A;
      g.fillRect(sw - 5, 0, 10, h); g.fillRect(w - sw - 5, 0, 10, h);
      g.fillStyle = theme === 'reef' ? A : '#ffffff'; g.globalAlpha = theme === 'reef' ? 0.4 : 0.5;
      g.fillRect(w / 2 - 3, 0, 6, h * 0.45);
      chev(0.16);
    }, true);
    roadT.anisotropy = maxAniso;
    const roadMat = new THREE.MeshBasicMaterial({ map: roadT, side: THREE.DoubleSide });
    if (causT) addCaustics(roadMat, causT, TH.causT, 0.9);
    const road = new THREE.Mesh(ribbon(track, -track.wall, 0, track.wall, 0, 24), roadMat);
    world.add(road);
    TH.roadMat = road.material;

    // walls
    const wallT = canvasTex(64, 64, (g) => {
      if (theme === 'candy') {
        // candy-cane barrier
        g.fillStyle = '#ffffff'; g.fillRect(0, 0, 64, 64);
        for (let x = -64, k = 0; x < 64; x += 16, k++) {
          if (k % 2) continue;
          g.fillStyle = k % 4 === 0 ? A : B;
          g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 8, 0); g.lineTo(x + 72, 64); g.lineTo(x + 64, 64); g.fill();
        }
        return;
      }
      g.fillStyle = theme === 'reef' ? '#04161c' : '#080a14'; g.fillRect(0, 0, 64, 64);
      g.fillStyle = A; g.fillRect(0, 0, 64, 8);
      g.fillStyle = B; g.fillRect(0, 40, 26, 6);
    }, true);
    const wm = new THREE.MeshBasicMaterial({ map: wallT, side: THREE.DoubleSide });
    world.add(new THREE.Mesh(ribbon(track, -track.wall, 0, -track.wall - 0.4, 1.6, 12), wm));
    world.add(new THREE.Mesh(ribbon(track, track.wall, 0, track.wall + 0.4, 1.6, 12), wm));

    // ---------- support structure: skirts under both road edges down to the ground, deck soffit, pillars under bridges ----------
    // A section is a bridge when the road stays > ~3 m up for ±12 m (short kickers keep a solid skirt).
    const supM = new THREE.MeshLambertMaterial({ map: supportTex(theme, A, B), side: THREE.DoubleSide });
    const sTop = new Float32Array(SN), sBot = new Float32Array(SN), bridge = new Float32Array(SN), soff = new Float32Array(SN);
    const wN = Math.max(1, Math.round(12 / track.step));
    for (let i = 0; i < SN; i++) {
      let m = TY[i];
      for (let d = -wN; d <= wN; d++) { const v = TY[(i + d + SN) % SN]; if (v < m) m = v; }
      const b = sstep(2, 4.5, m);
      bridge[i] = b;
      sTop[i] = TY[i] + 1.6;
      sBot[i] = G + (TY[i] - 1.8 - G) * b;
      soff[i] = sBot[i] + 0.04;
    }
    world.add(new THREE.Mesh(skirtGeo(track, -track.wall - 0.4, sTop, sBot), supM));
    world.add(new THREE.Mesh(skirtGeo(track, track.wall + 0.4, sTop, sBot), supM));
    if (maxY > 2) {
      const soffG = ribbon(track, -track.wall - 0.4, soff, track.wall + 0.4, soff, 8);
      soffG.computeVertexNormals();
      world.add(new THREE.Mesh(soffG, supM));
      // pillars + cap beams every ~24 m under bridge sections (one merged mesh)
      const pil = [];
      for (let s = 12; s < track.len - 6; s += 24) {
        const i = Math.round(s / track.step) % SN;
        if (bridge[i] < 0.6) continue;
        const capTop = TY[i] - 1.8, colH = capTop - 1.8 - G;
        if (colH < 1.5) continue;
        const col = new THREE.CylinderGeometry(2, 2.4, colH, 10, 1, true);
        const cuv = col.attributes.uv;
        for (let v = 0; v < cuv.count; v++) { cuv.setX(v, cuv.getX(v) * 2); cuv.setY(v, cuv.getY(v) * colH / 8); }
        pil.push(xf(col.translate(0, G + colH / 2, 0), TPX[i], 0, TPZ[i], 0, track.heading[i], 0));
        pil.push(xf(new THREE.BoxGeometry(track.half * 2 + 4, 1.8, 4).translate(0, capTop - 0.9, 0), TPX[i], 0, TPZ[i], 0, track.heading[i], 0));
      }
      if (pil.length) world.add(new THREE.Mesh(mergeGeos(pil, null, true), supM));
    }

    // arches
    const archG = new THREE.TorusGeometry(track.wall + 1.5, 0.45, 6, 28, Math.PI);
    const mA = new THREE.MeshBasicMaterial({ color: A }), mB = new THREE.MeshBasicMaterial({ color: B });
    const NA = 14;
    for (let a = 0; a < NA; a++) {
      const i = Math.floor((a + 0.5) / NA * SN);
      const m = new THREE.Mesh(archG, a % 2 ? mA : mB);
      m.position.set(TPX[i], TY[i], TPZ[i]);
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
    gate.position.set(TPX[0], TY[0], TPZ[0]);
    gate.rotation.y = track.heading[0];
    world.add(gate);

    // boost pads
    const padT = canvasTex(128, 128, (g) => {
      g.strokeStyle = '#ffc531'; g.lineWidth = 12; g.lineJoin = 'miter';
      for (let y = 20; y < 128; y += 36) { g.beginPath(); g.moveTo(14, y + 30); g.lineTo(64, y); g.lineTo(114, y + 30); g.stroke(); }
    });
    const padM = new THREE.MeshBasicMaterial({
      map: padT, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: theme === 'candy' ? THREE.NormalBlending : THREE.AdditiveBlending,   // additive vanishes on a bright road
    });
    R.padMat = padM;
    const padG = new THREE.PlaneGeometry(5.5, 7).rotateX(Math.PI / 2);   // +PI/2 keeps the chevrons pointing forward
    for (const p of track.pads) {
      track.locate(p.x, p.z, -1, _loc);
      const ps = _loc.s, py = Number.isFinite(p.y) ? p.y : yAtS(ps);
      const m = new THREE.Mesh(padG, padM);
      m.rotation.set(-slopePitch(ps, p.h), p.h, 0, 'YXZ');
      m.position.set(p.x, py + 0.06, p.z);
      world.add(m);
    }

    if (menuSky) menuSky = null;    // disposed with the old world
    if (track.gates && track.gates.length) {
      menuSky = buildSky(track.gates, [].concat(...track.gates.map(q => q.rings)));
      menuSky.g.visible = !dyn;
      world.add(menuSky.g);
    }

    // jump kickers: flowing chevrons on the ramp face + two glowing posts at the lip
    const ramps = Array.isArray(track.ramps) ? track.ramps : [];
    if (ramps.length) {
      const rampT = canvasTex(128, 128, (g) => {
        g.lineJoin = 'miter'; g.lineWidth = 15;
        for (let k = 0; k < 2; k++) {
          const y = 22 + k * 64;
          g.strokeStyle = k ? B : A;
          g.beginPath(); g.moveTo(8, y + 34); g.lineTo(64, y); g.lineTo(120, y + 34); g.stroke();
        }
      }, true);
      TH.rampT = rampT;
      const rp = [], ru = [], ri = [], posts = [], pc = [], gp = [], gc = [];
      const Ac = new THREE.Color(A), Bc = new THREE.Color(B), poleC = new THREE.Color('#262a3c');
      const wrapS = (s) => ((s % track.len) + track.len) % track.len;
      for (const r of ramps) {
        const s0 = Number.isFinite(r.s) ? r.s : (r.i || 0) * track.step;
        // lip = highest point around the marker; face = the steady rise before it
        let lip = s0, ly = yAtS(s0);
        for (let d = -10; d <= 30; d++) { const y = yAtS(s0 + d); if (y > ly + 1e-3) { ly = y; lip = s0 + d; } }
        let st = lip;
        while (st > lip - 18 && yAtS(st - 1) < yAtS(st) - 0.04) st--;
        if (lip - st < 4) st = lip - 8;
        const M = Math.max(2, Math.round(lip - st)), base = rp.length / 3;
        for (let m = 0; m <= M; m++) {
          const s = st + (lip - st) * m / M, ss = wrapS(s), i = Math.floor(ss / track.step) % SN, f = ss - i * track.step;
          const cx = TPX[i] + track.tx[i] * f, cz = TPZ[i] + track.tz[i] * f, y = yAtS(s) + 0.05, hw = track.half * 0.8;
          rp.push(cx - track.nx[i] * hw, y, cz - track.nz[i] * hw, cx + track.nx[i] * hw, y, cz + track.nz[i] * hw);
          ru.push(0, (s - st) / 6, 1, (s - st) / 6);
          if (m < M) { const a = base + m * 2; ri.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
        }
        const li = Math.floor(wrapS(lip) / track.step) % SN, lyR = yAtS(lip);
        for (const side of [-1, 1]) {
          const lat = side * (track.half + 1.8), x = TPX[li] + track.nx[li] * lat, z = TPZ[li] + track.nz[li] * lat, c = side < 0 ? Ac : Bc;
          posts.push(new THREE.CylinderGeometry(0.26, 0.4, 4, 8).translate(x, lyR + 2, z)); pc.push(poleC);
          posts.push(new THREE.SphereGeometry(0.55, 10, 8).translate(x, lyR + 4.3, z)); pc.push(c);
          gp.push(x, lyR + 4.3, z); gc.push(c.r, c.g, c.b);
        }
      }
      const rg = new THREE.BufferGeometry();
      rg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(rp), 3));
      rg.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(ru), 2));
      rg.setIndex(ri);
      world.add(new THREE.Mesh(rg, new THREE.MeshBasicMaterial({
        map: rampT, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
      })));
      world.add(new THREE.Mesh(mergeGeos(posts, pc), new THREE.MeshBasicMaterial({ vertexColors: true })));
      const gg = new THREE.BufferGeometry();
      gg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(gp), 3));
      gg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(gc), 3));
      const gMat = new THREE.PointsMaterial({ size: 6, map: glow, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
      world.add(new THREE.Points(gg, gMat));
      TH.rampGlow = gMat;
    }

    const HQ = quality === 'high';
    const NB0 = HQ ? 260 : 150;

    if (theme === 'coast') {
      // ---------- SOLAR COAST: land strip along the road, ocean beyond, low sun, offshore turbines and rigs ----------
      const LAND = track.wall + 64;
      const sx = 0.94, sz = 0.342;                 // horizontal direction to the sun
      TH.sunX = sx; TH.sunZ = sz;
      // flat colour, so folds where the strip overlaps itself on tight corners are invisible
      // (flat at ground level: the road rides above it on its skirt / bridges)
      const oceanY = G - 1.9, landY = G + 0.2;
      world.add(new THREE.Mesh(ribbon(track, -LAND, landY, LAND, landY, 24, true), new THREE.MeshBasicMaterial({ color: def.ground || '#2a1a16', side: THREE.DoubleSide })));
      world.add(new THREE.Mesh(ribbon(track, -LAND - 12, G - 0.15, LAND + 12, G - 0.15, 24, true), new THREE.MeshBasicMaterial({ color: '#a8714c', side: THREE.DoubleSide })));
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
      ocean.position.set(cxT, oceanY, czT); ocean.renderOrder = -5;
      TH.glintY = oceanY + 0.3;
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
          po.set(t.x, oceanY, t.z); q.setFromEuler(eu.set(0, yaw, 0, 'XYZ')); sc.setScalar(t.s);
          mat.compose(po, q, sc); towers.setMatrixAt(i, mat);
          rot.x[i] = t.x + Math.sin(yaw) * 4.4 * t.s; rot.y[i] = oceanY + 75 * t.s; rot.z[i] = t.z + Math.cos(yaw) * 4.4 * t.s;
          rot.yaw[i] = yaw; rot.s[i] = t.s; rot.ph[i] = Math.random() * Math.PI * 2;
          beacons.push(t.x - Math.sin(yaw) * 0.5 * t.s, oceanY + 77.2 * t.s, t.z - Math.cos(yaw) * 0.5 * t.s);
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
        po.set(x, oceanY, z); q.setFromEuler(eu.set(0, yaw, 0, 'XYZ')); sc.setScalar(s);
        mat.compose(po, q, sc); rigs.setMatrixAt(r, mat);
        const cy = Math.cos(yaw), sy = Math.sin(yaw);
        beacons.push(x + (10 * cy + 4 * sy) * s, oceanY + 64.5 * s, z + (-10 * sy + 4 * cy) * s);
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
        // taller where the road above rides high, so the crowns still line the roadside
        const lift = 1 + Math.max(0, TY[nearI(P.x, P.z)] - G - 1) / 14;
        po.set(P.x, landY, P.z); q.setFromEuler(eu.set(0, Math.random() * Math.PI * 2, 0, 'XYZ')); sc.setScalar((0.8 + Math.random() * 0.55) * lift);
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
        po.set(P.x, landY, P.z); q.setFromEuler(eu.set(0, Math.random() * Math.PI * 2, 0, 'XYZ'));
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
        let h = big ? 16 + rr * rr * 50 : 2 + rr * 5;
        const cr = big ? 6 + Math.random() * 10 + h * 0.12 : 1.2 + Math.random() * 2.2;
        if (!(big ? spot(track.wall + 8 + cr, 1e5, 320) : spot(track.wall + 3 + cr, track.wall + 30, 40))) continue;
        const tw = big ? 1.2 + h * 0.04 : 0.35 + h * 0.06;
        // roadside mushrooms grow up from the ground to the local road level
        if (!big) h += Math.max(0, TY[nearI(P.x, P.z)] - G - 0.6);
        q.setFromEuler(eu.set((Math.random() - 0.5) * 0.2, Math.random() * Math.PI * 2, (Math.random() - 0.5) * 0.2, 'XYZ'));
        po.set(P.x, G, P.z); sc.set(tw, h, tw);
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
        spPos[i * 3 + 1] = cp.y - 10 + Math.random() * 28;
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
    } else if (theme === 'candy') {
      // ---------- SUGAR RUSH: gumdrop hills, swirl lollipops, macaron towers, frosted donut arches, puffy clouds ----------
      const CC = ['#ff8fc0', '#86e8cf', '#ffd56e', '#b59bff', '#8fd3ff', '#ffab7a'].map(c => new THREE.Color(c));
      const pick = () => CC[(Math.random() * CC.length) | 0];
      // gumdrop hills (sugar-crystal texture tinted per instance)
      const sugarT = canvasTex(128, 128, (g) => {
        g.fillStyle = '#ffffff'; g.fillRect(0, 0, 128, 128);
        for (let i = 0; i < 700; i++) { g.fillStyle = Math.random() < 0.5 ? '#ddd8e6' : '#ffffff'; g.fillRect(Math.random() * 128, Math.random() * 128, 2, 2); }
      }, true);
      sugarT.repeat.set(8, 4);
      const NG = HQ ? 64 : 40;
      const gum = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshLambertMaterial({ map: sugarT }), NG);
      let ng = 0;
      for (let t = 0; t < NG * 4 && ng < NG; t++) {
        const r = 22 + Math.random() * 60;
        if (!spot(track.wall + 16 + r, 1e5, 600)) continue;
        po.set(P.x, G - r * 0.1, P.z); q.setFromEuler(eu.set(0, Math.random() * 6, 0, 'XYZ')); sc.set(r, r * (0.7 + Math.random() * 0.5), r);
        mat.compose(po, q, sc); gum.setMatrixAt(ng, mat); gum.setColorAt(ng, pick()); ng++;
      }
      gum.count = ng; gum.instanceMatrix.needsUpdate = true;
      if (gum.instanceColor) gum.instanceColor.needsUpdate = true;
      world.add(gum);
      // giant swirl lollipops facing the road
      const swirlT = canvasTex(128, 128, (g) => {
        const im = g.createImageData(128, 128), cols = [[255, 95, 162], [255, 255, 255], [87, 216, 176], [255, 255, 255]];
        for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
          const dx = x - 63.5, dy = y - 63.5, band = Math.floor(Math.atan2(dy, dx) / (Math.PI * 2) * 4 + Math.hypot(dx, dy) / 13);
          const c = cols[((band % 4) + 4) % 4], o = (y * 128 + x) * 4;
          im.data[o] = c[0]; im.data[o + 1] = c[1]; im.data[o + 2] = c[2]; im.data[o + 3] = 255;
        }
        g.putImageData(im, 0, 0);
      });
      const NL = HQ ? 44 : 28;
      const sticks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.35, 0.35, 1, 6).translate(0, 0.5, 0), new THREE.MeshLambertMaterial({ color: 0xfff8f0 }), NL);
      const discs = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 0.35, 32).rotateX(Math.PI / 2), new THREE.MeshLambertMaterial({ map: swirlT, emissive: 0x2a2026 }), NL);
      let nl = 0;
      for (let t = 0; t < NL * 4 && nl < NL; t++) {
        if (!spot(track.wall + 7, track.wall + 70, 90)) continue;
        const ni = nearI(P.x, P.z), r = 3.5 + Math.random() * 4, h = TY[ni] - G + 5 + Math.random() * 10;
        po.set(P.x, G, P.z); q.identity(); sc.set(1 + r * 0.08, h, 1 + r * 0.08);
        mat.compose(po, q, sc); sticks.setMatrixAt(nl, mat);
        po.set(P.x, G + h + r * 0.9, P.z);
        q.setFromEuler(eu.set(0, Math.atan2(TPX[ni] - P.x, TPZ[ni] - P.z), Math.random() * 6, 'YXZ')); sc.setScalar(r);
        mat.compose(po, q, sc); discs.setMatrixAt(nl, mat);
        nl++;
      }
      sticks.count = nl; discs.count = nl;
      sticks.instanceMatrix.needsUpdate = true; discs.instanceMatrix.needsUpdate = true;
      world.add(sticks, discs);
      // stacked macaron towers (tinted shells + plain cream)
      const shellG = mergeGeos([
        new THREE.SphereGeometry(1, 16, 5, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(1, 0.36, 1).translate(0, 0.36, 0),
        new THREE.SphereGeometry(1, 16, 5, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.36, 1).translate(0, 0.6, 0),
        new THREE.CylinderGeometry(1.04, 1.04, 0.08, 16).translate(0, 0.37, 0),
      ]);
      const creamG = new THREE.CylinderGeometry(0.9, 0.9, 0.26, 16).translate(0, 0.48, 0);
      const NMT = HQ ? 16 : 11, MAXL = 8;
      const shells = new THREE.InstancedMesh(shellG, new THREE.MeshLambertMaterial({ color: 0xffffff }), NMT * MAXL);
      const creams = new THREE.InstancedMesh(creamG, new THREE.MeshLambertMaterial({ color: 0xfff4e6, emissive: 0x2a2420 }), NMT * MAXL);
      let nm = 0, nTow = 0;
      for (let t = 0; t < NMT * 5 && nTow < NMT; t++) {
        const r = 4 + Math.random() * 4;
        if (!spot(track.wall + 10 + r, track.wall + 220, 260)) continue;
        const want = TY[nearI(P.x, P.z)] - G + 8 + Math.random() * 26;
        const L = Math.min(MAXL, Math.max(2, Math.ceil(want / (r * 0.98)))), yaw = Math.random() * 6;
        let y = G;
        for (let l = 0; l < L; l++) {
          const rr = r * (1 - l * 0.035);
          po.set(P.x, y, P.z); q.setFromEuler(eu.set(0, yaw + l * 0.7, 0, 'XYZ')); sc.setScalar(rr);
          mat.compose(po, q, sc); shells.setMatrixAt(nm, mat); creams.setMatrixAt(nm, mat);
          shells.setColorAt(nm, pick());
          nm++; y += rr * 0.98;
        }
        nTow++;
      }
      shells.count = nm; creams.count = nm;
      shells.instanceMatrix.needsUpdate = true; creams.instanceMatrix.needsUpdate = true;
      if (shells.instanceColor) shells.instanceColor.needsUpdate = true;
      world.add(shells, creams);
      // frosted donuts standing on edge: the road runs through the hole
      const ND = HQ ? 8 : 6, Rm = track.wall + 6, rt = 3.4;
      const donutGeo = (fc) => {
        const parts = [], cols = [], dough = new THREE.Color('#e3a868'), fcol = new THREE.Color(fc);
        parts.push(new THREE.TorusGeometry(Rm, rt, 10, 44)); cols.push(dough);
        for (const sg of [-1, 1]) {
          parts.push(new THREE.TorusGeometry(Rm, rt * 1.06, 10, 44).scale(1, 1, 0.6).translate(0, 0, sg * rt * 0.42)); cols.push(fcol);
          for (let k = 0; k < 64; k++) {
            const th = Math.random() * Math.PI * 2, rho = (Math.random() * 2 - 1) * rt * 0.75;
            const zz = rt * 0.42 + rt * 0.636 * Math.sqrt(Math.max(0, 1 - (rho / (rt * 1.06)) ** 2));
            parts.push(xf(new THREE.BoxGeometry(0.28, 1.1, 0.28), (Rm + rho) * Math.cos(th), (Rm + rho) * Math.sin(th), sg * zz, 0, 0, Math.random() * Math.PI));
            cols.push(pick());
          }
        }
        return mergeGeos(parts, cols);
      };
      const dMat = new THREE.MeshLambertMaterial({ vertexColors: true });
      const dn = [new THREE.InstancedMesh(donutGeo(A), dMat, Math.ceil(ND / 2)), new THREE.InstancedMesh(donutGeo(B), dMat, Math.ceil(ND / 2))];
      const dc = [0, 0];
      for (let k = 0; k < ND; k++) {
        let s = track.len * (k + 0.3) / ND;
        // keep clear of the start gate and the kickers
        for (const r of ramps) { const rs = Number.isFinite(r.s) ? r.s : (r.i || 0) * track.step; if (Math.abs(rs - s) < 45) s = rs + 50; }
        s = ((s % track.len) + track.len) % track.len;
        if (s < 40 || s > track.len - 40) continue;
        const i = Math.floor(s / track.step) % SN, v = k & 1;
        po.set(TPX[i], TY[i] + 1, TPZ[i]); q.setFromEuler(eu.set(0, track.heading[i], 0, 'XYZ')); sc.setScalar(1);
        mat.compose(po, q, sc); dn[v].setMatrixAt(dc[v]++, mat);
      }
      for (let v = 0; v < 2; v++) { dn[v].count = dc[v]; dn[v].instanceMatrix.needsUpdate = true; world.add(dn[v]); }
      // low-poly cloud puffs drifting overhead
      const puffs = [];
      for (let k = 0; k < 6; k++) {
        const s = 0.7 + Math.random() * 0.5 + (k === 2 || k === 3 ? 0.35 : 0);
        puffs.push(new THREE.IcosahedronGeometry(1, 1).scale(s, s * 0.8, s).translate((k - 2.5) * 0.85, (k === 2 || k === 3 ? 0.35 : 0) + Math.random() * 0.2, (Math.random() - 0.5) * 0.7));
      }
      const NC = HQ ? 34 : 22;
      const clouds = new THREE.InstancedMesh(mergeGeos(puffs), new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0xb6a6be }), NC);
      let nc = 0;
      for (let t = 0; t < NC * 4 && nc < NC; t++) {
        if (!spot(60, 1e5, 1200)) continue;
        po.set(P.x, maxY + 70 + Math.random() * 130, P.z); q.setFromEuler(eu.set(0, Math.random() * 6, 0, 'XYZ')); sc.setScalar(14 + Math.random() * 16);
        mat.compose(po, q, sc); clouds.setMatrixAt(nc++, mat);
      }
      clouds.count = nc; clouds.instanceMatrix.needsUpdate = true;
      clouds.frustumCulled = false;     // the mesh drifts; skip the stale bounding sphere
      world.add(clouds);
      TH.clouds = clouds;
    } else if (theme === 'reef') {
      // ---------- CORAL DEEP: coral, sea fans, swaying kelp, fish schools, bubbles, light shafts, glowing road edges ----------
      const WC = ['#ff6f4f', '#ff9a3c', '#ff4f8b', '#c86bff', '#ffd23f', '#ff7aa8'].map(c => new THREE.Color(c));
      const pick = () => WC[(Math.random() * WC.length) | 0];
      TH.swayT = { value: 0 };
      // branching coral (one merged unit, instanced)
      const cpart = [], qq = new THREE.Quaternion(), yAxis = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3();
      const branch = (x, y, z, dx, dy, dz, len, r, depth) => {
        dir.set(dx, dy, dz).normalize();
        const ux = dir.x, uy = dir.y, uz = dir.z;
        qq.setFromUnitVectors(yAxis, dir);
        cpart.push(new THREE.CylinderGeometry(r * 0.75, r, len, 5, 1, true).translate(0, len / 2, 0).applyQuaternion(qq).translate(x, y, z));
        const ex = x + ux * len, ey = y + uy * len, ez = z + uz * len;
        if (depth === 0) { cpart.push(new THREE.OctahedronGeometry(r * 1.15).translate(ex, ey, ez)); return; }
        const nb = depth === 2 ? 3 : 2 + (Math.random() < 0.5 ? 1 : 0);
        for (let b = 0; b < nb; b++) {
          const a = (b / nb) * Math.PI * 2 + Math.random() * 1.2, tl = 0.45 + Math.random() * 0.4;
          branch(ex, ey, ez, ux + Math.cos(a) * tl, uy + 0.35, uz + Math.sin(a) * tl, len * 0.75, r * 0.68, depth - 1);
        }
      };
      branch(0, 0, 0, 0, 1, 0, 0.42, 0.1, 2);
      const coralM = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x2a0c10 });
      const NCo = HQ ? 150 : 95;
      const corals = new THREE.InstancedMesh(mergeGeos(cpart), coralM, NCo);
      let nco = 0;
      for (let t = 0; t < NCo * 4 && nco < NCo; t++) {
        const near = nco < NCo * 0.5;
        if (!(near ? spot(track.wall + 3, track.wall + 40, 60) : spot(track.wall + 40, 1e5, 420))) continue;
        const rise = TY[nearI(P.x, P.z)] - G;
        const s = near ? Math.max(4, rise * (0.45 + Math.random() * 0.55) / 1.3) : 4 + Math.random() * 10;
        po.set(P.x, G, P.z); q.setFromEuler(eu.set((Math.random() - 0.5) * 0.25, Math.random() * 6, (Math.random() - 0.5) * 0.25, 'XYZ')); sc.setScalar(s);
        mat.compose(po, q, sc); corals.setMatrixAt(nco, mat);
        tmpC.copy(pick()).multiplyScalar(0.8 + Math.random() * 0.3); corals.setColorAt(nco, tmpC);
        nco++;
      }
      corals.count = nco; corals.instanceMatrix.needsUpdate = true;
      if (corals.instanceColor) corals.instanceColor.needsUpdate = true;
      world.add(corals);
      // brain-coral mounds
      const brainG = new THREE.SphereGeometry(1, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55);
      const bp = brainG.attributes.position;
      for (let i = 0; i < bp.count; i++) {
        const x = bp.getX(i), y = bp.getY(i), z = bp.getZ(i), f = 1 + 0.07 * Math.sin(x * 11) * Math.sin(z * 11) + 0.05 * Math.sin(y * 17);
        bp.setXYZ(i, x * f, y * f * 0.7, z * f);
      }
      brainG.computeVertexNormals();
      const NBr = HQ ? 60 : 40, brains = new THREE.InstancedMesh(brainG, coralM, NBr);
      let nbr = 0;
      for (let t = 0; t < NBr * 4 && nbr < NBr; t++) {
        if (!spot(track.wall + 4, track.wall + 200, 240)) continue;
        const s = 3 + Math.random() * 6;
        po.set(P.x, G - s * 0.15, P.z); q.setFromEuler(eu.set(0, Math.random() * 6, 0, 'XYZ')); sc.setScalar(s);
        mat.compose(po, q, sc); brains.setMatrixAt(nbr, mat);
        tmpC.setHSL(0.75 + Math.random() * 0.3, 0.55, 0.45 + Math.random() * 0.2); brains.setColorAt(nbr, tmpC);
        nbr++;
      }
      brains.count = nbr; brains.instanceMatrix.needsUpdate = true;
      if (brains.instanceColor) brains.instanceColor.needsUpdate = true;
      world.add(brains);
      // giant sea fans (lattice texture, alpha-tested, gentle sway)
      const fanT = canvasTex(128, 128, (g) => {
        g.strokeStyle = '#ffffff'; g.lineCap = 'round';
        for (let k = 0; k < 15; k++) {
          const a = Math.PI * (0.08 + 0.84 * k / 14);
          g.lineWidth = 2.6; g.beginPath(); g.moveTo(64, 64);
          for (let s = 1; s <= 6; s++) g.lineTo(64 - Math.cos(a) * s * 10 + (Math.random() - 0.5) * 3, 64 - Math.sin(a) * s * 10 + (Math.random() - 0.5) * 3);
          g.stroke();
        }
        g.lineWidth = 1.6;
        for (let rr = 12; rr < 62; rr += 7) { g.beginPath(); g.arc(64, 64, rr, Math.PI * 1.06, Math.PI * 1.94); g.stroke(); }
      });
      const fanM = new THREE.MeshLambertMaterial({ map: fanT, alphaTest: 0.35, side: THREE.DoubleSide, emissive: 0x220a14 });
      addSway(fanM, TH.swayT, 0.05);
      const NF = HQ ? 54 : 34, fans = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 18, 0, Math.PI), fanM, NF);
      let nf = 0;
      for (let t = 0; t < NF * 4 && nf < NF; t++) {
        if (!spot(track.wall + 6, track.wall + 160, 200)) continue;
        po.set(P.x, G, P.z); q.setFromEuler(eu.set(0, Math.random() * 6, 0, 'XYZ')); sc.setScalar(7 + Math.random() * 9);
        mat.compose(po, q, sc); fans.setMatrixAt(nf, mat);
        tmpC.copy(pick()).multiplyScalar(0.85 + Math.random() * 0.25); fans.setColorAt(nf, tmpC);
        nf++;
      }
      fans.count = nf; fans.instanceMatrix.needsUpdate = true;
      if (fans.instanceColor) fans.instanceColor.needsUpdate = true;
      world.add(fans);
      // kelp: crossed alpha-tested strips, vertex-shader sway, rising from the seabed past road level
      const kelpT = canvasTex(64, 256, (g) => {
        g.strokeStyle = '#6f8f2f'; g.lineWidth = 3;
        g.beginPath(); g.moveTo(32, 256); g.bezierCurveTo(26, 170, 38, 90, 32, 0); g.stroke();
        for (let y = 250, k = 0; y > 6; y -= 14, k++) {
          const sd = k % 2 ? 1 : -1, len = 14 + Math.random() * 12;
          g.fillStyle = k % 3 ? '#6f9428' : '#a6b844';
          g.beginPath(); g.ellipse(32 + sd * len * 0.5, y - 6, len * 0.55, 4.5, -sd * 0.5, 0, Math.PI * 2); g.fill();
        }
      });
      const kelpM = new THREE.MeshLambertMaterial({ map: kelpT, alphaTest: 0.4, side: THREE.DoubleSide, emissive: 0x0c1a08 });
      addSway(kelpM, TH.swayT, 0.5);
      const kelpG = mergeGeos([
        new THREE.PlaneGeometry(1, 1, 1, 10).translate(0, 0.5, 0),
        new THREE.PlaneGeometry(1, 1, 1, 10).translate(0, 0.5, 0).rotateY(Math.PI / 2),
      ], null, true);
      const NK = HQ ? 170 : 110, kelp = new THREE.InstancedMesh(kelpG, kelpM, NK);
      let nk = 0;
      for (let t = 0; t < NK * 4 && nk < NK; t++) {
        if (!(nk < NK * 0.6 ? spot(track.wall + 3.5, track.wall + 26, 40) : spot(track.wall + 26, track.wall + 120, 150))) continue;
        const h = TY[nearI(P.x, P.z)] - G + 3 + Math.random() * 14, w = 2.5 + Math.random() * 2;
        po.set(P.x, G, P.z); q.setFromEuler(eu.set(0, Math.random() * 6, 0, 'XYZ')); sc.set(w, h, w);
        mat.compose(po, q, sc); kelp.setMatrixAt(nk, mat);
        tmpC.setHSL(0.17 + Math.random() * 0.08, 0.55, 0.5 + Math.random() * 0.25); kelp.setColorAt(nk, tmpC);
        nk++;
      }
      kelp.count = nk; kelp.instanceMatrix.needsUpdate = true;
      if (kelp.instanceColor) kelp.instanceColor.needsUpdate = true;
      world.add(kelp);
      // fish schools looping slowly around the course
      const fishG = mergeGeos([
        new THREE.SphereGeometry(0.5, 7, 5).scale(0.32, 0.55, 1.2),
        new THREE.ConeGeometry(0.4, 0.6, 4).rotateX(Math.PI / 2).scale(0.15, 1, 1).translate(0, 0, -0.85),
      ], [new THREE.Color('#ffffff'), new THREE.Color('#d0dcff')]);
      const NS = HQ ? 6 : 4, NFi = HQ ? 22 : 16, FISH_C = ['#ffd23f', '#8fe8ff', '#ff8a4a', '#c6d6ff', '#ff6fa8', '#b8ff7a'];
      const fish = new THREE.InstancedMesh(fishG, new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x142028 }), NS * NFi);
      fish.frustumCulled = false;
      const F = {
        mesh: fish, ns: NS, nf: NFi, cx: new Float32Array(NS), cy: new Float32Array(NS), cz: new Float32Array(NS), rx: new Float32Array(NS), rz: new Float32Array(NS),
        w: new Float32Array(NS), ph: new Float32Array(NS), ox: new Float32Array(NS * NFi), oy: new Float32Array(NS * NFi), oz: new Float32Array(NS * NFi), sc: new Float32Array(NS * NFi),
      };
      for (let s = 0; s < NS; s++) {
        if (!spot(track.wall + 10, track.wall + 120, 150)) { P.x = TPX[(s * 97) % SN]; P.z = TPZ[(s * 97) % SN]; }
        F.cx[s] = P.x; F.cz[s] = P.z; F.cy[s] = TY[nearI(P.x, P.z)] + 4 + Math.random() * 16;
        F.rx[s] = 25 + Math.random() * 40; F.rz[s] = 20 + Math.random() * 35;
        F.w[s] = (5 + Math.random() * 4) / ((F.rx[s] + F.rz[s]) / 2) * (Math.random() < 0.5 ? -1 : 1);
        F.ph[s] = Math.random() * Math.PI * 2;
        const size = 1 + Math.random() * 1.2, col = new THREE.Color(FISH_C[s % FISH_C.length]);
        for (let f = 0; f < NFi; f++) {
          const j = s * NFi + f;
          F.ox[j] = (Math.random() * 2 - 1) * 3.5; F.oy[j] = (Math.random() * 2 - 1) * 1.6; F.oz[j] = (Math.random() * 2 - 1) * 4;
          F.sc[j] = size * (0.8 + Math.random() * 0.4);
          fish.setColorAt(j, col);
        }
      }
      if (fish.instanceColor) fish.instanceColor.needsUpdate = true;
      world.add(fish);
      TH.fish = F;
      // bubbles rising around the camera
      const bubT = canvasTex(64, 64, (g) => {
        g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 4; g.beginPath(); g.arc(32, 32, 24, 0, Math.PI * 2); g.stroke();
        g.fillStyle = 'rgba(255,255,255,0.9)'; g.beginPath(); g.arc(23, 22, 6, 0, Math.PI * 2); g.fill();
      });
      const BN = HQ ? 280 : 170, BR = 42, bPos = new Float32Array(BN * 3), bSpd = new Float32Array(BN), bPh = new Float32Array(BN);
      const cpb = camera.position;
      for (let i = 0; i < BN; i++) {
        bPos[i * 3] = cpb.x + (Math.random() * 2 - 1) * BR; bPos[i * 3 + 1] = cpb.y - 15 + Math.random() * 40; bPos[i * 3 + 2] = cpb.z + (Math.random() * 2 - 1) * BR;
        bSpd[i] = 1.5 + Math.random() * 2.5; bPh[i] = Math.random() * Math.PI * 2;
      }
      const bGeo = new THREE.BufferGeometry();
      bGeo.setAttribute('position', new THREE.BufferAttribute(bPos, 3));
      const bubbles = new THREE.Points(bGeo, new THREE.PointsMaterial({ size: 0.55, map: bubT, color: 0xbff6ff, transparent: true, opacity: 0.8, depthWrite: false }));
      bubbles.frustumCulled = false;
      world.add(bubbles);
      TH.bubbles = { pos: bPos, spd: bSpd, ph: bPh, n: BN, r: BR, geo: bGeo };
      // light shafts from the surface (billboarded around y in themeTick)
      const shaftT = canvasTex(64, 128, (g, w, h) => {
        const im = g.createImageData(w, h);
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
          const u = Math.abs(x / (w - 1) * 2 - 1), v = Math.round(255 * Math.pow(1 - y / (h - 1), 1.4) * (1 - u * u) * (1 - u * u));
          const o = (y * w + x) * 4; im.data[o] = v; im.data[o + 1] = v; im.data[o + 2] = v; im.data[o + 3] = 255;
        }
        g.putImageData(im, 0, 0);
      });
      const NSh = HQ ? 12 : 8;
      const shaftM = new THREE.MeshBasicMaterial({ map: shaftT, color: 0x9ff4ff, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide });
      const shafts = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).translate(0, -0.5, 0), shaftM, NSh);
      shafts.frustumCulled = false;
      const SH = { mesh: shafts, mat: shaftM, n: NSh, x: new Float32Array(NSh), y: new Float32Array(NSh), z: new Float32Array(NSh), w: new Float32Array(NSh), h: new Float32Array(NSh), tilt: new Float32Array(NSh) };
      for (let i = 0; i < NSh; i++) {
        if (!spot(8, 170, 220)) { P.x = TPX[(i * 53) % SN]; P.z = TPZ[(i * 53) % SN]; }
        SH.x[i] = P.x; SH.z[i] = P.z; SH.y[i] = maxY + 150; SH.w[i] = 14 + Math.random() * 20; SH.h[i] = maxY + 150 - G;
        SH.tilt[i] = (Math.random() - 0.5) * 0.35;
        tmpC.setScalar(0.6 + Math.random() * 0.5); shafts.setColorAt(i, tmpC);
      }
      if (shafts.instanceColor) shafts.instanceColor.needsUpdate = true;
      world.add(shafts);
      TH.shafts = SH;
      // bioluminescent strips along the road edges and wall tops
      const bioM = new THREE.MeshBasicMaterial({
        color: A, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
        polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
      });
      for (const sg of [-1, 1]) {
        world.add(new THREE.Mesh(ribbon(track, sg * (track.half + 0.3), 0.04, sg * (track.half + 1.0), 0.04, 24), bioM));
        world.add(new THREE.Mesh(ribbon(track, sg * (track.wall + 0.2), 1.63, sg * (track.wall + 0.45), 1.63, 24), bioM));
      }
      TH.bio = { mat: bioM, a: new THREE.Color(A), b: new THREE.Color(B) };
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
          po.set(x, G, z); sc.set(w * 1.6, 8 + rr * rr * 70, d * 1.6); q.setFromEuler(eu.set(0, rr * 6, 0, 'XYZ'));
          tmpC.setHSL(0.02 + Math.random() * 0.06, 0.55, 0.22 + Math.random() * 0.2);
        } else if (theme === 'ice') {
          po.set(x, G, z); sc.set(w * 0.7, 20 + rr * rr * 160, d * 0.7); q.setFromEuler(eu.set((Math.random() - 0.5) * 0.5, rr * 6, (Math.random() - 0.5) * 0.5, 'XYZ'));
          tmpC.setHSL(0.53 + Math.random() * 0.1, 0.6, 0.62 + Math.random() * 0.25);
        } else if (theme === 'void') {
          const h = 30 + rr * 120;
          po.set(x, 20 + Math.random() * 90 + h / 2, z); sc.set(w * 0.35, h, d * 0.35); q.setFromEuler(eu.set((Math.random() - 0.5) * 0.6, rr * 6, (Math.random() - 0.5) * 0.6, 'XYZ'));
          tmpC.setHSL(0.95 + Math.random() * 0.1, 0.4, 0.5 + Math.random() * 0.4);
        } else if (theme === 'storm') {
          po.set(x, G, z); sc.set(w, 10 + rr * rr * 70, d); q.setFromEuler(eu.set(0, rr * 6, 0, 'XYZ'));
          tmpC.setHSL(0.58 + Math.random() * 0.06, 0.15, 0.45 + Math.random() * 0.35);
        } else {
          po.set(x, G, z); sc.set(w, 18 + rr * Math.random() * 190, d); q.identity();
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
          po.set(t.x, G, t.z); q.setFromEuler(eu.set(0, t.h, 0, 'XYZ')); sc.set(1, 1, 1);
          mat.compose(po, q, sc); tim.setMatrixAt(i, mat);
          beacons.push(t.x, G + 45.2, t.z);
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
                wp[o++] = ax + (bx - ax) * t; wp[o++] = G + 0.6 + ly - 12 * t * (1 - t); wp[o++] = az + (bz - az) * t;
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
        rPos[o] = cp.x + (Math.random() * 2 - 1) * RR; rPos[o + 1] = cp.y - 8 + Math.random() * 24; rPos[o + 2] = cp.z + (Math.random() * 2 - 1) * RR;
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
      T.glint.position.set(cp.x + T.sunX * 1450, T.glintY, cp.z + T.sunZ * 1450);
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
        if (y > cp.y + 18) y -= 30; else if (y < cp.y - 12) y += 30;
        x = cp.x + ((((x - cp.x + r) % r2) + r2) % r2) - r;
        z = cp.z + ((((z - cp.z + r) % r2) + r2) % r2) - r;
        sp[o] = x; sp[o + 1] = y; sp[o + 2] = z;
      }
      S.geo.attributes.position.needsUpdate = true;
    }
    if (T.causT) T.causT.value += dt;
    if (T.swayT) T.swayT.value = time;
    if (T.rampT) T.rampT.offset.y = (T.rampT.offset.y - dt * 1.2) % 1;   // chevrons flow up the ramp face
    if (T.rampGlow) T.rampGlow.size = 6 + 2.2 * Math.sin(time * 7);
    if (T.clouds) T.clouds.position.x = Math.sin(time * 0.015) * 80;
    if (T.bio) {
      T.bio.mat.color.copy(T.bio.a).lerp(T.bio.b, 0.5 + 0.5 * Math.sin(time * 0.7));
      T.bio.mat.opacity = 0.65 + 0.35 * Math.sin(time * 2.1);
    }
    if (T.bubbles) {
      const Bb = T.bubbles, bp = Bb.pos, r = Bb.r, r2 = r * 2;
      for (let i = 0; i < Bb.n; i++) {
        const o = i * 3, ph = Bb.ph[i];
        let x = bp[o] + Math.sin(time * 2.2 + ph) * 0.6 * dt;
        let y = bp[o + 1] + Bb.spd[i] * dt;
        let z = bp[o + 2] + Math.cos(time * 1.9 + ph) * 0.6 * dt;
        if (y > cp.y + 26) y -= 42; else if (y < cp.y - 16) y += 42;
        x = cp.x + ((((x - cp.x + r) % r2) + r2) % r2) - r;
        z = cp.z + ((((z - cp.z + r) % r2) + r2) % r2) - r;
        bp[o] = x; bp[o + 1] = y; bp[o + 2] = z;
      }
      Bb.geo.attributes.position.needsUpdate = true;
    }
    if (T.fish) {
      const F = T.fish;
      for (let s = 0; s < F.ns; s++) {
        const a = F.ph[s] + time * F.w[s], ca = Math.cos(a), sa = Math.sin(a);
        const x = F.cx[s] + ca * F.rx[s], z = F.cz[s] + sa * F.rz[s], y = F.cy[s] + Math.sin(a * 2 + s) * 2;
        const yaw = Math.atan2(-sa * F.rx[s] * F.w[s], ca * F.rz[s] * F.w[s]), cy = Math.cos(yaw), sy = Math.sin(yaw);
        for (let f = 0; f < F.nf; f++) {
          const j = s * F.nf + f, ox = F.ox[j] + Math.sin(time * 1.3 + j) * 0.4, oz = F.oz[j];
          _tp.set(x + ox * cy + oz * sy, y + F.oy[j] + Math.sin(time * 2 + j) * 0.2, z - ox * sy + oz * cy);
          _te.set(0, yaw + Math.sin(time * 9 + j * 1.7) * 0.12, 0, 'YXZ');
          _tq.setFromEuler(_te); _ts.setScalar(F.sc[j]);
          _tm.compose(_tp, _tq, _ts);
          F.mesh.setMatrixAt(j, _tm);
        }
      }
      F.mesh.instanceMatrix.needsUpdate = true;
    }
    if (T.shafts) {
      const SH = T.shafts;
      for (let i = 0; i < SH.n; i++) {
        _te.set(0, Math.atan2(cp.x - SH.x[i], cp.z - SH.z[i]), SH.tilt[i], 'YXZ');
        _tq.setFromEuler(_te);
        _tp.set(SH.x[i], SH.y[i], SH.z[i]); _ts.set(SH.w[i], SH.h[i], 1);
        _tm.compose(_tp, _tq, _ts);
        SH.mesh.setMatrixAt(i, _tm);
      }
      SH.mesh.instanceMatrix.needsUpdate = true;
      SH.mat.opacity = 0.2 + 0.07 * Math.sin(time * 0.5);
    }
    if (T.rain) {
      const Rn = T.rain, rp = Rn.pos, r = Rn.r, r2 = r * 2;
      const fall = 30 * dt, wx = 2.5 * dt, wz = 1.2 * dt;
      for (let i = 0; i < Rn.n; i++) {
        const o = i * 6, s = Rn.spd[i];
        let x = rp[o] + wx * s, y = rp[o + 1] - fall * s, z = rp[o + 2] + wz * s;
        if (y < cp.y - 10) y = cp.y + 12 + Math.random() * 10;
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

  // ---------- launch gates + sky rings ----------
  const RING_BLUE = new THREE.Color('#38b6ff'), RING_GOLD = new THREE.Color('#ffc400');
  function buildSky(gates, rings) {
    const g = new THREE.Group();
    const S = { g, rings, live: new Uint8Array(rings.length), mesh: null, tex: null };
    if (rings.length) {
      S.mesh = new THREE.InstancedMesh(new THREE.TorusGeometry(3.9, 0.2, 8, 36), new THREE.MeshBasicMaterial({ color: 0xffffff }), rings.length);
      S.mesh.frustumCulled = false;
      g.add(S.mesh);
      for (let i = 0; i < rings.length; i++) placeRing(S, i, 0);
    }
    if (gates.length) {
      const t = R.track, L = t.len, RUN = 34;
      // runway: chevrons sweeping forward along the gate's lane, ending under the arch
      S.tex = canvasTex(128, 128, (c) => {
        c.fillStyle = 'rgba(56,182,255,0.22)'; c.fillRect(0, 0, 128, 128);
        c.lineJoin = 'miter'; c.lineWidth = 13; c.strokeStyle = '#ffffff';
        c.beginPath(); c.moveTo(14, 92); c.lineTo(64, 42); c.lineTo(114, 92); c.stroke();
        c.fillStyle = '#38b6ff'; c.fillRect(0, 0, 7, 128); c.fillRect(121, 0, 7, 128);
      }, true);
      const rp = [], ru = [], ri = [], parts = [], cols = [], cp = [], cu = [], ci = [];
      const wC = new THREE.Color('#f4fbff'), bC = RING_BLUE;
      for (const q of gates) {
        const base = rp.length / 3, M = 17;
        for (let m = 0; m <= M; m++) {
          const s = q.s - RUN + RUN * m / M, ss = ((s % L) + L) % L, i = Math.floor(ss / t.step) % t.n, f = ss - i * t.step, y = yAtS(s) + 0.08;
          for (const d of [-1, 1]) {
            const la = q.lat + d * q.w / 2;
            rp.push(t.px[i] + t.tx[i] * f + t.nx[i] * la, y, t.pz[i] + t.tz[i] * f + t.nz[i] * la);
            ru.push((d + 1) / 2, m * RUN / M / 6);
          }
          if (m < M) { const a = base + m * 2; ri.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
        }
        // arch: two leaning pylons with a crossbar, built in gate space then turned to the road
        const y0 = Number.isFinite(q.y) ? q.y : yAtS(q.s), hw = q.w / 2 + 0.5, H = 8.6, st = parts.length;
        for (const d of [-1, 1]) {
          parts.push(xf(new THREE.BoxGeometry(0.5, H, 1.2), d * hw, H / 2, 0)); cols.push(wC);
          parts.push(xf(new THREE.BoxGeometry(0.16, H - 1, 1.3), d * (hw - 0.26), H / 2, 0)); cols.push(bC);
          parts.push(xf(new THREE.BoxGeometry(2.6, 0.24, 1), d * (hw + 1.1), H + 0.7, -0.5, 0, 0, d * 0.5)); cols.push(bC);   // little wings
        }
        parts.push(xf(new THREE.BoxGeometry(hw * 2 + 0.5, 0.5, 1.2), 0, H, 0)); cols.push(wC);
        parts.push(xf(new THREE.BoxGeometry(hw * 2, 0.16, 1.3), 0, H - 0.34, 0)); cols.push(bC);
        for (let a = st; a < parts.length; a++) xf(xf(parts[a], 0, 0, 0, 0, q.h, 0), q.x, y0, q.z);
        // energy curtain, chevrons pointing up
        const cb = cp.length / 3, nx = Math.cos(q.h) * (hw - 0.3), nz = -Math.sin(q.h) * (hw - 0.3);
        cp.push(q.x - nx, y0 + 0.1, q.z - nz, q.x + nx, y0 + 0.1, q.z + nz, q.x - nx, y0 + H - 0.3, q.z - nz, q.x + nx, y0 + H - 0.3, q.z + nz);
        cu.push(0, 0, 1, 0, 0, 1.5, 1, 1.5);
        ci.push(cb, cb + 1, cb + 2, cb + 1, cb + 3, cb + 2);
      }
      const geo = (p, u, ix) => {
        const o = new THREE.BufferGeometry();
        o.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3));
        o.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(u), 2));
        o.setIndex(ix);
        return o;
      };
      const mat = (o) => new THREE.MeshBasicMaterial(Object.assign({ map: S.tex, transparent: true, depthWrite: false, side: THREE.DoubleSide }, o));
      g.add(new THREE.Mesh(geo(rp, ru, ri), mat({ polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })));
      g.add(new THREE.Mesh(geo(cp, cu, ci), mat({ opacity: 0.4 })));
      g.add(new THREE.Mesh(mergeGeos(parts, cols), new THREE.MeshBasicMaterial({ vertexColors: true })));
    }
    return S;
  }
  // hit: 1 → 0 after the local player threads the ring; it snaps shut (the camera is about to pass through), then returns for the next lap
  function placeRing(S, i, hit) {
    const q = S.rings[i], sc = hit > 0 ? Math.max(0, (hit - 0.92) / 0.08, 1 - hit / 0.2) : 1;
    _te.set(0, q.h, 0, 'YXZ'); _tq.setFromEuler(_te);
    _tp.set(q.x, q.y + 0.75, q.z); _ts.setScalar(Math.max(0.0001, sc * (q.gold ? 1.08 : 1)));
    _tm.compose(_tp, _tq, _ts);
    S.mesh.setMatrixAt(i, _tm);
    S.mesh.setColorAt(i, q.gold ? RING_GOLD : RING_BLUE);
    S.mesh.instanceMatrix.needsUpdate = true; S.mesh.instanceColor.needsUpdate = true;
  }
  function tickSky(S, dt) {
    if (!S) return;
    if (S.tex) S.tex.offset.y = (S.tex.offset.y - dt * 1.5) % 1;
    for (let i = 0; i < S.rings.length; i++) {
      const h = S.rings[i].hit || 0;
      if (h > 0 || S.live[i]) { placeRing(S, i, h); S.live[i] = h > 0 ? 1 : 0; }
    }
  }
  function dropSky(S) {
    if (!S) return;
    if (S.g.parent) S.g.parent.remove(S.g);
    disposeWorld(S.g);
  }
  let menuSky = null, raceSky = null;
  R.ringFx = (q) => {
    if (!q) return;
    const col = q.gold ? RING_GOLD : RING_BLUE, k = kickFocus, fv = k ? Math.max(0, k.speed) * 0.75 : 0;
    const sh = Math.sin(q.h), ch = Math.cos(q.h);
    for (let i = 0; i < 26; i++) {
      const a = i / 26 * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), sp = 5 + Math.random() * 5;
      emit(q.x + ch * ca * 3.9, q.y + 0.75 + sa * 3.9, q.z - sh * ca * 3.9, sh * fv + ch * ca * sp, sa * sp, ch * fv - sh * ca * sp,
        i % 4 ? col : WHITE, 0.45 + Math.random() * 0.2, 1.2, 1.7, 1, 1.5);
    }
  };
  let trailCols = null;
  R.setTrail = (cols) => { trailCols = Array.isArray(cols) && cols.length ? cols.map(c => new THREE.Color(c)) : null; };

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
    const wing = new THREE.Mesh(wingGeo,
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false }));
    wing.visible = false; body.add(wing);
    const aura = new THREE.Mesh(auraGeo,
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    aura.visible = false; g.add(aura);
    return { g, body, mats, flame: flames[0], flames, fR, flameMat, shield, under, ring, ringY, wing, wingA: 0, aura, spear: null, abA: 0, rib: null };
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
    if (raceSky) { dropSky(raceSky); raceSky = null; }
    if (menuSky) menuSky.g.visible = true;
    if (dyn) { scene.remove(dyn); disposeTree(dyn); dyn = null; }
    for (const t of tags) t.tex.dispose();
    tags = []; craft = []; boxMeshes = []; trapPool = []; boltPool = []; ghost = null; boxY = []; ghostHint = -1;
    clearParticles();
    clearShocks();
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
    showRoot.position.set(t.px[i], yAtS(i * t.step), t.pz[i]);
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
    const px = showRoot.position.x, py = showRoot.position.y, pz = showRoot.position.z, a = show.h + 0.55 + Math.sin(time * 0.21) * 0.1;
    // ~7.2 m on wide landscape phones; back off on narrower screens so the craft fits the left 55%
    const dist = Math.min(10, Math.max(7.2, 12 / (camera.aspect || 1.6)));
    camera.position.set(px + Math.sin(a) * dist, py + 1.0 + dist * 0.24, pz + Math.cos(a) * dist);
    camera.lookAt(px, py + 1.0, pz);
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
      // the underglow lives in world space so it can stay on the road while the craft is airborne
      c.g.remove(c.under); dyn.add(c.under);
      c.u0 = c.under.scale.x; c.u1 = c.under.scale.z;
      c.ky = kartY(k); c.ry = c.ky; c.pv = 0;
      dyn.add(c.g);
      return c;
    });
    if (menuSky) menuSky.g.visible = false;
    raceSky = buildSky(race.gates || [], race.rings || []);
    dyn.add(raceSky.g);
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
      tags.push({ k, s, tex, c: craft.find(cc => cc.k === k) || null });
    }
    const trk = race.track || R.track;
    boxY = race.boxes.map((b, i) => {
      if (Number.isFinite(b.y)) return b.y;
      const tb = trk && trk.boxes && trk.boxes[i];
      return tb && Number.isFinite(tb.y) && Math.abs(tb.x - b.x) < 0.5 && Math.abs(tb.z - b.z) < 0.5 ? tb.y : roadYXZ(b.x, b.z, -1);
    });
    const boxG = new THREE.OctahedronGeometry(1.15);
    const boxW = new THREE.MeshBasicMaterial({ color: 0xffc531, wireframe: true });
    const boxS = new THREE.MeshBasicMaterial({ color: 0xff2bd6, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });
    boxMeshes = race.boxes.map((b, i) => {
      const m = new THREE.Group();
      m.add(new THREE.Mesh(boxG, boxW));
      const inner = new THREE.Mesh(boxG, boxS); inner.scale.setScalar(0.6); m.add(inner);
      m.position.set(b.x, boxY[i] + 1.5, b.z);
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
      const ky = kartY(k);
      camH = k.h + Math.PI * 0.85;
      camPos.set(k.x + Math.sin(k.h) * 12 + Math.cos(k.h) * 5, ky + 4.5, k.z + Math.cos(k.h) * 12 - Math.sin(k.h) * 5);
      camLook.set(k.x, ky + 1, k.z);
    }
    camLift = 0; glideA = 0;
    fov = 60;
    camMode = 'chase'; tv.force = true; tv.n = 0; tv.focus = null;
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
    ghostHint = -1;
    dyn.add(ghost.g);
  };
  // y (optional) = ground height of the recorded craft; otherwise the road height under (x, z).
  R.updateGhost = (x, z, h, visible, y) => {
    if (!ghost) return;
    ghost.g.visible = !!visible;
    if (!visible) return;
    let gy = y, ps = 0;
    const t = R.track;
    if (t && t.locate) {
      t.locate(x, z, ghostHint, _loc);
      ghostHint = _loc.i; ps = _loc.s;
      if (!Number.isFinite(gy)) gy = yAtS(ps);
    }
    if (!Number.isFinite(gy)) gy = 0;
    ghost.g.position.set(x, gy + 0.75 + Math.sin(time * 3) * 0.07, z);
    ghost.g.rotation.set(-slopePitch(ps, h), h, 0, 'YXZ');
  };

  R.shake = (a) => { camShake = Math.max(camShake, a); };

  // ---------- race-event bursts: 'land' | 'trick' | 'out' (tier optional, for 'trick') ----------
  const FIRE_C = ['#ffd60a', '#ff9f0a', '#ff453a'].map(c => new THREE.Color(c));
  R.burst = (k, kind, tier) => {
    if (!k) return;
    let c = null;
    for (let i = 0; i < craft.length; i++) if (craft[i].k === k) { c = craft[i]; break; }
    const ry = yAtS(kartS(k)), ky = Number.isFinite(k.y) ? k.y : ry;
    const x = k.x, z = k.z, sh = Math.sin(k.h), ch = Math.cos(k.h), fv = Math.max(0, k.speed || 0);
    const col = c ? c.col : WHITE, R2 = Math.random;
    if (kind === 'land') {
      const dust = TH && TH.dust ? TH.dust : WHITE, vx = sh * fv * 0.6, vz = ch * fv * 0.6;
      for (let i = 0; i < 22; i++) {
        const a = (i / 22) * Math.PI * 2 + R2() * 0.25, s = 6 + R2() * 5, ca = Math.cos(a), sa = Math.sin(a);
        emit(x + ca * 1.2, ry + 0.3, z + sa * 1.2, vx + ca * s, 0.6 + R2() * 1.8, vz + sa * s,
          i % 4 === 0 ? col : dust, 0.35 + R2() * 0.2, 1.2, 1.1, 5, 3.5);
      }
      for (let i = 0; i < 8; i++) {
        emit(x - sh * 1.4 + (R2() - 0.5) * 2, ry + 0.25, z - ch * 1.4 + (R2() - 0.5) * 2,
          vx + (R2() - 0.5) * 6, 3 + R2() * 4, vz + (R2() - 0.5) * 6, WHITE, 0.3, 0.7, 1.5, 12, 0.5);
      }
      shock(x, ry + 0.15, z, dust, 1.2, 7, 0.4, 0.55);
    } else if (kind === 'trick') {
      const tc = TIER_C[Math.min(3, Math.max(1, (tier != null ? tier : k.tier) | 0))];
      const y = ky + 0.9, vx = sh * fv * 0.7, vz = ch * fv * 0.7;
      emit(x, y, z, vx, 0, vz, WHITE, 0.22, 8, 1.8, 0, 0);
      for (let i = 0; i < 36; i++) {
        const zz = R2() * 2 - 1, a = R2() * Math.PI * 2, rr = Math.sqrt(1 - zz * zz), s = 8 + R2() * 4;
        emit(x, y, z, vx + Math.cos(a) * rr * s, zz * s + 1, vz + Math.sin(a) * rr * s,
          i % 5 === 0 ? WHITE : tc, 0.5 + R2() * 0.25, 1.3, 1.7, 2, 2.5);
      }
      // five-pointed star in the plane across the direction of travel (faces the chase camera)
      for (let p = 0; p < 5; p++) {
        const a = p / 5 * Math.PI * 2 + Math.PI / 2, dx = ch * Math.cos(a), dy = Math.sin(a), dz = -sh * Math.cos(a);
        for (let q = 0; q < 4; q++) {
          const s = 6 + q * 3.5;
          emit(x, y, z, vx + dx * s, dy * s, vz + dz * s, q === 3 ? WHITE : tc, 0.45, 1.5 - q * 0.15, 2, 0, 3);
        }
      }
      shock(x, ry + 0.15, z, tc, 1.5, 11, 0.5, 0.8);
    } else if (kind === 'volt') {
      const y = ky + 0.9, vx = sh * fv * 0.85, vz = ch * fv * 0.85;
      emit(x, y, z, vx, 0, vz, WHITE, 0.28, 11, 1.8, 0, 0);
      for (let i = 0; i < 34; i++) {
        const a = i / 34 * Math.PI * 2, s = 10 + R2() * 8, dx = Math.cos(a), dy = Math.sin(a);
        emit(x, y, z, vx + ch * dx * s, dy * s, vz - sh * dx * s, i % 4 ? col : WHITE, 0.5 + R2() * 0.25, 1.3, 1.8, 0, 2.4);
      }
      shock(x, ry + 0.2, z, col, 1.5, k.craft === 'arc' ? 40 : 14, k.craft === 'arc' ? 0.8 : 0.5, k.craft === 'arc' ? 0.4 : 0.8);
      if (k.craft === 'arc') shock(x, y, z, WHITE, 1, 32, 0.6, 0.8);
    } else if (kind === 'out') {
      const y = ky + 0.8;
      emit(x, y, z, 0, 0, 0, WHITE, 0.3, 16, 2.2, 0, 0);
      emit(x, y, z, 0, 1, 0, FIRE_C[0], 0.5, 11, 1.6, 0, 0);
      for (let i = 0; i < 40; i++) {
        const zz = R2() * 2 - 1, a = R2() * Math.PI * 2, rr = Math.sqrt(1 - zz * zz), s = 6 + R2() * 10;
        emit(x, y, z, Math.cos(a) * rr * s, Math.abs(zz) * s * 0.8 + 2, Math.sin(a) * rr * s,
          FIRE_C[i % 3], 0.5 + R2() * 0.4, 1.6 + R2() * 0.8, 1.5, -1.5, 2.2);
      }
      for (let i = 0; i < 26; i++) {
        const a = R2() * Math.PI * 2, s = 10 + R2() * 8;
        emit(x, y, z, Math.cos(a) * s, 6 + R2() * 10, Math.sin(a) * s, i % 3 ? col : WHITE, 0.9 + R2() * 0.5, 0.8, 1.4, 16, 0.6);
      }
      for (let i = 0; i < 14; i++) {
        const zz = R2() * 2 - 1, a = R2() * Math.PI * 2, rr = Math.sqrt(1 - zz * zz), s = 18 + R2() * 8;
        emit(x, y, z, Math.cos(a) * rr * s, zz * s, Math.sin(a) * rr * s, WHITE, 0.35, 0.6, 1.8, 6, 1);
      }
      shock(x, ry + 0.2, z, FIRE_C[1], 1.5, 26, 0.75, 0.9);
      shock(x, y, z, col, 1, 14, 0.45, 0.8);
      const dx = x - camera.position.x, dz = z - camera.position.z, d = Math.sqrt(dx * dx + dz * dz);
      if (d < 70) camShake = Math.max(camShake, 0.6 * (1 - d / 70));
    }
  };

  // ---------- broadcast ("tv") camera: trackside shots with cuts, every 3rd cut a helicopter follow ----------
  let camMode = 'chase';
  const tv = { x: 0, y: 0, z: 0, s: 0, heli: false, side: 1, t: 0, n: 0, force: true, focus: null, l: new THREE.Vector3(), fov: 45 };
  const tvLoc = { i: 0, lat: 0, s: 0 };
  R.setCamMode = (m) => {
    const nm = m === 'tv' ? 'tv' : 'chase';
    if (nm === camMode) return;
    camMode = nm; tv.force = true; tv.n = 0;
    if (nm === 'tv') { speedLines.visible = false; vig.visible = false; slI = 0; vigI = 0; slBoost = 0; }
  };
  R.getCamMode = () => camMode;
  R.cut = () => { tv.force = true; };
  function tvShot(kd) {
    const t = R.track, L = t.len, fresh = tv.force;
    tv.force = false; tv.t = 0; tv.n++;
    if (tv.n % 3 === 0) { tv.heli = true; tv.side = Math.random() < 0.5 ? -1 : 1; return; }
    tv.heli = false;
    let s = fresh ? kd + 45 + Math.random() * 35 : Math.max(tv.s + 60 + Math.random() * 60, kd + 35);
    if (s > kd + 200) s = kd + 60;
    let side = Math.random() < 0.5 ? -1 : 1, px = 0, pz = 0;
    for (let tries = 0; tries < 6; tries++) {
      if (tries === 4) s += 17;
      const p = t.posAt(s, side * (t.wall + (tries < 2 ? 4 + Math.random() * 6 : 3)));   // allocates; cuts are rare
      t.locate(p.x, p.z, -1, tvLoc);
      const own = Math.floor((((s % L) + L) % L) / t.step) % t.n;
      let di = Math.abs(tvLoc.i - own);
      if (di > t.n / 2) di = t.n - di;
      px = p.x; pz = p.z;
      if (di < 14 || Math.abs(tvLoc.lat) > t.wall + 2.5) break;      // not hovering over another stretch of road
      side = -side;
    }
    tv.side = side; tv.s = s; tv.x = px; tv.z = pz;
    // clear the walls of the stretch the craft drives through (hills would hide it from a low camera)
    let ym = yAtS(tvLoc.s);
    for (let d = -40; d <= 40; d += 8) { const v = yAtS(s + d); if (v > ym) ym = v; }
    tv.y = ym + 4 + Math.random() * 5;
  }
  function tvCamera(k, ky, dt) {
    if (!R.track || !R.track.posAt) return;
    if (tv.focus !== k) { tv.focus = k; tv.force = true; }
    const kd = k.dist || 0;
    tv.t += dt;
    let need = tv.force;
    if (!need) need = tv.heli ? tv.t > 4 : (tv.s - kd < -24 || tv.s - kd > 260 || tv.t > 15);
    const snap = need;
    if (need) tvShot(kd);
    const sh = Math.sin(k.h), ch = Math.cos(k.h);
    if (tv.heli) {
      const hx = k.x - sh * 15 + ch * tv.side * 6, hz = k.z - ch * 15 - sh * tv.side * 6;
      const hy = Math.max(ky, yAtS(kartS(k) - 15)) + 10;
      if (snap) { tv.x = hx; tv.y = hy; tv.z = hz; }
      else { const a = Math.min(1, dt * 2.6); tv.x += (hx - tv.x) * a; tv.y += (hy - tv.y) * a; tv.z += (hz - tv.z) * a; }
    }
    const lead = tv.heli ? 5 : 1.5, lx = k.x + sh * lead, ly = ky + 1, lz = k.z + ch * lead;
    if (snap) tv.l.set(lx, ly, lz);
    else { const a = Math.min(1, dt * (tv.heli ? 5 : 7)); tv.l.x += (lx - tv.l.x) * a; tv.l.y += (ly - tv.l.y) * a; tv.l.z += (lz - tv.l.z) * a; }
    const dx = k.x - tv.x, dy = ky - tv.y, dz = k.z - tv.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    const fT = tv.heli ? 52 : 55 - 20 * clamp01((d - 12) / 80);
    if (snap) tv.fov = fT; else tv.fov += (fT - tv.fov) * Math.min(1, dt * 3);
    camera.position.set(tv.x, tv.y, tv.z);
    camera.lookAt(tv.l);
    if (Math.abs(camera.fov - tv.fov) > 0.05) { camera.fov = tv.fov; camera.updateProjectionMatrix(); }
  }

  // Victory celebration: confetti around the focus craft + fireworks in the sky ahead (~2.5 s).
  R.celebrate = (color) => {
    celebCol.set(typeof color === 'string' || typeof color === 'number' ? color : '#ffd60a');
    celebT = 0; celebCf = 0; celebFw = 0;
  };
  function confetti(k, n) {
    const sh = Math.sin(k.h), ch = Math.cos(k.h), fwd = Math.max(0, k.speed) * 0.85, ky = kartY(k);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, r = Math.random() * 1.6, out = 2 + Math.random() * 5;
      const ca = Math.cos(a), sa = Math.sin(a);
      emit(k.x + ca * r, ky + 1.2 + Math.random(), k.z + sa * r,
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
    const cy = camera.position.y + 7.5 + Math.random() * 7;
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
  let raceMax = C.MAX;
  function updateFx(k, col, dt) {
    const live = !!k && !k.finished;
    const boosting = live && k.boostT > 0;
    const speed = k ? Math.max(0, k.speed) : 0, sp01 = Math.min(1.35, speed / raceMax);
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
      if (k.gone || k.out === true || k === focus) { s.visible = false; continue; }
      const ky = t.c ? t.c.ky : kartY(k);
      const dx = k.x - cp.x, dy = ky + 2.4 - cp.y, dz = k.z - cp.z;
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      const front = dx * camFwd.x + dy * camFwd.y + dz * camFwd.z > 0.5;
      const a = front ? sstep(6, 10, d) * (1 - sstep(70, 110, d)) : 0;
      if (a < 0.02) { s.visible = false; continue; }
      s.visible = true;
      s.material.opacity = a;
      const h = 0.6 + 0.075 * d;     // grows with distance so it stays legible from 15 to 80 m
      s.scale.set(h * 4, h, 1);
      s.position.set(k.x, ky + 2.2 + Math.sin(time * 3 + k.slot) * 0.07 + (k.hop || 0) * 0.35, k.z);
    }
  }

  // Wingtip ribbons: two fading strips through the last RBN wingtip positions, one history point every 1/40 s.
  const RBN = 7;
  function tickRibbon(c, k, ky, sh, ch, near, dt) {
    const on = k.glide && c.wingA > 0.5 && near;
    let r = c.rib;
    if (!r) {
      if (!on) return;
      const g = new THREE.BufferGeometry(), idx = [], n = RBN * 4;
      for (let d = 0; d < 2; d++) for (let i = 0; i < RBN - 1; i++) { const a = (d * RBN + i) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
      g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
      g.setIndex(idx);
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      m.frustumCulled = false;
      dyn.add(m);
      r = c.rib = { m, h: new Float32Array(RBN * 6), n: 0, a: 0, t: 0 };
    }
    r.a += ((on ? 1 : 0) - r.a) * Math.min(1, dt * (on ? 8 : 6));
    if (r.a < 0.02 && !on) { r.m.visible = false; r.n = 0; return; }
    r.m.visible = c.g.visible || on;
    const H = r.h, bank = k.lean - (k.steer || 0) * 0.42 * c.wingA, cb = Math.cos(bank) * 3.75, sb = Math.sin(bank) * 3.75;
    r.t += dt;
    if (r.n === 0 || r.t >= 1 / 40) { r.t = 0; H.copyWithin(6, 0, (RBN - 1) * 6); r.n = Math.min(RBN, r.n + 1); }
    for (let d = 0; d < 2; d++) {
      const q = d ? 1 : -1, o = d * 3;
      H[o] = k.x + ch * q * cb - sh * 1.6; H[o + 1] = ky + 1.35 + q * sb; H[o + 2] = k.z - sh * q * cb - ch * 1.6;
    }
    const P = r.m.geometry.attributes.position, K = r.m.geometry.attributes.color, p = P.array, v = K.array;
    for (let d = 0; d < 2; d++) for (let i = 0; i < RBN; i++) {
      const s = Math.min(i, r.n - 1) * 6 + d * 3, o = (d * RBN + i) * 6, f = 1 - i / (RBN - 1), w = 0.03 + 0.07 * f, b = f * f * r.a * 0.7;
      p[o] = p[o + 3] = H[s]; p[o + 1] = H[s + 1] - w; p[o + 4] = H[s + 1] + w; p[o + 2] = p[o + 5] = H[s + 2];
      const cr = (0.5 + c.col.r * 0.5) * b, cg = (0.5 + c.col.g * 0.5) * b, cc = (0.5 + c.col.b * 0.5) * b;
      v[o] = v[o + 3] = cr; v[o + 1] = v[o + 4] = cg; v[o + 2] = v[o + 5] = cc;
    }
    P.needsUpdate = K.needsUpdate = true;
  }

  // Volt Drive visuals. c.abA eases 0 → 1 while the ability runs.
  function tickAbility(c, k, dt) {
    const on = k.abT > 0 ? k.ab : '';
    if (on) c.abId = on;
    c.abA += ((on ? 1 : 0) - c.abA) * Math.min(1, dt * 8);
    if (!on && c.abA < 0.02) {
      if (c.abId) {
        c.abId = ''; c.abA = 0; c.aura.visible = false; c.body.scale.setScalar(1);
        if (c.spear) c.spear.visible = false;
        setGhostly(c, 1);
      }
      return;
    }
    if (!c.abId) return;
    const a = c.abA, id = c.abId, pulse = 0.5 + 0.5 * Math.sin(time * 16);
    if (id === 'wisp') setGhostly(c, 1 - 0.68 * a);
    if (id === 'bastion') c.body.scale.setScalar(1 + 0.45 * a);
    if (id === 'lance') {
      if (!c.spear) {
        c.spear = new THREE.Mesh(spearGeo, new THREE.MeshBasicMaterial({ color: c.col, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
        c.g.add(c.spear);
      }
      c.spear.visible = true;
      c.spear.scale.set(0.6 + 0.4 * a, 0.6 + 0.4 * a, a);
      c.spear.material.opacity = (0.2 + 0.14 * pulse) * a;
      c.spear.rotation.z = time * 6;
    } else {
      c.aura.visible = true;
      const sz = id === 'bastion' ? 1.35 : 1;
      c.aura.scale.setScalar(sz * (0.8 + 0.2 * a + 0.04 * pulse));
      c.aura.material.opacity = (id === 'bastion' ? 0.26 : id === 'wisp' ? 0.1 : 0.15) * a * (0.75 + 0.25 * pulse);
    }
  }
  function setGhostly(c, o) {
    for (const n of CRAFT_SLOTS) {
      const m = c.mats[n], t = o < 0.99;
      if (m.transparent !== t) { m.transparent = t; m.depthWrite = !t; m.needsUpdate = true; }
      m.opacity = o;
    }
  }

  // Update scene from race state. focus = craft the camera follows.
  R.update = (race, focus, dt) => {
    time += dt;
    raceMax = race.max || C.MAX;
    tickSky(raceSky, dt);
    if (showRoot && showRoot.visible) showRoot.visible = false;
    setShowView(false);
    if (R.padMat) R.padMat.opacity = 0.6 + 0.4 * Math.sin(time * 8);
    const cpos = camera.position;
    let focusCol = null, focusC = null;
    for (const c of craft) {
      const k = c.k;
      if (k.gone || k.out === true) { c.g.visible = false; c.under.visible = false; if (c.rib) c.rib.m.visible = false; c.sAcc = 0; c.bAcc = 0; continue; }
      // heights: ky = craft ground point (grounded or airborne), ry = road surface below it
      const ks = kartS(k), ry = yAtS(ks), ky = Number.isFinite(k.y) ? k.y : ry;
      c.ky = ky; c.ry = ry;
      if (k === focus) { focusCol = c.col; focusC = c; }
      const bob = k.air ? 0 : Math.sin(time * 3 + k.slot) * 0.07;
      c.g.position.set(k.x, ky + 0.75 + bob + (k.hop || 0) * 0.35, k.z);
      const sp = slopePitch(ks, k.h);
      c.pv += ((Number.isFinite(k.pitch) ? k.pitch : sp) - c.pv) * Math.min(1, dt * 12);
      // trick: one full barrel roll around the forward axis as k.trick goes 0 → 1
      const roll = k.trick > 0 ? smooth01(k.trick) * Math.PI * 2 * (k.trickDir < 0 ? -1 : k.trickDir > 0 ? 1 : (k.slot & 1 ? -1 : 1)) : 0;
      const flip = k.trickKind === 1;      // no steering → backflip, steering → barrel roll
      c.g.rotation.set(-c.pv - (flip ? Math.abs(roll) : 0), k.h, flip ? 0 : roll, 'YXZ');
      // gliding: wings unfold and the craft banks into the turn
      c.wingA += ((k.glide ? 1 : 0) - c.wingA) * Math.min(1, dt * (k.glide ? 9 : 14));
      c.wing.visible = c.wingA > 0.03;
      if (c.wing.visible) c.wing.scale.set(c.wingA, 0.4 + 0.6 * c.wingA, 0.6 + 0.4 * c.wingA);
      c.body.rotation.set(0, k.yawVis + k.spin, k.lean - (k.steer || 0) * 0.42 * c.wingA, 'YXZ');
      tickAbility(c, k, dt);
      const boosting = k.boostT > 0, sp01 = Math.min(1.35, Math.max(0, k.speed) / raceMax);
      const rz = k.ab === 'razor' ? 1.5 : 1, fl = rz * (boosting ? 1.5 : 0.25 + sp01 * 0.6) * (0.85 + Math.random() * 0.3);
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
      c.g.visible = !(k.inv > 0 && !k.ab && k.spinT <= 0 && Math.floor(time * 14) % 2 === 0);
      // underglow stays on the road below; shrinks and fades with height above it
      const af = sstep(0.2, 7, ky - ry), us = 1 - 0.5 * af;
      c.under.visible = c.g.visible;
      c.under.position.set(k.x, ry + 0.25, k.z);
      c.under.rotation.set(-sp, k.h, 0, 'YXZ');
      c.under.scale.set(c.u0 * us, 1, c.u1 * us);
      c.under.material.opacity = 0.55 * (1 - 0.85 * af);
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
          emit(k.x - sh * 1.4 + ch * side * 1.1, ky + 0.25, k.z - ch * 1.4 - sh * side * 1.1,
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
            emit(bx, ky + 0.5, bz, vx + Math.cos(a) * s, 1 + Math.random() * 3, vz + Math.sin(a) * s,
              TIER_C[tr], 0.35 + Math.random() * 0.15, 1.2 + tr * 0.15, 1.6, 4, 2);
          }
        }
      } else c.sAcc = 0;
      c.pt = tr;
      tickRibbon(c, k, ky, sh, ch, near, dt);
      const pal = k === race.local ? trailCols : null;
      if (boosting && near) {
        c.bAcc = Math.min(6, c.bAcc + 48 * dt);
        while (c.bAcc >= 1) {
          c.bAcc -= 1;
          // carried along at ~80% of craft speed so the trail stays short and never washes over the chase camera
          const fv = Math.max(0, k.speed) * 0.8;
          emit(k.x - sh * 2.2 + (Math.random() - 0.5) * 0.6, ky + 0.7, k.z - ch * 2.2 + (Math.random() - 0.5) * 0.6,
            sh * fv + (Math.random() - 0.5) * 2, Math.random() * 1.5, ch * fv + (Math.random() - 0.5) * 2, pal ? pal[(Math.random() * pal.length) | 0] : c.col, pal ? 0.34 : 0.28, pal ? 0.8 : 0.6);
        }
      } else c.bAcc = 0;
      if (k.stormT > 0 && near && Math.random() < 0.5) emit(k.x + (Math.random() - 0.5) * 3, ky + 1 + Math.random() * 2, k.z + (Math.random() - 0.5) * 3, 0, 3, 0, STORM_C, 0.3);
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
      m.position.y = (boxY[i] || 0) + 1.5 + Math.sin(time * 2 + i) * 0.2;
    }
    for (let i = 0; i < trapPool.length; i++) {
      const m = trapPool[i], t = race.traps[i];
      m.visible = !!t;
      if (t) {
        // legacy traps without y: road height looked up once and cached on the trap
        if (!Number.isFinite(t.y) && !Number.isFinite(t.__ry)) t.__ry = roadYXZ(t.x, t.z, -1);
        m.position.set(t.x, (Number.isFinite(t.y) ? t.y : t.__ry) + 0.9, t.z);
        m.rotation.y = time * 3; m.scale.setScalar(1 + 0.2 * Math.sin(time * 10));
      }
    }
    for (let i = 0; i < boltPool.length; i++) {
      const m = boltPool[i], b = race.bolts[i];
      m.visible = !!b;
      if (b) {
        const by = (Number.isFinite(b.y) ? b.y : yAtS(b.s || 0)) + 0.9;
        m.position.set(b.x, by, b.z); m.rotation.set(-slopePitch(b.s || 0, b.h), b.h, 0, 'YXZ');
        emit(b.x, by, b.z, (Math.random() - 0.5) * 4, 1, (Math.random() - 0.5) * 4, BOLT_C, 0.3);
      }
    }

    // chase camera
    tickShocks(dt);
    const k = focus;
    if (!k) {
      updateFx(null, null, dt);
      updateTags(null);
      runCeleb(dt, null);
      themeTick(dt);
      return;
    }
    const ks = kartS(k), ky = focusC ? focusC.ky : kartY(k), air = !!k.air;
    const boosting = k.boostT > 0, sp01 = Math.min(1.35, Math.max(0, k.speed) / raceMax);
    // boost-start kick (FOV punch + small shake) on the 0 → >0 edge
    if (k !== kickFocus) { kickFocus = k; wasBoost = boosting; }
    else if (boosting && !wasBoost && !k.finished) { kickT = KICK_T; camShake = Math.max(camShake, 0.15); }
    wasBoost = boosting;
    kickT = Math.max(0, kickT - dt);

    camH += Math.atan2(Math.sin(k.h - camH), Math.cos(k.h - camH)) * Math.min(1, dt * (race.state === 'count' ? 1.3 : k.spinT > 0 ? 2 : 5.5));
    const back = 8.4 + sp01 * 1.2 + (boosting ? 1.4 : 0) + glideA * 2.2, up = 3.6, gl = !!k.glide;
    glideA += ((gl ? 1 : 0) - glideA) * Math.min(1, dt * 2.2);
    const tx = k.x - Math.sin(camH) * back, tz = k.z - Math.cos(camH) * back;
    const a = Math.min(1, dt * (race.state === 'count' ? 1.6 : 9));
    camPos.x += (tx - camPos.x) * a; camPos.z += (tz - camPos.z) * a;
    // height is followed separately and smoothly (no jitter over crests); a little extra lift while airborne
    camLift += ((gl ? 0.2 : air ? 1.6 : 0) - camLift) * Math.min(1, dt * 2.5);
    let ty = ky + up + camLift;
    const yb = yAtS(ks - back) + 1.5;            // never sink into the road behind the craft
    if (ty < yb) ty = yb;
    camPos.y += (ty - camPos.y) * Math.min(1, dt * (gl ? 8 : air ? 3 : 5));
    camLook.x += (k.x + Math.sin(k.h) * 7 - camLook.x) * Math.min(1, dt * 12);
    camLook.z += (k.z + Math.cos(k.h) * 7 - camLook.z) * Math.min(1, dt * 12);
    // look slightly ahead: blend the craft height with the road ~9 m further on
    // in flight: stay level with the craft and lead slightly into a climb or dive
    const lyT = gl ? ky + 1.6 + clamp01(Math.abs(k.vy || 0) / 14) * Math.sign(k.vy || 0) * 1.4 : 0.5 * (ky + (air ? ky : yAtS(ks + 9))) + 1.4;
    camLook.y += (lyT - camLook.y) * Math.min(1, dt * (gl ? 9 : 6));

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
      cx += (ox - cx) * wb; cy += (ky + 3.2 - cy) * wb; cz += (oz - cz) * wb;
      lx += (k.x - lx) * wb; ly += (ky + 1.5 - ly) * wb; lz += (k.z - lz) * wb;
    }
    const fovT = (66 + sp01 * 8 + (boosting ? 10 : 0)) * (1 - wb) + 58 * wb;
    fov += (fovT - fov) * Math.min(1, dt * (fovT > fov ? 6 : 2));
    if (camMode === 'tv') {
      tvCamera(k, ky, dt);
      speedLines.visible = false; vig.visible = false; slI = 0; vigI = 0; slBoost = 0;
    } else {
      camera.position.set(cx + sx, cy + sy + (boosting ? Math.random() * 0.05 * (1 - wb) : 0), cz);
      tmpV.set(lx, ly, lz);
      camera.lookAt(tmpV);
      camera.rotateZ((-k.steer * 0.045 * sp01 - (k.driftAmt || 0) * k.driftDir * 0.05 - (k.steer || 0) * 0.03 * glideA) * (1 - wb));
      const kk = kickT / KICK_T, fovF = fov + 4 * kk * kk;
      if (Math.abs(camera.fov - fovF) > 0.05) { camera.fov = fovF; camera.updateProjectionMatrix(); }
      updateFx(k, focusCol, dt);
    }
    if (R.sky) R.sky.position.copy(camera.position);

    updateTags(k);
    runCeleb(dt, k);
    themeTick(dt);
  };

  // Slow orbit for menus (or a close turntable shot while the garage showcase is active).
  R.orbit = (dt) => {
    time += dt;
    if (dyn) cleanupRace();
    tickSky(menuSky, dt);
    speedLines.visible = false; vig.visible = false; celebT = -1;
    tickShocks(dt);
    const t = R.track;
    if (!t) return;
    if (show.active && show.c && showRoot) tickShowcase(dt);
    else if (preview && TH && TH.bounds) {
      // course-studio overview: slow high orbit framing the whole layout
      setShowView(false);
      const Bd = TH.bounds, D = Bd.r * 1.5 + 40, a = time * 0.1;
      camera.position.set(Bd.cx + Math.sin(a) * D * 0.68, Bd.cy + D * 0.72, Bd.cz + Math.cos(a) * D * 0.68);
      camera.lookAt(Bd.cx, Bd.cy, Bd.cz);
      if (camera.fov !== 50) { camera.fov = 50; camera.updateProjectionMatrix(); }
      const fg = scene.fog, f0 = TH.fog0;
      if (fg && f0) {
        if (fg.isFogExp2) fg.density = Math.min(f0.density, 0.8 / D);
        else { fg.near = Math.max(f0.near, D * 0.6); fg.far = Math.max(f0.far, D * 2.4); }
      }
    } else {
      setShowView(false);
      // glide along the course a few metres off the centreline, 9 m above the road
      const L = t.len, s = (time * 9 * t.step) % L, i = Math.floor(s / t.step) % t.n, f = s - i * t.step;
      const j = (i + 30) % t.n;
      camera.position.set(t.px[i] + t.tx[i] * f + t.nx[i] * 4, yAtS(s) + 9 + Math.sin(time * 0.3) * 3, t.pz[i] + t.tz[i] * f + t.nz[i] * 4);
      camera.lookAt(t.px[j], yAtS(j * t.step) + 2, t.pz[j]);
      if (camera.fov !== 75) { camera.fov = 75; camera.updateProjectionMatrix(); }
    }
    if (R.sky) R.sky.position.copy(camera.position);
    themeTick(dt);
  };

  // Course studio: load a track and frame it from high above (orbit() does the overview). null = back to the menu orbit.
  R.previewTrack = (track) => {
    if (track) { R.loadTrack(track); preview = true; return; }
    preview = false;
    const fg = scene.fog, f0 = TH && TH.fog0;
    if (fg && f0) { if (fg.isFogExp2) fg.density = f0.density; else { fg.near = f0.near; fg.far = f0.far; } }
  };

  R.render = () => { if (useBloom && composer) composer.render(); else renderer.render(scene, camera); };

  await R.setQuality(quality);
  return R;
}
