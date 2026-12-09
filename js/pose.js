// FitMe AI form check: MediaPipe pose landmarks -> rep counting and form rules. Runs fully on-device.
import { FilesetResolver, PoseLandmarker } from '../mp/vision_bundle.mjs';

let landmarker = null, raf = 0, running = false;
const EDGES = [[11,12],[11,13],[13,15],[12,14],[14,16],[11,23],[12,24],[23,24],[23,25],[25,27],[24,26],[26,28],[27,31],[28,32]];

async function load(status) {
  if (landmarker) return landmarker;
  status('Loading AI engine…');
  const vision = await FilesetResolver.forVisionTasks(new URL('../mp/wasm', import.meta.url).href);
  status('Loading pose model…');
  const b64 = (await import('../mp/pose_model.js')).default;
  const bin = atob(b64), buf = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
  const opts = d => ({ baseOptions: { modelAssetBuffer: buf, delegate: d }, runningMode: 'VIDEO', numPoses: 1, minPoseDetectionConfidence: 0.5, minTrackingConfidence: 0.5 });
  try { landmarker = await PoseLandmarker.createFromOptions(vision, opts('GPU')); }
  catch (e) { landmarker = await PoseLandmarker.createFromOptions(vision, opts('CPU')); }
  return landmarker;
}

export function stop() { running = false; cancelAnimationFrame(raf); }

export async function start(video, canvas, kind, live, onState, status) {
  stop();
  const lm = await load(status);
  status(live ? 'Tracking live. Step back so your whole body is in frame.' : 'Analysing your video…');
  const ctx = canvas.getContext('2d');
  const A = makeAnalyser(kind);
  let lastT = -1, lastNow = performance.now();
  running = true;
  const loop = () => {
    if (!running) return;
    raf = requestAnimationFrame(loop);
    if (!video.videoWidth) return;
    if (video.currentTime === lastT) { if (video.ended) { status('Done. Here’s your set summary.'); onState(A.state()); stop(); } return; }
    lastT = video.currentTime;
    const W = video.videoWidth, H = video.videoHeight;
    if (canvas.width !== W) { canvas.width = W; canvas.height = H; }
    const now = performance.now(), dt = Math.min(0.2, (now - lastNow) / 1000); lastNow = now;
    let r; try { r = lm.detectForVideo(video, now); } catch (e) { return; }
    ctx.clearRect(0, 0, W, H);
    const p = r.landmarks?.[0];
    if (!p) { A.none(); onState(A.state()); return; }
    const pt = p.map(q => ({ x: q.x * W, y: q.y * H, v: q.visibility ?? 1 }));
    A.frame(pt, dt);
    const st = A.state(), bad = st.live.some(l => !l[1]);
    ctx.lineWidth = Math.max(3, W / 160); ctx.lineCap = 'round';
    ctx.strokeStyle = bad ? '#ff7357' : '#c6f05f';
    for (const [a, b] of EDGES) { if (pt[a].v < .4 || pt[b].v < .4) continue; ctx.beginPath(); ctx.moveTo(pt[a].x, pt[a].y); ctx.lineTo(pt[b].x, pt[b].y); ctx.stroke(); }
    ctx.fillStyle = '#ffffff';
    for (const i of [0,11,12,13,14,15,16,23,24,25,26,27,28]) { if (pt[i].v < .4) continue; ctx.beginPath(); ctx.arc(pt[i].x, pt[i].y, Math.max(4, W / 120), 0, 7); ctx.fill(); }
    onState(st);
  };
  loop();
}

const ang = (a, b, c) => { const v1 = [a.x - b.x, a.y - b.y], v2 = [c.x - b.x, c.y - b.y]; const d = Math.hypot(...v1) * Math.hypot(...v2) || 1; return Math.acos(Math.max(-1, Math.min(1, (v1[0] * v2[0] + v1[1] * v2[1]) / d))) * 180 / Math.PI; };
const lean = (sh, hip) => Math.abs(Math.atan2(sh.x - hip.x, hip.y - sh.y) * 180 / Math.PI); // 0 = upright
const side = (p, ids) => { const L = ids.reduce((a, i) => a + p[i].v, 0), R = ids.reduce((a, i) => a + p[i + 1].v, 0); return L >= R ? 0 : 1; };
const J = (p, s) => ({ sh: p[11 + s], el: p[13 + s], wr: p[15 + s], hip: p[23 + s], kn: p[25 + s], an: p[27 + s], nose: p[0] });

