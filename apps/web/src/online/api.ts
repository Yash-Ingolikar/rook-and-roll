/**
 * Talking to the game server over HTTP, and remembering seat tokens.
 *
 * A seat token proves "I am the player in this seat". It is saved in this browser, per game, so
 * closing the tab or losing the connection never costs a player their seat.
 */
import type { CreateGameRequest, CreateGameResponse, GameSummary } from '@rook-and-roll/online';
import { getIdToken } from '../auth';

const tokenKey = (id: string) => `rook-and-roll-seat:${id}`;

export function savedSeatToken(id: string): string | null {
  try {
    return localStorage.getItem(tokenKey(id));
  } catch {
    return null;
  }
}

export function saveSeatToken(id: string, token: string) {
  try {
    localStorage.setItem(tokenKey(id), token);
  } catch {
    // Private mode without storage: the seat lasts as long as the tab.
  }
}

export async function createOnlineGame(req: CreateGameRequest): Promise<CreateGameResponse> {
  const idToken = await getIdToken();
  const res = await fetch('/api/games', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}) },
    body: JSON.stringify(req),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `The server said ${res.status}.`);
  saveSeatToken(data.id, data.token);
  return data as CreateGameResponse;
}

export async function fetchGameSummary(id: string): Promise<GameSummary | null> {
  const res = await fetch(`/api/games/${encodeURIComponent(id)}`);
  return res.ok ? res.json() : null;
}

export function gameSocketUrl(id: string): string {
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  return `${proto}://${location.host}/api/games/${encodeURIComponent(id)}/ws`;
}

export const inviteUrlFor = (id: string) => `${location.origin}/game/${id}`;
