import { fileOf, findKing, levelFor, opposite, positionKey, rankOf, sqAt, step } from './board';
import type { Board, ChessMove, ChessState, ChessStatus, Color, Piece, Square } from './types';

/**
 * Standard chess move generation, with hooks so a variant can add or restrict moves without
 * copying this file. A variant passes its `ChessRules` to every function here.
 */
export interface ChessRules {
  /**
   * Extra moves for the piece on `from` (for example, Evolution Chess powers). `standard` holds the
   * normal chess moves already generated for that piece. Return only the new moves.
   */
  extraMoves?(state: ChessState, from: Square, piece: Piece, standard: readonly ChessMove[]): ChessMove[];
  /** May this pawn make the two-square first move from its start rank? Default: yes. */
  canDoubleStep?(piece: Piece): boolean;
  /** The moving piece after it captures. Default: its capture count goes up by one, nothing else changes. */
  afterCapture?(piece: Piece): Piece;
  /**
   * Extra legality test, run after the "own King is not left in check" test.
   * `after` is the position once the move is played.
   */
  isAllowed?(before: ChessState, after: ChessState, move: ChessMove): boolean;
  /**
   * Extra attack patterns: does any piece of `by` attack `target` in a way normal chess doesn't
   * know about (for example, Evolution Chess powers that can capture)? Used for check, checkmate,
   * King moves and castling. Must not call `isAttacked` with the same rules (that would recurse).
   */
  extraAttacks?(board: Board, target: Square, by: Color): boolean;
  /** The pieces behind `extraAttacks`, for showing players who gives check. */
  extraAttackers?(board: Board, target: Square, by: Color): Attacker[];
  /**
   * Does this move reset the 50-move count and the repetition history? Default: any capture or
   * pawn move. (Evolution Chess: a Maxed pawn can step back, so its non-capturing moves don't.)
   */
  isIrreversible?(mover: Piece, move: ChessMove): boolean;
}

/** A piece attacking a square: where it stands, and the power it attacks with (none for a normal chess attack). */
export interface Attacker {
  square: Square;
  power?: string;
}

/** Plain chess. */
export const STANDARD_RULES: ChessRules = {};

export const ORTHO: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
export const DIAG: [number, number][] = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
export const ALL_DIRS = [...ORTHO, ...DIAG];
export const KNIGHT: [number, number][] = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
const PROMOTIONS = ['q', 'r', 'b', 'n'] as const;

/**
 * Is `target` attacked by `by`? Normal chess capture patterns, plus the variant's `extraAttacks`.
 */
export function isAttacked(board: Board, target: Square, by: Color, rules: ChessRules = STANDARD_RULES): boolean {
  return standardAttack(board, target, by) || !!rules.extraAttacks?.(board, target, by);
}

/** Squares a knight (or King) on each square reaches, worked out once. */
const KNIGHT_FROM: Square[][] = [];
const KING_FROM: Square[][] = [];
/** For each square, the squares along each line out of it (ORTHO lines first, then DIAG), nearest first. */
const RAYS: Square[][][] = [];
for (let sq = 0; sq < 64; sq++) {
  KNIGHT_FROM.push(KNIGHT.map(([df, dr]) => step(sq, df, dr)).filter((t): t is Square => t !== null));
  KING_FROM.push(ALL_DIRS.map(([df, dr]) => step(sq, df, dr)).filter((t): t is Square => t !== null));
  RAYS.push(
    [...ORTHO, ...DIAG].map(([df, dr]) => {
      const ray: Square[] = [];
      for (let t = step(sq, df, dr); t !== null; t = step(t, df, dr)) ray.push(t);
      return ray;
    }),
  );
}

