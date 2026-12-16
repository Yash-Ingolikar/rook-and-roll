/**
 * Turns one chess move into animation steps for the 3D board. Pure: it only reads the boards
 * before and after the move, so it can be tested without a scene.
 *
 * A plan is a list of phases; the steps in one phase play together, and each phase starts when
 * the previous one has finished.
 */
import { fileOf, rankOf, sqAt, type Board, type ChessMove, type Kind, type Square } from '@rook-and-roll/engine';
import type { Mood } from './sets/types';

export type AnimStep =
  | { kind: 'move'; id: string; from: Square; to: Square; leap?: boolean; delay?: number }
  | { kind: 'attack'; id: string; from: Square; target: Square; victimId: string; ranged: boolean }
  | { kind: 'die'; id: string }
  | { kind: 'promote'; id: string; into: Kind }
  | { kind: 'react'; id: string; mood: Mood };

export type AnimPlan = AnimStep[][];

/** Archers (bishops) and cannons (rooks) strike from where they stand; the Queen throws from close by. */
const RANGED: Kind[] = ['b', 'r', 'q'];

export function planMove(before: Board, move: ChessMove, after: Board): AnimPlan {
  const mover = before[move.from];
  if (!mover) return [];
  const id = mover.id;
  const leap = move.piece === 'n' ? { leap: true } : {};
  const phases: AnimPlan = [];

  if (move.type === 'castle') {
    const rank = rankOf(move.from);
    const kingSide = fileOf(move.to) > fileOf(move.from);
    const rookFrom = sqAt(kingSide ? 7 : 0, rank);
    const rookTo = sqAt(kingSide ? 5 : 3, rank);
    const rook = before[rookFrom];
    phases.push([
      { kind: 'move', id, from: move.from, to: move.to },
      ...(rook ? [{ kind: 'move' as const, id: rook.id, from: rookFrom, to: rookTo }] : []),
    ]);
    return phases;
  }

  // Where the victim stands: the target square, or beside it for en passant.
  const victimSq = move.type === 'enpassant' ? sqAt(fileOf(move.to), rankOf(move.from)) : move.to;
  const victim = move.captured ? before[victimSq] : null;
  if (victim) {
    phases.push([
      { kind: 'attack', id, from: move.from, target: victimSq, victimId: victim.id, ranged: RANGED.includes(move.piece) },
    ]);
    phases.push([{ kind: 'die', id: victim.id }]);
  }

  const landed = after[move.to];
  if (landed?.id === id) phases.push([{ kind: 'move', id, from: move.from, to: move.to, ...leap }]);
  if (move.promotion) phases.push([{ kind: 'promote', id, into: move.promotion }]);
  return phases;
}
