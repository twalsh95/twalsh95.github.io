// UI shell. Talks to the game core only through game.init / game.reduce / game.view.
import { createGame } from './core/game.js';
import { computerCommand } from './core/ai.js';
import { completeSheet, validateSheet, autoFill, extendSrd, ROLES } from './core/characters.js';
import { derive, fmt, mod } from './core/rules.js';
import { cryptoDie, randomSeed, dailySeed } from './core/rng.js';
import { Store, LocalStorageAdapter } from './core/storage.js';
import { unlockWithPasskey, mergePacks } from './core/packs.js';
import { reachable } from './core/combat.js';
import { shortName } from './core/text.js';
import { sceneSVG, campaignMapSVG, d20SVG } from './ui/art.js';
import { ambientStart, ambientStop, ambientVolume, speak, stopSpeaking } from './ui/audio.js';
import { buildAiContext, allowedFromView, validateAiAnswer, validateFlavor } from './core/interp.js';
import { pickInterpreter, interpreterForTest, migrateCreds, PROVIDERS } from './ui/ai-client.js';

const store = new Store(new LocalStorageAdapter('family:brother:the-table'));
const $app = document.getElementById('app');
const DEFAULT_SETTINGS = { beginner: true, chaos: 'balanced', decision: 'vote', leaderSeat: 's1', speed: 'normal', pauseComputer: false, tts: false, ambient: false, volume: 0.3, debug: false, theme: 'auto', showSeed: true, ai: false, aiFlavor: true };
const SRD_CREDIT = 'This work includes material from the System Reference Document 5.2 ("SRD 5.2") by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2 is licensed under CC BY 4.0.';

const APP = {
  base: null, catalog: null, game: null, settings: { ...DEFAULT_SETTINGS }, packIndex: { packs: [] }, packs: [],
  screen: 'home', S: null, initOpts: null, cmdLog: [], lastSaveTick: -1, overlay: null, renderedLog: 0, logLimit: 80,
  setup: null, roster: { cls: '', role: '', level: 1 }, combatUI: { target: null, menu: null }, timer: null, holdComputer: false,
  tray: { sides: 20, count: 1, mod: 0, mode: null, history: [], last: null, tracker: { hp: 10, hpMax: 10, luck: 2, luckMax: 2, insp: 3, inspMax: 3, slots: [0, 0, 0], slotsMax: [2, 0, 0] } },
  replaySeen: [], unmatched: [], turnMarks: {}, deferMark: {}, hudChar: null, scrollTop: false,
  aiCreds: migrateCreds(null), aiBusy: null, flavorAsked: null, boardZoom: 'fit', boardCursor: null, boardFocus: false
};

// ---------- tiny DOM helper ----------
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'style') el.style.cssText = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(Infinity)) if (c != null && c !== false) el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return el;
}
const btn = (label, onclick, cls = '', extra = {}) => h('button', { class: cls, onclick, type: 'button', ...extra }, label);
const seg = (value, options, onpick, label) => h('div', { class: 'seg', role: 'group', 'aria-label': label }, options.map(([v, l]) => h('button', { type: 'button', 'aria-pressed': String(v === value), onclick: () => onpick(v) }, l)));
function toast(msg, ms = 2600) { const t = h('div', { class: 'toast', role: 'status' }, msg); document.body.append(t); setTimeout(() => t.remove(), ms); }
const whatsThis = (key, extra = '') => APP.settings.beginner ? h('button', { class: 'what ghost', type: 'button', 'aria-label': 'What is this?', onclick: (e) => { e.stopPropagation(); toast((APP.base.common.explain[key] || key) + (extra ? ' ' + extra : ''), 6000); } }, '?') : null;
const skillName = (k) => APP.base.srd.skillNames[k] || k;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// ---------- data ----------
async function fetchJSON(url) { const r = await fetch(url, { cache: 'no-cache' }); if (!r.ok) throw new Error(url + ' ' + r.status); return r.json(); }

async function boot() {
  try {
    const [srd, common, roster, index] = await Promise.all(['data/srd.json', 'data/common.json', 'data/roster.json', 'campaigns/index.json'].map(fetchJSON));
    const campaigns = {};
    for (const c of index.campaigns) campaigns[c.id] = await fetchJSON('campaigns/' + c.file);
    APP.base = { srd, common, roster, campaigns };
    APP.packIndex = await fetchJSON('packs/index.json').catch(() => ({ packs: [] }));
    Object.assign(APP.settings, (await store.load('settings')) || {});
    APP.replaySeen = (await store.load('replaySeen')) || [];
    APP.unmatched = (await store.load('unmatched')) || [];
    APP.aiCreds = migrateCreds(await store.load('secret:ai'));
    const tray = await store.load('tray'); if (tray) APP.tray = { ...APP.tray, ...tray, history: [] };
    applyTheme();
    await rebuildCatalog();
    render();
  } catch (e) {
    $app.replaceChildren(h('main', { id: 'main' }, h('h1', {}, 'Something went wrong'), h('p', {}, 'The game files could not be loaded. If you opened this file directly, serve the folder with a local web server instead.'), h('pre', { class: 'small' }, String(e.message || e))));
  }
}

async function rebuildCatalog() {
  APP.packs = await store.packs();
  const srd = APP.packs.reduce((s, p) => extendSrd(s, p.content.rules), APP.base.srd);
  const templates = APP.base.roster.characters.map((c) => ({ ...c, template: true }));
  const merged = mergePacks({ sheets: templates, companions: [], presets: APP.base.roster.presets }, APP.packs);
  const saved = (await store.sheets()).map((s) => ({ ...s, template: false }));
  APP.catalog = {
    srd, templates: merged.sheets.map((s) => completeSheet(s, srd)), saved: saved.map((s) => completeSheet(s, srd)),
    companions: merged.companions, hooks: merged.hooks, presets: merged.presets
  };
  APP.game = createGame({ srd, common: APP.base.common, campaigns: APP.base.campaigns, companions: merged.companions });
}
const allSheets = () => [...APP.catalog.templates, ...APP.catalog.saved];
const sheetById = (id) => allSheets().find((s) => s.id === id);

function applyTheme() { if (APP.settings.theme === 'auto') document.documentElement.removeAttribute('data-theme'); else document.documentElement.setAttribute('data-theme', APP.settings.theme); }
async function saveSettings() { await store.save('settings', 'settings', APP.settings); applyTheme(); }

// ---------- routing ----------
function go(screen) { APP.screen = screen; APP.overlay = null; render(); window.scrollTo(0, 0); }
function render() {
  const s = APP.screen;
  const screens = { home: homeScreen, setup: setupScreen, roster: rosterScreen, editor: editorScreen, settings: settingsScreen, about: aboutScreen, game: gameScreen };
  const idea = document.getElementById('idea'); const keep = idea ? { value: idea.value, focus: document.activeElement === idea } : null;
  APP.boardFocus = !!document.activeElement?.classList?.contains('board-wrap');
  const main = h('main', { id: 'main' }, (screens[s] || homeScreen)());
  const nodes = [main];
  if (APP.overlay) nodes.push(APP.overlay());
  $app.replaceChildren(...nodes);
  $app.classList.toggle('wide', s === 'game');
  const idea2 = document.getElementById('idea'); if (idea2 && keep) { idea2.value = keep.value; if (keep.focus) idea2.focus(); }
  if (APP.boardFocus) document.querySelector('.board-wrap[tabindex]')?.focus({ preventScroll: true });
  if (s === 'game') afterGameRender();
  else clearTimeout(APP.timer);
}
const backBar = (title, to = 'home') => h('div', { class: 'topbar' }, btn('← Back', () => go(to), 'ghost'), h('div', { class: 'title grow' }, title));

// ---------- home ----------
function homeScreen() {
  return [
    h('a', { class: 'home-link', href: '../', 'aria-label': 'Back to your studio' }, '←'),
    h('div', { class: 'hero' }, h('span', { html: d20SVG() }), h('h1', {}, 'The Table'), h('p', { class: 'muted' }, 'A scripted Dungeon Master, a party of up to four, and a lot of dice.')),
    h('div', { class: 'menu' },
      APP.hasAuto ? btn('▶  Continue', loadAutosave, 'primary') : null,
      btn('⚔  New game', () => { APP.setup = defaultSetup(); go('setup'); }, APP.hasAuto ? '' : 'primary'),
      btn('🧾  Characters', () => go('roster')),
      btn('🎲  Dice tray', () => openTray()),
      btn('⚙  Settings', () => go('settings')),
      btn('ℹ  About and credits', () => go('about'))),
    h('p', { class: 'small muted center', style: 'margin-top:24px' }, APP.settings.ai ? 'Smarter DM is on: the actions you type are sent to an AI to read. No tracking.' : 'Kept on this device, and in your account when you are signed in on your studio page. No tracking.')
  ];
}
store.loadGame('auto').then((g) => { APP.hasAuto = !!g; if (APP.screen === 'home' && APP.base) render(); }).catch(() => {});

// ---------- party setup ----------
function defaultSetup() {
  const camp = APP.base.campaigns.hollowtooth;
  const ids = camp.defaultParty;
  return {
    campaignId: 'hollowtooth', seed: randomSeed(), chaos: APP.settings.chaos, decision: APP.settings.decision, remix: false,
    seats: [0, 1, 2, 3].map((i) => ({ charId: ids[i] || '', controller: i === 0 ? 'human' : 'computer', playerName: '' }))
  };
}
function setupScreen() {
  const st = APP.setup;
  const camps = Object.values(APP.base.campaigns);
  const camp = APP.base.campaigns[st.campaignId];
  const opts = allSheets();
  const humans = st.seats.filter((s) => s.charId && s.controller === 'human').length;
  const fill = (rand) => {
    const chosen = st.seats.map((s) => s.charId).filter(Boolean).map(sheetById);
    const want = Math.max(st.seats.filter((s) => s.charId).length, rand ? 4 : 4);
    const pool = APP.catalog.templates.filter((s) => !s.pack || true);
    const rng = { pick: (a) => a[cryptoDie(a.length) - 1] };
    const party = autoFill(rand ? [] : chosen, pool, want, rand ? rng : rng);
    st.seats.forEach((s, i) => { s.charId = party[i]?.id || ''; });
    render();
  };
  return [
    backBar('New game'),
    h('h2', {}, 'Campaign'),
    h('select', { 'aria-label': 'Campaign', onchange: (e) => { st.campaignId = e.target.value; render(); } }, camps.map((c) => h('option', { value: c.id, selected: c.id === st.campaignId }, c.title + (c.status === 'outline' ? ' (coming soon)' : '')))),
    h('div', { class: 'card' }, h('p', {}, camp.premise), h('p', { class: 'small muted' }, camp.tone), camp.status === 'outline' ? h('p', { class: 'small' }, 'This campaign is an outline for now. Chapters: ' + camp.chapters.map((c) => c.title).join(' · ')) : null),
    h('h2', {}, 'Party'),
    h('div', { class: 'row' }, btn('Auto-fill', () => fill(false)), btn('Random party', () => fill(true)),
      h('select', { 'aria-label': 'Preset parties', onchange: (e) => { const p = APP.catalog.presets.find((x) => x.id === e.target.value); if (p) st.seats.forEach((s, i) => { s.charId = p.members[i] || ''; }); render(); } },
        h('option', { value: '' }, 'Preset parties…'), APP.catalog.presets.map((p) => h('option', { value: p.id }, p.name)))),
    st.seats.map((seat, i) => h('div', { class: 'card tight' },
      h('div', { class: 'row' }, h('b', {}, `Seat ${i + 1}`), h('div', { class: 'grow' }),
        seg(seat.controller, [['human', 'Human'], ['computer', 'Computer']], (v) => { seat.controller = v; render(); }, `Seat ${i + 1} controller`)),
      h('select', { 'aria-label': `Seat ${i + 1} character`, onchange: (e) => { seat.charId = e.target.value; render(); } },
        h('option', { value: '' }, '(empty seat)'),
        h('optgroup', { label: 'Ready-made characters' }, APP.catalog.templates.map((s) => h('option', { value: s.id, selected: s.id === seat.charId, disabled: st.seats.some((o, j) => j !== i && o.charId === s.id) }, `${s.name} (${APP.catalog.srd.species[s.species]?.name} ${APP.catalog.srd.classes[s.class]?.name}, ${s.role})`))),
        APP.catalog.saved.length ? h('optgroup', { label: 'Your saved characters' }, APP.catalog.saved.map((s) => h('option', { value: s.id, selected: s.id === seat.charId, disabled: st.seats.some((o, j) => j !== i && o.charId === s.id) }, s.name))) : null),
      seat.controller === 'human' && seat.charId ? h('input', { 'aria-label': 'Player name (for hand-offs)', placeholder: 'Player name (optional, for hand-offs)', value: seat.playerName, oninput: (e) => { seat.playerName = e.target.value; } }) : null)),
    h('p', { class: 'small muted' }, 'Empty seats are skipped. Ready-made characters are templates: the game uses a copy, so the originals never change.'),
    h('h2', {}, 'Options'),
    h('label', {}, 'Story variety (chaos dial)'),
    seg(st.chaos, [['authored', 'Authored'], ['balanced', 'Balanced'], ['surprising', 'Surprising']], (v) => { st.chaos = v; render(); }, 'Chaos dial'),
    humans >= 2 ? [h('label', {}, 'How the party decides'), h('select', { onchange: (e) => { st.decision = e.target.value; } }, [['vote', 'Vote (humans vote, computers advise)'], ['rotate', 'Rotating leader'], ['single', 'Single leader (seat 1)']].map(([v, l]) => h('option', { value: v, selected: v === st.decision }, l)))] : h('p', { class: 'small muted' }, humans === 1 ? 'Solo: you lead and decide. Computer characters will offer advice.' : 'No human seats: watch the computer party play.'),
    h('label', { for: 'seed' }, 'Seed'),
    h('div', { class: 'row' }, h('input', { id: 'seed', class: 'grow', style: 'width:auto', value: st.seed, oninput: (e) => { st.seed = e.target.value.trim(); } }), btn('New', () => { st.seed = randomSeed(); render(); }), btn('Daily', () => { st.seed = dailySeed(); render(); })),
    h('p', { class: 'small muted' }, 'Same seed + same choices = same game. Share a seed to compare runs.'),
    h('div', { style: 'margin:18px 0 30px' }, btn('Start the game', startFromSetup, 'primary block', { disabled: camp.status === 'outline' || !st.seats.some((s) => s.charId) }))
  ];
}

