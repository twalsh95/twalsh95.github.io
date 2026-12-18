/* Rules tab: sections the commissioner edits as plain text with simple formatting (richtext.js).
 * {placeholders} pull numbers from Settings so the rules never drift from the real settings. */

import { h, sheet, field, confirmSheet } from './ui.js';
import { renderRich, fillRules } from './richtext.js';
import { describeScoring, TIEBREAKERS } from './scoring.js';
import { formatMoney } from './money.js';
import { DEFAULT_RULES } from './defaults.js';

/* Values for {placeholders}. A setting that is blank or zero gives '', and fillRules() then leaves
 * out the whole line that uses it, so a league can skip anything it doesn't do. */
export function ruleVars(settings) {
  const m = settings.money, cur = m.currency;
  const sched = { none: '', season: ' per season', monthly: ' per month', nightly: ' per night played' }[m.duesSchedule];
  const cash = (c) => (c ? formatMoney(c, cur) : '');
  const count = (n) => (n ? String(n) : '');
  return {
    leagueName: settings.name,
    buyIn: cash(m.buyInCents),
    rebuy: cash(m.rebuyCents),
    addOn: cash(m.addOnCents),
    vegasPerNight: cash(m.vegasPerNightCents),
    dues: m.duesSchedule !== 'none' && m.duesCents ? formatMoney(m.duesCents, cur) + sched : '',
    vegasTarget: cash(m.vegasTargetCents),
    dropWorst: count(settings.season.dropWorst),
    seasonNights: count(settings.season.nights),
    minNights: count(settings.season.minNights),
    cashPlaces: count(settings.scoring.cashPlaces),
    payoutSplit: m.payoutSplit.length ? m.payoutSplit.map(p => p + '%').join(' / ') : '',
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
    rules.sections.filter(s => admin || s.id === 'scoring' || fillRules(s.body, vars).text).map(s => h('a', { class: 'fam-badge', href: '#rules', onclick: (e) => {
      e.preventDefault();
      const t = document.getElementById('rule-' + s.id);
      if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } }, s.title))));

  rules.sections.forEach((s, i) => {
    const filled = fillRules(s.body, vars);
    const empty = !filled.text && s.id !== 'scoring';   // scoring always has the automatic summary
    if (empty && !admin) return;                         // nothing filled in yet: members don't see it
    const sec = h('section', { class: 'fam-card lg-rule', id: 'rule-' + s.id, 'aria-labelledby': 'rh-' + s.id },
      h('div', { class: 'lg-titlerow' },
        h('h3', { id: 'rh-' + s.id, text: s.title }),
        admin ? h('button', { class: 'fam-btn fam-btn--quiet', type: 'button', 'aria-label': 'Edit ' + s.title, onclick: () => editSection(ctx, rules, i) }, 'Edit') : null),
      h('div', { class: 'lg-rich' }, renderRich(filled.text)));
    if (admin && (empty || filled.hidden)) {
      sec.append(h('p', { class: 'lg-hint lg-hidden-note', text: empty
        ? 'Hidden from the league: nothing is filled in yet. Tap Edit to add text, or delete the section if your league doesn\'t use it.'
        : `${filled.hidden} line${filled.hidden === 1 ? '' : 's'} hidden from the league: a setting it uses is blank, or it still has [bracketed] text to fill in.` }));
    }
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
  const draw = () => {
    const f = fillRules(body.value, vars);
    preview.replaceChildren(renderRich(f.text));
    if (f.hidden) preview.append(h('p', { class: 'lg-hint', text: `${f.hidden} line${f.hidden === 1 ? '' : 's'} won't show to the league yet (a blank setting or [bracketed] text).` }));
  };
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
