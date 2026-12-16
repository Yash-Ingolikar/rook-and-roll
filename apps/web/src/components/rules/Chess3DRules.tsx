import { Chess3D } from '@rook-and-roll/variants';
import { Dialog } from '../Dialog';
import { BackButton, Bullets, Section, Terms } from './parts';

export function Chess3DRules({ open, onClose }: { open: boolean; onClose(): void }) {
  return (
    <Dialog open={open} onClose={onClose} title="How 3D Chess works" footer={<BackButton onClose={onClose} />}>
      <Section title="The rules">
        <Bullets items={Chess3D.CHESS3D_BASICS} />
      </Section>
      <Section title="The Warriors">
        <Terms items={Chess3D.WARRIORS.map((w) => ({ title: `${w.piece} = ${w.warrior}`, text: w.attack }))} />
      </Section>
      <Section title="The board">
        <Bullets
          items={[
            'Tap a warrior to see where it can go, then tap a square. Drag to turn the board, pinch or scroll to zoom.',
            'Reset view brings the camera back. The 2D board button shows the position flat, as in the other modes.',
            'Animations never cost you time: your opponent\'s clock starts the moment you move.',
            'Turn animations off, or set the 3D picture quality, in Settings.',
          ]}
        />
      </Section>
    </Dialog>
  );
}