async function startFromSetup() {
  const st = APP.setup;
  const seats = st.seats.filter((s) => s.charId).map((s) => ({ sheet: { ...sheetById(s.charId), template: false }, controller: s.controller, playerName: s.playerName }));
  let forcedSlots = {};
  if (st.remix) {
    const last = (await store.load('lastSlots:' + st.campaignId)) || {};
    for (const [sid, def] of Object.entries(APP.base.campaigns[st.campaignId].slots || {})) {
      const others = def.variants.filter((v) => v.id !== last[sid] && !v.requires);
      if (others.length) forcedSlots[sid] = others[cryptoDie(others.length) - 1].id;
    }
  }
  const initOpts = {
    campaignId: st.campaignId, seed: st.seed || randomSeed(), seats, forcedSlots,
    settings: { chaos: st.remix ? 'surprising' : st.chaos, decision: st.decision, beginner: APP.settings.beginner, debug: APP.settings.debug, leaderSeat: 's1' },
    packHooks: APP.catalog.hooks, replaySeen: APP.replaySeen.slice(-4000)
  };
  try {
    APP.S = APP.game.init(initOpts);
  } catch (e) { toast(e.message); return; }
  APP.initOpts = initOpts; APP.cmdLog = []; APP.renderedLog = 0; APP.turnMarks = { s1: 0, s2: 0, s3: 0, s4: 0, all: 0 }; APP.lastSaveTick = APP.S.saveTick;
  autosave();
  go('game');
  if (APP.settings.ambient) ambientStart(APP.settings.volume);
}

// ---------- game ----------
function humanSeats() { return APP.S.seats.filter((s) => s.controller === 'human'); }
function activeSeat() {
  const S = APP.S;
  if (S.handoff) return S.handoff.to;
  const p = S.pending;
  const hs = humanSeats();
  if (p && hs.some((s) => s.id === p.seat)) return p.seat;
  if (S.lastHuman && hs.some((s) => s.id === S.lastHuman)) return S.lastHuman;
  return hs[0]?.id || null;
}
function seatName(seatId) { const s = APP.S.seats.find((x) => x.id === seatId); if (!s) return ''; return s.playerName || shortName(APP.S.chars[s.charId].sheet.name); }

async function dispatch(cmd) {
  if (!APP.S) return;
  let next;
  try { next = APP.game.reduce(APP.S, cmd); } catch (e) { console.error(e); toast('The DM fumbled: ' + e.message, 5000); return; }
  if (next.error) { toast(next.error); return; }
  // The story card restarts after each finished decision. While a decision is still in
  // progress (who tries it, the roll, a confirmation), keep the scene text on screen.
  if (['choose', 'vote', 'freeText', 'next', 'continue', 'endTurn', 'autoTurn'].includes(cmd.t) && cmd.seat && APP.deferMark[cmd.seat] == null) APP.deferMark[cmd.seat] = APP.S.log.length;
  APP.S = next; APP.cmdLog.push(cmd);
  if (cmd.seat && APP.deferMark[cmd.seat] != null) {
    const np = next.pending;
    const midStep = np && np.seat === cmd.seat && ['actor', 'roll', 'reroll', 'confirm'].includes(np.kind);
    if (!midStep) { if (next.log.length > APP.deferMark[cmd.seat]) APP.turnMarks[cmd.seat] = APP.deferMark[cmd.seat]; delete APP.deferMark[cmd.seat]; if (!['endTurn', 'autoTurn'].includes(cmd.t)) APP.scrollTop = true; }
  }
  if (APP.S.unmatched.length) { APP.unmatched.push(...APP.S.unmatched.filter((u) => !APP.unmatched.includes(u))); store.save('unmatched', 'unmatched', APP.unmatched.slice(-300)); }
  if (APP.S.saveTick !== APP.lastSaveTick) { APP.lastSaveTick = APP.S.saveTick; autosave(); }
  if (APP.S.status === 'done' || APP.S.pending?.kind === 'chapterEnd') rememberSeen();
  render();
}
async function autosave() {
  const S = APP.S;
  try { await store.saveGame('auto', { title: `${S.campaignId} · ch ${S.chapterIdx + 1}`, initOpts: APP.initOpts, log: APP.cmdLog, state: S }); APP.hasAuto = true; } catch (e) { toast(e.message); }
}
async function rememberSeen() {
  const keys = Object.keys(APP.S.seen);
  const set = new Set([...APP.replaySeen, ...keys]);
  APP.replaySeen = [...set].slice(-5000);
  await store.save('replaySeen', 'replaySeen', APP.replaySeen);
  if (APP.S.status === 'done') await store.save('lastSlots:' + APP.S.campaignId, 'slots', APP.S.slots);
}
async function loadAutosave() {
  const g = await store.loadGame('auto');
  if (!g?.state) { toast('No saved game.'); return; }
  try { APP.S = g.state; APP.initOpts = g.initOpts; APP.cmdLog = g.log || []; APP.lastSaveTick = APP.S.saveTick; APP.renderedLog = 0; go('game'); }
  catch (e) { toast('That save could not be loaded.'); }
}

function scheduleComputer() {
  clearTimeout(APP.timer);
  const S = APP.S;
  if (!S || APP.screen !== 'game' || S.handoff || !S.pending || ['done'].includes(S.pending.kind)) return null;
  const seat = S.seats.find((s) => s.id === S.pending.seat);
  if (!seat || seat.controller !== 'computer') return null;
  if (APP.settings.pauseComputer && !APP.holdComputer) return 'paused';
  const delay = { normal: 900, fast: 250, instant: 0 }[APP.settings.speed] ?? 900;
  APP.timer = setTimeout(runComputer, delay);
  return 'running';
}
function runComputer() {
  clearTimeout(APP.timer); APP.holdComputer = false;
  const S = APP.S; if (!S?.pending) return;
  const seatId = S.pending.seat;
  const cmd = computerCommand(APP.game.view(S, seatId), seatId);
  if (cmd) dispatch(cmd);
}

function gameScreen() {
  const S = APP.S;
  const seatId = activeSeat();
  const v = APP.game.view(S, seatId);
  if (S.handoff) return [handoffScreen(v)];
  return [
    h('div', { class: 'gamehead' },
      h('div', { class: 'topbar' },
        btn('☰', () => openMenu(), 'ghost', { 'aria-label': 'Menu' }),
        h('div', { class: 'grow' }, h('div', { class: 'title' }, v.campaign.title), h('div', { class: 'small muted' }, `Chapter ${v.chapter.n}: ${v.chapter.title}`)),
        btn(['📖', h('span', { class: 'wideonly' }, ' Journal')], () => openJournal(), 'ghost', { 'aria-label': 'Journal: the story so far' }),
        btn('🎲', () => openTray(), 'ghost', { 'aria-label': 'Dice tray' })),
      partyStrip(v)),
    h('div', { class: 'gamegrid' },
      h('div', { class: 'main' }, turnCard(v),
        v.debug ? h('details', { class: 'card small' }, h('summary', {}, 'Debug: hidden rolls and story slots'), h('pre', { style: 'white-space:pre-wrap' }, JSON.stringify(v.debug, null, 1))) : null),
      h('aside', { class: 'side' },
        h('section', { class: 'actions', id: 'actions', 'aria-label': 'What you can do' }, h('div', { class: 'inner' }, actionPanel(v))),
        hudCard(v),
        mapCard(v)))
  ];
}
const fmtHour = (h) => { const hh = Math.floor(h) % 24, mm = Math.round((h % 1) * 60); return `${((hh + 11) % 12) + 1}:${String(mm).padStart(2, '0')} ${hh < 12 ? 'am' : 'pm'}`; };

// ---- HUD for the selected character ----
function hudCard(v) {
  const mine = v.party.find((c) => c.seat === v.you) || v.party[0];
  let c = v.party.find((x) => x.id === APP.hudChar) || mine;
  const srd = APP.catalog.srd;
  const pips = (n, used) => Array.from({ length: n }, (_, k) => h('span', { class: 'pip ' + (k < n - used ? 'free' : 'used'), 'aria-hidden': 'true' }));
  const body = [];
  body.push(h('div', { class: 'row' }, h('b', { class: 'grow' }, c.name), h('span', { class: 'small muted' }, `${c.species} ${c.className} ${c.level}`)));
  body.push(h('div', { class: 'hp big' + (c.hp < c.hpMax / 3 ? ' low' : '') }, h('i', { style: `width:${Math.max(0, (100 * c.hp) / c.hpMax)}%` })));
  body.push(h('div', { class: 'row small' }, h('span', {}, `❤ ${c.hp}/${c.hpMax}${c.tempHp ? ' +' + c.tempHp : ''}`), whatsThis('hp'), h('span', {}, `🛡 AC ${c.ac}`), whatsThis('ac'), c.conditions.length ? h('span', { class: 'pill' }, c.conditions.join(', ')) : null));
  if (c.derived) {
    const d = c.derived;
    const best = Object.entries(d.skillMods).sort((a, b) => b[1] - a[1]).slice(0, 4);
    body.push(h('div', { class: 'small' }, h('span', { class: 'muted' }, 'Best at: '), best.map(([k, m]) => h('span', { class: 'pill' }, `${skillName(k)} ${fmt(m)}`))));
    body.push(h('div', { class: 'small' }, h('span', { class: 'muted' }, 'Attacks: '), d.attacks.slice(0, 2).map((a) => h('span', { class: 'pill' }, `${a.name} ${fmt(a.toHit)}`))));
    if (d.slots.length) body.push(h('div', { class: 'row small' }, h('span', { class: 'muted' }, 'Spell slots'), d.slots.map((n, i) => h('span', { class: 'row', style: 'gap:3px' }, `L${i + 1}`, pips(n, c.slotsUsed?.[i] || 0)))));
    const res = Object.entries(d.resources || {});
    if (res.length) body.push(h('div', { class: 'small' }, res.map(([k, r]) => h('span', { class: 'pill' }, `${resName(k)} ${r.max - (c.res?.[k] || 0)}/${r.max}`))));
    if (c.concentration) body.push(h('p', { class: 'small' }, `Concentrating on ${srd.spells[c.concentration]?.name || c.concentration}`, whatsThis('concentration')));
  } else body.push(h('p', { class: 'small muted' }, 'Only the player in this seat sees the full sheet.'));
  return h('section', { class: 'card tight hud', 'aria-label': 'Character' },
    h('div', { class: 'row' }, h('span', { class: 'small muted grow' }, c.id === mine.id ? 'Your character' : 'Viewing'), btn('Full sheet', () => openSheet(c.id), 'ghost small'), c.id !== mine.id ? btn('Back to mine', () => { APP.hudChar = null; render(); }, 'ghost small') : null),
    body);
}

