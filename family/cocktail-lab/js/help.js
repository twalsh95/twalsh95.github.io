/* Help view (#help): a picture tour for the first visit, and a reference to look things up later.
 * Opened from the ? in the header and from the Guide card on Settings.
 *   #help       the tour
 *   #help/ref   the reference (#help/ref/<section> jumps to a section) */
import { h, clear } from './ui.js';
import { shaker } from './results.js';
import { VERDICTS } from './balance.js';

const B = (t) => h('b', null, t);
const P = (...kids) => h('p', null, ...kids);
const UL = (...items) => h('ul', { class: 'cl-help__list' }, items.map((i) => h('li', null, ...[].concat(i))));
const OL = (...items) => h('ol', { class: 'cl-help__list' }, items.map((i) => h('li', null, ...[].concat(i))));
const shot = (file, alt) => h('figure', { class: 'cl-help__shot' }, h('img', { src: 'help/' + file, alt, loading: 'lazy', width: 375, height: 740 }));

function colorKey() {
  return h('ul', { class: 'cl-help__colors' }, ['green', 'purple', 'blue', 'yellow', 'red'].map((c) => {
    const v = Object.values(VERDICTS).find((x) => x.color === c);
    return h('li', null, shaker(c), h('span', null, B(v.label), h('br'), v.say));
  }));
}

/* ---------- The tour ---------- */
function tour() {
  const step = (n, title, ...body) => h('section', { class: 'fam-card cl-card cl-help__step' },
    h('h2', { class: 'cl-h2' }, h('span', { class: 'cl-help__num', 'aria-hidden': 'true' }, String(n)), title), ...body);
  return [
    h('p', { class: 'cl-help__lead' }, 'Cocktail Lab tells you how a drink will taste before you pour it. Follow along with a real drink; it takes about ten minutes.'),
    step(1, 'Make your first drink',
      P('On ', B('Build'), ', scroll to the bottom and pick ', B('Daiquiri'), ' from ', B('Load an example'), '. Scroll back up.'),
      shot('build.jpg', 'The Build screen with a Daiquiri loaded'),
      P('The bar across the top shows the drink\'s strength (ABV, after the ice melts in), how much ends up in the glass, standard drinks, and its balance. It updates the instant you change anything.'),
      P('Change an amount with ', B('−'), ' and ', B('+'), ', or type it. ', B('+ Add ingredient'), ' adds a bottle and ', B('×'), ' removes one.')),
    step(2, 'Read the shaker',
      P('The shaker on the left of the top bar changes color with the drink\'s balance, and gives a little shake whenever the mix changes.'),
      colorKey(),
      P(B('Try it:'), ' change the simple syrup from 0.75 to ', B('1.25'), '. The shaker turns yellow, and the Balance card says ', h('i', null, 'Press the shaker for tips on this drink.')),
      shot('prompt.jpg', 'A yellow shaker and the note Press the shaker for tips on this drink')),
    step(3, 'Get a tip and fix it',
      P('Tap the shaker (in the top bar or on the Balance card). The tips open up: what\'s off, and a fix or two with the reason each one works.'),
      shot('tips.jpg', 'Tips open: Too sweet, with two fixes and Apply buttons'),
      P('Tap ', B('Apply'), ' and the recipe changes for you. Tap the shaker again to fold the tips away. Tips only use bottles marked ', B('in stock'), ', so step 5 makes them better.')),
    step(4, 'Save it',
      P('Under the recipe, tap ', B('Save'), '. Later, ', B('Save changes'), ' updates it and ', B('Save as variation'), ' keeps the original and saves a copy.'),
      shot('recipes.jpg', 'The Recipes tab with three saved drinks'),
      P('The ', B('Recipes'), ' tab holds everything you\'ve saved. Compare two drinks side by side, or group drinks into a menu and print it.')),
    step(5, 'Teach it your bar',
      P('On ', B('Inventory'), ', tick ', B('In stock'), ' for each bottle you have. Tap a bottle to fill in its brand and check its numbers against the label, then tick ', B('Verified'), '.'),
      shot('inventory.jpg', 'The Inventory tab with In stock boxes')),
    step(6, 'Keep your work safe',
      P('Your drinks are saved on this device only. Every so often, go to ', B('Settings > Backup'), ' and tap ', B('Export everything'), '. If it\'s been a while, the app reminds you.'),
      shot('backup.jpg', 'The backup reminder with Back up now and Later')),
    h('p', { class: 'cl-help__next' }, 'That\'s it. Batching, ordering and every setting are in the ', h('a', { href: '#help/ref' }, 'reference'), '.')
  ];
}

