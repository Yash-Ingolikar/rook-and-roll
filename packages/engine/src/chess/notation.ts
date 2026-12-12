import { squareName } from './board';
import type { ChessMove, Kind } from './types';

const LETTER: Record<Kind, string> = { p: '', n: 'N', b: 'B', r: 'R', q: 'Q', k: 'K' };

/**
 * Compact move text for move lists, e.g. "Nf3", "exd5", "O-O", "e8=Q".
 * Variant extras: "Nd4~f6" is a power move, "Nd4~xf6" a power capture, "Bxe5↩" a hit and run.
 */
export function chessMoveText(m: ChessMove): string {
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

/** True when two chess moves are the same move. */
export function sameChessMove(a: ChessMove, b: ChessMove): boolean {
  return a.from === b.from && a.to === b.to && a.promotion === b.promotion && !!a.hitAndRun === !!b.hitAndRun;
}
