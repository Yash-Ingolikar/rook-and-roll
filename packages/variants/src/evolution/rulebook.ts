import type { Kind, Level } from '@rook-and-roll/engine';
import type { PowerId } from './rules';

/** Plain-language rules for each piece and level. The in-game rulebook is built from this. */
export interface LevelRule {
  level: Level;
  summary: string;
  power?: PowerId;
  /** A position (FEN with level marks) and a square to select, to draw a demo board with real move highlights. */
  demo?: { fen: string; square: string };
}

export const LEVEL_NAMES: Record<Level, string> = { 1: 'Level 1', 2: 'Level 2', 3: 'Maxed' };

/** Display names of the powers, for the move list and the check message. */
export const POWER_NAMES: Record<PowerId, string> = {
  rush: 'rush',
  retreat: 'retreat',
  leap: 'leap',
  step: 'step',
  'side-step': 'side-step',
  phase: 'phase',
  'knight-jump': 'knight jump',
  return: 'return',
  dash: 'dash',
};

export const PIECE_NAMES: Record<Kind, string> = {
  p: 'Pawn',
  n: 'Knight',
  b: 'Bishop',
  r: 'Rook',
  q: 'Queen',
  k: 'King',
};

export const PIECE_RULES: Record<Kind, LevelRule[]> = {
  p: [
    { level: 1, summary: 'Moves like a chess pawn: 1 square forward (2 on its first move), captures 1 square diagonally forward.' },
    {
      level: 2,
      power: 'rush',
      summary: 'Rush: may also slide 2 squares straight forward from anywhere. It cannot jump, and the rush never captures.',
      demo: { fen: '4k3/8/8/8/8/3P+4/8/4K3 w - - 0 1', square: 'd3' },
    },
    {
      level: 3,
      power: 'retreat',
      summary: 'Retreat: keeps the rush and may also step 1 square straight back, never onto its own back rank. The retreat never captures.',
      demo: { fen: '4k3/8/8/8/3P*4/8/8/4K3 w - - 0 1', square: 'd4' },
    },
  ],
  n: [
    { level: 1, summary: 'Moves like a chess knight: an L-shape, jumping over anything.' },
    {
      level: 2,
      power: 'leap',
      summary: 'Leap: may also jump exactly 2 squares in any straight or diagonal direction, over any piece, and capture where it lands.',
      demo: { fen: '7k/8/3r4/2ppp3/2pN+p3/2ppp3/8/4K3 w - - 0 1', square: 'd4' },
    },
    {
      level: 3,
      power: 'step',
      summary: 'Step: may also move 1 square in any direction, so it reaches every square within 2.',
      demo: { fen: '7k/8/8/8/3N*4/8/8/4K3 w - - 0 1', square: 'd4' },
    },
  ],
  b: [
    { level: 1, summary: 'Moves like a chess bishop: any distance diagonally.' },
    {
      level: 2,
      power: 'side-step',
      summary: 'Side-step: may also move 1 square forward, back or sideways, which switches it to the other square colour.',
      demo: { fen: '4k3/8/8/3p4/3B+4/8/8/4K3 w - - 0 1', square: 'd4' },
    },
    {
      level: 3,
      summary: 'Hit and run: after a normal bishop capture it may hop straight back to the square it started from, in the same move.',
      demo: { fen: '4k3/8/1r6/8/3B*4/8/8/4K3 w - - 0 1', square: 'd4' },
    },
  ],
  r: [
    { level: 1, summary: 'Moves like a chess rook: any distance in a straight line.' },
    {
      level: 2,
      power: 'phase',
      summary: 'Phase: slides up to the first piece in a line (either colour, any distance), passes through it and lands just past it, capturing an enemy piece there.',
      demo: { fen: '4k3/8/3p4/8/1n1R+2P1/8/3B4/4K3 w - - 0 1', square: 'd4' },
    },
    {
      level: 3,
      power: 'phase',
      summary: 'Phases through the first piece in a line and may land 1 or 2 squares past it, even when the square just past it is occupied.',
      demo: { fen: '4k3/8/3p4/8/1n1R*2P1/8/3B4/4K3 w - - 0 1', square: 'd4' },
    },
  ],
  q: [
    { level: 1, summary: 'Moves like a chess queen: any distance in a straight line or diagonal.' },
    {
      level: 2,
      power: 'knight-jump',
      summary: 'Knight jump: may also jump like a knight, and capture where it lands.',
      demo: { fen: 'k7/8/2p5/8/3Q+4/8/8/4K3 w - - 0 1', square: 'd4' },
    },
    {
      level: 3,
      power: 'return',
      summary: 'Return: may jump to any square next to her own King, from anywhere, capturing an enemy piece there.',
      demo: { fen: 'k7/7Q*/8/8/8/8/3P4/4K3 w - - 0 1', square: 'h7' },
    },
  ],
  k: [
    { level: 1, summary: 'Moves like a chess king: 1 square in any direction. Castling works as in chess.' },
    {
      level: 2,
      power: 'dash',
      summary: 'Dash: may move 2 squares in a straight or diagonal line, never through pieces and never through or onto an attacked square. It may capture an undefended piece where it lands. A King never gives check.',
      demo: { fen: '4k3/8/8/8/3K+4/8/8/6r1 w - - 0 1', square: 'd4' },
    },
    {
      level: 3,
      power: 'dash',
      summary: 'Dashes up to 3 squares in a line, with the same limits.',
      demo: { fen: '4k3/8/8/8/3K*4/8/8/6r1 w - - 0 1', square: 'd4' },
    },
  ],
};

export const BASIC_RULES: string[] = [
  'Evolution Chess is chess, but pieces evolve after capturing to gain extra powers. Checkmate wins. Stalemate, threefold repetition, the 50-move rule and insufficient material are draws.',
  "A piece levels up on its own captures: its 1st capture makes it Level 2, its 2nd makes it Maxed. Further captures don't change it.",
  "Levelling up is permanent. The piece can make its new move from its next turn, but its new attacks count at once, so the capture that levels it up can give check.",
  'Level 2 squares are tinted blue and Maxed squares purple, so you can see every levelled-up piece at a glance.',
  'New moves can capture, except the pawn rush and retreat. A capture made with a new move counts towards levelling up.',
  'New moves that can capture also give check, so levelled-up pieces add new ways to attack the King. The pawn rush and retreat never capture, so they never give check.',
  'Chess law still wins: no move may leave your own King in check, and no piece ever captures a King.',
  'A pawn on the last rank promotes to a Queen, Rook, Bishop or Knight, always at Level 1.',
  "Castling and en passant work as in chess. En passant only applies to a pawn's normal 2-square first move.",
];
