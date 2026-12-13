/**
 * The messages the browser and the game server send each other over one WebSocket per game.
 *
 * Everything is plain JSON. Moves and states are typed `unknown` here because the protocol is the
 * same for every variant: the variant id in `PublicGame` says how to read them.
 *
 * The server is the only judge of what happened. The browser sends what the player wants to do
 * (`ClientMessage`); the server checks it, applies it, and tells both players the result
 * (`ServerMessage`). A browser never applies a move on its own.
 */
import type { ClockState, Color, TimeControlId, VariantStatus } from '@rook-and-roll/engine';

/** What everyone may know about a seat. The seat's secret token never leaves the server except to its owner. */
export interface SeatInfo {
  /** Display name: the signed-in name, or the guest name the player chose. */
  name: string;
  /** True while that player has the game open. */
  connected: boolean;
  /** True when the player is signed in (not a guest). Friends lists and ratings will need it. */
  signedIn: boolean;
}

/** The game as both players and spectators see it, apart from the board history. */
export interface PublicGame {
  id: string;
  /** Variant id, such as "uno". */
  variant: string;
  /** Preset id such as "3+2", or null for a game without clocks. */
  timeControl: TimeControlId | null;
  /** Seats by the army each player starts with ("w" = the player who starts as White). */
  seats: Record<Color, SeatInfo | null>;
  /** The server's clock; read it with `serverNow` from the same message. */
  clock: ClockState | null;
  /** How the game ended, by the rules or otherwise (resignation, agreement, timeout, abort); null while playing. */
  status: VariantStatus;
  /** The player offering a draw right now, if any. */
  drawOffer: Color | null;
  /** Rematch requests; `nextId` is the new game once both asked. */
  rematch: { w: boolean; b: boolean; nextId: string | null };
  /** True while the game can still be called off without a result (the second player has not acted yet). */
  canAbort: boolean;
  createdAt: number;
  /** A challenge to a friend whose seat is still empty: whom we are waiting for, and whether they said no. */
  invited?: { name: string; declined: boolean } | null;
}

/** One step of a game: the state after `move` (the start position has no move), as this player may see it. */
export interface WireEntry {
  move: unknown | null;
  state: unknown;
}

export type ClientMessage =
  /**
   * First message on every connection. `token` is the seat token saved from an earlier visit (none
   * on a first visit); `idToken` is the Firebase ID token when signed in. Sent as a message rather
   * than in the address so neither ends up in server logs.
   */
  | { type: 'hello'; token: string | null; name: string; idToken: string | null }
  /** Play a move. `ply` is the number of moves the player has seen, so a stale move is refused. */
  | { type: 'move'; move: unknown; ply: number }
  | { type: 'resign' }
  /** Offer a draw, or accept the opponent's offer if there is one. */
  | { type: 'offer-draw' }
  | { type: 'answer-draw'; accept: boolean }
  /** Call the game off without a result, before the opponent has acted. */
  | { type: 'abort' }
  /** Ask for a rematch with colours swapped. */
  | { type: 'rematch' }
  | { type: 'ping' };

export type ServerMessage =
  /** First message on every connection: your seat (null = watching) and your seat token to keep. */
  | { type: 'welcome'; seat: Color | null; token: string | null }
  /**
   * The full history, in parts so no message gets too big. `from` is the index of the first entry.
   * Replace the history you had with the parts, in order; `done` marks the last part.
   */
  | { type: 'history'; from: number; entries: WireEntry[]; done: boolean }
  /** The game changed. `entry` is the new step if a move was played; `ply` is its index in the history. */
  | { type: 'update'; game: PublicGame; serverNow: number; entry?: { ply: number; value: WireEntry } }
  /** An action of yours was refused. Nothing changed. */
  | { type: 'error'; message: string }
  | { type: 'pong' };

/** Body of POST /api/games. */
export interface CreateGameRequest {
  variant: string;
  timeControl: TimeControlId | null;
  /** The army the creator wants, or "random". */
  color: Color | 'random';
  /** Guest name, ignored when an ID token is sent (the account name is used). */
  name: string;
}

/** Answer to POST /api/games. */
export interface CreateGameResponse {
  id: string;
  seat: Color;
  token: string;
}

/** Answer to GET /api/games/:id, used by the invite page before connecting. */
export interface GameSummary {
  id: string;
  variant: string;
  timeControl: TimeControlId | null;
  seats: Record<Color, SeatInfo | null>;
  status: VariantStatus;
}

/** Longest a guest or account name may be. */
export const MAX_NAME_LENGTH = 24;

/** Trims a name, drops control characters, and limits its length. */
export function cleanName(raw: unknown, fallback = 'Guest'): string {
  if (typeof raw !== 'string') return fallback;
  // eslint-disable-next-line no-control-regex
  const name = raw.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, MAX_NAME_LENGTH);
  return name || fallback;
}

/** Game ids are short so share links stay short: 10 characters from this alphabet. */
const ID_ALPHABET = '23456789abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ';
export const GAME_ID_PATTERN = /^[2-9a-hjkmnp-zA-HJ-NP-Z]{10}$/;

export function newGameId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(10));
  return Array.from(bytes, (b) => ID_ALPHABET[b % ID_ALPHABET.length]).join('');
}
