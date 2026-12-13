/**
 * Friends, friend requests and challenges, stored in the database (tables in migrations/).
 *
 * Every method acts for one player, `me`: an account id the server took from a checked sign-in
 * token. Nothing here trusts an account id sent by a browser; other players are found by username.
 * Account ids never appear in anything returned to a browser.
 *
 * Tested in apps/server/test/store.test.ts against a real SQLite database.
 */
import { opposite, type Color, type TimeControlId } from '@rook-and-roll/engine';
import {
  cleanName,
  FRIEND_LIMITS,
  INVITE_CODE_PATTERN,
  newInviteCode,
  normalizeUsername,
  suggestUsername,
  type ChallengeInfo,
  type FriendsOverview,
  type InviteInfo,
  type PlayerCard,
} from '@rook-and-roll/online';
import { isUniqueViolation, stmt, type Sql } from './sql';

/** A refusal to show the player, with the HTTP status to send. */
export class FriendsError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}

/** How often `last_seen` is rewritten at most, to keep database writes (a free-plan limit) low. */
const SEEN_EVERY_MS = 2 * 60 * 1000;

/** Names nobody may take, so no one can pass as the site. */
const RESERVED = new Set(['admin', 'administrator', 'moderator', 'mod', 'support', 'rookandroll', 'rook_and_roll', 'system', 'guest', 'staff']);

interface PlayerRow {
  uid: string;
  username: string;
  display_name: string;
  last_seen: number;
}

interface ChallengeRow {
  id: string;
  from_uid: string;
  to_uid: string;
  variant: string;
  time_control: string | null;
  their_color: Color;
  status: ChallengeInfo['status'];
  created_at: number;
  expires_at: number;
}

export interface NewChallenge {
  id: string;
  to: string;
  variant: string;
  timeControl: TimeControlId | null;
  theirColor: Color;
}

export class FriendsStore {
  constructor(private readonly sql: Sql) {}

  /**
   * Makes sure the player has a row (and a username), and notes that they are online. Called on
   * every friends request. Writes at most once every two minutes per player.
   */
  async visit(me: { uid: string; name: string }, now: number): Promise<void> {
    const name = cleanName(me.name, 'Player');
    const changed = await this.sql.run(
      `UPDATE players SET display_name = ?, last_seen = ?
         WHERE uid = ? AND (last_seen < ? OR display_name != ?)`,
      name,
      now,
      me.uid,
      now - SEEN_EVERY_MS,
      name,
    );
    if (changed) return;
    if (await this.sql.first(`SELECT 1 FROM players WHERE uid = ?`, me.uid)) return;
    await this.create(me.uid, name, now);
  }

  /** A new player row with a username made from their name (with digits added if it is taken). */
  private async create(uid: string, name: string, now: number): Promise<void> {
    const base = suggestUsername(name);
    for (let attempt = 0; attempt < 6; attempt++) {
      const username = attempt === 0 && !RESERVED.has(base) ? base : `${base.slice(0, 15)}_${Math.floor(1000 + Math.random() * 9000)}`;
      try {
        await this.sql.run(
          `INSERT INTO players (uid, username, display_name, created_at, last_seen) VALUES (?, ?, ?, ?, ?)`,
          uid,
          username,
          name,
          now,
          now,
        );
        return;
      } catch (e) {
        if (!isUniqueViolation(e)) throw e;
        // Another request made this player's row at the same moment: done.
        if (await this.sql.first(`SELECT 1 FROM players WHERE uid = ?`, uid)) return;
      }
    }
    throw new FriendsError('Could not set up your friends list. Try again.', 503);
  }

  /** Makes sure a player we only know from a game (an opponent) has a row, so they can get a request. */
  async ensurePlayer(account: { uid: string; name: string }, now: number): Promise<void> {
    if (await this.sql.first(`SELECT 1 FROM players WHERE uid = ?`, account.uid)) return;
    // Not online right now as far as we know: last_seen 0.
    await this.create(account.uid, cleanName(account.name, 'Player'), now);
    await this.sql.run(`UPDATE players SET last_seen = 0 WHERE uid = ?`, account.uid);
  }

