/* Settings (commissioner only): league, season, scoring, money, Vegas, players, access.
 * Everyone else sees the sign-in form here. */

import { h, clear, field, sheet, confirmSheet, emptyState } from './ui.js';
import { TIEBREAKERS, pointsTable, ordinal, computeStandings, vegasWinner, seasonClash } from './scoring.js';
import { formatMoney, parseMoney } from './money.js';
import { fmtDate, download } from './ui.js';
import { parseResults, planImport, TEMPLATE } from './import.js';

export function render(root, ctx) {
  const { state } = ctx;
  root.append(h('h2', { text: 'Settings' }));
  if (state.mode === 'demo') root.append(demoPanel(ctx));
  if (state.role !== 'admin') {
    renderSignIn(root, ctx);
    return;
  }
  root.append(settingsForm(root, ctx));
  root.append(seasonsPanel(ctx));
  root.append(playersPanel(ctx));
  root.append(accessPanel(ctx));
  root.append(h('section', { class: 'fam-card lg-panel' },
    h('h3', { text: 'Account' }),
    h('p', { class: 'lg-hint', text: 'Signed in as ' + (state.user && state.user.email ? state.user.email : 'commissioner') + '.' }),
    h('button', { class: 'fam-btn fam-btn--outline', type: 'button', onclick: async () => { await ctx.api.signOut(); ctx.toast('Signed out.'); } }, 'Sign out')));
}

/* ---------- Accounts: members, scorekeepers, commissioner ----------
 * Members start out signed in anonymously (the join code is what lets them in). Making an account
 * keeps their place on any device; it grants nothing more. Commissioner and scorekeeper rights come
 * only from the UIDs listed on the league (adminUids / scorekeeperUids). */

/** opts.signInOnly: the join screen's "already have an account" form. */
export function renderSignIn(root, ctx, opts = {}) {
  const { state } = ctx;
  const signedIn = state.user && !state.user.anonymous;
  const signOutBtn = () => h('button', { class: 'fam-btn fam-btn--outline', type: 'button', onclick: async () => { await ctx.api.signOut(); ctx.toast('Signed out.'); } }, 'Sign out');
  if (signedIn && state.role === 'scorekeeper') {
    root.append(h('section', { class: 'fam-card lg-panel' },
      h('h3', { text: 'Scorekeeper' }),
      h('p', { text: 'You can score and post league nights from the Night tab. Settings and money are for the commissioner.' }),
      signOutBtn()));
    return;
  }
  if (signedIn) {
    root.append(h('section', { class: 'fam-card lg-panel' },
      h('h3', { text: 'Your account' }),
      h('p', null, 'Signed in as ', h('b', { text: state.user.email || 'a member' }), '. Sign in with this email on any phone or computer to follow the league there.'),
      h('details', { class: 'lg-acct-id' },
        h('summary', { text: 'Helping run the league?' }),
        h('p', { class: 'lg-hint', text: 'Send the commissioner this account ID. They can make you a scorekeeper or a commissioner; an account on its own can only read the league.' }),
        h('p', { class: 'lg-code', text: state.user.uid })),
      signOutBtn()));
    return;
  }

  const demo = state.mode === 'demo';
  let mode = opts.signInOnly ? 'signin' : 'create';
  const panel = h('section', { class: 'fam-card lg-panel lg-form' });
  root.append(panel);
  draw();

  function draw() {
    clear(panel);
    const email = h('input', { type: 'email', autocomplete: mode === 'create' ? 'email' : 'username', required: true });
    const pw = h('input', { type: 'password', autocomplete: mode === 'create' ? 'new-password' : 'current-password', required: true, minlength: mode === 'create' ? 6 : null });
    const pw2 = h('input', { type: 'password', autocomplete: 'new-password', required: true });
    const err = h('p', { class: 'lg-error', role: 'alert' });
    const btn = h('button', { class: 'fam-btn lg-wide', type: 'submit' }, mode === 'create' ? 'Create account' : 'Sign in');
    const switcher = (label, to) => h('button', { class: 'lg-linkbtn', type: 'button', onclick: () => { mode = to; draw(); } }, label);

    const form = h('form', { onsubmit: async (e) => {
      e.preventDefault();
      err.textContent = ''; btn.disabled = true;
      try {
        if (mode === 'create') {
          if (pw.value.length < 6) throw Object.assign(new Error('Use a password of at least 6 characters.'), { code: 'short' });
          if (pw.value !== pw2.value) throw Object.assign(new Error('The two passwords don\'t match.'), { code: 'mismatch' });
          await ctx.api.createAccount(email.value, pw.value);
          ctx.toast('Account created. You\'re all set.');
        } else {
          await ctx.api.signIn(email.value, pw.value);
          ctx.toast('Signed in.');
          if (location.hash !== '#settings') location.hash = '#settings';
        }
      } catch (ex) { err.textContent = friendlyAuthError(ex); }
      finally { btn.disabled = false; }
    } });

    if (mode === 'create') {
      form.append(
        h('h3', { text: 'Make an account' }),
        h('p', { class: 'lg-hint', text: demo
          ? 'Demo: makes a pretend member account on this device. Nothing is sent anywhere.'
          : 'Keep up with the league on any phone or computer: sign in there with the same email. An account only lets you follow the league; the commissioner decides who can change things.' }),
        field('Email', email), field('Password', pw, 'At least 6 characters.'), field('Password again', pw2), err, btn,
        h('p', { class: 'lg-hint' }, 'Already have an account? ', switcher('Sign in', 'signin'), '.'));
    } else {
      const forgot = h('button', { class: 'lg-linkbtn', type: 'button', onclick: async () => {
        err.textContent = '';
        if (!email.value.trim()) { err.textContent = 'Type your email above first, then tap "Forgot your password?"'; email.focus(); return; }
        try { await ctx.api.resetPassword(email.value); ctx.toast('Check your email for a link to set a new password.'); }
        catch (ex) { err.textContent = friendlyAuthError(ex); }
      } }, 'Forgot your password?');
      form.append(
        h('h3', { text: 'Sign in' }),
        h('p', { class: 'lg-hint', text: demo
          ? 'Demo: any email and password signs you in as the commissioner. Nothing is sent anywhere.'
          : 'Members, scorekeepers and the commissioner all sign in here.' }),
        field('Email', email), field('Password', pw), err, btn,
        h('p', { class: 'lg-hint' }, forgot),
        opts.signInOnly ? null : h('p', { class: 'lg-hint' }, 'New here? ', switcher('Make an account', 'create'), '.'));
    }
    panel.append(form);
  }
}

