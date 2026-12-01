// ===== Home Gym Coach: screens and storage =====
const KEY = 'homegym-coach-v1';
const TYPE_LABEL = { upper: 'Upper', lower: 'Lower', full: 'Full + bag' };
const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const PAIN_AREAS = ['Shoulder', 'Elbow / wrist', 'Lower back', 'Hip', 'Knee', 'Other'];

function defaultState() {
  return {
    v: 1,
    settings: { bar: 15, platesPerSide: { 20: 1, 15: 1, 10: 2, 5: 1, 2: 1, 1: 1 }, dumbbells: [2, 3, 8, 12, 20], mtDays: [1, 3, 4], perWeek: 2, sessionTime: '12:30', notify: false },
    sessions: [],
    weeks: {}, // week start date -> planned lifting weekdays
    active: null,
  };
}
function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && s.v) { const d = defaultState(); return { ...d, ...s, settings: { ...d.settings, ...s.settings } }; }
  } catch (e) { /* fall through */ }
  return defaultState();
}
let state = load();
function save() { localStorage.setItem(KEY, JSON.stringify(state)); }
function sortSessions() { state.sessions.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : (a.savedAt || 0) - (b.savedAt || 0)); }
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
if (navigator.storage && navigator.storage.persist) navigator.storage.persist();

// Screen state that doesn't need saving
let ui = { modal: null, flash: null, histTab: 'sessions', logDate: null, logRating: null, logPain: [], logInputs: {}, weekPick: null, editWeek: false, chartSel: null };

// ===== Small helpers =====
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtTime = sec => { sec = Math.max(0, Math.ceil(sec)); return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'); };
const niceDate = s => parseYmd(s).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
const videoUrl = ex => 'https://www.youtube.com/results?search_query=' + encodeURIComponent(ex.video);

function weightText(exId, w) {
  const ex = EXERCISES[exId];
  if (ex.kind === 'bag') return '';
  if (ex.kind === 'bodyweight') return 'bodyweight';
  if (ex.kind === 'landmine') return w === 0 ? 'bar only' : w + ' kg on the end';
  if (ex.kind === 'dumbbell') return w + ' kg';
  return w + ' kg';
}
function plateText(exId, w) {
  if (EXERCISES[exId].kind !== 'barbell') return '';
  if (w === state.settings.bar) return 'Empty bar';
  const p = platesPerSide(w, state.settings);
  return p ? 'Each side: ' + p.join(' + ') : 'Can\'t load evenly';
}
function targetText(it) {
  const ex = EXERCISES[it.ex];
  if (ex.kind === 'bag') return it.sets + ' rounds × ' + it.hi + ' s';
  return it.sets + ' × ' + it.lo + '–' + it.hi + (ex.perSide ? ' each side' : '') + ' @ ' + weightText(it.ex, it.weight);
}
// The one bar moves between pair 1 and pair 2 when they use it differently
function barMoveText(items) {
  const a = items.find(i => i.group === 'A' && usesBar(i.ex)), b = items.find(i => i.group === 'B' && usesBar(i.ex));
  if (!a || !b) return '';
  const ka = EXERCISES[a.ex].kind, kb = EXERCISES[b.ex].kind;
  if (ka === 'barbell' && kb === 'landmine') return 'move the bar to the landmine';
  if (b.ex === 'hip_thrust') return 'take the bar out of the rack for hip thrusts';
  return '';
}
const CHANGE_BADGE = { up: ['▲', 'up'], down: ['▼', 'down'], hold: ['=', 'hold'], new: ['NEW', 'new'], reset: ['↺', 'down'], deload: ['DL', 'down'] };

// ===== Sound + screen awake =====
let actx = null, wakeLock = null;
function ensureAudio() {
  try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume(); } catch (e) { }
}
function beep(n = 2) {
  if (navigator.vibrate) navigator.vibrate(300);
  if (!actx) return;
  for (let i = 0; i < n; i++) {
    const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime + i * 0.3;
    o.frequency.value = 880; o.connect(g); g.connect(actx.destination);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
    o.start(t); o.stop(t + 0.27);
  }
}
async function keepAwake() {
  try { if ('wakeLock' in navigator && !wakeLock) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); } } catch (e) { }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { if (state.active) keepAwake(); tick(); } });

