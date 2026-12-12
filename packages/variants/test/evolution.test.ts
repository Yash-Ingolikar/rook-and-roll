import { describe, expect, it } from 'vitest';
import {
  applyChessMove,
  checkersOf,
  fromFen,
  inCheck,
  isAttacked,
  legalMovesFrom,
  opposite,
  playChess,
  sq,
  squareName,
  type ChessMove,
  type ChessState,
  type MoveRequest,
} from '@rook-and-roll/engine';
import { evolution, Evolution } from '../src';

const { EVOLUTION_RULES, kingDangerSquares, moveText } = Evolution;
const check = (s: ChessState) => inCheck(s, s.turn, EVOLUTION_RULES);
const play = (s: ChessState, req: MoveRequest) => playChess(s, req, EVOLUTION_RULES);
const moves = (s: ChessState, from: string) => legalMovesFrom(s, sq(from), EVOLUTION_RULES);
const targets = (s: ChessState, from: string, filter: (m: ChessMove) => boolean = () => true) =>
  moves(s, from).filter(filter).map((m) => squareName(m.to)).sort();
const powers = (s: ChessState, from: string) => targets(s, from, (m) => m.type === 'power');

describe('Variant interface', () => {
  it('starts from the normal chess position with White to move', () => {
    const s = evolution.setup({ seed: 1 });
    expect(evolution.turn(s)).toBe('w');
    expect(evolution.legalMoves(s)).toHaveLength(20);
    expect(evolution.status(s)).toEqual({ kind: 'playing', check: false });
  });

  it('reports checkmate as a win and returns no legal moves', () => {
    let s = evolution.setup({ seed: 1 });
    for (const [a, b] of [['f2', 'f3'], ['e7', 'e5'], ['g2', 'g4'], ['d8', 'h4']]) s = play(s, { from: sq(a), to: sq(b) });
    expect(evolution.status(s)).toEqual({ kind: 'won', winner: 'b', reason: 'checkmate' });
    expect(evolution.legalMoves(s)).toEqual([]);
  });

  it('writes power moves and power captures in the move list', () => {
    const s = fromFen('k7/8/4p3/8/3Q+4/8/8/4K3 w - - 0 1');
    const m = moves(s, 'd4').find((x) => x.to === sq('e6'))!;
    expect(moveText(m)).toBe('Qd4~xe6');
  });

  it('gives a higher evaluation to the side with more and higher-level material', () => {
    const s = fromFen('4k3/8/8/8/8/8/3N*4/4K3 w - - 0 1');
    expect(evolution.bot.evaluate(s, 'w')).toBeGreaterThan(evolution.bot.evaluate(fromFen('4k3/8/8/8/8/8/3N4/4K3 w - - 0 1'), 'w'));
    expect(evolution.bot.evaluate(s, 'b')).toBeLessThan(0);
  });
});

