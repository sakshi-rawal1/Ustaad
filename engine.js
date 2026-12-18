// Ustaad rep engine: landmarks in → reps with scores and faults out.
// A frame is { t: seconds, lm: [[x, y, z, visibility] × 33] | null } (MediaPipe Pose, normalised 0–1).
// Same format from the browser engine and from analyze.py (Python + FFmpeg + MediaPipe).

const D = 180 / Math.PI;
const ang = (a, b, c) => {
  const v1x = a[0] - b[0], v1y = a[1] - b[1], v2x = c[0] - b[0], v2y = c[1] - b[1];
  const d = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y) || 1;
  return Math.acos(Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / d))) * D;
};
// angle of the segment low→high away from straight up (0 = vertical)
const fromVert = (high, low) => Math.abs(Math.atan2(high[0] - low[0], low[1] - high[1])) * D;

export function metrics(lm, aspect = 1, lockSide = null) {
  if (!lm || lm.length < 29) return { ok: false };
  const P = (i) => [lm[i][0] * aspect, lm[i][1]];
  const vis = (i) => (lm[i][3] == null ? 1 : lm[i][3]);
  const L = [11, 13, 15, 23, 25, 27].reduce((s, i) => s + vis(i), 0);
  const R = [12, 14, 16, 24, 26, 28].reduce((s, i) => s + vis(i), 0);
  const side = lockSide || (L >= R ? 'L' : 'R');
  const I = side === 'L' ? { sh: 11, el: 13, wr: 15, hip: 23, kn: 25, an: 27 } : { sh: 12, el: 14, wr: 16, hip: 24, kn: 26, an: 28 };
  const sh = P(I.sh), el = P(I.el), wr = P(I.wr), hip = P(I.hip), kn = P(I.kn), an = P(I.an), nose = P(0);
  const torsoLen = Math.hypot(sh[0] - hip[0], sh[1] - hip[1]) || 1e-3;
  const shW = Math.abs(P(11)[0] - P(12)[0]);
  const front = shW / torsoLen > 0.45;
  const ankW = Math.abs(P(27)[0] - P(28)[0]), kneeW = Math.abs(P(25)[0] - P(26)[0]);
  // where the shoulder→ankle line sits at the hip: + means the hip is below it (sagging), − above (piking)
  let sag = 0;
  if (Math.abs(an[0] - sh[0]) > 1e-3) sag = (hip[1] - (sh[1] + (an[1] - sh[1]) * (hip[0] - sh[0]) / (an[0] - sh[0]))) / torsoLen;
  const elbowL = ang(P(11), P(13), P(15)), elbowR = ang(P(12), P(14), P(16));
  return {
    ok: Math.max(L, R) / 6 > 0.45, side, I,
    cv: { sh: vis(I.sh), el: vis(I.el), wr: vis(I.wr), hip: vis(I.hip), kn: vis(I.kn), an: vis(I.an) },
    knee: ang(hip, kn, an), kneeL: ang(P(23), P(25), P(27)), kneeR: ang(P(24), P(26), P(28)),
    elbow: ang(sh, el, wr), elbowL, elbowR, elbowMin: Math.min(elbowL, elbowR), elbowMax: Math.max(elbowL, elbowR),
    hipA: ang(sh, hip, kn), line: ang(sh, hip, an), sag,
    torso: fromVert(sh, hip), elbowDrift: fromVert(sh, el),
    front, valgus: front && ankW > 0.04 * aspect ? kneeW / ankW : null,
    y: { sh: sh[1], hip: hip[1], wr: (P(15)[1] + P(16)[1]) / 2 },
    pt: { sh: lm[I.sh], hip: lm[I.hip], wr: [(lm[15][0] + lm[16][0]) / 2, (lm[15][1] + lm[16][1]) / 2] },
    bodyH: Math.abs((P(27)[1] + P(28)[1]) / 2 - nose[1]),
    wristUp: Math.min(P(15)[1], P(16)[1]) < nose[1],
    wristsTogether: Math.hypot(P(15)[0] - P(16)[0], P(15)[1] - P(16)[1]) / torsoLen,
    wristChest: (P(15)[1] + P(16)[1]) / 2 > sh[1] && (P(15)[1] + P(16)[1]) / 2 < hip[1],
    hipAL: ang(P(11), P(23), P(25)), hipAR: ang(P(12), P(24), P(26)),
    reachL: ang(P(15), P(11), P(23)), reachR: ang(P(16), P(12), P(24)),
    ankle: lm[32] ? ang(kn, an, P(I.an === 27 ? 31 : 32)) : 90,
    kneeLine: ang(sh, hip, kn),
  };
}

const mn = (fr, k) => fr.reduce((b, f) => (f.m[k] != null && f.m[k] < b.v ? { v: f.m[k], t: f.t } : b), { v: Infinity, t: fr[0] && fr[0].t });
const mx = (fr, k) => fr.reduce((b, f) => (f.m[k] != null && f.m[k] > b.v ? { v: f.m[k], t: f.t } : b), { v: -Infinity, t: fr[0] && fr[0].t });
const F = (code, msg, cue, pen, t) => ({ code, msg, cue, pen, t });

