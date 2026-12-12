/**
 * State for a game played on one screen: the current position, the history for undo, and the
 * move list. Works with any Variant; the page decides how to draw it.
 *
 * Resigning and agreed draws are not rules of any variant, so they live here: `end(result)` stops
 * the game with that result. That result is final: Undo can't take it back, only New game moves on.
 */
import { useCallback, useMemo, useState } from 'react';
import type { Variant, VariantStatus } from '@rook-and-roll/engine';

export interface HistoryEntry<State, Move> {
  state: State;
  /** The move that led to this state (none for the start). */
  move: Move | null;
}

/**
 * The seed for a new game: `?seed=123` in the address replays the same cards (handy for testing
 * and bug reports), otherwise a fresh random one.
 */
function startSeed(): number {
  const fromUrl = Number(new URLSearchParams(window.location.search).get('seed'));
  return Number.isInteger(fromUrl) && fromUrl > 0 ? fromUrl : randomSeed();
}
const randomSeed = () => Date.now() >>> 0;

export function useLocalGame<State, Move>(variant: Variant<State, Move>) {
  const [history, setHistory] = useState<HistoryEntry<State, Move>[]>(() => [
    { state: variant.setup({ seed: startSeed() }), move: null },
  ]);
  /** A result decided outside the rules: a resignation or an agreed draw. */
  const [ended, setEnded] = useState<VariantStatus | null>(null);

  const current = history[history.length - 1];
  const ruleStatus = useMemo(() => variant.status(current.state), [variant, current]);
  const status = ended ?? ruleStatus;
  const legalMoves = useMemo(() => (ended ? [] : variant.legalMoves(current.state)), [variant, current, ended]);

  const play = useCallback(
    (move: Move) => setHistory((h) => [...h, { state: variant.applyMove(h[h.length - 1].state, move), move }]),
    [variant],
  );
  const undo = useCallback(() => {
    if (!ended) setHistory((h) => (h.length > 1 ? h.slice(0, -1) : h));
  }, [ended]);
  const reset = useCallback(() => {
    setEnded(null);
    setHistory([{ state: variant.setup({ seed: randomSeed() }), move: null }]);
  }, [variant]);

  const moves = history.slice(1).map((e) => e.move as Move);

  return {
    state: current.state,
    lastMove: current.move,
    status,
    legalMoves,
    moves,
    history,
    play,
    undo,
    reset,
    end: setEnded,
    canUndo: history.length > 1 && !ended,
  };
}
