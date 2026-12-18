/* Units. Everything is stored in centimetres; inches are shown to the nearest 1/8. */
export const CM_PER_IN = 2.54;

const EIGHTHS = ['', '⅛', '¼', '⅜', '½', '⅝', '¾', '⅞'];
const VULGAR = { '¼': 0.25, '½': 0.5, '¾': 0.75, '⅛': 0.125, '⅜': 0.375, '⅝': 0.625, '⅞': 0.875, '⅓': 1 / 3, '⅔': 2 / 3, '⅙': 1 / 6, '⅚': 5 / 6 };

/* Inches as "34 ⅝". Rounds to the nearest eighth (or sixteenth with step 16). */
export function fracIn(inches, step = 8) {
  if (!isFinite(inches)) return '–';
  const neg = inches < 0;
  let n = Math.round(Math.abs(inches) * step);
  const whole = Math.floor(n / step);
  let rem = n % step;
  let frac = '';
  if (rem) {
    if (step === 8) frac = EIGHTHS[rem];
    else {
      let a = rem, b = step;
      while (a % 2 === 0 && b % 2 === 0) { a /= 2; b /= 2; }
      frac = b === 8 ? EIGHTHS[a] : `${a}/${b}`;
    }
  }
  const s = whole && frac ? `${whole} ${frac}` : whole ? String(whole) : frac || '0';
  return (neg && s !== '0' ? '−' : '') + s;
}

export function fmtCm(cm, d = 1) {
  if (!isFinite(cm)) return '–';
  const v = Number(cm.toFixed(d));
  return (v < 0 ? '−' : '') + String(Math.abs(v));
}

/* A length in the given unit, with its unit: 34 ⅝″ or 88 cm. */
export function fmtLen(cm, unit, opts = {}) {
  if (!isFinite(cm)) return '–';
  if (unit === 'in') return fracIn(cm / CM_PER_IN, opts.step || 8) + (opts.bare ? '' : '″');
  return fmtCm(cm, opts.d == null ? 1 : opts.d) + (opts.bare ? '' : ' cm');
}

/* Just the number in the unit, for input boxes. */
export function toUnit(cm, unit) {
  if (!isFinite(cm)) return '';
  return unit === 'in' ? fracIn(cm / CM_PER_IN) : fmtCm(cm);
}

/* Parse "34.5", "34 1/2", "34½", "34-1/2", "88,5". Returns a number in the given unit or NaN. */
export function parseNum(str) {
  let s = String(str == null ? '' : str).trim().replace(',', '.').replace(/[″"']|cm|in(ch(es)?)?$/gi, '').trim();
  if (!s) return NaN;
  s = s.replace(/(\d)-(\d+\/\d+)/, '$1 $2');
  let extra = 0;
  const last = s.slice(-1);
  if (VULGAR[last] !== undefined) { extra = VULGAR[last]; s = s.slice(0, -1).trim(); if (!s) return extra; }
  let total = 0;
  for (const p of s.split(/\s+/)) {
    if (/^\d+\/\d+$/.test(p)) { const [a, b] = p.split('/').map(Number); if (!b) return NaN; total += a / b; }
    else if (/^\d*\.?\d+$/.test(p)) total += Number(p);
    else return NaN;
  }
  return total + extra;
}

/* Parse text typed in `unit` and return centimetres (or NaN). */
export function parseLen(str, unit) {
  const n = parseNum(str);
  return unit === 'in' ? n * CM_PER_IN : n;
}

/* Fabric to buy: yards rounded UP to the nearest 1/8, metres rounded UP to 0.1. */
export function fabricAmount(cm) {
  const yd = Math.ceil((cm / 91.44) * 8 - 1e-9) / 8;
  const m = Math.ceil((cm / 100) * 10 - 1e-9) / 10;
  return { yd, m, ydText: fracIn(yd) + ' yd', mText: m.toFixed(1) + ' m' };
}
