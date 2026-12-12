/**
 * Territory Chess on one screen, two players taking turns.
 */
import { useMemo, useState } from 'react';
import { checkersOf, findKing, type Color } from '@rook-and-roll/engine';
import { territory, Territory } from '@rook-and-roll/variants';
import { Board } from '../components/Board';
import { EndGameDialog } from '../components/game/EndGameDialog';
import { CheckPanel, Controls, describeAttackers, GameShell, MoveChoice, MoveList, movableText, resultText, StatusBanner } from '../components/game/ui';
import { TerritoryRules } from '../components/rules/TerritoryRules';
import { useChessInput } from '../game/useChessInput';
import { useLocalGame } from '../game/useLocalGame';
import { TERRITORY_TINTS } from '../settings';

const NAMES = { w: 'White', b: 'Black' };

export function TerritoryGame() {
  const game = useLocalGame(territory);
  const { state, status } = game;
  const input = useChessInput({ state, legal: game.legalMoves, play: game.play });
  const [orientation, setOrientation] = useState<Color>('w');
  const [showRules, setShowRules] = useState(false);
  const [showEnd, setShowEnd] = useState(false);

  const inCheck = status.kind === 'playing' && !!status.check;
  const checkers = inCheck ? checkersOf(state) : [];
  const movable = inCheck ? [...new Set(game.legalMoves.map((m) => m.from))] : [];
  const tints = useMemo(() => state.owner.map((o) => (o ? TERRITORY_TINTS[o] : null)), [state.owner]);

  // Squares the selected piece would claim, so the hint says what a move is worth.
  const claims = input.hints.filter((m) => state.owner[m.to] === null).length;

  const banner =
    status.kind === 'playing' ? `${NAMES[state.turn]} to move${inCheck ? ', in check' : ''}` : resultText(status, NAMES);

  return (
    <GameShell
      title="Territory Chess"
      board={
        <Board
          state={state}
          orientation={orientation}
          selected={input.selected}
          hints={input.hints}
          lastMove={game.lastMove}
          lastMoveStyle="outline"
          squareTints={tints}
          flags={state.owner}
          checkSquare={inCheck ? findKing(state.board, state.turn) : null}
          checkers={checkers.map((c) => c.square)}
          movable={movable}
          onSquareClick={input.onSquareClick}
        />
      }
    >
      <StatusBanner status={status}>{banner}</StatusBanner>

      <ScoreBar state={state} />

      {input.selected !== null && status.kind === 'playing' && (
        <p className="rounded-xl bg-white px-4 py-2.5 text-sm text-stone-600 shadow-sm">
          {claims === 0
            ? 'None of these moves claims a new square.'
            : `${claims} of ${input.hints.length} moves land on a free square and claim it.`}
        </p>
      )}

      {inCheck && (
        <CheckPanel heading={`${NAMES[state.turn]} is in check from ${describeAttackers(state.board, checkers)}.`}>
          <p>Move the King, capture the checking piece, or block the line.</p>
          <p>Pieces that can move: {movableText(state.board, movable)}. Tap one to see its moves.</p>
        </CheckPanel>
      )}

      {input.choice && <MoveChoice moves={input.choice} onChoose={input.choose} onCancel={input.cancelChoice} />}

      <Controls
        game={game}
        clear={input.clear}
        flip={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))}
        openRules={() => setShowRules(true)}
        openEnd={() => setShowEnd(true)}
      />

      <MoveList moves={game.moves.map(territory.moveText)} empty="No moves yet. White starts, and no square is owned." />

      <TerritoryRules open={showRules} onClose={() => setShowRules(false)} />
      <EndGameDialog open={showEnd} onClose={() => setShowEnd(false)} names={NAMES} onEnd={game.end} />
    </GameShell>
  );
}

/**
 * Tug of war: White's squares fill from the left, Black's from the right, free squares in the
 * middle. The notch marks 33, the winning line: whoever's bar reaches it wins.
 */
function ScoreBar({ state }: { state: Territory.TerritoryState }) {
  const sc = Territory.score(state);
  const pct = (n: number) => `${(n / 64) * 100}%`;
  const win = Territory.WIN_SQUARES;
  return (
    <div className="rounded-xl bg-white px-4 py-3 shadow-sm">
      <div className="mb-2 flex items-end justify-between">
        <Side color="w" squares={sc.w} left={Territory.movesLeft(state, 'w')} />
        <span className="pb-0.5 text-sm text-stone-500">
          <span className="font-bold tabular-nums text-stone-700">{sc.free}</span> free
        </span>
        <Side color="b" squares={sc.b} left={Territory.movesLeft(state, 'b')} />
      </div>
      <div
        className="relative h-4 overflow-hidden rounded-full bg-stone-100"
        role="img"
        aria-label={`White owns ${sc.w} squares, Black ${sc.b}, ${sc.free} are free. ${win} wins.`}
      >
        <div className="absolute inset-y-0 left-0 transition-[width] duration-300" style={{ width: pct(sc.w), background: TERRITORY_TINTS.w.replace('0.5', '0.95') }} />
        <div className="absolute inset-y-0 right-0 transition-[width] duration-300" style={{ width: pct(sc.b), background: TERRITORY_TINTS.b.replace('0.5', '0.95') }} />
        {/* The 33 lines, one per side, either side of the middle. */}
        <div className="absolute inset-y-0 w-0.5 bg-stone-800/60" style={{ left: pct(win) }} />
        <div className="absolute inset-y-0 w-0.5 bg-stone-800/60" style={{ right: pct(win) }} />
      </div>
      <p className="mt-1.5 text-center text-xs text-stone-500">{win} squares wins. After 50 moves each, more squares wins.</p>
    </div>
  );
}

function Side({ color, squares, left }: { color: Color; squares: number; left: number }) {
  return (
    <div className={color === 'b' ? 'text-right' : ''}>
      <div className={`flex items-center gap-1.5 ${color === 'b' ? 'flex-row-reverse' : ''}`}>
        <img src={`/pieces/${color}k.svg`} alt="" className="h-6 w-6" />
        <span className="text-2xl font-black tabular-nums text-stone-900">{squares}</span>
      </div>
      <div className="text-xs text-stone-500">
        {NAMES[color]}, {left} {left === 1 ? 'move' : 'moves'} left
      </div>
    </div>
  );
}
