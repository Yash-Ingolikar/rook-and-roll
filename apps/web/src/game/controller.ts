/**
 * What every game page gets: one `GameController`, whether the game is on this device
 * (`useLocalGame`) or online (`useOnlineGame`). Pages draw the board and panels from it and never
 * need to know where the moves come from.
 */
import type { ClockState, Color, Variant, VariantStatus } from '@rook-and-roll/engine';
import type { PublicGame } from '@rook-and-roll/online';

export interface HistoryEntry<State, Move> {
  state: State;
  /** The move that led to this state (none for the start). */
  move: Move | null;
}

/** A clock and how to read it: `Date.now() + offset` is "now" on the machine that owns the clock. */
export interface ClockView {
  clock: ClockState;
  offset: number;
}

export type ConnectionState = 'connecting' | 'open' | 'reconnecting';

/** Buttons that only make sense on one screen. */
export interface LocalControls {
  undo(): void;
  reset(): void;
  canUndo: boolean;
  /** End the game outside the rules (resignation or agreed draw). Final. */
  end(result: VariantStatus): void;
}

/** What only online games have. */
export interface OnlineControls {
  /** Your seat ("w" = the player who started as White), or null while watching. */
  seat: Color | null;
  game: PublicGame;
  connection: ConnectionState;
  /** True until the second player has opened the link. */
  waiting: boolean;
  /** The address to send a friend. */
  inviteUrl: string;
  /** The last action the server refused, for a short notice. */
  error: string | null;
  resign(): void;
  offerDraw(): void;
  answerDraw(accept: boolean): void;
  abort(): void;
  rematch(): void;
}

export interface GameController<State, Move> {
  variant: Variant<State, Move>;
  state: State;
  lastMove: Move | null;
  status: VariantStatus;
  /** Moves you may play now: empty when it is not your turn (online) or the game is over. */
  legalMoves: Move[];
  moves: Move[];
  history: HistoryEntry<State, Move>[];
  play(move: Move): void;
  clock: ClockView | null;
  /** The player shown at the bottom of the board to start with. */
  perspective: Color;
  /** Player names by seat when the page should use them (online), or null to use the page's own. */
  names: Record<Color, string> | null;
  local: LocalControls | null;
  online: OnlineControls | null;
}
