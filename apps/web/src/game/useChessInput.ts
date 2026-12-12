/**
 * Tap-to-move input for chess boards: tap a piece to see its moves, tap a target to play.
 * When one tap could mean several moves (promotion, or a hit and run), it asks which.
 */
import { useState } from 'react';
import type { ChessMove, ChessState, Square } from '@rook-and-roll/engine';

export function useChessInput(opts: {
  /** The board, whose `turn` says which pieces may be picked up. */
  state: ChessState;
  /** Legal moves right now; empty when the player may not move. */
  legal: ChessMove[];
  play(move: ChessMove): void;
}) {
  const { state, legal, play } = opts;
  const [selected, setSelected] = useState<Square | null>(null);
  const [choice, setChoice] = useState<ChessMove[] | null>(null);

  const hints = selected === null ? [] : legal.filter((m) => m.from === selected);

  const onSquareClick = (s: Square) => {
    if (choice || legal.length === 0) return;
    const candidates = hints.filter((m) => m.to === s);
    if (candidates.length === 1) {
      play(candidates[0]);
      setSelected(null);
      return;
    }
    if (candidates.length > 1) {
      setChoice(candidates);
      return;
    }
    const p = state.board[s];
    setSelected(p && p.color === state.turn && s !== selected ? s : null);
  };

  const choose = (m: ChessMove) => {
    play(m);
    setChoice(null);
    setSelected(null);
  };

  const clear = () => {
    setSelected(null);
    setChoice(null);
  };

  return { selected, hints, choice, onSquareClick, choose, cancelChoice: () => setChoice(null), clear };
}
