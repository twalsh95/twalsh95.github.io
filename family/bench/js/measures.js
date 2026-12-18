/* The measurements Bench keeps, how to take each one, and typical values used to fill gaps.
 * All values in centimetres. kind: circ (around), len (along the body), width (straight across). */

export const GROUPS = [
  ['essentials', 'Essentials'],
  ['upper', 'Upper body'],
  ['arms', 'Arms'],
  ['lower', 'Lower body']
];

/* view: which figure the diagram uses (front or back). */
export const MEASURES = [
  { key: 'height', label: 'Height', group: 'essentials', kind: 'len', view: 'front',
    how: 'Standing straight against a wall, barefoot, from the floor to the top of the head.' },
  { key: 'bust', label: 'Bust / chest', group: 'essentials', kind: 'circ', view: 'front',
    how: 'Around the fullest part of the bust or chest, tape level all the way around the back. Breathe normally.' },
  { key: 'waist', label: 'Waist', group: 'essentials', kind: 'circ', view: 'front',
    how: 'Around the natural waist, the narrowest part of the torso. Tie a string around it and let it settle; it marks the waist for the other measurements.' },
  { key: 'hip', label: 'Hip', group: 'essentials', kind: 'circ', view: 'front',
    how: 'Around the fullest part of the seat, usually 18–23 cm (7–9″) below the waist, feet together.' },

  { key: 'highBust', label: 'High bust', group: 'upper', kind: 'circ', view: 'front',
    how: 'Around the chest just under the arms, above the bust, tape high across the back. Patterns often size from this for a better shoulder fit.' },
  { key: 'underbust', label: 'Underbust', group: 'upper', kind: 'circ', view: 'front',
    how: 'Around the ribcage just under the bust.' },
  { key: 'neck', label: 'Neck', group: 'upper', kind: 'circ', view: 'front',
    how: 'Around the base of the neck, over the bump at the back and just above the collarbones in front.' },
  { key: 'shoulder', label: 'Shoulder width', group: 'upper', kind: 'width', view: 'back',
    how: 'Across the back from one shoulder point to the other. The shoulder point is the bony tip where the arm starts.' },
  { key: 'shoulderLen', label: 'Shoulder length', group: 'upper', kind: 'len', view: 'front',
    how: 'From the side of the neck, along the top of the shoulder, to the shoulder point.' },
  { key: 'acrossBack', label: 'Across back', group: 'upper', kind: 'width', view: 'back',
    how: 'Across the back between the creases where the arms meet the body, about halfway between the neck and the armpits.' },
  { key: 'napeToWaist', label: 'Nape to waist', group: 'upper', kind: 'len', view: 'back',
    how: 'Down the centre back, from the bump at the base of the neck to the waist string. Also called back waist length.' },
  { key: 'frontWaist', label: 'Front waist length', group: 'upper', kind: 'len', view: 'front',
    how: 'From the side of the neck, down over the fullest part of the bust, to the waist string.' },
  { key: 'bustPoint', label: 'Bust point to point', group: 'upper', kind: 'width', view: 'front',
    how: 'Straight across between the two fullest points of the bust (the apexes). Used to place darts.' },

  { key: 'armLen', label: 'Arm length', group: 'arms', kind: 'len', view: 'front',
    how: 'From the shoulder point, over a slightly bent elbow, to the wrist bone.' },
  { key: 'bicep', label: 'Upper arm', group: 'arms', kind: 'circ', view: 'front',
    how: 'Around the fullest part of the upper arm, arm relaxed at the side.' },
  { key: 'wrist', label: 'Wrist', group: 'arms', kind: 'circ', view: 'front',
    how: 'Around the wrist, over the wrist bone.' },

  { key: 'highHip', label: 'High hip', group: 'lower', kind: 'circ', view: 'front',
    how: 'Around the top of the hip bones, about 10 cm (4″) below the waist.' },
  { key: 'rise', label: 'Crotch depth (rise)', group: 'lower', kind: 'len', view: 'front',
    how: 'Sitting straight on a hard chair: from the waist string at the side, straight down to the chair seat.' },
  { key: 'inseam', label: 'Inseam', group: 'lower', kind: 'len', view: 'front',
    how: 'From the crotch down the inside of the leg to the floor (or to where trousers should end).' },
  { key: 'outseam', label: 'Waist to floor', group: 'lower', kind: 'len', view: 'front',
    how: 'From the waist string at the side, straight down the outside of the leg to the floor. Also called outseam.' },
  { key: 'waistToKnee', label: 'Waist to knee', group: 'lower', kind: 'len', view: 'front',
    how: 'From the waist string at the side down to the middle of the knee. Handy for skirt and dress lengths.' },
  { key: 'thigh', label: 'Thigh', group: 'lower', kind: 'circ', view: 'front',
    how: 'Around the fullest part of one thigh, near the crotch.' },
  { key: 'knee', label: 'Knee', group: 'lower', kind: 'circ', view: 'front',
    how: 'Around the knee, leg straight.' },
  { key: 'calf', label: 'Calf', group: 'lower', kind: 'circ', view: 'front',
    how: 'Around the fullest part of the calf.' },
  { key: 'ankle', label: 'Ankle', group: 'lower', kind: 'circ', view: 'front',
    how: 'Around the narrowest part just above the ankle bone.' }
];

