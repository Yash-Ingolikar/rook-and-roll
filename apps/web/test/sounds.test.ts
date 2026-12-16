import { describe, expect, it } from 'vitest';
import { applyChessMove, findMove, fromFen, sq } from '@rook-and-roll/engine';
import { chess3dMoveSounds } from '../src/game/sounds';

// Rook takes on e8 with check: 1. Rxe8+.
const before = fromFen('4r1k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1');
const move = findMove(before, { from: sq('e1'), to: sq('e8') })!;
const after = applyChessMove(before, move);

describe('3D Chess move sounds', () => {
  it('leaves captures and checks to the scene when it is animated (its own clips play)', () => {
    expect(chess3dMoveSounds(before.board, after.board, move, true, true)).toEqual([]);
  });

  it('plays the fight and the check in one go when the scene is not animated', () => {
    expect(chess3dMoveSounds(before.board, after.board, move, true, false)).toEqual(['boom', 'check']);
  });
});
