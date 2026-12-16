/**
 * Every 3D piece set, by id. Add a set here (see docs/piece-sets.md).
 */
import type { PieceSet } from './types';
import { warriors } from './warriors';

export type { Anim, PieceModel, PieceSet } from './types';

export const PIECE_SETS: Record<string, PieceSet> = {
  [warriors.id]: warriors,
};

export const DEFAULT_SET = 'warriors';
