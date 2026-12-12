/**
 * Small building blocks shared by every game page.
 */
import { Link } from 'react-router';
import { squareName, type Attacker, type Board, type ChessMove, type Kind, type VariantStatus } from '@rook-and-roll/engine';
import { ThemePicker } from '../ThemePicker';

export const PIECE_NAMES: Record<Kind, string> = { p: 'Pawn', n: 'Knight', b: 'Bishop', r: 'Rook', q: 'Queen', k: 'King' };
const PROMOTION_NAMES: Record<string, string> = { q: 'Queen', r: 'Rook', b: 'Bishop', n: 'Knight' };

/** Page frame: back link, title, theme picker, then the board beside (or above, on phones) the side panel. */
export function GameShell({ title, board, children }: { title: string; board: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-6xl px-3 py-4 sm:px-6">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link to="/" className="text-sm font-semibold text-stone-500 hover:text-stone-800">
            ← All variants
          </Link>
          <h1 className="text-2xl font-extrabold tracking-tight text-stone-900">{title}</h1>
        </div>
        <ThemePicker />
      </header>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="mx-auto w-full max-w-[min(100%,calc(100vh-180px))]">{board}</div>
        <aside className="flex flex-col gap-4">{children}</aside>
      </div>
    </div>
  );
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

/** One line saying whose turn it is, or how the game ended. Green once the game is over. */
export function StatusBanner({ status, children }: { status: VariantStatus; children: React.ReactNode }) {
  return (
    <div
      className={`rounded-xl px-4 py-3 text-lg font-bold ${
        status.kind === 'playing' ? 'bg-white text-stone-800 shadow-sm' : 'bg-emerald-600 text-white'
      }`}
      role="status"
    >
      {children}
    </div>
  );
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

/** Asks which move a tap meant: a promotion piece, or (Evolution) hit and run vs stay. */
export function MoveChoice({ moves, onChoose, onCancel }: { moves: ChessMove[]; onChoose(m: ChessMove): void; onCancel(): void }) {
  const label = (m: ChessMove) => {
    if (m.promotion) return `Promote to ${PROMOTION_NAMES[m.promotion]}`;
    if (m.hitAndRun) return 'Capture and hop back';
    return 'Capture and stay';
  };
  return (
    <div className="rounded-xl bg-white p-3 shadow-sm">
      <p className="mb-2 text-sm font-semibold text-stone-600">Choose your move</p>
      <div className="flex flex-wrap gap-2">
        {moves.map((m, i) => (
          <button
            key={i}
            type="button"
            onClick={() => onChoose(m)}
            className="rounded-lg border border-stone-300 px-3 py-2 text-sm font-semibold hover:bg-stone-100"
          >
            {m.promotion && <img src={`/pieces/${m.color}${m.promotion as Kind}.svg`} alt="" className="mr-1 inline h-6 w-6" />}
            {label(m)}
          </button>
        ))}
        <button type="button" onClick={onCancel} className="px-3 py-2 text-sm text-stone-500 hover:text-stone-800">
          Cancel
        </button>
      </div>
    </div>
  );
}

/** Classic two-column move list: White's move, Black's move. */
export function MoveList({ moves, empty }: { moves: string[]; empty: string }) {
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
        </ol>
      )}
    </div>
  );
}

/** "White wins by checkmate", "Draw: stalemate" */
export function resultText(status: VariantStatus, names: { w: string; b: string }): string {
  if (status.kind === 'won') return `${names[status.winner]} wins by ${status.reason}`;
  if (status.kind === 'draw') return `Draw: ${status.reason}`;
  return '';
}

/** The button row every game page shares. */
export function Controls({
  game,
  clear,
  flip,
  openRules,
  openEnd,
}: {
  game: { undo(): void; reset(): void; canUndo: boolean; status: { kind: string } };
  clear(): void;
  flip(): void;
  openRules(): void;
  openEnd(): void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      <Button onClick={() => { game.undo(); clear(); }} disabled={!game.canUndo}>
        Undo
      </Button>
      <Button onClick={flip}>Flip board</Button>
      <Button onClick={() => { game.reset(); clear(); }}>New game</Button>
      <Button onClick={openRules}>How it works</Button>
      <Button variant="light" onClick={openEnd} disabled={game.status.kind !== 'playing'}>
        Resign or draw
      </Button>
    </div>
  );
}
