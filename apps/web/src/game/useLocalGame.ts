/**
 * A game played on one screen: the current position, the history for undo, the move list and,
 * when a time control was chosen, the chess clock. Works with any Variant; the page decides how to
 * draw it.
 *
 * Resigning and agreed draws are not rules of any variant, so they live here: `end(result)` stops
 * the game with that result. That result is final: Undo can't take it back, only New game moves on.
 *
 * Clocks follow the shared rules in packages/engine/src/clock.ts (the same code the server uses):
 * nothing runs until the first action, and running out of time ends the game with the variant's
 * own `timeout` rule. Undo is off in timed games, as on any chess clock.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  afterAction,
  clockSideOf,
  flagTime,
  newClock,
  stopClock,
  timeControlById,
  type ClockState,
  type Variant,
  type VariantStatus,
} from '@rook-and-roll/engine';
import type { GameController, HistoryEntry } from './controller';

export type { HistoryEntry } from './controller';

/**
 * The seed for a new game: `?seed=123` in the address replays the same cards (handy for testing
 * and bug reports), otherwise a fresh random one.
 */
function startSeed(): number {
  const fromUrl = Number(new URLSearchParams(window.location.search).get('seed'));
  return Number.isInteger(fromUrl) && fromUrl > 0 ? fromUrl : randomSeed();
}
const randomSeed = () => Date.now() >>> 0;

export interface LocalGameOptions {
  /** Preset id such as "3+2"; null or unknown means no clock. */
  timeControl?: string | null;
}

export function useLocalGame<State, Move>(variant: Variant<State, Move>, options: LocalGameOptions = {}): GameController<State, Move> {
  const control = timeControlById(options.timeControl);
  const [history, setHistory] = useState<HistoryEntry<State, Move>[]>(() => [
    { state: variant.setup({ seed: startSeed() }), move: null },
  ]);
  /** A result decided outside the rules: a resignation, an agreed draw, or a timeout. */
  const [ended, setEnded] = useState<VariantStatus | null>(null);
  const [clock, setClock] = useState<ClockState | null>(() => (control ? newClock(control) : null));

  const current = history[history.length - 1];
  const ruleStatus = useMemo(() => variant.status(current.state), [variant, current]);
  const status = ended ?? ruleStatus;
  const legalMoves = useMemo(() => (ended ? [] : variant.legalMoves(current.state)), [variant, current, ended]);

  const play = useCallback(
    (move: Move) => {
      const next = variant.applyMove(current.state, move);
      setHistory((h) => [...h, { state: next, move }]);
      setClock((c) => {
        if (!c) return c;
        const stillPlaying = variant.status(next).kind === 'playing';
        return afterAction(c, stillPlaying ? clockSideOf(variant, next) : null, Date.now());
      });
    },
    [variant, current],
  );

  const end = useCallback((result: VariantStatus) => {
    setEnded(result);
    setClock((c) => (c ? stopClock(c, Date.now()) : c));
  }, []);

  // End the game the moment the running clock reaches zero.
  useEffect(() => {
    if (!clock || status.kind !== 'playing') return;
    const at = flagTime(clock);
    if (at === null) return;
    const timer = setTimeout(() => end(variant.timeout(current.state)), Math.max(0, at - Date.now()));
    return () => clearTimeout(timer);
  }, [clock, status.kind, variant, current, end]);

  const undo = useCallback(() => {
    if (!ended && !clock) setHistory((h) => (h.length > 1 ? h.slice(0, -1) : h));
  }, [ended, clock]);
  const reset = useCallback(() => {
    setEnded(null);
    setClock(control ? newClock(control) : null);
    setHistory([{ state: variant.setup({ seed: randomSeed() }), move: null }]);
    // `control` is rebuilt every render; its id is what matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [variant, options.timeControl]);

  return {
    variant,
    state: current.state,
    lastMove: current.move,
    status,
    legalMoves,
    moves: history.slice(1).map((e) => e.move as Move),
    history,
    play,
    clock: clock ? { clock, offset: 0 } : null,
    perspective: 'w',
    names: null,
    local: { undo, reset, end, canUndo: history.length > 1 && !ended && !clock },
    online: null,
  };
}