/* ---------- The reference ---------- */
const REF = [
  ['build', 'Build', () => [
    P('Make or tweak one drink. Everything recalculates as you type.'),
    h('h3', { class: 'cl-h3' }, 'The recipe'),
    UL([B('Name'), ': at the top. Leave it as "Untitled drink" if you like.'],
      [B('oz / ml'), ': switches how amounts are shown and entered.'],
      [B('− / +'), ': step an amount by a bartender\'s measure (⅛ oz, 2.5 ml, a dash). Or type it: 3/4, ¾ and 0.75 all work.'],
      [B('Unit'), ': oz, ml, dash, bar spoon, drop, or "top" (topped up with soda or bubbles; counted as about an ounce).'],
      [B('Out'), ': this bottle isn\'t marked in stock. The drink still calculates; tips just won\'t suggest it.'],
      [B('Tap an ingredient\'s name'), ' to swap it for a different bottle, keeping the amount.']),
    h('h3', { class: 'cl-h3' }, 'How it\'s made'),
    UL([B('Method'), ': shake, stir, build over ice, blend and so on. Each adds a different amount of water as the ice melts, so it changes strength and balance.'],
      [B('Ice'), ': large cubes melt slowest, crushed fastest.'],
      [B('Serve, Glass, Garnish, Notes'), ': for the spec card and menu. They don\'t change the numbers.']),
    h('h3', { class: 'cl-h3' }, 'Batched drinks'),
    P('Tick ', B('Batched'), ' to pre-make a bottle. Each ingredient becomes ', B('In batch'), ' or ', B('At service'), ' (juice, egg, dairy and bubbles start at service because they don\'t keep). Size the batch by container or by servings, and add ', B('Water %'), ' only if you pre-dilute the bottle. The Batch card lists what goes in the bottle and the steps for each drink.'),
    h('h3', { class: 'cl-h3' }, 'Results'),
    UL([B('The shaker and Balance card'), ': the color says how the drink is doing; tap a shaker for tips. ', h('a', { href: '#help/ref/colors' }, 'What the colors mean'), '.'],
      [B('Reads as'), ': the kind of drink the app thinks this is (sour, spirit-forward, highball, zero-proof), which sets the targets it checks against.'],
      [B('Projected'), ': ABV before and after ice, final volume, standard drinks, sugar, acidity and dilution.'],
      [B('Flavor profile'), ': the drink\'s shape, from your ingredients\' flavor scores.'],
      [B('Pour cost'), ': once bottles have a size and price in Inventory.']),
    h('h3', { class: 'cl-h3' }, 'Buttons under the recipe'),
    UL([B('Save'), ' / ', B('Save changes'), ' / ', B('Save as variation'), ': keep it in Recipes.'],
      [B('Share'), ': sends a link; whoever opens it gets the same recipe in their own Cocktail Lab.'],
      [B('Print card'), ': a spec card for this drink.'],
      [B('Export JSON'), ': the recipe as a file that Recipes > Import reads back.'],
      [B('New drink'), ' and ', B('Load an example'), ': start over, blank or from a classic.'])
  ]],
  ['colors', 'Shaker colors', () => [colorKey(),
    P('Tips are starting points, not rules: the targets come from where classic drinks of each kind land. Settings > How the tips work shows the exact ranges.')]],
  ['recipes', 'Recipes and menus', () => [
    UL([B('Saved recipes'), ': each shows its kind, strength, size and balance. ', B('Open in builder'), ' loads it on Build to tweak.'],
      [B('Import'), ': read a recipe file someone exported.'],
      [B('Compare'), ': pick two drinks (or the one on Build) to see them side by side.'],
      [B('Menus'), ': ', B('+ New menu'), ', then add saved drinks and put them in order. ', B('Print menu'), ', ', B('Print specs'), ' (a card per drink) and ', B('Print prep list'), ' (every batch plus what to set out) are on each menu.'])
  ]],
  ['inventory', 'Inventory', () => [
    P('Every bottle, juice, syrup and mixer the app knows. Numbers start as typical values for the style (', B('Estimated'), ') until you check them.'),
    UL([B('Search and filters'), ': by name, category or stock. "Only items that still need verifying" shows what\'s left to check.'],
      [B('In stock'), ': tips only suggest bottles that are ticked.'],
      [B('+ Add'), ': a bottle that isn\'t on the list.']),
    h('h3', { class: 'cl-h3' }, 'A bottle\'s details'),
    UL([B('ABV %'), ': from the label.'],
      [B('Sugar g/100 ml'), ': from the nutrition panel. It\'s usually per serving, so: grams ÷ serving ml × 100.'],
      [B('Acid %'), ': leave it unless you know it. Fresh lime and lemon are about 6.'],
      [B('Flavor (0–5)'), ': your palate\'s call for sweet, sour, bitter, herbal and the rest. Drives the flavor profile.'],
      [B('Bottle size and price'), ': for pour cost. Never leaves this device.'],
      [B('Verified'), ': tick once the numbers match the bottle.']),
    h('h3', { class: 'cl-h3' }, 'Inventory file'),
    UL([B('Export / Import JSON'), ': move the inventory between devices.'],
      [B('Update N items'), ': appears when Tom has corrected the bar list. Bottles you changed or verified are left alone.'],
      [B('Reset to bar list'), ': start the inventory over. Only if things get badly tangled.'])
  ]],
  ['order', 'Order', () => [
    UL([B('Count'), ': enter how many bottles are ', B('On hand'), ' (0.4 for an open one) and a ', B('Par'), ', how many you want after an order. Bottles with no par are never ordered. ', B('Start a new count'), ' clears on-hand but keeps pars.'],
      [B('Order list'), ': everything under par, rounded up to whole bottles. ', B('Send…'), ', ', B('Copy as text'), ' or ', B('Print'), ' (with tick boxes for delivery).'],
      [B('Order for an event'), ': pick a menu, guests and drinks per guest. It splits the drinks across the menu, works out bottles, and subtracts what\'s on hand. It assumes no spills, so round up for a busy night.'])
  ]],
  ['settings', 'Settings', () => [
    P('Each setting on the Settings tab has an ', B('ⓘ'), ' beside it that explains what it changes. In short:'),
    UL([B('Dilution'), ': how much water each method adds. More water means a weaker, bigger, less sweet and less sour drink, so it moves the balance too.'],
      [B('Ice'), ': scales the method\'s dilution by the kind of ice.'],
      [B('Display'), ': calories, strict 0.0% for zero-proof drinks, and pour cost.'],
      [B('How the tips work'), ': the target ranges behind the shaker colors.'],
      [B('Backup'), ': Export everything and Restore backup.'])
  ]],
  ['safe', 'Keeping your work safe', () => [
    P('Everything you make is saved in this browser on this device only. Nothing goes online, and your phone and your Mac don\'t share it.'),
    UL([B('Use it as an app.'), ' On iPhone, Safari > Share > Add to Home Screen. On a Mac in Safari, File > Add to Dock. In Chrome, the install icon in the address bar. Browsers can clear a website\'s saved data after a while unused; an installed app is kept.'],
      [B('Start in the app.'), ' An installed app keeps its own data, separate from the browser tab. If you already made drinks in a tab, Export everything there, then Restore backup in the app.'],
      [B('Back up.'), ' Settings > Backup > ', B('Export everything'), ' saves one file with all of it. Keep it in iCloud Drive or email it to yourself. The app reminds you after a month.'],
      [B('Moving devices.'), ' Export on the old one, then ', B('Restore backup'), ' on the new one. Restoring replaces what\'s there.'])
  ]]
];

