// Ustaad perfect-form animations: a jointed side-view figure driven by keyframed joint angles,
// with live angle arcs, plumb lines and the exact numbers the grader checks against.
const R = Math.PI / 180;
const ease = (x) => 0.5 - 0.5 * Math.cos(Math.PI * Math.max(0, Math.min(1, x)));
const lerp = (a, b, k) => a + (b - a) * k;
const L = { shin: 0.25, thigh: 0.25, torso: 0.3, head: 0.1, upper: 0.17, fore: 0.15 };
const up = (p, len, deg) => [p[0] + len * Math.sin(deg * R), p[1] - len * Math.cos(deg * R)]; // deg from vertical-up, + = forward
const dn = (p, len, deg) => [p[0] + len * Math.sin(deg * R), p[1] + len * Math.cos(deg * R)]; // deg from vertical-down, + = forward
const angAt = (a, b, c) => { const v1 = [a[0] - b[0], a[1] - b[1]], v2 = [c[0] - b[0], c[1] - b[1]]; return Math.acos(Math.max(-1, Math.min(1, (v1[0] * v2[0] + v1[1] * v2[1]) / (Math.hypot(...v1) * Math.hypot(...v2) || 1)))) / R; };
function ik(a, t, l1, l2, bendSign) { // 2-link IK: joint between a and t
  const dx = t[0] - a[0], dy = t[1] - a[1], d = Math.min(l1 + l2 - 1e-4, Math.hypot(dx, dy));
  const base = Math.atan2(dy, dx), off = Math.acos((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d));
  const th = base + bendSign * off; return [a[0] + l1 * Math.cos(th), a[1] + l1 * Math.sin(th)];
}

