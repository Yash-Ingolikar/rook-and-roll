import type { GameRoom } from './room';

/** Bindings from wrangler.jsonc. */
export interface Env {
  /** The website's built files. */
  ASSETS: Fetcher;
  /** One Durable Object per online game. */
  GAME_ROOM: DurableObjectNamespace<GameRoom>;
  /** The database (Cloudflare D1) for accounts, friends and challenges. Tables: migrations/. */
  DB?: D1Database;
  /** Firebase project id. Empty or missing: sign-in is off and everyone plays as a guest. */
  FIREBASE_PROJECT_ID?: string;
}
