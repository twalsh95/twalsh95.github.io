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

  var DRAW = { finch: finch, moth: moth, tundra: lemming, desert: kangarooRat, marsh: vole };
  var HIDDEN = { finch: [], moth: ['emerge', 'hearing'], tundra: ['litter'], desert: ['kidney'], marsh: ['swim', 'climb', 'salt'] };
  var cache = {};
  function has(s) { return !!(s && DRAW[s.id]); }
  /* The drawing for one individual, centred on (x, y), k = scale. */
  function draw(s, ind, x, y, k) {
    var key = s.id + ':' + ind.g.join('');
    if (!cache[key]) {
      var size = pick([.85, 1, 1.15], tv(s, ind, 'size'));
      cache[key] = '<g transform="scale(' + size + ') translate(-24,-18)">' + DRAW[s.id](s, ind) + '</g>';
    }
    return '<g transform="translate(' + f1(x) + ',' + f1(y) + ') scale(' + (k || 1) + ')">' + cache[key] + '</g>';
  }
  function hiddenTraits(s) { var h = HIDDEN[s.id] || []; return s.traits.filter(function (t) { return h.indexOf(t.id) >= 0; }); }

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
  /* A stable spot in the scene for each individual. */
  function spot(id, sc) { var r = rnd(id * 7919 + 13); r(); return { x: 24 + r() * 592, y: sc.y0 + r() * (sc.y1 - sc.y0) }; }

  var ART = { has: has, draw: draw, hiddenTraits: hiddenTraits, scene: scene, spot: spot };
  if (typeof module !== 'undefined' && module.exports) module.exports = ART; else root.NSL_ART = ART;
})(this);
