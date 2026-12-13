/**
 * The search: one algorithm that plays every variant.
 *
 * It only talks to the `Variant` interface (legal moves, apply a move, status, whose turn) and the
 * variant's `bot` hints (evaluate, and the optional move order, noisy moves and determinize), so a
 * new variant gets a bot without touching this file. See docs/bot.md for the full story.
 *
 * - Minimax with alpha-beta pruning. Each node is a "max" node when the bot acts and a "min" node
 *   when the opponent does, decided by `variant.turn`, not by alternating. That is what lets the
 *   same search play UNO Chess, where one player can act several times in a row.
 * - Iterative deepening: search 1 move deep, then 2, then 3... until the time or depth runs out,
 *   keeping the result of the last finished depth. Each depth searches the previous best move first.
 * - Forced moves (only one legal move, such as drawing a card) don't count towards the depth.
 * - Quiescence search: at the end of the depth, keep following "noisy" moves (captures) so the
 *   bot never judges a position in the middle of an exchange.
 * - Hidden information ("sampled" variants): fill in what the bot can't see several times with
 *   `determinize`, search each guess, and average the scores of each move ("perfect information
 *   Monte Carlo").
 * - Weaker levels choose at random among moves whose score is close to the best (`noise`), and the
 *   easiest sometimes plays a random move (`blunder`).
 */
import { nextFloat, type AnyVariant, type Color, type Rng, type Variant, type VariantStatus } from '@rook-and-roll/engine';
import { botLevelById, type BotLevel, type BotLevelId } from './levels';

/** A win, in centipawns. Wins found sooner score a little higher (MATE minus the moves it takes). */
export const MATE = 1_000_000;
/** Scores this close to MATE are forced wins or losses. */
const MATE_BOUND = MATE - 1000;
const INF = MATE * 2;
/** At most this many forced moves in a row are followed without using up depth. */
const MAX_FORCED_EXTENSIONS = 16;
/** At most this many noisy moves in a row past the depth limit. */
const MAX_QUIESCENCE = 8;
/** Root moves within this many centipawns of the best are scored exactly in sampled searches, so their averages are fair. */
const SAMPLED_MARGIN = 300;

export interface ThinkOptions {
  /** Difficulty, as a level or its id. */
  level: BotLevel | BotLevelId;
  /** Longest think in milliseconds. Defaults to the level's `thinkMs`; see `thinkTime` for clocks. */
  timeMs?: number;
  /** Seed for the bot's own random choices (which close move to play, guesses at hidden cards). */
  seed?: number;
  /** Clock for timing, in milliseconds. Defaults to `Date.now`. */
  now?: () => number;
}

export interface ScoredMove<Move> {
  move: Move;
  /** From the bot's point of view, in centipawns; ±MATE (less the distance) for a forced win or loss. */
  score: number;
}

export interface ThinkResult<Move> {
  move: Move;
  /** The chosen move's score (0 when the move was forced or random). */
  score: number;
  /** Deepest depth fully searched (0 when there was nothing to think about). */
  depth: number;
  /** Positions looked at. */
  nodes: number;
  /** How the move was chosen. */
  reason: 'only-move' | 'search' | 'random';
  /** Every root move the last finished depth scored, best first (empty unless `reason` is "search"). */
  scores: ScoredMove<Move>[];
}

/** Thrown inside the search when the time is up; caught by the iterative-deepening loop. */
class TimeUp extends Error {}

/**
 * Chooses a move for the player to act in `view`.
 *
 * `view` is what the bot is allowed to see: pass `variant.viewFor(state, player)`, never the full
 * state, so the bot can't peek at hidden cards. The game must still be going.
 */
