import {
  chessMoveText,
  fromFen,
  inCheck,
  opposite,
  sameChessMove,
  START_FEN,
  tooFewToMate,
  type Variant,
  type VariantStatus,
} from '@rook-and-roll/engine';
import { cardName, effectName, HIDDEN_CARD } from './cards';
import { unoBot } from './bot';
import { applyUnoMove, gameEnd, legalUnoMoves, playerToAct, setupUno, type UnoMove, type UnoState } from './rules';

export * from './cards';
export * from './rules';
export * from './rulebook';
export * from './bot';

function status(state: UnoState): VariantStatus {
  const end = gameEnd(state);
  if (!end) return { kind: 'playing', check: inCheck(state.chess, state.chess.turn) };
  switch (end.kind) {
    case 'checkmate':
      return { kind: 'won', winner: end.winner, reason: 'checkmate' };
    case 'fifty-move':
      return { kind: 'draw', reason: '50-move rule' };
    case 'insufficient':
      return { kind: 'draw', reason: 'insufficient material' };
    default:
      return { kind: 'draw', reason: end.kind };
  }
}

/** Short text for a move: "draw", "pick 3", "wild: Skip", or chess notation. */
export function moveText(m: UnoMove): string {
  switch (m.type) {
    case 'draw':
      return 'draw';
    case 'pick':
      return `pick ${cardName(m.card)}`;
    case 'wild':
      return `wild: ${effectName(m.effect)}`;
    case 'chess':
      return chessMoveText(m.move);
  }
}

function sameMove(a: UnoMove, b: UnoMove): boolean {
  if (a.type !== b.type) return false;
  switch (a.type) {
    case 'draw':
      return true;
    case 'pick':
      return a.index === (b as typeof a).index;
    case 'wild':
      return a.effect === (b as typeof a).effect;
    case 'chess':
      return sameChessMove(a.move, (b as typeof a).move);
  }
}

export const uno: Variant<UnoState, UnoMove> = {
  meta: {
    id: 'uno',
    name: 'UNO Chess',
    tagline: 'Draw a card each turn: it decides how many moves you get.',
    description:
      'Number cards give you that many moves, Skip takes away your opponent\'s turn, Reverse swaps the armies, ' +
      'and +2 or +4 lets you pick from more cards. Checkmate wins.',
    availability: 'playable',
    hiddenInformation: true,
  },
  setup: ({ seed }) => setupUno(fromFen(START_FEN), seed),
  turn: playerToAct,
  legalMoves: legalUnoMoves,
  applyMove: applyUnoMove,
  status,
  timeout: (state) => {
    // The player to act runs out of time. A draw if the other player's army could never mate.
    const otherArmy = opposite(state.chess.turn);
    return tooFewToMate(state.chess.board, otherArmy)
      ? { kind: 'draw', reason: 'timeout vs too few pieces' }
      : { kind: 'won', winner: opposite(playerToAct(state)), reason: 'timeout' };
  },
  // Each army keeps its own clock, so a Reverse hands each player the other army's clock.
  clockSide: (state) => state.chess.turn,
  // Both players see every card drawn; only the order of the draw pile (and the generator that
  // decides future reshuffles) is secret.
  viewFor: (state) => ({ ...state, deck: state.deck.map(() => HIDDEN_CARD), rng: { seed: 0 } }),
  moveText,
  sameMove,
  bot: unoBot,
};
