-- Rook & Roll database (Cloudflare D1, which is SQLite): accounts and friends.
--
-- Apply with `npx wrangler d1 migrations apply rook-and-roll --remote` (or --local for
-- `wrangler dev`). Never edit a migration that has been applied; add a new numbered file instead.
--
-- Times are milliseconds since 1970 (JavaScript Date.now()). Account ids are Firebase uids and
-- never leave the server.

-- One row per signed-in player who has used the friends list.
CREATE TABLE players (
  uid          TEXT PRIMARY KEY,
  -- Lower case, unique. Made from the display name at first visit; the player can change it.
  username     TEXT NOT NULL UNIQUE,
  -- The name other players see (from the Google account).
  display_name TEXT NOT NULL,
  created_at   INTEGER NOT NULL,
  -- Last time the player had the site open, to show who is online. Written at most every 2 minutes.
  last_seen    INTEGER NOT NULL
);

-- A friend request from one player to another. A declined request stays (status 'declined') for
-- a week so it can't be sent again straight away.
CREATE TABLE friend_requests (
  from_uid   TEXT NOT NULL REFERENCES players(uid) ON DELETE CASCADE,
  to_uid     TEXT NOT NULL REFERENCES players(uid) ON DELETE CASCADE,
  status     TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'declined')),
  created_at INTEGER NOT NULL,
  PRIMARY KEY (from_uid, to_uid)
) WITHOUT ROWID;
CREATE INDEX friend_requests_to ON friend_requests (to_uid, status);

-- Friendships, stored once in each direction so "my friends" is one index lookup.
CREATE TABLE friendships (
  uid        TEXT NOT NULL REFERENCES players(uid) ON DELETE CASCADE,
  friend_uid TEXT NOT NULL REFERENCES players(uid) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (uid, friend_uid)
) WITHOUT ROWID;

-- A challenge to a friend. The game itself lives in its GameRoom Durable Object; `id` is the game
-- id, and the challenged player's seat there is kept for their account.
CREATE TABLE challenges (
  id           TEXT PRIMARY KEY,
  from_uid     TEXT NOT NULL REFERENCES players(uid) ON DELETE CASCADE,
  to_uid       TEXT NOT NULL REFERENCES players(uid) ON DELETE CASCADE,
  variant      TEXT NOT NULL,
  -- Preset id such as '3+2', or NULL for no clock. With `variant`, the key ratings will use later.
  time_control TEXT,
  -- The army the challenged player gets: 'w' or 'b'.
  their_color  TEXT NOT NULL CHECK (their_color IN ('w', 'b')),
  status       TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined')),
  created_at   INTEGER NOT NULL,
  expires_at   INTEGER NOT NULL
);
CREATE INDEX challenges_to ON challenges (to_uid, expires_at);
CREATE INDEX challenges_from ON challenges (from_uid, expires_at);

-- Ready for later (not built yet): ratings per variant + time control would be a new table such as
--   ratings (uid, variant, time_control, rating, deviation, games, updated_at,
--            PRIMARY KEY (uid, variant, time_control))
-- with an index on (variant, time_control, rating) for leaderboards and matchmaking.
