/**
 * @rook-and-roll/bot
 *
 * The computer opponent for every variant. `chooseMove(variant, view, { level })` returns a move;
 * the website runs it in a Web Worker so the page never freezes while the bot thinks.
 *
 * - search.ts: the search (alpha-beta minimax, iterative deepening, quiescence, sampling for
 *   hidden cards) and `acceptsDraw`.
 * - levels.ts: the difficulty levels and how long to think with a clock.
 *
 * What makes the bot good at a particular variant lives with that variant, in its `bot` hints
 * (see BotHints in packages/engine/src/variant.ts and docs/bot.md).
 */
export * from './levels';
export * from './search';