/** Is `target` attacked by `by` using normal chess capture patterns only? */
export function standardAttack(board: Board, target: Square, by: Color): boolean {
  // Pawns: look back towards the attacking pawn, one rank behind the target and one file aside.
  const pawnRank = rankOf(target) + (by === 'w' ? -1 : 1);
  if (pawnRank >= 0 && pawnRank < 8) {
    const f = fileOf(target);
    for (const pf of [f - 1, f + 1]) {
      if (pf < 0 || pf > 7) continue;
      const p = board[pawnRank * 8 + pf];
      if (p && p.color === by && p.kind === 'p') return true;
    }
  }
  for (const s of KNIGHT_FROM[target]) {
    const p = board[s];
    if (p && p.color === by && p.kind === 'n') return true;
  }
  for (const s of KING_FROM[target]) {
    const p = board[s];
    if (p && p.color === by && p.kind === 'k') return true;
  }
  const rays = RAYS[target];
  for (let d = 0; d < 8; d++) {
    const straight = d < 4; // ORTHO lines first: Rooks and Queens; then DIAG: Bishops and Queens
    for (const s of rays[d]) {
      const p = board[s];
      if (!p) continue;
      if (p.color === by && (p.kind === 'q' || p.kind === (straight ? 'r' : 'b'))) return true;
      break;
    }
  }
  return false;
}

/**
 * Every piece of `by` that attacks `target`, normal chess attacks first, then the variant's.
 * Slower than `isAttacked`; meant for the UI (showing who gives check).
 */
export function attackersOf(board: Board, target: Square, by: Color, rules: ChessRules = STANDARD_RULES): Attacker[] {
  const out: Attacker[] = [];
  for (let s = 0; s < 64; s++) {
    const p = board[s];
    if (!p || p.color !== by || s === target) continue;
    // Test this piece alone: a board with only it, plus every other piece as a blocker of either colour.
    const only = board.map((q, i) => (i === s ? q : q ? { ...q, color: opposite(by) } : null));
    if (standardAttack(only, target, by)) out.push({ square: s });
  }
  const seen = new Set(out.map((a) => a.square));
  for (const a of rules.extraAttackers?.(board, target, by) ?? []) {
    if (!seen.has(a.square)) {
      out.push(a);
      seen.add(a.square);
    }
  }
  return out;
}

/** The pieces giving check to the side to move (empty when not in check). */
export function checkersOf(state: ChessState, rules: ChessRules = STANDARD_RULES): Attacker[] {
  const k = findKing(state.board, state.turn);
  return k < 0 ? [] : attackersOf(state.board, k, opposite(state.turn), rules);
}

export function inCheck(state: ChessState, color: Color = state.turn, rules: ChessRules = STANDARD_RULES): boolean {
  const k = findKing(state.board, color);
  return k >= 0 && isAttacked(state.board, k, opposite(color), rules);
}

/** The fields every move made by `p` from `from` to `to` shares. */
export function moveBase(p: Piece, from: Square, to: Square): Pick<ChessMove, 'from' | 'to' | 'color' | 'piece' | 'level'> {
  return { from, to, color: p.color, piece: p.kind, level: p.level };
}

/** Adds a pawn move, expanded into the four promotion choices when it reaches the last rank. */
export function pushPawnMove(out: ChessMove[], m: ChessMove) {
  const lastRank = m.color === 'w' ? 7 : 0;
  if (rankOf(m.to) === lastRank) {
    for (const promotion of PROMOTIONS) out.push({ ...m, promotion });
  } else {
    out.push(m);
  }
}

