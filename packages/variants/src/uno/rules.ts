/**
 * UNO Chess rules: a turn is a card.
 *
 * Each turn the player to act draws the top card of a shared deck, and the card decides the turn:
 * 1 to 3 moves, a Skip (1 move, then the opponent's next turn is skipped) or a Reverse (the players
 * swap armies, and the drawer draws again). Pieces move as in normal chess, and checkmate wins.
 *
 * Players vs armies: players are named by the army they start with ("w" starts as White). A
 * Reverse swaps which army each player moves, so the army to move is `chess.turn` and the player
 * to act is `seatOf(state, chess.turn)`.
 *
 * The game is a small state machine, one step per player action:
 *
 *   draw ──number──────────────▶ move × N ──▶ next player's draw
 *        ──Skip────────────────▶ move × 1 ──▶ same player's draw (the opponent's turn is skipped)
 *        ──Reverse─────────────▶ swap armies ──▶ same player's draw
 *        ──Wild────▶ wild  ──choice──▶ (as that card)
 *        ──+2/+4───▶ pick  ──card────▶ (as that card)
 *
 * Game-ending checks (checkmate, stalemate and the draws) happen at a draw step, before any card
 * is drawn, so a Reverse can never rescue a player from checkmate.
 */
import {
  applyChessMove,
  inCheck,
  insufficientMaterial,
  legalChessMoves,
  opposite,
  positionKey,
  shuffle,
  STANDARD_RULES,
  type ChessMove,
  type ChessState,
  type Color,
  type Rng,
} from '@rook-and-roll/engine';
import { drawCard, drawChoices, newDeck, type Card, type Effect, type Piles } from './cards';

export type Phase =
  /** The player to act must draw the top card. */
  | { kind: 'draw' }
  /** After a +2 or +4: choose one of `options` to play. */
  | { kind: 'pick'; options: Card[] }
  /** After a Wild: choose what it does. */
  | { kind: 'wild' }
  /** Moving. `left` moves remain of `total`. */
  | {
      kind: 'move';
      left: number;
      total: number;
      /** The card was a Skip: the opponent's next turn is skipped once this move is made. */
      skip: boolean;
      /** False when the opponent's King was already in check as the card started: then check does not end the turn. */
      checkEndsTurn: boolean;
    };

export interface UnoState {
  /** The board. `chess.turn` is the army to move. */
  chess: ChessState;
  /** False while each player moves the army they started with; true after an odd number of Reverses. */
  swapped: boolean;
  /** Draw pile; the top card is the last element. Hidden in `viewFor`. */
  deck: Card[];
  /** Used pile, shuffled into a new draw pile when the draw pile runs out. */
  used: Card[];
  /** Generator for reshuffles. Hidden in `viewFor`. */
  rng: Rng;
  phase: Phase;
  /** The card in play (the last card drawn, picked or chosen), shown on the table. */
  current: Card | null;
  /** What `current` does: a number of moves, Skip or Reverse (a Wild's choice is stored here). */
  effect: Effect | null;
  /** The player whose turn was just skipped, for the table to announce. Cleared when the next turn starts. */
  skipped: Color | null;
  /** Turns started so far, counting from 1. */
  turnNumber: number;
  /** Position keys at the start of each turn since the last capture or pawn move, for threefold repetition. */
  turnKeys: string[];
}

export type UnoMove =
  | { type: 'draw' }
  /** `index` into the pick options; `card` is a copy, for the move list. */
  | { type: 'pick'; index: number; card: Card }
  | { type: 'wild'; effect: Effect }
  | { type: 'chess'; move: ChessMove };

/** The player who moves `army` right now. */
export const seatOf = (s: UnoState, army: Color): Color => (s.swapped ? opposite(army) : army);
/** The army `seat` moves right now. */
export const armyOf = (s: UnoState, seat: Color): Color => (s.swapped ? opposite(seat) : seat);
/** The player to act. */
export const playerToAct = (s: UnoState): Color => seatOf(s, s.chess.turn);

export function setupUno(chess: ChessState, seed: number): UnoState {
  const [deck, rng] = shuffle(newDeck(), { seed: seed >>> 0 });
  return {
    chess,
    swapped: false,
    deck,
    used: [],
    rng,
    phase: { kind: 'draw' },
    current: null,
    effect: null,
    skipped: null,
    turnNumber: 1,
    turnKeys: [positionKey(chess)],
  };
}

const piles = (s: UnoState): Piles => ({ deck: s.deck, used: s.used, rng: s.rng });

const hasMove = (chess: ChessState) => legalChessMoves(chess, STANDARD_RULES).length > 0;

export type UnoEnd =
  | { kind: 'checkmate'; winner: Color }
  | { kind: 'stalemate' }
  | { kind: 'insufficient' }
  | { kind: 'repetition' }
  | { kind: 'fifty-move' };

/** How the game ended, or null while it goes on. Only a draw step can end the game. */
export function gameEnd(s: UnoState): UnoEnd | null {
  if (s.phase.kind !== 'draw') return null;
  const army = s.chess.turn;
  if (!hasMove(s.chess)) {
    return inCheck(s.chess, army, STANDARD_RULES) ? { kind: 'checkmate', winner: opposite(seatOf(s, army)) } : { kind: 'stalemate' };
  }
  if (insufficientMaterial(s.chess.board)) return { kind: 'insufficient' };
  const key = s.turnKeys[s.turnKeys.length - 1];
  if (s.turnKeys.filter((k) => k === key).length >= 3) return { kind: 'repetition' };
  // Single moves count: 100 in a row with no capture and no pawn move.
  if (s.chess.halfmove >= 100) return { kind: 'fifty-move' };
  return null;
}

