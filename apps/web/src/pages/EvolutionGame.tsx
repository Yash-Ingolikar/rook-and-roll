/**
 * Evolution Chess: the page for a game on one screen or online (the controller says which).
 */
import { useState } from 'react';
import { checkersOf, findKing, type ChessMove, type Color } from '@rook-and-roll/engine';
import { evolution, Evolution } from '@rook-and-roll/variants';
import { Board } from '../components/Board';
import { ChoiceOverlay } from '../components/game/ChoiceOverlay';
import { GameActions } from '../components/game/GameActions';
import { boardBars } from '../components/game/PlayerBar';
import { CheckPanel, describeAttackers, GameShell, MoveList, movableText, resultText, StatusBanner } from '../components/game/ui';
import { EvolutionRules } from '../components/rules/EvolutionRules';
import { chessMoveSounds, useGameSounds } from '../game/sounds';
import { useChessInput } from '../game/useChessInput';
import type { GameController } from '../game/controller';

const ARMY_NAMES = { w: 'White', b: 'Black' };

export function EvolutionGame({ game }: { game: GameController<Evolution.EvolutionState, ChessMove> }) {
  const { state, status } = game;
  // Online, players are called by name; on one screen, by army.
  const NAMES = game.names ?? ARMY_NAMES;
  const input = useChessInput({ state, legal: game.legalMoves, play: game.play });
  const [orientation, setOrientation] = useState<Color>(game.perspective);
  const [showRules, setShowRules] = useState(false);

  useGameSounds(game.history, status, (before, after, move) => {
    const s = evolution.status(after);
    return chessMoveSounds(before.board, after.board, move, s.kind === 'playing' && !!s.check);
  });

  const inCheck = status.kind === 'playing' && !!status.check;
  const checkSquare = inCheck ? findKing(state.board, state.turn) : null;
  const checkers = inCheck ? checkersOf(state, Evolution.EVOLUTION_RULES) : [];
  const movable = inCheck ? [...new Set(game.legalMoves.map((m) => m.from))] : [];
  const selectedPiece = input.selected === null ? null : state.board[input.selected];
  const dangerSquares = selectedPiece?.kind === 'k' ? Evolution.kingDangerSquares(state, input.selected!) : [];

  const banner =
    status.kind === 'playing' ? `${NAMES[state.turn]} to move${inCheck ? ', in check' : ''}` : resultText(status, NAMES);

  return (
    <GameShell
      title="Evolution Chess"
      board={
        <Board
          state={state}
          orientation={orientation}
          selected={input.selected}
          hints={input.hints}
          lastMove={game.lastMove}
          checkSquare={checkSquare}
          dangerSquares={dangerSquares}
          checkers={checkers.map((c) => c.square)}
          movable={movable}
          onSquareClick={input.onSquareClick}
        />
      }
      {...boardBars(game, orientation, NAMES)}
      overlay={input.choice && <ChoiceOverlay moves={input.choice} onChoose={input.choose} onCancel={input.cancelChoice} />}
    >
      <StatusBanner status={status}>{banner}</StatusBanner>

      {inCheck && (
        <CheckPanel
          heading={`${NAMES[state.turn]} is in check from ${describeAttackers(state.board, checkers, (p) => Evolution.POWER_NAMES[p as Evolution.PowerId])}.`}
        >
          <p>
            {checkers.length > 1
              ? 'Double check: one move has to get out of both checks.'
              : 'Move the King, capture the checking piece, or block the line if it can be blocked. Jumps and leaps cannot be blocked.'}
          </p>
          <p>Pieces that can move: {movableText(state.board, movable)}. Tap one to see its moves.</p>
        </CheckPanel>
      )}

      <GameActions
        game={game}
        names={NAMES}
        player={state.turn}
        clear={input.clear}
        flip={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))}
        openRules={() => setShowRules(true)}
      />

      <div className="flex flex-wrap gap-x-4 gap-y-1 rounded-xl bg-white px-4 py-3 text-sm text-stone-600 shadow-sm">
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-3.5 w-3.5 rounded-sm bg-blue-600/70" /> Level 2
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-3.5 w-3.5 rounded-sm bg-purple-600/70" /> Maxed
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-3 w-3 rotate-45 bg-stone-500/60" /> New move
        </span>
      </div>

      <MoveList status={status} moves={game.moves.map(evolution.moveText)} empty="No moves yet. White starts." />

      <EvolutionRules open={showRules} onClose={() => setShowRules(false)} />
    </GameShell>
  );
}
