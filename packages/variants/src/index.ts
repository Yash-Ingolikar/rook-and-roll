/**
 * @rook-and-roll/variants
 *
 * The catalogue of game modes. To add a variant: create a folder next to `evolution/` whose index
 * exports a `Variant`, then add it to `VARIANTS` below. See docs/adding-a-variant.md.
 */
import type { AnyVariant, VariantMeta } from '@rook-and-roll/engine';
import { evolution } from './evolution';

export * as Evolution from './evolution';
export { evolution };

/** Every playable variant, by id. */
export const VARIANTS: Record<string, AnyVariant> = {
  [evolution.meta.id]: evolution,
};

/** Variants that are planned but not playable yet, shown greyed out in the catalogue. */
const COMING_SOON: VariantMeta[] = [
  {
    id: 'uno',
    name: 'UNO Chess',
    tagline: 'Draw a card each turn: it decides how many moves you get.',
    description: 'Number cards give you that many moves, Reverse swaps the armies, and +2 or +4 lets you pick from more cards.',
    availability: 'coming-soon',
    hiddenInformation: true,
  },
  {
    id: 'territory',
    name: 'Territory Chess',
    tagline: 'Every square you land on is yours. First to 33 squares, or checkmate, wins.',
    description: 'Land on a square to claim it for good. Claim 33 of the 64 squares, or checkmate, to win.',
    availability: 'coming-soon',
    hiddenInformation: false,
  },
];

/** What the catalogue page lists, playable variants first. */
export const CATALOGUE: VariantMeta[] = [...Object.values(VARIANTS).map((v) => v.meta), ...COMING_SOON];

export function getVariant(id: string): AnyVariant | undefined {
  return VARIANTS[id];
}
