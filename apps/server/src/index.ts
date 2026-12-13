/**
 * The Rook & Roll Worker.
 *
 * Cloudflare serves the website's files directly. Only addresses under /api/ reach this script
 * (see `run_worker_first` in wrangler.jsonc):
 *
 *   POST /api/games            start an online game, returns its id and the creator's seat token
 *   GET  /api/games/:id        a short summary for the invite page
 *   GET  /api/games/:id/ws     the game's WebSocket (see packages/online/src/protocol.ts)
 *
 * Each game is one Durable Object (`GameRoom`, in room.ts): a single place on Cloudflare's network
 * that owns the game, so both players always see the same moves and the same clock.
 */
import { cleanName, GAME_ID_PATTERN, newGameId, type CreateGameRequest, type CreateGameResponse } from '@rook-and-roll/online';
import { isTimeControlId } from '@rook-and-roll/engine';
import { getVariant } from '@rook-and-roll/variants';
import { verifyIdToken } from './auth';
import type { Env } from './env';

export { GameRoom } from './room';

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '');

    if (path === '/api/games' && request.method === 'POST') return createGame(request, env);

    const match = /^\/api\/games\/([^/]+)(\/ws)?$/.exec(path);
    if (match) {
      const [, id, ws] = match;
      if (!GAME_ID_PATTERN.test(id)) return json({ error: 'No such game.' }, 404);
      const room = env.GAME_ROOM.get(env.GAME_ROOM.idFromName(id));
      if (ws) {
        if (request.headers.get('Upgrade') !== 'websocket') return json({ error: 'Expected a WebSocket.' }, 426);
        return room.fetch(request);
      }
      if (request.method !== 'GET') return json({ error: 'Method not allowed.' }, 405);
      const summary = await room.summary();
      return summary ? json(summary) : json({ error: 'No such game.' }, 404);
    }

    if (path.startsWith('/api/')) return json({ error: 'Not found.' }, 404);
    // Anything else is the website (only reached in `wrangler dev` setups without run_worker_first).
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;

async function createGame(request: Request, env: Env): Promise<Response> {
  let body: Partial<CreateGameRequest>;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Send JSON.' }, 400);
  }
  if (typeof body.variant !== 'string' || !getVariant(body.variant)) return json({ error: 'Unknown variant.' }, 400);
  if (body.timeControl !== null && !isTimeControlId(body.timeControl)) return json({ error: 'Unknown time control.' }, 400);
  const color = body.color === 'w' || body.color === 'b' ? body.color : Math.random() < 0.5 ? 'w' : 'b';

  const idToken = request.headers.get('Authorization')?.replace(/^Bearer /, '') ?? null;
  const account = await verifyIdToken(idToken, env.FIREBASE_PROJECT_ID);
  const name = account ? cleanName(account.name) : cleanName(body.name);

  // Ids are random; on the (astronomically unlikely) clash with an existing game, try another.
  for (let attempt = 0; attempt < 3; attempt++) {
    const id = newGameId();
    const room = env.GAME_ROOM.get(env.GAME_ROOM.idFromName(id));
    const token = await room.create({ id, variant: body.variant, timeControl: body.timeControl ?? null, color, name, uid: account?.uid ?? null });
    if (token) return json({ id, seat: color, token } satisfies CreateGameResponse, 201);
  }
  return json({ error: 'Could not start a game. Try again.' }, 503);
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}
