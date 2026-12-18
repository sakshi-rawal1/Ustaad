import { FORM, draw as drawPF } from './perfect.js?v=1797607519';
import { build as buildBody, MUSCLE_NAMES } from './bodymap.js?v=1797607519';
import { EX, RepEngine, analyzeClip, correctPose, localReport, colorOf, fmt, metrics, velo } from './engine.js?v=1797607519';

const VER = '0.10.14';
const WASM = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VER}/wasm`;
const MODEL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task';
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const S = { ex: ((k) => (k && EX[k] ? k : 'squat'))(new URLSearchParams(location.search).get('ex')),   // ?ex=squat opens with that exercise (link from Charaiveti)
  frames: [], reps: [], aspect: 16 / 9, mode: null, health: {}, voice: true, desi: false, eggs: {}, mpClock: 0 };
const vid = $('#vid'), cv = $('#cv'), ctx = cv.getContext('2d'), stage = $('#stage');

/* ---------- MediaPipe (browser engine) ---------- */
let landmarker = null;
async function getLandmarker() {
  if (landmarker) return landmarker;
  const { PoseLandmarker, FilesetResolver } = await import(`https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VER}`);
  const fs = await FilesetResolver.forVisionTasks(WASM);
  const opts = (delegate) => ({ baseOptions: { modelAssetPath: MODEL, delegate }, runningMode: 'VIDEO', numPoses: 1, minPoseDetectionConfidence: 0.5, minTrackingConfidence: 0.5 });
  try { landmarker = await PoseLandmarker.createFromOptions(fs, opts('GPU')); } catch (e) { landmarker = await PoseLandmarker.createFromOptions(fs, opts('CPU')); }
  return landmarker;
}
const toArr = (res) => (res && res.landmarks && res.landmarks[0] ? res.landmarks[0].map((p) => [+p.x.toFixed(4), +p.y.toFixed(4), +p.z.toFixed(4), +(p.visibility ?? 1).toFixed(3)]) : null);
const tick = (ms) => (S.mpClock = Math.max(S.mpClock + 1, Math.round(ms)));

/* ---------- voice + fx ---------- */
const DESI = { 'Chest up!': 'Seena upar!', 'Knees out!': 'Ghutne bahar!', 'Hips up!': 'Kamar upar!', 'Hips down!': 'Kamar neeche!', 'Elbows in!': 'Kohni chipka ke!', 'Ribs down!': 'Pet andar!', 'Stay tall!': 'Seedha khade raho!' };
let lastSay = 0, VOICE = null, VOICE_HI = null;
// Clear female voices, best first. macOS: Samantha / Veena (Indian English) / Karen / Moira / Tessa; Chrome: Google female voices.
const FEMALE = ['Veena', 'Samantha', 'Google UK English Female', 'Google US English', 'Karen', 'Moira', 'Tessa', 'Fiona', 'Serena', 'Victoria', 'Allison', 'Ava', 'Susan', 'Zoe', 'Microsoft Zira', 'Microsoft Heera', 'Female'];
const MALE = /Rishi|Daniel|Alex|Fred|Tom|Aaron|Arthur|Gordon|Oliver|Male|Ralph|Albert|Bruce|Junior|Microsoft (David|Mark|Ravi)/i;
function pickVoices() {
  const vs = speechSynthesis.getVoices(); if (!vs.length) return;
  const score = (v) => { const i = FEMALE.findIndex((n) => v.name.includes(n)); return (i < 0 ? 100 : i) - (/Premium|Enhanced|Natural/i.test(v.name) ? 50 : 0); };
  const en = vs.filter((v) => /^en/i.test(v.lang) && !MALE.test(v.name)).sort((a, b) => score(a) - score(b));
  VOICE = en[0] || vs.find((v) => /^en/i.test(v.lang)) || null;
  VOICE_HI = vs.find((v) => /Lekha/i.test(v.name)) || vs.find((v) => /hi-IN/i.test(v.lang) && !MALE.test(v.name)) || VOICE;
}
if (window.speechSynthesis) { pickVoices(); speechSynthesis.onvoiceschanged = pickVoices; }
// make the text easy to say: symbols → words
const speakable = (t) => String(t).replace(/≈\s*/g, 'about ').replace(/(\d)\s*°/g, '$1 degrees').replace(/°/g, ' degrees').replace(/(\d)\s*[–-]\s*(\d)/g, '$1 to $2')
  .replace(/→|➜/g, ' to ').replace(/(\d)\s*s\b/g, '$1 seconds').replace(/m\/s/g, 'metres per second').replace(/[✓✗•·|]/g, ',').replace(/\s+/g, ' ').trim();
// say(text, force, onend): live cues never interrupt a sentence that is still playing; `force` replaces it cleanly.
let sayTimer = 0, keepAlive = 0;
function say(t, force, onend) {
  if (!S.voice || !window.speechSynthesis) { if (onend) onend(); return; }
  const now = performance.now();
  if (!force && (now - lastSay < 2500 || speechSynthesis.speaking)) return;
  lastSay = now;
  if (!VOICE) pickVoices();
  const u = new SpeechSynthesisUtterance(speakable(t));
  u.voice = S.desi ? VOICE_HI : VOICE; if (u.voice) u.lang = u.voice.lang;
  u.rate = 0.95; u.pitch = 1.05; u.volume = 1;
  let done = false; const fin = () => { if (done) return; done = true; clearInterval(keepAlive); if (onend) onend(); };
  u.onend = fin; u.onerror = fin;
  // safety net: never wait longer than the sentence could possibly take
  setTimeout(fin, 1500 + speakable(t).length * 95);
  clearTimeout(sayTimer);
  const go = () => { speechSynthesis.speak(u); clearInterval(keepAlive); keepAlive = setInterval(() => { if (!speechSynthesis.speaking) clearInterval(keepAlive); else if (speechSynthesis.paused) speechSynthesis.resume(); }, 2000); };
  if (speechSynthesis.speaking || speechSynthesis.pending) { speechSynthesis.cancel(); sayTimer = setTimeout(go, 80); } // Chrome drops a speak() fired in the same tick as cancel()
  else go();
}
const cueTxt = (c) => (S.desi && DESI[c]) || c;
function toast(t, ms = 2600) { const d = document.createElement('div'); d.className = 'toast'; d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), ms); }
function confetti(set = ['🎉', '💪', '🔥', '⭐', '🏆', '🧡']) {
  const fx = $('#fx');
  for (let i = 0; i < 60; i++) { const b = document.createElement('b'); b.textContent = set[i % set.length]; b.style.left = Math.random() * 100 + 'vw'; b.style.animationDuration = 1.8 + Math.random() * 2 + 's'; b.style.animationDelay = Math.random() * .6 + 's'; fx.appendChild(b); setTimeout(() => b.remove(), 5000); }
}
function busy(on, txt, frac) { $('#busy').hidden = !on; if (txt) $('#busyt').textContent = txt; $('#busyp').style.width = ((frac || 0) * 100).toFixed(1) + '%'; }

/* ---------- drawing ---------- */
const BONES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28], [27, 31], [28, 32], [27, 29], [28, 30]];
const CATS = ['Legs', 'Hinge', 'Push', 'Pull', 'Arms', 'Core'];
const META = {
  squat: ['Legs', 'Quads, glutes, core'], goblet: ['Legs', 'Quads, glutes, upper back'], lunge: ['Legs', 'Quads, glutes, balance'], bulgarian: ['Legs', 'Quads, glutes, balance'],
  wallsit: ['Legs', 'Quads (isometric)'], calf: ['Legs', 'Calves'],
  deadlift: ['Hinge', 'Glutes, hamstrings, back'], rdl: ['Hinge', 'Hamstrings, glutes'], goodmorning: ['Hinge', 'Hamstrings, lower back'], kbswing: ['Hinge', 'Glutes, hamstrings, power'], bridge: ['Hinge', 'Glutes'],
  pushup: ['Push', 'Chest, triceps, core'], press: ['Push', 'Shoulders, triceps'], pushpress: ['Push', 'Shoulders, legs, power'], dip: ['Push', 'Chest, triceps'],
  row: ['Pull', 'Upper back, lats'], pullup: ['Pull', 'Lats, biceps, grip'],
  curl: ['Arms', 'Biceps'], tricep: ['Arms', 'Triceps'],
  plank: ['Core', 'Abs, deep core'], crunch: ['Core', 'Abs'],
  frontsquat: ['Legs', 'Quads, upper back, core'], ohsquat: ['Legs', 'Legs, shoulders, mobility'], jumpsquat: ['Legs', 'Power, quads, calves'],
  hipthrust: ['Hinge', 'Glutes'], frontraise: ['Push', 'Front shoulders'], inclinepush: ['Push', 'Chest, triceps (beginner)'], kneepush: ['Push', 'Chest, triceps (beginner)'],
  climber: ['Core', 'Core, shoulders, cardio'], stepup: ['Legs', 'Quads, glutes, balance'], kickback: ['Hinge', 'Glutes'], deadbug: ['Core', 'Deep core'], legraise: ['Core', 'Lower abs, hip flexors'],
  bench: ['Push', 'Chest, triceps, shoulders'], wallpush: ['Push', 'Chest, triceps (easiest)'], pulldown: ['Pull', 'Lats, biceps'], highknees: ['Core', 'Cardio, hip flexors'], superman: ['Core', 'Lower back, glutes'], birddog: ['Core', 'Deep core, balance'],
};
const CHAIN = { squat: ['hip', 'kn', 'an'], lunge: ['hip', 'kn', 'an'], pushup: ['sh', 'el', 'wr'], curl: ['sh', 'el', 'wr'], press: ['sh', 'el', 'wr'], deadlift: ['sh', 'hip', 'kn'] };
const TEAL = '#2dd4bf', AMBER = '#f5b400', MAG = '#e879f9';
function draw(lm, m, col, extra = {}) {
  const W = cv.width, H = cv.height; ctx.clearRect(0, 0, W, H);
  if (extra.ghost) { // white ghost: your best rep at the same moment, pinned to your feet
    const g = extra.ghost; ctx.strokeStyle = 'rgba(255,255,255,.42)'; ctx.lineWidth = Math.max(5, W / 150); ctx.lineCap = 'round';
    for (const [a, b] of BONES) { ctx.beginPath(); ctx.moveTo(g[a][0] * W, g[a][1] * H); ctx.lineTo(g[b][0] * W, g[b][1] * H); ctx.stroke(); }
    const hx = Math.min(g[0][0], g[11][0], g[12][0]) * W, hy = Math.min(g[0][1], g[11][1]) * H - W / 50;
    ctx.save(); ctx.translate(hx, hy); if (stage.classList.contains('mirror')) ctx.scale(-1, 1);
    ctx.font = `700 ${Math.max(12, W / 70)}px system-ui`; ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.fillText('👻 your best rep', 0, 0); ctx.restore();
  }
  if (extra.trail && extra.trail.length) { // strobe of the bar / tracked joint path
    extra.trail.forEach((p, i, a) => { ctx.fillStyle = `rgba(255,153,51,${(0.25 + 0.75 * i / a.length).toFixed(2)})`; ctx.beginPath(); ctx.arc(p[0] * W, p[1] * H, Math.max(3, W / 200), 0, 7); ctx.fill(); });
  }
  if (!lm) return;
  const X = (i) => lm[i][0] * W, Y = (i) => lm[i][1] * H;
  if (extra.fix) { // Form Fix: your body moved into the right position, dashed teal, with arrows showing where to go
    const g = extra.fix.lm, GX = (i) => g[i][0] * W, GY = (i) => g[i][1] * H;
    ctx.save(); ctx.setLineDash([W / 90, W / 140]); ctx.strokeStyle = TEAL; ctx.lineWidth = Math.max(5, W / 140); ctx.lineCap = 'round';
    for (const [a, b] of BONES) { ctx.beginPath(); ctx.moveTo(GX(a), GY(a)); ctx.lineTo(GX(b), GY(b)); ctx.stroke(); }
    ctx.restore();
    const mv = extra.fix.moved.filter((i) => i >= 11).map((i) => ({ i, d: Math.hypot(GX(i) - X(i), GY(i) - Y(i)) })).sort((a, b) => b.d - a.d).slice(0, 3);
    for (const { i, d } of mv) {
      if (d < W / 60) continue;
      const x0 = X(i), y0 = Y(i), x1 = GX(i), y1 = GY(i), th = Math.atan2(y1 - y0, x1 - x0), hl = Math.max(12, W / 45);
      ctx.strokeStyle = '#fff'; ctx.fillStyle = '#fff'; ctx.lineWidth = Math.max(3, W / 260);
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x1 - hl * Math.cos(th - 0.45), y1 - hl * Math.sin(th - 0.45)); ctx.lineTo(x1 - hl * Math.cos(th + 0.45), y1 - hl * Math.sin(th + 0.45)); ctx.closePath(); ctx.fill();
      ctx.fillStyle = TEAL; ctx.beginPath(); ctx.arc(x1, y1, Math.max(5, W / 120), 0, 7); ctx.fill();
    }
  }
  ctx.lineCap = 'round'; ctx.lineWidth = Math.max(3, W / 220);
  for (const [a, b] of BONES) { if ((lm[a][3] ?? 1) < 0.3 || (lm[b][3] ?? 1) < 0.3) continue; ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.beginPath(); ctx.moveTo(X(a), Y(a)); ctx.lineTo(X(b), Y(b)); ctx.stroke(); }
  if (m && m.ok) {
    const chain = EX[S.ex].chain || CHAIN[S.ex] || ['sh', 'hip', 'kn']; const ids = chain.map((k) => m.I[k]);
    ctx.strokeStyle = col; ctx.lineWidth = Math.max(6, W / 120);
    ctx.beginPath(); ctx.moveTo(X(ids[0]), Y(ids[0])); ctx.lineTo(X(ids[1]), Y(ids[1])); ctx.lineTo(X(ids[2]), Y(ids[2])); ctx.stroke();
    const j = ids[1], val = S.ex === 'lunge' || S.ex === 'bulgarian' ? Math.min(m.kneeL, m.kneeR) : m[{ kn: 'knee', el: 'elbow', hip: 'hipA' }[chain[1]]];
    ctx.save(); ctx.translate(X(j) + 14, Y(j) - 14); if (stage.classList.contains('mirror')) ctx.scale(-1, 1);
    ctx.font = `800 ${Math.max(16, W / 40)}px system-ui`; ctx.fillStyle = '#000a'; const txt = Math.round(val) + '°'; const w = ctx.measureText(txt).width;
    ctx.fillRect(stage.classList.contains('mirror') ? -w - 6 : -6, -Math.max(16, W / 40), w + 12, Math.max(16, W / 40) + 8);
    ctx.fillStyle = col; ctx.fillText(txt, stage.classList.contains('mirror') ? -w : 0, 0); ctx.restore();
  }
  for (let i = 11; i < 33; i++) { if ((lm[i][3] ?? 1) < 0.3) continue; ctx.fillStyle = '#ff9933'; ctx.beginPath(); ctx.arc(X(i), Y(i), Math.max(3, W / 260), 0, 7); ctx.fill(); }
}
function setGrade(r) { const h = $('#hgrade'); if (!r) { h.textContent = ''; return; } h.textContent = r.grade; h.style.background = colorOf(r.grade); }
let popT = 0;
function pop(r) {
  const p = $('#pop'); const f = r.faults[0];
  p.innerHTML = `Rep ${r.n} · ${r.grade} ${r.score}<small>${esc(f ? cueTxt(f.cue) : S.desi ? 'Ekdum perfect!' : 'Clean rep!')}</small>`;
  p.style.background = colorOf(r.grade); p.classList.add('on'); clearTimeout(popT); popT = setTimeout(() => p.classList.remove('on'), 2600);
}
let cueT = 0;
function cue(t, good) { const c = $('#cue'); if (!t) return; c.textContent = t; c.classList.toggle('good', !!good); c.classList.add('on'); clearTimeout(cueT); cueT = setTimeout(() => c.classList.remove('on'), 2200); }
function sizeStage(w, h) { S.aspect = w / h; stage.style.aspectRatio = `${w} / ${h}`; stage.style.width = `min(100%, calc(72vh * ${(w / h).toFixed(4)}))`; cv.width = w; cv.height = h; }

/* ---------- easter eggs ---------- */
let namasteSince = 0;
// namaste needs only the upper body: palms together anywhere from chest to face height
function isNamaste(lm) {
  if (!lm) return false;
  const v = (i) => lm[i][3] ?? 1, A = S.aspect || 1;
  if (v(11) < 0.3 || v(12) < 0.3 || v(15) < 0.3 || v(16) < 0.3) return false;
  const shW = Math.hypot((lm[11][0] - lm[12][0]) * A, lm[11][1] - lm[12][1]) || 1e-3;
  const wd = Math.hypot((lm[15][0] - lm[16][0]) * A, lm[15][1] - lm[16][1]);
  const fd = Math.hypot((lm[19][0] - lm[20][0]) * A, lm[19][1] - lm[20][1]); // index fingertips
  const wy = (lm[15][1] + lm[16][1]) / 2, shY = (lm[11][1] + lm[12][1]) / 2, noseY = lm[0][1];
  const midX = (lm[11][0] + lm[12][0]) / 2, wx = (lm[15][0] + lm[16][0]) / 2;
  return wd < shW * 0.45 && fd < shW * 0.5 && wy > noseY - shW * 0.6 && wy < shY + shW * 1.1 && Math.abs(wx - midX) * A < shW * 0.6;
}
function eggs(m, t, lm) {
  if (!S.eggs.namaste && isNamaste(lm)) {
    if (!namasteSince) namasteSince = t;
    else if (t - namasteSince > 0.7) { S.eggs.namaste = 1; namasteSince = 0; toast('🙏 Pranam! Ustaad is watching. Let’s begin.'); say(S.desi ? 'Pranam! Ustaad dekh raha hai. Chalo shuru karein.' : 'Pranam! Ustaad is watching. Let us begin.', true); }
  } else if (!isNamaste(lm)) namasteSince = 0;
  if (!m || !m.ok) return;
  if (!S.eggs.victory && S.reps.length >= 5 && m.wristUp && S.ex !== 'press') { S.eggs.victory = 1; confetti(['🙌', '🏆', '🎉']); toast('🙌 Victory pose detected. You earned it!'); }
}
function repEggs(r) {
  if (r.dur > 6) toast('☕ That rep took ' + r.dur + 's… chai break?');
  if (r.n === 7 && r.grade === 'A') toast('🍀 Lucky seven, and clean too.');
  if (r.n === 10) { say(S.desi ? 'Das! Shabaash!' : 'Ten reps! Shabaash!', true); confetti(); }
}
const KONAMI = 'ArrowUp ArrowUp ArrowDown ArrowDown ArrowLeft ArrowRight ArrowLeft ArrowRight b a'.split(' ');
let kq = [], typed = '';
addEventListener('keydown', (e) => {
  kq = [...kq, e.key].slice(-10); typed = (typed + (e.key.length === 1 ? e.key.toLowerCase() : '')).slice(-6);
  if (kq.join(' ') === KONAMI.join(' ') || typed === 'ustaad') {
    S.desi = !S.desi; document.body.classList.toggle('desi', S.desi); kq = []; typed = '';
    toast(S.desi ? '🔥 Desi Ustaad mode ON. Ab bahana nahi chalega!' : 'Desi mode off. Back to polite coach.');
    say(S.desi ? 'Chalo! Ab bahana nahi chalega!' : 'Okay, polite coach again.', true);
  }
});

/* ---------- home ---------- */
function renderExs() {
  $('#exsel').innerHTML = CATS.map((c) => { const ks = Object.keys(EX).filter((k) => (META[k] || [])[0] === c); return ks.length ? `<optgroup label="${c}">${ks.map((k) => `<option value="${k}" ${k === S.ex ? 'selected' : ''}>${EX[k].icon}  ${EX[k].name}</option>`).join('')}</optgroup>` : ''; }).join('');
  $('#exhint').textContent = '📐 ' + EX[S.ex].hint;
}
$('#exsel').onchange = (e) => { S.ex = e.target.value; $('#exhint').textContent = '📐 ' + EX[S.ex].hint; };
function show(id) { $('#home').hidden = id !== 'home'; $('#studio').hidden = id !== 'studio'; }
function resetStudio() {
  S.frames = []; S.raw = []; S.reps = []; S.eggs = {}; S.bodyH = 0; S.ser = null; S.side = null; S.clip = null; S.fixNow = null; S.coachOn = false; $('#coachbox').hidden = true; S.height = +document.getElementById('hcm').value || 170; $('#report').hidden = true; $('#report').innerHTML = ''; $('#tl').hidden = true; $('#controls').hidden = true;
  $('#hreps').textContent = '0'; setGrade(null); $('#stop').hidden = true; stage.classList.remove('mirror'); ctx.clearRect(0, 0, cv.width, cv.height);
  $('#stitle').textContent = `${EX[S.ex].icon} ${EX[S.ex].name}`;
}
$('#back').onclick = () => { stopCam(); vid.pause(); cancelAnimationFrame(raf); show('home'); };
$('#voice').onclick = () => { S.voice = !S.voice; $('#voice').textContent = S.voice ? '🔊' : '🔇'; };

/* ---------- upload ---------- */
$('#file').onchange = (e) => { const file = e.target.files[0]; e.target.value = ''; if (file) analyzeFile(file); };
async function analyzeFile(file) {
  resetStudio(); $('#stitle').textContent = '🔍 Analysing your video…'; show('studio'); S.mode = 'upload';
  vid.srcObject = null; vid.src = URL.createObjectURL(file); vid.muted = true;
  await new Promise((r) => { vid.onloadedmetadata = r; });
  sizeStage(vid.videoWidth, vid.videoHeight);
  try {
    let data = null;
    if (S.health.python) {
      busy(true, '🐍 Python engine: FFmpeg is slicing frames, MediaPipe is finding 33 joints in each…', 0.15);
      const pulse = setInterval(() => { const w = parseFloat($('#busyp').style.width) || 15; $('#busyp').style.width = Math.min(92, w + 2) + '%'; }, 600);
      try { const r = await fetch('/api/analyze?fps=' + (vid.duration > 45 ? 10 : vid.duration > 20 ? 12 : 15), { method: 'POST', body: file }); if (r.ok) data = await r.json(); } catch (err) { /* fall back */ }
      clearInterval(pulse);
      if (data && data.frames) S.engineUsed = `Python · FFmpeg (${data.fps} fps) · MediaPipe`;
    }
    if (!data) { data = await browserSlice(); S.engineUsed = `Browser · MediaPipe (${data.fps} fps)`; }
    S.raw = data.frames;
    busy(true, 'Cleaning landmarks and grading every rep…', 1);
    regrade();
    const d = S.clip.detected;
    if (d.key) { if (d.key !== S.ex) { S.ex = d.key; regrade(); } toast(`🔍 Detected: ${EX[d.key].icon} ${EX[d.key].name} (${d.why})`, 4500); }
    else { S.ex = await askExercise(); regrade(); }
    busy(false);
    setupPlayback(); await report();
    vid.currentTime = 0; vid.playbackRate = 1; vid.play();
  } catch (err) { busy(true, '⚠️ ' + err.message, 0); console.error(err); }
}
function askExercise() { // only when auto-detect can't tell
  return new Promise((res) => {
    busy(true, '', 0); $('#busyp').parentElement.hidden = true; document.querySelector('#busy .spin').hidden = true;
    $('#busyt').innerHTML = `🤔 I couldn't tell which exercise this is. Which one are you doing?<div class="pick">${Object.entries(EX).map(([k, e]) => `<button type="button" data-k="${k}">${e.icon} ${e.name}</button>`).join('')}</div>`;
    $('#busyt').querySelectorAll('[data-k]').forEach((b) => (b.onclick = () => { $('#busyp').parentElement.hidden = false; document.querySelector('#busy .spin').hidden = false; res(b.dataset.k); }));
  });
}
function regrade() {
  S.clip = analyzeClip(S.ex, S.raw, S.aspect, S.height);
  S.frames = S.clip.frames; S.reps = S.clip.reps; S.side = S.clip.side; S.bodyH = 0; S.ser = null; mcReset();
  $('#stitle').textContent = `${EX[S.ex].icon} ${EX[S.ex].name}`;
}

