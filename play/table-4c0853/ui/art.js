// Generated scene illustrations (SVG only, no image assets). Stylized and seeded,
// so the same scene in the same game always looks the same.
import { mixWords } from '../core/rng.js';

const SKY = {
  dawn: ['#3b3552', '#c98b6b'], day: ['#7fa7c9', '#dfe9ef'], dusk: ['#2f2340', '#d9824a'], night: ['#0d1020', '#2a2f4a']
};
function prng(seed) { let i = 0; const w = mixWords(seed, 64); return () => w[(i++) % 64] / 0x100000000; }

export function sceneSVG({ theme = 'town', time = 'day', weather = 'clear', seed = 'x', title = '' } = {}) {
  const r = prng(seed + theme + time);
  const W = 640, H = 220;
  const [top, bot] = SKY[time] || SKY.day;
  const id = 'g' + Math.floor(r() * 1e9).toString(36);
  const dark = time === 'night' || time === 'dusk';
  const win = dark ? '#f2c66d' : '#4b5563';
  const parts = [];
  const indoor = ['office', 'shed', 'house', 'jail', 'court', 'inn', 'ballroom', 'vault'].includes(theme);
  if (!indoor) {
    parts.push(`<rect width="${W}" height="${H}" fill="url(#${id})"/>`);
    if (time === 'night') for (let i = 0; i < 30; i++) parts.push(`<circle cx="${r() * W}" cy="${r() * 90}" r="${r() * 1.3 + 0.3}" fill="#fff" opacity="${0.4 + r() * 0.5}"/>`);
    if (time === 'day' || time === 'dawn') parts.push(`<circle cx="${80 + r() * 480}" cy="${40 + r() * 30}" r="18" fill="#fff6d5" opacity="0.8"/>`);
    // mountains
    for (let layer = 0; layer < 2; layer++) {
      let d = `M0 ${H}`; const base = 120 + layer * 30; let x = 0;
      while (x <= W) { d += ` L${x} ${base - r() * (70 - layer * 25)}`; x += 40 + r() * 60; }
      d += ` L${W} ${H} Z`;
      parts.push(`<path d="${d}" fill="${layer ? '#4b4f63' : '#6c7088'}" opacity="${dark ? 0.75 : 0.9}"/>`);
      parts.push(`<path d="${d}" fill="#fff" opacity="${weather === 'fog' ? 0.25 : 0.08}"/>`);
    }
    parts.push(`<rect y="${H - 46}" width="${W}" height="46" fill="${theme === 'smelter' ? '#2b2724' : '#e9eef2'}" opacity="${dark ? 0.75 : 0.95}"/>`);
  } else {
    const wall = { office: '#5a4632', shed: '#3d3328', house: '#6a5643', jail: '#4c4c50', court: '#5b3f35', inn: '#5e4027', ballroom: '#3a2a4a', vault: '#2e3138' }[theme];
    parts.push(`<rect width="${W}" height="${H}" fill="${wall}"/>`);
    parts.push(`<rect y="${H - 50}" width="${W}" height="50" fill="#00000055"/>`);
    for (let i = 0; i < 8; i++) parts.push(`<rect x="${i * 80}" y="${H - 50}" width="2" height="50" fill="#00000033"/>`);
  }
  const P = PROPS[theme] || PROPS.town;
  parts.push(P(r, { W, H, win, dark }));
  if (weather === 'snow' || (theme === 'gorge' && weather !== 'clear')) for (let i = 0; i < 50; i++) parts.push(`<circle cx="${r() * W}" cy="${r() * H}" r="${r() * 1.8 + 0.6}" fill="#fff" opacity="0.8"/>`);
  if (weather === 'sleet') for (let i = 0; i < 40; i++) { const x = r() * W, y = r() * H; parts.push(`<line x1="${x}" y1="${y}" x2="${x - 6}" y2="${y + 12}" stroke="#cfe3ff" stroke-width="1.2" opacity="0.7"/>`); }
  if (weather === 'fog') parts.push(`<rect width="${W}" height="${H}" fill="#d9dde3" opacity="0.28"/>`);
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title)} illustration" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bot}"/></linearGradient></defs>${parts.join('')}</svg>`;
}
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

function house(x, y, w, h, r, win, col = '#3a3530') {
  const roof = `<polygon points="${x - 6},${y} ${x + w / 2},${y - h * 0.45} ${x + w + 6},${y}" fill="#2a2522"/>`;
  const snow = `<polygon points="${x - 6},${y} ${x + w / 2},${y - h * 0.45} ${x + w + 6},${y} ${x + w / 2},${y - h * 0.3}" fill="#f4f6f8" opacity="0.9"/>`;
  let s = roof + snow + `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${col}"/>`;
  const cols = Math.max(1, Math.floor(w / 22));
  for (let c = 0; c < cols; c++) if (r() > 0.35) s += `<rect x="${x + 6 + c * 22}" y="${y + 8}" width="10" height="12" fill="${win}"/>`;
  s += `<rect x="${x + w / 2 - 6}" y="${y + h - 22}" width="12" height="22" fill="#1d1916"/>`;
  if (r() > 0.4) s += `<rect x="${x + w * 0.7}" y="${y - h * 0.5}" width="8" height="${h * 0.3}" fill="#2a2522"/><circle cx="${x + w * 0.7 + 4}" cy="${y - h * 0.6}" r="${6 + r() * 6}" fill="#777" opacity="0.5"/>`;
  return s;
}

