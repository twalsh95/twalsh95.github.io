/* Body figures drawn from measurements.
 *
 * build(m, opts) turns a full set of measurements (cm, see measures.js fillBody) into a
 * line-drawn figure: a torso, two legs, two arms and a head, in poses front, back, three
 * (three-quarter) and walk. Widths come from circumferences (a body section is roughly an
 * ellipse, so width = 2C / (π(1 + depth/width))); heights come from the length measurements.
 * It is an approximate silhouette for sketching over, not a pattern block.
 *
 * Coordinates: centimetres, x to the figure's left (viewer's right), y up from the floor.
 * svg() flips y for drawing. */

const DEG = Math.PI / 180;

/* width/depth ratio of each body section, for circumference -> front width */
const RATIO = { bust: 1.3, highBust: 1.35, underbust: 1.35, waist: 1.35, highHip: 1.4, hip: 1.4, neck: 1.0,
  thigh: 1.05, knee: 1.1, calf: 1.15, ankle: 1.25, bicep: 1.0, wrist: 1.4 };
export function widthOf(circ, key) {
  const r = RATIO[key] || 1.2;
  return (2 * circ) / (Math.PI * (1 + 1 / r));
}

const lerp = (a, b, t) => a + (b - a) * t;
const add = (p, q) => [p[0] + q[0], p[1] + q[1]];
const sub = (p, q) => [p[0] - q[0], p[1] - q[1]];
const mul = (p, k) => [p[0] * k, p[1] * k];
const len = (p) => Math.hypot(p[0], p[1]);
const unit = (p) => { const l = len(p) || 1; return [p[0] / l, p[1] / l]; };
const lerpP = (p, q, t) => [lerp(p[0], q[0], t), lerp(p[1], q[1], t)];
const rot = (p, c, a) => { const s = Math.sin(a), k = Math.cos(a), x = p[0] - c[0], y = p[1] - c[1]; return [c[0] + x * k - y * s, c[1] + x * s + y * k]; };
const mirror = (pts) => pts.map(([x, y]) => [-x, y]);

/* ---------- Landmarks ---------- */
export function landmarks(m) {
  const H = m.height;
  const headH = 0.13 * H;
  const chinY = H - headH;
  const ankleY = 0.045 * H;
  const crotchY = Math.max(m.inseam + 1, 0.38 * H);
  let waistY = m.outseam > crotchY + 8 ? m.outseam : crotchY + m.rise;
  waistY = Math.min(waistY, chinY - 0.25 * H);
  let neckBackY = waistY + m.napeToWaist;
  neckBackY = Math.min(neckBackY, chinY + 0.02 * H);
  const snpY = neckBackY - 0.005 * H;
  const shoulderY = neckBackY - 0.034 * H;
  const torso = shoulderY - waistY;
  const bustY = waistY + 0.48 * torso;
  const ubY = waistY + 0.3 * torso;
  const armpitY = bustY + 0.3 * (shoulderY - bustY);
  const hipDepth = 0.75 * (waistY - crotchY);
  const hipY = waistY - hipDepth;
  const highHipY = waistY - 0.45 * hipDepth;
  const kneeY = m.waistToKnee > 20 && waistY - m.waistToKnee > ankleY + 10 ? waistY - m.waistToKnee : 0.28 * H;
  const calfY = ankleY + 0.66 * (kneeY - ankleY);

  const w = {
    neck: widthOf(m.neck, 'neck'), bust: widthOf(m.bust, 'bust'), ub: widthOf(m.underbust, 'underbust'),
    waist: widthOf(m.waist, 'waist'), highHip: widthOf(m.highHip, 'highHip'), hip: widthOf(m.hip, 'hip'),
    thigh: widthOf(m.thigh, 'thigh'), knee: widthOf(m.knee, 'knee'), calf: widthOf(m.calf, 'calf'), ankle: widthOf(m.ankle, 'ankle'),
    bicep: widthOf(m.bicep, 'bicep'), wrist: widthOf(m.wrist, 'wrist')
  };
  // The hip must hold both thighs and be at least as wide as the waist.
  w.hip = Math.max(w.hip, w.waist * 1.02, w.thigh * 1.85);
  w.highHip = Math.min(Math.max(w.highHip, lerp(w.waist, w.hip, 0.45)), w.hip);
  const shX = Math.max((m.shoulder * 0.95) / 2, w.neck / 2 + 4);
  const snpX = Math.min(w.neck / 2 + 0.6, shX - 2);
  const armpitX = Math.min(shX - 1.2, Math.max(w.bust / 2 * 1.0, (m.acrossBack || m.shoulder * 0.9) * 0.47));

  return { H, headH, chinY, ankleY, crotchY, waistY, neckBackY, snpY, shoulderY, bustY, ubY, armpitY, hipY, highHipY,
    kneeY, calfY, w, shX, snpX, armpitX, bustPoint: m.bustPoint, acrossBack: m.acrossBack, shoulder: m.shoulder };
}

