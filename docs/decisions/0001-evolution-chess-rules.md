# 0001: Evolution Chess rules

Date: 2026-12-12

Evolution Chess starts from the PokeChess rules, with all Pokémon names and art removed. Pieces are
called Level 1, Level 2 and Maxed.

Changes from PokeChess, agreed with Yash:

- Powers (new moves) can capture. A capture made with a power counts towards levelling up.
  The pawn's rush and retreat never capture, and nothing ever captures a King.
- Powers still never give check, so checkmate works as in chess. If this changes, powers will also
  need to count as attacks in `isAttacked`.
- A Maxed pawn no longer rushes 3 squares. It keeps the 2-square rush and may step 1 square back,
  never onto its own back rank. An evolved pawn never gets the two-square first move again.
- Level 2 squares are tinted blue and Maxed squares purple, with a small "2" or "M" badge on the piece
  for colour-blind players.

Open: whether powers should give check (asked in the rules discussion).
