/**
 * Evolution Chess rules: chess where a piece levels up when it captures.
 *
 * Level 1 -> Level 2 on its 1st capture -> Maxed on its 2nd. Each level unlocks a new "power" move.
 * Rules as agreed in December 2026:
 * - Powers can capture, except the pawn's rush and retreat. A capture made with a power counts
 *   towards levelling up.
 * - Powers that can capture also attack, so they give check and count for checkmate, King safety and
 *   castling (see `powerAttacks`). The King's dash never gives check: Kings never give check.
 * - Nothing ever captures a King.
 */
import {
  ALL_DIRS,
  fileOf,
  findKing,
  isAttacked,
  KNIGHT,
  legalMovesFrom,
  levelUpOnCapture,
  moveBase,
  opposite,
  ORTHO,
  pushPawnMove,
  rankOf,
  step,
  type Attacker,
  type Board,
  type ChessMove,
  type ChessRules,
  type ChessState,
  type Color,
  type Piece,
  type Square,
} from '@rook-and-roll/engine';

/** Ids of the power moves. Shown in the move list and used by the UI to label a move. */
export type PowerId =
  | 'rush' //        Pawn, Level 2+: 2 squares straight forward (never captures)
  | 'retreat' //     Pawn, Maxed: 1 square straight back (never captures, never onto its own back rank)
  | 'leap' //        Knight, Level 2+: jump exactly 2 squares in any of 8 directions
  | 'step' //        Knight, Maxed: 1 square in any direction
  | 'side-step' //   Bishop, Level 2+: 1 square orthogonally, switching square colour
  | 'phase' //       Rook, Level 2+: pass through the first piece in a line
  | 'knight-jump' // Queen, Level 2+: jump like a knight
  | 'return' //      Queen, Maxed: jump to any square beside her own King
  | 'dash'; //       King, Level 2+: 2 (Level 2) or 3 (Maxed) squares in a line, never through attacked squares

/** Adds every power move for the piece on `from`. */
function powerMoves(state: ChessState, from: Square, p: Piece, standard: readonly ChessMove[]): ChessMove[] {
  if (p.level === 1) return [];
  const { board } = state;
  const enemy = opposite(p.color);
  const out: ChessMove[] = [];

  /** A power landing on `to`: a plain move if empty, a capture if an enemy piece (not the King) is there. */
  const land = (to: Square | null, power: PowerId, canCapture = true) => {
    if (to === null) return;
    const t = board[to];
    if (!t) out.push({ ...moveBase(p, from, to), type: 'power', power });
    else if (canCapture && t.color === enemy && t.kind !== 'k') {
      out.push({ ...moveBase(p, from, to), type: 'power', power, captured: t.kind, capturedLevel: t.level });
    }
  };

  switch (p.kind) {
    case 'p': {
      const dr = p.color === 'w' ? 1 : -1;
      // Rush: slide 2 squares straight forward. Never jumps, never captures.
      const one = step(from, 0, dr);
      const two = step(from, 0, dr, 2);
      if (one !== null && two !== null && !board[one] && !board[two]) {
        pushPawnMove(out, { ...moveBase(p, from, two), type: 'power', power: 'rush' });
      }
      // Retreat (Maxed): 1 square straight back, never onto its own back rank.
      if (p.level === 3) {
        const back = step(from, 0, -dr);
        const ownBackRank = p.color === 'w' ? 0 : 7;
        if (back !== null && !board[back] && rankOf(back) !== ownBackRank) {
          out.push({ ...moveBase(p, from, back), type: 'power', power: 'retreat' });
        }
      }
      break;
    }
    case 'n': {
      for (const [df, dr] of ALL_DIRS) land(step(from, df, dr, 2), 'leap');
      if (p.level === 3) for (const [df, dr] of ALL_DIRS) land(step(from, df, dr), 'step');
      break;
    }
    case 'b': {
      for (const [df, dr] of ORTHO) land(step(from, df, dr), 'side-step');
      // Hit and run (Maxed): any normal bishop capture may hop straight back to its start square.
      if (p.level === 3) {
        for (const m of standard) if (m.type === 'capture') out.push({ ...m, hitAndRun: true });
      }
      break;
    }
    case 'r': {
      // Phase: slide up to the first piece in a line (any piece, either colour, any distance), pass
      // through it and land just past it. Maxed may also land 2 past it, whatever stands on the square
      // just past it. A landing square may hold an enemy piece to capture, never an own piece.
      for (const [df, dr] of ORTHO) {
        let n = 1;
        let first = step(from, df, dr, n);
        while (first !== null && !board[first]) first = step(from, df, dr, ++n);
        if (first === null) continue;
        const land1 = step(from, df, dr, n + 1);
        land(land1, 'phase');
        if (p.level === 3 && land1 !== null) land(step(from, df, dr, n + 2), 'phase');
      }
      break;
    }
    case 'q': {
      for (const [df, dr] of KNIGHT) land(step(from, df, dr), 'knight-jump');
      if (p.level === 3) {
        const k = findKing(board, p.color);
        if (k >= 0) for (const [df, dr] of ALL_DIRS) land(step(k, df, dr), 'return');
      }
      break;
    }
    case 'k': {
      // Dash: 2 (Level 2) or 3 (Maxed) squares in a straight or diagonal line. Every square on the way
      // must be empty and not attacked, and so must the landing square unless it holds an enemy piece
      // to capture (which must not be defended).
      const max = p.level === 3 ? 3 : 2;
      const without = board.slice();
      without[from] = null; // the King can't hide behind himself on the line he moves along
      for (const [df, dr] of ALL_DIRS) {
        for (let n = 1; n <= max; n++) {
          const s = step(from, df, dr, n);
          if (s === null || isAttacked(without, s, enemy, EVOLUTION_RULES)) break;
          const t = board[s];
          if (t) {
            if (n >= 2 && t.color === enemy) land(s, 'dash');
            break;
          }
          if (n >= 2) land(s, 'dash');
        }
      }
      break;
    }
  }
  return out;
}

