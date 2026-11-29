// ===== Coaching rules =====
// Every number the coach uses lives in RULES. Change a number here to change the behaviour.

const RULES = {
  // Session timing (seconds). 3 + 20 + 2 = 25 minutes.
  warmupSec: 180,
  strengthSec: 1200,
  cooldownSec: 120,

  // Main barbell lifts: 3–4 sets of 4–6, 1–2 reps in the tank.
  main: { sets: 4, firstSets: 3, minSets: 3, lo: 4, hi: 6, setSec: 40, soloRest: 150 },
  // Accessories: 3 sets of 8–12.
  acc: { sets: 3, minSets: 2, lo: 8, hi: 12, setSec: 45, perSideSetSec: 75, soloRest: 60, maxHi: 20 },
  pairARest: 70,      // gap between alternating sets in the main pair (main lift gets ~3 min)
  pairBRest: 45,      // gap between alternating sets in the second pair
  blockChangeSec: 90, // moving from pair A to pair B / finisher (includes moving the bar to the landmine)

  // Heavy bag: progress by time per round, then by rounds.
  bag: { rounds: 3, roundSec: 90, stepSec: 15, maxRoundSec: 120, maxRounds: 4, rest: 30, minRounds: 2, progressIfRatingAtMost: 7 },

  // Load steps
  barbellStep: 2,               // normal jump (1 kg plate each side)
  barbellBigStep: 4,            // used when the last session felt easy
  bigStepIfRatingAtMost: 6,
  landmineStep: 2,
  dumbbellMaxJump: 1.25,        // next dumbbell more than 25% heavier = "big jump": add a set, then tempo, first

  // Safety
  hardRating: 9,                // rating 9–10 = no increases next session
  weeklyVolumeCap: 1.10,        // weekly kg x reps can rise at most ~10% on last full week
  deloadAfterBuildWeeks: 4,     // 4 build weeks, then a deload week
  deloadEarlyAvgRating: 8.5,    // deload a week early if the last 3 sessions averaged this or more
  deloadWeightFactor: 0.9,
  deloadSetFactor: 0.6,
  breakDays: 7,                 // more than this many days off = restart lighter
  breakWeightFactor: 0.9,

  // Exercise choice
  favouriteWeight: 2,           // favourites twice as likely
  recentPenalty: 0.5,           // exercises from the last session half as likely
  rotation: ['upper', 'lower', 'full'],
};

// ===== Dates (local, 'YYYY-MM-DD') =====
function ymd(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function parseYmd(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); }
function todayStr() { return ymd(new Date()); }
function addDays(s, n) { const d = parseYmd(s); d.setDate(d.getDate() + n); return ymd(d); }
function daysBetween(a, b) { return Math.round((parseYmd(b) - parseYmd(a)) / 86400000); }
function weekStart(s) { const d = parseYmd(s); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return ymd(d); }
function weeksBetween(a, b) { return Math.round(daysBetween(weekStart(a), weekStart(b)) / 7); }
function weekday(s) { return parseYmd(s).getDay(); } // 0 = Sunday
function last(arr) { return arr[arr.length - 1]; }

