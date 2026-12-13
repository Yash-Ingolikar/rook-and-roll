/**
 * The Firebase implementation of `AuthProvider`. Loaded on demand (see auth/index.ts).
 */
import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut as firebaseSignOut,
  type AuthProvider as FirebaseProvider,
} from 'firebase/auth';
import type { FirebaseWebConfig } from './config';
import type { AuthProvider, AuthUser, SignInMethod } from './index';

const PROVIDERS: Record<SignInMethod, () => FirebaseProvider> = {
  google: () => new GoogleAuthProvider(),
};

export function createFirebaseAuth(config: FirebaseWebConfig): AuthProvider {
  const auth = getAuth(initializeApp(config));

  return {
    onChange(cb) {
      return onAuthStateChanged(auth, (u) => {
        // Anonymous Firebase users count as guests on this site.
        const user: AuthUser | null =
          u && !u.isAnonymous ? { uid: u.uid, name: u.displayName ?? u.email?.split('@')[0] ?? 'Player', photoUrl: u.photoURL } : null;
        cb(user);
      });
    },
    async signIn(method) {
      const provider = PROVIDERS[method]();
      try {
        await signInWithPopup(auth, provider);
      } catch (e) {
        // Some phones block pop-ups: go to the sign-in page and come back instead.
        if ((e as { code?: string }).code === 'auth/popup-blocked') await signInWithRedirect(auth, provider);
        else if ((e as { code?: string }).code !== 'auth/popup-closed-by-user') throw e;
      }
    },
    signOut: () => firebaseSignOut(auth),
    getIdToken: async () => (auth.currentUser ? auth.currentUser.getIdToken() : null),
  };
}