// ---- mini-map of the current chapter: places you've been and the ways out of them ----
function chapterGraph(ch) {
  const edges = {};
  const add = (a, b) => { if (b && b !== '__end' && ch.scenes[b]) (edges[a] ||= new Set()).add(b); };
  const walk = (sid, o) => { if (!o || typeof o !== 'object') return; if (Array.isArray(o)) return o.forEach((x) => walk(sid, x)); if (typeof o.next === 'string') add(sid, o.next); if (typeof o.goto === 'string') add(sid, o.goto); for (const [k, x] of Object.entries(o)) if (k !== 'text') walk(sid, x); };
  for (const [sid, sc] of Object.entries(ch.scenes)) walk(sid, [sc.choices, sc.enter, sc.custom]);
  return edges;
}
function mapCard(v) {
  const camp = APP.base.campaigns[v.campaign.id];
  const ch = camp.chapters[v.chapter.n - 1];
  const edges = chapterGraph(ch);
  const visited = new Set(v.visited || []);
  const show = new Set([...visited].filter((s) => ch.scenes[s]));
  if (v.scene) show.add(v.scene.id);
  const frontier = new Set();
  for (const s of show) for (const n of edges[s] || []) if (!show.has(n)) frontier.add(n);
  // depth by breadth-first search from the chapter start
  const depth = { [ch.start]: 0 }; const q = [ch.start];
  while (q.length) { const s = q.shift(); for (const n of edges[s] || []) if (depth[n] == null) { depth[n] = depth[s] + 1; q.push(n); } }
  const nodes = [...show, ...frontier].filter((s) => depth[s] != null);
  const rows = {};
  for (const s of nodes) (rows[depth[s]] ||= []).push(s);
  const W = 300, rowH = 54, maxD = Math.max(0, ...nodes.map((s) => depth[s]));
  const pos = {};
  for (const [d, list] of Object.entries(rows)) list.forEach((s, i) => { pos[s] = [((i + 1) * W) / (list.length + 1), 24 + d * rowH]; });
  const H = 24 + maxD * rowH + 28;
  const lines = [], dots = [];
  for (const s of nodes) for (const n of edges[s] || []) if (pos[n] && show.has(s)) lines.push(`<line x1="${pos[s][0]}" y1="${pos[s][1]}" x2="${pos[n][0]}" y2="${pos[n][1]}" stroke="var(--line)" stroke-width="2" ${frontier.has(n) ? 'stroke-dasharray="4 4"' : ''}/>`);
  for (const s of nodes) {
    const [x, y] = pos[s]; const cur = v.scene?.id === s; const known = show.has(s);
    const title = known ? ch.scenes[s].title : '?';
    dots.push(`<g><circle cx="${x}" cy="${y}" r="${cur ? 9 : 7}" fill="${cur ? 'var(--accent)' : known ? 'var(--good)' : 'var(--panel2)'}" stroke="var(--line)"/><text x="${x}" y="${y + 21}" text-anchor="middle" font-size="11" fill="${known ? 'var(--ink)' : 'var(--muted)'}">${esc(title.length > 22 ? title.slice(0, 21) + '…' : title)}</text></g>`);
  }
  return h('section', { class: 'card tight minimap', 'aria-label': 'Map of this chapter' },
    h('div', { class: 'row small' }, h('b', { class: 'grow' }, v.scene?.title || ''), h('span', { class: 'muted' }, `Day ${v.time.day}, ${fmtHour(v.time.hour)} · ${v.weather}`)),
    h('div', { html: `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Places in this chapter: you are at ${esc(v.scene?.title || '')}">${lines.join('')}${dots.join('')}</svg>` }),
    h('div', { class: 'row small' },
      h('div', { class: 'meter', title: 'Tension' }, 'Tension', h('div', { class: 'bar', role: 'meter', 'aria-valuemin': 0, 'aria-valuemax': 10, 'aria-valuenow': v.tension, 'aria-label': 'Tension' }, h('i', { style: `width:${v.tension * 10}%` })), whatsThis('tension')),
      v.clocks.map((c) => h('span', { class: 'clock' }, `⏳ ${c.name}: ${c.done ? 'now!' : c.value + '/' + c.max}`)), v.clocks.length ? whatsThis('clock') : null),
    h('p', { class: 'small muted', style: 'margin:4px 0 0' }, 'Orange: you are here · Green: places you have been · ?: places you could go next'));
}

// The story card shows only what happened since this player's last decision.
function turnMark(v) {
  const m = APP.turnMarks[v.you || 'all'];
  return m == null || m > v.log.length ? Math.max(0, v.log.length - 12) : m;
}
function entryNode(e, isNew) {
  let label = e.k === 'hidden' ? [e.text, ' ', whatsThis('hidden')] : e.k === 'choice' ? ['▶ ', e.text] : e.text;
  if (e.k === 'banter' && e.who) { const nm = APP.S?.chars[e.who] ? shortName(APP.S.chars[e.who].sheet.name) : APP.S?.companions[e.who]?.name; if (nm && !e.text.includes(nm)) label = [h('b', {}, nm + ': '), e.text]; }
  return h('p', { class: `entry ${e.k}${isNew ? ' new' : ''}` }, label);
}
function turnCard(v) {
  const start = turnMark(v);
  const entries = v.log.slice(start);
  const fresh = APP.renderedLog;
  const box = h('section', { class: 'turn card', 'aria-label': 'What just happened', 'aria-live': 'polite' });
  box.append(h('div', { class: 'row turnhead' }, h('span', { class: 'grow small muted' }, start > 0 ? 'Since your last move' : 'The story begins'), btn('Journal', () => openJournal(), 'ghost small')));
  let combat = [];
  let dividerDone = false;
  const flushCombat = () => {
    if (!combat.length) return;
    const shown = combat.slice(-8);
    box.append(h('div', { class: 'combatlog' }, combat.length > shown.length ? h('p', { class: 'small muted' }, `…${combat.length - shown.length} earlier moves in the Journal`) : null, shown.map(([e, i]) => entryNode(e, i >= fresh))));
    combat = [];
  };
  entries.forEach((e, k) => {
    const idx = start + k;
    if (!dividerDone && idx >= fresh && fresh - start >= 2) { flushCombat(); box.append(h('div', { class: 'divider', role: 'separator' }, 'New')); dividerDone = true; }
    if (e.k === 'combat') combat.push([e, idx]);
    else { flushCombat(); box.append(entryNode(e, idx >= fresh)); }
  });
  flushCombat();
  if (!entries.length) box.append(h('p', { class: 'muted' }, 'Nothing new yet.'));
  const newOnes = v.log.slice(fresh).filter((e) => ['narr', 'epilogue', 'title', 'recap', 'banter', 'private'].includes(e.k));
  if (newOnes.length && APP.settings.tts) newOnes.forEach((e) => speak(e.text, true));
  APP.renderedLog = v.log.length;
  return box;
}

// Journal: the whole story, one card per turn, with a chapter heading when it changes.
function journalTurns(v) {
  const camp = APP.base.campaigns[v.campaign.id];
  const turns = []; let cur = null;
  for (const e of v.log) {
    if (e.k === 'title' && /^Chapter \d+:/.test(e.text)) { turns.push({ chapter: e.text, entries: [] }); cur = null; continue; }
    if (!cur || e.k === 'choice') { cur = { entries: [], sc: e.sc, ch: e.ch }; turns.push(cur); }
    if (cur.sc == null && e.sc) { cur.sc = e.sc; cur.ch = e.ch; }
    cur.entries.push(e);
  }
  let n = 0;
  return turns.map((t) => {
    if (t.chapter) return h('h3', { class: 'jchapter' }, t.chapter);
    if (!t.entries.length) return null;
    n++;
    const place = t.ch != null && t.sc ? camp.chapters[t.ch]?.scenes[t.sc]?.title : '';
    const combat = t.entries.filter((e) => e.k === 'combat');
    const rest = t.entries.filter((e) => e.k !== 'combat');
    return h('article', { class: 'jturn' }, h("div", { class: "jhead" }, place ? `Turn ${n} · ${place}` : "Prologue"),
      rest.map((e) => entryNode(e, false)),
      combat.length ? h('details', { class: 'combatlog' }, h('summary', {}, `Fight details (${combat.length})`), combat.map((e) => entryNode(e, false))) : null);
  });
}
function openJournal() {
  APP.overlay = overlay(() => {
    const v = APP.game.view(APP.S, activeSeat());
    return h('div', { class: 'log' }, h('h2', {}, 'Journal'), journalTurns(v));
  });
  render();
  setTimeout(() => { const s = document.querySelector('.overlay .sheet'); if (s) s.scrollTop = s.scrollHeight; }, 0);
}

function handoffScreen() {
  const to = APP.S.handoff.to;
  const name = seatName(to);
  stopSpeaking();
  return h('div', { class: 'handoff', role: 'dialog', 'aria-label': 'Hand-off' },
    h('span', { html: d20SVG() }), h('h2', {}, `Pass the device to ${name}`),
    h('p', { class: 'muted' }, 'The last player\'s private information is hidden. Tap when you have the device.'),
    btn(`I'm ${name}. Show my turn`, () => { APP.hudChar = null; dispatch({ t: 'ack', seat: to }); }, 'primary'));
}

function partyStrip(v) {
  const cur = v.combat ? v.combat.units.find((u) => u.id === v.combat.current) : null;
  const sel = APP.hudChar || v.party.find((c) => c.seat === v.you)?.id;
  return h('div', { class: 'party', role: 'list', 'aria-label': 'Party (tap to show in the character panel)' },
    v.party.map((c) => h('button', { class: 'chip' + (c.id === sel ? ' active' : '') + (cur?.ref === c.id ? ' acting' : ''), role: 'listitem', type: 'button', 'aria-pressed': String(c.id === sel), onclick: () => { APP.hudChar = c.id; render(); if (innerWidth < 960) document.querySelector('.hud')?.scrollIntoView({ block: 'nearest' }); }, 'aria-label': `${c.name}, ${c.className} ${c.level}, ${c.hp} of ${c.hpMax} hit points. Show details.` },
      h('span', { class: 'nm' }, shortName(c.name), c.controller === 'computer' ? h('span', { class: 'tag' }, 'CPU') : h('span', { class: 'tag you' }, c.seat === v.you ? 'YOU' : 'P')),
      h('div', { class: 'hp' + (c.hp < c.hpMax / 3 ? ' low' : '') }, h('i', { style: `width:${Math.max(0, (100 * c.hp) / c.hpMax)}%` })),
      h('span', { class: 'small' }, `${c.hp}/${c.hpMax} HP${c.conditions.length ? ' · ' + c.conditions.join(', ') : ''}`))),
    v.companions.map((c) => h('div', { class: 'chip', role: 'listitem' }, h('span', { class: 'nm' }, c.name, h('span', { class: 'tag' }, '🐾')), h('div', { class: 'hp' }, h('i', { style: `width:${(100 * c.hp) / Math.max(1, c.hpMax)}%` })), h('span', { class: 'small' }, c.waiting ? 'waiting outside' : `${c.hp}/${c.hpMax} · ${c.mood}`))));
}

function afterGameRender() {
  scheduleComputer();
  maybeFlavor();
  if (APP.scrollTop && !APP.overlay) { APP.scrollTop = false; window.scrollTo({ top: 0, behavior: 'auto' }); }
}

function checkMeta(chk, v, o) {
  if (!chk) return '';
  const who = o?.actor ? v.party.find((c) => c.id === o.actor) : null;
  if (chk.hidden) return `${who && o.actorFixed ? shortName(who.name) + ' tries · ' : ''}the DM rolls this one secretly`;
  const what = chk.skill ? skillName(chk.skill) : chk.save ? APP.base.srd.abilityNames[chk.save] + ' save' : APP.base.srd.abilityNames[chk.ability];
  if (chk.group) return `Everyone rolls ${what} vs DC ${chk.dc}`;
  const m = who ? o.actorMod : Math.max(...v.party.filter((c) => c.hp > 0).map((c) => (chk.skill ? c.skillMods[chk.skill] : chk.save ? c.saveMods[chk.save] : 0)));
  const pct = Math.max(5, Math.min(95, (21 - (chk.dc - m)) * 5));
  const lead = who ? (o.actorFixed ? `${shortName(who.name)} tries · ` : `Best: ${shortName(who.name)} · `) : '';
  return `${lead}${what} ${fmt(m)} vs DC ${chk.dc} · about ${pct}%`;
}

