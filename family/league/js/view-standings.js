/* Standings tab and per-player history. Everything is computed from posted nights (scoring.js). */

import { h, fmtDate, fmtPoints, emptyState } from './ui.js';
import { vegasWinner, ordinal, TIEBREAKERS, pastSeasonStandings } from './scoring.js';

export function render(root, ctx) {
  if (ctx.route.name === 'player') return renderPlayer(root, ctx, ctx.route.arg);
  const { state } = ctx;
  const pastList = ctx.settings.pastSeasons || [];
  const past = ctx.route.name === 'season' ? pastList.find(p => p.id === ctx.route.arg) : null;
  // a past season is shown with the rules it was scored with
  const settings = past ? { ...ctx.settings, season: { ...past.season, label: past.label }, scoring: past.scoring, vegas: past.vegas } : ctx.settings;
  const standings = past ? pastSeasonStandings(state.players, state.nights, past) : ctx.standings;
  const season = settings.season;
  const played = standings.nights.length;

  root.append(h('div', { class: 'lg-titlerow' },
    h('h2', { text: 'Standings' }),
    h('span', { class: 'lg-sub', text: (season.label || 'Season') + (past
      ? ` · ${played} night${played === 1 ? '' : 's'}`
      : season.nights ? ` · night ${played} of ${season.nights}` : ` · ${played} night${played === 1 ? '' : 's'}`) })));

  if (pastList.length) {
    root.append(h('nav', { class: 'lg-toc', 'aria-label': 'Seasons' },
      h('a', { class: 'fam-badge' + (past ? '' : ' is-current'), href: '#standings', 'aria-current': past ? null : 'page' }, 'This season'),
      pastList.map(p => h('a', { class: 'fam-badge' + (past && past.id === p.id ? ' is-current' : ''), href: '#season/' + encodeURIComponent(p.id), 'aria-current': past && past.id === p.id ? 'page' : null }, p.label))));
  }

  if (past) {
    root.append(h('div', { class: 'fam-card lg-vegas-mini' },
      h('span', { class: 'lg-chip', 'aria-hidden': 'true' }, '♛'),
      h('span', null,
        h('strong', { text: past.champion ? 'Champion: ' + past.champion : 'Season over' }),
        h('br'),
        h('span', { text: `${fmtDate(past.start)} – ${fmtDate(past.end)}` }))));
    if (past.notes) root.append(h('p', { class: 'lg-hint', text: past.notes }));
    if (!played) {
      root.append(emptyState('No nights were entered for this season.'));
      return;
    }
  } else {
    const vw = vegasWinner(standings, state.nights, settings);
    const names = vw.pids.map(pid => nameOf(state.players, pid));
    root.append(h('a', { class: 'fam-card lg-vegas-mini', href: '#money' },
      h('span', { class: 'lg-chip', 'aria-hidden': 'true' }, '♠'),
      h('span', null,
        h('strong', { text: vw.method === 'finalNight' ? 'Vegas: final night' : 'Vegas race' }),
        h('br'),
        h('span', { text: names.length ? `${names.join(' & ')}: ${vw.note.toLowerCase()}` : vw.note }))));
  }

  if (!standings.rows.length) {
    root.append(emptyState('No players yet. The commissioner can add them in Settings.'));
    return;
  }

  const table = h('table', { class: 'lg-table lg-standings' },
    h('caption', { class: 'fam-visually-hidden', text: 'Season standings' }),
    h('thead', null, h('tr', null,
      h('th', { scope: 'col', class: 'num', abbr: 'Rank' }, '#'),
      h('th', { scope: 'col' }, 'Player'),
      h('th', { scope: 'col', class: 'num', abbr: 'Points' }, 'Pts'),
      h('th', { scope: 'col', class: 'num', abbr: 'Nights played' }, 'GP'),
      h('th', { scope: 'col', class: 'num', abbr: 'Wins' }, 'W'),
      h('th', { scope: 'col', class: 'num', abbr: 'Cashes' }, '$'))),
    h('tbody', null, standings.rows.map(r => h('tr', { class: r.rank <= 3 && r.nights ? 'is-top' : '' },
      h('td', { class: 'num' }, (r.tiedRank ? 'T' : '') + r.rank),
      h('th', { scope: 'row' }, h('a', { href: '#player/' + encodeURIComponent(r.pid) }, r.name, r.active ? null : h('span', { class: 'lg-muted' }, ' (inactive)'),
        season.minNights && !r.qualified ? h('span', { class: 'lg-muted lg-qual' }, `${season.minNights - r.nights} more to qualify`) : null)),
      h('td', { class: 'num lg-pts' }, fmtPoints(r.points)),
      h('td', { class: 'num' }, r.nights),
      h('td', { class: 'num' }, r.wins),
      h('td', { class: 'num' }, r.cashes)))));
  root.append(h('div', { class: 'lg-tablewrap' }, table));

  const tb = settings.scoring.tiebreakers.map(k => TIEBREAKERS[k].label.toLowerCase());
  root.append(h('p', { class: 'lg-hint' },
    settings.scoring.cashPlaces ? `GP = nights played, W = wins, $ = cashes (top ${settings.scoring.cashPlaces}). ` : 'GP = nights played, W = wins. ',
    season.dropWorst ? `Each player's worst ${season.dropWorst} night${season.dropWorst === 1 ? ' is' : 's are'} dropped${season.dropIncludesAbsences ? ' (missed nights count as 0)' : ''}. ` : '',
    tb.length ? `Ties are broken by ${tb.join(', then ')}. ` : 'Ties share a place. ',
    season.minNights ? `Players need ${season.minNights} nights to qualify for the Vegas prize. ` : '',
    'Tap a name for their nights.'));
}

