import { beforeAll, describe, expect, it } from 'vitest';
import { Box3, Mesh, Object3D, Vector3 } from 'three';
import type { Color, Kind } from '@rook-and-roll/engine';
import { DEFAULT_SET, PIECE_SETS } from '../src/board3d/sets';
import type { Anim, Stage } from '../src/board3d/sets/types';
import type { SoundName } from '../src/game/sounds';
import { loadWarriors } from './helpers/warriorsModels';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { SOUND_NAMES } from '../src/board3d/sets/warriors';

const set = PIECE_SETS[DEFAULT_SET];
const KINDS: Kind[] = ['k', 'q', 'r', 'b', 'n', 'p'];
const COLORS: Color[] = ['w', 'b'];

const size = (o: Object3D) => new Box3().setFromObject(o).getSize(new Vector3());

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

/** Steps an animation at 60 fps; returns the seconds it took, or Infinity past 8 s. */
function run(a: Anim, tick?: (dt: number) => void): number {
  for (let t = 0; t < 8; t += 1 / 60) {
    tick?.(1 / 60);
    if (a.update(1 / 60)) return t;
  }
  return Infinity;
}

/** A stage that records the sounds a scene asks for, and which sound loops are still playing. */
function stage(): Stage & { heard: string[]; looping: Set<string> } {
  const heard: string[] = [];
  const looping = new Set<string>();
  return {
    scene: new Object3D(),
    sound: (n: SoundName) => heard.push(n),
    sample: (n, o) => {
      heard.push(n);
      if (!o?.loop) return () => {};
      looping.add(n);
      return () => looping.delete(n);
    },
    heard,
    looping,
  };
}

const NAME: Record<Kind, string> = { p: 'pawn', k: 'king', q: 'queen', b: 'archer', n: 'knight', r: 'rook' };

/** The scene's own effects (arrows, puffs, debris), as opposed to the pieces. */
const effects = (s: Stage) => s.scene.children.filter((c) => c.userData.fx).length;

beforeAll(loadWarriors, 30000);

