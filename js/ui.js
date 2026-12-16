// VOLTLINE — UI layer (menus, lobby, HUD, touch controls, sheets)
// Pure DOM, no dependencies. createUI(root, handlers) builds everything inside root and returns the ui API.

const LS_SETTINGS = 'voltline.settings';
const LS_NAME = 'voltline.name';
const SCREENS = ['title', 'join', 'lobby', 'hud', 'results', 'loading'];
const MODES = ['race', 'trial', 'gp'];
const ITEMS = ['surge', 'bolt', 'trap', 'aegis', 'overdrive', 'storm'];
const ITEM_NAMES = { surge: 'Surge', bolt: 'Bolt', trap: 'Trap', aegis: 'Aegis', overdrive: 'Overdrive', storm: 'Storm' };
const RESULT_COLS = ['time', 'best', 'points', 'total'];
const COL_HEAD = { time: 'Time', best: 'Best Lap', points: 'Pts', total: 'Total' };
const COL_W = { time: 'var(--cw-t)', best: 'var(--cw-t)', points: 'var(--cw-p)', total: 'var(--cw-p)' };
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
  mirror: ic('<path d="M12 3.5v17" stroke-dasharray="2.2 2.6"/><path d="M8.6 7.5 3.5 16.5h5.1Z"/><path d="M15.4 7.5l5.1 9h-5.1Z"/>', 1.9)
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
    bestLapMs: isNum(t.bestLapMs) ? t.bestLapMs : null
  };
}

