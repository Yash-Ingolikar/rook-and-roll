import type { Kind } from '@rook-and-roll/engine';
import { Evolution } from '@rook-and-roll/variants';

const ORDER: Kind[] = ['p', 'n', 'b', 'r', 'q', 'k'];

/** Evolution Chess rules, built from the rule text in the variant package. */
export function Rulebook() {
  return (
    <div className="rounded-xl bg-white px-4 py-3 text-sm text-stone-700 shadow-sm">
      <h2 className="mb-2 text-base font-bold text-stone-900">How it works</h2>
      <ul className="mb-4 list-disc space-y-1 pl-5">
        {Evolution.BASIC_RULES.map((r) => (
          <li key={r}>{r}</li>
        ))}
      </ul>
      {ORDER.map((k) => (
        <section key={k} className="mb-3">
          <h3 className="mb-1 flex items-center gap-2 font-bold text-stone-900">
            <img src={`/pieces/w${k}.svg`} alt="" className="h-6 w-6" />
            {Evolution.PIECE_NAMES[k]}
          </h3>
          <dl className="space-y-1">
            {Evolution.PIECE_RULES[k].map((r) => (
              <div key={r.level} className="grid grid-cols-[4.5rem_1fr] gap-2">
                <dt className={`font-semibold ${r.level === 3 ? 'text-purple-700' : r.level === 2 ? 'text-blue-700' : 'text-stone-500'}`}>
                  {Evolution.LEVEL_NAMES[r.level]}
                </dt>
                <dd>{r.summary}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  );
}