function actionPanel(v) {
  const p = v.pending;
  const S = APP.S;
  if (!p) return h('p', {}, '…');
  if (p.waiting) {
    const seat = S.seats.find((s) => s.id === p.seat);
    const name = seatName(p.seat);
    const comp = seat?.controller === 'computer';
    const paused = comp && APP.settings.pauseComputer && !APP.holdComputer;
    return h('div', { class: 'stack' },
      h('div', { class: 'waiting' }, comp ? h('span', { class: 'dots' }, paused ? `${name} is ready` : `${name} is taking a turn`) : h('span', {}, `Waiting for ${name}${p.kind === 'vote' ? ' to vote' : ''}.`)),
      comp ? btn(paused ? `Let ${name} act` : 'Skip ahead', () => { APP.holdComputer = true; runComputer(); }, 'block') : null,
      v.combat ? boardView(v, false) : null);
  }
  switch (p.kind) {
    case 'choice': case 'vote': return APP.aiBusy?.seat === v.you ? thinkingPanel() : choicePanel(v, p);
    case 'actor': return h('div', {}, h('h3', {}, 'Who tries it?'), h('p', { class: 'small muted' }, p.label), p.candidates.map((c, i) => btn([h('b', {}, c.name, i === 0 ? h('span', { class: 'badge', style: 'margin-left:6px' }, 'best') : ''), h('span', { class: 'meta' }, `${fmt(c.mod)}${p.check && !p.check.hidden ? ` vs DC ${p.check.dc} · about ${Math.max(5, Math.min(95, (21 - (p.check.dc - c.mod)) * 5))}%` : ''}`)], () => dispatch({ t: 'actor', seat: v.you, char: c.id }), 'opt')));
    case 'roll': return h('div', {}, h('h3', {}, `${shortName(v.party.find((c) => c.id === p.charId)?.name)} tries: ${p.label}`),
      h('div', { class: 'explain' }, p.explain, ' ', whatsThis('d20test'), p.mode ? whatsThis(p.mode === 'adv' ? 'advantage' : 'disadvantage') : null),
      btn('🎲 Roll the d20', (e) => rollAnim(e.currentTarget, () => dispatch({ t: 'roll', seat: v.you })), 'primary bigroll'));
    case 'reroll': return h('div', {}, h('h3', {}, `${p.total} vs DC ${p.dc}. Not quite.`), h('p', { class: 'small muted' }, 'You can spend something to try to turn it around, or take the result.'), p.options.map((o) => btn(o.label, () => dispatch({ t: 'reroll', seat: v.you, use: o.id }), 'opt')), whatsThis('luck'));
    case 'confirm': return confirmPanel(v, p);
    case 'combat': return combatPanel(v, p);
    case 'combatEnd': return h('div', {}, h('h3', {}, p.win ? 'Victory!' : 'Defeat, but not the end'), h('p', {}, p.why), btn('Continue the story', () => dispatch({ t: 'continue', seat: v.you }), 'primary block'));
    case 'chapterEnd': return h('div', {}, h('h3', {}, 'Chapter complete'), h('div', { html: campaignMapSVG(v.campaign.chapters) }), h('p', { class: 'small muted' }, 'Your game was saved.'), btn('On to the next chapter', () => dispatch({ t: 'next', seat: v.you }), 'primary block'));
    case 'done': return h('div', {}, h('h3', {}, 'The End'), h('div', { html: campaignMapSVG(v.campaign.chapters) }),
      btn('Remix this campaign (shuffled culprits, layouts, motives)', () => { APP.setup = { ...defaultSetup(), campaignId: S.campaignId, remix: true, chaos: 'surprising', seats: S.seats.map((s) => ({ charId: s.charId, controller: s.controller, playerName: s.playerName })) }; go('setup'); }, 'block'),
      btn('Back to the title screen', () => { ambientStop(); go('home'); }, 'primary block'));
    default: return h('p', {}, '…');
  }
}

function choicePanel(v, p) {
  const isVote = p.kind === 'vote';
  const creative = h('form', { class: 'creative', onsubmit: (e) => { e.preventDefault(); const t = e.target.elements.idea.value.trim(); if (t) submitFreeText(v, t); } },
    h('label', { for: 'idea', class: 'small' }, 'Or say what you do, in your own words'),
    h('div', { class: 'row', style: 'flex-wrap:nowrap' }, h('input', { id: 'idea', name: 'idea', class: 'grow', style: 'width:auto', placeholder: 'e.g. I follow him quietly', maxlength: 200, autocomplete: 'off' }), h('button', { type: 'submit' }, 'Try it')));
  return h('div', {},
    h('h3', {}, isVote ? `Your vote, ${seatName(v.you)}` : 'What do you do?'),
    isVote && p.votes?.length ? h('p', { class: 'small muted' }, `${p.votes.length} vote(s) in.`) : null,
    (p.advice || []).map((a) => h('p', { class: 'advice' }, '💬 ' + a.line)),
    p.options.filter((o) => !o.locked).map((o) => {
      const sp = o.spotlight ? v.party.find((c) => c.id === o.spotlight) : null;
      return h('div', { class: 'row', style: 'flex-wrap:nowrap' },
        btn([h('span', {}, o.label, sp ? [' ', h('span', { class: 'badge' }, `${shortName(sp.name)}'s idea`)] : ''), o.check ? h('span', { class: 'meta' }, checkMeta(o.check, v, o)) : null],
          () => dispatch({ t: isVote ? 'vote' : 'choose', seat: v.you, choice: o.id }), 'opt grow' + (sp ? ' spot' : '')),
        o.check && !o.check.hidden ? whatsThis('dc', `This one is DC ${o.check.dc}.`) : null);
    }),
    creative);
}

// ---------- Smarter DM (optional AI) ----------
// Off by default. When on, the AI's reading is checked here, put into the command, and
// checked again by the engine; saves replay from the command log without calling the AI.
const interpreter = () => pickInterpreter(APP.settings, APP.aiCreds);
async function saveCreds() { await store.save('secret:ai', 'aiCreds', APP.aiCreds); }

async function submitFreeText(v, text) {
  const it = interpreter();
  if (it.kind === 'offline') return dispatch({ t: 'freeText', seat: v.you, text });
  const token = {};
  APP.aiBusy = { seat: v.you, text, token };
  render();
  const raw = await it.interpretFreeText(buildAiContext(v, v.you, { task: 'interpret', said: text }));
  if (APP.aiBusy?.token !== token) return; // the player chose the quick reading meanwhile
  APP.aiBusy = null;
  const pre = raw ? validateAiAnswer(raw, allowedFromView(v, APP.base.common, APP.base.srd)) : null;
  if (raw && !pre.ok) toast(pre.why === 'unclear' ? 'The Smarter DM wasn\'t sure what you meant either, so the DM used the quick reading.' : `The Smarter DM's answer didn't pass the game's checks (${pre.why}), so the DM used the quick reading.`, 5000);
  if (!raw && !pre) toast(`The Smarter DM couldn't answer just now (${it.lastWhy || 'no answer'}), so the DM used the quick reading.`, 5000);
  dispatch({ t: 'freeText', seat: v.you, text, ...(pre?.ok ? { aiInterp: pre.value } : {}) });
}
function thinkingPanel() {
  const b = APP.aiBusy;
  return h('div', { role: 'status' },
    h('p', { class: 'entry player' }, `“${b.text}”`),
    h('p', { class: 'waiting' }, h('span', { class: 'dots' }, 'The DM is thinking about that')),
    btn('Use the quick reading instead', () => { APP.aiBusy = null; dispatch({ t: 'freeText', seat: b.seat, text: b.text }); }, 'ghost block'));
}
// One line of scene color when the party arrives somewhere new (optional).
function maybeFlavor() {
  const S = APP.S;
  if (!S || !APP.settings.ai || !APP.settings.aiFlavor || S.combat || S.handoff || !humanSeats().length) return;
  const key = `${S.chapterIdx}:${S.sceneId}:${S.visited[S.sceneId] || 0}`;
  if (APP.flavorAsked === S.seed + key || S.flavored?.[key]) return;
  const it = interpreter(); if (it.kind === 'offline') return;
  APP.flavorAsked = S.seed + key;
  const seat = activeSeat(); const v = APP.game.view(S, seat);
  it.sceneFlavor(buildAiContext(v, seat, { task: 'flavor' })).then((raw) => {
    if (!raw || !APP.S || APP.S.sceneId !== S.sceneId || APP.screen !== 'game') return;
    const f = validateFlavor(raw, allowedFromView(v, APP.base.common, APP.base.srd).names);
    if (f.ok) dispatch({ t: 'aiFlavor', sceneId: S.sceneId, text: f.value });
  });
}
function aiSettings(st) {
  const c = APP.aiCreds; const p = PROVIDERS[c.provider];
  const keyField = h('input', { id: 'ai-key', type: 'password', value: c.keys[c.provider] || '', placeholder: p.keyHint, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', onchange: async (e) => { c.keys[c.provider] = e.target.value.trim(); await saveCreds(); } });
  return [
    h('h2', {}, 'Smarter DM (uses AI)'),
    h('p', { class: 'small muted' }, 'Off by default; the game plays fully without it. To use it you need your own API key from Anthropic, OpenAI, or Google, and that company bills you for what you use. When it\'s on, the words you type, the current scene text, the options on screen, and your character\'s skill bonuses are sent to that company so its AI can work out what you meant. Character names are swapped for their class ("the fighter"). Nothing else is sent, and the DM still asks "Did you mean…" before anything happens.'),
    h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: !!st.ai, onchange: async (e) => { st.ai = e.target.checked; await saveSettings(); render(); } }), 'Smarter DM (uses AI)'),
    st.ai ? h('div', { class: 'card' },
      seg(c.provider, Object.entries(PROVIDERS).map(([k, v]) => [k, v.name]), async (m) => { c.provider = m; await saveCreds(); render(); }, 'Whose AI'),
      h('label', { for: 'ai-key' }, `Your ${p.company} API key`), keyField,
      h('p', { class: 'small muted' }, `Uses ${p.model}. Your key is stored only in this browser and sent only to ${p.host}. Use is billed to your own ${p.company} account, so give the key a spending limit there. A chat subscription (like ChatGPT Plus, Claude Pro, or Gemini Advanced) is not an API key. Anyone using this device could find the key; use "Forget" below on shared devices.`),
      h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: !!st.aiFlavor, onchange: async (e) => { st.aiFlavor = e.target.checked; await saveSettings(); } }), 'Scene color when you arrive somewhere', h('span', { class: 'small muted' }, ' (one extra AI call per new scene)')),
      h('div', { class: 'row', style: 'margin-top:8px' },
        btn('Test connection', async (e) => { e.currentTarget.disabled = true; c.keys[c.provider] = keyField.value.trim(); await saveCreds(); const r = await interpreterForTest(APP.aiCreds).test(); toast(r.note, 6000); render(); }, 'primary'),
        btn('Forget AI settings on this device', async () => { APP.aiCreds = migrateCreds(null); await store.remove('secret:ai'); st.ai = false; await saveSettings(); render(); }, 'danger'))) : null
  ];
}

function confirmPanel(v, p) {
  const approaches = Object.entries(APP.base.common.approaches).filter(([k, a]) => a.skill);
  const list = p.candidates || (p.interp ? [p.interp] : []);
  const other = h('details', {}, h('summary', { style: 'min-height:44px;display:flex;align-items:center' }, list.length ? 'None of these. Pick the kind of move:' : 'Pick the closest kind of move:'), h('div', { class: 'list2' }, approaches.map(([k, a]) => btn(a.label, () => dispatch({ t: 'confirm', seat: v.you, ok: false, approach: k })))));
  if (list.length === 0) other.open = true;
  return h('div', {},
    h('p', { class: 'entry player' }, `“${p.text}”`),
    h('h3', {}, list.length ? 'Did you mean…' : 'The DM isn\'t sure what you mean.'),
    list.map((c, i) => btn([h('span', {}, c.ai ? [h('span', { class: 'badge ai', title: 'Read by the Smarter DM (AI)' }, 'Smarter DM'), ' '] : null, c.label), h('span', { class: 'meta' }, `because ${c.why}`)], () => dispatch({ t: 'confirm', seat: v.you, pick: i }), 'opt' + (i === 0 ? ' spot' : ''))),
    other,
    btn('Never mind', () => dispatch({ t: 'confirm', seat: v.you, ok: false }), 'ghost block'));
}

function rollAnim(el, done) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return done();
  let n = 0; el.disabled = true;
  const t = setInterval(() => { el.textContent = '🎲 ' + (1 + Math.floor(Math.random() * 20)); if (++n > 7) { clearInterval(t); done(); } }, 60); // visual flicker only
}

