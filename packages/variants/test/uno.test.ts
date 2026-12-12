import { describe, expect, it } from 'vitest';
import { findKing, fromFen, inCheck, sq, squareName, START_FEN } from '@rook-and-roll/engine';
import { uno, Uno } from '../src';
import { mulberry } from './helpers';

type State = Uno.UnoState;
type CardKind = Uno.CardKind;
const { setupUno, newDeck } = Uno;

/** A game from a FEN, with the named cards on top of the draw pile (first listed is drawn first). */
function game(fen: string, cards: CardKind[] = []): State {
  return stack(setupUno(fromFen(fen), 1), cards);
}

function stack(s: State, kinds: CardKind[]): State {
  const rest = [...s.deck, ...s.used];
  const top = kinds.map((k) => {
    const i = rest.findIndex((c) => c.kind === k);
    if (i < 0) throw new Error(`no ${k} left`);
    return rest.splice(i, 1)[0];
  });
  return { ...s, deck: [...rest, ...top.reverse()], used: [] };
}

const draw = (s: State) => act(s, { type: 'draw' });

function act(s: State, m: Uno.UnoMove): State {
  const legal = uno.legalMoves(s);
  if (!legal.some((l) => uno.sameMove(l, m))) throw new Error(`illegal ${uno.moveText(m)} in phase ${s.phase.kind}`);
  return uno.applyMove(s, m);
}

function mv(s: State, from: string, to: string): State {
  const m = uno.legalMoves(s).find((l) => l.type === 'chess' && l.move.from === sq(from) && l.move.to === sq(to));
  if (!m) throw new Error(`illegal ${from}-${to} (phase ${s.phase.kind})`);
  return uno.applyMove(s, m);
}

const canMove = (s: State, from: string, to: string) =>
  uno.legalMoves(s).some((l) => l.type === 'chess' && l.move.from === sq(from) && l.move.to === sq(to));

const left = (s: State) => (s.phase.kind === 'move' ? s.phase.left : null);

describe('the deck', () => {
  it('has 40 cards: 1/2/3 x8, Skip x4, Reverse x4, +2 x4, Wild x2, +4 x2', () => {
    const count: Record<string, number> = {};
    for (const c of newDeck()) count[c.kind] = (count[c.kind] ?? 0) + 1;
    expect(count).toEqual({ '1': 8, '2': 8, '3': 8, skip: 4, reverse: 4, '+2': 4, wild: 2, '+4': 2 });
    expect(new Set(newDeck().map((c) => c.id)).size).toBe(40);
  });

  it('is shuffled from the seed, the same way every time', () => {
    const ids = (seed: number) => uno.setup({ seed }).deck.map((c) => c.id).join(',');
    expect(ids(5)).toBe(ids(5));
    expect(ids(5)).not.toBe(ids(6));
  });

  it('shuffles the used cards into a new draw pile when it runs out', () => {
    let s = game(START_FEN);
    s = { ...s, used: s.deck.slice(0, 39), deck: s.deck.slice(39) };
    s = { ...s, deck: [{ id: 99, kind: '1', color: 'red' }], used: s.used };
    s = draw(s); // draws the last card
    expect(s.deck).toHaveLength(0);
    s = mv(s, 'e2', 'e4');
    s = draw(s);
    expect(s.deck.length + s.used.length).toBe(40);
  });

  it('hides only the draw pile order from players', () => {
    const s = uno.setup({ seed: 3 });
    const v = uno.viewFor(s, 'w');
    expect(v.deck.every((c) => c.kind === 'hidden')).toBe(true);
    expect(v.deck).toHaveLength(s.deck.length);
    expect(v.rng.seed).toBe(0);
    expect(v.chess).toEqual(s.chess);
  });
});