  async setUsername(me: string, raw: unknown): Promise<string> {
    const username = normalizeUsername(raw);
    if (!username) throw new FriendsError('Usernames are 3 to 20 letters, numbers or underscores.');
    if (RESERVED.has(username)) throw new FriendsError('That username is taken.', 409);
    try {
      await this.sql.run(`UPDATE players SET username = ? WHERE uid = ?`, username, me);
    } catch (e) {
      if (isUniqueViolation(e)) throw new FriendsError('That username is taken.', 409);
      throw e;
    }
    return username;
  }

  /** The account behind a username, or an error the player can read. */
  async findByUsername(raw: unknown): Promise<PlayerRow> {
    const username = normalizeUsername(raw);
    const row = username ? await this.sql.first<PlayerRow>(`SELECT uid, username, display_name, last_seen FROM players WHERE username = ?`, username) : null;
    if (!row) throw new FriendsError('No player has that username.', 404);
    return row;
  }

  async areFriends(a: string, b: string): Promise<boolean> {
    return !!(await this.sql.first(`SELECT 1 FROM friendships WHERE uid = ? AND friend_uid = ?`, a, b));
  }

  /** Everything the Friends panel shows, in one database round trip. */
  async overview(me: string, now: number): Promise<FriendsOverview> {
    const [meRows, friends, incoming, outgoing, chIn, chOut] = await this.sql.batch([
      stmt(`SELECT username, display_name, invite_code FROM players WHERE uid = ?`, me),
      stmt(
        `SELECT p.username, p.display_name, p.last_seen, f.created_at FROM friendships f
           JOIN players p ON p.uid = f.friend_uid WHERE f.uid = ? ORDER BY p.display_name COLLATE NOCASE`,
        me,
      ),
      stmt(
        `SELECT p.username, p.display_name, r.created_at FROM friend_requests r
           JOIN players p ON p.uid = r.from_uid WHERE r.to_uid = ? AND r.status = 'pending' ORDER BY r.created_at DESC`,
        me,
      ),
      stmt(
        // A declined request still shows as sent: the sender is not told they were turned down.
        `SELECT p.username, p.display_name, r.created_at FROM friend_requests r
           JOIN players p ON p.uid = r.to_uid WHERE r.from_uid = ? AND (r.status = 'pending' OR r.created_at > ?)
           ORDER BY r.created_at DESC`,
        me,
        now - FRIEND_LIMITS.declinedCooldownMs,
      ),
      stmt(
        `SELECT c.*, p.username, p.display_name FROM challenges c JOIN players p ON p.uid = c.from_uid
           WHERE c.to_uid = ? AND c.status = 'pending' AND c.expires_at > ? ORDER BY c.created_at DESC`,
        me,
        now,
      ),
      stmt(
        `SELECT c.*, p.username, p.display_name FROM challenges c JOIN players p ON p.uid = c.to_uid
           WHERE c.from_uid = ? AND c.expires_at > ? ORDER BY c.created_at DESC`,
        me,
        now,
      ),
    ]);
    const self = (meRows as { username: string; display_name: string; invite_code: string | null }[])[0];
    if (!self) throw new FriendsError('Sign in again.', 401);
    type Named = { username: string; display_name: string; created_at: number };
    const card = (r: Named): PlayerCard => ({ username: r.username, name: r.display_name });
    const challenge = (r: ChallengeRow & Named): ChallengeInfo => ({
      id: r.id,
      player: card(r),
      variant: r.variant,
      timeControl: r.time_control as TimeControlId | null,
      theirColor: r.their_color,
      createdAt: r.created_at,
      expiresAt: r.expires_at,
      status: r.status,
    });
    return {
      me: { username: self.username, name: self.display_name, inviteCode: self.invite_code },
      friends: (friends as (Named & { last_seen: number })[]).map((r) => ({
        ...card(r),
        online: now - r.last_seen < FRIEND_LIMITS.onlineWindowMs,
        since: r.created_at,
      })),
      requests: {
        incoming: (incoming as Named[]).map((r) => ({ ...card(r), at: r.created_at })),
        outgoing: (outgoing as Named[]).map((r) => ({ ...card(r), at: r.created_at })),
      },
      challenges: {
        incoming: (chIn as (ChallengeRow & Named)[]).map(challenge),
        outgoing: (chOut as (ChallengeRow & Named)[]).map(challenge),
      },
    };
  }