function friendlyAuthError(ex) {
  const code = (ex && ex.code) || '';
  if (code === 'short' || code === 'mismatch') return ex.message;
  if (/email-already-in-use|credential-already-in-use/.test(code)) return 'That email already has an account. Tap Sign in instead.';
  if (/weak-password/.test(code)) return 'Use a password of at least 6 characters.';
  if (/invalid-email/.test(code)) return 'That email address doesn\'t look right.';
  if (/invalid-credential|wrong-password|user-not-found/.test(code)) return 'That email and password didn\'t match.';
  if (/operation-not-allowed|admin-restricted-operation/.test(code)) return 'Accounts aren\'t switched on for this league yet. Ask the commissioner.';
  if (/too-many-requests/.test(code)) return 'Too many tries. Wait a few minutes and try again.';
  if (/network/.test(code)) return 'No signal. This needs a connection.';
  return (ex && ex.message) || 'That didn\'t work. Try again.';
}

/* ---------- Demo panel ---------- */

function demoPanel(ctx) {
  const roles = [['member', 'Member'], ['scorekeeper', 'Scorekeeper'], ['admin', 'Commissioner']];
  return h('section', { class: 'fam-card lg-panel lg-demo' },
    h('h3', { text: 'Demo mode' }),
    h('p', { text: 'This is sample data saved only on this device. Once the league\'s Firebase project is set up, the real league replaces it.' }),
    h('fieldset', { class: 'lg-seg' },
      h('legend', { text: 'View the app as' }),
      roles.map(([r, label]) => h('label', { class: 'lg-seg__opt' },
        h('input', { type: 'radio', name: 'demo-role', value: r, checked: ctx.state.role === r, onchange: () => { ctx.api.setDemoRole(r); ctx.toast('Viewing as ' + label.toLowerCase() + '.'); } }),
        h('span', { text: label })))),
    h('button', { class: 'fam-btn fam-btn--outline', type: 'button', onclick: async () => {
      if (!(await confirmSheet('Reset the demo?', 'Puts the sample league back the way it started. Only demo data on this device is affected.', 'Reset'))) return;
      window.Family.store.remove('league:draft');
      ctx.api.resetDemo(); ctx.toast('Demo data reset.');
    } }, 'Reset demo data'));
}

/* ---------- League settings form ---------- */

const money = (cents) => (cents ? (cents / 100).toFixed(2) : '');

