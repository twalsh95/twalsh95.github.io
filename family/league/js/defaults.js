/* Default league settings and rules text, and a normaliser that fills gaps and clamps bad values.
 * Pure: no DOM, no Firebase. Every league-specific number lives in settings, never in code. */

import { PRESETS, TIEBREAKERS } from './scoring.js';

export const DEFAULT_SETTINGS = {
  name: 'Poker League',
  season: {
    label: 'Season 1',
    start: '',              // YYYY-MM-DD; empty = open
    end: '',
    nights: 10,             // planned nights, for "Night 3 of 10"
    dropWorst: 0,           // drop each player's N worst nights
    dropIncludesAbsences: true,  // missed nights count as 0 and can be dropped
    minNights: 0            // nights a player must play to qualify for the Vegas prize; 0 = no minimum
  },
  schedule: {
    defaultTime: '19:00',
    durationMinutes: 240
  },
  scoring: {
    preset: 'table',
    table: [10, 8, 6, 5, 4, 3, 2, 1],
    formulaK: 10,
    attendanceBonus: 0,
    knockoutBonus: 0,
    trackKnockouts: false,  // ask "who knocked them out?" even with no knockout bonus
    cashPlaces: 3,
    tiebreakers: ['wins', 'cashes', 'bestFinish', 'avgFinish', 'nights']
  },
  money: {
    currency: 'USD',
    buyInCents: 0,
    rebuyCents: 0,          // 0 = no rebuys; a rebuy goes into that night's prize pot
    addOnCents: 0,          // 0 = no add-ons; same
    duesCents: 0,
    duesSchedule: 'none',   // 'none' | 'season' | 'monthly' | 'nightly'
    vegasPerNightCents: 0,  // per player per night, taken out of the buy-in
    vegasTargetCents: 0,
    payoutSplit: [50, 30, 20],
    payoutRoundCents: 100   // round payouts down to whole dollars; leftover goes to 1st
  },
  vegas: {
    method: 'points',       // 'points' | 'finalNight'
    finalEventId: ''
  },
  pastSeasons: []           // closed seasons, newest first (normalizePastSeasons)
};

/* Each sentence that uses a {setting} is on its own line: if that setting is blank, the line is
 * left out (richtext.js fillRules). Lines with [square-bracket] text are unfinished template text,
 * hidden from members until the commissioner fills them in. A section with nothing left is hidden. */
export const DEFAULT_RULES = {
  sections: [
    { id: 'buyin', title: 'Buy-in', body: 'Buy-in is **{buyIn}** a night.\n{vegasPerNight} of each buy-in goes to the Vegas fund.\nRebuys are **{rebuy}** each.\nAdd-ons are **{addOn}** each.\nDues are **{dues}**.\n\nPay the host or the commissioner before cards are dealt.' },
    { id: 'blinds', title: 'Blinds', body: 'Starting stack: [to be set].\n\n- Level 1: [small / big]\n- Level 2: [small / big]\n- Levels go up every [N] minutes.' },
    { id: 'scoring', title: 'Scoring', body: 'Points are posted after every league night.\nEach player\'s worst **{dropWorst}** night(s) are dropped at the end of the season.' },
    { id: 'tiebreakers', title: 'Tiebreakers', body: 'If two players finish the season on the same points, the tie is broken in this order:\n\n{tiebreakers}' },
    { id: 'conduct', title: 'Conduct', body: '- Act in turn.\n- One player per hand.\n- Be a good host and a good guest.' },
    { id: 'vegas', title: 'The Vegas prize', body: 'The Vegas fund is building toward **{vegasTarget}**.\n{vegasMethod}\nYou need to play at least **{minNights}** nights to qualify.' }
  ]
};

const clampInt = (v, lo, hi, dflt) => {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n)) return dflt;
  return Math.min(hi, Math.max(lo, n));
};
const num = (v, lo, hi, dflt) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return dflt;
  return Math.min(hi, Math.max(lo, n));
};
const date = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '');
const time = (v, d) => (typeof v === 'string' && /^\d{2}:\d{2}$/.test(v) ? v : d);
const str = (v, max, d) => (typeof v === 'string' ? v.slice(0, max) : d);
const MAX_CENTS = 100000000; // $1,000,000