/* ---------- Parts ---------- */
/* A part is an outline made of segments: { pts, smooth, stroke }. The fill uses every segment;
 * only segments with stroke: true are drawn as lines, so joins hidden behind other parts stay clean. */

function torsoPart(L, base) {
  const w = L.w;
  const right = [
    [w.neck / 2, L.chinY + 0.02 * L.H],
    [L.snpX, L.snpY],
    [lerp(L.snpX, L.shX, 0.5), lerp(L.snpY, L.shoulderY, 0.5) + 0.25],
    [L.shX, L.shoulderY],
    [L.armpitX, L.armpitY],
    [w.bust / 2, L.bustY],
    [w.ub / 2 + (base === 'feminine' ? 0 : 0.3), L.ubY],
    [w.waist / 2, L.waistY],
    [w.highHip / 2, L.highHipY],
    [w.hip / 2, L.hipY],
    [w.hip / 2 * 0.985, L.crotchY + 1]
  ];
  const g = L.crotchGap;
  // The stretch from part-way down the shoulder slope to the armpit sits under the arm: not stroked,
  // so the arm's own shoulder line is the only one drawn there.
  const slope = [lerp(L.snpX, L.shX, 0.72), lerp(L.snpY, L.shoulderY, 0.72) + 0.18];
  const top = [right[0], right[1], slope];
  const under = [slope, right[3], right[4]];
  const side = right.slice(4);
  const back = (pts) => mirror(pts).reverse();
  return {
    id: 'torso',
    segs: [
      { pts: top, smooth: true, stroke: true },
      { pts: under, smooth: true, stroke: false },
      { pts: side, smooth: true, stroke: true },
      { pts: [right[right.length - 1], [w.hip / 2 * 0.97, L.crotchY], [g, L.crotchY]], smooth: false, stroke: false },
      { pts: [[g, L.crotchY], [0, L.crotchY + 0.9], [-g, L.crotchY]], smooth: true, stroke: true },
      { pts: [[-g, L.crotchY], [-w.hip / 2 * 0.97, L.crotchY], [-right[right.length - 1][0], right[right.length - 1][1]]], smooth: false, stroke: false },
      { pts: back(side), smooth: true, stroke: true },
      { pts: back(under), smooth: true, stroke: false },
      { pts: back(top), smooth: true, stroke: true },
      { pts: [[-right[0][0], right[0][1]], [right[0][0], right[0][1]]], smooth: false, stroke: false }
    ]
  };
}