function settingsForm(root, ctx) {
  const s = ctx.settings;
  const markDirty = () => root.setAttribute('data-dirty', '1');
  const I = (attrs) => h('input', attrs);
  const num = (value, extra) => I({ type: 'number', inputmode: 'decimal', value: String(value), ...extra });
  const cash = (cents) => I({ type: 'text', inputmode: 'decimal', autocomplete: 'off', value: money(cents), placeholder: '0.00' });

  // League and season
  const name = I({ type: 'text', maxlength: 60, value: s.name, required: true });
  const label = I({ type: 'text', maxlength: 40, value: s.season.label });
  const start = I({ type: 'date', value: s.season.start });
  const end = I({ type: 'date', value: s.season.end });
  const nights = num(s.season.nights, { min: 0, max: 200, step: 1 });
  const drop = num(s.season.dropWorst, { min: 0, max: 50, step: 1 });
  const dropAbs = I({ type: 'checkbox', checked: s.season.dropIncludesAbsences });
  const defTime = I({ type: 'time', value: s.schedule.defaultTime });
  const dur = num(s.schedule.durationMinutes / 60, { min: 0.5, max: 24, step: 0.5 });

  // Scoring
  const preset = h('fieldset', { class: 'lg-seg' }, h('legend', { text: 'Points system' }),
    [['table', 'Points table'], ['formula', 'Formula'], ['linear', 'Players − place + 1']].map(([v, l]) =>
      h('label', { class: 'lg-seg__opt' }, h('input', { type: 'radio', name: 'preset', value: v, checked: s.scoring.preset === v }), h('span', { text: l }))));
  const table = I({ type: 'text', inputmode: 'decimal', value: s.scoring.table.join(', ') });
  const k = num(s.scoring.formulaK, { min: 1, max: 1000, step: 'any' });
  const att = num(s.scoring.attendanceBonus, { min: 0, step: 'any' });
  const ko = num(s.scoring.knockoutBonus, { min: 0, step: 'any' });
  const trackKo = I({ type: 'checkbox', checked: s.scoring.trackKnockouts });
  const cashPlaces = num(s.scoring.cashPlaces, { min: 0, max: 50, step: 1 });
  const tbState = s.scoring.tiebreakers.slice();
  const tbList = h('ol', { class: 'lg-tb' });
  const drawTb = () => {
    const all = tbState.concat(Object.keys(TIEBREAKERS).filter(x => !tbState.includes(x)));
    tbList.replaceChildren(...all.map(key => {
      const on = tbState.includes(key);
      const i = tbState.indexOf(key);
      return h('li', { class: on ? '' : 'is-off' },
        h('label', null, h('input', { type: 'checkbox', checked: on, onchange: (e) => {
          if (e.target.checked) tbState.push(key); else tbState.splice(tbState.indexOf(key), 1);
          markDirty(); drawTb();
        } }), h('span', { text: TIEBREAKERS[key].label })),
        on && i > 0 ? h('button', { class: 'fam-btn fam-btn--quiet', type: 'button', 'aria-label': 'Move ' + TIEBREAKERS[key].label + ' up', onclick: () => {
          [tbState[i - 1], tbState[i]] = [tbState[i], tbState[i - 1]]; markDirty(); drawTb();
        } }, '↑') : null);
    }));
  };
  drawTb();
  const preview = h('p', { class: 'lg-hint', 'aria-live': 'polite' });

  // Money
  const buyIn = cash(s.money.buyInCents);
  const rebuy = cash(s.money.rebuyCents);
  const addOn = cash(s.money.addOnCents);
  const minNights = num(s.season.minNights, { min: 0, max: 200, step: 1 });
  const dues = cash(s.money.duesCents);
  const sched = h('select', null, [['none', 'No dues'], ['season', 'Once a season'], ['monthly', 'Every month'], ['nightly', 'Each night played']]
    .map(([v, l]) => h('option', { value: v, selected: s.money.duesSchedule === v }, l)));
  const vegasEach = cash(s.money.vegasPerNightCents);
  const vegasTarget = cash(s.money.vegasTargetCents);
  const split = I({ type: 'text', inputmode: 'decimal', value: s.money.payoutSplit.join(', ') });
  const roundTo = h('select', null, [[1, 'To the cent'], [100, 'Whole dollars'], [500, 'Nearest $5'], [1000, 'Nearest $10']]
    .map(([v, l]) => h('option', { value: String(v), selected: s.money.payoutRoundCents === v }, l)));

  // Vegas
  const method = h('fieldset', { class: 'lg-seg' }, h('legend', { text: 'Who wins the Vegas prize' }),
    [['points', 'Points leader'], ['finalNight', 'Winner of a final night']].map(([v, l]) =>
      h('label', { class: 'lg-seg__opt' }, h('input', { type: 'radio', name: 'vmethod', value: v, checked: s.vegas.method === v }), h('span', { text: l }))));
  const finalEv = h('select', null, h('option', { value: '' }, '(Pick the final night)'),
    ctx.state.events.slice().sort((a, b) => a.date.localeCompare(b.date)).map(e => h('option', { value: e.id, selected: s.vegas.finalEventId === e.id }, fmtDate(e.date) + (e.host ? ' · ' + e.host : ''))));

  const err = h('p', { class: 'lg-error', role: 'alert' });
  const listNums = (text) => text.split(/[,\s]+/).filter(Boolean).map(Number);

  function collect() {
    const problems = [];
    const c = (input, label) => { const v = input.value.trim() ? parseMoney(input.value) : 0; if (v == null || v < 0) problems.push(label + ' isn\'t a money amount.'); return v || 0; };
    const tableVals = listNums(table.value);
    if (tableVals.some(x => !Number.isFinite(x) || x < 0)) problems.push('The points table needs numbers separated by commas.');
    else if (!tableVals.length && ((preset.querySelector('input:checked') || {}).value || 'table') === 'table') problems.push('The points table is empty, so every place would score 0. Add points for at least 1st place, or pick another points system.');
    const splitVals = listNums(split.value);
    if (splitVals.some(x => !Number.isFinite(x) || x < 0)) problems.push('The payout split needs numbers separated by commas.');
    else if (splitVals.length && splitVals.reduce((a, b) => a + b, 0) !== 100) problems.push('The payout split should add up to 100.');
    if (start.value && end.value && end.value < start.value) problems.push('The season ends before it starts.');
    const out = {
      name: name.value.trim(),
      season: { label: label.value.trim(), start: start.value, end: end.value, nights: Number(nights.value), dropWorst: Number(drop.value), dropIncludesAbsences: dropAbs.checked, minNights: Number(minNights.value) || 0 },
      schedule: { defaultTime: defTime.value || '19:00', durationMinutes: Math.round((Number(dur.value) || 4) * 60) },
      scoring: {
        preset: (preset.querySelector('input:checked') || {}).value || 'table',
        table: tableVals, formulaK: Number(k.value) || 10, attendanceBonus: Number(att.value) || 0, knockoutBonus: Number(ko.value) || 0,
        trackKnockouts: trackKo.checked, cashPlaces: Number(cashPlaces.value), tiebreakers: tbState.slice()
      },
      money: {
        currency: s.money.currency,
        buyInCents: c(buyIn, 'Buy-in'), rebuyCents: c(rebuy, 'Rebuy'), addOnCents: c(addOn, 'Add-on'),
        duesCents: c(dues, 'Dues'), duesSchedule: sched.value,
        vegasPerNightCents: c(vegasEach, 'Vegas cut'), vegasTargetCents: c(vegasTarget, 'Vegas target'),
        payoutSplit: splitVals, payoutRoundCents: Number(roundTo.value)
      },
      vegas: { method: (method.querySelector('input:checked') || {}).value || 'points', finalEventId: finalEv.value },
      pastSeasons: s.pastSeasons || []
    };
    if (out.money.vegasPerNightCents > out.money.buyInCents) problems.push('The Vegas cut can\'t be more than the buy-in.');
    return { out, problems };
  }

  function drawPreview() {
    const { out } = collect();
    const pts = pointsTable(8, { ...s.scoring, ...out.scoring });
    preview.textContent = 'With 8 players: ' + pts.map((p, i) => `${ordinal(i + 1)} ${p}`).join(', ') + '.';
  }

  const form = h('form', { class: 'lg-form', oninput: () => { markDirty(); drawPreview(); }, onchange: () => { markDirty(); drawPreview(); }, onsubmit: async (e) => {
    e.preventDefault();
    const { out, problems } = collect();
    err.textContent = problems.join(' ');
    if (problems.length) return;
    try { await ctx.api.saveSettings(out); ctx.toast('Settings saved.'); ctx.refresh(); }
    catch (ex) { err.textContent = ex.message; }
  } },
    group('League and season', true,
      field('League name', name), field('Season name', label),
      h('div', { class: 'lg-row2' }, field('Season starts', start), field('Season ends', end)),
      h('div', { class: 'lg-row2' }, field('Nights in the season', nights), field('Drop worst (nights)', drop)),
      h('label', { class: 'lg-switch' }, dropAbs, h('span', { text: 'Missed nights count as 0 and can be dropped' })),
      h('div', { class: 'lg-row2' }, field('Usual start time', defTime), field('A night lasts (hours)', dur))),
    group('Scoring', false,
      preset,
      field('Points table (1st, 2nd, 3rd…)', table, 'Used by "Points table". Places past the end get 0.'),
      field('Formula K', k, 'Used by "Formula": points = round(K × √(players ÷ place)).'),
      h('div', { class: 'lg-row2' }, field('Attendance bonus', att), field('Points per knockout', ko)),
      h('label', { class: 'lg-switch' }, trackKo, h('span', { text: 'Ask who made each knockout (even with no knockout points)' })),
      field('Places that count as a cash', cashPlaces),
      h('p', { class: 'lg-label', text: 'Tiebreakers, in order' }), tbList,
      preview),
    group('Money', false,
      h('p', { class: 'lg-hint', text: 'Leave anything your league doesn\'t use blank: it\'s left out of the app and the rules.' }),
      h('div', { class: 'lg-row2' }, field('Buy-in ($)', buyIn), field('Vegas cut per buy-in ($)', vegasEach)),
      h('div', { class: 'lg-row2' }, field('Rebuy ($)', rebuy, 'Blank = no rebuys.'), field('Add-on ($)', addOn, 'Blank = no add-ons.')),
      h('div', { class: 'lg-row2' }, field('Dues ($)', dues), field('Dues are owed', sched)),
      field('Vegas fund target ($)', vegasTarget),
      field('Payout split (%)', split, 'For example 50, 30, 20 for the top three.'),
      field('Round payouts', roundTo)),
    group('Vegas prize', false, method, field('Final night', finalEv, 'Only used for "Winner of a final night".'),
      field('Nights needed to qualify', minNights, 'For "Points leader": the prize goes to the best-placed player who has played at least this many nights. 0 = no minimum.')),
    err,
    h('div', { class: 'lg-dock lg-dock--form' },
      h('button', { class: 'fam-btn fam-btn--outline', type: 'button', onclick: () => ctx.refresh() }, 'Undo changes'),
      h('button', { class: 'fam-btn lg-grow', type: 'submit' }, 'Save settings')));
  drawPreview();
  return form;
}

