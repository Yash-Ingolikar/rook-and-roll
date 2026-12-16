import { describe, expect, it } from 'vitest';
import { findMove, fromFen, sq, STANDARD_RULES, type ChessState } from '@rook-and-roll/engine';
import { chess3d, getVariant } from '../src';
import { mulberry } from './helpers';

function play(s: ChessState, from: string, to: string): ChessState {
  const m = findMove(s, { from: sq(from), to: sq(to) }, STANDARD_RULES);
  if (!m) throw new Error(`illegal ${from}-${to}`);
  return chess3d.applyMove(s, m);
}

describe('3D Chess rules', () => {
  it('starts from the normal position with White to move and 20 moves', () => {
    const s = chess3d.setup({ seed: 1 });
    expect(chess3d.turn(s)).toBe('w');
    expect(chess3d.legalMoves(s)).toHaveLength(20);
  });

  it('is registered in the catalogue', () => {
    expect(getVariant('chess3d')).toBe(chess3d);
  });

  it("ends fool's mate as a Black win by checkmate", () => {
    let s = chess3d.setup({ seed: 1 });
    s = play(s, 'f2', 'f3');
    s = play(s, 'e7', 'e5');
    s = play(s, 'g2', 'g4');
    s = play(s, 'd8', 'h4');
    expect(chess3d.status(s)).toEqual({ kind: 'won', winner: 'b', reason: 'checkmate' });
    expect(chess3d.legalMoves(s)).toHaveLength(0);
  });

  it('draws a timeout when the opponent has only a King', () => {
    // White flags, Black has only a King: Black can never mate, so it is a draw.
    const s = fromFen('4k3/8/8/8/8/8/8/R3K3 w - - 0 1');
    expect(chess3d.timeout(s).kind).toBe('draw');
    const t = fromFen('4k3/8/8/8/8/8/8/R3K3 b - - 0 1');
    expect(chess3d.timeout(t)).toEqual({ kind: 'won', winner: 'w', reason: 'timeout' });
    const u = fromFen('4k3/8/8/8/8/8/8/4K3 w - - 0 1');
    expect(chess3d.timeout(u).kind).toBe('draw');
  });

  it('never breaks the rules in random games', () => {
    const rnd = mulberry(3);
    for (let g = 0; g < 200; g++) {
      let s = chess3d.setup({ seed: g + 1 });
      for (let ply = 0; ply < 300 && chess3d.status(s).kind === 'playing'; ply++) {
        const moves = chess3d.legalMoves(s);
        expect(moves.length).toBeGreaterThan(0);
        s = chess3d.applyMove(s, moves[Math.floor(rnd() * moves.length)]);
      }
    }
  });
});
