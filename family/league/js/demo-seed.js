/* Sample league for DEMO MODE. Everything here is made up: fake names, fake places, sample
 * amounts. Dates are built relative to today, so there is always a recent night and a next game. */

import { DEFAULT_SETTINGS, DEFAULT_RULES, normalizeSettings } from './defaults.js';
import { scoreNight } from './scoring.js';
import { nightLedgerEntries, monthsElapsed } from './money.js';
import { todayISO } from './ui.js';

const PLAYERS = [
  ['p1', 'Ace Sample'], ['p2', 'Bea Demo'], ['p3', 'Cal Example'], ['p4', 'Dee Placeholder'],
  ['p5', 'Eli Testcase'], ['p6', 'Fay Mockup'], ['p7', 'Gus Dummy'], ['p8', 'Hal Fictional'],
  ['p9', 'Ivy Former']
];

// finishing orders for the played nights (winner first); [a, b] = busted on the same hand
const RESULTS = [
  { order: ['p3', 'p1', 'p5', 'p2', ['p7', 'p4'], 'p9', 'p6'], kos: { p3: 3, p1: 2, p5: 1, p2: 1 } },
  { order: ['p1', 'p2', 'p6', 'p3', 'p8', 'p4', 'p5'], kos: { p1: 3, p2: 2, p6: 1 } },
  { order: ['p5', 'p3', 'p1', 'p4', 'p2', 'p7', 'p6', 'p8'], kos: { p5: 2, p3: 2, p1: 1, p4: 1, p2: 1 } },
  { order: ['p2', 'p1', 'p3', 'p6', 'p5', ['p8', 'p7']], kos: { p2: 2, p1: 2, p3: 1, p6: 1 } }
];

function addDays(iso, n) {
  const [y, m, d] = iso.split('-').map(Number);
  return todayISO(new Date(y, m - 1, d + n));
}
function nextFriday(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return addDays(iso, (5 - dt.getDay() + 7) % 7);
}

function finishFrom(order) {
  const finish = [];
  let place = 1;
  order.forEach(slot => {
    const pids = Array.isArray(slot) ? slot : [slot];
    pids.forEach(pid => finish.push({ pid, place }));
    place += pids.length;
  });
  return finish;
}

export function buildDemoLeague() {
  const today = todayISO();
  const anchor = nextFriday(today);          // the next game is this coming Friday (or today)
  const offsets = [-112, -84, -56, -42, -28, 0, 28, 56, 84, 112];
  const statuses = ['played', 'played', 'played', 'cancelled', 'played', 'scheduled', 'scheduled', 'scheduled', 'scheduled', 'scheduled'];
  const hosts = ['Ace Sample', 'Bea Demo', 'Cal Example', 'Dee Placeholder', 'Eli Testcase', 'Fay Mockup', 'Ace Sample', 'Gus Dummy', 'Bea Demo', 'Cal Example'];
  const events = offsets.map((off, i) => ({
    id: 'e' + String(i + 1).padStart(2, '0'),
    date: addDays(anchor, off),
    time: '19:00',
    host: hosts[i],
    location: `${100 + i * 11} Example Street, Sampletown (sample address)`,
    notes: i === 3 ? 'Cancelled: sample snow day.' : (i === 9 ? 'Season finale (sample).' : 'Doors at 6:30. Bring a snack to share.'),
    status: statuses[i] === 'played' ? 'scheduled' : statuses[i]
  }));

  const settings = normalizeSettings({
    ...DEFAULT_SETTINGS,
    name: 'Sample Poker League',
    season: { label: 'Demo season', start: events[0].date.slice(0, 8) + '01', end: addDays(events[9].date, 14), nights: 10, dropWorst: 2, dropIncludesAbsences: true },
    scoring: { ...DEFAULT_SETTINGS.scoring, preset: 'table', attendanceBonus: 1, knockoutBonus: 0.5, trackKnockouts: true },
    money: { ...DEFAULT_SETTINGS.money, buyInCents: 2000, duesCents: 1000, duesSchedule: 'monthly', vegasPerNightCents: 500, vegasTargetCents: 200000, payoutSplit: [50, 30, 20], payoutRoundCents: 100 },
    vegas: { method: 'points', finalEventId: events[9].id }
  });

  const playedIdx = [0, 1, 2, 4];
  const nights = playedIdx.map((ei, k) => ({
    id: events[ei].id, eventId: events[ei].id, date: events[ei].date,
    finish: finishFrom(RESULTS[k].order), knockouts: RESULTS[k].kos,
    posted: true, postedBy: 'demo-commissioner', postedAt: events[ei].date + 'T23:30:00'
  }));

  const players = PLAYERS.map(([id, name]) => ({ id, name, active: id !== 'p9', nickname: '' }));

  let n = 0;
  const lid = () => 'l' + String(++n).padStart(3, '0');
  const ledger = [];
  // dues: most players are paid up; a few are behind by some months
  const months = monthsElapsed(settings.season, today);
  const behind = { p1: 0, p2: 0, p3: 1, p4: 2, p5: 0, p6: 0, p7: 1, p8: months, p9: 2 };
  Object.entries(behind).forEach(([pid, b]) => {
    for (let i = 0; i < Math.max(0, months - b); i++) ledger.push({ id: lid(), type: 'dues', pid, amountCents: 1000, date: addDays(settings.season.start, i * 30 + 3), note: 'Monthly dues (sample)' });
  });
  nights.forEach(night => {
    nightLedgerEntries(night, scoreNight(night, settings.scoring), settings.money).forEach(e => ledger.push({ id: lid(), ...e }));
  });
  ledger.push({ id: lid(), type: 'adjustment', applies: 'vegas', amountCents: 2500, date: events[2].date, note: 'Sample: leftover from a side pot' });

  return {
    league: {
      settings,
      adminUids: ['demo-commissioner'],
      scorekeeperUids: ['demo-scorekeeper'],
      staffNames: { 'demo-commissioner': 'Commissioner (demo)', 'demo-scorekeeper': 'Scorekeeper (demo)' },
      joinCode: 'DEMO-2468'
    },
    players,
    events,
    nights,
    ledger,
    rules: JSON.parse(JSON.stringify(DEFAULT_RULES))
  };
}