describe('a turn', () => {
  it('starts with a draw, and a number card gives exactly that many moves', () => {
    let s = game(START_FEN, ['2', '1']);
    expect(uno.legalMoves(s)).toEqual([{ type: 'draw' }]);
    s = draw(s);
    expect(s.current?.kind).toBe('2');
    expect(left(s)).toBe(2);
    s = mv(s, 'e2', 'e4');
    expect(uno.turn(s)).toBe('w');
    expect(left(s)).toBe(1);
    s = mv(s, 'g1', 'f3');
    expect(uno.turn(s)).toBe('b');
    expect(s.phase.kind).toBe('draw');
    expect(s.turnNumber).toBe(2);
  });

  it('lets the same piece move more than once', () => {
    let s = draw(game(START_FEN, ['3']));
    s = mv(s, 'g1', 'f3');
    s = mv(s, 'f3', 'g5');
    s = mv(s, 'g5', 'h3');
    expect(squareName(s.chess.board.findIndex((p) => p?.id === 'w-n-g1'))).toBe('h3');
  });

  it('a move that gives check ends the turn at once', () => {
    let s = draw(game('4k3/8/8/8/8/8/8/R3K3 w - - 0 1', ['3']));
    s = mv(s, 'a1', 'a8');
    expect(inCheck(s.chess, 'b')).toBe(true);
    expect(uno.turn(s)).toBe('b');
    expect(s.phase.kind).toBe('draw');
  });

  it('a discovered check also ends the turn', () => {
    let s = draw(game('4k3/8/8/8/4N3/8/8/4R1K1 w - - 0 1', ['2']));
    s = mv(s, 'e4', 'c5');
    expect(uno.turn(s)).toBe('b');
  });

  it('ends the turn early when no legal move is left', () => {
    // After a3-a4 the pawn is blocked and the King boxed in by the queen.
    let s = draw(game('4k3/8/8/p7/8/P7/5q2/7K w - - 0 1', ['2']));
    s = mv(s, 'a3', 'a4');
    expect(uno.turn(s)).toBe('b');
    expect(s.phase.kind).toBe('draw');
  });

  it('a player starting in check must get out of it with the first move', () => {
    const s = draw(game('4k3/8/8/8/8/8/3PP3/r3K3 w - - 0 1', ['2']));
    expect(canMove(s, 'd2', 'd4')).toBe(false);
    expect(canMove(s, 'e1', 'f2')).toBe(true);
  });

  it('allows en passant only on the first move of a turn', () => {
    // Black's last move was d7-d5.
    let s = game('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1', ['2', '2']);
    s = draw(s);
    expect(canMove(s, 'e5', 'd6')).toBe(true);
    s = mv(s, 'e1', 'e2');
    expect(canMove(s, 'e5', 'd6')).toBe(false);
  });

  it("never offers en passant against the player's own 2-square move", () => {
    let s = draw(game('4k3/8/8/8/1p6/8/P1P5/4K3 w - - 0 1', ['2']));
    s = mv(s, 'a2', 'a4');
    expect(s.chess.ep).toBeNull();
    expect(uno.legalMoves(s).some((m) => m.type === 'chess' && m.move.type === 'enpassant')).toBe(false);
  });

  it("the opponent may take en passant after a 2-square move that ends a turn", () => {
    let s = draw(game('4k3/8/8/8/1p6/8/P7/4K3 w - - 0 1', ['1', '1']));
    s = mv(s, 'a2', 'a4');
    s = draw(s);
    expect(canMove(s, 'b4', 'a3')).toBe(true);
  });

  it('castling counts as one move', () => {
    let s = draw(game('4k3/8/8/8/8/8/8/4K2R w K - 0 1', ['2']));
    s = mv(s, 'e1', 'g1');
    expect(left(s)).toBe(1);
  });
});

