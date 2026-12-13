/**
 * @rook-and-roll/variants
 *
 * The catalogue of game modes. To add a variant: create a folder next to `evolution/` whose index
 * exports a `Variant`, then add it to `VARIANTS` below. See docs/adding-a-variant.md.
 */
import type { AnyVariant, VariantMeta } from '@rook-and-roll/engine';
import { chess3d } from './chess3d';
import { evolution } from './evolution';
import { territory } from './territory';
import { uno } from './uno';

export * as Chess3D from './chess3d';
export * as Evolution from './evolution';
export * as Territory from './territory';
export * as Uno from './uno';
export { chess3d, evolution, territory, uno };

/** Every playable variant, by id, in catalogue order. */
export const VARIANTS: Record<string, AnyVariant> = {
  [evolution.meta.id]: evolution,
  [uno.meta.id]: uno,
  [territory.meta.id]: territory,
  [chess3d.meta.id]: chess3d,
};

/** Variants that are planned but not playable yet, shown greyed out in the catalogue. */
const COMING_SOON: VariantMeta[] = [];

/** What the catalogue page lists, playable variants first. */
export const CATALOGUE: VariantMeta[] = [...Object.values(VARIANTS).map((v) => v.meta), ...COMING_SOON];

export function getVariant(id: string): AnyVariant | undefined {
  return VARIANTS[id];
}
