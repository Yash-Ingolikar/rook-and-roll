import {
  chessStatus,
  fromFen,
  legalChessMoves,
  applyChessMove,
  squareName,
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

const LETTER: Record<Kind, string> = { p: '', n: 'N', b: 'B', r: 'R', q: 'Q', k: 'K' };

/** Compact move text, e.g. "Nf3", "Bxe5↩" (hit and run), "Nd4~f6" (power), "Nd4~xf6" (power capture). */
export function moveText(m: ChessMove): string {
  if (m.type === 'castle') return m.to % 8 === 6 ? 'O-O' : 'O-O-O';
  const from = squareName(m.from);
  const to = squareName(m.to);
  const piece = LETTER[m.piece];
  let s: string;
  if (m.type === 'power') s = `${piece}${from}~${m.captured ? 'x' : ''}${to}`;
  else if (m.type === 'capture' || m.type === 'enpassant') s = `${piece || from[0]}x${to}`;
  else s = `${piece}${to}`;
  if (m.hitAndRun) s += '↩';
  if (m.promotion) s += `=${LETTER[m.promotion]}`;
  return s;
}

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

export const evolution: Variant<EvolutionState, EvolutionMove> = {
  meta: {
    id: 'evolution',
    name: 'Evolution Chess',
    tagline: 'Every capture levels a piece up and unlocks a new move.',
    description:
      'Chess where pieces grow stronger. A piece that captures reaches Level 2, and a second capture makes it Maxed. ' +
      'Each level adds a new way to move, but new moves never give check, so checkmate works just like chess.',
    availability: 'playable',
    hiddenInformation: false,
  },
  setup: () => fromFen(START_FEN),
  turn: (state) => state.turn,
  legalMoves: (state) => (status(state).kind === 'playing' ? legalChessMoves(state, EVOLUTION_RULES) : []),
  applyMove: (state, move) => applyChessMove(state, move, EVOLUTION_RULES),
  status,
  viewFor: (state) => state,
  moveText,
  sameMove: (a, b) => a.from === b.from && a.to === b.to && a.promotion === b.promotion && !!a.hitAndRun === !!b.hitAndRun,
  bot: { evaluate, search: 'minimax' },
};
