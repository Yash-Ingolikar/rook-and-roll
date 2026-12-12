/**
 * Resign or agree a draw. Allowed at any time in every mode. On one screen both players are at the
 * same device, so either may resign, and a draw needs both to agree.
 */
import type { Color, VariantStatus } from '@rook-and-roll/engine';
import { Dialog } from '../Dialog';
import { Button } from './ui';

export function EndGameDialog({
  open,
  onClose,
  names,
  onEnd,
}: {
  open: boolean;
  onClose(): void;
  /** Display names of the players, e.g. White and Black, or Player 1 and Player 2. */
  names: Record<Color, string>;
  onEnd(result: VariantStatus): void;
}) {
  const end = (result: VariantStatus) => {
    onEnd(result);
    onClose();
  };
  return (
    <Dialog open={open} onClose={onClose} title="End the game" width="26rem">
      <p className="mb-4 text-stone-600">A player can resign at any time, or both can agree to a draw. Undo takes it back.</p>
      <div className="grid gap-2">
        {(['w', 'b'] as const).map((c) => (
          <Button key={c} variant="light" onClick={() => end({ kind: 'won', winner: c === 'w' ? 'b' : 'w', reason: 'resignation' })}>
            {names[c]} resigns
          </Button>
        ))}
        <Button onClick={() => end({ kind: 'draw', reason: 'agreement' })}>We agree to a draw</Button>
      </div>
    </Dialog>
  );
}
