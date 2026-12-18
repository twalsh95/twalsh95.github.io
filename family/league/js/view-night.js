/* Night tab: the league-night scoring calculator. Phone-first, one-handed, big targets.
 *
 * Steps: pick the night -> check players in -> tap players out as they bust (undo any time)
 * -> review -> post. The night in progress autosaves on this device under
 * "family:league:draft" after every tap, so a reload or a dead signal can't lose it. Posting
 * goes through the data layer, which queues it while offline; the draft is only cleared once
 * the post is confirmed. */

import { h, fmtDate, fmtTime, fmtPoints, todayISO, sheet, confirmSheet, emptyState } from './ui.js';
import { buildFinish, scoreNight, pointsTable, ordinal, finishGroups } from './scoring.js';
import { nightPot, splitPot, formatMoney, nightLedgerEntries } from './money.js';
import { eventStatus } from './view-calendar.js';

const DRAFT_KEY = 'league:draft';
const store = () => window.Family.store;

function loadDraft() { return store().get(DRAFT_KEY, null); }
function saveDraft(d) { d.updatedAt = Date.now(); store().set(DRAFT_KEY, d); }
function clearDraft() { store().remove(DRAFT_KEY); }

let posting = false;   // one post in flight at a time

export function render(root, ctx) {
  const role = ctx.state.role;
  root.append(h('h2', { text: 'League night' }));
  if (role !== 'admin' && role !== 'scorekeeper') {
    root.append(h('p', { text: 'Only the commissioner or the scorekeeper can score a night. Here is what each place is worth:' }));
    root.append(pointsCalculator(ctx));
    return;
  }
  let draft = loadDraft();
  if (draft && !ctx.state.events.some(e => e.id === draft.eventId)) draft = null;   // event was removed
  if (!draft) return renderPick(root, ctx);
  if (draft.stage === 'checkin') return renderCheckin(root, ctx, draft);
  if (draft.stage === 'play') return renderPlay(root, ctx, draft);
  if (draft.stage === 'review' || draft.stage === 'posting') return renderReview(root, ctx, draft);
  if (draft.stage === 'posted') return renderPosted(root, ctx, draft);
  clearDraft();
  renderPick(root, ctx);
}

const rerender = (ctx) => ctx.refresh();
const eventOf = (ctx, id) => ctx.state.events.find(e => e.id === id);
const nameOf = (ctx, pid) => { const p = ctx.state.players.find(x => x.id === pid); return p ? p.name : 'Unknown player'; };

function stepper(n) {
  const steps = ['Night', 'Check in', 'Play', 'Review'];
  return h('ol', { class: 'lg-steps', 'aria-label': 'Steps' }, steps.map((s, i) => h('li', { class: i === n ? 'is-on' : i < n ? 'is-done' : '', 'aria-current': i === n ? 'step' : null }, s)));
}

/* ---------- 1. Pick the night ---------- */