// ---------- combat ----------
const cheb = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
const reachSq = (a) => Math.max(1, Math.floor((a.ranged || a.thrown ? (a.longRange || a.range) : a.range || 5) / 5));
const liveFoe = (u) => u && u.team === 'foe' && u.hp > 0 && !u.fled;
function combatPanel(v, p) {
  const me = v.combat.units.find((u) => u.id === p.unit);
  const S = APP.S;
  const d = APP.game.ctx.derived(S, me.ref);
  const rt = S.chars[me.ref];
  // keep a sensible target selected: nearest living enemy
  let sel = APP.combatUI.target ? v.combat.units.find((u) => u.id === APP.combatUI.target) : null;
  if (!sel || (sel.team === 'foe' && !liveFoe(sel))) {
    sel = v.combat.units.filter(liveFoe).sort((a, b) => cheb(me, a) - cheb(me, b))[0] || null;
    APP.combatUI.target = sel?.id || null;
  }
  const act = (a) => dispatch({ t: 'act', seat: v.you, ...a, target: a.target ?? APP.combatUI.target ?? undefined });
  const needT = (fn) => () => { if (!APP.combatUI.target) toast('Tap a token on the board to pick a target first.'); else fn(); };
  const left = (id) => (d.resources[id] ? d.resources[id].max - (rt.res[id] || 0) : 0);
  const menu = APP.combatUI.menu;
  const comp = v.companions.find((c) => c.owner === me.ref && !c.waiting && c.hp > 0);
  const canAct = me.action || me.attacksLeft > 0;
  const moved = me.moveLeft < d.speed;
  const step = (n, label, done, now) => h('span', { class: 'step' + (done ? ' done' : '') + (now ? ' now' : '') }, `${done ? '✓' : n} ${label}`);
  const attackBtn = (a, i) => {
    if (!sel || sel.team !== 'foe') return btn(`${a.name} (pick an enemy)`, needT(() => {}), '', { disabled: true });
    const dist = cheb(me, sel); const inRange = dist <= reachSq(a);
    const label = inRange ? `⚔ ${a.name} (${fmt(a.toHit)} to hit)` : `${a.name}: too far (${dist * 5} ft)`;
    return btn(label, () => act({ kind: 'attack', idx: i }), inRange ? 'primary' : '', { disabled: !canAct || !inRange });
  };
  return h('div', {},
    h('h3', { style: 'margin:0' }, `Your turn: ${me.name}`),
    h('p', { class: 'goal' }, `🎯 Goal: ${goalText(v.combat.goal)} · round ${v.combat.round}`),
    h('div', { class: 'steps', 'aria-label': 'Turn steps' }, step(1, `Move (${me.moveLeft} ft left)`, moved, false), step(2, 'Act', !canAct, canAct), step(3, 'End turn', false, !canAct)),
    boardView(v, true, me),
    h('p', { class: 'small muted' }, 'Glowing squares: where you can move. Tap an enemy to target it.'),
    sel ? h('div', { class: 'target' }, h('b', {}, `Target: ${sel.name}`), ` · ${sel.hp}/${sel.maxHp} HP · ${cheb(me, sel) <= 1 ? 'next to you' : cheb(me, sel) * 5 + ' ft away'}`) : null,
    menu === 'cast' ? spellMenu(v, d, rt, act) : menu === 'more' ? moreMenu(v, d, rt, act, left, needT) : h('div', {},
      h('div', { class: 'acts acts2' }, d.attacks.map(attackBtn)),
      h('div', { class: 'acts' },
        d.caster ? btn('✨ Spells', () => { APP.combatUI.menu = 'cast'; render(); }) : null,
        btn('More moves', () => { APP.combatUI.menu = 'more'; render(); }),
        btn('🤖 Play my turn for me', () => { APP.combatUI = { target: null, menu: null }; APP.scrollTop = true; dispatch({ t: 'autoTurn', seat: v.you }); }),
        btn('End turn', () => { APP.combatUI = { target: null, menu: null }; dispatch({ t: 'endTurn', seat: v.you }); }, canAct ? '' : 'primary'))),
    comp ? h('div', { class: 'row small', style: 'margin-top:8px' }, `Ask ${comp.name}:`, ['guard', 'hold', 'attack'].map((r) => btn({ guard: 'Guard me', hold: 'Hold here', attack: 'Charge!' }[r], () => dispatch({ t: 'request', seat: v.you, req: r }), 'ghost')), whatsThis('companion')) : null);
}
const goalText = (g) => ({ defeat: 'defeat the enemies', survive: `survive ${g.rounds} rounds`, escape: 'reach an exit (X)', protect: `protect ${g.npcName || 'your ally'}`, steal: 'grab the prize at G', stop: `stop the ritual (G) within ${g.rounds} rounds` })[g.type] || g.type;

function spellMenu(v, d, rt, act) {
  const S = APP.S; const srd = APP.game.ctx.srd;
  const slotsLeft = d.slots.map((n, i) => n - (rt.slotsUsed[i] || 0));
  const list = [...d.cantrips, ...d.prepared].map((id) => ({ id, sp: srd.spells[id] })).filter((x) => x.sp && !x.sp.utility || x.sp?.condition === 'invisible');
  return h('div', {},
    h('div', { class: 'row small' }, 'Slots: ', slotsLeft.map((n, i) => h('span', { class: 'pill' }, `L${i + 1}: ${n}`)), whatsThis('spellSlot')),
    h('div', { class: 'list2' }, list.map(({ id, sp }) => btn([h('span', {}, sp.name), h('span', { class: 'meta' }, sp.level ? `Level ${sp.level}${sp.bonus ? ' · bonus' : ''}` : 'Cantrip')], () => {
      const needs = !(sp.self || sp.buff === 'bless' || sp.massHeal);
      const target = APP.combatUI.target || (sp.heal || sp.acSet || sp.condition === 'invisible' ? v.combat.units.find((u) => u.ref === v.party.find((c) => c.seat === v.you)?.id)?.id : null);
      if (needs && !target) { toast('Pick a target on the board first.'); return; }
      APP.combatUI.menu = null; act({ kind: 'cast', id, target });
    }, 'opt', { disabled: sp.level > 0 && !slotsLeft.some((n, i) => i + 1 >= sp.level && n > 0), title: sp.desc }))),
    btn('← Back', () => { APP.combatUI.menu = null; render(); }, 'ghost block'));
}
function moreMenu(v, d, rt, act, left, needT) {
  const me = v.combat.units.find((u) => u.id === v.pending.unit);
  const S = APP.S; const onGoal = S.combat && ['goal'].includes(tileType(S.combat.map, me.x, me.y));
  const items = [
    ['Disengage', () => act({ kind: 'disengage' }), me.action, 'opportunity'],
    ['Hide', () => act({ kind: 'hide' }), me.action],
    ['Help (target foe)', needT(() => act({ kind: 'help' })), me.action],
    onGoal ? ['Grab / smash (G)', () => act({ kind: 'grab' }), me.action] : null,
    d.resources.secondWind ? [`Second Wind (${left('secondWind')})`, () => act({ kind: 'secondWind' }), me.bonus && left('secondWind') > 0] : null,
    d.resources.actionSurge ? [`Action Surge (${left('actionSurge')})`, () => act({ kind: 'actionSurge' }), left('actionSurge') > 0] : null,
    d.resources.bardicInspiration ? [`Inspire ally (${left('bardicInspiration')})`, needT(() => act({ kind: 'inspire' })), me.bonus, 'inspiration'] : null,
    d.has('shimmeringRally') ? ['Shimmering Rally', () => act({ kind: 'rally' }), me.bonus] : null,
    d.has('cunningAction') ? ['Cunning: Dash', () => act({ kind: 'cunning', id: 'dash' }), me.bonus] : null,
    d.has('cunningAction') ? ['Cunning: Disengage', () => act({ kind: 'cunning', id: 'disengage' }), me.bonus] : null,
    d.has('cunningAction') ? ['Cunning: Hide', () => act({ kind: 'cunning', id: 'hide' }), me.bonus] : null,
    d.has('steadyAim') ? ['Steady Aim', () => act({ kind: 'aim' }), me.bonus] : null,
    d.resources.breathWeapon ? [`Breath Weapon (${left('breathWeapon')})`, needT(() => act({ kind: 'breath' })), me.action] : null,
    d.has('preserveLife') ? ['Preserve Life', () => act({ kind: 'preserve' }), me.action] : null,
    d.resources.channelDivinity ? [`Divine Spark (${left('channelDivinity')})`, needT(() => act({ kind: 'spark' })), me.action] : null,
    rt.items.includes('potionHealing') ? ['Drink potion', () => act({ kind: 'potion' }), me.action] : null
  ].filter(Boolean);
  return h('div', {}, h('div', { class: 'acts' }, items.map(([l, f, ok, key]) => h('div', { class: 'row', style: 'flex-wrap:nowrap;gap:2px' }, btn(l, () => { APP.combatUI.menu = null; f(); }, 'grow', { disabled: !ok }), key ? whatsThis(key) : null))), btn('← Back', () => { APP.combatUI.menu = null; render(); }, 'ghost block'));
}
const tokLabel = (u) => { const num = (u.name.match(/[0-9]+$/) || [''])[0]; const base = u.name.replace(/ *[0-9]+$/, ''); return u.kind === 'enemy' ? base.split(' ').pop()[0] + num : base.slice(0, 2); };
const LEG = { '#': 'wall', '~': 'water', '*': 'ice', '^': 'rubble', 's': 'snow', 'c': 'crate', 'h': 'lowwall', 'D': 'door', 'X': 'exit', 'G': 'goal', 'f': 'fire' };
function tileType(map, x, y) { return LEG[map.tiles[y * map.w + x]] || 'floor'; }
const TILE_FILL = { floor: 'var(--panel2)', wall: '#2a2622', water: '#2e5d86', ice: '#a9d6f5', rubble: '#6b5b4b', snow: '#e8eef3', crate: '#7a5a34', lowwall: '#8a7a66', door: '#9a6a3a', exit: '#3f7f3f', goal: '#b8892f', fire: '#d9531e' };