/* Widths along a limb chain. samples: [[t, width], ...] for each bone. */
function chainSides(joints, samples, side, opts = {}) {
  const outer = [], inner = [];
  for (let b = 0; b < joints.length - 1; b++) {
    const p = joints[b], q = joints[b + 1];
    const d = unit(sub(q, p));
    const nl = [-d[1], d[0]];
    for (const [t, wd, bias] of samples[b]) {
      if (b > 0 && t === 0) continue; // shared joint
      let n = nl;
      if (t === 1 && b < joints.length - 2) {
        const d2 = unit(sub(joints[b + 2], q));
        n = unit(add(nl, [-d2[1], d2[0]]));
      }
      const c = lerpP(p, q, t);
      const bo = 1 + (bias || 0), bi = 1 - (bias || 0);
      outer.push(add(c, mul(n, side * wd / 2 * bo)));
      inner.push(add(c, mul(n, -side * wd / 2 * bi)));
    }
  }
  return { outer, inner };
}

function legPart(id, L, root, knee, ankle, side, pointed) {
  const w = L.w;
  const tw = w.thigh, kw = w.knee, cw = w.calf, aw = w.ankle;
  const twRoot = L.twRoot;
  const samples = [
    [[0, twRoot, 0], [0.12, tw, 0.04], [0.35, lerp(tw, kw, 0.3), 0.05], [0.65, lerp(tw, kw, 0.68), 0.02], [0.88, kw * 1.03, 0], [1, kw, 0]],
    [[0, kw, 0], [0.12, kw * 0.97, 0], [0.33, cw, 0.03], [0.62, lerp(cw, aw, 0.55), 0], [0.88, aw * 1.06, 0], [1, aw, 0]]
  ];
  const { outer, inner } = chainSides([root, knee, ankle], samples, side);
  const dir = unit(sub(ankle, knee));
  const nl = [-dir[1], dir[0]];
  const fl = L.ankleY * (pointed ? 1.55 : 1);
  const at = (a, b) => add(ankle, add(mul(nl, side * a * aw), mul(dir, b * fl)));
  const foot = pointed
    ? [at(0.55, 0.35), at(0.42, 0.8), at(0.12, 1), at(-0.22, 0.86), at(-0.5, 0.35)]
    : [at(0.62, 0.45), at(0.6, 0.9), at(0.18, 1), at(-0.35, 0.93), at(-0.56, 0.45)];
  const upOuter = add(outer[0], [0, 7]);
  const upInner = add(inner[0], [0, 7]);
  return {
    id,
    segs: [
      { pts: [upInner, upOuter], smooth: false, stroke: false },
      { pts: [upOuter, outer[0]], smooth: false, stroke: false },
      { pts: [...outer, ...foot, ...[...inner].reverse()], smooth: true, stroke: true },
      { pts: [inner[0], upInner], smooth: false, stroke: false }
    ],
    joints: [root, knee, ankle], outer, inner
  };
}

function armPart(id, L, J, elbow, wrist, side) {
  const w = L.w;
  const bw = w.bicep, ww = w.wrist;
  const ew = lerp(bw, ww, 0.3);
  const samples = [
    [[0, bw * 1.25, 0.08], [0.15, bw * 1.12, 0.05], [0.45, bw, 0], [0.8, lerp(bw, ew, 0.6), 0], [1, ew, 0]],
    [[0, ew, 0], [0.25, ew * 1.04, 0.03], [0.6, lerp(ew, ww, 0.55), 0], [1, ww, 0]]
  ];
  const { outer, inner } = chainSides([J, elbow, wrist], samples, side);
  const d = unit(sub(wrist, elbow));
  const n = [-d[1], d[0]];
  const hl = 0.1 * L.H, hw = ww * 1.3;
  const at = (a, b) => add(wrist, add(mul(n, side * a * hw), mul(d, b * hl)));
  const hand = [at(0.42, 0.18), at(0.5, 0.5), at(0.36, 0.88), at(0.08, 1), at(-0.2, 0.9), at(-0.32, 0.6), at(-0.5, 0.42), at(-0.38, 0.12)];
  const cap = [[side * lerp(L.snpX, L.shX, 0.72), lerp(L.snpY, L.shoulderY, 0.72) + 0.18], [side * (L.shX + 0.15), L.shoulderY + 0.05]];
  // inner edge: visible below the armpit only
  const innerUp = [...inner].reverse();
  const cut = innerUp.findIndex((p) => p[1] > L.armpitY + 0.15 * (L.shoulderY - L.armpitY));
  const visible = cut === -1 ? innerUp : innerUp.slice(0, cut);
  const hidden = cut === -1 ? [] : innerUp.slice(cut - 1);
  return {
    id,
    segs: [
      { pts: [...cap, ...outer.slice(1), ...hand, ...visible], smooth: true, stroke: true },
      { pts: hidden.length ? [...hidden, cap[0]] : [visible[visible.length - 1], cap[0]], smooth: false, stroke: false }
    ],
    joints: [J, elbow, wrist], outer, inner
  };
}