describe('Skip', () => {
  it("gives 1 move, skips the opponent's turn, then the player draws again", () => {
    let s = draw(game(START_FEN, ['skip', '1']));
    expect(left(s)).toBe(1);
    s = mv(s, 'e2', 'e4');
    expect(uno.turn(s)).toBe('w');
    expect(s.phase.kind).toBe('draw');
    expect(s.skipped).toBe('b');
    s = draw(s);
    expect(s.skipped).toBe('b');
    s = mv(s, 'd2', 'd4');
    expect(uno.turn(s)).toBe('b');
    expect(s.skipped).toBeNull();
  });

  it('a Skip that gives check keeps the opponent in check, and then check does not end the turn', () => {
    let s = draw(game('4k3/8/8/8/8/8/8/R3K2R w - - 0 1', ['skip', '2']));
    s = mv(s, 'a1', 'a8');
    expect(uno.turn(s)).toBe('w');
    expect(inCheck(s.chess, 'b')).toBe(true);
    s = draw(s);
    s = mv(s, 'h1', 'h7'); // still check from a8, the turn goes on
    expect(left(s)).toBe(1);
    s = mv(s, 'e1', 'd2');
    expect(uno.turn(s)).toBe('b');
  });

  it('never lets the King be captured while the opponent is skipped', () => {
    let s = draw(game('4k3/8/8/8/8/8/8/R3K3 w - - 0 1', ['skip', '3']));
    s = mv(s, 'a1', 'a8');
    s = draw(s);
    expect(uno.legalMoves(s).some((m) => m.type === 'chess' && m.move.to === findKing(s.chess.board, 'b'))).toBe(false);
  });

  it('checkmate with a Skip move ends the game at once', () => {
    let s = draw(game('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', ['skip']));
    s = mv(s, 'a1', 'a8');
    expect(uno.status(s)).toEqual({ kind: 'won', winner: 'w', reason: 'checkmate' });
    expect(uno.legalMoves(s)).toEqual([]);
  });
});

describe('Reverse', () => {
  it('swaps armies, and the drawer draws again and plays with the new army', () => {
    let s = game(START_FEN, ['1', 'reverse', '1']);
    s = draw(s);
    s = mv(s, 'e2', 'e4');
    // Player 2 (Black) draws Reverse and takes over White, which has just moved.
    s = draw(s);
    expect(s.swapped).toBe(true);
    expect(uno.turn(s)).toBe('b');
    expect(s.chess.turn).toBe('w');
    expect(s.phase.kind).toBe('draw');
    s = draw(s);
    s = mv(s, 'd2', 'd4');
    // Now Player 1 moves the Black army.
    expect(uno.turn(s)).toBe('w');
    expect(s.chess.turn).toBe('b');
  });

  it('a second Reverse swaps back', () => {
    let s = game(START_FEN, ['reverse', 'reverse', '1']);
    s = draw(draw(s));
    expect(s.swapped).toBe(false);
    expect(s.chess.turn).toBe('w');
    expect(uno.turn(s)).toBe('w');
  });

  it('may be played in check: the King left behind stays in check, and check no longer ends the turn', () => {
    let s = game('4k3/8/8/8/8/8/8/r3K3 w - - 0 1', ['reverse', '2']);
    s = draw(s);
    expect(inCheck(s.chess, 'w')).toBe(true);
    expect(uno.turn(s)).toBe('w');
    expect(s.chess.turn).toBe('b');
    s = draw(s);
    s = mv(s, 'a1', 'b1'); // still giving check: the turn goes on
    expect(left(s)).toBe(1);
    s = mv(s, 'e8', 'd8');
    // Player 2 now moves White and must get out of check.
    expect(uno.turn(s)).toBe('b');
    expect(inCheck(s.chess, 'w')).toBe(true);
    s = stack(s, ['1']);
    s = draw(s);
    expect(canMove(s, 'e1', 'f1')).toBe(false);
    expect(canMove(s, 'e1', 'e2')).toBe(true);
  });

  it('cannot rescue a checkmated player: mate is checked before the draw', () => {
    const s = game('6k1/8/8/8/8/8/5PPP/r5K1 w - - 0 1', ['reverse']);
    expect(uno.status(s)).toEqual({ kind: 'won', winner: 'b', reason: 'checkmate' });
    expect(uno.legalMoves(s)).toEqual([]);
  });

  it('taking over a checkmated army loses', () => {
    // White to act, but the Black army is mated (it can happen after a Skip or a Reverse).
    const s = draw(game('k7/1Q6/1K6/8/8/8/8/8 w - - 0 1', ['reverse']));
    expect(uno.status(s)).toEqual({ kind: 'won', winner: 'b', reason: 'checkmate' });
  });

  it('taking over an army with no legal move, not in check, is stalemate', () => {
    const s = draw(game('k7/2Q5/1K6/8/8/8/8/8 w - - 0 1', ['reverse']));
    expect(uno.status(s)).toEqual({ kind: 'draw', reason: 'stalemate' });
  });
});

