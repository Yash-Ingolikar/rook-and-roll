# 0002: UNO Chess rules as built

Date: 2026-12-12

The full rules are in Yash's approved rulebook. This note records how the code reads the parts
that needed a choice.

- **Players vs armies.** Players are named by the army they start with ("Player 1" starts as White).
  A Reverse swaps which army each player moves. `Variant.turn`, winners and the bot use players;
  the board uses armies. Each army keeps its clock, so a clock belongs to the army, not the player.
- **A turn is a small state machine:** draw, then (for +2/+4) pick, or (for Wild) choose, then the
  moves. Every step is a separate move in the move list, so a game replays exactly from its seed.
- **Game-ending checks run only before a draw.** Checkmate, stalemate, repetition, the 50-move rule
  and too few pieces are judged when a player is about to draw, so a Reverse can never rescue a
  checkmated player.
- **Checkmate on a skipped turn.** If a Skip move checkmates, the game ends at once instead of the
  skipper playing on against a mated King. A Skip move that leaves the opponent with no legal move
  but not in check is not a stalemate: the opponent doesn't have to move on a skipped turn. If they
  still have no move at the start of their next real turn, it is stalemate then. (Confirmed by Yash,
  2026-12-12.)
- **Check ends the turn** unless the other King was already in check when the card started (after a
  Skip or a Reverse). This is decided once per card, so moving the checking piece away and checking
  again later in the same card does not end the turn either.
- **En passant** is only possible on the first move of a turn: the en passant square is cleared
  between the moves of one turn, and after a Skip or a Reverse.
- **Repetition** compares the board, the army to move, castling and en passant at the start of each
  turn. Positions passed through in the middle of a turn don't count.
- **+2 and +4.** Any +2 or +4 drawn as a choice is set aside, replaced, then shuffled back into the
  draw pile at a random place, so these cards can never chain.
- **Hidden information.** Only the draw pile order and the reshuffle generator are secret
  (`viewFor`). Every card drawn is visible to both players.
