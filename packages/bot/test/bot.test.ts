import { describe, expect, it } from 'vitest';
import { fromFen, type AnyVariant } from '@rook-and-roll/engine';
import { evolution, territory, uno, Territory, Uno } from '@rook-and-roll/variants';
import { acceptsDraw, BOT_LEVELS, botLevelById, chooseMove, MATE, thinkTime, type BotLevelId } from '../src';

/** A fake clock that moves 1 ms per call, so tests never depend on how fast the machine is. */
function fakeClock() {
  let t = 0;
  return () => (t += 1);
}

/** A level with a fixed depth and no randomness, for tests. */
const exact = (maxDepth: number) => ({ ...botLevelById('expert')!, maxDepth, thinkMs: 1e9 });

/** Plays a whole game bot against bot, checking every move the bot chooses is legal. */
function selfPlay(variant: AnyVariant, seed: number, level: BotLevelId, maxActions: number) {
  let state = variant.setup({ seed });
  let actions = 0;
  while (variant.status(state).kind === 'playing' && actions < maxActions) {
    const player = variant.turn(state);
    const r = chooseMove(variant, variant.viewFor(state, player), { level, seed: seed + actions, timeMs: 30 });
    const legal = variant.legalMoves(state);
    expect(legal.some((m) => variant.sameMove(m, r.move))).toBe(true);
    state = variant.applyMove(state, r.move);
    actions++;
  }
  return { state, actions };
}

describe('levels', () => {
  it('go from easiest to strongest', () => {
    expect(BOT_LEVELS.map((l) => l.id)).toEqual(['easy', 'medium', 'hard', 'expert']);
    for (let i = 1; i < BOT_LEVELS.length; i++) {
      expect(BOT_LEVELS[i].maxDepth).toBeGreaterThanOrEqual(BOT_LEVELS[i - 1].maxDepth);
      expect(BOT_LEVELS[i].noise).toBeLessThanOrEqual(BOT_LEVELS[i - 1].noise);
    }
  });

  it('think for less time when the clock is low, but never less than 0.1 s', () => {
    const expert = botLevelById('expert')!;
    expect(thinkTime(expert)).toBe(expert.thinkMs);
    expect(thinkTime(expert, { leftMs: 600_000, incrementMs: 0 })).toBe(expert.thinkMs);
    expect(thinkTime(expert, { leftMs: 30_000, incrementMs: 0 })).toBe(1000);
    expect(thinkTime(expert, { leftMs: 30_000, incrementMs: 2000 })).toBe(2600);
    expect(thinkTime(expert, { leftMs: 1000, incrementMs: 0 })).toBe(100);
  });
});

describe('the search', () => {
  it('plays the only legal move without thinking', () => {
    const s = uno.setup({ seed: 1 });
    const r = chooseMove(uno, uno.viewFor(s, 'w'), { level: 'expert' });
    expect(r.reason).toBe('only-move');
    expect(r.move).toEqual({ type: 'draw' });
  });

  it('finds mate in one', () => {
    const s = fromFen('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1');
    for (const level of ['medium', 'hard', 'expert'] as const) {
      const r = chooseMove(evolution, s, { level, seed: 1, now: fakeClock() });
      expect(evolution.moveText(r.move)).toBe('Ra8');
      expect(r.score).toBeGreaterThan(MATE - 10);
    }
  });

  it('finds mate in two', () => {
    // 1. Qh6! threatens Qg7#; every Black reply loses.
    const s = fromFen('5rk1/5p1p/5PpQ/8/8/8/8/6K1 w - - 0 1');
    const r = chooseMove(evolution, s, { level: exact(3), seed: 1 });
    expect(r.score).toBeGreaterThan(MATE - 10);
    const after = evolution.applyMove(s, r.move);
    for (const reply of evolution.legalMoves(after)) {
      const next = evolution.applyMove(after, reply);
      const mate = evolution.legalMoves(next).some((m) => {
        const st = evolution.status(evolution.applyMove(next, m));
        return st.kind === 'won' && st.winner === 'w';
      });
      expect(mate).toBe(true);
    }
  });

  it('takes a free Queen, and does not take a defended pawn with its Queen', () => {
    const free = fromFen('4k3/8/8/3q4/8/8/3R4/4K3 w - - 0 1');
    expect(evolution.moveText(chooseMove(evolution, free, { level: exact(2), seed: 1 }).move)).toBe('Rxd5');
    // Qxd6 wins a pawn but cxd6 wins the Queen back; quiescence sees the recapture.
    const poisoned = fromFen('4k3/8/2p5/3p4/8/8/8/3QK3 w - - 0 1');
    expect(evolution.moveText(chooseMove(evolution, poisoned, { level: exact(1), seed: 1 }).move)).not.toBe('Qxd5');
  });

  it('moves a Queen that is attacked', () => {
    const s = fromFen('4k3/8/8/8/8/2n5/8/3QK3 w - - 0 1');
    // The Knight on c3 attacks the Queen on d1 and can't be taken: the Queen has to move.
    const r = chooseMove(evolution, s, { level: exact(2), seed: 1 });
    expect(evolution.moveText(r.move)).toMatch(/^Q/);
  });

  it('stops when the time is up, after finishing at least depth 1', () => {
    const s = evolution.setup({ seed: 1 });
    const r = chooseMove(evolution, s, { level: 'expert', timeMs: 5, now: fakeClock() });
    expect(r.depth).toBeGreaterThanOrEqual(1);
    expect(r.depth).toBeLessThan(4);
  });

  it('gives the same answer for the same seed', () => {
    const s = evolution.setup({ seed: 1 });
    const a = chooseMove(evolution, s, { level: 'medium', seed: 42, now: fakeClock() });
    const b = chooseMove(evolution, s, { level: 'medium', seed: 42, now: fakeClock() });
    expect(a.move).toEqual(b.move);
  });

  it('uses the variant evaluation: a Territory bot grabs the 33rd square', () => {
    const base = Territory.setupTerritory(fromFen('4k3/8/8/8/8/8/8/R3K3 w - - 0 1'));
    // White owns ranks 1 to 4: 32 squares. Any Rook move up the a-file onto a free square wins.
    const owner = base.owner.map((_, i) => (i < 32 ? 'w' : null)) as Territory.TerritoryState['owner'];
    const s: Territory.TerritoryState = { ...base, owner };
    const r = chooseMove(territory, s, { level: 'medium', seed: 1, now: fakeClock() });
    const status = territory.status(territory.applyMove(s, r.move));
    expect(status).toMatchObject({ kind: 'won', winner: 'w' });
  });
});

