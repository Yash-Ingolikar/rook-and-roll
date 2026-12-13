/**
 * The buttons and notices under the status line, the same on every game page:
 * - On one screen: Undo, Flip board, New game, How it works, Resign, Offer draw.
 * - Online: the invite link while waiting (or, for a challenge, who we wait for), draw offers,
 *   connection notices, Resign or Abort, Offer draw, and Rematch and "Add friend" once it is over.
 */
import { useEffect, useRef, useState } from 'react';
import { playSounds } from '../../game/sounds';
import { opposite, type Color } from '@rook-and-roll/engine';
import type { GameController } from '../../game/controller';
import { useAuth } from '../../auth';
import { friendsApi } from '../../friends/api';
import { useFriends } from '../../friends/useFriends';
import { PlayDialog } from '../PlayDialog';
import { DrawDialog, ResignDialog } from './EndGameDialog';
import { Button } from './ui';

export function GameActions({
  game,
  names,
  player,
  clear,
  flip,
  openRules,
}: {
  game: GameController<unknown, unknown>;
  /** Player names by seat. */
  names: Record<Color, string>;
  /** On one screen: the player who would resign or offer a draw (the one to act). */
  player: Color;
  clear(): void;
  flip(): void;
  openRules(): void;
}) {
  const [dialog, setDialog] = useState<'resign' | 'draw' | 'play' | null>(null);
  const over = game.status.kind !== 'playing';
  const close = () => setDialog(null);
  const { local, online } = game;
  const resigner = online?.seat ?? player;

  return (
    <>
      {online && <OnlinePanel game={game} names={names} />}

      <div className="flex flex-wrap gap-2">
        {local && (
          <Button onClick={() => { local.undo(); clear(); }} disabled={!local.canUndo} title={game.clock ? 'No undo in games with a clock' : undefined}>
            Undo
          </Button>
        )}
        <Button onClick={flip}>Flip board</Button>
        {(local || over) && <Button onClick={() => setDialog('play')}>New game</Button>}
        {online && over && online.seat && (
          <Button onClick={online.rematch} disabled={online.game.rematch[online.seat]}>
            {online.game.rematch[online.seat] ? 'Rematch asked' : 'Rematch'}
          </Button>
        )}
        <Button onClick={openRules}>How it works</Button>
        {online?.game.canAbort && online.seat ? (
          <Button variant="light" onClick={online.abort}>
            Abort
          </Button>
        ) : (
          (local || online?.seat) && (
            <Button variant="light" onClick={() => setDialog('resign')} disabled={over || !!online?.waiting}>
              Resign
            </Button>
          )
        )}
        {(local || online?.seat) && (
          <Button
            variant="light"
            onClick={() => (online ? online.offerDraw() : setDialog('draw'))}
            disabled={over || !!online?.waiting || (!!online && online.game.drawOffer === online.seat)}
          >
            {online && online.game.drawOffer === online.seat ? 'Draw offered' : 'Offer draw'}
          </Button>
        )}
      </div>

      <ResignDialog
        open={dialog === 'resign'}
        onClose={close}
        player={resigner}
        names={names}
        onEnd={(result) => (online ? online.resign() : local?.end(result))}
      />
      {local && <DrawDialog open={dialog === 'draw'} onClose={close} player={player} names={names} onEnd={local.end} />}
      <PlayDialog variantId={game.variant.meta.id} open={dialog === 'play'} onClose={close} />
    </>
  );
}

