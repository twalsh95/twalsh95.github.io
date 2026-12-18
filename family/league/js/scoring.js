/* League scoring and standings maths.
 *
 * Pure functions only: no DOM, no Firebase, no storage. Everything the app shows about points
 * is computed here from saved nights, so fixing one night fixes the whole table.
 *
 * Shapes used here
 *   scoring  = settings.scoring  (see defaults.js): preset, table, formulaK, attendanceBonus,
 *              knockoutBonus, cashPlaces, tiebreakers
 *   night    = { id, eventId, date: 'YYYY-MM-DD', posted: true,
 *                finish: [{ pid, place }],     // place 1 = winner; tied players share a place
 *                knockouts: { pid: count } }   // optional
 *   player   = { id, name, active }
 *
 * Ties on a night use competition ranking: two players busting on the same hand with 5 left
 * both get place 4 (and nobody gets place 5). They share the average of the points for the
 * places they cover (4th and 5th).
 */

export const PRESETS = ['table', 'formula', 'linear'];

export const TIEBREAKERS = {
  wins:       { label: 'Most wins',             dir: -1 },
  cashes:     { label: 'Most cashes',           dir: -1 },
  bestFinish: { label: 'Best single finish',    dir: 1 },
  avgFinish:  { label: 'Best average finish',   dir: 1 },
  nights:     { label: 'Most nights played',    dir: -1 },
  knockouts:  { label: 'Most knockouts',        dir: -1 },
  rawPoints:  { label: 'Most points before drops', dir: -1 }
};

/** Round to 2 decimals so averaged points don't show float noise (e.g. 6.5, 3.33). */
export function round2(x) {
  return Math.round((x + Number.EPSILON) * 100) / 100;
}

/** Base points for one finishing place, ignoring ties and bonuses. n = players that night. */
export function pointsForPlace(place, n, scoring) {
  if (!(place >= 1) || !(n >= 1) || place > n) return 0;
  const s = scoring || {};
  switch (s.preset) {
    case 'formula': {
      // points = round(K x sqrt(n / place)): more players means more points, and the gap
      // between places shrinks as you go down the field.
      const k = Number(s.formulaK) || 10;
      return Math.round(k * Math.sqrt(n / place));
    }
    case 'linear':
      // last place gets 1, each place above gets one more
      return n - place + 1;
    case 'table':
    default: {
      const t = Array.isArray(s.table) ? s.table : [];
      const v = Number(t[place - 1]);
      return Number.isFinite(v) ? v : 0;
    }
  }
}

/** Points for every place 1..n, for the "points by place" panel. */
export function pointsTable(n, scoring) {
  const out = [];
  for (let p = 1; p <= n; p++) out.push(pointsForPlace(p, n, scoring));
  return out;
}

/** Turn a night's finish list into groups sorted by place: [{ place, pids: [...] }].
 *  Places are re-derived from the order so bad input (gaps, duplicates) can't break maths:
 *  the group's place is 1 + the number of players who finished ahead of it. */
export function finishGroups(finish) {
  const byPlace = new Map();
  (finish || []).forEach(f => {
    if (!f || !f.pid) return;
    const p = Number(f.place) || 0;
    if (!byPlace.has(p)) byPlace.set(p, []);
    byPlace.get(p).push(f.pid);
  });
  const places = [...byPlace.keys()].sort((a, b) => a - b);
  const groups = [];
  let ahead = 0;
  places.forEach(p => {
    const pids = byPlace.get(p);
    groups.push({ place: ahead + 1, pids });
    ahead += pids.length;
  });
  return groups;
}

/** Group a finish list by the places exactly as written (for a night still in play). */
function exactGroups(finish) {
  const byPlace = new Map();
  (finish || []).forEach(f => {
    if (!f || !f.pid || !(f.place >= 1)) return;
    if (!byPlace.has(f.place)) byPlace.set(f.place, []);
    byPlace.get(f.place).push(f.pid);
  });
  return [...byPlace.keys()].sort((a, b) => a - b).map(place => ({ place, pids: byPlace.get(place) }));
}

/** Score one night. Returns rows sorted by place:
 *  [{ pid, place, tied, base, attendance, knockoutPts, knockouts, points, cashed, won }]
 *  fieldSize: pass the number of players who started when scoring a night still in play
 *  (only the busted players are in the finish list). Their places are then taken as given
 *  rather than re-derived, so the 8th player out of 8 stays 8th. */