export const EX = {
  squat: {
    need: ['hip', 'kn', 'an'], track: 'sh', name: 'Squat', icon: '🏋️', hint: 'Film from the side or at 45°, whole body in frame. Front view also checks knees caving in.',
    primary: (m) => m.knee, down: 120, up: 155,
    checks: { depth: 'Hit depth on every rep', lean: 'Chest stayed proud', valgus: 'Knees tracked over toes', tempo: 'Controlled tempo' },
    grade(fr, r, out) {
      const d = mn(fr, 'knee'); r.depth = Math.round(d.v);
      if (d.v > 110) out.push(F('depth', `Shallow: knee only bent to ${r.depth}°`, 'Sit lower, hips to knee height', 25, d.t));
      else if (d.v > 97) out.push(F('depth', `Almost parallel (${r.depth}°)`, 'A little lower: thighs parallel', 10, d.t));
      const l = mx(fr, 'torso'); r.lean = Math.round(l.v);
      if (l.v > 50) out.push(F('lean', `Leaned forward ${r.lean}°`, 'Chest up, brace your belly', 15, l.t));
      const v = mn(fr, 'valgus');
      if (v.v !== Infinity && v.v < 0.72) out.push(F('valgus', 'Knees caved in', 'Push knees out over your toes', 20, v.t));
    },
    live: (m) => (m.torso > 55 ? 'Chest up!' : m.valgus != null && m.valgus < 0.68 ? 'Knees out!' : null),
  },
  pushup: {
    need: ['sh', 'el', 'wr', 'hip'], track: 'sh', name: 'Push-up', icon: '🤸', hint: 'Film from the side, camera at floor height, head to feet in frame.',
    primary: (m) => m.elbow, down: 115, up: 150,
    checks: { depth: 'Chest got low', line: 'Body stayed in a straight plank', lockout: 'Full lockout at the top', tempo: 'Controlled tempo' },
    grade(fr, r, out) {
      const d = mn(fr, 'elbow'); r.depth = Math.round(d.v);
      if (d.v > 105) out.push(F('depth', `Half rep: elbow only ${r.depth}°`, 'Chest to a fist above the floor', 25, d.t));
      else if (d.v > 92) out.push(F('depth', `Nearly there (${r.depth}°)`, 'Go a touch lower, elbows to 90°', 10, d.t));
      const ln = mn(fr, 'line'); r.line = Math.round(ln.v);
      if (ln.v < 160) {
        const f = fr.find((x) => x.t === ln.t); const sag = f ? f.m.sag > 0 : true;
        out.push(F('line', sag ? `Hips sagged (${r.line}° line)` : `Hips piked up (${r.line}° line)`, sag ? 'Squeeze glutes, tuck the pelvis' : 'Lower your hips into a straight plank', 20, ln.t));
      }
      if (r.topPeak != null && r.topPeak < 158) out.push(F('lockout', 'No full lockout', 'Push all the way up, arms straight', 10, r.t0));
    },
    live: (m) => (m.line < 152 ? (m.sag > 0 ? 'Hips up!' : 'Hips down!') : null),
  },
  curl: {
    need: ['sh', 'el', 'wr'], track: 'wr', name: 'Bicep curl', icon: '💪', hint: 'Film from the side, from hips to head. Works with dumbbells or a band.',
    primary: (m) => m.elbow, down: 85, up: 140,
    checks: { top: 'Full squeeze at the top', ext: 'Full stretch at the bottom', drift: 'Elbows stayed pinned', swing: 'No body swing', tempo: 'Controlled tempo' },
    grade(fr, r, out) {
      const top = mn(fr, 'elbow'); r.depth = Math.round(top.v);
      if (top.v > 60) out.push(F('top', `Stopped short at ${r.depth}°`, 'Curl all the way up, squeeze', 10, top.t));
      if (r.topPeak != null && r.topPeak < 150) out.push(F('ext', `Didn't straighten (${Math.round(r.topPeak)}°)`, 'Lower all the way, full stretch', 15, r.t0));
      const dr = mx(fr, 'elbowDrift');
      if (dr.v > 28) out.push(F('drift', `Elbow swung forward ${Math.round(dr.v)}°`, 'Pin elbows to your ribs', 20, dr.t));
      const t1 = mx(fr, 'torso'), t0 = mn(fr, 'torso');
      if (t1.v - t0.v > 12) out.push(F('swing', 'Used body swing', 'Stand still, lighter weight if needed', 15, t1.t));
    },
    live: (m) => (m.elbowDrift > 32 ? 'Elbows in!' : null),
  },
  press: {
    need: ['sh', 'el', 'wr'], track: 'wr', name: 'Shoulder press', icon: '🙌', hint: 'Film from the side or front, hips to above your hands.',
    primary: (m) => 180 - m.elbow, down: 35, up: 75, // inverted: the rep is the press up
    checks: { lockout: 'Locked out overhead', range: 'Full range to the shoulders', arch: 'Ribs down, no back arch', tempo: 'Controlled tempo' },
    grade(fr, r, out) {
      const top = mx(fr, 'elbow'); r.depth = Math.round(top.v);
      if (top.v < 160) out.push(F('lockout', `No lockout (${r.depth}°)`, 'Press until arms are straight, biceps by ears', 20, top.t));
      if (r.topPeak != null && 180 - r.topPeak > 100) out.push(F('range', 'Half rep from the bottom', 'Lower the weights to shoulder height', 10, r.t0));
      const kd = mn(fr, 'knee');
      if (kd.v < 150) r.variant = `Push press: leg drive, knees dipped to ${Math.round(kd.v)}° (not counted as an error)`;
      const a = mx(fr, 'torso');
      if (a.v > 15) out.push(F('arch', `Leaned back ${Math.round(a.v)}°`, 'Ribs down, squeeze your glutes', 15, a.t));
    },
    live: (m) => (m.torso > 18 ? 'Ribs down!' : null),
  },
  deadlift: {
    need: ['sh', 'hip', 'kn'], track: 'wr', name: 'Deadlift', icon: '🏗️', hint: 'Film from the side, whole body and the bar in frame.',
    primary: (m) => m.hipA, down: 125, up: 160,
    checks: { lockout: 'Full hip lockout at the top', hinge: 'Hinged, didn’t squat it', lean: 'Shoulders over the bar', tempo: 'Controlled tempo' },
    grade(fr, r, out) {
      const h = mn(fr, 'hipA'); r.depth = Math.round(h.v);
      if (r.topPeak != null && r.topPeak < 165) out.push(F('lockout', `Soft lockout (${Math.round(r.topPeak)}°)`, 'Stand tall, squeeze glutes at the top', 15, r.t0));
      const k = mn(fr, 'knee');
      if (k.v < 100) out.push(F('hinge', `Squatted the pull (knee ${Math.round(k.v)}°)`, 'Hips back, shins near vertical', 15, k.t));
      const l = mx(fr, 'torso');
      if (l.v > 75) out.push(F('lean', `Torso nearly flat (${Math.round(l.v)}°)`, 'Chest up, hips a little lower', 10, l.t));
    },
    live: (m) => null,
  },
  lunge: {
    need: ['hip', 'kn'], track: 'hip', name: 'Lunge', icon: '🦵', hint: 'Film from the side, whole body in frame. Alternate legs or one side.',
    primary: (m) => Math.min(m.kneeL, m.kneeR), down: 120, up: 150,
    checks: { depth: 'Deep lunge every rep', lean: 'Torso stayed tall', tempo: 'Controlled tempo' },
    grade(fr, r, out) {
      const d = fr.reduce((b, f) => { const v = Math.min(f.m.kneeL, f.m.kneeR); return v < b.v ? { v, t: f.t } : b; }, { v: Infinity, t: r.t0 });
      r.depth = Math.round(d.v);
      if (d.v > 108) out.push(F('depth', `Shallow lunge (${r.depth}°)`, 'Drop the back knee towards the floor', 20, d.t));
      const l = mx(fr, 'torso');
      if (l.v > 35) out.push(F('lean', `Leaned forward ${Math.round(l.v)}°`, 'Stay tall, shoulders over hips', 15, l.t));
      else if (l.v > 25) out.push(F('lean', `Slight forward lean (${Math.round(l.v)}°)`, 'Stay tall, shoulders over hips', 5, l.t));
    },
    live: (m) => (m.torso > 30 ? 'Stay tall!' : null),
  },
  goblet: {
    chain: ['hip', 'kn', 'an'], need: ['hip', 'kn', 'an'], track: 'sh', name: 'Goblet squat', icon: '🏺', hint: 'Film from the side, whole body in frame, bell held at the chest.',
    primary: (m) => m.knee, down: 120, up: 155,
    checks: { depth: 'Hit depth on every rep', lean: 'Stayed upright', tempo: 'Controlled tempo' },
    grade(fr, r, out) {
      const d = mn(fr, 'knee'); r.depth = Math.round(d.v);
      if (d.v > 110) out.push(F('depth', `Shallow: knee only ${r.depth}°`, 'Sit lower, elbows inside the knees', 25, d.t)); else if (d.v > 97) out.push(F('depth', `Almost parallel (${r.depth}°)`, 'A little lower', 10, d.t));
      const l = mx(fr, 'torso'); if (l.v > 45) out.push(F('lean', `Leaned forward ${Math.round(l.v)}°`, 'Chest tall, hug the bell close', 15, l.t));
    },
    live: (m) => (m.torso > 48 ? 'Chest up!' : null),
  },
  bulgarian: {
    chain: ['hip', 'kn', 'an'], need: ['hip', 'kn'], track: 'hip', name: 'Bulgarian split squat', icon: '🪑', hint: 'Film from the side, back foot on a bench, whole body in frame.',
    primary: (m) => Math.min(m.kneeL, m.kneeR), down: 120, up: 150,
    checks: { depth: 'Deep on every rep', lean: 'Torso controlled', tempo: 'Controlled tempo' },
    grade(fr, r, out) {
      const d = fr.reduce((b, f) => { const v = Math.min(f.m.kneeL, f.m.kneeR); return v < b.v ? { v, t: f.t } : b; }, { v: Infinity, t: r.t0 }); r.depth = Math.round(d.v);
      if (d.v > 105) out.push(F('depth', `Shallow (${r.depth}°)`, 'Drop the back knee towards the floor', 20, d.t));
      const l = mx(fr, 'torso'); if (l.v > 35) out.push(F('lean', `Leaned forward ${Math.round(l.v)}°`, 'Stay taller, shoulders over hips', 10, l.t));
    },
    live: (m) => (m.torso > 38 ? 'Stay tall!' : null),
  },
  rdl: {
    chain: ['sh', 'hip', 'kn'], need: ['sh', 'hip', 'kn'], track: 'wr', name: 'Romanian deadlift', icon: '🏋️‍♀️', hint: 'Film from the side, whole body and the bar in frame.',
    primary: (m) => m.hipA, down: 125, up: 160,
    checks: { hinge: 'Knees stayed soft, hips did the work', lockout: 'Stood tall at the top', tempo: 'Controlled tempo' },
    grade(fr, r, out) {
      const h = mn(fr, 'hipA'); r.depth = Math.round(h.v);
      const k = mn(fr, 'knee'); if (k.v < 135) out.push(F('hinge', `Knees bent to ${Math.round(k.v)}°: that's turning into a squat`, 'Knees soft but fixed, push the hips back', 15, k.t));
      if (r.topPeak != null && r.topPeak < 165) out.push(F('lockout', `Soft lockout (${Math.round(r.topPeak)}°)`, 'Squeeze glutes, stand all the way up', 10, r.t0));
    },
    live: (m) => (m.knee < 130 ? 'Hips back, not down!' : null),
  },
  goodmorning: {
    chain: ['sh', 'hip', 'kn'], need: ['sh', 'hip', 'kn'], track: 'sh', name: 'Good morning', icon: '🌅', hint: 'Film from the side, whole body in frame.',
    primary: (m) => m.hipA, down: 125, up: 160,
    checks: { hinge: 'Hinged from the hips', lockout: 'Stood tall at the top', tempo: 'Controlled tempo' },
    grade(fr, r, out) {
      const h = mn(fr, 'hipA'); r.depth = Math.round(h.v);
      const k = mn(fr, 'knee'); if (k.v < 140) out.push(F('hinge', `Knees bent to ${Math.round(k.v)}°`, 'Keep the knees softly bent, hinge at the hips', 10, k.t));
      if (r.topPeak != null && r.topPeak < 165) out.push(F('lockout', 'Didn’t stand fully tall', 'Drive the hips through at the top', 10, r.t0));
    },
    live: () => null,
  },
  kbswing: {
    chain: ['sh', 'hip', 'kn'], need: ['sh', 'hip', 'kn'], track: 'wr', name: 'Kettlebell swing', icon: '🔔', hint: 'Film from the side, whole body and the bell in frame.',
    primary: (m) => m.hipA, down: 125, up: 162,
    checks: { lockout: 'Full hip snap at the top', hinge: 'Hinged, didn’t squat', lean: 'No leaning back at the top', tempo: 'Controlled tempo' },
    grade(fr, r, out) {
      const h = mn(fr, 'hipA'); r.depth = Math.round(h.v);
      if (r.topPeak != null && r.topPeak < 168) out.push(F('lockout', `Hips not fully open (${Math.round(r.topPeak)}°)`, 'Snap the hips, squeeze glutes at the top', 15, r.t0));
      const k = mn(fr, 'knee'); if (k.v < 115) out.push(F('hinge', `Squatted the swing (knee ${Math.round(k.v)}°)`, 'Hips back, shins near vertical', 15, k.t));
    },
    live: (m) => (m.knee < 112 ? 'Hinge, don’t squat!' : null),
  },
  pushpress: {
    chain: ['sh', 'el', 'wr'], need: ['sh', 'el', 'wr'], track: 'wr', name: 'Push press', icon: '🚀', hint: 'Film from the side, from the feet to above your hands.',
    primary: (m) => 180 - m.elbow, down: 35, up: 75,
    checks: { lockout: 'Locked out overhead', dip: 'Clean leg dip', tempo: 'Controlled tempo' },
    grade(fr, r, out) {
      const top = mx(fr, 'elbow'); r.depth = Math.round(top.v);
      if (top.v < 160) out.push(F('lockout', `No lockout (${r.depth}°)`, 'Finish with straight arms, biceps by the ears', 20, top.t));
      const kd = mn(fr, 'knee'); r.variant = `Leg dip to ${Math.round(kd.v)}°`;
      if (kd.v < 110) out.push(F('dip', `Dip too deep (${Math.round(kd.v)}°)`, 'Short dip: knees to about 130°', 10, kd.t));
      else if (kd.v > 160) out.push(F('dip', 'Barely any leg drive', 'Dip and drive with the legs', 5, kd.t));
    },
    live: () => null,
  },
  row: {
    chain: ['sh', 'el', 'wr'], need: ['sh', 'el', 'wr', 'hip'], track: 'wr', name: 'Bent-over row', icon: '🚣', hint: 'Film from the side, hips to head plus the weight in frame.',
    primary: (m) => m.elbow, down: 115, up: 150,
    checks: { top: 'Pulled high every rep', torso: 'Torso stayed still', tempo: 'Controlled tempo' },
    grade(fr, r, out) {
      const top = mn(fr, 'elbow'); r.depth = Math.round(top.v);
      if (top.v > 100) out.push(F('top', `Short pull (elbow ${r.depth}°)`, 'Drive the elbows back to your hips', 15, top.t));
      const a = mx(fr, 'torso'), b = mn(fr, 'torso'); if (a.v - b.v > 15) out.push(F('torso', `Torso bounced ${Math.round(a.v - b.v)}°`, 'Lock the torso, lighter weight', 15, b.t));
    },
    live: () => null,
  },
  tricep: {
    chain: ['sh', 'el', 'wr'], need: ['sh', 'el', 'wr'], track: 'wr', name: 'Overhead tricep extension', icon: '🔺', hint: 'Film from the side, hips to above your hands.',
    primary: (m) => m.elbow, down: 95, up: 150,
    checks: { depth: 'Deep stretch behind the head', lockout: 'Full lockout overhead', tempo: 'Controlled tempo' },
    grade(fr, r, out) {
      const d = mn(fr, 'elbow'); r.depth = Math.round(d.v);
      if (d.v > 75) out.push(F('depth', `Shallow (elbow ${r.depth}°)`, 'Lower further behind your head', 10, d.t));
      if (r.topPeak != null && r.topPeak < 160) out.push(F('lockout', 'No full lockout', 'Straighten the arms fully overhead', 10, r.t0));
    },
    live: () => null,
  },
  dip: {
    chain: ['sh', 'el', 'wr'], need: ['sh', 'el', 'wr'], track: 'sh', name: 'Dip', icon: '⬇️', hint: 'Film from the side, whole body and the bars in frame.',
    primary: (m) => m.elbow, down: 115, up: 150,
    checks: { depth: 'Reached 90° every rep', lockout: 'Locked out at the top', tempo: 'Controlled tempo' },
    grade(fr, r, out) {
      const d = mn(fr, 'elbow'); r.depth = Math.round(d.v);
      if (d.v > 100) out.push(F('depth', `Half rep (elbow ${r.depth}°)`, 'Lower until elbows reach 90°', 20, d.t)); else if (d.v < 70) out.push(F('depth', `Very deep (${r.depth}°)`, 'Stop at about 90° to protect the shoulders', 10, d.t));
      if (r.topPeak != null && r.topPeak < 160) out.push(F('lockout', 'No lockout', 'Press to straight arms', 10, r.t0));
    },
    live: () => null,
  },
  pullup: {
    chain: ['sh', 'el', 'wr'], need: ['sh', 'el', 'wr'], track: 'sh', name: 'Pull-up', icon: '🧗', hint: 'Film from the side, from the bar to your feet.',
    primary: (m) => m.elbow, down: 95, up: 145,
    checks: { top: 'Chin over the bar', hang: 'Full dead hang', swing: 'No kipping', tempo: 'Controlled tempo' },
    grade(fr, r, out) {
      const top = mn(fr, 'elbow'); r.depth = Math.round(top.v);
      if (top.v > 70) out.push(F('top', `Didn't pull high (elbow ${r.depth}°)`, 'Pull until your chin clears the bar', 15, top.t));
      if (r.topPeak != null && r.topPeak < 155) out.push(F('hang', 'No full hang at the bottom', 'Lower all the way to straight arms', 15, r.t0));
      const a = mx(fr, 'torso'), b = mn(fr, 'torso'); if (a.v - b.v > 18) out.push(F('swing', 'Swinging / kipping', 'Legs still, pull with the back', 15, a.t));
    },
    live: () => null,
  },
  bridge: {
    chain: ['sh', 'hip', 'kn'], need: ['sh', 'hip', 'kn'], track: 'hip', name: 'Glute bridge', icon: '🌉', hint: 'Lie side-on to the camera, whole body in frame.',
    primary: (m) => 180 - m.hipA, down: 18, up: 40,
    checks: { top: 'Hips fully extended', tempo: 'Controlled tempo' },
    grade(fr, r, out) {
      const t = mx(fr, 'hipA'); r.depth = Math.round(t.v);
      if (t.v < 165) out.push(F('top', `Hips not fully up (${r.depth}°)`, 'Squeeze glutes, push hips to a straight line', 20, t.t));
    },
    live: () => null,
  },
  crunch: {
    chain: ['kn', 'hip', 'sh'], need: ['sh', 'hip', 'kn'], track: 'sh', name: 'Crunch', icon: '🔄', hint: 'Lie side-on to the camera, whole body in frame.',
    primary: (m) => m.hipA, down: 100, up: 115,
    checks: { range: 'Curled up every rep', tempo: 'Controlled tempo' },
    grade(fr, r, out) { const d = mn(fr, 'hipA'); r.depth = Math.round(d.v); },
    live: () => null,
  },
  frontsquat: {
    chain: ['hip', 'kn', 'an'], need: ['hip', 'kn', 'an'], track: 'sh', name: 'Front squat', icon: '🏋️', hint: 'Film from the side, whole body in frame.',
    primary: (m) => m.knee, down: 120, up: 155, checks: { depth: 'Hit depth on every rep', lean: 'Torso stayed upright', tempo: 'Controlled tempo' },
    grade(fr, r, out) { const d = mn(fr, 'knee'); r.depth = Math.round(d.v); if (d.v > 105) out.push(F('depth', `Shallow (${r.depth}°)`, 'Sit lower, elbows high', 20, d.t)); const l = mx(fr, 'torso'); if (l.v > 35) out.push(F('lean', `Leaned forward ${Math.round(l.v)}°`, 'Elbows up, chest tall', 15, l.t)); },
    live: (m) => (m.torso > 38 ? 'Elbows up!' : null),
  },
  ohsquat: {
    chain: ['hip', 'kn', 'an'], need: ['hip', 'kn', 'an', 'wr'], track: 'wr', name: 'Overhead squat', icon: '🙆', hint: 'Film from the side, from the feet to above your hands.',
    primary: (m) => m.knee, down: 120, up: 155, checks: { depth: 'Hit depth on every rep', lean: 'Torso stayed upright', arms: 'Arms locked overhead', tempo: 'Controlled tempo' },
    grade(fr, r, out) { const d = mn(fr, 'knee'); r.depth = Math.round(d.v); if (d.v > 105) out.push(F('depth', `Shallow (${r.depth}°)`, 'Sit lower, bar over mid-foot', 20, d.t)); const l = mx(fr, 'torso'); if (l.v > 30) out.push(F('lean', `Leaned forward ${Math.round(l.v)}°`, 'Chest up, push the bar to the ceiling', 15, l.t)); const e = mn(fr, 'elbowMax'); if (e.v < 155) out.push(F('arms', 'Elbows bent overhead', 'Lock the arms straight', 15, e.t)); },
    live: (m) => (m.torso > 32 ? 'Chest up!' : m.elbowMax < 150 ? 'Lock your arms!' : null),
  },
  jumpsquat: {
    chain: ['hip', 'kn', 'an'], need: ['hip', 'kn', 'an'], track: 'hip', name: 'Jump squat', icon: '🦘', hint: 'Film from the side, whole body plus headroom for the jump.', noTempo: true,
    primary: (m) => m.knee, down: 130, up: 160, checks: { depth: 'Dipped deep enough', lean: 'Chest stayed up' },
    grade(fr, r, out) { const d = mn(fr, 'knee'); r.depth = Math.round(d.v); if (d.v > 125) out.push(F('depth', `Shallow dip (${r.depth}°)`, 'Dip to a half squat before jumping', 10, d.t)); const l = mx(fr, 'torso'); if (l.v > 50) out.push(F('lean', `Folded forward ${Math.round(l.v)}°`, 'Chest up as you land', 10, l.t)); },
    live: () => null,
  },
  stepup: {
    chain: ['hip', 'kn', 'an'], need: ['hip', 'kn'], track: 'hip', name: 'Step-up', icon: '🪜', hint: 'Film from the side, the box and your whole body in frame.',
    primary: (m) => Math.min(m.kneeL, m.kneeR), down: 130, up: 160, checks: { lean: 'Torso stayed tall', tempo: 'Controlled tempo' },
    grade(fr, r, out) { const d = fr.reduce((b, f) => { const v = Math.min(f.m.kneeL, f.m.kneeR); return v < b.v ? { v, t: f.t } : b; }, { v: Infinity, t: r.t0 }); r.depth = Math.round(d.v); const l = mx(fr, 'torso'); if (l.v > 30) out.push(F('lean', `Leaned forward ${Math.round(l.v)}°`, 'Drive through the front heel, chest up', 10, l.t)); },
    live: (m) => (m.torso > 33 ? 'Chest up!' : null),
  },
  hipthrust: {
    chain: ['sh', 'hip', 'kn'], need: ['sh', 'hip', 'kn'], track: 'hip', name: 'Hip thrust', icon: '🍑', hint: 'Film from the side, bench and whole body in frame.',
    primary: (m) => 180 - m.hipA, down: 18, up: 40, checks: { top: 'Hips fully extended', tempo: 'Controlled tempo' },
    grade(fr, r, out) { const t = mx(fr, 'hipA'); r.depth = Math.round(t.v); if (t.v < 165) out.push(F('top', `Hips not fully up (${r.depth}°)`, 'Drive the hips to a straight line, squeeze', 20, t.t)); },
    live: () => null,
  },
  kickback: {
    chain: ['sh', 'hip', 'kn'], need: ['sh', 'hip'], track: 'hip', name: 'Glute kickback', icon: '🐴', hint: 'On all fours, side-on to the camera, whole body in frame.',
    primary: (m) => 180 - Math.max(m.hipAL, m.hipAR), down: 30, up: 62, checks: { top: 'Thigh reached back height', tempo: 'Controlled tempo' },
    grade(fr, r, out) { const t = fr.reduce((b, f) => { const v = Math.max(f.m.hipAL, f.m.hipAR); return v > b.v ? { v, t: f.t } : b; }, { v: -1, t: r.t0 }); r.depth = Math.round(t.v); if (t.v < 160) out.push(F('top', `Short kick (${r.depth}°)`, 'Lift the thigh to back height, squeeze', 15, t.t)); },
    live: () => null,
  },
  inclinepush: {
    chain: ['sh', 'el', 'wr'], need: ['sh', 'el', 'wr', 'hip'], track: 'sh', name: 'Incline push-up', icon: '📐', hint: 'Film from the side, hands on a bench, whole body in frame.',
    primary: (m) => m.elbow, down: 115, up: 150, checks: { depth: 'Chest reached the bench', line: 'Body stayed straight', tempo: 'Controlled tempo' },
    grade(fr, r, out) { const d = mn(fr, 'elbow'); r.depth = Math.round(d.v); if (d.v > 100) out.push(F('depth', `Half rep (${r.depth}°)`, 'Chest to the bench edge', 20, d.t)); const ln = mn(fr, 'line'); if (ln.v < 160) out.push(F('line', `Hips out of line (${Math.round(ln.v)}°)`, 'Squeeze glutes, one straight line', 15, ln.t)); },
    live: (m) => (m.line < 152 ? 'Straight body!' : null),
  },
  kneepush: {
    chain: ['sh', 'el', 'wr'], need: ['sh', 'el', 'wr', 'hip', 'kn'], track: 'sh', name: 'Knee push-up', icon: '🧎', hint: 'Film from the side at floor height.',
    primary: (m) => m.elbow, down: 115, up: 150, checks: { depth: 'Chest got low', line: 'Head-to-knee line held', tempo: 'Controlled tempo' },
    grade(fr, r, out) { const d = mn(fr, 'elbow'); r.depth = Math.round(d.v); if (d.v > 100) out.push(F('depth', `Half rep (${r.depth}°)`, 'Chest a fist from the floor', 20, d.t)); const ln = mn(fr, 'kneeLine'); if (ln.v < 155) out.push(F('line', `Hips bent (${Math.round(ln.v)}°)`, 'Straight line from head to knees', 15, ln.t)); },
    live: (m) => (m.kneeLine < 150 ? 'Hips forward!' : null),
  },
  wallpush: {
    chain: ['sh', 'el', 'wr'], need: ['sh', 'el', 'wr', 'hip'], track: 'sh', name: 'Wall push-up', icon: '🧱', hint: 'Film from the side, the wall and your whole body in frame.',
    primary: (m) => m.elbow, down: 120, up: 150, checks: { depth: 'Chest came close to the wall', line: 'Body stayed straight', tempo: 'Controlled tempo' },
    grade(fr, r, out) { const d = mn(fr, 'elbow'); r.depth = Math.round(d.v); if (d.v > 105) out.push(F('depth', `Half rep (${r.depth}°)`, 'Bring the chest closer to the wall', 15, d.t)); const ln = mn(fr, 'line'); if (ln.v < 160) out.push(F('line', 'Hips bent', 'Keep one straight line', 10, ln.t)); },
    live: () => null,
  },
  bench: {
    chain: ['sh', 'el', 'wr'], need: ['sh', 'el', 'wr'], track: 'wr', name: 'Bench press', icon: '🛏️', hint: 'Film from the side at bench height.',
    primary: (m) => m.elbow, down: 115, up: 150, checks: { depth: 'Bar touched the chest', lockout: 'Full lockout', tempo: 'Controlled tempo' },
    grade(fr, r, out) { const d = mn(fr, 'elbow'); r.depth = Math.round(d.v); if (d.v > 95) out.push(F('depth', `Bar stopped high (${r.depth}°)`, 'Touch the lower chest every rep', 20, d.t)); if (r.topPeak != null && r.topPeak < 158) out.push(F('lockout', 'No full lockout', 'Press to straight arms', 10, r.t0)); },
    live: () => null,
  },
  frontraise: {
    chain: ['hip', 'sh', 'el'], need: ['sh', 'el'], track: 'wr', name: 'Front raise', icon: '🫴', hint: 'Film from the side, hips to above the head.',
    primary: (m) => 180 - m.elbowDrift, down: 110, up: 160, checks: { height: 'Reached shoulder height', swing: 'No body swing', tempo: 'Controlled tempo' },
    grade(fr, r, out) { const h = mx(fr, 'elbowDrift'); r.depth = Math.round(h.v); if (h.v < 78) out.push(F('height', `Stopped low (${r.depth}°)`, 'Raise to shoulder height', 10, h.t)); else if (h.v > 115) out.push(F('height', `Went too high (${r.depth}°)`, 'Stop at shoulder height', 5, h.t)); const a = mx(fr, 'torso'), b = mn(fr, 'torso'); if (a.v - b.v > 10) out.push(F('swing', 'Swung the body', 'Stand still, lighter weights', 15, a.t)); },
    live: () => null,
  },
  legraise: {
    chain: ['sh', 'hip', 'kn'], need: ['sh', 'hip', 'kn'], track: 'hip', name: 'Lying leg raise', icon: '🦿', hint: 'Lie side-on to the camera, whole body in frame.',
    primary: (m) => m.hipA, down: 125, up: 160, checks: { top: 'Legs reached vertical', tempo: 'Controlled tempo' },
    grade(fr, r, out) { const t = mn(fr, 'hipA'); r.depth = Math.round(t.v); if (t.v > 105) out.push(F('top', `Legs stopped short (${r.depth}°)`, 'Lift the legs to vertical', 15, t.t)); },
    live: () => null,
  },
  superman: {
    chain: ['an', 'hip', 'sh'], need: ['sh', 'hip', 'an'], track: 'sh', name: 'Superman', icon: '🦸', hint: 'Lie face down, side-on to the camera.',
    primary: (m) => m.line, down: 170, up: 176, checks: { arch: 'Gentle, controlled arch', tempo: 'Controlled tempo' },
    grade(fr, r, out) { const t = mn(fr, 'line'); r.depth = Math.round(t.v); if (t.v < 140) out.push(F('arch', `Over-arched (${r.depth}°)`, 'Lift a few centimetres, keep the neck long', 10, t.t)); },
    live: () => null,
  },
  birddog: {
    chain: ['wr', 'sh', 'hip'], need: ['sh', 'hip', 'wr'], track: 'wr', name: 'Bird dog', icon: '🐕', hint: 'On all fours, side-on to the camera.',
    primary: (m) => 180 - Math.max(m.reachL, m.reachR), down: 40, up: 70, checks: { reach: 'Full reach every rep', tempo: 'Controlled tempo' },
    grade(fr, r, out) { const t = fr.reduce((b, f) => { const v = Math.max(f.m.reachL, f.m.reachR); return v > b.v ? { v, t: f.t } : b; }, { v: -1, t: r.t0 }); r.depth = Math.round(t.v); if (t.v < 155) out.push(F('reach', `Short reach (${r.depth}°)`, 'Reach the arm long, in line with the back', 10, t.t)); },
    live: () => null,
  },
  deadbug: {
    chain: ['sh', 'hip', 'kn'], need: ['sh', 'hip', 'kn'], track: 'hip', name: 'Dead bug', icon: '🪲', hint: 'Lie on your back, side-on to the camera.',
    primary: (m) => 180 - Math.max(m.hipAL, m.hipAR), down: 45, up: 75, checks: { reach: 'Leg reached long', tempo: 'Controlled tempo' },
    grade(fr, r, out) { const t = fr.reduce((b, f) => { const v = Math.max(f.m.hipAL, f.m.hipAR); return v > b.v ? { v, t: f.t } : b; }, { v: -1, t: r.t0 }); r.depth = Math.round(t.v); if (t.v < 150) out.push(F('reach', `Short reach (${r.depth}°)`, 'Push the heel out long, back flat', 10, t.t)); },
    live: () => null,
  },
  climber: {
    chain: ['sh', 'hip', 'kn'], need: ['sh', 'hip', 'kn'], track: 'hip', name: 'Mountain climber', icon: '⛰️', hint: 'Film from the side at floor height.', noTempo: true,
    primary: (m) => Math.min(m.hipAL, m.hipAR), down: 125, up: 155, checks: { drive: 'Knee drove under the hips' },
    grade(fr, r, out) { const d = fr.reduce((b, f) => { const v = Math.min(f.m.hipAL, f.m.hipAR); return v < b.v ? { v, t: f.t } : b; }, { v: Infinity, t: r.t0 }); r.depth = Math.round(d.v); if (d.v > 110) out.push(F('drive', `Short knee drive (${r.depth}°)`, 'Drive the knee under the hips', 10, d.t)); },
    live: () => null,
  },
  highknees: {
    chain: ['sh', 'hip', 'kn'], need: ['sh', 'hip', 'kn'], track: 'hip', name: 'High knees', icon: '🏃', hint: 'Film from the side, whole body in frame.', noTempo: true,
    primary: (m) => Math.min(m.hipAL, m.hipAR), down: 125, up: 160, checks: { height: 'Knees reached hip height', lean: 'Stayed tall' },
    grade(fr, r, out) { const d = fr.reduce((b, f) => { const v = Math.min(f.m.hipAL, f.m.hipAR); return v < b.v ? { v, t: f.t } : b; }, { v: Infinity, t: r.t0 }); r.depth = Math.round(d.v); if (d.v > 105) out.push(F('height', `Knee stayed low (${r.depth}°)`, 'Knee up to hip height', 10, d.t)); const l = mx(fr, 'torso'); if (l.v > 15) out.push(F('lean', 'Leaned while running', 'Stay tall, chest up', 5, l.t)); },
    live: () => null,
  },
  calf: {
    chain: ['kn', 'an', 'hip'], need: ['kn', 'an'], track: 'hip', name: 'Calf raise', icon: '🦶', hint: 'Film from the side, feet clearly in frame.',
    primary: (m) => 180 - m.ankle, down: 62, up: 80, checks: { height: 'Full rise on the toes', tempo: 'Controlled tempo' },
    grade(fr, r, out) { const t = mx(fr, 'ankle'); r.depth = Math.round(t.v); if (t.v < 120) out.push(F('height', `Low rise (${r.depth}°)`, 'Rise higher onto the toes, pause', 10, t.t)); },
    live: () => null,
  },
  pulldown: {
    chain: ['sh', 'el', 'wr'], need: ['sh', 'el', 'wr'], track: 'wr', name: 'Lat pulldown', icon: '⏬', hint: 'Film from the side, seated, from the bar down to your hips.',
    primary: (m) => m.elbow, down: 95, up: 145, checks: { top: 'Bar reached the upper chest', lean: 'No swinging back', tempo: 'Controlled tempo' },
    grade(fr, r, out) { const d = mn(fr, 'elbow'); r.depth = Math.round(d.v); if (d.v > 80) out.push(F('top', `Short pull (elbow ${r.depth}°)`, 'Pull the bar to the upper chest', 15, d.t)); const l = mx(fr, 'torso'); if (l.v > 28) out.push(F('lean', `Leaned back ${Math.round(l.v)}°`, 'Small lean only, drive the elbows down', 10, l.t)); },
    live: () => null,
  },
  plank: {
    chain: ['sh', 'hip', 'an'], need: ['sh', 'hip', 'an'], track: 'hip', name: 'Forearm plank', icon: '🧱', hint: 'Film from the side at floor height. Scored as a timed hold.', hold: true, primary: (m) => m.line, down: 0, up: 0,
    inPos: (m) => m.torso > 55 && m.line > 135, checks: { line: 'Straight body line', time: 'Held 20 s or more' },
    grade(fr, r, out) { const ln = mn(fr, 'line'); r.depth = Math.round(ln.v); if (ln.v < 160) { const f = fr.find((x) => x.t === ln.t); out.push(F('line', f && f.m.sag > 0 ? `Hips sagged (${r.depth}°)` : `Hips piked (${r.depth}°)`, 'Squeeze glutes, one straight line', 20, ln.t)); } if (r.dur < 20) out.push(F('time', `Short hold (${r.dur}s)`, 'Build up to 20–30 seconds', 10, r.t1)); },
    live: (m) => (m.line < 155 ? (m.sag > 0 ? 'Hips up!' : 'Hips down!') : null),
  },
  wallsit: {
    chain: ['hip', 'kn', 'an'], need: ['hip', 'kn', 'an'], track: 'hip', name: 'Wall sit', icon: '🪑', hint: 'Film from the side. Scored as a timed hold.', hold: true, primary: (m) => m.knee, down: 0, up: 0,
    inPos: (m) => m.knee < 125 && m.torso < 30, checks: { depth: 'Thighs parallel', time: 'Held 30 s or more' },
    grade(fr, r, out) { const avg = fr.reduce((s2, f) => s2 + f.m.knee, 0) / Math.max(1, fr.length); r.depth = Math.round(avg); if (avg > 105) out.push(F('depth', `Too high (knee ${r.depth}°)`, 'Slide down until thighs are parallel', 15, r.t0)); if (r.dur < 30) out.push(F('time', `Short hold (${r.dur}s)`, 'Build up to 30–60 seconds', 10, r.t1)); },
    live: (m) => (m.knee > 110 ? 'Slide lower!' : null),
  },
};