/* Move every point of a part (outline segments and joints). */
function warpPart(part, fn) {
  part.segs = part.segs.map((s) => ({ ...s, pts: s.pts.map(fn) }));
  for (const k of ['joints', 'outer', 'inner']) if (Array.isArray(part[k])) part[k] = part[k].map(fn);
  return part;
}

function ellipsePts(c, rx, ry, n = 28) {
  const pts = [];
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; pts.push([c[0] + rx * Math.cos(a), c[1] + ry * Math.sin(a)]); }
  return pts;
}

/* ---------- Build ---------- */
/* opts: { pose: 'front'|'back'|'three'|'walk', fashion: bool, base: 'feminine'|'masculine', guides: bool } */
export function build(m, opts = {}) {
  const pose = opts.pose || 'front';
  const base = opts.base || 'feminine';
  const L = landmarks(m);
  const w = L.w;
  L.twRoot = Math.min(w.thigh, w.hip / 2 - 0.4);
  L.crotchGap = Math.max(0.4, w.hip / 2 - L.twRoot);

  // pelvis/shoulder tilt for the walk
  const tilt = pose === 'walk' ? { hip: 6 * DEG, sh: -3.5 * DEG } : { hip: 0, sh: 0 };
  const pivot = [0, L.waistY];
  const warp = (p) => {
    if (!tilt.hip && !tilt.sh) return p;
    const t = Math.min(1, Math.max(0, (L.shoulderY - p[1]) / (L.shoulderY - L.crotchY)));
    const s = t * t * (3 - 2 * t);
    return rot(p, pivot, lerp(tilt.sh, tilt.hip, s));
  };

  // Limbs are built untilted, then moved with the body so their joins stay closed:
  // arms turn rigidly with the shoulders; legs take the hip tilt at the top, fading out by the knee.
  const armWarp = (p) => (tilt.sh ? rot(p, pivot, tilt.sh) : p);
  const legWarp = (p) => {
    if (!tilt.hip && !tilt.sh) return p;
    if (p[1] >= L.crotchY) return warp(p);
    const f = Math.min(1, Math.max(0, (p[1] - L.kneeY) / (L.crotchY - L.kneeY)));
    const top = warp([p[0], L.crotchY]);
    return [p[0] + f * (top[0] - p[0]), p[1] + f * (top[1] - L.crotchY)];
  };

  // legs
  const rootX = w.hip / 2 - L.twRoot / 2;
  const Lt = L.crotchY - L.kneeY, Ls = L.kneeY - L.ankleY, Ltot = Lt + Ls;
  const legs = [];
  for (const side of [1, -1]) {
    const root = [side * rootX, L.crotchY];
    let knee, ankle, pointed = false;
    if (pose === 'walk' && side === 1) {
      const ax = w.ankle * 0.45;
      const dx = root[0] - ax;
      ankle = [ax, root[1] - Math.sqrt(Math.max(1, Ltot * Ltot - dx * dx))];
      knee = lerpP(root, ankle, Lt / Ltot);
    } else if (pose === 'walk') {
      knee = [root[0] * 0.3, root[1] - Lt * 0.95];
      ankle = [knee[0] - w.ankle * 0.9, knee[1] - Ls * 0.88];
      pointed = true;
    } else {
      const ax = side * Math.max(w.hip * 0.3, w.ankle * 1.1);
      ankle = [ax, L.ankleY];
      knee = [lerp(root[0], ax, Lt / Ltot) - side * 0.6, L.kneeY];
    }
    legs.push(warpPart(legPart(side === 1 ? 'legR' : 'legL', L, root, knee, ankle, side, pointed), legWarp));
  }
  L.legs = legs;

  // arms: angle them out just enough for the hands to clear the hips
  const Lu = m.armLen * 0.56, Lf = m.armLen * 0.44;
  const arms = [];
  for (const side of [1, -1]) {
    const J0 = [side * (L.shX - w.bicep * 0.35), L.shoulderY - 1.5];
    const J = J0;
    const clear = w.hip / 2 + w.wrist * 0.95 + 0.6;
    let a = Math.asin(Math.min(0.6, Math.max(0.1, (clear - Math.abs(J0[0])) / (Lu + Lf))));
    a = Math.max(a, 7 * DEG);
    let bend = -1 * DEG;
    if (pose === 'walk') { a += side === 1 ? 1 * DEG : 4 * DEG; bend = side === 1 ? 3 * DEG : 6 * DEG; }
    const dirU = [side * Math.sin(a), -Math.cos(a)];
    const elbow = add(J, mul(dirU, Lu));
    const a2 = a + bend;
    const wrist = add(elbow, mul([side * Math.sin(a2), -Math.cos(a2)], Lf));
    arms.push(warpPart(armPart(side === 1 ? 'armR' : 'armL', L, J, elbow, wrist, side), armWarp));
  }
  L.arms = arms;

  // torso and head
  const torso = torsoPart(L, base);
  if (tilt.hip || tilt.sh) for (const s of torso.segs) s.pts = s.pts.map(warp);
  const headC = warp([0, L.H - L.headH / 2]);
  const head = { id: 'head', segs: [{ pts: ellipsePts(headC, L.headH * 0.37, L.headH * 0.5), smooth: true, stroke: true, closed: true }] };

  // guides
  const guides = [];
  if (opts.guides !== false) {
    const level = (y, half, sag) => [[-half, y], [0, y - sag], [half, y]];
    guides.push(level(L.bustY, w.bust / 2, 0.8), level(L.waistY, w.waist / 2, 0.7), level(L.hipY, w.hip / 2, 0.9));
    if (pose === 'back') {
      guides.push([[0, L.neckBackY], [0, L.crotchY + 1]]);
      const bx = (L.acrossBack || L.shoulder * 0.9) * 0.3;
      guides.push([[lerp(L.snpX, L.shX, 0.5), lerp(L.snpY, L.shoulderY, 0.5)], [bx, L.armpitY], [w.waist * 0.22, L.waistY], [w.hip * 0.2, L.hipY]]);
      guides.push(mirror(guides[guides.length - 1]));
    } else {
      guides.push([[0, L.snpY - 0.02 * L.H], [0, L.crotchY + 1]]);
      const bp = (L.bustPoint || w.bust * 0.55) / 2;
      guides.push([[lerp(L.snpX, L.shX, 0.5), lerp(L.snpY, L.shoulderY, 0.5)], [bp, L.bustY], [w.waist * 0.22, L.waistY], [w.hip * 0.2, L.hipY]]);
      guides.push(mirror(guides[guides.length - 1]));
    }
    for (const leg of legs) guides.push([add(leg.joints[1], [-w.knee * 0.35, 0]), add(leg.joints[1], [w.knee * 0.35, 0])]);
  }
  const marks = [];
  if (pose !== 'back' && base === 'feminine' && m.bust - m.underbust > 7) {
    const bp = (L.bustPoint || w.bust * 0.55) / 2;
    const r = Math.min(4.2, (m.bust - m.underbust) * 0.3);
    for (const s of [1, -1]) marks.push([[s * (bp - r * 0.7), L.bustY - r * 0.35], [s * (bp + r * 0.1), L.bustY - r * 0.8], [s * (bp + r * 0.95), L.bustY - r * 0.3]]);
  }
  const g2 = tilt.hip || tilt.sh ? guides.map((g) => g.map(warp)) : guides;
  const m2 = tilt.hip || tilt.sh ? marks.map((g) => g.map(warp)) : marks;

  // draw order (back to front)
  let parts;
  if (pose === 'walk') parts = [arms[1], legs[0], legs[1], torso, arms[0], head];
  else if (pose === 'three') parts = [arms[1], legs[1], legs[0], torso, arms[0], head];
  else parts = [legs[0], legs[1], torso, arms[0], arms[1], head];

  const geo = { parts, guides: g2, marks: m2, L, pose };

  // three-quarter: turn the body by squeezing its far side
  if (pose === 'three') transformAll(geo, ([x, y]) => [x >= 0 ? x * 0.97 : x * 0.66, y]);
  // fashion proportions: longer legs
  if (opts.fashion) {
    const k = 1.2, cy = L.crotchY;
    transformAll(geo, ([x, y]) => [x, y < cy ? y * k : y + cy * (k - 1)]);
  }
  return geo;
}

