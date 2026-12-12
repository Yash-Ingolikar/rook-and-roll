# Adding a variant

1. Create `packages/variants/src/<id>/index.ts` that exports a `Variant<State, Move>`
   (see `packages/engine/src/variant.ts`). Chess-based variants can reuse the shared chess rules
   and only add hooks, like `packages/variants/src/evolution/rules.ts` does.
2. Decide what running out of time means (`timeout`), and if the variant has secrets, hide them in
   `viewFor`. Players are named by the army they start with; if your variant can swap armies (like
   UNO Chess), `turn` and `status` must still name players, not armies.
3. Give it `bot` hints: an `evaluate` function and the search type (`minimax` when both players
   see everything and nothing is random, `mcts` when there are hidden cards or dice).
4. Add it to `VARIANTS` in `packages/variants/src/index.ts` and remove its "coming soon" entry.
5. Write tests in `packages/variants/test/<id>.test.ts`. Cover every special rule and its edge
   cases, plus a random-games test that checks the rules can never break (see the Evolution tests).
6. Add a game page in `apps/web/src/pages/` and a route in `apps/web/src/main.tsx`, and give the
   catalogue card a colour and picture in `apps/web/src/pages/Catalogue.tsx`. Reuse the shared
   pieces in `apps/web/src/components/game/` (page frame, check panel, resign or draw dialog) and
   `useChessInput` for tap-to-move, so every mode looks and behaves the same.
7. Write the rulebook text next to the rules, like `evolution/rulebook.ts`, so the rules screen
   and the code never disagree.
