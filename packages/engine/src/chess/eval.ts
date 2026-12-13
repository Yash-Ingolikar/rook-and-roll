/**
 * Shared building blocks for bot evaluations of chess-based variants.
 *
 * A variant's `bot.evaluate` usually starts from `chessEval` (material plus where the pieces
 * stand) and adds what its own rules make valuable: levels in Evolution Chess, owned squares in
 * Territory Chess. `chessMoveOrder` and `isNoisyChessMove` are ready-made `moveOrder` and
 * `isNoisy` hints. See docs/bot.md.
 */
import { fileOf, rankOf } from './board';
import type { Board, ChessMove, Color, Kind, Piece, Square } from './types';

/** Usual piece values in centipawns. The King has no material value: it can never be captured. */
export const PIECE_VALUE: Record<Kind, number> = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };

/**
 * Piece-square tables: a small bonus or penalty for each square, from White's side, rank 8 first
 * (so the tables read like a board diagram). Classic values from the Chess Programming Wiki
 * ("Simplified Evaluation Function"): knights and bishops like the centre, pawns like to advance,
 * Rooks like the 7th rank and open files, the King likes to stay castled until the endgame.
 */
// prettier-ignore
const PST: Record<Kind, number[]> = {
  p: [
     0,  0,  0,  0,  0,  0,  0,  0,
    50, 50, 50, 50, 50, 50, 50, 50,
    10, 10, 20, 30, 30, 20, 10, 10,
     5,  5, 10, 25, 25, 10,  5,  5,
     0,  0,  0, 20, 20,  0,  0,  0,
     5, -5,-10,  0,  0,-10, -5,  5,
     5, 10, 10,-20,-20, 10, 10,  5,
     0,  0,  0,  0,  0,  0,  0,  0,
  ],
  n: [
    -50,-40,-30,-30,-30,-30,-40,-50,
    -40,-20,  0,  0,  0,  0,-20,-40,
    -30,  0, 10, 15, 15, 10,  0,-30,
    -30,  5, 15, 20, 20, 15,  5,-30,
    -30,  0, 15, 20, 20, 15,  0,-30,
    -30,  5, 10, 15, 15, 10,  5,-30,
    -40,-20,  0,  5,  5,  0,-20,-40,
    -50,-40,-30,-30,-30,-30,-40,-50,
  ],
  b: [
    -20,-10,-10,-10,-10,-10,-10,-20,
    -10,  0,  0,  0,  0,  0,  0,-10,
    -10,  0,  5, 10, 10,  5,  0,-10,
    -10,  5,  5, 10, 10,  5,  5,-10,
    -10,  0, 10, 10, 10, 10,  0,-10,
    -10, 10, 10, 10, 10, 10, 10,-10,
    -10,  5,  0,  0,  0,  0,  5,-10,
    -20,-10,-10,-10,-10,-10,-10,-20,
  ],
  r: [
     0,  0,  0,  0,  0,  0,  0,  0,
     5, 10, 10, 10, 10, 10, 10,  5,
    -5,  0,  0,  0,  0,  0,  0, -5,
    -5,  0,  0,  0,  0,  0,  0, -5,
    -5,  0,  0,  0,  0,  0,  0, -5,
    -5,  0,  0,  0,  0,  0,  0, -5,
    -5,  0,  0,  0,  0,  0,  0, -5,
     0,  0,  0,  5,  5,  0,  0,  0,
  ],
  q: [
    -20,-10,-10, -5, -5,-10,-10,-20,
    -10,  0,  0,  0,  0,  0,  0,-10,
    -10,  0,  5,  5,  5,  5,  0,-10,
     -5,  0,  5,  5,  5,  5,  0, -5,
      0,  0,  5,  5,  5,  5,  0, -5,
    -10,  5,  5,  5,  5,  5,  0,-10,
    -10,  0,  5,  0,  0,  0,  0,-10,
    -20,-10,-10, -5, -5,-10,-10,-20,
  ],
  k: [
    -30,-40,-40,-50,-50,-40,-40,-30,
    -30,-40,-40,-50,-50,-40,-40,-30,
    -30,-40,-40,-50,-50,-40,-40,-30,
    -30,-40,-40,-50,-50,-40,-40,-30,
    -20,-30,-30,-40,-40,-30,-30,-20,
    -10,-20,-20,-20,-20,-20,-20,-10,
     20, 20,  0,  0,  0,  0, 20, 20,
     20, 30, 10,  0,  0, 10, 30, 20,
  ],
};

