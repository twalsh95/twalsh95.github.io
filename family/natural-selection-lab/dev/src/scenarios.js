/* Natural Selection Lab: scenario data. Add a scenario by adding an object to SCENARIOS.
   Effects use symbols: '++' big help, '+' some help, '0' none, '-' some harm, '--' big harm ('+++'/'---' moth soot only).
   noun (optional): short word used in sentences, e.g. 'deep beak'.
   Each row lists the effect on variants [0, 1, 2]. 'normal' is always on; event conditions add on top.
   f: fertility multipliers per variant. births: multiplies babies per pair. harsh: points removed from everyone. */
(function (root) {
  'use strict';
  // crowd: above this many the population is Crowded (above 1.5x: Overcrowded). few: below this, Too few.
  // When Crowded / Overcrowded: crowdBirths multiplies babies per pair (less food per family) and crowdHarsh removes
  // survival points from everyone. Crowding trait effects only harm (the 'favored' variant just suffers less).
  // fewBirths: baby multiplier when Too few (harder to find a mate).
  // cap: safety limit only, never reached in tuned runs.
  var COMMON = { founders: 40, crowd: 80, few: 10, crowdHarsh: [0, -5], crowdBirths: [0.6, 0.3], fewBirths: 0.75, cap: 800, mutation: 0.01, migrantGroup: 6, actions: 3 };
  /* Field Station (game mode) habitat actions. Each one changes the environment, never an animal's traits.
     when: only works while that condition is on (bought ahead, like insurance). harsh/s/births work like a condition. */
  var FOOD = { id: 'food', name: 'Plant more food plants', cost: 2, gens: 3, births: 1.3,
    text: 'More food near the nests and burrows means more babies per pair.',
    side: 'More babies means the population gets crowded sooner.' };
  function S(o) { var r = {}; for (var k in COMMON) r[k] = COMMON[k]; for (var j in o) r[j] = o[j]; return r; }

  var SCENARIOS = [
    S({
      game: { habitat: [
        { id: 'cactus', name: 'Protect the cactus patches', cost: 3, gens: 4, when: 'drought', harsh: 15,
          text: 'Cactus keeps making seeds in dry years. If a drought comes while this is on, it hits less hard.' },
        { id: 'seeds', name: 'Scatter small seeds', cost: 2, gens: 3, harsh: 5, s: { beak: ['+', '0', '-'] },
          text: 'More easy food for everyone.', side: 'Small seeds are easiest for shallow beaks, so this favors them. Is that what you want before a dry year?' },
        FOOD] },
      id: 'finch', tutorial: true, title: 'Finches of Daphne Major', subtitle: 'Tutorial · Galápagos, 1975–1986',
      organism: 'medium ground finch', organisms: 'finches', place: 'Daphne Major, Galápagos Islands',
      stepName: 'Year', stepPlural: 'years', yearOffset: 1974, steps: 12, base: 80, brood: 2, maxAge: 4,
      accuracy: 'Based on Peter and Rosemary Grant\'s long-term study of finches on Daphne Major. The 1977 drought and the 1983 El Niño really happened. This is a simplified model. Its numbers are modeled, not real field data.',
      intro: 'Daphne Major is a tiny volcanic island. Peter and Rosemary Grant studied its medium ground finches every year for decades. In 1977 almost no rain fell, and most of the finches died. You\'ll found a finch population and see what the drought does to it.',
      guide: ['Daphne Major is a tiny, dry island. Finches here eat seeds.', 'In wet years there are lots of small, soft seeds.', 'In dry years the small seeds run out first. What\'s left are big, hard seeds.', 'Some years are much wetter or drier than others.'],
      realFacts: 'In the real 1977 drought, about 85% of the medium ground finches on Daphne Major died. The survivors were, on average, larger with deeper beaks, and the next generation\'s beaks were a few percent deeper on average. After the very wet El Niño of 1983, small soft seeds took over, and smaller birds with smaller beaks did better.',
      defaultMix: 'even',
      traits: [
        { id: 'beak', name: 'Beak depth', noun: 'beak', poly: true, variants: ['shallow', 'medium', 'deep'], note: 'Deep beaks can crack big, hard seeds. Shallow beaks handle small seeds quickly.' },
        { id: 'size', name: 'Body size', poly: true, variants: ['small', 'medium', 'large'], note: 'Bigger birds need more food but can win fights over food.' },
        { id: 'wing', name: 'Wing length', noun: 'wings', poly: true, variants: ['short', 'medium', 'long'], note: 'Wing length varies from bird to bird.' },
        { id: 'leg', name: 'Leg length', noun: 'legs', poly: true, variants: ['short', 'medium', 'long'], note: 'Leg length varies from bird to bird.' },
        { id: 'tail', name: 'Tail length', noun: 'tail', poly: true, variants: ['short', 'medium', 'long'], note: 'Tail length varies from bird to bird.' }
      ],
      conditions: {
        normal: { name: 'Normal year', s: { beak: ['+', '0', '-'] } },
        crowded: { name: 'Crowded', text: 'Too many finches for the seeds on the island. Birds fight over food, and bigger birds usually win.', s: { size: ['-', '0', '0'] } },
        drought: { name: '1977 drought', harsh: -50, births: 0, s: { beak: ['---', '-', '+++'], size: ['0', '0', '+'] } },
        elnino: { name: '1983 El Niño', harsh: 0, births: 2, s: {} },
        smallseed: { name: 'Small-seed years', harsh: -40, s: { beak: ['+', '0', '--'], size: ['+', '0', '-'] } }
      },
      events: [
        { id: 'drought', cond: 'drought', window: [3, 3], duration: 1, warning: 1, title: 'Drought',
          warn: 'The rainy season is late, and the seed plants are drying up. A very dry year is coming.',
          now: 'Almost no rain fell this year. The small, soft seeds ran out, and only big, hard seeds were left. No finches raised chicks.',
          hint: 'Which birds could still eat the seeds that were left? Compare beak depth before and after the drought.' },
        { id: 'elnino', cond: 'elnino', window: [9, 9], duration: 1, warning: 1, title: 'El Niño rains',
          warn: 'Warm ocean water is building up. Forecasters expect an extremely wet year.',
          now: 'Huge rains fell. Plants grew everywhere, and the finches raised far more chicks than usual.',
          hint: 'A good year for everyone still changes the population: more chicks means more new combinations of traits.' },
        { id: 'smallseed', cond: 'smallseed', window: [10, 10], duration: 2, warning: 1, title: 'Small-seed years',
          warn: 'After the floods, vines covered the big-seed plants. Next year will be dry, with mostly small seeds.',
          now: 'Dry years with mostly small, soft seeds. Big, hard seeds are scarce.',
          hint: 'Was the beak that helped in 1977 still helping now? Look at what happened to deep beaks.' }
      ],
      tips: {
        intro: 'This tutorial walks you through the lab. Read the Habitat Guide, then predict which traits will matter.',
        found: 'The real island had birds of every beak size, so the tutorial starts with an even mix. You can change it later.',
        sim: 'Press "Next year" to move time forward. When the drought hits, pick Beak depth and use "Look closer" to see which beaks survived.',
        post: 'Now try a rerun with the same seed, but start with only shallow beaks. What changes?'
      }
    }),

    S({
      game: { habitat: [
        { id: 'cleanair', name: 'Clean-air rules', cost: 4, gens: 6, when: 'soot', s: { color: ['++', '0', '--'] },
          text: 'Less soot settles on the trees. During soot years, pale moths stand out less.', side: 'If your population is mostly dark, this works against it.' },
        { id: 'hedges', name: 'Plant hedgerows', cost: 3, gens: 4, when: 'bats', harsh: 15,
          text: 'Moths can hide from bats in thick hedges. Helps if bats arrive while this is on.' },
        FOOD] },
      id: 'moth', title: 'The Peppered Moth', subtitle: 'Manchester, England · a squeezed timeline',
      organism: 'peppered moth', organisms: 'moths', place: 'woods near Manchester, England',
      stepName: 'Generation', stepPlural: 'generations', steps: 24, base: 70, brood: 4, maxAge: 1,
      accuracy: 'Based on the real peppered moth. Light and dark moths really did change in frequency as soot darkened tree bark and then as the air got cleaner. The other events and traits are added for the model, and the timeline is squeezed: the real change took about 50 moth generations each way.',
      intro: 'Peppered moths rest on tree bark during the day, and birds hunt them there. In the 1800s, factories filled the air near Manchester with soot. Your moths live one year: they emerge, mate, lay eggs, and die.',
      guide: ['These woods have pale, lichen-covered trees. Birds hunt moths resting on the bark by day.', 'Industry is growing in the area.', 'Spring weather here is unpredictable, and some summers are hot and dry.', 'Bats hunt flying moths at night.'],
      realFacts: 'The dark form was first recorded near Manchester in 1848. By the 1890s about 98% of moths there were dark. After clean-air laws in the 1950s, the dark form became rare again. In real moths dark color is dominant; this model skips that and gives each baby the color of one parent.',
      defaultMix: 'even',
      traits: [
        { id: 'color', name: 'Wing color', sym: 'C', variants: ['pale', 'speckled', 'dark'], inherit: { mode: 'series', order: [2, 1, 0] }, note: 'Moths that match the bark are harder for birds to spot.', real: 'Real peppered moths work this way: dark (carbonaria) is dominant over speckled (insularia), which is dominant over pale (typica).' },
        { id: 'size', name: 'Body size', poly: true, variants: ['small', 'medium', 'large'], note: 'Large moths lay more eggs, but their caterpillars need more food.' },
        { id: 'emerge', name: 'Emergence time', noun: 'emergence', poly: true, variants: ['early', 'mid', 'late'], note: 'When adults come out in spring. Timing affects weather risks.' },
        { id: 'hearing', name: 'Hearing', poly: true, variants: ['dull', 'average', 'keen'], note: 'Moths can hear bat calls. Keen-eared moths hide at every sound, which cuts into mating time.' },
        { id: 'wing', name: 'Wing length', noun: 'wings', poly: true, variants: ['short', 'medium', 'long'], note: 'Long-winged moths fly farther each night.' }
      ],
      conditions: {
        normal: { name: 'Normal (lichen bark)', s: { color: ['+', '0', '--'], hearing: ['+', '0', '-'] }, f: { size: [0.8, 1, 1.25] } },
        crowded: { name: 'Crowded', text: 'Too many caterpillars for the leaves. Big caterpillars need the most food and run out first.', s: { size: ['0', '0', '-'] } },
        soot: { name: 'Soot years', s: { color: ['---', '-', '+++'] } },
        frost: { name: 'Late frost', harsh: -35, s: { emerge: ['--', '-', '++'], size: ['-', '0', '+'] } },
        bats: { name: 'Bats arrive', harsh: -25, s: { hearing: ['--', '0', '++'], wing: ['+', '0', '-'] } },
        heat: { name: 'Hot, dry summer', harsh: -30, s: { emerge: ['++', '-', '--'], size: ['+', '0', '-'], wing: ['-', '0', '+'] } }
      },
      events: [
        { id: 'soot', cond: 'soot', window: [3, 4], duration: 12, warning: 2, title: 'Soot years',
          warn: 'New factories are opening near the woods. Smoke is starting to drift over the trees.',
          now: 'Soot has killed the pale lichens and blackened the tree bark.',
          endTitle: 'Cleaner air', endText: 'New laws cut smoke from factories. Lichens slowly grow back, and the bark turns pale again.',
          hint: 'Did your population still have dark moths when the soot came? And when the bark turned pale again, were any pale moths left?' },
        { id: 'frost', cond: 'frost', window: [6, 10], duration: 1, warning: 1, title: 'Late frost',
          warn: 'A cold spell is forecast for late spring.',
          now: 'A hard frost hit after many moths had already come out.',
          hint: 'Frost and heat favor opposite emergence times. What kind of population can handle both?' },
        { id: 'bats', cond: 'bats', window: [11, 15], duration: 2, warning: 2, title: 'Bats arrive',
          warn: 'A colony of bats has been seen roosting in an old barn nearby.',
          now: 'Bats are hunting over the woods every night.',
          hint: 'Which moths could hear bats coming? Was it worth keeping some of them even when there were no bats?' },
        { id: 'heat', cond: 'heat', window: [18, 22], duration: 1, warning: 1, title: 'Hot, dry summer',
          warn: 'A long dry spell is forecast for summer.',
          now: 'Leaves dried up early. Late-hatching caterpillars ran short of food.',
          hint: 'Frost and heat favor opposite emergence times. What kind of population can handle both?' }
      ]
    }),

    S({
      game: { habitat: [
        { id: 'fences', name: 'Put up snow fences', cost: 3, gens: 4, when: 'cold', harsh: 15,
          text: 'Fences catch deep drifts of snow, which keep burrows warmer. Helps in deep cold.' },
        { id: 'posts', name: 'Take down old fence posts', cost: 3, gens: 4, when: 'owls', harsh: 15,
          text: 'Owls hunt from posts. Fewer posts means fewer attacks in an owl year.' },
        FOOD] },
      id: 'tundra', title: 'Tundra: Wild Winters', subtitle: 'Brown lemmings · Arctic tundra',
      organism: 'brown lemming', organisms: 'lemmings', place: 'the Arctic tundra',
      stepName: 'Generation', stepPlural: 'generations', steps: 20, base: 74, brood: 3, maxAge: 2,
      accuracy: 'An invented scenario using a real animal. Brown lemmings live in the Arctic tundra and spend winter under the snow. The traits are realistic, but the events and numbers are made up for the model.',
      intro: 'Brown lemmings are small rodents that live in tunnels under the snow all winter. Their coat is the same color all year. Winters on this tundra are getting wilder.',
      guide: ['Winters here are long and can get colder than usual.', 'Some springs warm up early and the snow vanishes fast; other years it lingers.', 'Sometimes winter rain freezes into ice over the plants.', 'Predators like snowy owls come and go.'],
      defaultMix: 'even',
      traits: [
        { id: 'fur', name: 'Fur thickness', noun: 'fur', poly: true, variants: ['thin', 'medium', 'thick'], note: 'Thick fur keeps heat in, and can overheat an animal in a warm spell.' },
        { id: 'size', name: 'Body size', poly: true, variants: ['small', 'medium', 'large'], note: 'Large bodies lose heat slowly and dig well. Small ones hide easily.' },
        { id: 'coat', name: 'Coat shade', noun: 'coat', variants: ['dark', 'medium', 'pale'], inherit: { mode: 'series', order: [0, 1, 2] }, real: 'In many mammals, darker fur from the MC1R gene is dominant over paler fur.', note: 'Dark blends with bare ground; pale blends with snow.' },
        { id: 'claws', name: 'Claw size', noun: 'claws', poly: true, variants: ['small', 'medium', 'large'], note: 'Big claws dig through hard, icy snow, but take energy to grow.' },
        { id: 'fat', name: 'Fat reserves', poly: true, variants: ['low', 'medium', 'high'], note: 'Fat gets an animal through deep cold, but makes it slower.' },
        { id: 'litter', name: 'Litter size', poly: true, variants: ['small', 'medium', 'large'], note: 'Large litters mean more babies, but mothers struggle to feed them in hard times.' }
      ],
      conditions: {
        normal: { name: 'Normal', s: { fur: ['0', '0', '-'], claws: ['0', '0', '-'], fat: ['+', '0', '-'] }, f: { litter: [0.7, 1, 1.3] } },
        crowded: { name: 'Crowded', text: 'Lemmings have eaten the plants down. Mothers with big litters cannot feed them all, and animals with fat reserves last longer.', s: { fat: ['-', '0', '0'], litter: ['0', '0', '-'] } },
        cold: { name: 'Deep cold', harsh: -35, s: { fur: ['--', '--', '++'], fat: ['--', '0', '++'], size: ['-', '0', '+'], litter: ['+', '0', '-'] } },
        melt: { name: 'Early melt', harsh: -35, s: { coat: ['++', '-', '--'], fur: ['++', '0', '--'] } },
        ice: { name: 'Ice crust', harsh: -35, s: { claws: ['--', '0', '++'], size: ['-', '0', '+'] } },
        owls: { name: 'Snowy owl year', harsh: -35, s: { coat: ['--', '--', '++'], size: ['+', '0', '-'], fat: ['+', '0', '-'] } }
      },
      events: [
        { id: 'cold', cond: 'cold', window: [4, 6], duration: 2, warning: 2, title: 'Deep cold',
          warn: 'Fall is turning cold early. Forecasters expect brutal winters.',
          now: 'Temperatures have dropped far below normal under the snow.',
          hint: 'Which traits keep heat in? Did your population still have them when the cold came?' },
        { id: 'melt', cond: 'melt', window: [8, 10], duration: 1, warning: 1, title: 'Early melt',
          warn: 'A warm spring is coming. The snow will be gone weeks early and the ground will be bare and brown.',
          now: 'The snow melted early. The ground is bare, brown, and warm.',
          hint: 'Early melt favored dark coats; the owl year favored pale ones. What would a population need to handle both?' },
        { id: 'ice', cond: 'ice', window: [12, 14], duration: 1, warning: 1, title: 'Ice crust',
          warn: 'Winter rain is forecast. It will freeze into a hard layer of ice over the plants.',
          now: 'A crust of ice covers the plants. Lemmings must dig through it to eat.',
          hint: 'Only one trait really mattered here. Was it worth keeping a few individuals with it, even though it costs energy in normal years?' },
        { id: 'owls', cond: 'owls', window: [16, 17], duration: 2, warning: 2, title: 'Snowy owl year',
          warn: 'Snowy owls are gathering in the area. The snow is expected to linger late into spring.',
          now: 'Snowy owls are hunting over the snow-covered tundra.',
          hint: 'Early melt favored dark coats; the owl year favored pale ones. What would a population need to handle both?' }
      ]
    }),

    S({
      game: { habitat: [
        { id: 'water', name: 'Install rain catchers', cost: 3, gens: 4, when: 'drought', harsh: 15,
          text: 'Small tanks catch rain and keep plants alive. Helps during a drought.' },
        { id: 'firebreak', name: 'Clear firebreaks', cost: 3, gens: 4, when: 'fire', harsh: 15,
          text: 'Strips of bare ground stop a wildfire from spreading. Helps if a fire comes.' },
        FOOD] },
      id: 'desert', title: 'Desert: The Dry Years', subtitle: 'Kangaroo rats · Mojave Desert',
      organism: 'kangaroo rat', organisms: 'kangaroo rats', place: 'the Mojave Desert',
      stepName: 'Generation', stepPlural: 'generations', steps: 20, base: 82, brood: 3, maxAge: 2,
      accuracy: 'An invented scenario using a real animal. Kangaroo rats really can live without drinking water, really have enlarged hearing chambers in their skulls, and really leap away from rattlesnake strikes. The events and numbers are made up for the model.',
      intro: 'Kangaroo rats hop on long back legs and get almost all their water from the seeds they eat. They come out at night, when snakes and owls are hunting too.',
      guide: ['This desert gets very little rain, and some years get none.', 'Summer days can be dangerously hot, but winter nights can freeze.', 'Snakes and owls hunt at night.', 'Lightning sometimes starts fires that leave the ground black.'],
      defaultMix: 'even',
      traits: [
        { id: 'kidney', name: 'Water-saving kidneys', noun: 'water saving', poly: true, variants: ['low', 'medium', 'high'], note: 'Highly efficient kidneys save water, but cost energy.' },
        { id: 'hearing', name: 'Hearing chambers', poly: true, variants: ['small', 'medium', 'large'], note: 'Large chambers hear the low sounds of a striking snake. They cost energy to build.' },
        { id: 'size', name: 'Body size', poly: true, variants: ['small', 'medium', 'large'], note: 'Small bodies shed heat and need less water; large bodies hold heat on cold nights.' },
        { id: 'fur', name: 'Fur shade', noun: 'fur', variants: ['sandy', 'tan', 'dark'], inherit: { mode: 'series', order: [2, 1, 0] }, real: 'In real rock pocket mice of the desert Southwest, dark fur (from the MC1R gene) is dominant over sandy fur.', note: 'Fur that matches the ground is harder for predators to see.' },
        { id: 'legs', name: 'Hind leg length', noun: 'hind legs', poly: true, variants: ['short', 'medium', 'long'], note: 'Long legs leap away from snake strikes, but cost energy to build.' }
      ],
      conditions: {
        normal: { name: 'Normal', s: { kidney: ['0', '0', '-'], legs: ['0', '0', '-'] } },
        crowded: { name: 'Crowded', text: 'Too many kangaroo rats for the seed supply. Small bodies need less food. Big hearing chambers cost energy to build, and energy is short.', s: { size: ['0', '0', '-'], hearing: ['0', '0', '-'] } },
        drought: { name: 'Drought', harsh: -30, births: 0.5, s: { kidney: ['--', '--', '++'], size: ['+', '0', '-'] } },
        heat: { name: 'Heat wave', harsh: -35, s: { size: ['++', '-', '--'], fur: ['+', '0', '-'] } },
        snakes: { name: 'Rattlesnakes', harsh: -35, s: { legs: ['--', '-', '++'], hearing: ['--', '-', '++'] } },
        fire: { name: 'Wildfire', harsh: -30, s: { fur: ['--', '-', '++'] } },
        freeze: { name: 'Cold snap', harsh: -40, s: { size: ['--', '-', '++'] } }
      },
      events: [
        { id: 'drought', cond: 'drought', window: [3, 5], duration: 2, warning: 2, title: 'Drought',
          warn: 'The winter rains never came. Forecasters expect at least two dry years.',
          now: 'No rain. Seeds are scarce and dry, and fewer babies are born.',
          hint: 'Which kidneys let an animal get by without drinking? Was the everyday cost worth it here?' },
        { id: 'heat', cond: 'heat', window: [8, 9], duration: 1, warning: 1, title: 'Heat wave',
          warn: 'A record heat wave is forecast for this summer.',
          now: 'Burrows are hot even at night. Shedding heat is everything.',
          hint: 'The heat wave and the cold snap favor opposite body sizes. What happened to a population where every animal was the same size?' },
        { id: 'snakes', cond: 'snakes', window: [10, 12], duration: 2, warning: 2, title: 'Rattlesnakes',
          warn: 'Sidewinder rattlesnakes are moving into the area.',
          now: 'Rattlesnakes are hunting near the burrows every night.',
          hint: 'Which traits help an animal notice and escape a strike? Were they in your population when the snakes came?' },
        { id: 'fire', cond: 'fire', window: [14, 15], duration: 1, warning: 1, title: 'Wildfire',
          warn: 'Dry lightning is in the forecast.',
          now: 'A fire burned the shrubs. The ground is black with ash.',
          hint: 'After the fire, which fur shade blended in? Were any of those animals still around?' },
        { id: 'freeze', cond: 'freeze', window: [17, 18], duration: 2, warning: 2, title: 'Cold snap',
          warn: 'An unusual cold pattern is moving in. Nights may freeze for weeks.',
          now: 'Freezing nights. Small bodies lose heat fast.',
          hint: 'The heat wave and the cold snap favor opposite body sizes. What happened to a population where every animal was the same size?' }
      ]
    }),

    S({
      game: { habitat: [
        { id: 'dunes', name: 'Plant dune grass', cost: 3, gens: 4, when: 'surge', harsh: 15,
          text: 'Grass holds the dunes together and slows storm water. Helps in a storm surge.' },
        { id: 'creek', name: 'Reopen the freshwater creek', cost: 3, gens: 4, when: 'salt', harsh: 15,
          text: 'Fresh water washes salt out of the marsh. Helps during saltwater tides.' },
        FOOD] },
      id: 'marsh', title: 'Salt Marsh: Rising Tides', subtitle: 'Meadow voles · Narragansett Bay, Rhode Island',
      organism: 'meadow vole', organisms: 'voles', place: 'a salt marsh on Narragansett Bay',
      stepName: 'Generation', stepPlural: 'generations', steps: 20, base: 74, brood: 3, maxAge: 2,
      accuracy: 'An invented scenario using a real animal and a local place. Meadow voles live in Rhode Island salt marshes and swim well. The traits are realistic, but the events and numbers are made up for the model.',
      intro: 'Meadow voles are small rodents that run through tunnels in the marsh grass. Twice a day the tide comes in. Storms, hawks and saltwater all put pressure on the marsh.',
      guide: ['This salt marsh floods twice a day at high tide. Big storms can push the sea much higher.', 'Hawks hunt low over the grass.', 'Very high tides sometimes turn the freshwater pools salty.', 'Some winters bring deep snow.'],
      defaultMix: 'even',
      traits: [
        { id: 'swim', name: 'Swimming ability', noun: 'swimming', poly: true, variants: ['weak', 'moderate', 'strong'], note: 'Strong swimmers survive floods, but the muscle costs energy every day.' },
        { id: 'climb', name: 'Climbing ability', noun: 'climbing', poly: true, variants: ['poor', 'fair', 'good'], note: 'Good climbers escape high water up grass stems, where hawks can see them.' },
        { id: 'salt', name: 'Salt tolerance', poly: true, variants: ['low', 'medium', 'high'], note: 'Some kidneys can handle salty water. That costs energy when fresh water is around.' },
        { id: 'size', name: 'Body size', poly: true, variants: ['small', 'medium', 'large'], note: 'Big bodies have stamina and stay warm; small ones hide easily.' },
        { id: 'fur', name: 'Fur shade', noun: 'fur', variants: ['light', 'brown', 'dark'], inherit: { mode: 'series', order: [1, 2, 0] }, real: 'In real voles and mice, brown (agouti) fur is dominant over solid dark fur, and pale colors are recessive.', note: 'Brown blends with marsh grass; light blends with snow.' }
      ],
      conditions: {
        normal: { name: 'Normal', s: { swim: ['0', '0', '-'], salt: ['0', '0', '-'], fur: ['-', '0', '0'] } },
        crowded: { name: 'Crowded', text: 'Crowded voles spread disease and draw hawks to the marsh. Small, well-hidden voles do better.', s: { fur: ['-', '0', '-'], size: ['0', '0', '-'] } },
        surge: { name: 'Storm surge', harsh: -30, s: { swim: ['--', '--', '++'], climb: ['-', '-', '+'], size: ['-', '0', '+'] } },
        hawks: { name: 'Hawks', harsh: -35, s: { fur: ['--', '++', '-'], climb: ['+', '0', '--'], size: ['+', '0', '-'] } },
        salt: { name: 'Saltwater tides', harsh: -30, s: { salt: ['--', '--', '++'] } },
        snow: { name: 'Snowy winter', harsh: -15, s: { fur: ['++', '--', '--'], size: ['--', '-', '+'] } }
      },
      events: [
        { id: 'surge', cond: 'surge', window: [4, 6], duration: 1, warning: 1, title: 'Storm surge',
          warn: 'A hurricane is heading up the coast toward Narragansett Bay.',
          now: 'The storm pushed the sea far over the marsh. Everything is under water.',
          hint: 'Which voles could get through deep water? Was the everyday cost worth carrying some of them?' },
        { id: 'hawks', cond: 'hawks', window: [8, 10], duration: 2, warning: 2, title: 'Hawks',
          warn: 'Northern harriers (marsh hawks) are nesting nearby this year.',
          now: 'Hawks are gliding low over the marsh all day.',
          hint: 'Brown fur hid voles from hawks but stood out on snow. Climbing helped in the flood but hurt with hawks around. What kind of population handles both?' },
        { id: 'salt', cond: 'salt', window: [12, 14], duration: 2, warning: 1, title: 'Saltwater tides',
          warn: 'Very high "king tides" are expected. They may flood the freshwater pools with seawater.',
          now: 'The freshwater pools have turned salty.',
          hint: 'Only one trait really mattered. Did your population still have it, or had normal years made it rare?' },
        { id: 'snow', cond: 'snow', window: [17, 18], duration: 1, warning: 1, title: 'Snowy winter',
          warn: 'A snowy winter is forecast.',
          now: 'Deep snow covers the marsh.',
          hint: 'Brown fur hid voles from hawks but stood out on snow. What kind of population handles both?' }
      ]
    })
  ];

  if (typeof module !== 'undefined' && module.exports) module.exports = SCENARIOS; else root.NS_SCENARIOS = SCENARIOS;
})(this);
