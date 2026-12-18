# Natural Selection Lab: model spec (DRAFT for review)

**Status:** draft, written before any app code, for review with Mom.
Nothing here is final. The **+/− tables** are the part that most needs a science teacher's eye.
The exact numbers (how harsh each event is, how many babies) will be tuned in the next stage.
If tuning changes any + or − symbol, I'll list the change for you to check.

> **Revision 2 (after the first test run).** The 60-animal cap is gone. Populations now grow freely, and
> crowding and very small numbers act as selection pressures (section 2). Numbers were retuned, and some +/− symbols changed;
> they're all listed in **section 7a**. The per-scenario tables in section 3 are from the first draft. The live tables are in
> teacher mode (`?teacher=1`), which reads them straight from the app's data, so that's the version to check.
> Section 9 is a proposal for a separate game-like mode, for you to decide on before I build anything.

**Where this file lives:** `family/natural-selection-lab/dev/`. The whole site is published as is,
so once the branch is merged this file can be reached by its URL, and the repo is public anyway.
Nothing in it is secret. It does show the effects tables, which students could find if they went looking.
Teacher mode shows the same tables, so this isn't a new risk. If you'd rather keep it off the site,
I can move it out of the repo before merging.

---

## 1. What students should take away

1. Individuals in a population **vary** in their traits.
2. Traits are **inherited**: offspring get their traits from their parents.
3. The **environment** decides which individuals survive and have more offspring.
4. Over generations, **the mix of traits in the population shifts** (trait frequencies change).
5. **No individual changes its traits** because it "needs" to. Populations change; individuals don't.
6. Which variant is "good" **depends on the environment**. When the environment changes, the best variant can change.
   A population with variation can make it through a change that would wipe out a population where everyone is alike.

**Likely standards (please check):** MS-LS4-4 (natural selection explanation), MS-LS4-6 (math models of trait
frequency change), MS-LS3-1 (inherited variation, mutations), MS-LS2-4 (changes to ecosystem affect populations).
Practices: constructing explanations (CER), using mathematical and computational thinking, analyzing data.

### How the model guards against the "they adapted because they needed to" misconception

- **Every individual's traits are fixed for life.** The app never shows an individual's trait changing. In scenarios where animals
  live more than one generation, students can follow one individual and see its traits stay the same.
- **Mutation is random.** A mutation is rare (about 1 in 100 per trait per offspring), and it is just as likely to go in an unhelpful
  direction as a helpful one. It is never more likely because the environment "calls for" it.
- **Gene flow brings new individuals.** The field-biologist action adds migrants from a neighboring population.
  It never changes the animals already there.
- **Wording rules for all app text:** say *survived*, *had more offspring*, *became more common in the population*.
  Never say *evolved to*, *adapted to*, *needed to*, *tried to*, or *learned to* about an individual or a population.
- **The main charts show the population** (how common each variant is), not one animal.

---

## 2. How the simulation works (all scenarios)

### The population
- **Founders:** students start the population with **40 individuals**.
- **Traits:** each scenario has 5–6 traits. Each trait has **3 variants** (for example: thin / medium / thick fur).
- **Founding mix:** for each trait, students choose how common each variant is, in steps of 10%.
  Examples: "all thick", "mostly thick, some of each", "even mix", "half thin, half thick".
  This is where students decide **how much variation** to start with.
- **No population limit.** The population can grow as big as survival and births allow. Instead of a cap, there are
  **thresholds**. Crossing one changes the conditions, the same way an event does:

| Population (start of a generation) | Condition | What it does |
|---|---|---|
| fewer than 10 | **Too few** | finding a mate is hard: ×0.75 babies |
| 10–80 | **Healthy size** | nothing extra |
| 81–120 | **Crowded** | ×0.6 babies, plus the scenario's own crowding effects on traits (below) |
| over 120 | **Overcrowded** | ×0.3 babies, everyone −5, and the crowding trait effects count **double** |

  Each scenario has a **Crowded** column in its effects table. It only ever **harms** (for example, big bodies need more food
  when food is short; voles with light or dark fur both do worse when crowding spreads disease). So crowding is real selection,
  not just a number limit. Because births drop sharply, populations level off by themselves, usually around 80–150.
- **Percentages are what matter.** A big population has more births, deaths and survivors than a small one.
  The app shows percentages everywhere (survival rate, % of the population with each variant) so students compare fairly.
  There's still a hidden safety limit of 800 to keep the page fast; normal play never comes close.

### Each generation, in order
1. **Event check.** Any environmental event that starts this generation takes effect (see "Events").
2. **Survival.** Each individual has a chance to survive, based on its traits and the current conditions (see the next section).
   Then a random draw decides whether it actually survives. A well-suited individual usually survives, but not always.
   A poorly suited one usually dies, but not always.
3. **Reproduction.** Survivors pair up at random. Each pair has babies. The scenario sets the average number,
   and some events and traits change it (for example, a drought means fewer or no babies).
4. **Inheritance (revision 3: Mendelian genetics).** Every individual has **two alleles per trait**, its genotype.
   A baby gets one allele from each parent, picked at random (law of segregation), separately for each trait (independent assortment).
   The genotype decides the variant it shows, its phenotype, by the trait's inheritance pattern (see section 11).
   Survival and effects work on phenotypes, as before. A recessive allele can hide in heterozygous carriers and reappear later.
5. **Mutation.** About 1 time in 200 per allele (so about 1 in 100 per trait per baby), an allele changes to a neighboring
   allele, in a random direction.
6. **Aging.** Adults that have reached the species' lifespan in the model die after breeding.
   (Moths: 1 generation. Lemmings, kangaroo rats, voles: 2. Finches: 4.)
7. **Crowding is checked at the start of each generation** (step 1), using the population size then, and it applies
   as a condition during steps 2–3. See "No population limit" above.

### How the survival chance is figured
Each scenario has a **normal survival chance** (for example 78%). Then:
- Each **event** makes life harder for everyone: it subtracts points ("harshness"), for example −50.
- Each **trait variant** adds or subtracts points depending on the conditions right now:

| Symbol | Meaning | Points |
|---|---|---|
| **++** | big help | +25 |
| **+** | some help | +12 |
| **0** | no effect here | 0 |
| **−** | some harm | −12 |
| **−−** | big harm | −25 |
| **+++ / −−−** | used only for moth color under soot | ±37 |