async function browserSlice() {
  busy(true, 'Loading MediaPipe pose model…', 0.02);
  const lmk = await getLandmarker();
  const dur = vid.duration;
  const fps = dur > 45 ? 10 : dur > 20 ? 12 : 15; // enough for rep timing; smoothing + gap-fill handle the rest
  const oc = document.createElement('canvas'), W = Math.min(480, vid.videoWidth); oc.width = W; oc.height = Math.round(W * vid.videoHeight / vid.videoWidth);
  const og = oc.getContext('2d', { willReadFrequently: true });
  const grab = (t) => { og.drawImage(vid, 0, 0, oc.width, oc.height); return toArr(lmk.detectForVideo(oc, tick(S.mpClock + 1000 / fps))); };
  const t0 = performance.now(), frames = [];
  if (vid.requestVideoFrameCallback) {
    // FAST PATH: play the video at 4× and read frames as they are shown, no seeking
    vid.currentTime = 0; await new Promise((r) => { vid.onseeked = r; setTimeout(r, 400); });
    vid.playbackRate = 4; vid.muted = true;
    let next = 0;
    await new Promise((resolve) => {
      const onFrame = (now, meta) => {
        const t = meta.mediaTime;
        if (t >= next - 0.5 / fps) {
          const lm = grab(t); frames.push({ t: +t.toFixed(3), lm }); next = t + 1 / fps;
          if (frames.length % 4 === 0) { draw(lm, null); const el = (performance.now() - t0) / 1000, left = Math.max(0, (dur - t) / Math.max(0.1, t / el)); busy(true, `⚡ Reading joints at 4× speed… ${Math.round((t / dur) * 100)}% · about ${Math.ceil(left)} s left`, t / dur); }
        }
        if (vid.ended || t >= dur - 0.05) resolve(); else vid.requestVideoFrameCallback(onFrame);
      };
      vid.onended = () => resolve();
      vid.requestVideoFrameCallback(onFrame); vid.play().catch(resolve);
    });
    vid.pause(); vid.onended = null; vid.playbackRate = 1;
    if (frames.length >= dur * fps * 0.4) return { fps, frames };
    frames.length = 0; // the browser dropped too many frames: fall back to seeking
  }
  const n = Math.floor(dur * fps); vid.pause();
  for (let i = 0; i <= n; i++) {
    const t = i / fps;
    await new Promise((r) => { vid.onseeked = r; setTimeout(r, 300); vid.currentTime = Math.min(t, dur - 0.02); });
    const lm = grab(t); frames.push({ t: +t.toFixed(3), lm });
    if (i % 3 === 0) { draw(lm, null); busy(true, `Reading joints… ${i}/${n}`, i / n); }
  }
  vid.onseeked = null;
  return { fps, frames };
}