function boardView(v, interactive, me) {
  const C = v.combat; if (!C) return null;
  // fit the whole board on screen so every token is visible (no sideways scrolling)
  const avail = (window.innerWidth || 375) >= 960 ? 400 - 26 - 26 : Math.min(window.innerWidth || 375, 760) - 32 - 26;
  const fitCell = Math.max(24, Math.min(44, Math.floor(avail / C.map.w)));
  const big = APP.boardZoom === 'big' && fitCell < 44;
  const cell = big ? 44 : fitCell, W = C.map.w * cell, H = C.map.h * cell;
  const reach = interactive && me ? reachable({ map: C.map, units: Object.fromEntries(C.units.map((u) => [u.id, { ...u, out: u.out, escaped: u.escaped }])) }, { ...me }) : [];
  const rset = new Set(reach.map((p) => p.x + ',' + p.y));
  const parts = [];
  for (let y = 0; y < C.map.h; y++) for (let x = 0; x < C.map.w; x++) {
    const t = tileType(C.map, x, y);
    const lit = rset.has(x + ',' + y);
    parts.push(`<rect class="cell" data-x="${x}" data-y="${y}" x="${x * cell + 1}" y="${y * cell + 1}" width="${cell - 2}" height="${cell - 2}" rx="4" fill="${TILE_FILL[t]}" ${lit ? 'stroke="var(--accent)" stroke-width="2"' : ''}/>`);
    if (t === 'exit' || t === 'goal') parts.push(`<text x="${x * cell + cell / 2}" y="${y * cell + cell / 2 + 5}" text-anchor="middle" font-size="14" fill="#fff" pointer-events="none">${t === 'exit' ? 'X' : 'G'}</text>`);
    if (t === 'crate' || t === 'lowwall') parts.push(`<text x="${x * cell + cell / 2}" y="${y * cell + cell / 2 + 4}" text-anchor="middle" font-size="10" fill="#fff" pointer-events="none">cover</text>`);
  }
  for (const u of C.units) {
    if (u.escaped || u.fled || (u.hp <= 0 && u.team === 'foe')) continue;
    const cx = u.x * cell + cell / 2, cy = u.y * cell + cell / 2;
    const col = u.kind === 'enemy' ? 'var(--foe)' : u.kind === 'comp' ? 'var(--comp)' : u.kind === 'npc' ? 'var(--npc)' : 'var(--party)';
    const cur = C.current === u.id, tgt = APP.combatUI.target === u.id;
    const r = Math.round((u.big ? 0.44 : 0.38) * cell);
    parts.push(`<g class="tok" data-unit="${u.id}" style="cursor:pointer"><circle cx="${cx}" cy="${cy}" r="${r}" fill="${col}" ${cur ? 'stroke="var(--accent)" stroke-width="4"' : tgt ? 'stroke="#fff" stroke-width="3" stroke-dasharray="4 3"' : 'stroke="#000" stroke-width="1"'} opacity="${u.hp <= 0 ? 0.45 : 1}"/><text x="${cx}" y="${cy + 4}" text-anchor="middle" font-size="${Math.max(9, Math.round(cell * 0.3))}" font-weight="700" fill="#111" pointer-events="none">${esc(tokLabel(u))}</text>` +
      `<rect x="${cx - r}" y="${cy + r - 2}" width="${2 * r}" height="4" fill="#000a"/><rect x="${cx - r}" y="${cy + r - 2}" width="${(2 * r * Math.max(0, u.hp)) / u.maxHp}" height="4" fill="${u.team === 'foe' ? 'var(--bad)' : 'var(--good)'}"/>` +
      (u.conds.length ? `<text x="${cx + r - 2}" y="${cy - r + 8}" font-size="10" fill="#fff" stroke="#000" stroke-width="0.6" pointer-events="none">${esc(u.conds.map((c) => c[0].toUpperCase()).join(''))}</text>` : '') + '</g>');
  }
  // keyboard cursor (arrow keys move it, Enter acts on the square under it)
  const shown = (u) => !(u.escaped || u.fled || (u.hp <= 0 && u.team === 'foe'));
  const unitAt = (x, y) => C.units.find((u) => shown(u) && u.x === x && u.y === y);
  let cur = APP.boardCursor;
  if (interactive && me && (!cur || cur.unit !== me.id || cur.x >= C.map.w || cur.y >= C.map.h)) cur = APP.boardCursor = { x: me.x, y: me.y, unit: me.id, keys: false };
  if (interactive && cur?.keys) parts.push(`<rect class="cursor" x="${cur.x * cell + 1}" y="${cur.y * cell + 1}" width="${cell - 2}" height="${cell - 2}" rx="5" fill="none" stroke="var(--ink)" stroke-width="3" stroke-dasharray="5 3" pointer-events="none"/>`);
  const describe = () => {
    if (!cur) return '';
    const u = unitAt(cur.x, cur.y); const where = `Column ${cur.x + 1}, row ${cur.y + 1}`;
    if (u && me && u.id === me.id) return `${where}: you (${u.name}), ${Math.max(0, u.hp)} of ${u.maxHp} HP.`;
    if (u) return `${where}: ${u.name}${u.team === 'foe' ? ' (enemy)' : ''}, ${Math.max(0, u.hp)} of ${u.maxHp} HP${me && u.id !== me.id ? `, ${cheb(me, u) * 5} ft away` : ''}. Enter to ${APP.combatUI.target === u.id ? 'clear the target' : 'target'}.`;
    return `${where}: ${tileType(C.map, cur.x, cur.y)}${rset.has(cur.x + ',' + cur.y) ? '. Enter to move here.' : ', out of reach.'}`;
  };
  const wrap = h('div', { class: 'board-wrap' + (big ? ' big' : ''), ...(interactive ? { tabindex: '0', role: 'group', 'aria-label': 'Tactical board. Arrow keys move the cursor; Enter moves there or targets the token under it; Escape clears the target.', 'aria-describedby': 'board-status' } : {}) });
  const svg = h('div', { html: `<svg class="board" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Tactical board">${parts.join('')}</svg>` });
  wrap.append(svg);
  if (interactive) {
    svg.addEventListener('click', (e) => {
      const tok = e.target.closest('[data-unit]');
      if (tok) { APP.combatUI.target = APP.combatUI.target === tok.dataset.unit ? null : tok.dataset.unit; render(); return; }
      const c = e.target.closest('[data-x]');
      if (c && rset.has(c.dataset.x + ',' + c.dataset.y)) dispatch({ t: 'move', seat: v.you, x: +c.dataset.x, y: +c.dataset.y });
    });
    wrap.addEventListener('keydown', (e) => {
      const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (d) {
        e.preventDefault();
        APP.boardCursor = { ...cur, x: Math.max(0, Math.min(C.map.w - 1, cur.x + d[0])), y: Math.max(0, Math.min(C.map.h - 1, cur.y + d[1])), keys: true };
        render(); document.querySelector('.board .cursor')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' }); return;
      }
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        const u = unitAt(cur.x, cur.y);
        if (u && u.id === me.id) return;
        if (u) { APP.combatUI.target = APP.combatUI.target === u.id ? null : u.id; APP.boardCursor = { ...cur, keys: true }; render(); return; }
        if (rset.has(cur.x + ',' + cur.y)) { APP.boardCursor = { ...cur, keys: true }; dispatch({ t: 'move', seat: v.you, x: cur.x, y: cur.y }); return; }
        toast('You can\'t move there this turn.');
        return;
      }
      if (e.key === 'Escape' && APP.combatUI.target) { APP.combatUI.target = null; render(); }
    });
  }
  const order = h('div', { class: 'order', 'aria-label': 'Turn order' }, C.order.map((o) => h('span', { class: o.id === C.current ? 'cur' : '' }, o.name)));
  const zoom = fitCell < 44 ? btn(big ? '🔍 Fit the whole board' : '🔍 Bigger squares', () => { APP.boardZoom = big ? 'fit' : 'big'; render(); }, 'ghost small', { 'aria-pressed': String(big) }) : null;
  const status = interactive ? h('p', { id: 'board-status', class: 'small muted', 'aria-live': 'polite' }, cur?.keys ? describe() : 'Keyboard: focus the board, then use the arrow keys and Enter.') : null;
  const legend = h('details', { class: 'small muted' }, h('summary', { style: 'min-height:36px;display:flex;align-items:center' }, 'Map key'), h('p', {}, 'Blue: your party · Red: enemies · Green: companion · Yellow: ally to protect. Glowing squares: where you can move. Brown blocks give cover; blue and pale squares are slow to cross. Letters on a token are conditions (P = prone, F = frozen, C = charmed…). X = exit, G = goal. ', whatsThis('cover'), ' ', whatsThis('difficult')));
  return h('div', {}, h('div', { class: 'row', style: 'justify-content:space-between;align-items:center' }, order, zoom), wrap, status, legend);
}

// ---------- overlays ----------
function overlay(content, onclose) {
  return () => h('div', { class: 'overlay', role: 'dialog', 'aria-modal': 'true', onclick: (e) => { if (e.target.classList.contains('overlay')) { APP.overlay = null; onclose?.(); render(); } } },
    h('div', { class: 'sheet' }, h('header', {}, h('div', { class: 'grow' }), btn('Close', () => { APP.overlay = null; onclose?.(); render(); }, 'ghost')), content()));
}
function openMenu() {
  APP.overlay = overlay(() => {
    const S = APP.S; const v = APP.game.view(S, activeSeat());
    return h('div', { class: 'stack' }, h('h2', {}, 'Menu'),
      h('div', { html: campaignMapSVG(v.campaign.chapters) }),
      v.clues.length ? h('div', { class: 'card' }, h('h3', {}, 'Clues'), h('ul', {}, v.clues.map((c) => h('li', {}, c.label)))) : null,
      Object.keys(v.npcs).length ? h('details', { class: 'card' }, h('summary', {}, 'People you know'), h('ul', {}, Object.values(v.npcs).filter((n) => n.memory.length || n.attitude).map((n) => h('li', {}, `${n.name}: ${['hostile', 'hostile', 'unfriendly', 'neutral', 'warm', 'friendly', 'friendly'][n.attitude + 3]}`, whatsThis('attitude'))))) : null,
      v.items.length || v.gold ? h('div', { class: 'card' }, h('h3', {}, 'Party pack'), h('p', {}, `${v.gold} gold`), h('ul', {}, v.items.map((i) => h('li', {}, i.name, i.heal ? [' ', btn('Use', () => { const ch = v.party.find((c) => c.seat === v.you) || v.party[0]; dispatch({ t: 'useItem', seat: v.you, item: i.id, char: ch.id }); APP.overlay = null; }, 'ghost')] : null)))) : null,
      btn('Save now', async () => { await autosave(); toast('Saved.'); }, 'block'),
      btn('Export this game (JSON file)', () => download(`table-game-${S.seed}.json`, { format: 'tabletop-game', initOpts: APP.initOpts, log: APP.cmdLog, state: S }), 'block'),
      btn('Re-roll this chapter\'s hidden details', () => { dispatch({ t: 'rerollSlots' }); APP.overlay = null; }, 'block'),
      btn('Settings', () => { APP.returnTo = 'game'; go('settings'); }, 'block'),
      btn('Quit to title (game is saved)', async () => { await autosave(); ambientStop(); stopSpeaking(); go('home'); }, 'block'));
  });
  render();
}

function openSheet(charId) {
  APP.overlay = overlay(() => sheetView(charId));
  render();
}
function sheetView(charId) {
  const S = APP.S; const v = APP.game.view(S, activeSeat());
  const c = v.party.find((x) => x.id === charId);
  const demo = !humanSeats().length;
  const full = c.sheet && (c.seat === v.you || demo);
  const seat = S.seats.find((s) => s.charId === charId);
  const ctrl = h('div', { class: 'row' }, seat.controller === 'computer' ? btn('Take over (make this seat human)', () => { dispatch({ t: 'setController', seat: seat.id, controller: 'human' }); APP.overlay = null; }, 'block') : btn('Autopilot (computer plays this seat)', () => { dispatch({ t: 'setController', seat: seat.id, controller: 'computer' }); APP.overlay = null; }, 'block'));
  if (!full) return h('div', {}, h('h2', {}, c.name), h('p', {}, `${c.species} ${c.className} ${c.level} · ${c.role}`), h('p', {}, `HP ${c.hp}/${c.hpMax} · AC ${c.ac}`), c.conditions.length ? h('p', {}, c.conditions.join(', ')) : null, h('p', { class: 'small muted' }, 'Only the active player sees their full sheet.'), ctrl);
  return h('div', {}, sheetDetails(c.sheet, APP.game.ctx.derived(S, charId), { rt: S.chars[charId], quirks: c.quirks, runQuirk: c.runQuirk, rollable: true }), ctrl);
}

function sheetDetails(sheet, d, { rt = null, quirks = [], runQuirk = null, rollable = false } = {}) {
  const srd = APP.catalog.srd;
  const free = (label, bonus) => { const r = cryptoDie(20); toast(`${label}: rolled ${r} ${fmt(bonus)} = ${r + bonus}${r === 20 ? ' (natural 20!)' : r === 1 ? ' (natural 1)' : ''}`, 4000); APP.tray.history.unshift(`${label}: ${r} ${fmt(bonus)} = ${r + bonus}`); };
  const roll = (label, bonus) => (rollable ? { onclick: () => free(label, bonus) } : {});
  const slotsLeft = rt ? d.slots.map((n, i) => n - (rt.slotsUsed[i] || 0)) : d.slots;
  return h('div', {},
    h('h2', {}, sheet.name), h('p', { class: 'muted' }, `${d.speciesName} ${d.className}${d.subclassName ? ' (' + d.subclassName + ')' : ''} · level ${d.level} · ${d.role}`),
    h('p', {}, `HP ${rt ? rt.hp + '/' : ''}${d.hpMax}`, whatsThis('hp'), ` · AC ${rt?.mageArmor ? Math.max(d.ac, d.mageArmorAC) : d.ac}`, whatsThis('ac'), ` · Speed ${d.speed} ft · Proficiency ${fmt(d.pb)}`, whatsThis('proficiency'), ` · Initiative ${fmt(d.initiative)}`),
    h('div', { class: 'stats' }, srd.abilities.map((a) => h('button', { class: 'stat', type: 'button', ...roll(srd.abilityNames[a] + ' save', d.saveMods[a]), 'aria-label': `${srd.abilityNames[a]} ${d.scores[a]}, save ${fmt(d.saveMods[a])}` }, h('small', {}, a.toUpperCase()), h('b', {}, fmt(d.mods[a])), h('small', {}, `${d.scores[a]} · save ${fmt(d.saveMods[a])}`)))),
    h('h3', {}, 'Skills ', rollable ? h('span', { class: 'small muted' }, '(tap to roll)') : null, whatsThis('modifier')),
    h('div', { class: 'list2' }, Object.keys(srd.skills).map((k) => h('button', { class: 'skill', type: 'button', ...roll(skillName(k), d.skillMods[k]) }, h('span', {}, skillName(k), d.expertise.includes(k) ? ' ★★' : d.skills.includes(k) ? ' ★' : ''), h('b', {}, fmt(d.skillMods[k]))))),
    h('h3', {}, 'Attacks'), h('div', { class: 'list2' }, d.attacks.map((a) => h('button', { class: 'skill', type: 'button', ...(rollable ? { onclick: () => { const r = cryptoDie(20); const dm = a.dmg.split('d'); let dmg = a.dmgMod; const n = +dm[0] || 1, sd = +dm[1] || 0; for (let i = 0; i < (sd ? n : 0); i++) dmg += cryptoDie(sd); toast(`${a.name}: to hit ${r} ${fmt(a.toHit)} = ${r + a.toHit}; damage ${Math.max(1, dmg)} ${a.type}`, 4500); } } : {}) }, h('span', {}, a.name), h('b', {}, `${fmt(a.toHit)} · ${a.dmg}${a.dmgMod ? fmt(a.dmgMod) : ''}`)))),
    d.caster ? [h('h3', {}, 'Spells ', whatsThis('spellSlot')), h('p', { class: 'small' }, `Spell attack ${fmt(d.spellAttack)} · save DC ${d.spellDC}`),
      h('div', { class: 'slots' }, slotsLeft.map((n, i) => h('span', { class: 'row small' }, `L${i + 1}`, Array.from({ length: d.slots[i] }, (_, k) => h('span', { class: 'pip ' + (k < n ? 'free' : 'used'), 'aria-hidden': 'true' })), h('span', { class: 'muted' }, `${n}/${d.slots[i]}`)))),
      h('p', {}, h('b', {}, 'Cantrips: '), d.cantrips.map((s) => srd.spells[s]?.name).join(', ')),
      h('p', {}, h('b', {}, 'Prepared: '), d.prepared.map((s) => srd.spells[s]?.name + (srd.spells[s]?.concentration ? ' (C)' : '')).join(', '), whatsThis('concentration'))] : null,
    Object.keys(d.resources).length ? [h('h3', {}, 'Resources'), h('p', {}, Object.entries(d.resources).map(([k, r]) => h('span', { class: 'pill' }, `${resName(k)}: ${rt ? r.max - (rt.res[k] || 0) : r.max}/${r.max}`)))] : null,
    h('h3', {}, 'Features'), h('div', {}, [...d.features, ...d.traits].map((f) => h('details', {}, h('summary', { style: 'min-height:36px' }, f.name, f.homebrew ? h('span', { class: 'pill hb' }, 'homebrew') : null), h('p', { class: 'small' }, f.desc)))),
    d.feats.length ? h('p', { class: 'small' }, h('b', {}, 'Feats: '), d.feats.map((f) => srd.feats[f]?.name + (srd.feats[f]?.homebrew ? ' (homebrew)' : '')).join(', ')) : null,
    quirks?.length ? h('div', { class: 'card tight' }, h('b', {}, 'Curious items'), quirks.map((q) => h('p', { class: 'small' }, q.name + ': ' + q.desc))) : null,
    h('p', { class: 'small muted' }, sheet.quirk || '', runQuirk ? ` Today, ${shortName(sheet.name)} ${runQuirk}.` : ''),
    sheet.backstory ? h('details', {}, h('summary', {}, 'Backstory'), h('p', { class: 'small' }, sheet.backstory)) : null);
}
const resName = (k) => ({ secondWind: 'Second Wind', actionSurge: 'Action Surge', bardicInspiration: 'Bardic Inspiration', channelDivinity: 'Channel Divinity', arcaneRecovery: 'Arcane Recovery', luck: 'Luck points', heroicInspiration: 'Heroic Inspiration', breathWeapon: 'Breath Weapon', stonesEndurance: "Stone's Endurance", adrenalineRush: 'Adrenaline Rush', relentless: 'Relentless Endurance', gambitDice: 'Gambit dice', lattice: 'Lattice' })[k] || k;

