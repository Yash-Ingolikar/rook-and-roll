/**
 * Evolution Chess rules, built from the rule text in the variant package so the rules screen and
 * the engine never disagree.
 */
import type { Kind, Level } from '@rook-and-roll/engine';
import { Evolution } from '@rook-and-roll/variants';
import { Dialog } from '../Dialog';
import { BackButton, Section, Steps, Swatch } from './parts';

const ORDER: Kind[] = ['p', 'n', 'b', 'r', 'q', 'k'];

const LEVEL_STYLE: Record<Level, string> = {
  1: 'bg-stone-100 text-stone-600',
  2: 'bg-blue-100 text-blue-800',
  3: 'bg-purple-100 text-purple-800',
};

export function EvolutionRules({ open, onClose }: { open: boolean; onClose(): void }) {
  return (
    <Dialog open={open} onClose={onClose} title="How Evolution Chess works" footer={<BackButton onClose={onClose} />}>
      <Section title="The basics">
        <Steps items={Evolution.BASIC_RULES} />
      </Section>

      <Section title="Reading the board">
        <div className="grid gap-2 sm:grid-cols-3">
          <Swatch swatch={<span className="h-5 w-5 rounded-sm bg-blue-600/60" />} title="Level 2" text="Blue square, badge 2" />
          <Swatch swatch={<span className="h-5 w-5 rounded-sm bg-purple-600/60" />} title="Maxed" text="Purple square, badge M" />
          <Swatch swatch={<span className="h-4 w-4 rotate-45 bg-stone-500/60" />} title="New move" text="Diamond hint on the board" />
        </div>
      </Section>

      <Section title="Every piece, level by level">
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
      </Section>
    </Dialog>
  );
}
