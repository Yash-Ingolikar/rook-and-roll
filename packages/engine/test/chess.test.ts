import { describe, expect, it } from 'vitest';
import {
  checkersOf,
  chessEval,
  chessMoveOrder,
  chessMoveText,
  isNoisyChessMove,
  legalChessMoves,
  chessStatus,
  findMove,
  fromFen,
  legalMovesFrom,
  nextInt,
  perft,
  playChess,
  shuffle,
  sq,
  squareName,
  START_FEN,
  toFen,
  type ChessState,
} from '../src';

const newGame = () => fromFen(START_FEN);
const targets = (s: ChessState, from: string) => legalMovesFrom(s, sq(from)).map((m) => squareName(m.to)).sort();

describe('standard chess', () => {
  it('matches known perft counts from the start position', () => {
    const s = newGame();
    expect(perft(s, 1)).toBe(20);
    expect(perft(s, 2)).toBe(400);
    expect(perft(s, 3)).toBe(8902);
  });

  it('matches perft for Kiwipete (castling, en passant, promotion), depth 2', () => {
    const s = fromFen('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1');
    expect(perft(s, 1)).toBe(48);
    expect(perft(s, 2)).toBe(2039);
  });

  it('matches perft for position 3 (en passant and pins), depth 3', () => {
    expect(perft(fromFen('8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1'), 3)).toBe(2812);
  });

  it("detects checkmate (fool's mate)", () => {
    let s = newGame();
    for (const [a, b] of [['f2', 'f3'], ['e7', 'e5'], ['g2', 'g4'], ['d8', 'h4']]) s = playChess(s, { from: sq(a), to: sq(b) });
    expect(chessStatus(s)).toEqual({ kind: 'checkmate', winner: 'b' });
    expect(checkersOf(s)).toEqual([{ square: sq('h4') }]);
  });

  it('finds no checkers behind a blocker', () => {
    expect(checkersOf(fromFen('4k3/8/8/8/8/8/4P3/4R1K1 b - - 0 1'))).toEqual([]);
    expect(checkersOf(fromFen('4k3/8/8/8/8/8/8/4R1K1 b - - 0 1'))).toEqual([{ square: sq('e1') }]);
  });

  it('detects stalemate', () => {
    expect(chessStatus(fromFen('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1'))).toEqual({ kind: 'stalemate' });
  });

  it('detects threefold repetition', () => {
    let s = newGame();
    const shuffleMoves = [['g1', 'f3'], ['g8', 'f6'], ['f3', 'g1'], ['f6', 'g8']];
    for (let i = 0; i < 2; i++) for (const [a, b] of shuffleMoves) s = playChess(s, { from: sq(a), to: sq(b) });
    expect(chessStatus(s)).toEqual({ kind: 'repetition' });
  });

  it('detects insufficient material', () => {
    expect(chessStatus(fromFen('8/8/4k3/8/8/3NK3/8/8 w - - 0 1')).kind).toBe('insufficient');
    expect(chessStatus(fromFen('8/8/4k3/8/8/3RK3/8/8 w - - 0 1')).kind).toBe('playing');
  });

  it('applies the 50-move rule', () => {
    expect(chessStatus(fromFen('8/8/4k3/8/8/3RK3/8/8 w - - 100 80')).kind).toBe('fifty-move');
  });

  it('castles and moves the rook', () => {
    const next = playChess(fromFen('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1'), { from: sq('e1'), to: sq('g1') });
    expect(toFen(next).split(' ')[0]).toBe('r3k2r/8/8/8/8/8/8/R4RK1');
    expect(next.castling).toEqual({ wk: false, wq: false, bk: true, bq: true });
  });

  it('does not castle through an attacked square', () => {
    expect(targets(fromFen('r3k2r/8/8/8/8/8/5r2/R3K2R w KQkq - 0 1'), 'e1')).not.toContain('g1');
  });

  it('offers all four promotions and defaults a request to a Queen', () => {
    const s = fromFen('4k3/P7/8/8/8/8/8/4K3 w - - 0 1');
    expect(legalMovesFrom(s, sq('a7')).map((m) => m.promotion).sort()).toEqual(['b', 'n', 'q', 'r']);
    expect(findMove(s, { from: sq('a7'), to: sq('a8') })?.promotion).toBe('q');
  });

  it('throws on an illegal move', () => {
    expect(() => playChess(newGame(), { from: sq('e2'), to: sq('e5') })).toThrow();
  });

  it('round-trips FEN including levels', () => {
    const fen = 'r3k2r/p1ppqpb1/bn+2pnp1/3PN*3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1';
    expect(toFen(fromFen(fen))).toBe(fen);
  });
});

describe('seeded random', () => {
  it('gives the same numbers for the same seed', () => {
    const roll = (seed: number) => {
      let r = { seed };
      const out: number[] = [];
      for (let i = 0; i < 5; i++) {
        let n: number;
        [n, r] = nextInt(r, 6);
        out.push(n);
      }
      return out;
    };
    expect(roll(42)).toEqual(roll(42));
    expect(roll(42)).not.toEqual(roll(43));
  });

  it('shuffles without losing or duplicating items', () => {
    const [deck] = shuffle([1, 2, 3, 4, 5, 6, 7, 8], { seed: 7 });
    expect([...deck].sort()).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });
});

describe('bot helpers', () => {
  it('legal moves come back as a fresh list each time (they are cached per state)', () => {
    const s = fromFen(START_FEN);
    const a = legalChessMoves(s);
    a.length = 0;
    expect(legalChessMoves(s)).toHaveLength(20);
  });

  it('chessEval is material plus placement, from either side', () => {
    expect(chessEval(fromFen(START_FEN).board, 'w')).toBe(0);
    const up = fromFen('4k3/8/8/8/8/8/8/3QK3 w - - 0 1').board;
    expect(chessEval(up, 'w')).toBeGreaterThan(800);
    expect(chessEval(up, 'b')).toBe(-chessEval(up, 'w'));
  });

  it('orders captures of valuable pieces by cheap ones first', () => {
    const s = fromFen('4k3/8/8/3q4/2P5/8/8/3RK3 w - - 0 1');
    const order = legalChessMoves(s).sort((x, y) => chessMoveOrder(y) - chessMoveOrder(x));
    expect(chessMoveText(order[0])).toBe('cxd5');
    expect(isNoisyChessMove(order[0])).toBe(true);
  });
});