describe('+2, +4 and Wild', () => {
  it('+2 offers 2 cards; the pick is played and the other is used', () => {
    let s = game(START_FEN, ['+2', '3', 'skip']);
    s = draw(s);
    expect(s.phase.kind).toBe('pick');
    const options = s.phase.kind === 'pick' ? s.phase.options.map((c) => c.kind) : [];
    expect(options.sort()).toEqual(['3', 'skip']);
    const index = s.phase.kind === 'pick' ? s.phase.options.findIndex((c) => c.kind === 'skip') : -1;
    s = act(s, { type: 'pick', index, card: s.phase.kind === 'pick' ? s.phase.options[index] : s.current! });
    expect(s.current?.kind).toBe('skip');
    expect(left(s)).toBe(1);
    expect(s.used.map((c) => c.kind).sort()).toEqual(['+2', '3', 'skip']);
  });

  it('+4 offers 4 cards, and a +2 or +4 among them is replaced and goes back into the deck', () => {
    let s = game(START_FEN, ['+4', '1', '+2', '2', '+4', '3', 'wild']);
    s = draw(s);
    const options = s.phase.kind === 'pick' ? s.phase.options.map((c) => c.kind) : [];
    expect(options.sort()).toEqual(['1', '2', '3', 'wild']);
    expect(s.deck.length + s.used.length + options.length).toBe(40);
    expect(s.deck.filter((c) => c.kind === '+2' || c.kind === '+4')).toHaveLength(5);
  });

  it('never offers a +2 or +4 as a choice (random decks)', () => {
    for (let seed = 0; seed < 200; seed++) {
      let s = stack(uno.setup({ seed }), ['+4']);
      s = draw(s);
      if (s.phase.kind !== 'pick') throw new Error('expected a pick');
      expect(s.phase.options.some((c) => c.kind === '+2' || c.kind === '+4')).toBe(false);
      expect(s.phase.options).toHaveLength(4);
    }
  });

  it('Wild offers Skip, Reverse, 1, 2 or 3', () => {
    let s = draw(game(START_FEN, ['wild']));
    expect(uno.legalMoves(s).map((m) => uno.moveText(m))).toEqual(['wild: Skip', 'wild: Reverse', 'wild: 1', 'wild: 2', 'wild: 3']);
    s = act(s, { type: 'wild', effect: 3 });
    expect(left(s)).toBe(3);
    expect(s.effect).toBe(3);
  });

  it('a Wild played as Reverse swaps armies', () => {
    let s = draw(game(START_FEN, ['wild']));
    s = act(s, { type: 'wild', effect: 'reverse' });
    expect(s.swapped).toBe(true);
    expect(s.phase.kind).toBe('draw');
  });
});