function nameOf(players, pid) {
  const p = players.find(x => x.id === pid);
  return p ? p.name : 'Unknown player';
}

function renderPlayer(root, ctx, pid) {
  const { standings, state } = ctx;
  const row = standings.rows.find(r => r.pid === pid);
  root.append(h('a', { class: 'fam-btn fam-btn--quiet lg-back', href: '#standings' }, h('span', { 'aria-hidden': 'true' }, '← '), 'Standings'));
  if (!row) {
    root.append(h('h2', { text: nameOf(state.players, pid) }), emptyState('No nights this season yet.'));
    return;
  }
  root.append(h('h2', { text: row.name }));
  const stat = (label, value) => h('div', { class: 'lg-stat' }, h('span', { class: 'lg-stat__v', text: String(value) }), h('span', { class: 'lg-stat__l', text: label }));
  root.append(h('div', { class: 'lg-stats' },
    stat('Rank', (row.tiedRank ? 'T' : '') + row.rank),
    stat('Points', fmtPoints(row.points)),
    stat('Nights', row.nights),
    stat('Wins', row.wins),
    stat('Cashes', row.cashes),
    stat('Knockouts', row.knockouts),
    stat('Best', row.bestFinish ? ordinal(row.bestFinish) : '–'),
    stat('Avg finish', row.avgFinish != null ? row.avgFinish.toFixed(1) : '–')));
  if (row.rawPoints !== row.points) root.append(h('p', { class: 'lg-hint', text: `${fmtPoints(row.rawPoints)} points before dropped nights.` }));

  root.append(h('h3', { text: 'Night by night' }));
  const items = row.history.slice().reverse().map(e => h('li', { class: 'lg-hist' + (e.dropped ? ' is-dropped' : '') },
    h('span', { class: 'lg-hist__date', text: fmtDate(e.date) }),
    h('span', { class: 'lg-hist__place' }, e.absent ? 'Missed' : `${ordinal(e.place)}${e.tied ? ' (tied)' : ''} of ${e.players}`),
    h('span', { class: 'lg-hist__pts' }, fmtPoints(e.points) + ' pts'),
    e.dropped ? h('span', { class: 'fam-badge' }, 'Dropped') : null,
    !e.absent && (e.attendance || e.knockoutPts) ? h('span', { class: 'lg-hist__detail', text: `${fmtPoints(e.base)} for place` + (e.attendance ? ` + ${fmtPoints(e.attendance)} attendance` : '') + (e.knockoutPts ? ` + ${fmtPoints(e.knockoutPts)} for ${e.knockouts} KO` : '') }) : null));
  root.append(items.length ? h('ul', { class: 'lg-list' }, items) : emptyState('No nights yet.'));
}
