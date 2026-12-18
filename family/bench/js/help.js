/* Guide (#help, #help/<section>): a short start, then a reference for each tab. */
import { h, clear } from './ui.js';

const B = (t) => h('b', null, t);
const P = (...k) => h('p', null, ...k);
const UL = (...items) => h('ul', null, items.map((i) => h('li', null, ...[].concat(i))));

const SECTIONS = [
  ['start', 'Start here', () => [
    P('Bench keeps the whole life of a garment in one place: who it\'s for, their measurements, sketches on a figure in their shape, the fabric and what it all costs.'),
    h('ol', null,
      h('li', null, B('Measure yourself. '), 'Measure > Me > ', B('Take the essentials'), '. Height, bust, waist and hip are enough for a figure in your shape; add the rest when you have a friend and a tape.'),
      h('li', null, B('Sketch. '), 'Sketch > ', B('New'), ', pick your figure and a pose, and draw. Pinch with two fingers to zoom.'),
      h('li', null, B('Start a project. '), 'Projects > ', B('New'), '. Add photos, fabric, notions and notes, and link your sketch.'),
      h('li', null, B('Work out the fabric. '), 'Calculate > ', B('Fabric to buy'), ' estimates yardage from the measurements.'),
      h('li', null, B('Back up. '), 'Settings > ', B('Export everything'), ' now and then.'))
  ]],
  ['projects', 'Projects', () => [
    UL([B('Status'), ': tap Idea, Planning, Cutting, Sewing, Fitting or Done along the top. The list shows what\'s in progress first, soonest due first.'],
      [B('For'), ': whose garment it is. Their measurements are a tap away in Measure.'],
      [B('Photos'), ': inspiration, the pattern, progress and fittings. The first one is the cover; open a photo to change it.'],
      [B('Sketches'), ': drawings linked to the project. ', B('Sketch'), ' here starts one on that person\'s figure.'],
      [B('Fabric'), ': name, fibre, width, how much you bought, cost, care and a swatch photo. Swatches show up in the sketch colour picker.'],
      [B('Notions and materials'), ': zips, thread, interfacing, with costs. The total includes fabric.'],
      [B('Time and price'), ': with Clients on in Settings, log hours and see labour plus materials against the price you quoted.'])
  ]],
  ['sketch', 'Sketch', () => [
    P('Each sketch sits on a figure drawn from real measurements: yours, a client\'s, or a standard feminine or masculine body. You can also trace over your own croquis or a photo.'),
    UL([B('Pen'), ' follows Apple Pencil pressure; ', B('Marker'), ' is see-through and builds up like a real marker; ', B('Eraser'), ' removes ink only, never the figure.'],
      [B('Zoom'), ': pinch with two fingers, and drag with two fingers to move. With an Apple Pencil, one finger moves the page and only the pencil draws. The corner button fits the page again.'],
      [B('Colour'), ': swatches, any colour, recent colours, or tap a spot on a fabric photo to match it.'],
      [B('Figure button'), ' (the little person): change whose figure, the pose (front, back, ¾, walking), true or fashion proportions, guide lines, how strong the figure is, and a background image.'],
      [B('True to measurements'), ' keeps their real proportions, so a design reads the way it will on them. ', B('Fashion'), ' lengthens the legs like a classic croquis.'],
      [B('When measurements change'), ', a sketch keeps the figure it started with. The figure button offers ', B('Use the latest'), '.'],
      [B('⋯ menu'), ': link to a project, save as an image (to Photos or Files), duplicate, clear or delete.'],
      'Sketches save as you draw.'),
    P(h('i', null, 'The figure is a close silhouette worked out from the measurements, not a pattern block. Use it to judge proportion and placement.'))
  ]],
  ['measure', 'Measure', () => [
    UL([B('People'), ': you, plus anyone you sew for. ', B('Edit details'), ' sets the figure type (feminine or masculine), which fills in anything not measured yet.'],
      [B('Take the essentials'), ' walks through height, bust, waist and hip; ', B('Take them all'), ' goes through all 25. Each step shows where the tape goes. Leave a box empty to skip it.'],
      [B('Tap any measurement'), ' to see how to take it and change it.'],
      [B('History'), ': each day you measure is kept. The small number beside a measurement is the change since the time before.'],
      [B('Units'), ': inches (to the ⅛) or centimetres, per person. Fractions work when typing: 34 1/2, 34½ or 34.5.']),
    h('h3', { class: 'bn-h3' }, 'Good measuring'),
    UL('Measure over underwear or close-fitting clothes, standing relaxed, feet together.',
      'Tie a string or narrow elastic around the waist first; several measurements start from it.',
      'Keep the tape level and snug, not tight. Someone else measuring is more accurate for the back and lengths.')
  ]],
  ['calc', 'Calculate', () => [
    UL([B('Fabric to buy'), ': pick a garment and whose measurements. It lays simplified pattern pieces on folded fabric and shows the layout. Tick nap for velvet, corduroy or one-way prints; add a repeat for plaids. It\'s an estimate: check a commercial pattern\'s chart when you have one.'],
      [B('Circle skirt'), ': the waist radius to cut (measured from the corner of the folded fabric), the hem radius and fabric, for full, ¾, half and quarter circles.'],
      [B('Ease'), ': body to finished measurements for different fits, including negative ease for knits.'],
      [B('Grading'), ': a measurement up and down sizes, and how much each side seam moves on a quarter-body pattern piece.'],
      [B('Button spacing'), ': even positions from the first and last button, and buttonhole length for the button size.'],
      [B('Inches and centimetres'), ': fractions, decimals, yards and metres, and common seam allowances.'],
      [B('Seam allowance'), ' for the calculators is in Settings.'])
  ]],
  ['clients', 'Clients', () => [
    P('Turn on ', B('I sew for clients'), ' in Settings when you start taking work. It adds:'),
    UL('Contact details and fitting notes on each person (Measure).',
      'A time log, labour at your hourly rate, materials and the quoted price on each project.',
      'Each client\'s figure in the Sketch tab, so you can design on their shape and show them.'),
    P('Client details stay on this device; nothing is sent anywhere.')
  ]],
  ['safe', 'Keeping your work safe', () => [
    P('Everything is saved in this browser on this device only. Nothing goes online, and your phone and computer don\'t share it.'),
    UL([B('Use it as an app.'), ' On iPhone: Safari > Share > ', B('Add to Home Screen'), '. On a Mac: Safari > File > ', B('Add to Dock'), '. In Chrome: the install icon in the address bar. Browsers can clear a website\'s saved data after a while unused; an installed app keeps it.'],
      [B('Start in the app.'), ' An installed app keeps its own data, separate from the browser tab. If you already made things in a tab, Export everything there, then Restore backup in the app.'],
      [B('Back up.'), ' Settings > ', B('Export everything'), ' saves one file with all of it, photos included. Keep it in iCloud Drive or email it to yourself. Bench reminds you a week after you start, then monthly.'],
      [B('Moving devices.'), ' Export on the old one, then ', B('Restore backup'), ' on the new one. Restoring replaces what\'s there.'])
  ]]
];

export function mountHelp(root, app) {
  function render(jump) {
    clear(root);
    root.append(
      h('div', { class: 'bn-page-head' }, h('div', null, h('p', { class: 'bn-kicker' }, 'Bench'), h('h2', { class: 'bn-title' }, 'Guide'))),
      h('nav', { class: 'bn-toc', 'aria-label': 'Guide sections' }, SECTIONS.map(([id, t]) => h('a', { href: '#help/' + id }, t))),
      h('div', { class: 'bn-guide' }, SECTIONS.map(([id, t, body]) => h('section', { id: 'help-' + id, 'aria-labelledby': 'help-h-' + id },
        h('h2', { id: 'help-h-' + id }, t), ...body()))));
    if (jump) setTimeout(() => { const t = document.getElementById('help-' + jump); if (t) t.scrollIntoView({ block: 'start' }); }, 30);
    else window.scrollTo(0, 0);
  }
  app.on('route', (r) => { if (r.view === 'help') render(r.parts[1]); });
}
