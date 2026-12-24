// Providence UI: screens, board interaction, sheets, pass screens, bots, saving.
import * as E from './engine.js';
import { botAction, botTradeReply, pickBotNames, BOT_PERSONA, PERSONAS, LEVELS } from './bots.js';
import { renderBoard, pickTarget, VIEW } from './board.js';
import { resBadge, dieSVG, titleArt, tenementSVG, RES_COLOR, ronnieSVG } from './art.js';
import { guideHTML } from './guide.js';
import { TIPS, TUTORIAL_SEED } from './tutorial.js';

const { RES, RES_NAME } = E;
const SAVE_KEY = 'providence:save';
const PREFS_KEY = 'providence:prefs';
const store = window.Family ? window.Family.store : { get: (k, f) => f, set: () => false, remove: () => {} };

const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

let G = null;          // { st, mem, viewer, lastRound }
let place = null;      // current placement: { kind, ids, selected, text, onConfirm, cancel }
let botTimer = null;
let prefs = Object.assign({ speed: 'normal', names: ['', '', '', ''], soloName: '', bots: 3, level: 'wiseguy', costOpen: null, headlines: true, hideouts: true }, store.get(PREFS_KEY, {}));
const reduceMotion = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ================= Screens ================= */
function show(id) {
  for (const s of document.querySelectorAll('.screen')) s.hidden = s.id !== id;
  document.body.dataset.screen = id;
  window.scrollTo(0, 0);
}

function renderHome() {
  $('#homeArt').innerHTML = titleArt();
  const save = store.get(SAVE_KEY, null);
  const cont = $('#continueBtn');
  if (save && save.st && save.st.phase !== 'over') {
    cont.hidden = false;
    const names = save.st.players.map((p) => p.name).join(', ');
    $('#continueNote').textContent = `${save.st.round ? `Round ${save.st.round}` : 'Setting up'} with ${names}.`;
    $('#continueNote').hidden = false;
  } else { cont.hidden = true; $('#continueNote').hidden = true; }
  show('home');
}

/* ================= New game form ================= */
function renderNewGame(mode = 'solo') {
  const form = $('#newForm');
  form.dataset.mode = mode;
  for (const b of document.querySelectorAll('[data-pick-mode]')) b.setAttribute('aria-checked', String(b.dataset.pickMode === mode));
  $('#soloFields').hidden = mode !== 'solo';
  $('#passFields').hidden = mode !== 'pass';
  $('#soloName').value = prefs.soloName || '';
  for (const b of document.querySelectorAll('[data-bots]')) b.setAttribute('aria-checked', String(+b.dataset.bots === prefs.bots));
  for (const b of document.querySelectorAll('[data-level]')) b.setAttribute('aria-checked', String(b.dataset.level === prefs.level));
  for (const b of document.querySelectorAll('[data-rule]')) b.setAttribute('aria-checked', String((b.dataset.on === '1') === (prefs[b.dataset.rule] !== false)));
  const seats = $('#seats');
  if (!seats.childElementCount) {
    const defaults = ['human', 'human', 'bot', 'empty'];
    for (let i = 0; i < 4; i++) {
      const row = document.createElement('div');
      row.className = 'seat';
      row.innerHTML = `
        <span class="seat-swatch" style="background:${E.PLAYER_COLORS[i]}" aria-hidden="true"></span>
        <label class="fam-visually-hidden" for="seatKind${i}">Seat ${i + 1}</label>
        <select id="seatKind${i}" data-seat-kind="${i}">
          <option value="human">Person</option><option value="bot">Bot</option><option value="empty">Empty</option>
        </select>
        <label class="fam-visually-hidden" for="seatName${i}">Name for seat ${i + 1}</label>
        <input id="seatName${i}" data-seat-name="${i}" type="text" maxlength="16" autocomplete="off" placeholder="Player ${i + 1}">`;
      seats.appendChild(row);
      row.querySelector('select').value = defaults[i];
      row.querySelector('input').value = prefs.names[i] || '';
    }
    seats.addEventListener('change', syncSeats);
  }
  syncSeats();
  show('newgame');
}
function syncSeats() {
  for (let i = 0; i < 4; i++) {
    const k = $(`#seatKind${i}`).value;
    const input = $(`#seatName${i}`);
    input.hidden = k !== 'human';
    input.closest('.seat').dataset.kind = k;
  }
  // Bot skill only matters when there's a bot at the table.
  const mode = $('#newForm').dataset.mode;
  $('#levelField').hidden = mode === 'pass' && ![0, 1, 2, 3].some((i) => $(`#seatKind${i}`).value === 'bot');
}
// Bots keep their personality from their nickname, and all play at the chosen skill.
const botSeat = (name, level = prefs.level) => ({ name, kind: 'bot', level, persona: BOT_PERSONA[name] || null });