function group(title, open, ...children) {
  return h('details', { class: 'fam-card lg-panel lg-group', open }, h('summary', null, h('h3', { text: title })), ...children);
}

/* ---------- Seasons: start a new one, add or edit past ones ---------- */

function seasonsPanel(ctx) {
  const s = ctx.settings;
  const past = s.pastSeasons || [];
  return h('details', { class: 'fam-card lg-panel lg-group' },
    h('summary', null, h('h3', { text: `Seasons${past.length ? ` (${past.length} past)` : ''}` })),
    h('p', { class: 'lg-hint', text: 'Each season is a date range. Its nights, standings and champion stay in the record, and members can look back at them on Standings.' }),
    h('button', { class: 'fam-btn', type: 'button', onclick: () => startNewSeason(ctx) }, 'Start a new season'),
    h('h4', { text: 'Past seasons' }),
    past.length ? h('ul', { class: 'lg-list' }, past.map(p => h('li', { class: 'lg-player' },
      h('span', { class: 'lg-grow' }, p.label, h('br'),
        h('small', { class: 'lg-muted', text: `${fmtDate(p.start)} – ${fmtDate(p.end)}${p.champion ? ' · Champion: ' + p.champion : ''}` })),
      h('button', { class: 'fam-btn fam-btn--quiet', type: 'button', onclick: () => editPastSeason(ctx, p) }, 'Edit')))) : emptyState('None yet.'),
    h('button', { class: 'fam-btn fam-btn--outline', type: 'button', onclick: () => editPastSeason(ctx, null) }, '+ Add a past season'),
    h('h4', { text: 'Results from a spreadsheet' }),
    h('p', { class: 'lg-hint', text: 'Kept results in a spreadsheet? Bring in every night at once, current season or older ones. Each night lands in whichever season its date falls in.' }),
    h('button', { class: 'fam-btn fam-btn--outline', type: 'button', onclick: () => importNights(ctx) }, 'Import nights from a spreadsheet'),
    h('p', { class: 'lg-hint', text: 'Or add nights one at a time: put each on the Calendar with its real date, then score it on the Night tab.' }));
}

