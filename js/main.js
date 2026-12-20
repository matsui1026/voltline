// VOLTLINE — game flow: modes (race / time trial / grand prix / online), records, ghost, results.
import { TRACKS, THEMES, buildTrack, makeDef, generateDef, strokeToDef, encodeDef, decodeDef, hashStr } from './track.js?v=9';
import { createRace, C, COLORS, AI_NAMES, CRAFTS } from './sim.js?v=9';
import { createRenderer } from './render.js?v=9';
import { createInput } from './input.js?v=9';
import { createUI } from './ui.js?v=9';
import { audio } from './audio.js?v=9';
import { createNet } from './net.js?v=9';

const GRID = 6;
const GP_POINTS = [10, 8, 6, 4, 2, 1];
const GP_ROUNDS = 4;          // a cup = 4 consecutive courses starting from the selected one
const PAINTS = ['#22e6ff', '#ff2bd6', '#ffc531', '#7cff4f', '#ff6a3d', '#a78bfa', '#ffffff', '#ff3b5c'];
let mirror = false;
const canvas = document.getElementById('game');
const root = document.getElementById('ui');

let R = null, race = null, track = null, trackIndex = 0, settings = null;
let mode = 'menu';            // 'menu' | 'race'
let play = null;              // current session: {kind:'race'|'trial'|'gp'|'online', laps, ...}
let paused = false, online = false, resultsShown = false, resultsT = 0, sendT = 0, rollTick = 0, calibrated = false;
let silent = false;           // true while fast-forwarding the AI after the player finished
let gp = null;                // {round, roster, totals:{id:pts}}
let ghostRun = null, ghostRec = null, ghostPtr = 0, recT = 0;
let lastResults = null;
const timers = [];
const later = (fn, ms) => timers.push(setTimeout(fn, ms));
const clearTimers = () => { while (timers.length) clearTimeout(timers.pop()); };

// ---------- persistence ----------
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
};
let records = store.get('voltline.records', {});
function rec(name) { return records[name] || (records[name] = { lap: null, race: {} }); }
// records + ghosts are kept separately for mirror runs; custom/daily courses are keyed by their shape
const defKey = def => def.daily ? 'DAILY ' + def.daily : def.custom ? 'C' + hashStr(JSON.stringify(def.pts) + '|' + def.hills) : def.name;
const recName = (def, m) => defKey(def) + (m ? ' · MIRROR' : '');
const curRec = () => rec(recName(track.def, track.mirror));

// ---------- courses: built-in + user-made (Course Studio / shared links) ----------
let customs = store.get('voltline.courses', []).map(c => { const d = c && decodeDef(c.code); if (d) d.id = c.id; return d; }).filter(Boolean);
const courseList = () => TRACKS.concat(customs);
function saveCustoms() { store.set('voltline.courses', customs.map(d => ({ id: d.id, code: encodeDef(d) }))); }
// compact, network/launch-safe description of a non-built-in course
const compactDef = def => ({ name: def.name, theme: def.theme, hills: def.hills, pts: def.pts.map(p => [Math.round(p[0] * def.scale), Math.round(p[1] * def.scale)]), custom: !!def.custom, daily: def.daily || null });
const fromCompact = c => Object.assign(makeDef({ name: c.name, theme: c.theme, hills: c.hills, pts: c.pts, custom: true }), { daily: c.daily || null, custom: !c.daily });

