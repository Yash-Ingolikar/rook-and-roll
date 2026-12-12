/**
 * The UNO Chess deck: 40 cards. Card colours are only for looks.
 *
 * | Card    | Copies             | Effect                                       |
 * |---------|--------------------|----------------------------------------------|
 * | 1, 2, 3 | 8 each (2/colour)  | make exactly that many moves                 |
 * | Skip    | 4 (1/colour)       | make 1 move, the opponent's next turn is skipped |
 * | Reverse | 4 (1/colour)       | swap armies, then draw again                 |
 * | +2      | 4 (1/colour)       | draw 2 cards and play the one you choose     |
 * | Wild    | 2                  | choose Skip, Reverse, 1, 2 or 3              |
 * | +4      | 2                  | draw 4 cards and play the one you choose     |
 */
import { nextInt, shuffle, type Rng } from '@rook-and-roll/engine';

export type CardKind = '1' | '2' | '3' | 'skip' | 'reverse' | '+2' | '+4' | 'wild';
export type CardColor = 'red' | 'yellow' | 'green' | 'blue' | 'black';

export interface Card {
  /** 0..39, unique in the deck. -1 for a face-down card in a player's view. */
  id: number;
  /** 'hidden' only appears in `viewFor`, for cards still in the draw pile. */
  kind: CardKind | 'hidden';
  color: CardColor;
}

/** What a card does once it is in play. A Wild becomes one of these. */
export type Effect = 1 | 2 | 3 | 'skip' | 'reverse';
export const WILD_CHOICES: Effect[] = ['skip', 'reverse', 1, 2, 3];

const COLORS: CardColor[] = ['red', 'yellow', 'green', 'blue'];

export const HIDDEN_CARD: Card = { id: -1, kind: 'hidden', color: 'black' };

/** The 40 cards in a fixed order. Shuffle before use. */
export function newDeck(): Card[] {
  const cards: Omit<Card, 'id'>[] = [];
  for (const color of COLORS) {
    for (const kind of ['1', '2', '3'] as const) cards.push({ kind, color }, { kind, color });
    for (const kind of ['skip', 'reverse', '+2'] as const) cards.push({ kind, color });
  }
  for (let i = 0; i < 2; i++) cards.push({ kind: 'wild', color: 'black' }, { kind: '+4', color: 'black' });
  return cards.map((c, id) => ({ ...c, id }));
}

export const isPlus = (c: Card) => c.kind === '+2' || c.kind === '+4';

/** The draw pile, the used pile and the generator for reshuffles. The top card is the last element. */
export interface Piles {
  deck: Card[];
  used: Card[];
  rng: Rng;
}

/** Draws the top card. When the draw pile is empty, the used cards are shuffled into a new pile first. */
export function drawCard(p: Piles): [Card, Piles] {
  let { deck, used, rng } = p;
  if (deck.length === 0) {
    [deck, rng] = shuffle(used, rng);
    used = [];
  }
  const card = deck[deck.length - 1];
  return [card, { deck: deck.slice(0, -1), used, rng }];
}

/**
 * Draws `n` cards to choose from (for +2 and +4). Any +2 or +4 drawn is set aside and replaced,
 * then shuffled back into the draw pile, so these cards never chain.
 */
export function drawChoices(p: Piles, n: number): [Card[], Piles] {
  const options: Card[] = [];
  const aside: Card[] = [];
  let piles = p;
  while (options.length < n) {
    let card: Card;
    [card, piles] = drawCard(piles);
    (isPlus(card) ? aside : options).push(card);
  }
  let { deck, rng } = piles;
  deck = deck.slice();
  for (const card of aside) {
    let at: number;
    [at, rng] = nextInt(rng, deck.length + 1);
    deck.splice(at, 0, card);
  }
  return [options, { ...piles, deck, rng }];
}

export function cardName(c: Card): string {
  switch (c.kind) {
    case 'skip':
      return 'Skip';
    case 'reverse':
      return 'Reverse';
    case 'wild':
      return 'Wild';
    case 'hidden':
      return 'Card';
    default:
      return c.kind;
  }
}

export function effectName(e: Effect): string {
  return e === 'skip' ? 'Skip' : e === 'reverse' ? 'Reverse' : String(e);
}
