/**
 * The Friends button in the header and its panel: your username, challenges and friend requests
 * waiting for you, adding a friend by username, your friends (with who is online and a Challenge
 * button), and what you sent. Friends are for signed-in players; guests see how to sign in.
 */
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { normalizeUsername, type ChallengeInfo, type Friend, type PlayerCard } from '@rook-and-roll/online';
import { getVariant } from '@rook-and-roll/variants';
import { signIn, signInAvailable, SIGN_IN_METHODS, useAuth } from '../../auth';
import { friendInviteUrl, friendsApi } from '../../friends/api';
import { CopyLink } from '../CopyLink';
import { useFriends, useFriendsBadge } from '../../friends/useFriends';
import { Dialog } from '../Dialog';
import { Button } from '../game/ui';
import { ChallengeDialog } from './ChallengeDialog';

export function FriendsButton() {
  const [open, setOpen] = useState(false);
  const badge = useFriendsBadge();
  if (!signInAvailable) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={badge ? `Friends (${badge} waiting)` : 'Friends'}
        title="Friends"
        className="relative grid h-9 w-9 place-items-center rounded-full text-stone-600 transition hover:bg-stone-200 hover:text-stone-900 focus-visible:outline-2 focus-visible:outline-stone-800"
      >
        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true">
          <circle cx="9" cy="8" r="3.5" />
          <path d="M2.5 20c0-3.5 3-5.5 6.5-5.5s6.5 2 6.5 5.5" />
          <circle cx="17" cy="9" r="2.5" />
          <path d="M17 14c2.5 0 4.5 1.5 4.5 4.5" />
        </svg>
        {badge > 0 && (
          <span className="absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-red-600 px-1 text-xs font-bold text-white ring-2 ring-[#faf9f6]">
            {badge}
          </span>
        )}
      </button>
      <FriendsDialog open={open} onClose={() => setOpen(false)} />
    </>
  );
}

export function FriendsDialog({ open, onClose }: { open: boolean; onClose(): void }) {
  const user = useAuth((s) => s.user);
  const { data, error, refresh } = useFriends();
  const [challenging, setChallenging] = useState<PlayerCard | null>(null);

  useEffect(() => {
    if (open) void refresh();
  }, [open, refresh]);

  return (
    <>
      <Dialog open={open} onClose={onClose} title="Friends" width="34rem">
        {!user ? (
          <SignInPrompt />
        ) : !data ? (
          <p className="py-6 text-center text-stone-600">{error ? `Could not load your friends. ${error}` : 'Loading…'}</p>
        ) : (
          <div className="space-y-7">
            <UsernameRow username={data.me.username} />
            {data.challenges.incoming.length > 0 && (
              <Section title="Challenges for you">
                {data.challenges.incoming.map((c) => (
                  <IncomingChallenge key={c.id} c={c} onDone={onClose} />
                ))}
              </Section>
            )}
            {data.requests.incoming.length > 0 && (
              <Section title="Friend requests">
                {data.requests.incoming.map((r) => (
                  <IncomingRequest key={r.username} player={r} />
                ))}
              </Section>
            )}
            <AddFriend />
            <InviteLink code={data.me.inviteCode} />
            <Section title={`Your friends${data.friends.length ? ` (${data.friends.length})` : ''}`}>
              {data.friends.length === 0 ? (
                <p className="text-sm text-stone-500">No friends yet. Send your invite link, add someone by their username, or add them after a game together.</p>
              ) : (
                data.friends.map((f) => <FriendRow key={f.username} friend={f} onChallenge={() => setChallenging(f)} />)
              )}
            </Section>
            {data.challenges.outgoing.length > 0 && (
              <Section title="Challenges you sent">
                {data.challenges.outgoing.map((c) => (
                  <OutgoingChallenge key={c.id} c={c} onOpen={onClose} />
                ))}
              </Section>
            )}
            {data.requests.outgoing.length > 0 && (
              <Section title="Requests you sent">
                {data.requests.outgoing.map((r) => (
                  <OutgoingRequest key={r.username} player={r} />
                ))}
              </Section>
            )}
          </div>
        )}
      </Dialog>
      <ChallengeDialog friend={challenging} onClose={() => setChallenging(null)} onSent={onClose} />
    </>
  );
}

function SignInPrompt() {
  const ready = useAuth((s) => s.ready);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="space-y-4">
      <p className="text-stone-700">Sign in to keep a friends list, see who is online and challenge them to a game.</p>
      <p className="text-sm text-stone-500">Guests can still play anyone: start an online game and send the link.</p>
      {SIGN_IN_METHODS.map((m) => (
        <Button key={m.id} disabled={!ready} onClick={() => signIn(m.id).catch((e) => setError((e as Error).message))}>
          {m.label}
        </Button>
      ))}
      {error && <p className="text-sm text-red-700">{error}</p>}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="mb-2 text-sm font-bold uppercase tracking-wide text-stone-500">{title}</h3>
      <ul className="space-y-2">{children}</ul>
    </section>
  );
}