export const BY_KEY = Object.fromEntries(MEASURES.map((m) => [m.key, m]));

/* Typical body measurements (cm). Lengths scale with height when filling gaps. */
export const BASES = {
  feminine: {
    label: 'Feminine',
    height: 165, bust: 90, highBust: 84, underbust: 75, waist: 72, highHip: 88, hip: 98, neck: 35,
    shoulder: 39, shoulderLen: 12.5, acrossBack: 35, napeToWaist: 40.5, frontWaist: 44, bustPoint: 18,
    armLen: 59, bicep: 28, wrist: 15.5, rise: 26.5, inseam: 76, outseam: 103, waistToKnee: 58,
    thigh: 56, knee: 37, calf: 35, ankle: 22
  },
  masculine: {
    label: 'Masculine',
    height: 178, bust: 100, highBust: 98, underbust: 90, waist: 86, highHip: 92, hip: 100, neck: 39,
    shoulder: 46, shoulderLen: 15, acrossBack: 42, napeToWaist: 45, frontWaist: 46, bustPoint: 20,
    armLen: 64, bicep: 31, wrist: 17, rise: 27, inseam: 81, outseam: 108, waistToKnee: 60,
    thigh: 57, knee: 39, calf: 38, ankle: 23
  }
};

const LENGTHS = new Set(['shoulderLen', 'napeToWaist', 'frontWaist', 'armLen', 'rise', 'inseam', 'outseam', 'waistToKnee']);

/* Fill a person's measurements from the base. Lengths missing are scaled by height.
 * Returns { m, estimated: [keys filled in] }. */
export function fillBody(values, baseName = 'feminine') {
  const base = BASES[baseName] || BASES.feminine;
  const v = values || {};
  const ok = (k) => typeof v[k] === 'number' && isFinite(v[k]) && v[k] > 0;
  const height = ok('height') ? v.height : base.height;
  const scale = height / base.height;
  // Circumferences scale a little with the bust/hip given, so a missing value stays in proportion.
  const girth = ok('bust') && ok('hip') ? ((v.bust / base.bust) + (v.hip / base.hip)) / 2
    : ok('bust') ? v.bust / base.bust : ok('hip') ? v.hip / base.hip : ok('waist') ? v.waist / base.waist : 1;
  const m = {};
  const estimated = [];
  for (const def of MEASURES) {
    const k = def.key;
    if (ok(k)) { m[k] = v[k]; continue; }
    estimated.push(k);
    if (k === 'height') m[k] = base.height;
    else if (LENGTHS.has(k)) m[k] = base[k] * scale;
    else if (k === 'shoulder' || k === 'acrossBack' || k === 'bustPoint') m[k] = base[k] * Math.sqrt(scale * girth);
    else m[k] = base[k] * girth;
  }
  // Keep the lower body self-consistent: waist-to-floor ≈ inseam + rise when one is missing.
  if (estimated.includes('outseam') && !estimated.includes('inseam')) m.outseam = m.inseam + m.rise + 1;
  if (estimated.includes('inseam') && !estimated.includes('outseam')) m.inseam = m.outseam - m.rise - 1;
  return { m, estimated };
}

/* The newest value of each measurement across a person's dated history. */
export function latest(person) {
  const out = {};
  const hist = (person && person.history) || [];
  for (const entry of [...hist].sort((a, b) => a.date.localeCompare(b.date))) {
    for (const [k, val] of Object.entries(entry.values || {})) if (isFinite(val) && val > 0) out[k] = val;
  }
  return out;
}

/* When each measurement was last taken: { key: 'YYYY-MM-DD' }. */
export function takenOn(person) {
  const out = {};
  for (const entry of [...((person && person.history) || [])].sort((a, b) => a.date.localeCompare(b.date))) {
    for (const [k, val] of Object.entries(entry.values || {})) if (isFinite(val) && val > 0) out[k] = entry.date;
  }
  return out;
}

/* Values from the entry before the latest one for each key, to show what changed. */
export function previous(person) {
  const out = {};
  const seen = {};
  const hist = [...((person && person.history) || [])].sort((a, b) => b.date.localeCompare(a.date));
  for (const entry of hist) {
    for (const [k, val] of Object.entries(entry.values || {})) {
      if (!(isFinite(val) && val > 0)) continue;
      seen[k] = (seen[k] || 0) + 1;
      if (seen[k] === 2) out[k] = val;
    }
  }
  return out;
}
