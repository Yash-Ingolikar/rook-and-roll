# Adding a variant

1. Create `packages/variants/src/<id>/index.ts` that exports a `Variant<State, Move>`
   (see `packages/engine/src/variant.ts`). Chess-based variants can reuse the shared chess rules
   and only add hooks, like `packages/variants/src/evolution/rules.ts` does.
2. Give it `bot` hints: an `evaluate` function and the search type (`minimax` when both players
   see everything and nothing is random, `mcts` when there are hidden cards or dice).
3. Add it to `VARIANTS` in `packages/variants/src/index.ts` and remove its "coming soon" entry.
4. Write tests in `packages/variants/test/<id>.test.ts`. Cover every special rule and its edge
   cases, plus a random-games test that checks the rules can never break (see the Evolution tests).
5. Add a game page in `apps/web/src/pages/` and a route in `apps/web/src/main.tsx`, and give the
   catalogue card a colour and picture in `apps/web/src/pages/Catalogue.tsx`.
6. Write the rulebook text next to the rules, like `evolution/rulebook.ts`, so the rules screen
   and the code never disagree.
