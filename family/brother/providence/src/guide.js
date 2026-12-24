// The in-app rules guide.
import { HEADLINES, FAVORS, RES, RES_NAME } from './engine.js';
import { resBadge } from './art.js';

const costRow = (name, cost, note) => `<tr><th scope="row">${name}</th><td>${Object.entries(cost).map(([r, n]) => r === 'any' ? `<span class="cost-chip"><span class="any-badge" style="width:22px;height:22px">?</span><span class="fam-visually-hidden"> plus ${n} of your choice</span></span>` : `<span class="cost-chip">${resBadge(r, 22)}${n > 1 ? `×${n}` : ''}<span class="fam-visually-hidden"> ${n} ${RES_NAME[r]}</span></span>`).join('')}</td><td>${note}</td></tr>`;

export function guideHTML() {
  const heads = Object.entries(HEADLINES).filter(([k]) => k !== 'normal');
  return `
<nav class="guide-toc" aria-label="Guide sections">
  <a href="#g-goal">Goal</a><a href="#g-res">Resources</a><a href="#g-turn">A turn</a><a href="#g-build">Building</a>
  <a href="#g-trade">Trading</a><a href="#g-rat">The Rat</a><a href="#g-favors">Favors</a><a href="#g-hits">Hits</a>
  <a href="#g-prot">Protection</a><a href="#g-hide">Hideouts</a><a href="#g-heads">Headlines</a><a href="#g-awards">Awards</a>
</nav>

<section id="g-goal">
<h3>The goal</h3>
<p>Run Providence. The first player to <strong>12 points</strong> on their own turn wins.</p>
<ul>
  <li>Tenement: 1 point. Neighborhood: 2 points.</li>
  <li>The Long Walk and Muscle: 2 points each.</li>
  <li>Dirt Favors: 1 hidden point each. Other players can't see them until the end.</li>
</ul>
</section>

<section id="g-house">
<h3>House rules and handy taps</h3>
<ul>
  <li><strong>Headlines</strong> and <strong>Hideouts</strong> can each be turned off when you start a new game. With both off, it's the plainest game: build, trade, roll, and watch out for The Rat.</li>
  <li><strong>Tap the board</strong> to see what's there: whose building it is, or what a space pays and which of its corners are still open for a Tenement.</li>
  <li><strong>Bot speed</strong> (Slow, Normal, Fast) is in the menu.</li>
</ul>
</section>

<section id="g-res">
<h3>Resources</h3>
<p>The city has 19 spaces. Each one is a real Providence neighborhood, renamed at random every game, and produces one resource.</p>
<ul class="res-list">
  ${RES.map((r) => `<li>${resBadge(r, 26)} <strong>${RES_NAME[r]}</strong></li>`).join('')}
</ul>
<p><strong>Kennedy Plaza</strong> produces nothing. The Rat starts there.</p>
<p>Each space has a number. When that number is rolled, every Tenement on its corners collects 1 card and every Neighborhood collects 2. Red numbers (6 and 8) come up most; the dots show how often.</p>
</section>

<section id="g-turn">
<h3>Setup and a turn</h3>
<p><strong>Setup:</strong> in snake order (1, 2, 3, 3, 2, 1), everyone places a Tenement and a Sidewalk touching it, twice. Your second Tenement collects one card from each space around it.</p>
<p><strong>Each round</strong> starts with a Headline that lasts the whole round.</p>
<ol>
  <li><strong>Roll.</strong> Everyone collects from spaces with that number. You may play a Favor before you roll.</li>
  <li><strong>Trade and build</strong> as much as you can afford. Play at most one Favor per turn, never on the turn you bought it.</li>
  <li><strong>End your turn.</strong></li>
</ol>
</section>

<section id="g-build">
<h3>Building</h3>
<table class="cost-table">
<thead><tr><th>Build</th><th>Cost</th><th>What it does</th></tr></thead>
<tbody>
  ${costRow('Sidewalk', { union: 1, util: 1 }, 'Connects to your Sidewalks or buildings.')}
  ${costRow('Tenement', { union: 1, util: 1, ties: 1, power: 1 }, '1 point. On your Sidewalk, with no building on a neighboring corner.')}
  ${costRow('Neighborhood', { power: 2, police: 3 }, '2 points. Upgrades one of your Tenements. Collects 2.')}
  ${costRow('Favor', { ties: 1, power: 1, police: 1 }, 'Draw a Favor card.')}
  ${costRow('Protection', { ties: 1, police: 1 }, 'Guards one space from Hits for 3 rounds.')}
  ${costRow('Hideout', { ties: 1, union: 1, police: 1, any: 1 }, 'A side business on one of your buildings. No points. The ? is 1 card of your choice.')}
</tbody>
</table>
<p>You have 15 Sidewalks, 5 Tenements and 4 Neighborhoods. An opponent's building cuts a Sidewalk path.</p>
</section>

<section id="g-trade">
<h3>Trading</h3>
<ul>
  <li><strong>The bank:</strong> 4 of one resource for 1 of any other.</li>
  <li><strong>Trading posts</strong> on the coast (Port of Providence, India Point, Fox Point and others): build on one to trade at 3:1, or 2:1 for its resource.</li>
  <li><strong>Other players:</strong> offer a deal to one player, or to the whole room on your turn. Everyone answers in turn, and if more than one says yes, you pick. Bots make offers too.</li>
  <li><strong>Bots have memories.</strong> Hit them, rob them or shake them down and they may refuse your deals for a while. They also won't feed someone close to winning.</li>
  <li><strong>Bot levels:</strong> Rookies make mistakes and trade easily. Wiseguys play a solid game. Kingpins play to win: they gang up on the leader and drive harder bargains. Tap any player's card at the top to see who you're up against.</li>
</ul>
</section>

<section id="g-rat">
<h3>Rolling a 7 and The Rat</h3>
<ol>
  <li>Anyone holding more than 7 cards discards half, rounded down.</li>
  <li>The roller moves The Rat to a different space and steals 1 random card from a player with a building there.</li>
</ol>
<p>The Rat's space produces nothing while it's there. Protection does not stop The Rat.</p>
</section>

<section id="g-favors">
<h3>Favors (25 cards)</h3>
<ul>
  ${Object.values(FAVORS).map((f) => `<li><strong>${f.name}</strong> (${f.copies}): ${f.text}</li>`).join('')}
</ul>
</section>

<section id="g-hits">
<h3>Call in a Hit</h3>
<p>Choose one:</p>
<ul>
  <li><strong>Hit on The Rat:</strong> move The Rat and steal 1 card, just like a 7.</li>
  <li><strong>Hit a space:</strong> police tape goes up. That space produces nothing until the start of your second turn after this one. You also steal 1 card from a player there.</li>
</ul>
<p>Each Hit counts toward Muscle.</p>
</section>

<section id="g-prot">
<h3>Buy Protection</h3>
<ul>
  <li>Costs Mob Ties + Police Influence, on a space where you have a building.</li>
  <li>That space can't be Hit, and Hits can't steal from you there.</li>
  <li>It does <strong>not</strong> stop The Rat.</li>
  <li>Lasts 3 rounds. One protected space per player at a time.</li>
</ul>
</section>

<section id="g-hide">
<h3>Hideouts</h3>
<p>Built on your own Tenement or Neighborhood: one per building, two per player. Worth no points.</p>
<ul>
  <li><strong>Payout:</strong> when anyone rolls 3, 6, 8 or 11, each Hideout gives its owner 1 random resource from the bank. 4 and 10 do nothing.</li>
  <li><strong>Raid:</strong> whoever rolls a 5 or 9 takes 1 random card for each Hideout from each other player who has Hideouts.</li>
  <li><strong>Lying low:</strong> a Hideout on a corner of a space under a Hit lies low until the Hit lifts. It pays nothing, but it can't be raided either. The Rat doesn't affect Hideouts.</li>
  <li><strong>Disband:</strong> when you roll 2 or 12, one of your Hideouts, chosen at random, is removed. Other players' rolls don't affect yours, and a 7 doesn't disband anything.</li>
  <li><strong>Hot spots:</strong> one Headline, "Hot spots raided across the city", makes every player with a Hideout lose one at random.</li>
</ul>
</section>

<section id="g-heads">
<h3>Headlines (54 cards)</h3>
<p>One is drawn at the start of every round and lasts that round. 27 of them read “A seemingly normal day in Providence…” and nothing happens. The rest:</p>
<ul class="head-list">
  ${heads.map(([, h]) => `<li><strong>${h.title}</strong> ${h.text}</li>`).join('')}
</ul>
</section>

<section id="g-awards">
<h3>Awards</h3>
<ul>
  <li><strong>The Long Walk</strong> (2 points): the longest unbroken line of Sidewalks, at least 5.</li>
  <li><strong>Muscle</strong> (2 points): the most Hits played, at least 3.</li>
</ul>
<p>To take an award from someone, you have to beat their number, not tie it.</p>
</section>`;
}
