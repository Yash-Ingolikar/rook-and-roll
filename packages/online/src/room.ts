/**
 * One online game, as pure logic with no network or storage: who sits where, which moves are
 * legal, the clock, draw offers, resignation, abort and rematch.
 *
 * The Cloudflare Durable Object in apps/server keeps a `GameRecord` in storage and calls `Room`
 * for every message, so all the rules of online play live here and are tested without a server.
 *
 * The record stores the seed and the move list, not the states: any state can be rebuilt by
 * replaying the moves, the same way on every machine (see the Variant rules in the engine).
 */
import {
  afterAction,
  clockSideOf,
  flagged,
  flagTime,
  newClock,
  startClock,
  opposite,
  stopClock,
  timeControlById,
  type AnyVariant,
  type ClockState,
  type Color,
  type TimeControlId,
  type VariantStatus,
} from '@rook-and-roll/engine';
import { getVariant } from '@rook-and-roll/variants';
import { cleanName, type ClientMessage, type GameSummary, type PublicGame, type SeatInfo, type WireEntry } from './protocol';

export interface Seat {
  /** Secret that proves a connection is this player. Kept in the player's browser. */
  token: string;
  name: string;
  /** Account id (Firebase uid) when the player was signed in, for friends and ratings later. */
  uid: string | null;
}

/** Everything the server saves about a game. Plain JSON. */
export interface GameRecord {
  /** Version of this shape, so old saved games can be upgraded if it ever changes. */
  version: 1;
  id: string;
  variant: string;
  timeControl: TimeControlId | null;
  seed: number;
  createdAt: number;
  updatedAt: number;
  seats: Record<Color, Seat | null>;
  moves: unknown[];
  clock: ClockState | null;
  /** An end decided outside the rules: resignation, agreement, timeout or abort. */
  result: VariantStatus | null;
  drawOffer: Color | null;
  rematch: { w: boolean; b: boolean; nextId: string | null };
  /**
   * A challenge to a friend: the empty seat is kept for that account, so nobody else can take it
   * with the link. Missing in games started with a share link.
   */
  invited?: Invite | null;
}

export interface Invite {
  color: Color;
  /** Account id of the challenged friend. */
  uid: string;
  /** Their display name, to say who we are waiting for. */
  name: string;
  /** Set when they said no (the game is then called off). */
  declined?: boolean;
}

export interface NewGameOptions {
  id: string;
  variant: string;
  timeControl: TimeControlId | null;
  seed: number;
  now: number;
  /** Seats filled from the start (the creator; both players in a rematch). */
  seats: Partial<Record<Color, Seat>>;
  /** Keep the empty seat for this friend (a challenge). */
  invited?: Invite | null;
}

export type ActionResult =
  /** `ply`: a move was played and is history entry `ply`; send each connection `entryFor(ply, seat)`. */
  | { ok: true; changed: boolean; ply?: number; rematchReady?: boolean }
  | { ok: false; error: string };

/** Biggest number of history entries in one message, to stay far below WebSocket message limits. */
export const HISTORY_CHUNK = 40;

const newToken = () => crypto.randomUUID();

export class Room {
  readonly variant: AnyVariant;
  /** states[i] is the state after i moves. */
  private states: unknown[];

  private constructor(public record: GameRecord) {
    const variant = getVariant(record.variant);
    if (!variant) throw new Error(`Unknown variant ${record.variant}`);
    this.variant = variant;
    // Rebuild every state from the seed. The moves were checked when they were played.
    const states = [variant.setup({ seed: record.seed })];
    for (const m of record.moves) states.push(variant.applyMove(states[states.length - 1], m));
    this.states = states;
  }

  static create(opts: NewGameOptions): Room {
    if (!getVariant(opts.variant)) throw new Error(`Unknown variant ${opts.variant}`);
    const control = timeControlById(opts.timeControl);
    return new Room({
      version: 1,
      id: opts.id,
      variant: opts.variant,
      timeControl: control ? opts.timeControl : null,
      seed: opts.seed,
      createdAt: opts.now,
      updatedAt: opts.now,
      seats: { w: opts.seats.w ?? null, b: opts.seats.b ?? null },
      moves: [],
      clock: control ? newClock(control) : null,
      result: null,
      drawOffer: null,
      rematch: { w: false, b: false, nextId: null },
      invited: opts.invited ?? null,
    });
  }

  static load(record: GameRecord): Room {
    return new Room(record);
  }

  /** A seat for a new player: a fresh token and a cleaned name. */
  static newSeat(name: unknown, uid: string | null = null): Seat {
    return { token: newToken(), name: cleanName(name), uid };
  }

  get state(): unknown {
    return this.states[this.states.length - 1];
  }

  status(): VariantStatus {
    return this.record.result ?? this.variant.status(this.state);
  }

  get playing(): boolean {
    return this.status().kind === 'playing';
  }

  /** The seat holding this token, if any. */
  seatOf(token: string | null | undefined): Color | null {
    if (!token) return null;
    for (const c of ['w', 'b'] as const) if (this.record.seats[c]?.token === token) return c;
    return null;
  }