describe('Warriors piece set', () => {
  it('is the default set and loads its models from files', () => {
    expect(DEFAULT_SET).toBe('warriors');
    expect(set.name).toBe('Warriors');
    expect(set.load).toBeTypeOf('function');
  });

  it('ships a recorded sound file for every sound its scenes play', () => {
    const files = set.sounds!();
    expect(Object.keys(files).sort()).toEqual([...SOUND_NAMES].sort());
    expect(SOUND_NAMES).toHaveLength(19);
    for (const name of SOUND_NAMES) {
      const path = fileURLToPath(new URL(`../public/sets/warriors/sounds/${name}.mp3`, import.meta.url));
      expect(existsSync(path), name).toBe(true);
      expect(files[name]).toMatch(new RegExp(`/sets/warriors/sounds/${name}\\.mp3$`));
    }
  });

  it('builds every piece in both colours, each a separate copy', () => {
    for (const k of KINDS) for (const c of COLORS) expect(set.build(k, c).parts.body).toBeDefined();
    expect(set.build('p', 'w').root).not.toBe(set.build('p', 'w').root);
  });

  it('dresses the two armies differently', () => {
    const colours = (c: Color) => {
      const out: string[] = [];
      set.build('k', c).root.traverse((o) => {
        if (o instanceof Mesh && !Array.isArray(o.material) && 'color' in o.material) out.push((o.material as { color: { getHexString(): string } }).color.getHexString());
      });
      return out.join();
    };
    expect(colours('w')).not.toBe(colours('b'));
  });

  it('makes the King the tallest soldier on foot and keeps everyone inside a square', () => {
    const s = Object.fromEntries(KINDS.map((k) => [k, size(set.build(k, 'w').root)]));
    for (const k of ['q', 'b', 'p'] as const) expect(s.k.y).toBeGreaterThan(s[k].y);
    for (const k of KINDS) {
      expect(s[k].y).toBeGreaterThan(0.4);
      expect(s[k].y).toBeLessThan(1.3);
      expect(Math.min(s[k].x, s[k].z)).toBeLessThan(1);
    }
  });

  it('gives each warrior its signature part', () => {
    expect(set.build('b', 'w').parts.bow_top).toBeDefined();
    expect(set.build('r', 'w').parts.barrel).toBeDefined();
    expect(set.build('n', 'w').parts.horse).toBeDefined();
    expect(set.build('k', 'w').parts.crown).toBeDefined();
    expect(set.build('k', 'w').parts.greatsword).toBeDefined();
    expect(set.build('q', 'w').parts.potion).toBeDefined();
    expect(set.build('p', 'w').parts.shield).toBeDefined();
  });

  it('keeps a full board under the triangle budget', () => {
    const army: Kind[] = ['k', 'q', 'r', 'r', 'b', 'b', 'n', 'n', ...Array<Kind>(8).fill('p')];
    const total = COLORS.reduce((sum, c) => sum + army.reduce((s, k) => s + triangles(set.build(k, c).root), 0), 0);
    expect(total).toBeLessThan(TRIANGLE_BUDGET);
  });

  it('plays each warrior\'s own footsteps while it walks, and stops them when it arrives or is cut short', () => {
    for (const kind of KINDS) {
      const st = stage();
      const p = set.build(kind, 'w');
      const walk = set.move(p, new Vector3(0, 0, 0), new Vector3(0, 0, -2), false, st);
      walk.update(1 / 60);
      walk.update(1 / 60);
      expect(st.looping.has(`walk-${NAME[kind]}`), kind).toBe(true);
      run(walk, (dt) => p.tick?.(dt));
      expect(st.looping.size, kind).toBe(0);
      const cut = set.move(p, new Vector3(0, 0, -2), new Vector3(0, 0, 0), false, st);
      cut.update(1 / 60);
      cut.update(1 / 60);
      cut.finish();
      expect(st.looping.size, kind).toBe(0);
    }
  });

  it('finishes a move on the target square, walking or leaping', () => {
    for (const kind of ['n', 'p', 'r'] as const) for (const leap of [false, true]) {
      const p = set.build(kind, 'w');
      const to = new Vector3(2, 0, -1);
      expect(run(set.move(p, new Vector3(0, 0, 0), to, leap, stage()), (dt) => p.tick?.(dt))).toBeLessThan(4);
      expect(p.root.position.distanceTo(to)).toBeLessThan(1e-6);
    }
  });

  it('plays every attack to the end, makes its sound and cleans up after itself', () => {
    for (const kind of KINDS) {
      const st = stage();
      const p = set.build(kind, 'b');
      const victim = set.build('p', 'w');
      const from = new Vector3(0, 0, 0);
      const target = new Vector3(0, 0, 3);
      victim.root.position.copy(target);
      st.scene.add(p.root, victim.root);
      const t = run(set.attack(p, from, target, ['b', 'r', 'q'].includes(kind), st, victim), (dt) => set.tick?.(dt));
      expect(t, kind).toBeLessThan(5);
      expect(st.heard, kind).toContain(`attack-${NAME[kind]}`);
      expect(st.looping.size, kind).toBe(0);
      expect(p.root.visible).toBe(true);
    }
  });

  it('gives every warrior its own death and leaves nothing behind once the dust settles', () => {
    for (const kind of KINDS.filter((k) => k !== 'k')) {
      const st = stage();
      const p = set.build(kind, 'w');
      st.scene.add(p.root);
      expect(run(set.die(p, st), (dt) => set.tick?.(dt)), kind).toBeLessThan(6);
      expect(p.root.visible, kind).toBe(false);
      expect(st.heard, kind).toContain(`defeat-${NAME[kind]}`);
      for (let i = 0; i < 600 && effects(st); i++) set.tick?.(1 / 60);
      expect(effects(st), kind).toBe(0);
    }
  });

  it('jumps straight to the end when finished early', () => {
    const p = set.build('p', 'w');
    const to = new Vector3(0, 0, -2);
    set.move(p, new Vector3(0, 0, 0), to, false, stage()).finish();
    expect(p.root.position.distanceTo(to)).toBeLessThan(1e-6);
    const st = stage();
    st.scene.add(p.root);
    const a = set.die(p, st);
    a.update(0.1);
    a.finish();
    expect(p.root.visible).toBe(false);
    set.reset?.();
    expect(effects(st)).toBe(0);
  });

  it('swaps a promoted pawn for its new piece', () => {
    const st = stage();
    const pawn = set.build('p', 'w');
    const queen = set.build('q', 'w');
    st.scene.add(pawn.root, queen.root);
    queen.root.visible = false;
    expect(run(set.promote(pawn, queen, st))).toBeLessThan(3);
    expect(pawn.root.visible).toBe(false);
    expect(queen.root.visible).toBe(true);
  });

  it('frightens the King in check, makes him yield at checkmate, and calms him again', () => {
    const st = stage();
    const king = set.build('k', 'w');
    st.scene.add(king.root);
    const sword = king.parts.greatsword;
    const crown = king.parts.crown;
    expect(run(set.react!(king, 'fear', st))).toBeLessThan(3);
    expect(st.heard).toContain('check');
    expect(run(set.react!(king, 'calm', st))).toBeLessThan(3);
    expect(run(set.react!(king, 'yield', st), (dt) => set.tick?.(dt))).toBeLessThan(5);
    expect(st.heard).toContain('checkmate');
    // He lets go of his sword and his crown falls off: neither is on him any more.
    const onKing = (o: Object3D) => {
      for (let x: Object3D | null = o; x; x = x.parent) if (x === king.root) return true;
      return false;
    };
    expect(onKing(sword) && onKing(crown) && sword.visible && crown.visible).toBe(false);
    // A new game (or an undo) clears the board and puts everything back.
    set.reset?.();
    set.pose!(king, 'calm');
    expect(onKing(sword)).toBe(true);
    expect(onKing(crown)).toBe(true);
  });
});

/** Triangles for all 32 pieces: what a mid-range phone can draw smoothly with skinning. */
const TRIANGLE_BUDGET = 350_000;

describe('Warriors knight', () => {
  it('sits the rider on top of his horse, not under it', () => {
    const k = set.build('n', 'w');
    k.root.updateMatrixWorld(true);
    const horseTop = new Box3().setFromObject(k.parts.horse.getObjectByName('saddle')!).max.y;
    const pelvis = k.parts.pelvis.getWorldPosition(new Vector3()).y;
    expect(pelvis).toBeGreaterThan(horseTop - 0.05);
    expect(pelvis).toBeLessThan(horseTop + 0.2);
  });
});
