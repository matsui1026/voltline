// Volt Tour (missions), pilot level + XP, unlockable trails, stunt medals. Pure data and logic: no DOM, no storage.
// Mission: mode race | sky | stunt | ko | trial, course by name, rules (see sim.js RULES), three goals = three stars.
// Goal types: pos (finish at or above n), and tallies to reach: rings, tricks, ultra, volts, score, combo; time (seconds, at most n);
// hits (get hit at most n times).

const M = (id, name, jp, mode, track, laps, diff, rules, goals, extra) => Object.assign({ id, name, jp, mode, track, laps, diff, rules, goals }, extra);

export const TOUR = [
  {
    id: 'c1', name: 'First Spark', jp: 'はじまりの火花', need: 0, missions: [
      M('1-1', 'First Volt', '最初のレース', 'race', 'NEON HARBOR', 2, 'easy', { cls: 'club' }, [['pos', 3], ['rings', 5], ['pos', 1]]),
      M('1-2', 'Take Off', '空へ飛び出す', 'sky', 'DUSK MESA', 1, 'easy', { cls: 'club' }, [['rings', 12], ['pos', 3], ['rings', 25]]),
      M('1-3', 'Trick School', 'トリック入門', 'stunt', 'SUGAR RUSH', 0, 'easy', {}, [['tricks', 2], ['score', 5000], ['score', 15000]]),
      M('1-4', 'Sideways', 'ドリフトを極める', 'race', 'ORBITAL SPIRE', 2, 'easy', { items: 'off' }, [['pos', 3], ['ultra', 1], ['pos', 1]]),
    ],
  },
  {
    id: 'c2', name: 'High Wire', jp: '空と地のあいだ', need: 5, missions: [
      M('2-1', 'Two Lines', '空か、地上か', 'race', 'SOLAR COAST', 3, 'normal', {}, [['pos', 3], ['rings', 12], ['pos', 1]]),
      M('2-2', 'Last One Flying', '空中サバイバル', 'ko', 'CRIMSON VOID', 5, 'easy', { flight: 'all' }, [['pos', 3], ['volts', 2], ['pos', 1]]),
      M('2-3', 'Moonwalk', '低重力トリック', 'stunt', 'DUSK MESA', 0, 'normal', { grav: 'low' }, [['score', 10000], ['tricks', 8], ['score', 30000]]),
      M('2-4', 'Clean Air', 'リングをつなげ', 'sky', 'CORAL DEEP', 2, 'normal', { items: 'off' }, [['pos', 3], ['rings', 60], ['pos', 1]]),
    ],
  },
  {
    id: 'c3', name: 'Storm Front', jp: '嵐の前線', need: 12, missions: [
      M('3-1', 'Item Storm', 'アイテム乱戦', 'race', 'TEMPEST GRID', 3, 'normal', { items: 'chaos' }, [['pos', 3], ['volts', 2], ['pos', 1]]),
      M('3-2', 'Ice Hairpins', '氷のヘアピン', 'race', 'CRYO VAULT', 3, 'normal', { items: 'off', flight: 'off' }, [['pos', 3], ['ultra', 4], ['pos', 1]]),
      M('3-3', 'Night Flight', '夜の森を飛ぶ', 'sky', 'BIOLUME GROVE', 2, 'normal', {}, [['pos', 3], ['rings', 70], ['pos', 1]]),
      M('3-4', 'Pressure', '最下位は脱落', 'ko', 'SUGAR RUSH', 5, 'normal', {}, [['pos', 3], ['tricks', 6], ['pos', 1]]),
    ],
  },
  {
    id: 'c4', name: 'Zero G', jp: '無重力地帯', need: 21, missions: [
      M('4-1', 'Volt Class', '最速クラス', 'race', 'NEON HARBOR', 3, 'normal', { cls: 'volt' }, [['pos', 3], ['rings', 15], ['pos', 1]]),
      M('4-2', 'Float', '低重力バトル', 'race', 'CRIMSON VOID', 3, 'normal', { grav: 'low', items: 'chaos' }, [['pos', 3], ['tricks', 10], ['pos', 1]]),
      M('4-3', 'Combo Artist', 'コンボの芸術', 'stunt', 'CRIMSON VOID', 0, 'normal', {}, [['score', 20000], ['combo', 8], ['score', 60000]]),
      M('4-4', 'Jet Stream', '高速空中戦', 'sky', 'SOLAR COAST', 2, 'hard', { cls: 'volt' }, [['pos', 3], ['rings', 65], ['pos', 1]]),
    ],
  },
  {
    id: 'c5', name: 'Voltline', jp: '頂上決戦', need: 32, missions: [
      M('5-1', 'Hard Ground', '地上の実力勝負', 'race', 'BIOLUME GROVE', 3, 'hard', { items: 'off', flight: 'off' }, [['pos', 3], ['ultra', 6], ['pos', 1]]),
      M('5-2', 'Crown of the Sky', '空の王者', 'ko', 'CORAL DEEP', 5, 'hard', { flight: 'all', items: 'chaos' }, [['pos', 3], ['volts', 4], ['pos', 1]]),
      M('5-3', 'Magnum Opus', '最高のスタント', 'stunt', 'SUGAR RUSH', 0, 'hard', { grav: 'low' }, [['score', 40000], ['tricks', 12], ['score', 120000]]),
      M('5-4', 'The Voltline', '最終決戦', 'race', 'TEMPEST GRID', 5, 'hard', { cls: 'volt' }, [['pos', 3], ['rings', 25], ['pos', 1]]),
    ],
  },
];
export const TOUR_FLAT = [].concat(...TOUR.map((c, ci) => c.missions.map((m, mi) => Object.assign(m, { ci, mi }))));
export const missionById = id => TOUR_FLAT.find(m => m.id === id) || null;