// ===== Weights =====
function platesList(st) {
  const out = [];
  Object.keys(st.platesPerSide).map(Number).sort((a, b) => b - a)
    .forEach(p => { for (let i = 0; i < st.platesPerSide[p]; i++) out.push(p); });
  return out;
}
function barbellOptions(st) {
  let sums = new Set([0]);
  for (const p of platesList(st)) sums = new Set([...sums, ...[...sums].map(s => s + p)]);
  return [...sums].map(s => st.bar + 2 * s).sort((a, b) => a - b);
}
function weightOptions(ex, st) {
  if (ex.kind === 'barbell') return barbellOptions(st);
  if (ex.kind === 'dumbbell') return st.dumbbells.slice().sort((a, b) => a - b);
  if (ex.kind === 'landmine') return Array.from({ length: 61 }, (_, i) => i);
  return [0];
}
function stepUp(ex, w, st, big) {
  if (ex.kind === 'landmine') return w + RULES.landmineStep;
  const above = weightOptions(ex, st).filter(o => o > w);
  if (!above.length) return null;
  if (ex.kind === 'barbell') {
    const inc = big ? RULES.barbellBigStep : RULES.barbellStep;
    const within = above.filter(o => o <= w + inc);
    return within.length ? last(within) : above[0];
  }
  return above[0];
}
function stepDown(ex, w, st) {
  if (ex.kind === 'landmine') return Math.max(0, w - RULES.landmineStep);
  const opts = weightOptions(ex, st);
  const below = opts.filter(o => o <= w - (ex.kind === 'barbell' ? RULES.barbellStep : 0.001));
  return below.length ? last(below) : opts[0];
}
function snapDown(ex, w, st) {
  const opts = weightOptions(ex, st).filter(o => o <= w + 1e-9);
  return opts.length ? last(opts) : weightOptions(ex, st)[0];
}
// Next / previous loadable weight for the +/- buttons
function nudgeWeight(ex, w, st, dir) {
  const opts = weightOptions(ex, st);
  if (dir > 0) { const n = opts.find(o => o > w); return n === undefined ? w : n; }
  const p = opts.filter(o => o < w); return p.length ? last(p) : w;
}
function platesPerSide(total, st) {
  let per = (total - st.bar) / 2;
  if (per < 0) return null;
  const plates = platesList(st), pick = [];
  function dfs(i, left) {
    if (left === 0) return true;
    for (let j = i; j < plates.length; j++) {
      if (plates[j] <= left) { pick.push(plates[j]); if (dfs(j + 1, left - plates[j])) return true; pick.pop(); }
    }
    return false;
  }
  return dfs(0, per) ? pick : null;
}

// ===== History helpers =====
function sessionsBefore(state, date, includeSameDay) {
  return state.sessions.filter(s => s.date < date || (includeSameDay && s.date === date));
}
function exHistory(past, exId) {
  const out = [];
  for (const s of past) {
    if (s.deload) continue; // deload weights don't drive progression
    const item = (s.items || []).find(i => i.ex === exId);
    const sets = (s.sets || []).filter(x => x.ex === exId);
    if (!item && !sets.length) continue;
    out.push({ s, item: item || {}, sets });
  }
  return out;
}
function workingWeight(e) {
  if (!e.sets.length) return e.item.weight || 0;
  const count = {};
  e.sets.forEach(x => { count[x.weight] = (count[x.weight] || 0) + 1; });
  return Number(Object.keys(count).sort((a, b) => count[b] - count[a] || b - a)[0]);
}
function result(e, defaults) {
  const lo = e.item.lo || defaults.lo, hi = e.item.hi || defaults.hi;
  const w = workingWeight(e);
  const sets = e.sets.filter(x => x.weight === w);
  return { top: sets.length > 0 && sets.every(x => x.reps >= hi), miss: sets.some(x => x.reps < lo) };
}

