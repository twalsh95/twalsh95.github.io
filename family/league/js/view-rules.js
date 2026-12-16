/* Rules tab: sections the commissioner edits as plain text with simple formatting (richtext.js).
 * {placeholders} pull numbers from Settings so the rules never drift from the real settings. */

import { h, sheet, field, confirmSheet } from './ui.js';
import { renderRich, fillPlaceholders } from './richtext.js';
import { describeScoring, TIEBREAKERS } from './scoring.js';
import { formatMoney } from './money.js';
import { DEFAULT_RULES } from './defaults.js';

export function ruleVars(settings) {
  const m = settings.money, cur = m.currency;
  const sched = { none: '', season: ' per season', monthly: ' per month', nightly: ' per night played' }[m.duesSchedule];
  return {
    leagueName: settings.name,
    buyIn: m.buyInCents ? formatMoney(m.buyInCents, cur) : '[not set]',
    vegasPerNight: m.vegasPerNightCents ? formatMoney(m.vegasPerNightCents, cur) : 'None',
    dues: m.duesSchedule !== 'none' && m.duesCents ? formatMoney(m.duesCents, cur) + sched : 'none',
    vegasTarget: m.vegasTargetCents ? formatMoney(m.vegasTargetCents, cur) : '[not set]',
    dropWorst: String(settings.season.dropWorst),
    seasonNights: String(settings.season.nights),
    cashPlaces: String(settings.scoring.cashPlaces),
    payoutSplit: m.payoutSplit.map(p => p + '%').join(' / '),
    tiebreakers: settings.scoring.tiebreakers.map((k, i) => `${i + 1}. ${TIEBREAKERS[k].label}`).join('\n') || 'Tied players share the place.',
    vegasMethod: settings.vegas.method === 'finalNight'
      ? 'The Vegas trip goes to the winner of the final night.'
      : 'The Vegas trip goes to the points leader at the end of the season.'
  };
}

export function render(root, ctx) {
  const { state, settings } = ctx;
  const admin = state.role === 'admin';
  const rules = state.rules && Array.isArray(state.rules.sections) ? state.rules : DEFAULT_RULES;
  const vars = ruleVars(settings);

  root.append(h('div', { class: 'lg-titlerow' }, h('h2', { text: 'Rules' }),
    admin ? h('button', { class: 'fam-btn fam-btn--outline', type: 'button', onclick: () => editSection(ctx, rules, -1) }, '+ Section') : null));

  root.append(h('nav', { class: 'lg-toc', 'aria-label': 'Rule sections' },
    rules.sections.map(s => h('a', { class: 'fam-badge', href: '#rules', onclick: (e) => {
      e.preventDefault();
      const t = document.getElementById('rule-' + s.id);
      if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } }, s.title))));

  rules.sections.forEach((s, i) => {
    const sec = h('section', { class: 'fam-card lg-rule', id: 'rule-' + s.id, 'aria-labelledby': 'rh-' + s.id },
      h('div', { class: 'lg-titlerow' },
        h('h3', { id: 'rh-' + s.id, text: s.title }),
        admin ? h('button', { class: 'fam-btn fam-btn--quiet', type: 'button', 'aria-label': 'Edit ' + s.title, onclick: () => editSection(ctx, rules, i) }, 'Edit') : null),
      h('div', { class: 'lg-rich' }, renderRich(fillPlaceholders(s.body, vars))));
    if (s.id === 'scoring') {
      sec.append(h('div', { class: 'lg-auto' },
        h('p', { class: 'lg-eyebrow', text: 'How points work (from the current settings)' }),
        h('ul', null, describeScoring(settings.scoring).map(line => h('li', { text: line })))));
    }
    root.append(sec);
  });

  if (admin) {
    root.append(h('details', { class: 'lg-details' },
      h('summary', null, 'Formatting help'),
      h('ul', null,
        h('li', { text: '**bold** and *italic*' }),
        h('li', { text: 'A line starting "- " is a bullet; "1. " is numbered.' }),
        h('li', { text: '"# " or "## " starts a heading. A blank line starts a new paragraph.' }),
        h('li', { text: 'These fill in from Settings: ' + Object.keys(vars).map(k => '{' + k + '}').join(' ') }))));
  }
}

async function editSection(ctx, rules, index) {
  const isNew = index < 0;
  const s = isNew ? { id: 's' + Date.now().toString(36), title: '', body: '' } : rules.sections[index];
  const title = h('input', { type: 'text', maxlength: 60, value: s.title, required: true });
  const body = h('textarea', { rows: 12, maxlength: 8000, class: 'lg-mono' }, s.body);
  const preview = h('div', { class: 'lg-rich lg-preview' });
  const vars = ruleVars(ctx.settings);
  const draw = () => preview.replaceChildren(renderRich(fillPlaceholders(body.value, vars)));
  body.addEventListener('input', draw);
  draw();
  const err = h('p', { class: 'lg-error', role: 'alert' });
  const save = async (sections) => {
    try { await ctx.api.saveRules({ sections }); ctx.toast('Rules saved.'); return true; }
    catch (ex) { err.textContent = ex.message; return false; }
  };
  const n = rules.sections.length;
  const move = async (close, dir) => {
    const list = rules.sections.slice();
    const j = index + dir;
    [list[index], list[j]] = [list[j], list[index]];
    if (await save(list)) close(true);
  };
  await sheet(isNew ? 'New section' : 'Edit section', (close) => h('form', { class: 'lg-form', onsubmit: async (e) => {
    e.preventDefault();
    if (!title.value.trim()) { err.textContent = 'Give the section a title.'; return; }
    const next = { id: s.id, title: title.value.trim(), body: body.value.replace(/\r\n?/g, '\n') };
    const list = rules.sections.slice();
    if (isNew) list.push(next); else list[index] = next;
    if (await save(list)) close(true);
  } },
    field('Title', title), field('Text', body, 'Plain text. See "Formatting help" at the bottom of the Rules page.'),
    h('p', { class: 'lg-eyebrow', text: 'Preview' }), preview, err,
    h('div', { class: 'lg-actions' },
      !isNew && index > 0 ? h('button', { class: 'fam-btn fam-btn--quiet', type: 'button', onclick: () => move(close, -1) }, '↑ Move up') : null,
      !isNew && index < n - 1 ? h('button', { class: 'fam-btn fam-btn--quiet', type: 'button', onclick: () => move(close, 1) }, '↓ Move down') : null,
      !isNew ? h('button', { class: 'fam-btn fam-btn--outline lg-btn--danger-outline', type: 'button', onclick: async () => {
        if (!(await confirmSheet('Delete this section?', `"${s.title}" will be removed from the rules.`, 'Delete', true))) return;
        if (await save(rules.sections.filter((_, i) => i !== index))) close(true);
      } }, 'Delete') : null,
      h('button', { class: 'fam-btn', type: 'submit' }, 'Save'))));
}