The "Normal" column in each table below is **always on**: it's the everyday cost or benefit of a variant.
Event columns are added on top while the event lasts. The chance never goes below 2% or above 95%.

**Worked example (finch, 1977 drought).** Normal chance 80. Drought harshness −50 → 30.
A bird with a **deep** beak gets +++ in the drought (+37) but − in normal times (−12). A **large** body gets + (+12).
Total 80 − 50 + 37 − 12 + 12 = **68% chance**. A shallow-beaked bird: 80 − 50 − 37 + 12 = **5%**.
An all-medium bird: 80 − 50 − 12 = **18%**. (The drought's beak effect is the strongest in the model on purpose:
it's the real headline result, and the tutorial needs it to stand out from chance.)

### Extinction
If fewer than 2 individuals survive a generation, the population can't reproduce. The run ends, and the
post-mortem explains what happened. Extinction is a result to learn from, not a "game over" screen.
Students can rerun the same scenario with the same random seed and try again.

### Events and warnings
- Each scenario has a set list of events. Each event has a **window** of generations it can start in.
  The random seed picks the exact generation, so two runs can differ in timing but not in which events happen.
  (The finch tutorial uses fixed real years.)
- An **event card** appears **1 or 2 generations before** the event, in plain language
  ("Forecasters expect a winter much colder than usual"). It never names the numbers or says which variant will do well.
- Some events last more than one generation.

### Field biologist actions (interventions)
- **Budget: 3 actions per run.** Each action brings **6 migrants** from a neighboring population.
  The student picks **one trait variant** that all 6 migrants carry (for example "thick fur"). Their other traits are random.
- Students can act between any two generations, usually after reading a warning card.
- The app frames this truthfully: **"You can change who is in the population. The environment decides who survives."**
- **Control run:** students are asked to do one run with no actions first (or alongside), so they have a comparison.
  The report asks them to compare the control and intervention runs.

### Randomness and seeds
- Every run has a **seed** (a number shown in small type). The same seed + the same choices = the exact same run.
- "Rerun with the same seed" lets students change one choice and see what that choice did. This is a fair test.
- Teacher mode can lock the seed so the whole class gets the same events at the same times.

### What students see vs. what's hidden
- **Before and during the run:** the Habitat Guide (hints in words), event cards, the population as icons,
  and charts of how common each variant is over the generations.
- **Hidden until the run ends:** the +/− tables and the numbers. The post-mortem reveals the table for that scenario.
- **Teacher mode** shows the table from the start.

---

## 3. Scenarios

Each scenario below has the organism, the traits, the Habitat Guide (what students read before founding),
the effects table, the events, and "what might have helped" hints for the post-mortem.
Each trait is also marked with its role in the design:
- **Conflict:** different events favor different variants, so keeping **variation** pays off.
- **Steady:** the events agree on a best variant. Picking it pays off, but it has an everyday cost.
- **Minor:** matters little in this habitat. It drifts by chance, which is a useful thing to notice.

---

### 3.1 Tutorial: Medium ground finches, Daphne Major (Galápagos), 1975–1986

**Accuracy label shown in the app:** "Based on Peter and Rosemary Grant's long-term study of finches on Daphne Major.
The 1977 drought and the 1983 El Niño really happened. This is a simplified model. Its numbers are modeled, not real field data."

**Real facts the tutorial is built around (please double-check against your sources):**
- In the 1977 drought, very little rain fell, plants made few seeds, and the finches did not breed. Small, soft seeds ran out first.
  What remained were large, hard seeds (such as *Tribulus*) that only birds with deep, strong beaks could crack.
- Most of the medium ground finches died (roughly 85%; about 1,200 down to under 200).
  Survivors were, on average, larger with deeper beaks, and their offspring's average beak depth was a few percent deeper.
- After the very wet El Niño of 1982–83, small soft seeds became common. In the dry years that followed, **smaller** birds with
  **smaller** beaks did better, so selection went the other way.
- A good classroom companion: HHMI BioInteractive's *The Beak of the Finch* film and data activities.

**One generation = one year (breeding season).** Finches live several years, so some adults carry over.
The app's step counter says "Year" in this scenario.

**Settings:** 12 years. Normal survival 80%. About 2 babies per pair per year. Lifespan in the model: 4 years.

**Traits**

| Trait | Variants | Role | Biology note |
|---|---|---|---|
| Beak depth | shallow / medium / deep | Conflict | Deep beaks crack big hard seeds but handle tiny seeds slowly. |
| Body size | small / medium / large | Conflict (minor) | Larger birds survived the drought better; smaller birds did better in the small-seed years. |
| Wing length | short / medium / long | Minor | Measured by the Grants; not a main factor in these events. |
| Leg length | short / medium / long | Minor | Same. |
| Tail length | short / medium / long | Minor | Same. |

**Effects table**

| Trait | Variant | Normal year | 1977 drought | 1983 El Niño | 1984–85 small-seed years |
|---|---|---|---|---|---|
| Beak depth | shallow | + | −− | 0 | + |
| | medium | 0 | 0 | 0 | 0 |
| | deep | − | ++ | 0 | −− |
| Body size | small | 0 | − | 0 | + |
| | medium | 0 | 0 | 0 | 0 |
| | large | 0 | + | 0 | − |
| Wing, leg, tail | all | 0 | 0 | 0 | 0 |
| **Harshness** | | — | −65, **no breeding** | 0, **twice the babies** | −40 |

**Events:** drought in 1977 (warning in 1976: "The rainy season is late, and seed plants are drying up"); El Niño in 1983
(warning in 1982); small-seed years 1984–85 (warning in 1983).

**Tutorial flow:** the founding mix defaults to "lots of variation" like the real island, so students first see the drought shift beak depth.
Then they try a uniform population to see the difference. The tutorial teaches the controls one at a time.

**Habitat Guide:** "Daphne Major is a tiny, dry island. Finches here eat seeds. In wet years there are lots of small, soft seeds.
In dry years the small seeds run out first, and what's left are big, hard seeds. Some years are much wetter or drier than others."

**What might have helped (post-mortem hints):**
- Drought: "Which birds could still eat the seeds that were left? Look at beak depth for the survivors."
- Small-seed years: "Was the beak that helped in 1977 still helping in 1985? What happened to birds with shallow beaks?"

---

### 3.2 The peppered moth, Manchester, England (compressed timeline)

**Accuracy label:** "Based on the real peppered moth. Light and dark moths really did change in frequency as soot darkened tree bark
and then as air got cleaner. The other events and traits are added for the model, and the timeline is squeezed:
the real change took about 50 moth generations each way."

**Real facts it's built around (please check):** three wing forms exist: light *typica*, speckled *insularia*, and dark *carbonaria*.
The dark form was first recorded near Manchester in 1848 and was about 98% of moths there by the 1890s.
Birds eat moths resting on bark, and they find the ones that don't match the bark more easily.
After clean-air laws (UK Clean Air Act 1956), soot and the bare dark bark went away, lichens returned, and the dark form became rare again.
Field work by Michael Majerus (2001–2007) confirmed bird predation as the main cause.

**Simplification to note for students:** in real moths the dark color is dominant (one copy is enough). This model skips dominance:
each baby simply gets the color of one parent.

**One generation = one year** (peppered moths have one generation per year). Adults die after breeding.

**Settings:** 24 generations. Normal survival 70%. About 4 surviving offspring per pair. Larger moths lay more eggs.

**Traits**

| Trait | Variants | Role | Biology note |
|---|---|---|---|
| Wing color | pale / speckled / dark | Conflict | Camouflage on lichen-covered vs. soot-covered bark. |
| Body size | small / medium / large | Conflict | Large females lay more eggs (×1.25; small ×0.8) but need more food as caterpillars. |
| Emergence time | early / mid / late | Conflict | When adults come out in spring. A late frost hurts early moths; a hot, dry summer hurts late caterpillars. |
| Hearing | dull / average / keen | Steady | Many moths can hear bat calls. Keen hearing saves moths from bats but makes them stop and hide at every sound, cutting into mating time. |
| Wing length | short / medium / long | Minor | Long-winged moths fly farther each night: they meet more bats, but in a dry summer they can reach fresh leaves to lay eggs on. *(Changed after the first draft: short wings were never worse anywhere, which broke the "no variant is best everywhere" rule.)* |

**Effects table**

| Trait | Variant | Normal (lichen bark) | Soot years | Late frost | Bats arrive | Hot, dry summer |
|---|---|---|---|---|---|---|
| Wing color | pale | + | −−− | 0 | 0 | 0 |
| | speckled | 0 | − | 0 | 0 | 0 |
| | dark | −− | +++ | 0 | 0 | 0 |
| Body size | small | 0 (fewer eggs) | 0 | − | 0 | + |
| | medium | 0 | 0 | 0 | 0 | 0 |
| | large | 0 (more eggs) | 0 | + | 0 | − |
| Emergence | early | 0 | 0 | −− | 0 | ++ |
| | mid | 0 | 0 | − | 0 | − |
| | late | 0 | 0 | ++ | 0 | −− |
| Hearing | dull | + | 0 | 0 | −− | 0 |
| | average | 0 | 0 | 0 | 0 | 0 |
| | keen | − | 0 | 0 | ++ | 0 |
| Wing length | short | 0 | 0 | 0 | + | − |
| | medium | 0 | 0 | 0 | 0 | 0 |
| | long | 0 | 0 | 0 | − | + |
| **Harshness** | | — | 0 (color only) | −45 | −45 | −45 |

Under soot, the Normal and Soot columns add together: pale ends up −25, speckled −12, dark +12.

**Events**
- **Soot years:** start in generation 3–4 and last 12 generations. Warning 2 generations ahead ("New factories are opening near the woods").
  When soot ends, a card announces cleaner air: "New laws cut smoke from factories. Lichens slowly grow back on the trees."
- **Late frost:** 1 generation, sometime in generations 6–10. Warning 1 ahead.
- **Bats arrive:** a bat colony moves in for 2 generations, sometime in generations 11–15. Warning 2 ahead.
- **Hot, dry summer:** 1 generation, sometime in generations 18–22. Warning 1 ahead.

**Habitat Guide:** "These woods have pale, lichen-covered trees, and birds hunt moths resting on the bark by day.
Industry is growing in the area. Spring weather here is unpredictable, and some summers are hot and dry.
Bats hunt flying moths at night."

**What might have helped:**
- Soot: "Did your population still have any dark moths when the soot came? Where could new dark moths come from?"
- After soot: "When the bark turned pale again, were there pale moths left to make a comeback?"
- Frost / heat: "These two events favor opposite emergence times. What kind of population can handle both?"

---

### 3.3 Original: Tundra, brown lemmings ("Wild Winters")

**Accuracy label:** "An invented scenario using a real animal. Brown lemmings live in the Arctic tundra and spend winter under the snow.
The traits are realistic, but the events and numbers are made up for the model."

**Why brown lemmings, not collared lemmings:** collared lemmings turn white and grow bigger claws **every winter**. That's one animal
changing, which is exactly the idea we're trying to keep out. Brown lemmings keep the same coat all year.

**Settings:** 20 generations. Normal survival 78%. About 3 babies per pair (changed by litter size). Lifespan in the model: 2 generations.

**Traits**

| Trait | Variants | Role | Biology note |
|---|---|---|---|
| Fur thickness | thin / medium / thick | Conflict | Thick fur keeps heat in; in a warm spell it overheats the animal. |
| Body size | small / medium / large | Minor | Larger bodies lose heat more slowly and dig better; smaller ones hide more easily. |
| Coat shade | dark / medium / pale | Conflict | Camouflage: dark on bare tundra, pale on snow. |
| Claw size | small / medium / large | Steady | Big claws dig through hard, icy snow to reach plants, but cost energy to grow. |
| Fat reserves | low / medium / high | Conflict | Fat gets an animal through deep cold but makes it slower to escape predators. |
| Litter size | small / medium / large | Minor | Large litters mean more babies (×1.3; small ×0.7), but mothers struggle to feed them in deep cold. |

**Effects table**

| Trait | Variant | Normal | Deep cold (2 gens) | Early melt | Ice crust | Snowy owl year (2 gens) |
|---|---|---|---|---|---|---|
| Fur | thin | 0 | −− | ++ | 0 | 0 |
| | medium | 0 | − | 0 | 0 | 0 |
| | thick | − | ++ | −− | 0 | 0 |
| Body size | small | 0 | − | 0 | − | + |
| | medium | 0 | 0 | 0 | 0 | 0 |
| | large | 0 | + | 0 | + | − |
| Coat shade | dark | 0 | 0 | ++ | 0 | −− |
| | medium | 0 | 0 | − | 0 | − |
| | pale | 0 | 0 | −− | 0 | ++ |
| Claws | small | 0 | 0 | 0 | −− | 0 |
| | medium | 0 | 0 | 0 | 0 | 0 |
| | large | − | 0 | 0 | ++ | 0 |
| Fat | low | + | −− | 0 | − | + |
| | medium | 0 | 0 | 0 | 0 | 0 |
| | high | − | ++ | 0 | + | − |
| Litter size | small | 0 (fewer babies) | + | 0 | 0 | 0 |
| | medium | 0 | 0 | 0 | 0 | 0 |
| | large | 0 (more babies) | − | 0 | 0 | 0 |
| **Harshness** | | — | −50 | −50 | −50 | −50 |

**Events**
- **Deep cold:** 2 generations, starting in generation 4–6. Warning 2 ahead ("The fall is turning cold early. Forecasters expect brutal winters.").
- **Early melt:** 1 generation, in generations 8–10. Warning 1 ahead ("A warm spring is coming. The snow will be gone weeks early and the
  ground will be bare and brown.").
- **Ice crust:** 1 generation, in generations 12–14. Warning 1 ahead ("Winter rain is forecast. It will freeze into a hard ice layer over the plants.").
- **Snowy owl year:** 2 generations, in generations 16–17. Warning 2 ahead ("Owls are gathering. Snow will linger late into spring.").

**Habitat Guide:** "Winters here are long and can get colder than usual. Some springs warm up early and the snow vanishes fast;
other years it lingers. Sometimes winter rain freezes into ice over the plants. Predators like snowy owls come and go."

**What might have helped:**
- Deep cold: "Which traits keep heat in? Did your population have them when the cold came?"
- Early melt vs. owl year: "One of these favored dark coats and the other favored pale. What would a population need to handle both?"
- Ice crust: "Only one trait really mattered. Was it worth having some individuals with it, even though it costs energy in normal years?"

---

### 3.4 Original: Desert, kangaroo rats ("The Dry Years")

**Accuracy label:** "An invented scenario using a real animal. Kangaroo rats really can live without drinking water, really do have
enlarged hearing chambers in their skulls, and really do leap away from rattlesnake strikes. The events and numbers are made up for the model."

**Settings:** 20 generations. Normal survival 78%. About 3 babies per pair. Lifespan in the model: 2 generations.

**Traits**

| Trait | Variants | Role | Biology note |
|---|---|---|---|
| Water-saving kidneys | low / medium / high | Steady | High-efficiency kidneys let a kangaroo rat get all its water from seeds, but they cost energy. |
| Hearing chamber size | small / medium / large | Steady | Larger chambers hear the low sounds of a snake or owl. They take up skull space and energy. |
| Body size | small / medium / large | Conflict | Small bodies shed heat and need less water; large bodies hold heat on freezing nights. |
| Fur shade | sandy / tan / dark | Conflict | Camouflage: sandy on sand, dark on burned ground. |
| Hind leg length | short / medium / long | Steady | Long legs leap away from snake strikes but cost energy to build. |

**Effects table**

| Trait | Variant | Normal | Drought (2 gens) | Heat wave | Rattlesnakes (2 gens) | Wildfire | Cold snap (2 gens) |
|---|---|---|---|---|---|---|---|
| Kidneys | low | 0 | −− | 0 | 0 | 0 | 0 |
| | medium | 0 | − | 0 | 0 | 0 | 0 |
| | high | − | ++ | 0 | 0 | 0 | 0 |
| Hearing | small | 0 | 0 | 0 | −− | 0 | 0 |
| | medium | 0 | 0 | 0 | 0 | 0 | 0 |
| | large | − | 0 | 0 | ++ | 0 | 0 |
| Body size | small | 0 | + | ++ | 0 | 0 | −− |
| | medium | 0 | 0 | − | 0 | 0 | − |
| | large | 0 | − | −− | 0 | 0 | ++ |
| Fur shade | sandy | + | 0 | 0 | 0 | −− | 0 |
| | tan | 0 | 0 | 0 | 0 | − | 0 |
| | dark | − | 0 | 0 | 0 | ++ | 0 |
| Hind legs | short | 0 | 0 | 0 | −− | 0 | 0 |
| | medium | 0 | 0 | 0 | 0 | 0 | 0 |
| | long | − | 0 | 0 | ++ | 0 | 0 |
| **Harshness** | | — | −45, **half the babies** | −50 | −50 | −50 | −50 |

**Events:** drought (generations 3–5 start, 2 gens, warning 2), heat wave (8–9, 1 gen, warning 1), rattlesnakes move in (10–12, 2 gens, warning 2),
wildfire (14–15, 1 gen, warning 1: "Dry lightning is in the forecast"), cold snap (17–18, 2 gens, warning 2).

**Habitat Guide:** "This desert gets very little rain, and some years get none. Summer days can be dangerously hot,
but winter nights can freeze. Snakes and owls hunt at night. Lightning sometimes starts fires that leave the ground black."

**What might have helped:**
- Drought: "Which kidneys let an animal get by without drinking? Was the everyday cost worth it here?"
- Heat wave vs. cold snap: "These favor opposite body sizes. What happened to a population where every animal was the same size?"
- Wildfire: "After the fire, which fur shade blended in? Were any of those animals still around?"

---

### 3.5 Original: Coastal salt marsh, meadow voles, Narragansett Bay ("Rising Tides")

**Accuracy label:** "An invented scenario using a real animal and a local place. Meadow voles live in Rhode Island salt marshes and swim well.
The traits are realistic, but the events and numbers are made up for the model."

**Settings:** 20 generations. Normal survival 78%. About 3 babies per pair. Lifespan in the model: 2 generations.

**Traits**

| Trait | Variants | Role | Biology note |
|---|---|---|---|
| Swimming ability | weak / moderate / strong | Steady | Strong swimmers survive flooding, but the muscle costs energy every day. |
| Climbing ability | poor / fair / good | Conflict | Good climbers escape high water up grass stems, but there they're easy targets for hawks. |
| Salt tolerance | low / medium / high | Steady | Some animals' kidneys can handle salty water. That costs energy when there's fresh water around. |
| Body size | small / medium / large | Conflict | Big bodies have more stamina and stay warm; small ones hide from hawks more easily. |
| Fur shade | light / brown / dark | Conflict | Camouflage: brown in marsh grass, light on snow. |

**Effects table**

| Trait | Variant | Normal | Storm surge | Hawks (2 gens) | Saltwater tides (2 gens) | Snowy winter |
|---|---|---|---|---|---|---|
| Swimming | weak | 0 | −− | 0 | 0 | 0 |
| | moderate | 0 | − | 0 | 0 | 0 |
| | strong | − | ++ | 0 | 0 | 0 |
| Climbing | poor | 0 | − | + | 0 | 0 |
| | fair | 0 | 0 | 0 | 0 | 0 |
| | good | 0 | + | −− | 0 | 0 |
| Salt tolerance | low | 0 | 0 | 0 | −− | 0 |
| | medium | 0 | 0 | 0 | − | 0 |
| | high | − | 0 | 0 | ++ | 0 |
| Body size | small | 0 | − | + | 0 | −− |
| | medium | 0 | 0 | 0 | 0 | 0 |
| | large | 0 | + | − | 0 | + |
| Fur shade | light | − | 0 | −− | 0 | ++ |
| | brown | 0 | 0 | ++ | 0 | −− |
| | dark | 0 | 0 | − | 0 | −− |
| **Harshness** | | — | −45 | −40 | −45 | −45 |

**Events:** storm surge (generations 4–6, 1 gen, warning 1: "A hurricane is heading up the coast"), northern harriers (hawks) arrive
(8–10, 2 gens, warning 2), saltwater king tides flood the freshwater pools (12–14, 2 gens, warning 1), snowy winter (17–18, 1 gen, warning 1).

**Habitat Guide:** "This salt marsh floods twice a day at high tide. Big storms can push the sea much higher.
Hawks hunt low over the grass. Very high tides sometimes turn the freshwater pools salty. Some winters bring deep snow."

**What might have helped:**
- Storm surge: "Which voles could get through deep water? Was the everyday cost worth carrying some of them?"
- Hawks vs. snow: "Brown fur hid voles from hawks but stood out on snow. What kind of population handles both?"
- Climbing: "Climbing helped in the flood but hurt with hawks around. Look at when each one happened."

---

## 4. Post-mortem (end of every run)

- **Summary:** how many generations the population lasted, and the population size over time with event bands shaded.
- **Biggest hit:** the event with the largest population drop, and which variant became much more or less common during it.
- **What changed:** for each trait, the starting and ending frequencies, with the biggest shifts highlighted.
- **The effects table** for this scenario, revealed now (only the columns for events that happened).
- **What might have helped:** the hints above, shown for the events that hurt most. They point to *how* to think, not to an answer.
- **Buttons:** rerun the same scenario with the same seed, change the founding mix, or try a different scenario.

## 5. Lab report (built into the lab)

The report's sections come from one config object, so the format can change without touching the simulation.

1. **Prediction (before founding):** for each trait, "I think ___ will help because ___." Plus a guess at how many generations the population will last.
2. **Data (captured automatically):** founding mix, seed, events, the frequency charts, and population size. Students pick 2–3 generations to cite
   ("In generation 4, before the cold, 20% had thick fur; in generation 7 it was 65%.").
3. **Claim–Evidence–Reasoning:** with sentence starters.
   Claim: "The population changed because ___." Evidence: "In generation ___, ___% of the population ___." Reasoning: "This happened because individuals with ___ were more likely to ___."
4. **Control vs. intervention:** compare a run with no actions to a run with field-biologist actions.
5. **Reflection (targets the misconception):**
   - "Did individual animals change, or did the population change? Use your data."
   - "Where did the variants that helped come from? Could the animals have grown them because they needed them?"
   - "Was there any trait choice that was best in every environment? Explain."
   - "Why did having variation help (or not help) your population?"
- **Name** field: optional, used only on the printout, never stored.
- **Output:** "Copy report" (formatted text that pastes cleanly into Google Docs or Classroom) and "Print / Save as PDF."

## 6. Teacher mode (`?teacher=1`)

This mode isn't secret: anyone who adds `?teacher=1` to the address can open it.
- Pick the scenario for the class and lock the seed (it shows a short link or code to give students).
- Show the effects table and the event schedule up front.
- Change the number of field-biologist actions (0–5) and turn the control-run requirement on or off.
- Stores no student data.

## 7. Balance check (the app's own engine, 1,000 runs per scenario, revision 2)

Run with `node family/natural-selection-lab/dev/balance.cjs`. "Full" = the population survived every generation.

| Strategy | Finch | Moth | Tundra | Desert | Marsh |
|---|---|---|---|---|---|
| Random student choices | 89% | 51% | 18% | 23% | 27% |
| Even mix on every trait | 99% | 69% | 26% | 30% | 38% |
| "Medium" on every trait | 100% | 52% | 20% | 44% | 41% |
| Best-on-average variant, all the same | 66% | 0% | 58% | 45% | 40% |
| Reads the guide + acts on warnings | 100% | 71% | 78% | 64% | 64% |

**What this shows:**
- In every main scenario, the careful strategy beats every fixed rule. "Best on average" fails completely in the moth.
- The finch tutorial is meant to be survivable (the real finches made it); its job is to show the drought shifting beak depth.
- Every event now leaves a clear trait signal: in each event generation, the best variant of the key trait survives 25–55 points more
  often than the worst. Before this revision, crowding stacked on top of events pushed everyone to the 2% floor, and the
  "Look closer" panel would have said "mostly luck."
- The moth is a little easier than the 20–45% target for random play; I left it because its events are the most realistic ones.

### 7a. Changes since the first draft (please check the biology)

| Scenario | Change | Why |
|---|---|---|
| All | New **Crowded** column (harm only): finch small body −; moth large body −; lemming low fat −, large litter −; kangaroo rat large body −, large hearing chambers −; vole light and dark fur −, large body − | crowding as selection, replacing the cap |
| All | Babies per pair: finch 2, moth 4, others 3. Normal survival: finch 80, moth 70, tundra and marsh 74, desert 82 | slower recovery after events, so they matter |
| Finch | Drought: harshness −50; beak −−− / − / +++ (was −− / 0 / ++); body size 0 / 0 / + (was − / 0 / +) | make the beak shift the clear lesson |
| Moth | Harshness: frost −35, bats −25, hot summer −30 | events were near the 2% floor for everyone |
| Tundra | All events −35. Deep cold: medium fur now −− (was −). Owl year: medium coat now −− (was −) | "all medium" was too safe |
| Desert | Normal: dark fur and large hearing chambers no longer cost anything every generation. Heat wave adds fur: sandy +, dark −. Crowded: large hearing chambers − ("cost energy"). Rattlesnakes: medium hearing now − (was 0). Harshness: drought −30, heat −35, snakes −35, fire −30, cold −40 | a no-variation "specialist" population was winning 99% |
| Marsh | Storm surge: medium swimming now −− (was −). Harshness: surge −30, hawks −35, salt −30, snow −15 | snowy winter killed nearly everyone, with no signal |

## 8. Questions for Mom

1. **Standards:** are MS-LS4-4, LS4-6, LS3-1 and LS2-4 the right ones for your unit? Anything your district emphasizes?
2. **Biology check:** do any traits or +/− effects seem wrong or confusing for 8th graders? Especially moth hearing and emergence time,
   lemming fat and litter size, and vole climbing.
3. **Simplifications:** the model has no males and females (any two survivors can pair) and no dominant or recessive traits
   (each trait comes from one parent). OK for this unit, or do you want dominance in the moth scenario since LS3 covers it?
4. **Time:** one or two class periods. Is the tutorial plus one other scenario about right? Each run takes about 5–10 minutes.
5. **Interventions:** is 3 migrant groups per run the right amount? Should the control run be required?
6. **Report format:** does the Prediction / Data / CER / Reflection structure match how your students write labs?
   Do you have a template to match?
7. **Extinction:** comfortable with populations dying out, framed as data to learn from?
8. **Naming:** "generation" everywhere, but "year" for the finches. Is that clear enough?
9. **Crowding effects (new):** do the Crowded columns in section 7a make sense? Is "Too few means fewer babies" OK to show without
   getting into inbreeding?
10. **Game mode (section 9):** now built; questions at the end of section 9.

## 9. Field Station: the game mode (built, for review)

**Why separate:** the lab has to stay a fair experiment: students change one thing, rerun the same seed and compare.
More player control makes it more fun, but it also blurs what caused the result, and it risks the
"the animals adapted because I helped them" idea. So the extra control lives in its own mode, clearly labeled as a game.
**Game runs never go into the lab report.** The game has its own live run, so starting a game never disturbs a lab run.

**Where students find it:** a "Field Station: the game" box on the home page, and a "Play Field Station (game)" button on the
lab results page. Teachers can turn it off for a class link (Teacher tools checkbox, which adds `&game=0`).

**How it plays:**
- Same scenarios, same engine. Runs are 1.5× as long (finch 18 years, moth 36 generations, the others 30).
  The scenario's events come round a second time, at new times picked by the seed. Warnings still come first.
- Students start with **6 research points** and earn more each generation: **3** at a healthy size, **1** when crowded or too few,
  **0** when overcrowded. So a population that grows out of control earns nothing.
- **Score:** 10 per generation survived, plus 5 for every variant still in the population at the end (at least 5% of it).
  Keeping variation is the skill the score rewards. The results screen shows the variation kept, what they spent points on,
  and the events, hardest first, with the same hints as the lab.

**Actions** (each changes the **environment** or **who is in the population**, never an animal's traits):

| Action | Cost | What it does | Catch |
|---|---|---|---|
| Habitat: 2 per scenario, tied to one event (e.g. finch: protect cactus patches → drought; tundra: snow fences → deep cold, take down fence posts → owls) | 3 | for 4 generations, that event is 15 points less harsh if it happens | it's insurance: wasted if the event doesn't come in time |
| Finch: scatter small seeds | 2 | 3 generations: +5 for everyone, and favors shallow beaks | works against deep beaks, which a drought needs |
| Moth: clean-air rules | 4 | 6 generations: during soot years, pale moths ++ and dark −− | works against a dark population |
| Plant more food plants (all scenarios) | 2 | 3 generations: ×1.3 babies | the population gets crowded sooner |
| Bring in migrants | 3 | 6 migrants with a chosen variant, other traits random (like the lab) | migrants' other traits may be bad right now |
| Wildlife corridor | 5 | 2 random migrants each generation for 5 generations | no say in their traits |
| Captive breeding (**MS-LS4-5**) | 4 | next generation, up to 8 animals with a chosen variant are kept safe and breed only with each other, so their babies carry it | their other traits come along too: breeding for one trait can narrow the others |

Every action card in the shop says the same rule as the lab: *You can change the habitat or who is in the population.
The environment decides who survives. No animal's traits ever change.* An engine test checks that no action changes an animal
that's already alive.

**Game balance** (`node family/natural-selection-lab/dev/game-balance.cjs`, 400 games each; % = survived every generation):

| Player habit | Finch | Moth | Tundra | Desert | Marsh |
|---|---|---|---|---|---|
| Does nothing | 99% | 62% | 7% | 23% | 27% |
| Spends at random | 99% | 86% | 40% | 55% | 71% |
| Only grows the population | 99% | 83% | 26% | 40% | 62% |
| Reads warnings, protects variation | 100% | 100% | 98% | 97% | 100% |

Careful play almost always wins, and it also keeps the most variation (11–15 variants vs 0.5–6 for doing nothing),
so its score is clearly higher. Doing nothing usually fails in the main scenarios.

**Questions for Mom about the game:** Is captive breeding framed well for LS4-5? Should the game be open from the start, or only after
a student has finished one lab run? Are the habitat actions realistic enough?

## 10. Make your own scenario (built, for review; revision 3)

Students invent an organism and a habitat. The lab turns that into a scenario with the same shape and rules as the five built-in ones, so it plays in the lab (field biologist and control runs) and in Field Station. Code: `src/custom.js`. Designs live in sessionStorage with the rest of the student's work and are wiped by "Clear my work".

**What the student chooses**

- A name, plus an optional plural (up to 30 characters each).
- **5 to 10 traits from the trait library** (58 traits in 8 groups). Each trait comes with fixed variants (3 to 5), a note, and built-in effects. Traits that do the same job can't be combined: one body size, one body color, one armor (shell or spines), one body covering (fur or feathers), one mouth (beak or jaws).
- **How each trait is inherited**, from the patterns that fit it:
  - **Dominant and recessive** (any trait): the student sets the dominance order with ↑/↓ buttons.
  - **Incomplete dominance** (traits with 3 or 5 variants).
  - **Codominance** (only traits built for it, where a middle variant means "both": roan coat, checkered scales, black-and-white tail tip, and dotted-and-banded markings, which work like ABO blood types).
- A habitat: Desert, Tundra, Wetlands, Salt Marsh, Plains, Highlands, Forest, Rainforest or Tropical Basin.
- The settings:

  | Setting | Choices |
  |---|---|
  | Length | 12 / 20 / 30 generations |
  | How often events happen | rare / normal / frequent (about 1 event per 8 / 5 / 3.5 generations) |
  | How harsh events are | mild / moderate / severe (harshness −25 / −40 / −50) |

**What the student does not choose:** which variants help. Every library trait carries its own rules: what helps or hurts it every day (by climate, dry or wet, ground color, open or dappled cover, crowding) and in each kind of event. The builder shows which of the student's traits each danger in the habitat tests (for example, "Flood: Foot webbing, Body size (5 sizes)"). It never says which variant does well.

**The trait library** (variants listed least to most)

| Group | Traits |
|---|---|
| Body | Body size (3 or 5 sizes), Fur thickness, Feather fluffiness, Fat reserves, Ear size, Tail length, Shell or armor, Neck length, Body shape |
| Color and pattern | Coat color (3 or 5 shades), Wing color, Roan coat\*, Scale color\*, Spottiness, Stripes, Countershading |
| Moving | Leg length, Hind leg length, Wing length, Swimming ability, Foot webbing, Climbing ability, Claw size, Foot grip, Stamina, Digging skill |
| Senses | Hearing, Eyesight, Night vision, Sense of smell, Whisker length |
| Eating | Beak depth, Jaw strength, Tongue length, Digestion of tough plants, Metabolism |
| Survival skills | Water-saving kidneys, Salt tolerance, Heat tolerance, Disease resistance, Bad taste, Spines, Winter sleep, Boldness, Active time, Nest height |
| Babies and timing | Litter size, Breeding season, Emergence time, Egg shell thickness |
| Just for looks | Eye color, Glow spots, Crest, Markings\* (4, ABO-style), Tail tip\*, Ear tufts |

\* can be codominant. Every trait from the five built-in scenarios is in the library. The full rules for each trait are in `src/custom.js`. A new event, **Disease outbreak**, was added to Wetlands, Plains, Forest, Rainforest and Tropical Basin.

**How the scenario is built**

- Base survival is 82 and brood size 3. Animals live 2 generations, with 40 founders and the same crowding thresholds as the other scenarios.
- Events come from the habitat's list of 6–7 dangers. They are spread evenly through the run, and the order depends on the organism's name and habitat, so the same design always gets the same scenario. Timing within each window comes from the run's seed, as in the built-in scenarios.
- Mild events last 1 generation with a 1-generation warning. Moderate and severe events last 2 generations with 2 generations' warning.
- Field Station shop: one "prepare for this danger" habitat action (3 points, 4 generations, +15) for each event type in the scenario (up to 4), plus "Plant more food plants".

**Balance** (`node dev/custom-balance.cjs`, 300 random student designs per setting, random traits and random inheritance choices)

| Lab run | mild | moderate | severe |
|---|---|---|---|
| Random founding choices | 71% | 39% | 28% |
| Even founding mix | 85% | 50% | 31% |
| Even mix, acts on warnings | 83% | 57% | 38% |

In 88% of event generations that touch one of the student's traits, the trait chart shows a clear survival gap (25+ points).

Field Station (`node dev/game-balance.cjs 360 custom`, the example design in all 9 habitats):

| Game habit | mild | moderate | severe |
|---|---|---|---|
| Does nothing | 100% | 61% | 17% |
| Reads warnings, protects variation | 100% | 99% | 90% |

**Questions for Mom**

1. Mild is very forgiving: in the game, populations survive even if the student does nothing. Is that fine as a "first try" setting?
2. Is the trait library right for 8th grade? Anything to add or cut?
3. Should students see the effects table for their own scenario before running it, or keep it hidden until the end like the others?
4. Custom scenarios can't be sent by a teacher link (`?s=`) because they live only in the student's tab. Is that OK?

## 11. Genetics: genotypes and phenotypes (revision 4)

Every individual carries two alleles per trait. Its **genotype** (the pair) decides its **phenotype** (the variant it shows). Effects, survival and the effects table all use phenotypes, exactly as before. Genetics only changes how variants are passed on.

**Standards check.** NGSS MS-LS3-2's clarification statement names "models such as Punnett squares, diagrams, and simulations." The Massachusetts version puts Punnett squares and alleles in **8.MS-LS3-4(MA)**, whose state assessment boundary says: "State assessment will limit inheritance patterns to dominant-recessive alleles only." Neither NGSS nor the MA framework prescribes allele symbols. So the lab uses the most common middle-school notation:

- **Dominant/recessive:** a capital and a small letter (C, c). A middle allele in a three-allele dominance order gets a small superscript (cˢ).
- **Blending and codominance:** a capital letter from each variant's name, like RR / RW / WW for red and white flowers. If the names start with the same letter, numbers are used instead (F¹ / F²).

Since MCAS tests dominant-recessive only, incomplete dominance and codominance here go beyond what is tested, but they match real biology.

**Inheritance follows real biology.** If a trait is a real single-gene trait, it uses its real pattern and says so. If many genes control it in real animals, the lab says that and models it as one gene whose alleles blend (incomplete dominance).

| Built-in trait | Pattern | Why |
|---|---|---|
| Peppered moth wing color | dark > speckled > pale | Real: carbonaria > insularia > typica |
| Desert fur shade | dark > tan > sandy | Real rock pocket mice: dark (MC1R) is dominant |
| Tundra coat shade | dark > medium > pale | In many mammals, darker MC1R fur is dominant |
| Salt marsh fur shade | brown > dark > light | Agouti (brown) is dominant over solid dark; pale colors are recessive |
| All other built-in traits (22) | Many genes, blending | Size, beak depth, fur thickness, hearing and the rest are polygenic |

In the trait library, the single-gene traits are:

- **Coat color:** dark is dominant (MC1R).
- **Wing color:** the peppered moth pattern.
- **Roan coat:** codominant (cattle, horses).
- **Scale color:** codominant (Erminette chickens).
- **Crest:** incomplete dominance (chickens).
- **Eye color:** the classic simple model, brown > green > blue, with a note that real eye color involves several genes.

Markings (ABO-style), Tail tip and Glow spots are labeled as made up. The other 49 traits are many-gene traits and blend. Students can still change the pattern in the builder; the real-life choice is marked "real life".

**Patterns**

| Pattern | Alleles | Example |
|---|---|---|
| Dominant and recessive | one per variant, in a dominance order | Wing color: CC, Cc, Ccˢ dark; cˢcˢ, cˢc speckled; cc pale |
| Incomplete dominance / many genes | 2 (3 variants) or 3 (5 variants, additive) | Beak depth: SS shallow, SD medium, DD deep |
| Codominance | 2 (3 variants) or 3 (4 variants, like ABO) | Scale color: WW white, WB checkered, BB black. Markings: D and B codominant, p recessive |

**Founding and migrants:** students choose phenotypes. Each founder or migrant gets a random genotype that shows that variant, so founders with a dominant variant may be carriers.

**What students see**

- The intro for every scenario has a "How the traits are inherited" section with the pattern in words, the real biology, and every genotype for every variant (homozygous or heterozygous). The trait table has an Inheritance column.
- On the simulation screen, any animal in "See every …" can be clicked to show its genotype and phenotype for every trait, and its parents' numbers. A "Use #… in a Punnett square" button opens Field Notes with that animal as a parent.
- The trait chart has a **Variants / Alleles** switch.

## 12. Field Notes tab (revision 4)

A "Field notes" button in the top bar opens a page that works with whatever population is on screen (lab or game) and doesn't change it.

- **Genotypes in your population now:** for each trait, the allele frequencies, a count of each genotype, and, for dominant/recessive traits, how many animals that show a dominant variant carry the hidden recessive allele.
- **Punnett square:** pick a trait and two parent genotypes, or "Pick two parents from my population". It shows the 2×2 square (genotype and variant in each box) and the expected babies (for example "2 in 4 (50%) dark: Cc ×2"), with a reminder that these are chances.
- **My notes:** students write notes. Each note is stamped with the scenario, run type and generation. Notes can be deleted or copied all at once. They live in sessionStorage with the rest of the student's work, "Clear my work" removes them, and the page reminds students not to write names.

**Decided with Mom**

5. **Simplified traits** (Settings menu, and a teacher-link option `&simple=1` that turns it on for the class and can't be turned off by students). When on, every trait uses dominant and recessive alleles, which matches the MCAS boundary. Traits that blend or are codominant in real life get a dominance order (last variant listed is dominant) and a sentence saying this is a simplification; many-gene traits say "one gene with dominant and recessive alleles". In "Make your own scenario" only dominant and recessive is offered. **The setting is locked while any population is running** (lab or game). After a run ends it can be changed; the finished population on screen closes, and runs saved to the report stay.
6. **Field notes go into the lab report**, as a "Field notes" section at the end, with an "Include my field notes" checkbox (on by default). Copy and print both include them.

## 13. Drawings of the animals (revision 5)

The five built-in organisms are drawn from their traits (inline SVG in `dev/src/art.js`, about 15 KB). "See your …" on the simulation screen is open by default and has three views:

- **Animals** (default): a grid of drawings on neutral tiles, sorted by the trait picked above, with a small variant symbol in the corner so the chart colors still match.
- **In the habitat:** the animals scattered on a background that changes with the current conditions (lichen bark or soot-blackened bark; snow, bare ground after an early melt, or an ice crust; sand or burned scrub; marsh grass, storm surge or snow; the island in normal, drought or El Niño years). No symbols here, so camouflage shows the way a predator would see it. Fewer animals are drawn bigger.
- **Symbols:** the original shapes.

What each drawing shows:

| Organism | Drawn from |
|---|---|
| Finch | body size, beak depth, wing length, leg length, tail length |
| Peppered moth | wing color (pale, speckled, dark), wing length, body size |
| Brown lemming | coat shade, fur thickness (fluffy outline), fat (rounder body), claw size, body size |
| Kangaroo rat | fur shade, hearing chambers (bigger head), hind leg length (foot length), body size |
| Meadow vole | fur shade, body size |

Traits that can't be seen (emergence time, hearing, litter size, kidneys, swimming, climbing, salt tolerance) are named under the drawings and stay in the click-an-animal genotype card. **Student-made scenarios (revision 6).** "Make your own scenario" asks for a body type: mammal, bird, insect, reptile or fish (designs saved before this default to mammal; the example is a reptile). The builder shows three sample animals: first, middle and last variants of every trait. About 35 library traits change the drawing: size, fur and feather fluff, fat and body shape, tail, shell, spines, neck, legs and hind legs, wings, webbing, claws, ears (antennae on insects), whiskers, beak or jaws, tongue, eyes and night vision (eye size), every color trait (roan and speckled show as flecks, checkered as black-and-white dots), spots, stripes, belly, eye color, glow spots, crest, markings, tail tip and ear tufts. Some don't apply to a body type (no legs on fish, no ears on birds); those join the invisible traits listed under the drawings. Each of the nine habitats has its own scene, changed by snow, fire, drought, thaw and floods, tides or storms. Fish are shown underwater.
