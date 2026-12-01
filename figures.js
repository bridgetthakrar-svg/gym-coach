// ===== Stick-figure pictures: start and end position for each exercise =====
// Each frame is a set of joints on a 100 x 100 grid (floor at y = 94):
//  h head, s shoulder, e elbow, w wrist/hand, p hip, k knee, a ankle
//  e2/w2/k2/a2 = second arm/leg (drawn fainter)
// Props: bar [x,y] (plate seen side-on), db / db2 [x,y] dumbbell, anchor [x,y] landmine pivot,
//        bench [x1, y, x2] bench top, bag true = heavy bag.

const STAND = { h: [50, 13], s: [50, 23], p: [50, 50], k: [51, 71], a: [50, 92] };
const f = (base, extra) => Object.assign({}, base, extra);

const FIGURES = {
  squat: [
    f(STAND, { h: [53, 12], s: [49, 23], e: [36, 32], w: [41, 23], bar: [44, 23] }),
    { h: [57, 32], s: [48, 42], e: [36, 50], w: [41, 41], p: [33, 62], k: [56, 64], a: [50, 92], bar: [44, 41] },
  ],
  deadlift: [
    { h: [65, 44], s: [58, 50], e: [57, 66], w: [57, 82], p: [36, 62], k: [56, 72], a: [50, 92], bar: [57, 85] },
    f(STAND, { e: [51, 38], w: [51, 53], bar: [51, 54] }),
  ],
  bench: [
    { h: [20, 55], s: [28, 57], e: [28, 44], w: [28, 30], p: [58, 57], k: [72, 52], a: [76, 92], bar: [28, 29], bench: [14, 62, 70] },
    { h: [20, 55], s: [28, 57], e: [33, 67], w: [32, 50], p: [58, 57], k: [72, 52], a: [76, 92], bar: [32, 48], bench: [14, 62, 70] },
  ],
  hip_thrust: [
    { h: [20, 48], s: [26, 55], e: [34, 64], w: [40, 74], p: [40, 80], k: [60, 66], a: [64, 92], bar: [40, 74], bench: [4, 57, 26] },
    { h: [20, 48], s: [26, 55], e: [36, 58], w: [46, 52], p: [46, 55], k: [64, 56], a: [64, 92], bar: [46, 50], bench: [4, 57, 26] },
  ],
  // Landmine: the pivot sits on the floor in front of you, so the bar runs from the floor up to your hand.
  // Single-arm press: bar end starts at the front of the shoulder, press up and forward along the bar.
  lm_press: [
    f(STAND, { h: [51, 13], e: [59, 37], w: [62, 26], k: [55, 71], a: [59, 92], k2: [47, 71], a2: [42, 92], anchor: [98, 92] }),
    f(STAND, { h: [51, 13], e: [62, 17], w: [71, 9], k: [55, 71], a: [59, 92], k2: [47, 71], a2: [42, 92], anchor: [98, 92] }),
  ],
  lm_squat: [
    f(STAND, { e: [58, 34], w: [56, 27], anchor: [98, 92] }),
    { h: [56, 33], s: [50, 42], e: [58, 52], w: [58, 44], p: [35, 62], k: [58, 64], a: [52, 92], anchor: [98, 92] },
  ],
  lm_row: [
    { h: [70, 32], s: [62, 38], e: [64, 54], w: [66, 68], p: [40, 50], k: [44, 71], a: [42, 92], anchor: [98, 92] },
    { h: [70, 32], s: [62, 38], e: [52, 47], w: [60, 57], p: [40, 50], k: [44, 71], a: [42, 92], anchor: [98, 92] },
  ],
  lm_rotation: [
    f(STAND, { e: [40, 20], w: [30, 13], k: [45, 71], a: [40, 92], k2: [55, 71], a2: [60, 92], anchor: [50, 94] }),
    f(STAND, { e: [60, 20], w: [70, 13], k: [45, 71], a: [40, 92], k2: [55, 71], a2: [60, 92], anchor: [50, 94] }),
  ],
  lm_reverse_lunge: [
    f(STAND, { e: [58, 34], w: [56, 27], anchor: [98, 92] }),
    { h: [50, 30], s: [50, 40], e: [58, 50], w: [56, 44], p: [50, 64], k: [64, 68], a: [64, 92], k2: [42, 88], a2: [30, 91], anchor: [98, 92] },
  ],
  lm_rdl: [
    f(STAND, { e: [52, 38], w: [54, 52], anchor: [98, 92] }),
    { h: [70, 36], s: [62, 40], e: [62, 55], w: [62, 70], p: [40, 52], k: [46, 72], a: [44, 92], anchor: [98, 92] },
  ],
  db_row: [
    { h: [70, 44], s: [62, 48], e: [62, 62], w: [62, 76], e2: [66, 55], w2: [68, 61], p: [36, 50], k: [30, 61], a: [16, 61], k2: [40, 72], a2: [42, 92], db: [62, 77], bench: [12, 62, 72] },
    { h: [70, 44], s: [62, 48], e: [52, 44], w: [57, 56], e2: [66, 55], w2: [68, 61], p: [36, 50], k: [30, 61], a: [16, 61], k2: [40, 72], a2: [42, 92], db: [57, 57], bench: [12, 62, 72] },
  ],
  db_shoulder_press: [
    f(STAND, { e: [60, 28], w: [60, 18], e2: [40, 28], w2: [40, 18], k: [46, 71], a: [44, 92], k2: [54, 71], a2: [56, 92], db: [60, 17], db2: [40, 17] }),
    f(STAND, { e: [57, 12], w: [56, 3], e2: [43, 12], w2: [44, 3], k: [46, 71], a: [44, 92], k2: [54, 71], a2: [56, 92], db: [56, 3], db2: [44, 3] }),
  ],
  db_goblet_squat: [
    f(STAND, { e: [58, 34], w: [55, 28], db: [55, 30] }),
    { h: [56, 33], s: [50, 42], e: [58, 52], w: [56, 45], p: [35, 62], k: [58, 64], a: [52, 92], db: [56, 47] },
  ],
  db_rdl: [
    f(STAND, { e: [52, 38], w: [53, 52], db: [53, 54] }),
    { h: [70, 36], s: [62, 40], e: [62, 55], w: [62, 70], p: [40, 52], k: [46, 72], a: [44, 92], db: [62, 72] },
  ],
  db_split_squat: [
    { h: [48, 13], s: [48, 23], e: [49, 37], w: [49, 50], p: [48, 50], k: [54, 71], a: [58, 92], k2: [42, 72], a2: [34, 92], db: [49, 52] },
    { h: [46, 28], s: [46, 38], e: [47, 51], w: [47, 64], p: [46, 64], k: [60, 66], a: [60, 92], k2: [40, 86], a2: [30, 91], db: [47, 66] },
  ],
  push_up: [
    { h: [80, 52], s: [72, 58], e: [72, 75], w: [72, 92], p: [42, 72], k: [26, 80], a: [12, 88] },
    { h: [80, 78], s: [72, 82], e: [60, 82], w: [70, 92], p: [42, 85], k: [26, 88], a: [12, 90] },
  ],
  bag: [
    f(STAND, { h: [46, 13], s: [46, 23], p: [46, 50], e: [52, 32], w: [55, 20], e2: [49, 34], w2: [53, 25], k: [42, 71], a: [38, 92], k2: [52, 71], a2: [56, 92], bag: true }),
    f(STAND, { h: [48, 13], s: [48, 23], p: [46, 50], e: [62, 22], w: [76, 22], e2: [49, 34], w2: [53, 25], k: [42, 71], a: [38, 92], k2: [52, 71], a2: [56, 92], bag: true }),
  ],
};