export const gradeOf = (s) => (s >= 90 ? 'A' : s >= 80 ? 'B' : s >= 70 ? 'C' : s >= 60 ? 'D' : 'F');
export const colorOf = (g) => ({ A: '#22c55e', B: '#84cc16', C: '#f5b400', D: '#f97316', F: '#ef4444' }[g] || '#888');

export class RepEngine {
  constructor(key, heightCm = 170, opt = {}) { this.opt = opt; this.lockSide = opt.side || null; this.votes = { L: 0, R: 0 }; this.heightCm = heightCm; this.key = key; this.ex = EX[key]; this.reps = []; this.state = 'idle'; this.buf = []; this.ema = null; this.topPeak = null; this.last = null; }
  feed(t, lm, aspect) {
    let m = metrics(lm, aspect, this.lockSide);
    if (!this.lockSide && m.ok) { this.votes[m.side]++; if (this.votes.L + this.votes.R >= 20) this.lockSide = this.votes.L >= this.votes.R ? 'L' : 'R'; }
    this.last = m;
    if (!m.ok || this.ex.need.some((j) => m.cv[j] < 0.4)) return { m, state: this.state };
    if (this.ex.hold) return this.feedHold(t, m);
    const raw = this.ex.primary(m);
    this.ema = this.ema == null || this.opt.smoothed ? raw : this.ema * 0.55 + raw * 0.45;
    const p = this.ema; m.p = p;
    const up = this.opt.up ?? this.ex.up, down = this.opt.down ?? this.ex.down; let ev = null;
    if (this.state === 'idle') { if (p > up) { this.state = 'top'; this.topPeak = p; } return { m, state: this.state }; }
    if (this.state === 'top') {
      this.topPeak = Math.max(this.topPeak == null ? p : this.topPeak, p);
      if (p < up - 6) { this.state = 'going'; this.buf = []; this.t0 = t; }
    }
    if (this.state === 'going' || this.state === 'bottom') {
      this.buf.push({ t, m });
      if (p < down) this.state = 'bottom';
      if (p > up) {
        if (this.state === 'bottom' && t - this.t0 >= 0.45) ev = this.finish(t);
        this.state = 'top'; this.topPeak = p; this.buf = [];
      } else if (t - this.t0 > 15) { this.state = 'idle'; this.buf = []; }
    }
    const cue = (this.state === 'going' || this.state === 'bottom') && this.ex.live ? this.ex.live(m) : null;
    return { m, ev, cue, state: this.state };
  }
  // timed holds (plank, wall sit): a "rep" is one continuous hold of 2 s or more, graded on form while held
  feedHold(t, m) {
    const inPos = this.ex.inPos(m); let ev = null;
    if (inPos) { if (this.holdT0 == null) { this.holdT0 = t; this.buf = []; } this.buf.push({ t, m }); this.holdLast = t; this.state = 'bottom'; }
    else if (this.holdT0 != null && t - this.holdLast > 0.6) ev = this.flush();
    const cue = inPos && this.ex.live ? this.ex.live(m) : null;
    return { m, ev, cue, state: inPos ? 'bottom' : 'top', holdFor: this.holdT0 != null ? t - this.holdT0 : 0 };
  }
  flush() {
    if (!this.ex.hold || this.holdT0 == null) return null;
    const t0 = this.holdT0, t1 = this.holdLast; this.holdT0 = null; this.state = 'top';
    if (t1 - t0 < 2) return null;
    const r = { n: this.reps.length + 1, t0, t1, dur: +(t1 - t0).toFixed(1), hold: true }, faults = [];
    this.ex.grade(this.buf, r, faults); r.faults = faults;
    r.score = Math.max(0, 100 - faults.reduce((s2, f) => s2 + f.pen, 0)); r.grade = gradeOf(r.score);
    this.reps.push(r); return r;
  }
  finish(t) {
    const fr = this.buf, peak = this.topPeak;
    const r = { n: this.reps.length + 1, t0: this.t0, t1: t, dur: +(t - this.t0).toFixed(2), topPeak: this.key === 'press' ? peak : peak };
    const faults = [];
    this.ex.grade(fr, r, faults);
    if (r.dur < 0.9 && !this.ex.noTempo) faults.push(F('tempo', `Rushed (${r.dur}s)`, 'Control it: 2 seconds down, 1 up', 10, r.t0));
    // speed: calibrate with body height (nose→ankle ≈ 0.88 of standing height)
    const bh = Math.max(...fr.map((f) => f.m.bodyH || 0), this.lastBodyH || 0); if (bh > 0.2) this.lastBodyH = bh;
    const mPer = bh > 0.2 ? (this.heightCm * 0.88 / 100) / bh : null;
    if (mPer && fr.length > 3) {
      const k = this.ex.track; let peak = 0, peakT = r.t0, travel = 0;
      for (let i = 2; i < fr.length; i++) {
        const dy = fr[i - 2].m.y[k] - fr[i].m.y[k], dt = fr[i].t - fr[i - 2].t;
        if (dt > 0) { const v = (dy * mPer) / dt; if (v > peak) { peak = v; peakT = fr[i].t; } }
      }
      const ys = fr.map((f) => f.m.y[k]); travel = (Math.max(...ys) - Math.min(...ys)) * mPer * 100;
      r.peakV = +peak.toFixed(2); r.peakT = peakT; r.travelCm = Math.round(travel);
    }
    r.faults = faults;
    r.score = Math.max(0, 100 - faults.reduce((s, f) => s + f.pen, 0));
    r.grade = gradeOf(r.score);
    this.reps.push(r);
    return r;
  }
}