/** Normal chess moves for the piece on `from`, before checking that the King is safe. */
export function standardMovesFrom(state: ChessState, from: Square, rules: ChessRules = STANDARD_RULES): ChessMove[] {
  const { board } = state;
  const p = board[from];
  if (!p) return [];
  const out: ChessMove[] = [];
  const enemy = opposite(p.color);

  const capture = (to: Square) => {
    const t = board[to]!;
    out.push({ ...moveBase(p, from, to), type: 'capture', captured: t.kind, capturedLevel: t.level });
  };
  const slide = (dirs: [number, number][]) => {
    for (const [df, dr] of dirs) {
      for (let n = 1; n < 8; n++) {
        const s = step(from, df, dr, n);
        if (s === null) break;
        const t = board[s];
        if (!t) {
          out.push({ ...moveBase(p, from, s), type: 'move' });
          continue;
        }
        if (t.color === enemy) capture(s);
        break;
      }
    }
  };
  const jumps = (deltas: [number, number][]) => {
    for (const [df, dr] of deltas) {
      const s = step(from, df, dr);
      if (s === null) continue;
      const t = board[s];
      if (!t) out.push({ ...moveBase(p, from, s), type: 'move' });
      else if (t.color === enemy) capture(s);
    }
  };

  switch (p.kind) {
    case 'p': {
      const dr = p.color === 'w' ? 1 : -1;
      const startRank = p.color === 'w' ? 1 : 6;
      const one = step(from, 0, dr);
      if (one !== null && !board[one]) {
        pushPawnMove(out, { ...moveBase(p, from, one), type: 'move' });
        const two = step(from, 0, dr, 2);
        if (rankOf(from) === startRank && two !== null && !board[two] && (rules.canDoubleStep?.(p) ?? true)) {
          out.push({ ...moveBase(p, from, two), type: 'move', double: true });
        }
      }
      for (const df of [-1, 1]) {
        const s = step(from, df, dr);
        if (s === null) continue;
        const t = board[s];
        if (t && t.color === enemy) {
          pushPawnMove(out, { ...moveBase(p, from, s), type: 'capture', captured: t.kind, capturedLevel: t.level });
        } else if (!t && s === state.ep) {
          const victim = board[sqAt(fileOf(s), rankOf(from))];
          out.push({ ...moveBase(p, from, s), type: 'enpassant', captured: 'p', capturedLevel: victim?.level ?? 1 });
        }
      }
      break;
    }
    case 'n':
      jumps(KNIGHT);
      break;
    case 'b':
      slide(DIAG);
      break;
    case 'r':
      slide(ORTHO);
      break;
    case 'q':
      slide(ORTHO);
      slide(DIAG);
      break;
    case 'k': {
      jumps(ALL_DIRS);
      const rights = state.castling;
      const homeRank = p.color === 'w' ? 0 : 7;
      if (from === sqAt(4, homeRank) && !isAttacked(board, from, enemy, rules)) {
        const canK = p.color === 'w' ? rights.wk : rights.bk;
        const canQ = p.color === 'w' ? rights.wq : rights.bq;
        const rookOk = (file: number) => {
          const r = board[sqAt(file, homeRank)];
          return !!r && r.kind === 'r' && r.color === p.color;
        };
        if (
          canK && rookOk(7) &&
          !board[sqAt(5, homeRank)] && !board[sqAt(6, homeRank)] &&
          !isAttacked(board, sqAt(5, homeRank), enemy, rules) && !isAttacked(board, sqAt(6, homeRank), enemy, rules)
        ) {
          out.push({ ...moveBase(p, from, sqAt(6, homeRank)), type: 'castle' });
        }
        if (
          canQ && rookOk(0) &&
          !board[sqAt(1, homeRank)] && !board[sqAt(2, homeRank)] && !board[sqAt(3, homeRank)] &&
          !isAttacked(board, sqAt(3, homeRank), enemy, rules) && !isAttacked(board, sqAt(2, homeRank), enemy, rules)
        ) {
          out.push({ ...moveBase(p, from, sqAt(2, homeRank)), type: 'castle' });
        }
      }
      break;
    }
  }
  return out;
}

/** Normal moves plus the variant's extra moves, before checking that the King is safe. */
export function pseudoMovesFrom(state: ChessState, from: Square, rules: ChessRules = STANDARD_RULES): ChessMove[] {
  const p = state.board[from];
  if (!p) return [];
  const standard = standardMovesFrom(state, from, rules);
  const extra = rules.extraMoves?.(state, from, p, standard) ?? [];
  return [...standard, ...extra];
}

/** Applies a move without checking legality. Returns a new state; the input is not changed. */
export function applyChessMove<S extends ChessState>(state: S, m: ChessMove, rules: ChessRules = STANDARD_RULES): S {
  return applyMoveInner(state, m, rules, true);
}

/**
 * `applyChessMove`, optionally without the repetition keys (`keys` is left empty). Building a key
 * is the slowest part of a move, and the legality test only needs the board.
 */
