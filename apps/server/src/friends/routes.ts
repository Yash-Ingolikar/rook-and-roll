/**
 * The friends API (listed in packages/online/src/friends.ts). Signed-in players only.
 *
 * Security:
 * - Who is asking comes only from the Firebase ID token, checked against Google's keys. Everything
 *   else in a request (usernames, game ids) names *other* things, and is checked against what that
 *   account may do: only friends can be challenged, only the challenged player can accept, and so on.
 * - Account ids never leave the server; players are named by username.
 * - Each account may make 60 changes per 10 minutes, so a script can't flood the database.
 */
import { isTimeControlId, opposite, type TimeControlId } from '@rook-and-roll/engine';
import { cleanName, GAME_ID_PATTERN, type ChallengeResponse } from '@rook-and-roll/online';
import { getVariant } from '@rook-and-roll/variants';
import { verifyIdToken, type Account } from '../auth';
import type { Env } from '../env';
import { openRoom, roomStub } from '../games';
import { bearerToken, json, readBody } from '../http';
import { d1Sql } from './sql';
import { challengedColor, FriendsError, FriendsStore } from './store';

const WRITE_LIMIT = { max: 60, windowMs: 10 * 60 * 1000 };

export async function handleFriendsApi(request: Request, env: Env, path: string): Promise<Response> {
  if (!env.DB) return json({ error: 'Friends are not set up on this server.' }, 503);
  const account = await verifyIdToken(bearerToken(request), env.FIREBASE_PROJECT_ID);
  if (!account) return json({ error: 'Sign in to use friends.' }, 401);

  const store = new FriendsStore(d1Sql(env.DB));
  const now = Date.now();
  try {
    await store.visit(account, now);
    if (request.method === 'GET') {
      if (path === '/api/friends') return json(await store.overview(account.uid, now));
      const invite = /^\/api\/friends\/invite\/([^/]+)$/.exec(path);
      if (invite) {
        const { uid: _owner, ...info } = await store.invite(account.uid, invite[1]);
        return json(info);
      }
      return json({ error: 'Not found.' }, 404);
    }

    if (request.method !== 'POST' && request.method !== 'PUT') return json({ error: 'Method not allowed.' }, 405);
    const limiter = roomStub(env, `limit:friends:${account.uid}`);
    if (!(await limiter.rateLimit(WRITE_LIMIT.max, WRITE_LIMIT.windowMs))) {
      return json({ error: 'Slow down a little, then try again.' }, 429);
    }
    const body = await readBody(request);
    if (body instanceof Response) return body;
    return await write(store, env, account, path, request.method, body, now);
  } catch (e) {
    if (e instanceof FriendsError) return json({ error: e.message }, e.status);
    console.error('friends api', path, e);
    return json({ error: 'Something went wrong. Try again.' }, 500);
  }
}

async function write(
  store: FriendsStore,
  env: Env,
  me: Account,
  path: string,
  method: string,
  body: Record<string, unknown>,
  now: number,
): Promise<Response> {
  if (path === '/api/friends/username' && method === 'PUT') {
    return json({ username: await store.setUsername(me.uid, body.username) });
  }

  if (path === '/api/friends/requests') {
    const target = typeof body.gameId === 'string' ? await opponentIn(env, store, me, body.gameId, now) : (await store.findByUsername(body.username)).uid;
    return json({ result: await store.sendRequest(me.uid, target, now) });
  }

  if (path === '/api/friends/requests/answer') {
    const from = await store.findByUsername(body.username);
    await store.answerRequest(me.uid, from.uid, body.accept === true, now);
    return json({ ok: true });
  }

  if (path === '/api/friends/requests/cancel') {
    await store.cancelRequest(me.uid, (await store.findByUsername(body.username)).uid);
    return json({ ok: true });
  }

  if (path === '/api/friends/remove') {
    await store.removeFriend(me.uid, (await store.findByUsername(body.username)).uid);
    return json({ ok: true });
  }

  if (path === '/api/friends/invite') return json({ code: await store.inviteCode(me.uid, body.reset === true) });
  const invite = /^\/api\/friends\/invite\/([^/]+)\/accept$/.exec(path);
  if (invite) return json(await store.acceptInvite(me.uid, invite[1], now));

  if (path === '/api/challenges') return challenge(store, env, me, body, now);

  const m = /^\/api\/challenges\/([^/]+)\/(accept|decline|cancel)$/.exec(path);
  if (m && GAME_ID_PATTERN.test(m[1])) {
    const [, id, action] = m as unknown as [string, string, 'accept' | 'decline' | 'cancel'];
    await store.answerChallenge(me.uid, id, action, now);
    if (action !== 'accept') await roomStub(env, id).cancelInvite(action === 'decline');
    return json({ ok: true, id });
  }

  return json({ error: 'Not found.' }, 404);
}

/** Challenge a friend: make the game with their seat kept for them, then record the challenge. */
async function challenge(store: FriendsStore, env: Env, me: Account, body: Record<string, unknown>, now: number): Promise<Response> {
  if (typeof body.variant !== 'string' || !getVariant(body.variant)) return json({ error: 'Unknown variant.' }, 400);
  if (body.timeControl !== null && !isTimeControlId(body.timeControl)) return json({ error: 'Unknown time control.' }, 400);
  const timeControl = (body.timeControl ?? null) as TimeControlId | null;
  const friend = await store.findByUsername(body.username);
  await store.checkCanChallenge(me.uid, friend.uid, now);

  const theirColor = challengedColor(body.color === 'w' || body.color === 'b' ? body.color : 'random');
  const seat = opposite(theirColor);
  const game = await openRoom(env, {
    variant: body.variant,
    timeControl,
    color: seat,
    name: cleanName(me.name),
    uid: me.uid,
    invited: { color: theirColor, uid: friend.uid, name: friend.display_name },
  });
  if (!game) return json({ error: 'Could not start a game. Try again.' }, 503);
  await store.addChallenge(me.uid, { id: game.id, to: friend.uid, variant: body.variant, timeControl, theirColor }, now);
  return json({ id: game.id, seat, token: game.token } satisfies ChallengeResponse, 201);
}

/** "Add friend" from a game: the signed-in opponent of the asking player in that game. */
async function opponentIn(env: Env, store: FriendsStore, me: Account, gameId: string, now: number): Promise<string> {
  if (!GAME_ID_PATTERN.test(gameId)) throw new FriendsError('No such game.', 404);
  const seats = await roomStub(env, gameId).seatAccounts();
  if (!seats) throw new FriendsError('No such game.', 404);
  // Only a player in the game can add the other player: a spectator can't learn who is behind a seat.
  const mine = seats.w?.uid === me.uid ? 'w' : seats.b?.uid === me.uid ? 'b' : null;
  if (!mine) throw new FriendsError('You can only add your opponent from a game you played.', 403);
  const other = seats[opposite(mine)];
  if (!other) throw new FriendsError('Your opponent is playing as a guest. Guests can’t have friends.', 400);
  await store.ensurePlayer(other, now);
  return other.uid;
}