function startFromForm(ev) {
  ev.preventDefault();
  const mode = $('#newForm').dataset.mode;
  let seats = [];
  if (mode === 'solo') {
    const name = $('#soloName').value.trim() || 'Boss';
    prefs.soloName = $('#soloName').value.trim();
    const n = prefs.bots;
    const botNames = pickBotNames(n);
    seats = [{ name, kind: 'human' }, ...botNames.map((b) => botSeat(b))];
    // Random seat for the person.
    const s = Math.floor(Math.random() * seats.length);
    [seats[0], seats[s]] = [seats[s], seats[0]];
  } else {
    const raw = [];
    for (let i = 0; i < 4; i++) {
      const kind = $(`#seatKind${i}`).value;
      const name = $(`#seatName${i}`).value.trim();
      prefs.names[i] = name;
      if (kind !== 'empty') raw.push({ kind, name: kind === 'human' ? (name || `Player ${i + 1}`) : null });
    }
    if (raw.length < 2) return toast('Fill at least 2 seats.');
    if (!raw.some((s) => s.kind === 'human')) return toast('Seat at least one person.');
    const humanNames = raw.filter((s) => s.kind === 'human').map((s) => s.name.toLowerCase());
    if (new Set(humanNames).size !== humanNames.length) return toast('Give each person a different name.');
    const bots = pickBotNames(raw.filter((s) => s.kind === 'bot').length, raw.map((s) => s.name));
    seats = raw.map((s) => (s.kind === 'bot' ? botSeat(bots.shift()) : s));
  }
  store.set(PREFS_KEY, prefs);
  const seed = (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;
  const st = E.newGame({ seed, players: seats, options: { noHeadlines: prefs.headlines === false, noHideouts: prefs.hideouts === false } });
  G = { st, mem: st.players.map(() => ({})), viewer: null, lastRound: 0 };
  save();
  enterGame();
}

// Ronnie's first game: you go first against two Rookies, on a board picked for teaching.
function startTutorial() {
  const name = prefs.soloName || 'Boss';
  const seats = [{ name, kind: 'human' }, botSeat('Tony Meatballs', 'rookie'), botSeat('Rosie Ravioli', 'rookie')];
  const st = E.newGame({ seed: TUTORIAL_SEED, players: seats });
  G = { st, mem: st.players.map(() => ({})), viewer: 0, lastRound: 0, tut: { seen: [] } };
  save();
  enterGame();
}

/* ================= Game screen ================= */
function enterGame() {
  show('game');
  resetZoom();
  $('#tutor').hidden = true; $('#diceRoll').hidden = true;
  if (G.seenRolls === undefined) G.seenRolls = G.st.stats.rolls;
  renderAll();
  if (!tutorCheck()) advance();
}

function save() { if (G) store.set(SAVE_KEY, { st: G.st, viewer: G.viewer, tut: G.tut || null }); }
const humans = () => G.st.players.filter((p) => p.kind === 'human').length;
const waiting = () => E.waitingOn(G.st);
function handVisible() {
  const st = G.st;
  if (st.phase === 'over') return true;
  if (G.viewer === null) return false;
  if (G.peek === G.viewer) return true; // answering a trade offer
  if (humans() === 1) return true;
  const w = waiting();
  return w === G.viewer && st.players[w].kind === 'human';
}
function myTurn() {
  const st = G.st;
  const w = waiting();
  return w !== null && w === G.viewer && st.players[w].kind === 'human' && $('#pass').hidden;
}

function renderAll() {
  renderBoardNow();
  renderPlayers();
  renderTop();
  renderDock();
  renderLog();
  renderCostCard();
}

/* ---- The build cost card on the board ---- */
const BUILD_ORDER = ['sidewalk', 'tenement', 'neighborhood', 'favor', 'protection', 'hideout'];
const BUILD_GIVES = { sidewalk: 'Road', tenement: '1 pt', neighborhood: '2 pts', favor: 'Card', protection: '3 rds', hideout: 'Pays' };
function costOpen() { return prefs.costOpen === null ? window.innerWidth >= 900 : prefs.costOpen; }
function renderCostCard() {
  const el = $('#costCard');
  const st = G.st;
  const hand = handVisible() && G.viewer !== null && st.phase !== 'over' ? st.players[G.viewer].hand : null;
  const open = costOpen();
  el.classList.toggle('is-open', open);
  el.innerHTML = `<button type="button" class="cc-toggle" aria-expanded="${open}" data-cc>Build costs <span aria-hidden="true">${open ? '▾' : '▸'}</span></button>
    ${open ? `<ul class="cc-list">${BUILD_ORDER.filter((k) => k !== 'hideout' || !G.st.options.noHideouts).map((k) => {
      const c = E.cost(st, k);
      const can = hand && E.hasAll(hand, c);
      return `<li class="cc-row${can ? ' can' : ''}"><span class="cc-name">${E.BUILD_NAME[k]}<small>${BUILD_GIVES[k]}</small></span><span class="cc-cost">${costChips(c, hand, 18)}</span>${can ? '<span class="fam-visually-hidden">: you can afford it</span>' : ''}</li>`;
    }).join('')}</ul>` : ''}`;
}

/* ---- Dice: a short tumble over the board whenever anyone rolls ---- */
function rollAnim() {
  const st = G.st;
  if (G.seenRolls === undefined) G.seenRolls = st.stats.rolls;
  if (st.stats.rolls === G.seenRolls || !st.dice) return;
  G.seenRolls = st.stats.rolls;
  const el = $('#diceRoll');
  const [a, b] = st.dice;
  const who = st.players[st.current];
  const face = (x, y) => `<span class="die-big d1">${dieSVG(x, 64)}</span><span class="die-big d2">${dieSVG(y, 64)}</span>`;
  const land = () => {
    el.innerHTML = `${face(a, b)}<span class="roll-total" style="--pc:${who.color}">${a + b}${a + b === 7 ? '!' : ''}</span>`;
    el.classList.remove('tumbling'); el.classList.add('landed');
    clearTimeout(el._h); el._h = setTimeout(() => { el.hidden = true; el.classList.remove('landed'); }, 1100);
  };
  el.hidden = false; el.classList.remove('landed');
  clearInterval(el._i); clearTimeout(el._h);
  if (reduceMotion()) { land(); return; }
  el.classList.add('tumbling');
  let n = 0;
  el._i = setInterval(() => {
    n++;
    if (n >= 8) { clearInterval(el._i); land(); return; }
    el.innerHTML = face(1 + ((a + n * 5) % 6), 1 + ((b + n * 3) % 6));
  }, 70);
}

function renderTop() {
  const st = G.st;
  const h = E.headline(st);
  const chip = $('#headlineBtn');
  if (st.phase === 'setup') { chip.innerHTML = '<span class="hl-k">Setup</span><span class="hl-t">Place Tenements and Sidewalks</span>'; }
  else chip.innerHTML = `<span class="hl-k">Round ${st.round}</span><span class="hl-t">${esc(h ? h.title : st.options.noHeadlines ? 'No Headlines this game' : '')}</span>`;
}

function renderPlayers() {
  const st = G.st;
  const w = waiting();
  $('#players').innerHTML = st.players.map((p, i) => {
    const vp = E.publicVP(st, i);
    const dirt = E.dirtCount(st, i);
    const showDirt = st.phase === 'over' || (handVisible() && G.viewer === i);
    const awards = [st.awards.longWalk === i ? '<span class="award">Long Walk</span>' : '', st.awards.muscle === i ? '<span class="award">Muscle</span>' : ''].join('');
    const prot = E.protectionOf(st, i);
    return `<button type="button" data-pcard="${i}" class="pchip${st.current === i ? ' is-current' : ''}${w === i && w !== st.current ? ' is-waiting' : ''}" style="--pc:${p.color}" aria-label="${esc(p.name)}${p.kind === 'bot' ? ', bot' : ''}: ${plural(vp, "point")}, ${plural(E.handSize(p.hand), "card")}, ${plural(p.favors.length, "Favor")}. Open their player card.">
      <div class="pchip-top"><span class="pdot" aria-hidden="true"></span><span class="pname">${esc(p.name)}</span>${p.kind === 'bot' ? '<span class="pbot">bot</span>' : ''}</div>
      <div class="pchip-stats" aria-hidden="true">
        <span class="pvp" title="Points">★ ${vp}${showDirt && dirt ? `<small>+${dirt}</small>` : ''}</span>
        <span title="Cards">▮ ${E.handSize(p.hand)}</span>
        <span title="Favors">◆ ${p.favors.length}</span>
        ${p.hitsPlayed ? `<span title="Hits played">✕ ${p.hitsPlayed}</span>` : ''}
        ${E.count(st, i, 'hideout') ? `<span title="Hideouts">⌂ ${E.count(st, i, 'hideout')}</span>` : ''}
        ${prot ? '<span title="Protection">⛨</span>' : ''}
      </div>
      ${awards ? `<div class="pchip-awards">${awards}</div>` : ''}
    </button>`;
  }).join('');
}

function renderDock() {
  const st = G.st;
  const hand = $('#hand');
  const actions = $('#actions');
  const vis = handVisible();
  if (!vis || G.viewer === null) {
    hand.innerHTML = `<p class="hand-hidden">${humans() > 1 ? 'Hands are hidden.' : ''}</p>`;
  } else {
    const pl = st.players[G.viewer];
    hand.innerHTML = `<div class="hand-label">${humans() > 1 ? `${esc(pl.name)}'s hand` : 'Your hand'}</div><ul class="hand-cards">${RES.map((r) => `
      <li class="card-tile${pl.hand[r] ? '' : ' is-zero'}" style="--rc:${RES_COLOR[r]}" title="${RES_NAME[r]}">
        ${resBadge(r, 30)}<span class="ct-n" aria-hidden="true">${pl.hand[r]}</span><span class="ct-name" aria-hidden="true">${E.RES_SHORT[r]}</span>
        <span class="fam-visually-hidden">${pl.hand[r]} ${RES_NAME[r]}</span>
      </li>`).join('')}</ul>`;
  }
  // Actions
  const w = waiting();
  const dice = st.dice ? `<span class="dice" aria-label="Last roll ${st.dice[0] + st.dice[1]}">${dieSVG(st.dice[0], 30)}${dieSVG(st.dice[1], 30)}</span>` : '';
  if (st.phase === 'over') {
    actions.innerHTML = `<button class="btn primary" data-act="results">See the results</button>`;
  } else if (w !== null && st.players[w].kind === 'bot') {
    actions.innerHTML = `${dice}<span class="thinking"><span class="spin" aria-hidden="true"></span>${esc(st.players[w].name)} is thinking…</span>`;
  } else if (!myTurn()) {
    actions.innerHTML = dice;
  } else if (st.phase === 'roll') {
    const nf = playableFavors().length;
    actions.innerHTML = `${dice}<button class="btn" data-act="favors">Favors${nf ? ` <span class="count">${nf}</span>` : ''}</button>
      <button class="btn primary" data-act="roll">Roll the dice</button>`;
  } else if (st.phase === 'main') {
    const nf = playableFavors().length;
    actions.innerHTML = `${dice}<button class="btn" data-act="build">Build</button><button class="btn" data-act="trade">Trade</button>
      <button class="btn" data-act="favors">Favors${nf ? ` <span class="count">${nf}</span>` : ''}</button>
      <button class="btn primary" data-act="end">End turn</button>`;
  } else {
    actions.innerHTML = dice;
  }
}

function renderLog() {
  const st = G.st;
  const items = st.log.slice(-120);
  $('#log').innerHTML = items.map((l) => `<li${l.p !== null && l.p !== undefined ? ` style="--pc:${st.players[l.p].color}" class="has-p"` : ''}>${esc(l.text)}</li>`).join('');
  const lp = $('#logPanel'); lp.scrollTop = lp.scrollHeight;
  const last = st.log.slice(-2).map((l) => esc(l.text)).join(' ');
  $('#tickerText').innerHTML = last;
}

/* ================= Board view: render, zoom, pan, taps ================= */
const view = { cx: VIEW.x + VIEW.w / 2, cy: VIEW.y + VIEW.h / 2, z: 1 };
function applyView() {
  const w = VIEW.w / view.z, h = VIEW.h / view.z;
  $('#board').setAttribute('viewBox', `${(view.cx - w / 2).toFixed(1)} ${(view.cy - h / 2).toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)}`);
}
function resetZoom() { view.cx = VIEW.x + VIEW.w / 2; view.cy = VIEW.y + VIEW.h / 2; view.z = 1; applyView(); }
function clampView() {
  view.z = Math.max(1, Math.min(4, view.z));
  const hw = VIEW.w / 2, hh = VIEW.h / 2;
  const mx = hw - hw / view.z, my = hh - hh / view.z;
  const ccx = VIEW.x + hw, ccy = VIEW.y + hh;
  view.cx = Math.max(ccx - mx - 40, Math.min(ccx + mx + 40, view.cx));
  view.cy = Math.max(ccy - my - 40, Math.min(ccy + my + 40, view.cy));
}
function svgPoint(clientX, clientY) {
  const svg = $('#board');
  const pt = svg.createSVGPoint(); pt.x = clientX; pt.y = clientY;
  return pt.matrixTransform(svg.getScreenCTM().inverse());
}
function zoomAt(clientX, clientY, factor) {
  const before = svgPoint(clientX, clientY);
  view.z *= factor; clampView(); applyView();
  const after = svgPoint(clientX, clientY);
  view.cx += before.x - after.x; view.cy += before.y - after.y; clampView(); applyView();
}
function renderBoardNow() {
  const svg = $('#board');
  svg.innerHTML = renderBoard(G.st, { targets: place ? { kind: place.kind, ids: place.ids } : null, selected: place ? place.selected : null, peek: place ? null : peek });
  applyView();
}

function setupBoardInput() {
  const svg = $('#board');
  const pointers = new Map();
  let start = null, moved = false, pinch = null;
  svg.addEventListener('pointerdown', (e) => {
    try { svg.setPointerCapture(e.pointerId); } catch { /* not capturable */ }
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) { start = { x: e.clientX, y: e.clientY, cx: view.cx, cy: view.cy }; moved = false; }
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), z: view.z, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
      moved = true;
    }
  });
  svg.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2 && pinch) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const target = pinch.z * (d / pinch.d);
      zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, target / view.z);
    } else if (pointers.size === 1 && start) {
      const dx = e.clientX - start.x, dy = e.clientY - start.y;
      if (Math.hypot(dx, dy) > 8) moved = true;
      if (moved && view.z > 1) {
        const scale = svg.getScreenCTM().a;
        view.cx = start.cx - dx / scale; view.cy = start.cy - dy / scale; clampView(); applyView();
      }
    }
  });
  const up = (e) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = null;
    if (pointers.size === 0) {
      if (!moved && e.type === 'pointerup') onBoardTap(e.clientX, e.clientY);
      start = null;
    } else if (pointers.size === 1) {
      const [p] = [...pointers.values()];
      start = { x: p.x, y: p.y, cx: view.cx, cy: view.cy };
    }
  };
  svg.addEventListener('pointerup', up);
  svg.addEventListener('pointercancel', up);
  svg.addEventListener('wheel', (e) => { e.preventDefault(); zoomAt(e.clientX, e.clientY, e.deltaY < 0 ? 1.15 : 1 / 1.15); }, { passive: false });
  $('#zoomIn').addEventListener('click', () => { const r = svg.getBoundingClientRect(); zoomAt(r.left + r.width / 2, r.top + r.height / 2, 1.4); });
  $('#zoomOut').addEventListener('click', () => { const r = svg.getBoundingClientRect(); zoomAt(r.left + r.width / 2, r.top + r.height / 2, 1 / 1.4); });
  $('#zoomFit').addEventListener('click', resetZoom);
}