function applyMoveInner<S extends ChessState>(state: S, m: ChessMove, rules: ChessRules, withKeys: boolean): S {
  const board = state.board.slice();
  const mover = board[m.from];
  if (!mover) throw new Error('No piece on the from-square');
  const castling = { ...state.castling };
  let piece: Piece = { ...mover };

  let capturedSq: Square | null = null;
  if (m.type === 'enpassant') capturedSq = sqAt(fileOf(m.to), rankOf(m.from));
  else if (m.captured) capturedSq = m.to;

  if (capturedSq !== null) {
    const victim = board[capturedSq];
    board[capturedSq] = null;
    // A captured rook on its home corner takes that castling right with it.
    if (victim?.kind === 'r') clearRookRight(castling, capturedSq);
    piece = rules.afterCapture ? rules.afterCapture(piece) : { ...piece, captures: piece.captures + 1 };
  }

  board[m.from] = null;
  const finalSq = m.hitAndRun ? m.from : m.to;

  if (m.promotion) {
    piece = { ...piece, kind: m.promotion, level: 1, captures: 0 };
  }
  board[finalSq] = piece;

  if (m.type === 'castle') {
    const rank = rankOf(m.from);
    const kingSide = fileOf(m.to) === 6;
    const rookFrom = sqAt(kingSide ? 7 : 0, rank);
    const rookTo = sqAt(kingSide ? 5 : 3, rank);
    board[rookTo] = board[rookFrom];
    board[rookFrom] = null;
  }

  if (mover.kind === 'k') {
    if (mover.color === 'w') castling.wk = castling.wq = false;
    else castling.bk = castling.bq = false;
  }
  if (mover.kind === 'r') clearRookRight(castling, m.from);

  const irreversible = rules.isIrreversible
    ? rules.isIrreversible(mover, m)
    : mover.kind === 'p' || capturedSq !== null;
  const next: S = {
    ...state,
    board,
    turn: opposite(state.turn),
    castling,
    ep: m.double ? sqAt(fileOf(m.from), (rankOf(m.from) + rankOf(m.to)) / 2) : null,
    halfmove: irreversible ? 0 : state.halfmove + 1,
    fullmove: state.fullmove + (state.turn === 'b' ? 1 : 0),
    keys: [],
  };
  if (withKeys) {
    const key = positionKey(next);
    next.keys = irreversible ? [key] : [...state.keys, key];
  }
  return next;
}

function clearRookRight(c: ChessState['castling'], s: Square) {
  if (s === 0) c.wq = false;
  if (s === 7) c.wk = false;
  if (s === 56) c.bq = false;
  if (s === 63) c.bk = false;
}