const seasonId = () => 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);

/** Close the current season (it becomes a past season with today's rules) and open a new one. */
async function startNewSeason(ctx) {
  const s = ctx.settings;
  const nights = ctx.standings.nights;
  const firstNight = nights.length ? nights[0].date : '';
  const lastNight = nights.length ? nights[nights.length - 1].date : '';
  const vw = vegasWinner(ctx.standings, ctx.state.nights, s);
  const leader = vw.pids.map(pid => (ctx.state.players.find(p => p.id === pid) || {}).name).filter(Boolean).join(' & ');
  const I = (attrs) => h('input', attrs);
  const oldLabel = I({ type: 'text', maxlength: 40, value: s.season.label || '' });
  const oldStart = I({ type: 'date', value: s.season.start || firstNight });
  const oldEnd = I({ type: 'date', value: s.season.end || lastNight });
  const champ = I({ type: 'text', maxlength: 80, value: leader });
  const newLabel = I({ type: 'text', maxlength: 40, value: '' });
  const newStart = I({ type: 'date', value: '' });
  const newEnd = I({ type: 'date', value: '' });
  const err = h('p', { class: 'lg-error', role: 'alert' });
  await sheet('Start a new season', (close) => h('form', { class: 'lg-form', onsubmit: async (e) => {
    e.preventDefault();
    const os = oldStart.value, oe = oldEnd.value, ns = newStart.value;
    if (!os || !oe) { err.textContent = 'Give the season that\'s ending a start and an end date.'; return; }
    if (oe < os) { err.textContent = 'The ending season finishes before it starts.'; return; }
    if (!ns) { err.textContent = 'Give the new season a start date.'; return; }
    if (ns <= oe) { err.textContent = 'The new season has to start after the old one ends.'; return; }
    if (newEnd.value && newEnd.value < ns) { err.textContent = 'The new season ends before it starts.'; return; }
    const clash = seasonClash(os, oe, s.pastSeasons, null, null);
    if (clash) { err.textContent = `Those dates overlap ${clash}.`; return; }
    const archived = { id: seasonId(), label: oldLabel.value.trim() || os.slice(0, 4) + ' season', start: os, end: oe,
      champion: champ.value.trim(), notes: '', season: { ...s.season }, scoring: s.scoring, vegas: s.vegas };
    try {
      await ctx.api.saveSettings({ ...s,
        season: { ...s.season, label: newLabel.value.trim(), start: ns, end: newEnd.value },
        vegas: { ...s.vegas, finalEventId: '' },
        pastSeasons: [archived, ...(s.pastSeasons || [])] });
      ctx.toast('New season started.'); close(true); ctx.refresh();
    } catch (ex) { err.textContent = ex.message; }
  } },
    h('p', { class: 'lg-hint', text: 'The season that\'s ending keeps its nights, standings and scoring rules. The new one starts with everyone on 0 points; players, settings, rules and money carry over.' }),
    h('h4', { text: 'Season that\'s ending' }),
    field('Name', oldLabel),
    h('div', { class: 'lg-row2' }, field('Started', oldStart), field('Ended', oldEnd)),
    field('Champion', champ, leader ? 'Filled in with the current leader. Change it if needed.' : 'Who won it (optional).'),
    h('h4', { text: 'New season' }),
    field('Name', newLabel),
    h('div', { class: 'lg-row2' }, field('Starts', newStart), field('Ends', newEnd)),
    err,
    h('div', { class: 'lg-actions' }, h('button', { class: 'fam-btn lg-wide', type: 'submit' }, 'Start the new season'))));
}