// ===== Prescribe one exercise =====
function prescribe(exId, ctx, group, rest) {
  if (EXERCISES[exId].kind === 'bag') return prescribeBag(ctx, group);
  const ex = EXERCISES[exId], st = ctx.state.settings;
  const R = ex.role === 'main' ? RULES.main : RULES.acc;
  const hist = exHistory(ctx.past, exId);
  const item = { ex: exId, group, rest, lo: R.lo, hi: R.hi, baseSets: R.sets, tempo: false, change: 'hold', reason: '' };

  if (!hist.length) {
    item.weight = snapDown(ex, ex.start, st);
    if (ex.role === 'main') { item.baseSets = RULES.main.firstSets; item.reason = 'First session: an easy starting weight so the coach can calibrate'; }
    else item.reason = 'First time: adjust the weight so 12 reps leaves 2–3 in the tank';
    item.change = 'new';
  } else {
    const lastE = last(hist), prevE = hist[hist.length - 2];
    let w = workingWeight(lastE);
    if (ex.role !== 'main') {
      item.baseSets = lastE.item.baseSets || R.sets;
      item.tempo = !!lastE.item.tempo;
      item.lo = lastE.item.lo || R.lo; item.hi = lastE.item.hi || R.hi;
    }
    item.prior = { weight: w, baseSets: item.baseSets, tempo: item.tempo, hi: item.hi };
    const r1 = result(lastE, R);
    const r0 = prevE && workingWeight(prevE) === w ? result(prevE, R) : null;

    if (r1.miss && r0 && r0.miss) {
      w = stepDown(ex, w, st); item.change = 'down';
      item.reason = 'Missed the bottom of the range twice in a row: one step lighter';
    } else if (r1.miss) {
      item.reason = 'Missed the bottom of the range last time: same weight';
    } else if (r1.top && r0 && r0.top) {
      if (ctx.block) item.reason = 'Increase earned, but holding: ' + ctx.block;
      else {
        const big = ex.kind === 'barbell' && lastE.s.rating && lastE.s.rating <= RULES.bigStepIfRatingAtMost;
        const next = stepUp(ex, w, st, big);
        item.change = 'up';
        if (next === null) {
          item.hi = Math.min(item.hi + 2, RULES.acc.maxHi);
          item.reason = ex.kind === 'bodyweight' ? 'Top of the range twice: aim for 2 more reps' : 'Heaviest weight you have: aim for more reps';
        } else if (ex.kind === 'dumbbell' && next / w > RULES.dumbbellMaxJump) {
          if (item.baseSets < 4) { item.baseSets++; item.reason = 'The ' + next + ' kg dumbbell is a big jump, so adding a set first'; }
          else if (!item.tempo) { item.tempo = true; item.reason = 'Next: slow 3-second lowering on every rep, then the heavier dumbbell'; }
          else { w = next; item.baseSets = 3; item.tempo = false; item.reason = 'Moving up to ' + next + ' kg: expect fewer reps, aim for 8+'; }
        } else {
          item.reason = 'Top of the range twice in a row: +' + (next - w) + ' kg';
          w = next;
        }
      }
    } else if (r1.top) {
      item.reason = 'Hit the top of the range: do it once more to earn an increase';
    } else {
      item.reason = 'Same weight: build reps toward ' + item.hi;
    }
    // Climbing back after a break: the session after the lighter "return" session goes back to the old weight
    if (lastE.s.returnFromBreak && prevE && !r1.miss && !ctx.block) {
      const pre = workingWeight(prevE);
      if (pre > w) { w = pre; item.change = 'up'; item.reason = 'Back to your pre-break weight'; }
    }
    item.weight = w;
  }

  // Dumbbells jump too far to drop 10%, so they keep their weight and lose a set instead.
  const db = ex.kind === 'dumbbell';
  let sets = item.baseSets;
  if (ctx.returnFromBreak && item.weight > 0) {
    if (db) sets = Math.max(2, sets - 1);
    else item.weight = snapDown(ex, item.weight * RULES.breakWeightFactor, st);
    item.change = 'reset'; item.reason = db ? 'Back after a break: one fewer set today' : 'Back after a break: about 10% lighter today';
  }
  if (ctx.deload) {
    if (item.weight > 0 && !db) item.weight = snapDown(ex, item.weight * RULES.deloadWeightFactor, st);
    sets = Math.max(2, Math.round(sets * RULES.deloadSetFactor));
    item.change = 'deload'; item.reason = 'Deload week: lighter on purpose';
  } else if (ctx.light) {
    sets = Math.max(2, sets - 1);
  }
  item.sets = sets;
  return item;
}