function frameSvg(P) {
  const L = (a, b, cls) => a && b ? '<line class="' + (cls || 'b') + '" x1="' + a[0] + '" y1="' + a[1] + '" x2="' + b[0] + '" y2="' + b[1] + '"/>' : '';
  let g = '<line class="floor" x1="0" y1="94" x2="100" y2="94"/>';
  if (P.bench) { const [x1, y, x2] = P.bench; g += '<line class="prop" x1="' + x1 + '" y1="' + y + '" x2="' + x2 + '" y2="' + y + '"/><line class="propthin" x1="' + (x1 + 4) + '" y1="' + y + '" x2="' + (x1 + 4) + '" y2="94"/><line class="propthin" x1="' + (x2 - 4) + '" y1="' + y + '" x2="' + (x2 - 4) + '" y2="94"/>'; }
  if (P.bag) g += '<line class="propthin" x1="86" y1="0" x2="86" y2="8"/><rect class="prop" x="79" y="8" width="14" height="62" rx="5"/>';
  if (P.anchor && P.w) {
    const [ax, ay] = P.anchor, [wx, wy] = P.w, dx = wx - ax, dy = wy - ay, len = Math.hypot(dx, dy);
    const ex = wx + dx / len * 5, ey = wy + dy / len * 5;
    g += '<line class="prop" x1="' + ax + '" y1="' + ay + '" x2="' + ex.toFixed(1) + '" y2="' + ey.toFixed(1) + '"/><circle class="anchor" cx="' + ax + '" cy="' + ay + '" r="2.5"/>';
  }
  // second limbs first (behind)
  g += L(P.s, P.e2, 'b2') + L(P.e2, P.w2, 'b2') + L(P.p, P.k2, 'b2') + L(P.k2, P.a2, 'b2');
  g += L(P.s, P.p) + L(P.p, P.k) + L(P.k, P.a) + L(P.s, P.e) + L(P.e, P.w);
  g += '<circle class="head" cx="' + P.h[0] + '" cy="' + P.h[1] + '" r="5.5"/>';
  if (P.bar) g += '<circle class="plate" cx="' + P.bar[0] + '" cy="' + P.bar[1] + '" r="7"/>';
  [P.db, P.db2].forEach(d => { if (d) g += '<rect class="dbell" x="' + (d[0] - 5) + '" y="' + (d[1] - 2.5) + '" width="10" height="5" rx="1.5"/>'; });
  return '<svg viewBox="-2 -2 104 100" class="frame" aria-hidden="true">' + g + '</svg>';
}
function figureHtml(exId, compact) {
  const fr = FIGURES[exId];
  if (!fr) return '';
  return '<div class="figure' + (compact ? ' compact' : '') + '" role="img" aria-label="Start and end position"><div>' + frameSvg(fr[0]) + '<span>Start</span></div><div class="arrow">→</div><div>' + frameSvg(fr[1]) + '<span>End</span></div></div>';
}
