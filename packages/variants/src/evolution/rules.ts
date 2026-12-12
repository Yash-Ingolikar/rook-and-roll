/**
 * Evolution Chess rules: chess where a piece levels up when it captures.
 *
 * Level 1 -> Level 2 on its 1st capture -> Maxed on its 2nd. Each level unlocks a new "power" move.
 * Rules as agreed in December 2026:
 * - Powers can capture, except the pawn's rush and retreat. A capture made with a power counts
 *   towards levelling up.
 * - Powers never give check: a power move that would leave the enemy King attacked (directly or by
 *   discovery) is not allowed. Only normal chess moves attack squares, so checkmate works as in chess.
 * - Nothing ever captures a King.
 */
import {
  ALL_DIRS,
  findKing,
  inCheck,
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
  type ChessMove,
  type ChessRules,
  type ChessState,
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
      // through it and land just past it. Maxed may land 1 or 2 past it; the longer hop needs the
      // square just past the piece to be empty. The landing square may hold an enemy piece to capture.
      for (const [df, dr] of ORTHO) {
        let n = 1;
        let first = step(from, df, dr, n);
        while (first !== null && !board[first]) first = step(from, df, dr, ++n);
        if (first === null) continue;
        const land1 = step(from, df, dr, n + 1);
        land(land1, 'phase');
        if (p.level === 3 && land1 !== null && !board[land1]) land(step(from, df, dr, n + 2), 'phase');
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
          if (s === null || isAttacked(without, s, enemy)) break;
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

export const EVOLUTION_RULES: ChessRules = {
  extraMoves: powerMoves,
  // Only a Level 1 pawn gets the two-square first move. (An evolved pawn has captured, so it has left
  // its start rank; a Maxed pawn that retreats onto it again does not get the double step back.)
  canDoubleStep: (p) => p.level === 1,
  afterCapture: levelUpOnCapture,
  // Powers never give check, directly or by discovery. Hit and run counts as a power for this.
  isAllowed: (_before, after, m) => !((m.type === 'power' || m.hitAndRun) && inCheck(after, opposite(m.color))),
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
      if (!legal.has(to) && isAttacked(without, to, enemy)) out.push(to);
      if (occ) break;
    }
  }
  return out;
}