function onBoardTap(x, y) {
  const p = svgPoint(x, y);
  if (!place) { identify(p.x, p.y); return; }
  const id = pickTarget(G.st, { kind: place.kind, ids: place.ids }, p.x, p.y);
  if (id === null) return;
  place.selected = id;
  renderBoardNow(); renderPrompt();
}

// Outside placement, a tap says what's there: a building, or a space with what it pays
// and which of its corners are still open for a Tenement.
let peek = null;
function identify(x, y) {
  const st = G.st;
  let best = null, bd = 22;
  for (const v of Object.keys(st.buildings)) { const c = st.vertices[v]; const d = Math.hypot(c.x - x, c.y - y); if (d < bd) { bd = d; best = +v; } }
  clearTimeout(identify.t);
  if (best !== null) {
    const b = st.buildings[best], owner = st.players[b.owner];
    const kind = b.type === 'neighborhood' ? 'Neighborhood' : 'Tenement';
    const low = b.hideout && E.hideoutLyingLow(st, best);
    peek = { v: best };
    toast(`${owner.name}'s ${kind}${b.hideout ? ` with a Hideout${low ? ', lying low' : ''}` : ''} (${b.type === 'neighborhood' ? '2 points, collects 2' : '1 point, collects 1'}).`, 4200);
  } else {
    let hex = null, hd = 56;
    for (const h of st.hexes) { const d = Math.hypot(h.x - x, h.y - y); if (d < hd) { hd = d; hex = h; } }
    if (!hex) { if (peek) { peek = null; renderBoardNow(); } return; }
    const corners = hex.vertices.filter((v) => E.vertexOpen(st, v));
    const notes = [];
    if (hex.id === st.rat) notes.push('The Rat is here: it pays nothing');
    const hit = E.hexHit(st, hex.id);
    if (hit) notes.push(`Hit by ${st.players[hit.by].name}: it pays nothing`);
    const prot = st.protection.find((pr) => pr.hex === hex.id);
    if (prot) notes.push(`Protected by ${st.players[prot.owner].name}`);
    const pays = hex.res ? `pays ${RES_NAME[hex.res]} on a ${hex.num}` : 'pays nothing';
    peek = { hex: hex.id, corners };
    toast(`${hex.name}: ${pays}. ${corners.length ? `${plural(corners.length, 'corner')} open for a Tenement.` : 'No corners open.'}${notes.length ? ' ' + notes.join('. ') + '.' : ''}`, 4200);
  }
  renderBoardNow();
  identify.t = setTimeout(() => { peek = null; if (G) renderBoardNow(); }, 3500);
}

/* ================= Placement ================= */
function startPlacement({ kind, ids, text, onConfirm, cancel = true, extra = null }) {
  if (!ids.length) { toast('There\'s nowhere legal to do that right now.'); return false; }
  place = { kind, ids, selected: ids.length === 1 ? ids[0] : null, text, onConfirm, cancel, extra };
  renderBoardNow(); renderPrompt();
  return true;
}
function endPlacement() { place = null; $('#prompt').hidden = true; fitBoardToPrompt(); renderBoardNow(); }
function renderPrompt() {
  const el = $('#prompt');
  if (!place) { el.hidden = true; return; }
  el.hidden = false;
  const name = place.selected === null ? '' : targetName(place.kind, place.selected);
  el.innerHTML = `<p class="prompt-text">${esc(place.text)}${name ? ` <strong class="pname-sel">${esc(name)}</strong>` : ' <span class="hint">Tap a glowing spot or use the arrows.</span>'}</p>
    <div class="prompt-btns">
      <button class="btn icon" data-pl="prev" aria-label="Previous spot">‹</button>
      <button class="btn icon" data-pl="next" aria-label="Next spot">›</button>
      ${place.extra ? `<button class="btn" data-pl="extra">${esc(place.extra.label)}</button>` : ''}
      ${place.cancel ? '<button class="btn" data-pl="cancel">Cancel</button>' : ''}
      <button class="btn primary" data-pl="ok" ${place.selected === null ? 'disabled' : ''}>Confirm</button>
    </div>`;
  fitBoardToPrompt();
}
// Keep the whole board visible above the placement prompt.
function fitBoardToPrompt() {
  const wrap = $('#boardWrap');
  const show = place && !$('#prompt').hidden;
  wrap.classList.toggle('has-prompt', !!show);
  wrap.style.setProperty('--prompt-h', show ? `${$('#prompt').offsetHeight + 10}px` : '0px');
}
function targetName(kind, id) {
  const st = G.st;
  if (kind === 'hex') return st.hexes[id].name + (st.hexes[id].num ? ` (${st.hexes[id].num})` : '');
  if (kind === 'vertex') {
    const names = st.vertices[id].hexes.map((h) => st.hexes[h].name);
    const port = st.vertices[id].port;
    return `Corner of ${names.join(', ')}${port ? ` · trading post ${port === 'any' ? '3:1' : `2:1 ${RES_NAME[port]}`}` : ''}`;
  }
  const e = st.edges[id];
  return `Along ${e.hexes.map((h) => st.hexes[h].name).join(' and ')}`;
}
function onPromptClick(e) {
  const b = e.target.closest('[data-pl]');
  if (!b || !place) return;
  const k = b.dataset.pl;
  if (k === 'prev' || k === 'next') {
    const i = place.selected === null ? -1 : place.ids.indexOf(place.selected);
    const n = place.ids.length;
    place.selected = place.ids[(i + (k === 'next' ? 1 : -1) + n) % n];
    renderBoardNow(); renderPrompt();
    // Keep the spot in view when zoomed in.
    if (view.z > 1) { const c = centerOf(place.kind, place.selected); view.cx = c.x; view.cy = c.y; clampView(); applyView(); }
  } else if (k === 'cancel') { endPlacement(); renderDock(); }
  else if (k === 'extra') { const f = place.extra.fn; endPlacement(); f(); }
  else if (k === 'ok' && place.selected !== null) { const f = place.onConfirm, id = place.selected; endPlacement(); f(id); }
}
function centerOf(kind, id) {
  const st = G.st;
  if (kind === 'hex') return st.hexes[id];
  if (kind === 'vertex') return st.vertices[id];
  const e = st.edges[id]; return { x: (st.vertices[e.a].x + st.vertices[e.b].x) / 2, y: (st.vertices[e.a].y + st.vertices[e.b].y) / 2 };
}

/* ================= Acting ================= */
function doAct(a) {
  const r = E.act(G.st, a);
  if (!r.ok) { toast(r.error); renderAll(); return false; }
  after();
  return true;
}
function after() {
  save();
  renderAll();
  rollAnim();
  flyCards();
  newsflash();
  if (tutorCheck()) return; // Ronnie has the floor: advance runs when his tip is closed
  advance();
}

// Decide what happens next: a bot moves, a pass screen, or a prompt for the person.
function advance() {
  if (!$('#pass').hidden) return; // a pass screen is up: it calls advance when dismissed
  if (!$('#tutor').hidden) return; // Ronnie is talking
  const st = G.st;
  if (st.phase === 'over') { clearTimeout(botTimer); botTimer = null; if (!G.resultsShown) { G.resultsShown = true; showResults(); } return; }
  const w = waiting();
  if (w === null) return;
  const pl = st.players[w];
  if (pl.kind === 'bot') { scheduleBot(); return; }
  if (humans() > 1 && G.viewer !== w) { showPass(w, passReason(w), () => { G.viewer = w; save(); renderAll(); advance(); }); return; }
  G.viewer = w;
  renderDock(); renderPlayers();
  if (place || $('#sheet').open) return;
  if (st.phase === 'setup') {
    const first = st.setup.idx < st.players.length;
    if (st.setup.step === 'tenement') {
      startPlacement({ kind: 'vertex', ids: E.legalTenements(st, w), cancel: false,
        text: `${pl.name}: place your ${first ? 'first' : 'second'} Tenement.${first ? '' : ' It collects a card from each space around it.'}`,
        onConfirm: (v) => doAct({ type: 'setupTenement', vertex: v }) });
    } else {
      startPlacement({ kind: 'edge', ids: E.legalSidewalks(st, w), cancel: false,
        text: `${pl.name}: lay a Sidewalk from that Tenement.`, onConfirm: (e) => doAct({ type: 'setupSidewalk', edge: e }) });
    }
  } else if (st.phase === 'discard') openDiscard(w);
  else if (st.phase === 'grant') openGrant(w);
  else if (st.phase === 'offer') { if (st.pending.choose) openOfferChoose(); else openOfferAnswer(w); }
  else if (st.phase === 'rat') ratPlacement('rat7');
  else if (st.phase === 'roadwork') {
    startPlacement({ kind: 'edge', ids: E.legalSidewalks(st, w), cancel: false,
      text: `Roadwork: place a free Sidewalk (${st.pending.left} left).`, onConfirm: (e) => doAct({ type: 'freeSidewalk', edge: e }),
      extra: { label: 'Skip the rest', fn: () => doAct({ type: 'endRoadwork' }) } });
  }
}
function passReason(w) {
  const st = G.st;
  if (st.phase === 'discard') return `${st.players[w].name} has to discard.`;
  if (st.phase === 'grant') return `${st.players[w].name} gets a Neighborhood grant.`;
  if (st.phase === 'rat') return `${st.players[w].name} moves The Rat.`;
  if (st.phase === 'offer') return st.pending.choose ? 'More than one player took your offer.' : `${st.players[st.pending.from].name} has a trade offer.`;
  return `${st.players[w].name}'s turn.`;
}

