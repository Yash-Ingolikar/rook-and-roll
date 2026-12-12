/**
 * Territory Chess rules as players read them in the rules dialog. Keep in step with rules.ts.
 */
import { MOVE_LIMIT, WIN_SQUARES } from './rules';

export const TERRITORY_BASICS: string[] = [
  'Pieces move as in normal chess, and check works as in chess. A King is never captured.',
  'At the start nobody owns any square, not even the squares the pieces stand on.',
  'When your piece lands on a square nobody owns, it is yours for the rest of the game.',
  'An owned square never changes hands. Capturing on your opponent\'s square does not take it.',
  'Only the landing square counts. Squares a piece slides past are not claimed.',
  'Castling claims both landing squares, the King\'s and the Rook\'s. En passant claims the square the pawn lands on, and promotion claims the promotion square.',
];

export const TERRITORY_ENDINGS: { title: string; text: string }[] = [
  { title: 'Checkmate', text: 'wins at once, whatever the score.' },
  { title: `${WIN_SQUARES} squares`, text: `wins at once. With 64 squares, the other player can no longer catch up.` },
  { title: 'Move limit', text: `after ${MOVE_LIMIT} moves each, the player who owns more squares wins.` },
  { title: 'Tie at the limit', text: 'more material left wins (pawn 1, knight 3, bishop 3, rook 5, queen 9). Equal material is a draw.' },
  { title: 'Stalemate', text: 'no legal move and not in check is a draw.' },
];

export const TERRITORY_NO_DRAWS =
  'No other automatic draws: no threefold repetition, no 50-move rule and no too-few-pieces draw. Even two lone Kings keep claiming squares.';
