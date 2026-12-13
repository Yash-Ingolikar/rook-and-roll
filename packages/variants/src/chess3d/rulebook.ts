/**
 * 3D Chess rules as players read them in the rules dialog. The rules are normal chess; only the
 * pieces look different.
 */
export const CHESS3D_BASICS: string[] = [
  'The rules are normal chess: castling, en passant, promotion, check and checkmate all work as usual.',
  'Draws: stalemate, threefold repetition, the 50-move rule and too few pieces to mate.',
  'Running out of time loses, unless your opponent has only a King left: then it is a draw.',
];

/** Which warrior plays which chess piece in the Warriors set. */
export const WARRIORS: { piece: string; warrior: string; attack: string }[] = [
  { piece: 'King', warrior: 'King', attack: 'walks up and strikes with his sword' },
  { piece: 'Queen', warrior: 'Queen', attack: 'walks up and strikes with her staff' },
  { piece: 'Rook', warrior: 'Cannon', attack: 'fires a cannonball, then rolls over' },
  { piece: 'Bishop', warrior: 'Archer', attack: 'shoots an arrow, then walks over' },
  { piece: 'Knight', warrior: 'Horseman', attack: 'leaps in and strikes with his lance' },
  { piece: 'Pawn', warrior: 'Swordsman', attack: 'walks up and strikes with his sword' },
];