/** Every legal action for the player to act. Empty when the game is over. */
export function legalUnoMoves(s: UnoState): UnoMove[] {
  switch (s.phase.kind) {
    case 'draw':
      return gameEnd(s) ? [] : [{ type: 'draw' }];
    case 'pick':
      return s.phase.options.map((card, index) => ({ type: 'pick', index, card }));
    case 'wild':
      return (['skip', 'reverse', 1, 2, 3] as Effect[]).map((effect) => ({ type: 'wild', effect }));
    case 'move':
      // En passant needs no extra rule: `chess.ep` is cleared between the moves of a turn, so it can
      // only be set (by the opponent's last move) on the first move.
      return legalChessMoves(s.chess, STANDARD_RULES).map((move) => ({ type: 'chess', move }));
  }
}

export function applyUnoMove(s: UnoState, m: UnoMove): UnoState {
  switch (m.type) {
    case 'draw': {
      const [card, p] = drawCard(piles(s));
      return playCard({ ...s, ...p }, card);
    }
    case 'pick': {
      if (s.phase.kind !== 'pick') throw new Error('Nothing to pick');
      const chosen = s.phase.options[m.index];
      const rest = s.phase.options.filter((_, i) => i !== m.index);
      return playCard({ ...s, used: [...s.used, ...rest] }, chosen);
    }
    case 'wild':
      return startEffect(s, m.effect);
    case 'chess':
      return moveInTurn(s, m.move);
  }
}

/** Puts a card in play: onto the used pile and the table, then does what it says. */
function playCard(s: UnoState, card: Card): UnoState {
  const next: UnoState = { ...s, used: [...s.used, card], current: card, effect: null };
  switch (card.kind) {
    case '1':
    case '2':
    case '3':
      return startEffect(next, Number(card.kind) as Effect);
    case 'skip':
    case 'reverse':
      return startEffect(next, card.kind);
    case 'wild':
      return { ...next, phase: { kind: 'wild' } };
    case '+2':
    case '+4': {
      const [options, p] = drawChoices(piles(next), card.kind === '+2' ? 2 : 4);
      return { ...next, ...p, phase: { kind: 'pick', options } };
    }
    default:
      throw new Error(`Cannot play a ${card.kind} card`);
  }
}

function startEffect(s: UnoState, effect: Effect): UnoState {
  if (effect === 'reverse') {
    // Swap armies: the drawer now moves the other army (which has just moved, so it moves twice in
    // a row), and draws again. No en passant: the last move was the new army's own.
    return {
      ...s,
      effect,
      swapped: !s.swapped,
      chess: { ...s.chess, turn: opposite(s.chess.turn), ep: null },
      phase: { kind: 'draw' },
    };
  }
  const total = effect === 'skip' ? 1 : effect;
  const opponentInCheck = inCheck(s.chess, opposite(s.chess.turn), STANDARD_RULES);
  return {
    ...s,
    effect,
    phase: { kind: 'move', left: total, total, skip: effect === 'skip', checkEndsTurn: !opponentInCheck },
  };
}

/** Plays one chess move of a turn, then either continues the turn or ends it. */
function moveInTurn(s: UnoState, m: ChessMove): UnoState {
  if (s.phase.kind !== 'move') throw new Error('Not moving now');
  const phase = s.phase;
  const mover = s.chess.turn;
  const chess = applyChessMove(s.chess, m, STANDARD_RULES); // chess.turn is now the other army
  // A capture or pawn move makes earlier positions impossible to reach again.
  const turnKeys = chess.halfmove === 0 ? [] : s.turnKeys;
  const left = phase.left - 1;
  const gaveCheck = inCheck(chess, opposite(mover), STANDARD_RULES);
  const after: UnoState = { ...s, chess, turnKeys };

  if (left > 0 && !(gaveCheck && phase.checkEndsTurn)) {
    // Same army again. Clear en passant: it is only allowed on the first move of a turn.
    const again: ChessState = { ...chess, turn: mover, ep: null };
    // With no legal move left partway through, the turn ends.
    if (hasMove(again)) return { ...after, chess: again, phase: { ...phase, left } };
  }

  if (phase.skip) {
    // Checkmate ends the game at once, even when the opponent's turn would be skipped: pass the
    // turn so the draw step declares it.
    const mated = !hasMove(chess) && inCheck(chess, chess.turn, STANDARD_RULES);
    if (!mated) {
      const back: ChessState = { ...chess, turn: mover, ep: null };
      return startTurn({ ...after, chess: back }, seatOf(s, opposite(mover)));
    }
  }
  return startTurn(after, null);
}

function startTurn(s: UnoState, skipped: Color | null): UnoState {
  return {
    ...s,
    phase: { kind: 'draw' },
    skipped,
    turnNumber: s.turnNumber + 1,
    turnKeys: [...s.turnKeys, positionKey(s.chess)],
  };
}
