/**
 * 3D Chess: normal chess on a 3D board with animated warriors. The page for a game on one screen,
 * against the bot or online (the controller says which). The 3D board is loaded only here.
 */
import { lazy, Suspense, useState } from 'react';
import { checkersOf, findKing, type ChessMove, type Color } from '@rook-and-roll/engine';
import { chess3d, Chess3D } from '@rook-and-roll/variants';
import { Board } from '../components/Board';
import { FailSafe } from '../components/FailSafe';
import { ChoiceOverlay } from '../components/game/ChoiceOverlay';
import { GameActions } from '../components/game/GameActions';
import { boardBars } from '../components/game/PlayerBar';
import { CheckPanel, describeAttackers, GameShell, MoveList, movableText, resultText, StatusBanner } from '../components/game/ui';
import { Chess3DRules } from '../components/rules/Chess3DRules';
import { chess3dMoveSounds, useGameSounds } from '../game/sounds';
import { useChessInput } from '../game/useChessInput';
import type { GameController } from '../game/controller';
import { useSettings } from '../settings';

const Board3D = lazy(() => import('../board3d/Board3D'));

const ARMY_NAMES = { w: 'White', b: 'Black' };

export function Chess3DGame({ game }: { game: GameController<Chess3D.Chess3DState, ChessMove> }) {
  const { state, status } = game;
  const NAMES = game.names ?? ARMY_NAMES;
  const input = useChessInput({ state, legal: game.legalMoves, play: game.play });
  const [orientation, setOrientation] = useState<Color>(game.perspective);
  const [showRules, setShowRules] = useState(false);
  const [flat, setFlat] = useState(false);
  const [webglFailed, setWebglFailed] = useState(false);
  const [resetKey, setResetKey] = useState(0);
  const turnCamera = useSettings((s) => s.turnCamera);
  const animations = useSettings((s) => s.animations);

  const animated = animations && !flat && !webglFailed;
  useGameSounds(
    game.history,
    status,
    (before, after, move) => {
      const s = chess3d.status(after);
      return chess3dMoveSounds(before.board, after.board, move, s.kind === 'playing' && !!s.check, animated);
    },
    // Animated, checkmate has its own fanfare as the King yields.
    (s) => !(animated && s.kind === 'won' && s.reason === 'checkmate'),
  );

  const inCheck = status.kind === 'playing' && !!status.check;
  const checkers = inCheck ? checkersOf(state) : [];
  const movable = inCheck ? [...new Set(game.legalMoves.map((m) => m.from))] : [];
  const control = game.clock?.clock.control;
  const show2D = flat || webglFailed;

  const boardProps = {
    state,
    orientation,
    selected: input.selected,
    hints: input.hints,
    lastMove: game.lastMove,
    move: game.lastMove,
    checkSquare: inCheck ? findKing(state.board, state.turn) : null,
    checkers: checkers.map((c) => c.square),
    movable,
    onSquareClick: input.onSquareClick,
  };

  const banner = status.kind === 'playing' ? `${NAMES[state.turn]} to move${inCheck ? ', in check' : ''}` : resultText(status, NAMES);

  return (
    <GameShell
      title="3D Chess"
      wide={!show2D}
      board={
        show2D ? (
          <Board {...boardProps} />
        ) : (
          // If the 3D code can't load (offline, or an old version after an update), show the flat board.
          <FailSafe onError={() => setWebglFailed(true)}>
          <Suspense fallback={<div className="flex aspect-[5/4] w-full items-center justify-center rounded-md bg-[#3b2a1d] text-stone-200">Loading the 3D board…</div>}>
            <Board3D
              {...boardProps}
              autoTurn={!game.online && !game.bot && turnCamera}
              fast={!!control && control.initial <= 60 && control.increment === 0}
              resetKey={resetKey}
              onWebGLError={() => setWebglFailed(true)}
            />
          </Suspense>
          </FailSafe>
        )
      }
      {...boardBars(game, orientation, NAMES)}
      overlay={input.choice && <ChoiceOverlay moves={input.choice} onChoose={input.choose} onCancel={input.cancelChoice} />}
    >
      <StatusBanner status={status}>{banner}</StatusBanner>

      {webglFailed ? (
        <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900 shadow-sm">
          The 3D board couldn't start on this device or connection, so it shows the flat board. The game goes on as normal.
        </p>
      ) : (
        <div className="flex gap-2">
          <button type="button" onClick={() => setFlat((f) => !f)} className="flex-1 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-stone-700 shadow-sm hover:bg-stone-50">
            {flat ? '3D board' : '2D board'}
          </button>
          {!flat && (
            <button type="button" onClick={() => setResetKey((k) => k + 1)} className="flex-1 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-stone-700 shadow-sm hover:bg-stone-50">
              Reset view
            </button>
          )}
        </div>
      )}

      {inCheck && (
        <CheckPanel heading={`${NAMES[state.turn]} is in check from ${describeAttackers(state.board, checkers)}.`}>
          <p>Move the King, capture the checking piece, or block the line.</p>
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

      <MoveList status={status} moves={game.moves.map(chess3d.moveText)} empty="No moves yet. White starts." />

      <Chess3DRules open={showRules} onClose={() => setShowRules(false)} />
    </GameShell>
  );
}