// a = shin lean, b = thigh (hip from knee, − = hip behind), c = torso lean, d = upper arm from down, e = forearm from down
export const FORM = {
  squat: {
    icon: '🏋️', name: 'Squat', p0: { a: 0, b: 0, c: 4, d: 80, e: 80 }, p1: { a: 32, b: -62, c: 40, d: 90, e: 90 }, prop: 'bar',
    say: ['Stand tall, feet shoulder-width, brace your belly.', 'Sit the hips back and down. Knees travel over the toes.', 'Bottom: thighs parallel, knee about 90°, chest leaning about 40°, never past 50°.', 'Drive through the whole foot, chest up, squeeze your glutes at the top.'],
    marks: [{ k: 'angle', j: ['an', 'kn', 'hip'], label: 'Knee', aim: '≈ 90° at the bottom' }, { k: 'lean', j: ['hip', 'sh'], label: 'Torso lean', aim: '30–45°', bad: 50 }, { k: 'plumb', j: 'mid', label: 'Bar over mid-foot' }],
    rules: [['Depth', 'Knee 90–97° = parallel. Above 110° is a half rep.'], ['Torso', 'Lean 30–45° is normal. Over 50° is folding forward.'], ['Knees', 'Track over the toes, never caving in.'], ['Tempo', 'About 2 s down, 1 s up.']],
  },
  pushup: {
    icon: '🤸', name: 'Push-up', p0: { g: 73 }, p1: { g: 76 }, plank: true,
    say: ['Hands under the shoulders, body one straight line from head to heels.', 'Lower as one unit, elbows about 45° from your sides.', 'Bottom: chest a fist from the floor, elbow about 90°. Hips stay in line.', 'Press the floor away, all the way to straight arms.'],
    marks: [{ k: 'angle', j: ['sh', 'el', 'wr'], label: 'Elbow', aim: '≈ 90° down, 160°+ up' }, { k: 'angle', j: ['sh', 'hip', 'an'], label: 'Body line', aim: '170–180°', bad: 160 }],
    rules: [['Depth', 'Elbow 90° or lower at the bottom.'], ['Body line', 'Shoulder–hip–ankle 170–180°. Under 160° = sag or pike.'], ['Lockout', 'Elbows 160°+ at the top.'], ['Tempo', 'Controlled, no bouncing.']],
  },
  curl: {
    icon: '💪', name: 'Bicep curl', p0: { a: 0, b: 0, c: 0, d: 3, e: 8 }, p1: { a: 0, b: 0, c: 0, d: 6, e: 140 }, prop: 'db',
    say: ['Stand tall, arms straight, palms forward.', 'Curl up. Only the forearm moves, the elbow stays pinned to your side.', 'Top: squeeze, elbow about 40–50°.', 'Lower slowly all the way to a full stretch, about 160°.'],
    marks: [{ k: 'angle', j: ['sh', 'el', 'wr'], label: 'Elbow', aim: '160° → 45°' }, { k: 'leandn', j: ['sh', 'el'], label: 'Upper arm', aim: 'under 15° of drift', bad: 28 }],
    rules: [['Range', 'Full stretch 150°+ at the bottom, squeeze under 60° at the top.'], ['Elbows', 'Upper arm stays near vertical, drift under 25°.'], ['No swing', 'Torso stays still, under 12° of rocking.'], ['Tempo', '1 s up, 2 s down.']],
  },
  press: {
    icon: '🙌', name: 'Shoulder press', p0: { a: 0, b: 0, c: 0, d: 85, e: 180 }, p1: { a: 0, b: 0, c: 2, d: 176, e: 180 }, prop: 'barTop', inv: true,
    say: ['Bar at the collarbones, forearms vertical, ribs down.', 'Press straight up, moving your head back out of the way.', 'Top: lock out, elbows about 175°, biceps by the ears, bar over mid-foot.', 'Lower under control back to the shoulders.'],
    marks: [{ k: 'angle', j: ['sh', 'el', 'wr'], label: 'Elbow', aim: '≈ 85° → 175°' }, { k: 'lean', j: ['hip', 'sh'], label: 'Torso', aim: 'under 10° of lean-back', bad: 15 }, { k: 'plumb', j: 'mid', label: 'Bar over mid-foot' }],
    rules: [['Lockout', 'Elbows 160°+ (ideally 175°).'], ['Range', 'Bar back to the shoulders, elbow under 100°.'], ['Back', 'No leaning back over 15°. Squeeze your glutes.'], ['Push press', 'A knee dip to about 130° is allowed and labelled push press.']],
  },
  lunge: {
    icon: '🦵', name: 'Lunge', p0: { a: 0, b: 0, c: 2, d: 0, e: 0 }, p1: { a: 12, b: -76, c: 8, d: 0, e: 0 }, lunge: true,
    say: ['Long split stance, torso tall, hands on hips or by your sides.', 'Drop straight down, not forward.', 'Bottom: front knee about 90°, back knee just above the floor, torso nearly upright.', 'Push through the front heel back to the start.'],
    marks: [{ k: 'angle', j: ['an', 'kn', 'hip'], label: 'Front knee', aim: '≈ 90°' }, { k: 'lean', j: ['hip', 'sh'], label: 'Torso', aim: 'under 25°', bad: 35 }],
    rules: [['Depth', 'Front knee about 90°, under 108°.'], ['Torso', 'Tall, under 25° of lean.'], ['Balance', 'Front knee over the ankle, weight in the heel.'], ['Tempo', 'Controlled, no dropping.']],
  },
  deadlift: {
    icon: '🏗️', name: 'Deadlift', p0: { a: 0, b: 0, c: 0, d: 0, e: 0 }, p1: { a: 12, b: -45, c: 62, d: 0, e: 0 }, prop: 'plate', hang: true,
    say: ['Bar over mid-foot, stand tall, lats tight.', 'Push the hips back. The bar slides down the thighs, shins stay near vertical.', 'Bottom: hinge so the torso is about 45–65°, back flat, bar touching the legs.', 'Drive the floor away and finish tall. Hips through, no leaning back.'],
    marks: [{ k: 'angle', j: ['sh', 'hip', 'kn'], label: 'Hip hinge', aim: 'drives the lift' }, { k: 'lean', j: ['hip', 'sh'], label: 'Torso', aim: '45–65° at the bottom', bad: 75 }, { k: 'lean', j: ['an', 'kn'], label: 'Shin', aim: 'near vertical' }, { k: 'plumb', j: 'mid', label: 'Bar over mid-foot' }],
    rules: [['Hinge', 'Hips move back more than the knees bend. A knee under 100° means you are squatting it.'], ['Lockout', 'Hip 165°+ at the top.'], ['Back', 'Flat. Torso not flatter than about 75°.'], ['Bar path', 'Straight up over mid-foot.']],
  },
  rdl: {
    name: 'Romanian deadlift', icon: '🏋️‍♀️', p0: { a: 0, b: 0, c: 0 }, p1: { a: 6, b: -14, c: 78 }, prop: 'plate', hang: true,
    say: ['Stand tall holding the bar, knees soft, shoulders back.', 'Push the hips straight back. Knees stay softly bent, the bar slides down the thighs.', 'Bottom: a deep stretch in the hamstrings, back flat, torso nearly parallel to the floor.', 'Squeeze your glutes and drive the hips forward to stand tall.'],
    marks: [{ k: 'angle', j: ['an', 'kn', 'hip'], label: 'Knee', aim: 'soft, about 160°' }, { k: 'lean', j: ['hip', 'sh'], label: 'Torso', aim: 'hinge to 70–80°' }, { k: 'plumb', j: 'mid', label: 'Bar over mid-foot' }],
    rules: [['Knees', 'A small fixed bend, about 155–165°. Not a squat.'], ['Hinge', 'Hips travel back. Stop when the hamstrings are fully stretched.'], ['Back', 'Flat from head to tailbone, no rounding.'], ['Bar path', 'Stays touching the legs, straight over mid-foot.']],
  },
  row: {
    name: 'Bent-over row', icon: '🚣', p0: { a: 8, b: -22, c: 50, d: 0, e: 0 }, p1: { a: 8, b: -22, c: 50, d: -78, e: -8 }, prop: 'db',
    say: ['Hinge to about 45°, knees soft, back flat, arms hanging straight.', 'Pull the elbows back towards your hips, not your chest.', 'Top: elbows past the torso, about 90°, squeeze the shoulder blades together.', 'Lower slowly to a full stretch. The torso does not move.'],
    marks: [{ k: 'angle', j: ['sh', 'el', 'wr'], label: 'Elbow', aim: '≈ 90° at the top' }, { k: 'lean', j: ['hip', 'sh'], label: 'Torso', aim: 'hold 45–60°, no bouncing' }],
    rules: [['Torso', 'Fixed at 45–60°. If it rises, the weight is too heavy.'], ['Elbows', 'Drive back to the hips, past the line of the body.'], ['Squeeze', 'Shoulder blades together at the top, 1 s pause.'], ['Tempo', '1 s up, 2 s down.']],
  },
  kbswing: {
    name: 'Kettlebell swing', icon: '🔔', p0: { a: 10, b: -45, c: 62, d: -28, e: -28 }, p1: { a: 0, b: 0, c: 0, d: 90, e: 90 }, prop: 'kb', inv: true,
    say: ['Hike the bell back between your legs: hips back, shins vertical, back flat.', 'Snap the hips forward hard. The arms are just ropes.', 'Top: stand tall, glutes squeezed, bell floats to chest height, arms straight.', 'Let the bell fall and hinge again just before it hits your hips.'],
    marks: [{ k: 'angle', j: ['sh', 'hip', 'kn'], label: 'Hip', aim: 'hinge → 180° snap' }, { k: 'lean', j: ['hip', 'sh'], label: 'Torso', aim: 'vertical at the top' }],
    rules: [['Power', 'From the hip snap, not from lifting the arms.'], ['Hinge', 'Hips back, not a squat. Knees only slightly bent.'], ['Top', 'Plank standing: glutes and abs tight, no leaning back.'], ['Height', 'Bell at chest height, arms in line with the body.']],
  },
  bridge: {
    name: 'Glute bridge', icon: '🌉', mode: 'bridge', p0: { h: 0 }, p1: { h: 0.12 }, inv: true, ox: 0.74,
    say: ['Lie on your back, knees bent, feet flat, hip-width apart.', 'Press through your heels and lift the hips.', 'Top: a straight line from shoulders to knees, hip about 180°. Squeeze for 2 seconds.', 'Lower slowly, one vertebra at a time.'],
    marks: [{ k: 'angle', j: ['sh', 'hip', 'kn'], label: 'Hip', aim: '≈ 180° at the top' }, { k: 'angle', j: ['hip', 'kn', 'an'], label: 'Knee', aim: '≈ 90°' }],
    rules: [['Top', 'Shoulders, hips and knees in one line. Don’t arch past it.'], ['Feet', 'Heels about a hand away from your bottom, knee about 90° at the top.'], ['Squeeze', 'Glutes do the work. Hold the top for 2 s.'], ['Ribs', 'Keep them down so the low back doesn’t take over.']],
  },
  plank: {
    name: 'Forearm plank', icon: '🧱', mode: 'forearm', p0: { g: 77.5 }, p1: { g: 78.5 }, static: true, ox: 0.16,
    say: ['Forearms on the floor, elbows right under the shoulders.', 'Squeeze your glutes and brace the belly as if about to be poked.', 'Hold one straight line from head to heels: body line about 180°.', 'Breathe slowly. Stop when the hips start to drop.'],
    marks: [{ k: 'angle', j: ['sh', 'hip', 'an'], label: 'Body line', aim: '170–180°' }, { k: 'angle', j: ['hip', 'sh', 'el'], label: 'Shoulder', aim: 'elbow under shoulder ≈ 90°' }],
    rules: [['Line', 'Shoulder–hip–ankle 170–180°. Not sagging, not piked.'], ['Elbows', 'Directly under the shoulders.'], ['Head', 'Neutral, eyes on the floor just ahead of the hands.'], ['Time', 'Quality first: stop before the form breaks.']],
  },
  wallsit: {
    name: 'Wall sit', icon: '🧱', p0: { a: 0, b: -88, c: 0, d: 90, e: 90 }, p1: { a: 0, b: -90, c: 0, d: 90, e: 90 }, static: true, wall: true,
    say: ['Back flat against the wall, feet out in front.', 'Slide down until the thighs are parallel to the floor.', 'Hold: knee about 90°, shins vertical, back flat on the wall.', 'Breathe, keep the weight in your heels, and hold.'],
    marks: [{ k: 'angle', j: ['an', 'kn', 'hip'], label: 'Knee', aim: '≈ 90°' }, { k: 'angle', j: ['kn', 'hip', 'sh'], label: 'Hip', aim: '≈ 90°' }],
    rules: [['Depth', 'Thighs parallel, knee and hip both about 90°.'], ['Shins', 'Vertical: ankles right under the knees.'], ['Back', 'Whole back and head on the wall.'], ['Hands', 'Off the thighs, no pushing.']],
  },
  calf: {
    name: 'Calf raise', icon: '🦶', p0: { lift: 0, a: 0, b: 0, c: 0, d: 0, e: 0 }, p1: { lift: 0.065, a: 0, b: 0, c: 0, d: 0, e: 0 }, inv: true, heel: true,
    say: ['Stand tall, feet hip-width, weight on the balls of the feet.', 'Rise straight up onto your toes, ankles not rolling out.', 'Top: as high as you can go, pause for 1 second.', 'Lower slowly all the way down to a full stretch.'],
    marks: [{ k: 'angle', j: ['kn', 'an', 'toe'], label: 'Ankle', aim: 'full rise, pause' }, { k: 'lean', j: ['an', 'sh'], label: 'Body', aim: 'straight, no lean' }],
    rules: [['Height', 'Full rise with a 1 s squeeze at the top.'], ['Range', 'All the way down every rep.'], ['Ankles', 'Straight, not rolling to the little toes.'], ['Tempo', '1 s up, 1 s hold, 2 s down.']],
  },
  pullup: {
    name: 'Pull-up', icon: '🧗', p0: { lift: 0, a: 0, b: 0, c: 4 }, p1: { lift: 0.23, a: 0, b: 0, c: 6 }, inv: true, bar: true, scale: 0.6,
    say: ['Hang from the bar, arms straight, shoulders pulled down away from the ears.', 'Pull the elbows down towards your ribs. Chest leads.', 'Top: chin clears the bar, elbows tucked, no kicking.', 'Lower under control all the way to a dead hang.'],
    marks: [{ k: 'angle', j: ['sh', 'el', 'wr'], label: 'Elbow', aim: '≈ 170° → 50°' }, { k: 'lean', j: ['hip', 'sh'], label: 'Body', aim: 'under 15° of swing' }],
    rules: [['Range', 'Dead hang at the bottom, chin over the bar at the top.'], ['No kip', 'Legs still, no swinging.'], ['Shoulders', 'Pulled down first, away from the ears.'], ['Tempo', '1 s up, 2–3 s down.']],
  },
  tricep: {
    name: 'Overhead tricep extension', icon: '🔺', p0: { a: 0, b: 0, c: 0, d: 172, e: 172 }, p1: { a: 0, b: 0, c: 0, d: 172, e: 322 }, prop: 'db',
    say: ['Stand tall, hold the weight overhead, arms straight, biceps by the ears.', 'Bend only at the elbow, lowering the weight behind your head.', 'Bottom: elbow about 40°, upper arms still pointing straight up.', 'Straighten the arms fully without the elbows flaring.'],
    marks: [{ k: 'angle', j: ['sh', 'el', 'wr'], label: 'Elbow', aim: '≈ 175° → 40°' }, { k: 'lean', j: ['sh', 'el'], label: 'Upper arm', aim: 'stays vertical, under 15°' }],
    rules: [['Upper arm', 'Stays vertical by the ears. Only the forearm moves.'], ['Range', 'Deep stretch behind the head, full lockout overhead.'], ['Ribs', 'Down. Don’t arch the back to move the weight.'], ['Elbows', 'Point forward, not flared out.']],
  },
  goblet: {
    name: 'Goblet squat', icon: '🏺', p0: { a: 0, b: 0, c: 3, d: 25, e: 165 }, p1: { a: 30, b: -64, c: 28, d: 25, e: 165 }, prop: 'kb', armRel: true,
    say: ['Hold the bell at your chest, elbows pointing down, feet a little wider than hips.', 'Sit down between your heels. The elbows travel inside the knees.', 'Bottom: thighs at least parallel, chest tall: the front-loaded weight keeps you more upright, about 25–30°.', 'Drive up through the whole foot, keep the bell close.'],
    marks: [{ k: 'angle', j: ['an', 'kn', 'hip'], label: 'Knee', aim: '≈ 90° or lower' }, { k: 'lean', j: ['hip', 'sh'], label: 'Torso', aim: '20–35°, more upright', bad: 45 }],
    rules: [['Upright', 'The weight in front lets you stay taller than a back squat.'], ['Depth', 'At least parallel, deeper if your heels stay down.'], ['Elbows', 'Inside the knees at the bottom, pushing the knees out.'], ['Bell', 'Stays touching the chest the whole rep.']],
  },
  goodmorning: {
    name: 'Good morning', icon: '🌅', p0: { a: 0, b: 0, c: 0, d: -35, e: 175 }, p1: { a: 6, b: -16, c: 72, d: -35, e: 175 }, prop: 'bar', armRel: true,
    say: ['Bar on the upper back, feet hip-width, knees soft.', 'Bow forward from the hips, pushing them back.', 'Bottom: torso about 70° forward, back flat, hamstrings stretched.', 'Drive the hips forward to stand tall again.'],
    marks: [{ k: 'angle', j: ['sh', 'hip', 'kn'], label: 'Hip', aim: 'hinge to ≈ 100°' }, { k: 'lean', j: ['hip', 'sh'], label: 'Torso', aim: '60–80° at the bottom' }],
    rules: [['Hinge', 'Movement comes from the hips, knees stay softly bent.'], ['Back', 'Flat. Stop before the low back rounds.'], ['Load', 'Light. It is a hamstring and back accessory.'], ['Tempo', '2–3 s down, 1 s up.']],
  },
  bulgarian: {
    name: 'Bulgarian split squat', icon: '🪑', p0: { a: 0, b: 0, c: 4 }, p1: { a: 12, b: -78, c: 14 }, lunge: true, box: true,
    say: ['Back foot laces-down on a bench, front foot a long step ahead.', 'Drop the back knee straight down towards the floor.', 'Bottom: front knee about 90°, front shin near vertical, slight forward lean is fine.', 'Drive through the front heel to stand up.'],
    marks: [{ k: 'angle', j: ['an', 'kn', 'hip'], label: 'Front knee', aim: '≈ 90°' }, { k: 'lean', j: ['hip', 'sh'], label: 'Torso', aim: '5–20° forward', bad: 35 }],
    rules: [['Stance', 'Long enough that the front knee stays roughly over the ankle.'], ['Depth', 'Back knee close to the floor, front thigh parallel.'], ['Balance', 'Weight about 80% on the front leg.'], ['Hips', 'Square to the front, no twisting.']],
  },
  pushpress: {
    name: 'Push press', icon: '🚀', inv: true, prop: 'barTop',
    custom: (k) => { const dip = k < 0.3 ? Math.sin((k / 0.3) * Math.PI) : 0, pr = k < 0.18 ? 0 : ease((k - 0.18) / 0.82); return { a: 18 * dip, b: -30 * dip, c: 0, d: 85 + 91 * pr, e: 180 }; },
    say: ['Bar in the front rack on your shoulders, elbows slightly forward.', 'Dip: bend the knees to about 130°, torso stays straight up.', 'Drive: snap the legs straight and press the bar to a full lockout overhead.', 'Lower the bar back to the shoulders and reset.'],
    marks: [{ k: 'angle', j: ['an', 'kn', 'hip'], label: 'Knee dip', aim: '≈ 130° in the dip' }, { k: 'angle', j: ['sh', 'el', 'wr'], label: 'Elbow', aim: '≈ 175° at lockout' }, { k: 'plumb', j: 'mid', label: 'Bar over mid-foot' }],
    rules: [['Dip', 'Short and straight down, knees to about 130°. Heels stay down.'], ['Drive', 'Legs start the bar, arms finish it.'], ['Lockout', 'Elbows straight, bar over mid-foot, biceps by the ears.'], ['Torso', 'Vertical in the dip, no forward lean.']],
  },
  dip: {
    name: 'Dip', icon: '⬇️', p0: { drop: 0, c: 8 }, p1: { drop: 0.1, c: 18 }, mode: 'dip',
    say: ['Support yourself on the bars, arms straight, shoulders down.', 'Lean slightly forward and bend the elbows backwards.', 'Bottom: elbows about 90°, shoulders just below the elbows, no deeper.', 'Press back up to straight arms.'],
    marks: [{ k: 'angle', j: ['sh', 'el', 'wr'], label: 'Elbow', aim: '≈ 90° at the bottom' }, { k: 'lean', j: ['hip', 'sh'], label: 'Torso', aim: '10–30° forward' }],
    rules: [['Depth', 'Elbows to about 90°. Deeper stresses the shoulders.'], ['Shoulders', 'Pulled down, away from the ears.'], ['Lean', 'A little forward for chest, upright for triceps.'], ['Tempo', 'Controlled, no bouncing at the bottom.']],
  },
  crunch: {
    name: 'Crunch', icon: '🔄', p0: { th: 0 }, p1: { th: 32 }, mode: 'crunch', inv: true, ox: 0.74,
    say: ['Lie on your back, knees bent, feet flat, hands lightly at your temples or across your chest.', 'Breathe out and curl the ribs towards the hips.', 'Top: shoulder blades off the floor, about 30°. Low back stays down.', 'Lower slowly. Don’t pull on your neck.'],
    marks: [{ k: 'angle', j: ['kn', 'hip', 'sh'], label: 'Hip', aim: 'curl, ≈ 30° off the floor' }],
    rules: [['Range', 'Shoulder blades just off the floor. It is a curl, not a sit-up.'], ['Neck', 'Chin a fist away from the chest, hands don’t pull.'], ['Low back', 'Stays on the floor.'], ['Breath', 'Out on the way up.']],
  },
  frontsquat: {
    name: 'Front squat', icon: '🏋️', p0: { a: 0, b: 0, c: 3, d: 30, e: 170 }, p1: { a: 34, b: -66, c: 22, d: 30, e: 170 }, prop: 'front', armRel: true,
    say: ['Bar resting on the front of the shoulders, elbows high, fingertips under the bar.', 'Sit straight down between the heels. Elbows stay up.', 'Bottom: thighs parallel or lower, torso nearly upright, about 20°.', 'Drive up leading with the elbows, chest tall.'],
    marks: [{ k: 'angle', j: ['an', 'kn', 'hip'], label: 'Knee', aim: '≈ 90° or lower' }, { k: 'lean', j: ['hip', 'sh'], label: 'Torso', aim: 'upright, 15–25°', bad: 35 }],
    rules: [['Elbows', 'High and forward so the bar stays on the shoulders.'], ['Torso', 'More upright than a back squat, around 15–25°.'], ['Depth', 'Thighs parallel or below.'], ['Knees', 'Travel forward over the toes. That is normal here.']],
  },
  ohsquat: {
    name: 'Overhead squat', icon: '🙆', p0: { a: 0, b: 0, c: 2, d: 178, e: 178 }, p1: { a: 34, b: -64, c: 18, d: 178, e: 178 }, prop: 'barTop', armRel: false,
    say: ['Bar locked out overhead with a wide grip, arms straight, armpits forward.', 'Sit down slowly, keeping the bar over the middle of the foot.', 'Bottom: thighs parallel, torso tall, bar still stacked over the mid-foot.', 'Stand up without letting the bar drift forward.'],
    marks: [{ k: 'angle', j: ['an', 'kn', 'hip'], label: 'Knee', aim: '≈ 90°' }, { k: 'lean', j: ['hip', 'sh'], label: 'Torso', aim: 'upright, under 20°', bad: 30 }, { k: 'plumb', j: 'mid', label: 'Bar over mid-foot' }],
    rules: [['Bar path', 'Straight up and down over mid-foot.'], ['Arms', 'Locked, pressing up into the bar the whole time.'], ['Torso', 'Very upright. If you fold, the bar falls forward.'], ['Mobility', 'Needs open shoulders and ankles. Start with a stick.']],
  },
  jumpsquat: {
    name: 'Jump squat', icon: '🦘', prop: null, inv: true,
    custom: (k) => { const sq = k < 0.55 ? ease(k / 0.55) : Math.max(0, 1 - ease((k - 0.55) / 0.2)), air = k > 0.72 ? ease((k - 0.72) / 0.28) : 0; return { a: 28 * sq, b: -55 * sq, c: 5 + 30 * sq, d: 20 - 50 * sq + 150 * air, e: 20 - 50 * sq + 150 * air, lift: 0.16 * air }; },
    say: ['Feet shoulder-width, arms ready.', 'Dip into a half squat, arms swinging back.', 'Explode: drive through the floor and swing the arms up.', 'Land softly on the balls of the feet, knees bent, straight into the next rep.'],
    marks: [{ k: 'angle', j: ['an', 'kn', 'hip'], label: 'Knee', aim: '≈ 100° in the dip' }, { k: 'lean', j: ['hip', 'sh'], label: 'Torso', aim: 'chest up' }],
    rules: [['Landing', 'Soft and quiet, knees bent, never locked.'], ['Knees', 'Track over the toes on take-off and landing.'], ['Dip', 'A quick half squat. Speed matters more than depth.'], ['Volume', 'Quality over quantity: stop when you land loudly.']],
  },
  hipthrust: {
    name: 'Hip thrust', icon: '🍑', mode: 'bridge', bench: true, p0: { h: 0 }, p1: { h: 0.12 }, inv: true, ox: 0.74,
    say: ['Upper back on a bench, feet flat, bar or weight over the hips.', 'Tuck the chin and drive the hips up through the heels.', 'Top: shoulders, hips and knees in one line, shins vertical, hard glute squeeze.', 'Lower under control until the hips nearly touch the floor.'],
    marks: [{ k: 'angle', j: ['sh', 'hip', 'kn'], label: 'Hip', aim: '≈ 180° at the top' }, { k: 'angle', j: ['hip', 'kn', 'an'], label: 'Knee', aim: '≈ 90° at the top' }],
    rules: [['Top', 'Flat line from shoulders to knees. Don’t over-arch.'], ['Shins', 'Vertical at the top: move the feet until they are.'], ['Chin', 'Tucked, eyes forward, ribs down.'], ['Pause', 'Hold the squeeze for 1–2 s.']],
  },
  frontraise: {
    name: 'Front raise', icon: '🫴', p0: { a: 0, b: 0, c: 0, d: 4, e: 4 }, p1: { a: 0, b: 0, c: 0, d: 90, e: 92 }, prop: 'db', inv: true,
    say: ['Stand tall, light dumbbells in front of the thighs.', 'Raise the arms forward with a soft bend in the elbow.', 'Top: hands at shoulder height, arms parallel to the floor, no higher.', 'Lower slowly, no swinging.'],
    marks: [{ k: 'leandn', j: ['sh', 'el'], label: 'Arm', aim: '≈ 90° at the top' }, { k: 'lean', j: ['hip', 'sh'], label: 'Torso', aim: 'still, under 5°' }],
    rules: [['Height', 'Shoulder height is enough.'], ['Torso', 'No leaning back to swing the weight up.'], ['Elbows', 'Soft, fixed bend.'], ['Load', 'Light: the front shoulder is small.']],
  },
  inclinepush: {
    name: 'Incline push-up', icon: '📐', p0: { g: 49 }, p1: { g: 61 }, plank: true, hands: 0.2,
    say: ['Hands on a bench, under the shoulders, body in one straight line.', 'Lower the chest towards the edge of the bench.', 'Bottom: elbows about 90°, body still straight.', 'Press back up to straight arms. Lower the bench as you get stronger.'],
    marks: [{ k: 'angle', j: ['sh', 'el', 'wr'], label: 'Elbow', aim: '≈ 90° down' }, { k: 'angle', j: ['sh', 'hip', 'an'], label: 'Body line', aim: '170–180°' }],
    rules: [['Line', 'Straight from head to heels.'], ['Elbows', 'About 45° from the body.'], ['Progress', 'Lower the surface step by step towards the floor.'], ['Range', 'Chest to the bench edge every rep.']],
  },
  kneepush: {
    name: 'Knee push-up', icon: '🧎', p0: { g: 54 }, p1: { g: 69 }, plank: true, knees: true,
    say: ['Knees on the floor, hands under the shoulders.', 'Keep one straight line from head to knees.', 'Bottom: chest a fist from the floor, elbows about 90°.', 'Press up, hips moving with the shoulders.'],
    marks: [{ k: 'angle', j: ['sh', 'el', 'wr'], label: 'Elbow', aim: '≈ 90° down' }, { k: 'angle', j: ['sh', 'hip', 'kn'], label: 'Body line', aim: '170–180°' }],
    rules: [['Line', 'Head to knees straight. No bum in the air.'], ['Depth', 'Chest close to the floor.'], ['Elbows', 'About 45° from the body.'], ['Next step', 'Move to incline or full push-ups.']],
  },
  climber: {
    name: 'Mountain climber', icon: '⛰️', p0: { g: 73, kd: 0 }, p1: { g: 73, kd: 1 }, plank: true, climber: true,
    say: ['High plank: hands under shoulders, body straight.', 'Drive one knee towards your chest.', 'Knee under the hips, hips stay level, back flat.', 'Return the foot and switch legs. Keep the shoulders over the hands.'],
    marks: [{ k: 'angle', j: ['sh', 'hip', 'kn'], label: 'Knee drive', aim: 'knee under the hips' }],
    rules: [['Hips', 'Level with the shoulders, not piked up.'], ['Shoulders', 'Stacked over the wrists.'], ['Speed', 'Controlled first, then faster.'], ['Breath', 'Steady, don’t hold it.']],
  },
  superman: {
    name: 'Superman', icon: '🦸', mode: 'prone', p0: { lift: 0 }, p1: { lift: 0.08 }, inv: true, ox: 0.5,
    say: ['Lie face down, arms reaching overhead.', 'Squeeze the glutes and lift arms, chest and legs together.', 'Top: a long gentle arch, eyes on the floor, hold 2 seconds.', 'Lower slowly and reset.'],
    marks: [{ k: 'angle', j: ['an', 'hip', 'sh'], label: 'Back arch', aim: 'gentle, ≈ 160–170°' }],
    rules: [['Neck', 'Long, eyes down. Don’t crane up.'], ['Height', 'A few centimetres is enough.'], ['Glutes', 'Squeeze them to protect the low back.'], ['Hold', '2–3 s at the top.']],
  },
  birddog: {
    name: 'Bird dog', icon: '🐕', mode: 'quad', p0: { x: 0 }, p1: { x: 1 }, inv: true, ox: 0.5,
    say: ['On hands and knees: hands under shoulders, knees under hips, back flat.', 'Reach one arm forward and the opposite leg back.', 'Top: arm and leg in line with the back. Hips stay level.', 'Return slowly and switch sides.'],
    marks: [{ k: 'angle', j: ['wr', 'sh', 'hip'], label: 'Arm reach', aim: '≈ 180°, in line' }, { k: 'angle', j: ['sh', 'hip', 'ran'], label: 'Leg reach', aim: '≈ 180°, in line' }],
    rules: [['Level', 'Imagine a glass of water on your back.'], ['Reach', 'Long, not high. Arm and leg only to body height.'], ['Core', 'Braced so the hips don’t rotate.'], ['Tempo', 'Slow, 2 s hold each side.']],
  },
  stepup: {
    name: 'Step-up', icon: '🪜', mode: 'stepup', p0: { k: 0 }, p1: { k: 1 }, inv: true,
    say: ['Whole front foot on the box, chest tall.', 'Push through the front heel. Don’t bounce off the back foot.', 'Top: stand fully on the box, front knee and hip straight.', 'Step down slowly with the same leg leading.'],
    marks: [{ k: 'angle', j: ['an', 'kn', 'hip'], label: 'Front knee', aim: '≈ 90° start → 180° top' }, { k: 'lean', j: ['hip', 'sh'], label: 'Torso', aim: 'slight lean, under 25°' }],
    rules: [['Foot', 'The whole front foot on the box, not just the toes.'], ['Drive', 'Front leg does the work. Back foot only balances.'], ['Knee', 'Tracks over the toes, no caving in.'], ['Height', 'Box about knee height or lower.']],
  },
  kickback: {
    name: 'Glute kickback', icon: '🐴', mode: 'quad', kick: true, p0: { x: 0 }, p1: { x: 1 }, inv: true, ox: 0.5,
    say: ['On hands and knees, back flat, core braced.', 'Keep the knee bent at 90° and drive the heel up towards the ceiling.', 'Top: thigh in line with the back, squeeze the glute. No arching.', 'Lower the knee back under the hip with control.'],
    marks: [{ k: 'angle', j: ['sh', 'hip', 'rkn'], label: 'Hip', aim: '≈ 180° at the top' }, { k: 'angle', j: ['hip', 'rkn', 'ran'], label: 'Knee', aim: 'held at ≈ 90°' }],
    rules: [['Height', 'Thigh to back height only. Higher means arching.'], ['Back', 'Flat. Imagine a glass of water on it.'], ['Knee', 'Stays bent about 90°.'], ['Squeeze', 'Pause 1 s at the top.']],
  },
  deadbug: {
    name: 'Dead bug', icon: '🪲', mode: 'deadbug', p0: { x: 0 }, p1: { x: 1 }, inv: true, ox: 0.5,
    say: ['On your back, arms straight up, knees bent at 90° over the hips.', 'Press the low back into the floor.', 'Reach one arm overhead and the opposite leg out long, just above the floor.', 'Return slowly and switch sides. The low back never lifts.'],
    marks: [{ k: 'angle', j: ['sh', 'hip', 'rkn'], label: 'Leg reach', aim: 'long, ≈ 170°' }],
    rules: [['Low back', 'Flat on the floor the whole time.'], ['Slow', '3 s to reach, 3 s to return.'], ['Range', 'Only as low as you can keep the back down.'], ['Breath', 'Breathe out as you reach.']],
  },
  legraise: {
    name: 'Lying leg raise', icon: '🦿', mode: 'legraise', p0: { th: 4 }, p1: { th: 85 }, inv: true, ox: 0.5,
    say: ['Lie on your back, legs straight, hands by your sides or under your hips.', 'Brace and lift both legs together, knees soft.', 'Top: legs vertical, about 90° at the hip.', 'Lower slowly, stopping just above the floor if your back starts to arch.'],
    marks: [{ k: 'angle', j: ['sh', 'hip', 'kn'], label: 'Hip', aim: '≈ 90° at the top' }],
    rules: [['Low back', 'Pressed into the floor.'], ['Tempo', 'Lower for 3 seconds.'], ['Knees', 'Soft, but not tucking.'], ['Range', 'Stop short of the floor if the back lifts.']],
  },
  bench: {
    name: 'Bench press', icon: '🛏️', mode: 'bench', p0: { y: 0 }, p1: { y: 1 }, prop: 'barTop', ox: 0.55,
    say: ['Lie on the bench, eyes under the bar, feet flat, shoulder blades squeezed.', 'Lower the bar to the lower chest, elbows about 45° from the body.', 'Bottom: bar touches the chest, forearms vertical.', 'Press up to lockout over the shoulders.'],
    marks: [{ k: 'angle', j: ['sh', 'el', 'wr'], label: 'Elbow', aim: '≈ 80° down → 175° up' }],
    rules: [['Setup', 'Shoulder blades pinned back and down.'], ['Touch', 'Lower chest, no bouncing.'], ['Forearms', 'Vertical at the bottom.'], ['Feet', 'Flat and driving into the floor. Bum stays on the bench.']],
  },
  wallpush: {
    name: 'Wall push-up', icon: '🧱', p0: { g: 18 }, p1: { g: 26 }, plank: true, wallPush: true,
    say: ['Hands on the wall at shoulder height, body straight, feet back.', 'Bend the elbows and bring the chest towards the wall.', 'Bottom: nose near the wall, elbows about 90°, body still straight.', 'Push the wall away to straight arms.'],
    marks: [{ k: 'angle', j: ['sh', 'el', 'wr'], label: 'Elbow', aim: '≈ 90° at the bottom' }, { k: 'angle', j: ['sh', 'hip', 'an'], label: 'Body line', aim: '170–180°' }],
    rules: [['Line', 'Straight from head to heels.'], ['Hands', 'Shoulder height and width.'], ['Feet', 'Further back makes it harder.'], ['Best for', 'Beginners, seniors, warm-ups.']],
  },
  pulldown: {
    name: 'Lat pulldown', icon: '⏬', mode: 'seated', p0: { y: 0 }, p1: { y: 1 }, ox: 0.5,
    say: ['Sit tall, thighs locked under the pad, wide grip on the bar.', 'Pull the elbows down and back, chest up.', 'Bottom: bar at the upper chest, elbows by your ribs, slight lean back.', 'Let the bar rise slowly to straight arms.'],
    marks: [{ k: 'angle', j: ['sh', 'el', 'wr'], label: 'Elbow', aim: '≈ 170° → 60°' }, { k: 'lean', j: ['hip', 'sh'], label: 'Torso', aim: 'lean back under 20°' }],
    rules: [['Path', 'Bar to the upper chest, not behind the neck.'], ['Lean', 'Slightly back, about 10–20°, no swinging.'], ['Elbows', 'Drive down to the ribs.'], ['Tempo', '1 s down, 2 s up.']],
  },
  highknees: {
    name: 'High knees', icon: '🏃', mode: 'march', p0: { x: 0 }, p1: { x: 1 }, inv: true,
    say: ['Stand tall, core braced, arms bent at 90°.', 'Drive one knee up to hip height.', 'Top: thigh parallel to the floor, standing leg tall, opposite arm forward.', 'Switch legs. Land softly on the balls of the feet.'],
    marks: [{ k: 'angle', j: ['sh', 'hip', 'kn'], label: 'Hip', aim: '≈ 90°, thigh parallel' }, { k: 'lean', j: ['hip', 'sh'], label: 'Torso', aim: 'tall, under 10°' }],
    rules: [['Height', 'Thigh up to hip height.'], ['Posture', 'Tall chest, no leaning back.'], ['Landing', 'Light, on the balls of the feet.'], ['Arms', 'Pump with the legs, opposite arm forward.']],
  },
};

