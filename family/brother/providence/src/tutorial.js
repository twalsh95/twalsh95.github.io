// Ronnie the Rat's first-game tutorial. Each tip shows once, the first time its moment comes up.
// when(ctx): ctx = { st, me (the person's seat), waiting (whose input the game needs), E (the engine) }.
// Text is trusted HTML written here, never player input.

export const TUTORIAL_SEED = 20261225;

const mine = (c) => c.waiting === c.me;
const canBuild = (c) => ['tenement', 'neighborhood', 'sidewalk', 'favor'].some((k) => c.E.hasAll(c.st.players[c.me].hand, c.E.cost(c.st, k)));

export const TIPS = [
  {
    id: 'intro', ok: 'Nice to meet ya',
    when: (c) => c.st.phase === 'setup',
    text: `Ay, how ya doin'. Name's Ronnie. Ronnie the Rat. Now don't let the name fool ya: I ain't no rat. I'm a <em>consultant</em>.
      I'm gonna walk ya through your first game in Providence. First one to <strong>12 points</strong> runs the city.`,
  },
  {
    id: 'corners',
    when: (c) => c.st.phase === 'setup' && mine(c) && c.st.setup.step === 'tenement' && c.st.setup.idx < c.st.players.length,
    text: `See them glowin' spots? Corners. Ya put your first <strong>Tenement</strong> on one. Every space got a number on it.
      When the dice hit that number, every building on its corners gets paid. The red ones, <strong>6 and 8</strong>, come up the most.
      Pick a corner touchin' good numbers and different kinds of stuff. Tap one, then Confirm.`,
  },
  {
    id: 'sidewalk',
    when: (c) => c.st.phase === 'setup' && mine(c) && c.st.setup.step === 'sidewalk',
    text: `Now lay a <strong>Sidewalk</strong> off it. Sidewalks is how ya grow: every new Tenement gotta sit on your own Sidewalk,
      and never right next door to another building. Them's the rules. I don't make 'em, I just... know people who do.`,
  },
  {
    id: 'second',
    when: (c) => c.st.phase === 'setup' && mine(c) && c.st.setup.step === 'tenement' && c.st.setup.idx >= c.st.players.length,
    text: `Second Tenement. This one pays ya right away: one card from every space it touches.
      Ya need all five kinds sooner or later, so spread it around.`,
  },
  {
    id: 'headline',
    when: (c) => c.st.round >= 1 && !!c.st.headline,
    text: `Every round the paper prints a <strong>Headline</strong>. Strikes, plow contracts, feds sniffin' around.
      Tap it up top to read it again. Me? I don't talk to the papers. Or the cops. <em>Ever.</em> Why would ya even ask that?`,
  },
  {
    id: 'roll', at: 'top', ok: 'Roll \'em',
    when: (c) => c.st.phase === 'roll' && mine(c),
    text: `Your turn. Roll them bones. Whatever comes up, everybody with a building on that number collects, even on somebody else's turn.`,
  },
  {
    id: 'hand', at: 'top',
    when: (c) => c.st.phase === 'main' && mine(c),
    text: `Them cards at the bottom? That's your hand: <strong>Union Guys, Utilities, Mob Ties, Political Power, Police Influence</strong>.
      The <strong>Build costs</strong> card on the board shows what everything takes. A <strong>!</strong> means you're short. When you're done, hit <strong>End turn</strong>.`,
  },
  {
    id: 'build', at: 'top',
    when: (c) => c.st.phase === 'main' && mine(c) && canBuild(c),
    text: `Look at that, ya got enough for somethin'. Hit <strong>Build</strong>. Tenements are worth 1 point, and a <strong>Neighborhood</strong>
      (that's a Tenement ya fix up) is worth 2 and collects double.`,
  },
  {
    id: 'seven',
    when: (c) => c.st.lastRoll === 7,
    text: `A 7! Nobody collects. Anybody holdin' more than 7 cards dumps half. Then whoever rolled moves <strong>The Rat</strong>:
      the space it sits on don't pay nothin', and they swipe a card off somebody there.
      Now I wanna be very clear. The Rat ain't me. Different rat. Total coincidence. I'm not workin' for the pigs.`,
  },
  {
    id: 'offer', at: 'top',
    when: (c) => c.st.phase === 'offer' && mine(c) && c.st.pending.from !== c.me,
    text: `Somebody's makin' ya an offer. Take it or pass, no hard feelings. Usually.
      These guys remember who did 'em dirty, though. Hit somebody and they might not deal with ya for a while.`,
  },
  {
    id: 'trade', at: 'top',
    when: (c) => c.st.phase === 'main' && mine(c) && c.st.round >= 3,
    text: `Short on somethin'? Hit <strong>Trade</strong>. The bank does 4 for 1. Build on a <strong>trading post</strong> by the water
      and ya get 3 for 1, or 2 for 1 on one kind. Or put an offer to the whole room and see who bites.`,
  },
  {
    id: 'favor', at: 'top',
    when: (c) => c.st.players[c.me].favors.length > 0,
    text: `Ya got a <strong>Favor</strong>. A <strong>Hit</strong> either moves The Rat or tapes off a space so it don't pay, and ya swipe a card.
      <strong>Dirt</strong> is a secret point, keep it quiet. One Favor a turn, and not the turn ya bought it. Call three Hits and ya get <strong>Muscle</strong>: 2 points.`,
  },
  {
    id: 'hit',
    when: (c) => c.st.hits.length > 0,
    text: `Somebody called in a Hit. That space is taped off until the Hitter's second turn from now. Wanna keep 'em off ya?
      Buy <strong>Protection</strong>: three rounds, no Hits on that space. Don't stop The Rat, though. Nothin' stops The Rat.`,
  },
  {
    id: 'hideout', at: 'top',
    when: (c) => !c.st.options.noHideouts && c.st.round >= 5 && c.st.phase === 'main' && mine(c),
    text: `Got spare cards? Open a <strong>Hideout</strong> on one of your buildings. It pays ya a random card whenever anybody rolls 3, 6, 8 or 11.
      But when somebody else rolls 5 or 9, they raid ya. And if <em>you</em> roll 2 or 12, one gets busted.
      Hit lands next door? Your Hideout lies low: no pay, but no raids neither.
      Who tipped off the cops? Don't look at me.`,
  },
  {
    id: 'awards',
    when: (c) => c.st.awards.longWalk !== null || c.st.awards.muscle !== null,
    text: `Two bonuses worth 2 points each: <strong>The Long Walk</strong> for five or more Sidewalks in a row, and <strong>Muscle</strong> for three Hits.
      Somebody beats ya, they take it. Tap anybody's card up top to see what they got going.`,
  },
  {
    id: 'endgame',
    when: (c) => c.st.players.some((p, i) => c.E.publicVP(c.st, i) >= 9),
    text: `Somebody's gettin' close to 12. Don't trade with 'em, Hit their best space, park The Rat on 'em.
      Hey, I'm just sayin' what a guy <em>might</em> do. And watch for hidden Dirt: they could be closer than it looks.`,
  },
  {
    id: 'end', ok: 'See ya around, Ronnie',
    when: (c) => c.st.phase === 'over',
    text: `That's the game. Not bad, kid. Not bad at all. Ya ever need anything... ya know where <em>not</em> to find me.`,
  },
];
