/**
 * A game played on one screen, by two people or against the bot: the current position, the
 * history for undo, the move list and, when a time control was chosen, the chess clock. Works
 * with any Variant; the page decides how to draw it.
 *
 * Resigning and agreed draws are not rules of any variant, so they live here: `end(result)` stops
 * the game with that result. That result is final: Undo can't take it back, only New game moves on.
 *
 * Clocks follow the shared rules in packages/engine/src/clock.ts (the same code the server uses):
 * nothing runs until the first action, and running out of time ends the game with the variant's
 * own `timeout` rule. Undo is off in timed games, as on any chess clock.
 *
 * Against the bot (`options.bot`): whenever the bot's seat is to act, the hook asks the bot (in a
 * Web Worker, see src/bot/client.ts) with only what that seat may see (`variant.viewFor`), and
 * plays its answer. The bot's clock runs while it thinks. Undo takes back the person's last action
 * and every bot action after it.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { acceptsDraw, botLevelById, thinkTime, type BotLevelId } from '@rook-and-roll/bot';
import {
  afterAction,
  clockSideOf,
  flagTime,
  newClock,
  opposite,
  stopClock,
  timeControlById,
  timeLeft,
  type ClockState,
  type Color,
  type Variant,
  type VariantStatus,
} from '@rook-and-roll/engine';
import { useAuth } from '../auth';
import { think } from '../bot/client';
import { waitForIdle } from './sceneGate';
import type { BotControls, GameController, HistoryEntry } from './controller';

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

/** The bot never answers faster than this, so its move doesn't land the instant yours does. */
const BOT_MIN_DELAY_MS = 350;
/** Drawing a card (a forced action) waits a little longer, so you can follow the cards. */
const BOT_FORCED_DELAY_MS = 600;

export interface LocalGameOptions {
  /** Preset id such as "3+2"; null or unknown means no clock. */
  timeControl?: string | null;
  /** Play against the bot: its seat and difficulty. Leave out for two people on one screen. */
  bot?: { seat: Color; level: BotLevelId } | null;
}

export function useLocalGame<State, Move>(variant: Variant<State, Move>, options: LocalGameOptions = {}): GameController<State, Move> {
  const control = timeControlById(options.timeControl);
  const botSeat = options.bot?.seat ?? null;
  const botLevel = botLevelById(options.bot?.level) ?? null;
  const [history, setHistory] = useState<HistoryEntry<State, Move>[]>(() => [
    { state: variant.setup({ seed: startSeed() }), move: null },
  ]);
  /** A result decided outside the rules: a resignation, an agreed draw, or a timeout. */
  const [ended, setEnded] = useState<VariantStatus | null>(null);
  const [clock, setClock] = useState<ClockState | null>(() => (control ? newClock(control) : null));
  const [thinking, setThinking] = useState(false);
  const [botError, setBotError] = useState<string | null>(null);
  /** Against the bot, you are called by your name (your account's, or the guest name you chose). */
  const myName = useAuth((s) => s.displayName);

  const current = history[history.length - 1];
  const ruleStatus = useMemo(() => variant.status(current.state), [variant, current]);
  const status = ended ?? ruleStatus;
  const actor = variant.turn(current.state);
  const botToAct = !!botLevel && status.kind === 'playing' && actor === botSeat;
  const allMoves = useMemo(() => (ended ? [] : variant.legalMoves(current.state)), [variant, current, ended]);
  // The person can't move for the bot.
  const legalMoves = botToAct ? [] : allMoves;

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

  // The bot's turn: ask it, then play its answer. Undo, New game or the end of the game cancel it.
  const clockRef = useRef(clock);
  clockRef.current = clock;
  useEffect(() => {
    if (!botToAct || !botLevel || botSeat === null) return;
    const started = Date.now();
    const c = clockRef.current;
    const timeMs = thinkTime(
      botLevel,
      c && control ? { leftMs: timeLeft(c, clockSideOf(variant, current.state), started), incrementMs: control.increment * 1000 } : undefined,
    );
    setThinking(true);
    setBotError(null);
    const job = think({
      variantId: variant.meta.id,
      view: variant.viewFor(current.state, botSeat),
      level: botLevel.id,
      timeMs,
      seed: (started ^ history.length * 7919) >>> 0,
    });
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    void job.answer.then((a) => {
      if (cancelled) return;
      // While developing (npm run dev), the browser console shows how the bot decided.
      if (import.meta.env.DEV) console.debug('[bot]', a);
      if (!a.ok) {
        setThinking(false);
        setBotError(a.error);
        return;
      }
      // The bot only saw its own view: match its answer against the real legal moves.
      const move = allMoves.find((m) => variant.sameMove(m, a.move as Move));
      if (!move) {
        setThinking(false);
        setBotError('The bot chose a move that is not allowed.');
        return;
      }
      const wait = (a.reason === 'only-move' ? BOT_FORCED_DELAY_MS : BOT_MIN_DELAY_MS) - (Date.now() - started);
      timer = setTimeout(() => {
        if (cancelled) return;
        // On the 3D board, let the last capture finish before the bot answers. Only the bot's
        // clock runs while it waits; other boards never make it wait.
        void waitForIdle().then(() => {
          if (cancelled) return;
          setThinking(false);
          play(move);
        });
      }, Math.max(0, wait));
    });
    return () => {
      cancelled = true;
      clearTimeout(timer);
      job.cancel();
      setThinking(false);
    };
    // Re-run only when the position or the game's state changes; `history.length` and the
    // clock are read for the seed and the time budget, not as triggers.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [botToAct, current, variant, botLevel?.id, botSeat]);

  /** Did the person (not the bot) make the action that led to history entry `i`? */
  const personMoved = useCallback(
    (h: HistoryEntry<State, Move>[], i: number) => i > 0 && variant.turn(h[i - 1].state) !== botSeat,
    [variant, botSeat],
  );
  const canUndo = !ended && !clock && (botSeat === null ? history.length > 1 : history.some((_, i) => personMoved(history, i)));

  const undo = useCallback(() => {
    if (ended || clock) return;
    setBotError(null);
    setHistory((h) => {
      if (botSeat === null) return h.length > 1 ? h.slice(0, -1) : h;
      // Take back the person's last action and every bot action after it.
      let last = h.length - 1;
      while (last > 0 && !personMoved(h, last)) last--;
      return last > 0 ? h.slice(0, last) : h;
    });
  }, [ended, clock, botSeat, personMoved]);

  const reset = useCallback(() => {
    setEnded(null);
    setBotError(null);
    setClock(control ? newClock(control) : null);
    setHistory([{ state: variant.setup({ seed: randomSeed() }), move: null }]);
    // `control` is rebuilt every render; its id is what matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [variant, options.timeControl]);

  const offerDraw = useCallback(() => {
    if (botSeat === null || status.kind !== 'playing') return false;
    const yes = acceptsDraw(variant, variant.viewFor(current.state, botSeat), botSeat, history.length - 1);
    if (yes) end({ kind: 'draw', reason: 'agreement' });
    return yes;
  }, [variant, current, botSeat, status.kind, end, history.length]);

  const bot: BotControls | null =
    botLevel && botSeat !== null ? { seat: botSeat, level: botLevel, thinking, offerDraw, error: botError } : null;
  const names = bot ? ({ [opposite(bot.seat)]: myName, [bot.seat]: `Bot (${bot.level.name})` } as Record<Color, string>) : null;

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
    perspective: bot ? opposite(bot.seat) : 'w',
    names,
    local: { undo, reset, end, canUndo },
    online: null,
    bot,
  };
}
