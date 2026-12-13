/**
 * How the bot judges Territory Chess positions (see docs/bot.md).
 *
 * Squares are worth about half a pawn each, with a push as a player nears the 33 that win, plus
 * material and (at half weight) the usual piece placement. Moves that claim a free square are
 * searched right after captures.
 */
import {
  chessEval,
  chessMoveOrder,
  isNoisyChessMove,
  opposite,
  type BotHints,
  type ChessMove,
} from '@rook-and-roll/engine';
import { landingSquares, score, WIN_SQUARES, type TerritoryState } from './rules';

/** One owned square, in centipawns. */
export const SQUARE_VALUE = 50;

function evaluate(state: TerritoryState, player: 'w' | 'b'): number {
  const sc = score(state);
  const mine = sc[player];
  const theirs = sc[opposite(player)];
  const squares = (mine - theirs) * SQUARE_VALUE;
  // Every square past 24 matters more and more as the 33 that win come into reach.
  const near = WIN_SQUARES - 9;
  const race = (Math.max(0, mine - near) ** 2 - Math.max(0, theirs - near) ** 2) * 20;
  return squares + race + chessEval(state.board, player, { placement: 0.5 });
}

export const territoryBot: BotHints<TerritoryState, ChessMove> = {
  evaluate,
  search: 'minimax',
  moveOrder: (state, m) => {
    let claims = 0;
    for (const s of landingSquares(m)) if (state.owner[s] === null) claims++;
    return chessMoveOrder(m) + claims * 200;
  },
  isNoisy: (_state, m) => isNoisyChessMove(m),
};
