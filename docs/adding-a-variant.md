# Adding a variant

1. Create `packages/variants/src/<id>/index.ts` that exports a `Variant<State, Move>`
   (see `packages/engine/src/variant.ts`). Chess-based variants can reuse the shared chess rules
   and only add hooks, like `packages/variants/src/evolution/rules.ts` does.
2. Decide what running out of time means (`timeout`), and whose clock runs (`clockSide`, only
   if it isn't simply the player to move), and if the variant has secrets, hide them in
   `viewFor`. Players are named by the army they start with; if your variant can swap armies (like
   UNO Chess), `turn` and `status` must still name players, not armies.
3. Give it `bot` hints in `packages/variants/src/<id>/bot.ts`: an `evaluate` function and the
   search type (`minimax` when both players see everything, `sampled` with a `determinize`
   function when there are hidden cards or dice), plus `moveOrder` and `isNoisy` to make it play
   well. Chess-based variants can start from `chessEval` and friends. See [bot.md](bot.md). The bot
   then plays your variant at every level with no other change.
4. Add it to `VARIANTS` in `packages/variants/src/index.ts` and remove its "coming soon" entry.
5. Write tests in `packages/variants/test/<id>.test.ts`. Cover every special rule and its edge
   cases, plus a random-games test that checks the rules can never break (see the Evolution tests).
6. Add a game page in `apps/web/src/pages/` that takes a `GameController` (so it works on one
   screen and online without changes), register it in `apps/web/src/pages/registry.ts`, and give the
   catalogue card a colour and picture in `apps/web/src/pages/Catalogue.tsx`. Reuse the shared
   pieces in `apps/web/src/components/game/` (page frame, check panel, `GameActions` for the
   buttons and online notices, `boardBars` for names and clocks, the choice pop-up over the board), `useChessInput` for tap-to-move, and
   `useGameSounds` from `apps/web/src/game/sounds.ts` (with `chessMoveSounds` for chess moves), so
   every mode looks, sounds and behaves the same.
7. Write the rulebook text next to the rules, like `evolution/rulebook.ts`, so the rules screen
   and the code never disagree.
8. Chess-based variants can show the 3D board too: `Board3D` in `apps/web/src/board3d/` takes the same
   props as `Board` plus the full last move (see `pages/Chess3DGame.tsx` and [piece-sets.md](piece-sets.md)).
   Its animations assume standard chess moves.
