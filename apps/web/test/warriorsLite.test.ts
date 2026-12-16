import { beforeAll, describe, expect, it } from 'vitest';
import { Mesh, Object3D, Vector3 } from 'three';
import type { Color, Kind } from '@rook-and-roll/engine';
import { PIECE_SETS } from '../src/board3d/sets';
import { loadWarriors } from './helpers/warriorsModels';

const set = PIECE_SETS.warriors;

function triangles(o: Object3D): number {
  let n = 0;
  o.traverse((c) => {
    if (c instanceof Mesh) n += (c.geometry.index ? c.geometry.index.count : c.geometry.attributes.position.count) / 3;
  });
  return n;
}

beforeAll(() => loadWarriors(true), 30000);

describe('Warriors lite models (Low quality, phones)', () => {
  it('keeps a full board well under half the High budget', () => {
    const army: Kind[] = ['k', 'q', 'r', 'r', 'b', 'b', 'n', 'n', ...Array<Kind>(8).fill('p')];
    const total = (['w', 'b'] as Color[]).reduce((sum, c) => sum + army.reduce((s, k) => s + triangles(set.build(k, c).root), 0), 0);
    expect(total).toBeLessThan(170_000);
  });

  it('still has every signature part and seats the knight on his horse', () => {
    expect(set.build('b', 'w').parts.bow_top).toBeDefined();
    expect(set.build('k', 'w').parts.crown).toBeDefined();
    const k = set.build('n', 'b');
    k.root.updateMatrixWorld(true);
    expect(k.parts.pelvis.getWorldPosition(new Vector3()).y).toBeGreaterThan(0.3);
  });
});