function prescribeBag(ctx, group) {
  const B = RULES.bag, hist = exHistory(ctx.past, 'bag');
  let rounds = B.rounds, sec = B.roundSec, change = 'new', reason = 'Hard but controlled rounds: combos, footwork, breathe';
  if (hist.length) {
    const l = last(hist);
    rounds = l.item.baseSets || rounds; sec = l.item.hi || sec; change = 'hold'; reason = 'Same as last time';
    const allDone = l.sets.length >= (l.item.sets || rounds);
    if (allDone && !ctx.block && (l.s.rating || 10) <= B.progressIfRatingAtMost) {
      if (sec < B.maxRoundSec) { sec += B.stepSec; change = 'up'; reason = '+' + B.stepSec + ' s per round'; }
      else if (rounds < B.maxRounds) { rounds++; change = 'up'; reason = '+1 round'; }
    }
  }
  const sets = ctx.deload ? Math.max(B.minRounds, rounds - 1) : rounds;
  return { ex: 'bag', group, rest: B.rest, weight: 0, lo: sec, hi: sec, baseSets: rounds, sets, change, reason };
}

// ===== Timing =====
function setSeconds(it) {
  const ex = EXERCISES[it.ex];
  if (ex.kind === 'bag') return it.hi;
  if (ex.role === 'main') return RULES.main.setSec;
  return ex.perSide ? RULES.acc.perSideSetSec : RULES.acc.setSec;
}
function gapSeconds(items, a, b) {
  const ia = items[a.i], ib = items[b.i];
  if (ia.group !== ib.group) return RULES.blockChangeSec;
  if (a.i === b.i) { const ex = EXERCISES[ia.ex]; return ex.kind === 'bag' ? ia.rest : ex.role === 'main' ? RULES.main.soloRest : RULES.acc.soloRest; }
  return ia.rest;
}
// Order of sets: alternate within each pair (A1 B1 A2 B2 ...), pair A first.
function buildQueue(items) {
  const groups = [];
  items.forEach((it, i) => { let g = groups.find(g => g.id === it.group); if (!g) { g = { id: it.group, idx: [] }; groups.push(g); } g.idx.push(i); });
  const q = [];
  for (const g of groups) {
    const max = Math.max(...g.idx.map(i => items[i].sets));
    for (let s = 1; s <= max; s++) for (const i of g.idx) if (s <= items[i].sets) q.push({ i, set: s });
  }
  return q;
}
function estimateQueue(items, q, from) {
  let t = 0;
  for (let k = from; k < q.length; k++) {
    t += setSeconds(items[q[k].i]);
    if (k < q.length - 1) t += gapSeconds(items, q[k], q[k + 1]);
  }
  return t;
}
function estimateSec(items) { return estimateQueue(items, buildQueue(items), 0); }

// When planning: trim sets (never warm-up, cool-down or whole exercises) so the strength block aims for 20 minutes.
// During the session nothing is dropped: if you run over, you finish anyway.
function fitToTime(items) {
  let trimmed = false;
  while (estimateSec(items) > RULES.strengthSec) {
    const minFor = it => EXERCISES[it.ex].kind === 'bag' ? RULES.bag.minRounds : EXERCISES[it.ex].role === 'main' ? RULES.main.minSets : RULES.acc.minSets;
    const b = items.filter(it => it.group === 'B' && it.sets > minFor(it)).sort((x, y) => y.sets - x.sets);
    let cand = b[0];
    if (!cand) {
      const [m, p] = items.filter(it => it.group === 'A');
      if (m && p && m.sets > p.sets && m.sets > minFor(m)) cand = m;
      else if (p && p.sets > minFor(p)) cand = p;
      else if (m && m.sets > minFor(m)) cand = m;
    }
    if (!cand) break; // every exercise at its minimum: keep them all, even if a little over
    cand.sets--; cand.trimmed = true; trimmed = true;
  }
  return trimmed;
}

