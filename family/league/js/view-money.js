/* Money tab: Vegas fund progress, who's paid up, and the ledger. The app only RECORDS money. */

import { h, fmtDate, todayISO, sheet, field, confirmSheet, emptyState } from './ui.js';
import { summarize, formatMoney, parseMoney, ENTRY_TYPES } from './money.js';

const SCHEDULE_LABEL = { none: 'No dues', season: 'once a season', monthly: 'a month', nightly: 'a night played' };

export function render(root, ctx) {
  const { state, settings, standings } = ctx;
  const admin = state.role === 'admin';
  const money = settings.money;
  const played = Object.fromEntries(standings.rows.map(r => [r.pid, r.nights]));
  const sum = summarize(state.players, state.ledger, settings, played, todayISO());
  const cur = money.currency;

  root.append(h('div', { class: 'lg-titlerow' }, h('h2', { text: 'Money' }),
    admin ? h('button', { class: 'fam-btn', type: 'button', onclick: () => addEntry(ctx) }, '+ Record') : null));
  root.append(h('p', { class: 'lg-hint', text: 'A record of league money. The app never sends, holds or moves money.' }));

  // Vegas fund
  const v = sum.vegas;
  root.append(h('section', { class: 'fam-card lg-vegas', 'aria-labelledby': 'vegas-h' },
    h('h3', { id: 'vegas-h', text: 'Vegas fund' }),
    h('p', { class: 'lg-vegas__amt' }, h('strong', { text: formatMoney(v.totalCents, cur) }),
      v.targetCents ? ` of ${formatMoney(v.targetCents, cur)}` : ''),
    v.targetCents ? h('div', { class: 'lg-progress', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': v.pct, 'aria-label': 'Vegas fund progress' },
      h('span', { style: `width:${v.pct}%` })) : null,
    h('p', { class: 'lg-hint', text: v.targetCents ? `${v.pct}% of the way there.` + (money.vegasPerNightCents ? ` ${formatMoney(money.vegasPerNightCents, cur)} of each buy-in goes in.` : '') : 'No target set yet.' })));

  // Dues
  root.append(h('h3', { text: 'Dues' }));
  if (money.duesSchedule === 'none' || !money.duesCents) {
    root.append(h('p', { class: 'lg-hint', text: 'No dues are set for this league.' }));
  } else {
    root.append(h('p', { class: 'lg-sub', text: `${formatMoney(money.duesCents, cur)} ${SCHEDULE_LABEL[money.duesSchedule]}` }));
    root.append(h('ul', { class: 'lg-list lg-dues' }, sum.players.slice().sort((a, b) => a.balanceCents - b.balanceCents || a.name.localeCompare(b.name)).map(p =>
      h('li', null,
        h('span', { class: 'lg-dues__name', text: p.name }),
        h('span', { class: 'lg-dues__paid', text: `paid ${formatMoney(p.paidCents, cur)}` }),
        p.status === 'paid'
          ? h('span', { class: 'fam-badge lg-status--paid' }, p.balanceCents > 0 ? `Ahead ${formatMoney(p.balanceCents, cur)}` : 'Paid up')
          : h('span', { class: 'fam-badge lg-status--owes' }, `Owes ${formatMoney(-p.balanceCents, cur)}`)))));
  }

  // Ledger
  root.append(h('h3', { text: 'Ledger' }));
  const filter = h('select', { 'aria-label': 'Show entries of type', onchange: () => drawList() },
    h('option', { value: '' }, 'All entries'),
    Object.entries(ENTRY_TYPES).map(([k, label]) => h('option', { value: k }, label)));
  const listWrap = h('div');
  root.append(h('div', { class: 'lg-field' }, filter), listWrap);
  const nameOf = (pid) => { const p = state.players.find(x => x.id === pid); return p ? p.name : ''; };
  function drawList() {
    const items = state.ledger.filter(e => !filter.value || e.type === filter.value)
      .slice().sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    listWrap.replaceChildren(items.length ? h('ul', { class: 'lg-list lg-ledger' }, items.slice(0, 200).map(e => h('li', null,
      h('div', { class: 'lg-ledger__main' },
        h('strong', { text: ENTRY_TYPES[e.type] || e.type }),
        e.pid ? h('span', { text: ' · ' + nameOf(e.pid) }) : null,
        h('span', { class: 'lg-muted', text: ' · ' + fmtDate(e.date) }),
        e.note ? h('p', { class: 'lg-ledger__note', text: e.note }) : null),
      h('span', { class: 'lg-ledger__amt' + (e.amountCents < 0 ? ' is-neg' : '') }, formatMoney(e.amountCents, cur)),
      admin ? h('button', { class: 'fam-btn fam-btn--quiet', type: 'button', 'aria-label': 'Delete this entry', onclick: async () => {
        if (!(await confirmSheet('Delete this entry?', `${ENTRY_TYPES[e.type]} ${formatMoney(e.amountCents, cur)} on ${fmtDate(e.date)} will be removed from the record.`, 'Delete', true))) return;
        try { await ctx.api.deleteLedger(e.id); ctx.toast('Entry deleted.'); } catch (ex) { ctx.toast(ex.message); }
      } }, '✕') : null))) : emptyState('Nothing recorded yet.'));
  }
  drawList();
  root.append(h('p', { class: 'lg-hint', text: `Recorded so far: buy-ins ${formatMoney(sum.buyinsCents, cur)}, payouts ${formatMoney(sum.payoutsCents, cur)}.` }));
}

async function addEntry(ctx) {
  const players = ctx.state.players.filter(p => p.active !== false).sort((a, b) => a.name.localeCompare(b.name));
  const type = h('select', null, Object.entries(ENTRY_TYPES).map(([k, label]) => h('option', { value: k }, label)));
  const pid = h('select', null, h('option', { value: '' }, '(No player)'), players.map(p => h('option', { value: p.id }, p.name)));
  const applies = h('select', null, h('option', { value: 'dues' }, 'A player\'s dues'), h('option', { value: 'vegas' }, 'The Vegas fund'));
  const amount = h('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', placeholder: '0.00' });
  const date = h('input', { type: 'date', value: todayISO() });
  const note = h('input', { type: 'text', maxlength: 140 });
  const err = h('p', { class: 'lg-error', role: 'alert' });
  const appliesField = field('Adjusts', applies);
  const amountHint = h('p', { class: 'lg-hint' });
  const sync = () => {
    const adj = type.value === 'adjustment';
    appliesField.hidden = !adj;
    amountHint.textContent = adj ? 'Use a minus sign to take money off (for example -5.00).' : '';
    const m = ctx.settings.money;
    if (!amount.value) {
      if (type.value === 'dues' && m.duesCents) amount.placeholder = (m.duesCents / 100).toFixed(2);
      else if (type.value === 'buyin' && m.buyInCents) amount.placeholder = (m.buyInCents / 100).toFixed(2);
      else amount.placeholder = '0.00';
    }
  };
  type.addEventListener('change', sync);
  sync();
  await sheet('Record money', (close) => h('form', { class: 'lg-form', onsubmit: async (e) => {
    e.preventDefault();
    const cents = parseMoney(amount.value || amount.placeholder);
    const adj = type.value === 'adjustment';
    if (cents == null || cents === 0) { err.textContent = 'Enter an amount, like 20 or 20.50.'; return; }
    if (cents < 0 && !adj) { err.textContent = 'Only adjustments can be negative.'; return; }
    const needsPlayer = ['dues', 'buyin', 'payout'].includes(type.value) || (adj && applies.value === 'dues');
    if (needsPlayer && !pid.value) { err.textContent = 'Pick the player.'; return; }
    const entry = { type: type.value, amountCents: cents, date: date.value || todayISO(), note: note.value.trim() };
    if (pid.value && (needsPlayer || type.value === 'vegas')) entry.pid = pid.value;
    if (adj) entry.applies = applies.value;
    try { await ctx.api.addLedger([entry]); ctx.toast('Recorded.'); close(true); }
    catch (ex) { err.textContent = ex.message; }
  } },
    field('What', type), appliesField, field('Player', pid), field('Amount ($)', amount), amountHint, field('Date', date), field('Note (optional)', note), err,
    h('div', { class: 'lg-actions' }, h('button', { class: 'fam-btn lg-wide', type: 'submit' }, 'Save'))));
}