/** In the endgame the King should walk to the centre instead of hiding. */
// prettier-ignore
const KING_ENDGAME = [
  -50,-40,-30,-20,-20,-30,-40,-50,
  -30,-20,-10,  0,  0,-10,-20,-30,
  -30,-10, 20, 30, 30, 20,-10,-30,
  -30,-10, 30, 40, 40, 30,-10,-30,
  -30,-10, 30, 40, 40, 30,-10,-30,
  -30,-10, 20, 30, 30, 20,-10,-30,
  -30,-30,  0,  0,  0,  0,-30,-30,
  -50,-30,-30,-30,-30,-30,-30,-50,
];

/** The table index for `square` seen from `color`'s side (the tables are written for White, rank 8 first). */
const tableIndex = (square: Square, color: Color) => (color === 'w' ? (7 - rankOf(square)) * 8 + fileOf(square) : rankOf(square) * 8 + fileOf(square));

/** True when both sides have little left besides pawns: no Queens, or a Queen and at most one minor piece. */
export function isEndgame(board: Board): boolean {
  let queens = 0;
  let minors = 0;
  let rooks = 0;
  for (const p of board) {
    if (!p) continue;
    if (p.kind === 'q') queens++;
    else if (p.kind === 'r') rooks++;
    else if (p.kind === 'n' || p.kind === 'b') minors++;
  }
  return queens === 0 ? rooks + minors <= 4 : rooks === 0 && minors <= 2;
}

/** The square bonus for `piece` standing on `square`. */
export function squareBonus(piece: Piece, square: Square, endgame: boolean): number {
  const i = tableIndex(square, piece.color);
  return piece.kind === 'k' && endgame ? KING_ENDGAME[i] : PST[piece.kind][i];
}

export interface ChessEvalOptions {
  /** A piece's worth in centipawns. Defaults to `PIECE_VALUE[piece.kind]`. */
  value?(piece: Piece): number;
  /** How much the square bonuses count, 1 by default. Variants that care less about classic placement lower it. */
  placement?: number;
}

/**
 * Material plus piece placement, from `color`'s point of view (positive is good for `color`).
 * `color` is an army here: variants that swap armies (UNO Chess) pass the army the player moves.
 */
export function chessEval(board: Board, color: Color, options: ChessEvalOptions = {}): number {
  const value = options.value ?? ((p: Piece) => PIECE_VALUE[p.kind]);
  const placement = options.placement ?? 1;
  const endgame = isEndgame(board);
  let score = 0;
  for (let s = 0; s < 64; s++) {
    const p = board[s];
    if (!p) continue;
    const v = value(p) + placement * squareBonus(p, s, endgame);
    score += p.color === color ? v : -v;
  }
  return Math.round(score);
}

/**
 * A `moveOrder` hint for chess moves: captures first, most valuable victim by the cheapest
 * attacker first ("MVV-LVA"), then promotions, then everything else.
 */
export function chessMoveOrder(m: ChessMove): number {
  let score = 0;
  if (m.captured) score += 10 * PIECE_VALUE[m.captured] - PIECE_VALUE[m.piece] / 10 + 1000;
  if (m.type === 'enpassant') score += 1000 + 10 * PIECE_VALUE.p;
  if (m.promotion) score += 800 + PIECE_VALUE[m.promotion];
  if (m.type === 'castle') score += 50;
  return score;
}

/** An `isNoisy` hint for chess moves: captures and promotions. */
export function isNoisyChessMove(m: ChessMove): boolean {
  return !!m.captured || m.type === 'enpassant' || !!m.promotion;
}