// ===== Router =====
function view() { return (location.hash.replace(/^#\/?/, '') || 'today').split('/'); }
function go(hash) { if (location.hash === hash) render(); else location.hash = hash; }
window.addEventListener('hashchange', render);

function render() {
  const [v, arg] = view();
  const app = document.getElementById('app');
  let html;
  if (v === 'session') html = state.active ? viewSession() : viewToday();
  else if (v === 'finish') html = state.active ? viewFinish() : viewToday();
  else if (v === 'log') html = viewLog();
  else if (v === 'history') html = viewHistory();
  else if (v === 'ex') html = viewExercise(arg);
  else if (v === 'data') html = viewData();
  else html = viewToday();
  const inSession = (v === 'session' || v === 'finish') && state.active;
  app.innerHTML = html + (inSession ? '' : navBar(v)) + (ui.modal ? modalHtml(ui.modal) : '') + (ui.flash ? '<div class="toast">' + esc(ui.flash) + '</div>' : '');
  if (ui.flash) { const f = ui.flash; setTimeout(() => { if (ui.flash === f) { ui.flash = null; const t = document.querySelector('.toast'); if (t) t.remove(); } }, 3500); }
  tick();
}
function navBar(v) {
  const b = (h, label, key) => '<a href="#/' + h + '" class="' + (v === key ? 'on' : '') + '">' + label + '</a>';
  return '<nav class="nav">' + b('today', 'Today', 'today') + b('history', 'History', 'history') + b('data', 'Data', 'data') + '</nav>';
}
function modalHtml(exId) {
  const ex = EXERCISES[exId];
  return '<div class="modal" data-act="closeModal"><div class="sheet" data-stop>' +
    '<h2>' + esc(ex.name) + '</h2><p class="muted">' + esc(ex.muscles) + '</p>' + figureHtml(exId) +
    '<ul class="cues">' + ex.cues.map(c => '<li>' + esc(c) + '</li>').join('') + '</ul>' +
    '<a class="btn" href="' + videoUrl(ex) + '" target="_blank" rel="noopener">▶ Watch a demo video</a>' +
    '<button class="btn ghost" data-act="closeModal">Close</button></div></div>';
}

// ===== Today =====
function viewToday() {
  const date = todayStr();
  const doneToday = state.sessions.some(s => s.date === date);
  const plan = planSession(state, date, { includeSameDay: doneToday });
  const thisWeek = state.sessions.filter(s => weekStart(s.date) === weekStart(date)).length;
  const goal = state.settings.perWeek, wd = weekday(date);
  const streak = weeklyStreak(state, date);
  let h = '<header class="top"><div><div class="muted">' + niceDate(date) + '</div><h1>Today</h1></div>' +
    '<div class="stats"><div><b>' + thisWeek + '/' + goal + '</b><span>this week</span></div><div><b>' + streak + '</b><span>week streak</span></div></div></header>';

  if (state.active) h += '<div class="card hi"><b>Session in progress</b><button class="btn primary" data-act="resume">Resume session</button></div>';
  if (thisWeek < goal && (wd >= 4 || wd === 0))
    h += '<div class="card nudge">' + (thisWeek === 0 ? 'No workouts yet this week.' : 'One workout so far this week.') + ' A 25-minute session today keeps your streak going.</div>';
  if (!state.active) h += weekPlannerHtml(date);
  if (isMtDay(state, date)) h += '<div class="card mt">🥊 Muay Thai today, so this is a lighter session.</div>';
  if (doneToday) h += '<div class="card done">✓ Trained today. Nice work. Below is your next session.</div>';

  h += '<h2>' + (doneToday ? 'Next session: ' : 'Today\'s session: ') + TYPE_LABEL[plan.type] + (plan.deload ? ' (deload)' : plan.light ? ' (light)' : '') + '</h2>';
  if (!plan.deload && plan.buildWeek) h += '<p class="muted small">Build week ' + Math.min(plan.buildWeek, RULES.deloadAfterBuildWeeks) + ' of ' + RULES.deloadAfterBuildWeeks + ' before a deload week</p>';
  plan.notes.forEach(n => { h += '<div class="note">' + esc(n) + '</div>'; });

  h += '<div class="plan">' + planItemsHtml(plan) + '</div>';
  const total = RULES.warmupSec + plan.estSec + RULES.cooldownSec;
  h += '<p class="muted small center">About ' + Math.round(total / 60) + ' min: ' + RULES.warmupSec / 60 + ' warm-up, ' + Math.round(plan.estSec / 60) + ' strength, ' + RULES.cooldownSec / 60 + ' cool-down</p>';
  if (!state.active) h += '<button class="btn primary big" data-act="start">Start session</button>';
  h += '<button class="btn ghost" data-act="goLog">Log a past workout</button>';
  return '<main>' + h + '</main>';
}
function planItemsHtml(plan) {
  let h = '', g = null;
  plan.items.forEach(it => {
    if (it.group !== g) {
      g = it.group;
      const move = g === 'B' ? barMoveText(plan.items) : '';
      h += '<div class="group">' + (g === 'A' ? 'Pair 1: alternate sets' : EXERCISES[it.ex].kind === 'bag' ? 'Finisher' : 'Pair 2: alternate sets') + (move ? ' · ' + move : '') + '</div>';
    }
    const ex = EXERCISES[it.ex], [sym, cls] = CHANGE_BADGE[it.change] || CHANGE_BADGE.hold;
    h += '<div class="item" data-act="info" data-ex="' + it.ex + '"><div class="row"><b>' + esc(ex.name) + '</b><span class="badge ' + cls + '">' + sym + '</span></div>' +
      '<div>' + esc(targetText(it)) + (it.tempo ? ' · slow 3 s lowering' : '') + '</div>' +
      (plateText(it.ex, it.weight) ? '<div class="muted small">' + plateText(it.ex, it.weight) + '</div>' : '') +
      '<div class="muted small">' + esc(it.reason) + (it.trimmed ? ' (sets trimmed to fit 25 min)' : '') + '</div></div>';
  });
  return h;
}

// ===== Live session =====
function startSession() {
  const date = todayStr();
  const doneToday = state.sessions.some(s => s.date === date);
  const plan = planSession(state, date, { includeSameDay: doneToday });
  state.active = { id: uid(), date, plan, queue: buildQueue(plan.items), idx: 0, logs: [], phase: 'warmup',
    phaseEnd: Date.now() + RULES.warmupSec * 1000, rest: null, round: null, draft: null, dropped: 0, finish: null, cooldownBeeped: false };
  initDraft(); save(); keepAwake(); go('#/session');
}
function curSlot() { const a = state.active; return a.queue[a.idx]; }
function initDraft() {
  const a = state.active, slot = curSlot();
  if (!slot) { a.draft = null; return; }
  const it = a.plan.items[slot.i];
  const prev = [...a.logs].reverse().find(l => l.ex === it.ex);
  a.draft = { weight: prev ? prev.weight : it.weight, reps: prev && EXERCISES[it.ex].kind !== 'bag' ? prev.reps : it.hi };
}
function toStrength() { const a = state.active; a.phase = 'strength'; a.phaseEnd = Date.now() + RULES.strengthSec * 1000; save(); beep(2); render(); }
function toCooldown() { const a = state.active; if (a.phase === 'strength') a.overSec = Math.max(0, Math.round((Date.now() - a.phaseEnd) / 1000)); a.phase = 'cooldown'; a.phaseEnd = Date.now() + RULES.cooldownSec * 1000; a.rest = null; a.round = null; save(); beep(3); render(); }

function logCurrent(reps) {
  const a = state.active, slot = curSlot(), it = a.plan.items[slot.i];
  a.logs.push({ ex: it.ex, set: slot.set, weight: EXERCISES[it.ex].kind === 'bag' ? 0 : a.draft.weight, reps });
  a.round = null;
  advance();
}
function advance() {
  const a = state.active, items = a.plan.items, now = Date.now();
  const prevSlot = a.queue[a.idx];
  a.idx++;
  // Every planned set stays: if time runs out you just keep going (the clock shows how far over you are).
  if (a.idx >= a.queue.length) { toCooldown(); return; }
  const gap = gapSeconds(items, prevSlot, a.queue[a.idx]);
  a.rest = { end: now + gap * 1000, sec: gap };
  initDraft(); save(); render();
}

function viewSession() {
  const a = state.active;
  if (a.phase === 'warmup') return phaseView('Warm-up', warmupMoves(EXERCISES[a.plan.items[0].ex].name), RULES.warmupSec, '<button class="btn primary big" data-act="toStrength">Start strength now</button>');
  if (a.phase === 'cooldown') return phaseView('Cool-down', COOLDOWN_MOVES, RULES.cooldownSec, '<button class="btn primary big" data-act="toFinish">Finish and rate</button>');

  const slot = curSlot(), it = a.plan.items[slot.i], ex = EXERCISES[it.ex];
  let h = '<div class="sbar"><span>Strength</span><b data-timer="phase">' + fmtTime((a.phaseEnd - Date.now()) / 1000) + '</b><span>set ' + (a.idx + 1) + '/' + a.queue.length + '</span></div>';
  h += '<div class="over hidden" data-over>Over time: keep going, finish your sets</div>';

  if (a.rest && a.rest.end > Date.now()) {
    h += '<div class="rest"><div class="muted">Rest</div><div class="bigtime" data-timer="rest">' + fmtTime((a.rest.end - Date.now()) / 1000) + '</div>' +
      (a.idx > 0 && a.plan.items[a.queue[a.idx - 1].i].group !== it.group && barMoveText(a.plan.items) ? '<div class="note">🔧 ' + esc(barMoveText(a.plan.items).replace(/^./, c => c.toUpperCase())) + '</div>' : '') +
      '<div class="upnext">Next: <b>' + esc(ex.name) + '</b><br>' + (ex.kind === 'bag' ? 'Round ' + slot.set + ' · ' + it.hi + ' s' : 'Set ' + slot.set + ' of ' + it.sets + ' · ' + esc(weightText(it.ex, a.draft.weight))) +
      (plateText(it.ex, a.draft.weight) ? '<br><span class="muted">' + plateText(it.ex, a.draft.weight) + '</span>' : '') + '</div>' +
      '<button class="btn" data-act="info" data-ex="' + it.ex + '">📖 How to do ' + esc(ex.name.toLowerCase()) + '</button>' +
      '<button class="btn big" data-act="skipRest">Skip rest</button></div>';
    return '<main class="session">' + h + sessionFooter() + '</main>';
  }

  h += '<div class="setcard"><div class="row"><h2>' + esc(ex.name) + '</h2><button class="howto" data-act="info" data-ex="' + it.ex + '">📖 How to</button></div>' +
    '<div data-act="info" data-ex="' + it.ex + '">' + figureHtml(it.ex, true) + '</div>';
  if (ex.kind === 'bag') {
    h += '<div class="muted">Round ' + slot.set + ' of ' + it.sets + ' · ' + it.hi + ' seconds</div>';
    if (a.round) {
      h += '<div class="bigtime" data-timer="round">' + fmtTime((a.round.end - Date.now()) / 1000) + '</div><button class="btn primary big" data-act="endRound">Done</button>';
    } else h += '<p>' + esc(ex.cues[1]) + '</p><button class="btn primary big" data-act="startRound">Start round</button>';
  } else {
    const isMain = ex.role === 'main';
    h += '<div class="muted">Set ' + slot.set + ' of ' + it.sets + ' · target ' + it.lo + '–' + it.hi + ' reps' + (ex.perSide ? ' each side' : '') + '</div>';
    h += '<div class="tip">' + (isMain ? 'Lift explosively. Stop with 1–2 good reps left. Never to failure.' : it.tempo ? 'Slow 3-second lowering on every rep.' : 'Leave 1–2 reps in the tank.') + '</div>';
    if (ex.kind !== 'bodyweight') h += '<div class="stepper"><button data-act="w" data-d="-1">−</button><div><b>' + esc(weightText(it.ex, a.draft.weight)) + '</b><span>' + (plateText(it.ex, a.draft.weight) || 'weight') + '</span></div><button data-act="w" data-d="1">+</button></div>';
    h += '<div class="stepper"><button data-act="r" data-d="-1">−</button><div><b>' + a.draft.reps + '</b><span>reps</span></div><button data-act="r" data-d="1">+</button></div>';
    h += '<button class="btn primary big" data-act="logSet">Done ✓</button>';
  }
  const nxt = a.queue[a.idx + 1];
  if (nxt) { const ni = a.plan.items[nxt.i]; h += '<div class="muted small center">Then: ' + esc(EXERCISES[ni.ex].name) + (EXERCISES[ni.ex].kind === 'bag' ? '' : ' · ' + esc(weightText(ni.ex, ni.weight))) + '</div>'; }
  h += '<button class="btn ghost" data-act="skipSet">Skip this set</button></div>';
  return '<main class="session">' + h + sessionFooter() + '</main>';
}
function sessionFooter() {
  return '<div class="footer-btns"><button class="btn ghost small" data-act="toCooldown">End strength early</button><button class="btn ghost small" data-act="quit">Quit</button></div>';
}
function phaseView(title, moves, total, button) {
  const a = state.active;
  const per = total / moves.length;
  return '<main class="session"><div class="sbar"><span>' + title + '</span><b data-timer="phase">' + fmtTime((a.phaseEnd - Date.now()) / 1000) + '</b><span></span></div>' +
    '<ol class="moves" data-per="' + per + '" data-total="' + total + '">' + moves.map((m, i) => '<li data-move="' + i + '">' + esc(m) + '</li>').join('') + '</ol>' +
    button + (title === 'Warm-up' ? '<p class="muted small center">Strength starts automatically when the timer ends.</p>' : '') + sessionFooter() + '</main>';
}

// Timer loop: updates numbers in place and handles phase changes
function tick() {
  const a = state.active, [v] = view();
  if (!a || v !== 'session') return;
  const now = Date.now();
  if (a.phase === 'warmup' && now >= a.phaseEnd) { toStrength(); return; }
  if (a.phase === 'strength' && a.rest && now >= a.rest.end) { a.rest = null; save(); beep(2); render(); return; }
  if (a.phase === 'strength' && a.round && now >= a.round.end) { beep(3); logCurrent(Math.round((a.round.end - a.round.start) / 1000)); return; }
  if (a.phase === 'cooldown' && now >= a.phaseEnd && !a.cooldownBeeped) { a.cooldownBeeped = true; save(); beep(3); }
  const set = (sel, sec) => { const el = document.querySelector(sel); if (el) el.textContent = fmtTime(sec); };
  set('[data-timer="phase"]', (a.phaseEnd - now) / 1000);
  const overtime = a.phase === 'strength' && now >= a.phaseEnd;
  if (overtime) {
    const el = document.querySelector('[data-timer="phase"]');
    if (el) { el.textContent = '+' + fmtTime((now - a.phaseEnd) / 1000); el.classList.add('overtime'); }
    if (!a.overBeeped) { a.overBeeped = true; save(); beep(3); }
  }
  if (a.rest) set('[data-timer="rest"]', (a.rest.end - now) / 1000);
  if (a.round) set('[data-timer="round"]', (a.round.end - now) / 1000);
  const over = document.querySelector('[data-over]');
  if (over) over.classList.toggle('hidden', !overtime);
  const list = document.querySelector('.moves');
  if (list) {
    const elapsed = Number(list.dataset.total) - (a.phaseEnd - now) / 1000;
    const cur = Math.min(Math.floor(elapsed / Number(list.dataset.per)), list.children.length - 1);
    [...list.children].forEach((li, i) => { li.className = i < cur ? 'past' : i === cur ? 'now' : ''; });
  }
}
setInterval(tick, 250);

// ===== Finish and rate =====
function viewFinish() {
  const a = state.active;
  a.finish = a.finish || { rating: null, pain: [], note: '', date: a.date };
  const f = a.finish;
  let h = '<h1>How hard was it?</h1><p class="muted">1 = very easy, 10 = maximal effort</p>' + ratingGrid(f.rating, 'rate');
  h += '<h2>Any soreness or pain?</h2>' + painChips(f.pain, 'pain');
  h += '<label class="field">Notes (optional)<textarea data-field="note" rows="2">' + esc(f.note) + '</textarea></label>';
  h += '<label class="field">Date<input type="date" data-field="date" value="' + f.date + '" max="' + todayStr() + '"></label>';
  h += '<p class="muted small">' + a.logs.length + ' sets logged' + (a.dropped ? ', ' + a.dropped + ' skipped' : '') + '.' +
    (a.overSec ? ' Strength ran ' + fmtTime(a.overSec) + ' over time.' : ' Finished on time. 👏') + '</p>';
  h += '<button class="btn primary big" data-act="saveSession"' + (f.rating ? '' : ' disabled') + '>Save workout</button>';
  h += '<button class="btn ghost" data-act="backToSession">Back</button>';
  return '<main>' + h + '</main>';
}
function ratingGrid(sel, act) {
  return '<div class="rating">' + Array.from({ length: 10 }, (_, i) => i + 1).map(n => '<button class="' + (sel === n ? 'on' : '') + (n >= 9 ? ' hard' : '') + '" data-act="' + act + '" data-n="' + n + '">' + n + '</button>').join('') + '</div>';
}
function painChips(sel, act) {
  return '<div class="chips wrap">' + PAIN_AREAS.map(p => '<button class="chip ' + (sel.includes(p) ? 'on warn' : '') + '" data-act="' + act + '" data-p="' + esc(p) + '">' + esc(p) + '</button>').join('') + '</div>' +
    (sel.length ? '<div class="note warn">Pain flagged: next session won\'t increase anything. If pain is sharp or lasts more than a few days, see a physio.</div>' : '');
}
function cleanItems(items) { return items.map(({ prior, ...rest }) => rest); }
function saveActive() {
  const a = state.active, f = a.finish;
  state.sessions.push({ id: a.id, date: f.date || a.date, type: a.plan.type, light: a.plan.light, deload: a.plan.deload, returnFromBreak: a.plan.returnFromBreak,
    items: cleanItems(a.plan.items), sets: a.logs, rating: f.rating, pain: f.pain, note: f.note, overSec: a.overSec || 0, savedAt: Date.now() });
  sortSessions();
  state.active = null;
  if (wakeLock) { wakeLock.release(); wakeLock = null; }
  save(); ui.flash = 'Workout saved 💪'; go('#/today');
}

// ===== Log a past workout =====
// Typed values survive re-draws (e.g. tapping a rating) until the date or type changes
function snapshotLogInputs() {
  document.querySelectorAll('[data-lw],[data-lr],[data-field="logNote"]').forEach(i => { ui.logInputs[i.dataset.lw ? 'w' + i.dataset.lw : i.dataset.lr ? 'r' + i.dataset.lr : 'note'] = i.value; });
}
const logVal = (k, def) => ui.logInputs[k] !== undefined ? ui.logInputs[k] : def;
function viewLog() {
  const date = ui.logDate || addDays(todayStr(), -1);
  const plan = planSession(state, date);
  let h = '<h1>Log a past workout</h1>';
  h += '<label class="field">Date<input type="date" data-field="logDate" value="' + date + '" max="' + todayStr() + '"></label>';
  h += '<h2>' + TYPE_LABEL[plan.type] + (plan.deload ? ' (deload)' : plan.light ? ' (light)' : '') + '</h2>';
  h += '<p class="muted small">Filled in with what the coach would have planned. Change anything, and clear the reps on sets you didn\'t do.</p>';
  plan.items.forEach((it, i) => {
    const ex = EXERCISES[it.ex], bag = ex.kind === 'bag' || ex.kind === 'bodyweight'; // no weight column
    const unit = ex.kind === 'bag' ? 'seconds' : 'reps';
    h += '<div class="card"><b>' + esc(ex.name) + '</b><div class="muted small">' + esc(targetText(it)) + '</div><table class="logtable"><tr><th>Set</th>' + (bag ? '' : '<th>' + (ex.kind === 'landmine' ? 'kg on end' : 'kg') + '</th>') + '<th>' + unit + '</th></tr>';
    for (let s = 1; s <= it.sets; s++) h += '<tr><td>' + s + '</td>' + (bag ? '' : '<td><input inputmode="decimal" data-lw="' + i + '-' + s + '" value="' + esc(logVal('w' + i + '-' + s, it.weight)) + '"></td>') + '<td><input inputmode="numeric" data-lr="' + i + '-' + s + '" value="' + esc(logVal('r' + i + '-' + s, it.hi)) + '"></td></tr>';
    h += '</table></div>';
  });
  h += '<h2>How hard was it?</h2>' + ratingGrid(ui.logRating, 'logRate');
  h += '<h2>Any soreness or pain?</h2>' + painChips(ui.logPain, 'logPain');
  h += '<label class="field">Notes (optional)<textarea data-field="logNote" rows="2">' + esc(logVal('note', '')) + '</textarea></label>';
  h += '<button class="btn primary big" data-act="saveLog"' + (ui.logRating ? '' : ' disabled') + '>Save workout</button>';
  return '<main>' + h + '</main>';
}
function saveLog() {
  const date = ui.logDate || addDays(todayStr(), -1);
  const plan = planSession(state, date);
  const sets = [];
  plan.items.forEach((it, i) => {
    for (let s = 1; s <= it.sets; s++) {
      const r = Number((document.querySelector('[data-lr="' + i + '-' + s + '"]') || {}).value);
      const wEl = document.querySelector('[data-lw="' + i + '-' + s + '"]');
      if (r > 0) sets.push({ ex: it.ex, set: s, weight: wEl ? Number(wEl.value) || 0 : 0, reps: r });
    }
  });
  if (!sets.length) { ui.flash = 'Add reps for at least one set'; render(); return; }
  const note = (document.querySelector('[data-field="logNote"]') || {}).value || '';
  state.sessions.push({ id: uid(), date, type: plan.type, light: plan.light, deload: plan.deload, returnFromBreak: plan.returnFromBreak,
    items: cleanItems(plan.items), sets, rating: ui.logRating, pain: ui.logPain, note, savedAt: Date.now(), loggedLater: true });
  sortSessions(); save();
  Object.assign(ui, { logDate: null, logRating: null, logPain: [], logInputs: {}, flash: 'Workout logged for ' + niceDate(date) });
  go('#/history');
}

// ===== History =====
function setsSummary(s) {
  const by = [];
  (s.sets || []).forEach(x => {
    let g = by.find(b => b.ex === x.ex && b.weight === x.weight);
    if (!g) { g = { ex: x.ex, weight: x.weight, reps: [] }; by.push(g); }
    g.reps.push(x.reps);
  });
  return by.map(g => '<div><span class="muted">' + esc(EXERCISES[g.ex] ? EXERCISES[g.ex].name : g.ex) + '</span> ' +
    (EXERCISES[g.ex] && EXERCISES[g.ex].kind === 'bag' ? g.reps.map(r => r + 's').join(', ') : esc(weightText(g.ex, g.weight)) + ': ' + g.reps.join(', ')) + '</div>').join('');
}
function viewHistory() {
  let h = '<h1>History</h1><div class="chips"><button class="chip ' + (ui.histTab === 'sessions' ? 'on' : '') + '" data-act="histTab" data-t="sessions">Sessions</button>' +
    '<button class="chip ' + (ui.histTab === 'exercises' ? 'on' : '') + '" data-act="histTab" data-t="exercises">Exercises</button></div>';
  if (!state.sessions.length) return '<main>' + h + '<p class="muted">No workouts yet. Your first one will show up here.</p></main>';
  if (ui.histTab === 'sessions') {
    [...state.sessions].reverse().forEach(s => {
      h += '<div class="card"><div class="row"><b>' + niceDate(s.date) + ' · ' + TYPE_LABEL[s.type] + '</b><span class="badge ' + (s.rating >= 9 ? 'down' : 'hold') + '">' + s.rating + '/10</span></div>' +
        '<div class="muted small">' + [s.light && 'Light', s.deload && 'Deload', s.returnFromBreak && 'Return', s.loggedLater && 'Logged later', s.overSec && fmtTime(s.overSec) + ' over time', s.pain && s.pain.length && 'Pain: ' + s.pain.join(', ')].filter(Boolean).join(' · ') + '</div>' +
        setsSummary(s) + (s.note ? '<div class="muted small">“' + esc(s.note) + '”</div>' : '') +
        '<button class="link" data-act="delSession" data-id="' + s.id + '">Delete</button></div>';
    });
  } else {
    const ids = Object.keys(EXERCISES).filter(id => state.sessions.some(s => (s.sets || []).some(x => x.ex === id)));
    ids.forEach(id => {
      const sets = state.sessions.flatMap(s => (s.sets || []).filter(x => x.ex === id));
      const best = Math.max(...sets.map(x => x.weight));
      h += '<a class="item" href="#/ex/' + id + '"><div class="row"><b>' + esc(EXERCISES[id].name) + '</b><span>›</span></div><div class="muted small">' +
        (EXERCISES[id].kind === 'bag' ? sets.length + ' rounds logged' : 'Heaviest ' + esc(weightText(id, best))) + '</div></a>';
    });
  }
  return '<main>' + h + '</main>';
}
function viewExercise(id) {
  const ex = EXERCISES[id];
  if (!ex) return viewHistory();
  let h = '<a href="#/history" class="back">‹ History</a><h1>' + esc(ex.name) + '</h1><p class="muted">' + esc(ex.muscles) + '</p>' + figureHtml(id);
  h += '<ul class="cues">' + ex.cues.map(c => '<li>' + esc(c) + '</li>').join('') + '</ul><a class="btn" href="' + videoUrl(ex) + '" target="_blank" rel="noopener">▶ Watch a demo video</a>';
  const rows = state.sessions.map(s => ({ s, sets: (s.sets || []).filter(x => x.ex === id) })).filter(r => r.sets.length);
  if (rows.length >= 2) {
    h += '<h2>Progress</h2>';
    if (ex.kind === 'bag') {
      h += lineChart('bag', 'Total bag time (minutes)', rows.map(r => { const t = r.sets.reduce((a, x) => a + x.reps, 0); return { date: r.s.date, y: Math.round(t / 6) / 10, label: niceDate(r.s.date) + ': ' + r.sets.length + ' rounds, ' + fmtTime(t) }; }));
    } else {
      const pts = rows.map(r => {
        const w = workingWeight({ sets: r.sets, item: {} }), reps = r.sets.filter(x => x.weight === w).map(x => x.reps);
        return { date: r.s.date, w, best: Math.max(...reps), label: niceDate(r.s.date) + ': ' + weightText(id, w) + ' × ' + reps.join(', ') };
      });
      if (ex.kind !== 'bodyweight') h += lineChart('w', 'Working weight (kg' + (ex.kind === 'landmine' ? ' on the end' : '') + ')', pts.map(p => ({ date: p.date, y: p.w, label: p.label })));
      h += lineChart('r', 'Best reps at that weight', pts.map(p => ({ date: p.date, y: p.best, label: p.label })));
    }
  }
  if (ex.kind !== 'bag') {
    const t = nextTarget(state, id);
    h += '<div class="card hi"><b>Next time</b><div>' + esc(targetText(t)) + '</div><div class="muted small">' + esc(t.reason) + '</div></div>';
  }
  if (rows.length && ex.kind !== 'bag') {
    const all = rows.flatMap(r => r.sets.map(x => ({ ...x, date: r.s.date })));
    const heavy = all.reduce((b, x) => x.weight > b.weight || (x.weight === b.weight && x.reps > b.reps) ? x : b);
    const strong = all.reduce((b, x) => e1rm(x.weight, x.reps) > e1rm(b.weight, b.reps) ? x : b);
    h += '<h2>Personal bests</h2><div class="stats wide"><div><b>' + esc(weightText(id, heavy.weight)) + ' × ' + heavy.reps + '</b><span>heaviest set</span></div>' +
      (ex.kind === 'barbell' ? '<div><b>' + Math.round(e1rm(strong.weight, strong.reps)) + ' kg</b><span>est. 1-rep max</span></div>' : '') + '</div>';
  }
  if (rows.length) {
    h += '<h2>Log</h2><table class="hist"><tr><th>Date</th><th>' + (ex.kind === 'bag' ? 'Rounds' : 'Weight') + '</th><th>' + (ex.kind === 'bag' ? 'Seconds' : 'Reps') + '</th></tr>';
    [...rows].reverse().forEach(r => {
      const byW = {};
      r.sets.forEach(x => { (byW[x.weight] = byW[x.weight] || []).push(x.reps); });
      Object.keys(byW).forEach(w => { h += '<tr><td>' + niceDate(r.s.date) + '</td><td>' + (ex.kind === 'bag' ? byW[w].length : esc(weightText(id, Number(w)))) + '</td><td>' + byW[w].join(', ') + '</td></tr>'; });
    });
    h += '</table>';
  } else h += '<p class="muted">Not logged yet.</p>';
  return '<main>' + h + '</main>';
}

// Simple one-series line chart (one per measure: never two scales on one chart). Tap a point for its numbers.
function lineChart(id, title, pts) {
  const W = 320, H = 130, L = 30, R = 10, T = 10, B = 20;
  const xs = pts.map(p => parseYmd(p.date).getTime()), ys = pts.map(p => p.y);
  let x0 = Math.min(...xs), x1 = Math.max(...xs); if (x1 === x0) x1 = x0 + 86400000;
  let lo = Math.min(...ys), hi = Math.max(...ys);
  if (hi - lo < 2) { hi += 1; lo -= 1; }
  const pad = (hi - lo) * 0.15; lo = Math.max(0, lo - pad); hi += pad;
  const X = t => L + (t - x0) / (x1 - x0) * (W - L - R), Y = v => T + (hi - v) / (hi - lo) * (H - T - B);
  const ticks = [lo, (lo + hi) / 2, hi].map(v => Math.round(v));
  let g = ticks.map(v => '<line class="grid" x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(v).toFixed(1) + '" y2="' + Y(v).toFixed(1) + '"/><text class="tick" x="' + (L - 6) + '" y="' + (Y(v) + 3.5).toFixed(1) + '" text-anchor="end">' + v + '</text>').join('');
  const short = s => parseYmd(s).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  g += '<text class="tick" x="' + L + '" y="' + (H - 4) + '">' + short(pts[0].date) + '</text><text class="tick" x="' + (W - R) + '" y="' + (H - 4) + '" text-anchor="end">' + short(last(pts).date) + '</text>';
  g += '<polyline class="ln" points="' + pts.map((p, i) => X(xs[i]).toFixed(1) + ',' + Y(p.y).toFixed(1)).join(' ') + '"/>';
  const sel = ui.chartSel && ui.chartSel.c === id ? ui.chartSel.i : pts.length - 1;
  pts.forEach((p, i) => {
    const cx = X(xs[i]).toFixed(1), cy = Y(p.y).toFixed(1);
    g += '<circle class="dot' + (i === sel ? ' sel' : '') + '" cx="' + cx + '" cy="' + cy + '" r="' + (i === sel ? 5.5 : 4) + '"/><circle class="hit" data-act="chartPt" data-c="' + id + '" data-i="' + i + '" cx="' + cx + '" cy="' + cy + '" r="14"/>';
  });
  return '<div class="chart"><h3>' + esc(title) + '</h3><svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(title) + ' over time">' + g + '</svg>' +
    '<div class="readout">' + esc(pts[sel].label) + '</div></div>';
}

// ===== Week planner + calendar =====
function weekPlan(date) { return (state.weeks || {})[weekStart(date)]; }
function weekPlannerHtml(date) {
  const ws = weekStart(date), plan = weekPlan(date), editing = !plan || ui.editWeek;
  const picked = ui.weekPick || (plan ? plan.slice() : suggestDays(date));
  ui.weekPick = picked;
  if (!editing) {
    const names = plan.map(d => DAY_NAMES[d]).join(' & ');
    const upcoming = plan.map(d => addDays(ws, (d + 6) % 7)).filter(day => day >= date);
    return '<div class="card"><div class="row"><b>This week: ' + names + ' at ' + state.settings.sessionTime + '</b><button class="link plain" data-act="editWeek">Change</button></div>' +
      upcoming.map((day, i) => '<a class="btn" href="' + googleCalUrl(day, i) + '" target="_blank" rel="noopener">📅 Add ' + niceDate(day) + ' to Google Calendar</a>').join('') + '</div>';
  }
  let h = '<div class="card hi"><b>Which days will you lift this week?</b><div class="muted small">Pick ' + state.settings.perWeek + '. 🥊 = Muay Thai day (lifting would be lighter).</div><div class="daypick">';
  [1, 2, 3, 4, 5, 6, 0].forEach(d => {
    const day = addDays(ws, (d + 6) % 7), past = day < date;
    h += '<button class="' + (picked.includes(d) ? 'on' : '') + (past ? ' past' : '') + '" data-act="pickDay" data-d="' + d + '">' + DAY_NAMES[d] + '<small>' + (state.settings.mtDays.includes(d) ? '🥊' : parseYmd(day).getDate()) + '</small></button>';
  });
  h += '</div><label class="field">Session time<input type="time" data-field="sessionTime" value="' + state.settings.sessionTime + '"></label>' +
    '<button class="btn primary" data-act="saveWeek"' + (picked.length ? '' : ' disabled') + '>Save my days</button></div>';
  return h;
}
// Suggest non-Muay-Thai days that are still ahead this week, spread out
function suggestDays(date) {
  const ws = weekStart(date), mt = state.settings.mtDays, goal = state.settings.perWeek;
  const ahead = [1, 2, 3, 4, 5, 6, 0].filter(d => addDays(ws, (d + 6) % 7) >= date);
  const free = ahead.filter(d => !mt.includes(d) && d !== 0 && d !== 6);
  const pref = [2, 5, 6, 0, 1, 3, 4].filter(d => free.includes(d));
  const out = pref.slice(0, goal);
  for (const d of ahead) if (out.length < goal && !out.includes(d)) out.push(d);
  return out.sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
}
// Opens Google Calendar's "new event" screen, already filled in. You tap Save.
// ahead = how many planned sessions come before this one (so the rotation moves on)
function googleCalUrl(day, ahead) {
  const [hh, mm] = state.settings.sessionTime.split(':').map(Number);
  const stamp = addMin => { const d = parseYmd(day); d.setHours(hh, mm + addMin, 0, 0); return ymd(d).replace(/-/g, '') + 'T' + String(d.getHours()).padStart(2, '0') + String(d.getMinutes()).padStart(2, '0') + '00'; };
  let type = planSession(state, day).type;
  for (let i = 0; i < ahead; i++) type = nextType({ type });
  const p = planSession(state, day, { type });
  const what = TYPE_LABEL[p.type] + (p.light ? ' (light)' : '') + ': ' + p.items.map(i => EXERCISES[i.ex].name).join(', ');
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return 'https://calendar.google.com/calendar/render?action=TEMPLATE' +
    '&text=' + encodeURIComponent('Gym session (25 min)') +
    '&dates=' + stamp(0) + '/' + stamp(25) +
    (tz ? '&ctz=' + encodeURIComponent(tz) : '') +
    '&details=' + encodeURIComponent('Planned: ' + what + '\nOpen Gym Coach for the full session.');
}

// ===== Reminder notifications (only possible while the app is opened; see Data screen) =====
async function maybeNotify() {
  const s = state.settings, date = todayStr();
  if (!s.notify || !('Notification' in window) || Notification.permission !== 'granted' || s.lastNotified === date) return;
  const thisWeek = state.sessions.filter(x => weekStart(x.date) === weekStart(date)).length;
  const plan = weekPlan(date), wd = weekday(date);
  let body = null;
  if (plan && plan.includes(wd) && !state.sessions.some(x => x.date === date)) body = 'Today is a gym day: 25 minutes at ' + s.sessionTime + '.';
  else if (thisWeek < s.perWeek && (wd >= 4 || wd === 0)) body = thisWeek + ' of ' + s.perWeek + ' workouts so far this week. There\'s still time!';
  if (!body) return;
  s.lastNotified = date; save();
  try { const reg = await navigator.serviceWorker.ready; reg.showNotification('Gym Coach', { body, icon: 'icon-180.png', tag: 'gym-nudge' }); } catch (e) { }
}
async function toggleNotify() {
  const s = state.settings;
  if (s.notify) { s.notify = false; save(); render(); return; }
  if (!('Notification' in window)) { alert('Notifications only work after you add Gym Coach to your home screen (iOS 16.4 or later) and open it from there.'); return; }
  const p = await Notification.requestPermission();
  s.notify = p === 'granted'; save();
  ui.flash = s.notify ? 'Reminders on' : 'Notifications were not allowed. You can change this in iPhone Settings > Notifications.';
  render();
}

// ===== Data: export, import, settings =====
function viewData() {
  const s = state.settings;
  let h = '<h1>Data &amp; settings</h1>';
  h += '<div class="card"><b>Backup</b><p class="muted small">Your log lives only on this phone. Export a backup every couple of weeks and save it to Files or iCloud Drive.</p>' +
    '<button class="btn primary" data-act="exportJson">Export backup</button>' +
    '<button class="btn" data-act="exportClaude">Export for a Claude review</button>' +
    '<label class="btn">Import backup<input type="file" accept=".json,application/json" data-field="import" hidden></label>' +
    '<p class="muted small">' + state.sessions.length + ' workouts saved.</p></div>';
  h += '<div class="card"><b>Muay Thai days</b><p class="muted small">Lifting on these days is automatically lighter.</p><div class="chips wrap">' +
    [1, 2, 3, 4, 5, 6, 0].map(d => '<button class="chip ' + (s.mtDays.includes(d) ? 'on' : '') + '" data-act="mtDay" data-d="' + d + '">' + DAY_NAMES[d] + '</button>').join('') + '</div></div>';
  h += '<div class="card"><label class="toggle"><b>Reminder notifications</b><input type="checkbox" data-act="toggleNotify"' + (s.notify ? ' checked' : '') + '></label>' +
    '<p class="muted small">Shows a notification on your gym days and when you\'re behind from Thursday. An iPhone web app can only notify when it\'s opened, so your calendar reminders (📅 on Today) are the ones that reach you reliably. Needs the app added to your home screen.</p>' +
    '<label class="field">Usual session time<input type="time" data-field="sessionTime" value="' + s.sessionTime + '"></label></div>';
  h += '<div class="card"><b>Equipment</b><div class="muted small">Bar ' + s.bar + ' kg · plates per side: ' + platesList(s).join(', ') + ' · dumbbells: ' + s.dumbbells.join(', ') + ' kg</div></div>';
  h += '<button class="btn ghost danger" data-act="reset">Delete all data</button>';
  return '<main>' + h + '</main>';
}
async function shareOrDownload(filename, text, mime) {
  const blob = new Blob([text], { type: mime });
  try {
    const file = new File([blob], filename, { type: mime });
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: filename }); return; }
  } catch (e) { if (e.name === 'AbortError') return; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = filename; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
function exportJson() {
  const { active, ...data } = state;
  shareOrDownload('gym-backup-' + todayStr() + '.json', JSON.stringify(data, null, 1), 'application/json');
}
function exportClaude() {
  const s = state.settings;
  let md = '# Home gym log (exported ' + todayStr() + ')\n\nPlease review my program: progress, stalls, balance, and anything to change.\n\n';
  md += '## Setup\n- 25-minute sessions (3 min warm-up, 20 min strength, 2 min cool-down), ' + s.perWeek + ' gym sessions a week\n';
  md += '- Muay Thai days: ' + s.mtDays.map(d => DAY_NAMES[d]).join(', ') + ' (lifting is lighter on these days)\n';
  md += '- Bar ' + s.bar + ' kg; plates per side ' + platesList(s).join(', ') + '; dumbbells ' + s.dumbbells.join(', ') + ' kg; landmine weights are plates on the bar end\n';
  md += '- Rules: main lifts 3–4 x 4–6 with 1–2 reps in reserve; accessories 3 x 8–12; increase after hitting the top of the range on all sets two sessions running; hold after a miss, drop after two misses; no increases after a rating of 9+ or pain; weekly volume cap +10%; deload after 4 build weeks; 10% lighter after more than 7 days off\n\n';
  md += '## Sessions\n';
  state.sessions.forEach(x => {
    md += '\n### ' + x.date + ' · ' + TYPE_LABEL[x.type] + ' · effort ' + x.rating + '/10' + (x.light ? ' · light' : '') + (x.deload ? ' · deload' : '') + (x.returnFromBreak ? ' · after a break' : '') + (x.overSec ? ' · strength ran ' + fmtTime(x.overSec) + ' over 20 min' : '') + (x.pain && x.pain.length ? ' · PAIN: ' + x.pain.join(', ') : '') + '\n';
    (x.items || []).forEach(it => {
      const sets = (x.sets || []).filter(z => z.ex === it.ex);
      const ex = EXERCISES[it.ex];
      md += '- ' + ex.name + ' (planned ' + targetText(it) + '): ' + (sets.length ? sets.map(z => ex.kind === 'bag' ? z.reps + 's' : z.weight + 'x' + z.reps).join(', ') : 'not done') + '\n';
    });
    if (x.note) md += '- Note: ' + x.note + '\n';
  });
  md += '\n## Progress by exercise\n| Exercise | First | Latest | Sessions |\n|---|---|---|---|\n';
  Object.keys(EXERCISES).forEach(id => {
    const rows = state.sessions.filter(x => (x.sets || []).some(z => z.ex === id));
    if (!rows.length || EXERCISES[id].kind === 'bag') return;
    const w = x => workingWeight({ sets: x.sets.filter(z => z.ex === id), item: {} });
    md += '| ' + EXERCISES[id].name + ' | ' + w(rows[0]) + ' kg (' + rows[0].date + ') | ' + w(last(rows)) + ' kg (' + last(rows).date + ') | ' + rows.length + ' |\n';
  });
  shareOrDownload('gym-log-for-claude-' + todayStr() + '.md', md, 'text/markdown');
}
function importFile(file) {
  const r = new FileReader();
  r.onload = () => {
    try {
      const data = JSON.parse(r.result);
      if (!data || !Array.isArray(data.sessions)) throw new Error('bad');
      if (!confirm('Import ' + data.sessions.length + ' workouts? They are merged with what\'s already here, and matching workouts are replaced.')) return;
      const byId = {}; state.sessions.forEach(s => { byId[s.id] = s; }); data.sessions.forEach(s => { byId[s.id] = s; });
      state.sessions = Object.values(byId);
      if (data.settings) state.settings = { ...state.settings, ...data.settings };
      if (data.weeks) state.weeks = { ...(state.weeks || {}), ...data.weeks };
      sortSessions(); save(); ui.flash = 'Imported ' + data.sessions.length + ' workouts'; render();
    } catch (e) { alert('That file doesn\'t look like a gym backup.'); }
  };
  r.readAsText(file);
}

// ===== Taps =====
const actions = {
  start: startSession,
  resume: () => go('#/session'),
  goLog: () => go('#/log'),
  info: el => { ui.modal = el.dataset.ex; render(); },
  closeModal: () => { ui.modal = null; render(); },
  toStrength,
  toCooldown: () => { if (confirm('End the strength block and go to cool-down?')) { const a = state.active; if (a.phase === 'warmup') { toStrength(); return; } a.dropped += Math.max(0, a.queue.length - a.idx); toCooldown(); } },
  toFinish: () => go('#/finish'),
  backToSession: () => go('#/session'),
  quit: () => { if (confirm('Quit this session without saving?')) { state.active = null; save(); go('#/today'); } },
  skipRest: () => { state.active.rest = null; save(); render(); },
  w: el => { const a = state.active, it = a.plan.items[curSlot().i]; a.draft.weight = nudgeWeight(EXERCISES[it.ex], a.draft.weight, state.settings, Number(el.dataset.d)); save(); render(); },
  r: el => { const a = state.active; a.draft.reps = Math.max(0, a.draft.reps + Number(el.dataset.d)); save(); render(); },
  logSet: () => logCurrent(state.active.draft.reps),
  skipSet: () => { state.active.dropped++; state.active.round = null; advance(); },
  startRound: () => { const a = state.active, it = a.plan.items[curSlot().i]; a.round = { start: Date.now(), end: Date.now() + it.hi * 1000 }; save(); render(); },
  endRound: () => { const a = state.active; logCurrent(Math.round((Date.now() - a.round.start) / 1000)); },
  rate: el => { state.active.finish.rating = Number(el.dataset.n); save(); render(); },
  pain: el => { const p = state.active.finish.pain, v = el.dataset.p; p.includes(v) ? p.splice(p.indexOf(v), 1) : p.push(v); save(); render(); },
  saveSession: saveActive,
  logRate: el => { ui.logRating = Number(el.dataset.n); render(); },
  logPain: el => { const p = ui.logPain, v = el.dataset.p; p.includes(v) ? p.splice(p.indexOf(v), 1) : p.push(v); render(); },
  saveLog,
  histTab: el => { ui.histTab = el.dataset.t; render(); },
  delSession: el => { if (confirm('Delete this workout? This can\'t be undone.')) { state.sessions = state.sessions.filter(s => s.id !== el.dataset.id); save(); render(); } },
  exportJson, exportClaude,
  toggleNotify: () => { toggleNotify(); },
  chartPt: el => { ui.chartSel = { c: el.dataset.c, i: Number(el.dataset.i) }; render(); },
  pickDay: el => { const d = Number(el.dataset.d), p = ui.weekPick; p.includes(d) ? p.splice(p.indexOf(d), 1) : p.push(d); render(); },
  editWeek: () => { ui.editWeek = true; ui.weekPick = null; render(); },
  saveWeek: () => {
    state.weeks = state.weeks || {};
    state.weeks[weekStart(todayStr())] = ui.weekPick.slice().sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
    ui.editWeek = false; ui.weekPick = null; save(); ui.flash = 'Days saved. Tap 📅 to add each one to Google Calendar.'; render();
  },
  mtDay: el => { const d = Number(el.dataset.d), m = state.settings.mtDays; m.includes(d) ? m.splice(m.indexOf(d), 1) : m.push(d); save(); render(); },
  reset: () => { if (confirm('Delete ALL workouts and settings? Export a backup first. This can\'t be undone.') && confirm('Really delete everything?')) { localStorage.removeItem(KEY); state = defaultState(); render(); } },
};
document.addEventListener('click', e => {
  ensureAudio();
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  // Taps inside the pop-up (e.g. the video link) must not count as "tap outside to close"
  const stop = e.target.closest('[data-stop]');
  if (stop && el.contains(stop)) return;
  e.preventDefault();
  // Keep typed notes/date on the finish screen before it re-draws
  if (state.active && state.active.finish) ['note', 'date'].forEach(f => { const i = document.querySelector('[data-field="' + f + '"]'); if (i) state.active.finish[f] = i.value; });
  snapshotLogInputs();
  actions[el.dataset.act](el, e);
});
document.addEventListener('change', e => {
  const f = e.target.dataset.field;
  if (!f) return;
  if (f === 'import') { if (e.target.files[0]) importFile(e.target.files[0]); e.target.value = ''; return; }
  if (f === 'sessionTime') { if (e.target.value) { state.settings.sessionTime = e.target.value; save(); } return; }
  if (f === 'logDate') { ui.logDate = e.target.value || null; ui.logInputs = {}; render(); return; }
  if (state.active && state.active.finish && (f === 'note' || f === 'date')) { state.active.finish[f] = e.target.value; save(); }
});

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') maybeNotify(); });
render();
maybeNotify();