export function scoreNight(night, scoring, fieldSize) {
  const s = scoring || {};
  const groups = fieldSize ? exactGroups(night && night.finish) : finishGroups(night && night.finish);
  const n = fieldSize || groups.reduce((sum, g) => sum + g.pids.length, 0);
  const kos = (night && night.knockouts) || {};
  const cashPlaces = Math.max(0, Number(s.cashPlaces) || 0);
  const rows = [];
  groups.forEach(g => {
    let total = 0;
    for (let i = 0; i < g.pids.length; i++) total += pointsForPlace(g.place + i, n, s);
    const base = round2(total / g.pids.length);
    g.pids.forEach(pid => {
      const k = Math.max(0, Number(kos[pid]) || 0);
      const attendance = Number(s.attendanceBonus) || 0;
      const knockoutPts = round2(k * (Number(s.knockoutBonus) || 0));
      rows.push({
        pid,
        place: g.place,
        tied: g.pids.length > 1,
        base,
        attendance,
        knockouts: k,
        knockoutPts,
        points: round2(base + attendance + knockoutPts),
        cashed: cashPlaces > 0 && g.place <= cashPlaces,
        won: g.place === 1
      });
    });
  });
  return rows;
}

/** Is a date (YYYY-MM-DD) inside the season? Empty bounds are open. */
export function inSeason(date, season) {
  if (!season) return true;
  if (season.start && date < season.start) return false;
  if (season.end && date > season.end) return false;
  return true;
}

/** Posted nights that count for the season, oldest first. */
export function seasonNights(nights, season) {
  return (nights || [])
    .filter(n => n && n.posted !== false && n.date && inSeason(n.date, season))
    .slice()
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : String(a.id).localeCompare(String(b.id))));
}

/** Pick which scores to drop. entries: [{ key, points, date }]. Drops the lowest `n`, earliest
 *  first on equal points, but always keeps at least one score. Returns a Set of dropped keys. */
export function pickDrops(entries, n) {
  const drop = Math.min(Math.max(0, Math.floor(Number(n) || 0)), Math.max(0, entries.length - 1));
  if (!drop) return new Set();
  const sorted = entries.slice().sort((a, b) =>
    a.points - b.points || (a.date < b.date ? -1 : a.date > b.date ? 1 : 0) ||
    String(a.key).localeCompare(String(b.key)));
  return new Set(sorted.slice(0, drop).map(e => e.key));
}

/** Compare two standings rows with the tiebreaker list. Negative = a ranks higher. */
export function compareRows(a, b, tiebreakers) {
  if (a.points !== b.points) return b.points - a.points;
  for (const key of tiebreakers || []) {
    const tb = TIEBREAKERS[key];
    if (!tb) continue;
    let va = a[key], vb = b[key];
    // a player with no finishes has no best/average finish: rank them last on those
    if (va == null) va = tb.dir === 1 ? Infinity : -Infinity;
    if (vb == null) vb = tb.dir === 1 ? Infinity : -Infinity;
    if (va !== vb) return tb.dir === 1 ? va - vb : vb - va;
  }
  return 0;
}

/** Season standings.
 *  settings: { season: { start, end, dropWorst, dropIncludesAbsences }, scoring: {...} }
 *  Returns { rows, nights } where rows are sorted by rank and each row has:
 *  { pid, name, active, rank, tiedRank, points, rawPoints, nights, wins, cashes, knockouts,
 *    bestFinish, avgFinish, history: [{ nightId, eventId, date, place, points, dropped, absent, ... }] } */