function renderPick(root, ctx) {
  const today = todayISO();
  root.append(stepper(0));
  const open = ctx.state.events.filter(e => eventStatus(e, ctx.state.nights) === 'scheduled')
    .sort((a, b) => Math.abs(dayNum(a.date) - dayNum(today)) - Math.abs(dayNum(b.date) - dayNum(today)));
  if (!open.length) {
    root.append(emptyState('No scheduled nights to score. Add one on the Calendar.'));
  } else {
    const pick = (list) => h('ul', { class: 'lg-picklist' }, list.map(e => h('li', null,
      h('button', { class: 'lg-pick', type: 'button', onclick: () => startDraft(ctx, e) },
        h('strong', { text: fmtDate(e.date) + (e.date === today ? ' (tonight)' : e.date < today ? ' (already played)' : '') }),
        h('span', { text: [e.time && fmtTime(e.time), e.host && 'at ' + e.host].filter(Boolean).join(' ') })))));
    root.append(h('p', { text: 'Which night are you scoring?' }));
    root.append(pick(open.slice(0, 6)));
    if (open.length > 6) root.append(h('details', { class: 'lg-details' }, h('summary', null, `More nights (${open.length - 6})`), pick(open.slice(6))));
  }
  root.append(h('p', { class: 'lg-hint', text: 'Entering nights that were already played? Add each one on the Calendar with its real date, then score it here: tap players out from last place to first.' }));
  if (ctx.state.role === 'admin' && ctx.state.nights.length) {
    root.append(h('details', { class: 'lg-details' },
      h('summary', null, 'Fix a posted night'),
      h('p', { class: 'lg-hint', text: 'Opens the night\'s finishing order for review. Re-posting replaces it, and the standings update everywhere.' }),
      h('ul', { class: 'lg-picklist' }, ctx.state.nights.slice().sort((a, b) => b.date.localeCompare(a.date)).map(n => h('li', null,
        h('button', { class: 'lg-pick', type: 'button', onclick: () => editPosted(ctx, n) },
          h('strong', { text: fmtDate(n.date) }), h('span', { text: `${n.finish.length} players` })))))));
  }
  root.append(h('h3', { text: 'Points by place' }), pointsCalculator(ctx));
}

function dayNum(iso) { const [y, m, d] = iso.split('-').map(Number); return Date.UTC(y, m - 1, d) / 86400000; }

function startDraft(ctx, ev) {
  saveDraft({ eventId: ev.id, date: ev.date, stage: 'checkin', checkedIn: [], busts: [], knockouts: {}, rebuys: {}, addOns: {}, sameHand: false, chop: false });
  rerender(ctx);
}

/** Rebuild a draft from a posted night: each place becomes one "hand" (ties share a hand). */
function editPosted(ctx, night) {
  const groups = finishGroups(night.finish);
  const checkedIn = groups.flatMap(g => g.pids);
  const busts = [];
  let hand = 0;
  const chopGroup = groups[0] && groups[0].pids.length > 1;
  groups.slice().reverse().forEach(g => {
    if (g.place === 1) return;
    hand++;
    g.pids.forEach(pid => busts.push({ pid, hand }));
  });
  saveDraft({ eventId: night.eventId, date: night.date, stage: 'review', checkedIn, busts, knockouts: { ...(night.knockouts || {}) },
    rebuys: { ...(night.rebuys || {}) }, addOns: { ...(night.addOns || {}) }, sameHand: false, chop: chopGroup, fixing: true });
  rerender(ctx);
}

/* ---------- 2. Check in ---------- */

function renderCheckin(root, ctx, draft) {
  const ev = eventOf(ctx, draft.eventId);
  root.append(stepper(1));
  root.append(h('p', { class: 'lg-sub', text: `${fmtDate(ev.date)}${ev.host ? ' · ' + ev.host : ''}` }));
  const players = ctx.state.players.filter(p => p.active !== false || draft.checkedIn.includes(p.id))
    .sort((a, b) => a.name.localeCompare(b.name));
  const toggle = (pid) => {
    const i = draft.checkedIn.indexOf(pid);
    if (i >= 0) draft.checkedIn.splice(i, 1); else draft.checkedIn.push(pid);
    saveDraft(draft); rerender(ctx);
  };
  root.append(h('div', { class: 'lg-actions lg-actions--split' },
    h('span', { class: 'lg-count', 'aria-live': 'polite', text: `${draft.checkedIn.length} checked in` }),
    h('button', { class: 'fam-btn fam-btn--quiet', type: 'button', onclick: () => {
      draft.checkedIn = draft.checkedIn.length === players.length ? [] : players.map(p => p.id);
      saveDraft(draft); rerender(ctx);
    } }, draft.checkedIn.length === players.length ? 'Clear all' : 'Check in all')));
  root.append(h('div', { class: 'lg-tiles' }, players.map(p => {
    const on = draft.checkedIn.includes(p.id);
    return h('button', { class: 'lg-tile' + (on ? ' is-on' : ''), type: 'button', 'aria-pressed': on ? 'true' : 'false', onclick: () => toggle(p.id) },
      h('span', { class: 'lg-tile__check', 'aria-hidden': 'true' }, on ? '✓' : ''), p.name);
  })));
  root.append(h('div', { class: 'lg-dock' },
    h('button', { class: 'fam-btn fam-btn--outline', type: 'button', onclick: async () => {
      if (draft.checkedIn.length && !(await confirmSheet('Start over?', 'This clears the check-in for this night.', 'Start over'))) return;
      clearDraft(); rerender(ctx);
    } }, 'Back'),
    h('button', { class: 'fam-btn lg-grow', type: 'button', disabled: draft.checkedIn.length < 2, onclick: () => {
      draft.stage = 'play'; saveDraft(draft); rerender(ctx);
    } }, draft.checkedIn.length < 2 ? 'Check in 2+ players' : `Start with ${draft.checkedIn.length} players`)));
}