export function runAll(key, frames, aspect, heightCm) { return analyzeClip(key, frames, aspect, heightCm).reps; }

/* ---------- offline clean-up: gap fill + centred smoothing (kills jitter that fakes reps and angles) ---------- */
export function prepare(frames, radius = 2, maxGap = 6) {
  const n = frames.length, out = frames.map((f) => ({ t: f.t, lm: f.lm ? f.lm.map((p) => p.slice()) : null, raw: f.lm }));
  for (let i = 0; i < n; i++) { // fill short dropouts by interpolation
    if (out[i].lm) continue;
    let a = i - 1; while (a >= 0 && !frames[a].lm) a--;
    let b = i + 1; while (b < n && !frames[b].lm) b++;
    if (a >= 0 && b < n && b - a <= maxGap) { const A = frames[a].lm, B = frames[b].lm, w = (i - a) / (b - a); out[i].lm = A.map((p, j) => p.map((v, k) => v + (B[j][k] - v) * w)); out[i].filled = true; }
  }
  const base = out.map((f) => f.lm);
  for (let i = 0; i < n; i++) {
    if (!base[i]) continue;
    out[i].lm = base[i].map((p, j) => {
      let sx = 0, sy = 0, sz = 0, sw = 0;
      for (let k = Math.max(0, i - radius); k <= Math.min(n - 1, i + radius); k++) { const q = base[k] && base[k][j]; if (!q) continue; const w = Math.max(0.05, q[3] ?? 1) * (k === i ? 2 : 1); sx += q[0] * w; sy += q[1] * w; sz += q[2] * w; sw += w; }
      return [sx / sw, sy / sw, sz / sw, p[3]];
    });
  }
  return out;
}
const pct = (arr, q) => { const a = arr.filter((v) => v != null && isFinite(v)).sort((x, y) => x - y); return a.length ? a[Math.min(a.length - 1, Math.floor(q * a.length))] : null; };
const rom = (arr) => { const lo = pct(arr, 0.08), hi = pct(arr, 0.92); return lo == null ? 0 : hi - lo; };