// Bot pacing, in ms, by what comes next. Normal leaves time to see each move; after a roll,
// a Rat move or a Hit there's an extra beat to watch the dice and the cards fly.
const SPEED_NAME = { slow: 'Slow', normal: 'Normal', fast: 'Fast' };
const PACE = {
  slow: { base: 2200, setup: 1500, roll: 2000, quick: 1100, after: 1600 },
  normal: { base: 1400, setup: 1000, roll: 1300, quick: 700, after: 1000 },
  fast: { base: 260, setup: 160, roll: 320, quick: 160, after: 200 },
};
function scheduleBot() {
  if (botTimer) return;
  const st = G.st;
  const pace = PACE[prefs.speed] || PACE.normal;
  let d = pace.base;
  if (st.phase === 'setup') d = pace.setup;
  if (st.phase === 'roll') d = pace.roll;
  if (st.phase === 'discard' || st.phase === 'grant' || st.phase === 'offer') d = pace.quick;
  const last = G.lastBotMove;
  if (last && (last.type === 'roll' || last.type === 'moveRat' || last.type === 'playFavor')) d += pace.after;
  botTimer = setTimeout(stepBot, reduceMotion() && prefs.speed !== 'slow' ? Math.min(d, pace.base) : d);
}
function stepBot() {
  botTimer = null;
  if (!G || $('#game').hidden) return;
  // Hold while the Headline is on screen, so nothing happens behind the paper.
  if (!$('#newsflash').hidden) { botTimer = setTimeout(stepBot, 400); return; }
  const st = G.st;
  const w = waiting();
  if (w === null || st.players[w].kind !== 'bot') { advance(); return; }
  const a = botAction(st, w, G.mem[w]);
  G.lastBotMove = a;
  // A bot answering a person's open offer says why, in character.
  if (a && a.type === 'answerOffer' && st.players[st.pending.from].kind === 'human') {
    const o = st.pending;
    quip(w, botTradeReply(st, w, { from: o.from, give: o.give, get: o.get }).why);
  }
  let r = a ? E.act(st, a) : { ok: false, error: 'no action' };
  if (!r.ok) {
    console.warn('Bot action refused', a, r.error);
    if (st.phase === 'main') E.act(st, { type: 'endTurn' });
    else if (st.phase === 'roll') E.act(st, { type: 'roll' });
    else if (st.phase === 'offer') E.act(st, st.pending.choose ? { type: 'closeOffer', with: null } : { type: 'answerOffer', player: w, yes: false });
  }
  after();
}

/* ================= Bots talking ================= */
// What a bot says about a trade, by reason. Picked from the bot's name and the moment, so it varies.
const QUIPS = {
  grudge: ['After that Hit? Fuhgeddaboudit.', 'You robbed me blind. No deal.', 'I got a long memory, pal.', 'Ask me again when I forget. I won\'t.'],
  leader: ['You\'re too close to running this town.', 'I ain\'t helping you win. Nice try.', 'Feed the leader? Do I look stupid?'],
  value: ['What am I, a charity?', 'Sweeten it and we\'ll talk.', 'That\'s a lousy deal.', 'Nah. I\'m good.'],
  cards: ['I ain\'t got \'em.', 'Check my pockets. Nothing.'],
  deal: ['You got yourself a deal.', 'Pleasure doin\' business.', 'Done. Don\'t tell nobody.', 'Shake on it.'],
  offer: ['I\'m short one. Whaddaya say?', 'Got a deal for ya. Limited time.', 'Help a guy out?', 'This one\'s a steal. Legally.'],
};
function quipText(p, why) {
  const list = QUIPS[why] || QUIPS.value;
  const n = (G.st.log.length + p * 7 + G.st.players[p].name.length) % list.length;
  return list[n];
}
function quip(p, why) { toast(`${G.st.players[p].name}: “${quipText(p, why)}”`); }

/* ================= Open trade offers ================= */
function offerLine(o) {
  return `<div class="offer-line"><span class="ol-k">You get</span>${costChips(o.give)}</div><div class="offer-line"><span class="ol-k">You give</span>${costChips(o.get)}</div>`;
}
function openOfferAnswer(p) {
  const st = G.st, o = st.pending, from = st.players[o.from], pl = st.players[p];
  const can = RES.every((r) => pl.hand[r] >= o.get[r]);
  const others = o.to.length > 1 ? `<p class="hint">Offered to ${o.to.length === st.players.length - 1 ? 'the whole room' : o.to.map((i) => esc(st.players[i].name)).join(' and ')}. If more than one says yes, ${esc(from.name)} picks.</p>` : '';
  const body = openSheet('Trade offer', `<div class="offer-from" style="--pc:${from.color}"><strong>${esc(from.name)}</strong>${from.kind === 'bot' ? ` <span class="hint">“${esc(quipText(o.from, 'offer'))}”</span>` : ' offers you a trade.'}</div>
    ${offerLine(o)}${others}
    ${can ? '' : '<p class="warn">You don\'t have the cards they want.</p>'}
    <div class="sheet-actions"><button class="btn" data-ans="no">Pass</button><button class="btn primary" data-ans="yes" ${can ? '' : 'disabled'}>Take the deal</button></div>`, { dismiss: false });
  body.onclick = (e) => {
    const b = e.target.closest('[data-ans]'); if (!b) return;
    closeSheet();
    doAct({ type: 'answerOffer', player: p, yes: b.dataset.ans === 'yes' });
  };
}
function openOfferChoose() {
  const st = G.st, o = st.pending;
  const body = openSheet('Who gets the deal?', `<p class="sheet-note">More than one player said yes to ${fmtOffer(o)}.</p>
    <div class="choice-list">${o.choose.map((i) => `<button class="choice" data-with="${i}" style="--pc:${st.players[i].color}"><strong>${esc(st.players[i].name)}</strong><span>${E.publicVP(st, i)} points, ${plural(E.handSize(st.players[i].hand), 'card')}</span></button>`).join('')}
    <button class="choice" data-with="none"><strong>Call it off</strong><span>Keep your cards.</span></button></div>`, { dismiss: false });
  body.onclick = (e) => {
    const b = e.target.closest('[data-with]'); if (!b) return;
    closeSheet();
    doAct({ type: 'closeOffer', with: b.dataset.with === 'none' ? null : +b.dataset.with });
  };
}
const fmtOffer = (o) => `${E.fmtCards(o.give)} for ${E.fmtCards(o.get)}`;

/* ================= Player cards ================= */
function openPlayerCard(i) {
  const st = G.st, p = st.players[i];
  const own = st.phase === 'over' || (handVisible() && G.viewer === i);
  const ten = E.count(st, i, 'tenement'), nb = E.count(st, i, 'neighborhood');
  const walk = E.longestWalk(st, i);
  const prot = E.protectionOf(st, i);
  const hideouts = E.buildingsOf(st, i).filter((b) => b.hideout).map((b) => st.vertices[b.v].hexes.map((h) => st.hexes[h].name)[0]);
  const posts = st.ports.filter((pt) => { const e = st.edges[pt.edge]; return [e.a, e.b].some((v) => st.buildings[v] && st.buildings[v].owner === i); });
  // Which rolls pay this player, and how much.
  const pays = {};
  for (const b of E.buildingsOf(st, i)) for (const h of st.vertices[b.v].hexes) {
    const hex = st.hexes[h]; if (!hex.res) continue;
    pays[hex.num] = (pays[hex.num] || 0) + (b.type === 'neighborhood' ? 2 : 1);
  }
  const nums = Object.keys(pays).map(Number).sort((a, b) => a - b);
  const persona = p.kind === 'bot' && PERSONAS[p.persona];
  const grudges = p.kind === 'bot' ? st.players.filter((o) => o.id !== i && E.wrongsBy(st, i, o.id) >= 1).map((o) => o.name) : [];
  const favorKinds = {};
  p.favors.forEach((f) => { favorKinds[f.type] = (favorKinds[f.type] || 0) + 1; });
  const row = (k, v) => `<tr><th scope="row">${k}</th><td>${v}</td></tr>`;
  const html = `<div class="pcard-head" style="--pc:${p.color}">
      <svg viewBox="-20 -20 40 40" width="48" height="48" aria-hidden="true">${tenementSVG(0, 0, p.color, 1.4)}</svg>
      <div><p class="pcard-name">${esc(p.name)}</p>
      <p class="pcard-sub">${p.kind === 'bot' ? `${LEVELS[p.level || 'wiseguy'].label} bot${persona ? ` · ${persona.label}` : ''}` : 'Person'}${own && st.phase !== 'over' ? ' · you' : ''}</p></div></div>
    ${persona ? `<p class="pcard-blurb">${esc(persona.blurb)}</p>` : ''}
    <table class="pcard-table"><tbody>
      ${row('Points showing', `${E.publicVP(st, i)} <span class="hint">(${ten} from Tenements, ${nb * 2} from Neighborhoods${st.awards.longWalk === i ? ', Long Walk 2' : ''}${st.awards.muscle === i ? ', Muscle 2' : ''})</span>`)}
      ${row('Hidden points', own ? `${E.dirtCount(st, i)} Dirt` : '<span class="hint">Only they know</span>')}
      ${row('Cards', own ? `${E.handSize(p.hand)}: ${RES.filter((r) => p.hand[r]).map((r) => `${p.hand[r]} ${E.RES_SHORT[r]}`).join(', ') || 'none'}` : `${E.handSize(p.hand)} <span class="hint">(hidden)</span>`)}
      ${row('Favors', own ? (p.favors.length ? Object.entries(favorKinds).map(([k, n]) => `${E.FAVORS[k].name}${n > 1 ? ` ×${n}` : ''}`).join(', ') : 'none') : `${p.favors.length} <span class="hint">(face down)</span>`)}
      ${row('Hits called', `${p.hitsPlayed}${st.awards.muscle === i ? ' · holds Muscle' : p.hitsPlayed ? ` · ${Math.max(0, 3 - p.hitsPlayed)} more for Muscle` : ''}`)}
      ${row('Longest walk', `${walk} Sidewalk${walk === 1 ? '' : 's'}${st.awards.longWalk === i ? ' · holds The Long Walk' : ''}`)}
      ${row('Paid on rolls', nums.length ? nums.map((n) => `<span class="pay-num">${n}<small>×${pays[n]}</small></span>`).join(' ') : 'nothing yet')}
      ${st.options.noHideouts ? '' : row('Hideouts', hideouts.length ? hideouts.map(esc).join(', ') : 'none')}
      ${row('Protection', prot ? `${esc(st.hexes[prot.hex].name)}, ${plural(Math.max(0, prot.until - st.round), 'round')} left` : 'none')}
      ${row('Trading posts', posts.length ? posts.map((pt) => `${esc(pt.name)} (${pt.type === 'any' ? '3:1' : `2:1 ${E.RES_SHORT[pt.type]}`})`).join(', ') : 'none')}
      ${row('Pieces left', `${E.LIMITS.sidewalk - E.count(st, i, 'sidewalk')} Sidewalks, ${E.LIMITS.tenement - ten} Tenements, ${E.LIMITS.neighborhood - nb} Neighborhoods`)}
      ${grudges.length ? row('Holding a grudge', grudges.map(esc).join(', ')) : ''}
    </tbody></table>`;
  openSheet('Player card', html);
}