// ---------- daily challenge: one generated course + fixed craft per calendar day ----------
function todayStr() { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function dailyInfo() {
  const date = todayStr();
  const def = generateDef('daily:' + date, { name: 'DAILY ' + date.slice(5).replace('-', '/') });
  def.daily = date; def.custom = false;
  def.sub = THEMES[def.theme].jp + ' / デイリー';
  const craft = CRAFTS[hashStr(date) % CRAFTS.length];
  return { date, def, craft };
}
let daily = null;
function refreshDaily() {
  if (!daily || daily.date !== todayStr()) {
    daily = dailyInfo();
    const t = buildTrack(daily.def, false);
    daily.points = [];
    for (let j = 0; j < t.n; j += 4) daily.points.push({ x: t.px[j], z: t.pz[j] });
  }
  const r = records[recName(daily.def, false)];
  if (ui.setDaily) ui.setDaily({ dateLabel: daily.date.replace(/-/g, '/'), name: daily.def.name, sub: daily.def.sub, colA: daily.def.colA, colB: daily.def.colB, points: daily.points, craftName: daily.craft.name, bestMs: r && r.race[3] || null });
}
function saveRecords() { store.set('voltline.records', records); }
const ghostKey = (name, laps) => 'voltline.ghost.' + name + '.' + laps;

// ---------- UI ----------
const ui = createUI(root, {
  onPlay(m) {
    prepControls();
    if (m === 'gp') startGP();
    else if (m === 'daily') startDaily();
    else startSolo(m === 'trial' ? 'trial' : m === 'ko' ? 'ko' : 'race');
  },
  async onHost() {
    prepControls();
    ui.show('loading');
    try { await net.host(ui.getName(), myProfile()); online = true; showLobby(); }
    catch (e) { ui.show('title'); ui.toast(e && e.message || 'Could not create room', 'bad'); }
  },
  async onJoin(code) {
    prepControls();
    ui.show('loading');
    try { await net.join(code, ui.getName(), myProfile()); online = true; showLobby(); }
    catch (e) { ui.show('join'); ui.toast(e && e.message || 'Could not join', 'bad'); }
  },
  onStart() {
    if (!net.isHost) return;
    const r = net.players.map(p => ({ id: p.id, name: p.name, color: p.color || COLORS[p.slot % COLORS.length], craft: p.craft || 'arc', ai: false }));
    fillAI(r);
    const msg = { t: trackIndex, m: mirror, r, laps: settings.laps, diff: settings.difficulty, def: track.def.custom ? compactDef(track.def) : null };
    net.setLocked(true);
    net.sendEvent('start', msg);
    startOnline(msg);
  },
  onLeave() { leaveRoom(); toMenu(); },
  onPrimary() { resultsAction(true); },
  onSecondary() { resultsAction(false); },
  onItem() { input.queueItem(); },
  onPause() { if (mode === 'race' && !resultsShown) setPaused(true); else ui.setPaused(false); },
  onResume() { setPaused(false); },
  onRestart() { if (!online && play) { setPaused(false); restart(); } },
  onQuit() { leaveRoom(); gp = null; toMenu(); },
  onSettings(s) { applySettings(s); },
  onTrack(i) { if (online && !net.isHost) return; setTrack(i); if (online) { broadcastInfo(); showLobby(); } },
  onRecalibrate() { input.calibrate(); ui.toast('Tilt calibrated', 'info'); },
  onUiSound(n) { audio.unlock(); audio.sfx(n); },
  onGarage(open) {
    garageOpen = !!open;
    if (R && R.showcase) R.showcase(open ? ui.getCraft() : null, ui.getColor());
    if (!open && online) net.setProfile(myProfile());
  },
  onCraft(id, color) {
    if (R && R.showcase && garageOpen) R.showcase(id, color);
    if (online) net.setProfile({ craft: id, color });
  },
  onMirror(on) {
    if (online && !net.isHost) return;
    mirror = !!on;
    setTrack(trackIndex);
    infoCache = null; refreshTracks();
    if (online) { broadcastInfo(); showLobby(); }
  },
  // ---- Course Studio ----
  onStudioOpen() { openStudio(null); },
  onStudioEdit(i) { const d = courseList()[i]; if (d && d.custom) openStudio(d); },
  onStudioStroke(points, size) {
    const r = strokeToDef(points, { name: studio.name, theme: studio.theme, hills: studio.hills });
    studio.def = r.def || null; studio.ok = !!r.ok; studio.msg = r.msg;
    audio.sfx(r.ok ? 'studio_ok' : 'studio_bad');
    pushStudio();
  },
  onStudioRandom() {
    const d = generateDef('studio:' + Date.now() + ':' + Math.random(), { theme: studio.theme, hills: studio.hills, name: studio.name });
    studio.def = makeDef({ name: studio.name, theme: studio.theme, hills: studio.hills, pts: d.pts.map(p => [p[0] * d.scale, p[1] * d.scale]), custom: true });
    studio.ok = true; studio.msg = 'Generated — ready to race / 生成しました';
    audio.sfx('studio_ok');
    pushStudio();
  },
  onStudioParam(p) {
    if (!studio || !p) return;
    if (typeof p.name === 'string') studio.name = p.name.slice(0, 16) || 'MY COURSE';
    if (p.theme && THEMES[p.theme]) studio.theme = p.theme;
    if ([0, 1, 2].includes(p.hills)) studio.hills = p.hills;
    if (studio.def) studio.def = makeDef({ name: studio.name, theme: studio.theme, hills: studio.hills, pts: studio.def.pts.map(q => [q[0] * studio.def.scale, q[1] * studio.def.scale]), custom: true });
    pushStudio(p.theme != null || p.hills != null);
  },
  onStudioPlay() { if (studio && studio.ok) { prepControls(); testDrive(); } },
  onStudioSave() {
    if (!studio || !studio.ok) return;
    const d = studio.def;
    d.id = studio.editId || ('c' + Date.now().toString(36));
    const i = customs.findIndex(c => c.id === d.id);
    if (i >= 0) customs[i] = d; else customs.push(d);
    saveCustoms(); studio.editId = d.id;
    infoCache = null;
    ui.toast('Saved — find it in the course list / 保存しました', 'good');
    pushStudio(false);
  },
  async onStudioShare() {
    if (!studio || !studio.ok) return;
    const url = location.origin + location.pathname + '#c=' + encodeDef(studio.def);
    try {
      if (navigator.share && ui.isTouch) await navigator.share({ title: 'VOLTLINE — ' + studio.def.name, url });
      else { await navigator.clipboard.writeText(url); ui.toast('Link copied / リンクをコピーしました', 'good'); }
    } catch (e) { /* share sheet dismissed */ }
  },
  onStudioDelete() {
    if (!studio || !studio.editId) return;
    customs = customs.filter(c => c.id !== studio.editId);
    saveCustoms(); infoCache = null;
    closeStudio(0);
    ui.toast('Deleted / 削除しました', 'info');
  },
  onStudioClose() { closeStudio(); },
  // ---- replay ----
  onReplay() { startReplay(); },
  onReplayCam() { if (!rp) return; rp.cam = rp.cam === 'tv' ? 'chase' : 'tv'; if (R.setCamMode) R.setCamMode(rp.cam); },
  onReplayRestart() { if (rp) { rp.t = 0; if (R.cut) R.cut(); } },
  onReplayExit() { stopReplay(); },
});

// ---------- Course Studio ----------
let studio = null, studioTrack = null;
function openStudio(def) {
  if (garageOpen && R.showcase) { R.showcase(null); garageOpen = false; }
  studio = def
    ? { name: def.name, theme: def.theme, hills: def.hills, def, ok: true, msg: 'Editing — draw again to reshape / 描き直すと形を変えられます', editId: def.id }
    : (studio && !studio.editId ? studio : { name: 'MY COURSE', theme: 'candy', hills: 1, def: null, ok: false, msg: '', editId: null });
  ui.show('studio');
  pushStudio(true);
}
function pushStudio(reloadPreview = true) {
  const st = studio;
  let points = null, len = 0;
  if (st.def) {
    if (reloadPreview || !studioTrack) studioTrack = buildTrack(st.def, false);
    points = [];
    for (let j = 0; j < studioTrack.n; j += 4) points.push({ x: studioTrack.px[j], z: studioTrack.pz[j] });
    len = studioTrack.len;
    if (st.ok && reloadPreview && R.previewTrack) R.previewTrack(studioTrack);
  }
  ui.setStudio({
    points, ok: st.ok, msg: st.msg, name: st.name, theme: st.theme, hills: st.hills,
    colA: THEMES[st.theme].colA, colB: THEMES[st.theme].colB,
    themes: Object.keys(THEMES).map(id => ({ id, name: THEMES[id].label })),
    lengthM: Math.round(len), code: st.def && st.ok ? encodeDef(st.def) : '', canSave: st.ok, editing: !!st.editId,
  });
}
function closeStudio(selectIndex) {
  if (R.previewTrack) R.previewTrack(null);
  studioTrack = null;
  const list = courseList();
  let i = selectIndex != null ? selectIndex : trackIndex;
  if (studio && studio.editId) { const j = list.findIndex(d => d.id === studio.editId); if (j >= 0) i = j; }
  studio = null;
  infoCache = null;
  setTrack(Math.min(i, list.length - 1));
  refreshTracks();
  ui.show('title');
}
function testDrive() {
  play = { kind: 'test', laps: settings.laps };
  launch({ def: compactDef(studio.def), m: false, r: soloRoster(true), laps: settings.laps, diff: settings.difficulty });
}
let garageOpen = false;
function myProfile() {
  return { craft: ui.getCraft ? ui.getCraft() : 'arc', color: ui.getColor ? ui.getColor() : COLORS[0] };
}
// AI rivals get random craft and the paints nobody else is using.
function fillAI(r) {
  const used = new Set(r.map(e => e.color));
  const free = PAINTS.filter(c => !used.has(c));
  for (let i = 0; r.length < GRID; i++) {
    r.push({ id: 'a' + i, name: AI_NAMES[i], color: free.length ? free.splice(Math.floor(Math.random() * free.length), 1)[0] : COLORS[r.length % COLORS.length],
      craft: CRAFTS[Math.floor(Math.random() * CRAFTS.length)].id, ai: true });
  }
  return r;
}

const input = createInput(ui, { onPause: () => { if (mode === 'race') togglePause(); } });

const net = createNet({
  onPlayers() { if (online && mode === 'menu') { if (net.isHost) broadcastInfo(); showLobby(); } },
  onState(from, obj) { if (race) race.applyState(obj); },
  onEvent(from, type, data) {
    if (type === 'start') { if (!net.isHost) startOnline(data); }
    else if (type === 'lobby') { endRace(); showLobby(); }
    else if (type === 'info') {
      if (!net.isHost && data) {
        lobbyLaps = data.laps || 3;
        if (data.def && data.def.pts) {
          mirror = !!data.m;
          const d = fromCompact(data.def);
          if (!track || defKey(track.def) !== defKey(d) || track.mirror !== mirror) setTrackDef(d);
        } else if (data.t !== trackIndex || !!data.m !== mirror || (track && track.def !== courseList()[data.t])) { mirror = !!data.m; setTrack(data.t); }
        if (mode === 'menu') showLobby();
      }
    }
    else if (race) {
      race.applyEvent(from, type, data);
      if (type === 'left') { const k = race.karts.find(q => q.id === from); if (k) ui.toast(k.name + ' left', 'info'); }
    }
  },
  onClosed() { online = false; toMenu(); ui.toast('Room closed / 接続が切れました', 'bad'); },
  onError(m) { ui.toast(String(m).slice(0, 60), 'bad'); },
});
let lobbyLaps = 3;

function broadcastInfo() {
  if (online && net.isHost) net.sendEvent('info', { t: trackIndex, m: mirror, laps: settings.laps, def: track && track.def.custom ? compactDef(track.def) : null });
}

function buzz(p) {
  if (!settings || !settings.haptics || !navigator.vibrate || !ui.isTouch) return;
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;   // browsers block it before the first tap
  try { navigator.vibrate(p); } catch (e) { /* ignore */ }
}

function prepControls() {
  audio.unlock();
  if (settings.control === 'tilt') input.enableTilt();   // inside the tap: iOS permission prompt
  enterFullscreen();                                     // also needs the tap (Android: hides browser chrome)
}

// ---------- device integration ----------
const isTouch = !!ui.isTouch;
function enterFullscreen() {
  if (!isTouch) return;
  const d = document, el = d.documentElement;
  if (d.fullscreenElement || d.webkitFullscreenElement) return;
  const req = el.requestFullscreen || el.webkitRequestFullscreen;
  if (!req) return;   // iPhone Safari: no element fullscreen; "Add to Home Screen" gives fullscreen instead
  try {
    const p = req.call(el, { navigationUI: 'hide' });
    const lock = () => { try { if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {}); } catch (e) { /* ignore */ } };
    if (p && p.then) p.then(lock).catch(() => {}); else lock();
  } catch (e) { /* ignore */ }
}

