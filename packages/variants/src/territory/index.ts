import {
  chessMoveText,
  fromFen,
  legalChessMoves,
  opposite,
  sameChessMove,
  START_FEN,
  STANDARD_RULES,
  type ChessMove,
  type Color,
  type Variant,
  type VariantStatus,
} from '@rook-and-roll/engine';
import { applyTerritoryMove, material, score, setupTerritory, territoryStatus, WIN_SQUARES, type TerritoryState } from './rules';

export * from './rules';
export * from './rulebook';

export type TerritoryMove = ChessMove;

function status(state: TerritoryState): VariantStatus {
  const s = territoryStatus(state);
  switch (s.kind) {
    case 'playing':
      return { kind: 'playing', check: s.check };
    case 'checkmate':
      return { kind: 'won', winner: s.winner, reason: 'checkmate' };
    case 'squares':
      return { kind: 'won', winner: s.winner, reason: `capturing ${WIN_SQUARES} squares` };
    case 'limit-squares':
      return { kind: 'won', winner: s.winner, reason: 'more squares at the move limit' };
    case 'limit-material':
      return { kind: 'won', winner: s.winner, reason: 'more material at the move limit' };
    case 'limit-draw':
      return { kind: 'draw', reason: 'equal squares and material at the move limit' };
    case 'stalemate':
      return { kind: 'draw', reason: 'stalemate' };
  }
}

/** Squares are worth about half a pawn each, plus material, plus a push towards 33. */
function evaluate(state: TerritoryState, player: Color): number {
  const sc = score(state);
  const mine = sc[player];
  const theirs = sc[opposite(player)];
  const squares = (mine - theirs) * 50;
  const race = (Math.max(0, mine - 24) ** 2 - Math.max(0, theirs - 24) ** 2) * 20;
  const mat = (material(state, player) - material(state, opposite(player))) * 100;
  return squares + race + mat;
}

export const territory: Variant<TerritoryState, TerritoryMove> = {
  meta: {
    id: 'territory',
    name: 'Territory Chess',
    tagline: 'Every square you land on is yours. First to 33 squares, or checkmate, wins.',
    description:
      'Land on a square to claim it for good. Claim 33 of the 64 squares, or checkmate, to win. ' +
      'After 50 moves each, whoever owns more squares wins.',
    availability: 'playable',
    hiddenInformation: false,
  },
  setup: () => setupTerritory(fromFen(START_FEN)),
  turn: (state) => state.turn,
  legalMoves: (state) => (status(state).kind === 'playing' ? legalChessMoves(state, STANDARD_RULES) : []),
  applyMove: applyTerritoryMove,
  status,
  // Running out of time always loses in Territory Chess: squares can be claimed by a lone King.
  timeout: (state) => ({ kind: 'won', winner: opposite(state.turn), reason: 'timeout' }),
  viewFor: (state) => state,
  moveText: chessMoveText,
  sameMove: sameChessMove,
  bot: { evaluate, search: 'minimax' },
};
