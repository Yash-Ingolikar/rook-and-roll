import { describe, expect, it } from 'vitest';
import { Box3, Mesh, Object3D, Vector3 } from 'three';
import type { Color, Kind } from '@rook-and-roll/engine';
import { DEFAULT_SET, PIECE_SETS } from '../src/board3d/sets';
import type { Anim } from '../src/board3d/sets/types';

const set = PIECE_SETS[DEFAULT_SET];
const KINDS: Kind[] = ['k', 'q', 'r', 'b', 'n', 'p'];
const COLORS: Color[] = ['w', 'b'];

const height = (o: Object3D) => new Box3().setFromObject(o).getSize(new Vector3()).y;

function triangles(o: Object3D): number {
  let n = 0;
  o.traverse((c) => {
    if (c instanceof Mesh) {
      const g = c.geometry;
      n += (g.index ? g.index.count : g.attributes.position.count) / 3;
    }
  });
  return n;
}

/** Steps an animation at 60 fps; returns the seconds it took, or Infinity past 3 s. */
function run(a: Anim): number {
  for (let t = 0; t < 3; t += 1 / 60) if (a.update(1 / 60)) return t;
  return Infinity;
}

describe('Warriors piece set', () => {
  it('is the default set', () => {
    expect(DEFAULT_SET).toBe('warriors');
    expect(set.name).toBe('Warriors');
  });

  it('builds every piece in both colours with a body', () => {
    for (const k of KINDS) for (const c of COLORS) expect(set.build(k, c).parts.body).toBeDefined();
  });

  it('makes the King tallest and the Swordsman shortest, all between 0.55 and 0.95', () => {
    const h = Object.fromEntries(KINDS.map((k) => [k, height(set.build(k, 'w').root)]));
    for (const k of KINDS) {
      expect(h[k]).toBeGreaterThan(0.55);
      expect(h[k]).toBeLessThan(0.95);
    }
    for (const k of KINDS.filter((k) => k !== 'k')) expect(h.k).toBeGreaterThan(h[k]);
    for (const k of KINDS.filter((k) => k !== 'p')) expect(h.p).toBeLessThan(h[k]);
  });

  it('gives each warrior its signature part', () => {
    expect(set.build('b', 'w').parts.bow).toBeDefined();
    expect(set.build('r', 'w').parts.barrel).toBeDefined();
    expect(set.build('n', 'w').parts.horse).toBeDefined();
    expect(set.build('k', 'w').parts.crown).toBeDefined();
    expect(set.build('q', 'w').parts.crown).toBeDefined();
    expect(set.build('p', 'w').parts.shield).toBeDefined();
  });

  it('keeps a full army under 30,000 triangles', () => {
    const army: Kind[] = ['k', 'q', 'r', 'r', 'b', 'b', 'n', 'n', ...Array<Kind>(8).fill('p')];
    const total = COLORS.reduce((sum, c) => sum + army.reduce((s, k) => s + triangles(set.build(k, c).root), 0), 0);
    expect(total).toBeLessThan(30000);
  });

  it('finishes a move on the target square, walking or leaping', () => {
    for (const leap of [false, true]) {
      const p = set.build('n', 'w');
      const to = new Vector3(2, 0, -1);
      expect(run(set.move(p, new Vector3(0, 0, 0), to, leap))).toBeLessThan(1);
      expect(p.root.position.distanceTo(to)).toBeLessThan(1e-6);
    }
  });

  it('plays melee and ranged attacks to the end within 1.5 s and returns the attacker home', () => {
    const scene = new Object3D();
    for (const [kind, ranged] of [['p', false], ['b', true], ['r', true]] as const) {
      const p = set.build(kind, 'b');
      const from = new Vector3(0, 0, 0);
      p.root.position.copy(from);
      scene.add(p.root);
      const before = scene.children.length;
      expect(run(set.attack(p, from, new Vector3(0, 0, 3), ranged, scene))).toBeLessThan(1.5);
      expect(p.root.position.distanceTo(from)).toBeLessThan(1e-6);
      // Arrows and cannonballs are removed when they land.
      expect(scene.children.length).toBe(before);
    }
  });

  it('knocks the victim over and makes it vanish in a puff', () => {
    const scene = new Object3D();
    const p = set.build('q', 'w');
    scene.add(p.root);
    expect(run(set.die(p, scene))).toBeLessThan(1.5);
    expect(p.root.visible).toBe(false);
    expect(scene.children).toEqual([p.root]);
  });

  it('jumps straight to the end when finished early', () => {
    const p = set.build('p', 'w');
    const to = new Vector3(0, 0, -2);
    set.move(p, new Vector3(0, 0, 0), to, false).finish();
    expect(p.root.position.distanceTo(to)).toBeLessThan(1e-6);
    const scene = new Object3D();
    scene.add(p.root);
    const a = set.die(p, scene);
    a.update(0.1);
    a.finish();
    expect(p.root.visible).toBe(false);
    expect(scene.children).toEqual([p.root]);
  });

  it('swaps a promoted pawn for its new piece', () => {
    const scene = new Object3D();
    const pawn = set.build('p', 'w');
    const queen = set.build('q', 'w');
    scene.add(pawn.root, queen.root);
    queen.root.visible = false;
    expect(run(set.promote(pawn, queen))).toBeLessThan(1.5);
    expect(pawn.root.visible).toBe(false);
    expect(queen.root.visible).toBe(true);
  });
});