export function phaseOf(t) { // 0..1 loop → { k: 0..1 depth, seg }
  if (t < 0.12) return { k: 0, seg: 0 };
  if (t < 0.48) return { k: ease((t - 0.12) / 0.36), seg: 1 };
  if (t < 0.62) return { k: 1, seg: 2 };
  if (t < 0.94) return { k: 1 - ease((t - 0.62) / 0.32), seg: 3 };
  return { k: 0, seg: 0 };
}

export function pose(key, k) {
  const f = FORM[key], P = {}; const cp = f.custom ? f.custom(k) : null; const S = (n) => (cp ? cp[n] || 0 : lerp((f.p0 || {})[n] || 0, (f.p1 || {})[n] || 0, k));
  if (f.mode === 'bridge') {
    const h = S('h'); P.an = [0, 0]; P.toe = [0.07, 0]; P.sh = f.bench ? [-0.5, -0.2] : [-0.5, -0.03]; P.head = f.bench ? [-0.56, -0.29] : [-0.6, -0.04];
    if (f.bench) { const kn = [0, -L.shin]; P.hip = [-0.3 + h * 0.4, -0.06 - h * 1.6]; P.kn = ik(P.an, P.hip, L.shin, L.thigh, 1); P.el = [-0.44, -0.12]; P.wr = [-0.3, -0.16]; P.benchP = true; P.mid = null; return P; }
    P.hip = [-0.24 + h * 0.09, -0.03 - h]; P.kn = ik(P.an, P.hip, L.shin, L.thigh, 1);
    P.el = [-0.36, -0.01]; P.wr = [-0.22, -0.01]; P.mid = null; return P;
  }
  if (f.mode === 'stepup') {
    const k2 = S('k'); P.an = [0.02, -0.2]; P.toe = [0.1, -0.2];
    const a = lerp(18, 0, k2), b = lerp(-74, 0, k2); P.kn = up(P.an, L.shin, a); P.hip = up(P.kn, L.thigh, b); P.sh = up(P.hip, L.torso, lerp(22, 3, k2)); P.head = up(P.sh, L.head, lerp(14, 2, k2));
    P.ran = [lerp(-0.3, -0.05, k2), lerp(0, -0.12, k2)]; P.rtoe = [P.ran[0] + 0.07, lerp(0, -0.1, k2)]; P.rkn = ik(P.hip, P.ran, L.thigh, L.shin, -1);
    P.el = dn(P.sh, L.upper, lerp(-20, 15, k2)); P.wr = dn(P.el, L.fore, lerp(30, 60, k2)); P.boxes = [[-0.12, -0.2, 0.2, 0]]; P.mid = null; return P;
  }
  if (f.mode === 'deadbug') {
    const x = S('x'); P.hip = [0, -0.05]; P.sh = [-0.3, -0.05]; P.head = [-0.4, -0.06];
    P.el = [lerp(-0.3, -0.45, x), lerp(-0.22, -0.13, x)]; P.wr = [lerp(-0.3, -0.6, x), lerp(-0.37, -0.1, x)];
    P.kn = [0.02, -0.3]; P.an = [0.27, -0.3]; P.toe = [0.31, -0.34];
    P.rkn = [lerp(0.02, 0.25, x), lerp(-0.3, -0.12, x)]; P.ran = [lerp(0.27, 0.5, x), lerp(-0.3, -0.1, x)]; P.rtoe = [P.ran[0] + 0.03, P.ran[1] - 0.05]; P.mid = null; return P;
  }
  if (f.mode === 'legraise') {
    const th = S('th') * R; P.hip = [0, -0.05]; P.sh = [-0.3, -0.05]; P.head = [-0.4, -0.06]; P.el = [-0.15, -0.03]; P.wr = [-0.02, -0.03];
    P.kn = [P.hip[0] + L.thigh * Math.cos(th), P.hip[1] - L.thigh * Math.sin(th)]; P.an = [P.hip[0] + (L.thigh + L.shin) * Math.cos(th), P.hip[1] - (L.thigh + L.shin) * Math.sin(th)];
    P.toe = [P.an[0] + 0.06 * Math.sin(th), P.an[1] - 0.06 * Math.cos(th)]; P.mid = null; return P;
  }
  if (f.mode === 'bench') {
    const y = S('y'); P.sh = [0, -0.27]; P.hip = [-0.3, -0.27]; P.head = [0.1, -0.29];
    P.kn = [-0.52, -0.24]; P.an = [-0.56, 0]; P.toe = [-0.49, 0];
    P.wr = [lerp(0.03, 0.06, y), lerp(-0.58, -0.43, y)]; P.el = ik(P.sh, P.wr, L.upper, L.fore, -1); P.boxes = [[-0.42, -0.25, 0.12, 0]]; P.mid = null; return P;
  }
  if (f.mode === 'seated') {
    const y = S('y'); P.hip = [0, -0.27]; P.kn = [0.25, -0.3]; P.an = [0.27, 0]; P.toe = [0.34, 0];
    P.sh = up(P.hip, L.torso, lerp(-4, -16, y)); P.head = up(P.sh, L.head, lerp(-2, -10, y));
    P.wr = [P.sh[0] + lerp(0.03, 0.14, y), lerp(P.sh[1] - 0.31, P.sh[1] - 0.07, y)]; P.el = ik(P.sh, P.wr, L.upper, L.fore, 1);
    P.bar = [P.wr[0], P.wr[1]]; P.barShort = true; P.cable = [P.wr[0], P.wr[1]]; P.boxes = [[-0.12, -0.25, 0.12, 0]]; P.mid = null; return P;
  }
  if (f.mode === 'march') {
    const x = S('x'); P.hip = [0, -0.5]; P.rkn = [0, -0.25]; P.ran = [0, 0]; P.rtoe = [0.08, 0];
    P.kn = dn(P.hip, L.thigh, 90 * x); P.an = dn(P.kn, L.shin, 0); P.toe = [P.an[0] + 0.07, P.an[1] + 0.01];
    P.sh = up(P.hip, L.torso, 3); P.head = up(P.sh, L.head, 2); P.el = dn(P.sh, L.upper, lerp(10, -35, x)); P.wr = dn(P.el, L.fore, lerp(100, 60, x)); P.mid = null; return P;
  }
  if (f.mode === 'prone') {
    const l = S('lift'); P.hip = [0, -0.05]; P.sh = [0.3, -0.055 - l * 0.5]; P.head = [0.4, -0.07 - l * 0.6];
    P.el = [0.46, -0.06 - l * 0.8]; P.wr = [0.6, -0.065 - l]; P.kn = [-0.25, -0.045 - l * 0.45]; P.an = [-0.5, -0.04 - l]; P.toe = [-0.54, -0.02 - l]; P.mid = null; return P;
  }
  if (f.mode === 'quad') {
    const x = S('x'); P.hip = [0, -0.27]; P.kn = [0.0, -0.02]; P.an = [-0.25, -0.03]; P.toe = [-0.3, 0];
    P.sh = [0.31, -0.29]; P.head = [0.41, -0.3];
    P.wr = [0.31 + 0.32 * x, -0.02 - 0.27 * x]; P.el = x > 0.02 ? [P.sh[0] + (P.wr[0] - P.sh[0]) * 0.53, P.sh[1] + (P.wr[1] - P.sh[1]) * 0.53] : [0.31, -0.15];
    if (f.kick) { P.wr = [0.31, -0.02]; P.el = [0.31, -0.15]; P.rkn = [lerp(0.0, -0.24, x), lerp(-0.02, -0.29, x)]; P.ran = [lerp(-0.25, -0.26, x), lerp(-0.03, -0.54, x)]; }
    else { P.rkn = [lerp(0.0, -0.25, x), lerp(-0.02, -0.27, x)]; P.ran = [lerp(-0.25, -0.5, x), lerp(-0.03, -0.27, x)]; } P.rtoe = [P.ran[0] - 0.04, P.ran[1] + 0.03]; P.mid = null; return P;
  }
  if (f.mode === 'crunch') {
    const th = S('th') * R; P.an = [0, 0]; P.toe = [0.07, 0]; P.hip = [-0.3, -0.04]; P.kn = ik(P.an, P.hip, L.shin, L.thigh, 1);
    P.sh = [P.hip[0] - L.torso * Math.cos(th), P.hip[1] - L.torso * Math.sin(th) - 0.01];
    const hd = th + 0.25; P.head = [P.sh[0] - L.head * Math.cos(hd) * 0.9, P.sh[1] - L.head * Math.sin(hd) - 0.03];
    P.el = [P.sh[0] + 0.1 * Math.cos(th), P.sh[1] - 0.1 * Math.sin(th) - 0.03]; P.wr = [P.sh[0] + 0.03, P.sh[1] - 0.05]; P.mid = null; return P;
  }
  if (f.mode === 'dip') {
    const drop = S('drop'), c = S('c'); P.an = [0.02, -0.2 + drop * -1 + 0.15]; P.an = [0.02, -0.05 - (0.15 - drop) - 0.12]; P.toe = [P.an[0] + 0.07, P.an[1] + 0.02];
    P.kn = up(P.an, L.shin, -8); P.hip = up(P.kn, L.thigh, 4); P.sh = up(P.hip, L.torso, c); P.head = up(P.sh, L.head, c * 0.6);
    const top = up(up(up([0.02, -0.32], L.shin, -8), L.thigh, 4), L.torso, 8);
    P.wr = [top[0] + 0.02, top[1] + L.upper + L.fore - 0.01]; P.el = ik(P.sh, P.wr, L.upper, L.fore, -1); P.bar = [P.wr[0], P.wr[1]]; P.barShort = true; P.mid = null; return P;
  }
  if (f.mode === 'forearm') {
    const g = S('g'); P.an = [0, 0]; P.toe = [0.06, 0];
    P.kn = up(P.an, L.shin, g); P.hip = up(P.kn, L.thigh, g); P.sh = up(P.hip, L.torso, g); P.head = up(P.sh, L.head, g + 6);
    P.sh = [P.sh[0], -L.upper]; P.hip = up(P.kn, L.thigh, g); P.el = [P.sh[0], 0]; P.wr = [P.sh[0] + L.fore, 0];
    const k2 = (-L.upper) / P.sh[1] || 1; P.kn = [P.kn[0], P.kn[1]]; P.head = [P.sh[0] + 0.09, P.sh[1] - 0.02]; P.mid = null;
    // straight line ankle → shoulder
    const v = [P.sh[0] - P.an[0], P.sh[1] - P.an[1]]; P.kn = [P.an[0] + v[0] * 0.33, P.an[1] + v[1] * 0.33]; P.hip = [P.an[0] + v[0] * 0.64 + (g - 78) * 0.004, P.an[1] + v[1] * 0.64 + (78 - g) * 0.01];
    return P;
  }
  if (f.plank) {
    const g = S('g'), hh = f.hands || 0;
    if (f.knees) { P.kn = [0, -0.02]; P.an = [-0.25, -0.04]; P.toe = [-0.3, -0.01]; P.hip = up(P.kn, L.thigh, g); P.sh = up(P.hip, L.torso, g); P.head = up(P.sh, L.head, g + 4);
      const top = up(up([0, -0.02], L.thigh, f.p0.g), L.torso, f.p0.g); P.wr = [top[0], 0]; P.el = ik(P.sh, P.wr, L.upper, L.fore, 1); P.mid = null; return P; }
    P.an = [0, 0]; P.toe = [0.06, 0];
    P.kn = up(P.an, L.shin, g); P.hip = up(P.kn, L.thigh, g); P.sh = up(P.hip, L.torso, g); P.head = up(P.sh, L.head, g + 4);
    const top = up(up(up([0, 0], L.shin, f.p0.g), L.thigh, f.p0.g), L.torso, f.p0.g);
    P.wr = f.wallPush ? [top[0] + L.upper + L.fore - 0.004, top[1]] : [top[0], -hh]; P.el = ik(P.sh, P.wr, L.upper, L.fore, f.wallPush ? -1 : 1); P.mid = null;
    if (f.wallPush) P.wallX = P.wr[0] + 0.02;
    if (hh) P.benchH = [top[0], -hh];
    if (f.climber) { const kd = S('kd'); P.rkn = P.kn; P.ran = P.an; P.rtoe = P.toe; const tgt = [lerp(0, P.hip[0] - 0.02, kd), lerp(0, -0.06, kd)]; P.an = tgt; P.toe = [tgt[0] + 0.06, tgt[1] + 0.02]; P.kn = ik(P.hip, P.an, L.thigh, L.shin, 1); }
    return P;
  }
  const lift = S('lift');
  P.an = [0, f.heel ? -lift : -lift]; P.toe = [0.08, f.heel ? 0 : -lift]; P.mid = [0.025, 0];
  if (f.bar) P.an = [0, -0.06 - lift], P.toe = [0.07, -0.03 - lift];
  P.kn = up(P.an, L.shin, S('a')); P.hip = up(P.kn, L.thigh, S('b')); P.sh = up(P.hip, L.torso, S('c')); P.head = up(P.sh, L.head, S('c') * 0.6);
  if (f.bar) { P.bar = [-0.05, -1.17]; P.wr = [0.07, -1.17]; P.el = ik(P.sh, P.wr, L.upper, L.fore, 1); if (Math.hypot(P.wr[0] - P.sh[0], P.wr[1] - P.sh[1]) >= L.upper + L.fore - 1e-3) { P.el = [(P.sh[0] + P.wr[0]) / 2, (P.sh[1] + P.wr[1]) / 2]; } P.mid = null; }
  else if (f.hang) { P.wr = [P.mid[0] + 0.005, Math.min(-0.02, P.sh[1] + L.upper + L.fore)]; P.el = ik(P.sh, P.wr, L.upper, L.fore, 1); if (Math.hypot(P.wr[0] - P.sh[0], P.wr[1] - P.sh[1]) > L.upper + L.fore) { P.el = dn(P.sh, L.upper, 0); P.wr = dn(P.el, L.fore, 0); } }
  else { const rel = f.armRel ? S('c') : 0; P.el = dn(P.sh, L.upper, S('d') + rel); P.wr = dn(P.el, L.fore, S('e') + rel); }
  if (f.prop === 'bar') { // bar sits on the upper back; hands hold it
    const dx = P.sh[0] - P.hip[0], dy = P.sh[1] - P.hip[1], d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d, bx2 = uy, by2 = -ux; // back normal
    P.barC = [P.sh[0] - ux * 0.025 + bx2 * 0.055, P.sh[1] - uy * 0.025 + by2 * 0.055];
    P.wr = [P.barC[0] - bx2 * 0.01 + ux * 0.0, P.barC[1] - by2 * 0.01];
    let el = ik(P.sh, P.wr, L.upper, L.fore, 1); if (el[1] < P.sh[1]) el = ik(P.sh, P.wr, L.upper, L.fore, -1); P.el = el;
  }
  if (f.lunge) { // back foot planted behind, back knee by IK
    if (f.box) { P.ran = [-0.5, -0.21]; P.rtoe = [-0.58, -0.2]; } else { P.ran = [-0.5, -0.03]; P.rtoe = [-0.44, 0]; } P.rkn = ik(P.hip, P.ran, L.thigh, L.shin * 1.04, -1);
  } else { P.ran = [P.an[0] - 0.01, 0]; P.rkn = [P.kn[0] - 0.01, P.kn[1]]; }
  return P;
}

