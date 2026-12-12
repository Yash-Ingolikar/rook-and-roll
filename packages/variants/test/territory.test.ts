import { describe, expect, it } from 'vitest';
import { findMove, fromFen, sq, squareName, STANDARD_RULES, type ChessState, type Color } from '@rook-and-roll/engine';
import { territory, Territory } from '../src';
import { mulberry } from './helpers';

type State = Territory.TerritoryState;
const { setupTerritory, score, movesLeft, WIN_SQUARES, MOVE_LIMIT } = Territory;

/** A Territory state from a FEN, with optional owned squares and moves already played. */
function position(fen: string, owned: Partial<Record<Color, string[]>> = {}, ply = 0): State {
  const s = setupTerritory(fromFen(fen));
  for (const c of ['w', 'b'] as const) for (const n of owned[c] ?? []) s.owner[sq(n)] = c;
  return { ...s, ply };
}

function play(s: State, from: string, to: string, promotion?: 'q' | 'r' | 'b' | 'n'): State {
  const m = findMove(s, { from: sq(from), to: sq(to), promotion }, STANDARD_RULES);
  if (!m) throw new Error(`illegal ${from}-${to}`);
  return territory.applyMove(s, m);
}

const owned = (s: State, c: Color) =>
  s.owner.flatMap((o, i) => (o === c ? [squareName(i)] : [])).sort();

/** Fills `count` squares for a player, avoiding the listed squares. */
function fill(count: number, avoid: string[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < 64 && out.length < count; i++) if (!avoid.includes(squareName(i))) out.push(squareName(i));
  return out;
}

describe('claiming squares', () => {
  it('starts with no square owned, even under the pieces', () => {
    const s = territory.setup({ seed: 1 });
    expect(score(s)).toEqual({ w: 0, b: 0, free: 64 });
    expect(movesLeft(s, 'w')).toBe(MOVE_LIMIT);
  });

  it('claims only the landing square, not the squares passed over', () => {
    let s = territory.setup({ seed: 1 });
    s = play(s, 'e2', 'e4');
    expect(owned(s, 'w')).toEqual(['e4']);
    s = play(s, 'e7', 'e5');
    s = play(s, 'f1', 'c4');
    expect(owned(s, 'w')).toEqual(['c4', 'e4']);
    expect(owned(s, 'b')).toEqual(['e5']);
  });

  it('never changes the owner of a square, even by a capture there', () => {
    let s = position('4k3/8/8/3p4/4P3/8/8/4K3 b - - 0 1', { b: ['d5'] });
    s = play(s, 'd5', 'd4');
    s = play(s, 'e4', 'e5');
    s = play(s, 'e8', 'd7');
    expect(s.owner[sq('d5')]).toBe('b');
    s = position('4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1', { b: ['d5'] });
    s = play(s, 'e4', 'd5');
    expect(s.owner[sq('d5')]).toBe('b');
  });

  it('keeps a square owned when its owner moves away or lands there again', () => {
    let s = territory.setup({ seed: 1 });
    s = play(s, 'g1', 'f3');
    s = play(s, 'g8', 'f6');
    s = play(s, 'f3', 'g1');
    expect(owned(s, 'w')).toEqual(['f3', 'g1']);
  });

  it('castling claims both the King and the Rook landing squares', () => {
    const k = play(position('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1'), 'e1', 'g1');
    expect(owned(k, 'w')).toEqual(['f1', 'g1']);
    const q = play(position('r3k2r/8/8/8/8/8/8/R3K2R b KQkq - 0 1'), 'e8', 'c8');
    expect(owned(q, 'b')).toEqual(['c8', 'd8']);
  });

  it('en passant claims the landing square; promotion claims the promotion square', () => {
    let s = position('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1');
    s = play(s, 'e5', 'd6');
    expect(owned(s, 'w')).toEqual(['d6']);
    const p = play(position('4k3/1P6/8/8/8/8/8/4K3 w - - 0 1'), 'b7', 'b8', 'n');
    expect(owned(p, 'w')).toEqual(['b8']);
  });
});

