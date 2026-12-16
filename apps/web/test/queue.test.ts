import { describe, expect, it } from 'vitest';
import { emptyQueue, enqueue, next, sceneSpeed, snap, speedFor, type AnimPlan } from '../src/board3d/queue';

const plan = (id: string): AnimPlan => [[{ kind: 'die', id }]];

describe('animation queue', () => {
  it('starts playing a plan at once when idle', () => {
    const q = enqueue(emptyQueue(), plan('a'));
    expect(q.playing).toEqual(plan('a'));
    expect(q.waiting).toEqual([]);
  });

  it('queues plans that arrive while one is playing, and plays them in order', () => {
    let q = enqueue(enqueue(enqueue(emptyQueue(), plan('a')), plan('b')), plan('c'));
    expect(q.waiting).toEqual([plan('b'), plan('c')]);
    q = next(q);
    expect(q.playing).toEqual(plan('b'));
    q = next(next(q));
    expect(q.playing).toBeNull();
  });

  it('plays at triple speed when behind, double in 1+0 games, normal otherwise', () => {
    const one = enqueue(emptyQueue(), plan('a'));
    expect(speedFor(one, false)).toBe(1);
    expect(speedFor(one, true)).toBe(2);
    expect(speedFor(enqueue(one, plan('b')), false)).toBe(3);
    expect(speedFor(enqueue(one, plan('b')), true)).toBe(3);
  });

  it('snaps to an empty queue', () => {
    expect(snap()).toEqual({ playing: null, waiting: [] });
  });
});

describe('sceneSpeed', () => {
  it('plays captures quickly by default and slower with Cinematic captures on', () => {
    expect(sceneSpeed(true, false)).toBeGreaterThan(1);
    expect(sceneSpeed(true, true)).toBeLessThan(sceneSpeed(true, false));
  });
  it('never changes the speed of plain moves', () => {
    expect(sceneSpeed(false, false)).toBe(1);
    expect(sceneSpeed(false, true)).toBe(1);
  });
});
