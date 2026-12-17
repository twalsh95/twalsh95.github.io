/* Natural Selection Lab: "Make your own scenario".
   A student names a made-up organism, picks 5-10 traits from the TRAIT LIBRARY below, chooses how each trait is
   inherited (dominant/recessive order, incomplete dominance or codominance), picks a habitat and a few settings.
   build() turns that into a scenario object with the same shape as the built-in ones in scenarios.js, so the
   engine and every screen treat it like any other.

   How effects are decided: the student never writes + or -. Each library trait carries rules for what helps
   or hurts it, everyday and in each kind of event, using the same symbols and points as the built-in scenarios.
   Variants are always listed from least to most (thin to thick, light to dark), and a rule says which end helps:
     [when, dir, strength]
       when: 'always' | 'warm' | 'notwarm' | 'notcold' | 'dry' | 'notdry' | 'wet' | 'notwet'   (everyday; 'notwarm' = mild or cold climate)
             'crowded'                                                                                  (crowding)
             an event id from EVENTS                                                                    (events)
       dir:  'hi' most is best · 'lo' least is best · 'mid' middle is best · 'cost' only the most is costly
             'ground' the color that matches this habitat's ground · 'cover' patterns win in dappled habitats
             'fert' (with 'always') more babies per pair
   The same choices always give the same scenario. */