const TEAL = '#2dd4bf', AMB = '#f5b400', MAG = '#e879f9';
const PHASES = (f) => ['Start', 'Lowering', f.inv ? 'Top' : 'Bottom', 'Return'];
const boxCache = {};
function frameBox(key) { // fit every phase of the movement, so the figure never leaves the frame or jumps in size
  if (boxCache[key]) return boxCache[key];
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = 0;
  for (let i = 0; i <= 20; i++) { const P = pose(key, i / 20); for (const v of Object.values(P)) if (Array.isArray(v) && typeof v[0] === 'number') { x0 = Math.min(x0, v[0]); x1 = Math.max(x1, v[0]); y0 = Math.min(y0, v[1]); y1 = Math.max(y1, v[1]); } }
  const f = FORM[key]; if (f.prop === 'plate') { y0 -= 0.02; } if (f.bar) y0 -= 0.04;
  return (boxCache[key] = { x0: x0 - 0.12, x1: x1 + 0.12, y0: y0 - 0.12, y1 });
}
function limb(ctx, A, B, wa, wb, fill) { // tapered capsule
  const dx = B[0] - A[0], dy = B[1] - A[1], d = Math.hypot(dx, dy) || 1, nx = -dy / d, ny = dx / d;
  ctx.fillStyle = fill; ctx.beginPath();
  ctx.moveTo(A[0] + nx * wa, A[1] + ny * wa); ctx.lineTo(B[0] + nx * wb, B[1] + ny * wb);
  ctx.arc(B[0], B[1], wb, Math.atan2(ny, nx), Math.atan2(-ny, -nx), dx * ny - dy * nx > 0);
  ctx.lineTo(A[0] - nx * wa, A[1] - ny * wa);
  ctx.arc(A[0], A[1], wa, Math.atan2(-ny, -nx), Math.atan2(ny, nx), dx * ny - dy * nx > 0);
  ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.arc(A[0], A[1], wa, 0, 7); ctx.arc(B[0], B[1], wb, 0, 7); ctx.fill();
}
function pill(ctx, x, y, txt, col, fs, sub, align = 'left') {
  ctx.font = `700 ${fs}px system-ui, -apple-system, sans-serif`; const w1 = ctx.measureText(txt).width;
  let w = w1; if (sub) { ctx.font = `500 ${fs * 0.72}px system-ui`; w = Math.max(w, ctx.measureText(sub).width); }
  const pw = w + fs * 0.9, ph = fs * (sub ? 2.15 : 1.45), px = align === 'right' ? x - pw : x, py = y - ph / 2;
  ctx.fillStyle = 'rgba(8,11,18,.82)'; ctx.strokeStyle = col + '88'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.roundRect ? ctx.roundRect(px, py, pw, ph, fs * 0.4) : ctx.rect(px, py, pw, ph); ctx.fill(); ctx.stroke();
  ctx.fillStyle = col; ctx.font = `700 ${fs}px system-ui, -apple-system, sans-serif`; ctx.textBaseline = 'middle';
  ctx.fillText(txt, px + fs * 0.45, sub ? py + fs * 0.72 : y);
  if (sub) { ctx.fillStyle = '#aeb6c8'; ctx.font = `500 ${fs * 0.72}px system-ui`; ctx.fillText(sub, px + fs * 0.45, py + fs * 1.55); }
  ctx.textBaseline = 'alphabetic';
}
function numTag(ctx, x, y, txt, col, fs) {
  const Hc = ctx.canvas ? ctx.canvas.height : 1e9; y = Math.max(fs, Math.min(y, Hc * 0.8));
  ctx.font = `800 ${fs}px system-ui`; const w = ctx.measureText(txt).width;
  ctx.fillStyle = 'rgba(8,11,18,.8)'; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x - w / 2 - 6, y - fs * 0.7, w + 12, fs * 1.4, 7) : ctx.rect(x - w / 2 - 6, y - fs * 0.7, w + 12, fs * 1.4); ctx.fill();
  ctx.fillStyle = col; ctx.textBaseline = 'middle'; ctx.fillText(txt, x - w / 2, y + 1); ctx.textBaseline = 'alphabetic';
}
function arcMark(ctx, B, A, C, r, col) {
  const a1 = Math.atan2(A[1] - B[1], A[0] - B[0]), a2 = Math.atan2(C[1] - B[1], C[0] - B[0]);
  let d = a2 - a1; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
  ctx.globalAlpha = 0.22; ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(B[0], B[1]); ctx.arc(B[0], B[1], r, a1, a1 + d, d < 0); ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1;
  ctx.strokeStyle = col; ctx.lineWidth = Math.max(2, r * 0.07); ctx.beginPath(); ctx.arc(B[0], B[1], r, a1, a1 + d, d < 0); ctx.stroke();
  return a1 + d / 2; // mid-angle, for placing the label
}