/** Legal moves for the piece on `from` (it must belong to the side to move). */
export function legalMovesFrom(state: ChessState, from: Square, rules: ChessRules = STANDARD_RULES): ChessMove[] {
  const p = state.board[from];
  if (!p || p.color !== state.turn) return [];
  const seen = new Set<number>();
  return pseudoMovesFrom(state, from, rules).filter((m) => {
    // A square reachable by both a normal move and a power is offered once, as the normal move
    // (normal moves are generated first).
    const key = m.to * 16 + (m.promotion ? 'qrbn'.indexOf(m.promotion) + 1 : 0) * 2 + (m.hitAndRun ? 1 : 0);
    if (seen.has(key)) return false;
    // The King is never captured: a move onto the enemy King's square is never legal.
    if (m.captured === 'k') return false;
    // Without `isAllowed`, only the board matters here, so skip the repetition keys.
    const next = applyMoveInner(state, m, rules, !!rules.isAllowed);
    if (inCheck(next, p.color, rules)) return false;
    if (rules.isAllowed && !rules.isAllowed(state, next, m)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * Legal moves already worked out, per state object and rule set. States are never changed once
 * made (every function here returns new ones), so a state's moves never change either. This
 * makes asking for the status and then the moves of one position (which the bot does at every
 * position it looks at) cost one move generation instead of two. Entries go when the state does.
 */
const legalCache = new WeakMap<ChessState, Map<ChessRules, ChessMove[]>>();

/** All legal moves for the side to move. */
export function legalChessMoves(state: ChessState, rules: ChessRules = STANDARD_RULES): ChessMove[] {
  let byRules = legalCache.get(state);
  const cached = byRules?.get(rules);
  if (cached) return cached.slice();
  const out: ChessMove[] = [];
  for (let s = 0; s < 64; s++) {
    const p = state.board[s];
    if (p && p.color === state.turn) out.push(...legalMovesFrom(state, s, rules));
  }
  if (!byRules) legalCache.set(state, (byRules = new Map()));
  byRules.set(rules, out);
  return out.slice();
}

export interface MoveRequest {
  from: Square;
  to: Square;
  promotion?: ChessMove['promotion'];
  hitAndRun?: boolean;
}

/** Finds the legal move matching a request, or null. Promotion defaults to a Queen. */
export function findMove(state: ChessState, req: MoveRequest, rules: ChessRules = STANDARD_RULES): ChessMove | null {
  return (
    legalMovesFrom(state, req.from, rules).find(
      (m) =>
        m.to === req.to &&
        (m.promotion ?? undefined) === (req.promotion ?? (m.promotion ? 'q' : undefined)) &&
        !!m.hitAndRun === !!req.hitAndRun,
    ) ?? null
  );
}

/** Plays a move if legal. Throws if it isn't. */
export function playChess<S extends ChessState>(state: S, req: MoveRequest, rules: ChessRules = STANDARD_RULES): S {
  const m = findMove(state, req, rules);
  if (!m) throw new Error(`Illegal move ${JSON.stringify(req)}`);
  return applyChessMove(state, m, rules);
}

/**
 * True when neither side can ever give checkmate: bare Kings, or one Level 1 knight or bishop.
 * (A levelled-up piece has extra attacks and might mate, so it never counts as insufficient. With
 * nothing left to capture, a Level 1 piece can never level up.)
 */
export function insufficientMaterial(board: Board): boolean {
  const pieces = board.filter((p): p is Piece => !!p && p.kind !== 'k');
  if (pieces.length === 0) return true;
  return pieces.length === 1 && pieces[0].level === 1 && (pieces[0].kind === 'n' || pieces[0].kind === 'b');
}

/**
 * True when `color` cannot checkmate on its own: it has only its King, or its King and one Level 1
 * knight or bishop. Used for "running out of time is a draw when the opponent cannot mate".
 */
export function tooFewToMate(board: Board, color: Color): boolean {
  const pieces = board.filter((p): p is Piece => !!p && p.color === color && p.kind !== 'k');
  if (pieces.length === 0) return true;
  return pieces.length === 1 && pieces[0].level === 1 && (pieces[0].kind === 'n' || pieces[0].kind === 'b');
}

/** True when `color` has only its King left (used for "flag against a lone King is a draw"). */
export function hasOnlyKing(board: Board, color: Color): boolean {
  return board.every((p) => !p || p.color !== color || p.kind === 'k');
}

export function chessStatus(state: ChessState, rules: ChessRules = STANDARD_RULES): ChessStatus {
  const check = inCheck(state, state.turn, rules);
  if (legalChessMoves(state, rules).length === 0) {
    return check ? { kind: 'checkmate', winner: opposite(state.turn) } : { kind: 'stalemate' };
  }
  if (insufficientMaterial(state.board)) return { kind: 'insufficient' };
  const current = state.keys[state.keys.length - 1];
  if (state.keys.filter((k) => k === current).length >= 3) return { kind: 'repetition' };
  if (state.halfmove >= 100) return { kind: 'fifty-move' };
  return { kind: 'playing', check };
}

/** Number of leaf positions at a depth. Used to check the move generator against known chess counts. */
export function perft(state: ChessState, depth: number, rules: ChessRules = STANDARD_RULES): number {
  if (depth === 0) return 1;
  const moves = legalChessMoves(state, rules);
  if (depth === 1) return moves.length;
  let n = 0;
  for (const m of moves) n += perft(applyChessMove(state, m, rules), depth - 1, rules);
  return n;
}

/** Levelling helper for variants where pieces level up on captures. */
export function levelUpOnCapture(piece: Piece): Piece {
  const captures = piece.captures + 1;
  return { ...piece, captures, level: levelFor(captures) };
}
