/* FitMe motion engine: every figure moves through its exercise.
   Each pose in P (app.js) is one key position. For each key we derive a second position
   (or a short sequence) and loop between them, solving elbows and knees with 2-bone IK
   so limbs keep their length. Equipment follows the hand, foot or hip it is attached to. */
(() => {
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const J = ['h', 'n', 'p', 'ae', 'ah', 'be', 'bh', 'lk', 'lf', 'rk', 'rf'];
  const LIMBS = [['n', 'ae', 'ah'], ['n', 'be', 'bh'], ['p', 'lk', 'lf'], ['p', 'rk', 'rf']];
  const flat = q => ({ h: [...q.h], n: [...q.n], p: [...q.p], ae: [...q.a[0]], ah: [...q.a[1]], be: [...q.b[0]], bh: [...q.b[1]], lk: [...q.l[0]], lf: [...q.l[1]], rk: [...q.r[0]], rf: [...q.r[1]] });
  const cp = f => { const o = {}; for (const k of J) o[k] = [...f[k]]; return o; };
  const d2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const add = (a, v) => [a[0] + v[0], a[1] + v[1]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
  const mul = (v, k) => [v[0] * k, v[1] * k];
  const unit = v => { const l = Math.hypot(v[0], v[1]) || 1; return [v[0] / l, v[1] / l]; };
  const rot = (v, deg) => { const r = deg * Math.PI / 180, c = Math.cos(r), s = Math.sin(r); return [v[0] * c - v[1] * s, v[0] * s + v[1] * c]; };
  const rotAt = (pt, pv, deg) => add(pv, rot(sub(pt, pv), deg));
  const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const lens = f => LIMBS.map(([r, m, e]) => [d2(f[r], f[m]), d2(f[m], f[e])]);
  // two-bone IK: elbow/knee for root s, end t; pick the solution nearest the hint
  function ik(s, t, L1, L2, hint) {
    let d = d2(s, t); const dir = unit(sub(t, s));
    if (d >= L1 + L2 - .01) return add(s, mul(dir, L1));
    d = Math.max(d, Math.abs(L1 - L2) + .01);
    const a = (L1 * L1 - L2 * L2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, L1 * L1 - a * a)), base = add(s, mul(dir, a)), pp = [-dir[1], dir[0]];
    const c1 = add(base, mul(pp, h)), c2 = add(base, mul(pp, -h));
    return d2(c1, hint) <= d2(c2, hint) ? c1 : c2;
  }
  function solve(f, L, hintFrom) {
    LIMBS.forEach(([r, m, e], i) => { f[m] = ik(f[r], f[e], L[i][0], L[i][1], (hintFrom || f)[m]); });
    return f;
  }
  // keep a limb's bend side when the body moves
  const resolve = (f, B) => { const L = lens(B), hint = cp(f); LIMBS.forEach(([r, m], i) => { hint[m] = add(f[r], sub(B[m], B[r])); }); return solve(f, L, hint); };
  const T = (f, ks, v) => { for (const k of ks) f[k] = add(f[k], v); return f; };
  const R = (f, ks, pv, deg) => { for (const k of ks) f[k] = rotAt(f[k], pv, deg); return f; };
  const UP = ['h', 'n', 'ae', 'ah', 'be', 'bh'], ARMS = ['ae', 'ah', 'be', 'bh'], LEGS = ['lk', 'lf', 'rk', 'rf'];
  const armLen = (f, s) => d2(f.n, f[s + 'e']) + d2(f[s + 'e'], f[s + 'h']);
  const legLen = (f, s) => d2(f.p, f[s + 'k']) + d2(f[s + 'k'], f[s + 'f']);
  // rotate a set of points about a pivot so that `probe` moves in y by roughly dy (sign picked automatically)
  function swing(f, ks, pv, deg, probe, wantDown) {
    const t = cp(f); R(t, [probe], pv, deg); const ok = wantDown ? t[probe][1] > f[probe][1] : t[probe][1] < f[probe][1];
    return R(f, ks, pv, ok ? deg : -deg);
  }

  /* ---- derivations: B is the drawn pose; each returns the other end of the movement ---- */
  const D = {
    // stand up out of a squat or lunge: feet stay, hips rise, torso goes upright, arms keep their shape
    up(B, lean = 0) {
      const f = cp(B), fx = (B.lf[0] + B.rf[0]) / 2, Ll = legLen(B, 'l') * .97, Lr = legLen(B, 'r') * .97;
      const hx = fx + (B.p[0] - fx) * .25;
      const hy = Math.min(B.lf[1] - Math.sqrt(Math.max(30, Ll * Ll - (B.lf[0] - hx) ** 2)), B.rf[1] - Math.sqrt(Math.max(30, Lr * Lr - (B.rf[0] - hx) ** 2)));
      const p2 = [hx, Math.max(hy, B.p[1] - 26)], tor = sub(B.n, B.p), tl = Math.hypot(...tor), ang = Math.atan2(tor[1], tor[0]) * 180 / Math.PI, tgt = -90 + lean;
      const dv = sub(p2, B.p); T(f, ['p', ...UP], dv); R(f, ['h', 'n'], f.p, tgt - ang);
      const nd = sub(f.n, add(B.n, dv)); T(f, ARMS, nd); void tl;
      return resolve(f, B);
    },
    // hinge up to standing with arms hanging (deadlifts, RDLs, good mornings)
    hinge(B) {
      const f = D.up(B), L = armLen(B, 'a') * .96;
      f.ah = add(f.n, [2, L]); f.bh = add(f.n, [3, L]);
      return resolve(f, B);
    },
    // lower or raise the body around the feet (push-ups, inverted rows); hands stay planted
    body(B, deg, pivot = 'feet', down = true) {
      const f = cp(B), pv = pivot === 'knees' ? lerp(B.lk, B.rk, .5) : lerp(B.lf, B.rf, .5);
      swing(f, ['h', 'n', 'p', 'ae', 'be', ...(pivot === 'knees' ? [] : ['lk', 'rk'])], pv, deg, 'n', down);
      return resolve(f, B);
    },
    // move the body as a block while hands (and optionally feet) stay put (pull-ups, dips)
    lift(B, dy, feetStay) {
      const f = cp(B); T(f, ['h', 'n', 'p', 'ae', 'be', ...(feetStay ? ['lk', 'rk'] : LEGS)], [0, dy]);
      return resolve(f, B);
    },
    // bring hands toward the shoulders along the same line (presses)
    press(B, k = .38) { const f = cp(B); f.ah = add(f.n, mul(sub(B.ah, B.n), k)); f.bh = add(f.n, mul(sub(B.bh, B.n), k)); return resolve(f, B); },
    pressLegs(B, k = .55) { const f = cp(B); f.lf = add(f.p, mul(sub(B.lf, B.p), k)); f.rf = add(f.p, mul(sub(B.rf, B.p), k)); return resolve(f, B); },
    // straighten the arms toward a point (row start, cable stretch)
    reach(B, to, k = .96) { const f = cp(B); for (const s of ['a', 'b']) f[s + 'h'] = add(f.n, mul(unit(sub(to || add(f.n, [0, 100]), f.n)), armLen(B, s) * k)); return resolve(f, B); },
    hang(B) { const f = cp(B); for (const [s, dx] of [['a', -2], ['b', 2]]) f[s + 'h'] = add(f.n, [dx, armLen(B, s) * .95]); return resolve(f, B); },
    // move hands to explicit offsets from the shoulders
    hands(B, va, vb) { const f = cp(B); f.ah = add(f.n, va); f.bh = add(f.n, vb || va); return resolve(f, B); },
    // bend or straighten elbows / knees
    joint(B, limbs, flex = 42, ext = 168) {
      const f = cp(B);
      for (const [r, m, e] of limbs.map(s => ({ a: ['n', 'ae', 'ah'], b: ['n', 'be', 'bh'], l: ['p', 'lk', 'lf'], r: ['p', 'rk', 'rf'] })[s])) {
        const u = sub(B[r], B[m]), v = sub(B[e], B[m]), ang = Math.acos(Math.max(-1, Math.min(1, (u[0] * v[0] + u[1] * v[1]) / (Math.hypot(...u) * Math.hypot(...v) || 1)))) * 180 / Math.PI;
        const s = Math.sign(u[0] * v[1] - u[1] * v[0]) || 1, tgt = ang < 110 ? ext : flex;
        f[e] = add(B[m], mul(rot(unit(u), s * tgt), Math.hypot(...v)));
      }
      return f;
    },
    torso(B, deg, headUp = true) { const f = cp(B); swing(f, UP, B.p, deg, 'h', !headUp); return f; },
    legs(B, deg, feetDown = true) { const f = cp(B); swing(f, LEGS, B.p, deg, 'lf', feetDown); return f; },
    shift(B, ks, v) { return T(cp(B), ks, v); },
    alt(B, mirror) {
      const f = cp(B), mx = x => mirror ? 2 * B.p[0] - x : x, m = pt => [mx(pt[0]), pt[1]];
      f.ae = m(B.be); f.ah = m(B.bh); f.be = m(B.ae); f.bh = m(B.ah); f.lk = m(B.rk); f.lf = m(B.rf); f.rk = m(B.lk); f.rf = m(B.lf);
      return f;
    },
    mirror(B) { const f = cp(B); for (const k of J) f[k] = [100 - B[k][0], B[k][1]]; return f; },
  };

  /* ---- what each pose does: [mode, other keyframe(s)] ---- */
  const P = window.__P, F = k => flat(P[k]);
  const ping = (A, ms = 2400) => ({ mode: 'ping', frames: [A], ms });
  const seq = (keys, ms) => ({ mode: 'seq', keys, ms });
  const hold = (base, ms = 7000) => ({ mode: 'hold', base, ms });
  const box = (k, ms = 1300) => ({ mode: 'seq', keys: ['guard', k], ms, ease: 'snap' });
  const RULES = [
    // boxing and cardio sequences
    [/^(jab|x_shadowbox)$/, () => seq(['guard', 'jab', 'guard', 'cross'], 1900)],
    [/^cross$/, () => box('cross')], [/^hook$/, () => box('hook')], [/^upper$/, () => box('upper')], [/^duck$/, () => box('duck', 1600)],
    [/^guard$/, () => ({ mode: 'bounce', ms: 700 })],
    [/^(star|x_jacks)$/, () => seq(['mountain', 'star'], 1000)],
    [/^x_stepjacks$/, B => ping(D.shift(D.hands(B, [-6, 28], [6, 28]), [], [0, 0]), 1800)],
    [/^x_burpee$/, () => seq(['stand', 'squat', 'plank', 'squat', 'x_burpee'], 3200)],
    [/^x_jumpsquat$/, B => ({ mode: 'ping', frames: [D.shift(D.up(B), J, [0, -8])], ms: 1300 })],
    [/^(x_highknees|x_farmer)$/, B => ping(D.alt(B, true), 700)],
    [/^(x_marching|x_brisk|run|x_treadint|x_bike|x_climbers|x_bicycle|x_deadbug|x_birddog)$/, B => ping(D.alt(B), /climb|treadint|run/.test(KEY) ? 650 : /bicycle|bike/.test(KEY) ? 1100 : 1700)],
    [/^x_skaters$/, B => ping(D.mirror(B), 1300)],
    [/^x_rower$/, B => ping(D.hands(T(D.torso(B, 22, false), ['p', 'h', 'n', 'ae', 'ah', 'be', 'bh'], [14, 0]), [24, 6]), 2200)],
    // legs
    [/^(squat|x_bwsquat|x_goblet|x_backsquat|x_frontsquat|x_hack|x_heelsquat|x_sissy|lunge|x_revlunge|x_walklunge|x_splitsquat|x_deficitlunge|x_stepup)$/, B => ping(D.up(B))],
    [/^(x_legpress|x_lpcalf)$/, B => ping(D.pressLegs(B, KEY === 'x_lpcalf' ? .9 : .62))],
    [/^(x_legext|x_lyingcurl|x_seatedcurl)$/, B => ping(D.joint(B, ['l', 'r'], 80, 170))],
    [/^(x_deadlift|x_rdl|x_sldl|hinge|x_bstance)$/, B => ping(D.hinge(B), 2800)],
    [/^x_slrdl$/, B => { const f = D.hinge(B); f.rf = add(f.lf, [4, 0]); return ping(resolve(f, B), 3000); }],
    [/^x_swing$/, B => ping(D.hands(D.torso(D.shift(B, ['p'], [4, 4]), 55, false), [6, 30], [7, 30]), 1500)],
    [/^(x_backext|x_ghr)$/, B => ping(D.torso(B, 40, true))],
    [/^(bridge|x_bridge|x_hipthrust)$/, B => ping(resolve(D.shift(B, ['p', ...(KEY === 'x_hipthrust' ? [] : [])], [0, 12]), B))],
    [/^x_kickback$/, B => { const f = cp(B); f.rf = add(B.lf, [6, -2]); return ping(resolve(f, B)); }],
    [/^x_abductor$/, B => ping(D.shift(D.shift(B, ['lk', 'lf'], [14, 0]), ['rk', 'rf'], [-14, 0]))],
    [/^(x_calfraise|x_slcalf|calves)$/, B => ping(D.shift(B, ['h', 'n', 'p', ...ARMS, 'lk', 'rk'], [0, 5]), 1500)],
    [/^x_seatedcalf$/, B => ping(D.shift(B, ['lk', 'rk'], [0, 4]), 1500)],
    [/^x_nordic$/, B => { const f = cp(B); R(f, ['h', 'n', 'p', ...ARMS], lerp(B.lk, B.rk, .5), 0); return ping(D.torso(B, 28, true), 3000); }],
    // push
    [/^(push|x_pushup|x_kneepush|x_inclinepush|x_diamond|x_pikepush)$/, B => ping(D.body(B, KEY === 'x_pikepush' ? 10 : 14, KEY === 'x_kneepush' ? 'knees' : 'feet', true))],
    [/^(x_dips|x_weightdip)$/, B => ping(D.lift(B, 12))],
    [/^x_benchdip$/, B => ping(D.lift(B, 12, true))],
    [/^(x_bench|x_cgbench|x_dbbench|x_inclinedb|x_inclinebb|x_declinedb|x_ohp|x_dbpress|x_pushpress|x_arnold|press|x_svend|x_pallof|x_landmine)$/, B => ping(D.press(B))],
    [/^x_fly$/, B => ping(D.hands(B, [1, -26], [3, -26]))],
    [/^(x_pecdeck|x_cablecross|x_lowcable)$/, B => ping(D.hands(B, [-26, KEY === 'x_lowcable' ? 14 : -6], [26, KEY === 'x_lowcable' ? 14 : -6]))],
    [/^(x_latraise|x_cablelat|x_leanlat|x_reversefly|x_ytraise)$/, B => ping(D.hang(B))],
    [/^x_revpec$/, B => ping(D.hands(B, [-4, -10], [4, -10]))],
    [/^x_bandpull$/, B => ping(D.hands(B, [-5, -8], [5, -8]), 1800)],
    // pull
    [/^(x_pullup|x_chinup|x_wpullup|hang)$/, B => ping(D.lift(B, -14), 2600)],
    [/^x_invrow$/, B => ping(D.body(B, 16, 'feet', false))],
    [/^x_pulldown$/, B => ping(D.hands(B, [-14, -6], [14, -6]))],
    [/^(row|x_bbrow|x_pendlay|x_tbar|x_dbrow|x_meadows)$/, B => ping(D.hang(B))],
    [/^(x_cablerow|x_csrow|x_facepull|x_straightarm|x_sapush)$/, B => { const cb = (EQ[KEY] || []).find(e => e[0] === 'cb'); let to; if (cb) { const p1 = [cb[1], cb[2]], p2 = [cb[3], cb[4]]; to = d2(p1, B.bh) > d2(p2, B.bh) ? p1 : p2; } return ping(D.reach(B, to)); }],
    // arms
    [/^(curl|x_dbcurl|x_bbcurl|x_ezcurl|x_hammer|x_revcurl|x_inclinecurl|x_preacher|x_spider|x_bayesian|x_pushdown|x_ohext|x_ohcable|x_skull|x_jmpress)$/, B => ping(D.joint(B, ['a', 'b']), 2000)],
    [/^x_wristcurl$/, B => ping(D.joint(B, ['a', 'b'], 120, 175), 1400)],
    [/^(x_bbshrug|x_dbshrug)$/, B => ping(D.shift(B, ['h', 'n', ...ARMS], [0, -4]), 1400)],
    // core
    [/^(x_legraise)$/, B => ping(D.legs(B, 70, true))],
    [/^(x_dragon)$/, B => ping(D.legs(B, 35, true), 3000)],
    [/^(x_declinesit|x_cablecrunch)$/, B => ping(D.torso(B, 35, KEY === 'x_declinesit' ? false : true))],
    [/^x_abwheel$/, B => ping(resolve(D.shift(D.torso(B, 25, true), ['ah', 'bh'], [24, 0]), B), 2800)],
    // warm-up specials
    [/^neck$/, () => ({ mode: 'neck', ms: 3200 })], [/^armcircle$/, () => ({ mode: 'armcircle', ms: 1400 })], [/^hipcircle$/, () => ({ mode: 'hipcircle', ms: 2400 })],
    [/^table$/, () => ({ mode: 'catcow', ms: 4000 })],
    // yoga and other holds
    [/^(mountain|corpse|breathe|stand)$/, () => ({ mode: 'breath', ms: 4200 })],
    [/^(tree|warrior|warrior2|triangle|chair|standfold|x_wallsit)$/, () => hold('mountain')],
    [/^(downdog|cobra|child|pigeon|camel|lowlunge)$/, () => hold('table')],
    [/^(happy|twist|legsup)$/, () => hold('corpse')],
    [/^(butterfly|boat|fold)$/, () => hold('breathe')],
    [/^(plank|x_plank|x_sideplank|x_deadhang|x_pallofhold)$/, () => ({ mode: 'breath', ms: 3600 })],
  ];
  let KEY = '', EQ = {};
  const SPEC = {};
  function spec(k) {
    if (SPEC[k]) return SPEC[k];
    const q = P[k] || P.stand; KEY = k; EQ[k] = q.eq || [];
    const B = flat(q), r = RULES.find(([re]) => re.test(k));
    let s; try { s = r ? r[1](B) : { mode: 'breath', ms: 4000 }; } catch (e) { s = { mode: 'breath', ms: 4000 }; }
    s.B = B; s.L = lens(B);
    if (s.mode === 'seq') s.F = s.keys.map(x => x === k ? B : F(x));
    if (s.mode === 'hold') s.A = F(s.base);
    return (SPEC[k] = s);
  }
  const ease = t => .5 - .5 * Math.cos(Math.PI * t);
  const snap = t => t < .5 ? 1 - Math.pow(1 - t * 2, 3) : 1;
  function mix(A, B, t) { const f = {}; for (const k of J) f[k] = lerp(A[k], B[k], t); return f; }
  function poseAt(s, now) {
    const u = (now % s.ms) / s.ms, B = s.B;
    switch (s.mode) {
      case 'ping': { const t = ease(u < .5 ? u * 2 : 2 - u * 2); return solve(mix(s.frames[0], B, t), s.L, mix(s.frames[0], B, t)); }
      case 'seq': { const n = s.F.length, x = u * n, i = Math.floor(x), t = x - i, A = s.F[i], C = s.F[(i + 1) % n]; const e = s.ease === 'snap' ? snap(Math.min(1, t * 1.15)) : ease(Math.min(1, t * 1.25)); return mix(A, C, e); }
      case 'hold': { // move into the pose, hold and breathe, then release
        const t = u < .18 ? ease(u / .18) : u > .86 ? ease(1 - (u - .86) / .14) : 1, f = mix(s.A, B, t);
        if (t === 1) { const b = Math.sin((u - .18) / .68 * Math.PI * 4) * .9; T(f, ['h', 'n', 'ae', 'ah', 'be', 'bh'], [0, -b]); }
        return f;
      }
      case 'breath': { const b = Math.sin(u * Math.PI * 2), f = cp(B); T(f, ['h', 'n'], [0, -1.1 * b]); T(f, ARMS, [0, -.7 * b]); return f; }
      case 'bounce': { const b = Math.abs(Math.sin(u * Math.PI)), f = cp(B); T(f, J, [Math.sin(u * Math.PI * 2) * 1.5, -3 * b]); return f; }
      case 'neck': { const a = u * Math.PI * 2, f = cp(B); f.h = add(B.h, [Math.cos(a) * 6, Math.sin(a) * 3 + 1]); return f; }
      case 'armcircle': { const a = u * Math.PI * 2, f = cp(B); f.ae = add(f.n, [-13, 0]); f.be = add(f.n, [13, 0]); f.ah = add(f.n, [-26 + Math.cos(a) * 4, Math.sin(a) * 6]); f.bh = add(f.n, [26 - Math.cos(a) * 4, Math.sin(a) * 6]); return f; }
      case 'hipcircle': { const a = u * Math.PI * 2, f = cp(B), v = [Math.cos(a) * 4, Math.sin(a) * 1.5]; T(f, ['p'], v); T(f, ['n', 'h', ...ARMS], mul(v, -.3)); return solve(f, s.L); }
      case 'catcow': { const b = Math.sin(u * Math.PI * 2), f = cp(B); T(f, ['h'], [0, 7 * b]); T(f, ['n'], [0, 1.5 * b]); return f; }
    }
    return B;
  }
  // equipment attaches to the nearest hand, foot or hip within reach
  const ATTACH_LN = /^x_(legpress|lpcalf)$/;
  function eqAttach(k, B) {
    return (EQ[k] || []).map(e => {
      const [t] = e, pts = t === 'pl' || t === 'wh' || t === 'db' || t === 'dbv' || t === 'kb' ? [[e[1], e[2]]] : [[e[1], e[2]], [e[3], e[4]]];
      if (t === 'ln' && !ATTACH_LN.test(k)) return pts.map(() => null);
      if (t === 'bb' || t === 'bar') { // a bar moves with every hand gripping it
        const segd = (q, a, b) => { const ab = sub(b, a), l2 = ab[0] ** 2 + ab[1] ** 2 || 1, u = Math.max(0, Math.min(1, ((q[0] - a[0]) * ab[0] + (q[1] - a[1]) * ab[1]) / l2)); return d2(q, add(a, mul(ab, u))); };
        const js = ['ah', 'bh', 'n', 'p'].filter(j => segd(B[j], pts[0], pts[1]) < 8).slice(0, 2); return js.length ? js : [null];
      }
      return pts.map(pt => { let best = null, bd = t === 'ln' ? 16 : 11; for (const j of ['ah', 'bh', 'lf', 'rf', 'p', 'n', 'h']) { const d = d2(pt, B[j]); if (d < bd) { bd = d; best = j; } } return best; });
    });
  }
  /* ---- drawing ---- */
  const NS = 'http://www.w3.org/2000/svg';
  function eqSvg(e) {
    const [t, x, y, x2, y2] = e;
    if (t === 'bar') return `<line x1="${x}" y1="${y}" x2="${x2}" y2="${y2}" stroke-width="3.5" opacity=".6"/>`;
    if (t === 'ln') return `<line x1="${x}" y1="${y}" x2="${x2}" y2="${y2}" stroke-width="3" opacity=".45"/>`;
    if (t === 'cb') return `<line class="cbl" x1="${x}" y1="${y}" x2="${x2}" y2="${y2}" stroke-width="1.6" stroke-dasharray="3 3" opacity=".6"/>`;
    if (t === 'bb') return `<line x1="${x}" y1="${y}" x2="${x2}" y2="${y2}" stroke-width="3" opacity=".7"/><line x1="${x + 2}" y1="${y - 6}" x2="${x + 2}" y2="${y + 6}" stroke-width="4" opacity=".7"/><line x1="${x2 - 2}" y1="${y2 - 6}" x2="${x2 - 2}" y2="${y2 + 6}" stroke-width="4" opacity=".7"/>`;
    if (t === 'pl') return `<circle cx="${x}" cy="${y}" r="${x2 || 6}" stroke-width="3" opacity=".7"/>`;
    if (t === 'wh') return `<circle cx="${x}" cy="${y}" r="${x2 || 5}" stroke-width="3" opacity=".6"/>`;
    if (t === 'db') return `<line x1="${x - 5}" y1="${y}" x2="${x + 5}" y2="${y}" stroke-width="2.5" opacity=".8"/><rect x="${x - 7}" y="${y - 3.5}" width="3" height="7" rx="1" fill="currentColor" stroke="none" opacity=".8"/><rect x="${x + 4}" y="${y - 3.5}" width="3" height="7" rx="1" fill="currentColor" stroke="none" opacity=".8"/>`;
    if (t === 'dbv') return `<line x1="${x}" y1="${y - 5}" x2="${x}" y2="${y + 5}" stroke-width="2.5" opacity=".8"/><rect x="${x - 3.5}" y="${y - 7}" width="7" height="3" rx="1" fill="currentColor" stroke="none" opacity=".8"/><rect x="${x - 3.5}" y="${y + 4}" width="7" height="3" rx="1" fill="currentColor" stroke="none" opacity=".8"/>`;
    if (t === 'kb') return `<circle cx="${x}" cy="${y + 3}" r="5" fill="currentColor" stroke="none" opacity=".8"/><path d="M${x - 3} ${y - 1}a3 3 0 0 1 6 0" stroke-width="2" opacity=".8"/>`;
    return '';
  }
  const SEG = [['n', 'p'], ['n', 'ae'], ['ae', 'ah'], ['n', 'be'], ['be', 'bh'], ['p', 'lk'], ['lk', 'lf'], ['p', 'rk'], ['rk', 'rf']];
  /* Human model: each limb is a tapered capsule with skin or clothing, light from the top left,
     a soft rim shadow and a highlight, so the figure reads as a person rather than a stick. */
  const TONE = { skin: ['#e9b896', '#b97c5b'], hair: '#2a1b14', top: ['#3a3f4a', '#1f2229'], leg: ['#353a45', '#1b1d23'], shoe: ['#fafafa', '#c9ccd2'], acc: '#d4ff3a' };
  let UID = 0;
  const f1 = v => v.toFixed(2);
  function cap(a, b, ra, rb) {
    const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || .001, nx = -dy / L, ny = dx / L;
    return `M${f1(a[0] + nx * ra)} ${f1(a[1] + ny * ra)}L${f1(b[0] + nx * rb)} ${f1(b[1] + ny * rb)}A${f1(rb)} ${f1(rb)} 0 0 0 ${f1(b[0] - nx * rb)} ${f1(b[1] - ny * rb)}L${f1(a[0] - nx * ra)} ${f1(a[1] - ny * ra)}A${f1(ra)} ${f1(ra)} 0 0 0 ${f1(a[0] + nx * ra)} ${f1(a[1] + ny * ra)}Z`;
  }
  const poly = pts => 'M' + pts.map(p => f1(p[0]) + ' ' + f1(p[1])).join('L') + 'Z';
  const lerp2 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  // part list: [name, fill gradient key]; drawn back to front
  const PARTS = ['aU', 'aL', 'aH', 'lT', 'lS', 'lF', 'neck', 'tor', 'top', 'shorts', 'wb', 'rT', 'rS', 'rF', 'bU', 'bL', 'bH'];
  function build(svg, k) {
    const s = spec(k), q = P[k] || P.stand, eqs = (q.eq || []).slice();
    if (q.bar) eqs.push(['bar', q.bar[0][0], q.bar[0][1], q.bar[1][0], q.bar[1][1]]);
    EQ[k] = eqs; const att = eqAttach(k, s.B), sex = window.__SEX === 'm' ? 'm' : 'f', id = 'hm' + (++UID);
    const g = (n, c) => `<linearGradient id="${id}${n}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c[0]}"/><stop offset="1" stop-color="${c[1]}"/></linearGradient>`;
    const fillOf = { aU: 'k', aL: 'k', aH: 'k', neck: 'k', tor: 'k', bU: 'k', bL: 'k', bH: 'k', lT: 'l', lS: sex === 'm' ? 'k' : 'l', rT: 'l', rS: sex === 'm' ? 'k' : 'l', lF: 's', rF: 's', top: 't', shorts: sex === 'm' ? 't' : 'l', wb: 'a' };
    const far = n => /^[al]/.test(n);
    svg.innerHTML = `<defs>${g('k', TONE.skin)}${g('l', TONE.leg)}${g('t', TONE.top)}${g('s', TONE.shoe)}
      <radialGradient id="${id}h" cx=".38" cy=".32" r=".75"><stop offset="0" stop-color="#f3caa9"/><stop offset="1" stop-color="${TONE.skin[1]}"/></radialGradient>
      <radialGradient id="${id}o" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#000" stop-opacity=".42"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
      <filter id="${id}f" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx=".5" dy=".8" stdDeviation=".7" flood-color="#000" flood-opacity=".28"/></filter></defs>
      <ellipse class="sh" cx="50" cy="96.4" rx="24" ry="2.4" fill="url(#${id}o)"/>
      <g stroke-linecap="round" fill="none" style="color:#a9afb8"><line x1="4" y1="96.5" x2="96" y2="96.5" stroke="currentColor" stroke-width=".8" opacity=".25"/>${eqs.map((e, i) => `<g data-e="${i}" stroke="currentColor" stroke-width="5.5">${eqSvg(e)}</g>`).join('')}</g>
      <g class="hb" filter="url(#${id}f)" stroke-linejoin="round">${PARTS.map(n => `<path data-p="${n}" fill="${n === 'wb' ? TONE.acc : `url(#${id}${fillOf[n]})`}" stroke="rgba(40,20,10,.22)" stroke-width=".35"${far(n) ? ' style="filter:brightness(.82)"' : ''}/>`).join('')}
        <g class="hl" fill="none" stroke="#fff" stroke-linecap="round" opacity=".2"><path data-p="hl1" stroke-width=".9"/><path data-p="hl2" stroke-width=".8"/><path data-p="hl3" stroke-width=".8"/></g></g>
      <g class="hd" filter="url(#${id}f)"><ellipse rx="5.2" ry="6" fill="url(#${id}h)"/>${sex === 'm'
        ? `<path fill="${TONE.hair}" d="M-5.3 -1.2C-5.6 -5.2 -2.6 -6.9 .4 -6.8C3.6 -6.7 5.6 -4.8 5.3 -1.4C4.2 -3.6 2.2 -4.6 -.2 -4.5C-2.6 -4.4 -4.4 -3.4 -5.3 -1.2Z"/>`
        : `<path fill="${TONE.hair}" d="M-5.4 .6C-6 -4.6 -3 -7.1 .2 -7C3.6 -6.9 5.9 -4.6 5.4 .4C4.4 -3 2.4 -4.7 -.1 -4.6C-2.6 -4.5 -4.5 -2.8 -5.4 .6Z"/><circle class="bun" r="2.9" fill="${TONE.hair}"/>`}</g>`;
    const P2 = {}; svg.querySelectorAll('[data-p]').forEach(e => P2[e.dataset.p] = e);
    svg.__a = { k, s, P2, head: svg.querySelector('.hd'), bun: svg.querySelector('.bun'), sh: svg.querySelector('.sh'), eqG: [...svg.querySelectorAll('[data-e]')], eqs, att, sex, t0: Math.random() * 400 };
  }
  function paint(svg, now) {
    const a = svg.__a, f = poseAt(a.s, now + a.t0), B = a.s.B, X = a.P2, m = a.sex === 'm';
    const n = f.n, p = f.p, h = f.h;
    const dx = p[0] - n[0], dy = p[1] - n[1], len = Math.hypot(dx, dy) || 1, px = -dy / len, py = dx / len;
    const at = (t, w) => { const c = lerp2(n, p, t); return [[c[0] + px * w, c[1] + py * w], [c[0] - px * w, c[1] - py * w]]; };
    const ribs = [at(-.02, m ? 6.4 : 5.4), at(.32, m ? 5.9 : 5), at(.6, m ? 4.6 : 3.9), at(.86, m ? 5 : 5.1), at(1.06, m ? 5.2 : 5.6)];
    const side = (i0, i1) => { const L = [], R = []; for (let i = i0; i <= i1; i++) { L.push(ribs[i][0]); R.unshift(ribs[i][1]); } return poly(L.concat(R)); };
    X.tor.setAttribute('d', side(0, 4));
    X.top.setAttribute('d', m ? side(0, 3) : poly([ribs[0][0], ribs[1][0], lerp2(ribs[1][0], ribs[2][0], .55), lerp2(ribs[1][1], ribs[2][1], .55), ribs[1][1], ribs[0][1]]));
    const w0 = at(.8, m ? 5.1 : 5), w1 = at(.85, m ? 5.2 : 5.2);
    X.wb.setAttribute('d', poly([w0[0], w1[0], w1[1], w0[1]]));
    // leggings/shorts cover the hips
    const hipW = m ? 5.3 : 5.7, hips = poly([at(.82, hipW - .5)[0], at(1.08, hipW)[0], at(1.08, hipW)[1], at(.82, hipW - .5)[1]]);
    X.shorts.setAttribute('d', m ? hips + cap(p, lerp2(p, f.rk, .62), 4.4, 3.5) + cap(p, lerp2(p, f.lk, .62), 4.4, 3.5) : hips);
    X.neck.setAttribute('d', cap(n, lerp2(n, h, .55), 1.9, 1.7));
    const T = m ? [2.6, 2.1, 1.8, 1.4] : [2.2, 1.8, 1.5, 1.15], Lg = m ? [4.2, 2.9, 2.6, 1.7] : [4.3, 2.8, 2.5, 1.6];
    const hand = (e, w) => { const d = sub(w, e), l = Math.hypot(d[0], d[1]) || 1, t = [w[0] + d[0] / l * 1.8, w[1] + d[1] / l * 1.8]; return cap(w, t, 1.35, 1.1); };
    const foot = (kn, ft) => { const dir = Math.abs(ft[0] - kn[0]) > 4 && Math.abs(ft[1] - kn[1]) < 6 ? Math.sign(ft[0] - kn[0]) : (h[0] >= p[0] ? 1 : -1) * (Math.abs(n[1] - p[1]) < 8 ? -1 : 1); return cap([ft[0] - dir * 1.2, ft[1] + .4], [ft[0] + dir * 3.6, ft[1] + .9], 1.7, 1.3); };
    for (const [s, e, w, U, Lw, H] of [['a', f.ae, f.ah, 'aU', 'aL', 'aH'], ['b', f.be, f.bh, 'bU', 'bL', 'bH']]) {
      const sh = lerp2(n, p, .07); X[U].setAttribute('d', cap(sh, e, T[0], T[1])); X[Lw].setAttribute('d', cap(e, w, T[1] * .95, T[3])); X[H].setAttribute('d', hand(e, w));
    }
    for (const [kn, ft, Th, Sh, Fo] of [[f.lk, f.lf, 'lT', 'lS', 'lF'], [f.rk, f.rf, 'rT', 'rS', 'rF']]) {
      X[Th].setAttribute('d', cap(lerp2(n, p, .98), kn, Lg[0], Lg[1])); X[Sh].setAttribute('d', cap(kn, ft, Lg[2], Lg[3])); X[Fo].setAttribute('d', foot(kn, ft));
    }
    const off = (A, Bp, o) => `M${f1(A[0] + px * o)} ${f1(A[1] + py * o)}L${f1(Bp[0] + px * o)} ${f1(Bp[1] + py * o)}`;
    X.hl1.setAttribute('d', off(lerp2(n, f.be, .15), lerp2(n, f.be, .85), .9));
    X.hl2.setAttribute('d', off(lerp2(p, f.rk, .1), lerp2(p, f.rk, .85), 1.8));
    X.hl3.setAttribute('d', off(lerp2(n, p, .05), lerp2(n, p, .75), 2.6));
    const hx = h[0] - n[0], hy = h[1] - n[1], ang = Math.atan2(hy, hx) * 180 / Math.PI + 90;
    a.head.setAttribute('transform', `translate(${f1(h[0])} ${f1(h[1])}) rotate(${f1(ang)})`);
    if (a.bun) { const face = (f.bh[0] + f.ah[0]) / 2 >= n[0] ? 1 : -1; a.bun.setAttribute('cx', f1(-face * 4.6)); a.bun.setAttribute('cy', '-3.2'); }
    const lowest = Math.max(f.lf[1], f.rf[1], p[1]); a.sh.setAttribute('cx', f1((f.lf[0] + f.rf[0] + p[0]) / 3)); a.sh.setAttribute('opacity', Math.max(.25, 1 - (96 - lowest) / 30).toFixed(2));
    a.eqG.forEach((g, i) => {
      const at2 = a.att[i], e = a.eqs[i];
      if (e[0] === 'cb') { const l = g.firstChild; at2.forEach((j, mm) => { if (j) { const d = sub(f[j], B[j]); l.setAttribute(mm ? 'x2' : 'x1', (e[mm ? 3 : 1] + d[0]).toFixed(1)); l.setAttribute(mm ? 'y2' : 'y1', (e[mm ? 4 : 2] + d[1]).toFixed(1)); } }); return; }
      const ds = at2.filter(Boolean).map(j => sub(f[j], B[j])); if (!ds.length) return;
      const d = [ds.reduce((s, v) => s + v[0], 0) / ds.length, ds.reduce((s, v) => s + v[1], 0) / ds.length];
      g.setAttribute('transform', `translate(${d[0].toFixed(1)} ${d[1].toFixed(1)})`);
    });
  }
  let last = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    if (document.hidden || now - last < 33) return; last = now;
    const vh = innerHeight;
    for (const svg of document.querySelectorAll('svg[data-k]')) {
      const r = svg.getBoundingClientRect(); if (!r.width || r.bottom < 0 || r.top > vh) continue;
      if (!svg.__a || svg.__a.k !== svg.dataset.k || svg.__a.sex !== (window.__SEX === 'm' ? 'm' : 'f')) build(svg, svg.dataset.k);
      paint(svg, now);
    }
  }
  window.FIGANIM = { spec, poseAt };
  if (!RM) requestAnimationFrame(frame);
})();
