import { describe, expect, it } from 'vitest';
import { afterAction, flagged, flagTime, formatClock, newClock, stopClock, timeControlById, timeLeft } from '../src';

const threeTwo = timeControlById('3+2')!;

describe('clock', () => {
  it('does not run before the first action', () => {
    const c = newClock(threeTwo);
    expect(timeLeft(c, 'w', 999_999)).toBe(180_000);
    expect(flagged(c, 999_999)).toBeNull();
  });

  it('starts on the first action for the side that acts next', () => {
    const c = afterAction(newClock(threeTwo), 'b', 1000);
    expect(c.running).toBe('b');
    expect(timeLeft(c, 'b', 4000)).toBe(177_000);
    expect(timeLeft(c, 'w', 4000)).toBe(180_000);
  });

  it('charges the used time and adds the increment when the side changes', () => {
    let c = afterAction(newClock(threeTwo), 'b', 0);
    c = afterAction(c, 'w', 10_000); // Black used 10s, gets +2
    expect(c.remaining.b).toBe(172_000);
    expect(c.running).toBe('w');
  });

  it('gives no increment while the same side keeps acting (UNO turns)', () => {
    let c = afterAction(newClock(threeTwo), 'w', 0);
    c = afterAction(c, 'w', 5000);
    c = afterAction(c, 'w', 8000);
    expect(c.remaining.w).toBe(172_000);
    c = afterAction(c, 'b', 9000);
    expect(c.remaining.w).toBe(173_000);
  });

  it('flags the running side at exactly its flag time', () => {
    const c = afterAction(newClock(timeControlById('1+0')!), 'w', 0);
    expect(flagTime(c)).toBe(60_000);
    expect(flagged(c, 59_999)).toBeNull();
    expect(flagged(c, 60_000)).toBe('w');
  });

  it('stops and keeps the time shown', () => {
    const c = stopClock(afterAction(newClock(threeTwo), 'w', 0), 30_000);
    expect(c.running).toBeNull();
    expect(timeLeft(c, 'w', 99_999)).toBe(150_000);
  });

  it('formats times', () => {
    expect(formatClock(180_000)).toBe('3:00');
    expect(formatClock(59_001)).toBe('1:00');
    expect(formatClock(9_450)).toBe('0:09.4');
    expect(formatClock(-5)).toBe('0:00.0');
    expect(formatClock(3_723_000)).toBe('1:02:03');
  });

  it('knows only the presets', () => {
    expect(timeControlById('5+5')).toEqual({ initial: 300, increment: 5 });
    expect(timeControlById('7+0')).toBeNull();
    expect(timeControlById(null)).toBeNull();
  });
});
