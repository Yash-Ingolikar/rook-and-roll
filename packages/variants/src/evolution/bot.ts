/**
 * How the bot judges Evolution Chess positions (see docs/bot.md).
 *
 * Normal chess material and placement, with each level worth more: a Level 2 piece has a new way
 * to move and attack, and a Maxed piece two. Captures are searched first, and a capture also
 * levels the capturing piece up, so it counts for a little extra.
 */
import { chessEval, chessMoveOrder, isNoisyChessMove, PIECE_VALUE, type BotHints, type ChessMove, type ChessState, type Piece } from '@rook-and-roll/engine';

/** What each level multiplies a piece's value by (index = level). Kings are worth 0 at any level. */
export const LEVEL_FACTOR = [0, 1, 1.15, 1.3];

const value = (p: Piece) => PIECE_VALUE[p.kind] * LEVEL_FACTOR[p.level];

export const evolutionBot: BotHints<ChessState, ChessMove> = {
  evaluate: (state, player) => chessEval(state.board, player, { value }),
  search: 'minimax',
  // A capture also levels the capturer up: worth ~15% of the capturer on top of the usual order.
  moveOrder: (_state, m) => chessMoveOrder(m) + (m.captured && m.level < 3 ? PIECE_VALUE[m.piece] * 0.15 : 0),
  isNoisy: (_state, m) => isNoisyChessMove(m),
};
