/**
 * The Variant plugin interface.
 *
 * Every game mode on the site (Evolution Chess, UNO Chess, Territory Chess, ...) is one object that
 * implements `Variant`. The web app, the bot and the online game server only ever talk to this
 * interface, so adding a mode never means changing them.
 *
 * Rules for implementers:
 * - Every function is pure: it never changes its inputs and returns new objects.
 * - All randomness (card decks, dice) comes from the seeded generator in `random.ts`, stored in the
 *   state, so the server and both players replay a game identically from its seed and move list.
 * - States and moves are plain JSON (no classes, Maps or functions) so they can be sent over the
 *   network and saved.
 */

export type Color = 'w' | 'b';

/** How a finished game ended, or that it is still going. */
export type VariantStatus =
  | { kind: 'playing'; check?: boolean }
  | { kind: 'won'; winner: Color; reason: string }
  | { kind: 'draw'; reason: string };

export interface VariantMeta {
  /** Stable id used in URLs and saved games, e.g. "evolution". Never change it once published. */
  id: string;
  /** Display name, e.g. "Evolution Chess". */
  name: string;
  /** One line for the catalogue card. */
  tagline: string;
  /** A short paragraph for the variant page. */
  description: string;
  /** "playable" shows a Play button; "coming-soon" shows the card greyed out. */
  availability: 'playable' | 'coming-soon';
  /** True when a player must not see part of the state (cards in hand, a deck order). */
  hiddenInformation: boolean;
}

export interface SetupOptions {
  /** Seed for every random choice in this game. */
  seed: number;
}

/** What the bot needs from a variant on top of the rules. Every variant must supply it. */
export interface BotHints<State> {
  /**
   * Static evaluation from `player`'s point of view: higher is better for `player`.
   * Roughly in centipawns (a pawn is about 100) so difficulty settings behave the same across variants.
   */
  evaluate(state: State, player: Color): number;
  /**
   * "minimax" for games where both players see everything and nothing is random.
   * "mcts" for games with hidden cards or dice.
   */
  search: 'minimax' | 'mcts';
}

export interface Variant<State, Move> {
  meta: VariantMeta;
  /** The starting position. */
  setup(options: SetupOptions): State;
  /**
   * Which player acts next. Players are named by the army they start with: "w" is the player who
   * starts as White. In most variants that is also the army they move, but in UNO Chess a Reverse
   * card swaps armies, so `turn`, `status` winners, `viewFor` and the bot all use this player id.
   */
  turn(state: State): Color;
  /** Every legal move for the side to move. Empty when the game is over. */
  legalMoves(state: State): Move[];
  /** Plays a legal move and returns the new state. Behaviour for an illegal move is undefined: check first. */
  applyMove(state: State, move: Move): State;
  /** Is the game still going, and if not, who won and why. */
  status(state: State): VariantStatus;
  /**
   * The result when the player to move runs out of time (clocks only run for the player to move).
   * Usually a loss; some variants make it a draw when the opponent could never checkmate.
   */
  timeout(state: State): VariantStatus;
  /**
   * Whose clock runs now. Optional: leave it out and the clock follows `turn`. A variant where the
   * clock belongs to an army rather than a player returns that army here (UNO Chess returns the army
   * to move, so a Reverse swaps clocks along with armies).
   */
  clockSide?(state: State): Color;
  /**
   * The state as `player` may see it, with the opponent's secrets removed.
   * Variants without hidden information return the state unchanged.
   */
  viewFor(state: State, player: Color): State;
  /** Short text for the move list, e.g. "Nf3". */
  moveText(move: Move): string;
  /** True when two moves are the same move (used to match a move a player sent against legalMoves). */
  sameMove(a: Move, b: Move): boolean;
  bot: BotHints<State>;
}

/** A variant with its types erased, for registries and catalogue lists. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyVariant = Variant<any, any>;

/** Whose clock runs in `state`: `variant.clockSide` if the variant has one, else `variant.turn`. */
export function clockSideOf<State>(variant: Variant<State, unknown>, state: State): Color {
  return variant.clockSide ? variant.clockSide(state) : variant.turn(state);
}