(function (root) {
  'use strict';
  var E = typeof module !== 'undefined' && module.exports ? require('./engine.js') : root.NSEngine;

  var LIMITS = { name: 30, traitsMin: 5, traitsMax: 10 };

  var CATS = [
    { id: 'body', name: 'Body' }, { id: 'color', name: 'Color and pattern' }, { id: 'move', name: 'Moving' },
    { id: 'senses', name: 'Senses' }, { id: 'food', name: 'Eating' }, { id: 'survive', name: 'Survival skills' },
    { id: 'family', name: 'Babies and timing' }, { id: 'looks', name: 'Just for looks (no effect on survival)' }
  ];

  /* Real-life inheritance. Traits not listed here are controlled by many genes in real animals (poly): the lab models
     them as one gene with incomplete dominance, and says so. Listed traits follow a known single-gene pattern. */
  var REAL = {
    coat: { mode: 'series', order: [2, 1, 0], real: 'In many mammals, darker fur from the MC1R gene is dominant. Real pocket mice and many other rodents work this way.' },
    coat5: { poly: true, real: 'Many genes add up to make coat shade, the way human skin color works, so the shades blend.' },
    wingcolor: { mode: 'series', order: [2, 1, 0], real: 'Real peppered moths work this way: dark (carbonaria) is dominant over speckled (insularia), which is dominant over pale (typica).' },
    roan: { mode: 'codominant', real: 'A real example of codominance: roan cattle and horses have red hairs and white hairs mixed together.' },
    scales: { mode: 'codominant', real: 'A real example of codominance: Erminette chickens with one black and one white allele have black and white feathers mixed in a checkered pattern.' },
    crest: { mode: 'incomplete', real: 'In real chickens, the crest gene shows incomplete dominance: one copy gives a small crest, two copies a large one.' },
    eyecolor: { mode: 'series', order: [0, 1, 2], real: 'Real eye color depends on several genes. This is the classic simple model, where brown is dominant over green and green over blue.' },
    markings: { mode: 'codominant', real: 'Made up, but it works like human ABO blood types: A and B are codominant (AB shows both), and O is recessive.' },
    tailtip: { mode: 'codominant', real: 'Made up, modeled on codominant traits like roan coats.' },
    glow: { mode: 'incomplete', real: 'Made up for this lab.' }
  };

  /* The trait library. in: which built-in scenarios use this trait. group: only one trait per group. */
  function T(id, name, cat, variants, o) {
    var t = { id: id, name: name, cat: cat, variants: variants, mode: o.mode || (variants.length === 3 || variants.length === 5 ? 'incomplete' : 'series'),
      order: o.order || null, codom: !!o.codom, group: o.group || id, note: o.note, rules: o.rules || [], noun: o.noun || null, in: o.in || null,
      poly: REAL[id] ? !!REAL[id].poly : true, real: REAL[id] && REAL[id].real || null };
    if (REAL[id] && REAL[id].mode) { t.mode = REAL[id].mode; t.order = REAL[id].order || null; }
    else if (t.poly) { t.mode = 'incomplete'; t.order = null; }   // many genes: modeled as blending alleles
    return t;
  }
  var COLOR_RULES = [['always', 'ground', 1], ['predators', 'ground', 2], ['snow', 'lo', 2], ['fire', 'hi', 1], ['thaw', 'hi', 1]];
  var SIZE_RULES = [['crowded', 'cost', 1], ['heat', 'lo', 2], ['drought', 'lo', 1], ['famine', 'lo', 2], ['cold', 'hi', 1], ['snow', 'hi', 1], ['ice', 'hi', 1],
    ['flood', 'hi', 1], ['storm', 'hi', 1], ['hardfood', 'hi', 1]];
  var LIBRARY = [
    // body
    T('size', 'Body size', 'body', ['small', 'medium', 'large'], { group: 'size', in: 'every scenario', rules: SIZE_RULES,
      note: 'Big bodies hold heat and win fights, but need more food and water.' }),
    T('size5', 'Body size (5 sizes)', 'body', ['tiny', 'small', 'medium', 'large', 'huge'], { group: 'size', rules: SIZE_RULES,
      note: 'Like body size, with more steps in between.' }),
    T('fur', 'Fur thickness', 'body', ['thin', 'medium', 'thick'], { noun: 'fur', group: 'covering', in: 'Tundra', rules: [['warm', 'cost', 1], ['cold', 'hi', 2], ['notwarm', 'hi', 1], ['heat', 'lo', 2], ['thaw', 'lo', 2], ['storm', 'hi', 1]],
      note: 'Thick fur keeps heat in, and can overheat an animal when it\'s warm.' }),
    T('feathers', 'Feather fluffiness', 'body', ['sleek', 'fluffy', 'very fluffy'], { noun: 'feathers', group: 'covering', rules: [['warm', 'cost', 1], ['cold', 'hi', 2], ['notwarm', 'hi', 1], ['heat', 'lo', 2], ['flood', 'lo', 1], ['storm', 'hi', 1]],
      note: 'Fluffy feathers trap warm air. They get waterlogged in floods.' }),
    T('fat', 'Fat reserves', 'body', ['low', 'medium', 'high'], { in: 'Tundra', rules: [['warm', 'cost', 1], ['cold', 'hi', 1], ['famine', 'hi', 2], ['heat', 'lo', 1], ['predators', 'lo', 1], ['disease', 'hi', 1]],
      note: 'Fat gets an animal through cold, hungry and sick times, but makes it slower and hotter.' }),
    T('ears', 'Ear size', 'body', ['small', 'medium', 'large'], { noun: 'ears', rules: [['warm', 'hi', 1], ['cold', 'lo', 2], ['notwarm', 'lo', 1], ['heat', 'hi', 2], ['predators', 'hi', 1]],
      note: 'Big ears give off body heat and hear well. In the cold they lose too much heat.' }),
    T('tail', 'Tail length', 'body', ['short', 'medium', 'long'], { noun: 'tail', in: 'Finches', rules: [['cold', 'lo', 1], ['storm', 'hi', 1], ['predators', 'lo', 1]],
      note: 'A long tail helps with balance, but can freeze or be grabbed.' }),
    T('shell', 'Shell or armor', 'body', ['thin', 'medium', 'thick'], { group: 'armor', rules: [['always', 'cost', 1], ['predators', 'hi', 2], ['storm', 'hi', 1], ['flood', 'lo', 1], ['fire', 'lo', 1]],
      note: 'Armor stops bites, but it is heavy and slow to grow.' }),
    T('neck', 'Neck length', 'body', ['short', 'medium', 'long'], { noun: 'neck', rules: [['always', 'cost', 1], ['famine', 'hi', 2], ['drought', 'hi', 1], ['cold', 'lo', 1]],
      note: 'A long neck reaches food others can\'t, but loses heat and costs energy.' }),
    T('shape', 'Body shape', 'body', ['slender', 'average', 'stocky'], { rules: [['warm', 'cost', 1], ['notwarm', 'hi', 1], ['heat', 'lo', 2], ['cold', 'hi', 2]],
      note: 'Slender bodies lose heat fast. Stocky bodies keep it.' }),
    // color and pattern
    T('coat', 'Coat color', 'color', ['pale', 'tan', 'dark'], { group: 'color', mode: 'series', order: [2, 1, 0], codom: false, noun: 'coat', in: 'Tundra, Desert, Salt Marsh', rules: COLOR_RULES,
      note: 'Colors that match the ground are harder for predators to see.' }),
    T('coat5', 'Coat color (5 shades)', 'color', ['white', 'cream', 'tan', 'brown', 'black'], { group: 'color', mode: 'series', order: [4, 3, 2, 1, 0], noun: 'coat', rules: COLOR_RULES,
      note: 'Like coat color, with more shades. Colors that match the ground are harder to see.' }),
    T('wingcolor', 'Wing color', 'color', ['pale', 'speckled', 'dark'], { group: 'color', mode: 'series', order: [2, 1, 0], noun: 'wings', in: 'Peppered Moth', rules: COLOR_RULES,
      note: 'Wings that match the background are harder for birds to spot.' }),
    T('roan', 'Roan coat', 'color', ['white', 'roan', 'red'], { group: 'color', mode: 'codominant', codom: true, noun: 'coat', rules: COLOR_RULES,
      note: 'Roan animals have red hairs and white hairs mixed together. Colors that match the ground hide best.' }),
    T('scales', 'Scale color', 'color', ['white', 'checkered', 'black'], { group: 'color', mode: 'codominant', codom: true, noun: 'scales', rules: COLOR_RULES,
      note: 'Checkered animals have some black scales and some white ones. Colors that match the ground hide best.' }),
    T('spots', 'Spottiness', 'color', ['plain', 'lightly spotted', 'heavily spotted'], { rules: [['always', 'cover', 1], ['predators', 'cover', 2]],
      note: 'Spots blend in with shadows and leaves. On open ground, plain coats hide better.' }),
    T('stripes', 'Stripes', 'color', ['no', 'faint', 'bold'], { rules: [['always', 'cover', 1], ['predators', 'cover', 2], ['fire', 'lo', 1]],
      note: 'Stripes hide an animal in tall grass and leaves, but not on open ground.' }),
    T('belly', 'Countershading', 'color', ['none', 'slight', 'strong'], { noun: 'countershading', rules: [['always', 'cost', 1], ['predators', 'hi', 2]],
      note: 'A dark back and pale belly make a body look flat. It takes energy to make both pigments.' }),
    // moving
    T('legs', 'Leg length', 'move', ['short', 'medium', 'long'], { noun: 'legs', in: 'Finches', rules: [['always', 'cost', 1], ['fire', 'hi', 2], ['predators', 'hi', 1], ['snow', 'hi', 1]],
      note: 'Long legs run fast and wade through snow, but cost energy to build.' }),
    T('hindlegs', 'Hind leg length', 'move', ['short', 'medium', 'long'], { noun: 'hind legs', in: 'Desert', rules: [['always', 'cost', 1], ['predators', 'hi', 2], ['fire', 'hi', 1]],
      note: 'Long hind legs leap away from danger, but cost energy to build.' }),
    T('wings', 'Wing length', 'move', ['short', 'medium', 'long'], { noun: 'wings', in: 'Finches, Peppered Moth', rules: [['storm', 'lo', 2], ['fire', 'hi', 1], ['flood', 'hi', 1], ['always', 'cost', 1]],
      note: 'Long wings fly farther, away from fire and floods, but storms blow them around.' }),
    T('swim', 'Swimming ability', 'move', ['weak', 'moderate', 'strong'], { noun: 'swimming', in: 'Salt Marsh', rules: [['notwet', 'cost', 1], ['flood', 'hi', 2], ['tide', 'hi', 1]],
      note: 'Strong swimmers survive floods. Away from water, the muscle is wasted energy.' }),
    T('webbed', 'Foot webbing', 'move', ['no', 'partial', 'full'], { rules: [['notwet', 'cost', 1], ['flood', 'hi', 2], ['tide', 'hi', 1], ['predators', 'lo', 1]],
      note: 'Webbed feet paddle well, but are clumsy on land.' }),
    T('climb', 'Climbing ability', 'move', ['poor', 'fair', 'good'], { noun: 'climbing', in: 'Salt Marsh', rules: [['flood', 'hi', 2], ['famine', 'hi', 1], ['predators', 'lo', 1], ['always', 'cost', 1]],
      note: 'Good climbers escape high water and reach high food, where hawks can see them.' }),
    T('claws', 'Claw size', 'move', ['small', 'medium', 'large'], { noun: 'claws', in: 'Tundra', rules: [['always', 'cost', 1], ['ice', 'hi', 2], ['hardfood', 'hi', 1], ['storm', 'hi', 1]],
      note: 'Big claws dig through ice and hard ground, but take energy to grow.' }),
    T('grip', 'Foot grip', 'move', ['smooth', 'ridged', 'sticky'], { noun: 'grip', rules: [['always', 'cost', 1], ['ice', 'hi', 2], ['storm', 'hi', 2], ['flood', 'hi', 1]],
      note: 'Grippy feet hold on in wind, water and ice. Growing them takes energy.' }),
    T('stamina', 'Stamina', 'move', ['low', 'medium', 'high'], { rules: [['always', 'cost', 1], ['fire', 'hi', 2], ['predators', 'hi', 1], ['famine', 'lo', 1]],
      note: 'Stamina helps an animal keep running, but its muscles need a lot of food.' }),
    T('dig', 'Digging skill', 'move', ['poor', 'fair', 'good'], { noun: 'digging', rules: [['always', 'cost', 1], ['fire', 'hi', 2], ['heat', 'hi', 1], ['cold', 'hi', 1], ['flood', 'lo', 2]],
      note: 'Burrows shelter animals from fire, heat and cold. They flood when water rises.' }),
    // senses
    T('hearing', 'Hearing', 'senses', ['dull', 'average', 'keen'], { in: 'Peppered Moth, Desert', rules: [['always', 'cost', 1], ['predators', 'hi', 2]],
      note: 'Keen ears hear hunters coming, but jumping at every sound costs feeding time.' }),
    T('eyes', 'Eyesight', 'senses', ['poor', 'average', 'sharp'], { noun: 'eyesight', rules: [['always', 'cost', 1], ['predators', 'hi', 1], ['famine', 'hi', 1]],
      note: 'Sharp eyes spot danger and food. Big eyes cost energy.' }),
    T('night', 'Night vision', 'senses', ['poor', 'average', 'excellent'], { rules: [['always', 'cost', 1], ['heat', 'hi', 2], ['predators', 'hi', 1]],
      note: 'Seeing in the dark lets an animal stay active in the cool of the night.' }),
    T('smell', 'Sense of smell', 'senses', ['weak', 'average', 'strong'], { rules: [['always', 'cost', 1], ['famine', 'hi', 2], ['hardfood', 'hi', 1], ['predators', 'hi', 1]],
      note: 'A strong nose finds hidden food and smells hunters coming.' }),
    T('whiskers', 'Whisker length', 'senses', ['short', 'medium', 'long'], { noun: 'whiskers', rules: [['always', 'cost', 1], ['predators', 'hi', 1], ['flood', 'hi', 1], ['famine', 'hi', 1]],
      note: 'Long whiskers feel their way in the dark and in muddy water.' }),
    // eating
    T('beak', 'Beak depth', 'food', ['shallow', 'medium', 'deep'], { noun: 'beak', group: 'mouth', in: 'Finches', rules: [['always', 'lo', 1], ['hardfood', 'hi', 3], ['drought', 'hi', 2]],
      note: 'Deep beaks crack big, hard seeds. Shallow beaks handle small seeds quickly.' }),
    T('jaws', 'Jaw strength', 'food', ['weak', 'medium', 'strong'], { noun: 'jaws', group: 'mouth', rules: [['always', 'cost', 1], ['hardfood', 'hi', 2], ['famine', 'hi', 1]],
      note: 'Strong jaws chew tough food. Big jaw muscles need energy.' }),
    T('tongue', 'Tongue length', 'food', ['short', 'medium', 'long'], { noun: 'tongue', rules: [['always', 'cost', 1], ['drought', 'hi', 2], ['famine', 'hi', 1]],
      note: 'A long tongue reaches nectar and water deep inside plants.' }),
    T('gut', 'Digestion of tough plants', 'food', ['poor', 'fair', 'good'], { noun: 'digestion', rules: [['always', 'cost', 1], ['famine', 'hi', 2], ['drought', 'hi', 1], ['hardfood', 'hi', 1]],
      note: 'A long gut gets food from tough plants, but it is heavy to carry.' }),
    T('metab', 'Metabolism', 'food', ['slow', 'medium', 'fast'], { rules: [['crowded', 'cost', 1], ['famine', 'lo', 2], ['drought', 'lo', 1], ['heat', 'lo', 1], ['cold', 'hi', 2], ['notwarm', 'hi', 1], ['disease', 'hi', 1]],
      note: 'A fast metabolism makes body heat and fights fevers, but burns through food.' }),
    // survival skills
    T('kidney', 'Water-saving kidneys', 'survive', ['low', 'medium', 'high'], { noun: 'water saving', in: 'Desert', rules: [['notdry', 'cost', 1], ['dry', 'hi', 1], ['drought', 'hi', 2], ['heat', 'hi', 1]],
      note: 'Kidneys that save water help in dry times, but cost energy.' }),
    T('salt', 'Salt tolerance', 'survive', ['low', 'medium', 'high'], { in: 'Salt Marsh', rules: [['always', 'cost', 1], ['tide', 'hi', 3], ['drought', 'hi', 1]],
      note: 'Some kidneys can handle salty water. That costs energy when fresh water is around.' }),
    T('heattol', 'Heat tolerance', 'survive', ['low', 'medium', 'high'], { rules: [['notwarm', 'cost', 1], ['warm', 'hi', 1], ['heat', 'hi', 2], ['fire', 'hi', 1]],
      note: 'Heat-proof bodies keep working when it\'s hot. Making heat-shield proteins costs energy.' }),
    T('immune', 'Disease resistance', 'survive', ['weak', 'average', 'strong'], { rules: [['always', 'cost', 1], ['disease', 'hi', 3]],
      note: 'A strong immune system fights off sickness, but it uses energy all the time.' }),
    T('toxin', 'Bad taste', 'survive', ['none', 'mild', 'strong'], { noun: 'bad taste', rules: [['always', 'cost', 1], ['predators', 'hi', 2], ['famine', 'lo', 1]],
      note: 'Predators learn to avoid bad-tasting prey. Making the chemicals costs food.' }),
    T('spines', 'Spines', 'survive', ['no', 'short', 'long'], { noun: 'spines', group: 'armor', rules: [['always', 'cost', 1], ['predators', 'hi', 2], ['flood', 'lo', 1]],
      note: 'Spines keep hunters away, but they are heavy and catch on things.' }),
    T('hibernate', 'Winter sleep', 'survive', ['no', 'short', 'long'], { noun: 'winter sleep', rules: [['warm', 'cost', 1], ['cold', 'hi', 2], ['snow', 'hi', 1], ['famine', 'hi', 1]],
      note: 'Sleeping through winter saves food, but sleepers lose time for feeding and finding mates.' }),
    T('bold', 'Boldness', 'survive', ['shy', 'average', 'bold'], { rules: [['predators', 'lo', 2], ['famine', 'hi', 2], ['disease', 'lo', 1]],
      note: 'Bold animals find more food. Shy ones hide from hunters and meet fewer sick animals.' }),
    T('active', 'Active time', 'survive', ['daytime', 'dusk', 'nighttime'], { rules: [['heat', 'hi', 2], ['warm', 'hi', 1], ['cold', 'lo', 1], ['notwarm', 'lo', 1]],
      note: 'Night animals avoid the heat. In the cold, the night is the worst time to be out.' }),
    T('nest', 'Nest height', 'survive', ['low', 'medium', 'high'], { noun: 'nests', rules: [['flood', 'hi', 2], ['tide', 'hi', 1], ['storm', 'lo', 2], ['always', 'cost', 1]],
      note: 'High nests stay dry in floods. Storms knock them down.' }),
    // babies and timing
    T('litter', 'Litter size', 'family', ['small', 'medium', 'large'], { in: 'Tundra', rules: [['always', 'fert', 1], ['crowded', 'cost', 1], ['famine', 'lo', 2], ['cold', 'lo', 1]],
      note: 'Large litters mean more babies, but mothers struggle to feed them in hard times.' }),
    T('breed', 'Breeding season', 'family', ['early', 'mid', 'late'], { rules: [['cold', 'hi', 2], ['drought', 'lo', 2], ['flood', 'mid', 1]],
      note: 'Early breeders beat the dry season. Late breeders miss the last frosts.' }),
    T('emerge', 'Emergence time', 'family', ['early', 'mid', 'late'], { noun: 'emergence', in: 'Peppered Moth', rules: [['cold', 'hi', 1], ['heat', 'lo', 1], ['thaw', 'lo', 1]],
      note: 'When young come out in spring. Timing affects weather risks.' }),
    T('eggs', 'Egg shell thickness', 'family', ['thin', 'medium', 'thick'], { noun: 'egg shells', rules: [['always', 'cost', 1], ['drought', 'hi', 1], ['cold', 'hi', 1], ['predators', 'hi', 1]],
      note: 'Thick shells protect eggs from drying out and from cold. They take calcium to make.' }),
    // just for looks
    T('eyecolor', 'Eye color', 'looks', ['brown', 'green', 'blue'], { noun: 'eyes', note: 'Doesn\'t affect survival in this model.' }),
    T('glow', 'Glow spots', 'looks', ['no', 'a few', 'many'], { note: 'Doesn\'t affect survival in this model.' }),
    T('crest', 'Crest', 'looks', ['no', 'small', 'large'], { note: 'Doesn\'t affect survival in this model.' }),
    T('markings', 'Markings', 'looks', ['plain', 'dotted', 'banded', 'dotted and banded'], { mode: 'codominant', codom: true,
      note: 'Like human blood types: the dotted and banded alleles are codominant, and plain is recessive. Doesn\'t affect survival.' }),
    T('tailtip', 'Tail tip', 'looks', ['black', 'black and white', 'white'], { mode: 'codominant', codom: true, noun: 'tail tip', note: 'Doesn\'t affect survival in this model.' }),
    T('tufts', 'Ear tufts', 'looks', ['no', 'short', 'long'], { note: 'Doesn\'t affect survival in this model.' })
  ];
  function libById(id) { for (var i = 0; i < LIBRARY.length; i++) if (LIBRARY[i].id === id) return LIBRARY[i]; return null; }

  /* Events: wording, plus the habitat action that helps in Field Station. Effects live on the library traits. */
  var EVENTS = {
    drought: { name: 'Drought', births: 0.5,
      warn: 'The rainy season is late, and the ground is cracking.', now: 'Drought. Water and plants are scarce, and fewer babies are born.',
      hint: 'Which bodies need less water and food?', guide: 'Some years bring drought.', act: ['Build rain catchers', 'Small tanks catch rain and keep plants alive. Helps during a drought.'] },
    heat: { name: 'Heat wave',
      warn: 'The days are getting hotter and hotter.', now: 'Heat wave. Animals that can\'t shed heat suffer.',
      hint: 'Which bodies lose heat easily?', guide: 'Summers can be very hot.', act: ['Plant shade trees', 'Shade gives animals a cool place to rest. Helps in a heat wave.'] },
    cold: { name: 'Deep cold',
      warn: 'The nights are getting colder, and the first hard frost came early.', now: 'Deep cold. Animals that can\'t hold in heat suffer.',
      hint: 'Which bodies hold heat best?', guide: 'Winters can be bitterly cold.', act: ['Build windbreaks', 'Walls of brush block the wind. Helps in deep cold.'] },
    thaw: { name: 'Early thaw',
      warn: 'The snow is softening weeks early.', now: 'Early thaw. The snow melts, and it\'s warm and muddy.',
      hint: 'Which coverings are too hot when it warms up? Which colors stand out on bare ground?', guide: 'Spring sometimes comes very early.', act: ['Keep melt ponds clear', 'Clear ponds give animals water and a place to cool off. Helps in an early thaw.'] },
    snow: { name: 'Heavy snow',
      warn: 'Gray clouds are piling up in the north.', now: 'Heavy snow covers everything in white.',
      hint: 'Which colors stand out against snow?', guide: 'Some winters bring deep snow.', act: ['Pile brush shelters', 'Brush piles give hiding places in the snow. Helps in heavy snow.'] },
    ice: { name: 'Ice crust',
      warn: 'Rain is falling on the snow. It may freeze.', now: 'Ice crust. A hard layer of ice covers the food underneath.',
      hint: 'Which animals could break through ice to reach food?', guide: 'Rain on snow can freeze into a hard crust.', act: ['Break up the ice', 'Rangers break the crust in feeding areas. Helps during an ice crust.'] },
    flood: { name: 'Flood',
      warn: 'Heavy rain upstream. The water is rising.', now: 'Flood. Water covers the low ground.',
      hint: 'Which animals could get through deep water or stay above it?', guide: 'Heavy rains can flood the low ground.', act: ['Restore the floodplain', 'Wetland plants soak up extra water. Helps in a flood.'] },
    tide: { name: 'Saltwater tides',
      warn: 'The tides are rising higher every week.', now: 'Saltwater tides. Salt water covers the low ground.',
      hint: 'Which bodies can handle salty water?', guide: 'Very high tides can push salt water inland.', act: ['Open a freshwater channel', 'Fresh water washes the salt out. Helps during saltwater tides.'] },
    fire: { name: 'Wildfire',
      warn: 'It has been dry and windy. Smoke is on the horizon.', now: 'Wildfire. Animals must escape the flames, and the ground is black with ash.',
      hint: 'Which animals could escape a fire? Which colors hide on burnt ground?', guide: 'Dry, windy seasons can bring fire.', act: ['Clear firebreaks', 'Strips of bare ground stop a fire from spreading. Helps in a wildfire.'] },
    predators: { name: 'Predator boom',
      warn: 'More hunters have been seen nearby.', now: 'Predator boom. Hunters are everywhere.',
      hint: 'Which animals could hide, notice danger, defend themselves or get away?', guide: 'Predators hunt here.', act: ['Plant thick cover', 'Thick plants give animals places to hide. Helps in a predator boom.'] },
    hardfood: { name: 'Hard-food years',
      warn: 'The soft foods are running out early this year.', now: 'Hard-food years. Only tough nuts, seeds and roots are left.',
      hint: 'Which animals could eat hard food?', guide: 'In some years only hard food is left.', act: ['Plant soft-fruit bushes', 'Bushes with soft fruit give easy food. Helps in hard-food years.'] },
    famine: { name: 'Food shortage',
      warn: 'The plants look thin this year.', now: 'Food shortage. There isn\'t enough food to go around.',
      hint: 'Which animals need less food, find more of it, or have stored some?', guide: 'Some years there isn\'t enough food.', act: ['Set up feeding stations', 'Extra food is put out in winter. Helps in a food shortage.'] },
    storm: { name: 'Big storm',
      warn: 'A big storm is building out at sea.', now: 'Big storm. Wind and rain batter the habitat.',
      hint: 'Which animals could hold on and stay warm in wind and rain?', guide: 'Storms can be strong here.', act: ['Plant hedge rows', 'Hedges block the wind. Helps in a big storm.'] },
    disease: { name: 'Disease outbreak',
      warn: 'A few animals look sick. Something is spreading.', now: 'Disease outbreak. A sickness spreads through the population.',
      hint: 'Which animals could fight off the sickness?', guide: 'Diseases sometimes spread here.', act: ['Clean the water holes', 'Clean water slows the spread of germs. Helps in a disease outbreak.'] }
  };

  /* Habitats. ground: which color matches (lo light, mid, hi dark). climate: warm, cold or mild.
     cover: open ground or dappled (shadows, leaves, tall grass). wet: swimming has no everyday cost. dry: water saving helps. */
  var HABITATS = [
    { id: 'desert', name: 'Desert', ground: 'lo', climate: 'warm', cover: 'open', dry: true, events: ['drought', 'heat', 'predators', 'fire', 'cold', 'famine'],
      guide: ['A hot, dry place with pale sand and rock.', 'Water is hard to find.'] },
    { id: 'tundra', name: 'Tundra', ground: 'lo', climate: 'cold', cover: 'open', events: ['cold', 'thaw', 'ice', 'predators', 'famine', 'snow'],
      guide: ['A cold, treeless place covered in snow much of the year.', 'Summers are short.'] },
    { id: 'wetlands', name: 'Wetlands', ground: 'hi', climate: 'mild', cover: 'dappled', wet: true, events: ['flood', 'drought', 'predators', 'cold', 'famine', 'disease'],
      guide: ['Ponds, swamps and dark mud.', 'Water levels rise and fall.'] },
    { id: 'marsh', name: 'Salt Marsh', ground: 'mid', climate: 'mild', cover: 'dappled', wet: true, events: ['flood', 'tide', 'predators', 'storm', 'heat', 'snow'],
      guide: ['Grassy marsh where a river meets the sea.', 'Tides come in and out every day.'] },
    { id: 'plains', name: 'Plains', ground: 'mid', climate: 'mild', cover: 'open', events: ['drought', 'fire', 'predators', 'cold', 'famine', 'storm', 'disease'],
      guide: ['Wide, open grassland with few places to hide.', 'Weather can change fast.'] },
    { id: 'highlands', name: 'Highlands', ground: 'mid', climate: 'cold', cover: 'open', events: ['cold', 'snow', 'ice', 'storm', 'predators', 'famine'],
      guide: ['Rocky hills and mountain meadows.', 'High up, it is cold and windy.'] },
    { id: 'forest', name: 'Forest', ground: 'hi', climate: 'mild', cover: 'dappled', events: ['fire', 'cold', 'predators', 'hardfood', 'storm', 'famine', 'disease'],
      guide: ['A shady forest with a dark floor of leaves.', 'Food changes with the seasons.'] },
    { id: 'rainforest', name: 'Rainforest', ground: 'hi', climate: 'warm', cover: 'dappled', wet: true, events: ['flood', 'heat', 'predators', 'hardfood', 'storm', 'disease'],
      guide: ['A hot, wet, dark forest.', 'It rains almost every day.'] },
    { id: 'basin', name: 'Tropical Basin', ground: 'mid', climate: 'warm', cover: 'dappled', wet: true, events: ['flood', 'drought', 'heat', 'predators', 'famine', 'tide', 'disease'],
      guide: ['A hot, low river basin.', 'The wet season floods it; the dry season bakes it.'] }
  ];

  var SETTINGS = {
    length: { short: 12, standard: 20, long: 30 },
    frequency: { rare: 1 / 8, normal: 1 / 5, frequent: 1 / 3.5 },
    intensity: {
      mild: { harsh: -25, duration: 1 },
      moderate: { harsh: -40, duration: 2 },
      severe: { harsh: -50, duration: 2 }
    }
  };
  var LABELS = {
    length: { short: 'Short (12 generations)', standard: 'Standard (20 generations)', long: 'Long (30 generations)' },
    frequency: { rare: 'Rare', normal: 'Normal', frequent: 'Frequent' },
    intensity: { mild: 'Mild', moderate: 'Moderate', severe: 'Severe' },
    mode: { series: 'Dominant and recessive', incomplete: 'Incomplete dominance (a blend)', codominant: 'Codominance (both show)' }
  };

  function habById(id) { for (var i = 0; i < HABITATS.length; i++) if (HABITATS[i].id === id) return HABITATS[i]; return null; }

  var SYM = { '3': '+++', '2': '++', '1': '+', '0': '0', '-1': '-', '-2': '--', '-3': '---' };
  /* Numbers for n variants ordered least -> most. */
  function patternNum(dir, strength, n) {
    return Array.from({ length: n }, function (_, i) {
      var p = n === 1 ? 0.5 : i / (n - 1);
      if (dir === 'hi') return strength * (2 * p - 1);
      if (dir === 'lo') return strength * (1 - 2 * p);
      if (dir === 'mid') return strength * (1 - 2 * Math.abs(2 * p - 1));
      if (dir === 'cost') return -strength * p;              // only the most costs
      return 0;
    });
  }
  function toSyms(nums) {
    return nums.map(function (x) { var r = Math.sign(x) * Math.round(Math.abs(x)); return SYM[String(Math.max(-3, Math.min(3, r)))]; });
  }
  function pattern(dir, strength, n) { return toSyms(patternNum(dir, strength, n)); }
  function clean(s, max) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, max || LIMITS.name); }

  function everydayApplies(when, hab) {
    switch (when) {
      case 'always': return true;
      case 'warm': return hab.climate === 'warm';
      case 'notwarm': return hab.climate !== 'warm';
      case 'notcold': return hab.climate !== 'cold';
      case 'dry': return !!hab.dry;
      case 'notdry': return !hab.dry;
      case 'wet': return !!hab.wet;
      case 'notwet': return !hab.wet;
      default: return false;
    }
  }
  function realDir(dir, hab) {
    if (dir === 'ground') return hab.ground === 'mid' ? 'mid' : hab.ground;
    if (dir === 'cover') return hab.cover === 'dappled' ? 'hi' : 'lo';
    return dir;
  }
  /* One condition's effects: sum every matching rule of every trait. test(when) says which rules count. */
  function rowsFor(traits, hab, test) {
    var s = {};
    traits.forEach(function (t) {
      var lib = libById(t.lib), sum = null;
      lib.rules.forEach(function (r) {
        if (r[1] === 'fert' || !test(r[0])) return;
        var nums = patternNum(realDir(r[1], hab), r[2], t.variants.length);
        sum = sum ? sum.map(function (x, i) { return x + nums[i]; }) : nums;
      });
      if (sum) { var syms = toSyms(sum); if (syms.some(function (x) { return x !== '0'; })) s[t.id] = syms; }
    });
    return s;
  }
  function normalRow(hab, traits) {
    var out = { name: 'Normal', s: rowsFor(traits, hab, function (w) { return everydayApplies(w, hab); }) };
    var f = {};
    traits.forEach(function (t) {
      if (libById(t.lib).rules.some(function (r) { return r[1] === 'fert'; })) {
        var n = t.variants.length;
        f[t.id] = t.variants.map(function (_, i) { return +(0.7 + 0.6 * i / (n - 1)).toFixed(2); });
      }
    });
    if (Object.keys(f).length) out.f = f;
    return out;
  }

  /* Which traits (by library id) an event touches. */
  function touches(libId, ev) { return libById(libId).rules.some(function (r) { return r[0] === ev && r[1] !== 'fert'; }); }

  function defaultOrder(lib) { return lib.order ? lib.order.slice() : lib.variants.map(function (_, i) { return lib.variants.length - 1 - i; }); }
  /* A trait as the student added it: library id, inheritance pattern, and dominance order (for dominant/recessive). */
  function pick(libId) { var lib = libById(libId); return { lib: libId, mode: lib.mode, order: defaultOrder(lib) }; }
  function isPerm(order, n) { return Array.isArray(order) && order.length === n && order.slice().sort().every(function (x, i) { return x === i; }); }

  /* Check a spec. Returns a list of problems in plain words (empty = OK). */
  function validate(spec) {
    var errs = [];
    if (!spec || typeof spec !== 'object') return ['Nothing to check yet.'];
    if (!clean(spec.name)) errs.push('Give your organism a name.');
    var traits = Array.isArray(spec.traits) ? spec.traits : [];
    if (traits.length < LIMITS.traitsMin || traits.length > LIMITS.traitsMax) errs.push('Choose ' + LIMITS.traitsMin + ' to ' + LIMITS.traitsMax + ' traits (you have ' + traits.length + ').');
    var seen = {}, groups = {};
    traits.forEach(function (t) {
      var lib = t && libById(t.lib);
      if (!lib) { errs.push('One of the traits isn\'t in the trait list.'); return; }
      if (seen[lib.id]) errs.push(lib.name + ' is on the list twice.');
      else if (groups[lib.group]) errs.push(lib.name + ' and ' + groups[lib.group] + ' do the same job. Keep only one of them.');
      seen[lib.id] = true; groups[lib.group] = groups[lib.group] || lib.name;
      if (E.modesFor(lib.variants.length, lib.codom).indexOf(t.mode) < 0) errs.push(lib.name + ': choose how it is inherited.');
      if (t.mode === 'series' && !isPerm(t.order, lib.variants.length)) errs.push(lib.name + ': set the dominance order.');
    });
    if (!habById(spec.habitat)) errs.push('Choose a habitat.');
    ['length', 'frequency', 'intensity'].forEach(function (k) { if (!SETTINGS[k][spec[k]]) errs.push('Choose the ' + k + ' setting.'); });
    return errs;
  }

  /* Which of the habitat's dangers each chosen trait responds to (shown in the builder, no directions). */
  function coverage(spec) {
    var hab = habById(spec.habitat); if (!hab) return [];
    var chosen = (spec.traits || []).filter(function (t) { return t && libById(t.lib); });
    return hab.events.map(function (id) {
      return { id: id, name: EVENTS[id].name, traits: chosen.filter(function (t) { return touches(t.lib, id); }).map(function (t) { return libById(t.lib).name; }) };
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
      var lib = libById(t.lib);
      var out = { id: 't' + i, lib: lib.id, name: lib.name, variants: lib.variants.slice(), note: lib.note,
        inherit: t.mode === 'series' ? { mode: 'series', order: t.order.slice() } : { mode: t.mode } };
      if (lib.noun) out.noun = lib.noun;
      if (lib.poly && t.mode === 'incomplete') out.poly = true;
      if (lib.real && t.mode === lib.mode) out.real = lib.real;
      if (lib.cat === 'looks') out.type = 'looks';
      return out;
    });
    var conditions = { normal: normalRow(hab, traits) };
    conditions.crowded = { name: 'Crowded', text: 'Too many ' + orgs + ' for the food in the ' + hab.name.toLowerCase() + '.', s: rowsFor(traits, hab, function (w) { return w === 'crowded'; }) };

    // events: count from frequency, evenly spaced windows, types cycled from the habitat's list
    var count = Math.max(2, Math.round(steps * SETTINGS.frequency[spec.frequency]));
    var pool = hab.events.slice(), rot = hash(org + '|' + spec.habitat) % pool.length;
    pool = pool.slice(rot).concat(pool.slice(0, rot));
    var slot = Math.floor((steps - 2) / count), events = [];
    for (var i = 0; i < count; i++) {
      var type = pool[i % pool.length], ev = EVENTS[type];
      var dur = Math.min(set.duration, Math.max(1, slot - 1));
      var lo = 2 + i * slot, hi = Math.max(lo, Math.min(lo + slot - dur - 1, steps - dur + 1));
      if (!conditions[type]) {
        conditions[type] = { name: ev.name, harsh: set.harsh, s: rowsFor(traits, hab, function (w) { return w === type; }) };
        if (ev.births != null) conditions[type].births = ev.births;
      }
      events.push({ id: type + (i >= pool.length ? '-' + i : ''), cond: type, window: [lo, hi], duration: dur, warning: dur > 1 ? 2 : 1,
        title: ev.name, warn: ev.warn, now: ev.now, hint: ev.hint });
    }
    var used = events.map(function (e) { return e.cond; }).filter(function (c, j, a) { return a.indexOf(c) === j; });
    var sc = {};
    for (var k in common) sc[k] = common[k];
    var guide = hab.guide.concat(used.map(function (c) { return EVENTS[c].guide; }));
    Object.assign(sc, {
      id: id || 'custom', custom: true, spec: spec, body: spec.body || 'mammal',
      title: orgs.charAt(0).toUpperCase() + orgs.slice(1) + ' of the ' + hab.name,
      subtitle: 'Your own scenario · ' + hab.name + ' · ' + LABELS.intensity[spec.intensity] + ', ' + LABELS.frequency[spec.frequency].toLowerCase() + ' events',
      organism: org, organisms: orgs, place: 'the ' + hab.name.toLowerCase(),
      stepName: 'Generation', stepPlural: 'generations', steps: steps, base: 82, brood: 3, maxAge: 2,
      accuracy: 'A made-up organism in a made-up place. It follows the same rules as the other scenarios. How each trait matters is built into the trait list, not chosen by you.',
      intro: 'Your ' + orgs + ' live in the ' + hab.name.toLowerCase() + '. You designed them. Now the environment decides who survives.',
      guide: guide, realFacts: null, tips: null, traits: traits, conditions: conditions, events: events,
      game: { habitat: used.slice(0, 4).map(function (c) { return { id: 'prep-' + c, name: EVENTS[c].act[0], cost: 3, gens: 4, when: c, harsh: 15, text: EVENTS[c].act[1] }; })
        .concat([{ id: 'food', name: 'Plant more food plants', cost: 2, gens: 3, births: 1.3, text: 'More food means more babies per pair.', side: 'More babies means the population gets crowded sooner.' }]) }
    });
    return sc;
  }

  /* A ready-made example for "Fill in an example": one trait of each inheritance pattern. */
  function example() {
    var t = ['shell', 'size5', 'scales', 'webbed', 'hearing', 'eyecolor', 'markings'].map(pick);   // real-life patterns: blending, codominance, dominant/recessive
    return { name: 'glimmerbug', plural: 'glimmerbugs', body: 'reptile', habitat: 'marsh', length: 'standard', frequency: 'normal', intensity: 'moderate', traits: t };
  }
  function blank() {
    return { name: '', plural: '', body: 'mammal', habitat: '', length: 'standard', frequency: 'normal', intensity: 'moderate', traits: [] };
  }

  var api = { LIMITS: LIMITS, CATS: CATS, LIBRARY: LIBRARY, EVENTS: EVENTS, HABITATS: HABITATS, SETTINGS: SETTINGS, LABELS: LABELS,
    libById: libById, habById: habById, pattern: pattern, pick: pick, defaultOrder: defaultOrder, validate: validate, coverage: coverage,
    build: build, example: example, blank: blank };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.NS_CUSTOM = api;
})(this);
