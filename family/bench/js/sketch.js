/* Sketchbook: drawings over figures made from real measurements.
 *   #sketch                      the sketchbook
 *   #sketch/<id>                 the editor
 *   #sketch/new/<who>[/<project>]  start one (who: a person id, 'std' or 'blank') */
import { h, clear, sheet, confirmSheet, field, select, segmented, toast, uid, emptyState, icon, pickFiles, download } from './ui.js';
import { build, svg as figureSvg } from './figure.js';
import { fillBody, latest, BASES } from './measures.js';
import { addPhoto, photoUrl, photoImg } from './photos.js';
import { Pad } from './pad.js';

export const PW = 1000, PH = 1600;
const POSES = [['front', 'Front'], ['back', 'Back'], ['three', '¾ turn'], ['walk', 'Walking']];
const SWATCHES = ['#1d1b1e', '#55504c', '#9c958d', '#ffffff', '#b3262e', '#6e1f2b', '#e7a6a1', '#c98a3a', '#e3c25b', '#2f7d5b', '#1f3a5f', '#7d6aa8'];

/* Who a figure is for -> measurements and base. */
function figureFrom(app, who) {
  if (!who || who === 'none') return null;
  if (who.startsWith('std:')) return { who, base: who.slice(4), m: fillBody({}, who.slice(4)).m, name: 'Standard ' + who.slice(4) };
  const p = app.person(who.slice(2));
  if (!p) return { who: 'std:feminine', base: 'feminine', m: fillBody({}, 'feminine').m, name: 'Standard' };
  return { who, base: p.base, m: fillBody(latest(p), p.base).m, name: p.name };
}

function paperColor() {
  return getComputedStyle(document.documentElement).getPropertyValue('--bn-paper').trim() || '#ffffff';
}

/* The figure laid out on the page as one SVG string, or null. */
export function pageSvg(fig, opts = {}) {
  if (!fig || !fig.m) return null;
  const geo = build(fig.m, { pose: fig.pose || 'front', base: fig.base, fashion: !!fig.fashion, guides: fig.guides !== false });
  let inner = figureSvg(geo, { ink: '#1d1b1e', paper: opts.paper || '#ffffff', guide: '#a39d95', strokeW: 3.2, guideW: 1.6, pad: 2, label: 'Figure' });
  inner = inner.replace('<svg ', `<svg x="${PW * 0.05}" y="${PH * 0.035}" width="${PW * 0.9}" height="${PH * 0.93}" `);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${PW} ${PH}" width="${PW}" height="${PH}">${inner}</svg>`;
}
const svgUrl = (s) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s);

function loadImg(src) {
  return new Promise((resolve) => {
    if (!src) return resolve(null);
    const i = new Image();
    i.onload = () => resolve(i);
    i.onerror = () => resolve(null);
    i.src = src;
  });
}