export function clipSide(frames) {
  let L = 0, R = 0;
  for (const f of frames) if (f.lm) { for (const i of [11, 13, 15, 23, 25, 27]) L += f.lm[i][3] ?? 1; for (const i of [12, 14, 16, 24, 26, 28]) R += f.lm[i][3] ?? 1; }
  return L >= R ? 'L' : 'R';
}

export function quality(frames, aspect, side) {
  const ms = frames.filter((f) => f.lm).map((f) => metrics(f.lm, aspect, side)).filter((m) => m.ok);
  const tracked = Math.round((ms.length / Math.max(1, frames.length)) * 100);
  const frontShare = ms.filter((m) => m.front).length / Math.max(1, ms.length);
  const span = frames.length > 1 ? frames[frames.length - 1].t - frames[0].t : 0;
  const fps = span > 0 ? Math.round((frames.length - 1) / span) : 0;
  const notes = [];
  if (tracked < 70) notes.push(`Body found in only ${tracked}% of frames: make sure the whole body stays in frame and the room is well lit.`);
  if (frontShare > 0.6) notes.push('Front-facing view: depth and lean angles are less reliable. Film side-on for the best grading.');
  return { tracked, view: frontShare > 0.6 ? 'front' : 'side', side, fps, frames: frames.length, notes };
}