// ===== Weekly volume (kg x reps) =====
function plannedVolume(items) { return items.reduce((t, i) => t + (i.weight || 0) * i.sets * (i.lo + i.hi) / 2, 0); }
function loggedVolume(s) { return (s.sets || []).reduce((t, x) => t + (x.weight || 0) * x.reps, 0); }
function applyVolumeCap(items, ctx) {
  if (ctx.deload || ctx.returnFromBreak) return false;
  const thisW = weekStart(ctx.date);
  const soFar = ctx.past.filter(s => weekStart(s.date) === thisW).reduce((t, s) => t + loggedVolume(s), 0);
  // Reference = most recent earlier week with 2+ sessions and no deload
  const byWeek = {};
  ctx.past.forEach(s => { const w = weekStart(s.date); if (w < thisW) (byWeek[w] = byWeek[w] || []).push(s); });
  const refWeek = Object.keys(byWeek).sort().reverse().find(w => byWeek[w].length >= 2 && !byWeek[w].some(s => s.deload));
  if (!refWeek) return false;
  const cap = byWeek[refWeek].reduce((t, s) => t + loggedVolume(s), 0) * RULES.weeklyVolumeCap;
  let projected = soFar + plannedVolume(items), held = false;
  const ups = items.filter(i => i.change === 'up' && i.prior)
    .sort((a, b) => (EXERCISES[a.ex].role === 'main') - (EXERCISES[b.ex].role === 'main'));
  for (const it of ups) {
    if (projected <= cap) break;
    Object.assign(it, { weight: it.prior.weight, baseSets: it.prior.baseSets, tempo: it.prior.tempo, hi: it.prior.hi });
    it.sets = Math.min(it.sets, it.baseSets);
    it.change = 'hold'; it.reason = 'Increase held: weekly volume would rise more than 10%';
    projected = soFar + plannedVolume(items); held = true;
  }
  return held;
}

// ===== Deload =====
function deloadCheck(past, date) {
  if (!past.length) return { deload: false, buildWeek: 1 };
  const anchors = past.filter(s => s.deload || s.returnFromBreak);
  const a = last(anchors);
  if (a && a.deload && weekStart(a.date) === weekStart(date)) return { deload: true, why: 'Deload week continues' };
  const buildWeek = a ? weeksBetween(a.date, date) + (a.deload ? 0 : 1) : weeksBetween(past[0].date, date) + 1;
  const recent = past.slice(-3).filter(s => s.rating);
  const avg = recent.length ? recent.reduce((t, s) => t + s.rating, 0) / recent.length : 0;
  if (buildWeek > RULES.deloadAfterBuildWeeks) return { deload: true, buildWeek, why: 'Deload week: after ' + RULES.deloadAfterBuildWeeks + ' build weeks, a lighter week to recover and come back stronger' };
  if (buildWeek >= RULES.deloadAfterBuildWeeks && recent.length >= 3 && avg >= RULES.deloadEarlyAvgRating)
    return { deload: true, buildWeek, why: 'Deload a week early: your last sessions have felt very hard' };
  return { deload: false, buildWeek };
}

