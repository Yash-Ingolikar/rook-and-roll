/** Messages between the page and the bot's Web Worker (bot.worker.ts). Plain JSON both ways. */
import type { BotLevelId } from '@rook-and-roll/bot';

export interface ThinkRequest {
  /** Matches the answer to the question. */
  id: number;
  variantId: string;
  /** What the bot may see: `variant.viewFor(state, botSeat)`, never the full state. */
  view: unknown;
  level: BotLevelId;
  timeMs: number;
  seed: number;
}

export type ThinkAnswer =
  | { id: number; ok: true; move: unknown; reason: 'only-move' | 'search' | 'random'; depth: number; nodes: number }
  | { id: number; ok: false; error: string };