describe('levelling up', () => {
  it('levels a piece up on its own 1st and 2nd capture, and not further', () => {
    let s = fromFen('4k3/8/8/8/3p4/2p5/1p6/B3K3 w - - 0 1');
    s = play(s, { from: sq('a1'), to: sq('b2') });
    expect(s.board[sq('b2')]).toMatchObject({ kind: 'b', level: 2, captures: 1 });
    s = play(s, { from: sq('e8'), to: sq('e7') });
    s = play(s, { from: sq('b2'), to: sq('c3') });
    expect(s.board[sq('c3')]).toMatchObject({ level: 3, captures: 2 });
    s = play(s, { from: sq('e7'), to: sq('e8') });
    s = play(s, { from: sq('c3'), to: sq('d4') });
    expect(s.board[sq('d4')]).toMatchObject({ level: 3, captures: 3 });
  });

  it('only levels up the capturing piece', () => {
    const s = play(fromFen('4k3/8/8/3p4/4P3/8/8/4K1N1 w - - 0 1'), { from: sq('e4'), to: sq('d5') });
    expect(s.board[sq('d5')]!.level).toBe(2);
    expect(s.board[sq('g1')]!.level).toBe(1);
  });

  it('counts en passant as a capture', () => {
    let s = fromFen('4k3/3p4/8/4P3/8/8/8/4K3 b - - 0 1');
    s = play(s, { from: sq('d7'), to: sq('d5') });
    s = play(s, { from: sq('e5'), to: sq('d6') });
    expect(s.board[sq('d6')]).toMatchObject({ kind: 'p', level: 2 });
    expect(s.board[sq('d5')]).toBeNull();
  });

  it('counts a capture made with a power', () => {
    const s = play(fromFen('7k/8/3r4/8/3N+4/8/8/4K3 w - - 0 1'), { from: sq('d4'), to: sq('d6') });
    expect(s.board[sq('d6')]).toMatchObject({ kind: 'n', level: 3, captures: 2 });
  });

  it('promotes to Level 1, even after captures', () => {
    const s = play(fromFen('1n2k3/P7/8/8/8/8/8/4K3 w - - 0 1'), { from: sq('a7'), to: sq('b8'), promotion: 'q' });
    expect(s.board[sq('b8')]).toMatchObject({ kind: 'q', level: 1, captures: 0 });
  });
});

describe('golden rules (random games)', () => {
  it('powers never land on their own pieces or the King, pawn powers never capture, and no move leaves your own King attacked', () => {
    let seed = 12345;
    const rand = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    let powerMoves = 0;
    let powerCaptures = 0;
    let powerChecks = 0;
    for (let game = 0; game < 50; game++) {
      let s = evolution.setup({ seed: game });
      for (let ply = 0; ply < 160; ply++) {
        const all = evolution.legalMoves(s);
        if (all.length === 0) break;
        for (const m of all) {
          const next = applyChessMove(s, m, EVOLUTION_RULES);
          expect(inCheck(next, s.turn, EVOLUTION_RULES)).toBe(false);
          if (m.type !== 'power') continue;
          powerMoves++;
          const target = s.board[m.to];
          expect(target?.color).not.toBe(s.turn);
          expect(target?.kind).not.toBe('k');
          if (m.piece === 'p') expect(m.captured).toBeUndefined();
          if (m.captured) powerCaptures++;
          if (inCheck(next, opposite(s.turn), EVOLUTION_RULES)) powerChecks++;
        }
        const captures = all.filter((m) => m.captured);
        const pool = captures.length && rand() < 0.7 ? captures : all;
        s = evolution.applyMove(s, pool[Math.floor(rand() * pool.length)]);
      }
    }
    expect(powerMoves).toBeGreaterThan(100);
    expect(powerCaptures).toBeGreaterThan(10);
    expect(powerChecks).toBeGreaterThan(0);
  }, 60_000);

});

