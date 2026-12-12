/**
 * @rook-and-roll/engine
 *
 * - `Variant`: the interface every game mode implements (see variant.ts).
 * - Seeded random numbers for cards and dice (random.ts).
 * - Shared chess rules with hooks for variants (chess/).
 */
export * from './variant';
export * from './random';
export * from './chess';