export function mountSketch(root, app) {
  let current = { parts: ['sketch'] };
  let editor = null;
  let who = 'all';

  function render() {
    const [, id, a, b] = current.parts;
    if (editor && editor.id !== id) { editor.close(); editor = null; }
    if (id === 'new') return createAndOpen(a, b);
    if (id) {
      const s = app.sketch(id);
      if (!s) { clear(root); root.append(emptyState('Not found', 'That sketch may have been deleted.', h('a', { class: 'fam-btn', href: '#sketch' }, 'Sketchbook'))); return; }
      if (!editor) editor = openEditor(app, s, () => { editor = null; });
      return;
    }
    renderList();
  }

  function renderList() {
    clear(root);
    root.append(h('div', { class: 'bn-page-head' },
      h('div', null, h('p', { class: 'bn-kicker' }, 'Sketchbook'), h('h2', { class: 'bn-title' }, 'Sketch')),
      h('button', { type: 'button', class: 'fam-btn fam-btn--small', onclick: () => newSketchSheet(app).then((s) => s && app.go('sketch/' + s.id)) }, icon('plus', 18), 'New')));
    const all = [...app.state.sketches].sort((a, b) => b.updatedAt - a.updatedAt);
    if (!all.length) {
      root.append(emptyState('A blank sketchbook', 'Draw over a figure made from your own measurements, a client\'s, or a standard one. You can also trace over your own croquis or a photo.',
        h('button', { type: 'button', class: 'fam-btn', onclick: () => newSketchSheet(app).then((s) => s && app.go('sketch/' + s.id)) }, 'Start a sketch')));
      return;
    }
    const whos = [...new Set(all.map((s) => s.figure && s.figure.who && s.figure.who.startsWith('p:') ? s.figure.who : null).filter(Boolean))];
    if (whos.length) {
      const bar = h('div', { class: 'bn-chips', role: 'group', 'aria-label': 'Show sketches for' });
      const chip = (k, l) => bar.append(h('button', { type: 'button', class: 'bn-chip', 'aria-pressed': String(who === k), onclick: () => { who = k; renderList(); } }, l));
      chip('all', 'All');
      for (const w of whos) { const p = app.person(w.slice(2)); if (p) chip(w, p.name); }
      root.append(bar);
    }
    const shown = who === 'all' ? all : all.filter((s) => s.figure && s.figure.who === who);
    root.append(h('div', { class: 'bn-skgrid' }, shown.map((s) => {
      const p = s.figure && s.figure.who && s.figure.who.startsWith('p:') ? app.person(s.figure.who.slice(2)) : null;
      const proj = s.projectId ? app.project(s.projectId) : null;
      return h('a', { class: 'bn-skcard', href: '#sketch/' + s.id },
        h('span', { class: 'bn-skcard__img' }, s.thumb ? h('img', { src: s.thumb, alt: '' }) : null),
        h('span', { class: 'bn-skcard__title' }, s.title),
        h('span', { class: 'bn-skcard__meta' }, [p ? p.name : null, proj ? proj.title : null].filter(Boolean).join(' · ') || '\u00a0'));
    })));
  }

  async function createAndOpen(whoArg, projectId) {
    let w = 'std:feminine';
    if (whoArg === 'blank') w = 'none';
    else if (whoArg && whoArg !== 'std' && app.person(whoArg)) w = 'p:' + whoArg;
    else {
      const me = app.people().find((p) => p.isMe);
      if (me && latest(me).bust) w = 'p:' + me.id;
    }
    const s = await createSketch(app, { who: w, pose: 'front', projectId: projectId && app.project(projectId) ? projectId : null });
    location.replace('#sketch/' + s.id);
  }

  app.on('route', (r) => {
    if (r.view === 'sketch') { current = r; render(); }
    else if (editor) { editor.close(); editor = null; }
  });
  app.on('change', (kind) => { if (kind === 'sketches' && current.parts[0] === 'sketch' && !current.parts[1] && location.hash.startsWith('#sketch')) renderList(); });
}

export async function createSketch(app, { who, pose, projectId, bgPhotoId }) {
  const f = figureFrom(app, who);
  const p = f && who.startsWith('p:') ? app.person(who.slice(2)) : null;
  const n = app.state.sketches.length + 1;
  const s = {
    id: uid('s'),
    title: (p ? p.name + ', ' : '') + 'sketch ' + n,
    projectId: projectId || null,
    figure: f ? { who: f.who, base: f.base, m: f.m, pose: pose || 'front', fashion: false, guides: true, opacity: 0.8 } : { who: 'none' },
    bgPhotoId: bgPhotoId || null, bgOpacity: 0.6,
    strokes: [], thumb: null
  };
  return app.save('sketches', s);
}

