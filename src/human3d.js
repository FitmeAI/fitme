/* FitMe AI 3D coach: a realistic rigged person (Microsoft Rocketbox sports avatars, MIT licence)
   posed every frame from the same exercise poses that drive the 2D figures (js/anim.js).
   One WebGL canvas is moved into whichever exercise stage is on screen. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const MODELS = { f: 'models/female.glb?v=1', m: 'models/male.glb?v=1' };
let renderer, scene, cam, keyL, floor, canvas, holder, cur = null, wantSex = 'f', lastK = '', loading = {}, cache = {}, frame = 0;

function setup() {
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  canvas = renderer.domElement; canvas.className = 'h3d';
  scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x9aa0a8, 1.5));
  keyL = new THREE.DirectionalLight(0xffffff, 2.4); keyL.position.set(-1.5, 4, 3); keyL.castShadow = true;
  keyL.shadow.mapSize.set(1024, 1024); Object.assign(keyL.shadow.camera, { left: -2.5, right: 2.5, top: 2.5, bottom: -2.5, near: .5, far: 12 }); keyL.shadow.radius = 6; keyL.shadow.bias = -0.0005;
  scene.add(keyL); scene.add(keyL.target);
  const rim = new THREE.DirectionalLight(0xdfe8ff, 1.1); rim.position.set(2, 2.5, -3); scene.add(rim);
  floor = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), new THREE.ShadowMaterial({ opacity: .22 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  cam = new THREE.PerspectiveCamera(26, 1, .05, 50);
}

function load(sex) {
  if (cache[sex] || loading[sex]) return;
  loading[sex] = true;
  new GLTFLoader().load(MODELS[sex], g => {
    const root = g.scene, wrap = new THREE.Group(); wrap.add(root);
    root.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; const ms = Array.isArray(o.material) ? o.material : [o.material]; ms.forEach(m => { m.roughness = .7; if (m.transparent) { m.depthWrite = true; } }); } });
    const box = new THREE.Box3().setFromObject(root), h = box.max.y - box.min.y;
    root.scale.multiplyScalar(1.72 / h); root.updateMatrixWorld(true);
    const box2 = new THREE.Box3().setFromObject(root); root.position.y -= box2.min.y; root.position.x -= (box2.min.x + box2.max.x) / 2; root.position.z -= (box2.min.z + box2.max.z) / 2;
    wrap.rotation.y = -Math.PI / 2; // face -X, the way the 2D figures face
    const B = {}; root.traverse(o => { if (o.isBone) B[o.name.replace(/^Bip01_?/, '') || 'Root'] = o; });
    const rest = new Map(); root.traverse(o => { if (o.isBone) rest.set(o, { q: o.quaternion.clone(), p: o.position.clone() }); });
    wrap.updateMatrixWorld(true);
    const wp = b => b.getWorldPosition(V());
    const leg = wp(B.R_Thigh).distanceTo(wp(B.R_Calf)) + wp(B.R_Calf).distanceTo(wp(B.R_Foot));
    const sh = wp(B.L_UpperArm).z - wp(B.R_UpperArm).z, hip = wp(B.L_Thigh).z - wp(B.R_Thigh).z;
    const ank = (wp(B.L_Foot).y + wp(B.R_Foot).y) / 2;
    cache[sex] = { wrap, root, B, rest, leg, sh, hip, ank };
  }, undefined, () => { loading[sex] = false; });
}

const qTmp = new THREE.Quaternion(), qP = new THREE.Quaternion(), qW = new THREE.Quaternion();
function aim(bone, child, dir) {
  bone.updateMatrixWorld(true);
  const a = bone.getWorldPosition(V()), b = child.getWorldPosition(V()), c = b.sub(a);
  if (c.lengthSq() < 1e-10 || dir.lengthSq() < 1e-10) return;
  c.normalize(); const dn = dir.clone().normalize();
  if (Math.abs(c.z) < .35 && Math.abs(dn.z) < .35) { const a = Math.atan2(dn.y, dn.x) - Math.atan2(c.y, c.x); qTmp.setFromAxisAngle(V(0, 0, 1), a); if (Math.abs(c.z - dn.z) > .02) { const c2 = c.clone().applyQuaternion(qTmp); qTmp.premultiply(new THREE.Quaternion().setFromUnitVectors(c2, dn)); } }
  else qTmp.setFromUnitVectors(c, dn);
  bone.getWorldQuaternion(qW); qW.premultiply(qTmp);
  bone.parent.getWorldQuaternion(qP); bone.quaternion.copy(qP.invert().multiply(qW));
  bone.updateMatrixWorld(true);
}

function pose(m, f, S, up) {
  const fr = m.front;
  const { B, rest, root, wrap } = m;
  rest.forEach((r, b) => { b.quaternion.copy(r.q); b.position.copy(r.p); });
  wrap.updateMatrixWorld(true);
  const P = pt => V((pt[0] - 50) * S, (96 - pt[1]) * S + m.ank * (pt[1] > 92 ? .35 : 1), 0), D = (a, b) => P(b).sub(P(a));
  m.wrap.position.set(0, 0, 0); wrap.updateMatrixWorld(true);
  // hips to the pose's hip point
  const target = P(f.p), now = B.L_Thigh.getWorldPosition(V()).add(B.R_Thigh.getWorldPosition(V())).multiplyScalar(.5), delta = target.sub(now); delta.z = 0;
  const pr = B.Root || B.Pelvis.parent; const inv = new THREE.Matrix4().copy(pr.parent.matrixWorld).invert();
  const lp = pr.getWorldPosition(V()).add(delta).applyMatrix4(inv); pr.position.copy(lp); wrap.updateMatrixWorld(true);
  const torso = dir => {
    // the hips tilt at most ~100 degrees; the spine bends the rest (forward folds, dogs)
    const ang = Math.atan2(-dir.x, dir.y), pang = Math.max(-1.75, Math.min(1.75, ang)), rot = a => V(-Math.sin(a), Math.cos(a), 0);
    aim(B.Pelvis, B.Neck, rot(pang));
    if (up) { const ax = rot(pang); B.Pelvis.getWorldQuaternion(qW); qW.premultiply(qTmp.setFromAxisAngle(ax, Math.PI)); B.Pelvis.parent.getWorldQuaternion(qP); B.Pelvis.quaternion.copy(qP.invert().multiply(qW)); B.Pelvis.updateMatrixWorld(true); }
    aim(B.Spine, B.Spine2, rot((pang + ang) / 2));
    aim(B.Spine1, B.Neck, rot(ang));
  };
  let tdir = D(f.p, f.n); torso(tdir);
  // hands planted on the floor (plank, push-up, dog): tilt the torso until the arms can reach
  const nearH = up ? 'L' : 'L', handT = up ? f.ah : f.bh;
  if (!m.front && Math.max(f.ah[1], f.bh[1]) >= 88 && !up) {
    const arm = m.armLen || (m.armLen = (() => { const a = B.L_UpperArm.getWorldPosition(V()), b = B.L_Forearm.getWorldPosition(V()), c = B.L_Hand.getWorldPosition(V()); return a.distanceTo(b) + b.distanceTo(c); })());
    const T = P(handT), gap = ang => { const d = tdir.clone().applyAxisAngle(V(0, 0, 1), ang); torso(d); const sh = B.L_UpperArm.getWorldPosition(V()); sh.z = 0; return sh.distanceTo(T) - arm * .96; };
    const g0 = gap(0);
    if (g0 > 0) {
      const shY = a => { torso(tdir.clone().applyAxisAngle(V(0, 0, 1), a)); return B.L_UpperArm.getWorldPosition(V()).y; }; const s = shY(.1) < shY(-.1) ? 1 : -1; let lo = 0, hi = s * .7, best = 0;
      if (gap(hi) > 0) best = hi; else { for (let i = 0; i < 7; i++) { const mid = (lo + hi) / 2; if (gap(mid) > 0) lo = mid; else hi = mid; } best = hi; }
      tdir = tdir.clone().applyAxisAngle(V(0, 0, 1), best);
    }
    torso(tdir);
  }
  // head: keep the rest neck angle, then turn it by how far the 2D head leans off the torso line
  { const t = tdir.clone(), hd = D(f.n, f.h), ang = Math.atan2(hd.y, hd.x) - Math.atan2(t.y, t.x), a = Math.atan2(Math.sin(ang), Math.cos(ang));
    B.Neck.getWorldQuaternion(qW); qW.premultiply(qTmp.setFromAxisAngle(V(0, 0, 1), a * .8)); B.Neck.parent.getWorldQuaternion(qP); B.Neck.quaternion.copy(qP.invert().multiply(qW)); B.Neck.updateMatrixWorld(true); }
  // limbs: two-bone IK to the 2D hand and foot positions, bending the way the 2D elbow or knee bends
  const arms = fr ? (f.ah[0] < f.bh[0] ? [['R', 'ae', 'ah'], ['L', 'be', 'bh']] : [['L', 'ae', 'ah'], ['R', 'be', 'bh']]) : up ? [['R', 'be', 'bh'], ['L', 'ae', 'ah']] : [['L', 'be', 'bh'], ['R', 'ae', 'ah']];
  for (const [s, e, h] of arms) {
    // free hands follow the 2D arm shape from the real 3D shoulder, scaled to the 3D arm, so curls, rows and presses get full range;
    // hands resting on the floor, a bench or a bar go to the exact spot instead
    let T = P(f[h]);
    if (f[h][1] < 88 && !(m.plant && m.plant[h])) {
      const arm3 = m.armLen || (m.armLen = (() => { const a = B.L_UpperArm.getWorldPosition(V()), b = B.L_Forearm.getWorldPosition(V()), c = B.L_Hand.getWorldPosition(V()); return a.distanceTo(b) + b.distanceTo(c); })());
      const arm2 = (Math.hypot(f.n[0] - f[e][0], f.n[1] - f[e][1]) + Math.hypot(f[e][0] - f[h][0], f[e][1] - f[h][1])) * S;
      const sh = B[s + '_UpperArm'].getWorldPosition(V()); T = sh.clone().add(D(f.n, f[h]).multiplyScalar(arm3 / Math.max(arm2, .01) * .97)); T.z = 0;
    }
    ik(B[s + '_UpperArm'], B[s + '_Forearm'], B[s + '_Hand'], T, D(f.n, f[e]), D(f.n, f[h]));
  }
  const legs = fr ? (f.lf[0] < f.rf[0] ? [['R', 'lk', 'lf'], ['L', 'rk', 'rf']] : [['L', 'lk', 'lf'], ['R', 'rk', 'rf']]) : up ? [['R', 'rk', 'rf'], ['L', 'lk', 'lf']] : [['L', 'rk', 'rf'], ['R', 'lk', 'lf']];
  for (const [s, k, ft] of legs) {
    ik(B[s + '_Thigh'], B[s + '_Calf'], B[s + '_Foot'], V((f[ft][0] - 50) * S, (96 - f[ft][1]) * S + m.ank, 0), D(f.p, f[k]), D(f.p, f[ft]));
    const sd = D(f[k], f[ft]).normalize(); // toes point 90 degrees from the shin, forward
    const toe = up ? V(-sd.y, sd.x, 0) : V(sd.y, -sd.x, 0); if (B[s + '_Toe0'] && !fr) aim(B[s + '_Foot'], B[s + '_Toe0'], toe.add(V(0, -.25, 0)));
  }
  m.hands = { L: B.L_Hand, R: B.R_Hand, map: Object.fromEntries(arms.map(([s, , h]) => [h, s])) };
}
function ik(a, b, c, T, mid2, end2) {
  a.updateMatrixWorld(true);
  const A = a.getWorldPosition(V()), Bp = b.getWorldPosition(V()), C = c.getWorldPosition(V());
  const l1 = A.distanceTo(Bp), l2 = Bp.distanceTo(C);
  T = T.clone(); T.z = A.z + (T.z || 0) * 0;
  let to = T.clone().sub(A); let d = to.length(); const dn = to.clone().normalize();
  d = Math.min(Math.max(d, Math.abs(l1 - l2) + 1e-3), l1 + l2 - 1e-3);
  // bend direction: the 2D middle joint's offset from the straight line
  const e2 = end2.clone().normalize(), pole = mid2.clone().sub(e2.clone().multiplyScalar(mid2.dot(e2)));
  let pd = pole.sub(dn.clone().multiplyScalar(pole.dot(dn))); if (pd.lengthSq() < 1e-8) pd = Bp.clone().sub(A).sub(dn.clone().multiplyScalar(Bp.clone().sub(A).dot(dn))); pd.normalize();
  const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d), hh = Math.sqrt(Math.max(0, l1 * l1 - along * along));
  const E = A.clone().add(dn.clone().multiplyScalar(along)).add(pd.multiplyScalar(hh));
  aim(a, b, E.sub(A)); b.updateMatrixWorld(true);
  aim(b, c, T.sub(b.getWorldPosition(V())));
}


/* ---- equipment ---- */
const MAT = {}; const mat = (k, c, o = {}) => MAT[k] || (MAT[k] = new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: .45, metalness: .5 }, o)));
const metal = () => mat('metal', 0xb9bec6, { metalness: .9, roughness: .3 }), rubber = () => mat('rubber', 0x1d1f23, { metalness: 0, roughness: .8 }), pad = () => mat('pad', 0x2a2d33, { metalness: 0, roughness: .65 });
const cyl = (r, len, m, axis = 'z') => { const g = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 24), m); if (axis === 'z') g.rotation.x = Math.PI / 2; if (axis === 'x') g.rotation.z = Math.PI / 2; g.castShadow = true; return g; };
function dumbbell(vertical) {
  const g = new THREE.Group(), ax = vertical ? 'y' : 'z';
  g.add(cyl(.016, .16, metal(), ax));
  for (const s of [-1, 1]) { const h = cyl(.05, .06, rubber(), ax); h.position[ax] = s * .1; g.add(h); }
  return g;
}
function kettlebell() { const g = new THREE.Group(), b = new THREE.Mesh(new THREE.SphereGeometry(.085, 24, 16), rubber()); b.position.y = -.1; b.castShadow = true; g.add(b); const h = new THREE.Mesh(new THREE.TorusGeometry(.045, .012, 10, 24, Math.PI), rubber()); h.position.y = -.04; g.add(h); return g; }
function barbell(plates, len = 1.7) { const g = new THREE.Group(); g.add(cyl(.016, len, metal())); if (plates) for (const s of [-1, 1]) { const p = cyl(.2, .045, rubber()); p.position.z = s * .62; g.add(p); const c = cyl(.03, .05, metal()); c.position.z = s * .67; g.add(c); } return g; }
function plate(r) { const p = cyl(r, .04, rubber()); return p; }
function bench(a, b) {
  const g = new THREE.Group(), d = b.clone().sub(a), len = d.length(), mid = a.clone().add(b).multiplyScalar(.5);
  const vert = Math.abs(d.y) > len * .7, top = new THREE.Mesh(new THREE.BoxGeometry(len, vert ? .05 : .07, vert ? .26 : .34), vert ? mat('frame', 0x3a3e45, { metalness: .6 }) : pad()); top.castShadow = top.receiveShadow = true;
  top.position.copy(mid); top.rotation.z = Math.atan2(d.y, d.x); g.add(top);
  if (Math.abs(d.y) < len * .5 && mid.y > .12) for (const t of [.1, .9]) { const p = a.clone().lerp(b, t), leg = new THREE.Mesh(new THREE.BoxGeometry(.04, p.y - .03, .22), mat('frame', 0x3a3e45, { metalness: .6 })); leg.position.set(p.x, (p.y - .03) / 2, 0); leg.castShadow = true; g.add(leg); }
  return g;
}
function buildProps(m, k, S) {
  if (m.props) { scene.remove(m.props.g); }
  { const B0 = mirF(FIGANIM.spec(k).B, m.mir), ln = FIGANIM.eqFor(k).eqs.filter(e => e[0] === 'ln' || e[0] === 'bar').map(e => m.mir ? [e[0], 100 - e[1], e[2], 100 - e[3], e[4]] : e);
    const near = (q, e) => { const ax = e[1], ay = e[2], bx = e[3], by = e[4], dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1, u = Math.max(0, Math.min(1, ((q[0] - ax) * dx + (q[1] - ay) * dy) / l2)); return Math.hypot(q[0] - ax - dx * u, q[1] - ay - dy * u) < 6; };
    m.plant = { ah: ln.some(e => near(B0.ah, e)), bh: ln.some(e => near(B0.bh, e)) }; }
  const g = new THREE.Group(), items = [], P = pt => V((pt[0] - 50) * S, (96 - pt[1]) * S, 0);
  const { eqs: eq0, att } = FIGANIM.eqFor(k);
  const eqs = eq0.map(e => m.mir ? e.map((v, i) => (i === 1 || (i === 3 && !['pl', 'wh', 'db', 'dbv', 'kb'].includes(e[0]))) ? 100 - v : v) : e);
  eqs.forEach((e, i) => {
    let [t] = e;
    const a = att[i] || [], held = a.filter(j => j === 'ah' || j === 'bh');
    let o = null, mode = 'move';
    if (t === 'db' || t === 'dbv' || t === 'kb') { o = t === 'kb' ? kettlebell() : dumbbell(t === 'dbv'); if (held.length) mode = 'hand'; }
    else if (t === 'bb') { o = barbell(true); if (held.length) mode = 'hands'; }
    else if ((t === 'bar' || t === 'ln') && Math.abs(e[1] - e[3]) < 3 && Math.abs(e[2] - e[4]) > 55) { const p1 = P([e[1], Math.min(e[2], e[4])]); o = new THREE.Mesh(new THREE.BoxGeometry(.06, p1.y + .1, 1.6), mat('wall', 0xf2f3f5, { metalness: 0, roughness: .9 })); o.receiveShadow = true; o.position.set(p1.x + (m.front ? 0 : .02), (p1.y + .1) / 2, -.2); mode = 'fixed'; }
    else if (/band/.test(k) && (t === 'ln' || t === 'cb')) { if (t === 'cb') { o = cyl(.008, 1, mat('band', 0xe9d53a, { metalness: 0, roughness: .6 }), 'y'); mode = 'cable'; } }
    else if (t === 'bar' && !/hang|pullup|chinup|wpullup|muscle|hangingleg|toes|x_legraise/.test(k)) { o = barbell(true); mode = 'hands'; }
    else if (t === 'bar') { o = barbell(false, 1.3); mode = 'static'; { for (const z of [-.62, .62]) { const p = P([e[1], e[2]]); const post = cyl(.025, p.y, mat('frame', 0x3a3e45, { metalness: .6 }), 'y'); post.position.set(0, -p.y / 2, z); o.add(post); } } }
    else if (t === 'pl') { if (held.length) { o = barbell(true); mode = 'hands'; } else o = plate((e[3] || 6) * S); }
    else if (t === 'wh') { o = cyl((e[3] || 5) * S, .06, rubber()); if (held.length) mode = 'hands'; }
    else if (t === 'ln' && Math.max(e[2], e[4]) < 16 && Math.abs(e[2] - e[4]) < 3) { o = barbell(false, 1.3); mode = 'static'; e = ['bar', e[1], e[2], e[3], e[4]]; for (const z of [-.62, .62]) { const p = P([e[1], e[2]]); const post = cyl(.025, p.y, mat('frame', 0x3a3e45, { metalness: .6 }), 'y'); post.position.set(0, -p.y / 2, z); o.add(post); } }
    else if (t === 'ln') { o = bench(P([e[1], e[2]]), P([e[3], e[4]])); { const one = eqs.some((q, j) => ['db', 'dbv', 'kb'].includes(q[0]) && (att[j] || []).some(x => x === 'ah' || x === 'bh')) && !eqs.some((q, j) => q[0] === 'bb'); const hj = eqs.map((q, j) => ['db', 'dbv', 'kb'].includes(q[0]) ? (att[j] || []).find(x => x === 'ah' || x === 'bh') : null).filter(Boolean); if (one && hj.length === 1 && !m.front) { const side = m.up ? (hj[0] === 'bh' ? 'R' : 'L') : (hj[0] === 'bh' ? 'L' : 'R'); o.position.z = side === 'L' ? -.2 : .2; } } mode = a.some(Boolean) ? 'move' : 'static'; }
    else if (t === 'cb') { o = cyl(.006, 1, mat('cable', 0x222222), 'y'); mode = 'cable'; }
    if (!o) return;
    const base = e[0] === 'ln' ? V() : e[0] === 'bar' ? P([(e[1] + e[3]) / 2, (e[2] + e[4]) / 2]) : P([e[1], e[2]]);
    if (e[0] !== 'ln' && mode !== 'fixed') o.position.copy(base);
    if (m.front && e[0] !== 'ln' && mode !== 'fixed') o.rotation.y = Math.PI / 2;
    g.add(o); items.push({ e, a, held, o, mode, base });
  });
  scene.add(g); m.props = { g, items, k };
}
function updateProps(m, f, B0, S) {
  const it = m.props && m.props.items; if (!it) return;
  const hw = j => m.B[m.hands.map[j] + '_Hand'].localToWorld(V(0, 0, 0)).lerp(m.B[m.hands.map[j] + '_Finger2'] ? m.B[m.hands.map[j] + '_Finger2'].getWorldPosition(V()) : m.B[m.hands.map[j] + '_Hand'].getWorldPosition(V()), .55);
  for (const x of it) {
    if (x.mode === 'hand') { x.o.position.copy(hw(x.held[0])); }
    else if (x.mode === 'hands') { const ps = ['ah', 'bh'].map(hw), c = ps[0].clone().add(ps[1]).multiplyScalar(.5); c.z = 0; x.o.position.copy(c); }
    else if (x.mode === 'move') { const js = x.a.filter(Boolean); if (!js.length) continue; let dx = 0, dy = 0; js.forEach(j => { dx += f[j][0] - B0[j][0]; dy += f[j][1] - B0[j][1]; }); const d = V(dx / js.length * S, -dy / js.length * S, 0); if (x.e[0] === 'ln') x.o.position.copy(d); else x.o.position.copy(x.base).add(d); }
    else if (x.mode === 'cable') { const e = x.e, P = pt => V((pt[0] - 50) * S, (96 - pt[1]) * S, 0); let A = P([e[1], e[2]]), Bq = P([e[3], e[4]]); if (x.a[1] === 'ah' || x.a[1] === 'bh') Bq = hw(x.a[1]); else if (x.a[0] === 'ah' || x.a[0] === 'bh') A = hw(x.a[0]); const d = Bq.clone().sub(A); x.o.position.copy(A.clone().add(Bq).multiplyScalar(.5)); x.o.scale.set(1, d.length(), 1); x.o.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); }
  }
}