/** Add an older season, or edit / delete one. A new past season is scored with today's rules. */
async function editPastSeason(ctx, p) {
  const s = ctx.settings;
  const I = (attrs) => h('input', attrs);
  const label = I({ type: 'text', maxlength: 40, value: p ? p.label : '' });
  const start = I({ type: 'date', value: p ? p.start : '' });
  const end = I({ type: 'date', value: p ? p.end : '' });
  const champ = I({ type: 'text', maxlength: 80, value: p ? p.champion : '' });
  const notes = h('textarea', { rows: 3, maxlength: 500 }, p ? p.notes : '');
  const err = h('p', { class: 'lg-error', role: 'alert' });
  const others = (s.pastSeasons || []).filter(x => !p || x.id !== p.id);
  const save = (list) => ctx.api.saveSettings({ ...s, pastSeasons: list });
  await sheet(p ? 'Edit past season' : 'Add a past season', (close) => h('form', { class: 'lg-form', onsubmit: async (e) => {
    e.preventDefault();
    if (!start.value || !end.value) { err.textContent = 'A past season needs a start and an end date.'; return; }
    if (end.value < start.value) { err.textContent = 'The season ends before it starts.'; return; }
    const clash = seasonClash(start.value, end.value, others, s.season, null);
    if (clash) { err.textContent = `Those dates overlap ${clash}.`; return; }
    const item = { ...(p || { id: seasonId(), season: { ...s.season }, scoring: s.scoring, vegas: { ...s.vegas, finalEventId: '' } }),
      label: label.value.trim(), start: start.value, end: end.value, champion: champ.value.trim(), notes: notes.value };
    try { await save([item, ...others]); ctx.toast(p ? 'Season saved.' : 'Past season added.'); close(true); ctx.refresh(); }
    catch (ex) { err.textContent = ex.message; }
  } },
    field('Name', label),
    h('div', { class: 'lg-row2' }, field('Started', start), field('Ended', end)),
    field('Champion', champ, 'Who won it, if you know.'),
    field('Notes', notes, 'Anything worth remembering: where the final was, the Vegas trip, a famous hand.'),
    p ? null : h('p', { class: 'lg-hint', text: 'It\'s scored with the current points settings. To fill in its nights, add them on the Calendar with their real dates and score them on the Night tab.' }),
    err,
    h('div', { class: 'lg-actions' },
      p ? h('button', { class: 'fam-btn fam-btn--outline lg-btn--danger', type: 'button', onclick: async () => {
        if (!(await confirmSheet('Delete this season?', `"${p.label}" is removed from the list. Its nights aren't deleted; any that fall inside the current season's dates will count for it.`, 'Delete', true))) return;
        try { await save(others); ctx.toast('Season deleted.'); close(true); ctx.refresh(); } catch (ex) { err.textContent = ex.message; }
      } }, 'Delete') : null,
      h('button', { class: 'fam-btn lg-grow', type: 'submit' }, 'Save'))));
}

/* ---------- Players ---------- */

function playersPanel(ctx) {
  const players = ctx.state.players.slice().sort((a, b) => (a.active === false) - (b.active === false) || a.name.localeCompare(b.name));
  const hasResults = (pid) => ctx.state.nights.some(n => (n.finish || []).some(f => f.pid === pid));
  return h('details', { class: 'fam-card lg-panel lg-group' },
    h('summary', null, h('h3', { text: `Players (${players.filter(p => p.active !== false).length} active)` })),
    h('p', { class: 'lg-hint', text: 'Players are never deleted, so their results stay in the record. Deactivate anyone who has left.' }),
    players.length ? h('ul', { class: 'lg-list' }, players.map(p => h('li', { class: 'lg-player' + (p.active === false ? ' is-off' : '') },
      h('span', { class: 'lg-grow', text: p.name }),
      p.active === false ? h('span', { class: 'fam-badge' }, 'Inactive') : null,
      h('button', { class: 'fam-btn fam-btn--quiet', type: 'button', onclick: () => editPlayer(ctx, p, hasResults(p.id)) }, 'Edit')))) : emptyState('No players yet.'),
    h('button', { class: 'fam-btn', type: 'button', onclick: () => editPlayer(ctx, null, false) }, '+ Add player'));
}

async function editPlayer(ctx, p, withResults) {
  const name = h('input', { type: 'text', maxlength: 40, required: true, value: p ? p.name : '', autocomplete: 'off' });
  const active = h('input', { type: 'checkbox', checked: !p || p.active !== false });
  const err = h('p', { class: 'lg-error', role: 'alert' });
  await sheet(p ? 'Edit player' : 'Add a player', (close) => h('form', { class: 'lg-form', onsubmit: async (e) => {
    e.preventDefault();
    const nm = name.value.trim();
    if (!nm) { err.textContent = 'Enter a name.'; return; }
    if (ctx.state.players.some(x => x.name.toLowerCase() === nm.toLowerCase() && (!p || x.id !== p.id))) { err.textContent = 'There\'s already a player with that name.'; return; }
    try { await ctx.api.savePlayer({ ...(p || {}), name: nm, active: active.checked }); ctx.toast(p ? 'Player saved.' : 'Player added.'); close(true); }
    catch (ex) { err.textContent = ex.message; }
  } },
    field('Name', name),
    h('label', { class: 'lg-switch' }, active, h('span', { text: 'Active (shows on check-in and the standings)' })),
    p && withResults ? h('p', { class: 'lg-hint', text: 'This player has results, so they can be deactivated but not deleted.' }) : null,
    err,
    h('div', { class: 'lg-actions' }, h('button', { class: 'fam-btn lg-wide', type: 'submit' }, 'Save'))));
}

