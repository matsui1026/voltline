// Race simulation: craft physics, drift boosts, items, AI, and network state hooks.
import { wrapAngle } from './track.js?v=9';

export const C = {
  MAX: 43, ACC: 24, BRAKE: 55, TURN: 1.5, KMH: 6,
  TIER: [0.6, 1.4, 2.4], TIER_BOOST: [0, 0.7, 1.3, 2.2],
  RADIUS: 1.5,
  G: 30,          // arcade gravity (m/s²) — short, snappy jumps
  SLOPE: 8.5,     // how much hills speed you up / slow you down
  TRICK_T: 0.42,  // seconds for a full trick roll in the air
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
const NO_INPUT = { steer: 0, accel: false, brake: false, drift: false, item: false, launch: false };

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
// opts: {laps, items:bool, difficulty:'easy'|'normal'|'hard', startItems:number (surge stock for time trial)}
const DIFF = { easy: -0.08, normal: -0.02, hard: 0.035 };
export function createRace(track, roster, authority, hooks, opts) {
  opts = opts || {};
  const def = track.def;
  const race = {
    track, laps: opts.laps || def.laps, karts: [], traps: [], bolts: [], time: 0, countT: 3.8, state: 'count',
    boxes: opts.items === false ? [] : track.boxes.map(b => ({ x: b.x, z: b.z, t: 0 })),
    pads: track.pads, lastCount: 4, uid: 0, local: null,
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
      y: g.y || 0, vy: 0, air: false, airT: 0, trick: 0, trickDone: false, pitch: 0, prevDrift: false, aiTrick: false,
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

  function boost(k, t) {
    k.boostT = Math.max(k.boostT, t);
    sfx('boost', k);
  }

  function hitKart(k, kind) {
    if (k.inv > 0 || k.finished) return;
    if (k.shield > 0) { k.shield = 0; k.inv = 1; sfx('shield_hit', k); localEv('blocked', k); return; }
    k.drifting = false; k.charge = 0; k.tier = 0; k.boostT = 0;
    if (kind === 'storm') { k.stormT = 2.6; k.speed *= 0.55; k.inv = 0.5; sfx('hit', k); }
    else { k.spinT = 1.2 * (1.15 - 0.15 * k.cs.mass); k.inv = 3.2; sfx('spinout', k); }   // heavy craft recover a bit sooner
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
      const b = { id: k.id + ':' + (race.uid++), o: k.id, s: k.lastS + 3, lat: k.lat, life: 4, owned: true, x: k.x, z: k.z, h: k.h };
      race.bolts.push(b);
      net('bolt', { id: b.id, o: b.o, s: +b.s.toFixed(1), lat: +b.lat.toFixed(1) });
      sfx('bolt_fire', k);
    } else if (it === 'trap') {
      const t = { id: k.id + ':' + (race.uid++), o: k.id, age: 0, x: k.x - Math.sin(k.h) * 3.5, z: k.z - Math.cos(k.h) * 3.5, y: track.yAt(k.lastS - 3.5) };
      race.traps.push(t);
      net('trap', { id: t.id, o: t.o, x: +t.x.toFixed(1), z: +t.z.toFixed(1) });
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
    const j = (k.idx + 6 + ((Math.max(0, k.speed) * 0.3) | 0)) % n;
    const gx = tr.px[j] + tr.nx[j] * k.aiLat, gz = tr.pz[j] + tr.nz[j] * k.aiLat;
    const d = wrapAngle(Math.atan2(gx - k.x, gz - k.z) - k.h);
    let c = 0;
    const far = 10 + ((Math.max(0, k.speed) * 0.55) | 0);
    for (let q = 2; q < far; q += 2) c = Math.max(c, Math.abs(tr.curv[(k.idx + q) % n]));
    // fastest speed at which the craft can still follow the upcoming curvature with grip steering
    const T = C.TURN * k.turnMul * k.cs.turn * 0.85;
    const vmax = T / (c + T * 0.22 / C.MAX);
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
    return { steer: clamp(-d * 2.6, -1, 1), accel: k.speed < vmax, brake: k.speed > vmax + 7, drift: false, item, launch: false };
  }

  function stepOwned(k, inp, dt) {
    const tr = track;
    k.inv = Math.max(0, k.inv - dt);
    k.shield = Math.max(0, k.shield - dt);
    k.stormT = Math.max(0, k.stormT - dt);
    k.padCd -= dt; k.wallCd -= dt; k.bumpCd -= dt;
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
        if (k === race.local) sfx('item_ready', k);
      }
    }
    if (inp.item) useItem(k);

    // speed
    k.offroad = Math.abs(k.lat) > tr.half + 0.3;
    let top = C.MAX * k.topMul * k.cs.top, acc = C.ACC * k.cs.acc;
    if (k.boostT > 0) { k.boostT -= dt; top *= 1.3; acc *= 3.2; }
    else if (k.offroad) top *= 0.55;
    if (k.stormT > 0) top *= 0.6;
    if (k.slip) top *= 1.09;
    if (k.air) k.speed -= k.speed * 0.04 * dt;            // no traction in the air: just coast
    else if (inp.brake) k.speed = Math.max(-14, k.speed - C.BRAKE * dt * (k.speed > 0 ? 1 : 0.35));
    else if (inp.accel) {
      if (k.speed < top) k.speed += acc * (1 - k.speed / top) * dt + (k.speed < 0 ? 40 * dt : 0);
      else k.speed -= (k.speed - top) * Math.min(1, dt * (k.offroad ? 3.5 : 1.6));
    } else k.speed -= k.speed * 0.7 * dt;

    // drift
    const sp01 = k.speed / C.MAX;
    if (!inp.drift) k.driftLock = false;
    if (!k.drifting) {
      if (inp.drift && !k.driftLock && !k.air && Math.abs(k.steer) > 0.3 && sp01 > 0.45 && k.spinT <= 0) {
        k.drifting = true; k.driftDir = Math.sign(k.steer); k.charge = 0; k.tier = 0; k.hop = 1;
        sfx('drift_start', k);
      }
    } else if (!inp.drift || sp01 < 0.3 || k.spinT > 0) {
      if (!inp.drift && k.tier > 0 && k.spinT <= 0) { boost(k, C.TIER_BOOST[k.tier]); localEv('miniboost', k, k.tier); }
      if (inp.drift) k.driftLock = true;
      k.drifting = false; k.charge = 0; k.tier = 0;
    } else {
      k.charge += dt * (1 + 0.55 * k.steer * k.driftDir) * (k.offroad ? 0.3 : 1) * k.cs.charge * (k.air ? 0 : 1);
      const t = k.charge > C.TIER[2] ? 3 : k.charge > C.TIER[1] ? 2 : k.charge > C.TIER[0] ? 1 : 0;
      if (t > k.tier) { k.tier = t; sfx('drift_tier' + t, k); }
    }

    // turning: blend from grip steering into the drift arc over ~0.4s (and back out smoothly).
    // Drift turn rate is relative to grip: inner steer = 1.25x, neutral = 0.7x, counter-steer = 0.15x.
    // Hard grip cornering scrubs speed; drifting keeps it (that is the reason to drift).
    k.driftAmt += ((k.drifting ? 1 : 0) - k.driftAmt) * Math.min(1, dt * (k.drifting ? 4.5 : 7));
    // Drift never out-turns grip by much: inner steer = 1.05x grip max, neutral = 0.38x (a wide, lazy arc),
    // counter-steer = 0 (holds the line). With tilt, "drift + the tilt you already have" ≈ the corner you wanted.
    const gripMax = C.TURN * k.turnMul * k.cs.turn * (1 - 0.22 * clamp(sp01, 0, 1));
    const grip = k.steer * gripMax;
    const sd = k.steer * k.driftDir;
    const arc = k.driftDir * gripMax * Math.max(0, sd >= 0 ? 0.38 + 0.67 * sd : 0.38 + 0.38 * sd);
    let turn = grip + (arc - grip) * k.driftAmt;
    turn *= clamp(k.speed / 10, -1, 1);
    if (k.air) turn *= 0.45;
    k.h = wrapAngle(k.h - turn * dt);
    if (k.speed > 0 && !k.air) k.speed -= Math.abs(k.steer) * clamp(sp01, 0, 1) * 7 * (1 - k.driftAmt) * dt;

    // move (+ outward slide while drifting)
    const sh = Math.sin(k.h), ch = Math.cos(k.h);
    k.x += sh * k.speed * dt; k.z += ch * k.speed * dt;
    if (k.driftAmt > 0.01) {
      const sl = k.driftDir * k.speed * 0.03 * k.driftAmt * dt;
      k.x += ch * sl; k.z += -sh * sl;
    }

    // craft-to-craft bumps
    for (const o of race.karts) {
      if (o === k || o.gone || Math.abs(k.y - o.y) > 2.5) continue;   // flying over someone is not a bump
      const dx = k.x - o.x, dz = k.z - o.z, d2 = dx * dx + dz * dz, R = C.RADIUS * 2;
      if (d2 < R * R && d2 > 1e-4) {
        // heavier craft get shoved less and lose less speed (w = 1 for equal weights)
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
        const impact = Math.min(1, Math.abs(Math.sin(d)));
        k.speed *= 1 - 0.45 * impact * Math.min(1, dt * 30);
        k.h = wrapAngle(k.h - d * Math.min(1, dt * 7 + impact * 0.25));
        if (impact > 0.2 && k.wallCd <= 0) { k.wallCd = 0.45; k.speed *= 0.82; sfx('wall', k); localEv('wall', k); }
      }
    }
    k.idx = loc.i; k.lat = loc.lat;
    let ds = loc.s - k.lastS;
    if (ds < -tr.len / 2) ds += tr.len; else if (ds > tr.len / 2) ds -= tr.len;
    k.lastS = loc.s; k.dist += ds;
    k.wrongWay = k.speed > 6 && Math.cos(k.h - tr.heading[k.idx]) < -0.25;
    stepVertical(k, inp, dt);

    // stuck recovery: nosed into a wall at ~0 speed (steering needs speed, so this can trap a craft)
    if (race.state === 'run' && k.spinT <= 0 && inp.accel && Math.abs(k.speed) < 3) k.stuckT += dt;
    else k.stuckT = Math.max(0, k.stuckT - dt * 2);
    if (k.stuckT > (k.ai ? 2.2 : 3.2)) {
      const i = k.idx;
      k.x = tr.px[i]; k.z = tr.pz[i]; k.h = tr.heading[i]; k.lat = 0;
      k.speed = 12; k.drifting = false; k.driftAmt = 0; k.charge = 0; k.tier = 0;
      k.y = tr.y[i]; k.vy = 0; k.air = false; k.trick = 0;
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
      if (dx * dx + dz * dz < 12 && k.padCd <= 0 && !k.air) { k.padCd = 1; boost(k, 1.0); }
    }
    if (!k.item && k.rollT <= 0 && !k.finished) {
      for (const b of race.boxes) {
        if (b.t > 0 || Math.abs(k.y - (b.y || 0)) > 3) continue;
        const dx = k.x - b.x, dz = k.z - b.z;
        if (dx * dx + dz * dz < 8.5) { b.t = 5; k.rollT = 1.3; sfx('item_pick', k); break; }
      }
    }
    for (let i = race.traps.length - 1; i >= 0; i--) {
      const t = race.traps[i];
      if (t.age < (t.o === k.id ? 1.2 : 0.4)) continue;
      const dx = k.x - t.x, dz = k.z - t.z;
      if (dx * dx + dz * dz < 6) { race.traps.splice(i, 1); net('trapGone', { id: t.id }); hitKart(k, 'trap'); }
    }

    // slipstream
    let drafting = false;
    for (const o of race.karts) {
      if (o === k || o.gone || o.speed < 22) continue;
      const dx = o.x - k.x, dz = o.z - k.z;
      const f = dx * sh + dz * ch, s = dx * ch - dz * sh;
      if (f > 3 && f < 17 && Math.abs(s) < 2.6) drafting = true;
    }
    k.slipAcc = clamp(k.slipAcc + (drafting ? dt : -dt * 1.5), 0, 2);
    const slip = k.slipAcc > 1.1;
    if (slip && !k.slip && k === race.local) sfx('slipstream', k);
    k.slip = slip;

    // visuals
    const da = k.driftAmt;
    const yawT = -k.driftDir * 0.3 * da - k.steer * 0.08 * (1 - da);
    k.yawVis += (yawT - k.yawVis) * Math.min(1, dt * 7);
    k.lean += ((k.driftDir * 0.28 * da + k.steer * 0.22 * (1 - da)) * clamp(sp01, 0, 1) - k.lean) * Math.min(1, dt * 7);
  }

  // Height: follow the road; leave it when the road falls away faster than gravity (ramp lips);
  // in the air a fresh Drift press starts a trick roll — land it complete for a boost, land mid-roll and you wobble.
  function stepVertical(k, inp, dt) {
    const tr = track;
    const ry = tr.yAt(k.lastS);
    const fwd = Math.cos(k.h - tr.heading[k.idx]);
    const rs = tr.slopeAt(k.lastS) * fwd;
    const vRoad = k.speed * rs;
    const press = !!inp.drift && !k.prevDrift;
    k.prevDrift = !!inp.drift;
    if (!k.air) {
      // k.vy = the vertical speed we actually had following the road last step (not a smoothed slope,
      // which would flatten a ramp lip). If the road now falls away below our ballistic path, we fly.
      const yb = k.y + k.vy * dt - 0.5 * C.G * dt * dt;
      if (yb > ry + 0.05 && k.speed > 12 && k.vy > 2) {
        k.air = true; k.airT = 0; k.trick = 0; k.trickDone = false;
        k.vy = Math.min(k.vy, 16);
        k.aiTrick = k.ai && (2 * k.vy / C.G) > 0.55 && Math.random() < 0.65;
        sfx('jump', k); localEv('jump', k);
      } else {
        k.vy = clamp((ry - k.y) / Math.max(dt, 1e-3), -30, 30);
        k.y = ry;
        if (k.speed > 0) k.speed -= C.SLOPE * rs * dt;     // downhill pulls, uphill drags
      }
    }
    if (k.air) {
      k.airT += dt;
      k.vy -= C.G * dt;
      k.y += k.vy * dt;
      const wantTrick = k.ai ? (k.aiTrick && k.airT > 0.06) : press;
      if (wantTrick && k.trick === 0 && !k.trickDone && k.spinT <= 0) {
        k.trick = 0.001; k.driftLock = true;
        if (k.drifting) { k.drifting = false; k.charge = 0; k.tier = 0; }
        sfx('trick', k);
      }
      if (k.trick > 0) {
        k.trick += dt / C.TRICK_T;
        if (k.trick >= 1) { k.trick = 0; k.trickDone = true; }
      }
      if (k.y <= ry) {
        const airT = k.airT;
        k.y = ry; k.air = false; k.vy = Math.max(0, vRoad);
        if (k.trick > 0) {           // botched: still rolling when you touched down
          k.trick = 0; k.speed *= 0.72; k.spinT = Math.max(k.spinT, 0.35);
          sfx('land', k); localEv('trickFail', k);
        } else if (k.trickDone) {
          boost(k, 0.9); sfx('trick_land', k); localEv('trick', k);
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
    k.pitch += ((k.air ? 0.15 : Math.atan(rs)) - k.pitch) * Math.min(1, dt * 6);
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
      const p = track.posAt(b.s, b.lat);
      b.x = p.x; b.z = p.z; b.h = p.h;
      let dead = b.life <= 0;
      if (b.owned && !dead) {
        for (const k of race.karts) {
          if (k.id === b.o || k.gone) continue;
          const dx = k.x - b.x, dz = k.z - b.z;
          if (dx * dx + dz * dz < 9) {
            if (k.owned) hitKart(k, 'bolt'); else net('hit', { t: k.id });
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
        if (k && k.launchAt >= 0 && k.launchAt < 0.5) { boost(k, 1.4); localEv('rocket', k); }
        for (const o of race.karts) if (o.owned && o.ai && Math.random() < 0.4) o.boostT = 1;
      }
      return;
    }
    race.time += dt;
    for (const b of race.boxes) if (b.t > 0) b.t -= dt;
    for (const t of race.traps) t.age += dt;
    for (const k of race.karts) {
      if (k.gone) continue;
      if (k.owned) stepOwned(k, k.ai ? aiInput(k, dt) : inp, dt);
      else stepRemote(k, dt);
    }
    stepBolts(dt);
    const prev = race.local ? race.local.pos : 0;
    rank();
    if (race.local && prev && race.local.pos < prev && !race.local.finished) localEv('overtake', race.local);
  };

  // ---- network ----
  race.snapshot = () => {
    const out = [];
    for (const k of race.karts) {
      if (!k.owned) continue;
      const f = (k.drifting ? 1 : 0) | (k.boostT > 0 ? 2 : 0) | (k.spinT > 0 ? 4 : 0) | (k.shield > 0 ? 8 : 0)
        | (k.air ? 16 : 0) | (k.stormT > 0 ? 32 : 0) | (k.driftDir > 0 ? 64 : 0) | (k.tier << 8);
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
      k.air = !!(f & 16);
      k.drifting = !!(f & 1); k.boostT = (f & 2) ? 0.2 : 0; k.spinT = (f & 4) ? 0.2 : 0;
      k.shield = (f & 8) ? 1 : 0; k.stormT = (f & 32) ? 0.2 : 0; k.driftDir = (f & 64) ? 1 : -1; k.tier = (f >> 8) & 3;
      k.dist = e[6];
    }
  };

  race.applyEvent = (from, type, d) => {
    if (!d) d = {};
    if (type === 'bolt') race.bolts.push({ id: d.id, o: d.o, s: d.s, lat: d.lat, life: 4, owned: false, x: 0, z: 0, h: 0 });
    else if (type === 'boltEnd') { const i = race.bolts.findIndex(b => b.id === d.id); if (i >= 0) race.bolts.splice(i, 1); }
    else if (type === 'trap') { track.locate(d.x, d.z, -1, loc); race.traps.push({ id: d.id, o: d.o, x: d.x, z: d.z, y: track.yAt(loc.s), age: 0 }); }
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
