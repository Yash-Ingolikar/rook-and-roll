/**
 * The strip above and below the board: who plays that army and their clock.
 * Shown when the game has a clock or is online.
 */
import { useEffect, useState } from 'react';
import { clockSideOf, formatClock, opposite, timeLeft, type Color } from '@rook-and-roll/engine';
import type { ClockView, GameController } from '../../game/controller';

/** Re-renders this component about ten times a second while `active`. */
function useTicker(active: boolean) {
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setTick((t) => t + 1), 100);
    return () => clearInterval(id);
  }, [active]);
}

export function ClockFace({ view, army, active }: { view: ClockView; army: Color; active: boolean }) {
  const running = view.clock.running === army;
  useTicker(running);
  const ms = timeLeft(view.clock, army, Date.now() + view.offset);
  const low = ms < 20_000;
  const look = running
    ? low
      ? 'bg-red-600 text-white'
      : 'bg-stone-900 text-white'
    : active
      ? 'bg-white text-stone-900 ring-2 ring-stone-900'
      : 'bg-stone-200/80 text-stone-500';
  return (
    <div
      className={`min-w-[6.5rem] rounded-lg px-3 py-1.5 text-right font-mono text-2xl font-bold tabular-nums transition-colors ${look}`}
      role="timer"
      aria-label={`${army === 'w' ? 'White' : 'Black'} clock: ${formatClock(ms)}`}
    >
      {formatClock(ms)}
    </div>
  );
}

export function PlayerBar({
  army,
  name,
  detail,
  clock,
  active,
  you,
  connected,
}: {
  /** The army this strip belongs to (its King is shown, and its clock). */
  army: Color;
  name: string;
  /** A short second line, such as "White army" or "offline". */
  detail?: string;
  clock: ClockView | null;
  /** This army is to act. */
  active: boolean;
  you?: boolean;
  /** Online only: is this player connected right now? */
  connected?: boolean;
}) {
  return (
    <div className={`flex items-center gap-3 rounded-xl px-2 py-1.5 transition ${active ? 'bg-white shadow-sm' : ''}`}>
      <img src={`/pieces/${army}k.svg`} alt="" className="h-9 w-9 shrink-0" />
      <div className="min-w-0 flex-1 leading-tight">
        <div className="flex items-center gap-1.5">
          {connected !== undefined && (
            <span
              className={`inline-block h-2.5 w-2.5 shrink-0 rounded-full ${connected ? 'bg-emerald-500' : 'bg-stone-300'}`}
              title={connected ? 'Online' : 'Not connected'}
            />
          )}
          <span className="truncate font-bold text-stone-900">{name}</span>
          {you && <span className="shrink-0 rounded bg-stone-800 px-1.5 text-xs font-bold text-white">you</span>}
        </div>
        {detail && <div className="truncate text-xs text-stone-500">{detail}</div>}
      </div>
      {clock && <ClockFace view={clock} army={army} active={active} />}
    </div>
  );
}

/**
 * The strips for the top and bottom of the board, or nothing for an untimed game between two
 * people on one screen. Against the bot they show who is who and when the bot is thinking.
 * `seatOfArmy` says which player moves an army now (UNO Chess swaps them); `names` are the page's
 * own player names, replaced by the real names online.
 */
export function boardBars(
  game: GameController<unknown, unknown>,
  orientation: Color,
  names: Record<Color, string>,
  seatOfArmy: (army: Color) => Color = (army) => army,
  detailOf?: (army: Color) => string,
): { top?: React.ReactNode; bottom?: React.ReactNode } {
  if (!game.clock && !game.online && !game.bot) return {};
  const acting = game.status.kind === 'playing' ? clockSideOf(game.variant, game.state) : null;
  const bar = (army: Color) => {
    const seat = seatOfArmy(army);
    const online = game.online;
    return (
      <PlayerBar
        army={army}
        name={(game.names ?? names)[seat]}
        detail={game.bot?.thinking && game.bot.seat === seat ? 'Thinking…' : detailOf?.(army)}
        clock={game.clock}
        active={acting === army}
        you={(!!online && online.seat === seat) || (!!game.bot && game.bot.seat !== seat)}
        connected={online ? !!online.game.seats[seat]?.connected : undefined}
      />
    );
  };
  return { top: bar(opposite(orientation)), bottom: bar(orientation) };
}