/* ---------- playback with grading overlay ---------- */
let raf = 0;
function frameAt(t) { const f = S.frames; let lo = 0, hi = f.length - 1; while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (f[mid].t <= t) lo = mid; else hi = mid - 1; } return f[lo]; }
function setupPlayback() {
  $('#tl').hidden = false; $('#controls').hidden = false; $('#stop').hidden = true;
  const dur = vid.duration || (S.frames.length ? S.frames[S.frames.length - 1].t : 1);
  const tr = $('#tl .tl-track'); tr.querySelectorAll('.tl-rep').forEach((x) => x.remove());
  S.reps.forEach((r) => {
    const b = document.createElement('button'); b.className = 'tl-rep'; b.type = 'button';
    b.style.left = (r.t0 / dur * 100) + '%'; b.style.width = Math.max(1.2, (r.t1 - r.t0) / dur * 100) + '%'; b.style.background = colorOf(r.grade);
    b.textContent = r.grade; b.title = `Rep ${r.n}: ${r.score}/100 ${r.faults.map((f) => f.msg).join(', ')}`;
    b.onclick = () => seek(r.t0 - 0.3); tr.appendChild(b);
  });
  tr.onclick = (e) => { if (e.target !== tr) return; const x = e.offsetX / tr.clientWidth; seek(x * dur); };
  let shown = 0;
  const loop = () => {
    const t = vid.currentTime, f = frameAt(t);
    const done = S.reps.filter((r) => r.t1 <= t + 0.02); $('#hreps').textContent = done.length;
    const cur = S.reps.find((r) => t >= r.t0 && t <= r.t1); const lastR = done[done.length - 1];
    setGrade(lastR || null);
    let col = TEAL, bad = null;
    if (cur) { bad = cur.faults.find((x) => Math.abs(x.t - t) < 0.35); if (cur.score < 80) col = colorOf(cur.grade); }
    if (bad) { col = '#ef4444'; cue(cueTxt(bad.cue)); if (bad !== S.lastSpokenFault && !vid.paused && !S.coachOn) { S.lastSpokenFault = bad; say(cueTxt(bad.cue), true); } }
    if (!S.coachOn) { const want = S.slowmo && cur && cur.faults.length ? 0.5 : S.rate; if (vid.playbackRate !== want) vid.playbackRate = want; }
    const ii = idxAt(t), mm = f && f.lm ? metricsCache(f) : null, fx = S.fixNow || bad;
    const fix = fx && fx.code !== 'tempo' && f && f.lm ? correctPose(f.lm, fx, S.ex, S.aspect, S.side || (mm && mm.side) || 'L') : null;
    draw(f && f.lm, mm, col === '#22c55e' ? TEAL : col === '#ef4444' ? MAG : col, { trail: trailAt(ii), ghost: fix ? null : ghostAt(t, cur), fix });
    side(mm, t, ii); drawChart(t, false); miniPF(cur ? 0.12 + Math.min(1, (t - cur.t0) / Math.max(0.1, cur.t1 - cur.t0)) * 0.82 : 0);
    if (lastR && lastR.n !== shown && !vid.paused) {
      shown = lastR.n; pop(lastR);
      if (!S.coachOn) { const f0 = lastR.faults[0]; setTimeout(() => say(`Rep ${lastR.n}, ${lastR.grade === 'A' ? 'an A' : 'grade ' + lastR.grade}. ${f0 ? cueTxt(f0.cue) : S.desi ? 'Shabaash!' : 'Clean rep.'}`), 350); }
    }
    if (!done.length) shown = 0;
    $('#tlhead').style.left = (t / dur * 100) + '%';
    $('#play').textContent = vid.paused ? '▶ Play' : '❚❚ Pause';
    raf = requestAnimationFrame(loop);
  };
  cancelAnimationFrame(raf); loop();
}
let mc = new WeakMap();
function mcReset() { mc = new WeakMap(); }
function metricsCache(f) { if (!mc.has(f)) mc.set(f, metrics(f.lm, S.aspect, S.side || null)); return mc.get(f); }
/* ---------- side panel, chart recorder, trail, ghost, speed ---------- */
const chart = document.getElementById('chart'), cx = chart.getContext('2d');
function mPer() { // metres per height-unit, from the tallest nose→ankle span seen
  if (!S.bodyH) { S.bodyH = 0; for (const f of S.frames) if (f.lm) { const m = metricsCache(f); if (m.ok && m.bodyH > S.bodyH) S.bodyH = m.bodyH; } }
  return S.bodyH > 0.2 ? (S.height * 0.88 / 100) / S.bodyH : null;
}
function idxAt(t) { const f = S.frames; let lo = 0, hi = f.length - 1; while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (f[mid].t <= t) lo = mid; else hi = mid - 1; } return lo; }
function speedAt(i) {
  const k = EX[S.ex].track, a = S.frames[i], b = S.frames[Math.max(0, i - 3)], mp = mPer();
  if (!mp || !a || !b || !a.lm || !b.lm || a.t === b.t) return 0;
  return ((metricsCache(b).y[k] - metricsCache(a).y[k]) * mp) / (a.t - b.t);
}
function trailAt(i, n = 24) { const k = EX[S.ex].track, out = []; for (let j = Math.max(0, i - n); j <= i; j++) { const f = S.frames[j]; if (f && f.lm) { const m = metricsCache(f); if (m.ok) out.push(m.pt[k]); } } return out; }
function ghostAt(t, cur) {
  if (!S.ghostOn) return null;
  const best = S.reps.length > 1 ? S.reps.reduce((a, b) => (b.score > a.score ? b : a)) : null;
  if (!best || !cur || best === cur) return null;
  const ph = (t - cur.t0) / Math.max(0.1, cur.t1 - cur.t0), gf = frameAt(best.t0 + ph * (best.t1 - best.t0)), nf = frameAt(t);
  if (!gf || !gf.lm || !nf || !nf.lm) return null;
  const A = S.aspect, hip = (l) => [(l[23][0] + l[24][0]) / 2, (l[23][1] + l[24][1]) / 2];
  const torso = (l) => Math.hypot(((l[11][0] + l[12][0]) / 2 - hip(l)[0]) * A, (l[11][1] + l[12][1]) / 2 - hip(l)[1]) || 1e-3;
  const lean = (l) => ((l[25][0] + l[26][0] + l[27][0] + l[28][0]) / 4 - hip(l)[0]) * A / torso(l); // which way the legs/stance point
  const hg = hip(gf.lm), hn = hip(nf.lm), k = torso(nf.lm) / torso(gf.lm);
  const flip = Math.sign(lean(gf.lm)) !== Math.sign(lean(nf.lm)) && Math.abs(lean(gf.lm)) > 0.15 && Math.abs(lean(nf.lm)) > 0.15;
  const g = gf.lm.map((p) => { let dx = (p[0] - hg[0]) * k; if (flip) dx = -dx; return [hn[0] + dx, hn[1] + (p[1] - hg[1]) * k]; });
  // only show it when it is a fair comparison: same kind of position, not a different movement
  let d = 0; for (let i = 11; i <= 28; i++) d += Math.hypot((g[i][0] - nf.lm[i][0]) * A, g[i][1] - nf.lm[i][1]);
  return d / 18 / torso(nf.lm) < 0.7 ? g : null;
}
function series() { if (!S.ser || S.ser.length !== S.frames.length) S.ser = S.frames.map((f) => { if (!f.lm) return null; const m = metricsCache(f); return m.ok ? EX[S.ex].primary(m) : null; }); return S.ser; }
function drawChart(t, live) {
  const W = chart.width = chart.clientWidth * devicePixelRatio, H = chart.height = 120 * devicePixelRatio, d = devicePixelRatio;
  cx.clearRect(0, 0, W, H); if (!S.frames.length) return;
  const end = live ? t : (vid.duration && isFinite(vid.duration) ? vid.duration : S.frames[S.frames.length - 1].t), start = live ? Math.max(0, t - 15) : 0;
  const X = (x) => ((x - start) / Math.max(0.1, end - start)) * W, Y = (v) => H - 14 * d - ((v - 20) / 170) * (H - 30 * d);
  cx.strokeStyle = '#1e2433'; cx.lineWidth = 1; for (let g = 0; g < 1; g += 0.1) { cx.beginPath(); cx.moveTo(g * W, 0); cx.lineTo(g * W, H); cx.stroke(); }
  for (const r of S.reps) { if (r.t1 < start) continue; cx.fillStyle = colorOf(r.grade) + '22'; cx.fillRect(X(r.t0), 0, X(r.t1) - X(r.t0), H); }
  const sr = series(); cx.strokeStyle = TEAL; cx.lineWidth = 2 * d; cx.beginPath(); let pen = false;
  for (let i = 0; i < S.frames.length; i++) { const f = S.frames[i]; if (f.t < start) continue; if (!live && f.t > t) break; const v = sr[i]; if (v == null) { pen = false; continue; } const x = X(f.t), y = Y(v); pen ? cx.lineTo(x, y) : cx.moveTo(x, y); pen = true; }
  cx.stroke();
  cx.font = `900 ${12 * d}px system-ui`;
  for (const r of S.reps) { if (r.t1 < start || (!live && r.t1 > t)) continue; const x = X(r.t1); cx.fillStyle = colorOf(r.grade); cx.fillRect(x - 13 * d, 4 * d, 26 * d, 18 * d); cx.fillStyle = '#0b0b0b'; cx.fillText(r.grade + r.score, x - 11 * d, 17 * d, 22 * d); }
  cx.fillStyle = '#ffffff'; cx.fillRect(X(t) - d, 0, 2 * d, H);
  cx.fillStyle = '#6b7389'; cx.font = `${10 * d}px system-ui`; cx.fillText('joint angle over the set · chart recorder', 8 * d, H - 3 * d);
}
let sideT = 0;
function side(m, t, i) {
  const now = performance.now(); if (now - sideT < 150) return; sideT = now;
  const ex = EX[S.ex], last = S.reps.filter((r) => r.t1 <= t + 0.02).pop(), v = Math.max(0, speedAt(i));
  const row = (k, val, lvl) => `<div class="row"><span>${k}</span><b class="${lvl || ''}">${val}</b></div>`;
  const a = (x) => (x == null || !isFinite(x) ? '–' : Math.round(x) + '°');
  const checks = last ? Object.entries(ex.checks).map(([c, label]) => { const f = last.faults.find((x) => x.code === c); return `<div class="chk"><i>${f ? '✗' : '✓'}</i><span style="color:${f ? MAG : TEAL}">${esc(f ? f.msg : label)}</span></div>`; }).join('') : '<div class="tiny">waiting for the first rep…</div>';
  $('#sideinfo').innerHTML = `<div class="ttl"><span>${ex.name.toUpperCase()}</span><b>${last ? last.score : '–'}</b></div>
    <div class="tiny">${esc(S.engineUsed || 'live')} · rep ${last ? last.n : 0} of ${S.reps.length}</div>
    <h5>Speed now</h5><div class="speed">${v.toFixed(2)}<small> m/s ${ex.track === 'wr' ? 'bar' : ex.track === 'sh' ? 'shoulders' : 'hips'} ↑</small></div>
    <h5>Live</h5>${m && m.ok ? row('Knee', a(m.knee)) + row('Hip', a(m.hipA)) + row('Elbow', a(m.elbow)) + row('Torso lean', a(m.torso), m.torso > 45 ? 'bad' : m.torso > 25 ? 'warn' : '') + row('Body line', a(m.line), m.line < 160 && S.ex === 'pushup' ? 'bad' : '') + row('Elbow drift', a(m.elbowDrift), m.elbowDrift > 28 && S.ex === 'curl' ? 'bad' : '') : '<div class="tiny">no body in frame</div>'}
    <h5>Reps</h5><div class="reps">${S.reps.map((r) => `<span style="background:${colorOf(r.grade)}">${r.n}·${r.score}</span>`).join('') || '<span class="tiny">–</span>'}</div>
    ${last ? `<h5>Rep ${last.n} numbers</h5>${row('Tempo', last.dur + ' s', last.dur < 0.9 ? 'warn' : '')}${last.peakV != null ? row('Peak speed', last.peakV + ' m/s') + row('Travel', last.travelCm + ' cm') : ''}${last.variant ? `<div class="tiny" style="color:${AMBER}">${esc(last.variant)}</div>` : ''}` : ''}
    <h5>Rep ${last ? last.n : ''} checks</h5>${checks}`;
}
function seek(t) { vid.currentTime = Math.max(0, t); vid.play(); }
$('#play').onclick = () => (vid.paused ? vid.play() : vid.pause());
S.rate = 1; S.slowmo = true; S.ghostOn = true;
$('#ghostbtn').onclick = () => { S.ghostOn = !S.ghostOn; $('#ghostbtn').textContent = S.ghostOn ? '👻 Ghost of best rep: on' : '👻 Ghost of best rep: off'; };
$('#slow').onclick = () => { S.rate = S.rate === 1 ? 0.5 : 1; vid.playbackRate = S.rate; $('#slow').textContent = S.rate === 1 ? '0.5×' : '1×'; };
$('#slowmo').onclick = () => { S.slowmo = !S.slowmo; $('#slowmo').textContent = S.slowmo ? '🐢 Slow-mo on faults: on' : '🐢 Slow-mo on faults: off'; };