// Keep the screen awake while racing: with tilt steering nobody touches the screen, so phones would dim and lock.
let wakeLock = null, wantWake = false;
async function acquireWake() {
  wantWake = true;
  if (wakeLock || !('wakeLock' in navigator) || document.hidden) return;
  try {
    wakeLock = await navigator.wakeLock.request('screen');
    wakeLock.addEventListener('release', () => { wakeLock = null; });
  } catch (e) { wakeLock = null; }
}
function releaseWake() {
  wantWake = false;
  if (wakeLock) { try { wakeLock.release(); } catch (e) { /* ignore */ } wakeLock = null; }
}

// Adaptive resolution: drop render resolution when the frame rate sags, raise it again when there is headroom.
const perf = { acc: 0, n: 0, good: 0 };
function adaptResolution(rawDt) {
  if (!R || !R.setResolutionScale || document.hidden || rawDt > 0.25) return;
  perf.acc += rawDt; perf.n++;
  if (perf.acc < 2) return;
  const avg = perf.acc / perf.n;
  perf.acc = 0; perf.n = 0;
  const s = R.getResolutionScale ? R.getResolutionScale() : 1;
  if (avg > 1 / 48 && s > 0.55) { R.setResolutionScale(Math.max(0.5, s - 0.1)); perf.good = 0; }
  else if (avg < 1 / 58) { if (++perf.good >= 3 && s < 1) { R.setResolutionScale(Math.min(1, s + 0.1)); perf.good = 0; } }
  else perf.good = 0;
}

// First-time coaching: a few contextual tips during the first races, then never again.
const coach = store.get('voltline.coach', { races: 0, item: false });
let tipCd = 0, tipsThisRace = 0;
function coachActive() { return coach.races < 3 && play && play.kind !== 'online'; }
function saveCoach() { store.set('voltline.coach', coach); }

function applySettings(s) {
  const prev = settings;
  settings = s;
  audio.setVolumes({ master: s.master, music: s.music, sfx: s.sfx });
  ui.setControlMode(s.control, s.autoAccel);
  if (R && prev && prev.quality !== s.quality) R.setQuality(s.quality);
  if (prev && prev.laps !== s.laps) { refreshTracks(); broadcastInfo(); if (online && mode === 'menu') showLobby(); }
}

