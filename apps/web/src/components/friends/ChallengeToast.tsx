/**
 * Keeps the friends list fresh for the whole site, and pops up a card at the bottom of the screen
 * when a friend challenges you, wherever you are on the site. While a dialog is open the card
 * waits (an open dialog blocks the rest of the page, and the Friends dialog lists challenges anyway).
 */
import { useEffect, useState } from 'react';
import { useFriends, useFriendsPolling } from '../../friends/useFriends';
import { useOpenDialogs } from '../Dialog';
import { playSounds } from '../../game/sounds';
import { Button } from '../game/ui';
import { describeChallenge, useAcceptChallenge } from './FriendsDialog';

export function FriendsLayer() {
  useFriendsPolling();
  const incoming = useFriends((s) => s.data?.challenges.incoming);
  const [dismissed, setDismissed] = useState<Set<string>>(() => new Set());
  const dialogOpen = useOpenDialogs((s) => s.count > 0);
  const c = dialogOpen ? undefined : incoming?.find((x) => !dismissed.has(x.id));
  const hide = (id: string) => setDismissed((d) => new Set(d).add(id));
  const { busy, error, accept, decline } = useAcceptChallenge(() => c && hide(c.id));

  // A chime once per new challenge.
  const [chimed, setChimed] = useState<string | null>(null);
  useEffect(() => {
    if (c && c.id !== chimed) {
      setChimed(c.id);
      playSounds(['start']);
    }
  }, [c, chimed]);

  if (!c) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex justify-center p-3 sm:p-5">
      <div role="alert" className="pointer-events-auto w-full max-w-md rounded-2xl border-2 border-stone-900 bg-white p-4 shadow-2xl">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="font-bold text-stone-900">{c.player.name} challenges you!</p>
            <p className="text-sm text-stone-600">{describeChallenge(c, true)}</p>
          </div>
          <button
            type="button"
            onClick={() => hide(c.id)}
            aria-label="Hide (answer later in Friends)"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-xl leading-none text-stone-500 hover:bg-stone-100"
          >
            ×
          </button>
        </div>
        <div className="mt-3 flex justify-end gap-2">
          <Button variant="light" disabled={busy} onClick={() => decline(c.id)}>
            Decline
          </Button>
          <Button disabled={busy} onClick={() => accept(c.id)}>
            Play
          </Button>
        </div>
        {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
      </div>
    </div>
  );
}