/* ---------- 🎓 Form Fix: a slow, guided walk through every mistake ---------- */
const waitUntil = (fn) => new Promise((r) => { const k = () => (fn() ? r() : requestAnimationFrame(k)); k(); });
let coachStep = 0, coachList = [], coachGo = null;
$('#coach').onclick = () => startCoach();
async function startCoach(from = 0) {
  coachList = S.reps.flatMap((r) => r.faults.map((f) => ({ r, f }))).sort((a, b) => b.f.pen - a.f.pen || a.f.t - b.f.t).slice(0, 8).sort((a, b) => a.f.t - b.f.t);
  if (!coachList.length) { toast('🎉 Nothing to fix. Every rep was clean!'); confetti(); return; }
  S.coachOn = true; coachStep = from; const box = $('#coachbox'); box.hidden = false;
  stage.scrollIntoView({ behavior: 'smooth', block: 'center' });
  while (S.coachOn && coachStep < coachList.length) {
    const { r, f } = coachList[coachStep], my = coachStep;
    S.fixNow = null;
    box.innerHTML = `<div class="cb-top">🎓 Form Fix ${coachStep + 1} of ${coachList.length} · rep ${r.n} · ${fmt(f.t)}</div><b>Watch…</b>`;
    vid.pause(); vid.currentTime = Math.max(0, f.t - 1.6); vid.playbackRate = 0.4; await vid.play().catch(() => {});
    await waitUntil(() => !S.coachOn || coachStep !== my || vid.currentTime >= f.t || vid.ended);
    if (!S.coachOn || coachStep !== my) continue;
    vid.pause(); vid.currentTime = f.t; S.fixNow = f;
    box.innerHTML = `<div class="cb-top">🎓 Form Fix ${coachStep + 1} of ${coachList.length} · rep ${r.n} · ${fmt(f.t)}</div>
      <div class="cb-bad">✗ ${esc(f.msg)}</div><div class="cb-good">→ ${esc(cueTxt(f.cue))}</div>
      <div class="cb-leg"><span style="color:${MAG}">━ you</span> <span style="color:${TEAL}">┅ corrected</span> <span>➜ move this way</span></div>
      <div class="cb-btns"><button type="button" class="ghost" data-a="prev">← Prev</button><button type="button" class="ghost" data-a="replay">↺ Replay</button><button type="button" data-a="next">${coachStep + 1 < coachList.length ? 'Next fix →' : 'Finish ✓'}</button><button type="button" class="ghost" data-a="exit">✕</button></div>`;
    say(`Rep ${r.n}. ${f.msg.replace(/\(.*?\)/g, '')}. ${cueTxt(f.cue)}.`, true);
    const a = await new Promise((res) => { coachGo = res; });
    if (a === 'next') coachStep++; else if (a === 'prev') coachStep = Math.max(0, coachStep - 1); else if (a === 'exit') S.coachOn = false;
  }
  S.coachOn = false; S.fixNow = null; box.hidden = true; vid.playbackRate = S.rate;
  if (coachStep >= coachList.length) { toast('✅ That’s every fix. Now go film another set!'); say(S.desi ? 'Bas! Ab dobara karo.' : 'That is every fix. Now go film another set.', true); }
}
$('#coachbox').onclick = (e) => { const b = e.target.closest('[data-a]'); if (b && coachGo) { const g = coachGo; coachGo = null; g(b.dataset.a); } };