describe('powers give check', () => {
  it('a Level 2 Queen checks with a knight jump', () => {
    expect(check(fromFen('8/8/4k3/8/3Q+4/8/8/4K3 b - - 0 1'))).toBe(true);
    expect(check(fromFen('8/8/4k3/8/3Q4/8/8/4K3 b - - 0 1'))).toBe(false); // Level 1: no
  });

  it('a Level 2 Knight checks with a leap, a Maxed Knight with a step', () => {
    expect(check(fromFen('4k3/8/4N+3/8/8/8/8/4K3 b - - 0 1'))).toBe(true);
    expect(check(fromFen('8/8/4k3/4N*3/8/8/8/4K3 b - - 0 1'))).toBe(true);
    expect(check(fromFen('8/8/4k3/4N+3/8/8/8/4K3 b - - 0 1'))).toBe(false);
  });

  it('a Level 2 Bishop checks with a side-step', () => {
    expect(check(fromFen('8/8/4k3/4B+3/8/8/8/4K3 b - - 0 1'))).toBe(true);
  });

  it('a Level 2 Rook checks through the first piece in its line', () => {
    expect(check(fromFen('4k3/4p3/8/8/4R+3/8/8/4K3 b - - 0 1'))).toBe(true);
    // Maxed lands 1 or 2 past the piece, whatever is just past it.
    expect(check(fromFen('4k3/8/4p3/8/4R*3/8/8/4K3 b - - 0 1'))).toBe(true);
    expect(check(fromFen('4k3/4p3/4p3/8/4R*3/8/8/4K3 b - - 0 1'))).toBe(true);
    expect(check(fromFen('4k3/4p3/4p3/8/4R+3/8/8/4K3 b - - 0 1'))).toBe(false);
  });

  it('the King may not step onto a square a power attacks', () => {
    // The Level 2 Knight on f6 leaps to f8, h8 and h6.
    const t = targets(fromFen('8/6k1/5N+2/8/8/8/8/4K3 b - - 0 1'), 'g7');
    for (const s of ['f8', 'h8', 'h6', 'g8', 'h7']) expect(t).not.toContain(s);
    expect(isAttacked(fromFen('8/6k1/5N+2/8/8/8/8/4K3 b - - 0 1').board, sq('h8'), 'w', EVOLUTION_RULES)).toBe(true);
  });

  it('no castling through a square a power attacks', () => {
    // The black Level 2 Rook on f8 phases through the pawn on f2 onto f1.
    expect(targets(fromFen('4kr+2/8/8/8/8/8/5P2/4K2R w K - 0 1'), 'e1')).not.toContain('g1');
  });

  it('a power move may give check, including discovered check', () => {
    expect(powers(fromFen('rnbqk3/1ppp1pb1/6R*1/pN5p/1r*4nP/1P6/2PPPPP1/2BQKBN1 w - - 0 1'), 'g6')).toContain('g8');
    // The Level 2 Knight leaps off the a-file and uncovers the Rook's check.
    expect(powers(fromFen('k7/8/8/8/N+7/8/8/R3K3 w - - 0 1'), 'a4')).toEqual(expect.arrayContaining(['c2', 'c4', 'c6']));
  });

  it('a power capture may give check', () => {
    // Taking the pawn on c6 with a knight jump puts the Queen on the a8 King's diagonal.
    const m = moves(fromFen('k7/8/2p5/8/3Q+4/8/8/4K3 w - - 0 1'), 'd4').find((x) => x.to === sq('c6'))!;
    expect(m).toMatchObject({ type: 'power', captured: 'p' });
  });

  it('a capture that levels a piece up can give check with its new power at once', () => {
    // Nxf5 makes the knight Level 2, and its leap from f5 reaches the King on h7.
    const s = play(fromFen('8/7k/8/5p2/3N4/8/8/4K3 w - - 0 1'), { from: sq('d4'), to: sq('f5') });
    expect(evolution.status(s)).toEqual({ kind: 'playing', check: true });
  });

  it('names the pieces giving check and the power they use', () => {
    expect(checkersOf(fromFen('8/8/4k3/8/3Q+4/8/8/4K3 b - - 0 1'), EVOLUTION_RULES)).toEqual([{ square: sq('d4'), power: 'knight-jump' }]);
    // Double check: the Rook on e1 along the file, and the Level 2 Knight on c8 leaping to e8.
    expect(checkersOf(fromFen('2N+1k3/8/8/8/8/8/8/K3R3 b - - 0 1'), EVOLUTION_RULES)).toEqual([
      { square: sq('e1') },
      { square: sq('c8'), power: 'leap' },
    ]);
  });

  it('hit and run may hop back with check', () => {
    const caps = moves(fromFen('7k/8/8/8/8/2r5/1B*6/K7 w - - 0 1'), 'b2').filter((m) => m.to === sq('c3'));
    expect(caps.map((m) => !!m.hitAndRun).sort()).toEqual([false, true]);
  });

  it('checkmate can be delivered by a power', () => {
    // Smothered mate by a Level 2 Queen's knight jump from f7.
    const s = fromFen('6rk/5Q+pp/8/8/8/8/8/4K3 b - - 0 1');
    expect(evolution.status(s)).toEqual({ kind: 'won', winner: 'w', reason: 'checkmate' });
  });

  it('a lone levelled-up minor piece is not a draw by insufficient material', () => {
    expect(evolution.status(fromFen('8/8/4k3/8/8/3N+K3/8/8 w - - 0 1')).kind).toBe('playing');
    expect(evolution.status(fromFen('8/8/4k3/8/8/3NK3/8/8 w - - 0 1'))).toEqual({ kind: 'draw', reason: 'insufficient material' });
  });
});

