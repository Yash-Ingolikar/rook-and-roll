import { describe, expect, it } from 'vitest';
import { applyChessMove, findMove, fromFen, sq, START_FEN, type ChessState, type Kind } from '@rook-and-roll/engine';
import { planMove } from '../src/board3d/plan';

function step(state: ChessState, from: string, to: string, promotion?: Exclude<Kind, 'p' | 'k'>) {
  const move = findMove(state, { from: sq(from), to: sq(to), promotion })!;
  expect(move).toBeTruthy();
  const after = applyChessMove(state, move);
  return { move, after, plan: planMove(state.board, move, after.board) };
}
const idAt = (s: ChessState, name: string) => s.board[sq(name)]!.id;

describe('planning animations', () => {
  it('plays a quiet move as one move step', () => {
    const s = fromFen(START_FEN);
    const { plan } = step(s, 'e2', 'e4');
    expect(plan).toEqual([[{ kind: 'move', id: idAt(s, 'e2'), from: sq('e2'), to: sq('e4') }]]);
  });

  it('plays a knight capture as attack, death, then a leap', () => {
    const s = fromFen('4k3/8/8/4p3/8/5N2/8/4K3 w - - 0 1');
    const { plan } = step(s, 'f3', 'e5');
    expect(plan).toEqual([
      [{ kind: 'attack', id: idAt(s, 'f3'), from: sq('f3'), target: sq('e5'), victimId: idAt(s, 'e5'), ranged: false }],
      [{ kind: 'die', id: idAt(s, 'e5') }],
      [{ kind: 'move', id: idAt(s, 'f3'), from: sq('f3'), to: sq('e5'), leap: true }],
    ]);
  });

  it('lets the archer (bishop) shoot from range', () => {
    const s = fromFen('4k3/8/8/4p3/8/2B5/8/4K3 w - - 0 1');
    expect(step(s, 'c3', 'e5').plan[0][0]).toMatchObject({ kind: 'attack', ranged: true });
  });

  it('lets the cannon (rook) fire from range', () => {
    const s = fromFen('4k3/8/8/8/8/8/8/R2nK3 w - - 0 1');
    expect(step(s, 'a1', 'd1').plan[0][0]).toMatchObject({ kind: 'attack', ranged: true });
  });

  it('lets the Queen throw her potion from range', () => {
    const t = fromFen('4k3/8/8/4p3/8/8/1Q6/4K3 w - - 0 1');
    expect(step(t, 'b2', 'e5').plan[0][0]).toMatchObject({ kind: 'attack', ranged: true });
  });

  it('moves King and Rook together when castling', () => {
    const s = fromFen('4k3/8/8/8/8/8/8/4K2R w K - 0 1');
    const { plan } = step(s, 'e1', 'g1');
    expect(plan).toHaveLength(1);
    expect(plan[0]).toEqual(
      expect.arrayContaining([
        { kind: 'move', id: idAt(s, 'e1'), from: sq('e1'), to: sq('g1') },
        { kind: 'move', id: idAt(s, 'h1'), from: sq('h1'), to: sq('f1') },
      ]),
    );
  });

  it('kills the passed pawn en passant, not a piece on the target square', () => {
    let s = fromFen('4k3/3p4/8/4P3/8/8/8/4K3 b - - 0 1');
    s = applyChessMove(s, findMove(s, { from: sq('d7'), to: sq('d5') })!);
    const victim = idAt(s, 'd5');
    const { plan } = step(s, 'e5', 'd6');
    expect(plan[0][0]).toMatchObject({ kind: 'attack', target: sq('d5'), victimId: victim });
    expect(plan[1]).toEqual([{ kind: 'die', id: victim }]);
    expect(plan[2][0]).toMatchObject({ kind: 'move', from: sq('e5'), to: sq('d6') });
  });

  it('promotes after a capture on the last rank', () => {
    const s = fromFen('3rk3/4P3/8/8/8/8/8/4K3 w - - 0 1');
    const pawn = idAt(s, 'e7');
    const { plan } = step(s, 'e7', 'd8', 'q');
    expect(plan.map((phase) => phase[0].kind)).toEqual(['attack', 'die', 'move', 'promote']);
    expect(plan[3]).toEqual([{ kind: 'promote', id: pawn, into: 'q' }]);
  });
});
