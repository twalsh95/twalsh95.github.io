/* Natural Selection Lab: the page. All simulation math is in engine.js. */
(function () {
  'use strict';
  var E = window.NSEngine, SCN = window.NS_SCENARIOS, REPORT = window.NS_REPORT, CU = window.NS_CUSTOM, ART = window.NSL_ART;
  var KEY = 'natural-selection-lab:work', PREFS = 'natural-selection-lab:prefs';
  var main = document.getElementById('main'), live = document.getElementById('live');

  /* ---------- URL options (none of these are secret) ---------- */
  var q = new URLSearchParams(location.search);
  var HASH = (location.hash || '').slice(1); // plain #teacher / #gift also work where query strings are stripped
  var TEACHER = q.get('teacher') === '1' || HASH === 'teacher';
  var LOCK = {
    s: SCN.some(function (s) { return s.id === q.get('s'); }) ? q.get('s') : null,
    seed: /^\d{1,9}$/.test(q.get('seed') || '') ? (+q.get('seed') || 1) : null,
    actions: /^[0-5]$/.test(q.get('actions') || '') ? +q.get('actions') : null,
    table: q.get('table') === '1' || TEACHER,
    nogame: q.get('game') === '0',
    simple: q.get('simple') === '1'
  };
  var GIFT = q.get('gift') === '1' || HASH === 'gift' || /\/family\//.test(document.referrer || '');

  /* ---------- storage (sessionStorage only; guarded for private modes and embeds) ---------- */
  function sGet(k) { try { return JSON.parse(sessionStorage.getItem(k)); } catch (e) { return null; } }
  function sSet(k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage off: work stays in memory */ } }
  function sDel(k) { try { sessionStorage.removeItem(k); } catch (e) { /* ignore */ } }

  /* Built-in scenarios, plus the student's own ("custom-1", "custom-2"...), built from their saved designs. */
  var COMMON = (function () { var o = {}; ['founders', 'crowd', 'few', 'crowdHarsh', 'crowdBirths', 'fewBirths', 'cap', 'mutation', 'migrantGroup', 'actions'].forEach(function (k) { o[k] = SCN[1][k]; }); return o; })();
  var customCache = {};
  /* Simplified traits: every trait uses dominant and recessive alleles (the MCAS boundary). Fixed while a population is running. */
  function simpleOn() { return LOCK.simple || !!(prefs && prefs.simple); }
  var simpleCache = typeof WeakMap === 'function' ? new WeakMap() : null;
  function simplify(s0) {
    if (!s0 || !simpleOn()) return s0;
    var c = simpleCache && simpleCache.get(s0);
    if (c) return c;
    c = Object.assign({}, s0, { traits: s0.traits.map(function (t) {
      var g = E.genetics(t);
      if (g.mode === 'series') return t;
      var n = t.variants.length;
      // the last variant listed is dominant, the first recessive (the same default as the trait builder)
      return Object.assign({}, t, { inherit: { mode: 'series', order: t.variants.map(function (_, i) { return n - 1 - i; }) }, simplified: g.mode, real: null, realWas: t.real || null });
    }) });
    if (simpleCache) simpleCache.set(s0, c);
    return c;
  }
  function scById(id) { return simplify(scByIdRaw(id)); }
  function scByIdRaw(id) {
    for (var i = 0; i < SCN.length; i++) if (SCN[i].id === id) return SCN[i];
    var spec = S && S.customs && S.customs[id];
    if (!spec) return null;
    var key = JSON.stringify(spec);
    if (!customCache[id] || customCache[id].key !== key) {
      var built = null;
      try { if (!CU.validate(spec).length) built = CU.build(spec, COMMON, id); } catch (e) { built = null; }   // designs from an older version are skipped
      customCache[id] = { key: key, sc: built };
    }
    return customCache[id].sc;
  }
  function customList() { return Object.keys((S && S.customs) || {}).map(scById).filter(Boolean); }
  function fresh() { return { view: 'home', scId: null, predictions: {}, setup: {}, runs: [], report: { answers: {}, include: {}, cites: [] }, live: null, nextRun: 1 }; }
  var S = sGet(KEY) || fresh();
  var prefs = sGet(PREFS) || { scale: 0, speak: false, motion: false, simple: false };
  /* Lab mode and Field Station (game) mode each keep their own live run; `run` is the one on screen. */
  function load(r) { var s0 = r && scById(r.scenarioId); if (!s0 || (r.pop && r.pop.length && !r.pop[0].a)) return null; E.attach(r, s0); if (!r.steps) r.steps = s0.steps; return r; }
  var labRun = load(S.live), gameRun = load(S.liveGame);
  var run = S.mode === 'game' ? gameRun : labRun;
  function setMode(m) {
    if (m === S.mode) return;
    if (S.mode === 'game') gameRun = run; else labRun = run;
    S.mode = m; run = m === 'game' ? gameRun : labRun;
  }
  var nameField = ''; // the report name is never stored
  function save() {
    if (S.mode === 'game') gameRun = run; else labRun = run;
    S.live = labRun; S.liveGame = gameRun; sSet(KEY, S);
  }

  function sc() { return scById(S.scId); }

  /* ---------- helpers ---------- */
  function h(tag, attrs) {
    var el = document.createElement(tag);
    if (attrs) for (var k in attrs) {
      var v = attrs[k];
      if (v == null || v === false) continue;
      if (k === 'text') el.textContent = v;
      else if (k === 'html') el.innerHTML = v; // only ever used with our own markup
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
      else if (v === true) el.setAttribute(k, '');
      else el.setAttribute(k, v);
    }
    for (var i = 2; i < arguments.length; i++) add(el, arguments[i]);
    return el;
  }
  function add(el, c) {
    if (c == null || c === false) return;
    if (Array.isArray(c)) { c.forEach(function (x) { add(el, x); }); return; }
    el.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c);
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function pct(x) { return Math.round(x * 100) + '%'; }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  var toastTimer = null;
  function toast(msg) {
    var t = document.getElementById('toast');
    t.textContent = msg; t.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.hidden = true; }, 6000);
  }
  /* In-page yes/no dialog (alert and confirm are blocked in embeds and sandboxed frames). */
  function ask(title, text, yesLabel, onYes) {
    var dlg = h('dialog', { 'aria-labelledby': 'ask-h' }, h('h2', { id: 'ask-h' }, title), h('p', null, text),
      h('div', { class: 'row row--end' }, btn('Cancel', function () { dlg.close(); }),
        btn(yesLabel, function () { dlg.close(); onYes(); }, 'btn--danger')));
    dlg.addEventListener('close', function () { dlg.remove(); });
    document.body.appendChild(dlg); dlg.showModal();
  }
  function announce(msg) { live.textContent = ''; setTimeout(function () { live.textContent = msg; }, 30); }
  function genLabel(s, g) {
    if (s.yearOffset) return g === 0 ? 'Start (' + (s.yearOffset) + ')' : String(s.yearOffset + g);
    return g === 0 ? 'Start' : 'Generation ' + g;
  }
  function phr(t, v) { return t.variants[v] + ' ' + (t.noun || t.name.toLowerCase()); }
  function genIn(s, g) { return g === 0 ? 'At the start' : 'In ' + (s.yearOffset ? String(s.yearOffset + g) : 'generation ' + g); }
  function genShort(s, g) { return s.yearOffset ? String(s.yearOffset + g) : String(g); }
  function newSeed() { return 1 + Math.floor(Math.random() * 99999); }
  function evDef(s, id) { for (var i = 0; i < s.events.length; i++) if (s.events[i].id === id) return s.events[i]; return null; }
  function btn(label, onclick, cls, extra) { var a = { type: 'button', class: 'btn ' + (cls || ''), onclick: onclick }; for (var k in extra) a[k] = extra[k]; return h('button', a, label); }

  /* ---------- read aloud (built-in speech synthesis only) ---------- */
  var canSpeak = 'speechSynthesis' in window && typeof SpeechSynthesisUtterance === 'function';
  function speakBtn(getText) {
    return btn([h('span', { 'aria-hidden': 'true', text: '🔊' }), ' Read aloud'], function () {
      if (speechSynthesis.speaking) { speechSynthesis.cancel(); return; }
      var u = new SpeechSynthesisUtterance(typeof getText === 'function' ? getText() : getText);
      u.rate = 0.95; speechSynthesis.speak(u);
    }, 'btn--small speak');
  }

  /* ---------- prefs ---------- */
  function applyPrefs() {
    document.documentElement.style.setProperty('--scale', String([1, 1.12, 1.25, 1.4][Math.max(0, Math.min(3, prefs.scale))]));
    document.body.classList.toggle('can-speak', canSpeak && prefs.speak);
    document.body.classList.toggle('reduce-motion', !!prefs.motion);
    document.getElementById('pref-speak').checked = !!prefs.speak;
    document.getElementById('pref-motion').checked = !!prefs.motion;
    refreshSimple();
    document.getElementById('pref-speak').disabled = !canSpeak;
  }
  document.querySelectorAll('[data-text]').forEach(function (b) {
    b.addEventListener('click', function () { prefs.scale = Math.max(0, Math.min(3, prefs.scale + +b.getAttribute('data-text'))); sSet(PREFS, prefs); applyPrefs(); });
  });
  document.getElementById('pref-speak').addEventListener('change', function (e) { prefs.speak = e.target.checked; sSet(PREFS, prefs); applyPrefs(); });
  function simpleLocked() { return [run, labRun, gameRun].some(function (r) { return r && !r.over; }); }
  function refreshSimple() {
    var cb = document.getElementById('pref-simple'), note = document.getElementById('simple-note');
    if (!cb) return;
    cb.checked = simpleOn();
    cb.disabled = LOCK.simple || simpleLocked();
    note.textContent = LOCK.simple ? 'Turned on by your teacher.' :
      simpleLocked() ? 'Locked while a population is running. You can change it after the run ends.' :
      'Every trait uses dominant and recessive alleles only. Applies to the next population you start.';
  }
  document.getElementById('pref-simple').addEventListener('change', function (e) {
    if (LOCK.simple || simpleLocked()) { refreshSimple(); return; }
    prefs.simple = e.target.checked; sSet(PREFS, prefs);
    // finished populations on screen were made with the old setting, so they close (saved runs stay in the report)
    if (S.mode === 'game') gameRun = run; else labRun = run;
    labRun = gameRun = run = null; S.live = S.liveGame = null; S.punnett = null;
    save(); refreshSimple(); go(S.scId ? 'intro' : 'home');
    toast(prefs.simple ? 'Simplified traits is on.' : 'Simplified traits is off.');
  });
  document.getElementById('pref-motion').addEventListener('change', function (e) { prefs.motion = e.target.checked; sSet(PREFS, prefs); applyPrefs(); });
  document.getElementById('clear-work').addEventListener('click', function () {
    document.querySelector('.menu').open = false;
    ask('Clear my work?', 'This removes all of your predictions, runs, report answers and scenario designs from this tab. It can\'t be undone.', 'Clear my work', function () {
      stopPlay(); sDel(KEY); S = fresh(); run = labRun = gameRun = null; nameField = '';
      go(LOCK.s ? 'intro' : 'home', LOCK.s);
      toast('Your work was cleared.');
    });
  });
  document.querySelectorAll('[data-go]').forEach(function (b) {
    b.addEventListener('click', function () { document.querySelector('.menu').open = false; go(b.getAttribute('data-go')); });
  });

  /* ---------- gift mode (family hub only) ---------- */
  (function gift() {
    if (!GIFT) return;
    var dlg = document.getElementById('gift');
    // the note stays hidden until its placeholder text is replaced with a real message
    var ready = !/\[[^\]]*\]/.test(dlg.textContent);
    document.getElementById('back-hub').hidden = false;
    if (!ready) return;
    document.querySelectorAll('.gift-only').forEach(function (el) { el.hidden = false; });
    document.getElementById('gift-open').addEventListener('click', function () { dlg.showModal(); });
    document.getElementById('gift-close').addEventListener('click', function () { dlg.close(); });
    var seen = null; try { seen = localStorage.getItem('family:natural-selection-lab:gift-seen'); } catch (e) { /* ignore */ }
    if (!seen && dlg.showModal) {
      dlg.showModal();
      dlg.addEventListener('close', function () { try { localStorage.setItem('family:natural-selection-lab:gift-seen', '1'); } catch (e) { /* ignore */ } }, { once: true });
    }
  })();

  /* ---------- SVG drawing ---------- */
  var DASH = ['', '7 4', '2 3', '9 3 2 3', '1 5'];
  function shape(v, x, y, r, cls, extra) {
    extra = extra || '';
    if (v === 0) return '<circle class="' + cls + '" cx="' + x + '" cy="' + y + '" r="' + r + '"' + extra + '/>';
    if (v === 1) return '<polygon class="' + cls + '" points="' + [x, y - r * 1.2, x + r * 1.2, y, x, y + r * 1.2, x - r * 1.2, y].join(' ') + '"' + extra + '/>';
    if (v === 2) return '<polygon class="' + cls + '" points="' + [x, y - r * 1.2, x + r * 1.15, y + r * .9, x - r * 1.15, y + r * .9].join(' ') + '"' + extra + '/>';
    if (v === 3) return '<rect class="' + cls + '" x="' + (x - r * .9) + '" y="' + (y - r * .9) + '" width="' + (r * 1.8) + '" height="' + (r * 1.8) + '"' + extra + '/>';
    var pts = [];
    for (var k = 0; k < 10; k++) { var a = -Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? r * .55 : r * 1.3; pts.push((x + rr * Math.cos(a)).toFixed(1), (y + rr * Math.sin(a)).toFixed(1)); }
    return '<polygon class="' + cls + '" points="' + pts.join(' ') + '"' + extra + '/>';
  }
  function legend(t, labels) {
    return h('div', { class: 'legend' }, (labels || t.variants).map(function (name, v) {
      return h('span', null, h('span', { html: '<svg viewBox="0 0 36 16" aria-hidden="true"><line x1="2" y1="8" x2="34" y2="8" class="c' + v + '" stroke-width="2.5" stroke-dasharray="' + DASH[v] + '"/>' + shape(v, 18, 8, 4.5, 'c' + v) + '</svg>' }), name);
    }));
  }
  var svgId = 0;
  /* Line chart: lines [{vals, v}] (v = variant index, or null for population), x from 0..steps */
  function chartSVG(o) {
    var W = 320, H = o.h || 150, L = 32, R = 10, T = 16, B = 22, id = 'p' + (++svgId);
    var x = function (g) { return L + (W - L - R) * g / o.steps; };
    var y = function (v) { return T + (H - T - B) * (1 - v / o.yMax); };
    var s = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(o.desc) + '"><defs><pattern id="' + id + '" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" stroke="var(--band)" stroke-width="2" opacity=".35"/></pattern></defs>';
    var labelEnd = -1;
    (o.bands || []).forEach(function (b) {
      if (b.start > o.upTo) return;
      var x0 = x(Math.max(0, b.start - 0.5)), x1 = x(Math.min(o.steps, Math.min(b.end, o.upTo) + 0.5));
      s += '<rect x="' + x0 + '" y="' + T + '" width="' + Math.max(2, x1 - x0) + '" height="' + (H - T - B) + '" fill="url(#' + id + ')"/>';
      if (x0 + 2 > labelEnd) { s += '<text x="' + (x0 + 2) + '" y="' + (T - 4) + '">' + esc(b.label) + '</text>'; labelEnd = x0 + 2 + b.label.length * 5.2 + 4; }
      s += '<rect x="' + x0 + '" y="' + T + '" width="' + Math.max(2, x1 - x0) + '" height="' + (H - T - B) + '" fill="transparent"><title>' + esc(b.label) + '</title></rect>';
    });
    [0, 0.5, 1].forEach(function (f) {
      var yy = y(o.yMax * f);
      s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + yy + '" y2="' + yy + '" stroke="var(--line)"/>';
      s += '<text x="' + (L - 4) + '" y="' + (yy + 3) + '" text-anchor="end">' + (o.pct ? Math.round(f * 100) + '%' : Math.round(o.yMax * f)) + '</text>';
    });
    (o.marks || []).forEach(function (m) {
      if (m.y > o.yMax) return;
      var yy = y(m.y);
      s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + yy + '" y2="' + yy + '" stroke="var(--ink-soft)" stroke-dasharray="4 3" opacity=".7"/>';
      s += '<text x="' + (W - R - 2) + '" y="' + (yy - 3) + '" text-anchor="end" class="mark">' + esc(m.label) + '</text>';
    });
    if (o.sel != null) s += '<line x1="' + x(o.sel) + '" x2="' + x(o.sel) + '" y1="' + T + '" y2="' + (H - B) + '" stroke="var(--focus)" stroke-width="2"/>';
    var every = o.steps > 12 ? 5 : 2;
    for (var g = 0; g <= o.steps; g += every) s += '<text x="' + x(g) + '" y="' + (H - 6) + '" text-anchor="middle">' + esc(o.xLabel(g)) + '</text>';
    o.lines.forEach(function (ln) {
      var cls = ln.v == null ? 'cn' : 'c' + ln.v;
      var pts = ln.vals.map(function (v, g) { return x(g).toFixed(1) + ',' + y(v).toFixed(1); }).join(' ');
      if (ln.vals.length > 1) s += '<polyline points="' + pts + '" fill="none" class="' + cls + '" style="fill:none" stroke-width="2.5" stroke-dasharray="' + (ln.v == null ? '' : DASH[ln.v]) + '" stroke-linejoin="round"/>';
      var last = ln.vals.length - 1;
      if (last >= 0) s += ln.v == null ? '<circle class="cn" cx="' + x(last) + '" cy="' + y(ln.vals[last]) + '" r="3"/>' : shape(ln.v, x(last), y(ln.vals[last]), 4, cls);
    });
    if (o.sel != null) for (var gg = 0; gg <= o.upTo; gg++) s += '<rect data-gen="' + gg + '" class="hit" x="' + (x(gg) - (W - L - R) / o.steps / 2) + '" y="' + T + '" width="' + ((W - L - R) / o.steps) + '" height="' + (H - T - B) + '" fill="transparent"><title>' + esc(o.xLabel(gg)) + '</title></rect>';
    if (o.extinctAt != null) s += '<text x="' + x(o.extinctAt) + '" y="' + (y(0) - 6) + '" text-anchor="middle" style="font-weight:700;fill:var(--danger)">✕ died out</text>';
    return s + '</svg>';
  }
  function bandsFor(r, s) { return r.events.map(function (e) { return { start: e.start, end: e.end, label: evDef(s, e.id).title }; }); }
  function traitChart(r, s, ti, small, sel, alleles) {
    var H = r.history, t = s.traits[ti];
    var labels = alleles ? allelesOf(s)[ti].names.map(function (a) { return 'allele ' + a; }) : t.variants;
    var freq = function (hh) { return alleles ? (E.alleleFreq(hh, ti) || labels.map(function () { return 0; })) : E.freqPct(hh, ti); };
    var lines = labels.map(function (_, v) { return { v: v, vals: H.map(function (hh) { return freq(hh)[v]; }) }; });
    var now = freq(H[H.length - 1]);
    var desc = t.name + (alleles ? ' alleles' : '') + ' over time. Now: ' + labels.map(function (n, v) { return n + ' ' + pct(now[v]); }).join(', ') + '.';
    return chartSVG({ lines: lines, steps: r.steps || s.steps, yMax: 1, pct: true, bands: bandsFor(r, s), upTo: r.gen, xLabel: function (g) { return genShort(s, g); }, desc: desc, h: small ? 130 : 170, sel: sel });
  }
  function popChart(r, s, sel) {
    var vals = r.history.map(function (hh) { return hh.extinct ? hh.survivors : hh.n; });
    var top = Math.max(s.crowd * 1.25, Math.max.apply(null, vals) * 1.1);
    var marks = [{ y: s.few, label: 'too few below' }, { y: s.crowd, label: 'crowded above' }, { y: s.crowd * 1.5, label: 'overcrowded above' }];
    return chartSVG({ lines: [{ v: null, vals: vals }], steps: r.steps || s.steps, yMax: Math.ceil(top / 10) * 10, bands: bandsFor(r, s), upTo: r.gen, marks: marks, sel: sel, h: 140,
      xLabel: function (g) { return genShort(s, g); }, extinctAt: r.extinct ? r.gen : null,
      desc: 'Population size over time. ' + (r.extinct ? 'It died out in ' + genLabel(s, r.gen) + '.' : 'Now ' + vals[vals.length - 1] + '.') });
  }
  function stackBar(fr, t) {
    return h('div', { class: 'stack', role: 'img', 'aria-label': t.variants.map(function (n, v) { return n + ' ' + pct(fr[v]); }).join(', ') },
      fr.map(function (f, v) { return f > 0 ? h('span', { class: 's' + v + ' grow', style: 'width:' + (f * 100) + '%', title: t.variants[v] + ' ' + pct(f) }, f >= 0.3 ? t.variants[v] + ' ' + pct(f) : f >= 0.12 ? pct(f) : '') : null; }));
  }

  /* ---------- effects table ---------- */
  var SYMWORD = { '+++': 'very big help', '++': 'big help', '+': 'some help', '0': 'no effect', '-': 'some harm', '--': 'big harm', '---': 'very big harm' };
  function symCell(sym) {
    var cls = sym.charAt(0) === '+' ? 'sym--pos' : sym.charAt(0) === '-' ? 'sym--neg' : '';
    var shown = sym.replace(/-/g, '−');
    return h('td', { class: 'sym ' + cls }, h('span', { 'aria-hidden': 'true' }, shown), h('span', { class: 'sr-only' }, SYMWORD[sym]));
  }
  function effectsTable(s, condIds) {
    condIds = condIds || Object.keys(s.conditions);
    var head = h('tr', null, h('th', { scope: 'col' }, 'Trait'), h('th', { scope: 'col' }, 'Variant'),
      condIds.map(function (c) { return h('th', { scope: 'col' }, s.conditions[c].name); }));
    var rows = [];
    s.traits.forEach(function (t) {
      t.variants.forEach(function (vn, v) {
        rows.push(h('tr', null, v === 0 ? h('th', { scope: 'rowgroup', rowspan: String(t.variants.length) }, t.name) : null, h('td', null, vn),
          condIds.map(function (c) {
            var cond = s.conditions[c], row = cond.s && cond.s[t.id];
            var cell = symCell(row ? row[v] : '0');
            if (cond.f && cond.f[t.id] && cond.f[t.id][v] !== 1) add(cell, h('div', { class: 'small' }, cond.f[t.id][v] > 1 ? 'more babies' : 'fewer babies'));
            return cell;
          })));
      });
    });
    rows.push(h('tr', null, h('th', { scope: 'row', colspan: '2' }, 'Harshness (everyone)'), condIds.map(function (c) {
      var cond = s.conditions[c], bits = [];
      if (c === 'normal') bits.push('Normal chance ' + s.base + '%');
      else if (c === 'crowded') {
        var hs = function (x) { return x ? '−' + Math.abs(x) + ', ' : ''; };
        bits.push('Above ' + s.crowd + ': ' + hs(s.crowdHarsh[0]) + '×' + s.crowdBirths[0] + ' babies. Above ' + Math.round(s.crowd * 1.5) + ' (overcrowded): ' + hs(s.crowdHarsh[1]) + '×' + s.crowdBirths[1] + ' babies, trait effects doubled');
      }
      else bits.push(cond.harsh ? '−' + Math.abs(cond.harsh) : 'none');
      if (c === 'crowded') { /* births shown above */ }
      else if (cond.births === 0) bits.push('no babies'); else if (cond.births != null && cond.births !== 1) bits.push('×' + cond.births + ' babies');
      return h('td', { class: 'small' }, bits.join(', '));
    })));
    return h('div', { class: 'tablewrap' }, h('table', null, h('caption', { class: 'sr-only' }, 'Trait effects: ' + s.title), h('thead', null, head), h('tbody', null, rows)),
      h('p', { class: 'small' }, '++ big help (+25 points), + some help (+12), 0 no effect, − some harm (−12), −− big harm (−25). Event columns add on top of Normal.'));
  }

  /* ---------- navigation ---------- */
  var FLOW = ['intro', 'predict', 'found', 'sim', 'post'];
  var FLOWNAME = { intro: 'Meet', predict: 'Predict', found: 'Found', sim: 'Simulate', post: 'Results' };
  var GAMEVIEWS = ['gamestart', 'gamepost'];
  function go(view, scId) {
    stopPlay();
    if (GAMEVIEWS.indexOf(view) >= 0) setMode('game'); else if (view !== 'sim' && view !== 'notes') setMode('lab');
    if (scId) S.scId = scId;
    if (LOCK.s && view !== 'report' && view !== 'teacher') S.scId = LOCK.s;
    if (FLOW.indexOf(view) >= 0 && !sc()) view = 'home';
    if (view === 'home' && LOCK.s && !TEACHER) view = 'intro';
    if ((view === 'sim' || view === 'post' || view === 'gamepost') && (!run || run.scenarioId !== S.scId)) view = S.mode === 'game' ? 'gamestart' : 'found';
    if (view === 'gamestart' && (LOCK.nogame || !sc())) { setMode('lab'); view = 'home'; }
    S.view = view; save(); render();
    window.scrollTo(0, 0);
    var hd = main.querySelector('h1, h2'); if (hd) { hd.setAttribute('tabindex', '-1'); hd.focus({ preventScroll: true }); }
  }
  function steps(cur) {
    return h('ol', { class: 'steps', 'aria-label': 'Lab steps' }, FLOW.map(function (v) { return h('li', { 'aria-current': v === cur ? 'step' : null }, FLOWNAME[v]); }));
  }
  function coach(s, key) { return s.tips && s.tips[key] ? h('div', { class: 'callout coach' }, h('strong', null, 'Tutorial tip: '), s.tips[key]) : null; }
  function render() {
    main.innerHTML = '';
    var v = S.view;
    if (v === 'teacher' && !TEACHER) v = 'home';
    var views = { home: viewHome, teacher: viewTeacher, intro: viewIntro, predict: viewPredict, found: viewFound, sim: viewSim, post: viewPost, report: viewReport, gamestart: viewGameStart, gamepost: viewGamePost, build: viewBuild, notes: viewNotes };
    (views[v] || viewHome)();
    refreshSimple();
  }

  /* ---------- icons for scenario cards ---------- */
  var ICON = {
    finch: '<svg viewBox="0 0 48 48" aria-hidden="true"><ellipse cx="22" cy="28" rx="13" ry="10" fill="currentColor"/><circle cx="33" cy="18" r="7" fill="currentColor"/><path d="M39 16l7 3-7 3z" fill="currentColor"/><path d="M10 30L2 36l10-1z" fill="currentColor"/><circle cx="35" cy="16.5" r="1.6" fill="#fff"/><path d="M20 38v6M26 38v6" stroke="currentColor" stroke-width="2"/></svg>',
    moth: '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 14C14 4 2 8 4 20c2 8 12 10 20 8z" fill="currentColor"/><path d="M24 14c10-10 22-6 20 6-2 8-12 10-20 8z" fill="currentColor" opacity=".8"/><path d="M24 28c-6 2-12 8-8 14 4 2 7-4 8-10zM24 28c6 2 12 8 8 14-4 2-7-4-8-10z" fill="currentColor" opacity=".6"/><rect x="22.5" y="12" width="3" height="24" rx="1.5" fill="currentColor"/></svg>',
    tundra: '<svg viewBox="0 0 48 48" aria-hidden="true"><ellipse cx="24" cy="30" rx="17" ry="11" fill="currentColor"/><circle cx="36" cy="22" r="6" fill="currentColor"/><circle cx="38" cy="21" r="1.5" fill="#fff"/><path d="M4 44h40" stroke="currentColor" stroke-width="2"/></svg>',
    desert: '<svg viewBox="0 0 48 48" aria-hidden="true"><ellipse cx="22" cy="26" rx="10" ry="8" fill="currentColor"/><circle cx="31" cy="20" r="5" fill="currentColor"/><path d="M14 30c-6 2-6 10 2 10h6" stroke="currentColor" stroke-width="3" fill="none"/><path d="M12 26C4 26 2 14 2 8" stroke="currentColor" stroke-width="2" fill="none"/><circle cx="2" cy="8" r="2" fill="currentColor"/><circle cx="33" cy="19" r="1.3" fill="#fff"/></svg>',
    marsh: '<svg viewBox="0 0 48 48" aria-hidden="true"><ellipse cx="24" cy="26" rx="14" ry="9" fill="currentColor"/><circle cx="36" cy="22" r="5" fill="currentColor"/><path d="M10 26c-5 0-8 3-8 6" stroke="currentColor" stroke-width="2" fill="none"/><path d="M2 40c6-4 10 4 16 0s10 4 16 0 8 4 12 0" stroke="currentColor" stroke-width="2.5" fill="none"/></svg>'
  };

  /* ---------- views ---------- */
  function viewHome() {
    var list = LOCK.s ? [scById(LOCK.s)] : SCN;
    add(main, [
      h('h1', null, 'Natural Selection Lab'),
      h('p', null, 'Choose a habitat and a species. You\'ll start a population, then watch what the environment does to it over many generations. Individuals keep their traits for life. What changes is the population.'),
      TEACHER ? h('div', { class: 'callout' }, h('strong', null, 'Teacher mode is on. '), btn('Open teacher tools', function () { go('teacher'); }, 'btn--small')) : null,
      h('div', { class: 'grid' }, list.map(function (s) {
        var done = S.runs.filter(function (r) { return r.scenarioId === s.id; }).length;
        return btn([h('span', { html: ICON[s.id] || '' }), h('span', null, h('strong', null, s.title), h('span', { class: 'small' }, s.subtitle),
          s.tutorial ? h('span', null, ' ', h('span', { class: 'badge' }, 'Start here')) : null,
          done ? h('span', { class: 'small', style: 'display:block' }, done + (done === 1 ? ' run' : ' runs') + ' so far') : null)], function () { go('intro', s.id); }, 'scen');
      })),
      LOCK.s ? null : customCard(),
      S.runs.length ? h('p', { style: 'margin-top:1rem' }, btn('Go to my lab report', function () { go('report'); }, 'btn--primary')) : null,
      LOCK.nogame ? null : gameCard(LOCK.s ? list : list.concat(customList()))
    ]);
  }
  function customCard() {
    var mine = customList();
    return h('section', { class: 'card customcard', 'aria-labelledby': 'cc-h' },
      h('h2', { id: 'cc-h' }, 'Make your own scenario'),
      h('p', null, 'Invent an organism, give it traits, choose its habitat, and see what natural selection does to it. Your scenario works in the lab and in the game.'),
      mine.length ? h('ul', { class: 'mine' }, mine.map(function (sc2) {
        var done = S.runs.filter(function (r) { return r.scenarioId === sc2.id; }).length;
        return h('li', null, h('strong', null, sc2.title), h('span', { class: 'small' }, ' ' + sc2.traits.length + ' traits' + (done ? ' · ' + done + (done === 1 ? ' run' : ' runs') : '')), ' ',
          btn('Open in the lab', function () { go('intro', sc2.id); }, 'btn--small btn--primary'),
          btn('Edit a copy', function () { S.draft = JSON.parse(JSON.stringify(S.customs[sc2.id])); go('build'); }, 'btn--small'));
      })) : null,
      h('p', null, btn(S.draft ? 'Keep working on my design' : 'Start designing', function () { if (!S.draft) S.draft = CU.blank(); go('build'); }, mine.length ? '' : 'btn--primary')));
  }
  function gameCard(list) {
    return h('section', { class: 'card gamecard', 'aria-labelledby': 'gc-h' },
      h('h2', { id: 'gc-h' }, 'Field Station: the game'),
      h('p', null, 'Run a field station and try to keep a population going through ' + (list.length > 1 ? 'longer runs, where the events come round again' : 'a longer run, where the events come round again') +
        '. Earn research points and spend them on the habitat, on migrants, or on captive breeding. Game runs don\'t go into your lab report.'),
      h('div', { class: 'row' }, list.map(function (s) { return btn('Play: ' + s.title, function () { go('gamestart', s.id); }, 'btn--small'); })));
  }

  function viewTeacher() {
    var st = S.teacher || (S.teacher = { s: 'finch', seed: newSeed(), actions: 3, table: false });
    var s = scById(st.s);
    var linkOut = h('input', { type: 'text', readonly: true, style: 'width:100%', 'aria-label': 'Student link' });
    function link() {
      var base = location.href.split('?')[0].split('#')[0];
      return base + '?s=' + st.s + '&seed=' + st.seed + '&actions=' + st.actions + (st.table ? '&table=1' : '') + (st.nogame ? '&game=0' : '') + (st.simple ? '&simple=1' : '');
    }
    function refresh() { save(); render(); }
    var sched = E.schedule(s, st.seed).slice().sort(function (a, b) { return a.start - b.start; });
    add(main, [
      h('h1', null, 'Teacher tools'),
      h('p', { class: 'small' }, 'Teacher mode isn\'t secret: anyone who adds ?teacher=1 to the address can open it. It stores no student data.'),
      h('div', { class: 'card' },
        h('label', { for: 't-s' }, 'Scenario'), ' ',
        h('select', { id: 't-s', onchange: function (e) { st.s = e.target.value; refresh(); } }, SCN.map(function (x) { return h('option', { value: x.id, selected: x.id === st.s }, x.title); })),
        h('p', null),
        h('label', { for: 't-seed' }, 'Class seed'), ' ',
        h('input', { id: 't-seed', type: 'number', min: '1', max: '999999999', value: st.seed, style: 'width:9rem', onchange: function (e) { st.seed = Math.max(1, +e.target.value || 1); refresh(); } }), ' ',
        btn('New seed', function () { st.seed = newSeed(); refresh(); }, 'btn--small'),
        h('p', { class: 'small' }, 'Everyone with the same seed gets the same events at the same times.'),
        h('label', { for: 't-a' }, 'Field biologist actions per run'), ' ',
        h('select', { id: 't-a', onchange: function (e) { st.actions = +e.target.value; refresh(); } }, [0, 1, 2, 3, 4, 5].map(function (n) { return h('option', { value: n, selected: n === st.actions }, String(n)); })),
        h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: st.table, onchange: function (e) { st.table = e.target.checked; refresh(); } }), 'Show students the effects table before they start'),
        h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: !!st.simple, onchange: function (e) { st.simple = e.target.checked; refresh(); } }), 'Simplified traits: dominant and recessive alleles only (matches the MCAS boundary for 8.MS-LS3-4)'),
        h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: !st.nogame, onchange: function (e) { st.nogame = !e.target.checked; refresh(); } }), 'Let students play the Field Station game after the lab'),
        h('p', { style: 'margin-top:.5rem' }, h('strong', null, 'Student link')), linkOut,
        h('div', { class: 'row', style: 'margin-top:.5rem' },
          btn('Copy link', function () { copyText(link(), 'Link copied.'); }, 'btn--primary'),
          h('a', { class: 'btn', href: link() }, 'Try it as a student')),
        h('p', { class: 'small' }, 'Using a Google Sites copy? Links may not carry over there. Give students the seed number instead; they can type it on the "Found" screen.')
      ),
      h('h2', null, 'Events for seed ' + st.seed),
      h('ul', null, sched.map(function (e) {
        var d = evDef(s, e.id);
        return h('li', null, h('strong', null, d.title), ': ', e.start === e.end ? genLabel(s, e.start) : genLabel(s, e.start) + ' to ' + genLabel(s, e.end).replace('Generation ', ''), ' (warning ' + e.warning + ' ahead)');
      })),
      h('h2', null, 'Effects table: ' + s.title), effectsTable(s),
      h('p', null, btn('Back to scenarios', function () { go('home'); }))
    ]);
    linkOut.value = link();
  }

  function viewIntro() {
    var s = sc();
    var guideText = function () { return s.intro + ' Habitat guide. ' + s.guide.join(' '); };
    add(main, [
      steps('intro'),
      h('h1', null, s.title),
      h('p', { class: 'small' }, s.subtitle),
      coach(s, 'intro'),
      h('div', { class: 'callout' }, h('strong', null, 'Simplified model. '), s.accuracy),
      h('div', { class: 'card' }, speakBtn(guideText), h('p', null, s.intro),
        h('h2', null, 'Habitat Guide'), h('ul', { class: 'guide' }, s.guide.map(function (g) { return h('li', null, g); }))),
      h('h2', null, 'Traits in this population'),
      h('p', null, 'Each ' + s.organism + ' has one variant of each trait, inherited from its parents. It keeps that variant its whole life.'),
      h('div', { class: 'tablewrap' }, h('table', null,
        h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'Trait'), h('th', { scope: 'col' }, 'Variants'), h('th', { scope: 'col' }, 'What it does'), h('th', { scope: 'col' }, 'Inheritance'))),
        h('tbody', null, s.traits.map(function (t) { return h('tr', null, h('th', { scope: 'row' }, t.name), h('td', null, t.variants.join(' / ')), h('td', null, t.note), h('td', null, modeShort(s, t))); })))),
      h('h2', null, 'How the traits are inherited'),
      h('p', null, 'Every ' + s.organism + ' has two alleles for each trait: one from its mother and one from its father. Its pair of alleles is its ', h('strong', null, 'genotype'), '. The variant it shows is its ', h('strong', null, 'phenotype'),
        '. Homozygous means both alleles are the same; heterozygous means they are different.'),
      h('div', { class: 'inherit' }, s.traits.map(function (t, ti) {
        return h('details', { class: 'card' }, h('summary', null, h('strong', null, t.name), ' · ', modeShort(s, t)), h('p', null, inheritText(s, ti)), genoTable(s, ti));
      })),
      LOCK.table ? h('div', { class: 'card' }, h('h2', null, 'Effects table (shown by your teacher)'), effectsTable(s)) : null,
      h('div', { class: 'row', style: 'margin-top:1rem' },
        LOCK.s && !TEACHER ? null : btn('Back', function () { go('home'); }),
        s.custom ? btn('Edit a copy of this design', function () { S.draft = JSON.parse(JSON.stringify(s.spec)); go('build'); }) : null,
        btn('Next: make predictions', function () { go('predict'); }, 'btn--primary'))
    ]);
  }

  /* ---------- genetics, in words ---------- */
  var anCache = typeof WeakMap === 'function' ? new WeakMap() : null;
  function allelesOf(s) { var a = anCache && anCache.get(s); if (!a) { a = E.alleleNames(s); if (anCache) anCache.set(s, a); } return a; }
  function cap1(x) { return x.charAt(0).toUpperCase() + x.slice(1); }
  /* One sentence on how a trait is inherited. */
  function inheritText(s, ti) {
    var t = s.traits[ti], g = E.genetics(t), an = allelesOf(s)[ti], v = t.variants, out;
    if (g.mode === 'series') {
      var chain = g.order.map(function (x) { return v[x] + ' (' + an.names[x] + ')'; }).join(' > ');
      var rec = g.order[g.k - 1];
      out = 'Dominant and recessive. Dominance order: ' + chain + '. ' + cap1(v[g.order[0]]) + ' is dominant: one ' + an.names[g.order[0]] + ' allele is enough to show it. ' +
        cap1(v[rec]) + ' is recessive: it only shows in ' + an.names[rec] + an.names[rec] + ' animals.';
    } else if (g.mode === 'incomplete' && g.k === 2) out = 'Incomplete dominance. Neither allele is dominant. ' + an.names[0] + an.names[1] + ' animals show a blend of ' + v[0] + ' and ' + v[2] + ': ' + v[1] + '.';
    else if (g.mode === 'incomplete') out = 'Incomplete dominance with three alleles (' + an.names.join(', ') + '). Neither is dominant: each allele pulls the trait its way, so the six genotypes blend into five variants.';
    else if (g.k === 2) out = 'Codominance. Both alleles show at once. ' + an.names[0] + an.names[1] + ' animals are ' + v[1] + ': they show ' + v[0] + ' and ' + v[2] + ' together.';
    else out = 'Codominance, like human blood types. ' + an.names[1] + ' and ' + an.names[2] + ' are codominant, so ' + an.names[1] + an.names[2] + ' animals are ' + v[3] + '. ' +
      an.names[0] + ' is recessive: ' + v[0] + ' only shows in ' + an.names[0] + an.names[0] + ' animals.';
    if (t.poly) out = 'In real animals, many genes control ' + (t.noun || t.name.toLowerCase()) + '. The lab simplifies it to one gene' + (g.mode === 'series' ? ' with dominant and recessive alleles. ' : ' whose alleles blend. ') + out;
    else if (t.simplified) out += ' In real life this trait shows ' + (t.simplified === 'codominant' ? 'codominance' : 'incomplete dominance') + ', but Simplified traits is on, so the lab uses dominant and recessive alleles.';
    if (t.real) out += ' ' + t.real;
    return out;
  }
  /* Each variant with the genotypes that show it. */
  function genoList(s, ti) {
    var t = s.traits[ti], g = E.genetics(t), an = allelesOf(s)[ti];
    return t.variants.map(function (vn, v) {
      return { variant: vn, genos: g.genos[v].map(function (p) { return { text: E.genoText(t, an, p), homo: p[0] === p[1] }; }) };
    });
  }
  function genoTable(s, ti) {
    return h('ul', { class: 'genos' }, genoList(s, ti).map(function (r) {
      return h('li', null, h('strong', null, r.variant + ': '), r.genos.map(function (gg, i) {
        return h('span', null, (i ? ', ' : ''), h('span', { class: 'geno' }, gg.text), ' ', h('span', { class: 'small' }, gg.homo ? '(homozygous)' : '(heterozygous)'));
      }));
    }));
  }
  function modeShort(s, t) {
    var g = E.genetics(t);
    return g.mode === 'series' ? cap1(t.variants[g.order[0]]) + ' is dominant' : t.poly ? 'Many genes (blending)' : g.mode === 'incomplete' ? 'Incomplete dominance' : 'Codominance';
  }
  function zyg(pair) { return pair[0] === pair[1] ? 'homozygous' : 'heterozygous'; }

  /* ---------- make your own scenario ---------- */
  function viewBuild() {
    var D = S.draft;
    if (!D || !Array.isArray(D.traits) || D.traits.some(function (t) { return !t || !CU.libById(t.lib); })) D = S.draft = CU.blank();
    var L = CU.LIMITS;
    var errBox = h('div', { role: 'alert', class: 'errs', tabindex: '-1' });
    function keep() { save(); }
    function redo(focusId) { save(); render(); if (focusId) { var el = document.getElementById(focusId); if (el) el.focus(); } }
    function text(id, label, val, set, attrs) {
      var a = { id: id, type: 'text', value: val || '', maxlength: String(L.name), autocomplete: 'off', oninput: function (e) { set(e.target.value); keep(); } };
      for (var k in attrs) a[k] = attrs[k];
      return h('span', { class: 'field' }, h('label', { for: id }, label), h('input', a));
    }
    // a preview scenario so allele letters match what the student will see later
    var preview = { traits: D.traits.map(function (t, i) { var lib = CU.libById(t.lib); return { id: 't' + i, name: lib.name, noun: lib.noun, variants: lib.variants, inherit: t.mode === 'series' ? { mode: 'series', order: t.order } : { mode: t.mode },
      poly: lib.poly && t.mode === 'incomplete', real: t.mode === lib.mode ? lib.real : null }; }) };
    var taken = {}, groups = {};
    D.traits.forEach(function (t) { var lib = CU.libById(t.lib); taken[lib.id] = true; groups[lib.group] = lib.name; });

    var traitCards = D.traits.map(function (t, i) {
      var lib = CU.libById(t.lib), n = lib.variants.length, modes = E.modesFor(n, lib.codom);
      if (simpleOn()) { modes = ['series']; if (t.mode !== 'series') { t.mode = 'series'; t.order = t.order || CU.defaultOrder(lib); } }
      var modeBox = h('fieldset', { class: 'inh' }, h('legend', null, 'How is it inherited?'), h('div', { class: 'radios' }, modes.map(function (m) {
        return h('label', { class: 'radio' }, h('input', { type: 'radio', name: 'm-' + i, value: m, checked: t.mode === m, id: 'm-' + i + '-' + m,
          onchange: function () { t.mode = m; if (m === 'series' && !t.order) t.order = CU.defaultOrder(lib); redo('m-' + i + '-' + m); } }),
          m === 'incomplete' && lib.poly ? 'Blending (many genes)' : CU.LABELS.mode[m], m === lib.mode ? h('span', { class: 'badge' }, 'real life') : null);
      })));
      var orderBox = null;
      if (t.mode === 'series') {
        orderBox = h('div', null, h('p', { class: 'small', style: 'margin:.25rem 0' }, 'Dominance order, from most dominant to most recessive:'),
          h('ol', { class: 'domorder' }, t.order.map(function (v, r) {
            var label = r === 0 ? ' (dominant)' : r === n - 1 ? ' (recessive)' : '';
            return h('li', null, h('span', null, h('strong', null, lib.variants[v]), label), ' ',
              btn('↑', function () { var o = t.order; o.splice(r, 1); o.splice(r - 1, 0, v); redo('up-' + i + '-' + (r - 1)); }, 'btn--small', { id: 'up-' + i + '-' + r, 'aria-label': 'Make ' + lib.variants[v] + ' more dominant', disabled: r === 0 }),
              btn('↓', function () { var o = t.order; o.splice(r, 1); o.splice(r + 1, 0, v); redo('dn-' + i + '-' + (r + 1)); }, 'btn--small', { id: 'dn-' + i + '-' + r, 'aria-label': 'Make ' + lib.variants[v] + ' more recessive', disabled: r === n - 1 }));
          })));
      }
      return h('fieldset', { class: 'traitcard' }, h('legend', null, lib.name),
        h('p', null, h('span', { class: 'chips' }, lib.variants.map(function (v, j) { return h('span', { class: 'chip chip--v' }, h('span', { html: '<svg viewBox="0 0 16 16" aria-hidden="true" width="14" height="14">' + shape(j, 8, 8, 5, 'c' + j) + '</svg>' }), v); }))),
        h('p', { class: 'small' }, lib.note, lib.in ? ' (Also in: ' + lib.in + '.)' : ''),
        h('p', { class: 'small' }, h('strong', null, 'Real biology: '), lib.poly ? 'many genes control this, so the variants blend. The lab models it as incomplete dominance.' : lib.real),
        modeBox, orderBox,
        h('details', { class: 'small' }, h('summary', null, 'Genotypes'), h('p', null, inheritText(preview, i)), genoTable(preview, i)),
        h('div', { class: 'row' }, btn('Remove ' + lib.name, function () { D.traits.splice(i, 1); redo('add-sel'); }, 'btn--small btn--quiet')));
    });

    var noteEl = h('p', { class: 'small', 'aria-live': 'polite' });
    var addSel = h('select', { id: 'add-sel', onchange: function () { var lib = CU.libById(addSel.value); noteEl.textContent = lib ? lib.variants.join(' · ') + '. ' + lib.note : ''; } },
      h('option', { value: '' }, 'Choose a trait…'),
      CU.CATS.map(function (c) {
        return h('optgroup', { label: c.name }, CU.LIBRARY.filter(function (x) { return x.cat === c.id; }).map(function (x) {
          var why = taken[x.id] ? ' (added)' : groups[x.group] ? ' (you have ' + groups[x.group] + ')' : '';
          return h('option', { value: x.id, disabled: !!why }, x.name + ' — ' + x.variants.length + ' variants' + why);
        }));
      }));
    var full = D.traits.length >= L.traitsMax;

    var hab = CU.habById(D.habitat);
    var cov = hab ? CU.coverage(D) : [];
    function radios(name, key, labels) {
      return h('fieldset', null, h('legend', null, name), h('div', { class: 'radios' }, Object.keys(labels).map(function (k) {
        return h('label', { class: 'radio' }, h('input', { type: 'radio', name: 'b-' + key, value: k, checked: D[key] === k, onchange: function () { D[key] = k; keep(); } }), labels[k]);
      })));
    }

    add(main, [
      h('h1', null, 'Make your own scenario'),
      h('p', null, 'Invent an organism, choose its traits from the trait list, decide how each trait is inherited, and choose where it lives. ', h('strong', null, 'You don\'t decide which variants help: '),
        'that is built into each trait and habitat, using the same rules as the other scenarios.'),
      h('div', { class: 'row' }, btn('Fill in an example', function () { ask('Replace your design with an example?', 'This replaces everything on this page with a ready-made example you can change.', 'Use the example', function () { S.draft = CU.example(); redo(); }); }, 'btn--small'),
        btn('Start over', function () { ask('Start over?', 'This clears everything on this page.', 'Start over', function () { S.draft = CU.blank(); redo(); }); }, 'btn--small btn--quiet')),

      h('section', { class: 'card', 'aria-labelledby': 'b1' }, h('h2', { id: 'b1' }, '1. Your organism'),
        h('div', { class: 'row' }, text('b-name', 'Name (one of them)', D.name, function (x) { D.name = x; }, { placeholder: 'e.g. glimmerbug' }),
          text('b-plural', 'Name for more than one (optional)', D.plural, function (x) { D.plural = x; }, { placeholder: 'e.g. glimmerbugs' })),
        h('p', { class: 'small' }, 'Use made-up names, not real people\'s names. Nothing you type here leaves this browser tab.'),
        bodyPicker(D, redo)),

      h('section', { 'aria-labelledby': 'b2' }, h('h2', { id: 'b2' }, '2. Its traits (' + L.traitsMin + ' to ' + L.traitsMax + ')'),
        h('p', null, 'Every ' + (D.name || 'organism') + ' has two alleles for each trait, one from each parent. Its alleles (its genotype) decide which variant it shows (its phenotype). For each trait, choose how that works:'),
        h('ul', { class: 'small' },
          h('li', null, h('strong', null, 'Dominant and recessive: '), 'one allele hides the other. You choose the dominance order.'),
          h('li', null, h('strong', null, 'Incomplete dominance: '), 'neither allele is dominant. One of each gives a blend in between.'),
          h('li', null, h('strong', null, 'Codominance: '), 'both alleles show at once, like a roan coat with red and white hairs. Only some traits can do this.')),
        h('div', { class: 'card addtrait' },
          h('div', { class: 'row' }, h('span', { class: 'field' }, h('label', { for: 'add-sel' }, full ? 'You have ' + L.traitsMax + ' traits (the most)' : 'Add a trait (' + D.traits.length + ' of ' + L.traitsMax + ' chosen)'), addSel),
            btn('Add', function () {
              var id = addSel.value; if (!id || full) { addSel.focus(); return; }
              D.traits.push(CU.pick(id)); redo('add-sel');
            }, 'btn--primary', { disabled: full })),
          noteEl),
        traitCards),

      h('section', { class: 'card', 'aria-labelledby': 'b3' }, h('h2', { id: 'b3' }, '3. Its habitat'),
        h('div', { class: 'habs' }, CU.HABITATS.map(function (x) {
          return h('label', { class: 'radio hab' + (x.id === D.habitat ? ' hab--on' : '') }, h('input', { type: 'radio', name: 'b-hab', value: x.id, checked: x.id === D.habitat, onchange: function () { D.habitat = x.id; redo(); } }),
            h('span', null, h('strong', null, x.name), h('span', { class: 'small' }, ' ' + x.guide[0])));
        })),
        hab ? h('div', { class: 'callout' }, h('strong', null, 'Dangers in the ' + hab.name.toLowerCase() + ' and which of your traits they test'),
          h('ul', null, cov.map(function (c) { return h('li', null, h('strong', null, c.name + ': '), c.traits.length ? c.traits.join(', ') : h('em', null, 'none of your traits. Only luck will matter.')); })),
          h('p', { class: 'small' }, 'Not every danger will happen in every run. It doesn\'t say which variant does best: that\'s for you to find out.')) : null),

      h('section', { class: 'card', 'aria-labelledby': 'b4' }, h('h2', { id: 'b4' }, '4. Settings'),
        radios('How long', 'length', CU.LABELS.length),
        radios('How often dangerous events happen', 'frequency', CU.LABELS.frequency),
        radios('How harsh the events are', 'intensity', CU.LABELS.intensity),
        h('p', { class: 'small' }, 'Harsh, frequent events make the population more likely to die out.')),

      errBox,
      h('div', { class: 'row', style: 'margin-top:1rem' },
        btn('Back', function () { go('home'); }),
        btn('Create my scenario', function () {
          var errs = CU.validate(D);
          errBox.innerHTML = '';
          if (errs.length) {
            add(errBox, [h('strong', null, 'A few things to fix:'), h('ul', null, errs.map(function (e) { return h('li', null, e); }))]);
            errBox.focus(); return;
          }
          S.customs = S.customs || {}; S.customNext = S.customNext || 1;
          var id = 'custom-' + (S.customNext++);
          S.customs[id] = JSON.parse(JSON.stringify(D));
          S.draft = null;
          go('intro', id);
          toast('Your scenario is ready.');
        }, 'btn--primary'))
    ]);
  }

  /* ---------- field notes: extra population genetics, Punnett squares, and the student's own notes ---------- */
  function notesRun() {
    var cands = [run, labRun, gameRun].filter(function (r) { return r && r.scenarioId === S.scId && r.pop; });
    return cands[0] || null;
  }
  function viewNotes() {
    var s = sc(), r = notesRun();
    if (!S.notes) S.notes = [];
    var parts = [h('h1', null, 'Field notes'),
      h('p', null, 'Extra information about your population, a Punnett square tool, and a place for your own notes. Use what helps you.')];
    if (!s) {
      parts.push(h('p', null, 'Choose a scenario first. Your notes are below.'));
    } else {
      parts.push(h('p', { class: 'small' }, h('strong', null, s.title), r ? ' · ' + (r.game ? 'Field Station game' : r.control ? 'control run' : 'field biologist run') + ' · ' + genLabel(s, r.gen) : ''));
      parts.push(r ? popGenetics(s, r) : h('p', { class: 'callout' }, 'Start a population to see its genotypes here. The Punnett square below works without one.'));
      parts.push(punnettCard(s, r));
    }
    parts.push(notesCard(s, r));
    parts.push(h('div', { class: 'row', style: 'margin-top:1rem' },
      r ? btn('Back to the ' + (r.game ? 'game' : 'simulation'), function () { go(r.over ? (r.game ? 'gamepost' : 'post') : 'sim'); }, 'btn--primary') : null,
      btn('Home', function () { go('home'); })));
    add(main, parts);
  }

  function popGenetics(s, r) {
    var ans = allelesOf(s), n = r.pop.length;
    return h('section', { class: 'card', 'aria-labelledby': 'pg-h' }, h('h2', { id: 'pg-h' }, 'Genotypes in your population now'),
      h('p', { class: 'small' }, n + ' ' + s.organisms + ' alive. Each one has two alleles per trait.'),
      s.traits.map(function (t, ti) {
        var g = E.genetics(t), an = ans[ti], counts = {}, carriers = 0, domShown = 0, rec = g.mode === 'series' ? g.order[g.k - 1] : null;
        r.pop.forEach(function (ind) {
          var k = ind.a[ti][0] + ',' + ind.a[ti][1]; counts[k] = (counts[k] || 0) + 1;
          if (rec != null && ind.g[ti] !== rec) { domShown++; if (ind.a[ti].indexOf(rec) >= 0) carriers++; }
        });
        var al = an.names.map(function () { return 0; });
        r.pop.forEach(function (ind) { al[ind.a[ti][0]]++; al[ind.a[ti][1]]++; });
        var rows = [];
        g.genos.forEach(function (gs, v) {
          gs.forEach(function (p) {
            var c = counts[p[0] + ',' + p[1]] || 0;
            rows.push(h('tr', null, h('td', null, h('span', { class: 'geno' }, E.genoText(t, an, p)), ' ', h('span', { class: 'small' }, p[0] === p[1] ? 'homozygous' : 'heterozygous')),
              h('td', null, t.variants[v]), h('td', { class: 'num' }, String(c)), h('td', { class: 'num' }, n ? pct(c / n) : '–')));
          });
        });
        return h('details', { class: 'pg' }, h('summary', null, h('strong', null, t.name), ' · ', modeShort(s, t)),
          h('p', { class: 'small' }, 'Alleles: ' + an.names.map(function (a, i) { return a + ' ' + pct(n ? al[i] / (2 * n) : 0); }).join(', ') + '.' +
            (rec != null && domShown ? ' ' + carriers + ' of the ' + domShown + ' ' + s.organisms + ' that don\'t look ' + t.variants[rec] + ' carry a hidden ' + an.names[rec] + ' allele.' : '')),
          h('div', { class: 'tablewrap' }, h('table', { class: 'small' }, h('caption', { class: 'sr-only' }, t.name + ' genotypes'),
            h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'Genotype'), h('th', { scope: 'col' }, 'Variant'), h('th', { scope: 'col' }, 'Count'), h('th', { scope: 'col' }, 'Share'))),
            h('tbody', null, rows))));
      }));
  }

  function punnettCard(s, r) {
    var P = S.punnett;
    if (!P || P.scId !== s.id || !s.traits[P.ti]) P = S.punnett = { scId: s.id, ti: 0, p1: null, p2: null, who: null };
    var t = s.traits[P.ti], g = E.genetics(t), an = allelesOf(s)[P.ti];
    var all = []; g.genos.forEach(function (gs, v) { gs.forEach(function (p) { all.push({ p: p, v: v }); }); });
    var het = [0, g.k - 1];   // the classic cross: two heterozygous parents (like Cc x Cc)
    if (!P.p1) P.p1 = het.slice();
    if (!P.p2) P.p2 = het.slice();
    var key = function (p) { return p[0] + ',' + p[1]; };
    function genoSel(id, label, which) {
      return h('span', { class: 'field' }, h('label', { for: id }, label),
        h('select', { id: id, onchange: function (e) { P[which] = e.target.value.split(',').map(Number); P.who = null; save(); render(); focusId(id); } },
          all.map(function (o) { return h('option', { value: key(o.p), selected: key(o.p) === key(P[which]) }, E.genoText(t, an, o.p) + ' (' + t.variants[o.v] + ')'); })));
    }
    function focusId(id) { var el = document.getElementById(id); if (el) el.focus(); }
    // the square
    var a1 = P.p1, a2 = P.p2, tally = {};
    var head = h('tr', null, h('td', null), a2.map(function (x) { return h('th', { scope: 'col', class: 'geno' }, an.names[x]); }));
    var body = a1.map(function (x) {
      return h('tr', null, h('th', { scope: 'row', class: 'geno' }, an.names[x]), a2.map(function (y) {
        var p = x <= y ? [x, y] : [y, x], v = E.pheno(t, p), gt = E.genoText(t, an, p);
        tally[v] = tally[v] || { n: 0, genos: {} }; tally[v].n++; tally[v].genos[gt] = (tally[v].genos[gt] || 0) + 1;
        return h('td', { class: 'pcell' }, h('span', { html: '<svg viewBox="0 0 16 16" aria-hidden="true" width="14" height="14">' + shape(v, 8, 8, 5, 'c' + v) + '</svg>' }),
          h('span', { class: 'geno' }, gt), h('span', { class: 'small', style: 'display:block' }, t.variants[v]));
      }));
    });
    var summary = Object.keys(tally).map(Number).sort(function (x, y) { return x - y; }).map(function (v) {
      var tv = tally[v];
      return h('li', null, h('strong', null, tv.n + ' in 4 (' + (tv.n * 25) + '%) ' + t.variants[v]), ': ' + Object.keys(tv.genos).map(function (gt) { return gt + (tv.genos[gt] > 1 ? ' ×' + tv.genos[gt] : ''); }).join(', '));
    });
    var pickBtn = r && r.pop.length >= 2 ? btn('Pick two parents from my population', function () {
      var pool = r.pop.slice(), i = Math.floor(Math.random() * pool.length), A = pool.splice(i, 1)[0], B = pool[Math.floor(Math.random() * pool.length)];
      P.p1 = A.a[P.ti].slice(); P.p2 = B.a[P.ti].slice(); P.who = [A.id, B.id]; save(); render(); focusId('pq-h');
    }, 'btn--small') : null;
    return h('section', { class: 'card', 'aria-labelledby': 'pq-h' }, h('h2', { id: 'pq-h', tabindex: '-1' }, 'Punnett square'),
      h('p', { class: 'small' }, 'Choose two parents\' genotypes. Each parent passes on one of its two alleles, so each box is one equally likely baby. ' + inheritText(s, P.ti)),
      h('div', { class: 'row' },
        h('span', { class: 'field' }, h('label', { for: 'pq-t' }, 'Trait'),
          h('select', { id: 'pq-t', onchange: function (e) { S.punnett = { scId: s.id, ti: +e.target.value }; save(); render(); focusId('pq-t'); } },
            s.traits.map(function (tt, ti) { return h('option', { value: String(ti), selected: ti === P.ti }, tt.name); }))),
        genoSel('pq-1', 'Parent 1 (rows)', 'p1'), genoSel('pq-2', 'Parent 2 (columns)', 'p2')),
      pickBtn ? h('div', { class: 'row', style: 'margin:.5rem 0' }, pickBtn) : null,
      P.who ? h('p', { class: 'small' }, 'Parents: #' + P.who[0] + ' and #' + P.who[1] + ' from your population.') : null,
      h('table', { class: 'punnett' }, h('caption', { class: 'sr-only' }, 'Punnett square for ' + t.name + ': ' + E.genoText(t, an, a1) + ' crossed with ' + E.genoText(t, an, a2)), h('thead', null, head), h('tbody', null, body)),
      h('h3', { class: 'h4' }, 'Expected babies'), h('ul', null, summary),
      h('p', { class: 'small' }, 'These are chances, like flipping coins. A real family of 4 might not match them exactly.'));
  }

  function notesCard(s, r) {
    var mine = S.notes.filter(function (n) { return !s || n.scId === s.id; });
    var ta = h('textarea', { id: 'note-new', rows: '3', maxlength: '1000', placeholder: 'What did you notice? What do you want to test next?' });
    function stamp() { return s ? s.title + (r ? ' · ' + (r.game ? 'game' : r.control ? 'control run' : 'field biologist run') + ' · ' + genLabel(s, r.gen) : '') : 'General'; }
    return h('section', { class: 'card', 'aria-labelledby': 'nt-h' }, h('h2', { id: 'nt-h' }, 'My notes'),
      h('p', { class: 'small' }, 'Notes stay in this browser tab with the rest of your work, and "Clear my work" removes them. Don\'t write your name or anyone else\'s.'),
      h('label', { for: 'note-new' }, 'New note'), ta,
      h('div', { class: 'row', style: 'margin:.5rem 0' },
        btn('Add note', function () {
          var txt = ta.value.trim(); if (!txt) { ta.focus(); return; }
          S.notes.push({ id: Date.now(), scId: s ? s.id : null, where: stamp(), text: txt.slice(0, 1000) });
          save(); render(); var el = document.getElementById('note-new'); if (el) el.focus(); toast('Note added.');
        }, 'btn--primary'),
        mine.length ? btn('Copy my notes', function () {
          copyText(mine.map(function (n) { return '[' + n.where + '] ' + n.text; }).join('\n\n'), 'Notes copied.');
        }, 'btn--small') : null),
      mine.length ? h('ol', { class: 'notes', reversed: true }, mine.slice().reverse().map(function (n) {
        return h('li', null, h('p', { class: 'small', style: 'margin:0' }, n.where), h('p', { style: 'margin:.2rem 0', class: 'notetext' }, n.text),
          btn('Delete', function () { ask('Delete this note?', 'This can\'t be undone.', 'Delete', function () { S.notes = S.notes.filter(function (x) { return x.id !== n.id; }); save(); render(); }); }, 'btn--small btn--quiet', { 'aria-label': 'Delete note: ' + n.text.slice(0, 40) }));
      })) : h('p', { class: 'small' }, 'No notes yet' + (s ? ' for this scenario.' : '.')));
  }

  function viewPredict() {
    var s = sc();
    var P = S.predictions[s.id] || (S.predictions[s.id] = { t: {}, why: '', gens: '' });
    add(main, [
      steps('predict'), h('h1', null, 'Predict'),
      h('p', null, 'Before you start, predict which variant of each trait will help most in this habitat. There are no wrong predictions: you\'ll test them.'),
      s.traits.map(function (t) {
        return h('fieldset', null, h('legend', null, t.name),
          h('div', { class: 'radios' }, t.variants.map(function (vn, v) { return String(v); }).concat(['none']).map(function (val) {
            var lab = val === 'none' ? 'won\'t matter much' : t.variants[+val];
            return h('label', { class: 'radio' }, h('input', { type: 'radio', name: 'p-' + t.id, value: val, checked: P.t[t.id] === val,
              onchange: function () { P.t[t.id] = val; save(); } }), lab);
          })));
      }),
      h('label', { for: 'p-why' }, 'Why do you think so? Use the Habitat Guide.'),
      h('textarea', { id: 'p-why', oninput: function (e) { P.why = e.target.value; save(); } }, P.why),
      h('p', null),
      h('label', { for: 'p-gens' }, 'How many ' + s.stepPlural + ' do you think your population will last? (0 to ' + s.steps + ')'), ' ',
      h('input', { id: 'p-gens', type: 'number', min: '0', max: String(s.steps), value: P.gens, style: 'width:6rem', oninput: function (e) { P.gens = e.target.value; save(); } }),
      h('div', { class: 'row', style: 'margin-top:1rem' }, btn('Back', function () { go('intro'); }), btn('Next: found your population', function () { go('found'); }, 'btn--primary'))
    ]);
  }

  function presets(t) {
    var v = t.variants, n = v.length, out = [];
    var fill = function (x) { return v.map(function () { return x; }); };
    v.forEach(function (_, i) { var w = fill(0); w[i] = 10; out.push({ w: w, label: 'All ' + v[i] }); });
    v.forEach(function (_, i) { var w = fill(2); w[i] = 6; out.push({ w: w, label: 'Mostly ' + v[i] + ', some of each' }); });
    var pairs = [];
    for (var i = 0; i + 1 < n; i++) pairs.push([i, i + 1]);
    pairs.push([0, n - 1]);
    pairs.forEach(function (pr) { var w = fill(0); w[pr[0]] = 5; w[pr[1]] = 5; out.push({ w: w, label: 'Half ' + v[pr[0]] + ', half ' + v[pr[1]] }); });
    out.push({ w: fill(1), label: n === 3 ? 'Even mix (about a third each)' : 'Even mix (equal amounts of each)' });
    return out;
  }
  function setupFor(s) {
    var st = S.setup[s.id];
    if (!st) {
      st = S.setup[s.id] = { mix: {}, seed: LOCK.seed || newSeed(), control: false };
      s.traits.forEach(function (t) { st.mix[t.id] = E.evenMix(t); });
    }
    if (LOCK.seed) st.seed = LOCK.seed;
    return st;
  }
  function budget(s) { return LOCK.actions != null ? LOCK.actions : s.actions; }

  function mixRows(s, st) {
    return s.traits.map(function (t) {
      var bar = h('div');
      function upd() { bar.innerHTML = ''; var w = st.mix[t.id], tot = w[0] + w[1] + w[2]; add(bar, stackBar(w.map(function (x) { return x / tot; }), t)); }
      var sel = h('select', { id: 'm-' + t.id, onchange: function (e) { st.mix[t.id] = e.target.value.split(',').map(Number); save(); upd(); } },
        presets(t).map(function (p) { return h('option', { value: p.w.join(','), selected: p.w.join(',') === st.mix[t.id].join(',') }, p.label); }));
      upd();
      return h('div', { class: 'mixrow' }, h('label', { for: 'm-' + t.id }, t.name), sel, bar);
    });
  }
  function viewFound() {
    var s = sc(), st = setupFor(s);
    var rows = mixRows(s, st);
    var b = budget(s);
    add(main, [
      steps('found'), h('h1', null, 'Found your population'),
      coach(s, 'found'),
      h('p', null, 'You\'re starting a population of ' + s.founders + ' ' + s.organisms + '. For each trait, choose which variants are in it and how common each one is. A mix gives the population ', h('strong', null, 'variation'), '.'),
      h('p', { class: 'small' }, 'You choose phenotypes (what the founders look like). The lab gives each founder a genotype that shows that variant. Founders that show a dominant variant may carry a hidden recessive allele, so recessive variants can turn up in later generations.'),
      h('div', { class: 'card' }, rows),
      h('fieldset', null, h('legend', null, 'Type of run'),
        h('div', { class: 'radios' },
          h('label', { class: 'radio' }, h('input', { type: 'radio', name: 'rt', checked: st.control || b === 0, onchange: function () { st.control = true; save(); } }), 'Control run: no field biologist actions'),
          b > 0 ? h('label', { class: 'radio' }, h('input', { type: 'radio', name: 'rt', checked: !st.control, onchange: function () { st.control = false; save(); } }), 'Field biologist run: ' + b + ' actions') : null),
        h('p', { class: 'small' }, 'A field biologist can bring in migrants from a neighboring population. You can change who is in the population. The environment decides who survives. Do a control run too, so you can compare.')),
      h('div', { class: 'card' },
        LOCK.seed ? h('p', null, 'Class seed: ', h('strong', null, String(st.seed)), ' (set by your teacher)') :
          h('div', { class: 'row' }, h('label', { for: 'seed' }, 'Seed'),
            h('input', { id: 'seed', type: 'number', min: '1', max: '999999999', value: st.seed, style: 'width:9rem', onchange: function (e) { st.seed = Math.max(1, +e.target.value || 1); save(); } }),
            btn('New seed', function () { st.seed = newSeed(); save(); render(); }, 'btn--small')),
        h('p', { class: 'small' }, 'The seed sets the random events. The same seed and the same choices always give the same result, so you can change one thing and run a fair test.')),
      h('div', { class: 'row' }, btn('Back', function () { go('predict'); }), btn('Start the simulation', startRun, 'btn--primary'))
    ]);
  }

  function startRun() {
    var s = sc(), st = setupFor(s);
    var mix = JSON.parse(JSON.stringify(st.mix));
    run = E.createRun(s, { mix: mix, seed: st.seed, budget: budget(s), control: st.control || budget(s) === 0 });
    run.runNo = S.nextRun++;
    run.saved = false;
    go('sim');
  }

  /* ---------- simulation view ---------- */
  var playTimer = null, follow = null;
  function stopPlay() { if (playTimer) { clearInterval(playTimer); playTimer = null; } }
  var DENS = {
    few: { label: 'Too few', tip: 'So few that finding a mate is hard, so fewer babies are born.' },
    ok: { label: 'Healthy size', tip: 'Enough food and space for everyone.' },
    crowded: { label: 'Crowded', tip: 'Food and space are running short. Fewer babies are born, and some traits matter more.' },
    over: { label: 'Overcrowded', tip: 'Far too many. Many fewer babies are born, and crowding hits twice as hard.' }
  };
  function habById(s, id) { var l = (s.game && s.game.habitat) || []; for (var i = 0; i < l.length; i++) if (l[i].id === id) return l[i]; return null; }
  function condName(s, cid) {
    if (cid === 'few') return 'Too few';
    if (cid === 'crowded*2') return 'Overcrowded';
    if (cid.slice(0, 4) === 'hab:') { var hd = habById(s, cid.slice(4)); return hd ? hd.name : cid; }
    return s.conditions[cid.split('*')[0]].name;
  }
  /* One plain-language paragraph about one generation. */
  function explain(s, hh) {
    if (hh.gen === 0) return 'Your ' + hh.n + ' founders are ready.' + (hh.migrants ? ' ' + hh.migrants + ' of them are migrants you brought in.' : '') + ' Press "Next ' + s.stepName.toLowerCase() + '" to see who survives.';
    var other = hh.conds.filter(function (c) { return c !== 'normal'; }).map(function (c) { return condName(s, c); });
    var t = genIn(s, hh.gen) + (other.length ? ' (' + other.join(', ') + ')' : ' (normal conditions)') + ': ' + hh.survivors + ' of ' + hh.before + ' survived, ' + pct(hh.survivors / hh.before) + '. ';
    if (hh.captive) t += hh.captive + ' of them were kept safe for captive breeding. ';
    if (hh.extinct) return t + 'That is too few to have babies, so the population died out.';
    var fx = E.traitEffects(hh).sort(function (a, b) { return b.gap - a.gap; })[0];
    if (fx && fx.gap >= 0.15) {
      var tr = s.traits[fx.trait];
      t += tr.name + ' mattered most: ' + pct(fx.rates[fx.best]) + ' with ' + phr(tr, fx.best) + ' survived, but only ' + pct(fx.rates[fx.worst]) + ' with ' + phr(tr, fx.worst) + '. ';
    } else t += 'No trait made a big difference this time. Who survived was mostly luck. ';
    t += hh.births ? 'The survivors had ' + hh.births + ' babies. ' : 'No babies were born. ';
    if (hh.oldAge) t += hh.oldAge + ' older ' + (hh.oldAge === 1 ? s.organism : s.organisms) + ' died of old age. ';
    if (hh.migrants) t += hh.migrants + ' migrants arrived. ';
    return t + 'Population now: ' + hh.n + '.';
  }

  /* The population on screen: drawings of the animals (grid or habitat scene), or the plain symbols. */
  function popView(s) { var v = S.popView || 'animals'; return ART.has(s) ? v : 'symbols'; }
  function drawPopulation(s, t, last) {
    var legendEl = main.querySelector('.poplegend'), iconsEl = main.querySelector('.icons');
    if (!legendEl || !iconsEl) return;
    var mode = popView(s), n = run.pop.length, counts = last.counts[showTraitOf()], svg = '';
    function showTraitOf() { return s.traits.indexOf(t); }
    var ti = showTraitOf();
    legendEl.innerHTML = '';
    if (ART.has(s)) add(legendEl, h('div', { class: 'seg', role: 'group', 'aria-label': 'Show the population as' },
      [['animals', 'Animals'], ['scene', 'In the habitat'], ['symbols', 'Symbols']].map(function (m) {
        return btn(m[1], function () { S.popView = m[0]; save(); drawPopulation(s, t, last); var b2 = legendEl.querySelector('[data-pv="' + m[0] + '"]'); if (b2) b2.focus(); }, 'btn--small', { 'aria-pressed': mode === m[0] ? 'true' : 'false', 'data-pv': m[0] });
      })));
    var hid = ART.has(s) ? ART.hiddenTraits(s).map(function (x) { return x.name.toLowerCase(); }) : [];
    var help = mode === 'scene'
      ? 'Each drawing is one ' + s.organism + ' in its habitat right now. Which ones are easy to spot? Predators can see them too.'
      : mode === 'animals'
        ? 'Each drawing is one ' + s.organism + ', drawn from its traits. The small symbol shows its ' + (t.noun || t.name.toLowerCase()) + '. A ring means it survived from an earlier ' + s.stepName.toLowerCase() + '; a dashed ring means a migrant.'
        : 'Each shape is one ' + s.organism + ', showing the trait you picked above. A ring means it was born earlier and survived. A dashed ring means it just arrived as a migrant.';
    add(legendEl, h('p', { class: 'small' }, help + (hid.length ? ' You can\'t see ' + hid.join(', ').replace(/, ([^,]*)$/, ' or $1') + ' in a drawing.' : '') + ' Click any ' + s.organism + ' to see its genotype and phenotype.'));
    if (mode !== 'scene') add(legendEl, legend(t));
    var label = n + ' ' + s.organisms + '. ' + t.variants.map(function (vn, v) { return vn + ': ' + counts[v]; }).join(', ');
    if (mode === 'scene') {
      var conds = (run.history[run.history.length - 1] || {}).conds || ['normal'], sc2 = ART.scene(s, conds);
      var placed = run.pop.map(function (ind) { return { ind: ind, p: ART.spot(ind.id, sc2) }; }).sort(function (a, b) { return a.p.y - b.p.y; });
      svg = sc2.svg;
      var k = n < 40 ? 1.6 : n < 90 ? 1.3 : 1.05;   // fewer animals: draw them bigger
      placed.forEach(function (o) {
        svg += '<g data-id="' + o.ind.id + '" class="pick">' + ART.draw(s, o.ind, o.p.x, o.p.y, k) + '</g>';
        if (follow && o.ind.id === follow.id) svg += '<circle cx="' + o.p.x.toFixed(1) + '" cy="' + o.p.y.toFixed(1) + '" r="' + (24 * k).toFixed(1) + '" fill="none" stroke="var(--focus)" stroke-width="3"/>';
      });
      iconsEl.className = 'icons icons--scene';
      iconsEl.innerHTML = '<svg viewBox="0 0 640 300" role="img" aria-label="' + esc(sc2.label + '. ' + label) + '">' + svg + '</svg>';
      return;
    }
    var animals = mode === 'animals', cols = animals ? (n > 120 ? 14 : n > 60 ? 12 : 10) : (n > 200 ? 25 : n > 100 ? 20 : n > 48 ? 16 : 12),
      cw = animals ? 46 : 26, ch = animals ? 40 : 26, rows = Math.max(1, Math.ceil(n / cols)), rr = animals ? 19 : 11;
    var sorted = run.pop.slice().sort(function (a, b) { return a.g[ti] - b.g[ti] || a.id - b.id; });
    sorted.forEach(function (ind, i) {
      var cx = (i % cols) * cw + cw / 2, cy = Math.floor(i / cols) * ch + ch / 2, v = ind.g[ti];
      if (animals) svg += '<rect x="' + (cx - cw / 2 + 1) + '" y="' + (cy - ch / 2 + 1) + '" width="' + (cw - 2) + '" height="' + (ch - 2) + '" rx="5" fill="#cbc4b5"/>';   // a neutral tile so pale and dark animals both show
      if (ind.migrant && ind.age === 0 && ind.born === run.gen) svg += '<circle cx="' + cx + '" cy="' + cy + '" r="' + rr + '" fill="none" stroke="var(--ink)" stroke-dasharray="3 2"/>';
      else if (ind.age > 0) svg += '<circle cx="' + cx + '" cy="' + cy + '" r="' + rr + '" fill="none" stroke="var(--ink-soft)" stroke-width="1.5"/>';
      if (follow && ind.id === follow.id) svg += '<circle cx="' + cx + '" cy="' + cy + '" r="' + (rr + 1.5) + '" fill="none" stroke="var(--focus)" stroke-width="3"/>';
      svg += '<g data-id="' + ind.id + '" class="pick"><rect x="' + (cx - cw / 2) + '" y="' + (cy - ch / 2) + '" width="' + cw + '" height="' + ch + '" fill="transparent"/>' +
        (animals ? ART.draw(s, ind, cx + 1, cy + 1, .78) + shape(v, cx - cw / 2 + 6, cy - ch / 2 + 6, 3.6, 'c' + v, ' stroke="var(--surface)" stroke-width="1"') : shape(v, cx, cy, 6.5, 'c' + v)) + '</g>';
    });
    iconsEl.className = animals ? 'icons icons--animals' : 'icons';
    iconsEl.innerHTML = '<svg viewBox="0 0 ' + (cols * cw) + ' ' + (rows * ch) + '" role="img" aria-label="' + esc(label) + '">' + svg + '</svg>';
  }
  /* Builder: body type choice, with drawings of three of the student's animals (first, middle and last variants). */
  function bodyPicker(D, redo) {
    if (!D.body) D.body = 'mammal';
    var fake = { custom: true, body: D.body, traits: D.traits.map(function (t) { var lib = CU.libById(t.lib); return { lib: lib.id, variants: lib.variants }; }) };
    var looks = [0, 1, 2].map(function (k) { return { g: fake.traits.map(function (t) { var n = t.variants.length; return k === 0 ? 0 : k === 1 ? Math.floor((n - 1) / 2) : n - 1; }) }; });
    var pic = '<svg viewBox="0 0 156 48" role="img" aria-label="Three of your ' + esc(D.plural || D.name || 'organisms') + ': one with the first variant of every trait, one with the middle variants, one with the last">' +
      looks.map(function (ind, i) { return '<rect x="' + (i * 52 + 1) + '" y="1" width="50" height="46" rx="6" fill="#cbc4b5"/>' + ART.draw(fake, ind, i * 52 + 26, 26, 1); }).join('') + '</svg>';
    return h('fieldset', { class: 'inh', style: 'margin-top:.75rem' }, h('legend', null, 'Body type'),
      h('div', { class: 'radios' }, ART.BODIES.map(function (b) {
        return h('label', { class: 'radio' }, h('input', { type: 'radio', name: 'b-body', id: 'body-' + b.id, value: b.id, checked: D.body === b.id,
          onchange: function () { D.body = b.id; redo('body-' + b.id); } }), b.name);
      })),
      h('p', { class: 'small' }, D.traits.length ? 'How some of yours could look (first, middle and last variants). Traits you can\'t see, like hearing or kidneys, don\'t change the drawing.' : 'Add traits below to see how your organism could look.'),
      D.traits.length ? h('div', { class: 'bodyprev', html: pic }) : null);
  }
  function viewSim() {
    var s = sc();
    S.showTrait = S.showTrait || {};
    var showTrait = S.showTrait[s.id] || 0;
    var pickGen = null; // null = follow the latest generation
    var genEl = h('span', { class: 'simbar__gen' }), popEl2 = h('span'), actEl = h('span');
    var cardsEl = h('div', { class: 'cards', 'aria-live': 'polite' }), summaryEl = h('p', { class: 'summary' });
    var tabsEl = h('div', { class: 'tabs', role: 'tablist', 'aria-label': 'Choose a trait' });
    var traitEl = h('div', { class: 'chart chart--big', role: 'tabpanel' }), popEl = h('div', { class: 'chart' });
    var expEl = h('section', { class: 'card explorer', 'aria-labelledby': 'exp-h' });
    var iconsEl = h('div', { class: 'icons' }), legendEl = h('div', { class: 'poplegend' }), followEl = h('div', { class: 'small', 'aria-live': 'polite' });
    var tableEl = h('div');
    var nextBtn = btn('Next ' + s.stepName.toLowerCase() + ' ▶', function () { stopPlay(); advance(); }, 'btn--primary');
    var playBtn = btn('Play', togglePlay);
    var GM = !!run.game;
    var migBtn = GM ? btn('Spend points…', openActions) : btn('Migrants…', openMigrants);
    var endBtn = btn('See results', function () { go(GM ? 'gamepost' : 'post'); }, 'btn--primary');
    var activeEl = h('div', { class: 'chips', 'aria-live': 'polite' });

    var tabs = s.traits.map(function (t, ti) {
      return h('button', { type: 'button', role: 'tab', class: 'tab', id: 'tab-' + ti, onclick: function () { setTrait(ti); },
        onkeydown: function (e) {
          var d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
          if (d) { e.preventDefault(); var n = (ti + d + s.traits.length) % s.traits.length; setTrait(n); tabs[n].focus(); }
        } }, t.name);
    });
    add(tabsEl, tabs);
    function setTrait(ti) { showTrait = ti; S.showTrait[s.id] = ti; save(); update(); }
    function setGen(g) { pickGen = g == null || g >= run.gen ? null : Math.max(0, g); update(); }
    function onChartClick(e) { var t = e.target.closest && e.target.closest('[data-gen]'); if (t) setGen(+t.getAttribute('data-gen')); }
    traitEl.addEventListener('click', onChartClick); popEl.addEventListener('click', onChartClick);

    add(main, [
      h('h1', { class: 'sr-only' }, (GM ? 'Field Station: ' : '') + s.title),
      GM ? h('p', { class: 'gamebanner' }, h('strong', null, 'Field Station (game). '), 'Earn points each ' + s.stepName.toLowerCase() + ' and spend them to help your population. This run won\'t go into your lab report.') : null,
      h('div', { class: 'simbar' },
        h('div', { class: 'simbar__stats' }, genEl, popEl2, actEl),
        h('div', { class: 'simbar__btns' }, nextBtn, playBtn, migBtn, endBtn)),
      GM ? null : coach(s, 'sim'),
      activeEl,
      cardsEl,
      summaryEl,
      h('div', { class: 'simgrid' },
        h('div', null,
          tabsEl, traitEl,
          h('h2', { class: 'h3' }, 'Population size'), popEl),
        expEl),
      h('details', { class: 'card', open: ART.has(s) }, h('summary', null, h('strong', null, ART.has(s) ? 'See your ' + s.organisms : 'See every ' + s.organism)),
        legendEl, iconsEl,
        h('div', { class: 'row' }, btn('Follow a random ' + s.organism, function () { pickFollow(); update(); }, 'btn--small')), followEl),
      h('details', { class: 'card' }, h('summary', null, h('strong', null, 'Show all the numbers as a table')), tableEl),
      h('p', { class: 'small' }, 'Seed ' + run.seed + (run.control ? ' · Control run (no actions)' : ''))
    ]);

    function pickFollow() {
      if (!run.pop.length) return;
      var alive = run.pop.filter(function (i) { return !follow || i.id !== follow.id; });
      var ind = alive[Math.floor(Math.random() * alive.length)] || run.pop[0];
      setFollow(ind);
    }
    function setFollow(ind) { follow = { id: ind.id, g: ind.g.slice(), a: ind.a ? ind.a.map(function (p) { return p.slice(); }) : null, since: run.gen, scId: s.id, born: ind.born, mom: ind.mom, dad: ind.dad }; }
    iconsEl.addEventListener('click', function (e) {
      var gEl = e.target.closest && e.target.closest('[data-id]'); if (!gEl) return;
      var id = +gEl.getAttribute('data-id'), ind = run.pop.filter(function (x) { return x.id === id; })[0];
      if (ind) { setFollow(ind); update(); }
    });

    function update() {
      var H = run.history, last = H[H.length - 1], t = s.traits[showTrait];
      var sel = pickGen == null ? run.gen : pickGen;
      // top bar
      var d = E.density(s, run.pop.length);
      genEl.innerHTML = '';
      add(genEl, [h('b', null, genLabel(s, run.gen)), h('span', { class: 'small' }, ' of ' + (s.yearOffset ? s.yearOffset + run.steps : run.steps))]);
      popEl2.innerHTML = '';
      add(popEl2, ['Population ', h('b', null, String(run.extinct ? 0 : run.pop.length)), ' ', run.extinct ? null : h('span', { class: 'badge badge--' + d, title: DENS[d].tip }, DENS[d].label)]);
      actEl.innerHTML = '';
      if (GM) add(actEl, ['Points ', h('b', null, String(run.game.points))]);
      else if (!run.control) add(actEl, ['Actions left ', h('b', null, (run.budget - run.actions.length) + '/' + run.budget)]);
      activeEl.innerHTML = '';
      if (GM && !run.over) add(activeEl, activeEffects());
      // event cards (compact)
      cardsEl.innerHTML = '';
      if (run.over) {
        add(cardsEl, h('div', { class: 'ev ' + (run.extinct ? 'ev--now' : 'ev--ended') }, h('h3', null, run.extinct ? 'The population died out' : 'The population made it!'),
          h('p', null, run.extinct ? 'It lasted ' + run.survived + ' of ' + run.steps + ' ' + s.stepPlural + '. Look back through the ' + s.stepPlural + ' below, then see the results to find out why.'
            : 'It survived all ' + run.steps + ' ' + s.stepPlural + '. See the results to find out what changed.')));
      } else {
        E.cards(run, run.gen).forEach(function (c) {
          var head = c.kind === 'warning' ? '⚠ ' + c.title + ' coming ' + (c.inGens === 1 ? 'next ' + s.stepName.toLowerCase() : 'in ' + c.inGens + ' ' + s.stepPlural)
            : c.kind === 'now' ? 'Now: ' + c.title : c.title;
          add(cardsEl, h('div', { class: 'ev ev--' + c.kind }, speakBtn(head + '. ' + c.text), h('p', null, h('strong', null, head + '. '), c.text)));
        });
        if (d !== 'ok' && run.pop.length) {
          var txt = d === 'few' ? DENS.few.tip : (s.conditions.crowded.text + ' ' + DENS[d].tip);
          add(cardsEl, h('div', { class: 'ev ev--dens' }, h('p', null, h('strong', null, DENS[d].label + ' (' + run.pop.length + '). '), txt)));
        }
      }
      summaryEl.textContent = explain(s, last);
      // trait tabs + big chart
      tabs.forEach(function (b, i) { b.setAttribute('aria-selected', i === showTrait ? 'true' : 'false'); b.tabIndex = i === showTrait ? 0 : -1; });
      traitEl.setAttribute('aria-labelledby', 'tab-' + showTrait);
      traitEl.innerHTML = '';
      var AL = S.chartAlleles && !!H[sel].ac, an = allelesOf(s)[showTrait];
      var aLabels = an.names.map(function (a) { return 'allele ' + a; });
      var viewBtns = h('div', { class: 'seg', role: 'group', 'aria-label': 'Show' },
        btn('Variants', function () { S.chartAlleles = false; save(); update(); }, 'btn--small', { 'aria-pressed': AL ? 'false' : 'true' }),
        btn('Alleles', function () { S.chartAlleles = true; save(); update(); }, 'btn--small', { 'aria-pressed': AL ? 'true' : 'false' }));
      add(traitEl, [h('div', { class: 'row row--between' }, h('h2', { class: 'h3' }, AL ? 'How common each ' + (t.noun || t.name.toLowerCase()) + ' allele is' : 'How common each ' + (t.noun || t.name.toLowerCase()) + ' variant is'), viewBtns),
        legend(t, AL ? aLabels : null),
        h('div', { html: traitChart(run, s, showTrait, false, sel, AL) }),
        AL ? stackBar(E.alleleFreq(H[sel], showTrait), { variants: aLabels }) : stackBar(E.freqPct(H[sel], showTrait), t),
        h('p', { class: 'small' }, AL ? 'Each ' + s.organism + ' carries two alleles. ' + inheritText(s, showTrait) : 'Shaded bands are events. Click the chart to look at one ' + s.stepName.toLowerCase() + '.')]);
      popEl.innerHTML = popChart(run, s, sel);
      // explorer
      renderExplorer(sel);
      // individuals
      drawPopulation(s, t, last);
      followEl.innerHTML = '';
      if (follow && follow.scId === s.id) {
        var still = run.pop.filter(function (i) { return i.id === follow.id; })[0];
        var ans = allelesOf(s);
        var rowsF = s.traits.map(function (tt, ti) {
          var pair = follow.a && follow.a[ti];
          return h('tr', null, h('th', { scope: 'row' }, tt.name),
            h('td', null, h('span', { class: 'geno' }, pair ? E.genoText(tt, ans[ti], pair) : '?'), pair ? h('span', { class: 'small', style: 'display:block' }, zyg(pair)) : null),
            h('td', null, tt.variants[follow.g[ti]]));
        });
        var family = follow.born > 0 && follow.mom ? 'Born in ' + genLabel(s, follow.born).toLowerCase() + ' to #' + follow.mom + ' and #' + follow.dad + '. It got one allele for each trait from each parent. ' : follow.born === 0 ? 'One of the founders. ' : '';
        add(followEl, h('div', { class: 'callout', style: 'margin:.5rem 0 0' },
          h('p', { style: 'margin-top:0' }, still
            ? 'Following #' + follow.id + ' (blue ring), age ' + still.age + '. ' + family + (run.gen > follow.since ? 'Its genes and traits are the same as when you started following it. Individuals don\'t change.' : '')
            : '#' + follow.id + ' is no longer alive. Its genes and traits stayed the same its whole life. ' + family),
          h('div', { class: 'tablewrap' }, h('table', { class: 'small' }, h('caption', { class: 'sr-only' }, 'Genotype and phenotype of #' + follow.id),
            h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'Trait'), h('th', { scope: 'col' }, 'Genotype (alleles)'), h('th', { scope: 'col' }, 'Phenotype (variant)'))),
            h('tbody', null, rowsF))),
          still ? btn('Use #' + follow.id + ' in a Punnett square', function () {
            S.punnett = { scId: s.id, ti: showTrait, p1: still.a[showTrait].slice(), p2: null, who: null }; go('notes');
          }, 'btn--small') : null));
      }
      tableEl.innerHTML = ''; add(tableEl, dataTable(run, s, showTrait));
      // buttons
      nextBtn.disabled = run.over; playBtn.disabled = run.over; endBtn.hidden = !run.over; nextBtn.hidden = run.over; playBtn.hidden = run.over;
      migBtn.disabled = GM ? false : !E.canAct(run); migBtn.hidden = (!GM && run.control) || run.over;
      playBtn.textContent = playTimer ? 'Pause' : 'Play';
    }

    function renderExplorer(g) {
      var H = run.history, hh = H[g], t = s.traits[showTrait];
      expEl.innerHTML = '';
      var prev = btn('◀', function () { setGen(g - 1); }, 'btn--small', { 'aria-label': 'Previous ' + s.stepName.toLowerCase(), disabled: g === 0 });
      var next = btn('▶', function () { setGen(g + 1); }, 'btn--small', { 'aria-label': 'Next ' + s.stepName.toLowerCase(), disabled: g >= run.gen });
      add(expEl, h('div', { class: 'row row--between' },
        h('h2', { id: 'exp-h', class: 'h3' }, 'Look closer: ' + genLabel(s, g)),
        h('div', { class: 'row' }, prev, next, g < run.gen ? btn('Latest', function () { setGen(null); }, 'btn--small btn--quiet') : null)));
      if (g === 0) {
        add(expEl, [h('p', null, 'The ' + hh.n + ' founders you chose. Nothing has happened yet.'),
          h('p', { class: 'small' }, t.name + ': ' + t.variants.map(function (vn, v) { return vn + ' ' + hh.counts[showTrait][v]; }).join(', ') + '.')]);
        return;
      }
      var prevH = H[g - 1];
      // conditions
      add(expEl, h('div', { class: 'chips' }, hh.conds.map(function (c) {
        return h('span', { class: 'chip' + (c === 'normal' ? '' : c === 'few' || c.indexOf('crowded') === 0 ? ' chip--dens' : c.slice(0, 4) === 'hab:' ? ' chip--hab' : ' chip--ev') }, condName(s, c));
      })));
      if (g < run.gen) add(expEl, h('p', { class: 'small' }, explain(s, hh)));
      // which traits mattered
      var fx = E.traitEffects(hh).sort(function (a, b) { return b.gap - a.gap; });
      add(expEl, h('h3', { class: 'h4' }, 'Which traits mattered most?'));
      add(expEl, h('ol', { class: 'ranks' }, fx.map(function (f) {
        var tr = s.traits[f.trait], w = Math.round(f.gap * 100);
        var why = f.best == null ? 'not enough to compare' : f.gap < 0.1 ? 'about the same for every variant' :
          'best: ' + tr.variants[f.best] + ' ' + pct(f.rates[f.best]) + ' survived · worst: ' + tr.variants[f.worst] + ' ' + pct(f.rates[f.worst]);
        return h('li', null, h('button', { type: 'button', class: 'rank' + (f.trait === showTrait ? ' rank--on' : ''), onclick: function () { setTrait(f.trait); },
          'aria-label': tr.name + ': difference ' + w + ' points. ' + why },
          h('span', { class: 'rank__name' }, tr.name), h('span', { class: 'rank__bar' }, h('span', { style: 'width:' + Math.min(100, w) + '%' })), h('span', { class: 'rank__why small' }, why)));
      })));
      add(expEl, h('p', { class: 'small' }, 'Each bar is the gap between the best and worst survival rate. A long bar means that trait helped decide who lived. Short bars can come from luck, especially in small groups. Click a trait to see its details.'));
      // per-variant table for the chosen trait
      var bf = hh.bf[showTrait], sv = hh.sv[showTrait], bc = hh.bc[showTrait];
      var shareB = E.freqPct(prevH, showTrait), shareA = E.freqPct(hh, showTrait);
      add(expEl, h('h3', { class: 'h4' }, t.name + ' in ' + genLabel(s, g).replace(/^G/, 'g')));
      add(expEl, h('div', { class: 'tablewrap' }, h('table', { class: 'exptable' },
        h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'Variant'), h('th', { scope: 'col' }, '% of population before'), h('th', { scope: 'col' }, 'Survived'), h('th', { scope: 'col' }, 'Babies with it'), h('th', { scope: 'col' }, '% of population after'))),
        h('tbody', null, t.variants.map(function (vn, v) {
          var up = shareA[v] - shareB[v];
          return h('tr', null,
            h('th', { scope: 'row' }, h('span', { html: '<svg viewBox="0 0 16 16" class="dot" aria-hidden="true">' + shape(v, 8, 8, 5, 'c' + v) + '</svg>' }), vn),
            h('td', null, pct(shareB[v])),
            h('td', null, bf[v] ? h('span', null, h('b', null, pct(sv[v] / bf[v])), h('span', { class: 'small' }, ' (' + sv[v] + ' of ' + bf[v] + ')')) : '–'),
            h('td', null, String(bc[v])),
            h('td', null, h('b', null, pct(shareA[v])), Math.abs(up) >= 0.01 ? h('span', { class: 'small ' + (up > 0 ? 'up' : 'down') }, (up > 0 ? ' ▲' : ' ▼') + Math.round(Math.abs(up) * 100)) : null));
        })))));
      add(expEl, h('p', { class: 'small' }, 'Compare percentages, not counts: a big population has more of everything. A variant becomes more common when its ' + s.organisms + ' survive and have babies more often than the others.'));
    }

    function advance() {
      if (run.over) return false;
      var before = E.cards(run, run.gen).map(function (c) { return c.kind + c.id; }).join();
      E.step(run);
      pickGen = null;
      var after = E.cards(run, run.gen);
      if (run.over && !run.saved && !GM) saveRun();
      save(); update();
      announce(explain(s, run.history[run.history.length - 1]) + after.map(function (c) { return ' ' + c.title + ': ' + c.text; }).join(''));
      var hasNewWarning = after.some(function (c) { return c.kind === 'warning' && before.indexOf('warning' + c.id) < 0; });
      return !run.over && !hasNewWarning;
    }
    function togglePlay() {
      if (playTimer) { stopPlay(); update(); return; }
      playTimer = setInterval(function () { if (!advance()) { stopPlay(); update(); } }, prefs.motion ? 1400 : 900);
      update();
    }
    function openMigrants() {
      stopPlay();
      var dlg = h('dialog', { 'aria-labelledby': 'mig-h' });
      var tSel = h('select', { id: 'mig-t' }, s.traits.map(function (t, i) { return h('option', { value: i, selected: i === showTrait }, t.name); }));
      var vBox = h('div', { class: 'radios' });
      function fillV() {
        vBox.innerHTML = ''; var t = s.traits[+tSel.value];
        t.variants.forEach(function (vn, v) { add(vBox, h('label', { class: 'radio' }, h('input', { type: 'radio', name: 'mig-v', value: v, checked: v === 0 }), vn)); });
      }
      tSel.addEventListener('change', fillV); fillV();
      add(dlg, [
        h('h2', { id: 'mig-h' }, 'Bring in migrants'),
        h('p', null, s.migrantGroup + ' ' + s.organisms + ' from a nearby population will join yours. They all have the variant you choose. Their other traits are random.'),
        h('p', { class: 'callout' }, 'You can change who is in the population. The environment decides who survives.'),
        h('label', { for: 'mig-t' }, 'Trait'), ' ', tSel, h('p', null), vBox,
        h('div', { class: 'row row--end', style: 'margin-top:1rem' },
          btn('Cancel', function () { dlg.close(); }),
          btn('Bring them in', function () {
            var v = +dlg.querySelector('input[name=mig-v]:checked').value, ti = +tSel.value;
            E.addMigrants(run, ti, v); save(); dlg.close(); update();
            announce(s.migrantGroup + ' migrants with ' + phr(s.traits[ti], v) + ' joined the population.');
          }, 'btn--primary'))
      ]);
      dlg.addEventListener('close', function () { dlg.remove(); migBtn.focus(); });
      document.body.appendChild(dlg); dlg.showModal();
    }

    /* ---------- game: what's switched on, and the shop ---------- */
    function activeEffects() {
      var G = run.game, out = [];
      Object.keys(G.hab).forEach(function (id) {
        var d = habById(s, id); if (!d || G.hab[id] <= run.gen) return;
        out.push(h('span', { class: 'chip chip--hab' }, d.name + ' · until ' + genShort(s, G.hab[id]) + (d.when ? ' (works during ' + s.conditions[d.when].name.toLowerCase() + ')' : '')));
      });
      if (G.corridor > run.gen) out.push(h('span', { class: 'chip chip--hab' }, 'Corridor open · until ' + genShort(s, G.corridor)));
      if (G.captive) out.push(h('span', { class: 'chip chip--hab' }, 'Captive breeding next ' + s.stepName.toLowerCase() + ': ' + phr(s.traits[G.captive.trait], G.captive.variant)));
      return out;
    }
    function pickers(prefix) {
      var tSel = h('select', { 'aria-label': 'Trait' }, s.traits.map(function (t, i) { return h('option', { value: i, selected: i === showTrait }, t.name); }));
      var vSel = h('select', { 'aria-label': 'Variant' });
      function fill() { vSel.innerHTML = ''; s.traits[+tSel.value].variants.forEach(function (vn, v) { add(vSel, h('option', { value: v }, vn)); }); }
      tSel.addEventListener('change', fill); fill();
      return { el: h('span', { class: 'row' }, h('span', { class: 'small' }, prefix), tSel, vSel), trait: function () { return +tSel.value; }, variant: function () { return +vSel.value; } };
    }
    function openActions() {
      stopPlay();
      var dlg = h('dialog', { 'aria-labelledby': 'shop-h', class: 'shop' });
      function fill() {
        dlg.innerHTML = '';
        var G = run.game;
        add(dlg, [
          h('div', { class: 'row row--between' }, h('h2', { id: 'shop-h' }, 'Spend research points'), h('span', { class: 'points' }, 'You have ', h('b', null, String(G.points)), ' points')),
          h('p', { class: 'callout' }, 'You can change the habitat or who is in the population. The environment decides who survives. No animal\'s traits ever change.'),
          h('p', { class: 'small' }, 'You earn ' + E.GAME.earn.ok + ' points each ' + s.stepName.toLowerCase() + ' your population is a healthy size, ' + E.GAME.earn.crowded + ' when it is crowded or too few, and none when it is overcrowded. Habitat actions start next ' + s.stepName.toLowerCase() + '.')
        ]);
        var list = h('div', { class: 'shoplist' });
        E.gameActions(run).forEach(function (a) {
          var pick = (a.kind === 'migrants' || a.kind === 'captive') ? pickers(a.kind === 'migrants' ? 'All carry:' : 'Breed for:') : null;
          var desc = a.kind === 'hab' ? a.text + ' Lasts ' + a.gens + ' ' + s.stepPlural + '.'
            : a.kind === 'migrants' ? a.n + ' ' + s.organisms + ' from a nearby population join yours now. They all carry the variant you pick; their other traits are random.'
            : a.kind === 'corridor' ? 'Connects your habitat to a neighboring one. For ' + a.gens + ' ' + s.stepPlural + ', ' + a.per + ' random ' + s.organisms + ' wander in each ' + s.stepName.toLowerCase() + '. You don\'t choose their traits.'
            : 'Next ' + s.stepName.toLowerCase() + ', up to ' + a.max + ' ' + s.organisms + ' with the variant you pick are kept safe, and they breed only with each other. Their babies carry that variant. Their other traits come along too, whatever they are.';
          var side = a.kind === 'hab' ? a.side : a.kind === 'captive' ? 'Breeding a few animals for one trait can narrow the mix of other traits.' : a.kind === 'migrants' ? 'Migrants bring random other traits, good or bad for right now.' : null;
          var status = a.activeUntil ? 'On until ' + genLabel(s, a.activeUntil) + (a.kind === 'hab' ? '. Buying again makes it last longer.' : '.') : a.kind === 'captive' && G.captive ? 'Already set for next ' + s.stepName.toLowerCase() + '.' : null;
          add(list, h('div', { class: 'shopitem' },
            h('div', { class: 'row row--between' }, h('h3', { class: 'h4' }, a.name), h('span', { class: 'cost' }, a.cost + ' points')),
            h('p', { class: 'small' }, desc), side ? h('p', { class: 'small side' }, h('strong', null, 'Watch out: '), side) : null,
            status ? h('p', { class: 'small' }, h('strong', null, status)) : null,
            h('div', { class: 'row row--between' }, pick ? pick.el : h('span'),
              btn('Buy', function () {
                var ok = E.buy(run, { kind: a.kind, id: a.id, trait: pick && pick.trait(), variant: pick && pick.variant() });
                if (ok) { save(); update(); announce(a.name + ' bought. ' + run.game.points + ' points left.'); fill(); }
              }, 'btn--primary btn--small', { disabled: !a.can }))));
        });
        add(dlg, [list, h('div', { class: 'row row--end', style: 'margin-top:1rem' }, btn('Done', function () { dlg.close(); }, 'btn--primary'))]);
      }
      fill();
      dlg.addEventListener('close', function () { dlg.remove(); migBtn.focus(); });
      document.body.appendChild(dlg); dlg.showModal();
    }
    update();
  }

  function dataTable(r, s, ti) {
    var t = s.traits[ti];
    return h('div', { class: 'tablewrap' }, h('table', null,
      h('caption', { class: 'small', style: 'text-align:left' }, t.name + ' by ' + s.stepName.toLowerCase()),
      h('thead', null, h('tr', null, h('th', { scope: 'col' }, s.stepName), h('th', { scope: 'col' }, 'Population'), h('th', { scope: 'col' }, 'Survived'), h('th', { scope: 'col' }, 'Babies'),
        t.variants.map(function (v) { return h('th', { scope: 'col' }, v); }), h('th', { scope: 'col' }, 'Conditions'))),
      h('tbody', null, r.history.map(function (hh) {
        var f = E.freqPct(hh, ti);
        return h('tr', null, h('th', { scope: 'row' }, genShort(s, hh.gen)), h('td', null, String(hh.extinct ? 0 : hh.n)),
          h('td', null, hh.gen ? pct(hh.survivors / hh.before) : '–'), h('td', null, hh.gen ? String(hh.births || 0) : '–'),
          f.map(function (x) { return h('td', null, pct(x)); }),
          h('td', null, hh.conds.filter(function (c) { return c !== 'normal'; }).map(function (c) { return condName(s, c); }).join(', ')));
      }))));
  }

  function saveRun() {
    var copy = JSON.parse(JSON.stringify(run)); delete copy.pop; delete copy.rng;
    copy.id = 'r' + run.runNo; copy.label = 'Run ' + run.runNo + ': ' + sc().title + (run.control ? ' (control)' : ' (field biologist)') + ', seed ' + run.seed;
    S.runs.push(copy); run.saved = true;
    if (S.runs.filter(function (x) { return S.report.include[x.id]; }).length < 3) S.report.include[copy.id] = true;
  }

  /* ---------- post-mortem ---------- */
  function viewPost() {
    var s = sc(), A = E.analyze(run);
    var happened = run.events.filter(function (e) { return e.start <= run.gen; });
    var condIds = ['normal'].concat(happened.map(function (e) { return e.cond; }).filter(function (c, i, a) { return a.indexOf(c) === i; }));
    if (run.history.some(function (hh) { return hh.conds.some(function (c) { return c.indexOf('crowded') === 0; }); })) condIds.push('crowded');
    var w = A.worst, wd = w ? evDef(s, w.id) : null;
    var order = A.hits.slice().sort(function (a, b) { return b.drop - a.drop; });
    add(main, [
      steps('post'),
      h('h1', null, run.extinct ? 'Your population died out' : 'Your population survived'),
      h('p', null, h('strong', null, 'Score: ' + A.survived + ' of ' + s.steps + ' ' + s.stepPlural + ' survived.'), run.control ? ' Control run.' : ' Field biologist run: ' + run.actions.length + ' of ' + run.budget + ' actions used.'),
      run.extinct ? h('p', null, 'Extinction is data, too. The questions below will help you figure out what happened. Then try again with the same seed and change one thing.') : null,
      coach(s, 'post'),
      h('div', { class: 'chart' }, h('h2', null, 'Population size'), h('div', { html: popChart(run, s) })),
      w ? h('div', { class: 'card' }, h('h2', null, 'The event that hurt most: ' + wd.title),
        h('p', null, 'Before it, the population was ' + w.before + '. At its worst, only ' + w.lowest + ' survived a ' + s.stepName.toLowerCase() + ' (a ' + pct(w.drop) + ' drop).'),
        h('p', null, 'Biggest change in the population during this event: ', h('strong', null, cap(phr(s.traits[w.shifts[0].trait], w.shifts[0].variant))),
          ' went from ' + pct(w.shifts[0].from) + ' to ' + pct(w.shifts[0].to) + ' of the population.'),
        h('p', { class: 'small' }, 'No individual changed. The ' + s.organisms + ' with some variants survived and had babies more often than others, so the mix changed.')) : null,
      h('h2', null, 'What changed'),
      h('div', { class: 'tablewrap' }, h('table', null,
        h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'Trait'), h('th', { scope: 'col' }, 'At the start'), h('th', { scope: 'col' }, 'At the end'))),
        h('tbody', null, A.traitChanges.map(function (tc) {
          var t = s.traits[tc.trait], f = function (arr) { return t.variants.map(function (vn, v) { return vn + ' ' + pct(arr[v]); }).join(', '); };
          return h('tr', null, h('th', { scope: 'row' }, t.name), h('td', null, f(tc.start)), h('td', null, f(tc.end)));
        })))),
      order.length ? h('div', { class: 'card' }, speakBtn(function () { return order.map(function (o) { return evDef(s, o.id).title + '. ' + evDef(s, o.id).hint; }).join(' '); }),
        h('h2', null, 'What might have helped?'),
        h('ul', null, order.map(function (o) { var d = evDef(s, o.id); return h('li', null, h('strong', null, d.title + ': '), d.hint); }))) : null,
      run.actions.length ? h('p', null, 'Migrants you brought in: ' + run.actions.map(function (a) { return a.n + ' with ' + phr(s.traits[a.trait], a.variant) + ' (' + genLabel(s, a.gen) + ')'; }).join('; ') + '.') : null,
      h('details', { class: 'card', open: true }, h('summary', null, h('strong', null, 'The effects table (now revealed)')),
        h('p', null, 'This is how each variant affected survival in this model, for the conditions that happened in your run.'), effectsTable(s, condIds)),
      s.realFacts ? h('div', { class: 'callout' }, h('strong', null, 'The real story: '), s.realFacts) : null,
      h('div', { class: 'row', style: 'margin-top:1rem' },
        btn('Try again: same seed', function () { setupFor(s).seed = run.seed; go('found'); }, 'btn--primary'),
        LOCK.seed ? null : btn('Try again: new seed', function () { setupFor(s).seed = newSeed(); go('found'); }),
        LOCK.s ? null : btn('Another scenario', function () { go('home'); }),
        btn('Go to my report', function () { go('report'); }),
        LOCK.nogame ? null : btn('Play Field Station (game)', function () { go('gamestart', s.id); }))
    ]);
  }

  /* ---------- Field Station (game mode) ---------- */
  function gameSetup(s) {
    S.gameSetup = S.gameSetup || {};
    var st = S.gameSetup[s.id];
    if (!st) { st = S.gameSetup[s.id] = { mix: {}, seed: newSeed() }; s.traits.forEach(function (t) { st.mix[t.id] = E.evenMix(t); }); }
    return st;
  }
  function viewGameStart() {
    var s = sc(), st = gameSetup(s), n = E.gameSteps(s), G = E.GAME;
    var habs = (s.game && s.game.habitat) || [];
    add(main, [
      h('p', { class: 'gamebanner' }, h('strong', null, 'Field Station (game). '), 'This is a game, not the lab. Runs here don\'t go into your lab report.'),
      h('h1', null, 'Field Station: ' + s.title),
      h('p', { class: 'small' }, s.subtitle),
      h('div', { class: 'card' }, speakBtn(function () { return main.querySelector('.rules').textContent; }),
        h('h2', null, 'How to play'),
        h('ul', { class: 'rules' },
          h('li', null, 'Keep your ' + s.organisms + ' going for ', h('strong', null, n + ' ' + s.stepPlural), '. The events from the lab come round twice, at new times. Warnings still come first.'),
          h('li', null, 'You start with ' + G.start + ' research points. Each ' + s.stepName.toLowerCase() + ' you earn ' + G.earn.ok + ' if the population is a healthy size, ' + G.earn.crowded + ' if it is crowded or too few, and 0 if it is overcrowded.'),
          h('li', null, 'Spend points on the habitat (' + habs.map(function (d) { return d.name.toLowerCase(); }).join(', ') + '), on migrants, on a wildlife corridor, or on captive breeding.'),
          h('li', null, h('strong', null, 'Score: '), '10 points for every ' + s.stepName.toLowerCase() + ' survived, plus 5 for every variant still in the population at the end (at least 5% of it). Keeping variation is the skill.'),
          h('li', null, 'Nothing you buy changes an animal\'s traits. You change the habitat, or who is in the population. The environment still decides who survives.'))),
      h('details', { class: 'card' }, h('summary', null, h('strong', null, 'Habitat Guide')), h('ul', { class: 'guide' }, s.guide.map(function (g) { return h('li', null, g); }))),
      h('h2', null, 'Your founders'),
      h('p', null, s.founders + ' ' + s.organisms + '. Choose the mix for each trait.'),
      h('div', { class: 'card' }, mixRows(s, st)),
      h('div', { class: 'row' }, h('label', { for: 'gseed' }, 'Seed'),
        h('input', { id: 'gseed', type: 'number', min: '1', max: '999999999', value: st.seed, style: 'width:9rem', onchange: function (e) { st.seed = Math.max(1, +e.target.value || 1); save(); } }),
        btn('New seed', function () { st.seed = newSeed(); save(); render(); }, 'btn--small')),
      h('div', { class: 'row', style: 'margin-top:1rem' },
        btn('Back', function () { go(LOCK.s && !TEACHER ? 'intro' : 'home'); }),
        btn('Start the game', function () {
          run = E.createRun(s, { mix: JSON.parse(JSON.stringify(st.mix)), seed: st.seed, game: true });
          go('sim');
        }, 'btn--primary'))
    ]);
  }
  function viewGamePost() {
    var s = sc(), A = E.analyze(run), sc2 = E.gameScore(run), last = run.history[run.history.length - 1];
    S.gameBest = S.gameBest || {};
    var best = S.gameBest[s.id];
    var isBest = !best || sc2.points > best;
    if (isBest) { S.gameBest[s.id] = sc2.points; save(); }
    var order = A.hits.slice().sort(function (a, b) { return b.drop - a.drop; });
    var st = gameSetup(s);
    function actText(a) {
      if (a.kind === 'hab') { var d = habById(s, a.id); return (d ? d.name : a.id); }
      if (a.kind === 'migrants') return a.n + ' migrants with ' + phr(s.traits[a.trait], a.variant);
      if (a.kind === 'corridor') return 'Wildlife corridor';
      return 'Captive breeding for ' + phr(s.traits[a.trait], a.variant);
    }
    add(main, [
      h('p', { class: 'gamebanner' }, h('strong', null, 'Field Station (game). '), 'Game runs don\'t go into your lab report.'),
      h('h1', null, run.extinct ? 'Your population died out' : 'Your population made it!'),
      h('div', { class: 'scoreboard' },
        h('div', null, h('span', { class: 'big' }, String(sc2.points)), h('span', { class: 'small' }, 'score' + (isBest ? ' · your best so far' : ' · your best: ' + best))),
        h('div', null, h('span', { class: 'big' }, sc2.survived + '/' + sc2.steps), h('span', { class: 'small' }, s.stepPlural + ' survived')),
        h('div', null, h('span', { class: 'big' }, sc2.kept + '/' + sc2.total), h('span', { class: 'small' }, 'variants kept'))),
      h('div', { class: 'chart' }, h('h2', { class: 'h3' }, 'Population size'), h('div', { html: popChart(run, s) })),
      run.extinct ? null : h('div', { class: 'card' }, h('h2', { class: 'h3' }, 'The variation you kept'),
        s.traits.map(function (t, ti) { return h('div', { class: 'mixrow' }, h('span', null, t.name), stackBar(E.freqPct(last, ti), t)); })),
      h('div', { class: 'card' }, h('h2', { class: 'h3' }, 'What you did'),
        run.actions.length ? h('ul', null, run.actions.map(function (a) { return h('li', null, genLabel(s, a.gen) + ': ' + actText(a) + ' (' + a.cost + ' points)'); }))
          : h('p', null, 'You didn\'t spend any points.')),
      order.length ? h('div', { class: 'card' }, h('h2', { class: 'h3' }, 'Events, hardest first'),
        h('ul', null, order.map(function (o) { var d = evDef(s, o.id); return h('li', null, h('strong', null, d.title + ' (' + genLabel(s, o.start) + '): '), pct(o.survivalRate) + ' survived at the worst point. ' + d.hint); }))) : null,
      h('div', { class: 'row', style: 'margin-top:1rem' },
        btn('Play again: new seed', function () { st.seed = newSeed(); go('gamestart'); }, 'btn--primary'),
        btn('Play again: same seed', function () { st.seed = run.seed; go('gamestart'); }),
        btn('Back to the lab', function () { go(LOCK.s && !TEACHER ? 'intro' : 'home'); }))
    ]);
  }

  /* ---------- report ---------- */
  function runById(id) { for (var i = 0; i < S.runs.length; i++) if (S.runs[i].id === id) return S.runs[i]; return null; }
  function citeSentence(c) {
    var r = runById(c.run); if (!r) return '';
    var s = scById(r.scenarioId), t = s.traits[c.trait], a = r.history[c.a], b = r.history[c.b];
    if (!a || !b) return '';
    var fa = E.freqPct(a, c.trait)[c.v], fb = E.freqPct(b, c.trait)[c.v];
    return genIn(s, c.a) + ', ' + pct(fa) + ' of the population had ' + phr(t, c.v) + '. ' + genIn(s, c.b) + ', ' + pct(fb) + ' did.';
  }
  function runSummary(r) {
    var s = scById(r.scenarioId);
    var mix = s.traits.map(function (t) { var w = r.mix[t.id], tot = w[0] + w[1] + w[2]; return t.name + ': ' + t.variants.map(function (vn, v) { return w[v] ? vn + ' ' + Math.round(100 * w[v] / tot) + '%' : null; }).filter(Boolean).join(', '); });
    var evs = r.events.filter(function (e) { return e.start <= r.gen; }).sort(function (a, b) { return a.start - b.start; })
      .map(function (e) { return evDef(s, e.id).title + ' (' + genShort(s, e.start) + (e.end > e.start ? '–' + genShort(s, Math.min(e.end, r.gen)) : '') + ')'; });
    return {
      result: (r.extinct ? 'Died out after ' + r.survived : 'Survived all ' + r.survived) + ' of ' + s.steps + ' ' + s.stepPlural + '.',
      mix: mix, events: evs.length ? evs.join(', ') : 'none',
      actions: r.control ? 'none (control run)' : r.actions.length ? r.actions.map(function (a) { return a.n + ' migrants with ' + phr(s.traits[a.trait], a.variant) + ' (' + genShort(s, a.gen) + ')'; }).join('; ') : 'none used'
    };
  }

  function viewReport() {
    var R = S.report;
    add(main, [h('h1', null, REPORT.title),
      h('p', { class: 'small' }, 'Fill this in as you go. When you\'re done, copy it into Google Docs or Classroom, or print it (choose "Save as PDF" to make a file).'),
      h('div', { class: 'card' }, h('label', { for: 'r-name' }, 'Name (optional, never saved)'), ' ',
        h('input', { id: 'r-name', type: 'text', autocomplete: 'off', value: nameField, oninput: function (e) { nameField = e.target.value; } }))]);
    REPORT.sections.forEach(function (sec) {
      var box = h('section', { class: 'card', 'aria-labelledby': 'sec-' + sec.id }, h('h2', { id: 'sec-' + sec.id }, sec.title), sec.help ? h('p', { class: 'small' }, sec.help) : null);
      if (sec.kind === 'prediction') {
        var any = false;
        SCN.forEach(function (s) {
          var P = S.predictions[s.id]; if (!P) return; any = true;
          add(box, h('h3', null, s.title), h('ul', null, s.traits.map(function (t) {
            var p = P.t[t.id]; return h('li', null, t.name + ': ' + (p == null ? '(no prediction)' : p === 'none' ? 'won\'t matter much' : t.variants[+p] + ' will help'));
          }), P.gens !== '' ? h('li', null, 'Predicted to last: ' + P.gens + ' ' + s.stepPlural) : null),
          h('label', { for: 'why-' + s.id }, 'Why I predicted this'), h('textarea', { id: 'why-' + s.id, oninput: function (e) { P.why = e.target.value; save(); } }, P.why));
        });
        if (!any) add(box, h('p', null, 'No predictions yet. Start a scenario to make them.'));
      } else if (sec.kind === 'data') {
        if (!S.runs.length) add(box, h('p', null, 'No finished runs yet. Finish a run and it will show up here.'));
        S.runs.forEach(function (r) {
          var s = scById(r.scenarioId), sum = runSummary(r);
          add(box, h('div', { class: 'card' },
            h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: !!R.include[r.id], onchange: function (e) { R.include[r.id] = e.target.checked; save(); } }), h('strong', null, r.label)),
            h('p', { class: 'small', style: 'margin:0' }, sum.result + ' Events: ' + sum.events + '. Migrants: ' + sum.actions + '.')));
        });
        if (S.runs.length) {
          add(box, h('h3', null, 'Cite generations as evidence'));
          R.cites.forEach(function (c, i) { add(box, citeEditor(c, i)); });
          if (R.cites.length < 4) add(box, btn('Add a citation', function () {
            var r = S.runs[S.runs.length - 1]; R.cites.push({ run: r.id, trait: 0, v: 0, a: 0, b: Math.min(r.history.length - 1, r.gen) }); save(); render();
            var last = main.querySelectorAll('.cite'); if (last.length) last[last.length - 1].querySelector('select').focus();
          }));
        }
      } else {
        sec.questions.forEach(function (qq) {
          var ta = h('textarea', { id: 'q-' + qq.id, oninput: function (e) { R.answers[qq.id] = e.target.value; save(); } }, R.answers[qq.id] || '');
          add(box, h('div', { style: 'margin-bottom:1rem' }, h('label', { for: 'q-' + qq.id }, qq.label + ': ' + qq.prompt),
            qq.starters ? h('div', { class: 'row', style: 'margin:.25rem 0' }, h('span', { class: 'small' }, 'Sentence starters:'), qq.starters.map(function (st) {
              return btn(st.length > 40 ? st.slice(0, 38) + '…' : st, function () { ta.value = (ta.value ? ta.value.replace(/\s*$/, ' ') : '') + st; R.answers[qq.id] = ta.value; save(); ta.focus(); }, 'btn--small', { title: st, 'aria-label': 'Add starter: ' + st });
            })) : null, ta));
        });
      }
      add(main, box);
    });
    var notes = S.notes || [];
    add(main, h('section', { class: 'card', 'aria-labelledby': 'sec-fn' }, h('h2', { id: 'sec-fn' }, 'Field notes'),
      notes.length ? [h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: R.notesOff !== true, onchange: function (e) { R.notesOff = !e.target.checked; save(); } }), 'Include my ' + notes.length + ' field note' + (notes.length === 1 ? '' : 's') + ' in the report'),
        h('ul', null, notes.map(function (n) { return h('li', null, h('span', { class: 'small' }, n.where + ': '), n.text); }))]
        : h('p', null, 'No field notes yet. Add them on the Field notes page.'),
      h('div', { class: 'row' }, btn('Open field notes', function () { go('notes'); }, 'btn--small'))));
    add(main, h('div', { class: 'row controls' }, btn('Copy report', copyReport, 'btn--primary'), btn('Print / Save as PDF', printReport), btn('Back to the lab', function () { go(run && S.scId ? (run.over ? 'post' : 'sim') : 'home'); })));
  }

  function citeEditor(c, i) {
    var r = runById(c.run) || S.runs[0]; c.run = r.id;
    var s = scById(r.scenarioId), out = h('p', { class: 'callout', style: 'margin:.5rem 0' }, citeSentence(c));
    function sel(label, val, opts, on) {
      var id = 'c' + i + label.replace(/\W/g, '');
      return h('span', null, h('label', { for: id, class: 'small' }, label + ' '), h('select', { id: id, onchange: function (e) { on(e.target.value); save(); out.textContent = citeSentence(c); } },
        opts.map(function (o) { return h('option', { value: o[0], selected: String(o[0]) === String(val) }, o[1]); })));
    }
    var gens = r.history.map(function (hh) { return [hh.gen, genShort(s, hh.gen)]; });
    return h('div', { class: 'cite card' },
      h('div', { class: 'row' },
        sel('Run', c.run, S.runs.map(function (x) { return [x.id, x.label]; }), function (v) { c.run = v; c.trait = 0; c.v = 0; c.a = 0; c.b = runById(v).gen; render(); }),
        sel('Trait', c.trait, s.traits.map(function (t, ti) { return [ti, t.name]; }), function (v) { c.trait = +v; render(); }),
        sel('Variant', c.v, s.traits[c.trait].variants.map(function (vn, v) { return [v, vn]; }), function (v) { c.v = +v; }),
        sel('From', c.a, gens, function (v) { c.a = +v; }),
        sel('To', c.b, gens, function (v) { c.b = +v; }),
        btn('Remove', function () { S.report.cites.splice(i, 1); save(); render(); }, 'btn--small')),
      out);
  }

  /* Builds the report as {text, html}. Charts are included in the printout only. */
  function buildReport(forPrint) {
    var R = S.report, T = [], Hh = [];
    function line(t) { T.push(t); }
    function para(t) { Hh.push('<p>' + esc(t).replace(/\n/g, '<br>') + '</p>'); }
    line(REPORT.title.toUpperCase()); Hh.push('<h1>' + esc(REPORT.title) + '</h1>');
    if (nameField.trim()) { line('Name: ' + nameField.trim()); para('Name: ' + nameField.trim()); }
    line('');
    REPORT.sections.forEach(function (sec) {
      line(sec.title.toUpperCase()); Hh.push('<h2>' + esc(sec.title) + '</h2>');
      if (sec.kind === 'prediction') {
        SCN.forEach(function (s) {
          var P = S.predictions[s.id]; if (!P) return;
          line(s.title); Hh.push('<h3>' + esc(s.title) + '</h3><ul>');
          s.traits.forEach(function (t) {
            var p = P.t[t.id], txt = t.name + ': ' + (p == null ? '(no prediction)' : p === 'none' ? 'won\'t matter much' : t.variants[+p] + ' will help');
            line('- ' + txt); Hh.push('<li>' + esc(txt) + '</li>');
          });
          Hh.push('</ul>');
          if (P.gens !== '') { line('Predicted to last: ' + P.gens + ' ' + s.stepPlural); para('Predicted to last: ' + P.gens + ' ' + s.stepPlural); }
          if (P.why) { line('Why: ' + P.why); para('Why: ' + P.why); }
        });
      } else if (sec.kind === 'data') {
        S.runs.filter(function (r) { return R.include[r.id]; }).forEach(function (r) {
          var s = scById(r.scenarioId), sum = runSummary(r);
          line(r.label); line('Result: ' + sum.result); line('Founding mix: ' + sum.mix.join('; ')); line('Events: ' + sum.events); line('Migrants: ' + sum.actions);
          Hh.push('<div class="avoid"><h3>' + esc(r.label) + '</h3>');
          para('Result: ' + sum.result); para('Founding mix: ' + sum.mix.join('; ')); para('Events: ' + sum.events); para('Migrants: ' + sum.actions);
          // compact data table: population and the most-changed trait
          var A = E.analyze(E.attach(r, s)), big = A.traitChanges.slice().sort(function (x, y) { return mx(y) - mx(x); })[0], t = s.traits[big.trait];
          function mx(tc) { return Math.max.apply(null, tc.end.map(function (x, v) { return Math.abs(x - tc.start[v]); })); }
          var rows = r.history.map(function (hh) { return [genShort(s, hh.gen), hh.extinct ? 0 : hh.n].concat(E.freqPct(hh, big.trait).map(pct)); });
          var head = [s.stepName, 'Population'].concat(t.variants.map(function (v) { return v + ' ' + t.name.toLowerCase(); }));
          line(head.join(' | ')); rows.forEach(function (rw) { line(rw.join(' | ')); });
          Hh.push('<table border="1" cellpadding="3" style="border-collapse:collapse"><tr>' + head.map(function (x) { return '<th>' + esc(x) + '</th>'; }).join('') + '</tr>' +
            rows.map(function (rw) { return '<tr>' + rw.map(function (x) { return '<td>' + esc(x) + '</td>'; }).join('') + '</tr>'; }).join('') + '</table>');
          if (forPrint) Hh.push('<p><strong>Population size</strong></p>' + popChart(r, s) + '<p><strong>' + esc(t.name) + '</strong> (solid: ' + esc(t.variants[0]) + ', dashed: ' + esc(t.variants[1]) + ', dotted: ' + esc(t.variants[2]) + ')</p>' + traitChart(r, s, big.trait));
          Hh.push('</div>'); line('');
        });
        var cites = R.cites.map(citeSentence).filter(Boolean);
        if (cites.length) { line('Evidence I cited:'); Hh.push('<p><strong>Evidence I cited:</strong></p><ul>'); cites.forEach(function (c) { line('- ' + c); Hh.push('<li>' + esc(c) + '</li>'); }); Hh.push('</ul>'); }
      } else {
        sec.questions.forEach(function (qq) {
          var a = (R.answers[qq.id] || '').trim();
          line(qq.label + ': ' + qq.prompt); line(a || '(not answered yet)'); line('');
          Hh.push('<p><strong>' + esc(qq.label) + ':</strong> ' + esc(qq.prompt) + '</p>'); para(a || '(not answered yet)');
        });
      }
      line('');
    });
    var fn = R.notesOff ? [] : (S.notes || []);
    if (fn.length) {
      line('FIELD NOTES'); Hh.push('<h2>Field notes</h2><ul>');
      fn.forEach(function (n) { line('- [' + n.where + '] ' + n.text); Hh.push('<li><em>' + esc(n.where) + ':</em> ' + esc(n.text).replace(/\n/g, '<br>') + '</li>'); });
      Hh.push('</ul>'); line('');
    }
    return { text: T.join('\n'), html: Hh.join('\n') };
  }
  function copyText(text, msg, html) {
    function done() { toast(msg); }
    function fallback() {
      var ta = h('textarea', { style: 'position:fixed;left:-9999px' }); ta.value = text; document.body.appendChild(ta); ta.select();
      var ok = false; try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      if (ok) done(); else showCopyBox(text);
      ta.remove();
    }
    if (html && window.ClipboardItem && navigator.clipboard && navigator.clipboard.write) {
      navigator.clipboard.write([new ClipboardItem({ 'text/plain': new Blob([text], { type: 'text/plain' }), 'text/html': new Blob([html], { type: 'text/html' }) })]).then(done, fallback);
    } else if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, fallback);
    else fallback();
  }
  /* Last resort when the clipboard is blocked: show the text so the student can copy it by hand. */
  function showCopyBox(text) {
    var ta = h('textarea', { readonly: true, style: 'min-height:14rem', 'aria-label': 'Report text' }); ta.value = text;
    var dlg = h('dialog', { 'aria-labelledby': 'cb-h' }, h('h2', { id: 'cb-h' }, 'Copy your report'),
      h('p', null, 'Copying was blocked here. Select all the text below (Ctrl+A), copy it (Ctrl+C), then paste it into your document.'), ta,
      h('div', { class: 'row row--end', style: 'margin-top:.75rem' }, btn('Done', function () { dlg.close(); }, 'btn--primary')));
    dlg.addEventListener('close', function () { dlg.remove(); });
    document.body.appendChild(dlg); dlg.showModal(); ta.focus(); ta.select();
  }
  function copyReport() { var r = buildReport(false); copyText(r.text, 'Report copied. Paste it into Google Docs or Classroom.', r.html); }
  function printReport() {
    var po = document.getElementById('print-out'); po.innerHTML = buildReport(true).html;
    try { window.print(); } catch (e) { /* blocked */ }
    toast('If no print window opened, this page is inside another site that blocks printing. Use "Copy report" and paste it into a document instead.');
  }

  /* ---------- start ---------- */
  applyPrefs();
  if (TEACHER && !S.scId && S.view === 'home') S.view = 'teacher';
  if (LOCK.s && S.scId !== LOCK.s) { S.scId = LOCK.s; S.view = 'intro'; }
  if (LOCK.nogame && S.mode === 'game') { setMode('lab'); S.view = LOCK.s ? 'intro' : 'home'; }
  go(S.view || 'home');
})();
