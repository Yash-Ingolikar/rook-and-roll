/**
 * A modal dialog over the game: native <dialog>, so Esc and focus trapping come for free.
 * A click on the dimmed backdrop closes it.
 */
import { useEffect, useId, useRef } from 'react';
import { create } from 'zustand';

/** How many dialogs are open, so pop-ups such as a friend's challenge can wait until they close. */
export const useOpenDialogs = create<{ count: number }>()(() => ({ count: 0 }));

export function Dialog({
  open,
  onClose,
  title,
  children,
  footer,
  width = '46rem',
}: {
  open: boolean;
  onClose(): void;
  title: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  width?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
    if (!open) return;
    useOpenDialogs.setState((s) => ({ count: s.count + 1 }));
    return () => useOpenDialogs.setState((s) => ({ count: s.count - 1 }));
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      // A click on the backdrop lands on the dialog element itself.
      onClick={(e) => e.target === ref.current && onClose()}
      aria-labelledby={titleId}
      style={{ width: `min(${width}, calc(100% - 1.5rem))` }}
      className="m-auto max-h-[88vh] flex-col overflow-hidden rounded-2xl bg-[#faf9f6] p-0 text-stone-800 shadow-2xl backdrop:bg-stone-900/55 backdrop:backdrop-blur-sm open:flex"
    >
      <header className="flex items-center justify-between gap-4 border-b border-stone-200 bg-white px-5 py-4 sm:px-7">
        <h2 id={titleId} className="text-xl font-extrabold text-stone-900 sm:text-2xl">
          {title}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-stone-100 text-2xl leading-none text-stone-600 transition hover:bg-stone-200 hover:text-stone-900"
        >
          ×
        </button>
      </header>
      <div className="overflow-y-auto px-5 py-5 sm:px-7">{children}</div>
      {footer && <footer className="flex flex-wrap justify-end gap-2 border-t border-stone-200 bg-white px-5 py-3 sm:px-7">{footer}</footer>}
    </dialog>
  );
}