/* ================= Card flights ================= */
// The engine reports each card that moves (E.onCardMove); after the screen redraws, small cards
// fly from the space, Hideout or player to the hand or player chip. A steal is public, but what was
// taken is secret: unless you are the thief or the victim, it flies face down.
let flights = [];
E.onCardMove((e) => { if (G) flights.push(e); });
const CARD_BACK = '<svg viewBox="0 0 26 26" width="26" height="26" aria-hidden="true"><rect x="3" y="1" width="20" height="24" rx="4" fill="#1d2740" stroke="#d9a441" stroke-width="2"/><path d="M8 8 L18 18 M18 8 L8 18" stroke="#d9a441" stroke-width="1.6"/></svg>';
function boardPoint(x, y) {
  const svg = $('#board'), m = svg.getScreenCTM();
  if (!m) return null;
  const pt = svg.createSVGPoint(); pt.x = x; pt.y = y;
  const s = pt.matrixTransform(m);
  return { x: s.x, y: s.y };
}
function elCenter(el) { if (!el) return null; const r = el.getBoundingClientRect(); return r.width ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null; }
function flyEnd(p, r) {
  if (handVisible() && G.viewer === p) { const tile = $('#hand').querySelectorAll('.card-tile')[RES.indexOf(r)]; if (tile) return { el: tile, at: elCenter(tile) }; }
  const chip = document.querySelector(`[data-pcard="${p}"]`);
  return { el: chip, at: elCenter(chip) };
}
function flyStart(from) {
  const st = G.st;
  if (from.hex !== undefined) return boardPoint(st.hexes[from.hex].x, st.hexes[from.hex].y);
  if (from.v !== undefined) return boardPoint(st.vertices[from.v].x + 13, st.vertices[from.v].y + 11);
  if (from.p !== undefined) return (G.viewer === from.p && handVisible() ? elCenter($('#hand')) : null) || elCenter(document.querySelector(`[data-pcard="${from.p}"]`));
  return null;
}
function flyCards() {
  const list = flights; flights = [];
  if (!list.length || reduceMotion() || document.hidden || $('#game').hidden || prefs.speed === 'fast' && list.length > 12) return;
  let i = 0;
  const wait = $('#diceRoll').hidden ? 0 : 750; // let the dice land first
  for (const e of list) {
    const a = flyStart(e.from), end = flyEnd(e.to.p, e.r);
    if (!a || !end.at) continue;
    const secret = e.from.p !== undefined && !e.trade && !(handVisible() && (G.viewer === e.from.p || G.viewer === e.to.p));
    for (let k = 0; k < Math.min(e.n, 3); k++, i++) {
      const el = document.createElement('div');
      el.className = 'fly';
      el.innerHTML = secret ? CARD_BACK : resBadge(e.r, 26);
      document.body.appendChild(el);
      const dx = end.at.x - a.x, dy = end.at.y - a.y;
      const lift = Math.min(90, 30 + Math.hypot(dx, dy) * 0.15);
      const anim = el.animate([
        { transform: `translate(${a.x - 13}px, ${a.y - 13}px) scale(.6)`, opacity: 0 },
        { transform: `translate(${a.x - 13 + dx * 0.5}px, ${a.y - 13 + dy * 0.5 - lift}px) scale(1.15)`, opacity: 1, offset: 0.5 },
        { transform: `translate(${end.at.x - 13}px, ${end.at.y - 13}px) scale(.85)`, opacity: 1 },
      ], { duration: 750, delay: wait + i * 90, easing: 'cubic-bezier(.4,.1,.3,1)', fill: 'backwards' });
      const done = setTimeout(() => el.remove(), wait + i * 90 + 1500); // backstop if the tab is put away mid-flight
      anim.onfinish = () => { clearTimeout(done); el.remove(); if (end.el) { end.el.classList.remove('caught'); void end.el.offsetWidth; end.el.classList.add('caught'); } };
    }
  }
}
/* ================= Newsflash at the start of a round ================= */
function newsflash() {
  const st = G.st;
  if (!st.round || st.round <= (G.lastRound || 0)) return;
  G.lastRound = st.round;
  const h = E.headline(st);
  if (!h) return;
  const el = $('#newsflash');
  el.innerHTML = `<div class="paper"><div class="paper-mast">The Providence Evening Bulletin · Round ${st.round}</div>
    <div class="paper-head">${esc(h.title)}</div><div class="paper-text">${esc(h.copies ? 'Nothing unusual this round.' : h.text)}</div></div>`;
  el.hidden = false;
  el.classList.remove('go'); void el.offsetWidth; el.classList.add('go');
  clearTimeout(el._t);
  el._t = setTimeout(() => { el.hidden = true; }, h.copies ? 1800 : 4200);
}

/* ================= Pass screen ================= */
function showPass(w, reason, onReady) {
  const pl = G.st.players[w];
  const el = $('#pass');
  G.viewer = null; renderDock(); renderPlayers();
  el.innerHTML = `<div class="pass-card" style="--pc:${pl.color}">
    <svg viewBox="-20 -20 40 40" width="64" height="64" aria-hidden="true">${tenementSVG(0, 0, pl.color, 1.4)}</svg>
    <p class="pass-reason">${esc(reason)}</p>
    <h2>Pass to ${esc(pl.name)}</h2>
    <p>Everyone else, look away. Hands are hidden.</p>
    <button class="btn primary big" id="passReady">I'm ${esc(pl.name)}, tap when ready</button>
  </div>`;
  el.hidden = false;
  const btn = $('#passReady');
  btn.focus();
  btn.addEventListener('click', () => { el.hidden = true; onReady(); }, { once: true });
}

/* ================= Sheets ================= */
let sheetClose = null;
function openSheet(title, html, { dismiss = true, onClose = null, wide = false } = {}) {
  const d = $('#sheet');
  $('#sheetTitle').textContent = title;
  $('#sheetBody').innerHTML = html;
  $('#sheetClose').hidden = !dismiss;
  d.dataset.dismiss = dismiss ? '1' : '0';
  d.classList.toggle('wide', wide);
  sheetClose = onClose;
  if (!d.open) d.showModal();
  d.scrollTop = 0; $('#sheetBody').scrollTop = 0;
  return $('#sheetBody');
}
function closeSheet() {
  const d = $('#sheet');
  if (d.open) d.close();
}

function playableFavors() {
  const st = G.st, p = G.viewer;
  if (p === null) return [];
  return st.players[p].favors.map((f, i) => ({ ...f, i })).filter((f) => E.canPlayFavor(st, p, f.i));
}

