/* The drawing surface: strokes kept as data (so undo, redo and saving are exact), drawn to a canvas.
 * Stroke: { t: 'pen'|'marker'|'eraser'|'clear', c: '#rrggbb', s: size, p: [x, y, pressure, ...] }
 * Coordinates are page units (the page is w × h); the canvas is drawn at RES pixels per unit. */
const RES = 1.25;

const penWidth = (s, pr) => s * (0.35 + 0.95 * pr);

function strokeStyle(g, st) {
  g.globalCompositeOperation = st.t === 'eraser' ? 'destination-out' : st.t === 'marker' ? 'multiply' : 'source-over';
  g.globalAlpha = st.t === 'marker' ? 0.38 : 1;
  g.strokeStyle = g.fillStyle = st.t === 'eraser' ? '#000' : st.c;
  g.lineCap = 'round'; g.lineJoin = 'round';
}

/* Whole stroke, as one path (marker, eraser) or width-varying segments (pen). */
function drawStroke(g, st, W, H) {
  if (st.t === 'clear') { g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, g.canvas.width, g.canvas.height); g.restore(); return; }
  const p = st.p, n = p.length / 3;
  if (!n) return;
  g.save();
  strokeStyle(g, st);
  if (n === 1) {
    const r = (st.t === 'pen' ? penWidth(st.s, p[2]) : st.s * (st.t === 'marker' ? 3.2 : 3)) / 2;
    g.beginPath(); g.arc(p[0], p[1], r, 0, Math.PI * 2); g.fill(); g.restore(); return;
  }
  if (st.t === 'pen') {
    for (let i = 1; i < n; i++) penSeg(g, p, i, st.s);
    penTail(g, p, n, st.s);
  } else {
    g.lineWidth = st.s * (st.t === 'marker' ? 3.2 : 3);
    g.beginPath();
    g.moveTo(p[0], p[1]);
    for (let i = 1; i < n; i++) {
      const mx = (p[(i - 1) * 3] + p[i * 3]) / 2, my = (p[(i - 1) * 3 + 1] + p[i * 3 + 1]) / 2;
      g.quadraticCurveTo(p[(i - 1) * 3], p[(i - 1) * 3 + 1], mx, my);
    }
    g.lineTo(p[(n - 1) * 3], p[(n - 1) * 3 + 1]);
    g.stroke();
  }
  g.restore();
}

/* Pen segment ending at point i: from the midpoint before i-1 to the midpoint before i. */
function penSeg(g, p, i, s) {
  const x0 = i >= 2 ? (p[(i - 2) * 3] + p[(i - 1) * 3]) / 2 : p[0];
  const y0 = i >= 2 ? (p[(i - 2) * 3 + 1] + p[(i - 1) * 3 + 1]) / 2 : p[1];
  const cx = p[(i - 1) * 3], cy = p[(i - 1) * 3 + 1];
  const x1 = (cx + p[i * 3]) / 2, y1 = (cy + p[i * 3 + 1]) / 2;
  g.lineWidth = penWidth(s, (p[(i - 1) * 3 + 2] + p[i * 3 + 2]) / 2);
  g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(cx, cy, x1, y1); g.stroke();
}
function penTail(g, p, n, s) {
  const i = n - 1;
  g.lineWidth = penWidth(s, p[i * 3 + 2]);
  g.beginPath();
  g.moveTo((p[(i - 1) * 3] + p[i * 3]) / 2, (p[(i - 1) * 3 + 1] + p[i * 3 + 1]) / 2);
  g.lineTo(p[i * 3], p[i * 3 + 1]);
  g.stroke();
}

export class Pad {
  constructor(w, h) {
    this.w = w; this.h = h;
    const mk = () => { const c = document.createElement('canvas'); c.width = Math.round(w * RES); c.height = Math.round(h * RES); return c; };
    this.canvas = mk();
    this.live = mk();
    this.g = this.canvas.getContext('2d');
    this.lg = this.live.getContext('2d');
    for (const g of [this.g, this.lg]) g.setTransform(RES, 0, 0, RES, 0, 0);
    this.list = [];
    this.redoStack = [];
    this.cur = null;
  }
  load(strokes) { this.list = (strokes || []).map((s) => ({ ...s, p: [...s.p || []] })); this.redoStack = []; this.redraw(); }
  /* For saving: only what's visible (anything before the last clear is dropped). */
  strokes() {
    let from = 0;
    this.list.forEach((s, i) => { if (s.t === 'clear') from = i + 1; });
    return this.list.slice(from).map((s) => ({ ...s, p: [...(s.p || [])] }));
  }
  redraw() {
    this.g.save(); this.g.setTransform(1, 0, 0, 1, 0, 0); this.g.clearRect(0, 0, this.canvas.width, this.canvas.height); this.g.restore();
    for (const st of this.list) drawStroke(this.g, st, this.w, this.h);
  }
  begin(style, x, y, pr) {
    this.cur = { ...style, p: [r1(x), r1(y), r2(pr)] };
  }
  extend(x, y, pr) {
    const st = this.cur;
    if (!st) return;
    const p = st.p, n = p.length / 3;
    const lx = p[(n - 1) * 3], ly = p[(n - 1) * 3 + 1];
    if (Math.hypot(x - lx, y - ly) < 0.8) return;
    p.push(r1(x), r1(y), r2(pr));
    const m = n + 1;
    if (st.t === 'marker') {
      this.clearLive();
      drawStroke(this.lg, st);
    } else {
      this.g.save(); strokeStyle(this.g, st);
      if (st.t === 'pen') penSeg(this.g, p, m - 1, st.s);
      else { this.g.lineWidth = st.s * 3; this.g.beginPath(); this.g.moveTo(lx, ly); this.g.lineTo(x, y); this.g.stroke(); }
      this.g.restore();
    }
  }
  end() {
    const st = this.cur;
    this.cur = null;
    if (!st) return false;
    this.clearLive();
    this.list.push(st);
    this.redoStack = [];
    if (st.t === 'marker' || st.p.length === 3) drawStroke(this.g, st);
    else if (st.t === 'pen') { this.g.save(); strokeStyle(this.g, st); penTail(this.g, st.p, st.p.length / 3, st.s); this.g.restore(); }
    return true;
  }
  cancel() { if (!this.cur) return; this.cur = null; this.clearLive(); this.redraw(); }
  clearLive() { this.lg.save(); this.lg.setTransform(1, 0, 0, 1, 0, 0); this.lg.clearRect(0, 0, this.live.width, this.live.height); this.lg.restore(); }
  canUndo() { return this.list.length > 0; }
  canRedo() { return this.redoStack.length > 0; }
  undo() { if (!this.list.length) return; this.redoStack.push(this.list.pop()); this.redraw(); }
  redo() { if (!this.redoStack.length) return; this.list.push(this.redoStack.pop()); this.redraw(); }
  clearAll() { this.list.push({ t: 'clear', p: [] }); this.redoStack = []; this.redraw(); }
}

const r1 = (v) => Math.round(v * 10) / 10;
const r2 = (v) => Math.round(v * 100) / 100;
