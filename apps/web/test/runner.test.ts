import { beforeAll, describe, expect, it } from 'vitest';
import { Group, type Object3D } from 'three';
import { applyChessMove, findMove, fromFen, sq, START_FEN, type ChessState, type Kind } from '@rook-and-roll/engine';
import { moods, quicken, SceneRunner } from '../src/board3d/runner';
import type { AnimStep } from '../src/board3d/plan';
import { squareToWorld } from '../src/board3d/coords';
import { PIECE_SETS } from '../src/board3d/sets';
import { loadWarriors } from './helpers/warriorsModels';

beforeAll(loadWarriors, 30000);

function play(s: ChessState, from: string, to: string, promotion?: Exclude<Kind, 'p' | 'k'>) {
  const move = findMove(s, { from: sq(from), to: sq(to), promotion })!;
  return { move, state: applyChessMove(s, move) };
}

/** Runs frames until the scene is idle (or 20 s pass). */
function settle(r: SceneRunner, fast = false) {
  for (let i = 0; i < 1200 && r.tick(1 / 60, fast); i++);
  expect(r.busy).toBe(false);
}

/** Every piece on the board has one visible model standing on its square, and nothing else but fading effects is in the scene. */
function expectMatches(r: SceneRunner, group: Group, s: ChessState) {
  const pieces = s.board.flatMap((p, i) => (p ? [{ p, i }] : []));
  expect(group.children.filter((c) => !c.userData.fx && !c.userData.keep)).toHaveLength(pieces.length);
  for (const { p, i } of pieces) {
    const m = r.models.get(p.id)!;
    expect(m.kind).toBe(p.kind);
    expect(m.root.visible).toBe(true);
    const w = squareToWorld(i);
    expect(m.root.position.x).toBeCloseTo(w.x);
    expect(m.root.position.z).toBeCloseTo(w.z);
    expect(m.root.position.y).toBeCloseTo(0);
  }
}

const setup = () => {
  const group = new Group();
  const r = new SceneRunner(group, PIECE_SETS.warriors);
  return { group, r };
};