export function detectExercise(frames, aspect, side) {
  const ms = frames.filter((f) => f.lm).map((f) => metrics(f.lm, aspect, side)).filter((m) => m.ok);
  if (ms.length < 10) return { key: null, why: 'not enough body in frame' };
  const g = (k) => ms.map((m) => m[k]);
  const knee = rom(g('knee')), elbow = rom(g('elbow')), hip = rom(g('hipA')), torsoMed = pct(g('torso'), 0.5), torsoHi = pct(g('torso'), 0.92);
  const split = pct(ms.map((m) => Math.abs(m.kneeL - m.kneeR)), 0.9);
  const overhead = ms.filter((m) => m.y.wr < m.y.sh).length / ms.length;
  let key = null, why = '';
  if (torsoMed > 55 && elbow > 25) { key = 'pushup'; why = 'body horizontal, elbows bending'; }
  else if (elbow > 40 && knee < 45 && hip < 35) { key = overhead > 0.35 ? 'press' : 'curl'; why = overhead > 0.35 ? 'hands working overhead' : 'elbows bending, legs still'; }
  else if (knee > 25 || hip > 30) {
    if (hip > knee + 20 && torsoHi > 40) { key = 'deadlift'; why = 'hips hinge more than knees bend'; }
    else if (split > 40) { key = 'lunge'; why = 'one knee bends much more than the other'; }
    else { key = 'squat'; why = 'knees and hips bend together'; }
  }
  return { key, why, rom: { knee: Math.round(knee), elbow: Math.round(elbow), hip: Math.round(hip) } };
}

