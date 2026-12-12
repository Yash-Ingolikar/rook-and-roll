/** Layout pieces for the rules dialogs. */

export function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mb-6 last:mb-0">
      <h3 className="mb-3 text-base font-bold text-stone-900">{title}</h3>
      {children}
    </section>
  );
}

/** A real sequence of steps, numbered. */
export function Steps({ items }: { items: string[] }) {
  return (
    <ol className="space-y-2.5">
      {items.map((r, i) => (
        <li key={r} className="flex gap-3">
          <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-stone-800 text-xs font-bold text-white">{i + 1}</span>
          <span className="leading-relaxed">{r}</span>
        </li>
      ))}
    </ol>
  );
}

export function Bullets({ items }: { items: React.ReactNode[] }) {
  return (
    <ul className="list-disc space-y-2 pl-5 leading-relaxed marker:text-stone-400">
      {items.map((r, i) => (
        <li key={i}>{r}</li>
      ))}
    </ul>
  );
}

/** "Title. text" pairs, title in bold. */
export function Terms({ items }: { items: { title: string; text: string }[] }) {
  return (
    <Bullets
      items={items.map((t) => (
        <>
          <strong className="font-semibold text-stone-900">{t.title}</strong> {t.text}
        </>
      ))}
    />
  );
}

export function Swatch({ swatch, title, text }: { swatch: React.ReactNode; title: string; text: string }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-stone-200 bg-white px-3 py-2.5">
      <span className="grid min-h-6 min-w-6 shrink-0 place-items-center">{swatch}</span>
      <span className="text-sm">
        <span className="block font-semibold text-stone-900">{title}</span>
        <span className="text-stone-500">{text}</span>
      </span>
    </div>
  );
}

export function BackButton({ onClose }: { onClose(): void }) {
  return (
    <button
      type="button"
      onClick={onClose}
      className="rounded-lg bg-stone-800 px-4 py-2 text-sm font-semibold text-white transition hover:bg-stone-700"
    >
      Back to the game
    </button>
  );
}
