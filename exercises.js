// ===== Exercise library =====
// To add an exercise: copy an entry, give it a new id, and add the id to a template below.
//  kind:    'barbell'  = 15 kg bar + plates (weight shown is the total)
//           'landmine' = weight is the plates loaded on the bar end (0 = bar only)
//           'dumbbell' = weight of one dumbbell
//           'bag'      = heavy bag rounds (progress by time/rounds, not load)
//  role:    'main' = heavy barbell lift (3–4 sets x 4–6 reps), 'acc' = accessory (3 x 8–12)
//  fav:     true = picked about twice as often
//  perSide: reps are per arm / leg / side (takes longer, so the time planner allows for it)
//  start:   first-session weight (main lifts: your baselines, rounded to weights your plates can make)

const EXERCISES = {
  bench: { name: 'Bench press', kind: 'barbell', role: 'main', fav: true, start: 45, muscles: 'Chest, shoulders, triceps',
    cues: ['Set the rack safety bars just below chest height', 'Squeeze shoulder blades together, feet planted', 'Lower to mid-chest, then press up fast'],
    video: 'barbell bench press form' },
  squat: { name: 'Back squat', kind: 'barbell', role: 'main', fav: true, start: 49, muscles: 'Quads, glutes',
    cues: ['Set the safety bars just below your bottom position', 'Big breath and brace before every rep', 'Knees out over toes, drive up fast'],
    video: 'barbell back squat form' },
  deadlift: { name: 'Deadlift', kind: 'barbell', role: 'main', fav: true, start: 59, muscles: 'Hamstrings, glutes, back',
    cues: ['Bar over mid-foot, shins close', 'Flat back: push the floor away', 'Finish tall with your glutes, don\'t lean back'],
    video: 'barbell deadlift form' },
  hip_thrust: { name: 'Barbell hip thrust', kind: 'barbell', role: 'acc', fav: true, start: 45, muscles: 'Glutes',
    cues: ['Upper back on the bench edge, chin tucked', 'Drive through your heels, ribs down', 'Squeeze and pause 1 second at the top'],
    video: 'barbell hip thrust form' },
  lm_press: { name: 'Single-arm landmine press', kind: 'landmine', role: 'acc', fav: true, perSide: true, start: 5, muscles: 'Shoulders, chest, core',
    cues: ['Staggered stance, brace your core', 'Press up and forward, reach at the top', 'Lower under control to your shoulder'],
    video: 'single arm landmine press form' },
  lm_squat: { name: 'Landmine squat', kind: 'landmine', role: 'acc', fav: true, start: 10, muscles: 'Quads, glutes',
    cues: ['Hold the bar end at your chest', 'Sit straight down, elbows inside knees', 'Drive up through the whole foot'],
    video: 'landmine squat form' },
  lm_row: { name: 'Single-arm landmine row', kind: 'landmine', role: 'acc', fav: true, perSide: true, start: 10, muscles: 'Back, biceps',
    cues: ['Hinge forward with a flat back', 'Pull your elbow to your hip', 'Lower slowly and feel the stretch'],
    video: 'single arm landmine row' },
  lm_rotation: { name: 'Landmine rotation', kind: 'landmine', role: 'acc', fav: true, perSide: true, start: 0, muscles: 'Obliques, core',
    cues: ['Arms long, turn from hips and torso', 'Pivot the back foot like throwing a cross', 'Control it, no swinging'],
    video: 'landmine rotation exercise' },
  lm_reverse_lunge: { name: 'Landmine reverse lunge', kind: 'landmine', role: 'acc', fav: true, perSide: true, start: 5, muscles: 'Quads, glutes',
    cues: ['Hold the bar end at your chest', 'Step back, lower the back knee softly', 'Push through the front heel to stand'],
    video: 'landmine reverse lunge' },
  lm_rdl: { name: 'Landmine Romanian deadlift', kind: 'landmine', role: 'acc', fav: true, start: 10, muscles: 'Hamstrings, glutes',
    cues: ['Soft knees, push your hips back', 'Keep the bar close to your legs', 'Stop when hamstrings are tight, then stand tall'],
    video: 'landmine romanian deadlift' },
  db_row: { name: 'Single-arm dumbbell row', kind: 'dumbbell', role: 'acc', perSide: true, start: 12, muscles: 'Back, biceps',
    cues: ['Hand and knee on the bench, flat back', 'Pull the dumbbell to your hip', 'Pause, then lower slowly'],
    video: 'single arm dumbbell row form' },
  db_shoulder_press: { name: 'Dumbbell shoulder press', kind: 'dumbbell', role: 'acc', start: 8, muscles: 'Shoulders, triceps',
    cues: ['Ribs down, glutes squeezed', 'Press straight up, biceps by your ears', 'Lower to chin height'],
    video: 'dumbbell shoulder press form' },
  db_goblet_squat: { name: 'Goblet squat', kind: 'dumbbell', role: 'acc', start: 12, muscles: 'Quads, glutes',
    cues: ['Hold one dumbbell at your chest', 'Sit down between your heels', 'Chest up, drive through mid-foot'],
    video: 'goblet squat form' },
  bag: { name: 'Heavy bag rounds', kind: 'bag', role: 'bag', muscles: 'Conditioning',
    cues: ['Hands up, chin down', 'Hard combos, then move, keep breathing', 'Sharp, not sloppy: ease off if form fades'],
    video: 'heavy bag conditioning rounds' },
};

// ===== Session templates =====
// main + one partner (different muscles) are alternated set by set (pair A).
// Then either a second pair (pair B) or heavy bag rounds as a finisher.
const TEMPLATES = {
  upper: { label: 'Upper', main: 'bench', partners: ['hip_thrust', 'lm_row', 'lm_squat'],
    pairs: [['lm_press', 'lm_row'], ['db_shoulder_press', 'db_row'], ['lm_press', 'lm_rotation'], ['db_row', 'lm_rotation']], finisher: false },
  lower: { label: 'Lower', main: 'squat', partners: ['lm_press', 'lm_row', 'db_row'],
    pairs: [['hip_thrust', 'lm_rotation'], ['lm_reverse_lunge', 'lm_press'], ['lm_rdl', 'db_shoulder_press'], ['db_goblet_squat', 'lm_row']], finisher: false },
  full: { label: 'Full + bag', main: 'deadlift', partners: ['lm_press', 'db_shoulder_press'],
    pairs: [['lm_squat', 'lm_row'], ['hip_thrust', 'lm_press'], ['lm_reverse_lunge', 'lm_rotation']], finisher: true },
};

// ===== Warm-up and cool-down (30 seconds each) =====
function warmupMoves(mainName) {
  return [
    'Skipping or jumping jacks',
    'Arm circles and shoulder swings',
    'Leg swings and hip circles',
    'Bodyweight squats',
    'World\'s greatest stretch (alternate sides)',
    'Empty bar x 8: ' + mainName,
  ];
}
const COOLDOWN_MOVES = [
  'Child\'s pose, slow breathing',
  'Hip flexor stretch (15 s each side)',
  'Hamstring stretch (15 s each side)',
  'Chest and shoulder stretch',
];
