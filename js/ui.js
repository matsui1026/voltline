// VOLTLINE — UI layer (menus, lobby, HUD, touch controls, sheets)
// Pure DOM, no dependencies. createUI(root, handlers) builds everything inside root and returns the ui API.

const LS_SETTINGS = 'voltline.settings';
const LS_NAME = 'voltline.name';
const SCREENS = ['title', 'join', 'lobby', 'hud', 'results', 'loading', 'studio', 'replay', 'tour'];
const MODES = ['tour', 'race', 'sky', 'stunt', 'gp', 'ko', 'trial', 'daily'];
const MODE_TITLES = { tour: 'Volt Tour', race: 'Race', sky: 'Sky Race', stunt: 'Stunt Run', trial: 'Time Trial', gp: 'Grand Prix', ko: 'Knockout', daily: 'Daily Challenge' };
const LS_MODE = 'voltline.mode';
const MODE_CAP = {
  tour: ['Clear goals, earn stars and new trails', '全20ミッション'],
  sky: ['Fly the whole course through rings', '全編飛行のリングレース'],
  stunt: ['Chain tricks. Every trick adds time', '技で時間を延ばす'],
  race: ['Race rivals over the laps, items on', 'ライバルと周回レース'],
  trial: ['Solo against the clock and your ghost', 'ゴーストとタイムアタック'],
  gp: ['4 races from this course, points add up', 'このコースから4レース'],
  ko: ['Last place each lap is eliminated', '毎周、最下位が脱落'],
  daily: ["Today's generated course, new every day", '今日だけの自動生成コース']
};
const ITEMS = ['surge', 'bolt', 'trap', 'aegis', 'overdrive', 'storm'];
const ITEM_NAMES = { surge: 'Surge', bolt: 'Bolt', trap: 'Trap', aegis: 'Aegis', overdrive: 'Overdrive', storm: 'Storm' };
const RESULT_COLS = ['time', 'best', 'points', 'total', 'score', 'combo'];
const COL_HEAD = { time: 'Time', best: 'Best Lap', points: 'Pts', total: 'Total', score: 'Score', combo: 'Combo' };
const COL_W = { time: 'var(--cw-t)', best: 'var(--cw-t)', points: 'var(--cw-p)', total: 'var(--cw-p)', score: 'var(--cw-t)', combo: 'var(--cw-t)' };
const RULE_DEF = { cls: 'pro', items: 'on', grav: 'normal', flight: 'gates' };
const RULE_VALS = { cls: ['club', 'pro', 'volt'], items: ['on', 'off', 'chaos'], grav: ['normal', 'low'], flight: ['gates', 'off', 'all'] };
const RULE_TXT = { cls: { club: 'Club', volt: 'Volt' }, items: { off: 'No items', chaos: 'Chaos' }, grav: { low: 'Low-G' }, flight: { off: 'Ground', all: 'Sky' } };
function rulesText(q) {
  const out = [];
  for (const k in RULE_TXT) if (q && RULE_TXT[k][q[k]]) out.push(RULE_TXT[k][q[k]]);
  return out;
}
const SLOT_COLORS = ['#0a84ff', '#ff9f0a', '#30d158', '#bf5af2'];
const ISLAND_W = 210; // collapsed island width, keep in sync with CSS
const TAU = Math.PI * 2;
const LS_GARAGE = 'voltline.garage';
const LS_MIRROR = 'voltline.mirror';
const GARAGE_DEF = { craft: 'arc', color: '#22e6ff' };
const GARAGE_COLORS = ['#22e6ff', '#ff2bd6', '#ffc531', '#7cff4f', '#ff6a3d', '#a78bfa', '#ffffff', '#ff3b5c'];
const COLOR_NAMES = ['Cyan', 'Magenta', 'Gold', 'Lime', 'Ember', 'Violet', 'White', 'Red'];
const STATS = [['speed', 'Speed', '最高速'], ['accel', 'Accel', '加速'], ['handling', 'Handling', '曲がりやすさ'], ['drift', 'Drift', 'ドリフト'], ['weight', 'Weight', '重さ']];

// ---------------------------------------------------------------------------
// Glyphs (original, drawn on a 24-unit grid)
// ---------------------------------------------------------------------------
function ic(body, sw) {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + (sw || 2) +
    '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + body + '</svg>';
}

const G = {
  chevL: ic('<path d="M14.5 5.5 8 12l6.5 6.5"/>', 2.4),
  chevR: ic('<path d="M9.5 5.5 16 12l-6.5 6.5"/>', 2.4),
  gear: ic('<circle cx="12" cy="12" r="7.6" stroke-width="3.2" stroke-dasharray="2.985 2.985" stroke-linecap="butt"/>' +
    '<circle cx="12" cy="12" r="5.7" stroke-width="1.8"/><circle cx="12" cy="12" r="2.1" stroke-width="1.8"/>'),
  pause: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="6.5" y="5" width="3.8" height="14" rx="1.4" fill="currentColor"/>' +
    '<rect x="13.7" y="5" width="3.8" height="14" rx="1.4" fill="currentColor"/></svg>',
  play: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M8 5.6v12.8a1 1 0 0 0 1.52.85l10.4-6.4a1 1 0 0 0 0-1.7L9.52 4.75A1 1 0 0 0 8 5.6Z" fill="currentColor"/></svg>',
  host: ic('<circle cx="12" cy="12" r="1.9" fill="currentColor" stroke="none"/><path d="M8.3 15.7a5.2 5.2 0 0 1 0-7.4"/>' +
    '<path d="M15.7 8.3a5.2 5.2 0 0 1 0 7.4"/><path d="M5.5 18.5a9.2 9.2 0 0 1 0-13"/><path d="M18.5 5.5a9.2 9.2 0 0 1 0 13"/>', 1.9),
  join: ic('<path d="M14 4.5h3.5a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H14"/><path d="M10 8l4 4-4 4"/><path d="M14 12H4"/>', 1.9),
  copy: ic('<rect x="8.5" y="8.5" width="11" height="11" rx="2.5"/><path d="M15.5 5.5V5a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7.5a2 2 0 0 0 2 2h.5"/>', 1.9),
  share: ic('<path d="M12 14.5v-11"/><path d="M8.2 7.2 12 3.5l3.8 3.7"/>' +
    '<path d="M8.5 10.5h-1a2 2 0 0 0-2 2V19a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2v-6.5a2 2 0 0 0-2-2h-1"/>', 1.9),
  check: ic('<path d="M5.5 12.5l4.2 4.2 8.8-9.2"/>', 2.6),
  warn: ic('<path d="M10.3 4.3 2.9 17.5a2 2 0 0 0 1.7 3h14.8a2 2 0 0 0 1.7-3L13.7 4.3a2 2 0 0 0-3.4 0Z"/><path d="M12 9.5V14"/><path d="M12 17.3v.2"/>', 2.1),
  wind: ic('<path d="M3 9h10.5a2.6 2.6 0 1 0-2.6-2.6"/><path d="M3 13h15a2.6 2.6 0 1 1-2.6 2.6"/><path d="M3 17h7"/>', 2.1),
  shield: ic('<path d="M12 3.2 18.8 6v5.4c0 4.2-2.9 7.6-6.8 9.2-3.9-1.6-6.8-5-6.8-9.2V6Z"/>', 2.1),
  drift: ic('<path d="M4.5 18c2.4-6.4 7.6-9.6 14-8.8"/><path d="M15 5.6l3.8 3.6-3.6 3.9"/>', 2.2),
  brake: ic('<rect x="6.5" y="6.5" width="11" height="11" rx="2.6"/>', 2.2),
  accel: ic('<path d="M12 19V5.5"/><path d="M6.5 11 12 5.5l5.5 5.5"/>', 2.2),
  mirror: ic('<path d="M12 3.5v17" stroke-dasharray="2.2 2.6"/><path d="M8.6 7.5 3.5 16.5h5.1Z"/><path d="M15.4 7.5l5.1 9h-5.1Z"/>', 1.9),
  pencil: ic('<path d="M4.5 19.5l1-4.3L15.7 5a2 2 0 0 1 2.8 0l.5.5a2 2 0 0 1 0 2.8L8.8 18.5Z"/><path d="M13.6 7.1l3.3 3.3"/>', 1.9),
  dice: ic('<rect x="4" y="4" width="16" height="16" rx="4"/>' +
    '<circle cx="8.8" cy="8.8" r="1.25" fill="currentColor" stroke="none"/><circle cx="15.2" cy="8.8" r="1.25" fill="currentColor" stroke="none"/>' +
    '<circle cx="12" cy="12" r="1.25" fill="currentColor" stroke="none"/>' +
    '<circle cx="8.8" cy="15.2" r="1.25" fill="currentColor" stroke="none"/><circle cx="15.2" cy="15.2" r="1.25" fill="currentColor" stroke="none"/>', 1.9),
  save: ic('<path d="M12 4v10.5"/><path d="M8 10.8l4 4 4-4"/><path d="M5 15.5V18a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-2.5"/>', 1.9),
  trash: ic('<path d="M4.5 7h15"/><path d="M9.5 7V5.2A1.2 1.2 0 0 1 10.7 4h2.6a1.2 1.2 0 0 1 1.2 1.2V7"/>' +
    '<path d="M6.5 7l.9 11.4a2 2 0 0 0 2 1.6h5.2a2 2 0 0 0 2-1.6L17.5 7"/>', 1.9),
  camera: ic('<path d="M4 8.5a2 2 0 0 1 2-2h2l1.5-2h5l1.5 2h2a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2Z"/><circle cx="12" cy="12.6" r="3.3"/>', 1.9),
  restart: ic('<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3"/><path d="M4.5 4.5v4.2h4.2"/>', 2),
  close: ic('<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>', 2.2),
  replay: ic('<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3"/><path d="M4.5 4.5v4.2h4.2"/><path d="M10.6 9.4v5.2l4.2-2.6Z" fill="currentColor"/>', 1.9),
  cal: ic('<rect x="4" y="5.5" width="16" height="14.5" rx="3"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>', 2),
  star: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4L2.8 9.5l6.4-.8Z" fill="currentColor"/></svg>',
  volt: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M13.6 2.5 5 13.6h5.6L9.4 21.5 19 9.8h-6.1Z" fill="currentColor"/></svg>',
  lock: ic('<rect x="5.5" y="10.5" width="13" height="9.5" rx="2.6"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>', 2),
  tune: ic('<path d="M4 7.5h9M17.5 7.5H20M4 16.5h2.5M11 16.5h9"/><circle cx="15.2" cy="7.5" r="2.2"/><circle cx="8.8" cy="16.5" r="2.2"/>', 2),
  mTour: ic('<path d="M6 20.5V4"/><path d="M6 4.8h11.5l-2.4 3.7 2.4 3.7H6"/>', 2),
  mRace: ic('<path d="M4.5 19.5 9 5M19.5 19.5 15 5M12 5.5v2.6M12 11v2.6M12 16.5v2.6"/>', 2),
  mSky: ic('<path d="M12 6.5 21 16l-9-3.2L3 16Z"/><path d="M12 12.8v5.4"/>', 2),
  mStunt: ic('<path d="M5 14.5A7.5 7.5 0 1 1 12 19.5"/><path d="M8.8 16.4 12 19.5l-3.2 3"/><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/>', 2),
  mGp: ic('<path d="M7.5 4.5h9v4.8a4.5 4.5 0 0 1-9 0Z"/><path d="M7.5 6H4.2c0 3 1.3 4.6 3.6 4.9M16.5 6h3.3c0 3-1.3 4.6-3.6 4.9M12 14v3.5M8.5 20h7"/>', 1.9),
  mKo: ic('<circle cx="12" cy="12" r="7.5"/><path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4"/>', 1.9),
  mTrial: ic('<circle cx="12" cy="13.5" r="7"/><path d="M12 13.5V9.6M9.8 3.2h4.4M17.6 7.2l1.4-1.4"/>', 2),
  loop: ic('<path d="M7.2 17.8C4 15.6 3.4 11 6.2 8.1c2.9-2.9 7.8-2.7 10.6.4 2.5 2.7 2.1 6.8-.8 8.9"/><path d="M13.6 15.4l2.5 2.2 2.4-2.4"/>', 1.5)
};

function itemSvg(name, body) {
  return '<svg class="it it-' + name + '" viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + body + '</svg>';
}

const ITEM_SVG =
  // surge: forward thrust chevrons with speed lines
  itemSvg('surge',
    '<path d="M3.5 8.5H7M2.5 12H7M3.5 15.5H7" stroke="#ffffff" stroke-opacity=".55" stroke-width="1.8"/>' +
    '<path d="M9.5 6l6 6-6 6" stroke="#ff9f0a" stroke-width="2.4"/>' +
    '<path d="M14 6l6 6-6 6" stroke="#ffffff" stroke-width="2.4"/>') +
  // bolt: charged shard
  itemSvg('bolt',
    '<path d="M13.4 2.5 5.2 13.2h6.1l-1.1 8.3 8.6-11.2h-6.2Z" fill="#ffd60a" stroke="#ffd60a" stroke-width="1.2"/>') +
  // trap: spiked floor mine
  itemSvg('trap',
    '<circle cx="12" cy="12" r="4.6" fill="#ff453a"/>' +
    '<path d="M12 3v2.6M12 18.4V21M3 12h2.6M18.4 12H21M5.6 5.6l1.9 1.9M16.5 16.5l1.9 1.9M18.4 5.6l-1.9 1.9M7.5 16.5l-1.9 1.9" stroke="#ffffff" stroke-width="1.9"/>' +
    '<circle cx="12" cy="12" r="1.5" fill="#ffffff"/>') +
  // aegis: shield with check
  itemSvg('aegis',
    '<path d="M12 2.8 19.2 5.6v5.9c0 4.5-3.1 7.9-7.2 9.6-4.1-1.7-7.2-5.1-7.2-9.6V5.6Z" fill="#64d2ff" fill-opacity=".28" stroke="#64d2ff" stroke-width="1.9"/>' +
    '<path d="M8.6 12.2l2.4 2.4 4.6-5" stroke="#ffffff" stroke-width="2.1"/>') +
  // overdrive: pinned gauge
  itemSvg('overdrive',
    '<path d="M4.2 16.8a8.6 8.6 0 1 1 15.6 0" stroke="#bf5af2" stroke-width="2.2"/>' +
    '<path d="M12 14.2l4.4-5" stroke="#ffffff" stroke-width="2.2"/>' +
    '<circle cx="12" cy="14.4" r="1.9" fill="#ffffff"/>' +
    '<path d="M7.5 19.8h9" stroke="#ffffff" stroke-opacity=".55" stroke-width="1.8"/>') +
  // storm: cloud with discharge
  itemSvg('storm',
    '<path d="M7.2 14.6a3.9 3.9 0 0 1-.3-7.8 5.3 5.3 0 0 1 10.1 1.3 3.3 3.3 0 0 1 .3 6.5Z" fill="#ffffff" fill-opacity=".9"/>' +
    '<path d="M12.6 13.2l-2.4 4h3.2l-1.9 4.3" stroke="#ffd60a" stroke-width="2"/>');

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function detectTouch() {
  try {
    const mq = function (q) { return !!(window.matchMedia && window.matchMedia(q).matches); };
    if (mq('(pointer: coarse)')) return true;
    const fine = mq('(pointer: fine)');
    if ((navigator.maxTouchPoints || 0) > 0 && !fine) return true;
    return ('ontouchstart' in window) && !fine;
  } catch (e) {
    return false;
  }
}

function isNum(v) { return typeof v === 'number' && isFinite(v); }
function str(v) { return v === null || v === undefined ? '' : String(v); }

// m:ss.t from tenths of a second
function fmtTenths(v) {
  v = Math.max(0, Math.floor(v));
  const m = Math.floor(v / 600);
  return m + ':' + pad2(Math.floor((v % 600) / 10)) + '.' + (v % 10);
}

function fmtLen(m) {
  if (!isNum(m) || m <= 0) return '—';
  return m >= 1000 ? (m / 1000).toFixed(1) + ' km' : Math.round(m) + ' m';
}

function clampNum(v, def, lo, hi) {
  const n = Number(v);
  if (typeof v === 'boolean' || v === null || v === undefined || v === '' || !isFinite(n)) return def;
  return Math.min(hi, Math.max(lo, n));
}

function wrapIdx(i, n) { return n > 0 ? ((i % n) + n) % n : 0; }

function cssColor(c, def) {
  if (typeof c === 'string' && c) return c;
  if (typeof c === 'number' && isFinite(c)) {
    const s = (Math.max(0, Math.floor(c)) & 0xffffff).toString(16);
    return '#' + '000000'.slice(s.length) + s;
  }
  return def;
}

function pad2(n) { return n < 10 ? '0' + n : '' + n; }
function pad3(n) { return n < 10 ? '00' + n : (n < 100 ? '0' + n : '' + n); }

// m:ss.mmm
function fmtTime(ms) {
  if (!isNum(ms)) return '—';
  const t = Math.max(0, Math.floor(ms));
  const m = Math.floor(t / 60000);
  const s = Math.floor((t % 60000) / 1000);
  return m + ':' + pad2(s) + '.' + pad3(t % 1000);
}

// ±s.ss (true minus sign when ahead)
function fmtDelta(ms) {
  const sign = ms < 0 ? '−' : '+';
  return sign + (Math.abs(ms) / 1000).toFixed(2);
}

function fmtScore(n) { return Math.round(n).toLocaleString('en-US'); }

function ordinal(n) {
  const h = n % 100;
  if (h >= 11 && h <= 13) return 'th';
  const d = n % 10;
  return d === 1 ? 'st' : d === 2 ? 'nd' : d === 3 ? 'rd' : 'th';
}

function normTrack(t) {
  if (typeof t === 'string') t = { name: t };
  t = t || {};
  return {
    name: t.name !== null && t.name !== undefined ? String(t.name) : '',
    sub: t.sub !== null && t.sub !== undefined ? String(t.sub) : '',
    colA: cssColor(t.colA, '#0a84ff'),
    colB: cssColor(t.colB, '#bf5af2'),
    points: Array.isArray(t.points) ? t.points : [],
    bestMs: isNum(t.bestMs) ? t.bestMs : null,
    bestLapMs: isNum(t.bestLapMs) ? t.bestLapMs : null,
    bestScore: isNum(t.bestScore) ? t.bestScore : null,
    custom: !!t.custom
  };
}

function defaultSettings(isTouch) {
  return {
    control: isTouch ? 'tilt' : 'touch',
    autoAccel: true,
    sensitivity: 1,
    laps: 3,
    difficulty: 'normal',
    cls: RULE_DEF.cls, items: RULE_DEF.items, grav: RULE_DEF.grav, flight: RULE_DEF.flight,
    ghost: true,
    haptics: true,
    master: 0.9,
    music: 0.6,
    sfx: 0.9,
    quality: 'high'
  };
}

function loadSettings(isTouch) {
  const d = defaultSettings(isTouch);
  try {
    const raw = localStorage.getItem(LS_SETTINGS);
    if (raw) {
      const s = JSON.parse(raw);
      if (s && typeof s === 'object') {
        if (s.control === 'tilt' || s.control === 'touch') d.control = s.control;
        if (typeof s.autoAccel === 'boolean') d.autoAccel = s.autoAccel;
        if (typeof s.ghost === 'boolean') d.ghost = s.ghost;
        if (typeof s.haptics === 'boolean') d.haptics = s.haptics;
        d.sensitivity = clampNum(s.sensitivity, d.sensitivity, 0.5, 1.5);
        const laps = Number(s.laps);
        if ([1, 2, 3, 5].indexOf(laps) >= 0) d.laps = laps;
        if (['easy', 'normal', 'hard'].indexOf(s.difficulty) >= 0) d.difficulty = s.difficulty;
        for (const k in RULE_VALS) if (RULE_VALS[k].indexOf(s[k]) >= 0) d[k] = s[k];
        d.master = clampNum(s.master, d.master, 0, 1);
        d.music = clampNum(s.music, d.music, 0, 1);
        d.sfx = clampNum(s.sfx, d.sfx, 0, 1);
        if (s.quality === 'low' || s.quality === 'high') d.quality = s.quality;
      }
    }
  } catch (e) { /* ignore */ }
  return d;
}

