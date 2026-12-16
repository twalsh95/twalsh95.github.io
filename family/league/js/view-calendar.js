/* Calendar tab: next game card, upcoming and past nights, .ics downloads, commissioner editing. */

import { h, fmtDate, fmtDateLong, fmtTime, todayISO, daysUntil, download, sheet, field, confirmSheet, emptyState } from './ui.js';
import { buildIcs, icsFilename } from './ics.js';

/** Played if a night has been posted for it; otherwise its saved status. */
export function eventStatus(ev, nights) {
  if (nights.some(n => n.id === ev.id || n.eventId === ev.id)) return 'played';
  return ev.status === 'cancelled' ? 'cancelled' : 'scheduled';
}

export function nextGame(events, nights, today) {
  return events
    .filter(e => e.date >= today && eventStatus(e, nights) === 'scheduled')
    .sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')))[0] || null;
}

const STATUS_LABEL = { scheduled: 'Scheduled', played: 'Played', cancelled: 'Cancelled' };

export function render(root, ctx) {
  const { state, settings } = ctx;
  const admin = ctx.state.role === 'admin';
  const today = todayISO();
  const events = state.events.slice().sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));

  root.append(h('div', { class: 'lg-titlerow' }, h('h2', { text: 'Calendar' }),
    admin ? h('button', { class: 'fam-btn', type: 'button', onclick: () => editEvent(ctx, null) }, '+ Add night') : null));

  const next = nextGame(events, state.nights, today);
  if (next) {
    const d = daysUntil(next.date, today);
    root.append(h('section', { class: 'fam-card lg-next', 'aria-labelledby': 'next-h' },
      h('p', { class: 'lg-eyebrow', id: 'next-h', text: d === 0 ? 'Next game · tonight' : d === 1 ? 'Next game · tomorrow' : `Next game · in ${d} days` }),
      h('p', { class: 'lg-next__date', text: fmtDateLong(next.date) }),
      next.time ? h('p', { class: 'lg-next__time', text: fmtTime(next.time) }) : null,
      details(next),
      h('div', { class: 'lg-actions' },
        icsButton(next, settings, 'Add to calendar'),
        admin ? h('button', { class: 'fam-btn fam-btn--outline', type: 'button', onclick: () => editEvent(ctx, next) }, 'Edit') : null)));
  } else {
    root.append(h('div', { class: 'fam-card lg-next' }, h('p', { class: 'lg-eyebrow', text: 'Next game' }), h('p', { text: 'No league night is scheduled yet.' })));
  }

  const upcoming = events.filter(e => e.date >= today && e !== next);
  const past = events.filter(e => e.date < today).reverse();
  root.append(h('h3', { text: 'Coming up' }));
  root.append(upcoming.length ? h('ul', { class: 'lg-list' }, upcoming.map(e => eventItem(e, ctx))) : emptyState('Nothing else on the calendar yet.'));
  root.append(h('h3', { text: 'Earlier' }));
  root.append(past.length ? h('ul', { class: 'lg-list' }, past.map(e => eventItem(e, ctx))) : emptyState('No earlier nights.'));
}

function details(e) {
  return h('dl', { class: 'lg-dl' },
    e.host ? [h('dt', { text: 'Host' }), h('dd', { text: e.host })] : null,
    e.location ? [h('dt', { text: 'Where' }), h('dd', { text: e.location })] : null,
    e.notes ? [h('dt', { text: 'Notes' }), h('dd', { text: e.notes })] : null);
}

function icsButton(e, settings, label) {
  return h('button', { class: 'fam-btn' + (label ? '' : ' fam-btn--outline'), type: 'button', 'aria-label': label ? null : `Add ${fmtDate(e.date)} to calendar`,
    onclick: () => download(icsFilename(e), buildIcs(e, settings.name, settings.schedule.durationMinutes), 'text/calendar') },
    label || '+ Calendar');
}

function eventItem(e, ctx) {
  const status = eventStatus(e, ctx.state.nights);
  const admin = ctx.state.role === 'admin';
  return h('li', { class: 'lg-event is-' + status },
    h('div', { class: 'lg-event__main' },
      h('p', { class: 'lg-event__date' }, h('strong', { text: fmtDate(e.date) }), e.time ? ' · ' + fmtTime(e.time) : '',
        ' ', h('span', { class: 'fam-badge lg-status--' + status, text: STATUS_LABEL[status] })),
      e.host ? h('p', { class: 'lg-event__line', text: 'Host: ' + e.host }) : null,
      e.location ? h('p', { class: 'lg-event__line', text: e.location }) : null,
      e.notes ? h('p', { class: 'lg-event__line lg-muted', text: e.notes }) : null),
    h('div', { class: 'lg-event__actions' },
      status === 'scheduled' ? icsButton(e, ctx.settings) : null,
      admin ? h('button', { class: 'fam-btn fam-btn--quiet', type: 'button', onclick: () => editEvent(ctx, e) }, 'Edit') : null));
}

async function editEvent(ctx, ev) {
  const s = ctx.settings;
  const e = ev || { date: todayISO(), time: s.schedule.defaultTime, host: '', location: '', notes: '', status: 'scheduled' };
  const played = ev && eventStatus(ev, ctx.state.nights) === 'played';
  const date = h('input', { type: 'date', required: true, value: e.date });
  const time = h('input', { type: 'time', value: e.time || '' });
  const host = h('input', { type: 'text', maxlength: 60, value: e.host || '', list: 'lg-player-names', autocomplete: 'off' });
  const loc = h('input', { type: 'text', maxlength: 120, value: e.location || '' });
  const notes = h('textarea', { rows: 3, maxlength: 500 }, e.notes || '');
  const status = h('select', null,
    h('option', { value: 'scheduled', selected: e.status !== 'cancelled' }, 'Scheduled'),
    h('option', { value: 'cancelled', selected: e.status === 'cancelled' }, 'Cancelled'));
  const err = h('p', { class: 'lg-error', role: 'alert' });
  const names = h('datalist', { id: 'lg-player-names' }, ctx.state.players.filter(p => p.active !== false).map(p => h('option', { value: p.name })));
  await sheet(ev ? 'Edit night' : 'Add a night', (close) => h('form', { class: 'lg-form', onsubmit: async (x) => {
    x.preventDefault();
    if (!date.value) { err.textContent = 'Pick a date.'; return; }
    try {
      await ctx.api.saveEvent({ ...(ev || {}), date: date.value, time: time.value, host: host.value.trim(), location: loc.value.trim(), notes: notes.value.trim(), status: status.value });
      ctx.toast(ev ? 'Night updated.' : 'Night added.');
      close(true);
    } catch (ex) { err.textContent = ex.message; }
  } },
    field('Date', date), field('Start time', time), field('Host', host), names, field('Location', loc), field('Notes', notes),
    played ? h('p', { class: 'lg-hint', text: 'Results are posted for this night, so it shows as Played.' }) : field('Status', status),
    err,
    h('div', { class: 'lg-actions' },
      ev && !played ? h('button', { class: 'fam-btn fam-btn--outline lg-btn--danger-outline', type: 'button', onclick: async () => {
        if (!(await confirmSheet('Delete this night?', `${fmtDate(ev.date)} will be removed from the calendar. Mark it Cancelled instead if people should see it was called off.`, 'Delete', true))) return;
        try { await ctx.api.deleteEvent(ev.id); ctx.toast('Night deleted.'); close(true); } catch (ex) { err.textContent = ex.message; }
      } }, 'Delete') : null,
      h('button', { class: 'fam-btn', type: 'submit' }, 'Save'))));
}