function reference(jump) {
  const toc = h('nav', { class: 'cl-help__toc', 'aria-label': 'Reference sections' },
    REF.map(([id, title]) => h('a', { href: '#help/ref/' + id }, title)));
  const secs = REF.map(([id, title, body]) => h('section', { class: 'fam-card cl-card cl-help__ref', id: 'help-' + id, 'aria-labelledby': 'help-h-' + id },
    h('h2', { class: 'cl-h2', id: 'help-h-' + id }, title), ...body()));
  if (jump) requestAnimationFrame(() => { const t = document.getElementById('help-' + jump); if (t) t.scrollIntoView({ block: 'start' }); });
  return [toc, ...secs];
}

export function mountHelp(root, app) {
  function render(hash) {
    if (!hash || !hash.startsWith('help')) return;
    const parts = hash.split('/');
    const ref = parts[1] === 'ref';
    clear(root);
    root.append(
      h('div', { class: 'cl-help__head' },
        h('h2', { class: 'cl-help__title' }, 'Guide'),
        h('div', { class: 'cl-helpseg', role: 'tablist', 'aria-label': 'Guide sections' },
          h('a', { href: '#help', role: 'tab', 'aria-selected': String(!ref) }, 'Tour'),
          h('a', { href: '#help/ref', role: 'tab', 'aria-selected': String(ref) }, 'Reference'))),
      ...(ref ? reference(parts[2]) : tour()));
    if (!ref || !parts[2]) window.scrollTo(0, 0);
  }
  app.on('route', render);
  render(location.hash.slice(1));
}