// draw(ctx, W, H, key, t, { mini })
export function draw(ctx, W, H, key, t, o = {}) {
  const f = FORM[key], { k, seg } = phaseOf(t), P = pose(key, k), bx = frameBox(key), mini = !!o.mini;
  const padB = mini ? 0.1 : 0.17, padT = mini ? 0.06 : 0.13;
  const sc = Math.min((W * (mini ? 0.86 : 0.6)) / (bx.x1 - bx.x0), (H * (1 - padB - padT)) / (bx.y1 - bx.y0), H * (mini ? 1.5 : 1.15));
  const floor = H * (1 - padB), ox = (mini ? W / 2 : W * 0.36) - ((bx.x0 + bx.x1) / 2) * sc;
  const T = (p) => [ox + p[0] * sc, floor + p[1] * sc];
  const u = sc; // one body-unit in pixels (whole body ≈ 1)
  // background
  const bg = ctx.createRadialGradient(W * 0.5, H * 0.35, 10, W * 0.5, H * 0.45, Math.max(W, H) * 0.8);
  bg.addColorStop(0, '#182033'); bg.addColorStop(1, '#0a0d14'); ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(255,255,255,.035)'; ctx.lineWidth = 1;
  const gs = Math.max(18, u * 0.1); for (let x = ox % gs; x < W; x += gs) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, floor); ctx.stroke(); }
  for (let y = floor; y > 0; y -= gs) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
  const fl = ctx.createLinearGradient(0, floor, 0, H); fl.addColorStop(0, '#232b3d'); fl.addColorStop(1, '#0d1018'); ctx.fillStyle = fl; ctx.fillRect(0, floor, W, H - floor);
  ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.fillRect(0, floor - 1, W, 2);
  // shadow
  const hx = T(P.hip)[0], sw = Math.abs(T(P.sh)[0] - T(P.an)[0]) + u * 0.25;
  ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.beginPath(); ctx.ellipse((hx + T(P.an)[0]) / 2, floor + 3, sw / 1.6, u * 0.025, 0, 0, 7); ctx.fill();
  // scenery
  if (f.wall) { const x = T([P.hip[0] - 0.07, 0])[0]; const wg = ctx.createLinearGradient(x - u * 0.08, 0, x, 0); wg.addColorStop(0, '#1b2130'); wg.addColorStop(1, '#2f3850'); ctx.fillStyle = wg; ctx.fillRect(x - u * 0.08, 0, u * 0.08, floor); }
  if (f.bar && P.bar && !P.barShort) { const A = T([-0.3, P.bar[1]]), B = T([0.35, P.bar[1]]); ctx.strokeStyle = '#c3cad8'; ctx.lineCap = 'round'; ctx.lineWidth = u * 0.025; ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); ctx.stroke(); }
  // plumb line
  if (!mini) for (const m of f.marks) if (m.k === 'plumb' && P.mid) { const A = T(P.mid); ctx.setLineDash([u * 0.02, u * 0.02]); ctx.strokeStyle = 'rgba(255,153,51,.55)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(A[0], floor); ctx.lineTo(A[0], H * 0.06); ctx.stroke(); ctx.setLineDash([]); }
  // big plates sit behind the body
  { const OR = '#ff9933';
    const plate = (c, r) => { const g2 = ctx.createRadialGradient(c[0], c[1], 1, c[0], c[1], r); g2.addColorStop(0, '#ffb15a'); g2.addColorStop(1, '#d9721c'); ctx.fillStyle = g2; ctx.beginPath(); ctx.arc(c[0], c[1], r, 0, 7); ctx.fill(); ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(c[0], c[1], r * 0.62, 0, 7); ctx.stroke(); ctx.fillStyle = '#20160c'; ctx.beginPath(); ctx.arc(c[0], c[1], r * 0.12, 0, 7); ctx.fill(); };
    if (f.prop === 'bar' && P.barC) plate(T(P.barC), u * 0.13);
    if (f.prop === 'plate') plate(T(P.wr), u * 0.13);
    if (f.prop === 'barTop') plate(T(P.wr), u * 0.1);
    if (f.prop === 'front') { const dx = P.sh[0] - P.hip[0], dy = P.sh[1] - P.hip[1], d = Math.hypot(dx, dy) || 1; plate(T([P.sh[0] + (-dy / d) * 0.06 + 0.01, P.sh[1] + (dx / d) * 0.06 + 0.01]), u * 0.13); }
    if (P.benchP) { const A = T([-0.66, -0.17]), B = T([-0.42, 0]); ctx.fillStyle = '#3a4258'; ctx.fillRect(A[0], A[1], B[0] - A[0], B[1] - A[1]); ctx.fillStyle = '#4c5670'; ctx.fillRect(A[0], A[1], B[0] - A[0], u * 0.02); }
    if (P.boxes) for (const [x0, y0, x1, y1] of P.boxes) { const A = T([x0, y0]), B = T([x1, y1]); ctx.fillStyle = '#3a4258'; ctx.fillRect(A[0], A[1], B[0] - A[0], B[1] - A[1]); ctx.fillStyle = '#4c5670'; ctx.fillRect(A[0], A[1], B[0] - A[0], u * 0.02); }
    if (P.wallX != null) { const x = T([P.wallX, 0])[0]; const wg = ctx.createLinearGradient(x, 0, x + u * 0.08, 0); wg.addColorStop(0, '#2f3850'); wg.addColorStop(1, '#1b2130'); ctx.fillStyle = wg; ctx.fillRect(x, 0, u * 0.08, floor); }
    if (P.cable) { const A = T(P.cable); ctx.strokeStyle = 'rgba(195,202,216,.6)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(A[0], 0); ctx.stroke(); }
    if (P.benchH) { const A = T([P.benchH[0] - 0.12, P.benchH[1]]), B = T([P.benchH[0] + 0.12, 0]); ctx.fillStyle = '#3a4258'; ctx.fillRect(A[0], A[1], B[0] - A[0], B[1] - A[1]); ctx.fillStyle = '#4c5670'; ctx.fillRect(A[0], A[1], B[0] - A[0], u * 0.02); }
    if (f.box) { const A = T([-0.68, -0.2]), B = T([-0.4, 0]); ctx.fillStyle = '#3a4258'; ctx.fillRect(A[0], A[1], B[0] - A[0], B[1] - A[1]); ctx.fillStyle = '#4c5670'; ctx.fillRect(A[0], A[1], B[0] - A[0], u * 0.02); }
    if (P.barShort && P.bar) { const A = T([P.bar[0] - 0.12, P.bar[1]]), B = T([P.bar[0] + 0.12, P.bar[1]]); ctx.strokeStyle = '#c3cad8'; ctx.lineWidth = u * 0.022; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(...A); ctx.lineTo(...B); ctx.stroke();  }
  }
  // body: far side first (darker), then near side
  const FAR = '#4b5570', NEAR = '#e8ecf4', SKIN = '#f3f5fa', off = [-0.018, 0];
  const add = (p, d) => [p[0] + d[0], p[1] + d[1]];
  const W_ = { th: [0.048, 0.036], sh: [0.035, 0.025], ua: [0.03, 0.025], fa: [0.025, 0.02] };
  const L2 = (a, b, w, c) => limb(ctx, T(a), T(b), w[0] * u, w[1] * u, c);
  // far leg
  if (P.rkn && P.ran && (f.lunge || f.climber || ['quad', 'stepup', 'deadbug', 'march'].includes(f.mode))) { L2(P.hip, P.rkn, W_.th, FAR); L2(P.rkn, P.ran, W_.sh, FAR); if (P.rtoe) L2(P.ran, P.rtoe, [0.024, 0.018], FAR); }
  else { L2(add(P.hip, off), add(P.kn, off), W_.th, FAR); L2(add(P.kn, off), add(P.an, off), W_.sh, FAR); L2(add(P.an, off), add(P.toe, off), [0.024, 0.018], FAR); }
  // far arm
  L2(add(P.sh, off), add(P.el, off), W_.ua, FAR); L2(add(P.el, off), add(P.wr, off), W_.fa, FAR);
  // torso
  const tg = ctx.createLinearGradient(...T(P.hip), ...T(P.sh)); tg.addColorStop(0, '#cfd6e4'); tg.addColorStop(1, NEAR);
  limb(ctx, T(P.hip), T(P.sh), u * 0.048, u * 0.055, tg);
  // neck + head
  const neck = [P.sh[0] + (P.head[0] - P.sh[0]) * 0.45, P.sh[1] + (P.head[1] - P.sh[1]) * 0.45];
  limb(ctx, T(P.sh), T(neck), u * 0.03, u * 0.024, NEAR);
  const Hd = T(P.head); ctx.fillStyle = SKIN; ctx.beginPath(); ctx.arc(Hd[0], Hd[1], u * 0.05, 0, 7); ctx.fill();
  { const dx = Hd[0] - T(P.sh)[0], dy = Hd[1] - T(P.sh)[1], d = Math.hypot(dx, dy) || 1, fx = dy / d * -1, fy = -dx / d * -1; // eye on the facing side
    const face = fx > 0 || f.mode === 'bridge' || f.mode === 'crunch' ? 1 : -1; ctx.fillStyle = '#1b2233'; ctx.beginPath(); ctx.arc(Hd[0] + Math.abs(fx) * face * u * 0.025 + (f.mode ? u * 0.02 : u * 0.02), Hd[1] - u * 0.008, u * 0.009, 0, 7); ctx.fill(); }
  // near leg + arm
  L2(P.hip, P.kn, W_.th, NEAR); L2(P.kn, P.an, W_.sh, NEAR); L2(P.an, P.toe, [0.026, 0.02], NEAR);
  L2(P.sh, P.el, W_.ua, NEAR); L2(P.el, P.wr, W_.fa, NEAR);
  const Wr = T(P.wr); ctx.fillStyle = SKIN; ctx.beginPath(); ctx.arc(Wr[0], Wr[1], u * 0.028, 0, 7); ctx.fill();
  // props
  const OR = '#ff9933';
  if (f.prop === 'db') { limb(ctx, [Wr[0] - u * 0.05, Wr[1]], [Wr[0] + u * 0.05, Wr[1]], u * 0.03, u * 0.03, OR); }
  if (f.prop === 'kb') { ctx.fillStyle = OR; ctx.beginPath(); ctx.arc(Wr[0], Wr[1] + u * 0.06, u * 0.055, 0, 7); ctx.fill(); ctx.strokeStyle = OR; ctx.lineWidth = u * 0.014; ctx.beginPath(); ctx.arc(Wr[0], Wr[1] + u * 0.02, u * 0.03, Math.PI, 0); ctx.stroke(); }
  // marks
  const fs = mini ? 0 : Math.max(13, Math.min(W, H) * 0.034);
  const out = []; let li = 0;
  for (const m of f.marks) {
    if (m.k === 'angle') {
      const [a, b, c] = m.j.map((x) => P[x]); if (!a || !b || !c) continue;
      const deg = angAt(a, b, c); out.push([m.label, deg, m]);
      ctx.strokeStyle = TEAL; ctx.lineWidth = Math.max(2, u * 0.012); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(...T(a)); ctx.lineTo(...T(b)); ctx.lineTo(...T(c)); ctx.stroke();
      const B = T(b), mid = arcMark(ctx, B, T(a), T(c), u * 0.1, TEAL);
      ctx.fillStyle = TEAL; ctx.beginPath(); ctx.arc(B[0], B[1], u * 0.018, 0, 7); ctx.fill();
      if (!mini) numTag(ctx, B[0] - Math.cos(mid) * u * 0.17, B[1] - Math.sin(mid) * u * 0.17, `${Math.round(deg)}°`, TEAL, fs * 0.95);
    } else if (m.k === 'lean' || m.k === 'leandn') {
      const [a, b] = m.j.map((x) => P[x]); if (!a || !b) continue; const A = T(a), B = T(b);
      const vert = m.k === 'lean' ? [A[0], A[1] - u * 0.28] : [A[0], A[1] + u * 0.24];
      const deg = Math.abs(Math.atan2(B[0] - A[0], m.k === 'lean' ? A[1] - B[1] : B[1] - A[1])) / R; out.push([m.label, deg, m]);
      const col = m.bad && deg > m.bad ? MAG : AMB;
      ctx.setLineDash([u * 0.018, u * 0.014]); ctx.strokeStyle = col; ctx.lineWidth = Math.max(1.5, u * 0.008); ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(vert[0], vert[1]); ctx.stroke(); ctx.setLineDash([]);
      arcMark(ctx, A, vert, B, u * 0.16, col);
      if (!mini) { const mx = (vert[0] + B[0]) / 2, my = (vert[1] + B[1]) / 2; numTag(ctx, A[0] + (mx - A[0]) * 1.35, A[1] + (my - A[1]) * 1.35, `${Math.round(deg)}°`, col, fs * 0.95); }
    }
  }
  if (!mini) { // readout panel, top-right: never covers the body
    const rows = out.map(([lab, deg, m]) => { const isLean = m.k !== 'angle'; const col = isLean ? (m.bad && deg > m.bad ? MAG : AMB) : TEAL; return { lab, deg, m, col }; });
    const pw = Math.min(W * 0.36, fs * 15), rh = fs * 2.3, px = W - pw - 14, py = 14;
    ctx.fillStyle = 'rgba(8,11,18,.78)'; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(px, py, pw, rh * rows.length + fs * 0.6, 12) : ctx.rect(px, py, pw, rh * rows.length + fs * 0.6); ctx.fill();
    rows.forEach((r, i) => { const y = py + fs * 0.3 + i * rh;
      ctx.fillStyle = r.col; ctx.beginPath(); ctx.arc(px + fs * 0.8, y + fs * 0.75, fs * 0.28, 0, 7); ctx.fill();
      ctx.font = `600 ${fs * 0.82}px system-ui`; ctx.fillStyle = '#c9d0df'; ctx.textBaseline = 'middle'; ctx.fillText(r.lab, px + fs * 1.4, y + fs * 0.75);
      ctx.font = `800 ${fs * 1.05}px system-ui`; ctx.fillStyle = r.col; const v = `${Math.round(r.deg)}°`; ctx.fillText(v, px + pw - fs * 0.6 - ctx.measureText(v).width, y + fs * 0.75);
      ctx.font = `500 ${fs * 0.68}px system-ui`; ctx.fillStyle = '#8b94a8'; ctx.fillText(`aim ${r.m.aim}`, px + fs * 1.4, y + fs * 1.65); ctx.textBaseline = 'alphabetic'; });
  }
  if (!mini) { // phase strip
    const names = PHASES(f), bw = (W - 40) / 4, y = H - Math.max(16, H * 0.045);
    names.forEach((n, i) => { const x = 20 + i * bw; ctx.fillStyle = i === seg ? TEAL : 'rgba(255,255,255,.1)'; ctx.fillRect(x + 3, y, bw - 6, 5);
      ctx.fillStyle = i === seg ? '#fff' : '#7d879c'; ctx.font = `${i === seg ? 800 : 600} ${fs * 0.75}px system-ui`; ctx.fillText(n, x + 4, y - 7); });
    if (f.plumb !== false) for (const m of f.marks) if (m.k === 'plumb' && P.mid) pill(ctx, T(P.mid)[0] + 8, H * 0.09, m.label, OR, fs * 0.8);
  }
  return { seg, k, angles: out, text: f.say[seg] };
}