function trackInfos() {
  const list = courseList();
  return list.map(def => {
    const t = def === list[trackIndex] && track && track.def === def && track.mirror === mirror ? track : buildTrack(def, mirror);
    const points = [];
    for (let j = 0; j < t.n; j += 4) points.push({ x: t.px[j], z: t.pz[j] });
    const r = records[recName(def, mirror)];
    return { name: def.name, sub: def.sub || '', colA: def.colA, colB: def.colB, points, custom: !!def.custom, bestMs: r && r.race[settings.laps] || null, bestLapMs: r && r.lap || null };
  });
}
let infoCache = null;
function refreshTracks() {
  const list = courseList();
  if (!infoCache || infoCache.length !== list.length) infoCache = trackInfos();
  else infoCache.forEach((t, i) => { const r = records[recName(list[i], mirror)]; t.bestMs = r && r.race[settings.laps] || null; t.bestLapMs = r && r.lap || null; });
  ui.setTracks(infoCache, trackIndex);
  refreshDaily();
}

function setTrack(i) {
  const list = courseList();
  trackIndex = ((i % list.length) + list.length) % list.length;
  setTrackDef(list[trackIndex]);
  ui.selectTrack(trackIndex);
}
// Load any course def (built-in, custom, shared or daily) as the current track.
function setTrackDef(def) {
  track = buildTrack(def, mirror);
  if (R) R.loadTrack(track);
  if (audio.setTheme) audio.setTheme(def.theme);
  const pts = [];
  for (let j = 0; j < track.n; j += 3) pts.push({ x: track.px[j], z: track.pz[j] });
  ui.setMinimap(pts);
}

function showLobby() {
  mode = 'menu';
  ui.setLobby({
    code: net.code, isHost: net.isHost, trackIndex, laps: net.isHost ? settings.laps : lobbyLaps, status: '',
    players: net.players.map(p => ({ ...p, isYou: p.id === net.myId, isHost: p.id === 'p0' })),
  });
  ui.show('lobby');
  audio.setMusic('menu');
}

function leaveRoom() {
  if (online) { try { net.leave(); } catch (e) { /* ignore */ } }
  online = false;
}

function endRace() {
  clearTimers();
  if (rp) { rp = null; rpRace = null; if (R && R.setCamMode) R.setCamMode('chase'); }
  releaseWake();
  race = null; mode = 'menu'; paused = false; resultsShown = false; silent = false;
  ghostRun = null; ghostRec = null;
  ui.setPaused(false); ui.countdown(null);
  audio.setEngine({ active: false, speed01: 0, boost: false, drifting: false, offroad: false });
}

function toMenu() {
  endRace();
  play = null;
  // after a daily / test-drive / shared online course, put the selected course back behind the menu
  const list = courseList();
  if (!track || track.def !== list[trackIndex] || track.mirror !== mirror) setTrack(Math.min(trackIndex, list.length - 1));
  refreshTracks();
  ui.show('title');
  audio.setMusic('menu');
}

function setPaused(p) {
  paused = p;
  ui.setPaused(p, { canRestart: !online, tilt: settings.control === 'tilt' });
}
function togglePause() { if (mode === 'race' && !resultsShown) setPaused(!paused); }

// ---------- starting races ----------
function soloRoster(withAI) {
  const p = myProfile();
  const r = [{ id: 'p0', name: ui.getName(), color: p.color, craft: p.craft, ai: false }];
  if (withAI) fillAI(r);
  return r;
}

function startSolo(kind) {
  const laps = kind === 'ko' ? GRID - 1 : settings.laps;   // knockout: one elimination per lap until one is left
  play = { kind, laps, t: trackIndex };
  launch({ t: trackIndex, m: mirror, r: soloRoster(kind !== 'trial'), laps, diff: settings.difficulty });
}

function startDaily() {
  refreshDaily();
  const p = myProfile();
  play = { kind: 'daily', laps: 3 };
  launch({ def: compactDef(daily.def), m: false, r: [{ id: 'p0', name: ui.getName(), color: p.color, craft: daily.craft.id, ai: false }], laps: 3, diff: settings.difficulty });
}

const gpTrack = round => (gp.start + round) % courseList().length;
function startGP(start) {
  gp = { round: 0, start: start != null ? start : trackIndex, roster: soloRoster(true), totals: {} };
  gp.roster.forEach(e => { gp.totals[e.id] = 0; });
  play = { kind: 'gp', laps: settings.laps };
  launch({ t: gpTrack(0), m: mirror, r: gp.roster, laps: settings.laps, diff: settings.difficulty });
}

function startOnline(msg) {
  play = { kind: 'online', laps: msg.laps || 3 };
  launch(msg);
}

function restart() {
  if (!play) return;
  if (play.kind === 'gp') launch({ t: trackIndex, m: mirror, r: gp.roster, laps: play.laps, diff: settings.difficulty });
  else if (play.kind === 'daily') startDaily();
  else if (play.kind === 'test') testDrive();
  else startSolo(play.kind);
}

function launch(msg) {
  endRace();
  if (garageOpen && R.showcase) { R.showcase(null); garageOpen = false; }
  if (R.previewTrack && msg.def) R.previewTrack(null);
  if (msg.def && msg.def.pts) {
    mirror = !!msg.m;
    const d = fromCompact(msg.def);
    if (!track || defKey(track.def) !== defKey(d) || track.def.theme !== d.theme || track.mirror !== mirror) setTrackDef(d);
  } else if (msg.t !== trackIndex || !track || !!msg.m !== track.mirror || track.def !== courseList()[msg.t]) { mirror = !!msg.m; setTrack(msg.t); }
  const myId = online ? net.myId : 'p0';
  const trial = play.kind === 'trial' || play.kind === 'daily';
  replay = { frames: [], acc: 0, n: 0 };
  const roster = msg.r.map(e => ({ id: e.id, name: e.name, color: e.color, craft: e.craft, kind: e.id === myId ? 'local' : e.ai ? 'ai' : 'remote' }));
  race = createRace(track, roster, !online || net.isHost, {
    sfx(name, k) {
      if (silent) return;
      const me = race && race.local;
      if (!k || k === me || !me) { audio.sfx(name); return; }
      const d = Math.hypot(k.x - me.x, k.z - me.z);
      if (d < 70 && name !== 'item_pick' && name !== 'drift_start') audio.sfx(name, { vol: 0.55 * (1 - d / 70) });
    },
    net(type, data) { if (online) net.sendEvent(type, data); },
    local: onRaceEvent,
  }, { laps: msg.laps || 3, difficulty: msg.diff || 'normal', items: !trial, startItems: trial ? 3 : 0, knockout: play.kind === 'ko' });
  R.setRace(race);
  // ghost
  ghostRun = null; ghostRec = null; ghostPtr = 0; recT = 0;
  if (trial) {
    ghostRec = [];
    if (settings.ghost) {
      const g = store.get(ghostKey(recName(track.def, track.mirror), race.laps), null);
      if (g && Array.isArray(g.f) && g.f.length > 8) { ghostRun = g; R.setGhost(true); }
    }
  }
  mode = 'race'; calibrated = false; sendT = 0;
  tipCd = 4; tipsThisRace = 0;
  acquireWake();
  ui.show('hud');
  ui.setControlMode(settings.control, settings.autoAccel);
  audio.setMusic(null);
  input.calibrate();
  const tn = track.def.name + (track.mirror ? ' · Mirror' : '');
  const label = play.kind === 'gp' ? 'Round ' + (gp.round + 1) + '/' + GP_ROUNDS + ' · ' + tn
    : play.kind === 'trial' ? 'Time Trial · ' + tn
    : play.kind === 'ko' ? 'Knockout · last place each lap is out'
    : play.kind === 'daily' ? 'Daily Challenge · ' + daily.craft.name
    : play.kind === 'test' ? 'Test Drive · ' + tn : tn;
  later(() => ui.toast(label, 'info'), 300);
  if (track.ramps.length && !coach.jump && play.kind !== 'online') later(() => ui.toast(ui.isTouch ? 'Jumps ahead: tap Drift in the air for a trick boost' : 'Jumps ahead: press Space in the air for a trick boost', 'info'), 4200);
}