function loadGarage() {
  const g = { craft: GARAGE_DEF.craft, color: GARAGE_DEF.color };
  try {
    const raw = localStorage.getItem(LS_GARAGE);
    if (raw) {
      const s = JSON.parse(raw);
      if (s && typeof s === 'object') {
        if (typeof s.craft === 'string' && s.craft) g.craft = s.craft.slice(0, 32);
        const c = typeof s.color === 'string' ? s.color.toLowerCase() : '';
        if (GARAGE_COLORS.indexOf(c) >= 0) g.color = c;
      }
    }
  } catch (e) { /* ignore */ }
  return g;
}

function loadMirror() {
  try { return localStorage.getItem(LS_MIRROR) === '1'; } catch (e) { return false; }
}

function normCraft(c) {
  const st = c.stats && typeof c.stats === 'object' ? c.stats : {};
  const stats = {};
  for (let i = 0; i < STATS.length; i++) stats[STATS[i][0]] = Math.round(clampNum(st[STATS[i][0]], 0, 0, 5));
  const id = String(c.id);
  return {
    id: id,
    name: c.name !== null && c.name !== undefined && c.name !== '' ? String(c.name) : id,
    sub: c.sub !== null && c.sub !== undefined ? String(c.sub) : '',
    stats: stats,
    volt: c.volt && typeof c.volt === 'object' ? { name: str(c.volt.name), jp: str(c.volt.jp) } : null
  };
}

// Markup builders -----------------------------------------------------------
function segHTML(key, opts, cls) {
  let h = '<div class="seg' + (cls ? ' ' + cls : '') + '" data-key="' + key + '" role="radiogroup" style="--n:' + opts.length + '">' +
    '<span class="seg-thumb" aria-hidden="true"></span>';
  for (let i = 0; i < opts.length; i++) {
    const o = opts[i];
    h += '<button type="button" role="radio" aria-checked="false" data-val="' + o[0] + '"><span class="seg-l">' + o[1] + '</span>' +
      (o[2] ? '<small>' + o[2] + '</small>' : '') + '</button>';
  }
  return h + '</div>';
}
function cellL(label, jp) { return '<span class="cell-l">' + label + '<small>' + jp + '</small></span>'; }
function cellSeg(label, jp, seg) { return '<div class="cell cell-seg">' + cellL(label, jp) + seg + '</div>'; }
function cellSwitch(label, jp, key) {
  return '<div class="cell cell-tap" data-toggle="' + key + '">' + cellL(label, jp) +
    '<button type="button" class="switch" role="switch" aria-checked="false" aria-label="' + label + '" data-key="' + key + '"><span class="knob"></span></button></div>';
}
function cellSlider(label, jp, key, min, max, step) {
  return '<div class="cell cell-slider">' + cellL(label, jp) +
    '<div class="slider"><input type="range" data-key="' + key + '" min="' + min + '" max="' + max + '" step="' + step + '" aria-label="' + label + '">' +
    '<span class="val" data-for="' + key + '"></span></div></div>';
}
function groupH(label, jp) { return '<div class="group-h">' + label + '<span class="jp">' + jp + '</span></div>'; }
function craftBtnHTML(cls, label, jp) {
  return '<button type="button" class="craft-btn ' + cls + '"><span class="cb-dot" aria-hidden="true"></span>' +
    '<span class="cb-lab">' + label + '<span class="jp">' + jp + '</span></span>' +
    '<span class="cb-name">—</span>' + G.chevR + '</button>';
}

