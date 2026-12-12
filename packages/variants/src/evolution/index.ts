import {
  chessMoveText,
  chessStatus,
  fromFen,
  opposite,
  sameChessMove,
  tooFewToMate,
  legalChessMoves,
  applyChessMove,
  START_FEN,
  type ChessMove,
  type ChessState,
  type Color,
  type Kind,
  type Variant,
  type VariantStatus,
} from '@rook-and-roll/engine';
import { EVOLUTION_RULES } from './rules';

export * from './rules';
export * from './rulebook';

export type EvolutionState = ChessState;
export type EvolutionMove = ChessMove;

/** Compact move text, e.g. "Nf3", "Bxe5↩" (hit and run), "Nd4~f6" (power), "Nd4~xf6" (power capture). */
export const moveText = chessMoveText;

const VALUE: Record<Kind, number> = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
/** Each level adds about 15% to a piece's value, since it gains a move. */
const LEVEL_BONUS = [0, 1, 1.15, 1.3];

function evaluate(state: EvolutionState, player: Color): number {
  let score = 0;
  for (const p of state.board) {
    if (!p) continue;
    const v = VALUE[p.kind] * LEVEL_BONUS[p.level];
    score += p.color === player ? v : -v;
  }
  return Math.round(score);
}

function status(state: EvolutionState): VariantStatus {
  const s = chessStatus(state, EVOLUTION_RULES);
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
function timeout(state: EvolutionState): VariantStatus {
  const opponent = opposite(state.turn);
  return tooFewToMate(state.board, opponent)
    ? { kind: 'draw', reason: 'timeout vs too few pieces' }
    : { kind: 'won', winner: opponent, reason: 'timeout' };
}

export const evolution: Variant<EvolutionState, EvolutionMove> = {
  meta: {
    id: 'evolution',
    name: 'Evolution Chess',
    tagline: 'Every capture levels a piece up and unlocks a new move.',
    description:
      'Chess where pieces grow stronger. A piece that captures reaches Level 2, and a second capture makes it Maxed. ' +
      'Each level adds a new way to move and attack, and checkmate still wins.',
    availability: 'playable',
    hiddenInformation: false,
  },
  setup: () => fromFen(START_FEN),
  turn: (state) => state.turn,
  legalMoves: (state) => (status(state).kind === 'playing' ? legalChessMoves(state, EVOLUTION_RULES) : []),
  applyMove: (state, move) => applyChessMove(state, move, EVOLUTION_RULES),
  status,
  timeout,
  viewFor: (state) => state,
  moveText,
  sameMove: sameChessMove,
  bot: { evaluate, search: 'minimax' },
};