describe('winning and ending', () => {
  it('owning 33 squares wins at once', () => {
    const fen = '4k3/8/8/8/8/8/3P4/4K3 w - - 0 1';
    const s = position(fen, { w: fill(WIN_SQUARES - 1, ['d3', 'd4', 'd2', 'e1', 'e8']) });
    expect(territory.status(s)).toEqual({ kind: 'playing', check: false });
    const after = play(s, 'd2', 'd3');
    expect(score(after).w).toBe(WIN_SQUARES);
    expect(territory.status(after)).toEqual({ kind: 'won', winner: 'w', reason: 'capturing 33 squares' });
    expect(territory.legalMoves(after)).toEqual([]);
  });

  it('checkmate wins at once, whatever the score', () => {
    let s = territory.setup({ seed: 1 });
    for (const [a, b] of [['f2', 'f3'], ['e7', 'e5'], ['g2', 'g4'], ['d8', 'h4']]) s = play(s, a, b);
    expect(territory.status(s)).toEqual({ kind: 'won', winner: 'b', reason: 'checkmate' });
  });

  it('at the move limit, more squares wins', () => {
    const s = position('4k3/8/8/8/8/8/8/4K3 w - - 0 1', { w: ['a1', 'a2', 'a3'], b: ['h8', 'h7'] }, 2 * MOVE_LIMIT);
    expect(territory.status(s)).toEqual({ kind: 'won', winner: 'w', reason: 'more squares at the move limit' });
  });

  it('at the move limit with equal squares, more material wins, else it is a draw', () => {
    const owners = { w: ['a1', 'a2'], b: ['h8', 'h7'] };
    const mat = position('4k3/8/8/8/8/8/8/R3K3 w - - 0 1', owners, 2 * MOVE_LIMIT);
    expect(territory.status(mat)).toEqual({ kind: 'won', winner: 'w', reason: 'more material at the move limit' });
    // Knight (3) against bishop (3): equal.
    const even = position('4kb2/8/8/8/8/8/8/1N2K3 w - - 0 1', owners, 2 * MOVE_LIMIT);
    expect(territory.status(even).kind).toBe('draw');
  });

  it('counts 50 moves each: the game goes on until Black has made the 50th move', () => {
    const s = position('4k3/8/8/8/8/8/8/4K3 b - - 0 1', {}, 2 * MOVE_LIMIT - 1);
    expect(movesLeft(s, 'b')).toBe(1);
    expect(movesLeft(s, 'w')).toBe(0);
    expect(territory.status(s).kind).toBe('playing');
    // Black's 50th move claims d8, the only owned square, so Black wins on squares.
    const end = play(s, 'e8', 'd8');
    expect(territory.status(end)).toEqual({ kind: 'won', winner: 'b', reason: 'more squares at the move limit' });
  });

  it('stalemate is a draw', () => {
    const s = position('k7/2Q5/1K6/8/8/8/8/8 b - - 0 1');
    expect(territory.status(s)).toEqual({ kind: 'draw', reason: 'stalemate' });
  });

  it('has no repetition, 50-move or too-few-pieces draws', () => {
    // Two lone Kings, long past the chess 50-move rule.
    let s = position('4k3/8/8/8/8/8/8/4K3 w - - 120 1');
    expect(territory.status(s).kind).toBe('playing');
    for (let i = 0; i < 3; i++) {
      s = play(s, 'e1', 'd1');
      s = play(s, 'e8', 'd8');
      s = play(s, 'd1', 'e1');
      s = play(s, 'd8', 'e8');
    }
    expect(territory.status(s).kind).toBe('playing');
  });

  it('running out of time loses, even against a lone King', () => {
    expect(territory.timeout(position('4k3/8/8/8/8/8/8/4K3 w - - 0 1'))).toEqual({ kind: 'won', winner: 'b', reason: 'timeout' });
  });
});

describe('golden rules (random games)', () => {
  it('owners never change, scores only grow, and every game ends by the move limit', () => {
    const rand = mulberry(7);
    for (let g = 0; g < 30; g++) {
      let s = territory.setup({ seed: g });
      let plies = 0;
      while (territory.status(s).kind === 'playing') {
        const moves = territory.legalMoves(s);
        const m = moves[Math.floor(rand() * moves.length)];
        const next = territory.applyMove(s, m);
        for (let i = 0; i < 64; i++) if (s.owner[i]) expect(next.owner[i]).toBe(s.owner[i]);
        const a = score(s);
        const b = score(next);
        expect(b[m.color]).toBeGreaterThanOrEqual(a[m.color]);
        expect(b[m.color === 'w' ? 'b' : 'w']).toBe(a[m.color === 'w' ? 'b' : 'w']);
        expect(next.owner[m.to]).not.toBeNull();
        s = next;
        plies++;
      }
      expect(plies).toBeLessThanOrEqual(2 * MOVE_LIMIT);
    }
  });

  it('prefers positions with more squares in its evaluation', () => {
    const base: ChessState = fromFen('4k3/8/8/8/8/8/8/4K3 w - - 0 1');
    const ahead = { ...setupTerritory(base) };
    ahead.owner = ahead.owner.slice();
    ahead.owner[0] = 'w';
    expect(territory.bot.evaluate(ahead, 'w')).toBeGreaterThan(0);
    expect(territory.bot.evaluate(ahead, 'b')).toBeLessThan(0);
  });
});
