// Controllers decide how each seat produces commands. The game core never knows
// which kind it is talking to: it only receives serializable commands.
//
//   interface Controller {
//     kind: 'human-local' | 'computer' | 'remote'
//     next(view, seatId): Promise<Command | null>   // view = game.view(state, seatId)
//   }
import { computerCommand } from './ai.js';

// The local UI resolves this when the player taps something.
export class HumanLocalController {
  constructor() { this.kind = 'human-local'; this._resolve = null; }
  next() { return new Promise((res) => { this._resolve = res; }); }
  submit(cmd) { if (this._resolve) { const r = this._resolve; this._resolve = null; r(cmd); } }
}

// Rule-based computer character. Sees only its own seat's view.
export class ComputerController {
  constructor() { this.kind = 'computer'; }
  async next(view, seatId) { return computerCommand(view, seatId); }
}

/**
 * RemoteController: DOCUMENTED STUB for future online play. Not implemented.
 * A server would hold the authoritative state, send each client only
 * game.view(state, seatId), and accept commands from the client that owns the seat.
 * Commands are validated by game.reduce exactly as they are locally.
 */
export class RemoteController {
  constructor(/* transport, seatId */) { this.kind = 'remote'; }
  async next() { throw new Error('Online play is not implemented.'); }
}

/**
 * Transport: DOCUMENTED STUB for a future, separate backend dedicated to this game
 * (never any school or classroom system). Not implemented; no networking code exists.
 *   connect(roomId, token) -> Promise<void>
 *   send(command) -> Promise<void>
 *   onView(callback(view)) -> unsubscribe
 *   close()
 */
export class Transport {
  async connect() { throw new Error('Not implemented.'); }
  async send() { throw new Error('Not implemented.'); }
  onView() { throw new Error('Not implemented.'); }
  close() {}
}
