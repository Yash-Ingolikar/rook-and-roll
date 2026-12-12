/**
 * State for a game played on one screen: the current position, the history for undo, and the
 * move list. Works with any Variant; the page decides how to draw it.
 */
import { useCallback, useMemo, useState } from 'react';
import type { Variant } from '@rook-and-roll/engine';

interface Entry<State, Move> {
  state: State;
  /** The move that led to this state (none for the start). */
  move: Move | null;
}

export function useLocalGame<State, Move>(variant: Variant<State, Move>) {
  const [history, setHistory] = useState<Entry<State, Move>[]>(() => [
    { state: variant.setup({ seed: Date.now() >>> 0 }), move: null },
  ]);

  const current = history[history.length - 1];
  const status = useMemo(() => variant.status(current.state), [variant, current]);
  const legalMoves = useMemo(() => variant.legalMoves(current.state), [variant, current]);

  const play = useCallback(
    (move: Move) => setHistory((h) => [...h, { state: variant.applyMove(h[h.length - 1].state, move), move }]),
    [variant],
  );
  const undo = useCallback(() => setHistory((h) => (h.length > 1 ? h.slice(0, -1) : h)), []);
  const reset = useCallback(() => setHistory([{ state: variant.setup({ seed: Date.now() >>> 0 }), move: null }]), [variant]);

  const moves = history.slice(1).map((e) => e.move as Move);

  return { state: current.state, lastMove: current.move, status, legalMoves, moves, play, undo, reset, canUndo: history.length > 1 };
}