function makeAnalyser(kind) {
  const S = { reps: 0, good: 0, hold: 0, goodHold: 0, issues: {}, live: [], down: false, cur: null };
  const addIssue = t => { S.issues[t] = (S.issues[t] || 0) + 1; };
  const finish = probs => { S.reps++; if (probs.length) probs.forEach(addIssue); else S.good++; S.live = probs.length ? probs.map(t => [t, false]) : [['Great rep!', true]]; };
  const R = {
    squat(p) {
      const j = J(p, side(p, [11, 23, 25, 27])), k = ang(j.hip, j.kn, j.an), ln = lean(j.sh, j.hip);
      if (!S.down && k < 125) { S.down = true; S.cur = { minK: k, maxLean: ln, valgus: false }; }
      if (S.down) {
        S.cur.minK = Math.min(S.cur.minK, k); S.cur.maxLean = Math.max(S.cur.maxLean, ln);
        const kd = Math.abs(p[25].x - p[26].x), ad = Math.abs(p[27].x - p[28].x);
        if (p[25].v > .6 && p[26].v > .6 && ad > 20 && kd < ad * 0.75 && k < 120) S.cur.valgus = true;
        S.live = [[k <= 100 ? 'Good depth, drive up' : 'Lower, hips to knee height', k <= 100]];
        if (k > 160) { S.down = false; const pr = []; if (S.cur.minK > 105) pr.push('Squat deeper: thighs to parallel'); if (S.cur.maxLean > 50) pr.push('Keep your chest up'); if (S.cur.valgus) pr.push('Push your knees out over your toes'); finish(pr); }
      }
    },
    pushup(p) {
      const j = J(p, side(p, [11, 13, 15, 23])), e = ang(j.sh, j.el, j.wr), body = ang(j.sh, j.hip, j.an);
      const lineY = j.sh.y + (j.an.y - j.sh.y) * ((j.hip.x - j.sh.x) / ((j.an.x - j.sh.x) || 1));
      const sag = j.hip.y > lineY;
      if (!S.down && e < 110) { S.down = true; S.cur = { minE: e, minBody: body, sag }; }
      if (S.down) {
        if (body < S.cur.minBody) { S.cur.minBody = body; S.cur.sag = sag; }
        S.cur.minE = Math.min(S.cur.minE, e);
        S.live = [[body < 155 ? (sag ? 'Hips sagging, squeeze glutes' : 'Hips too high') : e <= 95 ? 'Nice depth, press up' : 'Lower your chest', body >= 155 && e <= 95]];
        if (e > 150) { S.down = false; const pr = []; if (S.cur.minE > 95) pr.push('Go lower: chest close to the floor'); if (S.cur.minBody < 155) pr.push(S.cur.sag ? 'Keep hips up: body in a straight line' : 'Lower your hips into a straight line'); finish(pr); }
      }
    },
    lunge(p) {
      const kl = ang(p[23], p[25], p[27]), kr = ang(p[24], p[26], p[28]), k = Math.min(kl, kr), s = kl < kr ? 0 : 1, j = J(p, s), ln = lean(j.sh, j.hip);
      if (!S.down && k < 120) { S.down = true; S.cur = { minK: k, maxLean: ln }; }
      if (S.down) {
        S.cur.minK = Math.min(S.cur.minK, k); S.cur.maxLean = Math.max(S.cur.maxLean, ln);
        S.live = [[k <= 100 ? 'Good depth' : 'Drop the back knee lower', k <= 100]];
        if (k > 155) { S.down = false; const pr = []; if (S.cur.minK > 105) pr.push('Lunge deeper: both knees near 90°'); if (S.cur.maxLean > 30) pr.push('Keep your torso upright'); finish(pr); }
      }
    },
    curl(p) {
      const j = J(p, side(p, [11, 13, 15])), e = ang(j.sh, j.el, j.wr), upper = Math.hypot(j.sh.x - j.el.x, j.sh.y - j.el.y) || 1, drift = Math.abs(j.el.x - j.sh.x) / upper;
      if (!S.cur) S.cur = { maxE: e, drift: 0, top: false };
      S.cur.maxE = Math.max(S.cur.maxE, e); S.cur.drift = Math.max(S.cur.drift, drift);
      if (!S.cur.top && e < 60) { S.cur.top = true; }
      S.live = [[drift > 0.45 ? 'Keep your elbows pinned' : e < 60 ? 'Squeeze, then lower slowly' : 'Curl up', drift <= 0.45]];
      if (S.cur.top && e > 140) { const pr = []; if (S.cur.drift > 0.45) pr.push('Elbows drifting: keep them at your sides'); if (S.cur.maxE < 150) pr.push('Straighten your arm fully at the bottom'); finish(pr); S.cur = { maxE: e, drift: 0, top: false }; }
    },
    press(p) {
      const j = J(p, side(p, [11, 13, 15])), e = ang(j.sh, j.el, j.wr), ln = lean(j.sh, j.hip), up = j.wr.y < j.nose.y;
      if (!S.cur) S.cur = { maxE: 0, maxLean: 0, armed: false };
      if (e < 100) S.cur.armed = true;
      if (S.cur.armed) { S.cur.maxE = Math.max(S.cur.maxE, e); S.cur.maxLean = Math.max(S.cur.maxLean, ln); }
      S.live = [[ln > 15 ? 'Don’t lean back, brace your core' : up && e > 155 ? 'Locked out, lower with control' : 'Press up', ln <= 15]];
      if (S.cur.armed && up && e > 150) { /* top reached */ S.cur.top = true; }
      if (S.cur.top && e < 100) { const pr = []; if (S.cur.maxE < 160) pr.push('Lock out fully overhead'); if (S.cur.maxLean > 15) pr.push('Avoid leaning back: squeeze glutes'); finish(pr); S.cur = { maxE: 0, maxLean: 0, armed: true }; }
    },
    jack(p) {
      const sw = Math.abs(p[11].x - p[12].x) || 1, ad = Math.abs(p[27].x - p[28].x), handsUp = p[15].y < p[11].y && p[16].y < p[12].y, handsDown = p[15].y > p[11].y && p[16].y > p[12].y;
      if (!S.cur) S.cur = { open: false };
      if (!S.cur.open && handsUp && ad > sw * 1.4) { S.cur.open = true; S.cur.full = p[15].y < p[0].y && p[16].y < p[0].y; }
      if (S.cur.open && handsDown && ad < sw * 1.2) { finish(S.cur.full ? [] : ['Bring hands all the way overhead']); S.cur = { open: false }; }
      if (!S.live.length) S.live = [['Jump!', true]];
    },
    plank(p, dt) {
      const j = J(p, side(p, [11, 23, 27])), body = ang(j.sh, j.hip, j.an), flat = Math.abs(j.sh.y - j.an.y) < Math.abs(j.sh.x - j.an.x) * 0.6;
      if (!flat) { S.live = [['Get into plank position', false]]; return; }
      S.hold += dt;
      const lineY = j.sh.y + (j.an.y - j.sh.y) * ((j.hip.x - j.sh.x) / ((j.an.x - j.sh.x) || 1)), sag = j.hip.y > lineY;
      if (body >= 165) { S.goodHold += dt; S.live = [['Strong straight line', true]]; }
      else { const t = sag ? 'Hips sagging: tuck pelvis, squeeze glutes' : 'Hips too high: lower them'; S.live = [[t, false]]; S._acc = (S._acc || 0) + dt; if (S._acc > 1) { addIssue(t); S._acc = 0; } }
    },
  };
  return {
    frame(p, dt) { (R[kind] || R.squat)(p, dt); },
    none() { S.live = [['Step into frame', false]]; },
    state() { const score = kind === 'plank' ? (S.hold > 2 ? Math.round(S.goodHold / S.hold * 100) : null) : (S.reps ? Math.round(S.good / S.reps * 100) : null); return { reps: S.reps, good: S.good, hold: S.hold, goodHold: S.goodHold, issues: S.issues, live: S.live, score }; },
  };
}
