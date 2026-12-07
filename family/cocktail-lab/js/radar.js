/* Flavor radar chart as plain SVG. No libraries. */
import { FLAVOR_KEYS } from './engine.js';

const NS = 'http://www.w3.org/2000/svg';
function s(tag, attrs, kids) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs || {})) el.setAttribute(k, v);
  (kids || []).forEach((c) => c && el.appendChild(c));
  return el;
}

const LABELS = { sweet: 'Sweet', sour: 'Sour', bitter: 'Bitter', boozy: 'Boozy', herbal: 'Herbal', fruity: 'Fruity',
  citrus: 'Citrus', spice: 'Spice', smoky: 'Smoky', floral: 'Floral', rich: 'Rich' };
export { LABELS as FLAVOR_LABELS };

/* profiles: [{ flavor, className }] (first is the main one; a second draws as a comparison outline). */
export function radar(profiles, opts = {}) {
  const size = 320, c = size / 2, r = 108;
  // Blends average out toward the middle, so the outer ring is the drink's peak score rounded up
  // (at least 2, at most 5). All shapes in one chart share the same scale.
  const peak = Math.max(0, ...profiles.filter(Boolean).flatMap((p) => FLAVOR_KEYS.map((k) => p.flavor[k] || 0)));
  const max = Math.min(5, Math.max(2, Math.ceil(peak + 0.25)));
  const n = FLAVOR_KEYS.length;
  const pt = (i, v) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
    return [c + Math.cos(a) * r * (v / max), c + Math.sin(a) * r * (v / max)];
  };
  const svg = s('svg', { viewBox: `0 0 ${size} ${size}`, class: 'cl-radar', role: 'img', 'aria-label': opts.label || 'Flavor profile' });

  // Rings and spokes
  for (let ring = 1; ring <= max; ring++) {
    const pts = FLAVOR_KEYS.map((_, i) => pt(i, ring).join(',')).join(' ');
    svg.appendChild(s('polygon', { points: pts, class: ring === max ? 'cl-radar__ring cl-radar__ring--outer' : 'cl-radar__ring' }));
  }
  FLAVOR_KEYS.forEach((k, i) => {
    const [x, y] = pt(i, max);
    svg.appendChild(s('line', { x1: c, y1: c, x2: x, y2: y, class: 'cl-radar__spoke' }));
    const [lx, ly] = pt(i, max + 1.05);
    const t = s('text', { x: lx, y: ly, class: 'cl-radar__label', 'text-anchor': Math.abs(lx - c) < 8 ? 'middle' : lx > c ? 'start' : 'end', 'dominant-baseline': 'middle' });
    t.textContent = LABELS[k];
    svg.appendChild(t);
  });

  // Shapes: comparison(s) first so the main one sits on top.
  profiles.slice().reverse().forEach((p) => {
    if (!p || !p.flavor) return;
    const pts = FLAVOR_KEYS.map((k, i) => pt(i, Math.max(0, Math.min(max, p.flavor[k] || 0))).join(',')).join(' ');
    svg.appendChild(s('polygon', { points: pts, class: 'cl-radar__shape ' + (p.className || '') }));
  });
  const scale = s('text', { x: size - 4, y: size - 4, class: 'cl-radar__scale', 'text-anchor': 'end' });
  scale.textContent = `outer ring = ${max} of 5`;
  svg.appendChild(scale);
  return svg;
}

/* "Citrus, sour, herbal" from a flavor vector. */
export function topNotes(flavor, count = 3) {
  return FLAVOR_KEYS.map((k) => [k, flavor[k] || 0]).filter(([, v]) => v >= 0.75)
    .sort((a, b) => b[1] - a[1]).slice(0, count).map(([k]) => LABELS[k].toLowerCase());
}
