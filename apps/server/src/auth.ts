/**
 * Checks Firebase ID tokens, so the server knows which account a signed-in player is.
 *
 * Firebase signs ID tokens with Google's keys; we fetch the public keys (cached by `jose`) and
 * check the signature, the project, and the expiry. No Firebase SDK and no secret is needed on the
 * server. Without FIREBASE_PROJECT_ID set, every player is a guest.
 *
 * To move to another login provider, replace this one function: everything else only sees `Account`.
 */
import { createRemoteJWKSet, jwtVerify } from 'jose';

export interface Account {
  uid: string;
  name: string;
}

const FIREBASE_KEYS = createRemoteJWKSet(
  new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'),
);

/** The account behind an ID token, or null for guests, bad tokens, or when login isn't set up. */
export async function verifyIdToken(idToken: string | null | undefined, projectId: string | undefined): Promise<Account | null> {
  if (!idToken || !projectId) return null;
  try {
    const { payload } = await jwtVerify(idToken, FIREBASE_KEYS, {
      issuer: `https://securetoken.google.com/${projectId}`,
      audience: projectId,
    });
    if (typeof payload.sub !== 'string' || !payload.sub) return null;
    // Anonymous Firebase users are guests here: they have no friends list or rating.
    const provider = (payload.firebase as { sign_in_provider?: string } | undefined)?.sign_in_provider;
    if (provider === 'anonymous') return null;
    const name = typeof payload.name === 'string' ? payload.name : typeof payload.email === 'string' ? payload.email.split('@')[0] : 'Player';
    return { uid: payload.sub, name };
  } catch {
    return null;
  }
}
