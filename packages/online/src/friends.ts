/**
 * The friends API shared by the browser and the server: request and answer shapes, and the
 * username rule. Friends are for signed-in players only; guests keep playing by share link.
 *
 * Every friends request carries the player's Firebase ID token (`Authorization: Bearer ...`); the
 * server works out who is asking from that token alone, never from anything else in the request.
 * Account ids (Firebase uids) never leave the server: players find each other by username.
 *
 *   GET    /api/friends                   everything for the Friends panel (also the "poll")
 *   PUT    /api/friends/username          { username }            choose or change your username
 *   POST   /api/friends/requests          { username } | { gameId } send a friend request
 *   POST   /api/friends/requests/answer   { username, accept }    accept or decline a request to you
 *   POST   /api/friends/requests/cancel   { username }            take back a request you sent
 *   POST   /api/friends/remove            { username }            unfriend
 *   POST   /api/friends/invite            { reset? }              your invite link code (reset = new code)
 *   GET    /api/friends/invite/:code                              who an invite link is from
 *   POST   /api/friends/invite/:code/accept                       become friends with them
 *   POST   /api/challenges                ChallengeRequest        challenge a friend to a game
 *   POST   /api/challenges/:id/accept                             you are taking the game
 *   POST   /api/challenges/:id/decline                            say no (the game is called off)
 *   POST   /api/challenges/:id/cancel                             take back your challenge
 */
import type { Color, TimeControlId } from '@rook-and-roll/engine';

/**
 * Usernames: 3 to 20 letters, digits or underscores. Stored and compared in lower case. Every
 * signed-in player gets one made from their name the first time they visit, and can change it.
 */
export const USERNAME_PATTERN = /^[a-z0-9_]{3,20}$/;

/** The canonical form of a username, or null when it isn't a valid one. */
export function normalizeUsername(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const name = raw.trim().replace(/^@/, '').toLowerCase();
  return USERNAME_PATTERN.test(name) ? name : null;
}

/** A suggestion built from a display name, such as "Ana Lopez" → "ana_lopez". May still be taken. */
export function suggestUsername(displayName: string): string {
  const base = displayName
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 16);
  return base.length >= 3 ? base : `${base || 'player'}_${Math.floor(1000 + Math.random() * 9000)}`;
}

/**
 * Invite link codes: 20 random characters (about 115 bits), so they can't be guessed. A code only
 * lets a signed-in player become friends with its owner, and the owner can replace it at any time.
 */
export const INVITE_CODE_PATTERN = /^[2-9a-hjkmnp-zA-HJ-NP-Z]{20}$/;
const INVITE_ALPHABET = '23456789abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ';

export function newInviteCode(): string {
  // 55 letters: reject bytes past the last whole multiple so every letter is equally likely.
  const out: string[] = [];
  while (out.length < 20) {
    for (const b of crypto.getRandomValues(new Uint8Array(32))) {
      if (b < 220 && out.length < 20) out.push(INVITE_ALPHABET[b % 55]);
    }
  }
  return out.join('');
}

/** Limits that keep the database small and stop spam. */
export const FRIEND_LIMITS = {
  /** Friends one player can have. */
  maxFriends: 200,
  /** Friend requests a player can have waiting for an answer at once. */
  maxPendingRequests: 30,
  /** Challenges a player can have waiting at once. */
  maxPendingChallenges: 5,
  /** A challenge nobody answered is dropped after this long. */
  challengeTtlMs: 10 * 60 * 1000,
  /** A declined request can't be sent again for this long. */
  declinedCooldownMs: 7 * 24 * 60 * 60 * 1000,
  /** A player counts as online if they had the site open within this time. */
  onlineWindowMs: 3 * 60 * 1000,
} as const;

/** Another player as you see them. */
export interface PlayerCard {
  username: string;
  name: string;
}

export interface Friend extends PlayerCard {
  /** Had the site open in the last few minutes. */
  online: boolean;
  since: number;
}

export interface ChallengeInfo {
  /** Also the game id: /game/<id>. */
  id: string;
  /** The other player: who challenged you (incoming) or whom you challenged (outgoing). */
  player: PlayerCard;
  variant: string;
  timeControl: TimeControlId | null;
  /** The army the challenged player gets. */
  theirColor: Color;
  createdAt: number;
  expiresAt: number;
  status: 'pending' | 'accepted' | 'declined';
}

/** Answer to GET /api/friends. */
export interface FriendsOverview {
  /** `inviteCode`: your invite link's code, or null until you first ask for a link. */
  me: { username: string; name: string; inviteCode: string | null };
  friends: Friend[];
  requests: { incoming: (PlayerCard & { at: number })[]; outgoing: (PlayerCard & { at: number })[] };
  challenges: { incoming: ChallengeInfo[]; outgoing: ChallengeInfo[] };
}

/** Answer to GET /api/friends/invite/:code and its accept. */
export interface InviteInfo extends PlayerCard {
  /** The link is your own. */
  self: boolean;
  /** You are already friends. */
  friends: boolean;
}

/** Body of POST /api/challenges. */
export interface ChallengeRequest {
  username: string;
  variant: string;
  timeControl: TimeControlId | null;
  /** The army the challenger wants, or "random". */
  color: Color | 'random';
}

/** Answer to POST /api/challenges: the challenger's game and seat, like a new online game. */
export interface ChallengeResponse {
  id: string;
  seat: Color;
  token: string;
}
