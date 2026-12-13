/**
 * Sign-in for the site, behind one small interface so the provider can change.
 *
 * - Guests need nothing: they pick a display name (saved in this browser) and can start or join
 *   games from share links. Their seat in a game is kept by a per-game token (see online/api.ts).
 * - Signed-in players use Firebase Authentication (Google for now; GitHub or others can be added
 *   in `SIGN_IN_METHODS` and `firebase.ts`). The server checks their ID token and stores their
 *   account id with the seat, for friends lists and ratings later.
 *
 * Firebase's code is only downloaded when sign-in is set up (auth/config.ts), and then only once
 * the page has loaded, so guests never wait for it.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { FIREBASE_CONFIG } from './config';

export interface AuthUser {
  uid: string;
  name: string;
  photoUrl: string | null;
}

/** Sign-in methods offered on the account screen. Add an entry here and in firebase.ts to offer another. */
export const SIGN_IN_METHODS = [{ id: 'google', label: 'Continue with Google' }] as const;
export type SignInMethod = (typeof SIGN_IN_METHODS)[number]['id'];

/** What any login provider must do. `firebase.ts` is the one we use. */
export interface AuthProvider {
  onChange(cb: (user: AuthUser | null) => void): () => void;
  signIn(method: SignInMethod): Promise<void>;
  signOut(): Promise<void>;
  getIdToken(): Promise<string | null>;
}

export const signInAvailable = FIREBASE_CONFIG !== null;

interface AuthStore {
  /** False until the provider has said whether someone is signed in. */
  ready: boolean;
  user: AuthUser | null;
  guestName: string;
  /** The name other players see: the account name when signed in, else the guest name. */
  displayName: string;
  setGuestName(name: string): void;
}

const randomGuestName = () => `Guest ${Math.floor(1000 + Math.random() * 9000)}`;

export const useAuth = create<AuthStore>()(
  persist(
    (set, get) => {
      const initial = randomGuestName();
      return {
        ready: !signInAvailable,
        user: null,
        guestName: initial,
        displayName: initial,
        setGuestName: (raw) => {
          const guestName = raw.trim().slice(0, 24) || get().guestName;
          set({ guestName, displayName: get().user?.name ?? guestName });
        },
      };
    },
    {
      name: 'rook-and-roll-player',
      partialize: (s) => ({ guestName: s.guestName }),
      merge: (saved, current) => {
        const guestName = (saved as { guestName?: string } | undefined)?.guestName ?? current.guestName;
        return { ...current, guestName, displayName: current.user?.name ?? guestName };
      },
    },
  ),
);

let provider: Promise<AuthProvider> | null = null;

function loadProvider(): Promise<AuthProvider> | null {
  if (!FIREBASE_CONFIG) return null;
  provider ??= import('./firebase').then((m) => {
    const p = m.createFirebaseAuth(FIREBASE_CONFIG!);
    p.onChange((user) => useAuth.setState((s) => ({ ready: true, user, displayName: user?.name ?? s.guestName })));
    return p;
  });
  return provider;
}

/** Starts the provider after the page has loaded. Call once at startup. */
export function startAuth() {
  if (!signInAvailable) return;
  const go = () => void loadProvider();
  if (document.readyState === 'complete') setTimeout(go, 0);
  else window.addEventListener('load', go, { once: true });
}

export async function signIn(method: SignInMethod) {
  const p = loadProvider();
  if (p) await (await p).signIn(method);
}

export async function signOut() {
  const p = loadProvider();
  if (p) await (await p).signOut();
}

/** The signed-in player's ID token for the server, or null for guests. */
export async function getIdToken(): Promise<string | null> {
  if (!useAuth.getState().user) return null;
  const p = loadProvider();
  return p ? (await p).getIdToken() : null;
}
