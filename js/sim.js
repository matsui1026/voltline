// Race simulation: craft physics, drift boosts, items, AI, and network state hooks.
import { wrapAngle } from './track.js?v=11';

export const C = {
  MAX: 43, ACC: 24, BRAKE: 55, TURN: 1.5, KMH: 6,
  TIER: [0.6, 1.4, 2.4], TIER_BOOST: [0, 0.7, 1.3, 2.2],
  RADIUS: 1.5,
  G: 30,          // arcade gravity (m/s²) — short, snappy jumps
  SLOPE: 8.5,     // how much hills speed you up / slow you down
  TRICK_T: 0.42,  // seconds for a full trick roll in the air
  CEIL: 15,       // flight ceiling above the road (m)
  CLIMB: 12, SINK: -4, DIVE: -14,     // glide vertical speeds (m/s)
  FOLLOW: 1.3,                        // hands off: how fast a glide settles onto the height of the next ring (m/s)
  STRAFE: 9,                          // direct sideways speed at full steer while gliding (m/s)
  RING_R: 4.4,    // generous ring radius
};
// ---- race rules the player can mix freely ----
export const RULES = {
  cls: { club: 0.86, pro: 1, volt: 1.18 },      // speed class: everything (speed, grip, acceleration) scales together
  items: ['on', 'off', 'chaos'],
  grav: { normal: 1, low: 0.5 },
  flight: ['gates', 'off', 'all'],              // launch gates / ground only / fly the whole race
};
export const DEFAULT_RULES = { cls: 'pro', items: 'on', grav: 'normal', flight: 'gates' };
export function normRules(r) {
  r = r && typeof r === 'object' ? r : {};
  return {
    cls: typeof r.cls === 'string' && Object.prototype.hasOwnProperty.call(RULES.cls, r.cls) ? r.cls : 'pro',
    items: RULES.items.includes(r.items) ? r.items : 'on',
    grav: r.grav === 'low' ? 'low' : 'normal',
    flight: RULES.flight.includes(r.flight) ? r.flight : 'gates',
  };
}
// ---- Volt Drive: one signature ability per craft. t = duration (0 = instant), top = top-speed multiplier while active ----
export const VOLTS = {
  arc: { name: 'PULSE', jp: '周囲の機体を弾き飛ばす衝撃波', t: 0, top: 1 },
  lance: { name: 'RAIL DRIVE', jp: '3秒間の超加速', t: 3, top: 1.28 },
  wisp: { name: 'PHASE', jp: '透明化して攻撃も機体もすり抜ける', t: 4.5, top: 1.2 },
  razor: { name: 'OVERCHARGE', jp: 'ドリフトが一瞬で溜まる', t: 6, top: 1.12 },
  bastion: { name: 'TITAN', jp: '無敵化して触れた相手を弾く', t: 4.5, top: 1.12 },
  halo: { name: 'SKYBURST', jp: 'どこからでも飛び立つ', t: 5, top: 1.3 },
};
export const COLORS = ['#22e6ff', '#ff2bd6', '#ffc531', '#7cff4f', '#ff6a3d', '#a78bfa'];
// Selectable craft. stats are the 1–5 bars shown in the garage; the multipliers are what the physics uses.
// Differences are deliberately small (±5% top speed) so every craft can win; they change how a race feels.
export const CRAFTS = [
  { id: 'arc', name: 'ARC', sub: 'バランス型', stats: { speed: 3, accel: 3, handling: 3, drift: 3, weight: 3 }, top: 1, acc: 1, turn: 1, charge: 1, mass: 1 },
  { id: 'lance', name: 'LANCE', sub: '最高速型', stats: { speed: 5, accel: 2, handling: 2, drift: 3, weight: 4 }, top: 1.045, acc: 0.84, turn: 0.93, charge: 1, mass: 1.2 },
  { id: 'wisp', name: 'WISP', sub: '加速・軽量型', stats: { speed: 2, accel: 5, handling: 4, drift: 3, weight: 1 }, top: 0.965, acc: 1.22, turn: 1.06, charge: 1, mass: 0.75 },
  { id: 'razor', name: 'RAZOR', sub: 'ドリフト型', stats: { speed: 3, accel: 3, handling: 3, drift: 5, weight: 2 }, top: 0.985, acc: 1, turn: 1, charge: 1.22, mass: 0.9 },
  { id: 'bastion', name: 'BASTION', sub: '重量級', stats: { speed: 4, accel: 2, handling: 2, drift: 2, weight: 5 }, top: 1.025, acc: 0.86, turn: 0.94, charge: 0.92, mass: 1.45 },
  { id: 'halo', name: 'HALO', sub: 'ハンドリング型', stats: { speed: 2, accel: 4, handling: 5, drift: 3, weight: 2 }, top: 0.97, acc: 1.1, turn: 1.12, charge: 1, mass: 0.9 },
];
export const craftById = id => CRAFTS.find(c => c.id === id) || CRAFTS[0];
export const AI_NAMES = ['VEGA', 'NOVA', 'ORION', 'LYRA', 'ATLAS', 'ECHO'];
export const ITEM_LABEL = { surge: 'SURGE', bolt: 'BOLT', trap: 'TRAP', aegis: 'AEGIS', overdrive: 'OVERDRIVE', storm: 'STORM' };

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const loc = { i: 0, lat: 0, s: 0 };
const NO_INPUT = { steer: 0, accel: false, brake: false, drift: false, climb: false, item: false, volt: false, launch: false };

function pickItem(rank01) {
  const r = rank01;
  const w = {
    surge: 3,
    bolt: 1.5 + 2.5 * r,
    trap: 4 * (1 - r),
    aegis: 0.6 + 2.6 * (1 - r),
    overdrive: 5 * r * r,
    storm: r > 0.55 ? 2.6 * r : 0,
  };
  let tot = 0;
  for (const k in w) tot += w[k];
  let x = Math.random() * tot;
  for (const k in w) { x -= w[k]; if (x <= 0) return k; }
  return 'surge';
}

