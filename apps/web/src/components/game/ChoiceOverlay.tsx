/**
 * When one tap could mean several moves, the board asks right there: a card over the board with a
 * big button per choice. Covers promotion (four pieces) and the Maxed bishop's hit and run (stay,
 * or hop back). Esc or a tap outside the card cancels.
 */
import { useEffect } from 'react';
import { squareName, type ChessMove, type Kind } from '@rook-and-roll/engine';
import { PIECE_NAMES } from './ui';

export function ChoiceOverlay({ moves, onChoose, onCancel }: { moves: ChessMove[]; onChoose(m: ChessMove): void; onCancel(): void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onCancel();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);

  const first = moves[0];
  const promotion = moves.every((m) => m.promotion);
  const from = squareName(first.from);
  const to = squareName(first.to);
  const title = promotion ? 'Promote your pawn' : `${PIECE_NAMES[first.piece]} on ${from} takes on ${to}`;
  const subtitle = promotion ? `Choose what it becomes on ${to}.` : 'Hit and run: after the capture it may hop back where it started.';

  return (
    <div
      className="absolute inset-0 z-10 grid place-items-center rounded-md bg-stone-900/35 p-3"
      onClick={(e) => e.target === e.currentTarget && onCancel()}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="w-full max-w-sm rounded-2xl bg-white p-4 shadow-2xl sm:p-5">
        <p className="text-lg font-extrabold leading-tight text-stone-900">{title}</p>
        <p className="mt-1 text-sm text-stone-500">{subtitle}</p>
        <div className={`mt-4 grid gap-2 ${promotion ? 'grid-cols-4' : 'grid-cols-2'}`}>
          {moves.map((m, i) => (
            <button
              key={i}
              type="button"
              autoFocus={i === 0}
              onClick={() => onChoose(m)}
              className="flex flex-col items-center gap-1 rounded-xl border-2 border-stone-200 px-2 py-3 text-sm font-bold text-stone-800 transition hover:border-stone-800 hover:bg-stone-50 focus-visible:border-stone-800 focus-visible:outline-none"
            >
              <img src={`/pieces/${m.color}${(m.promotion ?? m.piece) as Kind}.svg`} alt="" className="h-12 w-12" />
              {promotion ? PIECE_NAMES[m.promotion as Kind] : m.hitAndRun ? `Hop back to ${from}` : `Stay on ${to}`}
            </button>
          ))}
        </div>
        <button type="button" onClick={onCancel} className="mt-3 w-full rounded-lg py-2 text-sm font-semibold text-stone-500 hover:bg-stone-100 hover:text-stone-800">
          Cancel
        </button>
      </div>
    </div>
  );
}
