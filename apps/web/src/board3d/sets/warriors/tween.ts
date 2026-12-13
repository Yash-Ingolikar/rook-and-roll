/**
 * Small building blocks for code-driven animations: a timed tween, and running animations one after
 * another or together.
 */
import type { Anim } from '../types';

export const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
export const easeOut = (t: number) => 1 - (1 - t) ** 2;
export const easeIn = (t: number) => t * t;

/** Calls `step(progress 0..1)` for `seconds`, then `done` once. */
export function tween(seconds: number, step: (t: number) => void, done?: () => void): Anim {
  let time = 0;
  let ended = false;
  const end = () => {
    if (ended) return;
    ended = true;
    step(1);
    done?.();
  };
  return {
    update(dt) {
      if (ended) return true;
      time += dt;
      if (time >= seconds) {
        end();
        return true;
      }
      step(time / seconds);
      return false;
    },
    finish: end,
  };
}

/** Runs a fixed action once, taking no time. */
export const instant = (action: () => void): Anim => tween(0, () => {}, action);

/** Plays animations one after another. Each is made only when its turn comes, so it starts from the current pose. */
export function sequence(...makers: (() => Anim)[]): Anim {
  let index = 0;
  let current: Anim | null = null;
  const advance = (dt: number): boolean => {
    while (index < makers.length) {
      current ??= makers[index]();
      if (!current.update(dt)) return false;
      dt = 0;
      current = null;
      index++;
    }
    return true;
  };
  return {
    update: advance,
    finish() {
      while (index < makers.length) {
        (current ?? makers[index]()).finish();
        current = null;
        index++;
      }
    },
  };
}

/** Plays animations together; finished when all are. */
export function parallel(...anims: Anim[]): Anim {
  const done = anims.map(() => false);
  return {
    update(dt) {
      anims.forEach((a, i) => {
        if (!done[i]) done[i] = a.update(dt);
      });
      return done.every(Boolean);
    },
    finish() {
      anims.forEach((a, i) => {
        if (!done[i]) a.finish();
        done[i] = true;
      });
    },
  };
}
