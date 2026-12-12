# 0003: Territory Chess rules as built

Date: 2026-12-12

- Normal chess moves. Squares are claimed only by landing: castling claims the King's and the
  Rook's landing squares, en passant the capturing pawn's square, promotion the promotion square.
- The order of checks after each move: checkmate, then 33 squares, then the move limit (more
  squares, then more material at 1/3/3/5/9, else a draw), then stalemate. Only the player who just
  moved can gain squares, so checkmate and 33 squares never point to different winners.
- The move limit is 50 moves each: the game ends right after Black's 50th move.
- No repetition, 50-move or too-few-pieces draws.
- Running out of time always loses, even against a lone King, because a lone King can still claim
  squares.
- On the board, White's squares are tinted orange and Black's blue, each with a small white or black
  corner flag, and the last move is drawn as an outline so it never hides a tint.
