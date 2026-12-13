# The bot

Every variant can be played against the computer, at four levels: **Easy**, **Medium**, **Hard**
and **Expert**, with or without a clock. The bot runs entirely in the player's browser, in a Web
Worker, so it costs nothing to run, needs no server, works offline and never freezes the page.

## Where the code is

| Part | Where |
| --- | --- |
| The search (one algorithm for every variant) | `packages/bot/src/search.ts` |
| Difficulty levels and thinking time with a clock | `packages/bot/src/levels.ts` |
| What the bot needs from a variant (`BotHints`) | `packages/engine/src/variant.ts` |
| Shared chess evaluation (material, piece-square tables, move order) | `packages/engine/src/chess/eval.ts` |
| Each variant's evaluation and hints | `packages/variants/src/<variant>/bot.ts` |
| Web Worker and the page's side of it | `apps/web/src/bot/` |
| Playing against the bot (turns, clock, undo, draw offers) | `apps/web/src/game/useLocalGame.ts` |
| Tests | `packages/bot/test/bot.test.ts` |

## How it chooses a move

The search only uses the `Variant` interface (`legalMoves`, `applyMove`, `status`, `turn`) plus the
variant's `bot` hints, so it plays any variant without knowing its rules.

1. **Only one legal move** (drawing a UNO card): play it at once.
2. **Minimax with alpha-beta pruning.** The bot looks ahead through moves and replies, assuming
   both players pick their best move. A position is a "max" node when the bot acts and a "min" node
   when the opponent acts, decided by `variant.turn`, not by taking turns. That is what lets the
   same search play UNO Chess, where a player can act several times in a row.
3. **Iterative deepening.** Search 1 move deep, then 2, then 3, and so on, until the level's depth or
   the time runs out. The last finished depth gives the answer, and each depth tries the previous
   depth's best moves first, which makes pruning much better.
4. **Forced moves don't count.** Drawing a card (the only legal move) doesn't use up depth.
5. **Quiescence search.** When the depth runs out, the search keeps following "noisy" moves
   (captures, promotions, card choices) so it never judges a position in the middle of an exchange.
6. **Hidden cards.** For variants with hidden information (`search: "sampled"`), the bot doesn't
   know the order of the draw pile. It deals the unseen cards into several random piles
   (`determinize`), searches each as if it were the real pile, and plays the move with the best
   average score ("perfect information Monte Carlo"). The bot is only ever given what its player
   can see (`viewFor`), so it can't cheat even though the browser holds the whole game.
7. **Difficulty.** Weaker levels look less far ahead, think for less time and pick at random among
   moves whose score is within `noise` centipawns of the best one. Easy also plays a random move
   15% of the time. Forced wins are always taken.

## Levels

| Level | Depth | Think time (no clock) | Picks among moves within | Random moves | Card guesses |
| --- | --- | --- | --- | --- | --- |
| Easy | 1 | 0.3 s | 1.5 pawns | 15% | 2 |
| Medium | 2 | 0.6 s | half a pawn | none | 4 |
| Hard | 4 | 1.5 s | an eighth of a pawn | none | 6 |
| Expert | up to 12 | 3 s | always the best | none | 8 |

With a clock, the bot spends about a 30th of its remaining time plus most of the increment on each
move (never more than the level's think time, never more than a fifth of what's left), so it
doesn't lose on time in a normal game. Its clock runs while it thinks.

Draw offers: the bot accepts when its evaluation says it is behind by a pawn or more, or when the
position is about level and at least 20 actions have been played. It turns down early draws and
draws in positions it thinks it is winning.

## Making a variant's bot good

A variant gives the bot its `bot` hints (see `BotHints` in `packages/engine/src/variant.ts`). Only
the first two are required.

| Hint | Required | What it does |
| --- | --- | --- |
| `evaluate(state, player)` | yes | Scores a position for `player`, in centipawns (a pawn is about 100). Higher is better. |
| `search` | yes | `"minimax"` when both players see everything, `"sampled"` when part of the state is hidden. |
| `moveOrder(state, move)` | no | A quick guess at how good a move is. Good moves first means much faster search. |
| `isNoisy(state, move)` | no | Moves to keep following past the depth limit (captures). Without it, no quiescence search. |
| `determinize(view, player, rng)` | for `"sampled"` | Fills in the hidden part of a player's view at random, consistent with what they can see. |

For a chess-based variant, `packages/engine/src/chess/eval.ts` has ready-made parts:
`chessEval(board, color, { value, placement })` (material plus piece-square tables),
`chessMoveOrder(move)` (captures of valuable pieces by cheap ones first) and
`isNoisyChessMove(move)` (captures and promotions). A new variant's `bot.ts` is often ten lines:

```ts
export const myBot: BotHints<MyState, ChessMove> = {
  evaluate: (state, player) => chessEval(state.board, player) + myBonus(state, player),
  search: 'minimax',
  moveOrder: (_state, m) => chessMoveOrder(m),
  isNoisy: (_state, m) => isNoisyChessMove(m),
};
```

What each current variant adds:

- **Evolution Chess** (`evolution/bot.ts`): a Level 2 piece is worth 15% more and a Maxed piece 30%
  more, and captures are tried a little earlier because they also level the capturer up.
- **Territory Chess** (`territory/bot.ts`): each owned square is worth half a pawn, with an extra push
  as a player nears the 33 squares that win; piece placement counts half. Moves that claim free
  squares are searched right after captures.
- **UNO Chess** (`uno/bot.ts`): material and placement of the army the player moves now (a Reverse
  swaps it), plus 30 centipawns for each move still to make this turn. `determinize` deals the cards
  that are neither used nor on offer into a random draw pile. Picking a card and choosing what a
  Wild does count as noisy, so they are always resolved before a position is judged.

## Speed

The search looks at roughly 20,000 positions a second in Node and about 60,000 in a desktop
browser; phones are slower, which only means the bot gets less deep in the same time (levels are
capped by time as well as depth). Two engine changes made this possible without changing any rule:
legal moves are remembered per position (states never change once made), and the legality test
skips the repetition key, which only matters for positions actually played.

Ideas if the bot ever needs to be stronger: a transposition table, killer moves, and true "chance
nodes" for card draws in UNO Chess instead of sampling.

## Trying it locally (Windows cmd works the same)

```bat
npm install
npm test
npm run dev
```

Open http://localhost:5173, pick a variant, **Play**, then **The bot**. While `npm run dev` runs,
the browser console (F12) prints how the bot decided each move: depth reached and positions looked at.
You can also open a game directly, for example
http://localhost:5173/play/uno?bot=hard&you=b&tc=3%2B2 (UNO Chess, Hard bot, you play Black, 3+2).