// ---------- replay: all craft recorded at 15 Hz, played back with broadcast cameras ----------
const RP_HZ = 15, RP_F = 13;
let replay = null, rp = null, rpRace = null;
function recordReplay(dt) {
  if (!replay || race.state !== 'run' || silent) return;
  const me = race.local;
  if (me && (me.finished || me.out) && race.time - (me.finishTime || replay.stopAt || race.time) > 4) return;
  if (me && me.out && replay.stopAt == null) replay.stopAt = race.time;
  replay.acc += dt;
  if (replay.acc < 1 / RP_HZ || replay.frames.length > RP_HZ * 600) return;
  replay.acc -= 1 / RP_HZ;
  const ks = race.karts, f = new Float32Array(ks.length * RP_F);
  for (let i = 0; i < ks.length; i++) {
    const k = ks[i], o = i * RP_F;
    f[o] = k.x; f[o + 1] = k.z; f[o + 2] = k.h; f[o + 3] = k.y; f[o + 4] = k.pitch; f[o + 5] = k.speed;
    f[o + 6] = (k.drifting ? 1 : 0) | (k.boostT > 0 ? 2 : 0) | (k.air ? 4 : 0) | (k.gone ? 8 : 0) | (k.shield > 0 ? 16 : 0) | (k.driftDir > 0 ? 32 : 0) | (k.spinT > 0 ? 64 : 0);
    f[o + 7] = k.trick; f[o + 8] = k.lean; f[o + 9] = k.yawVis; f[o + 10] = k.tier; f[o + 11] = k.spin; f[o + 12] = k.dist;
  }
  replay.frames.push(f);
}
function startReplay() {
  if (!race || !replay || replay.frames.length < RP_HZ * 3) return;
  const focusIdx = Math.max(0, race.karts.indexOf(race.local));
  rpRace = {
    track, laps: race.laps, traps: [], bolts: [], pads: race.pads, state: 'run', time: 0, countT: 0, replay: true,
    boxes: race.boxes.map(b => ({ x: b.x, z: b.z, y: b.y, t: 0 })),
    karts: race.karts.map(k => Object.assign({}, k, { finished: false, out: false, gone: false, boostT: 0, item: null, net: null })),
  };
  rpRace.local = rpRace.karts[focusIdx];
  rp = { t: 0, dur: (replay.frames.length - 1) / RP_HZ, cam: 'tv' };
  mode = 'replay';
  R.setRace(rpRace);
  if (R.setCamMode) R.setCamMode('tv');
  ui.show('replay');
  audio.sfx('replay');
  if (audio.duck) audio.duck(0.45, 1.2);
  audio.setEngine({ active: false, speed01: 0, boost: false, drifting: false, offroad: false });
}
function frameReplay(dt) {
  rp.t += dt;
  if (rp.t > rp.dur) { rp.t = 0; if (R.cut) R.cut(); }
  const fi = rp.t * RP_HZ, a = Math.floor(fi), u = fi - a;
  const A = replay.frames[a], B = replay.frames[Math.min(a + 1, replay.frames.length - 1)];
  rpRace.time = rp.t;
  for (let i = 0; i < rpRace.karts.length; i++) {
    const k = rpRace.karts[i], o = i * RP_F;
    const lerp = j => A[o + j] + (B[o + j] - A[o + j]) * u;
    let dh = B[o + 2] - A[o + 2];
    if (dh > Math.PI) dh -= Math.PI * 2; else if (dh < -Math.PI) dh += Math.PI * 2;
    k.x = lerp(0); k.z = lerp(1); k.h = A[o + 2] + dh * u; k.y = lerp(3); k.pitch = lerp(4); k.speed = lerp(5);
    const fl = A[o + 6];
    k.drifting = !!(fl & 1); k.boostT = (fl & 2) ? 0.2 : 0; k.air = !!(fl & 4); k.gone = !!(fl & 8); k.out = k.gone;
    k.shield = (fl & 16) ? 1 : 0; k.driftDir = (fl & 32) ? 1 : -1; k.spinT = (fl & 64) ? 0.2 : 0;
    k.trick = B[o + 7] >= A[o + 7] ? lerp(7) : A[o + 7]; k.lean = lerp(8); k.yawVis = lerp(9); k.tier = A[o + 10]; k.spin = lerp(11);
    k.charge = k.drifting ? 1 : 0;
    k.dist = lerp(12); const L = track.len; k.lastS = ((k.dist % L) + L) % L; k.idx = Math.floor(k.lastS / track.step) % track.n;
  }
  R.update(rpRace, rpRace.local, dt);
  if (ui.setReplay) ui.setReplay({ t: rp.t, dur: rp.dur, cam: rp.cam, focusName: rpRace.local.name });
}
function stopReplay() {
  if (mode !== 'replay') return;
  rp = null; rpRace = null;
  if (R.setCamMode) R.setCamMode('chase');
  mode = race ? 'race' : 'menu';
  if (race) { R.setRace(race); if (lastResults && resultsShown) ui.showResults(lastResults); else ui.show('hud'); }
  else toMenu();
}

