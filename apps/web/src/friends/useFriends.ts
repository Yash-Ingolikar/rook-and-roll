/**
 * The friends list in the browser: one shared store, refreshed from the server.
 *
 * There is no push channel: the site asks the server every 45 seconds while a signed-in player
 * has it open and visible, and straight away when they come back to the tab or change something.
 * That keeps well inside Cloudflare's free limits (see docs/friends.md) while new challenges still
 * show up within a minute.
 */
import { useEffect } from 'react';
import { create } from 'zustand';
import type { FriendsOverview } from '@rook-and-roll/online';
import { useAuth } from '../auth';
import { friendsApi } from './api';

export const POLL_EVERY_MS = 45_000;

interface FriendsStore {
  data: FriendsOverview | null;
  /** The last refresh failed with this message. */
  error: string | null;
  loading: boolean;
  /** Ask the server now. */
  refresh(): Promise<void>;
  /** Run a change, then refresh. Throws the server's message so forms can show it. */
  run<T>(fn: () => Promise<T>): Promise<T>;
  clear(): void;
}

let inFlight: Promise<void> | null = null;

export const useFriends = create<FriendsStore>()((set, get) => ({
  data: null,
  error: null,
  loading: false,
  refresh() {
    if (!useAuth.getState().user) return Promise.resolve();
    inFlight ??= (async () => {
      set({ loading: true });
      try {
        set({ data: await friendsApi.overview(), error: null });
      } catch (e) {
        set({ error: (e as Error).message });
      } finally {
        set({ loading: false });
        inFlight = null;
      }
    })();
    return inFlight;
  },
  async run(fn) {
    try {
      return await fn();
    } finally {
      void get().refresh();
    }
  },
  clear: () => set({ data: null, error: null }),
}));

/** How many things wait for the player: friend requests and challenges to them. */
export function useFriendsBadge(): number {
  return useFriends((s) => (s.data ? s.data.requests.incoming.length + s.data.challenges.incoming.length : 0));
}

/** Keeps the friends list fresh while signed in. Mount once, near the top of the app. */
export function useFriendsPolling() {
  const uid = useAuth((s) => s.user?.uid ?? null);
  useEffect(() => {
    const { refresh, clear } = useFriends.getState();
    if (!uid) {
      clear();
      return;
    }
    void refresh();
    const tick = () => document.visibilityState === 'visible' && void refresh();
    const timer = setInterval(tick, POLL_EVERY_MS);
    document.addEventListener('visibilitychange', tick);
    window.addEventListener('focus', tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
      window.removeEventListener('focus', tick);
    };
  }, [uid]);
}
