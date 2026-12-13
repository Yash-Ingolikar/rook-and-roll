import type { GameRoom } from './room';

/** Bindings from wrangler.jsonc. */
export interface Env {
  /** The website's built files. */
  ASSETS: Fetcher;
  /** One Durable Object per online game. */
  GAME_ROOM: DurableObjectNamespace<GameRoom>;
  /** Firebase project id. Empty or missing: sign-in is off and everyone plays as a guest. */
  FIREBASE_PROJECT_ID?: string;
}