export function chooseMove<State, Move>(variant: Variant<State, Move>, view: State, options: ThinkOptions): ThinkResult<Move> {
  const level = typeof options.level === 'string' ? botLevelById(options.level) : options.level;
  if (!level) throw new Error(`Unknown bot level: ${String(options.level)}`);
  const now = options.now ?? Date.now;
  let rng: Rng = { seed: (options.seed ?? now()) >>> 0 };
  const random = () => {
    const [f, next] = nextFloat(rng);
    rng = next;
    return f;
  };

  const moves = variant.legalMoves(view);
  if (moves.length === 0) throw new Error('The game is over: there is no move to choose');
  if (moves.length === 1) return { move: moves[0], score: 0, depth: 0, nodes: 0, reason: 'only-move', scores: [] };
  if (level.blunder > 0 && random() < level.blunder) {
    return { move: moves[Math.floor(random() * moves.length)], score: 0, depth: 0, nodes: 0, reason: 'random', scores: [] };
  }

  const me = variant.turn(view);
  const searcher = new Searcher(variant, me, now() + (options.timeMs ?? level.thinkMs), now);
  const sampled = variant.bot.search === 'sampled';
  if (sampled && !variant.bot.determinize) throw new Error(`${variant.meta.id}: a sampled search needs bot.determinize`);
  // The guesses at the hidden part stay the same for every depth, so depths can be compared.
  const worlds: State[] = sampled
    ? Array.from({ length: Math.max(1, level.samples) }, () => variant.bot.determinize!(view, me, { seed: (random() * 2 ** 32) >>> 0 }))
    : [view];
  const margin = sampled ? Math.max(SAMPLED_MARGIN, level.noise) : level.noise;

  let order = searcher.order(view, moves);
  let best: ScoredMove<Move>[] = [];
  let depth = 0;
  for (let d = 1; d <= level.maxDepth; d++) {
    // Depth 1 always finishes, so there is always a searched answer.
    searcher.canStop = d > 1;
    try {
      const totals = order.map(() => 0);
      for (const world of worlds) {
        // Every world has the same legal moves at the root: what's hidden never changes them.
        const scores = searcher.root(world, order, d, margin);
        scores.forEach((s, i) => (totals[i] += s));
      }
      best = order.map((move, i) => ({ move, score: totals[i] / worlds.length })).sort((a, b) => b.score - a.score);
      depth = d;
      order = best.map((s) => s.move);
    } catch (e) {
      if (e instanceof TimeUp) break;
      throw e;
    }
    // A forced win or loss found: looking deeper won't change the answer.
    if (Math.abs(best[0].score) >= MATE_BOUND) break;
    if (now() >= searcher.deadline) break;
  }

  const chosen = pick(best, level.noise, random);
  return { move: chosen.move, score: Math.round(chosen.score), depth, nodes: searcher.nodes, reason: 'search', scores: best };
}

/**
 * The move to play from scored root moves (best first): the best one, or with `noise`, any move
 * within `noise` centipawns of it, at random. Forced wins are always taken and forced losses
 * always avoided when there is a choice.
 */
function pick<Move>(scored: ScoredMove<Move>[], noise: number, random: () => number): ScoredMove<Move> {
  const top = scored[0];
  if (noise <= 0 || top.score >= MATE_BOUND) return top;
  const close = scored.filter((s) => s.score >= top.score - noise && s.score > -MATE_BOUND);
  return close.length > 0 ? close[Math.floor(random() * close.length)] : top;
}

class Searcher<State, Move> {
  nodes = 0;
  /** False while searching depth 1, which always finishes. */
  canStop = false;

  constructor(
    private readonly variant: Variant<State, Move>,
    private readonly me: Color,
    readonly deadline: number,
    private readonly now: () => number,
  ) {}

  /** Moves in the order the variant's `moveOrder` hint suggests, best-looking first. Stable for ties. */
  order(state: State, moves: Move[]): Move[] {
    const hint = this.variant.bot.moveOrder;
    if (!hint) return moves;
    return moves
      .map((m, i) => ({ m, i, s: hint(state, m) }))
      .sort((a, b) => b.s - a.s || a.i - b.i)
      .map((x) => x.m);
  }

  /**
   * Scores each root move (the bot is to act). Moves that can't come within `margin` of the best
   * get an upper bound instead of an exact score, which is all the choice needs.
   */
  root(state: State, moves: Move[], depth: number, margin: number): number[] {
    let best = -INF;
    return moves.map((m) => {
      const alpha = best === -INF ? -INF : best - margin - 1;
      const v = this.search(this.variant.applyMove(state, m), depth - 1, alpha, INF, 1, 0);
      if (v > best) best = v;
      return v;
    });
  }

  private tick() {
    this.nodes++;
    if (this.canStop && (this.nodes & 127) === 0 && this.now() >= this.deadline) throw new TimeUp();
  }