/* ---------- Access: join code, scorekeepers, co-commissioners ---------- */

function accessPanel(ctx) {
  const lg = ctx.state.league;
  const names = lg.staffNames || {};
  const sk = lg.scorekeeperUids || [];
  const err = h('p', { class: 'lg-error', role: 'alert' });
  const code = h('input', { type: 'text', autocapitalize: 'characters', spellcheck: 'false', autocomplete: 'off', value: lg.joinCode || '' });
  const skUid = h('input', { type: 'text', autocomplete: 'off', spellcheck: 'false', placeholder: 'Their account ID' });
  const skName = h('input', { type: 'text', maxlength: 40, placeholder: 'Name' });
  return h('details', { class: 'fam-card lg-panel lg-group' },
    h('summary', null, h('h3', { text: 'Access' })),
    h('h4', { text: 'League join code' }),
    h('p', { class: 'lg-hint', text: 'Members enter this once to read the league. Changing it doesn\'t remove people who already joined. Use at least 8 letters and numbers.' }),
    h('form', { class: 'lg-inline', onsubmit: async (e) => {
      e.preventDefault(); err.textContent = '';
      try { await ctx.api.saveJoinCode(code.value); ctx.toast('Join code saved.'); } catch (ex) { err.textContent = ex.message; }
    } }, field('Join code', code), h('button', { class: 'fam-btn', type: 'submit' }, 'Save code')),
    h('h4', { text: 'Scorekeepers' }),
    h('p', { class: 'lg-hint', text: 'A scorekeeper can post nights but can\'t change settings or money. They sign in with their own email account, then send you the account ID shown on their Settings tab.' }),
    sk.length ? h('ul', { class: 'lg-list' }, sk.map(uid => h('li', { class: 'lg-player' },
      h('span', { class: 'lg-grow' }, names[uid] || 'Scorekeeper', h('br'), h('small', { class: 'lg-muted lg-code', text: uid })),
      h('button', { class: 'fam-btn fam-btn--quiet', type: 'button', onclick: async () => {
        if (!(await confirmSheet('Remove scorekeeper?', `${names[uid] || uid} will no longer be able to post nights.`, 'Remove', true))) return;
        try { await ctx.api.saveAccess({ scorekeeperUids: sk.filter(x => x !== uid) }); ctx.toast('Scorekeeper removed.'); } catch (ex) { err.textContent = ex.message; }
      } }, 'Remove')))) : emptyState('No scorekeeper yet.'),
    h('form', { class: 'lg-form', onsubmit: async (e) => {
      e.preventDefault(); err.textContent = '';
      const uid = skUid.value.trim();
      if (!/^[A-Za-z0-9_-]{6,128}$/.test(uid)) { err.textContent = 'That doesn\'t look like an account ID.'; return; }
      try {
        await ctx.api.saveAccess({ scorekeeperUids: Array.from(new Set(sk.concat(uid))), staffNames: { ...names, [uid]: skName.value.trim() || 'Scorekeeper' } });
        ctx.toast('Scorekeeper added.');
      } catch (ex) { err.textContent = ex.message; }
    } }, h('div', { class: 'lg-row2' }, field('Account ID', skUid), field('Name', skName)), h('button', { class: 'fam-btn fam-btn--outline', type: 'submit' }, 'Add scorekeeper')),
    h('h4', { text: 'Commissioners' }),
    h('ul', { class: 'lg-list' }, (lg.adminUids || []).map(uid => h('li', null, names[uid] || 'Commissioner', ' ', h('small', { class: 'lg-muted lg-code', text: uid })))),
    h('p', { class: 'lg-hint', text: 'Your account ID: ' + (ctx.state.user ? ctx.state.user.uid : '') }),
    err);
}

/* ---------- Import nights from a spreadsheet (parsing lives in import.js) ---------- */

