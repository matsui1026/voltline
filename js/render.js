// Three.js renderer: neon city, track ribbon, hover craft, effects, chase camera.
import * as THREE from 'three';
import { C } from './sim.js?v=7';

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
  let craft = [];            // [{k, g, body, flame, shield, under, col, sAcc, bAcc, pt}]
  let tags = [];             // [{k, s, tex}]
  let boxMeshes = [], trapPool = [], boltPool = [];
  let ghost = null;
  let camH = 0, camShake = 0, fov = 70, time = 0;
  const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
  const tmpV = new THREE.Vector3(), camFwd = new THREE.Vector3();
  let resScale = 1;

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

  scene.add(new THREE.HemisphereLight(0x8fb4ff, 0x1a0830, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 1.4);
  sun.position.set(0.4, 1, 0.3);
  scene.add(sun);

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

  R.loadTrack = (track) => {
    const def = track.def;
    if (world) { scene.remove(world); world.traverse(o => { if (o.geometry) o.geometry.dispose(); }); }
    world = new THREE.Group();
    scene.add(world);
    scene.fog = new THREE.Fog(def.fog, def.fogNear || 120, def.fogFar || 1100);
    renderer.setClearColor(def.fog);
    const A = def.colA, B = def.colB, theme = def.theme || 'city';
    R.bloomCfg = def.bloom || [0.42, 0.72];
    if (bloom) { bloom.strength = R.bloomCfg[0]; bloom.threshold = R.bloomCfg[1]; }
    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    // sky dome
    const sky = new THREE.Mesh(new THREE.SphereGeometry(3500, 24, 12), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color(def.skyTop) }, hor: { value: new THREE.Color(def.skyHorizon) }, low: { value: new THREE.Color(def.fog) } },
      vertexShader: 'varying vec3 p; void main(){ p=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: 'varying vec3 p; uniform vec3 top; uniform vec3 hor; uniform vec3 low; void main(){ float h=clamp(p.y,0.0,1.0); vec3 c=mix(hor,top,pow(h,0.45)); c=mix(low,c,smoothstep(0.0,0.08,p.y)); gl_FragColor=vec4(c,1.0); }',
    }));
    world.add(sky);
    R.sky = sky;
    // stars
    const sp = new Float32Array(900 * 3);
    for (let i = 0; i < 900; i++) {
      const a = Math.random() * Math.PI * 2, y = 0.08 + Math.random() * 0.9, r = Math.sqrt(1 - y * y);
      sp.set([Math.cos(a) * r * 3200, y * 3200, Math.sin(a) * r * 3200], i * 3);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    if (theme !== 'ice') world.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: theme === 'void' ? 0xff9aa8 : 0xcfe8ff, size: 2.2, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.8 })));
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
    if (theme === 'city' || theme === 'desert') world.add(planet);

    // ground grid
    const gridT = canvasTex(128, 128, (g) => {
      g.fillStyle = def.ground || '#05060d'; g.fillRect(0, 0, 128, 128);
      g.strokeStyle = def.grid || B; g.globalAlpha = theme === 'ice' ? 0.7 : 0.55; g.lineWidth = 2; g.strokeRect(0, 0, 128, 128);
    }, true);
    gridT.repeat.set(260, 260); gridT.anisotropy = maxAniso;
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(7000, 7000), new THREE.MeshBasicMaterial({ map: gridT }));
    ground.rotation.x = -Math.PI / 2; ground.position.y = -0.6;
    world.add(ground);

    // road
    const shoulder = (track.wall - track.half) / (2 * track.wall);
    const roadT = canvasTex(512, 256, (g, w, h) => {
      g.fillStyle = '#0a0c16'; g.fillRect(0, 0, w, h);
      const sw = shoulder * w;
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
      const i = Math.floor((a + 0.5) / NA * track.n);
      const m = new THREE.Mesh(archG, a % 2 ? mA : mB);
      m.position.set(track.px[i], 0, track.pz[i]);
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
    gate.position.set(track.px[0], 0, track.pz[0]);
    gate.rotation.y = track.heading[0];
    world.add(gate);

    // boost pads
    const padT = canvasTex(128, 128, (g) => {
      g.strokeStyle = '#ffc531'; g.lineWidth = 12; g.lineJoin = 'miter';
      for (let y = 20; y < 128; y += 36) { g.beginPath(); g.moveTo(14, y + 30); g.lineTo(64, y); g.lineTo(114, y + 30); g.stroke(); }
    });
    const padM = new THREE.MeshBasicMaterial({ map: padT, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    R.padMat = padM;
    for (const p of track.pads) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 7), padM);
      m.rotation.set(-Math.PI / 2, 0, Math.PI - p.h, 'YXZ');
      m.rotation.set(0, 0, 0);
      m.geometry = m.geometry.clone().rotateX(Math.PI / 2);
      m.rotation.y = p.h;
      m.position.set(p.x, 0.06, p.z);
      world.add(m);
    }

    // scenery: city towers / desert mesas / ice crystals / floating void monoliths
    const NB = quality === 'high' ? 260 : 150;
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
    const mat = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), po = new THREE.Vector3(), eu = new THREE.Euler();
    let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
    for (let i = 0; i < track.n; i++) {
      minX = Math.min(minX, track.px[i]); maxX = Math.max(maxX, track.px[i]);
      minZ = Math.min(minZ, track.pz[i]); maxZ = Math.max(maxZ, track.pz[i]);
    }
    const clear = (track.wall + 22) ** 2;
    let placed = 0, tries = 0;
    while (placed < NB && tries++ < NB * 30) {
      const x = minX - 320 + Math.random() * (maxX - minX + 640), z = minZ - 320 + Math.random() * (maxZ - minZ + 640);
      const w = 14 + Math.random() * 26, d = 14 + Math.random() * 26;
      let ok = true;
      const lim = clear + (w * w + d * d) / 4 + 2 * Math.sqrt(clear) * Math.hypot(w, d) / 2;
      for (let i = 0; i < track.n; i += 4) {
        const dx = x - track.px[i], dz = z - track.pz[i];
        if (dx * dx + dz * dz < lim) { ok = false; break; }
      }
      if (!ok) continue;
      const rr = Math.random();
      if (theme === 'desert') {
        po.set(x, -0.6, z); sc.set(w * 1.6, 8 + rr * rr * 70, d * 1.6); q.setFromEuler(eu.set(0, rr * 6, 0));
        tmpC.setHSL(0.02 + Math.random() * 0.06, 0.55, 0.22 + Math.random() * 0.2);
      } else if (theme === 'ice') {
        po.set(x, -0.6, z); sc.set(w * 0.7, 20 + rr * rr * 160, d * 0.7); q.setFromEuler(eu.set((Math.random() - 0.5) * 0.5, rr * 6, (Math.random() - 0.5) * 0.5));
        tmpC.setHSL(0.53 + Math.random() * 0.1, 0.6, 0.62 + Math.random() * 0.25);
      } else if (theme === 'void') {
        const h = 30 + rr * 120;
        po.set(x, 20 + Math.random() * 90 + h / 2, z); sc.set(w * 0.35, h, d * 0.35); q.setFromEuler(eu.set((Math.random() - 0.5) * 0.6, rr * 6, (Math.random() - 0.5) * 0.6));
        tmpC.setHSL(0.95 + Math.random() * 0.1, 0.4, 0.5 + Math.random() * 0.4);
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
    R.track = track;
  };

  function buildCraft(color) {
    const g = new THREE.Group(), body = new THREE.Group();
    g.add(body);
    const hullG = new THREE.BoxGeometry(1.5, 0.42, 3.4, 1, 1, 2);
    const hp = hullG.attributes.position;
    for (let i = 0; i < hp.count; i++) {
      const z = hp.getZ(i);
      if (z > 1) { hp.setX(i, hp.getX(i) * 0.25); hp.setY(i, hp.getY(i) * 0.4 - 0.08); }
      else if (z < -1) hp.setY(i, hp.getY(i) * 1.25 + 0.05);
    }
    hullG.computeVertexNormals();
    const dark = new THREE.MeshPhongMaterial({ color: 0x232a3f, specular: 0x99bbff, shininess: 80, flatShading: true });
    const col = new THREE.MeshPhongMaterial({ color, emissive: color, emissiveIntensity: 0.35, flatShading: true });
    const lit = new THREE.MeshBasicMaterial({ color });
    body.add(new THREE.Mesh(hullG, dark));
    const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 8), new THREE.MeshPhongMaterial({ color: 0x0a1020, specular: 0xffffff, shininess: 120 }));
    canopy.scale.set(0.9, 0.55, 1.7); canopy.position.set(0, 0.28, -0.1); body.add(canopy);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 2.9), lit);
    stripe.position.set(0, 0.24, 0.1); stripe.rotation.x = 0.06; body.add(stripe);
    for (const s of [-1, 1]) {
      const pod = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.36, 2.1), col);
      pod.position.set(s * 1.05, -0.05, -0.5); body.add(pod);
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.55, 0.9), col);
      fin.position.set(s * 1.05, 0.35, -1.2); fin.rotation.x = -0.3; body.add(fin);
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.1, 0.6), dark);
      strut.position.set(s * 0.65, -0.02, -0.5); body.add(strut);
      const jet = new THREE.Mesh(new THREE.CircleGeometry(0.2, 10), new THREE.MeshBasicMaterial({ color: 0xffffff }));
      jet.position.set(s * 1.05, -0.05, -1.56); jet.rotation.y = Math.PI; body.add(jet);
    }
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.42, 2.4, 8).rotateX(-Math.PI / 2).translate(0, 0, -1.2),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
    flame.position.set(0, 0, -1.6); body.add(flame);
    const under = new THREE.Mesh(new THREE.PlaneGeometry(5, 6).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: glow, color, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
    under.position.y = -0.5; g.add(under);
    const shield = new THREE.Mesh(new THREE.IcosahedronGeometry(2.3, 1),
      new THREE.MeshBasicMaterial({ color: 0x66f0ff, wireframe: true, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
    shield.visible = false; g.add(shield);
    return { g, body, flame, shield, under };
  }

  // Dispose a subtree's GPU resources (shared textures like `glow` are left alone).
  function disposeTree(root) {
    root.traverse(o => {
      if (o.geometry && !o.isSprite) o.geometry.dispose();   // Sprite geometry is shared by three.js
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

  R.setRace = (race) => {
    cleanupRace();
    dyn = new THREE.Group();
    scene.add(dyn);
    craft = race.karts.map(k => {
      const c = buildCraft(k.color);
      c.k = k;
      c.col = new THREE.Color(k.color);
      c.sAcc = 0; c.bAcc = 0; c.pt = k.tier | 0;
      dyn.add(c.g);
      return c;
    });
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

  // Translucent ghost craft for time trial.
  R.setGhost = (on) => {
    if (!dyn) return;
    if (ghost) { dyn.remove(ghost.g); disposeTree(ghost.g); ghost = null; }
    if (!on) return;
    ghost = buildCraft('#ffffff');
    ghost.g.traverse(o => {
      if (o.material) { const m = o.material; o.material = m.clone(); m.dispose(); o.material.transparent = true; o.material.opacity = 0.28; o.material.depthWrite = false; }
    });
    ghost.flame.visible = false; ghost.under.visible = false;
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
      c.flame.scale.set(boosting ? 1.5 : 1, boosting ? 1.5 : 1, fl);
      c.flame.material.color.copy(boosting ? WHITE : c.col);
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
  };

  // Slow orbit for menus.
  R.orbit = (dt) => {
    time += dt;
    if (dyn) cleanupRace();
    speedLines.visible = false; vig.visible = false; celebT = -1;
    const t = R.track;
    if (!t) return;
    const i = Math.floor((time * 9) % t.n), j = (i + 30) % t.n;
    camera.position.set(t.px[i] + t.nx[i] * 4, 9 + Math.sin(time * 0.3) * 3, t.pz[i] + t.nz[i] * 4);
    camera.lookAt(t.px[j], 2, t.pz[j]);
    if (camera.fov !== 75) { camera.fov = 75; camera.updateProjectionMatrix(); }
    if (R.sky) R.sky.position.copy(camera.position);
  };

  R.render = () => { if (useBloom && composer) composer.render(); else renderer.render(scene, camera); };

  await R.setQuality(quality);
  return R;
}
