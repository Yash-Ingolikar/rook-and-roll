import { Territory } from '@rook-and-roll/variants';
import { TERRITORY_TINTS } from '../../settings';
import { Dialog } from '../Dialog';
import { Flag } from '../game/Flag';
import { BackButton, Bullets, Section, Steps, Swatch } from './parts';

export function TerritoryRules({ open, onClose }: { open: boolean; onClose(): void }) {
  return (
    <Dialog open={open} onClose={onClose} title="How Territory Chess works" footer={<BackButton onClose={onClose} />}>
      <Section title="Claiming squares">
        <Bullets items={Territory.TERRITORY_BASICS} />
      </Section>
      <Section title="Reading the board">
        <div className="grid gap-2 sm:grid-cols-2">
          {(['w', 'b'] as const).map((c) => (
            <Swatch
              key={c}
              swatch={
                // The bottom-left corner of a square, zoomed in so the flag is easy to see.
                <svg viewBox="0 50 50 50" className="h-8 w-8 overflow-hidden rounded-md">
                  <rect x={0} y={50} width={50} height={50} fill="#eeeed2" />
                  <rect x={0} y={50} width={50} height={50} fill={TERRITORY_TINTS[c]} />
                  <Flag x={0} y={0} color={c} />
                </svg>
              }
              title={c === 'w' ? "White's square" : "Black's square"}
              text={`${c === 'w' ? 'Orange' : 'Blue'} tint, ${c === 'w' ? 'white' : 'black'} corner flag`}
            />
          ))}
        </div>
      </Section>
      <Section title="How the game ends">
        <Steps items={Territory.TERRITORY_ENDINGS.map((e) => `${e.title}: ${e.text}`)} />
        <p className="mt-3 text-sm leading-relaxed text-stone-600">{Territory.TERRITORY_NO_DRAWS}</p>
      </Section>
    </Dialog>
  );
}
