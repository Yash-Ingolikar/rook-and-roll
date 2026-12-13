import { describe, expect, it } from 'vitest';
import { Group } from 'three';
import { applyChessMove, findMove, fromFen, sq, START_FEN, type ChessState, type Kind } from '@rook-and-roll/engine';
import { SceneRunner } from '../src/board3d/runner';
import { squareToWorld } from '../src/board3d/coords';
import { PIECE_SETS } from '../src/board3d/sets';

function play(s: ChessState, from: string, to: string, promotion?: Exclude<Kind, 'p' | 'k'>) {
  const move = findMove(s, { from: sq(from), to: sq(to), promotion })!;
  return { move, state: applyChessMove(s, move) };
}

/** Runs frames until the scene is idle (or 10 s pass). */
function settle(r: SceneRunner, fast = false) {
  for (let i = 0; i < 600 && r.tick(1 / 60, fast); i++);
  expect(r.busy).toBe(false);
}

/** Every piece on the board has one visible model standing on its square, and nothing else is in the scene. */
function expectMatches(r: SceneRunner, group: Group, s: ChessState) {
  const pieces = s.board.flatMap((p, i) => (p ? [{ p, i }] : []));
  expect(group.children).toHaveLength(pieces.length);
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
    expect(r.idOf(king.parts.crown.children[0])).toBe(s.board[sq('e1')]!.id);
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
});

