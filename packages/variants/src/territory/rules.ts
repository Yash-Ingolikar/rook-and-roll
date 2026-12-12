/**
 * Territory Chess rules.
 *
 * Normal chess moves. Every square a piece lands on that nobody owns becomes its player's for the
 * rest of the game. Win by checkmate or by owning 33 squares. After 50 moves each, more squares
 * wins, then more material; otherwise it is a draw. Stalemate is a draw. There are no other
 * automatic draws (no repetition, no 50-move rule, no too-few-pieces draw).
 */
import {
  applyChessMove,
  fileOf,
  inCheck,
  legalChessMoves,
  opposite,
  rankOf,
  sqAt,
  STANDARD_RULES,
  type ChessMove,
  type ChessState,
  type Color,
  type Kind,
  type Square,
} from '@rook-and-roll/engine';

/** Squares needed to win at once: more than half the board, so the other player can't catch up. */
export const WIN_SQUARES = 33;
/** Moves each player gets. The game ends after both have made this many. */
export const MOVE_LIMIT = 50;
/** Material count for the tie-break at the move limit. */
export const MATERIAL: Record<Kind, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

export interface TerritoryState extends ChessState {
  /** Owner of each square (index = square), or null while nobody owns it. */
  owner: (Color | null)[];
  /** Moves played so far by both players together. The limit is reached at 2 × MOVE_LIMIT. */
  ply: number;
}

export interface Score {
  w: number;
  b: number;
  free: number;
}

export type TerritoryStatus =
  | { kind: 'playing'; check: boolean }
  | { kind: 'checkmate'; winner: Color }
  | { kind: 'squares'; winner: Color }
  | { kind: 'limit-squares'; winner: Color }
  | { kind: 'limit-material'; winner: Color }
  | { kind: 'limit-draw' }
  | { kind: 'stalemate' };

export function score(state: TerritoryState): Score {
  let w = 0;
  let b = 0;
  for (const o of state.owner) {
    if (o === 'w') w++;
    else if (o === 'b') b++;
  }
  return { w, b, free: 64 - w - b };
}

export function material(state: ChessState, color: Color): number {
  let n = 0;
  for (const p of state.board) if (p && p.color === color) n += MATERIAL[p.kind];
  return n;
}

/** Moves the side to move still has, counting the one it is about to play. */
export function movesLeft(state: TerritoryState, color: Color = state.turn): number {
  // White plays plies 0, 2, 4...; Black plays 1, 3, 5...
  const played = color === 'w' ? Math.ceil(state.ply / 2) : Math.floor(state.ply / 2);
  return MOVE_LIMIT - played;
}

/** The squares a move claims: where the piece lands, plus the Rook's square when castling. */
export function landingSquares(m: ChessMove): Square[] {
  const landing = m.hitAndRun ? m.from : m.to;
  if (m.type !== 'castle') return [landing];
  const rank = rankOf(m.to);
  const rookTo = sqAt(fileOf(m.to) === 6 ? 5 : 3, rank);
  return [landing, rookTo];
}

export function setupTerritory(chess: ChessState): TerritoryState {
  return { ...chess, owner: new Array(64).fill(null), ply: 0 };
}

export function applyTerritoryMove(state: TerritoryState, m: ChessMove): TerritoryState {
  const next = applyChessMove(state, m, STANDARD_RULES);
  const owner = state.owner.slice();
  for (const s of landingSquares(m)) if (owner[s] === null) owner[s] = m.color;
  return { ...next, owner, ply: state.ply + 1 };
}

export function territoryStatus(state: TerritoryState): TerritoryStatus {
  const check = inCheck(state, state.turn, STANDARD_RULES);
  const hasMove = legalChessMoves(state, STANDARD_RULES).length > 0;
  // 1. Checkmate wins at once, whatever the score.
  if (!hasMove && check) return { kind: 'checkmate', winner: opposite(state.turn) };
  // 2. 33 squares wins at once.
  const sc = score(state);
  if (sc.w >= WIN_SQUARES) return { kind: 'squares', winner: 'w' };
  if (sc.b >= WIN_SQUARES) return { kind: 'squares', winner: 'b' };
  // 3. The move limit: more squares, then more material, else a draw.
  if (state.ply >= 2 * MOVE_LIMIT) {
    if (sc.w !== sc.b) return { kind: 'limit-squares', winner: sc.w > sc.b ? 'w' : 'b' };
    const mw = material(state, 'w');
    const mb = material(state, 'b');
    if (mw !== mb) return { kind: 'limit-material', winner: mw > mb ? 'w' : 'b' };
    return { kind: 'limit-draw' };
  }
  // 4. Stalemate is a draw.
  if (!hasMove) return { kind: 'stalemate' };
  return { kind: 'playing', check };
}
