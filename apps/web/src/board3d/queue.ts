/**
 * The order animations play in. Pure state; the 3D board holds one and steps it as plans finish.
 * Plans never wait on the game: moves and clocks go ahead, and the scene catches up.
 */
import type { AnimPlan } from './plan';

export type { AnimPlan };

export interface QueueState {
  playing: AnimPlan | null;
  waiting: AnimPlan[];
}

export const emptyQueue = (): QueueState => ({ playing: null, waiting: [] });

export function enqueue(q: QueueState, plan: AnimPlan): QueueState {
  return q.playing ? { ...q, waiting: [...q.waiting, plan] } : { playing: plan, waiting: q.waiting };
}

/** The playing plan has finished: start the next one, if any. */
export function next(q: QueueState): QueueState {
  const [first, ...rest] = q.waiting;
  return { playing: first ?? null, waiting: rest };
}

/** Undo, new game, reconnect: drop everything, the scene jumps to the real board. */
export const snap = emptyQueue;

/** How fast to play: 3x while catching up, 2x in very fast games (1+0), else normal. */
export function speedFor(q: QueueState, fast: boolean): number {
  if (q.waiting.length > 0) return 3;
  return fast ? 2 : 1;
}

/**
 * How fast a phase of a scene plays: captures run a little quicker than recorded unless the player
 * turned Cinematic captures on, which plays them at their own pace with the camera close in.
 * Plain moves always play at their own pace.
 */
export function sceneSpeed(capture: boolean, cinematic: boolean): number {
  if (!capture) return 1;
  return cinematic ? 1 : 1.4;
}