/* ---------- live camera ---------- */
let cam = null, rec = null, chunks = [], liveT0 = 0, liveEngine = null;
function stopCam() { if (cam) cam.getTracks().forEach((t) => t.stop()); cam = null; }
$('#live').onclick = async () => {
  resetStudio(); show('studio'); S.mode = 'live';
  try {
    busy(true, 'Loading MediaPipe pose model…', 0.2);
    const lmk = await getLandmarker();
    busy(true, 'Starting camera…', 0.6);
    cam = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' }, audio: false });
    vid.src = ''; vid.srcObject = cam; await vid.play();
    sizeStage(vid.videoWidth, vid.videoHeight); stage.classList.add('mirror'); busy(false);
    say(`Step back so your whole body is in frame. ${EX[S.ex].name} in 3.`, true);
    const cd = $('#count'); cd.hidden = false;
    const cdT0 = performance.now(), cdWatch = setInterval(() => { try { eggs(null, (performance.now() - cdT0) / 1000, toArr(lmk.detectForVideo(vid, tick(performance.now())))); } catch (e) { /* */ } }, 120);
    for (const n of [3, 2, 1]) { cd.textContent = n; await sleep(900); }
    clearInterval(cdWatch); namasteSince = 0;
    cd.textContent = S.desi ? 'Chalo!' : 'Go!'; say(S.desi ? 'Chalo!' : 'Go!', true); await sleep(500); cd.hidden = true;
    liveEngine = new RepEngine(S.ex, S.height); S.frames = []; chunks = [];
    try { rec = new MediaRecorder(cam, { mimeType: MediaRecorder.isTypeSupported('video/webm;codecs=vp9') ? 'video/webm;codecs=vp9' : MediaRecorder.isTypeSupported('video/webm') ? 'video/webm' : 'video/mp4' }); rec.ondataavailable = (e) => e.data.size && chunks.push(e.data); rec.start(500); } catch (e) { rec = null; }
    liveT0 = performance.now(); $('#stop').hidden = false;
    const loop = () => {
      if (!cam) return;
      const now = performance.now(), t = (now - liveT0) / 1000;
      const lm = toArr(lmk.detectForVideo(vid, tick(now)));
      S.frames.push({ t: +t.toFixed(3), lm }); if (lm) { const bm = metricsCache(S.frames[S.frames.length - 1]); if (bm.ok && bm.bodyH > S.bodyH) S.bodyH = bm.bodyH; }
      let col = '#22c55e', m = null;
      if (lm) {
        const o = liveEngine.feed(t, lm, S.aspect); m = o.m; if (liveEngine.lockSide && !S.side) { S.side = liveEngine.lockSide; mcReset(); }
        if (o.cue) { col = '#ef4444'; cue(cueTxt(o.cue)); say(cueTxt(o.cue)); }
        if (o.ev) {
          S.reps = liveEngine.reps; $('#hreps').textContent = o.ev.n; setGrade(o.ev); pop(o.ev); repEggs(o.ev);
          const f = o.ev.faults[0];
          say(f ? `${o.ev.n}. ${cueTxt(f.cue)}` : `${o.ev.n}${o.ev.n % 5 === 0 ? (S.desi ? ', shabaash' : ', great') : ''}`, true);
        }
        eggs(m, t, lm);
      } else cue('Step into frame', true);
      const li = S.frames.length - 1; draw(lm, m, col === '#ef4444' ? MAG : TEAL, { trail: trailAt(li, 18) }); side(m, t, li); drawChart(t, true); miniPF((performance.now() / 4000) % 1);
      raf = requestAnimationFrame(loop);
    };
    loop();
  } catch (err) { busy(true, '⚠️ ' + (err.message || err), 0); console.error(err); }
};
$('#stop').onclick = async () => {
  cancelAnimationFrame(raf); $('#stop').hidden = true;
  const done = new Promise((r) => { if (rec && rec.state !== 'inactive') { rec.onstop = r; rec.stop(); } else r(); });
  await done; stopCam(); stage.classList.remove('mirror');
  S.reps = liveEngine ? liveEngine.reps : []; S.engineUsed = 'Browser · MediaPipe (live)';
  S.raw = S.frames.slice();
  if (chunks.length) {
    vid.srcObject = null; vid.src = URL.createObjectURL(new Blob(chunks, { type: chunks[0].type || 'video/webm' }));
    await new Promise((r) => { vid.onloadedmetadata = r; setTimeout(r, 1500); });
    // webm from MediaRecorder often reports Infinity duration until we seek to the end
    if (!isFinite(vid.duration)) { vid.currentTime = 1e9; await new Promise((r) => { vid.ontimeupdate = () => { vid.ontimeupdate = null; r(); }; setTimeout(r, 1500); }); vid.currentTime = 0; }
    setupPlayback();
  }
  if (S.reps.length >= 5 && S.reps.every((r) => r.grade === 'A')) { confetti(['🥇', '✨', '🏆']); toast('🥇 Gold set: every rep an A. Shabaash!'); }
  await report();
};

