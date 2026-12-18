/* Import league results from a spreadsheet (pure functions; the sheet UI is in view-settings.js).
 *
 * Two layouts are understood, from a CSV file or cells pasted straight from Sheets, Excel or Numbers:
 *
 *   One row per player per night        One row per night, one column per player
 *   Date      | Player | Place | KOs    Date      | Ace | Bea | Cal
 *   1/10/2025 | Ace    | 1     | 2      1/10/2025 | 1   | 3   | 2
 *   1/10/2025 | Bea    | 2     |        2/14/2025 | 2   |     | 1      (blank = didn't play)
 *
 * The first layout may also have Knockouts, Rebuys and Add-ons columns. Places may be written
 * "1", "1st" or "#1"; tied players share a place, as on the Night tab. */

const HEAD = {
  date: /^(date|night|day|game ?date)$/,
  player: /^(player|name|players|who)$/,
  place: /^(place|finish|position|pos|rank|result|finished)$/,
  knockouts: /^(knockouts?|kos?|bounties|bounty|eliminations|elims)$/,
  rebuys: /^(rebuys?|re-buys?|buy ?backs?)$/,
  addOns: /^(add-?ons?|add ons?)$/
};
const key = (s) => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');

/** Split delimited text into rows of cells. Handles quotes, and tab, comma or semicolon. */
export function splitTable(text) {
  const src = String(text || '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const first = src.split('\n').find((l) => l.trim()) || '';
  const count = (c) => first.split(c).length - 1;
  const delim = count('\t') ? '\t' : count(';') > count(',') ? ';' : ',';
  const rows = [];
  let row = [], cell = '', q = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (q) {
      if (c === '"' && src[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"' && cell === '') q = true;
    else if (c === delim) { row.push(cell.trim()); cell = ''; }
    else if (c === '\n') { row.push(cell.trim()); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  row.push(cell.trim()); rows.push(row);
  return rows.filter((r) => r.some((c) => c !== ''));
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const pad = (n) => String(n).padStart(2, '0');
const valid = (y, m, d) => {
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? `${y}-${pad(m)}-${pad(d)}` : '';
};
const year = (y) => { y = Number(y); return y < 100 ? 2000 + y : y; };

/** A spreadsheet date to YYYY-MM-DD, or '' if it isn't one. US order (month first) for 1/2/2025. */
export function parseDate(s) {
  const t = String(s || '').trim();
  let m;
  if ((m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return valid(+m[1], +m[2], +m[3]);
  if ((m = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/))) return valid(year(m[3]), +m[1], +m[2]);
  // "Jan 10, 2025", "10 Jan 2025", "Friday, January 10, 2025"
  const mon = MONTHS.findIndex((x) => new RegExp('\\b' + x, 'i').test(t));
  const y = t.match(/\b(\d{4})\b/);
  const d = t.replace(/\b\d{4}\b/, '').match(/\b(\d{1,2})(st|nd|rd|th)?\b/);
  if (mon >= 0 && y && d) return valid(+y[1], mon + 1, +d[1]);
  return '';
}

/** "1", "1st", "#1", "1.0" -> 1. Blank, "-", "x", "DNP" -> 0 (didn't play). Anything else -> NaN. */
export function parsePlace(s) {
  const t = String(s || '').trim().toLowerCase();
  if (!t || /^(-+|x|dnp|n\/?a|absent|out)$/.test(t)) return 0;
  const m = t.match(/^#?\s*(\d+)(\.0+)?\s*(st|nd|rd|th)?$/);
  return m ? Number(m[1]) : NaN;
}
const count = (s) => { const n = parseInt(String(s || '').replace(/[^\d]/g, ''), 10); return n > 0 ? Math.min(n, 99) : 0; };

/**
 * Read results out of a table of text.
 * Returns { layout: 'long'|'wide'|'', nights: [{ date, rows: [{ name, place, knockouts, rebuys, addOns }] }], problems: [string] }.
 */
export function parseResults(text) {
  const rows = splitTable(text);
  const out = { layout: '', nights: [], problems: [] };
  if (rows.length < 2) { out.problems.push('Paste a header row and at least one row of results.'); return out; }
  const head = rows[0].map(key);
  const col = (k) => head.findIndex((x) => HEAD[k].test(x));
  const byDate = new Map();
  const add = (date, r) => { if (!byDate.has(date)) byDate.set(date, []); byDate.get(date).push(r); };

  const iDate = col('date'), iPlayer = col('player'), iPlace = col('place');
  if (iDate >= 0 && iPlayer >= 0 && iPlace >= 0) {
    out.layout = 'long';
    const iKo = col('knockouts'), iRe = col('rebuys'), iAdd = col('addOns');
    rows.slice(1).forEach((r, i) => {
      const line = i + 2;
      const date = parseDate(r[iDate]);
      const name = String(r[iPlayer] || '').trim().slice(0, 40);
      const place = parsePlace(r[iPlace]);
      if (!date) { out.problems.push(`Row ${line}: "${r[iDate] || ''}" isn't a date.`); return; }
      if (!name) { out.problems.push(`Row ${line}: no player name.`); return; }
      if (Number.isNaN(place)) { out.problems.push(`Row ${line}: "${r[iPlace]}" isn't a place.`); return; }
      if (!place) return;   // didn't play
      add(date, { name, place, knockouts: iKo >= 0 ? count(r[iKo]) : 0, rebuys: iRe >= 0 ? count(r[iRe]) : 0, addOns: iAdd >= 0 ? count(r[iAdd]) : 0 });
    });
  } else {
    const di = iDate >= 0 ? iDate : 0;
    if (!parseDate(rows[1][di])) {
      out.problems.push('Couldn\'t tell how this sheet is laid out. Use a Date column plus either Player and Place columns, or one column per player.');
      return out;
    }
    out.layout = 'wide';
    const names = rows[0].map((n, i) => (i === di ? '' : String(n || '').trim().slice(0, 40)));
    rows.slice(1).forEach((r, i) => {
      const line = i + 2;
      const date = parseDate(r[di]);
      if (!date) { out.problems.push(`Row ${line}: "${r[di] || ''}" isn't a date.`); return; }
      names.forEach((name, c) => {
        if (!name) return;
        const place = parsePlace(r[c]);
        if (Number.isNaN(place)) { out.problems.push(`Row ${line}, ${name}: "${r[c]}" isn't a place.`); return; }
        if (place) add(date, { name, place, knockouts: 0, rebuys: 0, addOns: 0 });
      });
    });
  }

  [...byDate.keys()].sort().forEach((date) => {
    const list = byDate.get(date);
    const seen = new Set();
    const rowsOk = list.filter((r) => {
      const k = key(r.name);
      if (seen.has(k)) { out.problems.push(`${date}: ${r.name} is listed twice; the first one is used.`); return false; }
      seen.add(k); return true;
    });
    if (rowsOk.length < 2) { out.problems.push(`${date}: only one player, so it was left out.`); return; }
    if (rowsOk.some((r) => r.place > rowsOk.length)) out.problems.push(`${date}: a place is higher than the number of players (${rowsOk.length}); it's kept in that order.`);
    out.nights.push({ date, rows: rowsOk.sort((a, b) => a.place - b.place) });
  });
  return out;
}

/**
 * Match parsed nights to the league: which players exist (by name or nickname), which are new,
 * which events to reuse or create, and which nights to skip because they are already posted.
 * Returns { newNames: [name], nights: [{ date, eventId|null, rows, skip: '' | reason }] }.
 */
export function planImport(parsed, league) {
  const byName = new Map();
  (league.players || []).forEach((p) => {
    byName.set(key(p.name), p.id);
    if (p.nickname) byName.set(key(p.nickname), p.id);
  });
  const newNames = [];
  parsed.nights.forEach((n) => n.rows.forEach((r) => {
    const k = key(r.name);
    if (!byName.has(k) && !newNames.some((x) => key(x) === k)) newNames.push(r.name);
  }));
  const posted = new Set((league.nights || []).map((n) => n.id));
  const taken = new Set();
  const nights = parsed.nights.map((n) => {
    const sameDay = (league.events || []).filter((e) => e.date === n.date && e.status !== 'cancelled' && !taken.has(e.id));
    const open = sameDay.find((e) => !posted.has(e.id));
    if (!open && sameDay.length) return { ...n, eventId: sameDay[0].id, skip: 'already posted' };
    if (open) taken.add(open.id);
    return { ...n, eventId: open ? open.id : null, skip: '' };
  });
  return { newNames, nights, pidFor: (name) => byName.get(key(name)) || null };
}

/** A small example file Dad can fill in. */
export const TEMPLATE = [
  'Date,Player,Place,Knockouts,Rebuys,Add-ons',
  '1/10/2025,Player One,1,2,0,0',
  '1/10/2025,Player Two,2,1,1,0',
  '1/10/2025,Player Three,3,0,0,0',
  '2/14/2025,Player Two,1,1,0,0',
  '2/14/2025,Player One,2,0,0,0',
  ''
].join('\n');
