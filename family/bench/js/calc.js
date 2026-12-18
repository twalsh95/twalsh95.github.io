/* Sewing maths. Pure functions, all lengths in centimetres. */

/* ---------- Fabric (yardage) ---------- */
/* Each garment is a set of simplified pattern pieces (bounding rectangles) worked out from the
 * body measurements. Pieces are laid out on fabric folded selvedge to selvedge, lengthwise grain
 * running down the fabric, no turning (grain matters), then stacked in rows. It overestimates a
 * little, which is the safe side when buying. */

export const GARMENTS = {
  pencil: {
    label: 'Straight (pencil) skirt', lengthLabel: 'Skirt length', length: (m) => m.waistToKnee,
    pieces: (m, L, sa) => [
      { name: 'Front', w: m.hip / 4 + 1 + sa, h: L + sa + 4, fold: true },
      { name: 'Back', w: m.hip / 4 + 1 + 2 * sa, h: L + sa + 4, qty: 2 },
      { name: 'Waistband', w: 7 + 2 * sa, h: m.waist + 6 + 2 * sa, qty: 1 }
    ]
  },
  aline: {
    label: 'A-line skirt', lengthLabel: 'Skirt length', length: (m) => m.waistToKnee,
    pieces: (m, L, sa) => [
      { name: 'Front', w: m.hip / 4 + 1 + sa + L * 0.25, h: L + sa + 3, fold: true },
      { name: 'Back', w: m.hip / 4 + 1 + 2 * sa + L * 0.25, h: L + sa + 3, qty: 2 },
      { name: 'Waistband', w: 7 + 2 * sa, h: m.waist + 6 + 2 * sa, qty: 1 }
    ]
  },
  trousers: {
    label: 'Trousers', lengthLabel: 'Waist to hem', length: (m) => m.outseam - 2,
    pieces: (m, L, sa) => [
      { name: 'Front', w: m.hip / 4 + 1 + m.hip / 16 + 2 * sa + 1, h: L + sa + 4, qty: 2 },
      { name: 'Back', w: m.hip / 4 + 1 + m.hip / 10 + 2 * sa + 1, h: L + sa + 6, qty: 2 },
      { name: 'Waistband', w: 8 + 2 * sa, h: m.waist + 8 + 2 * sa, qty: 1 },
      { name: 'Pocket facing', w: 14, h: 22, qty: 2 }
    ]
  },
  shirt: {
    label: 'Button-up shirt, long sleeves', lengthLabel: 'Back length', length: (m) => m.napeToWaist + 22,
    pieces: (m, L, sa) => [
      { name: 'Back', w: m.bust / 4 + 3 + sa + 1.5, h: L + sa + 2.5, fold: true },
      { name: 'Front', w: m.bust / 4 + 2.5 + sa + 4.5, h: L + sa + 4.5, qty: 2 },
      { name: 'Sleeve', w: m.bicep + 10 + 2 * sa, h: m.armLen + 8 + sa, qty: 2 },
      { name: 'Yoke', w: m.shoulder / 2 + 2, h: 12, fold: true },
      { name: 'Yoke lining', w: m.shoulder / 2 + 2, h: 12, fold: true },
      { name: 'Collar', w: m.neck / 2 + 4, h: 9, fold: true },
      { name: 'Under collar', w: m.neck / 2 + 4, h: 9, fold: true },
      { name: 'Collar stand', w: m.neck / 2 + 5, h: 6, fold: true },
      { name: 'Cuff', w: m.wrist + 8 + 2 * sa, h: 12 + 2 * sa, qty: 2 }
    ]
  },
  shell: {
    label: 'Sleeveless top', lengthLabel: 'Back length', length: (m) => m.napeToWaist + 18,
    pieces: (m, L, sa) => [
      { name: 'Front', w: m.bust / 4 + 2.5 + sa, h: L + 3 + sa + 2.5, fold: true },
      { name: 'Back', w: m.bust / 4 + 2.5 + sa, h: L + sa + 2.5, fold: true },
      { name: 'Front facing', w: 20, h: 12, fold: true },
      { name: 'Back facing', w: 20, h: 10, fold: true }
    ]
  },
  sheath: {
    label: 'Fitted (sheath) dress', lengthLabel: 'Back length', length: (m) => m.napeToWaist + m.waistToKnee,
    pieces: (m, L, sa) => [
      { name: 'Front', w: Math.max(m.bust, m.hip) / 4 + 2 + sa, h: L + 3 + sa + 4, fold: true },
      { name: 'Back', w: Math.max(m.bust, m.hip) / 4 + 2 + 2 * sa, h: L + sa + 4, qty: 2 },
      { name: 'Front facing', w: 20, h: 12, fold: true },
      { name: 'Back facing', w: 12, h: 12, qty: 2 }
    ]
  },
  circle: { label: 'Circle skirt', lengthLabel: 'Skirt length', length: (m) => m.waistToKnee, circle: true },
  blazer: {
    label: 'Blazer, unlined', lengthLabel: 'Back length', length: (m) => m.napeToWaist + 25,
    pieces: (m, L, sa) => [
      { name: 'Back', w: m.bust / 4 + 4 + 2 * sa, h: L + sa + 4, qty: 2 },
      { name: 'Front', w: m.bust / 4 + 4 + sa + 9, h: L + 4 + sa + 4, qty: 2 },
      { name: 'Upper sleeve', w: m.bicep * 0.62 + 7 + 2 * sa, h: m.armLen + 8 + sa + 4, qty: 2 },
      { name: 'Under sleeve', w: m.bicep * 0.45 + 5 + 2 * sa, h: m.armLen + 2 + sa + 4, qty: 2 },
      { name: 'Front facing', w: 13, h: L + 4 + sa, qty: 2 },
      { name: 'Collar', w: m.neck / 2 + 6, h: 12, fold: true },
      { name: 'Under collar', w: m.neck / 2 + 6, h: 12, fold: true },
      { name: 'Pocket', w: 18, h: 20, qty: 2 }
    ]
  },
  waistcoat: {
    label: 'Waistcoat (vest)', lengthLabel: 'Back length', length: (m) => m.napeToWaist + 12,
    pieces: (m, L, sa) => [
      { name: 'Front', w: m.bust / 4 + 3 + 2 * sa + 3, h: L + 6 + sa, qty: 2 },
      { name: 'Back', w: m.bust / 4 + 3 + 2 * sa, h: L + sa + 2, qty: 2 },
      { name: 'Front facing', w: 9, h: L + 8, qty: 2 }
    ]
  }
};

