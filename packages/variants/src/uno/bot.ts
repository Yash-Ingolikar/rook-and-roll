/**
 * How the bot plays UNO Chess (see docs/bot.md).
 *
 * The draw pile's order is hidden, so the bot "samples": `determinize` deals the unseen cards into
 * a random pile, the search plays the game out as if that were the real pile, and the bot repeats
 * this for several piles and plays the move that does best on average.
 *
 * Judging a position: material and placement of the army the player moves now (a Reverse swaps
 * it), plus a bonus for moves still to make this turn, since each one is a free tempo.
 */
import {
  chessEval,
  chessMoveOrder,
  isNoisyChessMove,
  shuffle,
  type BotHints,
  type Color,
} from '@rook-and-roll/engine';
import { newDeck } from './cards';
import { armyOf, playerToAct, type UnoMove, type UnoState } from './rules';

/** Worth of one move still to make in the current turn, in centipawns. */
export const TEMPO = 30;

function evaluate(state: UnoState, player: Color): number {
  let score = chessEval(state.chess.board, armyOf(state, player));
  if (state.phase.kind === 'move') {
    const tempo = state.phase.left * TEMPO;
    score += playerToAct(state) === player ? tempo : -tempo;
  }
  return score;
}

/**
 * The unseen cards are every card of the 40 that is neither on the used pile nor among the cards
 * offered by a +2 or +4. Deal them into a random draw pile, and give the reshuffle generator a
 * random seed, since it is hidden too.
 */
function determinize(view: UnoState, _player: Color, rng: { seed: number }): UnoState {
  const seen = new Set<number>(view.used.map((c) => c.id));
  if (view.phase.kind === 'pick') for (const c of view.phase.options) seen.add(c.id);
  const unseen = newDeck().filter((c) => !seen.has(c.id));
  const [deck, next] = shuffle(unseen, rng);
  // The view keeps the pile's size; the cards in it are exactly the unseen ones.
  return { ...view, deck: deck.slice(0, view.deck.length), rng: { seed: (next.seed ^ 0x9e3779b9) >>> 0 } };
}

export const unoBot: BotHints<UnoState, UnoMove> = {
  evaluate,
  search: 'sampled',
  moveOrder: (_state, m) => (m.type === 'chess' ? chessMoveOrder(m.move) : 0),
  // Card choices (which card after a +2 or +4, what a Wild does) are cheap and change everything,
  // so the search always resolves them before judging a position.
  isNoisy: (_state, m) => (m.type === 'chess' ? isNoisyChessMove(m.move) : m.type !== 'draw'),
  determinize,
};
