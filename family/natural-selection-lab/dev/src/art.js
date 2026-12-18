/* Natural Selection Lab: drawings of each organism, built from its traits, and habitat scenes.
   Every drawing sits in a 48 x 36 box facing right, its feet near y = 30. Plain SVG strings, no images. */
(function (root) {
  'use strict';

  function f1(n) { return Math.round(n * 10) / 10; }
  // variant index of a trait by id; medium (1) if the scenario has no such trait
  function tv(s, ind, id) { for (var i = 0; i < s.traits.length; i++) if (s.traits[i].id === id) return ind.g[i]; return 1; }
  function pick(arr, v) { return arr[Math.max(0, Math.min(arr.length - 1, v))]; }
  var LINE = 'stroke="rgba(0,0,0,.35)" stroke-width=".7"';

  /* ---------- organisms ---------- */
  function finch(s, ind) {
    var beak = pick([2.2, 3.4, 4.8], tv(s, ind, 'beak')), wl = pick([8, 10.5, 13], tv(s, ind, 'wing')),
      tl = pick([4, 7, 10], tv(s, ind, 'tail')), ll = pick([2.5, 4, 5.5], tv(s, ind, 'leg'));
    var o = '<g transform="translate(0,' + f1(-ll + 2) + ')">';
    o += '<line x1="20" y1="26" x2="19" y2="' + f1(26 + ll) + '" stroke="#6b5a48" stroke-width="1.3"/><line x1="24" y1="26" x2="24.5" y2="' + f1(26 + ll) + '" stroke="#6b5a48" stroke-width="1.3"/>';
    o += '<polygon points="13,18 ' + f1(13 - tl) + ',' + f1(16.5 - tl * .1) + ' ' + f1(13 - tl) + ',' + f1(20.5 + tl * .05) + ' 13,22" fill="#2b2622" ' + LINE + '/>';
    o += '<ellipse cx="22" cy="20" rx="11" ry="7.5" fill="#3b3530" ' + LINE + '/>';
    o += '<ellipse cx="22" cy="23" rx="7" ry="3.5" fill="#5a5048"/>';
    o += '<circle cx="31.5" cy="14" r="6" fill="#3b3530" ' + LINE + '/>';
    o += '<polygon points="36.5,' + f1(14 - beak * .8) + ' 42.5,14.8 36.5,' + f1(14 + beak * .7) + '" fill="#d8bf8e" ' + LINE + '/>';
    o += '<circle cx="33.5" cy="12.6" r="1.1" fill="#fff"/><circle cx="33.8" cy="12.6" r=".55" fill="#000"/>';
    o += '<ellipse cx="' + f1(28 - wl / 2) + '" cy="18.5" rx="' + f1(wl / 2) + '" ry="3.6" fill="#221d1a" transform="rotate(-6 ' + f1(28 - wl / 2) + ' 18.5)"/>';
    return o + '</g>';
  }

  var MOTH = { 0: { fill: '#e8e4d4', dot: '#3a342d', dots: 5 }, 1: { fill: '#a39c8c', dot: '#2c2722', dots: 14 }, 2: { fill: '#2b2723', dot: '#4a443d', dots: 4 } };
  var MDOTS = [[30, 10], [35, 9], [39, 11], [28, 14], [33, 13], [37, 15], [41, 12], [30, 17], [34, 17], [27, 11], [31, 7.8], [36, 12], [29, 19], [32, 20]];
  function moth(s, ind) {
    var c = MOTH[tv(s, ind, 'color')] || MOTH[1], span = pick([.8, 1, 1.18], tv(s, ind, 'wing'));
    var right = '<path d="M24,14 C30,5 40,5 45,9 C43,15 35,20 24,20 Z" fill="' + c.fill + '" ' + LINE + '/>' +
      '<path d="M24,19 C30,19 37,23 35,28 C30,30 26,25 24,22 Z" fill="' + c.fill + '" ' + LINE + '/>';
    for (var i = 0; i < c.dots; i++) right += '<circle cx="' + MDOTS[i][0] + '" cy="' + MDOTS[i][1] + '" r=".8" fill="' + c.dot + '"/>';
    var wings = '<g transform="translate(24,0) scale(' + span + ',1) translate(-24,0)">' + right + '<g transform="translate(48,0) scale(-1,1)">' + right + '</g></g>';
    return wings + '<ellipse cx="24" cy="19" rx="1.9" ry="7" fill="' + c.fill + '" ' + LINE + '/>' +
      '<path d="M23.4,12.5 L20.5,7 M24.6,12.5 L27.5,7" stroke="' + c.dot + '" stroke-width=".7" fill="none"/>';
  }

  function rodentBody(o) {
    // o: color, rx, ry, fur (fluffy outline width), ear, tailLen, claws, head
    var c = o.color, b = '';
    if (o.fur) b += '<ellipse cx="21" cy="21" rx="' + f1(o.rx + o.fur * .6) + '" ry="' + f1(o.ry + o.fur * .6) + '" fill="none" stroke="' + c + '" stroke-width="' + o.fur + '" stroke-dasharray=".9 .7" stroke-linecap="round" opacity=".85"/>';
    b += '<path d="M' + f1(21 - o.rx + 1) + ',22 q' + f1(-o.tail * .6) + ',1 ' + f1(-o.tail) + ',' + f1(-o.tail * .25) + '" stroke="' + o.tailColor + '" stroke-width="1.4" fill="none" stroke-linecap="round"/>';
    b += '<ellipse cx="17" cy="' + f1(21 + o.ry - 1) + '" rx="3" ry="1.6" fill="' + o.dark + '"/><ellipse cx="27" cy="' + f1(21 + o.ry - 1) + '" rx="2.6" ry="1.5" fill="' + o.dark + '"/>';
    if (o.claws) b += '<path d="M29,' + f1(21 + o.ry) + ' l' + o.claws + ',.3 M29,' + f1(21 + o.ry - .9) + ' l' + o.claws + ',.1" stroke="#ddd3c2" stroke-width=".7"/>';
    b += '<ellipse cx="21" cy="21" rx="' + o.rx + '" ry="' + o.ry + '" fill="' + c + '" ' + LINE + '/>';
    b += '<circle cx="' + f1(21 + o.rx - 1) + '" cy="' + f1(21 - o.ry * .35) + '" r="' + o.head + '" fill="' + c + '" ' + LINE + '/>';
    b += '<circle cx="' + f1(21 + o.rx - 2.8) + '" cy="' + f1(21 - o.ry * .35 - o.head + .6) + '" r="' + o.ear + '" fill="' + o.dark + '"/>';
    b += '<circle cx="' + f1(21 + o.rx + o.head * .35) + '" cy="' + f1(21 - o.ry * .35 - 1.2) + '" r="1" fill="#111"/>';
    b += '<circle cx="' + f1(21 + o.rx + o.head - 1) + '" cy="' + f1(21 - o.ry * .35 + .8) + '" r=".8" fill="#2a1f1a"/>';
    return b;
  }
  function shade(hex, k) {   // darken a #rrggbb colour by k (0..1)
    var n = parseInt(hex.slice(1), 16), r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    return 'rgb(' + Math.round(r * (1 - k)) + ',' + Math.round(g * (1 - k)) + ',' + Math.round(b * (1 - k)) + ')';
  }
  function lemming(s, ind) {
    var color = pick(['#4b3a2b', '#8b6b4a', '#e9e2d3'], tv(s, ind, 'coat'));
    return rodentBody({ color: color, dark: shade(color, .35), tailColor: shade(color, .2), rx: 11, ry: pick([6, 7.2, 8.6], tv(s, ind, 'fat')),
      fur: pick([0, 1.5, 3], tv(s, ind, 'fur')), ear: 1.4, tail: 3, claws: pick([1, 2, 3.4], tv(s, ind, 'claws')), head: 5.6 });
  }
  function vole(s, ind) {
    var color = pick(['#b39673', '#7a5a3c', '#3e3024'], tv(s, ind, 'fur'));
    return rodentBody({ color: color, dark: shade(color, .35), tailColor: shade(color, .25), rx: 11, ry: 6.8, fur: 0, ear: 1.7, tail: 6, claws: 0, head: 5.4 });
  }
  function kangarooRat(s, ind) {
    var color = pick(['#dcc59a', '#b08a5a', '#5a4632'], tv(s, ind, 'fur')), dark = shade(color, .35),
      head = pick([5, 5.9, 7], tv(s, ind, 'hearing')), foot = pick([6, 9, 12], tv(s, ind, 'legs'));
    var o = '<g transform="translate(5,0)">';
    o += '<path d="M14,22 C6,24 2,19 -1,12" stroke="' + shade(color, .15) + '" stroke-width="1.5" fill="none" stroke-linecap="round"/>';
    o += '<ellipse cx="-1" cy="11.5" rx="2.6" ry="1.8" fill="' + dark + '" transform="rotate(-60 -1 11.5)"/>';
    o += '<ellipse cx="17" cy="24" rx="4.6" ry="5.6" fill="' + dark + '"/>';
    o += '<line x1="15" y1="29.3" x2="' + f1(15 + foot) + '" y2="29.6" stroke="' + dark + '" stroke-width="2.4" stroke-linecap="round"/>';
    o += '<ellipse cx="21" cy="20" rx="9" ry="7.5" fill="' + color + '" ' + LINE + ' transform="rotate(-20 21 20)"/>';
    o += '<ellipse cx="22.5" cy="23" rx="5.5" ry="3.2" fill="#f4efe4" transform="rotate(-20 22.5 23)"/>';
    o += '<circle cx="29.5" cy="' + f1(15 - (head - 5) * .4) + '" r="' + head + '" fill="' + color + '" ' + LINE + '/>';
    o += '<circle cx="' + f1(27.5 - head * .2) + '" cy="' + f1(15 - head * 1.05) + '" r="2" fill="' + dark + '"/>';
    o += '<circle cx="' + f1(30.5 + head * .3) + '" cy="' + f1(14 - (head - 5) * .4) + '" r="1.35" fill="#111"/>';
    o += '<circle cx="' + f1(29.4 + head) + '" cy="' + f1(16 - (head - 5) * .3) + '" r=".8" fill="#2a1f1a"/>';
    o += '<line x1="27" y1="22" x2="29" y2="26" stroke="' + dark + '" stroke-width="1.2"/>';
    return o + '</g>';
  }

  /* ---------- student-made organisms: five body plans, features from library traits ---------- */
  var BODIES = [
    { id: 'mammal', name: 'Mammal', color: '#8a6a4a' }, { id: 'bird', name: 'Bird', color: '#7d7468' },
    { id: 'insect', name: 'Insect', color: '#6f8a3c' }, { id: 'reptile', name: 'Reptile', color: '#6b8a4a' },
    { id: 'fish', name: 'Fish', color: '#5d7f94' }];
  var PAINT = { pale: '#e6dcc6', tan: '#c19a63', dark: '#3d3128', white: '#f2f0ea', cream: '#efe2bf', brown: '#7a5535', black: '#262220',
    speckled: '#a39c8c', roan: '#b5654a', red: '#a8412c', checkered: '#9a9a9a' };
  var IRIS = { brown: '#5a3a1e', green: '#3f8a4a', blue: '#3a78c2' };
  // which library traits show in a drawing, per body plan (the rest are listed as "can't see")
  var SHOWN = 'size size5 fur feathers fat shape tail shell neck coat coat5 wingcolor roan scales spots stripes belly legs hindlegs wings webbed claws ears whiskers beak jaws tongue eyes night spines eyecolor glow crest markings tailtip tufts';
  var NOT_ON = { fish: 'legs hindlegs webbed claws neck ears whiskers fur feathers tufts', bird: 'ears whiskers fur hindlegs', insect: 'fur feathers whiskers neck hindlegs webbed claws tongue tufts eyecolor', reptile: 'fur feathers ears whiskers tufts' };
  function customShown(s, libId) { var b = s.body || 'mammal'; return SHOWN.split(' ').indexOf(libId) >= 0 && (NOT_ON[b] || '').split(' ').indexOf(libId) < 0; }
  function cv(s, ind, lib) {   // 0..1 for a library trait, or null if the organism doesn't have it
    for (var i = 0; i < s.traits.length; i++) if (s.traits[i].lib === lib) { var n = s.traits[i].variants.length; return { f: n > 1 ? ind.g[i] / (n - 1) : 0, v: ind.g[i], name: s.traits[i].variants[ind.g[i]] }; }
    return null;
  }
  function lerp(a, b, f) { return a + (b - a) * f; }
  function custom(s, ind) {
    var body = s.body || 'mammal', B = BODIES.filter(function (b) { return b.id === body; })[0] || BODIES[0];
    var g = function (lib, lo, hi, dflt) { var x = cv(s, ind, lib); return x ? lerp(lo, hi, x.f) : dflt; };
    var colT = cv(s, ind, 'coat') || cv(s, ind, 'coat5') || cv(s, ind, 'wingcolor') || cv(s, ind, 'roan') || cv(s, ind, 'scales');
    var col = colT ? PAINT[colT.name] || B.color : B.color, dark = shade(col.charAt(0) === '#' ? col : '#777777', .35);
    var rx = g('shape', 9.5, 13, 11.2), ry = g('fat', 5.6, 8.6, 6.8) * g('shape', .92, 1.12, 1);
    var cx = 21, cy = 20, o = '', front = '', top = cy - ry;
    var fluff = g('fur', 0, 3, 0) || g('feathers', 0, 3, 0);
    var tailL = g('tail', 3, 13, 6), legL = g('legs', 2.5, 7, 4), hindL = g('hindlegs', 2.5, 8, legL), eyeR = Math.max(g('eyes', .9, 1.7, 1.1), g('night', .9, 1.9, 1.1));
    if (body === 'insect') {   // top view, head to the right
      var abd = g('tail', 6, 11, 8), span = g('wings', 7, 15, 11);
      for (var k = 0; k < 3; k++) { var lx = 21 + k * 3.5; o += '<path d="M' + lx + ',18 l' + f1(-1 + k) + ',' + f1(-legL - 2) + ' M' + lx + ',22 l' + f1(-1 + k) + ',' + f1(legL + 2) + '" stroke="' + dark + '" stroke-width=".8"/>'; }
      o += '<ellipse cx="22" cy="' + f1(20 - span * .55) + '" rx="' + f1(span * .55) + '" ry="' + f1(span * .38) + '" fill="rgba(220,235,245,.75)" ' + LINE + '/><ellipse cx="22" cy="' + f1(20 + span * .55) + '" rx="' + f1(span * .55) + '" ry="' + f1(span * .38) + '" fill="rgba(220,235,245,.75)" ' + LINE + '/>';
      o += '<ellipse cx="' + f1(20 - abd * .6) + '" cy="20" rx="' + f1(abd) + '" ry="' + f1(ry * .55) + '" fill="' + col + '" ' + LINE + '/>';
      o += '<ellipse cx="24.5" cy="20" rx="3.6" ry="' + f1(ry * .45) + '" fill="' + col + '" ' + LINE + '/><circle cx="29.5" cy="20" r="2.6" fill="' + col + '" ' + LINE + '/>';
      var ant = g('ears', 3, 9, 5);
      o += '<path d="M31,19 l' + f1(ant) + ',' + f1(-ant * .7) + ' M31,21 l' + f1(ant) + ',' + f1(ant * .7) + '" stroke="' + dark + '" stroke-width=".7" fill="none"/>';
      o += '<circle cx="30.5" cy="18.4" r="' + f1(eyeR) + '" fill="#111"/><circle cx="30.5" cy="21.6" r="' + f1(eyeR) + '" fill="#111"/>';
      cx = 20 - abd * .6; rx = abd; ry = ry * .55;
    } else {
      // legs / fins behind the body
      if (body === 'fish') {
        o += '<polygon points="' + f1(cx - rx + 1) + ',20 ' + f1(cx - rx - tailL * .7) + ',' + f1(20 - tailL * .55) + ' ' + f1(cx - rx - tailL * .7) + ',' + f1(20 + tailL * .55) + '" fill="' + dark + '" ' + LINE + '/>';
        o += '<path d="M' + f1(cx - 4) + ',' + f1(top + .5) + ' q4,-5 9,0 Z" fill="' + dark + '"/>';
      } else {
        var ly = cy + ry - 1, legs = body === 'bird' ? [[cx + 1, legL]] : [[cx - rx * .55, hindL], [cx + rx * .5, legL]];
        legs.forEach(function (p) {
          o += '<line x1="' + f1(p[0]) + '" y1="' + f1(ly) + '" x2="' + f1(p[0] + (body === 'reptile' ? -2 : 0)) + '" y2="' + f1(ly + p[1]) + '" stroke="' + (body === 'bird' ? '#8a6e4e' : dark) + '" stroke-width="' + (body === 'bird' ? 1.2 : 2.2) + '" stroke-linecap="round"/>';
          var web = cv(s, ind, 'webbed'), claw = g('claws', 1, 3.2, 0);
          if (web && web.v > 0) o += '<polygon points="' + f1(p[0] - 1.5) + ',' + f1(ly + p[1]) + ' ' + f1(p[0] + 2.5 + web.v) + ',' + f1(ly + p[1] + .4) + ' ' + f1(p[0]) + ',' + f1(ly + p[1] - 1.5) + '" fill="' + dark + '" opacity=".8"/>';
          if (claw) o += '<path d="M' + f1(p[0] + .5) + ',' + f1(ly + p[1]) + ' l' + f1(claw) + ',.3" stroke="#e5dccd" stroke-width=".7"/>';
        });
        // tail
        if (body === 'bird') o += '<polygon points="' + f1(cx - rx + 2) + ',' + f1(cy - 2) + ' ' + f1(cx - rx - tailL * .8) + ',' + f1(cy - 3) + ' ' + f1(cx - rx - tailL * .8) + ',' + f1(cy + 1) + ' ' + f1(cx - rx + 2) + ',' + f1(cy + 2) + '" fill="' + dark + '" ' + LINE + '/>';
        else {
          var tw = body === 'reptile' ? 3 : 1.5, tip = cv(s, ind, 'tailtip'), tx = cx - rx + 1 - tailL * 1.2;
          o += '<path d="M' + f1(cx - rx + 1) + ',' + f1(cy + 1) + ' Q' + f1(cx - rx - tailL * .5) + ',' + f1(cy + 3) + ' ' + f1(tx) + ',' + f1(cy - tailL * .2) + '" stroke="' + col + '" stroke-width="' + tw + '" fill="none" stroke-linecap="round"/>';
          if (tip) o += '<circle cx="' + f1(tx) + '" cy="' + f1(cy - tailL * .2) + '" r="1.8" fill="' + (tip.v === 2 ? '#f4f2ec' : '#1f1b18') + '"' + (tip.v === 1 ? ' stroke="#f4f2ec" stroke-width="1"' : '') + '/>';
        }
      }
      // wings for land animals (bird: folded wing on the body later); others with a wings trait get a small wing
      var wingT = cv(s, ind, 'wings');
      if (fluff) o += '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + f1(rx + fluff * .6) + '" ry="' + f1(ry + fluff * .6) + '" fill="none" stroke="' + col + '" stroke-width="' + f1(fluff) + '" stroke-dasharray=".9 .7" stroke-linecap="round" opacity=".85"/>';
      var shell = cv(s, ind, 'shell');
      o += '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + f1(rx) + '" ry="' + f1(body === 'reptile' ? ry * .7 : ry) + '" fill="' + col + '" ' + LINE + '/>';
      if (shell) { var sh = lerp(3, 7, shell.f); o += '<path d="M' + f1(cx - rx * .85) + ',' + f1(cy - 1) + ' Q' + cx + ',' + f1(cy - ry - sh * 1.4) + ' ' + f1(cx + rx * .85) + ',' + f1(cy - 1) + ' Z" fill="' + shade('#8d7a55', .1) + '" ' + LINE + '/><path d="M' + f1(cx - rx * .4) + ',' + f1(cy - ry * .6 - sh * .5) + ' v' + f1(sh * .6) + ' M' + f1(cx + rx * .4) + ',' + f1(cy - ry * .6 - sh * .5) + ' v' + f1(sh * .6) + '" stroke="#5e4f34" stroke-width=".7"/>'; top = cy - ry - sh; }
      if (wingT && body !== 'bird' && body !== 'fish') o += '<path d="M' + f1(cx + 2) + ',' + f1(top + 1) + ' l' + f1(-lerp(5, 12, wingT.f)) + ',' + f1(-lerp(3, 7, wingT.f)) + ' l' + f1(lerp(2, 5, wingT.f)) + ',' + f1(lerp(4, 8, wingT.f)) + ' Z" fill="rgba(210,225,235,.8)" ' + LINE + '/>';
      if (wingT && body === 'fish') o += '<ellipse cx="' + f1(cx + 3) + '" cy="' + f1(cy + 2) + '" rx="' + f1(lerp(2, 5, wingT.f)) + '" ry="1.6" fill="' + dark + '" transform="rotate(25 ' + f1(cx + 3) + ' ' + f1(cy + 2) + ')"/>';
      if (body === 'bird') { var wl = wingT ? lerp(7, 14, wingT.f) : 10; o += '<ellipse cx="' + f1(cx + 6 - wl / 2) + '" cy="' + f1(cy - 1) + '" rx="' + f1(wl / 2) + '" ry="3.4" fill="' + dark + '" transform="rotate(-6 ' + f1(cx + 6 - wl / 2) + ' ' + f1(cy - 1) + ')"/>'; }
    }
    // patterns on the body
    var belly = cv(s, ind, 'belly');
    if (belly && belly.v > 0 && body !== 'insect') o += '<ellipse cx="' + f1(cx + 1) + '" cy="' + f1(cy + ry * .45) + '" rx="' + f1(rx * .65) + '" ry="' + f1(ry * .4) + '" fill="#f2ecdf" opacity="' + (belly.v === 1 ? .45 : .9) + '"/>';
    var DOTS = [[-.5, -.3], [.1, -.5], [.5, -.1], [-.2, .2], [.3, .35], [-.65, .1], [0, -.05], [.62, -.42], [-.4, -.55], [.15, .55]];
    var dots = function (n, fill, r0, extra) {
      var d = '';
      for (var i = 0; i < n; i++) d += '<circle cx="' + f1(cx + DOTS[i][0] * rx) + '" cy="' + f1(cy + DOTS[i][1] * ry) + '" r="' + r0 + '" fill="' + (typeof fill === 'function' ? fill(i) : fill) + '"' + (extra || '') + '/>';
      return d;
    };
    if (colT && colT.name === 'speckled') o += dots(9, '#2c2722', .7);
    if (colT && colT.name === 'roan') o += dots(10, '#f1ece4', .8);
    if (colT && colT.name === 'checkered') o += dots(10, function (i) { return i % 2 ? '#262220' : '#f2f0ea'; }, 1.1);
    var spots = cv(s, ind, 'spots'); if (spots && spots.v) o += dots(spots.v * 4 + 1, shade(col.charAt(0) === '#' ? col : '#777777', .55), 1);
    var mk = cv(s, ind, 'markings'), bands = 0, mdots = 0;
    var st = cv(s, ind, 'stripes'); if (st && st.v) bands = st.v === 1 ? -1 : 3;
    if (mk) { if (mk.v === 1 || mk.v === 3) mdots = 6; if (mk.v === 2 || mk.v === 3) bands = 3; }
    if (bands) for (var b = 0; b < 3; b++) o += '<path d="M' + f1(cx - rx * .5 + b * rx * .45) + ',' + f1(cy - ry * .9) + ' q1.5,' + f1(ry * .9) + ' 0,' + f1(ry * 1.8) + '" stroke="' + shade(col.charAt(0) === '#' ? col : '#777777', .6) + '" stroke-width="' + (bands < 0 ? .8 : 1.6) + '" fill="none" opacity="' + (bands < 0 ? .5 : .9) + '"/>';
    if (mdots) o += dots(mdots, '#f4f0e6', .9);
    var glow = cv(s, ind, 'glow'); if (glow && glow.v) o += dots(glow.v * 3, '#fff36b', 1, ' stroke="#ffe600" stroke-width="1.2" stroke-opacity=".45"');
    var spines = cv(s, ind, 'spines'); if (spines && spines.v) for (var p = 0; p < 6; p++) { var px = cx - rx * .7 + p * rx * .28; o += '<path d="M' + f1(px) + ',' + f1(cy - ry * .85) + ' l' + f1(-.8) + ',' + f1(-spines.v * 2.6) + ' l2,' + f1(spines.v * 2.4) + '" fill="' + dark + '"/>'; }
    if (body === 'insect') return o;
    // head
    var neck = g('neck', 0, 7, 1.5), hx = cx + rx - (body === 'fish' ? 3 : 1) + neck * .55, hy = cy - ry * .4 - neck, hr = body === 'bird' ? 5.2 : body === 'reptile' ? 4.4 : body === 'fish' ? 0 : 5.2;
    if (body !== 'fish') {
      if (neck > 2) front += '<line x1="' + f1(cx + rx * .6) + '" y1="' + f1(cy - ry * .4) + '" x2="' + f1(hx) + '" y2="' + f1(hy) + '" stroke="' + col + '" stroke-width="' + f1(hr * 1.1) + '" stroke-linecap="round"/>';
      var ears = g('ears', 1.2, 3.6, body === 'mammal' ? 1.8 : 0), tufts = cv(s, ind, 'tufts');
      if (ears) front += '<ellipse cx="' + f1(hx - 1.5) + '" cy="' + f1(hy - hr + .5) + '" rx="' + f1(ears * .6) + '" ry="' + f1(ears) + '" fill="' + dark + '"/>';
      if (tufts && tufts.v) front += '<path d="M' + f1(hx - 1.5) + ',' + f1(hy - hr - ears + 1) + ' l-.5,' + f1(-tufts.v * 2.2) + '" stroke="' + dark + '" stroke-width="1"/>';
      var crest = cv(s, ind, 'crest'); if (crest && crest.v) front += '<path d="M' + f1(hx - 2) + ',' + f1(hy - hr + 1) + ' q1,' + f1(-crest.v * 3.5) + ' 4,' + f1(-crest.v * 1.5) + ' z" fill="#c2553a"/>';
      front += body === 'reptile' ? '<ellipse cx="' + f1(hx + 1) + '" cy="' + f1(hy + 1) + '" rx="' + f1(hr * 1.3) + '" ry="' + f1(hr * .75) + '" fill="' + col + '" ' + LINE + '/>' : '<circle cx="' + f1(hx) + '" cy="' + f1(hy) + '" r="' + hr + '" fill="' + col + '" ' + LINE + '/>';
      var mouthD = g('beak', 0, 1, -1) >= 0 ? g('beak', 0, 1, 0) : g('jaws', 0, 1, -1);
      if (body === 'bird') { var bd = lerp(1.8, 4.5, mouthD < 0 ? .4 : mouthD); front += '<polygon points="' + f1(hx + hr - .5) + ',' + f1(hy - bd * .8) + ' ' + f1(hx + hr + 6) + ',' + f1(hy + .5) + ' ' + f1(hx + hr - .5) + ',' + f1(hy + bd * .7) + '" fill="#d8bf8e" ' + LINE + '/>'; }
      else if (mouthD >= 0) front += '<path d="M' + f1(hx + hr * .4) + ',' + f1(hy + 1) + ' l' + f1(lerp(2, 5, mouthD)) + ',' + f1(lerp(.5, 1.5, mouthD)) + '" stroke="#2a1f1a" stroke-width="' + f1(lerp(.6, 1.4, mouthD)) + '"/>';
    } else { hx = cx + rx - 3; hy = cy - 1; }
    var tongue = g('tongue', 1, 7, 0); if (tongue && body !== 'bird') front += '<path d="M' + f1(hx + hr + .2) + ',' + f1(hy + 1.5) + ' l' + f1(tongue) + ',.6" stroke="#d65a6a" stroke-width=".9"/>';
    var wh = g('whiskers', 2, 7, 0); if (wh) front += '<path d="M' + f1(hx + hr - .5) + ',' + f1(hy + .5) + ' l' + f1(wh) + ',-1.4 M' + f1(hx + hr - .5) + ',' + f1(hy + 1) + ' l' + f1(wh) + ',1.4" stroke="#3a3028" stroke-width=".45"/>';
    var iris = cv(s, ind, 'eyecolor'), ex = hx + (body === 'fish' ? 0 : hr * .35), ey = hy - (body === 'fish' ? 1.5 : 1.2);
    front += '<circle cx="' + f1(ex) + '" cy="' + f1(ey) + '" r="' + f1(eyeR + .5) + '" fill="' + (iris ? IRIS[iris.name] || '#333' : '#fff') + '"/><circle cx="' + f1(ex + .2) + '" cy="' + f1(ey) + '" r="' + f1(eyeR * .55) + '" fill="#000"/>';
    return o + front;
  }

  var DRAW = { finch: finch, moth: moth, tundra: lemming, desert: kangarooRat, marsh: vole };
  var HIDDEN = { finch: [], moth: ['emerge', 'hearing'], tundra: ['litter'], desert: ['kidney'], marsh: ['swim', 'climb', 'salt'] };
  var cache = {}, ccache = typeof WeakMap === 'function' ? new WeakMap() : null;
  function has(s) { return !!(s && (s.custom || DRAW[s.id])); }
  /* The drawing for one individual, centred on (x, y), k = scale. */
  function draw(s, ind, x, y, k) {
    var key = ind.g.join(''), C = cache;
    if (s.custom) {   // each student design is its own object, so cache per design
      C = ccache && ccache.get(s); if (!C) { C = {}; if (ccache) ccache.set(s, C); }
    } else key = s.id + ':' + key;
    if (!C[key]) {
      var sz = s.custom ? (function () { var a = cv(s, ind, 'size'), b = cv(s, ind, 'size5'); return a ? lerp(.82, 1.15, a.f) : b ? lerp(.72, 1.22, b.f) : 1; })() : pick([.85, 1, 1.15], tv(s, ind, 'size'));
      C[key] = '<g transform="scale(' + f1(sz * 100) / 100 + ') translate(-24,-18)">' + (s.custom ? custom(s, ind) : DRAW[s.id](s, ind)) + '</g>';
    }
    return '<g transform="translate(' + f1(x) + ',' + f1(y) + ') scale(' + (k || 1) + ')">' + C[key] + '</g>';
  }
  function hiddenTraits(s) {
    if (s.custom) return s.traits.filter(function (t) { return !customShown(s, t.lib); });
    var h = HIDDEN[s.id] || []; return s.traits.filter(function (t) { return h.indexOf(t.id) >= 0; }); }

  /* ---------- habitat scenes (W x H = 640 x 300) ---------- */
  function rnd(seed) { var x = seed % 2147483647; if (x <= 0) x += 2147483646; return function () { x = x * 16807 % 2147483647; return (x - 1) / 2147483646; }; }
  function blobs(r, n, colors, w, h, y0, rmin, rmax) {
    var o = '';
    for (var i = 0; i < n; i++) o += '<ellipse cx="' + f1(r() * w) + '" cy="' + f1(y0 + r() * h) + '" rx="' + f1(rmin + r() * (rmax - rmin)) + '" ry="' + f1((rmin + r() * (rmax - rmin)) * .6) + '" fill="' + colors[i % colors.length] + '"/>';
    return o;
  }
  /* Returns { svg, label, top } for a scenario under the current conditions. top: where animals may stand (y range). */
  function scene(s, conds) {
    var on = function (c) { return conds.indexOf(c) >= 0; }, r = rnd(7), W = 640, H = 300, o = '', label;
    if (s.custom) return customScene(s, on, r);
    if (s.id === 'moth') {
      var soot = on('soot');
      o += '<rect width="640" height="300" fill="' + (soot ? '#2f2b28' : '#c8cab6') + '"/>';
      for (var i = 0; i < 40; i++) { var x = r() * W; o += '<path d="M' + f1(x) + ',0 q' + f1(r() * 16 - 8) + ',150 ' + f1(r() * 8 - 4) + ',300" stroke="' + (soot ? '#24211f' : '#a9ab98') + '" stroke-width="' + f1(1 + r() * 3) + '" fill="none"/>'; }
      o += blobs(r, 70, soot ? ['#3b3733', '#272421'] : ['#dfe3cf', '#a8b596', '#eef0e2'], W, H, 0, 6, 22);
      label = soot ? 'Tree bark blackened by soot' : 'Pale tree bark covered in lichen';
      return { svg: o, label: label, y0: 30, y1: 285 };
    }
    if (s.id === 'tundra') {
      var melt = on('melt'), ice = on('ice');
      o += '<rect width="640" height="90" fill="#cfdde8"/>';
      o += '<rect y="80" width="640" height="220" fill="' + (melt ? '#7b6448' : ice ? '#dcebf3' : '#f2f5f7') + '"/>';
      o += blobs(r, 26, melt ? ['#8f7a55', '#5f7a45', '#6b5236'] : ice ? ['#c4dbe8', '#eaf4f9'] : ['#dfe5ea', '#ffffff', '#9aa0a6'], W, 200, 95, 6, 26);
      label = melt ? 'Early melt: bare brown ground' : ice ? 'Ice crust over the snow' : 'Snow-covered tundra';
      return { svg: o, label: label, y0: 110, y1: 285 };
    }
    if (s.id === 'desert') {
      var fire = on('fire');
      o += '<rect width="640" height="90" fill="#f1d9b0"/><rect y="80" width="640" height="220" fill="#dcc59b"/>';
      o += blobs(r, 30, ['#cdb385', '#e8d6ae', '#bfa77a'], W, 200, 95, 8, 30);
      for (var j = 0; j < 9; j++) { var cx = r() * W, cy = 100 + r() * 180; o += '<circle cx="' + f1(cx) + '" cy="' + f1(cy) + '" r="' + f1(8 + r() * 8) + '" fill="' + (fire ? '#2f2a25' : '#6f7a4a') + '"/>'; }
      if (fire) o += blobs(r, 18, ['#3d352d', '#4a3f34'], W, 200, 95, 14, 40);
      label = fire ? 'Burned desert scrub after a wildfire' : 'Sandy desert with creosote bushes';
      return { svg: o, label: label, y0: 110, y1: 285 };
    }
    if (s.id === 'marsh') {
      var surge = on('surge'), snow = on('snow');
      o += '<rect width="640" height="300" fill="' + (snow ? '#eef2f4' : '#7f8c4c') + '"/>';
      o += '<path d="M0,' + (surge ? 120 : 200) + ' C160,' + (surge ? 160 : 230) + ' 320,' + (surge ? 110 : 180) + ' 640,' + (surge ? 150 : 220) + ' L640,300 L0,300 Z" fill="#6f93a3" opacity=".9"/>';
      if (!snow) for (var g = 0; g < 120; g++) { var gx = r() * W, gy = 20 + r() * 260; o += '<path d="M' + f1(gx) + ',' + f1(gy) + ' l' + f1(r() * 4 - 2) + ',-9" stroke="' + (r() < .5 ? '#5f6d35' : '#a0a866') + '" stroke-width="1.2"/>'; }
      label = surge ? 'Storm surge: much of the marsh is under water' : snow ? 'Snow on the marsh' : 'Salt marsh grass with tidal channels';
      return { svg: o, label: label, y0: 30, y1: surge ? 115 : 190 };
    }
    // finch: Daphne Major
    var dry = on('drought'), wet = on('elnino');
    o += '<rect width="640" height="90" fill="#bcd6e6"/><rect y="80" width="640" height="220" fill="' + (dry ? '#6e5b4b' : '#5b4a3f') + '"/>';
    o += blobs(r, 30, ['#4c3e35', '#6a594c', '#3f342d'], W, 200, 95, 8, 28);
    for (var k = 0; k < 10; k++) { var bx = r() * W, by = 100 + r() * 180; o += '<circle cx="' + f1(bx) + '" cy="' + f1(by) + '" r="' + f1(7 + r() * 9) + '" fill="' + (wet ? '#4f8a3c' : dry ? '#8a7a5a' : '#6d7d45') + '"/>'; }
    label = dry ? 'Dry, bare volcanic island in the drought' : wet ? 'Green island after El Niño rains' : 'Rocky volcanic island with shrubs';
    return { svg: o, label: label, y0: 110, y1: 285 };
  }
  /* Habitat scenes for student-made scenarios: one palette per habitat, changed by events. */
  var HAB = {
    desert: { sky: '#f1d9b0', ground: '#dcc59b', bits: ['#cdb385', '#e8d6ae', '#bfa77a'], plants: '#6f7a4a', name: 'Sandy desert' },
    tundra: { sky: '#cfdde8', ground: '#f2f5f7', bits: ['#dfe5ea', '#ffffff', '#9aa0a6'], plants: '#8a9a8a', name: 'Snowy tundra' },
    wetlands: { sky: '#c9dde3', ground: '#6f8a4a', bits: ['#5f7a3c', '#8aa05a'], plants: '#3f6a3a', water: 200, name: 'Wetland with ponds' },
    marsh: { sky: '#cfdfe6', ground: '#7f8c4c', bits: ['#6b7a3c', '#a0a866'], plants: '#5f6d35', water: 215, name: 'Salt marsh with tidal channels' },
    plains: { sky: '#cde3ef', ground: '#b9b46a', bits: ['#a8a35a', '#cfc985', '#8f9a4a'], plants: '#7f8a3a', name: 'Grassy plains' },
    highlands: { sky: '#d3dfe8', ground: '#8b9478', bits: ['#9aa0a6', '#7a8466', '#b3b8ae'], plants: '#5f6f4a', name: 'Rocky highlands' },
    forest: { sky: '#5f7a52', ground: '#5a4a35', bits: ['#6b5a40', '#4a6a3a', '#3f3426'], plants: '#2f5a2f', trunks: '#3f3020', name: 'Forest floor' },
    rainforest: { sky: '#2f5a35', ground: '#3f5a2c', bits: ['#2f6a35', '#4f8a3f', '#26472a'], plants: '#1f4a25', trunks: '#4a3a28', name: 'Rainforest' },
    basin: { sky: '#cde3d8', ground: '#5f8a45', bits: ['#4f7a3a', '#7aa05a'], plants: '#2f6a35', water: 195, name: 'Tropical basin with river channels' }
  };
  function customScene(s, on, r) {
    var spec = s.spec || {}, P = HAB[spec.habitat] || HAB.plains, o = '', W = 640;
    if ((s.body || '') === 'fish') {   // fish live in the water: an underwater view
      o += '<rect width="640" height="300" fill="#4f8aa6"/><rect y="250" width="640" height="50" fill="' + P.ground + '"/>';
      for (var w = 0; w < 30; w++) { var wx = r() * W; o += '<path d="M' + f1(wx) + ',300 q' + f1(r() * 10 - 5) + ',-30 ' + f1(r() * 6 - 3) + ',-' + f1(30 + r() * 50) + '" stroke="' + P.plants + '" stroke-width="2" fill="none"/>'; }
      return { svg: o, label: 'Under the water in the ' + (spec.habitat || 'habitat'), y0: 40, y1: 245 };
    }
    var ground = on('fire') ? '#3b332c' : on('snow') ? '#f2f5f7' : on('thaw') ? '#7b6448' : on('drought') ? '#b8a272' : P.ground;
    var water = P.water ? (on('flood') || on('tide') || on('storm') ? P.water - 80 : on('drought') ? P.water + 40 : P.water) : (on('flood') ? 230 : 0);
    o += '<rect width="640" height="90" fill="' + P.sky + '"/><rect y="80" width="640" height="220" fill="' + ground + '"/>';
    if (P.trunks) for (var t = 0; t < 7; t++) { var tx = 20 + r() * 600; o += '<rect x="' + f1(tx) + '" y="0" width="' + f1(10 + r() * 14) + '" height="' + f1(90 + r() * 30) + '" fill="' + P.trunks + '"/>'; }
    o += blobs(r, 28, on('fire') ? ['#4a3f34', '#2f2a25'] : on('snow') ? ['#e3e8ec', '#ffffff'] : P.bits, W, 200, 95, 8, 28);
    if (!on('fire') && !on('snow')) for (var k2 = 0; k2 < 10; k2++) o += '<circle cx="' + f1(r() * W) + '" cy="' + f1(100 + r() * 180) + '" r="' + f1(6 + r() * 9) + '" fill="' + P.plants + '"/>';
    if (water && water < 300) o += '<path d="M0,' + water + ' C160,' + (water + 25) + ' 320,' + (water - 20) + ' 640,' + (water + 15) + ' L640,300 L0,300 Z" fill="#6f93a3" opacity=".9"/>';
    var label = P.name + (on('snow') ? ', covered in snow' : on('fire') ? ', burned by fire' : on('drought') ? ', dried out in a drought' : on('flood') || on('tide') || on('storm') ? ', partly under water' : on('thaw') ? ', thawed to bare ground' : '');
    return { svg: o, label: label, y0: 110, y1: water && water < 300 ? Math.max(130, water - 5) : 285 };
  }
  /* A stable spot in the scene for each individual. */
  function spot(id, sc) { var r = rnd(id * 7919 + 13); r(); return { x: 24 + r() * 592, y: sc.y0 + r() * (sc.y1 - sc.y0) }; }

  var ART = { BODIES: BODIES, has: has, draw: draw, hiddenTraits: hiddenTraits, scene: scene, spot: spot };
  if (typeof module !== 'undefined' && module.exports) module.exports = ART; else root.NSL_ART = ART;
})(this);