  /**
   * Sends a friend request. If they had already asked you, you become friends at once.
   * Returns what happened, for the message the player sees.
   */
  async sendRequest(me: string, to: string, now: number): Promise<'sent' | 'friends' | 'already-friends'> {
    if (me === to) throw new FriendsError("That's you!");
    if (await this.areFriends(me, to)) return 'already-friends';

    const theirs = await this.sql.first<{ status: string }>(`SELECT status FROM friend_requests WHERE from_uid = ? AND to_uid = ?`, to, me);
    if (theirs?.status === 'pending') {
      await this.befriend(me, to, now);
      return 'friends';
    }

    // Forget your requests declined long enough ago.
    await this.sql.run(`DELETE FROM friend_requests WHERE from_uid = ? AND status = 'declined' AND created_at <= ?`, me, now - FRIEND_LIMITS.declinedCooldownMs);
    const mine = await this.sql.first<{ status: string; created_at: number }>(
      `SELECT status, created_at FROM friend_requests WHERE from_uid = ? AND to_uid = ?`,
      me,
      to,
    );
    if (mine?.status === 'pending') return 'sent';
    // Declined recently: look as if it was sent again, but don't bother them.
    if (mine && now - mine.created_at < FRIEND_LIMITS.declinedCooldownMs) return 'sent';

    await this.checkFriendCount(me);
    const pending = await this.sql.first<{ n: number }>(`SELECT COUNT(*) AS n FROM friend_requests WHERE from_uid = ? AND status = 'pending'`, me);
    if ((pending?.n ?? 0) >= FRIEND_LIMITS.maxPendingRequests) {
      throw new FriendsError(`You have ${FRIEND_LIMITS.maxPendingRequests} requests waiting for an answer. Wait for some answers first.`, 429);
    }
    await this.sql.run(
      `INSERT INTO friend_requests (from_uid, to_uid, status, created_at) VALUES (?, ?, 'pending', ?)
         ON CONFLICT (from_uid, to_uid) DO UPDATE SET status = 'pending', created_at = excluded.created_at`,
      me,
      to,
      now,
    );
    return 'sent';
  }

  /** Accept or decline a request someone sent you. */
  async answerRequest(me: string, from: string, accept: boolean, now: number): Promise<void> {
    const req = await this.sql.first(`SELECT 1 FROM friend_requests WHERE from_uid = ? AND to_uid = ? AND status = 'pending'`, from, me);
    if (!req) throw new FriendsError('That request is no longer there.', 404);
    if (accept) await this.befriend(me, from, now);
    else await this.sql.run(`UPDATE friend_requests SET status = 'declined', created_at = ? WHERE from_uid = ? AND to_uid = ?`, now, from, me);
  }

  /** Take back a request you sent (a declined one stays, so it can't be re-sent at once). */
  async cancelRequest(me: string, to: string): Promise<void> {
    await this.sql.run(`DELETE FROM friend_requests WHERE from_uid = ? AND to_uid = ? AND status = 'pending'`, me, to);
  }

  async removeFriend(me: string, other: string): Promise<void> {
    await this.sql.batch([
      stmt(`DELETE FROM friendships WHERE (uid = ? AND friend_uid = ?) OR (uid = ? AND friend_uid = ?)`, me, other, other, me),
      stmt(`DELETE FROM challenges WHERE status = 'pending' AND ((from_uid = ? AND to_uid = ?) OR (from_uid = ? AND to_uid = ?))`, me, other, other, me),
    ]);
  }

  private async checkFriendCount(uid: string) {
    const n = await this.sql.first<{ n: number }>(`SELECT COUNT(*) AS n FROM friendships WHERE uid = ?`, uid);
    if ((n?.n ?? 0) >= FRIEND_LIMITS.maxFriends) throw new FriendsError(`Friends lists hold up to ${FRIEND_LIMITS.maxFriends} players.`, 429);
  }

  private async befriend(a: string, b: string, now: number) {
    await this.checkFriendCount(a);
    await this.checkFriendCount(b);
    await this.sql.batch([
      stmt(`INSERT OR IGNORE INTO friendships (uid, friend_uid, created_at) VALUES (?, ?, ?), (?, ?, ?)`, a, b, now, b, a, now),
      stmt(`DELETE FROM friend_requests WHERE (from_uid = ? AND to_uid = ?) OR (from_uid = ? AND to_uid = ?)`, a, b, b, a),
    ]);
  }

