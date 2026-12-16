import { describe, expect, it } from 'vitest';
import { sq } from '@rook-and-roll/engine';
import { isTap, squareToWorld, worldToSquare } from '../src/board3d/coords';

describe('board coordinates', () => {
  it('puts a1 and h8 on opposite corners, White at +z', () => {
    expect(squareToWorld(sq('a1'))).toEqual({ x: -3.5, z: 3.5 });
    expect(squareToWorld(sq('h8'))).toEqual({ x: 3.5, z: -3.5 });
  });

  it('turns every square into a point and back', () => {
    for (let s = 0; s < 64; s++) {
      const { x, z } = squareToWorld(s);
      expect(worldToSquare(x + 0.3, z - 0.3)).toBe(s);
    }
  });

  it('finds no square off the board', () => {
    expect(worldToSquare(5, 0)).toBeNull();
    expect(worldToSquare(0, -4.01)).toBeNull();
  });

  it('counts a pointer that moved under 6 px as a tap', () => {
    expect(isTap({ x: 0, y: 0 }, { x: 3, y: 4 })).toBe(true);
    expect(isTap({ x: 0, y: 0 }, { x: 6, y: 0 })).toBe(false);
  });
});
