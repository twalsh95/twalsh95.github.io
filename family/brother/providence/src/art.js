// Original noir art, drawn as SVG. Icons are drawn in a 40x40 box centered on 0,0.

export const RES_COLOR = {
  union: '#8c4a37',   // brick and grit
  util: '#47606f',    // steel and wire
  ties: '#6b2b40',    // wine and velvet
  power: '#8a7230',   // brass
  police: '#2e4372',  // blue uniform
  plaza: '#3b3b3e',   // asphalt
};
export const CREAM = '#efe6d2';
export const INK = '#15151a';

// Resource icons (stroke-based, cream on dark).
export const ICONS = {
  // Hard hat
  union: `<g fill="none" stroke-linecap="round" stroke-linejoin="round">
    <path d="M-13 5 C-13 -9 13 -9 13 5" stroke-width="3"/>
    <path d="M-18 5 H18 V9 H-18 Z" stroke-width="2.6"/>
    <path d="M-3 -8 V5 M3 -8 V5" stroke-width="2"/>
  </g>`,
  // Utility pole with wires
  util: `<g fill="none" stroke-linecap="round">
    <path d="M0 -17 V17" stroke-width="3"/>
    <path d="M-12 -11 H12 M-9 -4 H9" stroke-width="2.6"/>
    <circle cx="-11" cy="-14" r="1.8"/><circle cx="11" cy="-14" r="1.8"/><circle cx="0" cy="-14" r="1.8"/>
    <path d="M-19 -6 Q-15 -2 -11 -11 M11 -11 Q15 -2 19 -6" stroke-width="1.4"/>
  </g>`,
  // Fedora
  ties: `<g fill="none" stroke-linejoin="round" stroke-linecap="round">
    <path d="M-10 4 C-11 -6 -8 -12 -3 -11 Q0 -8 3 -11 C8 -12 11 -6 10 4" stroke-width="2.8"/>
    <path d="M-19 5 Q0 13 19 5 Q0 1 -19 5 Z" stroke-width="2.6"/>
    <path d="M-10 0 H10" stroke-width="3.2"/>
  </g>`,
  // Capitol dome
  power: `<g fill="none" stroke-linejoin="round" stroke-linecap="round">
    <path d="M-16 14 H16 M-14 10 H14" stroke-width="2.6"/>
    <path d="M-10 10 V0 M-4 10 V0 M4 10 V0 M10 10 V0" stroke-width="2.2"/>
    <path d="M-13 0 H13" stroke-width="2.6"/>
    <path d="M-10 -1 C-10 -13 10 -13 10 -1" stroke-width="2.6"/>
    <path d="M0 -11 V-18" stroke-width="2"/><circle cx="0" cy="-19" r="1.6"/>
  </g>`,
  // Badge
  police: `<g fill="none" stroke-linejoin="round" stroke-linecap="round">
    <path d="M0 -17 L13 -11 V0 C13 9 7 14 0 17 C-7 14 -13 9 -13 0 V-11 Z" stroke-width="2.6"/>
    <path d="M0 -7 L2.6 -1.6 L8.4 -1 L4 3 L5.3 8.7 L0 5.8 L-5.3 8.7 L-4 3 L-8.4 -1 L-2.6 -1.6 Z" stroke-width="1.8"/>
  </g>`,
  // Kennedy Plaza: bus shelter clock
  plaza: `<g fill="none" stroke-linecap="round" stroke-linejoin="round">
    <path d="M-17 -9 H17 M-15 -9 V13 M15 -9 V13" stroke-width="2.6"/>
    <circle cx="0" cy="2" r="7" stroke-width="2.2"/><path d="M0 -2 V2 L3 4" stroke-width="2"/>
  </g>`,
};

export function icon(name, { x = 0, y = 0, s = 1, color = CREAM } = {}) {
  return `<g transform="translate(${x} ${y}) scale(${s})" stroke="${color}" fill="${color}">${ICONS[name] || ''}</g>`;
}

// A standalone small icon for buttons and hands.
export function resBadge(r, size = 28) {
  return `<svg class="res-badge" viewBox="-22 -22 44 44" width="${size}" height="${size}" aria-hidden="true" focusable="false">
    <rect x="-21" y="-21" width="42" height="42" rx="10" fill="${RES_COLOR[r]}"/>
    ${icon(r, { s: 0.8 })}
  </svg>`;
}