/* ---------- 3. Play: tap players out ---------- */

function renderPlay(root, ctx, draft) {
  const scoring = ctx.settings.scoring;
  const askKO = scoring.trackKnockouts || Number(scoring.knockoutBonus) > 0;
  const n = draft.checkedIn.length;
  const { finish, remaining } = buildFinish(draft.checkedIn, draft.busts, false);
  const last = draft.busts[draft.busts.length - 1];
  root.append(stepper(2));
  root.append(h('div', { class: 'lg-playhead', 'aria-live': 'polite' },
    h('span', { class: 'lg-playhead__big', text: String(remaining.length) }),
    h('span', { text: ` of ${n} left · next out finishes ${ordinal(remaining.length)} (${fmtPoints(pointsTable(n, scoring)[remaining.length - 1] || 0)} pts)` })));

  if (last) {
    root.append(h('label', { class: 'lg-switch' },
      h('input', { type: 'checkbox', checked: draft.sameHand, onchange: (e) => { draft.sameHand = e.target.checked; saveDraft(draft); rerender(ctx); } }),
      h('span', null, `Next player went out on the same hand as ${nameOf(ctx, last.pid)}`)));
  }

  const money = ctx.settings.money;
  const extrasOn = !!(money.rebuyCents || money.addOnCents);
  draft.rebuys = draft.rebuys || {};
  draft.addOns = draft.addOns || {};

  const bust = async (pid) => {
    if (money.rebuyCents) {
      const choice = await sheet(`${nameOf(ctx, pid)} busted`, (close) => [
        h('p', { text: 'Are they out, or buying back in?' }),
        h('div', { class: 'lg-actions' },
          h('button', { class: 'fam-btn fam-btn--outline', type: 'button', onclick: () => close('rebuy') }, `Rebuy (${formatMoney(money.rebuyCents)})`),
          h('button', { class: 'fam-btn', type: 'button', onclick: () => close('out') }, 'They\'re out'))
      ]);
      if (choice === undefined) return;
      if (choice === 'rebuy') {
        draft.rebuys[pid] = (draft.rebuys[pid] || 0) + 1;
        saveDraft(draft); rerender(ctx);
        ctx.toast(`${nameOf(ctx, pid)} rebought (${draft.rebuys[pid]}). Fix mistakes under "Rebuys / add-ons".`);
        return;
      }
    }
    let by = null;
    if (askKO) {
      const others = remaining.filter(x => x !== pid);
      by = await sheet(`Who knocked out ${nameOf(ctx, pid)}?`, (close) => [
        h('div', { class: 'lg-tiles' }, others.map(o => h('button', { class: 'lg-tile', type: 'button', onclick: () => close(o) }, nameOf(ctx, o)))),
        h('button', { class: 'fam-btn fam-btn--outline lg-wide', type: 'button', onclick: () => close(null) }, 'Skip')
      ]);
      if (by === undefined) return;   // closed the sheet: cancel the bust
    }
    const hand = draft.sameHand && last ? last.hand : (last ? last.hand : 0) + 1;
    draft.busts.push({ pid, hand, by: by || null });
    if (by) draft.knockouts[by] = (draft.knockouts[by] || 0) + 1;
    draft.sameHand = false;
    if (remaining.length - 1 <= 1) draft.stage = 'review';
    saveDraft(draft);
    rerender(ctx);
  };

  root.append(h('p', { class: 'lg-hint', text: 'Tap a player when they bust.' }));
  root.append(h('div', { class: 'lg-tiles lg-tiles--big' }, remaining.slice().sort((a, b) => nameOf(ctx, a).localeCompare(nameOf(ctx, b))).map(pid =>
    h('button', { class: 'lg-tile lg-tile--bust', type: 'button', onclick: () => bust(pid) },
      nameOf(ctx, pid),
      draft.knockouts[pid] ? h('span', { class: 'lg-tile__ko', text: `${draft.knockouts[pid]} KO` }) : null,
      draft.rebuys[pid] ? h('span', { class: 'lg-tile__ko', text: `${draft.rebuys[pid]} rebuy` }) : null))));
  if (extrasOn) {
    root.append(h('button', { class: 'fam-btn fam-btn--outline lg-wide', type: 'button', onclick: async () => { await extrasSheet(ctx, draft); rerender(ctx); } },
      money.rebuyCents && money.addOnCents ? 'Rebuys / add-ons' : money.rebuyCents ? 'Rebuys' : 'Add-ons'));
  }

  root.append(h('div', { class: 'lg-dock' },
    h('button', { class: 'fam-btn fam-btn--outline', type: 'button', disabled: !draft.busts.length, onclick: () => {
      const b = draft.busts.pop();
      if (b && b.by && draft.knockouts[b.by]) { draft.knockouts[b.by]--; if (!draft.knockouts[b.by]) delete draft.knockouts[b.by]; }
      saveDraft(draft); rerender(ctx);
      ctx.toast(b ? `Undid ${nameOf(ctx, b.pid)}'s bust.` : 'Nothing to undo.');
    } }, '↶ Undo'),
    h('button', { class: 'fam-btn fam-btn--quiet', type: 'button', disabled: remaining.length < 2, onclick: async () => {
      if (!(await confirmSheet('End with a chop?', `The ${remaining.length} players still in will share 1st place and split those points.`, 'End with a chop'))) return;
      draft.chop = true; draft.stage = 'review'; saveDraft(draft); rerender(ctx);
    } }, 'Chop'),
    draft.busts.length ? null : h('button', { class: 'fam-btn fam-btn--quiet', type: 'button', onclick: () => { draft.stage = 'checkin'; saveDraft(draft); rerender(ctx); } }, 'Check-in')));

  // busted so far, newest first, with their (live) points
  const rows = scoreNight({ finish, knockouts: draft.knockouts }, scoring, n);
  const scored = new Map(rows.map(r => [r.pid, r]));
  const out = draft.busts.slice().reverse();
  if (out.length) {
    root.append(h('h3', { text: 'Out so far' }));
    root.append(h('ol', { class: 'lg-out' }, out.map(b => {
      const r = scored.get(b.pid);
      // tied busts share an averaged score that is final; a lone bust's place is final too
      return h('li', null,
        h('span', { class: 'lg-out__place', text: ordinal(r.place) + (r.tied ? ' (tie)' : '') }),
        h('span', { class: 'lg-out__name', text: nameOf(ctx, b.pid) }),
        h('span', { class: 'lg-out__pts', text: fmtPoints(r.points) + ' pts' }),
        b.by ? h('span', { class: 'lg-out__by', text: 'by ' + nameOf(ctx, b.by) }) : null);
    })));
  }
  root.append(h('h3', { text: `Points by place (${n} players)` }), placeTable(n, scoring, remaining.length));
}