export function computeStandings(players, nights, settings) {
  const season = (settings && settings.season) || {};
  const scoring = (settings && settings.scoring) || {};
  // nights inside a past season's dates belong to that season, never the current one
  const past = (settings && Array.isArray(settings.pastSeasons)) ? settings.pastSeasons : [];
  const counted = seasonNights(nights, season)
    .filter(n => !past.some(p => p.start && p.end && n.date >= p.start && n.date <= p.end));
  const scored = counted.map(n => ({ night: n, rows: scoreNight(n, scoring) }));

  const byPid = new Map();
  const ensure = (pid) => {
    if (!byPid.has(pid)) {
      const p = (players || []).find(x => x.id === pid);
      byPid.set(pid, {
        pid,
        name: p ? p.name : 'Unknown player',
        active: p ? p.active !== false : false,
        history: []
      });
    }
    return byPid.get(pid);
  };
  (players || []).forEach(p => { if (p.active !== false) ensure(p.id); });

  scored.forEach(({ night, rows }) => {
    rows.forEach(r => {
      ensure(r.pid).history.push({
        nightId: night.id, eventId: night.eventId, date: night.date, players: rows.length,
        place: r.place, tied: r.tied, base: r.base, attendance: r.attendance,
        knockouts: r.knockouts, knockoutPts: r.knockoutPts, points: r.points,
        cashed: r.cashed, won: r.won, absent: false, dropped: false
      });
    });
  });

  const out = [];
  byPid.forEach(row => {
    // absences count as zero-point nights that can be dropped, if the league says so
    if (season.dropIncludesAbsences) {
      scored.forEach(({ night }) => {
        if (!row.history.some(h => h.nightId === night.id)) {
          row.history.push({ nightId: night.id, eventId: night.eventId, date: night.date, absent: true,
            points: 0, place: null, dropped: false });
        }
      });
    }
    row.history.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    const drops = pickDrops(row.history.map(h => ({ key: h.nightId, points: h.points, date: h.date })), season.dropWorst);
    row.history.forEach(h => { h.dropped = drops.has(h.nightId); });

    const played = row.history.filter(h => !h.absent);
    row.rawPoints = round2(row.history.reduce((s, h) => s + h.points, 0));
    row.points = round2(row.history.reduce((s, h) => s + (h.dropped ? 0 : h.points), 0));
    row.nights = played.length;
    row.wins = played.filter(h => h.won).length;
    row.cashes = played.filter(h => h.cashed).length;
    row.knockouts = played.reduce((s, h) => s + (h.knockouts || 0), 0);
    row.bestFinish = played.length ? Math.min(...played.map(h => h.place)) : null;
    row.avgFinish = played.length ? round2(played.reduce((s, h) => s + h.place, 0) / played.length) : null;
    // the Vegas prize can require a minimum number of nights played (0 = no minimum)
    row.qualified = played.length >= (Number(season.minNights) || 0);
    // hide deactivated players who never played this season
    if (row.active || played.length) out.push(row);
  });

  const tbs = scoring.tiebreakers || [];
  out.sort((a, b) => compareRows(a, b, tbs) || a.name.localeCompare(b.name));
  out.forEach((row, i) => {
    if (i > 0 && compareRows(out[i - 1], row, tbs) === 0) {
      row.rank = out[i - 1].rank;
      row.tiedRank = true;
      out[i - 1].tiedRank = true;
    } else {
      row.rank = i + 1;
      row.tiedRank = false;
    }
  });
  return { rows: out, nights: counted };
}

/** Standings for one past season, scored with the settings it was saved with. */
export function pastSeasonStandings(players, nights, past) {
  return computeStandings(players, nights, { season: past.season, scoring: past.scoring, vegas: past.vegas, pastSeasons: [] });
}

/** Does a new or edited season's date range overlap another one? Returns the clashing label or ''. */
export function seasonClash(start, end, pastSeasons, currentSeason, ignoreId) {
  const overlaps = (a1, a2, b1, b2) => a1 <= (b2 || '9999-12-31') && (b1 || '0000-01-01') <= a2;
  const hit = (pastSeasons || []).find(p => p.id !== ignoreId && overlaps(start, end, p.start, p.end));
  if (hit) return hit.label;
  if (currentSeason && currentSeason.start && overlaps(start, end, currentSeason.start, currentSeason.end)) return currentSeason.label || 'the current season';
  return '';
}

/** Who is in line for (or has won) the Vegas prize.
 *  vegas: { method: 'points' | 'finalNight', finalEventId }
 *  Returns { method, decided, pids, note } */