// The Rat
export function ratSVG(x, y, s = 1) {
  return `<g class="rat" transform="translate(${x} ${y}) scale(${s})">
    <ellipse cx="0" cy="3" rx="19" ry="12" fill="#000" opacity=".35"/>
    <path d="M14 4 C26 6 28 16 18 20 C12 22 6 20 2 22" fill="none" stroke="#c9a9a0" stroke-width="2.4" stroke-linecap="round"/>
    <ellipse cx="2" cy="0" rx="15" ry="10" fill="#5a5552" stroke="${INK}" stroke-width="1.6"/>
    <path d="M-10 -4 L-24 1 L-10 6 Z" fill="#5a5552" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>
    <circle cx="-8" cy="-8" r="5" fill="#6d6763" stroke="${INK}" stroke-width="1.4"/>
    <circle cx="-8" cy="-8" r="2.2" fill="#c99"/>
    <circle cx="-16" cy="-1" r="1.6" fill="#ff5a4a"/>
    <circle cx="-24" cy="1" r="1.4" fill="#222"/>
    <path d="M-6 8 l-2 5 M4 9 l1 5" stroke="${INK}" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M-16 -6 C-12 -11 -4 -14 6 -12" fill="none" stroke="#2a2828" stroke-width="3"/>
    <path d="M-17 -6 H7" stroke="#2a2828" stroke-width="1.6"/>
  </g>`;
}

// A Tenement (apartment block) in the player's color.
export function tenementSVG(x, y, color, s = 1) {
  return `<g transform="translate(${x} ${y}) scale(${s})">
    <path d="M-10 11 V-6 L-6 -11 H6 L10 -6 V11 Z" fill="${color}" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M-5 -4 h3 v3 h-3z M2 -4 h3 v3 h-3z M-5 2 h3 v3 h-3z M2 2 h3 v3 h-3z" fill="${INK}" opacity=".75"/>
  </g>`;
}
// A Neighborhood: a cluster of taller buildings.
export function neighborhoodSVG(x, y, color, s = 1) {
  return `<g transform="translate(${x} ${y}) scale(${s})">
    <path d="M-15 12 V-4 H-6 V-14 H3 V-20 H9 V-9 H15 V12 Z" fill="${color}" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M-12 0 h3 v3 h-3z M-12 6 h3 v3 h-3z M-3 -10 h3 v3 h-3z M-3 -3 h3 v3 h-3z M-3 4 h3 v3 h-3z M5 -15 h2 v3 h-2z M10 -5 h2 v3 h-2z M10 2 h2 v3 h-2z" fill="${INK}" opacity=".75"/>
  </g>`;
}
// A Hideout: a black door with a lamp, tucked beside a building.
export function hideoutSVG(x, y, color, s = 1) {
  return `<g transform="translate(${x} ${y}) scale(${s})">
    <circle r="8.5" fill="${INK}" stroke="${color}" stroke-width="2"/>
    <path d="M-3.5 6 V-1 C-3.5 -5 3.5 -5 3.5 -1 V6 Z" fill="${color}"/>
    <circle cx="1.6" cy="2" r=".9" fill="${INK}"/>
  </g>`;
}
// Protection: a shield in the owner's color.
export function shieldSVG(x, y, color, s = 1) {
  return `<g transform="translate(${x} ${y}) scale(${s})">
    <path d="M0 -12 L10 -8 V-1 C10 6 5 10 0 12 C-5 10 -10 6 -10 -1 V-8 Z" fill="${color}" stroke="${INK}" stroke-width="2"/>
    <path d="M-4 0 L-1 3 L5 -4" fill="none" stroke="${INK}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
  </g>`;
}
// A Hit: police tape across the space.
export function hitSVG(x, y) {
  return `<g transform="translate(${x} ${y}) rotate(-18)" class="hit-tape">
    <rect x="-52" y="-7" width="104" height="14" fill="#f2c230" stroke="${INK}" stroke-width="1.5"/>
    <text x="0" y="4.2" text-anchor="middle" font-size="10" font-weight="800" fill="${INK}" font-family="Arial, sans-serif" letter-spacing="1">HIT · HIT · HIT</text>
  </g>`;
}

