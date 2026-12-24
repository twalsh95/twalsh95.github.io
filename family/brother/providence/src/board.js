// SVG board renderer. Reads game state, returns SVG markup. No game logic.
import { hexCorners, HEX_SIZE, pips, hexHit, RES_NAME, hideoutLyingLow } from './engine.js';
import { RES_COLOR, CREAM, INK, icon, ratSVG, tenementSVG, neighborhoodSVG, hideoutSVG, shieldSVG, hitSVG } from './art.js';

export const VIEW = { x: -330, y: -320, w: 660, h: 640 };

const pts = (arr) => arr.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

function defs() {
  return `<defs>
    <pattern id="rainWater" width="24" height="24" patternUnits="userSpaceOnUse" patternTransform="rotate(12)">
      <path d="M0 12 q6 -4 12 0 t12 0" fill="none" stroke="#24324d" stroke-width="1.2"/>
    </pattern>
    <pattern id="grain" width="6" height="6" patternUnits="userSpaceOnUse">
      <path d="M0 6 L6 0" stroke="#000" stroke-opacity=".12" stroke-width="1"/>
    </pattern>
    <radialGradient id="vignette" cx="0.5" cy="0.5" r="0.62">
      <stop offset="0.65" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".55"/>
    </radialGradient>
    <filter id="soft" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="2" stdDeviation="2" flood-color="#000" flood-opacity=".55"/></filter>
  </defs>`;
}

function token(h, x, y) {
  if (!h.num) return '';
  const red = h.num === 6 || h.num === 8;
  const p = pips(h.num);
  const dots = Array.from({ length: p }, (_, i) => `<circle cx="${(i - (p - 1) / 2) * 4.2}" cy="10" r="1.5" fill="${red ? '#b3261e' : INK}"/>`).join('');
  return `<g transform="translate(${x} ${y})" filter="url(#soft)">
    <circle r="17" fill="${CREAM}" stroke="${INK}" stroke-width="1.5"/>
    <text y="4.5" text-anchor="middle" font-size="${red ? 17 : 15}" font-weight="800" fill="${red ? '#b3261e' : INK}" font-family="Georgia, 'Times New Roman', serif">${h.num}</text>
    ${dots}
  </g>`;
}

// The space's name runs along its two bottom edges, just inside the border, rounding the bottom corner.
function nameAlongEdges(h) {
  const x = h.x, y = h.y;
  const d = `M${x - 45} ${y + 23} L${x - 9} ${y + 44} Q${x} ${y + 49.5} ${x + 9} ${y + 44} L${x + 45} ${y + 23}`;
  const size = Math.min(10.5, 118 / (h.name.length * 0.56));
  return `<path id="nm${h.id}" d="${d}" fill="none"/>
    <text font-size="${size.toFixed(1)}" font-weight="700" fill="${CREAM}" font-family="Georgia, 'Times New Roman', serif" letter-spacing=".4" paint-order="stroke" stroke="${INK}" stroke-width="2.2" stroke-opacity=".55">
      <textPath href="#nm${h.id}" startOffset="50%" text-anchor="middle">${esc(h.name)}</textPath></text>`;
}