/**
 * Does a levelled-up piece of `by` attack `target` with a power? Mirrors the capturing powers in
 * `powerMoves`: knight leap and step, bishop side-step, rook phase, queen knight jump and return.
 * Pawn rush and retreat never capture, and the King's dash never gives check, so neither attacks.
 * (Hit and run captures along the bishop's normal diagonals, which normal chess already covers.)
 */
export function powerAttacks(board: Board, target: Square, by: Color): boolean {
  for (let s = 0; s < 64; s++) {
    const p = board[s];
    if (p && p.color === by && p.level > 1 && s !== target && powerAttackFrom(board, s, p, target)) return true;
  }
  return false;
}

/** Every levelled-up piece of `by` attacking `target` with a power, and the power it uses. */
export function powerAttackers(board: Board, target: Square, by: Color): Attacker[] {
  const out: Attacker[] = [];
  for (let s = 0; s < 64; s++) {
    const p = board[s];
    if (!p || p.color !== by || p.level === 1 || s === target) continue;
    const power = powerAttackFrom(board, s, p, target);
    if (power) out.push({ square: s, power });
  }
  return out;
}

/** The power with which the piece `p` on `s` attacks `target`, or null. */
function powerAttackFrom(board: Board, s: Square, p: Piece, target: Square): PowerId | null {
  const df = fileOf(target) - fileOf(s);
  const dr = rankOf(target) - rankOf(s);
  const adf = Math.abs(df);
  const adr = Math.abs(dr);
  switch (p.kind) {
    case 'n':
      if ((adf === 0 || adf === 2) && (adr === 0 || adr === 2)) return 'leap'; // exactly 2 in a line
      if (p.level === 3 && Math.max(adf, adr) === 1) return 'step';
      return null;
    case 'b':
      return adf + adr === 1 ? 'side-step' : null;
    case 'r':
      return (df === 0 || dr === 0) && phaseHits(board, s, Math.sign(df), Math.sign(dr), target, p.level) ? 'phase' : null;
    case 'q': {
      if ((adf === 1 && adr === 2) || (adf === 2 && adr === 1)) return 'knight-jump';
      if (p.level === 3) {
        // Return: any square next to her own King.
        const k = findKing(board, p.color);
        if (k >= 0 && k !== target && Math.max(Math.abs(fileOf(k) - fileOf(target)), Math.abs(rankOf(k) - rankOf(target))) === 1) {
          return 'return';
        }
      }
      return null;
    }
    default:
      return null;
  }
}

/** Would a rook on `from` phasing in direction (df, dr) land on `target`? */
function phaseHits(board: Board, from: Square, df: number, dr: number, target: Square, level: number): boolean {
  let n = 1;
  let first = step(from, df, dr, n);
  while (first !== null && !board[first]) first = step(from, df, dr, ++n);
  if (first === null) return false;
  const land1 = step(from, df, dr, n + 1);
  if (land1 === null) return false;
  if (land1 === target) return true;
  return level === 3 && step(from, df, dr, n + 2) === target;
}

export const EVOLUTION_RULES: ChessRules = {
  extraMoves: powerMoves,
  extraAttacks: powerAttacks,
  extraAttackers: powerAttackers,
  // Only a Level 1 pawn gets the two-square first move. (An evolved pawn has captured, so it has left
  // its start rank; a Maxed pawn that retreats onto it again does not get the double step back.)
  canDoubleStep: (p) => p.level === 1,
  afterCapture: levelUpOnCapture,
  // A Maxed pawn can step back and forth forever, so its moves don't reset the 50-move count.
  // Captures still do.
  isIrreversible: (mover, m) => !!m.captured || (mover.kind === 'p' && mover.level < 3),
};

/**
 * Squares the King on `from` could reach by its own pattern (1 square, or a dash once levelled up)
 * but may not go to because the enemy attacks them. Used to show the player where the King can't step.
 */
export function kingDangerSquares(state: ChessState, from: Square): Square[] {
  const p = state.board[from];
  if (!p || p.kind !== 'k') return [];
  const without = state.board.slice();
  without[from] = null;
  const enemy = opposite(p.color);
  const legal = new Set(legalMovesFrom(state, from, EVOLUTION_RULES).map((m) => m.to));
  const out: Square[] = [];
  for (const [df, dr] of ALL_DIRS) {
    for (let n = 1; n <= p.level; n++) {
      const to = step(from, df, dr, n);
      if (to === null) break;
      const occ = state.board[to];
      if (occ && occ.color === p.color) break;
      if (!legal.has(to) && isAttacked(without, to, enemy, EVOLUTION_RULES)) out.push(to);
      if (occ) break;
    }
  }
  return out;
}