// ---------- race events ----------
const fmt = ms => { const m = Math.floor(ms / 60000), s = (ms % 60000) / 1000; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(3); };

function onRaceEvent(type, k, d) {
  if (silent) return;
  const me = race && race.local;
  if (type === 'count') {
    ui.countdown(d > 0 ? d : 'GO');
    audio.sfx(d > 0 ? 'count_beep' : 'count_go');
    if (d === 0) { audio.setMusic('race'); later(() => ui.countdown(null), 900); buzz(25); }
    if (d === 2 && coach.races < 2 && play.kind !== 'online') ui.toast('Tip: tap Drift right on “Go” for a rocket start', 'info');
    return;
  }
  if (type === 'storm') { ui.flash('#ffd60a'); R.shake(0.5); if (k && k !== me) ui.toast('Storm — ' + k.name, 'bad'); return; }
  // events with visuals for every craft
  if (type === 'land' && R.burst && d > 0.35) R.burst(k, 'land');
  if (type === 'trick' && R.burst) R.burst(k, 'trick');
  if (type === 'out') {
    if (R.burst) R.burst(k, 'out');
    if (audio.duck) audio.duck(0.5, 1.4);
    if (k === me) {
      ui.trick('ELIMINATED', 'bad'); ui.flash('#ff453a'); R.shake(1.2); buzz([80, 60, 120]);
      later(() => ui.banner('Out — P' + me.pos), 900);
      audio.setMusic('results');
      later(() => finishFlow(), 2600);
    } else if (me && !me.out) {
      ui.toast(k.name + ' eliminated · ' + d.alive + ' left', 'bad');
      if (d.alive === 1 && !me.finished) later(() => ui.banner('Last Pilot Standing'), 400);
    }
    return;
  }
  if (k !== me) return;
  if (type === 'lap') {
    const prevBest = curRec().lap;
    ui.lapSplit(d.lap, Math.round(d.lt * 1000), d.isBest && (prevBest == null || d.lt * 1000 < prevBest));
    buzz(20);
    if (d.lap === race.laps - 1) { later(() => ui.banner('Final Lap'), 1600); audio.sfx('final_lap'); audio.setMusic('final'); }
    else audio.sfx('lap');
  } else if (type === 'finish') {
    const rr = curRec();
    ui.lapSplit(d.lap, Math.round(d.lt * 1000), d.isBest && (rr.lap == null || d.lt * 1000 < rr.lap));
    const prevRace = rr.race[race.laps];
    const timed = play.kind === 'trial' || play.kind === 'daily';
    const won = timed ? (prevRace == null || me.finishTime * 1000 < prevRace) : me.pos === 1;
    later(() => ui.banner(timed ? (won ? 'New Record' : 'Finish') : won ? (play.kind === 'ko' ? 'Survivor' : 'You Win') : 'Finish'), 900);
    if (won && R.celebrate) later(() => R.celebrate(me.color), 500);
    audio.sfx('finish'); audio.setMusic('results'); buzz(won ? [40, 60, 40, 60, 80] : [30, 40, 30]);
    if (coach.races < 3) { coach.races++; saveCoach(); }
    later(() => finishFlow(), timed ? 2200 : 2800);
  } else if (type === 'hit') { ui.flash(d === 'storm' ? '#ffd60a' : '#ff453a'); R.shake(0.9); buzz(70); }
  else if (type === 'blocked') ui.toast('Shield blocked', 'good');
  else if (type === 'rocket') { ui.toast('Rocket start', 'good'); buzz(30); }
  else if (type === 'miniboost') { ui.toast(['', 'Boost', 'Super Boost', 'Ultra Boost'][d], 'good'); buzz(10 + d * 12); }
  else if (type === 'overtake') audio.sfx('overtake', { vol: 0.5 });
  else if (type === 'wall') { R.shake(0.35); buzz(15); }
  else if (type === 'respawn') { ui.toast('Back on track', 'info'); buzz(30); }
  else if (type === 'jump') { buzz(12); if (!coach.jump) { coach.jump = true; saveCoach(); } }
  else if (type === 'land') { if (d > 0.5) { R.shake(0.25); buzz(18); } }
  else if (type === 'trick') { ui.trick('TRICK!'); buzz([15, 30, 25]); }
  else if (type === 'trickFail') { ui.toast('Sloppy landing — finish the roll first', 'bad'); R.shake(0.6); buzz(50); }
}

// Player finished: store records, fast-forward AI (solo), then show results.
function finishFlow() {
  if (!race) return;
  const me = race.local;
  play.newRecord = false;
  if (me.finished && play.kind !== 'ko') {   // knockout times aren't comparable to normal races
    const name = recName(track.def, track.mirror), laps = race.laps;
    const timeMs = Math.round(me.finishTime * 1000), lapMs = Math.round(me.bestLap * 1000);
    const r = rec(name);
    const newRace = r.race[laps] == null || timeMs < r.race[laps];
    const newLap = r.lap == null || lapMs < r.lap;
    if (newRace) r.race[laps] = timeMs;
    if (newLap) r.lap = lapMs;
    saveRecords();
    if ((play.kind === 'trial' || play.kind === 'daily') && ghostRec && (newRace || !ghostRun)) {
      store.set(ghostKey(name, laps), { t: timeMs, f: ghostRec });
    }
    play.newRecord = newRace;
  }
  if (!online) {
    silent = true;
    let guard = 0;
    while (race.karts.some(k => !k.finished && !k.gone) && guard++ < 60 * 30 * 4) race.step(1 / 30, { steer: 0 });
    silent = false;
    race.rank();
  }
  if (play.kind === 'gp') {
    const order = race.rank();
    order.forEach((k, i) => { gp.totals[k.id] = (gp.totals[k.id] || 0) + (GP_POINTS[i] || 0); });
  }
  resultsShown = true; resultsT = 0;
  showResults();
}