function frameCam(spec, S, mir) {
  // frame every position of the move (sampled over its cycle) from a 3/4 front angle
  const xs = [], ys = [0];
  for (let t = 0; t < 6000; t += 200) { const f = mirF(FIGANIM.poseAt(spec, t), mir); for (const k in f) { xs.push((f[k][0] - 50) * S); ys.push((96 - f[k][1]) * S); } }
  const x0 = Math.min(...xs) - .18, x1 = Math.max(...xs) + .18, y1 = Math.max(...ys) + .32, y0 = -.05;
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, tf = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
  const dist = Math.max((y1 - y0) / (2 * tf), (x1 - x0) * .9 / (2 * tf * cam.aspect)) * 1.12 + (cam.aspect === 1 ? .1 : .4);
  const dir = V(-.5, .2, 1).normalize();
  cam.position.set(cx + dir.x * dist, cy + dir.y * dist, dir.z * dist); cam.lookAt(cx, cy, 0);
  keyL.target.position.set(cx, 0, 0);
}
// lying face up: knees above the hips, or a lying move by name
const SUP = /bridge|bench|corpse|happy|legsup|crunch|situp|sit_up|deadbug|hollow|legraise|flutter|scissor|pullover|fly$|skull|floorpress|supine|bicycle|vup|toetouch|hipthrust|lyingleg|windshield/;
const MIRK = ['h', 'n', 'p', 'ae', 'ah', 'be', 'bh', 'lk', 'lf', 'rk', 'rf'];
const mirF = (f, on) => { if (!on) return f; const o = {}; for (const k in f) o[k] = [100 - f[k][0], f[k][1]]; return o; };
// does the 2D figure face right (+x)? then mirror it so the 3D person faces the way the model does
function facesRight(B0) {
  const flat = Math.abs(B0.n[1] - B0.p[1]) < Math.abs(B0.n[0] - B0.p[0]) * 1.2 || B0.n[1] > B0.p[1];
  if (flat) return B0.h[0] > B0.p[0] + 2;
  const kn = (B0.lk[0] - (B0.p[0] + B0.lf[0]) / 2) + (B0.rk[0] - (B0.p[0] + B0.rf[0]) / 2);
  const hd = ((B0.ah[0] + B0.bh[0]) / 2 - B0.n[0]);
  const sc = kn + (Math.abs(hd) > 6 ? hd * .6 : 0) + (B0.h[0] - B0.n[0]) * .8;
  return sc > 3;
}
function frontal(B0) {
  const vert = Math.abs(B0.n[0] - B0.p[0]) < Math.abs(B0.n[1] - B0.p[1]) * .3, sa = B0.ah[0] - B0.n[0], sb = B0.bh[0] - B0.n[0], la = B0.lf[0] - B0.p[0], lb = B0.rf[0] - B0.p[0];
  return vert && ((sa * sb < 0 && Math.abs(sa) > 5 && Math.abs(sb) > 5) || (la * lb < 0 && Math.abs(la) > 5 && Math.abs(lb) > 5));
}
function supine(k, B0) {
  if (SUP.test(k)) return true;
  const torsoFlat = Math.abs(B0.n[1] - B0.p[1]) < Math.abs(B0.n[0] - B0.p[0]) * .6;
  return torsoFlat && Math.min(B0.lk[1], B0.rk[1]) < B0.p[1] - 6 && Math.max(B0.ah[1], B0.bh[1]) >= B0.n[1] - 2 && !/plank|push|cobra|table|down|child|crawl|bird|mountain|superman|swim/.test(k);
}
function inView(el) { const r = el.getBoundingClientRect(); return r.width > 0 && r.right > 20 && r.left < innerWidth - 20 && r.bottom > 0 && r.top < innerHeight; }
function live(m, svg, now) {
  const stage = svg.parentNode;
  if (canvas.parentNode !== stage) { stage.appendChild(canvas); stage.classList.add('is3d'); lastK = ''; }
  const w = stage.clientWidth - (stage.classList.contains('wk3d') ? 0 : 2), h = Math.round(Math.min(w * (stage.classList.contains('wk3d') ? .8 : 1.05), 420));
  if (canvas.width !== Math.round(w * renderer.getPixelRatio()) || canvas.height !== Math.round(h * renderer.getPixelRatio())) { renderer.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix(); lastK = ''; }
  draw(m, svg.dataset.k, now, true);
}
function draw(m, k, now, track) {
  const spec = FIGANIM.spec(k), B0r = spec.B, fr0 = frontal(B0r), mir = !fr0 && facesRight(B0r), B0 = mirF(B0r, mir);
  const leg2 = Math.hypot(B0.p[0] - B0.lk[0], B0.p[1] - B0.lk[1]) + Math.hypot(B0.lk[0] - B0.lf[0], B0.lk[1] - B0.lf[1]);
  const S = m.leg / leg2;
  if (!track || k !== lastK || !m.props || m.props.k !== k) { m.mir = mir; frameCam(spec, S, mir); if (track) lastK = k; m.front = fr0; m.up = !m.front && supine(k, B0); m.wrap.rotation.y = m.front ? 0 : -Math.PI / 2; buildProps(m, k, S); }
  const f = mirF(FIGANIM.poseAt(spec, now), mir); pose(m, f, S, m.up);
  const bar = m.props.items.find(x => x.e[0] === 'bar' && Math.min(Math.abs(B0.ah[1] - x.e[2]), Math.abs(B0.bh[1] - x.e[2])) < 10);
  if (bar && m.hands) { const hy = (m.B.L_Hand.getWorldPosition(V()).y + m.B.R_Hand.getWorldPosition(V()).y) / 2, by = (96 - bar.e[2]) * S; m.wrap.position.y = Math.min(.6, Math.max(0, by - hy - .02)); m.wrap.updateMatrixWorld(true); }
  updateProps(m, f, B0, S);
  renderer.render(scene, cam);
}
// still thumbnails of any move: <img data-snap="poseKey">
const SNAP = {};
function snaps(m) {
  const all = [...document.querySelectorAll('img[data-snap]:not([src])')]; const imgs = all.filter(inView); if (!imgs.length) { const cached = all.filter(i => SNAP[i.dataset.snap]); cached.forEach(i => i.src = SNAP[i.dataset.snap]); return false; }
  const pr = renderer.getPixelRatio(), ow = canvas.width / pr, oh = canvas.height / pr, oa = cam.aspect;
  renderer.setSize(200, 200); cam.aspect = 1; cam.updateProjectionMatrix(); renderer.setClearColor(0xeceef1, 1);
  let n = 0;
  for (const img of imgs) {
    const k = img.dataset.snap;
    if (!SNAP[k]) { if (n++ >= 3) break; draw(m, k, 900, false); SNAP[k] = canvas.toDataURL('image/jpeg', .86); }
    img.src = SNAP[k];
  }
  renderer.setClearColor(0x000000, 0); renderer.setSize(ow || 1, oh || 1); cam.aspect = oa; cam.updateProjectionMatrix(); lastK = '';
  return true;
}
function tick(now) {
  requestAnimationFrame(tick);
  if (H.fixed != null) now = H.fixed; else if (++frame % 2) return; // ~30 fps
  if (!window.FIGANIM) return;
  const svg = [...document.querySelectorAll('.stage svg.fig[data-k]')].find(s => inView(s.parentNode));
  const want = svg || [...document.querySelectorAll('img[data-snap]:not([src])')].some(inView);
  if (!want) { if (canvas && canvas.parentNode) { canvas.parentNode.classList.remove('is3d'); canvas.remove(); } return; }
  const sex = window.__SEX === 'm' ? 'm' : 'f';
  load(sex); const m = cache[sex]; if (!m) return;
  if (!renderer) setup();
  if (cur !== m) { if (cur) { scene.remove(cur.wrap); if (cur.props) scene.remove(cur.props.g); cur.props = null; } scene.add(m.wrap); cur = m; lastK = ''; for (const k in SNAP) delete SNAP[k]; document.querySelectorAll('img[data-snap]').forEach(i => i.removeAttribute('src')); }
  if (snaps(m)) return;
  if (svg) live(m, svg, now);
  else if (canvas.parentNode) { canvas.parentNode.classList.remove('is3d'); canvas.remove(); }
}
const params = new URLSearchParams(location.search);
const H = window.HUMAN3D = { cache, cur: () => cur, V, fixed: null };

if (!params.has('no3d')) requestAnimationFrame(tick);
