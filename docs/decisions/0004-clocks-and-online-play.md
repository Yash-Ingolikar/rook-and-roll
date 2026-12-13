# 0004: Clocks and online play

Date: 2026-12-13

- Clock presets 1+0, 3+2, 5+0, 5+5, 10+0, chosen by Yash. Clocks work in local games too.
- On one screen the clock starts at the first action. Online, White's clock starts the moment the
  second player joins (Yash, 13 Dec), with a "joined, the game has started" notice. Running out of
  time before the opponent ever acted aborts the game instead of losing it.
- Results are shown as 1-0, 0-1 or ½-½ (Yash, 13 Dec); aborted games have no score.
- `Variant.clockSide` (optional) says whose clock runs. UNO Chess returns the army to move, so a
  Reverse swaps clocks along with armies (per the rulebook).
- The increment is added once per turn (when the side to act changes), not once per action, so UNO
  Chess players don't gain time from drawing cards.
- The server stores seed + move list and rebuilds states by replaying. States are never trusted
  from a browser; a move a browser sends is matched against the server's own legal moves.
- A game can be aborted (no result) until the second player has acted. Online games have no undo.
- Guests are plain display names plus per-game seat tokens; Firebase anonymous accounts aren't used,
  so guests can play even if Firebase is unreachable. Google sign-in via Firebase (Yash chose it;
  GitHub skipped for now).
- Untimed games wait forever for a disconnected player; timed games end on time.
