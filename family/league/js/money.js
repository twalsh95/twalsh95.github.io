/* Money maths for the dues and prize tracker. Pure functions: no DOM, no Firebase.
 *
 * The app only RECORDS money. Nothing here, or anywhere in the app, moves money.
 * All amounts are whole cents (integers), never floats.
 *
 * Ledger entry = { id, type, pid?, amountCents, date: 'YYYY-MM-DD', note?, eventId?, applies? }
 *   type: 'dues'       a player paid dues          (amountCents > 0)
 *         'buyin'      a player bought in on a night
 *         'payout'     a player was paid on a night
 *         'vegas'      money put in the Vegas fund
 *         'adjustment' a correction, signed (+/-); applies: 'dues' (to pid's dues) or 'vegas'
 */

export const ENTRY_TYPES = {
  dues: 'Dues paid',
  buyin: 'Buy-in',
  payout: 'Payout',
  vegas: 'Vegas fund',
  adjustment: 'Adjustment'
};

/** "$1,234.5" / "20" / "-3.07" -> cents (integer), or null if it isn't a money amount.
 *  Parsed as text, never through floating point. */
export function parseMoney(text) {
  if (text == null) return null;
  let s = String(text).trim().replace(/[$,\s]/g, '');
  let sign = 1;
  if (s.startsWith('-')) { sign = -1; s = s.slice(1); }
  if (!/^\d*(\.\d{0,2})?$/.test(s) || s === '' || s === '.') return null;
  const [whole, frac = ''] = s.split('.');
  const cents = Number(whole || '0') * 100 + Number((frac + '00').slice(0, 2));
  if (!Number.isSafeInteger(cents)) return null;
  return sign * cents;
}