/** Fill in defaults and clamp anything out of range. Safe to run on untrusted input. */
export function normalizeSettings(input) {
  const s = input && typeof input === 'object' ? input : {};
  const D = DEFAULT_SETTINGS;
  const season = s.season || {}, sched = s.schedule || {}, sc = s.scoring || {}, m = s.money || {}, v = s.vegas || {};
  const table = Array.isArray(sc.table) ? sc.table.slice(0, 50).map(x => num(x, 0, 10000, 0)) : D.scoring.table.slice();
  const tbs = Array.isArray(sc.tiebreakers) ? sc.tiebreakers.filter(k => TIEBREAKERS[k]) : D.scoring.tiebreakers.slice();
  const split = Array.isArray(m.payoutSplit) ? m.payoutSplit.slice(0, 20).map(x => num(x, 0, 100, 0)) : D.money.payoutSplit.slice();
  return {
    name: str(s.name, 60, D.name).trim() || D.name,
    season: {
      label: str(season.label, 40, D.season.label),
      start: date(season.start),
      end: date(season.end),
      nights: clampInt(season.nights, 0, 200, D.season.nights),
      dropWorst: clampInt(season.dropWorst, 0, 50, D.season.dropWorst),
      dropIncludesAbsences: season.dropIncludesAbsences == null ? D.season.dropIncludesAbsences : !!season.dropIncludesAbsences,
      minNights: clampInt(season.minNights, 0, 200, 0)
    },
    schedule: {
      defaultTime: time(sched.defaultTime, D.schedule.defaultTime),
      durationMinutes: clampInt(sched.durationMinutes, 30, 24 * 60, D.schedule.durationMinutes)
    },
    scoring: {
      preset: PRESETS.includes(sc.preset) ? sc.preset : D.scoring.preset,
      table,
      formulaK: num(sc.formulaK, 1, 1000, D.scoring.formulaK),
      attendanceBonus: num(sc.attendanceBonus, 0, 1000, 0),
      knockoutBonus: num(sc.knockoutBonus, 0, 1000, 0),
      trackKnockouts: !!sc.trackKnockouts,
      cashPlaces: clampInt(sc.cashPlaces, 0, 50, D.scoring.cashPlaces),
      tiebreakers: tbs
    },
    money: {
      currency: str(m.currency, 3, 'USD') || 'USD',
      buyInCents: clampInt(m.buyInCents, 0, MAX_CENTS, 0),
      rebuyCents: clampInt(m.rebuyCents, 0, MAX_CENTS, 0),
      addOnCents: clampInt(m.addOnCents, 0, MAX_CENTS, 0),
      duesCents: clampInt(m.duesCents, 0, MAX_CENTS, 0),
      duesSchedule: ['none', 'season', 'monthly', 'nightly'].includes(m.duesSchedule) ? m.duesSchedule : 'none',
      vegasPerNightCents: clampInt(m.vegasPerNightCents, 0, MAX_CENTS, 0),
      vegasTargetCents: clampInt(m.vegasTargetCents, 0, MAX_CENTS, 0),
      payoutSplit: split,
      payoutRoundCents: clampInt(m.payoutRoundCents, 1, 10000, D.money.payoutRoundCents)
    },
    vegas: {
      method: v.method === 'finalNight' ? 'finalNight' : 'points',
      finalEventId: str(v.finalEventId, 100, '')
    },
    pastSeasons: normalizePastSeasons(s.pastSeasons)
  };
}

/* Past seasons: a closed date range scored with the rules it had then. Nights inside a past
 * season's dates belong to it and never count for the current season.
 * { id, label, start, end, champion, notes, season: {...}, scoring: {...}, vegas: {...} } */
export function normalizePastSeasons(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  list.slice(0, 40).forEach((p, i) => {
    if (!p || typeof p !== 'object') return;
    const start = date(p.start), end = date(p.end);
    if (!start || !end || end < start) return;
    const inner = normalizeSettings({ season: p.season || {}, scoring: p.scoring || {}, vegas: p.vegas || {} });
    out.push({
      id: str(p.id, 40, '').replace(/[^A-Za-z0-9_-]/g, '') || 'season' + i,
      label: str(p.label, 40, '').trim() || start.slice(0, 4) + ' season',
      start, end,
      champion: str(p.champion, 80, '').trim(),
      notes: str(p.notes, 500, ''),
      season: { label: '', start, end, nights: inner.season.nights, dropWorst: inner.season.dropWorst,
        dropIncludesAbsences: inner.season.dropIncludesAbsences, minNights: inner.season.minNights },
      scoring: inner.scoring,
      vegas: inner.vegas
    });
  });
  return out.sort((a, b) => (a.start < b.start ? 1 : -1));   // newest first
}
