# 0001: Evolution Chess rules

Date: 2026-12-12

Evolution Chess starts from the PokeChess rules, with all Pokémon names and art removed. Pieces are
called Level 1, Level 2 and Maxed.

Changes from PokeChess, agreed with Yash:

- Powers (new moves) can capture. A capture made with a power counts towards levelling up.
  The pawn's rush and retreat never capture, and nothing ever captures a King.
- Powers that can capture also give check, and count for checkmate, King safety and castling
  (`powerAttacks` in `evolution/rules.ts`). The rook's phase checks through the first piece in its line.
  The King's dash never gives check, since Kings never give check.
- A Maxed rook may land 2 squares past the piece it phases through whatever stands on the square just
  past it (empty, own or enemy). It still never lands on an own piece.
- A Maxed pawn no longer rushes 3 squares. It keeps the 2-square rush and may step 1 square back,
  never onto its own back rank. An evolved pawn never gets the two-square first move again.
- Level 2 squares are tinted blue and Maxed squares purple, with a small "2" or "M" badge on the piece
  for colour-blind players.
- A lone levelled-up knight or bishop is not a draw by insufficient material, because its powers
  might deliver mate.
- A Maxed pawn's non-capturing moves don't reset the 50-move count (it can step back and forth
  forever), so repetition can still catch it. Its captures do reset it.
- En passant only works against a pawn's normal two-square first move, never against a Level 2 rush.
- Running out of time loses, but it is a draw when the opponent has too few pieces to mate (only a
  King, or a King and one Level 1 knight or bishop).