// ---------- dice tray ----------
function openTray() {
  APP.overlay = overlay(() => trayView(), () => store.save('tray', 'tray', { ...APP.tray, history: [] }));
  render();
}
function trayRoll(extra = {}) {
  const t = APP.tray;
  const sides = t.sides, count = sides === 20 && t.mode ? 1 : t.count;
  let dice = [], kept;
  if (sides === 20 && t.mode) { const a = cryptoDie(20), b = cryptoDie(20); dice = [a, b]; kept = t.mode === 'adv' ? Math.max(a, b) : Math.min(a, b); }
  else { for (let i = 0; i < count; i++) dice.push(cryptoDie(sides)); kept = dice.reduce((s, x) => s + x, 0); }
  const total = kept + t.mod;
  const text = `${count}d${sides}${t.mod ? fmt(t.mod) : ''}${t.mode ? ' (' + (t.mode === 'adv' ? 'advantage' : 'disadvantage') + ')' : ''}: [${dice.join(', ')}]${t.mode ? ' keep ' + kept : ''} ${t.mod ? fmt(t.mod) : ''} = ${total}`;
  t.last = { sides, total, kept, dice, text, mod: t.mod };
  t.history.unshift(text);
  render();
}
function trayView() {
  const t = APP.tray; const tr = t.tracker;
  const step = (label, get, set, min = 0, max = 99) => h('div', { class: 'stepper' }, h('span', { class: 'grow' }, label), btn('−', () => { set(Math.max(min, get() - 1)); render(); }, '', { 'aria-label': 'decrease ' + label }), h('b', {}, get()), btn('+', () => { set(Math.min(max, get() + 1)); render(); }, '', { 'aria-label': 'increase ' + label }));
  return h('div', {},
    h('h2', {}, 'Dice tray'),
    h('div', { class: 'dice' }, [4, 6, 8, 10, 12, 20, 100].map((s) => h('button', { type: 'button', 'aria-pressed': String(t.sides === s), onclick: () => { t.sides = s; render(); } }, 'd' + s))),
    step('How many', () => t.count, (x) => { t.count = x; }, 1, 20),
    step('Modifier', () => t.mod, (x) => { t.mod = x; }, -10, 20),
    t.sides === 20 ? [h('label', {}, 'Advantage ', whatsThis('advantage')), seg(t.mode, [[null, 'Normal'], ['adv', 'Advantage'], ['dis', 'Disadvantage']], (m) => { t.mode = m; render(); }, 'Advantage')] : null,
    h('div', { style: 'margin:10px 0' }, btn('Roll', () => trayRoll(), 'primary bigroll')),
    t.last ? h('div', { class: 'result', 'aria-live': 'assertive' }, t.last.total) : null,
    t.last ? h('p', { class: 'center small' }, t.last.text) : null,
    t.last && t.last.sides === 20 ? btn(`Spend a Luck point and roll again, take the better (${tr.luck} left)`, () => {
      if (tr.luck <= 0) { toast('No luck points left.'); return; }
      tr.luck--; const again = cryptoDie(20) + t.last.mod; const best = Math.max(again, t.last.total);
      t.history.unshift(`Luck reroll: ${again}. Keeping ${best}.`); t.last = { ...t.last, total: best, text: `Luck reroll: ${again} vs ${t.last.total}. Keeping ${best}.` }; render();
    }, 'block', { disabled: tr.luck <= 0 }) : null,
    h('h3', {}, 'History'), h('div', { class: 'history' }, t.history.slice(0, 40).map((x) => h('div', {}, x))),
    h('h3', {}, 'Resource tracker'),
    step(`HP (max ${tr.hpMax})`, () => tr.hp, (x) => { tr.hp = x; }, 0, 999), step('Max HP', () => tr.hpMax, (x) => { tr.hpMax = x; }, 1, 999),
    step(`Luck points (max ${tr.luckMax})`, () => tr.luck, (x) => { tr.luck = x; }), step('Max luck', () => tr.luckMax, (x) => { tr.luckMax = x; }),
    step(`Bardic Inspiration (max ${tr.inspMax})`, () => tr.insp, (x) => { tr.insp = x; }), step('Max inspiration', () => tr.inspMax, (x) => { tr.inspMax = x; }),
    [0, 1, 2].map((i) => [step(`Level ${i + 1} slots used (of ${tr.slotsMax[i]})`, () => tr.slots[i], (x) => { tr.slots[i] = Math.min(x, tr.slotsMax[i]); }), step(`Level ${i + 1} slots max`, () => tr.slotsMax[i], (x) => { tr.slotsMax[i] = x; })]),
    h('div', { class: 'row', style: 'margin-top:8px' }, btn('Long rest: refill everything', () => { tr.hp = tr.hpMax; tr.luck = tr.luckMax; tr.insp = tr.inspMax; tr.slots = [0, 0, 0]; toast('Rested. Everything refilled.'); render(); }, 'primary'), whatsThis('longRest')),
    APP.S ? btn('Load numbers from my character', () => {
      const S = APP.S; const seat = S.seats.find((s) => s.id === activeSeat()) || S.seats[0]; const d = APP.game.ctx.derived(S, seat.charId); const rt = S.chars[seat.charId];
      Object.assign(tr, { hp: rt.hp, hpMax: d.hpMax, luckMax: d.resources.luck?.max || 0, luck: d.resources.luck ? d.resources.luck.max - (rt.res.luck || 0) : 0, inspMax: d.resources.bardicInspiration?.max || 0, insp: d.resources.bardicInspiration ? d.resources.bardicInspiration.max - (rt.res.bardicInspiration || 0) : 0, slotsMax: [0, 1, 2].map((i) => d.slots[i] || 0), slots: [0, 1, 2].map((i) => rt.slotsUsed[i] || 0) });
      render();
    }, 'block') : null,
    h('p', { class: 'small muted' }, 'Tray rolls use your device\'s secure random numbers with rejection sampling, so every face is equally likely. They don\'t change the story; they\'re for your own table.'));
}

// ---------- roster ----------
function rosterScreen() {
  const f = APP.roster; const srd = APP.catalog.srd;
  const list = allSheets().filter((s) => (!f.cls || s.class === f.cls) && (!f.role || s.role === f.role));
  return [
    backBar('Characters'),
    h('div', { class: 'row' },
      h('select', { 'aria-label': 'Filter by class', class: 'grow', style: 'width:auto', onchange: (e) => { f.cls = e.target.value; render(); } }, h('option', { value: '' }, 'All classes'), Object.entries(srd.classes).map(([k, c]) => h('option', { value: k, selected: f.cls === k }, c.name))),
      h('select', { 'aria-label': 'Filter by role', class: 'grow', style: 'width:auto', onchange: (e) => { f.role = e.target.value; render(); } }, h('option', { value: '' }, 'All roles'), ROLES.map((r) => h('option', { value: r, selected: f.role === r }, r))),
      h('select', { 'aria-label': 'Preview level', class: 'grow', style: 'width:auto', onchange: (e) => { f.level = +e.target.value; render(); } }, [1, 2, 3, 4, 5].map((l) => h('option', { value: l, selected: f.level === l }, 'Level ' + l)))),
    btn('+ New character', () => { APP.edit = blankSheet(); go('editor'); }, 'primary block'),
    list.map((s) => {
      const d = derive(s, srd, f.level);
      return h('div', { class: 'card tight' }, h('div', { class: 'row' }, h('div', { class: 'grow' }, h('b', {}, s.name), h('div', { class: 'small muted' }, `${d.speciesName} ${d.className}${d.subclassName ? ' (' + d.subclassName + ')' : ''} · ${s.role} · HP ${d.hpMax} · AC ${d.ac}`), h('div', { class: 'small' }, s.quirk || '')),
        btn('View', () => { APP.overlay = overlay(() => h('div', {}, sheetDetails(s, d), h('div', { class: 'row' }, s.template ? btn('Make an editable copy', () => { APP.edit = { ...JSON.parse(JSON.stringify(s)), id: s.id + '-' + Date.now().toString(36), name: s.name + ' (copy)', template: false, pack: undefined }; go('editor'); }, 'block') : [btn('Edit', () => { APP.edit = JSON.parse(JSON.stringify(s)); go('editor'); }), btn('Delete', async () => { if (confirm(`Delete ${s.name}?`)) { await store.deleteSheet(s.id); await rebuildCatalog(); APP.overlay = null; render(); } }, 'danger')]))); render(); })));
    })
  ];
}
function blankSheet() { return { id: 'pc-' + Date.now().toString(36), name: 'New Hero', pronouns: 'they', species: 'human', class: 'fighter', subclass: 'champion', background: 'soldier', skills: ['athletics', 'intimidation'], weapons: ['longsword'], armor: 'chainMail', shield: true, role: 'tank', personality: { bravery: 5, honesty: 5, greed: 5, curiosity: 5, caution: 5, loyalty: 5 }, banter: {}, cantrips: {}, spells: {} }; }

