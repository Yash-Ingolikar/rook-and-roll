/**
 * Where squares are in the 3D scene. One square is 1 unit; the board is centred on the origin,
 * files run along x (a = -3.5) and ranks along z with White's side at +z (rank 1 = +3.5).
 */
import { fileOf, rankOf, sqAt, type Square } from '@rook-and-roll/engine';

export function squareToWorld(s: Square): { x: number; z: number } {
  return { x: fileOf(s) - 3.5, z: 3.5 - rankOf(s) };
}

/** The square under a point on the board, or null off the board. */
export function worldToSquare(x: number, z: number): Square | null {
  const file = Math.floor(x + 4);
  const rank = Math.floor(4 - z);
  if (file < 0 || file > 7 || rank < 0 || rank > 7) return null;
  return sqAt(file, rank);
}

/** A pointer that moved less than this many pixels between press and release was a tap, not a drag. */
export const TAP_PIXELS = 6;

export function isTap(down: { x: number; y: number }, up: { x: number; y: number }): boolean {
  return Math.hypot(up.x - down.x, up.y - down.y) < TAP_PIXELS;
}