export const FABRIC_WIDTHS = [[114, '45″ / 114 cm'], [137, '54″ / 137 cm'], [150, '60″ / 150 cm']];

/* First-fit decreasing-height shelf packing in a strip `width` wide. */
function shelves(items, width) {
  const rows = [];
  const sorted = [...items].sort((a, b) => b.h - a.h || b.w - a.w);
  for (const it of sorted) {
    // A piece cut on the fold has to sit against the fold (x = 0): it goes first in a row
    // that has no fold piece yet, and the rest of that row moves over.
    let row = rows.find((r) => r.used + it.w <= width + 1e-6 && !(it.fold && r.hasFold));
    if (!row) { row = { h: it.h, used: 0, items: [], hasFold: false }; rows.push(row); }
    if (it.fold) {
      for (const o of row.items) o.x += it.w;
      row.items.unshift({ ...it, x: 0 });
      row.hasFold = true;
    } else row.items.push({ ...it, x: row.used });
    row.used += it.w;
  }
  let y = 0;
  for (const r of rows) { r.y = y; y += r.h; }
  return { rows, length: y };
}

/* Lay pieces on a fabric `widthCm` wide. Returns the packed length and the layout.
 * Tries two ways and keeps the shorter: fold pieces on the fold, or (on wide fabric) fold
 * pieces opened out flat and cut side by side, as a sewist would on 60-inch fabric. */
export function layout(pieces, widthCm) {
  const a = layoutWith(pieces, widthCm, false);
  const b = layoutWith(pieces, widthCm, true);
  return b.length < a.length - 0.5 ? b : a;
}