const PROPS = {
  town: (r, { W, H, win }) => { let s = ''; let x = 10; while (x < W - 40) { const w = 50 + r() * 50, h = 40 + r() * 40; s += house(x, H - 46 - h, w, h, r, win, ['#3a3530', '#45392e', '#2f3438'][Math.floor(r() * 3)]); x += w + 14 + r() * 20; } return s; },
  road: (r, { W, H }) => `<path d="M${W / 2 - 30} ${H} Q ${W / 2 + 40} ${H - 60} ${W / 2 + 10} ${H - 90} L ${W / 2 + 20} ${H - 90} Q ${W / 2 + 70} ${H - 60} ${W / 2 + 60} ${H} Z" fill="#a89a8a" opacity="0.6"/>` + [0, 1, 2].map((i) => `<polygon points="${60 + i * 220 + r() * 40},${H - 40} ${80 + i * 220 + r() * 40},${H - 95} ${100 + i * 220 + r() * 40},${H - 40}" fill="#2f4a3a"/>`).join(''),
  camp: (r, { W, H }) => { let s = ''; for (let i = 0; i < 5; i++) { const x = 30 + i * 125 + r() * 20; s += `<rect x="${x}" y="${H - 80}" width="90" height="34" fill="#cfc6b8"/><rect x="${x}" y="${H - 84}" width="90" height="6" fill="#8d8478"/>`; } s += `<circle cx="${W / 2}" cy="${H - 40}" r="12" fill="#f29b3a"/><circle cx="${W / 2}" cy="${H - 48}" r="7" fill="#ffd36b"/>`; return s; },
  gorge: (r, { W, H }) => `<polygon points="0,0 ${W * 0.35},0 ${W * 0.42},${H} 0,${H}" fill="#3d3a3f"/><polygon points="${W},0 ${W * 0.62},0 ${W * 0.56},${H} ${W},${H}" fill="#35323a"/><polygon points="${W * 0.6},40 ${W * 0.85},28 ${W * 0.9},52 ${W * 0.62},58" fill="#f4f7fa"/>` + Array.from({ length: 6 }, (_, i) => `<rect x="${W * 0.44 + i * 9}" y="${H - 70 + (i % 2) * 6}" width="5" height="18" fill="#3b3b44"/>`).join(''),
  smelter: (r, { W, H }) => `<rect x="${W * 0.55}" y="${H - 150}" width="120" height="104" fill="#3a2f2a"/><rect x="${W * 0.55 + 80}" y="${H - 200}" width="24" height="60" fill="#2b2420"/><circle cx="${W * 0.55 + 92}" cy="${H - 210}" r="16" fill="#666" opacity="0.4"/>` + Array.from({ length: 4 }, (_, i) => `<polygon points="${40 + i * 70},${H - 46} ${70 + i * 70},${H - 80 - r() * 20} ${100 + i * 70},${H - 46}" fill="#1f1d1c"/>`).join(''),
  gallows: (r, { W, H }) => PROPS.town(r, { W, H, win: '#f2c66d' }) + `<rect x="${W / 2 - 60}" y="${H - 80}" width="120" height="10" fill="#6b4a2f"/><rect x="${W / 2 + 40}" y="${H - 170}" width="8" height="100" fill="#6b4a2f"/><rect x="${W / 2 - 10}" y="${H - 170}" width="58" height="8" fill="#6b4a2f"/><line x1="${W / 2}" y1="${H - 162}" x2="${W / 2}" y2="${H - 120}" stroke="#c9b48a" stroke-width="2"/>`,
  roof: (r, { W, H, win }) => { let s = ''; for (let i = 0; i < 5; i++) { const x = i * 140 - 20; s += `<polygon points="${x},${H} ${x + 70},${H - 90 - r() * 30} ${x + 140},${H}" fill="#2b2a33"/><rect x="${x + 90}" y="${H - 120}" width="14" height="40" fill="#3a3530"/>`; } return s + `<line x1="0" y1="${H - 60}" x2="${W}" y2="${H - 80}" stroke="#ddd" stroke-dasharray="4 6" opacity="0.6"/>`; },
  mansion: (r, { W, H, win }) => { let s = `<rect x="${W * 0.2}" y="${H - 150}" width="${W * 0.6}" height="104" fill="#46405a"/><polygon points="${W * 0.18},${H - 150} ${W / 2},${H - 196} ${W * 0.82},${H - 150}" fill="#2c2838"/>`; for (let i = 0; i < 9; i++) for (let j = 0; j < 2; j++) s += `<rect x="${W * 0.23 + i * 38}" y="${H - 136 + j * 40}" width="16" height="24" fill="${win}"/>`; return s; },
  garden: (r, { W, H }) => Array.from({ length: 8 }, (_, i) => `<circle cx="${40 + i * 80}" cy="${H - 60}" r="${18 + r() * 8}" fill="#3e5a46"/><circle cx="${40 + i * 80}" cy="${H - 70}" r="${10}" fill="#f4f7fa" opacity="0.8"/>`).join(''),
  fire: (r, { W, H }) => PROPS.town(r, { W, H, win: '#ffb347' }) + Array.from({ length: 7 }, (_, i) => `<path d="M${80 + i * 80} ${H - 46} q 10 -${40 + r() * 40} 20 0 Z" fill="#ff7a2f" opacity="0.85"/>`).join('') + `<rect width="${W}" height="${H}" fill="#ff6a00" opacity="0.12"/>`,
  office: (r, { W, H }) => `<rect x="${W * 0.1}" y="${H - 100}" width="200" height="16" fill="#3a2a1c"/><rect x="${W * 0.1 + 10}" y="${H - 84}" width="10" height="34" fill="#3a2a1c"/><rect x="${W * 0.1 + 180}" y="${H - 84}" width="10" height="34" fill="#3a2a1c"/><rect x="${W * 0.6}" y="30" width="140" height="90" fill="#e8dcc0" opacity="0.85"/><circle cx="${W * 0.6 + 90}" cy="70" r="14" fill="none" stroke="#b33" stroke-width="3"/><circle cx="${W * 0.1 + 150}" cy="${H - 108}" r="6" fill="#f2c66d"/>`,
  shed: (r, { W, H }) => `<rect x="${W * 0.4}" y="${H - 90}" width="110" height="44" fill="#4a3a28" stroke="#2a2018" stroke-width="3"/><rect x="${W * 0.4}" y="${H - 72}" width="110" height="6" fill="#8a8f96"/>` + Array.from({ length: 6 }, (_, i) => `<rect x="${i * 110 + 10}" y="0" width="6" height="${H}" fill="#00000033"/>`).join('') + `<circle cx="${W * 0.2}" cy="${H - 120}" r="10" fill="#f2c66d"/>`,
  house: (r, { W, H }) => Array.from({ length: 5 }, (_, i) => `<rect x="${30 + i * 26}" y="${40}" width="20" height="120" fill="${['#7a3b2e', '#2e4a7a', '#3b6a3b', '#6a5a2e', '#4a2e6a'][i]}"/>`).join('') + `<rect x="${W * 0.6}" y="${H - 96}" width="70" height="50" fill="#5a3e2a"/><circle cx="${W * 0.6 + 35}" cy="${H - 104}" r="10" fill="#222"/><circle cx="${W * 0.6 + 30}" cy="${H - 106}" r="1.6" fill="#ff0"/><circle cx="${W * 0.6 + 40}" cy="${H - 106}" r="1.6" fill="#ff0"/>`,
  jail: (r, { W, H }) => Array.from({ length: 14 }, (_, i) => `<rect x="${W * 0.3 + i * 18}" y="20" width="5" height="${H - 70}" fill="#202024"/>`).join('') + `<rect x="${W * 0.3}" y="20" width="${18 * 13 + 5}" height="6" fill="#202024"/>`,
  court: (r, { W, H }) => `<rect x="${W * 0.3}" y="${H - 120}" width="${W * 0.4}" height="70" fill="#3a241c"/><rect x="${W * 0.45}" y="40" width="${W * 0.1}" height="60" fill="#d6b24a" opacity="0.6"/>`,
  inn: (r, { W, H }) => `<rect x="${W * 0.7}" y="${H - 140}" width="120" height="94" fill="#2b1d12"/><rect x="${W * 0.7 + 20}" y="${H - 100}" width="80" height="54" fill="#ff8a2f" opacity="0.8"/>` + Array.from({ length: 3 }, (_, i) => `<rect x="${40 + i * 140}" y="${H - 80}" width="100" height="10" fill="#4a3220"/><rect x="${60 + i * 140}" y="${H - 96}" width="10" height="16" fill="#c9b48a"/>`).join(''),
  ballroom: (r, { W, H }) => Array.from({ length: 3 }, (_, i) => `<g transform="translate(${120 + i * 200},40)"><line x1="0" y1="-40" x2="0" y2="0" stroke="#d6b24a"/><circle r="18" fill="#f7e2a0" opacity="0.8"/>${Array.from({ length: 6 }, (_, k) => `<circle cx="${Math.cos(k) * 20}" cy="${10 + Math.sin(k) * 6}" r="3" fill="#fff"/>`).join('')}</g>`).join('') + Array.from({ length: 10 }, (_, i) => `<ellipse cx="${40 + i * 62}" cy="${H - 70}" rx="10" ry="24" fill="${['#8a2e4a', '#2e4a8a', '#4a8a2e', '#8a6a2e'][i % 4]}"/><circle cx="${40 + i * 62}" cy="${H - 100}" r="8" fill="#e0c9a6"/><rect x="${32 + i * 62}" y="${H - 104}" width="16" height="5" fill="#222"/>`).join(''),
  vault: (r, { W, H }) => `<circle cx="${W * 0.7}" cy="${H / 2}" r="70" fill="#4a4e57" stroke="#2a2d33" stroke-width="8"/><circle cx="${W * 0.7}" cy="${H / 2}" r="16" fill="#c9a24a"/><g transform="translate(${W * 0.28},${H - 50})"><rect x="-22" y="-120" width="44" height="70" rx="8" fill="#b8892f"/><circle cx="-9" cy="-100" r="5" fill="#9ff"/><circle cx="9" cy="-100" r="5" fill="#9ff"/><rect x="-30" y="-50" width="60" height="50" fill="#a07a2a"/></g>`
};