/* ---------- 4. Review and post ---------- */

function renderReview(root, ctx, draft) {
  const s = ctx.settings;
  const ev = eventOf(ctx, draft.eventId);
  const { finish, done } = buildFinish(draft.checkedIn, draft.busts, draft.chop);
  if (!done) { draft.stage = 'play'; saveDraft(draft); return renderPlay(root, ctx, draft); }
  const rows = scoreNight({ finish, knockouts: draft.knockouts }, s.scoring);
  root.append(stepper(3));
  root.append(h('p', { class: 'lg-sub', text: `${fmtDate(ev.date)} · ${rows.length} players${draft.fixing ? ' · fixing a posted night' : ''}` }));

  root.append(h('div', { class: 'lg-tablewrap' }, h('table', { class: 'lg-table' },
    h('caption', { class: 'fam-visually-hidden', text: 'Final results' }),
    h('thead', null, h('tr', null, h('th', { scope: 'col', class: 'num' }, 'Place'), h('th', { scope: 'col' }, 'Player'), h('th', { scope: 'col', class: 'num' }, 'KO'), h('th', { scope: 'col', class: 'num' }, 'Pts'))),
    h('tbody', null, rows.map(r => h('tr', null,
      h('td', { class: 'num' }, ordinal(r.place) + (r.tied ? '*' : '')),
      h('th', { scope: 'row' }, nameOf(ctx, r.pid)),
      h('td', { class: 'num' }, r.knockouts || ''),
      h('td', { class: 'num lg-pts' }, fmtPoints(r.points))))))));
  if (rows.some(r => r.tied)) root.append(h('p', { class: 'lg-hint', text: '* Tied: these players share the average of the points for the places they cover.' }));

  const money = s.money;
  const admin = ctx.state.role === 'admin';
  const already = ctx.state.ledger.some(e => e.eventId === draft.eventId);
  let recordBox = null;
  if (money.buyInCents || money.rebuyCents || money.addOnCents) {
    const pot = nightPot(rows.length, money, draft);
    const shares = splitPot(pot.potCents, money.payoutSplit, money.payoutRoundCents);
    const parts = [`Buy-ins ${formatMoney(pot.buyInsCents)}`];
    if (pot.rebuyCount) parts.push(`${pot.rebuyCount} rebuy${pot.rebuyCount === 1 ? '' : 's'} ${formatMoney(pot.rebuysCents)}`);
    if (pot.addOnCount) parts.push(`${pot.addOnCount} add-on${pot.addOnCount === 1 ? '' : 's'} ${formatMoney(pot.addOnsCents)}`);
    if (pot.vegasCents) parts.push(`Vegas fund ${formatMoney(pot.vegasCents)}`);
    parts.push(`prize pot ${formatMoney(pot.potCents)}`);
    root.append(h('details', { class: 'lg-details', open: true },
      h('summary', null, 'Money for this night'),
      h('p', { text: parts.join(' · ') }),
      shares.length ? h('p', { text: 'Suggested payouts: ' + shares.map((c, i) => `${ordinal(i + 1)} ${formatMoney(c)}`).join(', ') + '.' }) : null,
      money.rebuyCents || money.addOnCents ? h('button', { class: 'fam-btn fam-btn--quiet', type: 'button', onclick: async () => { await extrasSheet(ctx, draft); rerender(ctx); } }, 'Edit rebuys / add-ons') : null,
      h('p', { class: 'lg-hint', text: 'Shown for reference. The app records money; it never moves it.' })));
    if (admin) {
      recordBox = h('input', { type: 'checkbox', checked: !already && !draft.fixing });
      root.append(h('label', { class: 'lg-switch' }, recordBox,
        h('span', null, already ? 'Record these in the money ledger again (entries for this night already exist)' : 'Also record buy-ins, the Vegas cut and payouts in the money ledger')));
    }
  }

  const status = h('p', { class: 'lg-post-status', role: 'status', 'aria-live': 'polite' });
  root.append(status);
  const postBtn = h('button', { class: 'fam-btn lg-grow', type: 'button', onclick: () => post() }, draft.fixing ? 'Re-post this night' : 'Post to standings');
  const back = () => {
    // un-chop, or undo the last bust, and go back to play
    if (draft.chop) draft.chop = false;
    else if (draft.busts.length) {
      const b = draft.busts.pop();
      if (b.by && draft.knockouts[b.by]) { draft.knockouts[b.by]--; if (!draft.knockouts[b.by]) delete draft.knockouts[b.by]; }
    }
    draft.stage = 'play'; saveDraft(draft); rerender(ctx);
  };
  root.append(h('div', { class: 'lg-dock' },
    draft.fixing ? h('button', { class: 'fam-btn fam-btn--quiet', type: 'button', onclick: () => { clearDraft(); rerender(ctx); } }, 'Cancel') : null,
    h('button', { class: 'fam-btn fam-btn--outline', type: 'button', disabled: draft.stage === 'posting', onclick: back }, '↶ Back'),
    postBtn));
  if (draft.fixing) root.append(h('p', { class: 'lg-hint', text: 'To change the order, use Back to undo busts one at a time, then tap players out again.' }));

  async function post() {
    if (posting) return;
    posting = true;
    postBtn.disabled = true;
    const withLedger = !!(recordBox && recordBox.checked);
    draft.stage = 'posting'; draft.withLedger = withLedger; saveDraft(draft);
    status.textContent = navigator.onLine === false ? 'No signal. Saved on this phone; it will post when you\'re back online.' : 'Posting…';
    try {
      const extras = { rebuys: money.rebuyCents ? (draft.rebuys || {}) : {}, addOns: money.addOnCents ? (draft.addOns || {}) : {} };
      await ctx.api.postNight({ eventId: draft.eventId, date: ev.date, finish, knockouts: draft.knockouts, ...extras });
      if (withLedger) await ctx.api.addLedger(nightLedgerEntries({ eventId: draft.eventId, date: ev.date, ...extras }, rows, money));
      draft.stage = 'posted'; saveDraft(draft);
      ctx.toast('Posted. The standings are updated.');
    } catch (ex) {
      draft.stage = 'review'; saveDraft(draft);
      status.textContent = 'Couldn\'t post: ' + (ex.message || ex) + ' Your night is still saved here; try again.';
      postBtn.disabled = false;
    } finally {
      posting = false;
      rerender(ctx);
    }
  }

  // A post that was started (maybe before a reload or with no signal) is resumed automatically.
  if (draft.stage === 'posting') {
    postBtn.disabled = true;
    if (recordBox) { recordBox.checked = !!draft.withLedger; recordBox.disabled = true; }
    status.textContent = navigator.onLine === false
      ? 'No signal. Saved on this phone; it will post when you\'re back online.'
      : 'Posting…';
    if (!posting) post();
  }
}

