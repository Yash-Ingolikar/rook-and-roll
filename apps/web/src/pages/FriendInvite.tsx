/**
 * /friend/:code — a friend's invite link. Signed in: one tap on "Add friend" and you are friends.
 * Guests are asked to sign in first. Nothing happens without that tap, so a link alone can't make
 * friendships behind anyone's back.
 */
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { INVITE_CODE_PATTERN, type InviteInfo } from '@rook-and-roll/online';
import { signIn, signInAvailable, SIGN_IN_METHODS, useAuth } from '../auth';
import { AccountButton } from '../components/AccountDialog';
import { FriendsButton } from '../components/friends/FriendsDialog';
import { Button } from '../components/game/ui';
import { friendsApi } from '../friends/api';
import { useFriends } from '../friends/useFriends';

export function FriendInvite() {
  const { code = '' } = useParams();
  const { ready, user } = useAuth();
  const run = useFriends((s) => s.run);
  const [invite, setInvite] = useState<InviteInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const valid = INVITE_CODE_PATTERN.test(code);

  useEffect(() => {
    if (!user || !valid) return;
    let live = true;
    setError(null);
    friendsApi
      .invite(code)
      .then((i) => live && setInvite(i))
      .catch((e) => live && setError((e as Error).message));
    return () => {
      live = false;
    };
  }, [user, code, valid]);

  const accept = async () => {
    setBusy(true);
    setError(null);
    try {
      setInvite(await run(() => friendsApi.acceptInvite(code)));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  let body: React.ReactNode;
  if (!valid) body = <Message title="This invite link doesn't work">Check that the whole link was copied, or ask your friend for a new one.</Message>;
  else if (!signInAvailable) body = <Message title="Friends aren't available here">Sign-in is not set up on this server.</Message>;
  else if (!ready) body = <Message title="One moment…" />;
  else if (!user)
    body = (
      <Message title="You've been invited to be friends">
        <p>Sign in to accept. Friends can see when you're online and challenge each other to a game.</p>
        <div className="mt-5 flex justify-center">
          {SIGN_IN_METHODS.map((m) => (
            <Button key={m.id} onClick={() => signIn(m.id).catch((e) => setError((e as Error).message))}>
              {m.label}
            </Button>
          ))}
        </div>
      </Message>
    );
  else if (error && !invite) body = <Message title="This invite link no longer works">{error}</Message>;
  else if (!invite) body = <Message title="One moment…" />;
  else if (invite.self)
    body = (
      <Message title="This is your own invite link">
        Send it to a friend. When they open it and sign in, you become friends.
      </Message>
    );
  else
    body = (
      <Message title={invite.friends ? `You and ${invite.name} are friends` : `Add ${invite.name} as a friend?`}>
        <p className="font-mono text-stone-500">@{invite.username}</p>
        <div className="mt-5 flex justify-center gap-2">
          {invite.friends ? (
            <Link to="/" className="rounded-lg bg-stone-800 px-4 py-2 font-semibold text-white">
              Pick a variant to play
            </Link>
          ) : (
            <>
              <Link to="/" className="rounded-lg border border-stone-300 bg-white px-4 py-2 font-semibold text-stone-800">
                Not now
              </Link>
              <Button onClick={accept} disabled={busy}>
                {busy ? 'Adding…' : 'Add friend'}
              </Button>
            </>
          )}
        </div>
        {invite.friends && <p className="mt-4 text-sm text-stone-500">Challenge them from the Friends button at the top.</p>}
      </Message>
    );

  return (
    <div className="mx-auto max-w-5xl px-4 pb-16 pt-4 sm:px-6">
      <div className="flex items-center justify-between gap-1">
        <Link to="/" className="text-sm font-semibold text-stone-500 hover:text-stone-800">
          ← Rook &amp; Roll
        </Link>
        <div className="flex gap-1">
          <FriendsButton />
          <AccountButton />
        </div>
      </div>
      {body}
      {error && invite && <p className="mx-auto mt-4 max-w-md rounded-lg bg-red-50 px-3 py-2 text-center text-sm text-red-800">{error}</p>}
    </div>
  );
}

function Message({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="mx-auto mt-16 max-w-md rounded-2xl border-2 border-stone-900/10 bg-white px-6 py-8 text-center">
      <h1 className="text-2xl font-black text-stone-900">{title}</h1>
      {children && <div className="mt-3 text-stone-600">{children}</div>}
    </div>
  );
}