  /** Score of a finished game from the bot's side. Quicker wins and slower losses score higher. */
  private terminal(status: VariantStatus, state: State, ply: number): number {
    if (status.kind === 'won') return status.winner === this.me ? MATE - ply : -MATE + ply;
    if (status.kind === 'draw') return 0;
    // No legal move but the game "goes on" should not happen; judge the position instead.
    return this.variant.bot.evaluate(state, this.me);
  }

  /** Alpha-beta minimax ("fail-soft": the result may fall outside [alpha, beta] and is then a bound). */
  private search(state: State, depth: number, alpha: number, beta: number, ply: number, forced: number): number {
    this.tick();
    const moves = this.variant.legalMoves(state);
    if (moves.length === 0) return this.terminal(this.variant.status(state), state, ply);
    if (depth <= 0) return this.quiesce(state, moves, alpha, beta, ply, 0);

    const extend = moves.length === 1 && forced < MAX_FORCED_EXTENSIONS;
    const childDepth = extend ? depth : depth - 1;
    const childForced = extend ? forced + 1 : forced;
    const maximizing = this.variant.turn(state) === this.me;
    let best = maximizing ? -INF : INF;
    for (const m of this.order(state, moves)) {
      const v = this.search(this.variant.applyMove(state, m), childDepth, alpha, beta, ply + 1, childForced);
      if (maximizing) {
        if (v > best) best = v;
        if (v > alpha) alpha = v;
      } else {
        if (v < best) best = v;
        if (v < beta) beta = v;
      }
      if (alpha >= beta) break;
    }
    return best;
  }

  /**
   * Past the depth limit: the side to act may "stand pat" (take the position as it is) or play a
   * noisy move, so exchanges are played out before a position is judged. A lone forced move is
   * always followed (drawing a card), and when every move is noisy (picking a card) standing pat
   * isn't an option.
   */
  private quiesce(state: State, moves: Move[], alpha: number, beta: number, ply: number, q: number): number {
    if (q >= MAX_QUIESCENCE) return this.variant.bot.evaluate(state, this.me);
    if (moves.length === 1) {
      const next = this.variant.applyMove(state, moves[0]);
      return this.leaf(next, alpha, beta, ply + 1, q + 1);
    }
    const isNoisy = this.variant.bot.isNoisy;
    const noisy = isNoisy ? moves.filter((m) => isNoisy(state, m)) : [];
    const maximizing = this.variant.turn(state) === this.me;
    let best: number;
    if (noisy.length < moves.length) {
      best = this.variant.bot.evaluate(state, this.me);
      if (maximizing ? best >= beta : best <= alpha) return best;
      if (maximizing) alpha = Math.max(alpha, best);
      else beta = Math.min(beta, best);
    } else {
      best = maximizing ? -INF : INF;
    }
    for (const m of this.order(state, noisy)) {
      const v = this.leaf(this.variant.applyMove(state, m), alpha, beta, ply + 1, q + 1);
      if (maximizing) {
        if (v > best) best = v;
        if (v > alpha) alpha = v;
      } else {
        if (v < best) best = v;
        if (v < beta) beta = v;
      }
      if (alpha >= beta) break;
    }
    return best;
  }

  /** One step of quiescence: a finished game is scored, otherwise keep going. */
  private leaf(state: State, alpha: number, beta: number, ply: number, q: number): number {
    this.tick();
    const moves = this.variant.legalMoves(state);
    if (moves.length === 0) return this.terminal(this.variant.status(state), state, ply);
    return this.quiesce(state, moves, alpha, beta, ply, q);
  }
}

/** Before this many actions (both players together) the bot turns down draws: the game has barely started. */
export const EARLY_DRAW_ACTIONS = 20;

/**
 * Should the bot accept a draw offer? Yes when it is behind (by its own static evaluation), or
 * when the position is about level and the game is past the opening. A draw offer in a position
 * the bot thinks it is winning, or in the first few moves, is turned down.
 */
export function acceptsDraw(variant: AnyVariant, view: unknown, botPlayer: Color, actionsPlayed: number): boolean {
  if (variant.status(view).kind !== 'playing') return false;
  const score = variant.bot.evaluate(view, botPlayer);
  if (score <= -100) return true;
  return actionsPlayed >= EARLY_DRAW_ACTIONS && score < 50;
}
