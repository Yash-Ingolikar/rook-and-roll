/**
 * Starting a game room, shared by "Online with a friend" (share link) and friend challenges.
 */
import { newGameId } from '@rook-and-roll/online';
import type { Env } from './env';
import type { CreateOptions } from './room';

/** Makes a new game in its own room. Returns its id and the creator's seat token, or null on failure. */
export async function openRoom(env: Env, opts: Omit<CreateOptions, 'id'>): Promise<{ id: string; token: string } | null> {
  // Ids are random; on the (astronomically unlikely) clash with an existing game, try another.
  for (let attempt = 0; attempt < 3; attempt++) {
    const id = newGameId();
    const token = await roomStub(env, id).create({ ...opts, id });
    if (token) return { id, token };
  }
  return null;
}

export const roomStub = (env: Env, id: string) => env.GAME_ROOM.get(env.GAME_ROOM.idFromName(id));