/* Pick what to draw on, then create the sketch. */
export function newSketchSheet(app, preset = {}) {
  const people = app.people().filter((p) => Object.keys(latest(p)).length);
  let who = preset.who || (people.find((p) => p.isMe) ? 'p:me' : people[0] ? 'p:' + people[0].id : 'std:feminine');
  let pose = 'front';
  let bg = null;
  return sheet('New sketch', (close) => {
    const whoGrid = h('div', { class: 'bn-pick' });
    const poseGrid = h('div', { class: 'bn-pick' });
    const options = [
      ...people.map((p) => ['p:' + p.id, p.name]),
      ['std:feminine', 'Standard feminine'], ['std:masculine', 'Standard masculine'],
      ['none', 'Blank page'], ['photo', 'My own croquis or a photo']
    ];
    const drawWho = () => {
      clear(whoGrid);
      for (const [k, l] of options) {
        const f = k !== 'none' && k !== 'photo' ? figureFrom(app, k) : null;
        const fig = f ? figureSvg(build(f.m, { pose: 'front', base: f.base, guides: false }), { ink: '#1d1b1e', paper: '#fff', strokeW: 1 }) : '';
        whoGrid.append(h('button', { type: 'button', 'aria-pressed': String(who === k), onclick: () => { who = k; drawWho(); drawPose(); } },
          h('span', { class: 'bn-pick__fig', html: fig || `<svg viewBox="0 0 10 16" style="height:7rem"><rect x=".5" y=".5" width="9" height="15" fill="#fff" stroke="#bbb" stroke-width=".2"/>${k === 'photo' ? '<path d="M2 11l2.5-3 2 2 1.5-1.5L9 11z" fill="#bbb"/>' : ''}</svg>` }), l));
      }
    };
    const drawPose = () => {
      clear(poseGrid);
      const f = who !== 'none' && who !== 'photo' ? figureFrom(app, who) : null;
      poseGrid.hidden = !f;
      if (!f) return;
      for (const [k, l] of POSES) {
        const fig = figureSvg(build(f.m, { pose: k, base: f.base, guides: false }), { ink: '#1d1b1e', paper: '#fff', strokeW: 1 });
        poseGrid.append(h('button', { type: 'button', 'aria-pressed': String(pose === k), onclick: () => { pose = k; drawPose(); } }, h('span', { class: 'bn-pick__fig', html: fig }), l));
      }
    };
    drawWho(); drawPose();
    const go = h('button', { type: 'button', class: 'fam-btn', onclick: async () => {
      if (who === 'photo') {
        const [file] = await pickFiles('image/*');
        if (!file) return;
        try { bg = (await addPhoto(file)).id; } catch (e) { toast(e.message); return; }
      }
      const s = await createSketch(app, { who: who === 'photo' ? 'none' : who, pose, projectId: preset.projectId, bgPhotoId: bg });
      close(s);
    } }, 'Start sketching');
    return [h('h3', { class: 'bn-h3', style: 'margin-top:0' }, 'Draw on'), whoGrid,
      people.length ? null : h('p', { class: 'bn-hint' }, 'Add measurements in the Measure tab and a figure in that shape shows up here.'),
      h('h3', { class: 'bn-h3' }, 'Pose'), poseGrid, h('div', { class: 'bn-actions' }, go)];
  });
}

