# Architecture

The full design, with the diagram and the reasons for each choice, is in the planning doc:
[Chess variants site: architecture and tech stack](https://claude.ai/artifact/XnRhUPex1siyEUQdtUs4oK).
This page is the short version that lives with the code.

## Pieces

| Part | Where | Status |
| --- | --- | --- |
| Rules engine and `Variant` interface | `packages/engine` | Done |
| Variant plugins | `packages/variants` | Evolution, UNO and Territory Chess done |
| Website (catalogue, 2D board, local and online play) | `apps/web` | Done |
| Bot (minimax / MCTS in a Web Worker) | `packages/bot` | Next |
| Chess clocks (local and online) | `packages/engine/src/clock.ts` | Done |
| Online play rules (seats, moves, clocks, draws, rematch) | `packages/online` | Done |
| Game server (Cloudflare Worker + one Durable Object per game) | `apps/server` | Done |
| Login (Firebase Auth with Google; guests by name and share link) | `apps/web/src/auth`, `apps/server` | Done |
| Friends list and challenges (Cloudflare D1, plain SQL migrations) | `apps/server/src/friends`, `migrations/` | Done |
| Ratings, leaderboards, matchmaking | `apps/server` | Later |

See [online-play.md](online-play.md) for how online games, clocks and sign-in work, and
[friends.md](friends.md) for friends and challenges.

## Rules every variant follows

- Functions are pure: they return new objects and never change their inputs.
- States and moves are plain JSON, so they can go over the network and be saved.
- All randomness comes from the seeded generator in `packages/engine/src/random.ts`, stored in the state.
  The server and both players then replay a game identically from its seed and move list.
- Secrets (a player's cards) are removed by `viewFor` before a state is sent to the other player.
- Every variant ships with `bot` hints, so the bot can play every mode.

## Shared chess rules

`packages/engine/src/chess` has normal chess move generation with hooks (`ChessRules`):

- `extraMoves`: add moves (Evolution Chess powers).
- `canDoubleStep`: allow or block a pawn's two-square first move.
- `afterCapture`: change the capturing piece (levelling up).
- `isAllowed`: extra legality test after the own-King check.
- `extraAttacks`: extra attack patterns, used for check, checkmate, King safety and castling
  (Evolution Chess powers give check).

A chess-based variant passes its `ChessRules` and gets move generation, check, checkmate, castling,
en passant, promotion and draw rules for free.