/** One player line: initial, name, @username, then whatever actions fit. */
function Row({ player, online, note, children }: { player: PlayerCard; online?: boolean; note?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-stone-200 bg-white px-3 py-2.5">
      <span className="relative grid h-9 w-9 shrink-0 place-items-center rounded-full bg-stone-200 font-bold text-stone-700" aria-hidden="true">
        {player.name.slice(0, 1).toUpperCase()}
        {online !== undefined && (
          <span className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full ring-2 ring-white ${online ? 'bg-emerald-500' : 'bg-stone-300'}`} />
        )}
      </span>
      <span className="min-w-[10rem] flex-1">
        <span className="block truncate font-semibold text-stone-900">{player.name}</span>
        <span className="block text-sm break-words text-stone-500">
          @{player.username}
          {online !== undefined && <span className="sr-only">{online ? ', online' : ', offline'}</span>}
          {note && <> · {note}</>}
        </span>
      </span>
      {children && <span className="ml-auto flex shrink-0 gap-2">{children}</span>}
    </li>
  );
}

/** Runs a change and shows its error, if any, under the row's buttons. */
function useAction() {
  const run = useFriends((s) => s.run);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const act = async <T,>(fn: () => Promise<T>): Promise<T | undefined> => {
    setBusy(true);
    setError(null);
    try {
      return await run(fn);
    } catch (e) {
      setError((e as Error).message);
      return undefined;
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, act };
}

function UsernameRow({ username }: { username: string }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(username);
  const { busy, error, act } = useAction();
  useEffect(() => setValue(username), [username]);

  if (!editing) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-stone-100 px-4 py-3">
        <p className="text-sm text-stone-600">
          Friends find you as <span className="font-mono text-base font-bold text-stone-900">@{username}</span>
        </p>
        <Button variant="light" onClick={() => setEditing(true)}>
          Change
        </Button>
      </div>
    );
  }
  const valid = normalizeUsername(value) !== null;
  return (
    <form
      className="space-y-2 rounded-xl bg-stone-100 px-4 py-3"
      onSubmit={async (e) => {
        e.preventDefault();
        if ((await act(() => friendsApi.setUsername(value))) !== undefined) setEditing(false);
      }}
    >
      <label className="block text-sm font-semibold text-stone-700" htmlFor="friends-username">
        Your username
      </label>
      <div className="flex gap-2">
        <input
          id="friends-username"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          maxLength={21}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          className="min-w-0 flex-1 rounded-lg border border-stone-300 bg-white px-3 py-2 font-mono text-base focus:border-stone-800 focus:outline-none"
        />
        <Button type="submit" disabled={busy || !valid}>
          Save
        </Button>
        <Button variant="light" onClick={() => setEditing(false)}>
          Cancel
        </Button>
      </div>
      <p className={`text-sm ${error ? 'text-red-700' : 'text-stone-500'}`}>{error ?? '3 to 20 letters, numbers or underscores.'}</p>
    </form>
  );
}

function AddFriend() {
  const [value, setValue] = useState('');
  const [done, setDone] = useState<string | null>(null);
  const { busy, error, act } = useAction();
  const valid = normalizeUsername(value) !== null;
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setDone(null);
        const r = await act(() => friendsApi.sendRequest(value));
        if (!r) return;
        const name = `@${normalizeUsername(value)}`;
        setDone(r.result === 'friends' ? `You and ${name} are now friends.` : r.result === 'already-friends' ? `${name} is already your friend.` : `Request sent to ${name}.`);
        setValue('');
      }}
    >
      <label htmlFor="friends-add" className="mb-2 block text-sm font-bold uppercase tracking-wide text-stone-500">
        Add a friend
      </label>
      <div className="flex gap-2">
        <input
          id="friends-add"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="@username"
          maxLength={21}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          className="min-w-0 flex-1 rounded-lg border border-stone-300 bg-white px-3 py-2 font-mono text-base focus:border-stone-800 focus:outline-none"
        />
        <Button type="submit" disabled={busy || !valid}>
          Send request
        </Button>
      </div>
      {(error || done) && <p className={`mt-2 text-sm ${error ? 'text-red-700' : 'text-emerald-800'}`}>{error ?? done}</p>}
    </form>
  );
}

/** Your invite link: whoever opens it while signed in becomes your friend in one tap. */
function InviteLink({ code }: { code: string | null }) {
  const { busy, error, act } = useAction();
  const [confirmReset, setConfirmReset] = useState(false);
  return (
    <section>
      <h3 className="mb-2 text-sm font-bold uppercase tracking-wide text-stone-500">Invite link</h3>
      {code ? (
        <div className="space-y-2">
          <CopyLink url={friendInviteUrl(code)} label="Your friend invite link" shareTitle="Be my friend on Rook & Roll" />
          <p className="text-sm text-stone-500">
            Anyone who opens this link and signs in becomes your friend.{' '}
            {confirmReset ? (
              <>
                Old link stops working.{' '}
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    await act(() => friendsApi.inviteCode(true));
                    setConfirmReset(false);
                  }}
                  className="font-semibold text-red-700 underline"
                >
                  Make a new link
                </button>{' '}
                <button type="button" onClick={() => setConfirmReset(false)} className="font-semibold text-stone-700 underline">
                  Keep this one
                </button>
              </>
            ) : (
              <button type="button" onClick={() => setConfirmReset(true)} className="font-semibold text-stone-700 underline">
                Make a new link
              </button>
            )}
          </p>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="light" disabled={busy} onClick={() => act(() => friendsApi.inviteCode(false))}>
            Get my invite link
          </Button>
          <p className="text-sm text-stone-500">Send it to a friend: one tap and you're friends.</p>
        </div>
      )}
      {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
    </section>
  );
}

function FriendRow({ friend, onChallenge }: { friend: Friend; onChallenge(): void }) {
  const [confirm, setConfirm] = useState(false);
  const { busy, error, act } = useAction();
  return (
    <>
      <Row player={friend} online={friend.online} note={friend.online ? 'online' : undefined}>
        {confirm ? (
          <>
            <Button variant="light" onClick={() => setConfirm(false)}>
              Keep
            </Button>
            <Button disabled={busy} onClick={() => act(() => friendsApi.remove(friend.username))} className="rounded-lg bg-red-700 px-3 py-2 text-sm font-semibold text-white hover:bg-red-600 disabled:opacity-40">
              Remove
            </Button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => setConfirm(true)}
              aria-label={`Remove ${friend.name} from friends`}
              title="Remove friend"
              className="grid h-9 w-9 place-items-center rounded-lg text-stone-400 transition hover:bg-stone-100 hover:text-stone-700"
            >
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
            <Button onClick={onChallenge}>Challenge</Button>
          </>
        )}
      </Row>
      {error && <p className="px-1 text-sm text-red-700">{error}</p>}
    </>
  );
}

function IncomingRequest({ player }: { player: PlayerCard }) {
  const { busy, error, act } = useAction();
  return (
    <>
      <Row player={player} note="wants to be friends">
        <Button variant="light" disabled={busy} onClick={() => act(() => friendsApi.answerRequest(player.username, false))}>
          Decline
        </Button>
        <Button disabled={busy} onClick={() => act(() => friendsApi.answerRequest(player.username, true))}>
          Accept
        </Button>
      </Row>
      {error && <p className="px-1 text-sm text-red-700">{error}</p>}
    </>
  );
}

function OutgoingRequest({ player }: { player: PlayerCard }) {
  const { busy, error, act } = useAction();
  return (
    <>
      <Row player={player} note="request sent">
        <Button variant="light" disabled={busy} onClick={() => act(() => friendsApi.cancelRequest(player.username))}>
          Cancel
        </Button>
      </Row>
      {error && <p className="px-1 text-sm text-red-700">{error}</p>}
    </>
  );
}

/** "UNO Chess · 3+2 · you play Black" */
export function describeChallenge(c: ChallengeInfo, forChallenged: boolean): string {
  const name = getVariant(c.variant)?.meta.name ?? c.variant;
  const clock = c.timeControl ?? 'no clock';
  const yours = forChallenged ? c.theirColor : c.theirColor === 'w' ? 'b' : 'w';
  return `${name} · ${clock} · you play ${yours === 'w' ? 'White' : 'Black'}`;
}

/** Accept: tell the server, then go to the game. */
export function useAcceptChallenge(onDone?: () => void) {
  const navigate = useNavigate();
  const action = useAction();
  const accept = async (id: string) => {
    if ((await action.act(() => friendsApi.answerChallenge(id, 'accept'))) === undefined) return;
    onDone?.();
    navigate(`/game/${id}`);
  };
  const decline = (id: string) => action.act(() => friendsApi.answerChallenge(id, 'decline'));
  return { ...action, accept, decline };
}

function IncomingChallenge({ c, onDone }: { c: ChallengeInfo; onDone(): void }) {
  const { busy, error, accept, decline } = useAcceptChallenge(onDone);
  return (
    <>
      <Row player={c.player} note={describeChallenge(c, true)}>
        <Button variant="light" disabled={busy} onClick={() => decline(c.id)}>
          Decline
        </Button>
        <Button disabled={busy} onClick={() => accept(c.id)}>
          Play
        </Button>
      </Row>
      {error && <p className="px-1 text-sm text-red-700">{error}</p>}
    </>
  );
}

function OutgoingChallenge({ c, onOpen }: { c: ChallengeInfo; onOpen(): void }) {
  const navigate = useNavigate();
  const { busy, error, act } = useAction();
  const status = c.status === 'declined' ? 'declined' : c.status === 'accepted' ? 'accepted' : 'waiting';
  return (
    <>
      <Row player={c.player} note={`${describeChallenge(c, false)} · ${status}`}>
        {c.status === 'pending' && (
          <Button variant="light" disabled={busy} onClick={() => act(() => friendsApi.answerChallenge(c.id, 'cancel'))}>
            Cancel
          </Button>
        )}
        {c.status !== 'declined' && (
          <Button
            onClick={() => {
              onOpen();
              navigate(`/game/${c.id}`);
            }}
          >
            Open
          </Button>
        )}
      </Row>
      {error && <p className="px-1 text-sm text-red-700">{error}</p>}
    </>
  );
}