// Full offline analysis: clean the landmarks, lock the camera-facing side, learn this lifter's own top/bottom angles.
export function analyzeClip(key, frames, aspect, heightCm = 170) {
  const ex = EX[key], clean = prepare(frames), side = clipSide(clean);
  const ps = clean.filter((f) => f.lm).map((f) => { const m = metrics(f.lm, aspect, side); return m.ok && ex.need.every((j) => m.cv[j] >= 0.4) ? ex.primary(m) : null; });
  const lo = pct(ps, 0.05), hi = pct(ps, 0.95), R = lo == null ? 0 : hi - lo;
  let up = ex.up, down = ex.down;
  if (R >= 22 && !ex.hold) { up = hi - 0.22 * R; down = lo + 0.38 * R; }
  const e = new RepEngine(key, heightCm, { side, up, down, smoothed: true });
  for (const f of clean) if (f.lm) e.feed(f.t, f.lm, aspect);
  e.flush();
  return { reps: e.reps, frames: clean, side, thresholds: { up: Math.round(up), down: Math.round(down), range: Math.round(R) }, quality: quality(clean, aspect, side), detected: detectExercise(clean, aspect, side) };
}

/* ---------- Form Fix: move YOUR skeleton into the corrected position for a fault ---------- */
const UPPER = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22];
const ARM = { L: [13, 15, 17, 19, 21], R: [14, 16, 18, 20, 22] }, FORE = { L: [15, 17, 19, 21], R: [16, 18, 20, 22] };
const SIDE = { L: { sh: 11, el: 13, wr: 15, hip: 23, kn: 25, an: 27 }, R: { sh: 12, el: 14, wr: 16, hip: 24, kn: 26, an: 28 } };
const rot = (p, c, th) => { const x = p[0] - c[0], y = p[1] - c[1], cs = Math.cos(th), sn = Math.sin(th); return [c[0] + x * cs - y * sn, c[1] + x * sn + y * cs]; };
export function correctPose(lm, fault, key, aspect = 1, side = 'L') {
  if (!lm || !fault) return null;
  const P = lm.map((p) => [p[0] * aspect, p[1], p[2], p[3]]);
  const I = SIDE[side], moved = new Set();
  // rotate `pts` around joint b so that angle(a, b, c) becomes `target`; mode 'translate' slides pts by c's motion instead
  const setAngle = (a, b, c, target, pts, mode = 'rotate') => {
    const A = typeof a === 'number' ? P[a] : a, B = P[b], C = P[c], cur = ang(A, B, C), d = (target - cur) / D;
    let best = null;
    for (const th of [d, -d]) { const nc = rot(C, B, th), e = Math.abs(ang(A, B, nc) - target); if (!best || e < best.e) best = { th, e, nc }; }
    const dx = best.nc[0] - C[0], dy = best.nc[1] - C[1];
    for (const i of pts) { if (mode === 'rotate') { const r = rot(P[i], B, best.th); P[i][0] = r[0]; P[i][1] = r[1]; } else { P[i][0] += dx; P[i][1] += dy; } moved.add(i); }
  };
  const torsoTo = (target) => { const h = P[I.hip]; setAngle([h[0], h[1] - 1], I.hip, I.sh, target, UPPER); };
  const both = (fn) => ['L', 'R'].forEach((sd) => fn(SIDE[sd], sd));
  const c = fault.code;
  key = { goblet: 'squat', frontsquat: 'squat', ohsquat: 'squat', jumpsquat: 'squat', bulgarian: 'lunge', stepup: 'lunge', rdl: 'deadlift', goodmorning: 'deadlift', kbswing: 'deadlift', pushpress: 'press', inclinepush: 'pushup', kneepush: 'pushup', wallpush: 'pushup', bench: 'pushup' }[key] || key;
  if (key === 'squat' || key === 'lunge' || (key === 'deadlift' && c === 'hinge')) {
    if (c === 'depth' || c === 'hinge') {
      let J = I; if (key === 'lunge') { const kl = ang(P[23], P[25], P[27]), kr = ang(P[24], P[26], P[28]); J = kl <= kr ? SIDE.L : SIDE.R; }
      setAngle(J.an, J.kn, J.hip, c === 'hinge' ? 140 : 90, [...UPPER, 23, 24], 'translate');
    }
    if (c === 'lean') torsoTo(key === 'squat' ? 38 : key === 'lunge' ? 10 : 55);
    if (c === 'valgus') both((J) => { P[J.kn][0] = P[J.an][0]; moved.add(J.kn); });
  } else if (key === 'pushup') {
    if (c === 'line') both((J) => { const s = P[J.sh], a = P[J.an]; for (const i of [J.hip, J.kn]) { const w = (P[i][0] - s[0]) / ((a[0] - s[0]) || 1e-3); P[i][1] = s[1] + (a[1] - s[1]) * w; moved.add(i); } });
    if (c === 'depth') { const drop = (ang(P[I.sh], P[I.el], P[I.wr]) - 90) / 90 * Math.hypot(P[I.sh][0] - P[I.el][0], P[I.sh][1] - P[I.el][1]); for (const i of UPPER) if (!FORE.L.includes(i) && !FORE.R.includes(i)) { P[i][1] += drop; moved.add(i); } for (const i of [13, 14]) { P[i][1] += drop * 0.5; } for (const i of [23, 24]) { P[i][1] += drop * 0.6; moved.add(i); } for (const i of [25, 26]) P[i][1] += drop * 0.3; }
    if (c === 'lockout') both((J, sd) => setAngle(J.wr, J.el, J.sh, 172, [J.sh, ...UPPER.filter((i) => i < 11)], 'translate'));
  } else if (key === 'curl') {
    if (c === 'ext') both((J, sd) => setAngle(J.sh, J.el, J.wr, 165, FORE[sd]));
    if (c === 'top') both((J, sd) => setAngle(J.sh, J.el, J.wr, 45, FORE[sd]));
    if (c === 'drift') both((J, sd) => { const s = P[J.sh]; setAngle([s[0], s[1] - 1], J.sh, J.el, 178, ARM[sd]); });
    if (c === 'swing') torsoTo(2);
  } else if (key === 'press') {
    if (c === 'lockout') both((J, sd) => { setAngle(J.sh, J.el, J.wr, 175, FORE[sd]); const s = P[J.sh]; setAngle([s[0], s[1] + 1], J.sh, J.el, 172, ARM[sd]); });
    if (c === 'range') both((J, sd) => setAngle(J.sh, J.el, J.wr, 80, FORE[sd]));
    if (c === 'arch') torsoTo(3);
  } else if (key === 'deadlift') {
    if (c === 'lockout') torsoTo(2);
    if (c === 'lean') torsoTo(55);
  }
  if (!moved.size) return null;
  return { lm: P.map((p) => [p[0] / aspect, p[1], p[2], p[3]]), moved: [...moved] };
}

