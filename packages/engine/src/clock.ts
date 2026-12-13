/**
 * Chess clocks, as pure functions over plain JSON, so the same code runs the clock in a local game
 * (in the browser) and in an online game (on the server, which is the only clock that counts there).
 *
 * How a clock works here:
 * - Each side (army) has its own time. Only one clock runs at a time: the clock of the side the
 *   variant says is acting (`Variant.clockSide`, which defaults to `Variant.turn`).
 * - On one screen, nothing runs until the first action of the game. Online, White's clock starts
 *   the moment the second player joins (`startClock`).
 * - When the acting side changes, the side that just finished gets the increment ("+2" in 3+2).
 *   In UNO Chess one turn has several actions (draw, pick, moves): the clock keeps running through
 *   all of them and only switches when the other army is to act.
 * - Times are in milliseconds; `now` is a timestamp in ms (Date.now() on whichever machine owns the clock).
 */
import type { Color } from './variant';

/** A time control such as 3+2: 3 minutes each, plus 2 seconds after every turn. */
export interface TimeControl {
  /** Starting time per side, in seconds. */
  initial: number;
  /** Seconds added to a side's clock after each of its turns. */
  increment: number;
}

/** The presets offered when starting a game. Ids are stable: they are saved with games and will key ratings. */
export const TIME_CONTROL_PRESETS = [
  { id: '1+0', name: 'Bullet', control: { initial: 60, increment: 0 } },
  { id: '3+2', name: 'Blitz', control: { initial: 180, increment: 2 } },
  { id: '5+0', name: 'Blitz', control: { initial: 300, increment: 0 } },
  { id: '5+5', name: 'Blitz', control: { initial: 300, increment: 5 } },
  { id: '10+0', name: 'Rapid', control: { initial: 600, increment: 0 } },
] as const satisfies readonly { id: string; name: string; control: TimeControl }[];

export type TimeControlId = (typeof TIME_CONTROL_PRESETS)[number]['id'];

/** The preset with this id, or null for "no clock" and unknown ids. */
export function timeControlById(id: string | null | undefined): TimeControl | null {
  return TIME_CONTROL_PRESETS.find((p) => p.id === id)?.control ?? null;
}

export function isTimeControlId(id: unknown): id is TimeControlId {
  return TIME_CONTROL_PRESETS.some((p) => p.id === id);
}

export interface ClockState {
  control: TimeControl;
  /** Time left for each side at the moment `since`, in ms. */
  remaining: Record<Color, number>;
  /** The side whose clock is running, or null before the first action and after the game ends. */
  running: Color | null;
  /** When `running` started counting (ms timestamp). Meaningless while nothing runs. */
  since: number;
}

export function newClock(control: TimeControl): ClockState {
  const ms = control.initial * 1000;
  return { control, remaining: { w: ms, b: ms }, running: null, since: 0 };
}

/** Time left for `side` at `now`, never below zero. */
export function timeLeft(clock: ClockState, side: Color, now: number): number {
  const base = clock.remaining[side];
  return clock.running === side ? Math.max(0, base - (now - clock.since)) : Math.max(0, base);
}

/** The side whose time has run out at `now`, if any. */
export function flagged(clock: ClockState, now: number): Color | null {
  return clock.running && timeLeft(clock, clock.running, now) <= 0 ? clock.running : null;
}

/** When the running side runs out of time, or null if nothing runs. */
export function flagTime(clock: ClockState): number | null {
  return clock.running ? clock.since + clock.remaining[clock.running] : null;
}

/** Start the clock for `side` now, if it isn't running yet (online: when the second player joins). */
export function startClock(clock: ClockState, side: Color, now: number): ClockState {
  return clock.running === null ? { ...clock, running: side, since: now } : clock;
}

/**
 * Record an action. `next` is the side that acts after it (null when the game just ended).
 * Starts the clock on the first action, charges the running side for the time it used, and gives
 * the increment when the acting side changes.
 */
export function afterAction(clock: ClockState, next: Color | null, now: number): ClockState {
  if (clock.running === null) {
    // First action of the game: the clock starts now for whoever acts next.
    return next === null ? clock : { ...clock, running: next, since: now };
  }
  const side = clock.running;
  const remaining = { ...clock.remaining, [side]: timeLeft(clock, side, now) };
  if (next !== side) remaining[side] += clock.control.increment * 1000;
  return { ...clock, remaining, running: next, since: now };
}

/** Stop the clock (the game ended), keeping the times shown. */
export function stopClock(clock: ClockState, now: number): ClockState {
  if (clock.running === null) return clock;
  const side = clock.running;
  return { ...clock, remaining: { ...clock.remaining, [side]: timeLeft(clock, side, now) }, running: null, since: now };
}

/** "4:59", "0:09.4" under ten seconds, "1:02:03" past an hour. */
export function formatClock(ms: number): string {
  const total = Math.max(0, ms);
  if (total < 10_000) {
    const tenths = Math.floor(total / 100);
    return `0:0${Math.floor(tenths / 10)}.${tenths % 10}`;
  }
  const secs = Math.ceil(total / 1000);
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = String(secs % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}