/* ---------- Editor ---------- */
function openEditor(app, s, onClosed) {
  document.body.classList.add('is-editing');
  const settings = app.state.settings;
  const tool = { t: 'pen', c: settings.lastColor || '#1d1b1e', s: settings.lastSize || 4 };
  let dirty = false, saveTimer = null, closed = false;

  const stage = h('div', { class: 'bn-ed-stage' });
  const paper = h('div', { class: 'bn-paper', style: `width:${PW}px;height:${PH}px;background:${paperColor()}` });
  const bgImg = h('img', { alt: '', hidden: true });
  const figImg = h('img', { alt: '' });
  const pad = new Pad(PW, PH);
  paper.append(bgImg, figImg, pad.canvas, pad.live);
  stage.append(paper);

  const title = h('input', { class: 'bn-ed-title', value: s.title, 'aria-label': 'Sketch name', autocomplete: 'off' });
  title.addEventListener('change', () => { s.title = title.value.trim() || 'Untitled sketch'; app.save('sketches', s); });
  const undoB = h('button', { type: 'button', class: 'bn-icon-btn', 'aria-label': 'Undo', onclick: () => { pad.undo(); changed(); } }, icon('undo'));
  const redoB = h('button', { type: 'button', class: 'bn-icon-btn', 'aria-label': 'Redo', onclick: () => { pad.redo(); changed(); } }, icon('redo'));
  const top = h('div', { class: 'bn-ed-top' },
    h('button', { type: 'button', class: 'bn-icon-btn', 'aria-label': 'Done', onclick: () => done() }, icon('back')),
    title, undoB, redoB,
    h('button', { type: 'button', class: 'bn-icon-btn', 'aria-label': 'Figure and background', onclick: figureSettings }, icon('figure')),
    h('button', { type: 'button', class: 'bn-icon-btn', 'aria-label': 'More', onclick: more }, icon('more')));

  const toolBtns = {};
  const toolRow = h('div', { class: 'bn-row', role: 'group', 'aria-label': 'Tool' });
  for (const [k, label] of [['pen', 'Pen'], ['marker', 'Marker'], ['eraser', 'Eraser']]) {
    toolBtns[k] = h('button', { type: 'button', class: 'bn-icon-btn', 'aria-label': label, 'aria-pressed': String(tool.t === k), onclick: () => { tool.t = k; for (const [x, b] of Object.entries(toolBtns)) b.setAttribute('aria-pressed', String(x === k)); } }, icon(k));
    toolRow.append(toolBtns[k]);
  }
  const size = h('input', { type: 'range', class: 'bn-size', min: 1, max: 24, step: 1, value: tool.s, 'aria-label': 'Brush size' });
  size.addEventListener('input', () => { tool.s = Number(size.value); settings.lastSize = tool.s; });
  size.addEventListener('change', () => app.saveSettings());
  const colorB = h('button', { type: 'button', class: 'bn-color', 'aria-label': 'Colour', style: `background:${tool.c}`, onclick: pickColor });
  const tools = h('div', { class: 'bn-ed-tools' }, toolRow, size, colorB,
    h('button', { type: 'button', class: 'bn-icon-btn', 'aria-label': 'Fit to screen', onclick: () => fit() }, icon('fit')));

  const ed = h('div', { class: 'bn-editor', role: 'region', 'aria-label': 'Sketch editor' }, top, stage, tools);
  document.body.append(ed);

  /* ----- view transform: fit, pinch zoom, pan ----- */
  let view = { s: 1, x: 0, y: 0 }, fitS = 1;
  const apply = () => { paper.style.transform = `translate(${view.x}px, ${view.y}px) scale(${view.s})`; };
  function fit() {
    const r = stage.getBoundingClientRect();
    fitS = Math.min(r.width / PW, r.height / PH) * 0.96;
    view = { s: fitS, x: (r.width - PW * fitS) / 2, y: (r.height - PH * fitS) / 2 };
    apply();
  }
  const ro = 'ResizeObserver' in window ? new ResizeObserver(() => fit()) : null;
  if (ro) ro.observe(stage); else window.addEventListener('resize', fit);
  requestAnimationFrame(fit); setTimeout(fit, 60);

  const toPage = (e) => {
    const r = stage.getBoundingClientRect();
    return [(e.clientX - r.left - view.x) / view.s, (e.clientY - r.top - view.y) / view.s];
  };
  const pointers = new Map();
  let penSeen = false, gesture = null, drawingId = null;
  stage.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    stage.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, type: e.pointerType });
    if (e.pointerType === 'pen') penSeen = true;
    const touches = [...pointers.values()].filter((p) => p.type === 'touch');
    if (touches.length >= 2 || (penSeen && e.pointerType === 'touch')) {
      if (drawingId != null) { pad.cancel(); drawingId = null; }
      startGesture();
      return;
    }
    if (drawingId == null && !gesture) {
      drawingId = e.pointerId;
      const [x, y] = toPage(e);
      pad.begin({ t: tool.t, c: tool.c, s: tool.s }, x, y, pressure(e));
    }
  });
  stage.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { ...pointers.get(e.pointerId), x: e.clientX, y: e.clientY });
    if (gesture) { moveGesture(); return; }
    if (e.pointerId === drawingId) {
      const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
      for (const ce of (evs.length ? evs : [e])) { const [x, y] = toPage(ce); pad.extend(x, y, pressure(ce)); }
    }
  });
  const end = (e) => {
    pointers.delete(e.pointerId);
    if (e.pointerId === drawingId) {
      drawingId = null;
      if (e.type === 'pointercancel') pad.cancel(); else if (pad.end()) changed();
    }
    if (gesture && ![...pointers.values()].some((p) => p.type === 'touch')) gesture = null;
    else if (gesture) startGesture();
  };
  stage.addEventListener('pointerup', end);
  stage.addEventListener('pointercancel', end);
  stage.addEventListener('wheel', (e) => {
    e.preventDefault();
    const r = stage.getBoundingClientRect();
    const k = Math.exp(-e.deltaY * 0.0015);
    zoomAt(e.clientX - r.left, e.clientY - r.top, k);
  }, { passive: false });

  function pressure(e) { return e.pointerType === 'pen' && e.pressure > 0 ? e.pressure : 0.5; }
  function startGesture() {
    const t = [...pointers.values()].filter((p) => p.type === 'touch');
    const r = stage.getBoundingClientRect();
    const mid = t.length >= 2 ? [(t[0].x + t[1].x) / 2 - r.left, (t[0].y + t[1].y) / 2 - r.top] : [t[0].x - r.left, t[0].y - r.top];
    const dist = t.length >= 2 ? Math.hypot(t[0].x - t[1].x, t[0].y - t[1].y) : 0;
    gesture = { mid, dist, n: t.length, view: { ...view } };
  }
  function moveGesture() {
    const t = [...pointers.values()].filter((p) => p.type === 'touch');
    if (!t.length) return;
    if (t.length !== gesture.n) { startGesture(); return; }
    const r = stage.getBoundingClientRect();
    const mid = t.length >= 2 ? [(t[0].x + t[1].x) / 2 - r.left, (t[0].y + t[1].y) / 2 - r.top] : [t[0].x - r.left, t[0].y - r.top];
    let s2 = gesture.view.s;
    if (t.length >= 2 && gesture.dist > 0) s2 = clampS(gesture.view.s * Math.hypot(t[0].x - t[1].x, t[0].y - t[1].y) / gesture.dist);
    // keep the page point under the starting midpoint under the fingers
    const px = (gesture.mid[0] - gesture.view.x) / gesture.view.s, py = (gesture.mid[1] - gesture.view.y) / gesture.view.s;
    view = { s: s2, x: mid[0] - px * s2, y: mid[1] - py * s2 };
    apply();
  }
  const clampS = (v) => Math.max(fitS * 0.8, Math.min(fitS * 8, v));
  function zoomAt(cx, cy, k) {
    const s2 = clampS(view.s * k);
    const px = (cx - view.x) / view.s, py = (cy - view.y) / view.s;
    view = { s: s2, x: cx - px * s2, y: cy - py * s2 };
    apply();
  }
  const onKey = (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) pad.redo(); else pad.undo(); changed(); }
  };
  document.addEventListener('keydown', onKey);

  /* ----- layers ----- */
  async function drawLayers() {
    const f = s.figure;
    const sv = f && f.who !== 'none' ? pageSvg(f, { paper: paperColor() }) : null;
    figImg.hidden = !sv;
    if (sv) { figImg.src = svgUrl(sv); figImg.style.opacity = f.opacity == null ? 0.7 : f.opacity; }
    bgImg.hidden = !s.bgPhotoId;
    if (s.bgPhotoId) { const u = await photoUrl(s.bgPhotoId, 'full'); if (u) bgImg.src = u; bgImg.style.opacity = s.bgOpacity == null ? 0.6 : s.bgOpacity; }
  }
  pad.load(s.strokes || []);
  drawLayers();
  const syncButtons = () => { undoB.disabled = !pad.canUndo(); redoB.disabled = !pad.canRedo(); };
  syncButtons();

  function changed() {
    dirty = true; syncButtons();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(save, 700);
  }
  async function save() {
    clearTimeout(saveTimer);
    if (!dirty) return;
    dirty = false;
    s.strokes = pad.strokes();
    s.thumb = await composite(320, 'image/jpeg', 0.78);
    await app.save('sketches', s);
  }

  /* Paper + background + figure + drawing, at `width` px wide. */
  async function composite(width, type = 'image/png', q) {
    const k = width / PW;
    const c = document.createElement('canvas');
    c.width = Math.round(PW * k); c.height = Math.round(PH * k);
    const g = c.getContext('2d');
    g.fillStyle = paperColor(); g.fillRect(0, 0, c.width, c.height);
    if (s.bgPhotoId && bgImg.complete && bgImg.naturalWidth) {
      const r = Math.min(c.width / bgImg.naturalWidth, c.height / bgImg.naturalHeight);
      const w = bgImg.naturalWidth * r, hh = bgImg.naturalHeight * r;
      g.globalAlpha = s.bgOpacity == null ? 0.6 : s.bgOpacity;
      g.drawImage(bgImg, (c.width - w) / 2, (c.height - hh) / 2, w, hh);
      g.globalAlpha = 1;
    }
    if (s.figure && s.figure.who !== 'none') {
      const big = await loadImg(svgUrl(pageSvg(s.figure, { paper: paperColor() })));
      if (big) { g.globalAlpha = s.figure.opacity == null ? 0.7 : s.figure.opacity; g.drawImage(big, 0, 0, c.width, c.height); g.globalAlpha = 1; }
    }
    g.drawImage(pad.canvas, 0, 0, c.width, c.height);
    try { return c.toDataURL(type, q); } catch (e) { return null; }
  }

  async function done() {
    await save();
    app.go(app.returnTo && app.returnTo.startsWith('projects/') && app.project(app.returnTo.slice(9)) ? app.returnTo : 'sketch');
  }

  /* ----- colour ----- */
  function setColor(c) {
    tool.c = c; colorB.style.background = c; settings.lastColor = c;
    settings.recentColors = [c, ...(settings.recentColors || []).filter((x) => x !== c)].slice(0, 6);
    app.saveSettings();
    if (tool.t === 'eraser') { tool.t = 'pen'; for (const [x, b] of Object.entries(toolBtns)) b.setAttribute('aria-pressed', String(x === 'pen')); }
  }
  function pickColor() {
    sheet('Colour', (close) => {
      const sw = (list) => h('div', { class: 'bn-swatches' }, list.map((c) => h('button', { type: 'button', 'aria-label': c, 'aria-pressed': String(c === tool.c), style: `background:${c}`, onclick: () => { setColor(c); close(); } })));
      const custom = h('input', { type: 'color', value: /^#[0-9a-f]{6}$/i.test(tool.c) ? tool.c : '#1d1b1e', class: 'bn-input', style: 'height:3rem;padding:4px' });
      custom.addEventListener('change', () => { setColor(custom.value); close(); });
      const proj = s.projectId ? app.project(s.projectId) : null;
      const photoIds = proj ? [...(proj.fabrics || []).map((f) => f.photoId).filter(Boolean), ...(proj.photoIds || [])] : [];
      return [
        sw(SWATCHES),
        (settings.recentColors || []).length ? [h('h3', { class: 'bn-h3' }, 'Recent'), sw(settings.recentColors)] : null,
        field('Any colour', custom),
        h('h3', { class: 'bn-h3' }, 'From a fabric or photo'),
        photoIds.length ? h('div', { class: 'bn-photos' }, photoIds.map((pid) => h('button', { type: 'button', class: 'bn-photo', 'aria-label': 'Pick a colour from this photo', onclick: async () => { const u = await photoUrl(pid, 'full'); const c = await sampleSheet(u); if (c) { setColor(c); close(); } } }, photoImg(pid, '')))) : null,
        h('button', { type: 'button', class: 'fam-btn fam-btn--outline', onclick: async () => {
          const [file] = await pickFiles('image/*');
          if (!file) return;
          const u = URL.createObjectURL(file);
          const c = await sampleSheet(u);
          URL.revokeObjectURL(u);
          if (c) { setColor(c); close(); }
        } }, icon('camera', 18), 'Choose a photo'),
        proj ? null : h('p', { class: 'bn-hint' }, 'Link this sketch to a project (⋯ menu) and its fabric swatches show up here.')
      ];
    }, { short: true });
  }

  /* ----- figure & background ----- */
  function figureSettings() {
    sheet('Figure and background', (close) => {
      const f = s.figure || { who: 'none' };
      const people = app.people().filter((p) => Object.keys(latest(p)).length);
      const whoSel = select([...people.map((p) => ['p:' + p.id, p.name]), ['std:feminine', 'Standard feminine'], ['std:masculine', 'Standard masculine'], ['none', 'No figure']], f.who);
      const apply2 = () => { drawLayers(); changed(); dirty = true; };
      whoSel.addEventListener('change', () => {
        const nf = figureFrom(app, whoSel.value);
        s.figure = nf ? { ...f, who: nf.who, base: nf.base, m: nf.m, pose: f.pose || 'front', guides: f.guides !== false, opacity: f.opacity == null ? 0.7 : f.opacity } : { who: 'none' };
        apply2(); close(); figureSettings();
      });
      const parts = [field('Figure', whoSel)];
      if (f.who !== 'none') {
        parts.push(h('div', { style: 'margin-bottom:.75rem' }, segmented(POSES, f.pose || 'front', (v) => { f.pose = v; apply2(); }, 'Pose')));
        parts.push(h('div', { style: 'margin-bottom:.75rem' }, segmented([['true', 'True to measurements'], ['fashion', 'Fashion (long legs)']], f.fashion ? 'fashion' : 'true', (v) => { f.fashion = v === 'fashion'; apply2(); }, 'Proportions')));
        const guides = h('input', { type: 'checkbox', checked: f.guides !== false, id: 'fg-guides' });
        guides.addEventListener('change', () => { f.guides = guides.checked; apply2(); });
        parts.push(h('label', { class: 'bn-check', for: 'fg-guides' }, guides, 'Guide lines (centre, bust, waist, hip, princess lines)'));
        const op = h('input', { type: 'range', class: 'bn-range', min: 0.1, max: 1, step: 0.05, value: f.opacity == null ? 0.7 : f.opacity });
        op.addEventListener('input', () => { f.opacity = Number(op.value); figImg.style.opacity = f.opacity; dirty = true; });
        op.addEventListener('change', changed);
        parts.push(h('div', { style: 'margin-top:.75rem' }, field('Figure strength', op)));
        if (f.who.startsWith('p:')) {
          const p = app.person(f.who.slice(2));
          const now = p ? fillBody(latest(p), p.base).m : null;
          const differs = now && Object.keys(now).some((k) => Math.abs((now[k] || 0) - (f.m[k] || 0)) > 0.05);
          if (differs) parts.push(h('div', { class: 'bn-note' }, `${p.name}'s measurements have changed since this sketch started.`,
            h('div', { class: 'bn-actions' }, h('button', { type: 'button', class: 'fam-btn fam-btn--small', onclick: () => { f.m = now; f.base = p.base; apply2(); close(); toast('Figure updated'); } }, 'Use the latest'))));
          else parts.push(h('p', { class: 'bn-hint' }, `Drawn from ${p && p.isMe ? 'your' : p ? p.name + '\'s' : 'their'} measurements.`));
        }
      }
      const bop = h('input', { type: 'range', class: 'bn-range', min: 0.1, max: 1, step: 0.05, value: s.bgOpacity == null ? 0.6 : s.bgOpacity });
      bop.addEventListener('input', () => { s.bgOpacity = Number(bop.value); bgImg.style.opacity = s.bgOpacity; dirty = true; });
      bop.addEventListener('change', changed);
      parts.push(h('h3', { class: 'bn-h3' }, 'Background image'),
        h('p', { class: 'bn-hint' }, 'Your own croquis, a photo of a garment, or an inspiration picture, to trace over.'),
        h('div', { class: 'bn-actions' },
          h('button', { type: 'button', class: 'fam-btn fam-btn--outline', onclick: async () => {
            const [file] = await pickFiles('image/*');
            if (!file) return;
            try { s.bgPhotoId = (await addPhoto(file)).id; apply2(); close(); } catch (e) { toast(e.message); }
          } }, s.bgPhotoId ? 'Change image' : 'Add an image'),
          s.bgPhotoId ? h('button', { type: 'button', class: 'fam-btn fam-btn--quiet', onclick: () => { s.bgPhotoId = null; apply2(); close(); } }, 'Remove') : null),
        s.bgPhotoId ? field('Image strength', bop) : null);
      return parts;
    }, { short: true, cls: 'bn-sheet--see' });
  }

  /* ----- more ----- */
  function more() {
    sheet('Sketch', (close) => {
      const projSel = select([['', 'No project'], ...app.state.projects.map((p) => [p.id, p.title])], s.projectId || '');
      projSel.addEventListener('change', () => { s.projectId = projSel.value || null; dirty = true; save(); });
      return [
        field('Project', projSel),
        h('div', { class: 'bn-actions' },
          h('button', { type: 'button', class: 'fam-btn', onclick: async () => { close(); await exportImage(); } }, icon('share', 18), 'Save as image'),
          h('button', { type: 'button', class: 'fam-btn fam-btn--outline', onclick: async () => {
            await save();
            const copy = await app.save('sketches', { ...JSON.parse(JSON.stringify(s)), id: uid('s'), title: s.title + ' (copy)', createdAt: 0 });
            close(); app.go('sketch/' + copy.id);
          } }, 'Duplicate'),
          h('button', { type: 'button', class: 'fam-btn fam-btn--outline', onclick: async () => {
            if (!pad.strokes().length) { close(); return; }
            if (!(await confirmSheet('Clear the drawing?', 'Every line on this sketch is removed. Undo brings it back while the sketch is open.', 'Clear', true))) return;
            pad.clearAll(); changed(); close();
          } }, 'Clear drawing'),
          h('button', { type: 'button', class: 'fam-btn fam-btn--quiet', onclick: async () => {
            if (!(await confirmSheet('Delete this sketch?', 'It can\'t be brought back.', 'Delete', true))) return;
            closed = true; close(); teardown(); await app.remove('sketches', s.id); app.go('sketch');
          } }, icon('trash', 18), 'Delete'))
      ];
    }, { short: true });
  }

  async function exportImage() {
    await save();
    const url = await composite(1500, 'image/png');
    if (!url) { toast('Could not make the image.'); return; }
    const blob = await (await fetch(url)).blob();
    const name = (s.title || 'sketch').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() + '.png';
    const file = new File([blob], name, { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: s.title }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
    }
    download(name, blob);
  }

  function teardown() {
    if (closed && !ed.isConnected) return;
    closed = true;
    document.removeEventListener('keydown', onKey);
    if (ro) ro.disconnect(); else window.removeEventListener('resize', fit);
    ed.remove();
    document.body.classList.remove('is-editing');
    onClosed();
  }

  return {
    id: s.id,
    close() { save(); teardown(); }
  };
}

/* Show a photo; tap it to pick a colour. Resolves '#rrggbb' or undefined. */
function sampleSheet(url) {
  return sheet('Tap the colour', (close) => {
    const c = h('canvas');
    const chip = h('span', { class: 'bn-color', style: 'display:inline-block;border-width:1px' });
    let picked = null;
    const use = h('button', { type: 'button', class: 'fam-btn', disabled: true, onclick: () => close(picked) }, 'Use this colour');
    loadImg(url).then((img) => {
      if (!img) return;
      const k = Math.min(1, 1200 / img.naturalWidth);
      c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    });
    c.addEventListener('pointerdown', (e) => {
      const r = c.getBoundingClientRect();
      const x = Math.floor((e.clientX - r.left) / r.width * c.width), y = Math.floor((e.clientY - r.top) / r.height * c.height);
      const g = c.getContext('2d');
      // average a small square so weave and noise don't skew it
      const n = 4, d = g.getImageData(Math.max(0, x - n), Math.max(0, y - n), n * 2, n * 2).data;
      let rr = 0, gg = 0, bb = 0, cnt = 0;
      for (let i = 0; i < d.length; i += 4) { rr += d[i]; gg += d[i + 1]; bb += d[i + 2]; cnt++; }
      const hex = '#' + [rr, gg, bb].map((v) => Math.round(v / cnt).toString(16).padStart(2, '0')).join('');
      picked = hex; chip.style.background = hex; use.disabled = false;
    });
    return [h('div', { class: 'bn-picker-img' }, c), h('div', { class: 'bn-row', style: 'margin-top:.75rem' }, chip, use)];
  });
}

void BASES;