/* ---------- AI report ---------- */
async function report() {
  const el = $('#report'); el.hidden = false; el.innerHTML = '<div class="card"><div class="spin"></div> Ustaad is reviewing your reps…</div>';
  const payload = { exercise: EX[S.ex].name, desi: S.desi, lifter_height_cm: S.height, velocity_trend: velo(S.reps), reps: S.reps.map((r) => ({ n: r.n, start: +r.t0.toFixed(2), end: +r.t1.toFixed(2), seconds: r.dur, score: r.score, grade: r.grade, depth_deg: r.depth, view: S.clip && S.clip.quality.view, peak_speed_m_s: r.peakV, travel_cm: r.travelCm, variant: r.variant, faults: r.faults.map((f) => ({ at: +f.t.toFixed(2), issue: f.msg, cue: f.cue })) })) };
  let rep = null;
  if (S.reps.length && S.health.llm) {
    try { const r = await fetch('/api/grade', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }); if (r.ok) rep = await r.json(); } catch (e) { /* fallback */ }
  }
  if (!rep || rep.error) rep = localReport(S.ex, S.reps);
  if (S.reps.length && S.reps.every((r) => r.grade === 'A') && S.reps.length >= 5 && S.mode === 'upload') { confetti(['🥇', '✨', '🏆']); toast('🥇 Gold set: every rep an A. Shabaash!'); }
  const g = rep.overall >= 90 ? 'A' : rep.overall >= 80 ? 'B' : rep.overall >= 70 ? 'C' : rep.overall >= 60 ? 'D' : 'F';
  el.innerHTML = `
  <div class="card score-row"><div class="big" style="background:${colorOf(g)}"><div>${S.reps.length ? g : '–'}<small>${rep.overall}/100</small></div></div>
    <div><h3>${esc(rep.headline)}</h3><p>${esc(rep.summary)}</p><p class="src">${S.reps.length} reps · ${esc(S.engineUsed || '')} · Coach: ${esc(rep.source || 'Claude')}</p></div></div>
  ${S.clip ? `<div class="card qual"><h4>Video check</h4><p>Body tracked in <b>${S.clip.quality.tracked}%</b> of ${S.clip.quality.frames} frames · ${S.clip.quality.fps} fps · <b>${S.clip.quality.view}</b> view, ${S.clip.side === 'L' ? 'left' : 'right'} side measured · your range ${S.clip.thresholds.range}° (rep counted below ${S.clip.thresholds.down}°, back up above ${S.clip.thresholds.up}°)${S.clip.detected.key ? ` · looks like: <b>${EX[S.clip.detected.key].name}</b>` : ''}</p>${S.clip.quality.notes.map((n) => `<p class="warnp">⚠️ ${esc(n)}</p>`).join('')}
    <p class="tiny">Wrong exercise? ${Object.entries(EX).map(([k, e]) => `<button type="button" class="ghost mini" data-ex="${k}">${e.icon} ${e.name}</button>`).join(' ')}</p></div>` : ''}
  <div class="cols">
    <div class="card"><h4>Fix these (tap a time to watch)</h4><ul>${(rep.fixes || []).map((f) => `<li class="fix"><button class="ts" data-t="${+f.t || 0}" type="button">${fmt(+f.t || 0)}</button><div><b>${esc(f.issue)}</b><span class="c">${esc(f.cue)}</span></div></li>`).join('') || '<li>Nothing major. Add load or reps next time.</li>'}</ul></div>
    <div class="card"><h4>What you did well</h4><ul class="good">${(rep.strengths || []).map((s) => `<li>${esc(s)}</li>`).join('')}</ul></div>
  </div>
  ${S.reps.length ? `<div class="card"><h4>Every rep</h4><table><tr><th>Rep</th><th>Time</th><th>Grade</th><th>Score</th><th>Tempo</th><th>Peak m/s</th><th>Notes</th></tr>
    ${S.reps.map((r) => `<tr class="rr" data-t="${r.t0}"><td>${r.n}</td><td>${fmt(r.t0)}</td><td><span class="g" style="background:${colorOf(r.grade)}">${r.grade}</span></td><td>${r.score}</td><td>${r.dur}s</td><td>${r.peakV ?? '–'}</td><td>${r.variant ? esc(r.variant) + '; ' : ''}${r.faults.length ? r.faults.map((f) => esc(f.msg)).join('; ') : '✓ clean'}</td></tr>`).join('')}</table></div>` : ''}`;
  if (S.reps.length) { const b = document.createElement('button'); b.type = 'button'; b.textContent = '📄 Technique analysis (2 pages, save as PDF)'; b.onclick = () => analysisDoc(rep); el.prepend(b); }
  el.querySelectorAll('[data-ex]').forEach((b) => (b.onclick = async () => { S.ex = b.dataset.ex; regrade(); setupPlayback(); await report(); vid.currentTime = 0; vid.play(); }));
  el.querySelectorAll('[data-t]').forEach((b) => (b.onclick = () => { seek(+b.dataset.t - 0.3); stage.scrollIntoView({ behavior: 'smooth', block: 'center' }); }));
}

/* ---------- boot ---------- */
renderExs();
fetch('/api/health').then((r) => r.json()).then((h) => {
  S.health = h;
}).catch(() => {});
if (window.speechSynthesis) speechSynthesis.getVoices();
getLandmarker().catch(() => {}); // warm up the model in the background