const GOAL = {
  pos: n => n === 1 ? ['Win', '1位になる'] : ['Finish top ' + n, n + '位以内'],
  rings: n => ['Fly through ' + n + ' rings', 'リング' + n + '個'],
  tricks: n => ['Land ' + n + ' tricks', 'トリック' + n + '回'],
  ultra: n => [n + ' Ultra drift' + (n > 1 ? 's' : ''), '紫ドリフト' + n + '回'],
  volts: n => ['Use Volt ' + n + ' times', 'ボルト' + n + '回'],
  score: n => ['Score ' + n.toLocaleString('en-US'), n.toLocaleString('en-US') + '点'],
  combo: n => ['Reach a ×' + n + ' combo', 'コンボ×' + n],
  time: n => ['Under ' + n + ' s', n + '秒以内'],
  hits: n => [n ? 'Get hit ' + n + ' times at most' : 'Take no hits', n ? '被弾' + n + '回以内' : '被弾なし'],
};
export const goalText = g => GOAL[g[0]](g[1]);

// r = {done, pos, rings, tricks, ultra, volts, score, combo, time, hits}; done = race over (pos / time / hits only count then)
export function goalMet(g, r) {
  const v = r[g[0]];
  if (g[0] === 'pos' || g[0] === 'time' || g[0] === 'hits') return !!r.done && v != null && v <= g[1];
  return (v || 0) >= g[1];
}
export function goalProgress(g, r) {
  return g[0] === 'pos' || g[0] === 'time' || g[0] === 'hits' ? null : Math.min(g[1], r[g[0]] || 0);
}

// ---------------------------------------------------------------- progress (stars are 3-bit masks per mission)
export const countBits = b => (b & 1) + ((b >> 1) & 1) + ((b >> 2) & 1);
export function normProgress(p) {
  p = p && typeof p === 'object' ? p : {};
  const stars = {};
  if (p.stars && typeof p.stars === 'object') for (const m of TOUR_FLAT) { const b = p.stars[m.id]; if (Number.isInteger(b)) stars[m.id] = b & 7; }
  const xp = Number.isFinite(p.xp) && p.xp > 0 ? Math.floor(p.xp) : 0;
  return { xp, stars, trail: TRAILS.some(t => t.id === p.trail && t.level <= levelOf(xp).level) ? p.trail : 'plasma' };
}
export const totalStars = p => TOUR_FLAT.reduce((a, m) => a + countBits(p.stars[m.id] || 0), 0);
export const chapterOpen = (p, ci) => totalStars(p) >= TOUR[ci].need;
// first mission without any star in an open chapter, else the first one with stars still missing, else null
export function nextMission(p) {
  const open = TOUR_FLAT.filter(m => chapterOpen(p, m.ci));
  return open.find(m => !p.stars[m.id]) || open.find(m => (p.stars[m.id] || 0) !== 7) || null;
}

// ---------------------------------------------------------------- pilot level
export const needFor = level => 120 + (level - 1) * 60;      // XP from this level to the next
export function levelOf(xp) {
  let level = 1, rest = xp;
  while (rest >= needFor(level) && level < 99) { rest -= needFor(level); level++; }
  return { level, into: rest, need: needFor(level) };
}
export function xpFor(r) {
  const place = r.pos ? [0, 60, 45, 35, 25, 18, 12][Math.min(6, r.pos)] : 20;
  const skill = Math.min(140, (r.rings || 0) * 2 + (r.tricks || 0) * 6 + (r.ultra || 0) * 5 + (r.volts || 0) * 5);
  return Math.round(30 + place * (r.solo ? 0.4 : 1) + skill + Math.min(100, (r.score || 0) / 600) + (r.newStars || 0) * 50 + (r.record ? 30 : 0));
}

// Boost trails: purely cosmetic, unlocked by pilot level.
export const TRAILS = [
  { id: 'plasma', name: 'Plasma', jp: '機体色', level: 1, cols: null },
  { id: 'ember', name: 'Ember', jp: '炎', level: 2, cols: ['#ffd60a', '#ff9f0a', '#ff453a'] },
  { id: 'frost', name: 'Frost', jp: '氷', level: 3, cols: ['#ffffff', '#9fe8ff', '#4aa8ff'] },
  { id: 'prism', name: 'Prism', jp: '虹', level: 5, cols: ['#ff375f', '#ff9f0a', '#ffd60a', '#30d158', '#0a84ff', '#bf5af2'] },
  { id: 'gold', name: 'Gold', jp: '黄金', level: 7, cols: ['#fff2b0', '#ffd60a', '#d99a00'] },
  { id: 'aurora', name: 'Aurora', jp: 'オーロラ', level: 10, cols: ['#3dffc8', '#4fd8ff', '#8b7bff', '#ff7ae0'] },
];

// ---------------------------------------------------------------- stunt medals
export const MEDALS = [['Platinum', 100000], ['Gold', 50000], ['Silver', 25000], ['Bronze', 10000]];
export const medalFor = score => { const m = MEDALS.find(q => score >= q[1]); return m ? m[0] : null; };
export const nextMedal = score => { const m = MEDALS.slice().reverse().find(q => score < q[1]); return m ? { name: m[0], at: m[1] } : null; };