// ===== Seeded random (same plan all day, no surprises on refresh) =====
function seededRng(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  return function () { h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
}
function pickWeighted(list, wfn, rng) {
  const ws = list.map(wfn), tot = ws.reduce((a, b) => a + b, 0);
  let r = rng() * tot;
  for (let i = 0; i < list.length; i++) { r -= ws[i]; if (r <= 0) return list[i]; }
  return last(list);
}

function isMtDay(state, date) { return state.settings.mtDays.includes(weekday(date)); }
function nextType(lastSession) {
  if (!lastSession) return RULES.rotation[0];
  const i = RULES.rotation.indexOf(lastSession.type);
  return RULES.rotation[(i + 1) % RULES.rotation.length];
}
function blockReason(lastSession, light) {
  if (light) return 'Muay Thai day';
  if (!lastSession) return null;
  if (lastSession.rating >= RULES.hardRating) return 'last session felt very hard (' + lastSession.rating + '/10)';
  if (lastSession.pain && lastSession.pain.length) return 'you flagged pain last session';
  return null;
}

function makeCtx(state, date, opts) {
  const past = sessionsBefore(state, date, opts.includeSameDay);
  const lastS = last(past);
  const light = opts.light !== undefined && opts.light !== null ? opts.light : isMtDay(state, date);
  const returnFromBreak = !!lastS && daysBetween(lastS.date, date) > RULES.breakDays;
  const dl = deloadCheck(past, date);
  const deload = !returnFromBreak && dl.deload;
  return { state, date, past, lastS, light, returnFromBreak, deload, deloadWhy: dl.why, buildWeek: dl.buildWeek, block: blockReason(lastS, light) };
}

// ===== Plan a whole session =====
function planSession(state, date, opts = {}) {
  const ctx = makeCtx(state, date, opts);
  const type = opts.type || nextType(ctx.lastS);
  const tpl = TEMPLATES[type];
  const rng = seededRng(date + type);
  const recent = new Set(ctx.lastS ? (ctx.lastS.items || []).map(i => i.ex) : []);
  const wOf = id => (EXERCISES[id].fav ? RULES.favouriteWeight : 1) * (recent.has(id) ? RULES.recentPenalty : 1);

  // One bar: never pair two exercises that both need it
  const partners = tpl.partners.filter(id => !(usesBar(id) && usesBar(tpl.main)));
  const partner = pickWeighted(partners, wOf, rng);
  const items = [prescribe(tpl.main, ctx, 'A', RULES.pairARest), prescribe(partner, ctx, 'A', RULES.pairARest)];
  if (tpl.finisher && !ctx.light) items.push(prescribe('bag', ctx, 'B'));
  else {
    const pairs = tpl.pairs.filter(p => !p.includes(partner) && !p.includes(tpl.main) && p.filter(usesBar).length <= 1);
    const pair = pickWeighted(pairs, p => (wOf(p[0]) + wOf(p[1])) / 2, rng);
    pair.forEach(id => items.push(prescribe(id, ctx, 'B', RULES.pairBRest)));
  }

  const notes = [];
  if (ctx.returnFromBreak) notes.push('Welcome back: ' + daysBetween(ctx.lastS.date, date) + ' days since your last session, so weights are about 10% lighter today and climb back next time.');
  if (ctx.deload) notes.push(ctx.deloadWhy);
  if (ctx.light && !ctx.deload) notes.push('Muay Thai day: one fewer set, no bag work, no increases.');
  else if (ctx.block && !ctx.deload) notes.push('No increases today: ' + ctx.block + '.');
  if (applyVolumeCap(items, ctx)) notes.push('Some increases held so weekly volume rises no more than 10%.');
  if (fitToTime(items)) notes.push('Sets trimmed so the strength block fits in 20 minutes.');

  return { date, type, light: ctx.light, deload: ctx.deload, returnFromBreak: ctx.returnFromBreak, buildWeek: ctx.buildWeek,
    notes, items, estSec: estimateSec(items) };
}

// What the coach would give this exercise next (for the exercise page)
function nextTarget(state, exId) {
  const date = todayStr();
  const ctx = makeCtx(state, date, { includeSameDay: true, light: false });
  return prescribe(exId, ctx, 'A', RULES.pairARest);
}

// ===== Stats =====
function weekCounts(sessions) { const c = {}; sessions.forEach(s => { const w = weekStart(s.date); c[w] = (c[w] || 0) + 1; }); return c; }
function weeklyStreak(state, date) {
  const c = weekCounts(state.sessions), goal = state.settings.perWeek;
  let w = weekStart(date), streak = (c[w] || 0) >= goal ? 1 : 0;
  w = addDays(w, -7);
  while ((c[w] || 0) >= goal) { streak++; w = addDays(w, -7); }
  return streak;
}
function e1rm(w, r) { return w * (1 + r / 30); }