async function importNights(ctx) {
  const paste = h('textarea', { rows: 6, spellcheck: 'false', placeholder: 'Date\tPlayer\tPlace\n1/10/2025\tAce\t1\n1/10/2025\tBea\t2' });
  const file = h('input', { type: 'file', accept: '.csv,.tsv,.txt,text/csv,text/plain' });
  const preview = h('div', { class: 'lg-import', 'aria-live': 'polite' });
  const err = h('p', { class: 'lg-error', role: 'alert' });
  let plan = null;
  const inactive = h('input', { type: 'checkbox' });
  const go = h('button', { class: 'fam-btn lg-wide', type: 'button', disabled: true }, 'Import');

  function check(text) {
    err.textContent = ''; preview.textContent = ''; go.disabled = true; plan = null;
    if (!String(text || '').trim()) return;
    const parsed = parseResults(text);
    plan = planImport(parsed, ctx.state);
    const todo = plan.nights.filter(n => !n.skip);
    const skipped = plan.nights.filter(n => n.skip);
    const results = todo.reduce((t, n) => t + n.rows.length, 0);
    if (!todo.length) {
      preview.append(h('p', { class: 'lg-error', text: parsed.problems[0] || (skipped.length ? 'Every night in this sheet is already posted.' : 'No results found.') }));
    } else {
      preview.append(h('p', null, h('b', { text: `${todo.length} night${todo.length === 1 ? '' : 's'}, ${results} results` }),
        `, ${fmtDate(todo[0].date)} to ${fmtDate(todo[todo.length - 1].date)}.`));
      const ul = h('ul', { class: 'lg-import__list' });
      todo.slice(0, 4).forEach(n => ul.append(h('li', { text: `${fmtDate(n.date)}: ${n.rows.slice(0, 3).map(r => `${r.place}. ${r.name}`).join(', ')}${n.rows.length > 3 ? ` +${n.rows.length - 3} more` : ''}` })));
      if (todo.length > 4) ul.append(h('li', { class: 'lg-muted', text: `…and ${todo.length - 4} more nights` }));
      preview.append(ul);
      if (plan.newNames.length) {
        preview.append(h('p', null, h('b', { text: `New players (${plan.newNames.length}): ` }), plan.newNames.join(', '),
          '. They\'ll be added. Check the spelling: a name that doesn\'t match an existing player exactly becomes a new player.'),
          h('label', { class: 'lg-switch' }, inactive, h('span', { text: 'Add them as inactive (no longer playing)' })));
      }
      go.textContent = `Import ${todo.length} night${todo.length === 1 ? '' : 's'}`;
      go.disabled = false;
    }
    if (skipped.length) preview.append(h('p', { class: 'lg-hint', text: `Skipped, already posted: ${skipped.map(n => fmtDate(n.date)).join(', ')}.` }));
    if (parsed.problems.length && todo.length) {
      preview.append(h('details', { class: 'lg-import__problems' }, h('summary', { text: `${parsed.problems.length} row${parsed.problems.length === 1 ? '' : 's'} to look at` }),
        h('ul', null, parsed.problems.slice(0, 30).map(p => h('li', { text: p })))));
    }
  }
  paste.addEventListener('input', () => check(paste.value));
  file.addEventListener('change', async () => {
    const f = file.files && file.files[0];
    if (!f) return;
    if (/\.xlsx?$|\.numbers$/i.test(f.name)) { err.textContent = 'Save the sheet as CSV first (File > Download > CSV in Google Sheets; File > Save As > CSV in Excel; File > Export To > CSV in Numbers), or copy the cells and paste them above.'; return; }
    paste.value = await f.text();
    check(paste.value);
  });

  await sheet('Import nights', (close) => {
    go.addEventListener('click', async () => {
      if (!plan) return;
      go.disabled = true; err.textContent = '';
      const todo = plan.nights.filter(n => !n.skip);
      try {
        const pid = new Map();
        const norm = (s) => String(s).trim().toLowerCase().replace(/\s+/g, ' ');
        for (const name of plan.newNames) {
          go.textContent = `Adding ${name}…`;
          pid.set(norm(name), await ctx.api.savePlayer({ name, nickname: '', active: !inactive.checked }));
        }
        const idFor = (name) => plan.pidFor(name) || pid.get(norm(name));
        let done = 0;
        for (const n of todo) {
          go.textContent = `Importing ${++done} of ${todo.length}…`;
          const eventId = n.eventId || await ctx.api.saveEvent({ date: n.date, time: '', host: '', location: '', notes: 'Imported from a spreadsheet', status: 'scheduled' });
          const map = (k) => { const o = {}; n.rows.forEach(r => { if (r[k] > 0) o[idFor(r.name)] = r[k]; }); return o; };
          await ctx.api.postNight({ eventId, date: n.date, finish: n.rows.map(r => ({ pid: idFor(r.name), place: r.place })),
            knockouts: map('knockouts'), rebuys: map('rebuys'), addOns: map('addOns') });
        }
        ctx.toast(`Imported ${todo.length} night${todo.length === 1 ? '' : 's'}.`);
        close(true); ctx.refresh();
      } catch (ex) {
        err.textContent = 'Stopped partway: ' + (ex.message || ex) + ' Nights already brought in are kept; import the same sheet again and they\'ll be skipped.';
        go.disabled = false; go.textContent = 'Try again';
      }
    });
    return h('div', { class: 'lg-form' },
      h('p', { class: 'lg-hint', text: 'Copy the cells from your spreadsheet and paste them here, or choose a CSV file. Either layout works:' }),
      h('ul', { class: 'lg-hint' },
        h('li', null, h('b', { text: 'One row per player per night: ' }), 'Date, Player, Place, plus Knockouts, Rebuys and Add-ons if you track them.'),
        h('li', null, h('b', { text: 'One row per night: ' }), 'Date first, then a column for each player holding their place. Leave it blank if they didn\'t play.')),
      h('p', { class: 'lg-hint' }, 'Places can be 1, 1st or #1; tied players share a place. ',
        h('a', { href: '#settings', onclick: (e) => { e.preventDefault(); download('league-results-template.csv', TEMPLATE, 'text/csv'); } }, 'Download a template'), '.'),
      field('Paste results', paste),
      field('Or choose a file', file),
      preview, err,
      h('p', { class: 'lg-hint', text: 'Money isn\'t recorded for imported nights. Nights already posted are skipped, so importing the same sheet twice is safe.' }),
      h('div', { class: 'lg-actions' }, go));
  });
}
