/**
 * Challenge a friend: pick the variant, the clock and your army. The game is made at once with
 * your friend's seat kept for them, and you wait on the game page until they accept.
 */
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { TIME_CONTROL_PRESETS, type TimeControlId } from '@rook-and-roll/engine';
import type { PlayerCard } from '@rook-and-roll/online';
import { CATALOGUE } from '@rook-and-roll/variants';
import { friendsApi } from '../../friends/api';
import { useFriends } from '../../friends/useFriends';
import { useSettings } from '../../settings';
import { Dialog } from '../Dialog';
import { Chip, Group } from '../PlayDialog';
import { Button } from '../game/ui';

const PLAYABLE = CATALOGUE.filter((v) => v.availability === 'playable');

export function ChallengeDialog({ friend, onClose, onSent }: { friend: PlayerCard | null; onClose(): void; onSent?(): void }) {
  const settings = useSettings();
  const navigate = useNavigate();
  const run = useFriends((s) => s.run);
  const [variant, setVariant] = useState(PLAYABLE[0]?.id ?? '');
  const [timeControl, setTimeControl] = useState(settings.lastTimeControl);
  const [color, setColor] = useState(settings.lastColor);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (friend) setError(null);
  }, [friend]);

  const send = async () => {
    if (!friend) return;
    setBusy(true);
    setError(null);
    try {
      const game = await run(() =>
        friendsApi.challenge({
          username: friend.username,
          variant,
          timeControl: timeControl === 'none' ? null : (timeControl as TimeControlId),
          color,
        }),
      );
      settings.setLastPlay({ place: 'online', timeControl, color });
      onClose();
      onSent?.();
      navigate(`/game/${game.id}`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={!!friend}
      onClose={onClose}
      title={`Challenge ${friend?.name ?? ''}`}
      width="30rem"
      footer={
        <>
          <Button variant="light" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={send} disabled={busy || !variant}>
            {busy ? 'Sending…' : 'Send challenge'}
          </Button>
        </>
      }
    >
      <div className="space-y-6">
        <Group label="Variant" wrap>
          {PLAYABLE.map((v) => (
            <Chip key={v.id} selected={variant === v.id} onClick={() => setVariant(v.id)}>
              {v.name}
            </Chip>
          ))}
        </Group>
        <Group label="Clock" wrap>
          <Chip selected={timeControl === 'none'} onClick={() => setTimeControl('none')}>
            No clock
          </Chip>
          {TIME_CONTROL_PRESETS.map((p) => (
            <Chip key={p.id} selected={timeControl === p.id} onClick={() => setTimeControl(p.id)} sub={p.name}>
              {p.id}
            </Chip>
          ))}
        </Group>
        <Group label="You play" wrap>
          <Chip selected={color === 'w'} onClick={() => setColor('w')}>
            White
          </Chip>
          <Chip selected={color === 'random'} onClick={() => setColor('random')}>
            Random
          </Chip>
          <Chip selected={color === 'b'} onClick={() => setColor('b')}>
            Black
          </Chip>
        </Group>
        <p className="text-sm text-stone-500">
          {friend?.name} gets the challenge in their Friends list. It stays open for 10 minutes, and only they can take the other seat.
        </p>
        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
      </div>
    </Dialog>
  );
}