function editorScreen() {
  const s = APP.edit; const srd = APP.catalog.srd;
  const cls = srd.classes[s.class];
  const set = (k, v) => { s[k] = v; if (k === 'class') { s.subclass = Object.keys(srd.classes[v].subclasses)[0]; s.cantrips = {}; s.spells = {}; s.scores = null; } if (k === 'background' || k === 'species') s.scores = s.scores; render(); };
  const full = completeSheet({ ...s, scores: s.scores || undefined }, srd);
  const errs = validateSheet(full, srd);
  const multi = (label, all, sel, onchange, names = (x) => x) => h('details', { class: 'card tight' }, h('summary', { style: 'min-height:44px;display:flex;align-items:center' }, `${label} (${sel.length})`), h('div', { class: 'list2' }, all.map((k) => h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: sel.includes(k), onchange: (e) => { onchange(e.target.checked ? [...sel, k] : sel.filter((x) => x !== k)); } }), names(k)))));
  const spellList = (lvl) => Object.entries(srd.spells).filter(([, sp]) => (lvl === 0 ? sp.level === 0 : sp.level > 0) && sp.classes.includes(s.class)).map(([k]) => k);
  return [
    backBar('Edit character', 'roster'),
    h('label', { for: 'nm' }, 'Name'), h('input', { id: 'nm', value: s.name, oninput: (e) => { s.name = e.target.value; } }),
    h('label', {}, 'Pronouns'), h('select', { onchange: (e) => set('pronouns', e.target.value) }, ['she', 'he', 'they'].map((p) => h('option', { selected: s.pronouns === p }, p))),
    h('label', {}, 'Species'), h('select', { onchange: (e) => set('species', e.target.value) }, Object.entries(srd.species).map(([k, v]) => h('option', { value: k, selected: s.species === k }, v.name))),
    h('label', {}, 'Class'), h('select', { onchange: (e) => set('class', e.target.value) }, Object.entries(srd.classes).map(([k, v]) => h('option', { value: k, selected: s.class === k }, v.name))),
    h('label', {}, 'Subclass (level 3)'), h('select', { onchange: (e) => set('subclass', e.target.value) }, Object.entries(cls.subclasses).map(([k, v]) => h('option', { value: k, selected: s.subclass === k }, v.name + (v.homebrew ? ' (homebrew)' : '')))),
    h('label', {}, 'Background'), h('select', { onchange: (e) => set('background', e.target.value) }, Object.entries(srd.backgrounds).map(([k, v]) => h('option', { value: k, selected: s.background === k }, v.name + (v.homebrew ? ' (homebrew)' : '')))),
    h('label', {}, 'Ability scores ', h('span', { class: 'small muted' }, '(standard array + background, or set your own)')),
    h('div', { class: 'stats' }, srd.abilities.map((a) => h('div', { class: 'stat' }, h('small', {}, a.toUpperCase()), h('input', { type: 'number', min: 3, max: 20, value: full.scores[a], 'aria-label': srd.abilityNames[a], onchange: (e) => { s.scores = { ...full.scores, [a]: +e.target.value }; render(); } })))),
    btn('Reset to standard array', () => { s.scores = null; render(); }, 'ghost'),
    h('label', {}, 'Role'), h('select', { onchange: (e) => set('role', e.target.value) }, ROLES.map((r) => h('option', { selected: s.role === r }, r))),
    h('label', {}, 'Armor'), h('select', { onchange: (e) => set('armor', e.target.value) }, Object.entries(srd.armor).map(([k, v]) => h('option', { value: k, selected: s.armor === k }, v.name))),
    h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: !!s.shield, onchange: (e) => set('shield', e.target.checked) }), 'Shield'),
    multi('Skills', Object.keys(srd.skills), s.skills || [], (v) => set('skills', v), skillName),
    multi('Weapons', Object.keys(srd.weapons).filter((w) => w !== 'unarmed'), s.weapons || [], (v) => set('weapons', v), (k) => srd.weapons[k].name),
    cls.caster ? [multi('Cantrips (level 1)', spellList(0), s.cantrips?.[1] || [], (v) => set('cantrips', { ...s.cantrips, 1: v }), (k) => srd.spells[k].name),
      [1, 2, 3, 4, 5].map((L) => multi(`Spells added at level ${L}`, spellList(1), s.spells?.[L] || [], (v) => set('spells', { ...s.spells, [L]: v }), (k) => `${srd.spells[k].name} (L${srd.spells[k].level})`))] : null,
    h('h3', {}, 'Personality (0-10)'), Object.keys(s.personality).map((k) => h('label', { class: 'chk' }, h('span', { style: 'min-width:6em' }, k), h('input', { type: 'range', min: 0, max: 10, value: s.personality[k], oninput: (e) => { s.personality[k] = +e.target.value; } }))),
    h('label', {}, 'Quirk'), h('input', { value: s.quirk || '', oninput: (e) => { s.quirk = e.target.value; } }),
    h('label', {}, 'Backstory'), h('textarea', { oninput: (e) => { s.backstory = e.target.value; } }, s.backstory || ''),
    h('h3', {}, 'Banter (one line per row)'), ['enter', 'plan', 'lie', 'treasure', 'allyHurt', 'enemyDown', 'idle', 'retreat'].map((ev) => [h('label', {}, ev), h('textarea', { oninput: (e) => { s.banter = { ...s.banter, [ev]: e.target.value.split('\n').map((x) => x.trim()).filter(Boolean) }; } }, (s.banter?.[ev] || []).join('\n'))]),
    errs.length ? h('div', { class: 'card', role: 'alert' }, h('b', {}, 'Rules check: '), h('ul', { class: 'small' }, errs.slice(0, 8).map((e) => h('li', {}, e)))) : h('p', { class: 'small', style: 'color:var(--good)' }, 'Passes the rules check for levels 1 to 5.'),
    h('div', { style: 'margin:16px 0 30px' }, btn('Save character', async () => { if (!s.name.trim()) { toast('Give them a name.'); return; } const out = completeSheet({ ...s, scores: s.scores || undefined }, srd); out.template = false; delete out.pack; await store.saveSheet(out); await rebuildCatalog(); toast('Saved.'); go('roster'); }, 'primary block'))
  ];
}

// ---------- settings ----------
function settingsScreen() {
  const st = APP.settings;
  const toggle = (k, label, explain) => h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: !!st[k], onchange: async (e) => { st[k] = e.target.checked; await saveSettings(); if (k === 'ambient') { if (st.ambient) ambientStart(st.volume); else ambientStop(); } if (k === 'tts' && !st.tts) stopSpeaking(); if (APP.S && (k === 'debug' || k === 'beginner')) applySettingCmd({ [k]: st[k] }); render(); } }), label, explain ? h('span', { class: 'small muted' }, ' ' + explain) : null);
  return [
    backBar('Settings', APP.returnTo || 'home'),
    h('h2', {}, 'Play'),
    toggle('beginner', 'Beginner mode', '(rule explainers and roll previews)'),
    h('label', {}, 'Default chaos dial'), seg(st.chaos, [['authored', 'Authored'], ['balanced', 'Balanced'], ['surprising', 'Surprising']], async (v) => { st.chaos = v; await saveSettings(); render(); }, 'Chaos dial'),
    h('label', {}, 'Computer speed'), seg(st.speed, [['normal', 'Normal'], ['fast', 'Fast'], ['instant', 'Instant']], async (v) => { st.speed = v; await saveSettings(); render(); }, 'Computer speed'),
    toggle('pauseComputer', 'Pause before computer turns'),
    toggle('showSeed', 'Show the seed'),
    APP.S ? [h('label', {}, 'Decision mode (2+ human players)'), h('select', { onchange: (e) => { applySettingCmd({ decision: e.target.value }); toast('Decision mode updated.'); } }, [['vote', 'Vote'], ['rotate', 'Rotating leader'], ['single', 'Single leader (seat 1)']].map(([v, l]) => h('option', { value: v, selected: APP.S.settings.decision === v }, l)))] : null,
    h('h2', {}, 'Extras'),
    toggle('tts', 'Read narration aloud', '(uses your device\'s voice)'),
    toggle('ambient', 'Ambient sound'),
    h('label', {}, 'Volume'), h('input', { type: 'range', min: 0, max: 1, step: 0.05, value: st.volume, oninput: async (e) => { st.volume = +e.target.value; ambientVolume(st.volume); await saveSettings(); } }),
    h('label', {}, 'Theme'), seg(st.theme, [['auto', 'Auto'], ['dark', 'Dark'], ['light', 'Light']], async (v) => { st.theme = v; await saveSettings(); render(); }, 'Theme'),
    toggle('debug', 'Debug mode', '(shows hidden rolls and story slots)'),
    aiSettings(st),
    h('h2', {}, 'Packs'),
    h('form', { class: 'card', autocomplete: 'off', onsubmit: unlockPack },
      h('label', { for: 'pk' }, 'Unlock a pack'), h('input', { id: 'pk', name: 'pk', type: 'password', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' }),
      h('div', { style: 'margin-top:8px' }, h('button', { type: 'submit', class: 'primary' }, 'Unlock'))),
    APP.packs.map((p, i) => h('div', { class: 'card tight row' }, h('div', { class: 'grow' }, `Pack ${i + 1}: ${p.content.characters?.length || 0} character(s), ${p.content.companions?.length || 0} companion(s)`),
      btn('Forget this pack on this device', async () => { if (confirm('Forget this pack on this device? You can unlock it again with the passkey.')) { await store.forgetPack(p.id); await rebuildCatalog(); render(); } }, 'danger'))),
    h('h2', {}, 'Saves'),
    btn('Export all saves and characters (JSON)', async () => download('table-saves.json', await store.exportAll()), 'block'),
    h('label', {}, 'Import saves (JSON)'), h('input', { type: 'file', accept: 'application/json,.json', onchange: importFile }),
    h('h2', {}, 'Tuning'),
    h('details', { class: 'card' }, h('summary', {}, `Phrases the DM didn't understand (${APP.unmatched.length})`), h('ul', { class: 'small' }, APP.unmatched.slice(-50).map((u) => h('li', {}, u))), btn('Clear', async () => { APP.unmatched = []; await store.save('unmatched', 'unmatched', []); render(); }, 'ghost'))
  ];
}
async function unlockPack(e) {
  e.preventDefault();
  const input = e.target.elements.pk; const pass = input.value; input.value = '';
  if (!pass) return;
  toast('Trying the passkey…', 1500);
  try {
    const res = await unlockWithPasskey(pass, APP.packIndex.packs || [], (id) => fetchJSON(`packs/${id}.pack.json`), { srd: APP.base.srd, campaigns: APP.base.campaigns, rosterIds: APP.base.roster.characters.map((c) => c.id) });
    if (!res.unlocked.length) { toast('That passkey didn\'t unlock anything.'); return; }
    for (const p of res.unlocked) await store.savePack(p.id, p.content);
    await rebuildCatalog();
    toast(`Unlocked: ${res.characters} character(s) and ${res.companions} companion(s) added.`, 4000);
    render();
  } catch (err) { toast('That passkey didn\'t unlock anything.'); }
}
async function importFile(e) {
  const f = e.target.files[0]; if (!f) return;
  try {
    const blob = JSON.parse(await f.text());
    if (blob.format === 'tabletop-game') { await store.saveGame('auto', { title: 'Imported', initOpts: blob.initOpts, log: blob.log, state: blob.state }); APP.hasAuto = true; toast('Game imported. Use Continue on the title screen.'); }
    else { const n = await store.importAll(blob); await rebuildCatalog(); toast(`Imported ${n} item(s).`); }
    render();
  } catch (err) { toast('That file could not be imported: ' + err.message, 4000); }
}
function download(name, obj) {
  const a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify(obj, null, 1)], { type: 'application/json' })), download: name });
  document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}

// ---------- about ----------
function aboutScreen() {
  const srd = APP.catalog.srd;
  const hb = [];
  for (const c of Object.values(srd.classes)) for (const [k, sc] of Object.entries(c.subclasses)) if (sc.homebrew) hb.push(`${sc.name} (${c.name} subclass)`);
  for (const f of Object.values(srd.feats)) if (f.homebrew) hb.push(`${f.name} (feat)`);
  for (const b of Object.values(srd.backgrounds)) if (b.homebrew) hb.push(`${b.name} (background)`);
  return [
    backBar('About and credits'),
    h('div', { class: 'card' }, h('h2', {}, 'Credits'), h('p', {}, SRD_CREDIT), h('p', {}, h('a', { href: 'https://creativecommons.org/licenses/by/4.0/', rel: 'noopener noreferrer' }, 'Creative Commons Attribution 4.0 (CC BY 4.0)'))),
    h('div', { class: 'card' }, h('h2', {}, 'Original content'), h('p', {}, 'Campaigns, characters, and story text are original. Rules entries not found in the SRD 5.2 are original homebrew with their own names and wording, marked "homebrew" in the game:'), h('ul', {}, [...hb, 'Frozen (condition)', 'No-death house rule: three failed death saves take a character out of the fight; they wake afterward with 1 HP', 'Quirky trinkets', 'Flask of winter water (item)'].map((x) => h('li', {}, x)))),
    h('div', { class: 'card' }, h('h2', {}, 'Privacy'), h('p', {}, 'No analytics or tracking. Characters, saves, and settings are kept in this browser. When you are signed in on your studio page they are also saved to your own account online, so they are safe and follow you to other devices; nobody else can open them. AI keys and unlocked packs stay on each device. The optional Smarter DM (off unless you turn it on in Settings) sends the words you type, the current scene, and the options on screen straight to the AI company whose API key you entered (Anthropic, OpenAI, or Google), with character names swapped for their class; nothing else. There is no game server in between.')),
    h('div', { class: 'card' }, h('h2', {}, 'Rating'), h('p', {}, 'PG-13: comedy, grit, and suspense. No gore.'))
  ];
}

boot();

function applySettingCmd(patch) { const cmd = { t: 'settings', patch }; APP.S = APP.game.reduce(APP.S, cmd); APP.cmdLog.push(cmd); }