function showResults() {
  if (!race) return;
  const order = race.rank();
  const rows = order.map((k, i) => ({
    pos: k.pos, name: k.name, color: k.color, isYou: k === race.local,
    timeMs: k.finished ? Math.round(k.finishTime * 1000) : null,
    bestLapMs: k.bestLap != null ? Math.round(k.bestLap * 1000) : null,
    points: gp ? (GP_POINTS[i] || 0) : null, total: gp ? gp.totals[k.id] : null,
  }));
  const kind = play.kind;
  let o;
  const tn = track.def.name + (track.mirror ? ' · Mirror' : '');
  if (kind === 'trial') {
    o = { title: 'Time Trial', subtitle: tn + ' · ' + race.laps + ' laps', columns: ['time', 'best'], primaryLabel: 'Retry', secondaryLabel: 'Menu' };
  } else if (kind === 'daily') {
    o = { title: 'Daily Challenge', subtitle: daily.date.replace(/-/g, '/') + ' · ' + tn + ' · ' + daily.craft.name, columns: ['time', 'best'], primaryLabel: 'Retry', secondaryLabel: 'Menu' };
  } else if (kind === 'ko') {
    const me = race.local;
    o = { title: me.out ? 'Knocked Out' : 'Knockout', subtitle: tn + ' · ' + (me.out ? 'out on lap ' + me.outLap : 'survived all ' + race.laps + ' laps'), columns: ['time', 'best'], primaryLabel: 'Race Again', secondaryLabel: 'Menu' };
  } else if (kind === 'test') {
    o = { title: 'Test Drive', subtitle: tn + ' · ' + race.laps + ' laps', columns: ['time', 'best'], primaryLabel: 'Drive Again', secondaryLabel: 'Back to Studio' };
  } else if (kind === 'gp') {
    const last = gp.round >= GP_ROUNDS - 1;
    o = { title: 'Grand Prix', subtitle: 'Round ' + (gp.round + 1) + ' of ' + GP_ROUNDS + ' · ' + tn, columns: ['time', 'points', 'total'], primaryLabel: last ? 'Final Standings' : 'Next Race', secondaryLabel: 'Quit' };
  } else if (kind === 'online') {
    o = { title: 'Results', subtitle: tn + ' · Online', columns: ['time', 'best'], primaryLabel: net.isHost ? 'Back to Lobby' : null, secondaryLabel: 'Leave' };
  } else {
    o = { title: 'Results', subtitle: tn + ' · ' + race.laps + ' laps', columns: ['time', 'best'], primaryLabel: 'Race Again', secondaryLabel: 'Menu' };
  }
  o.rows = rows;
  o.badge = play.newRecord ? 'New Record' : null;
  o.replay = !!(replay && replay.frames.length > RP_HZ * 3);
  o.waiting = online && order.some(k => !k.finished && !k.gone);
  lastResults = o;
  ui.showResults(o);
}

function showStandings() {
  const ids = Object.keys(gp.totals).sort((a, b) => gp.totals[b] - gp.totals[a]);
  const rows = ids.map((id, i) => {
    const e = gp.roster.find(q => q.id === id);
    return { pos: i + 1, name: e.name, color: e.color, isYou: id === 'p0', timeMs: null, bestLapMs: null, points: null, total: gp.totals[id] };
  });
  const you = rows.find(r => r.isYou);
  play.standings = true;
  ui.showResults({ title: 'Final Standings', subtitle: you ? 'You placed ' + you.pos + (['st', 'nd', 'rd'][you.pos - 1] || 'th') : '', columns: ['total'], rows, badge: you && you.pos === 1 ? 'Champion' : null, primaryLabel: 'Play Again', secondaryLabel: 'Menu', waiting: false });
}

function resultsAction(primary) {
  if (!play) { toMenu(); return; }
  const kind = play.kind;
  if (kind === 'online') {
    if (primary && net.isHost) { net.sendEvent('lobby', {}); net.setLocked(false); endRace(); showLobby(); }
    else if (!primary) { leaveRoom(); toMenu(); }
    return;
  }
  if (!primary && kind === 'test' && studio) { endRace(); play = null; openStudio(studio.editId ? studio.def : null); return; }
  if (!primary) { gp = null; toMenu(); return; }
  if (kind === 'gp') {
    if (play.standings) { startGP(gp.start); return; }
    if (gp.round >= GP_ROUNDS - 1) { showStandings(); return; }
    gp.round++;
    launch({ t: gpTrack(gp.round), m: mirror, r: gp.roster, laps: play.laps, diff: settings.difficulty });
    return;
  }
  restart();
}

// ---------- frame ----------
const hud = { mode: 'race' };
const dots = [];
let ghostDot = { x: 0, z: 0, color: '#ffffff', you: false, ghost: true };

function ghostAt(t) {
  const f = ghostRun.f, n = f.length / 4;
  const i = t * 10, a = Math.floor(i);
  if (a >= n - 1) return null;
  const u = i - a, p = a * 4, q = p + 4;
  let dh = f[q + 2] - f[p + 2];
  if (dh > Math.PI) dh -= Math.PI * 2; else if (dh < -Math.PI) dh += Math.PI * 2;
  return { x: f[p] + (f[q] - f[p]) * u, z: f[p + 1] + (f[q + 1] - f[p + 1]) * u, h: f[p + 2] + dh * u, d: f[p + 3] + (f[q + 3] - f[p + 3]) * u };
}