  /** Your invite link code, made on first use. `reset` replaces it, so old links stop working. */
  async inviteCode(me: string, reset: boolean): Promise<string> {
    if (!reset) {
      const row = await this.sql.first<{ invite_code: string | null }>(`SELECT invite_code FROM players WHERE uid = ?`, me);
      if (row?.invite_code) return row.invite_code;
    }
    const code = newInviteCode();
    await this.sql.run(`UPDATE players SET invite_code = ? WHERE uid = ?`, code, me);
    return code;
  }

  /** The owner of an invite link, as the player opening it sees them. */
  async invite(me: string, raw: unknown): Promise<InviteInfo & { uid: string }> {
    const code = typeof raw === 'string' && INVITE_CODE_PATTERN.test(raw) ? raw : null;
    const owner = code ? await this.sql.first<PlayerRow>(`SELECT uid, username, display_name, last_seen FROM players WHERE invite_code = ?`, code) : null;
    if (!owner) throw new FriendsError('This invite link no longer works. Ask your friend for a new one.', 404);
    return {
      uid: owner.uid,
      username: owner.username,
      name: owner.display_name,
      self: owner.uid === me,
      friends: owner.uid !== me && (await this.areFriends(me, owner.uid)),
    };
  }

  /** Become friends with the owner of an invite link: they agreed by sharing it. */
  async acceptInvite(me: string, code: unknown, now: number): Promise<InviteInfo> {
    const { uid, ...info } = await this.invite(me, code);
    if (info.self) throw new FriendsError("That's your own invite link. Send it to a friend.");
    if (!info.friends) await this.befriend(me, uid, now);
    return { ...info, friends: true };
  }

  /** Checks a challenge may be sent (before the game is made). Also clears out your old challenges. */
  async checkCanChallenge(me: string, to: string, now: number): Promise<void> {
    if (me === to) throw new FriendsError("You can't challenge yourself.");
    if (!(await this.areFriends(me, to))) throw new FriendsError('You can only challenge your friends.', 403);
    await this.sql.run(`DELETE FROM challenges WHERE from_uid = ? AND expires_at <= ?`, me, now);
    const n = await this.sql.first<{ n: number }>(`SELECT COUNT(*) AS n FROM challenges WHERE from_uid = ? AND status = 'pending'`, me);
    if ((n?.n ?? 0) >= FRIEND_LIMITS.maxPendingChallenges) {
      throw new FriendsError(`You already have ${FRIEND_LIMITS.maxPendingChallenges} challenges waiting. Cancel one first.`, 429);
    }
  }

  async addChallenge(me: string, c: NewChallenge, now: number): Promise<void> {
    await this.sql.run(
      `INSERT INTO challenges (id, from_uid, to_uid, variant, time_control, their_color, status, created_at, expires_at)
         VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?)`,
      c.id,
      me,
      c.to,
      c.variant,
      c.timeControl,
      c.theirColor,
      now,
      now + FRIEND_LIMITS.challengeTtlMs,
    );
  }

  /**
   * Accept, decline or cancel a challenge. Only the challenged player may accept or decline, only
   * the challenger may cancel, and only while it is waiting and not expired.
   */
  async answerChallenge(me: string, id: string, action: 'accept' | 'decline' | 'cancel', now: number): Promise<ChallengeRow> {
    const c = await this.sql.first<ChallengeRow>(`SELECT * FROM challenges WHERE id = ?`, id);
    const mine = c && (action === 'cancel' ? c.from_uid === me : c.to_uid === me);
    if (!c || !mine) throw new FriendsError('No such challenge.', 404);
    if (c.status !== 'pending' || c.expires_at <= now) throw new FriendsError('This challenge is no longer open.', 410);
    if (action === 'cancel') await this.sql.run(`DELETE FROM challenges WHERE id = ?`, id);
    else await this.sql.run(`UPDATE challenges SET status = ? WHERE id = ?`, action === 'accept' ? 'accepted' : 'declined', id);
    return c;
  }
}

/** The army the challenged friend gets for the challenger's choice. */
export function challengedColor(choice: Color | 'random' | undefined): Color {
  const mine: Color = choice === 'w' || choice === 'b' ? choice : Math.random() < 0.5 ? 'w' : 'b';
  return opposite(mine);
}