function transformAll(geo, f) {
  for (const p of geo.parts) for (const s of p.segs) s.pts = s.pts.map(f);
  geo.guides = geo.guides.map((g) => g.map(f));
  geo.marks = geo.marks.map((g) => g.map(f));
}

/* ---------- Paths ---------- */
const r1 = (v) => Math.round(v * 100) / 100;
const P = ([x, y]) => `${r1(x)} ${r1(-y)}`;

/* Smooth curve through points (Catmull-Rom as cubic Béziers). */
function curve(pts, closed, moveTo = true) {
  const n = pts.length;
  if (n < 2) return '';
  let d = moveTo ? `M${P(pts[0])}` : '';
  const get = (i) => closed ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))];
  const last = closed ? n : n - 1;
  for (let i = 0; i < last; i++) {
    const p0 = get(i - 1), p1 = get(i), p2 = get(i + 1), p3 = get(i + 2);
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${P(c1)} ${P(c2)} ${P(p2)}`;
  }
  return closed ? d + 'Z' : d;
}
function poly(pts, moveTo = true) {
  return pts.map((p, i) => (i === 0 && moveTo ? 'M' : 'L') + P(p)).join('');
}
function segPath(s, moveTo) { return s.smooth ? curve(s.pts, !!s.closed, moveTo) : poly(s.pts, moveTo); }

export function partPaths(part) {
  if (part.segs.length === 1 && part.segs[0].closed) {
    const d = segPath(part.segs[0], true);
    return { fill: d, strokes: [d] };
  }
  let fill = '';
  part.segs.forEach((s, i) => { fill += segPath(s, i === 0).replace(i === 0 ? /^/ : /^M[^A-Z]*/, ''); });
  return { fill: fill + 'Z', strokes: part.segs.filter((s) => s.stroke).map((s) => segPath(s, true)) };
}

export function bbox(geo, extra) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  const all = [];
  for (const p of geo.parts) for (const s of p.segs) all.push(...s.pts);
  for (const e of extra || []) all.push(...(e.pts || (e.dot ? [e.dot] : [])));
  for (const [x, y] of all) {
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  return { x0, x1, y0, y1, w: x1 - x0, h: y1 - y0 };
}

/* The figure as an SVG string.
 * opts: { ink, paper, guide, accent, width (px of the svg), strokeW, guideW, fill: bool,
 *         marks: [svg path strings in figure coords from measureMarks], pad, box } */
export function svg(geo, opts = {}) {
  const ink = opts.ink || '#1d1b1e';
  const paper = opts.paper || '#ffffff';
  const guide = opts.guide || '#9a948c';
  const accent = opts.accent || '#2f9e78';
  const sw = opts.strokeW || 1.4, gw = opts.guideW || 0.9;
  const b = opts.box || bbox(geo, opts.marksExtra);
  const pad = opts.pad == null ? 4 : opts.pad;
  const vb = [b.x0 - pad, -b.y1 - pad, b.w + pad * 2, b.h + pad * 2].map(r1);
  const ns = 'vector-effect="non-scaling-stroke"';
  let body = '';
  for (const part of geo.parts) {
    const { fill, strokes } = partPaths(part);
    body += `<path d="${fill}" fill="${opts.fill === false ? 'none' : paper}" stroke="none"/>`;
    body += strokes.map((d) => `<path d="${d}" fill="none" stroke="${ink}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" ${ns}/>`).join('');
  }
  const gs = geo.guides.map((g) => `<path d="${g.length > 2 ? curve(g, false) : poly(g)}" fill="none" stroke="${guide}" stroke-width="${gw}" stroke-dasharray="3 3" ${ns}/>`).join('');
  const ms = geo.marks.map((g) => `<path d="${curve(g, false)}" fill="none" stroke="${ink}" stroke-width="${sw * 0.8}" stroke-linecap="round" ${ns}/>`).join('');
  const hl = (opts.marksExtra || []).map((x) => x.dot
    ? `<circle cx="${r1(x.dot[0])}" cy="${r1(-x.dot[1])}" r="${x.r || 1.2}" fill="${accent}"/>`
    : `<path d="${x.d}" fill="none" stroke="${accent}" stroke-width="${x.w || 2.6}" stroke-linecap="round" ${x.dash ? 'stroke-dasharray="4 4"' : ''} ${ns}/>`).join('');
  const size = opts.width ? `width="${opts.width}" height="${r1(opts.width * vb[3] / vb[2])}"` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb.join(' ')}" ${size} role="img" aria-label="${opts.label || 'Body figure'}">${body}${gs}${ms}${hl}</svg>`;
}

