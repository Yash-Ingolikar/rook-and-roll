/**
 * Calls to the friends API (see packages/online/src/friends.ts for the list). Every call sends the
 * signed-in player's Firebase ID token; the server learns who you are from that alone.
 */
import type { ChallengeRequest, ChallengeResponse, FriendsOverview, InviteInfo } from '@rook-and-roll/online';
import { getIdToken } from '../auth';
import { saveSeatToken } from '../online/api';

async function call<T>(method: 'GET' | 'POST' | 'PUT', path: string, body?: unknown): Promise<T> {
  const idToken = await getIdToken();
  if (!idToken) throw new Error('Sign in to use friends.');
  const res = await fetch(path, {
    method,
    headers: { Authorization: `Bearer ${idToken}`, ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `The server said ${res.status}.`);
  return data as T;
}

export const friendsApi = {
  overview: () => call<FriendsOverview>('GET', '/api/friends'),
  setUsername: (username: string) => call<{ username: string }>('PUT', '/api/friends/username', { username }),
  sendRequest: (username: string) => call<{ result: 'sent' | 'friends' | 'already-friends' }>('POST', '/api/friends/requests', { username }),
  addOpponent: (gameId: string) => call<{ result: 'sent' | 'friends' | 'already-friends' }>('POST', '/api/friends/requests', { gameId }),
  answerRequest: (username: string, accept: boolean) => call('POST', '/api/friends/requests/answer', { username, accept }),
  cancelRequest: (username: string) => call('POST', '/api/friends/requests/cancel', { username }),
  remove: (username: string) => call('POST', '/api/friends/remove', { username }),
  inviteCode: (reset = false) => call<{ code: string }>('POST', '/api/friends/invite', { reset }),
  invite: (code: string) => call<InviteInfo>('GET', `/api/friends/invite/${encodeURIComponent(code)}`),
  acceptInvite: (code: string) => call<InviteInfo>('POST', `/api/friends/invite/${encodeURIComponent(code)}/accept`),
  async challenge(req: ChallengeRequest) {
    const game = await call<ChallengeResponse>('POST', '/api/challenges', req);
    saveSeatToken(game.id, game.token);
    return game;
  },
  answerChallenge: (id: string, action: 'accept' | 'decline' | 'cancel') =>
    call<{ ok: true; id: string }>('POST', `/api/challenges/${encodeURIComponent(id)}/${action}`),
};

/** The address of an invite link. */
export const friendInviteUrl = (code: string) => `${location.origin}/friend/${code}`;