function renderPosted(root, ctx, draft) {
  const ev = eventOf(ctx, draft.eventId);
  root.append(h('div', { class: 'fam-card lg-done' },
    h('p', { class: 'lg-done__icon', 'aria-hidden': 'true', text: '♠' }),
    h('h3', { text: 'Night posted' }),
    h('p', { text: `${fmtDate(ev ? ev.date : draft.date)} is in the standings.` }),
    h('div', { class: 'lg-actions' },
      h('a', { class: 'fam-btn', href: '#standings', onclick: () => clearDraft() }, 'See standings'),
      h('button', { class: 'fam-btn fam-btn--outline', type: 'button', onclick: () => { clearDraft(); rerender(ctx); } }, 'Done'))));
}

/* ---------- Rebuys and add-ons ---------- */

/** A sheet with − / + counters per checked-in player, for add-ons and for fixing rebuys.
 *  Saves the draft after every tap. Only shows the kinds the league has a price for. */
function extrasSheet(ctx, draft) {
  const money = ctx.settings.money;
  const kinds = [];
  if (money.rebuyCents) kinds.push({ key: 'rebuys', label: 'Rebuys', price: money.rebuyCents });
  if (money.addOnCents) kinds.push({ key: 'addOns', label: 'Add-ons', price: money.addOnCents });
  const players = draft.checkedIn.slice().sort((a, b) => nameOf(ctx, a).localeCompare(nameOf(ctx, b)));
  return sheet(kinds.map(k => k.label).join(' and '), (close) => {
    const total = h('p', { class: 'lg-sub', 'aria-live': 'polite' });
    const drawTotal = () => {
      const pot = nightPot(draft.checkedIn.length, money, draft);
      total.textContent = kinds.map(k => `${k.label}: ${k.key === 'rebuys' ? pot.rebuyCount : pot.addOnCount} (${formatMoney(k.key === 'rebuys' ? pot.rebuysCents : pot.addOnsCents)})`).join(' · ');
    };
    const counter = (pid, k) => {
      const out = h('output', { class: 'lg-calc__n', text: String(draft[k.key][pid] || 0) });
      const step = (d) => {
        const v = Math.max(0, (draft[k.key][pid] || 0) + d);
        if (v) draft[k.key][pid] = v; else delete draft[k.key][pid];
        out.textContent = String(v);
        saveDraft(draft); drawTotal();
      };
      return h('div', { class: 'lg-actions lg-actions--split' },
        h('span', { text: k.label.replace(/s$/, '') }),
        h('button', { class: 'fam-btn fam-btn--outline', type: 'button', 'aria-label': `One fewer ${k.label.toLowerCase().replace(/s$/, '')} for ${nameOf(ctx, pid)}`, onclick: () => step(-1) }, '−'),
        out,
        h('button', { class: 'fam-btn fam-btn--outline', type: 'button', 'aria-label': `One more ${k.label.toLowerCase().replace(/s$/, '')} for ${nameOf(ctx, pid)}`, onclick: () => step(1) }, '+'));
    };
    drawTotal();
    return [
      total,
      h('ul', { class: 'lg-list' }, players.map(pid => h('li', { class: 'lg-extras' },
        h('strong', { text: nameOf(ctx, pid) }), ...kinds.map(k => counter(pid, k))))),
      h('button', { class: 'fam-btn lg-wide', type: 'button', onclick: () => close(true) }, 'Done')
    ];
  });
}

