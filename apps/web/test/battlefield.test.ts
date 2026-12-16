import { describe, expect, it } from 'vitest';
import { tileSquare } from '../src/board3d/battlefield';
import { squareToWorld } from '../src/board3d/coords';

describe('battlefield board', () => {
  it('colours squares like a real board: a1 dark, h1 light, each Queen on her own colour', () => {
    const light = (name: string) => {
      const file = name.charCodeAt(0) - 97;
      const rank = Number(name[1]) - 1;
      const w = squareToWorld(rank * 8 + file);
      return tileSquare(w.x, w.z).light;
    };
    expect(light('a1')).toBe(false);
    expect(light('h1')).toBe(true);
    expect(light('d1')).toBe(true); // White Queen on light
    expect(light('d8')).toBe(false); // Black Queen on dark
    expect(light('e1')).toBe(false);
    expect(light('h8')).toBe(false);
  });
});