// Campaign map: chapters as stops on a winding road.
export function campaignMapSVG(chapters) {
  const W = 640, H = 220; const n = chapters.length;
  const pts = chapters.map((c, i) => [40 + (i * (W - 80)) / Math.max(1, n - 1), 110 + Math.sin(i * 1.3) * 60]);
  const path = pts.map((p, i) => (i ? 'L' : 'M') + p[0] + ' ' + p[1]).join(' ');
  const nodes = chapters.map((c, i) => {
    const [x, y] = pts[i];
    const col = c.state === 'done' ? 'var(--good)' : c.state === 'now' ? 'var(--accent)' : 'var(--line)';
    return `<g><circle cx="${x}" cy="${y}" r="${c.state === 'now' ? 14 : 10}" fill="${col}"/><text x="${x}" y="${y + 4}" text-anchor="middle" font-size="11" fill="var(--bg)" font-weight="700">${c.n}</text><text x="${x}" y="${y + (i % 2 ? -22 : 30)}" text-anchor="middle" font-size="12" fill="var(--ink)">${esc(c.title)}</text></g>`;
  }).join('');
  return `<svg class="cmap" viewBox="0 0 ${W} ${H}" role="img" aria-label="Campaign map"><path d="${path}" fill="none" stroke="var(--muted)" stroke-width="3" stroke-dasharray="6 6"/>${nodes}</svg>`;
}

export function d20SVG(cls = 'd20') {
  return `<svg class="${cls}" viewBox="0 0 64 64" aria-hidden="true"><polygon points="32,3 59,18 59,46 32,61 5,46 5,18" fill="var(--accent)"/><polygon points="32,12 50,40 14,40" fill="none" stroke="var(--accent-ink)" stroke-width="2"/><text x="32" y="35" font-size="13" text-anchor="middle" font-family="Georgia" font-weight="700" fill="var(--accent-ink)">20</text></svg>`;
}