describe('hidden cards (UNO Chess)', () => {
  it('determinize deals exactly the unseen cards, keeping everything the player can see', () => {
    let s = uno.setup({ seed: 5 });
    s = uno.applyMove(s, { type: 'draw' });
    const view = uno.viewFor(s, 'w');
    const world = uno.bot.determinize!(view, 'w', { seed: 9 });
    expect(world.deck).toHaveLength(s.deck.length);
    expect(world.deck.map((c) => c.id).sort()).toEqual(s.deck.map((c) => c.id).sort());
    expect(world.used).toEqual(s.used);
    expect(world.chess).toEqual(s.chess);
    // Different seeds, different guesses.
    const other = uno.bot.determinize!(view, 'w', { seed: 10 });
    expect(other.deck.map((c) => c.id)).not.toEqual(world.deck.map((c) => c.id));
  });

  it('leaves the cards offered by a +2 or +4 out of the guessed pile', () => {
    for (let seed = 0; seed < 200; seed++) {
      let s = uno.setup({ seed });
      s = uno.applyMove(s, { type: 'draw' });
      if (s.phase.kind !== 'pick') continue;
      const world = uno.bot.determinize!(uno.viewFor(s, 'w'), 'w', { seed: 1 });
      const offered = new Set(s.phase.options.map((c) => c.id));
      expect(world.deck.some((c) => offered.has(c.id))).toBe(false);
      expect(world.deck.map((c) => c.id).sort()).toEqual(s.deck.map((c) => c.id).sort());
      const r = chooseMove(uno, uno.viewFor(s, 'w'), { level: 'hard', seed, timeMs: 50 });
      expect(r.move.type).toBe('pick');
      return;
    }
    throw new Error('no seed starts with a +2 or +4');
  });

  it('plays legal moves against itself through whole games', () => {
    for (const seed of [1, 2]) {
      const { actions } = selfPlay(uno, seed, 'easy', 400);
      expect(actions).toBeGreaterThan(10);
    }
  });
});

describe('every variant', () => {
  for (const variant of [evolution, territory, uno] as AnyVariant[]) {
    it(`${variant.meta.name}: the bot plays legal moves against itself`, () => {
      selfPlay(variant, 3, 'medium', 60);
    });
  }

  it('accepts a draw when behind, or level after the opening, never when ahead', () => {
    const level = fromFen('4k3/4p3/8/8/8/8/4P3/4K3 w - - 0 1');
    const queenUp = fromFen('4k3/8/8/8/8/8/8/3QK3 w - - 0 1');
    expect(acceptsDraw(evolution, level, 'b', 2)).toBe(false);
    expect(acceptsDraw(evolution, level, 'b', 40)).toBe(true);
    expect(acceptsDraw(evolution, queenUp, 'w', 40)).toBe(false);
    expect(acceptsDraw(evolution, queenUp, 'b', 2)).toBe(true);
  });

  it('UNO Chess evaluation follows the army a player moves after a Reverse', () => {
    const s = Uno.setupUno(fromFen('4k3/8/8/8/8/8/8/3QK3 w - - 0 1'), 1);
    expect(uno.bot.evaluate(s, 'w')).toBeGreaterThan(0);
    expect(uno.bot.evaluate({ ...s, swapped: true }, 'w')).toBeLessThan(0);
  });
});
