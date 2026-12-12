# Architecture

The full design, with the diagram and the reasons for each choice, is in the planning doc:
[Chess variants site: architecture and tech stack](https://claude.ai/artifact/XnRhUPex1siyEUQdtUs4oK).
This page is the short version that lives with the code.

## Pieces

| Part | Where | Status |
| --- | --- | --- |
| Rules engine and `Variant` interface | `packages/engine` | Done |
| Variant plugins | `packages/variants` | Evolution Chess done; UNO and Territory Chess being designed |
| Website (catalogue, 2D board, local play) | `apps/web` | Done for Evolution Chess |
| Bot (minimax / MCTS in a Web Worker) | `packages/bot` | Next |
| Online play (Cloudflare Worker + one Durable Object per game) | `apps/server` | Next |
| Login (Firebase Auth, with guest accounts for share links) | `apps/web`, `apps/server` | Next |
| Database (Cloudflare D1 with Drizzle) | `apps/server` | Next |
| Ratings, leaderboards, matchmaking | `apps/server` | Later |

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
