// Shared test helpers: load data from disk, build a game, and drive it headlessly.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createGame } from '../core/game.js';
import { computerCommand } from '../core/ai.js';
import { completeSheet } from '../core/characters.js';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const readJSON = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));

export function loadData({ extraCampaigns = {}, companions = [], extraSheets = [] } = {}) {
  const srd = readJSON('data/srd.json');
  const common = readJSON('data/common.json');
  const roster = readJSON('data/roster.json');
  const index = readJSON('campaigns/index.json');
  const campaigns = {};
  for (const c of index.campaigns) campaigns[c.id] = readJSON('campaigns/' + c.file);
  Object.assign(campaigns, extraCampaigns);
  const sheets = [...roster.characters, ...extraSheets].map((c) => completeSheet(c, srd));
  return { srd, common, roster, campaigns, sheets, companions, presets: roster.presets };
}

export function makeGame(data) { return createGame({ srd: data.srd, common: data.common, campaigns: data.campaigns, companions: data.companions || [] }); }

export function seatsFor(data, ids, controllers = []) {
  return ids.map((id, i) => ({ sheet: data.sheets.find((s) => s.id === id), controller: controllers[i] || 'computer' }));
}

// Drive every seat with the computer controller (humans are "simulated" the same way,
// including acknowledging hand-offs). Returns { S, log, steps }.
export function autoplay(game, S, { maxSteps = 6000, onStep, humanPolicy } = {}) {
  const log = [];
  let steps = 0;
  while (S.status !== 'done' && steps < maxSteps) {
    let cmd;
    if (S.handoff) cmd = { t: 'ack', seat: S.handoff.to };
    else {
      const p = S.pending;
      if (!p) throw new Error('Dead end: no pending action at ' + S.sceneId);
      const seat = p.seat;
      const v = game.view(S, seat);
      cmd = (humanPolicy && S.seats.find((s) => s.id === seat)?.controller === 'human' && humanPolicy(v, seat, S)) || computerCommand(v, seat);
      if (!cmd) throw new Error(`No command for pending ${p.kind} at ${S.sceneId}`);
    }
    const next = game.reduce(S, cmd);
    if (next.error) throw new Error(`Command error at ${S.chapterIdx}/${S.sceneId}: ${next.error} for ${JSON.stringify(cmd)} pending=${S.pending?.kind}`);
    log.push(cmd);
    S = next; steps++;
    if (onStep) onStep(S, cmd);
  }
  if (S.status !== 'done') throw new Error(`Did not finish in ${maxSteps} steps (stuck at ch${S.chapterIdx + 1} ${S.sceneId}, pending ${S.pending?.kind})`);
  return { S, log, steps };
}