/** Online notices: invite link, connection, draw offers, rematch, and refused actions. */
function OnlinePanel({ game, names }: { game: GameController<unknown, unknown>; names: Record<Color, string> }) {
  const online = game.online!;
  const { seat } = online;
  const offer = online.game.drawOffer;
  const over = game.status.kind !== 'playing';
  const other = seat ? opposite(seat) : null;

  // The moment the second player arrives: say so (and that the clock is running), with a chime.
  const [justStarted, setJustStarted] = useState(false);
  const wasWaiting = useRef(online.waiting);
  useEffect(() => {
    if (wasWaiting.current && !online.waiting && !over) {
      setJustStarted(true);
      playSounds(['start']);
      const t = setTimeout(() => setJustStarted(false), 6000);
      wasWaiting.current = online.waiting;
      return () => clearTimeout(t);
    }
    wasWaiting.current = online.waiting;
  }, [online.waiting, over]);
  const joined = seat ? names[opposite(seat)] : names.b;

  return (
    <div className="space-y-2">
      {online.waiting && !over && !online.game.invited && <InviteBox url={online.inviteUrl} />}
      {online.waiting && !over && online.game.invited && seat && (
        <div className="rounded-xl border-2 border-dashed border-stone-400 bg-white px-4 py-3">
          <p className="font-bold text-stone-900">Waiting for {online.game.invited.name}</p>
          <p className="text-sm text-stone-600">
            Your challenge is in their Friends list. The game starts when they accept{game.clock ? ', and so does your clock' : ''}.
          </p>
        </div>
      )}
      {online.waiting && !over && online.game.invited && !seat && (
        <Notice tone="stone">This is a challenge between friends. Only {online.game.invited.name} can take the free seat.</Notice>
      )}
      {over && online.game.invited?.declined && <Notice tone="stone">{online.game.invited.name} declined the challenge.</Notice>}
      {justStarted && (
        <Notice tone="emerald">
          {joined} joined. The game has started{game.clock ? ' and the clock is running' : ''}.
        </Notice>
      )}
      {!over && !online.waiting && game.legalMoves.length > 0 && <Notice tone="emerald">Your turn.</Notice>}

      {online.connection !== 'open' && (
        <Notice tone="amber">{online.connection === 'connecting' ? 'Connecting…' : 'Connection lost. Reconnecting…'}</Notice>
      )}
      {!seat && <Notice tone="stone">You are watching this game. Both seats are taken.</Notice>}
      {seat && other && online.game.seats[other] && !online.game.seats[other]!.connected && !over && (
        <Notice tone="stone">
          {names[other]} is not connected. {game.clock ? 'Their clock keeps running.' : 'They can come back with the same link.'}
        </Notice>
      )}

      {offer && seat && offer !== seat && !over && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border-2 border-stone-800 bg-white px-4 py-3">
          <p className="flex-1 font-semibold">{names[offer]} offers a draw.</p>
          <Button variant="light" onClick={() => online.answerDraw(false)}>
            Decline
          </Button>
          <Button onClick={() => online.answerDraw(true)}>Accept</Button>
        </div>
      )}
      {offer && offer === seat && !over && <Notice tone="stone">Draw offered. Waiting for {names[opposite(seat)]} to answer.</Notice>}

      {over && seat && other && online.game.rematch[other] && !online.game.rematch[seat] && (
        <Notice tone="emerald">{names[other]} wants a rematch.</Notice>
      )}
      {over && online.game.rematch.nextId && <Notice tone="emerald">Starting the rematch…</Notice>}

      {over && seat && other && online.game.seats[other]?.signedIn && <AddFriend gameId={online.game.id} name={names[other]} />}

      {online.error && <Notice tone="red">{online.error}</Notice>}
    </div>
  );
}

/** After a game between two signed-in players: send the opponent a friend request. */
function AddFriend({ gameId, name }: { gameId: string; name: string }) {
  const signedIn = useAuth((s) => !!s.user);
  const run = useFriends((s) => s.run);
  const [state, setState] = useState<{ busy?: boolean; message?: string; error?: boolean }>({});
  if (!signedIn) return null;
  if (state.message) return <Notice tone={state.error ? 'red' : 'emerald'}>{state.message}</Notice>;
  const add = async () => {
    setState({ busy: true });
    try {
      const { result } = await run(() => friendsApi.addOpponent(gameId));
      setState({
        message: result === 'friends' ? `You and ${name} are now friends.` : result === 'already-friends' ? `${name} is already your friend.` : `Friend request sent to ${name}.`,
      });
    } catch (e) {
      setState({ message: (e as Error).message, error: true });
    }
  };
  return (
    <Button variant="light" disabled={state.busy} onClick={add}>
      Add {name} as a friend
    </Button>
  );
}

function InviteBox({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  const canShare = typeof navigator !== 'undefined' && 'share' in navigator;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked: the link is selectable in the box.
    }
  };
  return (
    <div className="rounded-xl border-2 border-dashed border-stone-400 bg-white px-4 py-3">
      <p className="font-bold text-stone-900">Waiting for your opponent</p>
      <p className="mb-2 text-sm text-stone-600">Send them this link. The game starts when they open it.</p>
      <div className="flex gap-2">
        <input
          readOnly
          value={url}
          onFocus={(e) => e.currentTarget.select()}
          aria-label="Invite link"
          className="min-w-0 flex-1 rounded-lg border border-stone-300 bg-stone-50 px-2 py-1.5 font-mono text-sm"
        />
        <Button onClick={copy}>{copied ? 'Copied' : 'Copy'}</Button>
        {canShare && (
          <Button variant="light" onClick={() => void navigator.share({ title: 'Play me on Rook & Roll', url }).catch(() => {})}>
            Share
          </Button>
        )}
      </div>
    </div>
  );
}

function Notice({ tone, children }: { tone: 'amber' | 'stone' | 'emerald' | 'red'; children: React.ReactNode }) {
  const look = {
    amber: 'bg-amber-100 text-amber-900',
    stone: 'bg-stone-200/70 text-stone-700',
    emerald: 'bg-emerald-100 text-emerald-900',
    red: 'bg-red-100 text-red-900',
  }[tone];
  return (
    <p className={`rounded-lg px-3 py-2 text-sm ${look}`} role="status">
      {children}
    </p>
  );
}
