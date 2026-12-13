# Friends and challenges

Signed-in players can keep a friends list, see who is online and challenge a friend to a game in
any variant with any clock. Guests keep playing anyone by share link; friends need an account.

## What players can do

- **Username.** Every signed-in player gets one the first time they open the site, made from their
  Google name (`Ana López` → `@ana_lopez`, with digits added if it is taken). They can change it in
  the Friends panel. Usernames are 3 to 20 letters, numbers or underscores, and unique.
- **Invite link.** Each player can get a personal link (`/friend/<code>`) in the Friends panel and
  send it anywhere. Whoever opens it, signs in and taps **Add friend** becomes their friend at once
  (sharing the link is the owner's yes). **Make a new link** replaces the code, so old links stop
  working.
- **Add a friend** by username, or with **Add … as a friend** after an online game against a
  signed-in opponent. The other player accepts or declines. If both asked each other, they become
  friends at once.
- **Declined requests stay quiet.** The sender isn't told; the request still shows as sent, and
  sending it again doesn't reach the other player for a week.
- **Online dot.** A friend is "online" if they had the site open in the last 3 minutes.
- **Challenge** a friend: pick the variant, clock and army. The game is created at once and the
  challenger waits on the game page. The friend sees the challenge in the Friends panel and as a
  pop-up card anywhere on the site, and taps **Play** or **Decline**. A challenge lasts 10 minutes.
- **Only the challenged friend can sit down.** The free seat is kept for their account, so the game
  link is useless to anyone else (they can only watch).
- **Declined or cancelled** challenges call the game off (no result), and the challenger sees
  "Ben declined the challenge."
- **Any device.** A signed-in player gets their seat back on any device by account, not only in the
  browser that has the seat token.

## Where it lives

| Part | File | Tested |
| --- | --- | --- |
| Tables | `migrations/0001_friends.sql` | |
| API shapes, username rule, limits | `packages/online/src/friends.ts` | |
| Database logic (requests, friends, challenges) | `apps/server/src/friends/store.ts` | `apps/server/test/store.test.ts` (real SQLite) |
| HTTP routes and sign-in checks | `apps/server/src/friends/routes.ts` | by hand |
| Kept seat in a challenge game | `packages/online/src/room.ts` (`invited`) | `packages/online/test/room.test.ts` |
| Invite link page | `apps/web/src/pages/FriendInvite.tsx` | |
| Browser store and refresh | `apps/web/src/friends/` | |
| Friends panel, challenge dialog, pop-up | `apps/web/src/components/friends/` | |

The database is Cloudflare D1 (SQLite), bound as `DB` in `wrangler.jsonc`. The code talks to it
through a four-method `Sql` interface (`friends/sql.ts`), so the tests run the same code on Node's
built-in SQLite.

## Changing the tables

Add a new numbered file in `migrations/` (never edit one that has been applied), then apply it:

```bat
npx wrangler d1 migrations apply rook-and-roll --local
npx wrangler d1 migrations apply rook-and-roll --remote
```

`--local` is the database `npm run dev:server` uses on your computer; `--remote` is the live one.
Apply to the live database **before** merging code that needs the new tables. (These commands work
the same in Windows cmd, PowerShell and macOS/Linux terminals.)

## Trying it on your computer

```bat
npx wrangler d1 migrations apply rook-and-roll --local
npm run dev:server
```

Then open http://localhost:8787. Sign-in with Google works on `localhost` (Firebase allows it by
default). To be two players, use a normal window and a private window signed in with two Google
accounts.

## Security

- **Who you are comes only from the sign-in token.** Every friends request carries the Firebase ID
  token; the server checks it against Google's keys, the project and the expiry, and takes the
  account id from it. A request can't name its own account id.
- **Account ids never reach a browser.** Players are found by username; game rooms keep account ids
  on the server.
- **Every action is checked against the asking account:** only friends can be challenged, only the
  challenged player can accept or decline, only the sender can cancel, only a player in a game can
  add their opponent from it.
- **No SQL injection:** every query uses `?` placeholders, never text pasted into SQL.
- **Spam limits:** 60 changes per account per 10 minutes, 30 open friend requests, 5 open
  challenges, 200 friends. Request bodies over 4 KB are refused.
- Usernames like `admin`, `support` or `rookandroll` are reserved.
- **Invite links** carry a 20-character random code (about 115 bits), so they can't be guessed or
  worked out from a username. A code only lets a *signed-in* player befriend its owner, never act as
  the owner. Opening the link does nothing by itself: the player must tap **Add friend**, so a link
  hidden in another page can't add friends behind anyone's back. A leaked link is fixed with
  **Make a new link** (and an unwanted friend removed with ×).

## Staying free

D1's free plan allows 5 GB, 5 million rows read and 100,000 rows written per day. On the free plan
going over a limit makes requests fail until 00:00 UTC; it never bills.

- The Friends panel refreshes every 45 seconds, and only while a signed-in player has the site
  open and visible. Each refresh is one Worker request and one database round trip that reads a
  few rows per friend, request and challenge.
- "Online" is written at most once every 2 minutes per player (at most ~720 writes a day for
  someone who keeps the site open all day).
- Worker requests (100,000 a day on the free plan) are the tightest limit: one player with the site
  open and visible all day makes about 1,900 refreshes. That is fine for friends and family; if
  the site grows, the next step is a push channel (one hibernating WebSocket per player) instead of
  refreshing.
- Old data is cleared as it goes: expired challenges when the player makes a new one, declined
  requests after a week.

## Ready for later

Ratings, leaderboards and matchmaking will key on account + variant + time control preset. The
plan (not built) is a `ratings (uid, variant, time_control, rating, deviation, games, updated_at)`
table with an index on `(variant, time_control, rating)`; challenges already store variant and
time control.