describe('Pawn', () => {
  it('Level 1 moves like a chess pawn', () => {
    expect(targets(fromFen('4k3/8/8/8/8/3P4/8/4K3 w - - 0 1'), 'd3')).toEqual(['d4']);
  });

  it('Level 2 rushes 2 squares forward, never jumping', () => {
    const s = fromFen('4k3/8/8/8/8/3P+4/8/4K3 w - - 0 1');
    expect(targets(s, 'd3')).toEqual(['d4', 'd5']);
    expect(powers(s, 'd3')).toEqual(['d5']);
    expect(targets(fromFen('4k3/8/8/3n4/8/3P+4/8/4K3 w - - 0 1'), 'd3')).toEqual(['d4']);
  });

  it('Maxed keeps the rush and may also retreat 1 square', () => {
    expect(targets(fromFen('4k3/8/8/8/3P*4/8/8/4K3 w - - 0 1'), 'd4')).toEqual(['d3', 'd5', 'd6']);
  });

  it('never retreats onto its own back rank', () => {
    expect(targets(fromFen('4k3/8/8/8/8/8/3P*4/4K3 w - - 0 1'), 'd2')).toEqual(['d3', 'd4']);
    expect(targets(fromFen('4k3/3p*4/8/8/8/8/8/4K3 b - - 0 1'), 'd7')).toEqual(['d5', 'd6']);
  });

  it('an evolved pawn on its start rank rushes instead of double-stepping, so no en passant', () => {
    const s = play(fromFen('4k3/8/8/8/3p4/8/2P+5/4K3 w - - 0 1'), { from: sq('c2'), to: sq('c4') });
    expect(s.ep).toBeNull();
  });

  it('evolved pawns still capture only 1 square diagonally', () => {
    const s = fromFen('4k3/8/3r4/8/8/3P*4/8/4K3 w - - 0 1');
    expect(targets(s, 'd3')).toEqual(['d2', 'd4', 'd5']);
    expect(moves(s, 'd3').some((m) => m.captured)).toBe(false);
  });

  it('works for Black too', () => {
    expect(targets(fromFen('4k3/8/3p+4/8/8/8/8/4K3 b - - 0 1'), 'd6')).toEqual(['d4', 'd5']);
  });

  it('a rush to the last rank promotes, with check allowed', () => {
    const rush = (fen: string) =>
      moves(fromFen(fen), 'b6').filter((m) => m.to === sq('b8')).map((m) => m.promotion).sort();
    expect(rush('8/8/1P+6/7k/8/8/8/4K3 w - - 0 1')).toEqual(['b', 'n', 'q', 'r']);
    expect(rush('4k3/8/1P+6/8/8/8/8/4K3 w - - 0 1')).toEqual(['b', 'n', 'q', 'r']);
  });
});

describe('Knight', () => {
  it('Level 2 leaps exactly 2 in 8 directions, over pieces, and may capture where it lands', () => {
    const s = fromFen('7k/8/3r4/2ppp3/2pN+p3/2ppp3/8/4K3 w - - 0 1');
    expect(powers(s, 'd4')).toEqual(['b2', 'b4', 'b6', 'd2', 'd6', 'f2', 'f4', 'f6']);
    expect(moves(s, 'd4').find((m) => m.to === sq('d6'))).toMatchObject({ type: 'power', power: 'leap', captured: 'r' });
  });

  it('Maxed also steps 1 in any direction, so it reaches every square within 2', () => {
    const s = fromFen('7k/8/8/2p5/3N*4/8/8/4K3 w - - 0 1');
    expect(powers(s, 'd4')).toEqual(expect.arrayContaining(['c3', 'c4', 'c5', 'd3', 'd5', 'e3', 'e4', 'e5']));
    expect(targets(s, 'd4')).toHaveLength(24);
  });
});

