/* Natural Selection Lab: "Make your own scenario".
   A student describes a made-up organism (5-10 traits, 3-5 variants each, each trait given a TYPE),
   picks a habitat and a few settings, and build() turns that into a scenario object with the same
   shape as the built-in ones in scenarios.js. The engine and every screen then treat it like any other.

   How effects are decided: the student never writes + or -. Each trait type has a direction
   (from least to most: thin to thick covering, small to large body...). Habitats and events act on
   trait types, with the same symbols and points as the built-in scenarios. So the results are not
   chosen by the student, and the same choices always give the same scenario. */
(function (root) {
  'use strict';

  var LIMITS = { name: 30, traitsMin: 5, traitsMax: 10, variantsMin: 3, variantsMax: 5 };

  /* Trait types. lo/hi describe the order the student enters variants in. */
  var TYPES = [
    { id: 'cover', name: 'Body covering', what: 'fur, feathers, scales or skin', lo: 'thinnest', hi: 'thickest', note: 'Thick coverings keep warmth in. They are hot and heavy when it\'s warm.' },
    { id: 'size', name: 'Body size', what: 'how big the body is', lo: 'smallest', hi: 'largest', note: 'Big bodies hold heat and win fights, but need more food.' },
    { id: 'color', name: 'Color or pattern', what: 'how light or dark it is', lo: 'lightest', hi: 'darkest', note: 'Colors that match the ground are harder for predators to see.' },
    { id: 'water', name: 'Water saving', what: 'how well the body saves water', lo: 'least saving', hi: 'most saving', note: 'Saving water helps in dry times, but costs energy.' },
    { id: 'speed', name: 'Legs or speed', what: 'how fast it can move', lo: 'slowest', hi: 'fastest', note: 'Speed helps escape danger, but long legs cost energy to grow.' },
    { id: 'senses', name: 'Senses', what: 'hearing, sight or smell', lo: 'dullest', hi: 'keenest', note: 'Keen senses notice danger early, but cost energy.' },
    { id: 'jaws', name: 'Jaws or beak', what: 'how strong the bite is', lo: 'weakest', hi: 'strongest', note: 'Strong jaws or beaks can eat hard food. They cost energy to grow.' },
    { id: 'swim', name: 'Swimming', what: 'how well it swims', lo: 'weakest swimmer', hi: 'strongest swimmer', note: 'Strong swimmers survive floods, but swimming muscles cost energy.' },
    { id: 'grip', name: 'Claws or grip', what: 'how well it climbs, digs or holds on', lo: 'weakest grip', hi: 'strongest grip', note: 'A strong grip helps on ice, in storms and in trees.' },
    { id: 'fat', name: 'Fat reserves', what: 'how much fat it stores', lo: 'least fat', hi: 'most fat', note: 'Fat helps in cold and hungry times. It is a burden in the heat.' },
    { id: 'young', name: 'Number of young', what: 'how many babies it has at a time', lo: 'fewest', hi: 'most', note: 'More babies at a time, but big families go hungry when food is short.' },
    { id: 'looks', name: 'Just for looks', what: 'a trait with no effect on survival', lo: 'first', hi: 'last', note: 'In this model, this trait doesn\'t affect survival.', many: true }
  ];

  /* Event types. e: [type, direction, strength] where direction is hi (most is best), lo (least is best),
     mid (middle is best) or ground (the color that matches this habitat's ground). */
  var EVENTS = {
    drought: { name: 'Drought', births: 0.5, e: [['water', 'hi', 2], ['size', 'lo', 1]],
      warn: 'The rainy season is late, and the ground is cracking.', now: 'Drought. Water and plants are scarce, and fewer babies are born.',
      hint: 'Which bodies need less water and food?', guide: 'Some years bring drought.', act: ['Build rain catchers', 'Small tanks catch rain and keep plants alive. Helps during a drought.'] },
    heat: { name: 'Heat wave', e: [['size', 'lo', 2], ['cover', 'lo', 1], ['fat', 'lo', 1]],
      warn: 'The days are getting hotter and hotter.', now: 'Heat wave. Animals that can\'t shed heat suffer.',
      hint: 'Which bodies lose heat easily?', guide: 'Summers can be very hot.', act: ['Plant shade trees', 'Shade gives animals a cool place to rest. Helps in a heat wave.'] },
    cold: { name: 'Deep cold', e: [['cover', 'hi', 2], ['fat', 'hi', 1], ['size', 'hi', 1]],
      warn: 'The nights are getting colder, and the first hard frost came early.', now: 'Deep cold. Animals that can\'t hold in heat suffer.',
      hint: 'Which bodies hold heat best?', guide: 'Winters can be bitterly cold.', act: ['Build windbreaks', 'Walls of brush block the wind. Helps in deep cold.'] },
    thaw: { name: 'Early thaw', e: [['cover', 'lo', 2], ['color', 'hi', 1]],
      warn: 'The snow is softening weeks early.', now: 'Early thaw. The snow melts, and it\'s warm and muddy.',
      hint: 'Which coverings are too hot when it warms up? Which colors stand out on bare ground?', guide: 'Spring sometimes comes very early.', act: ['Keep melt ponds clear', 'Clear ponds give animals water and a place to cool off. Helps in an early thaw.'] },
    snow: { name: 'Heavy snow', e: [['color', 'lo', 2], ['size', 'hi', 1]],
      warn: 'Gray clouds are piling up in the north.', now: 'Heavy snow covers everything in white.',
      hint: 'Which colors stand out against snow?', guide: 'Some winters bring deep snow.', act: ['Pile brush shelters', 'Brush piles give hiding places in the snow. Helps in heavy snow.'] },
    ice: { name: 'Ice crust', e: [['grip', 'hi', 2], ['size', 'hi', 1]],
      warn: 'Rain is falling on the snow. It may freeze.', now: 'Ice crust. A hard layer of ice covers the food underneath.',
      hint: 'Which animals could break through ice to reach food?', guide: 'Rain on snow can freeze into a hard crust.', act: ['Break up the ice', 'Rangers break the crust in feeding areas. Helps during an ice crust.'] },
    flood: { name: 'Flood', e: [['swim', 'hi', 2], ['grip', 'hi', 1], ['size', 'hi', 1]],
      warn: 'Heavy rain upstream. The water is rising.', now: 'Flood. Water covers the low ground.',
      hint: 'Which animals could get through deep water or hold on to something high?', guide: 'Heavy rains can flood the low ground.', act: ['Restore the floodplain', 'Wetland plants soak up extra water. Helps in a flood.'] },
    tide: { name: 'Saltwater tides', e: [['water', 'hi', 2], ['swim', 'hi', 1]],
      warn: 'The tides are rising higher every week.', now: 'Saltwater tides. Salt water covers the low ground.',
      hint: 'Which bodies can handle salty water?', guide: 'Very high tides can push salt water inland.', act: ['Open a freshwater channel', 'Fresh water washes the salt out. Helps during saltwater tides.'] },
    fire: { name: 'Wildfire', e: [['speed', 'hi', 2], ['color', 'hi', 1]],
      warn: 'It has been dry and windy. Smoke is on the horizon.', now: 'Wildfire. Animals must outrun the flames, and the ground is black with ash.',
      hint: 'Which animals could escape a fire? Which colors hide on burnt ground?', guide: 'Dry, windy seasons can bring fire.', act: ['Clear firebreaks', 'Strips of bare ground stop a fire from spreading. Helps in a wildfire.'] },
    predators: { name: 'Predator boom', e: [['color', 'ground', 2], ['senses', 'hi', 2], ['speed', 'hi', 1]],
      warn: 'More hunters have been seen nearby.', now: 'Predator boom. Hunters are everywhere.',
      hint: 'Which animals could hide, notice danger or get away?', guide: 'Predators hunt here by sight.', act: ['Plant thick cover', 'Thick plants give animals places to hide. Helps in a predator boom.'] },
    hardfood: { name: 'Hard-food years', e: [['jaws', 'hi', 2], ['size', 'hi', 1]],
      warn: 'The soft foods are running out early this year.', now: 'Hard-food years. Only tough nuts, seeds and roots are left.',
      hint: 'Which animals could eat hard food?', guide: 'In some years only hard food is left.', act: ['Plant soft-fruit bushes', 'Bushes with soft fruit give easy food. Helps in hard-food years.'] },
    famine: { name: 'Food shortage', e: [['size', 'lo', 2], ['fat', 'hi', 1], ['young', 'lo', 2]],
      warn: 'The plants look thin this year.', now: 'Food shortage. There isn\'t enough food to go around.',
      hint: 'Which animals need less food, or have stored some? Which families were too big to feed?', guide: 'Some years there isn\'t enough food.', act: ['Set up feeding stations', 'Extra food is put out in winter. Helps in a food shortage.'] },
    storm: { name: 'Big storm', e: [['grip', 'hi', 2], ['size', 'hi', 1], ['cover', 'hi', 1]],
      warn: 'A big storm is building out at sea.', now: 'Big storm. Wind and rain batter the habitat.',
      hint: 'Which animals could hold on and stay warm in wind and rain?', guide: 'Storms can be strong here.', act: ['Plant hedge rows', 'Hedges block the wind. Helps in a big storm.'] }
  };

  /* Habitats. ground: which color matches (lo light, mid, hi dark). climate: warm, cold or mild.
     wet: swimming has no everyday cost. dry: water saving helps every day. */
  var HABITATS = [
    { id: 'desert', name: 'Desert', ground: 'lo', climate: 'warm', dry: true, events: ['drought', 'heat', 'predators', 'fire', 'cold', 'famine'],
      guide: ['A hot, dry place with pale sand and rock.', 'Water is hard to find.'] },
    { id: 'tundra', name: 'Tundra', ground: 'lo', climate: 'cold', events: ['cold', 'thaw', 'ice', 'predators', 'famine', 'snow'],
      guide: ['A cold, treeless place covered in snow much of the year.', 'Summers are short.'] },
    { id: 'wetlands', name: 'Wetlands', ground: 'hi', climate: 'mild', wet: true, events: ['flood', 'drought', 'predators', 'cold', 'famine', 'heat'],
      guide: ['Ponds, swamps and dark mud.', 'Water levels rise and fall.'] },
    { id: 'marsh', name: 'Salt Marsh', ground: 'mid', climate: 'mild', wet: true, events: ['flood', 'tide', 'predators', 'storm', 'heat', 'snow'],
      guide: ['Grassy marsh where a river meets the sea.', 'Tides come in and out every day.'] },
    { id: 'plains', name: 'Plains', ground: 'mid', climate: 'mild', events: ['drought', 'fire', 'predators', 'cold', 'famine', 'storm'],
      guide: ['Wide, open grassland with few places to hide.', 'Weather can change fast.'] },
    { id: 'highlands', name: 'Highlands', ground: 'mid', climate: 'cold', events: ['cold', 'snow', 'ice', 'storm', 'predators', 'famine'],
      guide: ['Rocky hills and mountain meadows.', 'High up, it is cold and windy.'] },
    { id: 'forest', name: 'Forest', ground: 'hi', climate: 'mild', events: ['fire', 'cold', 'predators', 'hardfood', 'storm', 'famine'],
      guide: ['A shady forest with a dark floor of leaves.', 'Food changes with the seasons.'] },
    { id: 'rainforest', name: 'Rainforest', ground: 'hi', climate: 'warm', wet: true, events: ['flood', 'heat', 'predators', 'hardfood', 'storm', 'famine'],
      guide: ['A hot, wet, dark forest.', 'It rains almost every day.'] },
    { id: 'basin', name: 'Tropical Basin', ground: 'mid', climate: 'warm', wet: true, events: ['flood', 'drought', 'heat', 'predators', 'famine', 'tide'],
      guide: ['A hot, low river basin.', 'The wet season floods it; the dry season bakes it.'] }
  ];

  var SETTINGS = {
    length: { short: 12, standard: 20, long: 30 },
    frequency: { rare: 1 / 8, normal: 1 / 5, frequent: 1 / 3.5 },
    intensity: {
      mild: { harsh: -30, strength: 1, duration: 1 },
      moderate: { harsh: -40, strength: 1, duration: 2 },
      severe: { harsh: -45, strength: 1, duration: 2, extra: -5 }
    }
  };
  var LABELS = {
    length: { short: 'Short (12 generations)', standard: 'Standard (20 generations)', long: 'Long (30 generations)' },
    frequency: { rare: 'Rare', normal: 'Normal', frequent: 'Frequent' },
    intensity: { mild: 'Mild', moderate: 'Moderate', severe: 'Severe' }
  };

  function typeById(id) { for (var i = 0; i < TYPES.length; i++) if (TYPES[i].id === id) return TYPES[i]; return null; }
  function habById(id) { for (var i = 0; i < HABITATS.length; i++) if (HABITATS[i].id === id) return HABITATS[i]; return null; }

  var SYM = { '3': '+++', '2': '++', '1': '+', '0': '0', '-1': '-', '-2': '--', '-3': '---' };
  /* Symbols for n variants ordered least -> most. */
  function pattern(dir, strength, n) {
    return Array.from({ length: n }, function (_, i) {
      var p = n === 1 ? 0.5 : i / (n - 1), x;
      if (dir === 'hi') x = strength * (2 * p - 1);
      else if (dir === 'lo') x = strength * (1 - 2 * p);
      else if (dir === 'mid') x = strength * (1 - 2 * Math.abs(2 * p - 1));
      else if (dir === 'cost') x = -strength * p;              // only the most costs
      x = Math.round(x) || 0;
      return SYM[String(Math.max(-3, Math.min(3, x)))];
    });
  }
  function clean(s, max) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, max || LIMITS.name); }

  /* Everyday (normal) effects for a habitat. */
  function normalRow(hab, traits) {
    var s = {}, f = {};
    traits.forEach(function (t) {
      var n = t.variants.length, k = t.type, row = null;
      if (k === 'cover' || k === 'fat') row = hab.climate === 'warm' ? pattern('cost', 1, n) : hab.climate === 'cold' ? pattern('hi', 1, n) : null;
      else if (k === 'water') row = hab.dry ? null : pattern('cost', 1, n);
      else if (k === 'swim') row = hab.wet ? null : pattern('cost', 1, n);
      else if (k === 'speed' || k === 'senses' || k === 'jaws') row = pattern('cost', 1, n);
      else if (k === 'color') row = pattern(hab.ground === 'mid' ? 'mid' : hab.ground, 1, n);
      else if (k === 'young') f[t.id] = t.variants.map(function (_, i) { return +(0.7 + 0.6 * i / (n - 1)).toFixed(2); });
      if (row && row.some(function (x) { return x !== '0'; })) s[t.id] = row;
    });
    var out = { name: 'Normal', s: s };
    if (Object.keys(f).length) out.f = f;
    return out;
  }

  function conditionFor(type, hab, traits, set) {
    var ev = EVENTS[type], s = {};
    ev.e.forEach(function (x) {
      traits.forEach(function (t) {
        if (t.type !== x[0]) return;
        var dir = x[1] === 'ground' ? (hab.ground === 'mid' ? 'mid' : hab.ground) : x[1];
        s[t.id] = pattern(dir, Math.min(3, x[2] * set.strength), t.variants.length);
      });
    });
    var c = { name: ev.name, harsh: set.harsh + (set.extra || 0), s: s };
    if (ev.births != null) c.births = ev.births;
    return c;
  }

  /* Check a spec. Returns a list of problems in plain words (empty = OK). */
  function validate(spec) {
    var errs = [];
    if (!spec || typeof spec !== 'object') return ['Nothing to check yet.'];
    if (!clean(spec.name)) errs.push('Give your organism a name.');
    var traits = Array.isArray(spec.traits) ? spec.traits : [];
    if (traits.length < LIMITS.traitsMin || traits.length > LIMITS.traitsMax) errs.push('Give it ' + LIMITS.traitsMin + ' to ' + LIMITS.traitsMax + ' traits (it has ' + traits.length + ').');
    var names = {}, types = {};
    traits.forEach(function (t, i) {
      var label = clean(t.name) || 'Trait ' + (i + 1);
      if (!clean(t.name)) errs.push('Trait ' + (i + 1) + ' needs a name.');
      else if (names[label.toLowerCase()]) errs.push('Two traits are called "' + label + '". Give each one its own name.');
      names[label.toLowerCase()] = true;
      var ty = typeById(t.type);
      if (!ty) errs.push(label + ': choose what type of trait it is.');
      else if (!ty.many && types[ty.id]) errs.push(label + ': only one trait can be "' + ty.name + '". Pick another type, or "Just for looks".');
      if (ty) types[ty.id] = true;
      var vs = Array.isArray(t.variants) ? t.variants.map(function (v) { return clean(v); }) : [];
      if (vs.length < LIMITS.variantsMin || vs.length > LIMITS.variantsMax) errs.push(label + ': give it ' + LIMITS.variantsMin + ' to ' + LIMITS.variantsMax + ' variants.');
      if (vs.some(function (v) { return !v; })) errs.push(label + ': one of its variants has no name.');
      var seen = {};
      vs.forEach(function (v) { if (v && seen[v.toLowerCase()]) errs.push(label + ': two variants are both called "' + v + '".'); seen[v.toLowerCase()] = true; });
    });
    if (!habById(spec.habitat)) errs.push('Choose a habitat.');
    ['length', 'frequency', 'intensity'].forEach(function (k) { if (!SETTINGS[k][spec[k]]) errs.push('Choose the ' + k + ' setting.'); });
    return errs;
  }

  /* Which of the habitat's dangers each trait type responds to (shown in the builder, no directions). */
  function coverage(spec) {
    var hab = habById(spec.habitat); if (!hab) return [];
    var have = {};
    (spec.traits || []).forEach(function (t) { if (t.type && t.type !== 'looks') have[t.type] = clean(t.name) || typeById(t.type).name; });
    return hab.events.map(function (id) {
      var ev = EVENTS[id];
      return { id: id, name: ev.name, traits: ev.e.map(function (x) { return have[x[0]]; }).filter(Boolean) };
    });
  }

  /* A simple hash so the same spec always gets the same event order. */
  function hash(str) { var h = 2166136261; for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

  /* Build a scenario object from a valid spec. common: shared settings from the built-in scenarios. */
  function build(spec, common, id) {
    var hab = habById(spec.habitat), set = SETTINGS.intensity[spec.intensity];
    var steps = SETTINGS.length[spec.length];
    var org = clean(spec.name), orgs = clean(spec.plural) || (/(s|x|z|ch|sh)$/i.test(org) ? org + 'es' : org + 's');
    var traits = spec.traits.map(function (t, i) {
      var ty = typeById(t.type);
      return { id: 't' + i, name: clean(t.name), type: ty.id, variants: t.variants.map(function (v) { return clean(v); }),
        note: ty.note, typeName: ty.name };
    });
    var conditions = { normal: normalRow(hab, traits) };
    var crowdS = {};
    traits.forEach(function (t) {
      if (t.type === 'size') crowdS[t.id] = pattern('cost', 1, t.variants.length);
      if (t.type === 'young') crowdS[t.id] = pattern('cost', 1, t.variants.length);
    });
    conditions.crowded = { name: 'Crowded', text: 'Too many ' + orgs + ' for the food in the ' + hab.name.toLowerCase() + '. Big bodies and big families need the most.', s: crowdS };

    // events: count from frequency, evenly spaced windows, types cycled from the habitat's list
    var count = Math.max(2, Math.round(steps * SETTINGS.frequency[spec.frequency]));
    var pool = hab.events.slice(), rot = hash(org + '|' + spec.habitat) % pool.length;
    pool = pool.slice(rot).concat(pool.slice(0, rot));
    var slot = Math.floor((steps - 2) / count), events = [];
    for (var i = 0; i < count; i++) {
      var type = pool[i % pool.length], ev = EVENTS[type];
      var dur = Math.min(set.duration, Math.max(1, slot - 1));
      var lo = 2 + i * slot, hi = Math.max(lo, Math.min(lo + slot - dur - 1, steps - dur + 1));
      conditions[type] = conditions[type] || conditionFor(type, hab, traits, set);
      events.push({ id: type + (i >= pool.length ? '-' + i : ''), cond: type, window: [lo, hi], duration: dur, warning: dur > 1 ? 2 : 1,
        title: ev.name, warn: ev.warn, now: ev.now, hint: ev.hint });
    }
    var used = events.map(function (e) { return e.cond; }).filter(function (c, j, a) { return a.indexOf(c) === j; });
    var sc = {};
    for (var k in common) sc[k] = common[k];
    var guide = hab.guide.concat(used.map(function (c) { return EVENTS[c].guide; }));
    Object.assign(sc, {
      id: id || 'custom', custom: true, spec: spec,
      title: orgs.charAt(0).toUpperCase() + orgs.slice(1) + ' of the ' + hab.name,
      subtitle: 'Your own scenario · ' + hab.name + ' · ' + LABELS.intensity[spec.intensity] + ', ' + LABELS.frequency[spec.frequency].toLowerCase() + ' events',
      organism: org, organisms: orgs, place: 'the ' + hab.name.toLowerCase(),
      stepName: 'Generation', stepPlural: 'generations', steps: steps, base: 72, brood: 3, maxAge: 2,
      accuracy: 'A made-up organism in a made-up place. It follows the same rules as the other scenarios. How each trait matters comes from the trait types you chose, not from you.',
      intro: 'Your ' + orgs + ' live in the ' + hab.name.toLowerCase() + '. You designed them. Now the environment decides who survives.',
      guide: guide, realFacts: null, tips: null, traits: traits, conditions: conditions, events: events,
      game: { habitat: used.slice(0, 4).map(function (c) { return { id: 'prep-' + c, name: EVENTS[c].act[0], cost: 3, gens: 4, when: c, harsh: 15, text: EVENTS[c].act[1] }; })
        .concat([{ id: 'food', name: 'Plant more food plants', cost: 2, gens: 3, births: 1.3, text: 'More food means more babies per pair.', side: 'More babies means the population gets crowded sooner.' }]) }
    });
    return sc;
  }

  /* A ready-made example for "Fill in an example". */
  function example() {
    return { name: 'glimmerbug', plural: 'glimmerbugs', habitat: 'marsh', length: 'standard', frequency: 'normal', intensity: 'moderate',
      traits: [
        { name: 'Shell thickness', type: 'cover', variants: ['paper-thin', 'thin', 'medium', 'thick'] },
        { name: 'Body size', type: 'size', variants: ['tiny', 'small', 'medium', 'large', 'huge'] },
        { name: 'Shell color', type: 'color', variants: ['cream', 'tan', 'brown', 'black'] },
        { name: 'Paddle feet', type: 'swim', variants: ['no', 'small', 'large'] },
        { name: 'Antennae', type: 'senses', variants: ['short', 'medium', 'long'] },
        { name: 'Glow spots', type: 'looks', variants: ['no', 'a few', 'many'] }
      ] };
  }
  function blank() {
    return { name: '', plural: '', habitat: '', length: 'standard', frequency: 'normal', intensity: 'moderate',
      traits: [0, 1, 2, 3, 4].map(function () { return { name: '', type: '', variants: ['', '', ''] }; }) };
  }

  var api = { LIMITS: LIMITS, TYPES: TYPES, EVENTS: EVENTS, HABITATS: HABITATS, SETTINGS: SETTINGS, LABELS: LABELS,
    typeById: typeById, habById: habById, pattern: pattern, validate: validate, coverage: coverage, build: build, example: example, blank: blank };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.NS_CUSTOM = api;
})(this);