function layoutWith(pieces, widthCm, openFolds) {
  const foldW = widthCm / 2 - 1;   // folded, less a selvedge
  const openW = widthCm - 2;
  const folded = [], open = [], notes = [];
  for (const p0 of pieces) {
    let p = { ...p0 };
    const qty = p.qty || 1;
    if (p.fold) {
      if (openFolds && p.w * 2 <= openW) open.push({ ...p, w: p.w * 2, fold: false, label: p.name + ' (opened out)' });
      else if (p.w <= foldW) folded.push({ ...p, label: p.name + ' (on fold)' });
      else if (p.w * 2 <= openW) open.push({ ...p, w: p.w * 2, fold: false, label: p.name });
      else { notes.push(`${p.name} is wider than the fabric; it needs a centre seam.`); folded.push({ ...p, w: Math.min(p.w, foldW), label: p.name + ' (seamed)' }); }
    } else if (p.w <= foldW) {
      folded.push({ ...p, label: qty === 2 ? p.name + ' ×2' : p.name });
    } else if (p.w <= openW) {
      for (let i = 0; i < qty; i++) open.push({ ...p, label: p.name });
    } else {
      notes.push(`${p.name} is wider than the fabric; it needs a seam.`);
      for (let i = 0; i < qty * 2; i++) open.push({ ...p, w: openW / 2, label: p.name + ' (half)' });
    }
  }
  const a = shelves(folded, foldW);
  const b = shelves(open, openW);
  return { length: a.length + b.length, folded: a, open: b, foldW, openW, notes };
}

/* The whole estimate. opts: { garment, length, width, sa, nap, repeat, extraPct } */
export function yardage(m, opts) {
  const g = GARMENTS[opts.garment];
  const L = opts.length || g.length(m);
  const sa = opts.sa == null ? 1.5 : opts.sa;
  if (g.circle) {
    const c = circleSkirt({ waist: m.waist + 1, length: L, hem: 2.5, sa, type: 'full', width: opts.width });
    if (!c.ok) return { ok: false, notes: [c.message], length: L };
    const base = c.fabric + 12; // + a waistband strip
    const total = finish(base, opts, c.pieces);
    return { ok: true, circle: c, cm: total, base, length: L, notes: ['Includes 12 cm (5″) for a waistband.'] };
  }
  const pieces = g.pieces(m, L, sa);
  const lay = layout(pieces, opts.width);
  const rows = lay.folded.rows.length + lay.open.rows.length;
  const total = finish(lay.length, opts, rows);
  return { ok: true, cm: total, base: lay.length, layout: lay, pieces, length: L, notes: lay.notes };
}

function finish(base, opts, rows) {
  let t = base;
  if (opts.nap) t *= 1.1;
  if (opts.repeat > 0) t += opts.repeat * rows;
  t *= 1 + (opts.extraPct == null ? 10 : opts.extraPct) / 100;
  return t;
}

/* ---------- Circle skirts ---------- */
const FRACTION = { full: 1, three: 0.75, half: 0.5, quarter: 0.25 };
export const CIRCLE_TYPES = [['full', 'Full circle'], ['three', '¾ circle'], ['half', 'Half circle'], ['quarter', 'Quarter circle']];