  /**
   * A connection arrives. A known token gets its seat back; otherwise the first free seat is
   * taken (that is how a share link works); otherwise the visitor watches. In a challenge the free
   * seat only goes to the challenged friend's account.
   */
  join(token: string | null | undefined, name: unknown, uid: string | null, now: number): { seat: Color | null; token: string | null; changed: boolean } {
    // A signed-in player gets their seat back by account too, on any device (the account id
    // comes from a checked sign-in token, never from the browser).
    const known = this.seatOf(token) ?? (uid ? ((['w', 'b'] as const).find((c) => this.record.seats[c]?.uid === uid) ?? null) : null);
    if (known) {
      const seat = this.record.seats[known]!;
      // A player who signs in mid-game keeps the seat and gains the account id.
      if (uid && !seat.uid) {
        seat.uid = uid;
        this.touch(now);
        return { seat: known, token: seat.token, changed: true };
      }
      return { seat: known, token: seat.token, changed: false };
    }
    const free = (['w', 'b'] as const).find((c) => this.record.seats[c] === null);
    if (!free || !this.playing) return { seat: null, token: null, changed: false };
    const invited = this.record.invited;
    if (invited && invited.color === free && invited.uid !== uid) return { seat: null, token: null, changed: false };
    const seat = Room.newSeat(name, uid);
    this.record.seats[free] = seat;
    // Both seats filled: the game starts, and so does the first player's clock.
    if (this.record.clock && this.record.seats.w && this.record.seats.b && this.record.moves.length === 0) {
      this.record.clock = startClock(this.record.clock, clockSideOf(this.variant, this.state), now);
    }
    this.touch(now);
    return { seat: free, token: seat.token, changed: true };
  }

  /**
   * A challenge was declined (or taken back) before the friend sat down: call the game off.
   * Returns true if anything changed.
   */
  cancelInvite(declined: boolean, now: number): boolean {
    const invited = this.record.invited;
    if (!invited || this.record.seats[invited.color] || !this.playing) return false;
    invited.declined = declined;
    this.end({ kind: 'draw', reason: 'game aborted' }, now);
    return true;
  }

  /** Signed-in players in the seats. Server-side only: account ids must never reach a browser. */
  seatAccounts(): Record<Color, { uid: string; name: string } | null> {
    const of = (s: Seat | null) => (s?.uid ? { uid: s.uid, name: s.name } : null);
    return { w: of(this.record.seats.w), b: of(this.record.seats.b) };
  }

  /** Ends the game on time if the running clock has run out. Returns true if it did. */
  checkFlag(now: number): boolean {
    const clock = this.record.clock;
    if (!clock || !this.playing || !flagged(clock, now)) return false;
    // Ran out of time before the opponent ever acted: the game is called off, nobody wins.
    this.record.result = this.canAbort() ? { kind: 'draw', reason: 'game aborted' } : this.variant.timeout(this.state);
    this.record.clock = stopClock(clock, now);
    this.record.drawOffer = null;
    this.touch(now);
    return true;
  }

  /** When the server should wake up to end the game on time, or null if no clock is running. */
  nextFlagTime(): number | null {
    return this.record.clock && this.playing ? flagTime(this.record.clock) : null;
  }

  /** Can the game still be called off? Only until the second player has acted for the first time. */
  canAbort(): boolean {
    if (!this.playing || this.record.result) return false;
    const first = this.variant.turn(this.states[0]);
    for (let i = 0; i < this.record.moves.length; i++) if (this.variant.turn(this.states[i]) !== first) return false;
    return true;
  }

  /** Handle one message from the player in `seat` (null = a spectator, who may only ping). */
  act(seat: Color | null, msg: ClientMessage, now: number): ActionResult {
    if (msg.type === 'ping' || msg.type === 'hello') return { ok: true, changed: false };
    if (!seat) return { ok: false, error: 'You are watching this game.' };
    if (this.checkFlag(now)) return { ok: true, changed: true };

    switch (msg.type) {
      case 'move':
        return this.move(seat, msg.move, msg.ply, now);
      case 'resign':
        if (!this.playing) return { ok: false, error: 'The game is over.' };
        return this.end({ kind: 'won', winner: opposite(seat), reason: 'resignation' }, now);
      case 'offer-draw':
        if (!this.playing) return { ok: false, error: 'The game is over.' };
        if (this.record.drawOffer === opposite(seat)) return this.end({ kind: 'draw', reason: 'agreement' }, now);
        if (this.record.drawOffer === seat) return { ok: true, changed: false };
        this.record.drawOffer = seat;
        this.touch(now);
        return { ok: true, changed: true };
      case 'answer-draw':
        if (this.record.drawOffer !== opposite(seat)) return { ok: false, error: 'There is no draw offer to answer.' };
        if (msg.accept) return this.end({ kind: 'draw', reason: 'agreement' }, now);
        this.record.drawOffer = null;
        this.touch(now);
        return { ok: true, changed: true };
      case 'abort':
        if (!this.canAbort()) return { ok: false, error: 'The game can only be called off before both players have moved.' };
        return this.end({ kind: 'draw', reason: 'game aborted' }, now);
      case 'rematch': {
        if (this.playing) return { ok: false, error: 'The game is still going.' };
        if (this.record.rematch.nextId || this.record.rematch[seat]) return { ok: true, changed: false };
        this.record.rematch[seat] = true;
        this.touch(now);
        const other = this.record.seats[opposite(seat)];
        return { ok: true, changed: true, rematchReady: !!other && this.record.rematch[opposite(seat)] };
      }
      default:
        return { ok: false, error: 'Unknown message.' };
    }
  }