export function renderBoard(st, opt = {}) {
  const { targets = null, selected = null, peek = null } = opt;
  const out = [defs()];
  out.push(`<rect x="${VIEW.x - 400}" y="${VIEW.y - 400}" width="${VIEW.w + 800}" height="${VIEW.h + 800}" fill="#0b1220"/>`);
  out.push(`<rect x="${VIEW.x - 400}" y="${VIEW.y - 400}" width="${VIEW.w + 800}" height="${VIEW.h + 800}" fill="url(#rainWater)"/>`);

  // Land outline (shore) under the spaces.
  out.push('<g class="shore">');
  for (const h of st.hexes) out.push(`<polygon points="${pts(hexCorners(h.x, h.y, HEX_SIZE + 7))}" fill="#1c1b1f"/>`);
  out.push('</g>');

  // Trading posts
  out.push('<g class="ports">');
  for (const port of st.ports) {
    const e = st.edges[port.edge];
    const a = st.vertices[e.a], b = st.vertices[e.b];
    const hx = st.hexes[e.hexes[0]];
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    const dx = mx - hx.x, dy = my - hx.y, len = Math.hypot(dx, dy);
    const px = mx + (dx / len) * 34, py = my + (dy / len) * 34;
    const label = port.type === 'any' ? '3:1' : '2:1';
    const fill = port.type === 'any' ? '#2a2a30' : RES_COLOR[port.type];
    out.push(`<path d="M${a.x} ${a.y} L${px} ${py} L${b.x} ${b.y}" fill="none" stroke="#8a7a5e" stroke-width="3" stroke-dasharray="2 3"/>`);
    out.push(`<g transform="translate(${px.toFixed(1)} ${py.toFixed(1)})" filter="url(#soft)">
      <rect x="-21" y="-14" width="42" height="28" rx="7" fill="${fill}" stroke="${CREAM}" stroke-width="1.5"/>
      ${port.type === 'any' ? '' : icon(port.type, { x: -10, y: 0, s: 0.42 })}
      <text x="${port.type === 'any' ? 0 : 7}" y="5" text-anchor="middle" font-size="13" font-weight="800" fill="${CREAM}" font-family="Arial, sans-serif">${label}</text>
      <title>${esc(port.name)}: ${port.type === 'any' ? 'trade any 3 for 1' : `trade 2 ${RES_NAME[port.type]} for 1`}</title>
    </g>`);
    // Name above the badge on the top coast, below it everywhere else.
    const ly = dy < -0.5 * len ? py - 19 : py + 26;
    out.push(`<text x="${px.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="middle" font-size="9.5" fill="#cbbf9f" font-family="Georgia, serif" font-style="italic">${esc(port.name)}</text>`);
  }
  out.push('</g>');

  // Spaces
  out.push('<g class="hexes">');
  for (const h of st.hexes) {
    const kind = h.res || 'plaza';
    const corners = hexCorners(h.x, h.y, HEX_SIZE - 1.5);
    out.push(`<g class="hex" data-hex="${h.id}">
      <polygon points="${pts(corners)}" fill="${RES_COLOR[kind]}" stroke="${INK}" stroke-width="3"/>
      <polygon points="${pts(corners)}" fill="url(#grain)"/>
      <polygon points="${pts(hexCorners(h.x, h.y, HEX_SIZE - 7))}" fill="none" stroke="${CREAM}" stroke-opacity=".14" stroke-width="1.5"/>
      ${icon(kind, { x: h.x, y: h.y - 27, s: 0.78, color: CREAM })}
      ${token(h, h.x, h.y + 4)}
      ${nameAlongEdges(h)}
    </g>`);
  }
  out.push('</g>');

  // Hits and Protection
  for (const hit of st.hits) { const h = st.hexes[hit.hex]; out.push(hitSVG(h.x, h.y - 13)); }
  for (const pr of st.protection) {
    const h = st.hexes[pr.hex];
    const others = st.protection.filter((o) => o.hex === pr.hex);
    const i = others.indexOf(pr);
    out.push(shieldSVG(h.x + 26 + i * 4, h.y - 24 + i * 16, st.players[pr.owner].color, 1));
  }

  // Sidewalks
  out.push('<g class="roads">');
  for (const [e, owner] of Object.entries(st.roads)) {
    const ed = st.edges[e]; const a = st.vertices[ed.a], b = st.vertices[ed.b];
    const sx = a.x + (b.x - a.x) * 0.16, sy = a.y + (b.y - a.y) * 0.16, ex = a.x + (b.x - a.x) * 0.84, ey = a.y + (b.y - a.y) * 0.84;
    out.push(`<line x1="${sx}" y1="${sy}" x2="${ex}" y2="${ey}" stroke="${INK}" stroke-width="11" stroke-linecap="round"/>
      <line x1="${sx}" y1="${sy}" x2="${ex}" y2="${ey}" stroke="${st.players[owner].color}" stroke-width="6.5" stroke-linecap="round"/>`);
  }
  out.push('</g>');

  // Buildings and Hideouts
  out.push('<g class="buildings">');
  for (const [v, b] of Object.entries(st.buildings)) {
    const vx = st.vertices[v];
    const color = st.players[b.owner].color;
    out.push(b.type === 'neighborhood' ? neighborhoodSVG(vx.x, vx.y, color, 1.05) : tenementSVG(vx.x, vx.y, color, 1.05));
    if (b.hideout) {
      // Next to a Hit, a Hideout lies low: drawn dimmed behind a dashed ring.
      const low = hideoutLyingLow(st, v);
      out.push(`<g${low ? ' opacity=".45"' : ''}>${hideoutSVG(vx.x + 13, vx.y + 11, color, 0.95)}</g>`);
      if (low) out.push(`<circle cx="${vx.x + 13}" cy="${vx.y + 11}" r="10.5" fill="none" stroke="${CREAM}" stroke-width="1.5" stroke-dasharray="3 2.5"><title>Lying low: next to a Hit</title></circle>`);
    }
  }
  out.push('</g>');

  // The Rat
  const rh = st.hexes[st.rat];
  out.push(ratSVG(rh.x - 26, rh.y + 4, 0.95));


  // A tapped space: outline it and ring its corners that are still open for a Tenement.
  if (peek && peek.hex !== undefined) {
    const h = st.hexes[peek.hex];
    out.push(`<polygon class="peek-hex" points="${pts(hexCorners(h.x, h.y, HEX_SIZE - 2))}" fill="none" stroke="${CREAM}" stroke-width="3" stroke-dasharray="7 5"/>`);
    for (const v of peek.corners) { const p = st.vertices[v]; out.push(`<circle class="peek-corner" cx="${p.x}" cy="${p.y}" r="9" fill="rgb(217 164 65 / .35)" stroke="#d9a441" stroke-width="2.5"/>`); }
  }
  if (peek && peek.v !== undefined) { const p = st.vertices[peek.v]; out.push(`<circle class="peek-corner" cx="${p.x}" cy="${p.y}" r="17" fill="none" stroke="${CREAM}" stroke-width="2.5" stroke-dasharray="5 4"/>`); }
  // Targets for the current placement
  if (targets) {
    out.push('<g class="targets">');
    const sel = (id) => selected !== null && selected === id;
    if (targets.kind === 'vertex') {
      for (const id of targets.ids) {
        const v = st.vertices[id];
        out.push(`<circle class="tgt${sel(id) ? ' sel' : ''}" cx="${v.x}" cy="${v.y}" r="${sel(id) ? 13 : 10}"/>`);
      }
    } else if (targets.kind === 'edge') {
      for (const id of targets.ids) {
        const ed = st.edges[id]; const a = st.vertices[ed.a], b = st.vertices[ed.b];
        out.push(`<line class="tgt-edge${sel(id) ? ' sel' : ''}" x1="${a.x + (b.x - a.x) * 0.2}" y1="${a.y + (b.y - a.y) * 0.2}" x2="${a.x + (b.x - a.x) * 0.8}" y2="${a.y + (b.y - a.y) * 0.8}"/>`);
      }
    } else if (targets.kind === 'hex') {
      for (const id of targets.ids) {
        const h = st.hexes[id];
        out.push(`<polygon class="tgt-hex${sel(id) ? ' sel' : ''}" points="${pts(hexCorners(h.x, h.y, HEX_SIZE - 5))}"/>`);
      }
    }
    out.push('</g>');
  }
  out.push(`<rect x="${VIEW.x - 400}" y="${VIEW.y - 400}" width="${VIEW.w + 800}" height="${VIEW.h + 800}" fill="url(#vignette)" pointer-events="none"/>`);
  void hexHit;
  return out.join('');
}

// Nearest target to a board point, or null.
export function pickTarget(st, targets, x, y) {
  if (!targets) return null;
  let best = null, bd = Infinity;
  for (const id of targets.ids) {
    let px, py;
    if (targets.kind === 'vertex') { px = st.vertices[id].x; py = st.vertices[id].y; }
    else if (targets.kind === 'edge') { const e = st.edges[id]; px = (st.vertices[e.a].x + st.vertices[e.b].x) / 2; py = (st.vertices[e.a].y + st.vertices[e.b].y) / 2; }
    else { px = st.hexes[id].x; py = st.hexes[id].y; }
    const d = Math.hypot(px - x, py - y);
    if (d < bd) { bd = d; best = id; }
  }
  const max = targets.kind === 'hex' ? 58 : 36;
  return bd <= max ? best : null;
}