/** cents -> "$1,234.50" (or "-$3.07"). */
export function formatMoney(cents, currency) {
  const c = Math.round(Number(cents) || 0);
  const neg = c < 0;
  const abs = Math.abs(c);
  const whole = Math.floor(abs / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const frac = String(abs % 100).padStart(2, '0');
  const sym = currency && currency !== 'USD' ? currency + ' ' : '$';
  return (neg ? '-' : '') + sym + whole + '.' + frac;
}

/** Whole months from the season start to `today` (inclusive of the start month), capped at the end. */
export function monthsElapsed(season, today) {
  if (!season || !season.start || !today || today < season.start) return 0;
  const end = season.end && today > season.end ? season.end : today;
  const [sy, sm] = season.start.split('-').map(Number);
  const [ey, em] = end.split('-').map(Number);
  return (ey - sy) * 12 + (em - sm) + 1;
}

/** Dues a player owes so far, in cents, under the league's schedule. */
export function duesOwed(money, season, nightsPlayed, today) {
  const amt = Math.max(0, Math.round(Number(money && money.duesCents) || 0));
  switch (money && money.duesSchedule) {
    case 'season':  return today && season && season.start && today < season.start ? 0 : amt;
    case 'monthly': return amt * monthsElapsed(season, today);
    case 'nightly': return amt * Math.max(0, nightsPlayed || 0);
    default:        return 0;   // 'none'
  }
}

/** Split a prize pot by percentages. Each share is rounded down to `roundCents` (e.g. 100 for
 *  whole dollars) and what's left over goes to 1st place, so the shares always add up to the pot. */
export function splitPot(potCents, percents, roundCents) {
  const pot = Math.max(0, Math.round(Number(potCents) || 0));
  const pcts = (percents || []).map(p => Math.max(0, Number(p) || 0));
  const total = pcts.reduce((a, b) => a + b, 0);
  if (!pot || !total) return pcts.map(() => 0);
  const unit = Math.max(1, Math.round(Number(roundCents) || 1));
  const shares = pcts.map(p => Math.floor((pot * p / total) / unit) * unit);
  const used = shares.reduce((a, b) => a + b, 0);
  shares[0] += pot - used;
  return shares;
}

/** Total count in a { pid: n } map (rebuys or add-ons), ignoring junk. */
export function countAll(map) {
  return Object.values(map || {}).reduce((s, v) => s + Math.max(0, Math.round(Number(v) || 0)), 0);
}

/** What one night brings in: buy-ins, the Vegas cut, rebuys and add-ons, and the prize pot.
 *  extras: { rebuys: { pid: n }, addOns: { pid: n } }. Rebuys and add-ons go to the prize pot
 *  (the Vegas cut comes from buy-ins only). Leagues with no rebuy/add-on price ignore them. */
export function nightPot(playerCount, money, extras) {
  const n = Math.max(0, playerCount || 0);
  const cents = (v) => Math.max(0, Math.round(Number(v) || 0));
  const buyIn = cents(money && money.buyInCents);
  const vegasEach = Math.min(buyIn, cents(money && money.vegasPerNightCents));
  const buyInsCents = n * buyIn;
  const vegasCents = n * vegasEach;
  const rebuyCount = cents(money && money.rebuyCents) ? countAll(extras && extras.rebuys) : 0;
  const addOnCount = cents(money && money.addOnCents) ? countAll(extras && extras.addOns) : 0;
  const rebuysCents = rebuyCount * cents(money && money.rebuyCents);
  const addOnsCents = addOnCount * cents(money && money.addOnCents);
  return { buyInsCents, vegasCents, rebuyCount, addOnCount, rebuysCents, addOnsCents,
    potCents: buyInsCents - vegasCents + rebuysCents + addOnsCents };
}

/** Summarise the ledger.
 *  nightsPlayedByPid: { pid: count } (from standings) for nightly dues.
 *  Returns { players: [...], vegas: { totalCents, targetCents, pct, entries }, buyinsCents, payoutsCents } */
export function summarize(players, ledger, settings, nightsPlayedByPid, today) {
  const money = (settings && settings.money) || {};
  const season = (settings && settings.season) || {};
  const entries = (ledger || []).filter(e => e && Number.isSafeInteger(e.amountCents));
  const rows = (players || []).map(p => {
    const mine = entries.filter(e => e.pid === p.id);
    const paid = mine.filter(e => e.type === 'dues').reduce((s, e) => s + e.amountCents, 0)
      + mine.filter(e => e.type === 'adjustment' && e.applies !== 'vegas').reduce((s, e) => s + e.amountCents, 0);
    const owed = duesOwed(money, season, (nightsPlayedByPid || {})[p.id] || 0, today);
    const balance = paid - owed;
    return {
      pid: p.id, name: p.name, active: p.active !== false,
      paidCents: paid, owedCents: owed, balanceCents: balance,
      status: balance >= 0 ? 'paid' : 'owes',
      buyinsCents: mine.filter(e => e.type === 'buyin').reduce((s, e) => s + e.amountCents, 0),
      payoutsCents: mine.filter(e => e.type === 'payout').reduce((s, e) => s + e.amountCents, 0),
      hasEntries: mine.length > 0
    };
  }).filter(r => r.active || r.hasEntries);

  const vegasEntries = entries.filter(e => e.type === 'vegas' || (e.type === 'adjustment' && e.applies === 'vegas'));
  const total = vegasEntries.reduce((s, e) => s + e.amountCents, 0);
  const target = Math.max(0, Math.round(Number(money.vegasTargetCents) || 0));
  return {
    players: rows,
    vegas: { totalCents: total, targetCents: target, pct: target ? Math.max(0, Math.min(100, Math.round(total * 100 / target))) : 0, entries: vegasEntries.length },
    buyinsCents: entries.filter(e => e.type === 'buyin').reduce((s, e) => s + e.amountCents, 0),
    payoutsCents: entries.filter(e => e.type === 'payout').reduce((s, e) => s + e.amountCents, 0)
  };
}

/** Ledger entries for one posted night (buy-ins, Vegas cut, payouts), for the commissioner to record.
 *  rowsByPlace: scoreNight() rows. Tied places split their combined payout evenly (any odd cent to
 *  the first listed). */
export function nightLedgerEntries(night, rowsByPlace, money) {
  const n = rowsByPlace.length;
  const extras = { rebuys: night.rebuys, addOns: night.addOns };
  const pot = nightPot(n, money, extras);
  const base = { date: night.date, eventId: night.eventId };
  const out = [];
  if (money.buyInCents) rowsByPlace.forEach(r => out.push({ ...base, type: 'buyin', pid: r.pid, amountCents: money.buyInCents, note: 'League night buy-in' }));
  // one entry per player for their rebuys, and one for their add-ons
  const perPlayer = (map, price, label) => {
    if (!price) return;
    rowsByPlace.forEach(r => {
      const k = Math.max(0, Math.round(Number((map || {})[r.pid]) || 0));
      if (k) out.push({ ...base, type: 'buyin', pid: r.pid, amountCents: k * price, note: k === 1 ? label : `${label} ×${k}` });
    });
  };
  perPlayer(night.rebuys, money.rebuyCents, 'Rebuy');
  perPlayer(night.addOns, money.addOnCents, 'Add-on');
  if (pot.vegasCents) out.push({ ...base, type: 'vegas', amountCents: pot.vegasCents, note: `Vegas cut, ${n} players` });
  const shares = splitPot(pot.potCents, money.payoutSplit, money.payoutRoundCents);
  // group tied places and give them the sum of the shares they cover
  const groups = [];
  rowsByPlace.forEach(r => {
    const g = groups[groups.length - 1];
    if (g && g.place === r.place) g.pids.push(r.pid); else groups.push({ place: r.place, pids: [r.pid] });
  });
  groups.forEach(g => {
    let sum = 0;
    for (let i = 0; i < g.pids.length; i++) sum += shares[g.place - 1 + i] || 0;
    if (!sum) return;
    const each = Math.floor(sum / g.pids.length);
    g.pids.forEach((pid, i) => out.push({ ...base, type: 'payout', pid,
      amountCents: each + (i === 0 ? sum - each * g.pids.length : 0), note: `Payout, place ${g.place}` }));
  });
  return out;
}
