/**
 * Seeded, serialisable random numbers (mulberry32).
 *
 * The generator's whole state is one 32-bit number, so it can live inside a game state and travel
 * over the network. Never use Math.random() in rules code: the server and both players must agree
 * on every card drawn and every die rolled.
 */

export interface Rng {
  /** Current generator state. Store this in the game state. */
  seed: number;
}

/** Returns a float in [0, 1) and the next generator state. */
export function nextFloat(rng: Rng): [number, Rng] {
  let t = (rng.seed + 0x6d2b79f5) | 0;
  const seed = t;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return [value, { seed }];
}

/** Returns an integer in [0, max) and the next generator state. */
export function nextInt(rng: Rng, max: number): [number, Rng] {
  const [f, next] = nextFloat(rng);
  return [Math.floor(f * max), next];
}

/** Fisher-Yates shuffle. Returns a new array and the next generator state. */
export function shuffle<T>(items: readonly T[], rng: Rng): [T[], Rng] {
  const out = items.slice();
  let r = rng;
  for (let i = out.length - 1; i > 0; i--) {
    let j: number;
    [j, r] = nextInt(r, i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return [out, r];
}
