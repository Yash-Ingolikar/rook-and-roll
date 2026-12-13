/**
 * Warriors: the first 3D piece set. Low-poly toy soldiers built entirely in code (no model files):
 * Swordsman (pawn), Archer (bishop), Cannon (rook), Horseman (knight), Queen and King.
 */
import type { PieceSet } from '../types';
import { attack, die, move, promote } from './animate';
import { buildWarrior } from './build';

export const warriors: PieceSet = {
  id: 'warriors',
  name: 'Warriors',
  build: buildWarrior,
  move,
  attack,
  die,
  promote,
};
