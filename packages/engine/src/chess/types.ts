import type { Color } from '../variant';

export type { Color };
export type Kind = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';

/** 1 = Level 1, 2 = Level 2, 3 = Maxed. Variants without levels keep every piece at 1. */
export type Level = 1 | 2 | 3;

/** A square index 0..63. index = rank * 8 + file, where rank 0 is White's back rank and file 0 is the a-file. */
export type Square = number;

export interface Piece {
  /** Stable id, kept through promotion, so the UI can animate the same piece. */
  id: string;
  color: Color;
  kind: Kind;
  level: Level;
  /** Captures made by this piece since it entered the board in its current form. */
  captures: number;
}

export type Board = (Piece | null)[];

export interface CastlingRights {
  wk: boolean;
  wq: boolean;
  bk: boolean;
  bq: boolean;
}

/** The chess part of a game state. Variants extend it with their own fields. */
export interface ChessState {
  board: Board;
  turn: Color;
  castling: CastlingRights;
  /** Square a pawn can capture onto en passant, or null. */
  ep: Square | null;
  /** Half-moves since the last capture or pawn move, for the 50-move rule. */
  halfmove: number;
  fullmove: number;
  /** Position keys since the last irreversible move, for threefold repetition. */
  keys: string[];
}

/** 'power' is a move only a levelled-up piece can make. Its `power` field says which. */
export type MoveType = 'move' | 'capture' | 'power' | 'castle' | 'enpassant';

export interface ChessMove {
  from: Square;
  /** Target square: where the piece goes, or the square it captures on. */
  to: Square;
  type: MoveType;
  color: Color;
  piece: Kind;
  level: Level;
  /** For power moves: which power, e.g. "leap". Defined by the variant. */
  power?: string;
  /** Capture on `to`, then return to `from` in the same move (Evolution Chess, Maxed bishop). */
  hitAndRun?: boolean;
  promotion?: Exclude<Kind, 'p' | 'k'>;
  /** Kind of the piece captured, if any. A power move that captures has this set too. */
  captured?: Kind;
  capturedLevel?: Level;
  /** A pawn's normal two-square first move (the only move that allows en passant). */
  double?: boolean;
}

export type ChessStatus =
  | { kind: 'playing'; check: boolean }
  | { kind: 'checkmate'; winner: Color }
  | { kind: 'stalemate' }
  | { kind: 'repetition' }
  | { kind: 'fifty-move' }
  | { kind: 'insufficient' };
