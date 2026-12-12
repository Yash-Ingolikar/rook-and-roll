import { Uno } from '@rook-and-roll/variants';
import { Dialog } from '../Dialog';
import { BackButton, Section, Steps, Terms } from './parts';

export function UnoRules({ open, onClose }: { open: boolean; onClose(): void }) {
  return (
    <Dialog open={open} onClose={onClose} title="How UNO Chess works" footer={<BackButton onClose={onClose} />}>
      <p className="mb-6 leading-relaxed">
        Each turn you draw a card, and the card decides your turn. Pieces move as in normal chess, and checkmate wins.
      </p>
      <Section title="The deck">
        <p className="mb-3 text-sm leading-relaxed text-stone-600">{Uno.UNO_DECK_NOTE}</p>
        <div className="overflow-hidden rounded-xl border border-stone-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-stone-50 text-stone-500">
              <tr>
                <th className="px-3 py-2 font-semibold">Card</th>
                <th className="px-3 py-2 font-semibold">Copies</th>
                <th className="px-3 py-2 font-semibold">What it does</th>
              </tr>
            </thead>
            <tbody>
              {Uno.UNO_DECK.map((r) => (
                <tr key={r.card} className="border-t border-stone-100">
                  <td className="px-3 py-2 font-bold text-stone-900">{r.card}</td>
                  <td className="px-3 py-2 tabular-nums">{r.copies}</td>
                  <td className="px-3 py-2">{r.effect}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
      <Section title="A turn, step by step">
        <Steps items={Uno.UNO_TURN} />
      </Section>
      <Section title="Moves within a turn">
        <Terms items={Uno.UNO_MOVES} />
      </Section>
      <Section title="Card details">
        <Terms items={Uno.UNO_CARD_DETAILS} />
      </Section>
    </Dialog>
  );
}