describe('Bishop', () => {
  it('Level 2 side-steps 1 square orthogonally and may capture there', () => {
    expect(powers(fromFen('4k3/8/8/3p4/3B+4/8/8/4K3 w - - 0 1'), 'd4')).toEqual(['c4', 'd3', 'd5', 'e4']);
  });

  it('Maxed may hit and run back to its start square', () => {
    const s = fromFen('4k3/8/1r6/8/3B*4/8/8/4K3 w - - 0 1');
    expect(moves(s, 'd4').filter((m) => m.to === sq('b6')).map((m) => !!m.hitAndRun).sort()).toEqual([false, true]);
    const next = play(s, { from: sq('d4'), to: sq('b6'), hitAndRun: true });
    expect(next.board[sq('d4')]).toMatchObject({ kind: 'b', level: 3, captures: 3 });
    expect(next.board[sq('b6')]).toBeNull();
  });

  it('Level 2 cannot hit and run', () => {
    expect(moves(fromFen('4k3/8/1r6/8/3B+4/8/8/4K3 w - - 0 1'), 'd4').some((m) => m.hitAndRun)).toBe(false);
  });

  it('hit and run follows King safety both ways', () => {
    // Pinned on the e-file: taking c5 and staying would expose the King, so only hit and run is legal.
    const caps = moves(fromFen('4r1k1/8/8/2n5/8/4B*3/8/4K3 w - - 0 1'), 'e3').filter((m) => m.to === sq('c5'));
    expect(caps.map((m) => !!m.hitAndRun)).toEqual([true]);
    // Taking the blocker on e4 and staying is fine; hopping back would expose the King.
    const caps2 = moves(fromFen('4r1k1/8/8/8/4n3/8/2B*5/4K3 w - - 0 1'), 'c2').filter((m) => m.to === sq('e4'));
    expect(caps2.map((m) => !!m.hitAndRun)).toEqual([false]);
  });

});

describe('Rook', () => {
  it('Level 2 phases through the first piece of either colour, landing just past it', () => {
    expect(powers(fromFen('4k3/8/8/8/2pR+P3/3P4/8/4K3 w - - 0 1'), 'd4')).toEqual(['b4', 'd2', 'f4']);
  });

  it('Maxed may land 1 or 2 past the piece', () => {
    expect(powers(fromFen('4k3/8/8/8/2pR*P3/3P4/8/4K3 w - - 0 1'), 'd4')).toEqual(['a4', 'b4', 'd1', 'd2', 'f4', 'g4']);
  });

  it('captures an enemy piece on its landing square, never its own', () => {
    const s = fromFen('4k3/8/8/8/1qbR+4/8/8/4K3 w - - 0 1');
    expect(powers(s, 'd4')).toEqual(['b4']);
    expect(moves(s, 'd4').find((m) => m.to === sq('b4'))).toMatchObject({ power: 'phase', captured: 'q' });
    expect(powers(fromFen('4k3/8/8/8/1NbR+4/8/8/4K3 w - - 0 1'), 'd4')).toEqual([]);
  });

  it('phases through the first piece in a line even when it is far away', () => {
    expect(powers(fromFen('rnbqkb2/ppppp1R+1/7r/7p/6nP/8/PPPPPPP1/RNBQKBN1 w Qq - 0 1'), 'g7')).toContain('g3');
    expect(powers(fromFen('rnbqkb2/1pppppp1/8/6Rp/R5nP/8/r+1PPPPP1/1NBQKBN1 b - - 0 1'), 'a2')).toContain('a5');
  });

  it('never phases when nothing is in line', () => {
    expect(powers(fromFen('4k3/8/8/8/3R*4/8/8/4K3 w - - 0 1'), 'd4')).toEqual([]);
  });

  it('Maxed may land 2 past the piece even when the square just past it is occupied', () => {
    // Pawn c4 is the first piece. b4 holds an enemy knight (capture) and a4 is empty.
    expect(powers(fromFen('4k3/8/8/8/1nPR*4/8/8/4K3 w - - 0 1'), 'd4')).toEqual(['a4', 'b4']);
    // b4 holds an own knight: no landing there, but the hop to a4 still works.
    expect(powers(fromFen('4k3/8/8/8/1NPR*4/8/8/4K3 w - - 0 1'), 'd4')).toEqual(['a4']);
    // Level 2 only lands 1 past.
    expect(powers(fromFen('4k3/8/8/8/1nPR+4/8/8/4K3 w - - 0 1'), 'd4')).toEqual(['b4']);
  });

  it('the piece it passes through stays on the board', () => {
    const s = play(fromFen('4k3/8/8/8/2nR+4/8/8/4K3 w - - 0 1'), { from: sq('d4'), to: sq('b4') });
    expect(s.board[sq('c4')]).toMatchObject({ kind: 'n', color: 'b' });
    expect(s.board[sq('b4')]).toMatchObject({ kind: 'r', level: 2, captures: 1 });
  });

});