/* ---------- Points tables ---------- */

function placeTable(n, scoring, highlight) {
  const pts = pointsTable(n, scoring);
  return h('ol', { class: 'lg-places' }, pts.map((p, i) => h('li', { class: i + 1 === highlight ? 'is-next' : '' },
    h('span', { text: ordinal(i + 1) }), h('strong', { text: fmtPoints(p) }))));
}

function pointsCalculator(ctx) {
  const scoring = ctx.settings.scoring;
  const wrap = h('div', { class: 'lg-calc' });
  let n = Math.max(2, ctx.state.players.filter(p => p.active !== false).length || 8);
  const out = h('div');
  const label = h('output', { class: 'lg-calc__n', 'aria-live': 'polite' });
  const draw = () => {
    label.textContent = `${n} players`;
    out.replaceChildren(placeTable(n, scoring));
  };
  wrap.append(h('div', { class: 'lg-actions lg-actions--split' },
    h('button', { class: 'fam-btn fam-btn--outline', type: 'button', 'aria-label': 'One fewer player', onclick: () => { n = Math.max(2, n - 1); draw(); } }, '−'),
    label,
    h('button', { class: 'fam-btn fam-btn--outline', type: 'button', 'aria-label': 'One more player', onclick: () => { n = Math.min(60, n + 1); draw(); } }, '+')), out);
  draw();
  const extra = [];
  if (Number(scoring.attendanceBonus)) extra.push(`+${fmtPoints(Number(scoring.attendanceBonus))} for playing`);
  if (Number(scoring.knockoutBonus)) extra.push(`+${fmtPoints(Number(scoring.knockoutBonus))} per knockout`);
  if (extra.length) wrap.append(h('p', { class: 'lg-hint', text: 'Plus ' + extra.join(' and ') + '.' }));
  return wrap;
}
