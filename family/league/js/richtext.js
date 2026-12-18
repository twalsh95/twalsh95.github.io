/* A tiny, safe formatter for the Rules page. Builds DOM nodes with textContent only:
 * no innerHTML, so raw HTML typed into a rule shows up as plain text and never runs.
 *
 *   # Heading / ## Smaller heading
 *   - bullet  (or * bullet)
 *   1. numbered
 *   **bold**  *italic*
 *   blank line = new paragraph; single line break kept inside a paragraph
 *   {placeholders} are filled from the league settings before rendering
 */

import { h } from './ui.js';

/** Replace {name} with vars[name]; unknown names stay as typed. */
export function fillPlaceholders(text, vars) {
  return String(text || '').replace(/\{([a-zA-Z]+)\}/g, (m, k) => (vars && vars[k] != null ? String(vars[k]) : m));
}

/** Fill a rule section for display, leaving out what isn't set up yet, so blank settings never
 *  show as "[not set]" or "$0.00":
 *   - a line using a {setting} that is blank ('') is dropped
 *   - a line still holding [square-bracket] template text is dropped (it hasn't been filled in)
 *  Returns { text, hidden } where hidden counts the lines left out. A section whose text ends up
 *  empty should not be shown to members. Pure: no DOM. */
export function fillRules(text, vars) {
  let hidden = 0;
  const kept = [];
  String(text || '').replace(/\r\n?/g, '\n').split('\n').forEach(line => {
    const keys = [...line.matchAll(/\{([a-zA-Z]+)\}/g)].map(m => m[1]);
    const blank = keys.some(k => vars && Object.prototype.hasOwnProperty.call(vars, k) && (vars[k] == null || vars[k] === ''));
    const template = /\[[^\]\n]*\]/.test(line);
    if (blank || template) { hidden++; return; }
    kept.push(fillPlaceholders(line, vars));
  });
  // tidy: no leading/trailing blank lines, no runs of blank lines
  const out = kept.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  return { text: out, hidden };
}

/** Inline **bold** and *italic* into an array of nodes. */
export function inline(text) {
  const out = [];
  const re = /\*\*([^*]+)\*\*|\*([^*\s][^*]*)\*/g;
  let last = 0, m;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(document.createTextNode(text.slice(last, m.index)));
    out.push(m[1] != null ? h('strong', { text: m[1] }) : h('em', { text: m[2] }));
    last = re.lastIndex;
  }
  if (last < text.length) out.push(document.createTextNode(text.slice(last)));
  return out;
}

/** Render rule text to a DocumentFragment. */
export function renderRich(text) {
  const frag = document.createDocumentFragment();
  const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n');
  let para = null, list = null;
  const endPara = () => { para = null; };
  const endList = () => { list = null; };
  for (const raw of lines) {
    const line = raw.replace(/\s+$/, '');
    let m;
    if (!line.trim()) { endPara(); endList(); continue; }
    if ((m = /^(#{1,2})\s+(.*)$/.exec(line))) {
      endPara(); endList();
      frag.append(h(m[1].length === 1 ? 'h3' : 'h4', null, inline(m[2])));
      continue;
    }
    if ((m = /^\s*[-*]\s+(.*)$/.exec(line))) {
      endPara();
      if (!list || list.tagName !== 'UL') { list = h('ul'); frag.append(list); }
      list.append(h('li', null, inline(m[1])));
      continue;
    }
    if ((m = /^\s*\d+[.)]\s+(.*)$/.exec(line))) {
      endPara();
      if (!list || list.tagName !== 'OL') { list = h('ol'); frag.append(list); }
      list.append(h('li', null, inline(m[1])));
      continue;
    }
    endList();
    if (!para) { para = h('p'); frag.append(para); }
    else para.append(h('br'));
    para.append(...inline(line));
  }
  return frag;
}