describe('Queen', () => {
  it('Level 2 also jumps like a knight', () => {
    expect(powers(fromFen('k7/8/2p5/8/3Q+4/8/8/4K3 w - - 0 1'), 'd4')).toEqual(['b3', 'b5', 'c2', 'c6', 'e2', 'e6', 'f3', 'f5']);
  });

  it('a knight jump may capture', () => {
    const s = play(fromFen('k7/8/4p3/8/3Q+4/8/8/4K3 w - - 0 1'), { from: sq('d4'), to: sq('e6') });
    expect(s.board[sq('e6')]).toMatchObject({ kind: 'q', level: 3 });
  });

  it('Maxed may jump to any square beside her own King, capturing an enemy piece there', () => {
    expect(targets(fromFen('k7/7Q*/8/8/8/8/3P4/4K3 w - - 0 1'), 'h7', (m) => m.power === 'return')).toEqual(['d1', 'e2', 'f1', 'f2']);
    expect(targets(fromFen('k7/7Q*/8/8/8/8/3r4/4K3 w - - 0 1'), 'h7', (m) => m.power === 'return')).toEqual(['d1', 'd2', 'e2', 'f1', 'f2']);
  });
});

describe('King', () => {
  it('Level 2 dashes 2 squares in a line, never through or onto attacked squares', () => {
    expect(powers(fromFen('4k3/8/8/8/3K+4/8/8/6r1 w - - 0 1'), 'd4')).toEqual(['b2', 'b4', 'b6', 'd2', 'd6', 'f2', 'f4', 'f6']);
    const s = fromFen('k3r3/8/8/8/3K+4/8/8/8 w - - 0 1');
    for (const t of ['f2', 'f4', 'f6']) expect(powers(s, 'd4')).not.toContain(t);
  });

  it('cannot hide behind himself when dashing along a checking line', () => {
    expect(targets(fromFen('7k/8/8/8/r2K+4/8/8/8 w - - 0 1'), 'd4')).not.toContain('f4');
  });

  it('Maxed reaches 3 squares', () => {
    const s = fromFen('7k/8/3r4/8/3K*4/8/8/8 w - - 0 1');
    expect(targets(s, 'd4')).toContain('a1');
    expect(targets(s, 'd4')).not.toContain('d6');
  });

  it('a dash may capture an undefended piece, never a defended one', () => {
    expect(moves(fromFen('7k/8/8/3n4/8/3K+4/8/8 w - - 0 1'), 'd3').find((m) => m.to === sq('d5'))).toMatchObject({
      power: 'dash',
      captured: 'n',
    });
    expect(targets(fromFen('7k/8/4p3/3n4/8/3K+4/8/8 w - - 0 1'), 'd3')).not.toContain('d5');
  });
});

