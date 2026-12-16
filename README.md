# Rook & Roll

Chess, with a twist. Rook & Roll is a catalogue of chess variants you can play against the bot, on one screen, or online with a friend, with or without a chess clock. Signed-in players can keep a friends list and challenge friends.

Play it at **https://rook-and-roll.ingolikary.workers.dev**.

| Variant | Status |
| --- | --- |
| **Evolution Chess**: every capture levels a piece up and unlocks a new move | Playable (vs bot, one screen or online) |
| **UNO Chess**: draw a card each turn, it decides how many moves you get | Playable (vs bot, one screen or online) |
| **Territory Chess**: every square you land on is yours, first to 33 squares or checkmate wins | Playable (vs bot, one screen or online) |
| **3D Chess**: normal chess with animated 3D toy warriors; every capture is a little fight | Playable (vs bot, one screen or online) |

Add `?seed=123` to a game's address to replay the same card order (useful for UNO Chess bug reports).

## Run it on your computer

You need [Node.js](https://nodejs.org) 20 or newer (check with `node -v`). CI and Cloudflare use Node 22 (`.nvmrc`).

```bash
git clone https://github.com/Yash-Ingolikar/rook-and-roll.git
cd rook-and-roll
npm install
npm run dev
```

Open http://localhost:5173. Stop the server with `Ctrl+C`. For online games, also run
`npm run dev:server` in a second terminal (see [docs/online-play.md](docs/online-play.md)). For the
friends list, run `npx wrangler d1 migrations apply rook-and-roll --local` once first (see
[docs/friends.md](docs/friends.md)).

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the site with live reload |
| `npm run dev:server` | Builds the site and runs the game server (Worker + game rooms) on port 8787 |
| `npm test` | Runs the tests (engine, every variant, the bot, online play, friends database) |
| `npm run typecheck` | Type-checks every package |
| `npm run build` | Builds the site into `apps/web/dist` |
| `npm run preview` | Serves the built site locally |
| `npm run deploy` | Builds and uploads the site to Cloudflare (needs `npx wrangler login` once) |

## Put it live (Cloudflare Workers, free)

The site runs on Cloudflare Workers, set up in `wrangler.jsonc`, and is connected to this repository:
every push to `main` builds and goes live on its own, usually within a minute or two. The build
shows up as a check on the commit in GitHub. To set this up again, for example in another
Cloudflare account:

1. In the [Cloudflare dashboard](https://dash.cloudflare.com), open **Workers & Pages** and select
   **Create application**.
2. Choose **GitHub** (sign in to GitHub and allow Cloudflare to see `rook-and-roll` if asked), then
   pick the `rook-and-roll` repository.
3. Keep the project name `rook-and-roll`: it must match `name` in `wrangler.jsonc`. Set the build
   command to `npm run build` and leave the deploy command as `npx wrangler deploy` and the root
   directory empty.
4. Select **Save and Deploy**. The site appears at `https://rook-and-roll.<your-subdomain>.workers.dev`.

Pushes to other branches make preview builds, listed under the Worker's **Previews**. To deploy
from your own computer instead, run `npx wrangler login` once, then `npm run deploy`.

## How the code is organised

```text
apps/web/            The website: catalogue, board, game pages, sign-in (React, Vite, Tailwind)
apps/server/         The game server: Cloudflare Worker + one Durable Object per online game, friends API
migrations/          Database tables (Cloudflare D1) for accounts, friends and challenges
packages/engine/     The Variant interface, seeded random numbers, shared chess rules, clocks
packages/variants/   One folder per variant, each exporting a Variant (with its bot hints)
packages/bot/        The bot: one search that plays every variant (runs in a Web Worker)
packages/online/     Online play shared by browser and server: messages and game-room rules
docs/                Architecture notes, decisions, how to add a variant
```

Every game mode implements one interface, `Variant` in [`packages/engine/src/variant.ts`](packages/engine/src/variant.ts). The website, the online game server and the bot only talk to that interface, so a new mode never needs changes elsewhere. See [docs/architecture.md](docs/architecture.md), [docs/adding-a-variant.md](docs/adding-a-variant.md) and [docs/bot.md](docs/bot.md).

## Credits

Chess piece images: the "cburnett" set by Colin M.L. Burnett, used under the BSD license (see `apps/web/public/pieces/NOTICE.md`).

## License

MIT, see [LICENSE](LICENSE).