function frameRace(dt, forced) {
  const me = race.local;
  if (!(paused && !online)) {
    const inp = forced || input.read(settings, dt);
    if (!calibrated && race.countT < 1.2) { calibrated = true; input.calibrate(); }
    race.step(dt, inp);
    if (!race) return;
    recordReplay(dt);
    if (online) {
      sendT += dt;
      if (sendT > 1 / 15) { sendT = 0; net.sendState(race.snapshot()); }
    }
    if (ghostRec && race.state === 'run' && !me.finished) {
      recT += dt;
      while (recT >= 0.1 && ghostRec.length < 4 * 10 * 900) {
        recT -= 0.1;
        ghostRec.push(Math.round(me.x * 10) / 10, Math.round(me.z * 10) / 10, Math.round(me.h * 1000) / 1000, Math.round(me.dist * 10) / 10);
      }
    }
  }
  if (!race) return;
  R.update(race, me, dt);
  let gpos = null;
  if (ghostRun) {
    gpos = race.state === 'run' ? ghostAt(race.time) : ghostAt(0);
    R.updateGhost(gpos ? gpos.x : 0, gpos ? gpos.z : 0, gpos ? gpos.h : 0, !!gpos, gpos ? track.yAt(gpos.d) : 0);
  }
  if (!me) return;
  if (me.rollT > 0) { rollTick -= dt; if (rollTick <= 0) { rollTick = 0.085; audio.sfx('item_roulette'); } }
  audio.setEngine({
    active: !paused && !resultsShown, speed01: Math.abs(me.speed) / C.MAX,
    boost: me.boostT > 0, drifting: me.drifting, offroad: me.offroad && me.speed > 8,
  });
  if (resultsShown) {
    if (online) { resultsT += dt; if (resultsT > 1) { resultsT = 0; showResults(); } }
    return;
  }
  let total = 0;
  dots.length = 0;
  for (const k of race.karts) {
    if (k.gone) continue;
    total++;
    dots.push({ x: k.x, z: k.z, color: k.color, you: k === me, ghost: false });
  }
  if (gpos) { ghostDot.x = gpos.x; ghostDot.z = gpos.z; dots.push(ghostDot); }
  // delta vs ghost: ghost time at the distance we have covered
  let delta = null;
  if (ghostRun && race.state === 'run' && me.dist > 0) {
    const f = ghostRun.f, n = f.length / 4;
    while (ghostPtr < n - 1 && f[ghostPtr * 4 + 3] < me.dist) ghostPtr++;
    if (ghostPtr < n - 1) delta = Math.round((race.time - ghostPtr / 10) * 1000);
  }
  hud.mode = play.kind === 'trial' || play.kind === 'daily' ? 'trial' : play.kind === 'gp' ? 'gp' : play.kind === 'ko' ? 'ko' : 'race';
  hud.mirror = track.mirror;
  if (race.ko) {
    hud.alive = total;
    // in danger: last among the survivors, so you'd be the one knocked out at the line
    const was = hud.danger;
    hud.danger = race.state === 'run' && !me.finished && total > 1 && me.pos === total;
    if (hud.danger && !was && me.lap >= 0) audio.sfx('ko_warn');
  } else { hud.alive = 0; hud.danger = false; }
  hud.speed = Math.round(Math.abs(me.speed) * C.KMH);
  hud.lap = Math.min(race.laps, me.lap + 1); hud.laps = race.laps;
  hud.pos = me.pos; hud.total = total;
  hud.finished = me.finished;
  hud.timeMs = Math.round((me.finished ? me.finishTime : race.time) * 1000);
  hud.item = me.item; hud.itemCount = me.item ? Math.max(1, me.itemN) : 0; hud.rolling = me.rollT > 0;
  hud.charge = me.drifting ? Math.min(1, me.charge / C.TIER[2]) : 0;
  hud.tier = me.tier; hud.boosting = me.boostT > 0;
  hud.wrongWay = me.wrongWay; hud.slip = me.slip; hud.shield = me.shield > 0;
  hud.deltaMs = delta;
  hud.steer = me.steer;
  ui.setHud(hud);
  ui.updateMinimap(dots);
  if (coachActive() && race.state === 'run' && !me.finished && !paused) coachTick(me, dt);
}

// Contextual tips: drift into corners, use items. Cheap checks, rate-limited.
function coachTick(me, dt) {
  tipCd -= dt;
  if (tipCd > 0) return;
  if (me.item && me.rollT <= 0 && !coach.item && play.kind !== 'trial') {
    coach.item = true; saveCoach();
    ui.toast(ui.isTouch ? 'Tap the item icon to use it' : 'Press Shift or E to use your item', 'info');
    tipCd = 6; return;
  }
  if (tipsThisRace >= 2 || me.drifting || me.speed < C.MAX * 0.55) return;
  const tr = track;
  let c = 0;
  for (let q = 10; q < 34; q += 3) c = Math.max(c, Math.abs(tr.curv[(me.idx + q) % tr.n]));
  if (c > 0.013) {
    tipsThisRace++; tipCd = 12;
    ui.toast(ui.isTouch ? 'Corner ahead — hold Drift and steer in' : 'Corner ahead — hold Space and steer in', 'info');
  }
}

let last = 0;
function frame(t) {
  requestAnimationFrame(frame);
  const raw = (t - last) / 1000;
  const dt = Math.min(0.05, Math.max(0.001, raw));
  last = t;
  if (mode === 'race' || mode === 'replay') adaptResolution(raw);
  try {
    if (mode === 'replay' && rp) frameReplay(dt);
    else if (mode === 'race' && race) frameRace(dt);
    else R.orbit(dt);
    R.render();
  } catch (e) {
    console.error(e);
  }
}

async function boot() {
  ui.show('loading');
  applySettings(ui.getSettings());
  R = await createRenderer(canvas, settings.quality);
  if (ui.setCrafts) ui.setCrafts(CRAFTS.map(c => ({ id: c.id, name: c.name, sub: c.sub, stats: c.stats })));
  mirror = ui.getMirror ? !!ui.getMirror() : false;
  // shared course link: #c=<code> → add it to "my courses" and select it
  let start = 0, shared = null;
  const m = location.hash.match(/[#&]c=([A-Za-z0-9_-]+)/);
  if (m) {
    shared = decodeDef(m[1]);
    if (shared) {
      const key = defKey(shared);
      let i = customs.findIndex(d => defKey(d) === key);
      if (i < 0) { shared.id = 's' + Date.now().toString(36); customs.push(shared); saveCustoms(); i = customs.length - 1; }
      start = TRACKS.length + i;
    }
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* ignore */ }
  }
  setTrack(start);
  refreshTracks();
  ui.show('title');
  if (m) later(() => ui.toast(shared ? 'Shared course added: ' + shared.name : 'That course link is invalid', shared ? 'good' : 'bad'), 600);
  const unlock = () => { audio.unlock(); if (mode === 'menu') audio.setMusic('menu'); window.removeEventListener('pointerdown', unlock); };
  window.addEventListener('pointerdown', unlock);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && mode === 'race' && !online && !resultsShown) setPaused(true);
    if (!document.hidden && wantWake) acquireWake();   // the lock is dropped whenever the page is hidden
  });
  window.__voltline = { get race() { return race; }, get R() { return R; }, get play() { return play; }, get gp() { return gp; }, ui, net, input, fmt,
    // debug/test hook: advance one game frame with injected input (no rendering)
    tick(dt, inp) { if (mode === 'race' && race) frameRace(dt, inp); },
    get replay() { return replay; }, get rp() { return rp; }, startReplay, get mode() { return mode; }, get track() { return track; }, get customs() { return customs; } };
  requestAnimationFrame(frame);
}
boot().catch(e => { console.error(e); root.insertAdjacentHTML('beforeend', '<p style="color:#fff;padding:20px;font-family:system-ui">Failed to start: ' + String(e && e.message) + '</p>'); });
