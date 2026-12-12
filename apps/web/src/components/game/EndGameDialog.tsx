/**
 * Resign and Offer draw, each with its own confirmation. On one screen the player whose turn it
 * is resigns or offers; for a draw the other player accepts or declines on the same device.
 */
import type { Color, VariantStatus } from '@rook-and-roll/engine';
import { Dialog } from '../Dialog';
import { Button } from './ui';

const other = (c: Color): Color => (c === 'w' ? 'b' : 'w');

export function ResignDialog({
  open,
  onClose,
  player,
  names,
  onEnd,
}: {
  open: boolean;
  onClose(): void;
  /** The player who resigns: the one whose turn it is. */
  player: Color;
  names: Record<Color, string>;
  onEnd(result: VariantStatus): void;
}) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={`Resign as ${names[player]}?`}
      width="26rem"
      footer={
        <>
          <Button variant="light" onClick={onClose}>
            Keep playing
          </Button>
          <Button
            onClick={() => {
              onEnd({ kind: 'won', winner: other(player), reason: 'resignation' });
              onClose();
            }}
          >
            Resign
          </Button>
        </>
      }
    >
      <p className="text-stone-600">
        {names[other(player)]} wins. This is final: Undo can't take it back.
      </p>
    </Dialog>
  );
}

export function DrawDialog({
  open,
  onClose,
  player,
  names,
  onEnd,
}: {
  open: boolean;
  onClose(): void;
  /** The player offering the draw: the one whose turn it is. */
  player: Color;
  names: Record<Color, string>;
  onEnd(result: VariantStatus): void;
}) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={`${names[player]} offers a draw`}
      width="26rem"
      footer={
        <>
          <Button variant="light" onClick={onClose}>
            Decline
          </Button>
          <Button
            onClick={() => {
              onEnd({ kind: 'draw', reason: 'agreement' });
              onClose();
            }}
          >
            Accept draw
          </Button>
        </>
      }
    >
      <p className="text-stone-600">{names[other(player)]}, do you accept? The game ends as a draw, and Undo can't take it back.</p>
    </Dialog>
  );
}