// Dice face
export function dieSVG(n, size = 34) {
  const P = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
    5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] }[n] || [];
  return `<svg viewBox="-12 -12 24 24" width="${size}" height="${size}" aria-hidden="true" class="die">
    <rect x="-11" y="-11" width="22" height="22" rx="4.5" fill="${CREAM}" stroke="${INK}" stroke-width="1.4"/>
    ${P.map(([a, b]) => `<circle cx="${a * 5.5}" cy="${b * 5.5}" r="2.1" fill="${INK}"/>`).join('')}
  </svg>`;
}

// Title art: rainy skyline with a fedora silhouette and streetlight.
export function titleArt() {
  const rain = Array.from({ length: 46 }, (_, i) => {
    const x = (i * 53) % 400, y = (i * 97) % 220;
    return `<path d="M${x} ${y} l-6 18" />`;
  }).join('');
  return `<svg class="title-art" viewBox="0 0 400 230" role="img" aria-label="A rainy Providence skyline at night, with a man in a fedora under a streetlight">
    <defs>
      <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0c1220"/><stop offset="1" stop-color="#23304a"/></linearGradient>
      <radialGradient id="lamp" cx="0.5" cy="0" r="0.8"><stop offset="0" stop-color="#ffe6a3" stop-opacity=".55"/><stop offset="1" stop-color="#ffe6a3" stop-opacity="0"/></radialGradient>
    </defs>
    <rect width="400" height="230" fill="url(#sky)"/>
    <circle cx="322" cy="44" r="22" fill="#e9e1cc" opacity=".85"/>
    <circle cx="331" cy="38" r="20" fill="#0f1626"/>
    <g fill="#0a0d16">
      <path d="M0 170 V120 H24 V100 H40 V128 H62 V86 H70 V70 H78 V86 H90 V140 H112 V108 H136 V150 H150 V95 H158 V60 H164 V48 H170 V60 H176 V95 H186 V146 H210 V116 H234 V104 H252 V136 H272 V92 C272 70 300 70 300 92 V132 H318 V110 H342 V138 H364 V100 H384 V150 H400 V230 H0 Z"/>
    </g>
    <g fill="#e9b949" opacity=".7">
      <rect x="66" y="96" width="4" height="5"/><rect x="74" y="110" width="4" height="5"/><rect x="164" y="70" width="3" height="5"/>
      <rect x="160" y="100" width="4" height="5"/><rect x="218" y="124" width="4" height="5"/><rect x="282" y="104" width="4" height="5"/>
      <rect x="352" y="148" width="4" height="5"/><rect x="120" y="120" width="4" height="5"/><rect x="370" y="112" width="4" height="5"/>
    </g>
    <rect x="0" y="182" width="400" height="48" fill="#06080d"/>
    <path d="M250 182 L238 230 H330 L300 182 Z" fill="url(#lamp)" opacity=".6"/>
    <g stroke="#1b1f2a" stroke-width="4" fill="none"><path d="M300 182 V96 C300 86 290 84 282 88"/></g>
    <path d="M272 88 h18 l-3 6 h-12 z" fill="#1b1f2a"/>
    <path d="M196 54 L281 94 L290 94 L370 182 L200 182 Z" fill="url(#lamp)" opacity=".5"/>
    <g fill="#05060a">
      <path d="M232 182 V150 C232 138 236 128 244 126 L252 126 C260 128 264 138 264 150 V182 Z"/>
      <circle cx="248" cy="118" r="8"/>
      <path d="M233 113 Q248 117 263 113 Q248 109 233 113 Z"/>
      <path d="M240 112 C240 101 256 101 256 112 Z"/>
      <path d="M262 140 L278 160 L274 163 L260 146 Z"/>
    </g>
    <g stroke="#9fb3d6" stroke-width="1" opacity=".35">${rain}</g>
    <g fill="#e9e1cc" opacity=".08"><ellipse cx="248" cy="196" rx="40" ry="4"/></g>
  </svg>`;
}