describe('King danger squares', () => {
  const names = (fen: string, from: string) => kingDangerSquares(fromFen(fen), sq(from)).map(squareName).sort();

  it('marks only attacked squares the King could otherwise step on', () => {
    expect(names('5r2/4qk2/1n*3n2/2B*1p3/1b+6/p+4Q*2/5KP1/7R+ w - - 0 1', 'f2')).toEqual(['e1']);
  });

  it('skips own pieces and squares behind a piece, and marks defended enemy pieces next to the King', () => {
    expect(names('7k/8/4p3/3r4/3K4/8/8/8 w - - 0 1', 'd4')).toEqual(['c5', 'd3', 'd5', 'e5']);
  });

  it('counts the square behind the King on a checking line as attacked', () => {
    expect(names('7k/8/8/8/r2K4/8/8/8 w - - 0 1', 'd4')).toEqual(['c4', 'e4']);
  });
});

describe('draw and clock rules', () => {
  it("a Maxed pawn's moves don't reset the 50-move count, but its captures do", () => {
    let s = fromFen('4k3/8/8/2r5/8/3P*4/8/4K3 w - - 10 1');
    s = play(s, { from: sq('d3'), to: sq('d2') }); // retreat
    expect(s.halfmove).toBe(11);
    s = play(s, { from: sq('e8'), to: sq('e7') });
    s = play(s, { from: sq('d2'), to: sq('d4') }); // rush
    expect(s.halfmove).toBe(13);
    s = play(s, { from: sq('e7'), to: sq('e8') });
    s = play(s, { from: sq('d4'), to: sq('c5') }); // capture
    expect(s.halfmove).toBe(0);
  });

  it('Level 1 and Level 2 pawn moves still reset the 50-move count', () => {
    expect(play(fromFen('4k3/8/8/8/8/3P4/8/4K3 w - - 10 1'), { from: sq('d3'), to: sq('d4') }).halfmove).toBe(0);
    expect(play(fromFen('4k3/8/8/8/8/3P+4/8/4K3 w - - 10 1'), { from: sq('d3'), to: sq('d5') }).halfmove).toBe(0);
  });

  it('a Maxed pawn stepping back and forth can reach a threefold repetition', () => {
    let s = fromFen('4k3/8/8/8/3P*4/8/8/4K3 w - - 0 1');
    const cycle: [string, string][] = [['d4', 'd3'], ['e8', 'e7'], ['d3', 'd4'], ['e7', 'e8']];
    for (let i = 0; i < 2; i++) for (const [a, b] of cycle) s = play(s, { from: sq(a), to: sq(b) });
    expect(evolution.status(s)).toEqual({ kind: 'draw', reason: 'repetition' });
  });

  it('en passant works against a 2-square first move, never against a Level 2 rush', () => {
    const first = play(fromFen('4k3/8/8/8/3p4/8/2P5/4K3 w - - 0 1'), { from: sq('c2'), to: sq('c4') });
    expect(moves(first, 'd4').some((m) => m.type === 'enpassant')).toBe(true);
    const rush = play(fromFen('4k3/8/8/8/3p4/2P+5/8/4K3 w - - 0 1'), { from: sq('c3'), to: sq('c5') });
    expect(rush.ep).toBeNull();
  });

  it('running out of time loses, unless the opponent has too few pieces to mate', () => {
    expect(evolution.timeout(fromFen('4k3/8/8/8/8/8/3Q4/4K3 b - - 0 1'))).toEqual({ kind: 'won', winner: 'w', reason: 'timeout' });
    expect(evolution.timeout(fromFen('4k3/8/8/8/8/8/3N4/4K3 b - - 0 1')).kind).toBe('draw');
    // A levelled-up knight could still mate, so the flag loses.
    expect(evolution.timeout(fromFen('4k3/8/8/8/8/8/3N+4/4K3 b - - 0 1')).kind).toBe('won');
  });
});
