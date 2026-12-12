/**
 * Evolution Chess rules in a dialog over the game. Built from the rule text in the variant package,
 * so the rules screen and the engine never disagree.
 */
import { useEffect, useRef } from 'react';
import type { Kind, Level } from '@rook-and-roll/engine';
import { Evolution } from '@rook-and-roll/variants';

const ORDER: Kind[] = ['p', 'n', 'b', 'r', 'q', 'k'];

const LEVEL_STYLE: Record<Level, string> = {
  1: 'bg-stone-100 text-stone-600',
  2: 'bg-blue-100 text-blue-800',
  3: 'bg-purple-100 text-purple-800',
};

export function RulesDialog({ open, onClose }: { open: boolean; onClose(): void }) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      // A click on the dimmed backdrop lands on the dialog element itself: close.
      onClick={(e) => e.target === ref.current && onClose()}
      aria-labelledby="rules-title"
      className="m-auto max-h-[88vh] w-[min(46rem,calc(100%-1.5rem))] flex-col overflow-hidden rounded-2xl bg-[#faf9f6] p-0 text-stone-800 shadow-2xl backdrop:bg-stone-900/55 backdrop:backdrop-blur-sm open:flex"
    >
      <header className="flex items-center justify-between gap-4 border-b border-stone-200 bg-white px-5 py-4 sm:px-7">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-stone-400">Rulebook</p>
          <h2 id="rules-title" className="text-xl font-extrabold text-stone-900 sm:text-2xl">
            How Evolution Chess works
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close rules"
          className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-stone-100 text-2xl leading-none text-stone-600 transition hover:bg-stone-200 hover:text-stone-900"
        >
          ×
        </button>
      </header>

      <div className="overflow-y-auto px-5 py-5 sm:px-7">
        <section className="mb-6">
          <h3 className="mb-3 text-sm font-bold uppercase tracking-wide text-stone-500">The basics</h3>
          <ol className="space-y-2.5">
            {Evolution.BASIC_RULES.map((r, i) => (
              <li key={r} className="flex gap-3">
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-stone-800 text-xs font-bold text-white">
                  {i + 1}
                </span>
                <span className="leading-relaxed">{r}</span>
              </li>
            ))}
          </ol>
        </section>

        <section className="mb-6">
          <h3 className="mb-3 text-sm font-bold uppercase tracking-wide text-stone-500">Reading the board</h3>
          <div className="grid gap-2 sm:grid-cols-3">
            <Swatch className="bg-blue-600/60" title="Level 2" text="Blue square, badge 2" />
            <Swatch className="bg-purple-600/60" title="Maxed" text="Purple square, badge M" />
            <Swatch className="rotate-45 scale-75 bg-stone-500/60" title="New move" text="Diamond hint on the board" />
          </div>
        </section>

        <section>
          <h3 className="mb-3 text-sm font-bold uppercase tracking-wide text-stone-500">Every piece, level by level</h3>
          <div className="grid gap-3">
            {ORDER.map((k) => (
              <article key={k} className="rounded-xl border border-stone-200 bg-white p-4">
                <h4 className="mb-3 flex items-center gap-2 text-lg font-bold text-stone-900">
                  <img src={`/pieces/w${k}.svg`} alt="" className="h-8 w-8" />
                  {Evolution.PIECE_NAMES[k]}
                </h4>
                <dl className="space-y-2.5">
                  {Evolution.PIECE_RULES[k].map((r) => (
                    <div key={r.level} className="grid gap-1 sm:grid-cols-[5.5rem_1fr] sm:gap-3">
                      <dt>
                        <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-bold ${LEVEL_STYLE[r.level]}`}>
                          {Evolution.LEVEL_NAMES[r.level]}
                        </span>
                      </dt>
                      <dd className="text-sm leading-relaxed text-stone-700">{r.summary}</dd>
                    </div>
                  ))}
                </dl>
              </article>
            ))}
          </div>
        </section>
      </div>

      <footer className="border-t border-stone-200 bg-white px-5 py-3 text-right sm:px-7">
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg bg-stone-800 px-4 py-2 text-sm font-semibold text-white transition hover:bg-stone-700"
        >
          Back to the game
        </button>
      </footer>
    </dialog>
  );
}

function Swatch({ className, title, text }: { className: string; title: string; text: string }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-stone-200 bg-white px-3 py-2.5">
      <span className={`inline-block h-5 w-5 shrink-0 rounded-sm ${className}`} />
      <span className="text-sm">
        <span className="block font-semibold text-stone-900">{title}</span>
        <span className="text-stone-500">{text}</span>
      </span>
    </div>
  );
}