function defaultSettings(isTouch) {
  return {
    control: isTouch ? 'tilt' : 'touch',
    autoAccel: true,
    sensitivity: 1,
    laps: 3,
    difficulty: 'normal',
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
    stats: stats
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
    ['Slipstream', 'Tail a rival to gain speed', '後ろに付いて加速']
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
      '</section>' +
      '<section class="t-panel glass">' +
        segHTML('mode', [['race', 'Race', 'レース'], ['trial', 'Time Trial', 'タイムアタック'], ['gp', 'Grand Prix', 'グランプリ']], 'seg-mode') +
        '<div class="trk-slot">' +
          '<div class="trk-card">' +
            '<button type="button" class="chev b-prev" aria-label="Previous course">' + G.chevL + '</button>' +
            '<canvas class="trk-prev" width="96" height="60" data-w="96" data-h="60" aria-hidden="true"></canvas>' +
            '<div class="trk-info">' +
              '<div class="trk-name">—</div>' +
              '<div class="trk-sub"></div>' +
              '<div class="trk-gp">4 races from this course<span class="jp">このコースから4レース</span></div>' +
              '<div class="trk-best">Best<b class="trk-best-v">—</b></div>' +
            '</div>' +
            '<button type="button" class="chev b-next" aria-label="Next course">' + G.chevR + '</button>' +
          '</div>' +
          '<div class="gp-card">' +
            '<div class="gp-info"><div class="gp-name">Grand Prix</div>' +
              '<div class="gp-sub"><span class="gp-count">5 courses</span> · points<span class="jp">全コース連戦</span></div></div>' +
            '<div class="gp-dots"></div>' +
          '</div>' +
        '</div>' +
        '<div class="trk-opts">' +
          '<button type="button" class="chip-tg b-mirror" role="switch" aria-checked="false" aria-label="Mirror">' + G.mirror +
            '<span>Mirror</span><small>ミラー</small><span class="mini-sw" aria-hidden="true"><i></i></span></button>' +
        '</div>' +
        '<button type="button" class="btn btn-primary btn-lg b-play" data-autofocus>' + G.play + '<span>Play</span></button>' +
        '<div class="btn-row">' +
          '<button type="button" class="btn btn-secondary b-host">' + G.host + '<span>Host</span><small>オンライン</small></button>' +
          '<button type="button" class="btn btn-secondary b-join">' + G.join + '<span>Join</span><small>参加</small></button>' +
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
        '<div class="eyebrow lb-eyebrow"><span>Course<span class="jp">コース</span></span><span class="lb-laps"></span></div>' +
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
    '<div class="hud-pos glass-hud"><span class="p-num">1</span><span class="p-ord">st</span><span class="p-tot">/6</span></div>' +
    '<div class="hud-delta glass-hud"><span class="d-val">+0.00</span><span class="d-lab">vs Best</span></div>' +
    '<div class="hud-mirror glass-hud">' + G.mirror + '<span>Mirror</span></div>' +
    '<div class="hud-tr">' +
      '<div class="pause-btn glass-hud" role="button" aria-label="Pause">' + G.pause + '</div>' +
      '<div class="mm-card glass-hud"><canvas class="mm" width="128" height="128"></canvas></div>' +
    '</div>' +
    '<div class="pill pill-wrong">' + G.warn + '<span>Wrong Way</span><span class="jp">逆走</span></div>' +
    '<div class="hud-bottom">' +
      '<div class="pills">' +
        '<div class="pill pill-slip">' + G.wind + '<span>Slipstream</span></div>' +
        '<div class="pill pill-shield">' + G.shield + '<span>Shield</span></div>' +
      '</div>' +
      '<div class="speed-card glass-hud">' +
        '<div class="spd"><span class="spd-v">0</span><span class="spd-u">km/h</span></div>' +
        '<div class="chg"><i class="chg-fill"></i></div>' +
        '<div class="steer" aria-hidden="true"><i class="steer-mid"></i><i class="steer-dot"></i></div>' +
      '</div>' +
    '</div>' +
    '<div class="item" role="button" aria-label="Use item" data-item="">' +
      '<div class="item-disc glass-hud">' + ITEM_SVG + '<span class="item-empty"></span></div>' +
      '<span class="item-badge">×2</span>' +
      '<span class="item-cap"></span>' +
    '</div>' +
    '<div class="tc steer"><div class="pad pad-l">' + G.chevL + '</div><div class="pad pad-r">' + G.chevR + '</div></div>' +
    '<div class="tc tc-btn b-drift">' + G.drift + '<span>Drift</span></div>' +
    '<div class="tc tc-btn b-brake">' + G.brake + '<span>Brake</span></div>' +
    '<div class="tc tc-btn b-accel">' + G.accel + '<span>Accel</span></div>' +
    '<div class="keyhint glass-hud">' +
      '<div class="kh-row"><span class="keys"><kbd>←</kbd><kbd>→</kbd><span class="or">/</span><kbd>A</kbd><kbd>D</kbd></span><span>Steer</span></div>' +
      '<div class="kh-row"><span class="keys"><kbd>Space</kbd></span><span>Drift</span></div>' +
      '<div class="kh-row"><span class="keys"><kbd>Shift</kbd><span class="or">/</span><kbd>E</kbd></span><span>Item</span></div>' +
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
        '</div>' +
      '</section>' +
      '<section class="res-right">' +
        '<div class="r-table"><div class="r-head"></div><div class="r-body"></div></div>' +
      '</section>' +
    '</div>');

  scr.loading = mk('screen menu s-loading',
    '<div class="wrap load-wrap"><div class="spinner" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>' +
    '<div class="load-t">Loading</div></div>');

  const fx = mk('fx', '<div class="flash"></div><div class="count"></div>');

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
          cellSeg('Laps', '周回数', segHTML('laps', [['1', '1'], ['2', '2'], ['3', '3'], ['5', '5']])) +
          cellSeg('AI', 'CPUの強さ', segHTML('difficulty', [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']])) +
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

  // =========================================================================
  // State
  // =========================================================================
  let current = '';
  let paused = false;
  let setOpen = false;
  let tracks = [];
  let trackIndex = 0;
  let mode = 'race';
  let lobbyCode = '';
  let lobbyIsHost = false;
  let lobbyLaps = 0;
  let controlMode = '';
  let controlAuto = null;
  let lastOpts = { canRestart: false, tilt: false };
  let pauseOptKey = null;
  let crafts = [];
  const garage = loadGarage();
  let gOpen = false;
  let mirror = loadMirror();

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
    if (setOpen) openSettings(false);
    if (gOpen) openGarage(false, true);
    for (let i = 0; i < SCREENS.length; i++) {
      const n = SCREENS[i];
      scr[n].classList.toggle('active', n === screen);
    }
    current = screen;
    root.scrollTop = 0; root.scrollLeft = 0;
    root.classList.toggle('hud-on', screen === 'hud');
    if (prev === 'hud' || screen === 'hud') resetTouch();
    if (screen !== 'hud' && paused) setPaused(false);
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
  const modeSeg = $(scr.title, '.seg-mode');
  const trkCanvas = $(scr.title, '.trk-prev');
  const trkName = $(scr.title, '.trk-name');
  const trkSub = $(scr.title, '.trk-sub');
  const trkBest = $(scr.title, '.trk-best-v');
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

  wireSeg(modeSeg, function (val) {
    if (MODES.indexOf(val) < 0) return;
    mode = val;
    setSeg(modeSeg, mode);
    scr.title.classList.toggle('m-gp', mode === 'gp');
  });

  function stepTrack(d) {
    const n = tracks.length;
    if (n < 2) return;
    // the UI does not assume the change: main calls setTracks/selectTrack back
    call('onTrack', wrapIdx(trackIndex + d, n));
  }
  press(btnPrev, function () { stepTrack(-1); }, 'ui_move');
  press(btnNext, function () { stepTrack(1); }, 'ui_move');

  press($(scr.title, '.b-play'), function () { saveName(); call('onPlay', mode); });
  press($(scr.title, '.b-host'), function () { saveName(); call('onHost'); });
  press($(scr.title, '.b-join'), function () { saveName(); show('join'); });
  press($(scr.title, '.b-set'), function () { openSettings(true); });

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
    trkBest.textContent = t && t.bestMs !== null ? fmtTime(t.bestMs) : '—';
    btnPrev.disabled = n < 2;
    btnNext.disabled = n < 2;

    lbName.textContent = t && t.name ? t.name : '—';
    lbSub.textContent = t ? t.sub : '';
    lbLaps.textContent = lobbyLaps > 0 ? lobbyLaps + (lobbyLaps === 1 ? ' Lap' : ' Laps') : '';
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
    if (current === 'title') drawCourse(trkCanvas, t);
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
    return '';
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

    if (fresh) {
      show('results');
    } else if (!isTouch) {
      const a = document.activeElement;
      if (!a || a === document.body || !scr.results.contains(a) || !isShown(a)) focusDefault(scr.results);
    }
  }
  press(btnPrimary, function () { call('onPrimary'); });
  press(btnSecondary, function () { call('onSecondary'); }, 'ui_back');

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
    const segs = setEl.querySelectorAll('.seg');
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
    if (paused) setPaused(true, { canRestart: lastOpts.canRestart, tilt: settings.control === 'tilt' });
    call('onSettings', getSettings());
  }

  (function wireSettings() {
    const segs = setEl.querySelectorAll('.seg');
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

  let hintAcc = 0;
  let hintLast = 0;
  let hintDone = false;

  // last written values
  const hc = {
    mode: '', speed: -1, lap: -1, laps: -1, pos: -1, total: -1, time: -1,
    fin: false, frozen: 0, delta: undefined,
    item: '', rolling: false, ready: false, cap: '', cnt: -1,
    charge: -1, tier: -1, boosting: false, wrongWay: false, slip: false, shield: false, mirror: false
  };

  function setHud(h) {
    if (!h) return;
    let v;

    const m = h.mode === 'trial' ? 'trial' : (h.mode === 'gp' ? 'gp' : 'race');
    if (m !== hc.mode) { hc.mode = m; hudEl.classList.toggle('m-trial', m === 'trial'); }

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

  // steer zone: one element, side decided by pointer position so a thumb can slide across
  const steerEl = $(hudEl, '.steer');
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

  // =========================================================================
  // Keyboard navigation for menus
  // =========================================================================
  function menuScope() {
    if (setOpen) return setEl;
    if (gOpen) return gEl;
    if (paused) return pauseEl;
    if (!current || current === 'hud' || current === 'loading') return null;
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
      if (setOpen) {
        e.preventDefault();
        e.stopPropagation();
        snd('ui_back');
        openSettings(false);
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
      if (!setOpen && !paused) {
        const inRow = a && a.closest ? a.closest('.btn-row, .name-row, .trk-opts, .craft-btn') : null;
        if (current === 'title' && !inRow) {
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
  setSeg(modeSeg, mode);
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
    touch: touch,
    isTouch: isTouch
  };
}