/* ---- Build ---- */
function openBuild() {
  const st = G.st, p = G.viewer, pl = st.players[p];
  const rows = [
    ['sidewalk', E.legalSidewalks(st, p).length && E.count(st, p, 'sidewalk') < E.LIMITS.sidewalk, 'No open edge next to your Sidewalks', `${E.LIMITS.sidewalk - E.count(st, p, 'sidewalk')} left. Connects your buildings.`],
    ['tenement', E.legalTenements(st, p).length && E.count(st, p, 'tenement') < E.LIMITS.tenement, E.count(st, p, 'tenement') >= E.LIMITS.tenement ? 'All 5 are built' : 'Needs an open corner on your Sidewalk', '1 point.'],
    ['neighborhood', E.legalNeighborhoods(st, p).length && E.count(st, p, 'neighborhood') < E.LIMITS.neighborhood, 'Upgrade needs one of your Tenements', '2 points. Upgrades a Tenement.'],
    ['favor', st.favorDeck.length, 'The deck is empty', `${st.favorDeck.length} left in the deck.`],
    ['protection', E.legalProtection(st, p).length, E.protectionOf(st, p) ? 'You already protect a space' : 'Needs a space with your building', 'No Hits on that space for 3 rounds.'],
    !st.options.noHideouts && ['hideout', E.legalHideouts(st, p).length, E.count(st, p, 'hideout') >= 2 ? 'Two per player' : 'Needs a building without one', 'Pays on 3, 6, 8, 11. Raided on others\' 5, 9.'],
  ];
  const body = openSheet('Build', `<ul class="build-list">${rows.filter(Boolean).map(([k, legal, why, note]) => {
    const c = E.cost(st, k);
    const afford = E.hasAll(pl.hand, c);
    const surcharge = Object.keys(c).some((r) => c[r] !== (E.COSTS[k][r] || 0));
    const ok = afford && legal;
    return `<li><button class="build-row${ok ? ' can' : ''}" data-build="${k}" ${ok ? '' : 'disabled'}>
      <span class="br-name">${E.BUILD_NAME[k]}</span>
      <span class="br-cost">${costChips(c, pl.hand)}</span>
      <span class="br-note">${!legal ? why : !afford ? 'Short of the cards marked !' : note}${surcharge ? ' <em>Headline surcharge.</em>' : ''}</span>
    </button></li>`;
  }).join('')}</ul>`);
  body.onclick = (e) => {
    const b = e.target.closest('[data-build]');
    if (!b) return;
    closeSheet();
    const k = b.dataset.build;
    const label = E.BUILD_NAME[k];
    if (k === 'favor') { doAct({ type: 'build', kind: 'favor' }); return; }
    if (k === 'sidewalk') startPlacement({ kind: 'edge', ids: E.legalSidewalks(st, p), text: 'Build a Sidewalk where?', onConfirm: (id) => doAct({ type: 'build', kind: k, edge: id }) });
    if (k === 'tenement') startPlacement({ kind: 'vertex', ids: E.legalTenements(st, p), text: 'Build a Tenement where?', onConfirm: (id) => doAct({ type: 'build', kind: k, vertex: id }) });
    if (k === 'neighborhood') startPlacement({ kind: 'vertex', ids: E.legalNeighborhoods(st, p), text: 'Upgrade which Tenement?', onConfirm: (id) => doAct({ type: 'build', kind: k, vertex: id }) });
    if (k === 'hideout') startPlacement({ kind: 'vertex', ids: E.legalHideouts(st, p), text: 'Open a Hideout on which building?', onConfirm: (id) => pickExtra(k, (extra) => doAct({ type: 'build', kind: k, vertex: id, extra })) });
    if (k === 'protection') startPlacement({ kind: 'hex', ids: E.legalProtection(st, p), text: 'Protect which space?', onConfirm: (id) => doAct({ type: 'build', kind: k, hex: id }) });
    void label;
  };
}
// A cost with a card of your choice: ask which one, unless only one kind is left to give.
function pickExtra(kind, then) {
  const st = G.st, hand = st.players[G.viewer].hand, c = E.cost(st, kind);
  if (!c.any) { then(undefined); return; }
  const left = RES.filter((r) => hand[r] - (c[r] || 0) > 0);
  if (left.length <= 1) { then(left[0]); return; }
  const body = openSheet('Pay which extra card?', `<p class="sheet-note">A ${E.BUILD_NAME[kind]} takes one more card of your choice.</p>
    <div class="choice-list">${left.map((r) => `<button class="choice" data-extra="${r}">${resBadge(r, 26)}<strong>${RES_NAME[r]}</strong><span>You'd keep ${hand[r] - (c[r] || 0) - 1}</span></button>`).join('')}</div>`);
  body.onclick = (e) => { const b = e.target.closest('[data-extra]'); if (!b) return; closeSheet(); then(b.dataset.extra); };
}
// Cost as resource chips. With a hand, any resource it's short of gets a "!" and how many are missing.
function costChips(c, hand, size = 22) {
  const named = RES.reduce((s, r) => s + (c[r] || 0), 0);
  const spare = hand ? RES.reduce((s, r) => s + hand[r], 0) - named : 0;
  const chips = RES.filter((r) => c[r]).map((r) => {
    const n = c[r];
    const short = hand && hand[r] < n ? n - hand[r] : 0;
    return `<span class="cost-chip${short ? ' short' : ''}">${resBadge(r, size)}${n > 1 ? `×${n}` : ''}${short ? '<b class="lack" aria-hidden="true">!</b>' : ''}<span class="fam-visually-hidden"> ${n} ${RES_NAME[r]}${short ? `, ${short} short` : ''}</span></span>`;
  });
  if (c.any) chips.push(`<span class="cost-chip any${hand && spare < c.any ? ' short' : ''}"><span class="any-badge" style="width:${size}px;height:${size}px">?</span>${hand && spare < c.any ? '<b class="lack" aria-hidden="true">!</b>' : ''}<span class="fam-visually-hidden"> plus ${c.any} of your choice</span></span>`);
  return chips.join('');
}

/* ---- Trade ---- */
let tradeTab = 'bank';
const tradeSel = { give: null, get: null, pg: {}, pr: {} };
function openTrade(tab = tradeTab) {
  tradeTab = tab;
  const st = G.st, p = G.viewer, pl = st.players[p];
  let html = `<div class="tabs" role="tablist">
    <button role="tab" class="tab" aria-selected="${tab === 'bank'}" data-tab="bank">Bank and posts</button>
    <button role="tab" class="tab" aria-selected="${tab === 'players'}" data-tab="players">Players</button></div>`;
  if (tab === 'bank') {
    const posts = st.ports.filter((pt) => { const e = st.edges[pt.edge]; return [e.a, e.b].some((v) => st.buildings[v] && st.buildings[v].owner === p); });
    const h = E.headline(st);
    html += `<p class="sheet-note">${posts.length ? `Your trading posts: ${posts.map((pt) => `${esc(pt.name)} (${pt.type === 'any' ? '3:1' : `2:1 ${RES_NAME[pt.type]}`})`).join(', ')}.` : 'No trading posts yet: build on the coast to get better rates.'}
      ${h && (h.market || h.trade2) ? ` <strong>${esc(h.title)}:</strong> ${esc(h.text)}` : ''}</p>
    <h3 class="mini">You give</h3><div class="res-pick">${RES.map((r) => {
      const rate = E.tradeRate(st, p, r);
      return `<button class="res-btn" data-give="${r}" aria-pressed="${tradeSel.give === r}" ${pl.hand[r] >= rate ? '' : 'disabled'}>${resBadge(r, 26)}<span>${rate}:1</span><small>have ${pl.hand[r]}</small><span class="fam-visually-hidden">${RES_NAME[r]}</span></button>`;
    }).join('')}</div>
    <h3 class="mini">You get</h3><div class="res-pick">${RES.map((r) => `<button class="res-btn" data-get="${r}" aria-pressed="${tradeSel.get === r}" ${st.bank[r] && r !== tradeSel.give ? '' : 'disabled'}>${resBadge(r, 26)}<span>${E.RES_SHORT[r]}</span><span class="fam-visually-hidden">${RES_NAME[r]}</span></button>`).join('')}</div>
    <button class="btn primary wide" data-do="bank" ${tradeSel.give && tradeSel.get && tradeSel.give !== tradeSel.get ? '' : 'disabled'}>${tradeSel.give && tradeSel.get ? `Trade ${E.tradeRate(st, p, tradeSel.give)} ${RES_NAME[tradeSel.give]} for 1 ${RES_NAME[tradeSel.get]}` : 'Pick what to give and get'}</button>`;
  } else {
    const stepper = (side, r, max) => {
      const v = tradeSel[side][r] || 0;
      return `<div class="stepper"><span class="st-res">${resBadge(r, 24)}<span class="fam-visually-hidden">${RES_NAME[r]}</span></span>
        <button class="btn icon sm" data-step="${side}:${r}:-1" aria-label="One less ${RES_NAME[r]}" ${v ? '' : 'disabled'}>−</button>
        <span class="st-v">${v}</span>
        <button class="btn icon sm" data-step="${side}:${r}:1" aria-label="One more ${RES_NAME[r]}" ${v < max ? '' : 'disabled'}>+</button></div>`;
    };
    const ng = RES.reduce((s, r) => s + (tradeSel.pg[r] || 0), 0), nr = RES.reduce((s, r) => s + (tradeSel.pr[r] || 0), 0);
    html += `<div class="trade-cols"><div><h3 class="mini">You give</h3>${RES.map((r) => stepper('pg', r, pl.hand[r])).join('')}</div>
      <div><h3 class="mini">You want</h3>${RES.map((r) => stepper('pr', r, 9)).join('')}</div></div>
      <h3 class="mini">Offer it to</h3><div class="partner-row">${st.players.filter((o) => o.id !== p).map((o) => `
        <button class="btn partner" data-offer="${o.id}" style="--pc:${o.color}" ${ng && nr ? '' : 'disabled'}>${esc(o.name)}<small>${o.kind === 'bot' ? 'bot' : 'person'} · ${E.handSize(o.hand)} cards</small></button>`).join('')}</div>
      ${st.players.length > 2 ? `<button class="btn primary wide" data-offer="all" ${ng && nr ? '' : 'disabled'}>Offer it to the whole room</button>
      <p class="hint">Everyone answers in turn. If more than one says yes, you pick who gets it.</p>` : ''}`;
  }
  const body = openSheet('Trade', html);
  body.onclick = (e) => {
    const t = e.target.closest('[data-tab]'); if (t) { openTrade(t.dataset.tab); return; }
    const g = e.target.closest('[data-give]'); if (g) { tradeSel.give = g.dataset.give; if (tradeSel.get === tradeSel.give) tradeSel.get = null; openTrade('bank'); return; }
    const gt = e.target.closest('[data-get]'); if (gt) { tradeSel.get = gt.dataset.get; openTrade('bank'); return; }
    const d = e.target.closest('[data-do="bank"]');
    if (d) {
      const ok = doAct({ type: 'bankTrade', give: tradeSel.give, get: tradeSel.get });
      if (ok) { toast(`Traded for 1 ${RES_NAME[tradeSel.get]}.`); if (G.st.players[p].hand[tradeSel.give] < E.tradeRate(G.st, p, tradeSel.give)) tradeSel.give = null; openTrade('bank'); }
      return;
    }
    const s = e.target.closest('[data-step]');
    if (s) { const [side, r, dv] = s.dataset.step.split(':'); tradeSel[side][r] = Math.max(0, (tradeSel[side][r] || 0) + +dv); if (side === 'pg' && tradeSel[side][r]) tradeSel.pr[r] = 0; if (side === 'pr' && tradeSel[side][r]) tradeSel.pg[r] = 0; openTrade('players'); return; }
    const o = e.target.closest('[data-offer]');
    if (o && o.dataset.offer === 'all') {
      const give = { ...tradeSel.pg }, get = { ...tradeSel.pr };
      closeSheet();
      if (doAct({ type: 'offerTrade', give, get })) { tradeSel.pg = {}; tradeSel.pr = {}; }
    } else if (o) offerTrade(+o.dataset.offer);
  };
}
function offerTrade(other) {
  const st = G.st, p = G.viewer, o = st.players[other];
  const give = { ...tradeSel.pg }, get = { ...tradeSel.pr };
  if (o.kind === 'bot') {
    const reply = botTradeReply(st, other, { from: p, give, get });
    quip(other, reply.why);
    if (reply.yes && doAct({ type: 'playerTrade', other, give, get })) { tradeSel.pg = {}; tradeSel.pr = {}; openTrade('players'); }
    return;
  }
  // Another person: pass the device.
  closeSheet();
  const from = st.players[p];
  showPass(other, `${from.name} offers you a trade.`, () => {
    G.viewer = other; G.peek = other; renderAll();
    const can = RES.every((r) => o.hand[r] >= (get[r] || 0));
    const body = openSheet('Trade offer', `<p><strong>${esc(from.name)}</strong> gives you</p><div class="offer-line">${costChips(give)}</div>
      <p>for your</p><div class="offer-line">${costChips(get)}</div>
      ${can ? '' : '<p class="warn">You don\'t have those cards.</p>'}
      <div class="sheet-actions"><button class="btn" data-ans="no">Decline</button><button class="btn primary" data-ans="yes" ${can ? '' : 'disabled'}>Accept</button></div>`, { dismiss: false });
    body.onclick = (e) => {
      const b = e.target.closest('[data-ans]'); if (!b) return;
      closeSheet();
      const yes = b.dataset.ans === 'yes';
      G.peek = null;
      if (yes) { E.act(st, { type: 'playerTrade', other, give, get }); tradeSel.pg = {}; tradeSel.pr = {}; save(); }
      showPass(p, `${o.name} ${yes ? 'accepted' : 'declined'} your trade.`, () => { G.viewer = p; renderAll(); toast(yes ? `${o.name} accepted.` : `${o.name} declined.`); advance(); });
    };
  });
}

/* ---- Favors ---- */
function openFavors() {
  const st = G.st, p = G.viewer, pl = st.players[p];
  const groups = {};
  pl.favors.forEach((f, i) => { (groups[f.type] = groups[f.type] || []).push(i); });
  const types = Object.keys(groups);
  const html = types.length ? `<ul class="favor-list">${types.map((t) => {
    const F = E.FAVORS[t];
    const can = groups[t].some((i) => E.canPlayFavor(st, p, i));
    const why = t === 'dirt' ? 'Hidden point. Stays in your hand.' : pl.playedFavor ? 'You already played a Favor this turn.' : !can ? 'Bought this turn: play it next turn.' : '';
    return `<li class="favor-card fav-${t}"><div><strong>${F.name}</strong>${groups[t].length > 1 ? ` ×${groups[t].length}` : ''}<p>${F.text}</p>${why ? `<p class="hint">${why}</p>` : ''}</div>
      ${t !== 'dirt' ? `<button class="btn primary" data-play="${t}" ${can ? '' : 'disabled'}>Play</button>` : ''}</li>`;
  }).join('')}</ul>` : '<p>No Favors yet. Buy one under <strong>Build</strong> for Mob Ties + Political Power + Police Influence.</p>';
  const body = openSheet('Favors', html);
  body.onclick = (e) => {
    const b = e.target.closest('[data-play]'); if (!b) return;
    const t = b.dataset.play;
    if (t === 'hit') return openHit();
    if (t === 'roadwork') { closeSheet(); doAct({ type: 'playFavor', card: 'roadwork' }); return; }
    if (t === 'noshow') return openNoShow();
    if (t === 'shakedown') return openShakedown();
  };
}
function openHit() {
  const st = G.st;
  const body = openSheet('Call in a Hit', `<div class="choice-list">
    <button class="choice" data-hit="rat"><strong>Hit on The Rat</strong><span>Move The Rat to any other space and steal 1 card there.</span></button>
    <button class="choice" data-hit="space" ${E.legalHitSpaces(st).length ? '' : 'disabled'}><strong>Hit a space</strong><span>It produces nothing until the start of your second turn after this one. Steal 1 card from a player there. Protected spaces can't be Hit.</span></button>
  </div>`);
  body.onclick = (e) => {
    const b = e.target.closest('[data-hit]'); if (!b) return;
    closeSheet();
    if (b.dataset.hit === 'rat') ratPlacement('hitRat');
    else {
      startPlacement({ kind: 'hex', ids: E.legalHitSpaces(st), text: 'Hit which space?',
        onConfirm: (hex) => chooseVictim(hex, 'hitSpace', (victim) => doAct({ type: 'playFavor', card: 'hit', mode: 'space', hex, victim })) });
    }
  };
}
function ratPlacement(via) {
  const st = G.st;
  startPlacement({ kind: 'hex', ids: E.legalRatSpaces(st), cancel: via !== 'rat7',
    text: via === 'rat7' ? 'You rolled a 7: move The Rat to a different space.' : 'Hit on The Rat: move it where?',
    onConfirm: (hex) => chooseVictim(hex, via, (victim) => doAct(via === 'rat7' ? { type: 'moveRat', hex, victim } : { type: 'playFavor', card: 'hit', mode: 'rat', hex, victim })) });
}
function chooseVictim(hex, via, done) {
  const st = G.st;
  const t = E.stealTargets(st, G.viewer, hex, via === 'hitSpace' ? 'hitSpace' : via);
  if (t.length <= 1) { done(t[0]); return; }
  const body = openSheet('Steal from whom?', `<div class="choice-list">${t.map((i) => `<button class="choice" data-victim="${i}" style="--pc:${st.players[i].color}"><strong>${esc(st.players[i].name)}</strong><span>${plural(E.handSize(st.players[i].hand), 'card')}, ${E.publicVP(st, i)} points</span></button>`).join('')}</div>`, { dismiss: false });
  body.onclick = (e) => { const b = e.target.closest('[data-victim]'); if (!b) return; closeSheet(); done(+b.dataset.victim); };
}
function pickResources(title, n, note, done, { cancel = true, bank = true } = {}) {
  const st = G.st;
  const sel = {};
  const draw = () => {
    const total = RES.reduce((s, r) => s + (sel[r] || 0), 0);
    const body = openSheet(title, `<p class="sheet-note">${note}</p>${RES.map((r) => `<div class="stepper"><span class="st-res">${resBadge(r, 26)} ${RES_NAME[r]}</span>
      <button class="btn icon sm" data-s="${r}:-1" aria-label="One less ${RES_NAME[r]}" ${sel[r] ? '' : 'disabled'}>−</button><span class="st-v">${sel[r] || 0}</span>
      <button class="btn icon sm" data-s="${r}:1" aria-label="One more ${RES_NAME[r]}" ${total < n && (!bank || st.bank[r] > (sel[r] || 0)) ? '' : 'disabled'}>+</button></div>`).join('')}
      <button class="btn primary wide" data-ok ${total === n ? '' : 'disabled'}>Take ${n}</button>`, { dismiss: cancel });
    body.onclick = (e) => {
      const s = e.target.closest('[data-s]');
      if (s) { const [r, d] = s.dataset.s.split(':'); sel[r] = Math.max(0, (sel[r] || 0) + +d); draw(); return; }
      if (e.target.closest('[data-ok]')) { closeSheet(); const out = []; RES.forEach((r) => { for (let k = 0; k < (sel[r] || 0); k++) out.push(r); }); done(out); }
    };
  };
  draw();
}
function openNoShow() { pickResources('No-Show Job', 2, 'Take any 2 resources from the bank.', (take) => doAct({ type: 'playFavor', card: 'noshow', take })); }
function openShakedown() {
  const body = openSheet('Shakedown', `<p class="sheet-note">Name a resource. Every other player gives you all of theirs.</p>
    <div class="res-pick">${RES.map((r) => `<button class="res-btn" data-sd="${r}">${resBadge(r, 26)}<span>${E.RES_SHORT[r]}</span><span class="fam-visually-hidden">${RES_NAME[r]}</span></button>`).join('')}</div>`);
  body.onclick = (e) => { const b = e.target.closest('[data-sd]'); if (!b) return; closeSheet(); doAct({ type: 'playFavor', card: 'shakedown', res: b.dataset.sd }); };
}

/* ---- Discard and grant ---- */
function openDiscard(p) {
  const st = G.st, pl = st.players[p];
  const owe = st.pending.owed[p];
  const sel = {};
  const draw = () => {
    const total = RES.reduce((s, r) => s + (sel[r] || 0), 0);
    const body = openSheet('A 7! Discard', `<p class="sheet-note">${esc(pl.name)}, you hold ${E.handSize(pl.hand)} cards. Discard ${owe}${total ? ` (${owe - total} more)` : ''}.</p>
      ${RES.map((r) => `<div class="stepper"><span class="st-res">${resBadge(r, 26)} ${RES_NAME[r]} <small>(${pl.hand[r]})</small></span>
      <button class="btn icon sm" data-s="${r}:-1" aria-label="Keep one more ${RES_NAME[r]}" ${sel[r] ? '' : 'disabled'}>−</button><span class="st-v">${sel[r] || 0}</span>
      <button class="btn icon sm" data-s="${r}:1" aria-label="Discard one more ${RES_NAME[r]}" ${total < owe && pl.hand[r] > (sel[r] || 0) ? '' : 'disabled'}>+</button></div>`).join('')}
      <button class="btn primary wide" data-ok ${total === owe ? '' : 'disabled'}>Discard ${owe}</button>`, { dismiss: false });
    body.onclick = (e) => {
      const s = e.target.closest('[data-s]');
      if (s) { const [r, d] = s.dataset.s.split(':'); sel[r] = Math.max(0, (sel[r] || 0) + +d); draw(); return; }
      if (e.target.closest('[data-ok]')) { closeSheet(); doAct({ type: 'discard', player: p, cards: { ...sel } }); }
    };
  };
  draw();
}
function openGrant(p) {
  const st = G.st;
  const body = openSheet('Neighborhood grant', `<p class="sheet-note">${esc(st.players[p].name)}, you're tied for the fewest points. Take 1 resource of your choice.</p>
    <div class="res-pick">${RES.map((r) => `<button class="res-btn" data-gr="${r}" ${st.bank[r] ? '' : 'disabled'}>${resBadge(r, 26)}<span>${E.RES_SHORT[r]}</span><span class="fam-visually-hidden">${RES_NAME[r]}</span></button>`).join('')}</div>`, { dismiss: false });
  body.onclick = (e) => { const b = e.target.closest('[data-gr]'); if (!b) return; closeSheet(); doAct({ type: 'grant', player: p, res: b.dataset.gr }); };
}

/* ---- Results, headline, menu, guide, log ---- */
function showResults() {
  const st = G.st;
  const order = st.players.map((p, i) => i).sort((a, b) => E.totalVP(st, b) - E.totalVP(st, a));
  const body = openSheet('Game over', `<div class="winner" style="--pc:${st.players[st.winner].color}">
      <p class="win-kicker">Providence belongs to</p><p class="win-name">${esc(st.players[st.winner].name)}</p></div>
    <table class="results"><thead><tr><th>Player</th><th>Points</th><th>Dirt</th></tr></thead><tbody>
    ${order.map((i) => `<tr><td><span class="pdot" style="--pc:${st.players[i].color}"></span>${esc(st.players[i].name)}</td><td>${E.totalVP(st, i)}</td><td>${E.dirtCount(st, i)}</td></tr>`).join('')}
    </tbody></table><p class="sheet-note">${plural(st.round, "round")}.</p>
    <div class="sheet-actions"><button class="btn" data-r="home">Title screen</button><button class="btn primary" data-r="new">New game</button></div>`);
  body.onclick = (e) => {
    const b = e.target.closest('[data-r]'); if (!b) return;
    closeSheet(); store.remove(SAVE_KEY);
    if (b.dataset.r === 'new') renderNewGame($('#newForm').dataset.mode || 'solo'); else renderHome();
  };
}
function openHeadline() {
  const st = G.st, h = E.headline(st);
  if (st.phase !== 'setup' && !h) { openSheet(`Round ${st.round}`, '<p>Headlines are off in this game: every round is an ordinary day.</p>'); return; }
  openSheet(st.phase === 'setup' ? 'Setup' : `Round ${st.round} Headline`, st.phase === 'setup'
    ? '<p>Everyone places two Tenements and two Sidewalks in snake order. The first Headline is drawn when the first round starts.</p>'
    : `<div class="paper static"><div class="paper-mast">The Providence Evening Bulletin</div><div class="paper-head">${esc(h.title)}</div><div class="paper-text">${esc(h.text)}</div></div>
      <p class="sheet-note">${st.headlineDeck.length} Headlines left before the deck is reshuffled.</p>`);
}
function openMenu() {
  const body = openSheet('Menu', `<div class="choice-list">
    <button class="choice" data-m="guide"><strong>How to play</strong><span>The full rules guide.</span></button>
    <button class="choice" data-m="log"><strong>Game log</strong><span>Everything that's happened.</span></button>
    <button class="choice" data-m="speed"><strong>Bot speed: ${SPEED_NAME[prefs.speed] || 'Normal'}</strong><span>Tap to switch: Slow, Normal, Fast.</span></button>
    <button class="choice" data-m="home"><strong>Save and go to the title screen</strong><span>Your game is saved after every move.</span></button>
    <button class="choice" data-m="new"><strong>Start a new game</strong><span>Ends this one.</span></button>
  </div>`);
  body.onclick = (e) => {
    const b = e.target.closest('[data-m]'); if (!b) return;
    const m = b.dataset.m;
    if (m === 'guide') openGuide();
    else if (m === 'log') openSheet('Game log', `<ol class="log-full">${G.st.log.slice().reverse().map((l) => `<li${l.p !== null ? ` style="--pc:${G.st.players[l.p].color}" class="has-p"` : ''}>${esc(l.text)}</li>`).join('')}</ol>`);
    else if (m === 'speed') { prefs.speed = { slow: 'normal', normal: 'fast', fast: 'slow' }[prefs.speed] || 'normal'; store.set(PREFS_KEY, prefs); openMenu(); }
    else if (m === 'home') { closeSheet(); leaveGame(); renderHome(); }
    else if (m === 'new') {
      const body2 = openSheet('Start a new game?', '<p>This game will be lost.</p><div class="sheet-actions"><button class="btn" data-n="no">Keep playing</button><button class="btn primary" data-n="yes">New game</button></div>');
      body2.onclick = (ev) => { const x = ev.target.closest('[data-n]'); if (!x) return; closeSheet(); if (x.dataset.n === 'yes') { leaveGame(); store.remove(SAVE_KEY); renderNewGame(); } };
    }
  };
}
function openGuide() { openSheet('How to play Providence', `<div class="guide">${guideHTML()}</div>`, { wide: true }); }
function leaveGame() { clearTimeout(botTimer); botTimer = null; place = null; $('#prompt').hidden = true; $('#pass').hidden = true; $('#tutor').hidden = true; save(); }

/* ================= Ronnie the Rat's tutorial ================= */
// Tips fire once each, the first time their moment comes up. The game waits while Ronnie talks.
function tutorCheck() {
  if (!G || !G.tut || G.tut.off) return false;
  if (!$('#tutor').hidden) return true;
  const st = G.st;
  const ctx = { st, me: G.st.players.findIndex((p) => p.kind === 'human'), waiting: waiting(), E };
  const tip = TIPS.find((t) => !G.tut.seen.includes(t.id) && t.when(ctx));
  if (!tip) return false;
  G.tut.seen.push(tip.id);
  save();
  showTutor(tip);
  return true;
}
function showTutor(tip) {
  const el = $('#tutor');
  const last = tip.id === 'end';
  el.innerHTML = `<div class="tutor-card">
    <div class="tutor-face">${ronnieSVG(84)}</div>
    <div class="tutor-talk"><p class="tutor-name">Ronnie the Rat</p>
      <p class="tutor-text">${tip.text}</p>
      <div class="tutor-btns">${last ? '' : '<button class="btn quiet" type="button" data-tutor="skip">Skip the tutorial</button>'}
      <button class="btn primary" type="button" data-tutor="ok">${esc(tip.ok || 'Got it')}</button></div></div></div>`;
  el.classList.toggle('top', tip.at === 'top');
  el.hidden = false;
  clearTimeout(botTimer); botTimer = null;
  el.querySelector('[data-tutor="ok"]').focus();
}
function onTutorClick(e) {
  const b = e.target.closest('[data-tutor]'); if (!b) return;
  $('#tutor').hidden = true;
  if (b.dataset.tutor === 'skip') { G.tut.off = true; save(); toast('Ronnie slinks off. You\'re on your own, kid.'); }
  // Another tip may be due right away; otherwise the game carries on.
  if (!tutorCheck()) advance();
}

/* ================= Toast ================= */
function toast(msg, ms = 2600) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(t._t);
  t._t = setTimeout(() => t.classList.remove('show'), ms);
}