export function vegasWinner(standings, nights, settings) {
  const vegas = (settings && settings.vegas) || {};
  if (vegas.method === 'finalNight') {
    const final = (nights || []).find(n => n.eventId && n.eventId === vegas.finalEventId && n.posted !== false);
    if (!vegas.finalEventId) return { method: 'finalNight', decided: false, pids: [], note: 'No final night is picked yet.' };
    if (!final) return { method: 'finalNight', decided: false, pids: [], note: 'Decided at the final night.' };
    const rows = scoreNight(final, (settings && settings.scoring) || {});
    return { method: 'finalNight', decided: true, pids: rows.filter(r => r.place === 1).map(r => r.pid), note: 'Won the final night.' };
  }
  // points: the best-ranked player(s) who have qualified (played the minimum number of nights)
  const rows = ((standings && standings.rows) || []).filter(r => r.nights > 0);
  const min = Number(settings && settings.season && settings.season.minNights) || 0;
  if (!rows.length) return { method: 'points', decided: false, pids: [], note: 'No nights played yet.' };
  const eligible = rows.filter(r => r.qualified !== false);
  if (!eligible.length) return { method: 'points', decided: false, pids: [], note: `Nobody has played the ${min} nights needed to qualify yet.` };
  const best = Math.min(...eligible.map(r => r.rank));
  const leaders = eligible.filter(r => r.rank === best).map(r => r.pid);
  return { method: 'points', decided: false, pids: leaders, note: min ? `Points leader among players with ${min}+ nights.` : 'Current points leader.' };
}

/* ---------- Building a night's finish from the calculator ---------- */

/** Turn a live night into a finish list.
 *  checkedIn: [pid]; busts: [{ pid, hand }] in bust order, where busts sharing a `hand` number
 *  went out on the same hand. If exactly one player is left they win; if `chop` is true every
 *  player still in shares the top place. Returns { finish, remaining, done }. */
export function buildFinish(checkedIn, busts, chop) {
  const ids = (checkedIn || []).slice();
  const out = new Set((busts || []).map(b => b.pid));
  const remaining = ids.filter(pid => !out.has(pid));
  const finish = [];
  // walk the hands in order; each hand's group takes the lowest open places
  let left = ids.length;
  const hands = [];
  (busts || []).forEach(b => {
    const last = hands[hands.length - 1];
    if (last && last.hand === b.hand) last.pids.push(b.pid);
    else hands.push({ hand: b.hand, pids: [b.pid] });
  });
  hands.forEach(h => {
    const place = left - h.pids.length + 1;
    h.pids.forEach(pid => finish.push({ pid, place }));
    left -= h.pids.length;
  });
  const done = remaining.length === 1 || (!!chop && remaining.length > 0);
  if (done) remaining.forEach(pid => finish.push({ pid, place: 1 }));
  finish.sort((a, b) => a.place - b.place);
  return { finish, remaining, done };
}

/** Plain-English description of the scoring settings, for the Rules page. */
export function describeScoring(scoring) {
  const s = scoring || {};
  const lines = [];
  if (s.preset === 'formula') {
    const k = Number(s.formulaK) || 10;
    lines.push(`Points = round(${k} × √(players ÷ place)). With 10 players, 1st gets ${pointsForPlace(1, 10, s)}, 2nd gets ${pointsForPlace(2, 10, s)}, 5th gets ${pointsForPlace(5, 10, s)} and 10th gets ${pointsForPlace(10, 10, s)}.`);
    lines.push('Bigger nights are worth more, and the gap between places shrinks further down the field.');
  } else if (s.preset === 'linear') {
    lines.push('Points = players − place + 1. Last place gets 1 point and each place above gets one more, so with 10 players the winner gets 10.');
  } else {
    const t = (s.table || []).map((v, i) => `${ordinal(i + 1)}: ${v}`);
    lines.push(t.length ? `Points by place: ${t.join(', ')}. Places below that get 0.` : 'No points table is set yet.');
  }
  if (Number(s.attendanceBonus)) lines.push(`Everyone who plays gets ${s.attendanceBonus} extra point${Number(s.attendanceBonus) === 1 ? '' : 's'} for showing up.`);
  if (Number(s.knockoutBonus)) lines.push(`Each knockout is worth ${s.knockoutBonus} point${Number(s.knockoutBonus) === 1 ? '' : 's'}.`);
  lines.push('Players who bust on the same hand share the average of the points for the places they cover.');
  if (Number(s.cashPlaces)) lines.push(`A finish in the top ${s.cashPlaces} counts as a cash.`);
  return lines;
}

export function ordinal(n) {
  const v = n % 100;
  const suf = (v >= 11 && v <= 13) ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th');
  return n + suf;
}
