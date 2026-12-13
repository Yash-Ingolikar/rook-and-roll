/**
 * @rook-and-roll/engine
 *
 * - `Variant`: the interface every game mode implements (see variant.ts).
 * - Seeded random numbers for cards and dice (random.ts).
 * - Shared chess rules with hooks for variants (chess/).
 * - Chess clocks and time-control presets (clock.ts).
 */
export * from './variant';
export * from './random';
export * from './chess';
export * from './clock';
