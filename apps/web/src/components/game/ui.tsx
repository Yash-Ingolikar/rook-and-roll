/**
 * Small building blocks shared by every game page.
 */
import { Link } from 'react-router';
import { squareName, type Attacker, type Board, type Kind, type VariantStatus } from '@rook-and-roll/engine';
import { AccountButton } from '../AccountDialog';
import { FriendsButton } from '../friends/FriendsDialog';
import { SettingsButton } from '../SettingsDialog';
import { ThemePicker } from '../ThemePicker';

export const PIECE_NAMES: Record<Kind, string> = { p: 'Pawn', n: 'Knight', b: 'Bishop', r: 'Rook', q: 'Queen', k: 'King' };

/** Page frame: back link, title, theme picker, then the board beside (or above, on phones) the side panel. */
export function GameShell({
  title,
  board,
  overlay,
  top,
  bottom,
  children,
  wide = false,
}: {
  title: string;
  board: React.ReactNode;
  /** A wide board (3D Chess): uses more of a big screen; the board box is 5:4, not square. */
  wide?: boolean;
  /** Above and below the board: the players and their clocks (see PlayerBar). */
  top?: React.ReactNode;
  bottom?: React.ReactNode;
  /** Shown over the board, such as a promotion or hit-and-run choice. */
  overlay?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className={`mx-auto px-3 py-4 sm:px-6 ${wide ? 'max-w-[1800px]' : 'max-w-6xl'}`}>
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link to="/" className="text-sm font-semibold text-stone-500 hover:text-stone-800">
            ← All variants
          </Link>
          <h1 className="text-2xl font-extrabold tracking-tight text-stone-900">{title}</h1>
        </div>
        <div className="flex items-center gap-2">
          <FriendsButton />
          <AccountButton />
          <ThemePicker />
          <SettingsButton />
        </div>
      </header>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className={`mx-auto w-full ${boardWidth(wide, !!(top || bottom))}`}>
          {top}
          {/* The board's own box, so a choice can sit exactly over it. */}
          <div className="relative">
            {board}
            {overlay}
          </div>
          {bottom}
        </div>
        <aside className="flex flex-col gap-4">{children}</aside>
      </div>
    </div>
  );
}

/** How wide the board may grow: as wide as the column, but never taller than the screen leaves room for. */
function boardWidth(wide: boolean, bars: boolean): string {
  if (wide) return bars ? 'max-w-[min(100%,calc((100vh-250px)*1.25))] space-y-2' : 'max-w-[min(100%,calc((100vh-150px)*1.25))]';
  return bars ? 'max-w-[min(100%,calc(100vh-290px))] space-y-2' : 'max-w-[min(100%,calc(100vh-180px))]';
}

export function Button({ children, variant = 'dark', ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'dark' | 'light' }) {
  const look =
    variant === 'dark'
      ? 'bg-stone-800 text-white hover:bg-stone-700'
      : 'border border-stone-300 bg-white text-stone-800 hover:bg-stone-100';
  return (
    <button
      type="button"
      className={`rounded-lg px-3 py-2 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-800 disabled:opacity-40 ${look}`}
      {...props}
    >
      {children}
    </button>
  );
}

/** One line saying whose turn it is, or how the game ended (with the score, 1-0). Green once the game is over. */
export function StatusBanner({ status, children }: { status: VariantStatus; children: React.ReactNode }) {
  const score = resultScore(status);
  return (
    <div
      className={`flex items-center justify-between gap-3 rounded-xl px-4 py-3 text-lg font-bold ${
        status.kind === 'playing' ? 'bg-white text-stone-800 shadow-sm' : 'bg-emerald-600 text-white'
      }`}
      role="status"
    >
      <span>{children}</span>
      {score && <span className="shrink-0 rounded-lg bg-white/20 px-2.5 py-0.5 font-mono text-xl tabular-nums">{score}</span>}
    </div>
  );
}

/**
 * The result in chess notation: 1-0 (White wins), 0-1 (Black wins), ½-½ (draw). "White" is the
 * player who started as White, even after UNO Chess Reverses. No score for an aborted game or one
 * still going.
 */
export function resultScore(status: VariantStatus): string | null {
  if (status.kind === 'won') return status.winner === 'w' ? '1-0' : '0-1';
  if (status.kind === 'draw') return status.reason === 'game aborted' ? null : '½-½';
  return null;
}

/** "the Rook on a1 using its phase, and the Knight on f6" */
export function describeAttackers(board: Board, attackers: Attacker[], powerName?: (power: string) => string): string {
  return attackers
    .map((a) => {
      const how = a.power && powerName ? ` using its ${powerName(a.power)}` : '';
      return `the ${PIECE_NAMES[board[a.square]!.kind]} on ${squareName(a.square)}${how}`;
    })
    .join(' and ');
}

/** Red panel explaining a check. */
export function CheckPanel({ heading, children }: { heading: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border-2 border-red-600 bg-red-50 px-4 py-3 text-sm text-red-900">
      <p className="font-bold">{heading}</p>
      <div className="mt-1 space-y-1">{children}</div>
    </div>
  );
}

export function movableText(board: Board, squares: number[]): string {
  return squares.map((s) => `${PIECE_NAMES[board[s]!.kind]} ${squareName(s)}`).join(', ');
}

/** Classic two-column move list: White's move, Black's move, and the result (1-0) at the end. */
export function MoveList({ moves, empty, status }: { moves: string[]; empty: string; status?: VariantStatus }) {
  const score = status ? resultScore(status) : null;
  const rows: [string, string?][] = [];
  moves.forEach((text, i) => {
    if (i % 2 === 0) rows.push([text]);
    else rows[rows.length - 1][1] = text;
  });
  return (
    <div className="max-h-64 overflow-y-auto rounded-xl bg-white px-4 py-3 text-sm shadow-sm">
      {rows.length === 0 ? (
        <p className="text-stone-500">{empty}</p>
      ) : (
        <ol className="grid grid-cols-[2.5rem_1fr_1fr] gap-y-1 font-mono">
          {rows.map(([w, b], i) => (
            <li key={i} className="contents">
              <span className="text-stone-400">{i + 1}.</span>
              <span>{w}</span>
              <span>{b ?? ''}</span>
            </li>
          ))}
          {score && <li className="col-span-3 pt-1 text-center font-bold text-stone-800">{score}</li>}
        </ol>
      )}
    </div>
  );
}

/** "White wins by checkmate", "Draw: stalemate" */
export function resultText(status: VariantStatus, names: { w: string; b: string }): string {
  if (status.kind === 'won') return `${names[status.winner]} wins by ${status.reason}`;
  if (status.kind === 'draw') return status.reason === 'game aborted' ? 'Game aborted' : `Draw by ${status.reason}`;
  return '';
}