  private move(seat: Color, raw: unknown, ply: number, now: number): ActionResult {
    if (!this.playing) return { ok: false, error: 'The game is over.' };
    if (ply !== this.record.moves.length) return { ok: false, error: 'The game moved on. Your board is up to date now.' };
    if (this.variant.turn(this.state) !== seat) return { ok: false, error: "It is not your turn." };
    if (!this.record.seats[opposite(seat)]) return { ok: false, error: 'Wait for your opponent to join.' };
    let move: unknown;
    try {
      // Use the server's own copy of the move, never the object the browser sent.
      move = this.variant.legalMoves(this.state).find((m: unknown) => this.variant.sameMove(m, raw));
    } catch {
      move = undefined;
    }
    if (move === undefined) return { ok: false, error: 'That move is not legal.' };

    const next = this.variant.applyMove(this.state, move);
    this.states.push(next);
    this.record.moves.push(move);
    const stillPlaying = this.variant.status(next).kind === 'playing';
    if (this.record.clock) this.record.clock = afterAction(this.record.clock, stillPlaying ? clockSideOf(this.variant, next) : null, now);
    // Moving answers a draw offer made to you: it is declined.
    if (this.record.drawOffer === opposite(seat)) this.record.drawOffer = null;
    if (!stillPlaying) this.record.drawOffer = null;
    this.touch(now);
    return { ok: true, changed: true, ply: this.states.length - 1 };
  }

  private end(result: VariantStatus, now: number): ActionResult {
    this.record.result = result;
    if (this.record.clock) this.record.clock = stopClock(this.record.clock, now);
    this.record.drawOffer = null;
    this.touch(now);
    return { ok: true, changed: true };
  }

  private touch(now: number) {
    this.record.updatedAt = now;
  }

  /** A state as `seat` may see it. Spectators get both players' secrets removed. */
  viewFor(state: unknown, seat: Color | null): unknown {
    if (seat) return this.variant.viewFor(state, seat);
    return this.variant.viewFor(this.variant.viewFor(state, 'w'), 'b');
  }

  /** The history entry at `ply` as `seat` may see it. */
  entryFor(ply: number, seat: Color | null): WireEntry {
    return { move: ply === 0 ? null : this.record.moves[ply - 1], state: this.viewFor(this.states[ply], seat) };
  }

  /** The whole history as `seat` may see it, split into parts of at most HISTORY_CHUNK entries. */
  historyFor(seat: Color | null): { from: number; entries: WireEntry[]; done: boolean }[] {
    const parts: { from: number; entries: WireEntry[]; done: boolean }[] = [];
    for (let from = 0; from < this.states.length; from += HISTORY_CHUNK) {
      const entries: WireEntry[] = [];
      for (let i = from; i < Math.min(from + HISTORY_CHUNK, this.states.length); i++) entries.push(this.entryFor(i, seat));
      parts.push({ from, entries, done: from + HISTORY_CHUNK >= this.states.length });
    }
    return parts;
  }

  publicGame(connected: Record<Color, boolean>): PublicGame {
    const seatInfo = (c: Color): SeatInfo | null => {
      const s = this.record.seats[c];
      return s ? { name: s.name, connected: connected[c], signedIn: !!s.uid } : null;
    };
    const r = this.record;
    return {
      id: r.id,
      variant: r.variant,
      timeControl: r.timeControl,
      seats: { w: seatInfo('w'), b: seatInfo('b') },
      clock: r.clock,
      status: this.status(),
      drawOffer: r.drawOffer,
      rematch: { ...r.rematch },
      canAbort: this.canAbort(),
      createdAt: r.createdAt,
      invited: r.invited && !r.seats[r.invited.color] ? { name: r.invited.name, declined: !!r.invited.declined } : null,
    };
  }

  summary(connected: Record<Color, boolean>): GameSummary {
    const g = this.publicGame(connected);
    return { id: g.id, variant: g.variant, timeControl: g.timeControl, seats: g.seats, status: g.status };
  }

  /** The rematch: same players and settings, colours swapped, new seed. Same seat tokens, so both browsers keep their seats. */
  rematchOptions(id: string, seed: number, now: number): NewGameOptions {
    const { w, b } = this.record.seats;
    return {
      id,
      variant: this.record.variant,
      timeControl: this.record.timeControl,
      seed,
      now,
      seats: { ...(b ? { w: b } : {}), ...(w ? { b: w } : {}) },
    };
  }
}
