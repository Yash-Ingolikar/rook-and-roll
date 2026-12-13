/**
 * The person button in the header: your name for online games, and sign-in when it is set up.
 * Guests can always play; signing in only adds things that need an account (friends, later ratings).
 */
import { useEffect, useState } from 'react';
import { signIn, signInAvailable, SIGN_IN_METHODS, signOut, useAuth } from '../auth';
import { Dialog } from './Dialog';
import { Button } from './game/ui';

export function AccountButton() {
  const [open, setOpen] = useState(false);
  const user = useAuth((s) => s.user);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={user ? `Account: ${user.name}` : 'Your name and sign-in'}
        title={user ? user.name : 'Your name and sign-in'}
        className="grid h-9 w-9 place-items-center overflow-hidden rounded-full text-stone-600 transition hover:bg-stone-200 hover:text-stone-900 focus-visible:outline-2 focus-visible:outline-stone-800"
      >
        {user?.photoUrl ? (
          <img src={user.photoUrl} alt="" className="h-8 w-8 rounded-full" referrerPolicy="no-referrer" />
        ) : (
          <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true">
            <circle cx="12" cy="8" r="4" />
            <path d="M4 21c0-4 4-6 8-6s8 2 8 6" />
          </svg>
        )}
      </button>
      <AccountDialog open={open} onClose={() => setOpen(false)} />
    </>
  );
}

export function AccountDialog({ open, onClose }: { open: boolean; onClose(): void }) {
  const { user, guestName, setGuestName, ready } = useAuth();
  const [name, setName] = useState(guestName);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => setName(guestName), [guestName, open]);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message || 'Sign-in failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} title={user ? 'Your account' : 'Playing as a guest'} width="26rem">
      {user ? (
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            {user.photoUrl && <img src={user.photoUrl} alt="" className="h-12 w-12 rounded-full" referrerPolicy="no-referrer" />}
            <div>
              <p className="text-lg font-bold">{user.name}</p>
              <p className="text-sm text-stone-500">Other players see this name.</p>
            </div>
          </div>
          <Button variant="light" disabled={busy} onClick={() => run(signOut)}>
            Sign out
          </Button>
        </div>
      ) : (
        <form
          className="space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            setGuestName(name);
            onClose();
          }}
        >
          <label className="block">
            <span className="text-sm font-semibold text-stone-700">Your name in online games</span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={24}
              className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-base focus:border-stone-800 focus:outline-none"
            />
          </label>
          <Button type="submit">Save name</Button>
          {signInAvailable && (
            <div className="border-t border-stone-200 pt-4">
              <p className="mb-3 text-sm text-stone-600">Sign in to keep a friends list. Guests can still play anyone with a link.</p>
              {SIGN_IN_METHODS.map((m) => (
                <Button key={m.id} variant="light" disabled={busy || !ready} onClick={() => run(() => signIn(m.id))}>
                  {m.label}
                </Button>
              ))}
            </div>
          )}
          {error && <p className="text-sm text-red-700">{error}</p>}
        </form>
      )}
    </Dialog>
  );
}