/* ---------- 2-page technique analysis (print / save as PDF) ---------- */
function analysisDoc(rep) {
  const ex = EX[S.ex], R = S.reps, avg = Math.round(R.reduce((a, r) => a + r.score, 0) / R.length);
  const vs = R.filter((r) => r.peakV > 0.05), avgV = vs.length ? (vs.reduce((a, r) => a + r.peakV, 0) / vs.length).toFixed(2) : '–';
  const variant = R.find((r) => r.variant);
  const dial = (r) => `<div class="dial" style="--c:${colorOf(r.grade)}"><b>${r.score}</b><small>rep ${r.n}</small></div>`;
  const codes = Object.keys(ex.checks);
  const cell = (r, c) => { const f = r.faults.find((x) => x.code === c); return f ? `<td class="bad">${esc(f.msg)}</td>` : '<td class="ok">✓</td>'; };
  const verdict = (c) => { const n = R.filter((r) => r.faults.some((f) => f.code === c)).length; return n === 0 ? '<span class="ok">● on target</span>' : n === R.length ? '<span class="bad">● fix, every rep</span>' : `<span class="warn">● borderline, ${n} of ${R.length} reps</span>`; };
  const works = codes.filter((c) => !R.some((r) => r.faults.some((f) => f.code === c)));
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Ustaad · Technique analysis: ${esc(ex.name)}</title><style>
  @page { size: A4; margin: 14mm; } body { font: 11px/1.5 'Avenir Next', system-ui, sans-serif; color: #1b1f2a; margin: 0; }
  .pg { page-break-after: always; padding: 6px 4px; } .pg:last-child { page-break-after: auto; }
  .hero { background: repeating-linear-gradient(0deg,#eef3ee 0 1px,transparent 1px 14px),repeating-linear-gradient(90deg,#eef3ee 0 1px,#f7faf7 1px 14px); padding: 16px 18px; border-radius: 10px; display: flex; justify-content: space-between; align-items: center; gap: 12px; }
  h1 { font-size: 26px; margin: 0; line-height: 1.1; } h2 { font-size: 15px; margin: 18px 0 6px; } h3 { font-size: 12px; margin: 14px 0 4px; color: #6b4fd8; }
  .dials { display: flex; gap: 10px; flex-wrap: wrap; } .dial { width: 62px; height: 62px; border-radius: 50%; border: 5px solid var(--c); display: grid; place-items: center; text-align: center; background: #fff; }
  .dial b { font-size: 18px; display: block; line-height: 1; } .dial small { font-size: 8px; color: #777; }
  .stats { display: grid; grid-template-columns: repeat(4,1fr); gap: 10px; margin: 14px 0; } .stats div { border-top: 2px solid #1b1f2a; padding-top: 4px; } .stats b { font-size: 20px; display: block; } .stats small { color: #666; }
  .two { display: grid; grid-template-columns: 1fr 1fr; gap: 18px; } ol { padding-left: 18px; } ol li { margin: 4px 0; }
  table { width: 100%; border-collapse: collapse; font-size: 10px; } th, td { text-align: left; padding: 5px 6px; border-bottom: 1px solid #e3e6ee; vertical-align: top; } th { background: #f1f3f8; }
  .ok { color: #0f9d75; } .bad { color: #c2185b; } .warn { color: #c98a00; } .tiny { color: #777; font-size: 9px; } .tl { color:#ff8a1f; font-weight:700 }
  @media screen { body { max-width: 820px; margin: 20px auto; } .pg { border: 1px solid #ddd; padding: 24px; margin-bottom: 20px; border-radius: 8px; } .pbtn { position: fixed; right: 20px; top: 20px; padding: 10px 16px; background: #ff9933; border: 0; border-radius: 10px; font-weight: 800; cursor: pointer; } }
  @media print { .pbtn { display: none; } }
  </style></head><body><button class="pbtn" onclick="print()">Save as PDF</button>
  <section class="pg">
    <div class="hero"><div><h1>Technique analysis:<br>${esc(ex.name.toLowerCase())}${variant ? ' (push press)' : ''}</h1><p class="tiny">${R.length} reps · ${esc(S.engineUsed || '')} · ${new Date().toLocaleString()}</p></div><div class="dials">${R.slice(0, 8).map(dial).join('')}</div></div>
    <div class="stats"><div><b>${R.length}</b><small>reps analysed, ${S.frames.filter((f) => f.lm).length} of ${S.frames.length} frames tracked</small></div><div><b>${avg}</b><small>average score out of 100</small></div><div><b style="color:#6b4fd8">${variant ? 'Push press' : ex.name}</b><small>${variant ? 'leg drive recognised, allowed' : 'variant detected'}</small></div><div><b>${avgV} m/s</b><small>average peak speed${velo(R) ? '; ' + esc(velo(R)) : ''}</small></div></div>
    <p><b>Verdict: ${esc(rep.headline)}.</b> ${esc(rep.summary)}</p>
    <div class="two"><div>
      <h3>What works</h3><ul>${(rep.strengths || []).map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
      ${variant ? `<h3>Recognised variant</h3><p>${esc(variant.variant)}. Judged as a push press, not flagged as cheating.</p>` : ''}
    </div><div>
      <h3>How it was measured</h3><p>FFmpeg sliced the video into frames; MediaPipe Pose Landmarker found 33 body points in each. Joint angles are measured from the side facing the camera. Each rep is detected by a state machine on the main joint angle (${esc(ex.name === 'Deadlift' ? 'hip' : ['squat', 'lunge'].includes(S.ex) ? 'knee' : 'elbow')}). Centimetres and m/s are scaled from your height (${S.height} cm); speed is from the ${ex.track === 'wr' ? 'bar / wrists' : ex.track === 'sh' ? 'shoulders' : 'hips'}. Each check has a rule: error, borderline or allowed variant.</p>
    </div></div>
    <h2 style="border-top:2px solid #ff8a1f;padding-top:8px">Next session: ${Math.min(3, (rep.fixes || []).length) || 'no'} things</h2>
    <ol>${(rep.fixes || []).slice(0, 3).map((f) => `<li><b>${esc(f.cue)}.</b> ${esc(f.issue)} <span class="tl">@ ${fmt(+f.t || 0)}</span></li>`).join('') || '<li>Keep it up. Add weight or one more rep.</li>'}</ol>
  </section>
  <section class="pg">
    <h2>What each rep showed</h2><p class="tiny">Angles and scores come straight from the pose. ${R.length > 6 ? 'First 6 reps shown.' : ''}</p>
    <table><tr><th>Check</th>${R.slice(0, 6).map((r) => `<th>Rep ${r.n}</th>`).join('')}<th>Conclusion</th></tr>
      ${codes.map((c) => `<tr><td>${esc(ex.checks[c])}</td>${R.slice(0, 6).map((r) => cell(r, c)).join('')}<td>${verdict(c)}</td></tr>`).join('')}
      <tr><td>Depth / range (°)</td>${R.slice(0, 6).map((r) => `<td>${r.depth ?? '–'}°</td>`).join('')}<td></td></tr>
      <tr><td>Rep time</td>${R.slice(0, 6).map((r) => `<td>${r.dur} s</td>`).join('')}<td>${R.some((r) => r.dur < 0.9) ? '<span class="warn">● some rushed reps</span>' : '<span class="ok">● controlled</span>'}</td></tr>
      <tr><td>Peak speed up</td>${R.slice(0, 6).map((r) => `<td>${r.peakV ?? '–'} m/s</td>`).join('')}<td>${esc(velo(R)) || '–'}</td></tr>
      <tr><td>Travel</td>${R.slice(0, 6).map((r) => `<td>${r.travelCm ?? '–'} cm</td>`).join('')}<td></td></tr>
      <tr><td><b>Score</b></td>${R.slice(0, 6).map((r) => `<td><b style="color:${colorOf(r.grade)}">${r.score} ${r.grade}</b></td>`).join('')}<td><b>avg ${avg}</b></td></tr>
    </table>
    <h2>What works</h2>
    <table><tr><th>Element</th><th>Result</th></tr>${works.map((c) => `<tr><td>${esc(ex.checks[c])}</td><td class="ok">on target on all ${R.length} reps ●</td></tr>`).join('') || '<tr><td colspan="2">Nothing was clean on every rep yet. Start with fix #1.</td></tr>'}</table>
    <p class="tiny" style="margin-top:20px">Ustaad उस्ताद · AI personal trainer · Coach: ${esc(rep.source || '')}. Not medical advice; stop if anything hurts.</p>
  </section></body></html>`;
  const w = window.open('', '_blank'); if (!w) { toast('Allow pop-ups to open the analysis'); return; }
  w.document.write(html); w.document.close();
}

/* ---------- 📚 perfect form: library, player, synced mini ---------- */
const mpf = document.getElementById('minipf'), mpx = mpf.getContext('2d');
function miniPF(ph) { try { drawPF(mpx, mpf.width, mpf.height, S.ex, ph, { mini: true }); } catch (e) { /* never break replay */ } }
const PF = { key: 'squat', t: 0, playing: true, speed: 1, voice: true, last: -1, open: false };
// level 1–3, equipment
const KIT = {
  squat: [2, 'Barbell'], goblet: [1, 'Kettlebell'], lunge: [1, 'Bodyweight'], bulgarian: [2, 'Bench'], wallsit: [1, 'Bodyweight'], calf: [1, 'Bodyweight'],
  frontsquat: [3, 'Barbell'], ohsquat: [3, 'Barbell'], jumpsquat: [2, 'Bodyweight'], stepup: [1, 'Bench'],
  deadlift: [3, 'Barbell'], rdl: [2, 'Barbell'], goodmorning: [2, 'Barbell'], kbswing: [2, 'Kettlebell'], bridge: [1, 'Bodyweight'], hipthrust: [2, 'Bench'], kickback: [1, 'Bodyweight'],
  pushup: [2, 'Bodyweight'], press: [2, 'Barbell'], pushpress: [3, 'Barbell'], dip: [3, 'Bars'], frontraise: [1, 'Dumbbell'], inclinepush: [1, 'Bench'], kneepush: [1, 'Bodyweight'], wallpush: [1, 'Bodyweight'], bench: [2, 'Barbell'],
  row: [2, 'Dumbbell'], pullup: [3, 'Bars'], pulldown: [1, 'Machine'],
  curl: [1, 'Dumbbell'], tricep: [1, 'Dumbbell'],
  plank: [1, 'Bodyweight'], crunch: [1, 'Bodyweight'], climber: [2, 'Bodyweight'], superman: [1, 'Bodyweight'], birddog: [1, 'Bodyweight'], deadbug: [1, 'Bodyweight'], legraise: [2, 'Bodyweight'], highknees: [1, 'Bodyweight'],
};
const LEVEL = ['', 'Beginner', 'Intermediate', 'Advanced'];
const KITS = ['Any', 'Bodyweight', 'Dumbbell', 'Kettlebell', 'Barbell', 'Bench', 'Bars', 'Machine'];
const LIB = { cat: 'All', q: '', sel: 'squat', t0: performance.now(), lastSeg: -1, mus: null };
// which muscles each exercise trains (first = main)
const WORKS = {
  squat: ['quads', 'glutes', 'adductors', 'lowerback'], goblet: ['quads', 'glutes', 'abs'], frontsquat: ['quads', 'glutes', 'abs', 'upperback'], ohsquat: ['quads', 'glutes', 'delts', 'abs'],
  jumpsquat: ['quads', 'glutes', 'calves'], lunge: ['quads', 'glutes', 'adductors'], bulgarian: ['quads', 'glutes'], stepup: ['quads', 'glutes'], wallsit: ['quads'], calf: ['calves'],
  deadlift: ['glutes', 'hamstrings', 'lowerback', 'traps', 'forearms'], rdl: ['hamstrings', 'glutes', 'lowerback'], goodmorning: ['hamstrings', 'lowerback', 'glutes'], kbswing: ['glutes', 'hamstrings', 'lowerback', 'delts'],
  bridge: ['glutes', 'hamstrings'], hipthrust: ['glutes', 'hamstrings'], kickback: ['glutes'],
  pushup: ['chest', 'triceps', 'delts', 'abs'], inclinepush: ['chest', 'triceps', 'delts'], kneepush: ['chest', 'triceps', 'delts'], wallpush: ['chest', 'triceps', 'delts'], bench: ['chest', 'triceps', 'delts'],
  press: ['delts', 'triceps', 'traps'], pushpress: ['delts', 'triceps', 'quads'], dip: ['chest', 'triceps', 'delts'], frontraise: ['delts'],
  row: ['upperback', 'lats', 'biceps', 'traps'], pullup: ['lats', 'biceps', 'upperback', 'forearms'], pulldown: ['lats', 'biceps', 'upperback'],
  curl: ['biceps', 'forearms'], tricep: ['triceps'],
  plank: ['abs', 'obliques'], crunch: ['abs'], climber: ['abs', 'obliques', 'delts'], superman: ['lowerback', 'glutes'], birddog: ['abs', 'lowerback', 'glutes'], deadbug: ['abs', 'obliques'], legraise: ['abs'], highknees: ['quads', 'calves', 'abs'],
};
function mountBody() {
  const el = $('#bmx');
  el.innerHTML = `<figure>${buildBody('front', 'male')}<figcaption>Front</figcaption></figure><figure>${buildBody('back', 'male')}<figcaption>Back</figcaption></figure>`;
  el.querySelectorAll('.bm-m').forEach((g) => {
    const pick = () => { LIB.mus = LIB.mus === g.dataset.m ? null : g.dataset.m; renderLib(); };
    g.addEventListener('click', pick);
    g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } });
    g.insertAdjacentHTML('afterbegin', `<title>${MUSCLE_NAMES[g.dataset.m] || g.dataset.m}</title>`);
  });
  $('#bmx-clear').onclick = () => { LIB.mus = null; renderLib(); };
}
function paintBody() {
  const works = WORKS[LIB.sel] || [];
  $('#bmx').querySelectorAll('.bm-m').forEach((g) => { const m = g.dataset.m; g.classList.toggle('on', LIB.mus === m); g.classList.toggle('lit', !LIB.mus && works.includes(m)); g.classList.toggle('main', !LIB.mus && works[0] === m); });
  const n = LIB.mus ? Object.keys(FORM).filter(libMatch).length : 0;
  $('#bmx-label').textContent = LIB.mus ? `${MUSCLE_NAMES[LIB.mus]}: ${n} exercise${n === 1 ? '' : 's'}` : `${FORM[LIB.sel].name} works: ${works.map((m) => MUSCLE_NAMES[m]).join(', ')}`;
  $('#bmx-clear').hidden = !LIB.mus;
}
function libMatch(k) {
  const q = LIB.q.trim().toLowerCase(), mt = META[k] || ['', ''], kit = KIT[k] || [1, 'Bodyweight'];
  return (LIB.cat === 'All' || mt[0] === LIB.cat) && (!LIB.mus || (WORKS[k] || []).includes(LIB.mus)) && (!q || `${FORM[k].name} ${mt[1]} ${mt[0]} ${kit[1]} ${(WORKS[k] || []).map((m) => MUSCLE_NAMES[m]).join(' ')}`.toLowerCase().includes(q));
}
function libSelect(k, scroll) {
  LIB.sel = k; LIB.t0 = performance.now(); LIB.lastSeg = -1;
  const f = FORM[k], mt = META[k] || ['', ''], kit = KIT[k] || [1, 'Bodyweight'];
  $('#lp-t').textContent = f.name;
  $('#lp-m').textContent = `${mt[1]}, ${LEVEL[kit[0]].toLowerCase()}, ${kit[1].toLowerCase()}`;
  const b = $('#lp-badge'); b.textContent = EX[k] ? 'Graded on camera' : 'Form guide'; b.classList.toggle('g', !!EX[k]);
  $('#lp-cam').hidden = !EX[k];
  paintBody();
  $('#lib').querySelectorAll('[data-pf]').forEach((el) => { const on = el.dataset.pf === k; el.classList.toggle('on', on); el.setAttribute('aria-selected', on); if (on && scroll) el.scrollIntoView({ block: 'nearest' }); });
}
function renderLib() {
  const all = Object.keys(FORM), cnt = (c) => all.filter((k) => c === 'All' || (META[k] || [])[0] === c).length;
  $('#libcats').innerHTML = ['All', ...CATS].map((c) => `<button type="button" role="tab" aria-selected="${LIB.cat === c}" data-c="${c}" class="${LIB.cat === c ? 'on' : ''}">${c} <small>${cnt(c)}</small></button>`).join('');
  $('#libcats').querySelectorAll('[data-c]').forEach((b) => (b.onclick = () => { LIB.cat = b.dataset.c; renderLib(); }));
  const ks = all.filter(libMatch);
  const row = (k) => { const mt = META[k] || ['', '']; return `<button type="button" role="option" class="li" data-pf="${k}"><span class="li-n">${esc(FORM[k].name)}</span><span class="li-m">${esc(mt[1])}</span><span class="li-b ${EX[k] ? 'g' : ''}">${EX[k] ? 'graded' : 'guide'}</span></button>`; };
  $('#lib').innerHTML = !ks.length
    ? `<div class="lib-empty">Nothing here for that filter. <button type="button" class="ghost mini" id="libreset">Show all exercises</button></div>`
    : CATS.map((c) => { const g = ks.filter((k) => (META[k] || [])[0] === c); return g.length ? `<div class="lh">${c} <small>${g.length}</small></div>${g.map(row).join('')}` : ''; }).join('');
  const rs = document.getElementById('libreset'); if (rs) rs.onclick = () => { LIB.q = ''; LIB.mus = null; LIB.cat = 'All'; $('#libq').value = ''; renderLib(); };
  $('#lib').querySelectorAll('[data-pf]').forEach((b) => (b.onclick = () => libSelect(b.dataset.pf)));
  libSelect(ks.includes(LIB.sel) ? LIB.sel : ks[0] || 'squat');
}
$('#lib').addEventListener('keydown', (e) => {
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
  e.preventDefault(); const items = [...$('#lib').querySelectorAll('[data-pf]')], i = items.findIndex((x) => x.dataset.pf === LIB.sel);
  const n = items[Math.max(0, Math.min(items.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))]; if (n) { libSelect(n.dataset.pf, true); n.focus(); }
});
$('#lp-watch').onclick = () => openPF(LIB.sel);
$('#lp-cam').onclick = () => { if (!EX[LIB.sel]) return; S.ex = LIB.sel; renderExs(); $('#live').click(); };
$('#libq').oninput = (e) => { LIB.q = e.target.value; renderLib(); };
function openPF(key) {
  PF.key = key; PF.t = 0; PF.last = -1; PF.open = true; $('#pfm').hidden = false;
  $('#pfm-t').textContent = `The perfect ${FORM[key].name.toLowerCase()}`;
  const order = CATS.flatMap((c) => Object.keys(FORM).filter((k) => (META[k] || [])[0] === c)), idx = order.indexOf(key);
  $('#pfm-exs').innerHTML = `<button type="button" class="ghost pfm-nav" data-d="-1" aria-label="Previous exercise">‹</button>
    <select id="pfm-sel" aria-label="Exercise">${CATS.map((c) => `<optgroup label="${c}">${order.filter((k) => (META[k] || [])[0] === c).map((k) => `<option value="${k}" ${k === key ? 'selected' : ''}>${esc(FORM[k].name)}</option>`).join('')}</optgroup>`).join('')}</select>
    <button type="button" class="ghost pfm-nav" data-d="1" aria-label="Next exercise">›</button>
    <span class="pfm-count">${idx + 1} of ${order.length}</span>`;
  $('#pfm-sel').onchange = (e) => openPF(e.target.value);
  $('#pfm-exs').querySelectorAll('[data-d]').forEach((b) => (b.onclick = () => openPF(order[(idx + +b.dataset.d + order.length) % order.length])));
  $('#pfm-rules').innerHTML = FORM[key].rules.map(([h, t]) => `<div><b>${esc(h)}</b>${esc(t)}</div>`).join('');
}
$('#pfm-x').onclick = () => { PF.open = false; $('#pfm').hidden = true; PF.talking = false; speechSynthesis && speechSynthesis.cancel(); };
$('#pfm').onclick = (e) => { if (e.target.id === 'pfm') $('#pfm-x').click(); };
$('#pfm-play').onclick = () => { PF.playing = !PF.playing; if (!PF.playing) { PF.talking = false; speechSynthesis.cancel(); } else PF.last = -1; $('#pfm-play').textContent = PF.playing ? '❚❚ Pause' : '▶ Play'; };
$('#pfm-slow').onclick = () => { PF.speed = PF.speed === 1 ? 0.5 : PF.speed === 0.5 ? 0.25 : 1; $('#pfm-slow').textContent = `Speed ${PF.speed}×`; };
$('#pfm-voice').onclick = () => { PF.voice = !PF.voice; if (!PF.voice) { PF.talking = false; speechSynthesis.cancel(); } $('#pfm-voice').textContent = PF.voice ? '🔊 Narrate: on' : '🔇 Narrate: off'; };
$('#pfm-ph').oninput = (e) => { PF.t = e.target.value / 1000; PF.playing = false; PF.talking = false; speechSynthesis.cancel(); $('#pfm-play').textContent = '▶ Play'; };
$('#seeperfect').onclick = () => openPF(S.ex);
let pfPrev = performance.now();
function pfLoop(now) {
  requestAnimationFrame(pfLoop); // schedule first so one bad frame can never stop the animations
  try { pfFrame(now); } catch (e) { console.error('perfect form', e); }
}
// voice-led timing: each phase plays, then the figure waits at the end of that phase until the sentence is finished
const SEG_END = [0.12, 0.48, 0.62, 0.94];
function pfAdvance(t, step, holdAt) {
  if (holdAt == null) return (t + step) % 1;
  const dist = (holdAt - t + 1) % 1; // how far until the end of the phase being spoken (wraps past 1 for 'Start')
  return dist > 0.002 && step >= dist - 0.002 ? (holdAt - 0.002 + 1) % 1 : dist <= 0.002 ? t : (t + step) % 1;
}
function pfFrame(now) {
  const dt = (now - pfPrev) / 1000; pfPrev = now;
  if (PF.open) {
    const cv2 = $('#pfm-cv');
    const dpr = Math.min(2, devicePixelRatio || 1), want = Math.round(cv2.clientWidth * dpr); if (want > 0 && cv2.width !== want) { cv2.width = want; cv2.height = Math.round(want * 620 / 900); }
    if (PF.playing) PF.t = pfAdvance(PF.t, dt / (7 / PF.speed), PF.voice && PF.talking ? PF.holdAt : null);
    const r = drawPF(cv2.getContext('2d'), cv2.width, cv2.height, PF.key, PF.t);
    $('#pfm-ph').value = Math.round(PF.t * 1000);
    if (r.seg !== PF.last) {
      PF.last = r.seg; $('#pfm-say').textContent = r.text;
      PF.holdAt = SEG_END[r.seg];
      if (PF.voice && PF.playing) { PF.talking = true; const id = (PF.sayId = (PF.sayId || 0) + 1); say(r.text, true, () => { if (PF.sayId === id) PF.talking = false; }); }
    }
  } else if (!$('#home').hidden) {
    const lc = document.getElementById('lpcv');
    if (lc && lc.getBoundingClientRect().bottom > 0 && lc.getBoundingClientRect().top < innerHeight) {
      const dpr = Math.min(2, devicePixelRatio || 1), w = Math.round(lc.clientWidth * dpr); if (w > 0 && lc.width !== w) { lc.width = w; lc.height = Math.round(w * 0.62); }
      try { const r = drawPF(lc.getContext('2d'), lc.width, lc.height, LIB.sel, ((now - LIB.t0) / 6000) % 1); if (r.seg !== LIB.lastSeg) { LIB.lastSeg = r.seg; $('#lp-say').textContent = r.text; } } catch (e) { /* keep going */ }
    }
  }
}
mountBody(); renderLib(); requestAnimationFrame(pfLoop);

/* ---------- hero: a looping showreel of perfect form ---------- */
{
  const hc = document.getElementById('herocv'), hx = hc.getContext('2d'), order = ['squat', 'deadlift', 'pushup', 'kbswing', 'lunge', 'press', 'pullup', 'bridge'];
  let hi = 0, ht = 0, hp = performance.now();
  const cap = () => { const k = order[hi]; $('#herocap').innerHTML = `${FORM[k].icon} ${esc(FORM[k].name)}<small>perfect form</small>`; };
  cap();
  const loop = (now) => {
    requestAnimationFrame(loop);
    if ($('#home').hidden) { hp = now; return; }
    const dpr = Math.min(2, devicePixelRatio || 1), w = Math.round(hc.clientWidth * dpr); if (w > 0 && hc.width !== w) { hc.width = w; hc.height = Math.round(w * 0.75); }
    ht += (now - hp) / 4200; hp = now;
    if (ht >= 1) { ht -= 1; hi = (hi + 1) % order.length; cap(); }
    try { drawPF(hx, hc.width, hc.height, order[hi], ht, { mini: true }); } catch (e) { /* keep going */ }
  };
  requestAnimationFrame(loop);
}
/* drag & drop a video onto the upload card */
{
  const dz = document.getElementById('drop');
  ['dragenter', 'dragover'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.add('drag'); }));
  ['dragleave', 'drop'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.remove('drag'); }));
  dz.addEventListener('drop', (e) => { const f = e.dataTransfer.files && e.dataTransfer.files[0]; if (f && /^video\//.test(f.type)) analyzeFile(f); else if (f) toast('That is not a video file.'); });
}

addEventListener('pointerdown', function unlockVoice() { try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); } catch (e) { /* no voice */ } removeEventListener('pointerdown', unlockVoice); }, { once: true });