describe('draws and clocks', () => {
  it('counts threefold repetition only at the start of turns', () => {
    let s = game('4k3/8/8/8/8/8/8/R3K3 w - - 0 1', ['1', '1', '1', '1', '1', '1', '1', '1']);
    const cycle: [string, string][] = [['a1', 'a2'], ['e8', 'd8'], ['a2', 'a1'], ['d8', 'e8']];
    for (let i = 0; i < 2; i++) for (const [a, b] of cycle) s = mv(draw(s), a, b);
    expect(uno.status(s)).toEqual({ kind: 'draw', reason: 'repetition' });
  });

  it('does not count positions passed through in the middle of a turn', () => {
    // The start position comes back once in the middle of White's 3-move turn and once at a turn
    // start: 3 times in all, but only 2 at turn starts.
    let s = game('4k3/8/8/8/8/8/8/R3K3 w - - 0 1', ['3', '1', '1', '1']);
    s = mv(mv(mv(draw(s), 'a1', 'a2'), 'a2', 'a1'), 'a1', 'a2');
    s = mv(draw(s), 'e8', 'd8');
    s = mv(draw(s), 'a2', 'a1');
    s = mv(draw(s), 'd8', 'e8');
    expect(s.turnKeys.filter((k) => k === s.turnKeys[0])).toHaveLength(2);
    expect(uno.status(s).kind).toBe('playing');
  });

  it('the 50-move rule counts single moves: 100 without a capture or pawn move', () => {
    expect(uno.status(game('4k3/8/8/8/8/8/8/R3K3 w - - 99 60')).kind).toBe('playing');
    expect(uno.status(game('4k3/8/8/8/8/8/8/R3K3 w - - 100 60'))).toEqual({ kind: 'draw', reason: '50-move rule' });
  });

  it('too few pieces to mate is a draw', () => {
    expect(uno.status(game('4k3/8/8/8/8/8/8/1N2K3 w - - 0 1'))).toEqual({ kind: 'draw', reason: 'insufficient material' });
  });

  it('running out of time loses, unless the other army has too few pieces to mate', () => {
    expect(uno.timeout(game('4k3/8/8/8/8/8/8/R3K3 b - - 0 1'))).toEqual({ kind: 'won', winner: 'w', reason: 'timeout' });
    expect(uno.timeout(game('4k3/8/8/8/8/8/8/N3K3 b - - 0 1')).kind).toBe('draw');
    // After a Reverse, the winner is the player, not the army.
    const swapped = { ...game('4k3/8/8/8/8/8/8/R3K3 b - - 0 1'), swapped: true };
    expect(uno.timeout(swapped)).toEqual({ kind: 'won', winner: 'b', reason: 'timeout' });
  });
});

describe('golden rules (random games)', () => {
  it('cards are never lost, Kings are never captured, and no move leaves your own King in check', () => {
    const rand = mulberry(11);
    let reverses = 0;
    let skips = 0;
    let finished = 0;
    for (let g = 0; g < 40; g++) {
      let s = uno.setup({ seed: g });
      for (let step = 0; step < 400; step++) {
        const moves = uno.legalMoves(s);
        if (moves.length === 0) {
          expect(uno.status(s).kind).not.toBe('playing');
          finished++;
          break;
        }
        const captures = moves.filter((m) => m.type === 'chess' && m.move.captured);
        const pool = captures.length && rand() < 0.6 ? captures : moves;
        const m = pool[Math.floor(rand() * pool.length)];
        const mover = s.chess.turn;
        const next = uno.applyMove(s, m);
        const inPick = next.phase.kind === 'pick' ? next.phase.options.length : 0;
        expect(next.deck.length + next.used.length + inPick).toBe(40);
        expect(findKing(next.chess.board, 'w')).toBeGreaterThanOrEqual(0);
        expect(findKing(next.chess.board, 'b')).toBeGreaterThanOrEqual(0);
        if (m.type === 'chess') expect(inCheck({ ...next.chess, turn: mover }, mover)).toBe(false);
        if (next.phase.kind === 'move') expect(next.phase.left).toBeLessThanOrEqual(next.phase.total);
        if (next.swapped !== s.swapped) reverses++;
        if (next.skipped && next.skipped !== s.skipped) skips++;
        s = next;
      }
    }
    expect(reverses).toBeGreaterThan(10);
    expect(skips).toBeGreaterThan(10);
    expect(finished).toBeGreaterThan(0);
  }, 60_000);
});
