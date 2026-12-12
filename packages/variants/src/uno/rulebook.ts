/**
 * UNO Chess rules as players read them in the rules dialog. Keep in step with rules.ts and cards.ts.
 */

export const UNO_DECK: { card: string; copies: string; effect: string }[] = [
  { card: '1, 2, 3', copies: '8 of each', effect: 'Make exactly that many moves.' },
  { card: 'Skip', copies: '4', effect: "Make 1 move, then your opponent's next turn is skipped." },
  { card: 'Reverse', copies: '4', effect: 'Swap armies (and clocks), then draw again.' },
  { card: '+2', copies: '4', effect: 'Draw 2 cards and play the one you choose.' },
  { card: 'Wild', copies: '2', effect: 'Choose Skip, Reverse, 1, 2 or 3.' },
  { card: '+4', copies: '2', effect: 'Draw 4 cards and play the one you choose.' },
];

export const UNO_TURN: string[] = [
  'If you are in check with no legal move, it is checkmate. With no legal move and not in check, it is stalemate, a draw. No card is drawn.',
  'Otherwise draw the top card and play it.',
];

export const UNO_MOVES: { title: string; text: string }[] = [
  { title: 'Exact count.', text: 'A 3 means exactly 3 moves. The same piece may move more than once.' },
  { title: 'Out of moves.', text: 'If you have no legal move left partway through, your turn ends.' },
  {
    title: 'Check ends your turn.',
    text: "A move that gives check ends your turn at once. Except: if your opponent's King was already in check when you started playing your card (after a Skip or a Reverse), check does not end your turn.",
  },
  { title: 'Starting in check.', text: 'Your first move must get you out of check.' },
  { title: 'En passant', text: "only on the first move of your turn, against a pawn that moved 2 squares on your opponent's last move." },
  { title: 'Castling', text: 'counts as one move.' },
];

export const UNO_CARD_DETAILS: { title: string; text: string }[] = [
  {
    title: 'Skip.',
    text: "You make 1 move, your opponent's next turn is skipped, then you draw again. If your Skip move gives check, your opponent stays in check through your next turn. Checkmate still ends the game at once.",
  },
  {
    title: 'Reverse.',
    text: 'Players swap armies, and each army keeps its own clock. You draw again and play that card with your new army, which has just moved, so it moves twice in a row. If the army you take over has no legal move, it is checkmate (you lose) or stalemate.',
  },
  {
    title: 'Reverse while in check.',
    text: 'Allowed. You take over the army that gave the check, the King you left behind stays in check, and your opponent must get out of it on their turn. It cannot save you from checkmate: that is checked before you draw.',
  },
  { title: '+2 and +4.', text: 'Any +2 or +4 drawn as a choice goes back into the deck and is replaced. The cards you do not pick are used.' },
  { title: 'Draws.', text: 'Repetition counts only at the start of turns. 100 single moves with no capture and no pawn move is a draw. Too few pieces to mate is a draw.' },
];

export const UNO_DECK_NOTE =
  '40 cards, shuffled at the start. Colours are only for looks. When the draw pile runs out, the used cards are shuffled into a new pile. Both players see every card drawn.';