describe('3D scene runner', () => {
  it('builds the starting army on its squares', () => {
    const { group, r } = setup();
    const s = fromFen(START_FEN);
    r.show(s, null, true);
    expect(r.busy).toBe(false);
    expectMatches(r, group, s);
  });

  it('animates a move, then stands the piece on its new square', () => {
    const { group, r } = setup();
    const s = fromFen(START_FEN);
    r.show(s, null, true);
    const { move, state } = play(s, 'e2', 'e4');
    r.show(state, move, true);
    expect(r.busy).toBe(true);
    settle(r);
    expectMatches(r, group, state);
  });

  it('removes a captured piece and cleans up every effect', () => {
    const { group, r } = setup();
    let s = fromFen('4k3/8/8/4p3/8/2B5/8/4K3 w - - 0 1');
    r.show(s, null, true);
    const next = play(s, 'c3', 'e5');
    r.show(next.state, next.move, true);
    settle(r);
    expectMatches(r, group, next.state);
    s = next.state;
  });

  it('walks to footsteps and silences them when an undo cuts the walk short', () => {
    const looping = new Set<string>();
    const r = new SceneRunner(new Group(), PIECE_SETS.warriors, () => {}, (n, o) => {
      if (!o?.loop) return () => {};
      looping.add(n);
      return () => looping.delete(n);
    });
    const s = fromFen(START_FEN);
    r.show(s, null, true);
    const { move, state } = play(s, 'e2', 'e4');
    r.show(state, move, true);
    for (let i = 0; i < 10; i++) r.tick(1 / 60, false);
    expect(looping.has('walk-pawn')).toBe(true);
    r.show(s, null, true);
    expect(looping.size).toBe(0);
  });

  it('snaps straight back on undo in the middle of a capture', () => {
    const { group, r } = setup();
    const s = fromFen('4k3/8/8/4p3/8/2B5/8/4K3 w - - 0 1');
    r.show(s, null, true);
    const next = play(s, 'c3', 'e5');
    r.show(next.state, next.move, true);
    for (let i = 0; i < 20; i++) r.tick(1 / 60, false); // the arrow is in the air
    r.show(s, null, true);
    expect(r.busy).toBe(false);
    expectMatches(r, group, s);
  });

  it('plays moves that arrive during an animation in order', () => {
    const { group, r } = setup();
    let s = fromFen(START_FEN);
    r.show(s, null, true);
    for (const [a, b] of [['e2', 'e4'], ['d7', 'd5'], ['e4', 'd5']]) {
      const n = play(s, a, b);
      r.show(n.state, n.move, true);
      s = n.state;
    }
    settle(r);
    expectMatches(r, group, s);
  });

  it('turns a promoted pawn into its new piece', () => {
    const { group, r } = setup();
    const s = fromFen('3rk3/4P3/8/8/8/8/8/4K3 w - - 0 1');
    r.show(s, null, true);
    const n = play(s, 'e7', 'd8', 'q');
    r.show(n.state, n.move, true);
    settle(r);
    expectMatches(r, group, n.state);
  });

  it('jumps without animating when animations are off', () => {
    const { group, r } = setup();
    const s = fromFen(START_FEN);
    r.show(s, null, false);
    const n = play(s, 'g1', 'f3');
    r.show(n.state, n.move, false);
    expect(r.busy).toBe(false);
    expectMatches(r, group, n.state);
  });

  it('finds which piece a mesh belongs to', () => {
    const { r } = setup();
    const s = fromFen(START_FEN);
    r.show(s, null, true);
    const king = r.models.get(s.board[sq('e1')]!.id)!;
    expect(r.idOf(king.parts.crown)).toBe(s.board[sq('e1')]!.id);
  });

  it('snaps back on undo when given the real last move, without throwing', () => {
    const { group, r } = setup();
    const s0 = fromFen(START_FEN);
    r.show(s0, null, true);
    const a = play(s0, 'e2', 'e4');
    r.show(a.state, a.move, true);
    const b = play(a.state, 'e7', 'e5');
    r.show(b.state, b.move, true);
    // Undo: back to the position after e4, whose last move is e4 itself.
    expect(() => r.show(a.state, a.move, true)).not.toThrow();
    expect(r.busy).toBe(false);
    expectMatches(r, group, a.state);
  });

  it('jumps without throwing when a reconnect skips several moves', () => {
    const { group, r } = setup();
    const s0 = fromFen(START_FEN);
    r.show(s0, null, true);
    const a = play(s0, 'e2', 'e4');
    const b = play(a.state, 'e7', 'e5');
    const c = play(b.state, 'g1', 'f3');
    expect(() => r.show(c.state, c.move, true)).not.toThrow();
    expect(r.busy).toBe(false);
    expectMatches(r, group, c.state);
  });

  it('rebuilds every piece once when the piece set changes', () => {
    const { group, r } = setup();
    const s = fromFen(START_FEN);
    r.show(s, null, true);
    r.useSet({ ...PIECE_SETS.warriors, id: 'copy' });
    expectMatches(r, group, s);
  });

  it('reads each King\'s mood from the position: calm, in check, or checkmated', () => {
    expect(moods(fromFen(START_FEN))).toEqual({ w: 'calm', b: 'calm' });
    expect(moods(fromFen('4k3/8/8/8/8/8/8/R3K2r w - - 0 1'))).toEqual({ w: 'fear', b: 'calm' });
    // Fool's mate: White is checkmated.
    expect(moods(fromFen('rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3'))).toEqual({ w: 'yield', b: 'calm' });
  });

  it('frightens the King when a move gives check, and gives him back his sword and crown on undo after mate', () => {
    const sounds: string[] = [];
    const group = new Group();
    const r = new SceneRunner(group, PIECE_SETS.warriors, (n) => sounds.push(n), (n) => {
      sounds.push(n);
      return () => {};
    });
    const s0 = fromFen('rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2');
    r.show(s0, null, true);
    const mate = play(s0, 'd8', 'h4');
    r.show(mate.state, mate.move, true);
    settle(r);
    expect(sounds).toContain('checkmate');
    const king = r.models.get(s0.board[sq('e1')]!.id)!;
    r.show(s0, null, true);
    let on = false;
    for (let x: Object3D | null = king.parts.crown; x; x = x.parent) if (x === king.root) on = true;
    expect(on).toBe(true);
    expectMatches(r, group, s0);
  });

  it('lets the winner step in while the loser falls in quick captures, and keeps the full scene in cinematic ones', () => {
    const plan: AnimStep[][] = [
      [{ kind: 'attack', id: 'a', from: 0, target: 9, victimId: 'v', ranged: false }],
      [{ kind: 'die', id: 'v' }],
      [{ kind: 'move', id: 'a', from: 0, to: 9 }],
    ];
    quicken(plan);
    expect(plan).toHaveLength(2);
    expect(plan[1].map((s) => s.kind)).toEqual(['die', 'move']);
    expect((plan[1][1] as { delay?: number }).delay).toBeGreaterThan(0);

    const timeFor = (cinematic: boolean) => {
      const r = new SceneRunner(new Group(), PIECE_SETS.warriors);
      r.cinematic = cinematic;
      const s = fromFen('4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1');
      r.show(s, null, true);
      const n = play(s, 'e4', 'd5');
      r.show(n.state, n.move, true);
      let frames = 0;
      while (r.tick(1 / 60, false) && frames < 1200) frames++;
      return frames / 60;
    };
    const quick = timeFor(false);
    expect(quick).toBeLessThan(3.2);
    expect(timeFor(true)).toBeGreaterThan(quick + 1);
  });

  it('never adds or removes lights during a fight (that would stall the game while shaders rebuild)', () => {
    const { group, r } = setup();
    const lights = () => {
      let n = 0;
      group.traverse((o) => {
        if ((o as { isLight?: boolean }).isLight) n++;
      });
      return n;
    };
    const s = fromFen('4k3/8/8/8/8/8/8/R2nK3 w - - 0 1');
    r.show(s, null, true);
    const before = lights();
    const n = play(s, 'a1', 'd1');
    r.show(n.state, n.move, true);
    for (let i = 0; i < 600 && r.tick(1 / 60, false); i++) expect(lights()).toBe(before);
  });
});