/* ---------- Measurement diagrams ---------- */
/* Lines to highlight on a front or back figure (neutral pose, no fashion stretch). */
export function measureMarks(key, geo) {
  const L = geo.L, w = L.w;
  const out = [];
  const line = (pts, extra = {}) => out.push({ d: pts.length > 2 && extra.smooth ? curve(pts, false) : poly(pts), pts, ...extra });
  const ring = (cx, y, half) => {
    const ry = Math.max(0.8, half * 0.22);
    line([[cx - half - 0.3, y], [cx, y - ry], [cx + half + 0.3, y]], { smooth: true });
    line([[cx - half - 0.3, y], [cx, y + ry], [cx + half + 0.3, y]], { smooth: true, dash: true, w: 1.6 });
  };
  const leg = L.legs[0];
  const legAt = (y) => {
    // centre and half width of the right leg at height y
    const o = leg.outer, i = leg.inner;
    let best = 0;
    for (let k = 0; k < o.length; k++) if (Math.abs(o[k][1] - y) < Math.abs(o[best][1] - y)) best = k;
    return { cx: (o[best][0] + i[best][0]) / 2, half: Math.abs(o[best][0] - i[best][0]) / 2, y: (o[best][1] + i[best][1]) / 2 };
  };
  const arm = L.arms[0];
  const [J, E, Wr] = arm.joints;
  switch (key) {
    case 'height': { const x = w.hip / 2 + 16; line([[x, 0], [x, L.H]]); line([[x - 2, 0], [x + 2, 0]]); line([[x - 2, L.H], [x + 2, L.H]]); break; }
    case 'bust': ring(0, L.bustY, w.bust / 2); break;
    case 'highBust': ring(0, L.armpitY - 1, L.armpitX); break;
    case 'underbust': ring(0, L.ubY, w.ub / 2); break;
    case 'waist': ring(0, L.waistY, w.waist / 2); break;
    case 'highHip': ring(0, L.highHipY, w.highHip / 2); break;
    case 'hip': ring(0, L.hipY, w.hip / 2); break;
    case 'neck': ring(0, L.snpY + 0.6, w.neck / 2 + 0.4); break;
    case 'shoulder': line([[-L.shX, L.shoulderY], [0, L.snpY - 0.3], [L.shX, L.shoulderY]], { smooth: true }); out.push({ dot: [-L.shX, L.shoulderY] }, { dot: [L.shX, L.shoulderY] }); break;
    case 'shoulderLen': line([[L.snpX, L.snpY], [L.shX, L.shoulderY]]); out.push({ dot: [L.snpX, L.snpY] }, { dot: [L.shX, L.shoulderY] }); break;
    case 'acrossBack': { const y = (L.shoulderY + L.armpitY) / 2, x = (L.acrossBack || L.shoulder * 0.9) / 2 * 0.95; line([[-x, y], [x, y]]); break; }
    case 'napeToWaist': line([[0, L.neckBackY], [0, L.waistY]]); out.push({ dot: [0, L.neckBackY] }); break;
    case 'frontWaist': { const bp = (L.bustPoint || w.bust * 0.55) / 2; line([[L.snpX, L.snpY], [bp, L.bustY], [bp * 0.92, L.waistY]], { smooth: true }); break; }
    case 'bustPoint': { const bp = (L.bustPoint || w.bust * 0.55) / 2; line([[-bp, L.bustY], [bp, L.bustY]]); out.push({ dot: [-bp, L.bustY] }, { dot: [bp, L.bustY] }); break; }
    case 'armLen': line([[L.shX, L.shoulderY], add(E, [w.bicep * 0.4, 0]), add(Wr, [w.wrist * 0.45, 0])], { smooth: true }); break;
    case 'bicep': { const c = lerpP(J, E, 0.4); ring(c[0], c[1], w.bicep / 2); break; }
    case 'wrist': ring(Wr[0], Wr[1] + 0.8, w.wrist / 2); break;
    case 'rise': { const x = w.hip / 2 + 4; line([[x, L.waistY], [x, L.crotchY]]); line([[x - 1.5, L.waistY], [x + 1.5, L.waistY]]); line([[x - 1.5, L.crotchY], [x + 1.5, L.crotchY]]); break; }
    case 'inseam': { const i = leg.inner; line([[L.crotchGap, L.crotchY], ...i.slice(1).map((p) => add(p, [-0.6, 0])), [i[i.length - 1][0] - 0.6, 0]]); break; }
    case 'outseam': { const o = leg.outer; line([[w.waist / 2 + 0.6, L.waistY], [w.hip / 2 + 0.6, L.hipY], ...o.slice(1).map((p) => add(p, [0.6, 0])), [o[o.length - 1][0] + 0.6, 0]], { smooth: true }); break; }
    case 'waistToKnee': { const o = leg.outer; const k = o.reduce((b, p) => Math.abs(p[1] - L.kneeY) < Math.abs(b[1] - L.kneeY) ? p : b); line([[w.waist / 2 + 0.6, L.waistY], [w.hip / 2 + 0.6, L.hipY], ...o.filter((p) => p[1] < L.crotchY && p[1] >= k[1]).map((p) => add(p, [0.6, 0]))], { smooth: true }); break; }
    case 'thigh': { const s = legAt(L.crotchY - 4); ring(s.cx, s.y, s.half); break; }
    case 'knee': { const s = legAt(L.kneeY); ring(s.cx, s.y, s.half); break; }
    case 'calf': { const s = legAt(L.calfY); ring(s.cx, s.y, s.half); break; }
    case 'ankle': { const s = legAt(L.ankleY + 2.5); ring(s.cx, s.y, s.half); break; }
    default: break;
  }
  return out;
}