// ===========================================================================
// createUI
// ===========================================================================
export function createUI(root, handlers) {
  // the overlay must never scroll (focus() on an off-screen control can scroll an overflow:hidden box)
  root.addEventListener('scroll', function () { if (root.scrollTop || root.scrollLeft) { root.scrollTop = 0; root.scrollLeft = 0; } });
  handlers = handlers || {};
  const isTouch = detectTouch();
  root.classList.add(isTouch ? 'is-touch' : 'is-desktop');

  const settings = loadSettings(isTouch);
  const touch = { left: false, right: false, accel: false, brake: false, drift: false };

  function call(name) {
    const f = handlers[name];
    if (typeof f !== 'function') return undefined;
    const args = Array.prototype.slice.call(arguments, 1);
    try {
      return f.apply(handlers, args);
    } catch (e) {
      console.error('[ui] handler ' + name + ' failed', e);
      return undefined;
    }
  }
  function snd(name) { call('onUiSound', name); }

  function mk(cls, html) {
    const d = document.createElement('div');
    d.className = cls;
    if (html) d.innerHTML = html;
    root.appendChild(d);
    return d;
  }
  function $(scope, sel) { return scope.querySelector(sel); }
  function textNode(el, init) {
    const t = document.createTextNode(init);
    el.textContent = '';
    el.appendChild(t);
    return t;
  }
  function mkSpan(cls, parent) {
    const s = document.createElement('span');
    s.className = cls;
    if (parent) parent.appendChild(s);
    return s;
  }
  function press(el, fn, sound) {
    el.addEventListener('click', function (e) {
      if (el.disabled) return;
      if (sound !== null) snd(sound || 'ui_select');
      fn(e);
    });
  }
  function restartAnim(el, cls) {
    el.classList.remove(cls);
    void el.offsetWidth; // reflow so the animation replays
    el.classList.add(cls);
  }

  // =========================================================================
  // DOM
  // =========================================================================
  const scr = {};

  const howto = [
    ['Steer', isTouch ? 'Tilt your device' : 'Arrow keys or A / D', '傾けて操作'],
    ['Drift', 'Hold in corners, release to boost', '溜めて離すと加速'],
    ['Items', isTouch ? 'Grab pods, tap to use' : 'Grab pods, Shift / E to use', 'アイテム'],
    ['Fly', 'Hit a blue gate, hold Drift to climb', '青いゲートで空へ'],
    ['Volt', isTouch ? 'Fill the gauge, tap the Volt button' : 'Fill the gauge, press Q', '必殺技']
  ].map(function (r) {
    return '<li><b>' + r[0] + '</b><span>' + r[1] + ' <span class="jp">' + r[2] + '</span></span></li>';
  }).join('');

  scr.title = mk('screen menu s-title',
    '<div class="wrap title-wrap">' +
      '<section class="t-brand">' +
        '<h1 class="wordmark">VOLTLINE</h1>' +
        '<p class="tagline">Electric hover racing.<span class="jp">エレクトリック・ホバーレース</span></p>' +
        '<ul class="howto">' + howto + '</ul>' +
        '<div class="name-row">' +
          '<label class="name-field glass"><span class="nf-lab">Pilot<span class="jp">名前</span></span>' +
            '<input class="in-name" type="text" maxlength="12" placeholder="PILOT" autocomplete="off" autocorrect="off" autocapitalize="characters" spellcheck="false" enterkeyhint="done" aria-label="Pilot name"></label>' +
          '<button type="button" class="icon-btn glass b-set" aria-label="Settings" title="Settings">' + G.gear + '</button>' +
        '</div>' +
        craftBtnHTML('glass b-craft', 'Craft', '機体') +
        '<div class="lvl" aria-label="Pilot level"><span class="lvl-n">Lv 1</span><span class="lvl-bar"><i></i></span><span class="lvl-s">' + G.star + '<b>0</b></span></div>' +
        '<button type="button" class="craft-btn glass b-studio">' + G.pencil +
          '<span class="cb-lab">Course Studio<span class="jp">コース作成</span></span><span class="cb-name"></span>' + G.chevR + '</button>' +
      '</section>' +
      '<section class="t-panel glass">' +
        '<div class="modes" role="radiogroup" aria-label="Mode">' +
          [['tour', 'Tour', 'ツアー', G.mTour], ['race', 'Race', 'レース', G.mRace], ['sky', 'Sky', '空中レース', G.mSky], ['stunt', 'Stunt', 'スタント', G.mStunt],
            ['gp', 'GP', 'グランプリ', G.mGp], ['ko', 'KO', '脱落戦', G.mKo], ['trial', 'Trial', 'タイム', G.mTrial], ['daily', 'Daily', 'デイリー', G.cal]].map(function (m) {
            return '<button type="button" class="md" role="radio" aria-checked="false" data-val="' + m[0] + '">' + m[3] +
              '<span class="md-t"><b>' + m[1] + '</b><small>' + m[2] + '</small></span></button>';
          }).join('') + '</div>' +
        '<div class="trk-slot">' +
          '<div class="trk-card">' +
            '<button type="button" class="chev b-prev" aria-label="Previous course">' + G.chevL + '</button>' +
            '<canvas class="trk-prev" width="96" height="60" data-w="96" data-h="60" aria-hidden="true"></canvas>' +
            '<div class="trk-info">' +
              '<div class="trk-name">—</div>' +
              '<div class="trk-srow"><span class="tag tag-custom">Custom<span class="jp">自作</span></span><span class="trk-sub"></span></div>' +
              '<div class="trk-best"><span class="trk-best-l">Best</span><b class="trk-best-v">—</b></div>' +
            '</div>' +
            '<button type="button" class="chev b-next" aria-label="Next course">' + G.chevR + '</button>' +
          '</div>' +
          '<div class="dly-card" aria-label="Daily Challenge">' +
            '<canvas class="dly-prev" width="96" height="60" data-w="96" data-h="60" aria-hidden="true"></canvas>' +
            '<div class="dly-info">' +
              '<div class="dly-h">' + G.cal + '<span>Daily Challenge</span><span class="dly-date"></span></div>' +
              '<div class="dly-nrow"><span class="dly-name">—</span><span class="dly-sub"></span></div>' +
              '<div class="dly-craft"></div>' +
              '<div class="dly-best"></div>' +
            '</div>' +
          '</div>' +
          '<div class="tour-card">' +
            '<div class="tc-ring"><span>' + G.star + '</span><b class="tc-stars">0</b><small class="tc-max">/ 60</small></div>' +
            '<div class="tc-info"><div class="tc-h">Next mission<span class="jp">次のミッション</span></div><div class="tc-n">—</div><div class="tc-s"></div></div>' +
          '</div>' +
          '<div class="gp-card">' +
            '<div class="gp-info"><div class="gp-name">Grand Prix</div>' +
              '<div class="gp-sub"><span class="gp-count">5 courses</span> · points<span class="jp">全コース連戦</span></div></div>' +
            '<div class="gp-dots"></div>' +
          '</div>' +
        '</div>' +
        '<p class="mode-cap" aria-live="polite"><span class="mc-en"></span><span class="jp mc-jp"></span></p>' +
        '<div class="trk-opts">' +
          '<button type="button" class="chip-tg b-mirror" role="switch" aria-checked="false" aria-label="Mirror">' + G.mirror +
            '<span>Mirror</span><small>ミラー</small><span class="mini-sw" aria-hidden="true"><i></i></span></button>' +
          '<button type="button" class="chip-tg chip-edit b-edit hide" aria-label="Edit course">' + G.pencil +
            '<span>Edit</span><small>編集</small></button>' +
          '<button type="button" class="chip-tg chip-rules b-rules" aria-label="Race rules">' + G.tune +
            '<span class="rl-t">Rules</span><small class="rl-s">ルール</small></button>' +
        '</div>' +
        '<div class="play-row">' +
          '<button type="button" class="btn btn-primary btn-lg b-play" data-autofocus>' + G.play + '<span>Play</span></button>' +
          '<button type="button" class="btn btn-secondary btn-stack b-host">' + G.host + '<span>Host</span></button>' +
          '<button type="button" class="btn btn-secondary btn-stack b-join">' + G.join + '<span>Join</span></button>' +
        '</div>' +
      '</section>' +
    '</div>');

  scr.join = mk('screen menu s-join',
    '<div class="wrap card glass join-card" role="dialog" aria-label="Join room">' +
      '<h2 class="card-h">Join Room<span class="jp">ルームに参加</span></h2>' +
      '<p class="card-sub">Enter the 4-character code from the host.<span class="jp">ホストの4文字コードを入力</span></p>' +
      '<input class="in-code" type="text" maxlength="4" placeholder="ABCD" autocomplete="off" autocorrect="off" autocapitalize="characters" spellcheck="false" enterkeyhint="go" aria-label="Room code">' +
      '<div class="btn-row">' +
        '<button type="button" class="btn btn-secondary b-cancel">Cancel</button>' +
        '<button type="button" class="btn btn-primary b-connect" disabled>Connect</button>' +
      '</div>' +
    '</div>');

  scr.lobby = mk('screen menu s-lobby',
    '<div class="wrap card glass lobby-card">' +
      '<section class="lb-left">' +
        '<div class="eyebrow">Room Code<span class="jp">ルームコード</span></div>' +
        '<div class="lb-code">····</div>' +
        '<div class="btn-row lb-share">' +
          '<button type="button" class="btn btn-secondary btn-sm b-copy">' + G.copy + '<span>Copy</span></button>' +
          '<button type="button" class="btn btn-secondary btn-sm b-share">' + G.share + '<span>Share</span></button>' +
        '</div>' +
        '<div class="eyebrow lb-eyebrow"><span>Course<span class="jp">コース</span></span><span class="lb-laps"></span><button type="button" class="link-btn lb-rules">Rules</button></div>' +
        '<div class="lb-course">' +
          '<button type="button" class="chev lb-prev" aria-label="Previous course">' + G.chevL + '</button>' +
          '<canvas class="lb-canvas" width="64" height="44" data-w="64" data-h="44" aria-hidden="true"></canvas>' +
          '<div class="lb-cinfo"><div class="lb-cname">—</div><div class="lb-csub"></div></div>' +
          '<button type="button" class="chev lb-next" aria-label="Next course">' + G.chevR + '</button>' +
        '</div>' +
        craftBtnHTML('in-card lb-craft', 'Change craft', '機体を変更') +
      '</section>' +
      '<section class="lb-right">' +
        '<div class="eyebrow">Racers<span class="jp">参加者</span></div>' +
        '<div class="group lb-slots"></div>' +
        '<div class="lb-status"></div>' +
        '<div class="lb-foot">' +
          '<button type="button" class="btn btn-primary b-start" data-autofocus>' + G.play + '<span>Start</span></button>' +
          '<button type="button" class="btn btn-secondary b-leave" data-autofocus>Leave</button>' +
          '<div class="lb-wait"><span class="mini-spin" aria-hidden="true"></span><span>Waiting for host…<span class="jp">ホストを待っています</span></span></div>' +
        '</div>' +
        '<div class="lb-note">AI fills empty slots<span class="jp">空き枠はAIが参加します</span></div>' +
      '</section>' +
    '</div>');

  scr.hud = mk('screen s-hud',
    '<div class="hud-pos glass-hud"><span class="p-num">1</span><span class="p-ord">st</span><span class="p-tot">/6</span>' +
      '<span class="hud-ko"><span class="ko-l">Alive</span><b class="ko-v">0</b></span></div>' +
    '<div class="hud-delta glass-hud"><span class="d-val">+0.00</span><span class="d-lab">vs Best</span></div>' +
    '<div class="hud-score glass-hud"><span class="sc-v">0</span><span class="sc-m"><b>×1</b><i class="sc-bar"><u></u></i></span></div>' +
    '<div class="hud-goals glass-hud hide"></div>' +
    '<div class="hud-mirror glass-hud">' + G.mirror + '<span>Mirror</span></div>' +
    '<div class="hud-tr">' +
      '<div class="pause-btn glass-hud" role="button" aria-label="Pause">' + G.pause + '</div>' +
      '<div class="mm-card glass-hud"><canvas class="mm" width="128" height="128"></canvas></div>' +
    '</div>' +
    '<div class="pill pill-wrong">' + G.warn + '<span>Wrong Way</span><span class="jp">逆走</span></div>' +
    '<div class="hud-bottom">' +
      '<div class="pills">' +
        '<div class="pill pill-ring">' + G.mSky + '<span class="pr-t">Flying</span></div>' +
        '<div class="pill pill-slip">' + G.wind + '<span>Slipstream</span></div>' +
        '<div class="pill pill-shield">' + G.shield + '<span>Shield</span></div>' +
      '</div>' +
      '<div class="speed-card glass-hud">' +
        '<div class="spd"><span class="spd-v">0</span><span class="spd-u">km/h</span></div>' +
        '<div class="chg"><i class="chg-fill"></i></div>' +
        '<div class="steer-ind" aria-hidden="true"><i class="steer-mid"></i><i class="steer-dot"></i></div>' +
      '</div>' +
    '</div>' +
    '<div class="item" role="button" aria-label="Use item" data-item="">' +
      '<div class="item-disc glass-hud">' + ITEM_SVG + '<span class="item-empty"></span></div>' +
      '<span class="item-badge">×2</span>' +
      '<span class="item-cap"></span>' +
    '</div>' +
    '<div class="volt" role="button" aria-label="Volt Drive">' +
      '<div class="volt-disc"><span class="volt-in">' + G.volt + (isTouch ? '' : '<kbd>Q</kbd>') + '</span></div>' +
      '<span class="item-cap volt-cap">Volt</span>' +
    '</div>' +
    '<div class="tc steer"><div class="pad pad-l">' + G.chevL + '</div><div class="pad pad-r">' + G.chevR + '</div></div>' +
    '<div class="tc tc-btn b-drift">' + G.drift + G.mSky + '<span class="bd-t">Drift</span></div>' +
    '<div class="tc tc-btn b-brake">' + G.brake + '<span class="bb-t">Brake</span></div>' +
    '<div class="tc tc-btn b-accel">' + G.accel + '<span>Accel</span></div>' +
    '<div class="keyhint glass-hud">' +
      '<div class="kh-row"><span class="keys"><kbd>←</kbd><kbd>→</kbd><span class="or">/</span><kbd>A</kbd><kbd>D</kbd></span><span>Steer</span></div>' +
      '<div class="kh-row"><span class="keys"><kbd>Space</kbd></span><span>Drift</span></div>' +
      '<div class="kh-row"><span class="keys"><kbd>Shift</kbd><span class="or">/</span><kbd>E</kbd></span><span>Item</span></div>' +
      '<div class="kh-row"><span class="keys"><kbd>Q</kbd></span><span>Volt</span></div>' +
      '<div class="kh-row"><span class="keys"><kbd>Space</kbd><span class="or">/</span><kbd>↓</kbd></span><span>Climb / dive</span></div>' +
      '<div class="kh-row"><span class="keys"><kbd>Esc</kbd></span><span>Pause</span></div>' +
    '</div>');

  scr.results = mk('screen menu s-results',
    '<div class="wrap card glass res-card">' +
      '<section class="res-left">' +
        '<h2 class="res-title">Results</h2>' +
        '<p class="res-sub"></p>' +
        '<span class="badge res-badge"></span>' +
        '<div class="res-wait"><span class="mini-spin" aria-hidden="true"></span><span>Waiting for other racers…<span class="jp">他の選手を待っています</span></span></div>' +
        '<div class="res-btns">' +
          '<button type="button" class="btn btn-primary b-primary" data-autofocus>Continue</button>' +
          '<button type="button" class="btn btn-secondary b-secondary" data-autofocus>Menu</button>' +
          '<button type="button" class="btn btn-tertiary b-replay hide">' + G.replay + '<span>Replay</span><small>リプレイ</small></button>' +
        '</div>' +
      '</section>' +
      '<section class="res-right">' +
        '<div class="aw hide">' +
          '<div class="aw-goals"></div>' +
          '<div class="aw-xp"><span class="aw-lv">Lv 1</span><span class="lvl-bar"><i></i></span><b class="aw-add">+0 XP</b></div>' +
          '<div class="aw-un"></div>' +
        '</div>' +
        '<div class="r-table"><div class="r-head"></div><div class="r-body"></div></div>' +
      '</section>' +
    '</div>');

  scr.loading = mk('screen menu s-loading',
    '<div class="wrap load-wrap"><div class="spinner" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>' +
    '<div class="load-t">Loading</div></div>');

  scr.tour = mk('screen menu s-tour',
    '<div class="wrap card glass tour-wrap">' +
      '<header class="tour-head">' +
        '<button type="button" class="chev tour-back" aria-label="Back">' + G.chevL + '</button>' +
        '<h2>Volt Tour<span class="jp">ツアー</span></h2>' +
        '<span class="tour-stars">' + G.star + '<b>0</b><small>/ 60</small></span>' +
      '</header>' +
      '<div class="tour-chaps" role="tablist"></div>' +
      '<div class="tour-list"></div>' +
    '</div>');

  // Course Studio: drawing stage (left) + glass control panel (right)
  scr.studio = mk('screen s-studio',
    '<div class="st-stage">' +
      '<canvas class="st-cv" aria-label="Course drawing area"></canvas>' +
      '<div class="st-hint" aria-hidden="true">' + G.loop +
        '<b>Draw a loop with your finger</b><span>指で一周ぐるっと描いてください</span></div>' +
      '<button type="button" class="st-back glass-hud" aria-label="Back">' + G.chevL + '<span>Back</span></button>' +
      '<div class="st-status glass-hud hide" aria-live="polite"><i class="st-sdot"></i><span class="st-msg"></span></div>' +
    '</div>' +
    '<aside class="st-panel glass" aria-label="Course Studio">' +
      '<header class="st-head"><h2>Course Studio<span class="jp">コース作成</span></h2><span class="st-len">—</span></header>' +
      '<div class="st-body">' +
        '<label class="name-field st-namef"><span class="nf-lab">Name<span class="jp">名前</span></span>' +
          '<input class="st-name" type="text" maxlength="16" placeholder="MY COURSE" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="done" aria-label="Course name"></label>' +
        '<div class="st-sec"><div class="eyebrow">World<span class="jp">ワールド</span></div>' +
          '<div class="st-themes" role="radiogroup" aria-label="World"></div></div>' +
        '<div class="st-sec"><div class="eyebrow">Hills<span class="jp">起伏</span></div>' +
          segHTML('hills', [['0', 'Flat', '平坦'], ['1', 'Rolling', '起伏'], ['2', 'Wild', '激しい']], 'st-hills') + '</div>' +
        '<div class="btn-row st-tools">' +
          '<button type="button" class="btn btn-secondary st-random">' + G.dice + '<span class="bl"><span>Random</span><small>ランダム生成</small></span></button>' +
          '<button type="button" class="btn btn-secondary st-share">' + G.share + '<span class="bl"><span>Share</span><small>共有</small></span></button>' +
        '</div>' +
        '<div class="st-code hide"><span class="st-code-l">Code<span class="jp">共有コード</span></span><span class="st-code-v"></span></div>' +
        '<button type="button" class="btn btn-secondary btn-danger st-delete hide">' + G.trash + '<span>Delete</span><small>削除</small></button>' +
      '</div>' +
      '<div class="st-foot">' +
        '<button type="button" class="btn btn-secondary st-save">' + G.save + '<span class="bl"><span>Save</span><small>保存</small></span></button>' +
        '<button type="button" class="btn btn-primary st-play">' + G.play + '<span class="bl"><span>Test Drive</span><small>試走</small></span></button>' +
      '</div>' +
    '</aside>');

  // Replay: minimal overlay over the 3D view
  scr.replay = mk('screen s-replay',
    '<div class="rp-top">' +
      '<span class="rp-badge glass-hud"><i class="rp-dot"></i>REPLAY</span>' +
      '<span class="rp-follow glass-hud hide"><span class="rp-fl">Following</span><b class="rp-fn"></b></span>' +
    '</div>' +
    '<div class="rp-ctl glass-hud">' +
      '<div class="rp-prog"><span class="rp-t">0:00.0</span><div class="rp-bar"><i class="rp-fill"></i></div><span class="rp-d">0:00.0</span></div>' +
      '<div class="rp-btns">' +
        '<button type="button" class="rp-b rp-cam">' + G.camera + '<span class="bl"><span>Camera</span><small>カメラ</small></span><span class="rp-camv">TV</span></button>' +
        '<button type="button" class="rp-b rp-restart">' + G.restart + '<span class="bl"><span>Restart</span><small>最初から</small></span></button>' +
        '<button type="button" class="rp-b rp-exit">' + G.close + '<span class="bl"><span>Exit</span><small>終了</small></span></button>' +
      '</div>' +
    '</div>');

  const fx = mk('fx', '<div class="flash"></div><div class="count"></div><div class="trick" aria-live="polite"></div><div class="pops" aria-hidden="true"></div>');

  const island = mk('island',
    '<div class="isl-base">' +
      '<span class="isl-left"><span class="isl-lap"><span class="isl-lab">Lap</span><b class="isl-lapv">1/3</b></span>' +
        '<span class="isl-fin">' + G.check + '<span>Finished</span></span></span>' +
      '<span class="isl-time">0:00.000</span>' +
    '</div>' +
    '<div class="isl-msg" aria-live="polite"></div>');

  const pauseEl = mk('layer o-pause',
    '<div class="card glass pause-card" role="dialog" aria-label="Paused">' +
      '<h2 class="card-h">Paused<span class="jp">一時停止</span></h2>' +
      '<div class="pause-grid">' +
        '<button type="button" class="btn btn-primary btn-lg b-resume" data-autofocus>' + G.play + '<span>Resume</span></button>' +
        '<button type="button" class="btn btn-secondary b-restart">Restart</button>' +
        '<button type="button" class="btn btn-secondary b-recal">Recalibrate Tilt</button>' +
        '<button type="button" class="btn btn-secondary b-psettings">' + G.gear + '<span>Settings</span></button>' +
        '<button type="button" class="btn btn-secondary btn-danger b-quit">Quit</button>' +
      '</div>' +
    '</div>');

  const setEl = mk('layer o-settings',
    '<div class="sheet glass" role="dialog" aria-label="Settings">' +
      '<header class="sheet-head"><h2>Settings<span class="jp">設定</span></h2>' +
        '<button type="button" class="link-btn b-done" data-autofocus>Done</button></header>' +
      '<div class="sheet-body">' +
        groupH('Controls', '操作') +
        '<div class="group">' +
          cellSeg('Steering', '操作方法', segHTML('control', [['tilt', 'Tilt'], ['touch', 'Touch']])) +
          cellSwitch('Auto-accelerate', '自動アクセル', 'autoAccel') +
          cellSlider('Tilt sensitivity', '傾き感度', 'sensitivity', 0.5, 1.5, 0.05) +
          '<button type="button" class="cell cell-btn b-srecal">' + cellL('Recalibrate tilt', '傾きの基準をリセット') + '</button>' +
        '</div>' +
        groupH('Race', 'レース') +
        '<div class="group">' +
          cellSwitch('Ghost', 'タイムアタックのゴースト', 'ghost') +
          cellSwitch('Haptics', '振動', 'haptics') +
        '</div>' +
        groupH('Sound', 'サウンド') +
        '<div class="group">' +
          cellSlider('Master', '全体音量', 'master', 0, 1, 0.05) +
          cellSlider('Music', '音楽', 'music', 0, 1, 0.05) +
          cellSlider('Effects', '効果音', 'sfx', 0, 1, 0.05) +
        '</div>' +
        groupH('Display', '表示') +
        '<div class="group">' +
          cellSeg('Quality', '画質', segHTML('quality', [['low', 'Low'], ['high', 'High']])) +
        '</div>' +
        '<p class="sheet-foot">Saved on this device.<span class="jp">設定はこの端末に保存されます</span></p>' +
      '</div>' +
    '</div>');

  // Race rules: everything the player can mix freely (laps, rivals, class, items, gravity, flight)
  const rulesEl = mk('layer o-settings o-rules',
    '<div class="sheet glass" role="dialog" aria-label="Race rules">' +
      '<header class="sheet-head"><button type="button" class="link-btn b-rreset">Reset</button><h2>Race Rules<span class="jp">ルール</span></h2>' +
        '<button type="button" class="link-btn b-done" data-autofocus>Done</button></header>' +
      '<div class="sheet-body">' +
        '<div class="group">' +
          cellSeg('Speed class', '全体の速さ', segHTML('cls', [['club', 'Club', 'ゆったり'], ['pro', 'Pro', '標準'], ['volt', 'Volt', '最速']])) +
          cellSeg('Flight', '空を飛ぶ区間', segHTML('flight', [['off', 'Off', '地上のみ'], ['gates', 'Gates', 'ゲート'], ['all', 'All sky', '全編飛行']])) +
          cellSeg('Items', 'アイテム', segHTML('items', [['off', 'Off', 'なし'], ['on', 'On', '標準'], ['chaos', 'Chaos', '乱戦']])) +
          cellSeg('Gravity', '重力', segHTML('grav', [['normal', 'Normal', '標準'], ['low', 'Low', '大ジャンプ']])) +
          cellSeg('Laps', '周回数', segHTML('laps', [['1', '1'], ['2', '2'], ['3', '3'], ['5', '5']])) +
          cellSeg('Rivals', 'CPUの強さ', segHTML('difficulty', [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']])) +
        '</div>' +
        '<p class="sheet-foot">Used in Race, Sky, Stunt, GP, KO, Trial and rooms you host. Best times are kept per rule set.' +
          '<span class="jp">ツアーとデイリーは専用ルールで走ります</span></p>' +
      '</div>' +
    '</div>');

  // Garage: full-screen layer (left = swipe stage over the 3D showcase), glass panel docked right
  const gEl = mk('garage',
    '<div class="g-panel glass" role="dialog" aria-label="Garage">' +
      '<header class="g-head"><h2>Garage<span class="jp">ガレージ</span></h2>' +
        '<button type="button" class="link-btn g-done" data-autofocus>Done</button></header>' +
      '<div class="g-body">' +
        '<div class="g-hero"><div class="g-hname">—</div><div class="g-hsub"></div></div>' +
        '<div class="g-crafts" role="radiogroup" aria-label="Craft"></div>' +
        '<div class="g-stats">' +
          STATS.map(function (s) {
            return '<span class="g-sl">' + s[1] + '<small>' + s[2] + '</small></span>' +
              '<span class="g-bar" role="img" data-stat="' + s[0] + '" aria-label="' + s[1] + '"><i></i><i></i><i></i><i></i><i></i></span>';
          }).join('') +
        '</div>' +
        '<div class="g-volt"><span class="g-vi">' + G.volt + '</span><span class="g-vt"><b></b><small></small></span></div>' +
        '<div class="g-colors g-trailsec">' +
          '<div class="eyebrow">Boost trail<span class="jp">ブーストの軌跡</span></div>' +
          '<div class="g-trails" role="radiogroup" aria-label="Boost trail"></div>' +
        '</div>' +
        '<div class="g-colors">' +
          '<div class="eyebrow">Color<span class="jp">カラー</span></div>' +
          '<div class="g-swatches" role="radiogroup" aria-label="Color">' +
            GARAGE_COLORS.map(function (c, i) {
              return '<button type="button" class="g-sw" role="radio" aria-checked="false" data-color="' + c + '" aria-label="' + COLOR_NAMES[i] +
                '" title="' + COLOR_NAMES[i] + '" style="--c:' + c + '"></button>';
            }).join('') +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="g-foot"><button type="button" class="btn btn-primary g-done" data-autofocus>Done</button></div>' +
    '</div>');
  gEl.setAttribute('aria-hidden', 'true');

  // iOS-style alert (destructive confirmations)
  const cfEl = mk('layer o-confirm',
    '<div class="alert glass" role="alertdialog" aria-modal="true">' +
      '<div class="al-body"><h2 class="al-t"></h2><p class="al-m"></p></div>' +
      '<div class="al-btns">' +
        '<button type="button" class="al-b al-cancel" data-autofocus>Cancel</button>' +
        '<button type="button" class="al-b al-ok"></button>' +
      '</div>' +
    '</div>');

  // =========================================================================
  // State
  // =========================================================================
  let current = '';
  let paused = false;
  let setOpen = false;
  let tracks = [];
  let trackIndex = 0;
  let mode = 'tour';
  try { const m = localStorage.getItem(LS_MODE); if (MODES.indexOf(m) >= 0) mode = m; } catch (e) { /* ignore */ }
  let rulesOpen = false;
  let lobbyCode = '';
  let lobbyIsHost = false;
  let lobbyLaps = 0;
  let lobbyRules = null;
  let controlMode = '';
  let controlAuto = null;
  let lastOpts = { canRestart: false, tilt: false };
  let pauseOptKey = null;
  let crafts = [];
  const garage = loadGarage();
  let gOpen = false;
  let mirror = loadMirror();
  let daily = null;
  let cfOpen = false;
  let cfFn = null;

  // =========================================================================
  // Focus helpers
  // =========================================================================
  function isShown(el) {
    if (!el || el.offsetParent === null) return false;
    try { return getComputedStyle(el).visibility !== 'hidden'; } catch (e) { return true; }
  }
  function focusEl(el) {
    try { el.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
  }
  function focusDefault(scope) {
    if (isTouch || !scope) return;
    const list = scope.querySelectorAll('[data-autofocus]');
    for (let i = 0; i < list.length; i++) {
      const t = list[i];
      if (!t.disabled && isShown(t)) { focusEl(t); return; }
    }
  }
  function blurActive() {
    const a = document.activeElement;
    if (a && a !== document.body && root.contains(a)) {
      try { a.blur(); } catch (e) { /* ignore */ }
    }
  }

  // =========================================================================
  // Screen switching
  // =========================================================================
  function show(screen) {
    if (SCREENS.indexOf(screen) < 0) return;
    if (screen === current) return;
    const prev = current;
    blurActive();
    if (cfOpen) closeConfirm(false);
    if (setOpen) openSettings(false);
    if (rulesOpen) openRules(false);
    if (gOpen) openGarage(false, true);
    for (let i = 0; i < SCREENS.length; i++) {
      const n = SCREENS[i];
      scr[n].classList.toggle('active', n === screen);
    }
    current = screen;
    root.scrollTop = 0; root.scrollLeft = 0;
    root.classList.toggle('hud-on', screen === 'hud');
    root.classList.toggle('studio-on', screen === 'studio');
    root.classList.toggle('replay-on', screen === 'replay');
    if (prev === 'hud' || screen === 'hud') resetTouch();
    if (screen !== 'hud' && paused) setPaused(false);
    if (prev === 'studio' || screen === 'studio') studioReset();
    if (screen === 'replay') replayReset();
    if (screen === 'hud') {
      hintAcc = 0;
      hintLast = 0;
      hintDone = false;
      keyhintEl.classList.remove('fade');
    }
    if (screen === 'title' || screen === 'lobby') redrawPreviews();
    if (screen === 'join') {
      cleanCode();
      if (!isTouch) focusEl(codeIn);
    } else if (screen !== 'hud' && screen !== 'loading') {
      focusDefault(scr[screen]);
    }
  }

  // =========================================================================
  // Segmented controls
  // =========================================================================
  function segButtons(seg) { return seg.querySelectorAll('button[data-val]'); }
  function setSeg(seg, val) {
    const bs = segButtons(seg);
    let idx = -1;
    for (let i = 0; i < bs.length; i++) {
      const on = bs[i].getAttribute('data-val') === String(val);
      bs[i].classList.toggle('on', on);
      bs[i].setAttribute('aria-checked', on ? 'true' : 'false');
      if (on) idx = i;
    }
    seg.style.setProperty('--i', String(idx < 0 ? 0 : idx));
    seg.classList.toggle('none', idx < 0);
  }
  function wireSeg(seg, onPick) {
    seg.addEventListener('click', function (e) {
      const t = e.target;
      const b = t && t.closest ? t.closest('button[data-val]') : null;
      if (!b || !seg.contains(b) || b.disabled) return;
      snd('ui_move');
      onPick(b.getAttribute('data-val'));
    });
  }
  function segStep(seg, d) {
    const bs = segButtons(seg);
    let idx = -1;
    for (let i = 0; i < bs.length; i++) if (bs[i].classList.contains('on')) idx = i;
    const next = Math.max(0, Math.min(bs.length - 1, (idx < 0 ? 0 : idx + d)));
    if (next === idx || !bs[next]) return;
    bs[next].click();
    focusEl(bs[next]);
  }

  // =========================================================================
  // Title
  // =========================================================================
  const nameIn = $(scr.title, '.in-name');
  const modeSeg = $(scr.title, '.modes');
  const trkCanvas = $(scr.title, '.trk-prev');
  const trkName = $(scr.title, '.trk-name');
  const trkSub = $(scr.title, '.trk-sub');
  const trkBest = $(scr.title, '.trk-best-v');
  const trkBestL = $(scr.title, '.trk-best-l');
  const btnPrev = $(scr.title, '.b-prev');
  const btnNext = $(scr.title, '.b-next');
  const gpCount = $(scr.title, '.gp-count');
  const gpDots = $(scr.title, '.gp-dots');

  try {
    const saved = localStorage.getItem(LS_NAME);
    if (saved) nameIn.value = String(saved).slice(0, 12);
  } catch (e) { /* ignore */ }

  function saveName() {
    try { localStorage.setItem(LS_NAME, nameIn.value.trim().slice(0, 12)); } catch (e) { /* ignore */ }
  }
  nameIn.addEventListener('input', saveName);
  nameIn.addEventListener('change', saveName);

  function guardKeys(input, onEnter) {
    // keep typing from leaking into game key handlers
    input.addEventListener('keydown', function (e) {
      e.stopPropagation();
      if (e.key === 'Enter') {
        e.preventDefault();
        onEnter();
      }
    });
    input.addEventListener('keyup', function (e) { e.stopPropagation(); });
    input.addEventListener('keypress', function (e) { e.stopPropagation(); });
  }
  guardKeys(nameIn, function () { nameIn.blur(); });

  function getName() {
    const v = nameIn.value.replace(/\s+/g, ' ').trim().slice(0, 12);
    return v || 'PILOT';
  }

  const modeCap = $(scr.title, '.mode-cap');
  const mcEn = $(scr.title, '.mc-en');
  const mcJp = $(scr.title, '.mc-jp');
  (function () {
    const bs = segButtons(modeSeg);
    for (let i = 0; i < bs.length; i++) {
      const t = MODE_TITLES[bs[i].getAttribute('data-val')];
      if (t) { bs[i].title = t; bs[i].setAttribute('aria-label', t); }
    }
  })();

  function applyMode(anim) {
    setSeg(modeSeg, mode);
    for (let i = 0; i < MODES.length; i++) scr.title.classList.toggle('m-' + MODES[i], MODES[i] === mode);
    const cap = MODE_CAP[mode] || ['', ''];
    mcEn.textContent = cap[0];
    mcJp.textContent = cap[1];
    if (anim) restartAnim(modeCap, 'pop');
    if (mode === 'daily') renderDaily();
    else renderTrackViews();
  }
  wireSeg(modeSeg, function (val) {
    if (MODES.indexOf(val) < 0 || val === mode) return;
    mode = val;
    try { localStorage.setItem(LS_MODE, mode); } catch (e) { /* ignore */ }
    applyMode(true);
    call('onMode', mode);
  });
  const btnRules = $(scr.title, '.b-rules');
  press(btnRules, function () { openRules(true); });
  function renderRules() {
    const t = rulesText(settings);
    $(btnRules, '.rl-t').textContent = t.length ? t.slice(0, 2).join(' · ') + (t.length > 2 ? ' +' + (t.length - 2) : '') : 'Rules';
    $(btnRules, '.rl-s').classList.toggle('hide', t.length > 0);
    btnRules.classList.toggle('mod', t.length > 0);
  }

  function stepTrack(d) {
    const n = tracks.length;
    if (n < 2 || mode === 'daily' || mode === 'tour') return;
    // the UI does not assume the change: main calls setTracks/selectTrack back
    call('onTrack', wrapIdx(trackIndex + d, n));
  }
  press(btnPrev, function () { stepTrack(-1); }, 'ui_move');
  press(btnNext, function () { stepTrack(1); }, 'ui_move');

  press($(scr.title, '.b-play'), function () { saveName(); call('onPlay', mode); });
  press($(scr.title, '.b-host'), function () { saveName(); call('onHost'); });
  press($(scr.title, '.b-join'), function () { saveName(); show('join'); });
  press($(scr.title, '.b-set'), function () { openSettings(true); });
  press($(scr.title, '.b-studio'), function () { saveName(); call('onStudioOpen'); });
  const trkCard = $(scr.title, '.trk-card');
  const btnEdit = $(scr.title, '.b-edit');
  press(btnEdit, function () {
    const t = tracks[trackIndex];
    if (t && t.custom) call('onStudioEdit', trackIndex);
  });

  // Daily card ---------------------------------------------------------------
  const dlyCanvas = $(scr.title, '.dly-prev');
  const dlyDate = $(scr.title, '.dly-date');
  const dlyName = $(scr.title, '.dly-name');
  const dlySub = $(scr.title, '.dly-sub');
  const dlyCraft = $(scr.title, '.dly-craft');
  const dlyBest = $(scr.title, '.dly-best');

  function setDaily(d) {
    d = d || {};
    daily = {
      dateLabel: str(d.dateLabel),
      name: str(d.name),
      sub: str(d.sub),
      colA: cssColor(d.colA, '#ff9f0a'),
      colB: cssColor(d.colB, '#ff2bd6'),
      points: Array.isArray(d.points) ? d.points : [],
      craftName: str(d.craftName),
      bestMs: isNum(d.bestMs) ? d.bestMs : null
    };
    renderDaily();
  }
  function renderDaily() {
    const d = daily;
    dlyDate.textContent = d ? d.dateLabel : '';
    dlyName.textContent = d && d.name ? d.name : '—';
    dlySub.textContent = d ? d.sub : '';
    dlyCraft.textContent = '';
    dlyCraft.appendChild(document.createTextNode('Craft: '));
    const b = document.createElement('b');
    b.textContent = d && d.craftName ? d.craftName : '—';
    dlyCraft.appendChild(b);
    dlyCraft.appendChild(document.createTextNode(' (fixed)'));
    mkSpan('jp', dlyCraft).textContent = '機体固定';
    dlyBest.textContent = '';
    if (d && d.bestMs !== null) {
      dlyBest.appendChild(document.createTextNode('Best today'));
      mkSpan('jp', dlyBest).textContent = '本日のベスト';
      const v = document.createElement('b');
      v.textContent = fmtTime(d.bestMs);
      dlyBest.appendChild(v);
    } else {
      dlyBest.appendChild(document.createTextNode('No time yet'));
      mkSpan('jp', dlyBest).textContent = '未記録';
    }
    dlyBest.classList.toggle('none', !(d && d.bestMs !== null));
    drawCourse(dlyCanvas, d);
  }

  // Mirror toggle ------------------------------------------------------------
  const btnMirror = $(scr.title, '.b-mirror');
  function renderMirror() {
    btnMirror.classList.toggle('on', mirror);
    btnMirror.setAttribute('aria-checked', mirror ? 'true' : 'false');
  }
  press(btnMirror, function () {
    mirror = !mirror;
    try { localStorage.setItem(LS_MIRROR, mirror ? '1' : '0'); } catch (e) { /* ignore */ }
    renderMirror();
    call('onMirror', mirror);
  }, 'ui_move');

  // Course outline preview ---------------------------------------------------
  function drawCourse(cv, t) {
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const w = cv.clientWidth || Number(cv.getAttribute('data-w')) || 96;
    const h = cv.clientHeight || Number(cv.getAttribute('data-h')) || 60;
    const dpr = Math.min(Math.max(window.devicePixelRatio || 1, 1), 3);
    const pw = Math.max(1, Math.round(w * dpr));
    const ph = Math.max(1, Math.round(h * dpr));
    if (cv.width !== pw) cv.width = pw;
    if (cv.height !== ph) cv.height = ph;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, pw, ph);
    const pts = t ? t.points : null;
    if (!pts || pts.length < 2) return;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      if (!p || !isNum(p.x) || !isNum(p.z)) continue;
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.z < minZ) minZ = p.z;
      if (p.z > maxZ) maxZ = p.z;
    }
    if (!isFinite(minX) || !isFinite(minZ)) return;
    const pad = 5;
    const sw = Math.max(maxX - minX, 1e-6);
    const sd = Math.max(maxZ - minZ, 1e-6);
    const k = Math.min((w - pad * 2) / sw, (h - pad * 2) / sd);
    const ox = (w - sw * k) / 2 - minX * k;
    const oz = (h - sd * k) / 2 - minZ * k;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    let first = true;
    let sx = 0, sy = 0;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      if (!p || !isNum(p.x) || !isNum(p.z)) continue;
      const x = p.x * k + ox;
      const y = p.z * k + oz;
      if (first) { ctx.moveTo(x, y); sx = x; sy = y; first = false; } else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.strokeStyle = 'rgba(255,255,255,0.1)';
    ctx.lineWidth = 6;
    ctx.stroke();
    let stroke = '#0a84ff';
    try {
      const g = ctx.createLinearGradient(pad, pad, w - pad, h - pad);
      g.addColorStop(0, t.colA);
      g.addColorStop(1, t.colB);
      stroke = g;
    } catch (e) { /* invalid colour: keep fallback */ }
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2.6;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(sx, sy, 2.6, 0, TAU);
    ctx.fill();
  }

  // =========================================================================
  // Join
  // =========================================================================
  const codeIn = $(scr.join, '.in-code');
  const btnConnect = $(scr.join, '.b-connect');

  function cleanCode() {
    const v = codeIn.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
    if (v !== codeIn.value) codeIn.value = v;
    btnConnect.disabled = v.length !== 4;
    return v;
  }
  function doConnect() {
    const v = cleanCode();
    if (v.length !== 4) return;
    codeIn.blur();
    snd('ui_select');
    call('onJoin', v);
  }
  codeIn.addEventListener('input', cleanCode);
  guardKeys(codeIn, doConnect);
  press(btnConnect, doConnect, null);
  press($(scr.join, '.b-cancel'), function () { show('title'); }, 'ui_back');

  // =========================================================================
  // Lobby
  // =========================================================================
  const lbCard = $(scr.lobby, '.lobby-card');
  const lbCode = $(scr.lobby, '.lb-code');
  const lbSlots = $(scr.lobby, '.lb-slots');
  const lbStatus = $(scr.lobby, '.lb-status');
  const lbCourse = $(scr.lobby, '.lb-course');
  const lbCanvas = $(scr.lobby, '.lb-canvas');
  const lbName = $(scr.lobby, '.lb-cname');
  const lbSub = $(scr.lobby, '.lb-csub');
  const lbLaps = $(scr.lobby, '.lb-laps');
  const lbRules = $(scr.lobby, '.lb-rules');
  press(lbRules, function () { openRules(true); });
  const lbPrev = $(scr.lobby, '.lb-prev');
  const lbNext = $(scr.lobby, '.lb-next');
  const btnStart = $(scr.lobby, '.b-start');
  const btnShare = $(scr.lobby, '.b-share');
  if (typeof navigator.share !== 'function') btnShare.classList.add('hide');

  function lobbyStep(d) {
    const n = tracks.length;
    if (!lobbyIsHost || n < 2) return;
    call('onTrack', wrapIdx(trackIndex + d, n));
  }
  press(lbPrev, function () { lobbyStep(-1); }, 'ui_move');
  press(lbNext, function () { lobbyStep(1); }, 'ui_move');

  function setLobby(data) {
    data = data || {};
    const players = Array.isArray(data.players) ? data.players : [];
    lobbyCode = data.code ? String(data.code).toUpperCase() : '';
    lbCode.textContent = lobbyCode || '····';
    lobbyIsHost = !!data.isHost;
    lbCard.classList.toggle('host', lobbyIsHost);
    const laps = Math.floor(Number(data.laps) || 0);
    lobbyLaps = laps > 0 ? laps : 0;
    lobbyRules = data.rules || null;
    if (isNum(data.trackIndex) && tracks.length) trackIndex = wrapIdx(Math.floor(data.trackIndex), tracks.length);
    renderTrackViews();

    const bySlot = [null, null, null, null];
    const spare = [];
    for (let i = 0; i < players.length; i++) {
      const p = players[i];
      if (!p) continue;
      const s = p.slot;
      if (typeof s === 'number' && s >= 0 && s < 4 && s === Math.floor(s) && !bySlot[s]) bySlot[s] = p;
      else spare.push(p);
    }
    for (let i = 0; i < 4 && spare.length; i++) {
      if (!bySlot[i]) bySlot[i] = spare.shift();
    }

    lbSlots.textContent = '';
    for (let i = 0; i < 4; i++) {
      const p = bySlot[i];
      const row = document.createElement('div');
      row.className = 'cell slot' + (p ? (p.isYou ? ' you' : '') : ' empty');
      const dot = mkSpan('slot-dot', row);
      if (p) dot.style.background = cssColor(p.color, SLOT_COLORS[i]);
      const nm = mkSpan('slot-name', row);
      nm.textContent = p ? String(p.name || 'PILOT') : 'Open · AI';
      const cn = p && p.craft !== null && p.craft !== undefined ? craftName(p.craft) : '';
      if (cn) mkSpan('slot-craft', row).textContent = cn;
      if (p && p.isYou) mkSpan('tag tag-you', row).textContent = 'You';
      if (p && p.isHost) mkSpan('tag', row).textContent = 'Host';
      lbSlots.appendChild(row);
    }

    lbStatus.textContent = data.status ? String(data.status) : '';
    btnStart.disabled = false;
    if (current === 'lobby' && !isTouch && !gOpen) {
      const a = document.activeElement;
      if (!a || a === document.body || !isShown(a)) focusDefault(scr.lobby);
    }
  }

  function legacyCopy(code) {
    try {
      const ta = document.createElement('textarea');
      ta.value = code;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-999px';
      ta.style.top = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      toast(ok ? 'Code copied' : 'Code ' + code, ok ? 'good' : 'info');
    } catch (e) {
      toast('Code ' + code, 'info');
    }
  }
  function copyCode(code) {
    if (!code) return;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(code).then(
          function () { toast('Code copied', 'good'); },
          function () { legacyCopy(code); }
        );
        return;
      }
    } catch (e) { /* fall through */ }
    legacyCopy(code);
  }
  function shareCode() {
    const code = lobbyCode;
    if (!code) return;
    try {
      if (typeof navigator.share === 'function') {
        const p = navigator.share({ title: 'VOLTLINE', text: 'Join my VOLTLINE room: ' + code });
        if (p && typeof p.then === 'function') {
          p.then(function () { /* shared */ }, function (err) {
            if (!err || err.name !== 'AbortError') copyCode(code);
          });
        }
        return;
      }
    } catch (e) { /* fall through */ }
    copyCode(code);
  }
  press($(scr.lobby, '.b-copy'), function () { copyCode(lobbyCode); });
  press(btnShare, shareCode);
  press(btnStart, function () { call('onStart'); });
  press($(scr.lobby, '.b-leave'), function () { call('onLeave'); }, 'ui_back');

  // =========================================================================
  // Tracks (title + lobby)
  // =========================================================================
  function renderTrackViews() {
    const n = tracks.length;
    const t = n ? tracks[trackIndex] : null;
    trkName.textContent = t && t.name ? t.name : '—';
    trkSub.textContent = t ? t.sub : '';
    trkBestL.textContent = mode === 'stunt' ? 'High score' : 'Best';
    trkBest.textContent = !t || mode === 'ko' ? '—' : mode === 'stunt' ? (t.bestScore !== null ? fmtScore(t.bestScore) : '—') : t.bestMs !== null ? fmtTime(t.bestMs) : '—';
    btnPrev.disabled = n < 2;
    btnNext.disabled = n < 2;
    const custom = !!(t && t.custom);
    trkCard.classList.toggle('custom', custom);
    btnEdit.classList.toggle('hide', !custom);

    lbName.textContent = t && t.name ? t.name : '—';
    lbSub.textContent = t ? t.sub : '';
    lbLaps.textContent = (lobbyLaps > 0 ? [lobbyLaps + (lobbyLaps === 1 ? ' Lap' : ' Laps')] : []).concat(rulesText(lobbyRules)).join(' · ');
    lbRules.classList.toggle('hide', !lobbyIsHost);
    lbCourse.classList.toggle('can', lobbyIsHost && n > 1);
    lbPrev.disabled = !lobbyIsHost || n < 2;
    lbNext.disabled = !lobbyIsHost || n < 2;

    drawCourse(trkCanvas, t);
    drawCourse(lbCanvas, t);
  }
  function renderGp() {
    const n = tracks.length || 5;
    gpCount.textContent = n + (n === 1 ? ' course' : ' courses');
    gpDots.textContent = '';
    for (let i = 0; i < tracks.length; i++) {
      const t = tracks[i];
      const s = mkSpan('gp-dot', gpDots);
      s.style.background = 'linear-gradient(135deg, ' + t.colA + ', ' + t.colB + ')';
      s.title = t.name;
    }
  }
  function redrawPreviews() {
    const t = tracks.length ? tracks[trackIndex] : null;
    if (current === 'title') { drawCourse(trkCanvas, t); drawCourse(dlyCanvas, daily); }
    if (current === 'lobby') drawCourse(lbCanvas, t);
  }
  function setTracks(list, index) {
    tracks = Array.isArray(list) ? list.map(normTrack) : [];
    trackIndex = wrapIdx(Math.floor(Number(index) || 0), tracks.length);
    renderTrackViews();
    renderGp();
  }
  function selectTrack(index) {
    trackIndex = wrapIdx(Math.floor(Number(index) || 0), tracks.length);
    renderTrackViews();
  }

  let resizeRaf = 0;
  window.addEventListener('resize', function () {
    if (resizeRaf) return;
    resizeRaf = requestAnimationFrame(function () {
      resizeRaf = 0;
      redrawPreviews();
      if (current === 'studio') studioRender();
    });
  });

  // =========================================================================
  // Results
  // =========================================================================
  const resCard = $(scr.results, '.res-card');
  const resTitle = $(scr.results, '.res-title');
  const resSub = $(scr.results, '.res-sub');
  const resBadge = $(scr.results, '.res-badge');
  const rTable = $(scr.results, '.r-table');
  const rHead = $(scr.results, '.r-head');
  const rBody = $(scr.results, '.r-body');
  const btnPrimary = $(scr.results, '.b-primary');
  const btnSecondary = $(scr.results, '.b-secondary');
  const btnReplay = $(scr.results, '.b-replay');
  let resCols = null;
  let rowEls = [];

  function buildRow(cols) {
    const el = document.createElement('div');
    el.className = 'r-row';
    const pos = mkSpan('r-pos', el);
    const nameCell = mkSpan('r-name', el);
    const dot = mkSpan('r-dot', nameCell);
    const nm = mkSpan('r-nm', nameCell);
    const cells = [];
    for (let c = 0; c < cols.length; c++) cells.push(mkSpan('r-c r-' + cols[c], el));
    el._v = { pos: pos, dot: dot, nm: nm, cells: cells };
    return el;
  }
  function cellText(col, r, waiting) {
    if (col === 'time') return isNum(r.timeMs) ? fmtTime(r.timeMs) : (waiting ? '—' : 'DNF');
    if (col === 'best') return isNum(r.bestLapMs) ? fmtTime(r.bestLapMs) : '—';
    if (col === 'points') return isNum(r.points) ? (r.points > 0 ? '+' + r.points : '' + r.points) : '—';
    if (col === 'total') return isNum(r.total) ? '' + r.total : '—';
    if (col === 'score') return isNum(r.score) ? fmtScore(r.score) : '—';
    if (col === 'combo') return isNum(r.combo) && r.combo > 0 ? '×' + r.combo : '—';
    return '';
  }

  const awEl = $(scr.results, '.aw');
  const awGoals = $(awEl, '.aw-goals');
  const awFill = $(awEl, '.lvl-bar i');
  // XP bar, unlocks and (for missions) the three goals with their stars
  function renderAward(a, fresh) {
    awEl.classList.toggle('hide', !a);
    if (!a || !fresh) return;
    $(awEl, '.aw-lv').textContent = 'Lv ' + a.level;
    $(awEl, '.aw-add').textContent = '+' + a.xp + ' XP';
    awEl.classList.toggle('up', !!a.up);
    awFill.style.transition = 'none';
    awFill.style.transform = 'scaleX(0)';
    void awFill.offsetWidth;
    awFill.style.transition = '';
    awFill.style.transform = 'scaleX(' + Math.max(0, Math.min(1, a.frac)) + ')';
    $(awEl, '.aw-un').textContent = (a.up ? ['Level up'] : []).concat((a.unlock || []).map(function (u) { return 'Unlocked ' + u; })).join(' · ');
    awGoals.textContent = '';
    awGoals.classList.toggle('hide', !a.goals);
    (a.goals || []).forEach(function (g, i) {
      const row = mkSpan('ag' + (g.now ? ' now' : g.had ? ' had' : ''), awGoals);
      row.style.animationDelay = (250 + i * 180) + 'ms';
      mkSpan('ag-s', row).innerHTML = G.star;
      mkSpan('ag-t', row).textContent = g.text[0];
      mkSpan('jp', row).textContent = g.text[1];
    });
  }

  function showResults(data) {
    data = data || {};
    const fresh = current !== 'results';
    let cols = [];
    if (Array.isArray(data.columns)) {
      for (let i = 0; i < RESULT_COLS.length; i++) {
        if (data.columns.indexOf(RESULT_COLS[i]) >= 0) cols.push(RESULT_COLS[i]);
      }
    } else {
      cols = ['time'];
    }
    const colKey = cols.join(',');
    if (fresh || colKey !== resCols) {
      rBody.textContent = '';
      rowEls = [];
      resCols = colKey;
      let tpl = 'var(--cw-pos) minmax(0, 1fr)';
      rHead.textContent = '';
      mkSpan('r-pos', rHead);
      mkSpan('r-name', rHead).textContent = 'Racer';
      for (let c = 0; c < cols.length; c++) {
        tpl += ' ' + COL_W[cols[c]];
        mkSpan('r-c', rHead).textContent = COL_HEAD[cols[c]];
      }
      rTable.style.setProperty('--cols', tpl);
    }

    resTitle.textContent = data.title ? String(data.title) : 'Results';
    resSub.textContent = data.subtitle ? String(data.subtitle) : '';
    resSub.classList.toggle('hide', !data.subtitle);
    if (data.badge) {
      resBadge.textContent = String(data.badge);
      resBadge.classList.remove('hide');
    } else {
      resBadge.textContent = '';
      resBadge.classList.add('hide');
    }

    renderAward(data.award || null, fresh);

    const rows = Array.isArray(data.rows) ? data.rows : [];
    const waiting = !!data.waiting;
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i] || {};
      let el = rowEls[i];
      if (!el) {
        el = buildRow(cols);
        if (fresh) el.style.animationDelay = (i * 45) + 'ms';
        else el.classList.add('still');
        rBody.appendChild(el);
        rowEls.push(el);
      }
      const v = el._v;
      el.classList.toggle('you', !!r.isYou);
      v.pos.textContent = isNum(r.pos) ? '' + r.pos : '' + (i + 1);
      v.dot.style.background = cssColor(r.color, '');
      v.nm.textContent = r.name !== null && r.name !== undefined && r.name !== '' ? String(r.name) : 'PILOT';
      for (let c = 0; c < cols.length; c++) {
        const txt = cellText(cols[c], r, waiting);
        const cell = v.cells[c];
        if (cell.textContent !== txt) cell.textContent = txt;
        cell.classList.toggle('dim', txt === '—' || txt === 'DNF');
      }
    }
    while (rowEls.length > rows.length) {
      const el = rowEls.pop();
      if (el.parentNode) el.parentNode.removeChild(el);
    }

    const pl = data.primaryLabel;
    if (pl === null || pl === undefined || pl === '') {
      btnPrimary.classList.add('hide');
    } else {
      btnPrimary.textContent = String(pl);
      btnPrimary.classList.remove('hide');
    }
    const sl = data.secondaryLabel === undefined ? 'Menu' : data.secondaryLabel;
    if (sl === null || sl === '') {
      btnSecondary.classList.add('hide');
    } else {
      btnSecondary.textContent = String(sl);
      btnSecondary.classList.remove('hide');
    }
    resCard.classList.toggle('waiting', waiting);
    btnReplay.classList.toggle('hide', !data.replay);

    if (fresh) {
      show('results');
    } else if (!isTouch) {
      const a = document.activeElement;
      if (!a || a === document.body || !scr.results.contains(a) || !isShown(a)) focusDefault(scr.results);
    }
  }
  press(btnPrimary, function () { call('onPrimary'); });
  press(btnSecondary, function () { call('onSecondary'); }, 'ui_back');
  press(btnReplay, function () { call('onReplay'); });

  // =========================================================================
  // Settings sheet
  // =========================================================================
  const btnSRecal = $(setEl, '.b-srecal');

  function saveSettings() {
    try { localStorage.setItem(LS_SETTINGS, JSON.stringify(settings)); } catch (e) { /* ignore */ }
  }
  function getSettings() {
    return {
      control: settings.control,
      autoAccel: settings.autoAccel,
      sensitivity: settings.sensitivity,
      laps: settings.laps,
      difficulty: settings.difficulty,
      cls: settings.cls, items: settings.items, grav: settings.grav, flight: settings.flight,
      ghost: settings.ghost,
      haptics: settings.haptics,
      master: settings.master,
      music: settings.music,
      sfx: settings.sfx,
      quality: settings.quality
    };
  }
  function setRangeFill(r) {
    const lo = Number(r.min), hi = Number(r.max);
    const f = hi > lo ? (Number(r.value) - lo) / (hi - lo) : 0;
    r.style.setProperty('--pp', String(Math.max(0, Math.min(1, f))));
  }
  function renderVal(key) {
    const out = setEl.querySelector('.val[data-for="' + key + '"]');
    if (!out) return;
    out.textContent = key === 'sensitivity'
      ? settings.sensitivity.toFixed(2) + '×'
      : Math.round(settings[key] * 100) + '%';
  }
  function renderSwitch(sw) {
    const on = !!settings[sw.getAttribute('data-key')];
    sw.classList.toggle('on', on);
    sw.setAttribute('aria-checked', on ? 'true' : 'false');
  }
  function renderSettings() {
    const segs = [].concat(Array.from(setEl.querySelectorAll('.seg')), Array.from(rulesEl.querySelectorAll('.seg')));
    for (let i = 0; i < segs.length; i++) setSeg(segs[i], settings[segs[i].getAttribute('data-key')]);
    const sws = setEl.querySelectorAll('.switch');
    for (let i = 0; i < sws.length; i++) renderSwitch(sws[i]);
    const rs = setEl.querySelectorAll('input[type="range"]');
    for (let i = 0; i < rs.length; i++) {
      const key = rs[i].getAttribute('data-key');
      rs[i].value = String(settings[key]);
      setRangeFill(rs[i]);
      renderVal(key);
    }
    btnSRecal.disabled = settings.control !== 'tilt';
  }
  function applyQuality() {
    root.classList.toggle('q-low', settings.quality === 'low');
  }
  function commitSettings() {
    saveSettings();
    applyQuality();
    btnSRecal.disabled = settings.control !== 'tilt';
    setControlMode(settings.control, settings.autoAccel);
    renderRules();
    if (paused) setPaused(true, { canRestart: lastOpts.canRestart, tilt: settings.control === 'tilt' });
    call('onSettings', getSettings());
  }

  (function wireSettings() {
    const segs = [].concat(Array.from(setEl.querySelectorAll('.seg')), Array.from(rulesEl.querySelectorAll('.seg')));
    for (let i = 0; i < segs.length; i++) {
      const seg = segs[i];
      const key = seg.getAttribute('data-key');
      wireSeg(seg, function (val) {
        let v = val;
        if (key === 'laps') {
          v = Number(val);
          if ([1, 2, 3, 5].indexOf(v) < 0) return;
        }
        if (settings[key] === v) return;
        settings[key] = v;
        setSeg(seg, v);
        commitSettings();
      });
    }
    const taps = setEl.querySelectorAll('.cell-tap');
    for (let i = 0; i < taps.length; i++) {
      const cell = taps[i];
      const key = cell.getAttribute('data-toggle');
      const sw = $(cell, '.switch');
      cell.addEventListener('click', function () {
        settings[key] = !settings[key];
        renderSwitch(sw);
        snd('ui_move');
        commitSettings();
      });
    }
    const rs = setEl.querySelectorAll('input[type="range"]');
    for (let i = 0; i < rs.length; i++) {
      const r = rs[i];
      const key = r.getAttribute('data-key');
      const lo = Number(r.min);
      const hi = Number(r.max);
      r.addEventListener('input', function () {
        const n = clampNum(r.value, settings[key], lo, hi);
        settings[key] = Math.round(n * 100) / 100;
        setRangeFill(r);
        renderVal(key);
        commitSettings();
      });
      r.addEventListener('change', function () { snd('ui_move'); });
      r.addEventListener('keyup', function (e) { e.stopPropagation(); });
    }
    press(btnSRecal, function () { call('onRecalibrate'); });
    press($(setEl, '.b-done'), function () { openSettings(false); }, 'ui_back');
    setEl.addEventListener('click', function (e) {
      if (e.target === setEl) { snd('ui_back'); openSettings(false); }
    });
  })();

  function openRules(on) {
    on = !!on;
    if (on === rulesOpen) return;
    rulesOpen = on;
    rulesEl.classList.toggle('on', on);
    if (on) {
      renderSettings();
      $(rulesEl, '.sheet-body').scrollTop = 0;
      focusDefault(rulesEl);
    } else {
      blurActive();
      if (current && current !== 'hud') focusDefault(scr[current]);
    }
  }
  press($(rulesEl, '.b-done'), function () { openRules(false); }, 'ui_back');
  press($(rulesEl, '.b-rreset'), function () {
    for (const k in RULE_DEF) settings[k] = RULE_DEF[k];
    settings.laps = 3; settings.difficulty = 'normal';
    renderSettings();
    commitSettings();
  }, 'ui_move');
  rulesEl.addEventListener('click', function (e) {
    if (e.target === rulesEl) { snd('ui_back'); openRules(false); }
  });

  function openSettings(on) {
    on = !!on;
    if (on === setOpen) return;
    setOpen = on;
    setEl.classList.toggle('on', on);
    if (on) {
      renderSettings();
      const body = $(setEl, '.sheet-body');
      if (body) body.scrollTop = 0;
      focusDefault(setEl);
    } else {
      blurActive();
      if (paused) focusDefault(pauseEl);
      else if (current && current !== 'hud') focusDefault(scr[current]);
    }
  }

  // =========================================================================
  // Garage (craft + colour)
  // =========================================================================
  const gCrafts = $(gEl, '.g-crafts');
  const gBody = $(gEl, '.g-body');
  const gHName = $(gEl, '.g-hname');
  const gHSub = $(gEl, '.g-hsub');
  const gBars = gEl.querySelectorAll('.g-bar');
  const gSws = gEl.querySelectorAll('.g-sw');
  const craftBtns = [$(scr.title, '.b-craft'), $(scr.lobby, '.lb-craft')];
  let gOpener = null;
  let gRaf = 0;

  function findCraft(id) {
    for (let i = 0; i < crafts.length; i++) if (crafts[i].id === id) return crafts[i];
    return null;
  }
  function craftName(id) {
    const c = findCraft(String(id));
    return c ? c.name : '';
  }
  function saveGarage() {
    try { localStorage.setItem(LS_GARAGE, JSON.stringify({ craft: garage.craft, color: garage.color })); } catch (e) { /* ignore */ }
  }
  function renderCraftEntry() {
    const nm = craftName(garage.craft) || '—';
    for (let i = 0; i < craftBtns.length; i++) {
      const b = craftBtns[i];
      $(b, '.cb-dot').style.background = garage.color;
      const n = $(b, '.cb-name');
      if (n.textContent !== nm) n.textContent = nm;
    }
  }
  function buildCraftTiles() {
    gCrafts.textContent = '';
    for (let i = 0; i < crafts.length; i++) {
      const c = crafts[i];
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'g-tile';
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', 'false');
      b.setAttribute('data-id', c.id);
      mkSpan('g-tn', b).textContent = c.name;
      mkSpan('g-ts', b).textContent = c.sub;
      gCrafts.appendChild(b);
    }
  }
  function renderStats(c) {
    for (let i = 0; i < gBars.length; i++) {
      const bar = gBars[i];
      const n = c ? (c.stats[bar.getAttribute('data-stat')] || 0) : 0;
      const segs = bar.children;
      for (let j = 0; j < segs.length; j++) segs[j].classList.toggle('on', j < n);
      bar.setAttribute('aria-label', STATS[i][1] + ' ' + n + ' / 5');
    }
  }
  function renderGarage(withStats) {
    const c = findCraft(garage.craft);
    gEl.style.setProperty('--gc', garage.color);
    const ts = gCrafts.children;
    for (let i = 0; i < ts.length; i++) {
      const on = ts[i].getAttribute('data-id') === garage.craft;
      ts[i].classList.toggle('on', on);
      ts[i].setAttribute('aria-checked', on ? 'true' : 'false');
    }
    gHName.textContent = c ? c.name : '—';
    gHSub.textContent = c ? c.sub : '';
    $(gEl, '.g-vt b').textContent = c && c.volt ? c.volt.name : '';
    $(gEl, '.g-vt small').textContent = c && c.volt ? c.volt.jp : '';
    for (let i = 0; i < gSws.length; i++) {
      const on = gSws[i].getAttribute('data-color') === garage.color;
      gSws[i].classList.toggle('on', on);
      gSws[i].setAttribute('aria-checked', on ? 'true' : 'false');
    }
    if (withStats !== false) renderStats(c);
  }
  function emitCraft() { call('onCraft', garage.craft, garage.color); }

  function setCrafts(list) {
    crafts = [];
    if (Array.isArray(list)) {
      for (let i = 0; i < list.length; i++) {
        const c = list[i];
        if (c && c.id !== null && c.id !== undefined && c.id !== '' && !findCraft(String(c.id))) crafts.push(normCraft(c));
      }
    }
    let fixed = false;
    if (crafts.length && !findCraft(garage.craft)) {
      garage.craft = findCraft(GARAGE_DEF.craft) ? GARAGE_DEF.craft : crafts[0].id;
      saveGarage();
      fixed = true;
    }
    buildCraftTiles();
    renderGarage();
    renderCraftEntry();
    if (fixed && gOpen) emitCraft();
  }

  // Pilot level + boost trails ---------------------------------------------------
  const gTrails = $(gEl, '.g-trails');
  function setProgress(p) {
    const f = 'scaleX(' + Math.max(0, Math.min(1, p.into / p.need)) + ')';
    $(scr.title, '.lvl-n').textContent = 'Lv ' + p.level;
    $(scr.title, '.lvl-bar i').style.transform = f;
    $(scr.title, '.lvl-s b').textContent = p.stars + ' / ' + p.maxStars;
    gTrails.textContent = '';
    p.trails.forEach(function (t) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'g-trail' + (t.id === p.trail ? ' on' : '') + (t.open ? '' : ' locked');
      b.disabled = !t.open;
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', t.id === p.trail ? 'true' : 'false');
      b.setAttribute('aria-label', t.name + (t.open ? '' : ', unlocks at level ' + t.level));
      const sw = mkSpan('gt-c', b);
      if (t.cols) sw.style.background = 'linear-gradient(90deg, ' + t.cols.join(', ') + ')';
      if (!t.open) sw.innerHTML = G.lock;
      mkSpan('gt-n', b).textContent = t.open ? t.name : 'Lv ' + t.level;
      press(b, function () { call('onTrail', t.id); }, 'ui_move');
      gTrails.appendChild(b);
    });
  }

  function pickCraft(id) {
    if (!id || id === garage.craft || !findCraft(id)) return;
    garage.craft = id;
    saveGarage();
    renderGarage();
    renderCraftEntry();
    emitCraft();
  }
  function pickColor(c) {
    if (GARAGE_COLORS.indexOf(c) < 0 || c === garage.color) return;
    garage.color = c;
    saveGarage();
    renderGarage(false);
    renderCraftEntry();
    emitCraft();
  }
  function stepCraft(d, refocus) {
    const n = crafts.length;
    if (n < 2) return;
    let idx = -1;
    for (let i = 0; i < n; i++) if (crafts[i].id === garage.craft) idx = i;
    snd('ui_move');
    pickCraft(crafts[wrapIdx(idx + d, n)].id);
    if (refocus) {
      const t = $(gCrafts, '.g-tile.on');
      if (t) focusEl(t);
    }
  }
  function stepColor(d) {
    const i = GARAGE_COLORS.indexOf(garage.color);
    snd('ui_move');
    pickColor(GARAGE_COLORS[wrapIdx(i + d, GARAGE_COLORS.length)]);
    const s = $(gEl, '.g-sw.on');
    if (s) focusEl(s);
  }

  function openGarage(on, quiet) {
    on = !!on;
    if (on === gOpen) return;
    gOpen = on;
    if (gRaf) { cancelAnimationFrame(gRaf); gRaf = 0; }
    gEl.classList.toggle('on', on);
    gEl.setAttribute('aria-hidden', on ? 'false' : 'true');
    root.classList.toggle('g-open', on);
    if (on) {
      if (setOpen) openSettings(false);
      const a = document.activeElement;
      gOpener = a && a !== document.body && root.contains(a) ? a : null;
      blurActive();
      // stat bars fill from empty once the panel is on its way in
      gEl.classList.add('g-reset');
      renderGarage(false);
      renderStats(null);
      gRaf = requestAnimationFrame(function () {
        gRaf = requestAnimationFrame(function () {
          gRaf = 0;
          gEl.classList.remove('g-reset');
          renderStats(findCraft(garage.craft));
        });
      });
      gBody.scrollTop = 0;
      call('onGarage', true);
      emitCraft();
      focusDefault(gEl);
    } else {
      gEl.classList.remove('g-reset');
      renderStats(findCraft(garage.craft));
      blurActive();
      call('onGarage', false);
      if (!quiet && !isTouch) {
        if (gOpener && isShown(gOpener)) focusEl(gOpener);
        else if (current && current !== 'hud') focusDefault(scr[current]);
      }
      gOpener = null;
    }
  }

  gCrafts.addEventListener('click', function (e) {
    const t = e.target;
    const b = t && t.closest ? t.closest('.g-tile') : null;
    if (!b || !gCrafts.contains(b)) return;
    snd('ui_move');
    pickCraft(b.getAttribute('data-id'));
  });
  for (let i = 0; i < gSws.length; i++) {
    const sw = gSws[i];
    press(sw, function () { pickColor(sw.getAttribute('data-color')); }, 'ui_move');
  }
  const gDones = gEl.querySelectorAll('.g-done');
  for (let i = 0; i < gDones.length; i++) press(gDones[i], function () { openGarage(false); }, 'ui_back');
  for (let i = 0; i < craftBtns.length; i++) press(craftBtns[i], function () { openGarage(true); });

  // swipe across the showcase (the open area left of the panel) to change craft
  let gSwipe = null;
  gEl.addEventListener('pointerdown', function (e) {
    if (e.target !== gEl || !gOpen) return;
    e.preventDefault();
    gSwipe = { id: e.pointerId, x: e.clientX, y: e.clientY };
    try { gEl.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  });
  function gSwipeEnd(e) {
    if (!gSwipe || gSwipe.id !== e.pointerId) return;
    const dx = e.clientX - gSwipe.x;
    const dy = e.clientY - gSwipe.y;
    gSwipe = null;
    try { if (gEl.hasPointerCapture(e.pointerId)) gEl.releasePointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    if (e.type === 'pointerup' && gOpen && Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.2) stepCraft(dx < 0 ? 1 : -1, false);
  }
  gEl.addEventListener('pointerup', gSwipeEnd);
  gEl.addEventListener('pointercancel', gSwipeEnd);

  // =========================================================================
  // Pause
  // =========================================================================
  const pauseGrid = $(pauseEl, '.pause-grid');
  const btnRestart = $(pauseEl, '.b-restart');
  const btnRecal = $(pauseEl, '.b-recal');

  function applyPauseOpts() {
    const key = (lastOpts.canRestart ? 'r' : '') + (lastOpts.tilt ? 't' : '');
    if (key === pauseOptKey) return;
    pauseOptKey = key;
    btnRestart.classList.toggle('hide', !lastOpts.canRestart);
    btnRecal.classList.toggle('hide', !lastOpts.tilt);
    const count = 2 + (lastOpts.canRestart ? 1 : 0) + (lastOpts.tilt ? 1 : 0);
    pauseGrid.classList.toggle('odd', count % 2 === 1);
  }

  function setPaused(on, opts) {
    on = !!on;
    if (opts && typeof opts === 'object') {
      lastOpts = { canRestart: !!opts.canRestart, tilt: !!opts.tilt };
      applyPauseOpts();
    }
    if (on === paused) return;
    paused = on;
    pauseEl.classList.toggle('on', on);
    root.classList.toggle('is-paused', on);
    resetTouch();
    if (on) {
      focusDefault(pauseEl);
    } else {
      if (setOpen) openSettings(false);
      blurActive();
    }
  }
  press($(pauseEl, '.b-resume'), function () { setPaused(false); call('onResume'); });
  press(btnRestart, function () { setPaused(false); call('onRestart'); });
  press(btnRecal, function () { call('onRecalibrate'); });
  press($(pauseEl, '.b-psettings'), function () { openSettings(true); });
  press($(pauseEl, '.b-quit'), function () { setPaused(false); call('onQuit'); }, 'ui_back');

  // =========================================================================
  // HUD
  // =========================================================================
  const hudEl = scr.hud;
  const voltEl = $(hudEl, '.volt');
  const voltDisc = $(hudEl, '.volt-disc');
  const tVolt = textNode($(hudEl, '.volt-cap'), 'Volt');
  const ringEl = $(hudEl, '.pill-ring');
  const tRing = textNode($(hudEl, '.pr-t'), 'Flying');
  const tDriftB = textNode($(hudEl, '.bd-t'), 'Drift');
  const tBrakeB = textNode($(hudEl, '.bb-t'), 'Brake');
  const scoreEl = $(hudEl, '.hud-score');
  const tScore = textNode($(hudEl, '.sc-v'), '0');
  const tMult = textNode($(hudEl, '.sc-m b'), '×1');
  const comboFill = $(hudEl, '.sc-bar u');
  const goalsEl = $(hudEl, '.hud-goals');
  let goalRows = [];
  function setGoals(list) {
    goalsEl.textContent = '';
    goalRows = [];
    goalsEl.classList.toggle('hide', !list || !list.length);
    (list || []).forEach(function (t) {
      const row = mkSpan('hg', goalsEl);
      mkSpan('hg-s', row).innerHTML = G.star;
      mkSpan('hg-t', row).textContent = t[0];
      goalRows.push({ el: row, n: textNode(mkSpan('hg-n', row), ''), met: false, txt: '' });
    });
  }
  function updateGoal(i, met, n, of) {
    const g = goalRows[i];
    if (!g) return;
    const txt = met || n === null ? '' : fmtScore(n) + '/' + fmtScore(of);
    if (txt !== g.txt) { g.txt = txt; g.n.nodeValue = txt; }
    if (met !== g.met) { g.met = met; g.el.classList.toggle('met', met); }
  }
  const deltaEl = $(hudEl, '.hud-delta');
  const chgFill = $(hudEl, '.chg-fill');
  const steerDot = $(hudEl, '.steer-dot');
  const itemEl = $(hudEl, '.item');
  const badgeEl = $(hudEl, '.item-badge');
  const wrongEl = $(hudEl, '.pill-wrong');
  const slipEl = $(hudEl, '.pill-slip');
  const shieldEl = $(hudEl, '.pill-shield');
  const keyhintEl = $(hudEl, '.keyhint');
  const tPos = textNode($(hudEl, '.p-num'), '1');
  const tOrd = textNode($(hudEl, '.p-ord'), 'st');
  const tTot = textNode($(hudEl, '.p-tot'), '/6');
  const tDelta = textNode($(hudEl, '.d-val'), '+0.00');
  const tSpeed = textNode($(hudEl, '.spd-v'), '0');
  const tCap = textNode($(hudEl, '.item-cap'), '');
  const tBadge = textNode(badgeEl, '×2');
  const tLap = textNode($(island, '.isl-lapv'), '1/3');
  const tTime = textNode($(island, '.isl-time'), '0:00.000');
  const koEl = $(hudEl, '.hud-ko');
  const tAlive = textNode($(hudEl, '.ko-v'), '0');

  let hintAcc = 0;
  let hintLast = 0;
  let hintDone = false;

  // last written values
  const hc = {
    mode: '', speed: -1, lap: -1, laps: -1, pos: -1, total: -1, time: -1,
    fin: false, frozen: 0, delta: undefined,
    item: '', rolling: false, ready: false, cap: '', cnt: -1,
    charge: -1, tier: -1, boosting: false, wrongWay: false, slip: false, shield: false, mirror: false,
    steer: undefined, alive: -1, danger: false,
    volt: -1, voltOn: false, voltReady: false, voltName: '', fly: false, rings: -1, score: -1, combo: -1, comboT: -1
  };

  function setHud(h) {
    if (!h) return;
    let v;

    // 'daily' with no rivals (total <= 1) reads like a time trial
    const m = h.mode === 'trial' || (h.mode === 'daily' && (h.total | 0) <= 1) ? 'trial'
      : (h.mode === 'gp' || h.mode === 'ko' || h.mode === 'daily' || h.mode === 'stunt' ? h.mode : 'race');
    if (m !== hc.mode) {
      hc.mode = m;
      hudEl.classList.toggle('m-trial', m === 'trial');
      hudEl.classList.toggle('m-ko', m === 'ko');
      hudEl.classList.toggle('m-stunt', m === 'stunt');
    }
    if (m === 'stunt') {
      v = h.score | 0;
      if (v !== hc.score) { hc.score = v; tScore.nodeValue = fmtScore(v); }
      v = h.combo | 0;
      if (v !== hc.combo) {
        hc.combo = v;
        tMult.nodeValue = '×' + Math.max(1, v);
        scoreEl.classList.toggle('hot', v > 1);
        if (v > 1) restartAnim(scoreEl, 'bump');
      }
      v = Math.round((h.comboT || 0) * 50);
      if (v !== hc.comboT) { hc.comboT = v; comboFill.style.transform = 'scaleX(' + (v / 50) + ')'; }
      v = h.timeMs < 10000 && !h.finished;
      if (v !== hc.low) { hc.low = v; island.classList.toggle('low', v); }
    } else if (hc.low) { hc.low = false; island.classList.remove('low'); }

    // Volt gauge: ring fills to full, then drains while the ability runs
    v = Math.round(Math.max(0, Math.min(1, h.volt || 0)) * 100);
    if (v !== hc.volt) { hc.volt = v; voltDisc.style.setProperty('--v', (v / 100) + 'turn'); }
    v = !!h.voltOn;
    if (v !== hc.voltOn) { hc.voltOn = v; voltEl.classList.toggle('active', v); }
    v = !h.voltOn && h.volt >= 1;
    if (v !== hc.voltReady) { hc.voltReady = v; voltEl.classList.toggle('ready', v); if (v) restartAnim(voltEl, 'got'); else voltEl.classList.remove('got'); }
    v = hc.voltReady || h.voltOn ? str(h.voltName) : 'Volt';
    if (v !== hc.voltName) { hc.voltName = v; tVolt.nodeValue = v; }

    // flight: ring streak pill, and the two touch buttons say what they do in the air
    v = !!h.fly;
    if (v !== hc.fly) {
      hc.fly = v;
      hudEl.classList.toggle('fly', v);
      tDriftB.nodeValue = v ? 'Climb' : 'Drift';
      tBrakeB.nodeValue = v ? 'Dive' : 'Brake';
    }
    v = v ? h.rings | 0 : 0;
    if (v !== hc.rings) { hc.rings = v; tRing.nodeValue = v > 0 ? 'Rings ×' + v : 'Flying'; if (v > 0) restartAnim(ringEl, 'bump'); }
    if (m === 'ko') {
      v = Math.max(0, h.alive | 0);
      if (v !== hc.alive) { hc.alive = v; tAlive.nodeValue = '' + v; }
      v = !!h.danger;
      if (v !== hc.danger) { hc.danger = v; koEl.classList.toggle('danger', v); }
    }

    v = Math.abs(h.speed | 0);
    if (v !== hc.speed) { hc.speed = v; tSpeed.nodeValue = '' + v; }

    const fin = !!h.finished;
    if (fin !== hc.fin) {
      hc.fin = fin;
      if (fin) hc.frozen = h.timeMs > 0 ? Math.floor(h.timeMs) : 0;
      island.classList.toggle('fin', fin);
    }
    v = fin ? hc.frozen : (h.timeMs > 0 ? Math.floor(h.timeMs) : 0);
    if (v !== hc.time) { hc.time = v; tTime.nodeValue = fmtTime(v); }

    const laps = Math.max(0, h.laps | 0);
    let lap = h.lap | 0;
    if (lap < 1) lap = 1;
    if (laps > 0 && lap > laps) lap = laps;
    if (lap !== hc.lap || laps !== hc.laps) {
      hc.lap = lap;
      hc.laps = laps;
      tLap.nodeValue = laps > 0 ? lap + '/' + laps : '' + lap;
    }

    if (m !== 'trial') {
      v = h.pos | 0;
      if (v !== hc.pos) { hc.pos = v; tPos.nodeValue = '' + v; tOrd.nodeValue = ordinal(v); }
      v = h.total | 0;
      if (v !== hc.total) { hc.total = v; tTot.nodeValue = '/' + v; }
    } else {
      const d = h.deltaMs;
      const key = isNum(d) ? Math.round(d / 10) : null;
      if (key !== hc.delta) {
        hc.delta = key;
        if (key === null) {
          deltaEl.classList.remove('on');
        } else {
          const ahead = key < 0;
          deltaEl.classList.add('on');
          deltaEl.classList.toggle('ahead', ahead);
          deltaEl.classList.toggle('behind', !ahead);
          tDelta.nodeValue = fmtDelta(key * 10);
        }
      }
    }

    // item
    const rolling = !!h.rolling;
    let item = '';
    if (rolling) item = ITEMS[Math.floor(performance.now() / 90) % ITEMS.length];
    else if (h.item && ITEMS.indexOf(h.item) >= 0) item = h.item;
    if (item !== hc.item) { hc.item = item; itemEl.setAttribute('data-item', item); }
    if (rolling !== hc.rolling) { hc.rolling = rolling; itemEl.classList.toggle('rolling', rolling); }
    const ready = !rolling && item !== '';
    if (ready !== hc.ready) {
      hc.ready = ready;
      itemEl.classList.toggle('ready', ready);
      if (ready) restartAnim(itemEl, 'got'); else itemEl.classList.remove('got');
    }
    const cap = rolling ? '…' : (item ? ITEM_NAMES[item] : '');
    if (cap !== hc.cap) { hc.cap = cap; tCap.nodeValue = cap; }
    const cnt = ready ? (h.itemCount | 0) : 0;
    if (cnt !== hc.cnt) {
      hc.cnt = cnt;
      if (cnt > 1) tBadge.nodeValue = '×' + cnt;
      badgeEl.classList.toggle('on', cnt > 1);
    }

    // drift charge
    let ch = h.charge > 0 ? (h.charge < 1 ? h.charge : 1) : 0;
    ch = Math.round(ch * 100);
    if (ch !== hc.charge) { hc.charge = ch; chgFill.style.transform = 'scaleX(' + (ch / 100) + ')'; }
    v = h.tier | 0;
    if (v < 0) v = 0; else if (v > 3) v = 3;
    if (v !== hc.tier) { hc.tier = v; hudEl.setAttribute('data-tier', '' + v); }

    // steering input indicator (tilt mode): dot slides across a thin track, -1..1
    v = isNum(h.steer) ? Math.round(Math.max(-1, Math.min(1, h.steer)) * 50) : 0;
    if (v !== hc.steer) {
      hc.steer = v;
      steerDot.style.transform = 'translateX(' + v + '%)';
      steerDot.classList.toggle('full', v <= -48 || v >= 48);
    }

    v = !!h.boosting;
    if (v !== hc.boosting) { hc.boosting = v; hudEl.classList.toggle('boost', v); }
    v = !!h.wrongWay;
    if (v !== hc.wrongWay) { hc.wrongWay = v; wrongEl.classList.toggle('on', v); }
    v = !!h.slip;
    if (v !== hc.slip) { hc.slip = v; slipEl.classList.toggle('on', v); }
    v = !!h.shield;
    if (v !== hc.shield) { hc.shield = v; shieldEl.classList.toggle('on', v); }
    v = !!h.mirror;
    if (v !== hc.mirror) { hc.mirror = v; hudEl.classList.toggle('mirror', v); }

    // desktop key hint: fades after ~6 s of (unpaused) racing
    if (!isTouch && !hintDone) {
      const now = performance.now();
      if (hintLast && !paused) hintAcc += Math.min(100, now - hintLast);
      hintLast = now;
      if (hintAcc > 6000) { hintDone = true; keyhintEl.classList.add('fade'); }
    }
  }

  // ---------------------------------------------------------------------------
  // Minimap
  // ---------------------------------------------------------------------------
  const mmCanvas = $(hudEl, '.mm');
  const mmCtx = mmCanvas.getContext('2d');
  const MM_SIZE = 128;
  let mm = null;

  function setMinimap(points) {
    const dpr = Math.min(Math.max(window.devicePixelRatio || 1, 1), 2.5);
    const px = Math.round(MM_SIZE * dpr);
    mmCanvas.width = px;
    mmCanvas.height = px;
    mm = null;
    if (!mmCtx) return;
    mmCtx.setTransform(1, 0, 0, 1, 0, 0);
    mmCtx.clearRect(0, 0, px, px);
    if (!Array.isArray(points) || points.length < 2) return;

    const pts = [];
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      if (p && isNum(p.x) && isNum(p.z)) pts.push(p);
    }
    if (pts.length < 2) return;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.z < minZ) minZ = p.z;
      if (p.z > maxZ) maxZ = p.z;
    }
    const w = Math.max(maxX - minX, 1e-6);
    const d = Math.max(maxZ - minZ, 1e-6);
    const padPx = 12;
    const k = (MM_SIZE - padPx * 2) / Math.max(w, d);
    const ox = (MM_SIZE - w * k) / 2 - minX * k;
    const oz = (MM_SIZE - d * k) / 2 - minZ * k;

    const off = document.createElement('canvas');
    off.width = px;
    off.height = px;
    const g = off.getContext('2d');
    if (!g) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.lineJoin = 'round';
    g.lineCap = 'round';
    g.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const x = pts[i].x * k + ox;
      const y = pts[i].z * k + oz;
      if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.closePath();
    g.strokeStyle = 'rgba(0, 0, 0, 0.35)';
    g.lineWidth = 8;
    g.stroke();
    g.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    g.lineWidth = 6;
    g.stroke();
    g.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    g.lineWidth = 2;
    g.stroke();
    // start / finish line, perpendicular to the first segment
    const x0 = pts[0].x * k + ox, y0 = pts[0].z * k + oz;
    const x1 = pts[1].x * k + ox, y1 = pts[1].z * k + oz;
    let dx = x1 - x0, dy = y1 - y0;
    const len = Math.sqrt(dx * dx + dy * dy) || 1;
    dx /= len; dy /= len;
    g.strokeStyle = '#ffd60a';
    g.lineWidth = 2.4;
    g.beginPath();
    g.moveTo(x0 - dy * 4.5, y0 + dx * 4.5);
    g.lineTo(x0 + dy * 4.5, y0 - dx * 4.5);
    g.stroke();

    mm = { off: off, k: k, ox: ox, oz: oz, dpr: dpr, px: px };
    mmCtx.drawImage(off, 0, 0);
  }

  function updateMinimap(dots) {
    if (!mm || !mmCtx) return;
    const g = mmCtx;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, mm.px, mm.px);
    g.drawImage(mm.off, 0, 0);
    if (!dots || !dots.length) return;
    g.setTransform(mm.dpr, 0, 0, mm.dpr, 0, 0);
    let you = null;
    for (let i = 0; i < dots.length; i++) {
      const d = dots[i];
      if (!d) continue;
      if (d.you) { you = d; continue; }
      const x = d.x * mm.k + mm.ox;
      const y = d.z * mm.k + mm.oz;
      g.beginPath();
      g.arc(x, y, d.ghost ? 3.4 : 3.3, 0, TAU);
      if (d.ghost) {
        g.strokeStyle = 'rgba(255, 255, 255, 0.5)';
        g.lineWidth = 1.5;
        g.stroke();
      } else {
        g.fillStyle = cssColor(d.color, '#ffffff');
        g.fill();
        g.strokeStyle = 'rgba(0, 0, 0, 0.5)';
        g.lineWidth = 1;
        g.stroke();
      }
    }
    if (you) {
      const x = you.x * mm.k + mm.ox;
      const y = you.z * mm.k + mm.oz;
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.arc(x, y, 5.6, 0, TAU);
      g.fill();
      g.fillStyle = cssColor(you.color, '#0a84ff');
      g.beginPath();
      g.arc(x, y, 3.8, 0, TAU);
      g.fill();
    }
  }

  // ---------------------------------------------------------------------------
  // Touch controls (pointer capture, multi-touch)
  // ---------------------------------------------------------------------------
  const resetters = [];

  function bindHold(el, flag, onDown) {
    const ids = new Set();
    function sync() {
      const on = ids.size > 0;
      if (flag) touch[flag] = on;
      el.classList.toggle('held', on);
    }
    el.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      ids.add(e.pointerId);
      try { el.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      sync();
      if (onDown) onDown(e);
    });
    function up(e) {
      if (!ids.has(e.pointerId)) return;
      ids.delete(e.pointerId);
      try { if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      sync();
    }
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('lostpointercapture', up);
    resetters.push(function () { ids.clear(); sync(); });
  }

  bindHold($(hudEl, '.b-drift'), 'drift');
  bindHold($(hudEl, '.b-brake'), 'brake');
  bindHold($(hudEl, '.b-accel'), 'accel');
  bindHold(itemEl, '', function () { if (!paused) call('onItem'); });
  bindHold(voltEl, '', function () { if (!paused) call('onVolt'); });

  // steer zone: one element, side decided by pointer position so a thumb can slide across
  const steerEl = $(hudEl, '.tc.steer');
  const padL = $(hudEl, '.pad-l');
  const padR = $(hudEl, '.pad-r');
  const steerPts = new Map();
  let steerMid = 0;

  function steerSync() {
    let l = false, r = false;
    steerPts.forEach(function (side) {
      if (side < 0) l = true; else r = true;
    });
    if (l !== touch.left) { touch.left = l; padL.classList.toggle('held', l); }
    if (r !== touch.right) { touch.right = r; padR.classList.toggle('held', r); }
  }
  steerEl.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    const rc = steerEl.getBoundingClientRect();
    steerMid = rc.left + rc.width / 2;
    try { steerEl.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    steerPts.set(e.pointerId, e.clientX < steerMid ? -1 : 1);
    steerSync();
  });
  steerEl.addEventListener('pointermove', function (e) {
    if (!steerPts.has(e.pointerId)) return;
    const side = e.clientX < steerMid ? -1 : 1;
    if (steerPts.get(e.pointerId) !== side) {
      steerPts.set(e.pointerId, side);
      steerSync();
    }
  });
  function steerUp(e) {
    if (!steerPts.has(e.pointerId)) return;
    steerPts.delete(e.pointerId);
    try { if (steerEl.hasPointerCapture(e.pointerId)) steerEl.releasePointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    steerSync();
  }
  steerEl.addEventListener('pointerup', steerUp);
  steerEl.addEventListener('pointercancel', steerUp);
  steerEl.addEventListener('lostpointercapture', steerUp);
  resetters.push(function () { steerPts.clear(); steerSync(); });

  function resetTouch() {
    for (let i = 0; i < resetters.length; i++) resetters[i]();
    touch.left = false;
    touch.right = false;
    touch.accel = false;
    touch.brake = false;
    touch.drift = false;
    padL.classList.remove('held');
    padR.classList.remove('held');
  }

  const pauseBtn = $(hudEl, '.pause-btn');
  pauseBtn.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    if (paused) return;
    snd('ui_select');
    setPaused(true, lastOpts);
    call('onPause');
  });

  function setControlMode(m, autoAccel) {
    m = m === 'tilt' ? 'tilt' : 'touch';
    autoAccel = autoAccel === undefined ? settings.autoAccel : !!autoAccel;
    if (m === controlMode && autoAccel === controlAuto) return;
    controlMode = m;
    controlAuto = autoAccel;
    hudEl.classList.toggle('ctl-tilt', m === 'tilt');
    hudEl.classList.toggle('ctl-touch', m === 'touch');
    hudEl.classList.toggle('no-auto', !autoAccel);
    resetTouch();
  }

  // swallow browser gestures over the HUD (scroll, zoom, long-press, double-tap)
  function stop(e) { if (e.cancelable) e.preventDefault(); }
  const np = { passive: false };
  hudEl.addEventListener('touchstart', stop, np);
  hudEl.addEventListener('touchmove', stop, np);
  hudEl.addEventListener('touchend', stop, np);
  hudEl.addEventListener('dblclick', stop);
  root.addEventListener('contextmenu', function (e) {
    const t = e.target;
    if (t && t.tagName === 'INPUT' && t.type === 'text') return;
    stop(e);
  });
  document.addEventListener('gesturestart', stop, np);
  document.addEventListener('gesturechange', stop, np);
  window.addEventListener('blur', resetTouch);
  document.addEventListener('visibilitychange', function () { if (document.hidden) resetTouch(); });

  // =========================================================================
  // Island capsule: toasts / lap splits / banners
  // =========================================================================
  const islMsg = $(island, '.isl-msg');
  let islCur = null;
  let islPending = null;
  let islTimer = 0;

  function islandShow(msg) {
    if (islCur && islCur.pri > msg.pri && performance.now() < islCur.until) {
      islPending = msg; // newest lower-priority message waits for the current big moment
      return;
    }
    islandApply(msg);
  }
  function islandApply(msg) {
    clearTimeout(islTimer);
    islCur = msg;
    msg.until = performance.now() + msg.dur;
    islMsg.className = 'isl-msg k-' + msg.kind;
    msg.build(islMsg);
    island.classList.toggle('ex-l', msg.size === 'l');
    island.classList.toggle('ex-s', msg.size !== 'l');
    island.classList.add('ex');
    restartAnim(islMsg, 'pop');
    const w = islMsg.offsetWidth;
    const big = msg.size === 'l';
    const maxW = Math.max(ISLAND_W, (window.innerWidth || 800) * 0.9);
    const minW = big ? ISLAND_W + 100 : ISLAND_W;
    island.style.width = Math.round(Math.min(maxW, Math.max(minW, w + (big ? 80 : 44)))) + 'px';
    islTimer = setTimeout(islandEnd, msg.dur);
  }
  function islandEnd() {
    islCur = null;
    if (islPending) {
      const p = islPending;
      islPending = null;
      islandApply(p);
      return;
    }
    island.classList.remove('ex', 'ex-s', 'ex-l');
    islMsg.classList.remove('pop');
    island.style.width = '';
  }

  function toast(text, kind) {
    const k = kind === 'good' ? 'good' : (kind === 'bad' ? 'bad' : 'info');
    const s = text === null || text === undefined ? '' : String(text);
    islandShow({
      pri: 1, dur: 1600, size: 's', kind: k,
      build: function (el) {
        el.textContent = '';
        mkSpan('isl-dot', el);
        mkSpan('isl-txt', el).textContent = s;
      }
    });
  }
  function banner(text) {
    const s = text === null || text === undefined ? '' : String(text);
    islandShow({
      pri: 3, dur: 2000, size: 'l', kind: 'banner',
      build: function (el) {
        el.textContent = '';
        mkSpan('isl-txt', el).textContent = s;
      }
    });
  }
  function lapSplit(lapNumber, lapMs, isBest) {
    const n = Math.max(0, Math.floor(Number(lapNumber) || 0));
    const t = fmtTime(Number(lapMs));
    const best = !!isBest;
    islandShow({
      pri: 2, dur: 2200, size: 's', kind: best ? 'best' : 'split',
      build: function (el) {
        el.textContent = '';
        mkSpan('isl-lab', el).textContent = 'Lap ' + n;
        mkSpan('isl-val', el).textContent = t;
        if (best) mkSpan('isl-tag', el).textContent = 'Best';
      }
    });
  }

  // =========================================================================
  // FX: countdown / flash
  // =========================================================================
  const countEl = $(fx, '.count');
  const flashEl = $(fx, '.flash');
  let countVal = null;
  let flashTimer = 0;

  function countdown(v) {
    if (v === undefined) v = null;
    if (v === countVal) return;
    countVal = v;
    if (v === null) {
      countEl.classList.remove('show', 'go');
      countEl.textContent = '';
      return;
    }
    const s = String(v);
    const go = s.toUpperCase() === 'GO';
    countEl.textContent = go ? 'Go' : s;
    countEl.classList.toggle('go', go);
    restartAnim(countEl, 'show');
  }

  function flash(color) {
    clearTimeout(flashTimer);
    flashEl.style.background = typeof color === 'string' && color ? color : '#ffffff';
    restartAnim(flashEl, 'show');
    flashTimer = setTimeout(function () { flashEl.classList.remove('show'); }, 450);
  }

  // air-trick / knockout pop text
  const trickEl = $(fx, '.trick');
  let trickTimer = 0;
  function trick(label, kind) {
    const s = str(label);
    clearTimeout(trickTimer);
    if (!s) { trickEl.classList.remove('show'); return; }
    if (trickEl.textContent !== s) trickEl.textContent = s;
    trickEl.classList.toggle('bad', kind === 'bad');
    trickEl.classList.toggle('volt-t', kind === 'volt');
    restartAnim(trickEl, 'show');
    trickTimer = setTimeout(function () { trickEl.classList.remove('show'); }, 950);
  }

  // stunt score pops: label + points, stacked just under the score; null = combo lost
  const popEl = $(fx, '.pops');
  function scorePop(d) {
    if (!d) {
      const l = popEl.lastChild;
      if (l) l.classList.add('gone');
      return;
    }
    while (popEl.children.length > 2) popEl.removeChild(popEl.firstChild);
    const e = mkSpan('pop-i', popEl);
    mkSpan('pop-l', e).textContent = d.label;
    mkSpan('pop-p', e).textContent = '+' + fmtScore(d.pts);
    if (d.mult > 1) mkSpan('pop-m', e).textContent = '×' + d.mult;
    if (d.sec >= 0.95) mkSpan('pop-s', e).textContent = '+' + d.sec.toFixed(d.sec < 9.5 ? 1 : 0) + 's';
    setTimeout(function () { if (e.parentNode) e.parentNode.removeChild(e); }, 1300);
  }

  // =========================================================================
  // Volt Tour
  // =========================================================================
  const tourChaps = $(scr.tour, '.tour-chaps');
  const tourList = $(scr.tour, '.tour-list');
  const MODE_SHORT = { race: 'Race', sky: 'Sky race', stunt: 'Stunt', ko: 'Knockout', trial: 'Trial' };
  const MODE_ICON = { race: G.mRace, sky: G.mSky, stunt: G.mStunt, ko: G.mKo, trial: G.mTrial };
  let tour = null;
  let tourCi = 0;
  function starRow(bits, parent) {
    const s = mkSpan('stars', parent);
    for (let i = 0; i < 3; i++) mkSpan('st' + (bits & 1 << i ? ' on' : ''), s).innerHTML = G.star;
    s.setAttribute('aria-label', [0, 1, 2].filter(function (i) { return bits & 1 << i; }).length + ' of 3 stars');
    return s;
  }
  function setTour(t) {
    const first = !tour;
    tour = t;
    if (first && t.next) tourCi = t.next.ci;
    $(scr.title, '.tc-stars').textContent = t.stars;
    $(scr.title, '.tc-max').textContent = '/ ' + t.max;
    $(scr.title, '.tc-n').textContent = t.next ? t.next.name : 'Tour complete';
    $(scr.title, '.tc-s').textContent = t.next ? t.next.jp + ' · ' + t.next.track : '全ミッション制覇';
    $(scr.tour, '.tour-stars b').textContent = t.stars;
    $(scr.tour, '.tour-stars small').textContent = '/ ' + t.max;
    renderTour();
  }
  function renderTour() {
    if (!tour) return;
    tourChaps.textContent = '';
    tour.chapters.forEach(function (c, i) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chap' + (i === tourCi ? ' on' : '') + (c.open ? '' : ' locked');
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', i === tourCi ? 'true' : 'false');
      const n = mkSpan('chap-n', b);
      if (!c.open) n.innerHTML = G.lock; else n.textContent = '' + (i + 1);
      const t = mkSpan('chap-t', b);
      mkSpan('chap-a', t).textContent = c.name;
      mkSpan('chap-b', t).textContent = c.jp;
      press(b, function () { tourCi = i; renderTour(); }, 'ui_move');
      tourChaps.appendChild(b);
    });
    const c = tour.chapters[tourCi];
    tourList.textContent = '';
    tourList.classList.toggle('locked', !c.open);
    if (!c.open) {
      const l = mkSpan('tour-lock', tourList);
      mkSpan('tl-i', l).innerHTML = G.lock;
      mkSpan('tl-t', l).textContent = 'Opens at ' + c.need + ' stars. You have ' + tour.stars + '.';
      mkSpan('jp', l).textContent = 'スター' + c.need + '個で解放';
      return;
    }
    c.missions.forEach(function (m) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'ms' + (tour.next && tour.next.id === m.id ? ' next' : '');
      b.setAttribute('data-id', m.id);
      if (tour.next && tour.next.id === m.id) b.setAttribute('data-autofocus', '');
      b.style.setProperty('--ca', cssColor(m.colA, '#0a84ff'));
      b.style.setProperty('--cb', cssColor(m.colB, '#bf5af2'));
      const h = mkSpan('ms-h', b);
      mkSpan('ms-i', h).innerHTML = MODE_ICON[m.mode];
      const t = mkSpan('ms-t', h);
      mkSpan('ms-n', t).textContent = m.name;
      mkSpan('ms-j', t).textContent = m.jp;
      starRow(m.stars, h);
      mkSpan('ms-c', b).textContent = MODE_SHORT[m.mode] + ' · ' + m.track + (m.laps && m.mode !== 'stunt' ? ' · ' + m.laps + (m.laps === 1 ? ' lap' : ' laps') : '');
      const g = mkSpan('ms-g', b);
      m.goals.forEach(function (q, i) {
        const row = mkSpan('mg' + (m.stars & 1 << i ? ' on' : ''), g);
        mkSpan('mg-s', row).innerHTML = G.star;
        mkSpan('mg-t', row).textContent = q[0];
        mkSpan('jp', row).textContent = q[1];
      });
      press(b, function () { call('onMission', m.id); });
      tourList.appendChild(b);
    });
  }
  function openTour(id) {
    if (tour) {
      tourCi = tour.next ? tour.next.ci : tourCi;
      if (id) tour.chapters.forEach(function (c, i) { if (c.missions.some(function (m) { return m.id === id; })) tourCi = i; });
      renderTour();
    }
    show('tour');
  }
  press($(scr.tour, '.tour-back'), function () { call('onTourClose'); }, 'ui_back');

  // =========================================================================
  // Confirm alert
  // =========================================================================
  const cfTitle = $(cfEl, '.al-t');
  const cfMsg = $(cfEl, '.al-m');
  const cfOk = $(cfEl, '.al-ok');
  let cfReturn = null;

  function openConfirm(o, fn) {
    o = o || {};
    cfTitle.textContent = str(o.title);
    if (o.titleJp) mkSpan('jp', cfTitle).textContent = str(o.titleJp);
    cfMsg.textContent = str(o.msg);
    if (o.msgJp) mkSpan('jp', cfMsg).textContent = str(o.msgJp);
    cfMsg.classList.toggle('hide', !o.msg && !o.msgJp);
    cfOk.textContent = str(o.ok) || 'OK';
    cfOk.classList.toggle('destructive', !!o.destructive);
    cfFn = typeof fn === 'function' ? fn : null;
    const a = document.activeElement;
    cfReturn = a && a !== document.body && root.contains(a) ? a : null;
    cfOpen = true;
    cfEl.classList.add('on');
    focusDefault(cfEl);
  }
  function closeConfirm(run) {
    if (!cfOpen) return;
    cfOpen = false;
    cfEl.classList.remove('on');
    const f = cfFn;
    cfFn = null;
    blurActive();
    if (!isTouch && cfReturn && isShown(cfReturn) && !cfReturn.disabled) focusEl(cfReturn);
    cfReturn = null;
    if (run && f) f();
  }
  press($(cfEl, '.al-cancel'), function () { closeConfirm(false); }, 'ui_back');
  press(cfOk, function () { closeConfirm(true); });

  // =========================================================================
  // Course Studio
  // =========================================================================
  const stEl = scr.studio;
  const stStage = $(stEl, '.st-stage');
  const stCv = $(stEl, '.st-cv');
  const stCtx = stCv.getContext('2d');
  const stHint = $(stEl, '.st-hint');
  const stStatus = $(stEl, '.st-status');
  const stMsg = $(stEl, '.st-msg');
  const stLen = $(stEl, '.st-len');
  const stName = $(stEl, '.st-name');
  const stThemes = $(stEl, '.st-themes');
  const stHills = $(stEl, '.st-hills');
  const stCode = $(stEl, '.st-code');
  const stCodeV = $(stEl, '.st-code-v');
  const stDelete = $(stEl, '.st-delete');
  const stSave = $(stEl, '.st-save');
  const stPlay = $(stEl, '.st-play');
  const stShare = $(stEl, '.st-share');
  const stBody = $(stEl, '.st-body');

  const studio = {
    points: null, ok: false, msg: '', name: '', theme: null, hills: 0, themes: [],
    lengthM: 0, code: '', canSave: false, editing: false, colA: '', colB: ''
  };
  let stRawPts = null;  // last points array reference received from main
  let stThemeKey = '';
  let stDraw = null;    // stroke in progress: { id, rc, pts }
  let stLast = null;    // released stroke not (yet) accepted as a course
  let stRaf = 0;
  let stMsgKey = '';
  const stDim = { w: 0, h: 0, dpr: 1 };

  function studioReset() {
    if (stDraw) {
      try { if (stCv.hasPointerCapture(stDraw.id)) stCv.releasePointerCapture(stDraw.id); } catch (err) { /* ignore */ }
    }
    stDraw = null;
    stLast = null;
    stStage.classList.remove('drawing');
    if (current === 'studio') {
      stBody.scrollTop = 0;
      studioQueue();
    }
  }

  function setStudio(s) {
    s = s || {};
    if (s.points !== undefined) {
      const pts = [];
      if (Array.isArray(s.points)) {
        for (let i = 0; i < s.points.length; i++) {
          const p = s.points[i];
          if (p && isNum(p.x) && isNum(p.z)) pts.push(p);
        }
      }
      if (s.points !== stRawPts) stLast = null;
      stRawPts = s.points;
      studio.points = pts.length >= 3 ? pts : null;
    }
    if (s.ok !== undefined) {
      studio.ok = !!s.ok;
      if (studio.ok) stLast = null;
    }
    if (s.msg !== undefined) studio.msg = str(s.msg);
    if (s.name !== undefined) studio.name = str(s.name).slice(0, 16);
    if (s.theme !== undefined) studio.theme = s.theme;
    if (s.hills !== undefined) studio.hills = Math.round(clampNum(s.hills, 0, 0, 2));
    if (s.themes !== undefined) {
      const list = [];
      if (Array.isArray(s.themes)) {
        for (let i = 0; i < s.themes.length; i++) {
          const t = s.themes[i];
          if (!t || t.id === null || t.id === undefined) continue;
          list.push({ id: t.id, name: str(t.name) || String(t.id), colA: cssColor(t.colA, ''), colB: cssColor(t.colB, '') });
        }
      }
      studio.themes = list;
    }
    if (s.lengthM !== undefined) studio.lengthM = isNum(s.lengthM) ? s.lengthM : 0;
    if (s.code !== undefined) studio.code = str(s.code);
    if (s.canSave !== undefined) studio.canSave = !!s.canSave;
    if (s.editing !== undefined) studio.editing = !!s.editing;
    if (s.colA !== undefined) studio.colA = cssColor(s.colA, '');
    if (s.colB !== undefined) studio.colB = cssColor(s.colB, '');
    renderStudioPanel();
    studioQueue();
  }

  function curTheme() {
    for (let i = 0; i < studio.themes.length; i++) {
      if (String(studio.themes[i].id) === String(studio.theme)) return studio.themes[i];
    }
    return null;
  }

  function renderStudioPanel() {
    const st = studio;
    if (document.activeElement !== stName && stName.value !== st.name) stName.value = st.name;

    const key = st.themes.map(function (t) { return String(t.id) + '\u0001' + t.name + '\u0001' + t.colA + t.colB; }).join('\u0002');
    if (key !== stThemeKey) {
      stThemeKey = key;
      stThemes.textContent = '';
      for (let i = 0; i < st.themes.length; i++) {
        const t = st.themes[i];
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'st-chip';
        b.setAttribute('role', 'radio');
        b.setAttribute('aria-checked', 'false');
        b.setAttribute('data-i', '' + i);
        if (t.colA) {
          const dot = document.createElement('i');
          dot.style.background = 'linear-gradient(135deg, ' + t.colA + ', ' + (t.colB || t.colA) + ')';
          b.appendChild(dot);
        }
        mkSpan('st-chip-l', b).textContent = t.name;
        stThemes.appendChild(b);
      }
    }
    const chips = stThemes.children;
    for (let i = 0; i < chips.length; i++) {
      const t = st.themes[i];
      const on = !!t && String(t.id) === String(st.theme);
      chips[i].classList.toggle('on', on);
      chips[i].setAttribute('aria-checked', on ? 'true' : 'false');
    }

    setSeg(stHills, String(st.hills));
    stLen.textContent = fmtLen(st.lengthM);

    stMsg.textContent = st.msg;
    stStatus.classList.toggle('hide', !st.msg);
    stStatus.classList.toggle('ok', st.ok);
    stStatus.classList.toggle('bad', !st.ok);
    const mk2 = (st.ok ? '1' : '0') + st.msg;
    if (st.msg && mk2 !== stMsgKey) restartAnim(stStatus, 'pop');
    stMsgKey = mk2;

    stPlay.disabled = !st.ok;
    stSave.disabled = !st.canSave;
    stShare.disabled = !(st.ok || st.code);
    stCode.classList.toggle('hide', !st.code);
    stCodeV.textContent = st.code;
    stDelete.classList.toggle('hide', !st.editing);
    stHint.classList.toggle('show', !st.points && !stDraw && !stLast);
  }

  // canvas ------------------------------------------------------------------
  function studioQueue() {
    if (stRaf) return;
    stRaf = requestAnimationFrame(function () {
      stRaf = 0;
      studioRender();
    });
  }

  function studioRender() {
    stHint.classList.toggle('show', !studio.points && !stDraw && !stLast);
    if (current !== 'studio' || !stCtx) return;
    const w = stCv.clientWidth;
    const h = stCv.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(Math.max(window.devicePixelRatio || 1, 1), 2.5);
    const pw = Math.max(1, Math.round(w * dpr));
    const ph = Math.max(1, Math.round(h * dpr));
    if (stCv.width !== pw) stCv.width = pw;
    if (stCv.height !== ph) stCv.height = ph;
    stDim.w = w; stDim.h = h; stDim.dpr = dpr;
    const g = stCtx;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, pw, ph);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    stGrid(g, w, h);
    if (studio.points) stRoad(g, w, h, studio.points, studio.ok && !stLast && !stDraw);
    if (stLast) stStroke(g, stLast, false);
    if (stDraw) stStroke(g, stDraw.pts, true);
  }

  function stGrid(g, w, h) {
    const step = 28;
    const cx = w / 2, cy = h / 2;
    g.lineWidth = 1;
    g.beginPath();
    for (let x = cx % step; x <= w; x += step) { const X = Math.round(x) + 0.5; g.moveTo(X, 0); g.lineTo(X, h); }
    for (let y = cy % step; y <= h; y += step) { const Y = Math.round(y) + 0.5; g.moveTo(0, Y); g.lineTo(w, Y); }
    g.strokeStyle = 'rgba(255, 255, 255, 0.04)';
    g.stroke();
    const big = step * 4;
    g.beginPath();
    for (let x = cx % big; x <= w; x += big) { const X = Math.round(x) + 0.5; g.moveTo(X, 0); g.lineTo(X, h); }
    for (let y = cy % big; y <= h; y += big) { const Y = Math.round(y) + 0.5; g.moveTo(0, Y); g.lineTo(w, Y); }
    g.strokeStyle = 'rgba(255, 255, 255, 0.075)';
    g.stroke();
  }

  function stRoad(g, w, h, pts, solid) {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.z < minZ) minZ = p.z;
      if (p.z > maxZ) maxZ = p.z;
    }
    // keep clear of the Back button (top) and status pill (bottom)
    let padX = 34, padT = 62, padB = 54;
    if (w - padX * 2 < 60) padX = 10;
    if (h - padT - padB < 60) { padT = 12; padB = 12; }
    const bw = w - padX * 2;
    const bh = h - padT - padB;
    const sw = Math.max(maxX - minX, 1e-6);
    const sd = Math.max(maxZ - minZ, 1e-6);
    const k = Math.min(bw / sw, bh / sd);
    const ox = padX + (bw - sw * k) / 2 - minX * k;
    const oy = padT + (bh - sd * k) / 2 - minZ * k;
    const sp = [];
    for (let i = 0; i < pts.length; i++) sp.push({ x: pts[i].x * k + ox, y: pts[i].z * k + oy });
    const n = sp.length;
    const rw = Math.max(9, Math.min(24, Math.min(w, h) * 0.05));

    g.lineJoin = 'round';
    g.lineCap = 'round';
    g.beginPath();
    for (let i = 0; i < n; i++) { if (i === 0) g.moveTo(sp[i].x, sp[i].y); else g.lineTo(sp[i].x, sp[i].y); }
    g.closePath();
    g.globalAlpha = solid ? 1 : 0.45;
    g.strokeStyle = 'rgba(0, 0, 0, 0.55)';
    g.lineWidth = rw + 10;
    g.stroke();
    g.strokeStyle = 'rgba(255, 255, 255, 0.24)';
    g.lineWidth = rw + 4;
    g.stroke();
    const th = curTheme();
    const ca = studio.colA || (th && th.colA) || '#0a84ff';
    const cb = studio.colB || (th && th.colB) || '#bf5af2';
    let stroke = ca;
    try {
      const grad = g.createLinearGradient(ox + minX * k, oy + minZ * k, ox + maxX * k, oy + maxZ * k);
      grad.addColorStop(0, ca);
      grad.addColorStop(1, cb);
      stroke = grad;
    } catch (e) { /* keep flat colour */ }
    g.strokeStyle = stroke;
    g.lineWidth = rw;
    g.stroke();
    g.setLineDash([6, 9]);
    g.strokeStyle = 'rgba(255, 255, 255, 0.5)';
    g.lineWidth = 1.5;
    g.stroke();
    g.setLineDash([]);

    // start / finish: chequered bar across the road at points[0]
    const p0 = sp[0];
    let tx = sp[1 % n].x - sp[n - 1].x;
    let ty = sp[1 % n].y - sp[n - 1].y;
    let tl = Math.sqrt(tx * tx + ty * ty) || 1;
    tx /= tl; ty /= tl;
    const bar = rw + 8;
    const c = bar / 4;
    g.save();
    g.translate(p0.x, p0.y);
    g.rotate(Math.atan2(ty, tx));
    g.fillStyle = 'rgba(0, 0, 0, 0.6)';
    g.fillRect(-c - 1.5, -bar / 2 - 1.5, c * 2 + 3, bar + 3);
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 2; j++) {
        g.fillStyle = (i + j) % 2 ? '#111114' : '#ffffff';
        g.fillRect(-c + j * c, -bar / 2 + i * c, c, c);
      }
    }
    g.restore();

    // direction arrow a short way past the start
    let dist = 0;
    const want = Math.max(36, rw * 3);
    let a = 1;
    for (; a < n - 1; a++) {
      dist += Math.hypot(sp[a].x - sp[a - 1].x, sp[a].y - sp[a - 1].y);
      if (dist >= want) break;
    }
    a = Math.min(a, n - 1);
    const pa = sp[a];
    tx = sp[(a + 1) % n].x - sp[a - 1].x;
    ty = sp[(a + 1) % n].y - sp[a - 1].y;
    tl = Math.sqrt(tx * tx + ty * ty) || 1;
    tx /= tl; ty /= tl;
    const s = Math.max(6, rw * 0.55);
    g.save();
    g.translate(pa.x, pa.y);
    g.rotate(Math.atan2(ty, tx));
    g.beginPath();
    g.moveTo(s, 0);
    g.lineTo(-s * 0.75, -s * 0.8);
    g.lineTo(-s * 0.3, 0);
    g.lineTo(-s * 0.75, s * 0.8);
    g.closePath();
    g.fillStyle = '#ffffff';
    g.strokeStyle = 'rgba(0, 0, 0, 0.55)';
    g.lineWidth = 1.5;
    g.stroke();
    g.fill();
    g.restore();
    g.globalAlpha = 1;
  }

  function stStroke(g, pts, live) {
    if (!pts.length) return;
    g.lineJoin = 'round';
    g.lineCap = 'round';
    const p0 = pts[0];
    if (live) {
      // target ring at the start so the player knows where to close the loop
      const last = pts[pts.length - 1];
      const near = pts.length > 12 && Math.hypot(last.x - p0.x, last.y - p0.y) < 30;
      g.beginPath();
      g.arc(p0.x, p0.y, 16, 0, TAU);
      g.fillStyle = near ? 'rgba(48, 209, 88, 0.28)' : 'rgba(255, 255, 255, 0.08)';
      g.fill();
      g.lineWidth = 2;
      g.strokeStyle = near ? '#30d158' : 'rgba(255, 255, 255, 0.45)';
      g.stroke();
    }
    g.beginPath();
    g.moveTo(p0.x, p0.y);
    for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
    if (pts.length === 1) g.lineTo(p0.x + 0.01, p0.y);
    if (live) {
      g.save();
      if (settings.quality !== 'low') {
        g.shadowColor = 'rgba(100, 210, 255, 0.85)';
        g.shadowBlur = 14;
      }
      g.strokeStyle = '#64d2ff';
      g.lineWidth = 8;
      g.stroke();
      g.restore();
      g.strokeStyle = '#ffffff';
      g.lineWidth = 2.6;
      g.stroke();
    } else {
      g.setLineDash([10, 8]);
      g.strokeStyle = 'rgba(255, 159, 10, 0.9)';
      g.lineWidth = 5;
      g.stroke();
      g.setLineDash([]);
    }
  }

  // drawing input (mouse / touch / pen, first pointer only)
  function stAdd(e) {
    const d = stDraw;
    const x = Math.max(0, Math.min(d.rc.width, e.clientX - d.rc.left));
    const y = Math.max(0, Math.min(d.rc.height, e.clientY - d.rc.top));
    const pts = d.pts;
    const last = pts[pts.length - 1];
    if (last) {
      const dx = x - last.x, dy = y - last.y;
      if (dx * dx + dy * dy < 4) return;
    }
    if (pts.length >= 5000) return;
    pts.push({ x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 });
  }
  stCv.addEventListener('pointerdown', function (e) {
    if (current !== 'studio' || stDraw || cfOpen) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    blurActive();
    const rc = stCv.getBoundingClientRect();
    stDraw = { id: e.pointerId, rc: rc, pts: [] };
    stLast = null;
    stAdd(e);
    try { stCv.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    stStage.classList.add('drawing');
    stHint.classList.remove('show');
    studioQueue();
  });
  stCv.addEventListener('pointermove', function (e) {
    if (!stDraw || e.pointerId !== stDraw.id) return;
    let list = null;
    try { list = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : null; } catch (err) { list = null; }
    if (list && list.length) {
      for (let i = 0; i < list.length; i++) stAdd(list[i]);
    } else {
      stAdd(e);
    }
    studioQueue();
  });
  function stEnd(e) {
    if (!stDraw || e.pointerId !== stDraw.id) return;
    const d = stDraw;
    const done = e.type === 'pointerup';
    if (done) stAdd(e);
    stDraw = null;
    try { if (stCv.hasPointerCapture(e.pointerId)) stCv.releasePointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    stStage.classList.remove('drawing');
    if (done && d.pts.length >= 2) {
      stLast = d.pts;
      studioQueue();
      call('onStudioStroke', d.pts.slice(), { w: Math.round(d.rc.width), h: Math.round(d.rc.height) });
    } else {
      studioQueue();
    }
  }
  stCv.addEventListener('pointerup', stEnd);
  stCv.addEventListener('pointercancel', stEnd);
  stCv.addEventListener('lostpointercapture', stEnd);
  stCv.addEventListener('touchstart', stop, np);
  stCv.addEventListener('touchmove', stop, np);

  // panel controls
  stName.addEventListener('input', function () {
    const v = stName.value.slice(0, 16);
    if (v === studio.name) return;
    studio.name = v;
    call('onStudioParam', { name: v });
  });
  guardKeys(stName, function () { stName.blur(); });
  stThemes.addEventListener('click', function (e) {
    const t = e.target;
    const b = t && t.closest ? t.closest('.st-chip') : null;
    if (!b || !stThemes.contains(b)) return;
    const th = studio.themes[Number(b.getAttribute('data-i'))];
    if (!th) return;
    snd('ui_move');
    if (String(th.id) === String(studio.theme)) return;
    studio.theme = th.id;
    renderStudioPanel();
    studioQueue();
    call('onStudioParam', { theme: th.id });
  });
  wireSeg(stHills, function (val) {
    const v = Math.round(clampNum(val, 0, 0, 2));
    if (v === studio.hills) return;
    studio.hills = v;
    setSeg(stHills, String(v));
    call('onStudioParam', { hills: v });
  });
  press($(stEl, '.st-back'), function () { call('onStudioClose'); }, 'ui_back');
  press($(stEl, '.st-random'), function () { call('onStudioRandom'); });
  press(stPlay, function () { if (studio.ok) call('onStudioPlay'); });
  press(stSave, function () { if (studio.canSave) call('onStudioSave'); });
  press(stShare, function () { call('onStudioShare'); });
  press(stDelete, function () {
    openConfirm({
      title: 'Delete this course?', titleJp: 'このコースを削除しますか？',
      msg: 'This can’t be undone.', msgJp: '元に戻せません',
      ok: 'Delete', destructive: true
    }, function () { call('onStudioDelete'); });
  });

  // =========================================================================
  // Replay overlay
  // =========================================================================
  const rpEl = scr.replay;
  const rpFill = $(rpEl, '.rp-fill');
  const rpCamV = $(rpEl, '.rp-camv');
  const rpFollow = $(rpEl, '.rp-follow');
  const tRpT = textNode($(rpEl, '.rp-t'), '0:00.0');
  const tRpD = textNode($(rpEl, '.rp-d'), '0:00.0');
  const tRpFn = textNode($(rpEl, '.rp-fn'), '');
  const rpc = { p: -1, t: -1, d: -1, cam: '', fn: null };
  let rpHidden = false;
  let rpTap = null;

  function replayReset() {
    rpc.p = -1; rpc.t = -1; rpc.d = -1; rpc.cam = ''; rpc.fn = null;
    rpHidden = false;
    rpTap = null;
    rpEl.classList.remove('rp-hide');
  }
  function setReplay(o) {
    if (!o) return;
    const dur = isNum(o.dur) && o.dur > 0 ? o.dur : 0;
    let t = isNum(o.t) ? Math.max(0, o.t) : 0;
    if (dur > 0 && t > dur) t = dur;
    // seconds expected; a duration over 1000 is taken as milliseconds
    const unit = dur > 1000 ? 0.001 : 1;
    let v = dur > 0 ? Math.round(t / dur * 1000) : 0;
    if (v !== rpc.p) { rpc.p = v; rpFill.style.transform = 'scaleX(' + (v / 1000) + ')'; }
    v = Math.floor(t * unit * 10);
    if (v !== rpc.t) { rpc.t = v; tRpT.nodeValue = fmtTenths(v); }
    v = Math.floor(dur * unit * 10);
    if (v !== rpc.d) { rpc.d = v; tRpD.nodeValue = fmtTenths(v); }
    const cam = o.cam === 'chase' ? 'chase' : 'tv';
    if (cam !== rpc.cam) { rpc.cam = cam; rpCamV.textContent = cam === 'tv' ? 'TV' : 'Chase'; }
    const fn = str(o.focusName);
    if (fn !== rpc.fn) {
      rpc.fn = fn;
      tRpFn.nodeValue = fn;
      rpFollow.classList.toggle('hide', !fn);
    }
  }
  function replayToggle() {
    rpHidden = !rpHidden;
    rpEl.classList.toggle('rp-hide', rpHidden);
    if (rpHidden) blurActive();
  }
  rpEl.addEventListener('pointerdown', function (e) {
    const t = e.target;
    if (t && t.closest && t.closest('.rp-ctl')) return;
    rpTap = { id: e.pointerId, x: e.clientX, y: e.clientY };
  });
  rpEl.addEventListener('pointerup', function (e) {
    if (!rpTap || rpTap.id !== e.pointerId) return;
    const moved = Math.abs(e.clientX - rpTap.x) + Math.abs(e.clientY - rpTap.y);
    rpTap = null;
    if (moved <= 14) replayToggle();
  });
  rpEl.addEventListener('pointercancel', function () { rpTap = null; });
  press($(rpEl, '.rp-cam'), function () { call('onReplayCam'); }, 'ui_move');
  press($(rpEl, '.rp-restart'), function () { call('onReplayRestart'); });
  press($(rpEl, '.rp-exit'), function () { call('onReplayExit'); }, 'ui_back');

  // =========================================================================
  // Keyboard navigation for menus
  // =========================================================================
  function menuScope() {
    if (cfOpen) return cfEl;
    if (setOpen) return setEl;
    if (rulesOpen) return rulesEl;
    if (gOpen) return gEl;
    if (paused) return pauseEl;
    if (!current || current === 'hud' || current === 'loading' || current === 'replay') return null;
    return scr[current];
  }
  function focusables(scope) {
    const all = scope.querySelectorAll('button, input');
    const list = [];
    for (let i = 0; i < all.length; i++) {
      const el = all[i];
      if (el.disabled || !isShown(el)) continue;
      const par = el.parentNode;
      if (par && par.classList && par.classList.contains('seg') && !el.classList.contains('on')) continue;
      list.push(el);
    }
    return list;
  }
  function moveFocus(scope, d) {
    const list = focusables(scope);
    if (!list.length) return;
    let idx = list.indexOf(document.activeElement);
    if (idx < 0) idx = d > 0 ? 0 : list.length - 1;
    else idx = (idx + d + list.length) % list.length;
    focusEl(list[idx]);
    snd('ui_move');
  }

  window.addEventListener('keydown', function (e) {
    const key = e.key;
    const tgt = e.target;
    const tag = tgt && tgt.tagName ? tgt.tagName : '';
    const isRange = tag === 'INPUT' && tgt.type === 'range';
    const isText = (tag === 'INPUT' && !isRange) || tag === 'TEXTAREA';

    if (key === 'Escape' || key === 'Esc') {
      if (cfOpen) {
        e.preventDefault();
        e.stopPropagation();
        snd('ui_back');
        closeConfirm(false);
        return;
      }
      if (setOpen) {
        e.preventDefault();
        e.stopPropagation();
        snd('ui_back');
        openSettings(false);
        return;
      }
      if (rulesOpen) {
        e.preventDefault();
        e.stopPropagation();
        snd('ui_back');
        openRules(false);
        return;
      }
      if (current === 'tour' && !paused) {
        e.preventDefault();
        e.stopPropagation();
        snd('ui_back');
        call('onTourClose');
        return;
      }
      if (gOpen) {
        e.preventDefault();
        e.stopPropagation();
        snd('ui_back');
        openGarage(false);
        return;
      }
      if (current === 'join' && !paused) {
        e.preventDefault();
        e.stopPropagation();
        snd('ui_back');
        show('title');
        return;
      }
      if (current === 'studio' && !paused) {
        e.preventDefault();
        e.stopPropagation();
        if (isText) {
          try { tgt.blur(); } catch (err) { /* ignore */ }
          return;
        }
        snd('ui_back');
        call('onStudioClose');
        return;
      }
      if (current === 'replay' && !paused) {
        e.preventDefault();
        e.stopPropagation();
        snd('ui_back');
        call('onReplayExit');
        return;
      }
      if (isText) {
        e.stopPropagation();
        try { tgt.blur(); } catch (err) { /* ignore */ }
      }
      return; // Esc-to-pause is handled by main
    }

    const scope = menuScope();
    if (!scope || isText) return;
    if (e.altKey || e.ctrlKey || e.metaKey) return;

    if (key === 'ArrowDown' || key === 'ArrowUp') {
      e.preventDefault();
      moveFocus(scope, key === 'ArrowDown' ? 1 : -1);
    } else if (key === 'ArrowLeft' || key === 'ArrowRight') {
      if (isRange) return; // native slider adjustment
      const d = key === 'ArrowLeft' ? -1 : 1;
      e.preventDefault();
      const a = document.activeElement;
      const seg = a && a.closest ? a.closest('.seg') : null;
      if (seg && scope.contains(seg)) { segStep(seg, d); return; }
      if (gOpen && !setOpen) {
        if (a && a.classList && a.classList.contains('g-sw')) stepColor(d);
        else stepCraft(d, !isTouch);
        return;
      }
      if (!setOpen && !rulesOpen && !paused) {
        const inRow = a && a.closest ? a.closest('.btn-row, .play-row, .modes, .name-row, .trk-opts, .craft-btn') : null;
        if (current === 'title' && !inRow && mode !== 'daily' && mode !== 'tour') {
          if (tracks.length > 1) { snd('ui_move'); stepTrack(d); }
          return;
        }
        if (current === 'lobby' && lobbyIsHost && !inRow) {
          if (tracks.length > 1) { snd('ui_move'); lobbyStep(d); }
          return;
        }
      }
      moveFocus(scope, d);
    }
  }, true);

  // =========================================================================
  // Init
  // =========================================================================
  applyMode(false);
  renderDaily();
  renderStudioPanel();
  renderSettings();
  applyQuality();
  setControlMode(settings.control, settings.autoAccel);
  lastOpts = { canRestart: false, tilt: settings.control === 'tilt' };
  applyPauseOpts();
  renderTrackViews();
  renderGp();
  renderMirror();
  renderGarage();
  renderCraftEntry();
  renderRules();
  show('loading');

  return {
    show: show,
    setTracks: setTracks,
    selectTrack: selectTrack,
    getMode: function () { return mode; },
    getName: getName,
    getSettings: getSettings,
    setLobby: setLobby,
    setHud: setHud,
    lapSplit: lapSplit,
    setMinimap: setMinimap,
    updateMinimap: updateMinimap,
    countdown: countdown,
    toast: toast,
    banner: banner,
    flash: flash,
    setPaused: setPaused,
    showResults: showResults,
    setControlMode: setControlMode,
    setCrafts: setCrafts,
    getCraft: function () { return garage.craft; },
    getColor: function () { return garage.color; },
    getMirror: function () { return mirror; },
    openGarage: function (on) { openGarage(on === undefined ? true : !!on); },
    setDaily: setDaily,
    setStudio: setStudio,
    setReplay: setReplay,
    trick: trick,
    scorePop: scorePop,
    setGoals: setGoals,
    updateGoal: updateGoal,
    setProgress: setProgress,
    setTour: setTour,
    openTour: openTour,
    touch: touch,
    isTouch: isTouch
  };
}
