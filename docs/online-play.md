# Online play and clocks

How a game between two devices works, and where each part lives.

## The short version

1. A player picks **Online with a friend** in the Play dialog. The browser calls `POST /api/games`.
2. The Worker (`apps/server/src/index.ts`) makes a short game id, such as `zL5uwtpqe7`, and asks that
   game's Durable Object (`GameRoom`, `apps/server/src/room.ts`) to set the game up. The creator
   gets a secret **seat token**, saved in their browser.
3. The creator sees the invite link `/game/<id>` and sends it. Whoever opens it first takes the free
   seat and gets their own seat token. Later visitors watch.
4. Both browsers keep one WebSocket open to the room (`/api/games/<id>/ws`). They send what the
   player wants to do; the room checks it against the variant's rules, saves it, and sends the
   result to everyone. A browser never applies a move by itself, so players can't disagree.

```text
Browser A ──┐                       ┌── Durable Object "GameRoom" for game zL5uwtpqe7
            ├── WebSocket ── Worker ┤     record: seed, seats, moves, clock, result
Browser B ──┘                       └── alarm: fires when the running clock hits zero
```

## Where the rules of online play live

| Part | File | Tested |
| --- | --- | --- |
| Clock rules (shared by local and online games) | `packages/engine/src/clock.ts` | `packages/engine/test/clock.test.ts` |
| Messages between browser and server | `packages/online/src/protocol.ts` | |
| One game: seats, moves, clock, draws, abort, rematch | `packages/online/src/room.ts` | `packages/online/test/room.test.ts` |
| Network, storage and alarms | `apps/server/src/room.ts` | by hand (see below) |
| Browser connection and reconnects | `apps/web/src/online/useOnlineGame.ts` | by hand |

`Room` is pure logic with no network, so every rule is unit-tested. The Durable Object only moves
messages between the network, its storage and `Room`.

## Rules for online games

- **Seats.** Seats are named by the army each player starts with, like every variant. A seat token
  proves who you are; reload, switch networks or close the tab and you get your seat back.
- **Starting.** No move can be played until both seats are filled.
- **Abort.** Either player can call the game off, with no result, until the second player has
  acted for the first time.
- **Resign** ends the game at once. **Offer draw** waits for the other player: they accept, decline,
  or decline by moving. Offering back when you have an offer accepts it.
- **Rematch.** After the game, when both ask, a new game starts with colours swapped and the same
  time control. Both browsers move to it automatically.
- **Leaving.** If a player disconnects, their clock keeps running and they lose on time. In a game
  without a clock, the game simply waits for them.
- **Old games.** A game nobody has touched for 30 days is deleted.

## Clocks

Presets: 1+0, 3+2, 5+0, 5+5, 10+0 (`TIME_CONTROL_PRESETS`). "3+2" is 3 minutes each plus 2 seconds
after every turn. The same rules run in local and online games:

- Nothing runs before the first action of the game.
- Only the clock of the side to act runs (`Variant.clockSide`, defaulting to `Variant.turn`).
- When the side to act changes, the side that finished gets the increment. In UNO Chess a turn has
  several actions (draw, pick, moves); the clock keeps running through them and switches once.
- **UNO Chess:** a clock belongs to an army, not a player. A Reverse swaps armies, so each player
  takes over the other army's clock.
- Running out of time ends the game with the variant's own `timeout` rule (usually a loss; a draw
  in Evolution and UNO Chess when the opponent could never mate).
- Online, the server's clock is the only one that counts. An alarm wakes the room exactly when the
  running clock hits zero, even if nobody is connected. Browsers show the server's clock corrected
  for the difference between the two machines' clocks.
- On one screen, Undo is off in games with a clock.

## Sign-in

Guests need nothing: they choose a display name (the person button at the top) and play anyone with
a link. Signed-in players use Firebase Authentication (Google for now):

- Browser: `apps/web/src/auth/` keeps the provider behind the small `AuthProvider` interface.
  The Firebase web settings (public by design) are in `auth/config.ts`. Firebase's code is only
  downloaded after the page has loaded.
- Server: `apps/server/src/auth.ts` checks Firebase ID tokens against Google's public keys. The
  project id is `FIREBASE_PROJECT_ID` in `wrangler.jsonc`. The account id is saved with the seat, ready
  for friends lists and ratings.
- To add GitHub sign-in later: enable it in the Firebase console, then add it to `SIGN_IN_METHODS`
  in `auth/index.ts` and `PROVIDERS` in `auth/firebase.ts`.

## Ready for later

- **Friends list** (signed-in players only) will need a Cloudflare D1 database for accounts and
  friendships. Seats already record account ids.
- **Ratings and matchmaking** will key on variant + time control preset id (`"3+2"`), both saved in
  every game record (`GameRecord`).

## Running it on your computer

```bash
npm run dev:server   # builds the site, then runs the Worker and game rooms on http://localhost:8787
npm run dev          # in a second terminal: the site with live reload on http://localhost:5173
```

The dev site sends `/api` to the local Worker. Open the invite link in a second browser window (or
a private window, which has its own seat tokens) to play yourself.

## Costs

Everything runs on Cloudflare's free Workers plan. Durable Objects with SQLite storage are part of
it; rooms sleep between moves (WebSocket hibernation) and keep-alive pings are answered without
waking them, so a quiet game costs nothing.
