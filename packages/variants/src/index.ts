/**
 * @rook-and-roll/variants
 *
 * The catalogue of game modes. To add a variant: create a folder next to `evolution/` whose index
 * exports a `Variant`, then add it to `VARIANTS` below. See docs/adding-a-variant.md.
 */
import type { AnyVariant, VariantMeta } from '@rook-and-roll/engine';
import { evolution } from './evolution';
import { territory } from './territory';
import { uno } from './uno';

export * as Evolution from './evolution';
export * as Territory from './territory';
export * as Uno from './uno';
export { evolution, territory, uno };

/** Every playable variant, by id, in catalogue order. */
export const VARIANTS: Record<string, AnyVariant> = {
  [evolution.meta.id]: evolution,
  [uno.meta.id]: uno,
  [territory.meta.id]: territory,
};

/** Variants that are planned but not playable yet, shown greyed out in the catalogue. */
const COMING_SOON: VariantMeta[] = [];

/** What the catalogue page lists, playable variants first. */
export const CATALOGUE: VariantMeta[] = [...Object.values(VARIANTS).map((v) => v.meta), ...COMING_SOON];

export function getVariant(id: string): AnyVariant | undefined {
  return VARIANTS[id];
}