const fmt = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
export { fmt };

// Offline fallback when the AI coach is not configured: the same shape the LLM returns.
export function localReport(key, reps) {
  const ex = EX[key];
  if (!reps.length) return { overall: 0, headline: 'No full reps detected', summary: `Make sure your whole body is in frame and you do complete ${ex.name.toLowerCase()} reps. ${ex.hint}`, strengths: [], fixes: [], source: 'Ustaad rules' };
  const overall = Math.round(reps.reduce((s, r) => s + r.score, 0) / reps.length);
  const by = {};
  reps.forEach((r) => r.faults.forEach((f) => { (by[f.code] = by[f.code] || { ...f, count: 0, reps: [] }); by[f.code].count++; by[f.code].reps.push(r.n); }));
  const fixes = Object.values(by).sort((a, b) => b.count * b.pen - a.count * a.pen).slice(0, 4)
    .map((f) => ({ t: f.t, issue: `${f.msg.replace(/\s*\(.*\)$/, '')} on ${f.count} of ${reps.length} reps (rep ${f.reps.join(', ')})`, cue: f.cue }));
  const strengths = Object.entries(ex.checks).filter(([c]) => !by[c]).map(([, s]) => s);
  const best = reps.reduce((a, b) => (b.score > a.score ? b : a)), worst = reps.reduce((a, b) => (b.score < a.score ? b : a));
  const g = gradeOf(overall);
  const v = velo(reps);
  const head = { A: 'Textbook set. Shabaash!', B: 'Solid set with one or two things to tidy', C: 'Decent effort, form needs attention', D: 'Form is breaking down', F: 'Let’s rebuild this movement' }[g];
  return {
    overall, headline: head,
    summary: `${reps.length} reps, average ${overall}/100. Best was rep ${best.n} (${best.score}), weakest rep ${worst.n} (${worst.score}).` + (v ? ` ${v}.` : '') + (reps.find((r) => r.variant) ? ` ${reps.find((r) => r.variant).variant}.` : '') + (fixes[0] ? ` Biggest win: ${fixes[0].cue.toLowerCase()}.` : ''),
    strengths: strengths.length ? strengths : ['You finished the set'], fixes, source: 'Ustaad rules (add an API key for AI coaching)',
  };
}

export function velo(reps) {
  const vs = reps.filter((r) => r.peakV > 0.05); if (vs.length < 2) return '';
  const a = vs[0].peakV, b = vs[vs.length - 1].peakV, drop = Math.round((1 - b / a) * 100);
  return `Peak speed ${a} m/s on rep ${vs[0].n} → ${b} m/s on rep ${vs[vs.length - 1].n} (${drop >= 0 ? drop + '% slower' : -drop + '% faster'})${drop > 20 ? ', close to fatigue' : ''}`;
}
