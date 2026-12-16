/**
 * 3D Chess: normal chess. Everything special about it is in the website's 3D board and piece sets.
 */
import {
  applyChessMove,
  chessEval,
  chessMoveOrder,
  chessMoveText,
  chessStatus,
  fromFen,
  isNoisyChessMove,
  legalChessMoves,
  opposite,
  sameChessMove,
  START_FEN,
  STANDARD_RULES,
  tooFewToMate,
  type BotHints,
  type ChessMove,
  type ChessState,
  type Variant,
  type VariantStatus,
} from '@rook-and-roll/engine';

export * from './rulebook';

export type Chess3DState = ChessState;
export type Chess3DMove = ChessMove;

function status(state: ChessState): VariantStatus {
  const s = chessStatus(state, STANDARD_RULES);
  switch (s.kind) {
    case 'playing':
      return { kind: 'playing', check: s.check };
    case 'checkmate':
      return { kind: 'won', winner: s.winner, reason: 'checkmate' };
    case 'fifty-move':
      return { kind: 'draw', reason: '50-move rule' };
    case 'insufficient':
      return { kind: 'draw', reason: 'insufficient material' };
    default:
      return { kind: 'draw', reason: s.kind };
  }
}

/** Running out of time loses, unless the opponent has too few pieces to ever mate: then it is a draw. */
function timeout(state: ChessState): VariantStatus {
  const opponent = opposite(state.turn);
  return tooFewToMate(state.board, opponent)
    ? { kind: 'draw', reason: 'timeout vs too few pieces' }
    : { kind: 'won', winner: opponent, reason: 'timeout' };
}

export const chess3dBot: BotHints<ChessState, ChessMove> = {
  evaluate: (state, player) => chessEval(state.board, player),
  search: 'minimax',
  moveOrder: (_state, m) => chessMoveOrder(m),
  isNoisy: (_state, m) => isNoisyChessMove(m),
};

export const chess3d: Variant<Chess3DState, Chess3DMove> = {
  meta: {
    id: 'chess3d',
    name: '3D Chess',
    tagline: 'Normal chess, fought by armoured warriors on a castle battlefield. Every capture is a battle.',
    description:
      'The rules are plain chess. The pieces are 3D warriors: swordsmen, archers, cannons, horsemen, a queen and a king, ' +
      'and every capture plays out as a little fight.',
    availability: 'playable',
    hiddenInformation: false,
  },
  setup: () => fromFen(START_FEN),
  turn: (state) => state.turn,
  legalMoves: (state) => (status(state).kind === 'playing' ? legalChessMoves(state, STANDARD_RULES) : []),
  applyMove: (state, move) => applyChessMove(state, move, STANDARD_RULES),
  status,
  timeout,
  viewFor: (state) => state,
  moveText: chessMoveText,
  sameMove: sameChessMove,
  bot: chess3dBot,
};