/* ================= Wiring ================= */
function wire() {
  $('#newBtn').addEventListener('click', () => renderNewGame('solo'));
  $('#continueBtn').addEventListener('click', () => {
    const s = store.get(SAVE_KEY, null);
    if (!s) return renderHome();
    G = { st: s.st, mem: s.st.players.map(() => ({})), viewer: humans2(s.st) > 1 ? null : s.st.players.findIndex((p) => p.kind === 'human'), lastRound: s.st.round, tut: s.tut || null, seenRolls: s.st.stats.rolls };
    enterGame();
  });
  $('#guideBtn').addEventListener('click', openGuide);
  $('#tutorialBtn').addEventListener('click', () => {
    const s = store.get(SAVE_KEY, null);
    if (s && s.st && s.st.phase !== 'over' && !s.tut) {
      const body = openSheet('Start Ronnie\'s tutorial?', '<p>Your saved game will be lost.</p><div class="sheet-actions"><button class="btn" data-t="no">Keep my game</button><button class="btn primary" data-t="yes">Start the tutorial</button></div>');
      body.onclick = (e) => { const b = e.target.closest('[data-t]'); if (!b) return; closeSheet(); if (b.dataset.t === 'yes') startTutorial(); };
    } else startTutorial();
  });
  for (const b of document.querySelectorAll('[data-level]')) b.addEventListener('click', () => { prefs.level = b.dataset.level; renderNewGame($('#newForm').dataset.mode); });
  for (const b of document.querySelectorAll('[data-rule]')) b.addEventListener('click', () => { prefs[b.dataset.rule] = b.dataset.on === '1'; renderNewGame($('#newForm').dataset.mode); });
  $('#players').addEventListener('click', (e) => { const b = e.target.closest('[data-pcard]'); if (b && G) openPlayerCard(+b.dataset.pcard); });
  $('#costCard').addEventListener('click', (e) => { if (!e.target.closest('[data-cc]')) return; prefs.costOpen = !costOpen(); store.set(PREFS_KEY, prefs); renderCostCard(); });
  $('#tutor').addEventListener('click', onTutorClick);
  for (const b of document.querySelectorAll('[data-pick-mode]')) b.addEventListener('click', () => renderNewGame(b.dataset.pickMode));
  for (const b of document.querySelectorAll('[data-bots]')) b.addEventListener('click', () => { prefs.bots = +b.dataset.bots; renderNewGame('solo'); });
  $('#newForm').addEventListener('submit', startFromForm);
  $('#newBack').addEventListener('click', renderHome);
  $('#menuBtn').addEventListener('click', openMenu);
  $('#headlineBtn').addEventListener('click', openHeadline);
  $('#logBtn').addEventListener('click', () => openSheet('Game log', `<ol class="log-full">${G.st.log.slice().reverse().map((l) => `<li${l.p !== null ? ` style="--pc:${G.st.players[l.p].color}" class="has-p"` : ''}>${esc(l.text)}</li>`).join('')}</ol>`));
  $('#prompt').addEventListener('click', onPromptClick);
  $('#newsflash').addEventListener('click', () => { $('#newsflash').hidden = true; });
  $('#actions').addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]'); if (!b || !G) return;
    const a = b.dataset.act;
    if (place) endPlacement();
    if (a === 'roll') doAct({ type: 'roll' });
    else if (a === 'end') doAct({ type: 'endTurn' });
    else if (a === 'build') openBuild();
    else if (a === 'trade') { tradeSel.give = null; tradeSel.get = null; tradeSel.pg = {}; tradeSel.pr = {}; openTrade(); }
    else if (a === 'favors') openFavors();
    else if (a === 'results') showResults();
  });
  const sheet = $('#sheet');
  $('#sheetClose').addEventListener('click', closeSheet);
  sheet.addEventListener('cancel', (e) => { if (sheet.dataset.dismiss === '0') e.preventDefault(); });
  sheet.addEventListener('click', (e) => { if (e.target === sheet && sheet.dataset.dismiss === '1') closeSheet(); });
  sheet.addEventListener('close', () => { const f = sheetClose; sheetClose = null; if (f) f(); if (G && !$('#game').hidden) { renderDock(); advance(); } });
  setupBoardInput();
}
const humans2 = (st) => st.players.filter((p) => p.kind === 'human').length;

wire();
renderHome();

if ('serviceWorker' in navigator && (location.protocol === 'https:' || /[?&]sw\b/.test(location.search))) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

// Test hook: only with ?debug in the address.
if (/[?&]debug\b/.test(location.search)) window.__prov = { get G() { return G; }, E, renderAll, advance, after };