// roster: [{id, name, color, craft, kind:'local'|'ai'|'remote'}]; authority: this client simulates AI craft.
// hooks: sfx(name, kart), net(type, data), local(type, kart, data)
// opts: {laps, items:bool, difficulty:'easy'|'normal'|'hard', startItems:number (surge stock for time trial),
//        rules: see RULES, stunt: seconds on the clock for a score run (0 = normal race)}
const DIFF = { easy: -0.08, normal: -0.02, hard: 0.035 };
export function createRace(track, roster, authority, hooks, opts) {
  opts = opts || {};
  const def = track.def;
  const rules = normRules(opts.rules);
  const K = RULES.cls[rules.cls], MAX = C.MAX * K, G = C.G * RULES.grav[rules.grav];
  const FLY = rules.flight === 'all', CHAOS = rules.items === 'chaos';
  const race = {
    track, laps: opts.laps || def.laps, karts: [], traps: [], bolts: [], time: 0, countT: 3.8, state: 'count',
    boxes: opts.items === false || rules.items === 'off' ? [] : track.boxes.map((b, i) => ({ x: b.x, z: b.z, y: b.y + (FLY ? 3 + (i % 2) * 5 : 0), t: 0 })),
    pads: track.pads, rules, max: MAX, fly: FLY,
    gates: rules.flight === 'gates' ? track.gates : [],
    rings: (FLY ? track.skyRings : rules.flight === 'gates' ? [].concat(...track.gates.map(g => g.rings)) : []).map(q => Object.assign({ hit: 0 }, q)),
    stunt: opts.stunt ? { t: opts.stunt, score: 0, chain: 0, comboT: 0, bestCombo: 0 } : null, lastCount: 4, uid: 0, local: null,
    ko: !!opts.knockout, koCount: {}, outCount: 0,
  };
  const diff = DIFF[opts.difficulty] != null ? DIFF[opts.difficulty] : DIFF.normal;

  roster.forEach((r, slot) => {
    const g = track.grid(slot);
    const cs = craftById(r.craft);
    const k = {
      id: r.id, name: r.name, color: r.color, kind: r.kind, slot, craft: cs.id, cs,
      owned: r.kind === 'local' || (r.kind === 'ai' && authority),
      ai: r.kind === 'ai',
      x: g.x, z: g.z, h: g.h, speed: 0, steer: 0,
      idx: g.i, lat: 0, lastS: 0, dist: 0, lap: 0, pos: slot + 1,
      drifting: false, driftDir: 0, driftAmt: 0, charge: 0, tier: 0, driftLock: false, hop: 0,
      boostT: 0, spinT: 0, spin: 0, inv: 0, shield: 0, stormT: 0,
      item: null, itemN: 0, rollT: 0, slipAcc: 0, lapStart: 0, lapTimes: [], bestLap: null, slip: false, offroad: false, wrongWay: false,
      padCd: 0, wallCd: 0, bumpCd: 0, launchAt: -1, stuckT: 0,
      finished: false, finishTime: null, gone: false,
      topMul: 1, turnMul: 1, aiLat: 0, aiT: 0, aiItemT: 0, aiBase: 1,
      net: null, yawVis: 0, lean: 0,
      y: (g.y || 0) + (FLY ? 2 : 0), vy: 0, air: false, airT: 0, trick: 0, trickDone: false, trickN: 0, trickDir: 0, trickKind: 0,
      glide: FLY, alt: FLY ? 2 : 0, base: g.y || 0, glideD: FLY ? Infinity : 0, ringRun: 0, ringSeen: 0,
      volt: 0, ab: '', abT: 0, aiSky: -1, aiVoltT: 0,
      st: { rings: 0, tricks: 0, ultra: 0, hits: 0, volts: 0, flights: 0, maxCombo: 0, air: 0 },   // per-race tallies (missions, XP)
      pitch: 0, prevDrift: false, aiTrick: false,
      out: false, outLap: 0,
    };
    track.locate(k.x, k.z, -1, loc);
    k.idx = loc.i; k.lat = loc.lat; k.lastS = loc.s;
    k.dist = loc.s > track.len / 2 ? loc.s - track.len : loc.s;
    if (k.ai) {
      k.aiBase = 0.95 + diff + 0.02 * (slot % 5) + Math.random() * 0.015;
      k.turnMul = 1.25;
      k.aiLat = (Math.random() * 2 - 1) * track.half * 0.5;
    }
    if (r.kind === 'local') {
      race.local = k;
      if (opts.startItems) { k.item = 'surge'; k.itemN = opts.startItems; }
    }
    race.karts.push(k);
  });

  const byId = id => race.karts.find(k => k.id === id);
  const sfx = (n, k) => hooks.sfx && hooks.sfx(n, k);
  const net = (t, d) => hooks.net && hooks.net(t, d);
  const localEv = (t, k, d) => hooks.local && hooks.local(t, k, d);

  // Volt gauge: fills from skilful driving, never from waiting around.
  function charge(k, v) {
    if (k.abT > 0 || k.finished) return;
    const was = k.volt;
    k.volt = Math.min(1, k.volt + v);
    if (was < 1 && k.volt >= 1 && k === race.local) { sfx('volt_ready', k); localEv('voltReady', k); }
  }
  // Stunt runs: every trick chains into the combo; the multiplier drops when the chain timer runs out or you hit a wall.
  function score(k, pts, label, sec) {
    const S = race.stunt;
    if (!S || k !== race.local || k.finished) return;
    S.chain++; S.comboT = 4;
    const mult = Math.min(8, S.chain);
    S.score += pts * mult; S.bestCombo = Math.max(S.bestCombo, mult); k.st.maxCombo = S.bestCombo;
    // tricks buy time, but less and less of it, so every run ends
    if (sec) S.t += (sec *= Math.max(0.2, 1 - race.time / 400));
    localEv('score', k, { pts: pts * mult, label, mult, sec: sec || 0 });
  }

  function startGlide(k, dist) {
    if (!k.glide) { k.base = track.yAt(k.lastS); k.alt = Math.max(0, k.y - k.base); k.ringRun = 0; k.ringSeen = 0; k.st.flights++; }
    k.glide = true; k.air = false; k.airT = 0; k.trick = 0; k.trickDone = false; k.trickN = 0;
    k.glideD = Math.max(k.glideD, dist); k.vy = Math.max(k.vy, 14);
    k.drifting = false; k.charge = 0; k.tier = 0; k.driftLock = true;
    sfx('launch', k); localEv('launch', k);
  }

  function useVolt(k) {
    if (k.volt < 1 || k.abT > 0 || k.spinT > 0 || k.finished) return;
    const V = VOLTS[k.cs.id];
    k.volt = 0; k.st.volts++;
    net('volt', { k: k.id });
    if (k.cs.id === 'arc') {
      boost(k, 2.2);
      for (const o of race.karts) {
        if (o === k || o.gone || Math.abs(o.y - k.y) > 7) continue;
        const dx = o.x - k.x, dz = o.z - k.z;
        if (dx * dx + dz * dz < 20 * 20) { if (o.owned) hitKart(o, 'bolt', k); else net('hit', { t: o.id }); }
      }
      for (let i = race.traps.length - 1; i >= 0; i--) {
        const t = race.traps[i], dx = t.x - k.x, dz = t.z - k.z;
        if (dx * dx + dz * dz < 20 * 20) { race.traps.splice(i, 1); net('trapGone', { id: t.id }); }
      }
    } else {
      k.ab = k.cs.id; k.abT = V.t;
      if (k.ab === 'halo') startGlide(k, 210 * K);
    }
    sfx('volt_' + k.cs.id, k); localEv('volt', k, V);
    score(k, 300, V.name);
  }

  function boost(k, t) {
    k.boostT = Math.max(k.boostT, t);
    sfx('boost', k);
  }

  function hitKart(k, kind, by) {
    if (k.inv > 0 || k.finished || k.gone) return;
    if (k.abT > 0 && (k.ab === 'wisp' || k.ab === 'bastion')) { k.inv = 0.4; localEv('blocked', k); return; }
    if (k.shield > 0) { k.shield = 0; k.inv = 1; sfx('shield_hit', k); localEv('blocked', k); return; }
    k.drifting = false; k.charge = 0; k.tier = 0; k.boostT = 0;
    if (kind === 'storm') { k.stormT = 2.6; k.speed *= 0.55; k.inv = 0.5; sfx('hit', k); }
    else { k.spinT = 1.2 * (1.15 - 0.15 * k.cs.mass); k.inv = 3.2; sfx('spinout', k); }   // heavy craft recover a bit sooner
    k.st.hits++;
    if (by) charge(by, 0.12);
    localEv('hit', k, kind);
  }

  function useItem(k) {
    const it = k.item;
    if (!it || k.rollT > 0 || k.spinT > 0) return;
    if (k.itemN > 1) k.itemN--; else { k.item = null; k.itemN = 0; }
    sfx('item_use', k);
    if (it === 'surge') boost(k, 1.5);
    else if (it === 'overdrive') boost(k, 3.6);
    else if (it === 'aegis') { k.shield = 9; sfx('shield_on', k); }
    else if (it === 'bolt') {
      const b = { id: k.id + ':' + (race.uid++), o: k.id, s: k.lastS + 3, lat: k.lat, life: 4, owned: true, x: k.x, z: k.z, h: k.h, y: k.y };
      race.bolts.push(b);
      net('bolt', { id: b.id, o: b.o, s: +b.s.toFixed(1), lat: +b.lat.toFixed(1), y: +b.y.toFixed(1) });
      sfx('bolt_fire', k);
    } else if (it === 'trap') {
      const t = { id: k.id + ':' + (race.uid++), o: k.id, age: 0, x: k.x - Math.sin(k.h) * 3.5, z: k.z - Math.cos(k.h) * 3.5, y: k.glide ? k.y : track.yAt(k.lastS - 3.5) };
      race.traps.push(t);
      net('trap', { id: t.id, o: t.o, x: +t.x.toFixed(1), z: +t.z.toFixed(1), y: +t.y.toFixed(1) });
      sfx('trap_drop', k);
    } else if (it === 'storm') {
      net('storm', { o: k.id, d: k.dist });
      applyStorm(k.id, k.dist);
    }
  }

  function applyStorm(ownerId, d) {
    sfx('storm', null);
    localEv('storm', byId(ownerId));
    for (const k of race.karts) if (k.owned && k.id !== ownerId && k.dist > d) hitKart(k, 'storm');
  }

  function aiInput(k, dt) {
    const tr = track, n = tr.n;
    k.aiT -= dt;
    if (k.aiT <= 0) { k.aiT = 2 + Math.random() * 3; k.aiLat = (Math.random() * 2 - 1) * tr.half * 0.6; }
    // coming up to a launch gate: decide once per approach whether to fly or stay low
    if (!k.glide) {
      for (let g = 0; g < race.gates.length; g++) {
        const G0 = race.gates[g]; let d = G0.s - k.lastS;
        if (d < 0) d += tr.len;
        if (d < 110) {
          const key = g + k.lap * 10;
          if (k.aiSky !== key && k.aiSky !== -2 - key) k.aiSky = Math.random() < 0.6 ? key : -2 - key;
          k.aiLat = k.aiSky === key ? G0.lat : -G0.lat; k.aiT = 0.5;
        }
      }
    }
    // in the air: head for the next ring, a little sloppily
    let climb = false, ringLat = null;
    if (k.glide) {
      let nr = null, nd = 90;
      for (const q of race.rings) { let d = q.s - k.lastS; if (d < 0) d += tr.len; if (d > 1 && d < nd) { nd = d; nr = q; } }
      if (nr) { ringLat = nr.lat + k.aiLat * 0.55; climb = k.y < nr.y + (k.vy > 2 ? -1.6 : 0.2); }
      else climb = race.fly && k.alt < 5;
    }
    const j = (k.idx + 6 + ((Math.max(0, k.speed) * 0.3) | 0)) % n;
    const aim = ringLat != null ? ringLat : k.aiLat;
    const gx = tr.px[j] + tr.nx[j] * aim, gz = tr.pz[j] + tr.nz[j] * aim;
    const d = wrapAngle(Math.atan2(gx - k.x, gz - k.z) - k.h);
    let c = 0;
    const far = 10 + ((Math.max(0, k.speed) * 0.55) | 0);
    for (let q = 2; q < far; q += 2) c = Math.max(c, Math.abs(tr.curv[(k.idx + q) % n]));
    // fastest speed at which the craft can still follow the upcoming curvature with grip steering
    const T = C.TURN * K * k.turnMul * k.cs.turn * 0.85;
    const vmax = T / (c + T * 0.22 / MAX);
    // rubber band against the best human
    let lead = -1e9;
    for (const o of race.karts) if (!o.ai && !o.gone) lead = Math.max(lead, o.dist);
    const band = lead > -1e8 ? clamp((lead - k.dist) / 160, -0.07, 0.1) : 0;
    k.topMul = k.aiBase + band * (k.lap >= race.laps - 1 ? 0.6 : 1);
    let item = false;
    if (k.item && k.rollT <= 0) {
      k.aiItemT += dt;
      let ok = k.aiItemT > 1.2 + (k.slot % 3);
      if (ok && k.item === 'bolt' && k.aiItemT < 8) {
        ok = false;
        for (const o of race.karts) { const dd = o.dist - k.dist; if (o !== k && dd > 4 && dd < 70) ok = true; }
      }
      if (ok) { item = true; k.aiItemT = 0; }
    } else k.aiItemT = 0;
    // rivals earn Volt too, and spend it where it makes sense
    let volt = false;
    if (k.volt >= 1 && !k.finished) {
      k.aiVoltT += dt;
      let ok = k.aiVoltT > 1.5 + (k.slot % 3) && (c < 0.014 || k.cs.id === 'razor');
      if (ok && (k.cs.id === 'arc' || k.cs.id === 'bastion') && k.aiVoltT < 10) ok = race.karts.some(o => o !== k && !o.gone && Math.abs(o.dist - k.dist) < 16);
      if (ok && k.cs.id === 'halo' && k.glide && !race.fly) ok = false;
      if (ok) { volt = true; k.aiVoltT = 0; }
    }
    // gliding craft follow the bend by themselves, so only the sideways error to the ring line needs steering
    const steer = k.glide ? clamp((k.lat - aim) * 0.22 - wrapAngle(tr.heading[k.idx] - k.h) * 1.2, -1, 1) : clamp(-d * 2.6, -1, 1);
    return { steer, accel: k.speed < vmax, brake: !k.glide && k.speed > vmax + 7, drift: false, climb, item, volt, launch: false };
  }

  function stepOwned(k, inp, dt) {
    const tr = track;
    k.inv = Math.max(0, k.inv - dt);
    k.shield = Math.max(0, k.shield - dt);
    k.stormT = Math.max(0, k.stormT - dt);
    k.padCd -= dt; k.wallCd -= dt; k.bumpCd -= dt;
    if (k.abT > 0) { k.abT -= dt; if (k.abT <= 0) { k.abT = 0; if (k === race.local) sfx('volt_end', k); k.ab = ''; } }
    if (k.ai) charge(k, 0.022 * dt);
    k.hop = Math.max(0, k.hop - dt * 4);

    if (k.spinT > 0) {
      k.spinT -= dt; k.spin += dt * 15;
      k.speed *= Math.exp(-2.4 * dt);
      inp = NO_INPUT;
      if (k.spinT <= 0) k.spin = 0;
    }
    k.steer += (clamp(inp.steer, -1, 1) - k.steer) * Math.min(1, dt * 8);

    // item roulette
    if (k.rollT > 0) {
      k.rollT -= dt;
      if (k.rollT <= 0) {
        const total = race.karts.length;
        k.item = pickItem(total > 1 ? (k.pos - 1) / (total - 1) : 0);
        if (CHAOS) k.itemN = 2;
        if (k === race.local) sfx('item_ready', k);
      }
    }
    if (inp.item) useItem(k);
    if (inp.volt) useVolt(k);

    // speed
    k.offroad = !k.glide && Math.abs(k.lat) > tr.half + 0.3;
    let top = MAX * k.topMul * k.cs.top, acc = C.ACC * K * k.cs.acc;
    if (k.glide) top *= 1.05;
    if (k.abT > 0) { top *= VOLTS[k.ab].top; acc *= 2.4; if (k.ab === 'wisp') k.offroad = false; }
    if (k.boostT > 0) { k.boostT -= dt; top *= 1.3; acc *= 3.2; }
    else if (k.offroad) top *= 0.55;
    if (k.stormT > 0) top *= 0.6;
    if (k.slip) top *= 1.09;
    if (k.air) k.speed -= k.speed * 0.04 * dt;            // no traction in the air: just coast
    else if (inp.brake && !k.glide) k.speed = Math.max(-14, k.speed - C.BRAKE * dt * (k.speed > 0 ? 1 : 0.35));
    else if (inp.accel || (inp.brake && k.glide)) {      // Brake is Dive in the air: the engine keeps pushing
      if (k.speed < top) k.speed += acc * (1 - k.speed / top) * dt + (k.speed < 0 ? 40 * dt : 0);
      else k.speed -= (k.speed - top) * Math.min(1, dt * (k.offroad ? 3.5 : 1.6));
    } else k.speed -= k.speed * 0.7 * dt;

    // drift
    const sp01 = k.speed / MAX;
    if (!inp.drift) k.driftLock = false;
    if (!k.drifting) {
      if (inp.drift && !k.driftLock && !k.air && !k.glide && Math.abs(k.steer) > 0.3 && sp01 > 0.45 && k.spinT <= 0) {
        k.drifting = true; k.driftDir = Math.sign(k.steer); k.charge = 0; k.tier = 0; k.hop = 1;
        sfx('drift_start', k);
      }
    } else if (!inp.drift || sp01 < 0.3 || k.spinT > 0) {
      if (!inp.drift && k.tier > 0 && k.spinT <= 0) {
        boost(k, C.TIER_BOOST[k.tier]);
        if (k.tier === 3) k.st.ultra++;
        charge(k, [0, 0.07, 0.14, 0.24][k.tier]);
        localEv('miniboost', k, k.tier);
        score(k, k.tier * 100, ['', 'DRIFT', 'SUPER DRIFT', 'ULTRA DRIFT'][k.tier], k.tier * 0.5);
      }
      if (inp.drift) k.driftLock = true;
      k.drifting = false; k.charge = 0; k.tier = 0;
    } else {
      k.charge += dt * (1 + 0.55 * k.steer * k.driftDir) * (k.offroad ? 0.3 : 1) * k.cs.charge * (k.air ? 0 : 1) * (k.ab === 'razor' ? 3.4 : 1);
      const t = k.charge > C.TIER[2] ? 3 : k.charge > C.TIER[1] ? 2 : k.charge > C.TIER[0] ? 1 : 0;
      if (t > k.tier) { k.tier = t; sfx('drift_tier' + t, k); }
    }

    // turning: blend from grip steering into the drift arc over ~0.4s (and back out smoothly).
    // Drift turn rate is relative to grip: inner steer = 1.25x, neutral = 0.7x, counter-steer = 0.15x.
    // Hard grip cornering scrubs speed; drifting keeps it (that is the reason to drift).
    k.driftAmt += ((k.drifting ? 1 : 0) - k.driftAmt) * Math.min(1, dt * (k.drifting ? 4.5 : 7));
    // Drift never out-turns grip by much: inner steer = 1.05x grip max, neutral = 0.38x (a wide, lazy arc),
    // counter-steer = 0 (holds the line). With tilt, "drift + the tilt you already have" ≈ the corner you wanted.
    const gripMax = C.TURN * K * k.turnMul * k.cs.turn * (1 - 0.22 * clamp(sp01, 0, 1));
    const grip = k.steer * gripMax;
    const sd = k.steer * k.driftDir;
    const arc = k.driftDir * gripMax * Math.max(0, sd >= 0 ? 0.38 + 0.67 * sd : 0.38 + 0.38 * sd);
    let turn = grip + (arc - grip) * k.driftAmt;
    turn *= clamp(k.speed / 10, -1, 1);
    if (k.air) turn *= 0.45;
    k.h = wrapAngle(k.h - turn * dt);
    // Gliding: the craft follows the bend by itself, more so the less you steer, so steering is about picking a line.
    if (k.glide && k.speed > 8 && k.spinT <= 0) {
      const i = k.idx, off = wrapAngle(tr.heading[i] - k.h), free = 1 - Math.abs(k.steer);
      if (Math.abs(off) < 1.2) k.h = wrapAngle(k.h + (off * (0.6 + 2 * free) + tr.curv[i] * k.speed * 0.6) * dt);
    }
    if (k.speed > 0 && !k.air && !k.glide) k.speed -= Math.abs(k.steer) * clamp(sp01, 0, 1) * 7 * (1 - k.driftAmt) * dt;

    // move (+ outward slide while drifting)
    const sh = Math.sin(k.h), ch = Math.cos(k.h);
    k.x += sh * k.speed * dt; k.z += ch * k.speed * dt;
    if (k.glide) { const st = k.steer * C.STRAFE * clamp(k.speed / 20, 0, 1) * dt; k.x -= ch * st; k.z += sh * st; }
    if (k.driftAmt > 0.01) {
      const sl = k.driftDir * k.speed * 0.03 * k.driftAmt * dt;
      k.x += ch * sl; k.z += -sh * sl;
    }

    // craft-to-craft bumps
    for (const o of race.karts) {
      if (o === k || o.gone || Math.abs(k.y - o.y) > 2.5 || k.ab === 'wisp' || o.ab === 'wisp') continue;   // flying over someone is not a bump
      const dx = k.x - o.x, dz = k.z - o.z, d2 = dx * dx + dz * dz, R = C.RADIUS * 2;
      if (d2 < R * R && d2 > 1e-4) {
        // heavier craft get shoved less and lose less speed (w = 1 for equal weights)
        if (k.ab === 'bastion' && o.ab !== 'bastion') { if (o.owned) hitKart(o, 'bolt', k); else if (k.bumpCd <= 0) { k.bumpCd = 0.5; net('hit', { t: o.id }); } continue; }
        const w = 2 * o.cs.mass / (k.cs.mass + o.cs.mass);
        const d = Math.sqrt(d2), push = (R - d) * (o.owned ? 0.5 : 1) * w;
        k.x += dx / d * push; k.z += dz / d * push;
        k.speed *= 1 - 0.015 * w;
        if (k.bumpCd <= 0) { k.bumpCd = 0.5; if (k === race.local || o === race.local) sfx('wall', k); }
      }
    }

    // track relation, walls, progress
    tr.locate(k.x, k.z, k.idx, loc);
    const W = tr.wall - 1.3;
    if (Math.abs(loc.lat) > W) {
      const sg = Math.sign(loc.lat), over = Math.abs(loc.lat) - W, i = loc.i;
      k.x -= tr.nx[i] * sg * over; k.z -= tr.nz[i] * sg * over;
      loc.lat = sg * W;
      const d = wrapAngle(k.h - tr.heading[i]);
      if (d * sg > 0 && k.speed > 0) {
        const impact = Math.min(1, Math.abs(Math.sin(d))) * (k.glide ? 0.35 : 1);   // the sky corridor is soft
        k.speed *= 1 - 0.45 * impact * Math.min(1, dt * 30);
        k.h = wrapAngle(k.h - d * Math.min(1, dt * 7 + impact * 0.25));
        if (impact > 0.2 && k.wallCd <= 0) { k.wallCd = 0.45; k.speed *= 0.82; sfx('wall', k); localEv('wall', k);
          if (race.stunt && k === race.local && race.stunt.chain > 1) { race.stunt.chain = 0; localEv('comboEnd', k); }
        }
      }
    }
    k.idx = loc.i; k.lat = loc.lat;
    let ds = loc.s - k.lastS;
    if (ds < -tr.len / 2) ds += tr.len; else if (ds > tr.len / 2) ds -= tr.len;
    const prevS = k.lastS;
    k.lastS = loc.s; k.dist += ds;
    if (ds > 0) crossings(k, prevS, ds);
    if (k.glide) k.glideD -= Math.max(0, ds);
    k.wrongWay = k.speed > 6 && Math.cos(k.h - tr.heading[k.idx]) < -0.25;
    stepVertical(k, inp, dt);

    // stuck recovery: nosed into a wall at ~0 speed (steering needs speed, so this can trap a craft)
    if (race.state === 'run' && k.spinT <= 0 && inp.accel && Math.abs(k.speed) < 3) k.stuckT += dt;
    else k.stuckT = Math.max(0, k.stuckT - dt * 2);
    if (k.stuckT > (k.ai ? 2.2 : 3.2)) {
      const i = k.idx;
      k.x = tr.px[i]; k.z = tr.pz[i]; k.h = tr.heading[i]; k.lat = 0;
      k.speed = 12; k.drifting = false; k.driftAmt = 0; k.charge = 0; k.tier = 0;
      k.y = tr.y[i] + (FLY ? 4 : 0); k.base = tr.y[i]; k.alt = FLY ? 4 : 0; k.glide = FLY; k.vy = 0; k.air = false; k.trick = 0;
      k.inv = Math.max(k.inv, 1.5); k.stuckT = 0; k.yawVis = 0;
      localEv('respawn', k);
    }
    const lap = Math.max(0, Math.floor(k.dist / tr.len));
    if (lap > k.lap) {
      k.lap = lap;
      const lt = race.time - k.lapStart;
      k.lapStart = race.time;
      const isBest = k.bestLap == null || lt < k.bestLap;
      if (!k.finished) { k.lapTimes.push(lt); if (isBest) k.bestLap = lt; }
      if (race.stunt) score(k, 500, 'LAP ' + lap, 12);
      if (lap >= race.laps && !k.finished) {
        k.finished = true; k.finishTime = race.time; k.ai = true; k.aiBase = 0.8; k.turnMul = 1.25;
        k.drifting = false; k.item = null; k.itemN = 0;
        net('finish', { k: k.id, t: Math.round(race.time * 1000), b: Math.round(k.bestLap * 1000) });
        localEv('finish', k, { lap, lt, isBest });
      } else if (!k.finished) localEv('lap', k, { lap, lt, isBest });
      if (race.ko) koLap(k, lap);
    }

    // boost pads, item boxes, traps
    for (const p of race.pads) {
      const dx = k.x - p.x, dz = k.z - p.z;
      if (dx * dx + dz * dz < 12 && k.padCd <= 0 && !k.air && (!k.glide || k.alt < 3)) { k.padCd = 1; boost(k, 1.0); score(k, 50, 'PAD'); }
    }
    if (!k.item && k.rollT <= 0 && !k.finished) {
      for (const b of race.boxes) {
        if (b.t > 0 || Math.abs(k.y - b.y) > 3.5) continue;
        const dx = k.x - b.x, dz = k.z - b.z;
        if (dx * dx + dz * dz < 8.5) { b.t = CHAOS ? 1.5 : 5; k.rollT = CHAOS ? 0.6 : 1.3; sfx('item_pick', k); break; }
      }
    }
    for (let i = race.traps.length - 1; i >= 0; i--) {
      const t = race.traps[i];
      if (t.age < (t.o === k.id ? 1.2 : 0.4)) continue;
      const dx = k.x - t.x, dz = k.z - t.z;
      if (dx * dx + dz * dz < 6 && Math.abs(k.y - t.y) < 3) { race.traps.splice(i, 1); net('trapGone', { id: t.id }); hitKart(k, 'trap'); }
    }

    // slipstream
    let drafting = false;
    for (const o of race.karts) {
      if (o === k || o.gone || o.speed < 22 || Math.abs(o.y - k.y) > 4) continue;
      const dx = o.x - k.x, dz = o.z - k.z;
      const f = dx * sh + dz * ch, s = dx * ch - dz * sh;
      if (f > 3 && f < 17 && Math.abs(s) < 2.6) drafting = true;
    }
    k.slipAcc = clamp(k.slipAcc + (drafting ? dt : -dt * 1.5), 0, 2);
    const slip = k.slipAcc > 1.1;
    if (slip && !k.slip && k === race.local) sfx('slipstream', k);
    k.slip = slip;
    if (slip) charge(k, 0.05 * dt);

    // visuals
    const da = k.driftAmt;
    const yawT = -k.driftDir * 0.3 * da - k.steer * 0.08 * (1 - da);
    k.yawVis += (yawT - k.yawVis) * Math.min(1, dt * 7);
    k.lean += ((k.driftDir * 0.28 * da + k.steer * 0.22 * (1 - da)) * clamp(sp01, 0, 1) - k.lean) * Math.min(1, dt * 7);
  }

  // Launch gates and rings are planes across the track: test the moment a craft's distance passes them.
  function crossings(k, prevS, ds) {
    const L = track.len, passed = s => { const d = (((s - prevS) % L) + L) % L; return d > 0 && d <= ds; };
    for (const g of race.gates) {
      if (passed(g.s) && !k.glide && k.speed > 12 && Math.abs(k.lat - g.lat) < g.w / 2 + 0.6) startGlide(k, g.len);
    }
    if (!k.glide && !k.air) return;
    for (const q of race.rings) {
      if (!passed(q.s)) continue;
      k.ringSeen++;
      if (Math.abs(k.lat - q.lat) < C.RING_R && Math.abs(k.y - q.y) < C.RING_R) {
        k.ringRun++; k.st.rings++;
        boost(k, q.gold ? 1.3 : 0.5);
        charge(k, q.gold ? 0.14 : 0.05);
        if (k === race.local) q.hit = 1;
        if (k !== race.local) sfx('ring', k); localEv('ring', k, { run: k.ringRun, gold: q.gold, q });
        score(k, q.gold ? 300 : 100, q.gold ? 'GOLD RING' : 'RING', q.gold ? 1.5 : 0.5);
      } else k.ringRun = 0;
    }
  }

  // Height of the ring line just ahead (null when the section is over).
  function ringAlt(k) {
    let nd = 75, nr = null;
    for (const q of race.rings) { let d = q.s - k.lastS; if (d < 0) d += track.len; if (d > 2 && d < nd) { nd = d; nr = q; } }
    return nr ? nr.y - k.base : null;
  }
  // Wings out: hold Drift (or Up) to climb, Brake to dive, hands off to level out and settle towards the ring line.
  // Diving buys speed, climbing costs a little.
  // Height is kept relative to a smoothed road level, so hills roll by underneath without jerking the craft.
  function stepGlide(k, inp, dt, ry) {
    k.airT += dt; k.st.air += dt;
    const folding = k.glideD <= 0;
    let vt = k.spinT > 0 ? -7 : folding ? -13 : inp.brake ? C.DIVE : (inp.drift || inp.climb) ? C.CLIMB : null;
    if (vt === null) { const a = ringAlt(k); vt = a === null ? (FLY ? 0 : C.SINK) : clamp((a - k.alt) * 1.6, -C.FOLLOW, C.FOLLOW); }
    if (k.alt > C.CEIL && vt > 0) vt = (C.CEIL - k.alt) * 2;
    k.vy += (vt - k.vy) * Math.min(1, dt * 7);
    k.base += (ry - k.base) * Math.min(1, dt * 5);
    k.alt += k.vy * dt;
    k.y = k.base + k.alt;
    if (k.speed > 8 && k.abT <= 0) k.speed -= k.vy * (k.vy > 0 ? 0.12 : 0.45) * dt;
    if (FLY) {
      if (k.y < ry + 1.3) { k.y = ry + 1.3; k.alt = k.y - k.base; k.vy = Math.max(k.vy, 0); }   // ground effect: never touches down
    } else if (k.y <= ry) {
      const run = k.ringRun, clean = k.ringSeen > 2 && run >= k.ringSeen;
      k.y = ry; k.alt = 0; k.vy = 0; k.glide = false; k.glideD = 0; k.prevDrift = !!inp.drift; k.driftLock = !!inp.drift;
      if (clean) { boost(k, 1.6); charge(k, 0.15); sfx('trick_land', k); localEv('perfect', k, run); score(k, 800, 'PERFECT FLIGHT', 3); }
      else sfx('land', k);
      localEv('land', k, 0.6);
    }
    k.pitch += (Math.atan2(k.vy, Math.max(14, k.speed)) * 0.9 - k.pitch) * Math.min(1, dt * 6);
  }

  // Height: follow the road; leave it when the road falls away faster than gravity (ramp lips);
  // in the air a fresh Drift press starts a trick roll — land it complete for a boost, land mid-roll and you wobble.
  function stepVertical(k, inp, dt) {
    const tr = track;
    const ry = tr.yAt(k.lastS);
    if (k.glide) { stepGlide(k, inp, dt, ry); return; }
    const fwd = Math.cos(k.h - tr.heading[k.idx]);
    const rs = tr.slopeAt(k.lastS) * fwd;
    const vRoad = k.speed * rs;
    const press = !!inp.drift && !k.prevDrift;
    k.prevDrift = !!inp.drift;
    if (!k.air) {
      // k.vy = the vertical speed we actually had following the road last step (not a smoothed slope,
      // which would flatten a ramp lip). If the road now falls away below our ballistic path, we fly.
      const yb = k.y + k.vy * dt - 0.5 * G * dt * dt;
      if (yb > ry + 0.05 && k.speed > 12 && k.vy > 2) {
        k.air = true; k.airT = 0; k.trick = 0; k.trickDone = false; k.trickN = 0;
        k.vy = Math.min(k.vy, 16);
        k.aiTrick = k.ai && (2 * k.vy / G) > 0.55 && Math.random() < 0.65;
        sfx('jump', k); localEv('jump', k);
      } else {
        k.vy = clamp((ry - k.y) / Math.max(dt, 1e-3), -30, 30);
        k.y = ry;
        if (k.speed > 0) k.speed -= C.SLOPE * rs * dt;     // downhill pulls, uphill drags
      }
    }
    if (k.air) {
      k.airT += dt;
      k.vy -= G * dt;
      k.y += k.vy * dt;
      const wantTrick = k.ai ? (k.aiTrick && k.airT > 0.06 && !k.trickDone) : press;
      // steer picks the trick (left / right roll, straight = flip); each finished one can be chained into the next
      if (wantTrick && k.trick === 0 && k.spinT <= 0) {
        k.trickDir = k.ai ? (k.slot & 1 ? 1 : -1) : k.steer > 0.3 ? 1 : k.steer < -0.3 ? -1 : 0;
        k.trickKind = k.trickDir ? 0 : 1;
        k.trick = 0.001; k.driftLock = true;
        if (k.drifting) { k.drifting = false; k.charge = 0; k.tier = 0; }
        sfx('trick', k);
      }
      if (k.trick > 0) {
        k.trick += dt / C.TRICK_T;
        if (k.trick >= 1) { k.trick = 0; k.trickDone = true; k.trickN++; }
      }
      if (k.y <= ry) {
        const airT = k.airT;
        k.y = ry; k.air = false; k.vy = Math.max(0, vRoad);
        if (k.trick > 0) {           // botched: still rolling when you touched down
          k.trick = 0; k.speed *= 0.72; k.spinT = Math.max(k.spinT, 0.35);
          if (race.stunt && k === race.local) race.stunt.chain = 0;
          sfx('land', k); localEv('trickFail', k);
        } else if (k.trickDone) {
          boost(k, 0.9 + 0.5 * (k.trickN - 1)); sfx('trick_land', k); localEv('trick', k, k.trickN);
          k.st.tricks += k.trickN; charge(k, 0.14 * k.trickN);
          score(k, 300 * k.trickN * k.trickN, k.trickN > 1 ? k.trickN + 'x TRICK' : k.trickKind ? 'FLIP' : 'ROLL', 1.5 * k.trickN);
        } else { sfx('land', k); }
        k.trickDone = false;
        localEv('land', k, airT);
      }
    }
    const pt = k.air ? Math.atan2(k.vy, Math.max(8, k.speed)) * 0.7 : Math.atan(rs);
    k.pitch += (pt - k.pitch) * Math.min(1, dt * (k.air ? 4 : 10));
  }

  function stepRemote(k, dt) {
    const n = k.net;
    if (!n) return;
    n.x += Math.sin(n.h) * n.sp * dt; n.z += Math.cos(n.h) * n.sp * dt;
    const a = 1 - Math.exp(-12 * dt);
    k.x += (n.x - k.x) * a; k.z += (n.z - k.z) * a;
    k.h = wrapAngle(k.h + wrapAngle(n.h - k.h) * a);
    k.speed = n.sp; k.dist += n.sp * dt;
    if (k.spinT > 0) k.spin += dt * 15; else k.spin = 0;
    const yawT = k.drifting ? -k.driftDir * 0.38 : 0;
    k.yawVis += (yawT - k.yawVis) * Math.min(1, dt * 5);
    k.lean += ((k.drifting ? k.driftDir * 0.3 : 0) - k.lean) * Math.min(1, dt * 8);
    track.locate(k.x, k.z, k.idx, loc);
    k.idx = loc.i; k.lat = loc.lat; k.lastS = loc.s;
    const ty = n.y != null ? n.y : track.yAt(loc.s);
    k.y += (ty - k.y) * a;
    const rs = track.slopeAt(loc.s) * Math.cos(k.h - track.heading[k.idx]);
    k.alt = Math.max(0, k.y - track.yAt(loc.s));
    k.pitch += ((k.air || k.glide ? 0.12 : Math.atan(rs)) - k.pitch) * Math.min(1, dt * 6);
  }

  function stepBolts(dt) {
    for (let i = race.bolts.length - 1; i >= 0; i--) {
      const b = race.bolts[i];
      b.life -= dt; b.s += 95 * dt;
      let tgt = null, best = 90;
      const bs = ((b.s % track.len) + track.len) % track.len;
      for (const k of race.karts) {
        if (k.id === b.o || k.gone) continue;
        let d = k.lastS - bs;
        if (d < -track.len / 2) d += track.len;
        if (d > -3 && d < best) { best = d; tgt = k; }
      }
      if (tgt) b.lat += clamp(tgt.lat - b.lat, -22 * dt, 22 * dt);
      const by = tgt && best < 45 ? tgt.y : track.yAt(b.s);
      b.y += clamp(by - b.y, -26 * dt, 26 * dt);
      const p = track.posAt(b.s, b.lat);
      b.x = p.x; b.z = p.z; b.h = p.h;
      let dead = b.life <= 0;
      if (b.owned && !dead) {
        for (const k of race.karts) {
          if (k.id === b.o || k.gone) continue;
          const dx = k.x - b.x, dz = k.z - b.z;
          if (dx * dx + dz * dz < 9 && Math.abs(k.y - b.y) < 3.5) {
            if (k.owned) hitKart(k, 'bolt', byId(b.o)); else net('hit', { t: k.id });
            dead = true; net('boltEnd', { id: b.id });
            break;
          }
        }
      }
      if (dead) race.bolts.splice(i, 1);
    }
  }

  // Knockout: once everyone but one has completed lap L, that last craft is eliminated.
  function koLap(k, lap) {
    race.koCount[lap] = (race.koCount[lap] || 0) + 1;
    const alive = race.karts.filter(o => !o.gone);
    if (alive.length > 1 && race.koCount[lap] >= alive.length - 1) {
      let v = null;
      for (const o of alive) if (o.lap < lap && (!v || o.dist < v.dist)) v = o;
      if (v) {
        v.out = true; v.gone = true; v.outLap = lap; v.outOrder = ++race.outCount;
        v.speed = 0; v.item = null; v.drifting = false; v.boostT = 0;
        sfx('eliminated', v);
        localEv('out', v, { lap, alive: alive.length - 1 });
      }
    }
  }

  function rank() {
    const a = race.karts.filter(k => !k.gone).sort((p, q) => {
      if (p.finished && q.finished) return p.finishTime - q.finishTime;
      if (p.finished !== q.finished) return p.finished ? -1 : 1;
      return q.dist - p.dist;
    });
    if (race.ko) for (const k of race.karts.filter(o => o.out).sort((p, q) => q.outOrder - p.outOrder)) a.push(k);
    a.forEach((k, i) => { k.pos = i + 1; });
    return a;
  }
  race.rank = rank;

  race.step = (dt, inp) => {
    if (race.state === 'count') {
      race.countT -= dt;
      const c = Math.ceil(race.countT);
      if (c !== race.lastCount && c <= 3) { race.lastCount = c; localEv('count', null, c); }
      const k = race.local;
      if (k && inp.launch) k.launchAt = race.countT;
      if (race.countT <= 0) {
        race.state = 'run';
        localEv('count', null, 0);
        for (const o of race.karts) if (o.glide && o.owned) o.vy = 6;
        if (k && k.launchAt >= 0 && k.launchAt < 0.5) { boost(k, 1.4); localEv('rocket', k); }
        for (const o of race.karts) if (o.owned && o.ai && Math.random() < 0.4) o.boostT = 1;
      }
      return;
    }
    race.time += dt;
    for (const b of race.boxes) if (b.t > 0) b.t -= dt;
    for (const t of race.traps) t.age += dt;
    for (const q of race.rings) if (q.hit > 0) q.hit = Math.max(0, q.hit - dt * 0.6);
    if (race.stunt && race.local && !race.local.finished) {
      const S = race.stunt, was = S.t;
      S.t = Math.max(0, S.t - dt);
      if (S.chain > 0) { S.comboT -= dt; if (S.comboT <= 0) { if (S.chain > 1) localEv('comboEnd', race.local); S.chain = 0; } }
      if (S.t < 5 && S.t > 0 && Math.ceil(S.t) !== Math.ceil(was)) sfx('count_beep', race.local);
      if (S.t <= 0) {
        const k = race.local;
        k.finished = true; k.finishTime = race.time; k.ai = true; k.aiBase = 0.8; k.turnMul = 1.25; k.drifting = false; k.item = null; k.itemN = 0;
        localEv('timeup', k);
      }
    }
    for (const k of race.karts) {
      if (k.gone) continue;
      if (k.owned) stepOwned(k, k.ai ? aiInput(k, dt) : inp, dt);
      else stepRemote(k, dt);
    }
    stepBolts(dt);
    const prev = race.local ? race.local.pos : 0;
    rank();
    if (race.local && prev && race.local.pos < prev && !race.local.finished) { charge(race.local, 0.05); localEv('overtake', race.local); }
  };

  // ---- network ----
  race.snapshot = () => {
    const out = [];
    for (const k of race.karts) {
      if (!k.owned) continue;
      const f = (k.drifting ? 1 : 0) | (k.boostT > 0 ? 2 : 0) | (k.spinT > 0 ? 4 : 0) | (k.shield > 0 ? 8 : 0)
        | (k.air ? 16 : 0) | (k.stormT > 0 ? 32 : 0) | (k.driftDir > 0 ? 64 : 0) | (k.tier << 8)
        | (k.glide ? 1024 : 0) | (k.abT > 0 ? 2048 : 0) | (k.trickKind ? 4096 : 0);
      out.push([k.id, +k.x.toFixed(2), +k.z.toFixed(2), +k.h.toFixed(3), +k.speed.toFixed(1), f, +k.dist.toFixed(1), +k.y.toFixed(2), +k.trick.toFixed(2)]);
    }
    return out;
  };

  race.applyState = arr => {
    if (!Array.isArray(arr)) return;
    for (const e of arr) {
      const k = byId(e[0]);
      if (!k || k.owned) continue;
      if (!k.net) { k.x = e[1]; k.z = e[2]; k.h = e[3]; track.locate(k.x, k.z, -1, loc); k.idx = loc.i; }
      k.net = { x: e[1], z: e[2], h: e[3], sp: e[4], y: typeof e[7] === 'number' ? e[7] : null };
      k.trick = typeof e[8] === 'number' ? e[8] : 0;
      const f = e[5];
      k.air = !!(f & 16); k.glide = !!(f & 1024); k.trickKind = (f & 4096) ? 1 : 0;
      k.abT = (f & 2048) ? 0.2 : 0; k.ab = k.abT ? k.cs.id : '';
      k.drifting = !!(f & 1); k.boostT = (f & 2) ? 0.2 : 0; k.spinT = (f & 4) ? 0.2 : 0;
      k.shield = (f & 8) ? 1 : 0; k.stormT = (f & 32) ? 0.2 : 0; k.driftDir = (f & 64) ? 1 : -1; k.tier = (f >> 8) & 3;
      k.dist = e[6];
    }
  };

  race.applyEvent = (from, type, d) => {
    if (!d) d = {};
    if (type === 'bolt') race.bolts.push({ id: d.id, o: d.o, s: d.s, lat: d.lat, life: 4, owned: false, x: 0, z: 0, h: 0, y: typeof d.y === 'number' ? d.y : track.yAt(d.s || 0) });
    else if (type === 'volt') { const k = byId(d.k); if (k) { sfx('volt_' + k.cs.id, k); localEv('volt', k, VOLTS[k.cs.id]); } }
    else if (type === 'boltEnd') { const i = race.bolts.findIndex(b => b.id === d.id); if (i >= 0) race.bolts.splice(i, 1); }
    else if (type === 'trap') { track.locate(d.x, d.z, -1, loc); race.traps.push({ id: d.id, o: d.o, x: d.x, z: d.z, y: typeof d.y === 'number' ? d.y : track.yAt(loc.s), age: 0 }); }
    else if (type === 'trapGone') { const i = race.traps.findIndex(t => t.id === d.id); if (i >= 0) race.traps.splice(i, 1); }
    else if (type === 'hit') { const k = byId(d.t); if (k && k.owned) hitKart(k, 'bolt'); }
    else if (type === 'storm') applyStorm(d.o, d.d);
    else if (type === 'finish') {
      const k = byId(d.k);
      if (k && !k.owned && !k.finished) { k.finished = true; k.finishTime = d.t / 1000; if (d.b) k.bestLap = d.b / 1000; }
    } else if (type === 'left') {
      const k = byId(from);
      if (k) { k.gone = true; k.x = 1e5; }
    }
  };

  rank();
  return race;
}
