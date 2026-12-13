/**
 * Difficulty levels. Every level uses the same search; weaker levels look fewer moves ahead, think
 * for less time and sometimes play a move that only looks fine (see `noise` and `blunder`).
 *
 * The numbers are the same for every variant, because every variant's evaluation is in
 * centipawns (a pawn is about 100).
 */

export type BotLevelId = 'easy' | 'medium' | 'hard' | 'expert';

export interface BotLevel {
  id: BotLevelId;
  /** Shown in the Play dialog and next to the bot's name. */
  name: string;
  /** One line for the Play dialog. */
  blurb: string;
  /** Deepest search, in moves (plies). Forced moves, like drawing a card, don't count. */
  maxDepth: number;
  /** Longest think per move without a clock, in milliseconds. A clock can make it shorter. */
  thinkMs: number;
  /**
   * How far a move's score may be off the best and still get picked, in centipawns. The bot picks
   * at random among the moves within this margin, so it plays different games and makes small
   * mistakes. 0 always plays the best move it found.
   */
  noise: number;
  /** Chance (0 to 1) of playing a random legal move instead of thinking. Only the easiest level. */
  blunder: number;
  /** Hidden-card games only: how many guesses at the hidden cards to average over. */
  samples: number;
}

export const BOT_LEVELS: BotLevel[] = [
  {
    id: 'easy',
    name: 'Easy',
    blurb: 'Grabs what it can see. Good for learning the rules.',
    maxDepth: 1,
    thinkMs: 300,
    noise: 150,
    blunder: 0.15,
    samples: 2,
  },
  {
    id: 'medium',
    name: 'Medium',
    blurb: 'Looks a move ahead and sometimes slips up.',
    maxDepth: 2,
    thinkMs: 600,
    noise: 50,
    blunder: 0,
    samples: 4,
  },
  {
    id: 'hard',
    name: 'Hard',
    blurb: 'Plans a few moves ahead and punishes mistakes.',
    maxDepth: 4,
    thinkMs: 1500,
    noise: 12,
    blunder: 0,
    samples: 6,
  },
  {
    id: 'expert',
    name: 'Expert',
    blurb: 'Thinks as long as it can. Plays its best move every time.',
    maxDepth: 12,
    thinkMs: 3000,
    noise: 0,
    blunder: 0,
    samples: 8,
  },
];

export const DEFAULT_BOT_LEVEL: BotLevelId = 'medium';

/** The level with this id, or undefined. */
export function botLevelById(id: string | null | undefined): BotLevel | undefined {
  return BOT_LEVELS.find((l) => l.id === id);
}

/**
 * How long the bot may think for one move, given its level and (in a timed game) its clock.
 * With a clock it spends about a 30th of what's left plus most of the increment, so it never
 * runs out of time in a normal game, and never less than a tenth of a second.
 */
export function thinkTime(level: BotLevel, clock?: { leftMs: number; incrementMs: number }): number {
  if (!clock) return level.thinkMs;
  const share = clock.leftMs / 30 + clock.incrementMs * 0.8;
  // Never plan to use more than a fifth of what's left.
  const budget = Math.min(level.thinkMs, share, clock.leftMs / 5);
  return Math.max(100, Math.floor(budget));
}