/* opts: { waist, length, hem, sa, type, width } -> radii and fabric */
export function circleSkirt(opts) {
  const f = FRACTION[opts.type] || 1;
  const r = opts.waist / (2 * Math.PI * f);          // waist radius (stitching line)
  const cut = Math.max(0.5, r - (opts.sa || 0));     // cut this far from the centre
  const R = r + opts.length + (opts.hem || 0);       // outer radius (cutting line)
  const W = opts.width - 2;                          // usable width, less selvedges
  let fabric = null, pieces = 0, layoutText = '';
  if (opts.type === 'full') {
    if (2 * R <= W) { fabric = 2 * R; pieces = 1; layoutText = 'One piece: fold the fabric in four and cut a quarter circle at the folded corner.'; }
    else if (R <= W) { fabric = 4 * R; pieces = 2; layoutText = 'Two half circles, one above the other, with a seam at each side.'; }
  } else if (opts.type === 'three') {
    if (2 * R <= W) { fabric = 2 * R; pieces = 1; layoutText = 'One piece, with a centre back seam.'; }
    else if (R <= W) { fabric = 3 * R; pieces = 2; layoutText = 'A half circle and a quarter circle, joined with seams.'; }
  } else if (opts.type === 'half') {
    if (2 * R <= W) { fabric = R; pieces = 1; layoutText = 'One piece with its straight edge across the fabric.'; }
    else if (R <= W) { fabric = 2 * R; pieces = 1; layoutText = 'One piece with its straight edge along the fabric (fold the fabric crosswise).'; }
  } else if (opts.type === 'quarter') {
    if (R <= W) { fabric = R; pieces = 1; layoutText = 'One piece; the corner is the waist.'; }
  }
  if (fabric == null) {
    return { ok: false, r, cut, R, message: 'The skirt is longer than this fabric allows in one or two pieces. Try a wider fabric, a shorter length, or more panels (gores).' };
  }
  return { ok: true, r, cut, R, fabric, pieces, layoutText };
}

/* ---------- Ease ---------- */
/* Typical wearing ease (cm) added to body measurements. Starting points, not rules. */
export const EASE = [
  { key: 'knit', label: 'Knit, close fit', bust: -2.5, waist: -2.5, hip: -2.5, note: 'Stretch fabric can be smaller than the body (negative ease).' },
  { key: 'fitted', label: 'Fitted dress or bodice', bust: 6, waist: 2.5, hip: 5 },
  { key: 'semi', label: 'Semi-fitted', bust: 10, waist: 7.5, hip: 9 },
  { key: 'blouse', label: 'Blouse or shirt', bust: 10, waist: 12, hip: 10 },
  { key: 'loose', label: 'Loose', bust: 15, waist: 18, hip: 15 },
  { key: 'jacket', label: 'Jacket', bust: 11, waist: 10, hip: 10, note: 'Room to wear over a shirt or light sweater.' },
  { key: 'coat', label: 'Coat', bust: 16, waist: 15, hip: 15, note: 'Room to wear over a jacket.' },
  { key: 'skirt', label: 'Skirt or trousers', bust: null, waist: 2.5, hip: 5, note: 'Waist ease stays small so it doesn\'t slip.' }
];

export function withEase(body, styleKey) {
  const s = EASE.find((e) => e.key === styleKey) || EASE[1];
  const out = {};
  for (const k of ['bust', 'waist', 'hip']) out[k] = s[k] == null || !isFinite(body[k]) ? null : body[k] + s[k];
  return { style: s, finished: out };
}

/* ---------- Grading ---------- */
/* A measurement graded up and down by `step` per size. A pattern piece drawn for a quarter of
 * the body (front or back, on the fold or half) changes by step / 4 at each side seam. */
export function grade(measure, step, down = 2, up = 2) {
  const rows = [];
  for (let i = -down; i <= up; i++) rows.push({ size: i, measure: measure + i * step, perQuarter: i * step / 4 });
  return rows;
}

/* ---------- Buttons ---------- */
/* Evenly spaced buttons between the first and last position. Distances from the top edge. */
export function buttons(opts) {
  const n = Math.max(1, Math.round(opts.count));
  const first = opts.top, last = opts.length - opts.bottom;
  if (last < first) return { ok: false, message: 'The first and last buttons overlap; shorten the distances.' };
  const gap = n > 1 ? (last - first) / (n - 1) : 0;
  const positions = Array.from({ length: n }, (_, i) => first + i * gap);
  const hole = opts.diameter + (opts.thickness == null ? 0.3 : opts.thickness);
  return { ok: true, positions, gap, hole };
}

/* Number of buttons for a target spacing. */
export function buttonsForGap(length, top, bottom, target) {
  const span = length - top - bottom;
  return Math.max(2, Math.round(span / target) + 1);
}
